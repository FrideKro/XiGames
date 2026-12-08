// 头像本地缓存：用户公开信息仅下发 avatarVersion（小整数），
// data URL 按 userId 缓存在 localStorage，版本一致零请求、不一致才按需批量拉取

export interface AvatarCacheEntry {
  v: number;
  src: string | null;
}

export type AvatarCache = Record<string, AvatarCacheEntry>;

export interface AvatarSyncItem {
  id: string;
  version: number;
}

const AVATAR_CACHE_KEY = 'xigames:avatar-cache';

/** 读取本地头像缓存；损坏或格式不合法数据时整体弃用 */
export function loadAvatarCache(): AvatarCache {
  try {
    const raw = localStorage.getItem(AVATAR_CACHE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: AvatarCache = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const entry = value as Partial<AvatarCacheEntry> | null;
      if (
        entry &&
        typeof entry.v === 'number' &&
        (entry.src === null ||
          (typeof entry.src === 'string' && entry.src.startsWith('data:image/')))
      ) {
        out[key] = { v: entry.v, src: entry.src };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** 持久化头像缓存；隐私模式或配额不足时静默放弃 */
export function saveAvatarCache(cache: AvatarCache): void {
  try {
    localStorage.setItem(AVATAR_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota errors
  }
}

/** 找出本地缓存缺失或版本过期的用户，返回待拉取列表 */
export function diffAvatarVersions(
  users: Array<{ id: string; avatarVersion?: number }>,
  cache: AvatarCache
): AvatarSyncItem[] {
  const need: AvatarSyncItem[] = [];
  for (const user of users) {
    const version = user.avatarVersion ?? 0;
    const entry = cache[user.id];
    if (version === 0 && (!entry || entry.v === 0)) continue;
    if (!entry || entry.v !== version) {
      need.push({ id: user.id, version });
    }
  }
  return need;
}

/** 不可变写入单条头像缓存 */
export function putAvatar(
  cache: AvatarCache,
  userId: string,
  version: number,
  src: string | null
): AvatarCache {
  return { ...cache, [userId]: { v: version, src } };
}

/** 由缓存构建 userId → data URL 映射 */
export function avatarMapFromCache(
  users: Array<{ id: string }>,
  cache: AvatarCache
): Map<string, string> {
  const map = new Map<string, string>();
  for (const user of users) {
    const src = cache[user.id]?.src;
    if (src) map.set(user.id, src);
  }
  return map;
}
