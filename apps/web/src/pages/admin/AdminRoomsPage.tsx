import { KeyRound, Lock, PlusCircle, RefreshCw, ShieldCheck, Trash2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { EmptyTabletopIllustration } from '../../components/GameIcons';
import { Button, SegmentedTabs } from '../../components/ui';
import { useAdminContext } from './AdminLayout';

export function AdminRoomsPage() {
  const navigate = useNavigate();
  const {
    user,
    role,
    rooms,
    roomScope,
    setRoomScope,
    dataLoaded,
    dataError,
    refreshData,
    deleteRoom
  } = useAdminContext();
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
      <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        <div className="mb-4 short-landscape:mb-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg">
            {roomScope === 'all' && role === 'admin' ? '全站活跃房间' : '我的活跃房间'} (
            {rooms.length})
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            {role === 'admin' && (
              <SegmentedTabs
                ariaLabel="房间范围筛选"
                value={roomScope}
                onChange={setRoomScope}
                options={[
                  { value: 'mine', label: '我的房间' },
                  { value: 'all', label: '全部房间' }
                ]}
              />
            )}

            <Button variant="secondary" size="md" onClick={() => void refreshData()}>
              <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>刷新列表</span>
            </Button>

            <Link
              to="/admin/create"
              className="btn-tavern btn-tavern-primary min-h-11 short-landscape:min-h-9 rounded-xl px-4 py-1.5 text-sm"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>创建房间</span>
            </Link>
          </div>
        </div>

        {dataError && (
          <div
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
            style={{
              borderColor: 'var(--accent-danger)',
              color: 'var(--accent-danger)',
              background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
            }}
          >
            <span>{dataError}</span>
            <button type="button" onClick={() => void refreshData()} className="underline">
              重试
            </button>
          </div>
        )}

        {!dataLoaded ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            正在加载活跃房间...
          </div>
        ) : rooms.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-4 py-10 text-center"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <EmptyTabletopIllustration variant="rooms" className="h-24 w-36" />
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
                      {rm.hasPassword && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
                          style={{
                            borderColor: 'var(--accent-primary)',
                            color: 'var(--accent-primary)'
                          }}
                        >
                          <KeyRound className="h-3 w-3" />
                          密码保护
                        </span>
                      )}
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
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => navigate(`/room/${rm.roomId}`)}
                      className="min-h-10 short-landscape:min-h-9 px-4 text-xs"
                    >
                      进入
                    </Button>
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
                      className={`btn-tavern rounded-xl ${
                        isConfirming
                          ? 'btn-tavern-danger min-h-10 short-landscape:min-h-9 px-3 text-xs'
                          : 'btn-tavern-secondary h-10 w-10 short-landscape:h-9 short-landscape:w-9 p-0'
                      }`}
                      style={isConfirming ? undefined : { color: 'var(--accent-danger)' }}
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
