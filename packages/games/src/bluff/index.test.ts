import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { bluffModule } from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐸', isAdmin: false }
];

describe('bluffModule', () => {
  it('拒绝纯标点空白提交且完整一局结算时 extractRecordSummary 以总分冠军为准', () => {
    let state = bluffModule.createInitialState({
      players: PLAYERS,
      config: { ...bluffModule.defaultConfig, rounds: 1 },
      now: 1000
    });

    const purePunct = bluffModule.reduce(
      state,
      { type: 'submit-bluff', payload: { text: '...!!' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    );
    expect(purePunct.state.submissions.p1).toBeUndefined();

    // 三人提交瞎掰答案
    state = bluffModule.reduce(
      state,
      { type: 'submit-bluff', payload: { text: '古代用来传信的鸽子哨' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1200 }
    ).state;
    state = bluffModule.reduce(
      state,
      { type: 'submit-bluff', payload: { text: '一种专门切蛋糕的锯子' } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 1300 }
    ).state;
    state = bluffModule.reduce(
      state,
      { type: 'submit-bluff', payload: { text: '船员用来测量风速的羽毛' } },
      { playerId: 'p3', isAdmin: false, players: PLAYERS, now: 1400 }
    ).state;
    expect(state.stage).toBe('voting');

    const p1Opt = state.options.find((o) => o.authorIds.includes('p1'))!;
    const realOpt = state.options.find((o) => o.isTruth)!;

    state = bluffModule.reduce(
      state,
      { type: 'submit-vote', payload: { optionId: realOpt.optionId } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1500 }
    ).state;
    state = bluffModule.reduce(
      state,
      { type: 'submit-vote', payload: { optionId: p1Opt.optionId } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 1600 }
    ).state;
    state = bluffModule.reduce(
      state,
      { type: 'submit-vote', payload: { optionId: p1Opt.optionId } },
      { playerId: 'p3', isAdmin: false, players: PLAYERS, now: 1700 }
    ).state;
    expect(state.stage).toBe('round-result');

    state = bluffModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1800 }
    ).state;
    expect(state.stage).toBe('finished');

    const summary = bluffModule.extractRecordSummary?.(state, PLAYERS);
    expect(summary).not.toBeNull();
    expect(summary?.players.find((r) => r.playerSeatId === 'p1')?.isWinner).toBe(true);
  });
});
