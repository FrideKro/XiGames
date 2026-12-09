import type { CharacterSheet, InfiniteScriptSecretAgendaMode, SecretObjective } from './types.js';

interface ObjectiveTemplate {
  id: string;
  title: string;
  desc: string;
}

export const PERSONAL_OBJECTIVE_POOL: ObjectiveTemplate[] = [
  {
    id: 'obj-memento',
    title: '不空手而归',
    desc: '在终局结算时，背包中至少保留 2 件道具（不计消耗品是否用完，只要最终持有 ≥ 2 件）'
  },
  {
    id: 'obj-unscathed',
    title: '全身而退',
    desc: '终局时保持生命值 HP ≥ 7 且理智 SAN ≥ 6，避免陷入崩溃或重伤'
  },
  {
    id: 'obj-truth-seeker',
    title: '真相执念',
    desc: '积极调查关键区域，协助小队揭开至少 2 条核心线索并推动真相曝光'
  },
  {
    id: 'obj-guardian',
    title: '暗中护航',
    desc: '整场对局中至少协助队友 2 次，或关键时刻保护陷入危机的同伴免于濒死'
  },
  {
    id: 'obj-lone-wolf',
    title: '独行探秘',
    desc: '在副本中独自掌握至少 1 条私密线索，并由你主导一次高难度（难度 ≥ 11）的关键检定'
  },
  {
    id: 'obj-skeptic',
    title: '冷眼旁观',
    desc: '质疑看似善意的规则或 NPC，在剧情推进中至少识破或规避一次陷阱'
  },
  {
    id: 'obj-gambler',
    title: '豪赌时刻',
    desc: '在危机值较高时主动承担最危险的行动，至少赢下一次高光检定'
  },
  {
    id: 'obj-calm-mind',
    title: '绝对理性',
    desc: '全程拒绝被恐惧支配，终局时保持理智 SAN 为全场最高之一（≥ 7）'
  }
];

export const TRAITOR_OBJECTIVE_POOL: ObjectiveTemplate[] = [
  {
    id: 'traitor-sabotage',
    title: '暗线执行者 · 灾难催化',
    desc: '你已被主神暗中策反：在隐藏身份的前提下，暗中推高危机值直至失控，或阻止小队获得完美破局'
  },
  {
    id: 'traitor-hijack',
    title: '暗线执行者 · 独占核心',
    desc: '你背负主神的秘密指令：在终局前暗中误导调查方向，让小队无法达成完美胜利，且你本人必须存活到终局'
  },
  {
    id: 'traitor-chaos',
    title: '暗线执行者 · 瓦解信任',
    desc: '你是潜伏在队伍中的破坏者：制造分歧并诱发至少一次高危失误，使副本陷入惨胜或失守结局'
  }
];

/**
 * 为已建卡的角色确定性分配隐藏暗线目标。
 * - off: 不分配
 * - personal: 全员获得互不重复的轻度个人执念
 * - traitor: >= 4 人时抽取 1 名暗线执行者，其余人获得个人执念；< 4 人时自动降级为 personal
 */
export function assignSecretObjectives(
  characters: Record<string, CharacterSheet>,
  playerIds: string[],
  mode: InfiniteScriptSecretAgendaMode,
  seedNumber: number
): Record<string, CharacterSheet> {
  if (mode === 'off' || playerIds.length === 0) {
    return characters;
  }

  const next: Record<string, CharacterSheet> = {};
  const seed = Math.abs(Math.trunc(seedNumber));
  const enableTraitor = mode === 'traitor' && playerIds.length >= 4;
  const traitorIndex = enableTraitor ? seed % playerIds.length : -1;
  const personalOffset = seed % PERSONAL_OBJECTIVE_POOL.length;

  let personalCursor = 0;
  playerIds.forEach((playerId, idx) => {
    const sheet = characters[playerId];
    if (!sheet) return;

    let objective: SecretObjective;
    if (idx === traitorIndex) {
      const tpl = TRAITOR_OBJECTIVE_POOL[seed % TRAITOR_OBJECTIVE_POOL.length]!;
      objective = {
        id: tpl.id,
        title: tpl.title,
        desc: tpl.desc,
        isTraitor: true,
        completed: false
      };
    } else {
      const tpl =
        PERSONAL_OBJECTIVE_POOL[
          (personalOffset + personalCursor) % PERSONAL_OBJECTIVE_POOL.length
        ]!;
      personalCursor += 1;
      objective = {
        id: tpl.id,
        title: tpl.title,
        desc: tpl.desc,
        isTraitor: false,
        completed: false
      };
    }

    next[playerId] = {
      ...sheet,
      secretObjective: objective
    };
  });

  // 保留可能不在 playerIds 里的角色（防御性）
  for (const [id, sheet] of Object.entries(characters)) {
    if (!next[id]) {
      next[id] = sheet;
    }
  }

  return next;
}
