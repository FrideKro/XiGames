export type MostLikelyTheme = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface MostLikelyPromptItem {
  id: string;
  theme: Exclude<MostLikelyTheme, 'mixed'>;
  text: string;
  origin?: 'builtin' | 'ai' | 'custom';
}

export const MOST_LIKELY_THEME_LABELS: Record<MostLikelyTheme, string> = {
  mixed: '全主题混搭',
  dinner: '饭局互损',
  friends: '老友爆料',
  couple: '婚恋夫妻',
  'late-night': '深夜话题'
};

export const MOST_LIKELY_PROMPTS: readonly MostLikelyPromptItem[] = [
  // 饭局互损
  { id: 'ml-d1', theme: 'dinner', text: '嘴上说着「今晚不喝了」，最后却端杯最勤的人' },
  { id: 'ml-d2', theme: 'dinner', text: '聚会还没散场，就已经在盘算待会回家点什么夜宵的人' },
  { id: 'ml-d3', theme: 'dinner', text: '酒过三巡最容易把平时憋着的大实话全抖出来的人' },
  { id: 'ml-d4', theme: 'dinner', text: '抢买单姿势最帅，但其实心里希望别人按住自己的人' },
  { id: 'ml-d5', theme: 'dinner', text: '明明已经微醺了，还坚持说「我清醒得很」的人' },
  { id: 'ml-d6', theme: 'dinner', text: '在饭桌上最会带节奏起哄罚酒，自己却总能精准躲过的人' },
  { id: 'ml-d7', theme: 'dinner', text: '聚会迟到理由最离谱、偏偏说得像真事一样的人' },
  { id: 'ml-d8', theme: 'dinner', text: '散场后最可能在群里发一大段感性小作文的人' },
  { id: 'ml-d9', theme: 'dinner', text: '点菜时说「我都行」，菜上来后挑剔最多的人' },
  { id: 'ml-d10', theme: 'dinner', text: '喝高之后最容易拉着隔壁桌称兄道弟的人' },
  { id: 'ml-d11', theme: 'dinner', text: '明天早上醒来最可能断片、满群打听「昨晚我干啥了」的人' },
  { id: 'ml-d12', theme: 'dinner', text: '每次说「最后一把就散」，结果带头续到凌晨两点的人' },
  { id: 'ml-d13', theme: 'dinner', text: '刚入座就抢着拿酒瓶给别人倒满，自己杯底只沾一层的人' },
  { id: 'ml-d14', theme: 'dinner', text: '一吃醉就开始反复念叨「我跟你讲个道理」的人' },
  { id: 'ml-d15', theme: 'dinner', text: '嘴上嫌菜不好吃，筷子却比谁都诚实、最后扫盘最快的人' },
  { id: 'ml-d16', theme: 'dinner', text: '每次举杯喊「感情深一口闷」，其实偷摸抿了半口的人' },
  { id: 'ml-d17', theme: 'dinner', text: '酒桌上最爱说「这局我歇着」，下一秒指挥全场最起劲的人' },
  { id: 'ml-d18', theme: 'dinner', text: '喝两杯脸红得像关公，却比谁都能扛到最后的人' },
  { id: 'ml-d19', theme: 'dinner', text: '聚餐刚发定位就说「马上到」，其实还在家里找钥匙的人' },
  { id: 'ml-d20', theme: 'dinner', text: '最擅长在大家吵吵闹闹时默默把下酒菜炫完的人' },
  { id: 'ml-d21', theme: 'dinner', text: '酒量明显垫底，偏偏最爱跟酒神硬刚碰杯的人' },
  { id: 'ml-d22', theme: 'dinner', text: '玩游戏输了最会找借口撒娇或耍赖求重来的人' },
  { id: 'ml-d23', theme: 'dinner', text: '每次结完账最先喊「谁建个群发照片」，其实一张没拍的人' },
  { id: 'ml-d24', theme: 'dinner', text: '散场前一定还要强拉所有人再干「最后一杯回魂酒」的人' },

  // 老友爆料
  { id: 'ml-f1', theme: 'friends', text: '微信置顶和聊天记录最经不起现场抽查的人' },
  { id: 'ml-f2', theme: 'friends', text: '朋友圈岁月静好，私下吐槽火力最猛的人' },
  { id: 'ml-f3', theme: 'friends', text: '嘴上喊着「要攒钱」，购物车里却全是冲动消费的人' },
  { id: 'ml-f4', theme: 'friends', text: '看起来最老实本分，真玩起来反差最大的人' },
  { id: 'ml-f5', theme: 'friends', text: '最容易在别人讲八卦时一脸淡定，其实早就打听全了的人' },
  { id: 'ml-f6', theme: 'friends', text: '如果中了五百万，最可能先消失一周不回群消息的人' },
  { id: 'ml-f7', theme: 'friends', text: '手机相册里黑历史最多、最怕手机解锁递给别人的人' },
  { id: 'ml-f8', theme: 'friends', text: '平时看着最社恐，一到熟人局直接变身麦霸的人' },
  { id: 'ml-f9', theme: 'friends', text: '最容易因为一时上头立 Flag，三天后假装没说过的人' },
  { id: 'ml-f10', theme: 'friends', text: '在场的秘密交给谁最容易不到两天就全桌都知道' },
  { id: 'ml-f11', theme: 'friends', text: '最有可能在深夜突然给前任或老暗恋对象点个赞又秒撤的人' },
  { id: 'ml-f12', theme: 'friends', text: '表面情绪最稳定，实际心里已经把全场都编排一遍的人' },
  { id: 'ml-f13', theme: 'friends', text: '群里潜水一整周，一听到有瓜吃秒速冒头回消息的人' },
  { id: 'ml-f14', theme: 'friends', text: '买东西永远说「打折太划算」，其实买回来吃灰最多的人' },
  { id: 'ml-f15', theme: 'friends', text: '嘴上喊着要减肥健身，半夜外卖骑手最熟的老主顾' },
  { id: 'ml-f16', theme: 'friends', text: '手机电量常年低于 20% 却一点不慌、全靠蹭充电宝活命的人' },
  { id: 'ml-f17', theme: 'friends', text: '在老友面前满嘴跑火车，见了领导或客户秒变正经精英的人' },
  { id: 'ml-f18', theme: 'friends', text: '最容易因为一句好听的彩虹屁就被哄着答应请客的人' },
  { id: 'ml-f19', theme: 'friends', text: '旅游前做了十页攻略，结果一落地直接睡到下午的人' },
  { id: 'ml-f20', theme: 'friends', text: '平时看着佛系随缘，真碰到原则问题比谁都硬气的人' },
  { id: 'ml-f21', theme: 'friends', text: '最喜欢把「改天约」挂嘴边，真约时间永远说下次的人' },
  { id: 'ml-f22', theme: 'friends', text: '讲冷笑话时自己先笑得喘不过气、全场只有TA在乐的人' },
  { id: 'ml-f23', theme: 'friends', text: '手机备忘录里藏着一堆奇葩灵感或吐槽小作文的人' },
  { id: 'ml-f24', theme: 'friends', text: '如果这桌人里必须推选一个「危机公关大师」，最稳的人' },

  // 婚恋夫妻
  { id: 'ml-c1', theme: 'couple', text: '藏私房钱手法最专业、被发现还能圆回来的人' },
  { id: 'ml-c2', theme: 'couple', text: '吵架时嘴上最硬，半小时后先忍不住递台阶的人' },
  { id: 'ml-c3', theme: 'couple', text: '在外面吹自己家里地位最高，回家秒变乖巧的人' },
  { id: 'ml-c4', theme: 'couple', text: '最容易忘记纪念日，但临时抱佛脚求生欲拉满的人' },
  { id: 'ml-c5', theme: 'couple', text: '手机里给另一半的备注最肉麻或者最敷衍的人' },
  { id: 'ml-c6', theme: 'couple', text: '嘴上说不在意前任，其实偶尔还会偷偷翻对方动态的人' },
  { id: 'ml-c7', theme: 'couple', text: '谈恋爱或结婚后最容易被另一半拿捏得死死的人' },
  { id: 'ml-c8', theme: 'couple', text: '在饭局上最敢当着伴侣的面开玩笑、顺便试探底线的人' },
  { id: 'ml-c9', theme: 'couple', text: '最擅长用一句「你冷静一下」瞬间点燃战火的人' },
  { id: 'ml-c10', theme: 'couple', text: '如果另一半查消费记录，最需要连夜解释账单的人' },
  { id: 'ml-c11', theme: 'couple', text: '嘴上吐槽婚姻/恋爱琐事最多，私下其实最护短的人' },
  { id: 'ml-c12', theme: 'couple', text: '恋爱前后反差最大、把温柔全留给家里（或全留给外面）的人' },
  { id: 'ml-c13', theme: 'couple', text: '每次逛街帮另一半拎包挑东西最耐心，其实心里在算账的人' },
  {
    id: 'ml-c14',
    theme: 'couple',
    text: '买了个贵东西回家第一句话必说「朋友打折送的/几十块淘的」的人'
  },
  { id: 'ml-c15', theme: 'couple', text: '另一半哪怕回了个「嗯」，都能自己脑补出一整部宫斗剧的人' },
  { id: 'ml-c16', theme: 'couple', text: '嘴上说不想听肉麻话，收到一句夸奖能暗爽一整天的人' },
  { id: 'ml-c17', theme: 'couple', text: '婚后/同居后最容易在「今天吃什么」上纠结半小时的人' },
  { id: 'ml-c18', theme: 'couple', text: '在外面假装很独立潇洒，在家连外卖盖都想让另一半拧的人' },
  { id: 'ml-c19', theme: 'couple', text: '最容易因为小事吃醋，偏偏还要死撑着说「我没生气」的人' },
  { id: 'ml-c20', theme: 'couple', text: '另一半发朋友圈秒赞秒评、把秀恩爱KPI拉得最满的人' },
  { id: 'ml-c21', theme: 'couple', text: '吵完架嘴上说「再也别管我」，转头还顺手给对方留门灯的人' },
  { id: 'ml-c22', theme: 'couple', text: '如果和伴侣一起玩双人游戏，最容易因为急眼互相埋怨的人' },
  { id: 'ml-c23', theme: 'couple', text: '最擅长在丈母娘/公婆或长辈面前把表现分拉满的人' },
  { id: 'ml-c24', theme: 'couple', text: '哪怕结婚很多年，在饭桌下还偷偷勾手或递眼神的人' },

  // 深夜话题
  { id: 'ml-l1', theme: 'late-night', text: '表面最正经，私下尺度其实全场最放得开的人' },
  { id: 'ml-l2', theme: 'late-night', text: '深夜刷手机最容易越刷越清醒、凌晨两点还在回消息的人' },
  { id: 'ml-l3', theme: 'late-night', text: '最擅长不动声色撩人、让人分不清是玩笑还是认真的人' },
  { id: 'ml-l4', theme: 'late-night', text: '在两性话题里听着最淡定，其实脑补剧情最丰富的人' },
  { id: 'ml-l5', theme: 'late-night', text: '微醺之后眼神最有杀伤力、平时却装作若无其事的人' },
  { id: 'ml-l6', theme: 'late-night', text: '嘴上说自己纯情，真聊起深夜荤段子接梗最快的人' },
  { id: 'ml-l7', theme: 'late-night', text: '最容易因为一时心动就做出平时绝对不敢干的事的人' },
  { id: 'ml-l8', theme: 'late-night', text: '如果真心话大冒险只剩最后一轮，最敢选高尺度题的人' },
  { id: 'ml-l9', theme: 'late-night', text: '看起来最佛系，其实对亲密关系最有自己小执念的人' },
  { id: 'ml-l10', theme: 'late-night', text: '在暧昧期最会拉扯、能把对方吊得抓心挠肝的人' },
  {
    id: 'ml-l11',
    theme: 'late-night',
    text: '最有可能把「今晚聊到这儿」变成「再来一杯继续坦白」的人'
  },
  { id: 'ml-l12', theme: 'late-night', text: '心里藏着一个这辈子只会在醉酒后说漏嘴的秘密的人' },
  { id: 'ml-l13', theme: 'late-night', text: '嘴上说自己最讨厌套路，其实真被撩起来抵抗力为零的人' },
  { id: 'ml-l14', theme: 'late-night', text: '在两性亲密互动里看着被动，其实掌控欲强得离谱的人' },
  { id: 'ml-l15', theme: 'late-night', text: '最擅长把一句正经话念出暧昧双关味、让人耳根发烫的人' },
  {
    id: 'ml-l16',
    theme: 'late-night',
    text: '微醺后最敢直接问「你到底喜不喜欢我」这种致命直球的人'
  },
  { id: 'ml-l17', theme: 'late-night', text: '表面理智克制，其实谈起喜欢的人眼里根本藏不住的人' },
  {
    id: 'ml-l18',
    theme: 'late-night',
    text: '深夜听情歌或看电影最容易突然破防、偷偷想起某个人的人'
  },
  { id: 'ml-l19', theme: 'late-night', text: '最容易因为对方声音好听或身上香味好闻就瞬间上头的人' },
  {
    id: 'ml-l20',
    theme: 'late-night',
    text: '在床头/包里藏着只有伴侣或自己才知道的浪漫小心机的人'
  },
  {
    id: 'ml-l21',
    theme: 'late-night',
    text: '聊到初吻、初次体验或黑历史时最能脸不红心不跳讲完的人'
  },
  { id: 'ml-l22', theme: 'late-night', text: '平时一副生人勿近的架势，喝到位其实黏人得像只猫的人' },
  { id: 'ml-l23', theme: 'late-night', text: '最可能在真心话局里挑中全场最狠的题还反杀提问者的人' },
  {
    id: 'ml-l24',
    theme: 'late-night',
    text: '心里其实很清楚这桌人里谁对谁有点小心思、就笑而不语的人'
  }
];

export function pickMostLikelyPrompt(
  theme: MostLikelyTheme,
  usedIds: readonly string[],
  excludeId?: string,
  customPool?: readonly MostLikelyPromptItem[]
): { prompt: MostLikelyPromptItem; resetUsed: boolean } {
  const basePool = customPool && customPool.length > 0 ? customPool : MOST_LIKELY_PROMPTS;
  const themeFiltered =
    theme === 'mixed' ? basePool : basePool.filter((item) => item.theme === theme);
  const pool = themeFiltered.length > 0 ? themeFiltered : basePool;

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
  return { prompt: chosen, resetUsed };
}
