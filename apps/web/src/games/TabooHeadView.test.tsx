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
  expect(screen.getByText(/到时结算/)).toBeInTheDocument();
  expect(screen.queryByText(/存活|剩余生命/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('房主提前结算本局'));
  expect(props.onAction).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/再次点击确认立即结算/));
  expect(props.onAction).toHaveBeenCalledWith('end-game', { matchId: game.matchId });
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
