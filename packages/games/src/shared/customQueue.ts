export const MAX_CUSTOM_QUEUE_SIZE = 12;
export const MAX_CUSTOM_SUBMISSIONS_PER_PLAYER = 3;

export interface CustomQueueEntry<TItem> {
  item: TItem;
  authorId: string;
}

/**
 * 将 AI 生成的题项与本地内置题库交替穿插合并，保证有 AI 题时体验新鲜且不脱离本地兜底
 */
export function interleaveSeedPool<TItem extends { id: string }>(
  aiItems: readonly TItem[] | undefined,
  builtinItems: readonly TItem[]
): TItem[] {
  if (!aiItems || aiItems.length === 0) {
    return [...builtinItems];
  }
  const seenIds = new Set<string>();
  const result: TItem[] = [];
  const maxLen = Math.max(aiItems.length, builtinItems.length);
  for (let i = 0; i < maxLen; i += 1) {
    const ai = aiItems[i];
    if (ai && !seenIds.has(ai.id)) {
      seenIds.add(ai.id);
      result.push(ai);
    }
    const builtin = builtinItems[i];
    if (builtin && !seenIds.has(builtin.id)) {
      seenIds.add(builtin.id);
      result.push(builtin);
    }
  }
  return result;
}

export function canSubmitCustomEntry(
  queue: readonly CustomQueueEntry<unknown>[],
  submitCounts: Readonly<Record<string, number>>,
  playerId: string
): { ok: true } | { ok: false; message: string } {
  const count = submitCounts[playerId] ?? 0;
  if (count >= MAX_CUSTOM_SUBMISSIONS_PER_PLAYER) {
    return {
      ok: false,
      message: `每位玩家本局最多匿名塞 ${MAX_CUSTOM_SUBMISSIONS_PER_PLAYER} 道内梗题`
    };
  }
  if (queue.length >= MAX_CUSTOM_QUEUE_SIZE) {
    return {
      ok: false,
      message: `本桌内梗题库已满（最多待揭晓 ${MAX_CUSTOM_QUEUE_SIZE} 道）`
    };
  }
  return { ok: true };
}

export function getMyCustomRemaining(
  submitCounts: Readonly<Record<string, number>>,
  playerId: string,
  isSeated: boolean
): number {
  if (!isSeated) return 0;
  return Math.max(0, MAX_CUSTOM_SUBMISSIONS_PER_PLAYER - (submitCounts[playerId] ?? 0));
}

export function popCustomQueueHead<TItem>(queue: readonly CustomQueueEntry<TItem>[]): {
  item: TItem | null;
  rest: CustomQueueEntry<TItem>[];
} {
  if (queue.length === 0) {
    return { item: null, rest: [] };
  }
  const [head, ...rest] = queue;
  return { item: head ? head.item : null, rest };
}

export function popCustomQueueExcludingAuthor<TItem>(
  queue: readonly CustomQueueEntry<TItem>[],
  excludedAuthorId: string
): { item: TItem | null; rest: CustomQueueEntry<TItem>[] } {
  const idx = queue.findIndex((entry) => entry.authorId !== excludedAuthorId);
  if (idx === -1) {
    return { item: null, rest: [...queue] };
  }
  const picked = queue[idx]!;
  const rest = [...queue.slice(0, idx), ...queue.slice(idx + 1)];
  return { item: picked.item, rest };
}

export function isValidCustomTheme(
  value: unknown
): value is 'dinner' | 'friends' | 'couple' | 'late-night' {
  return value === 'dinner' || value === 'friends' || value === 'couple' || value === 'late-night';
}
