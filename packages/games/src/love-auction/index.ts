import { z } from 'zod';
import type {
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';

export const LOVE_AUCTION_THEME_PRESETS = [
  '微甜日常',
  '约会特权',
  '语音哄哄',
  '贴心宠溺',
  '脑洞整活',
  '暧昧拉扯',
  '深夜特权'
] as const;

export function parseLoveAuctionThemes(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,，、/\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ).slice(0, 5);
}

export const loveAuctionPlayModeSchema = z.enum(['auto', 'split', 'online']);
export type LoveAuctionPlayMode = z.infer<typeof loveAuctionPlayModeSchema>;

export const loveAuctionTieRuleSchema = z.enum(['tiebreak', 'pass']);
export type LoveAuctionTieRule = z.infer<typeof loveAuctionTieRuleSchema>;

export const loveAuctionConfigSchema = z.object({
  rounds: z.number().int().min(4).max(10).default(6),
  initialChips: z.number().int().min(50).max(200).default(100),
  playMode: loveAuctionPlayModeSchema.default('auto'),
  tieRule: loveAuctionTieRuleSchema.default('tiebreak'),
  mysteryBoxMode: z.boolean().default(false),
  allowReroll: z.boolean().default(true),
  theme: z.string().trim().max(60).default('')
});

export type LoveAuctionConfig = z.infer<typeof loveAuctionConfigSchema>;
export type LoveAuctionOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type LoveAuctionStage = 'bidding' | 'tiebreak' | 'reveal' | 'finished';
export type LoveAuctionSeatId = 'top' | 'bottom';
export type LoveAuctionResolvedPlayMode = 'split' | 'online';
export type LoveAuctionRarity = 'common' | 'featured' | 'rare';

export interface LoveAuctionCard {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  rarity: LoveAuctionRarity;
  suggestedBid: number;
  bluffHint?: string;
  isCustom?: boolean;
}

export interface LoveAuctionInitSeed {
  cards: LoveAuctionCard[];
  origin: LoveAuctionOrigin;
  themeLabel?: string;
}

export interface LoveAuctionSeat {
  seatId: LoveAuctionSeatId;
  playerId: string;
  name: string;
  avatar: string;
}

export interface LoveAuctionBid {
  amount: number;
  lockedAt: number;
}

export interface LoveAuctionWonItem {
  round: number;
  card: LoveAuctionCard;
  winningBid: number;
  opponentBid: number;
  wonViaTiebreak: boolean;
}

export interface LoveAuctionRoundResult {
  round: number;
  card: LoveAuctionCard;
  initialBids: Record<LoveAuctionSeatId, number>;
  tiebreakBids: Record<LoveAuctionSeatId, number> | null;
  finalBids: Record<LoveAuctionSeatId, number>;
  winnerSeatId: LoveAuctionSeatId | null;
  winningBid: number;
  outcome: 'sold' | 'sold-tiebreak' | 'passed-zero' | 'passed-tie';
  chipsAfter: Record<LoveAuctionSeatId, number>;
}

export interface LoveAuctionServerState {
  stage: LoveAuctionStage;
  origin: LoveAuctionOrigin;
  themeLabel: string;
  config: LoveAuctionConfig;
  resolvedPlayMode: LoveAuctionResolvedPlayMode;
  seats: [LoveAuctionSeat, LoveAuctionSeat];
  currentRound: number;
  totalRounds: number;
  cardPool: LoveAuctionCard[];
  nextCardCursor: number;
  customQueue: LoveAuctionCard[];
  currentCard: LoveAuctionCard;
  rerollUsedInRound: number;
  chips: Record<LoveAuctionSeatId, number>;
  bids: Partial<Record<LoveAuctionSeatId, LoveAuctionBid>>;
  /** 平局进入加注博弈时，记录首轮平局出价 */
  tiebreakBaseBids: Record<LoveAuctionSeatId, number> | null;
  revealStartedAt: number | null;
  wonItems: Record<LoveAuctionSeatId, LoveAuctionWonItem[]>;
  lastRoundResult: LoveAuctionRoundResult | null;
  history: LoveAuctionRoundResult[];
  startedAt: number;
}

export interface LoveAuctionClientState {
  kind: 'love-auction';
  stage: LoveAuctionStage;
  origin: LoveAuctionOrigin;
  themeLabel: string;
  resolvedPlayMode: LoveAuctionResolvedPlayMode;
  tieRule: LoveAuctionTieRule;
  allowReroll: boolean;
  initialChips: number;
  seats: [LoveAuctionSeat, LoveAuctionSeat];
  mySeatId: LoveAuctionSeatId | null;
  currentRound: number;
  totalRounds: number;
  isMysteryRound: boolean;
  currentCard: LoveAuctionCard;
  rerollUsedInRound: number;
  customQueueCount: number;
  chips: Record<LoveAuctionSeatId, number>;
  lockedSeatIds: LoveAuctionSeatId[];
  /** 仅返回当前视角自己的已锁定出价（单机分屏下返回 null 避免明文泄露） */
  myBid: LoveAuctionBid | null;
  tiebreakBaseBids: Record<LoveAuctionSeatId, number> | null;
  revealStartedAt: number | null;
  wonItems: Record<LoveAuctionSeatId, LoveAuctionWonItem[]>;
  lastRoundResult: LoveAuctionRoundResult | null;
  history: LoveAuctionRoundResult[];
}

export type LoveAuctionAction =
  | { type: 'submit-bid'; payload?: { seatId?: unknown; amount?: unknown } }
  | { type: 'unlock-bid'; payload?: { seatId?: unknown } }
  | { type: 'reroll-card'; payload?: unknown }
  | {
      type: 'add-custom-card';
      payload?: { title?: unknown; subtitle?: unknown; category?: unknown; suggestedBid?: unknown };
    }
  | { type: 'next-round'; payload?: unknown }
  | { type: 'rename-seat'; payload?: { seatId?: unknown; name?: unknown } };

export const BUILTIN_LOVE_AUCTION_CARDS: LoveAuctionCard[] = [
  // 微甜日常
  {
    id: 'sweet-milk-tea',
    title: '本周奶茶承包券',
    subtitle: '凭券指定任意一家奶茶或咖啡，对方负责买单并送到手边',
    category: '微甜日常',
    rarity: 'common',
    suggestedBid: 18,
    bluffHint: '试探对方最近是不是嘴馋某家新品'
  },
  {
    id: 'sweet-praise-30s',
    title: '无条件夸夸 30 秒',
    subtitle: '当面或语音认真夸对方 30 秒，不能敷衍重复，必须说具体优点',
    category: '微甜日常',
    rarity: 'common',
    suggestedBid: 15,
    bluffHint: '嘴硬的人往往偷偷很想听见被认真夸奖'
  },
  {
    id: 'sweet-photo-avatar',
    title: '情侣头像决定权',
    subtitle: '由赢家挑选一套情侣头像或手机壁纸，双方同步使用至少 3 天',
    category: '微甜日常',
    rarity: 'featured',
    suggestedBid: 22,
    bluffHint: '问问对方敢不敢放手让你挑一张超甜合照'
  },
  {
    id: 'sweet-breakfast',
    title: '爱心早餐投喂券',
    subtitle: '下次见面或周末早晨，由输家准备一份热乎早餐并附带手写便签',
    category: '微甜日常',
    rarity: 'featured',
    suggestedBid: 24,
    bluffHint: '这可是实打实的厨艺与早起考验'
  },
  {
    id: 'sweet-nickname',
    title: '专属爱称体验卡',
    subtitle: '赢家为自己或对方指定一个专属昵称，接下来 24 小时聊天必须使用',
    category: '微甜日常',
    rarity: 'common',
    suggestedBid: 16,
    bluffHint: '喊出肉麻称呼时对方会不会瞬间耳红'
  },
  {
    id: 'sweet-midnight-snack',
    title: '深夜宵夜召唤券',
    subtitle: '任意一个嘴馋的夜晚，召唤对方陪吃或远程点一份指定宵夜',
    category: '微甜日常',
    rarity: 'common',
    suggestedBid: 20,
    bluffHint: '吃货对这张券通常毫无抵抗力'
  },

  // 约会特权
  {
    id: 'date-full-control',
    title: '下次约会全权决定权',
    subtitle: '下次约会的地点、餐厅与行程全由赢家说了算，对方全程配合不扫兴',
    category: '约会特权',
    rarity: 'rare',
    suggestedBid: 35,
    bluffHint: '高价值重头戏，小心对方直接大额抢拍'
  },
  {
    id: 'date-movie-pick',
    title: '电影片单免审券',
    subtitle: '下次一起看电影（影院或连麦同屏），片单与零食由赢家独家拍板',
    category: '约会特权',
    rarity: 'common',
    suggestedBid: 18,
    bluffHint: '看看谁心里已经藏了一部想一起看的片子'
  },
  {
    id: 'date-dress-code',
    title: '约会穿搭指定券',
    subtitle: '为对方挑选下次约会的色系或风格（舒适得体前提下），并合影打卡',
    category: '约会特权',
    rarity: 'featured',
    suggestedBid: 24,
    bluffHint: '偷偷试探对方最想看你穿什么风格'
  },
  {
    id: 'date-sunset-walk',
    title: '落日漫步摄影师券',
    subtitle: '选一个好天气出门散步，对方全程担任专属摄影师拍到满意为止',
    category: '约会特权',
    rarity: 'featured',
    suggestedBid: 25,
    bluffHint: '不限张数、负责找角度和修图才算过关'
  },
  {
    id: 'date-surprise-box',
    title: '50 元惊喜盲盒约会',
    subtitle: '由输家在 50 元预算内策划一次小惊喜（小礼物或创意打卡）并兑现',
    category: '约会特权',
    rarity: 'rare',
    suggestedBid: 28,
    bluffHint: '考验用心程度的浪漫盲盒，值得争一争'
  },
  {
    id: 'date-weekend-escape',
    title: '城市微逃离优先券',
    subtitle: '下次有空闲周末时，优先执行赢家提议的周边短途游或探店计划',
    category: '约会特权',
    rarity: 'rare',
    suggestedBid: 32,
    bluffHint: '筹码充足的话可以趁对方犹豫时果断拿下'
  },

  // 语音哄哄
  {
    id: 'voice-sleep-call',
    title: '随时召唤语音哄睡一次',
    subtitle: '睡前可随时召唤对方打语音电话，讲故事、闲聊或轻声陪伴到入睡',
    category: '语音哄哄',
    rarity: 'rare',
    suggestedBid: 30,
    bluffHint: '深夜连麦最让人心软的特权券'
  },
  {
    id: 'voice-sing-song',
    title: '专属点歌清唱券',
    subtitle: '指定一首喜欢的歌，对方在语音里或当面认真唱完副歌部分',
    category: '语音哄哄',
    rarity: 'featured',
    suggestedBid: 22,
    bluffHint: '可以故意放风说自己要选一首高难度情歌'
  },
  {
    id: 'voice-goodnight-note',
    title: '连续 3 天语音晚安卡',
    subtitle: '连续 3 个晚上发一段不少于 15 秒的专属语音晚安，内容不重样',
    category: '语音哄哄',
    rarity: 'featured',
    suggestedBid: 24,
    bluffHint: '每天睡前都能收到的小仪式感'
  },
  {
    id: 'voice-confession-line',
    title: '台词念白心动券',
    subtitle: '由赢家挑选一句电影或小说里的心动台词，对方用最温柔的语气朗读',
    category: '语音哄哄',
    rarity: 'common',
    suggestedBid: 18,
    bluffHint: '声控选手通常会在这张卡上暗暗加码'
  },
  {
    id: 'voice-vent-pass',
    title: '情绪树洞无条件站队券',
    subtitle: '下次心情不好时使用，对方不讲大道理，全程温柔倾听并无条件站你这边',
    category: '语音哄哄',
    rarity: 'rare',
    suggestedBid: 28,
    bluffHint: '平时再理性的人也会想要一张专属护短卡'
  },
  {
    id: 'voice-morning-call',
    title: '温柔人工叫早券',
    subtitle: '指定一个需要早起的日子，由对方亲自打电话温柔叫醒并提醒天气',
    category: '语音哄哄',
    rarity: 'common',
    suggestedBid: 16,
    bluffHint: '赖床星人的救命稻草'
  },

  // 贴心宠溺
  {
    id: 'care-massage-15m',
    title: '肩颈按摩 15 分钟券',
    subtitle: '下次见面由对方认真提供 15 分钟肩颈或手部放松按摩，不得偷懒',
    category: '贴心宠溺',
    rarity: 'featured',
    suggestedBid: 25,
    bluffHint: '打工人看到这张券很难不心动'
  },
  {
    id: 'care-no-phone-hour',
    title: '专心陪我 1 小时券',
    subtitle: '约定 1 小时完全放下手机消息，专心聊天、散步或一起做一件事',
    category: '贴心宠溺',
    rarity: 'featured',
    suggestedBid: 22,
    bluffHint: '高质量陪伴比任何礼物都珍贵'
  },
  {
    id: 'care-handwritten-letter',
    title: '手写小情书一封',
    subtitle: '对方认真手写一页纸的心里话或近期最让你心动的瞬间，下次见面交付',
    category: '贴心宠溺',
    rarity: 'rare',
    suggestedBid: 30,
    bluffHint: '字迹与纸张的温度最适合收藏留念'
  },
  {
    id: 'care-chore-pass',
    title: '小事免做豁免券',
    subtitle: '拿快递、洗碗或跑腿买东西等一件日常小事，凭券直接交由对方代劳',
    category: '贴心宠溺',
    rarity: 'common',
    suggestedBid: 18,
    bluffHint: '实用派必争的生活便利卡'
  },
  {
    id: 'care-hug-recharge',
    title: '1 分钟深拥充电券',
    subtitle: '下次见面时随时亮券，立刻获得一个不松手、不看手机的 60 秒拥抱',
    category: '贴心宠溺',
    rarity: 'featured',
    suggestedBid: 24,
    bluffHint: '嘴上说不用，其实可能偷偷出高价'
  },
  {
    id: 'care-wish-coupon',
    title: '空白心愿特权券',
    subtitle: '在双方都舒适的前提下，赢家可填写一个合理小愿望，对方 7 天内兑现',
    category: '贴心宠溺',
    rarity: 'rare',
    suggestedBid: 36,
    bluffHint: '全场含金量最高的万能券，注意保留筹码'
  },

  // 脑洞整活
  {
    id: 'fun-truth-question',
    title: '诚实一问特权券',
    subtitle: '向对方提一个一直好奇但没问出口的问题，对方必须真诚作答不可敷衍',
    category: '脑洞整活',
    rarity: 'featured',
    suggestedBid: 24,
    bluffHint: '暧昧期破冰神器，看看谁更想知道对方的秘密'
  },
  {
    id: 'fun-ugly-selfie',
    title: '专属搞怪自拍珍藏券',
    subtitle: '对方现拍一张只发给你的可爱搞怪自拍（仅限私藏不可外传）',
    category: '脑洞整活',
    rarity: 'common',
    suggestedBid: 15,
    bluffHint: '偶像包袱重的一方可能会花大价钱防身'
  },
  {
    id: 'fun-roleplay-10m',
    title: '10 分钟甜宠剧本券',
    subtitle: '由赢家指定一个轻松角色设定（如管家、学长、粉丝），对方配合互动 10 分钟',
    category: '脑洞整活',
    rarity: 'featured',
    suggestedBid: 20,
    bluffHint: '社牛和戏精最爱的一张整活牌'
  },
  {
    id: 'fun-draw-portrait',
    title: '灵魂画手肖像券',
    subtitle: '用纸笔或手机涂鸦画一幅对方的专属画像并签名，画风不限但要走心',
    category: '脑洞整活',
    rarity: 'common',
    suggestedBid: 14,
    bluffHint: '画得越抽象，往往笑得越开心'
  },
  {
    id: 'fun-secret-playlist',
    title: '定制 5 首私藏歌单券',
    subtitle: '对方挑选 5 首代表此刻心情或想分享给你的歌，并写下每首歌的推荐理由',
    category: '脑洞整活',
    rarity: 'featured',
    suggestedBid: 20,
    bluffHint: '通过歌单悄悄走进对方的精神世界'
  },
  {
    id: 'fun-veto-pass',
    title: '小赌约反悔豁免券',
    subtitle: '未来两人打小赌或猜拳输了时，凭券可免除一次轻量惩罚',
    category: '脑洞整活',
    rarity: 'rare',
    suggestedBid: 26,
    bluffHint: '留着当底牌，关键时刻能救命'
  },
  // 暧昧拉扯
  {
    id: 'flirt-whisper-30s',
    title: '贴耳气音 30 秒夸夸券',
    subtitle: '对方压低嗓音贴近耳畔或麦克风，用 30 秒只夸你最撩人的细节，不许敷衍',
    category: '暧昧拉扯',
    rarity: 'featured',
    suggestedBid: 24,
    bluffHint: '声音控毫无抵抗力的一张牌'
  },
  {
    id: 'flirt-nickname-night',
    title: '今晚专属称呼支配券',
    subtitle: '今晚剩余时间里，对方每次叫你必须使用你指定的专属暧昧称呼，喊错罚一次轻吻或情话',
    category: '暧昧拉扯',
    rarity: 'common',
    suggestedBid: 18,
    bluffHint: '看似温和，喊起来杀伤力极大'
  },
  {
    id: 'flirt-truth-pass',
    title: '随时打断追问真心券',
    subtitle: '今晚任意时刻可凭券问一个对方平时躲避的暧昧问题，必须看着你的眼睛如实作答',
    category: '暧昧拉扯',
    rarity: 'rare',
    suggestedBid: 32,
    bluffHint: '拿来破防嘴硬的 TA 最好用'
  },
  {
    id: 'flirt-stare-hug',
    title: '无条件贴近对视 20 秒券',
    subtitle: '线下额头轻抵或牵手对视 20 秒不许躲闪；线上改为镜头对视或呼吸声贴麦 20 秒',
    category: '暧昧拉扯',
    rarity: 'featured',
    suggestedBid: 22,
    bluffHint: '沉默本身就是最强的推拉'
  },
  {
    id: 'flirt-outfit-pick',
    title: '下次约会穿搭指定券',
    subtitle: '由中标方指定对方下次约会或今晚拍照的一件穿搭风格，对方需认真配合兑现',
    category: '暧昧拉扯',
    rarity: 'featured',
    suggestedBid: 26,
    bluffHint: '提前埋下下次见面的心动伏笔'
  },
  {
    id: 'flirt-jealous-claim',
    title: '宣示主权一条龙券',
    subtitle: '对方为你换上 24 小时专属情侣头像、备注或发一条仅你可见的心动专属动态',
    category: '暧昧拉扯',
    rarity: 'common',
    suggestedBid: 20,
    bluffHint: '暗戳戳的偏爱最让人上头'
  },
  // 深夜特权
  {
    id: 'intimate-five-min-lead',
    title: '今晚 5 分钟全权主导券',
    subtitle: '在双方安全边界内，由你全权指挥今晚 5 分钟的亲密节奏与互动方式，对方只管配合',
    category: '深夜特权',
    rarity: 'rare',
    suggestedBid: 38,
    bluffHint: '全场含金量最高的王炸特权之一'
  },
  {
    id: 'intimate-blindfold-sensory',
    title: '闭眼 60 秒感官体验券',
    subtitle: '对方闭上眼睛 60 秒，由你用声音、轻触或轻吻带 TA 体验一段慢节奏感官引导',
    category: '深夜特权',
    rarity: 'rare',
    suggestedBid: 34,
    bluffHint: '剥夺视觉后，每一次靠近都会放大十倍'
  },
  {
    id: 'intimate-kiss-anytime',
    title: '随时叫停索吻券',
    subtitle:
      '今晚任意聊天或游戏瞬间出示此券，对方必须立刻暂停当前动作，给你一个认真的吻（线上改为 10 秒专属情话语音）',
    category: '深夜特权',
    rarity: 'featured',
    suggestedBid: 30,
    bluffHint: '突如其来的打断最容易心跳漏拍'
  },
  {
    id: 'intimate-wishlist-one',
    title: '私密心愿优先兑现券',
    subtitle: '说出你一直想和对方尝试的一个浪漫或亲密小情境，对方承诺在近期认真配合完成一次',
    category: '深夜特权',
    rarity: 'rare',
    suggestedBid: 40,
    bluffHint: '把平时不好意思开口的心愿堂堂正正拍回家'
  },
  {
    id: 'intimate-private-photo',
    title: '深夜氛围专属留影券',
    subtitle: '在双方舒适尺度内，对方为你拍一张只发给你、充满微醺氛围感的专属照片或小视频',
    category: '深夜特权',
    rarity: 'featured',
    suggestedBid: 28,
    bluffHint: '异地连麦与热恋期都极受欢迎'
  },
  {
    id: 'intimate-massage-slow',
    title: '慢节奏肩颈手部舒缓券',
    subtitle: '对方为你进行 10 分钟不许看手机的慢节奏肩颈或手部按摩，边按边低声聊天',
    category: '深夜特权',
    rarity: 'common',
    suggestedBid: 24,
    bluffHint: '最自然也最容易升温的肢体靠近'
  }
];

function normalizeSeatId(raw: unknown): LoveAuctionSeatId | null {
  return raw === 'top' || raw === 'bottom' ? raw : null;
}

function normalizeRarity(raw: unknown): LoveAuctionRarity {
  if (raw === 'rare' || raw === 'featured' || raw === 'common') return raw;
  return 'featured';
}

function shuffleList<T>(items: T[]): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = next[i]!;
    next[i] = next[j]!;
    next[j] = tmp;
  }
  return next;
}

function buildBuiltinDeck(themeRaw: string, needed: number): LoveAuctionCard[] {
  const themes = parseLoveAuctionThemes(themeRaw);
  const matched =
    themes.length > 0
      ? BUILTIN_LOVE_AUCTION_CARDS.filter((c) => themes.includes(c.category))
      : BUILTIN_LOVE_AUCTION_CARDS;
  const primary = matched.length > 0 ? matched : BUILTIN_LOVE_AUCTION_CARDS;
  const pool: LoveAuctionCard[] = [];
  const seen = new Set<string>();
  for (const list of [shuffleList(primary), shuffleList(BUILTIN_LOVE_AUCTION_CARDS)]) {
    for (const card of list) {
      if (pool.length >= needed) break;
      if (!seen.has(card.title)) {
        seen.add(card.title);
        pool.push({ ...card });
      }
    }
    if (pool.length >= needed) break;
  }
  return pool;
}

function parseSeed(seed: unknown, needed: number, themeRaw: string): LoveAuctionInitSeed {
  if (seed && typeof seed === 'object' && !Array.isArray(seed)) {
    const obj = seed as Partial<LoveAuctionInitSeed>;
    if (Array.isArray(obj.cards) && obj.cards.length > 0) {
      const valid: LoveAuctionCard[] = [];
      const seen = new Set<string>();
      for (let i = 0; i < obj.cards.length; i += 1) {
        const item = obj.cards[i];
        if (!item || typeof item !== 'object') continue;
        const title = typeof item.title === 'string' ? item.title.trim() : '';
        const subtitle = typeof item.subtitle === 'string' ? item.subtitle.trim() : '';
        if (!title || !subtitle || seen.has(title)) continue;
        seen.add(title);
        const suggested =
          typeof item.suggestedBid === 'number' && Number.isFinite(item.suggestedBid)
            ? Math.max(5, Math.min(80, Math.round(item.suggestedBid)))
            : 20;
        valid.push({
          id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `card-${i + 1}`,
          title: title.slice(0, 24),
          subtitle: subtitle.slice(0, 80),
          category:
            typeof item.category === 'string' && item.category.trim()
              ? item.category.trim().slice(0, 16)
              : '约会特权',
          rarity: normalizeRarity(item.rarity),
          suggestedBid: suggested,
          bluffHint:
            typeof item.bluffHint === 'string' && item.bluffHint.trim()
              ? item.bluffHint.trim().slice(0, 50)
              : undefined,
          isCustom: Boolean(item.isCustom)
        });
      }
      if (valid.length > 0) {
        if (valid.length < needed) {
          const fill = buildBuiltinDeck(themeRaw, needed + 4);
          for (const card of fill) {
            if (valid.length >= needed) break;
            if (!seen.has(card.title)) {
              seen.add(card.title);
              valid.push(card);
            }
          }
        }
        return {
          cards: valid,
          origin:
            obj.origin === 'ai' || obj.origin === 'ai-fallback' || obj.origin === 'builtin'
              ? obj.origin
              : 'builtin',
          themeLabel:
            typeof obj.themeLabel === 'string' && obj.themeLabel.trim()
              ? obj.themeLabel.trim()
              : '综合特权'
        };
      }
    }
  }

  const themes = parseLoveAuctionThemes(themeRaw);
  return {
    cards: buildBuiltinDeck(themeRaw, needed),
    origin: 'builtin',
    themeLabel: themes.length > 0 ? themes.join(' / ') : '综合特权'
  };
}

function buildSeats(
  players: GamePlayerSeed[],
  resolvedPlayMode: LoveAuctionResolvedPlayMode
): [LoveAuctionSeat, LoveAuctionSeat] {
  const first = players[0] ?? {
    id: 'host',
    name: '玩家 A',
    avatar: '🎭',
    isAdmin: true
  };
  const second = players[1];

  if (resolvedPlayMode === 'online' && second) {
    return [
      { seatId: 'top', playerId: second.id, name: second.name, avatar: second.avatar },
      { seatId: 'bottom', playerId: first.id, name: first.name, avatar: first.avatar }
    ];
  }

  return [
    {
      seatId: 'top',
      playerId: second ? second.id : `${first.id}:partner`,
      name: second ? second.name : '对面 TA',
      avatar: second ? second.avatar : '💌'
    },
    {
      seatId: 'bottom',
      playerId: first.id,
      name: first.name,
      avatar: first.avatar
    }
  ];
}

function isParticipant(
  state: LoveAuctionServerState,
  context: { playerId: string; isAdmin: boolean }
): boolean {
  return context.isAdmin || state.seats.some((s) => s.playerId === context.playerId);
}

function resolveSeatForActor(
  state: LoveAuctionServerState,
  context: { playerId: string; isAdmin: boolean },
  payloadSeatId: unknown
): LoveAuctionSeatId | null {
  if (state.resolvedPlayMode === 'split') {
    if (!isParticipant(state, context)) return null;
    return normalizeSeatId(payloadSeatId);
  }
  const matched = state.seats.find((s) => s.playerId === context.playerId);
  return matched ? matched.seatId : null;
}

function drawNextCard(state: LoveAuctionServerState): {
  card: LoveAuctionCard;
  nextCardCursor: number;
  customQueue: LoveAuctionCard[];
} {
  if (state.customQueue.length > 0) {
    const [nextCustom, ...rest] = state.customQueue;
    if (nextCustom) {
      return {
        card: nextCustom,
        nextCardCursor: state.nextCardCursor,
        customQueue: rest
      };
    }
  }

  const nextIndex = state.nextCardCursor;
  const fallback =
    BUILTIN_LOVE_AUCTION_CARDS[nextIndex % BUILTIN_LOVE_AUCTION_CARDS.length] ??
    BUILTIN_LOVE_AUCTION_CARDS[0]!;
  const card = state.cardPool[nextIndex] ?? fallback;
  return {
    card,
    nextCardCursor: nextIndex + 1,
    customQueue: state.customQueue
  };
}

export function getLoveAuctionStyleTitle(params: {
  wonCount: number;
  spentChips: number;
  initialChips: number;
  totalRounds: number;
}): string {
  const { wonCount, spentChips, initialChips, totalRounds } = params;
  const spendRatio = initialChips > 0 ? spentChips / initialChips : 0;
  if (wonCount === 0) return '佛系观望派';
  if (wonCount >= Math.ceil(totalRounds * 0.65)) return '满载而归收藏家';
  if (spendRatio >= 0.85) return '豪掷千金心动派';
  if (wonCount >= 2 && spendRatio <= 0.45) return '精打细算捡漏王';
  return '拉扯博弈节奏师';
}

function settleCurrentBids(state: LoveAuctionServerState, now: number): LoveAuctionServerState {
  const topBid = state.bids.top;
  const bottomBid = state.bids.bottom;
  if (!topBid || !bottomBid) return state;

  const isTiebreakRound = state.stage === 'tiebreak';
  const topAmount = topBid.amount;
  const bottomAmount = bottomBid.amount;

  // 首轮平局且配置了加注博弈，且双方均大于 0 时进入一次加注决胜轮
  if (
    !isTiebreakRound &&
    topAmount === bottomAmount &&
    topAmount > 0 &&
    state.config.tieRule === 'tiebreak'
  ) {
    return {
      ...state,
      stage: 'tiebreak',
      tiebreakBaseBids: { top: topAmount, bottom: bottomAmount },
      bids: {}
    };
  }

  const initialBids: Record<LoveAuctionSeatId, number> = state.tiebreakBaseBids ?? {
    top: topAmount,
    bottom: bottomAmount
  };
  const tiebreakBids: Record<LoveAuctionSeatId, number> | null = isTiebreakRound
    ? { top: topAmount, bottom: bottomAmount }
    : null;
  const finalBids: Record<LoveAuctionSeatId, number> = {
    top: topAmount,
    bottom: bottomAmount
  };

  let winnerSeatId: LoveAuctionSeatId | null = null;
  let winningBid = 0;
  let outcome: LoveAuctionRoundResult['outcome'];

  if (topAmount === 0 && bottomAmount === 0) {
    outcome = 'passed-zero';
  } else if (topAmount === bottomAmount) {
    outcome = 'passed-tie';
  } else {
    winnerSeatId = topAmount > bottomAmount ? 'top' : 'bottom';
    winningBid = winnerSeatId === 'top' ? topAmount : bottomAmount;
    outcome = isTiebreakRound ? 'sold-tiebreak' : 'sold';
  }

  const nextChips: Record<LoveAuctionSeatId, number> = { ...state.chips };
  const nextWonItems: Record<LoveAuctionSeatId, LoveAuctionWonItem[]> = {
    top: [...state.wonItems.top],
    bottom: [...state.wonItems.bottom]
  };

  if (winnerSeatId) {
    nextChips[winnerSeatId] = Math.max(0, nextChips[winnerSeatId] - winningBid);
    const opponentSeatId: LoveAuctionSeatId = winnerSeatId === 'top' ? 'bottom' : 'top';
    nextWonItems[winnerSeatId].push({
      round: state.currentRound,
      card: state.currentCard,
      winningBid,
      opponentBid: finalBids[opponentSeatId],
      wonViaTiebreak: isTiebreakRound
    });
  }

  const result: LoveAuctionRoundResult = {
    round: state.currentRound,
    card: state.currentCard,
    initialBids,
    tiebreakBids,
    finalBids,
    winnerSeatId,
    winningBid,
    outcome,
    chipsAfter: nextChips
  };

  return {
    ...state,
    stage: 'reveal',
    chips: nextChips,
    wonItems: nextWonItems,
    revealStartedAt: now,
    lastRoundResult: result,
    history: [...state.history, result]
  };
}

export const loveAuctionMeta: GameMeta = {
  id: 'love-auction',
  name: '心动拍卖会',
  category: 'party',
  tagline: '双人木质筹码暗拍约会特权券，心理博弈拉扯，局末导出专属约定清单',
  description:
    '每人手握等量木质心动筹码，围绕「约会全权决定权」「随时语音哄睡」等特权券展开暗拍竞价；支持单机 180° 上下分屏防偷看、线上语音试探拉扯、平局加注博弈与自定义拍品，局末一键导出约定清单',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '8-15 分钟',
  tags: ['双人博弈', '单机分屏', '约定清单'],
  aiPowered: true,
  status: 'ready'
};

export const loveAuctionConfigFields: GameConfigField[] = [
  {
    key: 'rounds',
    label: '拍卖轮次',
    description: '整局共上架几张约会特权券，推荐 6-8 轮节奏最刺激',
    type: 'number',
    min: 4,
    max: 10,
    step: 1
  },
  {
    key: 'initialChips',
    label: '初始心动筹码',
    description: '双方开局各自获得的木质筹码数量，价高者扣筹码，输家保留实力',
    type: 'number',
    min: 50,
    max: 200,
    step: 10
  },
  {
    key: 'playMode',
    label: '设备场景',
    description: '自动模式：1 人建房即开单机 180° 上下分屏，2 人入房自动双端联机暗拍',
    type: 'select',
    options: [
      { label: '自动适配（推荐）', value: 'auto' },
      { label: '单机上下分屏（一台手机面对面）', value: 'split' },
      { label: '双端联机暗拍（两人各持手机）', value: 'online' }
    ]
  },
  {
    key: 'tieRule',
    label: '平局裁决规则',
    description: '当双方非零出价完全相同时，进入加注决胜轮还是直接流拍',
    type: 'select',
    options: [
      { label: '加注博弈（再暗拍一次定胜负）', value: 'tiebreak' },
      { label: '直接流拍（双方均不扣筹码）', value: 'pass' }
    ]
  },
  {
    key: 'mysteryBoxMode',
    label: '暗盒盲拍轮次',
    description: '开启后第 3 轮与终局轮隐藏拍品标题，仅凭分类标签与估价暗拍，落槌翻面揭晓',
    type: 'boolean'
  },
  {
    key: 'allowReroll',
    label: '允许更换拍品',
    description: '对当前特权券不感兴趣时，每轮最多免费更换 2 次拍品',
    type: 'boolean'
  },
  {
    key: 'theme',
    label: '拍品风格（可选）',
    description: '可点选微甜日常、约会特权、语音哄哄等分类，留空则综合混搭',
    type: 'text',
    placeholder: '如：约会特权、语音哄哄，留空综合混搭',
    maxLength: 60
  }
];

export const loveAuctionModule: GameModule<
  LoveAuctionConfig,
  LoveAuctionServerState,
  LoveAuctionClientState,
  LoveAuctionAction
> = {
  meta: loveAuctionMeta,
  configSchema: loveAuctionConfigSchema,
  defaultConfig: {
    rounds: 6,
    initialChips: 100,
    playMode: 'auto',
    tieRule: 'tiebreak',
    mysteryBoxMode: false,
    allowReroll: true,
    theme: ''
  },
  configFields: loveAuctionConfigFields,

  createInitialState({ players, config, now, seed }) {
    const parsed = loveAuctionConfigSchema.parse(config);
    const resolvedPlayMode: LoveAuctionResolvedPlayMode =
      parsed.playMode === 'split'
        ? 'split'
        : parsed.playMode === 'online' && players.length >= 2
          ? 'online'
          : players.length >= 2
            ? 'online'
            : 'split';

    const needed = parsed.rounds * 2 + 4;
    const initSeed = parseSeed(seed, needed, parsed.theme);
    const seats = buildSeats(players, resolvedPlayMode);
    const currentCard = initSeed.cards[0] ?? BUILTIN_LOVE_AUCTION_CARDS[0]!;

    return {
      stage: 'bidding',
      origin: initSeed.origin,
      themeLabel: initSeed.themeLabel ?? '综合特权',
      config: parsed,
      resolvedPlayMode,
      seats,
      currentRound: 1,
      totalRounds: parsed.rounds,
      cardPool: initSeed.cards,
      nextCardCursor: 1,
      customQueue: [],
      currentCard,
      rerollUsedInRound: 0,
      chips: {
        top: parsed.initialChips,
        bottom: parsed.initialChips
      },
      bids: {},
      tiebreakBaseBids: null,
      revealStartedAt: null,
      wonItems: {
        top: [],
        bottom: []
      },
      lastRoundResult: null,
      history: [],
      startedAt: now
    };
  },

  reduce(state, action, context) {
    if (action.type === 'rename-seat') {
      if (state.resolvedPlayMode !== 'split') {
        throw new Error('仅单机分屏模式支持直接修改双人昵称');
      }
      if (!isParticipant(state, context)) {
        throw new Error('仅本局参与者可修改席位昵称');
      }
      const seatId = normalizeSeatId(action.payload?.seatId);
      const rawName = typeof action.payload?.name === 'string' ? action.payload.name.trim() : '';
      if (!seatId) throw new Error('无效座位');
      if (!rawName || rawName.length > 16) {
        throw new Error('昵称长度需在 1-16 字之间');
      }
      const nextSeats: [LoveAuctionSeat, LoveAuctionSeat] = [
        state.seats[0].seatId === seatId ? { ...state.seats[0], name: rawName } : state.seats[0],
        state.seats[1].seatId === seatId ? { ...state.seats[1], name: rawName } : state.seats[1]
      ];
      return {
        state: { ...state, seats: nextSeats },
        toast: { level: 'success', message: `已更新昵称为「${rawName}」` }
      };
    }

    if (action.type === 'add-custom-card') {
      if (state.stage === 'finished') {
        throw new Error('本局拍卖已结束');
      }
      if (!isParticipant(state, context)) {
        throw new Error('仅本局参与者可添加自定义拍品');
      }
      if (state.customQueue.length >= 6) {
        throw new Error('自定义拍品队列已满（最多 6 张）');
      }
      const title = typeof action.payload?.title === 'string' ? action.payload.title.trim() : '';
      const subtitle =
        typeof action.payload?.subtitle === 'string' ? action.payload.subtitle.trim() : '';
      const category =
        typeof action.payload?.category === 'string' && action.payload.category.trim()
          ? action.payload.category.trim().slice(0, 12)
          : '专属约定';
      const rawSuggested = Number(action.payload?.suggestedBid);
      const suggestedBid = Number.isFinite(rawSuggested)
        ? Math.max(5, Math.min(state.config.initialChips, Math.round(rawSuggested)))
        : 25;

      if (title.length < 2 || title.length > 24) {
        throw new Error('特权券名称需在 2-24 字之间');
      }
      if (subtitle.length < 2 || subtitle.length > 80) {
        throw new Error('兑现说明需在 2-80 字之间');
      }

      const customCard: LoveAuctionCard = {
        id: `custom-${context.now}-${state.customQueue.length + 1}`,
        title,
        subtitle,
        category,
        rarity: 'rare',
        suggestedBid,
        bluffHint: '你们亲手写下的专属约定，看看谁更想收入囊中',
        isCustom: true
      };

      // 若当前正处于暗拍且双方都尚未锁定，直接可放入队列首位并在下一轮或换卡时登场
      return {
        state: {
          ...state,
          customQueue: [...state.customQueue, customCard]
        },
        toast: { level: 'success', message: `已加入拍品队列：「${title}」` }
      };
    }

    if (action.type === 'submit-bid') {
      if (state.stage !== 'bidding' && state.stage !== 'tiebreak') {
        throw new Error('当前阶段不可出价');
      }
      const seatId = resolveSeatForActor(state, context, action.payload?.seatId);
      if (!seatId) {
        throw new Error('当前身份无法提交出价');
      }
      const rawAmount = Number(action.payload?.amount);
      if (!Number.isInteger(rawAmount) || rawAmount < 0) {
        throw new Error('出价必须为非负整数');
      }
      const maxChips = state.chips[seatId];
      if (rawAmount > maxChips) {
        throw new Error(`出价不能超过当前剩余筹码（${maxChips}）`);
      }

      const nextBids: Partial<Record<LoveAuctionSeatId, LoveAuctionBid>> = {
        ...state.bids,
        [seatId]: {
          amount: rawAmount,
          lockedAt: context.now
        }
      };

      const updated: LoveAuctionServerState = {
        ...state,
        bids: nextBids
      };

      if (nextBids.top && nextBids.bottom) {
        const settled = settleCurrentBids(updated, context.now);
        if (settled.stage === 'tiebreak') {
          return {
            state: settled,
            toast: {
              level: 'info',
              message: `双方同出 ${rawAmount} 筹码！进入加注博弈轮`
            }
          };
        }
        return { state: settled };
      }

      const actorSeat = state.seats.find((s) => s.seatId === seatId);
      return {
        state: updated,
        toast: {
          level: 'info',
          message: `${actorSeat?.name ?? '一方'}已封存暗拍出价`
        }
      };
    }

    if (action.type === 'unlock-bid') {
      if (state.stage !== 'bidding' && state.stage !== 'tiebreak') {
        throw new Error('当前阶段不可撤回出价');
      }
      const seatId = resolveSeatForActor(state, context, action.payload?.seatId);
      if (!seatId) {
        throw new Error('当前身份无法撤回出价');
      }
      if (!state.bids[seatId]) {
        return { state };
      }
      const nextBids = { ...state.bids };
      delete nextBids[seatId];
      return {
        state: {
          ...state,
          bids: nextBids
        }
      };
    }

    if (action.type === 'reroll-card') {
      if (state.stage !== 'bidding') {
        throw new Error('仅在首轮暗拍阶段可更换拍品');
      }
      if (!isParticipant(state, context)) {
        throw new Error('仅本局参与者可更换拍品');
      }
      if (!state.config.allowReroll) {
        throw new Error('本局未开启更换拍品');
      }
      if (state.rerollUsedInRound >= 2) {
        throw new Error('本轮更换拍品次数已用完（最多 2 次）');
      }
      if (state.bids.top || state.bids.bottom) {
        throw new Error('已有玩家封存出价，请先撤回后再更换拍品');
      }

      const drawn = drawNextCard(state);
      return {
        state: {
          ...state,
          currentCard: drawn.card,
          nextCardCursor: drawn.nextCardCursor,
          customQueue: drawn.customQueue,
          rerollUsedInRound: state.rerollUsedInRound + 1
        },
        toast: { level: 'info', message: `已更换新拍品：「${drawn.card.title}」` }
      };
    }

    if (action.type === 'next-round') {
      if (state.stage !== 'reveal') {
        throw new Error('请等待本轮落槌揭晓后再进入下一轮');
      }
      if (!isParticipant(state, context)) {
        throw new Error('仅本局参与者可推进下一轮');
      }

      if (state.currentRound >= state.totalRounds) {
        return {
          state: {
            ...state,
            stage: 'finished'
          },
          ended: true
        };
      }

      const drawn = drawNextCard(state);
      return {
        state: {
          ...state,
          stage: 'bidding',
          currentRound: state.currentRound + 1,
          currentCard: drawn.card,
          nextCardCursor: drawn.nextCardCursor,
          customQueue: drawn.customQueue,
          rerollUsedInRound: 0,
          bids: {},
          tiebreakBaseBids: null,
          revealStartedAt: null
        }
      };
    }

    return { state };
  },

  projectState(state, playerId) {
    const mySeatId: LoveAuctionSeatId | null =
      state.resolvedPlayMode === 'online'
        ? (state.seats.find((s) => s.playerId === playerId)?.seatId ?? null)
        : null;

    const lockedSeatIds: LoveAuctionSeatId[] = [];
    if (state.bids.top) lockedSeatIds.push('top');
    if (state.bids.bottom) lockedSeatIds.push('bottom');

    // 单机分屏模式下严禁在 snapshots 中暴露未揭晓的明文出价，防止同屏窥屏或检视泄露
    const myBid =
      state.resolvedPlayMode === 'online' && mySeatId ? (state.bids[mySeatId] ?? null) : null;

    const isMysteryRound =
      state.config.mysteryBoxMode &&
      !state.currentCard.isCustom &&
      (state.currentRound === 3 || state.currentRound === state.totalRounds);

    const projectedCard: LoveAuctionCard =
      isMysteryRound && (state.stage === 'bidding' || state.stage === 'tiebreak')
        ? {
            id: state.currentCard.id,
            title: '神秘暗盒拍品 · 落槌翻面揭晓',
            subtitle: `本轮为暗盒盲拍，仅公开「${state.currentCard.category}」标签与参考估价，落槌后才揭晓真实特权内容`,
            category: state.currentCard.category,
            rarity: state.currentCard.rarity,
            suggestedBid: state.currentCard.suggestedBid,
            bluffHint: '暗盒高能预警：敢不敢用筹码赌一张王炸？'
          }
        : state.currentCard;

    return {
      kind: 'love-auction',
      stage: state.stage,
      origin: state.origin,
      themeLabel: state.themeLabel,
      resolvedPlayMode: state.resolvedPlayMode,
      tieRule: state.config.tieRule,
      allowReroll: state.config.allowReroll,
      initialChips: state.config.initialChips,
      seats: state.seats,
      mySeatId,
      currentRound: state.currentRound,
      totalRounds: state.totalRounds,
      isMysteryRound,
      currentCard: projectedCard,
      rerollUsedInRound: state.rerollUsedInRound,
      customQueueCount: state.customQueue.length,
      chips: state.chips,
      lockedSeatIds,
      myBid,
      tiebreakBaseBids: state.tiebreakBaseBids,
      revealStartedAt: state.revealStartedAt,
      wonItems: state.wonItems,
      lastRoundResult: state.lastRoundResult,
      history: state.history
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    if (state.stage !== 'finished') return null;

    const topSeat = state.seats[0];
    const bottomSeat = state.seats[1];
    const topWon = state.wonItems.top.length;
    const bottomWon = state.wonItems.bottom.length;
    const soldRounds = state.history.filter((h) => h.winnerSeatId !== null);
    const passedCount = state.history.length - soldRounds.length;
    const totalSpent = state.config.initialChips * 2 - state.chips.top - state.chips.bottom;

    const topPeak = soldRounds.reduce<LoveAuctionRoundResult | null>(
      (best, cur) => (!best || cur.winningBid > best.winningBid ? cur : best),
      null
    );

    const recordPlayers = players.map((p) => {
      const seat = state.seats.find((s) => s.playerId === p.id);
      const seatWon = seat ? state.wonItems[seat.seatId].length : topWon + bottomWon;
      const spentChips = seat ? state.config.initialChips - state.chips[seat.seatId] : totalSpent;
      const isWinner = seat
        ? seatWon >= (seat.seatId === 'top' ? bottomWon : topWon) && seatWon > 0
        : soldRounds.length > 0;
      return {
        playerSeatId: p.id,
        roleLabel: getLoveAuctionStyleTitle({
          wonCount: seatWon,
          spentChips,
          initialChips: state.config.initialChips,
          totalRounds: state.totalRounds
        }),
        score: seatWon,
        isWinner,
        detail: {
          wonCount: seatWon,
          spentChips,
          remainingChips: seat ? state.chips[seat.seatId] : 0
        }
      };
    });

    const winnerSummary =
      soldRounds.length === 0
        ? `全场 ${passedCount} 张流拍`
        : `${topSeat.name} 拍得 ${topWon} 张 · ${bottomSeat.name} 拍得 ${bottomWon} 张`;

    const topicSummary = `${state.themeLabel} · ${state.totalRounds} 轮拍卖（成交 ${soldRounds.length} 张）`;

    return {
      winnerSummary,
      topicSummary,
      players: recordPlayers,
      result: {
        themeLabel: state.themeLabel,
        totalRounds: state.totalRounds,
        initialChips: state.config.initialChips,
        soldCount: soldRounds.length,
        passedCount,
        totalSpent,
        topSeatName: topSeat.name,
        bottomSeatName: bottomSeat.name,
        topWonCount: topWon,
        bottomWonCount: bottomWon,
        topRemainingChips: state.chips.top,
        bottomRemainingChips: state.chips.bottom,
        topPeakCard: topPeak ? { title: topPeak.card.title, bid: topPeak.winningBid } : null,
        wonHighlights: state.history.map((h) => ({
          round: h.round,
          title: h.card.title,
          winnerName:
            h.winnerSeatId === 'top'
              ? topSeat.name
              : h.winnerSeatId === 'bottom'
                ? bottomSeat.name
                : null,
          winningBid: h.winningBid,
          outcome: h.outcome
        }))
      }
    };
  }
};
