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
  TALL_TALES_PROMPTS,
  TALL_TALES_THEME_LABELS,
  pickTallTalesPrompt,
  type TallTalesPromptItem,
  type TallTalesTheme
} from './prompts.js';

export * from './prompts.js';

export interface TallTalesInitSeed {
  items?: TallTalesPromptItem[];
  origin?: 'builtin' | 'ai' | 'ai-fallback';
}

export type TallTalesClaim = 'truth' | 'lie';
export type TallTalesStage = 'prepare' | 'questioning' | 'voting' | 'round-result' | 'finished';

export const tallTalesConfigSchema = z.object({
  theme: z.enum(['mixed', 'dinner', 'friends', 'couple', 'late-night']).default('mixed'),
  roundsPerPlayer: z.number().int().min(1).max(3).default(1),
  voteTimeLimitSec: z.number().int().min(0).max(120).default(30)
});

export type TallTalesConfig = z.infer<typeof tallTalesConfigSchema>;

export interface TallTalesRoundSummary {
  round: number;
  speakerId: string;
  skipped: boolean;
  lockedClaim: TallTalesClaim | null;
  totalVotes: number;
  correctVoterIds: string[];
  fooledVoterIds: string[];
  speakerPoints: number;
}

export interface TallTalesPlayerStats {
  timesSpoken: number;
  fooledTotal: number;
  guessesTotal: number;
  guessesCorrect: number;
}

export interface TallTalesServerState {
  kind: 'tall-tales';
  config: TallTalesConfig;
  seatOrder: string[];
  speakerQueue: string[];
  turnIndex: number;
  stage: TallTalesStage;
  currentSpeakerId: string;
  currentPrompt: TallTalesPromptItem;
  promptPool?: TallTalesPromptItem[];
  usedPromptIds: string[];
  customQueue?: CustomQueueEntry<TallTalesPromptItem>[];
  customSubmitCounts?: Record<string, number>;
  customSeq?: number;
  lockedClaim: TallTalesClaim | null;
  questionerOrder: string[];
  questionerIndex: number;
  votes: Record<string, TallTalesClaim>;
  voteEndsAt: number | null;
  scores: Record<string, number>;
  stats: Record<string, TallTalesPlayerStats>;
  lastRoundResult: TallTalesRoundSummary | null;
  history: TallTalesRoundSummary[];
  updatedAt: number;
}

export interface TallTalesClientState {
  kind: 'tall-tales';
  config: TallTalesConfig;
  seatOrder: string[];
  round: number;
  totalRounds: number;
  stage: TallTalesStage;
  currentSpeakerId: string;
  currentPrompt: TallTalesPromptItem;
  customQueueCount?: number;
  myCustomRemaining?: number;
  claimLocked: boolean;
  myLockedClaim: TallTalesClaim | null;
  revealedClaim: TallTalesClaim | null;
  questionerOrder: string[];
  questionerIndex: number;
  myVote: TallTalesClaim | null;
  votedPlayerIds: string[];
  revealedVotes: Record<string, TallTalesClaim> | null;
  voteEndsAt: number | null;
  scores: Record<string, number>;
  stats: Record<string, TallTalesPlayerStats>;
  lastRoundResult: TallTalesRoundSummary | null;
  history: TallTalesRoundSummary[];
  updatedAt: number;
}

export type TallTalesAction =
  | { type: 'lock-claim'; payload?: { claim?: TallTalesClaim } }
  | { type: 'reroll-prompt' }
  | { type: 'submit-custom-prompt'; payload?: { text?: string } }
  | { type: 'next-questioner' }
  | { type: 'start-voting' }
  | { type: 'cast-vote'; payload?: { guess?: TallTalesClaim } }
  | { type: 'reveal-round' }
  | { type: 'skip-speaker' }
  | { type: 'next-round' }
  | { type: 'finish-game' }
  | { type: 'timeout-vote'; payload?: { round?: number; endsAt?: number } };

const META: GameMeta = {
  id: 'tall-tales',
  name: '全桌撒谎局',
  category: 'party',
  tagline: '真假故事线下开讲，全桌追问识破谎言',
  description: '轮流口述一段亲身经历，开讲前私下锁定真假，全桌轮流追问后投票竞猜，骗过越多人分越高',
  minPlayers: 3,
  maxPlayers: 12,
  estimatedMinutes: '15-25 分钟',
  tags: ['真假故事', '轮流追问', '心理博弈'],
  aiPowered: true,
  status: 'ready'
};

const CONFIG_FIELDS: GameConfigField[] = [
  {
    key: 'theme',
    label: '灵感主题',
    description: '给讲述者提供线下开讲的参考方向，支持开讲前随时换题',
    type: 'select',
    options: [
      { label: TALL_TALES_THEME_LABELS.mixed, value: 'mixed' },
      { label: TALL_TALES_THEME_LABELS.dinner, value: 'dinner' },
      { label: TALL_TALES_THEME_LABELS.friends, value: 'friends' },
      { label: TALL_TALES_THEME_LABELS.couple, value: 'couple' },
      { label: TALL_TALES_THEME_LABELS['late-night'], value: 'late-night' }
    ]
  },
  {
    key: 'roundsPerPlayer',
    label: '每人讲述次数',
    description: '默认每人讲 1 次，按席位轮转，人少可加到 2～3 轮',
    type: 'number',
    min: 1,
    max: 3,
    step: 1
  },
  {
    key: 'voteTimeLimitSec',
    label: '投票限时（秒）',
    description: '开票后的倒计时秒数，设为 0 则不限时由全员锁定或房主揭晓',
    type: 'number',
    min: 0,
    max: 120,
    step: 15
  }
];

function buildQuestioners(seatOrder: readonly string[], speakerId: string): string[] {
  const idx = seatOrder.indexOf(speakerId);
  if (idx === -1) return seatOrder.filter((id) => id !== speakerId);
  return [...seatOrder.slice(idx + 1), ...seatOrder.slice(0, idx)];
}

function finalizeVotingRound(state: TallTalesServerState, now: number): TallTalesServerState {
  const claim = state.lockedClaim!;
  const eligibleVoters = state.seatOrder.filter((id) => id !== state.currentSpeakerId);
  const correctVoterIds: string[] = [];
  const fooledVoterIds: string[] = [];

  const nextScores = { ...state.scores };
  const nextStats: Record<string, TallTalesPlayerStats> = {};
  for (const pid of state.seatOrder) {
    const cur = state.stats[pid] ?? {
      timesSpoken: 0,
      fooledTotal: 0,
      guessesTotal: 0,
      guessesCorrect: 0
    };
    nextStats[pid] = { ...cur };
  }

  for (const voterId of eligibleVoters) {
    const guess = state.votes[voterId];
    if (guess !== 'truth' && guess !== 'lie') continue;
    nextStats[voterId]!.guessesTotal += 1;
    if (guess === claim) {
      correctVoterIds.push(voterId);
      nextScores[voterId] = (nextScores[voterId] ?? 0) + 1;
      nextStats[voterId]!.guessesCorrect += 1;
    } else {
      fooledVoterIds.push(voterId);
    }
  }

  const speakerPoints = fooledVoterIds.length;
  nextScores[state.currentSpeakerId] = (nextScores[state.currentSpeakerId] ?? 0) + speakerPoints;
  if (nextStats[state.currentSpeakerId]) {
    nextStats[state.currentSpeakerId]!.timesSpoken += 1;
    nextStats[state.currentSpeakerId]!.fooledTotal += fooledVoterIds.length;
  }

  const summary: TallTalesRoundSummary = {
    round: state.turnIndex + 1,
    speakerId: state.currentSpeakerId,
    skipped: false,
    lockedClaim: claim,
    totalVotes: correctVoterIds.length + fooledVoterIds.length,
    correctVoterIds,
    fooledVoterIds,
    speakerPoints
  };

  return {
    ...state,
    stage: 'round-result',
    voteEndsAt: null,
    scores: nextScores,
    stats: nextStats,
    lastRoundResult: summary,
    history: [...state.history, summary],
    updatedAt: now
  };
}

function advanceTurnOrFinish(
  state: TallTalesServerState,
  now: number
): GameReduceResult<TallTalesServerState> {
  const nextIndex = state.turnIndex + 1;
  if (nextIndex >= state.speakerQueue.length) {
    return {
      state: {
        ...state,
        stage: 'finished',
        voteEndsAt: null,
        updatedAt: now
      },
      ended: true,
      toast: { level: 'success', message: '全桌撒谎局已全部完成，复盘榜已生成' }
    };
  }

  const nextSpeakerId = state.speakerQueue[nextIndex]!;
  const popped = popCustomQueueHead(state.customQueue ?? []);
  let nextPrompt: TallTalesPromptItem;
  let nextUsed: string[];
  if (popped.item) {
    nextPrompt = popped.item;
    nextUsed = [...state.usedPromptIds, popped.item.id];
  } else {
    const picked = pickTallTalesPrompt(
      state.config.theme,
      state.usedPromptIds,
      state.currentPrompt.id,
      state.promptPool
    );
    nextPrompt = picked.prompt;
    nextUsed = picked.resetUsed ? [picked.prompt.id] : [...state.usedPromptIds, picked.prompt.id];
  }

  return {
    state: {
      ...state,
      turnIndex: nextIndex,
      stage: 'prepare',
      currentSpeakerId: nextSpeakerId,
      currentPrompt: nextPrompt,
      usedPromptIds: nextUsed,
      customQueue: popped.rest,
      lockedClaim: null,
      questionerOrder: buildQuestioners(state.seatOrder, nextSpeakerId),
      questionerIndex: 0,
      votes: {},
      voteEndsAt: null,
      lastRoundResult: null,
      updatedAt: now
    }
  };
}

export const tallTalesModule: GameModule<
  TallTalesConfig,
  TallTalesServerState,
  TallTalesClientState,
  TallTalesAction
> = {
  meta: META,
  configSchema: tallTalesConfigSchema,
  defaultConfig: tallTalesConfigSchema.parse({}),
  configFields: CONFIG_FIELDS,

  createInitialState({ players, config, now, seed }) {
    const parsed = tallTalesConfigSchema.parse(config);
    const seatOrder = players.map((p) => p.id);
    const seedObj = (seed && typeof seed === 'object' ? seed : {}) as TallTalesInitSeed;
    const validAiItems: TallTalesPromptItem[] = Array.isArray(seedObj.items)
      ? seedObj.items
          .filter(
            (item): item is TallTalesPromptItem =>
              Boolean(item) &&
              typeof item.text === 'string' &&
              item.text.trim().length >= 4 &&
              item.text.trim().length <= 80 &&
              isValidCustomTheme(item.theme)
          )
          .map((item, idx) => ({
            id: item.id || `tt-ai-${now}-${idx}`,
            theme: item.theme,
            text: item.text.trim(),
            origin: 'ai' as const
          }))
      : [];
    const promptPool = interleaveSeedPool(validAiItems, TALL_TALES_PROMPTS);
    const speakerQueue: string[] = [];
    for (let r = 0; r < parsed.roundsPerPlayer; r += 1) {
      speakerQueue.push(...seatOrder);
    }

    const firstSpeaker = speakerQueue[0] ?? seatOrder[0] ?? '';
    const { prompt } = pickTallTalesPrompt(parsed.theme, [], undefined, promptPool);
    const scores: Record<string, number> = {};
    const stats: Record<string, TallTalesPlayerStats> = {};
    for (const pid of seatOrder) {
      scores[pid] = 0;
      stats[pid] = { timesSpoken: 0, fooledTotal: 0, guessesTotal: 0, guessesCorrect: 0 };
    }

    return {
      kind: 'tall-tales',
      config: parsed,
      seatOrder,
      speakerQueue,
      turnIndex: 0,
      stage: 'prepare',
      currentSpeakerId: firstSpeaker,
      currentPrompt: prompt,
      promptPool,
      usedPromptIds: [prompt.id],
      customQueue: [],
      customSubmitCounts: {},
      customSeq: 0,
      lockedClaim: null,
      questionerOrder: buildQuestioners(seatOrder, firstSpeaker),
      questionerIndex: 0,
      votes: {},
      voteEndsAt: null,
      scores,
      stats,
      lastRoundResult: null,
      history: [],
      updatedAt: now
    };
  },

  reduce(
    state: TallTalesServerState,
    action: TallTalesAction,
    context: GameActionContext
  ): GameReduceResult<TallTalesServerState> {
    if (state.stage === 'finished') {
      return { state };
    }

    switch (action.type) {
      case 'lock-claim': {
        if (state.stage !== 'prepare') {
          return {
            state,
            toast: { level: 'warn', message: '真假标签已锁定，追问与投票期间不可修改' }
          };
        }
        if (context.playerId !== state.currentSpeakerId) {
          return { state, toast: { level: 'warn', message: '仅本轮讲述者可锁定真假标签' } };
        }
        const claim = action.payload?.claim;
        if (claim !== 'truth' && claim !== 'lie') {
          return { state, toast: { level: 'warn', message: '请选择「真话」或「瞎编」' } };
        }
        return {
          state: {
            ...state,
            lockedClaim: claim,
            stage: 'questioning',
            questionerIndex: 0,
            updatedAt: context.now
          },
          toast: { level: 'info', message: '讲述者已私下锁定真假，请开始口述故事与轮流追问' }
        };
      }

      case 'submit-custom-prompt': {
        if (!state.seatOrder.includes(context.playerId)) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可投递内梗题' } };
        }
        const text = typeof action.payload?.text === 'string' ? action.payload.text.trim() : '';
        if (text.length < 4 || text.length > 80) {
          return { state, toast: { level: 'warn', message: '灵感题长度需在 4 到 80 个字之间' } };
        }
        const queue = state.customQueue ?? [];
        const submitCounts = state.customSubmitCounts ?? {};
        const check = canSubmitCustomEntry(queue, submitCounts, context.playerId);
        if (!check.ok) {
          return { state, toast: { level: 'warn', message: check.message } };
        }
        const nextSeq = (state.customSeq ?? 0) + 1;
        const themeFallback: Exclude<TallTalesTheme, 'mixed'> =
          state.config.theme === 'mixed' ? 'friends' : state.config.theme;
        const item: TallTalesPromptItem = {
          id: `tt-custom-${nextSeq}`,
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
          toast: { level: 'success', message: '已匿名塞入本桌故事灵感题，后续换题或下一轮优先登场' }
        };
      }

      case 'reroll-prompt': {
        if (state.stage !== 'prepare') {
          return { state, toast: { level: 'warn', message: '锁定真假后不可更换灵感题' } };
        }
        if (context.playerId !== state.currentSpeakerId && !context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅讲述者或房主可更换灵感题' } };
        }
        const popped = popCustomQueueHead(state.customQueue ?? []);
        let nextPrompt: TallTalesPromptItem;
        let nextUsed: string[];
        if (popped.item) {
          nextPrompt = popped.item;
          nextUsed = [...state.usedPromptIds, popped.item.id];
        } else {
          const picked = pickTallTalesPrompt(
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
            updatedAt: context.now
          },
          ...(popped.item
            ? { toast: { level: 'info' as const, message: '已切入本桌匿名故事灵感题' } }
            : {})
        };
      }

      case 'next-questioner': {
        if (state.stage !== 'questioning') {
          return { state };
        }
        const currentQ = state.questionerOrder[state.questionerIndex];
        if (
          !context.isAdmin &&
          context.playerId !== state.currentSpeakerId &&
          context.playerId !== currentQ
        ) {
          return {
            state,
            toast: { level: 'warn', message: '仅房主、讲述者或当前追问者可切下一位' }
          };
        }
        const nextIdx =
          state.questionerOrder.length > 0
            ? (state.questionerIndex + 1) % state.questionerOrder.length
            : 0;
        return {
          state: {
            ...state,
            questionerIndex: nextIdx,
            updatedAt: context.now
          }
        };
      }

      case 'start-voting': {
        if (!context.isAdmin && context.playerId !== state.currentSpeakerId) {
          return { state, toast: { level: 'warn', message: '仅房主或讲述者可结束追问并开票' } };
        }
        if (state.stage !== 'questioning' || !state.lockedClaim) {
          return {
            state,
            toast: { level: 'warn', message: '讲述者尚未锁定真假标签，不能开始投票' }
          };
        }
        const voteEndsAt =
          state.config.voteTimeLimitSec > 0
            ? context.now + state.config.voteTimeLimitSec * 1000
            : null;
        return {
          state: {
            ...state,
            stage: 'voting',
            votes: {},
            voteEndsAt,
            updatedAt: context.now
          },
          toast: { level: 'info', message: '追问结束，全桌开始投票判断真假' }
        };
      }

      case 'cast-vote': {
        if (state.stage !== 'voting') {
          return { state, toast: { level: 'warn', message: '当前不在投票阶段' } };
        }
        if (!state.seatOrder.includes(context.playerId)) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可投票' } };
        }
        if (context.playerId === state.currentSpeakerId) {
          return { state, toast: { level: 'warn', message: '讲述者不可为自己投票' } };
        }
        const guess = action.payload?.guess;
        if (guess !== 'truth' && guess !== 'lie') {
          return { state, toast: { level: 'warn', message: '请选择「真话」或「瞎编」' } };
        }
        const nextVotes = { ...state.votes, [context.playerId]: guess };
        const eligibleVoters = state.seatOrder.filter((id) => id !== state.currentSpeakerId);
        const allVoted = eligibleVoters.every((id) => Boolean(nextVotes[id]));
        if (allVoted) {
          const next = finalizeVotingRound({ ...state, votes: nextVotes }, context.now);
          return {
            state: next,
            toast: { level: 'success', message: '全员已投票，真相已揭晓' }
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

      case 'reveal-round': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前揭晓本轮' } };
        }
        if (state.stage !== 'voting') {
          return { state };
        }
        const next = finalizeVotingRound(state, context.now);
        return {
          state: next,
          toast: { level: 'info', message: '已揭晓本轮真假与得分' }
        };
      }

      case 'skip-speaker': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可跳过当前讲述者' } };
        }
        if (
          state.stage !== 'prepare' &&
          state.stage !== 'questioning' &&
          state.stage !== 'voting'
        ) {
          return { state };
        }
        const summary: TallTalesRoundSummary = {
          round: state.turnIndex + 1,
          speakerId: state.currentSpeakerId,
          skipped: true,
          lockedClaim: null,
          totalVotes: 0,
          correctVoterIds: [],
          fooledVoterIds: [],
          speakerPoints: 0
        };
        const skippedState: TallTalesServerState = {
          ...state,
          voteEndsAt: null,
          lastRoundResult: summary,
          history: [...state.history, summary],
          updatedAt: context.now
        };
        const advanced = advanceTurnOrFinish(skippedState, context.now);
        return {
          ...advanced,
          toast: advanced.ended
            ? advanced.toast
            : { level: 'info', message: '已跳过本轮讲述（不计分），轮到下一位' }
        };
      }

      case 'next-round': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可进入下一轮' } };
        }
        if (state.stage !== 'round-result') {
          return { state };
        }
        return advanceTurnOrFinish(state, context.now);
      }

      case 'finish-game': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前结束对局' } };
        }
        return {
          state: {
            ...state,
            stage: 'finished',
            voteEndsAt: null,
            updatedAt: context.now
          },
          ended: true,
          toast: { level: 'info', message: '房主已提前结算本局' }
        };
      }

      case 'timeout-vote': {
        if (
          state.stage !== 'voting' ||
          action.payload?.round !== state.turnIndex + 1 ||
          action.payload?.endsAt !== state.voteEndsAt
        ) {
          return { state };
        }
        const next = finalizeVotingRound(state, context.now);
        return {
          state: next,
          toast: { level: 'info', message: '投票倒计时结束，本轮真相已揭晓' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state: TallTalesServerState, playerId: string): TallTalesClientState {
    const isSpeaker = playerId === state.currentSpeakerId;
    const isRevealed = state.stage === 'round-result' || state.stage === 'finished';
    const isSeated = state.seatOrder.includes(playerId);

    return {
      kind: 'tall-tales',
      config: state.config,
      seatOrder: state.seatOrder,
      round: state.turnIndex + 1,
      totalRounds: state.speakerQueue.length,
      stage: state.stage,
      currentSpeakerId: state.currentSpeakerId,
      currentPrompt: state.currentPrompt,
      customQueueCount: state.customQueue?.length ?? 0,
      myCustomRemaining: getMyCustomRemaining(state.customSubmitCounts ?? {}, playerId, isSeated),
      claimLocked: state.lockedClaim !== null,
      myLockedClaim: isSpeaker ? state.lockedClaim : null,
      revealedClaim: isRevealed ? state.lockedClaim : null,
      questionerOrder: state.questionerOrder,
      questionerIndex: state.questionerIndex,
      myVote: isSeated && !isSpeaker ? (state.votes[playerId] ?? null) : null,
      votedPlayerIds: Object.keys(state.votes),
      revealedVotes: isRevealed ? { ...state.votes } : null,
      voteEndsAt: state.voteEndsAt,
      scores: state.scores,
      stats: state.stats,
      lastRoundResult: state.lastRoundResult,
      history: state.history,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(
    state: TallTalesServerState,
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
          ? `影帝/侦探冠军：${winnerNames.join('、')}（${maxScore} 分）`
          : '暂无得分',
      topicSummary: `全桌撒谎局 · ${TALL_TALES_THEME_LABELS[state.config.theme]} · ${state.history.filter((h) => !h.skipped).length} 轮有效讲述`,
      players: state.seatOrder.map((pid) => {
        const st = state.stats[pid];
        const rate =
          st && st.guessesTotal > 0 ? Math.round((st.guessesCorrect / st.guessesTotal) * 100) : 0;
        const score = state.scores[pid] ?? 0;
        return {
          playerSeatId: pid,
          roleLabel: `骗过 ${st?.fooledTotal ?? 0} 人 · 识破率 ${rate}%`,
          score,
          isWinner: maxScore > 0 && score === maxScore
        };
      }),
      result: {
        // 复盘只展示标签与人数，不存任何故事原文
        completedRounds: state.history.filter((h) => !h.skipped).length,
        skippedRounds: state.history.filter((h) => h.skipped).length,
        roundSummaries: state.history.map((h) => ({
          round: h.round,
          speakerName: nameMap.get(h.speakerId) ?? '玩家',
          skipped: h.skipped,
          claim: h.lockedClaim,
          correctCount: h.correctVoterIds.length,
          fooledCount: h.fooledVoterIds.length
        }))
      }
    };
  }
};
