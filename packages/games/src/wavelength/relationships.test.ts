import { describe, expect, it } from 'vitest';
import type { WavelengthRoundSummary } from './index.js';
import { buildRelationships } from './relationships.js';

function prediction(psychicId: string, values: Record<string, number>): WavelengthRoundSummary {
  return {
    round: 1,
    psychicId,
    spectrum: { left: '左', right: '右' },
    targetValue: 50,
    clue: '',
    guesses: Object.entries(values).map(([playerId, value]) => ({
      playerId,
      value,
      diff: Math.abs(value - 50),
      score: 0
    })),
    psychicScore: 0,
    maxGuessScore: 0,
    scoreDeltas: {}
  };
}

function named(values: Record<string, number>) {
  return { authors: Object.entries(values).map(([playerId, value]) => ({ playerId, value })) };
}

describe('B03 默契关系榜', () => {
  it('空轮、独答不提供比较样本', () => {
    expect(buildRelationships([prediction('a', {})], [named({}), named({ a: 0 })], {})).toEqual({
      directions: [],
      pairs: [],
      awards: []
    });
  });

  it('同轮多人猜一位主角不满足多轮称号门槛，单向和同题不能互补', () => {
    const report = buildRelationships(
      [prediction('b', { a: 0, c: 60 }), prediction('b', {})],
      [named({ a: 0, b: 40 })],
      { a: 'b', b: 'a' }
    );
    expect(report.directions).toHaveLength(2);
    expect(report.pairs).toEqual([{ a: 'a', b: 'b', count: 1, mean: 40, partner: true }]);
    expect(report.awards).toEqual([]);
  });

  it('双向各一次即可入榜，重复预测按次数加权，单向预测独立统计', () => {
    const rounds = [
      prediction('b', { a: 49, c: 40 }),
      prediction('a', { b: 55 }),
      prediction('b', { a: 48, c: 60 })
    ];
    const report = buildRelationships(rounds, [], {});
    expect(report.directions).toEqual([
      { from: 'a', to: 'b', count: 2, mean: 1.5 },
      { from: 'b', to: 'a', count: 1, mean: 5 },
      { from: 'c', to: 'b', count: 2, mean: 10 }
    ]);
    expect(report.pairs).toEqual([{ a: 'a', b: 'b', count: 3, mean: 8 / 3, partner: false }]);
    expect(report.awards).toContainEqual({
      title: '灵魂知己',
      playerIds: ['a', 'b'],
      count: 3,
      mean: 8 / 3,
      comment: '本场3次互猜，平均相差2.67点'
    });
    expect(report.awards).toContainEqual(
      expect.objectContaining({ title: '看不透的人', playerIds: ['b'], count: 4, mean: 23 / 4 })
    );
    expect(report.awards).toContainEqual(
      expect.objectContaining({ title: '人间清醒', playerIds: ['a'], count: 2, mean: 1.5 })
    );
    expect(buildRelationships(rounds, [], {})).toEqual(report);
  });

  it('伴侣称号仅当场双方主动互选才启用', () => {
    const rounds = [prediction('a', { b: 50 }), prediction('b', { a: 52 })];
    const mutual = buildRelationships(rounds, [], { a: 'b', b: 'a' });
    expect(mutual.pairs[0]?.partner).toBe(true);
    expect(mutual.awards.map((row) => row.title)).toContain('默契伴侣');
    for (const choices of [{}, { a: 'b' }, { a: 'b', b: 'c' }] as Record<string, string>[]) {
      const report = buildRelationships(rounds, [], choices);
      expect(report.pairs[0]?.partner).toBe(false);
      expect(JSON.stringify(report)).not.toContain('伴侣');
    }
  });

  it('实名同题按人配对，跳过不补零，最小差距和偏离中位数并列共享', () => {
    const rounds = [
      named({ a: 0, b: 20, c: 40 }),
      named({ c: 60, b: 40, a: 20 }),
      named({ b: 30, d: 30 })
    ];
    const snapshot = JSON.stringify(rounds);
    const { pairs, awards } = buildRelationships([], rounds, {});
    expect(JSON.stringify(rounds)).toBe(snapshot);
    expect(pairs).toHaveLength(4);
    expect(pairs).toContainEqual({ a: 'a', b: 'b', count: 2, mean: 20, partner: false });
    const recipients = (title: string) =>
      awards.filter((row) => row.title === title).map((row) => row.playerIds);
    expect(recipients('灵魂知己')).toEqual([
      ['a', 'b'],
      ['b', 'c']
    ]);
    expect(recipients('塑料兄弟')).toEqual([['a', 'c']]);
    expect(recipients('全场异类')).toEqual([['a'], ['c']]);
  });

  it('偶数人数取中间两值均值，完全一致时不强发分歧称号', () => {
    const round = named({ a: 0, b: 10, c: 31, d: 80 });
    expect(buildRelationships([], [round, round], {}).awards).toContainEqual(
      expect.objectContaining({ title: '全场异类', playerIds: ['d'], mean: 59.5, count: 2 })
    );
    const same = named({ a: 10, b: 10, c: 10 });
    expect(buildRelationships([], [same, same], {}).awards.map((row) => row.title)).toEqual(
      Array(3).fill('灵魂知己')
    );
  });
});
