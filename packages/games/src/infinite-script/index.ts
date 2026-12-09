import type {
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';
import {
  assignRoleOptionsForPlayers,
  buildFallbackEnding,
  clampInt,
  createCharacterSheet,
  MAX_ACTION_TEXT_LENGTH,
  MAX_ITEMS_PER_PLAYER,
  MAX_MEMORY_SUMMARY_LENGTH
} from './rules.js';
import { assignSecretObjectives } from './agendas.js';
import { getScenarioSkeleton, INFINITE_SCRIPT_SCENARIO_OPTIONS } from './scenarios/index.js';
import {
  infiniteScriptConfigSchema,
  type ActHistoryEntry,
  type CharacterSheet,
  type InfiniteScriptAction,
  type InfiniteScriptClientState,
  type InfiniteScriptConfig,
  type InfiniteScriptServerState,
  type PublicCharacterView,
  type SecretObjective,
  type UnlockedClue
} from './types.js';

export * from './types.js';
export * from './rules.js';
export * from './agendas.js';
export * from './offlineFallback.js';
export * from './scenarios/index.js';

export const INFINITE_SCRIPT_META: GameMeta = {
  id: 'infinite-script',
  name: '无限流剧本',
  category: 'reasoning',
  tagline: 'AI 主神主持，掷骰检定与多结局合作跑团',
  description:
    '2 - 6 人围坐合作闯关多元副本。AI 担任主神演绎剧情，服务端严格接管角色属性、2d6 掷骰检定、道具与危机倒计时，支持公放语音播报与私密线索防窥',
  minPlayers: 2,
  maxPlayers: 6,
  estimatedMinutes: '40-80 分钟',
  tags: ['AI主神', '轻跑团', '合作推理', '语音播报'],
  aiPowered: true,
  status: 'ready'
};

export const INFINITE_SCRIPT_DEFAULT_CONFIG: InfiniteScriptConfig =
  infiniteScriptConfigSchema.parse({});

export const INFINITE_SCRIPT_CONFIG_FIELDS: GameConfigField[] = [
  {
    key: 'scenarioId',
    label: '副本剧本',
    description: '选择本局要挑战的预置无限流副本骨架',
    type: 'select',
    options: INFINITE_SCRIPT_SCENARIO_OPTIONS.map((opt) => ({ ...opt }))
  },
  {
    key: 'pace',
    label: '局数节奏',
    description: '快本 6 幕（约 40 分钟），标准 8 幕（约 60-80 分钟）',
    type: 'select',
    options: [
      { value: 'fast', label: '快本模式 · 6 幕 / 8 格危机' },
      { value: 'standard', label: '标准模式 · 8 幕 / 10 格危机' }
    ]
  },
  {
    key: 'discussSeconds',
    label: '每幕讨论限时（秒）',
    description: '设为 0 表示不限时，方便线下充分讨论',
    type: 'number',
    min: 0,
    max: 600,
    step: 30
  },
  {
    key: 'autoVoiceNarration',
    label: '公放自动语音旁白',
    description: '开启公放的设备在每幕切入时自动朗读主神口播摘要',
    type: 'boolean'
  },
  {
    key: 'secretAgendaMode',
    label: '隐藏暗线模式',
    description: '个人暗线为全员分配轻度私密执念；暗线内鬼在 ≥ 4 人时秘密抽取 1 名破坏者',
    type: 'select',
    options: [
      { value: 'off', label: '关闭 · 纯合作闯关' },
      { value: 'personal', label: '个人暗线 · 各怀私心' },
      { value: 'traitor', label: '暗线内鬼 · ≥4人抽取 1 名破坏者' }
    ]
  }
];

function resolveScenario(
  state: Pick<InfiniteScriptServerState, 'scenarioId' | 'scenarioSkeleton'>
) {
  return state.scenarioSkeleton ?? getScenarioSkeleton(state.scenarioId);
}

function computeDiscussDeadline(discussSeconds: number, now: number): number | null {
  return discussSeconds > 0 ? now + discussSeconds * 1000 : null;
}

function getActivePlayerIds(state: InfiniteScriptServerState, players: GamePlayerSeed[]): string[] {
  return players
    .map((p) => p.id)
    .filter((id) => {
      const sheet = state.characters[id];
      return sheet ? sheet.hp > 0 : false;
    });
}

function areAllActivePlayersSubmitted(
  state: InfiniteScriptServerState,
  players: GamePlayerSeed[]
): boolean {
  const activeIds = getActivePlayerIds(state, players);
  if (activeIds.length === 0) return false;
  return activeIds.every((id) => Boolean(state.submissions[id]));
}

export const infiniteScriptModule: GameModule<
  InfiniteScriptConfig,
  InfiniteScriptServerState,
  InfiniteScriptClientState,
  InfiniteScriptAction
> = {
  meta: INFINITE_SCRIPT_META,
  configSchema: infiniteScriptConfigSchema,
  defaultConfig: INFINITE_SCRIPT_DEFAULT_CONFIG,
  configFields: INFINITE_SCRIPT_CONFIG_FIELDS,

  createInitialState({ players, config, now, seed }) {
    const parsed = infiniteScriptConfigSchema.parse(config);
    const seedObj =
      seed && typeof seed === 'object'
        ? (seed as {
            customScenarioSkeleton?: import('./types.js').ScenarioSkeleton;
            restoredSave?: {
              state: InfiniteScriptServerState;
              playersMeta: Array<{ oldPlayerId: string; userId?: string | null; name: string }>;
            };
          })
        : undefined;

    // 若携带长局存档，将旧存档中的角色卡、私密线索与暴击统计重映射到当前入座玩家
    if (seedObj?.restoredSave?.state) {
      const saved = seedObj.restoredSave.state;
      const metaList = seedObj.restoredSave.playersMeta ?? [];
      const oldIds = Object.keys(saved.characters);
      const oldToNew = new Map<string, string>();
      const usedOld = new Set<string>();

      // 第一轮：按昵称精确匹配原角色席位
      for (const p of players) {
        const matched = metaList.find(
          (m) => m.name === p.name && oldIds.includes(m.oldPlayerId) && !usedOld.has(m.oldPlayerId)
        );
        if (matched) {
          oldToNew.set(matched.oldPlayerId, p.id);
          usedOld.add(matched.oldPlayerId);
        }
      }
      // 第二轮：未匹配到的新玩家按顺序认领剩余原角色
      const remainingOld = oldIds.filter((id) => !usedOld.has(id));
      let cursor = 0;
      for (const p of players) {
        if ([...oldToNew.values()].includes(p.id)) continue;
        const nextOld = remainingOld[cursor];
        if (nextOld) {
          oldToNew.set(nextOld, p.id);
          usedOld.add(nextOld);
          cursor += 1;
        }
      }

      const scenario = resolveScenario(saved);
      const nextCharacters: Record<string, CharacterSheet> = {};
      const nextCritSuccess: Record<string, number> = {};
      const nextCritFail: Record<string, number> = {};

      for (const [oldId, newId] of oldToNew.entries()) {
        const sheet = saved.characters[oldId];
        if (sheet) {
          nextCharacters[newId] = {
            ...sheet,
            playerId: newId,
            stats: { ...sheet.stats },
            items: sheet.items.map((it) => ({ ...it })),
            ...(sheet.secretObjective ? { secretObjective: { ...sheet.secretObjective } } : {})
          };
        }
        nextCritSuccess[newId] = saved.critSuccessCounts[oldId] ?? 0;
        nextCritFail[newId] = saved.critFailCounts[oldId] ?? 0;
      }

      // 若本次新加入人数多于原存档，为多出的玩家补发默认职业卡
      for (let i = 0; i < players.length; i += 1) {
        const p = players[i]!;
        if (!nextCharacters[p.id]) {
          const fallbackRole = scenario.roleTemplates[i % scenario.roleTemplates.length];
          if (fallbackRole) {
            nextCharacters[p.id] = createCharacterSheet(p.id, fallbackRole, scenario.itemPool);
          }
          nextCritSuccess[p.id] = 0;
          nextCritFail[p.id] = 0;
        }
      }

      const nextClues: UnlockedClue[] = saved.clues.map((c) => {
        if (c.visibility === 'private' && c.ownerPlayerId) {
          const mappedOwner = oldToNew.get(c.ownerPlayerId);
          return mappedOwner
            ? { ...c, ownerPlayerId: mappedOwner }
            : { ...c, visibility: 'public', ownerPlayerId: undefined };
        }
        return { ...c };
      });

      return {
        ...saved,
        phase: 'scene-discuss',
        discussDeadlineAt: computeDiscussDeadline(saved.discussSeconds, now),
        characters: nextCharacters,
        clues: nextClues,
        submissions: {},
        currentRolls: [],
        critSuccessCounts: nextCritSuccess,
        critFailCounts: nextCritFail,
        pendingAiJobId: null,
        lastAiError: null,
        ending: null
      };
    }

    const customSkeleton = seedObj?.customScenarioSkeleton ?? parsed.customScenarioSkeleton;
    const scenario = customSkeleton ?? getScenarioSkeleton(parsed.scenarioId);
    const maxActs = parsed.pace === 'fast' ? 6 : 8;
    const maxDoom = parsed.pace === 'fast' ? 8 : 10;

    const roleOptionsByPlayer = assignRoleOptionsForPlayers(players, scenario.roleTemplates, now);
    const critSuccessCounts: Record<string, number> = {};
    const critFailCounts: Record<string, number> = {};
    for (const p of players) {
      critSuccessCounts[p.id] = 0;
      critFailCounts[p.id] = 0;
    }

    return {
      phase: 'character-select',
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      scenarioGenre: scenario.genre,
      ironRules: [...scenario.ironRules],
      scenarioSkeleton: customSkeleton ? scenario : undefined,
      pace: parsed.pace,
      discussSeconds: parsed.discussSeconds,
      autoVoiceNarration: parsed.autoVoiceNarration,
      secretAgendaMode: parsed.secretAgendaMode,
      actIndex: 1,
      maxActs,
      doom: 0,
      maxDoom,
      discussDeadlineAt: null,
      roleOptionsByPlayer,
      characters: {},
      currentScene: {
        title: scenario.openingTitle,
        narrative: scenario.openingHook,
        voiceSummary: scenario.openingVoice,
        location: scenario.openingLocation,
        suggestedActions: [...scenario.openingSuggestedActions]
      },
      submissions: {},
      currentRolls: [],
      clues: [],
      memorySummary: `副本《${scenario.title}》刚开启，小队身处${scenario.openingLocation}。`,
      history: [],
      critSuccessCounts,
      critFailCounts,
      pendingAiJobId: null,
      lastAiError: null,
      ending: null,
      startedAt: now
    };
  },

  reduce(state, action, ctx) {
    if (!action || typeof action.type !== 'string') {
      return { state };
    }

    const scenario = resolveScenario(state);

    switch (action.type) {
      case 'select-role': {
        if (state.phase !== 'character-select') {
          return { state };
        }
        const roleId =
          typeof action.payload?.roleId === 'string' ? action.payload.roleId.trim() : '';
        const options = state.roleOptionsByPlayer[ctx.playerId] ?? [];
        const picked = options.find((r) => r.id === roleId);
        if (!picked) {
          return {
            state,
            toast: { level: 'warn', message: '请选择分配给你的候选职业卡' }
          };
        }

        const nextCharacters: Record<string, CharacterSheet> = {
          ...state.characters,
          [ctx.playerId]: createCharacterSheet(ctx.playerId, picked, scenario.itemPool)
        };
        const allSelected = ctx.players.every((p) => Boolean(nextCharacters[p.id]));
        const finalCharacters = allSelected
          ? assignSecretObjectives(
              nextCharacters,
              ctx.players.map((p) => p.id),
              state.secretAgendaMode,
              ctx.now + state.startedAt
            )
          : nextCharacters;

        return {
          state: {
            ...state,
            characters: finalCharacters,
            phase: allSelected ? 'scene-discuss' : 'character-select',
            discussDeadlineAt: allSelected
              ? computeDiscussDeadline(state.discussSeconds, ctx.now)
              : null
          },
          toast: allSelected
            ? {
                level: 'success',
                message:
                  state.secretAgendaMode === 'off'
                    ? '全员建卡完成，第 1 幕正式开启'
                    : '全员建卡完成，隐藏暗线已秘密下发，第 1 幕开启'
              }
            : undefined
        };
      }

      case 'force-start-scene': {
        if (state.phase !== 'character-select' || !ctx.isAdmin) {
          return { state };
        }
        const nextCharacters: Record<string, CharacterSheet> = { ...state.characters };
        for (const p of ctx.players) {
          if (!nextCharacters[p.id]) {
            const fallbackRole = state.roleOptionsByPlayer[p.id]?.[0] ?? scenario.roleTemplates[0];
            if (fallbackRole) {
              nextCharacters[p.id] = createCharacterSheet(p.id, fallbackRole, scenario.itemPool);
            }
          }
        }
        const finalCharacters = assignSecretObjectives(
          nextCharacters,
          ctx.players.map((p) => p.id),
          state.secretAgendaMode,
          ctx.now + state.startedAt
        );
        return {
          state: {
            ...state,
            characters: finalCharacters,
            phase: 'scene-discuss',
            discussDeadlineAt: computeDiscussDeadline(state.discussSeconds, ctx.now)
          },
          toast: { level: 'info', message: '已为未选角玩家分配默认职业，第 1 幕开始' }
        };
      }

      case 'submit-action': {
        if (state.phase !== 'scene-discuss') {
          return { state };
        }
        const sheet = state.characters[ctx.playerId];
        if (!sheet) return { state };
        if (sheet.hp <= 0) {
          return {
            state,
            toast: { level: 'warn', message: '你目前处于濒死状态，需等待队友急救拉起' }
          };
        }

        const rawText =
          typeof action.payload?.actionText === 'string' ? action.payload.actionText.trim() : '';
        if (!rawText) {
          return {
            state,
            toast: { level: 'warn', message: '请先输入或选择本幕行动' }
          };
        }
        const actionText = rawText.slice(0, MAX_ACTION_TEXT_LENGTH);

        let useItemId: string | undefined;
        if (typeof action.payload?.useItemId === 'string' && action.payload.useItemId.trim()) {
          const candidateId = action.payload.useItemId.trim();
          if (!sheet.items.some((item) => item.id === candidateId)) {
            return {
              state,
              toast: { level: 'warn', message: '背包中不存在该道具' }
            };
          }
          useItemId = candidateId;
        }

        let assistPlayerId: string | undefined;
        if (
          typeof action.payload?.assistPlayerId === 'string' &&
          action.payload.assistPlayerId.trim()
        ) {
          const targetId = action.payload.assistPlayerId.trim();
          const targetSheet = state.characters[targetId];
          if (targetId === ctx.playerId || !targetSheet || targetSheet.hp <= 0) {
            return {
              state,
              toast: { level: 'warn', message: '只能协助其他存活队友' }
            };
          }
          assistPlayerId = targetId;
        }

        const useTalent = Boolean(action.payload?.useTalent) && !sheet.talentUsed;

        const nextSubmissions = {
          ...state.submissions,
          [ctx.playerId]: {
            playerId: ctx.playerId,
            actionText,
            ...(useItemId ? { useItemId } : {}),
            ...(assistPlayerId ? { assistPlayerId } : {}),
            ...(useTalent ? { useTalent: true } : {}),
            submittedAt: ctx.now
          }
        };

        return {
          state: {
            ...state,
            submissions: nextSubmissions,
            lastAiError: null
          }
        };
      }

      case 'lock-actions': {
        if (state.phase !== 'scene-discuss') {
          return { state };
        }
        const allSubmitted = areAllActivePlayersSubmitted(state, ctx.players);
        if (!ctx.isAdmin && !allSubmitted) {
          return { state };
        }
        const submittedCount = Object.keys(state.submissions).length;
        if (submittedCount === 0) {
          return {
            state,
            toast: { level: 'warn', message: '至少需要 1 名玩家提交行动后才能锁单检定' }
          };
        }
        const jobId =
          typeof action.payload?.jobId === 'string' && action.payload.jobId.trim()
            ? action.payload.jobId.trim()
            : `assess-${state.actIndex}-${ctx.now}`;

        return {
          state: {
            ...state,
            phase: 'action-assessing',
            pendingAiJobId: jobId,
            lastAiError: null,
            discussDeadlineAt: null
          }
        };
      }

      case 'apply-assessment-rolls': {
        if (state.phase !== 'action-assessing') {
          return { state };
        }
        if (state.pendingAiJobId && action.payload.jobId !== state.pendingAiJobId) {
          return { state };
        }
        const results = Array.isArray(action.payload.results) ? action.payload.results : [];
        const nextCritSuccess = { ...state.critSuccessCounts };
        const nextCritFail = { ...state.critFailCounts };
        for (const r of results) {
          if (r.tier === 'crit-success') {
            nextCritSuccess[r.playerId] = (nextCritSuccess[r.playerId] ?? 0) + 1;
          } else if (r.tier === 'crit-fail') {
            nextCritFail[r.playerId] = (nextCritFail[r.playerId] ?? 0) + 1;
          }
        }

        const nextCharacters: Record<string, CharacterSheet> = { ...state.characters };
        for (const sub of Object.values(state.submissions)) {
          if (sub.useTalent && nextCharacters[sub.playerId]) {
            nextCharacters[sub.playerId] = {
              ...nextCharacters[sub.playerId]!,
              talentUsed: true
            };
          }
        }

        return {
          state: {
            ...state,
            phase: 'action-rolled',
            characters: nextCharacters,
            currentRolls: results,
            critSuccessCounts: nextCritSuccess,
            critFailCounts: nextCritFail,
            pendingAiJobId: null,
            lastAiError: null
          }
        };
      }

      case 'begin-resolve': {
        if (state.phase !== 'action-rolled' || !ctx.isAdmin) {
          return { state };
        }
        const jobId =
          typeof action.payload?.jobId === 'string' && action.payload.jobId.trim()
            ? action.payload.jobId.trim()
            : `resolve-${state.actIndex}-${ctx.now}`;

        return {
          state: {
            ...state,
            phase: 'scene-resolving',
            pendingAiJobId: jobId,
            lastAiError: null
          }
        };
      }

      case 'apply-scene-resolution': {
        if (state.phase !== 'scene-resolving') {
          return { state };
        }
        if (state.pendingAiJobId && action.payload.jobId !== state.pendingAiJobId) {
          return { state };
        }

        const res = action.payload.resolution;
        const itemPoolMap = new Map(scenario.itemPool.map((item) => [item.id, item]));
        const cluePoolMap = new Map(scenario.cluePool.map((clue) => [clue.id, clue]));

        // 1. 数值与道具硬裁剪落地
        const nextCharacters: Record<string, CharacterSheet> = {};
        for (const [pid, sheet] of Object.entries(state.characters)) {
          nextCharacters[pid] = {
            ...sheet,
            stats: { ...sheet.stats },
            items: sheet.items.map((item) => ({ ...item })),
            statusEffects: [...(sheet.statusEffects ?? [])],
            ...(sheet.secretObjective ? { secretObjective: { ...sheet.secretObjective } } : {})
          };
        }

        // 1.1 流血状态每幕结算自动 HP -1
        for (const ch of Object.values(nextCharacters)) {
          if (ch.hp > 0 && ch.statusEffects?.includes('bleeding')) {
            ch.hp = clampInt(ch.hp - 1, 0, ch.maxHp);
          }
        }

        // 1.2 多人联合检定大失败共担代价：协助对象掷出 crit-fail 时，协助者分担 SAN -1
        const critFailedIds = new Set(
          state.currentRolls.filter((r) => r.tier === 'crit-fail').map((r) => r.playerId)
        );
        for (const sub of Object.values(state.submissions)) {
          if (sub.assistPlayerId && critFailedIds.has(sub.assistPlayerId)) {
            const helper = nextCharacters[sub.playerId];
            if (helper) {
              helper.san = clampInt(helper.san - 1, 0, helper.maxSan);
            }
          }
        }

        for (const delta of res.stateDeltas ?? []) {
          const target = nextCharacters[delta.playerId];
          if (!target) continue;

          const safeHpDelta = clampInt(delta.hpDelta, -4, 3);
          const safeSanDelta = clampInt(delta.sanDelta, -4, 3);
          target.hp = clampInt(target.hp + safeHpDelta, 0, target.maxHp);
          target.san = clampInt(target.san + safeSanDelta, 0, target.maxSan);

          if (delta.consumeItemId) {
            const idx = target.items.findIndex((item) => item.id === delta.consumeItemId);
            if (idx >= 0) {
              target.items.splice(idx, 1);
            }
          }

          if (delta.gainItemId && target.items.length < MAX_ITEMS_PER_PLAYER) {
            const poolItem = itemPoolMap.get(delta.gainItemId);
            if (poolItem && !target.items.some((item) => item.id === poolItem.id)) {
              target.items.push({ ...poolItem });
            }
          }

          const statuses = new Set(target.statusEffects ?? []);
          if (delta.addStatus === 'bleeding' || delta.addStatus === 'panicked') {
            statuses.add(delta.addStatus);
          }
          if (delta.removeStatus === 'bleeding' || delta.removeStatus === 'panicked') {
            statuses.delete(delta.removeStatus);
          }
          target.statusEffects = [...statuses];
        }

        // 1.5 暗线完成状态校验更新
        for (const upd of res.objectiveUpdates ?? []) {
          const target = nextCharacters[upd.playerId];
          if (target?.secretObjective) {
            target.secretObjective.completed = Boolean(upd.completed);
          }
        }

        // 2. 线索解锁硬校验与去重
        const existingClueIds = new Set(state.clues.map((c) => c.id));
        const nextClues: UnlockedClue[] = [...state.clues];
        const newlyUnlockedIds: string[] = [];

        for (const item of (res.unlockClues ?? []).slice(0, 3)) {
          if (existingClueIds.has(item.clueId)) continue;
          const tpl = cluePoolMap.get(item.clueId);
          if (!tpl) continue;

          const validOwner =
            item.visibility === 'private' &&
            item.ownerPlayerId &&
            Boolean(nextCharacters[item.ownerPlayerId])
              ? item.ownerPlayerId
              : undefined;

          existingClueIds.add(tpl.id);
          newlyUnlockedIds.push(tpl.id);
          nextClues.push({
            id: tpl.id,
            title: tpl.title,
            content: tpl.content,
            discoveredAct: state.actIndex,
            visibility: validOwner ? 'private' : 'public',
            ...(validOwner ? { ownerPlayerId: validOwner } : {})
          });
        }

        // 3. 危机值推进与强制终局收敛
        const hasCritFail = state.currentRolls.some((r) => r.tier === 'crit-fail');
        const clampedDoomDelta = clampInt(
          typeof res.doomDelta === 'number' ? res.doomDelta : 1,
          hasCritFail ? 1 : 0,
          2
        );
        const nextDoom = clampInt(state.doom + clampedDoomDelta, 0, state.maxDoom);

        const nextMemory =
          (res.memorySummary ?? '').trim().slice(0, MAX_MEMORY_SUMMARY_LENGTH) ||
          state.memorySummary;

        const historyEntry: ActHistoryEntry = {
          actIndex: state.actIndex,
          sceneTitle: (res.sceneTitle ?? '').trim().slice(0, 30) || state.currentScene.title,
          location: (res.location ?? '').trim().slice(0, 30) || state.currentScene.location,
          summary: (res.voiceSummary ?? res.narrative ?? '').trim().slice(0, 120),
          doomAfter: nextDoom,
          rollSummary: state.currentRolls.map((r) => ({
            playerId: r.playerId,
            actionText: state.submissions[r.playerId]?.actionText ?? '',
            tier: r.tier,
            total: r.total,
            difficulty: r.difficulty
          })),
          unlockedClueIds: newlyUnlockedIds
        };

        const nextHistory = [...state.history, historyEntry];
        const allDead =
          Object.values(nextCharacters).length > 0 &&
          Object.values(nextCharacters).every((c) => c.hp <= 0);
        const reachedLimit = state.actIndex >= state.maxActs || nextDoom >= state.maxDoom;
        const shouldEnd = Boolean(res.ending) || allDead || reachedLimit;

        const nextScene = {
          title: (res.sceneTitle ?? '').trim().slice(0, 30) || `第 ${state.actIndex + 1} 幕`,
          narrative: (res.narrative ?? '').trim().slice(0, 900) || state.currentScene.narrative,
          voiceSummary:
            (res.voiceSummary ?? '').trim().slice(0, 110) ||
            (res.narrative ?? '').trim().slice(0, 80),
          location: (res.location ?? '').trim().slice(0, 30) || state.currentScene.location,
          suggestedActions:
            Array.isArray(res.suggestedActions) && res.suggestedActions.length >= 2
              ? res.suggestedActions
                  .slice(0, 4)
                  .map((s) => s.trim().slice(0, 40))
                  .filter(Boolean)
              : ['检查周围可疑细节', '与队友商议下一步分工']
        };

        if (shouldEnd) {
          const baseNextState: InfiniteScriptServerState = {
            ...state,
            characters: nextCharacters,
            clues: nextClues,
            doom: nextDoom,
            memorySummary: nextMemory,
            history: nextHistory,
            currentScene: nextScene,
            submissions: {},
            currentRolls: [],
            pendingAiJobId: null,
            lastAiError: null,
            discussDeadlineAt: null
          };

          const finalEnding = res.ending
            ? {
                outcome: res.ending.outcome,
                grade: res.ending.grade,
                epilogue: res.ending.epilogue.trim().slice(0, 600),
                highlights: res.ending.highlights.slice(0, 5).map((h) => h.trim().slice(0, 80))
              }
            : buildFallbackEnding(baseNextState, scenario, allDead, nextDoom);

          return {
            state: {
              ...baseNextState,
              phase: 'ending',
              ending: finalEnding
            },
            ended: true
          };
        }

        return {
          state: {
            ...state,
            phase: 'scene-discuss',
            actIndex: state.actIndex + 1,
            doom: nextDoom,
            characters: nextCharacters,
            clues: nextClues,
            memorySummary: nextMemory,
            history: nextHistory,
            currentScene: nextScene,
            submissions: {},
            currentRolls: [],
            pendingAiJobId: null,
            lastAiError: null,
            discussDeadlineAt: computeDiscussDeadline(state.discussSeconds, ctx.now)
          }
        };
      }

      case 'ai-failed': {
        if (state.phase !== 'action-assessing' && state.phase !== 'scene-resolving') {
          return { state };
        }
        if (
          action.payload.jobId &&
          state.pendingAiJobId &&
          action.payload.jobId !== state.pendingAiJobId
        ) {
          return { state };
        }
        return {
          state: {
            ...state,
            phase: action.payload.revertPhase,
            pendingAiJobId: null,
            lastAiError: action.payload.message.trim().slice(0, 160) || 'AI 主神暂时失联，请重试'
          },
          toast: {
            level: 'error',
            message: action.payload.message.trim().slice(0, 100) || 'AI 主神调用失败，请重试本幕'
          }
        };
      }

      case 'toggle-offline-fallback': {
        if (!ctx.isAdmin) return { state };
        const enabled = Boolean(action.payload?.enabled);
        return {
          state: {
            ...state,
            offlineFallbackMode: enabled,
            ...(enabled ? { lastAiError: null } : {})
          },
          toast: {
            level: 'info',
            message: enabled
              ? '已开启「离线骨架推进模式」：跳过外部 AI，按本地规则与 2d6 掷骰推进'
              : '已切回在线 AI 主神模式'
          }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const isEnded = state.phase === 'ending';
    const scenario = resolveScenario(state);

    const privateCountByPlayer: Record<string, number> = {};
    for (const clue of state.clues) {
      if (clue.visibility === 'private' && clue.ownerPlayerId) {
        privateCountByPlayer[clue.ownerPlayerId] =
          (privateCountByPlayer[clue.ownerPlayerId] ?? 0) + 1;
      }
    }

    const characters: PublicCharacterView[] = Object.values(state.characters).map((sheet) => ({
      playerId: sheet.playerId,
      roleId: sheet.roleId,
      roleName: sheet.roleName,
      tagline: sheet.tagline,
      stats: { ...sheet.stats },
      hp: sheet.hp,
      maxHp: sheet.maxHp,
      san: sheet.san,
      maxSan: sheet.maxSan,
      talentName: sheet.talentName,
      talentDesc: sheet.talentDesc,
      talentUsed: sheet.talentUsed,
      items: sheet.items.map((item) => ({ ...item })),
      statusEffects: [...(sheet.statusEffects ?? [])],
      privateClueCount: privateCountByPlayer[sheet.playerId] ?? 0,
      hasSubmitted: Boolean(state.submissions[sheet.playerId]),
      critSuccessCount: state.critSuccessCounts[sheet.playerId] ?? 0,
      critFailCount: state.critFailCounts[sheet.playerId] ?? 0
    }));

    const publicClues = state.clues.filter((c) => c.visibility === 'public');
    const myPrivateClues = state.clues.filter(
      (c) => c.visibility === 'private' && c.ownerPlayerId === playerId
    );

    const myRoleOptions =
      state.phase === 'character-select' ? (state.roleOptionsByPlayer[playerId] ?? []) : [];

    const myCharacter = state.characters[playerId] ?? null;
    const mySubmission = state.submissions[playerId] ?? null;
    const submittedPlayerIds = Object.keys(state.submissions);

    return {
      kind: 'infinite-script',
      phase: state.phase,
      scenarioId: state.scenarioId,
      scenarioTitle: state.scenarioTitle,
      scenarioGenre: state.scenarioGenre,
      ironRules: state.ironRules,
      pace: state.pace,
      discussSeconds: state.discussSeconds,
      autoVoiceNarration: state.autoVoiceNarration,
      secretAgendaMode: state.secretAgendaMode,
      actIndex: state.actIndex,
      maxActs: state.maxActs,
      doom: state.doom,
      maxDoom: state.maxDoom,
      discussDeadlineAt: state.discussDeadlineAt,
      myRoleOptions,
      myCharacter,
      characters,
      selectedPlayerIds: Object.keys(state.characters),
      currentScene: state.currentScene,
      mySubmission,
      submittedPlayerIds,
      submissions:
        state.phase === 'action-assessing' ||
        state.phase === 'action-rolled' ||
        state.phase === 'scene-resolving'
          ? Object.values(state.submissions)
          : mySubmission
            ? [mySubmission]
            : [],
      currentRolls: state.currentRolls,
      publicClues,
      myPrivateClues,
      history: state.history,
      lastAiError: state.lastAiError,
      offlineFallbackMode: Boolean(state.offlineFallbackMode),
      ending: state.ending,
      ...(isEnded
        ? {
            revealedTruth: scenario.coreTruth,
            allCluesRevealed: state.clues,
            revealedObjectives: Object.values(state.characters)
              .filter((sheet): sheet is CharacterSheet & { secretObjective: SecretObjective } =>
                Boolean(sheet.secretObjective)
              )
              .map((sheet) => ({
                playerId: sheet.playerId,
                roleName: sheet.roleName,
                objective: { ...sheet.secretObjective }
              }))
          }
        : {})
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    if (state.phase !== 'ending' || !state.ending) {
      return null;
    }

    const outcomeLabel =
      state.ending.outcome === 'victory'
        ? '完美破局'
        : state.ending.outcome === 'pyrrhic'
          ? '惨胜脱险'
          : '副本失守';
    const isWin = state.ending.outcome === 'victory' || state.ending.outcome === 'pyrrhic';

    return {
      winnerSummary: `${outcomeLabel} · ${state.ending.grade} 级评价`,
      topicSummary: `《${state.scenarioTitle}》· ${state.actIndex}/${state.maxActs} 幕`,
      result: {
        scenarioId: state.scenarioId,
        scenarioTitle: state.scenarioTitle,
        scenarioGenre: state.scenarioGenre,
        secretAgendaMode: state.secretAgendaMode,
        outcome: state.ending.outcome,
        grade: state.ending.grade,
        actIndex: state.actIndex,
        maxActs: state.maxActs,
        doom: state.doom,
        maxDoom: state.maxDoom,
        epilogue: state.ending.epilogue,
        highlights: state.ending.highlights
      },
      players: players.map((p) => {
        const sheet = state.characters[p.id];
        const critSuccess = state.critSuccessCounts[p.id] ?? 0;
        const critFail = state.critFailCounts[p.id] ?? 0;
        const obj = sheet?.secretObjective;
        const playerWon = obj?.isTraitor ? obj.completed : isWin && (sheet ? sheet.hp > 0 : false);
        return {
          playerSeatId: p.id,
          roleLabel: sheet?.roleName ?? '轮回者',
          score: (sheet ? sheet.hp + sheet.san : 0) + (obj?.completed ? 5 : 0),
          isWinner: playerWon,
          detail: {
            alive: sheet ? sheet.hp > 0 : false,
            hp: sheet?.hp ?? 0,
            san: sheet?.san ?? 0,
            critSuccessCount: critSuccess,
            critFailCount: critFail,
            ...(obj
              ? {
                  secretObjectiveTitle: obj.title,
                  isTraitor: obj.isTraitor,
                  secretObjectiveCompleted: obj.completed
                }
              : {})
          }
        };
      })
    };
  }
};
