import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock, RefreshCw, Sparkles, Users } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { DynamicConfigForm } from '../../components/DynamicConfigForm';
import { api } from '../../lib/api';
import { recordRecentGameId } from '../../lib/storage';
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

  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  if (!dataLoaded) {
    return (
      <div className="flex min-h-48 items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
        正在加载游戏配置...
      </div>
    );
  }

  const selectedGame = games.find((g) => g.meta.id === gameId);
  if (!selectedGame) {
    return <Navigate to="/admin/create" replace />;
  }

  const currentGameId = selectedGame.meta.id;
  const roomTitle = titleDrafts[currentGameId] ?? '';
  const gameConfig = configDrafts[currentGameId] ?? selectedGame.defaultConfig;

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const res = await api.createRoom({
        title: roomTitle.trim() || undefined,
        gameId: currentGameId,
        config: gameConfig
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
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs font-semibold">
        <Link
          to="/admin/create"
          className="inline-flex items-center gap-1 rounded-full border px-3 py-1 transition hover:opacity-90"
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
          className="inline-flex items-center rounded-full border px-3 py-1"
          style={{
            borderColor: 'var(--accent-primary)',
            background: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))',
            color: 'var(--accent-primary)'
          }}
        >
          2. 房间设置
        </span>
      </div>

      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6">
        <div
          className="mb-5 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-start sm:justify-between"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
        >
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold">{selectedGame.meta.name}</h1>
              {selectedGame.meta.aiPowered && (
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
              <span
                className="inline-flex items-center gap-1 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <Users className="h-3.5 w-3.5" />
                {selectedGame.meta.minPlayers}-{selectedGame.meta.maxPlayers} 人
              </span>
              <span
                className="inline-flex items-center gap-1 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <Clock className="h-3.5 w-3.5" />
                {selectedGame.meta.status === 'ready' ? selectedGame.meta.estimatedMinutes : '预览中'}
              </span>
            </div>
            <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {selectedGame.meta.description}
            </p>
          </div>

          <Link
            to="/admin/create"
            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-90"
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

        <form onSubmit={handleCreateRoom} className="space-y-5">
          <div>
            <label
              htmlFor="room-title-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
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
              placeholder={`${selectedGame.meta.name} · 聚会房`}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              本局参数设置
            </div>
            {selectedGame.configFields.length === 0 ? (
              <div
                className="rounded-xl border px-3.5 py-3 text-xs"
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
                fields={selectedGame.configFields}
                value={gameConfig}
                onChange={(next) => setConfigDraft(currentGameId, next)}
                twoColumnAt="fold"
              />
            )}
          </div>

          {createError && (
            <div
              className="rounded-xl border px-3 py-2 text-xs"
              style={{
                borderColor: 'var(--accent-danger)',
                color: 'var(--accent-danger)',
                background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
              }}
            >
              {createError}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
            <Link
              to="/admin/create"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border px-4 py-3 text-sm font-semibold transition hover:opacity-90 sm:w-auto"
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
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold transition active:scale-98 disabled:opacity-60"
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
