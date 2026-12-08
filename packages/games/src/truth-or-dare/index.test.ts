import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { truthOrDareModule } from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false }
];

describe('truthOrDareModule', () => {
  it('支持抽签、设置题目与完成回合', () => {
    let state = truthOrDareModule.createInitialState({
      players: PLAYERS,
      config: truthOrDareModule.defaultConfig,
      now: 1000
    });

    state = truthOrDareModule.reduce(
      state,
      { type: 'spin', payload: { targetPlayerId: 'p2' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    ).state;
    expect(state.selectedPlayerId).toBe('p2');

    state = truthOrDareModule.reduce(
      state,
      { type: 'set-prompt', payload: { choice: 'truth', text: '测试真心话', origin: 'builtin' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1200 }
    ).state;
    expect(state.stage).toBe('prompt');

    state = truthOrDareModule.reduce(
      state,
      { type: 'complete-round', payload: { status: 'done' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1300 }
    ).state;
    expect(state.history).toHaveLength(1);
    expect(state.stage).toBe('idle');
    expect(state.roundNumber).toBe(1);
  });
});
