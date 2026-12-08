import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { partyToolboxModule } from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false }
];

describe('partyToolboxModule', () => {
  it('拒绝布尔值隐式转换为分数并正确执行原子转分与撤销', () => {
    let state = partyToolboxModule.createInitialState({
      players: PLAYERS,
      config: partyToolboxModule.defaultConfig,
      now: 1000
    });

    const badRes = partyToolboxModule.reduce(
      state,
      { type: 'adjust-score', payload: { entryId: 'p-p1', delta: true } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    );
    expect(badRes.state.scoreEntries.find((e) => e.entryId === 'p-p1')?.score).toBe(0);

    state = partyToolboxModule.reduce(
      state,
      { type: 'transfer-score', payload: { fromEntryId: 'p-p1', toEntryId: 'p-p2', amount: 5 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1200 }
    ).state;
    expect(state.scoreEntries.find((e) => e.entryId === 'p-p1')?.score).toBe(-5);
    expect(state.scoreEntries.find((e) => e.entryId === 'p-p2')?.score).toBe(5);
  });
});
