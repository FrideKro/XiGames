import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { tabooHeadModule } from '@xigames/games';
import { TabooHeadView } from './TabooHeadView';
const players = ['甲', '乙', '丙'].map((id, i) => ({
  id,
  name: i === 1 ? '长昵称测试玩家乙' : id,
  avatar: id,
  isAdmin: i === 0,
  isGuest: false,
  ready: true,
  online: true,
  joinedAt: i
}));
const config = { ...tabooHeadModule.defaultConfig, mode: 'points', durationMinutes: '15' } as const;
const game = tabooHeadModule.createInitialState({ players, now: Date.now(), config });
const props = { players, selfPlayerId: '甲', isAdmin: true, onAction: vi.fn(), onRestart: vi.fn() };
it('畅玩显示截止规则、隐藏生命并二次确认结算', () => {
  const state = tabooHeadModule.projectState(game, '甲');
  render(<TabooHeadView {...props} state={state} />);
  expect(screen.queryByText(/我的秘密狩猎任务/)).not.toBeInTheDocument();
  expect(screen.getByText(/到时结算/)).toBeInTheDocument();
  expect(screen.queryByText(/存活|剩余生命/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('房主提前结算本局'));
  expect(props.onAction).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/再次点击确认立即结算/));
  expect(props.onAction).toHaveBeenCalledWith('end-game', { matchId: game.matchId });
});
const huntingState = {
  ...tabooHeadModule.projectState(game, '甲'),
  config: { ...config, hunting: true },
  myTargetId: '乙'
};
const task = () => screen.getByRole('button', { name: /我的秘密狩猎任务/ });

it('长按查看目标、当前禁忌和悬赏，松手隐藏，仍可抓其他人', () => {
  const onAction = vi.fn();
  render(<TabooHeadView {...props} state={huntingState} onAction={onAction} />);
  expect(task()).not.toHaveTextContent('长昵称测试玩家乙');
  fireEvent.pointerDown(task());
  expect(task()).toHaveTextContent('目标：长昵称测试玩家乙');
  expect(task()).toHaveTextContent(huntingState.players['乙']!.currentCard!.content);
  expect(task()).toHaveTextContent('额外 +2 分');
  fireEvent.pointerUp(task());
  expect(task()).not.toHaveTextContent('长昵称测试玩家乙');
  fireEvent.click(screen.getAllByText('抓现行！')[1]!);
  expect(onAction).toHaveBeenCalledWith('accuse', {
    matchId: game.matchId,
    targetPlayerId: '丙',
    cardVersion: 0
  });
  fireEvent.click(screen.getByText('遮住他人词板'));
  expect(screen.queryByText('我的秘密狩猎任务')).not.toBeInTheDocument();
});

it('其他人换卡时收起任务，重新长按显示最新目标和卡面', () => {
  const { rerender } = render(<TabooHeadView {...props} state={huntingState} />);
  fireEvent.pointerDown(task());
  const slot = huntingState.players['丙']!;
  const refreshed = {
    ...huntingState,
    players: {
      ...huntingState.players,
      丙: { ...slot, cardVersion: 1, currentCard: { ...slot.currentCard!, content: '新禁忌' } }
    }
  };
  rerender(<TabooHeadView {...props} state={refreshed} />);
  expect(task()).toHaveAttribute('aria-pressed', 'false');
  fireEvent.pointerDown(task());
  rerender(<TabooHeadView {...props} state={{ ...refreshed, myTargetId: '丙' }} />);
  expect(task()).toHaveAttribute('aria-pressed', 'false');
  fireEvent.pointerDown(task());
  expect(task()).toHaveTextContent('目标：丙');
  expect(task()).toHaveTextContent('新禁忌');
});

it('无目标时隐藏任务，出局后不能发起抓现行', () => {
  const { rerender } = render(
    <TabooHeadView {...props} state={{ ...huntingState, myTargetId: null }} />
  );
  expect(screen.queryByText('我的秘密狩猎任务')).not.toBeInTheDocument();
  const state = {
    ...huntingState,
    mySlot: { ...huntingState.mySlot, eliminated: true }
  };
  rerender(<TabooHeadView {...props} state={state} />);
  expect(screen.queryByText('我的秘密狩猎任务')).not.toBeInTheDocument();
  for (const button of screen.getAllByRole('button', { name: '抓现行！' })) {
    expect(button).toBeDisabled();
  }
  const classic = { ...state, config: tabooHeadModule.defaultConfig, myTargetId: null };
  rerender(<TabooHeadView {...props} state={classic} />);
  for (const button of screen.getAllByRole('button', { name: '抓现行！' })) {
    expect(button).toBeEnabled();
  }
});

it('单开连环陷阱显示完整条件，不开启反猜', () => {
  const state = tabooHeadModule.projectState(game, '甲');
  const slot = state.players['乙']!;
  const card = { ...slot.currentCard!, trap: 'deny', content: '连续两次否认同一件事' };
  const traps = {
    ...state,
    config: { ...config, traps: true },
    players: { ...state.players, 乙: { ...slot, currentCard: card } }
  };
  render(<TabooHeadView {...props} state={traps} />);
  expect(screen.getByText('连环陷阱')).toBeInTheDocument();
  expect(screen.getByText(card.content)).toBeInTheDocument();
  expect(screen.queryByText(/反猜/)).not.toBeInTheDocument();
});

function rescueState(self: string, target: string, submitted = false, canJudge = false) {
  return {
    ...tabooHeadModule.projectState(game, self),
    config: { ...config, rescue: true },
    pendingRescue: {
      id: 'pending-1',
      targetPlayerId: target,
      accuserPlayerId: '丙',
      deadline: Date.now() + 30_000,
      submitted,
      canJudge
    }
  };
}

const rescueRef = { matchId: game.matchId, accusationId: 'pending-1' };

it.each([
  ['已口述，提交反猜', 'rescue-guess'],
  ['放弃自救', 'rescue-pass']
])('本人反猜时不揭晓，冻结常规操作并绑定指认提交 %s', (label, action) => {
  const state = rescueState('甲', '甲');
  const secret = '本人禁忌不可见';
  const slot = state.players['甲']!;
  const card = tabooHeadModule.projectState(game, '乙').players['甲']!.currentCard!;
  state.players = { ...state.players, 甲: { ...slot, currentCard: { ...card, content: secret } } };
  const onAction = vi.fn();
  const { container } = render(<TabooHeadView {...props} state={state} onAction={onAction} />);
  expect(container).not.toHaveTextContent(secret);
  expect(screen.queryByText(/抓现行！|换词|我认了|判定猜中/)).not.toBeInTheDocument();
  expect(screen.getByText('房主提前结算本局')).toBeEnabled();
  fireEvent.click(screen.getByText(label));
  expect(onAction).toHaveBeenCalledWith(action, rescueRef);
});

it.each([
  ['甲', '乙', true],
  ['乙', '甲', false]
] as const)('玩家 %s 仅在 %s 提交且有裁定权后可判定', (self, target, correct) => {
  const state = rescueState(self, target);
  const onAction = vi.fn();
  const view = (submitted: boolean, canJudge: boolean) => (
    <TabooHeadView
      {...props}
      selfPlayerId={self}
      isAdmin={self === '甲'}
      onAction={onAction}
      state={{ ...state, pendingRescue: { ...state.pendingRescue, submitted, canJudge } }}
    />
  );
  const { rerender } = render(view(false, true));
  expect(screen.queryByText(/判定猜中|提交反猜/)).not.toBeInTheDocument();
  rerender(view(true, false));
  expect(screen.queryByText('判定猜中')).not.toBeInTheDocument();
  rerender(view(true, true));
  fireEvent.click(screen.getByText(correct ? '判定猜中' : '判定未猜中'));
  expect(onAction).toHaveBeenCalledWith('rescue-judge', { ...rescueRef, correct });
});

it('房主反猜提交后等其他玩家裁定，倒计时结束不再接受操作', () => {
  const state = rescueState('甲', '甲', true);
  const { rerender } = render(<TabooHeadView {...props} state={state} />);
  expect(screen.getByText('已提交，等待其他玩家裁定')).toBeInTheDocument();
  expect(screen.queryByText(/提交反猜|放弃自救|判定猜中/)).not.toBeInTheDocument();
  const expired = { ...state.pendingRescue, deadline: Date.now() - 1, submitted: false };
  rerender(<TabooHeadView {...props} state={{ ...state, pendingRescue: expired }} />);
  expect(screen.getByText('时间到，等待结算')).toBeInTheDocument();
  expect(screen.queryByText(/提交反猜|放弃自救/)).not.toBeInTheDocument();
});

it('被指认时自首需要二次确认，操作携带当前卡版本', () => {
  const pending = tabooHeadModule.reduce(
    game,
    { type: 'accuse', payload: { matchId: game.matchId, targetPlayerId: '乙', cardVersion: 0 } },
    { playerId: '甲', isAdmin: true, players, now: game.startedAt + 1 }
  ).state;
  const onAction = vi.fn();
  render(
    <TabooHeadView
      {...props}
      selfPlayerId="乙"
      isAdmin={false}
      state={tabooHeadModule.projectState(pending, '乙')}
      onAction={onAction}
    />
  );
  expect(screen.queryByText(/房主提前结算/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByText(/我认了/));
  expect(onAction).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('再次点击确认自首'));
  expect(onAction).toHaveBeenCalledWith('self-confess', { matchId: game.matchId, cardVersion: 0 });
});
it('开抓和换词绑定局与目标卡，跟票、撤回和裁定绑定本次指认', () => {
  const onAction = vi.fn();
  const state = tabooHeadModule.projectState(game, '甲');
  const { rerender } = render(<TabooHeadView {...props} state={state} onAction={onAction} />);
  const payload = { matchId: game.matchId, targetPlayerId: '乙', cardVersion: 0 };
  fireEvent.click(screen.getAllByText('换词')[0]!);
  expect(onAction).toHaveBeenLastCalledWith('replace-card', payload);
  fireEvent.click(screen.getAllByText('抓现行！')[0]!);
  expect(onAction).toHaveBeenLastCalledWith('accuse', payload);
  const pending = tabooHeadModule.reduce(
    game,
    { type: 'accuse', payload },
    {
      playerId: '甲',
      isAdmin: true,
      players,
      now: game.startedAt + 1
    }
  ).state;
  const ref = { matchId: game.matchId, accusationId: pending.activeAccusation!.id };
  rerender(
    <TabooHeadView
      {...props}
      state={tabooHeadModule.projectState(pending, '甲')}
      onAction={onAction}
    />
  );
  fireEvent.click(screen.getByText('房主判中'));
  expect(onAction).toHaveBeenLastCalledWith('host-resolve-accusation', { ...ref, approve: true });
  fireEvent.click(screen.getByText('撤回指认'));
  expect(onAction).toHaveBeenLastCalledWith('cancel-accusation', ref);
  rerender(
    <TabooHeadView
      {...props}
      selfPlayerId="丙"
      isAdmin={false}
      state={tabooHeadModule.projectState(pending, '丙')}
      onAction={onAction}
    />
  );
  fireEvent.click(screen.getByText('跟票抓现行'));
  expect(onAction).toHaveBeenLastCalledWith('vote-accusation', { ...ref, vote: 'approve' });
});
it('重开后不能沿用上局提前结算的二次确认', () => {
  const onAction = vi.fn();
  const state = tabooHeadModule.projectState(game, '甲');
  const { rerender } = render(<TabooHeadView {...props} state={state} onAction={onAction} />);
  fireEvent.click(screen.getByText('房主提前结算本局'));
  rerender(
    <TabooHeadView {...props} state={{ ...state, matchId: 'new-match' }} onAction={onAction} />
  );
  fireEvent.click(screen.getByText('房主提前结算本局'));
  expect(onAction).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/再次点击确认立即结算/));
  expect(onAction).toHaveBeenCalledWith('end-game', { matchId: 'new-match' });
});
it('到时揭晓并列名次且可重开', () => {
  const ended = tabooHeadModule.reduce(
    game,
    { type: 'timeout-taboo', payload: { expectedEndsAt: game.endsAt } },
    { players, playerId: '甲', isAdmin: true, now: game.endsAt! }
  ).state;
  render(<TabooHeadView {...props} state={tabooHeadModule.projectState(ended, '甲')} />);
  expect(screen.getByText(/并列第一/)).toHaveTextContent('长昵称测试玩家乙');
  expect(screen.queryByText(/幸存/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByText(/再来一局/));
  expect(props.onRestart).toHaveBeenCalledOnce();
});
