import { z } from 'zod';
import type { GameConfigField, GameModule } from '@xigames/shared';
import {
  buildRoomPenaltyPool,
  drawFromPenaltyPool,
  drawInPlaceTruth,
  resolvePenaltyDisplayText,
  type ActivePenaltyDraw,
  type PenaltyPoolSeed
} from '../shared/penaltyPool.js';
import { duoSceneSchema, type DuoScene } from '../shared/duoIntimate.js';

import {
  canRerollTruth,
  createInteraction,
  projectInteraction,
  updateInteraction,
  settlePoints,
  type Interaction,
  type InteractionAction
} from './interaction.js';

export { canRerollTruth } from './interaction.js';
export const truthOrDareConfigSchema = z.object({
  truthMode: z.enum(['classic', 'guess', 'proxy', 'oral', 'bluff']).default('classic'),
  relation: z.enum(['friends', 'besties', 'couple', 'drinking']).default('drinking'),
  intensity: z.enum(['mild', 'flirt', 'spicy', 'intimate']).default('spicy'),
  spinMode: z.enum(['fair', 'random', 'weighted']).default('random'),
  escalateEvery: z.enum(['cycle', 'two-rounds']).default('two-rounds'),
  autoEscalate: z.boolean().default(false),
  scene: duoSceneSchema.default('both'),
  duoTurnMode: z.boolean().default(true),
  allowAnySpin: z.boolean().default(false)
});

export type TruthOrDareConfig = z.infer<typeof truthOrDareConfigSchema>;
export type TruthOrDareRelation = TruthOrDareConfig['relation'];
export type TruthOrDareIntensity = TruthOrDareConfig['intensity'];
export type TruthOrDareChoice = 'truth' | 'dare';
export type TruthOrDareOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type TruthOrDareStage = 'idle' | 'choosing' | 'prompt';

const TOD_INTENSITY_ORDER: readonly TruthOrDareIntensity[] = ['mild', 'flirt', 'spicy', 'intimate'];

export function resolveTruthOrDareRoundIntensity(
  config: Pick<TruthOrDareConfig, 'intensity' | 'autoEscalate'> &
    Partial<Pick<TruthOrDareConfig, 'escalateEvery'>>,
  roundNumber: number,
  completedCycles = 0
): TruthOrDareIntensity {
  if (!config.autoEscalate) return config.intensity;
  const startIdx = Math.max(0, TOD_INTENSITY_ORDER.indexOf(config.intensity));
  const step =
    config.escalateEvery === 'cycle'
      ? completedCycles
      : Math.floor(Math.max(0, roundNumber - 1) / 2);
  const resolvedIdx = Math.min(TOD_INTENSITY_ORDER.length - 1, startIdx + step);
  return TOD_INTENSITY_ORDER[resolvedIdx] ?? config.intensity;
}

function normalizeTruthOrDareIntensity(raw: unknown): TruthOrDareIntensity {
  if (raw === 'flirt' || raw === 'spicy' || raw === 'intimate') return raw;
  return 'mild';
}

export interface TruthOrDarePromptCard {
  scene?: DuoScene;
  options?: string[];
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
  choice: TruthOrDareChoice | null;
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
  interaction: Interaction | null;
  version: string;
  points: Record<string, number>;
  stage: TruthOrDareStage;
  config: TruthOrDareConfig;
  roundNumber: number;
  spinSeq: number;
  coveredIds: string[];
  completedCycles: number;
  selectedPlayerId: string | null;
  lastSelectedPlayerId: string | null;
  selectedPlayerIndex: number | null;
  wheelPlayerIds: string[];
  currentChoice: TruthOrDareChoice | null;
  currentPrompt: TruthOrDarePromptCard | null;
  rerollCount: number;
  history: TruthOrDareHistoryItem[];
  choiceTotals: Record<TruthOrDareChoice, number>;
  stats: Record<string, TruthOrDarePlayerStat>;
  consentConfirmedIds: string[];
  consentUnlocked: boolean;
  usedPenaltyIds?: string[];
  customPenalties?: string[];
  penaltyNonAlcohol?: boolean;
  activeSkipPenalty?: ActivePenaltyDraw | null;
  startedAt: number;
}

export interface TruthOrDareClientState {
  kind: 'truth-or-dare';
  interaction: ReturnType<typeof projectInteraction>;
  version: string;
  points: Record<string, number>;
  stage: TruthOrDareStage;
  config: TruthOrDareConfig;
  effectiveIntensity: TruthOrDareIntensity;
  nextIntensity: TruthOrDareIntensity | null;
  coveredCount: number;
  completedCycles: number;
  isDuoMode: boolean;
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
  consentConfirmedIds: string[];
  consentUnlocked: boolean;
  canSpin: boolean;
  canActCurrent: boolean;
  penaltyNonAlcohol?: boolean;
  activeSkipPenalty?: ActivePenaltyDraw | null;
}

export type TruthOrDareAction =
  | InteractionAction
  | { type: 'spin'; payload?: { targetPlayerId?: unknown } }
  | {
      type: 'set-prompt';
      payload?: {
        options?: unknown;
        choice?: unknown;
        text?: unknown;
        relation?: unknown;
        intensity?: unknown;
        origin?: unknown;
        isReroll?: unknown;
      };
    }
  | {
      type: 'complete-round';
      payload?: { version?: unknown; status?: unknown; softPenalty?: unknown; reason?: unknown };
    }
  | { type: 'draw-skip-penalty'; payload?: { triggerKey?: unknown; nonAlcohol?: unknown } }
  | { type: 'reroll-skip-penalty'; payload?: { triggerKey?: unknown } }
  | { type: 'draw-skip-truth'; payload?: { triggerKey?: unknown } }
  | { type: 'toggle-skip-nonalcohol'; payload?: { nonAlcohol?: unknown } }
  | { type: 'confirm-skip-penalty'; payload?: { triggerKey?: unknown; skipped?: unknown } }
  | { type: 'reselect-player'; payload?: { version?: unknown } }
  | { type: 'confirm-consent'; payload?: unknown };

function drawPlayer(state: TruthOrDareServerState): string {
  // 从剩余席位逐次等概率抽取，等价于按圈洗牌，取消时无需回滚队列
  const candidates = state.wheelPlayerIds.filter(
    (id) =>
      id !== state.lastSelectedPlayerId &&
      (state.config.spinMode !== 'fair' || !state.coveredIds.includes(id))
  );
  if (state.config.spinMode !== 'weighted')
    return candidates[Math.floor(Math.random() * candidates.length)]!;
  const weights = candidates.map((id) => {
    const stat = state.stats[id]!;
    return 1 / (1 + stat.truthCount + stat.dareCount + stat.skipCount);
  });
  let cursor = Math.random() * weights.reduce((sum, w) => sum + w, 0);
  for (const [i, weight] of weights.entries()) {
    cursor -= weight;
    if (cursor < 0) return candidates[i]!;
  }
  return candidates[candidates.length - 1]!;
}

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
    tagline: '转盘随机点名挑战真心话或大冒险，按聚会关系与尺度层层升温',
    description:
      '转盘随机点名，选中玩家自选真心话或大冒险，AI 结合聚会关系与尺度实时定制题目，支持一键换题',
    minPlayers: 2,
    maxPlayers: 12,
    estimatedMinutes: '10-20 分钟',
    tags: ['破冰社交', '转盘抽选', '聚会互动'],
    aiPowered: true,
    status: 'ready'
  },

  configSchema: truthOrDareConfigSchema,

  defaultConfig: {
    truthMode: 'classic',
    relation: 'drinking',
    intensity: 'spicy',
    spinMode: 'fair',
    escalateEvery: 'cycle',
    autoEscalate: false,
    scene: 'both' as DuoScene,
    duoTurnMode: true,
    allowAnySpin: false
  },

  configFields: [
    {
      key: 'truthMode',
      label: '真心话玩法',
      type: 'select',
      description: '只影响真心话，大冒险照常进行',
      options: [
        { label: '经典开放题', value: 'classic' },
        { label: '全员竞猜', value: 'guess' },
        { label: '熟人补刀 · 选择题', value: 'proxy' },
        { label: '熟人补刀 · 口头题', value: 'oral' },
        { label: '真假回答', value: 'bluff' }
      ]
    },
    {
      key: 'relation',
      label: '聚会关系场景',
      description: '决定题目的酒局尺度、熟人互损深度与夫妻/伴侣互动氛围',
      type: 'select',
      options: [
        { label: '微醺酒局（罚酒起哄、放开畅聊）', value: 'drinking' },
        { label: '老友死党（夫妻吐槽、黑历史互坑）', value: 'besties' },
        { label: '饭局熟人（成年人破冰、八卦互损）', value: 'friends' },
        { label: '夫妻情侣（亲密升温、直球挑逗）', value: 'couple' }
      ]
    },
    {
      key: 'intensity',
      label: '起始尺度档位',
      description: '四档温度从饭局热身直达深夜重口，配合自动升温更带感',
      type: 'select',
      options: [
        { label: '一档 · 饭局热身（八卦互损、轻度罚酒）', value: 'mild' },
        { label: '二档 · 微醺撩拨（前任往事、婚恋试探）', value: 'flirt' },
        { label: '三档 · 熟人高能（荤素搭配、夫妻互坑）', value: 'spicy' },
        { label: '四档 · 深夜放飞（重口直白、无保留两性）', value: 'intimate' }
      ]
    },
    {
      key: 'spinMode',
      label: '抽人方式',
      type: 'select',
      description: '自动抽选避开上次结算者，双人攻守以外的模式支持房主点名',
      options: [
        { label: '公平轮转（每圈每人一次）', value: 'fair' },
        { label: '权重随机（优先少玩的人）', value: 'weighted' },
        { label: '经典随机', value: 'random' }
      ]
    },
    {
      key: 'escalateEvery',
      label: '升温节奏',
      type: 'select',
      description: '开启自动升温后生效，完成和跳过都计入',
      options: [
        { label: '全员各玩一次升一档', value: 'cycle' },
        { label: '每两轮升一档', value: 'two-rounds' }
      ]
    },
    {
      key: 'autoEscalate',
      label: '自动升温',
      description: '按所选节奏升温，最高四档',
      type: 'boolean'
    },
    {
      key: 'scene',
      label: '互动场景适配',
      description: '线上连麦自动过滤纯肢体大冒险，切换为声音与语言挑逗',
      type: 'select',
      options: [
        { label: '智能通用（线下 + 连麦）', value: 'both' },
        { label: '面对面贴贴（线下同屏）', value: 'offline' },
        { label: '线上连麦（远程语音）', value: 'online' }
      ]
    },
    {
      key: 'duoTurnMode',
      label: '双人攻守轮换模式',
      description: '2 人游玩时自动交替轮换出题，免去多余转盘步骤',
      type: 'boolean'
    },
    {
      key: 'allowAnySpin',
      label: '允许全员转动转盘',
      description: '关闭时仅房主可转动转盘抽人',
      type: 'boolean'
    }
  ] satisfies GameConfigField[],

  createInitialState({ players, config, now, seed }) {
    const parsed = truthOrDareConfigSchema.parse(config);
    const penaltySeed =
      seed && typeof seed === 'object' && 'penaltyPool' in seed
        ? ((seed as { penaltyPool?: PenaltyPoolSeed }).penaltyPool ?? {})
        : {};
    const stats: Record<string, TruthOrDarePlayerStat> = {};
    for (const p of players) {
      stats[p.id] = { truthCount: 0, dareCount: 0, skipCount: 0 };
    }

    return {
      stage: 'idle',
      config: parsed,
      version: `${now}:idle`,
      interaction: null,
      points: Object.fromEntries(players.map((p) => [p.id, 0])),
      roundNumber: 0,
      spinSeq: 0,
      selectedPlayerId: null,
      lastSelectedPlayerId: null,
      coveredIds: [],
      completedCycles: 0,
      selectedPlayerIndex: null,
      wheelPlayerIds: players.map((p) => p.id),
      currentChoice: null,
      currentPrompt: null,
      rerollCount: 0,
      history: [],
      choiceTotals: { truth: 0, dare: 0 },
      stats,
      consentConfirmedIds: [],
      consentUnlocked: false,
      usedPenaltyIds: Array.isArray(penaltySeed.usedPenaltyIds)
        ? [...penaltySeed.usedPenaltyIds]
        : [],
      customPenalties: Array.isArray(penaltySeed.customPenalties)
        ? [...penaltySeed.customPenalties]
        : [],
      penaltyNonAlcohol: penaltySeed.nonAlcohol === true,
      activeSkipPenalty: null,
      startedAt: now
    };
  },

  reduce(state, action, context) {
    if (
      state.config.truthMode !== 'classic' &&
      (action.type === 'complete-round' || action.type === 'reselect-player') &&
      action.payload?.version !== state.version
    )
      return { state };
    switch (action.type) {
      case 'spoken':
      case 'compare-answers':
      case 'finish-follow-up':
      case 'reveal-answer':
      case 'lock-answer':
      case 'end-vote':
      case 'truth-timeout':
        return { state: updateInteraction(state, action, context) };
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

        const { wheelPlayerIds } = state;
        const requestedTarget =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { targetPlayerId?: unknown }).targetPlayerId
            : undefined;

        let chosenId: string;
        if (
          context.isAdmin &&
          !(wheelPlayerIds.length === 2 && state.config.duoTurnMode) &&
          typeof requestedTarget === 'string' &&
          wheelPlayerIds.includes(requestedTarget)
        ) {
          chosenId = requestedTarget;
        } else {
          chosenId = drawPlayer(state);
        }

        const selectedIndex = wheelPlayerIds.indexOf(chosenId);
        const isDuoMode = wheelPlayerIds.length === 2 && state.config.duoTurnMode;
        const chosenName = context.players.find((p) => p.id === chosenId)?.name ?? '幸运玩家';

        return {
          state: {
            ...state,
            stage: 'choosing',
            version: `${state.startedAt}:${state.spinSeq + 1}`,
            roundNumber: state.roundNumber + 1,
            spinSeq: state.spinSeq + 1,
            selectedPlayerId: chosenId,
            selectedPlayerIndex: selectedIndex,
            wheelPlayerIds,
            currentChoice: null,
            currentPrompt: null,
            rerollCount: 0
          },
          toast: {
            level: 'info',
            message: isDuoMode
              ? `攻守轮换到 ${chosenName}，请选真心话或大冒险`
              : `转盘已锁定 ${chosenName}，请选真心话或大冒险`
          }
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
        if (!text || (isReroll && !canRerollTruth(state))) return { state };
        const mode = choice === 'truth' ? state.config.truthMode : 'classic';
        const interactive = mode === 'guess' || mode === 'proxy';
        const options = interactive
          ? z.array(z.string().trim().min(1).max(80)).min(2).max(4).safeParse(p.options).data
          : undefined;
        if (interactive && (!options || new Set(options).size !== options.length)) return { state };

        const relation: TruthOrDareRelation =
          p.relation === 'besties' || p.relation === 'couple' || p.relation === 'drinking'
            ? p.relation
            : 'friends';
        const intensity = normalizeTruthOrDareIntensity(p.intensity);
        const origin: TruthOrDareOrigin =
          p.origin === 'ai' || p.origin === 'ai-fallback' ? p.origin : 'builtin';

        return {
          state: {
            ...state,
            stage: 'prompt',
            version: `${state.startedAt}:${state.spinSeq}:${isReroll ? state.rerollCount + 1 : 0}`,
            interaction: mode === 'classic' ? null : createInteraction(state),
            currentChoice: choice,
            currentPrompt: {
              ...(options ? { options, scene: state.config.scene } : {}),
              ...(mode === 'bluff' ? { options: ['真话', '假话'] } : {}),
              text,
              choice,
              relation,
              intensity,
              origin
            },
            rerollCount: isReroll ? state.rerollCount + 1 : 0
          },
          toast: isReroll ? { level: 'info', message: '已为你换了一道新题目' } : undefined
        };
      }

      case 'complete-round': {
        const absent =
          context.isAdmin &&
          action.payload?.status === 'skipped' &&
          action.payload.reason === 'absent';
        const hasPrompt = state.stage === 'prompt' && state.currentPrompt;
        if (!state.selectedPlayerId || (!hasPrompt && !(state.stage === 'choosing' && absent))) {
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

        const softPenalty = Boolean(action.payload?.softPenalty);
        const status = action.payload?.status === 'skipped' ? 'skipped' : 'completed';
        if (status === 'completed' && state.interaction && state.interaction.phase !== 'revealed')
          return { state };
        const pid = state.selectedPlayerId;
        const covered = new Set(state.coveredIds).add(pid);
        const cycleDone = covered.size === state.wheelPlayerIds.length;
        const choice = state.currentPrompt?.choice ?? null;
        const prevStat = state.stats[pid] ?? { truthCount: 0, dareCount: 0, skipCount: 0 };
        const nextStat: TruthOrDarePlayerStat = {
          truthCount:
            status === 'completed' && choice === 'truth'
              ? prevStat.truthCount + 1
              : prevStat.truthCount,
          dareCount:
            status === 'completed' && choice === 'dare'
              ? prevStat.dareCount + 1
              : prevStat.dareCount,
          skipCount: status === 'skipped' ? prevStat.skipCount + 1 : prevStat.skipCount
        };

        const item: TruthOrDareHistoryItem = {
          id: `tod-${context.now}-${state.roundNumber}`,
          round: state.roundNumber,
          playerId: pid,
          choice,
          text: absent ? '玩家暂离，房主跳过本轮' : state.currentPrompt!.text,
          origin: state.currentPrompt?.origin ?? 'builtin',
          status,
          createdAt: context.now
        };

        const actorName = context.players.find((x) => x.id === pid)?.name ?? '玩家';
        return {
          state: {
            ...state,
            stage: 'idle',
            version: `${state.startedAt}:${state.spinSeq}:idle`,
            interaction: null,
            points: status === 'completed' ? settlePoints(state) : state.points,
            lastSelectedPlayerId: pid,
            coveredIds: cycleDone ? [] : [...covered],
            completedCycles: state.completedCycles + Number(cycleDone),
            selectedPlayerId: null,
            selectedPlayerIndex: null,
            currentChoice: null,
            currentPrompt: null,
            rerollCount: 0,
            activeSkipPenalty: null,
            history: [...state.history, item].slice(-30),
            choiceTotals: choice
              ? { ...state.choiceTotals, [choice]: state.choiceTotals[choice] + 1 }
              : state.choiceTotals,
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
                : absent
                  ? `${actorName} 暂离，房主已跳过本轮`
                  : softPenalty
                    ? `${actorName} 选择自罚一杯代过，准备下一轮`
                    : `${actorName} 选择跳过认罚，准备下一轮`
          }
        };
      }

      case 'draw-skip-penalty': {
        if (state.stage !== 'prompt' || !state.selectedPlayerId || !state.currentPrompt) {
          return { state, toast: { level: 'warn', message: '当前没有可跳过的题目' } };
        }
        if (!context.isAdmin && context.playerId !== state.selectedPlayerId) {
          return { state, toast: { level: 'error', message: '仅当前玩家或房主可抽取跳过惩罚' } };
        }
        const p = (action.payload ?? {}) as { triggerKey?: unknown; nonAlcohol?: unknown };
        const triggerKey =
          typeof p.triggerKey === 'string' && p.triggerKey.trim()
            ? p.triggerKey.trim()
            : `tod-${state.startedAt}-r${state.roundNumber}`;
        if (state.activeSkipPenalty?.triggerKey === triggerKey) {
          return { state };
        }
        const nonAlcoholOnly =
          typeof p.nonAlcohol === 'boolean' ? p.nonAlcohol : state.penaltyNonAlcohol === true;
        const pool = buildRoomPenaltyPool(state.customPenalties ?? []);
        const drawn = drawFromPenaltyPool(pool, state.usedPenaltyIds ?? [], {
          filter: {
            playerCount: context.players.length,
            nonAlcoholOnly
          }
        });
        if (drawn.exhausted || !drawn.item) {
          return { state, toast: { level: 'warn', message: '暂无可用惩罚，可直接跳过本轮' } };
        }
        const targetName = context.players.find((pl) => pl.id === state.selectedPlayerId)?.name;
        const active: ActivePenaltyDraw = {
          triggerKey,
          source: 'pool',
          itemId: drawn.item.id,
          category: drawn.item.category,
          text: drawn.displayText,
          originalText: drawn.item.text,
          ...(drawn.item.nonAlcoholAlternative
            ? { nonAlcoholAlternative: drawn.item.nonAlcoholAlternative }
            : {}),
          involvesAlcohol: drawn.item.involvesAlcohol,
          nonAlcoholApplied: drawn.nonAlcoholApplied,
          isCustom: Boolean(drawn.item.isCustom),
          targetPlayerId: state.selectedPlayerId,
          ...(targetName ? { targetPlayerName: targetName } : {}),
          rerollCount: 0,
          poolRotated: drawn.rotated,
          createdAt: context.now
        };
        return {
          state: {
            ...state,
            penaltyNonAlcohol: nonAlcoholOnly,
            usedPenaltyIds: drawn.usedIds,
            activeSkipPenalty: active
          },
          toast: drawn.rotated
            ? { level: 'info', message: '本场惩罚池已轮完重新洗牌，已抽取跳过惩罚' }
            : { level: 'info', message: '已从统一惩罚池抽取跳过惩罚' }
        };
      }

      case 'reroll-skip-penalty': {
        const cur = state.activeSkipPenalty;
        if (state.stage !== 'prompt' || !cur) return { state };
        if (!context.isAdmin && context.playerId !== state.selectedPlayerId) {
          return { state, toast: { level: 'error', message: '仅当前玩家或房主可更换惩罚' } };
        }
        const p = (action.payload ?? {}) as { triggerKey?: unknown };
        if (typeof p.triggerKey === 'string' && p.triggerKey && p.triggerKey !== cur.triggerKey) {
          return { state };
        }
        const pool = buildRoomPenaltyPool(state.customPenalties ?? []);
        const drawn = drawFromPenaltyPool(pool, state.usedPenaltyIds ?? [], {
          filter: {
            playerCount: context.players.length,
            nonAlcoholOnly: state.penaltyNonAlcohol === true
          },
          excludeId: cur.itemId
        });
        if (drawn.exhausted || !drawn.item) {
          return { state, toast: { level: 'warn', message: '暂无其他可用惩罚' } };
        }
        return {
          state: {
            ...state,
            usedPenaltyIds: drawn.usedIds,
            activeSkipPenalty: {
              ...cur,
              source: 'pool',
              itemId: drawn.item.id,
              category: drawn.item.category,
              text: drawn.displayText,
              originalText: drawn.item.text,
              ...(drawn.item.nonAlcoholAlternative
                ? { nonAlcoholAlternative: drawn.item.nonAlcoholAlternative }
                : { nonAlcoholAlternative: undefined }),
              involvesAlcohol: drawn.item.involvesAlcohol,
              nonAlcoholApplied: drawn.nonAlcoholApplied,
              isCustom: Boolean(drawn.item.isCustom),
              rerollCount: cur.rerollCount + 1,
              poolRotated: drawn.rotated
            }
          },
          toast: { level: 'info', message: '已更换一条跳过惩罚' }
        };
      }

      case 'draw-skip-truth': {
        const cur = state.activeSkipPenalty;
        if (state.stage !== 'prompt' || !cur) return { state };
        if (!context.isAdmin && context.playerId !== state.selectedPlayerId) {
          return { state, toast: { level: 'error', message: '仅当前玩家或房主可切换真心话' } };
        }
        const p = (action.payload ?? {}) as { triggerKey?: unknown };
        if (typeof p.triggerKey === 'string' && p.triggerKey && p.triggerKey !== cur.triggerKey) {
          return { state };
        }
        const truth = drawInPlaceTruth(state.usedPenaltyIds ?? [], cur.itemId);
        return {
          state: {
            ...state,
            usedPenaltyIds: truth.usedIds,
            activeSkipPenalty: {
              ...cur,
              source: 'truth',
              itemId: truth.id,
              category: 'truth',
              text: truth.text,
              originalText: truth.text,
              involvesAlcohol: false,
              nonAlcoholApplied: false,
              isCustom: false,
              rerollCount: cur.rerollCount + 1,
              poolRotated: truth.rotated
            }
          },
          toast: { level: 'info', message: '已切换为原位真心话替代跳过惩罚' }
        };
      }

      case 'toggle-skip-nonalcohol': {
        if (!context.isAdmin && context.playerId !== state.selectedPlayerId) return { state };
        const p = (action.payload ?? {}) as { nonAlcohol?: unknown };
        const nextNonAlcohol =
          typeof p.nonAlcohol === 'boolean' ? p.nonAlcohol : !(state.penaltyNonAlcohol === true);
        let nextActive = state.activeSkipPenalty ?? null;
        if (nextActive && nextActive.source === 'pool' && nextActive.involvesAlcohol) {
          const pool = buildRoomPenaltyPool(state.customPenalties ?? []);
          const item = pool.find((x) => x.id === nextActive!.itemId);
          if (item) {
            const resolved = resolvePenaltyDisplayText(item, nextNonAlcohol);
            nextActive = {
              ...nextActive,
              text: resolved.displayText,
              nonAlcoholApplied: resolved.nonAlcoholApplied
            };
          }
        }
        return {
          state: {
            ...state,
            penaltyNonAlcohol: nextNonAlcohol,
            activeSkipPenalty: nextActive
          }
        };
      }

      case 'confirm-skip-penalty': {
        const cur = state.activeSkipPenalty;
        if (state.stage !== 'prompt' || !state.selectedPlayerId || !state.currentPrompt || !cur) {
          return { state };
        }
        if (!context.isAdmin && context.playerId !== state.selectedPlayerId) {
          return { state, toast: { level: 'error', message: '仅当前玩家或房主可确认惩罚' } };
        }
        const p = (action.payload ?? {}) as { triggerKey?: unknown; skipped?: unknown };
        if (typeof p.triggerKey === 'string' && p.triggerKey && p.triggerKey !== cur.triggerKey) {
          return { state };
        }
        return truthOrDareModule.reduce(
          { ...state, activeSkipPenalty: null },
          {
            type: 'complete-round',
            payload: { status: 'skipped', softPenalty: p.skipped !== true }
          },
          context
        );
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
            version: `${state.startedAt}:${state.spinSeq}:idle`,
            interaction: null,
            roundNumber: state.roundNumber - 1,
            selectedPlayerId: null,
            selectedPlayerIndex: null,
            currentChoice: null,
            currentPrompt: null,
            activeSkipPenalty: null,
            rerollCount: 0
          },
          toast: { level: 'info', message: '已重置本轮抽选，请重新转动转盘' }
        };
      }

      case 'confirm-consent': {
        const confirmed = new Set(state.consentConfirmedIds);
        confirmed.add(context.playerId);
        const nextIds = [...confirmed];
        const required = Math.min(2, Math.max(1, context.players.length));
        const unlocked = nextIds.length >= required;
        return {
          state: {
            ...state,
            consentConfirmedIds: nextIds,
            consentUnlocked: unlocked
          },
          toast: unlocked
            ? { level: 'success', message: '双方已达成共识，高能升温已解锁' }
            : { level: 'info', message: '已确认，等待对方长按解锁' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const nextRound = state.stage === 'idle' ? state.roundNumber + 1 : state.roundNumber;
    const effectiveIntensity = resolveTruthOrDareRoundIntensity(
      state.config,
      Math.max(1, nextRound),
      state.completedCycles
    );
    const isDuoMode = state.wheelPlayerIds.length === 2 && state.config.duoTurnMode;

    return {
      kind: 'truth-or-dare',
      version: state.version,
      points: state.points,
      interaction: projectInteraction(state, playerId),
      stage: state.stage,
      config: state.config,
      effectiveIntensity,
      nextIntensity: state.config.autoEscalate
        ? (TOD_INTENSITY_ORDER[TOD_INTENSITY_ORDER.indexOf(effectiveIntensity) + 1] ?? null)
        : null,
      coveredCount: state.coveredIds.length,
      completedCycles: state.completedCycles,
      isDuoMode,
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
      consentConfirmedIds: state.consentConfirmedIds,
      consentUnlocked: state.consentUnlocked,
      canSpin: state.stage === 'idle' && state.config.allowAnySpin,
      canActCurrent: state.selectedPlayerId === playerId,
      penaltyNonAlcohol: state.penaltyNonAlcohol ?? false,
      activeSkipPenalty: state.activeSkipPenalty ?? null
    };
  },

  extractRecordSummary(state, players) {
    const { truth: truthTotal, dare: dareTotal } = state.choiceTotals;
    const totalRounds = state.roundNumber - Number(state.stage !== 'idle');
    if (totalRounds === 0) return null;
    const skippedCount = Object.values(state.stats).reduce((sum, stat) => sum + stat.skipCount, 0);
    const completedCount = totalRounds - skippedCount;

    const playerRows = players.map((p) => {
      const stat = state.stats[p.id] ?? { truthCount: 0, dareCount: 0, skipCount: 0 };
      return {
        playerSeatId: p.id,
        roleLabel: `真心话 ${stat.truthCount} / 大冒险 ${stat.dareCount}`,
        score:
          state.config.truthMode === 'guess' || state.config.truthMode === 'bluff'
            ? (state.points[p.id] ?? 0)
            : stat.truthCount + stat.dareCount,
        isWinner: null,
        detail: { ...stat }
      };
    });

    return {
      winnerSummary: `共抽选 ${totalRounds} 轮（完成 ${completedCount} 轮）`,
      topicSummary: `真心话 ${truthTotal} 次 · 大冒险 ${dareTotal} 次`,
      result: {
        totalRounds,
        completedCount,
        skippedCount,
        items: state.history.map((h) => ({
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
