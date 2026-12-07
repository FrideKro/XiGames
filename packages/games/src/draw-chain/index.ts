import type { GameConfigField, GameMeta, GameModule } from '@xigames/shared';
import { z } from 'zod';

export const DRAW_CHAIN_THEME_PRESETS = [
  '日常脑洞',
  '动物整活',
  '美食奇遇',
  '科幻魔幻',
  '职场校园',
  '影视动漫'
] as const;

const DRAW_CHAIN_ANY_TOKENS = new Set([
  '任意',
  '任意主题',
  '任意类型',
  '不限',
  '不限主题',
  '不限类型',
  '全部',
  '全部主题',
  '随机',
  '随机主题'
]);

/** 将主题输入拆分为去重后的有效主题列表；空数组表示任意主题 */
export function parseDrawChainThemes(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const tokens = trimmed
    .split(/[、,，/|+;\s]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !DRAW_CHAIN_ANY_TOKENS.has(part));
  return Array.from(new Set(tokens));
}

export interface DrawChainPaletteColor {
  hex: string;
  name: string;
}

export const DRAW_CHAIN_PALETTE: readonly DrawChainPaletteColor[] = [
  { hex: '#111827', name: '墨黑' },
  { hex: '#FFFFFF', name: '纯白' },
  { hex: '#EF4444', name: '朱砂红' },
  { hex: '#F59E0B', name: '琥珀橙' },
  { hex: '#FACC15', name: '柠檬黄' },
  { hex: '#22C55E', name: '翡翠绿' },
  { hex: '#06B6D4', name: '电光青' },
  { hex: '#3B82F6', name: '钴蓝' },
  { hex: '#A855F7', name: '紫罗兰' },
  { hex: '#EC4899', name: '霓虹粉' }
] as const;

const ALLOWED_PALETTE_HEX = new Set(DRAW_CHAIN_PALETTE.map((c) => c.hex.toUpperCase()));

export const DRAW_CHAIN_BUILTIN_PROMPTS: readonly { theme: string; prompt: string }[] = [
  // 日常脑洞
  { theme: '日常脑洞', prompt: '在淋浴间开个人演唱会' },
  { theme: '日常脑洞', prompt: '戴墨镜的酷炫老奶奶骑滑板' },
  { theme: '日常脑洞', prompt: '半夜偷吃冰箱里的蛋糕被抓包' },
  { theme: '日常脑洞', prompt: '雨天撑伞结果伞被风吹翻' },
  { theme: '日常脑洞', prompt: '戴着耳机在地铁里疯狂摇摆' },
  { theme: '日常脑洞', prompt: '冬天裹成粽子出门拿快递' },
  { theme: '日常脑洞', prompt: '对着镜子练习帅气 Wink' },
  { theme: '日常脑洞', prompt: '一边泡脚一边打游戏' },
  { theme: '日常脑洞', prompt: '手机掉进火锅里瞬间捞起' },
  { theme: '日常脑洞', prompt: '广场舞大妈跳出了街舞范' },
  { theme: '日常脑洞', prompt: '踩到香蕉皮飞向宇宙' },
  // 动物整活
  { theme: '动物整活', prompt: '猫主子半夜三点跑酷' },
  { theme: '动物整活', prompt: '打领带的企鹅赶去上班' },
  { theme: '动物整活', prompt: '树懒在百米赛跑中睡着了' },
  { theme: '动物整活', prompt: '戴墨镜的二哈在开跑车' },
  { theme: '动物整活', prompt: '霸王龙因为手太短够不着手机' },
  { theme: '动物整活', prompt: '仓鼠在滚轮上跑出了火星' },
  { theme: '动物整活', prompt: '大熊猫抱着竹子在泡温泉' },
  { theme: '动物整活', prompt: '乌龟背着火箭筒加速冲刺' },
  { theme: '动物整活', prompt: '长颈鹿戴了三条围巾还嫌冷' },
  { theme: '动物整活', prompt: '章鱼用八只手同时弹钢琴' },
  { theme: '动物整活', prompt: '公鸡戴着拳击手套打鸣' },
  // 美食奇遇
  { theme: '美食奇遇', prompt: '珍珠奶茶里的珍珠在游泳' },
  { theme: '美食奇遇', prompt: '辣到喷火还在炫麻辣烫' },
  { theme: '美食奇遇', prompt: '披萨在微波炉里旋转起舞' },
  { theme: '美食奇遇', prompt: '西瓜在夏天吹着空调盖被子' },
  { theme: '美食奇遇', prompt: '煎蛋和培根在平底锅里晒日光浴' },
  { theme: '美食奇遇', prompt: '小龙虾举着钳子要求加麻加辣' },
  { theme: '美食奇遇', prompt: '冰激凌在太阳底下哭着融化' },
  { theme: '美食奇遇', prompt: '一根面条长到绕地球一圈' },
  { theme: '美食奇遇', prompt: '臭豆腐把路人熏出了灵魂' },
  { theme: '美食奇遇', prompt: '肉包子打狗一去不回头' },
  { theme: '美食奇遇', prompt: '火锅底料和毛肚在决斗' },
  // 科幻魔幻
  { theme: '科幻魔幻', prompt: '外星人开飞碟来地球偷外卖' },
  { theme: '科幻魔幻', prompt: '骑着扫帚的魔法师在送快递' },
  { theme: '科幻魔幻', prompt: '机器人喝了机油醉倒在路边' },
  { theme: '科幻魔幻', prompt: '宇航员在月球上放风筝' },
  { theme: '科幻魔幻', prompt: '阿拉丁神灯里钻出一条咸鱼' },
  { theme: '科幻魔幻', prompt: '恐龙坐着时光机来逛超市' },
  { theme: '科幻魔幻', prompt: '幽灵半夜戴耳机蹦迪' },
  { theme: '科幻魔幻', prompt: '圣诞老人改骑电动三轮车送礼' },
  { theme: '科幻魔幻', prompt: '美人鱼坐在礁石上刷手机' },
  { theme: '科幻魔幻', prompt: '喷火巨龙用火焰烤棉花糖' },
  { theme: '科幻魔幻', prompt: '太阳公公戴着墨镜涂防晒霜' },
  // 职场校园
  { theme: '职场校园', prompt: '周一早八困到灵魂出窍' },
  { theme: '职场校园', prompt: '老板站在身后看我摸鱼' },
  { theme: '职场校园', prompt: '期末考试前抱佛脚发光' },
  { theme: '职场校园', prompt: '键盘敲到冒烟的打工人' },
  { theme: '职场校园', prompt: '外卖小哥骑电驴漂移过弯' },
  { theme: '职场校园', prompt: '老师在黑板前疯狂画重点' },
  { theme: '职场校园', prompt: '咖啡当水喝续命到凌晨' },
  { theme: '职场校园', prompt: '迟到狂奔赶最后一秒电梯' },
  { theme: '职场校园', prompt: '发工资那天走路带风' },
  { theme: '职场校园', prompt: '开会时用点头掩饰睡着' },
  { theme: '职场校园', prompt: '同桌偷偷在课桌下啃辣条' },
  // 影视动漫
  { theme: '影视动漫', prompt: '孙悟空坐着筋斗云去买菜' },
  { theme: '影视动漫', prompt: '奥特曼没电了蹲在路边充电' },
  { theme: '影视动漫', prompt: '柯南走到哪哪里就停电' },
  { theme: '影视动漫', prompt: '哆啦A梦的口袋里掏出大蒜' },
  { theme: '影视动漫', prompt: '蜘蛛侠在两栋楼之间晾衣服' },
  { theme: '影视动漫', prompt: '猪八戒拿着九齿钉耙在锄地' },
  { theme: '影视动漫', prompt: '皮卡丘给手机无线快充' },
  { theme: '影视动漫', prompt: '超人内裤外穿结果忘系腰带' },
  { theme: '影视动漫', prompt: '哪吒踩着风火轮送同城急件' },
  { theme: '影视动漫', prompt: '功夫熊猫吃包子噎到翻白眼' },
  { theme: '影视动漫', prompt: '葫芦娃排排坐一起吃西瓜' }
] as const;

export const drawChainConfigSchema = z.object({
  roundMode: z.enum(['full', 'quick']).default('full'),
  drawSeconds: z.number().int().min(0).max(180).default(60),
  writeSeconds: z.number().int().min(0).max(120).default(45),
  promptSource: z.enum(['ai', 'builtin']).default('ai'),
  theme: z.string().trim().max(80).default('')
});

export type DrawChainConfig = z.infer<typeof drawChainConfigSchema>;

export type DrawChainStage = 'prompt' | 'playing' | 'showcase' | 'finished';

export type DrawChainStepKind = 'prompt' | 'draw' | 'guess';

export type DrawChainPromptOrigin = 'ai' | 'builtin' | 'ai-fallback';

export interface DrawChainStroke {
  id: string;
  color: string;
  width: number;
  points: Array<[number, number]>;
}

export interface DrawChainEntry {
  stepIndex: number;
  kind: DrawChainStepKind;
  authorId: string;
  text?: string;
  strokes?: DrawChainStroke[];
  timedOut?: boolean;
  submittedAt: number;
  likes: string[];
}

export interface DrawChainBook {
  id: string;
  ownerId: string;
  entries: DrawChainEntry[];
}

export interface DrawChainInitSeed {
  inspirations: string[];
  promptOrigin?: DrawChainPromptOrigin;
  themeLabel?: string;
}

export interface DrawChainAwards {
  topArtistIds: string[];
  topWriterIds: string[];
  totalLikes: number;
  playerLikes: Record<string, number>;
}

export interface DrawChainServerState {
  kind: 'draw-chain';
  stage: DrawChainStage;
  roundMode: 'full' | 'quick';
  drawSeconds: number;
  writeSeconds: number;
  promptOrigin: DrawChainPromptOrigin;
  themeLabel: string;
  seatOrder: string[];
  currentStep: number;
  totalSteps: number;
  stepEndsAt: number | null;
  chains: DrawChainBook[];
  playerInspirations: Record<string, string[]>;
  currentSubmissions: Record<string, DrawChainEntry>;
  showcaseChainIndex: number;
  showcaseEntryIndex: number;
  startedAt: number;
}

export interface DrawChainClientTask {
  chainId: string;
  stepIndex: number;
  kind: DrawChainStepKind;
  previousEntry: DrawChainEntry | null;
  mySubmission: DrawChainEntry | null;
  inspirations: string[];
}

export interface DrawChainChainOutline {
  id: string;
  ownerId: string;
  totalEntries: number;
  revealedCount: number;
}

export interface DrawChainClientState {
  kind: 'draw-chain';
  stage: DrawChainStage;
  roundMode: 'full' | 'quick';
  drawSeconds: number;
  writeSeconds: number;
  promptOrigin: DrawChainPromptOrigin;
  themeLabel: string;
  seatOrder: string[];
  currentStep: number;
  totalSteps: number;
  stepKind: DrawChainStepKind;
  stepEndsAt: number | null;
  submittedPlayerIds: string[];
  myTask: DrawChainClientTask | null;
  showcaseChainIndex: number;
  showcaseEntryIndex: number;
  chainOutline: DrawChainChainOutline[];
  visibleChains: DrawChainBook[];
  awards?: DrawChainAwards;
}

export type DrawChainAction =
  | { type: 'submit-prompt'; payload?: { text?: unknown } }
  | { type: 'submit-drawing'; payload?: { strokes?: unknown } }
  | { type: 'submit-guess'; payload?: { text?: unknown } }
  | { type: 'unsubmit-step'; payload?: unknown }
  | { type: 'force-advance-step'; payload?: unknown }
  | { type: 'timeout-step'; payload?: unknown }
  | { type: 'showcase-next'; payload?: unknown }
  | { type: 'showcase-prev'; payload?: unknown }
  | { type: 'showcase-select-chain'; payload?: { chainIndex?: unknown } }
  | { type: 'finish-showcase'; payload?: unknown }
  | { type: 'toggle-like'; payload?: { chainId?: unknown; stepIndex?: unknown } };

const MAX_STROKES_PER_DRAWING = 60;
const MAX_POINTS_PER_STROKE = 160;
const MAX_TEXT_LENGTH = 36;
const INSPIRATIONS_PER_PLAYER = 3;

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/** 计算第 stepIndex 步的步骤类型：第 0 步写开局短句，奇数步画画，偶数步猜词 */
export function getStepKind(stepIndex: number): DrawChainStepKind {
  if (stepIndex <= 0) return 'prompt';
  return stepIndex % 2 === 1 ? 'draw' : 'guess';
}

/** 根据玩家人数与模式计算总步数 */
export function computeTotalSteps(playerCount: number, roundMode: 'full' | 'quick'): number {
  const safeCount = Math.max(3, playerCount);
  if (roundMode === 'quick') {
    return safeCount <= 4 ? 3 : Math.min(5, safeCount);
  }
  return safeCount;
}

/** 计算座位下标 seatIndex 在第 stepIndex 步处理的传话链下标 */
export function getChainIndexForSeat(
  seatIndex: number,
  stepIndex: number,
  playerCount: number
): number {
  return (((seatIndex - stepIndex) % playerCount) + playerCount) % playerCount;
}

/** 计算传话链 chainIndex 在第 stepIndex 步的作者座位下标 */
export function getSeatIndexForChain(
  chainIndex: number,
  stepIndex: number,
  playerCount: number
): number {
  return (chainIndex + stepIndex) % playerCount;
}

function getStepDurationSeconds(state: DrawChainServerState, stepIndex: number): number {
  const kind = getStepKind(stepIndex);
  return kind === 'draw' ? state.drawSeconds : state.writeSeconds;
}

function parseSeed(
  rawSeed: unknown,
  playerCount: number,
  config: DrawChainConfig
): {
  inspirations: string[];
  promptOrigin: DrawChainPromptOrigin;
  themeLabel: string;
} {
  const needed = Math.max(3, playerCount) * INSPIRATIONS_PER_PLAYER;
  const themes = parseDrawChainThemes(config.theme);
  const fallbackThemeLabel = themes.length > 0 ? themes.join(' / ') : '综合脑洞';

  const pool =
    themes.length > 0
      ? DRAW_CHAIN_BUILTIN_PROMPTS.filter((item) =>
          themes.some((t) => item.theme.includes(t) || t.includes(item.theme))
        )
      : [...DRAW_CHAIN_BUILTIN_PROMPTS];
  const fallbackPool = shuffle(
    (pool.length >= needed ? pool : [...DRAW_CHAIN_BUILTIN_PROMPTS]).map((item) => item.prompt)
  );

  if (rawSeed && typeof rawSeed === 'object') {
    const obj = rawSeed as Record<string, unknown>;
    const rawList = Array.isArray(obj.inspirations)
      ? obj.inspirations
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
      : [];

    const deduped: string[] = [];
    const seen = new Set<string>();
    for (const item of rawList) {
      if (!seen.has(item)) {
        seen.add(item);
        deduped.push(item);
      }
    }
    for (const item of fallbackPool) {
      if (deduped.length >= needed) break;
      if (!seen.has(item)) {
        seen.add(item);
        deduped.push(item);
      }
    }

    const origin =
      obj.promptOrigin === 'ai' || obj.promptOrigin === 'builtin' || obj.promptOrigin === 'ai-fallback'
        ? obj.promptOrigin
        : config.promptSource === 'builtin'
          ? 'builtin'
          : 'ai-fallback';
    const themeLabel =
      typeof obj.themeLabel === 'string' && obj.themeLabel.trim()
        ? obj.themeLabel.trim()
        : fallbackThemeLabel;

    return {
      inspirations: deduped.slice(0, needed),
      promptOrigin: origin,
      themeLabel
    };
  }

  return {
    inspirations: fallbackPool.slice(0, needed),
    promptOrigin: config.promptSource === 'builtin' ? 'builtin' : 'ai-fallback',
    themeLabel: fallbackThemeLabel
  };
}

function sanitizeTextInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim();
}

function sanitizePoints(rawPoints: unknown): Array<[number, number]> | null {
  if (!Array.isArray(rawPoints) || rawPoints.length === 0) return null;
  const cleaned: Array<[number, number]> = [];
  const limit = Math.min(rawPoints.length, MAX_POINTS_PER_STROKE);
  for (let i = 0; i < limit; i += 1) {
    const pt = rawPoints[i];
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    cleaned.push([
      Math.max(0, Math.min(1000, Math.round(x))),
      Math.max(0, Math.min(1000, Math.round(y)))
    ]);
  }
  return cleaned.length > 0 ? cleaned : null;
}

function sanitizeStrokes(rawStrokes: unknown, stepIndex: number): DrawChainStroke[] | null {
  if (!Array.isArray(rawStrokes)) return null;
  const result: DrawChainStroke[] = [];
  const limit = Math.min(rawStrokes.length, MAX_STROKES_PER_DRAWING);
  for (let i = 0; i < limit; i += 1) {
    const item = rawStrokes[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const points = sanitizePoints(obj.points);
    if (!points) continue;

    const rawColor = typeof obj.color === 'string' ? obj.color.trim().toUpperCase() : '#111827';
    const color = ALLOWED_PALETTE_HEX.has(rawColor) ? rawColor : '#111827';
    const rawWidth = Number(obj.width);
    const width = Number.isFinite(rawWidth)
      ? Math.max(2, Math.min(28, Math.round(rawWidth)))
      : 8;
    const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 48) : '';

    result.push({
      id: rawId || `dc-${stepIndex}-${i + 1}`,
      color,
      width,
      points
    });
  }
  return result.length > 0 ? result : null;
}

function buildAutoFallbackEntry(
  state: DrawChainServerState,
  playerId: string,
  stepIndex: number,
  now: number
): DrawChainEntry {
  const kind = getStepKind(stepIndex);
  if (kind === 'prompt') {
    const fallbackPrompt = state.playerInspirations[playerId]?.[0] ?? '一只神秘的动物';
    return {
      stepIndex,
      kind,
      authorId: playerId,
      text: fallbackPrompt,
      timedOut: true,
      submittedAt: now,
      likes: []
    };
  }
  if (kind === 'draw') {
    return {
      stepIndex,
      kind,
      authorId: playerId,
      strokes: [],
      timedOut: true,
      submittedAt: now,
      likes: []
    };
  }
  return {
    stepIndex,
    kind,
    authorId: playerId,
    text: '（超时未猜）',
    timedOut: true,
    submittedAt: now,
    likes: []
  };
}

function commitStepAndAdvance(
  state: DrawChainServerState,
  now: number,
  fillMissing: boolean
): DrawChainServerState {
  const playerCount = state.seatOrder.length;
  const stepIndex = state.currentStep;

  const updatedChains = state.chains.map((chain, chainIdx) => {
    const authorSeatIdx = getSeatIndexForChain(chainIdx, stepIndex, playerCount);
    const authorId = state.seatOrder[authorSeatIdx]!;
    const submitted = state.currentSubmissions[authorId];
    const entry =
      submitted ??
      (fillMissing ? buildAutoFallbackEntry(state, authorId, stepIndex, now) : undefined);

    if (!entry) return chain;
    return {
      ...chain,
      entries: [...chain.entries, entry]
    };
  });

  const nextStep = stepIndex + 1;
  if (nextStep >= state.totalSteps) {
    return {
      ...state,
      stage: 'showcase',
      chains: updatedChains,
      currentSubmissions: {},
      stepEndsAt: null,
      showcaseChainIndex: 0,
      showcaseEntryIndex: 0
    };
  }

  const nextSeconds = getStepDurationSeconds(state, nextStep);
  return {
    ...state,
    stage: 'playing',
    currentStep: nextStep,
    chains: updatedChains,
    currentSubmissions: {},
    stepEndsAt: nextSeconds > 0 ? now + nextSeconds * 1000 : null
  };
}

function computeAwards(state: DrawChainServerState): DrawChainAwards {
  const artistLikes: Record<string, number> = {};
  const writerLikes: Record<string, number> = {};
  const playerLikes: Record<string, number> = {};
  let totalLikes = 0;

  for (const pid of state.seatOrder) {
    artistLikes[pid] = 0;
    writerLikes[pid] = 0;
    playerLikes[pid] = 0;
  }

  for (const chain of state.chains) {
    for (const entry of chain.entries) {
      const count = entry.likes.length;
      if (count <= 0) continue;
      totalLikes += count;
      playerLikes[entry.authorId] = (playerLikes[entry.authorId] ?? 0) + count;
      if (entry.kind === 'draw') {
        artistLikes[entry.authorId] = (artistLikes[entry.authorId] ?? 0) + count;
      } else {
        writerLikes[entry.authorId] = (writerLikes[entry.authorId] ?? 0) + count;
      }
    }
  }

  const maxArtist = Math.max(0, ...Object.values(artistLikes));
  const maxWriter = Math.max(0, ...Object.values(writerLikes));

  return {
    topArtistIds:
      maxArtist > 0 ? state.seatOrder.filter((pid) => (artistLikes[pid] ?? 0) === maxArtist) : [],
    topWriterIds:
      maxWriter > 0 ? state.seatOrder.filter((pid) => (writerLikes[pid] ?? 0) === maxWriter) : [],
    totalLikes,
    playerLikes
  };
}

function findEntryIndexForShowcase(
  chains: DrawChainBook[],
  chainIdx: number,
  entryIdx: number
): boolean {
  const chain = chains[chainIdx];
  if (!chain) return false;
  return entryIdx >= 0 && entryIdx < chain.entries.length;
}

export const drawChainModule: GameModule<
  DrawChainConfig,
  DrawChainServerState,
  DrawChainClientState,
  DrawChainAction
> = {
  meta: {
    id: 'draw-chain',
    name: '传话涂鸦',
    category: 'party',
    tagline: '写一句话传给下家画，再传给下家猜，公屏回放离谱变形记',
    description:
      '每位玩家同时开启一条传话链：先写脑洞短句，再轮流“看句画画”“看画猜词”。所有手机并行创作零等待，最后公屏逐条揭晓全场灵魂涂鸦并点赞评选。',
    minPlayers: 3,
    maxPlayers: 8,
    estimatedMinutes: '10-20 分钟',
    tags: ['画画', '脑洞', '接力', '回放'],
    aiPowered: true,
    status: 'ready'
  },
  configSchema: drawChainConfigSchema,
  defaultConfig: {
    roundMode: 'full',
    drawSeconds: 60,
    writeSeconds: 45,
    promptSource: 'ai',
    theme: ''
  },
  configFields: [
    {
      key: 'roundMode',
      label: '传话长度',
      description: '全员环传每人经手全部链条；快节奏模式 3-5 步必以猜词收尾',
      type: 'select',
      options: [
        { label: '全员环传（经典）', value: 'full' },
        { label: '快节奏（3-5 步）', value: 'quick' }
      ]
    },
    {
      key: 'drawSeconds',
      label: '绘画限时（秒）',
      description: '0 表示不限时，超时将自动提交当前或空白画布',
      type: 'number',
      min: 0,
      max: 180,
      step: 15
    },
    {
      key: 'writeSeconds',
      label: '写句/猜词限时（秒）',
      description: '0 表示不限时，超时将自动用灵感或默认文字补齐',
      type: 'number',
      min: 0,
      max: 120,
      step: 15
    },
    {
      key: 'promptSource',
      label: '灵感来源',
      description: 'AI 实时生成脑洞短句（无 AI 时自动降级内置灵感库）',
      type: 'select',
      options: [
        { label: 'AI 脑洞灵感（推荐）', value: 'ai' },
        { label: '精选内置灵感库', value: 'builtin' }
      ]
    },
    {
      key: 'theme',
      label: '灵感主题（可选）',
      description: '支持选择或输入多个主题；留空则由全部主题随机出题',
      type: 'text',
      placeholder: '例如：动物整活、美食奇遇（留空表示任意主题）',
      maxLength: 80
    }
  ],

  createInitialState({ players, config, now, seed }) {
    const seatOrder = shuffle(players.map((p) => p.id));
    const parsedSeed = parseSeed(seed, seatOrder.length, config);
    const totalSteps = computeTotalSteps(seatOrder.length, config.roundMode);

    const playerInspirations: Record<string, string[]> = {};
    seatOrder.forEach((pid, idx) => {
      const start = idx * INSPIRATIONS_PER_PLAYER;
      playerInspirations[pid] = parsedSeed.inspirations.slice(start, start + INSPIRATIONS_PER_PLAYER);
    });

    const chains: DrawChainBook[] = seatOrder.map((pid, idx) => ({
      id: `chain-${idx + 1}`,
      ownerId: pid,
      entries: []
    }));

    return {
      kind: 'draw-chain',
      stage: 'prompt',
      roundMode: config.roundMode,
      drawSeconds: config.drawSeconds,
      writeSeconds: config.writeSeconds,
      promptOrigin: parsedSeed.promptOrigin,
      themeLabel: parsedSeed.themeLabel,
      seatOrder,
      currentStep: 0,
      totalSteps,
      stepEndsAt: config.writeSeconds > 0 ? now + config.writeSeconds * 1000 : null,
      chains,
      playerInspirations,
      currentSubmissions: {},
      showcaseChainIndex: 0,
      showcaseEntryIndex: 0,
      startedAt: now
    };
  },

  reduce(state, action, context) {
    const { playerId, isAdmin, now } = context;
    const isParticipant = state.seatOrder.includes(playerId);

    switch (action.type) {
      case 'submit-prompt': {
        if (state.stage !== 'prompt' || state.currentStep !== 0) {
          return { state, toast: { level: 'warn', message: '当前不在开局写句阶段' } };
        }
        if (!isParticipant) {
          return { state, toast: { level: 'warn', message: '只有本局参与者可以提交短句' } };
        }
        const text = sanitizeTextInput(action.payload?.text);
        if (!text) {
          return { state, toast: { level: 'warn', message: '请输入一句有画面感的短句' } };
        }
        if (text.length > MAX_TEXT_LENGTH) {
          return {
            state,
            toast: { level: 'warn', message: `短句不能超过 ${MAX_TEXT_LENGTH} 个字` }
          };
        }

        const nextSubmissions: Record<string, DrawChainEntry> = {
          ...state.currentSubmissions,
          [playerId]: {
            stepIndex: 0,
            kind: 'prompt',
            authorId: playerId,
            text,
            submittedAt: now,
            likes: []
          }
        };

        const nextState: DrawChainServerState = {
          ...state,
          currentSubmissions: nextSubmissions
        };

        if (Object.keys(nextSubmissions).length >= state.seatOrder.length) {
          return {
            state: commitStepAndAdvance(nextState, now, false),
            toast: { level: 'success', message: '全员开局短句已就位，开始传话画画！' }
          };
        }

        return { state: nextState };
      }

      case 'submit-drawing': {
        if (state.stage !== 'playing' || getStepKind(state.currentStep) !== 'draw') {
          return { state, toast: { level: 'warn', message: '当前不在画画阶段' } };
        }
        if (!isParticipant) {
          return { state, toast: { level: 'warn', message: '只有本局参与者可以提交画作' } };
        }
        const strokes = sanitizeStrokes(action.payload?.strokes, state.currentStep);
        if (!strokes) {
          return { state, toast: { level: 'warn', message: '请至少画上一笔再提交' } };
        }

        const nextSubmissions: Record<string, DrawChainEntry> = {
          ...state.currentSubmissions,
          [playerId]: {
            stepIndex: state.currentStep,
            kind: 'draw',
            authorId: playerId,
            strokes,
            submittedAt: now,
            likes: []
          }
        };

        const nextState: DrawChainServerState = {
          ...state,
          currentSubmissions: nextSubmissions
        };

        if (Object.keys(nextSubmissions).length >= state.seatOrder.length) {
          const advanced = commitStepAndAdvance(nextState, now, false);
          return {
            state: advanced,
            toast: {
              level: 'success',
              message:
                advanced.stage === 'showcase'
                  ? '全员创作完成，进入公屏回放秀！'
                  : '全员提交完毕，传话进入下一步！'
            }
          };
        }

        return { state: nextState };
      }

      case 'submit-guess': {
        if (state.stage !== 'playing' || getStepKind(state.currentStep) !== 'guess') {
          return { state, toast: { level: 'warn', message: '当前不在看画猜词阶段' } };
        }
        if (!isParticipant) {
          return { state, toast: { level: 'warn', message: '只有本局参与者可以提交猜词' } };
        }
        const text = sanitizeTextInput(action.payload?.text);
        if (!text) {
          return { state, toast: { level: 'warn', message: '请输入你猜出的短句或词语' } };
        }
        if (text.length > MAX_TEXT_LENGTH) {
          return {
            state,
            toast: { level: 'warn', message: `猜词不能超过 ${MAX_TEXT_LENGTH} 个字` }
          };
        }

        const nextSubmissions: Record<string, DrawChainEntry> = {
          ...state.currentSubmissions,
          [playerId]: {
            stepIndex: state.currentStep,
            kind: 'guess',
            authorId: playerId,
            text,
            submittedAt: now,
            likes: []
          }
        };

        const nextState: DrawChainServerState = {
          ...state,
          currentSubmissions: nextSubmissions
        };

        if (Object.keys(nextSubmissions).length >= state.seatOrder.length) {
          const advanced = commitStepAndAdvance(nextState, now, false);
          return {
            state: advanced,
            toast: {
              level: 'success',
              message:
                advanced.stage === 'showcase'
                  ? '全员创作完成，进入公屏回放秀！'
                  : '全员提交完毕，传话进入下一步！'
            }
          };
        }

        return { state: nextState };
      }

      case 'unsubmit-step': {
        if (state.stage !== 'prompt' && state.stage !== 'playing') {
          return { state, toast: { level: 'warn', message: '当前阶段不可撤回' } };
        }
        if (!state.currentSubmissions[playerId]) {
          return { state };
        }
        const rest = { ...state.currentSubmissions };
        delete rest[playerId];
        return {
          state: {
            ...state,
            currentSubmissions: rest
          }
        };
      }

      case 'force-advance-step': {
        if (!isAdmin) {
          return { state, toast: { level: 'warn', message: '只有房主可以提前推进到下一步' } };
        }
        if (state.stage !== 'prompt' && state.stage !== 'playing') {
          return { state, toast: { level: 'warn', message: '当前不在创作阶段' } };
        }
        const advanced = commitStepAndAdvance(state, now, true);
        return {
          state: advanced,
          toast: {
            level: 'info',
            message:
              advanced.stage === 'showcase'
                ? '已提前结束创作，开启公屏回放！'
                : '房主已推进到下一步'
          }
        };
      }

      case 'timeout-step': {
        if (state.stage !== 'prompt' && state.stage !== 'playing') {
          return { state };
        }
        const advanced = commitStepAndAdvance(state, now, true);
        return {
          state: advanced,
          toast: {
            level: 'info',
            message:
              advanced.stage === 'showcase'
                ? '时间到，创作结束并进入公屏回放！'
                : '本步时间到，已自动传向下一位'
          }
        };
      }

      case 'showcase-next': {
        if (!isAdmin) {
          return { state, toast: { level: 'warn', message: '只有房主可以控制公屏回放进度' } };
        }
        if (state.stage !== 'showcase') {
          return { state };
        }
        const currentChain = state.chains[state.showcaseChainIndex];
        if (!currentChain) return { state };

        if (state.showcaseEntryIndex + 1 < currentChain.entries.length) {
          return {
            state: {
              ...state,
              showcaseEntryIndex: state.showcaseEntryIndex + 1
            }
          };
        }

        if (state.showcaseChainIndex + 1 < state.chains.length) {
          return {
            state: {
              ...state,
              showcaseChainIndex: state.showcaseChainIndex + 1,
              showcaseEntryIndex: 0
            }
          };
        }

        return {
          state: {
            ...state,
            stage: 'finished'
          },
          ended: true,
          toast: { level: 'success', message: '全部传话链回放完毕，荣誉榜已揭晓！' }
        };
      }

      case 'showcase-prev': {
        if (!isAdmin) {
          return { state, toast: { level: 'warn', message: '只有房主可以控制公屏回放进度' } };
        }
        if (state.stage !== 'showcase') {
          return { state };
        }
        if (state.showcaseEntryIndex > 0) {
          return {
            state: {
              ...state,
              showcaseEntryIndex: state.showcaseEntryIndex - 1
            }
          };
        }
        if (state.showcaseChainIndex > 0) {
          const prevChainIdx = state.showcaseChainIndex - 1;
          const prevChain = state.chains[prevChainIdx]!;
          return {
            state: {
              ...state,
              showcaseChainIndex: prevChainIdx,
              showcaseEntryIndex: Math.max(0, prevChain.entries.length - 1)
            }
          };
        }
        return { state };
      }

      case 'showcase-select-chain': {
        if (!isAdmin) {
          return { state, toast: { level: 'warn', message: '只有房主可以切换展示的传话链' } };
        }
        if (state.stage !== 'showcase') {
          return { state };
        }
        const idx = Number(action.payload?.chainIndex);
        if (!Number.isInteger(idx) || idx < 0 || idx >= state.chains.length) {
          return { state };
        }
        const targetChain = state.chains[idx]!;
        return {
          state: {
            ...state,
            showcaseChainIndex: idx,
            showcaseEntryIndex: Math.max(0, targetChain.entries.length - 1)
          }
        };
      }

      case 'finish-showcase': {
        if (!isAdmin) {
          return { state, toast: { level: 'warn', message: '只有房主可以结束回放并结算' } };
        }
        if (state.stage !== 'showcase') {
          return { state };
        }
        return {
          state: {
            ...state,
            stage: 'finished',
            showcaseChainIndex: Math.max(0, state.chains.length - 1),
            showcaseEntryIndex: Math.max(
              0,
              (state.chains[state.chains.length - 1]?.entries.length ?? 1) - 1
            )
          },
          ended: true,
          toast: { level: 'success', message: '已全部解锁并完成本局结算！' }
        };
      }

      case 'toggle-like': {
        if (state.stage !== 'showcase' && state.stage !== 'finished') {
          return { state, toast: { level: 'warn', message: '回放阶段才可点赞' } };
        }
        const chainId = typeof action.payload?.chainId === 'string' ? action.payload.chainId : '';
        const stepIndex = Number(action.payload?.stepIndex);
        const chainIdx = state.chains.findIndex((c) => c.id === chainId);
        if (chainIdx < 0 || !Number.isInteger(stepIndex)) {
          return { state };
        }
        if (state.stage === 'showcase') {
          if (
            chainIdx > state.showcaseChainIndex ||
            (chainIdx === state.showcaseChainIndex && stepIndex > state.showcaseEntryIndex)
          ) {
            return { state, toast: { level: 'warn', message: '该条目尚未揭晓' } };
          }
        }
        if (!findEntryIndexForShowcase(state.chains, chainIdx, stepIndex)) {
          return { state };
        }

        const updatedChains = state.chains.map((chain, cIdx) => {
          if (cIdx !== chainIdx) return chain;
          return {
            ...chain,
            entries: chain.entries.map((entry) => {
              if (entry.stepIndex !== stepIndex) return entry;
              const alreadyLiked = entry.likes.includes(playerId);
              return {
                ...entry,
                likes: alreadyLiked
                  ? entry.likes.filter((id) => id !== playerId)
                  : [...entry.likes, playerId]
              };
            })
          };
        });

        return {
          state: {
            ...state,
            chains: updatedChains
          }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const stepKind = getStepKind(state.currentStep);
    const submittedPlayerIds = Object.keys(state.currentSubmissions);

    let myTask: DrawChainClientTask | null = null;
    if (state.stage === 'prompt' || state.stage === 'playing') {
      const seatIndex = state.seatOrder.indexOf(playerId);
      if (seatIndex >= 0) {
        const chainIdx = getChainIndexForSeat(seatIndex, state.currentStep, state.seatOrder.length);
        const targetChain = state.chains[chainIdx];
        if (targetChain) {
          const previousEntry =
            state.currentStep > 0 ? targetChain.entries[state.currentStep - 1] ?? null : null;
          myTask = {
            chainId: targetChain.id,
            stepIndex: state.currentStep,
            kind: stepKind,
            previousEntry,
            mySubmission: state.currentSubmissions[playerId] ?? null,
            inspirations:
              state.currentStep === 0 ? state.playerInspirations[playerId] ?? [] : []
          };
        }
      }
    }

    const chainOutline: DrawChainChainOutline[] = state.chains.map((chain, idx) => {
      let revealedCount = 0;
      if (state.stage === 'finished') {
        revealedCount = chain.entries.length;
      } else if (state.stage === 'showcase') {
        if (idx < state.showcaseChainIndex) {
          revealedCount = chain.entries.length;
        } else if (idx === state.showcaseChainIndex) {
          revealedCount = Math.min(chain.entries.length, state.showcaseEntryIndex + 1);
        }
      }
      return {
        id: chain.id,
        ownerId: chain.ownerId,
        totalEntries: chain.entries.length,
        revealedCount
      };
    });

    let visibleChains: DrawChainBook[] = [];
    if (state.stage === 'showcase') {
      visibleChains = state.chains
        .slice(0, state.showcaseChainIndex + 1)
        .map((chain, idx) =>
          idx === state.showcaseChainIndex
            ? { ...chain, entries: chain.entries.slice(0, state.showcaseEntryIndex + 1) }
            : chain
        );
    } else if (state.stage === 'finished') {
      visibleChains = state.chains;
    }

    return {
      kind: 'draw-chain',
      stage: state.stage,
      roundMode: state.roundMode,
      drawSeconds: state.drawSeconds,
      writeSeconds: state.writeSeconds,
      promptOrigin: state.promptOrigin,
      themeLabel: state.themeLabel,
      seatOrder: state.seatOrder,
      currentStep: state.currentStep,
      totalSteps: state.totalSteps,
      stepKind,
      stepEndsAt: state.stepEndsAt,
      submittedPlayerIds,
      myTask,
      showcaseChainIndex: state.showcaseChainIndex,
      showcaseEntryIndex: state.showcaseEntryIndex,
      chainOutline,
      visibleChains,
      awards: state.stage === 'finished' ? computeAwards(state) : undefined
    };
  },

  extractRecordSummary(state, players) {
    if (state.stage !== 'finished') {
      return null;
    }

    const playerNameMap = new Map(players.map((p) => [p.id, p.name]));
    const awards = computeAwards(state);
    const maxLikes = Math.max(0, ...Object.values(awards.playerLikes));

    const chainHighlights = state.chains.map((chain) => {
      const startText = chain.entries[0]?.text ?? '（未填写）';
      const lastTextEntry = [...chain.entries].reverse().find((e) => typeof e.text === 'string');
      const endText = lastTextEntry?.text ?? startText;
      return {
        chainId: chain.id,
        ownerName: playerNameMap.get(chain.ownerId) ?? '未知玩家',
        startText,
        endText,
        steps: chain.entries.length
      };
    });

    let winnerSummary = '全员共创 · 欢乐落幕';
    if (awards.topArtistIds.length > 0) {
      const names = awards.topArtistIds.map((id) => playerNameMap.get(id) ?? '未知玩家').join('、');
      winnerSummary = `灵魂画手：${names}`;
    } else if (awards.topWriterIds.length > 0) {
      const names = awards.topWriterIds.map((id) => playerNameMap.get(id) ?? '未知玩家').join('、');
      winnerSummary = `脑洞文案王：${names}`;
    }

    const firstChain = chainHighlights[0];
    const topicSummary = firstChain
      ? `传话变形：「${firstChain.startText}」→「${firstChain.endText}」等 ${state.chains.length} 条链`
      : `共 ${state.chains.length} 条传话链`;

    const playerRows = players.map((p) => {
      const likes = awards.playerLikes[p.id] ?? 0;
      const isTopArtist = awards.topArtistIds.includes(p.id);
      const isTopWriter = awards.topWriterIds.includes(p.id);
      const isWinner = maxLikes > 0 ? likes === maxLikes : true;
      const roleLabel = isTopArtist
        ? '灵魂画手'
        : isTopWriter
          ? '脑洞文案王'
          : '传话画手';

      return {
        playerSeatId: p.id,
        roleLabel,
        score: likes > 0 ? likes : 1,
        isWinner,
        detail: {
          likes,
          isTopArtist,
          isTopWriter
        }
      };
    });

    return {
      winnerSummary,
      topicSummary,
      result: {
        roundMode: state.roundMode,
        themeLabel: state.themeLabel,
        promptOrigin: state.promptOrigin,
        totalSteps: state.totalSteps,
        totalLikes: awards.totalLikes,
        topArtistNames: awards.topArtistIds.map((id) => playerNameMap.get(id) ?? '未知玩家'),
        topWriterNames: awards.topWriterIds.map((id) => playerNameMap.get(id) ?? '未知玩家'),
        chainHighlights
      },
      players: playerRows
    };
  }
};
