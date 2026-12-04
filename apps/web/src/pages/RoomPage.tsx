import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Lock,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  UserX,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { motion } from 'motion/react';
import type { GameId, JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type {
  BluffClientState,
  NumberBombClientState,
  PartyToolboxClientState,
  TruthOrDareClientState,
  TurtleSoupClientState,
  UndercoverClientState
} from '@xigames/games';
import { api, type GameCatalogItem } from '../lib/api';
import { createRoomSocket, emitAck, type TypedSocket } from '../lib/socket';
import {
  clearRoomToken,
  getRoomToken,
  getSavedProfile,
  saveRoomToken
} from '../lib/storage';
import { DynamicConfigForm } from '../components/DynamicConfigForm';
import { GamePicker } from '../components/GamePicker';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { useSiteStore } from '../stores/siteStore';
import type { ActiveStreamState, StreamListener } from '../games/TurtleSoupView';

const QrInviteModal = lazy(() =>
  import('../components/QrInviteModal').then((m) => ({ default: m.QrInviteModal }))
);
const BluffView = lazy(() =>
  import('../games/BluffView').then((m) => ({ default: m.BluffView }))
);
const NumberBombView = lazy(() =>
  import('../games/NumberBombView').then((m) => ({ default: m.NumberBombView }))
);
const PartyToolboxView = lazy(() =>
  import('../games/PartyToolboxView').then((m) => ({ default: m.PartyToolboxView }))
);
const TruthOrDareView = lazy(() =>
  import('../games/TruthOrDareView').then((m) => ({ default: m.TruthOrDareView }))
);
const TurtleSoupView = lazy(() =>
  import('../games/TurtleSoupView').then((m) => ({ default: m.TurtleSoupView }))
);
const UndercoverView = lazy(() =>
  import('../games/UndercoverView').then((m) => ({ default: m.UndercoverView }))
);

export function RoomPage() {
  const { roomId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const siteInitialized = useSiteStore((s) => s.initialized);
  const hideSite = useSiteStore((s) => s.hideSite);
  const authenticated = useSiteStore((s) => s.authenticated);
  const stealthActive = !siteInitialized || (hideSite && !authenticated);

  const initialInviteRef = useRef(searchParams.get('invite') || undefined);
  const initialShowQrRef = useRef(searchParams.get('showQr') === '1');
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;

  const socketRef = useRef<TypedSocket | null>(null);
  const streamListenersRef = useRef(new Set<StreamListener>());
  const latestStreamRef = useRef<ActiveStreamState | null>(null);

  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<RoomPublicSnapshot | null>(null);
  const [joinError, setJoinError] = useState('');
  const [closedMessage, setClosedMessage] = useState('');
  const [toast, setToast] = useState<{ level: string; message: string } | null>(null);

  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [qrOpen, setQrOpen] = useState(initialShowQrRef.current);
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [mobileRosterOpen, setMobileRosterOpen] = useState(false);

  const subscribeStream = useCallback((listener: StreamListener) => {
    streamListenersRef.current.add(listener);
    listener(latestStreamRef.current);
    return () => {
      streamListenersRef.current.delete(listener);
    };
  }, []);

  const showToast = useCallback((level: string, message: string) => {
    setToast({ level, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  }, []);

  const isSelfAdmin = snapshot?.isSelfAdmin ?? false;
  useEffect(() => {
    if (!isSelfAdmin || games.length > 0) return;
    api
      .getGames()
      .then((res) => setGames(res.games))
      .catch(() => {
        // ignore
      });
  }, [games.length, isSelfAdmin]);

  useEffect(() => {
    if (!roomId) return;
    const socket = createRoomSocket();
    socketRef.current = socket;

    const performJoin = async () => {
      const savedToken = getRoomToken(roomId) ?? undefined;
      const profile = getSavedProfile();
      const inviteCode = initialInviteRef.current;
      const hadShowQr = initialShowQrRef.current;
      try {
        const res = await emitAck<JoinRoomSuccess>((ack) =>
          socket.emit(
            'room:join',
            {
              roomId,
              inviteCode,
              reconnectToken: savedToken,
              name: profile?.name,
              avatar: profile?.avatar
            },
            ack
          )
        );
        saveRoomToken(roomId, res.reconnectToken);
        setSnapshot(res.snapshot);
        setJoinError('');

        // 清理 URL 上的一次性参数，避免刷新时误触发或重建 Socket 连接
        if (inviteCode || hadShowQr) {
          initialInviteRef.current = undefined;
          initialShowQrRef.current = false;
          setSearchParamsRef.current({}, { replace: true });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '加入房间失败';
        setJoinError(msg);
      }
    };

    const notifyStreamListeners = (next: ActiveStreamState | null) => {
      latestStreamRef.current = next;
      for (const listener of streamListenersRef.current) {
        listener(next);
      }
    };

    socket.on('connect', () => {
      setConnected(true);
      void performJoin();
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:snapshot', (next) => {
      setSnapshot(next);
    });

    socket.on('game:stream', (payload) => {
      if (payload.status === 'done') {
        notifyStreamListeners(null);
      } else {
        notifyStreamListeners({
          streamId: payload.streamId,
          label: payload.label,
          text: payload.text,
          status: payload.status
        });
      }
    });

    socket.on('room:toast', (msg) => {
      showToast(msg.level, msg.message);
    });

    socket.on('room:kicked', ({ reason }) => {
      clearRoomToken(roomId);
      setClosedMessage(reason);
    });

    socket.on('room:closed', ({ reason }) => {
      clearRoomToken(roomId);
      setClosedMessage(reason);
    });

    socket.connect();

    const handleWakeReconnect = () => {
      if (document.visibilityState === 'visible' && !socket.connected) {
        socket.connect();
      }
    };
    const handleOnline = () => {
      if (!socket.connected) {
        socket.connect();
      }
    };

    document.addEventListener('visibilitychange', handleWakeReconnect);
    window.addEventListener('online', handleOnline);

    return () => {
      document.removeEventListener('visibilitychange', handleWakeReconnect);
      window.removeEventListener('online', handleOnline);
      notifyStreamListeners(null);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomId, showToast]);

  const currentGameCatalog = useMemo(
    () => games.find((g) => g.meta.id === snapshot?.gameId),
    [games, snapshot?.gameId]
  );

  const selfPlayer = useMemo(
    () => snapshot?.players.find((p) => p.id === snapshot.selfPlayerId) ?? null,
    [snapshot]
  );

  const runSocketCommand = async <T = void>(
    fn: (s: TypedSocket, ack: (res: { ok: true; data: T } | { ok: false; error: string }) => void) => void
  ): Promise<boolean> => {
    const s = socketRef.current;
    if (!s) return false;
    try {
      await emitAck<T>((ack) => fn(s, ack));
      return true;
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '操作失败');
      return false;
    }
  };

  if (closedMessage) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center safe-x safe-pt safe-pb text-center">
        <div className="cyber-card w-full rounded-3xl p-6">
          <h1 className="mb-2 text-lg">连接已结束</h1>
          <p className="mb-5 text-sm" style={{ color: 'var(--text-muted)' }}>
            {closedMessage}
          </p>
          {!stealthActive && (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-xl px-5 py-2.5 text-sm"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              返回首页
            </button>
          )}
        </div>
      </div>
    );
  }

  if (joinError) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center safe-x safe-pt safe-pb text-center">
        <div className="cyber-card w-full rounded-3xl p-6">
          <h1 className="mb-2 text-lg">无法进入房间</h1>
          <p className="mb-5 text-sm" style={{ color: 'var(--accent-danger)' }}>
            {joinError}
          </p>
          {!stealthActive && (
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/"
                className="rounded-xl border px-4 py-2 text-sm"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                返回首页
              </Link>
              <Link
                to="/admin"
                className="rounded-xl px-4 py-2 text-sm"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                前往控制台
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex min-h-dvh items-center justify-center safe-x text-sm" style={{ color: 'var(--text-muted)' }}>
        正在建立加密房间连接...
      </div>
    );
  }

  const isAdmin = snapshot.isSelfAdmin;
  const gameMeta = currentGameCatalog?.meta;
  const isPlaying = snapshot.phase !== 'lobby';
  const showFullGridOnMobile = !isPlaying || mobileRosterOpen;

  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl fold:max-w-5xl xl:max-w-7xl safe-x safe-pt safe-pb-lg">
      {/* 顶部栏 */}
      <header className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to={isAdmin ? '/admin' : '/'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-base">{snapshot.title}</h1>
              {snapshot.locked && <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />}
              {snapshot.entryPolicy === 'registered' && (
                <span
                  className="hidden xs:inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs shrink-0"
                  style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                >
                  <ShieldCheck className="h-3 w-3" />
                  仅注册玩家
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <span className="inline-flex items-center gap-1">
                {connected ? (
                  <Wifi className="h-3.5 w-3.5" style={{ color: 'var(--accent-success)' }} />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" style={{ color: 'var(--accent-danger)' }} />
                )}
                {connected ? '实时在线' : '重连中...'}
              </span>
              <span>· {gameMeta?.name ?? snapshot.gameId}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeSwitcher compactOnNarrow />
          {isAdmin && snapshot.inviteCode && (
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>拉人</span>
            </button>
          )}
        </div>
      </header>

      {/* Toast 提示 */}
      {toast && (
        <div
          className="mb-3 rounded-xl border px-3.5 py-2 text-sm"
          style={{
            borderColor:
              toast.level === 'error'
                ? 'var(--accent-danger)'
                : toast.level === 'warn'
                  ? 'var(--accent-gold)'
                  : 'var(--border-glow)',
            background: 'var(--bg-elevated)'
          }}
        >
          {toast.message}
        </div>
      )}

      {/* 响应式桌游主工作区：fold+ 双栏侧边栏，竖屏手机单栏 */}
      <div className="grid grid-cols-1 gap-4 fold:grid-cols-[232px_minmax(0,1fr)] md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[292px_minmax(0,1fr)] xl:grid-cols-[316px_minmax(0,1fr)] fold:items-start fold:gap-5 lg:gap-6">
        {/* 玩家席位区 */}
        <aside className="cyber-card rounded-3xl p-3.5 xs:p-4 fold:sticky fold:top-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              在场玩家 ({snapshot.players.length}/{gameMeta?.maxPlayers ?? 12})
            </span>

            <div className="flex items-center gap-2">
              {snapshot.phase === 'lobby' && selfPlayer && !isAdmin && (
                <button
                  type="button"
                  onClick={() =>
                    void runSocketCommand((s, ack) =>
                      s.emit('room:toggle-ready', { ready: !selfPlayer.ready }, ack)
                    )
                  }
                  className="inline-flex min-h-8 items-center gap-1 rounded-full px-3 py-1 text-xs transition"
                  style={{
                    background: selfPlayer.ready ? 'var(--accent-success)' : 'var(--bg-elevated)',
                    color: selfPlayer.ready ? 'var(--text-inverse)' : 'var(--text-primary)',
                    border: selfPlayer.ready ? 'none' : '1px solid var(--border-subtle)'
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{selfPlayer.ready ? '已准备' : '点击准备'}</span>
                </button>
              )}

              {isPlaying && (
                <button
                  type="button"
                  onClick={() => setMobileRosterOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs fold:hidden"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <span>{mobileRosterOpen ? '收起' : '展开'}</span>
                  {mobileRosterOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
          </div>

          {isPlaying && !mobileRosterOpen && (
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 thin-scrollbar fold:hidden">
              {snapshot.players.map((p) => {
                const isMe = p.id === snapshot.selfPlayerId;
                return (
                  <div
                    key={p.id}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
                    style={{
                      borderColor: isMe ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background: 'var(--bg-elevated)',
                      opacity: p.online ? 1 : 0.55
                    }}
                  >
                    <span>{p.avatar}</span>
                    <span className="max-w-20 truncate">
                      {p.name}
                      {isMe ? '(我)' : ''}
                    </span>
                    {p.isAdmin && <Crown className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-gold)' }} />}
                  </div>
                );
              })}
            </div>
          )}

          <div
            className={`${showFullGridOnMobile ? 'grid' : 'hidden fold:grid'} grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 fold:grid-cols-2 gap-2 xs:gap-2.5`}
          >
            {snapshot.players.map((p) => {
              const isMe = p.id === snapshot.selfPlayerId;
              return (
                <motion.div
                  layout
                  key={p.id}
                  className="relative rounded-2xl border p-2.5 text-center"
                  style={{
                    borderColor: isMe ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    opacity: p.online ? 1 : 0.55
                  }}
                >
                  {p.isAdmin && (
                    <Crown
                      className="absolute left-2 top-2 h-3.5 w-3.5"
                      style={{ color: 'var(--accent-gold)' }}
                    />
                  )}
                  {isAdmin && !p.isAdmin && (
                    <button
                      type="button"
                      title="踢出房间"
                      onClick={() =>
                        void runSocketCommand((s, ack) =>
                          s.emit('room:kick', { targetPlayerId: p.id }, ack)
                        )
                      }
                      className="absolute right-1.5 top-1.5 rounded-md p-1 opacity-70 hover:opacity-100"
                      style={{ color: 'var(--accent-danger)' }}
                    >
                      <UserX className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <div className="mt-1 text-2xl">{p.avatar}</div>
                  <div className="mt-1 truncate text-sm">
                    {p.name}
                    {isMe ? ' (我)' : ''}
                  </div>
                  <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {!p.online
                      ? '离线等待重连'
                      : snapshot.phase === 'lobby'
                        ? p.isAdmin
                          ? '房主'
                          : p.ready
                            ? '已准备'
                            : p.isGuest
                              ? '游客 · 未准备'
                              : '未准备'
                        : p.isGuest
                          ? '对局中 · 游客'
                          : '对局中'}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {isAdmin && isPlaying && (
            <div className="mt-4 hidden fold:grid grid-cols-1 gap-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => void runSocketCommand((s, ack) => s.emit('room:return-lobby', ack))}
                className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>返回房间大厅</span>
              </button>
              <button
                type="button"
                onClick={() => setSwitchModalOpen(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>换一款游戏</span>
              </button>
            </div>
          )}
        </aside>

        {/* 游戏主视图：大厅模式 vs 对局模式 */}
        <div className="min-w-0 space-y-4">
          {snapshot.phase === 'lobby' ? (
            <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="text-lg">《{gameMeta?.name ?? snapshot.gameId}》</span>
                    {gameMeta?.aiPowered && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs"
                        style={{
                          background: 'color-mix(in srgb, var(--accent-gold) 18%, transparent)',
                          color: 'var(--accent-gold)'
                        }}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        AI 赋能
                      </span>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {gameMeta?.description}
                  </p>
                </div>
              </div>

              {isAdmin && currentGameCatalog && (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSwitchModalOpen(true)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-2 text-sm"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                      <span>切换游戏（不散房）</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfigOpen((v) => !v)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-2 text-sm"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      <Settings2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                      <span>{configOpen ? '收起参数设置' : '调整本局参数'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runSocketCommand((s, ack) =>
                          s.emit(
                            'room:update-entry-policy',
                            {
                              entryPolicy:
                                snapshot.entryPolicy === 'registered' ? 'guest' : 'registered'
                            },
                            ack
                          )
                        )
                      }
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-2 text-sm"
                      style={{
                        borderColor:
                          snapshot.entryPolicy === 'registered'
                            ? 'var(--accent-gold)'
                            : 'var(--border-subtle)',
                        background: 'var(--bg-elevated)',
                        color:
                          snapshot.entryPolicy === 'registered'
                            ? 'var(--accent-gold)'
                            : 'var(--text-primary)'
                      }}
                    >
                      {snapshot.entryPolicy === 'registered' ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <Users className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                      )}
                      <span>
                        门槛：{snapshot.entryPolicy === 'registered' ? '仅注册玩家' : '允许游客'}
                      </span>
                    </button>
                  </div>

                  {configOpen && (
                    <div className="rounded-2xl border p-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
                      <DynamicConfigForm
                        fields={currentGameCatalog.configFields}
                        value={snapshot.gameConfig}
                        twoColumnAt="lg"
                        onChange={(nextCfg) =>
                          void runSocketCommand((s, ack) =>
                            s.emit('room:update-config', { config: nextCfg }, ack)
                          )
                        }
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void runSocketCommand((s, ack) => s.emit('room:start', ack))}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-base transition active:scale-98"
                    style={{
                      background: 'var(--accent-primary)',
                      color: 'var(--text-inverse)'
                    }}
                  >
                    <Play className="h-4 w-4" />
                    <span>开始游戏（需至少 {gameMeta?.minPlayers ?? 3} 人）</span>
                  </button>
                </div>
              )}

              {!isAdmin && (
                <div
                  className="mt-4 rounded-2xl border border-dashed p-4 text-center text-sm"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  等待房主确认参数并开始游戏...
                </div>
              )}
            </section>
          ) : (
            <section className="space-y-4">
              <Suspense
                fallback={
                  <div
                    className="cyber-card rounded-3xl p-6 text-center text-sm"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    正在加载游戏视图...
                  </div>
                }
              >
                {Boolean(snapshot.gameState) && (snapshot.gameState as { kind?: string }).kind === 'undercover' && (
                  <UndercoverView
                    state={snapshot.gameState as UndercoverClientState}
                    players={snapshot.players}
                    selfPlayerId={snapshot.selfPlayerId}
                    isAdmin={isAdmin}
                    onAction={(type, payload) =>
                      void runSocketCommand((s, ack) => s.emit('game:action', { type, payload }, ack))
                    }
                    onRestart={() =>
                      void runSocketCommand((s, ack) => s.emit('room:restart', ack))
                    }
                  />
                )}

                {Boolean(snapshot.gameState) && (snapshot.gameState as { kind?: string }).kind === 'turtle-soup' && (
                  <TurtleSoupView
                    state={snapshot.gameState as TurtleSoupClientState}
                    players={snapshot.players}
                    isAdmin={isAdmin}
                    subscribeStream={subscribeStream}
                    onAction={(type, payload) =>
                      runSocketCommand((s, ack) => s.emit('game:action', { type, payload }, ack))
                    }
                    onRestart={() =>
                      void runSocketCommand((s, ack) => s.emit('room:restart', ack))
                    }
                  />
                )}

                {Boolean(snapshot.gameState) && (snapshot.gameState as { kind?: string }).kind === 'bluff' && (
                  <BluffView
                    state={snapshot.gameState as BluffClientState}
                    players={snapshot.players}
                    isAdmin={isAdmin}
                    onAction={(type, payload) =>
                      runSocketCommand((s, ack) => s.emit('game:action', { type, payload }, ack))
                    }
                    onRestart={() =>
                      void runSocketCommand((s, ack) => s.emit('room:restart', ack))
                    }
                  />
                )}

                {Boolean(snapshot.gameState) && (snapshot.gameState as { kind?: string }).kind === 'number-bomb' && (
                  <NumberBombView
                    state={snapshot.gameState as NumberBombClientState}
                    players={snapshot.players}
                    selfPlayerId={snapshot.selfPlayerId}
                    isAdmin={isAdmin}
                    onAction={(type, payload) =>
                      runSocketCommand((s, ack) => s.emit('game:action', { type, payload }, ack))
                    }
                    onRestart={() =>
                      void runSocketCommand((s, ack) => s.emit('room:restart', ack))
                    }
                  />
                )}

                {Boolean(snapshot.gameState) && (snapshot.gameState as { kind?: string }).kind === 'truth-or-dare' && (
                  <TruthOrDareView
                    state={snapshot.gameState as TruthOrDareClientState}
                    players={snapshot.players}
                    selfPlayerId={snapshot.selfPlayerId}
                    isAdmin={isAdmin}
                    onAction={(type, payload) =>
                      runSocketCommand((s, ack) => s.emit('game:action', { type, payload }, ack))
                    }
                  />
                )}

                {Boolean(snapshot.gameState) && (snapshot.gameState as { kind?: string }).kind === 'party-toolbox' && (
                  <PartyToolboxView
                    state={snapshot.gameState as PartyToolboxClientState}
                    players={snapshot.players}
                    isAdmin={isAdmin}
                    onAction={(type, payload) =>
                      runSocketCommand((s, ack) => s.emit('game:action', { type, payload }, ack))
                    }
                  />
                )}
              </Suspense>

              {isAdmin && (
                <div className="flex flex-col xs:flex-row gap-2 fold:hidden">
                  <button
                    type="button"
                    onClick={() => void runSocketCommand((s, ack) => s.emit('room:return-lobby', ack))}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-sm"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>返回房间大厅</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSwitchModalOpen(true)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-sm"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                    <span>换一款游戏</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* 邀请二维码弹窗 */}
      {isAdmin && snapshot.inviteCode && qrOpen && (
        <Suspense fallback={null}>
          <QrInviteModal
            open={qrOpen}
            onClose={() => setQrOpen(false)}
            inviteCode={snapshot.inviteCode}
            locked={snapshot.locked}
            entryPolicy={snapshot.entryPolicy}
            onToggleLock={() =>
              void runSocketCommand((s, ack) =>
                s.emit('room:toggle-lock', { locked: !snapshot.locked }, ack)
              )
            }
            onToggleEntryPolicy={() =>
              void runSocketCommand((s, ack) =>
                s.emit(
                  'room:update-entry-policy',
                  {
                    entryPolicy: snapshot.entryPolicy === 'registered' ? 'guest' : 'registered'
                  },
                  ack
                )
              )
            }
            onResetInvite={() =>
              void runSocketCommand<{ inviteCode: string }>((s, ack) =>
                s.emit('room:reset-invite', ack)
              )
            }
          />
        </Suspense>
      )}

      {/* 房内切换游戏弹窗 */}
      {switchModalOpen && (
        <div
          onClick={() => setSwitchModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 xs:p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cyber-card-glow w-full max-w-sm sm:max-w-xl md:max-w-3xl max-h-[calc(100dvh-2rem)] overflow-y-auto thin-scrollbar rounded-3xl p-4 xs:p-5 sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="text-lg">切换游戏（全员跟随）</h3>
              <button
                type="button"
                onClick={() => setSwitchModalOpen(false)}
                aria-label="关闭切换游戏弹窗"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <GamePicker
              games={games}
              selectedGameId={snapshot.gameId}
              playerCountContext={snapshot.players.length}
              compact
              actionLabel="切换"
              onSelect={(item) => {
                void runSocketCommand((s, ack) =>
                  s.emit('room:switch-game', { gameId: item.meta.id as GameId }, ack)
                );
                setSwitchModalOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
