import { describe, expect, it } from 'vitest';
import {
  wavelengthConfigSchema,
  wavelengthModule as game,
  type WavelengthServerState,
  type WavelengthAction
} from './index.js';
import { tableStats } from './table.js';
const players = Array.from({ length: 12 }, (_, i) => ({
  id: `p${i}`,
  name: `玩家${i}`,
  avatar: '🐼',
  isAdmin: i === 0
}));
function start(count = 3, named = false, rounds = 1, guessAuthors = true) {
  return game.createInitialState({
    players: players.slice(0, count),
    config: wavelengthConfigSchema.parse({
      targetMode: 'table',
      tableVisibility: named ? 'named' : 'anonymous',
      rounds,
      guessAuthors
    }),
    now: 1
  });
}
function act(
  state: WavelengthServerState,
  type: WavelengthAction['type'],
  seat = 0,
  data: Record<string, unknown> = {},
  now = 10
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
      isAdmin: seat === 0,
      players: players.slice(0, state.playerOrder.length),
      now
    }
  ).state;
}
function answer(state: WavelengthServerState, values: (number | null)[]) {
  return values.reduce<WavelengthServerState>(
    (s, value, i) => act(s, value === null ? 'skip-answer' : 'submit-guess', i, { value }),
    state
  );
}
describe('全桌三观', () => {
  it('奇偶中位数、并列、组间门槛与空样本', () => {
    expect(tableStats([95, 8, 15, 22, 72, 80])).toMatchObject({
      median: 47,
      closest: [
        [8, 15],
        [15, 22]
      ],
      widest: [[8, 95]],
      outliers: [95],
      splits: [{ left: 22, right: 72, gap: 50 }]
    });
    expect(tableStats([1, 1, 31, 31])).toMatchObject({
      median: 16,
      closest: [
        [1, 1],
        [31, 31]
      ],
      outliers: [1, 31],
      splits: [{ left: 1, right: 31, gap: 30 }]
    });
    expect(tableStats([0, 50, 50])).toMatchObject({ median: 50, splits: [] });
    expect(tableStats([1, 1, 1])).toMatchObject({ closest: [[1, 1]], outliers: [], splits: [] });
    expect(tableStats([0])).toMatchObject({ median: 0, closest: [], widest: [], outliers: [] });
    expect(tableStats([])).toMatchObject({ median: null, outliers: [], splits: [] });
  });
  it('匿名交换身份和提交顺序不改变旁观者或未作答房主的快照', () => {
    const s = start();
    const a = act(act(s, 'submit-guess', 1, { value: 8 }), 'submit-guess', 2, { value: 95 });
    const b = act(act(s, 'submit-guess', 2, { value: 8 }), 'submit-guess', 1, { value: 95 });
    for (const id of ['p0', 'visitor']) {
      expect(game.projectState(a, id)).toEqual(game.projectState(b, id));
      const view = game.projectState(act(a, 'reveal-now'), id);
      expect(view).toEqual(game.projectState(act(b, 'reveal-now'), id));
      expect(view.table?.history[0]).toMatchObject({ authors: [], values: [8, 95] });
    }
  });
  it('仅极端作者能公开自己，猜测只回本人，公开也不进入关系榜和战报', () => {
    const s = answer(start(4), [8, 8, 50, 95]);
    expect(act(s, 'reveal-author', 2)).toBe(s);
    expect(act(s, 'set-partner', 0, { playerId: 'p1' })).toBe(s);
    const guess = act(s, 'guess-author', 2, { playerId: 'p1', value: 8 });
    expect(game.projectState(guess, 'p0').table?.myAuthorGuess).toBeUndefined();
    expect(act(guess, 'guess-author', 2, { playerId: 'p0', value: 8 })).toBe(guess);
    const reveal = act(guess, 'reveal-author', 1, { playerId: 'p0' });
    expect(reveal.table?.history[0]?.authors).toEqual([{ playerId: 'p1', value: 8 }]);
    const final = act(reveal, 'next-round');
    expect(game.projectState(final, 'p0').relationships).toBeUndefined();
    expect(game.extractRecordSummary?.(final, players)?.result).toEqual({
      roundsPlayed: 1,
      answerCount: 4
    });
    const off = answer(start(3, false, 1, false), [1, 2, 3]);
    expect(act(off, 'reveal-author')).toBe(off);
  });
  it('本人独占的极值不能猜别人，并列时仅保留其他未公开作者', () => {
    const s = answer(start(4), [8, 8, 50, 95]);
    expect(act(s, 'guess-author', 3, { value: 95, playerId: 'p1' })).toBe(s);
    expect(act(s, 'guess-author', 0, { value: 8, playerId: 'p1' })).not.toBe(s);
    const disclosed = act(s, 'reveal-author', 1);
    expect(act(disclosed, 'guess-author', 0, { value: 8, playerId: 'p2' })).toBe(disclosed);
  });
  it('最大人数、重复提交、换题与旧计时器隔离，到期只计算锁定值', () => {
    expect(() => start(2)).toThrow();
    const s = start(12);
    const next = act(s, 'reroll-spectrum');
    expect(next.rerollUsedInRound).toBe(1);
    expect(act(next, 'submit-guess', 0, { value: 0, expectedReroll: 0 })).toBe(next);
    const locked = act(next, 'submit-guess', 0, { value: 0 });
    expect(act(locked, 'skip-answer')).toBe(locked);
    expect(act(locked, 'reveal-now', 1)).toBe(locked);
    expect(
      act(locked, 'timeout-guess', 0, { expectedDeadline: s.phaseEndsAt }, next.phaseEndsAt!)
    ).toBe(locked);
    const closed = act(locked, 'submit-guess', 1, { value: 99 }, next.phaseEndsAt!);
    expect(closed.table?.history[0]?.values).toEqual([0]);
    expect(act(closed, 'next-round', 1)).toBe(closed);
  });
  it('实名局跳过不补零，互选可取消，未互选与重开均不保留伴侣标签', () => {
    let s = start(3, true, 3);
    s = act(s, 'set-partner', 0, { playerId: 'p1' });
    expect(game.projectState(s, 'p1').myPartnerChoice).toBeNull();
    s = act(s, 'set-partner', 1, { playerId: 'p0' });
    expect(game.projectState(s, 'p0').partnerConfirmed).toBe(true);
    s = act(s, 'set-partner', 0, { playerId: null });
    for (const values of [
      [null, null, null],
      [0, 20, null],
      [60, 70, null]
    ])
      s = act(answer(s, values), 'next-round');
    expect(game.projectState(s, 'p0').relationships?.pairs).toEqual([
      { a: 'p0', b: 'p1', mean: 15, count: 2, partner: false }
    ]);
    expect(game.extractRecordSummary?.(s, players)?.result).toEqual({
      roundsPlayed: 2,
      answerCount: 4
    });
    expect(start(3, true).partnerChoices).toBeUndefined();
  });
});
