export type SecretMissionCategory = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface SecretMissionItem {
  id: string;
  category: Exclude<SecretMissionCategory, 'mixed'>;
  title: string;
  condition: string;
  minPlayers: number;
}

export const SECRET_MISSION_CATEGORY_LABELS: Record<SecretMissionCategory, string> = {
  mixed: '全场景混搭',
  dinner: '饭局酒桌',
  friends: '熟人互动',
  couple: '婚恋八卦',
  'late-night': '深夜大胆'
};

export const SECRET_MISSIONS: readonly SecretMissionItem[] = [
  // 饭局酒桌
  {
    id: 'sm-d1',
    category: 'dinner',
    title: '隐形带酒王',
    condition: '在不直接点名劝酒的情况下，让至少两位不同的人主动提议干杯或加酒',
    minPlayers: 4
  },
  {
    id: 'sm-d2',
    category: 'dinner',
    title: '全桌举杯潮',
    condition: '自然带动至少三位不同的朋友同时举杯碰杯一次',
    minPlayers: 4
  },
  {
    id: 'sm-d3',
    category: 'dinner',
    title: '美食安利官',
    condition: '让至少两位不同的朋友夸赞桌上的同一道菜或同一款饮品',
    minPlayers: 4
  },
  {
    id: 'sm-d4',
    category: 'dinner',
    title: '续摊起哄王',
    condition: '让至少两位不同的朋友主动聊起「下一摊去哪」或「待会吃啥夜宵」',
    minPlayers: 4
  },
  {
    id: 'sm-d5',
    category: 'dinner',
    title: '买单拉扯戏',
    condition: '成功引发至少两位朋友主动讨论今天谁买单或下次谁请客',
    minPlayers: 4
  },
  {
    id: 'sm-d6',
    category: 'dinner',
    title: '集体看表人',
    condition: '在不主动报时的情况下，让至少两位不同的朋友掏出手机或手表看时间并说出几点',
    minPlayers: 4
  },
  {
    id: 'sm-d7',
    category: 'dinner',
    title: '全场大合影',
    condition: '让至少四位不同的朋友响应并一起摆好姿势准备拍合照',
    minPlayers: 5
  },

  // 熟人互动
  {
    id: 'sm-f1',
    category: 'friends',
    title: '黑历史召唤师',
    condition: '让至少两位不同的朋友主动翻出某位在座老友（或自己）的一段往年趣事',
    minPlayers: 4
  },
  {
    id: 'sm-f2',
    category: 'friends',
    title: '借手机大师',
    condition: '自然地让某位朋友主动把手机递到你手里看照片、歌单或菜单',
    minPlayers: 4
  },
  {
    id: 'sm-f3',
    category: 'friends',
    title: '名字复读机',
    condition: '让至少三位不同的朋友在自然聊天中清晰叫出你的名字或外号',
    minPlayers: 4
  },
  {
    id: 'sm-f4',
    category: 'friends',
    title: '反向夸夸局',
    condition: '不露痕迹地让至少两位不同的朋友当面夸你一句（不能直接索要夸奖）',
    minPlayers: 4
  },
  {
    id: 'sm-f5',
    category: 'friends',
    title: '全桌同步笑点',
    condition: '抛一个梗或段子，让桌上超过一半的人同时笑出声并接话',
    minPlayers: 4
  },
  {
    id: 'sm-f6',
    category: 'friends',
    title: '旅行种草机',
    condition: '让至少三位不同的朋友聊起同一个想去的城市或曾经去过的旅行地',
    minPlayers: 5
  },

  // 婚恋八卦
  {
    id: 'sm-c1',
    category: 'couple',
    title: '另一半触发器',
    condition: '让至少三位不同的朋友在聊天中主动提到自己的另一半或理想型',
    minPlayers: 4
  },
  {
    id: 'sm-c2',
    category: 'couple',
    title: '私房钱情报员',
    condition: '自然把话题引到「私房钱」或「管钱」，并让至少两位朋友发表真实看法',
    minPlayers: 4
  },
  {
    id: 'sm-c3',
    category: 'couple',
    title: '前任雷达站',
    condition: '在不点名逼问的情况下，让至少两位朋友主动聊起关于前任或初恋的话题',
    minPlayers: 4
  },
  {
    id: 'sm-c4',
    category: 'couple',
    title: '催婚/撒糖见证官',
    condition: '让一对伴侣或两位朋友现场互相吐槽或当众秀一次恩爱',
    minPlayers: 4
  },
  {
    id: 'sm-c5',
    category: 'couple',
    title: '家庭地位辩论赛',
    condition: '成功挑起关于「家里谁说了算」的讨论，让至少三位朋友表态',
    minPlayers: 5
  },
  {
    id: 'sm-c6',
    category: 'couple',
    title: '求生欲考官',
    condition: '让至少两位不同的朋友主动分享一次自己「求生欲拉满」的经历',
    minPlayers: 4
  },

  // 深夜大胆
  {
    id: 'sm-l1',
    category: 'late-night',
    title: '深夜车速带头人',
    condition: '不着痕迹地抛出一个双关或暧昧梗，让至少两位朋友秒懂并接住',
    minPlayers: 4
  },
  {
    id: 'sm-l2',
    category: 'late-night',
    title: '微醺心动调查员',
    condition: '让至少两位不同的朋友说出自己「最吃哪一套」或最心动的瞬间',
    minPlayers: 4
  },
  {
    id: 'sm-l3',
    category: 'late-night',
    title: '秘密坦白局',
    condition: '让至少两位朋友主动说出一条「平时不太好意思提」的深夜小习惯',
    minPlayers: 4
  },
  {
    id: 'sm-l4',
    category: 'late-night',
    title: '眼神对视挑战',
    condition: '在自然聊天中与两位不同的朋友分别完成一次超过 3 秒的直视不笑场',
    minPlayers: 4
  },
  {
    id: 'sm-l5',
    category: 'late-night',
    title: '大胆假设引发者',
    condition: '让至少三位朋友认真讨论一个「如果今晚没有后果，你最想干嘛」的假设',
    minPlayers: 4
  },
  {
    id: 'sm-l6',
    category: 'late-night',
    title: '全场脸红时刻',
    condition: '用一个恰到好处的两性或暧昧提问，让至少一位朋友当场语塞或笑场转移话题',
    minPlayers: 4
  }
];

export function pickSecretMission(params: {
  category: SecretMissionCategory;
  playerCount: number;
  excludeIds: readonly string[];
}): SecretMissionItem {
  const { category, playerCount, excludeIds } = params;
  const excludeSet = new Set(excludeIds);

  const byPlayers = SECRET_MISSIONS.filter((m) => m.minPlayers <= playerCount);
  const byCategory =
    category === 'mixed' ? byPlayers : byPlayers.filter((m) => m.category === category);
  const primaryPool = byCategory.length > 0 ? byCategory : byPlayers;

  let candidates = primaryPool.filter((m) => !excludeSet.has(m.id));
  if (candidates.length === 0) {
    candidates = byPlayers.filter((m) => !excludeSet.has(m.id));
  }
  if (candidates.length === 0) {
    candidates = primaryPool.length > 0 ? primaryPool : [...SECRET_MISSIONS];
  }

  return candidates[Math.floor(Math.random() * candidates.length)] ?? SECRET_MISSIONS[0]!;
}
