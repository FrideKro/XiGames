export type WhoSaidItTheme = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface WhoSaidItPromptItem {
  id: string;
  theme: Exclude<WhoSaidItTheme, 'mixed'>;
  text: string;
  origin?: 'builtin' | 'ai' | 'custom';
}

export const WHO_SAID_IT_THEME_LABELS: Record<WhoSaidItTheme, string> = {
  mixed: '全主题混搭',
  dinner: '饭局酒桌',
  friends: '熟人吐槽',
  couple: '婚恋日常',
  'late-night': '深夜大胆'
};

export const WHO_SAID_IT_PROMPTS: readonly WhoSaidItPromptItem[] = [
  // 饭局酒桌
  { id: 'wsi-d1', theme: 'dinner', text: '喝断片醒来后，你最怕在手机里看到哪条自己发出去的消息？' },
  { id: 'wsi-d2', theme: 'dinner', text: '用一句话形容你今晚散场回家后的真实状态' },
  { id: 'wsi-d3', theme: 'dinner', text: '在饭局上逃酒或装清醒，你最拿手的一句台词是什么？' },
  { id: 'wsi-d4', theme: 'dinner', text: '如果此刻必须给在座某位朋友敬一杯酒，你的祝酒词是？' },
  { id: 'wsi-d5', theme: 'dinner', text: '写一条你每次聚会嘴上说但从来没兑现过的 Flag' },
  { id: 'wsi-d6', theme: 'dinner', text: '如果今晚突然有人免单，你脱口而出的第一句话是？' },
  { id: 'wsi-d7', theme: 'dinner', text: '写一句你酒量见底但还在死撑时的经典台词' },
  { id: 'wsi-d8', theme: 'dinner', text: '如果让你给今晚的酒局起一个电影片名，你会叫？' },
  { id: 'wsi-d9', theme: 'dinner', text: '在座某人如果喝多了，你猜 TA 最可能干出的离谱事是？' },
  { id: 'wsi-d10', theme: 'dinner', text: '你每次聚会散场前，心里最真实的一句 OS 是什么？' },
  { id: 'wsi-d11', theme: 'dinner', text: '用 10 个字以内总结你吃宵夜时的嘴硬借口' },
  { id: 'wsi-d12', theme: 'dinner', text: '如果明天早上集体失忆，你今晚最想先干的一件事？' },
  { id: 'wsi-d13', theme: 'dinner', text: '写出你在酒桌上劝别人干杯时最损的一句起哄词' },
  { id: 'wsi-d14', theme: 'dinner', text: '你点菜时说「我都行」，其实心里最怕别人点哪道菜？' },
  { id: 'wsi-d15', theme: 'dinner', text: '写出你聚会迟到半小时最常用的一条甩锅理由' },
  { id: 'wsi-d16', theme: 'dinner', text: '如果老板突然空降今晚这桌饭局，你第一反应会说啥？' },
  { id: 'wsi-d17', theme: 'dinner', text: '用一句话形容你第二天宿醉睁眼那一刻的人生感悟' },
  { id: 'wsi-d18', theme: 'dinner', text: '如果把今晚的惩罚全换成一句大实话，你最想问谁？' },
  { id: 'wsi-d19', theme: 'dinner', text: '写一条你绝对不敢在家庭群里发的今晚实况播报' },
  { id: 'wsi-d20', theme: 'dinner', text: '如果今晚必须选一位朋友一起去续摊吃早茶，你会喊谁？' },

  // 熟人吐槽
  { id: 'wsi-f1', theme: 'friends', text: '写一个你平时在朋友面前极力掩饰的小怪癖' },
  { id: 'wsi-f2', theme: 'friends', text: '如果你的手机相册突然投屏，你第一秒会喊出哪句话？' },
  { id: 'wsi-f3', theme: 'friends', text: '写一件你最近冲动消费、现在想想最离谱的东西' },
  { id: 'wsi-f4', theme: 'friends', text: '如果明天不用上班还天降一笔横财，你第一件事干嘛？' },
  { id: 'wsi-f5', theme: 'friends', text: '用一句话吐槽一下你最近最想逃避的一件事' },
  {
    id: 'wsi-f6',
    theme: 'friends',
    text: '如果让你给自己的微信朋友圈起一个真实副标题，会是什么？'
  },
  { id: 'wsi-f7', theme: 'friends', text: '写一句你表面上很赞同、其实心里疯狂翻白眼的话' },
  {
    id: 'wsi-f8',
    theme: 'friends',
    text: '如果突然给你发一张「可以合法骂人一次」的券，你会骂谁/啥？'
  },
  { id: 'wsi-f9', theme: 'friends', text: '用一句话坦白你最近一次偷偷摸鱼或装忙的绝招' },
  { id: 'wsi-f10', theme: 'friends', text: '写一个你绝对不会借给别人、死也不撒手的东西' },
  { id: 'wsi-f11', theme: 'friends', text: '如果你的人设突然崩塌，大家最可能先发现哪个破绽？' },
  { id: 'wsi-f12', theme: 'friends', text: '写出你手机搜索记录里最不好意思念出来的一个关键词' },
  { id: 'wsi-f13', theme: 'friends', text: '如果能给三年前的自己发一条 10 字以内短信，你会发？' },
  { id: 'wsi-f14', theme: 'friends', text: '写一条你平时经常嘴上喊着要改、但死性不改的坏习惯' },
  { id: 'wsi-f15', theme: 'friends', text: '如果把你的人生拍成喜剧片，最爆笑的一幕是什么？' },
  { id: 'wsi-f16', theme: 'friends', text: '写出你收到不想回的微信时，最熟练的拖延心法' },
  { id: 'wsi-f17', theme: 'friends', text: '如果明天所有社交软件全部消失一天，你最担心？' },
  { id: 'wsi-f18', theme: 'friends', text: '用一句话形容你银行卡余额和消费欲望之间的关系' },
  { id: 'wsi-f19', theme: 'friends', text: '写出你最拿手的一道黑暗料理或救急外卖神搭配' },
  { id: 'wsi-f20', theme: 'friends', text: '如果给这桌人的友谊起个微信群名，你觉得最贴切的是？' },

  // 婚恋日常
  { id: 'wsi-c1', theme: 'couple', text: '如果前任半夜突然发来「我错了」，你会秒回什么？' },
  { id: 'wsi-c2', theme: 'couple', text: '用一句话形容你藏私房钱（或管钱）的最高境界' },
  { id: 'wsi-c3', theme: 'couple', text: '在亲密关系里，你最常用的「求生欲保命金句」是哪一句？' },
  { id: 'wsi-c4', theme: 'couple', text: '写一个伴侣干过让你瞬间无语但又觉得好笑的瞬间' },
  {
    id: 'wsi-c5',
    theme: 'couple',
    text: '如果另一半突然问「你今天是不是有什么事瞒着我」，你会回？'
  },
  { id: 'wsi-c6', theme: 'couple', text: '写一条你对恋爱或婚姻最真实、最不鸡汤的感悟' },
  { id: 'wsi-c7', theme: 'couple', text: '写出你瞒着另一半花钱后，最熟练的报价打折公式' },
  { id: 'wsi-c8', theme: 'couple', text: '如果伴侣问「我跟前任谁更好」，你的满分求生回答是？' },
  { id: 'wsi-c9', theme: 'couple', text: '写一句你吵架吵到一半、突然觉得好笑没绷住的原因' },
  { id: 'wsi-c10', theme: 'couple', text: '用一句话形容你心目中「最爽的二人世界周末」' },
  { id: 'wsi-c11', theme: 'couple', text: '如果给家里/恋爱中的「家庭地位」写一句实话，你会写？' },
  { id: 'wsi-c12', theme: 'couple', text: '写出一个曾经让你瞬间下头、后来想起来还嫌弃的细节' },
  { id: 'wsi-c13', theme: 'couple', text: '如果另一半突然宣布「今晚你归我管」，你第一句回啥？' },
  { id: 'wsi-c14', theme: 'couple', text: '写一条你最希望伴侣立刻改掉、但说了八百遍的小毛病' },
  { id: 'wsi-c15', theme: 'couple', text: '用一句话剧透你第一次见家长或相亲时的内心戏' },
  { id: 'wsi-c16', theme: 'couple', text: '如果纪念日忘了买礼物，你的极限补救大招是什么？' },
  { id: 'wsi-c17', theme: 'couple', text: '写出你最容易因为哪件鸡毛蒜皮的小事瞬间吃醋' },
  { id: 'wsi-c18', theme: 'couple', text: '如果另一半要看你的购物车，你第一秒想删掉哪一件？' },
  { id: 'wsi-c19', theme: 'couple', text: '用一句话夸一下伴侣（或吐槽一下自己单身的快乐）' },
  { id: 'wsi-c20', theme: 'couple', text: '如果能给十年后的婚姻或感情留一句提醒，你会写？' },

  // 深夜大胆
  { id: 'wsi-l1', theme: 'late-night', text: '写一句你微醺后最敢说、平时清醒绝对说不出口的撩人话' },
  { id: 'wsi-l2', theme: 'late-night', text: '什么样的瞬间会让你对一个人瞬间上头？用一句话形容' },
  { id: 'wsi-l3', theme: 'late-night', text: '如果今晚没有后果，你最想立刻去干的一件大胆事是？' },
  { id: 'wsi-l4', theme: 'late-night', text: '写一个你觉得最性感或最让人把持不住的小细节' },
  { id: 'wsi-l5', theme: 'late-night', text: '如果给自己的深夜人设写一句广告词，你会怎么写？' },
  {
    id: 'wsi-l6',
    theme: 'late-night',
    text: '写一句如果现在发给心动对象（或伴侣），最可能让对方秒回的话'
  },
  { id: 'wsi-l7', theme: 'late-night', text: '写一句你觉得最容易让人耳根发烫的暧昧暗示' },
  { id: 'wsi-l8', theme: 'late-night', text: '用一句话坦白你被撩到心跳漏拍的真实瞬间' },
  { id: 'wsi-l9', theme: 'late-night', text: '如果今晚必须选一种「犯规的快乐」，你脑子里先冒出？' },
  { id: 'wsi-l10', theme: 'late-night', text: '写出你绝对不会在白天清醒时发出去的一条深夜消息' },
  { id: 'wsi-l11', theme: 'late-night', text: '如果给自己的「闷骚指数」写一句官方简介，你会写？' },
  { id: 'wsi-l12', theme: 'late-night', text: '写出一个让你觉得「这人真会啊」的拉扯小动作' },
  {
    id: 'wsi-l13',
    theme: 'late-night',
    text: '如果深夜睡不着只能给一个人发一句真话，你会发什么？'
  },
  { id: 'wsi-l14', theme: 'late-night', text: '用一句话形容微醺之后最迷人的那种失控感' },
  { id: 'wsi-l15', theme: 'late-night', text: '写出你在亲密关系里最不想被打破的一个小仪式感' },
  {
    id: 'wsi-l16',
    theme: 'late-night',
    text: '如果对方突然问「你现在想干嘛」，你最敢回的答案是？'
  },
  { id: 'wsi-l17', theme: 'late-night', text: '写一句你曾经差点说出口、最后还是咽回去的心动话' },
  { id: 'wsi-l18', theme: 'late-night', text: '用一句话描述你理想中的「深夜满分升温氛围」' },
  { id: 'wsi-l19', theme: 'late-night', text: '写出一个你自己都有点不好意思承认的奇妙癖好' },
  { id: 'wsi-l20', theme: 'late-night', text: '如果今晚真心话只许问一句最狠的，你想写哪一题？' }
];

export function pickWhoSaidItPrompt(
  theme: WhoSaidItTheme,
  usedIds: readonly string[],
  excludeId?: string,
  customPool?: readonly WhoSaidItPromptItem[]
): { prompt: WhoSaidItPromptItem; resetUsed: boolean } {
  const basePool = customPool && customPool.length > 0 ? customPool : WHO_SAID_IT_PROMPTS;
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
