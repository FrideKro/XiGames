import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { minorityNightConfigSchema, minorityNightModule } from './index.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `玩家${idx + 1}`,
    avatar: '🦊',
    isAdmin: idx === 0
  }));
}

describe('minority-night module (E05)', () => {
  it('3 比 1 时少数派猜对得 2 分、多数派猜对得 1 分，进入预测阶段后禁止修改个人选择', () => {
    const players = makePlayers(4);
    let state = minorityNightModule.createInitialState({
      players,
      config: minorityNightConfigSchema.parse({ theme: 'dinner', rounds: 4, stageTimeLimitSec: 0 }),
      now: 1000
    });

    // p1, p2, p3 选 A，p4 选 B => B 为少数派
    for (const [pid, choice] of [
      ['p1', 'A'],
      ['p2', 'A'],
      ['p3', 'A'],
      ['p4', 'B']
    ] as const) {
      state = minorityNightModule.reduce(
        state,
        { type: 'submit-choice', payload: { choice } },
        { playerId: pid, isAdmin: pid === 'p1', players, now: 1100 }
      ).state;
    }
    expect(state.stage).toBe('predicting');

    // 预测阶段尝试改选择应被拒绝
    const tryChange = minorityNightModule.reduce(
      state,
      { type: 'submit-choice', payload: { choice: 'A' } },
      { playerId: 'p4', isAdmin: false, players, now: 1150 }
    );
    expect(tryChange.state.choices.p4).toBe('B');

    // 投影不泄露他人选择与分布
    const p4PredView = minorityNightModule.projectState(state, 'p4');
    expect('choices' in p4PredView).toBe(false);
    expect(p4PredView.lastRoundSummary).toBeNull();

    // p4 猜自己少数派(true) => +2；p1 猜非少数派(false) => +1；p2 猜少数派(true) => 0；p3 猜非少数派(false) => +1
    for (const [pid, isMinority] of [
      ['p1', false],
      ['p2', true],
      ['p3', false],
      ['p4', true]
    ] as const) {
      state = minorityNightModule.reduce(
        state,
        { type: 'submit-prediction', payload: { isMinority } },
        { playerId: pid, isAdmin: pid === 'p1', players, now: 1200 }
      ).state;
    }
    expect(state.stage).toBe('round-result');
    expect(state.lastRoundSummary?.minoritySide).toBe('B');
    expect(state.scores).toEqual({ p1: 1, p2: 0, p3: 1, p4: 4 });
    expect(state.stats.p4?.minorityTimes).toBe(1);
    expect(state.stats.p4?.loneWolfTimes).toBe(1);
    expect(state.lastRoundSummary?.loneWolfPlayerId).toBe('p4');
    expect(minorityNightModule.projectState(state, 'p4').myLastOutcome?.pointsEarned).toBe(4);
    expect(minorityNightModule.projectState(state, 'p4').myLastOutcome?.isLoneWolf).toBe(true);
  });

  it('独狼暴击点名受罚与 AI 混合池、匿名塞内梗题防刷隐私', () => {
    const players = makePlayers(4);
    let state = minorityNightModule.createInitialState({
      players,
      config: minorityNightConfigSchema.parse({
        theme: 'dinner',
        rounds: 4,
        stageTimeLimitSec: 0,
        enableLoneWolfBonus: true
      }),
      now: 1000,
      seed: {
        items: [
          {
            id: 'mn-ai-test',
            theme: 'dinner',
            prompt: 'AI 测试二选一？',
            optionA: '选甲',
            optionB: '选乙',
            origin: 'ai'
          }
        ],
        origin: 'ai'
      }
    });

    state = minorityNightModule.reduce(
      state,
      {
        type: 'submit-custom-dilemma',
        payload: { prompt: '老张上次喝多干了啥？', optionA: '抱树', optionB: '唱 K' }
      },
      { playerId: 'p2', isAdmin: false, players, now: 1050 }
    ).state;
    const p1View = minorityNightModule.projectState(state, 'p1');
    expect(p1View.customQueueCount).toBe(1);
    expect(p1View.myCustomRemaining).toBe(3);
    expect('customQueue' in p1View).toBe(false);

    state = minorityNightModule.reduce(
      state,
      { type: 'reroll-question' },
      { playerId: 'p1', isAdmin: true, players, now: 1080 }
    ).state;
    expect(state.currentDilemma.origin).toBe('custom');
    expect(state.currentDilemma.prompt).toBe('老张上次喝多干了啥？');

    for (const [pid, choice] of [
      ['p1', 'A'],
      ['p2', 'A'],
      ['p3', 'A'],
      ['p4', 'B']
    ] as const) {
      state = minorityNightModule.reduce(
        state,
        { type: 'submit-choice', payload: { choice } },
        { playerId: pid, isAdmin: pid === 'p1', players, now: 1100 }
      ).state;
    }
    for (const [pid, isMinority] of [
      ['p1', false],
      ['p2', false],
      ['p3', false],
      ['p4', true]
    ] as const) {
      state = minorityNightModule.reduce(
        state,
        { type: 'submit-prediction', payload: { isMinority } },
        { playerId: pid, isAdmin: pid === 'p1', players, now: 1200 }
      ).state;
    }
    expect(state.lastRoundSummary?.loneWolfPlayerId).toBe('p4');
    expect(state.scores.p4).toBe(4);

    const badPick = minorityNightModule.reduce(
      state,
      { type: 'pick-lone-wolf-target', payload: { targetPlayerId: 'p1' } },
      { playerId: 'p1', isAdmin: true, players, now: 1250 }
    );
    expect(badPick.state.lastRoundSummary?.loneWolfTargetId).toBeNull();

    state = minorityNightModule.reduce(
      state,
      { type: 'pick-lone-wolf-target', payload: { targetPlayerId: 'p2' } },
      { playerId: 'p4', isAdmin: false, players, now: 1260 }
    ).state;
    expect(state.lastRoundSummary?.loneWolfTargetId).toBe('p2');

    const record = minorityNightModule.extractRecordSummary!(state, players);
    expect(JSON.stringify(record)).not.toContain('老张上次喝多干了啥');
    expect(JSON.stringify(record)).toContain('本桌自定义内梗题');
  });

  it('覆盖 2 比 2 平分、4 比 0 全员同选、部分弃权与无人提交作废', () => {
    const players = makePlayers(4);
    let state = minorityNightModule.createInitialState({
      players,
      config: minorityNightConfigSchema.parse({ theme: 'couple', rounds: 4, stageTimeLimitSec: 0 }),
      now: 1000
    });

    // 第 1 轮：2 比 2（无少数派，预测 false 得 1 分）
    for (const [pid, choice] of [
      ['p1', 'A'],
      ['p2', 'A'],
      ['p3', 'B'],
      ['p4', 'B']
    ] as const) {
      state = minorityNightModule.reduce(
        state,
        { type: 'submit-choice', payload: { choice } },
        { playerId: pid, isAdmin: pid === 'p1', players, now: 1100 }
      ).state;
    }
    for (const [pid, isMinority] of [
      ['p1', false],
      ['p2', true],
      ['p3', false],
      ['p4', true]
    ] as const) {
      state = minorityNightModule.reduce(
        state,
        { type: 'submit-prediction', payload: { isMinority } },
        { playerId: pid, isAdmin: pid === 'p1', players, now: 1200 }
      ).state;
    }
    expect(state.lastRoundSummary?.minoritySide).toBeNull();
    expect(state.scores).toEqual({ p1: 1, p2: 0, p3: 1, p4: 0 });

    // 第 2 轮：4 比 0 全员同选（无少数派）
    state = minorityNightModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players, now: 1300 }
    ).state;
    for (const pid of ['p1', 'p2', 'p3', 'p4']) {
      state = minorityNightModule.reduce(
        state,
        { type: 'submit-choice', payload: { choice: 'A' } },
        { playerId: pid, isAdmin: pid === 'p1', players, now: 1400 }
      ).state;
    }
    for (const pid of ['p1', 'p2', 'p3', 'p4']) {
      state = minorityNightModule.reduce(
        state,
        { type: 'submit-prediction', payload: { isMinority: false } },
        { playerId: pid, isAdmin: pid === 'p1', players, now: 1500 }
      ).state;
    }
    expect(state.lastRoundSummary?.minoritySide).toBeNull();
    expect(state.scores).toEqual({ p1: 2, p2: 1, p3: 2, p4: 1 });

    // 第 3 轮：仅 1 人提交（其余弃权）=> 有效选择不足两人，直接作废不得分
    state = minorityNightModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players, now: 1600 }
    ).state;
    state = minorityNightModule.reduce(
      state,
      { type: 'submit-choice', payload: { choice: 'A' } },
      { playerId: 'p1', isAdmin: true, players, now: 1650 }
    ).state;
    state = minorityNightModule.reduce(
      state,
      { type: 'advance-to-predict' },
      { playerId: 'p1', isAdmin: true, players, now: 1700 }
    ).state;
    expect(state.stage).toBe('round-result');
    expect(state.lastRoundSummary?.voided).toBe(true);
    expect(state.scores).toEqual({ p1: 2, p2: 1, p3: 2, p4: 1 });

    // 第 4 轮：无人提交 => 作废，随后 next-round 结束
    state = minorityNightModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players, now: 1800 }
    ).state;
    state = minorityNightModule.reduce(
      state,
      { type: 'advance-to-predict' },
      { playerId: 'p1', isAdmin: true, players, now: 1850 }
    ).state;
    expect(state.lastRoundSummary?.voided).toBe(true);
    const endRes = minorityNightModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players, now: 1900 }
    );
    expect(endRes.ended).toBe(true);
  });
});
