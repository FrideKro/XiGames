import { z } from 'zod';
import type { GameConfigField, GameMeta, GameModule } from '@xigames/shared';

export const truthOrDareConfigSchema = z.object({
  relation: z.enum(['friends', 'besties', 'couple', 'drinking']).default('friends'),
  intensity: z.enum(['mild', 'spicy']).default('mild'),
  source: z.enum(['ai', 'builtin']).default('ai'),
  allowAnySpin: z.boolean().default(false)
});

export type TruthOrDareConfig = z.infer<typeof truthOrDareConfigSchema>;
export type TruthOrDareRelation = TruthOrDareConfig['relation'];
export type TruthOrDareIntensity = TruthOrDareConfig['intensity'];
export type TruthOrDareChoice = 'truth' | 'dare';
export type TruthOrDareOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type TruthOrDareStage = 'idle' | 'choosing' | 'prompt';

export interface TruthOrDarePromptCard {
  text: string;
  choice: TruthOrDareChoice;
  relation: TruthOrDareRelation;
  intensity: TruthOrDareIntensity;
  origin: TruthOrDareOrigin;
}

export interface TruthOrDareHistoryItem {
  id: string;
  round: number;
  playerId: string;
  choice: TruthOrDareChoice;
  text: string;
  origin: TruthOrDareOrigin;
  status: 'completed' | 'skipped';
  createdAt: number;
}

export interface TruthOrDarePlayerStat {
  truthCount: number;
  dareCount: number;
  skipCount: number;
}

export interface TruthOrDareServerState {
  stage: TruthOrDareStage;
  config: TruthOrDareConfig;
  roundNumber: number;
  spinSeq: number;
  selectedPlayerId: string | null;
  lastSelectedPlayerId: string | null;
  selectedPlayerIndex: number | null;
  wheelPlayerIds: string[];
  currentChoice: TruthOrDareChoice | null;
  currentPrompt: TruthOrDarePromptCard | null;
  rerollCount: number;
  history: TruthOrDareHistoryItem[];
  stats: Record<string, TruthOrDarePlayerStat>;
  startedAt: number;
}

export interface TruthOrDareClientState {
  kind: 'truth-or-dare';
  stage: TruthOrDareStage;
  config: TruthOrDareConfig;
  roundNumber: number;
  spinSeq: number;
  selectedPlayerId: string | null;
  selectedPlayerIndex: number | null;
  wheelPlayerIds: string[];
  currentChoice: TruthOrDareChoice | null;
  currentPrompt: TruthOrDarePromptCard | null;
  rerollCount: number;
  history: TruthOrDareHistoryItem[];
  stats: Record<string, TruthOrDarePlayerStat>;
  canSpin: boolean;
  canActCurrent: boolean;
}

export type TruthOrDareAction =
  | { type: 'spin'; payload?: { targetPlayerId?: unknown } }
  | {
      type: 'set-prompt';
      payload?: {
        choice?: unknown;
        text?: unknown;
        relation?: unknown;
        intensity?: unknown;
        origin?: unknown;
        isReroll?: unknown;
      };
    }
  | { type: 'complete-round'; payload?: { status?: unknown } }
  | { type: 'reselect-player'; payload?: unknown };

export const truthOrDareModule: GameModule<
  TruthOrDareConfig,
  TruthOrDareServerState,
  TruthOrDareClientState,
  TruthOrDareAction
> = {
  meta: {
    id: 'truth-or-dare',
    name: '真心话大冒险',
    category: 'party',
    tagline: '转盘随机抽人挑战真心话或大冒险，AI 按关系尺度定制题目',
    description:
      '转盘随机点名，选中玩家自选真心话或大冒险，AI 结合聚会关系与尺度实时定制题目，支持一键换题',
    minPlayers: 2,
    maxPlayers: 12,
    estimatedMinutes: '10-20 分钟',
    tags: ['AI 定制', '破冰社交', '转盘抽选'],
    aiPowered: true,
    status: 'ready'
  },

  configSchema: truthOrDareConfigSchema,

  defaultConfig: {
    relation: 'friends',
    intensity: 'mild',
    source: 'ai',
    allowAnySpin: false
  },

  configFields: [
    {
      key: 'relation',
      label: '聚会关系场景',
      description: '决定题目的聊天尺度与互动氛围',
      type: 'select',
      options: [
        { label: '普通朋友（破冰自然）', value: 'friends' },
        { label: '熟人死党（互损爆笑）', value: 'besties' },
        { label: '情侣升温（心动互动）', value: 'couple' },
        { label: '微醺酒局（热闹放开）', value: 'drinking' }
      ]
    },
    {
      key: 'intensity',
      label: '题目尺度档位',
      type: 'select',
      options: [
        { label: '温和轻松（聚会通用）', value: 'mild' },
        { label: '刺激加码（高能热场）', value: 'spicy' }
      ]
    },
    {
      key: 'source',
      label: '出题方式',
      type: 'select',
      options: [
        { label: 'AI 实时定制（异常自动降级本地）', value: 'ai' },
        { label: '仅内置精选 48 题', value: 'builtin' }
      ]
    },
    {
      key: 'allowAnySpin',
      label: '允许全员转动转盘',
      description: '关闭时仅房主可转动转盘抽人',
      type: 'boolean'
    }
  ] satisfies GameConfigField[],

  createInitialState({ players, config, now }) {
    const parsed = truthOrDareConfigSchema.parse(config);
    const stats: Record<string, TruthOrDarePlayerStat> = {};
    for (const p of players) {
      stats[p.id] = { truthCount: 0, dareCount: 0, skipCount: 0 };
    }

    return {
      stage: 'idle',
      config: parsed,
      roundNumber: 0,
      spinSeq: 0,
      selectedPlayerId: null,
      lastSelectedPlayerId: null,
      selectedPlayerIndex: null,
      wheelPlayerIds: players.map((p) => p.id),
      currentChoice: null,
      currentPrompt: null,
      rerollCount: 0,
      history: [],
      stats,
      startedAt: now
    };
  },

  reduce(state, action, context) {
    switch (action.type) {
      case 'spin': {
        if (!context.isAdmin && !state.config.allowAnySpin) {
          return {
            state,
            toast: { level: 'error', message: '当前仅房主可以转动转盘' }
          };
        }
        if (state.stage !== 'idle') {
          return {
            state,
            toast: { level: 'warn', message: '请先完成或结束当前这一轮' }
          };
        }
        if (context.players.length === 0) {
          return {
            state,
            toast: { level: 'warn', message: '房间内暂无可抽选的玩家' }
          };
        }

        const wheelPlayerIds = context.players.map((p) => p.id);
        const requestedTarget =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { targetPlayerId?: unknown }).targetPlayerId
            : undefined;

        let chosenId: string;
        if (
          context.isAdmin &&
          typeof requestedTarget === 'string' &&
          wheelPlayerIds.includes(requestedTarget)
        ) {
          chosenId = requestedTarget;
        } else {
          const candidates =
            wheelPlayerIds.length >= 2 && state.lastSelectedPlayerId
              ? wheelPlayerIds.filter((id) => id !== state.lastSelectedPlayerId)
              : wheelPlayerIds;
          chosenId = candidates[Math.floor(Math.random() * candidates.length)]!;
        }

        const selectedIndex = wheelPlayerIds.indexOf(chosenId);
        const chosenName =
          context.players.find((p) => p.id === chosenId)?.name ?? '幸运玩家';

        return {
          state: {
            ...state,
            stage: 'choosing',
            roundNumber: state.roundNumber + 1,
            spinSeq: state.spinSeq + 1,
            selectedPlayerId: chosenId,
            selectedPlayerIndex: selectedIndex,
            wheelPlayerIds,
            currentChoice: null,
            currentPrompt: null,
            rerollCount: 0
          },
          toast: { level: 'info', message: `转盘已锁定 ${chosenName}，请选真心话或大冒险` }
        };
      }

      case 'set-prompt': {
        if (!state.selectedPlayerId) return { state };
        const p = (action.payload ?? {}) as Record<string, unknown>;
        const isReroll = Boolean(p.isReroll);
        if (isReroll ? state.stage !== 'prompt' : state.stage !== 'choosing') {
          return { state };
        }
        const choice: TruthOrDareChoice = p.choice === 'dare' ? 'dare' : 'truth';
        const text = typeof p.text === 'string' ? p.text.trim() : '';
        if (!text) return { state };

        const relation: TruthOrDareRelation =
          p.relation === 'besties' || p.relation === 'couple' || p.relation === 'drinking'
            ? p.relation
            : 'friends';
        const intensity: TruthOrDareIntensity = p.intensity === 'spicy' ? 'spicy' : 'mild';
        const origin: TruthOrDareOrigin =
          p.origin === 'ai' || p.origin === 'ai-fallback' ? p.origin : 'builtin';

        return {
          state: {
            ...state,
            stage: 'prompt',
            currentChoice: choice,
            currentPrompt: {
              text,
              choice,
              relation,
              intensity,
              origin
            },
            rerollCount: isReroll ? state.rerollCount + 1 : 0
          },
          toast: isReroll
            ? { level: 'info', message: '已为你换了一道新题目' }
            : undefined
        };
      }

      case 'complete-round': {
        if (state.stage !== 'prompt' || !state.selectedPlayerId || !state.currentPrompt) {
          return {
            state,
            toast: { level: 'warn', message: '当前还没有待完成的题目' }
          };
        }
        if (!context.isAdmin && context.playerId !== state.selectedPlayerId) {
          return {
            state,
            toast: { level: 'error', message: '只有被选中玩家或房主可以结算本轮' }
          };
        }

        const rawStatus =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { status?: unknown }).status
            : undefined;
        const status: 'completed' | 'skipped' = rawStatus === 'skipped' ? 'skipped' : 'completed';

        const pid = state.selectedPlayerId;
        const prevStat = state.stats[pid] ?? { truthCount: 0, dareCount: 0, skipCount: 0 };
        const nextStat: TruthOrDarePlayerStat = {
          truthCount:
            status === 'completed' && state.currentPrompt.choice === 'truth'
              ? prevStat.truthCount + 1
              : prevStat.truthCount,
          dareCount:
            status === 'completed' && state.currentPrompt.choice === 'dare'
              ? prevStat.dareCount + 1
              : prevStat.dareCount,
          skipCount: status === 'skipped' ? prevStat.skipCount + 1 : prevStat.skipCount
        };

        const item: TruthOrDareHistoryItem = {
          id: `tod-${context.now}-${state.roundNumber}`,
          round: state.roundNumber,
          playerId: pid,
          choice: state.currentPrompt.choice,
          text: state.currentPrompt.text,
          origin: state.currentPrompt.origin,
          status,
          createdAt: context.now
        };

        const actorName = context.players.find((x) => x.id === pid)?.name ?? '玩家';
        return {
          state: {
            ...state,
            stage: 'idle',
            lastSelectedPlayerId: pid,
            selectedPlayerId: null,
            selectedPlayerIndex: null,
            currentChoice: null,
            currentPrompt: null,
            rerollCount: 0,
            history: [...state.history, item].slice(-30),
            stats: {
              ...state.stats,
              [pid]: nextStat
            }
          },
          toast: {
            level: status === 'completed' ? 'success' : 'info',
            message:
              status === 'completed'
                ? `${actorName} 已完成挑战，准备下一轮`
                : `${actorName} 选择跳过认罚，准备下一轮`
          }
        };
      }

      case 'reselect-player': {
        if (!context.isAdmin) {
          return {
            state,
            toast: { level: 'error', message: '只有房主可以取消本轮抽选' }
          };
        }
        if (state.stage === 'idle') return { state };

        return {
          state: {
            ...state,
            stage: 'idle',
            selectedPlayerId: null,
            selectedPlayerIndex: null,
            currentChoice: null,
            currentPrompt: null,
            rerollCount: 0
          },
          toast: { level: 'info', message: '已重置本轮抽选，请重新转动转盘' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    return {
      kind: 'truth-or-dare',
      stage: state.stage,
      config: state.config,
      roundNumber: state.roundNumber,
      spinSeq: state.spinSeq,
      selectedPlayerId: state.selectedPlayerId,
      selectedPlayerIndex: state.selectedPlayerIndex,
      wheelPlayerIds: state.wheelPlayerIds,
      currentChoice: state.currentChoice,
      currentPrompt: state.currentPrompt,
      rerollCount: state.rerollCount,
      history: state.history,
      stats: state.stats,
      canSpin: state.stage === 'idle' && state.config.allowAnySpin,
      canActCurrent: state.selectedPlayerId === playerId
    };
  },

  extractRecordSummary(state, players) {
    if (state.history.length === 0) {
      return null;
    }

    const completedCount = state.history.filter((h) => h.status === 'completed').length;
    const skippedCount = state.history.length - completedCount;
    const truthTotal = state.history.filter((h) => h.choice === 'truth').length;
    const dareTotal = state.history.length - truthTotal;

    const playerRows = players.map((p) => {
      const stat = state.stats[p.id] ?? { truthCount: 0, dareCount: 0, skipCount: 0 };
      return {
        playerSeatId: p.id,
        roleLabel: `真心话 ${stat.truthCount} / 大冒险 ${stat.dareCount}`,
        score: stat.truthCount + stat.dareCount,
        isWinner: null,
        detail: { ...stat }
      };
    });

    return {
      winnerSummary: `共抽选 ${state.history.length} 轮（完成 ${completedCount} 轮）`,
      topicSummary: `真心话 ${truthTotal} 次 · 大冒险 ${dareTotal} 次`,
      result: {
        totalRounds: state.history.length,
        completedCount,
        skippedCount,
        items: state.history.slice(0, 30).map((h) => ({
          round: h.round,
          playerId: h.playerId,
          choice: h.choice,
          text: h.text,
          status: h.status
        }))
      },
      players: playerRows
    };
  }
};
