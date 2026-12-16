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

it('全盲出局结算窗仅白板本人可见私密反猜，旁观与房主无跳过提示', () => {
  const blindGame = undercoverModule.createInitialState({
    players,
    config: {
      ...undercoverModule.defaultConfig,
      blankCount: 1,
      revealMode: 'blind',
      allowBlankGuess: true
    },
    now: 1000
  });
  const blankId = players.find((p) => blindGame.rolesByPlayer[p.id]?.role === 'blank')!.id;
  const otherId = players.find((p) => p.id !== blankId)!.id;
  const voting = undercoverModule.reduce(
    blindGame,
    { type: 'start-voting' },
    {
      playerId: '甲',
      isAdmin: true,
      players,
      now: 1100
    }
  ).state;
  const voted = undercoverModule.reduce(
    voting,
    { type: 'submit-vote', payload: { targetPlayerId: blankId } },
    { playerId: otherId, isAdmin: otherId === '甲', players, now: 1200 }
  ).state;
  const windowed = undercoverModule.reduce(
    voted,
    { type: 'finalize-voting' },
    {
      playerId: '甲',
      isAdmin: true,
      players,
      now: 1300
    }
  ).state;

  const onAction = vi.fn();
  const { unmount } = render(
    <UndercoverView
      players={players}
      selfPlayerId={otherId}
      state={undercoverModule.projectState(windowed, otherId)}
      isAdmin
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  expect(screen.getByText(/全盲 · 终局揭晓/)).toBeInTheDocument();
  expect(screen.getByText(/正在统一确认本轮出局结果/)).toBeInTheDocument();
  expect(screen.queryByText(/私下提交反猜/)).not.toBeInTheDocument();
  expect(screen.queryByText(/跳过猜词/)).not.toBeInTheDocument();
  unmount();

  render(
    <UndercoverView
      players={players}
      selfPlayerId={blankId}
      state={undercoverModule.projectState(windowed, blankId)}
      isAdmin={false}
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  fireEvent.change(screen.getByPlaceholderText(/输入你猜的平民词/), { target: { value: '火锅' } });
  fireEvent.click(screen.getByText('私下提交反猜'));
  expect(onAction).toHaveBeenCalledWith('submit-blank-guess', { guess: '火锅' });
});

it('已出局玩家可提交私密观战竞猜', () => {
  const fourClassic = undercoverModule.createInitialState({
    players,
    config: { ...undercoverModule.defaultConfig, undercoverCount: 1, blankCount: 0 },
    now: 0
  });
  const civId = players.find((p) => fourClassic.rolesByPlayer[p.id]?.role === 'civilian')!.id;
  const aliveId = players.find((p) => p.id !== civId)!.id;
  const voting = undercoverModule.reduce(
    fourClassic,
    { type: 'start-voting' },
    {
      playerId: '甲',
      isAdmin: true,
      players,
      now: 100
    }
  ).state;
  const voted = undercoverModule.reduce(
    voting,
    { type: 'submit-vote', payload: { targetPlayerId: civId } },
    { playerId: aliveId, isAdmin: aliveId === '甲', players, now: 200 }
  ).state;
  const after = undercoverModule.reduce(
    voted,
    { type: 'finalize-voting' },
    {
      playerId: '甲',
      isAdmin: true,
      players,
      now: 300
    }
  ).state;

  const onAction = vi.fn();
  render(
    <UndercoverView
      players={players}
      selfPlayerId={civId}
      state={undercoverModule.projectState(after, civId)}
      isAdmin={false}
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  expect(screen.getByText(/观战私密竞猜/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('平民阵营'));
  expect(onAction).toHaveBeenCalledWith('submit-eliminated-prediction', {
    winnerFaction: 'civilian'
  });
});
