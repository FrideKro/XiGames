import { z } from 'zod';
import { reduceTable, type TableState, type TableView } from './table.js';
import { buildRelationships, type RelationshipReport } from './relationships.js';
export { guessableExtremes } from './table.js';
export type { TableRound, TableView } from './table.js';
export type { RelationshipReport } from './relationships.js';
import { KNOW_ME_SPECTRUMS } from './knowMe.js';
import type {
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';

export const WAVELENGTH_THEME_PRESETS = [
  '酒局人间真实',
  '婚姻现实',
  '暧昧调情',
  '两性观',
  '深夜重口',
  '情感社交',
  '经典生活',
  '脑洞哲学',
  '美食日常',
  '流行文化'
] as const;

export function parseWavelengthThemes(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,，、/\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ).slice(0, 6);
}

export const wavelengthTargetModeSchema = z.enum(['classic', 'couple_meter', 'know_me', 'table']);
export type WavelengthTargetMode = z.infer<typeof wavelengthTargetModeSchema>;

export const wavelengthConfigSchema = z.object({
  roundMode: z.enum(['standard', 'quick', 'extended', 'manual']).optional(),
  rounds: z.number().int().min(1).max(24).optional(),
  tableVisibility: z.enum(['anonymous', 'named']).optional(),
  guessAuthors: z.boolean().optional(),
  targetMode: wavelengthTargetModeSchema.default('classic'),
  theme: z.string().trim().max(60).default(''),
  guessSeconds: z.number().int().min(30).max(180).default(60),
  allowReroll: z.boolean().default(true)
});

export type WavelengthConfig = z.infer<typeof wavelengthConfigSchema>;
export function resolveWavelengthRounds(config: Partial<WavelengthConfig>, seats: number) {
  const mode = config.roundMode ?? (config.rounds === undefined ? 'standard' : 'manual');
  const rounds =
    mode === 'manual'
      ? (config.rounds ?? 4)
      : mode === 'quick'
        ? 4
        : seats * (mode === 'extended' ? 2 : 1);
  return { mode, rounds, spectrumCount: rounds * (config.allowReroll === false ? 1 : 2) };
}

export type WavelengthOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type WavelengthStage = 'clue' | 'guessing' | 'distribution' | 'reveal' | 'finished';

export interface WavelengthSpectrumItem {
  left: string;
  right: string;
  category?: string;
  topic?: string;
}

export interface WavelengthInitSeed {
  used?: Set<string>;
  spectrums: WavelengthSpectrumItem[];
  // AI 题排在本地补题之前，旧版 AI seed 按传入题目全部来自 AI 处理
  aiSpectrumCount?: number;
  origin: WavelengthOrigin;
  themeLabel?: string;
}

export interface WavelengthGuessRecord {
  playerId: string;
  value: number;
  score: 4 | 3 | 2 | 0;
  diff: number;
}

export interface WavelengthRoundSummary {
  round: number;
  psychicId: string;
  spectrum: WavelengthSpectrumItem;
  targetValue: number;
  clue: string;
  guesses: WavelengthGuessRecord[];
  psychicScore: number;
  maxGuessScore: number;
  scoreDeltas: Record<string, number>;
}

export interface WavelengthLeaderboardItem {
  playerId: string;
  score: number;
  bullseyeCount: number;
}

export interface WavelengthServerState {
  table?: TableState;
  partnerChoices?: Record<string, string>;
  stage: WavelengthStage;
  matchId?: string;
  origin: WavelengthOrigin;
  targetMode: WavelengthTargetMode;
  themeLabel: string;
  currentRound: number;
  totalRounds: number;
  guessSeconds: number;
  allowReroll: boolean;
  phaseEndsAt: number | null;
  playerOrder: string[];
  psychicId: string;
  spectrumPool: WavelengthSpectrumItem[];
  aiSpectrumCount: number;
  nextSpectrumCursor: number;
  currentSpectrum: WavelengthSpectrumItem;
  targetValue: number | null;
  rerollUsedInRound: number;
  clue: string;
  guesses: Record<string, number>;
  scores: Record<string, number>;
  bullseyeCounts: Record<string, number>;
  lastRoundSummary: WavelengthRoundSummary | null;
  history: WavelengthRoundSummary[];
  leaderboard: WavelengthLeaderboardItem[];
  startedAt: number;
}

export interface WavelengthClientState {
  table?: TableView;
  myPartnerChoice?: string | null;
  partnerConfirmed?: boolean;
  relationships?: RelationshipReport;
  kind: 'wavelength';
  distribution?: number[];
  stage: WavelengthStage;
  matchId?: string;
  origin: WavelengthOrigin;
  targetMode: WavelengthTargetMode;
  themeLabel: string;
  currentRound: number;
  totalRounds: number;
  guessSeconds: number;
  allowReroll: boolean;
  rerollUsedInRound: number;
  phaseEndsAt: number | null;
  playerOrder: string[];
  psychicId: string;
  currentSpectrum: WavelengthSpectrumItem;
  targetValue: number | null;
  clue: string;
  lockedPlayerIds: string[];
  myGuess: number | null;
  scores: Record<string, number>;
  lastRoundSummary: WavelengthRoundSummary | null;
  history: WavelengthRoundSummary[];
  leaderboard?: WavelengthLeaderboardItem[];
}

interface RoundRef {
  matchId?: string;
  expectedRound?: number;
  expectedReroll?: number;
}

export type WavelengthAction =
  | { type: 'skip-answer'; payload?: RoundRef }
  | { type: 'reveal-author'; payload?: RoundRef }
  | {
      type: 'guess-author' | 'set-partner';
      payload?: RoundRef & { value?: unknown; playerId?: unknown };
    }
  | {
      type: 'skip-clue' | 'reroll-spectrum' | 'reveal-now' | 'reveal-answer' | 'next-round';
      payload?: RoundRef;
    }
  | { type: 'submit-clue'; payload?: RoundRef & { clue?: unknown; targetValue?: unknown } }
  | { type: 'submit-guess'; payload?: RoundRef & { value?: unknown } }
  | { type: 'timeout-guess'; payload?: RoundRef & { expectedDeadline?: number } };

const FALLBACK_SPECTRUMS: WavelengthSpectrumItem[] = [
  { left: '冷', right: '热', category: '经典生活' },
  { left: '便宜货', right: '奢侈品', category: '经典生活' },
  { left: '很软', right: '很硬', category: '经典生活' },
  { left: '完全没用', right: '救命神器', category: '经典生活' },
  { left: '随时能做', right: '一辈子一次', category: '经典生活' },
  { left: '早睡早起', right: '熬夜冠军', category: '经典生活' },
  { left: '极简', right: '繁复', category: '经典生活' },
  { left: '日常必需', right: '纯属智商税', category: '经典生活' },
  { left: '很小声', right: '震耳欲聋', category: '经典生活' },
  { left: '慢节奏', right: '火急火燎', category: '经典生活' },
  { left: '被高估', right: '被低估', category: '脑洞哲学' },
  { left: '微不足道', right: '改变世界', category: '脑洞哲学' },
  { left: '纯属巧合', right: '命中注定', category: '脑洞哲学' },
  { left: '理智冷静', right: '上头冲动', category: '脑洞哲学' },
  { left: '表面功夫', right: '真材实料', category: '脑洞哲学' },
  { left: '一眼看穿', right: '深不可测', category: '脑洞哲学' },
  { left: '小确幸', right: '人生巅峰', category: '脑洞哲学' },
  { left: '传统守旧', right: '离经叛道', category: '脑洞哲学' },
  { left: '冷门小众', right: '国民爆款', category: '流行文化' },
  { left: '过气老梗', right: '顶流热词', category: '流行文化' },
  { left: '文艺晦涩', right: '爽文下饭', category: '流行文化' },
  { left: '童年回忆', right: '未来潮流', category: '流行文化' },
  { left: '硬核烧脑', right: '无脑解压', category: '流行文化' },
  { left: '配角光环', right: '绝对主角', category: '流行文化' },
  { left: '黑暗料理', right: '人间美味', category: '美食日常' },
  { left: '清淡养生', right: '重口放纵', category: '美食日常' },
  { left: '路边摊烟火', right: '米其林仪式', category: '美食日常' },
  { left: '吃一口就腻', right: '炫完还想吃', category: '美食日常' },
  { left: '冰凉清爽', right: '滚烫辛辣', category: '美食日常' },
  { left: '饱腹硬菜', right: '零负担零食', category: '美食日常' },
  { left: '尴尬社死', right: '高光时刻', category: '情感社交' },
  { left: '礼貌客套', right: '掏心掏肺', category: '情感社交' },
  { left: '塑料情谊', right: '过命交情', category: '情感社交' },
  { left: '令人窒息', right: '松弛自在', category: '情感社交' },
  { left: '暗恋试探', right: '直球表白', category: '情感社交' },
  { left: '无聊透顶', right: '肾上腺素飙升', category: '情感社交' },
  { left: '纯属虚构', right: '科学事实', category: '科幻奇幻' },
  { left: '远古魔法', right: '赛博朋克', category: '科幻奇幻' },
  { left: '战五渣', right: '灭世级', category: '科幻奇幻' },
  { left: '温馨治愈', right: '细思极恐', category: '科幻奇幻' },
  { left: '人类常识', right: '外星脑洞', category: '科幻奇幻' },
  { left: '绝对安全', right: '九死一生', category: '科幻奇幻' },
  { left: '酒量吹牛', right: '千杯不醉', category: '酒局人间真实' },
  { left: '微醺话痨', right: '断片发疯', category: '酒局人间真实' },
  { left: '表面客套', right: '酒后吐真言', category: '酒局人间真实' },
  { left: '抢着买单', right: '尿遁逃单', category: '酒局人间真实' },
  { left: '清吧装文艺', right: '夜市撸串嗨', category: '酒局人间真实' },
  { left: '一杯就倒', right: '喝趴全场', category: '酒局人间真实' },
  { left: '上交全部工资', right: '私房钱大户', category: '婚姻现实' },
  { left: '秒回报备', right: '失联查岗', category: '婚姻现实' },
  { left: '纪念日拉满', right: '忘得一干二净', category: '婚姻现实' },
  { left: '吵架秒认错', right: '冷战到底', category: '婚姻现实' },
  { left: '刚领证热恋', right: '老夫老妻搭伙', category: '婚姻现实' },
  { left: '百依百顺', right: '嘴硬跪键盘', category: '婚姻现实' },
  { left: '口是心非', right: '直球打法', category: '暧昧调情' },
  { left: '高冷克制', right: '黏人撒娇', category: '暧昧调情' },
  { left: '慢热试探', right: '一秒沦陷', category: '暧昧调情' },
  { left: '微醺轻甜', right: '彻夜失控', category: '暧昧调情' },
  { left: '礼貌边界', right: '越界疯狂撩拨', category: '暧昧调情' },
  { left: '暗戳戳吃醋', right: '明牌占有欲', category: '暧昧调情' },
  { left: '纯爱柏拉图', right: '极致感官控', category: '两性观' },
  { left: '主动掌控', right: '喜欢被引导', category: '两性观' },
  { left: '浪漫仪式感', right: '随性冲动派', category: '两性观' },
  { left: '温柔前戏控', right: '直奔主题派', category: '两性观' },
  { left: '关灯神秘感', right: '开灯视觉控', category: '两性观' },
  { left: '嘴上老司机', right: '实战纯情派', category: '两性观' },
  { left: '绝对底线禁区', right: '放飞自我尝试', category: '深夜重口' },
  { left: '纯素清汤局', right: '荤段子满天飞', category: '深夜重口' },
  { left: '正经聊人生', right: '深夜开车不刹', category: '深夜重口' },
  { left: '体面克制', right: '彻底放纵', category: '深夜重口' },
  { left: '传统保守派', right: '猎奇体验派', category: '深夜重口' },
  { left: '社死脚趾抠地', right: '越羞越上头', category: '深夜重口' }
];

const COUPLE_METER_SPECTRUMS: WavelengthSpectrumItem[] = [
  { left: '完全淡定', right: '此刻极度想扑倒你', category: '我此刻的心动刻度' },
  { left: '佛系大度', right: '占有欲爆棚', category: '我吃醋时的危险指数' },
  { left: '装作若无其事', right: '一秒彻底破防', category: '你贴耳说话时我的抵抗力' },
  { left: '乖巧听话', right: '只想强势掌控', category: '今晚我想主导节奏的程度' },
  { left: '轻甜拥抱就够', right: '今晚别想早睡', category: '我对你今晚的欲望浓度' },
  { left: '一本正经', right: '脑子里全是少儿不宜', category: '我看着你时脑海里的危险度' },
  { left: '嘴硬心软', right: '一哄就投降', category: '吵架后你撒娇我的投降速度' },
  { left: '纯纯装矜持', right: '早就蓄谋已久', category: '当初我对你动坏心思的早晚' },
  { left: '只记得地点', right: '连香味都记得', category: '我对第一次约会的记忆' },
  { left: '随手就发', right: '改了八个版本', category: '当初我给你发第一条消息' },
  { left: '顺路而已', right: '绕城也要见', category: '刚认识时我为见你有多拼' },
  { left: '当成玩笑', right: '当场想告白', category: '你第一次暗示时我的反应' },
  { left: '吃完就散', right: '散步到天亮', category: '今晚约会我想待多久' },
  { left: '各玩各的', right: '全程十指紧扣', category: '逛街时我有多黏你' },
  { left: '悄悄收藏', right: '全网官宣', category: '拍到好看合照我想怎么晒' },
  { left: '直呼大名', right: '肉麻到起鸡皮', category: '我喜欢你怎么叫我' },
  { left: '一声不吭', right: '挨桌秀恩爱', category: '聚餐时我有多想炫耀你' },
  { left: '当场拆台', right: '帮你圆到底', category: '你在饭桌吹牛时我有多配合' },
  { left: '笑着听完', right: '立刻换话题', category: '朋友聊起你前任时我的尴尬度' },
  { left: '绝口不提', right: '细节全抖出来', category: '我愿意跟你聊多少情史' },
  { left: '照常社交', right: '立刻想回家', category: '饭局上你偷偷牵我的手' },
  { left: '坐对面看你', right: '挤一起贴着你', category: '我最喜欢的饭局座位' },
  { left: '默默递纸', right: '笑到拍桌', category: '看到你在朋友面前出糗' },
  { left: '各自买单', right: '抢着请全桌', category: '第一次见你朋友我想多大方' },
  { left: '各管各的', right: '全交给你', category: '我愿意让你管多少钱' },
  { left: '一分不留', right: '能藏一笔首付', category: '我理想中的私房钱规模' },
  { left: '实用就好', right: '仪式感拉满', category: '我期待的纪念日排场' },
  { left: '提前列清单', right: '完全听天由命', category: '我有多想让你自由挑礼物' },
  { left: '出门就行', right: '精确到分钟', category: '我希望你把旅行安排多细' },
  { left: '沙发躺平', right: '跨城追日出', category: '周末我愿意陪你折腾多远' },
  { left: '各吃各的', right: '最后一口也留你', category: '我对你分享美食的慷慨度' },
  { left: '眼不见为净', right: '立刻重洗一遍', category: '你洗碗后我想返工的程度' },
  { left: '独处充电', right: '想被抱紧', category: '我下班累瘫时最想怎么过' },
  { left: '只要听我说', right: '赶紧出主意', category: '我吐槽老板时希望你怎么接' },
  { left: '睡醒再谈', right: '当晚必须说开', category: '吵架后我有多急着和好' },
  { left: '忘得一干二净', right: '能背出原话', category: '我对上次拌嘴有多记仇' },
  { left: '报个平安', right: '全天直播', category: '异地时我想听多少你的日常' },
  { left: '不用解释', right: '想知道每个细节', category: '你梦见我时我的好奇心' },
  { left: '各盖各的', right: '挤一床小被子', category: '睡觉时我喜欢和你靠多近' },
  { left: '闹钟一响就起', right: '陪你赖到中午', category: '早上你拉住我时我能赖多久' },
  { left: '点到为止', right: '越直白越好', category: '我喜欢你说情话的尺度' },
  { left: '耳根都不红', right: '瞬间脸红心跳', category: '你突然夸我性感的杀伤力' },
  { left: '轻轻碰一下', right: '吻到忘了时间', category: '我想要的晚安吻' },
  { left: '全黑才自在', right: '灯光越亮越好', category: '亲密时我喜欢的光线' },
  { left: '安静无声', right: '音乐开满', category: '今晚我想要的卧室背景音' },
  { left: '慢慢预热', right: '开门见山', category: '亲热时我最喜欢的节奏' },
  { left: '熟悉最舒服', right: '想尝试新花样', category: '我今晚对亲密体验的好奇心' },
  { left: '倒头就睡', right: '抱着聊到天亮', category: '亲密后我有多想说枕边话' }
];

export function scoreWavelengthGuess(guess: number, target: number): 4 | 3 | 2 | 0 {
  const diff = Math.abs(guess - target);
  if (diff <= 4) return 4;
  if (diff <= 11) return 3;
  if (diff <= 19) return 2;
  return 0;
}

export function computePsychicBonus(maxGuessScore: number): number {
  if (maxGuessScore >= 4) return 3;
  if (maxGuessScore === 3) return 2;
  if (maxGuessScore === 2) return 1;
  return 0;
}

function randomTargetValue(): number {
  return 8 + Math.floor(Math.random() * 85);
}

export function wavelengthSpectrumKey(item: WavelengthSpectrumItem) {
  return [item.left.trim(), item.right.trim()].sort().join('—');
}

// 先取未展示的偏好题和其他新题，整库用尽后按最早展示顺序复用
export function fillWavelengthSpectrums(
  needed: number,
  themes: string[],
  initial: WavelengthSpectrumItem[] = [],
  used = new Set<string>(),
  mode: boolean | WavelengthTargetMode = false
): WavelengthSpectrumItem[] {
  const pool: WavelengthSpectrumItem[] = [];
  const seen = new Set<string>();
  const add = (item: WavelengthSpectrumItem) => {
    const key = wavelengthSpectrumKey(item);
    if (seen.has(key)) return;
    seen.add(key);
    pool.push(item);
  };
  if (!mode || mode === 'classic')
    for (const item of initial) {
      if (
        typeof item?.left !== 'string' ||
        typeof item.right !== 'string' ||
        !item.left.trim() ||
        !item.right.trim() ||
        item.left.trim() === item.right.trim() ||
        used.has(wavelengthSpectrumKey(item))
      )
        continue;
      add(item);
      if (pool.length >= needed) return pool;
    }
  const bank: WavelengthSpectrumItem[] =
    mode === 'know_me' || mode === 'table'
      ? KNOW_ME_SPECTRUMS
      : mode === true || mode === 'couple_meter'
        ? COUPLE_METER_SPECTRUMS
        : FALLBACK_SPECTRUMS;
  const order = new Map(Array.from(used, (key, index) => [key, index] as const));
  const candidates = bank
    .map((item) => {
      const preferred = themes.some(
        (t) =>
          item.topic === t ||
          item.category?.includes(t) ||
          (item.category && t.includes(item.category)) ||
          item.left.includes(t) ||
          item.right.includes(t)
      );
      return {
        item,
        priority: order.get(wavelengthSpectrumKey(item)) ?? (preferred ? -2 : -1),
        random: Math.random()
      };
    })
    .sort((a, b) => a.priority - b.priority || a.random - b.random);
  for (const { item } of candidates) {
    add(item);
    if (pool.length >= needed) break;
  }
  return pool;
}

function parseSeed(
  seed: unknown,
  needed: number,
  targetMode: WavelengthTargetMode,
  themeRaw: string
): WavelengthInitSeed & { aiSpectrumCount: number } {
  const s = seed as Partial<WavelengthInitSeed> | undefined;
  const themes = parseWavelengthThemes(themeRaw);
  const classic = targetMode === 'classic';
  const used = s?.used instanceof Set ? s.used : undefined;
  const initial = Array.isArray(s?.spectrums) ? s.spectrums : [];
  const spectrums = fillWavelengthSpectrums(needed, themes, initial, used, targetMode);
  // 去掉已展示、重复或无效的题后，按实际保留的 AI 题重新确定分界
  const aiItems =
    classic && s?.origin === 'ai' ? new Set(initial.slice(0, s.aiSpectrumCount)) : null;
  const aiSpectrumCount = aiItems ? spectrums.filter((item) => aiItems.has(item)).length : 0;
  return {
    spectrums,
    aiSpectrumCount,
    origin:
      aiSpectrumCount > 0
        ? 'ai'
        : classic && s?.origin === 'ai-fallback'
          ? 'ai-fallback'
          : 'builtin',
    themeLabel:
      targetMode === 'table'
        ? '全桌三观'
        : targetMode === 'know_me'
          ? '你真的了解我吗'
          : targetMode === 'couple_meter'
            ? '猜我对你的刻度'
            : (typeof s?.themeLabel === 'string' && s.themeLabel.trim()) ||
              themes.join(' / ') ||
              '综合脑洞'
  };
}

function drawNextSpectrum(state: WavelengthServerState) {
  const index = state.nextSpectrumCursor % Math.max(1, state.spectrumPool.length);
  const origin: WavelengthOrigin =
    index < state.aiSpectrumCount
      ? 'ai'
      : state.origin === 'ai-fallback'
        ? 'ai-fallback'
        : 'builtin';
  return {
    currentSpectrum: state.spectrumPool[index] ?? state.currentSpectrum,
    nextSpectrumCursor: state.nextSpectrumCursor + 1,
    origin
  };
}

function buildLeaderboard(
  playerOrder: string[],
  scores: Record<string, number>,
  bullseyeCounts: Record<string, number>
): WavelengthLeaderboardItem[] {
  return [...playerOrder]
    .map((playerId) => ({
      playerId,
      score: scores[playerId] ?? 0,
      bullseyeCount: bullseyeCounts[playerId] ?? 0
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.bullseyeCount - a.bullseyeCount;
    });
}

function closeGuesses(state: WavelengthServerState): WavelengthServerState {
  // 分布阶段暂不结算，避免通过分数或历史反推出真实刻度
  return state.targetMode === 'know_me'
    ? { ...state, stage: 'distribution', phaseEndsAt: null }
    : finalizeGuessingPhase(state);
}

function validScale(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100;
}

function finalizeGuessingPhase(state: WavelengthServerState): WavelengthServerState {
  if (state.targetValue === null) return state;
  const guessRecords: WavelengthGuessRecord[] = [];
  const nextScores = { ...state.scores };
  const nextBullseyes = { ...state.bullseyeCounts };
  const scoreDeltas: Record<string, number> = {};

  for (const pid of state.playerOrder) {
    scoreDeltas[pid] = 0;
  }

  let maxGuessScore = 0;
  for (const pid of state.playerOrder) {
    if (pid === state.psychicId) continue;
    const rawGuess = state.guesses[pid];
    if (typeof rawGuess !== 'number') continue;
    const score = scoreWavelengthGuess(rawGuess, state.targetValue);
    const diff = Math.abs(rawGuess - state.targetValue);
    if (score > maxGuessScore) {
      maxGuessScore = score;
    }
    guessRecords.push({
      playerId: pid,
      value: rawGuess,
      score,
      diff
    });
    nextScores[pid] = (nextScores[pid] ?? 0) + score;
    scoreDeltas[pid] = score;
    if (score === 4) {
      nextBullseyes[pid] = (nextBullseyes[pid] ?? 0) + 1;
    }
  }

  const psychicScore = state.targetMode === 'know_me' ? 0 : computePsychicBonus(maxGuessScore);
  nextScores[state.psychicId] = (nextScores[state.psychicId] ?? 0) + psychicScore;
  scoreDeltas[state.psychicId] = psychicScore;

  const summary: WavelengthRoundSummary = {
    round: state.currentRound,
    psychicId: state.psychicId,
    spectrum: state.currentSpectrum,
    targetValue: state.targetValue,
    clue: state.clue,
    guesses: guessRecords,
    psychicScore,
    maxGuessScore,
    scoreDeltas
  };

  return {
    ...state,
    stage: 'reveal',
    phaseEndsAt: null,
    scores: nextScores,
    bullseyeCounts: nextBullseyes,
    lastRoundSummary: summary,
    history: [...state.history, summary],
    leaderboard: buildLeaderboard(state.playerOrder, nextScores, nextBullseyes)
  };
}

export const wavelengthMeta: GameMeta = {
  id: 'wavelength',
  name: '波长',
  category: 'party',
  tagline: '心灵感应者给出脑洞线索，全员拨动半圆光谱表盘精准对波',
  description:
    '每轮一名心灵感应者看到两极光谱上的隐藏目标刻度并给出脑洞线索，其余玩家拖动半圆表盘猜测位置，越靠近靶心得分越高',
  minPlayers: 2,
  maxPlayers: 12,
  estimatedMinutes: '10-20 分钟',
  tags: ['脑洞破冰', '表盘猜词', '心有灵犀'],
  aiPowered: true,
  status: 'ready'
};

export const wavelengthConfigFields: GameConfigField[] = [
  {
    key: 'targetMode',
    label: '玩法模式',
    description: '经典对波由系统定靶心，全桌三观同时作答，熟人局轮流猜主角，双人局可猜心动值',
    type: 'select',
    options: [
      { label: '经典光谱对波（多人/双人）', value: 'classic' },
      { label: '全桌三观（3～12 人）', value: 'table' },
      { label: '你真的了解我吗（3～12 人）', value: 'know_me' },
      { label: '猜我对你的刻度（双人暧昧专属）', value: 'couple_meter' }
    ]
  },
  {
    key: 'tableVisibility',
    label: '全桌揭晓方式',
    description: '匿名局只展示分布和本人同意公开的归属，实名局展示每人的刻度并统计默契关系',
    type: 'select',
    options: [
      { label: '匿名分布', value: 'anonymous' },
      { label: '实名揭晓', value: 'named' }
    ]
  },
  {
    key: 'guessAuthors',
    label: '猜极端刻度的作者',
    type: 'boolean',
    description: '匿名局中，只有本人同意才揭晓归属'
  },
  {
    key: 'roundMode',
    label: '轮数模式',
    description: '标准和尽兴按开局人数定轮数，中途离线不改变轮数',
    type: 'select',
    options: [
      { label: '标准 · 每人 1 轮（推荐）', value: 'standard' },
      { label: '快速 · 固定 4 轮', value: 'quick' },
      { label: '尽兴 · 每人 2 轮', value: 'extended' },
      { label: '手动设置', value: 'manual' }
    ]
  },
  {
    key: 'rounds',
    label: '总轮数',
    description: '轮流出题时建议设为玩家数的整数倍',
    type: 'number',
    min: 1,
    max: 24,
    step: 1
  },
  {
    key: 'guessSeconds',
    label: '猜刻度限时（秒）',
    description: '全员锁定或房主提前揭晓可跳过剩余等待',
    type: 'number',
    min: 30,
    max: 180,
    step: 10
  },
  {
    key: 'allowReroll',
    label: '允许换题',
    description: '每轮可换 1 次，全桌三观仅房主可在首人锁定或跳过前换题',
    type: 'boolean'
  },
  {
    key: 'theme',
    label: '光谱主题偏好',
    description: '留空为任意题材随机生成；可点选多个内置标签或输入自定义主题（逗号/顿号/空格分隔）',
    type: 'text',
    placeholder: '例如：酒局人间真实、婚姻现实、两性观',
    maxLength: 60
  }
];

export const wavelengthModule: GameModule<
  WavelengthConfig,
  WavelengthServerState,
  WavelengthClientState,
  WavelengthAction
> = {
  meta: wavelengthMeta,
  configSchema: wavelengthConfigSchema,
  defaultConfig: {
    roundMode: 'standard',
    rounds: 4,
    targetMode: 'classic',
    tableVisibility: 'anonymous',
    guessAuthors: false,
    theme: '',
    guessSeconds: 60,
    allowReroll: true
  },
  configFields: wavelengthConfigFields,

  createInitialState({ players, config, now, seed }) {
    const parsedConfig = wavelengthConfigSchema.parse(config);
    const isTable = parsedConfig.targetMode === 'table';
    const playerOrder = players.map((p) => p.id);
    if (
      (isTable || parsedConfig.targetMode === 'know_me') &&
      (players.length < 3 || players.length > wavelengthMeta.maxPlayers)
    ) {
      throw new Error(isTable ? '全桌三观需要 3～12 人' : '你真的了解我吗需要 3～12 人');
    }
    const { rounds, spectrumCount: needed } = resolveWavelengthRounds(
      parsedConfig,
      playerOrder.length
    );
    const parsedSeed = parseSeed(seed, needed, parsedConfig.targetMode, parsedConfig.theme);

    const scores: Record<string, number> = {};
    const bullseyeCounts: Record<string, number> = {};
    for (const pid of playerOrder) {
      scores[pid] = 0;
      bullseyeCounts[pid] = 0;
    }

    const firstSpectrum = parsedSeed.spectrums[0] ?? FALLBACK_SPECTRUMS[0]!;
    const firstPsychic = playerOrder[0] ?? '';

    return {
      stage: isTable ? 'guessing' : 'clue',
      table: isTable
        ? {
            visibility: parsedConfig.tableVisibility ?? 'anonymous',
            guessAuthors:
              parsedConfig.tableVisibility !== 'named' && parsedConfig.guessAuthors === true,
            history: [],
            skipped: [],
            authorGuesses: {}
          }
        : undefined,
      matchId:
        isTable || parsedConfig.targetMode === 'know_me'
          ? `${now}-${Math.random().toString(36).slice(2)}`
          : undefined,
      origin: parsedSeed.origin,
      targetMode: parsedConfig.targetMode,
      themeLabel: parsedSeed.themeLabel ?? '综合脑洞',
      currentRound: 1,
      totalRounds: rounds,
      guessSeconds: parsedConfig.guessSeconds,
      allowReroll: parsedConfig.allowReroll,
      phaseEndsAt: isTable ? now + parsedConfig.guessSeconds * 1000 : null,
      playerOrder,
      psychicId: firstPsychic,
      spectrumPool: parsedSeed.spectrums,
      aiSpectrumCount: parsedSeed.aiSpectrumCount,
      nextSpectrumCursor: 1,
      currentSpectrum: firstSpectrum,
      targetValue: isTable || parsedConfig.targetMode === 'know_me' ? null : randomTargetValue(),
      rerollUsedInRound: 0,
      clue: '',
      guesses: {},
      scores,
      bullseyeCounts,
      lastRoundSummary: null,
      history: [],
      leaderboard: buildLeaderboard(playerOrder, scores, bullseyeCounts),
      startedAt: now
    };
  },

  reduce(state, action, context) {
    if (state.stage === 'finished') {
      return { state };
    }

    const knowMe = state.targetMode === 'know_me';
    if (
      (knowMe || state.table) &&
      (action.payload?.matchId !== state.matchId ||
        action.payload?.expectedRound !== state.currentRound ||
        action.payload?.expectedReroll !== state.rerollUsedInRound)
    )
      return { state };

    if ((knowMe || state.table) && !state.playerOrder.includes(context.playerId)) return { state };
    if (action.type === 'set-partner') {
      if (!knowMe && state.table?.visibility !== 'named') return { state };
      const target = action.payload?.playerId;
      const choices = { ...state.partnerChoices };
      if (target === null) delete choices[context.playerId];
      else if (
        typeof target === 'string' &&
        target !== context.playerId &&
        state.playerOrder.includes(target)
      )
        choices[context.playerId] = target;
      else return { state };
      return { state: { ...state, partnerChoices: choices } };
    }
    if (state.table) return reduceTable(state, state.table, action, context, drawNextSpectrum);
    if (action.type === 'reveal-answer') {
      if (
        !knowMe ||
        state.stage !== 'distribution' ||
        (context.playerId !== state.psychicId && !context.isAdmin)
      )
        return { state };
      return { state: finalizeGuessingPhase(state) };
    }

    if (action.type === 'reroll-spectrum') {
      if (state.stage !== 'clue') {
        return { state, toast: { level: 'warn', message: '仅出题阶段可更换光谱' } };
      }
      if (!state.allowReroll) {
        return { state, toast: { level: 'warn', message: '当前房间未开启换光谱功能' } };
      }
      if (context.playerId !== state.psychicId && !context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅当前心灵感应者或房主可更换光谱' } };
      }
      if (state.rerollUsedInRound >= 1) {
        return { state, toast: { level: 'warn', message: '本轮已使用过换光谱机会' } };
      }

      return {
        state: {
          ...state,
          ...drawNextSpectrum(state),
          targetValue: knowMe ? null : randomTargetValue(),
          rerollUsedInRound: state.rerollUsedInRound + 1
        },
        toast: { level: 'info', message: knowMe ? '已更换本轮问题' : '已更换本轮光谱与目标刻度' }
      };
    }

    if (action.type === 'submit-clue') {
      if (state.stage !== 'clue') {
        return { state };
      }
      if (context.playerId !== state.psychicId) {
        return { state, toast: { level: 'warn', message: '等待心灵感应者给出线索' } };
      }
      if (knowMe) {
        const targetValue = action.payload?.targetValue;
        if (!validScale(targetValue))
          return { state, toast: { level: 'warn', message: '请选择 0～100 的整数刻度' } };
        return {
          state: {
            ...state,
            stage: 'guessing',
            targetValue,
            phaseEndsAt: context.now + state.guessSeconds * 1000
          }
        };
      }
      const rawClue = typeof action.payload?.clue === 'string' ? action.payload.clue.trim() : '';
      const resolvedClue =
        rawClue ||
        (state.targetMode === 'couple_meter'
          ? (state.currentSpectrum.category ?? '猜猜我心里的真实刻度')
          : '');
      if (!resolvedClue) {
        return { state, toast: { level: 'warn', message: '请输入线索词语或场景描述' } };
      }
      if (resolvedClue.length > 40) {
        return { state, toast: { level: 'warn', message: '线索长度不能超过 40 字' } };
      }

      const rawTarget = action.payload?.targetValue;
      const nextTargetValue =
        state.targetMode === 'couple_meter' &&
        typeof rawTarget === 'number' &&
        Number.isFinite(rawTarget)
          ? Math.max(8, Math.min(92, Math.round(rawTarget)))
          : state.targetValue;

      return {
        state: {
          ...state,
          stage: 'guessing',
          targetValue: nextTargetValue,
          clue: resolvedClue,
          guesses: {},
          phaseEndsAt: context.now + state.guessSeconds * 1000
        }
      };
    }

    if (action.type === 'submit-guess') {
      if (state.stage !== 'guessing') {
        return { state };
      }
      if (context.playerId === state.psychicId) {
        return { state, toast: { level: 'warn', message: '心灵感应者本轮不参与猜刻度' } };
      }
      if (!state.playerOrder.includes(context.playerId)) {
        return { state, toast: { level: 'warn', message: '本局观战中，下局可参与猜刻度' } };
      }
      const rawValue = action.payload?.value;
      if (knowMe) {
        if (state.phaseEndsAt !== null && context.now >= state.phaseEndsAt)
          return { state: closeGuesses(state) };
        if (!validScale(rawValue) || state.guesses[context.playerId] !== undefined)
          return { state };
      }
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
        return { state, toast: { level: 'warn', message: '请选择有效的刻度数值' } };
      }
      const clamped = Math.max(0, Math.min(100, Math.round(rawValue)));
      const nextGuesses = {
        ...state.guesses,
        [context.playerId]: clamped
      };

      const guessers = state.playerOrder.filter((id) => id !== state.psychicId);
      const allLocked =
        guessers.length > 0 && guessers.every((id) => typeof nextGuesses[id] === 'number');

      const updatedState: WavelengthServerState = {
        ...state,
        guesses: nextGuesses
      };

      if (allLocked) {
        return {
          state: closeGuesses(updatedState),
          toast: {
            level: 'success',
            message: knowMe ? '预测结束，先看分布' : '全员已锁定猜测，揭晓靶心！'
          }
        };
      }

      return { state: updatedState };
    }

    if (action.type === 'reveal-now') {
      if (state.stage !== 'guessing') {
        return { state };
      }
      if (context.playerId !== state.psychicId && !context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅心灵感应者或房主可提前揭晓' } };
      }
      return {
        state: closeGuesses(state),
        toast: { level: 'info', message: knowMe ? '预测结束，先看分布' : '已提前揭晓本轮靶心' }
      };
    }

    if (action.type === 'timeout-guess') {
      if (state.stage !== 'guessing') {
        return { state };
      }
      const expectedRound = action.payload?.expectedRound;
      if (
        expectedRound !== state.currentRound ||
        (knowMe && action.payload?.expectedDeadline !== state.phaseEndsAt) ||
        state.phaseEndsAt === null ||
        context.now < state.phaseEndsAt
      ) {
        return { state };
      }
      return {
        state: closeGuesses(state),
        toast: {
          level: 'info',
          message: knowMe ? '预测结束，先看分布' : '猜刻度倒计时结束，自动揭晓结果'
        }
      };
    }

    if (action.type === 'next-round' || action.type === 'skip-clue') {
      const skipping = action.type === 'skip-clue';
      if (state.stage !== (skipping ? 'clue' : 'reveal')) {
        return { state };
      }
      if (skipping && !knowMe && !context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅房主可跳过本轮出题' } };
      }
      if (context.playerId !== state.psychicId && !context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅当前心灵感应者或房主可进入下一轮' } };
      }

      if (state.currentRound >= state.totalRounds) {
        const finalLeaderboard = buildLeaderboard(
          state.playerOrder,
          state.scores,
          state.bullseyeCounts
        );
        return {
          state: {
            ...state,
            stage: 'finished',
            phaseEndsAt: null,
            leaderboard: finalLeaderboard
          },
          ended: true,
          toast: { level: 'success', message: '本局《波长》结束！' }
        };
      }

      const nextRound = state.currentRound + 1;
      const nextPsychic =
        state.playerOrder[(nextRound - 1) % Math.max(1, state.playerOrder.length)] ??
        state.psychicId;

      return {
        state: {
          ...state,
          stage: 'clue',
          currentRound: nextRound,
          psychicId: nextPsychic,
          ...drawNextSpectrum(state),
          targetValue: knowMe ? null : randomTargetValue(),
          rerollUsedInRound: 0,
          clue: '',
          guesses: {},
          phaseEndsAt: null
        }
      };
    }

    return { state };
  },

  projectState(state, playerId) {
    // 跳过末轮会直接结束，只有真正揭晓过的末轮才能公开靶心
    const canSeeTarget =
      state.stage === 'finished'
        ? state.lastRoundSummary?.round === state.currentRound
        : state.stage === 'reveal' || playerId === state.psychicId;

    const table = state.table;
    const supportsRelations = state.targetMode === 'know_me' || table?.visibility === 'named';
    const choice = state.partnerChoices?.[playerId];
    return {
      kind: 'wavelength',
      table: table
        ? {
            visibility: table.visibility,
            guessAuthors: table.guessAuthors,
            history: table.history,
            submittedCount: Object.keys(state.guesses).length + table.skipped.length,
            mySkipped: table.skipped.includes(playerId),
            myAuthorGuess: table.authorGuesses[playerId]
          }
        : undefined,
      ...(supportsRelations
        ? {
            myPartnerChoice: choice ?? null,
            partnerConfirmed: !!choice && state.partnerChoices?.[choice] === playerId,
            relationships:
              state.stage === 'finished'
                ? buildRelationships(
                    state.history,
                    table?.history ?? [],
                    state.partnerChoices ?? {}
                  )
                : undefined
          }
        : {}),
      matchId: state.matchId,
      distribution:
        state.stage === 'distribution'
          ? Object.values(state.guesses).sort((a, b) => a - b)
          : undefined,
      stage: state.stage,
      origin: state.origin,
      targetMode: state.targetMode,
      themeLabel: state.themeLabel,
      currentRound: state.currentRound,
      totalRounds: state.totalRounds,
      guessSeconds: state.guessSeconds,
      allowReroll: state.allowReroll,
      rerollUsedInRound: state.rerollUsedInRound,
      phaseEndsAt: state.phaseEndsAt,
      playerOrder: state.playerOrder,
      psychicId: state.psychicId,
      currentSpectrum: state.currentSpectrum,
      targetValue: canSeeTarget ? state.targetValue : null,
      clue: state.clue,
      lockedPlayerIds: table ? [] : Object.keys(state.guesses),
      myGuess: typeof state.guesses[playerId] === 'number' ? state.guesses[playerId] : null,
      scores: state.scores,
      lastRoundSummary: state.lastRoundSummary,
      history: state.history,
      leaderboard: !table && state.stage === 'finished' ? state.leaderboard : undefined
    };
  },

  extractRecordSummary(
    state: WavelengthServerState,
    players: GamePlayerSeed[]
  ): GameRecordSummaryDraft | null {
    if (state.stage !== 'finished') {
      return null;
    }

    if (state.table) {
      const roundsPlayed = state.table.history.filter((h) => h.values.length > 0).length;
      return {
        winnerSummary: '全桌讨论结束',
        topicSummary: `波长 · 全桌三观 · ${roundsPlayed} 轮有效讨论`,
        result: {
          roundsPlayed,
          answerCount: state.table.history.reduce((n, h) => n + h.values.length, 0)
        },
        players: state.playerOrder.map((playerSeatId) => ({
          playerSeatId,
          roleLabel: '参与者',
          isWinner: null
        }))
      };
    }
    const nameMap = new Map(players.map((p) => [p.id, p.name]));
    const leaderboard = state.leaderboard.map((item) => ({
      playerId: item.playerId,
      name: nameMap.get(item.playerId) ?? item.playerId,
      score: item.score,
      bullseyeCount: item.bullseyeCount
    }));
    const topScore = leaderboard[0]?.score ?? 0;
    const winners = leaderboard.filter((item) => item.score === topScore).map((item) => item.name);
    const winnerIds = new Set(
      leaderboard.filter((item) => item.score === topScore).map((item) => item.playerId)
    );

    return {
      winnerSummary: winners.length > 0 ? `${winners.join('、')} 夺冠` : '对局结束',
      topicSummary: `波长 · 共 ${state.history.length} 轮（${state.themeLabel}）`,
      result: {
        winnerNames: winners,
        topScore,
        roundsPlayed: state.history.length,
        leaderboard,
        roundHighlights:
          state.targetMode === 'know_me'
            ? []
            : state.history.map((h) => ({
                round: h.round,
                psychicName: nameMap.get(h.psychicId) ?? h.psychicId,
                left: h.spectrum.left,
                right: h.spectrum.right,
                clue: '线索仅在局内可见',
                ...(state.targetMode === 'classic' ? { targetValue: h.targetValue } : {}),
                maxGuessScore: h.maxGuessScore
              }))
      },
      players: leaderboard.map((item) => ({
        playerSeatId: item.playerId,
        roleLabel: item.bullseyeCount > 0 ? `靶心×${item.bullseyeCount}` : '参与者',
        score: item.score,
        isWinner: winnerIds.has(item.playerId)
      }))
    };
  }
};
