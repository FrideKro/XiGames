import type { AdminRoomSummary, AuthUserPublic, GameId, UserRole } from '@xigames/shared';
import {
  ArrowLeft,
  History,
  LayoutGrid,
  LogOut,
  MoreHorizontal,
  PlusCircle,
  Settings,
  Shield,
  UserCircle,
  Users
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext
} from 'react-router';
import { BrandLogo } from '../../components/BrandLogo';
import { StealthLoginView } from '../../components/StealthLoginView';
import { UserAvatar } from '../../components/UserAvatar';
import { api, type GameCatalogItem } from '../../lib/api';
import { useSyncAvatars } from '../../stores/avatarStore';
import { useSiteStore } from '../../stores/siteStore';

export interface AdminOutletContext {
  user: AuthUserPublic | null;
  role: UserRole | null;
  games: GameCatalogItem[];
  rooms: AdminRoomSummary[];
  roomScope: 'mine' | 'all';
  setRoomScope: (scope: 'mine' | 'all') => void;
  loadingData: boolean;
  dataLoaded: boolean;
  dataError: string;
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
      <div
        className="flex min-h-48 items-center justify-center text-sm"
        style={{ color: 'var(--text-muted)' }}
      >
        正在加载工作台数据...
      </div>
    );
  }

  return <Navigate to={rooms.length > 0 ? '/admin/rooms' : '/admin/create'} replace />;
}

export function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const initialized = useSiteStore((s) => s.initialized);
  const authenticated = useSiteStore((s) => s.authenticated);
  const adminUser = useSiteStore((s) => s.username);
  const role = useSiteStore((s) => s.role);
  const currentUser = useSiteStore((s) => s.user);
  useSyncAvatars(
    currentUser ? [{ id: currentUser.id, avatarVersion: currentUser.avatarVersion }] : []
  );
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
  const [loadingData, setLoadingData] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [dataError, setDataError] = useState('');
  const loadedOnceRef = useRef(false);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const refreshSeqRef = useRef(0);

  const [configDrafts, setConfigDrafts] = useState<
    Partial<Record<GameId, Record<string, unknown>>>
  >({});
  const [titleDrafts, setTitleDrafts] = useState<Partial<Record<GameId, string>>>({});

  const refreshData = useCallback(
    async (overrideScope?: 'mine' | 'all', overrideRole?: UserRole | null) => {
      refreshAbortRef.current?.abort();
      const controller = new AbortController();
      refreshAbortRef.current = controller;
      const seq = ++refreshSeqRef.current;

      if (!loadedOnceRef.current) {
        setLoadingData(true);
      }
      setDataError('');
      const effectiveRole =
        overrideRole !== undefined ? overrideRole : useSiteStore.getState().role;
      const targetScope = effectiveRole === 'admin' ? (overrideScope ?? roomScope) : 'mine';
      try {
        const [gamesRes, roomsRes] = await Promise.all([
          api.getGames(),
          api.listAdminRooms(targetScope, controller.signal)
        ]);
        if (controller.signal.aborted || seq !== refreshSeqRef.current) return;
        setGames(gamesRes.games);
        setRooms(roomsRes.rooms);
        loadedOnceRef.current = true;
        setDataLoaded(true);
      } catch (err) {
        if (controller.signal.aborted || seq !== refreshSeqRef.current) return;
        setDataError(err instanceof Error ? err.message : '加载工作台数据失败');
      } finally {
        if (!controller.signal.aborted && seq === refreshSeqRef.current) {
          setLoadingData(false);
        }
      }
    },
    [roomScope]
  );

  useEffect(() => {
    return () => {
      refreshAbortRef.current?.abort();
    };
  }, []);

  const setRoomScope = useCallback((nextScope: 'mine' | 'all') => {
    setRoomScopeState(nextScope);
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (authenticated && !loadedOnceRef.current) {
      void refreshData();
    }
  }, [authenticated, refreshData]);

  // 路由切换时自动收起「更多」菜单
  useEffect(() => {
    setMoreMenuOpen(false);
  }, [location.pathname]);

  // 按 Escape 收起「更多」菜单
  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [moreMenuOpen]);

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
    setMoreMenuOpen(false);
    try {
      await api.adminLogout();
    } catch {
      // ignore logout error and clear local session anyway
    } finally {
      setAuthState(false, null, null, null);
      setRooms([]);
      setRoomScopeState('mine');
      loadedOnceRef.current = false;
      setDataLoaded(false);
      setDataError('');
      setConfigDrafts({});
      setTitleDrafts({});
      if (hideSite) {
        navigate('/', { replace: true });
      }
    }
  };

  const deleteRoom = useCallback(async (roomId: string) => {
    try {
      await api.deleteRoom(roomId);
      setRooms((prev) => prev.filter((r) => r.roomId !== roomId));
      setDataError('');
    } catch (err) {
      setDataError(err instanceof Error ? err.message : '解散房间失败');
    }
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
      loadingData,
      dataLoaded,
      dataError,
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
      dataError,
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
      items.push({ to: '/admin/settings', label: '系统设置', icon: Settings });
    }
    return items;
  }, [role, rooms.length]);

  const mobileTabItems = useMemo(() => {
    const base = [
      { to: '/admin/rooms', label: '房间', icon: LayoutGrid, badge: rooms.length },
      { to: '/admin/create', label: '开房', icon: PlusCircle },
      { to: '/admin/records', label: '记录', icon: History }
    ];
    if (role === 'admin') {
      base.push({ to: '/admin/users', label: '用户', icon: Users });
    } else {
      base.push({ to: '/admin/profile', label: '我的', icon: UserCircle });
    }
    return base;
  }, [role, rooms.length]);

  const isMoreActive =
    moreMenuOpen ||
    location.pathname.startsWith('/admin/profile') ||
    location.pathname.startsWith('/admin/settings');

  if (!initialized) {
    if (hideSite) {
      return <div className="min-h-dvh" />;
    }
    return (
      <div
        className="flex min-h-dvh items-center justify-center text-sm"
        style={{ color: 'var(--text-muted)' }}
      >
        正在校验登录状态...
      </div>
    );
  }

  if (!authenticated && hideSite) {
    return <StealthLoginView onSuccess={() => void refreshData()} />;
  }

  return (
    <div className="min-h-dvh">
      <header
        className="sticky top-0 z-30 cyber-bar-glass border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="mx-auto flex w-full max-w-2xl fold:max-w-4xl short-landscape:max-w-4xl lg:max-w-6xl items-center justify-between gap-2 safe-x pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 short-landscape:py-2">
          <Link
            to="/"
            className="inline-flex min-h-11 short-landscape:min-h-9 items-center gap-2 text-sm transition hover:opacity-85"
            style={{ color: 'var(--text-secondary)' }}
          >
            <BrandLogo className="h-7 w-7 shrink-0 rounded-lg shadow-xs" />
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>返回首页</span>
          </Link>
          <div className="flex items-center gap-2">
            {authenticated && (
              <button
                type="button"
                onClick={handleLogout}
                className="btn-tavern btn-tavern-secondary min-h-11 short-landscape:min-h-9 max-w-44 xs:max-w-none rounded-full px-3.5 py-1.5 text-xs"
              >
                {currentUser && (
                  <UserAvatar
                    avatar={currentUser.avatar}
                    userId={currentUser.id}
                    alt={currentUser.displayName || adminUser || '当前用户'}
                    inline
                    className="h-5 w-5 rounded-full text-xs"
                  />
                )}
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">退出 ({currentUser?.displayName || adminUser})</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div
        className={`mx-auto w-full max-w-2xl fold:max-w-4xl short-landscape:max-w-4xl lg:max-w-6xl safe-x pt-4 short-landscape:pt-3 ${
          authenticated
            ? 'safe-pb-nav fold:pb-12 short-landscape:pb-6'
            : 'safe-pb short-landscape:pb-4'
        }`}
      >
        {!authenticated ? (
          <div className="mx-auto mt-4 fold:mt-10 short-landscape:mt-2 w-full max-w-md short-landscape:max-w-xl">
            <form
              onSubmit={handleLogin}
              className="cyber-card-glow gilded-corner-frame rounded-3xl p-5 xs:p-6 short-landscape:rounded-2xl short-landscape:p-4"
            >
              <div className="mb-4 short-landscape:mb-3 flex items-center gap-2.5">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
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
                  <p
                    className="text-sm short-landscape:text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    登录后可自行开房并查看游戏记录
                  </p>
                </div>
              </div>

              <div className="space-y-3 short-landscape:space-y-2.5">
                <div className="grid grid-cols-1 gap-3 short-landscape:grid-cols-2 short-landscape:gap-3">
                  <div>
                    <label
                      htmlFor="admin-login-username"
                      className="mb-1 block text-sm"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      玩家昵称
                    </label>
                    <input
                      id="admin-login-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3.5 py-2.5 short-landscape:py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-login-password"
                      className="mb-1 block text-sm"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      密码
                    </label>
                    <input
                      id="admin-login-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3.5 py-2.5 short-landscape:py-2 text-sm"
                    />
                  </div>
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
                  className="btn-tavern btn-tavern-primary shimmer-surface mt-1 min-h-12 short-landscape:min-h-10 w-full rounded-2xl py-2.5 text-base"
                >
                  {loggingIn ? '验证中...' : '登录工作台'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-5 short-landscape:space-y-3">
            {/* 横屏与大屏顶部横向导航条 */}
            <nav
              aria-label="工作台导航"
              className="hidden fold:flex short-landscape:flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border p-1.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sunken)' }}
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className="inline-flex min-h-10 short-landscape:min-h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 sm:px-3 lg:px-3.5 py-2 short-landscape:py-1.5 text-sm lg:text-base transition"
                    style={({ isActive }) => ({
                      background: isActive ? 'var(--bg-elevated)' : 'transparent',
                      color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)',
                      boxShadow: isActive
                        ? 'inset 0 1px 0 var(--surface-highlight), 0 1px 3px rgba(36, 23, 16, 0.14)'
                        : undefined
                    })}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className="rounded-full px-2 py-0.5 font-mono text-xs"
                        style={{
                          background: 'var(--bg-soft)',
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

      {/* 竖屏底部单手导航栏 */}
      {authenticated && (
        <>
          {role === 'admin' && moreMenuOpen && (
            <div
              aria-hidden="true"
              onClick={() => setMoreMenuOpen(false)}
              className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] fold:hidden short-landscape:hidden"
            />
          )}

          <nav
            aria-label="底部主导航"
            className="fixed inset-x-0 bottom-0 z-40 cyber-tabbar border-t fold:hidden short-landscape:hidden"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div
              className={`relative mx-auto grid max-w-md px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] ${
                role === 'admin' ? 'grid-cols-5' : 'grid-cols-4'
              }`}
            >
              {role === 'admin' && moreMenuOpen && (
                <div
                  role="menu"
                  aria-label="更多功能菜单"
                  className="cyber-card-glow absolute right-2 bottom-[calc(100%+0.5rem)] z-10 w-44 rounded-2xl p-1.5"
                >
                  <NavLink
                    role="menuitem"
                    to="/admin/profile"
                    onClick={() => setMoreMenuOpen(false)}
                    className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition"
                    style={({ isActive }) => ({
                      background: isActive
                        ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                        : 'transparent',
                      color: isActive ? 'var(--accent-primary)' : 'var(--text-primary)'
                    })}
                  >
                    <UserCircle className="h-4 w-4 shrink-0" />
                    <span>个人资料</span>
                  </NavLink>
                  <NavLink
                    role="menuitem"
                    to="/admin/settings"
                    onClick={() => setMoreMenuOpen(false)}
                    className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition"
                    style={({ isActive }) => ({
                      background: isActive
                        ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                        : 'transparent',
                      color: isActive ? 'var(--accent-primary)' : 'var(--text-primary)'
                    })}
                  >
                    <Settings className="h-4 w-4 shrink-0" />
                    <span>系统设置</span>
                  </NavLink>
                </div>
              )}
              {mobileTabItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className="relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs transition active:scale-95"
                    style={({ isActive }) => ({
                      background: isActive
                        ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                        : 'transparent',
                      color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)'
                    })}
                  >
                    <div className="relative">
                      <Icon className="h-5 w-5 shrink-0" />
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className="absolute -top-1.5 -right-3 flex min-w-4.5 items-center justify-center rounded-full px-1 font-mono text-xs leading-tight"
                          style={{
                            background: 'var(--accent-primary)',
                            color: 'var(--text-inverse)'
                          }}
                        >
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </div>
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}

              {role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((prev) => !prev)}
                  aria-expanded={moreMenuOpen}
                  aria-haspopup="menu"
                  className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs transition active:scale-95"
                  style={{
                    background: isMoreActive
                      ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                      : 'transparent',
                    color: isMoreActive ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                >
                  <MoreHorizontal className="h-5 w-5 shrink-0" />
                  <span>更多</span>
                </button>
              )}
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
