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
  WHO_SAID_IT_THEME_LABELS,
  pickWhoSaidItPrompt,
  type WhoSaidItPromptItem
} from './prompts.js';

export * from './prompts.js';

export type WhoSaidItStage = 'writing' | 'guessing' | 'round-result' | 'finished';

export const whoSaidItConfigSchema = z.object({
  theme: z.enum(['mixed', 'dinner', 'friends', 'couple', 'late-night']).default('mixed'),
  rounds: z.number().int().min(3).max(15).default(5),
  maxAnswerLength: z.number().int().min(20).max(120).default(60),
  stageTimeLimitSec: z.number().int().min(0).max(120).default(45)
});

export type WhoSaidItConfig = z.infer<typeof whoSaidItConfigSchema>;

export interface ShuffledAnswerEntry {
  anonId: string;
  label: string;
  text: string;
  normalizedText: string;
  authorId: string;
}

export interface RevealedAnswerResult {
  anonId: string;
  label: string;
  text: string;
  authorId: string;
  matchedAuthorIds: string[];
  correctGuesserIds: string[];
  totalGuesses: number;
}

export interface WhoSaidItRoundSummary {
  round: number;
  promptId: string;
  promptText: string;
  answerCount: number;
  revealedEntries: RevealedAnswerResult[];
}

export interface WhoSaidItPlayerStats {
  answersWritten: number;
  guessesTotal: number;
  guessesCorrect: number;
}

export interface WhoSaidItServerState {
  kind: 'who-said-it';
  config: WhoSaidItConfig;
  seatOrder: string[];
  stage: WhoSaidItStage;
  round: number;
  totalRounds: number;
  currentPrompt: WhoSaidItPromptItem;
  usedPromptIds: string[];
  answers: Record<string, string>;
  skippedPlayerIds: string[];
  shuffledEntries: ShuffledAnswerEntry[];
  activeEntryIndex: number;
  // guesses[anonId][guesserId] = guessedAuthorId
  guesses: Record<string, Record<string, string>>;
  scores: Record<string, number>;
  stats: Record<string, WhoSaidItPlayerStats>;
  stageEndsAt: number | null;
  lastRoundResult: WhoSaidItRoundSummary | null;
  history: Array<{ round: number; promptId: string; answerCount: number; totalHits: number }>;
  updatedAt: number;
}

export interface WhoSaidItClientState {
  kind: 'who-said-it';
  config: WhoSaidItConfig;
  seatOrder: string[];
  stage: WhoSaidItStage;
  round: number;
  totalRounds: number;
  currentPrompt: WhoSaidItPromptItem;
  myAnswer: string | null;
  mySkipped: boolean;
  respondedPlayerIds: string[];
  currentEntry: {
    anonId: string;
    label: string;
    text: string;
    isMyAnswer: boolean;
  } | null;
  activeEntryIndex: number;
  totalEntries: number;
  myGuess: string | null;
  guessedPlayerIds: string[];
  scores: Record<string, number>;
  stats: Record<string, WhoSaidItPlayerStats>;
  stageEndsAt: number | null;
  lastRoundResult: WhoSaidItRoundSummary | null;
  updatedAt: number;
}

export type WhoSaidItAction =
  | { type: 'submit-answer'; payload?: { text?: string } }
  | { type: 'skip-answer' }
  | { type: 'lock-writing' }
  | { type: 'submit-guess'; payload?: { anonId?: string; targetPlayerId?: string } }
  | { type: 'next-answer' }
  | { type: 'reroll-prompt' }
  | { type: 'next-round' }
  | { type: 'finish-game' }
  | {
      type: 'timeout-stage';
      payload?: { round?: number; stage?: WhoSaidItStage; entryIndex?: number; endsAt?: number };
    };

const META: GameMeta = {
  id: 'who-said-it',
  name: '谁说的',
  category: 'party',
  tagline: '匿名写一句大实话，服务端打乱后全桌猜作者',
  description:
    '每轮全员面对同一题写一条短回答，匿名打乱后逐条展示让大家猜作者，猜中加分、熟人语癖一秒暴露',
  minPlayers: 4,
  maxPlayers: 12,
  estimatedMinutes: '10-20 分钟',
  tags: ['匿名短答', '猜作者', '语癖曝光'],
  aiPowered: false,
  status: 'ready'
};

const CONFIG_FIELDS: GameConfigField[] = [
  {
    key: 'theme',
    label: '题库主题',
    description: '覆盖饭局、熟人吐槽、婚恋日常与深夜大胆短答题，默认全主题混搭',
    type: 'select',
    options: [
      { label: WHO_SAID_IT_THEME_LABELS.mixed, value: 'mixed' },
      { label: WHO_SAID_IT_THEME_LABELS.dinner, value: 'dinner' },
      { label: WHO_SAID_IT_THEME_LABELS.friends, value: 'friends' },
      { label: WHO_SAID_IT_THEME_LABELS.couple, value: 'couple' },
      { label: WHO_SAID_IT_THEME_LABELS['late-night'], value: 'late-night' }
    ]
  },
  {
    key: 'rounds',
    label: '总轮数',
    description: '每轮一道匿名短答题，完成全部轮次后统计命中率与总分',
    type: 'number',
    min: 3,
    max: 15,
    step: 1
  },
  {
    key: 'maxAnswerLength',
    label: '回答字数上限',
    description: '限制每条回答的最大字符数（含表情），保持节奏轻快',
    type: 'number',
    min: 20,
    max: 120,
    step: 10
  },
  {
    key: 'stageTimeLimitSec',
    label: '阶段限时（秒）',
    description: '作答与每条猜作者的倒计时，设为 0 则不限时由全员提交或房主推进',
    type: 'number',
    min: 0,
    max: 120,
    step: 15
  }
];

function computeEndsAt(now: number, sec: number): number | null {
  return sec > 0 ? now + sec * 1000 : null;
}

function normalizeAnswerText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function shuffleEntries(items: Array<{ authorId: string; text: string }>): ShuffledAnswerEntry[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr.map((item, idx) => ({
    anonId: `anon-${idx + 1}`,
    label: `回答 #${idx + 1}`,
    text: item.text,
    normalizedText: normalizeAnswerText(item.text),
    authorId: item.authorId
  }));
}

function lockWritingAndProceed(
  state: WhoSaidItServerState,
  now: number
): GameReduceResult<WhoSaidItServerState> {
  const validItems: Array<{ authorId: string; text: string }> = [];
  for (const pid of state.seatOrder) {
    const raw = state.answers[pid];
    if (typeof raw === 'string' && raw.trim().length > 0) {
      validItems.push({ authorId: pid, text: raw.trim() });
    }
  }

  // 少于两份有效答案时重新出题
  if (validItems.length < 2) {
    const { prompt, resetUsed } = pickWhoSaidItPrompt(
      state.config.theme,
      state.usedPromptIds,
      state.currentPrompt.id
    );
    const nextUsed = resetUsed ? [prompt.id] : [...state.usedPromptIds, prompt.id];
    return {
      state: {
        ...state,
        stage: 'writing',
        currentPrompt: prompt,
        usedPromptIds: nextUsed,
        answers: {},
        skippedPlayerIds: [],
        shuffledEntries: [],
        activeEntryIndex: 0,
        guesses: {},
        stageEndsAt: computeEndsAt(now, state.config.stageTimeLimitSec),
        updatedAt: now
      },
      toast: { level: 'warn', message: '有效回答不足 2 份，已自动重新出题' }
    };
  }

  const shuffled = shuffleEntries(validItems);
  return {
    state: {
      ...state,
      stage: 'guessing',
      shuffledEntries: shuffled,
      activeEntryIndex: 0,
      guesses: {},
      stageEndsAt: computeEndsAt(now, state.config.stageTimeLimitSec),
      updatedAt: now
    },
    toast: { level: 'info', message: `收集到 ${shuffled.length} 条匿名回答，开始逐条猜作者` }
  };
}

function finalizeGuessingRound(state: WhoSaidItServerState, now: number): WhoSaidItServerState {
  // 合并同文作者映射：重复文本保留独立编号并支持合并判对同文作者
  const authorsByNormalized = new Map<string, string[]>();
  for (const entry of state.shuffledEntries) {
    const list = authorsByNormalized.get(entry.normalizedText) ?? [];
    if (!list.includes(entry.authorId)) {
      list.push(entry.authorId);
    }
    authorsByNormalized.set(entry.normalizedText, list);
  }

  const nextScores = { ...state.scores };
  const nextStats: Record<string, WhoSaidItPlayerStats> = {};
  for (const pid of state.seatOrder) {
    const cur = state.stats[pid] ?? { answersWritten: 0, guessesTotal: 0, guessesCorrect: 0 };
    nextStats[pid] = { ...cur };
  }

  for (const entry of state.shuffledEntries) {
    if (nextStats[entry.authorId]) {
      nextStats[entry.authorId]!.answersWritten += 1;
    }
  }

  let totalHits = 0;
  const revealedEntries: RevealedAnswerResult[] = state.shuffledEntries.map((entry) => {
    const matchedAuthorIds = authorsByNormalized.get(entry.normalizedText) ?? [entry.authorId];
    const entryGuesses = state.guesses[entry.anonId] ?? {};
    const correctGuesserIds: string[] = [];
    let totalGuesses = 0;

    for (const [guesserId, targetId] of Object.entries(entryGuesses)) {
      // 自己的回答不参与猜测或计分
      if (guesserId === entry.authorId || !state.seatOrder.includes(guesserId)) continue;
      totalGuesses += 1;
      if (nextStats[guesserId]) {
        nextStats[guesserId]!.guessesTotal += 1;
      }
      if (matchedAuthorIds.includes(targetId) && targetId !== guesserId) {
        correctGuesserIds.push(guesserId);
        totalHits += 1;
        nextScores[guesserId] = (nextScores[guesserId] ?? 0) + 1;
        if (nextStats[guesserId]) {
          nextStats[guesserId]!.guessesCorrect += 1;
        }
      }
    }

    return {
      anonId: entry.anonId,
      label: entry.label,
      text: entry.text,
      authorId: entry.authorId,
      matchedAuthorIds,
      correctGuesserIds,
      totalGuesses
    };
  });

  const roundSummary: WhoSaidItRoundSummary = {
    round: state.round,
    promptId: state.currentPrompt.id,
    promptText: state.currentPrompt.text,
    answerCount: state.shuffledEntries.length,
    revealedEntries
  };

  return {
    ...state,
    stage: 'round-result',
    scores: nextScores,
    stats: nextStats,
    stageEndsAt: null,
    lastRoundResult: roundSummary,
    history: [
      ...state.history,
      {
        round: state.round,
        promptId: state.currentPrompt.id,
        answerCount: state.shuffledEntries.length,
        totalHits
      }
    ],
    updatedAt: now
  };
}

function advanceGuessingEntryOrReveal(
  state: WhoSaidItServerState,
  now: number
): GameReduceResult<WhoSaidItServerState> {
  if (state.activeEntryIndex + 1 < state.shuffledEntries.length) {
    return {
      state: {
        ...state,
        activeEntryIndex: state.activeEntryIndex + 1,
        stageEndsAt: computeEndsAt(now, state.config.stageTimeLimitSec),
        updatedAt: now
      }
    };
  }
  const finalized = finalizeGuessingRound(state, now);
  return {
    state: finalized,
    toast: { level: 'success', message: '本轮全部匿名回答已猜完，作者正式揭晓' }
  };
}

export const whoSaidItModule: GameModule<
  WhoSaidItConfig,
  WhoSaidItServerState,
  WhoSaidItClientState,
  WhoSaidItAction
> = {
  meta: META,
  configSchema: whoSaidItConfigSchema,
  defaultConfig: whoSaidItConfigSchema.parse({}),
  configFields: CONFIG_FIELDS,

  createInitialState({ players, config, now }) {
    const parsed = whoSaidItConfigSchema.parse(config);
    const seatOrder = players.map((p) => p.id);
    const { prompt } = pickWhoSaidItPrompt(parsed.theme, []);
    const scores: Record<string, number> = {};
    const stats: Record<string, WhoSaidItPlayerStats> = {};
    for (const pid of seatOrder) {
      scores[pid] = 0;
      stats[pid] = { answersWritten: 0, guessesTotal: 0, guessesCorrect: 0 };
    }

    return {
      kind: 'who-said-it',
      config: parsed,
      seatOrder,
      stage: 'writing',
      round: 1,
      totalRounds: parsed.rounds,
      currentPrompt: prompt,
      usedPromptIds: [prompt.id],
      answers: {},
      skippedPlayerIds: [],
      shuffledEntries: [],
      activeEntryIndex: 0,
      guesses: {},
      scores,
      stats,
      stageEndsAt: computeEndsAt(now, parsed.stageTimeLimitSec),
      lastRoundResult: null,
      history: [],
      updatedAt: now
    };
  },

  reduce(
    state: WhoSaidItServerState,
    action: WhoSaidItAction,
    context: GameActionContext
  ): GameReduceResult<WhoSaidItServerState> {
    if (state.stage === 'finished') {
      return { state };
    }

    const isSeated = state.seatOrder.includes(context.playerId);

    switch (action.type) {
      case 'submit-answer': {
        if (state.stage !== 'writing') {
          return {
            state,
            toast: { level: 'warn', message: '回答已锁定，进入猜作者阶段后不可修改' }
          };
        }
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可提交回答' } };
        }
        const trimmed = (action.payload?.text ?? '').trim();
        if (trimmed.length === 0) {
          return { state, toast: { level: 'warn', message: '回答不能为空，不想写可选择跳过' } };
        }
        const charLen = Array.from(trimmed).length;
        if (charLen > state.config.maxAnswerLength) {
          return {
            state,
            toast: { level: 'warn', message: `回答不能超过 ${state.config.maxAnswerLength} 字` }
          };
        }

        const nextAnswers = { ...state.answers, [context.playerId]: trimmed };
        const nextSkipped = state.skippedPlayerIds.filter((id) => id !== context.playerId);
        const allResponded = state.seatOrder.every(
          (pid) => Boolean(nextAnswers[pid]) || nextSkipped.includes(pid)
        );
        const updated: WhoSaidItServerState = {
          ...state,
          answers: nextAnswers,
          skippedPlayerIds: nextSkipped,
          updatedAt: context.now
        };
        if (allResponded) {
          return lockWritingAndProceed(updated, context.now);
        }
        return { state: updated };
      }

      case 'skip-answer': {
        if (state.stage !== 'writing' || !isSeated) {
          return { state };
        }
        const nextAnswers = { ...state.answers };
        delete nextAnswers[context.playerId];
        const nextSkipped = state.skippedPlayerIds.includes(context.playerId)
          ? state.skippedPlayerIds
          : [...state.skippedPlayerIds, context.playerId];
        const allResponded = state.seatOrder.every(
          (pid) => Boolean(nextAnswers[pid]) || nextSkipped.includes(pid)
        );
        const updated: WhoSaidItServerState = {
          ...state,
          answers: nextAnswers,
          skippedPlayerIds: nextSkipped,
          updatedAt: context.now
        };
        if (allResponded) {
          return lockWritingAndProceed(updated, context.now);
        }
        return { state: updated };
      }

      case 'lock-writing': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前截止作答' } };
        }
        if (state.stage !== 'writing') {
          return { state };
        }
        return lockWritingAndProceed(state, context.now);
      }

      case 'submit-guess': {
        if (state.stage !== 'guessing') {
          return { state, toast: { level: 'warn', message: '当前不在猜作者阶段' } };
        }
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可参与猜测' } };
        }
        const currentEntry = state.shuffledEntries[state.activeEntryIndex];
        if (!currentEntry) return { state };
        if (action.payload?.anonId && action.payload.anonId !== currentEntry.anonId) {
          return { state };
        }
        if (context.playerId === currentEntry.authorId) {
          return { state, toast: { level: 'warn', message: '自己的回答不参与猜测或计分' } };
        }
        const targetId = action.payload?.targetPlayerId ?? '';
        if (!state.seatOrder.includes(targetId) || targetId === context.playerId) {
          return { state, toast: { level: 'warn', message: '请选择其他在座玩家作为猜测作者' } };
        }

        const prevEntryGuesses = state.guesses[currentEntry.anonId] ?? {};
        const nextEntryGuesses = { ...prevEntryGuesses, [context.playerId]: targetId };
        const nextGuesses = { ...state.guesses, [currentEntry.anonId]: nextEntryGuesses };

        const eligibleGuessers = state.seatOrder.filter((id) => id !== currentEntry.authorId);
        const allGuessed = eligibleGuessers.every((id) => Boolean(nextEntryGuesses[id]));
        const updated: WhoSaidItServerState = {
          ...state,
          guesses: nextGuesses,
          updatedAt: context.now
        };
        if (allGuessed) {
          return advanceGuessingEntryOrReveal(updated, context.now);
        }
        return { state: updated };
      }

      case 'next-answer': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可切到下一条回答' } };
        }
        if (state.stage !== 'guessing') {
          return { state };
        }
        return advanceGuessingEntryOrReveal(state, context.now);
      }

      case 'reroll-prompt': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可更换题目' } };
        }
        if (state.stage !== 'writing') {
          return { state, toast: { level: 'warn', message: '仅作答阶段可更换题目' } };
        }
        const { prompt, resetUsed } = pickWhoSaidItPrompt(
          state.config.theme,
          state.usedPromptIds,
          state.currentPrompt.id
        );
        const nextUsed = resetUsed ? [prompt.id] : [...state.usedPromptIds, prompt.id];
        return {
          state: {
            ...state,
            currentPrompt: prompt,
            usedPromptIds: nextUsed,
            answers: {},
            skippedPlayerIds: [],
            stageEndsAt: computeEndsAt(context.now, state.config.stageTimeLimitSec),
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已更换题目，本轮作答已重置' }
        };
      }

      case 'next-round': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可进入下一轮' } };
        }
        if (state.stage !== 'round-result') {
          return { state };
        }
        if (state.round >= state.totalRounds) {
          return {
            state: {
              ...state,
              stage: 'finished',
              stageEndsAt: null,
              updatedAt: context.now
            },
            ended: true,
            toast: { level: 'success', message: '谁说的全部完成，命中率榜单已揭晓' }
          };
        }
        const { prompt, resetUsed } = pickWhoSaidItPrompt(
          state.config.theme,
          state.usedPromptIds,
          state.currentPrompt.id
        );
        const nextUsed = resetUsed ? [prompt.id] : [...state.usedPromptIds, prompt.id];
        return {
          state: {
            ...state,
            stage: 'writing',
            round: state.round + 1,
            currentPrompt: prompt,
            usedPromptIds: nextUsed,
            answers: {},
            skippedPlayerIds: [],
            shuffledEntries: [],
            activeEntryIndex: 0,
            guesses: {},
            stageEndsAt: computeEndsAt(context.now, state.config.stageTimeLimitSec),
            lastRoundResult: null,
            updatedAt: context.now
          }
        };
      }

      case 'finish-game': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前结束对局' } };
        }
        return {
          state: {
            ...state,
            stage: 'finished',
            stageEndsAt: null,
            updatedAt: context.now
          },
          ended: true,
          toast: { level: 'info', message: '房主已提前结算本局' }
        };
      }

      case 'timeout-stage': {
        if (
          action.payload?.round !== state.round ||
          action.payload?.stage !== state.stage ||
          action.payload?.endsAt !== state.stageEndsAt
        ) {
          return { state };
        }
        if (state.stage === 'writing') {
          return lockWritingAndProceed(state, context.now);
        }
        if (state.stage === 'guessing') {
          if (action.payload?.entryIndex !== state.activeEntryIndex) {
            return { state };
          }
          return advanceGuessingEntryOrReveal(state, context.now);
        }
        return { state };
      }

      default:
        return { state };
    }
  },

  projectState(state: WhoSaidItServerState, playerId: string): WhoSaidItClientState {
    const isSeated = state.seatOrder.includes(playerId);
    const currentEntryRaw =
      state.stage === 'guessing' ? (state.shuffledEntries[state.activeEntryIndex] ?? null) : null;
    const currentEntryGuesses = currentEntryRaw
      ? (state.guesses[currentEntryRaw.anonId] ?? {})
      : {};

    const respondedSet = new Set<string>([
      ...Object.keys(state.answers),
      ...state.skippedPlayerIds
    ]);

    return {
      kind: 'who-said-it',
      config: state.config,
      seatOrder: state.seatOrder,
      stage: state.stage,
      round: state.round,
      totalRounds: state.totalRounds,
      currentPrompt: state.currentPrompt,
      myAnswer: isSeated ? (state.answers[playerId] ?? null) : null,
      mySkipped: isSeated ? state.skippedPlayerIds.includes(playerId) : false,
      respondedPlayerIds: state.seatOrder.filter((id) => respondedSet.has(id)),
      // 猜作者阶段只发匿名编号、标签与文本，绝不下发 authorId、提交顺序或提交时间
      currentEntry: currentEntryRaw
        ? {
            anonId: currentEntryRaw.anonId,
            label: currentEntryRaw.label,
            text: currentEntryRaw.text,
            isMyAnswer: currentEntryRaw.authorId === playerId
          }
        : null,
      activeEntryIndex: state.activeEntryIndex,
      totalEntries: state.shuffledEntries.length,
      myGuess:
        isSeated && currentEntryRaw && currentEntryRaw.authorId !== playerId
          ? (currentEntryGuesses[playerId] ?? null)
          : null,
      guessedPlayerIds: Object.keys(currentEntryGuesses),
      scores: state.scores,
      stats: state.stats,
      stageEndsAt: state.stageEndsAt,
      lastRoundResult:
        state.stage === 'round-result' || state.stage === 'finished' ? state.lastRoundResult : null,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(
    state: WhoSaidItServerState,
    players: GamePlayerSeed[]
  ): GameRecordSummaryDraft {
    const nameMap = new Map(players.map((p) => [p.id, p.name]));
    const maxScore = Math.max(0, ...state.seatOrder.map((pid) => state.scores[pid] ?? 0));
    const winnerIds =
      maxScore > 0 ? state.seatOrder.filter((pid) => (state.scores[pid] ?? 0) === maxScore) : [];
    const winnerNames = winnerIds.map((pid) => nameMap.get(pid) ?? '玩家');

    return {
      winnerSummary:
        winnerNames.length > 0
          ? `语癖侦探王：${winnerNames.join('、')}（${maxScore} 分）`
          : '暂无得分',
      topicSummary: `谁说的 · ${WHO_SAID_IT_THEME_LABELS[state.config.theme]} · ${state.history.length} 轮`,
      players: state.seatOrder.map((pid) => {
        const st = state.stats[pid];
        const hitRate =
          st && st.guessesTotal > 0 ? Math.round((st.guessesCorrect / st.guessesTotal) * 100) : 0;
        const score = state.scores[pid] ?? 0;
        return {
          playerSeatId: pid,
          roleLabel: `作答 ${st?.answersWritten ?? 0} 条 · 命中率 ${hitRate}%`,
          score,
          isWinner: maxScore > 0 && score === maxScore
        };
      }),
      result: {
        // 默认不把原始自由文本写入公开战报
        completedRounds: state.history.length,
        totalAnswers: state.history.reduce((sum, item) => sum + item.answerCount, 0),
        totalHits: state.history.reduce((sum, item) => sum + item.totalHits, 0)
      }
    };
  }
};
