import type { AdminRoomSummary, GameId } from '@xigames/shared';
import { ArrowLeft, LayoutGrid, LogOut, PlusCircle, Shield } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useOutletContext } from 'react-router';
import { ThemeSwitcher } from '../../components/ThemeSwitcher';
import { type AdminStatsResponse, api, type GameCatalogItem } from '../../lib/api';

export interface AdminOutletContext {
  games: GameCatalogItem[];
  rooms: AdminRoomSummary[];
  stats: AdminStatsResponse | null;
  loadingData: boolean;
  dataLoaded: boolean;
  refreshData: () => Promise<void>;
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
        正在加载控制台数据...
      </div>
    );
  }

  return <Navigate to={rooms.length > 0 ? '/admin/rooms' : '/admin/create'} replace />;
}

export function AdminLayout() {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [adminUser, setAdminUser] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [rooms, setRooms] = useState<AdminRoomSummary[]>([]);
  const [stats, setStats] = useState<AdminStatsResponse | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const loadedOnceRef = useRef(false);

  const [configDrafts, setConfigDrafts] = useState<Partial<Record<GameId, Record<string, unknown>>>>({});
  const [titleDrafts, setTitleDrafts] = useState<Partial<Record<GameId, string>>>({});

  const refreshData = useCallback(async () => {
    if (!loadedOnceRef.current) {
      setLoadingData(true);
    }
    try {
      const [gamesRes, roomsRes, statsRes] = await Promise.all([
        api.getGames(),
        api.listAdminRooms(),
        api.getAdminStats()
      ]);
      setGames(gamesRes.games);
      setRooms(roomsRes.rooms);
      setStats(statsRes);
      loadedOnceRef.current = true;
      setDataLoaded(true);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getAdminMe()
      .then(async (me) => {
        if (!active) return;
        setAuthenticated(me.authenticated);
        setAdminUser(me.username);
        if (me.authenticated) {
          await refreshData();
        }
      })
      .catch(() => {
        if (active) setAuthenticated(false);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [refreshData]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(username, password);
      setAuthenticated(true);
      setAdminUser(res.username);
      setPassword('');
      await refreshData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await api.adminLogout();
    setAuthenticated(false);
    setAdminUser(null);
    setRooms([]);
    setStats(null);
    loadedOnceRef.current = false;
    setDataLoaded(false);
    setConfigDrafts({});
    setTitleDrafts({});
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
      games,
      rooms,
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
      dataLoaded,
      deleteRoom,
      games,
      loadingData,
      refreshData,
      rooms,
      setConfigDraft,
      setTitleDraft,
      stats,
      titleDrafts
    ]
  );

  const navItems = useMemo(
    () => [
      { to: '/admin/rooms', label: '活跃房间', icon: LayoutGrid, badge: rooms.length },
      { to: '/admin/create', label: '创建房间', icon: PlusCircle }
    ],
    [rooms.length]
  );

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
        正在校验登录状态...
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl fold:max-w-4xl lg:max-w-6xl safe-x safe-pt safe-pb-lg">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/"
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium"
          style={{ color: 'var(--text-muted)' }}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>返回首页</span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeSwitcher compactOnNarrow />
          {authenticated && (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-9 max-w-36 xs:max-w-none items-center gap-1 rounded-full border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">退出 ({adminUser})</span>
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
                <h1 className="text-lg font-bold">用户登录</h1>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  登录后可创建并管理聚会房间
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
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
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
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
                  className="rounded-xl border px-3 py-2 text-xs"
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
                className="mt-2 w-full rounded-xl py-2.5 text-sm font-bold transition active:scale-98 disabled:opacity-60"
                style={{
                  background: 'var(--accent-primary)',
                  color: 'var(--text-inverse)'
                }}
              >
                {loggingIn ? '验证中...' : '登录控制台'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-5">
          <nav
            aria-label="控制台导航"
            className="cyber-card flex flex-nowrap items-center gap-1.5 overflow-x-auto thin-scrollbar rounded-2xl p-1.5"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-[13px] font-semibold transition"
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
                      className="rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold"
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
