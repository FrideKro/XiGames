import { z } from 'zod';
import type { GameConfigField, GameModule } from '@xigames/shared';

export const partyToolboxConfigSchema = z.object({
  wheelRule: z.enum(['random', 'cycle']).default('random'),
  defaultTab: z.enum(['wheel', 'touch', 'scoreboard']).default('wheel'),
  initialScore: z.number().int().min(0).max(10000).default(0),
  allowAllEditScore: z.boolean().default(true)
});

export type PartyToolboxConfig = z.infer<typeof partyToolboxConfigSchema>;
export type PartyToolboxTab = PartyToolboxConfig['defaultTab'];
export type WheelMode = 'players' | 'custom';

export interface WheelResult {
  mode: WheelMode;
  targetIndex: number;
  label: string;
  itemsSnapshot: string[];
  playerId?: string;
  createdAt: number;
}

export interface ScoreEntry {
  entryId: string;
  playerId?: string;
  name: string;
  avatar: string;
  score: number;
}

export interface ScoreChangeDetail {
  entryId: string;
  entryName: string;
  delta: number;
  scoreAfter: number;
}

export interface ScoreTransaction {
  id: string;
  type: 'adjust' | 'transfer';
  changes: ScoreChangeDetail[];
  actorId: string;
  summary: string;
  createdAt: number;
}

interface WheelProgress {
  wheelRule: PartyToolboxConfig['wheelRule'];
  wheelRevision: number;
  drawnPlayerIds: string[];
  drawnCustomIndices: number[];
}

export interface PartyToolboxServerState extends WheelProgress {
  defaultTab: PartyToolboxTab;
  initialScore: number;
  allowAllEditScore: boolean;
  wheelMode: WheelMode;
  customWheelItems: string[];
  lastCustomEditorId?: string;
  wheelSpinSeq: number;
  wheelPlayerIds: string[];
  wheelLastResult: WheelResult | null;
  wheelHistory: Array<{ id: string; label: string; createdAt: number }>;
  scoreEntries: ScoreEntry[];
  removedPlayerScores: Record<string, number>;
  scoreTransactions: ScoreTransaction[];
  startedAt: number;
}

// 旧版快照没有按圈进度和版本号，仍可使用普通随机转盘
export interface PartyToolboxClientState extends Partial<WheelProgress> {
  kind: 'party-toolbox';
  defaultTab: PartyToolboxTab;
  initialScore: number;
  allowAllEditScore: boolean;
  wheelMode: WheelMode;
  customWheelItems: string[];
  wheelSpinSeq: number;
  wheelPlayerIds: string[];
  wheelLastResult: WheelResult | null;
  wheelHistory: Array<{ id: string; label: string; createdAt: number }>;
  scoreEntries: ScoreEntry[];
  scoreTransactions: ScoreTransaction[];
  customItemsEditedByMe?: boolean;
  canEdit: boolean;
}

export type PartyToolboxAction =
  | { type: 'set-wheel-rule'; payload?: { rule?: unknown; revision?: number } }
  | { type: 'reset-wheel'; payload?: { revision?: number } }
  | { type: 'set-wheel-mode'; payload?: { mode?: unknown; revision?: number } }
  | { type: 'set-custom-wheel-items'; payload?: { items?: unknown; revision?: number } }
  | { type: 'spin-wheel'; payload?: { targetIndex?: unknown; revision?: number } }
  | { type: 'adjust-score'; payload?: { entryId?: unknown; delta?: unknown; note?: unknown } }
  | {
      type: 'transfer-score';
      payload?: { fromEntryId?: unknown; toEntryId?: unknown; amount?: unknown; note?: unknown };
    }
  | { type: 'undo-score'; payload?: unknown }
  | { type: 'add-score-entry'; payload?: { name?: unknown; avatar?: unknown } }
  | { type: 'remove-score-entry'; payload?: { entryId?: unknown } }
  | { type: 'sync-room-players'; payload?: unknown }
  | { type: 'reset-scores'; payload?: unknown };

const DEFAULT_CUSTOM_WHEEL_ITEMS = [
  '自罚一杯',
  '指定一人喝',
  '高能真心话',
  '发个拼手气红包',
  '左右邻座陪喝半杯',
  '免死金牌'
];

const EXTRA_AVATARS = ['🔥', '⚡', '🎯', '🎲', '🃏', '🏆', '💎', '🌟'] as const;

// 只同步席位，断线和改名不改变当圈资格，积分板仍由玩家手动同步
export function syncToolboxWheelPlayers(
  state: PartyToolboxServerState,
  players: readonly { id: string }[]
): PartyToolboxServerState {
  const ids = players.map((p) => p.id);
  if (
    ids.length === state.wheelPlayerIds.length &&
    ids.every((id, i) => id === state.wheelPlayerIds[i])
  )
    return state;
  const drawn = state.drawnPlayerIds.filter((id) => ids.includes(id));
  return {
    ...state,
    wheelPlayerIds: ids,
    // 只让当前盘面的变更作废旧操作，切回成员盘时会另行更新版本
    wheelRevision: state.wheelMode === 'players' ? state.wheelRevision + 1 : state.wheelRevision,
    drawnPlayerIds: drawn.length === ids.length ? [] : drawn,
    wheelLastResult: state.wheelLastResult?.mode === 'players' ? null : state.wheelLastResult
  };
}

export const partyToolboxModule: GameModule<
  PartyToolboxConfig,
  PartyToolboxServerState,
  PartyToolboxClientState,
  PartyToolboxAction
> = {
  meta: {
    id: 'party-toolbox',
    name: '聚会工具箱',
    category: 'warmup',
    tagline: '集同步转盘、多指触屏抽选与可撤销积分板于一体的桌游辅助',
    description:
      '离线扑克/麻将/桌游全能辅助：支持房内同步转盘抽选先手、手机桌面多指触屏点名与可撤销原子转分积分板',
    minPlayers: 1,
    maxPlayers: 16,
    estimatedMinutes: '随时使用',
    tags: ['聚会辅助', '随机抽签', '记分板'],
    aiPowered: false,
    status: 'ready'
  },

  configSchema: partyToolboxConfigSchema,

  defaultConfig: {
    wheelRule: 'cycle',
    defaultTab: 'wheel',
    initialScore: 0,
    allowAllEditScore: true
  },

  configFields: [
    {
      key: 'defaultTab',
      label: '默认打开工具页签',
      description: '进入房间后默认展示的聚会工具页签，局内可随时切换',
      type: 'select',
      options: [
        { label: '随机转盘（抽先手/抽签）', value: 'wheel' },
        { label: '多指触屏抽选', value: 'touch' },
        { label: '通用积分板', value: 'scoreboard' }
      ]
    },
    {
      key: 'wheelRule',
      label: '转盘抽选规则',
      description: '新房默认抽完再洗，旧房缺少此项时保留普通随机',
      type: 'select',
      options: [
        { label: '抽完再洗', value: 'cycle' },
        { label: '普通随机', value: 'random' }
      ]
    },
    {
      key: 'initialScore',
      label: '积分板初始分数',
      description: '扑克/麻将筹码起步分，如 0 或 100',
      type: 'number',
      min: 0,
      max: 10000,
      step: 10
    },
    {
      key: 'allowAllEditScore',
      label: '允许全员操作工具与记分',
      description: '关闭后仅房主可转动转盘或修改分数',
      type: 'boolean'
    }
  ] satisfies GameConfigField[],

  createInitialState({ players, config, now }) {
    const parsed = partyToolboxConfigSchema.parse(config);
    const scoreEntries: ScoreEntry[] = players.map((p) => ({
      entryId: `p-${p.id}`,
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      score: parsed.initialScore
    }));

    return {
      defaultTab: parsed.defaultTab,
      initialScore: parsed.initialScore,
      allowAllEditScore: parsed.allowAllEditScore,
      wheelMode: players.length >= 2 ? 'players' : 'custom',
      customWheelItems: [...DEFAULT_CUSTOM_WHEEL_ITEMS],
      wheelRule: parsed.wheelRule,
      wheelRevision: now,
      drawnPlayerIds: [],
      drawnCustomIndices: [],
      wheelSpinSeq: 0,
      wheelPlayerIds: players.map((p) => p.id),
      wheelLastResult: null,
      wheelHistory: [],
      scoreEntries,
      removedPlayerScores: {},
      scoreTransactions: [],
      startedAt: now
    };
  },

  reduce(state, action, context) {
    const canMutate = context.isAdmin || state.allowAllEditScore;
    if (!canMutate) {
      return {
        state,
        toast: { level: 'error', message: '当前仅房主有权限操作工具箱' }
      };
    }

    state = syncToolboxWheelPlayers(state, context.players);
    if (
      action.payload &&
      typeof action.payload === 'object' &&
      'revision' in action.payload &&
      action.payload.revision !== state.wheelRevision
    ) {
      return { state, toast: { level: 'warn', message: '转盘已更新，请重新操作' } };
    }
    const actorName = context.players.find((p) => p.id === context.playerId)?.name ?? '成员';

    switch (action.type) {
      case 'set-wheel-rule': {
        const rule = action.payload?.rule;
        if ((rule !== 'cycle' && rule !== 'random') || rule === state.wheelRule) return { state };
        return { state: { ...state, wheelRule: rule, wheelRevision: state.wheelRevision + 1 } };
      }
      case 'reset-wheel': {
        const cleared =
          state.wheelMode === 'players' ? { drawnPlayerIds: [] } : { drawnCustomIndices: [] };
        return {
          state: {
            ...state,
            ...cleared,
            wheelLastResult: null,
            wheelRevision: state.wheelRevision + 1
          },
          toast: { level: 'success', message: '已重置当前转盘进度' }
        };
      }
      case 'set-wheel-mode': {
        const mode = action.payload?.mode;
        if ((mode !== 'players' && mode !== 'custom') || mode === state.wheelMode) return { state };
        return {
          state: {
            ...state,
            wheelMode: mode,
            wheelLastResult: null,
            wheelRevision: state.wheelRevision + 1
          }
        };
      }

      case 'set-custom-wheel-items': {
        const rawItems =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { items?: unknown; revision?: number }).items
            : undefined;
        if (!Array.isArray(rawItems)) {
          return { state, toast: { level: 'warn', message: '转盘选项格式无效' } };
        }
        const cleaned = rawItems
          .map((item) => (typeof item === 'string' ? item.trim().slice(0, 20) : ''))
          .filter(Boolean)
          .slice(0, 16);

        if (cleaned.length < 2) {
          return { state, toast: { level: 'warn', message: '请至少保留 2 个转盘选项' } };
        }

        if (
          cleaned.length === state.customWheelItems.length &&
          cleaned.every((item, i) => item === state.customWheelItems[i])
        )
          return { state };
        return {
          state: {
            ...state,
            drawnCustomIndices: [],
            wheelRevision: state.wheelRevision + 1,
            wheelLastResult: state.wheelMode === 'custom' ? null : state.wheelLastResult,
            customWheelItems: cleaned,
            lastCustomEditorId: context.playerId
          },
          toast: {
            level: 'success',
            message: `已更新 ${cleaned.length} 个转盘选项，已重置自定义进度`
          }
        };
      }

      case 'spin-wheel': {
        const isPlayersMode = state.wheelMode === 'players';
        const playerItems = context.players.map((p) => ({
          label: p.name,
          playerId: p.id
        }));
        const itemsSnapshot = isPlayersMode
          ? playerItems.map((x) => x.label)
          : state.customWheelItems;

        if (itemsSnapshot.length < 2) {
          return {
            state,
            toast: {
              level: 'warn',
              message: isPlayersMode
                ? '房内人数不足 2 人，可切换到自定义选项转盘'
                : '请至少配置 2 个自定义转盘选项'
            }
          };
        }

        // 盘面索引不变，最后一项也能沿用完整盘面的动画
        const cycle = state.wheelRule === 'cycle';
        const candidates = itemsSnapshot
          .map((_, i) => i)
          .filter(
            (i) =>
              !cycle ||
              !(isPlayersMode
                ? state.drawnPlayerIds.includes(playerItems[i]!.playerId)
                : state.drawnCustomIndices.includes(i))
          );
        const requested = action.payload?.targetIndex;
        const specified =
          context.isAdmin &&
          typeof requested === 'number' &&
          Number.isInteger(requested) &&
          requested >= 0 &&
          requested < itemsSnapshot.length;
        if (specified && !candidates.includes(requested)) {
          return { state, toast: { level: 'warn', message: '该项本圈已抽过' } };
        }
        const targetIndex = specified
          ? requested
          : candidates[Math.floor(Math.random() * candidates.length)]!;

        const chosenLabel = itemsSnapshot[targetIndex]!;
        const chosenPlayerId = isPlayersMode ? playerItems[targetIndex]?.playerId : undefined;
        const result: WheelResult = {
          mode: state.wheelMode,
          targetIndex,
          label: chosenLabel,
          itemsSnapshot,
          ...(chosenPlayerId ? { playerId: chosenPlayerId } : {}),
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            wheelSpinSeq: state.wheelSpinSeq + 1,
            wheelRevision: state.wheelRevision + 1,
            drawnPlayerIds:
              cycle && chosenPlayerId
                ? candidates.length === 1
                  ? []
                  : [...state.drawnPlayerIds, chosenPlayerId]
                : state.drawnPlayerIds,
            drawnCustomIndices:
              cycle && !isPlayersMode
                ? candidates.length === 1
                  ? []
                  : [...state.drawnCustomIndices, targetIndex]
                : state.drawnCustomIndices,
            wheelLastResult: result,
            wheelHistory: [
              ...state.wheelHistory,
              {
                id: `wh-${context.now}-${state.wheelSpinSeq + 1}`,
                label: chosenLabel,
                createdAt: context.now
              }
            ].slice(-15)
          },
          toast: { level: 'info', message: `转盘抽中：${chosenLabel}` }
        };
      }

      case 'adjust-score': {
        const p = (action.payload ?? {}) as { entryId?: unknown; delta?: unknown; note?: unknown };
        const entryId = typeof p.entryId === 'string' ? p.entryId : '';
        const delta =
          typeof p.delta === 'number' && Number.isFinite(p.delta) ? p.delta : Number.NaN;
        if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10000) {
          return { state, toast: { level: 'warn', message: '分值调整须为 ±10000 以内的非零整数' } };
        }

        const target = state.scoreEntries.find((e) => e.entryId === entryId);
        if (!target) {
          return { state, toast: { level: 'warn', message: '未找到对应记分对象' } };
        }

        const nextScore = target.score + delta;
        const note = typeof p.note === 'string' ? p.note.trim().slice(0, 24) : '';
        const sign = delta > 0 ? `+${delta}` : `${delta}`;
        const tx: ScoreTransaction = {
          id: `tx-${context.now}-${state.scoreTransactions.length + 1}`,
          type: 'adjust',
          changes: [
            {
              entryId: target.entryId,
              entryName: target.name,
              delta,
              scoreAfter: nextScore
            }
          ],
          actorId: context.playerId,
          summary: `${actorName} 为 ${target.name} ${sign}${note ? `（${note}）` : ''}`,
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            scoreEntries: state.scoreEntries.map((e) =>
              e.entryId === entryId ? { ...e, score: nextScore } : e
            ),
            scoreTransactions: [...state.scoreTransactions, tx].slice(-40)
          }
        };
      }

      case 'transfer-score': {
        const p = (action.payload ?? {}) as {
          fromEntryId?: unknown;
          toEntryId?: unknown;
          amount?: unknown;
          note?: unknown;
        };
        const fromId = typeof p.fromEntryId === 'string' ? p.fromEntryId : '';
        const toId = typeof p.toEntryId === 'string' ? p.toEntryId : '';
        const amount =
          typeof p.amount === 'number' && Number.isFinite(p.amount) ? p.amount : Number.NaN;

        if (!fromId || !toId || fromId === toId) {
          return { state, toast: { level: 'warn', message: '请选择不同的转出方与接收方' } };
        }
        if (!Number.isInteger(amount) || amount <= 0 || amount > 10000) {
          return { state, toast: { level: 'warn', message: '转分数值须为 1-10000 的正整数' } };
        }

        const fromEntry = state.scoreEntries.find((e) => e.entryId === fromId);
        const toEntry = state.scoreEntries.find((e) => e.entryId === toId);
        if (!fromEntry || !toEntry) {
          return { state, toast: { level: 'warn', message: '未找到对应的记分对象' } };
        }

        const fromAfter = fromEntry.score - amount;
        const toAfter = toEntry.score + amount;
        const note = typeof p.note === 'string' ? p.note.trim().slice(0, 24) : '';
        const tx: ScoreTransaction = {
          id: `tx-${context.now}-${state.scoreTransactions.length + 1}`,
          type: 'transfer',
          changes: [
            {
              entryId: fromEntry.entryId,
              entryName: fromEntry.name,
              delta: -amount,
              scoreAfter: fromAfter
            },
            {
              entryId: toEntry.entryId,
              entryName: toEntry.name,
              delta: amount,
              scoreAfter: toAfter
            }
          ],
          actorId: context.playerId,
          summary: `${fromEntry.name} → ${toEntry.name} 转出 ${amount}${note ? `（${note}）` : ''}`,
          createdAt: context.now
        };

        return {
          state: {
            ...state,
            scoreEntries: state.scoreEntries.map((e) => {
              if (e.entryId === fromId) return { ...e, score: fromAfter };
              if (e.entryId === toId) return { ...e, score: toAfter };
              return e;
            }),
            scoreTransactions: [...state.scoreTransactions, tx].slice(-40)
          },
          toast: {
            level: 'success',
            message: `${fromEntry.name} 向 ${toEntry.name} 转分 ${amount}`
          }
        };
      }

      case 'undo-score': {
        if (state.scoreTransactions.length === 0) {
          return { state, toast: { level: 'info', message: '暂无可撤销的积分记录' } };
        }
        const lastTx = state.scoreTransactions[state.scoreTransactions.length - 1]!;
        if (
          lastTx.changes.some((ch) => !state.scoreEntries.some((e) => e.entryId === ch.entryId))
        ) {
          return {
            state,
            toast: { level: 'warn', message: '请先同步已移除的房内成员，再撤销本笔记分' }
          };
        }
        const deltaMap = new Map<string, number>();
        for (const ch of lastTx.changes) {
          deltaMap.set(ch.entryId, (deltaMap.get(ch.entryId) ?? 0) - ch.delta);
        }

        return {
          state: {
            ...state,
            scoreEntries: state.scoreEntries.map((e) => {
              const rev = deltaMap.get(e.entryId);
              return rev !== undefined ? { ...e, score: e.score + rev } : e;
            }),
            scoreTransactions: state.scoreTransactions.slice(0, -1)
          },
          toast: { level: 'info', message: `已撤销：${lastTx.summary}` }
        };
      }

      case 'add-score-entry': {
        if (state.scoreEntries.length >= 16) {
          return { state, toast: { level: 'warn', message: '积分板最多支持 16 个对象' } };
        }
        const p = (action.payload ?? {}) as { name?: unknown; avatar?: unknown };
        const name = typeof p.name === 'string' ? p.name.trim().slice(0, 16) : '';
        if (!name) {
          return { state, toast: { level: 'warn', message: '请输入成员或队伍名称' } };
        }
        const avatar =
          typeof p.avatar === 'string' && p.avatar.trim()
            ? p.avatar.trim().slice(0, 8)
            : EXTRA_AVATARS[state.scoreEntries.length % EXTRA_AVATARS.length]!;

        const entry: ScoreEntry = {
          entryId: `custom-${context.now}-${state.scoreEntries.length + 1}`,
          name,
          avatar,
          score: state.initialScore
        };

        return {
          state: {
            ...state,
            scoreEntries: [...state.scoreEntries, entry]
          },
          toast: { level: 'success', message: `已添加记分对象：${name}` }
        };
      }

      case 'remove-score-entry': {
        if (state.scoreEntries.length <= 1) {
          return { state, toast: { level: 'warn', message: '积分板至少保留 1 个记分对象' } };
        }
        const entryId =
          action.payload && typeof action.payload === 'object'
            ? (action.payload as { entryId?: unknown }).entryId
            : undefined;
        if (typeof entryId !== 'string') return { state };

        const target = state.scoreEntries.find((e) => e.entryId === entryId);
        if (!target) return { state };

        const removedPlayerScores = { ...state.removedPlayerScores };
        if (target.playerId) removedPlayerScores[target.playerId] = target.score;
        return {
          state: {
            ...state,
            removedPlayerScores,
            // 自定义对象移除后无法同步恢复，整笔移除关联的撤销记录，避免阻塞其他撤销
            scoreTransactions: target.playerId
              ? state.scoreTransactions
              : state.scoreTransactions.filter(
                  (tx) => !tx.changes.some((ch) => ch.entryId === entryId)
                ),
            scoreEntries: state.scoreEntries.filter((e) => e.entryId !== entryId)
          },
          toast: { level: 'info', message: `已移除：${target.name}` }
        };
      }

      case 'sync-room-players': {
        const existingPlayerIds = new Set(
          state.scoreEntries.map((e) => e.playerId).filter((id): id is string => Boolean(id))
        );
        const missing = context.players.filter((p) => !existingPlayerIds.has(p.id));
        if (missing.length === 0) {
          return { state, toast: { level: 'info', message: '房内所有玩家已在积分板中' } };
        }

        const addedEntries: ScoreEntry[] = [];
        const removedPlayerScores = { ...state.removedPlayerScores };
        for (const p of missing) {
          if (state.scoreEntries.length + addedEntries.length >= 16) break;
          addedEntries.push({
            entryId: `p-${p.id}`,
            playerId: p.id,
            name: p.name,
            avatar: p.avatar,
            score: removedPlayerScores[p.id] ?? state.initialScore
          });
          delete removedPlayerScores[p.id];
        }

        return {
          state: {
            ...state,
            removedPlayerScores,
            scoreEntries: [...state.scoreEntries, ...addedEntries]
          },
          toast: { level: 'success', message: `已同步 ${addedEntries.length} 位新进玩家` }
        };
      }

      case 'reset-scores': {
        return {
          state: {
            ...state,
            scoreEntries: state.scoreEntries.map((e) => ({
              ...e,
              score: state.initialScore
            })),
            removedPlayerScores: {},
            scoreTransactions: []
          },
          toast: { level: 'info', message: `全部积分已重置为 ${state.initialScore}` }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    return {
      kind: 'party-toolbox',
      // 同名选项可重复添加，两个玩家提交相同列表时也要能区分谁的编辑生效
      ...(state.lastCustomEditorId && {
        customItemsEditedByMe: state.lastCustomEditorId === playerId
      }),
      defaultTab: state.defaultTab,
      initialScore: state.initialScore,
      allowAllEditScore: state.allowAllEditScore,
      wheelRule: state.wheelRule,
      wheelRevision: state.wheelRevision,
      drawnPlayerIds: state.drawnPlayerIds,
      drawnCustomIndices: state.drawnCustomIndices,
      wheelMode: state.wheelMode,
      customWheelItems: state.customWheelItems,
      wheelSpinSeq: state.wheelSpinSeq,
      wheelPlayerIds: state.wheelPlayerIds,
      wheelLastResult: state.wheelLastResult,
      wheelHistory: state.wheelHistory,
      scoreEntries: state.scoreEntries,
      scoreTransactions: state.scoreTransactions,
      canEdit: state.allowAllEditScore
    };
  },

  extractRecordSummary(state, players) {
    if (state.wheelHistory.length === 0 && state.scoreTransactions.length === 0) {
      return null;
    }

    const sortedScores = [...state.scoreEntries].sort((a, b) => b.score - a.score);
    const topEntry = sortedScores[0];
    const winnerSummary =
      state.scoreTransactions.length > 0 && topEntry
        ? `记分领跑：${topEntry.name}（${topEntry.score} 分）`
        : `转盘抽选 ${state.wheelSpinSeq} 次`;

    const playerRows = players.map((p) => {
      const entry = state.scoreEntries.find((e) => e.playerId === p.id);
      return {
        playerSeatId: p.id,
        roleLabel: entry ? '记分参与者' : '工具箱玩家',
        score: entry ? entry.score : null,
        isWinner: null,
        detail: entry ? { score: entry.score } : null
      };
    });

    return {
      winnerSummary,
      topicSummary: `转盘 ${state.wheelSpinSeq} 次 · 记账 ${state.scoreTransactions.length} 笔`,
      result: {
        wheelCount: state.wheelSpinSeq,
        transactionCount: state.scoreTransactions.length,
        wheelHistory: state.wheelHistory.slice(0, 20),
        scoreEntries: sortedScores.map((e) => ({
          name: e.name,
          score: e.score,
          playerId: e.playerId ?? null
        }))
      },
      players: playerRows
    };
  }
};
