export type DuoSyncTheme = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface DuoSyncQuestionItem {
  id: string;
  theme: Exclude<DuoSyncTheme, 'mixed'>;
  text: string;
  options: readonly string[];
}

export const DUO_SYNC_THEME_LABELS: Record<DuoSyncTheme, string> = {
  mixed: '全主题混搭',
  dinner: '饭局酒桌',
  friends: '熟人默契',
  couple: '婚恋日常',
  'late-night': '深夜直球'
};

export const DUO_SYNC_QUESTIONS: readonly DuoSyncQuestionItem[] = [
  // 饭局酒桌
  {
    id: 'ds-d1',
    theme: 'dinner',
    text: '聚会喝到半夜有人提议续摊，你们俩的第一反应更可能是？',
    options: [
      '立刻响应：走，不醉不归',
      '嘴上说走，其实打算半路溜回家',
      '直接摊牌：今天到这儿了，回家躺平'
    ]
  },
  {
    id: 'ds-d2',
    theme: 'dinner',
    text: '如果今晚这顿饭突然免单，省下来的钱你们会怎么花？',
    options: ['立刻加点最贵的酒和菜', '直接转场去下一摊继续嗨', '默默揣兜里，明天各自加餐']
  },
  {
    id: 'ds-d3',
    theme: 'dinner',
    text: '酒桌上被起哄喝一大杯，你们最常用的脱身方式是？',
    options: ['爽快干了再反手敬回去', '疯狂转移话题拉别人下水', '卖惨装晕说自己真的不行了']
  },
  {
    id: 'ds-d4',
    theme: 'dinner',
    text: '一桌人点菜意见不合，你们俩通常是哪种角色？',
    options: [
      '霸道拍板：听我的就点这几个',
      '佛系随大流：你们点啥我吃啥',
      '专挑硬菜和下酒菜疯狂加单'
    ]
  },
  {
    id: 'ds-d5',
    theme: 'dinner',
    text: '散场各自回家路上，你们俩最可能干的一件事是？',
    options: ['在群里复盘今晚谁出糗最多', '路边买份烤串或点份夜宵', '到家倒头就睡，手机静音到中午']
  },
  {
    id: 'ds-d6',
    theme: 'dinner',
    text: '如果今晚必须在「真心话」和「大冒险」里选一个保命，你们会选？',
    options: ['选真心话，嘴严也能圆回来', '选大冒险，宁愿社死也不交底']
  },

  // 熟人默契
  {
    id: 'ds-f1',
    theme: 'friends',
    text: '突然天降 10 万块意外之财，但必须在 24 小时内花完，你们会？',
    options: ['拉上这群朋友包场狂欢', '买一直舍不得下手的大件', '直接订头等舱飞去海边躺几天']
  },
  {
    id: 'ds-f2',
    theme: 'friends',
    text: '如果手机不小心忘在熟人聚会桌子上没锁屏，你们最怕被翻到什么？',
    options: ['微信置顶和最近聊天记录', '手机相册和隐藏文件夹', '消费账单和购物车记录']
  },
  {
    id: 'ds-f3',
    theme: 'friends',
    text: '周末好不容易放假，你们最理想的安排是？',
    options: ['睡到自然醒，一整天不出门', '约上老友吃喝玩乐排满档期', '临时买张票去周边城市瞎逛']
  },
  {
    id: 'ds-f4',
    theme: 'friends',
    text: '遇到特别离谱的八卦但当事人发誓让你保密，你们会？',
    options: ['守口如瓶，谁问都不说', '只告诉最铁的那一两个人', '憋不过三天，微醺时顺嘴漏了']
  },
  {
    id: 'ds-f5',
    theme: 'friends',
    text: '如果能一键消除人生中一段社死记忆，你们会选？',
    options: ['喝醉酒后发错消息/说胡话', '恋爱或表白时的尴尬翻车', '工作或公开场合的大型出糗']
  },
  {
    id: 'ds-f6',
    theme: 'friends',
    text: '朋友突然找你借一笔不小的钱，没说明用途，你们第一反应是？',
    options: ['关系够铁二话不说先转', '先问清楚用途再决定借多少', '委婉哭穷说自己手头也紧']
  },

  // 婚恋日常
  {
    id: 'ds-c1',
    theme: 'couple',
    text: '发现另一半藏了 2 万块私房钱，你们的第一反应是？',
    options: [
      '当场摊牌，要求上交或平分',
      '先装作不知道，暗中观察怎么花',
      '无所谓，只要不影响家用就行'
    ]
  },
  {
    id: 'ds-c2',
    theme: 'couple',
    text: '和伴侣吵架冷战，你们通常是哪一方？',
    options: [
      '嘴硬心软，过一会先找台阶下',
      '绝对不先低头，看谁更能熬',
      '当场把话说开，绝不隔夜冷战'
    ]
  },
  {
    id: 'ds-c3',
    theme: 'couple',
    text: '深夜突然收到前任发来的「最近还好吗」，你们会怎么处理？',
    options: ['直接忽略或拉黑，不给机会', '礼貌回一句客套话然后结束', '好奇点开看对方到底想干嘛']
  },
  {
    id: 'ds-c4',
    theme: 'couple',
    text: '另一半如果完全忘记了重要纪念日，你们会？',
    options: [
      '直接明说，顺便敲一顿大餐补偿',
      '阴阳怪气疯狂暗示直到对方想起来',
      '自己也不太在意，补过就行'
    ]
  },
  {
    id: 'ds-c5',
    theme: 'couple',
    text: '伴侣提出想互看手机解锁密码，你们的态度是？',
    options: [
      '大方给看，本来也没啥秘密',
      '可以给看，但对方也得同步交出来',
      '坚决保留各自一点隐私空间'
    ]
  },
  {
    id: 'ds-c6',
    theme: 'couple',
    text: '在亲密关系里，你们觉得哪件事更不能忍？',
    options: ['和异性边界感模糊、爱搞暧昧', '消费和财务完全不透明', '吵架就冷暴力、拒绝沟通']
  },

  // 深夜直球
  {
    id: 'ds-l1',
    theme: 'late-night',
    text: '微醺之后遇到特别合眼缘的人，你们更偏爱哪种互动？',
    options: ['眼神拉扯、暗戳戳试探', '直接打直球，不浪费时间', '嘴上开玩笑，心里偷偷上头']
  },
  {
    id: 'ds-l2',
    theme: 'late-night',
    text: '在亲密氛围里，你们更吃哪一套？',
    options: ['直白炽热的语言挑逗', '不动声色的肢体靠近与细节', '微醺后的半推半就和反差感']
  },
  {
    id: 'ds-l3',
    theme: 'late-night',
    text: '如果和伴侣或心动对象独处一晚，你们更期待？',
    options: [
      '小酌聊天、把平时不敢说的话摊开聊',
      '关灯看片、顺其自然升温',
      '直接切入主题，省去客套'
    ]
  },
  {
    id: 'ds-l4',
    theme: 'late-night',
    text: '聊到成年人两性话题时，你们在熟人桌上的真实状态是？',
    options: [
      '带头开车，尺度越聊越放得开',
      '表面装淡定，其实听得最认真',
      '专挑别人弱点起哄，自己深藏不露'
    ]
  },
  {
    id: 'ds-l5',
    theme: 'late-night',
    text: '如果给自己在亲密关系里的「主动程度」贴个标签，你们会选？',
    options: ['掌控节奏的主动派', '遇强则强、看氛围切换', '表面被动、其实很会引导']
  },
  {
    id: 'ds-l6',
    theme: 'late-night',
    text: '深夜两点睡不着，脑子里突然冒出一个大胆念头，你们会？',
    options: [
      '立刻付诸行动，爽了再说',
      '纠结半小时，最后发条试探消息',
      '在脑子里演完一整部剧然后睡觉'
    ]
  }
];

export function pickDuoSyncQuestion(
  theme: DuoSyncTheme,
  usedIds: readonly string[],
  excludeId?: string
): { question: DuoSyncQuestionItem; resetUsed: boolean } {
  const pool =
    theme === 'mixed'
      ? DUO_SYNC_QUESTIONS
      : DUO_SYNC_QUESTIONS.filter((item) => item.theme === theme);

  const usedSet = new Set(usedIds);
  let candidates = pool.filter((item) => !usedSet.has(item.id) && item.id !== excludeId);
  let resetUsed = false;

  if (candidates.length === 0) {
    resetUsed = true;
    candidates = pool.filter((item) => item.id !== excludeId);
    if (candidates.length === 0) {
      candidates = [...pool];
    }
  }

  const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0]!;
  return { question: chosen, resetUsed };
}
