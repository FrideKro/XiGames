import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Eye,
  Lock,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sparkles,
  UserX,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { motion } from 'motion/react';
import type { GameId, JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type {
  BluffClientState,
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
import { QrInviteModal } from '../components/QrInviteModal';
import { SecretCard } from '../components/SecretCard';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

export function RoomPage() {
  const { roomId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const inviteFromUrl = searchParams.get('invite') || undefined;
  const showQrInitial = searchParams.get('showQr') === '1';

  const socketRef = useRef<TypedSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<RoomPublicSnapshot | null>(null);
  const [joinError, setJoinError] = useState('');
  const [closedMessage, setClosedMessage] = useState('');
  const [toast, setToast] = useState<{ level: string; message: string } | null>(null);

  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [qrOpen, setQrOpen] = useState(showQrInitial);
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);

  const showToast = useCallback((level: string, message: string) => {
    setToast({ level, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    api
      .getGames()
      .then((res) => setGames(res.games))
      .catch(() => {
        // ignore
      });
  }, []);

  useEffect(() => {
    if (!roomId) return;
    const socket = createRoomSocket();
    socketRef.current = socket;

    const performJoin = async () => {
      const savedToken = getRoomToken(roomId) ?? undefined;
      const profile = getSavedProfile();
      try {
        const res = await emitAck<JoinRoomSuccess>((ack) =>
          socket.emit(
            'room:join',
            {
              roomId,
              inviteCode: inviteFromUrl,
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

        // 清理 URL 上的一次性参数，避免刷新时误触发
        if (inviteFromUrl || showQrInitial) {
          setSearchParams({}, { replace: true });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '加入房间失败';
        setJoinError(msg);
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

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomId, inviteFromUrl, showQrInitial, setSearchParams, showToast]);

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
  ) => {
    const s = socketRef.current;
    if (!s) return;
    try {
      await emitAck<T>((ack) => fn(s, ack));
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '操作失败');
    }
  };

  if (closedMessage) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5 text-center">
        <div className="cyber-card rounded-3xl p-6">
          <h1 className="mb-2 text-lg font-bold">连接已结束</h1>
          <p className="mb-5 text-sm" style={{ color: 'var(--text-muted)' }}>
            {closedMessage}
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold"
            style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
          >
            返回首页
          </button>
        </div>
      </div>
    );
  }

  if (joinError) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5 text-center">
        <div className="cyber-card rounded-3xl p-6">
          <h1 className="mb-2 text-lg font-bold">无法进入房间</h1>
          <p className="mb-5 text-sm" style={{ color: 'var(--accent-danger)' }}>
            {joinError}
          </p>
          <div className="flex justify-center gap-3">
            <Link
              to="/"
              className="rounded-xl border px-4 py-2 text-xs font-medium"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              返回首页
            </Link>
            <Link
              to="/admin"
              className="rounded-xl px-4 py-2 text-xs font-semibold"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              管理员入口
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
        正在建立加密房间连接...
      </div>
    );
  }

  const isAdmin = snapshot.isSelfAdmin;
  const gameMeta = currentGameCatalog?.meta;

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 py-4 pb-16">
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
              <h1 className="truncate text-sm font-bold">{snapshot.title}</h1>
              {snapshot.locked && <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />}
            </div>
            <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span className="inline-flex items-center gap-1">
                {connected ? (
                  <Wifi className="h-3 w-3" style={{ color: 'var(--accent-success)' }} />
                ) : (
                  <WifiOff className="h-3 w-3" style={{ color: 'var(--accent-danger)' }} />
                )}
                {connected ? '实时在线' : '重连中...'}
              </span>
              <span>· {gameMeta?.name ?? snapshot.gameId}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeSwitcher />
          {isAdmin && snapshot.inviteCode && (
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold"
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
          className="mb-3 rounded-xl border px-3.5 py-2 text-xs font-medium"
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

      {/* 玩家席位区 */}
      <section className="cyber-card mb-4 rounded-3xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            在场玩家 ({snapshot.players.length}/{gameMeta?.maxPlayers ?? 12})
          </span>
          {snapshot.phase === 'lobby' && selfPlayer && !isAdmin && (
            <button
              type="button"
              onClick={() =>
                void runSocketCommand((s, ack) =>
                  s.emit('room:toggle-ready', { ready: !selfPlayer.ready }, ack)
                )
              }
              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition"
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
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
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
                <div className="mt-1 truncate text-xs font-semibold">
                  {p.name}
                  {isMe ? ' (我)' : ''}
                </div>
                <div className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {!p.online
                    ? '离线等待重连'
                    : snapshot.phase === 'lobby'
                      ? p.isAdmin
                        ? '房主'
                        : p.ready
                          ? '已准备'
                          : '未准备'
                      : '对局中'}
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 游戏主视图：大厅模式 vs 对局模式 */}
      {snapshot.phase === 'lobby' ? (
        <section className="cyber-card-glow rounded-3xl p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <span className="text-lg font-extrabold">《{gameMeta?.name ?? snapshot.gameId}》</span>
                {gameMeta?.aiPowered && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      background: 'color-mix(in srgb, var(--accent-gold) 18%, transparent)',
                      color: 'var(--accent-gold)'
                    }}
                  >
                    <Sparkles className="h-3 w-3" />
                    AI 赋能
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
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
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  <span>切换游戏（不散房）</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfigOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <Settings2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                  <span>{configOpen ? '收起参数设置' : '调整本局参数'}</span>
                </button>
              </div>

              {configOpen && (
                <div className="rounded-2xl border p-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <DynamicConfigForm
                    fields={currentGameCatalog.configFields}
                    value={snapshot.gameConfig}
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
                className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold transition active:scale-98"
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
              className="mt-4 rounded-2xl border border-dashed p-4 text-center text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              等待房主确认参数并开始游戏...
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          {Boolean(snapshot.gameState) && (snapshot.gameState as { kind?: string }).kind === 'undercover' && (
            <UndercoverPreviewView
              state={snapshot.gameState as UndercoverClientState}
              players={snapshot.players}
              isAdmin={isAdmin}
              onNextSpeaker={() =>
                void runSocketCommand((s, ack) =>
                  s.emit('game:action', { type: 'next-speaker' }, ack)
                )
              }
              onToggleReveal={() =>
                void runSocketCommand((s, ack) =>
                  s.emit('game:action', { type: 'toggle-reveal' }, ack)
                )
              }
            />
          )}

          {Boolean(snapshot.gameState) && (snapshot.gameState as { kind?: string }).kind === 'turtle-soup' && (
            <TurtleSoupPreviewView state={snapshot.gameState as TurtleSoupClientState} />
          )}

          {Boolean(snapshot.gameState) && (snapshot.gameState as { kind?: string }).kind === 'bluff' && (
            <BluffPreviewView state={snapshot.gameState as BluffClientState} />
          )}

          {isAdmin && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void runSocketCommand((s, ack) => s.emit('room:return-lobby', ack))}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-semibold"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>结束演练并返回大厅</span>
              </button>
              <button
                type="button"
                onClick={() => setSwitchModalOpen(true)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-semibold"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>换一款游戏</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* 邀请二维码弹窗 */}
      {isAdmin && snapshot.inviteCode && (
        <QrInviteModal
          open={qrOpen}
          onClose={() => setQrOpen(false)}
          inviteCode={snapshot.inviteCode}
          locked={snapshot.locked}
          onToggleLock={() =>
            void runSocketCommand((s, ack) =>
              s.emit('room:toggle-lock', { locked: !snapshot.locked }, ack)
            )
          }
          onResetInvite={() =>
            void runSocketCommand<{ inviteCode: string }>((s, ack) =>
              s.emit('room:reset-invite', ack)
            )
          }
        />
      )}

      {/* 房内切换游戏弹窗 */}
      {switchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="cyber-card-glow w-full max-w-sm rounded-3xl p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">切换游戏（全员跟随）</h3>
              <button
                type="button"
                onClick={() => setSwitchModalOpen(false)}
                className="rounded-lg p-1"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              {games.map((item) => {
                const isCurrent = item.meta.id === snapshot.gameId;
                return (
                  <button
                    key={item.meta.id}
                    type="button"
                    onClick={() => {
                      void runSocketCommand((s, ack) =>
                        s.emit('room:switch-game', { gameId: item.meta.id as GameId }, ack)
                      );
                      setSwitchModalOpen(false);
                    }}
                    className="w-full rounded-2xl border p-3.5 text-left transition"
                    style={{
                      borderColor: isCurrent ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">{item.meta.name}</span>
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {item.meta.minPlayers}-{item.meta.maxPlayers} 人
                      </span>
                    </div>
                    <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {item.meta.tagline}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function UndercoverPreviewView({
  state,
  players,
  isAdmin,
  onNextSpeaker,
  onToggleReveal
}: {
  state: UndercoverClientState;
  players: RoomPublicSnapshot['players'];
  isAdmin: boolean;
  onNextSpeaker: () => void;
  onToggleReveal: () => void;
}) {
  const speaker = players.find((p) => p.id === state.currentSpeakerId);

  return (
    <div className="space-y-4">
      <div className="cyber-card rounded-2xl px-4 py-3 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
          分类：{state.category}
        </div>
        <div className="mt-1">{state.note}</div>
      </div>

      <SecretCard title="你的机密词卡" secretText={state.myWord} />

      <div className="cyber-card rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              当前发言席
            </div>
            <div className="mt-0.5 text-base font-bold">
              {speaker ? `${speaker.avatar} ${speaker.name}` : '待指定'}
            </div>
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onNextSpeaker}
                className="rounded-xl px-3 py-2 text-xs font-semibold"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                下一位发言
              </button>
              <button
                type="button"
                onClick={onToggleReveal}
                className="inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{state.stage === 'preview-revealed' ? '收起底牌' : '演示亮牌'}</span>
              </button>
            </div>
          )}
        </div>

        {state.revealedRoles && (
          <div className="mt-3 grid grid-cols-2 gap-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
            {players.map((p) => {
              const info = state.revealedRoles?.[p.id];
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs"
                  style={{ background: 'var(--bg-elevated)' }}
                >
                  <span>
                    {p.avatar} {p.name}
                  </span>
                  <span className="font-semibold" style={{ color: 'var(--accent-gold)' }}>
                    {info?.role === 'undercover'
                      ? `卧底(${info.word})`
                      : info?.role === 'blank'
                        ? '白板'
                        : `平民(${info?.word ?? ''})`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function TurtleSoupPreviewView({ state }: { state: TurtleSoupClientState }) {
  return (
    <div className="cyber-card-glow rounded-3xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-extrabold">{state.title}</h3>
        <span className="rounded-full border px-2.5 py-0.5 text-xs" style={{ borderColor: 'var(--border-glow)', color: 'var(--accent-primary)' }}>
          剩余提示：{state.remainingHints}
        </span>
      </div>
      <p className="rounded-2xl border p-4 text-sm leading-relaxed" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}>
        {state.surface}
      </p>
      <div className="space-y-2">
        {state.sampleLog.map((item, idx) => (
          <div key={idx} className="rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="font-semibold">问：{item.question}</div>
            <div className="mt-1" style={{ color: 'var(--accent-primary)' }}>
              AI 裁判：{item.verdict}
            </div>
          </div>
        ))}
      </div>
      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
        {state.note}
      </div>
    </div>
  );
}

function BluffPreviewView({ state }: { state: BluffClientState }) {
  return (
    <div className="cyber-card-glow rounded-3xl p-5 space-y-4">
      <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
        <span>
          第 {state.currentRound} / {state.totalRounds} 轮
        </span>
        <span>编造限时 {state.writeSeconds}s</span>
      </div>
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
          {state.promptTitle}
        </div>
        <h3 className="mt-1 text-lg font-extrabold">{state.promptQuestion}</h3>
      </div>
      <div className="rounded-2xl border border-dashed p-4 text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
        {state.note}
      </div>
    </div>
  );
}
