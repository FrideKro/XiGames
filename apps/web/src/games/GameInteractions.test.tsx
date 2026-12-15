import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  codenamesModule,
  oneNightWerewolfModule,
  partyToolboxModule,
  tabooHeadModule,
  truthOrDareModule,
  type TruthOrDareClientState,
  wavelengthModule,
  type CodenamesClientState,
  type WavelengthClientState
} from '@xigames/games';
import { CodenamesView } from './CodenamesView';
import { OneNightWerewolfView } from './OneNightWerewolfView';
import { PartyToolboxView } from './PartyToolboxView';
import { TabooHeadView } from './TabooHeadView';
import { TruthOrDareView } from './TruthOrDareView';
import { WavelengthView } from './WavelengthView';

const players = ['甲', '乙', '丙', '丁'].map((name, i) => ({
  id: name,
  name,
  avatar: name,
  isAdmin: i === 0,
  isGuest: false,
  ready: true,
  online: true,
  joinedAt: i
}));
const params = { players, now: 1 };
const props = { players, selfPlayerId: '甲', isAdmin: true, onRestart: vi.fn() };

describe('底牌与遮屏', () => {
  it('狼人阵营只在按住底牌时显示', () => {
    const game = oneNightWerewolfModule.createInitialState({
      ...params,
      config: oneNightWerewolfModule.defaultConfig
    });
    const state = oneNightWerewolfModule.projectState(game, '甲');
    render(
      <OneNightWerewolfView
        {...props}
        state={{ ...state, myInitialRole: 'werewolf' }}
        onAction={vi.fn()}
      />
    );
    const card = screen.getByRole('button', { name: /你的初始底牌/ });
    expect(card).not.toHaveTextContent('狼人');
    fireEvent.pointerDown(card, { pointerId: 1 });
    expect(card).toHaveTextContent('狼人阵营');
    fireEvent.pointerUp(card, { pointerId: 1 });
    expect(card).not.toHaveTextContent('狼人');
  });

  it('开启遮屏后新到的指认横幅不显示待核对禁忌', () => {
    const game = tabooHeadModule.createInitialState({
      ...params,
      config: tabooHeadModule.defaultConfig
    });
    const view = (state: typeof game) => (
      <TabooHeadView
        {...props}
        state={tabooHeadModule.projectState(state, '甲')}
        onAction={vi.fn()}
      />
    );
    const { rerender } = render(view(game));
    fireEvent.click(screen.getByText('遮住他人词板'));
    const next = tabooHeadModule.reduce(
      game,
      { type: 'accuse', payload: { targetPlayerId: '乙' } },
      { ...params, playerId: '丙', isAdmin: false }
    ).state;
    rerender(view(next));
    expect(screen.getByText(/丙 指认 乙/)).toBeInTheDocument();
    expect(screen.queryByText(/待核对禁忌/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('恢复显示他人禁忌词'));
    expect(screen.getByText(/待核对禁忌/)).toHaveTextContent(
      game.players['乙']!.currentCard!.content
    );
  });
});

describe('波长 · 你真的了解我吗', () => {
  const game = wavelengthModule.createInitialState({
    ...params,
    config: { ...wavelengthModule.defaultConfig, targetMode: 'know_me', allowReroll: true }
  });
  const state = {
    ...wavelengthModule.projectState(game, '甲'),
    psychicId: '甲',
    matchId: 'match',
    currentRound: 1,
    totalRounds: 4
  };
  const version = { matchId: 'match', expectedRound: 1, expectedReroll: 0 };
  function setup(patch: Partial<WavelengthClientState> = {}, selfPlayerId = '甲', isAdmin = false) {
    const onAction = vi.fn().mockResolvedValue(true);
    const view = (updates: Partial<WavelengthClientState>) => (
      <WavelengthView
        {...props}
        selfPlayerId={selfPlayerId}
        isAdmin={isAdmin}
        state={{ ...state, ...patch, ...updates }}
        onAction={onAction}
      />
    );
    const { rerender } = render(view({}));
    return {
      onAction,
      update: (updates: Partial<WavelengthClientState>) => rerender(view(updates))
    };
  }
  it('主角私下选刻度，遮住、换题重置、防重复并携带题目版本', () => {
    const { onAction, update } = setup();
    expect(screen.getByText(state.currentSpectrum.category!)).toBeTruthy();
    expect(screen.queryByRole('slider')).toBeNull();
    fireEvent.click(screen.getByText('私下选择真实刻度'));
    fireEvent.change(screen.getByRole('slider'), { target: { value: 68 } });
    fireEvent.blur(window);
    expect(screen.queryByText('68')).toBeNull();
    fireEvent.click(screen.getByText(/换题/));
    expect(onAction).toHaveBeenCalledWith('reroll-spectrum', version);
    update({ rerollUsedInRound: 1 });
    fireEvent.click(screen.getByText('私下选择真实刻度'));
    expect(screen.getByText('锁定真实刻度 50')).toBeTruthy();
    fireEvent.change(screen.getByRole('slider'), { target: { value: 100 } });
    fireEvent.click(screen.getByText('锁定真实刻度 100'));
    fireEvent.click(screen.getByText('跳过本轮'));
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onAction).toHaveBeenLastCalledWith('submit-clue', {
      ...version,
      expectedReroll: 1,
      targetValue: 100
    });
  });
  it('房主可跳过和提前收集，不能代答', () => {
    const { onAction, update } = setup({}, '乙', true);
    expect(screen.queryByText('私下选择真实刻度')).toBeNull();
    fireEvent.click(screen.getByText('跳过本轮'));
    expect(onAction).toHaveBeenCalledWith('skip-clue', version);
    update({ stage: 'guessing' });
    fireEvent.click(screen.getByText('提前结束收集'));
    expect(onAction).toHaveBeenCalledWith('reveal-now', version);
  });
  it('预测允许 0，重连后只可按住查看，不能修改或推进', () => {
    const { onAction, update } = setup({ stage: 'guessing' }, '乙');
    fireEvent.click(screen.getByText('预测主角的刻度'));
    fireEvent.change(screen.getByRole('slider'), { target: { value: 0 } });
    fireEvent.click(screen.getByText('锁定预测 0'));
    expect(onAction).toHaveBeenCalledWith('submit-guess', { ...version, value: 0 });
    update({ myGuess: 0, lockedPlayerIds: ['乙'] });
    expect(screen.queryByText('预测主角的刻度')).toBeNull();
    expect(screen.queryByText('提前结束收集')).toBeNull();
    const card = screen.getByRole('button', { name: /我的预测已锁定/ });
    fireEvent.pointerDown(card);
    expect(card.textContent).toContain('0');
    fireEvent.pointerUp(card);
    expect(card.textContent).not.toContain('0');
    update({ stage: 'distribution', distribution: [0] });
    expect(screen.queryByText('揭晓主角答案')).toBeNull();
  });
  it('分布匿名且保留重复值，揭晓才展示真实刻度并按误差取并列最懂', () => {
    const { onAction, update } = setup({
      stage: 'distribution',
      targetValue: 68,
      distribution: [61, 75, 75]
    });
    expect(screen.queryByText(/68/)).toBeNull();
    expect(screen.getByLabelText('匿名预测').closest('section')).not.toHaveTextContent(/乙|丙|丁/);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '61',
      '75',
      '75'
    ]);
    fireEvent.click(screen.getByText('揭晓主角答案'));
    expect(onAction).toHaveBeenCalledWith('reveal-answer', version);
    update({
      stage: 'reveal',
      lastRoundSummary: {
        round: 1,
        spectrum: state.currentSpectrum,
        psychicId: '甲',
        targetValue: 68,
        clue: '',
        psychicScore: 0,
        maxGuessScore: 3,
        scoreDeltas: {},
        guesses: ['乙', '丙', '丁'].map((playerId, i) => ({
          playerId,
          value: i ? 75 : 61,
          score: 3,
          diff: 7
        }))
      }
    });
    expect(screen.getByText('最懂主角：乙、丙、丁')).toBeTruthy();
    expect(screen.getByText('主角真实刻度：68')).toBeTruthy();
    fireEvent.click(screen.getByText('进入下一轮'));
    expect(onAction).toHaveBeenCalledWith('next-round', version);
  });
});

describe('波长', () => {
  const game = wavelengthModule.createInitialState({
    ...params,
    config: { ...wavelengthModule.defaultConfig, targetMode: 'couple_meter' }
  });
  const state = wavelengthModule.projectState(game, '甲');

  it('遮罩同步隐藏自定义刻度和滑块，提交仍使用已选数值', async () => {
    const onAction = vi.fn().mockResolvedValue(true);
    render(<WavelengthView {...props} state={state} onAction={onAction} />);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '83' } });
    fireEvent.click(screen.getByText('遮罩防偷看'));
    expect(screen.queryByText(/83/)).not.toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByText('发出线索')));
    expect(onAction).toHaveBeenCalledWith(
      'submit-clue',
      expect.objectContaining({ targetValue: 83 })
    );
  });

  it('只有房主在出题阶段且当前出题人离线时可以跳过', async () => {
    const onAction = vi.fn().mockResolvedValue(true);
    const view = (
      online: boolean,
      isAdmin: boolean,
      stage: WavelengthClientState['stage'] = 'clue'
    ) => (
      <WavelengthView
        {...props}
        players={players.map((p) => (p.id === '乙' ? { ...p, online } : p))}
        isAdmin={isAdmin}
        state={{ ...state, psychicId: '乙', stage, targetValue: null }}
        onAction={onAction}
      />
    );
    const { rerender } = render(view(true, true));
    expect(screen.queryByText(/跳过本轮/)).not.toBeInTheDocument();
    rerender(view(false, false));
    expect(screen.queryByText(/跳过本轮/)).not.toBeInTheDocument();
    rerender(view(false, true));
    await act(async () => fireEvent.click(screen.getByText(/跳过本轮/)));
    expect(onAction).toHaveBeenCalledWith('skip-clue');
    rerender(view(false, true, 'guessing'));
    expect(screen.queryByText(/跳过本轮/)).not.toBeInTheDocument();
  });

  it('在半圆左右两端跨过基线不跳到对侧，锁定值同步不清空其他玩家的草稿', () => {
    const view = (myGuess: number | null) => (
      <WavelengthView
        {...props}
        onAction={vi.fn()}
        state={{ ...state, stage: 'guessing', psychicId: '乙', targetValue: null, myGuess }}
      />
    );
    const { rerender } = render(view(null));
    const dial = screen.getByLabelText('波长刻度转盘');
    Object.assign(dial, {
      setPointerCapture: vi.fn(),
      getBoundingClientRect: () => new DOMRect(0, 0, 400, 232)
    });
    fireEvent.pointerDown(dial, { pointerId: 1, clientX: 70, clientY: 198 });
    for (const dy of [1, 6, 12, 13]) {
      fireEvent.pointerMove(dial, { pointerId: 1, clientX: 70, clientY: 198 + dy });
      expect(screen.getByRole('slider')).toHaveValue('0');
      fireEvent.pointerMove(dial, { pointerId: 1, clientX: 330, clientY: 198 + dy });
      expect(screen.getByRole('slider')).toHaveValue('100');
    }
    rerender(view(null));
    expect(screen.getByRole('slider')).toHaveValue('100');
    rerender(view(67));
    expect(screen.getByRole('slider')).toHaveValue('67');
  });
});

describe('行动代号', () => {
  const game = codenamesModule.createInitialState({
    ...params,
    config: { ...codenamesModule.defaultConfig, teamAssignMode: 'auto' }
  });
  const leader = game.spymasters[game.currentTeam];
  const state = codenamesModule.projectState(game, leader);

  it('仅出线索时为房主提供强制跳过操作', async () => {
    const onAction = vi.fn().mockResolvedValue({ ok: true });
    const view = (isAdmin: boolean, stage: CodenamesClientState['stage']) => (
      <CodenamesView {...props} isAdmin={isAdmin} state={{ ...state, stage }} onAction={onAction} />
    );
    const { rerender } = render(view(false, 'clue'));
    expect(screen.queryByText('强制跳过本回合')).not.toBeInTheDocument();
    rerender(view(true, 'clue'));
    await act(async () => fireEvent.click(screen.getByText('强制跳过本回合')));
    expect(onAction).toHaveBeenCalledWith('force-skip-turn');
    rerender(view(true, 'guess'));
    expect(screen.queryByText('强制跳过本回合')).not.toBeInTheDocument();
  });

  it('密钥遮罩不影响终局揭示，下一局恢复默认关联词数和空草稿', async () => {
    const onAction = vi.fn().mockResolvedValue({ ok: true });
    const view = (current: CodenamesClientState) => (
      <CodenamesView {...props} selfPlayerId={leader} state={current} onAction={onAction} />
    );
    const { rerender } = render(view(state));
    const assassin = state.cards.find((c) => c.role === 'assassin')!;
    const card = () => screen.getByText(assassin.word).closest('button');
    fireEvent.click(screen.getByText('隐藏密钥防窥'));
    expect(card()?.style.background).toBe('var(--bg-elevated)');
    fireEvent.click(screen.getByText('0 / ∞'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '旧线索' } });
    rerender(view({ ...state, stage: 'ended', winner: 'red' }));
    expect(card()?.style.background).toBe('var(--cn-assassin-bg)');
    rerender(view({ ...state, startedAt: 2 }));
    expect(card()?.style.background).toBe('var(--cn-assassin-bg)');
    expect(screen.getByRole('textbox')).toHaveValue('');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '新线索' } });
    await act(async () => fireEvent.click(screen.getByText('发送线索')));
    expect(onAction).toHaveBeenCalledWith(
      'submit-clue',
      expect.objectContaining({ count: 2, unlimited: false })
    );
  });
});

it('积分板移除任一转分对象后，显示值、实际请求一致且仍是两个有效成员', async () => {
  const game = partyToolboxModule.createInitialState({
    ...params,
    config: { ...partyToolboxModule.defaultConfig, defaultTab: 'scoreboard' }
  });
  const state = partyToolboxModule.projectState(game, '甲');
  const onAction = vi.fn().mockResolvedValue(true);
  const view = (ids: string[]) => (
    <PartyToolboxView
      {...props}
      onAction={onAction}
      state={{ ...state, scoreEntries: state.scoreEntries.filter((e) => ids.includes(e.entryId)) }}
    />
  );
  const { rerender } = render(view(['p-甲', 'p-乙', 'p-丙', 'p-丁']));
  fireEvent.click(screen.getByText('转分'));
  for (const ids of [
    ['p-乙', 'p-丙', 'p-丁'],
    ['p-丙', 'p-丁']
  ]) {
    rerender(view(ids));
    if (ids.includes('p-乙')) {
      fireEvent.change(screen.getByLabelText('接收成员'), { target: { value: 'p-丁' } });
      expect(screen.getByLabelText('转出成员')).toHaveValue('p-丙');
      fireEvent.change(screen.getByLabelText('接收成员'), { target: { value: 'p-乙' } });
    }
    const fromEntryId = screen.getByRole<HTMLSelectElement>('combobox', { name: '转出成员' }).value;
    const toEntryId = screen.getByRole<HTMLSelectElement>('combobox', { name: '接收成员' }).value;
    expect(ids).toContain(fromEntryId);
    expect(ids).toContain(toEntryId);
    expect(fromEntryId).not.toBe(toEntryId);
    await act(async () => fireEvent.click(screen.getByText('确认转分')));
    expect(onAction).toHaveBeenLastCalledWith(
      'transfer-score',
      expect.objectContaining({ fromEntryId, toEntryId })
    );
  }
});

describe('真心话大冒险轮转与结算', () => {
  function snapshot(stage: TruthOrDareClientState['stage']): TruthOrDareClientState {
    const config = {
      ...truthOrDareModule.defaultConfig,
      spinMode: 'fair',
      escalateEvery: 'cycle',
      autoEscalate: true
    } as const;
    const game = truthOrDareModule.createInitialState({ ...params, config });
    return {
      ...truthOrDareModule.projectState(game, '甲'),
      config,
      stage,
      roundNumber: stage === 'idle' ? 32 : 33,
      coveredCount: 0,
      completedCycles: 8,
      effectiveIntensity: 'spicy',
      nextIntensity: 'intimate',
      selectedPlayerId: stage === 'idle' ? null : '乙',
      currentPrompt:
        stage === 'prompt'
          ? {
              choice: 'truth',
              text: '谁最能藏私房钱？',
              relation: 'friends',
              intensity: 'spicy',
              origin: 'builtin'
            }
          : null
    };
  }

  it('空闲时预览下一轮，圈数与档位取自快照，未选题的跳过展示原因', () => {
    const state = snapshot('idle');
    state.history = [
      {
        id: 'skip',
        round: 32,
        playerId: '乙',
        choice: null,
        status: 'skipped',
        text: '玩家暂离，房主跳过本轮',
        origin: 'builtin',
        createdAt: 1
      }
    ];
    render(<TruthOrDareView {...props} state={state} onAction={vi.fn()} />);
    for (const label of [
      '第 33 轮',
      '公平轮转',
      '本圈已覆盖 0/4 人',
      '已完成 8 圈',
      '每圈升温 · 下一档：深夜放飞'
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: /暂离跳过/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /挑战统计与历史/ }));
    expect(screen.getByText(/未选题/)).toBeInTheDocument();
    expect(screen.getByText('玩家暂离，房主跳过本轮')).toBeInTheDocument();
  });

  it('仅多人房主可点名，下一次抽取自动清空指定', async () => {
    const state = snapshot('idle');
    const onAction = vi.fn().mockResolvedValue(true);
    const view = (isAdmin = true) => (
      <TruthOrDareView {...props} state={{ ...state }} isAdmin={isAdmin} onAction={onAction} />
    );
    const { rerender } = render(view(false));
    expect(screen.queryByLabelText('房主指定')).toBeNull();
    rerender(view());
    fireEvent.change(screen.getByLabelText('房主指定'), { target: { value: '乙' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '确认点名' }));
    });
    expect(onAction).toHaveBeenCalledWith('spin', { targetPlayerId: '乙' });
    state.spinSeq++;
    rerender(view());
    expect(screen.getByLabelText('房主指定')).toHaveValue('');
    state.isDuoMode = true;
    rerender(view());
    expect(screen.queryByLabelText('房主指定')).toBeNull();
  });

  it('切换抽选模式与升温策略后更新预览', () => {
    const state = snapshot('idle');
    const view = () => <TruthOrDareView {...props} state={state} onAction={vi.fn()} />;
    state.config = { ...state.config, spinMode: 'weighted', escalateEvery: 'two-rounds' };
    const { rerender } = render(view());
    expect(screen.getByText('权重随机')).toBeInTheDocument();
    expect(screen.getByText(/每两轮升温/)).toBeInTheDocument();
    state.nextIntensity = null;
    state.effectiveIntensity = 'intimate';
    rerender(view());
    expect(screen.getByText('已达最高档')).toBeInTheDocument();
    state.config = { ...state.config, spinMode: 'random', autoEscalate: false };
    rerender(view());
    expect(screen.getByText('普通随机')).toBeInTheDocument();
    expect(screen.getByText('自动升温已关闭')).toBeInTheDocument();
  });

  it.each(['choosing', 'prompt'] as const)(
    '%s 仅房主可取消重抽或标注暂离，普通跳过仍认罚',
    async (stage) => {
      const state = snapshot(stage);
      const onAction = vi.fn().mockResolvedValue(true);
      const { rerender } = render(
        <TruthOrDareView
          {...props}
          state={state}
          selfPlayerId="乙"
          isAdmin={false}
          onAction={onAction}
        />
      );
      expect(screen.queryByRole('button', { name: /取消并重新抽人|暂离跳过/ })).toBeNull();
      const click = async (name: RegExp) => {
        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name }));
        });
      };
      if (stage === 'prompt') {
        await click(/跳过认罚/);
        expect(onAction).toHaveBeenLastCalledWith('complete-round', {
          status: 'skipped',
          softPenalty: true
        });
      }
      rerender(<TruthOrDareView {...props} state={state} onAction={onAction} />);
      await click(/取消并重新抽人/);
      expect(onAction).toHaveBeenLastCalledWith('reselect-player', undefined);
      await click(/暂离跳过/);
      expect(onAction).toHaveBeenLastCalledWith('complete-round', {
        status: 'skipped',
        reason: 'absent'
      });
    }
  );
});

describe('波长 · 全桌三观', () => {
  type Table = NonNullable<WavelengthClientState['table']>;
  type Round = Table['history'][number];
  const game = wavelengthModule.createInitialState({
    ...params,
    config: { ...wavelengthModule.defaultConfig, targetMode: 'table' }
  });
  const base = wavelengthModule.projectState(game, '甲');
  const version = { matchId: 'match', expectedRound: 1, expectedReroll: 0 };
  const round: Round = {
    round: 1,
    spectrum: base.currentSpectrum,
    values: [0, 0, 40, 95],
    median: 20,
    closest: [[0, 0]],
    widest: [[0, 95]],
    outliers: [95],
    splits: [{ left: 0, right: 40, gap: 40 }],
    authors: []
  };
  function setup(
    patch: Partial<WavelengthClientState> = {},
    table: Partial<Table> = {},
    isAdmin = true
  ) {
    const onAction = vi.fn().mockResolvedValue(true);
    const state: WavelengthClientState = {
      ...base,
      stage: 'guessing',
      targetMode: 'table',
      matchId: 'match',
      currentRound: 1,
      totalRounds: 4,
      allowReroll: true,
      ...patch,
      table: {
        visibility: 'anonymous',
        submittedCount: 0,
        guessAuthors: true,
        mySkipped: false,
        history: [],
        ...table
      }
    };
    const view = (s: WavelengthClientState) => (
      <WavelengthView {...props} isAdmin={isAdmin} state={s} onAction={onAction} />
    );
    const { rerender } = render(view(state));
    return {
      onAction,
      update: (next: Partial<Table>) =>
        rerender(view({ ...state, table: { ...state.table!, ...next } }))
    };
  }
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  it('遮屏、锁定零刻度并携带版本', () => {
    const { onAction } = setup();
    expect(screen.queryByText(/我的得分|心灵感应者/)).not.toBeInTheDocument();
    click('私下选择我的刻度');
    fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } });
    fireEvent.blur(window);
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    click('私下选择我的刻度');
    click('锁定刻度 0');
    expect(onAction).toHaveBeenCalledWith('submit-guess', { ...version, value: 0 });
  });
  it.each([
    ['跳过本轮', 'skip-answer'],
    ['换题（限一次）', 'reroll-spectrum'],
    ['提前揭晓', 'reveal-now']
  ])('%s 携带版本', (name, type) => {
    const { onAction } = setup();
    click(name);
    expect(onAction).toHaveBeenCalledWith(type, version);
  });
  it('有人跳过就关闭换题，本人不能再答', () => {
    setup({}, { mySkipped: true, submittedCount: 1 });
    expect(screen.getByText('本轮已跳过')).toBeInTheDocument();
    expect(screen.queryByText(/换题|私下选择/)).not.toBeInTheDocument();
  });
  it('分布不按座位展示，未获同意不确认猜测，公开后只按明确归属确认', () => {
    const myAuthorGuess = { value: 95, playerId: '乙' };
    const { update, onAction } = setup({ stage: 'reveal' }, { history: [round], myAuthorGuess });
    expect(screen.getByText(/中位数 20/)).toBeInTheDocument();
    expect(screen.getByText(/相差 40 点/)).toBeInTheDocument();
    expect(screen.queryByText(/甲|乙|丙|丁/)).not.toBeInTheDocument();
    expect(screen.getByText(/尚未确认/)).toBeInTheDocument();
    update({ history: [{ ...round, authors: [myAuthorGuess] }] });
    expect(screen.getByText(/猜中了/)).toBeInTheDocument();
    click('下一轮');
    expect(onAction).toHaveBeenCalledWith('next-round', version);
  });
  it('并列极端只公开一个仍可猜，排除自己、公开玩家与已完全公开的刻度', () => {
    const { onAction } = setup(
      { stage: 'reveal', myGuess: 40 },
      {
        history: [
          {
            ...round,
            authors: [
              { value: 0, playerId: '丙' },
              { value: 95, playerId: '丁' }
            ]
          }
        ]
      },
      false
    );
    click(/私下查看/);
    expect(screen.queryByRole('option', { name: /甲|丙|丁|95|40/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/同意向全桌|下一轮/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('极端刻度'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('猜测对象'), { target: { value: '乙' } });
    click('提交猜测');
    expect(onAction).toHaveBeenCalledWith('guess-author', { ...version, value: 0, playerId: '乙' });
  });
  it('不提供本人独占的极端刻度作为猜人选项', () => {
    setup({ stage: 'reveal', myGuess: 95 }, { history: [round] });
    click(/私下查看/);
    expect(screen.queryByRole('option', { name: /95/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText('极端刻度')).toHaveTextContent('0');
  });
  it('极端本人在私下展开后可主动同意公开', () => {
    const { onAction } = setup({ stage: 'reveal', myGuess: 0 }, { history: [round] });
    expect(screen.queryByText(/同意向全桌/)).not.toBeInTheDocument();
    click(/私下查看/);
    click(/同意向全桌/);
    expect(onAction).toHaveBeenCalledWith('reveal-author', version);
  });
  it.each([[], [8], [8, 8, 8]].map((values) => ({ values })))(
    '零或单一刻度 $values 不开放猜人',
    ({ values }) => {
      setup(
        { stage: 'reveal' },
        {
          history: [
            {
              ...round,
              values,
              median: values[0] ?? null,
              closest: [],
              widest: [],
              outliers: [],
              splits: []
            }
          ]
        }
      );
      expect(screen.queryByText(/私下查看/)).not.toBeInTheDocument();
      expect(screen.getByText(values.length ? /中位数 8/ : /本轮无人作答/)).toBeInTheDocument();
    }
  );
  it('实名结束回看已授权分布，无总积分榜', () => {
    setup(
      { stage: 'finished', leaderboard: [] },
      {
        visibility: 'named',
        guessAuthors: false,
        history: [{ ...round, authors: [{ value: 95, playerId: '乙' }] }]
      }
    );
    expect(screen.getByLabelText('全桌刻度分布')).toHaveTextContent('乙');
    expect(screen.queryByText(/总积分榜|下一轮|私下查看/)).not.toBeInTheDocument();
  });
});
