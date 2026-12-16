import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearRoomToken,
  getRecentGameIds,
  getRoomToken,
  getSavedProfile,
  recordRecentGameId,
  saveProfile,
  saveRoomToken
} from './storage';

describe('storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('正确读写个人资料与房间重连令牌', () => {
    saveProfile({ name: '阿明', avatar: '🦊' });
    expect(getSavedProfile()).toEqual({ name: '阿明', avatar: '🦊' });

    saveRoomToken('room-1', 'tok-abc');
    expect(getRoomToken('room-1')).toBe('tok-abc');
    clearRoomToken('room-1');
    expect(getRoomToken('room-1')).toBeNull();
  });

  it('损坏 JSON 容错且最近游戏列表去重并最多保留 4 条', () => {
    localStorage.setItem('xigames:profile', '{bad-json');
    expect(getSavedProfile()).toBeNull();

    localStorage.setItem('xigames:recent-games', '{bad-json');
    expect(getRecentGameIds()).toEqual([]);

    recordRecentGameId('undercover');
    recordRecentGameId('wavelength');
    recordRecentGameId('taboo-head');
    recordRecentGameId('fake-artist');
    recordRecentGameId('number-bomb');
    recordRecentGameId('wavelength');

    expect(getRecentGameIds()).toEqual(['wavelength', 'number-bomb', 'fake-artist', 'taboo-head']);
  });
});
