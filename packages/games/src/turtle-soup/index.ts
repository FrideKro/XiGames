import { z } from 'zod';
import type { GameConfigField, GameMeta, GameModule } from '@xigames/shared';

export type TurtleSoupGenre = 'classic' | 'urban' | 'thriller' | 'comedy';

export const TURTLE_SOUP_GENRE_OPTIONS: ReadonlyArray<{
  value: TurtleSoupGenre;
  label: string;
}> = [
  { value: 'classic', label: '本格推理' },
  { value: 'urban', label: '都市日常' },
  { value: 'thriller', label: '微恐脑洞' },
  { value: 'comedy', label: '搞笑反转' }
];

export const TURTLE_SOUP_GENRE_LABELS: Record<TurtleSoupGenre, string> = {
  classic: '本格推理',
  urban: '都市日常',
  thriller: '微恐脑洞',
  comedy: '搞笑反转'
};

export const TURTLE_SOUP_GENRE_PRESETS: readonly string[] = TURTLE_SOUP_GENRE_OPTIONS.map(
  (item) => item.label
);

const TURTLE_SOUP_ANY_GENRE_TOKENS = new Set([
  '任意',
  '任意题材',
  '任意类型',
  '不限',
  '不限题材',
  '不限类型',
  '全部',
  '全部题材',
  '全部类型',
  '随机',
  '随机题材'
]);

const TURTLE_SOUP_GENRE_ALIAS_MAP: Record<string, TurtleSoupGenre> = {
  classic: 'classic',
  本格推理: 'classic',
  本格: 'classic',
  urban: 'urban',
  都市日常: 'urban',
  都市: 'urban',
  thriller: 'thriller',
  微恐脑洞: 'thriller',
  微恐: 'thriller',
  comedy: 'comedy',
  搞笑反转: 'comedy',
  搞笑: 'comedy'
};

export interface TurtleSoupGenrePreference {
  genres: TurtleSoupGenre[];
  customThemes: string[];
}

/** 解析海龟汤题材偏好，支持多选内置题材、自定义题材及任意题材关键词 */
export function parseTurtleSoupGenrePreference(raw: string): TurtleSoupGenrePreference {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { genres: [], customThemes: [] };
  }

  const tokens = trimmed
    .split(/[、,，/|+;\s]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !TURTLE_SOUP_ANY_GENRE_TOKENS.has(part));

  const genres: TurtleSoupGenre[] = [];
  const seenGenres = new Set<TurtleSoupGenre>();
  const customThemes: string[] = [];
  const seenCustom = new Set<string>();

  for (const token of tokens) {
    const mapped =
      TURTLE_SOUP_GENRE_ALIAS_MAP[token.toLowerCase()] ?? TURTLE_SOUP_GENRE_ALIAS_MAP[token];
    if (mapped) {
      if (!seenGenres.has(mapped)) {
        seenGenres.add(mapped);
        genres.push(mapped);
      }
    } else if (!seenCustom.has(token)) {
      seenCustom.add(token);
      customThemes.push(token);
    }
  }

  return { genres, customThemes };
}

export const turtleSoupConfigSchema = z.object({
  source: z.enum(['builtin', 'ai']).default('ai'),
  genre: z.string().trim().max(80).default(''),
  maxHints: z.number().int().min(0).max(5).default(2)
});

export type TurtleSoupConfig = z.infer<typeof turtleSoupConfigSchema>;
export type TurtleSoupVerdict = 'yes' | 'no' | 'irrelevant' | 'partial';
export type TurtleSoupOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type TurtleSoupStage = 'investigating' | 'solved' | 'revealed';

export interface TurtleSoupInitSeed {
  title: string;
  surface: string;
  truth: string;
  keyClues: string[];
  genre: TurtleSoupGenre;
  origin: TurtleSoupOrigin;
}

export interface TurtleSoupQaItem {
  id: string;
  playerId: string;
  question: string;
  verdict: TurtleSoupVerdict;
  reply: string;
  matchedClue?: string;
  usedAi: boolean;
  createdAt: number;
}

export interface TurtleSoupGuessItem {
  id: string;
  playerId: string;
  guess: string;
  solved: boolean;
  score: number;
  feedback: string;
  usedAi: boolean;
  createdAt: number;
}

export interface TurtleSoupServerState {
  stage: TurtleSoupStage;
  title: string;
  surface: string;
  truth: string;
  keyClues: string[];
  genre: TurtleSoupGenre;
  origin: TurtleSoupOrigin;
  remainingHints: number;
  confirmedClues: string[];
  revealedHints: string[];
  qaLog: TurtleSoupQaItem[];
  guessLog: TurtleSoupGuessItem[];
  solvedByPlayerId: string | null;
  startedAt: number;
}

export interface TurtleSoupClientState {
  kind: 'turtle-soup';
  stage: TurtleSoupStage;
  title: string;
  surface: string;
  genre: TurtleSoupGenre;
  origin: TurtleSoupOrigin;
  remainingHints: number;
  confirmedClues: string[];
  revealedHints: string[];
  qaLog: TurtleSoupQaItem[];
  guessLog: TurtleSoupGuessItem[];
  solvedByPlayerId: string | null;
  revealedTruth?: {
    truth: string;
    keyClues: string[];
  };
}

export type TurtleSoupAction =
  | { type: 'record-qa'; payload: TurtleSoupQaItem }
  | { type: 'record-guess'; payload: TurtleSoupGuessItem }
  | { type: 'use-hint'; payload?: unknown }
  | { type: 'reveal-truth'; payload?: unknown };

const FALLBACK_SOUP: TurtleSoupInitSeed = {
  title: '半夜停在 7 楼的电梯',
  surface:
    '凌晨两点，加班回家的程序员独自走进空无一人的电梯，按了 12 楼。电梯却在 7 楼停下并打开了门，他看了一眼门外，立刻疯狂按关门键。第二天新闻报道这栋楼昨夜发生了命案。',
  truth:
    '7 楼电梯口站着一名男子正扶着一名“醉酒”女子准备进电梯，程序员发现女子双脚悬空且地上有拖拽血迹，其实是一具尸体，男子看到目击者后正准备灭口。',
  keyClues: [
    '门外有不止一个人，表面像在搀扶醉酒者',
    '其中一人已经死亡，正在被凶手搬运',
    '程序员看出了尸体异常特征，关门逃过一劫'
  ],
  genre: 'urban',
  origin: 'builtin'
};

function parseSeed(seed: unknown, fallbackGenre: TurtleSoupGenre): TurtleSoupInitSeed {
  if (!seed || typeof seed !== 'object') {
    return { ...FALLBACK_SOUP, genre: fallbackGenre };
  }
  const s = seed as Partial<TurtleSoupInitSeed>;
  if (
    typeof s.title === 'string' &&
    s.title.trim() &&
    typeof s.surface === 'string' &&
    s.surface.trim() &&
    typeof s.truth === 'string' &&
    s.truth.trim()
  ) {
    return {
      title: s.title.trim(),
      surface: s.surface.trim(),
      truth: s.truth.trim(),
      keyClues: Array.isArray(s.keyClues)
        ? s.keyClues.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        : [],
      genre:
        s.genre === 'urban' || s.genre === 'thriller' || s.genre === 'comedy' ? s.genre : 'classic',
      origin:
        s.origin === 'ai' || s.origin === 'ai-fallback' || s.origin === 'builtin'
          ? s.origin
          : 'builtin'
    };
  }
  return { ...FALLBACK_SOUP, genre: fallbackGenre };
}

export const turtleSoupMeta: GameMeta = {
  id: 'turtle-soup',
  name: '海龟汤',
  category: 'reasoning',
  tagline: '全员共看离奇汤面，自由提出是非问题抽丝剥茧，逐步还原背后真相',
  description:
    '无需牺牲朋友当主持人！全员一起看汤面自由提问，AI 裁判实时流式判定“是/否/无关/部分正确”并自动归档关键线索，支持猜汤底自动评分通关',
  minPlayers: 1,
  maxPlayers: 10,
  estimatedMinutes: '10-20 分钟',
  tags: ['合作推理', '情境猜谜', '线索还原'],
  aiPowered: true,
  status: 'ready'
};

export const turtleSoupConfigFields: GameConfigField[] = [
  {
    key: 'source',
    label: '题目来源',
    type: 'select',
    options: [
      { label: 'AI 现编/题库混合', value: 'ai' },
      { label: '仅本地精选汤库', value: 'builtin' }
    ]
  },
  {
    key: 'genre',
    label: '题材偏好',
    description: '留空为任意题材随机出题；可点选多个内置题材或输入自定义方向（逗号/顿号/空格分隔）',
    type: 'text',
    placeholder: '任意题材（或输入如：本格推理、微恐脑洞）',
    maxLength: 80
  },
  {
    key: 'maxHints',
    label: 'AI 提示次数上限',
    description: '卡壳时房主可消耗提示次数解锁一条关键线索',
    type: 'number',
    min: 0,
    max: 5,
    step: 1
  }
];

export const turtleSoupModule: GameModule<
  TurtleSoupConfig,
  TurtleSoupServerState,
  TurtleSoupClientState,
  TurtleSoupAction
> = {
  meta: turtleSoupMeta,
  configSchema: turtleSoupConfigSchema,
  defaultConfig: turtleSoupConfigSchema.parse({}),
  configFields: turtleSoupConfigFields,

  createInitialState({ config, now, seed }) {
    const pref = parseTurtleSoupGenrePreference(config.genre);
    const fallbackGenre: TurtleSoupGenre = pref.genres[0] ?? FALLBACK_SOUP.genre;
    const soup = parseSeed(seed, fallbackGenre);
    return {
      stage: 'investigating',
      title: soup.title,
      surface: soup.surface,
      truth: soup.truth,
      keyClues: soup.keyClues,
      genre: soup.genre,
      origin: soup.origin,
      remainingHints: config.maxHints,
      confirmedClues: [],
      revealedHints: [],
      qaLog: [],
      guessLog: [],
      solvedByPlayerId: null,
      startedAt: now
    };
  },

  reduce(state, action, context) {
    if (state.stage !== 'investigating') {
      return { state };
    }

    switch (action.type) {
      case 'record-qa': {
        const item = action.payload;
        if (!item || typeof item.question !== 'string') {
          return { state };
        }
        const nextClues =
          item.matchedClue && !state.confirmedClues.includes(item.matchedClue)
            ? [...state.confirmedClues, item.matchedClue]
            : state.confirmedClues;

        return {
          state: {
            ...state,
            confirmedClues: nextClues,
            qaLog: [...state.qaLog, item].slice(-200)
          }
        };
      }

      case 'record-guess': {
        const item = action.payload;
        if (!item || typeof item.guess !== 'string') {
          return { state };
        }
        const nextGuesses = [...state.guessLog, item].slice(-50);
        if (item.solved) {
          return {
            state: {
              ...state,
              stage: 'solved',
              guessLog: nextGuesses,
              solvedByPlayerId: item.playerId
            },
            ended: true,
            toast: {
              level: 'success',
              message: '恭喜猜中核心真相，成功还原这碗海龟汤！'
            }
          };
        }

        return {
          state: {
            ...state,
            guessLog: nextGuesses
          },
          toast: {
            level: 'info',
            message: `推理匹配度 ${item.score}%，还差一点关键细节！`
          }
        };
      }

      case 'use-hint': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可消耗提示次数' } };
        }
        if (state.remainingHints <= 0) {
          return { state, toast: { level: 'warn', message: '本局提示次数已用完' } };
        }
        const nextHint =
          state.keyClues.find(
            (c) => !state.revealedHints.includes(c) && !state.confirmedClues.includes(c)
          ) ?? state.keyClues.find((c) => !state.revealedHints.includes(c));

        if (!nextHint) {
          return {
            state,
            toast: { level: 'info', message: '所有关键线索都已公开，可直接尝试还原汤底！' }
          };
        }

        return {
          state: {
            ...state,
            remainingHints: state.remainingHints - 1,
            revealedHints: [...state.revealedHints, nextHint]
          },
          toast: { level: 'info', message: '已释放一条关键提示线索' }
        };
      }

      case 'reveal-truth': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可直接揭晓汤底' } };
        }
        return {
          state: {
            ...state,
            stage: 'revealed'
          },
          ended: true,
          toast: { level: 'info', message: '房主已揭晓完整汤底' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state) {
    const isEnded = state.stage === 'solved' || state.stage === 'revealed';
    const clientState: TurtleSoupClientState = {
      kind: 'turtle-soup',
      stage: state.stage,
      title: state.title,
      surface: state.surface,
      genre: state.genre,
      origin: state.origin,
      remainingHints: state.remainingHints,
      confirmedClues: state.confirmedClues,
      revealedHints: state.revealedHints,
      qaLog: state.qaLog,
      guessLog: state.guessLog,
      solvedByPlayerId: state.solvedByPlayerId
    };

    if (isEnded) {
      clientState.revealedTruth = {
        truth: state.truth,
        keyClues: state.keyClues
      };
    }

    return clientState;
  },

  extractRecordSummary(state, players) {
    if (state.stage !== 'solved' && state.stage !== 'revealed') {
      return null;
    }

    const solver = state.solvedByPlayerId
      ? players.find((p) => p.id === state.solvedByPlayerId)
      : undefined;

    const winnerSummary =
      state.stage === 'solved'
        ? solver
          ? `${solver.name} 破解汤底`
          : '汤底已被破解'
        : '房主揭晓汤底';

    const playerRows = players.map((p) => {
      const qaCount = state.qaLog.filter((q) => q.playerId === p.id).length;
      const guessCount = state.guessLog.filter((g) => g.playerId === p.id).length;
      const isSolver = state.solvedByPlayerId === p.id;
      return {
        playerSeatId: p.id,
        roleLabel: isSolver ? '破案侦探' : qaCount > 0 || guessCount > 0 ? '参与侦探' : '旁听',
        score: null,
        isWinner: state.stage === 'solved' ? isSolver : false,
        detail: {
          qaCount,
          guessCount
        }
      };
    });

    return {
      winnerSummary,
      topicSummary: `《${state.title}》`,
      result: {
        title: state.title,
        genre: state.genre,
        origin: state.origin,
        surface: state.surface,
        truth: state.truth,
        stage: state.stage,
        qaCount: state.qaLog.length,
        guessCount: state.guessLog.length,
        confirmedCluesCount: state.confirmedClues.length,
        revealedHintsCount: state.revealedHints.length,
        solvedByPlayerId: state.solvedByPlayerId
      },
      players: playerRows
    };
  }
};
