import { getGameModule } from '@xigames/games';
import type { JoinScreenSuccess, RoomPublicSnapshot } from '@xigames/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  Maximize2,
  Minimize2,
  QrCode,
  Tv,
  Users,
  Volume2,
  Wifi,
  WifiOff
} from 'lucide-react';
import { AudioControlButton } from '../components/AudioControlButton';
import { BrandLogo } from '../components/BrandLogo';
import { GameCoverBanner } from '../components/GameCoverBanner';
import { ModalSheet } from '../components/ModalSheet';
import { UserAvatar } from '../components/UserAvatar';
import { Badge, Button } from '../components/ui';
import { ScreenGameStage } from '../games/screen/ScreenGameStage';
import { api } from '../lib/api';
import { GAME_VISUALS } from '../lib/gameVisuals';
import { createRoomSocket, emitAck, type TypedSocket } from '../lib/socket';
import { useAudioStore } from '../stores/audioStore';
import { useSyncAvatars } from '../stores/avatarStore';
import { useSceneStore } from '../stores/sceneStore';

export function PublicScreenPage() {
  const { code, roomId: routeRoomId } = useParams<{ code?: string; roomId?: string }>();
  const [searchParams] = useSearchParams();
  const screenToken = searchParams.get('st')?.trim() || undefined;

  const [snapshot, setSnapshot] = useState<RoomPublicSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [roomPassword, setRoomPassword] = useState('');
  const [closedReason, setClosedReason] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const socketRef = useRef<TypedSocket | null>(null);
  const connectedRoomIdRef = useRef<string | null>(null);
  const passwordRef = useRef('');
  const prevPhaseRef = useRef<string | null>(null);

  const audioEnabled = useAudioStore((s) => s.enabled);
  const enableAudio = useAudioStore((s) => s.enableAudio);
  const setVoiceEnabled = useAudioStore((s) => s.setVoiceEnabled);
  const setSfxEnabled = useAudioStore((s) => s.setSfxEnabled);

  const setMood = useSceneStore((s) => s.setMood);
  const triggerBurst = useSceneStore((s) => s.triggerBurst);

  const joinPayload = useCallback(
    (pwd?: string) => {
      const effectiveRoomId = connectedRoomIdRef.current ?? routeRoomId;
      return {
        ...(effectiveRoomId ? { roomId: effectiveRoomId } : {}),
        ...(!effectiveRoomId && code ? { inviteCode: code } : {}),
        ...(screenToken ? { screenToken } : {}),
        ...(pwd ? { roomPassword: pwd } : {})
      };
    },
    [code, routeRoomId, screenToken]
  );

  const performJoin = useCallback(
    async (socket: TypedSocket, pwd?: string) => {
      setConnecting(true);
      setErrorMsg('');
      try {
        const data = await emitAck<JoinScreenSuccess>((ack) =>
          socket.emit('room:join-screen', joinPayload(pwd), ack)
        );
        connectedRoomIdRef.current = data.roomId;
        setNeedsPassword(false);
        setErrorMsg('');
        setClosedReason('');
        setSnapshot(data.snapshot);
        setConnecting(false);
      } catch (err) {
        const codeErr = (err as { code?: string } | null)?.code;
        if (codeErr === 'PASSWORD_REQUIRED' || codeErr === 'INVALID_ROOM_PASSWORD') {
          setNeedsPassword(true);
        }
        setErrorMsg(err instanceof Error ? err.message : '连接公屏失败，请稍后重试');
        setConnecting(false);
      }
    },
    [joinPayload]
  );

  useEffect(() => {
    const socket = createRoomSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      void performJoin(socket, passwordRef.current || undefined);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:snapshot', (next) => {
      setSnapshot(next);
    });

    socket.on('room:kicked', ({ reason }) => {
      setClosedReason(reason || '公屏连接已被房主断开');
      socket.disconnect();
    });

    socket.on('room:closed', ({ reason }) => {
      setClosedReason(reason || '房间已解散');
      socket.disconnect();
    });

    socket.connect();

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [performJoin]);

  // 同步自定义头像（使用房间公开作用域接口，未登录电视也能加载）
  const avatarUsers = useMemo(
    () =>
      (snapshot?.players ?? [])
        .filter((p) => !p.isGuest && p.userId)
        .map((p) => ({ id: p.userId, avatarVersion: p.avatarVersion })),
    [snapshot?.players]
  );

  const roomAvatarFetcher = useMemo(() => {
    const rid = snapshot?.roomId;
    if (!rid) return undefined;
    return (ids: string[]) => api.getRoomAvatars(rid, ids);
  }, [snapshot?.roomId]);

  useSyncAvatars(avatarUsers, roomAvatarFetcher);

  // 同步全局暖木场景氛围与结算礼花
  useEffect(() => {
    if (!snapshot) return;
    const visual = GAME_VISUALS[snapshot.gameId];
    if (visual) {
      setMood(visual.mood);
    }
    if (prevPhaseRef.current === 'playing' && snapshot.phase === 'ended') {
      triggerBurst('gold');
      useAudioStore.getState().playSfx('reveal');
    }
    prevPhaseRef.current = snapshot.phase;
  }, [snapshot, setMood, triggerBurst]);

  useEffect(() => {
    return () => {
      useSceneStore.getState().resetMood();
    };
  }, []);

  // 大厅扫码入房二维码生成
  const inviteUrl = useMemo(() => {
    if (!snapshot?.inviteCode || typeof window === 'undefined') return '';
    return `${window.location.origin}/j/${snapshot.inviteCode}`;
  }, [snapshot?.inviteCode]);

  useEffect(() => {
    if (!inviteUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(inviteUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#241710', light: '#fffcf7' }
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [inviteUrl]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // 部分移动端/电视浏览器不支持 Fullscreen API 时静默忽略
    }
  };

  const handleEnableFullscreenAndAudio = async () => {
    setSfxEnabled(true);
    setVoiceEnabled(true);
    enableAudio({ playConfirmSfx: true });
    if (!document.fullscreenElement) {
      await toggleFullscreen();
    }
  };

  const handleSubmitPassword = (e: React.FormEvent) => {
    e.preventDefault();
    const pwd = roomPassword.trim();
    passwordRef.current = pwd;
    if (socketRef.current) {
      void performJoin(socketRef.current, pwd);
    }
  };

  if (closedReason) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="cyber-card max-w-lg rounded-3xl p-8 text-center space-y-4">
          <Tv className="mx-auto h-12 w-12" style={{ color: 'var(--accent-gold)' }} />
          <h1 className="text-2xl" style={{ color: 'var(--text-primary)' }}>
            公屏连接已结束
          </h1>
          <p className="text-base" style={{ color: 'var(--text-secondary)' }}>
            {closedReason}
          </p>
        </div>
      </div>
    );
  }

  if (needsPassword) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <form
          onSubmit={handleSubmitPassword}
          className="cyber-card-glow w-full max-w-md rounded-3xl p-7 space-y-5"
        >
          <div className="flex items-center gap-3">
            <KeyRound className="h-7 w-7" style={{ color: 'var(--accent-gold)' }} />
            <div>
              <h1 className="text-xl" style={{ color: 'var(--text-primary)' }}>
                输入房间密码连接公屏
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                或让房主在手机端点击「公屏」扫码免密直连
              </p>
            </div>
          </div>
          <input
            type="text"
            inputMode="numeric"
            value={roomPassword}
            onChange={(e) => setRoomPassword(e.target.value)}
            placeholder="请输入房间密码"
            className="cyber-input w-full rounded-2xl px-4 py-3 text-base"
            autoFocus
          />
          {errorMsg && (
            <p className="text-sm" style={{ color: 'var(--accent-danger)' }}>
              {errorMsg}
            </p>
          )}
          <Button type="submit" variant="primary" size="lg" className="w-full">
            连接公屏
          </Button>
        </form>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="cyber-card max-w-md rounded-3xl p-8 text-center space-y-3">
          <Tv className="mx-auto h-10 w-10" style={{ color: 'var(--accent-gold)' }} />
          <p className="text-lg" style={{ color: 'var(--text-primary)' }}>
            {connecting ? '正在连接聚会公屏...' : '无法连接公屏'}
          </p>
          {errorMsg && (
            <p className="text-sm" style={{ color: 'var(--accent-danger)' }}>
              {errorMsg}
            </p>
          )}
        </div>
      </div>
    );
  }

  const readyCount = snapshot.players.filter((p) => p.ready).length;
  const formattedInviteCode = snapshot.inviteCode
    ? snapshot.inviteCode.replace(/(.{5})(?=.)/g, '$1 ')
    : '';

  return (
    <div className="flex min-h-dvh flex-col">
      {/* 公屏极简顶栏 */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          borderColor: 'var(--border-subtle)',
          background: 'color-mix(in srgb, var(--bg-canvas) 82%, transparent)'
        }}
      >
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Badge tone="gold" className="shrink-0 px-3 py-1 text-xs sm:text-sm">
              <Tv className="h-3.5 w-3.5" />
              <span>聚会公屏</span>
            </Badge>
            <h1 className="truncate text-lg sm:text-2xl" style={{ color: 'var(--text-primary)' }}>
              {snapshot.title}
            </h1>
            <span
              className="hidden sm:inline-flex items-center gap-1.5 text-sm"
              style={{ color: 'var(--text-muted)' }}
            >
              {connected ? (
                <Wifi className="h-4 w-4" style={{ color: 'var(--accent-success)' }} />
              ) : (
                <WifiOff className="h-4 w-4" style={{ color: 'var(--accent-danger)' }} />
              )}
              <span>{connected ? `${snapshot.players.length} 人在场` : '重连中...'}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {!audioEnabled && (
              <Button
                variant="primary"
                size="md"
                onClick={handleEnableFullscreenAndAudio}
                className="rounded-full px-4 text-xs sm:text-sm"
              >
                <Volume2 className="h-4 w-4" />
                <span>一键全屏并开启公放</span>
              </Button>
            )}
            <AudioControlButton compactOnNarrow />
            {snapshot.inviteCode && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => setQrModalOpen(true)}
                className="rounded-full px-3.5 text-xs sm:text-sm"
              >
                <QrCode className="h-4 w-4" />
                <span className="hidden sm:inline">入房码</span>
              </Button>
            )}
            <Button
              variant="secondary"
              size="md"
              onClick={toggleFullscreen}
              className="rounded-full px-3"
              aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </header>

      {/* 主舞台区域 */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col justify-center px-5 py-6 sm:px-8 sm:py-8">
        {snapshot.phase === 'lobby' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)] lg:items-stretch">
            {/* 左侧：游戏封面 + 聚会队列 + 玩家席位网格 */}
            <div className="flex flex-col gap-5">
              <div
                className="overflow-hidden rounded-3xl border"
                style={{ borderColor: 'var(--border-glow)' }}
              >
                <GameCoverBanner
                  gameId={snapshot.gameId}
                  gameName={getGameModule(snapshot.gameId).meta.name}
                  heightClass="h-44 sm:h-56"
                />
              </div>

              {snapshot.partySession && snapshot.partySession.status === 'active' && (
                <div className="cyber-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5">
                  <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                    聚会队列：{snapshot.partySession.title}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {snapshot.partySession.steps.map((step, i) => (
                      <Badge
                        key={step.stepId}
                        tone={
                          i === snapshot.partySession!.currentStepIndex
                            ? 'gold'
                            : step.status === 'completed'
                              ? 'success'
                              : 'neutral'
                        }
                        className="text-xs sm:text-sm"
                      >
                        {i + 1}. {step.label || step.gameName}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="cyber-card flex-1 rounded-3xl p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between">
                  <div
                    className="flex items-center gap-2 text-xl"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Users className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
                    <span>已入座玩家（{snapshot.players.length}）</span>
                  </div>
                  <span className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
                    已准备 {readyCount} / {snapshot.players.length}
                  </span>
                </div>

                {snapshot.players.length === 0 ? (
                  <p className="py-12 text-center text-lg" style={{ color: 'var(--text-muted)' }}>
                    等待大家用手机扫码入房...
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                    {snapshot.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center gap-3 rounded-2xl border px-3.5 py-3"
                        style={{
                          borderColor: p.ready ? 'var(--accent-success)' : 'var(--border-subtle)',
                          background: p.ready
                            ? 'color-mix(in srgb, var(--accent-success) 10%, var(--bg-elevated))'
                            : 'var(--bg-elevated)',
                          opacity: p.online ? 1 : 0.5
                        }}
                      >
                        <UserAvatar
                          userId={p.userId}
                          avatar={p.avatar}
                          alt={p.name}
                          className="h-11 w-11 shrink-0 rounded-full text-2xl"
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="truncate text-base"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {p.name}
                          </div>
                          <div
                            className="flex items-center gap-1 text-xs"
                            style={{
                              color: p.ready ? 'var(--accent-success)' : 'var(--text-muted)'
                            }}
                          >
                            {p.ready ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>已准备</span>
                              </>
                            ) : (
                              <>
                                <Clock className="h-3.5 w-3.5" />
                                <span>准备中</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 右侧：扫码入房大看板 */}
            <div className="cyber-card-glow flex flex-col items-center justify-center rounded-3xl p-7 text-center space-y-5">
              <div className="flex flex-col items-center space-y-2">
                <BrandLogo className="h-10 w-10 rounded-xl shadow-xs" />
                <h2 className="text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
                  手机扫码加入房间
                </h2>
                <p className="text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
                  手机当手柄，大屏看舞台，其余手机保持静音即可
                </p>
              </div>

              {qrDataUrl ? (
                <div
                  className="gilded-corner-frame rounded-3xl border p-4"
                  style={{
                    borderColor: 'var(--border-glow)',
                    background: '#fffcf7',
                    boxShadow: 'var(--card-shadow)'
                  }}
                >
                  <img
                    src={qrDataUrl}
                    alt="房间加入二维码"
                    className="h-56 w-56 sm:h-64 sm:w-64 rounded-xl"
                  />
                </div>
              ) : (
                <div
                  className="flex h-56 w-56 items-center justify-center rounded-3xl border text-sm"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  等待房主开放邀请码
                </div>
              )}

              {formattedInviteCode && (
                <div className="space-y-1">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    房间邀请码
                  </div>
                  <div
                    className="rounded-2xl border px-5 py-2 text-2xl tracking-widest tabular-nums"
                    style={{
                      borderColor: 'var(--border-glow)',
                      background: 'var(--bg-elevated)',
                      color: 'var(--accent-gold)'
                    }}
                  >
                    {formattedInviteCode}
                  </div>
                </div>
              )}

              {snapshot.hasPassword && (
                <Badge tone="primary" className="px-3 py-1 text-sm">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>本房已开启密码保护（请向房主获取密码）</span>
                </Badge>
              )}
            </div>
          </div>
        ) : (
          <ScreenGameStage snapshot={snapshot} />
        )}
      </main>

      <ModalSheet
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title="手机扫码加入房间"
        subtitle={formattedInviteCode ? `邀请码：${formattedInviteCode}` : undefined}
      >
        <div className="flex flex-col items-center py-4">
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="房间邀请二维码"
              className="h-64 w-64 rounded-2xl bg-white p-3"
            />
          )}
        </div>
      </ModalSheet>
    </div>
  );
}
