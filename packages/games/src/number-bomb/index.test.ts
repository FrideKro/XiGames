import { describe, expect, it } from 'vitest';
import { numberBombModule } from './index.js';

const PLAYERS = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false }
];

describe('numberBombModule', () => {
  it('安全报数收缩区间并推进回合，拒绝超出范围的报数', () => {
    const config = numberBombModule.configSchema.parse({
      rangeMax: '100',
      strictTurnOrder: true
    });
    let state = numberBombModule.createInitialState({
      players: PLAYERS,
      config,
      now: 1000,
      seed: {
        secretBomb: 50,
        turnOrder: ['p1', 'p2']
      }
    });

    // 非法越界报数被拒绝
    const badRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 101 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    );
    expect(badRes.state.history).toHaveLength(0);
    expect(badRes.toast?.level).toBe('warn');

    // 非当前轮次玩家报数被拒绝
    const outOfTurn = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 20 } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 1150 }
    );
    expect(outOfTurn.state.history).toHaveLength(0);
    expect(outOfTurn.toast?.level).toBe('warn');

    // p1 报 30 (too-low) -> minBound 收缩到 31，轮到 p2
    const lowRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 30 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1200 }
    );
    state = lowRes.state;
    expect(state.minBound).toBe(31);
    expect(state.maxBound).toBe(100);
    expect(state.history[0]?.result).toBe('too-low');

    // p2 报 70 (too-high) -> maxBound 收缩到 69，轮回 p1
    const highRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 70 } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 1300 }
    );
    state = highRes.state;
    expect(state.minBound).toBe(31);
    expect(state.maxBound).toBe(69);
    expect(state.history[1]?.result).toBe('too-high');

    // p1 踩中炸弹 50 -> 游戏结束
    const boomRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 50 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1400 }
    );
    expect(boomRes.ended).toBe(true);
    expect(boomRes.state.stage).toBe('exploded');
    expect(boomRes.state.loserPlayerId).toBe('p1');
  });
});
