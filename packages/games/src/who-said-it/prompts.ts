export type WhoSaidItTheme = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface WhoSaidItPromptItem {
  id: string;
  theme: Exclude<WhoSaidItTheme, 'mixed'>;
  text: string;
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
  }
];

export function pickWhoSaidItPrompt(
  theme: WhoSaidItTheme,
  usedIds: readonly string[],
  excludeId?: string
): { prompt: WhoSaidItPromptItem; resetUsed: boolean } {
  const pool =
    theme === 'mixed'
      ? WHO_SAID_IT_PROMPTS
      : WHO_SAID_IT_PROMPTS.filter((item) => item.theme === theme);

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
