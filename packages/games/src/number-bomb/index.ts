import { z } from 'zod';
import type { GameConfigField, GameMeta, GameModule, GamePlayerSeed } from '@xigames/shared';

export const numberBombConfigSchema = z.object({
  rangeMax: z.enum(['50', '100', '200', '500']).default('100'),
  strictTurnOrder: z.boolean().default(true),
  customPunishment: z.string().trim().max(40).default('')
});

export type NumberBombConfig = z.infer<typeof numberBombConfigSchema>;
export type NumberBombStage = 'playing' | 'exploded';
export type NumberBombGuessResult = 'too-low' | 'too-high' | 'boom';

export interface NumberBombInitSeed {
  secretBomb?: number;
  punishment?: string;
  turnOrder?: string[];
}

export interface NumberBombGuessEntry {
  id: string;
  playerId: string;
  guess: number;
  result: NumberBombGuessResult;
  minAfter: number;
  maxAfter: number;
  createdAt: number;
}

export interface NumberBombServerState {
  stage: NumberBombStage;
  initialMin: number;
  initialMax: number;
  minBound: number;
  maxBound: number;
  secretBomb: number;
  turnOrder: string[];
  currentTurnIndex: number;
  strictTurnOrder: boolean;
  history: NumberBombGuessEntry[];
  loserPlayerId: string | null;
  punishment: string;
  startedAt: number;
  endedAt?: number;
}

export interface NumberBombClientState {
  kind: 'number-bomb';
  stage: NumberBombStage;
  initialMin: number;
  initialMax: number;
  minBound: number;
  maxBound: number;
  remainingCount: number;
  revealedBomb: number | null;
  turnOrder: string[];
  currentTurnPlayerId: string | null;
  isMyTurn: boolean;
  strictTurnOrder: boolean;
  history: NumberBombGuessEntry[];
  loserPlayerId: string | null;
  punishment: string;
  startedAt: number;
  endedAt?: number;
}

export type NumberBombAction =
  | { type: 'guess'; payload?: { value?: unknown } }
  | { type: 'skip-turn'; payload?: unknown };

export const BUILTIN_PUNISHMENTS = [
  '喝一口饮料或水，并夸右边的人三句',
  '用撒娇语气念出手机最近一条聊天',
  '原地做 5 个深蹲并摆一个胜利姿势',
  '模仿一位在场朋友的口头禅 5 秒',
  '唱两句最近常听的歌',
  '选一位在场玩家互相击掌并送上彩虹屁',
  '接受大家指定的一个表情包五连拍',
  '闭眼单脚站立坚持 10 秒',
  '用方言读一段今天的新闻标题',
  '说出自己最近一次尴尬的小故事',
  '由在场所有人共同起一个临时外号直到下局',
  '给大家展示手机相册里最近拍的一张风景/美食照',
  '用手比心并大声宣布自己是今天的小锦鲤',
  '下一局开始前负责帮大家倒一次水或发零食',
  '用极度严肃的语气朗读一段广告词',
  '对左手边的朋友真诚说出他的一个优点'
] as const;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffleIds(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function getEffectiveTurnPlayerId(
  turnOrder: string[],
  currentTurnIndex: number,
  players?: GamePlayerSeed[]
): { playerId: string | null; index: number } {
  if (turnOrder.length === 0) return { playerId: null, index: 0 };
  const safeIdx = ((currentTurnIndex % turnOrder.length) + turnOrder.length) % turnOrder.length;
  if (!players) {
    return { playerId: turnOrder[safeIdx] ?? null, index: safeIdx };
  }
  const activeSet = new Set(players.map((p) => p.id));
  for (let offset = 0; offset < turnOrder.length; offset += 1) {
    const idx = (safeIdx + offset) % turnOrder.length;
    const pid = turnOrder[idx]!;
    if (activeSet.has(pid)) {
      return { playerId: pid, index: idx };
    }
  }
  return { playerId: turnOrder[safeIdx] ?? null, index: safeIdx };
}

function nextTurnIndex(
  turnOrder: string[],
  fromIndex: number,
  players: GamePlayerSeed[]
): number {
  if (turnOrder.length === 0) return 0;
  const activeSet = new Set(players.map((p) => p.id));
  for (let offset = 1; offset <= turnOrder.length; offset += 1) {
    const idx = (fromIndex + offset) % turnOrder.length;
    if (activeSet.has(turnOrder[idx]!)) {
      return idx;
    }
  }
  return (fromIndex + 1) % turnOrder.length;
}

export const numberBombModule: GameModule<
  NumberBombConfig,
  NumberBombServerState,
  NumberBombClientState,
  NumberBombAction
> = {
  meta: {
    id: 'number-bomb',
    name: '数字炸弹',
    category: 'warmup',
    tagline: '系统藏好秘密数字，轮流报数缩窄区间，踩中炸弹接受惩罚',
    description:
      '系统隐藏 1 个秘密数字，大家轮流报数不断收窄安全区间，直接踩中炸弹的人接受小惩罚，2 分钟极速暖场',
    minPlayers: 2,
    maxPlayers: 12,
    estimatedMinutes: '2-5 分钟',
    tags: ['暖场破冰', '快节奏', '纯正博弈'],
    aiPowered: false,
    status: 'ready'
  },

  configSchema: numberBombConfigSchema,

  defaultConfig: {
    rangeMax: '100',
    strictTurnOrder: true,
    customPunishment: ''
  },

  configFields: [
    {
      key: 'rangeMax',
      label: '数字区间上限',
      description: '越大越耐玩，小人数推荐 50 或 100',
      type: 'select',
      options: [
        { label: '1 - 50（极速破冰）', value: '50' },
        { label: '1 - 100（经典标准）', value: '100' },
        { label: '1 - 200（多人加长）', value: '200' },
        { label: '1 - 500（拉锯挑战）', value: '500' }
      ]
    },
    {
      key: 'strictTurnOrder',
      label: '严格按顺序轮流报数',
      description: '关闭后任何成员都可随时抢先报数',
      type: 'boolean'
    },
    {
      key: 'customPunishment',
      label: '自定义踩雷惩罚',
      description: '留空则由系统随机抽选趣味小惩罚',
      type: 'text',
      placeholder: '例如：喝半杯可乐 / 学猫叫三声',
      maxLength: 40
    }
  ] satisfies GameConfigField[],

  createInitialState({ players, config, now, seed }) {
    const parsed = numberBombConfigSchema.parse(config);
    const initialMin = 1;
    const initialMax = Number(parsed.rangeMax);
    const seedObj = (seed && typeof seed === 'object' ? seed : {}) as NumberBombInitSeed;

    const secretBomb =
      typeof seedObj.secretBomb === 'number' &&
      Number.isInteger(seedObj.secretBomb) &&
      seedObj.secretBomb >= initialMin &&
      seedObj.secretBomb <= initialMax
        ? seedObj.secretBomb
        : randomInt(initialMin, initialMax);

    const punishment =
      seedObj.punishment?.trim() ||
      parsed.customPunishment.trim() ||
      BUILTIN_PUNISHMENTS[Math.floor(Math.random() * BUILTIN_PUNISHMENTS.length)]!;

    const playerIds = players.map((p) => p.id);
    const turnOrder =
      Array.isArray(seedObj.turnOrder) && seedObj.turnOrder.length > 0
        ? seedObj.turnOrder.filter((id) => playerIds.includes(id))
        : shuffleIds(playerIds);

    return {
      stage: 'playing',
      initialMin,
      initialMax,
      minBound: initialMin,
      maxBound: initialMax,
      secretBomb,
      turnOrder: turnOrder.length > 0 ? turnOrder : playerIds,
      currentTurnIndex: 0,
      strictTurnOrder: parsed.strictTurnOrder,
      history: [],
      loserPlayerId: null,
      punishment,
      startedAt: now
    };
  },

  reduce(state, action, context) {
    if (state.stage !== 'playing') {
      return {
        state,
        toast: { level: 'info', message: '本局炸弹已引爆，请房主点击再来一局' }
      };
    }

    switch (action.type) {
      case 'skip-turn': {
        if (!context.isAdmin) {
          return {
            state,
            toast: { level: 'error', message: '只有房主可以跳过当前玩家' }
          };
        }
        const current = getEffectiveTurnPlayerId(
          state.turnOrder,
          state.currentTurnIndex,
          context.players
        );
        const nextIdx = nextTurnIndex(state.turnOrder, current.index, context.players);
        const skippedName =
          context.players.find((p) => p.id === current.playerId)?.name ?? '当前玩家';
        return {
          state: {
            ...state,
            currentTurnIndex: nextIdx
          },
          toast: { level: 'info', message: `已跳过 ${skippedName}，轮到下一位报数` }
        };
      }

      case 'guess': {
        const current = getEffectiveTurnPlayerId(
          state.turnOrder,
          state.currentTurnIndex,
          context.players
        );

        if (state.strictTurnOrder && current.playerId && current.playerId !== context.playerId) {
          const currentName =
            context.players.find((p) => p.id === current.playerId)?.name ?? '当前玩家';
          return {
            state,
            toast: { level: 'warn', message: `现在轮到 ${currentName} 报数` }
          };
        }

        const rawVal =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { value?: unknown }).value
            : undefined;
        const guess = typeof rawVal === 'number' ? rawVal : Number(rawVal);

        if (!Number.isInteger(guess) || guess < state.minBound || guess > state.maxBound) {
          return {
            state,
            toast: {
              level: 'warn',
              message: `请报 ${state.minBound} 到 ${state.maxBound} 之间的整数`
            }
          };
        }

        const actorName =
          context.players.find((p) => p.id === context.playerId)?.name ?? '玩家';

        if (guess === state.secretBomb) {
          const boomEntry: NumberBombGuessEntry = {
            id: `nb-${context.now}-${state.history.length + 1}`,
            playerId: context.playerId,
            guess,
            result: 'boom',
            minAfter: guess,
            maxAfter: guess,
            createdAt: context.now
          };
          return {
            state: {
              ...state,
              stage: 'exploded',
              minBound: guess,
              maxBound: guess,
              loserPlayerId: context.playerId,
              endedAt: context.now,
              history: [...state.history, boomEntry]
            },
            ended: true,
            toast: {
              level: 'warn',
              message: `BOOM！${actorName} 踩中了炸弹 ${state.secretBomb}`
            }
          };
        }

        const isTooLow = guess < state.secretBomb;
        const nextMin = isTooLow ? guess + 1 : state.minBound;
        const nextMax = isTooLow ? state.maxBound : guess - 1;
        const entry: NumberBombGuessEntry = {
          id: `nb-${context.now}-${state.history.length + 1}`,
          playerId: context.playerId,
          guess,
          result: isTooLow ? 'too-low' : 'too-high',
          minAfter: nextMin,
          maxAfter: nextMax,
          createdAt: context.now
        };

        const nextIdx = nextTurnIndex(state.turnOrder, current.index, context.players);
        return {
          state: {
            ...state,
            minBound: nextMin,
            maxBound: nextMax,
            currentTurnIndex: nextIdx,
            history: [...state.history, entry]
          }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const current = getEffectiveTurnPlayerId(state.turnOrder, state.currentTurnIndex);
    const currentTurnPlayerId = state.stage === 'playing' ? current.playerId : null;
    const isMyTurn =
      state.stage === 'playing' &&
      (!state.strictTurnOrder || currentTurnPlayerId === playerId);

    return {
      kind: 'number-bomb',
      stage: state.stage,
      initialMin: state.initialMin,
      initialMax: state.initialMax,
      minBound: state.minBound,
      maxBound: state.maxBound,
      remainingCount: Math.max(0, state.maxBound - state.minBound + 1),
      revealedBomb: state.stage === 'exploded' ? state.secretBomb : null,
      turnOrder: state.turnOrder,
      currentTurnPlayerId,
      isMyTurn,
      strictTurnOrder: state.strictTurnOrder,
      history: state.history,
      loserPlayerId: state.loserPlayerId,
      punishment: state.punishment,
      startedAt: state.startedAt,
      ...(state.endedAt !== undefined ? { endedAt: state.endedAt } : {})
    };
  },

  extractRecordSummary(state, players) {
    if (state.stage !== 'exploded') {
      return null;
    }

    const loser = state.loserPlayerId
      ? players.find((p) => p.id === state.loserPlayerId)
      : undefined;

    const winnerSummary = loser
      ? `${loser.name} 踩中炸弹（${state.secretBomb}）`
      : `炸弹 ${state.secretBomb} 引爆`;

    const playerRows = players.map((p) => {
      const isLoser = state.loserPlayerId === p.id;
      const guessCount = state.history.filter((h) => h.playerId === p.id).length;
      return {
        playerSeatId: p.id,
        roleLabel: isLoser ? '踩雷者' : '幸存者',
        score: null,
        isWinner: !isLoser,
        detail: { guessCount }
      };
    });

    return {
      winnerSummary,
      topicSummary: `区间 ${state.initialMin}~${state.initialMax} · 炸弹 ${state.secretBomb} · 共猜 ${state.history.length} 次`,
      result: {
        initialMin: state.initialMin,
        initialMax: state.initialMax,
        secretBomb: state.secretBomb,
        guessCount: state.history.length,
        loserPlayerId: state.loserPlayerId,
        punishment: state.punishment
      },
      players: playerRows
    };
  }
};
