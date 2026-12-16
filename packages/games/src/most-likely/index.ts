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
  MOST_LIKELY_THEME_LABELS,
  pickMostLikelyPrompt,
  type MostLikelyPromptItem,
  type MostLikelyTheme
} from './prompts.js';

export * from './prompts.js';

export const mostLikelyConfigSchema = z.object({
  theme: z.enum(['mixed', 'dinner', 'friends', 'couple', 'late-night']).default('mixed'),
  rounds: z.number().int().min(3).max(20).default(8),
  allowSelfVote: z.boolean().default(false),
  roundTimeLimitSec: z.number().int().min(0).max(120).default(30)
});

export type MostLikelyConfig = z.infer<typeof mostLikelyConfigSchema>;

export type MostLikelyStage = 'voting' | 'predicting' | 'round-result' | 'finished';

export interface MostLikelyRoundSummary {
  round: number;
  promptId: string;
  promptText: string;
  theme: Exclude<MostLikelyTheme, 'mixed'>;
  tallies: AnonymousVoteTallyItem[];
  winnerIds: string[];
  maxVotes: number;
  totalVotes: number;
  abstainCount: number;
  isTie: boolean;
  isAllAbstain: boolean;
  correctPredictorIds: string[];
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
  usedPromptIds: string[];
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
  aiPowered: false,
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
    theme: state.currentPrompt.theme,
    tallies: tally.tallies,
    winnerIds: tally.winnerIds,
    maxVotes: tally.maxVotes,
    totalVotes: tally.totalVotes,
    abstainCount: tally.abstainCount,
    isTie: tally.isTie,
    isAllAbstain: tally.isAllAbstain,
    correctPredictorIds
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

  createInitialState({ players, config, now }) {
    const parsed = mostLikelyConfigSchema.parse(config);
    const seatOrder = players.map((p) => p.id);
    const { prompt } = pickMostLikelyPrompt(parsed.theme, []);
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
      usedPromptIds: [prompt.id],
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

      case 'reroll-prompt': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可更换题目' } };
        }
        if (state.stage !== 'voting') {
          return { state, toast: { level: 'warn', message: '仅在投人阶段可更换题目' } };
        }
        const { prompt, resetUsed } = pickMostLikelyPrompt(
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
            votes: {},
            predictions: {},
            stageEndsAt: computeStageEndsAt(context.now, state.config.roundTimeLimitSec),
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已更换新题目，本轮投票已重置' }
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
        const { prompt, resetUsed } = pickMostLikelyPrompt(
          state.config.theme,
          state.usedPromptIds,
          state.currentPrompt.id
        );
        const nextUsed = resetUsed ? [prompt.id] : [...state.usedPromptIds, prompt.id];
        return {
          state: {
            ...state,
            stage: 'voting',
            round: state.round + 1,
            currentPrompt: prompt,
            usedPromptIds: nextUsed,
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
          promptText: h.promptText,
          winnerNames: h.winnerIds.map((pid) => nameMap.get(pid) ?? '玩家'),
          maxVotes: h.maxVotes,
          isAllAbstain: h.isAllAbstain,
          isTie: h.isTie
        }))
      }
    };
  }
};
