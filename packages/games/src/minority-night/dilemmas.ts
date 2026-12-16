export type MinorityNightTheme = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface MinorityDilemmaItem {
  id: string;
  theme: Exclude<MinorityNightTheme, 'mixed'>;
  prompt: string;
  optionA: string;
  optionB: string;
}

export const MINORITY_NIGHT_THEME_LABELS: Record<MinorityNightTheme, string> = {
  mixed: '全主题混搭',
  dinner: '饭局酒桌',
  friends: '熟人三观',
  couple: '婚恋夫妻',
  'late-night': '深夜直白'
};

export const MINORITY_DILEMMAS: readonly MinorityDilemmaItem[] = [
  // 饭局酒桌
  {
    id: 'mn-d1',
    theme: 'dinner',
    prompt: '朋友聚会散场后，你心里更真实的想法是？',
    optionA: '再续一摊，喝到尽兴',
    optionB: '赶紧回家，洗漱躺平'
  },
  {
    id: 'mn-d2',
    theme: 'dinner',
    prompt: '饭局上大家起哄玩惩罚，你更愿意接受？',
    optionA: '干一大杯酒，速战速决',
    optionB: '当众答一道犀利真心话'
  },
  {
    id: 'mn-d3',
    theme: 'dinner',
    prompt: '聚餐结账时，你更倾向哪种方式？',
    optionA: '明明白白 AA 制，谁也不欠谁',
    optionB: '轮流请客，今天我买下次你来'
  },
  {
    id: 'mn-d4',
    theme: 'dinner',
    prompt: '如果今晚必须喝到微醺，你更喜欢？',
    optionA: '冰啤酒/精酿，越喝越上头',
    optionB: '烈酒/鸡尾酒，一口到位'
  },
  {
    id: 'mn-d5',
    theme: 'dinner',
    prompt: '在饭局上遇到不太熟的新朋友，你会？',
    optionA: '主动破冰聊成一片',
    optionB: '只和熟人贴贴，保持礼貌微笑'
  },
  {
    id: 'mn-d6',
    theme: 'dinner',
    prompt: '喝完酒半夜饿了，你会选？',
    optionA: '路边重口味烧烤/小龙虾',
    optionB: '一碗热乎清淡的汤面或粥'
  },

  // 熟人三观
  {
    id: 'mn-f1',
    theme: 'friends',
    prompt: '如果你突然中了 500 万税后大奖，你会告诉在座这群朋友吗？',
    optionA: '大方坦白，顺便请大家吃顿大的',
    optionB: '绝口不提，悄悄改善生活'
  },
  {
    id: 'mn-f2',
    theme: 'friends',
    prompt: '工作和生活彻底二选一，你更能接受？',
    optionA: '钱多事多常加班，但存款涨得快',
    optionB: '钱够花就行，准点下班自由支配'
  },
  {
    id: 'mn-f3',
    theme: 'friends',
    prompt: '手机里最不能让熟人看到的，你觉得是？',
    optionA: '微信聊天记录和搜索历史',
    optionB: '手机相册和备忘录'
  },
  {
    id: 'mn-f4',
    theme: 'friends',
    prompt: '好朋友新谈的对象明显不靠谱，你会？',
    optionA: '直接劝醒，哪怕对方一时不高兴',
    optionB: '点到为止，让TA自己撞南墙'
  },
  {
    id: 'mn-f5',
    theme: 'friends',
    prompt: '发朋友圈时，你更接近哪种人？',
    optionA: '分组屏蔽一大堆，只给特定人看',
    optionB: '懒得分组，要么公开要么不发'
  },
  {
    id: 'mn-f6',
    theme: 'friends',
    prompt: '如果能拥有一种超能力，你更想要？',
    optionA: '随时读懂身边人此刻的真实想法',
    optionB: '每天有一次撤回过去 5 分钟的机会'
  },

  // 婚恋夫妻
  {
    id: 'mn-c1',
    theme: 'couple',
    prompt: '婚后或同居后，你支持夫妻/伴侣各自留一笔私房钱吗？',
    optionA: '完全支持，留点支配自由更舒服',
    optionB: '不太支持，财务透明才更有安全感'
  },
  {
    id: 'mn-c2',
    theme: 'couple',
    prompt: '伴侣和前任偶尔还有正常礼貌联系，你能接受吗？',
    optionA: '坦荡不越界就可以接受',
    optionB: '完全不能，前任就该彻底静音'
  },
  {
    id: 'mn-c3',
    theme: 'couple',
    prompt: '另一半提出随时互看手机密码，你内心真实想法是？',
    optionA: '没问题，坦坦荡荡随便看',
    optionB: '心里会膈应，需要个人边界'
  },
  {
    id: 'mn-c4',
    theme: 'couple',
    prompt: '吵架之后，你更需要对方怎么做？',
    optionA: '当场哄好说清，绝不过夜',
    optionB: '先各自冷静半天，消气再谈'
  },
  {
    id: 'mn-c5',
    theme: 'couple',
    prompt: '长期关系里，你觉得哪件事更致命？',
    optionA: '日常敷衍、毫无情绪价值',
    optionB: '生活习惯与消费观严重错位'
  },
  {
    id: 'mn-c6',
    theme: 'couple',
    prompt: '如果伴侣在聚会上拿你的糗事开玩笑，你会？',
    optionA: '顺势互损，大家图一乐',
    optionB: '表面笑嘻嘻，回家秋后算账'
  },

  // 深夜直白
  {
    id: 'mn-l1',
    theme: 'late-night',
    prompt: '成年人亲密关系里，你更看重？',
    optionA: '先有灵魂吸引与情绪拉扯',
    optionB: '先有荷尔蒙与身体合拍'
  },
  {
    id: 'mn-l2',
    theme: 'late-night',
    prompt: '在亲密互动中，你更享受哪种角色？',
    optionA: '主动掌控节奏的一方',
    optionB: '被对方拿捏引导的一方'
  },
  {
    id: 'mn-l3',
    theme: 'late-night',
    prompt: '暧昧期遇到极度心动的人，你更倾向？',
    optionA: '打直球迅速升温，别拖泥带水',
    optionB: '享受拉扯试探，越慢越上头'
  },
  {
    id: 'mn-l4',
    theme: 'late-night',
    prompt: '深夜独处氛围刚好，你更偏爱？',
    optionA: '关灯留一点微弱氛围光',
    optionB: '全黑更有安全感和沉浸感'
  },
  {
    id: 'mn-l5',
    theme: 'late-night',
    prompt: '如果伴侣提出尝试从未试过的新鲜玩法，你会？',
    optionA: '乐意配合，新鲜感很重要',
    optionB: '比较保守，先观望再说'
  },
  {
    id: 'mn-l6',
    theme: 'late-night',
    prompt: '你更相信「日久生情」还是「一眼上头」？',
    optionA: '一眼上头，没感觉很难硬培养',
    optionB: '日久生情，相处舒服才会越陷越深'
  }
];

export function pickMinorityDilemma(
  theme: MinorityNightTheme,
  usedIds: readonly string[],
  excludeId?: string
): { dilemma: MinorityDilemmaItem; resetUsed: boolean } {
  const pool =
    theme === 'mixed'
      ? MINORITY_DILEMMAS
      : MINORITY_DILEMMAS.filter((item) => item.theme === theme);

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
  return { dilemma: chosen, resetUsed };
}
