import type { GameActionContext, GameReduceResult } from '@xigames/shared';
import type { WavelengthAction, WavelengthServerState, WavelengthSpectrumItem } from './index.js';

type Author = { value: number; playerId: string };
export interface TableRound {
  round: number;
  spectrum: WavelengthSpectrumItem;
  values: number[];
  median: number | null;
  closest: [number, number][];
  widest: [number, number][];
  outliers: number[];
  splits: { left: number; right: number; gap: number }[];
  authors: Author[];
}
interface TableSettings {
  visibility: 'anonymous' | 'named';
  guessAuthors: boolean;
  history: TableRound[];
}
export interface TableState extends TableSettings {
  skipped: string[];
  authorGuesses: Record<string, Author>;
}
export interface TableView extends TableSettings {
  submittedCount: number;
  mySkipped: boolean;
  myAuthorGuess?: Author;
}

// 仅依据公开分布和本人的答案判断，避免通过动作回执试探其他人的身份
export function guessableExtremes(round: TableRound, self: string, mine: number | null) {
  const { values, authors } = round;
  if (values.length < 2 || values[0] === values.at(-1)) return [];
  return [values[0]!, values.at(-1)!].filter((value) => {
    const known =
      authors.filter((a) => a.value === value && a.playerId !== self).length +
      Number(mine === value);
    return values.filter((v) => v === value).length > known;
  });
}

export function tableStats(answers: number[]) {
  const values = [...answers].sort((a, b) => a - b);
  const n = values.length;
  const median = n ? (values[Math.floor((n - 1) / 2)]! + values[Math.floor(n / 2)]!) / 2 : null;
  const closest: TableRound['closest'] = [];
  const widest: TableRound['widest'] = [];
  const splits: TableRound['splits'] = [];
  let minGap = Infinity;
  if (n >= 2) widest.push([values[0]!, values[n - 1]!]);
  for (let i = 1; i < n; i++) {
    const left = values[i - 1]!;
    const right = values[i]!;
    const gap = right - left;
    if (gap < minGap) {
      closest.length = 0;
      minGap = gap;
    }
    if (gap === minGap && closest.at(-1)?.[0] !== left) closest.push([left, right]);
    if (i >= 2 && n - i >= 2 && gap >= 30) splits.push({ left, right, gap });
  }
  const extremeDistance =
    median === null ? 0 : Math.max(median - values[0]!, values[n - 1]! - median);
  const outliers =
    median !== null && extremeDistance > 0
      ? [...new Set(values.filter((v) => Math.abs(v - median) === extremeDistance))]
      : [];
  return { values, median, closest, widest, outliers, splits };
}

function closeRound(state: WavelengthServerState, table: TableState): WavelengthServerState {
  const authors =
    table.visibility === 'named'
      ? Object.entries(state.guesses)
          .map(([playerId, value]) => ({ playerId, value }))
          .sort((a, b) => a.value - b.value)
      : [];
  const summary = {
    round: state.currentRound,
    spectrum: state.currentSpectrum,
    ...tableStats(Object.values(state.guesses)),
    authors
  };
  return {
    ...state,
    stage: 'reveal',
    phaseEndsAt: null,
    table: { ...table, history: [...table.history, summary] }
  };
}

export function reduceTable(
  state: WavelengthServerState,
  table: TableState,
  action: WavelengthAction,
  context: GameActionContext,
  draw: (s: WavelengthServerState) => Partial<WavelengthServerState>
): GameReduceResult<WavelengthServerState> {
  const { playerId, isAdmin, now } = context;
  const unchanged = { state };
  if (state.stage === 'guessing') {
    const expired = state.phaseEndsAt !== null && now >= state.phaseEndsAt;
    if (action.type === 'timeout-guess')
      return expired && action.payload?.expectedDeadline === state.phaseEndsAt
        ? { state: closeRound(state, table) }
        : unchanged;
    if (action.type === 'reveal-now')
      return isAdmin ? { state: closeRound(state, table) } : unchanged;
    const submitted = Object.keys(state.guesses).length + table.skipped.length;
    if (action.type === 'reroll-spectrum') {
      if (!isAdmin || expired || submitted || !state.allowReroll || state.rerollUsedInRound)
        return unchanged;
      return {
        state: {
          ...state,
          ...draw(state),
          rerollUsedInRound: 1,
          phaseEndsAt: now + state.guessSeconds * 1000
        }
      };
    }
    if (action.type !== 'submit-guess' && action.type !== 'skip-answer') return unchanged;
    if (expired) return { state: closeRound(state, table) };
    if (table.skipped.includes(playerId) || state.guesses[playerId] !== undefined) return unchanged;
    let next: WavelengthServerState;
    if (action.type === 'skip-answer') {
      table = { ...table, skipped: [...table.skipped, playerId] };
      next = { ...state, table };
    } else {
      const value = action.payload?.value;
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 100)
        return unchanged;
      next = { ...state, guesses: { ...state.guesses, [playerId]: value } };
    }
    return { state: submitted + 1 === state.playerOrder.length ? closeRound(next, table) : next };
  }
  if (state.stage !== 'reveal') return unchanged;
  if (action.type === 'next-round' && isAdmin) {
    if (state.currentRound >= state.totalRounds)
      return { state: { ...state, stage: 'finished' }, ended: true };
    return {
      state: {
        ...state,
        ...draw(state),
        stage: 'guessing',
        currentRound: state.currentRound + 1,
        guesses: {},
        table: { ...table, skipped: [], authorGuesses: {} },
        rerollUsedInRound: 0,
        phaseEndsAt: now + state.guessSeconds * 1000
      }
    };
  }
  const last = table.history.at(-1);
  if (!last || !table.guessAuthors || table.visibility !== 'anonymous') return unchanged;
  const low = last.values[0],
    high = last.values.at(-1);
  if (low === high) return unchanged;
  if (action.type === 'guess-author') {
    const { value, playerId: target } = action.payload ?? {};
    if (
      typeof value !== 'number' ||
      (value !== low && value !== high) ||
      typeof target !== 'string' ||
      !state.playerOrder.includes(target) ||
      target === playerId ||
      table.authorGuesses[playerId] ||
      last.authors.some((a) => a.playerId === target)
    )
      return unchanged;
    if (!guessableExtremes(last, playerId, state.guesses[playerId] ?? null).includes(value))
      return unchanged;
    return {
      state: {
        ...state,
        table: {
          ...table,
          authorGuesses: { ...table.authorGuesses, [playerId]: { playerId: target, value } }
        }
      }
    };
  }
  if (action.type === 'reveal-author') {
    const value = state.guesses[playerId];
    if (
      value === undefined ||
      (value !== low && value !== high) ||
      last.authors.some((a) => a.playerId === playerId)
    )
      return unchanged;
    const updated = { ...last, authors: [...last.authors, { playerId, value }] };
    return {
      state: { ...state, table: { ...table, history: [...table.history.slice(0, -1), updated] } }
    };
  }
  return unchanged;
}
