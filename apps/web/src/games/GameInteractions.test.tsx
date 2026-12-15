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
