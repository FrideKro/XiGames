import type { GamePlayerSeed } from '@xigames/shared';
import type {
  ActionRollResult,
  CharacterSheet,
  InfiniteScriptEnding,
  InfiniteScriptServerState,
  InfiniteScriptStatKey,
  RoleTemplate,
  RollTier,
  ScenarioItem,
  ScenarioSkeleton
} from './types.js';

export const MAX_ITEMS_PER_PLAYER = 6;
export const MAX_HP = 10;
export const MAX_SAN = 10;
export const MAX_ACTION_TEXT_LENGTH = 80;
export const MAX_MEMORY_SUMMARY_LENGTH = 600;

export const VALID_DIFFICULTIES = new Set([0, 7, 9, 11, 13]);

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

export function normalizeDifficulty(raw: number): number {
  if (raw <= 0) return 0;
  if (raw <= 7) return 7;
  if (raw <= 9) return 9;
  if (raw <= 11) return 11;
  return 13;
}

export interface ComputeRollInput {
  playerId: string;
  stat: InfiniteScriptStatKey | 'none';
  difficulty: number;
  dice: [number, number];
  statValue: number;
  itemBonus?: number;
  assistBonus?: number;
  talentBonus?: number;
  isCollapsed?: boolean;
  isPanicked?: boolean;
  reason?: string;
}

/** 2d6 + 属性 + 修正五档检定纯函数（自然双 6 与自然双 1 最高优先级） */
export function computeActionRollResult(input: ComputeRollInput): ActionRollResult {
  const difficulty = normalizeDifficulty(input.difficulty);
  const reason = (input.reason ?? '').trim().slice(0, 80) || '常规检定';

  if (difficulty === 0 || input.stat === 'none') {
    return {
      playerId: input.playerId,
      stat: 'none',
      difficulty: 0,
      dice: [0, 0],
      bonus: 0,
      total: 0,
      tier: 'auto',
      reason: reason || '无需检定，直接推进',
      statBonus: 0,
      itemBonus: 0,
      assistBonus: 0,
      talentBonus: 0,
      collapsePenalty: 0
    };
  }

  const d1 = clampInt(input.dice[0], 1, 6);
  const d2 = clampInt(input.dice[1], 1, 6);
  const statBonus = clampInt(input.statValue, 1, 4);
  const itemBonus = clampInt(input.itemBonus ?? 0, 0, 2);
  const assistBonus = clampInt(input.assistBonus ?? 0, 0, 2);
  const talentBonus = clampInt(input.talentBonus ?? 0, 0, 2);
  const panicPenalty = input.isPanicked && input.stat === 'nerve' ? -1 : 0;
  const collapsePenalty = (input.isCollapsed ? -1 : 0) + panicPenalty;
  const bonus = statBonus + itemBonus + assistBonus + talentBonus + collapsePenalty;
  const total = d1 + d2 + bonus;

  let tier: RollTier;
  if (d1 === 6 && d2 === 6) {
    tier = 'crit-success';
  } else if (d1 === 1 && d2 === 1) {
    tier = 'crit-fail';
  } else if (total >= difficulty + 4) {
    tier = 'crit-success';
  } else if (total >= difficulty) {
    tier = 'success';
  } else if (total === difficulty - 1) {
    tier = 'partial';
  } else {
    tier = 'fail';
  }

  return {
    playerId: input.playerId,
    stat: input.stat,
    difficulty,
    dice: [d1, d2],
    bonus,
    total,
    tier,
    reason,
    statBonus,
    itemBonus,
    assistBonus,
    talentBonus,
    collapsePenalty
  };
}

/** 为每位玩家分配 3 张不重复候选职业卡（尽量错开） */
export function assignRoleOptionsForPlayers(
  players: GamePlayerSeed[],
  roleTemplates: RoleTemplate[],
  seedNumber: number
): Record<string, RoleTemplate[]> {
  const result: Record<string, RoleTemplate[]> = {};
  if (roleTemplates.length === 0) return result;

  const total = roleTemplates.length;
  const offset = Math.abs(Math.trunc(seedNumber)) % total;

  players.forEach((player, idx) => {
    const picked: RoleTemplate[] = [];
    const seen = new Set<string>();
    const start = (offset + idx * 2) % total;
    for (let step = 0; step < total && picked.length < 3; step += 1) {
      const tpl = roleTemplates[(start + step) % total];
      if (tpl && !seen.has(tpl.id)) {
        seen.add(tpl.id);
        picked.push(tpl);
      }
    }
    result[player.id] = picked;
  });

  return result;
}

/** 根据职业模板构建角色卡 */
export function createCharacterSheet(
  playerId: string,
  role: RoleTemplate,
  itemPool: ScenarioItem[]
): CharacterSheet {
  const itemById = new Map(itemPool.map((item) => [item.id, item]));
  const items: ScenarioItem[] = [];
  for (const itemId of role.startingItemIds) {
    const found = itemById.get(itemId);
    if (found) {
      items.push({ ...found });
    }
  }
  return {
    playerId,
    roleId: role.id,
    roleName: role.name,
    tagline: role.tagline,
    stats: { ...role.stats },
    hp: MAX_HP,
    maxHp: MAX_HP,
    san: MAX_SAN,
    maxSan: MAX_SAN,
    talentName: role.talentName,
    talentDesc: role.talentDesc,
    talentUsed: false,
    items
  };
}

/** 当 AI 未返回 ending 但已触达强制终局条件时的确定性兜底结算 */
export function buildFallbackEnding(
  state: InfiniteScriptServerState,
  scenario: ScenarioSkeleton,
  allDead: boolean,
  nextDoom: number
): InfiniteScriptEnding {
  const keyClueIds = new Set(scenario.cluePool.filter((c) => c.keyClue).map((c) => c.id));
  const unlockedKeyCount = state.clues.filter((c) => keyClueIds.has(c.id)).length;
  const keyRatio = keyClueIds.size > 0 ? unlockedKeyCount / keyClueIds.size : 0;

  const sheets = Object.values(state.characters);
  const aliveCount = sheets.filter((c) => c.hp > 0).length;

  const totalCrits = Object.values(state.critSuccessCounts).reduce((a, b) => a + b, 0);
  const totalFails = Object.values(state.critFailCounts).reduce((a, b) => a + b, 0);

  const highlights: string[] = [
    `共推进 ${state.actIndex} 幕，危机最终定格在 ${nextDoom}/${state.maxDoom}`,
    `小队存活 ${aliveCount}/${sheets.length} 人，掌握核心线索 ${unlockedKeyCount}/${keyClueIds.size} 条`
  ];
  if (totalCrits > 0) highlights.push(`全场共掷出 ${totalCrits} 次大成功高光时刻`);
  if (totalFails > 0) highlights.push(`全场共遭遇 ${totalFails} 次大失败名场面`);

  if (allDead) {
    return {
      outcome: 'defeat',
      grade: 'C',
      epilogue: `在《${scenario.title}》的最终浪潮中，最后一名轮回者倒在了终点之前。主神空间缓缓收回意识投影，副本宣告失守。`,
      highlights,
      isFallback: true
    };
  }

  if (nextDoom >= state.maxDoom && keyRatio < 0.5) {
    return {
      outcome: 'defeat',
      grade: 'C',
      epilogue: `危机倒计时彻底引爆，小队虽拼死抵抗，仍未能集齐关键真相破除《${scenario.title}》的封锁，被迫在混乱中紧急脱离。`,
      highlights,
      isFallback: true
    };
  }

  if (keyRatio >= 0.75 && aliveCount === sheets.length) {
    return {
      outcome: 'victory',
      grade: totalFails === 0 ? 'S' : 'A',
      epilogue: `凭借默契配合与关键线索拼图，全员在绝境中撕开了《${scenario.title}》的迷雾，安然返回主神空间。`,
      highlights,
      isFallback: true
    };
  }

  return {
    outcome: 'pyrrhic',
    grade: keyRatio >= 0.5 ? 'B' : 'C',
    epilogue: `在付出不小代价后，幸存者们勉强抓住一线生机逃离了《${scenario.title}》，但副本深处仍有未解之谜在暗中回响。`,
    highlights,
    isFallback: true
  };
}
