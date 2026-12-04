import type {
  AdminRoomSummary,
  GameConfigField,
  GameId,
  GameMeta,
  InviteCheckResponse
} from '@xigames/shared';

export interface GameCatalogItem {
  meta: GameMeta;
  defaultConfig: Record<string, unknown>;
  configFields: GameConfigField[];
}

export interface SiteSettings {
  hideSite: boolean;
}

export interface AdminMeResponse {
  authenticated: boolean;
  username: string | null;
  hideSite: boolean;
}

export interface AdminStatsResponse {
  ok: true;
  ai: {
    configured: boolean;
    model: string;
    baseUrl: string;
  };
  wordPairs: {
    total: number;
    builtinCount: number;
    aiCount: number;
  };
  turtleSoups: {
    total: number;
    builtinCount: number;
    aiCount: number;
  };
  bluffQuestions: {
    total: number;
    builtinCount: number;
    aiCount: number;
  };
  truthOrDarePrompts: {
    total: number;
    builtinCount: number;
    aiCount: number;
  };
}

export interface CreateRoomResponse {
  ok: true;
  room: {
    roomId: string;
    title: string;
    gameId: GameId;
    inviteCode: string;
    inviteUrl: string;
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers
    }
  });

  let data: (T & { error?: string }) | null = null;
  try {
    data = (await res.json()) as T & { error?: string };
  } catch {
    data = null;
  }

  if (!res.ok) {
    throw new Error(data?.error || `请求失败 (${res.status})`);
  }
  if (data === null) {
    throw new Error(`响应解析失败 (${res.status})`);
  }
  return data;
}

export const api = {
  getGames(): Promise<{ games: GameCatalogItem[] }> {
    return requestJson('/api/games');
  },
  getAdminMe(): Promise<AdminMeResponse> {
    return requestJson('/api/admin/me');
  },
  adminLogin(username: string, password: string): Promise<{ ok: true; username: string }> {
    return requestJson('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
  },
  adminLogout(): Promise<{ ok: true }> {
    return requestJson('/api/admin/logout', { method: 'POST' });
  },
  listAdminRooms(): Promise<{ ok: true; rooms: AdminRoomSummary[] }> {
    return requestJson('/api/admin/rooms');
  },
  getAdminStats(): Promise<AdminStatsResponse> {
    return requestJson('/api/admin/stats');
  },
  getAdminSettings(): Promise<{ ok: true; settings: SiteSettings }> {
    return requestJson('/api/admin/settings');
  },
  updateAdminSettings(payload: Partial<SiteSettings>): Promise<{ ok: true; settings: SiteSettings }> {
    return requestJson('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  createRoom(payload: {
    title?: string;
    gameId: GameId;
    config?: Record<string, unknown>;
  }): Promise<CreateRoomResponse> {
    return requestJson('/api/admin/rooms', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  deleteRoom(roomId: string): Promise<{ ok: true }> {
    return requestJson(`/api/admin/rooms/${encodeURIComponent(roomId)}`, {
      method: 'DELETE'
    });
  },
  checkInvite(code: string): Promise<InviteCheckResponse> {
    return requestJson(`/api/invite/${encodeURIComponent(code)}`);
  }
};
