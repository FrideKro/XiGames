import { Lock, PlusCircle, RefreshCw, ShieldCheck, Sparkles, Trash2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAdminContext } from './AdminLayout';

export function AdminRoomsPage() {
  const navigate = useNavigate();
  const { user, role, rooms, roomScope, setRoomScope, stats, dataLoaded, refreshData, deleteRoom } =
    useAdminContext();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => {
      setConfirmDeleteId(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

  return (
    <div className="space-y-5 short-landscape:space-y-3">
      {stats && (
        <section className="cyber-card flex flex-col gap-2 fold:flex-row short-landscape:flex-row fold:items-center short-landscape:items-center fold:justify-between short-landscape:justify-between rounded-2xl px-4 py-3 short-landscape:py-2.5 text-sm short-landscape:text-xs">
          <div className="flex items-center gap-2">
            <Sparkles
              className="h-4 w-4 shrink-0"
              style={{ color: stats.ai.configured ? 'var(--accent-gold)' : 'var(--text-muted)' }}
            />
            <span style={{ color: 'var(--text-muted)' }}>
              AI 服务：
              <span className="ml-1 break-all" style={{ color: 'var(--text-primary)' }}>
                {stats.ai.configured
                  ? `已连接 (${stats.ai.model})`
                  : '未配置 Key（自动使用内置词库）'}
              </span>
            </span>
          </div>
          <div style={{ color: 'var(--text-muted)' }}>
            题库沉淀：卧底{' '}
            <span style={{ color: 'var(--text-primary)' }}>{stats.wordPairs.total}</span> · 海龟汤{' '}
            <span style={{ color: 'var(--text-primary)' }}>{stats.turtleSoups.total}</span> · 瞎掰王{' '}
            <span style={{ color: 'var(--text-primary)' }}>{stats.bluffQuestions.total}</span> ·
            真心话{' '}
            <span style={{ color: 'var(--text-primary)' }}>{stats.truthOrDarePrompts.total}</span> ·
            禁忌词 <span style={{ color: 'var(--text-primary)' }}>{stats.tabooCards.total}</span> ·
            行动代号{' '}
            <span style={{ color: 'var(--text-primary)' }}>{stats.codenamesWords.total}</span>
          </div>
        </section>
      )}

      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        <div className="mb-4 short-landscape:mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg">
              {roomScope === 'all' && role === 'admin' ? '全站活跃房间' : '我的活跃房间'} (
              {rooms.length})
            </h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              各房主名下房间相互独立，随时重进对局中的聚会房间或解散闲置房间
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {role === 'admin' && (
              <div
                className="inline-flex rounded-xl border p-0.5 text-xs"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <button
                  type="button"
                  onClick={() => setRoomScope('mine')}
                  className="min-h-9 rounded-lg px-3 py-1 transition"
                  style={{
                    background:
                      roomScope === 'mine'
                        ? 'color-mix(in srgb, var(--accent-primary) 18%, transparent)'
                        : 'transparent',
                    color: roomScope === 'mine' ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                >
                  我的房间
                </button>
                <button
                  type="button"
                  onClick={() => setRoomScope('all')}
                  className="min-h-9 rounded-lg px-3 py-1 transition"
                  style={{
                    background:
                      roomScope === 'all'
                        ? 'color-mix(in srgb, var(--accent-primary) 18%, transparent)'
                        : 'transparent',
                    color: roomScope === 'all' ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                >
                  全部房间
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void refreshData()}
              className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm transition active:scale-98"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>刷新列表</span>
            </button>

            <Link
              to="/admin/create"
              className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm transition active:scale-98"
              style={{
                background: 'var(--accent-primary)',
                color: 'var(--text-inverse)'
              }}
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>创建房间</span>
            </Link>
          </div>
        </div>

        {!dataLoaded ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            正在加载活跃房间...
          </div>
        ) : rooms.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-4 py-10 text-center"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
              暂无活跃房间，选择一款游戏即可发起聚会
            </div>
            <Link
              to="/admin/create"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 py-2 text-sm transition active:scale-98"
              style={{
                background: 'var(--accent-primary)',
                color: 'var(--text-inverse)'
              }}
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>去选择游戏</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 fold:grid-cols-2 short-landscape:grid-cols-2">
            {rooms.map((rm) => {
              const isOwn = rm.ownerUserId === user?.id;
              const isConfirming = confirmDeleteId === rm.roomId;
              return (
                <div
                  key={rm.roomId}
                  className="flex flex-col gap-3 xs:flex-row xs:items-center xs:justify-between rounded-2xl border p-3.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-base">{rm.title}</span>
                      {rm.locked && (
                        <Lock
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--accent-gold)' }}
                        />
                      )}
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
                        style={{
                          borderColor:
                            rm.entryPolicy === 'registered'
                              ? 'var(--accent-gold)'
                              : 'var(--border-subtle)',
                          color:
                            rm.entryPolicy === 'registered'
                              ? 'var(--accent-gold)'
                              : 'var(--text-muted)'
                        }}
                      >
                        {rm.entryPolicy === 'registered' && <ShieldCheck className="h-3 w-3" />}
                        {rm.entryPolicy === 'registered' ? '仅注册玩家' : '允许游客'}
                      </span>
                    </div>
                    <div
                      className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>{rm.gameName}</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {rm.onlineCount}/{rm.playerCount} 在线
                      </span>
                      {!isOwn && <span>房主：{rm.ownerName}</span>}
                      <span className="font-mono break-all">/j/{rm.inviteCode}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/room/${rm.roomId}`)}
                      className="min-h-10 short-landscape:min-h-9 rounded-xl px-4 py-1.5 text-xs transition active:scale-95"
                      style={{
                        background: 'var(--accent-primary)',
                        color: 'var(--text-inverse)'
                      }}
                    >
                      进入
                    </button>
                    <button
                      type="button"
                      title={isConfirming ? '再次点击确认解散' : '解散房间'}
                      aria-label={isConfirming ? `确认解散 ${rm.title}` : `解散房间 ${rm.title}`}
                      onClick={() => {
                        if (!isConfirming) {
                          setConfirmDeleteId(rm.roomId);
                          return;
                        }
                        setConfirmDeleteId(null);
                        void deleteRoom(rm.roomId);
                      }}
                      className={`inline-flex items-center justify-center rounded-xl transition active:scale-95 ${
                        isConfirming
                          ? 'min-h-10 short-landscape:min-h-9 px-3 text-xs'
                          : 'h-10 w-10 short-landscape:h-9 short-landscape:w-9 border'
                      }`}
                      style={{
                        borderColor: isConfirming ? 'var(--accent-danger)' : 'var(--border-subtle)',
                        background: isConfirming ? 'var(--accent-danger)' : 'transparent',
                        color: isConfirming ? 'var(--text-on-danger)' : 'var(--accent-danger)'
                      }}
                    >
                      {isConfirming ? <span>确认解散</span> : <Trash2 className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
