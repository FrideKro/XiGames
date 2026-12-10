import { z } from 'zod';
import type {
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';
import {
  duoBoundaryTagSchema,
  duoSceneSchema,
  duoTemperatureSchema,
  filterByDuoSceneAndBoundaries,
  type DuoBoundaryTag,
  type DuoScene,
  type DuoTemperature
} from '../shared/duoIntimate.js';

export const dareLadderPlayModeSchema = z.enum(['auto', 'split', 'online']);
export type DareLadderPlayMode = z.infer<typeof dareLadderPlayModeSchema>;

export const dareLadderSubModeSchema = z.enum(['turn-push', 'blind-bid']);
export type DareLadderSubMode = z.infer<typeof dareLadderSubModeSchema>;

export const dareLadderConfigSchema = z.object({
  playMode: dareLadderPlayModeSchema.default('auto'),
  subMode: dareLadderSubModeSchema.default('turn-push'),
  scene: duoSceneSchema.default('offline'),
  maxTemperature: duoTemperatureSchema.default('spicy'),
  targetRounds: z.number().int().min(2).max(8).default(5),
  initialChips: z.number().int().min(2).max(8).default(4)
});

export type DareLadderConfig = z.infer<typeof dareLadderConfigSchema>;
export type DareLadderResolvedPlayMode = 'split' | 'online';
export type DareLadderSeatId = 'bottom' | 'top';
export type DareLadderStage = 'consent' | 'playing' | 'execute' | 'finished';

export interface DareLadderSeat {
  seatId: DareLadderSeatId;
  playerId: string;
  name: string;
  avatar: string;
}

export interface DareLadderRung {
  level: 1 | 2 | 3 | 4 | 5;
  label: string;
  task: string;
}

export interface DareLadderDeckCard {
  id: string;
  scene: DuoScene;
  temperature: DuoTemperature;
  title: string;
  subtitle: string;
  rungs: readonly [DareLadderRung, DareLadderRung, DareLadderRung, DareLadderRung, DareLadderRung];
  boundaryTags?: DuoBoundaryTag[];
}

export interface DareLadderRoundOutcome {
  roundNumber: number;
  ladderTitle: string;
  finalLevel: 1 | 2 | 3 | 4 | 5;
  finalTask: string;
  backedDownSeat: DareLadderSeatId | null;
  peakReached: boolean;
  blindBids: Record<DareLadderSeatId, number | null> | null;
  chipTransferText: string;
  skipped: boolean;
}

export interface DareLadderState {
  config: DareLadderConfig;
  playMode: DareLadderResolvedPlayMode;
  stage: DareLadderStage;
  seats: Record<DareLadderSeatId, DareLadderSeat>;
  consentConfirmed: Record<DareLadderSeatId, boolean>;
  privateBoundaries: Record<DareLadderSeatId, DuoBoundaryTag[]>;
  chips: Record<DareLadderSeatId, number>;
  peaksReachedCount: number;
  roundNumber: number;
  deck: DareLadderDeckCard[];
  currentLadderIndex: number;
  /** turn-push 模式下当前已推到的阶数 (1..5) 与当前行动席位 */
  currentLevel: 1 | 2 | 3 | 4 | 5;
  activeTurnSeat: DareLadderSeatId;
  /** blind-bid 模式下双方盲选的最高阶数 (1..5) */
  blindBids: Record<DareLadderSeatId, number | null>;
  lastOutcome: DareLadderRoundOutcome | null;
  history: DareLadderRoundOutcome[];
  rngSeed: number;
  startedAt: number;
  updatedAt: number;
}

export interface DareLadderClientState {
  kind: 'dare-ladder';
  config: DareLadderConfig;
  playMode: DareLadderResolvedPlayMode;
  stage: DareLadderStage;
  selfSeat: DareLadderSeatId | null;
  seats: Record<DareLadderSeatId, DareLadderSeat>;
  consentConfirmed: Record<DareLadderSeatId, boolean>;
  myBoundaries: DuoBoundaryTag[];
  mergedBoundaryCount: number;
  chips: Record<DareLadderSeatId, number>;
  peaksReachedCount: number;
  roundNumber: number;
  targetRounds: number;
  currentLadder: DareLadderDeckCard;
  currentLevel: 1 | 2 | 3 | 4 | 5;
  activeTurnSeat: DareLadderSeatId;
  /** 暗标模式：未揭晓前只暴露是否已提交与自己的出价，不泄露对方出价 */
  blindBidSubmitted: Record<DareLadderSeatId, boolean>;
  myBlindBid: number | null;
  lastOutcome: DareLadderRoundOutcome | null;
  history: DareLadderRoundOutcome[];
  winnerSeat: DareLadderSeatId | 'draw' | null;
  startedAt: number;
  updatedAt: number;
}

export type DareLadderAction =
  | {
      type: 'toggle-boundary';
      payload: { seatId?: DareLadderSeatId; tag: DuoBoundaryTag };
    }
  | {
      type: 'confirm-consent';
      payload?: { seatId?: DareLadderSeatId };
    }
  | {
      type: 'push-up';
      payload?: { seatId?: DareLadderSeatId };
    }
  | {
      type: 'back-down';
      payload?: { seatId?: DareLadderSeatId };
    }
  | {
      type: 'submit-blind-bid';
      payload: { seatId?: DareLadderSeatId; level: number };
    }
  | {
      type: 'complete-execution';
      payload?: Record<string, never>;
    }
  | {
      type: 'soft-skip';
      payload?: Record<string, never>;
    }
  | {
      type: 'finish-session';
      payload?: Record<string, never>;
    };

const TEMP_RANK: Record<DuoTemperature, number> = {
  sweet: 1,
  flirt: 2,
  spicy: 3,
  intimate: 4
};

export const BUILTIN_DARE_LADDERS: readonly DareLadderDeckCard[] = [
  // ===== 线下挑战梯 =====
  {
    id: 'lad-off-01',
    scene: 'offline',
    temperature: 'spicy',
    title: '距离归零 · 五阶贴近梯',
    subtitle: '从指尖轻触一路逼近到呼吸交错，谁先退半步谁交筹码',
    rungs: [
      { level: 1, label: '1 阶 · 轻触', task: '十指相扣 10 秒，用拇指轻轻摩挲对方手背' },
      { level: 2, label: '2 阶 · 靠近', task: '额头相抵对视 10 秒，不许说话也不许笑场' },
      { level: 3, label: '3 阶 · 轻吻', task: '在对方手背或脸颊落下一个停顿 2 秒的轻吻' },
      { level: 4, label: '4 阶 · 耳语', task: '贴着耳朵用气音说一句平时不好意思直说的真心话' },
      { level: 5, label: '5 阶 · 顶峰', task: '闭眼 20 秒，在安全边界内完全交给对方自由引导' }
    ],
    boundaryTags: ['kissing']
  },
  {
    id: 'lad-off-02',
    scene: 'offline',
    temperature: 'flirt',
    title: '微醺心跳 · 眼神与呼吸梯',
    subtitle: '零肢体越界，却把克制与拉扯推向极致',
    rungs: [
      { level: 1, label: '1 阶 · 夸夸', task: '盯着对方眼睛认真夸赞 1 个你最着迷的细节' },
      { level: 2, label: '2 阶 · 掌心', task: '把手心贴在对方手腕内侧，感受彼此的脉搏 15 秒' },
      { level: 3, label: '3 阶 · 一拳', task: '坐近到一拳距离，轮流说一句让对方心跳加快的直球' },
      { level: 4, label: '4 阶 · 慢描', task: '用指尖缓慢沿着对方指节与下颌轮廓轻划 15 秒' },
      { level: 5, label: '5 阶 · 拥抱', task: '相拥 30 秒不说话，结束后贴耳说出此刻最想做的事' }
    ]
  },
  {
    id: 'lad-off-03',
    scene: 'offline',
    temperature: 'intimate',
    title: '深夜越界 · 感官失守梯',
    subtitle: '亲密情侣专属高能阶梯，每推一阶都直击敏感带',
    rungs: [
      { level: 1, label: '1 阶 · 揽腰', task: '把对方轻轻拉进怀里，掌心停留在腰侧 15 秒' },
      { level: 2, label: '2 阶 · 颈侧', task: '凑近颈侧缓慢呼吸 10 秒，不许马上碰触制造悬念' },
      { level: 3, label: '3 阶 · 锁骨', task: '用指尖或唇部轻触锁骨边缘 10 秒并观察对方反应' },
      { level: 4, label: '4 阶 · 反差', task: '在耳垂边轻轻一碰后立刻换成温柔轻抚 15 秒' },
      {
        level: 5,
        label: '5 阶 · 兑现',
        task: '双方同步进入 30 秒无声亲密时刻，由今晚胆大者主导节奏'
      }
    ],
    boundaryTags: ['kissing', 'tease_bite']
  },
  {
    id: 'lad-off-04',
    scene: 'offline',
    temperature: 'sweet',
    title: '甜宠破冰 · 心动升温梯',
    subtitle: '温柔好入口，适合暧昧初期把氛围悄悄点亮',
    rungs: [
      { level: 1, label: '1 阶 · 碰杯', task: '互相看着对方喝一口水或饮品，顺便夸一句今晚的穿搭' },
      { level: 2, label: '2 阶 · 靠肩', task: '靠在对方肩头安静待 15 秒，不许看手机' },
      {
        level: 3,
        label: '3 阶 · 专属称呼',
        task: '当面用最温柔的语气叫一声平时不太好意思叫的称呼'
      },
      { level: 4, label: '4 阶 · 坦白', task: '说出你第一次对眼前这个人产生心动念头的具体瞬间' },
      { level: 5, label: '5 阶 · 约定', task: '拉钩约定一个下周必须两个人一起完成的微醺小计划' }
    ]
  },

  // ===== 线上连麦挑战梯 =====
  {
    id: 'lad-on-01',
    scene: 'online',
    temperature: 'flirt',
    title: '深夜声控 · 连麦破防梯',
    subtitle: '只靠声音与停顿，把耳机里的温度一路推到顶点',
    rungs: [
      { level: 1, label: '1 阶 · 夸声', task: '认真夸一句对方今晚在耳机里的声音最迷人的地方' },
      { level: 2, label: '2 阶 · 称呼', task: '贴近麦克风用最温柔的语调叫一声专属称呼' },
      { level: 3, label: '3 阶 · 气音', task: '压低音量用气音念一句让人脸红的直球情话，不许笑场' },
      {
        level: 4,
        label: '4 阶 · 画面',
        task: '用 20 秒细细形容下次见面推开门后你最想做的第一件事'
      },
      {
        level: 5,
        label: '5 阶 · 共振',
        task: '双方闭眼同步贴麦深呼吸 20 秒，最后同时说一句此刻最想念的话'
      }
    ]
  },
  {
    id: 'lad-on-02',
    scene: 'online',
    temperature: 'spicy',
    title: '异地微醺 · 坦白与氛围梯',
    subtitle: '从直球真心话到微光氛围留念，敢不敢一起推到第 5 阶',
    rungs: [
      { level: 1, label: '1 阶 · 试探', task: '坦白你今天有几次突然想起对方，最强烈是哪一刻' },
      { level: 2, label: '2 阶 · 吃醋', task: '承认一件你其实很在意、但嘴硬没说出口的小醋意' },
      { level: 3, label: '3 阶 · 秘密', task: '分享一个平时没告诉过对方的心动敏感点或偏好' },
      { level: 4, label: '4 阶 · 语音', task: '发送一条 10 秒只给对方听的专属低语晚安语音' },
      {
        level: 5,
        label: '5 阶 · 氛围照',
        task: '拍一张只露锁骨/手腕或暖光剪影的微醺氛围照发给对方'
      }
    ],
    boundaryTags: ['media']
  },
  {
    id: 'lad-on-03',
    scene: 'both',
    temperature: 'spicy',
    title: '心跳直球 · 角色推拉梯',
    subtitle: '线上线下通用，靠台词张力步步紧逼',
    rungs: [
      { level: 1, label: '1 阶 · 眼神/语气', task: '用极其笃定的语气说「今晚你逃不掉了」' },
      { level: 2, label: '2 阶 · 追问', task: '连续抛出两个让对方无法敷衍的暧昧二选一问题' },
      {
        level: 3,
        label: '3 阶 · 反差',
        task: '切换成平时反差最大的语调，撒娇或强势要求对方夸你 15 秒'
      },
      { level: 4, label: '4 阶 · 坦白局', task: '诚实说出你心底里对我们之间最有期待的一个画面' },
      {
        level: 5,
        label: '5 阶 · 指令权',
        task: '双方互赠一张「下次见面 5 分钟听话指令券」并当场约定暗号'
      }
    ],
    boundaryTags: ['roleplay']
  }
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function nextSeed(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

function shuffleWithSeed<T>(items: readonly T[], initialSeed: number): { list: T[]; seed: number } {
  const arr = [...items];
  let seed = initialSeed >>> 0;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = nextSeed(seed);
    const j = seed % (i + 1);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return { list: arr, seed };
}

function otherSeat(seat: DareLadderSeatId): DareLadderSeatId {
  return seat === 'bottom' ? 'top' : 'bottom';
}

function resolvePlayMode(
  requested: DareLadderPlayMode,
  playerCount: number
): DareLadderResolvedPlayMode {
  if (requested === 'split') return 'split';
  if (requested === 'online') return playerCount >= 2 ? 'online' : 'split';
  return playerCount >= 2 ? 'online' : 'split';
}

function buildSeats(players: GamePlayerSeed[]): Record<DareLadderSeatId, DareLadderSeat> {
  const p1 = players[0] ?? { id: 'local-bottom', name: '玩家 A', avatar: '🦊', isAdmin: true };
  const p2 = players[1] ?? { id: 'local-top', name: '另一半', avatar: '🌙', isAdmin: false };
  return {
    bottom: { seatId: 'bottom', playerId: p1.id, name: p1.name, avatar: p1.avatar },
    top: { seatId: 'top', playerId: p2.id, name: p2.name, avatar: p2.avatar }
  };
}

function resolveSeatForActor(
  state: DareLadderState,
  playerId: string,
  requestedSeat?: DareLadderSeatId
): DareLadderSeatId | null {
  if (state.playMode === 'online') {
    if (state.seats.bottom.playerId === playerId) return 'bottom';
    if (state.seats.top.playerId === playerId) return 'top';
    return null;
  }
  if (requestedSeat === 'bottom' || requestedSeat === 'top') return requestedSeat;
  if (state.seats.top.playerId === playerId) return 'top';
  return 'bottom';
}

function getMergedBoundaries(state: DareLadderState): DuoBoundaryTag[] {
  return Array.from(new Set([...state.privateBoundaries.bottom, ...state.privateBoundaries.top]));
}

function buildLadderDeck(
  config: DareLadderConfig,
  blocked: readonly DuoBoundaryTag[],
  seed: number
): { deck: DareLadderDeckCard[]; seed: number } {
  const maxRank = TEMP_RANK[config.maxTemperature];
  let pool = filterByDuoSceneAndBoundaries(BUILTIN_DARE_LADDERS, config.scene, blocked).filter(
    (card) => TEMP_RANK[card.temperature] <= maxRank
  );
  if (pool.length === 0) {
    pool = filterByDuoSceneAndBoundaries(BUILTIN_DARE_LADDERS, config.scene, blocked);
  }
  if (pool.length === 0) {
    pool = filterByDuoSceneAndBoundaries(BUILTIN_DARE_LADDERS, 'both', blocked);
  }
  if (pool.length === 0) {
    pool = [...BUILTIN_DARE_LADDERS];
  }
  const shuffled = shuffleWithSeed(pool, seed);
  return { deck: shuffled.list, seed: shuffled.seed };
}

function clampLevel(n: number): 1 | 2 | 3 | 4 | 5 {
  if (n <= 1) return 1;
  if (n === 2) return 2;
  if (n === 3) return 3;
  if (n === 4) return 4;
  return 5;
}

function computeWinner(chips: Record<DareLadderSeatId, number>): DareLadderSeatId | 'draw' {
  if (chips.bottom > chips.top) return 'bottom';
  if (chips.top > chips.bottom) return 'top';
  return 'draw';
}

const configFields: GameConfigField[] = [
  {
    key: 'playMode',
    label: '游玩方式',
    description: '自动模式：1 人房同屏/180° 分屏操作，2 人房双端实时同步',
    type: 'select',
    options: [
      { label: '智能匹配（推荐）', value: 'auto' },
      { label: '单机同屏 / 180° 分屏', value: 'split' },
      { label: '双端联机实时同步', value: 'online' }
    ]
  },
  {
    key: 'subMode',
    label: '博弈子模式',
    description: '交替推进为轮流把刻度推高 +1 阶；暗标最高阶为同时盲选自己敢接受的最高阶数',
    type: 'select',
    options: [
      { label: '交替推进（胆小鬼步步紧逼）', value: 'turn-push' },
      { label: '暗标最高阶（同时盲选比胆量）', value: 'blind-bid' }
    ]
  },
  {
    key: 'scene',
    label: '互动场景',
    description: '线下包含贴近与感官阶梯；线上连麦切换为声控、直球与氛围照阶梯',
    type: 'select',
    options: [
      { label: '面对面贴贴（线下阶梯）', value: 'offline' },
      { label: '线上连麦（声控/图文阶梯）', value: 'online' },
      { label: '智能通用（混合阶梯）', value: 'both' }
    ]
  },
  {
    key: 'maxTemperature',
    label: '最高关系温度',
    description: '过滤超过该温度档位的高能阶梯，保持在双方舒适边界内',
    type: 'select',
    options: [
      { label: '微甜破冰', value: 'sweet' },
      { label: '推拉调情', value: 'flirt' },
      { label: '热辣挑逗', value: 'spicy' },
      { label: '深夜两性', value: 'intimate' }
    ]
  },
  {
    key: 'targetRounds',
    label: '本局阶梯轮数',
    description: '每轮翻出一套全新 5 阶渐进挑战梯',
    type: 'number',
    min: 2,
    max: 8,
    step: 1
  },
  {
    key: 'initialChips',
    label: '初始特权筹码',
    description: '退缩认怂方需向胆大方支付 1 枚特权筹码，推到第 5 阶触发双人高能兑现',
    type: 'number',
    min: 2,
    max: 8,
    step: 1
  }
];

const meta: GameMeta = {
  id: 'dare-ladder',
  name: '寸步不让',
  category: 'party',
  tagline: '5 阶渐进胆小鬼博弈，退缩交筹码、顶峰双人兑现',
  description:
    '每轮翻出一套 5 阶亲密渐进挑战梯，支持交替推进与暗标最高阶两种玩法；先退缩者支付筹码并兑现当前阶，共同推到第 5 阶触发双人高能兑现',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '10-15 分钟',
  tags: ['双人', '胆小鬼博弈', '5阶升温'],
  aiPowered: false,
  status: 'ready'
};

export const dareLadderModule: GameModule<
  DareLadderConfig,
  DareLadderState,
  DareLadderClientState,
  DareLadderAction
> = {
  meta,
  configSchema: dareLadderConfigSchema,
  defaultConfig: dareLadderConfigSchema.parse({}),
  configFields,

  createInitialState({ players, config, now }) {
    const parsedConfig = dareLadderConfigSchema.parse(config);
    const playMode = resolvePlayMode(parsedConfig.playMode, players.length);
    const seats = buildSeats(players);
    const initSeed = hashString(
      `dare-ladder:${now}:${seats.bottom.playerId}:${seats.top.playerId}:${parsedConfig.scene}`
    );
    const built = buildLadderDeck(parsedConfig, [], initSeed);

    return {
      config: parsedConfig,
      playMode,
      stage: 'consent',
      seats,
      consentConfirmed: { bottom: false, top: false },
      privateBoundaries: { bottom: [], top: [] },
      chips: {
        bottom: parsedConfig.initialChips,
        top: parsedConfig.initialChips
      },
      peaksReachedCount: 0,
      roundNumber: 1,
      deck: built.deck,
      currentLadderIndex: 0,
      currentLevel: 1,
      activeTurnSeat: 'bottom',
      blindBids: { bottom: null, top: null },
      lastOutcome: null,
      history: [],
      rngSeed: built.seed,
      startedAt: now,
      updatedAt: now
    };
  },

  reduce(state, action, context) {
    const currentLadder = state.deck[state.currentLadderIndex % state.deck.length]!;

    switch (action.type) {
      case 'toggle-boundary': {
        if (state.stage !== 'consent') return { state };
        const parsed = duoBoundaryTagSchema.safeParse(action.payload?.tag);
        if (!parsed.success) return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };

        const current = state.privateBoundaries[seatId];
        const nextList = current.includes(parsed.data)
          ? current.filter((t) => t !== parsed.data)
          : [...current, parsed.data];

        return {
          state: {
            ...state,
            privateBoundaries: {
              ...state.privateBoundaries,
              [seatId]: nextList
            },
            updatedAt: context.now
          }
        };
      }

      case 'confirm-consent': {
        if (state.stage !== 'consent') return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };

        const nextConfirmed = {
          ...state.consentConfirmed,
          [seatId]: true
        };
        if (state.playMode === 'split' && !action.payload?.seatId) {
          nextConfirmed.bottom = true;
          nextConfirmed.top = true;
        }
        if (!nextConfirmed.bottom || !nextConfirmed.top) {
          return {
            state: {
              ...state,
              consentConfirmed: nextConfirmed,
              updatedAt: context.now
            },
            toast: {
              level: 'info',
              message: `${state.seats[seatId].name} 已确认共识，等待另一方完成`
            }
          };
        }

        const merged = getMergedBoundaries(state);
        const rebuilt = buildLadderDeck(state.config, merged, state.rngSeed);

        return {
          state: {
            ...state,
            consentConfirmed: nextConfirmed,
            deck: rebuilt.deck,
            currentLadderIndex: 0,
            rngSeed: rebuilt.seed,
            stage: 'playing',
            currentLevel: 1,
            blindBids: { bottom: null, top: null },
            updatedAt: context.now
          },
          toast: {
            level: 'success',
            message: '双人共识达成，第 1 套 5 阶挑战梯已翻开'
          }
        };
      }

      case 'push-up': {
        if (state.stage !== 'playing' || state.config.subMode !== 'turn-push') return { state };
        const actor = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (state.playMode === 'online' && actor !== state.activeTurnSeat && !context.isAdmin) {
          return {
            state,
            toast: {
              level: 'warn',
              message: `当前轮到 ${state.seats[state.activeTurnSeat].name} 决定推进或停步`
            }
          };
        }

        const nextLevel = clampLevel(state.currentLevel + 1);
        if (nextLevel === 5) {
          const rung = currentLadder.rungs[4];
          const outcome: DareLadderRoundOutcome = {
            roundNumber: state.roundNumber,
            ladderTitle: currentLadder.title,
            finalLevel: 5,
            finalTask: rung.task,
            backedDownSeat: null,
            peakReached: true,
            blindBids: null,
            chipTransferText: '寸步不让登顶第 5 阶！触发双人高能兑现，双方各获 +1 筹码',
            skipped: false
          };
          return {
            state: {
              ...state,
              stage: 'execute',
              currentLevel: 5,
              chips: {
                bottom: state.chips.bottom + 1,
                top: state.chips.top + 1
              },
              peaksReachedCount: state.peaksReachedCount + 1,
              lastOutcome: outcome,
              history: [...state.history, outcome],
              updatedAt: context.now
            },
            toast: {
              level: 'success',
              message: '双双寸步不让登顶第 5 阶！触发双人高能兑现'
            }
          };
        }

        return {
          state: {
            ...state,
            currentLevel: nextLevel,
            activeTurnSeat: otherSeat(state.activeTurnSeat),
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message: `刻度已推升至第 ${nextLevel} 阶，轮到 ${state.seats[otherSeat(state.activeTurnSeat)].name}`
          }
        };
      }

      case 'back-down': {
        if (state.stage !== 'playing' || state.config.subMode !== 'turn-push') return { state };
        const actor = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (state.playMode === 'online' && actor !== state.activeTurnSeat && !context.isAdmin) {
          return {
            state,
            toast: {
              level: 'warn',
              message: `当前轮到 ${state.seats[state.activeTurnSeat].name} 做决定`
            }
          };
        }

        const loserSeat = state.activeTurnSeat;
        const winnerSeat = otherSeat(loserSeat);
        const transfer = state.chips[loserSeat] > 0 ? 1 : 0;
        const nextChips = {
          ...state.chips,
          [loserSeat]: state.chips[loserSeat] - transfer,
          [winnerSeat]: state.chips[winnerSeat] + transfer
        };

        const rung = currentLadder.rungs[state.currentLevel - 1]!;
        const outcome: DareLadderRoundOutcome = {
          roundNumber: state.roundNumber,
          ladderTitle: currentLadder.title,
          finalLevel: state.currentLevel,
          finalTask: rung.task,
          backedDownSeat: loserSeat,
          peakReached: false,
          blindBids: null,
          chipTransferText:
            transfer > 0
              ? `${state.seats[loserSeat].name} 停在第 ${state.currentLevel} 阶，向 ${state.seats[winnerSeat].name} 支付 1 枚特权筹码`
              : `${state.seats[loserSeat].name} 停在第 ${state.currentLevel} 阶（筹码已空，免付继续兑现）`,
          skipped: false
        };

        return {
          state: {
            ...state,
            stage: 'execute',
            chips: nextChips,
            lastOutcome: outcome,
            history: [...state.history, outcome],
            updatedAt: context.now
          },
          toast: { level: 'info', message: outcome.chipTransferText }
        };
      }

      case 'submit-blind-bid': {
        if (state.stage !== 'playing' || state.config.subMode !== 'blind-bid') return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };
        const level = clampLevel(Math.round(action.payload.level));

        const nextBids = {
          ...state.blindBids,
          [seatId]: level
        };

        if (nextBids.bottom === null || nextBids.top === null) {
          return {
            state: {
              ...state,
              blindBids: nextBids,
              updatedAt: context.now
            },
            toast: {
              level: 'info',
              message: `${state.seats[seatId].name} 已锁定暗标阶数`
            }
          };
        }

        // 双方都已提交暗标，揭晓结果
        const bidBottom = nextBids.bottom;
        const bidTop = nextBids.top;
        const finalLevel = clampLevel(Math.min(bidBottom, bidTop));
        const rung = currentLadder.rungs[finalLevel - 1]!;

        let nextChips = { ...state.chips };
        let backedDownSeat: DareLadderSeatId | null = null;
        let peakReached = false;
        let chipTransferText: string;

        if (bidBottom === 5 && bidTop === 5) {
          peakReached = true;
          nextChips = {
            bottom: state.chips.bottom + 1,
            top: state.chips.top + 1
          };
          chipTransferText = '双方同时暗标第 5 阶！触发双人高能兑现，各获 +1 筹码';
        } else if (bidBottom === bidTop) {
          chipTransferText = `双方默契同标第 ${finalLevel} 阶，互不扣筹码，共同兑现`;
        } else {
          backedDownSeat = bidBottom < bidTop ? 'bottom' : 'top';
          const boldSeat = otherSeat(backedDownSeat);
          const transfer = state.chips[backedDownSeat] > 0 ? 1 : 0;
          nextChips = {
            ...state.chips,
            [backedDownSeat]: state.chips[backedDownSeat] - transfer,
            [boldSeat]: state.chips[boldSeat] + transfer
          };
          chipTransferText =
            transfer > 0
              ? `${state.seats[backedDownSeat].name} 暗标更保守（${Math.min(bidBottom, bidTop)} vs ${Math.max(bidBottom, bidTop)}），向 ${state.seats[boldSeat].name} 支付 1 枚筹码`
              : `${state.seats[backedDownSeat].name} 暗标更保守，按第 ${finalLevel} 阶兑现`;
        }

        const outcome: DareLadderRoundOutcome = {
          roundNumber: state.roundNumber,
          ladderTitle: currentLadder.title,
          finalLevel,
          finalTask: rung.task,
          backedDownSeat,
          peakReached,
          blindBids: { bottom: bidBottom, top: bidTop },
          chipTransferText,
          skipped: false
        };

        return {
          state: {
            ...state,
            stage: 'execute',
            currentLevel: finalLevel,
            blindBids: nextBids,
            chips: nextChips,
            peaksReachedCount: state.peaksReachedCount + (peakReached ? 1 : 0),
            lastOutcome: outcome,
            history: [...state.history, outcome],
            updatedAt: context.now
          },
          toast: { level: 'success', message: chipTransferText }
        };
      }

      case 'soft-skip': {
        if (state.stage !== 'playing' && state.stage !== 'execute') return { state };
        if (state.stage === 'playing') {
          const outcome: DareLadderRoundOutcome = {
            roundNumber: state.roundNumber,
            ladderTitle: currentLadder.title,
            finalLevel: state.currentLevel,
            finalTask: '本轮温柔跳过',
            backedDownSeat: null,
            peakReached: false,
            blindBids: null,
            chipTransferText: '零压力跳过本套阶梯，互不扣筹码',
            skipped: true
          };
          return {
            state: {
              ...state,
              stage: 'execute',
              lastOutcome: outcome,
              history: [...state.history, outcome],
              updatedAt: context.now
            },
            toast: { level: 'info', message: '已温柔跳过本套阶梯' }
          };
        }
        // execute 阶段下直接进下一轮
        return dareLadderModule.reduce(state, { type: 'complete-execution' }, context);
      }

      case 'complete-execution': {
        if (state.stage !== 'execute') return { state };
        if (state.roundNumber >= state.config.targetRounds) {
          return {
            state: {
              ...state,
              stage: 'finished',
              updatedAt: context.now
            },
            ended: true
          };
        }

        return {
          state: {
            ...state,
            stage: 'playing',
            roundNumber: state.roundNumber + 1,
            currentLadderIndex: (state.currentLadderIndex + 1) % state.deck.length,
            currentLevel: 1,
            activeTurnSeat: otherSeat(state.activeTurnSeat),
            blindBids: { bottom: null, top: null },
            lastOutcome: null,
            updatedAt: context.now
          }
        };
      }

      case 'finish-session': {
        if (state.stage === 'consent' || state.stage === 'finished') return { state };
        return {
          state: {
            ...state,
            stage: 'finished',
            updatedAt: context.now
          },
          ended: true
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const isBottom = state.seats.bottom.playerId === playerId;
    const isTop = state.seats.top.playerId === playerId;
    const selfSeat: DareLadderSeatId | null =
      state.playMode === 'online'
        ? isBottom
          ? 'bottom'
          : isTop
            ? 'top'
            : null
        : isTop
          ? 'top'
          : isBottom
            ? 'bottom'
            : null;

    const myBoundaries = selfSeat ? [...state.privateBoundaries[selfSeat]] : [];
    const currentLadder = state.deck[state.currentLadderIndex % state.deck.length]!;

    // 暗标模式严格裁剪：仅返回自己已提交的阶数，不暴露对方出价
    const myBlindBid = selfSeat && state.stage === 'playing' ? state.blindBids[selfSeat] : null;

    return {
      kind: 'dare-ladder',
      config: state.config,
      playMode: state.playMode,
      stage: state.stage,
      selfSeat,
      seats: state.seats,
      consentConfirmed: state.consentConfirmed,
      myBoundaries,
      mergedBoundaryCount: getMergedBoundaries(state).length,
      chips: state.chips,
      peaksReachedCount: state.peaksReachedCount,
      roundNumber: state.roundNumber,
      targetRounds: state.config.targetRounds,
      currentLadder,
      currentLevel: state.currentLevel,
      activeTurnSeat: state.activeTurnSeat,
      blindBidSubmitted: {
        bottom: state.blindBids.bottom !== null,
        top: state.blindBids.top !== null
      },
      myBlindBid,
      lastOutcome: state.lastOutcome,
      history: state.history,
      winnerSeat: state.stage === 'finished' ? computeWinner(state.chips) : null,
      startedAt: state.startedAt,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    const winnerSeat = computeWinner(state.chips);
    const winnerName = winnerSeat === 'draw' ? '势均力敌' : state.seats[winnerSeat].name;

    return {
      winnerSummary:
        winnerSeat === 'draw'
          ? `双方胆量旗鼓相当（${state.chips.bottom} : ${state.chips.top} 筹码）`
          : `${winnerName} 筹码领先（${state.chips.bottom} : ${state.chips.top}）`,
      topicSummary: `完成 ${state.history.length} 套挑战梯 · 登顶第 5 阶 ${state.peaksReachedCount} 次`,
      result: {
        chipsBottom: state.chips.bottom,
        chipsTop: state.chips.top,
        winnerName,
        roundsPlayed: state.history.length,
        peaksReachedCount: state.peaksReachedCount,
        subMode: state.config.subMode,
        scene: state.config.scene
      },
      players: players.slice(0, 2).map((p, idx) => {
        const seat: DareLadderSeatId = idx === 0 ? 'bottom' : 'top';
        return {
          playerSeatId: p.id,
          roleLabel: seat === 'bottom' ? '先手推进' : '后手应战',
          score: state.chips[seat],
          isWinner: winnerSeat === seat
        };
      })
    };
  }
};
