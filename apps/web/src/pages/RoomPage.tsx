import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Dices,
  KeyRound,
  Lock,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Tv,
  Users,
  UserX,
  Wifi,
  WifiOff
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  generateRoomPassword,
  type GameId,
  type JoinRoomSuccess,
  type RoomPublicSnapshot
} from '@xigames/shared';
import { createRoomSocket, emitAck, type TypedSocket } from '../lib/socket';
import { clearRoomToken, getRoomToken, getSavedProfile, saveRoomToken } from '../lib/storage';
import { DynamicConfigForm } from '../components/DynamicConfigForm';
import { GameCoverBanner } from '../components/GameCoverBanner';
import { GameEmblem } from '../components/GameIcons';
import { GamePicker } from '../components/GamePicker';
import { PartyPostMatchBanner, PartyQueuePanel } from '../components/PartyQueuePanel';
import { ModalSheet } from '../components/ModalSheet';
import { AudioControlButton } from '../components/AudioControlButton';
import { UserAvatar } from '../components/UserAvatar';
import { Badge, Button, StickyActionDock, Switch } from '../components/ui';
import { api } from '../lib/api';
import { getGameVisual } from '../lib/gameVisuals';
import { useAudioStore } from '../stores/audioStore';
import { useSyncAvatars } from '../stores/avatarStore';
import { useSceneStore } from '../stores/sceneStore';
import { useSiteStore } from '../stores/siteStore';
import type { ActiveStreamState, StreamListener } from '../lib/stream';
import { WavelengthPreview } from '../games/wavelength/WavelengthPreview';
import { RoomGameStage } from './room/RoomGameStage';
import { useLobbyConfig } from './room/useLobbyConfig';
import { useRoomCatalog } from './room/useRoomCatalog';
import { useRoomCommands } from './room/useRoomCommands';

const QrInviteModal = lazy(() =>
  import('../components/QrInviteModal').then((m) => ({ default: m.QrInviteModal }))
);
const PublicScreenModal = lazy(() =>
  import('../components/PublicScreenModal').then((m) => ({ default: m.PublicScreenModal }))
);

const FINISHED_GAME_STAGES = new Set(['finished', 'ended', 'ending', 'revealed', 'exploded']);

export function RoomPage() {
  const { roomId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const siteInitialized = useSiteStore((s) => s.initialized);
  const hideSite = useSiteStore((s) => s.hideSite);
  const authenticated = useSiteStore((s) => s.authenticated);
  const stealthActive = !siteInitialized || (hideSite && !authenticated);
  const prevRoomPhaseRef = useRef<RoomPublicSnapshot['phase'] | null>(null);

  useEffect(() => {
    return () => {
      useAudioStore.getState().stopVoice();
    };
  }, [roomId]);

  const navState =
    (location.state as {
      roomPassword?: string;
      joinName?: string;
      joinAvatar?: string;
    } | null) ?? null;

  const initialInviteRef = useRef(searchParams.get('invite') || undefined);
  const initialShowQrRef = useRef(searchParams.get('showQr') === '1');
  const initialRoomPasswordRef = useRef(navState?.roomPassword);
  const initialJoinNameRef = useRef(navState?.joinName);
  const initialJoinAvatarRef = useRef(navState?.joinAvatar);
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;

  const socketRef = useRef<TypedSocket | null>(null);
  const streamListenersRef = useRef(new Set<StreamListener>());
  const latestStreamRef = useRef<ActiveStreamState | null>(null);

  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<RoomPublicSnapshot | null>(null);

  const activeRoomId = snapshot?.roomId ?? '';
  const roomAvatarUsers = useMemo(
    () =>
      (snapshot?.players ?? [])
        .filter((p) => !p.isGuest && p.userId)
        .map((p) => ({ id: p.userId, avatarVersion: p.avatarVersion })),
    [snapshot?.players]
  );
  const roomAvatarFetcher = useCallback(
    (ids: string[]) => api.getRoomAvatars(activeRoomId, ids),
    [activeRoomId]
  );
  useSyncAvatars(activeRoomId ? roomAvatarUsers : [], roomAvatarFetcher);

  useEffect(() => {
    const phase = snapshot?.phase ?? null;
    const prevPhase = prevRoomPhaseRef.current;
    prevRoomPhaseRef.current = phase;
    if (prevPhase === 'lobby' && phase === 'playing' && snapshot?.gameId !== 'one-night-werewolf') {
      useAudioStore.getState().playSfx('phase-start');
    }
  }, [snapshot?.phase, snapshot?.gameId]);
  const [joinError, setJoinError] = useState('');
  const [closedMessage, setClosedMessage] = useState('');
  const [toast, setToast] = useState<{ level: string; message: string } | null>(null);

  const [restartCount, setRestartCount] = useState(0);
  const {
    games,
    loading: catalogLoading,
    load: loadCatalog,
    recover: recoverCatalog
  } = useRoomCatalog();
  const [switching, setSwitching] = useState(false);
  const [qrOpen, setQrOpen] = useState(initialShowQrRef.current);
  const [screenModalOpen, setScreenModalOpen] = useState(false);
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [mobileRosterOpen, setMobileRosterOpen] = useState(false);
  const [confirmKickId, setConfirmKickId] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const subscribeStream = useCallback((listener: StreamListener) => {
    streamListenersRef.current.add(listener);
    listener(latestStreamRef.current);
    return () => {
      streamListenersRef.current.delete(listener);
    };
  }, []);

  const showToast = useCallback((level: string, message: string) => {
    setToast({ level, message });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!confirmKickId) return;
    const timer = window.setTimeout(() => {
      setConfirmKickId(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [confirmKickId]);

  useEffect(() => {
    if (settingsOpen) {
      setPasswordDraft(snapshot?.roomPassword || '');
    }
  }, [settingsOpen, snapshot?.roomPassword]);

  const { setJoined, runSocketCommand, runGameAction, runPartyAction, launch, restarting } =
    useRoomCommands(socketRef, snapshot, showToast);
  const config = useLobbyConfig(
    snapshot?.gameConfig,
    (value) => runSocketCommand((s, ack) => s.emit('room:update-config', { config: value }, ack)),
    () => launch(false)
  );
  const resetConfig = config.reset;

  const activeGameId = snapshot?.gameId;
  const rawGameState = snapshot?.gameState as
    { stage?: unknown; phase?: unknown; startedAt?: number } | null | undefined;
  const activeGameStage =
    typeof rawGameState?.stage === 'string'
      ? rawGameState.stage
      : typeof rawGameState?.phase === 'string'
        ? rawGameState.phase
        : '';
  const prevGameStageRef = useRef<string>('');

  useEffect(() => {
    if (!activeGameId) return;
    const visual = getGameVisual(activeGameId);
    const nextMood =
      snapshot?.phase === 'playing' && activeGameStage === 'night' ? 'night' : visual.mood;
    useSceneStore.getState().setMood(nextMood);
    return () => {
      useSceneStore.getState().resetMood();
    };
  }, [activeGameId, activeGameStage, snapshot?.phase]);

  useEffect(() => {
    prevGameStageRef.current = '';
  }, [roomId]);

  useEffect(() => {
    const prev = prevGameStageRef.current;
    prevGameStageRef.current = activeGameStage;
    if (!activeGameId || !activeGameStage || prev === activeGameStage) return;
    if (FINISHED_GAME_STAGES.has(activeGameStage) && prev && !FINISHED_GAME_STAGES.has(prev)) {
      const mood = getGameVisual(activeGameId).mood;
      useSceneStore
        .getState()
        .triggerBurst(mood === 'mystery' ? 'mystery' : mood === 'party' ? 'party' : 'gold');
    }
  }, [activeGameId, activeGameStage]);

  useEffect(() => {
    if (!roomId || !siteInitialized) return;

    let cancelled = false;
    let permanentlyClosed = false;
    let joining: AbortController | null = null;
    let previous: RoomPublicSnapshot | null = null;
    let firstConnect = true;

    const acceptSnapshot = (next: RoomPublicSnapshot) => {
      if (previous && next.updatedAt < previous.updatedAt) return;
      if (previous?.phase === 'ended' && next.phase === 'playing') {
        // 部分玩法未投影 startedAt，记住重开边界，结算和同局更新都不重挂载
        setRestartCount((count) => count + 1);
      }
      if (previous?.phase !== next.phase || previous?.gameId !== next.gameId || !next.isSelfAdmin) {
        resetConfig();
        setConfirmKickId(null);
      }
      previous = next;
      setSnapshot(next);
    };

    setSnapshot(null);
    setJoinError('');
    setClosedMessage('');
    setConnected(false);

    const socket = createRoomSocket();
    socketRef.current = socket;

    const performJoin = async () => {
      joining?.abort();
      joining = new AbortController();
      const { signal } = joining;
      const savedToken = getRoomToken(roomId) ?? undefined;
      const profile = getSavedProfile();
      const siteState = useSiteStore.getState();
      const profileLocked = siteState.authenticated && siteState.role !== 'admin';
      const inviteCode = initialInviteRef.current;
      const hadShowQr = initialShowQrRef.current;
      const joinName =
        initialJoinNameRef.current ?? (siteState.authenticated ? profile?.name : undefined);
      const joinAvatar = initialJoinAvatarRef.current ?? profile?.avatar;
      const roomPassword = initialRoomPasswordRef.current;
      try {
        const res = await emitAck<JoinRoomSuccess>(
          (ack) =>
            socket.emit(
              'room:join',
              {
                roomId,
                inviteCode,
                reconnectToken: savedToken,
                name: profileLocked ? undefined : joinName,
                avatar: profileLocked ? undefined : joinAvatar,
                roomPassword
              },
              ack
            ),
          undefined,
          signal
        );
        if (signal.aborted) return;
        saveRoomToken(roomId, res.reconnectToken);
        acceptSnapshot(res.snapshot);
        setJoined(true);
        setConnected(true);
        setJoinError('');

        initialRoomPasswordRef.current = undefined;
        initialJoinNameRef.current = undefined;
        initialJoinAvatarRef.current = undefined;
        if (inviteCode || hadShowQr) {
          initialInviteRef.current = undefined;
          initialShowQrRef.current = false;
          setSearchParamsRef.current({}, { replace: true });
        }
      } catch (err) {
        if (signal.aborted) return;
        if (err instanceof Error && err.cause === 'ACK_TIMEOUT' && previous) {
          socket.disconnect().connect();
          return;
        }
        const msg = err instanceof Error ? err.message : '加入房间失败';
        if (savedToken && /失效|不存在|邀请|登录态|重连/.test(msg)) {
          clearRoomToken(roomId);
        }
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
      if (cancelled || permanentlyClosed) return;
      if (!firstConnect) recoverCatalog();
      firstConnect = false;
      void performJoin();
    });

    socket.on('connect_error', (err) => {
      if (cancelled || permanentlyClosed) return;
      setConnected(false);
      if (!previous)
        setJoinError((prev) => prev || `连接房间失败：${err?.message || '网络不可用'}`);
    });

    socket.on('disconnect', () => {
      if (cancelled) return;
      joining?.abort();
      setJoined(false);
      setConnected(false);
    });

    socket.on('room:snapshot', (next) => {
      if (cancelled) return;
      if (next.roomId === roomId) acceptSnapshot(next);
    });

    socket.on('game:stream', (payload) => {
      if (cancelled) return;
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
      if (cancelled) return;
      showToast(msg.level, msg.message);
    });

    socket.on('room:kicked', ({ reason }) => {
      if (cancelled) return;
      permanentlyClosed = true;
      clearRoomToken(roomId);
      setClosedMessage(reason);
      socket.disconnect();
    });

    socket.on('room:closed', ({ reason }) => {
      if (cancelled) return;
      permanentlyClosed = true;
      clearRoomToken(roomId);
      setClosedMessage(reason);
      socket.disconnect();
    });

    socket.connect();

    const handleWakeReconnect = () => {
      if (!permanentlyClosed && document.visibilityState === 'visible' && !socket.connected) {
        socket.connect();
      }
    };
    const handleOnline = () => {
      if (!permanentlyClosed && !socket.connected) {
        socket.connect();
      }
    };

    document.addEventListener('visibilitychange', handleWakeReconnect);
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      joining?.abort();
      setJoined(false);
      document.removeEventListener('visibilitychange', handleWakeReconnect);
      window.removeEventListener('online', handleOnline);
      notifyStreamListeners(null);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomId, showToast, siteInitialized, setJoined, resetConfig, recoverCatalog]);

  const currentGameCatalog = useMemo(
    () => games.find((g) => g.meta.id === snapshot?.gameId),
    [games, snapshot?.gameId]
  );

  const selfPlayer = useMemo(
    () => snapshot?.players.find((p) => p.id === snapshot.selfPlayerId) ?? null,
    [snapshot]
  );

  if (closedMessage) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center safe-x safe-pt safe-pb text-center">
        <div className="cyber-card w-full rounded-3xl p-6">
          <h1 className="mb-2 text-lg">连接已结束</h1>
          <p className="mb-5 text-sm" style={{ color: 'var(--text-muted)' }}>
            {closedMessage}
          </p>
          {!stealthActive && (
            <Button variant="primary" size="md" onClick={() => navigate('/')}>
              返回首页
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (joinError) {
    const retryInviteCode = initialInviteRef.current;
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center safe-x safe-pt safe-pb text-center">
        <div className="cyber-card w-full rounded-3xl p-6">
          <h1 className="mb-2 text-lg">无法进入房间</h1>
          <p className="mb-5 text-sm" style={{ color: 'var(--accent-danger)' }}>
            {joinError}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {retryInviteCode && (
              <Link
                to={`/j/${encodeURIComponent(retryInviteCode)}`}
                className="inline-flex min-h-10 items-center justify-center rounded-xl px-4 py-2 text-sm transition active:scale-98"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                返回重新填写
              </Link>
            )}
            {!stealthActive && (
              <>
                <Link
                  to="/"
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border px-4 py-2 text-sm transition active:scale-98"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  返回首页
                </Link>
                {!retryInviteCode && (
                  <Link
                    to="/admin"
                    className="inline-flex min-h-10 items-center justify-center rounded-xl px-4 py-2 text-sm transition active:scale-98"
                    style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                  >
                    前往控制台
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  const localWavelength =
    snapshot?.gameId === 'wavelength' &&
    (config.value.targetMode === 'know_me' || config.value.targetMode === 'table');
  if (!snapshot) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center safe-x text-sm"
        style={{ color: 'var(--text-muted)' }}
      >
        正在建立加密房间连接...
      </div>
    );
  }

  const isAdmin = snapshot.isSelfAdmin;
  const gameMeta = currentGameCatalog?.meta;
  const isPlaying = snapshot.phase !== 'lobby';
  const showFullGridOnMobile = !isPlaying || mobileRosterOpen;
  const nonAdminPlayers = snapshot.players.filter((p) => !p.isAdmin);
  const readyCount = nonAdminPlayers.filter((p) => p.ready).length;
  const offlineCount = snapshot.players.filter((p) => !p.online).length;
  const minRequiredPlayers = localWavelength ? 3 : (gameMeta?.minPlayers ?? 2);
  const maxAllowedPlayers = localWavelength ? 12 : (gameMeta?.maxPlayers ?? 16);
  const playersShort = snapshot.players.length < minRequiredPlayers;
  const playersOver = snapshot.players.length > maxAllowedPlayers;
  const canStartGame = connected && !config.starting && !switching && !playersShort && !playersOver;

  return (
    <div className="min-h-dvh">
      {/* 吸顶暖木毛玻璃顶栏 */}
      <header
        className="sticky top-0 z-30 cyber-bar-glass border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="mx-auto flex w-full max-w-2xl fold:max-w-5xl short-landscape:max-w-5xl xl:max-w-7xl items-center justify-between gap-2 safe-x pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 short-landscape:py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              to={isAdmin ? '/admin' : '/'}
              aria-label={isAdmin ? '返回工作台' : '返回首页'}
              className="btn-tavern btn-tavern-secondary h-11 w-11 short-landscape:h-9 short-landscape:w-9 shrink-0 rounded-xl p-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-base short-landscape:text-sm">{snapshot.title}</h1>
                {snapshot.locked && (
                  <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                )}
                {snapshot.entryPolicy === 'registered' && (
                  <Badge tone="gold" className="hidden xs:inline-flex">
                    <ShieldCheck className="h-3 w-3" />
                    <span>不允许游客</span>
                  </Badge>
                )}
                {snapshot.hasPassword && (
                  <Badge tone="primary" className="hidden xs:inline-flex">
                    <KeyRound className="h-3 w-3" />
                    <span>密码保护</span>
                  </Badge>
                )}
              </div>
              <div
                className="flex min-w-0 items-center gap-2 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1">
                  {connected ? (
                    <Wifi className="h-3.5 w-3.5" style={{ color: 'var(--accent-success)' }} />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5" style={{ color: 'var(--accent-danger)' }} />
                  )}
                  {connected ? '实时在线' : '重连中...'}
                </span>
                <span className="inline-flex min-w-0 items-center gap-1 overflow-hidden">
                  <span>·</span>
                  <GameEmblem
                    gameId={snapshot.gameId}
                    className="h-3.5 w-3.5 shrink-0 opacity-85"
                  />
                  <span className="truncate">{gameMeta?.name ?? snapshot.gameId}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <AudioControlButton compactOnNarrow />
            {isAdmin && snapshot.inviteCode && (
              <Button
                variant="secondary"
                size="md"
                aria-label="聚会公屏"
                onClick={() => setScreenModalOpen(true)}
                className="min-h-11 min-w-11 short-landscape:min-h-9 short-landscape:min-w-9 rounded-full px-2.5 xs:px-3 py-1.5 text-xs"
              >
                <Tv className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden xs:inline">公屏</span>
                {(snapshot.screenCount ?? 0) > 0 && (
                  <span className="tabular-nums">
                    <span className="xs:hidden">{snapshot.screenCount}</span>
                    <span className="hidden xs:inline">({snapshot.screenCount})</span>
                  </span>
                )}
              </Button>
            )}
            {isAdmin && snapshot.inviteCode && (
              <Button
                variant="primary"
                size="md"
                onClick={() => setQrOpen(true)}
                className="min-h-11 short-landscape:min-h-9 rounded-full px-3.5 py-1.5 text-xs"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>拉人</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* 顶部居中固定悬浮 Toast，消除推挤布局跳动，轻触可提前关闭 */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-[max(4rem,calc(env(safe-area-inset-top)+3.5rem))] short-landscape:top-13 z-40 flex justify-center safe-x"
        >
          <button
            type="button"
            onClick={() => setToast(null)}
            title="点击关闭提示"
            className="pointer-events-auto max-w-md cursor-pointer rounded-2xl border px-4 py-2.5 text-left text-sm shadow-lg backdrop-blur-md transition active:scale-[0.98]"
            style={{
              borderColor:
                toast.level === 'error'
                  ? 'var(--accent-danger)'
                  : toast.level === 'warn'
                    ? 'var(--accent-gold)'
                    : 'var(--border-glow)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)'
            }}
          >
            {toast.message}
          </button>
        </div>
      )}

      <div
        className={`mx-auto w-full max-w-2xl fold:max-w-5xl short-landscape:max-w-5xl xl:max-w-7xl safe-x pt-4 short-landscape:pt-2.5 ${
          snapshot.phase === 'lobby'
            ? 'safe-pb-dock fold:safe-pb-lg short-landscape:pb-4'
            : 'safe-pb-lg short-landscape:pb-4'
        }`}
      >
        {(snapshot.screenCount ?? 0) > 0 && (
          <div
            className="mb-3 flex items-center justify-between gap-2 rounded-2xl border px-4 py-2 text-xs"
            style={{
              borderColor: 'var(--border-glow)',
              background: 'color-mix(in srgb, var(--accent-gold) 10%, var(--bg-elevated))',
              color: 'var(--text-primary)'
            }}
          >
            <span className="inline-flex items-center gap-2">
              <Tv className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
              <span>
                聚会公屏已在线（{snapshot.screenCount} 块），建议由公屏接管声音，手机保持静音即可
              </span>
            </span>
          </div>
        )}
        {!connected && (
          <div
            role="alert"
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs"
            style={{
              borderColor: 'var(--accent-gold)',
              background: 'color-mix(in srgb, var(--accent-gold) 12%, transparent)',
              color: 'var(--text-primary)'
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
              网络连接暂时中断，正在自动重连中（重连期间操作可能无法送达）
            </span>
            <button
              type="button"
              onClick={() => socketRef.current?.connect()}
              className="underline"
              style={{ color: 'var(--accent-primary)' }}
            >
              立即重连
            </button>
          </div>
        )}
        {/* 响应式桌游主工作区：short-landscape 与 fold+ 双栏侧边栏，竖屏手机单栏 */}
        <div className="grid grid-cols-1 gap-4 fold:grid-cols-[232px_minmax(0,1fr)] md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[292px_minmax(0,1fr)] xl:grid-cols-[316px_minmax(0,1fr)] short-landscape:grid-cols-[216px_minmax(0,1fr)] fold:items-start short-landscape:items-start fold:gap-5 short-landscape:gap-3 lg:gap-6">
          {/* 玩家席位区 */}
          <aside className="cyber-card rounded-3xl p-3.5 xs:p-4 fold:sticky fold:top-18 short-landscape:sticky short-landscape:top-13 short-landscape:flex short-landscape:max-h-[calc(100dvh-4rem)] short-landscape:flex-col short-landscape:rounded-2xl short-landscape:p-3">
            <div className="mb-3 short-landscape:mb-2 flex shrink-0 items-center justify-between gap-2">
              <span
                className="text-xs uppercase tracking-wider tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                在场玩家 ({snapshot.players.length}/{gameMeta?.maxPlayers ?? 12})
              </span>

              <div className="flex items-center gap-1.5">
                {offlineCount > 0 && (
                  <Badge tone="gold" className="tabular-nums">
                    <WifiOff className="h-3 w-3 shrink-0" />
                    <span>{offlineCount} 人离线</span>
                  </Badge>
                )}

                {snapshot.phase === 'lobby' && nonAdminPlayers.length > 0 && (
                  <Badge
                    tone={readyCount === nonAdminPlayers.length ? 'success' : 'gold'}
                    className="tabular-nums"
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span>
                      已准备 {readyCount}/{nonAdminPlayers.length}
                    </span>
                  </Badge>
                )}

                {isPlaying && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setMobileRosterOpen((v) => !v)}
                    className="min-h-10 rounded-full px-3.5 fold:hidden short-landscape:hidden"
                  >
                    <span>{mobileRosterOpen ? '收起' : '展开'}</span>
                    {mobileRosterOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </Button>
                )}
              </div>
            </div>

            {/* 竖屏对局态默认折叠为横向可滑胶囊条 */}
            {snapshot.phase === 'lobby' && snapshot.gameId === 'wavelength' && (
              <WavelengthPreview config={config.value} seats={snapshot.players.length} />
            )}
            {isPlaying && !mobileRosterOpen && (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar fold:hidden short-landscape:hidden">
                {snapshot.players.map((p) => {
                  const isMe = p.id === snapshot.selfPlayerId;
                  return (
                    <div
                      key={p.id}
                      className="flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs"
                      style={{
                        borderColor: isMe ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        background: 'var(--bg-elevated)',
                        opacity: p.online ? 1 : 0.55
                      }}
                    >
                      <UserAvatar
                        avatar={p.avatar}
                        userId={p.userId}
                        alt={p.name}
                        inline
                        className="h-5 w-5 rounded-full text-xs"
                      />
                      <span className="max-w-20 truncate">
                        {p.name}
                        {isMe ? '(我)' : ''}
                      </span>
                      {p.isAdmin && (
                        <Crown
                          className="h-3 w-3 shrink-0"
                          style={{ color: 'var(--accent-gold)' }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* 玩家列表：横屏侧栏自动收为紧凑单行条目防裁切，并支持独立限高滚动 */}
            <div
              className={`${
                showFullGridOnMobile ? 'grid' : 'hidden fold:grid short-landscape:grid'
              } grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 fold:grid-cols-2 short-landscape:grid-cols-1 gap-2 xs:gap-2.5 short-landscape:gap-1.5 short-landscape:min-h-0 short-landscape:flex-1 short-landscape:overflow-y-auto short-landscape:thin-scrollbar`}
            >
              {snapshot.players.map((p) => {
                const isMe = p.id === snapshot.selfPlayerId;
                const isConfirmingKick = confirmKickId === p.id;
                const statusText = !p.online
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
                      : '对局中';

                const isReadyInLobby = snapshot.phase === 'lobby' && !p.isAdmin && p.ready;
                return (
                  <motion.div
                    layout
                    key={p.id}
                    className="relative flex flex-col items-center rounded-2xl border p-2.5 text-center short-landscape:flex-row short-landscape:items-center short-landscape:gap-2 short-landscape:rounded-xl short-landscape:px-2.5 short-landscape:py-1.5 short-landscape:text-left"
                    style={{
                      borderColor: isMe
                        ? 'var(--accent-primary)'
                        : isReadyInLobby
                          ? 'color-mix(in srgb, var(--accent-success) 48%, var(--border-subtle))'
                          : 'var(--border-subtle)',
                      background: isReadyInLobby
                        ? 'color-mix(in srgb, var(--accent-success) 6%, var(--bg-elevated))'
                        : 'var(--bg-elevated)',
                      opacity: p.online ? 1 : 0.55
                    }}
                  >
                    {p.isAdmin && (
                      <Crown
                        className="absolute left-2 top-2 h-3.5 w-3.5 short-landscape:hidden"
                        style={{ color: 'var(--accent-gold)' }}
                      />
                    )}

                    {isReadyInLobby && (
                      <CheckCircle2
                        className="absolute left-2 top-2 h-3.5 w-3.5 short-landscape:hidden"
                        style={{ color: 'var(--accent-success)' }}
                      />
                    )}

                    <UserAvatar
                      avatar={p.avatar}
                      userId={p.userId}
                      alt={p.name}
                      className="mt-1 h-11 w-11 rounded-2xl text-2xl short-landscape:mt-0 short-landscape:h-8 short-landscape:w-8 short-landscape:rounded-xl short-landscape:text-lg"
                    />

                    <div className="mt-1 w-full min-w-0 short-landscape:mt-0 short-landscape:flex-1">
                      <div className="flex items-center justify-center gap-1 short-landscape:justify-start">
                        {p.isAdmin && (
                          <Crown
                            className="hidden short-landscape:inline-block h-3 w-3 shrink-0"
                            style={{ color: 'var(--accent-gold)' }}
                          />
                        )}
                        <span className="truncate text-sm short-landscape:text-xs">
                          {p.name}
                          {isMe ? ' (我)' : ''}
                        </span>
                      </div>
                      <div
                        className="mt-0.5 truncate text-xs"
                        style={{
                          color: isReadyInLobby ? 'var(--accent-success)' : 'var(--text-muted)'
                        }}
                      >
                        {statusText}
                      </div>
                    </div>

                    {isAdmin &&
                      !p.isAdmin &&
                      (snapshot.phase !== 'playing' || snapshot.gameId === 'party-toolbox') && (
                        <button
                          type="button"
                          title={isConfirmingKick ? '再次点击确认踢出' : '踢出房间'}
                          aria-label={isConfirmingKick ? `确认踢出 ${p.name}` : `踢出 ${p.name}`}
                          onClick={() => {
                            if (!isConfirmingKick) {
                              setConfirmKickId(p.id);
                              return;
                            }
                            setConfirmKickId(null);
                            void runSocketCommand((s, ack) =>
                              s.emit('room:kick', { targetPlayerId: p.id }, ack)
                            );
                          }}
                          className={`absolute right-0.5 top-0.5 z-10 inline-flex items-center justify-center rounded-lg transition active:scale-95 short-landscape:static short-landscape:shrink-0 ${
                            isConfirmingKick
                              ? 'min-h-10 px-3 text-xs'
                              : 'min-h-10 min-w-10 opacity-75 hover:opacity-100'
                          }`}
                          style={{
                            background: isConfirmingKick ? 'var(--accent-danger)' : 'transparent',
                            color: isConfirmingKick
                              ? 'var(--text-on-danger)'
                              : 'var(--accent-danger)'
                          }}
                        >
                          {isConfirmingKick ? (
                            <span>踢出?</span>
                          ) : (
                            <UserX className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                  </motion.div>
                );
              })}
            </div>

            {isAdmin && isPlaying && (
              <div
                className="mt-4 hidden fold:grid short-landscape:grid short-landscape:mt-2.5 shrink-0 grid-cols-1 gap-2 short-landscape:gap-1.5 border-t pt-3 short-landscape:pt-2.5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  onClick={() =>
                    void runSocketCommand((s, ack) => s.emit('room:return-lobby', ack))
                  }
                  className="short-landscape:min-h-9 short-landscape:text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>返回房间大厅</span>
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={switching || config.starting || config.saving || restarting}
                  onClick={() => setSwitchModalOpen(true)}
                  className="short-landscape:min-h-9 short-landscape:text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  <span>换一款游戏</span>
                </Button>
              </div>
            )}
          </aside>

          {/* 游戏主视图：大厅模式 vs 对局模式 */}
          <div className="min-w-0 space-y-4 short-landscape:space-y-3">
            {snapshot.phase === 'lobby' ? (
              <>
                <section className="cyber-card-glow gilded-corner-frame overflow-hidden rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4 space-y-4 short-landscape:space-y-3">
                  <div>
                    <GameCoverBanner
                      gameId={snapshot.gameId}
                      gameName={gameMeta?.name ?? snapshot.gameId}
                      heightClass="h-32 sm:h-40 short-landscape:h-24"
                      roundedClass="rounded-2xl"
                      aiPowered={Boolean(gameMeta?.aiPowered)}
                      priority
                    >
                      <div className="flex flex-wrap items-end justify-between gap-2">
                        <span
                          className="text-lg sm:text-xl short-landscape:text-base drop-shadow-sm"
                          style={{ color: 'var(--text-on-wood)' }}
                        >
                          {gameMeta?.name ?? snapshot.gameId}
                        </span>
                        {gameMeta && (
                          <div
                            className="flex items-center gap-2.5 text-xs tabular-nums"
                            style={{ color: 'var(--text-on-wood-muted)' }}
                          >
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 shrink-0" />
                              {gameMeta.minPlayers}-{gameMeta.maxPlayers} 人
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              {gameMeta.status === 'ready' ? gameMeta.estimatedMinutes : '预览中'}
                            </span>
                          </div>
                        )}
                      </div>
                    </GameCoverBanner>
                  </div>

                  {gameMeta?.description && (
                    <p
                      className="text-sm short-landscape:text-xs leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {gameMeta.description}
                    </p>
                  )}

                  <PartyQueuePanel
                    partySession={snapshot.partySession}
                    isAdmin={isAdmin}
                    playerCount={snapshot.players.length}
                    catalog={games}
                    busy={switching || config.starting || config.saving || restarting}
                    onPartyAction={runPartyAction}
                  />

                  {isAdmin && !currentGameCatalog && (
                    <div
                      role="status"
                      className="flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-sm"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <span style={{ color: 'var(--text-muted)' }}>
                        {catalogLoading ? '正在加载游戏目录…' : '游戏目录加载失败'}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={catalogLoading}
                        onClick={() => void loadCatalog()}
                      >
                        重新加载
                      </Button>
                    </div>
                  )}

                  {isAdmin && currentGameCatalog && (
                    <div className="space-y-3 short-landscape:space-y-2.5">
                      <div className="grid grid-cols-1 xs:grid-cols-2 gap-2">
                        <Button
                          variant="secondary"
                          size="md"
                          fullWidth
                          disabled={switching || config.starting || config.saving || restarting}
                          onClick={() => setSwitchModalOpen(true)}
                        >
                          <RefreshCw
                            className="h-4 w-4 shrink-0"
                            style={{ color: 'var(--accent-primary)' }}
                          />
                          <span>切换游戏（不散房）</span>
                        </Button>

                        <Button
                          variant="secondary"
                          size="md"
                          fullWidth
                          onClick={() => setSettingsOpen((v) => !v)}
                          style={{
                            borderColor:
                              settingsOpen || config.dirty
                                ? 'var(--border-glow)'
                                : 'var(--border-subtle)'
                          }}
                        >
                          <Settings2
                            className="h-4 w-4 shrink-0"
                            style={{ color: 'var(--accent-gold)' }}
                          />
                          <span>{settingsOpen ? '收起房间与参数' : '房间与本局参数'}</span>
                          {(config.dirty || snapshot.hasPassword) && (
                            <Badge tone={config.dirty ? 'primary' : 'gold'}>
                              {config.dirty ? '待保存' : '已设密'}
                            </Badge>
                          )}
                        </Button>
                      </div>

                      {settingsOpen && (
                        <div
                          className="space-y-3.5 rounded-2xl border p-3.5 sm:p-4 short-landscape:p-3"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            background: 'var(--bg-soft)'
                          }}
                        >
                          <div className="space-y-2.5">
                            <div
                              className="flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-wider"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <span>入房权限与密码</span>
                              {snapshot.hasPassword && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setPasswordDraft('');
                                    void runSocketCommand((s, ack) =>
                                      s.emit('room:update-password', { password: null }, ack)
                                    );
                                  }}
                                  style={{ color: 'var(--accent-danger)' }}
                                >
                                  关闭密码
                                </Button>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <input
                                type="text"
                                maxLength={20}
                                autoComplete="off"
                                value={passwordDraft}
                                onChange={(e) => setPasswordDraft(e.target.value)}
                                placeholder="1~20 位房间密码（留空则关闭）"
                                aria-label="修改房间密码"
                                className="cyber-input min-h-11 min-w-36 flex-1 rounded-xl px-3 py-1.5 font-mono text-sm tracking-wider"
                              />
                              <Button
                                variant="secondary"
                                size="md"
                                onClick={() => setPasswordDraft(generateRoomPassword())}
                              >
                                <Dices
                                  className="h-4 w-4"
                                  style={{ color: 'var(--accent-primary)' }}
                                />
                                <span>随机 6 位</span>
                              </Button>
                              <Button
                                variant="primary"
                                size="md"
                                onClick={() => {
                                  const clean = passwordDraft.trim();
                                  void runSocketCommand((s, ack) =>
                                    s.emit('room:update-password', { password: clean || null }, ack)
                                  );
                                }}
                              >
                                保存密码
                              </Button>
                            </div>

                            <Switch
                              checked={snapshot.entryPolicy === 'guest'}
                              ariaLabel="允许游客"
                              label="允许游客免登录进房"
                              description={
                                snapshot.hasPassword
                                  ? '开启后好友输入房间密码即可免登录入座'
                                  : '需先设置并保存房间密码，方可允许游客加入'
                              }
                              icon={
                                <Users
                                  className="h-4 w-4 shrink-0"
                                  style={{
                                    color:
                                      snapshot.entryPolicy === 'guest'
                                        ? 'var(--accent-primary)'
                                        : 'var(--text-muted)'
                                  }}
                                />
                              }
                              onChange={() => {
                                if (!snapshot.hasPassword && snapshot.entryPolicy !== 'guest') {
                                  showToast('warn', '请先开启房间密码，才能允许游客加入');
                                  return;
                                }
                                void runSocketCommand((s, ack) =>
                                  s.emit(
                                    'room:update-entry-policy',
                                    {
                                      entryPolicy:
                                        snapshot.entryPolicy === 'registered'
                                          ? 'guest'
                                          : 'registered'
                                    },
                                    ack
                                  )
                                );
                              }}
                            />
                          </div>

                          {currentGameCatalog.configFields.length > 0 ? (
                            <>
                              <div className="tavern-divider" aria-hidden="true" />
                              <div className="space-y-2.5">
                                <div
                                  className="text-xs uppercase tracking-wider"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  本局玩法参数
                                </div>
                                <DynamicConfigForm
                                  gameId={snapshot.gameId}
                                  fields={currentGameCatalog.configFields}
                                  value={config.value}
                                  twoColumnAt="lg"
                                  disabled={config.starting || switching}
                                  onChange={config.change}
                                />
                                {(config.dirty || config.saving) && (
                                  <Button
                                    variant="secondary"
                                    size="md"
                                    fullWidth
                                    disabled={
                                      !connected || config.saving || config.starting || switching
                                    }
                                    onClick={() => void config.submit(false)}
                                  >
                                    {config.saving ? '正在保存参数…' : '保存本局参数'}
                                  </Button>
                                )}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="tavern-divider" aria-hidden="true" />
                              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                该游戏使用开箱即用默认参数，无需额外配置
                              </p>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* 大厅深胡桃木主操作坞：独立于 cyber-card-glow 外渲染，避免 backdrop-filter 捕获 fixed 定位 */}
                {isAdmin && currentGameCatalog ? (
                  <StickyActionDock
                    statusSlot={
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-sm tabular-nums">
                          <span>
                            在场 {snapshot.players.length} 人
                            {nonAdminPlayers.length > 0
                              ? ` · 已准备 ${readyCount}/${nonAdminPlayers.length}`
                              : ''}
                          </span>
                        </div>
                        <div
                          className="text-xs"
                          style={{
                            color:
                              playersShort || playersOver ? '#fbbf24' : 'var(--text-on-wood-muted)'
                          }}
                        >
                          {playersShort
                            ? `还差 ${minRequiredPlayers - snapshot.players.length} 人达到最低开局人数（需 ${localWavelength ? '3～12' : `至少 ${minRequiredPlayers}`} 人）`
                            : playersOver
                              ? `当前玩法最多支持 ${maxAllowedPlayers} 人，请调整人数或切换游戏`
                              : config.dirty
                                ? '有未保存的参数修改，开局时将自动保存生效'
                                : '人齐即可发牌开局'}
                        </div>
                      </div>
                    }
                    actionSlot={
                      <Button
                        variant="primary"
                        size="lg"
                        fullWidth
                        shimmer={canStartGame}
                        disabled={!canStartGame}
                        onClick={() => void config.submit(true)}
                      >
                        <Play className="h-4 w-4 shrink-0" />
                        <span>
                          {config.starting
                            ? '正在发牌…'
                            : config.dirty
                              ? '保存并开始游戏'
                              : '开始游戏'}
                        </span>
                      </Button>
                    }
                  />
                ) : !isAdmin && selfPlayer ? (
                  <StickyActionDock
                    statusSlot={
                      <div className="space-y-0.5">
                        <div className="text-sm">
                          {selfPlayer.ready ? '你已就绪，等待房主发牌开局' : '请点击准备按钮就座'}
                        </div>
                        <div
                          className="text-xs tabular-nums"
                          style={{ color: 'var(--text-on-wood-muted)' }}
                        >
                          全场已准备 {readyCount}/{nonAdminPlayers.length} 人 · 在场{' '}
                          {snapshot.players.length} 人
                        </div>
                      </div>
                    }
                    actionSlot={
                      <Button
                        variant={selfPlayer.ready ? 'secondary' : 'primary'}
                        size="lg"
                        fullWidth
                        shimmer={!selfPlayer.ready}
                        disabled={!connected}
                        onClick={() =>
                          void runSocketCommand((s, ack) =>
                            s.emit('room:toggle-ready', { ready: !selfPlayer.ready }, ack)
                          )
                        }
                        style={
                          selfPlayer.ready
                            ? {
                                background: 'rgba(21, 122, 60, 0.22)',
                                borderColor: 'rgba(74, 222, 128, 0.45)',
                                color: '#dcfce7'
                              }
                            : undefined
                        }
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{selfPlayer.ready ? '已准备 · 点击取消' : '立即准备'}</span>
                      </Button>
                    }
                  />
                ) : null}
              </>
            ) : (
              <section className="space-y-4">
                {restarting && (
                  <div
                    role="status"
                    className="cyber-card flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm"
                    style={{ color: 'var(--accent-gold)' }}
                  >
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>正在洗牌准备新一局…</span>
                  </div>
                )}
                <RoomGameStage
                  key={`${snapshot.roomId}-${snapshot.gameId}-${rawGameState?.startedAt ?? restartCount}`}
                  snapshot={snapshot}
                  isAdmin={isAdmin}
                  subscribeStream={subscribeStream}
                  onAction={async (type, payload) => (await runGameAction(type, payload)).ok}
                  onRestart={() => void launch(true)}
                />

                {snapshot.partySession?.status === 'active' &&
                  (snapshot.phase === 'ended' ||
                    (typeof rawGameState?.stage === 'string' &&
                      FINISHED_GAME_STAGES.has(rawGameState.stage))) && (
                    <PartyPostMatchBanner
                      partySession={snapshot.partySession}
                      isAdmin={isAdmin}
                      playerCount={snapshot.players.length}
                      busy={switching || config.starting || config.saving || restarting}
                      onPartyAction={runPartyAction}
                    />
                  )}

                {isAdmin && (
                  <div className="flex flex-col xs:flex-row gap-2 fold:hidden short-landscape:hidden">
                    <Button
                      variant="secondary"
                      size="md"
                      fullWidth
                      onClick={() =>
                        void runSocketCommand((s, ack) => s.emit('room:return-lobby', ack))
                      }
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>返回房间大厅</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      fullWidth
                      disabled={switching || config.starting || config.saving || restarting}
                      onClick={() => setSwitchModalOpen(true)}
                    >
                      <RefreshCw
                        className="h-3.5 w-3.5"
                        style={{ color: 'var(--accent-primary)' }}
                      />
                      <span>换一款游戏</span>
                    </Button>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </div>

      {/* 聚会公屏投屏弹窗 */}
      {isAdmin && snapshot.inviteCode && screenModalOpen && (
        <Suspense fallback={null}>
          <PublicScreenModal
            open={screenModalOpen}
            onClose={() => setScreenModalOpen(false)}
            inviteCode={snapshot.inviteCode}
            screenToken={snapshot.screenToken}
            screenCount={snapshot.screenCount ?? 0}
            onResetScreenToken={() =>
              void runSocketCommand<{ screenToken: string }>((s, ack) =>
                s.emit('room:reset-screen-token', ack)
              ).then((ok) => {
                if (ok) showToast('success', '已重置公屏令牌并断开旧投屏');
              })
            }
          />
        </Suspense>
      )}

      {/* 邀请二维码弹窗 */}
      {isAdmin && snapshot.inviteCode && qrOpen && (
        <Suspense fallback={null}>
          <QrInviteModal
            open={qrOpen}
            onClose={() => setQrOpen(false)}
            inviteCode={snapshot.inviteCode}
            locked={snapshot.locked}
            entryPolicy={snapshot.entryPolicy}
            hasPassword={snapshot.hasPassword}
            roomPassword={snapshot.roomPassword}
            onToggleLock={() =>
              void runSocketCommand((s, ack) =>
                s.emit('room:toggle-lock', { locked: !snapshot.locked }, ack)
              )
            }
            onToggleEntryPolicy={() => {
              if (!snapshot.hasPassword && snapshot.entryPolicy !== 'guest') {
                showToast('warn', '请先开启房间密码，才能允许游客加入');
                return;
              }
              void runSocketCommand((s, ack) =>
                s.emit(
                  'room:update-entry-policy',
                  {
                    entryPolicy: snapshot.entryPolicy === 'registered' ? 'guest' : 'registered'
                  },
                  ack
                )
              );
            }}
            onUpdatePassword={(password) =>
              void runSocketCommand((s, ack) => s.emit('room:update-password', { password }, ack))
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
      <ModalSheet
        open={switchModalOpen}
        onClose={() => setSwitchModalOpen(false)}
        title="切换游戏（全员跟随）"
        subtitle="切换后房间内所有玩家将同步进入新游戏大厅"
        maxWidthClass="sm:max-w-xl md:max-w-3xl"
        closeLabel="关闭切换游戏弹窗"
      >
        <GamePicker
          games={games}
          selectedGameId={snapshot.gameId}
          playerCountContext={snapshot.players.length}
          compact
          actionLabel="切换"
          onSelect={async (item) => {
            if (switching || config.starting || config.saving || restarting) return;
            setSwitching(true);
            try {
              const ok = await runSocketCommand((s, ack) =>
                s.emit('room:switch-game', { gameId: item.meta.id as GameId }, ack)
              );
              if (ok) {
                resetConfig();
                setSwitchModalOpen(false);
              }
            } finally {
              setSwitching(false);
            }
          }}
        />
      </ModalSheet>
    </div>
  );
}
