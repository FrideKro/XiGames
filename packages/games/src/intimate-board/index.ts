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

export const intimateBoardPlayModeSchema = z.enum(['auto', 'shared', 'online']);
export type IntimateBoardPlayMode = z.infer<typeof intimateBoardPlayModeSchema>;

export const intimateBoardConfigSchema = z.object({
  playMode: intimateBoardPlayModeSchema.default('auto'),
  scene: duoSceneSchema.default('offline'),
  maxTemperature: duoTemperatureSchema.default('intimate'),
  ultimateVoucher: z
    .string()
    .trim()
    .max(40)
    .default('今晚 10 分钟全权指挥券')
    .transform((v) => v || '今晚 10 分钟全权指挥券')
});

export type IntimateBoardConfig = z.infer<typeof intimateBoardConfigSchema>;
export type IntimateBoardResolvedPlayMode = 'shared' | 'online';
export type IntimateBoardSeatId = 'bottom' | 'top';
export type IntimateBoardStage = 'consent' | 'playing' | 'finished';
export type IntimateBoardTurnPhase = 'ready-to-roll' | 'choose-fork' | 'resolve-event';
export type IntimateBoardAct = 'act1' | 'act2' | 'act3';
export type IntimateBoardTileType = 'start' | 'task' | 'item' | 'fork' | 'finish';
export type IntimateBoardItemType = 'skip' | 'reverse' | 'pushback';

export interface IntimateBoardSeat {
  seatId: IntimateBoardSeatId;
  playerId: string;
  name: string;
  avatar: string;
}

export interface IntimateBoardTile {
  index: number;
  act: IntimateBoardAct;
  type: IntimateBoardTileType;
  label: string;
  temperature: DuoTemperature;
}

export interface IntimateBoardEventCard {
  id: string;
  kind: 'task' | 'overlap';
  scene: DuoScene;
  temperature: DuoTemperature;
  title: string;
  detail: string;
  boundaryTags?: DuoBoundaryTag[];
}

export interface IntimateBoardActiveEvent {
  tileIndex: number;
  tileLabel: string;
  kind: 'task' | 'overlap' | 'item' | 'shortcut';
  executorSeat: IntimateBoardSeatId;
  title: string;
  detail: string;
  temperature: DuoTemperature;
  grantedItem: IntimateBoardItemType | null;
  reversed: boolean;
}

export interface IntimateBoardLogItem {
  turnNumber: number;
  actorName: string;
  dice: number;
  fromTile: number;
  toTile: number;
  summary: string;
}

export interface IntimateBoardState {
  config: IntimateBoardConfig;
  playMode: IntimateBoardResolvedPlayMode;
  stage: IntimateBoardStage;
  turnPhase: IntimateBoardTurnPhase;
  seats: Record<IntimateBoardSeatId, IntimateBoardSeat>;
  consentConfirmed: Record<IntimateBoardSeatId, boolean>;
  privateBoundaries: Record<IntimateBoardSeatId, DuoBoundaryTag[]>;
  positions: Record<IntimateBoardSeatId, number>;
  forkChosen: Record<IntimateBoardSeatId, 'safe' | 'shortcut' | null>;
  items: Record<IntimateBoardSeatId, IntimateBoardItemType[]>;
  activeTurnSeat: IntimateBoardSeatId;
  turnNumber: number;
  lastDice: number | null;
  activeEvent: IntimateBoardActiveEvent | null;
  winnerSeat: IntimateBoardSeatId | null;
  history: IntimateBoardLogItem[];
  rngSeed: number;
  startedAt: number;
  updatedAt: number;
}

export interface IntimateBoardClientState {
  kind: 'intimate-board';
  config: IntimateBoardConfig;
  playMode: IntimateBoardResolvedPlayMode;
  stage: IntimateBoardStage;
  turnPhase: IntimateBoardTurnPhase;
  selfSeat: IntimateBoardSeatId | null;
  seats: Record<IntimateBoardSeatId, IntimateBoardSeat>;
  consentConfirmed: Record<IntimateBoardSeatId, boolean>;
  myBoundaries: DuoBoundaryTag[];
  mergedBoundaryCount: number;
  tiles: readonly IntimateBoardTile[];
  positions: Record<IntimateBoardSeatId, number>;
  forkChosen: Record<IntimateBoardSeatId, 'safe' | 'shortcut' | null>;
  items: Record<IntimateBoardSeatId, IntimateBoardItemType[]>;
  activeTurnSeat: IntimateBoardSeatId;
  turnNumber: number;
  lastDice: number | null;
  activeEvent: IntimateBoardActiveEvent | null;
  winnerSeat: IntimateBoardSeatId | null;
  history: IntimateBoardLogItem[];
  startedAt: number;
  updatedAt: number;
}

export type IntimateBoardAction =
  | {
      type: 'toggle-boundary';
      payload: { seatId?: IntimateBoardSeatId; tag: DuoBoundaryTag };
    }
  | {
      type: 'confirm-consent';
      payload?: { seatId?: IntimateBoardSeatId };
    }
  | {
      type: 'roll-dice';
      payload?: Record<string, never>;
    }
  | {
      type: 'choose-fork';
      payload: { route: 'safe' | 'shortcut' };
    }
  | {
      type: 'use-item';
      payload: { seatId?: IntimateBoardSeatId; item: IntimateBoardItemType };
    }
  | {
      type: 'complete-event';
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

export const INTIMATE_BOARD_ITEM_META: Record<
  IntimateBoardItemType,
  { label: string; hint: string }
> = {
  skip: { label: '跳过券', hint: '事件阶段使用，零压力免做本轮任务' },
  reverse: { label: '反转卡', hint: '事件阶段使用，把当前任务反转给对方执行' },
  pushback: { label: '倒退卡', hint: '掷骰前使用，指定对方棋子倒退 1 格' }
};

export const INTIMATE_BOARD_TILES: readonly IntimateBoardTile[] = [
  // 第一幕：起点微醺区 (0..6)
  { index: 0, act: 'act1', type: 'start', label: '起点 · 微醺启程', temperature: 'sweet' },
  { index: 1, act: 'act1', type: 'task', label: '微甜破冰', temperature: 'sweet' },
  { index: 2, act: 'act1', type: 'task', label: '眼神试探', temperature: 'sweet' },
  { index: 3, act: 'act1', type: 'item', label: '木质道具格', temperature: 'sweet' },
  { index: 4, act: 'act1', type: 'task', label: '轻撩靠近', temperature: 'flirt' },
  { index: 5, act: 'act1', type: 'task', label: '心跳升温', temperature: 'flirt' },
  { index: 6, act: 'act1', type: 'item', label: '特权道具格', temperature: 'flirt' },
  // 第二幕：中段挑逗区 (7..14)
  { index: 7, act: 'act2', type: 'fork', label: '命运岔路口', temperature: 'flirt' },
  { index: 8, act: 'act2', type: 'task', label: '稳妥微甜', temperature: 'flirt' },
  { index: 9, act: 'act2', type: 'task', label: '推拉博弈', temperature: 'flirt' },
  { index: 10, act: 'act2', type: 'item', label: '特权道具格', temperature: 'spicy' },
  { index: 11, act: 'act2', type: 'task', label: '高能感官', temperature: 'spicy' },
  { index: 12, act: 'act2', type: 'task', label: '热辣挑逗', temperature: 'spicy' },
  { index: 13, act: 'act2', type: 'item', label: '木质道具格', temperature: 'spicy' },
  { index: 14, act: 'act2', type: 'task', label: '临界心跳', temperature: 'spicy' },
  // 第三幕：终点炽热区 (15..21)
  { index: 15, act: 'act3', type: 'task', label: '炽热越界', temperature: 'spicy' },
  { index: 16, act: 'act3', type: 'task', label: '亲密引导', temperature: 'intimate' },
  { index: 17, act: 'act3', type: 'item', label: '终局道具格', temperature: 'intimate' },
  { index: 18, act: 'act3', type: 'task', label: '深夜坦白', temperature: 'intimate' },
  { index: 19, act: 'act3', type: 'task', label: '感官失守', temperature: 'intimate' },
  { index: 20, act: 'act3', type: 'task', label: '终极冲刺', temperature: 'intimate' },
  { index: 21, act: 'act3', type: 'finish', label: '终点 · 终极特权', temperature: 'intimate' }
];

const LAST_TILE_INDEX = INTIMATE_BOARD_TILES.length - 1;

const TEMP_RANK: Record<DuoTemperature, number> = {
  sweet: 1,
  flirt: 2,
  spicy: 3,
  intimate: 4
};

const BUILTIN_BOARD_EVENTS: readonly IntimateBoardEventCard[] = [
  // sweet
  {
    id: 'bd-sw-1',
    kind: 'task',
    scene: 'both',
    temperature: 'sweet',
    title: '微醺夸夸 15 秒',
    detail: '看着对方（或贴麦）认真夸对方今天最让你心动的两个细节'
  },
  {
    id: 'bd-sw-2',
    kind: 'task',
    scene: 'offline',
    temperature: 'sweet',
    title: '十指相扣深呼吸',
    detail: '主动牵起对方的手十指相扣 10 秒，同步深呼吸一次把节奏慢下来'
  },
  {
    id: 'bd-sw-3',
    kind: 'task',
    scene: 'online',
    temperature: 'sweet',
    title: '专属称呼点名',
    detail: '用最温柔的语调叫一声对方的专属称呼，再说一句今天最想见到 TA 的瞬间'
  },
  // flirt
  {
    id: 'bd-fl-1',
    kind: 'task',
    scene: 'offline',
    temperature: 'flirt',
    title: '贴耳气音一句直球',
    detail: '凑近耳边用极轻的气音说一句平时不太好意思当面说出口的撩人情话'
  },
  {
    id: 'bd-fl-2',
    kind: 'task',
    scene: 'online',
    temperature: 'flirt',
    title: '贴麦气音 10 秒独白',
    detail: '压低嗓音靠近麦克风，形容一下此刻如果对方就在身边你想做的第一件事'
  },
  {
    id: 'bd-fl-3',
    kind: 'task',
    scene: 'both',
    temperature: 'flirt',
    title: '心跳真心话二选一',
    detail: '由对方立即向你抛出一个暧昧二选一问题，你必须 3 秒内直球作答不许含糊'
  },
  // spicy
  {
    id: 'bd-sp-1',
    kind: 'task',
    scene: 'offline',
    temperature: 'spicy',
    title: '锁骨或耳垂轻触 15 秒',
    detail: '对方闭眼放松 15 秒，你用指尖缓慢沿着手腕、颈侧或锁骨边缘轻触试探'
  },
  {
    id: 'bd-sp-2',
    kind: 'task',
    scene: 'offline',
    temperature: 'spicy',
    title: '停顿轻吻挑逗',
    detail: '在手背、脸颊或嘴角边缘落下一个带着 2 秒停顿的轻吻',
    boundaryTags: ['kissing']
  },
  {
    id: 'bd-sp-3',
    kind: 'task',
    scene: 'online',
    temperature: 'spicy',
    title: '声控占有欲直球',
    detail: '切换成略带占有欲的低沉或撒娇语气，连续对对方说两句让人脸红的话',
    boundaryTags: ['roleplay']
  },
  {
    id: 'bd-sp-4',
    kind: 'task',
    scene: 'both',
    temperature: 'spicy',
    title: '坦白一次失控瞬间',
    detail: '诚实讲出一次你对我突然产生强烈心动或冲动的具体画面'
  },
  // intimate
  {
    id: 'bd-in-1',
    kind: 'task',
    scene: 'offline',
    temperature: 'intimate',
    title: '20 秒闭眼感官引导',
    detail: '对方闭眼 20 秒且全程不许发出声音，由你在安全边界内自由引导感官体验'
  },
  {
    id: 'bd-in-2',
    kind: 'task',
    scene: 'online',
    temperature: 'intimate',
    title: '深夜呼吸共振 20 秒',
    detail: '把麦克风放近，用极慢的呼吸和低语带领对方放松 20 秒，最后说一句最直白的渴望'
  },
  {
    id: 'bd-in-3',
    kind: 'task',
    scene: 'both',
    temperature: 'intimate',
    title: '亲密偏好说明书',
    detail: '坦白一个你最喜欢的亲密前奏细节，并约定今晚或下次见面一起兑现'
  },
  // 贴贴重合格事件 overlap
  {
    id: 'bd-ov-1',
    kind: 'overlap',
    scene: 'offline',
    temperature: 'flirt',
    title: '贴贴重合 · 额头相抵倒数',
    detail:
      '两枚棋子在同一格相遇！两人额头相抵轻声一起从 10 倒数到 1，结束后互夸一句此刻最迷人的地方'
  },
  {
    id: 'bd-ov-2',
    kind: 'overlap',
    scene: 'offline',
    temperature: 'spicy',
    title: '贴贴重合 · 共饮一口微醺',
    detail: '棋子重合触发双人贴贴！互相喂对方喝一口水或饮品，再十指相扣对视 10 秒'
  },
  {
    id: 'bd-ov-3',
    kind: 'overlap',
    scene: 'online',
    temperature: 'flirt',
    title: '同格共振 · 同步气音表白',
    detail: '两枚棋子在同一格相遇！倒数 3-2-1 后两人同时贴麦说出此刻心里最想对对方说的一句话'
  },
  {
    id: 'bd-ov-4',
    kind: 'overlap',
    scene: 'both',
    temperature: 'sweet',
    title: '贴贴重合 · 双人默契对视/同频',
    detail: '两人在同一格相遇！各自说出一个对方此刻最让你心动的瞬间，说完才能继续赶路'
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

function otherSeat(seat: IntimateBoardSeatId): IntimateBoardSeatId {
  return seat === 'bottom' ? 'top' : 'bottom';
}

function resolvePlayMode(
  requested: IntimateBoardPlayMode,
  playerCount: number
): IntimateBoardResolvedPlayMode {
  if (requested === 'shared') return 'shared';
  if (requested === 'online') return playerCount >= 2 ? 'online' : 'shared';
  return playerCount >= 2 ? 'online' : 'shared';
}

function buildSeats(players: GamePlayerSeed[]): Record<IntimateBoardSeatId, IntimateBoardSeat> {
  const p1 = players[0] ?? { id: 'local-bottom', name: '玩家 A', avatar: '🦊', isAdmin: true };
  const p2 = players[1] ?? { id: 'local-top', name: '另一半', avatar: '🌙', isAdmin: false };
  return {
    bottom: { seatId: 'bottom', playerId: p1.id, name: p1.name, avatar: p1.avatar },
    top: { seatId: 'top', playerId: p2.id, name: p2.name, avatar: p2.avatar }
  };
}

function resolveSeatForActor(
  state: IntimateBoardState,
  playerId: string,
  requestedSeat?: IntimateBoardSeatId
): IntimateBoardSeatId | null {
  if (state.playMode === 'online') {
    if (state.seats.bottom.playerId === playerId) return 'bottom';
    if (state.seats.top.playerId === playerId) return 'top';
    return null;
  }
  if (requestedSeat === 'bottom' || requestedSeat === 'top') return requestedSeat;
  if (state.seats.top.playerId === playerId) return 'top';
  return 'bottom';
}

function getMergedBoundaries(state: IntimateBoardState): DuoBoundaryTag[] {
  return Array.from(new Set([...state.privateBoundaries.bottom, ...state.privateBoundaries.top]));
}

function clampTemp(target: DuoTemperature, max: DuoTemperature): DuoTemperature {
  return TEMP_RANK[target] <= TEMP_RANK[max] ? target : max;
}

function pickEventCard(
  kind: 'task' | 'overlap',
  scene: DuoScene,
  targetTemp: DuoTemperature,
  maxTemp: DuoTemperature,
  blocked: readonly DuoBoundaryTag[],
  seed: number
): { item: IntimateBoardEventCard; seed: number } {
  const effectiveMax = clampTemp(targetTemp, maxTemp);
  const maxRank = TEMP_RANK[effectiveMax];
  const byKind = BUILTIN_BOARD_EVENTS.filter((e) => e.kind === kind);
  let pool = filterByDuoSceneAndBoundaries(byKind, scene, blocked).filter(
    (e) => TEMP_RANK[e.temperature] <= maxRank
  );
  if (pool.length === 0) {
    pool = filterByDuoSceneAndBoundaries(byKind, scene, blocked);
  }
  if (pool.length === 0) {
    pool = filterByDuoSceneAndBoundaries(byKind, 'both', blocked);
  }
  if (pool.length === 0) pool = byKind;
  const s = nextSeed(seed);
  return { item: pool[s % pool.length]!, seed: s };
}

function pickRandomItem(seed: number): { item: IntimateBoardItemType; seed: number } {
  const all: IntimateBoardItemType[] = ['skip', 'reverse', 'pushback'];
  const s = nextSeed(seed);
  return { item: all[s % all.length]!, seed: s };
}

const configFields: GameConfigField[] = [
  {
    key: 'playMode',
    label: '游玩方式',
    description: '自动模式：1 人房共享暖木棋盘，2 人房双端实时同步棋子动效',
    type: 'select',
    options: [
      { label: '智能匹配（推荐）', value: 'auto' },
      { label: '单机同屏共享棋盘', value: 'shared' },
      { label: '双端联机实时同步', value: 'online' }
    ]
  },
  {
    key: 'scene',
    label: '棋盘事件场景',
    description: '线下包含近距离触碰与贴贴重合；线上连麦自动切换语音适配事件卡',
    type: 'select',
    options: [
      { label: '面对面贴贴（线下棋盘）', value: 'offline' },
      { label: '线上连麦（远程语音）', value: 'online' },
      { label: '智能通用（混合事件）', value: 'both' }
    ]
  },
  {
    key: 'maxTemperature',
    label: '最高关系温度',
    description: '控制棋盘终点炽热区允许出现的最高温度事件卡',
    type: 'select',
    options: [
      { label: '微甜破冰', value: 'sweet' },
      { label: '推拉调情', value: 'flirt' },
      { label: '热辣挑逗', value: 'spicy' },
      { label: '深夜两性', value: 'intimate' }
    ]
  },
  {
    key: 'ultimateVoucher',
    label: '终点终极特权券',
    description: '率先抵达第 21 格终点的胜者赢得这份专属特权奖励',
    type: 'text',
    placeholder: '例如：今晚 10 分钟全权指挥券',
    maxLength: 40
  }
];

const meta: GameMeta = {
  id: 'intimate-board',
  name: '微醺步步惊心',
  category: 'party',
  tagline: '三幕渐进暖木飞行棋，贴贴重合、命运岔路与终极特权',
  description:
    '22 格暖木盘旋路径划分起点微醺、中段挑逗与终点炽热三幕，投掷 1~3 点慢节奏木骰前进，触发命运岔路捷径、同格贴贴重合与道具卡抢夺，先到终点赢取今晚终极特权券',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '15-25 分钟',
  tags: ['双人', '暖木飞行棋', '整晚闭环'],
  aiPowered: false,
  status: 'ready'
};

export const intimateBoardModule: GameModule<
  IntimateBoardConfig,
  IntimateBoardState,
  IntimateBoardClientState,
  IntimateBoardAction
> = {
  meta,
  configSchema: intimateBoardConfigSchema,
  defaultConfig: intimateBoardConfigSchema.parse({}),
  configFields,

  createInitialState({ players, config, now }) {
    const parsedConfig = intimateBoardConfigSchema.parse(config);
    const playMode = resolvePlayMode(parsedConfig.playMode, players.length);
    const seats = buildSeats(players);
    const seed = hashString(
      `intimate-board:${now}:${seats.bottom.playerId}:${seats.top.playerId}:${parsedConfig.scene}`
    );

    return {
      config: parsedConfig,
      playMode,
      stage: 'consent',
      turnPhase: 'ready-to-roll',
      seats,
      consentConfirmed: { bottom: false, top: false },
      privateBoundaries: { bottom: [], top: [] },
      positions: { bottom: 0, top: 0 },
      forkChosen: { bottom: null, top: null },
      items: { bottom: [], top: [] },
      activeTurnSeat: 'bottom',
      turnNumber: 1,
      lastDice: null,
      activeEvent: null,
      winnerSeat: null,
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
              message: `${state.seats[seatId].name} 已确认棋盘边界，等待对方完成`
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
            message: '暖木心跳地图已展开，由先手投掷 1~3 点木骰启程'
          }
        };
      }

      case 'roll-dice': {
        if (state.stage !== 'playing' || state.turnPhase !== 'ready-to-roll') return { state };
        const actor = resolveSeatForActor(state, context.playerId);
        if (state.playMode === 'online' && actor !== state.activeTurnSeat && !context.isAdmin) {
          return {
            state,
            toast: {
              level: 'warn',
              message: `当前轮到 ${state.seats[state.activeTurnSeat].name} 掷骰前进`
            }
          };
        }

        const seatId = state.activeTurnSeat;
        const oppSeat = otherSeat(seatId);
        let seed = nextSeed(state.rngSeed + context.now + state.turnNumber * 17);
        const dice = (seed % 3) + 1; // 1..3 慢节奏木骰
        const fromTile = state.positions[seatId];
        const toTile = Math.min(LAST_TILE_INDEX, fromTile + dice);

        // 检查是否首次经过或抵达命运岔路（第 7 格）
        if (fromTile < 7 && toTile >= 7 && state.forkChosen[seatId] === null) {
          return {
            state: {
              ...state,
              positions: { ...state.positions, [seatId]: 7 },
              lastDice: dice,
              turnPhase: 'choose-fork',
              rngSeed: seed,
              updatedAt: context.now
            },
            toast: {
              level: 'info',
              message: `${state.seats[seatId].name} 掷出 ${dice} 点抵达「命运岔路口」，请选择路线`
            }
          };
        }

        // 抵达终点直接胜出
        if (toTile >= LAST_TILE_INDEX) {
          const log: IntimateBoardLogItem = {
            turnNumber: state.turnNumber,
            actorName: state.seats[seatId].name,
            dice,
            fromTile,
            toTile: LAST_TILE_INDEX,
            summary: `率先抵达终点，赢得「${state.config.ultimateVoucher}」`
          };
          return {
            state: {
              ...state,
              stage: 'finished',
              turnPhase: 'ready-to-roll',
              positions: { ...state.positions, [seatId]: LAST_TILE_INDEX },
              lastDice: dice,
              winnerSeat: seatId,
              activeEvent: null,
              history: [...state.history, log],
              rngSeed: seed,
              updatedAt: context.now
            },
            ended: true,
            toast: {
              level: 'success',
              message: `${state.seats[seatId].name} 率先抵达终点！赢得「${state.config.ultimateVoucher}」`
            }
          };
        }

        const tile = INTIMATE_BOARD_TILES[toTile]!;
        const blocked = getMergedBoundaries(state);
        const isOverlap = toTile > 0 && state.positions[oppSeat] === toTile;

        let nextItems = state.items;
        let activeEvent: IntimateBoardActiveEvent;

        if (isOverlap) {
          const picked = pickEventCard(
            'overlap',
            state.config.scene,
            tile.temperature,
            state.config.maxTemperature,
            blocked,
            seed
          );
          seed = picked.seed;
          activeEvent = {
            tileIndex: toTile,
            tileLabel: tile.label,
            kind: 'overlap',
            executorSeat: seatId,
            title: picked.item.title,
            detail: picked.item.detail,
            temperature: picked.item.temperature,
            grantedItem: null,
            reversed: false
          };
        } else if (tile.type === 'item') {
          const itemPick = pickRandomItem(seed);
          seed = itemPick.seed;
          nextItems = {
            ...state.items,
            [seatId]: [...state.items[seatId], itemPick.item]
          };
          const metaItem = INTIMATE_BOARD_ITEM_META[itemPick.item];
          activeEvent = {
            tileIndex: toTile,
            tileLabel: tile.label,
            kind: 'item',
            executorSeat: seatId,
            title: `获得道具「${metaItem.label}」`,
            detail: metaItem.hint,
            temperature: tile.temperature,
            grantedItem: itemPick.item,
            reversed: false
          };
        } else {
          const picked = pickEventCard(
            'task',
            state.config.scene,
            tile.temperature,
            state.config.maxTemperature,
            blocked,
            seed
          );
          seed = picked.seed;
          activeEvent = {
            tileIndex: toTile,
            tileLabel: tile.label,
            kind: 'task',
            executorSeat: seatId,
            title: picked.item.title,
            detail: picked.item.detail,
            temperature: picked.item.temperature,
            grantedItem: null,
            reversed: false
          };
        }

        const log: IntimateBoardLogItem = {
          turnNumber: state.turnNumber,
          actorName: state.seats[seatId].name,
          dice,
          fromTile,
          toTile,
          summary: `${tile.label}：${activeEvent.title}`
        };

        return {
          state: {
            ...state,
            positions: { ...state.positions, [seatId]: toTile },
            items: nextItems,
            lastDice: dice,
            turnPhase: 'resolve-event',
            activeEvent,
            history: [...state.history, log],
            rngSeed: seed,
            updatedAt: context.now
          }
        };
      }

      case 'choose-fork': {
        if (state.stage !== 'playing' || state.turnPhase !== 'choose-fork') return { state };
        const actor = resolveSeatForActor(state, context.playerId);
        if (state.playMode === 'online' && actor !== state.activeTurnSeat && !context.isAdmin) {
          return { state };
        }
        const seatId = state.activeTurnSeat;
        const route = action.payload.route;
        if (route !== 'safe' && route !== 'shortcut') return { state };

        const blocked = getMergedBoundaries(state);
        const targetTileIndex = route === 'shortcut' ? 10 : 8;
        const picked = pickEventCard(
          'task',
          state.config.scene,
          route === 'shortcut' ? 'spicy' : 'flirt',
          state.config.maxTemperature,
          blocked,
          state.rngSeed + context.now
        );

        const activeEvent: IntimateBoardActiveEvent = {
          tileIndex: targetTileIndex,
          tileLabel: route === 'shortcut' ? '高能捷径（跃进 +3 格）' : '稳妥微甜小路',
          kind: route === 'shortcut' ? 'shortcut' : 'task',
          executorSeat: seatId,
          title: picked.item.title,
          detail: picked.item.detail,
          temperature: picked.item.temperature,
          grantedItem: null,
          reversed: false
        };

        const log: IntimateBoardLogItem = {
          turnNumber: state.turnNumber,
          actorName: state.seats[seatId].name,
          dice: state.lastDice ?? 1,
          fromTile: 7,
          toTile: targetTileIndex,
          summary:
            route === 'shortcut'
              ? `选择高能捷径直跃第 ${targetTileIndex} 格：${picked.item.title}`
              : `选择稳妥微甜小路进第 ${targetTileIndex} 格：${picked.item.title}`
        };

        return {
          state: {
            ...state,
            positions: { ...state.positions, [seatId]: targetTileIndex },
            forkChosen: { ...state.forkChosen, [seatId]: route },
            turnPhase: 'resolve-event',
            activeEvent,
            history: [...state.history, log],
            rngSeed: picked.seed,
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message:
              route === 'shortcut'
                ? `${state.seats[seatId].name} 踏上高能捷径，直跃第 ${targetTileIndex} 格`
                : `${state.seats[seatId].name} 选择稳妥微甜小路`
          }
        };
      }

      case 'use-item': {
        if (state.stage !== 'playing') return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };
        const item = action.payload.item;
        const bag = state.items[seatId];
        const idx = bag.indexOf(item);
        if (idx < 0) {
          return { state, toast: { level: 'warn', message: '你还没有这张道具卡' } };
        }

        const nextBag = [...bag.slice(0, idx), ...bag.slice(idx + 1)];
        const nextItems = { ...state.items, [seatId]: nextBag };

        if (item === 'pushback') {
          if (state.turnPhase !== 'ready-to-roll') {
            return { state, toast: { level: 'warn', message: '倒退卡需在掷骰前使用' } };
          }
          const opp = otherSeat(seatId);
          const nextPos = Math.max(0, state.positions[opp] - 1);
          return {
            state: {
              ...state,
              items: nextItems,
              positions: { ...state.positions, [opp]: nextPos },
              updatedAt: context.now
            },
            toast: {
              level: 'info',
              message: `${state.seats[seatId].name} 使用「倒退卡」，${state.seats[opp].name} 倒退至第 ${nextPos} 格`
            }
          };
        }

        if (item === 'reverse') {
          if (state.turnPhase !== 'resolve-event' || !state.activeEvent) {
            return { state, toast: { level: 'warn', message: '反转卡需在事件结算阶段使用' } };
          }
          const nextExec = otherSeat(state.activeEvent.executorSeat);
          return {
            state: {
              ...state,
              items: nextItems,
              activeEvent: {
                ...state.activeEvent,
                executorSeat: nextExec,
                reversed: !state.activeEvent.reversed
              },
              updatedAt: context.now
            },
            toast: {
              level: 'info',
              message: `${state.seats[seatId].name} 发动「反转卡」，改为 ${state.seats[nextExec].name} 执行本轮事件`
            }
          };
        }

        if (item === 'skip') {
          if (state.turnPhase !== 'resolve-event') {
            return { state, toast: { level: 'warn', message: '跳过券需在事件阶段使用' } };
          }
          return {
            state: {
              ...state,
              items: nextItems,
              turnPhase: 'ready-to-roll',
              activeEvent: null,
              activeTurnSeat: otherSeat(state.activeTurnSeat),
              turnNumber: state.turnNumber + 1,
              updatedAt: context.now
            },
            toast: {
              level: 'info',
              message: `${state.seats[seatId].name} 使用「跳过券」免做本轮任务，换对方掷骰`
            }
          };
        }

        return { state };
      }

      case 'complete-event':
      case 'soft-skip': {
        if (state.stage !== 'playing' || state.turnPhase !== 'resolve-event') return { state };
        return {
          state: {
            ...state,
            turnPhase: 'ready-to-roll',
            activeEvent: null,
            activeTurnSeat: otherSeat(state.activeTurnSeat),
            turnNumber: state.turnNumber + 1,
            updatedAt: context.now
          },
          toast:
            action.type === 'soft-skip'
              ? { level: 'info', message: '已温柔跳过本轮事件，换对方继续前进' }
              : undefined
        };
      }

      case 'finish-session': {
        if (state.stage !== 'playing') return { state };
        const leader: IntimateBoardSeatId | null =
          state.positions.bottom > state.positions.top
            ? 'bottom'
            : state.positions.top > state.positions.bottom
              ? 'top'
              : null;
        return {
          state: {
            ...state,
            stage: 'finished',
            turnPhase: 'ready-to-roll',
            activeEvent: null,
            winnerSeat: leader,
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
    const selfSeat: IntimateBoardSeatId | null =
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

    return {
      kind: 'intimate-board',
      config: state.config,
      playMode: state.playMode,
      stage: state.stage,
      turnPhase: state.turnPhase,
      selfSeat,
      seats: state.seats,
      consentConfirmed: state.consentConfirmed,
      myBoundaries,
      mergedBoundaryCount: getMergedBoundaries(state).length,
      tiles: INTIMATE_BOARD_TILES,
      positions: state.positions,
      forkChosen: state.forkChosen,
      items: state.items,
      activeTurnSeat: state.activeTurnSeat,
      turnNumber: state.turnNumber,
      lastDice: state.lastDice,
      activeEvent: state.activeEvent,
      winnerSeat: state.winnerSeat,
      history: state.history,
      startedAt: state.startedAt,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    const winnerName = state.winnerSeat ? state.seats[state.winnerSeat].name : '并驾齐驱';
    return {
      winnerSummary: state.winnerSeat
        ? `${winnerName} 赢得「${state.config.ultimateVoucher}」`
        : `双方并驾齐驱收官（第 ${state.positions.bottom} 格 vs 第 ${state.positions.top} 格）`,
      topicSummary: `共掷骰 ${state.history.length} 次 · 终点特权「${state.config.ultimateVoucher}」`,
      result: {
        posBottom: state.positions.bottom,
        posTop: state.positions.top,
        winnerName,
        ultimateVoucher: state.config.ultimateVoucher,
        turnsPlayed: state.history.length,
        scene: state.config.scene
      },
      players: players.slice(0, 2).map((p, idx) => {
        const seat: IntimateBoardSeatId = idx === 0 ? 'bottom' : 'top';
        return {
          playerSeatId: p.id,
          roleLabel: seat === 'bottom' ? '棋子 A' : '棋子 B',
          score: state.positions[seat],
          isWinner: state.winnerSeat === seat
        };
      })
    };
  }
};
