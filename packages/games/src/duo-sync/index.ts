import { z } from 'zod';
import type {
  GameActionContext,
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft,
  GameReduceResult
} from '@xigames/shared';
import {
  canSubmitCustomEntry,
  getMyCustomRemaining,
  interleaveSeedPool,
  isValidCustomTheme,
  popCustomQueueHead,
  type CustomQueueEntry
} from '../shared/customQueue.js';
import {
  DUO_SYNC_QUESTIONS,
  DUO_SYNC_THEME_LABELS,
  pickDuoSyncQuestion,
  type DuoSyncQuestionItem,
  type DuoSyncTheme
} from './questions.js';

export * from './questions.js';

export interface DuoSyncInitSeed {
  items?: DuoSyncQuestionItem[];
  origin?: 'builtin' | 'ai' | 'ai-fallback';
}

export type DuoSyncPrediction = 'same' | 'different';
export type DuoSyncStage = 'answering' | 'predictions-revealed' | 'round-result' | 'finished';

export const duoSyncConfigSchema = z.object({
  theme: z.enum(['mixed', 'dinner', 'friends', 'couple', 'late-night']).default('mixed'),
  rounds: z.number().int().min(3).max(20).default(6),
  roundTimeLimitSec: z.number().int().min(0).max(120).default(45)
});

export type DuoSyncConfig = z.infer<typeof duoSyncConfigSchema>;

export interface DuoSyncRoundSummary {
  round: number;
  duoIds: [string, string];
  questionId: string;
  questionText: string;
  options: readonly string[];
  skipped: boolean;
  incomplete: boolean;
  answers: Record<string, number>;
  matched: boolean | null;
  samePredictors: string[];
  differentPredictors: string[];
  correctSpectatorIds: string[];
}

export interface DuoSyncServerState {
  kind: 'duo-sync';
  config: DuoSyncConfig;
  seatOrder: string[];
  stage: DuoSyncStage;
  round: number;
  totalRounds: number;
  duoIds: [string, string];
  currentQuestion: DuoSyncQuestionItem;
  questionPool?: DuoSyncQuestionItem[];
  usedQuestionIds: string[];
  customQueue?: CustomQueueEntry<DuoSyncQuestionItem>[];
  customSubmitCounts?: Record<string, number>;
  customSeq?: number;
  playCounts: Record<string, number>;
  pairCounts: Record<string, number>;
  lastByePlayerId: string | null;
  duoAnswers: Record<string, number>;
  predictions: Record<string, DuoSyncPrediction>;
  scores: Record<string, number>;
  syncCount: Record<string, number>;
  correctPredictionCount: Record<string, number>;
  roundEndsAt: number | null;
  lastRoundResult: DuoSyncRoundSummary | null;
  history: DuoSyncRoundSummary[];
  updatedAt: number;
}

export interface DuoSyncClientState {
  kind: 'duo-sync';
  config: DuoSyncConfig;
  seatOrder: string[];
  stage: DuoSyncStage;
  round: number;
  totalRounds: number;
  duoIds: [string, string];
  currentQuestion: DuoSyncQuestionItem;
  customQueueCount?: number;
  myCustomRemaining?: number;
  myAnswer: number | null;
  myPrediction: DuoSyncPrediction | null;
  answeredDuoIds: string[];
  predictedSpectatorIds: string[];
  revealedPredictions: {
    sameIds: string[];
    differentIds: string[];
  } | null;
  revealedAnswers: Record<string, number> | null;
  scores: Record<string, number>;
  syncCount: Record<string, number>;
  correctPredictionCount: Record<string, number>;
  roundEndsAt: number | null;
  lastRoundResult: DuoSyncRoundSummary | null;
  history: DuoSyncRoundSummary[];
  updatedAt: number;
}

export type DuoSyncAction =
  | { type: 'submit-answer'; payload?: { optionIndex?: number } }
  | { type: 'submit-prediction'; payload?: { guess?: DuoSyncPrediction } }
  | { type: 'lock-round' }
  | { type: 'reveal-answers' }
  | { type: 'reroll-question' }
  | { type: 'submit-custom-question'; payload?: { text?: string; options?: string[] } }
  | { type: 're-pair' }
  | { type: 'skip-round' }
  | { type: 'next-round' }
  | { type: 'finish-game' }
  | { type: 'timeout-round'; payload?: { round?: number; endsAt?: number } };

const META: GameMeta = {
  id: 'duo-sync',
  name: '默契拷问',
  category: 'party',
  tagline: '随机两人盲选同题，全桌押注他们能不能撞答案',
  description:
    '每轮优先安排未上场的两位玩家同答一题，其余人预测他们是否选同一项，先看预测分布再揭晓答案',
  minPlayers: 4,
  maxPlayers: 12,
  estimatedMinutes: '10-20 分钟',
  tags: ['默契配对', '全桌押注', '盲选揭晓'],
  aiPowered: true,
  status: 'ready'
};

const CONFIG_FIELDS: GameConfigField[] = [
  {
    key: 'theme',
    label: '题库主题',
    description: '涵盖饭局酒桌、熟人默契、婚恋日常与深夜直球，默认全主题混搭',
    type: 'select',
    options: [
      { label: DUO_SYNC_THEME_LABELS.mixed, value: 'mixed' },
      { label: DUO_SYNC_THEME_LABELS.dinner, value: 'dinner' },
      { label: DUO_SYNC_THEME_LABELS.friends, value: 'friends' },
      { label: DUO_SYNC_THEME_LABELS.couple, value: 'couple' },
      { label: DUO_SYNC_THEME_LABELS['late-night'], value: 'late-night' }
    ]
  },
  {
    key: 'rounds',
    label: '总轮数',
    description: '每轮抽选两位主角上场答题，奇数桌会优先照顾落单玩家',
    type: 'number',
    min: 3,
    max: 20,
    step: 1
  },
  {
    key: 'roundTimeLimitSec',
    label: '作答限时（秒）',
    description: '主角答题与旁观预测的倒计时，设为 0 则不限时由全员锁定或房主推进',
    type: 'number',
    min: 0,
    max: 120,
    step: 15
  }
];

function canonicalPairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function computeEndsAt(now: number, sec: number): number | null {
  return sec > 0 ? now + sec * 1000 : null;
}

/**
 * 公平配对：优先让上场次数最少的玩家及奇数桌上一轮落单者上场，同时尽量避免重复搭档
 */
export function pickFairDuo(params: {
  seatOrder: readonly string[];
  playCounts: Readonly<Record<string, number>>;
  pairCounts: Readonly<Record<string, number>>;
  lastByePlayerId?: string | null;
  excludePairKey?: string | null;
}): { duo: [string, string]; nextByePlayerId: string | null } {
  const { seatOrder, playCounts, pairCounts, lastByePlayerId, excludePairKey } = params;
  const pairs: Array<{
    duo: [string, string];
    score: number;
    pairCount: number;
    includesBye: boolean;
    key: string;
  }> = [];

  for (let i = 0; i < seatOrder.length; i += 1) {
    for (let j = i + 1; j < seatOrder.length; j += 1) {
      const a = seatOrder[i]!;
      const b = seatOrder[j]!;
      const key = canonicalPairKey(a, b);
      const countA = playCounts[a] ?? 0;
      const countB = playCounts[b] ?? 0;
      const pCount = pairCounts[key] ?? 0;
      const includesBye = Boolean(
        lastByePlayerId && (a === lastByePlayerId || b === lastByePlayerId)
      );
      // 优先最低总上场次数 + 避免极大极小差 + 优先未重复搭档
      const score = (countA + countB) * 100 + Math.max(countA, countB) * 20 + pCount * 15;
      pairs.push({ duo: [a, b], score, pairCount: pCount, includesBye, key });
    }
  }

  let candidates = pairs;
  if (excludePairKey && pairs.length > 1) {
    const filtered = pairs.filter((p) => p.key !== excludePairKey);
    if (filtered.length > 0) candidates = filtered;
  }

  // 若存在奇数桌上一轮落单者，且其上场次数处于最低档，强制优先安排
  if (lastByePlayerId && seatOrder.includes(lastByePlayerId)) {
    const minPlay = Math.min(...seatOrder.map((id) => playCounts[id] ?? 0));
    if ((playCounts[lastByePlayerId] ?? 0) <= minPlay) {
      const withBye = candidates.filter((p) => p.includesBye);
      if (withBye.length > 0) {
        candidates = withBye;
      }
    }
  }

  candidates.sort((a, b) => a.score - b.score);
  const bestScore = candidates[0]!.score;
  const tiedBest = candidates.filter((p) => p.score === bestScore);
  const chosen = tiedBest[Math.floor(Math.random() * tiedBest.length)] ?? candidates[0]!;

  // 奇数桌计算下轮落单优先者：若剩唯一一名最低上场次数玩家，则标记为 nextByePlayerId
  let nextByePlayerId: string | null = null;
  if (seatOrder.length % 2 === 1) {
    const simCounts: Record<string, number> = {};
    for (const id of seatOrder) {
      simCounts[id] =
        (playCounts[id] ?? 0) + (id === chosen.duo[0] || id === chosen.duo[1] ? 1 : 0);
    }
    const minAfter = Math.min(...Object.values(simCounts));
    const lowest = seatOrder.filter((id) => simCounts[id] === minAfter);
    if (lowest.length === 1) {
      nextByePlayerId = lowest[0]!;
    }
  }

  return { duo: chosen.duo, nextByePlayerId };
}

function finalizeAnswersReveal(state: DuoSyncServerState, now: number): DuoSyncServerState {
  const [duoA, duoB] = state.duoIds;
  const ansA = state.duoAnswers[duoA];
  const ansB = state.duoAnswers[duoB];
  const incomplete = ansA === undefined || ansB === undefined;
  const matched = incomplete ? null : ansA === ansB;

  const spectators = state.seatOrder.filter((id) => id !== duoA && id !== duoB);
  const samePredictors: string[] = [];
  const differentPredictors: string[] = [];
  const correctSpectatorIds: string[] = [];

  for (const sid of spectators) {
    const pred = state.predictions[sid];
    if (pred === 'same') samePredictors.push(sid);
    else if (pred === 'different') differentPredictors.push(sid);
  }

  const nextScores = { ...state.scores };
  const nextSyncCount = { ...state.syncCount };
  const nextCorrectPred = { ...state.correctPredictionCount };
  const nextPlayCounts = { ...state.playCounts };
  const nextPairCounts = { ...state.pairCounts };

  if (!incomplete && matched !== null) {
    nextPlayCounts[duoA] = (nextPlayCounts[duoA] ?? 0) + 1;
    nextPlayCounts[duoB] = (nextPlayCounts[duoB] ?? 0) + 1;
    const pk = canonicalPairKey(duoA, duoB);
    nextPairCounts[pk] = (nextPairCounts[pk] ?? 0) + 1;

    if (matched) {
      nextScores[duoA] = (nextScores[duoA] ?? 0) + 1;
      nextScores[duoB] = (nextScores[duoB] ?? 0) + 1;
      nextSyncCount[duoA] = (nextSyncCount[duoA] ?? 0) + 1;
      nextSyncCount[duoB] = (nextSyncCount[duoB] ?? 0) + 1;
    }

    const expectedPred: DuoSyncPrediction = matched ? 'same' : 'different';
    for (const sid of spectators) {
      if (state.predictions[sid] === expectedPred) {
        correctSpectatorIds.push(sid);
        nextScores[sid] = (nextScores[sid] ?? 0) + 1;
        nextCorrectPred[sid] = (nextCorrectPred[sid] ?? 0) + 1;
      }
    }
  }

  const summary: DuoSyncRoundSummary = {
    round: state.round,
    duoIds: state.duoIds,
    questionId: state.currentQuestion.id,
    questionText: state.currentQuestion.text,
    options: state.currentQuestion.options,
    skipped: false,
    incomplete,
    answers: { ...state.duoAnswers },
    matched,
    samePredictors,
    differentPredictors,
    correctSpectatorIds
  };

  return {
    ...state,
    stage: 'round-result',
    scores: nextScores,
    syncCount: nextSyncCount,
    correctPredictionCount: nextCorrectPred,
    playCounts: nextPlayCounts,
    pairCounts: nextPairCounts,
    roundEndsAt: null,
    lastRoundResult: summary,
    history: [...state.history, summary],
    updatedAt: now
  };
}

function advanceRoundOrFinish(
  state: DuoSyncServerState,
  now: number
): GameReduceResult<DuoSyncServerState> {
  if (state.round >= state.totalRounds) {
    return {
      state: {
        ...state,
        stage: 'finished',
        roundEndsAt: null,
        updatedAt: now
      },
      ended: true,
      toast: { level: 'success', message: '默契拷问全部完成，总榜已揭晓' }
    };
  }

  const { duo, nextByePlayerId } = pickFairDuo({
    seatOrder: state.seatOrder,
    playCounts: state.playCounts,
    pairCounts: state.pairCounts,
    lastByePlayerId: state.lastByePlayerId
  });
  const popped = popCustomQueueHead(state.customQueue ?? []);
  let nextQuestion: DuoSyncQuestionItem;
  let nextUsed: string[];
  if (popped.item) {
    nextQuestion = popped.item;
    nextUsed = [...state.usedQuestionIds, popped.item.id];
  } else {
    const picked = pickDuoSyncQuestion(
      state.config.theme,
      state.usedQuestionIds,
      state.currentQuestion.id,
      state.questionPool
    );
    nextQuestion = picked.question;
    nextUsed = picked.resetUsed
      ? [picked.question.id]
      : [...state.usedQuestionIds, picked.question.id];
  }

  return {
    state: {
      ...state,
      stage: 'answering',
      round: state.round + 1,
      duoIds: duo,
      lastByePlayerId: nextByePlayerId,
      currentQuestion: nextQuestion,
      usedQuestionIds: nextUsed,
      customQueue: popped.rest,
      duoAnswers: {},
      predictions: {},
      roundEndsAt: computeEndsAt(now, state.config.roundTimeLimitSec),
      lastRoundResult: null,
      updatedAt: now
    }
  };
}

export const duoSyncModule: GameModule<
  DuoSyncConfig,
  DuoSyncServerState,
  DuoSyncClientState,
  DuoSyncAction
> = {
  meta: META,
  configSchema: duoSyncConfigSchema,
  defaultConfig: duoSyncConfigSchema.parse({}),
  configFields: CONFIG_FIELDS,

  createInitialState({ players, config, now, seed }) {
    const parsed = duoSyncConfigSchema.parse(config);
    const seatOrder = players.map((p) => p.id);
    const seedObj = (seed && typeof seed === 'object' ? seed : {}) as DuoSyncInitSeed;
    const validAiItems: DuoSyncQuestionItem[] = Array.isArray(seedObj.items)
      ? seedObj.items
          .filter(
            (item): item is DuoSyncQuestionItem =>
              Boolean(item) &&
              typeof item.text === 'string' &&
              item.text.trim().length >= 4 &&
              item.text.trim().length <= 80 &&
              Array.isArray(item.options) &&
              item.options.length >= 2 &&
              item.options.length <= 3 &&
              isValidCustomTheme(item.theme)
          )
          .map((item, idx) => ({
            id: item.id || `ds-ai-${now}-${idx}`,
            theme: item.theme,
            text: item.text.trim(),
            options: item.options
              .map((o) => String(o).trim())
              .filter(Boolean)
              .slice(0, 3),
            origin: 'ai' as const
          }))
          .filter((item) => item.options.length >= 2)
      : [];
    const questionPool = interleaveSeedPool(validAiItems, DUO_SYNC_QUESTIONS);
    const playCounts: Record<string, number> = {};
    const scores: Record<string, number> = {};
    const syncCount: Record<string, number> = {};
    const correctPredictionCount: Record<string, number> = {};
    for (const pid of seatOrder) {
      playCounts[pid] = 0;
      scores[pid] = 0;
      syncCount[pid] = 0;
      correctPredictionCount[pid] = 0;
    }

    const { duo, nextByePlayerId } = pickFairDuo({
      seatOrder,
      playCounts,
      pairCounts: {}
    });
    const { question } = pickDuoSyncQuestion(parsed.theme, [], undefined, questionPool);

    return {
      kind: 'duo-sync',
      config: parsed,
      seatOrder,
      stage: 'answering',
      round: 1,
      totalRounds: parsed.rounds,
      duoIds: duo,
      currentQuestion: question,
      questionPool,
      usedQuestionIds: [question.id],
      customQueue: [],
      customSubmitCounts: {},
      customSeq: 0,
      playCounts,
      pairCounts: {},
      lastByePlayerId: nextByePlayerId,
      duoAnswers: {},
      predictions: {},
      scores,
      syncCount,
      correctPredictionCount,
      roundEndsAt: computeEndsAt(now, parsed.roundTimeLimitSec),
      lastRoundResult: null,
      history: [],
      updatedAt: now
    };
  },

  reduce(
    state: DuoSyncServerState,
    action: DuoSyncAction,
    context: GameActionContext
  ): GameReduceResult<DuoSyncServerState> {
    if (state.stage === 'finished') {
      return { state };
    }

    const isSeated = state.seatOrder.includes(context.playerId);
    const isDuo = state.duoIds.includes(context.playerId);
    const spectators = state.seatOrder.filter((id) => !state.duoIds.includes(id));

    switch (action.type) {
      case 'submit-answer': {
        if (state.stage !== 'answering') {
          return { state, toast: { level: 'warn', message: '当前不在答题阶段' } };
        }
        if (!isDuo) {
          return { state, toast: { level: 'warn', message: '仅本轮两位主角可作答，旁观者请预测' } };
        }
        const opt = action.payload?.optionIndex;
        if (
          typeof opt !== 'number' ||
          !Number.isInteger(opt) ||
          opt < 0 ||
          opt >= state.currentQuestion.options.length
        ) {
          return { state, toast: { level: 'warn', message: '请选择有效选项' } };
        }
        const nextAnswers = { ...state.duoAnswers, [context.playerId]: opt };
        const duoDone = state.duoIds.every((id) => nextAnswers[id] !== undefined);
        const specsDone = spectators.every((id) => Boolean(state.predictions[id]));
        if (duoDone && specsDone) {
          return {
            state: {
              ...state,
              duoAnswers: nextAnswers,
              stage: 'predictions-revealed',
              roundEndsAt: null,
              updatedAt: context.now
            },
            toast: { level: 'info', message: '全员锁定完成！先看旁观者预测分布' }
          };
        }
        return {
          state: {
            ...state,
            duoAnswers: nextAnswers,
            updatedAt: context.now
          }
        };
      }

      case 'submit-prediction': {
        if (state.stage !== 'answering') {
          return { state, toast: { level: 'warn', message: '当前不在预测阶段' } };
        }
        if (!isSeated || isDuo) {
          return { state, toast: { level: 'warn', message: '两位答题主角不可参与旁观预测' } };
        }
        const guess = action.payload?.guess;
        if (guess !== 'same' && guess !== 'different') {
          return { state, toast: { level: 'warn', message: '请选择「选同一项」或「选不同项」' } };
        }
        const nextPredictions = { ...state.predictions, [context.playerId]: guess };
        const duoDone = state.duoIds.every((id) => state.duoAnswers[id] !== undefined);
        const specsDone = spectators.every((id) => Boolean(nextPredictions[id]));
        if (duoDone && specsDone) {
          return {
            state: {
              ...state,
              predictions: nextPredictions,
              stage: 'predictions-revealed',
              roundEndsAt: null,
              updatedAt: context.now
            },
            toast: { level: 'info', message: '全员锁定完成！先看旁观者预测分布' }
          };
        }
        return {
          state: {
            ...state,
            predictions: nextPredictions,
            updatedAt: context.now
          }
        };
      }

      case 'lock-round': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前锁定本轮' } };
        }
        if (state.stage !== 'answering') {
          return { state };
        }
        return {
          state: {
            ...state,
            stage: 'predictions-revealed',
            roundEndsAt: null,
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已锁定本轮作答，请查看旁观者预测分布' }
        };
      }

      case 'reveal-answers': {
        if (!context.isAdmin && !isDuo) {
          return { state, toast: { level: 'warn', message: '仅房主或本轮主角可揭晓两份答案' } };
        }
        if (state.stage !== 'predictions-revealed') {
          return { state };
        }
        const next = finalizeAnswersReveal(state, context.now);
        return {
          state: next,
          toast: {
            level: next.lastRoundResult?.incomplete ? 'warn' : 'success',
            message: next.lastRoundResult?.incomplete
              ? '缺少主角答案，本轮不计分'
              : next.lastRoundResult?.matched
                ? '灵魂撞车！两位主角默契同选'
                : '完美错开！两位主角选了不同项'
          }
        };
      }

      case 'submit-custom-question': {
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可投递内梗题' } };
        }
        const text = typeof action.payload?.text === 'string' ? action.payload.text.trim() : '';
        const rawOptions = Array.isArray(action.payload?.options) ? action.payload.options : [];
        const options = Array.from(
          new Set(
            rawOptions
              .map((o) => (typeof o === 'string' ? o.trim() : ''))
              .filter((o) => o.length >= 1 && o.length <= 36)
          )
        ).slice(0, 3);
        if (text.length < 4 || text.length > 80) {
          return { state, toast: { level: 'warn', message: '题干长度需在 4 到 80 个字之间' } };
        }
        if (options.length < 2) {
          return { state, toast: { level: 'warn', message: '请至少填写 2 个互不相同的选项' } };
        }
        const queue = state.customQueue ?? [];
        const submitCounts = state.customSubmitCounts ?? {};
        const check = canSubmitCustomEntry(queue, submitCounts, context.playerId);
        if (!check.ok) {
          return { state, toast: { level: 'warn', message: check.message } };
        }
        const nextSeq = (state.customSeq ?? 0) + 1;
        const themeFallback: Exclude<DuoSyncTheme, 'mixed'> =
          state.config.theme === 'mixed' ? 'friends' : state.config.theme;
        const item: DuoSyncQuestionItem = {
          id: `ds-custom-${nextSeq}`,
          theme: themeFallback,
          text,
          options,
          origin: 'custom'
        };
        return {
          state: {
            ...state,
            customQueue: [...queue, { item, authorId: context.playerId }],
            customSubmitCounts: {
              ...submitCounts,
              [context.playerId]: (submitCounts[context.playerId] ?? 0) + 1
            },
            customSeq: nextSeq,
            updatedAt: context.now
          },
          toast: { level: 'success', message: '已匿名塞入本桌默契内梗题，后续换题或下一轮优先登场' }
        };
      }

      case 'reroll-question': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可更换题目' } };
        }
        if (state.stage !== 'answering') {
          return { state, toast: { level: 'warn', message: '仅作答阶段可换题' } };
        }
        const popped = popCustomQueueHead(state.customQueue ?? []);
        let nextQuestion: DuoSyncQuestionItem;
        let nextUsed: string[];
        if (popped.item) {
          nextQuestion = popped.item;
          nextUsed = [...state.usedQuestionIds, popped.item.id];
        } else {
          const picked = pickDuoSyncQuestion(
            state.config.theme,
            state.usedQuestionIds,
            state.currentQuestion.id,
            state.questionPool
          );
          nextQuestion = picked.question;
          nextUsed = picked.resetUsed
            ? [picked.question.id]
            : [...state.usedQuestionIds, picked.question.id];
        }
        return {
          state: {
            ...state,
            currentQuestion: nextQuestion,
            usedQuestionIds: nextUsed,
            customQueue: popped.rest,
            duoAnswers: {},
            predictions: {},
            roundEndsAt: computeEndsAt(context.now, state.config.roundTimeLimitSec),
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message: popped.item
              ? '已切入本桌匿名内梗题，本轮答案与预测已重置'
              : '已更换题目，本轮答案与预测已重置'
          }
        };
      }

      case 're-pair': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可重新配对' } };
        }
        if (state.stage !== 'answering') {
          return { state, toast: { level: 'warn', message: '仅作答阶段可换人重配' } };
        }
        const currentKey = canonicalPairKey(state.duoIds[0], state.duoIds[1]);
        const { duo, nextByePlayerId } = pickFairDuo({
          seatOrder: state.seatOrder,
          playCounts: state.playCounts,
          pairCounts: state.pairCounts,
          lastByePlayerId: state.lastByePlayerId,
          excludePairKey: currentKey
        });
        return {
          state: {
            ...state,
            duoIds: duo,
            lastByePlayerId: nextByePlayerId,
            duoAnswers: {},
            predictions: {},
            roundEndsAt: computeEndsAt(context.now, state.config.roundTimeLimitSec),
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已重新配对本轮主角，答案与预测已重置' }
        };
      }

      case 'skip-round': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可跳过本轮' } };
        }
        if (state.stage !== 'answering' && state.stage !== 'predictions-revealed') {
          return { state };
        }
        const summary: DuoSyncRoundSummary = {
          round: state.round,
          duoIds: state.duoIds,
          questionId: state.currentQuestion.id,
          questionText: state.currentQuestion.text,
          options: state.currentQuestion.options,
          skipped: true,
          incomplete: true,
          answers: {},
          matched: null,
          samePredictors: [],
          differentPredictors: [],
          correctSpectatorIds: []
        };
        const skippedState: DuoSyncServerState = {
          ...state,
          roundEndsAt: null,
          lastRoundResult: summary,
          history: [...state.history, summary],
          updatedAt: context.now
        };
        const advanced = advanceRoundOrFinish(skippedState, context.now);
        return {
          ...advanced,
          toast: advanced.ended
            ? advanced.toast
            : { level: 'info', message: '已跳过本轮（不计分），进入下一轮' }
        };
      }

      case 'next-round': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可进入下一轮' } };
        }
        if (state.stage !== 'round-result') {
          return { state };
        }
        return advanceRoundOrFinish(state, context.now);
      }

      case 'finish-game': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前结束对局' } };
        }
        return {
          state: {
            ...state,
            stage: 'finished',
            roundEndsAt: null,
            updatedAt: context.now
          },
          ended: true,
          toast: { level: 'info', message: '房主已提前结算本局' }
        };
      }

      case 'timeout-round': {
        if (
          state.stage !== 'answering' ||
          action.payload?.round !== state.round ||
          action.payload?.endsAt !== state.roundEndsAt
        ) {
          return { state };
        }
        return {
          state: {
            ...state,
            stage: 'predictions-revealed',
            roundEndsAt: null,
            updatedAt: context.now
          },
          toast: { level: 'info', message: '作答时间到！请先查看旁观者预测分布' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state: DuoSyncServerState, playerId: string): DuoSyncClientState {
    const isDuo = state.duoIds.includes(playerId);
    const isSeated = state.seatOrder.includes(playerId);
    const showPredictions =
      state.stage === 'predictions-revealed' ||
      state.stage === 'round-result' ||
      state.stage === 'finished';
    const showAnswers = state.stage === 'round-result' || state.stage === 'finished';

    const spectators = state.seatOrder.filter((id) => !state.duoIds.includes(id));

    return {
      kind: 'duo-sync',
      config: state.config,
      seatOrder: state.seatOrder,
      stage: state.stage,
      round: state.round,
      totalRounds: state.totalRounds,
      duoIds: state.duoIds,
      currentQuestion: state.currentQuestion,
      customQueueCount: state.customQueue?.length ?? 0,
      myCustomRemaining: getMyCustomRemaining(state.customSubmitCounts ?? {}, playerId, isSeated),
      myAnswer: isDuo ? (state.duoAnswers[playerId] ?? null) : null,
      myPrediction: isSeated && !isDuo ? (state.predictions[playerId] ?? null) : null,
      answeredDuoIds: Object.keys(state.duoAnswers),
      predictedSpectatorIds: Object.keys(state.predictions),
      revealedPredictions: showPredictions
        ? {
            sameIds: spectators.filter((id) => state.predictions[id] === 'same'),
            differentIds: spectators.filter((id) => state.predictions[id] === 'different')
          }
        : null,
      revealedAnswers: showAnswers ? { ...state.duoAnswers } : null,
      scores: state.scores,
      syncCount: state.syncCount,
      correctPredictionCount: state.correctPredictionCount,
      roundEndsAt: state.roundEndsAt,
      lastRoundResult: state.lastRoundResult,
      history: state.history,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(
    state: DuoSyncServerState,
    players: GamePlayerSeed[]
  ): GameRecordSummaryDraft {
    const nameMap = new Map(players.map((p) => [p.id, p.name]));
    const maxScore = Math.max(0, ...state.seatOrder.map((pid) => state.scores[pid] ?? 0));
    const winnerIds =
      maxScore > 0 ? state.seatOrder.filter((pid) => (state.scores[pid] ?? 0) === maxScore) : [];
    const winnerNames = winnerIds.map((pid) => nameMap.get(pid) ?? '玩家');

    const validRounds = state.history.filter((h) => !h.skipped && !h.incomplete);
    const syncedRounds = validRounds.filter((h) => h.matched).length;

    return {
      winnerSummary:
        winnerNames.length > 0
          ? `默契赢家：${winnerNames.join('、')}（${maxScore} 分）`
          : '暂无得分',
      topicSummary: `默契拷问 · ${DUO_SYNC_THEME_LABELS[state.config.theme]} · ${validRounds.length} 轮有效（默契 ${syncedRounds} 次）`,
      players: state.seatOrder.map((pid) => {
        const score = state.scores[pid] ?? 0;
        return {
          playerSeatId: pid,
          roleLabel: `默契 ${state.syncCount[pid] ?? 0} 次 · 猜中 ${state.correctPredictionCount[pid] ?? 0} 次`,
          score,
          isWinner: maxScore > 0 && score === maxScore
        };
      }),
      result: {
        validRounds: validRounds.length,
        syncedRounds,
        roundHighlights: state.history.map((h) => ({
          round: h.round,
          duoNames: h.duoIds.map((id) => nameMap.get(id) ?? '玩家'),
          skipped: h.skipped,
          incomplete: h.incomplete,
          matched: h.matched
        }))
      }
    };
  }
};
