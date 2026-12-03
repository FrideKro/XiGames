import { Lock, PlusCircle, RefreshCw, Sparkles, Trash2, Users } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAdminContext } from './AdminLayout';

export function AdminRoomsPage() {
  const navigate = useNavigate();
  const { rooms, stats, dataLoaded, refreshData, deleteRoom } = useAdminContext();

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  return (
    <div className="space-y-5">
      {stats && (
        <section className="cyber-card flex flex-col gap-2 fold:flex-row fold:items-center fold:justify-between rounded-2xl px-4 py-3 text-sm">
          <div className="flex items-center gap-2">
            <Sparkles
              className="h-4 w-4 shrink-0"
              style={{ color: stats.ai.configured ? 'var(--accent-gold)' : 'var(--text-muted)' }}
            />
            <span style={{ color: 'var(--text-muted)' }}>
              AI 服务：
              <strong className="ml-1 break-all" style={{ color: 'var(--text-primary)' }}>
                {stats.ai.configured ? `已连接 (${stats.ai.model})` : '未配置 Key（自动使用内置词库）'}
              </strong>
            </span>
          </div>
          <div style={{ color: 'var(--text-muted)' }}>
            题库沉淀：卧底 <strong style={{ color: 'var(--text-primary)' }}>{stats.wordPairs.total}</strong> · 海龟汤{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{stats.turtleSoups.total}</strong> · 瞎掰王{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{stats.bluffQuestions.total}</strong> · 真心话{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{stats.truthOrDarePrompts.total}</strong>
          </div>
        </section>
      )}

      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg">当前活跃房间 ({rooms.length})</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              随时重进对局中的聚会房间，或解散已结束的房间
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshData()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>刷新列表</span>
            </button>

            <Link
              to="/admin/create"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm transition active:scale-98"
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
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm"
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
          <div className="grid grid-cols-1 gap-3 fold:grid-cols-2">
            {rooms.map((rm) => (
              <div
                key={rm.roomId}
                className="flex flex-col gap-3 xs:flex-row xs:items-center xs:justify-between rounded-2xl border p-3.5"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-base">{rm.title}</span>
                    {rm.locked && <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span>{rm.gameName}</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {rm.onlineCount}/{rm.playerCount} 在线
                    </span>
                    <span className="font-mono break-all">/j/{rm.inviteCode}</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/room/${rm.roomId}`)}
                    className="min-h-9 rounded-xl px-3.5 py-1.5 text-xs"
                    style={{
                      background: 'var(--accent-primary)',
                      color: 'var(--text-inverse)'
                    }}
                  >
                    进入
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteRoom(rm.roomId)}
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
  );
}
