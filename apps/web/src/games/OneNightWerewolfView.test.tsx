import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { oneNightWerewolfModule } from '@xigames/games';
import { OneNightWerewolfView } from './OneNightWerewolfView';

const players = [
  {
    id: 'p1',
    name: '甲',
    avatar: '🦊',
    isAdmin: true,
    isGuest: false,
    ready: true,
    online: true,
    joinedAt: 1
  },
  {
    id: 'p2',
    name: '乙',
    avatar: '🐼',
    isAdmin: false,
    isGuest: false,
    ready: true,
    online: true,
    joinedAt: 2
  },
  {
    id: 'p3',
    name: '丙',
    avatar: '🐯',
    isAdmin: false,
    isGuest: false,
    ready: true,
    online: true,
    joinedAt: 3
  }
];

it('白天展示可选身份宣称区与改口流水，终局展示本地逐步夜晚回放', () => {
  let state = oneNightWerewolfModule.createInitialState({
    players,
    config: { ...oneNightWerewolfModule.defaultConfig, enableAiRecap: false },
    now: 1000,
    seed: {
      playerRoles: { p1: 'werewolf', p2: 'robber', p3: 'villager' },
      centerRoles: ['seer', 'drunk', 'villager']
    }
  });
  state = oneNightWerewolfModule.reduce(
    state,
    { type: 'start-night' },
    {
      playerId: 'p1',
      isAdmin: true,
      players,
      now: 1100
    }
  ).state;
  while (state.stage === 'night') {
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'advance-night-step', payload: { expectedStepIndex: state.nightStepIndex } },
      { playerId: 'p1', isAdmin: true, players, now: 2000 }
    ).state;
  }

  const onAction = vi.fn();
  const { unmount } = render(
    <OneNightWerewolfView
      state={oneNightWerewolfModule.projectState(state, 'p1')}
      players={players}
      selfPlayerId="p1"
      isAdmin
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  expect(screen.getByText(/身份宣称区/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('拒绝透露'));
  expect(onAction).toHaveBeenCalledWith('submit-claim', { claim: 'refuse' });
  unmount();

  // 进入投票并结算后，展示已冻结宣称、改口轨迹与本地逐步夜晚回放
  state = oneNightWerewolfModule.reduce(
    state,
    { type: 'submit-claim', payload: { claim: 'refuse' } },
    { playerId: 'p1', isAdmin: true, players, now: 2400 }
  ).state;
  state = oneNightWerewolfModule.reduce(
    state,
    { type: 'submit-claim', payload: { claim: 'seer' } },
    { playerId: 'p1', isAdmin: true, players, now: 2500 }
  ).state;
  state = oneNightWerewolfModule.reduce(
    state,
    { type: 'start-voting' },
    { playerId: 'p1', isAdmin: true, players, now: 3000 }
  ).state;

  const votingRender = render(
    <OneNightWerewolfView
      state={oneNightWerewolfModule.projectState(state, 'p1')}
      players={players}
      selfPlayerId="p1"
      isAdmin
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  expect(screen.getByText(/已冻结的白天身份宣称/)).toBeInTheDocument();
  votingRender.unmount();

  for (const p of players) {
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'submit-vote', payload: { targetPlayerId: p.id === 'p1' ? 'p2' : 'p1' } },
      { playerId: p.id, isAdmin: p.isAdmin, players, now: 3500 }
    ).state;
  }

  render(
    <OneNightWerewolfView
      state={oneNightWerewolfModule.projectState(state, 'p1')}
      players={players}
      selfPlayerId="p1"
      isAdmin
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  expect(screen.getByText(/夜晚逐步回放（第 0\//)).toBeInTheDocument();
  expect(screen.getByText(/自称：拒绝透露 → 预言家/)).toBeInTheDocument();
  expect(screen.getByText(/白天宣称与改口顺序/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('下一步'));
  expect(screen.getByText(/夜晚逐步回放（第 1\//)).toBeInTheDocument();
});
