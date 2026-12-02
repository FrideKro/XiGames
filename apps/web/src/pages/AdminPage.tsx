import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  LogOut,
  PlusCircle,
  Shield,
  Sparkles,
  Trash2,
  Users
} from 'lucide-react';
import type { AdminRoomSummary, GameId } from '@xigames/shared';
import { api, type AdminStatsResponse, type GameCatalogItem } from '../lib/api';
import { DynamicConfigForm } from '../components/DynamicConfigForm';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

export function AdminPage() {
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [adminUser, setAdminUser] = useState<string | null>(null);

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<GameId>('undercover');
  const [roomTitle, setRoomTitle] = useState('');
  const [gameConfig, setGameConfig] = useState<Record<string, unknown>>({});
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [rooms, setRooms] = useState<AdminRoomSummary[]>([]);
  const [stats, setStats] = useState<AdminStatsResponse | null>(null);

  const loadDashboardData = useCallback(async () => {
    const [gamesRes, roomsRes, statsRes] = await Promise.all([
      api.getGames(),
      api.listAdminRooms(),
      api.getAdminStats()
    ]);
    setGames(gamesRes.games);
    setRooms(roomsRes.rooms);
    setStats(statsRes);
    const first = gamesRes.games.find((g) => g.meta.id === selectedGameId) ?? gamesRes.games[0];
    if (first) {
      setSelectedGameId(first.meta.id);
      setGameConfig((prev) => (Object.keys(prev).length > 0 ? prev : { ...first.defaultConfig }));
    }
  }, [selectedGameId]);

  useEffect(() => {
    let active = true;
    api
      .getAdminMe()
      .then(async (me) => {
        if (!active) return;
        setUsername(me.defaultUsernameHint || 'admin');
        setAuthenticated(me.authenticated);
        setAdminUser(me.username);
        if (me.authenticated) {
          await loadDashboardData();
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
  }, [loadDashboardData]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(username, password);
      setAuthenticated(true);
      setAdminUser(res.username);
      setPassword('');
      await loadDashboardData();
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
  };

  const handleSelectGame = (item: GameCatalogItem) => {
    setSelectedGameId(item.meta.id);
    setGameConfig({ ...item.defaultConfig });
  };

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const res = await api.createRoom({
        title: roomTitle.trim() || undefined,
        gameId: selectedGameId,
        config: gameConfig
      });
      navigate(`/room/${res.room.roomId}?showQr=1`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : '创建房间失败');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    await api.deleteRoom(roomId);
    setRooms((prev) => prev.filter((r) => r.roomId !== roomId));
  };

  const selectedGame = games.find((g) => g.meta.id === selectedGameId);

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
        正在校验管理员会话...
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl fold:max-w-4xl lg:max-w-6xl safe-x safe-pt safe-pb-lg">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-2">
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
                <h1 className="text-lg font-bold">管理员登录</h1>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  仅授权管理员可创建与管控聚会房间
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  管理员账号（ADMIN_USERNAME）
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  placeholder="admin"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  管理员口令（ADMIN_PASSWORD）
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  placeholder="请输入服务端配置的口令"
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
        <div className="space-y-5 lg:space-y-6">
          {stats && (
            <section className="cyber-card flex flex-col gap-2 fold:flex-row fold:items-center fold:justify-between rounded-2xl px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="h-4 w-4 shrink-0"
                  style={{ color: stats.ai.configured ? 'var(--accent-gold)' : 'var(--text-muted)' }}
                />
                <span>
                  AI 服务：
                  <strong className="ml-1 break-all">
                    {stats.ai.configured ? `已连接 (${stats.ai.model})` : '未配置 Key（自动使用内置词库）'}
                  </strong>
                </span>
              </div>
              <div style={{ color: 'var(--text-muted)' }}>
                题库沉淀：卧底 <strong style={{ color: 'var(--text-primary)' }}>{stats.wordPairs.total}</strong> · 海龟汤{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{stats.turtleSoups.total}</strong> · 瞎掰王{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{stats.bluffQuestions.total}</strong>
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)] lg:items-start lg:gap-6">
            <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-lg font-extrabold">创建聚会房间</h1>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    选好游戏与参数后生成 10 位不可枚举邀请短链和二维码
                  </p>
                </div>
                <PlusCircle className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              </div>

              <form onSubmit={handleCreateRoom} className="space-y-5">
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    1. 选择首发游戏（局内可随时无缝切换）
                  </div>
                  <div className="grid grid-cols-1 xs:grid-cols-3 gap-2.5">
                    {games.map((item) => {
                      const active = item.meta.id === selectedGameId;
                      return (
                        <button
                          key={item.meta.id}
                          type="button"
                          onClick={() => handleSelectGame(item)}
                          className="rounded-2xl border p-3.5 text-left transition"
                          style={{
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            background: active
                              ? 'color-mix(in srgb, var(--accent-primary) 11%, var(--bg-elevated))'
                              : 'var(--bg-elevated)'
                          }}
                        >
                          <div className="mb-1 flex items-center justify-between gap-1">
                            <span className="font-bold text-sm">{item.meta.name}</span>
                            {item.meta.aiPowered && (
                              <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                            )}
                          </div>
                          <div className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                            {item.meta.minPlayers}-{item.meta.maxPlayers} 人 ·{' '}
                            {item.meta.status === 'ready' ? item.meta.estimatedMinutes : '预览中'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedGame && (
                  <div>
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      2. 房间标题与参数设置
                    </div>
                    <div className="mb-3">
                      <input
                        type="text"
                        maxLength={32}
                        value={roomTitle}
                        onChange={(e) => setRoomTitle(e.target.value)}
                        placeholder={`${selectedGame.meta.name} · 聚会房`}
                        className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <DynamicConfigForm
                      fields={selectedGame.configFields}
                      value={gameConfig}
                      onChange={setGameConfig}
                      twoColumnAt="fold"
                    />
                  </div>
                )}

                {createError && (
                  <div className="text-xs" style={{ color: 'var(--accent-danger)' }}>
                    {createError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={creating}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold transition active:scale-98 disabled:opacity-60"
                  style={{
                    background: 'var(--accent-primary)',
                    color: 'var(--text-inverse)'
                  }}
                >
                  <span>{creating ? '创建中...' : '创建房间并生成二维码'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </section>

            <section className="cyber-card rounded-3xl p-4 xs:p-5 lg:sticky lg:top-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">当前活跃房间 ({rooms.length})</h2>
                <button
                  type="button"
                  onClick={() => void loadDashboardData()}
                  className="text-xs underline"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  刷新列表
                </button>
              </div>

              {rooms.length === 0 ? (
                <div className="rounded-2xl border border-dashed py-8 text-center text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  暂无活跃房间，点击上方「创建房间」即可开始聚会
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 fold:grid-cols-2 lg:grid-cols-1">
                  {rooms.map((rm) => (
                    <div
                      key={rm.roomId}
                      className="flex flex-col gap-3 xs:flex-row xs:items-center xs:justify-between rounded-2xl border p-3.5"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold">{rm.title}</span>
                          {rm.locked && <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                          <span>{rm.gameName}</span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {rm.onlineCount}/{rm.playerCount} 在线
                          </span>
                          <span className="font-mono break-all">/j/{rm.inviteCode}</span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/room/${rm.roomId}`)}
                          className="min-h-9 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                          style={{
                            background: 'var(--accent-primary)',
                            color: 'var(--text-inverse)'
                          }}
                        >
                          进入
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRoom(rm.roomId)}
                          title="解散房间"
                          aria-label={`解散房间 ${rm.title}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--accent-danger)'
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
