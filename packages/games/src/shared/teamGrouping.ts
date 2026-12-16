export type GroupingMode = 'two-teams' | 'three-teams' | 'pairs';

export interface GroupConstraint {
  id: string;
  type: 'same' | 'apart';
  playerA: string;
  playerB: string;
}

export interface GroupTeam {
  id: string;
  name: string;
  avatar: string;
  playerIds: string[];
}

export interface GroupAssignment {
  mode: GroupingMode;
  teams: GroupTeam[];
  byePlayerId: string | null;
  seatIdsSnapshot: string[];
  createdAt: number;
}

export interface GroupingPlayerInput {
  id: string;
  name: string;
}

export type GroupingSolveResult =
  | { ok: true; assignment: GroupAssignment }
  | { ok: false; error: string; conflictingConstraintIds: string[] };

const TEAM_PRESETS: ReadonlyArray<{ name: string; avatar: string }> = [
  { name: '红队', avatar: '🔴' },
  { name: '蓝队', avatar: '🔵' },
  { name: '金队', avatar: '🟡' },
  { name: '绿队', avatar: '🟢' },
  { name: '紫队', avatar: '🟣' },
  { name: '橙队', avatar: '🟠' },
  { name: '白队', avatar: '⚪' },
  { name: '棕队', avatar: '🟤' }
];

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

export function generateTeamGrouping(params: {
  players: readonly GroupingPlayerInput[];
  mode: GroupingMode;
  constraints?: readonly GroupConstraint[];
  lastByePlayerId?: string | null;
  now?: number;
  random?: () => number;
}): GroupingSolveResult {
  const {
    players,
    mode,
    constraints = [],
    lastByePlayerId = null,
    now = Date.now(),
    random = Math.random
  } = params;

  const n = players.length;
  const minRequired = mode === 'three-teams' ? 3 : 2;
  if (n < minRequired) {
    return {
      ok: false,
      error:
        mode === 'three-teams'
          ? `分三队至少需要 3 位玩家（当前 ${n} 人）`
          : `分组至少需要 2 位玩家（当前 ${n} 人）`,
      conflictingConstraintIds: []
    };
  }

  const nameMap = new Map(players.map((p) => [p.id, p.name]));
  const seatIds = players.map((p) => p.id);
  const seatSet = new Set(seatIds);

  // 仅保留双方都在当前有效席位内的约束
  const activeConstraints = constraints.filter(
    (c) => seatSet.has(c.playerA) && seatSet.has(c.playerB) && c.playerA !== c.playerB
  );

  // 1. 直接矛盾检测（同一对既同队又分开）
  const samePairMap = new Map<string, string>();
  for (const c of activeConstraints) {
    const pairKey = [c.playerA, c.playerB].sort().join('|');
    if (c.type === 'same') {
      samePairMap.set(pairKey, c.id);
    }
  }
  for (const c of activeConstraints) {
    if (c.type === 'apart') {
      const pairKey = [c.playerA, c.playerB].sort().join('|');
      const sameId = samePairMap.get(pairKey);
      if (sameId) {
        return {
          ok: false,
          error: `约束冲突：${nameMap.get(c.playerA)} 与 ${nameMap.get(c.playerB)} 同时设置了「同队」和「分开」`,
          conflictingConstraintIds: [sameId, c.id]
        };
      }
    }
  }

  // 2. 并查集构建「同队」连通分量
  const parent = new Map<string, string>();
  for (const id of seatIds) parent.set(id, id);
  const find = (x: string): string => {
    let cur = x;
    while (parent.get(cur) !== cur) {
      cur = parent.get(cur)!;
    }
    let node = x;
    while (parent.get(node) !== cur) {
      const next = parent.get(node)!;
      parent.set(node, cur);
      node = next;
    }
    return cur;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const sameConstraints = activeConstraints.filter((c) => c.type === 'same');
  const apartConstraints = activeConstraints.filter((c) => c.type === 'apart');
  for (const c of sameConstraints) {
    union(c.playerA, c.playerB);
  }

  // 3. 传递矛盾检测：同一连通分量内存在「分开」约束
  for (const c of apartConstraints) {
    if (find(c.playerA) === find(c.playerB)) {
      const relatedSameIds = sameConstraints
        .filter((s) => find(s.playerA) === find(c.playerA))
        .map((s) => s.id);
      return {
        ok: false,
        error: `约束冲突：${nameMap.get(c.playerA)} 与 ${nameMap.get(c.playerB)} 因「同队」绑定已同组，无法再设为「分开」`,
        conflictingConstraintIds: [c.id, ...relatedSameIds]
      };
    }
  }

  // 构建分量列表
  const compMap = new Map<string, string[]>();
  for (const id of seatIds) {
    const root = find(id);
    const list = compMap.get(root) ?? [];
    list.push(id);
    compMap.set(root, list);
  }

  const teamCount = mode === 'two-teams' ? 2 : mode === 'three-teams' ? 3 : Math.floor(n / 2);
  const hasBye = mode === 'pairs' && n % 2 === 1;
  const maxTeamSize = mode === 'pairs' ? 2 : Math.ceil(n / teamCount);

  // 4. 检查单队容量限制
  for (const [root, members] of compMap.entries()) {
    if (members.length > maxTeamSize) {
      const relatedSameIds = sameConstraints
        .filter((s) => find(s.playerA) === root)
        .map((s) => s.id);
      const names = members.map((id) => nameMap.get(id)).join('、');
      return {
        ok: false,
        error: `约束冲突：${names} 共 ${members.length} 人绑定同队，超出当前模式单队上限（${maxTeamSize} 人）`,
        conflictingConstraintIds: relatedSameIds
      };
    }
  }

  // 5. 若为奇数配对，先挑轮空候选（大小=1 的分量，且优先不选 lastByePlayerId）
  const singleIds = [...compMap.entries()]
    .filter(([, members]) => members.length === 1)
    .map(([, members]) => members[0]!);

  if (hasBye && singleIds.length === 0) {
    return {
      ok: false,
      error: '奇数人数配对需要 1 位可轮空成员，当前全员均已两两绑定同队，请解除一组同队约束',
      conflictingConstraintIds: sameConstraints.map((c) => c.id)
    };
  }

  const byeCandidates: Array<string | null> = hasBye
    ? [
        ...shuffle(
          singleIds.filter((id) => id !== lastByePlayerId),
          random
        ),
        ...(lastByePlayerId && singleIds.includes(lastByePlayerId) ? [lastByePlayerId] : [])
      ]
    : [null];

  // 6. 构建分量间的「分开」邻接表
  const apartRoots = new Map<string, Set<string>>();
  for (const root of compMap.keys()) apartRoots.set(root, new Set());
  for (const c of apartConstraints) {
    const ra = find(c.playerA);
    const rb = find(c.playerB);
    apartRoots.get(ra)!.add(rb);
    apartRoots.get(rb)!.add(ra);
  }

  // 目标各队人数（尽量均分）
  const activeCount = hasBye ? n - 1 : n;
  const baseSize = Math.floor(activeCount / teamCount);
  const extraCount = activeCount % teamCount;
  const targetCaps = Array.from({ length: teamCount }, (_, idx) =>
    idx < extraCount ? baseSize + 1 : baseSize
  );

  for (const byeId of byeCandidates) {
    const byeRoot = byeId ? find(byeId) : null;
    const comps = shuffle(
      [...compMap.entries()]
        .filter(([root]) => root !== byeRoot)
        .map(([root, members]) => ({ root, members: shuffle(members, random) })),
      random
    ).sort((a, b) => {
      // 大分量、约束多的优先放置，极大剪枝
      if (b.members.length !== a.members.length) return b.members.length - a.members.length;
      return (apartRoots.get(b.root)?.size ?? 0) - (apartRoots.get(a.root)?.size ?? 0);
    });

    const buckets: Array<{ roots: string[]; members: string[] }> = Array.from(
      { length: teamCount },
      () => ({ roots: [], members: [] })
    );

    let steps = 0;
    const MAX_STEPS = 20_000;

    const dfs = (index: number): boolean => {
      if (index === comps.length) return true;
      steps += 1;
      if (steps > MAX_STEPS) return false;

      const comp = comps[index]!;
      const forbidden = apartRoots.get(comp.root)!;
      // 随机化同容量桶尝试顺序，保证重抽结果有随机性
      const bucketOrder = shuffle(
        Array.from({ length: teamCount }, (_, i) => i),
        random
      );
      const triedSignatures = new Set<string>();

      for (const bi of bucketOrder) {
        const bucket = buckets[bi]!;
        const cap = targetCaps[bi]!;
        if (bucket.members.length + comp.members.length > cap) continue;
        if (bucket.roots.some((r) => forbidden.has(r))) continue;

        // 空桶对称性剪枝
        const sig = bucket.members.length === 0 ? `empty-${cap}` : `idx-${bi}`;
        if (triedSignatures.has(sig)) continue;
        triedSignatures.add(sig);

        bucket.roots.push(comp.root);
        bucket.members.push(...comp.members);
        if (dfs(index + 1)) return true;
        bucket.roots.pop();
        bucket.members.length -= comp.members.length;
      }
      return false;
    };

    if (dfs(0)) {
      const teams: GroupTeam[] = buckets.map((bucket, idx) => {
        const preset = TEAM_PRESETS[idx % TEAM_PRESETS.length]!;
        return {
          id: `team-${idx + 1}`,
          name: mode === 'pairs' ? `第 ${idx + 1} 对` : preset.name,
          avatar: preset.avatar,
          playerIds: bucket.members
        };
      });
      return {
        ok: true,
        assignment: {
          mode,
          teams,
          byePlayerId: byeId,
          seatIdsSnapshot: [...seatIds],
          createdAt: now
        }
      };
    }
  }

  return {
    ok: false,
    error: '当前「分开」或「同队」约束过多，无法在所选队数下满足，请解除部分约束后重抽',
    conflictingConstraintIds: activeConstraints.map((c) => c.id)
  };
}
