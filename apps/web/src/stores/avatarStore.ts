import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import type { UserAvatarsBatchResponse } from '@xigames/shared';
import { api } from '../lib/api';
import {
  diffAvatarVersions,
  loadAvatarCache,
  putAvatar,
  saveAvatarCache,
  type AvatarCache
} from '../lib/avatarCache';

export type AvatarFetcher = (ids: string[]) => Promise<UserAvatarsBatchResponse>;

export interface AvatarUserInput {
  id?: string | null;
  avatarVersion?: number;
}

interface AvatarStoreState {
  cache: AvatarCache;
  setAvatar: (userId: string, version: number, src: string | null) => void;
  syncUsers: (users: readonly AvatarUserInput[], fetcher?: AvatarFetcher) => Promise<void>;
}

const inFlightIds = new Set<string>();

function normalizeUsers(
  users: readonly AvatarUserInput[]
): Array<{ id: string; avatarVersion?: number }> {
  const byId = new Map<string, number | undefined>();
  for (const user of users) {
    const id = typeof user.id === 'string' ? user.id.trim() : '';
    if (!id) continue;
    const prev = byId.get(id);
    const next = user.avatarVersion;
    if (prev === undefined || (next !== undefined && next > prev)) {
      byId.set(id, next);
    }
  }
  return Array.from(byId.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, avatarVersion]) => ({ id, avatarVersion }));
}

export const useAvatarStore = create<AvatarStoreState>((set, get) => ({
  cache: loadAvatarCache(),

  setAvatar(userId, version, src) {
    const cleanId = userId.trim();
    if (!cleanId) return;
    const nextCache = putAvatar(get().cache, cleanId, version, src);
    saveAvatarCache(nextCache);
    set({ cache: nextCache });
  },

  async syncUsers(users, fetcher) {
    const fetchFn = fetcher ?? api?.getUserAvatars;
    if (typeof fetchFn !== 'function') return;

    const normalized = normalizeUsers(users);
    if (normalized.length === 0) return;

    const need = diffAvatarVersions(normalized, get().cache).filter(
      (item) => !inFlightIds.has(`${item.id}:${item.version}`)
    );
    if (need.length === 0) return;

    const keys = need.map((item) => `${item.id}:${item.version}`);
    for (const key of keys) inFlightIds.add(key);

    try {
      const needIds = need.map((item) => item.id);
      for (let i = 0; i < needIds.length; i += 50) {
        const chunk = needIds.slice(i, i + 50);
        const res = await fetchFn(chunk);
        if (!res?.avatars) continue;
        let nextCache = get().cache;
        let changed = false;
        for (const [uid, info] of Object.entries(res.avatars)) {
          nextCache = putAvatar(nextCache, uid, info.version, info.data);
          changed = true;
        }
        if (changed) {
          saveAvatarCache(nextCache);
          set({ cache: nextCache });
        }
      }
    } catch {
      // 头像同步失败时静默降级为预设 Emoji，不阻断主流程
    } finally {
      for (const key of keys) inFlightIds.delete(key);
    }
  }
}));

/**
 * 订阅并增量同步一组用户的自定义图片头像。
 * 当 userId/avatarVersion 组合变化且本地缓存缺失或过期时自动拉取。
 */
export function useSyncAvatars(users: readonly AvatarUserInput[], fetcher?: AvatarFetcher): void {
  const syncUsers = useAvatarStore((s) => s.syncUsers);
  const normalized = useMemo(() => normalizeUsers(users), [users]);
  const signature = useMemo(
    () => normalized.map((u) => `${u.id}:${u.avatarVersion ?? 0}`).join('|'),
    [normalized]
  );

  useEffect(() => {
    if (!signature) return;
    void syncUsers(normalized, fetcher);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, syncUsers, fetcher]);
}
