import { generateRoomPassword, type RoomEntryPolicy } from '@xigames/shared';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Dices,
  KeyRound,
  RefreshCw,
  Users
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { DynamicConfigForm } from '../../components/DynamicConfigForm';
import { GameCoverBanner } from '../../components/GameCoverBanner';
import { InfiniteScriptScenarioPicker } from '../../components/InfiniteScriptScenarioPicker';
import { api } from '../../lib/api';
import { GAME_PLAY_GUIDES } from '../../lib/gameGuides';
import { getGameVisual } from '../../lib/gameVisuals';
import { recordRecentGameId } from '../../lib/storage';
import { useSceneStore } from '../../stores/sceneStore';
import { useSiteStore } from '../../stores/siteStore';
import { useAdminContext } from './AdminLayout';

export function CreateRoomConfigPage() {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const {
    games,
    dataLoaded,
    configDrafts,
    setConfigDraft,
    titleDrafts,
    setTitleDraft,
    clearDraft
  } = useAdminContext();

  const ownerName = useSiteStore(
    (s) => s.user?.displayName?.trim() || s.username?.trim() || '房主'
  );
  const [entryPolicy, setEntryPolicy] = useState<RoomEntryPolicy>('registered');
  const allowGuest = entryPolicy === 'guest';
  const [passwordEnabled, setPasswordEnabled] = useState(false);
  const [roomPassword, setRoomPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const selectedGame = dataLoaded ? games.find((g) => g.meta.id === gameId) : undefined;
  const selectedGameId = selectedGame?.meta.id;

  useEffect(() => {
    if (!selectedGameId) return;
    useSceneStore.getState().setMood(getGameVisual(selectedGameId).mood);
    return () => {
      useSceneStore.getState().resetMood();
    };
  }, [selectedGameId]);

  if (!dataLoaded) {
    return (
      <div
        className="flex min-h-48 items-center justify-center text-sm"
        style={{ color: 'var(--text-muted)' }}
      >
        正在加载游戏配置...
      </div>
    );
  }

  if (!selectedGame) {
    return <Navigate to="/admin/create" replace />;
  }

  const currentGameId = selectedGame.meta.id;
  const playGuide = GAME_PLAY_GUIDES[currentGameId];
  const roomTitle = titleDrafts[currentGameId] ?? '';
  const gameConfig = configDrafts[currentGameId] ?? selectedGame.defaultConfig;

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    const cleanPassword = roomPassword.trim();
    if (passwordEnabled) {
      if (!cleanPassword) {
        setCreateError('请输入房间密码，或点击随机生成 6 位数字密码');
        return;
      }
      if (/\s/.test(cleanPassword)) {
        setCreateError('房间密码不能包含空格');
        return;
      }
    } else if (entryPolicy === 'guest') {
      setCreateError('必须开启房间密码才能允许游客加入');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createRoom({
        title: roomTitle.trim() || undefined,
        gameId: currentGameId,
        config: gameConfig,
        entryPolicy,
        password: passwordEnabled ? cleanPassword : null
      });
      recordRecentGameId(currentGameId);
      clearDraft(currentGameId);
      navigate(`/room/${res.room.roomId}?showQr=1`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : '创建房间失败');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4 short-landscape:space-y-3">
      <div className="flex items-center gap-2 text-xs">
        <Link
          to="/admin/create"
          className="inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 transition hover:opacity-90"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)'
          }}
        >
          <Check className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
          <span>1. 选择游戏</span>
        </Link>
        <ChevronRight className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
        <span
          className="inline-flex min-h-9 items-center rounded-full border px-3 py-1"
          style={{
            borderColor: 'var(--accent-primary)',
            background: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))',
            color: 'var(--accent-primary)'
          }}
        >
          2. 房间设置
        </span>
      </div>

      <section className="cyber-card-glow overflow-hidden rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        <div
          className="mb-4 short-landscape:mb-3 overflow-hidden rounded-2xl border"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
        >
          <GameCoverBanner
            gameId={currentGameId}
            gameName={selectedGame.meta.name}
            heightClass="h-32 sm:h-40 short-landscape:h-24"
            roundedClass="rounded-none"
            aiPowered={Boolean(selectedGame.meta.aiPowered)}
            priority
          >
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h1 className="text-lg sm:text-xl drop-shadow-sm" style={{ color: '#fffaf5' }}>
                {selectedGame.meta.name}
              </h1>
              <div
                className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums"
                style={{ color: 'rgba(255, 250, 245, 0.9)' }}
              >
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  {selectedGame.meta.minPlayers}-{selectedGame.meta.maxPlayers} 人
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  {selectedGame.meta.status === 'ready'
                    ? selectedGame.meta.estimatedMinutes
                    : '预览中'}
                </span>
              </div>
            </div>
          </GameCoverBanner>
          <div className="flex flex-col gap-3 p-4 short-landscape:p-3.5 sm:flex-row short-landscape:flex-row sm:items-start short-landscape:items-start sm:justify-between short-landscape:justify-between">
            <div className="min-w-0 space-y-1.5">
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {selectedGame.meta.description}
              </p>
            </div>

            <Link
              to="/admin/create"
              className="inline-flex min-h-10 short-landscape:min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition hover:opacity-90"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--accent-primary)'
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>更换游戏</span>
            </Link>
          </div>
        </div>

        <div
          className="mb-5 short-landscape:mb-3.5 space-y-3 rounded-2xl border p-4 short-landscape:p-3.5"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
        >
          <div
            className="flex items-center gap-1.5 text-xs uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <BookOpen className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>玩法说明</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 short-landscape:grid-cols-3">
            {playGuide.steps.map((step, idx) => (
              <div
                key={step.title}
                className="rounded-xl border p-3 short-landscape:p-2.5"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                <div className="mb-1 flex items-center gap-2">
                  <span
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs"
                    style={{
                      background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                      color: 'var(--accent-primary)'
                    }}
                  >
                    {idx + 1}
                  </span>
                  <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    {step.title}
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {step.detail}
                </p>
              </div>
            ))}
          </div>

          {playGuide.rules.length > 0 && (
            <div
              className="space-y-1 border-t pt-2.5 text-xs leading-relaxed"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              {playGuide.rules.map((rule) => (
                <div key={rule} className="flex items-start gap-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ background: 'var(--accent-gold)' }}
                  />
                  <span>{rule}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleCreateRoom} className="space-y-5 short-landscape:space-y-3.5">
          <div>
            <label
              htmlFor="room-title-input"
              className="mb-1.5 block text-xs uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              房间标题（选填）
            </label>
            <input
              id="room-title-input"
              type="text"
              maxLength={32}
              value={roomTitle}
              onChange={(e) => setTitleDraft(currentGameId, e.target.value)}
              placeholder={`${ownerName} 的聚会房`}
              className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3.5 py-2.5 short-landscape:py-2 text-sm"
            />
          </div>

          <div
            className="space-y-3 rounded-2xl border px-4 py-3 short-landscape:py-2.5"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <KeyRound
                    className="h-4 w-4 shrink-0"
                    style={{
                      color: passwordEnabled ? 'var(--accent-primary)' : 'var(--text-muted)'
                    }}
                  />
                  <span className="text-sm">房间密码</span>
                </div>
                <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {passwordEnabled
                    ? '开启后新玩家进入房间需输入此密码（房主本人免输）'
                    : '默认关闭，仅已注册玩家可通过邀请链接进房'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={passwordEnabled}
                aria-label="房间密码"
                onClick={() => {
                  const next = !passwordEnabled;
                  setPasswordEnabled(next);
                  if (next) {
                    if (!roomPassword.trim()) {
                      setRoomPassword(generateRoomPassword());
                    }
                  } else {
                    setEntryPolicy('registered');
                  }
                }}
                className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition"
                style={{
                  borderColor: passwordEnabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: passwordEnabled ? 'var(--accent-primary)' : 'var(--bg-input)'
                }}
              >
                <span
                  className="inline-block h-5 w-5 rounded-full transition-transform"
                  style={{
                    background: passwordEnabled ? 'var(--text-inverse)' : 'var(--text-primary)',
                    transform: passwordEnabled ? 'translateX(20px)' : 'translateX(0)'
                  }}
                />
              </button>
            </div>

            {passwordEnabled && (
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={20}
                  autoComplete="off"
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                  placeholder="输入 1~20 位房间密码"
                  aria-label="房间密码内容"
                  className="cyber-input min-h-11 short-landscape:min-h-10 min-w-0 flex-1 rounded-xl px-3.5 py-2 short-landscape:py-1.5 font-mono text-sm tracking-wider"
                />
                <button
                  type="button"
                  onClick={() => setRoomPassword(generateRoomPassword())}
                  className="inline-flex min-h-11 short-landscape:min-h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs transition active:scale-95"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-surface)',
                    color: 'var(--accent-primary)'
                  }}
                >
                  <Dices className="h-4 w-4" />
                  <span>随机 6 位</span>
                </button>
              </div>
            )}
          </div>

          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 short-landscape:py-2.5 transition ${
              !passwordEnabled ? 'opacity-60' : ''
            }`}
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Users
                  className="h-4 w-4 shrink-0"
                  style={{ color: allowGuest ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                />
                <span className="text-sm">允许游客</span>
              </div>
              <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                {!passwordEnabled
                  ? '需先开启房间密码，方可允许游客免登录直接进房'
                  : allowGuest
                    ? '开启后好友扫码填写昵称头像并输入密码即可免登录进房'
                    : '关闭后仅已注册玩家登录后可通过邀请链接进房'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowGuest}
              aria-disabled={!passwordEnabled}
              aria-label="允许游客"
              disabled={!passwordEnabled}
              onClick={() => setEntryPolicy(allowGuest ? 'registered' : 'guest')}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition ${
                !passwordEnabled ? 'cursor-not-allowed' : ''
              }`}
              style={{
                borderColor: allowGuest ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: allowGuest ? 'var(--accent-primary)' : 'var(--bg-input)'
              }}
            >
              <span
                className="inline-block h-5 w-5 rounded-full transition-transform"
                style={{
                  background: allowGuest ? 'var(--text-inverse)' : 'var(--text-primary)',
                  transform: allowGuest ? 'translateX(20px)' : 'translateX(0)'
                }}
              />
            </button>
          </div>

          <div>
            <div
              className="mb-2 text-xs uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              本局参数设置
            </div>
            {selectedGame.configFields.length === 0 ? (
              <div
                className="rounded-xl border px-3.5 py-3 text-sm"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-muted)'
                }}
              >
                该游戏使用开箱即用默认配置，可直接创建房间
              </div>
            ) : (
              <DynamicConfigForm
                gameId={currentGameId}
                fields={selectedGame.configFields}
                value={gameConfig}
                onChange={(next) => setConfigDraft(currentGameId, next)}
                twoColumnAt="fold"
              />
            )}
            {currentGameId === 'infinite-script' && (
              <InfiniteScriptScenarioPicker
                selectedScenarioId={
                  typeof gameConfig.scenarioId === 'string' ? gameConfig.scenarioId : 'subway-404'
                }
                onSelectScenarioId={(scenarioId) =>
                  setConfigDraft(currentGameId, {
                    ...gameConfig,
                    scenarioId,
                    resumeSaveId: undefined
                  })
                }
                selectedSaveId={
                  typeof gameConfig.resumeSaveId === 'string' ? gameConfig.resumeSaveId : undefined
                }
                onSelectSaveId={(resumeSaveId) =>
                  setConfigDraft(currentGameId, { ...gameConfig, resumeSaveId })
                }
              />
            )}
          </div>

          {createError && (
            <div
              className="rounded-xl border px-3 py-2 text-sm"
              style={{
                borderColor: 'var(--accent-danger)',
                color: 'var(--accent-danger)',
                background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
              }}
            >
              {createError}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row short-landscape:flex-row sm:items-center short-landscape:items-center">
            <Link
              to="/admin/create"
              className="inline-flex min-h-11 short-landscape:min-h-10 items-center justify-center gap-1.5 rounded-2xl border px-4 py-3 short-landscape:py-2 text-sm transition hover:opacity-90 sm:w-auto short-landscape:w-auto"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>返回选游戏</span>
            </Link>

            <button
              type="submit"
              disabled={creating}
              className="flex min-h-12 short-landscape:min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 short-landscape:py-2.5 text-base transition active:scale-98 disabled:opacity-60"
              style={{
                background: 'var(--accent-primary)',
                color: 'var(--text-inverse)'
              }}
            >
              <span>{creating ? '创建中...' : '创建房间并生成二维码'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
