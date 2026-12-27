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
  tallyAnonymousVotes,
  validateAnonymousVote,
  type AnonymousVoteTallyItem
} from '../shared/anonymousVote.js';
import {
  canSubmitCustomEntry,
  getMyCustomRemaining,
  interleaveSeedPool,
  isValidCustomTheme,
  popCustomQueueHead,
  type CustomQueueEntry
} from '../shared/customQueue.js';
import {
  MOST_LIKELY_PROMPTS,
  MOST_LIKELY_THEME_LABELS,
  pickMostLikelyPrompt,
  type MostLikelyPromptItem,
  type MostLikelyTheme
} from './prompts.js';

export * from './prompts.js';

export interface MostLikelyInitSeed {
  items?: MostLikelyPromptItem[];
  origin?: 'builtin' | 'ai' | 'ai-fallback';
}

export type MostLikelyKingReaction = 'accept' | 'appeal' | 'toast';

export interface MostLikelyKingChallengeResult {
  kingId: string;
  suspectId: string;
  reaction: MostLikelyKingReaction;
  hit: boolean;
}

export const mostLikelyConfigSchema = z.object({
  theme: z.enum(['mixed', 'dinner', 'friends', 'couple', 'late-night']).default('mixed'),
  rounds: z.number().int().min(3).max(20).default(8),
  allowSelfVote: z.boolean().default(false),
  roundTimeLimitSec: z.number().int().min(0).max(120).default(30),
  enableVoteKingChallenge: z.boolean().default(true)
});

export type MostLikelyConfig = z.infer<typeof mostLikelyConfigSchema>;

export type MostLikelyStage = 'voting' | 'predicting' | 'round-result' | 'finished';

export interface MostLikelyRoundSummary {
  round: number;
  promptId: string;
  promptText: string;
  promptOrigin?: 'builtin' | 'ai' | 'custom';
  theme: Exclude<MostLikelyTheme, 'mixed'>;
  tallies: AnonymousVoteTallyItem[];
  winnerIds: string[];
  maxVotes: number;
  totalVotes: number;
  abstainCount: number;
  isTie: boolean;
  isAllAbstain: boolean;
  correctPredictorIds: string[];
  kingChallenges?: Record<string, MostLikelyKingChallengeResult>;
}

export interface MostLikelyAward {
  title: string;
  description: string;
  playerIds: string[];
  metricLabel: string;
}

export interface MostLikelyServerState {
  kind: 'most-likely';
  config: MostLikelyConfig;
  seatOrder: string[];
  stage: MostLikelyStage;
  round: number;
  totalRounds: number;
  currentPrompt: MostLikelyPromptItem;
  promptPool?: MostLikelyPromptItem[];
  usedPromptIds: string[];
  customQueue?: CustomQueueEntry<MostLikelyPromptItem>[];
  customSubmitCounts?: Record<string, number>;
  customSeq?: number;
  votes: Record<string, string>;
  predictions: Record<string, string>;
  scores: Record<string, number>;
  receivedVotes: Record<string, number>;
  correctGuesses: Record<string, number>;
  stageEndsAt: number | null;
  lastRoundResult: MostLikelyRoundSummary | null;
  history: MostLikelyRoundSummary[];
  awards: MostLikelyAward[];
  updatedAt: number;
}

export interface MostLikelyClientState {
  kind: 'most-likely';
  config: MostLikelyConfig;
  seatOrder: string[];
  stage: MostLikelyStage;
  round: number;
  totalRounds: number;
  currentPrompt: MostLikelyPromptItem;
  customQueueCount?: number;
  myCustomRemaining?: number;
  myVote: string | null;
  myPrediction: string | null;
  votedPlayerIds: string[];
  predictedPlayerIds: string[];
  scores: Record<string, number>;
  stageEndsAt: number | null;
  lastRoundResult: MostLikelyRoundSummary | null;
  history: MostLikelyRoundSummary[];
  awards: MostLikelyAward[];
  updatedAt: number;
}

export type MostLikelyAction =
  | { type: 'cast-vote'; payload?: { targetId?: string } }
  | { type: 'retract-vote' }
  | { type: 'advance-to-predict' }
  | { type: 'submit-prediction'; payload?: { targetId?: string } }
  | { type: 'reveal-round' }
  | { type: 'reroll-prompt' }
  | { type: 'submit-custom-prompt'; payload?: { text?: string } }
  | {
      type: 'king-revenge-guess';
      payload?: { suspectId?: string; reaction?: MostLikelyKingReaction };
    }
  | { type: 'next-round' }
  | { type: 'finish-game' }
  | {
      type: 'timeout-stage';
      payload?: { round?: number; stage?: MostLikelyStage; endsAt?: number };
    };

const META: GameMeta = {
  id: 'most-likely',
  name: '今晚谁最像',
  category: 'party',
  tagline: '匿名指人加预测票王，揭晓瞬间笑出眼泪',
  description:
    '每轮围绕饭局、老友、夫妻或深夜话题匿名投票，再预测谁会当选票王，猜中拿分、被投赢称号',
  minPlayers: 4,
  maxPlayers: 16,
  estimatedMinutes: '10-20 分钟',
  tags: ['匿名投票', '熟人互损', '票王竞猜'],
  aiPowered: true,
  status: 'ready'
};

const CONFIG_FIELDS: GameConfigField[] = [
  {
    key: 'theme',
    label: '题库主题',
    description: '按饭局、老友、婚恋夫妻或深夜话题抽题，默认全主题混搭',
    type: 'select',
    options: [
      { label: MOST_LIKELY_THEME_LABELS.mixed, value: 'mixed' },
      { label: MOST_LIKELY_THEME_LABELS.dinner, value: 'dinner' },
      { label: MOST_LIKELY_THEME_LABELS.friends, value: 'friends' },
      { label: MOST_LIKELY_THEME_LABELS.couple, value: 'couple' },
      { label: MOST_LIKELY_THEME_LABELS['late-night'], value: 'late-night' }
    ]
  },
  {
    key: 'rounds',
    label: '总轮数',
    description: '每轮 1 道题，完成全部轮次后自动公布积分与趣味称号',
    type: 'number',
    min: 3,
    max: 20,
    step: 1
  },
  {
    key: 'allowSelfVote',
    label: '允许投给自己',
    description: '关闭时不能在投人阶段选择自己，预测票王阶段始终可选任何人',
    type: 'boolean'
  },
  {
    key: 'roundTimeLimitSec',
    label: '阶段限时（秒）',
    description: '投人与预测阶段各自的倒计时，设为 0 则不限时由全员锁定或房主推进',
    type: 'number',
    min: 0,
    max: 120,
    step: 15
  },
  {
    key: 'enableVoteKingChallenge',
    label: '开启票王反猜互动',
    description: '每轮揭晓后当选票王可表态并盲猜一位投了自己的真凶，猜中反拿 +1 分且不暴露他人票向',
    type: 'boolean'
  }
];

function computeStageEndsAt(now: number, limitSec: number): number | null {
  return limitSec > 0 ? now + limitSec * 1000 : null;
}

function computeAwards(state: MostLikelyServerState): MostLikelyAward[] {
  const awards: MostLikelyAward[] = [];
  const seatOrder = state.seatOrder;
  if (seatOrder.length === 0) return awards;

  // 1. 全场焦点王：累计被投次数最多
  let maxReceived = 0;
  for (const pid of seatOrder) {
    maxReceived = Math.max(maxReceived, state.receivedVotes[pid] ?? 0);
  }
  if (maxReceived > 0) {
    const focusIds = seatOrder.filter((pid) => (state.receivedVotes[pid] ?? 0) === maxReceived);
    awards.push({
      title: '全场焦点王',
      description: '整场被大家匿名指认次数最多，妥妥的话题中心',
      playerIds: focusIds,
      metricLabel: `累计被投 ${maxReceived} 票`
    });
  }

  // 2. 读心预言家：预测票王得分最高
  let maxScore = 0;
  for (const pid of seatOrder) {
    maxScore = Math.max(maxScore, state.scores[pid] ?? 0);
  }
  if (maxScore > 0) {
    const prophetIds = seatOrder.filter((pid) => (state.scores[pid] ?? 0) === maxScore);
    awards.push({
      title: '读心预言家',
      description: '最摸得透全桌默契，票王预测命中最多',
      playerIds: prophetIds,
      metricLabel: `猜中 ${maxScore} 轮`
    });
  }

  // 3. 隐身路人甲：累计被投最少（至少有有效轮次时）
  const hasAnyVotes = state.history.some((h) => !h.isAllAbstain);
  if (hasAnyVotes) {
    let minReceived = Number.POSITIVE_INFINITY;
    for (const pid of seatOrder) {
      minReceived = Math.min(minReceived, state.receivedVotes[pid] ?? 0);
    }
    if (minReceived < maxReceived) {
      const stealthIds = seatOrder.filter((pid) => (state.receivedVotes[pid] ?? 0) === minReceived);
      awards.push({
        title: '隐身保护罩',
        description: '完美躲过全场火力，存在感稳得像透明人',
        playerIds: stealthIds,
        metricLabel: `仅被投 ${minReceived} 票`
      });
    }
  }

  return awards;
}

function finalizeRound(state: MostLikelyServerState, now: number): MostLikelyServerState {
  const tally = tallyAnonymousVotes(state.seatOrder, state.votes, state.config.allowSelfVote);
  const nextScores: Record<string, number> = { ...state.scores };
  const nextReceived: Record<string, number> = { ...state.receivedVotes };
  const nextCorrect: Record<string, number> = { ...state.correctGuesses };

  const winnerSet = new Set(tally.winnerIds);
  const correctPredictorIds: string[] = [];

  if (!tally.isAllAbstain && winnerSet.size > 0) {
    for (const item of tally.tallies) {
      nextReceived[item.playerId] = (nextReceived[item.playerId] ?? 0) + item.votes;
    }
    for (const pid of state.seatOrder) {
      const pred = state.predictions[pid];
      if (pred && winnerSet.has(pred)) {
        nextScores[pid] = (nextScores[pid] ?? 0) + 1;
        nextCorrect[pid] = (nextCorrect[pid] ?? 0) + 1;
        correctPredictorIds.push(pid);
      }
    }
  }

  const summary: MostLikelyRoundSummary = {
    round: state.round,
    promptId: state.currentPrompt.id,
    promptText: state.currentPrompt.text,
    ...(state.currentPrompt.origin ? { promptOrigin: state.currentPrompt.origin } : {}),
    theme: state.currentPrompt.theme,
    tallies: tally.tallies,
    winnerIds: tally.winnerIds,
    maxVotes: tally.maxVotes,
    totalVotes: tally.totalVotes,
    abstainCount: tally.abstainCount,
    isTie: tally.isTie,
    isAllAbstain: tally.isAllAbstain,
    correctPredictorIds,
    kingChallenges: {}
  };

  return {
    ...state,
    stage: 'round-result',
    scores: nextScores,
    receivedVotes: nextReceived,
    correctGuesses: nextCorrect,
    stageEndsAt: null,
    lastRoundResult: summary,
    history: [...state.history, summary],
    updatedAt: now
  };
}

export const mostLikelyModule: GameModule<
  MostLikelyConfig,
  MostLikelyServerState,
  MostLikelyClientState,
  MostLikelyAction
> = {
  meta: META,
  configSchema: mostLikelyConfigSchema,
  defaultConfig: mostLikelyConfigSchema.parse({}),
  configFields: CONFIG_FIELDS,

  createInitialState({ players, config, now, seed }) {
    const parsed = mostLikelyConfigSchema.parse(config);
    const seatOrder = players.map((p) => p.id);
    const seedObj = (seed && typeof seed === 'object' ? seed : {}) as MostLikelyInitSeed;
    const validAiItems: MostLikelyPromptItem[] = Array.isArray(seedObj.items)
      ? seedObj.items
          .filter(
            (item): item is MostLikelyPromptItem =>
              Boolean(item) &&
              typeof item.text === 'string' &&
              item.text.trim().length >= 4 &&
              item.text.trim().length <= 80 &&
              isValidCustomTheme(item.theme)
          )
          .map((item, idx) => ({
            id: item.id || `ml-ai-${now}-${idx}`,
            theme: item.theme,
            text: item.text.trim(),
            origin: 'ai' as const
          }))
      : [];
    const promptPool = interleaveSeedPool(validAiItems, MOST_LIKELY_PROMPTS);
    const { prompt } = pickMostLikelyPrompt(parsed.theme, [], undefined, promptPool);
    const scores: Record<string, number> = {};
    const receivedVotes: Record<string, number> = {};
    const correctGuesses: Record<string, number> = {};
    for (const pid of seatOrder) {
      scores[pid] = 0;
      receivedVotes[pid] = 0;
      correctGuesses[pid] = 0;
    }

    return {
      kind: 'most-likely',
      config: parsed,
      seatOrder,
      stage: 'voting',
      round: 1,
      totalRounds: parsed.rounds,
      currentPrompt: prompt,
      promptPool,
      usedPromptIds: [prompt.id],
      customQueue: [],
      customSubmitCounts: {},
      customSeq: 0,
      votes: {},
      predictions: {},
      scores,
      receivedVotes,
      correctGuesses,
      stageEndsAt: computeStageEndsAt(now, parsed.roundTimeLimitSec),
      lastRoundResult: null,
      history: [],
      awards: [],
      updatedAt: now
    };
  },

  reduce(
    state: MostLikelyServerState,
    action: MostLikelyAction,
    context: GameActionContext
  ): GameReduceResult<MostLikelyServerState> {
    if (state.stage === 'finished') {
      return { state };
    }

    const isSeated = state.seatOrder.includes(context.playerId);

    switch (action.type) {
      case 'cast-vote': {
        if (state.stage !== 'voting') {
          return { state, toast: { level: 'warn', message: '当前不在投人阶段' } };
        }
        const targetId = action.payload?.targetId ?? '';
        const check = validateAnonymousVote({
          eligiblePlayerIds: state.seatOrder,
          voterId: context.playerId,
          targetId,
          allowSelfVote: state.config.allowSelfVote
        });
        if (!check.ok) {
          const msg =
            check.reason === 'self_vote_forbidden'
              ? '本局设置不允许投给自己'
              : check.reason === 'not_eligible'
                ? '仅本局参与玩家可投票'
                : '请选择有效候选人';
          return { state, toast: { level: 'warn', message: msg } };
        }
        const nextVotes = { ...state.votes, [context.playerId]: targetId };
        const allVoted = state.seatOrder.every((pid) => Boolean(nextVotes[pid]));
        if (allVoted) {
          return {
            state: {
              ...state,
              votes: nextVotes,
              stage: 'predicting',
              stageEndsAt: computeStageEndsAt(context.now, state.config.roundTimeLimitSec),
              updatedAt: context.now
            },
            toast: { level: 'info', message: '全员投人完成，进入票王预测' }
          };
        }
        return {
          state: {
            ...state,
            votes: nextVotes,
            updatedAt: context.now
          }
        };
      }

      case 'retract-vote': {
        if (state.stage !== 'voting' || !isSeated) {
          return { state };
        }
        if (!(context.playerId in state.votes)) {
          return { state };
        }
        const nextVotes = { ...state.votes };
        delete nextVotes[context.playerId];
        return {
          state: {
            ...state,
            votes: nextVotes,
            updatedAt: context.now
          }
        };
      }

      case 'advance-to-predict': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前进入预测阶段' } };
        }
        if (state.stage !== 'voting') {
          return { state };
        }
        return {
          state: {
            ...state,
            stage: 'predicting',
            stageEndsAt: computeStageEndsAt(context.now, state.config.roundTimeLimitSec),
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已锁定本轮投票，请预测票王' }
        };
      }

      case 'submit-prediction': {
        if (state.stage !== 'predicting') {
          return { state, toast: { level: 'warn', message: '当前不在票王预测阶段' } };
        }
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可参与预测' } };
        }
        const targetId = action.payload?.targetId ?? '';
        if (!state.seatOrder.includes(targetId)) {
          return { state, toast: { level: 'warn', message: '请选择有效的预测人选' } };
        }
        const nextPredictions = { ...state.predictions, [context.playerId]: targetId };
        const allPredicted = state.seatOrder.every((pid) => Boolean(nextPredictions[pid]));
        if (allPredicted) {
          const next = finalizeRound({ ...state, predictions: nextPredictions }, context.now);
          return {
            state: next,
            toast: {
              level: 'success',
              message: next.lastRoundResult?.isAllAbstain
                ? '本轮全员弃票，无人获得票王或预测分'
                : '全员预测完成，本轮票王已揭晓'
            }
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
          toast: {
            level: 'info',
            message: next.lastRoundResult?.isAllAbstain
              ? '本轮全员弃票，无人获得票王或预测分'
              : '已揭晓本轮匿名分布与预测结果'
          }
        };
      }

      case 'submit-custom-prompt': {
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可投递内梗题' } };
        }
        const text = typeof action.payload?.text === 'string' ? action.payload.text.trim() : '';
        if (text.length < 4 || text.length > 80) {
          return { state, toast: { level: 'warn', message: '内梗题长度需在 4 到 80 个字之间' } };
        }
        const queue = state.customQueue ?? [];
        const submitCounts = state.customSubmitCounts ?? {};
        const check = canSubmitCustomEntry(queue, submitCounts, context.playerId);
        if (!check.ok) {
          return { state, toast: { level: 'warn', message: check.message } };
        }
        const nextSeq = (state.customSeq ?? 0) + 1;
        const themeFallback: Exclude<MostLikelyTheme, 'mixed'> =
          state.config.theme === 'mixed' ? 'friends' : state.config.theme;
        const item: MostLikelyPromptItem = {
          id: `ml-custom-${nextSeq}`,
          theme: themeFallback,
          text,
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
          toast: { level: 'success', message: '已匿名塞入本桌内梗题，后续换题或下一轮优先登场' }
        };
      }

      case 'king-revenge-guess': {
        if (state.stage !== 'round-result' || !state.lastRoundResult) {
          return { state, toast: { level: 'warn', message: '当前不在票王反猜阶段' } };
        }
        if (!state.config.enableVoteKingChallenge) {
          return { state, toast: { level: 'warn', message: '本局未开启票王反猜互动' } };
        }
        const last = state.lastRoundResult;
        if (last.isAllAbstain || !last.winnerIds.includes(context.playerId)) {
          return { state, toast: { level: 'warn', message: '仅本轮当选票王可发起盲抓真凶' } };
        }
        if (last.kingChallenges?.[context.playerId]) {
          return { state, toast: { level: 'warn', message: '你本轮已经发起过反猜' } };
        }
        const suspectId = action.payload?.suspectId ?? '';
        if (!state.seatOrder.includes(suspectId) || suspectId === context.playerId) {
          return { state, toast: { level: 'warn', message: '请选择一位其他在座玩家' } };
        }
        const reaction: MostLikelyKingReaction =
          action.payload?.reaction === 'appeal' || action.payload?.reaction === 'toast'
            ? action.payload.reaction
            : 'accept';
        const hit = state.votes[suspectId] === context.playerId;
        const nextScores = { ...state.scores };
        if (hit) {
          nextScores[context.playerId] = (nextScores[context.playerId] ?? 0) + 1;
        }
        const challenge: MostLikelyKingChallengeResult = {
          kingId: context.playerId,
          suspectId,
          reaction,
          hit
        };
        const updatedLast: MostLikelyRoundSummary = {
          ...last,
          kingChallenges: {
            ...(last.kingChallenges ?? {}),
            [context.playerId]: challenge
          }
        };
        const nextHistory = [...state.history];
        if (nextHistory.length > 0 && nextHistory[nextHistory.length - 1]?.round === last.round) {
          nextHistory[nextHistory.length - 1] = updatedLast;
        }
        return {
          state: {
            ...state,
            scores: nextScores,
            lastRoundResult: updatedLast,
            history: nextHistory,
            updatedAt: context.now
          },
          toast: hit
            ? { level: 'success', message: '🎯 票王盲抓命中真凶！反杀 +1 分' }
            : { level: 'info', message: '😅 抓错人啦，冤枉了一位无辜好友' }
        };
      }

      case 'reroll-prompt': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可更换题目' } };
        }
        if (state.stage !== 'voting') {
          return { state, toast: { level: 'warn', message: '仅在投人阶段可更换题目' } };
        }
        const popped = popCustomQueueHead(state.customQueue ?? []);
        let nextPrompt: MostLikelyPromptItem;
        let nextUsed: string[];
        if (popped.item) {
          nextPrompt = popped.item;
          nextUsed = [...state.usedPromptIds, popped.item.id];
        } else {
          const picked = pickMostLikelyPrompt(
            state.config.theme,
            state.usedPromptIds,
            state.currentPrompt.id,
            state.promptPool
          );
          nextPrompt = picked.prompt;
          nextUsed = picked.resetUsed
            ? [picked.prompt.id]
            : [...state.usedPromptIds, picked.prompt.id];
        }
        return {
          state: {
            ...state,
            currentPrompt: nextPrompt,
            usedPromptIds: nextUsed,
            customQueue: popped.rest,
            votes: {},
            predictions: {},
            stageEndsAt: computeStageEndsAt(context.now, state.config.roundTimeLimitSec),
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message: popped.item
              ? '已切入本桌匿名内梗题，本轮投票已重置'
              : '已更换新题目，本轮投票已重置'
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
          const finished: MostLikelyServerState = {
            ...state,
            stage: 'finished',
            stageEndsAt: null,
            awards: computeAwards(state),
            updatedAt: context.now
          };
          return {
            state: finished,
            ended: true,
            toast: { level: 'success', message: '全部轮次完成，称号榜已揭晓' }
          };
        }
        const popped = popCustomQueueHead(state.customQueue ?? []);
        let nextPrompt: MostLikelyPromptItem;
        let nextUsed: string[];
        if (popped.item) {
          nextPrompt = popped.item;
          nextUsed = [...state.usedPromptIds, popped.item.id];
        } else {
          const picked = pickMostLikelyPrompt(
            state.config.theme,
            state.usedPromptIds,
            state.currentPrompt.id,
            state.promptPool
          );
          nextPrompt = picked.prompt;
          nextUsed = picked.resetUsed
            ? [picked.prompt.id]
            : [...state.usedPromptIds, picked.prompt.id];
        }
        return {
          state: {
            ...state,
            stage: 'voting',
            round: state.round + 1,
            currentPrompt: nextPrompt,
            usedPromptIds: nextUsed,
            customQueue: popped.rest,
            votes: {},
            predictions: {},
            stageEndsAt: computeStageEndsAt(context.now, state.config.roundTimeLimitSec),
            lastRoundResult: null,
            updatedAt: context.now
          }
        };
      }

      case 'finish-game': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前结束对局' } };
        }
        const finished: MostLikelyServerState = {
          ...state,
          stage: 'finished',
          stageEndsAt: null,
          awards: computeAwards(state),
          updatedAt: context.now
        };
        return {
          state: finished,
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
        if (state.stage === 'voting') {
          return {
            state: {
              ...state,
              stage: 'predicting',
              stageEndsAt: computeStageEndsAt(context.now, state.config.roundTimeLimitSec),
              updatedAt: context.now
            },
            toast: { level: 'info', message: '投人倒计时结束，自动进入票王预测' }
          };
        }
        if (state.stage === 'predicting') {
          const next = finalizeRound(state, context.now);
          return {
            state: next,
            toast: {
              level: 'info',
              message: next.lastRoundResult?.isAllAbstain
                ? '预测倒计时结束，本轮全员弃票'
                : '预测倒计时结束，本轮结果已揭晓'
            }
          };
        }
        return { state };
      }

      default:
        return { state };
    }
  },

  projectState(state: MostLikelyServerState, playerId: string): MostLikelyClientState {
    const isSeated = state.seatOrder.includes(playerId);
    return {
      kind: 'most-likely',
      config: state.config,
      seatOrder: state.seatOrder,
      stage: state.stage,
      round: state.round,
      totalRounds: state.totalRounds,
      currentPrompt: state.currentPrompt,
      customQueueCount: state.customQueue?.length ?? 0,
      myCustomRemaining: getMyCustomRemaining(state.customSubmitCounts ?? {}, playerId, isSeated),
      myVote: isSeated ? (state.votes[playerId] ?? null) : null,
      myPrediction: isSeated ? (state.predictions[playerId] ?? null) : null,
      votedPlayerIds: Object.keys(state.votes),
      predictedPlayerIds: Object.keys(state.predictions),
      scores: state.scores,
      stageEndsAt: state.stageEndsAt,
      lastRoundResult: state.lastRoundResult,
      history: state.history,
      awards: state.awards,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(
    state: MostLikelyServerState,
    players: GamePlayerSeed[]
  ): GameRecordSummaryDraft {
    const nameMap = new Map(players.map((p) => [p.id, p.name]));
    const maxScore = Math.max(0, ...state.seatOrder.map((pid) => state.scores[pid] ?? 0));
    const winnerIds =
      maxScore > 0 ? state.seatOrder.filter((pid) => (state.scores[pid] ?? 0) === maxScore) : [];
    const winnerNames = winnerIds.map((pid) => nameMap.get(pid) ?? '玩家');

    const titleByPlayer = new Map<string, string[]>();
    for (const award of state.awards) {
      for (const pid of award.playerIds) {
        const list = titleByPlayer.get(pid) ?? [];
        list.push(award.title);
        titleByPlayer.set(pid, list);
      }
    }

    return {
      winnerSummary:
        winnerNames.length > 0
          ? `预测冠军：${winnerNames.join('、')}（${maxScore} 分）`
          : '暂无得分',
      topicSummary: `今晚谁最像 · ${MOST_LIKELY_THEME_LABELS[state.config.theme]} · ${state.history.length} 轮`,
      players: state.seatOrder.map((pid) => {
        const score = state.scores[pid] ?? 0;
        const titles = titleByPlayer.get(pid);
        return {
          playerSeatId: pid,
          roleLabel: titles?.length ? titles.join(' / ') : '参与玩家',
          score,
          isWinner: maxScore > 0 && score === maxScore
        };
      }),
      result: {
        theme: state.config.theme,
        completedRounds: state.history.length,
        totalRounds: state.totalRounds,
        awards: state.awards.map((a) => ({
          title: a.title,
          metricLabel: a.metricLabel,
          names: a.playerIds.map((pid) => nameMap.get(pid) ?? '玩家')
        })),
        // 严格只保留聚合票王与票数，绝不写入任何个人投票映射
        roundHighlights: state.history.map((h) => ({
          round: h.round,
          promptText: h.promptOrigin === 'custom' ? '本桌自定义内梗题' : h.promptText,
          winnerNames: h.winnerIds.map((pid) => nameMap.get(pid) ?? '玩家'),
          maxVotes: h.maxVotes,
          isAllAbstain: h.isAllAbstain,
          isTie: h.isTie
        }))
      }
    };
  }
};
