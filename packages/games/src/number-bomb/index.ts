import { z } from 'zod';
import type { GameConfigField, GameModule, GamePlayerSeed } from '@xigames/shared';
import {
  buildRoomPenaltyPool,
  drawFromPenaltyPool,
  drawInPlaceTruth,
  resolvePenaltyDisplayText,
  type ActivePenaltyDraw,
  type PenaltyPoolSeed
} from '../shared/penaltyPool.js';

export type NumberBombPlayMode = 'classic' | 'skills' | 'dual';

export type NumberBombSkillType =
  'reverse' | 'pass' | 'peek' | 'silence' | 'swap' | 'overtime' | 'dodge' | 'seal';

export interface NumberBombSkillMeta {
  type: NumberBombSkillType;
  name: string;
  description: string;
  requiresTarget: boolean;
}

export const NUMBER_BOMB_SKILLS: Record<NumberBombSkillType, NumberBombSkillMeta> = {
  reverse: {
    type: 'reverse',
    name: '反转',
    description: '本次报数后反转后续轮流方向（双人局不发）',
    requiresTarget: false
  },
  pass: {
    type: 'pass',
    name: '甩锅',
    description: '指定另一位玩家替你完成本次报数，报完回到原顺位下一位',
    requiresTarget: true
  },
  peek: {
    type: 'peek',
    name: '偷看',
    description: '私下获取一个当前区间内确定安全的数字，不公开缩圈',
    requiresTarget: false
  },
  silence: {
    type: 'silence',
    name: '禁言',
    description: '令目标在下次正常回合无法使用技能，过后自动解除',
    requiresTarget: true
  },
  swap: {
    type: 'swap',
    name: '交换',
    description: '与另一名持牌者交换未用技能牌，本回合不能再出牌（本局仅触发一次）',
    requiresTarget: true
  },
  overtime: {
    type: 'overtime',
    name: '加班',
    description: '令下一位连续报两次，若命中或仅剩 1 个候选则取消追加',
    requiresTarget: false
  },
  dodge: {
    type: 'dodge',
    name: '免战',
    description: '跳过本次报数，直接交由下一位报数',
    requiresTarget: false
  },
  seal: {
    type: 'seal',
    name: '封印',
    description: '令目标下一回合不能报边界数，无足够内部候选时自动解除',
    requiresTarget: true
  }
};

export const ALL_NUMBER_BOMB_SKILLS = Object.keys(NUMBER_BOMB_SKILLS) as NumberBombSkillType[];

export const numberBombConfigSchema = z.object({
  rangeMax: z.enum(['50', '100', '200', '500']).default('100'),
  playMode: z.enum(['classic', 'skills', 'dual']).default('classic'),
  turnTimeLimitSec: z.enum(['0', '5', '10']).default('0'),
  strictTurnOrder: z.boolean().default(true),
  enableNearMissAlert: z.boolean().default(true),
  customPunishment: z.string().trim().max(40).default(''),
  usePenaltyPool: z.boolean().default(false)
});

export type NumberBombConfig = z.infer<typeof numberBombConfigSchema>;
export type NumberBombStage = 'playing' | 'penalty' | 'exploded';
export type NumberBombGuessResult = 'too-low' | 'too-high' | 'first-boom' | 'boom';
export type NumberBombDangerCueKind = 'graze' | 'lockdown';

export interface NumberBombDangerCue {
  kind: NumberBombDangerCueKind;
  playerId: string;
  guess: number;
  seq: number;
}

export interface NumberBombInitSeed {
  secretBomb?: number;
  secretBombs?: [number, number];
  punishment?: string;
  firstPunishment?: string;
  turnOrder?: string[];
  skillsByPlayer?: Record<string, NumberBombSkillType>;
  turnTimeLimitMs?: number;
  penaltyPool?: PenaltyPoolSeed;
}

export interface NumberBombFirstHit {
  playerId: string;
  bomb: number;
  punishment: string;
  createdAt: number;
}

export interface NumberBombGuessEntry {
  id: string;
  playerId: string;
  guess: number;
  result: NumberBombGuessResult;
  minAfter: number;
  maxAfter: number;
  createdAt: number;
  timedOut?: boolean;
  bombPhase?: 1 | 2;
  dangerCue?: NumberBombDangerCueKind;
}

export interface NumberBombSkillCardState {
  type: NumberBombSkillType;
  used: boolean;
}

export interface NumberBombSkillLogEntry {
  id: string;
  playerId: string;
  skill: NumberBombSkillType;
  targetPlayerId?: string;
  summary: string;
  createdAt: number;
}

export interface NumberBombSkillAvailability {
  canUse: boolean;
  reason: string | null;
  requiresTarget: boolean;
  validTargetIds: string[];
}

export interface NumberBombServerState {
  stage: NumberBombStage;
  playMode: NumberBombPlayMode;
  initialMin: number;
  initialMax: number;
  minBound: number;
  maxBound: number;
  secretBomb: number;
  secretBombs: number[];
  activeBombIndex: number;
  excludedNumbers: number[];
  revealedBombs: number[];
  firstHit: NumberBombFirstHit | null;
  firstPunishment: string;
  turnTimeLimitMs: number;
  turnSeq: number;
  turnEndsAt: number | null;
  turnOrder: string[];
  currentTurnIndex: number;
  turnDirection: 1 | -1;
  pendingReverse: boolean;
  borrowedTurnPlayerId: string | null;
  extraGuessesRemaining: number;
  pendingOvertime: boolean;
  skillUsedThisTurn: boolean;
  swapUsedInMatch: boolean;
  skillsByPlayer: Record<string, NumberBombSkillCardState>;
  silencedPlayerIds: string[];
  sealedPlayerIds: string[];
  peekedHintsByPlayer: Record<string, number[]>;
  skillLog: NumberBombSkillLogEntry[];
  strictTurnOrder: boolean;
  history: NumberBombGuessEntry[];
  loserPlayerId: string | null;
  punishment: string;
  customPunishmentText?: string;
  usePenaltyPool?: boolean;
  usedPenaltyIds?: string[];
  customPenalties?: string[];
  penaltyNonAlcohol?: boolean;
  activePenalty?: ActivePenaltyDraw | null;
  enableNearMissAlert?: boolean;
  lastDangerCue?: NumberBombDangerCue | null;
  startedAt: number;
  endedAt?: number;
}

export interface NumberBombClientState {
  kind: 'number-bomb';
  stage: NumberBombStage;
  playMode: NumberBombPlayMode;
  initialMin: number;
  initialMax: number;
  minBound: number;
  maxBound: number;
  legalMinBound: number;
  legalMaxBound: number;
  remainingCount: number;
  revealedBomb: number | null;
  revealedBombs: number[];
  activeBombIndex: number;
  totalBombs: number;
  excludedNumbers: number[];
  firstHit: NumberBombFirstHit | null;
  turnTimeLimitMs: number;
  turnEndsAt: number | null;
  turnOrder: string[];
  turnDirection: 1 | -1;
  currentTurnPlayerId: string | null;
  borrowedTurnPlayerId: string | null;
  extraGuessesRemaining: number;
  isMyTurn: boolean;
  strictTurnOrder: boolean;
  mySkill: NumberBombSkillCardState | null;
  mySafeHints: number[];
  skillAvailability: NumberBombSkillAvailability | null;
  skillCardHolders: Record<string, boolean>;
  isCurrentTurnSealed: boolean;
  isCurrentTurnSilenced: boolean;
  skillLog: NumberBombSkillLogEntry[];
  history: NumberBombGuessEntry[];
  loserPlayerId: string | null;
  punishment: string;
  usePenaltyPool?: boolean;
  penaltyNonAlcohol?: boolean;
  activePenalty?: ActivePenaltyDraw | null;
  lastDangerCue?: NumberBombDangerCue | null;
  startedAt: number;
  endedAt?: number;
}

export type NumberBombAction =
  | { type: 'guess'; payload?: { value?: unknown } }
  | { type: 'skip-turn'; payload?: unknown }
  | { type: 'use-skill'; payload?: { targetPlayerId?: unknown } }
  | { type: 'reroll-penalty'; payload?: { triggerKey?: unknown } }
  | { type: 'draw-penalty-truth'; payload?: { triggerKey?: unknown } }
  | { type: 'toggle-penalty-nonalcohol'; payload?: { nonAlcohol?: unknown } }
  | { type: 'resolve-penalty'; payload?: { triggerKey?: unknown; skipped?: unknown } }
  | {
      type: 'timeout-turn';
      payload?: {
        startedAt?: unknown;
        turnSeq?: unknown;
        deadline?: unknown;
        onlinePlayerIds?: unknown;
      };
    };

export const BUILTIN_PUNISHMENTS = [
  '自罚满满一杯（不喝酒则连干两杯饮料）',
  '挑在场一位玩家喝交杯酒，并互吹三句彩虹屁',
  '左手边与右手边各敬一杯，每人附赠一句真心毒舌吐槽',
  '由全场投票挑桌上两种饮品调成「特调」，当场喝一口',
  '接下来两轮只要有人碰杯你都必须陪喝一口，直到下一个人中雷',
  '往聚会群发一个拼手气红包，手气最差的人替你再喝半杯',
  '给另一半（或微信置顶好友）发一条「今晚回家别睡太早」，当众看回复（拒发自罚两杯）',
  '当众念出手机最近一笔带金额的网购或转账记录，不方便念则自罚一杯',
  '翻出相册里 30 天前的随机一张照片给大家看，不方便展示自罚一杯',
  '如实交代自己藏私房钱或瞒着伴侣偷偷消费最贵的一次，不说自罚一杯',
  '用极其肉麻的语气对着对面的人来一段 10 秒深情情话表白',
  '坦白婚后或恋爱中对伴侣说过最离谱的一次善意谎言，或直接自罚一杯',
  '交代自己最近一次和前任或暧昧对象联系是什么时候（单身则交代最社死的暗恋史）',
  '点名在场一位玩家，用 10 秒说出他最让你受不了的一个毛病，说完干杯和解',
  '现场自爆一件喝断片或酒后最社死的黑历史，大家觉得不够炸加罚半杯',
  '当场回答全桌共同商量出的一个高能真心话，拒答直接满杯干掉',
  '用霸总或极度撩人的语气，对着对面的人念一句大家现场指定的虎狼台词',
  '接下来三轮说话必须自称「奴家」或「本大爷」，漏一次罚喝一口',
  '从现在起到下轮结束，不准说「我」「你」「喝」三个字，说漏嘴一次罚一口',
  '现场还原自己喝醉上头后的经典状态 10 秒，演得不够像罚半杯',
  '让左手边的人用你手机在好友群发「今晚全场我买单（口头）」，3 分钟不准撤回',
  '挑在场一位玩家深情对视 15 秒不许笑，先破功的人喝掉半杯',
  '和房主石头剪刀布一局定胜负：输了喝满杯，赢了指定全场任意一人喝半杯',
  '当众坦白一个至今没对在场所有人说过的深夜怪癖或私密偏好，不说喝两杯',
  '接下来 5 分钟担任「专属倒酒递纸小弟」，谁杯空了立刻续上',
  '选一位在场玩家完成 5 秒贴耳说悄悄话或深情壁咚（拒绝则自罚一杯）',
  '说出在场所有人里你觉得私下最闷骚、反差最大的一个人并举杯致敬',
  '念出自己最近刷到或收藏的最让人脸红的一条视频/段子标题，念不出来自罚一杯'
] as const;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffleIds(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function getEffectiveTurnPlayerId(
  turnOrder: string[],
  currentTurnIndex: number,
  players?: GamePlayerSeed[],
  direction: 1 | -1 = 1
): { playerId: string | null; index: number } {
  if (turnOrder.length === 0) return { playerId: null, index: 0 };
  const safeIdx = ((currentTurnIndex % turnOrder.length) + turnOrder.length) % turnOrder.length;
  if (!players) {
    return { playerId: turnOrder[safeIdx] ?? null, index: safeIdx };
  }
  const activeSet = new Set(players.map((p) => p.id));
  for (let offset = 0; offset < turnOrder.length; offset += 1) {
    const idx =
      (((safeIdx + offset * direction) % turnOrder.length) + turnOrder.length) % turnOrder.length;
    const pid = turnOrder[idx]!;
    if (activeSet.has(pid)) {
      return { playerId: pid, index: idx };
    }
  }
  return { playerId: turnOrder[safeIdx] ?? null, index: safeIdx };
}

function nextTurnIndex(
  turnOrder: string[],
  fromIndex: number,
  players?: GamePlayerSeed[],
  direction: 1 | -1 = 1
): number {
  if (turnOrder.length === 0) return 0;
  const activeSet = players ? new Set(players.map((p) => p.id)) : null;
  for (let offset = 1; offset <= turnOrder.length; offset += 1) {
    const idx =
      (((fromIndex + offset * direction) % turnOrder.length) + turnOrder.length) % turnOrder.length;
    if (!activeSet || activeSet.has(turnOrder[idx]!)) {
      return idx;
    }
  }
  return (((fromIndex + direction) % turnOrder.length) + turnOrder.length) % turnOrder.length;
}

function getActiveTurn(
  state: NumberBombServerState,
  players?: GamePlayerSeed[]
): { playerId: string | null; baseIndex: number; isBorrowed: boolean } {
  const dir = state.turnDirection ?? 1;
  const base = getEffectiveTurnPlayerId(state.turnOrder, state.currentTurnIndex, players, dir);
  const borrowed = state.borrowedTurnPlayerId;
  if (borrowed) {
    const activeSet = players ? new Set(players.map((p) => p.id)) : null;
    if (!activeSet || activeSet.has(borrowed)) {
      return { playerId: borrowed, baseIndex: base.index, isBorrowed: true };
    }
  }
  return { playerId: base.playerId, baseIndex: base.index, isBorrowed: false };
}

export function getLegalGuessBounds(
  state: NumberBombServerState,
  activePlayerId: string | null
): { min: number; max: number; sealedActive: boolean } {
  const remaining = countRemainingCandidates(state.minBound, state.maxBound, state.excludedNumbers);
  const isSealed =
    state.playMode === 'skills' &&
    Boolean(activePlayerId) &&
    (state.sealedPlayerIds ?? []).includes(activePlayerId!) &&
    remaining > 3;
  if (isSealed) {
    return { min: state.minBound + 1, max: state.maxBound - 1, sealedActive: true };
  }
  return { min: state.minBound, max: state.maxBound, sealedActive: false };
}

export function countRemainingCandidates(
  minBound: number,
  maxBound: number,
  excludedNumbers: number[] = []
): number {
  if (maxBound < minBound) return 0;
  let excludedInRange = 0;
  for (const n of excludedNumbers) {
    if (n >= minBound && n <= maxBound) excludedInRange += 1;
  }
  return Math.max(0, maxBound - minBound + 1 - excludedInRange);
}

export function getLegalCandidates(
  state: NumberBombServerState,
  activePlayerId: string | null
): number[] {
  const bounds = getLegalGuessBounds(state, activePlayerId);
  const excluded = new Set(state.excludedNumbers ?? []);
  const list: number[] = [];
  for (let n = bounds.min; n <= bounds.max; n += 1) {
    if (!excluded.has(n)) list.push(n);
  }
  return list;
}

function resolveTurnDeadline(limitMs: number, now: number): number | null {
  return limitMs > 0 ? now + limitMs : null;
}

function getActiveBomb(state: NumberBombServerState): number {
  const bombs = state.secretBombs;
  if (Array.isArray(bombs) && bombs.length > 0) {
    return bombs[state.activeBombIndex] ?? bombs[bombs.length - 1] ?? state.secretBomb;
  }
  return state.secretBomb;
}

function applyResolvedGuess(
  state: NumberBombServerState,
  actorId: string,
  guess: number,
  players: GamePlayerSeed[],
  now: number,
  timedOut: boolean
): {
  state: NumberBombServerState;
  ended?: boolean;
  toast?: { level: 'info' | 'warn' | 'error' | 'success'; message: string };
} {
  const dir: 1 | -1 = state.turnDirection ?? 1;
  const turn = getActiveTurn(state, players);
  const actorName = players.find((p) => p.id === actorId)?.name ?? '玩家';
  const activeBomb = getActiveBomb(state);
  const bombPhase: 1 | 2 | undefined =
    state.playMode === 'dual' ? ((state.activeBombIndex === 0 ? 1 : 2) as 1 | 2) : undefined;
  const nextTurnSeq = (state.turnSeq ?? 0) + 1;

  if (guess === activeBomb) {
    if (
      state.playMode === 'dual' &&
      state.activeBombIndex === 0 &&
      (state.secretBombs?.length ?? 0) >= 2
    ) {
      const firstHit: NumberBombFirstHit = {
        playerId: actorId,
        bomb: activeBomb,
        punishment: state.firstPunishment || state.punishment,
        createdAt: now
      };
      const nextExcluded = Array.from(new Set([...(state.excludedNumbers ?? []), activeBomb]));
      const nextRevealed = Array.from(new Set([...(state.revealedBombs ?? []), activeBomb]));
      const firstBoomEntry: NumberBombGuessEntry = {
        id: `nb-${now}-${state.history.length + 1}`,
        playerId: actorId,
        guess,
        result: 'first-boom',
        minAfter: state.initialMin,
        maxAfter: state.initialMax,
        createdAt: now,
        ...(timedOut ? { timedOut: true } : {}),
        bombPhase: 1
      };
      const nextIdx = nextTurnIndex(state.turnOrder, turn.baseIndex, players, dir);
      return {
        state: {
          ...state,
          activeBombIndex: 1,
          secretBomb: state.secretBombs[1]!,
          minBound: state.initialMin,
          maxBound: state.initialMax,
          excludedNumbers: nextExcluded,
          revealedBombs: nextRevealed,
          firstHit,
          currentTurnIndex: nextIdx,
          turnSeq: nextTurnSeq,
          turnEndsAt: resolveTurnDeadline(state.turnTimeLimitMs ?? 0, now),
          lastDangerCue: null,
          history: [...state.history, firstBoomEntry]
        },
        toast: {
          level: 'warn',
          message: `${timedOut ? '超时自动报数！' : ''}BOOM！${actorName} 踩中第 1 颗炸弹 ${activeBomb}，进入第二段排雷`
        }
      };
    }

    const boomEntry: NumberBombGuessEntry = {
      id: `nb-${now}-${state.history.length + 1}`,
      playerId: actorId,
      guess,
      result: 'boom',
      minAfter: guess,
      maxAfter: guess,
      createdAt: now,
      ...(timedOut ? { timedOut: true } : {}),
      ...(bombPhase ? { bombPhase } : {})
    };
    const nextRevealed = Array.from(new Set([...(state.revealedBombs ?? []), activeBomb]));
    if (state.usePenaltyPool) {
      const triggerKey = `nb-${state.startedAt}-boom`;
      const legacyCustom = (state.customPunishmentText ?? '').trim();
      let activePenalty: ActivePenaltyDraw;
      let nextUsedPenaltyIds = state.usedPenaltyIds ?? [];
      let nextPunishment = state.punishment;

      if (legacyCustom) {
        activePenalty = {
          triggerKey,
          source: 'legacy-custom',
          itemId: `legacy-${state.startedAt}`,
          category: 'custom',
          text: legacyCustom,
          originalText: legacyCustom,
          involvesAlcohol: false,
          nonAlcoholApplied: false,
          isCustom: true,
          targetPlayerId: actorId,
          targetPlayerName: actorName,
          rerollCount: 0,
          poolRotated: false,
          createdAt: now
        };
        nextPunishment = legacyCustom;
      } else {
        const pool = buildRoomPenaltyPool(state.customPenalties ?? []);
        const drawn = drawFromPenaltyPool(pool, nextUsedPenaltyIds, {
          filter: {
            playerCount: players.length,
            nonAlcoholOnly: state.penaltyNonAlcohol === true
          }
        });
        if (!drawn.exhausted && drawn.item) {
          nextUsedPenaltyIds = drawn.usedIds;
          nextPunishment = drawn.displayText;
          activePenalty = {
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
            targetPlayerId: actorId,
            targetPlayerName: actorName,
            rerollCount: 0,
            poolRotated: drawn.rotated,
            createdAt: now
          };
        } else {
          activePenalty = {
            triggerKey,
            source: 'legacy-custom',
            itemId: `fallback-${state.startedAt}`,
            category: 'drinking',
            text: state.punishment,
            originalText: state.punishment,
            involvesAlcohol: false,
            nonAlcoholApplied: false,
            isCustom: false,
            targetPlayerId: actorId,
            targetPlayerName: actorName,
            rerollCount: 0,
            poolRotated: false,
            createdAt: now
          };
        }
      }

      return {
        state: {
          ...state,
          stage: 'penalty',
          minBound: guess,
          maxBound: guess,
          revealedBombs: nextRevealed,
          loserPlayerId: actorId,
          borrowedTurnPlayerId: null,
          extraGuessesRemaining: 0,
          pendingReverse: false,
          pendingOvertime: false,
          skillUsedThisTurn: false,
          turnSeq: nextTurnSeq,
          turnEndsAt: null,
          punishment: nextPunishment,
          usedPenaltyIds: nextUsedPenaltyIds,
          activePenalty,
          lastDangerCue: null,
          history: [...state.history, boomEntry]
        },
        toast: {
          level: 'warn',
          message: `${timedOut ? '超时自动报数！' : ''}BOOM！${actorName} 踩中了炸弹 ${activeBomb}，请确认惩罚后结束本局`
        }
      };
    }

    return {
      state: {
        ...state,
        stage: 'exploded',
        minBound: guess,
        maxBound: guess,
        revealedBombs: nextRevealed,
        loserPlayerId: actorId,
        borrowedTurnPlayerId: null,
        extraGuessesRemaining: 0,
        pendingReverse: false,
        pendingOvertime: false,
        skillUsedThisTurn: false,
        turnSeq: nextTurnSeq,
        turnEndsAt: null,
        lastDangerCue: null,
        endedAt: now,
        history: [...state.history, boomEntry]
      },
      ended: true,
      toast: {
        level: 'warn',
        message: `${timedOut ? '超时自动报数！' : ''}BOOM！${actorName} 踩中了炸弹 ${activeBomb}`
      }
    };
  }

  const isTooLow = guess < activeBomb;
  const excludedSet = new Set(state.excludedNumbers ?? []);
  let nextMin = isTooLow ? guess + 1 : state.minBound;
  let nextMax = isTooLow ? state.maxBound : guess - 1;
  while (nextMin <= nextMax && excludedSet.has(nextMin)) {
    nextMin += 1;
  }
  while (nextMax >= nextMin && excludedSet.has(nextMax)) {
    nextMax -= 1;
  }
  const nextRemaining = countRemainingCandidates(nextMin, nextMax, state.excludedNumbers);
  const enableNearMiss = state.enableNearMissAlert !== false;
  let dangerCue: NumberBombDangerCueKind | undefined;
  if (enableNearMiss) {
    if (nextRemaining === 1) {
      dangerCue = 'lockdown';
    } else if (nextRemaining >= 4 && Math.abs(guess - activeBomb) <= 3) {
      let nearCandidates = 0;
      const scanStart = Math.max(nextMin, guess - 3);
      const scanEnd = Math.min(nextMax, guess + 3);
      for (let n = scanStart; n <= scanEnd; n += 1) {
        if (!excludedSet.has(n)) nearCandidates += 1;
      }
      // 严格保证 3 步窗口内至少存在 2 个合法候选，零剧透防锁定唯一炸弹位置
      if (nearCandidates >= 2) {
        dangerCue = 'graze';
      }
    }
  }
  const nextDangerCue: NumberBombDangerCue | null = dangerCue
    ? { kind: dangerCue, playerId: actorId, guess, seq: nextTurnSeq }
    : null;
  const dangerToast =
    dangerCue === 'lockdown'
      ? {
          level: 'warn' as const,
          message: `🔥 封门绝杀！${actorName} 把安全数清零了，下家直面唯一炸弹！`
        }
      : dangerCue === 'graze'
        ? {
            level: 'warn' as const,
            message: `⚡ 擦边惊魂！${actorName} 的 ${guess} 贴着炸弹引线划过！`
          }
        : undefined;

  const nextPeekedHints: Record<string, number[]> = {};
  for (const [pid, hints] of Object.entries(state.peekedHintsByPlayer ?? {})) {
    const valid = hints.filter((n) => n >= nextMin && n <= nextMax && !excludedSet.has(n));
    if (valid.length > 0) {
      nextPeekedHints[pid] = valid;
    }
  }
  const entry: NumberBombGuessEntry = {
    id: `nb-${now}-${state.history.length + 1}`,
    playerId: actorId,
    guess,
    result: isTooLow ? 'too-low' : 'too-high',
    minAfter: nextMin,
    maxAfter: nextMax,
    createdAt: now,
    ...(timedOut ? { timedOut: true } : {}),
    ...(bombPhase ? { bombPhase } : {}),
    ...(dangerCue ? { dangerCue } : {})
  };

  const nextSealed = (state.sealedPlayerIds ?? []).filter((id) => id !== actorId);
  const nextSilenced = !turn.isBorrowed
    ? (state.silencedPlayerIds ?? []).filter((id) => id !== actorId)
    : (state.silencedPlayerIds ?? []);

  if (state.extraGuessesRemaining > 0 && nextRemaining > 1) {
    return {
      state: {
        ...state,
        minBound: nextMin,
        maxBound: nextMax,
        currentTurnIndex: turn.baseIndex,
        borrowedTurnPlayerId: null,
        extraGuessesRemaining: state.extraGuessesRemaining - 1,
        skillUsedThisTurn: false,
        sealedPlayerIds: nextSealed,
        silencedPlayerIds: nextSilenced,
        peekedHintsByPlayer: nextPeekedHints,
        turnSeq: nextTurnSeq,
        turnEndsAt: resolveTurnDeadline(state.turnTimeLimitMs ?? 0, now),
        lastDangerCue: nextDangerCue,
        history: [...state.history, entry]
      },
      ...(dangerToast
        ? { toast: dangerToast }
        : timedOut
          ? {
              toast: { level: 'info' as const, message: `${actorName} 超时，系统自动报数 ${guess}` }
            }
          : {})
    };
  }

  const nextDir: 1 | -1 = state.pendingReverse ? ((dir * -1) as 1 | -1) : dir;
  const nextIdx = nextTurnIndex(state.turnOrder, turn.baseIndex, players, nextDir);
  const nextExtra = state.pendingOvertime && nextRemaining > 1 ? 1 : 0;

  return {
    state: {
      ...state,
      minBound: nextMin,
      maxBound: nextMax,
      currentTurnIndex: nextIdx,
      turnDirection: nextDir,
      pendingReverse: false,
      borrowedTurnPlayerId: null,
      extraGuessesRemaining: nextExtra,
      pendingOvertime: false,
      skillUsedThisTurn: false,
      sealedPlayerIds: nextSealed,
      silencedPlayerIds: nextSilenced,
      peekedHintsByPlayer: nextPeekedHints,
      turnSeq: nextTurnSeq,
      turnEndsAt: resolveTurnDeadline(state.turnTimeLimitMs ?? 0, now),
      lastDangerCue: nextDangerCue,
      history: [...state.history, entry]
    },
    ...(dangerToast
      ? { toast: dangerToast }
      : timedOut
        ? { toast: { level: 'info' as const, message: `${actorName} 超时，系统自动报数 ${guess}` } }
        : {})
  };
}

function getActiveSeatIds(state: NumberBombServerState, players?: GamePlayerSeed[]): string[] {
  if (!players) return state.turnOrder;
  const activeSet = new Set(players.map((p) => p.id));
  return state.turnOrder.filter((id) => activeSet.has(id));
}

function evaluateSkillAvailability(
  state: NumberBombServerState,
  playerId: string,
  players?: GamePlayerSeed[]
): NumberBombSkillAvailability | null {
  if (state.playMode !== 'skills') return null;
  const card = state.skillsByPlayer?.[playerId];
  if (!card) {
    return {
      canUse: false,
      reason: '本局未分配技能牌',
      requiresTarget: false,
      validTargetIds: []
    };
  }
  const meta = NUMBER_BOMB_SKILLS[card.type];
  if (card.used) {
    return {
      canUse: false,
      reason: '你的技能牌已消耗',
      requiresTarget: meta.requiresTarget,
      validTargetIds: []
    };
  }
  if (state.stage !== 'playing') {
    return {
      canUse: false,
      reason: '本局已结束',
      requiresTarget: meta.requiresTarget,
      validTargetIds: []
    };
  }
  const turn = getActiveTurn(state, players);
  if (turn.playerId !== playerId) {
    return {
      canUse: false,
      reason: '仅在轮到你报数时可使用技能',
      requiresTarget: meta.requiresTarget,
      validTargetIds: []
    };
  }
  if (state.skillUsedThisTurn) {
    return {
      canUse: false,
      reason: '本回合已结算过技能，请直接报数',
      requiresTarget: meta.requiresTarget,
      validTargetIds: []
    };
  }
  if (!turn.isBorrowed && (state.silencedPlayerIds ?? []).includes(playerId)) {
    return {
      canUse: false,
      reason: '你本回合被禁言，无法使用技能',
      requiresTarget: meta.requiresTarget,
      validTargetIds: []
    };
  }

  const remaining = countRemainingCandidates(state.minBound, state.maxBound, state.excludedNumbers);
  const activeSeatIds = getActiveSeatIds(state, players);
  const otherSeatIds = activeSeatIds.filter((id) => id !== playerId);

  switch (card.type) {
    case 'reverse':
      if (activeSeatIds.length <= 2) {
        return {
          canUse: false,
          reason: '双人局不可使用反转',
          requiresTarget: false,
          validTargetIds: []
        };
      }
      return { canUse: true, reason: null, requiresTarget: false, validTargetIds: [] };

    case 'pass':
      if (remaining <= 2) {
        return {
          canUse: false,
          reason: '剩余数字过少（≤2），不可甩锅迫使他人必输',
          requiresTarget: true,
          validTargetIds: []
        };
      }
      if (otherSeatIds.length === 0) {
        return {
          canUse: false,
          reason: '暂无其他有效席位可甩锅',
          requiresTarget: true,
          validTargetIds: []
        };
      }
      return { canUse: true, reason: null, requiresTarget: true, validTargetIds: otherSeatIds };

    case 'peek':
      if (remaining <= 2) {
        return {
          canUse: false,
          reason: '剩余数字过少（≤2），偷看会直接确定炸弹',
          requiresTarget: false,
          validTargetIds: []
        };
      }
      return { canUse: true, reason: null, requiresTarget: false, validTargetIds: [] };

    case 'silence':
      if (otherSeatIds.length === 0) {
        return {
          canUse: false,
          reason: '暂无可禁言的其他玩家',
          requiresTarget: true,
          validTargetIds: []
        };
      }
      return { canUse: true, reason: null, requiresTarget: true, validTargetIds: otherSeatIds };

    case 'swap': {
      if (state.swapUsedInMatch) {
        return {
          canUse: false,
          reason: '交换牌本局已触发过一次',
          requiresTarget: true,
          validTargetIds: []
        };
      }
      const holders = otherSeatIds.filter((id) => {
        const c = state.skillsByPlayer?.[id];
        return Boolean(c && !c.used);
      });
      if (holders.length === 0) {
        return {
          canUse: false,
          reason: '暂无其他持牌玩家可交换',
          requiresTarget: true,
          validTargetIds: []
        };
      }
      return { canUse: true, reason: null, requiresTarget: true, validTargetIds: holders };
    }

    case 'overtime':
      if (remaining <= 3) {
        return {
          canUse: false,
          reason: '剩余数字过少（≤3），不可开启加班连报',
          requiresTarget: false,
          validTargetIds: []
        };
      }
      if (otherSeatIds.length === 0) {
        return {
          canUse: false,
          reason: '暂无下一位玩家可加班',
          requiresTarget: false,
          validTargetIds: []
        };
      }
      return { canUse: true, reason: null, requiresTarget: false, validTargetIds: [] };

    case 'dodge':
      if (remaining <= 2) {
        return {
          canUse: false,
          reason: '剩余数字过少（≤2），不可免战迫使他人必输',
          requiresTarget: false,
          validTargetIds: []
        };
      }
      if (otherSeatIds.length === 0) {
        return {
          canUse: false,
          reason: '暂无下一位玩家可接手',
          requiresTarget: false,
          validTargetIds: []
        };
      }
      return { canUse: true, reason: null, requiresTarget: false, validTargetIds: [] };

    case 'seal':
      if (remaining <= 3) {
        return {
          canUse: false,
          reason: '剩余数字过少（≤3），无足够内部候选可封印',
          requiresTarget: true,
          validTargetIds: []
        };
      }
      if (otherSeatIds.length === 0) {
        return {
          canUse: false,
          reason: '暂无可封印的其他玩家',
          requiresTarget: true,
          validTargetIds: []
        };
      }
      return { canUse: true, reason: null, requiresTarget: true, validTargetIds: otherSeatIds };
  }
}

function dealSkills(
  playerIds: string[],
  seedSkills?: Record<string, NumberBombSkillType>
): Record<string, NumberBombSkillCardState> {
  const pool =
    playerIds.length <= 2
      ? ALL_NUMBER_BOMB_SKILLS.filter((s) => s !== 'reverse')
      : [...ALL_NUMBER_BOMB_SKILLS];
  const shuffledPool = shuffleIds(pool) as NumberBombSkillType[];
  const result: Record<string, NumberBombSkillCardState> = {};
  playerIds.forEach((pid, idx) => {
    const seeded = seedSkills?.[pid];
    const picked =
      seeded && ALL_NUMBER_BOMB_SKILLS.includes(seeded)
        ? seeded
        : shuffledPool[idx % shuffledPool.length]!;
    result[pid] = { type: picked, used: false };
  });
  return result;
}

export const numberBombModule: GameModule<
  NumberBombConfig,
  NumberBombServerState,
  NumberBombClientState,
  NumberBombAction
> = {
  meta: {
    id: 'number-bomb',
    name: '数字炸弹',
    category: 'warmup',
    tagline: '系统藏好秘密数字，轮流报数缩窄区间，踩中炸弹接受惩罚',
    description:
      '系统隐藏 1 个秘密数字，大家轮流报数不断收窄安全区间，直接踩中炸弹的人接受小惩罚，2 分钟极速暖场',
    minPlayers: 2,
    maxPlayers: 12,
    estimatedMinutes: '2-5 分钟',
    tags: ['暖场破冰', '快节奏', '纯正博弈'],
    aiPowered: false,
    status: 'ready'
  },

  configSchema: numberBombConfigSchema,

  defaultConfig: {
    rangeMax: '100',
    playMode: 'classic',
    turnTimeLimitSec: '0',
    strictTurnOrder: true,
    enableNearMissAlert: true,
    customPunishment: '',
    usePenaltyPool: false
  },

  configFields: [
    {
      key: 'playMode',
      label: '玩法模式',
      description: '经典支持轮流或抢答；技能乱斗每人一张技能牌；双目标需依次排完两颗炸弹',
      type: 'select',
      options: [
        { label: '经典模式', value: 'classic' },
        { label: '技能乱斗（8 种技能牌）', value: 'skills' },
        { label: '双目标模式（两段排雷）', value: 'dual' }
      ]
    },
    {
      key: 'turnTimeLimitSec',
      label: '限时惊心倒计时',
      description: '开启后每人必须在限时内报数，超时由系统自动从合法候选中抽数',
      type: 'select',
      options: [
        { label: '不限时', value: '0' },
        { label: '5 秒极速惊心', value: '5' },
        { label: '10 秒限时报数', value: '10' }
      ]
    },
    {
      key: 'rangeMax',
      label: '数字区间上限',
      description: '越大越耐玩，小人数推荐 50 或 100',
      type: 'select',
      options: [
        { label: '1-50（极速破冰）', value: '50' },
        { label: '1-100（经典标准）', value: '100' },
        { label: '1-200（多人加长）', value: '200' },
        { label: '1-500（拉锯挑战）', value: '500' }
      ]
    },
    {
      key: 'strictTurnOrder',
      label: '严格按顺序轮流报数',
      description: '仅经典或双目标且不限时生效；技能乱斗或开启限时时自动按顺序轮流',
      type: 'boolean'
    },
    {
      key: 'enableNearMissAlert',
      label: '开启擦边惊魂与封门提示',
      description: '贴近炸弹且确保不剧透具体数字时触发全场惊魂警示，仅剩炸弹位时提示封门绝杀',
      type: 'boolean'
    },
    {
      key: 'usePenaltyPool',
      label: '命中后使用统一惩罚池',
      description:
        '开启后踩雷进入结算前惩罚确认步骤，支持换题、非饮酒替代或改抽真心话，关闭保持经典即刻结算',
      type: 'boolean'
    },
    {
      key: 'customPunishment',
      label: '自定义踩雷惩罚',
      description: '留空则由系统随机抽选趣味小惩罚；填写时优先于统一惩罚池',
      type: 'text',
      placeholder: '例如：自罚满杯 / 招供一个私房钱秘密',
      maxLength: 40
    }
  ] satisfies GameConfigField[],

  createInitialState({ players, config, now, seed }) {
    const parsed = numberBombConfigSchema.parse(config);
    const initialMin = 1;
    const initialMax = Number(parsed.rangeMax);
    const seedObj = (seed && typeof seed === 'object' ? seed : {}) as NumberBombInitSeed;

    const isDual = parsed.playMode === 'dual';
    let secretBombs: number[];
    if (
      isDual &&
      Array.isArray(seedObj.secretBombs) &&
      seedObj.secretBombs.length === 2 &&
      Number.isInteger(seedObj.secretBombs[0]) &&
      Number.isInteger(seedObj.secretBombs[1]) &&
      seedObj.secretBombs[0] >= initialMin &&
      seedObj.secretBombs[0] <= initialMax &&
      seedObj.secretBombs[1] >= initialMin &&
      seedObj.secretBombs[1] <= initialMax &&
      seedObj.secretBombs[0] !== seedObj.secretBombs[1]
    ) {
      secretBombs = [seedObj.secretBombs[0], seedObj.secretBombs[1]];
    } else if (isDual) {
      const b1 = randomInt(initialMin, initialMax);
      let b2 = randomInt(initialMin, initialMax);
      while (b2 === b1) {
        b2 = randomInt(initialMin, initialMax);
      }
      secretBombs = [b1, b2];
    } else {
      const single =
        typeof seedObj.secretBomb === 'number' &&
        Number.isInteger(seedObj.secretBomb) &&
        seedObj.secretBomb >= initialMin &&
        seedObj.secretBomb <= initialMax
          ? seedObj.secretBomb
          : randomInt(initialMin, initialMax);
      secretBombs = [single];
    }

    const punishment =
      seedObj.punishment?.trim() ||
      parsed.customPunishment.trim() ||
      BUILTIN_PUNISHMENTS[Math.floor(Math.random() * BUILTIN_PUNISHMENTS.length)]!;

    const otherPunishments = BUILTIN_PUNISHMENTS.filter((p) => p !== punishment);
    const firstPunishment =
      seedObj.firstPunishment?.trim() ||
      parsed.customPunishment.trim() ||
      otherPunishments[Math.floor(Math.random() * otherPunishments.length)] ||
      punishment;

    const turnTimeLimitMs =
      typeof seedObj.turnTimeLimitMs === 'number' && Number.isFinite(seedObj.turnTimeLimitMs)
        ? Math.max(0, Math.min(60_000, Math.floor(seedObj.turnTimeLimitMs)))
        : Number(parsed.turnTimeLimitSec) * 1000;

    const playerIds = players.map((p) => p.id);
    const turnOrder =
      Array.isArray(seedObj.turnOrder) && seedObj.turnOrder.length > 0
        ? seedObj.turnOrder.filter((id) => playerIds.includes(id))
        : shuffleIds(playerIds);
    const finalTurnOrder = turnOrder.length > 0 ? turnOrder : playerIds;
    const isSkills = parsed.playMode === 'skills';

    return {
      stage: 'playing',
      playMode: parsed.playMode,
      initialMin,
      initialMax,
      minBound: initialMin,
      maxBound: initialMax,
      secretBomb: secretBombs[0]!,
      secretBombs,
      activeBombIndex: 0,
      excludedNumbers: [],
      revealedBombs: [],
      firstHit: null,
      firstPunishment,
      turnTimeLimitMs,
      turnSeq: 0,
      turnEndsAt: resolveTurnDeadline(turnTimeLimitMs, now),
      turnOrder: finalTurnOrder,
      currentTurnIndex: 0,
      turnDirection: 1,
      pendingReverse: false,
      borrowedTurnPlayerId: null,
      extraGuessesRemaining: 0,
      pendingOvertime: false,
      skillUsedThisTurn: false,
      swapUsedInMatch: false,
      skillsByPlayer: isSkills ? dealSkills(finalTurnOrder, seedObj.skillsByPlayer) : {},
      silencedPlayerIds: [],
      sealedPlayerIds: [],
      peekedHintsByPlayer: {},
      skillLog: [],
      strictTurnOrder: isSkills || turnTimeLimitMs > 0 ? true : parsed.strictTurnOrder,
      history: [],
      loserPlayerId: null,
      punishment,
      customPunishmentText: parsed.customPunishment.trim(),
      usePenaltyPool: parsed.usePenaltyPool,
      usedPenaltyIds: Array.isArray(seedObj.penaltyPool?.usedPenaltyIds)
        ? [...seedObj.penaltyPool.usedPenaltyIds]
        : [],
      customPenalties: Array.isArray(seedObj.penaltyPool?.customPenalties)
        ? [...seedObj.penaltyPool.customPenalties]
        : [],
      penaltyNonAlcohol: seedObj.penaltyPool?.nonAlcohol === true,
      activePenalty: null,
      enableNearMissAlert: parsed.enableNearMissAlert,
      lastDangerCue: null,
      startedAt: now
    };
  },

  reduce(state, action, context) {
    if (state.stage === 'penalty') {
      const canActPenalty = context.isAdmin || context.playerId === state.loserPlayerId;
      if (!canActPenalty) {
        return {
          state,
          toast: { level: 'error', message: '仅踩雷玩家或房主可处理本轮惩罚' }
        };
      }
      const cur = state.activePenalty;
      if (!cur) {
        return {
          state: { ...state, stage: 'exploded', endedAt: context.now },
          ended: true
        };
      }

      if (action.type === 'toggle-penalty-nonalcohol') {
        const p = (action.payload ?? {}) as { nonAlcohol?: unknown };
        const nextNonAlcohol =
          typeof p.nonAlcohol === 'boolean' ? p.nonAlcohol : !(state.penaltyNonAlcohol === true);
        let nextActive = cur;
        if (cur.source === 'pool' && cur.involvesAlcohol) {
          const pool = buildRoomPenaltyPool(state.customPenalties ?? []);
          const item = pool.find((x) => x.id === cur.itemId);
          if (item) {
            const resolved = resolvePenaltyDisplayText(item, nextNonAlcohol);
            nextActive = {
              ...cur,
              text: resolved.displayText,
              nonAlcoholApplied: resolved.nonAlcoholApplied
            };
          }
        }
        return {
          state: {
            ...state,
            penaltyNonAlcohol: nextNonAlcohol,
            activePenalty: nextActive,
            punishment: nextActive.text
          }
        };
      }

      if (action.type === 'reroll-penalty') {
        const p = (action.payload ?? {}) as { triggerKey?: unknown };
        if (typeof p.triggerKey === 'string' && p.triggerKey && p.triggerKey !== cur.triggerKey) {
          return { state };
        }
        const pool = buildRoomPenaltyPool(state.customPenalties ?? []);
        const drawn = drawFromPenaltyPool(pool, state.usedPenaltyIds ?? [], {
          filter: {
            playerCount: context.players.length,
            nonAlcoholOnly: state.penaltyNonAlcohol === true
          },
          excludeId: cur.itemId
        });
        if (drawn.exhausted || !drawn.item) {
          return { state, toast: { level: 'warn', message: '暂无其他可用惩罚，可直接确认或跳过' } };
        }
        const nextActive: ActivePenaltyDraw = {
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
        };
        return {
          state: {
            ...state,
            usedPenaltyIds: drawn.usedIds,
            activePenalty: nextActive,
            punishment: nextActive.text
          },
          toast: drawn.rotated
            ? { level: 'info', message: '本场惩罚池已轮完洗牌，已换一题' }
            : { level: 'info', message: '已换一条惩罚' }
        };
      }

      if (action.type === 'draw-penalty-truth') {
        const p = (action.payload ?? {}) as { triggerKey?: unknown };
        if (typeof p.triggerKey === 'string' && p.triggerKey && p.triggerKey !== cur.triggerKey) {
          return { state };
        }
        const truth = drawInPlaceTruth(state.usedPenaltyIds ?? [], cur.itemId);
        const nextActive: ActivePenaltyDraw = {
          ...cur,
          source: 'truth',
          itemId: truth.id,
          category: 'truth',
          text: truth.text,
          originalText: truth.text,
          involvesAlcohol: false,
          nonAlcoholApplied: false,
          isCustom: false,
          rerollCount: cur.rerollCount + 1,
          poolRotated: truth.rotated
        };
        return {
          state: {
            ...state,
            usedPenaltyIds: truth.usedIds,
            activePenalty: nextActive,
            punishment: nextActive.text
          },
          toast: { level: 'info', message: '已切换为原位真心话' }
        };
      }

      if (action.type === 'resolve-penalty') {
        const p = (action.payload ?? {}) as { triggerKey?: unknown; skipped?: unknown };
        if (typeof p.triggerKey === 'string' && p.triggerKey && p.triggerKey !== cur.triggerKey) {
          return { state };
        }
        const skipped = p.skipped === true;
        return {
          state: {
            ...state,
            stage: 'exploded',
            punishment: skipped ? '已跳过惩罚' : cur.text,
            endedAt: context.now
          },
          ended: true,
          toast: {
            level: 'success',
            message: skipped ? '已跳过惩罚，本局结算完成' : '惩罚已确认，本局结算完成'
          }
        };
      }

      return { state, toast: { level: 'info', message: '请先确认或跳过当前惩罚以结束本局' } };
    }

    if (state.stage !== 'playing') {
      return {
        state,
        toast: { level: 'info', message: '本局炸弹已引爆，请房主点击再来一局' }
      };
    }

    const dir: 1 | -1 = state.turnDirection ?? 1;

    switch (action.type) {
      case 'skip-turn': {
        if (!context.isAdmin) {
          return {
            state,
            toast: { level: 'error', message: '只有房主可以跳过当前玩家' }
          };
        }
        const turn = getActiveTurn(state, context.players);
        const nextIdx = nextTurnIndex(state.turnOrder, turn.baseIndex, context.players, dir);
        const skippedName = context.players.find((p) => p.id === turn.playerId)?.name ?? '当前玩家';
        const nextSealed = turn.playerId
          ? (state.sealedPlayerIds ?? []).filter((id) => id !== turn.playerId)
          : (state.sealedPlayerIds ?? []);
        const nextSilenced =
          turn.playerId && !turn.isBorrowed
            ? (state.silencedPlayerIds ?? []).filter((id) => id !== turn.playerId)
            : (state.silencedPlayerIds ?? []);
        return {
          state: {
            ...state,
            currentTurnIndex: nextIdx,
            borrowedTurnPlayerId: null,
            extraGuessesRemaining: 0,
            pendingReverse: false,
            pendingOvertime: false,
            skillUsedThisTurn: false,
            sealedPlayerIds: nextSealed,
            silencedPlayerIds: nextSilenced,
            turnSeq: (state.turnSeq ?? 0) + 1,
            turnEndsAt: resolveTurnDeadline(state.turnTimeLimitMs ?? 0, context.now)
          },
          toast: { level: 'info', message: `已跳过 ${skippedName}，轮到下一位报数` }
        };
      }

      case 'use-skill': {
        if (state.playMode !== 'skills') {
          return { state, toast: { level: 'warn', message: '当前不是技能乱斗模式' } };
        }
        const avail = evaluateSkillAvailability(state, context.playerId, context.players);
        if (!avail?.canUse) {
          return {
            state,
            toast: { level: 'warn', message: avail?.reason ?? '当前无法使用技能' }
          };
        }
        const card = state.skillsByPlayer[context.playerId]!;
        const meta = NUMBER_BOMB_SKILLS[card.type];
        const rawTarget =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { targetPlayerId?: unknown }).targetPlayerId
            : undefined;
        const targetId = typeof rawTarget === 'string' ? rawTarget : '';

        if (avail.requiresTarget && !avail.validTargetIds.includes(targetId)) {
          return {
            state,
            toast: { level: 'warn', message: `请为【${meta.name}】选择一名有效目标玩家` }
          };
        }

        const actorName = context.players.find((p) => p.id === context.playerId)?.name ?? '玩家';
        const targetName = targetId
          ? (context.players.find((p) => p.id === targetId)?.name ?? '目标玩家')
          : '';
        const logId = `sk-${context.now}-${(state.skillLog?.length ?? 0) + 1}`;
        const nextSkills = { ...state.skillsByPlayer };
        const turn = getActiveTurn(state, context.players);

        if (card.type === 'swap') {
          const targetCard = state.skillsByPlayer[targetId]!;
          nextSkills[context.playerId] = { ...targetCard };
          nextSkills[targetId] = { ...card };
          const summary = `${actorName} 对 ${targetName} 使用了【交换】，互换了未用技能牌`;
          return {
            state: {
              ...state,
              skillsByPlayer: nextSkills,
              swapUsedInMatch: true,
              skillUsedThisTurn: true,
              lastDangerCue: null,
              skillLog: [
                ...(state.skillLog ?? []),
                {
                  id: logId,
                  playerId: context.playerId,
                  skill: 'swap',
                  targetPlayerId: targetId,
                  summary,
                  createdAt: context.now
                }
              ]
            },
            toast: { level: 'info', message: summary }
          };
        }

        nextSkills[context.playerId] = { ...card, used: true };

        if (card.type === 'reverse') {
          const summary = `${actorName} 使用了【反转】，本次报数后将反转轮流顺序`;
          return {
            state: {
              ...state,
              skillsByPlayer: nextSkills,
              pendingReverse: true,
              skillUsedThisTurn: true,
              lastDangerCue: null,
              skillLog: [
                ...(state.skillLog ?? []),
                {
                  id: logId,
                  playerId: context.playerId,
                  skill: 'reverse',
                  summary,
                  createdAt: context.now
                }
              ]
            },
            toast: { level: 'info', message: summary }
          };
        }

        if (card.type === 'pass') {
          const summary = `${actorName} 对 ${targetName} 使用了【甩锅】，由 ${targetName} 替本次报数`;
          return {
            state: {
              ...state,
              skillsByPlayer: nextSkills,
              borrowedTurnPlayerId: targetId,
              skillUsedThisTurn: true,
              lastDangerCue: null,
              turnSeq: (state.turnSeq ?? 0) + 1,
              turnEndsAt: resolveTurnDeadline(state.turnTimeLimitMs ?? 0, context.now),
              skillLog: [
                ...(state.skillLog ?? []),
                {
                  id: logId,
                  playerId: context.playerId,
                  skill: 'pass',
                  targetPlayerId: targetId,
                  summary,
                  createdAt: context.now
                }
              ]
            },
            toast: { level: 'warn', message: summary }
          };
        }

        if (card.type === 'peek') {
          const existingHints = state.peekedHintsByPlayer?.[context.playerId] ?? [];
          const safeCandidates: number[] = [];
          for (let n = state.minBound; n <= state.maxBound; n += 1) {
            if (n !== state.secretBomb) safeCandidates.push(n);
          }
          const fresh = safeCandidates.filter((n) => !existingHints.includes(n));
          const pool = fresh.length > 0 ? fresh : safeCandidates;
          const picked = pool[Math.floor(Math.random() * pool.length)]!;
          const nextHints = Array.from(new Set([...existingHints, picked])).sort((a, b) => a - b);
          const summary = `${actorName} 使用了【偷看】，私下查看了一个安全数字`;
          return {
            state: {
              ...state,
              skillsByPlayer: nextSkills,
              skillUsedThisTurn: true,
              lastDangerCue: null,
              peekedHintsByPlayer: {
                ...(state.peekedHintsByPlayer ?? {}),
                [context.playerId]: nextHints
              },
              skillLog: [
                ...(state.skillLog ?? []),
                {
                  id: logId,
                  playerId: context.playerId,
                  skill: 'peek',
                  summary,
                  createdAt: context.now
                }
              ]
            },
            toast: { level: 'info', message: summary }
          };
        }

        if (card.type === 'silence') {
          const nextSilenced = Array.from(new Set([...(state.silencedPlayerIds ?? []), targetId]));
          const summary = `${actorName} 对 ${targetName} 使用了【禁言】，目标下次正常回合无法用牌`;
          return {
            state: {
              ...state,
              skillsByPlayer: nextSkills,
              silencedPlayerIds: nextSilenced,
              skillUsedThisTurn: true,
              lastDangerCue: null,
              skillLog: [
                ...(state.skillLog ?? []),
                {
                  id: logId,
                  playerId: context.playerId,
                  skill: 'silence',
                  targetPlayerId: targetId,
                  summary,
                  createdAt: context.now
                }
              ]
            },
            toast: { level: 'info', message: summary }
          };
        }

        if (card.type === 'overtime') {
          const summary = `${actorName} 使用了【加班】，下一位玩家将连续报数两次`;
          return {
            state: {
              ...state,
              skillsByPlayer: nextSkills,
              pendingOvertime: true,
              skillUsedThisTurn: true,
              lastDangerCue: null,
              skillLog: [
                ...(state.skillLog ?? []),
                {
                  id: logId,
                  playerId: context.playerId,
                  skill: 'overtime',
                  summary,
                  createdAt: context.now
                }
              ]
            },
            toast: { level: 'warn', message: summary }
          };
        }

        if (card.type === 'dodge') {
          const nextIdx = nextTurnIndex(state.turnOrder, turn.baseIndex, context.players, dir);
          const nextPlayerName =
            context.players.find((p) => p.id === state.turnOrder[nextIdx])?.name ?? '下一位';
          const summary = `${actorName} 使用了【免战】跳过本回合，直接轮到 ${nextPlayerName} 报数`;
          return {
            state: {
              ...state,
              skillsByPlayer: nextSkills,
              currentTurnIndex: nextIdx,
              borrowedTurnPlayerId: null,
              extraGuessesRemaining: 0,
              skillUsedThisTurn: true,
              lastDangerCue: null,
              sealedPlayerIds: (state.sealedPlayerIds ?? []).filter(
                (id) => id !== context.playerId
              ),
              silencedPlayerIds: !turn.isBorrowed
                ? (state.silencedPlayerIds ?? []).filter((id) => id !== context.playerId)
                : (state.silencedPlayerIds ?? []),
              turnSeq: (state.turnSeq ?? 0) + 1,
              turnEndsAt: resolveTurnDeadline(state.turnTimeLimitMs ?? 0, context.now),
              skillLog: [
                ...(state.skillLog ?? []),
                {
                  id: logId,
                  playerId: context.playerId,
                  skill: 'dodge',
                  summary,
                  createdAt: context.now
                }
              ]
            },
            toast: { level: 'info', message: summary }
          };
        }

        // seal
        const nextSealed = Array.from(new Set([...(state.sealedPlayerIds ?? []), targetId]));
        const summary = `${actorName} 对 ${targetName} 使用了【封印】，目标下回合不能报边界数`;
        return {
          state: {
            ...state,
            skillsByPlayer: nextSkills,
            sealedPlayerIds: nextSealed,
            skillUsedThisTurn: true,
            lastDangerCue: null,
            skillLog: [
              ...(state.skillLog ?? []),
              {
                id: logId,
                playerId: context.playerId,
                skill: 'seal',
                targetPlayerId: targetId,
                summary,
                createdAt: context.now
              }
            ]
          },
          toast: { level: 'info', message: summary }
        };
      }

      case 'guess': {
        const turn = getActiveTurn(state, context.players);

        if (state.strictTurnOrder && turn.playerId && turn.playerId !== context.playerId) {
          const currentName =
            context.players.find((p) => p.id === turn.playerId)?.name ?? '当前玩家';
          return {
            state,
            toast: { level: 'warn', message: `现在轮到 ${currentName} 报数` }
          };
        }

        const rawVal =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { value?: unknown }).value
            : undefined;
        const guess = typeof rawVal === 'number' && Number.isFinite(rawVal) ? rawVal : Number.NaN;

        const bounds = getLegalGuessBounds(state, context.playerId);
        if (!Number.isInteger(guess) || guess < bounds.min || guess > bounds.max) {
          const msg = bounds.sealedActive
            ? `你本回合被封印边界，请报 ${bounds.min} 到 ${bounds.max} 之间的整数`
            : `请报 ${state.minBound} 到 ${state.maxBound} 之间的整数`;
          return {
            state,
            toast: { level: 'warn', message: msg }
          };
        }
        if ((state.excludedNumbers ?? []).includes(guess)) {
          return {
            state,
            toast: { level: 'warn', message: `数字 ${guess} 已在前段排雷中公开，不可重复报数` }
          };
        }

        return applyResolvedGuess(
          state,
          context.playerId,
          guess,
          context.players,
          context.now,
          false
        );
      }

      case 'timeout-turn': {
        if (state.stage !== 'playing' || (state.turnTimeLimitMs ?? 0) <= 0) {
          return { state };
        }
        const payload =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as {
                startedAt?: unknown;
                turnSeq?: unknown;
                deadline?: unknown;
                onlinePlayerIds?: unknown;
              })
            : undefined;
        if (payload?.startedAt !== undefined && payload.startedAt !== state.startedAt) {
          return { state };
        }
        if (payload?.turnSeq !== undefined && payload.turnSeq !== (state.turnSeq ?? 0)) {
          return { state };
        }
        if (payload?.deadline !== undefined && payload.deadline !== state.turnEndsAt) {
          return { state };
        }

        const turn = getActiveTurn(state, context.players);
        const actorId = turn.playerId ?? context.players[0]?.id ?? context.playerId;

        const onlineIds = Array.isArray(payload?.onlinePlayerIds)
          ? payload.onlinePlayerIds.filter((id): id is string => typeof id === 'string')
          : null;
        if (onlineIds && onlineIds.length > 0 && !onlineIds.includes(actorId)) {
          const onlinePlayers = context.players.filter((p) => onlineIds.includes(p.id));
          if (onlinePlayers.length > 0) {
            const nextIdx = nextTurnIndex(state.turnOrder, turn.baseIndex, onlinePlayers, dir);
            const skippedName = context.players.find((p) => p.id === actorId)?.name ?? '离线玩家';
            const nextSealed = (state.sealedPlayerIds ?? []).filter((id) => id !== actorId);
            const nextSilenced = !turn.isBorrowed
              ? (state.silencedPlayerIds ?? []).filter((id) => id !== actorId)
              : (state.silencedPlayerIds ?? []);
            return {
              state: {
                ...state,
                currentTurnIndex: nextIdx,
                borrowedTurnPlayerId: null,
                extraGuessesRemaining: 0,
                pendingReverse: false,
                pendingOvertime: false,
                skillUsedThisTurn: false,
                sealedPlayerIds: nextSealed,
                silencedPlayerIds: nextSilenced,
                turnSeq: (state.turnSeq ?? 0) + 1,
                turnEndsAt: resolveTurnDeadline(state.turnTimeLimitMs ?? 0, context.now)
              },
              toast: { level: 'info', message: `${skippedName} 当前离线，已自动跳过本回合` }
            };
          }
        }

        const candidates = getLegalCandidates(state, actorId);
        if (candidates.length === 0) {
          return { state };
        }
        const picked = candidates[Math.floor(Math.random() * candidates.length)]!;
        return applyResolvedGuess(state, actorId, picked, context.players, context.now, true);
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const turn = getActiveTurn(state);
    const currentTurnPlayerId = state.stage === 'playing' ? turn.playerId : null;
    const isMyTurn =
      state.stage === 'playing' && (!state.strictTurnOrder || currentTurnPlayerId === playerId);
    const bounds = getLegalGuessBounds(state, currentTurnPlayerId);
    const isSkills = state.playMode === 'skills';
    const excludedNumbers = state.excludedNumbers ?? [];
    const totalBombs = state.playMode === 'dual' ? 2 : 1;

    const skillCardHolders: Record<string, boolean> = {};
    if (isSkills) {
      for (const [pid, card] of Object.entries(state.skillsByPlayer ?? {})) {
        skillCardHolders[pid] = !card.used;
      }
    }

    return {
      kind: 'number-bomb',
      stage: state.stage,
      playMode: state.playMode ?? 'classic',
      initialMin: state.initialMin,
      initialMax: state.initialMax,
      minBound: state.minBound,
      maxBound: state.maxBound,
      legalMinBound: bounds.min,
      legalMaxBound: bounds.max,
      remainingCount: countRemainingCandidates(state.minBound, state.maxBound, excludedNumbers),
      revealedBomb: state.stage !== 'playing' ? getActiveBomb(state) : null,
      revealedBombs: state.revealedBombs ?? (state.stage !== 'playing' ? [state.secretBomb] : []),
      activeBombIndex: state.activeBombIndex ?? 0,
      totalBombs,
      excludedNumbers,
      firstHit: state.firstHit ?? null,
      turnTimeLimitMs: state.turnTimeLimitMs ?? 0,
      turnEndsAt: state.stage === 'playing' ? (state.turnEndsAt ?? null) : null,
      turnOrder: state.turnOrder,
      turnDirection: state.turnDirection ?? 1,
      currentTurnPlayerId,
      borrowedTurnPlayerId: state.borrowedTurnPlayerId ?? null,
      extraGuessesRemaining: state.extraGuessesRemaining ?? 0,
      isMyTurn,
      strictTurnOrder: state.strictTurnOrder,
      mySkill: isSkills ? (state.skillsByPlayer?.[playerId] ?? null) : null,
      mySafeHints: isSkills
        ? (state.peekedHintsByPlayer?.[playerId] ?? []).filter(
            (n) =>
              n >= state.minBound &&
              n <= state.maxBound &&
              !(state.excludedNumbers ?? []).includes(n)
          )
        : [],
      skillAvailability: isSkills ? evaluateSkillAvailability(state, playerId) : null,
      skillCardHolders,
      isCurrentTurnSealed: bounds.sealedActive,
      isCurrentTurnSilenced:
        isSkills &&
        Boolean(currentTurnPlayerId) &&
        !turn.isBorrowed &&
        (state.silencedPlayerIds ?? []).includes(currentTurnPlayerId!),
      skillLog: isSkills ? (state.skillLog ?? []) : [],
      history: state.history,
      loserPlayerId: state.loserPlayerId,
      punishment: state.punishment,
      usePenaltyPool: state.usePenaltyPool ?? false,
      penaltyNonAlcohol: state.penaltyNonAlcohol ?? false,
      activePenalty: state.activePenalty ?? null,
      lastDangerCue: state.lastDangerCue ?? null,
      startedAt: state.startedAt,
      ...(state.endedAt !== undefined ? { endedAt: state.endedAt } : {})
    };
  },

  extractRecordSummary(state, players) {
    if (state.stage !== 'exploded') {
      return null;
    }

    const finalBomb = getActiveBomb(state);
    const loser = state.loserPlayerId
      ? players.find((p) => p.id === state.loserPlayerId)
      : undefined;

    const winnerSummary = loser
      ? `${loser.name} 踩中炸弹（${finalBomb}）`
      : `炸弹 ${finalBomb} 引爆`;

    const playerRows = players.map((p) => {
      const isLoser = state.loserPlayerId === p.id;
      const hitFirst = state.firstHit?.playerId === p.id;
      const guessCount = state.history.filter((h) => h.playerId === p.id).length;
      return {
        playerSeatId: p.id,
        roleLabel: isLoser ? '踩雷者' : hitFirst ? '首雷受罚' : '幸存者',
        score: null,
        isWinner: !isLoser,
        detail: { guessCount }
      };
    });

    const bombLabel =
      state.playMode === 'dual' && state.secretBombs?.length >= 2
        ? `双炸弹 ${state.secretBombs[0]} / ${state.secretBombs[1]}`
        : `炸弹 ${finalBomb}`;

    return {
      winnerSummary,
      topicSummary: `区间 ${state.initialMin}~${state.initialMax} · ${bombLabel} · 共猜 ${state.history.length} 次`,
      result: {
        playMode: state.playMode ?? 'classic',
        initialMin: state.initialMin,
        initialMax: state.initialMax,
        secretBomb: finalBomb,
        ...(state.playMode === 'dual'
          ? {
              secretBombs: state.secretBombs,
              firstHit: state.firstHit
            }
          : {}),
        guessCount: state.history.length,
        loserPlayerId: state.loserPlayerId,
        // 房主自定义私密惩罚不写入公开战报
        punishment: state.activePenalty?.isCustom ? '房主自定义惩罚' : state.punishment
      },
      players: playerRows
    };
  }
};
