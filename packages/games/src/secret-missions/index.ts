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
  popCustomQueueExcludingAuthor,
  type CustomQueueEntry
} from '../shared/customQueue.js';
import {
  SECRET_MISSIONS,
  SECRET_MISSION_CATEGORY_LABELS,
  pickSecretMission,
  type SecretMissionCategory,
  type SecretMissionItem
} from './missions.js';

export * from './missions.js';

export interface SecretMissionsInitSeed {
  items?: SecretMissionItem[];
  origin?: 'builtin' | 'ai' | 'ai-fallback';
}

export const secretMissionsConfigSchema = z.object({
  durationMinutes: z.enum(['0', '15', '30', '60', '90']).default('30'),
  maxSwapsPerPlayer: z.number().int().min(0).max(5).default(2),
  category: z.enum(['mixed', 'dinner', 'friends', 'couple', 'late-night']).default('mixed')
});

export type SecretMissionsConfig = z.infer<typeof secretMissionsConfigSchema>;
export type SecretMissionsStage = 'playing' | 'finished';

export interface PlayerMissionSlot {
  mission: SecretMissionItem;
  version: number;
  swapsLeft: number;
}

export interface SecretMissionClaim {
  claimId: string;
  kind: 'complete' | 'accuse';
  initiatorId: string;
  targetPlayerId: string;
  missionVersion: number;
  revealedMission: SecretMissionItem;
  guessText: string;
  stakeholderIds: string[];
  eligibleJudgeIds: string[];
  majorityNeeded: number;
  votes: Record<string, 'approve' | 'reject'>;
  createdAt: number;
}

export interface SecretMissionHistoryEntry {
  claimId: string;
  kind: 'complete' | 'accuse';
  initiatorId: string;
  targetPlayerId: string;
  missionTitle: string;
  missionCondition: string;
  missionOrigin?: 'builtin' | 'ai' | 'custom';
  guessText: string;
  outcome: 'approved' | 'rejected' | 'cancelled';
  scorerId: string | null;
  resolvedAt: number;
}

export interface SecretMissionsServerState {
  kind: 'secret-missions';
  config: SecretMissionsConfig;
  seatOrder: string[];
  stage: SecretMissionsStage;
  missions: Record<string, PlayerMissionSlot>;
  missionPool?: SecretMissionItem[];
  usedMissionIds: string[];
  customQueue?: CustomQueueEntry<SecretMissionItem>[];
  customSubmitCounts?: Record<string, number>;
  customSeq?: number;
  resolvedTaskKeys: string[];
  activeClaim: SecretMissionClaim | null;
  claimSeq: number;
  scores: Record<string, number>;
  completedCount: Record<string, number>;
  spottedCount: Record<string, number>;
  endsAt: number | null;
  history: SecretMissionHistoryEntry[];
  updatedAt: number;
}

export interface SecretMissionsClientState {
  kind: 'secret-missions';
  config: SecretMissionsConfig;
  seatOrder: string[];
  stage: SecretMissionsStage;
  myMission: PlayerMissionSlot | null;
  customQueueCount?: number;
  myCustomRemaining?: number;
  activeClaim: {
    claimId: string;
    kind: 'complete' | 'accuse';
    initiatorId: string;
    targetPlayerId: string;
    missionVersion: number;
    revealedMission: SecretMissionItem;
    guessText: string;
    stakeholderIds: string[];
    eligibleJudgeIds: string[];
    majorityNeeded: number;
    approveCount: number;
    rejectCount: number;
    myVote: 'approve' | 'reject' | null;
  } | null;
  scores: Record<string, number>;
  completedCount: Record<string, number>;
  spottedCount: Record<string, number>;
  endsAt: number | null;
  history: SecretMissionHistoryEntry[];
  updatedAt: number;
}

export type SecretMissionsAction =
  | { type: 'swap-mission' }
  | { type: 'submit-custom-mission'; payload?: { title?: string; condition?: string } }
  | { type: 'claim-complete'; payload?: { missionVersion?: number } }
  | { type: 'accuse-player'; payload?: { targetPlayerId?: string; guessText?: string } }
  | { type: 'vote-claim'; payload?: { claimId?: string; decision?: 'approve' | 'reject' } }
  | { type: 'cancel-claim'; payload?: { claimId?: string } }
  | { type: 'finish-game' }
  | { type: 'timeout-game'; payload?: { endsAt?: number } };

const META: GameMeta = {
  id: 'secret-missions',
  name: '秘密任务',
  category: 'party',
  tagline: '边吃边聊暗中完成社交任务，小心被人当场识破',
  description:
    '每人持有一张仅自己可见的私密社交任务，整场饭局少看手机自然触发；完成可申报，识破他人也能反拿分',
  minPlayers: 4,
  maxPlayers: 16,
  estimatedMinutes: '30-60 分钟',
  tags: ['饭局伴玩', '秘密任务', '现场识破'],
  aiPowered: true,
  status: 'ready'
};

const CONFIG_FIELDS: GameConfigField[] = [
  {
    key: 'durationMinutes',
    label: '定时结算',
    description: '整场饭局定时自动结算，选「不限时」则由房主随时手动结束',
    type: 'select',
    options: [
      { label: '不限时（手动结束）', value: '0' },
      { label: '15 分钟', value: '15' },
      { label: '30 分钟', value: '30' },
      { label: '60 分钟', value: '60' },
      { label: '90 分钟', value: '90' }
    ]
  },
  {
    key: 'category',
    label: '任务风格',
    description: '按饭局人数自动筛选可行任务，默认全场景混搭',
    type: 'select',
    options: [
      { label: SECRET_MISSION_CATEGORY_LABELS.mixed, value: 'mixed' },
      { label: SECRET_MISSION_CATEGORY_LABELS.dinner, value: 'dinner' },
      { label: SECRET_MISSION_CATEGORY_LABELS.friends, value: 'friends' },
      { label: SECRET_MISSION_CATEGORY_LABELS.couple, value: 'couple' },
      { label: SECRET_MISSION_CATEGORY_LABELS['late-night'], value: 'late-night' }
    ]
  },
  {
    key: 'maxSwapsPerPlayer',
    label: '每人换卡次数',
    description: '抽到不顺手的任务可免费更换的次数（0 表示不可换卡）',
    type: 'number',
    min: 0,
    max: 5,
    step: 1
  }
];

function taskKey(playerId: string, version: number): string {
  return `${playerId}:${version}`;
}

function replaceTargetMission(
  state: SecretMissionsServerState,
  targetPlayerId: string
): {
  missions: Record<string, PlayerMissionSlot>;
  usedMissionIds: string[];
  customQueue: CustomQueueEntry<SecretMissionItem>[];
} {
  const popped = popCustomQueueExcludingAuthor(state.customQueue ?? [], targetPlayerId);
  let nextMission: SecretMissionItem;
  if (popped.item) {
    nextMission = popped.item;
  } else {
    const currentActiveIds = Object.values(state.missions).map((slot) => slot.mission.id);
    const excludeIds = Array.from(new Set([...state.usedMissionIds, ...currentActiveIds]));
    nextMission = pickSecretMission({
      category: state.config.category,
      playerCount: state.seatOrder.length,
      excludeIds,
      pool: state.missionPool
    });
  }
  const oldSlot = state.missions[targetPlayerId];
  const nextSlot: PlayerMissionSlot = {
    mission: nextMission,
    version: (oldSlot?.version ?? 0) + 1,
    swapsLeft: oldSlot?.swapsLeft ?? state.config.maxSwapsPerPlayer
  };
  const nextUsed = [...state.usedMissionIds, nextMission.id].slice(-60);
  return {
    missions: { ...state.missions, [targetPlayerId]: nextSlot },
    usedMissionIds: nextUsed,
    customQueue: popped.rest
  };
}

export const secretMissionsModule: GameModule<
  SecretMissionsConfig,
  SecretMissionsServerState,
  SecretMissionsClientState,
  SecretMissionsAction
> = {
  meta: META,
  configSchema: secretMissionsConfigSchema,
  defaultConfig: secretMissionsConfigSchema.parse({}),
  configFields: CONFIG_FIELDS,

  createInitialState({ players, config, now, seed }) {
    const parsed = secretMissionsConfigSchema.parse(config);
    const seatOrder = players.map((p) => p.id);
    const seedObj = (seed && typeof seed === 'object' ? seed : {}) as SecretMissionsInitSeed;
    const validAiItems: SecretMissionItem[] = Array.isArray(seedObj.items)
      ? seedObj.items
          .filter(
            (item): item is SecretMissionItem =>
              Boolean(item) &&
              typeof item.title === 'string' &&
              item.title.trim().length >= 2 &&
              item.title.trim().length <= 20 &&
              typeof item.condition === 'string' &&
              item.condition.trim().length >= 6 &&
              item.condition.trim().length <= 80 &&
              isValidCustomTheme(item.category)
          )
          .map((item, idx) => ({
            id: item.id || `sm-ai-${now}-${idx}`,
            category: item.category,
            title: item.title.trim(),
            condition: item.condition.trim(),
            minPlayers: Math.max(4, Math.min(8, Number(item.minPlayers) || 4)),
            origin: 'ai' as const
          }))
      : [];
    const missionPool = interleaveSeedPool(validAiItems, SECRET_MISSIONS);
    const missions: Record<string, PlayerMissionSlot> = {};
    const usedMissionIds: string[] = [];
    const scores: Record<string, number> = {};
    const completedCount: Record<string, number> = {};
    const spottedCount: Record<string, number> = {};

    for (const pid of seatOrder) {
      const mission = pickSecretMission({
        category: parsed.category,
        playerCount: seatOrder.length,
        excludeIds: usedMissionIds,
        pool: missionPool
      });
      usedMissionIds.push(mission.id);
      missions[pid] = {
        mission,
        version: 1,
        swapsLeft: parsed.maxSwapsPerPlayer
      };
      scores[pid] = 0;
      completedCount[pid] = 0;
      spottedCount[pid] = 0;
    }

    const durMin = Number(parsed.durationMinutes);
    const endsAt = durMin > 0 ? now + durMin * 60_000 : null;

    return {
      kind: 'secret-missions',
      config: parsed,
      seatOrder,
      stage: 'playing',
      missions,
      missionPool,
      usedMissionIds,
      customQueue: [],
      customSubmitCounts: {},
      customSeq: 0,
      resolvedTaskKeys: [],
      activeClaim: null,
      claimSeq: 0,
      scores,
      completedCount,
      spottedCount,
      endsAt,
      history: [],
      updatedAt: now
    };
  },

  reduce(
    state: SecretMissionsServerState,
    action: SecretMissionsAction,
    context: GameActionContext
  ): GameReduceResult<SecretMissionsServerState> {
    if (state.stage === 'finished') {
      return { state };
    }

    const isSeated = state.seatOrder.includes(context.playerId);

    switch (action.type) {
      case 'swap-mission': {
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可换卡' } };
        }
        if (state.activeClaim?.targetPlayerId === context.playerId) {
          return { state, toast: { level: 'warn', message: '你的任务正在裁定中，暂时不可换卡' } };
        }
        const slot = state.missions[context.playerId];
        if (!slot || slot.swapsLeft <= 0) {
          return { state, toast: { level: 'warn', message: '你的换卡次数已用完' } };
        }
        const replaced = replaceTargetMission(state, context.playerId);
        replaced.missions[context.playerId] = {
          ...replaced.missions[context.playerId]!,
          swapsLeft: slot.swapsLeft - 1
        };
        return {
          state: {
            ...state,
            missions: replaced.missions,
            usedMissionIds: replaced.usedMissionIds,
            customQueue: replaced.customQueue,
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已为你悄悄更换了一张新秘密任务' }
        };
      }

      case 'submit-custom-mission': {
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可投递秘密任务' } };
        }
        const title = typeof action.payload?.title === 'string' ? action.payload.title.trim() : '';
        const condition =
          typeof action.payload?.condition === 'string' ? action.payload.condition.trim() : '';
        if (title.length < 2 || title.length > 20) {
          return { state, toast: { level: 'warn', message: '任务代号需在 2 到 20 个字之间' } };
        }
        if (condition.length < 6 || condition.length > 80) {
          return { state, toast: { level: 'warn', message: '任务条件需在 6 到 80 个字之间' } };
        }
        const queue = state.customQueue ?? [];
        const submitCounts = state.customSubmitCounts ?? {};
        const check = canSubmitCustomEntry(queue, submitCounts, context.playerId);
        if (!check.ok) {
          return { state, toast: { level: 'warn', message: check.message } };
        }
        const nextSeq = (state.customSeq ?? 0) + 1;
        const categoryFallback: Exclude<SecretMissionCategory, 'mixed'> =
          state.config.category === 'mixed' ? 'friends' : state.config.category;
        const item: SecretMissionItem = {
          id: `sm-custom-${nextSeq}`,
          category: categoryFallback,
          title,
          condition,
          minPlayers: 4,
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
          toast: { level: 'success', message: '已匿名塞入秘密任务池，他人换卡或裁定后优先派发' }
        };
      }

      case 'claim-complete': {
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可申请完成' } };
        }
        if (state.activeClaim) {
          return {
            state,
            toast: { level: 'warn', message: '当前有正在裁定的任务，请先完成现场确认' }
          };
        }
        const slot = state.missions[context.playerId];
        if (!slot) return { state };
        if (
          action.payload?.missionVersion !== undefined &&
          action.payload.missionVersion !== slot.version
        ) {
          return { state, toast: { level: 'warn', message: '任务卡已刷新，请查看最新任务' } };
        }
        const key = taskKey(context.playerId, slot.version);
        if (state.resolvedTaskKeys.includes(key)) {
          return { state, toast: { level: 'warn', message: '该任务已结算过' } };
        }

        const stakeholderIds = [context.playerId];
        const eligibleJudgeIds = state.seatOrder.filter((id) => !stakeholderIds.includes(id));
        if (eligibleJudgeIds.length < 2) {
          return { state, toast: { level: 'warn', message: '有效裁定人数不足，无法发起确认' } };
        }

        const claimSeq = state.claimSeq + 1;
        const claim: SecretMissionClaim = {
          claimId: `claim-${claimSeq}`,
          kind: 'complete',
          initiatorId: context.playerId,
          targetPlayerId: context.playerId,
          missionVersion: slot.version,
          revealedMission: slot.mission,
          guessText: '',
          stakeholderIds,
          eligibleJudgeIds,
          majorityNeeded: Math.floor(eligibleJudgeIds.length / 2) + 1,
          votes: {},
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            claimSeq,
            activeClaim: claim,
            updatedAt: context.now
          },
          toast: { level: 'info', message: '有玩家申请任务完成！卡片已揭晓，请其余玩家过半确认' }
        };
      }

      case 'accuse-player': {
        if (!isSeated) {
          return { state, toast: { level: 'warn', message: '仅本局参与玩家可发起指认' } };
        }
        if (state.activeClaim) {
          return {
            state,
            toast: { level: 'warn', message: '当前有正在裁定的任务，请先完成现场确认' }
          };
        }
        const targetId = action.payload?.targetPlayerId ?? '';
        const guessText = (action.payload?.guessText ?? '').trim();
        if (!targetId || !state.seatOrder.includes(targetId) || targetId === context.playerId) {
          return { state, toast: { level: 'warn', message: '请选择其他在座玩家作为指认目标' } };
        }
        if (guessText.length < 2 || guessText.length > 80) {
          return {
            state,
            toast: { level: 'warn', message: '请先写下 2～80 字的任务猜测再揭晓卡片' }
          };
        }
        const slot = state.missions[targetId];
        if (!slot) return { state };
        const key = taskKey(targetId, slot.version);
        if (state.resolvedTaskKeys.includes(key)) {
          return { state, toast: { level: 'warn', message: '该任务已结算过' } };
        }

        const stakeholderIds = [context.playerId, targetId];
        const eligibleJudgeIds = state.seatOrder.filter((id) => !stakeholderIds.includes(id));
        if (eligibleJudgeIds.length < 2) {
          return {
            state,
            toast: { level: 'warn', message: '无利害关系裁定人数不足（至少需 2 人）' }
          };
        }

        const claimSeq = state.claimSeq + 1;
        const claim: SecretMissionClaim = {
          claimId: `claim-${claimSeq}`,
          kind: 'accuse',
          initiatorId: context.playerId,
          targetPlayerId: targetId,
          missionVersion: slot.version,
          revealedMission: slot.mission,
          guessText,
          stakeholderIds,
          eligibleJudgeIds,
          majorityNeeded: Math.floor(eligibleJudgeIds.length / 2) + 1,
          votes: {},
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            claimSeq,
            activeClaim: claim,
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message: '有人发起识破指认！目标任务已揭晓，请无利害关系玩家裁定'
          }
        };
      }

      case 'vote-claim': {
        const claim = state.activeClaim;
        if (!claim) {
          return { state, toast: { level: 'warn', message: '当前没有待裁定的申请或指认' } };
        }
        if (action.payload?.claimId && action.payload.claimId !== claim.claimId) {
          return { state };
        }
        if (!claim.eligibleJudgeIds.includes(context.playerId)) {
          return { state, toast: { level: 'warn', message: '当事人或非本局玩家不可参与此次裁定' } };
        }
        const decision = action.payload?.decision;
        if (decision !== 'approve' && decision !== 'reject') {
          return { state };
        }

        const nextVotes = { ...claim.votes, [context.playerId]: decision };
        const values = Object.values(nextVotes);
        const approveCount = values.filter((v) => v === 'approve').length;
        const rejectCount = values.filter((v) => v === 'reject').length;
        const maxPossibleApprove = claim.eligibleJudgeIds.length - rejectCount;

        if (approveCount >= claim.majorityNeeded) {
          const key = taskKey(claim.targetPlayerId, claim.missionVersion);
          const nextScores = {
            ...state.scores,
            [claim.initiatorId]: (state.scores[claim.initiatorId] ?? 0) + 1
          };
          const nextCompleted = { ...state.completedCount };
          const nextSpotted = { ...state.spottedCount };
          if (claim.kind === 'complete') {
            nextCompleted[claim.initiatorId] = (nextCompleted[claim.initiatorId] ?? 0) + 1;
          } else {
            nextSpotted[claim.initiatorId] = (nextSpotted[claim.initiatorId] ?? 0) + 1;
          }
          const replaced = replaceTargetMission(state, claim.targetPlayerId);
          const entry: SecretMissionHistoryEntry = {
            claimId: claim.claimId,
            kind: claim.kind,
            initiatorId: claim.initiatorId,
            targetPlayerId: claim.targetPlayerId,
            missionTitle: claim.revealedMission.title,
            missionCondition: claim.revealedMission.condition,
            ...(claim.revealedMission.origin
              ? { missionOrigin: claim.revealedMission.origin }
              : {}),
            guessText: claim.guessText,
            outcome: 'approved',
            scorerId: claim.initiatorId,
            resolvedAt: context.now
          };
          return {
            state: {
              ...state,
              missions: replaced.missions,
              usedMissionIds: replaced.usedMissionIds,
              customQueue: replaced.customQueue,
              resolvedTaskKeys: [...state.resolvedTaskKeys, key],
              activeClaim: null,
              scores: nextScores,
              completedCount: nextCompleted,
              spottedCount: nextSpotted,
              history: [...state.history, entry],
              updatedAt: context.now
            },
            toast: {
              level: 'success',
              message:
                claim.kind === 'complete'
                  ? '过半确认完成！完成者 +1 分并已派发新任务'
                  : '过半确认识破成功！指认者 +1 分，目标已换发新任务'
            }
          };
        }

        if (maxPossibleApprove < claim.majorityNeeded) {
          // 无法达到过半确认，驳回并因为卡面已公开而给目标换发新任务
          const key = taskKey(claim.targetPlayerId, claim.missionVersion);
          const replaced = replaceTargetMission(state, claim.targetPlayerId);
          const entry: SecretMissionHistoryEntry = {
            claimId: claim.claimId,
            kind: claim.kind,
            initiatorId: claim.initiatorId,
            targetPlayerId: claim.targetPlayerId,
            missionTitle: claim.revealedMission.title,
            missionCondition: claim.revealedMission.condition,
            ...(claim.revealedMission.origin
              ? { missionOrigin: claim.revealedMission.origin }
              : {}),
            guessText: claim.guessText,
            outcome: 'rejected',
            scorerId: null,
            resolvedAt: context.now
          };
          return {
            state: {
              ...state,
              missions: replaced.missions,
              usedMissionIds: replaced.usedMissionIds,
              customQueue: replaced.customQueue,
              resolvedTaskKeys: [...state.resolvedTaskKeys, key],
              activeClaim: null,
              history: [...state.history, entry],
              updatedAt: context.now
            },
            toast: { level: 'info', message: '未获过半确认，本轮不计分并已为目标换发新任务' }
          };
        }

        return {
          state: {
            ...state,
            activeClaim: { ...claim, votes: nextVotes },
            updatedAt: context.now
          }
        };
      }

      case 'cancel-claim': {
        const claim = state.activeClaim;
        if (!claim) return { state };
        if (action.payload?.claimId && action.payload.claimId !== claim.claimId) {
          return { state };
        }
        const isInitiator = claim.initiatorId === context.playerId;
        const isNeutralAdmin = context.isAdmin && !claim.stakeholderIds.includes(context.playerId);
        if (!isInitiator && !isNeutralAdmin) {
          return {
            state,
            toast: { level: 'warn', message: '仅发起人或无利害关系的房主可撤销本次争议' }
          };
        }
        const key = taskKey(claim.targetPlayerId, claim.missionVersion);
        const replaced = replaceTargetMission(state, claim.targetPlayerId);
        const entry: SecretMissionHistoryEntry = {
          claimId: claim.claimId,
          kind: claim.kind,
          initiatorId: claim.initiatorId,
          targetPlayerId: claim.targetPlayerId,
          missionTitle: claim.revealedMission.title,
          missionCondition: claim.revealedMission.condition,
          ...(claim.revealedMission.origin ? { missionOrigin: claim.revealedMission.origin } : {}),
          guessText: claim.guessText,
          outcome: 'cancelled',
          scorerId: null,
          resolvedAt: context.now
        };
        return {
          state: {
            ...state,
            missions: replaced.missions,
            usedMissionIds: replaced.usedMissionIds,
            resolvedTaskKeys: [...state.resolvedTaskKeys, key],
            activeClaim: null,
            history: [...state.history, entry],
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已撤销争议（不计分），已为目标换发新任务' }
        };
      }

      case 'finish-game': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可结束秘密任务' } };
        }
        return {
          state: {
            ...state,
            stage: 'finished',
            activeClaim: null,
            endsAt: null,
            updatedAt: context.now
          },
          ended: true,
          toast: { level: 'success', message: '秘密任务已结束，成绩单已生成' }
        };
      }

      case 'timeout-game': {
        if (state.endsAt === null || action.payload?.endsAt !== state.endsAt) {
          return { state };
        }
        return {
          state: {
            ...state,
            stage: 'finished',
            activeClaim: null,
            endsAt: null,
            updatedAt: context.now
          },
          ended: true,
          toast: { level: 'success', message: '定时结束！秘密任务已自动结算' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state: SecretMissionsServerState, playerId: string): SecretMissionsClientState {
    const isSeated = state.seatOrder.includes(playerId);
    const claim = state.activeClaim;

    return {
      kind: 'secret-missions',
      config: state.config,
      seatOrder: state.seatOrder,
      stage: state.stage,
      // 严禁向他人（包括房主）下发未揭晓的隐藏任务
      myMission: isSeated ? (state.missions[playerId] ?? null) : null,
      customQueueCount: state.customQueue?.length ?? 0,
      myCustomRemaining: getMyCustomRemaining(state.customSubmitCounts ?? {}, playerId, isSeated),
      activeClaim: claim
        ? {
            claimId: claim.claimId,
            kind: claim.kind,
            initiatorId: claim.initiatorId,
            targetPlayerId: claim.targetPlayerId,
            missionVersion: claim.missionVersion,
            revealedMission: claim.revealedMission,
            guessText: claim.guessText,
            stakeholderIds: claim.stakeholderIds,
            eligibleJudgeIds: claim.eligibleJudgeIds,
            majorityNeeded: claim.majorityNeeded,
            approveCount: Object.values(claim.votes).filter((v) => v === 'approve').length,
            rejectCount: Object.values(claim.votes).filter((v) => v === 'reject').length,
            myVote: claim.votes[playerId] ?? null
          }
        : null,
      scores: state.scores,
      completedCount: state.completedCount,
      spottedCount: state.spottedCount,
      endsAt: state.endsAt,
      history: state.history.map((h) =>
        h.missionOrigin === 'custom'
          ? { ...h, missionTitle: '本桌自定义内梗任务', missionCondition: '本桌匿名定制的秘密任务' }
          : h
      ),
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(
    state: SecretMissionsServerState,
    players: GamePlayerSeed[]
  ): GameRecordSummaryDraft {
    const nameMap = new Map(players.map((p) => [p.id, p.name]));
    const maxScore = Math.max(0, ...state.seatOrder.map((pid) => state.scores[pid] ?? 0));
    const winnerIds =
      maxScore > 0 ? state.seatOrder.filter((pid) => (state.scores[pid] ?? 0) === maxScore) : [];
    const winnerNames = winnerIds.map((pid) => nameMap.get(pid) ?? '玩家');
    const approvedCount = state.history.filter((h) => h.outcome === 'approved').length;

    return {
      winnerSummary:
        winnerNames.length > 0
          ? `任务特工王：${winnerNames.join('、')}（${maxScore} 分）`
          : '暂无得分',
      topicSummary: `秘密任务 · ${SECRET_MISSION_CATEGORY_LABELS[state.config.category]} · 成功结算 ${approvedCount} 次`,
      players: state.seatOrder.map((pid) => {
        const score = state.scores[pid] ?? 0;
        return {
          playerSeatId: pid,
          roleLabel: `完成 ${state.completedCount[pid] ?? 0} · 识破 ${state.spottedCount[pid] ?? 0}`,
          score,
          isWinner: maxScore > 0 && score === maxScore
        };
      }),
      result: {
        approvedCount,
        totalClaims: state.history.length,
        // 仅记录已公开裁定的历史标题，不泄露任何未揭晓的隐藏任务
        resolvedHighlights: state.history
          .filter((h) => h.outcome === 'approved')
          .map((h) => ({
            kind: h.kind,
            scorerName: h.scorerId ? (nameMap.get(h.scorerId) ?? '玩家') : '',
            missionTitle: h.missionOrigin === 'custom' ? '本桌自定义内梗任务' : h.missionTitle
          }))
      }
    };
  }
};
