import type { WavelengthRoundSummary } from './index.js';

export interface RelationshipReport {
  directions: { from: string; to: string; count: number; mean: number }[];
  pairs: { a: string; b: string; count: number; mean: number; partner: boolean }[];
  awards: { title: string; playerIds: string[]; count: number; mean: number; comment: string }[];
}

type Samples = Map<string, { playerIds: string[]; total: number; count: number }>;

function add(samples: Samples, playerIds: string[], difference: number) {
  const key = JSON.stringify(playerIds);
  const entry = samples.get(key) ?? { playerIds, total: 0, count: 0 };
  entry.total += difference;
  entry.count++;
  samples.set(key, entry);
}

function summarize(samples: Samples) {
  return Array.from(samples.values(), ({ playerIds, total, count }) => ({
    playerIds,
    count,
    mean: total / count
  })).sort((a, b) => a.mean - b.mean);
}

export function buildRelationships(
  predictions: WavelengthRoundSummary[],
  namedRounds: { authors: { value: number; playerId: string }[] }[],
  choices: Record<string, string>
): RelationshipReport {
  const directed: Samples = new Map();
  const guessing: Samples = new Map();
  const guessed: Samples = new Map();
  const deviation: Samples = new Map();
  const shared: Samples = new Map();
  const targetRounds = new Map<string, number>();
  for (const { psychicId, guesses, targetValue } of predictions) {
    if (!guesses.length) continue;
    targetRounds.set(psychicId, (targetRounds.get(psychicId) ?? 0) + 1);
    for (const { playerId, value } of guesses) {
      const error = Math.abs(value - targetValue);
      add(directed, [playerId, psychicId], error);
      add(guessing, [playerId], error);
      add(guessed, [psychicId], error);
    }
  }

  for (const { authors } of namedRounds) {
    if (authors.length < 2) continue;
    const values = authors.map(({ value }) => value).sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    const median = (values[middle]! + values[Math.floor((values.length - 1) / 2)]!) / 2;
    for (const [i, author] of authors.entries()) {
      add(deviation, [author.playerId], Math.abs(author.value - median));
      for (const other of authors.slice(i + 1)) {
        add(shared, [author.playerId, other.playerId].sort(), Math.abs(author.value - other.value));
      }
    }
  }

  // 双向都留下预测才组成一对，每次预测等权，不对两个方向的均值再平均
  const mutual: Samples = new Map();
  for (const { playerIds, total, count } of directed.values()) {
    const [a, b] = playerIds;
    if (a! >= b!) continue;
    const reverse = directed.get(JSON.stringify([b, a]));
    if (reverse)
      mutual.set(JSON.stringify(playerIds), {
        playerIds,
        total: total + reverse.total,
        count: count + reverse.count
      });
  }
  const directions = summarize(directed).map(({ playerIds, count, mean }) => ({
    from: playerIds[0]!,
    to: playerIds[1]!,
    count,
    mean
  }));
  const pairs: RelationshipReport['pairs'] = [];
  const awards: RelationshipReport['awards'] = [];

  function award(
    rows: ReturnType<typeof summarize>,
    title: string,
    metric: string,
    highest = false
  ) {
    const eligible = rows.filter((row) => row.count >= 2);
    const best = highest ? eligible.at(-1) : eligible[0];
    if (!best || (highest && best.mean === 0)) return;
    for (const row of eligible) {
      if (row.mean !== best.mean) continue;
      awards.push({
        ...row,
        title,
        comment: `本场${row.count}次${metric}，平均相差${Number(row.mean.toFixed(2))}点`
      });
    }
  }

  // 互猜误差和实名同题差距分别评奖，不能让一种玩法补足另一种的样本
  for (const [samples, metric] of [
    [mutual, '互猜'],
    [shared, '同题作答']
  ] as const) {
    const rows = summarize(samples);
    const partners = rows.filter(({ playerIds, count, mean }) => {
      const a = playerIds[0]!;
      const b = playerIds[1]!;
      const partner =
        Object.hasOwn(choices, a) &&
        Object.hasOwn(choices, b) &&
        choices[a] === b &&
        choices[b] === a;
      pairs.push({ a, b, count, mean, partner });
      return partner;
    });
    award(rows, '灵魂知己', metric);
    const eligible = rows.filter((row) => row.count >= 2);
    if (eligible[0]?.mean !== eligible.at(-1)?.mean) award(eligible, '塑料兄弟', metric, true);
    award(partners, '默契伴侣', metric);
  }
  award(summarize(guessing), '人间清醒', '预测他人');
  const repeatedTargets = summarize(guessed).filter(
    ({ playerIds }) => (targetRounds.get(playerIds[0]!) ?? 0) >= 2
  );
  award(repeatedTargets, '看不透的人', '被猜', true);
  award(summarize(deviation), '全场异类', '与全桌中位数对比', true);
  return { directions, pairs, awards };
}
