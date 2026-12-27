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
  MINORITY_DILEMMAS,
  MINORITY_NIGHT_THEME_LABELS,
  pickMinorityDilemma,
  type MinorityDilemmaItem,
  type MinorityNightTheme
} from './dilemmas.js';

export * from './dilemmas.js';

export interface MinorityNightInitSeed {
  items?: MinorityDilemmaItem[];
  origin?: 'builtin' | 'ai' | 'ai-fallback';
}

export type MinorityChoice = 'A' | 'B';
export type MinorityNightStage = 'choosing' | 'predicting' | 'round-result' | 'finished';

export const minorityNightConfigSchema = z.object({
  theme: z.enum(['mixed', 'dinner', 'friends', 'couple', 'late-night']).default('mixed'),
  rounds: z.number().int().min(3).max(20).default(8),
  stageTimeLimitSec: z.number().int().min(0).max(120).default(30),
  enableLoneWolfBonus: z.boolean().default(true)
});

export type MinorityNightConfig = z.infer<typeof minorityNightConfigSchema>;

export interface MinorityPlayerRoundOutcome {
  choice: MinorityChoice | null;
  predictedMinority: boolean | null;
  actualInMinority: boolean;
  predictionCorrect: boolean;
  pointsEarned: number;
  isLoneWolf?: boolean;
}

export interface MinorityRoundSummary {
  round: number;
  dilemmaId: string;
  prompt: string;
  dilemmaOrigin?: 'builtin' | 'ai' | 'custom';
  optionA: string;
  optionB: string;
  countA: number;
  countB: number;
  abstainCount: number;
  minoritySide: MinorityChoice | null;
  voided: boolean;
  loneWolfPlayerId?: string | null;
  loneWolfTargetId?: string | null;
}

export interface MinorityPlayerStats {
  minorityTimes: number;
  predictionsTotal: number;
  predictionsCorrect: number;
  loneWolfTimes?: number;
}

export interface MinorityNightServerState {
  kind: 'minority-night';
  config: MinorityNightConfig;
  seatOrder: string[];
  stage: MinorityNightStage;
  round: number;
  totalRounds: number;
  currentDilemma: MinorityDilemmaItem;
  dilemmaPool?: MinorityDilemmaItem[];
  usedDilemmaIds: string[];
  customQueue?: CustomQueueEntry<MinorityDilemmaItem>[];
  customSubmitCounts?: Record<string, number>;
  customSeq?: number;
  choices: Record<string, MinorityChoice>;
  predictions: Record<string, boolean>;
  scores: Record<string, number>;
  stats: Record<string, MinorityPlayerStats>;
  stageEndsAt: number | null;
  lastRoundSummary: MinorityRoundSummary | null;
  lastRoundOutcomes: Record<string, MinorityPlayerRoundOutcome>;
  history: MinorityRoundSummary[];
  updatedAt: number;
}

export interface MinorityNightClientState {
  kind: 'minority-night';
  config: MinorityNightConfig;
  seatOrder: string[];
  stage: MinorityNightStage;
  round: number;
  totalRounds: number;
  currentDilemma: MinorityDilemmaItem;
  customQueueCount?: number;
  myCustomRemaining?: number;
  myChoice: MinorityChoice | null;
  myPrediction: boolean | null;
  chosenPlayerIds: string[];
  predictedPlayerIds: string[];
  scores: Record<string, number>;
  stats: Record<string, MinorityPlayerStats>;
  stageEndsAt: number | null;
  lastRoundSummary: MinorityRoundSummary | null;
  myLastOutcome: MinorityPlayerRoundOutcome | null;
  history: MinorityRoundSummary[];
  updatedAt: number;
}

export type MinorityNightAction =
  | { type: 'submit-choice'; payload?: { choice?: MinorityChoice } }
  | { type: 'advance-to-predict' }
  | { type: 'submit-prediction'; payload?: { isMinority?: boolean } }
  | { type: 'reveal-round' }
  | { type: 'reroll-question' }
  | {
      type: 'submit-custom-dilemma';
      payload?: { prompt?: string; optionA?: string; optionB?: string };
    }
  | { type: 'pick-lone-wolf-target'; payload?: { targetPlayerId?: string } }
  | { type: 'next-round' }
  | { type: 'finish-game' }
  | {
      type: 'timeout-stage';
      payload?: { round?: number; stage?: MinorityNightStage; endsAt?: number };
    };

const META: GameMeta = {
  id: 'minority-night',
  name: '少数派之夜',
  category: 'party',
  tagline: '二选一表态再押自己是否小众，读懂全桌拿双倍分',
  description:
    '每轮面对一道犀利二选一先秘密表态，再判断自己是否落入少数派；猜对得 1 分，身处少数派且猜对额外加 1 分',
  minPlayers: 4,
  maxPlayers: 16,
  estimatedMinutes: '10-20 分钟',
  tags: ['二选一', '少数派博弈', '读心预测'],
  aiPowered: true,
  status: 'ready'
};

const CONFIG_FIELDS: GameConfigField[] = [
  {
    key: 'theme',
    label: '题库主题',
    description: '覆盖饭局酒桌、熟人三观、婚恋夫妻与深夜直白话题，默认全主题混搭',
    type: 'select',
    options: [
      { label: MINORITY_NIGHT_THEME_LABELS.mixed, value: 'mixed' },
      { label: MINORITY_NIGHT_THEME_LABELS.dinner, value: 'dinner' },
      { label: MINORITY_NIGHT_THEME_LABELS.friends, value: 'friends' },
      { label: MINORITY_NIGHT_THEME_LABELS.couple, value: 'couple' },
      { label: MINORITY_NIGHT_THEME_LABELS['late-night'], value: 'late-night' }
    ]
  },
  {
    key: 'rounds',
    label: '总轮数',
    description: '每轮一道二选一问题，按设定轮数自动公布少数派次数与预测准确率',
    type: 'number',
    min: 3,
    max: 20,
    step: 1
  },
  {
    key: 'stageTimeLimitSec',
    label: '阶段限时（秒）',
    description: '表态与预测阶段各自的倒计时，设为 0 则不限时由全员锁定或房主推进',
    type: 'number',
    min: 0,
    max: 120,
    step: 15
  },
  {
    key: 'enableLoneWolfBonus',
    label: '开启独狼暴击',
    description: '全场仅 1 人选中少数派且预测命中时额外暴击 +2 分（共 +4 分），并可指定一人受罚',
    type: 'boolean'
  }
];

function computeEndsAt(now: number, sec: number): number | null {
  return sec > 0 ? now + sec * 1000 : null;
}

function finalizeRound(state: MinorityNightServerState, now: number): MinorityNightServerState {
  let countA = 0;
  let countB = 0;
  for (const pid of state.seatOrder) {
    const c = state.choices[pid];
    if (c === 'A') countA += 1;
    else if (c === 'B') countB += 1;
  }
  const totalValid = countA + countB;
  const abstainCount = Math.max(0, state.seatOrder.length - totalValid);
  const voided = totalValid < 2;
  const minoritySide: MinorityChoice | null =
    !voided && countA > 0 && countB > 0 && countA !== countB ? (countA < countB ? 'A' : 'B') : null;

  const nextScores = { ...state.scores };
  const nextStats: Record<string, MinorityPlayerStats> = {};
  for (const pid of state.seatOrder) {
    const cur = state.stats[pid] ?? {
      minorityTimes: 0,
      predictionsTotal: 0,
      predictionsCorrect: 0
    };
    nextStats[pid] = { ...cur };
  }

  const minorityCount = minoritySide === 'A' ? countA : minoritySide === 'B' ? countB : 0;
  let loneWolfPlayerId: string | null = null;
  if (!voided && minoritySide !== null && totalValid >= 3 && minorityCount === 1) {
    const soleId = state.seatOrder.find((pid) => state.choices[pid] === minoritySide) ?? null;
    if (soleId && state.config.enableLoneWolfBonus && state.predictions[soleId] === true) {
      loneWolfPlayerId = soleId;
    }
  }

  const outcomes: Record<string, MinorityPlayerRoundOutcome> = {};

  for (const pid of state.seatOrder) {
    const choice = state.choices[pid] ?? null;
    const pred = pid in state.predictions ? state.predictions[pid]! : null;
    if (voided || choice === null) {
      outcomes[pid] = {
        choice,
        predictedMinority: pred,
        actualInMinority: false,
        predictionCorrect: false,
        pointsEarned: 0
      };
      continue;
    }

    const actualInMinority = minoritySide !== null && choice === minoritySide;
    if (actualInMinority) {
      nextStats[pid]!.minorityTimes += 1;
    }

    const isLoneWolf = loneWolfPlayerId !== null && pid === loneWolfPlayerId;
    let predictionCorrect = false;
    let pointsEarned = 0;
    if (pred !== null) {
      nextStats[pid]!.predictionsTotal += 1;
      predictionCorrect = pred === actualInMinority;
      if (predictionCorrect) {
        nextStats[pid]!.predictionsCorrect += 1;
        pointsEarned = isLoneWolf ? 4 : actualInMinority ? 2 : 1;
        nextScores[pid] = (nextScores[pid] ?? 0) + pointsEarned;
      }
    }
    if (isLoneWolf) {
      nextStats[pid]!.loneWolfTimes = (nextStats[pid]!.loneWolfTimes ?? 0) + 1;
    }

    outcomes[pid] = {
      choice,
      predictedMinority: pred,
      actualInMinority,
      predictionCorrect,
      pointsEarned,
      ...(isLoneWolf ? { isLoneWolf: true } : {})
    };
  }

  const summary: MinorityRoundSummary = {
    round: state.round,
    dilemmaId: state.currentDilemma.id,
    prompt: state.currentDilemma.prompt,
    ...(state.currentDilemma.origin ? { dilemmaOrigin: state.currentDilemma.origin } : {}),
    optionA: state.currentDilemma.optionA,
    optionB: state.currentDilemma.optionB,
    countA,
    countB,
    abstainCount,
    minoritySide,
    voided,
    loneWolfPlayerId,
    loneWolfTargetId: null
  };

  return {
    ...state,
    stage: 'round-result',
    scores: nextScores,
    stats: nextStats,
    stageEndsAt: null,
    lastRoundSummary: summary,
    lastRoundOutcomes: outcomes,
    history: [...state.history, summary],
    updatedAt: now
  };
}

function transitionFromChoosing(
  state: MinorityNightServerState,
  now: number,
  reasonMsg: string
): GameReduceResult<MinorityNightServerState> {
  const validChoosers = state.seatOrder.filter((pid) => Boolean(state.choices[pid]));
  if (validChoosers.length < 2) {
    const voidedState = finalizeRound(state, now);
    return {
      state: voidedState,
      toast: { level: 'warn', message: '有效选择不足两人，本轮作废' }
    };
  }
  return {
    state: {
      ...state,
      stage: 'predicting',
      stageEndsAt: computeEndsAt(now, state.config.stageTimeLimitSec),
      updatedAt: now
    },
    toast: { level: 'info', message: reasonMsg }
  };
}

export const minorityNightModule: GameModule<
  MinorityNightConfig,
  MinorityNightServerState,
  MinorityNightClientState,
  MinorityNightAction
> = {
  meta: META,
  configSchema: minorityNightConfigSchema,
  defaultConfig: minorityNightConfigSchema.parse({}),
  configFields: CONFIG_FIELDS,

  createInitialState({ players, config, now, seed }) {
    const parsed = minorityNightConfigSchema.parse(config);
    const seatOrder = players.map((p) => p.id);
    const seedObj = (seed && typeof seed === 'object' ? seed : {}) as MinorityNightInitSeed;
    const validAiItems: MinorityDilemmaItem[] = Array.isArray(seedObj.items)
      ? seedObj.items
          .filter(
            (item): item is MinorityDilemmaItem =>
              Boolean(item) &&
              typeof item.prompt === 'string' &&
              item.prompt.trim().length >= 4 &&
              item.prompt.trim().length <= 80 &&
              typeof item.optionA === 'string' &&
              item.optionA.trim().length >= 1 &&
              item.optionA.trim().length <= 36 &&
              typeof item.optionB === 'string' &&
              item.optionB.trim().length >= 1 &&
              item.optionB.trim().length <= 36 &&
              item.optionA.trim() !== item.optionB.trim() &&
              isValidCustomTheme(item.theme)
          )
          .map((item, idx) => ({
            id: item.id || `mn-ai-${now}-${idx}`,
            theme: item.theme,
            prompt: item.prompt.trim(),
            optionA: item.optionA.trim(),
            optionB: item.optionB.trim(),
            origin: 'ai' as const
          }))
      : [];
    const dilemmaPool = interleaveSeedPool(validAiItems, MINORITY_DILEMMAS);
    const { dilemma } = pickMinorityDilemma(parsed.theme, [], undefined, dilemmaPool);
    const scores: Record<string, number> = {};
    const stats: Record<string, MinorityPlayerStats> = {};
    for (const pid of seatOrder) {
      scores[pid] = 0;
      stats[pid] = {
        minorityTimes: 0,
        predictionsTotal: 0,
        predictionsCorrect: 0,
        loneWolfTimes: 0
      };
    }

    return {
      kind: 'minority-night',
      config: parsed,
      seatOrder,
      stage: 'choosing',
      round: 1,
      totalRounds: parsed.rounds,
      currentDilemma: dilemma,
      dilemmaPool,
      usedDilemmaIds: [dilemma.id],
      customQueue: [],
      customSubmitCounts: {},
      customSeq: 0,
      choices: {},
      predictions: {},
      scores,
      stats,
      stageEndsAt: computeEndsAt(now, parsed.stageTimeLimitSec),
      lastRoundSummary: null,
      lastRoundOutcomes: {},
      history: [],
      updatedAt: now
    };
  },

  reduce(
    state: MinorityNightServerState,
    action: MinorityNightAction,
    context: GameActionContext
  ): GameReduceResult<MinorityNightServerState> {
    if (state.stage === 'finished') {
      return { state };
    }

    const isSeated = state.seatOrder.includes(context.playerId);

    switch (action.type) {
      case 'submit-choice': {
        if (state.stage !== 'choosing') {
          return {
            state,
            toast: { level: 'warn', message: '个人选择已锁定，进入预测阶段后不可修改' }
          };
        }
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可表态' } };
        }
        const choice = action.payload?.choice;
        if (choice !== 'A' && choice !== 'B') {
          return { state, toast: { level: 'warn', message: '请选择 A 或 B' } };
        }
        const nextChoices = { ...state.choices, [context.playerId]: choice };
        const allChosen = state.seatOrder.every((pid) => Boolean(nextChoices[pid]));
        if (allChosen) {
          return transitionFromChoosing(
            { ...state, choices: nextChoices },
            context.now,
            '全员表态锁定！请秘密判断自己是否属于少数派'
          );
        }
        return {
          state: {
            ...state,
            choices: nextChoices,
            updatedAt: context.now
          }
        };
      }

      case 'advance-to-predict': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前锁定表态' } };
        }
        if (state.stage !== 'choosing') {
          return { state };
        }
        return transitionFromChoosing(
          state,
          context.now,
          '已锁定本轮表态，请判断自己是否属于少数派'
        );
      }

      case 'submit-prediction': {
        if (state.stage !== 'predicting') {
          return { state, toast: { level: 'warn', message: '当前不在少数派预测阶段' } };
        }
        if (!isSeated || !state.choices[context.playerId]) {
          return {
            state,
            toast: { level: 'warn', message: '本轮未参与表态，无法预测自己是否为少数派' }
          };
        }
        const isMinority = action.payload?.isMinority;
        if (typeof isMinority !== 'boolean') {
          return { state };
        }
        const nextPredictions = { ...state.predictions, [context.playerId]: isMinority };
        const activeChoosers = state.seatOrder.filter((pid) => Boolean(state.choices[pid]));
        const allPredicted = activeChoosers.every((pid) => pid in nextPredictions);
        if (allPredicted) {
          const next = finalizeRound({ ...state, predictions: nextPredictions }, context.now);
          return {
            state: next,
            toast: { level: 'success', message: '全员预测完成，本轮分布已揭晓' }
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

      case 'reveal-round': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前揭晓本轮' } };
        }
        if (state.stage !== 'predicting') {
          return { state };
        }
        const next = finalizeRound(state, context.now);
        return {
          state: next,
          toast: { level: 'info', message: '已揭晓本轮人数分布与个人得分' }
        };
      }

      case 'submit-custom-dilemma': {
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可投递内梗题' } };
        }
        const prompt =
          typeof action.payload?.prompt === 'string' ? action.payload.prompt.trim() : '';
        const optionA =
          typeof action.payload?.optionA === 'string' ? action.payload.optionA.trim() : '';
        const optionB =
          typeof action.payload?.optionB === 'string' ? action.payload.optionB.trim() : '';
        if (prompt.length < 4 || prompt.length > 80) {
          return { state, toast: { level: 'warn', message: '题干长度需在 4 到 80 个字之间' } };
        }
        if (
          optionA.length < 1 ||
          optionA.length > 36 ||
          optionB.length < 1 ||
          optionB.length > 36 ||
          optionA === optionB
        ) {
          return {
            state,
            toast: { level: 'warn', message: '两个选项均需填写（1-36字）且不能相同' }
          };
        }
        const queue = state.customQueue ?? [];
        const submitCounts = state.customSubmitCounts ?? {};
        const check = canSubmitCustomEntry(queue, submitCounts, context.playerId);
        if (!check.ok) {
          return { state, toast: { level: 'warn', message: check.message } };
        }
        const nextSeq = (state.customSeq ?? 0) + 1;
        const themeFallback: Exclude<MinorityNightTheme, 'mixed'> =
          state.config.theme === 'mixed' ? 'friends' : state.config.theme;
        const item: MinorityDilemmaItem = {
          id: `mn-custom-${nextSeq}`,
          theme: themeFallback,
          prompt,
          optionA,
          optionB,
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
          toast: {
            level: 'success',
            message: '已匿名塞入本桌二选一内梗题，后续换题或下一轮优先登场'
          }
        };
      }

      case 'pick-lone-wolf-target': {
        if (state.stage !== 'round-result' || !state.lastRoundSummary) {
          return { state };
        }
        if (state.lastRoundSummary.loneWolfPlayerId !== context.playerId) {
          return { state, toast: { level: 'warn', message: '仅本轮独狼暴击玩家可指定受罚对象' } };
        }
        const targetId = action.payload?.targetPlayerId ?? '';
        if (!state.seatOrder.includes(targetId) || targetId === context.playerId) {
          return { state, toast: { level: 'warn', message: '请选择一位其他在座玩家' } };
        }
        const updatedSummary: MinorityRoundSummary = {
          ...state.lastRoundSummary,
          loneWolfTargetId: targetId
        };
        const nextHistory = [...state.history];
        if (
          nextHistory.length > 0 &&
          nextHistory[nextHistory.length - 1]?.round === updatedSummary.round
        ) {
          nextHistory[nextHistory.length - 1] = updatedSummary;
        }
        return {
          state: {
            ...state,
            lastRoundSummary: updatedSummary,
            history: nextHistory,
            updatedAt: context.now
          },
          toast: { level: 'warn', message: '独狼暴击点名生效！快给被点名玩家抽一张惩罚卡' }
        };
      }

      case 'reroll-question': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可更换题目' } };
        }
        if (state.stage !== 'choosing') {
          return { state, toast: { level: 'warn', message: '仅在表态阶段可换题' } };
        }
        const popped = popCustomQueueHead(state.customQueue ?? []);
        let nextDilemma: MinorityDilemmaItem;
        let nextUsed: string[];
        if (popped.item) {
          nextDilemma = popped.item;
          nextUsed = [...state.usedDilemmaIds, popped.item.id];
        } else {
          const picked = pickMinorityDilemma(
            state.config.theme,
            state.usedDilemmaIds,
            state.currentDilemma.id,
            state.dilemmaPool
          );
          nextDilemma = picked.dilemma;
          nextUsed = picked.resetUsed
            ? [picked.dilemma.id]
            : [...state.usedDilemmaIds, picked.dilemma.id];
        }
        return {
          state: {
            ...state,
            currentDilemma: nextDilemma,
            usedDilemmaIds: nextUsed,
            customQueue: popped.rest,
            choices: {},
            predictions: {},
            stageEndsAt: computeEndsAt(context.now, state.config.stageTimeLimitSec),
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message: popped.item
              ? '已切入本桌匿名二选一内梗题，本轮选择已重置'
              : '已更换二选一题目，本轮选择已重置'
          }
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
            toast: { level: 'success', message: '少数派之夜全部完成，统计榜已揭晓' }
          };
        }
        const popped = popCustomQueueHead(state.customQueue ?? []);
        let nextDilemma: MinorityDilemmaItem;
        let nextUsed: string[];
        if (popped.item) {
          nextDilemma = popped.item;
          nextUsed = [...state.usedDilemmaIds, popped.item.id];
        } else {
          const picked = pickMinorityDilemma(
            state.config.theme,
            state.usedDilemmaIds,
            state.currentDilemma.id,
            state.dilemmaPool
          );
          nextDilemma = picked.dilemma;
          nextUsed = picked.resetUsed
            ? [picked.dilemma.id]
            : [...state.usedDilemmaIds, picked.dilemma.id];
        }
        return {
          state: {
            ...state,
            stage: 'choosing',
            round: state.round + 1,
            currentDilemma: nextDilemma,
            usedDilemmaIds: nextUsed,
            customQueue: popped.rest,
            choices: {},
            predictions: {},
            stageEndsAt: computeEndsAt(context.now, state.config.stageTimeLimitSec),
            lastRoundSummary: null,
            lastRoundOutcomes: {},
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
        if (state.stage === 'choosing') {
          return transitionFromChoosing(state, context.now, '表态倒计时结束，进入少数派预测');
        }
        if (state.stage === 'predicting') {
          const next = finalizeRound(state, context.now);
          return {
            state: next,
            toast: { level: 'info', message: '预测倒计时结束，本轮结果已揭晓' }
          };
        }
        return { state };
      }

      default:
        return { state };
    }
  },

  projectState(state: MinorityNightServerState, playerId: string): MinorityNightClientState {
    const isSeated = state.seatOrder.includes(playerId);
    const isRevealed = state.stage === 'round-result' || state.stage === 'finished';

    return {
      kind: 'minority-night',
      config: state.config,
      seatOrder: state.seatOrder,
      stage: state.stage,
      round: state.round,
      totalRounds: state.totalRounds,
      currentDilemma: state.currentDilemma,
      customQueueCount: state.customQueue?.length ?? 0,
      myCustomRemaining: getMyCustomRemaining(state.customSubmitCounts ?? {}, playerId, isSeated),
      myChoice: isSeated ? (state.choices[playerId] ?? null) : null,
      myPrediction: isSeated && playerId in state.predictions ? state.predictions[playerId]! : null,
      chosenPlayerIds: Object.keys(state.choices),
      predictedPlayerIds: Object.keys(state.predictions),
      scores: state.scores,
      stats: state.stats,
      stageEndsAt: state.stageEndsAt,
      // 揭晓前绝不下发人数分布与个人结算，揭晓后也仅下发聚合分布与本人结算
      lastRoundSummary: isRevealed ? state.lastRoundSummary : null,
      myLastOutcome: isRevealed && isSeated ? (state.lastRoundOutcomes[playerId] ?? null) : null,
      history: state.history,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(
    state: MinorityNightServerState,
    players: GamePlayerSeed[]
  ): GameRecordSummaryDraft {
    const nameMap = new Map(players.map((p) => [p.id, p.name]));
    const maxScore = Math.max(0, ...state.seatOrder.map((pid) => state.scores[pid] ?? 0));
    const winnerIds =
      maxScore > 0 ? state.seatOrder.filter((pid) => (state.scores[pid] ?? 0) === maxScore) : [];
    const winnerNames = winnerIds.map((pid) => nameMap.get(pid) ?? '玩家');
    const validRounds = state.history.filter((h) => !h.voided).length;

    return {
      winnerSummary:
        winnerNames.length > 0
          ? `少数派赢家：${winnerNames.join('、')}（${maxScore} 分）`
          : '暂无得分',
      topicSummary: `少数派之夜 · ${MINORITY_NIGHT_THEME_LABELS[state.config.theme]} · ${validRounds} 轮有效`,
      players: state.seatOrder.map((pid) => {
        const st = state.stats[pid];
        const acc =
          st && st.predictionsTotal > 0
            ? Math.round((st.predictionsCorrect / st.predictionsTotal) * 100)
            : 0;
        const score = state.scores[pid] ?? 0;
        return {
          playerSeatId: pid,
          roleLabel: `少数派 ${st?.minorityTimes ?? 0} 次 · 准确率 ${acc}%`,
          score,
          isWinner: maxScore > 0 && score === maxScore
        };
      }),
      result: {
        validRounds,
        voidedRounds: state.history.filter((h) => h.voided).length,
        roundHighlights: state.history.map((h) => ({
          round: h.round,
          prompt: h.dilemmaOrigin === 'custom' ? '本桌自定义内梗题' : h.prompt,
          countA: h.countA,
          countB: h.countB,
          minoritySide: h.minoritySide,
          voided: h.voided
        }))
      }
    };
  }
};
