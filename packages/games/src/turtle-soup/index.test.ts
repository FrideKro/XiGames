import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { turtleSoupModule } from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false }
];

describe('turtleSoupModule', () => {
  it('未揭晓汤底前不向客户端暴露 truth 与 hints', () => {
    const state = turtleSoupModule.createInitialState({
      players: PLAYERS,
      config: turtleSoupModule.defaultConfig,
      now: 1000
    });

    const view = turtleSoupModule.projectState(state, 'p2');
    expect(view.revealedTruth).toBeUndefined();
    expect(view.revealedHints).toHaveLength(0);

    const revealed = turtleSoupModule.reduce(
      state,
      { type: 'reveal-truth' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 2000 }
    );
    expect(revealed.ended).toBe(true);
    expect(turtleSoupModule.projectState(revealed.state, 'p2').revealedTruth?.truth).toBeTruthy();
  });
});
