import type { GameModule } from '@xigames/shared';
import { z } from 'zod';

export const FAKE_ARTIST_CATEGORY_PRESETS = [
  '酒局夜生活',
  '成年人梗',
  '动物',
  '美食',
  '日常物品',
  '人物角色',
  '建筑地标',
  '交通工具',
  '自然植物',
  '运动娱乐'
] as const;

const FAKE_ARTIST_ANY_TOKENS = new Set([
  '任意',
  '任意大类',
  '任意类型',
  '任意主题',
  '不限',
  '不限大类',
  '不限类型',
  '不限主题',
  '全部',
  '全部大类',
  '全部类型',
  '随机',
  '随机大类'
]);

/** 将大类输入拆分为去重后的有效大类列表；空数组表示任意大类 */
export function parseFakeArtistCategories(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const tokens = trimmed
    .split(/[、,，/|+;\s]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !FAKE_ARTIST_ANY_TOKENS.has(part));
  return Array.from(new Set(tokens));
}

export interface FakeArtistPaletteColor {
  hex: string;
  name: string;
}

export const FAKE_ARTIST_PALETTE: readonly FakeArtistPaletteColor[] = [
  { hex: '#FF3B6B', name: '霓虹粉' },
  { hex: '#00C2FF', name: '电光蓝' },
  { hex: '#22C55E', name: '荧光绿' },
  { hex: '#F59E0B', name: '琥珀橙' },
  { hex: '#A855F7', name: '紫罗兰' },
  { hex: '#EF4444', name: '朱砂红' },
  { hex: '#14B8A6', name: '青碧色' },
  { hex: '#EC4899', name: '玫红色' }
] as const;

export type FakeArtistMode = 'classic' | 'similar-word';
export type FakeArtistTurnOrderMode = 'snake' | 'fixed';
export type FakeArtistStage = 'drawing' | 'voting' | 'fake-guess' | 'finished';
export type FakeArtistWinner = 'artists' | 'fake';
export type FakeArtistWordOrigin = 'ai' | 'builtin' | 'ai-fallback' | 'custom';
export type FakeArtistRole = 'artist' | 'fake' | 'unknown';
export type FakeArtistGuessJudge = 'exact' | 'ai' | 'manual';

export const fakeArtistConfigSchema = z.object({
  mode: z.enum(['classic', 'similar-word']).default('classic'),
  rounds: z.number().int().min(1).max(3).default(2),
  turnSeconds: z.number().int().min(0).max(90).default(60),
  turnOrderMode: z.enum(['snake', 'fixed']).default('snake'),
  avoidFirstFake: z.union([z.enum(['auto', 'always', 'off']), z.boolean()]).default('auto'),
  inkLimit: z.number().int().min(0).max(3000).default(0),
  allowFakeGuess: z.boolean().default(true),
  category: z.string().trim().max(80).default(''),
  customWord: z.string().trim().max(24).default(''),
  customFakeWord: z.string().trim().max(24).default('')
});

export type FakeArtistConfig = z.infer<typeof fakeArtistConfigSchema>;

export interface FakeArtistStroke {
  id: string;
  round: number;
  turnIndex: number;
  playerId: string;
  color: string;
  width: number;
  points: Array<[number, number]>;
  createdAt: number;
}

export interface FakeArtistVoteSummary {
  votes: Record<string, string>;
  tallies: Record<string, number>;
  topPlayerIds: string[];
  caughtFakePlayerId: string | null;
}

export interface FakeArtistFakeGuess {
  guess: string;
  correct: boolean;
  judgedBy?: FakeArtistGuessJudge;
  feedback?: string;
}

export interface FakeArtistPendingGuess {
  guess: string;
  aiVerdict: boolean | null;
  aiFeedback?: string;
}

export interface FakeArtistInitSeed {
  word: string;
  category: string;
  fakeWord?: string | null;
  wordOrigin?: FakeArtistWordOrigin;
}

export interface FakeArtistServerState {
  kind: 'fake-artist';
  stage: FakeArtistStage;
  mode: FakeArtistMode;
  turnOrderMode: FakeArtistTurnOrderMode;
  inkLimit: number;
  totalRounds: number;
  turnSeconds: number;
  allowFakeGuess: boolean;
  category: string;
  wordOrigin: FakeArtistWordOrigin;
  secretWord: string;
  fakeWord: string | null;
  fakePlayerId: string;
  turnOrder: string[];
  playerColors: Record<string, FakeArtistPaletteColor>;
  currentRound: number;
  currentTurnIndex: number;
  turnEndsAt: number | null;
  strokes: FakeArtistStroke[];
  votes: Record<string, string>;
  voteSummary: FakeArtistVoteSummary | null;
  pendingFakeGuess: FakeArtistPendingGuess | null;
  fakeGuess: FakeArtistFakeGuess | null;
  winner: FakeArtistWinner | null;
  winReason: string | null;
  startedAt: number;
}

export interface FakeArtistClientState {
  kind: 'fake-artist';
  stage: FakeArtistStage;
  mode: FakeArtistMode;
  turnOrderMode: FakeArtistTurnOrderMode;
  inkLimit: number;
  totalRounds: number;
  turnSeconds: number;
  allowFakeGuess: boolean;
  category: string;
  wordOrigin: FakeArtistWordOrigin;
  myRole: FakeArtistRole;
  myWord: string | null;
  turnOrder: string[];
  roundTurnOrder: string[];
  playerColors: Record<string, FakeArtistPaletteColor>;
  currentRound: number;
  currentTurnIndex: number;
  currentDrawerId: string | null;
  turnEndsAt: number | null;
  strokes: FakeArtistStroke[];
  votedPlayerIds: string[];
  myVoteTargetId: string | null;
  caughtFakePlayerId: string | null;
  voteSummary: FakeArtistVoteSummary | null;
  pendingFakeGuess: FakeArtistPendingGuess | null;
  revealedSummary?: {
    mode: FakeArtistMode;
    secretWord: string;
    fakeWord: string | null;
    fakePlayerId: string;
    voteSummary: FakeArtistVoteSummary;
    fakeGuess: FakeArtistFakeGuess | null;
    winner: FakeArtistWinner;
    winReason: string;
  };
}

export type FakeArtistAction =
  | {
      type: 'submit-stroke';
      payload?: {
        points?: unknown;
        width?: unknown;
        expectedRound?: unknown;
        expectedTurnIndex?: unknown;
      };
    }
  | { type: 'skip-turn'; payload?: unknown }
  | { type: 'timeout-turn'; payload?: unknown }
  | { type: 'submit-vote'; payload?: { targetPlayerId?: unknown } }
  | { type: 'finalize-voting'; payload?: unknown }
  | { type: 'submit-fake-guess'; payload?: { guess?: unknown } }
  | {
      type: 'apply-fake-guess-result';
      payload?: {
        guess?: unknown;
        correct?: unknown;
        judgedBy?: unknown;
        feedback?: unknown;
        requireManualConfirm?: unknown;
      };
    }
  | { type: 'judge-fake-guess'; payload?: { accepted?: unknown } }
  | { type: 'skip-fake-guess'; payload?: unknown };

export interface FakeArtistSimilarPair {
  category: string;
  word: string;
  fakeWord: string;
}

export const FAKE_ARTIST_BUILTIN_SIMILAR_PAIRS: readonly FakeArtistSimilarPair[] = [
  { category: '动物', word: '长颈鹿', fakeWord: '斑马' },
  { category: '动物', word: '企鹅', fakeWord: '猫头鹰' },
  { category: '动物', word: '章鱼', fakeWord: '水母' },
  { category: '动物', word: '熊猫', fakeWord: '考拉' },
  { category: '美食', word: '火锅', fakeWord: '麻辣烫' },
  { category: '美食', word: '汉堡', fakeWord: '三明治' },
  { category: '美食', word: '寿司', fakeWord: '饭团' },
  { category: '美食', word: '冰淇淋', fakeWord: '蛋糕' },
  { category: '日常物品', word: '雨伞', fakeWord: '蘑菇' },
  { category: '日常物品', word: '台灯', fakeWord: '路灯' },
  { category: '日常物品', word: '眼镜', fakeWord: '望远镜' },
  { category: '日常物品', word: '吉他', fakeWord: '小提琴' },
  { category: '交通工具', word: '热气球', fakeWord: '飞艇' },
  { category: '交通工具', word: '潜水艇', fakeWord: '鲸鱼' },
  { category: '交通工具', word: '摩托车', fakeWord: '自行车' },
  { category: '建筑地标', word: '金字塔', fakeWord: '帐篷' },
  { category: '建筑地标', word: '埃菲尔铁塔', fakeWord: '信号塔' },
  { category: '建筑地标', word: '灯塔', fakeWord: '火箭' },
  { category: '自然植物', word: '向日葵', fakeWord: '蒲公英' },
  { category: '自然植物', word: '仙人掌', fakeWord: '圣诞树' },
  { category: '人物角色', word: '奥特曼', fakeWord: '钢铁侠' },
  { category: '人物角色', word: '圣诞老人', fakeWord: '魔法师' },
  { category: '运动娱乐', word: '滑板', fakeWord: '冲浪板' },
  { category: '运动娱乐', word: '篮球', fakeWord: '足球' },
  { category: '酒局夜生活', word: '啤酒瓶', fakeWord: '红酒瓶' },
  { category: '酒局夜生活', word: '高脚杯', fakeWord: '扎啤杯' },
  { category: '酒局夜生活', word: '骰子', fakeWord: '麻将' },
  { category: '酒局夜生活', word: '打火机', fakeWord: '口红' },
  { category: '酒局夜生活', word: '烤串', fakeWord: '冰糖葫芦' },
  { category: '成年人梗', word: '避孕套', fakeWord: '气球' },
  { category: '成年人梗', word: '验孕棒', fakeWord: '体温计' },
  { category: '成年人梗', word: '搓衣板', fakeWord: '键盘' },
  { category: '成年人梗', word: '比基尼', fakeWord: '内衣' },
  { category: '成年人梗', word: '结婚证', fakeWord: '房产证' },
  { category: '成年人梗', word: '手铐', fakeWord: '墨镜' },
  { category: '成年人梗', word: '高跟鞋', fakeWord: '丝袜' }
] as const;

const FALLBACK_WORDS: FakeArtistInitSeed[] = [
  { category: '酒局夜生活', word: '啤酒瓶', wordOrigin: 'builtin' },
  { category: '成年人梗', word: '避孕套', wordOrigin: 'builtin' },
  { category: '成年人梗', word: '搓衣板', wordOrigin: 'builtin' },
  { category: '动物', word: '长颈鹿', wordOrigin: 'builtin' },
  { category: '美食', word: '火锅', wordOrigin: 'builtin' },
  { category: '日常物品', word: '雨伞', wordOrigin: 'builtin' }
];

export function pickFallbackSimilarPair(
  categoryRaw: string,
  excludeWords?: Set<string>
): FakeArtistSimilarPair {
  const parsed = parseFakeArtistCategories(categoryRaw);
  const exclude = excludeWords ?? new Set<string>();
  const notExcluded = FAKE_ARTIST_BUILTIN_SIMILAR_PAIRS.filter(
    (item) => !exclude.has(item.word) && !exclude.has(item.fakeWord)
  );
  const pool = notExcluded.length > 0 ? notExcluded : [...FAKE_ARTIST_BUILTIN_SIMILAR_PAIRS];

  if (parsed.length > 0) {
    const matched = pool.filter((item) =>
      parsed.some((c) => item.category.includes(c) || c.includes(item.category))
    );
    if (matched.length > 0) {
      return matched[Math.floor(Math.random() * matched.length)]!;
    }
  }
  return pool[Math.floor(Math.random() * pool.length)]!;
}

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

export function normalizeFakeArtistGuess(text: string): string {
  const compact = text.toLowerCase().replace(/\s+/gu, '');
  // 纯符号也可以是自定义题目，不能把不同图案都判为同一个空答案
  return compact.replace(/[\p{P}\p{S}]+/gu, '') || compact;
}

export function getFakeArtistRoundTurnOrder(
  turnOrder: string[],
  round: number,
  turnOrderMode: FakeArtistTurnOrderMode
): string[] {
  if (turnOrderMode === 'snake' && round % 2 === 0) {
    return [...turnOrder].reverse();
  }
  return turnOrder;
}

export function computeStrokeLength(points: Array<[number, number]>): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    total += Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
  }
  return total;
}

export function clipPointsToInkLimit(
  points: Array<[number, number]>,
  inkLimit: number
): Array<[number, number]> {
  if (inkLimit <= 0 || points.length <= 1) return points;
  const maxLen = inkLimit * 1.08;
  const result: Array<[number, number]> = [points[0]!];
  let used = 0;

  for (let i = 1; i < points.length; i += 1) {
    const prev = result[result.length - 1]!;
    const curr = points[i]!;
    const segLen = Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
    if (used + segLen <= maxLen) {
      result.push(curr);
      used += segLen;
    } else {
      const remain = Math.max(0, maxLen - used);
      if (segLen > 0 && remain > 1) {
        const ratio = remain / segLen;
        result.push([
          Math.min(1000, Math.max(0, Math.round(prev[0] + (curr[0] - prev[0]) * ratio))),
          Math.min(1000, Math.max(0, Math.round(prev[1] + (curr[1] - prev[1]) * ratio)))
        ]);
      }
      break;
    }
  }
  return result;
}

function compactStrokePoints(
  points: Array<[number, number]>,
  maxPoints = 48
): Array<[number, number]> {
  if (points.length <= maxPoints) return points;
  const result: Array<[number, number]> = [points[0]!];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i += 1) {
    const pt = points[Math.round(i * step)];
    if (pt) result.push(pt);
  }
  result.push(points[points.length - 1]!);
  return result;
}

function parseSeed(seed: unknown): FakeArtistInitSeed | null {
  if (!seed || typeof seed !== 'object') return null;
  const s = seed as Partial<FakeArtistInitSeed>;
  if (
    typeof s.word === 'string' &&
    s.word.trim() &&
    typeof s.category === 'string' &&
    s.category.trim()
  ) {
    const fakeWord = typeof s.fakeWord === 'string' && s.fakeWord.trim() ? s.fakeWord.trim() : null;
    return {
      word: s.word.trim(),
      category: s.category.trim(),
      fakeWord,
      wordOrigin:
        s.wordOrigin === 'ai' ||
        s.wordOrigin === 'builtin' ||
        s.wordOrigin === 'ai-fallback' ||
        s.wordOrigin === 'custom'
          ? s.wordOrigin
          : 'builtin'
    };
  }
  return null;
}

function pickFallbackSeed(categoryRaw: string, mode: FakeArtistMode): FakeArtistInitSeed {
  if (mode === 'similar-word') {
    const pair = pickFallbackSimilarPair(categoryRaw);
    return {
      category: pair.category,
      word: pair.word,
      fakeWord: pair.fakeWord,
      wordOrigin: 'builtin'
    };
  }
  const parsed = parseFakeArtistCategories(categoryRaw);
  if (parsed.length > 0) {
    const matched = FALLBACK_WORDS.filter((item) =>
      parsed.some((c) => item.category.includes(c) || c.includes(item.category))
    );
    if (matched.length > 0) {
      return matched[Math.floor(Math.random() * matched.length)]!;
    }
  }
  return FALLBACK_WORDS[Math.floor(Math.random() * FALLBACK_WORDS.length)]!;
}

function getCurrentDrawerId(state: FakeArtistServerState): string | null {
  if (state.stage !== 'drawing') return null;
  const roundOrder = getFakeArtistRoundTurnOrder(
    state.turnOrder,
    state.currentRound,
    state.turnOrderMode
  );
  return roundOrder[state.currentTurnIndex] ?? null;
}

function advanceDrawingTurn(
  state: FakeArtistServerState,
  nextStrokes: FakeArtistStroke[],
  now: number,
  toast?: { level: 'info' | 'warn' | 'error' | 'success'; message: string }
): {
  state: FakeArtistServerState;
  toast?: { level: 'info' | 'warn' | 'error' | 'success'; message: string };
} {
  const nextTurnIndex = state.currentTurnIndex + 1;
  if (nextTurnIndex < state.turnOrder.length) {
    return {
      state: {
        ...state,
        strokes: nextStrokes,
        currentTurnIndex: nextTurnIndex,
        turnEndsAt: state.turnSeconds > 0 ? now + state.turnSeconds * 1000 : null
      },
      toast
    };
  }

  const nextRound = state.currentRound + 1;
  if (nextRound <= state.totalRounds) {
    const snakeHint =
      state.turnOrderMode === 'snake' && nextRound % 2 === 0 ? '（本轮倒序作画）' : '';
    return {
      state: {
        ...state,
        strokes: nextStrokes,
        currentRound: nextRound,
        currentTurnIndex: 0,
        turnEndsAt: state.turnSeconds > 0 ? now + state.turnSeconds * 1000 : null
      },
      toast: toast ?? { level: 'info', message: `第 ${nextRound} 轮作画开始${snakeHint}` }
    };
  }

  return {
    state: {
      ...state,
      strokes: nextStrokes,
      stage: 'voting',
      turnEndsAt: null
    },
    toast: { level: 'info', message: '全部笔画绘制完成，开始投票抓出卧底！' }
  };
}

function resolveVoting(state: FakeArtistServerState): {
  state: FakeArtistServerState;
  ended: boolean;
  toast: { level: 'info' | 'warn' | 'error' | 'success'; message: string };
} {
  const tallies: Record<string, number> = {};
  for (const pid of state.turnOrder) {
    tallies[pid] = 0;
  }
  for (const targetId of Object.values(state.votes)) {
    if (Object.prototype.hasOwnProperty.call(tallies, targetId)) {
      tallies[targetId] = (tallies[targetId] ?? 0) + 1;
    }
  }

  let maxVotes = 0;
  for (const count of Object.values(tallies)) {
    if (count > maxVotes) {
      maxVotes = count;
    }
  }

  const topPlayerIds =
    maxVotes > 0
      ? Object.entries(tallies)
          .filter(([, count]) => count === maxVotes)
          .map(([pid]) => pid)
      : [];

  const caughtFake = maxVotes > 0 && topPlayerIds.includes(state.fakePlayerId);
  const voteSummary: FakeArtistVoteSummary = {
    votes: { ...state.votes },
    tallies,
    topPlayerIds,
    caughtFakePlayerId: caughtFake ? state.fakePlayerId : null
  };

  if (caughtFake) {
    if (state.allowFakeGuess) {
      return {
        state: {
          ...state,
          stage: 'fake-guess',
          voteSummary,
          pendingFakeGuess: null
        },
        ended: false,
        toast: { level: 'warn', message: '卧底已被揪出，等待卧底最后反猜题目！' }
      };
    }

    return {
      state: {
        ...state,
        stage: 'finished',
        voteSummary,
        pendingFakeGuess: null,
        winner: 'artists',
        winReason: `卧底被成功投出（主题：${state.secretWord}），画家阵营获胜！`
      },
      ended: true,
      toast: { level: 'success', message: '卧底被揪出，画家阵营获胜！' }
    };
  }

  return {
    state: {
      ...state,
      stage: 'finished',
      voteSummary,
      pendingFakeGuess: null,
      winner: 'fake',
      winReason:
        maxVotes === 0
          ? `无人有效投票，卧底成功潜伏（主题：${state.secretWord}）！`
          : `大家未能投中卧底，卧底混水摸鱼获胜（主题：${state.secretWord}）！`
    },
    ended: true,
    toast: { level: 'warn', message: '未能揪出卧底，卧底阵营获胜！' }
  };
}

function finalizeFakeGuess(
  state: FakeArtistServerState,
  guess: string,
  correct: boolean,
  judgedBy: FakeArtistGuessJudge,
  feedback?: string
) {
  const judgeNote =
    judgedBy === 'ai' ? '（AI 语义裁判判定）' : judgedBy === 'manual' ? '（房主裁定）' : '';
  return {
    state: {
      ...state,
      stage: 'finished' as const,
      pendingFakeGuess: null,
      fakeGuess: {
        guess,
        correct,
        judgedBy,
        ...(feedback ? { feedback } : {})
      },
      winner: (correct ? 'fake' : 'artists') as FakeArtistWinner,
      winReason: correct
        ? `卧底虽被揪出，但精准猜中主题「${state.secretWord}」${judgeNote}，绝地翻盘！`
        : `卧底被揪出且反猜「${guess}」未中${judgeNote}（主题：${state.secretWord}），画家阵营获胜！`
    },
    ended: true,
    toast: {
      level: (correct ? 'warn' : 'success') as 'warn' | 'success',
      message: correct ? '卧底反猜命中，卧底逆袭获胜！' : '卧底反猜未中，画家阵营获胜！'
    }
  };
}

function sanitizePoints(rawPoints: unknown): Array<[number, number]> | null {
  if (!Array.isArray(rawPoints) || rawPoints.length < 1 || rawPoints.length > 240) {
    return null;
  }
  const normalized: Array<[number, number]> = [];
  for (const pt of rawPoints) {
    if (!Array.isArray(pt) || pt.length !== 2) return null;
    const x = pt[0];
    const y = pt[1];
    if (
      typeof x !== 'number' ||
      typeof y !== 'number' ||
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return null;
    }
    normalized.push([
      Math.min(1000, Math.max(0, Math.round(x))),
      Math.min(1000, Math.max(0, Math.round(y)))
    ]);
  }
  return normalized;
}

export const fakeArtistModule: GameModule<
  FakeArtistConfig,
  FakeArtistServerState,
  FakeArtistClientState,
  FakeArtistAction
> = {
  meta: {
    id: 'fake-artist',
    name: '卧底画画',
    category: 'party',
    tagline: '共享画布每人一笔接力，支持经典白板与相近词卧底双模式',
    description:
      '全员用专属荧光色轮流在同一画布上各画一笔（支持蛇形顺位与单笔墨水限制），可选经典白板卧底或相近词卧底模式，画完投票揪出卧底，卧底被投出还可触发 AI/人工语义反猜绝地翻盘',
    minPlayers: 4,
    maxPlayers: 8,
    estimatedMinutes: '5-10 分钟',
    tags: ['灵魂画手', '相近词卧底', '推理抓鬼'],
    aiPowered: true,
    status: 'ready'
  },

  configSchema: fakeArtistConfigSchema,

  defaultConfig: {
    mode: 'classic',
    rounds: 2,
    turnSeconds: 60,
    turnOrderMode: 'snake',
    avoidFirstFake: 'auto',
    inkLimit: 0,
    allowFakeGuess: true,
    category: '',
    customWord: '',
    customFakeWord: ''
  },

  configFields: [
    {
      key: 'mode',
      label: '词牌模式',
      description: '经典白板：卧底仅知大类；相近词卧底：卧底拿到强混淆相近词，开局不自知身份',
      type: 'select',
      options: [
        { label: '经典白板卧底', value: 'classic' },
        { label: '相近词卧底', value: 'similar-word' }
      ]
    },
    {
      key: 'rounds',
      label: '作画轮数',
      description: '每位玩家在每轮中只能连续落笔一次',
      type: 'number',
      min: 1,
      max: 3
    },
    {
      key: 'turnSeconds',
      label: '单笔限时（秒）',
      description: '每名玩家落笔倒计时，设为 0 则不限时',
      type: 'number',
      min: 0,
      max: 90,
      step: 5
    },
    {
      key: 'turnOrderMode',
      label: '多轮顺位',
      description: '蛇形顺位会在偶数轮倒序作画，平衡首尾顺位信息差',
      type: 'select',
      options: [
        { label: '蛇形轮换（推荐）', value: 'snake' },
        { label: '每轮固定顺序', value: 'fixed' }
      ]
    },
    {
      key: 'avoidFirstFake',
      label: '首位保护',
      description:
        '自动按实际词牌生效：经典白板（含回退）首位不会是卧底，相近词所有顺位等概率。手动选择始终保护或关闭，优先于自动规则',
      type: 'select',
      options: [
        { label: '自动', value: 'auto' },
        { label: '始终保护', value: 'always' },
        { label: '关闭', value: 'off' }
      ]
    },
    {
      key: 'inkLimit',
      label: '单笔墨水上限',
      description: '限制每笔最大绘制长度（画布宽 1000），设为 0 则不限；推荐 1200 防一笔画完',
      type: 'number',
      min: 0,
      max: 3000,
      step: 200
    },
    {
      key: 'allowFakeGuess',
      label: '允许卧底反猜',
      description: '卧底被投出时有 1 次机会反猜平民主题绝地翻盘（支持 AI 语义裁判与房主裁定）',
      type: 'boolean'
    },
    {
      key: 'category',
      label: '大类偏好',
      description:
        '留空为任意大类随机出题；可点选多个内置大类或输入自定义关键词（逗号/顿号/空格分隔）',
      type: 'text',
      placeholder: '例如：酒局夜生活、成年人梗、美食',
      maxLength: 80
    },
    {
      key: 'customWord',
      label: '自定义平民词（可选）',
      description: '填写后本局直接使用该词出题，适合熟人梗、朋友昵称等私房玩法',
      type: 'text',
      placeholder: '留空则由词库/AI 自动出题',
      maxLength: 24
    },
    {
      key: 'customFakeWord',
      label: '自定义卧底词（可选）',
      description: '仅在“相近词卧底”且填写自定义平民词时生效，作为卧底拿到的混淆词',
      type: 'text',
      placeholder: '例如平民填火锅，卧底填麻辣烫',
      maxLength: 24
    }
  ],

  createInitialState({ players, config, now, seed }) {
    const parsedConfig = fakeArtistConfigSchema.parse(config ?? {});
    const resolvedSeed =
      parseSeed(seed) ?? pickFallbackSeed(parsedConfig.category, parsedConfig.mode);

    // 决定最终生效的模式：若为相近词模式但 seed 未提供有效且不同的 fakeWord，则回退经典模式
    const normalizedSecret = normalizeFakeArtistGuess(resolvedSeed.word);
    const validFakeWord =
      parsedConfig.mode === 'similar-word' &&
      resolvedSeed.fakeWord &&
      normalizeFakeArtistGuess(resolvedSeed.fakeWord) !== normalizedSecret
        ? resolvedSeed.fakeWord
        : null;
    const effectiveMode: FakeArtistMode =
      parsedConfig.mode === 'similar-word' && validFakeWord ? 'similar-word' : 'classic';

    const turnOrder = shuffle(players.map((p) => p.id));
    const policy = parsedConfig.avoidFirstFake;
    const protectFirst =
      policy === true || policy === 'always' || (policy === 'auto' && effectiveMode === 'classic');
    const fakeIndex =
      protectFirst && turnOrder.length >= 2
        ? 1 + Math.floor(Math.random() * (turnOrder.length - 1))
        : Math.floor(Math.random() * Math.max(1, turnOrder.length));
    const fakePlayerId = turnOrder[fakeIndex] ?? players[0]?.id ?? '';

    const playerColors: Record<string, FakeArtistPaletteColor> = {};
    turnOrder.forEach((pid, idx) => {
      playerColors[pid] = FAKE_ARTIST_PALETTE[idx % FAKE_ARTIST_PALETTE.length]!;
    });

    return {
      kind: 'fake-artist',
      stage: 'drawing',
      mode: effectiveMode,
      turnOrderMode: parsedConfig.turnOrderMode,
      inkLimit: parsedConfig.inkLimit,
      totalRounds: parsedConfig.rounds,
      turnSeconds: parsedConfig.turnSeconds,
      allowFakeGuess: parsedConfig.allowFakeGuess,
      category: resolvedSeed.category,
      wordOrigin: resolvedSeed.wordOrigin ?? 'builtin',
      secretWord: resolvedSeed.word,
      fakeWord: validFakeWord,
      fakePlayerId,
      turnOrder,
      playerColors,
      currentRound: 1,
      currentTurnIndex: 0,
      turnEndsAt: parsedConfig.turnSeconds > 0 ? now + parsedConfig.turnSeconds * 1000 : null,
      strokes: [],
      votes: {},
      voteSummary: null,
      pendingFakeGuess: null,
      fakeGuess: null,
      winner: null,
      winReason: null,
      startedAt: now
    };
  },

  reduce(state, action, context) {
    switch (action.type) {
      case 'submit-stroke': {
        if (state.stage !== 'drawing') {
          return { state, toast: { level: 'warn', message: '当前不在作画阶段' } };
        }
        const currentDrawerId = getCurrentDrawerId(state);
        if (!currentDrawerId || context.playerId !== currentDrawerId) {
          return { state, toast: { level: 'warn', message: '还没轮到你落笔' } };
        }

        // 蛇形换轮时前后两笔属于同一人，不能只按画手身份判断迟到的提交
        const {
          expectedRound,
          expectedTurnIndex,
          points: rawPoints,
          width: rawWidth
        } = action.payload ?? {};
        if (
          (expectedRound !== undefined && expectedRound !== state.currentRound) ||
          (expectedTurnIndex !== undefined && expectedTurnIndex !== state.currentTurnIndex) ||
          (state.turnEndsAt !== null && context.now >= state.turnEndsAt)
        ) {
          return { state, toast: { level: 'warn', message: '本笔作画回合已结束' } };
        }
        const sanitized = sanitizePoints(rawPoints);
        if (!sanitized) {
          return { state, toast: { level: 'error', message: '笔画数据无效，请重新落笔' } };
        }
        const points = clipPointsToInkLimit(sanitized, state.inkLimit);

        const width =
          typeof rawWidth === 'number' && Number.isFinite(rawWidth)
            ? Math.min(20, Math.max(4, Math.round(rawWidth)))
            : 8;

        const color = state.playerColors[context.playerId]?.hex ?? FAKE_ARTIST_PALETTE[0]!.hex;
        const newStroke: FakeArtistStroke = {
          id: `s-${state.currentRound}-${state.currentTurnIndex}-${state.strokes.length + 1}`,
          round: state.currentRound,
          turnIndex: state.currentTurnIndex,
          playerId: context.playerId,
          color,
          width,
          points,
          createdAt: context.now
        };

        const advanced = advanceDrawingTurn(state, [...state.strokes, newStroke], context.now);
        return {
          state: advanced.state,
          toast: advanced.toast
        };
      }

      case 'skip-turn': {
        if (state.stage !== 'drawing') {
          return { state };
        }
        if (!context.isAdmin) {
          return { state, toast: { level: 'error', message: '仅房主可跳过当前画手' } };
        }
        const advanced = advanceDrawingTurn(state, state.strokes, context.now, {
          level: 'info',
          message: '房主已跳过本回合落笔'
        });
        return {
          state: advanced.state,
          toast: advanced.toast
        };
      }

      case 'timeout-turn': {
        if (state.stage !== 'drawing') {
          return { state };
        }
        const advanced = advanceDrawingTurn(state, state.strokes, context.now, {
          level: 'warn',
          message: '作画超时，自动切换下一位画手'
        });
        return {
          state: advanced.state,
          toast: advanced.toast
        };
      }

      case 'submit-vote': {
        if (state.stage !== 'voting') {
          return { state, toast: { level: 'warn', message: '当前不在投票阶段' } };
        }
        if (!state.turnOrder.includes(context.playerId)) {
          return { state, toast: { level: 'warn', message: '你不在本局玩家名单中' } };
        }
        const targetPlayerId =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { targetPlayerId?: unknown }).targetPlayerId
            : undefined;
        if (typeof targetPlayerId !== 'string' || !state.turnOrder.includes(targetPlayerId)) {
          return { state, toast: { level: 'error', message: '请选择有效的投票对象' } };
        }
        if (targetPlayerId === context.playerId) {
          return { state, toast: { level: 'warn', message: '不能投票给自己' } };
        }

        const nextVotes = {
          ...state.votes,
          [context.playerId]: targetPlayerId
        };
        const nextState: FakeArtistServerState = {
          ...state,
          votes: nextVotes
        };

        if (Object.keys(nextVotes).length >= state.turnOrder.length) {
          return resolveVoting(nextState);
        }

        return { state: nextState };
      }

      case 'finalize-voting': {
        if (state.stage !== 'voting') {
          return { state };
        }
        if (!context.isAdmin) {
          return { state, toast: { level: 'error', message: '仅房主可提前结束投票' } };
        }
        return resolveVoting(state);
      }

      case 'submit-fake-guess': {
        if (state.stage !== 'fake-guess') {
          return { state, toast: { level: 'warn', message: '当前不在卧底反猜阶段' } };
        }
        if (state.pendingFakeGuess) {
          return { state, toast: { level: 'warn', message: '反猜已提交，请等待房主裁定' } };
        }
        if (context.playerId !== state.fakePlayerId) {
          return { state, toast: { level: 'error', message: '只有被揪出的卧底才能提交反猜' } };
        }
        const rawGuess =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { guess?: unknown }).guess
            : undefined;
        const guess = typeof rawGuess === 'string' ? rawGuess.trim() : '';
        if (!guess) {
          return { state, toast: { level: 'error', message: '请输入你猜的绘画主题' } };
        }
        if (guess.length > 32) {
          return { state, toast: { level: 'warn', message: '反猜主题长度不能超过 32 个字符' } };
        }

        const correct =
          normalizeFakeArtistGuess(guess) === normalizeFakeArtistGuess(state.secretWord);
        return finalizeFakeGuess(state, guess, correct, 'exact');
      }

      case 'apply-fake-guess-result': {
        if (state.stage !== 'fake-guess' || state.pendingFakeGuess) {
          return { state };
        }
        const payload =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as {
                guess?: unknown;
                correct?: unknown;
                judgedBy?: unknown;
                feedback?: unknown;
                requireManualConfirm?: unknown;
              })
            : {};
        const guess = typeof payload.guess === 'string' ? payload.guess.trim() : '';
        if (!guess) return { state };

        const correct = payload.correct === true;
        const judgedBy: FakeArtistGuessJudge =
          payload.judgedBy === 'ai' || payload.judgedBy === 'manual' ? payload.judgedBy : 'exact';
        const feedback =
          typeof payload.feedback === 'string' && payload.feedback.trim()
            ? payload.feedback.trim()
            : undefined;
        const requireManualConfirm = payload.requireManualConfirm === true;

        if (!correct && requireManualConfirm) {
          return {
            state: {
              ...state,
              pendingFakeGuess: {
                guess,
                aiVerdict: judgedBy === 'ai' ? false : null,
                ...(feedback ? { aiFeedback: feedback } : {})
              }
            },
            toast: {
              level: 'info',
              message: `卧底反猜「${guess}」，等待房主最终裁定是否算猜中`
            }
          };
        }

        return finalizeFakeGuess(state, guess, correct, judgedBy, feedback);
      }

      case 'judge-fake-guess': {
        if (state.stage !== 'fake-guess' || !state.pendingFakeGuess) {
          return { state, toast: { level: 'warn', message: '当前没有待裁定的反猜' } };
        }
        if (!context.isAdmin) {
          return { state, toast: { level: 'error', message: '仅房主可裁定反猜结果' } };
        }
        const accepted =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { accepted?: unknown }).accepted === true
            : false;
        return finalizeFakeGuess(
          state,
          state.pendingFakeGuess.guess,
          accepted,
          'manual',
          state.pendingFakeGuess.aiFeedback
        );
      }

      case 'skip-fake-guess': {
        if (state.stage !== 'fake-guess') {
          return { state };
        }
        if (context.playerId !== state.fakePlayerId && !context.isAdmin) {
          return { state, toast: { level: 'error', message: '无权跳过反猜' } };
        }
        return {
          state: {
            ...state,
            stage: 'finished',
            pendingFakeGuess: null,
            winner: 'artists',
            winReason: `卧底放弃反猜，画家阵营获胜（主题：${state.secretWord}）！`
          },
          ended: true,
          toast: { level: 'success', message: '卧底放弃反猜，画家阵营获胜！' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const isParticipant = state.turnOrder.includes(playerId);
    const isFake = isParticipant && playerId === state.fakePlayerId;
    const isFinished =
      state.stage === 'finished' && state.winner !== null && state.voteSummary !== null;
    const isIdentityRevealed = isFinished || state.stage === 'fake-guess';

    let myRole: FakeArtistRole;
    let myWord: string | null;

    if (state.mode === 'similar-word' && state.fakeWord) {
      if (!isParticipant) {
        myRole = 'artist';
        myWord = null;
      } else if (!isIdentityRevealed) {
        // 相近词模式在被抓前所有人不自知身份，各自拿到对应词牌
        myRole = 'unknown';
        myWord = isFake ? state.fakeWord : state.secretWord;
      } else {
        myRole = isFake ? 'fake' : 'artist';
        myWord = isFake ? state.fakeWord : state.secretWord;
      }
    } else {
      myRole = isFake ? 'fake' : 'artist';
      myWord = isParticipant && !isFake ? state.secretWord : null;
    }

    const roundTurnOrder = getFakeArtistRoundTurnOrder(
      state.turnOrder,
      state.currentRound,
      state.turnOrderMode
    );

    return {
      kind: 'fake-artist',
      stage: state.stage,
      mode: state.mode,
      turnOrderMode: state.turnOrderMode,
      inkLimit: state.inkLimit,
      totalRounds: state.totalRounds,
      turnSeconds: state.turnSeconds,
      allowFakeGuess: state.allowFakeGuess,
      category: state.category,
      wordOrigin: state.wordOrigin,
      myRole,
      myWord,
      turnOrder: state.turnOrder,
      roundTurnOrder,
      playerColors: state.playerColors,
      currentRound: state.currentRound,
      currentTurnIndex: state.currentTurnIndex,
      currentDrawerId: getCurrentDrawerId(state),
      turnEndsAt: state.turnEndsAt,
      strokes: state.strokes,
      votedPlayerIds: Object.keys(state.votes),
      myVoteTargetId: state.votes[playerId] ?? null,
      caughtFakePlayerId:
        state.stage === 'fake-guess' || isFinished
          ? (state.voteSummary?.caughtFakePlayerId ?? null)
          : null,
      voteSummary: state.stage === 'fake-guess' || isFinished ? state.voteSummary : null,
      pendingFakeGuess: state.stage === 'fake-guess' ? state.pendingFakeGuess : null,
      revealedSummary: isFinished
        ? {
            mode: state.mode,
            secretWord: state.secretWord,
            fakeWord: state.fakeWord,
            fakePlayerId: state.fakePlayerId,
            voteSummary: state.voteSummary!,
            fakeGuess: state.fakeGuess,
            winner: state.winner!,
            winReason: state.winReason ?? ''
          }
        : undefined
    };
  },

  extractRecordSummary(state, players) {
    if (state.stage !== 'finished' || !state.winner) {
      return null;
    }

    const fakePlayer = players.find((p) => p.id === state.fakePlayerId);
    const winnerSummary = state.winner === 'artists' ? '画家阵营获胜' : '卧底画家获胜';
    const playerNames: Record<string, string> = {};
    for (const p of players) {
      playerNames[p.id] = p.name;
    }

    const playerRows = players.map((p) => {
      const isFake = p.id === state.fakePlayerId;
      const isWinner = state.winner === 'fake' ? isFake : !isFake;
      const strokeCount = state.strokes.filter((s) => s.playerId === p.id).length;

      return {
        playerSeatId: p.id,
        roleLabel: isFake ? '卧底画家' : '平民画家',
        score: isWinner ? 2 : 0,
        isWinner,
        detail: {
          role: isFake ? 'fake' : 'artist',
          color: state.playerColors[p.id]?.hex ?? null,
          strokeCount
        }
      };
    });

    const compactStrokes = state.strokes.map((s) => ({
      id: s.id,
      round: s.round,
      turnIndex: s.turnIndex,
      playerId: s.playerId,
      color: s.color,
      width: s.width,
      points: compactStrokePoints(s.points, 48)
    }));

    return {
      winnerSummary,
      topicSummary:
        state.mode === 'similar-word' && state.fakeWord
          ? `主题：${state.secretWord} / 卧底词：${state.fakeWord}（${state.category}）`
          : `主题：${state.secretWord}（${state.category}）`,
      result: {
        mode: state.mode,
        winner: state.winner,
        winReason: state.winReason,
        category: state.category,
        wordOrigin: state.wordOrigin,
        secretWord: state.secretWord,
        fakeWord: state.fakeWord,
        fakePlayerId: state.fakePlayerId,
        fakePlayerName: fakePlayer?.name ?? '未知玩家',
        strokeCount: state.strokes.length,
        rounds: state.totalRounds,
        fakeGuess: state.fakeGuess,
        turnOrder: state.turnOrder,
        playerColors: state.playerColors,
        playerNames,
        strokes: compactStrokes
      },
      players: playerRows
    };
  }
};
