import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAvatarCache } from '../lib/avatarCache';
import { useAvatarStore } from './avatarStore';

const SAMPLE_IMG_1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ';
const SAMPLE_IMG_2 = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';

describe('avatarStore', () => {
  beforeEach(() => {
    localStorage.clear();
    useAvatarStore.setState({ cache: {} });
  });

  it('setAvatar 应立即更新 store 并持久化到 localStorage', () => {
    useAvatarStore.getState().setAvatar('u1', 2, SAMPLE_IMG_1);

    expect(useAvatarStore.getState().cache['u1']).toEqual({ v: 2, src: SAMPLE_IMG_1 });
    expect(loadAvatarCache()['u1']).toEqual({ v: 2, src: SAMPLE_IMG_1 });
  });

  it('syncUsers 仅拉取缺失或版本过期的用户，版本一致时零请求且对重复 id 去重', async () => {
    const fetcher = vi.fn(async (ids: string[]) => ({
      ok: true as const,
      avatars: Object.fromEntries(
        ids.map((id) => [id, { version: id === 'u1' ? 1 : 3, data: SAMPLE_IMG_2 }])
      )
    }));

    await useAvatarStore.getState().syncUsers(
      [
        { id: 'u1', avatarVersion: 1 },
        { id: 'u1', avatarVersion: 1 },
        { id: 'u2', avatarVersion: 3 },
        { id: 'u3', avatarVersion: 0 },
        { id: null, avatarVersion: 1 }
      ],
      fetcher
    );

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(['u1', 'u2']);
    expect(useAvatarStore.getState().cache['u1']?.src).toBe(SAMPLE_IMG_2);
    expect(useAvatarStore.getState().cache['u2']?.v).toBe(3);

    // 版本一致再次同步，应零请求
    await useAvatarStore.getState().syncUsers(
      [
        { id: 'u1', avatarVersion: 1 },
        { id: 'u2', avatarVersion: 3 }
      ],
      fetcher
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('fetcher 异常或未提供时静默降级不抛出异常', async () => {
    const failingFetcher = vi.fn(async () => {
      throw new Error('network error');
    });

    await expect(
      useAvatarStore.getState().syncUsers([{ id: 'u9', avatarVersion: 2 }], failingFetcher)
    ).resolves.toBeUndefined();
    expect(useAvatarStore.getState().cache['u9']).toBeUndefined();

    await expect(
      useAvatarStore.getState().syncUsers([{ id: 'u9', avatarVersion: 2 }], undefined)
    ).resolves.toBeUndefined();
  });
});
