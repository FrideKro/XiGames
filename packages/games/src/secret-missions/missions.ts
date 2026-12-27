export type SecretMissionCategory = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface SecretMissionItem {
  id: string;
  category: Exclude<SecretMissionCategory, 'mixed'>;
  title: string;
  condition: string;
  minPlayers: number;
  origin?: 'builtin' | 'ai' | 'custom';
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
  {
    id: 'sm-d8',
    category: 'dinner',
    title: '菜品PK挑拨者',
    condition: '让至少两位朋友在桌上争论起某道菜到底好不好吃或咸不咸',
    minPlayers: 4
  },
  {
    id: 'sm-d9',
    category: 'dinner',
    title: '借火/借纸潮',
    condition: '自然地让至少两位不同的朋友主动递纸巾、倒水或递餐具给你',
    minPlayers: 4
  },
  {
    id: 'sm-d10',
    category: 'dinner',
    title: '酒量谦虚王',
    condition: '在不直接问对方酒量的前提下，让至少两位朋友主动说出「我今天不行/少喝点」',
    minPlayers: 4
  },
  {
    id: 'sm-d11',
    category: 'dinner',
    title: '干杯口号王',
    condition: '你喊一句自定义敬酒口号，成功让至少三位朋友齐声跟着复读一遍',
    minPlayers: 4
  },
  {
    id: 'sm-d12',
    category: 'dinner',
    title: '代驾预警官',
    condition: '让至少两位朋友在聊天中主动聊起今晚怎么回家、打车还是喊代驾',
    minPlayers: 4
  },
  {
    id: 'sm-d13',
    category: 'dinner',
    title: '抢最后一块',
    condition: '让桌上至少两位朋友互相谦让某一道菜的最后一口/最后一块',
    minPlayers: 4
  },
  {
    id: 'sm-d14',
    category: 'dinner',
    title: '换位达人',
    condition: '找个自然理由，成功说服至少一位朋友和你或另一位朋友交换座位',
    minPlayers: 4
  },
  {
    id: 'sm-d15',
    category: 'dinner',
    title: '甜品召唤师',
    condition: '让至少两位朋友主动开口提议「加份甜点/果盘/奶茶解解腻」',
    minPlayers: 4
  },
  {
    id: 'sm-d16',
    category: 'dinner',
    title: '手机倒扣令',
    condition: '自然带动至少三位朋友把手机屏幕朝下扣在桌上专心聊天至少 1 分钟',
    minPlayers: 4
  },
  {
    id: 'sm-d17',
    category: 'dinner',
    title: '老歌合唱团',
    condition: '随口哼唱两句老歌，让至少两位朋友不由自主地跟着接下一句',
    minPlayers: 4
  },
  {
    id: 'sm-d18',
    category: 'dinner',
    title: '杯底见证人',
    condition: '用不强制劝酒的聊法，让至少一位朋友主动把杯里剩的喝完再喊加酒',
    minPlayers: 4
  },
  {
    id: 'sm-d19',
    category: 'dinner',
    title: '招牌菜投票',
    condition: '引发至少三位朋友各自说出今晚最满意的一道菜名',
    minPlayers: 4
  },
  {
    id: 'sm-d20',
    category: 'dinner',
    title: '表情同步器',
    condition: '让至少两位朋友在接你话时做出跟你一样的举杯、托腮或摊手动作',
    minPlayers: 4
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
  {
    id: 'sm-f7',
    category: 'friends',
    title: '年龄叹气王',
    condition: '自然挑起话题，让至少两位朋友感叹一句「老了/熬不动了/以前不是这样」',
    minPlayers: 4
  },
  {
    id: 'sm-f8',
    category: 'friends',
    title: '工资吐槽会',
    condition: '让至少两位不同的朋友主动聊起上班、领导或摸鱼趣事',
    minPlayers: 4
  },
  {
    id: 'sm-f9',
    category: 'friends',
    title: '发朋友圈预言家',
    condition: '在不直接催发的前提下，让至少一位朋友当场拍食物或合照说「发个朋友圈/群里」',
    minPlayers: 4
  },
  {
    id: 'sm-f10',
    category: 'friends',
    title: '口头禅捕手',
    condition: '让某位朋友在同一段聊天里自然说出自己的口头禅至少两次',
    minPlayers: 4
  },
  {
    id: 'sm-f11',
    category: 'friends',
    title: '体重焦虑局',
    condition: '让至少两位不同的朋友在聊天中提到「减肥」「健身」或「长胖」',
    minPlayers: 4
  },
  {
    id: 'sm-f12',
    category: 'friends',
    title: 'MBTI鉴定师',
    condition: '自然引发至少两位朋友讨论性格标签（如 E人/I人、星座或MBTI）',
    minPlayers: 4
  },
  {
    id: 'sm-f13',
    category: 'friends',
    title: '消费避雷针',
    condition: '让至少两位不同的朋友主动吐槽自己最近买过的一件冤大头东西',
    minPlayers: 4
  },
  {
    id: 'sm-f14',
    category: 'friends',
    title: '碰拳同盟',
    condition: '在聊天嗨起来时，自然和至少三位不同的朋友各完成一次击掌或碰拳',
    minPlayers: 4
  },
  {
    id: 'sm-f15',
    category: 'friends',
    title: '童年回忆杀',
    condition: '让至少两位不同的朋友主动聊起一件学生时代或童年的糗事',
    minPlayers: 4
  },
  {
    id: 'sm-f16',
    category: 'friends',
    title: '群名策划师',
    condition: '让至少三位朋友一起顺嘴讨论或提议一个新的群名或外号',
    minPlayers: 4
  },
  {
    id: 'sm-f17',
    category: 'friends',
    title: '反向求安慰',
    condition: '顺嘴卖一次惨，让至少两位不同的朋友主动开口安慰你或拍你肩膀',
    minPlayers: 4
  },
  {
    id: 'sm-f18',
    category: 'friends',
    title: '猜年龄/猜价',
    condition: '自然发起一次「你猜这个多少钱/几年了」，让至少三位朋友各自报出数字',
    minPlayers: 4
  },
  {
    id: 'sm-f19',
    category: 'friends',
    title: '微信表情王',
    condition: '让至少两位朋友在聊天里提到某个最近很火的梗或表情包',
    minPlayers: 4
  },
  {
    id: 'sm-f20',
    category: 'friends',
    title: '默契异口同声',
    condition: '自然抛出一个二选一问题，让至少两位朋友几乎同时喊出相同答案',
    minPlayers: 4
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
  {
    id: 'sm-c7',
    category: 'couple',
    title: '手机密码辩论',
    condition: '挑起「伴侣该不该知道手机密码」的话题，让至少两位朋友表态',
    minPlayers: 4
  },
  {
    id: 'sm-c8',
    category: 'couple',
    title: '纪念日拷问官',
    condition: '让至少两位朋友主动回忆或吐槽自己（或另一半）忘记纪念日的经历',
    minPlayers: 4
  },
  {
    id: 'sm-c9',
    category: 'couple',
    title: '吵架冷战派',
    condition: '让至少三位朋友各自说出自己吵架后是「当场讲开」还是「先冷静」',
    minPlayers: 4
  },
  {
    id: 'sm-c10',
    category: 'couple',
    title: '查账大队',
    condition: '自然把话引向「购物车/账单」，让至少两位朋友承认自己曾虚报过价格',
    minPlayers: 4
  },
  {
    id: 'sm-c11',
    category: 'couple',
    title: '备注大揭秘',
    condition: '让至少两位朋友主动说出自己给另一半（或最亲密的人）设的微信备注',
    minPlayers: 4
  },
  {
    id: 'sm-c12',
    category: 'couple',
    title: '理想型速写',
    condition: '让至少两位朋友各自说出一个恋爱/择偶里的绝对加分项或雷点',
    minPlayers: 4
  },
  {
    id: 'sm-c13',
    category: 'couple',
    title: '初见回忆局',
    condition: '让一对伴侣或老友主动讲出他们第一次见面/认识时的尴尬细节',
    minPlayers: 4
  },
  {
    id: 'sm-c14',
    category: 'couple',
    title: '边界感调查员',
    condition: '让至少三位朋友表态「伴侣能不能和异性单独吃饭」',
    minPlayers: 4
  },
  {
    id: 'sm-c15',
    category: 'couple',
    title: '吃醋鉴赏家',
    condition: '让至少两位朋友承认或笑谈自己曾经吃过一次莫名其妙的飞醋',
    minPlayers: 4
  },
  {
    id: 'sm-c16',
    category: 'couple',
    title: '家务分工裁判',
    condition: '让至少两位朋友在桌上吐槽起「家里谁洗碗/谁倒垃圾」的日常拉扯',
    minPlayers: 4
  },
  {
    id: 'sm-c17',
    category: 'couple',
    title: '催生催婚吐槽',
    condition: '让至少两位朋友主动分享过年过节被长辈催婚或唠叨的名场面',
    minPlayers: 4
  },
  {
    id: 'sm-c18',
    category: 'couple',
    title: '单身vs已婚辩手',
    condition: '挑起一场轻松的「单身爽还是结婚香」小辩论，让至少三位朋友站队',
    minPlayers: 4
  },
  {
    id: 'sm-c19',
    category: 'couple',
    title: '恋爱黑历史',
    condition: '让至少一位朋友主动说出自己当年做过最「恋爱脑」的一件糗事',
    minPlayers: 4
  },
  {
    id: 'sm-c20',
    category: 'couple',
    title: '护短小能手',
    condition: '顺口开一句某位朋友另一半的玩笑，成功让本人笑嘻嘻出来护短',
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
  },
  {
    id: 'sm-l7',
    category: 'late-night',
    title: '酒后吐真言',
    condition: '让至少两位朋友主动说出一条「喝醉后才敢讲/清醒不好意思讲」的真心话',
    minPlayers: 4
  },
  {
    id: 'sm-l8',
    category: 'late-night',
    title: '声音控探测仪',
    condition: '让至少两位朋友讨论起自己最吃「颜值」「嗓音」「香味」还是「反差感」',
    minPlayers: 4
  },
  {
    id: 'sm-l9',
    category: 'late-night',
    title: '主动派还是被动派',
    condition: '让至少三位朋友各自表态在亲密关系里自己是「主动」还是「被动」',
    minPlayers: 4
  },
  {
    id: 'sm-l10',
    category: 'late-night',
    title: '深夜消息拷问',
    condition: '让至少两位朋友讨论「凌晨两点发什么消息最容易暧昧升温」',
    minPlayers: 4
  },
  {
    id: 'sm-l11',
    category: 'late-night',
    title: '微醺夸夸攻势',
    condition: '自然而认真地夸在场某位朋友一句「很有魅力/特别吸引人」，让对方接不住',
    minPlayers: 4
  },
  {
    id: 'sm-l12',
    category: 'late-night',
    title: '反差萌鉴定师',
    condition: '让至少两位朋友互相爆料「这人表面看着正经，其实私下最放得开」',
    minPlayers: 4
  },
  {
    id: 'sm-l13',
    category: 'late-night',
    title: '拉扯美学探讨',
    condition: '让至少两位朋友发表自己对「一见钟情」和「日久生情」的真实站队',
    minPlayers: 4
  },
  {
    id: 'sm-l14',
    category: 'late-night',
    title: '氛围感评分官',
    condition: '让至少两位朋友一起评出「今晚全场最适合约会微醺的地方或歌」',
    minPlayers: 4
  },
  {
    id: 'sm-l15',
    category: 'late-night',
    title: '耳根发热考验',
    condition: '让至少一位朋友当场念出一句土味情话或直白撩人话，不管怎么念都算过',
    minPlayers: 4
  },
  {
    id: 'sm-l16',
    category: 'late-night',
    title: '熬夜冠军调查',
    condition: '让至少三位朋友各自坦白最近一次熬夜到几点以及到底在干嘛',
    minPlayers: 4
  },
  {
    id: 'sm-l17',
    category: 'late-night',
    title: '前任回头选择题',
    condition: '抛出「前任半夜说想你你会回吗」，让至少两位朋友说出真实答案',
    minPlayers: 4
  },
  {
    id: 'sm-l18',
    category: 'late-night',
    title: '心动频率测试',
    condition: '让至少两位朋友坦白最近一次「心跳加速」或「瞬间上头」是什么时候',
    minPlayers: 4
  },
  {
    id: 'sm-l19',
    category: 'late-night',
    title: '秘密开关',
    condition: '让至少两位朋友聊起「精神出轨和肉体出轨哪个更难接受」',
    minPlayers: 4
  },
  {
    id: 'sm-l20',
    category: 'late-night',
    title: '深夜续摊暗号',
    condition: '成功引发至少两位朋友主动说出「今晚别睡太早，还能再聊会儿」',
    minPlayers: 4
  }
];

export function pickSecretMission(params: {
  category: SecretMissionCategory;
  playerCount: number;
  excludeIds: readonly string[];
  pool?: readonly SecretMissionItem[];
}): SecretMissionItem {
  const { category, playerCount, excludeIds, pool } = params;
  const sourcePool = pool && pool.length > 0 ? pool : SECRET_MISSIONS;
  const excludeSet = new Set(excludeIds);

  const byPlayers = sourcePool.filter((m) => m.minPlayers <= playerCount);
  const byCategory =
    category === 'mixed' ? byPlayers : byPlayers.filter((m) => m.category === category);
  const primaryPool = byCategory.length > 0 ? byCategory : byPlayers;

  let candidates = primaryPool.filter((m) => !excludeSet.has(m.id));
  if (candidates.length === 0) {
    candidates = byPlayers.filter((m) => !excludeSet.has(m.id));
  }
  if (candidates.length === 0) {
    candidates = primaryPool.length > 0 ? primaryPool : [...sourcePool];
  }

  return candidates[Math.floor(Math.random() * candidates.length)] ?? sourcePool[0]!;
}
