export type TallTalesTheme = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface TallTalesPromptItem {
  id: string;
  theme: Exclude<TallTalesTheme, 'mixed'>;
  text: string;
  origin?: 'builtin' | 'ai' | 'custom';
}

export const TALL_TALES_THEME_LABELS: Record<TallTalesTheme, string> = {
  mixed: '全主题混搭',
  dinner: '酒局趣事',
  friends: '熟人黑历史',
  couple: '婚恋感情',
  'late-night': '深夜大胆局'
};

export const TALL_TALES_PROMPTS: readonly TallTalesPromptItem[] = [
  // 酒局趣事
  { id: 'tt-d1', theme: 'dinner', text: '讲一次你喝醉后干过最离谱、事后被朋友复述到社死的事' },
  { id: 'tt-d2', theme: 'dinner', text: '讲一件你在饭局上为了逃酒或装清醒用过的奇葩招数' },
  { id: 'tt-d3', theme: 'dinner', text: '讲一次你在聚会或 KTV 里偶遇熟人、场面极其尴尬的经历' },
  { id: 'tt-d4', theme: 'dinner', text: '讲一件你抢买单或被免单时发生过的意外反转' },
  {
    id: 'tt-d5',
    theme: 'dinner',
    text: '讲一次你和朋友临时起意续摊，结果演变成意想不到剧情的夜晚'
  },
  { id: 'tt-d6', theme: 'dinner', text: '讲一件你喝高后错发消息或打错电话的真实（或瞎编）事故' },
  { id: 'tt-d7', theme: 'dinner', text: '讲一次你在饭局上吹牛结果当场遇到真行家拆台的窘境' },
  { id: 'tt-d8', theme: 'dinner', text: '讲一件你在酒吧/夜宵摊被陌生人搭讪或闹乌龙的经历' },
  { id: 'tt-d9', theme: 'dinner', text: '讲一次你明明喝断片了，却被朋友拍下极其离谱视频的故事' },
  {
    id: 'tt-d10',
    theme: 'dinner',
    text: '讲一件你为了吃一顿想吃的菜，专门大老远跑一趟或排队的执念'
  },
  { id: 'tt-d11', theme: 'dinner', text: '讲一次你在酒桌上拼酒、最后居然靠奇怪招数全身而退的战绩' },
  { id: 'tt-d12', theme: 'dinner', text: '讲一件你吃火锅/烧烤时因为手滑或嘴快闹出的大型翻车现场' },
  { id: 'tt-d13', theme: 'dinner', text: '讲一次你在聚会散场后坐错车、找错门或睡错地方的糗事' },
  { id: 'tt-d14', theme: 'dinner', text: '讲一件你曾经在酒局上意外听到某个熟人惊天秘密的经过' },
  { id: 'tt-d15', theme: 'dinner', text: '讲一次你为了赶聚会结果一路狂奔、狼狈到全桌笑疯的经历' },
  { id: 'tt-d16', theme: 'dinner', text: '讲一件你在餐厅被服务员/隔壁桌认成某个人后的神展开' },
  { id: 'tt-d17', theme: 'dinner', text: '讲一次你和朋友打赌输了、当场兑现过的最社死酒桌惩罚' },
  { id: 'tt-d18', theme: 'dinner', text: '讲一件你这辈子吃过最难忘、或者贵到肉疼却踩雷的一顿饭' },
  {
    id: 'tt-d19',
    theme: 'dinner',
    text: '讲一次你喝完酒突然给很久不联系的人发消息、结果聊出剧情的事'
  },
  {
    id: 'tt-d20',
    theme: 'dinner',
    text: '讲一件你明明已经微醺，还偏偏成功办成了一件大事的奇葩夜晚'
  },

  // 熟人黑历史
  { id: 'tt-f1', theme: 'friends', text: '讲一件你背着朋友圈所有人偷偷干过、至今没人猜到的事' },
  {
    id: 'tt-f2',
    theme: 'friends',
    text: '讲一次你在工作或旅途中差点翻车、靠临场瞎编蒙混过关的经历'
  },
  { id: 'tt-f3', theme: 'friends', text: '讲一件你买过最离谱、或者藏得最隐蔽的冲动消费' },
  { id: 'tt-f4', theme: 'friends', text: '讲一次你在公共场合认错人或叫错名字的大型社死现场' },
  { id: 'tt-f5', theme: 'friends', text: '讲一件你和在座某位（或某位老友）之间不为人知的小插曲' },
  { id: 'tt-f6', theme: 'friends', text: '讲一次你为了请假、翘约或脱身编过最荒唐却成功的借口' },
  { id: 'tt-f7', theme: 'friends', text: '讲一件你小时候干过最大胆、至今家长还被蒙在鼓里的坏事' },
  { id: 'tt-f8', theme: 'friends', text: '讲一次你在机场/高铁站差点误点或丢了重要东西的惊魂时刻' },
  { id: 'tt-f9', theme: 'friends', text: '讲一件你曾经莫名其妙被路人/陌生人疯狂误解或夸赞的奇遇' },
  {
    id: 'tt-f10',
    theme: 'friends',
    text: '讲一次你在面试、开会或演讲时脑子突然空白的临场胡编现场'
  },
  {
    id: 'tt-f11',
    theme: 'friends',
    text: '讲一件你花了一笔不小冤枉钱、事后连自己都不敢复盘的经历'
  },
  {
    id: 'tt-f12',
    theme: 'friends',
    text: '讲一次你在朋友圈装X，结果被评论区熟人一秒揭穿的尴尬瞬间'
  },
  { id: 'tt-f13', theme: 'friends', text: '讲一件你在陌生城市旅行时遇到的最离奇或最暖心的人和事' },
  {
    id: 'tt-f14',
    theme: 'friends',
    text: '讲一次你和朋友一起干过、事后约定「谁也不许往外说」的蠢事'
  },
  { id: 'tt-f15', theme: 'friends', text: '讲一件你差点被骗子套路、或者反向戏耍过骗子的真实片段' },
  {
    id: 'tt-f16',
    theme: 'friends',
    text: '讲一次你明明在背后吐槽某人，却没注意对方就在身边的名场面'
  },
  { id: 'tt-f17', theme: 'friends', text: '讲一件你曾经靠运气捡到便宜、中奖或意外发过小横财的事' },
  { id: 'tt-f18', theme: 'friends', text: '讲一次你半夜一个人回家或住酒店遇到的离奇乌龙事件' },
  {
    id: 'tt-f19',
    theme: 'friends',
    text: '讲一件你手机里曾经拍到过最离谱、事后连删都不舍得删的画面'
  },
  { id: 'tt-f20', theme: 'friends', text: '讲一次你彻底推翻自己原有偏见、被狠狠打脸却很服气的事' },

  // 婚恋感情
  { id: 'tt-c1', theme: 'couple', text: '讲一件你藏私房钱、删账单或瞒着另一半买东西的惊险经历' },
  { id: 'tt-c2', theme: 'couple', text: '讲一次你和前任（或现任）闹过最离谱的乌龙或吵架名场面' },
  { id: 'tt-c3', theme: 'couple', text: '讲一个你曾被表白、相亲或被疯狂倒追的奇葩故事' },
  {
    id: 'tt-c4',
    theme: 'couple',
    text: '讲一件你在恋爱或婚姻里求生欲拉满、靠急中生智化解危机的事'
  },
  { id: 'tt-c5', theme: 'couple', text: '讲一次你偷偷翻看伴侣手机或差点被伴侣查手机的心跳瞬间' },
  { id: 'tt-c6', theme: 'couple', text: '讲一个你关于「初恋」或「前任回头」最狗血的亲身片段' },
  { id: 'tt-c7', theme: 'couple', text: '讲一次你和另一半在旅行途中差点分手、最后又戏剧和好的事' },
  { id: 'tt-c8', theme: 'couple', text: '讲一件你偷偷给伴侣准备惊喜、结果全程被误会的爆笑乌龙' },
  { id: 'tt-c9', theme: 'couple', text: '讲一次你见对方家长（或相亲饭局）时发生过的超尴尬小插曲' },
  { id: 'tt-c10', theme: 'couple', text: '讲一件你曾经为追一个人或留住一个人干过的最上头举动' },
  { id: 'tt-c11', theme: 'couple', text: '讲一次你在路上或餐厅不小心撞见前任/前任现任时的内心戏' },
  { id: 'tt-c12', theme: 'couple', text: '讲一件你婚后/同居后才突然发现伴侣隐藏反差习性的瞬间' },
  { id: 'tt-c13', theme: 'couple', text: '讲一次你嘴硬吃醋、死不承认结果被伴侣当场拆穿的画面' },
  { id: 'tt-c14', theme: 'couple', text: '讲一件你为了哄另一半开心，临时编过最肉麻或最离谱的理由' },
  { id: 'tt-c15', theme: 'couple', text: '讲一次你以为对方要给你表白/求婚，结果完全猜错的尴尬事' },
  { id: 'tt-c16', theme: 'couple', text: '讲一件你因为看错人而火速下头、当场决定止损的感情片段' },
  {
    id: 'tt-c17',
    theme: 'couple',
    text: '讲一次你和伴侣吵到一半，突然因为一件极其无聊的小事笑场的事'
  },
  { id: 'tt-c18', theme: 'couple', text: '讲一件你至今没告诉伴侣（或刚刚才坦白）的恋爱小心思' },
  {
    id: 'tt-c19',
    theme: 'couple',
    text: '讲一次你在社交场合被错当成别人的另一半或被乱点鸳鸯谱的事'
  },
  { id: 'tt-c20', theme: 'couple', text: '讲一件你这辈子收过最奇葩、或者最戳中泪点的恋爱礼物' },

  // 深夜大胆局
  { id: 'tt-l1', theme: 'late-night', text: '讲一次你经历过最心跳加速、差点擦枪走火的暧昧瞬间' },
  { id: 'tt-l2', theme: 'late-night', text: '讲一件你做过最大胆、平时人设完全看不出来的深夜决定' },
  {
    id: 'tt-l3',
    theme: 'late-night',
    text: '讲一次你在酒店、旅行或夜场遇到过最让你脸红或震惊的见闻'
  },
  {
    id: 'tt-l4',
    theme: 'late-night',
    text: '讲一个你手机里曾存过、后来紧急销毁的「绝密内容」故事'
  },
  {
    id: 'tt-l5',
    theme: 'late-night',
    text: '讲一次你被人直球撩到破防、或者主动出击反撩成功的经历'
  },
  {
    id: 'tt-l6',
    theme: 'late-night',
    text: '讲一个你和亲密关系有关、只有在熟人深夜局才敢开口的片段'
  },
  {
    id: 'tt-l7',
    theme: 'late-night',
    text: '讲一次你深夜被人一个眼神或一句话瞬间击中、差点失控的经历'
  },
  {
    id: 'tt-l8',
    theme: 'late-night',
    text: '讲一件你曾经在微醺状态下做过、清醒后不敢相信是自己的事'
  },
  {
    id: 'tt-l9',
    theme: 'late-night',
    text: '讲一次你在暧昧拉扯中彻底占据上风、或者惨败给对手的故事'
  },
  { id: 'tt-l10', theme: 'late-night', text: '讲一件你曾经瞒着所有人谈过的一段地下情或暗恋秘密' },
  {
    id: 'tt-l11',
    theme: 'late-night',
    text: '讲一次你意外撞见别人的尴尬/暧昧私密现场、赶紧装瞎的经过'
  },
  {
    id: 'tt-l12',
    theme: 'late-night',
    text: '讲一件你曾经因为一时冲动深夜打车去见某个人的疯狂决定'
  },
  { id: 'tt-l13', theme: 'late-night', text: '讲一次你收到过最大胆、最直接的一句撩人话或深夜邀约' },
  {
    id: 'tt-l14',
    theme: 'late-night',
    text: '讲一件你这辈子体验过最让人脸红心跳的「极限擦边」瞬间'
  },
  { id: 'tt-l15', theme: 'late-night', text: '讲一次你在真心话大冒险里被迫完成过最豁出去的大冒险' },
  {
    id: 'tt-l16',
    theme: 'late-night',
    text: '讲一件你曾经极力压抑、但其实特别想尝试一下的疯狂念头'
  },
  {
    id: 'tt-l17',
    theme: 'late-night',
    text: '讲一次你因为喝了点酒就把藏在心底很久的好感说漏嘴的故事'
  },
  {
    id: 'tt-l18',
    theme: 'late-night',
    text: '讲一件关于「吻」或「亲密初体验」里最尴尬好笑的乌龙细节'
  },
  { id: 'tt-l19', theme: 'late-night', text: '讲一次你和完全不按套路出牌的人度过的一个刺激夜晚' },
  {
    id: 'tt-l20',
    theme: 'late-night',
    text: '讲一件你以为绝对没人知道、其实自己一直记得超清楚的深夜故事'
  }
];

export function pickTallTalesPrompt(
  theme: TallTalesTheme,
  usedIds: readonly string[],
  excludeId?: string,
  customPool?: readonly TallTalesPromptItem[]
): { prompt: TallTalesPromptItem; resetUsed: boolean } {
  const basePool = customPool && customPool.length > 0 ? customPool : TALL_TALES_PROMPTS;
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
