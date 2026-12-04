import type { AdminRoomSummary, AuthUserPublic, GameId, UserRole } from '@xigames/shared';
import {
  ArrowLeft,
  History,
  LayoutGrid,
  LogOut,
  PlusCircle,
  Settings,
  Shield,
  UserCircle,
  Users
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useNavigate, useOutletContext } from 'react-router';
import { StealthLoginView } from '../../components/StealthLoginView';
import { ThemeSwitcher } from '../../components/ThemeSwitcher';
import { type AdminStatsResponse, api, type GameCatalogItem } from '../../lib/api';
import { useSiteStore } from '../../stores/siteStore';

export interface AdminOutletContext {
  user: AuthUserPublic | null;
  role: UserRole | null;
  games: GameCatalogItem[];
  rooms: AdminRoomSummary[];
  roomScope: 'mine' | 'all';
  setRoomScope: (scope: 'mine' | 'all') => void;
  stats: AdminStatsResponse | null;
  loadingData: boolean;
  dataLoaded: boolean;
  refreshData: (overrideScope?: 'mine' | 'all') => Promise<void>;
  deleteRoom: (roomId: string) => Promise<void>;
  configDrafts: Partial<Record<GameId, Record<string, unknown>>>;
  setConfigDraft: (gameId: GameId, config: Record<string, unknown>) => void;
  titleDrafts: Partial<Record<GameId, string>>;
  setTitleDraft: (gameId: GameId, title: string) => void;
  clearDraft: (gameId: GameId) => void;
}

export function useAdminContext(): AdminOutletContext {
  return useOutletContext<AdminOutletContext>();
}

export function AdminIndexRedirect() {
  const { dataLoaded, rooms } = useAdminContext();

  if (!dataLoaded) {
    return (
      <div className="flex min-h-48 items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
        正在加载工作台数据...
      </div>
    );
  }

  return <Navigate to={rooms.length > 0 ? '/admin/rooms' : '/admin/create'} replace />;
}

export function AdminLayout() {
  const navigate = useNavigate();
  const initialized = useSiteStore((s) => s.initialized);
  const authenticated = useSiteStore((s) => s.authenticated);
  const adminUser = useSiteStore((s) => s.username);
  const role = useSiteStore((s) => s.role);
  const currentUser = useSiteStore((s) => s.user);
  const hideSite = useSiteStore((s) => s.hideSite);
  const refreshSession = useSiteStore((s) => s.refreshSession);
  const setAuthState = useSiteStore((s) => s.setAuthState);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [rooms, setRooms] = useState<AdminRoomSummary[]>([]);
  const [roomScope, setRoomScopeState] = useState<'mine' | 'all'>('mine');
  const [stats, setStats] = useState<AdminStatsResponse | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const loadedOnceRef = useRef(false);

  const [configDrafts, setConfigDrafts] = useState<Partial<Record<GameId, Record<string, unknown>>>>({});
  const [titleDrafts, setTitleDrafts] = useState<Partial<Record<GameId, string>>>({});

  const refreshData = useCallback(
    async (overrideScope?: 'mine' | 'all', overrideRole?: UserRole | null) => {
      if (!loadedOnceRef.current) {
        setLoadingData(true);
      }
      const effectiveRole = overrideRole !== undefined ? overrideRole : useSiteStore.getState().role;
      const targetScope =
        effectiveRole === 'admin' ? (overrideScope ?? roomScope) : 'mine';
      try {
        const [gamesRes, roomsRes, statsRes] = await Promise.all([
          api.getGames(),
          api.listAdminRooms(targetScope),
          effectiveRole === 'admin' ? api.getAdminStats() : Promise.resolve(null)
        ]);
        setGames(gamesRes.games);
        setRooms(roomsRes.rooms);
        setStats(statsRes);
        loadedOnceRef.current = true;
        setDataLoaded(true);
      } finally {
        setLoadingData(false);
      }
    },
    [roomScope]
  );

  const setRoomScope = useCallback(
    (nextScope: 'mine' | 'all') => {
      setRoomScopeState(nextScope);
      void refreshData(nextScope);
    },
    [refreshData]
  );

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (authenticated && !loadedOnceRef.current) {
      void refreshData();
    }
  }, [authenticated, refreshData]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(username, password);
      setAuthState(true, res.username, res.role, res.user);
      setPassword('');
      const defaultScope = 'mine';
      setRoomScopeState(defaultScope);
      await refreshData(defaultScope, res.role);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await api.adminLogout();
    setAuthState(false, null, null, null);
    setRooms([]);
    setStats(null);
    setRoomScopeState('mine');
    loadedOnceRef.current = false;
    setDataLoaded(false);
    setConfigDrafts({});
    setTitleDrafts({});
    if (hideSite) {
      navigate('/', { replace: true });
    }
  };

  const deleteRoom = useCallback(async (roomId: string) => {
    await api.deleteRoom(roomId);
    setRooms((prev) => prev.filter((r) => r.roomId !== roomId));
  }, []);

  const setConfigDraft = useCallback((gameId: GameId, config: Record<string, unknown>) => {
    setConfigDrafts((prev) => ({ ...prev, [gameId]: config }));
  }, []);

  const setTitleDraft = useCallback((gameId: GameId, title: string) => {
    setTitleDrafts((prev) => ({ ...prev, [gameId]: title }));
  }, []);

  const clearDraft = useCallback((gameId: GameId) => {
    setConfigDrafts((prev) => {
      const next = { ...prev };
      delete next[gameId];
      return next;
    });
    setTitleDrafts((prev) => {
      const next = { ...prev };
      delete next[gameId];
      return next;
    });
  }, []);

  const outletContext = useMemo<AdminOutletContext>(
    () => ({
      user: currentUser,
      role,
      games,
      rooms,
      roomScope,
      setRoomScope,
      stats,
      loadingData,
      dataLoaded,
      refreshData,
      deleteRoom,
      configDrafts,
      setConfigDraft,
      titleDrafts,
      setTitleDraft,
      clearDraft
    }),
    [
      clearDraft,
      configDrafts,
      currentUser,
      dataLoaded,
      deleteRoom,
      games,
      loadingData,
      refreshData,
      role,
      roomScope,
      rooms,
      setConfigDraft,
      setRoomScope,
      setTitleDraft,
      stats,
      titleDrafts
    ]
  );

  const navItems = useMemo(() => {
    const items: Array<{
      to: string;
      label: string;
      icon: typeof LayoutGrid;
      badge?: number;
    }> = [
      { to: '/admin/rooms', label: '活跃房间', icon: LayoutGrid, badge: rooms.length },
      { to: '/admin/create', label: '创建房间', icon: PlusCircle },
      { to: '/admin/records', label: '游戏记录', icon: History },
      { to: '/admin/profile', label: '个人资料', icon: UserCircle }
    ];
    if (role === 'admin') {
      items.push({ to: '/admin/users', label: '用户管理', icon: Users });
      items.push({ to: '/admin/settings', label: '站点设置', icon: Settings });
    }
    return items;
  }, [role, rooms.length]);

  if (!initialized) {
    if (hideSite) {
      return <div className="min-h-dvh" />;
    }
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
        正在校验登录状态...
      </div>
    );
  }

  if (!authenticated && hideSite) {
    return <StealthLoginView onSuccess={() => void refreshData()} />;
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl fold:max-w-4xl lg:max-w-6xl safe-x safe-pt safe-pb-lg">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        {hideSite ? (
          <div />
        ) : (
          <Link
            to="/"
            className="inline-flex min-h-9 items-center gap-1.5 text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>返回首页</span>
          </Link>
        )}
        <div className="flex items-center gap-2">
          <ThemeSwitcher compactOnNarrow />
          {authenticated && (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-9 max-w-44 xs:max-w-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              {currentUser?.avatar && <span>{currentUser.avatar}</span>}
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">退出 ({currentUser?.displayName || adminUser})</span>
            </button>
          )}
        </div>
      </header>

      {!authenticated ? (
        <div className="mx-auto mt-6 fold:mt-12 w-full max-w-md">
          <form onSubmit={handleLogin} className="cyber-card-glow rounded-3xl p-5 xs:p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl border"
                style={{
                  borderColor: 'var(--border-glow)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--accent-primary)'
                }}
              >
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg">账号登录</h1>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  登录后可自行开房并查看游戏记录
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-sm" style={{ color: 'var(--text-muted)' }}>
                  账号
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm" style={{ color: 'var(--text-muted)' }}>
                  密码
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              {authError && (
                <div
                  className="rounded-xl border px-3 py-2 text-sm"
                  style={{
                    borderColor: 'var(--accent-danger)',
                    color: 'var(--accent-danger)',
                    background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
                  }}
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={loggingIn}
                className="mt-2 w-full rounded-xl py-2.5 text-base transition active:scale-98 disabled:opacity-60"
                style={{
                  background: 'var(--accent-primary)',
                  color: 'var(--text-inverse)'
                }}
              >
                {loggingIn ? '验证中...' : '登录工作台'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-5">
          <nav
            aria-label="工作台导航"
            className="cyber-card flex flex-nowrap items-center gap-1.5 overflow-x-auto thin-scrollbar rounded-2xl p-1.5"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm sm:text-base transition"
                  style={({ isActive }) => ({
                    background: isActive
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                      : 'transparent',
                    color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)'
                  })}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className="rounded-full px-2 py-0.5 font-mono text-xs"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <Outlet context={outletContext} />
        </div>
      )}
    </div>
  );
}
