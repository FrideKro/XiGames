import { z } from 'zod';
import type {
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';

export const SYNC_PICK_THEME_PRESETS = [
  '微甜破冰',
  '日常习惯',
  '深度三观',
  '脑洞假设',
  '恋爱偏好',
  '暧昧试探',
  '亲密偏好'
] as const;

export function parseSyncPickThemes(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,，、/\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ).slice(0, 5);
}

export const syncPickSubModeSchema = z.enum(['sync', 'guess', 'mixed', 'who_more']);
export type SyncPickSubMode = z.infer<typeof syncPickSubModeSchema>;

export const syncPickPlayModeSchema = z.enum(['auto', 'split', 'online']);
export type SyncPickPlayMode = z.infer<typeof syncPickPlayModeSchema>;

export const syncPickConfigSchema = z.object({
  subMode: syncPickSubModeSchema.default('sync'),
  rounds: z.number().int().min(3).max(12).default(6),
  playMode: syncPickPlayModeSchema.default('auto'),
  allowReroll: z.boolean().default(true),
  enableAiReport: z.boolean().default(true),
  theme: z.string().trim().max(60).default('')
});

export type SyncPickConfig = z.infer<typeof syncPickConfigSchema>;
export type SyncPickOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type SyncPickStage = 'picking' | 'reveal' | 'finished';
export type SyncPickOptionKey = 'A' | 'B';
export type SyncPickRoundMode = 'sync' | 'guess';
export type SyncPickResolvedPlayMode = 'split' | 'online';

export interface SyncPickQuestion {
  prompt: string;
  optionA: string;
  optionB: string;
  category: string;
  discussHint?: string;
}

export interface SyncPickInitSeed {
  questions: SyncPickQuestion[];
  origin: SyncPickOrigin;
  themeLabel?: string;
}

export interface SyncPickSeat {
  seatId: 'top' | 'bottom';
  playerId: string;
  name: string;
  avatar: string;
}

export interface SyncPickSubmission {
  pick: SyncPickOptionKey;
  guessPartner: SyncPickOptionKey | null;
  lockedAt: number;
}

export interface SyncPickRoundResult {
  round: number;
  roundMode: SyncPickRoundMode;
  question: SyncPickQuestion;
  picks: Record<'top' | 'bottom', SyncPickOptionKey>;
  guesses: Record<'top' | 'bottom', SyncPickOptionKey | null>;
  matched: boolean;
  topGuessedRight: boolean;
  bottomGuessedRight: boolean;
  roundScore: number;
  maxRoundScore: number;
  streakAfter: number;
}

export interface SyncPickAiReport {
  status: 'idle' | 'loading' | 'ready' | 'failed';
  relationTag: string;
  summary: string;
  highlight: string;
  origin: 'ai' | 'local' | null;
  updatedAt: number | null;
}

export interface SyncPickServerState {
  stage: SyncPickStage;
  origin: SyncPickOrigin;
  themeLabel: string;
  config: SyncPickConfig;
  resolvedPlayMode: SyncPickResolvedPlayMode;
  seats: [SyncPickSeat, SyncPickSeat];
  currentRound: number;
  totalRounds: number;
  currentRoundMode: SyncPickRoundMode;
  questionPool: SyncPickQuestion[];
  nextQuestionCursor: number;
  currentQuestion: SyncPickQuestion;
  rerollUsedInRound: number;
  submissions: Partial<Record<'top' | 'bottom', SyncPickSubmission>>;
  revealStartedAt: number | null;
  totalScore: number;
  maxPossibleScore: number;
  currentStreak: number;
  bestStreak: number;
  seatScores: Record<'top' | 'bottom', number>;
  lastRoundResult: SyncPickRoundResult | null;
  history: SyncPickRoundResult[];
  aiReport: SyncPickAiReport;
  startedAt: number;
}

export interface SyncPickClientState {
  kind: 'sync-pick';
  stage: SyncPickStage;
  origin: SyncPickOrigin;
  themeLabel: string;
  subMode: SyncPickSubMode;
  resolvedPlayMode: SyncPickResolvedPlayMode;
  allowReroll: boolean;
  enableAiReport: boolean;
  seats: [SyncPickSeat, SyncPickSeat];
  mySeatId: 'top' | 'bottom' | null;
  currentRound: number;
  totalRounds: number;
  currentRoundMode: SyncPickRoundMode;
  currentQuestion: SyncPickQuestion;
  rerollUsedInRound: number;
  lockedSeatIds: Array<'top' | 'bottom'>;
  mySubmission: SyncPickSubmission | null;
  revealStartedAt: number | null;
  totalScore: number;
  maxPossibleScore: number;
  syncRate: number;
  currentStreak: number;
  bestStreak: number;
  seatScores: Record<'top' | 'bottom', number>;
  lastRoundResult: SyncPickRoundResult | null;
  history: SyncPickRoundResult[];
  aiReport: SyncPickAiReport;
}

export type SyncPickAction =
  | {
      type: 'submit-choice';
      payload?: { seatId?: unknown; pick?: unknown; guessPartner?: unknown };
    }
  | { type: 'unlock-choice'; payload?: { seatId?: unknown } }
  | { type: 'reroll-question'; payload?: unknown }
  | { type: 'next-round'; payload?: unknown }
  | { type: 'rename-seat'; payload?: { seatId?: unknown; name?: unknown } }
  | {
      type: 'set-ai-report';
      payload?: {
        status?: unknown;
        relationTag?: unknown;
        summary?: unknown;
        highlight?: unknown;
        origin?: unknown;
      };
    };

export const BUILTIN_SYNC_PICK_QUESTIONS: SyncPickQuestion[] = [
  // 微甜破冰
  {
    prompt: '初见时最先让你产生好感的是什么',
    optionA: '温柔舒服的说话语气',
    optionB: '不经意的小细节与礼貌',
    category: '微甜破冰',
    discussHint: '聊聊你们第一次聊天或见面时印象最深的瞬间'
  },
  {
    prompt: '突然多出一天没安排的周末，更想怎么过',
    optionA: '窝在家里看电影点外卖',
    optionB: '临时起意去逛街或周边游',
    category: '微甜破冰',
    discussHint: '说说你们心目中最理想的「充电周末」长什么样'
  },
  {
    prompt: '夜晚散步时，更喜欢哪种氛围',
    optionA: '吹着晚风安安静静并肩走',
    optionB: '边走边聊各种天马行空的废话',
    category: '微甜破冰',
    discussHint: '你更享受「无声的陪伴」还是「说不完的废话」'
  },
  {
    prompt: '如果给对方准备一份小惊喜，更偏向哪种',
    optionA: '实用但默默记了很久的心愿小物',
    optionB: '带仪式感的手写卡片或小花束',
    category: '微甜破冰',
    discussHint: '最近有没有随口提过、但其实很想要的东西'
  },
  {
    prompt: '下雨天的傍晚，你更偏爱哪种画面',
    optionA: '在暖光咖啡馆听雨聊一下午',
    optionB: '共撑一把伞去吃热气腾腾的火锅',
    category: '微甜破冰',
    discussHint: '下雨天会让你们想出门还是想窝着'
  },
  {
    prompt: '互相分享音乐时，你更在意什么',
    optionA: '歌词里藏着的小心思',
    optionB: '旋律和当下氛围的感觉',
    category: '微甜破冰',
    discussHint: '互相推荐一首最近单曲循环的歌吧'
  },
  {
    prompt: '约会选餐厅时，更倾向哪种方式',
    optionA: '提前查好高分榜单稳妥不踩雷',
    optionB: '走到哪逛到哪，看眼缘推门就进',
    category: '微甜破冰',
    discussHint: '有没有哪次「盲选小店」反而惊艳到你'
  },
  {
    prompt: '互道晚安之后，你通常会',
    optionA: '放下手机很快安心入睡',
    optionB: '再刷一会儿手机或者回味刚才的聊天',
    category: '微甜破冰',
    discussHint: '你们的「晚安」到底是真睡了还是中场休息'
  },

  // 日常习惯
  {
    prompt: '出门旅行做攻略，你更像是哪一派',
    optionA: '精细排好路线与时间的计划派',
    optionB: '只订机酒、走到哪玩到哪的随性派',
    category: '日常习惯',
    discussHint: '如果一起去旅行，你们会怎么分工'
  },
  {
    prompt: '手机电量掉到多少时你会开始焦虑',
    optionA: '低于 50% 就想找充电宝',
    optionB: '不到 10% 绝不慌张',
    category: '日常习惯',
    discussHint: '平时出门谁更像那个自带充电宝的人'
  },
  {
    prompt: '工作日早上设闹钟的习惯是',
    optionA: '一个闹钟响完就利落起床',
    optionB: '每隔 5 分钟一排连环闹钟',
    category: '日常习惯',
    discussHint: '赖床时最希望对方怎么叫醒你'
  },
  {
    prompt: '吃火锅最后一口留给什么',
    optionA: '留给最爱的那一口肉或虾滑',
    optionB: '留给清爽解腻的蔬菜或主食',
    category: '日常习惯',
    discussHint: '说说各自吃火锅的必点灵魂菜品'
  },
  {
    prompt: '家里或房间的整理风格偏向',
    optionA: '物归原位，桌面干净才舒心',
    optionB: '乱中有序，顺手拿到最重要',
    category: '日常习惯',
    discussHint: '有哪些生活小习惯是你们绝对介意或不介意的'
  },
  {
    prompt: '看剧或看电影时，你更喜欢',
    optionA: '全程安静沉浸，看完再一起复盘',
    optionB: '边看边实时吐槽、暂停讨论细节',
    category: '日常习惯',
    discussHint: '有没有哪部剧你们很想拉着对方一起补完'
  },
  {
    prompt: '奶茶甜度与冰度的默契选择',
    optionA: '少糖/三分糖，清爽不腻派',
    optionB: '正常糖/全糖，快乐加倍派',
    category: '日常习惯',
    discussHint: '记得对方最常点的那杯饮品配方吗'
  },
  {
    prompt: '心情有点低落的时候，你更想',
    optionA: '先自己安静消化一会儿再聊',
    optionB: '立刻找亲近的人倾诉抱抱',
    category: '日常习惯',
    discussHint: '情绪低谷时，对方怎么做最能让你安心'
  },

  // 深度三观
  {
    prompt: '两人发生小分歧或冷战时，你更认可',
    optionA: '不过夜，当天把话说开再睡',
    optionB: '先各自冷静一晚，第二天心平气和聊',
    category: '深度三观',
    discussHint: '聊聊吵架后最容易让你一秒消气的举动'
  },
  {
    prompt: '在亲密关系里，你觉得更珍贵的是',
    optionA: '无话不谈的灵魂同频感',
    optionB: '彼此兜底的踏实安全感',
    category: '深度三观',
    discussHint: '在你的定义里，「安全感」具体来自哪些小事'
  },
  {
    prompt: '面对消费观差异，你更偏向哪种态度',
    optionA: '及时行乐，喜欢且负担得起就买',
    optionB: '理性规划，留足储蓄心里才踏实',
    category: '深度三观',
    discussHint: '哪类花销是你们觉得「最值得花钱」的领域'
  },
  {
    prompt: '亲密关系中的个人空间，你更倾向',
    optionA: '各自保留独处爱好与朋友圈',
    optionB: '尽量融入彼此生活，什么都一起体验',
    category: '深度三观',
    discussHint: '理想的相处距离是「靠得很近」还是「留点呼吸感」'
  },
  {
    prompt: '如果工作机会和理想生活城市冲突，你会更倾向',
    optionA: '优先追逐事业成长与大城市舞台',
    optionB: '优先选择生活节奏舒服、能陪伴彼此的地方',
    category: '深度三观',
    discussHint: '你们心目中未来最想一起居住的城市是哪里'
  },
  {
    prompt: '遇到不确定的重要选择时，你更相信',
    optionA: '反复权衡利弊后的理性判断',
    optionB: '第一瞬间心动的直觉选择',
    category: '深度三观',
    discussHint: '回想一次跟着直觉走、结果特别好的决定'
  },
  {
    prompt: '一段关系里，你更怕出现哪一种情况',
    optionA: '嘴上很甜但行动跟不上',
    optionB: '默默付出但从不表达爱意',
    category: '深度三观',
    discussHint: '你们各自的「爱的语言」更偏重表达还是行动'
  },
  {
    prompt: '对未来生活的期待，你更向往',
    optionA: '稳定安逸、细水长流的烟火气',
    optionB: '充满新鲜感、不断探索世界的冒险感',
    category: '深度三观',
    discussHint: '描绘一个五年后让你们都心动的周末场景'
  },

  // 脑洞假设
  {
    prompt: '如果能拥有一项恋爱超能力，你选哪一个',
    optionA: '随时瞬移到对方身边 10 分钟',
    optionB: '每天有一次机会听见对方此刻的心声',
    category: '脑洞假设',
    discussHint: '如果真有这个能力，你今天最想在什么时候用'
  },
  {
    prompt: '如果世界突然停电 24 小时，你会拉着对方做什么',
    optionA: '点上蜡烛聊通宵、玩桌游听歌',
    optionB: '开车或散步去郊外看久违的星空',
    category: '脑洞假设',
    discussHint: '没有手机和网络的一天，你们觉得会无聊还是更浪漫'
  },
  {
    prompt: '如果两人互换身体体验一天，你最想先做什么',
    optionA: '体验对方的日常工作与社交圈',
    optionB: '疯狂拍照留念并悄悄帮对方完成一件小事',
    category: '脑洞假设',
    discussHint: '你觉得对方日常里最辛苦或最有趣的事是什么'
  },
  {
    prompt: '中了一张只能两人使用的环球免费机票，第一站去哪',
    optionA: '冰岛或瑞士，看雪山极光与湖泊',
    optionB: '京都或地中海海岛，慢悠悠吃喝逛小巷',
    category: '脑洞假设',
    discussHint: '把你们最想一起打卡的三个地方放进愿望清单吧'
  },
  {
    prompt: '如果可以坐时光机，你更想和对方一起去',
    optionA: '回到彼此学生时代，悄悄看看当年的对方',
    optionB: '穿越到 10 年后，偷看一眼未来的我们',
    category: '脑洞假设',
    discussHint: '如果见到十年前的对方，你会对 TA 说什么'
  },
  {
    prompt: '如果一起开一家小店，你们更想开',
    optionA: '白天咖啡晚上微醺的暖木小酒馆',
    optionB: '有猫有书、可以晒太阳的杂货书店',
    category: '脑洞假设',
    discussHint: '给你们的梦幻小店起个名字吧'
  },

  // 恋爱偏好
  {
    prompt: '相处中，哪一种浪漫更能戳中你',
    optionA: '纪念日精心策划的专属仪式',
    optionB: '平凡日子里随手带回的一句「想到你喜欢」',
    category: '恋爱偏好',
    discussHint: '最近一次被对方暖到的小瞬间是什么'
  },
  {
    prompt: '发消息聊天时，你更喜欢哪种风格',
    optionA: '事事有回应、随时分享琐碎日常',
    optionB: '平时各自忙，晚上专心打一通语音电话',
    category: '恋爱偏好',
    discussHint: '对方没及时回消息时，你心里真实的小剧场是什么'
  },
  {
    prompt: '合照或发朋友圈，你的态度是',
    optionA: '大大方方记录并分享甜蜜日常',
    optionB: '只留在两人相册里偷偷珍藏',
    category: '恋爱偏好',
    discussHint: '你们手机里有没有一张特别喜欢的合影或截图'
  },
  {
    prompt: '如果对方今天特别累，你觉得最好的安慰是',
    optionA: '什么都不问，直接递上热饮和安静拥抱',
    optionB: '讲个笨拙的冷笑话逗对方笑出声',
    category: '恋爱偏好',
    discussHint: '累到不想说话时，你希望另一半怎么陪你'
  },
  {
    prompt: '两个人一起做饭，你更享受哪个角色',
    optionA: '掌勺主厨，看对方吃得开心最有成就感',
    optionB: '打下手洗菜递调料，顺便负责夸夸和洗碗',
    category: '恋爱偏好',
    discussHint: '各自报一道拿手菜或者最想学给对方做的菜'
  },
  {
    prompt: '你更偏爱对方怎么称呼你',
    optionA: '专属外号或带点调皮的昵称',
    optionB: '温柔直呼名字，带点认真和笃定',
    category: '恋爱偏好',
    discussHint: '有没有一个只属于你们俩的默契暗号或外号'
  },
  // 暧昧试探
  {
    prompt: '面对让你心动的人，你平时更偏向哪种打法',
    optionA: '直球出击，喜欢就要让对方清清楚楚感受到',
    optionB: '若即若离的眼神推拉，享受心照不宣的拉扯感',
    category: '暧昧试探',
    discussHint: '现场聊聊对方最近一次最撩到你的瞬间'
  },
  {
    prompt: '深夜和喜欢的人聊天或独处，你更抗拒不了哪一种',
    optionA: '压低嗓音在耳边或麦前说一句慢悠悠的偏爱',
    optionB: '突然安静下来直勾勾盯着你，什么都不说',
    category: '暧昧试探',
    discussHint: '试试现场复刻一下你选的那一种'
  },
  {
    prompt: '吃醋的时候，你的第一反应更像哪一种',
    optionA: '嘴硬装大度，但语气和眼神已经藏不住酸味',
    optionB: '直接贴过来宣示主权，明着要对方哄回来',
    category: '暧昧试探',
    discussHint: '对方怎么哄你才能在十秒内消气'
  },
  {
    prompt: '如果约会气氛刚刚好，你更期待哪一种突如其来的靠近',
    optionA: '过马路或并肩走时自然扣住手指不放开',
    optionB: '借着说悄悄话凑到耳边，顺便轻蹭一下脸颊',
    category: '暧昧试探',
    discussHint: '回忆一次你们最心跳加速的靠近瞬间'
  },
  {
    prompt: '被对方当面夸赞魅力时，你的真实状态更接近',
    optionA: '表面故作镇定回怼一句，其实心里早已乐开花',
    optionB: '直接顺杆爬反撩回去，看谁先脸红',
    category: '暧昧试探',
    discussHint: '你最吃对方夸你哪一个具体细节'
  },
  {
    prompt: '异地或没见面时，哪一种消息最容易让你瞬间想飞奔去见 TA',
    optionA: '一条带着微醺困意和呼吸声的深夜语音',
    optionB: '一句简短直白的「刚刚突然很想抱你」',
    category: '暧昧试探',
    discussHint: '今晚结束前要不要兑现你选的这一条'
  },
  // 亲密偏好
  {
    prompt: '在亲密氛围渐浓时，你更偏爱的灯光与环境是',
    optionA: '留一盏暖黄小夜灯，想看清对方眼神和微表情',
    optionB: '彻底关灯拉上窗帘，把感官完全交给呼吸和触碰',
    category: '亲密偏好',
    discussHint: '聊聊你们最舒服的氛围音乐或灯光习惯'
  },
  {
    prompt: '亲密互动的节奏里，你更享受扮演哪一个角色',
    optionA: '主动引导掌控节奏，看对方一点点被带动',
    optionB: '把控制权交给对方，安心沉浸在被主导的失控感里',
    category: '亲密偏好',
    discussHint: '有时候互换一下角色，说不定会有新惊喜'
  },
  {
    prompt: '关于突然的亲密袭击，你的真实态度是',
    optionA: '超喜欢毫无防备的突然壁咚或偷亲，心跳直接飙升',
    optionB: '更喜欢先用眼神和低语铺垫，享受慢慢升温的过程',
    category: '亲密偏好',
    discussHint: '给对方划一个最容易让你心动的重点提示'
  },
  {
    prompt: '在感官体验里，你觉得哪一项对你的杀伤力更大',
    optionA: '耳畔低沉的呼吸、气音和喊你专属称呼的声音',
    optionB: '指尖从手腕、颈侧慢慢游走的细腻触感',
    category: '亲密偏好',
    discussHint: '互相交换一条专属敏感点小提示'
  },
  {
    prompt: '亲密之后的余温时光，你最贪恋哪一种相处',
    optionA: '紧紧窝在怀里聊天或听彼此心跳直到睡着',
    optionB: '各自舒展躺好，脚尖或手指轻轻碰着对方就够安心',
    category: '亲密偏好',
    discussHint: '事后的温柔往往决定一段亲密记忆的甜度'
  },
  {
    prompt: '如果尝试一点新鲜的约会或角色情境，你更倾向',
    optionA: '假装陌生人在酒吧或微醺夜场重新搭讪彼此',
    optionB: '在家布置烛光香薰，定下「今晚只能听对方指挥」的小规矩',
    category: '亲密偏好',
    discussHint: '有没有哪一个情境你想在下一次独处时安排上'
  }
];

const BUILTIN_WHO_MORE_PROMPTS: ReadonlyArray<{ prompt: string; discussHint: string }> = [
  { prompt: '我们俩里，谁更容易先动心但嘴上死不承认', discussHint: '各自举一个对方口是心非的铁证' },
  { prompt: '我们俩里，谁的占有欲和吃醋阈值其实更高', discussHint: '说说你最见不得对方对谁太热情' },
  {
    prompt: '在亲密升温的瞬间，谁更容易率先主动迈出第一步',
    discussHint: '聊聊平时都是谁在暗中带节奏'
  },
  { prompt: '谁更容易被对方一个眼神或低声夸奖瞬间破防', discussHint: '现场测试一下到底是不是 TA' },
  {
    prompt: '谁在私下独处时的反差感比外人看到的更大',
    discussHint: '描述一个只有你见过的 TA 的另一面'
  },
  {
    prompt: '如果约定「不许先笑场对视 20 秒」，谁会先扛不住',
    discussHint: '嘴硬的现在就可以当场验证'
  },
  {
    prompt: '谁在约会或亲密时刻更喜欢掌控全局、暗暗指挥对方',
    discussHint: '另一方其实很享受还是想反客为主'
  },
  {
    prompt: '谁更擅长用撒娇、装无辜或者贴贴把对方拿捏得死死的',
    discussHint: '揭露对方最百试百灵的那一招'
  },
  {
    prompt: '深夜想对方的时候，谁更容易忍不住先发消息或打语音',
    discussHint: '翻翻最近一周谁主动找对方的次数更多'
  },
  {
    prompt: '谁脑海里其实藏着更多不好意思直接说出口的浪漫幻想',
    discussHint: '被指到的人要不要现场剧透一个'
  }
];

function buildWhoMoreQuestions(
  seats: [SyncPickSeat, SyncPickSeat],
  needed: number
): SyncPickQuestion[] {
  const optA = `${seats[0].avatar} ${seats[0].name}`;
  const optB = `${seats[1].avatar} ${seats[1].name}`;
  const list: SyncPickQuestion[] = [];
  for (let i = 0; i < Math.max(needed, BUILTIN_WHO_MORE_PROMPTS.length); i += 1) {
    const item = BUILTIN_WHO_MORE_PROMPTS[i % BUILTIN_WHO_MORE_PROMPTS.length]!;
    list.push({
      prompt: item.prompt,
      optionA: optA,
      optionB: optB,
      category: '谁更互指',
      discussHint: item.discussHint
    });
  }
  return list;
}

function normalizeOption(value: unknown): SyncPickOptionKey | null {
  if (value === 'A' || value === 'B') return value;
  return null;
}

function normalizeSeatId(value: unknown): 'top' | 'bottom' | null {
  if (value === 'top' || value === 'bottom') return value;
  return null;
}

function resolveRoundMode(
  subMode: SyncPickSubMode,
  round: number,
  totalRounds: number
): SyncPickRoundMode {
  if (subMode === 'sync' || subMode === 'who_more') return 'sync';
  if (subMode === 'guess') return 'guess';
  const splitPoint = Math.ceil(totalRounds / 2);
  return round <= splitPoint ? 'sync' : 'guess';
}

function parseSeed(seed: unknown, needed: number, themeRaw: string): SyncPickInitSeed {
  const themes = parseSyncPickThemes(themeRaw);
  const fallbackThemeLabel = themes.length > 0 ? themes.join(' / ') : '综合默契';

  if (seed && typeof seed === 'object') {
    const s = seed as Partial<SyncPickInitSeed>;
    if (Array.isArray(s.questions) && s.questions.length > 0) {
      const valid = s.questions.filter(
        (item): item is SyncPickQuestion =>
          Boolean(item) &&
          typeof item.prompt === 'string' &&
          item.prompt.trim().length > 0 &&
          typeof item.optionA === 'string' &&
          item.optionA.trim().length > 0 &&
          typeof item.optionB === 'string' &&
          item.optionB.trim().length > 0
      );
      if (valid.length > 0) {
        const pool = [...valid];
        let cursor = 0;
        while (pool.length < needed) {
          const item = BUILTIN_SYNC_PICK_QUESTIONS[cursor % BUILTIN_SYNC_PICK_QUESTIONS.length]!;
          if (!pool.some((q) => q.prompt === item.prompt)) {
            pool.push(item);
          } else {
            pool.push(valid[cursor % valid.length]!);
          }
          cursor += 1;
        }
        return {
          questions: pool,
          origin: s.origin === 'ai' || s.origin === 'ai-fallback' ? s.origin : 'builtin',
          themeLabel:
            typeof s.themeLabel === 'string' && s.themeLabel.trim().length > 0
              ? s.themeLabel.trim()
              : fallbackThemeLabel
        };
      }
    }
  }

  const matched =
    themes.length > 0
      ? BUILTIN_SYNC_PICK_QUESTIONS.filter((q) => themes.includes(q.category))
      : BUILTIN_SYNC_PICK_QUESTIONS;
  const source = matched.length > 0 ? matched : BUILTIN_SYNC_PICK_QUESTIONS;
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  const pool: SyncPickQuestion[] = [];
  for (let i = 0; i < Math.max(needed, source.length); i += 1) {
    pool.push(shuffled[i % shuffled.length]!);
  }
  return {
    questions: pool,
    origin: 'builtin',
    themeLabel: fallbackThemeLabel
  };
}

export function computeSyncRate(totalScore: number, maxPossibleScore: number): number {
  if (maxPossibleScore <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((totalScore / maxPossibleScore) * 100)));
}

export function getSyncPickRelationBadge(syncRate: number): string {
  if (syncRate >= 90) return '灵魂共振 · 天作之合';
  if (syncRate >= 75) return '心有灵犀 · 默契拍档';
  if (syncRate >= 55) return '微甜升温 · 渐入佳境';
  if (syncRate >= 35) return '互补奇遇 · 反差萌CP';
  return '神秘探索 · 充满惊喜';
}

function buildSeats(
  players: GamePlayerSeed[],
  resolvedPlayMode: SyncPickResolvedPlayMode
): [SyncPickSeat, SyncPickSeat] {
  const first = players[0];
  const second = players[1];

  if (resolvedPlayMode === 'online' && first && second) {
    return [
      {
        seatId: 'top',
        playerId: first.id,
        name: first.name,
        avatar: first.avatar
      },
      {
        seatId: 'bottom',
        playerId: second.id,
        name: second.name,
        avatar: second.avatar
      }
    ];
  }

  return [
    {
      seatId: 'top',
      playerId: second ? second.id : 'local-top',
      name: second ? second.name : 'TA',
      avatar: second ? second.avatar : '🌙'
    },
    {
      seatId: 'bottom',
      playerId: first ? first.id : 'local-bottom',
      name: first ? first.name : '我',
      avatar: first ? first.avatar : '☀️'
    }
  ];
}

function resolveSeatForActor(
  state: SyncPickServerState,
  playerId: string,
  requestedSeatId: 'top' | 'bottom' | null
): 'top' | 'bottom' | null {
  if (state.resolvedPlayMode === 'split') {
    if (requestedSeatId) return requestedSeatId;
    const direct = state.seats.find((s) => s.playerId === playerId);
    return direct ? direct.seatId : null;
  }
  const matched = state.seats.find((s) => s.playerId === playerId);
  return matched ? matched.seatId : null;
}

function finalizeCurrentRound(state: SyncPickServerState, now: number): SyncPickServerState {
  const topSub = state.submissions.top;
  const bottomSub = state.submissions.bottom;
  if (!topSub || !bottomSub) return state;

  const matched = topSub.pick === bottomSub.pick;
  const topGuessedRight =
    state.currentRoundMode === 'guess' && topSub.guessPartner === bottomSub.pick;
  const bottomGuessedRight =
    state.currentRoundMode === 'guess' && bottomSub.guessPartner === topSub.pick;

  let roundScore = 0;
  const maxRoundScore = state.currentRoundMode === 'sync' ? 10 : 20;
  const nextSeatScores = { ...state.seatScores };

  if (state.currentRoundMode === 'sync') {
    roundScore = matched ? 10 : 0;
    if (matched) {
      nextSeatScores.top += 10;
      nextSeatScores.bottom += 10;
    }
  } else {
    if (topGuessedRight) {
      roundScore += 10;
      nextSeatScores.top += 10;
    }
    if (bottomGuessedRight) {
      roundScore += 10;
      nextSeatScores.bottom += 10;
    }
  }

  const isHit = state.currentRoundMode === 'sync' ? matched : topGuessedRight && bottomGuessedRight;
  const nextStreak = isHit ? state.currentStreak + 1 : 0;
  const nextBestStreak = Math.max(state.bestStreak, nextStreak);

  const summary: SyncPickRoundResult = {
    round: state.currentRound,
    roundMode: state.currentRoundMode,
    question: state.currentQuestion,
    picks: {
      top: topSub.pick,
      bottom: bottomSub.pick
    },
    guesses: {
      top: topSub.guessPartner,
      bottom: bottomSub.guessPartner
    },
    matched,
    topGuessedRight,
    bottomGuessedRight,
    roundScore,
    maxRoundScore,
    streakAfter: nextStreak
  };

  return {
    ...state,
    stage: 'reveal',
    revealStartedAt: now,
    totalScore: state.totalScore + roundScore,
    maxPossibleScore: state.maxPossibleScore + maxRoundScore,
    currentStreak: nextStreak,
    bestStreak: nextBestStreak,
    seatScores: nextSeatScores,
    lastRoundResult: summary,
    history: [...state.history, summary]
  };
}

export const syncPickMeta: GameMeta = {
  id: 'sync-pick',
  name: '灵魂同步',
  category: 'party',
  tagline: '双人盲选二选一，支持单机 180° 分屏与线上同步翻牌测默契',
  description:
    '零门槛不尬场的双人默契二选一：支持盲选同步与猜 TA 选什么两种玩法，单机上下对向分屏防偷看，线上双端同步锁定揭晓，局末生成 AI 默契小报告',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '6-12 分钟',
  tags: ['双人默契', '单机分屏', 'AI 报告'],
  aiPowered: true,
  status: 'ready'
};

export const syncPickConfigFields: GameConfigField[] = [
  {
    key: 'subMode',
    label: '玩法模式',
    description: '盲选同步测同频，猜 TA 选什么测彼此了解，混合模式前半同频后半互猜',
    type: 'select',
    options: [
      { label: '盲选同步（测三观同频）', value: 'sync' },
      { label: '猜 TA 选什么（测了解程度）', value: 'guess' },
      { label: '自由混合（同频 + 互猜）', value: 'mixed' },
      { label: '谁更 ___（双人互指调情）', value: 'who_more' }
    ]
  },
  {
    key: 'rounds',
    label: '总回合数',
    description: '每局共进行几道二选一默契题，推荐 6 题节奏最舒服',
    type: 'number',
    min: 3,
    max: 12,
    step: 1
  },
  {
    key: 'playMode',
    label: '设备场景',
    description: '自动模式：1 人建房即开单机 180° 上下分屏，2 人入房自动双端联机同步',
    type: 'select',
    options: [
      { label: '自动适配（推荐）', value: 'auto' },
      { label: '单机上下分屏（一台手机面对面）', value: 'split' },
      { label: '双端联机同步（两人各持手机）', value: 'online' }
    ]
  },
  {
    key: 'allowReroll',
    label: '允许换题',
    description: '遇到不合适的话题时，每轮最多可免费换题 2 次',
    type: 'boolean'
  },
  {
    key: 'enableAiReport',
    label: '局末默契小报告',
    description: '整局结束后由 AI 根据双方作答生成专属关系标签与默契点评',
    type: 'boolean'
  },
  {
    key: 'theme',
    label: '题包分类（可选）',
    description: '可点选微甜破冰、日常习惯、深度三观等分类，留空则综合混搭',
    type: 'text',
    placeholder: '如：微甜破冰、恋爱偏好，留空综合混搭',
    maxLength: 60
  }
];

export const syncPickModule: GameModule<
  SyncPickConfig,
  SyncPickServerState,
  SyncPickClientState,
  SyncPickAction
> = {
  meta: syncPickMeta,
  configSchema: syncPickConfigSchema,
  defaultConfig: {
    subMode: 'sync',
    rounds: 6,
    playMode: 'auto',
    allowReroll: true,
    enableAiReport: true,
    theme: ''
  },
  configFields: syncPickConfigFields,

  createInitialState({ players, config, now, seed }) {
    const parsed = syncPickConfigSchema.parse(config);
    const resolvedPlayMode: SyncPickResolvedPlayMode =
      parsed.playMode === 'split'
        ? 'split'
        : parsed.playMode === 'online' && players.length >= 2
          ? 'online'
          : players.length >= 2
            ? 'online'
            : 'split';

    const needed = parsed.rounds * 2 + 4;
    const seats = buildSeats(players, resolvedPlayMode);
    const initSeed =
      parsed.subMode === 'who_more'
        ? {
            questions: buildWhoMoreQuestions(seats, needed),
            origin: 'builtin' as SyncPickOrigin,
            themeLabel: '谁更互指'
          }
        : parseSeed(seed, needed, parsed.theme);
    const currentQuestion = initSeed.questions[0] ?? BUILTIN_SYNC_PICK_QUESTIONS[0]!;

    return {
      stage: 'picking',
      origin: initSeed.origin,
      themeLabel: initSeed.themeLabel ?? '综合默契',
      config: parsed,
      resolvedPlayMode,
      seats,
      currentRound: 1,
      totalRounds: parsed.rounds,
      currentRoundMode: resolveRoundMode(parsed.subMode, 1, parsed.rounds),
      questionPool: initSeed.questions,
      nextQuestionCursor: 1,
      currentQuestion,
      rerollUsedInRound: 0,
      submissions: {},
      revealStartedAt: null,
      totalScore: 0,
      maxPossibleScore: 0,
      currentStreak: 0,
      bestStreak: 0,
      seatScores: { top: 0, bottom: 0 },
      lastRoundResult: null,
      history: [],
      aiReport: {
        status: 'idle',
        relationTag: '',
        summary: '',
        highlight: '',
        origin: null,
        updatedAt: null
      },
      startedAt: now
    };
  },

  reduce(state, action, context) {
    if (action.type === 'set-ai-report') {
      const payload = action.payload ?? {};
      const status =
        payload.status === 'loading' ||
        payload.status === 'ready' ||
        payload.status === 'failed' ||
        payload.status === 'idle'
          ? payload.status
          : state.aiReport.status;
      return {
        state: {
          ...state,
          aiReport: {
            status,
            relationTag:
              typeof payload.relationTag === 'string'
                ? payload.relationTag.trim().slice(0, 40)
                : state.aiReport.relationTag,
            summary:
              typeof payload.summary === 'string'
                ? payload.summary.trim().slice(0, 500)
                : state.aiReport.summary,
            highlight:
              typeof payload.highlight === 'string'
                ? payload.highlight.trim().slice(0, 200)
                : state.aiReport.highlight,
            origin:
              payload.origin === 'ai' || payload.origin === 'local'
                ? payload.origin
                : state.aiReport.origin,
            updatedAt: context.now
          }
        }
      };
    }

    if (state.stage === 'finished') {
      return { state };
    }

    if (action.type === 'rename-seat') {
      if (state.resolvedPlayMode !== 'split') return { state };
      const canRename = context.isAdmin || state.seats.some((s) => s.playerId === context.playerId);
      if (!canRename) {
        return {
          state,
          toast: { level: 'warn', message: '仅房主或参与方可修改席位昵称' }
        };
      }
      const seatId = normalizeSeatId(action.payload?.seatId);
      const rawName = typeof action.payload?.name === 'string' ? action.payload.name.trim() : '';
      if (!seatId || !rawName) return { state };
      const safeName = rawName.slice(0, 12);
      const nextSeats: [SyncPickSeat, SyncPickSeat] = [
        state.seats[0].seatId === seatId ? { ...state.seats[0], name: safeName } : state.seats[0],
        state.seats[1].seatId === seatId ? { ...state.seats[1], name: safeName } : state.seats[1]
      ];
      if (state.config.subMode === 'who_more') {
        const optA = `${nextSeats[0].avatar} ${nextSeats[0].name}`;
        const optB = `${nextSeats[1].avatar} ${nextSeats[1].name}`;
        return {
          state: {
            ...state,
            seats: nextSeats,
            currentQuestion: {
              ...state.currentQuestion,
              optionA: optA,
              optionB: optB
            },
            questionPool: state.questionPool.map((q) => ({
              ...q,
              optionA: optA,
              optionB: optB
            }))
          }
        };
      }
      return {
        state: {
          ...state,
          seats: nextSeats
        }
      };
    }

    if (action.type === 'reroll-question') {
      if (state.stage !== 'picking') return { state };
      const canReroll = context.isAdmin || state.seats.some((s) => s.playerId === context.playerId);
      if (!canReroll) {
        return {
          state,
          toast: { level: 'warn', message: '仅对局参与方或房主可换题' }
        };
      }
      if (!state.config.allowReroll) {
        return {
          state,
          toast: { level: 'warn', message: '本局未开启换题功能' }
        };
      }
      if (state.rerollUsedInRound >= 2) {
        return {
          state,
          toast: { level: 'warn', message: '本轮换题次数已用完' }
        };
      }
      if (Object.keys(state.submissions).length > 0) {
        return {
          state,
          toast: { level: 'warn', message: '已有玩家锁定答案，无法换题' }
        };
      }
      const nextQuestion =
        state.questionPool[state.nextQuestionCursor % state.questionPool.length] ??
        BUILTIN_SYNC_PICK_QUESTIONS[0]!;
      return {
        state: {
          ...state,
          currentQuestion: nextQuestion,
          nextQuestionCursor: state.nextQuestionCursor + 1,
          rerollUsedInRound: state.rerollUsedInRound + 1
        },
        toast: { level: 'info', message: '已换一道新题' }
      };
    }

    if (action.type === 'submit-choice') {
      if (state.stage !== 'picking') return { state };
      const requestedSeat = normalizeSeatId(action.payload?.seatId);
      const seatId = resolveSeatForActor(state, context.playerId, requestedSeat);
      if (!seatId) {
        return {
          state,
          toast: { level: 'warn', message: '仅对局参与方可作答' }
        };
      }
      const pick = normalizeOption(action.payload?.pick);
      if (!pick) {
        return {
          state,
          toast: { level: 'warn', message: '请选择 A 或 B 选项' }
        };
      }
      let guessPartner: SyncPickOptionKey | null = null;
      if (state.currentRoundMode === 'guess') {
        guessPartner = normalizeOption(action.payload?.guessPartner);
        if (!guessPartner) {
          return {
            state,
            toast: { level: 'warn', message: '请同时押注你猜 TA 会选哪一项' }
          };
        }
      }

      const nextSubmissions: Partial<Record<'top' | 'bottom', SyncPickSubmission>> = {
        ...state.submissions,
        [seatId]: {
          pick,
          guessPartner,
          lockedAt: context.now
        }
      };

      const updated: SyncPickServerState = {
        ...state,
        submissions: nextSubmissions
      };

      if (nextSubmissions.top && nextSubmissions.bottom) {
        return {
          state: finalizeCurrentRound(updated, context.now)
        };
      }

      return { state: updated };
    }

    if (action.type === 'unlock-choice') {
      if (state.stage !== 'picking') return { state };
      const requestedSeat = normalizeSeatId(action.payload?.seatId);
      const seatId = resolveSeatForActor(state, context.playerId, requestedSeat);
      if (!seatId || !state.submissions[seatId]) return { state };
      const nextSubmissions = { ...state.submissions };
      delete nextSubmissions[seatId];
      return {
        state: {
          ...state,
          submissions: nextSubmissions
        }
      };
    }

    if (action.type === 'next-round') {
      if (state.stage !== 'reveal') return { state };
      const canAdvance =
        state.resolvedPlayMode === 'split' ||
        context.isAdmin ||
        state.seats.some((s) => s.playerId === context.playerId);
      if (!canAdvance) return { state };

      if (state.currentRound >= state.totalRounds) {
        return {
          state: {
            ...state,
            stage: 'finished',
            aiReport: state.config.enableAiReport
              ? {
                  ...state.aiReport,
                  status: 'loading'
                }
              : state.aiReport
          },
          ended: true
        };
      }

      const nextRound = state.currentRound + 1;
      const nextQuestion =
        state.questionPool[state.nextQuestionCursor % state.questionPool.length] ??
        BUILTIN_SYNC_PICK_QUESTIONS[nextRound % BUILTIN_SYNC_PICK_QUESTIONS.length]!;

      return {
        state: {
          ...state,
          stage: 'picking',
          currentRound: nextRound,
          currentRoundMode: resolveRoundMode(state.config.subMode, nextRound, state.totalRounds),
          currentQuestion: nextQuestion,
          nextQuestionCursor: state.nextQuestionCursor + 1,
          rerollUsedInRound: 0,
          submissions: {},
          revealStartedAt: null
        }
      };
    }

    return { state };
  },

  projectState(state, playerId) {
    const matchedSeat = state.seats.find((s) => s.playerId === playerId);
    const mySeatId = state.resolvedPlayMode === 'online' ? (matchedSeat?.seatId ?? null) : null;
    const lockedSeatIds: Array<'top' | 'bottom'> = [];
    if (state.submissions.top) lockedSeatIds.push('top');
    if (state.submissions.bottom) lockedSeatIds.push('bottom');

    // 在 picking 阶段严格裁剪：
    // - 联机模式：只返回调用者自己的 mySubmission，绝不暴露另一方的选择
    // - 单机分屏模式：单方锁定后隐藏选项详情（mySubmission 为 null），防止对方偷看
    const mySubmission =
      state.stage === 'picking' && state.resolvedPlayMode === 'online' && mySeatId
        ? (state.submissions[mySeatId] ?? null)
        : null;

    return {
      kind: 'sync-pick',
      stage: state.stage,
      origin: state.origin,
      themeLabel: state.themeLabel,
      subMode: state.config.subMode,
      resolvedPlayMode: state.resolvedPlayMode,
      allowReroll: state.config.allowReroll,
      enableAiReport: state.config.enableAiReport,
      seats: state.seats,
      mySeatId,
      currentRound: state.currentRound,
      totalRounds: state.totalRounds,
      currentRoundMode: state.currentRoundMode,
      currentQuestion: state.currentQuestion,
      rerollUsedInRound: state.rerollUsedInRound,
      lockedSeatIds,
      mySubmission,
      revealStartedAt: state.revealStartedAt,
      totalScore: state.totalScore,
      maxPossibleScore: state.maxPossibleScore,
      syncRate: computeSyncRate(state.totalScore, state.maxPossibleScore),
      currentStreak: state.currentStreak,
      bestStreak: state.bestStreak,
      seatScores: state.seatScores,
      lastRoundResult: state.lastRoundResult,
      history: state.history,
      aiReport: state.aiReport
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    if (state.stage !== 'finished') return null;
    const syncRate = computeSyncRate(state.totalScore, state.maxPossibleScore);
    const relationTag = state.aiReport.relationTag || getSyncPickRelationBadge(syncRate);
    const matchedCount = state.history.filter((r) => r.matched).length;

    return {
      winnerSummary: `默契度 ${syncRate}% · ${relationTag}`,
      topicSummary: `${state.themeLabel} · 共 ${state.history.length} 题（同频 ${matchedCount} 题）`,
      result: {
        syncRate,
        relationTag,
        totalScore: state.totalScore,
        maxPossibleScore: state.maxPossibleScore,
        bestStreak: state.bestStreak,
        subMode: state.config.subMode,
        resolvedPlayMode: state.resolvedPlayMode,
        themeLabel: state.themeLabel,
        aiSummary: state.aiReport.summary || '',
        roundHighlights: state.history.slice(0, 6).map((r) => ({
          round: r.round,
          prompt: r.question.prompt,
          optionA: r.question.optionA,
          optionB: r.question.optionB,
          matched: r.matched,
          roundScore: r.roundScore
        }))
      },
      players: players.map((p) => {
        const seat = state.seats.find((s) => s.playerId === p.id);
        const seatScore = seat ? state.seatScores[seat.seatId] : 0;
        const roleLabel = seat ? (seat.seatId === 'top' ? '上方席位' : '下方席位') : '观战';
        return {
          playerSeatId: p.id,
          roleLabel,
          score: seatScore,
          isWinner: Boolean(seat) && syncRate >= 60,
          detail: {
            seatId: seat?.seatId ?? null,
            syncRate
          }
        };
      })
    };
  }
};
