import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { numberBombModule } from '@xigames/games';
import { NumberBombView } from './NumberBombView';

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

it('技能乱斗展示私密手牌、选择目标出牌与不可用原因', () => {
  const game = numberBombModule.createInitialState({
    players,
    config: numberBombModule.configSchema.parse({ playMode: 'skills', rangeMax: '100' }),
    now: 1000,
    seed: {
      secretBomb: 50,
      turnOrder: ['p1', 'p2', 'p3'],
      skillsByPlayer: { p1: 'pass', p2: 'peek', p3: 'reverse' }
    }
  });
  const onAction = vi.fn().mockResolvedValue(true);

  const { unmount } = render(
    <NumberBombView
      state={numberBombModule.projectState(game, 'p1')}
      players={players}
      selfPlayerId="p1"
      isAdmin
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );

  expect(screen.getByText(/技能乱斗/)).toBeInTheDocument();
  expect(screen.queryByText(/甩锅/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('发动私密技能牌'));
  expect(onAction).toHaveBeenCalledWith('use-skill', { targetPlayerId: 'p2' });
  unmount();

  // 非当前回合玩家看到不可用原因
  render(
    <NumberBombView
      state={numberBombModule.projectState(game, 'p2')}
      players={players}
      selfPlayerId="p2"
      isAdmin={false}
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  expect(screen.getByText(/仅在轮到你报数时可使用技能/)).toBeInTheDocument();
});

it('双目标第二段展示首雷提示、禁报数字与限时倒计时', () => {
  let game = numberBombModule.createInitialState({
    players,
    config: numberBombModule.configSchema.parse({
      playMode: 'dual',
      turnTimeLimitSec: '10',
      rangeMax: '100'
    }),
    now: Date.now(),
    seed: {
      secretBombs: [17, 85],
      turnOrder: ['p1', 'p2', 'p3']
    }
  });
  game = numberBombModule.reduce(
    game,
    { type: 'guess', payload: { value: 17 } },
    { playerId: 'p1', isAdmin: true, players, now: Date.now() + 100 }
  ).state;

  render(
    <NumberBombView
      state={numberBombModule.projectState(game, 'p2')}
      players={players}
      selfPlayerId="p2"
      isAdmin={false}
      onAction={vi.fn().mockResolvedValue(true)}
      onRestart={vi.fn()}
    />
  );
  expect(screen.getByText(/双目标 · 第 2\/2 颗/)).toBeInTheDocument();
  expect(screen.getByText(/第一颗炸弹（17）/)).toBeInTheDocument();
  expect(screen.getByText(/已排雷禁报：17/)).toBeInTheDocument();
});
