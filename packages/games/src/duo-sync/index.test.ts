import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { duoSyncModule } from './index.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `玩家${idx + 1}`,
    avatar: '🦊',
    isAdmin: idx === 0
  }));
}

describe('duo-sync module (E03)', () => {
  it('5 人局 3 轮内每个人均有上场机会，回答者与预测者权限互斥且互不可见', () => {
    const players = makePlayers(5);
    let state = duoSyncModule.createInitialState({
      players,
      config: { theme: 'couple', rounds: 3, roundTimeLimitSec: 0 },
      now: 1000
    });

    const seenOnStage = new Set<string>();

    for (let r = 1; r <= 3; r += 1) {
      const [a, b] = state.duoIds;
      seenOnStage.add(a);
      seenOnStage.add(b);
      const specs = state.seatOrder.filter((id) => id !== a && id !== b);

      // 主角不能预测，旁观者不能答题
      const badPred = duoSyncModule.reduce(
        state,
        { type: 'submit-prediction', payload: { guess: 'same' } },
        { playerId: a, isAdmin: a === 'p1', players, now: 1100 }
      );
      expect(Object.keys(badPred.state.predictions)).toEqual([]);

      const badAns = duoSyncModule.reduce(
        state,
        { type: 'submit-answer', payload: { optionIndex: 0 } },
        { playerId: specs[0]!, isAdmin: specs[0] === 'p1', players, now: 1100 }
      );
      expect(Object.keys(badAns.state.duoAnswers)).toEqual([]);

      // 主角 a 先提交，主角 b 视角看不到 a 的选项
      state = duoSyncModule.reduce(
        state,
        { type: 'submit-answer', payload: { optionIndex: 0 } },
        { playerId: a, isAdmin: a === 'p1', players, now: 1200 }
      ).state;
      const bView = duoSyncModule.projectState(state, b);
      expect(bView.revealedAnswers).toBeNull();
      expect(bView.myAnswer).toBeNull();

      // 主角 b 提交同选项，所有旁观者提交预测 => 进入 predictions-revealed
      state = duoSyncModule.reduce(
        state,
        { type: 'submit-answer', payload: { optionIndex: 0 } },
        { playerId: b, isAdmin: b === 'p1', players, now: 1250 }
      ).state;
      for (const sid of specs) {
        state = duoSyncModule.reduce(
          state,
          { type: 'submit-prediction', payload: { guess: 'same' } },
          { playerId: sid, isAdmin: sid === 'p1', players, now: 1300 }
        ).state;
      }
      expect(state.stage).toBe('predictions-revealed');
      // 此阶段先看旁观者预测分布，主角答案仍隐藏
      const midView = duoSyncModule.projectState(state, specs[0]!);
      expect(midView.revealedPredictions?.sameIds.length).toBe(3);
      expect(midView.revealedAnswers).toBeNull();

      // 揭晓两份答案
      state = duoSyncModule.reduce(
        state,
        { type: 'reveal-answers' },
        { playerId: 'p1', isAdmin: true, players, now: 1400 }
      ).state;
      expect(state.stage).toBe('round-result');
      expect(state.lastRoundResult?.matched).toBe(true);

      if (r < 3) {
        state = duoSyncModule.reduce(
          state,
          { type: 'next-round' },
          { playerId: 'p1', isAdmin: true, players, now: 1500 }
        ).state;
      }
    }

    // 5 人局 3 轮内全员上场
    expect(seenOnStage.size).toBe(5);
  });

  it('缺少任一主角答案、跳过、重配与超时均不误发默契分', () => {
    const players = makePlayers(4);
    let state = duoSyncModule.createInitialState({
      players,
      config: { theme: 'dinner', rounds: 3, roundTimeLimitSec: 30 },
      now: 1000
    });

    const firstPair = [...state.duoIds].sort().join('|');
    state = duoSyncModule.reduce(
      state,
      { type: 're-pair' },
      { playerId: 'p1', isAdmin: true, players, now: 1100 }
    ).state;
    expect([...state.duoIds].sort().join('|')).not.toBe(firstPair);

    // 仅一位主角作答，另一位错过截止时间
    const [a] = state.duoIds;
    const spec = state.seatOrder.find((id) => !state.duoIds.includes(id))!;
    state = duoSyncModule.reduce(
      state,
      { type: 'submit-answer', payload: { optionIndex: 0 } },
      { playerId: a, isAdmin: a === 'p1', players, now: 1200 }
    ).state;
    state = duoSyncModule.reduce(
      state,
      { type: 'submit-prediction', payload: { guess: 'different' } },
      { playerId: spec, isAdmin: spec === 'p1', players, now: 1250 }
    ).state;

    const endsAt = state.roundEndsAt!;
    state = duoSyncModule.reduce(
      state,
      { type: 'timeout-round', payload: { round: 1, endsAt } },
      { playerId: 'p1', isAdmin: true, players, now: 40000 }
    ).state;
    expect(state.stage).toBe('predictions-revealed');

    state = duoSyncModule.reduce(
      state,
      { type: 'reveal-answers' },
      { playerId: 'p1', isAdmin: true, players, now: 41000 }
    ).state;
    expect(state.lastRoundResult?.incomplete).toBe(true);
    expect(state.scores).toEqual({ p1: 0, p2: 0, p3: 0, p4: 0 });
  });
});
