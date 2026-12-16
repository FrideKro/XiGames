import { z } from 'zod';
import type { GameConfigField, GameModule } from '@xigames/shared';
import { tallyAnonymousVotes, validateAnonymousVote } from '../shared/anonymousVote.js';
import {
  buildRoomPenaltyPool,
  drawFromPenaltyPool,
  drawInPlaceTruth,
  resolvePenaltyDisplayText,
  type ActivePenaltyDraw,
  type PenaltyCategory,
  type PenaltyIntensity,
  type PenaltyPoolSeed
} from '../shared/penaltyPool.js';
import {
  createInitialDinnerEventState,
  pickDinnerEventTemplate,
  type ActiveDinnerEvent,
  type DinnerEventState
} from './dinnerEvents.js';
import {
  generateTeamGrouping,
  type GroupAssignment,
  type GroupConstraint,
  type GroupingMode
} from '../shared/teamGrouping.js';

export * from './dinnerEvents.js';

export const partyToolboxConfigSchema = z.object({
  wheelRule: z.enum(['random', 'cycle']).default('random'),
  defaultTab: z
    .enum(['wheel', 'vote', 'penalty', 'grouping', 'touch', 'scoreboard'])
    .default('wheel'),
  initialScore: z.number().int().min(0).max(10000).default(0),
  allowAllEditScore: z.boolean().default(true)
});

export type PartyToolboxConfig = z.infer<typeof partyToolboxConfigSchema>;
export type PartyToolboxTab = PartyToolboxConfig['defaultTab'];
export type WheelMode = 'players' | 'custom';

export interface WheelResult {
  mode: WheelMode;
  targetIndex: number;
  label: string;
  itemsSnapshot: string[];
  playerId?: string;
  createdAt: number;
}

export interface ScoreEntry {
  entryId: string;
  playerId?: string;
  name: string;
  avatar: string;
  score: number;
}

export interface ScoreChangeDetail {
  entryId: string;
  entryName: string;
  delta: number;
  scoreAfter: number;
}

export interface ScoreTransaction {
  id: string;
  type: 'adjust' | 'transfer';
  changes: ScoreChangeDetail[];
  actorId: string;
  summary: string;
  createdAt: number;
}

export interface WheelProgress {
  wheelRule: PartyToolboxConfig['wheelRule'];
  wheelRevision: number;
  drawnPlayerIds: string[];
  drawnCustomIndices: number[];
}

export interface ToolboxVoteSeat {
  id: string;
  name: string;
  avatar: string;
}

export interface ToolboxVoteTally {
  playerId: string;
  name: string;
  avatar: string;
  votes: number;
}

export interface ToolboxVoteResultSummary {
  tallies: ToolboxVoteTally[];
  winners: ToolboxVoteTally[];
  maxVotes: number;
  totalVotes: number;
  abstainCount: number;
  eligibleCount: number;
  isTie: boolean;
  isAllAbstain: boolean;
  endedReason: 'all_voted' | 'manual' | 'timeout';
  endedAt: number;
}

export interface ToolboxVoteHistoryItem {
  id: string;
  question: string;
  winners: Array<{ playerId: string; name: string; votes: number }>;
  totalVotes: number;
  abstainCount: number;
  eligibleCount: number;
  isAllAbstain: boolean;
  endedAt: number;
}

export interface ToolboxVoteServerState {
  voteId: string;
  roundSeq: number;
  question: string;
  status: 'voting' | 'revealed';
  allowSelfVote: boolean;
  eligibleSeats: ToolboxVoteSeat[];
  votes: Record<string, string>;
  startedAt: number;
  endsAt: number | null;
  result: ToolboxVoteResultSummary | null;
}

export interface ToolboxVoteClientState {
  voteId: string;
  roundSeq: number;
  question: string;
  status: 'voting' | 'revealed';
  allowSelfVote: boolean;
  eligibleSeats: ToolboxVoteSeat[];
  eligibleCount: number;
  votedCount: number;
  myVote: string | null;
  canVote: boolean;
  startedAt: number;
  endsAt: number | null;
  result: ToolboxVoteResultSummary | null;
}

export interface ToolboxPenaltyHistoryItem {
  id: string;
  text: string;
  category: string;
  targetPlayerName?: string;
  isCustom: boolean;
  createdAt: number;
}

export interface DualWheelState {
  roundId: string;
  stage: 'player-locked' | 'task-drawn';
  targetPlayerId: string;
  targetPlayerName: string;
  targetPlayerAvatar: string;
  targetLeft: boolean;
  task: ActivePenaltyDraw | null;
  createdAt: number;
}

export interface ToolboxGroupingState {
  mode: GroupingMode;
  constraints: GroupConstraint[];
  preview: GroupAssignment | null;
  confirmed: GroupAssignment | null;
  lastByePlayerId: string | null;
  conflictMessage: string | null;
  conflictingConstraintIds: string[];
  seatChangedSincePreview: boolean;
}

function createInitialGroupingState(): ToolboxGroupingState {
  return {
    mode: 'two-teams',
    constraints: [],
    preview: null,
    confirmed: null,
    lastByePlayerId: null,
    conflictMessage: null,
    conflictingConstraintIds: [],
    seatChangedSincePreview: false
  };
}

export interface PartyToolboxServerState extends WheelProgress {
  defaultTab: PartyToolboxTab;
  initialScore: number;
  allowAllEditScore: boolean;
  wheelMode: WheelMode;
  customWheelItems: string[];
  lastCustomEditorId?: string;
  wheelSpinSeq: number;
  wheelPlayerIds: string[];
  wheelLastResult: WheelResult | null;
  wheelHistory: Array<{ id: string; label: string; createdAt: number }>;
  scoreEntries: ScoreEntry[];
  removedPlayerScores: Record<string, number>;
  scoreTransactions: ScoreTransaction[];
  vote: ToolboxVoteServerState | null;
  voteSeq: number;
  usedVoteQuestions: string[];
  voteHistory: ToolboxVoteHistoryItem[];
  usedPenaltyIds: string[];
  customPenalties: string[];
  penaltyNonAlcohol: boolean;
  penaltyCategory: PenaltyCategory | 'all';
  penaltyMaxIntensity: PenaltyIntensity;
  activePenalty: ActivePenaltyDraw | null;
  penaltySeq: number;
  penaltyHistory: ToolboxPenaltyHistoryItem[];
  dualWheel: DualWheelState | null;
  dualWheelSeq: number;
  dinnerEvent: DinnerEventState;
  grouping: ToolboxGroupingState;
  startedAt: number;
}

// 旧版快照没有按圈进度和版本号，仍可使用普通随机转盘
export interface PartyToolboxClientState extends Partial<WheelProgress> {
  kind: 'party-toolbox';
  defaultTab: PartyToolboxTab;
  initialScore: number;
  allowAllEditScore: boolean;
  wheelMode: WheelMode;
  customWheelItems: string[];
  wheelSpinSeq: number;
  wheelPlayerIds: string[];
  wheelLastResult: WheelResult | null;
  wheelHistory: Array<{ id: string; label: string; createdAt: number }>;
  scoreEntries: ScoreEntry[];
  scoreTransactions: ScoreTransaction[];
  customItemsEditedByMe?: boolean;
  canEdit: boolean;
  vote?: ToolboxVoteClientState | null;
  voteHistory?: ToolboxVoteHistoryItem[];
  customPenalties?: string[];
  penaltyNonAlcohol?: boolean;
  penaltyCategory?: PenaltyCategory | 'all';
  penaltyMaxIntensity?: PenaltyIntensity;
  activePenalty?: ActivePenaltyDraw | null;
  penaltyHistory?: ToolboxPenaltyHistoryItem[];
  usedPenaltyCount?: number;
  dualWheel?: DualWheelState | null;
  dinnerEvent?: DinnerEventState;
  grouping?: ToolboxGroupingState;
}

export type PartyToolboxAction =
  | { type: 'set-wheel-rule'; payload?: { rule?: unknown; revision?: number } }
  | { type: 'reset-wheel'; payload?: { revision?: number } }
  | { type: 'set-wheel-mode'; payload?: { mode?: unknown; revision?: number } }
  | { type: 'set-custom-wheel-items'; payload?: { items?: unknown; revision?: number } }
  | { type: 'spin-wheel'; payload?: { targetIndex?: unknown; revision?: number } }
  | { type: 'adjust-score'; payload?: { entryId?: unknown; delta?: unknown; note?: unknown } }
  | {
      type: 'transfer-score';
      payload?: { fromEntryId?: unknown; toEntryId?: unknown; amount?: unknown; note?: unknown };
    }
  | { type: 'undo-score'; payload?: unknown }
  | { type: 'add-score-entry'; payload?: { name?: unknown; avatar?: unknown } }
  | { type: 'remove-score-entry'; payload?: { entryId?: unknown } }
  | { type: 'sync-room-players'; payload?: unknown }
  | { type: 'reset-scores'; payload?: unknown }
  | {
      type: 'start-vote';
      payload?: { question?: unknown; allowSelfVote?: unknown; durationSec?: unknown };
    }
  | { type: 'cast-vote'; payload?: { voteId?: unknown; targetPlayerId?: unknown } }
  | { type: 'retract-vote'; payload?: { voteId?: unknown } }
  | { type: 'finish-vote'; payload?: { voteId?: unknown } }
  | { type: 'clear-vote'; payload?: { voteId?: unknown } }
  | { type: 'timeout-vote'; payload?: { voteId?: unknown; endsAt?: unknown } }
  | {
      type: 'draw-penalty';
      payload?: {
        triggerKey?: unknown;
        targetPlayerId?: unknown;
        category?: unknown;
        maxIntensity?: unknown;
        nonAlcohol?: unknown;
      };
    }
  | { type: 'reroll-penalty'; payload?: { triggerKey?: unknown } }
  | { type: 'draw-penalty-truth'; payload?: { triggerKey?: unknown } }
  | { type: 'toggle-penalty-nonalcohol'; payload?: { nonAlcohol?: unknown } }
  | { type: 'set-penalty-filter'; payload?: { category?: unknown; maxIntensity?: unknown } }
  | { type: 'add-custom-penalty'; payload?: { text?: unknown } }
  | { type: 'remove-custom-penalty'; payload?: { text?: unknown } }
  | { type: 'resolve-penalty'; payload?: { triggerKey?: unknown; skipped?: unknown } }
  | { type: 'dual-spin-player'; payload?: { targetPlayerId?: unknown } }
  | { type: 'dual-draw-task'; payload?: { roundId?: unknown } }
  | { type: 'dual-reroll-task'; payload?: { roundId?: unknown } }
  | { type: 'dual-draw-truth'; payload?: { roundId?: unknown } }
  | { type: 'dual-complete'; payload?: { roundId?: unknown; skipped?: unknown } }
  | { type: 'dual-cancel'; payload?: { roundId?: unknown } }
  | { type: 'event-start'; payload?: { intervalSec?: unknown; triggerNow?: unknown } }
  | { type: 'event-pause'; payload?: unknown }
  | { type: 'event-resume'; payload?: unknown }
  | { type: 'event-stop'; payload?: unknown }
  | { type: 'event-complete'; payload?: { eventId?: unknown } }
  | { type: 'event-skip'; payload?: { eventId?: unknown } }
  | { type: 'trigger-event'; payload?: { nextTriggerAt?: unknown } }
  | { type: 'timeout-event'; payload?: { eventId?: unknown; endsAt?: unknown } }
  | { type: 'group-set-mode'; payload?: { mode?: unknown } }
  | {
      type: 'group-add-constraint';
      payload?: { type?: unknown; playerA?: unknown; playerB?: unknown };
    }
  | { type: 'group-remove-constraint'; payload?: { id?: unknown } }
  | { type: 'group-clear-constraints'; payload?: unknown }
  | { type: 'group-preview'; payload?: unknown }
  | { type: 'group-discard-preview'; payload?: unknown }
  | { type: 'group-confirm'; payload?: { syncScoreboard?: unknown } };

export const PARTY_VOTE_PRESET_QUESTIONS: readonly string[] = [
  '谁最会藏私房钱',
  '谁最容易酒后吹牛',
  '谁最爱说回家却又转场',
  '谁喝高了最爱给人发微信',
  '谁在伴侣面前最嘴硬心软',
  '谁最容易把饭局变成吐槽大会',
  '谁的前任故事最像连续剧',
  '谁表面正经其实最会开车',
  '谁最容易被一眼看穿在撒谎',
  '谁买单时最喜欢抢着扫码',
  '谁最容易在群里潜水只看不回',
  '谁喝两杯就开始回忆当年勇',
  '谁在家里财政大权握得最死',
  '谁最容易冲动消费还不敢报原价',
  '谁半夜三点最有可能还没睡',
  '谁最像那种表面答应回头就忘的人',
  '谁恋爱后反差最大',
  '谁最擅长装醉逃酒',
  '谁最容易被另一半一通电话召回',
  '谁私下里其实最闷骚'
];

function pickRandomVoteQuestion(used: readonly string[]): string {
  const unused = PARTY_VOTE_PRESET_QUESTIONS.filter((q) => !used.includes(q));
  const pool = unused.length > 0 ? unused : PARTY_VOTE_PRESET_QUESTIONS;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

function finalizeToolboxVote(
  state: PartyToolboxServerState,
  vote: ToolboxVoteServerState,
  endedReason: 'all_voted' | 'manual' | 'timeout',
  now: number
): PartyToolboxServerState {
  const eligibleIds = vote.eligibleSeats.map((s) => s.id);
  const seatMap = new Map(vote.eligibleSeats.map((s) => [s.id, s]));
  const tally = tallyAnonymousVotes(eligibleIds, vote.votes, vote.allowSelfVote);

  const tallies: ToolboxVoteTally[] = tally.tallies.map((item) => {
    const seat = seatMap.get(item.playerId);
    return {
      playerId: item.playerId,
      name: seat?.name ?? '已离场成员',
      avatar: seat?.avatar ?? '👤',
      votes: item.votes
    };
  });
  const winners = tallies.filter((t) => tally.winnerIds.includes(t.playerId));
  const result: ToolboxVoteResultSummary = {
    tallies,
    winners,
    maxVotes: tally.maxVotes,
    totalVotes: tally.totalVotes,
    abstainCount: tally.abstainCount,
    eligibleCount: eligibleIds.length,
    isTie: tally.isTie,
    isAllAbstain: tally.isAllAbstain,
    endedReason,
    endedAt: now
  };

  const historyItem: ToolboxVoteHistoryItem = {
    id: vote.voteId,
    question: vote.question,
    winners: winners.map((w) => ({ playerId: w.playerId, name: w.name, votes: w.votes })),
    totalVotes: result.totalVotes,
    abstainCount: result.abstainCount,
    eligibleCount: result.eligibleCount,
    isAllAbstain: result.isAllAbstain,
    endedAt: now
  };

  return {
    ...state,
    vote: {
      ...vote,
      status: 'revealed',
      endsAt: null,
      result
    },
    voteHistory: [...(state.voteHistory ?? []), historyItem].slice(-15)
  };
}

const DEFAULT_CUSTOM_WHEEL_ITEMS = [
  '自罚一杯',
  '指定一人喝',
  '高能真心话',
  '发个拼手气红包',
  '左右邻座陪喝半杯',
  '免死金牌'
];

const EXTRA_AVATARS = ['🔥', '⚡', '🎯', '🎲', '🃏', '🏆', '💎', '🌟'] as const;

// 只同步席位，断线和改名不改变当圈资格，积分板仍由玩家手动同步
export function syncToolboxWheelPlayers(
  state: PartyToolboxServerState,
  players: readonly { id: string }[]
): PartyToolboxServerState {
  const ids = players.map((p) => p.id);
  if (
    ids.length === state.wheelPlayerIds.length &&
    ids.every((id, i) => id === state.wheelPlayerIds[i])
  )
    return state;
  const drawn = state.drawnPlayerIds.filter((id) => ids.includes(id));
  const dualWheel = state.dualWheel
    ? {
        ...state.dualWheel,
        targetLeft: !ids.includes(state.dualWheel.targetPlayerId)
      }
    : null;
  const idSet = new Set(ids);
  const grouping = state.grouping
    ? {
        ...state.grouping,
        constraints: state.grouping.constraints.filter(
          (c) => idSet.has(c.playerA) && idSet.has(c.playerB)
        ),
        seatChangedSincePreview: state.grouping.preview
          ? state.grouping.preview.seatIdsSnapshot.length !== ids.length ||
            state.grouping.preview.seatIdsSnapshot.some((id, idx) => id !== ids[idx])
          : false
      }
    : createInitialGroupingState();
  return {
    ...state,
    wheelPlayerIds: ids,
    // 只让当前盘面的变更作废旧操作，切回成员盘时会另行更新版本
    wheelRevision: state.wheelMode === 'players' ? state.wheelRevision + 1 : state.wheelRevision,
    drawnPlayerIds: drawn.length === ids.length ? [] : drawn,
    wheelLastResult: state.wheelLastResult?.mode === 'players' ? null : state.wheelLastResult,
    dualWheel,
    grouping
  };
}

export const partyToolboxModule: GameModule<
  PartyToolboxConfig,
  PartyToolboxServerState,
  PartyToolboxClientState,
  PartyToolboxAction
> = {
  meta: {
    id: 'party-toolbox',
    name: '聚会工具箱',
    category: 'warmup',
    tagline: '集同步转盘、多指触屏抽选与可撤销积分板于一体的桌游辅助',
    description:
      '离线扑克/麻将/桌游全能辅助：支持房内同步转盘抽选先手、手机桌面多指触屏点名与可撤销原子转分积分板',
    minPlayers: 1,
    maxPlayers: 16,
    estimatedMinutes: '随时使用',
    tags: ['聚会辅助', '随机抽签', '记分板'],
    aiPowered: false,
    status: 'ready'
  },

  configSchema: partyToolboxConfigSchema,

  defaultConfig: {
    wheelRule: 'cycle',
    defaultTab: 'wheel',
    initialScore: 0,
    allowAllEditScore: true
  },

  configFields: [
    {
      key: 'defaultTab',
      label: '默认打开工具页签',
      description: '进入房间后默认展示的聚会工具页签，局内可随时切换',
      type: 'select',
      options: [
        { label: '随机转盘（抽先手/抽签）', value: 'wheel' },
        { label: '全员匿名投票', value: 'vote' },
        { label: '统一惩罚池', value: 'penalty' },
        { label: '快速分组', value: 'grouping' },
        { label: '多指触屏抽选', value: 'touch' },
        { label: '通用积分板', value: 'scoreboard' }
      ]
    },
    {
      key: 'wheelRule',
      label: '转盘抽选规则',
      description: '新房默认抽完再洗，旧房缺少此项时保留普通随机',
      type: 'select',
      options: [
        { label: '抽完再洗', value: 'cycle' },
        { label: '普通随机', value: 'random' }
      ]
    },
    {
      key: 'initialScore',
      label: '积分板初始分数',
      description: '扑克/麻将筹码起步分，如 0 或 100',
      type: 'number',
      min: 0,
      max: 10000,
      step: 10
    },
    {
      key: 'allowAllEditScore',
      label: '允许全员操作工具与记分',
      description: '关闭后仅房主可转动转盘或修改分数',
      type: 'boolean'
    }
  ] satisfies GameConfigField[],

  createInitialState({ players, config, now, seed }) {
    const parsed = partyToolboxConfigSchema.parse(config);
    const penaltySeed =
      seed && typeof seed === 'object' && 'penaltyPool' in seed
        ? ((seed as { penaltyPool?: PenaltyPoolSeed }).penaltyPool ?? {})
        : {};
    const scoreEntries: ScoreEntry[] = players.map((p) => ({
      entryId: `p-${p.id}`,
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      score: parsed.initialScore
    }));

    return {
      defaultTab: parsed.defaultTab,
      initialScore: parsed.initialScore,
      allowAllEditScore: parsed.allowAllEditScore,
      wheelMode: players.length >= 2 ? 'players' : 'custom',
      customWheelItems: [...DEFAULT_CUSTOM_WHEEL_ITEMS],
      wheelRule: parsed.wheelRule,
      wheelRevision: now,
      drawnPlayerIds: [],
      drawnCustomIndices: [],
      wheelSpinSeq: 0,
      wheelPlayerIds: players.map((p) => p.id),
      wheelLastResult: null,
      wheelHistory: [],
      scoreEntries,
      removedPlayerScores: {},
      scoreTransactions: [],
      vote: null,
      voteSeq: 0,
      usedVoteQuestions: [],
      voteHistory: [],
      usedPenaltyIds: Array.isArray(penaltySeed.usedPenaltyIds)
        ? [...penaltySeed.usedPenaltyIds]
        : [],
      customPenalties: Array.isArray(penaltySeed.customPenalties)
        ? [...penaltySeed.customPenalties]
        : [],
      penaltyNonAlcohol: penaltySeed.nonAlcohol === true,
      penaltyCategory: 'all',
      penaltyMaxIntensity: 4,
      activePenalty: null,
      penaltySeq: 0,
      penaltyHistory: [],
      dualWheel: null,
      dualWheelSeq: 0,
      dinnerEvent: createInitialDinnerEventState(),
      grouping: createInitialGroupingState(),
      startedAt: now
    };
  },

  reduce(state, action, context) {
    state = syncToolboxWheelPlayers(state, context.players);

    // 内部超时收票与定时饭局事件回调独立于 allowAllEditScore
    if (action.type === 'trigger-event') {
      const ev = state.dinnerEvent ?? createInitialDinnerEventState();
      const p = (action.payload ?? {}) as { nextTriggerAt?: unknown };
      if (
        ev.status !== 'waiting' ||
        ev.activeEvent !== null ||
        ev.nextTriggerAt === null ||
        p.nextTriggerAt !== ev.nextTriggerAt
      ) {
        return { state };
      }
      const picked = pickDinnerEventTemplate(ev.usedTemplateIds);
      const nextSeq = ev.eventSeq + 1;
      const eventId = `evt-${context.now}-${nextSeq}`;
      const activeEvent: ActiveDinnerEvent = {
        eventId,
        templateId: picked.template.id,
        title: picked.template.title,
        description: picked.template.description,
        durationSec: picked.template.durationSec,
        startedAt: context.now,
        endsAt: context.now + picked.template.durationSec * 1000,
        remainingActiveMs: null
      };
      return {
        state: {
          ...state,
          dinnerEvent: {
            ...ev,
            status: 'active',
            nextTriggerAt: null,
            remainingWaitMs: null,
            activeEvent,
            usedTemplateIds: picked.usedTemplateIds,
            eventSeq: nextSeq
          }
        },
        toast: { level: 'info', message: `饭局随机事件触发：${activeEvent.title}` }
      };
    }

    if (action.type === 'timeout-event') {
      const ev = state.dinnerEvent ?? createInitialDinnerEventState();
      const active = ev.activeEvent;
      const p = (action.payload ?? {}) as { eventId?: unknown; endsAt?: unknown };
      if (
        ev.status !== 'active' ||
        !active ||
        active.endsAt === null ||
        p.eventId !== active.eventId ||
        p.endsAt !== active.endsAt
      ) {
        return { state };
      }
      return {
        state: {
          ...state,
          dinnerEvent: {
            ...ev,
            status: 'waiting',
            activeEvent: null,
            nextTriggerAt: context.now + ev.intervalSec * 1000,
            remainingWaitMs: null,
            history: [
              ...ev.history,
              {
                eventId: active.eventId,
                title: active.title,
                outcome: 'timeout' as const,
                endedAt: context.now
              }
            ].slice(-15)
          }
        },
        toast: { level: 'info', message: `饭局事件「${active.title}」倒计时结束` }
      };
    }

    if (action.type === 'timeout-vote') {
      const vote = state.vote;
      if (!vote || vote.status !== 'voting' || vote.endsAt === null) {
        return { state };
      }
      const p = (action.payload ?? {}) as { voteId?: unknown; endsAt?: unknown };
      if (p.voteId !== vote.voteId || p.endsAt !== vote.endsAt) {
        return { state };
      }
      const nextState = finalizeToolboxVote(state, vote, 'timeout', context.now);
      return {
        state: nextState,
        toast: { level: 'info', message: '匿名投票时间到，已揭晓结果' }
      };
    }

    if (action.type === 'cast-vote') {
      const vote = state.vote;
      if (!vote || vote.status !== 'voting') {
        return { state, toast: { level: 'warn', message: '当前没有进行中的匿名投票' } };
      }
      const p = (action.payload ?? {}) as { voteId?: unknown; targetPlayerId?: unknown };
      if (typeof p.voteId === 'string' && p.voteId && p.voteId !== vote.voteId) {
        return { state, toast: { level: 'warn', message: '投票轮次已更新，请重试' } };
      }
      const targetPlayerId = typeof p.targetPlayerId === 'string' ? p.targetPlayerId : '';
      const eligibleIds = vote.eligibleSeats.map((s) => s.id);
      const check = validateAnonymousVote({
        eligiblePlayerIds: eligibleIds,
        voterId: context.playerId,
        targetId: targetPlayerId,
        allowSelfVote: vote.allowSelfVote
      });
      if (!check.ok) {
        const msg =
          check.reason === 'not_eligible'
            ? '本轮投票已锁定席位，你将在下一轮参与'
            : check.reason === 'self_vote_forbidden'
              ? '本轮投票不可投给自己'
              : '请选择本轮有效候选人';
        return { state, toast: { level: 'warn', message: msg } };
      }

      const nextVotes = { ...vote.votes, [context.playerId]: targetPlayerId };
      const updatedVote: ToolboxVoteServerState = {
        ...vote,
        votes: nextVotes
      };
      const allVoted = eligibleIds.every((id) => Boolean(nextVotes[id]));
      if (allVoted) {
        const revealedState = finalizeToolboxVote(state, updatedVote, 'all_voted', context.now);
        return {
          state: revealedState,
          toast: { level: 'success', message: '全员已投票，匿名结果已揭晓' }
        };
      }
      return {
        state: {
          ...state,
          vote: updatedVote
        }
      };
    }

    if (action.type === 'retract-vote') {
      const vote = state.vote;
      if (!vote || vote.status !== 'voting') {
        return { state, toast: { level: 'warn', message: '当前没有进行中的匿名投票' } };
      }
      const p = (action.payload ?? {}) as { voteId?: unknown };
      if (typeof p.voteId === 'string' && p.voteId && p.voteId !== vote.voteId) {
        return { state, toast: { level: 'warn', message: '投票轮次已更新，请重试' } };
      }
      if (!vote.eligibleSeats.some((s) => s.id === context.playerId)) {
        return { state, toast: { level: 'warn', message: '你不在本轮投票席位中' } };
      }
      if (!(context.playerId in vote.votes)) {
        return { state };
      }
      const nextVotes = { ...vote.votes };
      delete nextVotes[context.playerId];
      return {
        state: {
          ...state,
          vote: {
            ...vote,
            votes: nextVotes
          }
        }
      };
    }

    const canMutate = context.isAdmin || state.allowAllEditScore;
    if (!canMutate) {
      return {
        state,
        toast: { level: 'error', message: '当前仅房主有权限操作工具箱' }
      };
    }

    if (
      action.payload &&
      typeof action.payload === 'object' &&
      'revision' in action.payload &&
      action.payload.revision !== state.wheelRevision
    ) {
      return { state, toast: { level: 'warn', message: '转盘已更新，请重新操作' } };
    }
    const actorName = context.players.find((p) => p.id === context.playerId)?.name ?? '成员';

    switch (action.type) {
      case 'set-wheel-rule': {
        const rule = action.payload?.rule;
        if ((rule !== 'cycle' && rule !== 'random') || rule === state.wheelRule) return { state };
        return { state: { ...state, wheelRule: rule, wheelRevision: state.wheelRevision + 1 } };
      }
      case 'reset-wheel': {
        const cleared =
          state.wheelMode === 'players' ? { drawnPlayerIds: [] } : { drawnCustomIndices: [] };
        return {
          state: {
            ...state,
            ...cleared,
            wheelLastResult: null,
            wheelRevision: state.wheelRevision + 1
          },
          toast: { level: 'success', message: '已重置当前转盘进度' }
        };
      }
      case 'set-wheel-mode': {
        const mode = action.payload?.mode;
        if ((mode !== 'players' && mode !== 'custom') || mode === state.wheelMode) return { state };
        return {
          state: {
            ...state,
            wheelMode: mode,
            wheelLastResult: null,
            wheelRevision: state.wheelRevision + 1
          }
        };
      }

      case 'set-custom-wheel-items': {
        const rawItems =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { items?: unknown; revision?: number }).items
            : undefined;
        if (!Array.isArray(rawItems)) {
          return { state, toast: { level: 'warn', message: '转盘选项格式无效' } };
        }
        const cleaned = rawItems
          .map((item) => (typeof item === 'string' ? item.trim().slice(0, 20) : ''))
          .filter(Boolean)
          .slice(0, 16);

        if (cleaned.length < 2) {
          return { state, toast: { level: 'warn', message: '请至少保留 2 个转盘选项' } };
        }

        if (
          cleaned.length === state.customWheelItems.length &&
          cleaned.every((item, i) => item === state.customWheelItems[i])
        )
          return { state };
        return {
          state: {
            ...state,
            drawnCustomIndices: [],
            wheelRevision: state.wheelRevision + 1,
            wheelLastResult: state.wheelMode === 'custom' ? null : state.wheelLastResult,
            customWheelItems: cleaned,
            lastCustomEditorId: context.playerId
          },
          toast: {
            level: 'success',
            message: `已更新 ${cleaned.length} 个转盘选项，已重置自定义进度`
          }
        };
      }

      case 'spin-wheel': {
        const isPlayersMode = state.wheelMode === 'players';
        const playerItems = context.players.map((p) => ({
          label: p.name,
          playerId: p.id
        }));
        const itemsSnapshot = isPlayersMode
          ? playerItems.map((x) => x.label)
          : state.customWheelItems;

        if (itemsSnapshot.length < 2) {
          return {
            state,
            toast: {
              level: 'warn',
              message: isPlayersMode
                ? '房内人数不足 2 人，可切换到自定义选项转盘'
                : '请至少配置 2 个自定义转盘选项'
            }
          };
        }

        // 盘面索引不变，最后一项也能沿用完整盘面的动画
        const cycle = state.wheelRule === 'cycle';
        const candidates = itemsSnapshot
          .map((_, i) => i)
          .filter(
            (i) =>
              !cycle ||
              !(isPlayersMode
                ? state.drawnPlayerIds.includes(playerItems[i]!.playerId)
                : state.drawnCustomIndices.includes(i))
          );
        const requested = action.payload?.targetIndex;
        const specified =
          context.isAdmin &&
          typeof requested === 'number' &&
          Number.isInteger(requested) &&
          requested >= 0 &&
          requested < itemsSnapshot.length;
        if (specified && !candidates.includes(requested)) {
          return { state, toast: { level: 'warn', message: '该项本圈已抽过' } };
        }
        const targetIndex = specified
          ? requested
          : candidates[Math.floor(Math.random() * candidates.length)]!;

        const chosenLabel = itemsSnapshot[targetIndex]!;
        const chosenPlayerId = isPlayersMode ? playerItems[targetIndex]?.playerId : undefined;
        const result: WheelResult = {
          mode: state.wheelMode,
          targetIndex,
          label: chosenLabel,
          itemsSnapshot,
          ...(chosenPlayerId ? { playerId: chosenPlayerId } : {}),
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            wheelSpinSeq: state.wheelSpinSeq + 1,
            wheelRevision: state.wheelRevision + 1,
            drawnPlayerIds:
              cycle && chosenPlayerId
                ? candidates.length === 1
                  ? []
                  : [...state.drawnPlayerIds, chosenPlayerId]
                : state.drawnPlayerIds,
            drawnCustomIndices:
              cycle && !isPlayersMode
                ? candidates.length === 1
                  ? []
                  : [...state.drawnCustomIndices, targetIndex]
                : state.drawnCustomIndices,
            wheelLastResult: result,
            wheelHistory: [
              ...state.wheelHistory,
              {
                id: `wh-${context.now}-${state.wheelSpinSeq + 1}`,
                label: chosenLabel,
                createdAt: context.now
              }
            ].slice(-15)
          },
          toast: { level: 'info', message: `转盘抽中：${chosenLabel}` }
        };
      }

      case 'adjust-score': {
        const p = (action.payload ?? {}) as { entryId?: unknown; delta?: unknown; note?: unknown };
        const entryId = typeof p.entryId === 'string' ? p.entryId : '';
        const delta =
          typeof p.delta === 'number' && Number.isFinite(p.delta) ? p.delta : Number.NaN;
        if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10000) {
          return { state, toast: { level: 'warn', message: '分值调整须为 ±10000 以内的非零整数' } };
        }

        const target = state.scoreEntries.find((e) => e.entryId === entryId);
        if (!target) {
          return { state, toast: { level: 'warn', message: '未找到对应记分对象' } };
        }

        const nextScore = target.score + delta;
        const note = typeof p.note === 'string' ? p.note.trim().slice(0, 24) : '';
        const sign = delta > 0 ? `+${delta}` : `${delta}`;
        const tx: ScoreTransaction = {
          id: `tx-${context.now}-${state.scoreTransactions.length + 1}`,
          type: 'adjust',
          changes: [
            {
              entryId: target.entryId,
              entryName: target.name,
              delta,
              scoreAfter: nextScore
            }
          ],
          actorId: context.playerId,
          summary: `${actorName} 为 ${target.name} ${sign}${note ? `（${note}）` : ''}`,
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            scoreEntries: state.scoreEntries.map((e) =>
              e.entryId === entryId ? { ...e, score: nextScore } : e
            ),
            scoreTransactions: [...state.scoreTransactions, tx].slice(-40)
          }
        };
      }

      case 'transfer-score': {
        const p = (action.payload ?? {}) as {
          fromEntryId?: unknown;
          toEntryId?: unknown;
          amount?: unknown;
          note?: unknown;
        };
        const fromId = typeof p.fromEntryId === 'string' ? p.fromEntryId : '';
        const toId = typeof p.toEntryId === 'string' ? p.toEntryId : '';
        const amount =
          typeof p.amount === 'number' && Number.isFinite(p.amount) ? p.amount : Number.NaN;

        if (!fromId || !toId || fromId === toId) {
          return { state, toast: { level: 'warn', message: '请选择不同的转出方与接收方' } };
        }
        if (!Number.isInteger(amount) || amount <= 0 || amount > 10000) {
          return { state, toast: { level: 'warn', message: '转分数值须为 1-10000 的正整数' } };
        }

        const fromEntry = state.scoreEntries.find((e) => e.entryId === fromId);
        const toEntry = state.scoreEntries.find((e) => e.entryId === toId);
        if (!fromEntry || !toEntry) {
          return { state, toast: { level: 'warn', message: '未找到对应的记分对象' } };
        }

        const fromAfter = fromEntry.score - amount;
        const toAfter = toEntry.score + amount;
        const note = typeof p.note === 'string' ? p.note.trim().slice(0, 24) : '';
        const tx: ScoreTransaction = {
          id: `tx-${context.now}-${state.scoreTransactions.length + 1}`,
          type: 'transfer',
          changes: [
            {
              entryId: fromEntry.entryId,
              entryName: fromEntry.name,
              delta: -amount,
              scoreAfter: fromAfter
            },
            {
              entryId: toEntry.entryId,
              entryName: toEntry.name,
              delta: amount,
              scoreAfter: toAfter
            }
          ],
          actorId: context.playerId,
          summary: `${fromEntry.name} → ${toEntry.name} 转出 ${amount}${note ? `（${note}）` : ''}`,
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            scoreEntries: state.scoreEntries.map((e) => {
              if (e.entryId === fromId) return { ...e, score: fromAfter };
              if (e.entryId === toId) return { ...e, score: toAfter };
              return e;
            }),
            scoreTransactions: [...state.scoreTransactions, tx].slice(-40)
          },
          toast: {
            level: 'success',
            message: `${fromEntry.name} 向 ${toEntry.name} 转分 ${amount}`
          }
        };
      }

      case 'undo-score': {
        if (state.scoreTransactions.length === 0) {
          return { state, toast: { level: 'info', message: '暂无可撤销的积分记录' } };
        }
        const lastTx = state.scoreTransactions[state.scoreTransactions.length - 1]!;
        if (
          lastTx.changes.some((ch) => !state.scoreEntries.some((e) => e.entryId === ch.entryId))
        ) {
          return {
            state,
            toast: { level: 'warn', message: '请先同步已移除的房内成员，再撤销本笔记分' }
          };
        }
        const deltaMap = new Map<string, number>();
        for (const ch of lastTx.changes) {
          deltaMap.set(ch.entryId, (deltaMap.get(ch.entryId) ?? 0) - ch.delta);
        }

        return {
          state: {
            ...state,
            scoreEntries: state.scoreEntries.map((e) => {
              const rev = deltaMap.get(e.entryId);
              return rev !== undefined ? { ...e, score: e.score + rev } : e;
            }),
            scoreTransactions: state.scoreTransactions.slice(0, -1)
          },
          toast: { level: 'info', message: `已撤销：${lastTx.summary}` }
        };
      }

      case 'add-score-entry': {
        if (state.scoreEntries.length >= 16) {
          return { state, toast: { level: 'warn', message: '积分板最多支持 16 个对象' } };
        }
        const p = (action.payload ?? {}) as { name?: unknown; avatar?: unknown };
        const name = typeof p.name === 'string' ? p.name.trim().slice(0, 16) : '';
        if (!name) {
          return { state, toast: { level: 'warn', message: '请输入成员或队伍名称' } };
        }
        const avatar =
          typeof p.avatar === 'string' && p.avatar.trim()
            ? p.avatar.trim().slice(0, 8)
            : EXTRA_AVATARS[state.scoreEntries.length % EXTRA_AVATARS.length]!;

        const entry: ScoreEntry = {
          entryId: `custom-${context.now}-${state.scoreEntries.length + 1}`,
          name,
          avatar,
          score: state.initialScore
        };

        return {
          state: {
            ...state,
            scoreEntries: [...state.scoreEntries, entry]
          },
          toast: { level: 'success', message: `已添加记分对象：${name}` }
        };
      }

      case 'remove-score-entry': {
        if (state.scoreEntries.length <= 1) {
          return { state, toast: { level: 'warn', message: '积分板至少保留 1 个记分对象' } };
        }
        const entryId =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { entryId?: unknown }).entryId
            : undefined;
        if (typeof entryId !== 'string') return { state };

        const target = state.scoreEntries.find((e) => e.entryId === entryId);
        if (!target) return { state };

        const removedPlayerScores = { ...state.removedPlayerScores };
        if (target.playerId) removedPlayerScores[target.playerId] = target.score;
        return {
          state: {
            ...state,
            removedPlayerScores,
            // 自定义对象移除后无法同步恢复，整笔移除关联的撤销记录，避免阻塞其他撤销
            scoreTransactions: target.playerId
              ? state.scoreTransactions
              : state.scoreTransactions.filter(
                  (tx) => !tx.changes.some((ch) => ch.entryId === entryId)
                ),
            scoreEntries: state.scoreEntries.filter((e) => e.entryId !== entryId)
          },
          toast: { level: 'info', message: `已移除：${target.name}` }
        };
      }

      case 'sync-room-players': {
        const existingPlayerIds = new Set(
          state.scoreEntries.map((e) => e.playerId).filter((id): id is string => Boolean(id))
        );
        const missing = context.players.filter((p) => !existingPlayerIds.has(p.id));
        if (missing.length === 0) {
          return { state, toast: { level: 'info', message: '房内所有玩家已在积分板中' } };
        }

        const addedEntries: ScoreEntry[] = [];
        const removedPlayerScores = { ...state.removedPlayerScores };
        for (const p of missing) {
          if (state.scoreEntries.length + addedEntries.length >= 16) break;
          addedEntries.push({
            entryId: `p-${p.id}`,
            playerId: p.id,
            name: p.name,
            avatar: p.avatar,
            score: removedPlayerScores[p.id] ?? state.initialScore
          });
          delete removedPlayerScores[p.id];
        }

        return {
          state: {
            ...state,
            removedPlayerScores,
            scoreEntries: [...state.scoreEntries, ...addedEntries]
          },
          toast: { level: 'success', message: `已同步 ${addedEntries.length} 位新进玩家` }
        };
      }

      case 'reset-scores': {
        return {
          state: {
            ...state,
            scoreEntries: state.scoreEntries.map((e) => ({
              ...e,
              score: state.initialScore
            })),
            removedPlayerScores: {},
            scoreTransactions: []
          },
          toast: { level: 'info', message: `全部积分已重置为 ${state.initialScore}` }
        };
      }

      case 'start-vote': {
        if (context.players.length < 3) {
          return {
            state,
            toast: { level: 'warn', message: '匿名投票至少需要 3 位玩家在场' }
          };
        }
        const p = (action.payload ?? {}) as {
          question?: unknown;
          allowSelfVote?: unknown;
          durationSec?: unknown;
        };
        const rawQuestion = typeof p.question === 'string' ? p.question.trim().slice(0, 40) : '';
        const usedQuestions = state.usedVoteQuestions ?? [];
        const question = rawQuestion || pickRandomVoteQuestion(usedQuestions);
        const allowSelfVote = p.allowSelfVote === true;
        const durationSec =
          typeof p.durationSec === 'number' &&
          Number.isInteger(p.durationSec) &&
          (p.durationSec === 0 || (p.durationSec >= 15 && p.durationSec <= 180))
            ? p.durationSec
            : 0;
        const nextSeq = (state.voteSeq ?? 0) + 1;
        const voteId = `vote-${context.now}-${nextSeq}`;
        const eligibleSeats: ToolboxVoteSeat[] = context.players.map((pl) => ({
          id: pl.id,
          name: pl.name,
          avatar: pl.avatar
        }));
        const nextUsed = rawQuestion
          ? usedQuestions
          : [...usedQuestions.filter((q) => q !== question), question].slice(
              -PARTY_VOTE_PRESET_QUESTIONS.length
            );

        return {
          state: {
            ...state,
            voteSeq: nextSeq,
            usedVoteQuestions: nextUsed,
            vote: {
              voteId,
              roundSeq: nextSeq,
              question,
              status: 'voting',
              allowSelfVote,
              eligibleSeats,
              votes: {},
              startedAt: context.now,
              endsAt: durationSec > 0 ? context.now + durationSec * 1000 : null,
              result: null
            }
          },
          toast: { level: 'info', message: `已发起匿名投票：${question}` }
        };
      }

      case 'finish-vote': {
        const vote = state.vote;
        if (!vote || vote.status !== 'voting') {
          return { state, toast: { level: 'warn', message: '当前没有进行中的匿名投票' } };
        }
        const p = (action.payload ?? {}) as { voteId?: unknown };
        if (typeof p.voteId === 'string' && p.voteId && p.voteId !== vote.voteId) {
          return { state, toast: { level: 'warn', message: '投票轮次已更新，请重试' } };
        }
        const nextState = finalizeToolboxVote(state, vote, 'manual', context.now);
        return {
          state: nextState,
          toast: { level: 'success', message: '已提前收票并揭晓结果' }
        };
      }

      case 'clear-vote': {
        if (!state.vote) return { state };
        const p = (action.payload ?? {}) as { voteId?: unknown };
        if (typeof p.voteId === 'string' && p.voteId && p.voteId !== state.vote.voteId) {
          return { state };
        }
        return {
          state: {
            ...state,
            vote: null
          }
        };
      }

      case 'set-penalty-filter': {
        const p = (action.payload ?? {}) as { category?: unknown; maxIntensity?: unknown };
        const validCats = new Set([
          'all',
          'drinking',
          'roast',
          'romance',
          'couple',
          'late_night',
          'custom'
        ]);
        const nextCat =
          typeof p.category === 'string' && validCats.has(p.category)
            ? (p.category as PenaltyCategory | 'all')
            : state.penaltyCategory;
        const nextIntensity =
          p.maxIntensity === 1 ||
          p.maxIntensity === 2 ||
          p.maxIntensity === 3 ||
          p.maxIntensity === 4
            ? (p.maxIntensity as PenaltyIntensity)
            : state.penaltyMaxIntensity;
        return {
          state: {
            ...state,
            penaltyCategory: nextCat,
            penaltyMaxIntensity: nextIntensity
          }
        };
      }

      case 'toggle-penalty-nonalcohol': {
        const p = (action.payload ?? {}) as { nonAlcohol?: unknown };
        const nextNonAlcohol =
          typeof p.nonAlcohol === 'boolean' ? p.nonAlcohol : !state.penaltyNonAlcohol;
        let nextActive = state.activePenalty;
        if (nextActive && nextActive.source === 'pool' && nextActive.involvesAlcohol) {
          const pool = buildRoomPenaltyPool(state.customPenalties);
          const item = pool.find((x) => x.id === nextActive!.itemId);
          if (item) {
            const resolved = resolvePenaltyDisplayText(item, nextNonAlcohol);
            nextActive = {
              ...nextActive,
              text: resolved.displayText,
              nonAlcoholApplied: resolved.nonAlcoholApplied
            };
          }
        }
        let nextDualWheel = state.dualWheel;
        if (
          nextDualWheel?.task &&
          nextDualWheel.task.source === 'pool' &&
          nextDualWheel.task.involvesAlcohol
        ) {
          const pool = buildRoomPenaltyPool(state.customPenalties);
          const item = pool.find((x) => x.id === nextDualWheel!.task!.itemId);
          if (item) {
            const resolved = resolvePenaltyDisplayText(item, nextNonAlcohol);
            nextDualWheel = {
              ...nextDualWheel,
              task: {
                ...nextDualWheel.task,
                text: resolved.displayText,
                nonAlcoholApplied: resolved.nonAlcoholApplied
              }
            };
          }
        }
        return {
          state: {
            ...state,
            penaltyNonAlcohol: nextNonAlcohol,
            activePenalty: nextActive,
            dualWheel: nextDualWheel
          }
        };
      }

      case 'add-custom-penalty': {
        const p = (action.payload ?? {}) as { text?: unknown };
        const text = typeof p.text === 'string' ? p.text.trim().slice(0, 80) : '';
        if (!text) {
          return { state, toast: { level: 'warn', message: '请输入自定义惩罚内容' } };
        }
        if (state.customPenalties.includes(text)) {
          return { state, toast: { level: 'info', message: '该条自定义惩罚已存在' } };
        }
        if (state.customPenalties.length >= 30) {
          return { state, toast: { level: 'warn', message: '自定义惩罚最多添加 30 条' } };
        }
        return {
          state: {
            ...state,
            customPenalties: [...state.customPenalties, text]
          },
          toast: { level: 'success', message: '已加入本场房主自定义惩罚池' }
        };
      }

      case 'remove-custom-penalty': {
        const p = (action.payload ?? {}) as { text?: unknown };
        const text = typeof p.text === 'string' ? p.text.trim() : '';
        if (!text || !state.customPenalties.includes(text)) return { state };
        return {
          state: {
            ...state,
            customPenalties: state.customPenalties.filter((item) => item !== text)
          }
        };
      }

      case 'draw-penalty': {
        const p = (action.payload ?? {}) as {
          triggerKey?: unknown;
          targetPlayerId?: unknown;
          category?: unknown;
          maxIntensity?: unknown;
          nonAlcohol?: unknown;
        };
        const reqKey =
          typeof p.triggerKey === 'string' && p.triggerKey.trim() ? p.triggerKey.trim() : '';
        // 幂等保护：相同 triggerKey 连点或重发不重抽
        if (reqKey && state.activePenalty?.triggerKey === reqKey) {
          return { state };
        }
        const nextSeq = (state.penaltySeq ?? 0) + 1;
        const triggerKey = reqKey || `tb-${state.startedAt}-${nextSeq}`;
        const category =
          typeof p.category === 'string'
            ? (p.category as PenaltyCategory | 'all')
            : state.penaltyCategory;
        const maxIntensity =
          p.maxIntensity === 1 ||
          p.maxIntensity === 2 ||
          p.maxIntensity === 3 ||
          p.maxIntensity === 4
            ? (p.maxIntensity as PenaltyIntensity)
            : state.penaltyMaxIntensity;
        const nonAlcoholOnly =
          typeof p.nonAlcohol === 'boolean' ? p.nonAlcohol : state.penaltyNonAlcohol;
        const targetId = typeof p.targetPlayerId === 'string' ? p.targetPlayerId : undefined;
        const targetName = targetId
          ? context.players.find((pl) => pl.id === targetId)?.name
          : undefined;

        const pool = buildRoomPenaltyPool(state.customPenalties);
        const drawn = drawFromPenaltyPool(pool, state.usedPenaltyIds, {
          filter: {
            playerCount: context.players.length,
            category,
            maxIntensity,
            nonAlcoholOnly
          }
        });
        if (drawn.exhausted || !drawn.item) {
          return {
            state,
            toast: {
              level: 'warn',
              message: '当前筛选条件下暂无可用惩罚，请放宽分类或尺度后再抽'
            }
          };
        }

        const active: ActivePenaltyDraw = {
          triggerKey,
          source: 'pool',
          itemId: drawn.item.id,
          category: drawn.item.category,
          text: drawn.displayText,
          originalText: drawn.item.text,
          ...(drawn.item.nonAlcoholAlternative
            ? { nonAlcoholAlternative: drawn.item.nonAlcoholAlternative }
            : {}),
          involvesAlcohol: drawn.item.involvesAlcohol,
          nonAlcoholApplied: drawn.nonAlcoholApplied,
          isCustom: Boolean(drawn.item.isCustom),
          ...(targetId ? { targetPlayerId: targetId } : {}),
          ...(targetName ? { targetPlayerName: targetName } : {}),
          rerollCount: 0,
          poolRotated: drawn.rotated,
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            penaltySeq: nextSeq,
            usedPenaltyIds: drawn.usedIds,
            activePenalty: active
          },
          toast: drawn.rotated
            ? { level: 'info', message: '本场惩罚池已轮完，已自动重新洗牌抽取' }
            : { level: 'info', message: '已从统一惩罚池抽取一条惩罚' }
        };
      }

      case 'reroll-penalty': {
        const cur = state.activePenalty;
        if (!cur) {
          return { state, toast: { level: 'warn', message: '当前没有可更换的惩罚' } };
        }
        const p = (action.payload ?? {}) as { triggerKey?: unknown };
        if (typeof p.triggerKey === 'string' && p.triggerKey && p.triggerKey !== cur.triggerKey) {
          return { state };
        }
        const pool = buildRoomPenaltyPool(state.customPenalties);
        const drawn = drawFromPenaltyPool(pool, state.usedPenaltyIds, {
          filter: {
            playerCount: context.players.length,
            category: state.penaltyCategory,
            maxIntensity: state.penaltyMaxIntensity,
            nonAlcoholOnly: state.penaltyNonAlcohol
          },
          excludeId: cur.itemId
        });
        if (drawn.exhausted || !drawn.item) {
          return {
            state,
            toast: { level: 'warn', message: '当前筛选条件下暂无其他可换惩罚' }
          };
        }

        return {
          state: {
            ...state,
            usedPenaltyIds: drawn.usedIds,
            activePenalty: {
              ...cur,
              source: 'pool',
              itemId: drawn.item.id,
              category: drawn.item.category,
              text: drawn.displayText,
              originalText: drawn.item.text,
              ...(drawn.item.nonAlcoholAlternative
                ? { nonAlcoholAlternative: drawn.item.nonAlcoholAlternative }
                : { nonAlcoholAlternative: undefined }),
              involvesAlcohol: drawn.item.involvesAlcohol,
              nonAlcoholApplied: drawn.nonAlcoholApplied,
              isCustom: Boolean(drawn.item.isCustom),
              rerollCount: cur.rerollCount + 1,
              poolRotated: drawn.rotated
            }
          },
          toast: drawn.rotated
            ? { level: 'info', message: '惩罚池已轮完重新洗牌，已更换新题' }
            : { level: 'info', message: '已更换一条新惩罚' }
        };
      }

      case 'draw-penalty-truth': {
        const cur = state.activePenalty;
        const p = (action.payload ?? {}) as { triggerKey?: unknown };
        if (
          cur &&
          typeof p.triggerKey === 'string' &&
          p.triggerKey &&
          p.triggerKey !== cur.triggerKey
        ) {
          return { state };
        }
        const truth = drawInPlaceTruth(state.usedPenaltyIds, cur?.itemId);
        const nextSeq = cur ? state.penaltySeq : (state.penaltySeq ?? 0) + 1;
        const nextActive: ActivePenaltyDraw = {
          triggerKey: cur?.triggerKey ?? `tb-${state.startedAt}-${nextSeq}`,
          source: 'truth',
          itemId: truth.id,
          category: 'truth',
          text: truth.text,
          originalText: truth.text,
          involvesAlcohol: false,
          nonAlcoholApplied: false,
          isCustom: false,
          ...(cur?.targetPlayerId ? { targetPlayerId: cur.targetPlayerId } : {}),
          ...(cur?.targetPlayerName ? { targetPlayerName: cur.targetPlayerName } : {}),
          rerollCount: cur ? cur.rerollCount + 1 : 0,
          poolRotated: truth.rotated,
          createdAt: cur?.createdAt ?? context.now
        };

        return {
          state: {
            ...state,
            penaltySeq: nextSeq,
            usedPenaltyIds: truth.usedIds,
            activePenalty: nextActive
          },
          toast: { level: 'info', message: '已切换为原位真心话' }
        };
      }

      case 'resolve-penalty': {
        const cur = state.activePenalty;
        if (!cur) return { state };
        const p = (action.payload ?? {}) as { triggerKey?: unknown; skipped?: unknown };
        if (typeof p.triggerKey === 'string' && p.triggerKey && p.triggerKey !== cur.triggerKey) {
          return { state };
        }
        const skipped = p.skipped === true;
        const historyItem: ToolboxPenaltyHistoryItem = {
          id: cur.triggerKey,
          text: cur.isCustom ? '房主自定义惩罚' : cur.text,
          category: cur.category,
          ...(cur.targetPlayerName ? { targetPlayerName: cur.targetPlayerName } : {}),
          isCustom: cur.isCustom,
          createdAt: context.now
        };
        return {
          state: {
            ...state,
            activePenalty: null,
            penaltyHistory: skipped
              ? state.penaltyHistory
              : [...(state.penaltyHistory ?? []), historyItem].slice(-15)
          },
          toast: { level: 'info', message: skipped ? '已跳过本条惩罚' : '惩罚已完成' }
        };
      }

      case 'dual-spin-player': {
        // 已锁定人选时，重复点击不会重新选人
        if (state.dualWheel) {
          return { state };
        }
        if (context.players.length < 2) {
          return { state, toast: { level: 'warn', message: '双重转盘至少需要 2 位玩家' } };
        }
        const cycle = state.wheelRule === 'cycle';
        const candidates = context.players.filter(
          (pl) => !cycle || !state.drawnPlayerIds.includes(pl.id)
        );
        const pool = candidates.length > 0 ? candidates : context.players;
        const p = (action.payload ?? {}) as { targetPlayerId?: unknown };
        const requested =
          context.isAdmin && typeof p.targetPlayerId === 'string'
            ? pool.find((pl) => pl.id === p.targetPlayerId)
            : undefined;
        const chosen = requested ?? pool[Math.floor(Math.random() * pool.length)]!;
        const nextSeq = (state.dualWheelSeq ?? 0) + 1;
        const nextDrawnPlayers = cycle
          ? pool.length === 1
            ? []
            : [...state.drawnPlayerIds, chosen.id]
          : state.drawnPlayerIds;

        return {
          state: {
            ...state,
            dualWheelSeq: nextSeq,
            drawnPlayerIds: nextDrawnPlayers,
            dualWheel: {
              roundId: `dw-${state.startedAt}-${nextSeq}`,
              stage: 'player-locked',
              targetPlayerId: chosen.id,
              targetPlayerName: chosen.name,
              targetPlayerAvatar: chosen.avatar,
              targetLeft: false,
              task: null,
              createdAt: context.now
            }
          },
          toast: { level: 'info', message: `双重转盘锁定：${chosen.name}，请继续抽取任务` }
        };
      }

      case 'dual-draw-task': {
        const dw = state.dualWheel;
        if (!dw || dw.stage !== 'player-locked') {
          return { state };
        }
        const p = (action.payload ?? {}) as { roundId?: unknown };
        if (typeof p.roundId === 'string' && p.roundId && p.roundId !== dw.roundId) {
          return { state };
        }
        if (dw.targetLeft) {
          return {
            state,
            toast: { level: 'warn', message: `${dw.targetPlayerName} 已离场，请取消整轮后重抽` }
          };
        }
        const pool = buildRoomPenaltyPool(state.customPenalties);
        const drawn = drawFromPenaltyPool(pool, state.usedPenaltyIds, {
          filter: {
            playerCount: context.players.length,
            category: state.penaltyCategory,
            maxIntensity: state.penaltyMaxIntensity,
            nonAlcoholOnly: state.penaltyNonAlcohol
          }
        });
        if (drawn.exhausted || !drawn.item) {
          return {
            state,
            toast: { level: 'warn', message: '当前筛选条件下暂无可用任务，请放宽条件' }
          };
        }
        const task: ActivePenaltyDraw = {
          triggerKey: dw.roundId,
          source: 'pool',
          itemId: drawn.item.id,
          category: drawn.item.category,
          text: drawn.displayText,
          originalText: drawn.item.text,
          ...(drawn.item.nonAlcoholAlternative
            ? { nonAlcoholAlternative: drawn.item.nonAlcoholAlternative }
            : {}),
          involvesAlcohol: drawn.item.involvesAlcohol,
          nonAlcoholApplied: drawn.nonAlcoholApplied,
          isCustom: Boolean(drawn.item.isCustom),
          targetPlayerId: dw.targetPlayerId,
          targetPlayerName: dw.targetPlayerName,
          rerollCount: 0,
          poolRotated: drawn.rotated,
          createdAt: context.now
        };
        return {
          state: {
            ...state,
            usedPenaltyIds: drawn.usedIds,
            dualWheel: {
              ...dw,
              stage: 'task-drawn',
              task
            }
          },
          toast: { level: 'success', message: `${dw.targetPlayerName} 抽中任务` }
        };
      }

      case 'dual-reroll-task': {
        const dw = state.dualWheel;
        if (!dw || dw.stage !== 'task-drawn' || !dw.task) return { state };
        const p = (action.payload ?? {}) as { roundId?: unknown };
        if (typeof p.roundId === 'string' && p.roundId && p.roundId !== dw.roundId) {
          return { state };
        }
        if (dw.targetLeft) {
          return { state, toast: { level: 'warn', message: '目标已离场，请取消整轮' } };
        }
        const pool = buildRoomPenaltyPool(state.customPenalties);
        const drawn = drawFromPenaltyPool(pool, state.usedPenaltyIds, {
          filter: {
            playerCount: context.players.length,
            category: state.penaltyCategory,
            maxIntensity: state.penaltyMaxIntensity,
            nonAlcoholOnly: state.penaltyNonAlcohol
          },
          excludeId: dw.task.itemId
        });
        if (drawn.exhausted || !drawn.item) {
          return { state, toast: { level: 'warn', message: '当前暂无其他可换任务' } };
        }
        return {
          state: {
            ...state,
            usedPenaltyIds: drawn.usedIds,
            dualWheel: {
              ...dw,
              task: {
                ...dw.task,
                source: 'pool',
                itemId: drawn.item.id,
                category: drawn.item.category,
                text: drawn.displayText,
                originalText: drawn.item.text,
                ...(drawn.item.nonAlcoholAlternative
                  ? { nonAlcoholAlternative: drawn.item.nonAlcoholAlternative }
                  : { nonAlcoholAlternative: undefined }),
                involvesAlcohol: drawn.item.involvesAlcohol,
                nonAlcoholApplied: drawn.nonAlcoholApplied,
                isCustom: Boolean(drawn.item.isCustom),
                rerollCount: dw.task.rerollCount + 1,
                poolRotated: drawn.rotated
              }
            }
          },
          toast: { level: 'info', message: `已为 ${dw.targetPlayerName} 更换新任务` }
        };
      }

      case 'dual-draw-truth': {
        const dw = state.dualWheel;
        if (!dw || dw.targetLeft) return { state };
        const p = (action.payload ?? {}) as { roundId?: unknown };
        if (typeof p.roundId === 'string' && p.roundId && p.roundId !== dw.roundId) {
          return { state };
        }
        const truth = drawInPlaceTruth(state.usedPenaltyIds, dw.task?.itemId);
        const task: ActivePenaltyDraw = {
          triggerKey: dw.roundId,
          source: 'truth',
          itemId: truth.id,
          category: 'truth',
          text: truth.text,
          originalText: truth.text,
          involvesAlcohol: false,
          nonAlcoholApplied: false,
          isCustom: false,
          targetPlayerId: dw.targetPlayerId,
          targetPlayerName: dw.targetPlayerName,
          rerollCount: (dw.task?.rerollCount ?? 0) + 1,
          poolRotated: truth.rotated,
          createdAt: dw.task?.createdAt ?? context.now
        };
        return {
          state: {
            ...state,
            usedPenaltyIds: truth.usedIds,
            dualWheel: {
              ...dw,
              stage: 'task-drawn',
              task
            }
          },
          toast: { level: 'info', message: `已为 ${dw.targetPlayerName} 切换原位真心话` }
        };
      }

      case 'dual-complete': {
        const dw = state.dualWheel;
        if (!dw) return { state };
        const p = (action.payload ?? {}) as { roundId?: unknown; skipped?: unknown };
        if (typeof p.roundId === 'string' && p.roundId && p.roundId !== dw.roundId) {
          return { state };
        }
        const skipped = p.skipped === true;
        const nextPenaltyHistory =
          !skipped && dw.task
            ? [
                ...(state.penaltyHistory ?? []),
                {
                  id: dw.roundId,
                  text: dw.task.isCustom ? '房主自定义惩罚' : dw.task.text,
                  category: dw.task.category,
                  targetPlayerName: dw.targetPlayerName,
                  isCustom: dw.task.isCustom,
                  createdAt: context.now
                }
              ].slice(-15)
            : state.penaltyHistory;
        return {
          state: {
            ...state,
            dualWheel: null,
            penaltyHistory: nextPenaltyHistory
          },
          toast: { level: 'info', message: skipped ? '已跳过本轮双重转盘' : '本轮双重转盘已完成' }
        };
      }

      case 'dual-cancel': {
        if (!state.dualWheel) return { state };
        const p = (action.payload ?? {}) as { roundId?: unknown };
        if (typeof p.roundId === 'string' && p.roundId && p.roundId !== state.dualWheel.roundId) {
          return { state };
        }
        return {
          state: {
            ...state,
            dualWheel: null
          },
          toast: { level: 'info', message: '已取消本轮双重转盘' }
        };
      }

      case 'event-start': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'error', message: '仅房主可开启饭局定时事件' } };
        }
        const ev = state.dinnerEvent ?? createInitialDinnerEventState();
        const p = (action.payload ?? {}) as { intervalSec?: unknown; triggerNow?: unknown };
        const intervalSec =
          typeof p.intervalSec === 'number' &&
          Number.isInteger(p.intervalSec) &&
          p.intervalSec >= 30 &&
          p.intervalSec <= 1800
            ? p.intervalSec
            : ev.intervalSec;
        if (ev.activeEvent) {
          // 已有进行中的事件，不叠加新卡，仅更新间隔
          return {
            state: { ...state, dinnerEvent: { ...ev, intervalSec } },
            toast: { level: 'info', message: '当前已有进行中的事件，完成后将按新间隔触发' }
          };
        }
        if (p.triggerNow === true) {
          const picked = pickDinnerEventTemplate(ev.usedTemplateIds);
          const nextSeq = ev.eventSeq + 1;
          const eventId = `evt-${context.now}-${nextSeq}`;
          const activeEvent: ActiveDinnerEvent = {
            eventId,
            templateId: picked.template.id,
            title: picked.template.title,
            description: picked.template.description,
            durationSec: picked.template.durationSec,
            startedAt: context.now,
            endsAt: context.now + picked.template.durationSec * 1000,
            remainingActiveMs: null
          };
          return {
            state: {
              ...state,
              dinnerEvent: {
                ...ev,
                status: 'active',
                intervalSec,
                nextTriggerAt: null,
                remainingWaitMs: null,
                activeEvent,
                usedTemplateIds: picked.usedTemplateIds,
                eventSeq: nextSeq
              }
            },
            toast: { level: 'success', message: `饭局事件已触发：${activeEvent.title}` }
          };
        }
        return {
          state: {
            ...state,
            dinnerEvent: {
              ...ev,
              status: 'waiting',
              intervalSec,
              nextTriggerAt: context.now + intervalSec * 1000,
              remainingWaitMs: null
            }
          },
          toast: {
            level: 'success',
            message: `已开启饭局定时事件（每 ${Math.round(intervalSec / 60)} 分钟一次）`
          }
        };
      }

      case 'event-pause': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'error', message: '仅房主可暂停饭局定时事件' } };
        }
        const ev = state.dinnerEvent ?? createInitialDinnerEventState();
        if (ev.status !== 'waiting' && ev.status !== 'active') return { state };
        if (ev.status === 'active' && ev.activeEvent) {
          const remainingActiveMs =
            ev.activeEvent.endsAt !== null
              ? Math.max(1000, ev.activeEvent.endsAt - context.now)
              : ev.activeEvent.durationSec * 1000;
          return {
            state: {
              ...state,
              dinnerEvent: {
                ...ev,
                status: 'paused',
                activeEvent: {
                  ...ev.activeEvent,
                  endsAt: null,
                  remainingActiveMs
                }
              }
            },
            toast: { level: 'info', message: '已暂停当前饭局事件倒计时' }
          };
        }
        const remainingWaitMs =
          ev.nextTriggerAt !== null
            ? Math.max(1000, ev.nextTriggerAt - context.now)
            : ev.intervalSec * 1000;
        return {
          state: {
            ...state,
            dinnerEvent: {
              ...ev,
              status: 'paused',
              nextTriggerAt: null,
              remainingWaitMs
            }
          },
          toast: { level: 'info', message: '已暂停饭局定时事件' }
        };
      }

      case 'event-resume': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'error', message: '仅房主可恢复饭局定时事件' } };
        }
        const ev = state.dinnerEvent ?? createInitialDinnerEventState();
        if (ev.status !== 'paused') return { state };
        if (ev.activeEvent) {
          const rem = Math.max(
            1000,
            ev.activeEvent.remainingActiveMs ?? ev.activeEvent.durationSec * 1000
          );
          return {
            state: {
              ...state,
              dinnerEvent: {
                ...ev,
                status: 'active',
                activeEvent: {
                  ...ev.activeEvent,
                  endsAt: context.now + rem,
                  remainingActiveMs: null
                }
              }
            },
            toast: { level: 'success', message: '已恢复当前饭局事件倒计时' }
          };
        }
        const remWait = Math.max(1000, ev.remainingWaitMs ?? ev.intervalSec * 1000);
        return {
          state: {
            ...state,
            dinnerEvent: {
              ...ev,
              status: 'waiting',
              nextTriggerAt: context.now + remWait,
              remainingWaitMs: null
            }
          },
          toast: { level: 'success', message: '已恢复饭局定时事件' }
        };
      }

      case 'event-stop': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'error', message: '仅房主可关闭饭局定时事件' } };
        }
        const ev = state.dinnerEvent ?? createInitialDinnerEventState();
        return {
          state: {
            ...state,
            dinnerEvent: {
              ...ev,
              status: 'off',
              nextTriggerAt: null,
              remainingWaitMs: null,
              activeEvent: null
            }
          },
          toast: { level: 'info', message: '已关闭饭局定时事件' }
        };
      }

      case 'event-complete':
      case 'event-skip': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'error', message: '仅房主可结束当前饭局事件' } };
        }
        const ev = state.dinnerEvent ?? createInitialDinnerEventState();
        const active = ev.activeEvent;
        if (!active) return { state };
        const p = (action.payload ?? {}) as { eventId?: unknown };
        if (typeof p.eventId === 'string' && p.eventId && p.eventId !== active.eventId) {
          return { state };
        }
        const outcome: 'completed' | 'skipped' =
          action.type === 'event-complete' ? 'completed' : 'skipped';
        const nextStatus = ev.status === 'paused' ? 'paused' : 'waiting';
        return {
          state: {
            ...state,
            dinnerEvent: {
              ...ev,
              status: nextStatus,
              activeEvent: null,
              nextTriggerAt: nextStatus === 'waiting' ? context.now + ev.intervalSec * 1000 : null,
              remainingWaitMs: nextStatus === 'paused' ? ev.intervalSec * 1000 : null,
              history: [
                ...ev.history,
                {
                  eventId: active.eventId,
                  title: active.title,
                  outcome,
                  endedAt: context.now
                }
              ].slice(-15)
            }
          },
          toast: {
            level: 'info',
            message:
              outcome === 'completed'
                ? `已完成事件「${active.title}」`
                : `已跳过事件「${active.title}」`
          }
        };
      }

      case 'group-set-mode': {
        const g = state.grouping ?? createInitialGroupingState();
        const mode = (action.payload as { mode?: unknown } | undefined)?.mode;
        if (mode !== 'two-teams' && mode !== 'three-teams' && mode !== 'pairs') {
          return { state };
        }
        return {
          state: {
            ...state,
            grouping: {
              ...g,
              mode,
              preview: null,
              conflictMessage: null,
              conflictingConstraintIds: [],
              seatChangedSincePreview: false
            }
          }
        };
      }

      case 'group-add-constraint': {
        const g = state.grouping ?? createInitialGroupingState();
        if (g.constraints.length >= 20) {
          return { state, toast: { level: 'warn', message: '最多添加 20 条分组约束' } };
        }
        const p = (action.payload ?? {}) as {
          type?: unknown;
          playerA?: unknown;
          playerB?: unknown;
        };
        const type = p.type === 'same' || p.type === 'apart' ? p.type : null;
        const playerA = typeof p.playerA === 'string' ? p.playerA : '';
        const playerB = typeof p.playerB === 'string' ? p.playerB : '';
        if (!type || !playerA || !playerB || playerA === playerB) {
          return { state, toast: { level: 'warn', message: '请选择两位不同的玩家' } };
        }
        const validIds = new Set(context.players.map((pl) => pl.id));
        if (!validIds.has(playerA) || !validIds.has(playerB)) {
          return { state, toast: { level: 'warn', message: '所选玩家不在当前房间中' } };
        }
        const pairKey = [playerA, playerB].sort().join('|');
        const duplicate = g.constraints.some(
          (c) => c.type === type && [c.playerA, c.playerB].sort().join('|') === pairKey
        );
        if (duplicate) {
          return { state, toast: { level: 'info', message: '该条分组约束已存在' } };
        }
        const nextConstraint: GroupConstraint = {
          id: `gc-${context.now}-${g.constraints.length + 1}`,
          type,
          playerA,
          playerB
        };
        return {
          state: {
            ...state,
            grouping: {
              ...g,
              constraints: [...g.constraints, nextConstraint],
              conflictMessage: null,
              conflictingConstraintIds: []
            }
          }
        };
      }

      case 'group-remove-constraint': {
        const g = state.grouping ?? createInitialGroupingState();
        const id = (action.payload as { id?: unknown } | undefined)?.id;
        if (typeof id !== 'string') return { state };
        return {
          state: {
            ...state,
            grouping: {
              ...g,
              constraints: g.constraints.filter((c) => c.id !== id),
              conflictMessage: null,
              conflictingConstraintIds: []
            }
          }
        };
      }

      case 'group-clear-constraints': {
        const g = state.grouping ?? createInitialGroupingState();
        return {
          state: {
            ...state,
            grouping: {
              ...g,
              constraints: [],
              conflictMessage: null,
              conflictingConstraintIds: []
            }
          }
        };
      }

      case 'group-preview': {
        const g = state.grouping ?? createInitialGroupingState();
        const solved = generateTeamGrouping({
          players: context.players.map((pl) => ({ id: pl.id, name: pl.name })),
          mode: g.mode,
          constraints: g.constraints,
          lastByePlayerId: g.lastByePlayerId,
          now: context.now
        });
        if (!solved.ok) {
          return {
            state: {
              ...state,
              grouping: {
                ...g,
                preview: null,
                conflictMessage: solved.error,
                conflictingConstraintIds: solved.conflictingConstraintIds,
                seatChangedSincePreview: false
              }
            },
            toast: { level: 'warn', message: solved.error }
          };
        }
        return {
          state: {
            ...state,
            grouping: {
              ...g,
              preview: solved.assignment,
              conflictMessage: null,
              conflictingConstraintIds: [],
              seatChangedSincePreview: false
            }
          },
          toast: { level: 'info', message: '已生成分组预览，确认后生效' }
        };
      }

      case 'group-discard-preview': {
        const g = state.grouping ?? createInitialGroupingState();
        if (!g.preview) return { state };
        return {
          state: {
            ...state,
            grouping: {
              ...g,
              preview: null,
              seatChangedSincePreview: false
            }
          }
        };
      }

      case 'group-confirm': {
        const g = state.grouping ?? createInitialGroupingState();
        if (!g.preview) {
          return { state, toast: { level: 'warn', message: '请先生成分组预览' } };
        }
        if (g.seatChangedSincePreview) {
          return {
            state,
            toast: { level: 'warn', message: '房内人数已变化，请先重新生成预览再确认' }
          };
        }
        const syncScoreboard =
          (action.payload as { syncScoreboard?: unknown } | undefined)?.syncScoreboard === true;
        const confirmed = g.preview;
        const nextBye =
          confirmed.mode === 'pairs'
            ? (confirmed.byePlayerId ?? g.lastByePlayerId)
            : g.lastByePlayerId;
        const playerMap = new Map(context.players.map((pl) => [pl.id, pl]));

        let nextScoreEntries = state.scoreEntries;
        let nextScoreTransactions = state.scoreTransactions;
        let nextRemovedPlayerScores = state.removedPlayerScores;
        if (syncScoreboard) {
          nextScoreEntries = confirmed.teams.map((team) => {
            const memberNames = team.playerIds
              .map((id) => playerMap.get(id)?.name ?? '成员')
              .join('、');
            const label =
              memberNames.length > 0 ? `${team.name}（${memberNames}）`.slice(0, 16) : team.name;
            return {
              entryId: `group-${team.id}-${context.now}`,
              name: label,
              avatar: team.avatar,
              score: state.initialScore
            };
          });
          nextScoreTransactions = [];
          nextRemovedPlayerScores = {};
        }

        return {
          state: {
            ...state,
            scoreEntries: nextScoreEntries,
            scoreTransactions: nextScoreTransactions,
            removedPlayerScores: nextRemovedPlayerScores,
            grouping: {
              ...g,
              preview: null,
              confirmed,
              // 关系仅在本次分组生效，确认后自动清空约束
              constraints: [],
              lastByePlayerId: nextBye,
              conflictMessage: null,
              conflictingConstraintIds: [],
              seatChangedSincePreview: false
            }
          },
          toast: {
            level: 'success',
            message: syncScoreboard ? '已确认分组并同步到队伍积分板' : '已确认本次分组'
          }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const vote = state.vote
      ? (() => {
          const v = state.vote;
          const eligibleIds = v.eligibleSeats.map((s) => s.id);
          const canVote = v.status === 'voting' && eligibleIds.includes(playerId);
          const myVote = v.votes[playerId] ?? null;
          const votedCount = eligibleIds.filter((id) => Boolean(v.votes[id])).length;
          return {
            voteId: v.voteId,
            roundSeq: v.roundSeq,
            question: v.question,
            status: v.status,
            allowSelfVote: v.allowSelfVote,
            eligibleSeats: v.eligibleSeats,
            eligibleCount: eligibleIds.length,
            votedCount,
            myVote,
            canVote,
            startedAt: v.startedAt,
            endsAt: v.endsAt,
            result: v.result
          } satisfies ToolboxVoteClientState;
        })()
      : null;

    return {
      kind: 'party-toolbox',
      // 同名选项可重复添加，两个玩家提交相同列表时也要能区分谁的编辑生效
      ...(state.lastCustomEditorId && {
        customItemsEditedByMe: state.lastCustomEditorId === playerId
      }),
      defaultTab: state.defaultTab,
      initialScore: state.initialScore,
      allowAllEditScore: state.allowAllEditScore,
      wheelRule: state.wheelRule,
      wheelRevision: state.wheelRevision,
      drawnPlayerIds: state.drawnPlayerIds,
      drawnCustomIndices: state.drawnCustomIndices,
      wheelMode: state.wheelMode,
      customWheelItems: state.customWheelItems,
      wheelSpinSeq: state.wheelSpinSeq,
      wheelPlayerIds: state.wheelPlayerIds,
      wheelLastResult: state.wheelLastResult,
      wheelHistory: state.wheelHistory,
      scoreEntries: state.scoreEntries,
      scoreTransactions: state.scoreTransactions,
      canEdit: state.allowAllEditScore,
      vote,
      voteHistory: state.voteHistory ?? [],
      customPenalties: state.customPenalties ?? [],
      penaltyNonAlcohol: state.penaltyNonAlcohol ?? false,
      penaltyCategory: state.penaltyCategory ?? 'all',
      penaltyMaxIntensity: state.penaltyMaxIntensity ?? 4,
      activePenalty: state.activePenalty ?? null,
      penaltyHistory: state.penaltyHistory ?? [],
      usedPenaltyCount: (state.usedPenaltyIds ?? []).length,
      dualWheel: state.dualWheel ?? null,
      dinnerEvent: state.dinnerEvent ?? createInitialDinnerEventState(),
      grouping: state.grouping ?? createInitialGroupingState()
    };
  },

  extractRecordSummary(state, players) {
    const voteHistory = state.voteHistory ?? [];
    if (
      state.wheelHistory.length === 0 &&
      state.scoreTransactions.length === 0 &&
      voteHistory.length === 0
    ) {
      return null;
    }

    const sortedScores = [...state.scoreEntries].sort((a, b) => b.score - a.score);
    const topEntry = sortedScores[0];
    const winnerSummary =
      state.scoreTransactions.length > 0 && topEntry
        ? `记分领跑：${topEntry.name}（${topEntry.score} 分）`
        : voteHistory.length > 0
          ? `完成匿名投票 ${voteHistory.length} 轮`
          : `转盘抽选 ${state.wheelSpinSeq} 次`;

    const playerRows = players.map((p) => {
      const entry = state.scoreEntries.find((e) => e.playerId === p.id);
      return {
        playerSeatId: p.id,
        roleLabel: entry ? '记分参与者' : '工具箱玩家',
        score: entry ? entry.score : null,
        isWinner: null,
        detail: entry ? { score: entry.score } : null
      };
    });

    const topicParts: string[] = [];
    if (state.wheelSpinSeq > 0) topicParts.push(`转盘 ${state.wheelSpinSeq} 次`);
    if (voteHistory.length > 0) topicParts.push(`投票 ${voteHistory.length} 轮`);
    if (state.scoreTransactions.length > 0) {
      topicParts.push(`记账 ${state.scoreTransactions.length} 笔`);
    }

    return {
      winnerSummary,
      topicSummary: topicParts.join(' · ') || '聚会工具箱',
      result: {
        wheelCount: state.wheelSpinSeq,
        voteCount: voteHistory.length,
        transactionCount: state.scoreTransactions.length,
        wheelHistory: state.wheelHistory.slice(0, 20),
        // 匿名投票历史仅保留聚合统计，绝不写入个人票向
        voteHistory: voteHistory.slice(0, 15).map((item) => ({
          question: item.question,
          winners: item.winners,
          totalVotes: item.totalVotes,
          abstainCount: item.abstainCount,
          eligibleCount: item.eligibleCount,
          isAllAbstain: item.isAllAbstain
        })),
        scoreEntries: sortedScores.map((e) => ({
          name: e.name,
          score: e.score,
          playerId: e.playerId ?? null
        }))
      },
      players: playerRows
    };
  }
};
