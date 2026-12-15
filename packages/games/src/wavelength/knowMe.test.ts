import { describe, expect, it } from 'vitest';
import {
  wavelengthConfigSchema,
  wavelengthModule as game,
  wavelengthSpectrumKey,
  type WavelengthAction,
  type WavelengthServerState
} from './index.js';

const players = Array.from({ length: 12 }, (_, i) => ({
  id: `p${i}`,
  name: `玩家${i}`,
  avatar: '🐼',
  isAdmin: i === 1
}));
function start(count = 5, rounds = 1, used = new Set<string>()) {
  return game.createInitialState({
    players: players.slice(0, count),
    now: 0,
    config: wavelengthConfigSchema.parse({ targetMode: 'know_me', rounds, theme: '私房钱' }),
    seed: { used }
  });
}
function act(
  state: WavelengthServerState,
  type: WavelengthAction['type'],
  seat = 0,
  data: Record<string, unknown> = {},
  now = 1
) {
  const payload = {
    matchId: state.matchId,
    expectedRound: state.currentRound,
    expectedReroll: state.rerollUsedInRound,
    ...data
  };
  return game.reduce(
    state,
    { type, payload },
    {
      playerId: `p${seat}`,
      isAdmin: seat === 1,
      players: players.slice(0, state.playerOrder.length),
      now
    }
  ).state;
}

describe('你真的了解我吗', () => {
  it('限定多人，用偏好题开局，最大轮数备足换题并避开已展示题', () => {
    expect(() => start(2)).toThrow();
    const full = start(12, 24);
    expect(full.currentSpectrum.topic).toBe('私房钱');
    const keys = full.spectrumPool.map(wavelengthSpectrumKey);
    expect(new Set(keys).size).toBe(48);
    expect(
      start(3, 1, new Set(keys))
        .spectrumPool.map(wavelengthSpectrumKey)
        .every((k) => !keys.includes(k))
    ).toBe(true);
  });
  it('先看匿名分布，再揭晓误差与分数，主角不加分，公开战报不带回答', () => {
    let s = act(start(), 'submit-clue', 0, { targetValue: 68, clue: '私密文字' });
    expect(act(s, 'submit-clue', 0, { targetValue: 30 })).toBe(s);
    expect(game.projectState(s, 'p0').targetValue).toBe(68);
    for (const [i, value] of [10, 75, 50, 90].entries()) {
      expect(game.projectState(s, 'p1').distribution).toBeUndefined();
      s = act(s, 'submit-guess', i + 1, { value });
      expect(act(s, 'submit-guess', i + 1, { value: 0 })).toBe(s);
    }
    for (const id of ['p1', 'p3', 'visitor']) {
      const view = game.projectState(s, id);
      expect(view).toMatchObject({
        stage: 'distribution',
        targetValue: null,
        history: [],
        lastRoundSummary: null,
        distribution: [10, 50, 75, 90]
      });
      expect(Object.values(view.scores)).toEqual([0, 0, 0, 0, 0]);
    }
    expect(act(s, 'reveal-answer', 2)).toBe(s);
    s = act(s, 'reveal-answer', 1);
    expect(s.lastRoundSummary?.guesses.map((g) => g.diff)).toEqual([58, 7, 18, 22]);
    expect(s.scores).toEqual({ p0: 0, p1: 0, p2: 3, p3: 2, p4: 0 });
    expect(act(s, 'reveal-answer')).toBe(s);
    const record = game.extractRecordSummary?.(act(s, 'next-round'), players);
    expect(record?.result).toMatchObject({ roundsPlayed: 1, roundHighlights: [] });
    expect(JSON.stringify(record)).not.toMatch(/targetValue|私密文字|guesses/);
  });
  it('校验权限、刻度、换题版本、跨局和跨轮请求，跳过不留样本', () => {
    const first = start(3, 2);
    expect(act(first, 'submit-clue', 1, { targetValue: 1 })).toBe(first);
    expect(act(first, 'skip-clue', 2)).toBe(first);
    const s = act(first, 'reroll-spectrum');
    expect(s.targetValue).toBeNull();
    expect(act(s, 'submit-clue', 0, { expectedReroll: 0, targetValue: 1 })).toBe(s);
    for (const targetValue of [-1, 101, 0.1, '0', null, undefined, NaN])
      expect(act(s, 'submit-clue', 0, { targetValue })).toBe(s);
    const second = act(s, 'skip-clue');
    expect(second.psychicId).toBe('p1');
    expect(act(second, 'skip-clue', 1, { expectedRound: 1 })).toBe(second);
    expect(act(second, 'skip-clue', 1, { matchId: start().matchId })).toBe(second);
    expect(act(second, 'skip-clue', 1)).toMatchObject({
      stage: 'finished',
      history: [],
      targetValue: null,
      lastRoundSummary: null
    });
  });
  it('提前收集、超时及截止时的末票只统计已锁定预测', () => {
    const guessing = act(start(3), 'submit-clue', 0, { targetValue: 100 });
    expect(act(guessing, 'submit-guess', 0, { value: 1 })).toBe(guessing);
    expect(act(guessing, 'submit-guess', 2, { value: 101 })).toBe(guessing);
    const s = act(guessing, 'submit-guess', 1, { value: 0 });
    const deadline = s.phaseEndsAt!;
    expect(act(s, 'timeout-guess', 1, { expectedDeadline: deadline - 1 }, deadline)).toBe(s);
    expect(act(s, 'timeout-guess', 1, { expectedDeadline: deadline }, deadline - 1)).toBe(s);
    expect(act(s, 'reveal-now', 2)).toBe(s);
    for (const closed of [
      act(s, 'reveal-now'),
      act(s, 'timeout-guess', 1, { expectedDeadline: deadline }, deadline),
      act(s, 'submit-guess', 2, { value: 100 }, deadline)
    ]) {
      expect(closed.stage).toBe('distribution');
      expect(act(closed, 'reveal-answer').lastRoundSummary?.guesses).toEqual([
        { playerId: 'p1', value: 0, diff: 100, score: 0 }
      ]);
    }
  });
  it('两人并列命中时同分，下一轮未揭晓的值不进入上一轮历史', () => {
    let s = act(start(3, 2), 'submit-clue', 0, { targetValue: 0 });
    for (const seat of [1, 2]) s = act(s, 'submit-guess', seat, { value: 0 });
    s = act(s, 'reveal-answer');
    expect(s.scores).toEqual({ p0: 0, p1: 4, p2: 4 });
    s = act(act(s, 'next-round'), 'submit-clue', 1, { targetValue: 87 });
    const view = game.projectState(s, 'p0');
    expect(view.targetValue).toBeNull();
    expect(view.history.map((h) => h.targetValue)).toEqual([0]);
    expect(view.lastRoundSummary?.targetValue).toBe(0);
  });
});
