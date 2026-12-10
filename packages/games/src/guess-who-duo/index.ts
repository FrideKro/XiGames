import { z } from 'zod';
import type {
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';

export const guessWhoPlayModeSchema = z.enum(['auto', 'online', 'split']);
export type GuessWhoPlayMode = z.infer<typeof guessWhoPlayModeSchema>;

export const guessWhoThemeSchema = z.enum([
  'date-spots',
  'food',
  'characters',
  'cities',
  'mbti',
  'custom'
]);
export type GuessWhoTheme = z.infer<typeof guessWhoThemeSchema>;

export const guessWhoDuoConfigSchema = z.object({
  playMode: guessWhoPlayModeSchema.default('auto'),
  theme: guessWhoThemeSchema.default('date-spots'),
  customTheme: z.string().trim().max(24).default(''),
  maxWrongGuesses: z.number().int().min(1).max(3).default(2),
  useAiDeck: z.boolean().default(false)
});

export type GuessWhoDuoConfig = z.infer<typeof guessWhoDuoConfigSchema>;
export type GuessWhoResolvedPlayMode = 'online' | 'split';
export type GuessWhoSeatId = 'top' | 'bottom';
export type GuessWhoOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type GuessWhoStage = 'pick-secret' | 'playing' | 'finished';
export type GuessWhoWinReason = 'guessed' | 'opponent-exhausted';

export interface GuessWhoCard {
  id: string;
  title: string;
  subtitle: string;
  emoji: string;
  traits: string[];
}

export interface GuessWhoDuoInitSeed {
  cards: GuessWhoCard[];
  origin: GuessWhoOrigin;
  themeLabel: string;
}

export interface GuessWhoSeat {
  seatId: GuessWhoSeatId;
  playerId: string;
  name: string;
  avatar: string;
}

export interface GuessWhoLogEntry {
  id: string;
  turn: number;
  seatId: GuessWhoSeatId;
  kind: 'turn' | 'guess-wrong' | 'guess-right';
  text: string;
  createdAt: number;
}

export interface GuessWhoSeatBoard {
  secretCardId: string | null;
  eliminatedIds: string[];
  wrongGuesses: number;
}

export interface GuessWhoDuoState {
  config: GuessWhoDuoConfig;
  playMode: GuessWhoResolvedPlayMode;
  origin: GuessWhoOrigin;
  themeLabel: string;
  stage: GuessWhoStage;
  matchNumber: number;
  turnNumber: number;
  activeTurn: GuessWhoSeatId;
  seats: Record<GuessWhoSeatId, GuessWhoSeat>;
  cards: GuessWhoCard[];
  boards: Record<GuessWhoSeatId, GuessWhoSeatBoard>;
  winnerSeat: GuessWhoSeatId | null;
  winReason: GuessWhoWinReason | null;
  logs: GuessWhoLogEntry[];
  seedNonce: number;
}

export interface GuessWhoDuoClientState {
  kind: 'guess-who-duo';
  config: GuessWhoDuoConfig;
  playMode: GuessWhoResolvedPlayMode;
  origin: GuessWhoOrigin;
  themeLabel: string;
  stage: GuessWhoStage;
  matchNumber: number;
  turnNumber: number;
  activeTurn: GuessWhoSeatId;
  seats: Record<GuessWhoSeatId, GuessWhoSeat>;
  cards: GuessWhoCard[];
  viewerSeat: GuessWhoSeatId | 'spectator';
  mySecretCardId: string | null;
  myEliminatedIds: string[];
  secretLocked: Record<GuessWhoSeatId, boolean>;
  remainingCounts: Record<GuessWhoSeatId, number>;
  eliminatedCounts: Record<GuessWhoSeatId, number>;
  wrongGuesses: Record<GuessWhoSeatId, number>;
  splitBoards: Record<GuessWhoSeatId, GuessWhoSeatBoard> | null;
  revealedSecrets: Record<GuessWhoSeatId, string | null> | null;
  winnerSeat: GuessWhoSeatId | null;
  winReason: GuessWhoWinReason | null;
  logs: GuessWhoLogEntry[];
  suggestedQuestions: string[];
}

export type GuessWhoDuoAction =
  | { type: 'pick-secret'; payload?: { seat?: GuessWhoSeatId; cardId?: string } }
  | { type: 'random-secret'; payload?: { seat?: GuessWhoSeatId } }
  | { type: 'toggle-eliminate'; payload?: { seat?: GuessWhoSeatId; cardId?: string } }
  | { type: 'reset-board'; payload?: { seat?: GuessWhoSeatId } }
  | { type: 'end-turn'; payload?: { seat?: GuessWhoSeatId; note?: string } }
  | { type: 'make-guess'; payload?: { seat?: GuessWhoSeatId; cardId?: string } }
  | { type: 'rename-seat'; payload?: { seat?: GuessWhoSeatId; name?: string } }
  | { type: 'next-match'; payload?: Record<string, never> };

export const GUESS_WHO_THEME_LABELS: Record<GuessWhoTheme, string> = {
  'date-spots': '约会地点',
  food: '心动美食',
  characters: '影视动漫角色',
  cities: '旅行城市',
  mbti: '性格与心动标签',
  custom: '自定义主题'
};

export const GUESS_WHO_THEME_QUESTIONS: Record<GuessWhoTheme, string[]> = {
  'date-spots': [
    '适合晚上一起去吗',
    '主要是在室内吗',
    '适合安安静静聊天吗',
    '你会想和我牵手逛这里吗',
    '这里能吃到好吃的吗',
    '拍照会特别出片吗'
  ],
  food: [
    '这道美食是甜口的吗',
    '属于热乎乎的正餐吗',
    '适合深夜宵夜一起吃吗',
    '需要两个人一起分享一锅/一份吗',
    '带一点辣味或重口味吗',
    '你最近一周想吃它吗'
  ],
  characters: [
    '这个角色来自日本动漫吗',
    'TA 是人类角色吗',
    'TA 有超能力或特殊道具吗',
    '性格偏活泼开朗吗',
    '是大家童年回忆里的角色吗',
    '你觉得 TA 有一点像我吗'
  ],
  cities: [
    '这座城市在中国境内吗',
    '靠海或者以水景闻名吗',
    '去那里主要是为了吃美食吗',
    '更适合秋冬去感受氛围吗',
    '你以前已经去过这里了吗',
    '你想和喜欢的人一起去这里吗'
  ],
  mbti: [
    '这个特点偏主动外向吗',
    '更偏向恋爱里的撒娇/黏人属性吗',
    '你觉得自己符合这个标签吗',
    '你觉得我身上有这个特点吗',
    '这属于反差感很强的特质吗',
    '相处久了才会明显看出来吗'
  ],
  custom: [
    '这个选项偏日常常见吗',
    '和浪漫或温馨氛围有关吗',
    '你个人特别喜欢这个吗',
    '适合晚上或周末出现吗',
    '你会第一时间联想到我吗',
    '它的名字超过三个字吗'
  ]
};

interface BuiltinDeckMap {
  'date-spots': GuessWhoCard[];
  food: GuessWhoCard[];
  characters: GuessWhoCard[];
  cities: GuessWhoCard[];
  mbti: GuessWhoCard[];
}

export const GUESS_WHO_BUILTIN_DECKS: BuiltinDeckMap = {
  'date-spots': [
    {
      id: 'ds-1',
      title: '星空露台',
      subtitle: '吹风看夜景',
      emoji: '🌃',
      traits: ['室外', '夜晚', '浪漫']
    },
    {
      id: 'ds-2',
      title: '深夜拉面店',
      subtitle: '暖灯热汤面',
      emoji: '🍜',
      traits: ['室内', '夜晚', '美食']
    },
    {
      id: 'ds-3',
      title: '海边日落步道',
      subtitle: '踏浪听海声',
      emoji: '🌅',
      traits: ['室外', '傍晚', '散步']
    },
    {
      id: 'ds-4',
      title: '私人影院',
      subtitle: '并肩看老片',
      emoji: '🎬',
      traits: ['室内', '安静', '独处']
    },
    {
      id: 'ds-5',
      title: '阳光猫咖',
      subtitle: '撸猫喝拿铁',
      emoji: '🐱',
      traits: ['室内', '白天', '治愈']
    },
    {
      id: 'ds-6',
      title: '复古电玩城',
      subtitle: '抓娃娃赛车',
      emoji: '🕹️',
      traits: ['室内', '热闹', '互动']
    },
    {
      id: 'ds-7',
      title: '雨天独立书店',
      subtitle: '挑书换纸条',
      emoji: '📚',
      traits: ['室内', '安静', '文艺']
    },
    {
      id: 'ds-8',
      title: '烟火夜市街',
      subtitle: '边逛边投喂',
      emoji: '🏮',
      traits: ['室外', '夜晚', '美食']
    },
    {
      id: 'ds-9',
      title: '山顶观景台',
      subtitle: '俯瞰整座城',
      emoji: '⛰️',
      traits: ['室外', '夜晚', '风景']
    },
    {
      id: 'ds-10',
      title: '手作陶艺坊',
      subtitle: '捏一对杯子',
      emoji: '🏺',
      traits: ['室内', '白天', '手作']
    },
    {
      id: 'ds-11',
      title: '高空摩天轮',
      subtitle: '升到最高点',
      emoji: '🎡',
      traits: ['高空', '夜晚', '浪漫']
    },
    {
      id: 'ds-12',
      title: '蓝色水族馆',
      subtitle: '海底隧道光影',
      emoji: '🐠',
      traits: ['室内', '安静', '出片']
    },
    {
      id: 'ds-13',
      title: '美术馆特展',
      subtitle: '慢逛聊感受',
      emoji: '🖼️',
      traits: ['室内', '白天', '文艺']
    },
    {
      id: 'ds-14',
      title: '植物园温室',
      subtitle: '绿意玻璃房',
      emoji: '🌿',
      traits: ['室内', '白天', '出片']
    },
    {
      id: 'ds-15',
      title: '湖畔野餐垫',
      subtitle: '微风与水果',
      emoji: '🧺',
      traits: ['室外', '白天', '放松']
    },
    {
      id: 'ds-16',
      title: '天台露天电影',
      subtitle: '晚风配爆米花',
      emoji: '📽️',
      traits: ['室外', '夜晚', '独处']
    }
  ],
  food: [
    {
      id: 'fd-1',
      title: '焦糖布蕾',
      subtitle: '脆壳滑嫩蛋奶',
      emoji: '🍮',
      traits: ['甜品', '下午茶', '精致']
    },
    {
      id: 'fd-2',
      title: '牛油红锅',
      subtitle: '沸腾热辣涮菜',
      emoji: '🍲',
      traits: ['热菜', '辣口', '共享']
    },
    {
      id: 'fd-3',
      title: '炭火烤肉',
      subtitle: '滋滋冒油香气',
      emoji: '🥩',
      traits: ['热菜', '宵夜', '共享']
    },
    {
      id: 'fd-4',
      title: '抹茶千层',
      subtitle: '微苦清新奶油',
      emoji: '🍰',
      traits: ['甜品', '冷食', '下午茶']
    },
    {
      id: 'fd-5',
      title: '手打柠檬茶',
      subtitle: '冰爽酸甜解腻',
      emoji: '🍋',
      traits: ['饮品', '冷食', '清爽']
    },
    {
      id: 'fd-6',
      title: '日式寿喜烧',
      subtitle: '甜咸肥牛蛋液',
      emoji: '🥘',
      traits: ['热菜', '微甜', '共享']
    },
    {
      id: 'fd-7',
      title: '芝士焗番薯',
      subtitle: '拉丝暖手甜香',
      emoji: '🍠',
      traits: ['甜品', '热食', '秋冬']
    },
    {
      id: 'fd-8',
      title: '厚切三文鱼',
      subtitle: '冰鲜入口即化',
      emoji: '🍣',
      traits: ['冷食', '日料', '精致']
    },
    {
      id: 'fd-9',
      title: '草莓舒芙蕾',
      subtitle: '空气感松软蛋香',
      emoji: '🍓',
      traits: ['甜品', '下午茶', '浪漫']
    },
    {
      id: 'fd-10',
      title: '路边铁板烧',
      subtitle: '烟火孜然夜宵',
      emoji: '🍢',
      traits: ['热菜', '宵夜', '咸香']
    },
    {
      id: 'fd-11',
      title: '红糖冰粉',
      subtitle: '山楂葡萄干清爽',
      emoji: '🍧',
      traits: ['甜品', '冷食', '夏日']
    },
    {
      id: 'fd-12',
      title: '黑松露意面',
      subtitle: '浓郁菌香西餐',
      emoji: '🍝',
      traits: ['主食', '热菜', '约会']
    },
    {
      id: 'fd-13',
      title: '鲜虾云吞面',
      subtitle: '清汤弹牙暖胃',
      emoji: '🍜',
      traits: ['主食', '热菜', '清淡']
    },
    {
      id: 'fd-14',
      title: '海盐冰淇淋',
      subtitle: '微咸奶香甜筒',
      emoji: '🍦',
      traits: ['甜品', '冷食', '散步']
    },
    {
      id: 'fd-15',
      title: '椰子鸡汤锅',
      subtitle: '清甜嫩滑蘸料',
      emoji: '🥥',
      traits: ['热菜', '清淡', '共享']
    },
    {
      id: 'fd-16',
      title: '脆皮烤鸭卷',
      subtitle: '甜面酱葱丝薄饼',
      emoji: '🌯',
      traits: ['热菜', '咸甜', '正餐']
    }
  ],
  characters: [
    {
      id: 'ch-1',
      title: '江户川柯南',
      subtitle: '真相只有一个',
      emoji: '🔍',
      traits: ['日漫', '人类', '推理']
    },
    {
      id: 'ch-2',
      title: '荻野千寻',
      subtitle: '千与千寻女孩',
      emoji: '🏮',
      traits: ['日漫', '人类', '治愈']
    },
    {
      id: 'ch-3',
      title: '森林龙猫',
      subtitle: '雨夜等公交车',
      emoji: '🐾',
      traits: ['日漫', '萌宠', '治愈']
    },
    {
      id: 'ch-4',
      title: '野原新之助',
      subtitle: '动感超人小新',
      emoji: '🖍️',
      traits: ['日漫', '人类', '搞笑']
    },
    {
      id: 'ch-5',
      title: '皮卡丘',
      subtitle: '十万伏特电鼠',
      emoji: '⚡',
      traits: ['日漫', '萌宠', '活泼']
    },
    {
      id: 'ch-6',
      title: '哆啦A梦',
      subtitle: '四次元百宝袋',
      emoji: '🔔',
      traits: ['日漫', '机器人', '童年']
    },
    {
      id: 'ch-7',
      title: '钢铁侠',
      subtitle: '天才战甲英雄',
      emoji: '🦾',
      traits: ['欧美', '人类', '科技']
    },
    {
      id: 'ch-8',
      title: '蜘蛛侠',
      subtitle: '话痨好邻居',
      emoji: '🕸️',
      traits: ['欧美', '人类', '活泼']
    },
    {
      id: 'ch-9',
      title: '哈利波特',
      subtitle: '闪电疤痕巫师',
      emoji: '⚡',
      traits: ['欧美', '人类', '魔法']
    },
    {
      id: 'ch-10',
      title: '赫敏格兰杰',
      subtitle: '学霸女巫师',
      emoji: '📖',
      traits: ['欧美', '人类', '魔法']
    },
    {
      id: 'ch-11',
      title: '朱迪警官',
      subtitle: '热血兔子警官',
      emoji: '🐰',
      traits: ['欧美', '动物', '活泼']
    },
    {
      id: 'ch-12',
      title: '狐狸尼克',
      subtitle: '狡黠温柔搭档',
      emoji: '🦊',
      traits: ['欧美', '动物', '反差']
    },
    {
      id: 'ch-13',
      title: '小王子',
      subtitle: 'B612星球玫瑰',
      emoji: '🌹',
      traits: ['童话', '人类', '浪漫']
    },
    {
      id: 'ch-14',
      title: '夏目贵志',
      subtitle: '温柔友人帐少年',
      emoji: '🍃',
      traits: ['日漫', '人类', '温柔']
    },
    {
      id: 'ch-15',
      title: '毛利兰',
      subtitle: '空手道主将',
      emoji: '🥋',
      traits: ['日漫', '人类', '长情']
    },
    {
      id: 'ch-16',
      title: '巴斯光年',
      subtitle: '飞向宇宙浩瀚',
      emoji: '🚀',
      traits: ['欧美', '玩具', '热血']
    }
  ],
  cities: [
    {
      id: 'ct-1',
      title: '京都',
      subtitle: '古寺红叶晚钟',
      emoji: '⛩️',
      traits: ['国外', '古韵', '秋冬']
    },
    {
      id: 'ct-2',
      title: '重庆',
      subtitle: '8D魔幻山城夜景',
      emoji: '🌉',
      traits: ['国内', '夜景', '美食']
    },
    {
      id: 'ct-3',
      title: '大理',
      subtitle: '洱海环湖吹风',
      emoji: '🚲',
      traits: ['国内', '慢生活', '水景']
    },
    {
      id: 'ct-4',
      title: '青岛',
      subtitle: '红瓦绿树看海',
      emoji: '🌊',
      traits: ['国内', '海滨', '夏日']
    },
    {
      id: 'ct-5',
      title: '成都',
      subtitle: '茶馆熊猫串串香',
      emoji: '🐼',
      traits: ['国内', '美食', '慢生活']
    },
    {
      id: 'ct-6',
      title: '厦门',
      subtitle: '鼓浪屿海风琴声',
      emoji: '🏝️',
      traits: ['国内', '海滨', '文艺']
    },
    {
      id: 'ct-7',
      title: '冰岛极光',
      subtitle: '黑沙滩与星空',
      emoji: '🌌',
      traits: ['国外', '浪漫', '秋冬']
    },
    {
      id: 'ct-8',
      title: '巴黎',
      subtitle: '塞纳河畔铁塔',
      emoji: '🗼',
      traits: ['国外', '浪漫', '艺术']
    },
    {
      id: 'ct-9',
      title: '北海道札幌',
      subtitle: '初雪温泉拉面',
      emoji: '❄️',
      traits: ['国外', '雪景', '秋冬']
    },
    {
      id: 'ct-10',
      title: '上海',
      subtitle: '梧桐街区外滩灯',
      emoji: '🏙️',
      traits: ['国内', '都市', '咖啡']
    },
    {
      id: 'ct-11',
      title: '杭州',
      subtitle: '西湖烟雨桂花香',
      emoji: '🪷',
      traits: ['国内', '水景', '古韵']
    },
    {
      id: 'ct-12',
      title: '桂林阳朔',
      subtitle: '山水竹筏画卷',
      emoji: '⛰️',
      traits: ['国内', '水景', '自然']
    },
    {
      id: 'ct-13',
      title: '东京',
      subtitle: '晴空塔与深夜巷',
      emoji: '🗼',
      traits: ['国外', '都市', '逛吃']
    },
    {
      id: 'ct-14',
      title: '威尼斯',
      subtitle: '贡多拉水城日落',
      emoji: '🛶',
      traits: ['国外', '水景', '浪漫']
    },
    {
      id: 'ct-15',
      title: '新疆阿勒泰',
      subtitle: '草原雪山木屋',
      emoji: '🏔️',
      traits: ['国内', '自然', '辽阔']
    },
    {
      id: 'ct-16',
      title: '丽江',
      subtitle: '玉龙雪山古城月',
      emoji: '🌙',
      traits: ['国内', '古韵', '慢生活']
    }
  ],
  mbti: [
    {
      id: 'mb-1',
      title: '慢热但长情',
      subtitle: '熟了以后超黏人',
      emoji: '🕯️',
      traits: ['内敛', '深情', '反差']
    },
    {
      id: 'mb-2',
      title: '嘴硬心软',
      subtitle: '口嫌体正直代表',
      emoji: '🍬',
      traits: ['反差', '可爱', '好哄']
    },
    {
      id: 'mb-3',
      title: '超级细节控',
      subtitle: '记住你随口提的事',
      emoji: '✨',
      traits: ['贴心', '细心', '浪漫']
    },
    {
      id: 'mb-4',
      title: '随时想贴贴',
      subtitle: '充电全靠抱抱',
      emoji: '🫂',
      traits: ['黏人', '主动', '撒娇']
    },
    {
      id: 'mb-5',
      title: '表面高冷',
      subtitle: '其实内心戏超多',
      emoji: '🧊',
      traits: ['内敛', '反差', '慢热']
    },
    {
      id: 'mb-6',
      title: '情绪价值拉满',
      subtitle: '夸人永远接得住梗',
      emoji: '🌻',
      traits: ['外向', '温暖', '会聊']
    },
    {
      id: 'mb-7',
      title: '爱分享日常',
      subtitle: '晚霞晚饭都要拍你',
      emoji: '📸',
      traits: ['主动', '话多', '黏人']
    },
    {
      id: 'mb-8',
      title: '记仇但好哄',
      subtitle: '一杯奶茶立刻和好',
      emoji: '🧋',
      traits: ['可爱', '傲娇', '好哄']
    },
    {
      id: 'mb-9',
      title: '仪式感大师',
      subtitle: '纪念日偷偷备惊喜',
      emoji: '🎁',
      traits: ['浪漫', '细心', '用心']
    },
    {
      id: 'mb-10',
      title: '深夜话痨',
      subtitle: '越到凌晨越想聊',
      emoji: '🌙',
      traits: ['话多', '感性', '夜晚']
    },
    {
      id: 'mb-11',
      title: '极度护短',
      subtitle: '别人说你一句不行',
      emoji: '🛡️',
      traits: ['深情', '直球', '安全感']
    },
    {
      id: 'mb-12',
      title: '反差萌选手',
      subtitle: '对外成熟对内幼稚',
      emoji: '🧸',
      traits: ['反差', '撒娇', '可爱']
    },
    {
      id: 'mb-13',
      title: '行动派直球',
      subtitle: '喜欢就直接说出口',
      emoji: '💘',
      traits: ['主动', '直球', '热烈']
    },
    {
      id: 'mb-14',
      title: '爱拍对方丑照',
      subtitle: '相册里全是黑历史',
      emoji: '😜',
      traits: ['搞怪', '外向', '互怼']
    },
    {
      id: 'mb-15',
      title: '冷幽默天才',
      subtitle: '一本正经讲冷笑话',
      emoji: '🎭',
      traits: ['搞怪', '内敛', '有趣']
    },
    {
      id: 'mb-16',
      title: '秒回消息狂魔',
      subtitle: '手机永远为你置顶',
      emoji: '💬',
      traits: ['主动', '贴心', '安全感']
    }
  ]
};

function createRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function shuffleCards(cards: GuessWhoCard[], seed: number): GuessWhoCard[] {
  const arr = [...cards];
  const rng = createRng(seed);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j]!;
    arr[j] = tmp!;
  }
  return arr;
}

export function getBuiltinGuessWhoDeck(theme: GuessWhoTheme): GuessWhoCard[] {
  if (theme === 'custom') {
    // 精选混搭 16 张作为自定义主题无 AI 时的降级牌组
    return [
      ...GUESS_WHO_BUILTIN_DECKS['date-spots'].slice(0, 4),
      ...GUESS_WHO_BUILTIN_DECKS.food.slice(0, 4),
      ...GUESS_WHO_BUILTIN_DECKS.cities.slice(0, 4),
      ...GUESS_WHO_BUILTIN_DECKS.mbti.slice(0, 4)
    ];
  }
  return [...GUESS_WHO_BUILTIN_DECKS[theme]];
}

function resolvePlayMode(
  mode: GuessWhoPlayMode,
  players: GamePlayerSeed[]
): GuessWhoResolvedPlayMode {
  if (mode === 'split') return 'split';
  if (mode === 'online') {
    return players.length >= 2 ? 'online' : 'split';
  }
  return players.length >= 2 ? 'online' : 'split';
}

function buildSeats(
  players: GamePlayerSeed[],
  playMode: GuessWhoResolvedPlayMode
): Record<GuessWhoSeatId, GuessWhoSeat> {
  const first = players[0] ?? {
    id: 'local-host',
    name: '房主',
    avatar: '✨',
    isAdmin: true
  };
  const second = players[1];

  if (playMode === 'split' || !second) {
    return {
      bottom: {
        seatId: 'bottom',
        playerId: first.id,
        name: first.name || '玩家 A',
        avatar: first.avatar || '🌟'
      },
      top: {
        seatId: 'top',
        playerId: second ? second.id : `${first.id}::partner`,
        name: second ? second.name : '对面 TA',
        avatar: second ? second.avatar : '🌙'
      }
    };
  }

  return {
    bottom: {
      seatId: 'bottom',
      playerId: first.id,
      name: first.name,
      avatar: first.avatar
    },
    top: {
      seatId: 'top',
      playerId: second.id,
      name: second.name,
      avatar: second.avatar
    }
  };
}

function getOtherSeat(seat: GuessWhoSeatId): GuessWhoSeatId {
  return seat === 'bottom' ? 'top' : 'bottom';
}

function isParticipant(state: GuessWhoDuoState, playerId: string, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  return state.seats.bottom.playerId === playerId || state.seats.top.playerId === playerId;
}

function resolveActionSeat(
  state: GuessWhoDuoState,
  playerId: string,
  requestedSeat?: GuessWhoSeatId
): GuessWhoSeatId | null {
  if (state.playMode === 'split') {
    if (requestedSeat === 'top' || requestedSeat === 'bottom') {
      return requestedSeat;
    }
    if (state.seats.top.playerId === playerId) return 'top';
    return 'bottom';
  }
  if (state.seats.bottom.playerId === playerId) return 'bottom';
  if (state.seats.top.playerId === playerId) return 'top';
  return null;
}

function createEmptyBoards(): Record<GuessWhoSeatId, GuessWhoSeatBoard> {
  return {
    top: { secretCardId: null, eliminatedIds: [], wrongGuesses: 0 },
    bottom: { secretCardId: null, eliminatedIds: [], wrongGuesses: 0 }
  };
}

function pushLog(logs: GuessWhoLogEntry[], entry: GuessWhoLogEntry): GuessWhoLogEntry[] {
  return [...logs, entry].slice(-16);
}

export const guessWhoDuoMeta: GameMeta = {
  id: 'guess-who-duo',
  name: '心动猜猜看',
  category: 'reasoning',
  tagline: '16 张暖木翻牌，轮流语音提问排除，先猜中 TA 的秘密底牌',
  description:
    '经典《猜猜我是谁》双人浪漫推理版：双方各自暗选 1 张秘密底牌，轮流提「是/否」问题并翻面排除干扰项，支持联机 16 卡与单机 12 卡上下分屏，还可用 AI 一键定制专属主题牌组',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '5-10 分钟',
  tags: ['双人推理', '分屏翻牌', 'AI 牌组'],
  aiPowered: true,
  status: 'ready'
};

export const guessWhoDuoConfigFields: GameConfigField[] = [
  {
    key: 'playMode',
    label: '游玩方式',
    description: '自动模式：1 人入房自动开启单机 12 卡分屏，2 人入房自动开启双机 16 卡联机',
    type: 'select',
    options: [
      { label: '自动识别（推荐）', value: 'auto' },
      { label: '双机联机（16 张卡）', value: 'online' },
      { label: '单机分屏（12 张卡）', value: 'split' }
    ]
  },
  {
    key: 'theme',
    label: '牌组主题',
    description: '选择内置主题或切到「自定义主题」让 AI 生成专属 16 张卡面',
    type: 'select',
    options: [
      { label: '约会地点', value: 'date-spots' },
      { label: '心动美食', value: 'food' },
      { label: '影视动漫角色', value: 'characters' },
      { label: '旅行城市', value: 'cities' },
      { label: '性格与心动标签', value: 'mbti' },
      { label: '自定义主题（AI 生成）', value: 'custom' }
    ]
  },
  {
    key: 'maxWrongGuesses',
    label: '终极猜牌容错次数',
    description: '猜错秘密底牌会扣减一次机会并交出回合，用尽则对方直接获胜',
    type: 'number',
    min: 1,
    max: 3,
    step: 1
  },
  {
    key: 'useAiDeck',
    label: 'AI 创意换新牌组',
    description: '开启后即使选择内置主题也会由 AI 重新生成一批新卡片（无 AI 时自动回退内置牌库）',
    type: 'boolean'
  },
  {
    key: 'customTheme',
    label: '自定义主题名称',
    description: '选择「自定义主题」时生效，例如「周杰伦的歌」「一起看过的电影」',
    type: 'text',
    placeholder: '输入你们想猜的主题（可选）',
    maxLength: 24
  }
];

export const guessWhoDuoModule: GameModule<
  GuessWhoDuoConfig,
  GuessWhoDuoState,
  GuessWhoDuoClientState,
  GuessWhoDuoAction
> = {
  meta: guessWhoDuoMeta,
  configSchema: guessWhoDuoConfigSchema,
  defaultConfig: {
    playMode: 'auto',
    theme: 'date-spots',
    customTheme: '',
    maxWrongGuesses: 2,
    useAiDeck: false
  },
  configFields: guessWhoDuoConfigFields,

  createInitialState({ players, config, now, seed }) {
    const parsed = guessWhoDuoConfigSchema.parse(config);
    const playMode = resolvePlayMode(parsed.playMode, players);
    const cardLimit = playMode === 'split' ? 12 : 16;
    const initSeed = seed as GuessWhoDuoInitSeed | undefined;

    const rawCards =
      initSeed && Array.isArray(initSeed.cards) && initSeed.cards.length >= 12
        ? initSeed.cards
        : getBuiltinGuessWhoDeck(parsed.theme);

    const cards = shuffleCards(rawCards, now).slice(0, cardLimit);
    const origin: GuessWhoOrigin = initSeed?.origin ?? 'builtin';
    const themeLabel =
      initSeed?.themeLabel ||
      (parsed.theme === 'custom' && parsed.customTheme
        ? parsed.customTheme
        : GUESS_WHO_THEME_LABELS[parsed.theme]);

    const seats = buildSeats(players, playMode);

    return {
      config: parsed,
      playMode,
      origin,
      themeLabel,
      stage: 'pick-secret',
      matchNumber: 1,
      turnNumber: 1,
      activeTurn: 'bottom',
      seats,
      cards,
      boards: createEmptyBoards(),
      winnerSeat: null,
      winReason: null,
      logs: [],
      seedNonce: now
    };
  },

  reduce(state, action, context) {
    if (!isParticipant(state, context.playerId, context.isAdmin)) {
      return {
        state,
        toast: { level: 'warn', message: '只有本局参与者才能操作牌桌' }
      };
    }

    switch (action.type) {
      case 'pick-secret': {
        if (state.stage !== 'pick-secret') {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        const cardId = action.payload?.cardId;
        if (!seat || !cardId || !state.cards.some((c) => c.id === cardId)) {
          return { state, toast: { level: 'warn', message: '请选择一张有效卡片作为底牌' } };
        }

        const nextBoards: Record<GuessWhoSeatId, GuessWhoSeatBoard> = {
          top: { ...state.boards.top },
          bottom: { ...state.boards.bottom }
        };
        nextBoards[seat] = {
          ...nextBoards[seat],
          secretCardId: cardId
        };

        const bothLocked = Boolean(nextBoards.top.secretCardId && nextBoards.bottom.secretCardId);
        return {
          state: {
            ...state,
            boards: nextBoards,
            stage: bothLocked ? 'playing' : 'pick-secret'
          },
          toast: bothLocked
            ? { level: 'success', message: '双方底牌已锁定，开始轮流提问吧' }
            : { level: 'info', message: `${state.seats[seat].name} 已选好秘密底牌` }
        };
      }

      case 'random-secret': {
        if (state.stage !== 'pick-secret') {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        if (!seat || state.cards.length === 0) {
          return { state };
        }
        const rng = createRng(context.now ^ state.seedNonce ^ (seat === 'top' ? 9973 : 3571));
        const picked = state.cards[Math.floor(rng() * state.cards.length)]!;
        const nextBoards: Record<GuessWhoSeatId, GuessWhoSeatBoard> = {
          top: { ...state.boards.top },
          bottom: { ...state.boards.bottom }
        };
        nextBoards[seat] = {
          ...nextBoards[seat],
          secretCardId: picked.id
        };

        const bothLocked = Boolean(nextBoards.top.secretCardId && nextBoards.bottom.secretCardId);
        return {
          state: {
            ...state,
            boards: nextBoards,
            stage: bothLocked ? 'playing' : 'pick-secret',
            seedNonce: state.seedNonce + 17
          },
          toast: bothLocked
            ? { level: 'success', message: '双方底牌已随机锁定，开始推理吧' }
            : { level: 'info', message: `${state.seats[seat].name} 已随机抽取秘密底牌` }
        };
      }

      case 'toggle-eliminate': {
        if (state.stage !== 'playing') {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        const cardId = action.payload?.cardId;
        if (!seat || !cardId || !state.cards.some((c) => c.id === cardId)) {
          return { state };
        }
        const current = state.boards[seat].eliminatedIds;
        const exists = current.includes(cardId);
        const nextEliminated = exists
          ? current.filter((id) => id !== cardId)
          : [...current, cardId];

        return {
          state: {
            ...state,
            boards: {
              ...state.boards,
              [seat]: {
                ...state.boards[seat],
                eliminatedIds: nextEliminated
              }
            }
          }
        };
      }

      case 'reset-board': {
        if (state.stage !== 'playing') {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        if (!seat) return { state };
        return {
          state: {
            ...state,
            boards: {
              ...state.boards,
              [seat]: {
                ...state.boards[seat],
                eliminatedIds: []
              }
            }
          },
          toast: { level: 'info', message: '已重置你的翻牌排除记录' }
        };
      }

      case 'end-turn': {
        if (state.stage !== 'playing') {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        if (!seat || seat !== state.activeTurn) {
          return { state, toast: { level: 'warn', message: '当前还不是你的提问回合' } };
        }
        const nextTurn = getOtherSeat(seat);
        const note = (action.payload?.note ?? '').trim().slice(0, 36);
        const logText = note
          ? `${state.seats[seat].name} 提问完毕：${note}`
          : `${state.seats[seat].name} 结束了本轮提问，轮到 ${state.seats[nextTurn].name}`;

        return {
          state: {
            ...state,
            activeTurn: nextTurn,
            turnNumber: state.turnNumber + 1,
            logs: pushLog(state.logs, {
              id: `log-${state.turnNumber}-${state.logs.length}-${context.now}`,
              turn: state.turnNumber,
              seatId: seat,
              kind: 'turn',
              text: logText,
              createdAt: context.now
            })
          }
        };
      }

      case 'make-guess': {
        if (state.stage !== 'playing') {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        const cardId = action.payload?.cardId;
        if (!seat || seat !== state.activeTurn) {
          return { state, toast: { level: 'warn', message: '请在自己的回合发起终极猜牌' } };
        }
        const targetCard = state.cards.find((c) => c.id === cardId);
        if (!targetCard) {
          return { state, toast: { level: 'warn', message: '请选择有效的猜测目标' } };
        }

        const opponent = getOtherSeat(seat);
        const opponentSecret = state.boards[opponent].secretCardId;

        if (targetCard.id === opponentSecret) {
          return {
            state: {
              ...state,
              stage: 'finished',
              winnerSeat: seat,
              winReason: 'guessed',
              logs: pushLog(state.logs, {
                id: `log-win-${state.turnNumber}-${state.logs.length}-${context.now}`,
                turn: state.turnNumber,
                seatId: seat,
                kind: 'guess-right',
                text: `${state.seats[seat].name} 精准猜中「${targetCard.title}」，赢得本局`,
                createdAt: context.now
              })
            },
            ended: true,
            toast: {
              level: 'success',
              message: `${state.seats[seat].name} 猜中底牌「${targetCard.title}」`
            }
          };
        }

        const nextWrong = state.boards[seat].wrongGuesses + 1;
        const alreadyEliminated = state.boards[seat].eliminatedIds.includes(targetCard.id);
        const nextEliminated = alreadyEliminated
          ? state.boards[seat].eliminatedIds
          : [...state.boards[seat].eliminatedIds, targetCard.id];

        const nextBoards: Record<GuessWhoSeatId, GuessWhoSeatBoard> = {
          ...state.boards,
          [seat]: {
            ...state.boards[seat],
            wrongGuesses: nextWrong,
            eliminatedIds: nextEliminated
          }
        };

        if (nextWrong >= state.config.maxWrongGuesses) {
          return {
            state: {
              ...state,
              boards: nextBoards,
              stage: 'finished',
              winnerSeat: opponent,
              winReason: 'opponent-exhausted',
              logs: pushLog(state.logs, {
                id: `log-lose-${state.turnNumber}-${state.logs.length}-${context.now}`,
                turn: state.turnNumber,
                seatId: seat,
                kind: 'guess-wrong',
                text: `${state.seats[seat].name} 猜「${targetCard.title}」落空，机会用尽，${state.seats[opponent].name} 获胜`,
                createdAt: context.now
              })
            },
            ended: true,
            toast: {
              level: 'warn',
              message: `${state.seats[seat].name} 猜错用尽机会，${state.seats[opponent].name} 获胜`
            }
          };
        }

        const leftAttempts = state.config.maxWrongGuesses - nextWrong;
        return {
          state: {
            ...state,
            boards: nextBoards,
            activeTurn: opponent,
            turnNumber: state.turnNumber + 1,
            logs: pushLog(state.logs, {
              id: `log-miss-${state.turnNumber}-${state.logs.length}-${context.now}`,
              turn: state.turnNumber,
              seatId: seat,
              kind: 'guess-wrong',
              text: `${state.seats[seat].name} 猜「${targetCard.title}」未命中（剩余 ${leftAttempts} 次机会），轮到 ${state.seats[opponent].name}`,
              createdAt: context.now
            })
          },
          toast: {
            level: 'warn',
            message: `不是「${targetCard.title}」，还剩 ${leftAttempts} 次猜牌机会`
          }
        };
      }

      case 'rename-seat': {
        if (state.playMode !== 'split') {
          return { state, toast: { level: 'warn', message: '联机模式自动同步玩家昵称' } };
        }
        const seat = action.payload?.seat;
        const nextName = (action.payload?.name ?? '').trim().slice(0, 12);
        if ((seat !== 'top' && seat !== 'bottom') || !nextName) {
          return { state };
        }
        return {
          state: {
            ...state,
            seats: {
              ...state.seats,
              [seat]: {
                ...state.seats[seat],
                name: nextName
              }
            }
          }
        };
      }

      case 'next-match': {
        if (state.stage !== 'finished') {
          return { state };
        }
        const nextSeed = state.seedNonce + context.now;
        const nextStarter: GuessWhoSeatId = state.matchNumber % 2 === 1 ? 'top' : 'bottom';
        return {
          state: {
            ...state,
            stage: 'pick-secret',
            matchNumber: state.matchNumber + 1,
            turnNumber: 1,
            activeTurn: nextStarter,
            cards: shuffleCards(state.cards, nextSeed),
            boards: createEmptyBoards(),
            winnerSeat: null,
            winReason: null,
            logs: [],
            seedNonce: nextSeed
          },
          toast: { level: 'success', message: '已洗牌开启新一局，请重新选择秘密底牌' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    let viewerSeat: GuessWhoSeatId | 'spectator' = 'spectator';
    if (state.seats.bottom.playerId === playerId) {
      viewerSeat = 'bottom';
    } else if (state.seats.top.playerId === playerId) {
      viewerSeat = 'top';
    }

    const total = state.cards.length;
    const eliminatedCounts: Record<GuessWhoSeatId, number> = {
      top: state.boards.top.eliminatedIds.length,
      bottom: state.boards.bottom.eliminatedIds.length
    };
    const remainingCounts: Record<GuessWhoSeatId, number> = {
      top: Math.max(0, total - eliminatedCounts.top),
      bottom: Math.max(0, total - eliminatedCounts.bottom)
    };
    const secretLocked: Record<GuessWhoSeatId, boolean> = {
      top: Boolean(state.boards.top.secretCardId),
      bottom: Boolean(state.boards.bottom.secretCardId)
    };

    const isSplitParticipant = state.playMode === 'split' && viewerSeat !== 'spectator';

    const mySecretCardId =
      viewerSeat === 'spectator' ? null : state.boards[viewerSeat].secretCardId;
    const myEliminatedIds =
      viewerSeat === 'spectator' ? [] : [...state.boards[viewerSeat].eliminatedIds];

    const revealedSecrets =
      state.stage === 'finished'
        ? {
            top: state.boards.top.secretCardId,
            bottom: state.boards.bottom.secretCardId
          }
        : null;

    const splitBoards = isSplitParticipant
      ? {
          top: {
            secretCardId: state.boards.top.secretCardId,
            eliminatedIds: [...state.boards.top.eliminatedIds],
            wrongGuesses: state.boards.top.wrongGuesses
          },
          bottom: {
            secretCardId: state.boards.bottom.secretCardId,
            eliminatedIds: [...state.boards.bottom.eliminatedIds],
            wrongGuesses: state.boards.bottom.wrongGuesses
          }
        }
      : null;

    return {
      kind: 'guess-who-duo',
      config: state.config,
      playMode: state.playMode,
      origin: state.origin,
      themeLabel: state.themeLabel,
      stage: state.stage,
      matchNumber: state.matchNumber,
      turnNumber: state.turnNumber,
      activeTurn: state.activeTurn,
      seats: state.seats,
      cards: state.cards,
      viewerSeat,
      mySecretCardId,
      myEliminatedIds,
      secretLocked,
      remainingCounts,
      eliminatedCounts,
      wrongGuesses: {
        top: state.boards.top.wrongGuesses,
        bottom: state.boards.bottom.wrongGuesses
      },
      splitBoards,
      revealedSecrets,
      winnerSeat: state.winnerSeat,
      winReason: state.winReason,
      logs: state.logs,
      suggestedQuestions: GUESS_WHO_THEME_QUESTIONS[state.config.theme]
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    if (state.stage !== 'finished' || !state.winnerSeat) {
      return null;
    }
    const winner = state.seats[state.winnerSeat];
    const loserSeat = getOtherSeat(state.winnerSeat);
    const loser = state.seats[loserSeat];
    const winnerCard = state.cards.find(
      (c) => c.id === state.boards[state.winnerSeat!].secretCardId
    );
    const loserCard = state.cards.find((c) => c.id === state.boards[loserSeat].secretCardId);

    const winnerSummary =
      state.winReason === 'guessed'
        ? `${winner.name} 精准猜中「${loserCard?.title ?? '底牌'}」`
        : `${winner.name} 守住底牌获胜`;

    return {
      winnerSummary,
      topicSummary: `主题「${state.themeLabel}」· 共 ${state.turnNumber} 回合`,
      result: {
        themeLabel: state.themeLabel,
        playMode: state.playMode,
        turnNumber: state.turnNumber,
        winnerName: winner.name,
        loserName: loser.name,
        winReason: state.winReason,
        winnerSecretTitle: winnerCard?.title ?? '',
        loserSecretTitle: loserCard?.title ?? ''
      },
      players: players.map((p) => {
        const seatId: GuessWhoSeatId | null =
          state.seats.bottom.playerId === p.id
            ? 'bottom'
            : state.seats.top.playerId === p.id
              ? 'top'
              : null;
        return {
          playerSeatId: p.id,
          roleLabel: seatId === 'bottom' ? '下方座位' : seatId === 'top' ? '上方座位' : '参与者',
          score: seatId === state.winnerSeat ? 1 : 0,
          isWinner: seatId !== null ? seatId === state.winnerSeat : null
        };
      })
    };
  }
};
