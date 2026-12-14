import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { partyToolboxModule } from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false }
];

describe('partyToolboxModule', () => {
  it('移除转分一方时不允许只撤销一半，同步成员后可完整撤销', () => {
    const host = { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1000 };
    let state = partyToolboxModule.createInitialState({
      players: PLAYERS,
      config: { ...partyToolboxModule.defaultConfig, initialScore: 100 },
      now: 0
    });
    state = partyToolboxModule.reduce(
      state,
      {
        type: 'transfer-score',
        payload: { fromEntryId: 'p-p1', toEntryId: 'p-p2', amount: 20 }
      },
      host
    ).state;
    state = partyToolboxModule.reduce(
      state,
      { type: 'remove-score-entry', payload: { entryId: 'p-p2' } },
      host
    ).state;
    expect(partyToolboxModule.reduce(state, { type: 'undo-score' }, host).state).toBe(state);
    state = partyToolboxModule.reduce(state, { type: 'sync-room-players' }, host).state;
    expect(state.scoreEntries.map((entry) => entry.score)).toEqual([80, 120]);
    state = partyToolboxModule.reduce(state, { type: 'undo-score' }, host).state;
    expect(state.scoreEntries.map((entry) => entry.score)).toEqual([100, 100]);
    expect(state.scoreTransactions).toEqual([]);
  });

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
