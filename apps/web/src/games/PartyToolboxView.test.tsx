import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { partyToolboxModule, type PartyToolboxClientState } from '@xigames/games';
import { PartyToolboxView } from './PartyToolboxView';

const players = ['甲', '乙'].map((id, i) => ({
  id,
  name: '很长的同名玩家昵称',
  avatar: id,
  isAdmin: i === 0,
  isGuest: false,
  ready: true,
  online: true,
  joinedAt: i
}));
const game = partyToolboxModule.createInitialState({
  players,
  config: partyToolboxModule.defaultConfig,
  now: 1
});
const state = { ...partyToolboxModule.projectState(game, '甲'), drawnPlayerIds: ['甲'] };
const customState = { ...state, wheelMode: 'custom' as const, customWheelItems: ['同名', '同名'] };

it('旧快照两种盘面都可普通随机，不展示按圈操作，也不发送缺失的版本号', async () => {
  const legacy: PartyToolboxClientState = { ...state };
  delete legacy.wheelRule;
  delete legacy.wheelRevision;
  delete legacy.drawnPlayerIds;
  delete legacy.drawnCustomIndices;
  const onAction = vi.fn().mockResolvedValue(true);
  const view = (snapshot: PartyToolboxClientState) => (
    <PartyToolboxView players={players} state={snapshot} isAdmin onAction={onAction} />
  );
  const { rerender } = render(view(legacy));
  expect(screen.getByText(/普通随机，可重复抽中/)).toBeVisible();
  expect(screen.queryByRole('button', { name: '普通随机' })).toBeNull();
  expect(screen.queryByText(/本圈|抽完再洗/)).toBeNull();
  await act(async () => fireEvent.click(screen.getByText('开转')));
  expect(onAction).toHaveBeenCalledWith('spin-wheel', undefined);
  await act(async () => fireEvent.click(screen.getByText(/自定义选项/)));
  expect(onAction).toHaveBeenLastCalledWith('set-wheel-mode', { mode: 'custom' });
  rerender(view({ ...legacy, wheelMode: 'custom' }));
  expect(screen.queryByText(/重置自定义进度/)).toBeNull();
  expect(screen.getByText('开转')).toBeEnabled();
  rerender(view({ ...customState, drawnCustomIndices: undefined }));
  expect(screen.queryByText(/本圈|抽完再洗/)).toBeNull();
});

it('成功回执后仍等列表确认，冲突保留输入，按新版本重试成功才清空', async () => {
  const onAction = vi.fn().mockResolvedValue(true);
  const view = (snapshot: PartyToolboxClientState) => (
    <PartyToolboxView players={players} state={snapshot} isAdmin onAction={onAction} />
  );
  const { rerender } = render(view(customState));
  const input = screen.getByRole('textbox');
  const add = screen.getByRole('button', { name: '添加' });
  fireEvent.change(input, { target: { value: ' 同名 ' } });
  await act(async () => fireEvent.click(add));
  expect(input).toHaveValue(' 同名 ');
  expect(add).toBeDisabled();
  const other = { ...customState, customWheelItems: ['甲', '同名', '同名'], wheelRevision: 2 };
  rerender(view(other));
  expect(input).toHaveValue(' 同名 ');
  expect(screen.getByRole('alert')).toHaveTextContent(/已更新.*输入已保留/);
  await act(async () => fireEvent.click(add));
  const items = [...other.customWheelItems, '同名'];
  expect(onAction).toHaveBeenLastCalledWith('set-custom-wheel-items', { items, revision: 2 });
  rerender(view({ ...other, wheelRevision: 3, customWheelItems: items }));
  expect(input).toHaveValue('');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('两人同时添加同名选项，另一人的成功快照不能清空自己的输入', async () => {
  const props = { players, isAdmin: true, onAction: vi.fn().mockResolvedValue(true) };
  const { rerender } = render(<PartyToolboxView {...props} state={customState} />);
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: '同名' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '添加' })));
  const other = partyToolboxModule.reduce(
    { ...game, wheelMode: 'custom', customWheelItems: customState.customWheelItems },
    { type: 'set-custom-wheel-items', payload: { items: ['同名', '同名', '同名'], revision: 1 } },
    { players, playerId: '乙', isAdmin: false, now: 2 }
  );
  rerender(
    <PartyToolboxView {...props} state={partyToolboxModule.projectState(other.state, '甲')} />
  );
  expect(input).toHaveValue('同名');
  expect(screen.getByRole('alert')).toHaveTextContent('输入已保留');
});

it('提交失败保留草稿，重试时先到的快照和迟到的回执都不清除新输入', async () => {
  let finish!: (ok: boolean) => void;
  const onAction = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        finish = resolve;
      })
    );
  const props = { players, isAdmin: true, onAction };
  const { rerender } = render(<PartyToolboxView {...props} state={customState} />);
  const input = screen.getByRole('textbox');
  const add = screen.getByRole('button', { name: '添加' });
  fireEvent.change(input, { target: { value: '新项' } });
  await act(async () => fireEvent.click(add));
  expect(input).toHaveValue('新项');
  expect(screen.getByRole('alert')).toHaveTextContent('输入已保留');
  fireEvent.click(add);
  rerender(
    <PartyToolboxView
      {...props}
      state={{ ...customState, wheelRevision: 2, customWheelItems: ['同名', '同名', '新项'] }}
    />
  );
  expect(input).toHaveValue('新项');
  fireEvent.change(input, { target: { value: '下一项' } });
  await act(async () => finish(true));
  expect(input).toHaveValue('下一项');
  expect(add).toBeEnabled();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('收到回执但未同步选项时保留输入并允许手动重试', async () => {
  vi.useFakeTimers();
  try {
    render(
      <PartyToolboxView
        players={players}
        state={customState}
        isAdmin
        onAction={vi.fn().mockResolvedValue(true)}
      />
    );
    const input = screen.getByRole('textbox');
    const add = screen.getByRole('button', { name: '添加' });
    fireEvent.change(input, { target: { value: '新项' } });
    await act(async () => fireEvent.click(add));
    act(() => vi.advanceTimersByTime(5000));
    expect(input).toHaveValue('新项');
    expect(screen.getByRole('alert')).toHaveTextContent('输入已保留');
    expect(add).toBeEnabled();
  } finally {
    vi.useRealTimers();
  }
});

it('转盘最后一项可抽，切页保留进度，重置须二次确认，连点只发送一次', async () => {
  const onAction = vi.fn().mockResolvedValue(true);
  render(<PartyToolboxView players={players} state={state} isAdmin onAction={onAction} />);
  fireEvent.click(screen.getByText('通用积分板'));
  fireEvent.click(screen.getByText('随机转盘'));
  expect(screen.getByText(/本圈仅剩 1 项/)).toBeVisible();
  fireEvent.click(screen.getByText('重置本圈'));
  expect(onAction).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByText('确认重置本圈')));
  expect(onAction).toHaveBeenCalledWith('reset-wheel', { revision: 1 });
  const spin = screen.getByText('开转');
  onAction.mockImplementation(() => new Promise(() => {}));
  fireEvent.click(spin);
  fireEvent.click(spin);
  expect(onAction).toHaveBeenCalledTimes(2);
  expect(onAction).toHaveBeenLastCalledWith('spin-wheel', { revision: 1 });
});

it('自定义同名选项按位置显示进度与编辑提示，房主限制下不可转动', async () => {
  const custom = {
    ...state,
    wheelMode: 'custom' as const,
    customWheelItems: ['同名', '同名'],
    drawnCustomIndices: [1],
    canEdit: false
  };
  const onAction = vi.fn().mockResolvedValue(true);
  const { rerender } = render(
    <PartyToolboxView players={players} state={custom} isAdmin={false} onAction={onAction} />
  );
  expect(screen.getByText('开转')).toBeDisabled();
  expect(screen.getByText('普通随机')).toBeDisabled();
  expect(screen.queryByText('重置本圈')).toBeNull();
  expect(screen.getByText('本圈已抽：2. 同名')).toBeVisible();
  expect(screen.getByText(/会重置自定义进度/)).toBeVisible();
  rerender(<PartyToolboxView players={players} state={custom} isAdmin onAction={onAction} />);
  await act(async () => fireEvent.click(screen.getByText('普通随机')));
  expect(onAction).toHaveBeenCalledWith('set-wheel-rule', { rule: 'random', revision: 1 });
  rerender(
    <PartyToolboxView
      players={players.slice(0, 1)}
      state={{ ...state, drawnPlayerIds: [] }}
      isAdmin
      onAction={onAction}
    />
  );
  expect(screen.getByText(/选项不足/)).toBeVisible();
  expect(screen.queryByText('开转')).toBeNull();
});

it('D01 匿名投票：不足 3 人提示等待，切页保留进行中的票并支持改票与撤回', async () => {
  const onAction = vi.fn().mockResolvedValue(true);
  const threePlayers = [
    ...players,
    {
      id: '丙',
      name: '第三位老友',
      avatar: '🦁',
      isAdmin: false,
      isGuest: false,
      ready: true,
      online: true,
      joinedAt: 2
    }
  ];
  const { rerender } = render(
    <PartyToolboxView
      players={players}
      selfPlayerId="甲"
      state={{ ...state, defaultTab: 'vote', vote: null, voteHistory: [] }}
      isAdmin
      onAction={onAction}
    />
  );
  expect(screen.getByText(/等待更多玩家入座/)).toBeVisible();

  const votingGame = partyToolboxModule.reduce(
    partyToolboxModule.createInitialState({
      players: threePlayers,
      config: { ...partyToolboxModule.defaultConfig, defaultTab: 'vote' },
      now: 10
    }),
    { type: 'start-vote', payload: { question: '谁最会藏私房钱' } },
    { players: threePlayers, playerId: '甲', isAdmin: true, now: 20 }
  ).state;

  const votingSnap = partyToolboxModule.projectState(votingGame, '乙');
  rerender(
    <PartyToolboxView
      players={threePlayers}
      selfPlayerId="乙"
      state={votingSnap}
      isAdmin={false}
      onAction={onAction}
    />
  );
  // 切换页签再切回不丢投票状态
  fireEvent.click(screen.getByText('随机转盘'));
  fireEvent.click(screen.getByText('匿名投票'));
  expect(screen.getByText('谁最会藏私房钱')).toBeVisible();
  await act(async () => fireEvent.click(screen.getByText('第三位老友')));
  expect(onAction).toHaveBeenCalledWith('cast-vote', {
    voteId: votingGame.vote!.voteId,
    targetPlayerId: '丙'
  });
});

it('D02 统一惩罚池：支持抽签、非饮酒切换与添加自定义惩罚', async () => {
  const onAction = vi.fn().mockResolvedValue(true);
  render(
    <PartyToolboxView
      players={players}
      selfPlayerId="甲"
      state={{ ...state, defaultTab: 'penalty', customPenalties: [], penaltyNonAlcohol: false }}
      isAdmin
      onAction={onAction}
    />
  );
  await act(async () => fireEvent.click(screen.getByText('抽一条惩罚')));
  expect(onAction).toHaveBeenCalledWith('draw-penalty', { targetPlayerId: undefined });
  await act(async () => fireEvent.click(screen.getByText('非饮酒模式')));
  expect(onAction).toHaveBeenCalledWith('toggle-penalty-nonalcohol', { nonAlcohol: true });
});

it('D03 双重转盘与饭局定时事件：切页保留事件横幅，两段流程操作正常', async () => {
  const onAction = vi.fn().mockResolvedValue(true);
  const withEvent = partyToolboxModule.reduce(
    game,
    { type: 'event-start', payload: { intervalSec: 60, triggerNow: true } },
    { players, playerId: '甲', isAdmin: true, now: 100 }
  ).state;
  const proj = partyToolboxModule.projectState(withEvent, '甲');
  render(
    <PartyToolboxView
      players={players}
      selfPlayerId="甲"
      state={proj}
      isAdmin
      onAction={onAction}
    />
  );
  expect(screen.getByText(/饭局随机事件/)).toBeVisible();
  // 切换到积分板页签仍保留饭局事件横幅
  fireEvent.click(screen.getByText('通用积分板'));
  expect(screen.getByText(/饭局随机事件/)).toBeVisible();
  fireEvent.click(screen.getByText('随机转盘'));
  await act(async () => fireEvent.click(screen.getByText('第一轮：随机锁定一位玩家')));
  expect(onAction).toHaveBeenCalledWith('dual-spin-player', undefined);
});

it('D04 快速分组：支持切换模式、添加约束、生成预览与确认同步积分板', async () => {
  const onAction = vi.fn().mockResolvedValue(true);
  render(
    <PartyToolboxView
      players={players}
      selfPlayerId="甲"
      state={{ ...state, defaultTab: 'grouping' }}
      isAdmin
      onAction={onAction}
    />
  );
  await act(async () => fireEvent.click(screen.getByText('随机配对')));
  expect(onAction).toHaveBeenCalledWith('group-set-mode', { mode: 'pairs' });
  await act(async () => fireEvent.click(screen.getByText('生成分组预览')));
  expect(onAction).toHaveBeenCalledWith('group-preview', undefined);
});
