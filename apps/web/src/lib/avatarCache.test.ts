import { beforeEach, describe, expect, it } from 'vitest';
import {
  avatarMapFromCache,
  diffAvatarVersions,
  loadAvatarCache,
  putAvatar,
  saveAvatarCache
} from './avatarCache';

describe('avatarCache', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('avatarVersion 为 0 且无旧缓存时零请求，版本变化时才识别待同步项', () => {
    let cache = loadAvatarCache();
    expect(cache).toEqual({});

    expect(diffAvatarVersions([{ id: 'u1', avatarVersion: 0 }], cache)).toEqual([]);

    expect(
      diffAvatarVersions(
        [
          { id: 'u1', avatarVersion: 0 },
          { id: 'u2', avatarVersion: 2 }
        ],
        cache
      )
    ).toEqual([{ id: 'u2', version: 2 }]);

    cache = putAvatar(cache, 'u2', 2, 'data:image/jpeg;base64,abc');
    saveAvatarCache(cache);
    const reloaded = loadAvatarCache();

    expect(diffAvatarVersions([{ id: 'u2', avatarVersion: 2 }], reloaded)).toEqual([]);
    expect(avatarMapFromCache([{ id: 'u1' }, { id: 'u2' }], reloaded).get('u2')).toBe(
      'data:image/jpeg;base64,abc'
    );

    // 清空头像（version 升为 3，src 为 null）后产生负缓存，不重复请求也不输出 src
    const cleared = putAvatar(reloaded, 'u2', 3, null);
    expect(diffAvatarVersions([{ id: 'u2', avatarVersion: 3 }], cleared)).toEqual([]);
    expect(avatarMapFromCache([{ id: 'u2' }], cleared).has('u2')).toBe(false);
  });

  it('损坏的本地缓存 JSON 自动丢弃不抛异常', () => {
    localStorage.setItem('xigames:avatar-cache', '{corrupted');
    expect(loadAvatarCache()).toEqual({});
  });
});
