export type TallTalesTheme = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface TallTalesPromptItem {
  id: string;
  theme: Exclude<TallTalesTheme, 'mixed'>;
  text: string;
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
  }
];

export function pickTallTalesPrompt(
  theme: TallTalesTheme,
  usedIds: readonly string[],
  excludeId?: string
): { prompt: TallTalesPromptItem; resetUsed: boolean } {
  const pool =
    theme === 'mixed'
      ? TALL_TALES_PROMPTS
      : TALL_TALES_PROMPTS.filter((item) => item.theme === theme);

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
