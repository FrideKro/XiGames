export interface AnonymousVoteTallyItem {
  playerId: string;
  votes: number;
}

export interface AnonymousVoteTallyResult {
  tallies: AnonymousVoteTallyItem[];
  maxVotes: number;
  winnerIds: string[];
  totalVotes: number;
  abstainCount: number;
  isTie: boolean;
  isAllAbstain: boolean;
}

export interface AnonymousVoteValidation {
  ok: boolean;
  reason?: 'not_eligible' | 'invalid_target' | 'self_vote_forbidden';
}

export function validateAnonymousVote(params: {
  eligiblePlayerIds: readonly string[];
  voterId: string;
  targetId: string;
  allowSelfVote: boolean;
}): AnonymousVoteValidation {
  const { eligiblePlayerIds, voterId, targetId, allowSelfVote } = params;
  if (!eligiblePlayerIds.includes(voterId)) {
    return { ok: false, reason: 'not_eligible' };
  }
  if (!eligiblePlayerIds.includes(targetId)) {
    return { ok: false, reason: 'invalid_target' };
  }
  if (!allowSelfVote && voterId === targetId) {
    return { ok: false, reason: 'self_vote_forbidden' };
  }
  return { ok: true };
}

/**
 * 匿名计票纯函数（供 D01 聚会工具箱匿名投票与 E01 今晚谁最像复用）
 * 仅统计有效冻结席位内的投票，不暴露任何投票人映射
 */
export function tallyAnonymousVotes(
  eligiblePlayerIds: readonly string[],
  votes: Readonly<Record<string, string>>,
  allowSelfVote = false
): AnonymousVoteTallyResult {
  const eligibleSet = new Set(eligiblePlayerIds);
  const counts = new Map<string, number>();
  for (const id of eligiblePlayerIds) {
    counts.set(id, 0);
  }

  let totalVotes = 0;
  for (const [voterId, targetId] of Object.entries(votes)) {
    if (!eligibleSet.has(voterId) || !eligibleSet.has(targetId)) continue;
    if (!allowSelfVote && voterId === targetId) continue;
    counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    totalVotes += 1;
  }

  const orderIndex = new Map<string, number>();
  eligiblePlayerIds.forEach((id, idx) => orderIndex.set(id, idx));

  const tallies: AnonymousVoteTallyItem[] = eligiblePlayerIds
    .map((playerId) => ({
      playerId,
      votes: counts.get(playerId) ?? 0
    }))
    .sort((a, b) => {
      if (b.votes !== a.votes) return b.votes - a.votes;
      return (orderIndex.get(a.playerId) ?? 0) - (orderIndex.get(b.playerId) ?? 0);
    });

  const maxVotes = tallies[0]?.votes ?? 0;
  const winnerIds =
    maxVotes > 0
      ? tallies.filter((item) => item.votes === maxVotes).map((item) => item.playerId)
      : [];
  const abstainCount = Math.max(0, eligiblePlayerIds.length - totalVotes);

  return {
    tallies,
    maxVotes,
    winnerIds,
    totalVotes,
    abstainCount,
    isTie: winnerIds.length > 1,
    isAllAbstain: totalVotes === 0
  };
}
