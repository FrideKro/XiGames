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

export const flirtBluffPlayModeSchema = z.enum(['auto', 'shared', 'online']);
export type FlirtBluffPlayMode = z.infer<typeof flirtBluffPlayModeSchema>;

export const flirtBluffConfigSchema = z.object({
  playMode: flirtBluffPlayModeSchema.default('auto'),
  scene: duoSceneSchema.default('both'),
  maxTemperature: duoTemperatureSchema.default('spicy'),
  probeDurationSec: z.number().int().min(10).max(45).default(20),
  targetRounds: z.number().int().min(2).max(10).default(6),
  initialChips: z.number().int().min(2).max(8).default(4)
});

export type FlirtBluffConfig = z.infer<typeof flirtBluffConfigSchema>;
export type FlirtBluffResolvedPlayMode = 'shared' | 'online';
export type FlirtBluffSeatId = 'bottom' | 'top';
export type FlirtBluffStage = 'consent' | 'speaking' | 'judging' | 'reveal' | 'finished';
export type FlirtBluffVerdict = 'truth' | 'lie';

export interface FlirtBluffSeat {
  seatId: FlirtBluffSeatId;
  playerId: string;
  name: string;
  avatar: string;
}

export interface FlirtBluffTopicCard {
  id: string;
  scene: DuoScene;
  temperature: DuoTemperature;
  prompt: string;
  probeHint: string;
  boundaryTags?: DuoBoundaryTag[];
}

export interface FlirtBluffPenaltyCard {
  id: string;
  scene: DuoScene;
  temperature: DuoTemperature;
  title: string;
  detail: string;
  boundaryTags?: DuoBoundaryTag[];
}

export interface FlirtBluffRoundRecord {
  roundNumber: number;
  tellerSeat: FlirtBluffSeatId;
  guesserSeat: FlirtBluffSeatId;
  topicPrompt: string;
  secretCard: FlirtBluffVerdict;
  guess: FlirtBluffVerdict | null;
  guessedCorrectly: boolean;
  counterAttackTriggered: boolean;
  resolutionText: string;
  skipped: boolean;
}

export interface FlirtBluffState {
  config: FlirtBluffConfig;
  playMode: FlirtBluffResolvedPlayMode;
  stage: FlirtBluffStage;
  seats: Record<FlirtBluffSeatId, FlirtBluffSeat>;
  consentConfirmed: Record<FlirtBluffSeatId, boolean>;
  privateBoundaries: Record<FlirtBluffSeatId, DuoBoundaryTag[]>;
  chips: Record<FlirtBluffSeatId, number>;
  correctGuesses: Record<FlirtBluffSeatId, number>;
  successfulBluffs: Record<FlirtBluffSeatId, number>;
  roundNumber: number;
  tellerSeat: FlirtBluffSeatId;
  guesserSeat: FlirtBluffSeatId;
  currentTopic: FlirtBluffTopicCard;
  topicRerolled: boolean;
  /** 本轮讲述者的命运底牌：必须说真话 / 必须编心动假话 */
  secretCard: FlirtBluffVerdict;
  probeEndsAt: number | null;
  guess: FlirtBluffVerdict | null;
  lastPenalty: FlirtBluffPenaltyCard | null;
  lastRecord: FlirtBluffRoundRecord | null;
  history: FlirtBluffRoundRecord[];
  rngSeed: number;
  startedAt: number;
  updatedAt: number;
}

export interface FlirtBluffClientState {
  kind: 'flirt-bluff';
  config: FlirtBluffConfig;
  playMode: FlirtBluffResolvedPlayMode;
  stage: FlirtBluffStage;
  selfSeat: FlirtBluffSeatId | null;
  seats: Record<FlirtBluffSeatId, FlirtBluffSeat>;
  consentConfirmed: Record<FlirtBluffSeatId, boolean>;
  myBoundaries: DuoBoundaryTag[];
  mergedBoundaryCount: number;
  chips: Record<FlirtBluffSeatId, number>;
  correctGuesses: Record<FlirtBluffSeatId, number>;
  successfulBluffs: Record<FlirtBluffSeatId, number>;
  roundNumber: number;
  targetRounds: number;
  tellerSeat: FlirtBluffSeatId;
  guesserSeat: FlirtBluffSeatId;
  currentTopic: FlirtBluffTopicCard;
  topicRerolled: boolean;
  /** 联机模式下 speaking/judging 阶段仅对讲述者可见，对测谎者与观战者严格隐藏 */
  visibleSecretCard: FlirtBluffVerdict | null;
  secretHiddenForViewer: boolean;
  probeEndsAt: number | null;
  guess: FlirtBluffVerdict | null;
  lastPenalty: FlirtBluffPenaltyCard | null;
  lastRecord: FlirtBluffRoundRecord | null;
  history: FlirtBluffRoundRecord[];
  winnerSeat: FlirtBluffSeatId | 'draw' | null;
  startedAt: number;
  updatedAt: number;
}

export type FlirtBluffAction =
  | {
      type: 'toggle-boundary';
      payload: { seatId?: FlirtBluffSeatId; tag: DuoBoundaryTag };
    }
  | {
      type: 'confirm-consent';
      payload?: { seatId?: FlirtBluffSeatId };
    }
  | {
      type: 'reroll-topic';
      payload?: Record<string, never>;
    }
  | {
      type: 'finish-speaking';
      payload?: Record<string, never>;
    }
  | {
      type: 'submit-guess';
      payload: { guess: FlirtBluffVerdict };
    }
  | {
      type: 'soft-skip';
      payload?: Record<string, never>;
    }
  | {
      type: 'next-round';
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

export const BUILTIN_FLIRT_BLUFF_TOPICS: readonly FlirtBluffTopicCard[] = [
  {
    id: 'fb-01',
    scene: 'both',
    temperature: 'sweet',
    prompt: '说出一次你偷偷盯着我看、差点被我发现的瞬间',
    probeHint: '追问那天的时间、地点和我当时在做什么'
  },
  {
    id: 'fb-02',
    scene: 'both',
    temperature: 'sweet',
    prompt: '坦白一个你其实很在意、但装作无所谓的吃醋瞬间',
    probeHint: '留意 TA 说细节时眼神或语气有没有突然加速'
  },
  {
    id: 'fb-03',
    scene: 'both',
    temperature: 'flirt',
    prompt: '说出一次你对我突然产生冲动念头的具体画面',
    probeHint: '追问那一秒你心里闪过的第一句话是什么'
  },
  {
    id: 'fb-04',
    scene: 'both',
    temperature: 'flirt',
    prompt: '描述一种你最受不了、一被这样撩就会立刻缴械的方式',
    probeHint: '让 TA 举一个具体动作或一句台词示例'
  },
  {
    id: 'fb-05',
    scene: 'both',
    temperature: 'flirt',
    prompt: '坦白你手机里或者记忆里，偷偷珍藏过我的一个小细节',
    probeHint: '追问这个细节具体是什么时候发生的'
  },
  {
    id: 'fb-06',
    scene: 'both',
    temperature: 'spicy',
    prompt: '坦白一个你没告诉过我的私密习惯或亲密小偏好',
    probeHint: '追问为什么之前一直没好意思主动提'
  },
  {
    id: 'fb-07',
    scene: 'offline',
    temperature: 'spicy',
    prompt: '说出今晚见面以来，你最想对我做却忍住没做的那件事',
    probeHint: '直视对方眼睛追问「你现在还想做吗」'
  },
  {
    id: 'fb-08',
    scene: 'online',
    temperature: 'spicy',
    prompt: '描述一个你曾在深夜连麦后脑海里浮现过的关于我的画面',
    probeHint: '追问那个画面里我们是在什么场景下'
  },
  {
    id: 'fb-09',
    scene: 'both',
    temperature: 'spicy',
    prompt: '坦白你对我身上哪一个身体部位或声音细节最有执念',
    probeHint: '追问第一次注意到这个细节是什么时候'
  },
  {
    id: 'fb-10',
    scene: 'both',
    temperature: 'intimate',
    prompt: '分享一个你一直很好奇、想和我一起尝试的深夜亲密情境',
    probeHint: '追问在这个情境里你更想主导还是被引导'
  },
  {
    id: 'fb-11',
    scene: 'both',
    temperature: 'intimate',
    prompt: '坦白一次你对我嘴上说不要、其实心里非常期待的瞬间',
    probeHint: '追问当时如果我再坚持一下会发生什么'
  },
  {
    id: 'fb-12',
    scene: 'both',
    temperature: 'flirt',
    prompt: '如果我现在给你 10 秒钟对我有求必应，你第一反应会提什么要求',
    probeHint: '观察 TA 回答前有没有刻意想一个安全答案'
  }
];

export const BUILTIN_FLIRT_BLUFF_PENALTIES: readonly FlirtBluffPenaltyCard[] = [
  {
    id: 'fbp-01',
    scene: 'both',
    temperature: 'sweet',
    title: '直球认输夸夸 15 秒',
    detail: '猜错方必须认真夸对方 15 秒，不许笑场或夹带吐槽'
  },
  {
    id: 'fbp-02',
    scene: 'offline',
    temperature: 'flirt',
    title: '凑近一拳距离对视 10 秒',
    detail: '猜错方主动靠近到一拳距离，安静对视 10 秒并说「这次算你套路赢了」'
  },
  {
    id: 'fbp-03',
    scene: 'online',
    temperature: 'flirt',
    title: '贴麦气音叫一声专属称呼',
    detail: '猜错方贴近麦克风用极轻的气音叫一声对方喜欢的称呼并认输'
  },
  {
    id: 'fbp-04',
    scene: 'offline',
    temperature: 'spicy',
    title: '接受一次 10 秒闭眼轻触挑逗',
    detail: '猜错方闭眼 10 秒，由胜者在手背、脸颊或耳廓处轻轻挑逗'
  },
  {
    id: 'fbp-05',
    scene: 'both',
    temperature: 'spicy',
    title: '诚实回答胜者一个追问真心话',
    detail: '胜者立即获得一次免拒绝直球提问权，猜错方必须说真话'
  },
  {
    id: 'fbp-06',
    scene: 'offline',
    temperature: 'intimate',
    title: '落下一个手背或脸颊轻吻',
    detail: '猜错方主动在胜者指定的位置落下一记停顿 2 秒的轻吻',
    boundaryTags: ['kissing']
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

function otherSeat(seat: FlirtBluffSeatId): FlirtBluffSeatId {
  return seat === 'bottom' ? 'top' : 'bottom';
}

function resolvePlayMode(
  requested: FlirtBluffPlayMode,
  playerCount: number
): FlirtBluffResolvedPlayMode {
  if (requested === 'shared') return 'shared';
  if (requested === 'online') return playerCount >= 2 ? 'online' : 'shared';
  return playerCount >= 2 ? 'online' : 'shared';
}

function buildSeats(players: GamePlayerSeed[]): Record<FlirtBluffSeatId, FlirtBluffSeat> {
  const p1 = players[0] ?? { id: 'local-bottom', name: '玩家 A', avatar: '🦊', isAdmin: true };
  const p2 = players[1] ?? { id: 'local-top', name: '另一半', avatar: '🌙', isAdmin: false };
  return {
    bottom: { seatId: 'bottom', playerId: p1.id, name: p1.name, avatar: p1.avatar },
    top: { seatId: 'top', playerId: p2.id, name: p2.name, avatar: p2.avatar }
  };
}

function resolveSeatForActor(
  state: FlirtBluffState,
  playerId: string,
  requestedSeat?: FlirtBluffSeatId
): FlirtBluffSeatId | null {
  if (state.playMode === 'online') {
    if (state.seats.bottom.playerId === playerId) return 'bottom';
    if (state.seats.top.playerId === playerId) return 'top';
    return null;
  }
  if (requestedSeat === 'bottom' || requestedSeat === 'top') return requestedSeat;
  if (state.seats.top.playerId === playerId) return 'top';
  return 'bottom';
}

function getMergedBoundaries(state: FlirtBluffState): DuoBoundaryTag[] {
  return Array.from(new Set([...state.privateBoundaries.bottom, ...state.privateBoundaries.top]));
}

function pickTopic(
  scene: DuoScene,
  maxTemp: DuoTemperature,
  blocked: readonly DuoBoundaryTag[],
  seed: number,
  excludeId?: string
): { item: FlirtBluffTopicCard; seed: number } {
  const maxRank = TEMP_RANK[maxTemp];
  let pool = filterByDuoSceneAndBoundaries(BUILTIN_FLIRT_BLUFF_TOPICS, scene, blocked).filter(
    (t) => TEMP_RANK[t.temperature] <= maxRank
  );
  if (pool.length === 0) {
    pool = filterByDuoSceneAndBoundaries(BUILTIN_FLIRT_BLUFF_TOPICS, 'both', blocked);
  }
  if (pool.length === 0) pool = [...BUILTIN_FLIRT_BLUFF_TOPICS];
  if (excludeId && pool.length > 1) {
    const filtered = pool.filter((t) => t.id !== excludeId);
    if (filtered.length > 0) pool = filtered;
  }
  const s = nextSeed(seed);
  return { item: pool[s % pool.length]!, seed: s };
}

function pickPenalty(
  scene: DuoScene,
  maxTemp: DuoTemperature,
  blocked: readonly DuoBoundaryTag[],
  seed: number
): { item: FlirtBluffPenaltyCard; seed: number } {
  const maxRank = TEMP_RANK[maxTemp];
  let pool = filterByDuoSceneAndBoundaries(BUILTIN_FLIRT_BLUFF_PENALTIES, scene, blocked).filter(
    (p) => TEMP_RANK[p.temperature] <= maxRank
  );
  if (pool.length === 0) {
    pool = filterByDuoSceneAndBoundaries(BUILTIN_FLIRT_BLUFF_PENALTIES, 'both', blocked);
  }
  if (pool.length === 0) pool = [...BUILTIN_FLIRT_BLUFF_PENALTIES];
  const s = nextSeed(seed);
  return { item: pool[s % pool.length]!, seed: s };
}

function drawSecretCard(seed: number): { card: FlirtBluffVerdict; seed: number } {
  const s = nextSeed(seed);
  return { card: s % 2 === 0 ? 'truth' : 'lie', seed: s };
}

function computeWinner(chips: Record<FlirtBluffSeatId, number>): FlirtBluffSeatId | 'draw' {
  if (chips.bottom > chips.top) return 'bottom';
  if (chips.top > chips.bottom) return 'top';
  return 'draw';
}

const configFields: GameConfigField[] = [
  {
    key: 'playMode',
    label: '游玩方式',
    description: '自动模式：1 人房同屏长按防偷看底牌，2 人房双端隔离命运底牌',
    type: 'select',
    options: [
      { label: '智能匹配（推荐）', value: 'auto' },
      { label: '单机同屏（SecretCard 防偷看）', value: 'shared' },
      { label: '双端联机发牌隔离', value: 'online' }
    ]
  },
  {
    key: 'scene',
    label: '互动场景',
    description: '线上连麦自动过滤肢体小惩罚，保留语音盘问与声控奖惩',
    type: 'select',
    options: [
      { label: '智能通用（线下 + 连麦）', value: 'both' },
      { label: '面对面贴贴（线下同屏）', value: 'offline' },
      { label: '线上连麦（远程语音）', value: 'online' }
    ]
  },
  {
    key: 'maxTemperature',
    label: '最高关系温度',
    description: '控制暧昧话题与猜错小挑逗的最高尺度',
    type: 'select',
    options: [
      { label: '微甜破冰', value: 'sweet' },
      { label: '推拉调情', value: 'flirt' },
      { label: '热辣挑逗', value: 'spicy' },
      { label: '深夜两性', value: 'intimate' }
    ]
  },
  {
    key: 'probeDurationSec',
    label: '追问试探时长（秒）',
    description: '讲述者说完后，测谎者盘问细节与微表情的参考倒计时',
    type: 'number',
    min: 10,
    max: 45,
    step: 5
  },
  {
    key: 'targetRounds',
    label: '本局总轮数',
    description: '双方轮流担任讲述者与测谎者的总轮数',
    type: 'number',
    min: 2,
    max: 10,
    step: 2
  },
  {
    key: 'initialChips',
    label: '初始心动筹码',
    description: '猜错扣 1 筹码并接受小挑逗；识破谎言触发真话补偿反杀',
    type: 'number',
    min: 2,
    max: 8,
    step: 1
  }
];

const meta: GameMeta = {
  id: 'flirt-bluff',
  name: '真假诱惑',
  category: 'reasoning',
  tagline: '1v1 测谎调情局，识破套路反杀兑现甜话',
  description:
    '每轮系统向讲述者私密发放「必须说真话」或「必须编心动假话」底牌，另一方限时追问盘查并盲选真假；猜错扣筹码受挑逗，识破谎言触发真话补偿或甜话兑现',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '10-15 分钟',
  tags: ['双人', '测谎调情', '心理博弈'],
  aiPowered: false,
  status: 'ready'
};

export const flirtBluffModule: GameModule<
  FlirtBluffConfig,
  FlirtBluffState,
  FlirtBluffClientState,
  FlirtBluffAction
> = {
  meta,
  configSchema: flirtBluffConfigSchema,
  defaultConfig: flirtBluffConfigSchema.parse({}),
  configFields,

  createInitialState({ players, config, now }) {
    const parsedConfig = flirtBluffConfigSchema.parse(config);
    const playMode = resolvePlayMode(parsedConfig.playMode, players.length);
    const seats = buildSeats(players);
    let seed = hashString(
      `flirt-bluff:${now}:${seats.bottom.playerId}:${seats.top.playerId}:${parsedConfig.scene}`
    );

    const topicPick = pickTopic(parsedConfig.scene, parsedConfig.maxTemperature, [], seed);
    seed = topicPick.seed;
    const cardPick = drawSecretCard(seed);
    seed = cardPick.seed;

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
      correctGuesses: { bottom: 0, top: 0 },
      successfulBluffs: { bottom: 0, top: 0 },
      roundNumber: 1,
      tellerSeat: 'bottom',
      guesserSeat: 'top',
      currentTopic: topicPick.item,
      topicRerolled: false,
      secretCard: cardPick.card,
      probeEndsAt: null,
      guess: null,
      lastPenalty: null,
      lastRecord: null,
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
              message: `${state.seats[seatId].name} 已确认，等待另一方完成`
            }
          };
        }

        const blocked = getMergedBoundaries(state);
        const topicPick = pickTopic(
          state.config.scene,
          state.config.maxTemperature,
          blocked,
          state.rngSeed
        );

        return {
          state: {
            ...state,
            consentConfirmed: nextConfirmed,
            currentTopic: topicPick.item,
            rngSeed: topicPick.seed,
            stage: 'speaking',
            updatedAt: context.now
          },
          toast: {
            level: 'success',
            message: `第 1 轮已发牌：${state.seats.bottom.name} 讲述，${state.seats.top.name} 测谎`
          }
        };
      }

      case 'reroll-topic': {
        if (state.stage !== 'speaking') return { state };
        if (state.topicRerolled) {
          return {
            state,
            toast: { level: 'info', message: '本轮已换过一次话题了' }
          };
        }
        const blocked = getMergedBoundaries(state);
        const picked = pickTopic(
          state.config.scene,
          state.config.maxTemperature,
          blocked,
          state.rngSeed + context.now,
          state.currentTopic.id
        );
        return {
          state: {
            ...state,
            currentTopic: picked.item,
            topicRerolled: true,
            rngSeed: picked.seed,
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已换一道新话题' }
        };
      }

      case 'finish-speaking': {
        if (state.stage !== 'speaking') return { state };
        const actor = resolveSeatForActor(state, context.playerId);
        if (state.playMode === 'online' && actor !== state.tellerSeat && !context.isAdmin) {
          return {
            state,
            toast: {
              level: 'warn',
              message: `等待讲述者 ${state.seats[state.tellerSeat].name} 说完`
            }
          };
        }
        return {
          state: {
            ...state,
            stage: 'judging',
            probeEndsAt: context.now + state.config.probeDurationSec * 1000,
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message: `进入 ${state.config.probeDurationSec} 秒追问试探阶段，测谎者请锁定真假判定`
          }
        };
      }

      case 'submit-guess': {
        if (state.stage !== 'judging') return { state };
        const actor = resolveSeatForActor(state, context.playerId);
        if (state.playMode === 'online' && actor !== state.guesserSeat && !context.isAdmin) {
          return {
            state,
            toast: {
              level: 'warn',
              message: `由测谎者 ${state.seats[state.guesserSeat].name} 做出判定`
            }
          };
        }
        const guess = action.payload.guess;
        if (guess !== 'truth' && guess !== 'lie') return { state };

        const guessedCorrectly = guess === state.secretCard;
        const counterAttackTriggered = guessedCorrectly && state.secretCard === 'lie';
        let seed = state.rngSeed;
        let lastPenalty: FlirtBluffPenaltyCard | null = null;
        let nextChips: Record<FlirtBluffSeatId, number>;
        const nextCorrect = { ...state.correctGuesses };
        const nextBluffs = { ...state.successfulBluffs };
        let resolutionText: string;

        if (guessedCorrectly) {
          const transfer = state.chips[state.tellerSeat] > 0 ? 1 : 0;
          nextChips = {
            ...state.chips,
            [state.tellerSeat]: state.chips[state.tellerSeat] - transfer,
            [state.guesserSeat]: state.chips[state.guesserSeat] + transfer
          };
          nextCorrect[state.guesserSeat] += 1;

          if (counterAttackTriggered) {
            resolutionText = `识破谎言触发反杀！${state.seats[state.tellerSeat].name} 必须二选一：「补说一句真话」或「把刚编的甜话现场兑现一半」`;
          } else {
            resolutionText = `直觉精准！${state.seats[state.tellerSeat].name} 刚刚说的全都是真心话，${state.seats[state.guesserSeat].name} 赢得 1 枚筹码`;
          }
        } else {
          const transfer = state.chips[state.guesserSeat] > 0 ? 1 : 0;
          nextChips = {
            ...state.chips,
            [state.guesserSeat]: state.chips[state.guesserSeat] - transfer,
            [state.tellerSeat]: state.chips[state.tellerSeat] + transfer
          };
          nextBluffs[state.tellerSeat] += 1;
          const blocked = getMergedBoundaries(state);
          const penPick = pickPenalty(
            state.config.scene,
            state.config.maxTemperature,
            blocked,
            seed + context.now
          );
          lastPenalty = penPick.item;
          seed = penPick.seed;
          resolutionText =
            state.secretCard === 'lie'
              ? `套路成功！你信以为真了，${state.seats[state.guesserSeat].name} 交出 1 枚筹码并接受小挑逗`
              : `错怪真心啦！对方其实说的是真话，${state.seats[state.guesserSeat].name} 交出 1 枚筹码并接受小挑逗`;
        }

        const record: FlirtBluffRoundRecord = {
          roundNumber: state.roundNumber,
          tellerSeat: state.tellerSeat,
          guesserSeat: state.guesserSeat,
          topicPrompt: state.currentTopic.prompt,
          secretCard: state.secretCard,
          guess,
          guessedCorrectly,
          counterAttackTriggered,
          resolutionText,
          skipped: false
        };

        return {
          state: {
            ...state,
            stage: 'reveal',
            chips: nextChips,
            correctGuesses: nextCorrect,
            successfulBluffs: nextBluffs,
            probeEndsAt: null,
            guess,
            lastPenalty,
            lastRecord: record,
            history: [...state.history, record],
            rngSeed: seed,
            updatedAt: context.now
          },
          toast: {
            level: guessedCorrectly ? 'success' : 'info',
            message: resolutionText
          }
        };
      }

      case 'soft-skip': {
        if (state.stage !== 'speaking' && state.stage !== 'judging') return { state };
        const record: FlirtBluffRoundRecord = {
          roundNumber: state.roundNumber,
          tellerSeat: state.tellerSeat,
          guesserSeat: state.guesserSeat,
          topicPrompt: state.currentTopic.prompt,
          secretCard: state.secretCard,
          guess: null,
          guessedCorrectly: false,
          counterAttackTriggered: false,
          resolutionText: '本轮温柔跳过，攻守互换继续',
          skipped: true
        };
        return {
          state: {
            ...state,
            stage: 'reveal',
            probeEndsAt: null,
            guess: null,
            lastPenalty: null,
            lastRecord: record,
            history: [...state.history, record],
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已温柔跳过本轮' }
        };
      }

      case 'next-round': {
        if (state.stage !== 'reveal') return { state };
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

        const blocked = getMergedBoundaries(state);
        const topicPick = pickTopic(
          state.config.scene,
          state.config.maxTemperature,
          blocked,
          state.rngSeed + context.now,
          state.currentTopic.id
        );
        const cardPick = drawSecretCard(topicPick.seed);

        return {
          state: {
            ...state,
            stage: 'speaking',
            roundNumber: state.roundNumber + 1,
            tellerSeat: otherSeat(state.tellerSeat),
            guesserSeat: otherSeat(state.guesserSeat),
            currentTopic: topicPick.item,
            topicRerolled: false,
            secretCard: cardPick.card,
            probeEndsAt: null,
            guess: null,
            lastPenalty: null,
            lastRecord: null,
            rngSeed: cardPick.seed,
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
            probeEndsAt: null,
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
    const selfSeat: FlirtBluffSeatId | null =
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

    // 严格视角裁剪：联机模式下 speaking/judging 阶段仅讲述者可见底牌
    const secretHiddenForViewer =
      state.playMode === 'online' &&
      (state.stage === 'speaking' || state.stage === 'judging') &&
      selfSeat !== state.tellerSeat;

    return {
      kind: 'flirt-bluff',
      config: state.config,
      playMode: state.playMode,
      stage: state.stage,
      selfSeat,
      seats: state.seats,
      consentConfirmed: state.consentConfirmed,
      myBoundaries,
      mergedBoundaryCount: getMergedBoundaries(state).length,
      chips: state.chips,
      correctGuesses: state.correctGuesses,
      successfulBluffs: state.successfulBluffs,
      roundNumber: state.roundNumber,
      targetRounds: state.config.targetRounds,
      tellerSeat: state.tellerSeat,
      guesserSeat: state.guesserSeat,
      currentTopic: state.currentTopic,
      topicRerolled: state.topicRerolled,
      visibleSecretCard: secretHiddenForViewer ? null : state.secretCard,
      secretHiddenForViewer,
      probeEndsAt: state.probeEndsAt,
      guess: state.guess,
      lastPenalty: state.lastPenalty,
      lastRecord: state.lastRecord,
      history: state.history,
      winnerSeat: state.stage === 'finished' ? computeWinner(state.chips) : null,
      startedAt: state.startedAt,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    const winnerSeat = computeWinner(state.chips);
    const winnerName = winnerSeat === 'draw' ? '旗鼓相当' : state.seats[winnerSeat].name;
    const counterCount = state.history.filter((h) => h.counterAttackTriggered).length;

    return {
      winnerSummary:
        winnerSeat === 'draw'
          ? `测谎拉锯势均力敌（${state.chips.bottom} : ${state.chips.top}）`
          : `${winnerName} 赢得测谎调情局（${state.chips.bottom} : ${state.chips.top}）`,
      topicSummary: `共 ${state.history.length} 轮 · 识破谎言反杀 ${counterCount} 次`,
      result: {
        chipsBottom: state.chips.bottom,
        chipsTop: state.chips.top,
        winnerName,
        roundsPlayed: state.history.length,
        counterCount,
        scene: state.config.scene
      },
      players: players.slice(0, 2).map((p, idx) => {
        const seat: FlirtBluffSeatId = idx === 0 ? 'bottom' : 'top';
        return {
          playerSeatId: p.id,
          roleLabel: seat === 'bottom' ? '先手讲述' : '先手测谎',
          score: state.chips[seat],
          isWinner: winnerSeat === seat
        };
      })
    };
  }
};
