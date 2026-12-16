import type {
  AdminRoomSummary,
  AuthUserPublic,
  GameConfigField,
  GameId,
  GameMeta,
  GameRecordDetail,
  GameRecordSummary,
  InviteCheckResponse,
  PartySessionReport,
  PartySessionSummaryItem,
  PartyShareOptions,
  PartySummaryResult,
  PublicSharePayload,
  RecordStatsResponse,
  RoomEntryPolicy,
  ShareExpiryMode,
  ShareLinkItem,
  StatsPeriod,
  UserAvatarsBatchResponse,
  UserRole,
  UserStatus
} from '@xigames/shared';

export interface GameCatalogItem {
  meta: GameMeta;
  defaultConfig: Record<string, unknown>;
  configFields: GameConfigField[];
}

export interface SiteSettings {
  hideSite: boolean;
}

export type AdminUserPublic = AuthUserPublic & {
  hasPassword?: boolean;
};

export interface AdminMeResponse {
  authenticated: boolean;
  username: string | null;
  role: UserRole | null;
  user: AuthUserPublic | null;
  hideSite: boolean;
}

export interface LoginResponse {
  ok: true;
  username: string;
  role: UserRole;
  user: AuthUserPublic;
}

export type AiSortMode = 'manual' | 'auto';
export type AiNodeSource = 'env' | 'custom';
export type AiEndpointHealth = 'unconfigured' | 'disabled' | 'healthy' | 'degraded' | 'cooldown';

export interface AiPolicyConfig {
  sortMode: AiSortMode;
  timeoutMs: number;
  failoverThreshold: number;
  failoverCooldownMs: number;
  envModelEnabled: boolean;
  envModelPriority: number;
}

export interface AiChannelView {
  id: string;
  source: AiNodeSource;
  readonly: boolean;
  name: string;
  baseUrl: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AiEndpointStatus {
  id: string;
  source: AiNodeSource;
  readonly: boolean;
  channelId: string;
  channelName: string;
  configured: boolean;
  enabled: boolean;
  channelEnabled: boolean;
  modelEnabled: boolean;
  model: string;
  label: string;
  baseUrl: string;
  priority: number;
  timeoutMs: number | null;
  effectiveTimeoutMs: number;
  extraParamsRaw: string | null;
  health: AiEndpointHealth;
  consecutiveFailures: number;
  cooldownRemainingMs: number;
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  lastError: string | null;
  ewmaSuccessRate: number;
  ewmaLatencyMs: number;
  sampleCount: number;
  autoScore: number;
  activeRank: number | null;
}

export interface AiServiceStatus {
  configured: boolean;
  model: string;
  baseUrl: string;
  disableThinking: boolean;
  sortMode: AiSortMode;
  timeoutMs: number;
  failoverThreshold: number;
  failoverCooldownMs: number;
  activeModelId: string | null;
  failoverActive: boolean;
  enabledCount: number;
  healthyCount: number;
  endpoints: AiEndpointStatus[];
}

export interface AiAdminConfigView {
  policy: AiPolicyConfig;
  channels: AiChannelView[];
  status: AiServiceStatus;
}

export interface AiEndpointTestResult {
  ok: boolean;
  modelId: string;
  channelName: string;
  model: string;
  latencyMs: number;
  replyPreview: string | null;
  error: string | null;
}

export interface AdminStatsResponse {
  ok: true;
  ai: AiServiceStatus;
  wordPairs: {
    total: number;
    builtinCount: number;
    aiCount: number;
  };
  truthOrDarePrompts: {
    total: number;
    builtinCount: number;
    aiCount: number;
  };
  tabooCards: {
    total: number;
    builtinCount: number;
    aiCount: number;
  };
  fakeArtistWords: {
    total: number;
    builtinCount: number;
    aiCount: number;
  };
}

export type WordBankKey = 'wordPairs' | 'truthOrDarePrompts' | 'tabooCards' | 'fakeArtistWords';

export interface ExpandWordBankPayload {
  bank: WordBankKey;
  count: number;
  theme?: string;
  questionType?: 'mixed' | 'rare-word' | 'trivia';
  choice?: 'mixed' | 'truth' | 'dare';
  relation?: 'all' | 'friends' | 'besties' | 'couple' | 'drinking';
  intensity?: 'mixed' | 'mild' | 'flirt' | 'spicy' | 'intimate';
  cardMode?: 'mixed' | 'word' | 'action';
}

export interface ExpandWordBankResponse {
  ok: true;
  bank: WordBankKey;
  requestedCount: number;
  generatedCount: number;
  insertedCount: number;
  duplicateCount: number;
  preview: string[];
  stats: {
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
    entryPolicy: RoomEntryPolicy;
    hasPassword?: boolean;
    ownerUserId: string;
    ownerName: string;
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

  let data: (T & { error?: string }) | null;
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
    return requestJson('/api/auth/me');
  },
  getPwaInstallToken(): Promise<{ ok: true; token: string; expiresInMs: number }> {
    return requestJson('/api/auth/pwa-install-token');
  },
  adminLogin(username: string, password: string): Promise<LoginResponse> {
    return requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
  },
  adminLogout(): Promise<{ ok: true }> {
    return requestJson('/api/auth/logout', { method: 'POST' });
  },
  updateSelfProfile(payload: {
    displayName?: string;
    avatar?: string;
    avatarData?: string | null;
    currentPassword?: string;
    newPassword?: string;
  }): Promise<{ ok: true; user: AuthUserPublic }> {
    return requestJson('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  getUserAvatars(ids: string[]): Promise<UserAvatarsBatchResponse> {
    const cleanIds = ids
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 50);
    if (cleanIds.length === 0) {
      return Promise.resolve({ ok: true, avatars: {} });
    }
    const query = new URLSearchParams({ ids: cleanIds.join(',') }).toString();
    return requestJson(`/api/users/avatars?${query}`);
  },
  getRoomAvatars(roomId: string, ids: string[]): Promise<UserAvatarsBatchResponse> {
    const cleanIds = ids
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 50);
    if (cleanIds.length === 0) {
      return Promise.resolve({ ok: true, avatars: {} });
    }
    const query = new URLSearchParams({ ids: cleanIds.join(',') }).toString();
    return requestJson(`/api/rooms/${encodeURIComponent(roomId)}/avatars?${query}`);
  },
  getPublicShareAvatars(code: string, ids: string[]): Promise<UserAvatarsBatchResponse> {
    const cleanIds = ids
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 50);
    if (cleanIds.length === 0) {
      return Promise.resolve({ ok: true, avatars: {} });
    }
    const query = new URLSearchParams({ ids: cleanIds.join(',') }).toString();
    return requestJson(`/api/s/${encodeURIComponent(code)}/avatars?${query}`);
  },
  listAdminRooms(
    scope: 'mine' | 'all' = 'mine',
    signal?: AbortSignal
  ): Promise<{ ok: true; rooms: AdminRoomSummary[] }> {
    const query = scope === 'all' ? '?scope=all' : '';
    return requestJson(`/api/rooms${query}`, { signal });
  },
  getAdminStats(): Promise<AdminStatsResponse> {
    return requestJson('/api/admin/stats');
  },
  getAdminAiConfig(): Promise<{ ok: true; config: AiAdminConfigView }> {
    return requestJson('/api/admin/ai/config');
  },
  updateAdminAiPolicy(
    payload: Partial<AiPolicyConfig>
  ): Promise<{ ok: true; config: AiAdminConfigView }> {
    return requestJson('/api/admin/ai/policy', {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  createAdminAiChannel(payload: {
    name: string;
    baseUrl: string;
    apiKey: string;
    enabled?: boolean;
  }): Promise<{ ok: true; channelId: string; config: AiAdminConfigView }> {
    return requestJson('/api/admin/ai/channels', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  updateAdminAiChannel(
    channelId: string,
    payload: {
      name?: string;
      baseUrl?: string;
      apiKey?: string;
      enabled?: boolean;
    }
  ): Promise<{ ok: true; config: AiAdminConfigView }> {
    return requestJson(`/api/admin/ai/channels/${encodeURIComponent(channelId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  deleteAdminAiChannel(channelId: string): Promise<{ ok: true; config: AiAdminConfigView }> {
    return requestJson(`/api/admin/ai/channels/${encodeURIComponent(channelId)}`, {
      method: 'DELETE'
    });
  },
  discoverAdminAiChannelModels(channelId: string): Promise<{ ok: true; models: string[] }> {
    return requestJson(`/api/admin/ai/channels/${encodeURIComponent(channelId)}/discover-models`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  createAdminAiModel(payload: {
    channelId: string;
    model: string;
    label?: string;
    enabled?: boolean;
    timeoutMs?: number | null;
    extraParams?: string | null;
  }): Promise<{ ok: true; modelId: string; config: AiAdminConfigView }> {
    return requestJson('/api/admin/ai/models', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  updateAdminAiModel(
    modelId: string,
    payload: {
      channelId?: string;
      model?: string;
      label?: string;
      enabled?: boolean;
      priority?: number;
      timeoutMs?: number | null;
      extraParams?: string | null;
    }
  ): Promise<{ ok: true; config: AiAdminConfigView }> {
    return requestJson(`/api/admin/ai/models/${encodeURIComponent(modelId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  deleteAdminAiModel(modelId: string): Promise<{ ok: true; config: AiAdminConfigView }> {
    return requestJson(`/api/admin/ai/models/${encodeURIComponent(modelId)}`, {
      method: 'DELETE'
    });
  },
  reorderAdminAiModels(orderedIds: string[]): Promise<{ ok: true; config: AiAdminConfigView }> {
    return requestJson('/api/admin/ai/models/reorder', {
      method: 'PUT',
      body: JSON.stringify({ orderedIds })
    });
  },
  testAdminAiModel(
    modelId: string
  ): Promise<{ ok: true; result: AiEndpointTestResult; config: AiAdminConfigView }> {
    return requestJson(`/api/admin/ai/models/${encodeURIComponent(modelId)}/test`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  resetAdminAiModelHealth(modelId: string): Promise<{ ok: true; config: AiAdminConfigView }> {
    return requestJson(`/api/admin/ai/models/${encodeURIComponent(modelId)}/reset-health`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  expandWordBank(payload: ExpandWordBankPayload): Promise<ExpandWordBankResponse> {
    return requestJson('/api/admin/wordbank/expand', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  getAdminSettings(): Promise<{ ok: true; settings: SiteSettings }> {
    return requestJson('/api/admin/settings');
  },
  updateAdminSettings(
    payload: Partial<SiteSettings>
  ): Promise<{ ok: true; settings: SiteSettings }> {
    return requestJson('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  createRoom(payload: {
    title?: string;
    gameId: GameId;
    config?: Record<string, unknown>;
    entryPolicy?: RoomEntryPolicy;
    password?: string | null;
  }): Promise<CreateRoomResponse> {
    return requestJson('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  deleteRoom(roomId: string): Promise<{ ok: true }> {
    return requestJson(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'DELETE'
    });
  },
  checkInvite(code: string, signal?: AbortSignal): Promise<InviteCheckResponse> {
    return requestJson(`/api/invite/${encodeURIComponent(code)}`, { signal });
  },
  verifyInvite(
    code: string,
    payload: { name?: string; roomPassword?: string }
  ): Promise<{
    ok: true;
    roomId: string;
    matchedUser?: { displayName: string; avatar: string };
  }> {
    return requestJson(`/api/invite/${encodeURIComponent(code)}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  listUsers(): Promise<{ ok: true; users: AdminUserPublic[] }> {
    return requestJson('/api/admin/users');
  },
  createUser(payload: {
    username: string;
    password?: string;
    displayName?: string;
    avatar?: string;
    avatarData?: string | null;
  }): Promise<{ ok: true; user: AdminUserPublic }> {
    return requestJson('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  updateUser(
    userId: string,
    payload: {
      username?: string;
      displayName?: string;
      avatar?: string;
      avatarData?: string | null;
      status?: UserStatus;
      password?: string;
    }
  ): Promise<{ ok: true; user: AdminUserPublic }> {
    return requestJson(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  deleteUser(userId: string): Promise<{ ok: true }> {
    return requestJson(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE'
    });
  },
  listRecords(
    params?: {
      gameId?: GameId;
      scope?: 'mine' | 'all';
      limit?: number;
      offset?: number;
    },
    signal?: AbortSignal
  ): Promise<{
    ok: true;
    records: GameRecordSummary[];
    total: number;
    limit: number;
    offset: number;
  }> {
    const search = new URLSearchParams();
    if (params?.gameId) search.set('gameId', params.gameId);
    if (params?.scope) search.set('scope', params.scope);
    if (params?.limit !== undefined) search.set('limit', String(params.limit));
    if (params?.offset !== undefined) search.set('offset', String(params.offset));
    const qs = search.toString();
    return requestJson(`/api/records${qs ? `?${qs}` : ''}`, { signal });
  },
  getRecordDetail(recordId: string): Promise<{ ok: true; record: GameRecordDetail }> {
    return requestJson(`/api/records/${encodeURIComponent(recordId)}`);
  },
  deleteRecord(recordId: string): Promise<{ ok: true }> {
    return requestJson(`/api/records/${encodeURIComponent(recordId)}`, {
      method: 'DELETE'
    });
  },
  getRecordStats(
    params?: {
      period?: StatsPeriod;
      scope?: 'mine' | 'all';
    },
    signal?: AbortSignal
  ): Promise<RecordStatsResponse> {
    const search = new URLSearchParams();
    if (params?.period) search.set('period', params.period);
    if (params?.scope) search.set('scope', params.scope);
    const qs = search.toString();
    return requestJson(`/api/records/stats${qs ? `?${qs}` : ''}`, { signal });
  },
  listPartySessions(
    params?: { scope?: 'mine' | 'all'; limit?: number },
    signal?: AbortSignal
  ): Promise<{ ok: true; sessions: PartySessionSummaryItem[] }> {
    const search = new URLSearchParams();
    if (params?.scope) search.set('scope', params.scope);
    if (params?.limit !== undefined) search.set('limit', String(params.limit));
    const qs = search.toString();
    return requestJson(`/api/party-sessions${qs ? `?${qs}` : ''}`, { signal });
  },
  getPartySessionReport(
    sessionId: string,
    signal?: AbortSignal
  ): Promise<{ ok: true; report: PartySessionReport }> {
    return requestJson(`/api/party-sessions/${encodeURIComponent(sessionId)}`, { signal });
  },
  generatePartySessionSummary(
    sessionId: string
  ): Promise<{ ok: true; summary: PartySummaryResult }> {
    return requestJson(`/api/party-sessions/${encodeURIComponent(sessionId)}/summary`, {
      method: 'POST'
    });
  },
  listShares(): Promise<{ ok: true; shares: ShareLinkItem[] }> {
    return requestJson('/api/shares');
  },
  createShare(payload: {
    title?: string;
    period?: StatsPeriod;
    scope?: 'mine' | 'all';
    recordId?: string | null;
    partySessionId?: string | null;
    shareOptions?: PartyShareOptions | null;
    includeLeaderboard?: boolean;
    includeRecords?: boolean;
    includeAchievements?: boolean;
    expiryMode?: ShareExpiryMode;
  }): Promise<{ ok: true; share: ShareLinkItem }> {
    return requestJson('/api/shares', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  deleteShare(shareId: string): Promise<{ ok: true }> {
    return requestJson(`/api/shares/${encodeURIComponent(shareId)}`, {
      method: 'DELETE'
    });
  },
  getPublicShare(code: string): Promise<PublicSharePayload> {
    return requestJson(`/api/s/${encodeURIComponent(code)}`);
  }
};
