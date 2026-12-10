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
  duoTemperatureSchema,
  getDuoTemperatureMeta,
  getNextDuoTemperature,
  type DuoBoundaryTag,
  type DuoTemperature
} from '../shared/duoIntimate.js';

export const sensoryDicePlayModeSchema = z.enum(['auto', 'shared', 'online']);
export type SensoryDicePlayMode = z.infer<typeof sensoryDicePlayModeSchema>;

export const sensoryDiceSceneSchema = z.enum(['offline', 'online']);
export type SensoryDiceScene = z.infer<typeof sensoryDiceSceneSchema>;

export const sensoryDiceConfigSchema = z.object({
  playMode: sensoryDicePlayModeSchema.default('auto'),
  scene: sensoryDiceSceneSchema.default('offline'),
  startTemperature: duoTemperatureSchema.default('sweet'),
  autoEscalate: z.boolean().default(true),
  targetRounds: z.number().int().min(4).max(12).default(8),
  enableConditionDice: z.boolean().default(true),
  tacticalChips: z.number().int().min(1).max(5).default(3)
});

export type SensoryDiceConfig = z.infer<typeof sensoryDiceConfigSchema>;
export type SensoryDiceResolvedPlayMode = 'shared' | 'online';
export type SensoryDiceSeatId = 'bottom' | 'top';
export type SensoryDiceStage = 'consent' | 'playing' | 'finished';
export type SensoryDiceTurnPhase = 'ready-to-roll' | 'rolled';
export type SensoryDieSlot = 'action' | 'target' | 'manner' | 'condition';
export type SensoryChipType = 'reroll-die' | 'reverse-role' | 'upgrade-roll';

export interface SensoryDieFace {
  id: string;
  slot: SensoryDieSlot;
  scene: SensoryDiceScene;
  temperature: DuoTemperature;
  label: string;
  detail: string;
  durationSec?: number;
  boundaryTags?: DuoBoundaryTag[];
}

export interface SensoryDiceSeat {
  seatId: SensoryDiceSeatId;
  playerId: string;
  name: string;
  avatar: string;
}

export interface SensoryRollResult {
  roundNumber: number;
  actorSeat: SensoryDiceSeatId;
  receiverSeat: SensoryDiceSeatId;
  temperature: DuoTemperature;
  action: SensoryDieFace;
  target: SensoryDieFace;
  manner: SensoryDieFace;
  condition: SensoryDieFace | null;
  upgraded: boolean;
  reversed: boolean;
  rerollCount: number;
  durationSec: number;
  rolledAt: number;
}

export interface SensoryRoundRecord {
  roundNumber: number;
  actorName: string;
  receiverName: string;
  temperature: DuoTemperature;
  summary: string;
  skipped: boolean;
  upgraded: boolean;
  reversed: boolean;
}

export interface SensoryDiceState {
  config: SensoryDiceConfig;
  playMode: SensoryDiceResolvedPlayMode;
  stage: SensoryDiceStage;
  turnPhase: SensoryDiceTurnPhase;
  seats: Record<SensoryDiceSeatId, SensoryDiceSeat>;
  consentConfirmed: Record<SensoryDiceSeatId, boolean>;
  privateBoundaries: Record<SensoryDiceSeatId, DuoBoundaryTag[]>;
  privateBlockedFaceIds: Record<SensoryDiceSeatId, string[]>;
  currentTemperature: DuoTemperature;
  heatMeter: number; // 0..100
  roundNumber: number;
  completedRounds: number;
  activeActorSeat: SensoryDiceSeatId;
  chipsLeft: Record<SensoryDiceSeatId, number>;
  chipsUsedCount: number;
  currentRoll: SensoryRollResult | null;
  history: SensoryRoundRecord[];
  rngSeed: number;
  startedAt: number;
  updatedAt: number;
}

export interface SensoryDiceClientState {
  kind: 'sensory-dice';
  config: SensoryDiceConfig;
  playMode: SensoryDiceResolvedPlayMode;
  stage: SensoryDiceStage;
  turnPhase: SensoryDiceTurnPhase;
  selfSeat: SensoryDiceSeatId | null;
  seats: Record<SensoryDiceSeatId, SensoryDiceSeat>;
  consentConfirmed: Record<SensoryDiceSeatId, boolean>;
  myBoundaries: DuoBoundaryTag[];
  myBlockedFaceIds: string[];
  mergedBlockedCount: number;
  availableBlockableFaces: Array<{ id: string; slot: SensoryDieSlot; label: string }>;
  currentTemperature: DuoTemperature;
  heatMeter: number;
  roundNumber: number;
  completedRounds: number;
  targetRounds: number;
  activeActorSeat: SensoryDiceSeatId;
  chipsLeft: Record<SensoryDiceSeatId, number>;
  currentRoll: SensoryRollResult | null;
  history: SensoryRoundRecord[];
  startedAt: number;
  updatedAt: number;
}

export type SensoryDiceAction =
  | {
      type: 'toggle-boundary';
      payload: { seatId?: SensoryDiceSeatId; tag: DuoBoundaryTag };
    }
  | {
      type: 'toggle-block-face';
      payload: { seatId?: SensoryDiceSeatId; faceId: string };
    }
  | {
      type: 'confirm-consent';
      payload?: { seatId?: SensoryDiceSeatId };
    }
  | {
      type: 'roll-dice';
      payload?: Record<string, never>;
    }
  | {
      type: 'use-chip';
      payload: {
        seatId?: SensoryDiceSeatId;
        chipType: SensoryChipType;
        die?: SensoryDieSlot;
      };
    }
  | {
      type: 'set-temperature';
      payload: { temperature: DuoTemperature };
    }
  | {
      type: 'complete-round';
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

export const SENSORY_DIE_SLOT_LABELS: Record<SensoryDiceScene, Record<SensoryDieSlot, string>> = {
  offline: {
    action: '动作骰',
    target: '部位骰',
    manner: '方式与时长骰',
    condition: '氛围条件骰'
  },
  online: {
    action: '语气骰',
    target: '声控指令骰',
    manner: '附加限制骰',
    condition: '氛围条件骰'
  }
};

export const BUILTIN_SENSORY_FACES: readonly SensoryDieFace[] = [
  // ======================== 线下模式 offline ========================
  // 动作骰 action
  {
    id: 'off-act-1',
    slot: 'action',
    scene: 'offline',
    temperature: 'sweet',
    label: '深情凝视',
    detail: '用专注温柔的目光停留在对方身上'
  },
  {
    id: 'off-act-2',
    slot: 'action',
    scene: 'offline',
    temperature: 'sweet',
    label: '指腹轻抚',
    detail: '放慢速度用指尖沿着皮肤轮廓轻轻滑过'
  },
  {
    id: 'off-act-3',
    slot: 'action',
    scene: 'offline',
    temperature: 'flirt',
    label: '贴耳低语',
    detail: '凑近到能感受到呼吸的距离轻声呢喃'
  },
  {
    id: 'off-act-4',
    slot: 'action',
    scene: 'offline',
    temperature: 'flirt',
    label: '慢触描摹',
    detail: '像画轮廓一样缓慢停顿地触碰并观察呼吸变化'
  },
  {
    id: 'off-act-5',
    slot: 'action',
    scene: 'offline',
    temperature: 'spicy',
    label: '羽毛轻吻',
    detail: '似碰非碰、带着停顿感落下轻柔一吻',
    boundaryTags: ['kissing']
  },
  {
    id: 'off-act-6',
    slot: 'action',
    scene: 'offline',
    temperature: 'spicy',
    label: '掌心贴近',
    detail: '用温热的掌心轻轻包住或揽紧并停顿数秒'
  },
  {
    id: 'off-act-7',
    slot: 'action',
    scene: 'offline',
    temperature: 'intimate',
    label: '点到为止轻咬',
    detail: '轻轻一碰后立刻换成温柔轻抚的反差挑逗',
    boundaryTags: ['tease_bite', 'kissing']
  },
  {
    id: 'off-act-8',
    slot: 'action',
    scene: 'offline',
    temperature: 'intimate',
    label: '慢节奏深吻',
    detail: '把节奏放慢一倍，专注呼吸与停顿的亲密回应',
    boundaryTags: ['kissing']
  },

  // 部位骰 target
  {
    id: 'off-tgt-1',
    slot: 'target',
    scene: 'offline',
    temperature: 'sweet',
    label: '指尖与手背',
    detail: '最温和、容易放松进入状态的起点'
  },
  {
    id: 'off-tgt-2',
    slot: 'target',
    scene: 'offline',
    temperature: 'sweet',
    label: '手腕内侧',
    detail: '能隐约感受到脉搏跳动的小角落'
  },
  {
    id: 'off-tgt-3',
    slot: 'target',
    scene: 'offline',
    temperature: 'sweet',
    label: '脸颊与发尾',
    detail: '温柔贴近，最容易让人卸下防备'
  },
  {
    id: 'off-tgt-4',
    slot: 'target',
    scene: 'offline',
    temperature: 'flirt',
    label: '耳廓与耳垂',
    detail: '声音与温度都会被成倍放大的敏感带'
  },
  {
    id: 'off-tgt-5',
    slot: 'target',
    scene: 'offline',
    temperature: 'flirt',
    label: '颈侧线条',
    detail: '呼吸掠过就会让人微微屏息的位置'
  },
  {
    id: 'off-tgt-6',
    slot: 'target',
    scene: 'offline',
    temperature: 'spicy',
    label: '锁骨边缘',
    detail: '光线与触感都极具张力的位置'
  },
  {
    id: 'off-tgt-7',
    slot: 'target',
    scene: 'offline',
    temperature: 'spicy',
    label: '嘴角边缘',
    detail: '欲迎还拒、克制又拉满期待感的临界点',
    boundaryTags: ['kissing']
  },
  {
    id: 'off-tgt-8',
    slot: 'target',
    scene: 'offline',
    temperature: 'intimate',
    label: '腰侧弧度',
    detail: '一揽入怀就能瞬间拉近距离的位置'
  },

  // 方式与时长骰 manner
  {
    id: 'off-man-1',
    slot: 'manner',
    scene: 'offline',
    temperature: 'sweet',
    label: '闭眼 15 秒',
    detail: '体验者全程闭眼，把注意力完全交给触觉',
    durationSec: 15
  },
  {
    id: 'off-man-2',
    slot: 'manner',
    scene: 'offline',
    temperature: 'sweet',
    label: '轻声数到 10',
    detail: '执行者边动作边在耳畔缓慢数到 10',
    durationSec: 12
  },
  {
    id: 'off-man-3',
    slot: 'manner',
    scene: 'offline',
    temperature: 'flirt',
    label: '只能用气音',
    detail: '互动期间如果开口，只能用极轻的气音说话',
    durationSec: 15
  },
  {
    id: 'off-man-4',
    slot: 'manner',
    scene: 'offline',
    temperature: 'flirt',
    label: '慢动作执行',
    detail: '刻意放慢到平时三分之一的速度，制造悬念',
    durationSec: 20
  },
  {
    id: 'off-man-5',
    slot: 'manner',
    scene: 'offline',
    temperature: 'spicy',
    label: '全程不许出声',
    detail: '体验者必须忍住不发出任何声音或笑场',
    durationSec: 20
  },
  {
    id: 'off-man-6',
    slot: 'manner',
    scene: 'offline',
    temperature: 'intimate',
    label: '25 秒停顿挑逗',
    detail: '每隔 5 秒刻意停顿 1 秒，拉满心跳落差',
    durationSec: 25
  },

  // 氛围条件骰 condition
  {
    id: 'off-con-1',
    slot: 'condition',
    scene: 'offline',
    temperature: 'sweet',
    label: '先深呼吸 3 秒',
    detail: '开始前两人同步深呼吸一次，把节奏慢下来'
  },
  {
    id: 'off-con-2',
    slot: 'condition',
    scene: 'offline',
    temperature: 'flirt',
    label: '距离拉近到一拳',
    detail: '全程保持不到一拳的近距离，不许往后躲'
  },
  {
    id: 'off-con-3',
    slot: 'condition',
    scene: 'offline',
    temperature: 'spicy',
    label: '只留暖色微光',
    detail: '调暗环境光或把手机亮度调低，放大感官专注度'
  },
  {
    id: 'off-con-4',
    slot: 'condition',
    scene: 'offline',
    temperature: 'intimate',
    label: '结束后补一句直白反馈',
    detail: '完成后体验者必须轻声说出刚刚最心动的一秒'
  },

  // ======================== 线上连麦模式 online ========================
  // 语气骰 action
  {
    id: 'on-act-1',
    slot: 'action',
    scene: 'online',
    temperature: 'sweet',
    label: '温柔慢语',
    detail: '放慢语速，像在深夜电台里只给对方讲故事'
  },
  {
    id: 'on-act-2',
    slot: 'action',
    scene: 'online',
    temperature: 'sweet',
    label: '微醺撒娇',
    detail: '尾音轻轻上扬，带一点藏不住的偏爱与黏人'
  },
  {
    id: 'on-act-3',
    slot: 'action',
    scene: 'online',
    temperature: 'flirt',
    label: '贴麦气音',
    detail: '靠近麦克风压低音量，用带呼吸感的轻气音表达'
  },
  {
    id: 'on-act-4',
    slot: 'action',
    scene: 'online',
    temperature: 'flirt',
    label: '低沉笃定',
    detail: '语气平静克制，却字字直球不给缓冲'
  },
  {
    id: 'on-act-5',
    slot: 'action',
    scene: 'online',
    temperature: 'spicy',
    label: '占有欲直球',
    detail: '不绕弯子，用略带掌控感的语气说出心里话'
  },
  {
    id: 'on-act-6',
    slot: 'action',
    scene: 'online',
    temperature: 'intimate',
    label: '克制诱哄',
    detail: '在极慢的停顿里轻声引导对方的想象与呼吸'
  },

  // 内容指令骰 target
  {
    id: 'on-tgt-1',
    slot: 'target',
    scene: 'online',
    temperature: 'sweet',
    label: '夸对方声音或外貌细节',
    detail: '具体夸一个平时没好意思细说的迷人之处'
  },
  {
    id: 'on-tgt-2',
    slot: 'target',
    scene: 'online',
    temperature: 'sweet',
    label: '说一个最近想见你的瞬间',
    detail: '讲清楚当时在做什么，为什么突然很想抱抱对方'
  },
  {
    id: 'on-tgt-3',
    slot: 'target',
    scene: 'online',
    temperature: 'flirt',
    label: '念一句让人脸红的直白情话',
    detail: '不许加「哈哈」化解尴尬，必须认真念完'
  },
  {
    id: 'on-tgt-4',
    slot: 'target',
    scene: 'online',
    temperature: 'flirt',
    label: '形容见面后最想做的第一件事',
    detail: '从推开门对视那一秒开始，把画面慢慢讲出来'
  },
  {
    id: 'on-tgt-5',
    slot: 'target',
    scene: 'online',
    temperature: 'spicy',
    label: '坦白一次对你产生冲动的瞬间',
    detail: '把当时心里真实闪过的念头诚实说给对方听'
  },
  {
    id: 'on-tgt-6',
    slot: 'target',
    scene: 'online',
    temperature: 'intimate',
    label: '给对方下一句深夜语音引导',
    detail: '想象此刻就在耳边，用声音带领对方放松 20 秒'
  },

  // 附加限制骰 manner
  {
    id: 'on-man-1',
    slot: 'manner',
    scene: 'online',
    temperature: 'sweet',
    label: '结尾叫专属称呼',
    detail: '最后必须自然接上只属于你们的亲密称呼',
    durationSec: 12
  },
  {
    id: 'on-man-2',
    slot: 'manner',
    scene: 'online',
    temperature: 'flirt',
    label: '贴麦持续 15 秒',
    detail: '中间不能冷场超过 2 秒，让声音填满耳机',
    durationSec: 15
  },
  {
    id: 'on-man-3',
    slot: 'manner',
    scene: 'online',
    temperature: 'flirt',
    label: '全程不许笑场',
    detail: '一旦笑场就要从头再认真说一遍',
    durationSec: 15
  },
  {
    id: 'on-man-4',
    slot: 'manner',
    scene: 'online',
    temperature: 'spicy',
    label: '不许停顿一口气说完',
    detail: '越直接越撩人，不给彼此留躲闪的空隙',
    durationSec: 18
  },
  {
    id: 'on-man-5',
    slot: 'manner',
    scene: 'online',
    temperature: 'intimate',
    label: '说完后保持 10 秒呼吸静默',
    detail: '不许马上转移话题，留 10 秒听彼此的呼吸',
    durationSec: 25
  },

  // 氛围条件骰 condition
  {
    id: 'on-con-1',
    slot: 'condition',
    scene: 'online',
    temperature: 'sweet',
    label: '戴上耳机闭眼听',
    detail: '听的一方闭上眼睛，只专注耳机里的声音'
  },
  {
    id: 'on-con-2',
    slot: 'condition',
    scene: 'online',
    temperature: 'flirt',
    label: '听完后只能用「嗯」回应',
    detail: '听完后 5 秒内只能用气音回应一个「嗯」'
  },
  {
    id: 'on-con-3',
    slot: 'condition',
    scene: 'online',
    temperature: 'spicy',
    label: '附带一句明天见面的约定',
    detail: '把今晚的氛围延续到下一次真实见面'
  },
  {
    id: 'on-con-4',
    slot: 'condition',
    scene: 'online',
    temperature: 'intimate',
    label: '听完立即打分 1~10 分',
    detail: '如果超过 8 分，下一轮由听的一方加码回敬'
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

function resolvePlayMode(
  requested: SensoryDicePlayMode,
  playerCount: number
): SensoryDiceResolvedPlayMode {
  if (requested === 'shared') return 'shared';
  if (requested === 'online') return playerCount >= 2 ? 'online' : 'shared';
  return playerCount >= 2 ? 'online' : 'shared';
}

function buildSeats(players: GamePlayerSeed[]): Record<SensoryDiceSeatId, SensoryDiceSeat> {
  const p1 = players[0] ?? { id: 'local-bottom', name: '玩家 A', avatar: '🦊', isAdmin: true };
  const p2 = players[1] ?? { id: 'local-top', name: '另一半', avatar: '🌙', isAdmin: false };
  return {
    bottom: { seatId: 'bottom', playerId: p1.id, name: p1.name, avatar: p1.avatar },
    top: { seatId: 'top', playerId: p2.id, name: p2.name, avatar: p2.avatar }
  };
}

function otherSeat(seat: SensoryDiceSeatId): SensoryDiceSeatId {
  return seat === 'bottom' ? 'top' : 'bottom';
}

function resolveSeatForActor(
  state: SensoryDiceState,
  playerId: string,
  requestedSeat?: SensoryDiceSeatId
): SensoryDiceSeatId | null {
  if (state.playMode === 'online') {
    if (state.seats.bottom.playerId === playerId) return 'bottom';
    if (state.seats.top.playerId === playerId) return 'top';
    return null;
  }
  if (requestedSeat === 'bottom' || requestedSeat === 'top') return requestedSeat;
  if (state.seats.top.playerId === playerId) return 'top';
  return 'bottom';
}

function getMergedBoundaries(state: SensoryDiceState): DuoBoundaryTag[] {
  return Array.from(new Set([...state.privateBoundaries.bottom, ...state.privateBoundaries.top]));
}

function getMergedBlockedFaceIds(state: SensoryDiceState): Set<string> {
  return new Set([...state.privateBlockedFaceIds.bottom, ...state.privateBlockedFaceIds.top]);
}

function getEligibleFaces(
  scene: SensoryDiceScene,
  slot: SensoryDieSlot,
  maxTemp: DuoTemperature,
  blockedTags: readonly DuoBoundaryTag[],
  blockedIds: ReadonlySet<string>,
  excludeId?: string
): SensoryDieFace[] {
  const blockedTagSet = new Set(blockedTags);
  const maxRank = TEMP_RANK[maxTemp];
  const base = BUILTIN_SENSORY_FACES.filter((f) => f.scene === scene && f.slot === slot);

  // 严格过滤禁区标签与私密屏蔽面
  let filtered = base.filter((f) => {
    if (blockedIds.has(f.id)) return false;
    if (blockedTagSet.size > 0 && f.boundaryTags?.some((t) => blockedTagSet.has(t))) return false;
    return true;
  });

  // 兜底：若全部被屏蔽，至少保留不带任何禁区标签的温和面
  if (filtered.length === 0) {
    filtered = base.filter((f) => !f.boundaryTags || f.boundaryTags.length === 0);
  }
  if (filtered.length === 0) {
    filtered = base;
  }

  // 按当前温度筛选
  const byTemp = filtered.filter((f) => TEMP_RANK[f.temperature] <= maxRank);
  const pool = byTemp.length > 0 ? byTemp : filtered;

  if (excludeId && pool.length > 1) {
    const withoutExcluded = pool.filter((f) => f.id !== excludeId);
    if (withoutExcluded.length > 0) return withoutExcluded;
  }
  return pool;
}

function pickFromPool<T>(pool: readonly T[], seed: number): { item: T; seed: number } {
  const s = nextSeed(seed);
  return { item: pool[s % pool.length]!, seed: s };
}

function rollAllDice(
  state: SensoryDiceState,
  now: number
): { roll: SensoryRollResult; seed: number } {
  const blockedTags = getMergedBoundaries(state);
  const blockedIds = getMergedBlockedFaceIds(state);
  const scene = state.config.scene;
  const temp = state.currentTemperature;

  let seed = nextSeed(state.rngSeed + now + state.roundNumber * 31);
  const actPick = pickFromPool(
    getEligibleFaces(scene, 'action', temp, blockedTags, blockedIds),
    seed
  );
  seed = actPick.seed;

  const tgtPick = pickFromPool(
    getEligibleFaces(scene, 'target', temp, blockedTags, blockedIds),
    seed
  );
  seed = tgtPick.seed;

  const manPick = pickFromPool(
    getEligibleFaces(scene, 'manner', temp, blockedTags, blockedIds),
    seed
  );
  seed = manPick.seed;

  let condition: SensoryDieFace | null = null;
  if (state.config.enableConditionDice) {
    const conPick = pickFromPool(
      getEligibleFaces(scene, 'condition', temp, blockedTags, blockedIds),
      seed
    );
    seed = conPick.seed;
    condition = conPick.item;
  }

  const actorSeat = state.activeActorSeat;
  const receiverSeat = otherSeat(actorSeat);

  return {
    roll: {
      roundNumber: state.roundNumber,
      actorSeat,
      receiverSeat,
      temperature: temp,
      action: actPick.item,
      target: tgtPick.item,
      manner: manPick.item,
      condition,
      upgraded: false,
      reversed: false,
      rerollCount: 0,
      durationSec: manPick.item.durationSec ?? 15,
      rolledAt: now
    },
    seed
  };
}

function formatRollSummary(roll: SensoryRollResult, scene: SensoryDiceScene): string {
  const base =
    scene === 'offline'
      ? `${roll.action.label} · ${roll.target.label} · ${roll.manner.label}`
      : `【${roll.action.label}】${roll.target.label} · ${roll.manner.label}`;
  return roll.condition ? `${base}（${roll.condition.label}）` : base;
}

function temperatureToHeat(temp: DuoTemperature): number {
  switch (temp) {
    case 'sweet':
      return 25;
    case 'flirt':
      return 50;
    case 'spicy':
      return 75;
    case 'intimate':
      return 100;
  }
}

const configFields: GameConfigField[] = [
  {
    key: 'playMode',
    label: '游玩方式',
    description: '自动模式：1 人房共享暖木牌桌，2 人房双端实时同步抛骰与筹码',
    type: 'select',
    options: [
      { label: '智能匹配（推荐）', value: 'auto' },
      { label: '单机共享暖木牌桌', value: 'shared' },
      { label: '双端联机实时同步', value: 'online' }
    ]
  },
  {
    key: 'scene',
    label: '骰面场景主题',
    description: '线下贴贴为动作 × 部位 × 时长；线上连麦自动切换声控语气 × 内容 × 限制',
    type: 'select',
    options: [
      { label: '面对面感官三面骰（线下）', value: 'offline' },
      { label: '深夜声控指令骰（线上连麦）', value: 'online' }
    ]
  },
  {
    key: 'startTemperature',
    label: '初始氛围温度',
    description: '从轻甜起步逐步升温，或直接切入推拉与热辣档位',
    type: 'select',
    options: [
      { label: '微甜破冰（轻柔试探）', value: 'sweet' },
      { label: '推拉调情（暧昧升温）', value: 'flirt' },
      { label: '热辣挑逗（高能感官）', value: 'spicy' },
      { label: '深夜两性（亲密专属）', value: 'intimate' }
    ]
  },
  {
    key: 'autoEscalate',
    label: '氛围温度计自动升温',
    description: '每完成 2 轮自动提升一档温度，解锁更高张力的骰面组合',
    type: 'boolean'
  },
  {
    key: 'enableConditionDice',
    label: '启用第 4 枚氛围条件骰',
    description: '额外叠加灯光、距离或微光互动条件，增强桌面仪式感',
    type: 'boolean'
  },
  {
    key: 'targetRounds',
    label: '本局目标轮数',
    description: '双方轮流执骰的总轮数，也可随时提前温柔收尾',
    type: 'number',
    min: 4,
    max: 12,
    step: 2
  },
  {
    key: 'tacticalChips',
    label: '每人战术木质筹码',
    description: '可用于重掷单骰、攻守反转（换成你对我做）或时长翻倍升级',
    type: 'number',
    min: 1,
    max: 5,
    step: 1
  }
];

const meta: GameMeta = {
  id: 'sensory-dice',
  name: '微醺三面骰',
  category: 'party',
  tagline: '暖木感官骰子 × 氛围温度计 × 筹码反制博弈',
  description:
    '开局私密划掉不想出现的动作与部位，轮流投掷三枚暖木感官骰（线上自动切换声控指令骰），结合氛围温度计逐步升温与重掷/反转/升级筹码反制',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '10-20 分钟',
  tags: ['双人', '感官升温', '筹码博弈'],
  aiPowered: false,
  status: 'ready'
};

export const sensoryDiceModule: GameModule<
  SensoryDiceConfig,
  SensoryDiceState,
  SensoryDiceClientState,
  SensoryDiceAction
> = {
  meta,
  configSchema: sensoryDiceConfigSchema,
  defaultConfig: sensoryDiceConfigSchema.parse({}),
  configFields,

  createInitialState({ players, config, now }) {
    const parsedConfig = sensoryDiceConfigSchema.parse(config);
    const playMode = resolvePlayMode(parsedConfig.playMode, players.length);
    const seats = buildSeats(players);
    const seed = hashString(
      `sensory-dice:${now}:${seats.bottom.playerId}:${seats.top.playerId}:${parsedConfig.scene}`
    );

    return {
      config: parsedConfig,
      playMode,
      stage: 'consent',
      turnPhase: 'ready-to-roll',
      seats,
      consentConfirmed: { bottom: false, top: false },
      privateBoundaries: { bottom: [], top: [] },
      privateBlockedFaceIds: { bottom: [], top: [] },
      currentTemperature: parsedConfig.startTemperature,
      heatMeter: temperatureToHeat(parsedConfig.startTemperature),
      roundNumber: 1,
      completedRounds: 0,
      activeActorSeat: 'bottom',
      chipsLeft: {
        bottom: parsedConfig.tacticalChips,
        top: parsedConfig.tacticalChips
      },
      chipsUsedCount: 0,
      currentRoll: null,
      history: [],
      rngSeed: seed,
      startedAt: now,
      updatedAt: now
    };
  },

  reduce(state, action, context) {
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

      case 'toggle-block-face': {
        if (state.stage !== 'consent') return { state };
        const faceId = action.payload?.faceId;
        if (
          !faceId ||
          !BUILTIN_SENSORY_FACES.some((f) => f.id === faceId && f.scene === state.config.scene)
        ) {
          return { state };
        }
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };

        const current = state.privateBlockedFaceIds[seatId];
        const nextList = current.includes(faceId)
          ? current.filter((id) => id !== faceId)
          : [...current, faceId];

        return {
          state: {
            ...state,
            privateBlockedFaceIds: {
              ...state.privateBlockedFaceIds,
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
        if (state.playMode === 'shared' && !action.payload?.seatId) {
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
              message: `${state.seats[seatId].name} 已确认牌桌边界，等待对方确认`
            }
          };
        }

        return {
          state: {
            ...state,
            consentConfirmed: nextConfirmed,
            stage: 'playing',
            turnPhase: 'ready-to-roll',
            updatedAt: context.now
          },
          toast: {
            level: 'success',
            message: '双人边界已静默生效，暖木牌桌已就绪'
          }
        };
      }

      case 'roll-dice': {
        if (state.stage !== 'playing' || state.turnPhase !== 'ready-to-roll') return { state };
        const actor = resolveSeatForActor(state, context.playerId);
        if (state.playMode === 'online' && actor !== state.activeActorSeat && !context.isAdmin) {
          return {
            state,
            toast: {
              level: 'warn',
              message: `本轮由 ${state.seats[state.activeActorSeat].name} 执骰`
            }
          };
        }

        const rolled = rollAllDice(state, context.now);
        return {
          state: {
            ...state,
            turnPhase: 'rolled',
            currentRoll: rolled.roll,
            rngSeed: rolled.seed,
            updatedAt: context.now
          }
        };
      }

      case 'use-chip': {
        if (state.stage !== 'playing' || state.turnPhase !== 'rolled' || !state.currentRoll) {
          return { state };
        }
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };

        if (state.chipsLeft[seatId] <= 0) {
          return {
            state,
            toast: { level: 'warn', message: '战术木质筹码已用完' }
          };
        }

        const { chipType, die } = action.payload;
        const blockedTags = getMergedBoundaries(state);
        const blockedIds = getMergedBlockedFaceIds(state);
        const nextRoll: SensoryRollResult = { ...state.currentRoll };
        let seed = nextSeed(state.rngSeed + context.now);
        let toastMessage: string;

        if (chipType === 'reroll-die') {
          const targetDie: SensoryDieSlot = die ?? 'action';
          if (targetDie === 'condition' && !nextRoll.condition) {
            return { state };
          }
          const currentFaceId =
            targetDie === 'action'
              ? nextRoll.action.id
              : targetDie === 'target'
                ? nextRoll.target.id
                : targetDie === 'manner'
                  ? nextRoll.manner.id
                  : nextRoll.condition?.id;

          const pool = getEligibleFaces(
            state.config.scene,
            targetDie,
            nextRoll.temperature,
            blockedTags,
            blockedIds,
            currentFaceId
          );
          const picked = pickFromPool(pool, seed);
          seed = picked.seed;
          if (targetDie === 'action') nextRoll.action = picked.item;
          else if (targetDie === 'target') nextRoll.target = picked.item;
          else if (targetDie === 'manner') {
            nextRoll.manner = picked.item;
            nextRoll.durationSec = (picked.item.durationSec ?? 15) * (nextRoll.upgraded ? 2 : 1);
          } else {
            nextRoll.condition = picked.item;
          }
          nextRoll.rerollCount += 1;
          toastMessage = `${state.seats[seatId].name} 使用筹码重掷了${SENSORY_DIE_SLOT_LABELS[state.config.scene][targetDie]}`;
        } else if (chipType === 'reverse-role') {
          const prevActor = nextRoll.actorSeat;
          nextRoll.actorSeat = nextRoll.receiverSeat;
          nextRoll.receiverSeat = prevActor;
          nextRoll.reversed = !nextRoll.reversed;
          toastMessage = `${state.seats[seatId].name} 发动「攻守反转」，换成 ${state.seats[nextRoll.actorSeat].name} 执行`;
        } else if (chipType === 'upgrade-roll') {
          if (nextRoll.upgraded) {
            return {
              state,
              toast: { level: 'info', message: '本轮已经升级加码过了' }
            };
          }
          const nextTemp = getNextDuoTemperature(nextRoll.temperature);
          const upgradedPool = getEligibleFaces(
            state.config.scene,
            'action',
            nextTemp,
            blockedTags,
            blockedIds,
            nextRoll.action.id
          );
          const higherFaces = upgradedPool.filter(
            (f) => TEMP_RANK[f.temperature] >= TEMP_RANK[nextTemp]
          );
          const picked = pickFromPool(higherFaces.length > 0 ? higherFaces : upgradedPool, seed);
          seed = picked.seed;
          nextRoll.action = picked.item;
          nextRoll.temperature = nextTemp;
          nextRoll.upgraded = true;
          nextRoll.durationSec = Math.min(60, nextRoll.durationSec * 2);
          toastMessage = `${state.seats[seatId].name} 发动「升级加码」，动作升温且时长翻倍至 ${nextRoll.durationSec} 秒`;
        } else {
          return { state };
        }

        return {
          state: {
            ...state,
            chipsLeft: {
              ...state.chipsLeft,
              [seatId]: state.chipsLeft[seatId] - 1
            },
            chipsUsedCount: state.chipsUsedCount + 1,
            currentRoll: nextRoll,
            rngSeed: seed,
            updatedAt: context.now
          },
          toast: { level: 'info', message: toastMessage }
        };
      }

      case 'set-temperature': {
        if (state.stage !== 'playing') return { state };
        const parsed = duoTemperatureSchema.safeParse(action.payload?.temperature);
        if (!parsed.success) return { state };
        return {
          state: {
            ...state,
            currentTemperature: parsed.data,
            heatMeter: temperatureToHeat(parsed.data),
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message: `氛围温度已切换为「${getDuoTemperatureMeta(parsed.data).label}」`
          }
        };
      }

      case 'complete-round':
      case 'soft-skip': {
        if (state.stage !== 'playing' || state.turnPhase !== 'rolled' || !state.currentRoll) {
          return { state };
        }
        const skipped = action.type === 'soft-skip';
        const roll = state.currentRoll;
        const record: SensoryRoundRecord = {
          roundNumber: roll.roundNumber,
          actorName: state.seats[roll.actorSeat].name,
          receiverName: state.seats[roll.receiverSeat].name,
          temperature: roll.temperature,
          summary: formatRollSummary(roll, state.config.scene),
          skipped,
          upgraded: roll.upgraded,
          reversed: roll.reversed
        };

        const nextCompleted = skipped ? state.completedRounds : state.completedRounds + 1;
        const nextRoundNumber = state.roundNumber + 1;

        // 自动升温：每完成 2 轮推升一档
        let nextTemp = state.currentTemperature;
        if (!skipped && state.config.autoEscalate && nextCompleted > 0 && nextCompleted % 2 === 0) {
          nextTemp = getNextDuoTemperature(state.currentTemperature);
        }
        const nextHeat = Math.min(
          100,
          Math.max(
            temperatureToHeat(nextTemp),
            Math.round((nextCompleted / Math.max(1, state.config.targetRounds)) * 100)
          )
        );

        const reachedTarget = nextCompleted >= state.config.targetRounds;

        return {
          state: {
            ...state,
            stage: reachedTarget ? 'finished' : 'playing',
            turnPhase: 'ready-to-roll',
            roundNumber: reachedTarget ? state.roundNumber : nextRoundNumber,
            completedRounds: nextCompleted,
            currentTemperature: nextTemp,
            heatMeter: nextHeat,
            activeActorSeat: otherSeat(state.activeActorSeat),
            currentRoll: null,
            history: [...state.history, record],
            updatedAt: context.now
          },
          ended: reachedTarget,
          toast: skipped
            ? { level: 'info', message: '已温柔跳过本轮，换下一轮继续' }
            : nextTemp !== state.currentTemperature
              ? {
                  level: 'success',
                  message: `氛围升温！已解锁「${getDuoTemperatureMeta(nextTemp).label}」档位`
                }
              : undefined
        };
      }

      case 'finish-session': {
        if (state.stage !== 'playing') return { state };
        return {
          state: {
            ...state,
            stage: 'finished',
            currentRoll: null,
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
    const selfSeat: SensoryDiceSeatId | null =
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
    const myBlockedFaceIds = selfSeat ? [...state.privateBlockedFaceIds[selfSeat]] : [];
    const mergedBlockedCount =
      getMergedBoundaries(state).length + getMergedBlockedFaceIds(state).size;

    const availableBlockableFaces = BUILTIN_SENSORY_FACES.filter(
      (f) => f.scene === state.config.scene && (f.slot === 'action' || f.slot === 'target')
    ).map((f) => ({ id: f.id, slot: f.slot, label: f.label }));

    return {
      kind: 'sensory-dice',
      config: state.config,
      playMode: state.playMode,
      stage: state.stage,
      turnPhase: state.turnPhase,
      selfSeat,
      seats: state.seats,
      consentConfirmed: state.consentConfirmed,
      myBoundaries,
      myBlockedFaceIds,
      mergedBlockedCount,
      availableBlockableFaces,
      currentTemperature: state.currentTemperature,
      heatMeter: state.heatMeter,
      roundNumber: state.roundNumber,
      completedRounds: state.completedRounds,
      targetRounds: state.config.targetRounds,
      activeActorSeat: state.activeActorSeat,
      chipsLeft: state.chipsLeft,
      currentRoll: state.currentRoll,
      history: state.history,
      startedAt: state.startedAt,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    const finalTempLabel = getDuoTemperatureMeta(state.currentTemperature).label;
    return {
      winnerSummary: `完成 ${state.completedRounds} 轮感官剧本 · 最终温度「${finalTempLabel}」`,
      topicSummary: `${state.config.scene === 'online' ? '线上声控骰' : '线下感官骰'} · 热度 ${state.heatMeter}%`,
      result: {
        completedRounds: state.completedRounds,
        targetRounds: state.config.targetRounds,
        scene: state.config.scene,
        finalTemperature: state.currentTemperature,
        finalTempLabel,
        heatMeter: state.heatMeter,
        chipsUsedCount: state.chipsUsedCount
      },
      players: players.slice(0, 2).map((p, idx) => ({
        playerSeatId: p.id,
        roleLabel: idx === 0 ? '执骰者 A' : '执骰者 B',
        score: state.completedRounds,
        isWinner: state.completedRounds > 0
      }))
    };
  }
};
