import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { tallTalesModule } from './index.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `玩家${idx + 1}`,
    avatar: '🦊',
    isAdmin: idx === 0
  }));
}

describe('tall-tales module (E02)', () => {
  it('未锁定真假不能开票，锁定后追问不可改标签，讲述者不可投自己，三人一对一错复算', () => {
    const players = makePlayers(3);
    let state = tallTalesModule.createInitialState({
      players,
      config: { theme: 'friends', roundsPerPlayer: 1, voteTimeLimitSec: 0 },
      now: 1000
    });

    // 未锁定时 start-voting 必须被拒绝
    const badStart = tallTalesModule.reduce(
      state,
      { type: 'start-voting' },
      { playerId: 'p1', isAdmin: true, players, now: 1050 }
    );
    expect(badStart.state.stage).toBe('prepare');

    // p1 锁定 lie
    state = tallTalesModule.reduce(
      state,
      { type: 'lock-claim', payload: { claim: 'lie' } },
      { playerId: 'p1', isAdmin: true, players, now: 1100 }
    ).state;
    expect(state.stage).toBe('questioning');

    // 视角裁剪：p2 看不到 p1 锁定的标签，p1 自己看得到
    expect(tallTalesModule.projectState(state, 'p2').myLockedClaim).toBeNull();
    expect(tallTalesModule.projectState(state, 'p2').revealedClaim).toBeNull();
    expect(tallTalesModule.projectState(state, 'p1').myLockedClaim).toBe('lie');

    // 追问期间尝试改标签应被拒绝
    const tryChange = tallTalesModule.reduce(
      state,
      { type: 'lock-claim', payload: { claim: 'truth' } },
      { playerId: 'p1', isAdmin: true, players, now: 1150 }
    );
    expect(tryChange.state.lockedClaim).toBe('lie');

    // 开票
    state = tallTalesModule.reduce(
      state,
      { type: 'start-voting' },
      { playerId: 'p1', isAdmin: true, players, now: 1200 }
    ).state;
    expect(state.stage).toBe('voting');

    // 讲述者不能投自己
    const selfVote = tallTalesModule.reduce(
      state,
      { type: 'cast-vote', payload: { guess: 'lie' } },
      { playerId: 'p1', isAdmin: true, players, now: 1250 }
    );
    expect(Object.keys(selfVote.state.votes)).toEqual([]);

    // p2 猜对(lie)，p3 猜错(truth) => p2 +1，p1 骗过 1 人 +1
    state = tallTalesModule.reduce(
      state,
      { type: 'cast-vote', payload: { guess: 'lie' } },
      { playerId: 'p2', isAdmin: false, players, now: 1300 }
    ).state;
    state = tallTalesModule.reduce(
      state,
      { type: 'cast-vote', payload: { guess: 'truth' } },
      { playerId: 'p3', isAdmin: false, players, now: 1350 }
    ).state;

    expect(state.stage).toBe('round-result');
    expect(state.scores).toEqual({ p1: 1, p2: 1, p3: 0 });
    expect(state.stats.p1?.fooledTotal).toBe(1);
    expect(state.stats.p2?.guessesCorrect).toBe(1);
  });

  it('全员识破、全员被骗、无人投票与离线跳过均能准确复算', () => {
    const players = makePlayers(3);
    let state = tallTalesModule.createInitialState({
      players,
      config: { theme: 'couple', roundsPerPlayer: 1, voteTimeLimitSec: 30 },
      now: 1000
    });

    // 第 1 轮：p1 全员被骗（2 分）
    state = tallTalesModule.reduce(
      state,
      { type: 'lock-claim', payload: { claim: 'truth' } },
      { playerId: 'p1', isAdmin: true, players, now: 1100 }
    ).state;
    state = tallTalesModule.reduce(
      state,
      { type: 'start-voting' },
      { playerId: 'p1', isAdmin: true, players, now: 1150 }
    ).state;
    state = tallTalesModule.reduce(
      state,
      { type: 'cast-vote', payload: { guess: 'lie' } },
      { playerId: 'p2', isAdmin: false, players, now: 1200 }
    ).state;
    state = tallTalesModule.reduce(
      state,
      { type: 'cast-vote', payload: { guess: 'lie' } },
      { playerId: 'p3', isAdmin: false, players, now: 1250 }
    ).state;
    expect(state.scores).toEqual({ p1: 2, p2: 0, p3: 0 });

    // 第 2 轮：p2 离线跳过（不计分）
    state = tallTalesModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players, now: 1300 }
    ).state;
    expect(state.currentSpeakerId).toBe('p2');
    state = tallTalesModule.reduce(
      state,
      { type: 'skip-speaker' },
      { playerId: 'p1', isAdmin: true, players, now: 1350 }
    ).state;
    expect(state.currentSpeakerId).toBe('p3');
    expect(state.scores).toEqual({ p1: 2, p2: 0, p3: 0 });

    // 第 3 轮：p3 锁定后无人投票超时揭晓（0 分），再 next-round 结束
    state = tallTalesModule.reduce(
      state,
      { type: 'lock-claim', payload: { claim: 'lie' } },
      { playerId: 'p3', isAdmin: false, players, now: 1400 }
    ).state;
    state = tallTalesModule.reduce(
      state,
      { type: 'start-voting' },
      { playerId: 'p1', isAdmin: true, players, now: 1450 }
    ).state;
    const endsAt = state.voteEndsAt!;
    state = tallTalesModule.reduce(
      state,
      { type: 'timeout-vote', payload: { round: 3, endsAt } },
      { playerId: 'p1', isAdmin: true, players, now: 35000 }
    ).state;
    expect(state.lastRoundResult?.totalVotes).toBe(0);
    expect(state.scores).toEqual({ p1: 2, p2: 0, p3: 0 });

    const endRes = tallTalesModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players, now: 36000 }
    );
    expect(endRes.ended).toBe(true);
    const summary = tallTalesModule.extractRecordSummary!(endRes.state, players);
    expect(summary?.result?.skippedRounds).toBe(1);
    expect(summary?.result?.completedRounds).toBe(2);
  });
});
