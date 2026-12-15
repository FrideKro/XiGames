import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { undercoverModule } from '@xigames/games';
import { UndercoverView } from './UndercoverView';
const players = ['甲', '乙', '丙', '丁'].map((id, i) => ({
  id,
  name: id.repeat(16),
  avatar: id,
  isAdmin: i === 0,
  isGuest: false,
  ready: true,
  online: true,
  joinedAt: i
}));
const game = undercoverModule.createInitialState({
  players,
  config: { ...undercoverModule.defaultConfig, blankCount: 1 },
  now: 0
});
it.each(['blank', 'civilian', 'undercover'])('首位 %s 同一延后入口，底牌默认隐藏', (role) => {
  const id = players.find((p) => game.rolesByPlayer[p.id]?.role === role)!.id;
  const state = undercoverModule.projectState(
    { ...game, speakerOrder: [id, ...game.speakerOrder.filter((p) => p !== id)] },
    id
  );
  const onAction = vi.fn();
  render(
    <UndercoverView
      players={players}
      selfPlayerId={id}
      state={state}
      isAdmin={false}
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  expect(screen.getByText(/由现场判断/)).toBeInTheDocument();
  if (state.myWord) expect(screen.queryByText(state.myWord)).not.toBeInTheDocument();
  expect(screen.queryByText('换一张')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText(/延后到队尾/));
  expect(onAction).toHaveBeenCalledWith('delay-speaker', { speakerTurn: state.speakerTurn });
});
it('房主推进携带当前发言标识，旧快照不显示挑战卡操作', () => {
  const state = undercoverModule.projectState(game, '甲');
  const onAction = vi.fn();
  Reflect.deleteProperty(state, 'currentChallenge');
  render(
    <UndercoverView
      players={players}
      selfPlayerId="甲"
      state={state}
      isAdmin
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  expect(screen.queryByText('开启发言挑战卡')).toBeNull();
  fireEvent.click(screen.getByText('下一位发言'));
  expect(onAction).toHaveBeenCalledWith('next-speaker', { speakerTurn: state.speakerTurn });
});
it('房主换卡、关闭与末位开投', () => {
  const state = undercoverModule.projectState({ ...game, currentSpeakerIndex: 3 }, '甲');
  const onAction = vi.fn();
  render(
    <UndercoverView
      players={players}
      selfPlayerId="甲"
      state={state}
      isAdmin
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  expect(screen.queryByText(/延后到队尾/)).not.toBeInTheDocument();
  expect(screen.getByText('已是最后一位')).toBeDisabled();
  fireEvent.click(screen.getByText('换一张'));
  fireEvent.click(screen.getByText('关闭发言挑战卡'));
  fireEvent.click(screen.getByText(/发起投票/));
  expect(onAction.mock.calls).toEqual([
    ['change-speaking-challenge'],
    ['set-speaking-challenge', { enabled: false }],
    ['start-voting']
  ]);
});
