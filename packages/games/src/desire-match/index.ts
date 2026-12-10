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

export const desireMatchPlayModeSchema = z.enum(['auto', 'pass', 'split', 'online']);
export type DesireMatchPlayMode = z.infer<typeof desireMatchPlayModeSchema>;

export const desireMatchThemeSchema = z.enum(['all', 'romance', 'sensory', 'roleplay', 'intimate']);
export type DesireMatchTheme = z.infer<typeof desireMatchThemeSchema>;

export const desireMatchConfigSchema = z.object({
  playMode: desireMatchPlayModeSchema.default('auto'),
  scene: duoSceneSchema.default('both'),
  maxTemperature: duoTemperatureSchema.default('spicy'),
  theme: desireMatchThemeSchema.default('all'),
  cardCount: z.number().int().min(8).max(20).default(14),
  curiosityChips: z.number().int().min(0).max(3).default(2)
});

export type DesireMatchConfig = z.infer<typeof desireMatchConfigSchema>;
export type DesireMatchResolvedPlayMode = 'pass' | 'split' | 'online';
export type DesireMatchSeatId = 'bottom' | 'top';
export type DesireCardCategory = 'romance' | 'sensory' | 'roleplay' | 'intimate';
export type DesireChoice = 'want' | 'maybe' | 'skip';
export type DesireMatchStage = 'consent' | 'swiping' | 'handoff' | 'reveal' | 'finished';
export type DesireResonanceLevel = 'strong' | 'warm';

export interface DesireCard {
  id: string;
  category: DesireCardCategory;
  temperature: DuoTemperature;
  scene: DuoScene;
  title: string;
  description: string;
  boundaryTags?: DuoBoundaryTag[];
  source?: 'builtin' | 'custom' | 'ai';
}

export interface DesireMatchSeat {
  seatId: DesireMatchSeatId;
  playerId: string;
  name: string;
  avatar: string;
}

export interface DesireResonanceItem {
  card: DesireCard;
  level: DesireResonanceLevel;
  redeemed: boolean;
}

export interface DesireCuriosityPeek {
  id: string;
  seatId: DesireMatchSeatId;
  category: DesireCardCategory;
  matchCount: number;
  createdAt: number;
}

export interface DesireMatchSeed {
  extraCards?: DesireCard[];
}

export interface DesireMatchState {
  config: DesireMatchConfig;
  playMode: DesireMatchResolvedPlayMode;
  stage: DesireMatchStage;
  seats: Record<DesireMatchSeatId, DesireMatchSeat>;
  consentConfirmed: Record<DesireMatchSeatId, boolean>;
  privateBoundaries: Record<DesireMatchSeatId, DuoBoundaryTag[]>;
  seedExtraCards: DesireCard[];
  deck: DesireCard[];
  choices: Record<DesireMatchSeatId, Record<string, DesireChoice>>;
  /** pass 模式下当前持机方 */
  activePassSeat: DesireMatchSeatId;
  curiosityChipsLeft: Record<DesireMatchSeatId, number>;
  curiosityPeeks: DesireCuriosityPeek[];
  blindBoxCardId: string | null;
  redeemedCardIds: string[];
  rngSeed: number;
  startedAt: number;
  updatedAt: number;
}

export interface DesireMatchClientState {
  kind: 'desire-match';
  config: DesireMatchConfig;
  playMode: DesireMatchResolvedPlayMode;
  stage: DesireMatchStage;
  selfSeat: DesireMatchSeatId | null;
  seats: Record<DesireMatchSeatId, DesireMatchSeat>;
  consentConfirmed: Record<DesireMatchSeatId, boolean>;
  myBoundaries: DuoBoundaryTag[];
  mergedBoundaryCount: number;
  deck: DesireCard[];
  totalCards: number;
  myChoices: Record<string, DesireChoice>;
  /** 分屏模式下由单台设备同时展示双端操作，仍按各自进度独立渲染 */
  progress: Record<DesireMatchSeatId, { answered: number; total: number; done: boolean }>;
  activePassSeat: DesireMatchSeatId;
  curiosityChipsLeft: Record<DesireMatchSeatId, number>;
  myCuriosityPeeks: DesireCuriosityPeek[];
  resonances: DesireResonanceItem[];
  blindBoxCard: DesireCard | null;
  categorySummary: Record<DesireCardCategory, number>;
  startedAt: number;
  updatedAt: number;
}

export type DesireMatchAction =
  | {
      type: 'toggle-boundary';
      payload?: { seatId?: DesireMatchSeatId; tag: DuoBoundaryTag };
    }
  | {
      type: 'confirm-consent';
      payload?: { seatId?: DesireMatchSeatId };
    }
  | {
      type: 'submit-choice';
      payload: { seatId?: DesireMatchSeatId; cardId: string; choice: DesireChoice };
    }
  | {
      type: 'undo-choice';
      payload?: { seatId?: DesireMatchSeatId; cardId?: string };
    }
  | {
      type: 'confirm-handoff';
      payload?: Record<string, never>;
    }
  | {
      type: 'use-curiosity-chip';
      payload: { seatId?: DesireMatchSeatId; category: DesireCardCategory };
    }
  | {
      type: 'draw-blind-box';
      payload?: Record<string, never>;
    }
  | {
      type: 'redeem-blind-box';
      payload?: { cardId?: string };
    }
  | {
      type: 'finish-session';
      payload?: Record<string, never>;
    };

export const DESIRE_CATEGORY_META: Record<
  DesireCardCategory,
  { label: string; shortLabel: string; hint: string }
> = {
  romance: {
    label: '浪漫氛围',
    shortLabel: '浪漫',
    hint: '仪式感、眼神与心动氛围营造'
  },
  sensory: {
    label: '感官挑逗',
    shortLabel: '感官',
    hint: '触觉、声控、近距离与呼吸节奏'
  },
  roleplay: {
    label: '角色情境',
    shortLabel: '情境',
    hint: '身份切换、微醺戏码与台词张力'
  },
  intimate: {
    label: '两性偏好',
    shortLabel: '亲密',
    hint: '亲密节奏、主导权与私密边界探索'
  }
};

const TEMP_RANK: Record<DuoTemperature, number> = {
  sweet: 1,
  flirt: 2,
  spicy: 3,
  intimate: 4
};

export const BUILTIN_DESIRE_CARDS: readonly DesireCard[] = [
  // ===== 浪漫氛围 romance =====
  {
    id: 'rom-01',
    category: 'romance',
    temperature: 'sweet',
    scene: 'offline',
    title: '关灯点一支微光蜡烛慢聊',
    description: '把手机反扣 20 分钟，只留暖光和两个人的呼吸声，聊一件一直想对彼此说的小事'
  },
  {
    id: 'rom-02',
    category: 'romance',
    temperature: 'sweet',
    scene: 'both',
    title: '互相给对方取一个今晚专属暗号',
    description: '约定一个只有我们听得懂的词，以后只要说出它，就代表此刻很想靠近对方'
  },
  {
    id: 'rom-03',
    category: 'romance',
    temperature: 'sweet',
    scene: 'online',
    title: '深夜连麦不挂断一起听同一首歌',
    description: '同步戴上耳机循环一首慢歌，在副歌时轮流用低声说一句此刻心里浮现的画面'
  },
  {
    id: 'rom-04',
    category: 'romance',
    temperature: 'flirt',
    scene: 'offline',
    title: '在客厅放慢歌贴身慢舞一曲',
    description: '不用会跳舞，只要手搭在腰间或肩头跟着节拍晃动，额头轻轻靠在一起'
  },
  {
    id: 'rom-05',
    category: 'romance',
    temperature: 'flirt',
    scene: 'both',
    title: '认真夸对方身上三个平时没提过的细节',
    description: '不能敷衍说好看，要具体到锁骨线条、笑起来的尾音、指节或某个小动作'
  },
  {
    id: 'rom-06',
    category: 'romance',
    temperature: 'flirt',
    scene: 'online',
    title: '录一段 15 秒只给对方听的晚安气音',
    description: '靠近麦克风压低声音，用平时不会在别人面前用的温柔语调道晚安',
    boundaryTags: ['media']
  },
  {
    id: 'rom-07',
    category: 'romance',
    temperature: 'spicy',
    scene: 'offline',
    title: '微醺后的 30 秒无声对视',
    description: '面对面坐近到一拳距离，30 秒内不许说话也不许移开视线，看谁先忍不住靠近'
  },
  {
    id: 'rom-08',
    category: 'romance',
    temperature: 'spicy',
    scene: 'both',
    title: '约定一次「今晚由你全权安排」的约会',
    description: '从见面穿什么颜色到今晚的收尾节奏，另一方只需全程信任并配合'
  },
  {
    id: 'rom-09',
    category: 'romance',
    temperature: 'intimate',
    scene: 'offline',
    title: '事后不玩手机的 10 分钟安静拥抱',
    description: '什么都不用急着做，只是紧贴着听彼此心跳慢慢平复下来'
  },
  {
    id: 'rom-10',
    category: 'romance',
    temperature: 'flirt',
    scene: 'offline',
    title: '互相喂对方喝一口微醺饮品',
    description: '共饮同一只杯子，借着微醺氛围把距离一点点拉近'
  },
  {
    id: 'rom-11',
    category: 'romance',
    temperature: 'sweet',
    scene: 'offline',
    title: '十指相扣并互相描摹掌纹',
    description: '放慢速度用指尖沿着对方的指缝和手腕划过，感受皮肤传来的温度'
  },
  {
    id: 'rom-12',
    category: 'romance',
    temperature: 'spicy',
    scene: 'online',
    title: '开微光镜头看对方入睡前的样子',
    description: '只开一盏暖色床头灯，一边轻声聊天一边看着彼此渐渐放松下来',
    boundaryTags: ['media']
  },

  // ===== 感官挑逗 sensory =====
  {
    id: 'sen-01',
    category: 'sensory',
    temperature: 'sweet',
    scene: 'offline',
    title: '闭眼猜对方用指尖碰了哪里',
    description: '一人闭眼放松，另一人用指腹轻点手背、脸颊、耳廓或下巴，猜中换人'
  },
  {
    id: 'sen-02',
    category: 'sensory',
    temperature: 'flirt',
    scene: 'offline',
    title: '贴着耳边用气音说一句直球情话',
    description: '嘴唇离耳廓只有两厘米，不许大声，只用气音把一句平时不好意思直说的话吹进耳朵'
  },
  {
    id: 'sen-03',
    category: 'sensory',
    temperature: 'flirt',
    scene: 'online',
    title: '声控挑战：压低嗓音念一段撩人独白',
    description: '放慢语速贴近麦克风，把对方最容易心软的称呼自然揉进句子里'
  },
  {
    id: 'sen-04',
    category: 'sensory',
    temperature: 'flirt',
    scene: 'offline',
    title: '用指尖慢慢从手腕滑到锁骨边缘',
    description: '刻意放慢到平时三分之一的速度，观察对方呼吸有没有突然停顿半拍'
  },
  {
    id: 'sen-05',
    category: 'sensory',
    temperature: 'spicy',
    scene: 'offline',
    title: '轻吻手背、耳垂或颈侧三选一',
    description: '由体验者闭眼选定安全范围，另一方放慢动作落下一个带着停顿感的轻吻',
    boundaryTags: ['kissing']
  },
  {
    id: 'sen-06',
    category: 'sensory',
    temperature: 'spicy',
    scene: 'offline',
    title: '蒙眼 2 分钟感官引导体验',
    description: '用丝巾或眼罩遮住视线，完全交给对方用声音、温度和轻触带领节奏'
  },
  {
    id: 'sen-07',
    category: 'sensory',
    temperature: 'spicy',
    scene: 'online',
    title: '只用声音描述此刻如果见面想做的第一件事',
    description: '不许含糊带过，从推开门对视的那一秒开始，把画面感一寸寸讲清楚'
  },
  {
    id: 'sen-08',
    category: 'sensory',
    temperature: 'spicy',
    scene: 'offline',
    title: '在耳廓或肩颈处留下轻轻一咬',
    description: '点到为止的轻咬挑逗，重点是出其不意和随后立刻换成温柔轻抚的反差感',
    boundaryTags: ['tease_bite', 'kissing']
  },
  {
    id: 'sen-09',
    category: 'sensory',
    temperature: 'intimate',
    scene: 'offline',
    title: '冰块或温热毛巾的温度反差轻触',
    description: '借一点冰凉或温热的触感沿着手腕与锁骨试探，感受感官瞬间被放大的刺激'
  },
  {
    id: 'sen-10',
    category: 'sensory',
    temperature: 'intimate',
    scene: 'offline',
    title: '全程不许出声的 30 秒亲密贴近',
    description: '一方负责用呼吸与轻吻试探，另一方必须尽量保持安静，谁先忍不住发出声音就算破防',
    boundaryTags: ['kissing']
  },
  {
    id: 'sen-11',
    category: 'sensory',
    temperature: 'intimate',
    scene: 'online',
    title: '连麦同步倒数 30 秒的呼吸共振',
    description: '关掉背景音乐，把麦克风放近，听着彼此放慢的呼吸声说一句最直白的想念'
  },
  {
    id: 'sen-12',
    category: 'sensory',
    temperature: 'flirt',
    scene: 'both',
    title: '互相坦白自己最敏感、最怕被撩的地方',
    description: '可以是耳朵、颈侧、腰窝，也可以是某种特定的语气或称呼，直接把攻略交给对方'
  },

  // ===== 角色情境 roleplay =====
  {
    id: 'rol-01',
    category: 'roleplay',
    temperature: 'sweet',
    scene: 'both',
    title: '假装刚在酒吧偶遇的陌生人重新搭讪',
    description: '忘记你们已经很熟这件事，用带点克制礼貌又暗藏锋芒的方式重新要一次联系方式',
    boundaryTags: ['roleplay']
  },
  {
    id: 'rol-02',
    category: 'roleplay',
    temperature: 'flirt',
    scene: 'both',
    title: '今晚限时 15 分钟切换专属称呼',
    description: '约定一个平时绝对不会叫的称呼（如前辈、老板、小笨蛋等），叫错一次记一笔小惩罚',
    boundaryTags: ['roleplay']
  },
  {
    id: 'rol-03',
    category: 'roleplay',
    temperature: 'flirt',
    scene: 'offline',
    title: '帮对方挑选今晚的居家或约会穿搭',
    description: '打开衣柜亲自挑一件你最想看 TA 穿的衣服或配饰，并说出理由'
  },
  {
    id: 'rol-04',
    category: 'roleplay',
    temperature: 'flirt',
    scene: 'online',
    title: '演一段「吃醋但嘴硬不承认」的 1 分钟小剧场',
    description: '一方假装漫不经心试探，另一方要精准拆穿并用最撩的方式哄回来',
    boundaryTags: ['roleplay']
  },
  {
    id: 'rol-05',
    category: 'roleplay',
    temperature: 'spicy',
    scene: 'both',
    title: '5 分钟「绝对听话指令券」体验',
    description: '在安全边界内，由一方下达温和但带点掌控感的指令，另一方只能回答「好」并照做',
    boundaryTags: ['roleplay']
  },
  {
    id: 'rol-06',
    category: 'roleplay',
    temperature: 'spicy',
    scene: 'offline',
    title: '假装被困在同一间顶层套房的雨夜',
    description: '关掉多余灯光，把窗外想象成暴雨，用半真半假的语气说出平时藏着的那句话',
    boundaryTags: ['roleplay']
  },
  {
    id: 'rol-07',
    category: 'roleplay',
    temperature: 'spicy',
    scene: 'online',
    title: '远程指定一张只发给彼此看的氛围照',
    description: '可以只拍锁骨、手腕、影子和暖光，不必露全脸，但要有让人一眼心动的张力',
    boundaryTags: ['media']
  },
  {
    id: 'rol-08',
    category: 'roleplay',
    temperature: 'intimate',
    scene: 'both',
    title: '互换平时在关系里的主导与被动角色',
    description: '平时更主动的一方今晚彻底放松交出控制权，平时慢热的一方来主导节奏',
    boundaryTags: ['roleplay']
  },
  {
    id: 'rol-09',
    category: 'roleplay',
    temperature: 'intimate',
    scene: 'offline',
    title: '设计一个属于两个人的「深夜暗号与安全词」',
    description: '约定「绿灯继续 / 黄灯放慢 / 红灯暂停」的俏皮暗语，让以后的亲密探索更安心'
  },
  {
    id: 'rol-10',
    category: 'roleplay',
    temperature: 'flirt',
    scene: 'both',
    title: '扮演「嘴上很克制、眼神藏不住」的秘密情人',
    description: '连续三轮对话只能说正经词，但语气和停顿必须让人听出潜台词',
    boundaryTags: ['roleplay']
  },

  // ===== 两性偏好 intimate =====
  {
    id: 'int-01',
    category: 'intimate',
    temperature: 'flirt',
    scene: 'both',
    title: '坦白一次你对我突然起心动念的瞬间',
    description: '不用修饰，具体讲清楚那天我在做什么、穿什么，为什么那一秒让你移不开眼'
  },
  {
    id: 'int-02',
    category: 'intimate',
    temperature: 'flirt',
    scene: 'both',
    title: '聊一聊我们最喜欢的亲密前奏节奏',
    description: '你更偏爱循序渐进的漫长铺垫，还是情绪到位时的突然靠近与失控感'
  },
  {
    id: 'int-03',
    category: 'intimate',
    temperature: 'spicy',
    scene: 'both',
    title: '开灯留一点暖光 vs 全黑只靠触觉',
    description: '对齐彼此在亲密时刻最舒服的光线、音乐与环境偏好，以后不用再猜'
  },
  {
    id: 'int-04',
    category: 'intimate',
    temperature: 'spicy',
    scene: 'both',
    title: '在亲密时更喜欢听到对方说话还是安静呼吸',
    description: '聊聊彼此对耳边低语、夸奖反馈或直白表达的接受度与心动点'
  },
  {
    id: 'int-05',
    category: 'intimate',
    temperature: 'spicy',
    scene: 'offline',
    title: '尝试一次由对方握着手腕引导的节奏',
    description: '轻柔但笃定地握住手腕或揽住腰，在完全知情同意下感受被掌控的安全感'
  },
  {
    id: 'int-06',
    category: 'intimate',
    temperature: 'spicy',
    scene: 'both',
    title: '分享一个一直好奇但没好意思开口的亲密心愿',
    description: '借着双盲机制，把心里藏了很久的小念头放上桌面，只等两颗心同频时兑现'
  },
  {
    id: 'int-07',
    category: 'intimate',
    temperature: 'intimate',
    scene: 'offline',
    title: '今晚把节奏放慢一倍，专注延长前戏互动',
    description: '约定至少前 10 分钟不急着进入下一步，把注意力全部放在呼吸、眼神与轻触上'
  },
  {
    id: 'int-08',
    category: 'intimate',
    temperature: 'intimate',
    scene: 'offline',
    title: '尝试在平时不常互动的新场景制造惊喜',
    description: '比如换个房间、窗边微光或洗完澡后的沙发角落，打破固定套路的新鲜感'
  },
  {
    id: 'int-09',
    category: 'intimate',
    temperature: 'intimate',
    scene: 'both',
    title: '互相给对方写一张「亲密喜好说明书」',
    description: '各自说出 2 个「超加分」的小细节和 1 个「会瞬间出戏」的雷区'
  },
  {
    id: 'int-10',
    category: 'intimate',
    temperature: 'intimate',
    scene: 'online',
    title: '异地深夜连麦：互相当一次对方的声音向导',
    description: '关掉杂音，只用低沉或温柔的语音引导对方放松、呼吸与想象彼此就在身边'
  },
  {
    id: 'int-11',
    category: 'intimate',
    temperature: 'spicy',
    scene: 'offline',
    title: '用 1 分钟深吻替代今晚所有客套开场',
    description: '不急着说话，先用一次认真、慢节奏的吻把所有拉扯直接推向高潮',
    boundaryTags: ['kissing']
  },
  {
    id: 'int-12',
    category: 'intimate',
    temperature: 'intimate',
    scene: 'both',
    title: '聊聊彼此关于过往边界与此刻最安心的方式',
    description: '坦诚表达在亲密关系里哪些照顾会让你彻底卸下防备、感到被珍视',
    boundaryTags: ['ex']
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

function resolvePlayMode(
  requested: DesireMatchPlayMode,
  playerCount: number
): DesireMatchResolvedPlayMode {
  if (requested === 'pass') return 'pass';
  if (requested === 'split') return 'split';
  if (requested === 'online') return playerCount >= 2 ? 'online' : 'pass';
  return playerCount >= 2 ? 'online' : 'pass';
}

function buildSeats(players: GamePlayerSeed[]): Record<DesireMatchSeatId, DesireMatchSeat> {
  const p1 = players[0] ?? { id: 'local-bottom', name: '玩家 A', avatar: '🦊', isAdmin: true };
  const p2 = players[1] ?? { id: 'local-top', name: '另一半', avatar: '🌙', isAdmin: false };
  return {
    bottom: {
      seatId: 'bottom',
      playerId: p1.id,
      name: p1.name,
      avatar: p1.avatar
    },
    top: {
      seatId: 'top',
      playerId: p2.id,
      name: p2.name,
      avatar: p2.avatar
    }
  };
}

function resolveSeatForActor(
  state: DesireMatchState,
  playerId: string,
  requestedSeat?: DesireMatchSeatId
): DesireMatchSeatId | null {
  if (state.playMode === 'online') {
    if (state.seats.bottom.playerId === playerId) return 'bottom';
    if (state.seats.top.playerId === playerId) return 'top';
    return null;
  }
  if (requestedSeat === 'bottom' || requestedSeat === 'top') {
    return requestedSeat;
  }
  if (state.playMode === 'pass') {
    return state.activePassSeat;
  }
  if (state.seats.top.playerId === playerId) return 'top';
  return 'bottom';
}

function getMergedBoundaries(state: DesireMatchState): DuoBoundaryTag[] {
  return Array.from(new Set([...state.privateBoundaries.bottom, ...state.privateBoundaries.top]));
}

function buildDeck(
  config: DesireMatchConfig,
  blockedTags: readonly DuoBoundaryTag[],
  extraCards: readonly DesireCard[],
  rngSeed: number
): { deck: DesireCard[]; seed: number } {
  const maxRank = TEMP_RANK[config.maxTemperature];
  const merged = [...extraCards, ...BUILTIN_DESIRE_CARDS];

  // 去重
  const seen = new Set<string>();
  const uniqueCards: DesireCard[] = [];
  for (const card of merged) {
    if (!seen.has(card.id)) {
      seen.add(card.id);
      uniqueCards.push(card);
    }
  }

  let candidates = filterByDuoSceneAndBoundaries(uniqueCards, config.scene, blockedTags).filter(
    (card) => TEMP_RANK[card.temperature] <= maxRank
  );

  if (config.theme !== 'all') {
    const themed = candidates.filter((card) => card.category === config.theme);
    if (themed.length >= 6) {
      candidates = themed;
    }
  }

  // 若过滤后卡片偏少，放宽温度到相邻档但仍严格尊重禁区与场景
  if (candidates.length < Math.min(config.cardCount, 8)) {
    candidates = filterByDuoSceneAndBoundaries(uniqueCards, config.scene, blockedTags);
  }

  // 最终兜底：仅尊重禁区
  if (candidates.length < 4) {
    candidates = filterByDuoSceneAndBoundaries(uniqueCards, 'both', blockedTags);
  }

  const shuffled = shuffleWithSeed(candidates, rngSeed);
  const picked = shuffled.list.slice(0, Math.min(config.cardCount, shuffled.list.length));
  // 按温度由低到高温和排序，制造渐进氛围
  picked.sort((a, b) => TEMP_RANK[a.temperature] - TEMP_RANK[b.temperature]);
  return { deck: picked, seed: shuffled.seed };
}

function computeResonances(state: DesireMatchState): DesireResonanceItem[] {
  const result: DesireResonanceItem[] = [];
  const redeemedSet = new Set(state.redeemedCardIds);
  for (const card of state.deck) {
    const cBottom = state.choices.bottom[card.id];
    const cTop = state.choices.top[card.id];
    if (!cBottom || !cTop) continue;
    if (cBottom === 'want' && cTop === 'want') {
      result.push({ card, level: 'strong', redeemed: redeemedSet.has(card.id) });
    } else if (
      (cBottom === 'want' && cTop === 'maybe') ||
      (cBottom === 'maybe' && cTop === 'want')
    ) {
      result.push({ card, level: 'warm', redeemed: redeemedSet.has(card.id) });
    }
  }
  // 强烈共振排在前
  result.sort((a, b) => {
    if (a.level !== b.level) return a.level === 'strong' ? -1 : 1;
    return TEMP_RANK[a.card.temperature] - TEMP_RANK[b.card.temperature];
  });
  return result;
}

function isSeatDone(state: DesireMatchState, seatId: DesireMatchSeatId): boolean {
  if (state.deck.length === 0) return true;
  return state.deck.every((card) => Boolean(state.choices[seatId][card.id]));
}

const configFields: GameConfigField[] = [
  {
    key: 'playMode',
    label: '游玩方式',
    description: '自动模式：1 人房默认轮流持机防偷看，2 人房默认双端同步滑卡',
    type: 'select',
    options: [
      { label: '智能匹配（推荐）', value: 'auto' },
      { label: '单机轮流持机（防余光偷看）', value: 'pass' },
      { label: '单机 180° 上下分屏', value: 'split' },
      { label: '双端联机各自滑卡', value: 'online' }
    ]
  },
  {
    key: 'scene',
    label: '互动场景',
    description: '线上连麦会自动过滤纯肢体动作，切换为声音、语言与指令类心愿',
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
    description: '控制本局最高允许出现的心愿尺度，高能档位需双方长按共识解锁',
    type: 'select',
    options: [
      { label: '微甜破冰（轻甜试探）', value: 'sweet' },
      { label: '推拉调情（撩人升温）', value: 'flirt' },
      { label: '热辣挑逗（高能感官）', value: 'spicy' },
      { label: '深夜两性（亲密探索）', value: 'intimate' }
    ]
  },
  {
    key: 'theme',
    label: '探索主题包',
    description: '按关系阶段聚焦特定方向，或选择全主题综合探索',
    type: 'select',
    options: [
      { label: '全主题精选混合', value: 'all' },
      { label: '浪漫氛围专场', value: 'romance' },
      { label: '感官挑逗专场', value: 'sensory' },
      { label: '角色情境专场', value: 'roleplay' },
      { label: '两性偏好专场', value: 'intimate' }
    ]
  },
  {
    key: 'cardCount',
    label: '心愿卡数量',
    description: '每局抽取的心愿卡总数，建议 12 到 16 张节奏最舒服',
    type: 'number',
    min: 8,
    max: 20,
    step: 2
  },
  {
    key: 'curiosityChips',
    label: '好奇信号筹码',
    description: '每人可查某分类共有几条共振命中，而不暴露具体卡片内容',
    type: 'number',
    min: 0,
    max: 3,
    step: 1
  }
];

const meta: GameMeta = {
  id: 'desire-match',
  name: '双盲欲望单',
  category: 'party',
  tagline: '双盲表态零尴尬，只揭晓双方都心动的隐秘共振',
  description:
    '双方各自秘密对心愿卡表态「很想试 / 看氛围 / 先跳过」，结算仅展示双向共振项目，支持禁区静默屏蔽、好奇信号筹码与今晚行动盲盒',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '10-15 分钟',
  tags: ['双人', '双盲探索', '零尴尬'],
  aiPowered: false,
  status: 'ready'
};

export const desireMatchModule: GameModule<
  DesireMatchConfig,
  DesireMatchState,
  DesireMatchClientState,
  DesireMatchAction
> = {
  meta,
  configSchema: desireMatchConfigSchema,
  defaultConfig: desireMatchConfigSchema.parse({}),
  configFields,

  createInitialState({ players, config, now, seed }) {
    const parsedConfig = desireMatchConfigSchema.parse(config);
    const playMode = resolvePlayMode(parsedConfig.playMode, players.length);
    const seats = buildSeats(players);
    const initialSeed = hashString(
      `desire-match:${now}:${seats.bottom.playerId}:${seats.top.playerId}:${parsedConfig.theme}:${parsedConfig.scene}`
    );
    const seedPayload = (seed as DesireMatchSeed | undefined) ?? undefined;
    const extraCards = Array.isArray(seedPayload?.extraCards) ? seedPayload.extraCards : [];
    const built = buildDeck(parsedConfig, [], extraCards, initialSeed);

    return {
      config: parsedConfig,
      playMode,
      stage: 'consent',
      seats,
      consentConfirmed: { bottom: false, top: false },
      privateBoundaries: { bottom: [], top: [] },
      seedExtraCards: extraCards,
      deck: built.deck,
      choices: { bottom: {}, top: {} },
      activePassSeat: 'bottom',
      curiosityChipsLeft: {
        bottom: parsedConfig.curiosityChips,
        top: parsedConfig.curiosityChips
      },
      curiosityPeeks: [],
      blindBoxCardId: null,
      redeemedCardIds: [],
      rngSeed: built.seed,
      startedAt: now,
      updatedAt: now
    };
  },

  reduce(state, action, context) {
    switch (action.type) {
      case 'toggle-boundary': {
        if (state.stage !== 'consent') return { state };
        const parsedTag = duoBoundaryTagSchema.safeParse(action.payload?.tag);
        if (!parsedTag.success) return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };

        const current = state.privateBoundaries[seatId];
        const exists = current.includes(parsedTag.data);
        const nextList = exists
          ? current.filter((t) => t !== parsedTag.data)
          : [...current, parsedTag.data];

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

        // 线下单机轮流持机模式：bottom 确认后切给 top 设置禁区并确认，或单机直接一次双人共同长按
        if (state.playMode !== 'online' && !action.payload?.seatId) {
          nextConfirmed.bottom = true;
          nextConfirmed.top = true;
        }

        const bothConfirmed = nextConfirmed.bottom && nextConfirmed.top;
        if (!bothConfirmed) {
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

        // 双方都已确认，按合并后的私密禁区重建牌堆（不暴露是谁屏蔽了什么）
        const mergedBoundaries = Array.from(
          new Set([...state.privateBoundaries.bottom, ...state.privateBoundaries.top])
        );
        const rebuilt = buildDeck(
          state.config,
          mergedBoundaries,
          state.seedExtraCards,
          state.rngSeed
        );

        return {
          state: {
            ...state,
            consentConfirmed: nextConfirmed,
            deck: rebuilt.deck,
            rngSeed: rebuilt.seed,
            stage: 'swiping',
            activePassSeat: 'bottom',
            updatedAt: context.now
          },
          toast: {
            level: 'success',
            message: `已达成双人共识，抽取了 ${rebuilt.deck.length} 张心愿卡`
          }
        };
      }

      case 'submit-choice': {
        if (state.stage !== 'swiping') return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };
        if (state.playMode === 'pass' && seatId !== state.activePassSeat) {
          return { state };
        }

        const { cardId, choice } = action.payload;
        if (choice !== 'want' && choice !== 'maybe' && choice !== 'skip') {
          return { state };
        }
        if (!state.deck.some((c) => c.id === cardId)) {
          return { state };
        }

        const nextSeatChoices = {
          ...state.choices[seatId],
          [cardId]: choice
        };
        const nextChoices = {
          ...state.choices,
          [seatId]: nextSeatChoices
        };

        const nextState: DesireMatchState = {
          ...state,
          choices: nextChoices,
          updatedAt: context.now
        };

        const bottomDone = isSeatDone(nextState, 'bottom');
        const topDone = isSeatDone(nextState, 'top');

        if (bottomDone && topDone) {
          return {
            state: {
              ...nextState,
              stage: 'reveal'
            },
            toast: {
              level: 'success',
              message: '双方表态已完成，隐秘共振清单已揭晓'
            }
          };
        }

        // 轮流持机模式：bottom 完成后自动进入防偷看交机屏
        if (state.playMode === 'pass' && seatId === 'bottom' && bottomDone && !topDone) {
          return {
            state: {
              ...nextState,
              stage: 'handoff',
              activePassSeat: 'top'
            },
            toast: {
              level: 'info',
              message: `${state.seats.bottom.name} 已完成表态，请把手机交给 ${state.seats.top.name}`
            }
          };
        }

        return { state: nextState };
      }

      case 'undo-choice': {
        if (state.stage !== 'swiping') return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };
        if (state.playMode === 'pass' && seatId !== state.activePassSeat) return { state };

        const currentMap = { ...state.choices[seatId] };
        const targetCardId =
          action.payload?.cardId ??
          [...state.deck].reverse().find((c) => Boolean(currentMap[c.id]))?.id;

        if (!targetCardId || !currentMap[targetCardId]) return { state };
        delete currentMap[targetCardId];

        return {
          state: {
            ...state,
            choices: {
              ...state.choices,
              [seatId]: currentMap
            },
            updatedAt: context.now
          }
        };
      }

      case 'confirm-handoff': {
        if (state.stage !== 'handoff') return { state };
        return {
          state: {
            ...state,
            stage: 'swiping',
            activePassSeat: 'top',
            updatedAt: context.now
          }
        };
      }

      case 'use-curiosity-chip': {
        if (state.stage !== 'swiping' && state.stage !== 'reveal') return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };
        const category = action.payload.category;
        if (!DESIRE_CATEGORY_META[category]) return { state };

        if (state.curiosityChipsLeft[seatId] <= 0) {
          return {
            state,
            toast: { level: 'warn', message: '你的好奇信号筹码已用完' }
          };
        }

        const alreadyPeeked = state.curiosityPeeks.some(
          (p) => p.seatId === seatId && p.category === category
        );
        if (alreadyPeeked) {
          return {
            state,
            toast: { level: 'info', message: '你已经探查过该分类的共振数了' }
          };
        }

        const resonances = computeResonances(state);
        const matchCount = resonances.filter((item) => item.card.category === category).length;

        const peek: DesireCuriosityPeek = {
          id: `peek-${seatId}-${category}-${context.now}`,
          seatId,
          category,
          matchCount,
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            curiosityChipsLeft: {
              ...state.curiosityChipsLeft,
              [seatId]: state.curiosityChipsLeft[seatId] - 1
            },
            curiosityPeeks: [...state.curiosityPeeks, peek],
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message: `「${DESIRE_CATEGORY_META[category].label}」当前已有 ${matchCount} 条双向共振`
          }
        };
      }

      case 'draw-blind-box': {
        if (state.stage !== 'reveal') return { state };
        const resonances = computeResonances(state);
        if (resonances.length === 0) {
          return {
            state,
            toast: { level: 'warn', message: '本局暂无共振卡片可供抽取盲盒' }
          };
        }
        const unredeemed = resonances.filter((r) => !r.redeemed);
        const pool = unredeemed.length > 0 ? unredeemed : resonances;
        const seed = nextSeed(state.rngSeed + context.now);
        const picked = pool[seed % pool.length]!;
        return {
          state: {
            ...state,
            blindBoxCardId: picked.card.id,
            rngSeed: seed,
            updatedAt: context.now
          },
          toast: {
            level: 'success',
            message: `今晚行动盲盒已抽出：「${picked.card.title}」`
          }
        };
      }

      case 'redeem-blind-box': {
        if (state.stage !== 'reveal') return { state };
        const targetId = action.payload?.cardId ?? state.blindBoxCardId;
        if (!targetId) return { state };
        const resonances = computeResonances(state);
        if (!resonances.some((r) => r.card.id === targetId)) return { state };
        if (state.redeemedCardIds.includes(targetId)) return { state };

        return {
          state: {
            ...state,
            redeemedCardIds: [...state.redeemedCardIds, targetId],
            updatedAt: context.now
          },
          toast: {
            level: 'success',
            message: '已记录为今晚已兑现心愿'
          }
        };
      }

      case 'finish-session': {
        if (state.stage !== 'reveal' && state.stage !== 'swiping') return { state };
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
    const selfSeat: DesireMatchSeatId | null =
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

    // 严格双盲裁剪：
    // - 联机模式下只能看到自己的表态与自己的好奇探查
    // - 轮流持机（pass）模式下仅展示当前持机方 activePassSeat 的表态，不泄露另一方
    // - 分屏（split）模式下单设备双人各占半屏，前端按各自进度独立滑卡，myChoices 仅返回当前查看者或 bottom 的
    const visibleSeatForChoices: DesireMatchSeatId | null =
      state.playMode === 'pass' ? state.activePassSeat : selfSeat;

    const myChoices: Record<string, DesireChoice> =
      visibleSeatForChoices && state.stage === 'swiping'
        ? { ...state.choices[visibleSeatForChoices] }
        : {};

    const myBoundaries: DuoBoundaryTag[] = selfSeat ? [...state.privateBoundaries[selfSeat]] : [];

    const total = state.deck.length;
    const bottomAnswered = Object.keys(state.choices.bottom).length;
    const topAnswered = Object.keys(state.choices.top).length;

    const showResonances = state.stage === 'reveal' || state.stage === 'finished';
    const resonances = showResonances ? computeResonances(state) : [];

    const categorySummary: Record<DesireCardCategory, number> = {
      romance: 0,
      sensory: 0,
      roleplay: 0,
      intimate: 0
    };
    for (const item of resonances) {
      categorySummary[item.card.category] += 1;
    }

    const blindBoxCard =
      showResonances && state.blindBoxCardId
        ? (resonances.find((r) => r.card.id === state.blindBoxCardId)?.card ?? null)
        : null;

    const myCuriosityPeeks = selfSeat
      ? state.curiosityPeeks.filter((p) => p.seatId === selfSeat)
      : state.playMode !== 'online'
        ? state.curiosityPeeks
        : [];

    return {
      kind: 'desire-match',
      config: state.config,
      playMode: state.playMode,
      stage: state.stage,
      selfSeat,
      seats: state.seats,
      consentConfirmed: state.consentConfirmed,
      myBoundaries,
      mergedBoundaryCount: getMergedBoundaries(state).length,
      deck: state.deck,
      totalCards: total,
      myChoices,
      progress: {
        bottom: {
          answered: bottomAnswered,
          total,
          done: isSeatDone(state, 'bottom')
        },
        top: {
          answered: topAnswered,
          total,
          done: isSeatDone(state, 'top')
        }
      },
      activePassSeat: state.activePassSeat,
      curiosityChipsLeft: state.curiosityChipsLeft,
      myCuriosityPeeks,
      resonances,
      blindBoxCard,
      categorySummary,
      startedAt: state.startedAt,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    const resonances = computeResonances(state);
    const strongCount = resonances.filter((r) => r.level === 'strong').length;
    const warmCount = resonances.filter((r) => r.level === 'warm').length;
    const redeemedCount = state.redeemedCardIds.length;
    const blindBoxTitle = state.blindBoxCardId
      ? (resonances.find((r) => r.card.id === state.blindBoxCardId)?.card.title ?? null)
      : null;

    return {
      winnerSummary:
        resonances.length > 0
          ? `达成 ${resonances.length} 项双向共振（强烈 ${strongCount} · 轻度 ${warmCount}）`
          : '完成本轮心愿探索',
      topicSummary: blindBoxTitle
        ? `探索 ${state.deck.length} 张心愿卡 · 盲盒「${blindBoxTitle}」`
        : `探索 ${state.deck.length} 张心愿卡 · 已兑现 ${redeemedCount} 项`,
      result: {
        totalCards: state.deck.length,
        resonanceCount: resonances.length,
        strongCount,
        warmCount,
        redeemedCount,
        blindBoxTitle,
        scene: state.config.scene,
        maxTemperature: state.config.maxTemperature
      },
      players: players.slice(0, 2).map((p, idx) => ({
        playerSeatId: p.id,
        roleLabel: idx === 0 ? '探索者 A' : '探索者 B',
        score: resonances.length,
        isWinner: resonances.length > 0
      }))
    };
  }
};
