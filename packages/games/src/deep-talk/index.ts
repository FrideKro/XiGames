import { z } from 'zod';
import type {
  GameConfigField,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';

export type DeepTalkTier = 'icebreak' | 'spark' | 'deep' | 'heat';

export type DeepTalkFollowupTone = 'warm' | 'tease';

export type DeepTalkPlayMode = 'shared' | 'online';

export type DeepTalkStage = 'table' | 'finished';

export interface DeepTalkTierMeta {
  id: DeepTalkTier;
  label: string;
  subtitle: string;
  level: 1 | 2 | 3 | 4;
}

export const DEEP_TALK_TIERS: readonly DeepTalkTierMeta[] = [
  {
    id: 'icebreak',
    label: '微醺破冰',
    subtitle: '轻松开场，找回松弛感',
    level: 1
  },
  {
    id: 'spark',
    label: '心动试探',
    subtitle: '拉近距离，听见小心思',
    level: 2
  },
  {
    id: 'deep',
    label: '深夜交心',
    subtitle: '慢下来，聊点真正重要的话',
    level: 3
  },
  {
    id: 'heat',
    label: '炽热越界',
    subtitle: '亲密坦白，探索心跳边界',
    level: 4
  }
];

export interface DeepTalkCard {
  id: string;
  tier: DeepTalkTier;
  tag: string;
  prompt: string;
  sparkTip: string;
  followUpHint: string;
  source: 'builtin' | 'ai' | 'custom';
}

export interface DeepTalkFollowup {
  id: string;
  question: string;
  origin: 'ai' | 'local';
  createdAt: number;
}

export interface DeepTalkActiveCard {
  card: DeepTalkCard;
  flipped: boolean;
  favorited: boolean;
  reversed: boolean;
  speakerIndex: 0 | 1;
  drawnAt: number;
  followups: DeepTalkFollowup[];
  followupLoading: boolean;
  followupError: string | null;
}

export interface DeepTalkHistoryEntry {
  card: DeepTalkCard;
  favorited: boolean;
  skipped: boolean;
  reversed: boolean;
  speakerName: string;
  followups: DeepTalkFollowup[];
  archivedAt: number;
}

export interface DeepTalkSeat {
  seatIndex: 0 | 1;
  id: string;
  name: string;
  avatar: string;
}

export interface DeepTalkConfig extends Record<string, unknown> {
  startTier: DeepTalkTier;
  followupTone: DeepTalkFollowupTone;
  targetCards: number;
  skipTokens: number;
  reverseTokens: number;
  aiFollowupTokens: number;
  theme: string;
}

export interface DeepTalkSeed {
  cards?: Array<{
    tier: DeepTalkTier;
    tag?: string;
    prompt: string;
    sparkTip?: string;
    followUpHint?: string;
  }>;
  origin?: 'ai' | 'builtin';
}

export interface DeepTalkServerState {
  kind: 'deep-talk';
  config: DeepTalkConfig;
  resolvedPlayMode: DeepTalkPlayMode;
  stage: DeepTalkStage;
  seats: [DeepTalkSeat, DeepTalkSeat];
  activeTier: DeepTalkTier;
  activeSpeakerIndex: 0 | 1;
  heatUnlocked: boolean;
  heatConsentIds: string[];
  followupTone: DeepTalkFollowupTone;
  deck: Record<DeepTalkTier, DeepTalkCard[]>;
  usedCardIds: string[];
  currentCard: DeepTalkActiveCard | null;
  history: DeepTalkHistoryEntry[];
  tokens: {
    skip: number;
    reverse: number;
    aiFollowup: number;
  };
  drawnCount: number;
  skippedCount: number;
  customCardsCount: number;
  aiOrigin: 'ai' | 'builtin';
  startedAt: number;
  finishedAt: number | null;
}

export interface DeepTalkClientState {
  kind: 'deep-talk';
  config: DeepTalkConfig;
  resolvedPlayMode: DeepTalkPlayMode;
  stage: DeepTalkStage;
  seats: [DeepTalkSeat, DeepTalkSeat];
  mySeatIndex: 0 | 1 | null;
  activeTier: DeepTalkTier;
  activeSpeakerIndex: 0 | 1;
  heatUnlocked: boolean;
  heatConsentIds: string[];
  followupTone: DeepTalkFollowupTone;
  deckCounts: Record<DeepTalkTier, number>;
  currentCard: DeepTalkActiveCard | null;
  history: DeepTalkHistoryEntry[];
  tokens: {
    skip: number;
    reverse: number;
    aiFollowup: number;
  };
  drawnCount: number;
  skippedCount: number;
  favoriteCount: number;
  customCardsCount: number;
  aiOrigin: 'ai' | 'builtin';
  startedAt: number;
  finishedAt: number | null;
}

export type DeepTalkAction =
  | { type: 'select-tier'; payload?: { tier?: DeepTalkTier } }
  | { type: 'draw-card'; payload?: { tier?: DeepTalkTier; autoFlip?: boolean } }
  | { type: 'flip-card'; payload?: Record<string, never> }
  | { type: 'toggle-favorite'; payload?: { cardId?: string } }
  | { type: 'use-skip'; payload?: Record<string, never> }
  | { type: 'use-reverse'; payload?: Record<string, never> }
  | { type: 'request-ai-followup'; payload?: Record<string, never> }
  | {
      type: 'apply-ai-followup';
      payload?: {
        cardId?: string;
        question?: string;
        origin?: 'ai' | 'local';
        error?: string;
      };
    }
  | {
      type: 'add-custom-card';
      payload?: { tier?: DeepTalkTier; prompt?: string; sparkTip?: string };
    }
  | { type: 'confirm-heat-unlock'; payload?: Record<string, never> }
  | { type: 'set-followup-tone'; payload?: { tone?: DeepTalkFollowupTone } }
  | { type: 'rename-seat'; payload?: { seatIndex?: number; name?: string } }
  | { type: 'finish-session'; payload?: Record<string, never> };

export const BUILTIN_DEEP_TALK_CARDS: readonly DeepTalkCard[] = [
  // 一档：微醺破冰（12 张）
  {
    id: 'dt-ice-01',
    tier: 'icebreak',
    tag: '初印象',
    prompt: '第一次见到或聊上我的时候，你心里冒出来的第一个念头是什么',
    sparkTip: '越具体越好，比如某个小动作或语气',
    followUpHint: '那后来哪一瞬间，让你觉得我和你最初想的不太一样',
    source: 'builtin'
  },
  {
    id: 'dt-ice-02',
    tier: 'icebreak',
    tag: '日常片刻',
    prompt: '如果今天突然多出三个完全自由的小时，你最想拉着我去做什么',
    sparkTip: '不用考虑预算和距离，随心说',
    followUpHint: '这三小时结束前，你最想留下的最后一个画面是什么',
    source: 'builtin'
  },
  {
    id: 'dt-ice-03',
    tier: 'icebreak',
    tag: '小怪癖',
    prompt: '你有一个平时不太告诉别人、但其实挺可爱的生活小习惯吗',
    sparkTip: '比如听歌顺序、睡前仪式或奇怪的强迫症',
    followUpHint: '如果以后我发现你在做这件事，你会希望我配合还是装作没看见',
    source: 'builtin'
  },
  {
    id: 'dt-ice-04',
    tier: 'icebreak',
    tag: '氛围感',
    prompt: '哪一种天气、时间段或气味，最容易让你突然心情变好',
    sparkTip: '试着描述一个你最喜欢的感官瞬间',
    followUpHint: '如果把这种氛围变成一次约会，你会把地点选在哪里',
    source: 'builtin'
  },
  {
    id: 'dt-ice-05',
    tier: 'icebreak',
    tag: '反差萌',
    prompt: '你觉得自己在熟人面前和在陌生人面前，反差最大的地方是什么',
    sparkTip: '顺便猜猜对方眼里的你是哪一面',
    followUpHint: '你觉得现在在我面前，已经展示出几成真实的自己了',
    source: 'builtin'
  },
  {
    id: 'dt-ice-06',
    tier: 'icebreak',
    tag: '快乐清单',
    prompt: '最近一个月里，哪一件很小但让你开心了很久的事值得分享',
    sparkTip: '越琐碎的小确幸越有画面感',
    followUpHint: '当下发生那件事的时候，你第一个想发消息分享的人是谁',
    source: 'builtin'
  },
  {
    id: 'dt-ice-07',
    tier: 'icebreak',
    tag: '味蕾记忆',
    prompt: '如果要带我去吃一顿你私藏的深夜宵夜，你会点哪三样东西',
    sparkTip: '说说为什么这几样对你来说特别好吃',
    followUpHint: '这顿宵夜对你来说，有没有关联着某段特别的回忆',
    source: 'builtin'
  },
  {
    id: 'dt-ice-08',
    tier: 'icebreak',
    tag: '声音偏好',
    prompt: '你听过最让你觉得安心或治愈的一种声音是什么',
    sparkTip: '自然声、生活白噪音或者某句口头禅都算',
    followUpHint: '那我的声音或者说话方式里，有没有哪个瞬间让你觉得很舒服',
    source: 'builtin'
  },
  {
    id: 'dt-ice-09',
    tier: 'icebreak',
    tag: '松弛时刻',
    prompt: '当你累到不想说话的时候，通常怎么给自己充电',
    sparkTip: '听听彼此的“低电量恢复指南”',
    followUpHint: '这种时候，你会更希望对方安静陪着，还是讲点废话逗你笑',
    source: 'builtin'
  },
  {
    id: 'dt-ice-10',
    tier: 'icebreak',
    tag: '脑洞假设',
    prompt: '如果我们被困在一间停电的便利店里一整晚，你觉得我们会怎么度过',
    sparkTip: '先选两样你会立刻拿来吃的零食',
    followUpHint: '到天快亮的时候，你猜我们聊得最久的话题会是什么',
    source: 'builtin'
  },
  {
    id: 'dt-ice-11',
    tier: 'icebreak',
    tag: '审美雷达',
    prompt: '哪一部电影、歌单或书，如果对方也喜欢，你会瞬间好感翻倍',
    sparkTip: '说说它打动你的那个点',
    followUpHint: '如果今晚一起重温它，你最想观察我看到哪一幕时的表情',
    source: 'builtin'
  },
  {
    id: 'dt-ice-12',
    tier: 'icebreak',
    tag: '即时观察',
    prompt: '就在此刻，用三个词形容一下你眼里的我',
    sparkTip: '先别解释，说出来再逐个揭晓理由',
    followUpHint: '这三个词里，哪一个是你最希望以后也一直不变的',
    source: 'builtin'
  },

  // 二档：心动试探（12 张）
  {
    id: 'dt-spark-01',
    tier: 'spark',
    tag: '心动瞬间',
    prompt: '我们认识以来，有没有哪一个很小的瞬间，曾让你突然心跳漏了一拍',
    sparkTip: '可能对方自己完全没意识到',
    followUpHint: '那一刻你表面上装作很镇定，其实心里在想什么',
    source: 'builtin'
  },
  {
    id: 'dt-spark-02',
    tier: 'spark',
    tag: '偏爱信号',
    prompt: '你对一个人真的动心时，通常会有哪些藏不住的小表现',
    sparkTip: '对照看看自己最近有没有中招',
    followUpHint: '那你觉得这些表现里，我最近有没有不小心触发过哪一条',
    source: 'builtin'
  },
  {
    id: 'dt-spark-03',
    tier: 'spark',
    tag: '吃醋阈值',
    prompt: '什么情况下你会有点小介意或暗暗吃醋，但嘴上又不太好意思直说',
    sparkTip: '提前交换一下彼此的“小警报”',
    followUpHint: '如果真出现这种情况，我做什么最能让你一秒消气',
    source: 'builtin'
  },
  {
    id: 'dt-spark-04',
    tier: 'spark',
    tag: '浪漫定义',
    prompt: '对你来说，比“送贵重礼物”更戳心的浪漫细节是什么',
    sparkTip: '往往藏在“我记得你提过”里',
    followUpHint: '有没有哪件小事，是你一直期待有人能专门为你做的',
    source: 'builtin'
  },
  {
    id: 'dt-spark-05',
    tier: 'spark',
    tag: '亲密距离',
    prompt: '在一段关系里，你更喜欢黏在一起的炙热，还是彼此留白的默契',
    sparkTip: '说说你最舒服的相处频率',
    followUpHint: '如果我们俩的节奏偶尔不太一样，你希望我们怎么磨合',
    source: 'builtin'
  },
  {
    id: 'dt-spark-06',
    tier: 'spark',
    tag: '嘴硬时刻',
    prompt: '你有没有过明明很想联系对方，却因为矜持或犹豫把打好的字删掉的经历',
    sparkTip: '可以坦白一次最近的小犹豫',
    followUpHint: '如果现在允许你把那句删掉的话补发出来，它大概是什么内容',
    source: 'builtin'
  },
  {
    id: 'dt-spark-07',
    tier: 'spark',
    tag: '直球夸夸',
    prompt: '如果现在必须认真夸我两件事，而且不能敷衍，你会夸哪两件',
    sparkTip: '看着对方眼睛或放慢语速说出来',
    followUpHint: '这两件事里，哪一件是你平时心里想过很多次但一直没说出口的',
    source: 'builtin'
  },
  {
    id: 'dt-spark-08',
    tier: 'spark',
    tag: '情绪暗号',
    prompt: '当你其实很需要安慰，但又不想显得太脆弱时，会发出什么小信号',
    sparkTip: '教对方读懂你的潜台词',
    followUpHint: '如果我以后捕捉到这个信号，你最希望我第一句先说什么',
    source: 'builtin'
  },
  {
    id: 'dt-spark-09',
    tier: 'spark',
    tag: '未来画面',
    prompt: '如果想象一次只有我们两个人的短途旅行，你脑海里最先浮现的画面是什么',
    sparkTip: '海边、山间民宿、雨夜开车还是异地逛夜市',
    followUpHint: '这趟旅行里，你最想和我一起尝试哪件平时一个人不会做的事',
    source: 'builtin'
  },
  {
    id: 'dt-spark-10',
    tier: 'spark',
    tag: '专属称呼',
    prompt: '如果只能给我起一个只有你知道的专属外号，你会叫我什么',
    sparkTip: '说说背后的小心思或联想',
    followUpHint: '那反过来，你最希望我私底下怎么称呼你',
    source: 'builtin'
  },
  {
    id: 'dt-spark-11',
    tier: 'spark',
    tag: '吸引力',
    prompt: '你觉得我身上最让你有安全感，或者最让你觉得迷人的特质是什么',
    sparkTip: '性格、处事方式或某个细节都可以',
    followUpHint: '这种特质是在哪一次相处或聊天后，让你彻底确认的',
    source: 'builtin'
  },
  {
    id: 'dt-spark-12',
    tier: 'spark',
    tag: '悄悄期待',
    prompt: '接下来的一个月里，有没有一件你其实很想和我一起完成的小事',
    sparkTip: '说不定今晚就能顺手约下来',
    followUpHint: '如果这件事真的成行，你会愿意负责准备其中的哪一部分',
    source: 'builtin'
  },

  // 三档：深夜交心（12 张）
  {
    id: 'dt-deep-01',
    tier: 'deep',
    tag: '内在底色',
    prompt: '你觉得自己性格里最柔软、也最容易被忽视的那一部分是什么',
    sparkTip: '不用急着回答，慢慢想',
    followUpHint: '平时是什么时候，你会最清晰地感受到自己这一面',
    source: 'builtin'
  },
  {
    id: 'dt-deep-02',
    tier: 'deep',
    tag: '被爱时刻',
    prompt: '在亲密关系里，什么样的举动会让你真切地觉得“我有被好好接住”',
    sparkTip: '聊聊你心目中真正有分量的陪伴',
    followUpHint: '过去有没有哪一次被理解的瞬间，让你到现在都还记得很清楚',
    source: 'builtin'
  },
  {
    id: 'dt-deep-03',
    tier: 'deep',
    tag: '不安与坦诚',
    prompt: '走进一段认真关系时，你内心最隐秘的一点担心通常是什么',
    sparkTip: '把顾虑摊在篝火边，反而会变轻',
    followUpHint: '对方做些什么，会让你慢慢放下这份担心',
    source: 'builtin'
  },
  {
    id: 'dt-deep-04',
    tier: 'deep',
    tag: '成长印记',
    prompt: '有没有哪一段经历彻底改变了你看待感情或看待自己的方式',
    sparkTip: '只分享你愿意讲的那部分就够了',
    followUpHint: '回头看那段时光，你最想对当时的自己说一句什么话',
    source: 'builtin'
  },
  {
    id: 'dt-deep-05',
    tier: 'deep',
    tag: '争执与和好',
    prompt: '如果我们以后真的发生分歧甚至冷战，你最不希望出现的画面是什么',
    sparkTip: '趁现在气氛正好，定一条彼此都安心的“和好约定”',
    followUpHint: '那吵完架之后，什么样的小台阶最能让你顺势走下来',
    source: 'builtin'
  },
  {
    id: 'dt-deep-06',
    tier: 'deep',
    tag: '理想生活',
    prompt: '抛开外界的期待，你心里最向往的“普通而幸福的一天”是什么样子',
    sparkTip: '从早上醒来到晚上睡前，描绘一两个片段',
    followUpHint: '在这一天的画面里，你希望身边的那个人正和你一起做什么',
    source: 'builtin'
  },
  {
    id: 'dt-deep-07',
    tier: 'deep',
    tag: '自我和解',
    prompt: '你现在还在努力接纳、或者想慢慢改掉自己的哪一个地方',
    sparkTip: '不必追求完美，听听对方的视角也许会有惊喜',
    followUpHint: '如果我说其实连你这一面我也很喜欢，你会怎么回应',
    source: 'builtin'
  },
  {
    id: 'dt-deep-08',
    tier: 'deep',
    tag: '底线与原则',
    prompt: '在一段长久的关系里，你觉得绝对不能触碰的一条底线是什么',
    sparkTip: '真诚的边界感往往是长久的前提',
    followUpHint: '除了底线之外，你最看重对方身上哪种能陪你走很久的品质',
    source: 'builtin'
  },
  {
    id: 'dt-deep-09',
    tier: 'deep',
    tag: '未说出口',
    prompt: '此时此刻，有没有一句你其实很想告诉我、但平时觉得太肉麻或没找到时机的话',
    sparkTip: '深夜篝火自带豁免权，可以放心说',
    followUpHint: '说完这句之后，现在心里是不是轻松了一点',
    source: 'builtin'
  },
  {
    id: 'dt-deep-10',
    tier: 'deep',
    tag: '彼此改变',
    prompt: '认识我之后，你的生活、心情或者看事情的角度，有没有发生什么微妙的变化',
    sparkTip: '哪怕只是每天多了一点期待也算',
    followUpHint: '你希望这种变化在接下来继续朝着哪个方向生长',
    source: 'builtin'
  },
  {
    id: 'dt-deep-11',
    tier: 'deep',
    tag: '孤独与归属',
    prompt: '你上一次感到很想被拥抱、或者觉得“有个人在真好”是什么时候',
    sparkTip: '允许自己在对方眼里展示柔软',
    followUpHint: '如果以后再遇到这样的时刻，你愿意第一时间来找我吗',
    source: 'builtin'
  },
  {
    id: 'dt-deep-12',
    tier: 'deep',
    tag: '篝火约定',
    prompt: '如果今晚的对话是一颗时间胶囊，一年后再打开，你最想留给那时的我们哪一句话',
    sparkTip: '可以把它加入今晚的心动收藏',
    followUpHint: '一年后的今天，你最期待我们正在一起经历什么',
    source: 'builtin'
  },
  // 四档：炽热越界（10 张）
  {
    id: 'dt-heat-1',
    tier: 'heat',
    tag: '心跳瞬间',
    prompt: '坦白讲，最近一次你看着（或听着）我却突然有点走神、想靠近我是什么时候',
    sparkTip: '看着对方的眼睛把细节说清楚，别用「忘了」糊弄过去',
    followUpHint: '那一刻如果你没有克制自己，接下来会发生什么',
    source: 'builtin'
  },
  {
    id: 'dt-heat-2',
    tier: 'heat',
    tag: '感官偏好',
    prompt: '声音、气味、眼神还是触碰——哪一种感官刺激最容易让你瞬间失去冷静',
    sparkTip: '顺便说说对方身上最戳中你的那个细节',
    followUpHint: '如果今晚只用这一种感官来撩你，你会坚持几秒',
    source: 'builtin'
  },
  {
    id: 'dt-heat-3',
    tier: 'heat',
    tag: '掌控节奏',
    prompt: '在亲密互动里，你更享受被对方强势带节奏，还是喜欢自己一步步试探主导',
    sparkTip: '没有标准答案，聊聊不同氛围下的反差偏好',
    followUpHint: '对方做过哪个小动作最让你觉得「很有掌控感」',
    source: 'builtin'
  },
  {
    id: 'dt-heat-4',
    tier: 'heat',
    tag: '敏感防线',
    prompt: '说出身体或心理上一个最容易让你心软、防线瞬间松动的开关',
    sparkTip: '给对方一份专属的使用说明书',
    followUpHint: '这个开关目前对方用对过几次',
    source: 'builtin'
  },
  {
    id: 'dt-heat-5',
    tier: 'heat',
    tag: '深夜幻想',
    prompt: '如果今晚不用考虑明天的任何安排，你脑海里最先浮现的一段双人亲密画面是什么',
    sparkTip: '先描述灯光、距离和气氛，再说细节',
    followUpHint: '这段画面里，最让你心动的是哪一个动作或一句话',
    source: 'builtin'
  },
  {
    id: 'dt-heat-6',
    tier: 'heat',
    tag: '言语挑逗',
    prompt: '亲密靠近的时候，你更爱听对方直白夸你、低声哄你，还是带点坏笑的挑逗反问',
    sparkTip: '可以现场示范一句最能戳中你的原话',
    followUpHint: '有没有哪一句称呼一听就会让你耳根发热',
    source: 'builtin'
  },
  {
    id: 'dt-heat-7',
    tier: 'heat',
    tag: '反差坦白',
    prompt: '你平时在外人面前和私下和我独处时，最大的反差藏在哪里',
    sparkTip: '也可以让对方先猜，再由你揭晓',
    followUpHint: '这种反差是你故意留给我的，还是不自觉露出来的',
    source: 'builtin'
  },
  {
    id: 'dt-heat-8',
    tier: 'heat',
    tag: '占有欲',
    prompt: '诚实评估一下，你的占有欲和吃醋阈值到底有多高，最受不了哪种瞬间',
    sparkTip: '聊聊你吃醋时是直接宣示主权还是表面冷战',
    followUpHint: '如果我故意逗你吃醋，你最希望我怎么哄回来',
    source: 'builtin'
  },
  {
    id: 'dt-heat-9',
    tier: 'heat',
    tag: '未说出口',
    prompt: '有没有一个你一直想和我一起尝试、但之前觉得太害羞没开口提过的亲密小念头',
    sparkTip: '今晚在安全边界里，把心愿先放上桌面',
    followUpHint: '如果给实现这个念头挑个时机，你希望是今晚还是下次独处',
    source: 'builtin'
  },
  {
    id: 'dt-heat-10',
    tier: 'heat',
    tag: '余温时刻',
    prompt: '在所有亲密体验里，前奏的拉扯、当下的投入和事后的相拥余温，你最贪恋哪一段',
    sparkTip: '听听彼此节奏是否同频',
    followUpHint: '你希望对方在余温时刻为你做哪一件小事',
    source: 'builtin'
  }
];

const LOCAL_FALLBACK_FOLLOWUPS: Record<DeepTalkTier, readonly string[]> = {
  icebreak: [
    '听完这个回答我更好奇了，如果让我也参与进来，你会怎么安排',
    '这件事听起来很有画面感，当时你心里最真实的OS是什么',
    '如果给这个瞬间打个开心指数，满分十分你会打几分'
  ],
  spark: [
    '刚才说这句话的时候，你有没有一点点不好意思',
    '如果时间倒回那一刻，你会不会比当时更大胆一点',
    '听完你的答案，我其实也想问一句：你猜我会怎么选'
  ],
  deep: [
    '谢谢你愿意说得这么坦诚，那现在回过头看，这件事带给你最大的收获是什么',
    '如果以后我也能陪你面对类似的心情，你最希望我怎么做',
    '这个问题聊到这里，有没有哪一瞬间让你突然想起了我们之间的某件小事'
  ],
  heat: [
    '说这个答案的时候你心跳有没有加快，敢不敢再补一个更具体的细节',
    '如果今晚现在就给你一次兑现的机会，你敢不敢主动迈出第一步',
    '听完我有点好奇，你觉得刚才那句话里，哪半句最容易让我失控'
  ]
};

export const deepTalkConfigSchema = z.object({
  startTier: z.enum(['icebreak', 'spark', 'deep', 'heat']).default('icebreak'),
  followupTone: z.enum(['warm', 'tease']).default('warm'),
  targetCards: z.coerce.number().int().min(6).max(30).default(12),
  skipTokens: z.coerce.number().int().min(0).max(6).default(3),
  reverseTokens: z.coerce.number().int().min(0).max(6).default(3),
  aiFollowupTokens: z.coerce.number().int().min(0).max(8).default(4),
  theme: z.string().trim().max(80).default('')
});

export const deepTalkDefaultConfig: DeepTalkConfig = {
  startTier: 'icebreak',
  followupTone: 'warm',
  targetCards: 12,
  skipTokens: 3,
  reverseTokens: 3,
  aiFollowupTokens: 4,
  theme: ''
};

export const deepTalkConfigFields: GameConfigField[] = [
  {
    key: 'startTier',
    label: '起始温度档位',
    description: '局内可随时自由升温或降温切换牌堆',
    type: 'select',
    options: [
      { label: '一档 · 微醺破冰（轻松热身）', value: 'icebreak' },
      { label: '二档 · 心动试探（暧昧拉近）', value: 'spark' },
      { label: '三档 · 深夜交心（走心深聊）', value: 'deep' },
      { label: '四档 · 炽热越界（亲密坦白）', value: 'heat' }
    ]
  },
  {
    key: 'followupTone',
    label: 'AI 深挖追问风格',
    description: '局内可随时在温柔走心与暧昧起哄之间切换',
    type: 'select',
    options: [
      { label: '温柔走心（细腻共情）', value: 'warm' },
      { label: '暧昧起哄（撩人试探）', value: 'tease' }
    ]
  },
  {
    key: 'targetCards',
    label: '计划畅聊张数',
    description: '达到目标张数后会提示收尾回顾，也可继续加抽',
    type: 'number',
    min: 6,
    max: 30,
    step: 2
  },
  {
    key: 'skipTokens',
    label: '跳过券次数',
    description: '遇到暂时不想答的问题，可消耗跳过券换下一张',
    type: 'number',
    min: 0,
    max: 6,
    step: 1
  },
  {
    key: 'reverseTokens',
    label: '反问卡次数',
    description: '把当前先答权丢给对方，由对方先开口',
    type: 'number',
    min: 0,
    max: 6,
    step: 1
  },
  {
    key: 'aiFollowupTokens',
    label: 'AI 深挖一问次数',
    description: '基于当前卡面话题由 AI 即时追问一句更走心的问题',
    type: 'number',
    min: 0,
    max: 8,
    step: 1
  },
  {
    key: 'theme',
    label: '定制聊天主题（可选）',
    description: '如「暧昧试探、校园回忆、异地恋日常」，配置 AI 时自动生成专属三档题卡',
    type: 'text',
    placeholder: '留空使用精选 36 问三层升温牌堆',
    maxLength: 80
  }
];

function isValidTier(value: unknown): value is DeepTalkTier {
  return value === 'icebreak' || value === 'spark' || value === 'deep' || value === 'heat';
}

function getTierLabel(tier: DeepTalkTier): string {
  return DEEP_TALK_TIERS.find((t) => t.id === tier)?.label ?? '微醺破冰';
}

function shuffleWithSeed<T>(items: readonly T[], seedNum: number): T[] {
  const arr = [...items];
  let s = seedNum >>> 0 || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j]!;
    arr[j] = tmp!;
  }
  return arr;
}

function buildSeats(players: GamePlayerSeed[]): [DeepTalkSeat, DeepTalkSeat] {
  const p0 = players[0];
  const p1 = players[1];
  if (p0 && p1) {
    return [
      { seatIndex: 0, id: p0.id, name: p0.name, avatar: p0.avatar },
      { seatIndex: 1, id: p1.id, name: p1.name, avatar: p1.avatar }
    ];
  }
  const hostName = p0?.name?.trim() || '席位 A';
  return [
    {
      seatIndex: 0,
      id: p0?.id ?? 'seat-a',
      name: hostName,
      avatar: p0?.avatar ?? 'ember'
    },
    {
      seatIndex: 1,
      id: 'local-seat-b',
      name: 'TA',
      avatar: 'moon'
    }
  ];
}

function buildInitialDecks(
  seed: DeepTalkSeed | undefined,
  now: number
): { deck: Record<DeepTalkTier, DeepTalkCard[]>; aiOrigin: 'ai' | 'builtin' } {
  const deck: Record<DeepTalkTier, DeepTalkCard[]> = {
    icebreak: [],
    spark: [],
    deep: [],
    heat: []
  };
  const seenPrompts = new Set<string>();
  let aiAdded = 0;

  if (seed && Array.isArray(seed.cards)) {
    let idx = 0;
    for (const raw of seed.cards) {
      if (!raw || typeof raw.prompt !== 'string') continue;
      const prompt = raw.prompt.trim();
      if (!prompt || seenPrompts.has(prompt)) continue;
      const tier: DeepTalkTier = isValidTier(raw.tier) ? raw.tier : 'icebreak';
      seenPrompts.add(prompt);
      idx += 1;
      const isAi = seed.origin === 'ai';
      if (isAi) aiAdded += 1;
      deck[tier].push({
        id: `dt-${isAi ? 'ai' : 'seed'}-${tier}-${idx}`,
        tier,
        tag: (raw.tag ?? '').trim() || getTierLabel(tier),
        prompt,
        sparkTip: (raw.sparkTip ?? '').trim() || '放慢语速，听听彼此真实的想法',
        followUpHint: (raw.followUpHint ?? '').trim() || LOCAL_FALLBACK_FOLLOWUPS[tier][idx % 3]!,
        source: isAi ? 'ai' : 'builtin'
      });
    }
  }

  for (const tier of ['icebreak', 'spark', 'deep', 'heat'] as const) {
    const builtins = shuffleWithSeed(
      BUILTIN_DEEP_TALK_CARDS.filter((c) => c.tier === tier),
      now + tier.length * 997
    );
    for (const card of builtins) {
      if (seenPrompts.has(card.prompt)) continue;
      seenPrompts.add(card.prompt);
      deck[tier].push({ ...card });
    }
  }

  return {
    deck,
    aiOrigin: aiAdded > 0 ? 'ai' : 'builtin'
  };
}

function archiveCurrentCard(
  state: DeepTalkServerState,
  now: number,
  skipped: boolean
): DeepTalkHistoryEntry[] {
  if (!state.currentCard) return state.history;
  const { card, favorited, reversed, speakerIndex, followups } = state.currentCard;
  const entry: DeepTalkHistoryEntry = {
    card,
    favorited,
    skipped,
    reversed,
    speakerName: state.seats[speakerIndex].name,
    followups,
    archivedAt: now
  };
  return [entry, ...state.history];
}

function drawNextFromDeck(
  deck: Record<DeepTalkTier, DeepTalkCard[]>,
  preferredTier: DeepTalkTier,
  heatUnlocked = true
): {
  card: DeepTalkCard;
  actualTier: DeepTalkTier;
  nextDeck: Record<DeepTalkTier, DeepTalkCard[]>;
} | null {
  const baseOrder: DeepTalkTier[] =
    preferredTier === 'icebreak'
      ? ['icebreak', 'spark', 'deep', 'heat']
      : preferredTier === 'spark'
        ? ['spark', 'deep', 'heat', 'icebreak']
        : preferredTier === 'deep'
          ? ['deep', 'heat', 'spark', 'icebreak']
          : ['heat', 'deep', 'spark', 'icebreak'];
  const order = heatUnlocked ? baseOrder : baseOrder.filter((t) => t !== 'heat');

  for (const tier of order) {
    const pile = deck[tier];
    if (pile.length > 0) {
      const [head, ...rest] = pile;
      if (head) {
        return {
          card: head,
          actualTier: tier,
          nextDeck: {
            ...deck,
            [tier]: rest
          }
        };
      }
    }
  }
  return null;
}

function pickLocalFallbackFollowup(card: DeepTalkCard, existingCount: number): string {
  if (existingCount === 0 && card.followUpHint.trim()) {
    return card.followUpHint.trim();
  }
  const pool = LOCAL_FALLBACK_FOLLOWUPS[card.tier];
  return pool[existingCount % pool.length] ?? '聊聊这件事背后，你最在意的一个细节吧';
}

export const deepTalkModule: GameModule<
  DeepTalkConfig,
  DeepTalkServerState,
  DeepTalkClientState,
  DeepTalkAction
> = {
  meta: {
    id: 'deep-talk',
    name: '深夜篝火',
    category: 'warmup',
    tagline: '三层升温抽卡器，专治深夜连麦与约会冷场',
    description:
      '参考心理学亲密升温问题，划分微醺破冰、心动试探、深夜交心三档暖木牌堆，附带跳过券、反问卡、AI 深挖一问与心动收藏回顾，支持同屏共享翻卡与线上双端实时同步',
    minPlayers: 1,
    maxPlayers: 2,
    estimatedMinutes: '15-30 分钟',
    tags: ['双人互动', '走心聊天', '升温抽卡'],
    aiPowered: true,
    status: 'ready'
  },
  configSchema: deepTalkConfigSchema,
  defaultConfig: deepTalkDefaultConfig,
  configFields: deepTalkConfigFields,

  createInitialState({ players, config, now, seed }) {
    const parsed = deepTalkConfigSchema.parse(config);
    const resolvedPlayMode: DeepTalkPlayMode = players.length >= 2 ? 'online' : 'shared';
    const seats = buildSeats(players);
    const { deck, aiOrigin } = buildInitialDecks(seed as DeepTalkSeed | undefined, now);

    // 开局直接抽好第一张牌（未翻面，营造点击翻卡仪式感）
    const firstDraw = drawNextFromDeck(deck, parsed.startTier);
    const initialCard: DeepTalkActiveCard | null = firstDraw
      ? {
          card: firstDraw.card,
          flipped: false,
          favorited: false,
          reversed: false,
          speakerIndex: 0,
          drawnAt: now,
          followups: [],
          followupLoading: false,
          followupError: null
        }
      : null;

    return {
      kind: 'deep-talk',
      config: parsed,
      resolvedPlayMode,
      stage: 'table',
      seats,
      activeTier: firstDraw?.actualTier ?? parsed.startTier,
      activeSpeakerIndex: 0,
      heatUnlocked: parsed.startTier === 'heat',
      heatConsentIds: [],
      followupTone: parsed.followupTone,
      deck: firstDraw?.nextDeck ?? deck,
      usedCardIds: firstDraw ? [firstDraw.card.id] : [],
      currentCard: initialCard,
      history: [],
      tokens: {
        skip: parsed.skipTokens,
        reverse: parsed.reverseTokens,
        aiFollowup: parsed.aiFollowupTokens
      },
      drawnCount: 0,
      skippedCount: 0,
      customCardsCount: 0,
      aiOrigin,
      startedAt: now,
      finishedAt: null
    };
  },

  reduce(state, action, context) {
    const isParticipant = context.isAdmin || state.seats.some((s) => s.id === context.playerId);

    if (state.stage === 'finished') {
      if (action.type === 'toggle-favorite') {
        if (!isParticipant) {
          throw new Error('仅本局参与者可调整心动收藏');
        }
        const targetId = action.payload?.cardId?.trim();
        if (!targetId) return { state };
        const history = state.history.map((entry) =>
          entry.card.id === targetId ? { ...entry, favorited: !entry.favorited } : entry
        );
        return { state: { ...state, history } };
      }
      return { state };
    }

    const participantActions = new Set([
      'select-tier',
      'flip-card',
      'draw-card',
      'toggle-favorite',
      'use-skip',
      'use-reverse',
      'request-ai-followup',
      'add-custom-card',
      'confirm-heat-unlock',
      'set-followup-tone',
      'rename-seat',
      'finish-session'
    ]);
    if (participantActions.has(action.type) && !isParticipant) {
      throw new Error('仅本局参与者可执行此操作');
    }

    switch (action.type) {
      case 'select-tier': {
        const tier = action.payload?.tier;
        if (!isValidTier(tier) || tier === state.activeTier) {
          return { state };
        }
        if (tier === 'heat' && !state.heatUnlocked) {
          return {
            state,
            toast: {
              level: 'info',
              message: '四档「炽热越界」需先长按达成双人共识后开启'
            }
          };
        }
        return {
          state: {
            ...state,
            activeTier: tier
          },
          toast: {
            level: 'info',
            message: `已切换至「${getTierLabel(tier)}」牌堆，下一张将从此档位抽取`
          }
        };
      }

      case 'flip-card': {
        if (!state.currentCard || state.currentCard.flipped) {
          return { state };
        }
        return {
          state: {
            ...state,
            drawnCount: state.drawnCount + 1,
            currentCard: {
              ...state.currentCard,
              flipped: true
            }
          }
        };
      }

      case 'draw-card': {
        const requestedTier = isValidTier(action.payload?.tier)
          ? action.payload.tier
          : state.activeTier;
        const autoFlip = Boolean(action.payload?.autoFlip);

        const nextHistory =
          state.currentCard && state.currentCard.flipped
            ? archiveCurrentCard(state, context.now, false)
            : state.history;

        const drawn = drawNextFromDeck(state.deck, requestedTier, state.heatUnlocked);
        if (!drawn) {
          return {
            state: {
              ...state,
              stage: 'finished',
              currentCard: null,
              history: nextHistory,
              finishedAt: context.now
            },
            ended: true,
            toast: {
              level: 'success',
              message: '所有牌堆都已抽完，进入今晚心动回顾'
            }
          };
        }

        const nextSpeakerIndex: 0 | 1 = state.currentCard
          ? state.activeSpeakerIndex === 0
            ? 1
            : 0
          : state.activeSpeakerIndex;

        const nextCard: DeepTalkActiveCard = {
          card: drawn.card,
          flipped: autoFlip,
          favorited: false,
          reversed: false,
          speakerIndex: nextSpeakerIndex,
          drawnAt: context.now,
          followups: [],
          followupLoading: false,
          followupError: null
        };

        const switchedNotice =
          drawn.actualTier !== requestedTier
            ? `「${getTierLabel(requestedTier)}」已抽完，已自动切至「${getTierLabel(drawn.actualTier)}」`
            : undefined;

        return {
          state: {
            ...state,
            activeTier: drawn.actualTier,
            activeSpeakerIndex: nextSpeakerIndex,
            deck: drawn.nextDeck,
            usedCardIds: [...state.usedCardIds, drawn.card.id],
            currentCard: nextCard,
            history: nextHistory,
            drawnCount: autoFlip ? state.drawnCount + 1 : state.drawnCount
          },
          toast: switchedNotice ? { level: 'info', message: switchedNotice } : undefined
        };
      }

      case 'toggle-favorite': {
        const targetId = action.payload?.cardId?.trim();
        if (!targetId || state.currentCard?.card.id === targetId) {
          if (!state.currentCard || !state.currentCard.flipped) {
            return { state };
          }
          const nextFav = !state.currentCard.favorited;
          return {
            state: {
              ...state,
              currentCard: {
                ...state.currentCard,
                favorited: nextFav
              }
            },
            toast: {
              level: 'success',
              message: nextFav ? '已收入今晚心动收藏' : '已取消心动收藏'
            }
          };
        }

        const existsInHistory = state.history.some((item) => item.card.id === targetId);
        if (!existsInHistory) return { state };
        return {
          state: {
            ...state,
            history: state.history.map((item) =>
              item.card.id === targetId ? { ...item, favorited: !item.favorited } : item
            )
          }
        };
      }

      case 'use-skip': {
        if (!state.currentCard || !state.currentCard.flipped) {
          return {
            state,
            toast: { level: 'warn', message: '请先翻开当前卡片再决定是否跳过' }
          };
        }
        if (state.tokens.skip <= 0) {
          return {
            state,
            toast: { level: 'warn', message: '本局跳过券已用完' }
          };
        }

        const nextHistory = archiveCurrentCard(state, context.now, true);
        const drawn = drawNextFromDeck(state.deck, state.activeTier);
        if (!drawn) {
          return {
            state: {
              ...state,
              stage: 'finished',
              currentCard: null,
              history: nextHistory,
              tokens: { ...state.tokens, skip: state.tokens.skip - 1 },
              drawnCount: Math.max(0, state.drawnCount - 1),
              skippedCount: state.skippedCount + 1,
              finishedAt: context.now
            },
            ended: true,
            toast: { level: 'info', message: '已跳过最后一题，进入今晚心动回顾' }
          };
        }

        return {
          state: {
            ...state,
            activeTier: drawn.actualTier,
            deck: drawn.nextDeck,
            usedCardIds: [...state.usedCardIds, drawn.card.id],
            currentCard: {
              card: drawn.card,
              flipped: true,
              favorited: false,
              reversed: false,
              speakerIndex: state.activeSpeakerIndex,
              drawnAt: context.now,
              followups: [],
              followupLoading: false,
              followupError: null
            },
            history: nextHistory,
            tokens: { ...state.tokens, skip: state.tokens.skip - 1 },
            skippedCount: state.skippedCount + 1
          },
          toast: { level: 'info', message: '已使用跳过券，为你换上一张新卡' }
        };
      }

      case 'use-reverse': {
        if (!state.currentCard || !state.currentCard.flipped) {
          return {
            state,
            toast: { level: 'warn', message: '先翻开卡片再决定要不要反问对方' }
          };
        }
        if (state.tokens.reverse <= 0) {
          return {
            state,
            toast: { level: 'warn', message: '本局反问卡已用完' }
          };
        }
        const flippedSpeaker: 0 | 1 = state.currentCard.speakerIndex === 0 ? 1 : 0;
        const targetSeat = state.seats[flippedSpeaker];
        return {
          state: {
            ...state,
            activeSpeakerIndex: flippedSpeaker,
            currentCard: {
              ...state.currentCard,
              speakerIndex: flippedSpeaker,
              reversed: !state.currentCard.reversed
            },
            tokens: {
              ...state.tokens,
              reverse: state.tokens.reverse - 1
            }
          },
          toast: {
            level: 'success',
            message: `反问卡生效，先答权交给 ${targetSeat.name}`
          }
        };
      }

      case 'request-ai-followup': {
        if (!state.currentCard || !state.currentCard.flipped) {
          return {
            state,
            toast: { level: 'warn', message: '请先翻开当前卡片再发起深挖追问' }
          };
        }
        if (state.currentCard.followupLoading) {
          return { state };
        }
        if (state.tokens.aiFollowup <= 0) {
          return {
            state,
            toast: { level: 'warn', message: '本局 AI 深挖一问次数已用完' }
          };
        }
        if (state.currentCard.followups.length >= 3) {
          return {
            state,
            toast: { level: 'info', message: '这张卡已经追问 3 次啦，换张新卡继续升温吧' }
          };
        }

        return {
          state: {
            ...state,
            tokens: {
              ...state.tokens,
              aiFollowup: state.tokens.aiFollowup - 1
            },
            currentCard: {
              ...state.currentCard,
              followupLoading: true,
              followupError: null
            }
          }
        };
      }

      case 'apply-ai-followup': {
        const targetCardId = action.payload?.cardId?.trim();
        if (!state.currentCard) return { state };
        if (targetCardId && state.currentCard.card.id !== targetCardId) {
          return { state };
        }

        const rawQuestion = action.payload?.question?.trim() ?? '';
        const question =
          rawQuestion ||
          pickLocalFallbackFollowup(state.currentCard.card, state.currentCard.followups.length);
        const origin: 'ai' | 'local' =
          action.payload?.origin === 'ai' && rawQuestion ? 'ai' : 'local';

        const nextFollowup: DeepTalkFollowup = {
          id: `fu-${context.now}-${state.currentCard.followups.length + 1}`,
          question,
          origin,
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            currentCard: {
              ...state.currentCard,
              followupLoading: false,
              followupError: action.payload?.error ?? null,
              followups: [...state.currentCard.followups, nextFollowup]
            }
          },
          toast: {
            level: 'success',
            message: origin === 'ai' ? 'AI 已补上一句深挖追问' : '已补上一句篝火精选追问'
          }
        };
      }

      case 'add-custom-card': {
        if (state.customCardsCount >= 20) {
          return {
            state,
            toast: { level: 'warn', message: '本局手写问题卡已达上限（最多 20 张）' }
          };
        }
        const prompt = action.payload?.prompt?.trim() ?? '';
        if (!prompt || prompt.length < 3 || prompt.length > 100) {
          return {
            state,
            toast: { level: 'warn', message: '问题内容需为 3~100 字' }
          };
        }
        const tier: DeepTalkTier = isValidTier(action.payload?.tier)
          ? action.payload.tier
          : state.activeTier;
        const sparkTip = action.payload?.sparkTip?.trim() || '来自你们亲手写下的深夜问题';
        const customCard: DeepTalkCard = {
          id: `dt-custom-${context.now}-${state.customCardsCount + 1}`,
          tier,
          tag: '手写卡',
          prompt,
          sparkTip,
          followUpHint: pickLocalFallbackFollowup(
            {
              id: 'tmp',
              tier,
              tag: '手写卡',
              prompt,
              sparkTip,
              followUpHint: '',
              source: 'custom'
            },
            0
          ),
          source: 'custom'
        };

        return {
          state: {
            ...state,
            deck: {
              ...state.deck,
              [tier]: [customCard, ...state.deck[tier]]
            },
            customCardsCount: state.customCardsCount + 1
          },
          toast: {
            level: 'success',
            message: `已放入「${getTierLabel(tier)}」牌堆顶，下一张即可抽到`
          }
        };
      }

      case 'confirm-heat-unlock': {
        if (state.heatUnlocked) return { state };
        const nextIds = Array.from(new Set([...state.heatConsentIds, context.playerId]));
        const required = state.resolvedPlayMode === 'online' ? 2 : 1;
        const unlocked = nextIds.length >= required;
        return {
          state: {
            ...state,
            heatConsentIds: nextIds,
            heatUnlocked: unlocked,
            activeTier: unlocked ? 'heat' : state.activeTier
          },
          toast: unlocked
            ? { level: 'success', message: '四档「炽热越界」已解锁，已自动切至该牌堆' }
            : { level: 'info', message: '你已确认解锁，等待对方长按同意' }
        };
      }

      case 'set-followup-tone': {
        const tone = action.payload?.tone;
        if (tone !== 'warm' && tone !== 'tease') return { state };
        if (tone === state.followupTone) return { state };
        return {
          state: {
            ...state,
            followupTone: tone
          },
          toast: {
            level: 'info',
            message:
              tone === 'tease'
                ? 'AI 深挖追问已切换为「暧昧起哄」风格'
                : 'AI 深挖追问已切换为「温柔走心」风格'
          }
        };
      }

      case 'rename-seat': {
        if (state.resolvedPlayMode !== 'shared') {
          throw new Error('仅同屏共享模式支持修改双方称呼');
        }
        const idx = action.payload?.seatIndex;
        const rawName = action.payload?.name?.trim() ?? '';
        if ((idx !== 0 && idx !== 1) || !rawName || rawName.length > 16) {
          return { state };
        }
        const nextSeats: [DeepTalkSeat, DeepTalkSeat] = [
          idx === 0 ? { ...state.seats[0], name: rawName } : state.seats[0],
          idx === 1 ? { ...state.seats[1], name: rawName } : state.seats[1]
        ];
        return {
          state: {
            ...state,
            seats: nextSeats
          }
        };
      }

      case 'finish-session': {
        const finalHistory =
          state.currentCard && state.currentCard.flipped
            ? archiveCurrentCard(state, context.now, false)
            : state.history;
        return {
          state: {
            ...state,
            stage: 'finished',
            currentCard: null,
            history: finalHistory,
            finishedAt: context.now
          },
          ended: true,
          toast: {
            level: 'success',
            message: '今晚篝火已收尾，查看你们的心动收藏吧'
          }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const seatIdx = state.seats.findIndex((s) => s.id === playerId);
    const mySeatIndex: 0 | 1 | null =
      state.resolvedPlayMode === 'online' ? (seatIdx === 0 ? 0 : seatIdx === 1 ? 1 : null) : 0;

    const favoriteCount =
      state.history.filter((h) => h.favorited).length + (state.currentCard?.favorited ? 1 : 0);

    // 未翻面时裁剪卡面正文与追问提示，防止客户端提前窥探未翻开的卡片内容
    const projectedCurrentCard: DeepTalkActiveCard | null = state.currentCard
      ? state.currentCard.flipped
        ? state.currentCard
        : {
            ...state.currentCard,
            card: {
              ...state.currentCard.card,
              prompt: '',
              sparkTip: '',
              followUpHint: ''
            }
          }
      : null;

    return {
      kind: 'deep-talk',
      config: state.config,
      resolvedPlayMode: state.resolvedPlayMode,
      stage: state.stage,
      seats: state.seats,
      mySeatIndex,
      activeTier: state.activeTier,
      activeSpeakerIndex: state.activeSpeakerIndex,
      heatUnlocked: state.heatUnlocked,
      heatConsentIds: state.heatConsentIds,
      followupTone: state.followupTone,
      deckCounts: {
        icebreak: state.deck.icebreak.length,
        spark: state.deck.spark.length,
        deep: state.deck.deep.length,
        heat: state.deck.heat.length
      },
      currentCard: projectedCurrentCard,
      history: state.history,
      tokens: state.tokens,
      drawnCount: state.drawnCount,
      skippedCount: state.skippedCount,
      favoriteCount,
      customCardsCount: state.customCardsCount,
      aiOrigin: state.aiOrigin,
      startedAt: state.startedAt,
      finishedAt: state.finishedAt
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    if (state.stage !== 'finished') return null;

    const chatted = state.history.filter((h) => !h.skipped);
    const favorites = state.history.filter((h) => h.favorited);
    const followupTotal = state.history.reduce((sum, h) => sum + h.followups.length, 0);

    const tierRank: Record<DeepTalkTier, number> = { icebreak: 1, spark: 2, deep: 3, heat: 4 };
    const highestTier: DeepTalkTier = chatted.reduce<DeepTalkTier>(
      (best, entry) => (tierRank[entry.card.tier] > tierRank[best] ? entry.card.tier : best),
      state.activeTier
    );

    const winnerSummary =
      favorites.length > 0
        ? `畅聊 ${chatted.length} 题 · 心动收藏 ${favorites.length} 张`
        : `畅聊 ${chatted.length} 题 · 深夜升温完成`;

    const topicSummary = state.config.theme
      ? `${state.config.theme} · ${getTierLabel(highestTier)}`
      : `三层升温 · 最高到达${getTierLabel(highestTier)}`;

    const recordPlayers = players.map((p) => {
      const seat = state.seats.find((s) => s.id === p.id);
      return {
        playerSeatId: p.id,
        roleLabel: seat?.name ?? p.name,
        score: favorites.length,
        isWinner: favorites.length > 0 || chatted.length > 0,
        detail: {
          chattedCount: chatted.length,
          favoriteCount: favorites.length
        }
      };
    });

    return {
      winnerSummary,
      topicSummary,
      players: recordPlayers,
      result: {
        drawnCount: chatted.length,
        skippedCount: state.skippedCount,
        favoriteCount: favorites.length,
        followupTotal,
        favorites: favorites.slice(0, 12).map((f) => ({
          tier: f.card.tier,
          tag: f.card.tag,
          prompt: f.card.prompt,
          followups: f.followups.map((fu) => fu.question)
        })),
        seats: state.seats.map((s) => s.name)
      }
    };
  }
};
