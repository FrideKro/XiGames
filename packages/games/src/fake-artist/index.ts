import type { GameModule } from '@xigames/shared';
import { z } from 'zod';

export const FAKE_ARTIST_CATEGORY_PRESETS = [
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

export const fakeArtistConfigSchema = z.object({
  rounds: z.number().int().min(1).max(3).default(2),
  turnSeconds: z.number().int().min(0).max(90).default(30),
  allowFakeGuess: z.boolean().default(true),
  category: z.string().trim().max(80).default('')
});

export type FakeArtistConfig = z.infer<typeof fakeArtistConfigSchema>;

export type FakeArtistStage = 'drawing' | 'voting' | 'fake-guess' | 'finished';

export type FakeArtistWinner = 'artists' | 'fake';

export type FakeArtistWordOrigin = 'ai' | 'builtin' | 'ai-fallback';

export type FakeArtistRole = 'artist' | 'fake';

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

export interface FakeArtistInitSeed {
  word: string;
  category: string;
  wordOrigin?: FakeArtistWordOrigin;
}

export interface FakeArtistServerState {
  kind: 'fake-artist';
  stage: FakeArtistStage;
  totalRounds: number;
  turnSeconds: number;
  allowFakeGuess: boolean;
  category: string;
  wordOrigin: FakeArtistWordOrigin;
  secretWord: string;
  fakePlayerId: string;
  turnOrder: string[];
  playerColors: Record<string, FakeArtistPaletteColor>;
  currentRound: number;
  currentTurnIndex: number;
  turnEndsAt: number | null;
  strokes: FakeArtistStroke[];
  votes: Record<string, string>;
  voteSummary: FakeArtistVoteSummary | null;
  fakeGuess: {
    guess: string;
    correct: boolean;
  } | null;
  winner: FakeArtistWinner | null;
  winReason: string | null;
  startedAt: number;
}

export interface FakeArtistClientState {
  kind: 'fake-artist';
  stage: FakeArtistStage;
  totalRounds: number;
  turnSeconds: number;
  allowFakeGuess: boolean;
  category: string;
  wordOrigin: FakeArtistWordOrigin;
  myRole: FakeArtistRole;
  myWord: string | null;
  turnOrder: string[];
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
  revealedSummary?: {
    secretWord: string;
    fakePlayerId: string;
    voteSummary: FakeArtistVoteSummary;
    fakeGuess: { guess: string; correct: boolean } | null;
    winner: FakeArtistWinner;
    winReason: string;
  };
}

export type FakeArtistAction =
  | { type: 'submit-stroke'; payload?: { points?: unknown; width?: unknown } }
  | { type: 'skip-turn'; payload?: unknown }
  | { type: 'timeout-turn'; payload?: unknown }
  | { type: 'submit-vote'; payload?: { targetPlayerId?: unknown } }
  | { type: 'finalize-voting'; payload?: unknown }
  | { type: 'submit-fake-guess'; payload?: { guess?: unknown } }
  | { type: 'skip-fake-guess'; payload?: unknown };

const FALLBACK_WORDS: FakeArtistInitSeed[] = [
  { category: '动物', word: '长颈鹿', wordOrigin: 'builtin' },
  { category: '美食', word: '火锅', wordOrigin: 'builtin' },
  { category: '日常物品', word: '雨伞', wordOrigin: 'builtin' },
  { category: '交通工具', word: '热气球', wordOrigin: 'builtin' },
  { category: '建筑地标', word: '金字塔', wordOrigin: 'builtin' },
  { category: '自然植物', word: '向日葵', wordOrigin: 'builtin' }
];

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

function normalizeGuess(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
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
    return {
      word: s.word.trim(),
      category: s.category.trim(),
      wordOrigin:
        s.wordOrigin === 'ai' || s.wordOrigin === 'builtin' || s.wordOrigin === 'ai-fallback'
          ? s.wordOrigin
          : 'builtin'
    };
  }
  return null;
}

function pickFallbackSeed(categoryRaw: string): FakeArtistInitSeed {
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
  return state.turnOrder[state.currentTurnIndex] ?? null;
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
    return {
      state: {
        ...state,
        strokes: nextStrokes,
        currentRound: nextRound,
        currentTurnIndex: 0,
        turnEndsAt: state.turnSeconds > 0 ? now + state.turnSeconds * 1000 : null
      },
      toast: toast ?? { level: 'info', message: `第 ${nextRound} 轮作画开始` }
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
          voteSummary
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
    tagline: '共享画布每人一笔接力，凭灵魂笔触揪出在瞎画的卧底',
    description:
      '系统向平民发放同一绘画主题，卧底仅知道大类；全员用专属颜色轮流在同一画布上各画一笔（默认两轮），画完后投票指认卧底，卧底被揪出后还可尝试反猜题目绝地翻盘',
    minPlayers: 4,
    maxPlayers: 8,
    estimatedMinutes: '5-10 分钟',
    tags: ['灵魂画手', '接力一笔', '推理抓鬼'],
    aiPowered: true,
    status: 'ready'
  },

  configSchema: fakeArtistConfigSchema,

  defaultConfig: {
    rounds: 2,
    turnSeconds: 30,
    allowFakeGuess: true,
    category: ''
  },

  configFields: [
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
      key: 'allowFakeGuess',
      label: '允许卧底反猜',
      description: '卧底被投出时有 1 次机会猜出绘画主题反杀获胜',
      type: 'boolean'
    },
    {
      key: 'category',
      label: '大类偏好',
      description:
        '留空为任意大类随机出题；可点选多个内置大类或输入自定义关键词（逗号/顿号/空格分隔）',
      type: 'text',
      placeholder: '例如：动物、美食、交通工具',
      maxLength: 80
    }
  ],

  createInitialState({ players, config, now, seed }) {
    const parsedConfig = fakeArtistConfigSchema.parse(config ?? {});
    const resolvedSeed = parseSeed(seed) ?? pickFallbackSeed(parsedConfig.category);
    const turnOrder = shuffle(players.map((p) => p.id));
    const fakeIndex = Math.floor(Math.random() * Math.max(1, turnOrder.length));
    const fakePlayerId = turnOrder[fakeIndex] ?? players[0]?.id ?? '';

    const playerColors: Record<string, FakeArtistPaletteColor> = {};
    turnOrder.forEach((pid, idx) => {
      playerColors[pid] = FAKE_ARTIST_PALETTE[idx % FAKE_ARTIST_PALETTE.length]!;
    });

    return {
      kind: 'fake-artist',
      stage: 'drawing',
      totalRounds: parsedConfig.rounds,
      turnSeconds: parsedConfig.turnSeconds,
      allowFakeGuess: parsedConfig.allowFakeGuess,
      category: resolvedSeed.category,
      wordOrigin: resolvedSeed.wordOrigin ?? 'builtin',
      secretWord: resolvedSeed.word,
      fakePlayerId,
      turnOrder,
      playerColors,
      currentRound: 1,
      currentTurnIndex: 0,
      turnEndsAt: parsedConfig.turnSeconds > 0 ? now + parsedConfig.turnSeconds * 1000 : null,
      strokes: [],
      votes: {},
      voteSummary: null,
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

        const rawPoints =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { points?: unknown }).points
            : undefined;
        const points = sanitizePoints(rawPoints);
        if (!points) {
          return { state, toast: { level: 'error', message: '笔画数据无效，请重新落笔' } };
        }

        const rawWidth =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { width?: unknown }).width
            : undefined;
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

        const correct = normalizeGuess(guess) === normalizeGuess(state.secretWord);
        return {
          state: {
            ...state,
            stage: 'finished',
            fakeGuess: { guess, correct },
            winner: correct ? 'fake' : 'artists',
            winReason: correct
              ? `卧底虽被揪出，但精准猜中主题「${state.secretWord}」，绝地翻盘！`
              : `卧底被揪出且反猜「${guess}」未中（主题：${state.secretWord}），画家阵营获胜！`
          },
          ended: true,
          toast: {
            level: correct ? 'warn' : 'success',
            message: correct ? '卧底反猜命中，卧底逆袭获胜！' : '卧底反猜未中，画家阵营获胜！'
          }
        };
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

    return {
      kind: 'fake-artist',
      stage: state.stage,
      totalRounds: state.totalRounds,
      turnSeconds: state.turnSeconds,
      allowFakeGuess: state.allowFakeGuess,
      category: state.category,
      wordOrigin: state.wordOrigin,
      myRole: isFake ? 'fake' : 'artist',
      myWord: isParticipant && !isFake ? state.secretWord : null,
      turnOrder: state.turnOrder,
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
      revealedSummary: isFinished
        ? {
            secretWord: state.secretWord,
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

    return {
      winnerSummary,
      topicSummary: `主题：${state.secretWord}（${state.category}）`,
      result: {
        winner: state.winner,
        winReason: state.winReason,
        category: state.category,
        wordOrigin: state.wordOrigin,
        secretWord: state.secretWord,
        fakePlayerId: state.fakePlayerId,
        fakePlayerName: fakePlayer?.name ?? '未知玩家',
        strokeCount: state.strokes.length,
        rounds: state.totalRounds,
        fakeGuess: state.fakeGuess
      },
      players: playerRows
    };
  }
};
