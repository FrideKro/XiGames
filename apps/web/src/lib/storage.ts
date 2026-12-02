import type { GameId, ThemeId } from '@xigames/shared';

const THEME_KEY = 'xigames:theme';
const PROFILE_KEY = 'xigames:profile';
const ROOM_TOKEN_PREFIX = 'xigames:room-token:';
const RECENT_GAMES_KEY = 'xigames:recent-games';

export interface SavedProfile {
  name: string;
  avatar: string;
}

export function getSavedTheme(): ThemeId | null {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'cyber-board' || val === 'warm-tabletop' ? val : null;
  } catch {
    return null;
  }
}

export function saveTheme(theme: ThemeId): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore storage quota errors
  }
}

export function getSavedProfile(): SavedProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedProfile>;
    if (typeof parsed.name === 'string' && typeof parsed.avatar === 'string') {
      return { name: parsed.name, avatar: parsed.avatar };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveProfile(profile: SavedProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function getRoomToken(roomId: string): string | null {
  try {
    return localStorage.getItem(`${ROOM_TOKEN_PREFIX}${roomId}`);
  } catch {
    return null;
  }
}

export function saveRoomToken(roomId: string, token: string): void {
  try {
    localStorage.setItem(`${ROOM_TOKEN_PREFIX}${roomId}`, token);
  } catch {
    // ignore
  }
}

export function clearRoomToken(roomId: string): void {
  try {
    localStorage.removeItem(`${ROOM_TOKEN_PREFIX}${roomId}`);
  } catch {
    // ignore
  }
}

export function getRecentGameIds(): GameId[] {
  try {
    const raw = localStorage.getItem(RECENT_GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is GameId => typeof item === 'string');
  } catch {
    return [];
  }
}

export function recordRecentGameId(gameId: GameId): void {
  try {
    const next = [gameId, ...getRecentGameIds().filter((id) => id !== gameId)].slice(0, 4);
    localStorage.setItem(RECENT_GAMES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}
