import type { GameId, GameRecordDetail, GameRecordSummary } from '@xigames/shared';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  RefreshCw,
  Trash2,
  Trophy,
  Users,
  X
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdminContext } from './AdminLayout';
import { api } from '../../lib/api';

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}秒`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${min}分${rem}秒` : `${min}分钟`;
}

const PAGE_SIZE = 12;

export function GameRecordsPage() {
  const { role, games } = useAdminContext();

  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [gameFilter, setGameFilter] = useState<GameId | 'all'>('all');
  const [page, setPage] = useState(0);
  const [records, setRecords] = useState<GameRecordSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detail, setDetail] = useState<GameRecordDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listRecords({
        gameId: gameFilter === 'all' ? undefined : gameFilter,
        scope: role === 'admin' ? scope : 'mine',
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE
      });
      setRecords(res.records);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取游戏记录失败');
    } finally {
      setLoading(false);
    }
  }, [gameFilter, page, role, scope]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const openDetail = async (recordId: string) => {
    setDetailLoading(true);
    setConfirmDeleteId(null);
    try {
      const res = await api.getRecordDetail(recordId);
      setDetail(res.record);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取对局详情失败');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.deleteRecord(recordId);
      setDetail(null);
      setConfirmDeleteId(null);
      await loadRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除记录失败');
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg">游戏记录 ({total})</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {role === 'admin' && scope === 'all'
                ? '正在查看全站所有房间已结算的对局汇总记录'
                : '展示你创建或作为已登录玩家参与的每局对局结果'}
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
                  onClick={() => {
                    setScope('mine');
                    setPage(0);
                  }}
                  className="rounded-lg px-2.5 py-1 transition"
                  style={{
                    background:
                      scope === 'mine'
                        ? 'color-mix(in srgb, var(--accent-primary) 18%, transparent)'
                        : 'transparent',
                    color: scope === 'mine' ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                >
                  我的对局
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('all');
                    setPage(0);
                  }}
                  className="rounded-lg px-2.5 py-1 transition"
                  style={{
                    background:
                      scope === 'all'
                        ? 'color-mix(in srgb, var(--accent-primary) 18%, transparent)'
                        : 'transparent',
                    color: scope === 'all' ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                >
                  全站记录
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void loadRecords()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>刷新</span>
            </button>
          </div>
        </div>

        {/* 游戏类型筛选 */}
        <div className="mb-4 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setGameFilter('all');
              setPage(0);
            }}
            className="rounded-full border px-3 py-1 text-xs transition"
            style={{
              borderColor: gameFilter === 'all' ? 'var(--accent-primary)' : 'var(--border-subtle)',
              background:
                gameFilter === 'all'
                  ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))'
                  : 'var(--bg-elevated)',
              color: gameFilter === 'all' ? 'var(--accent-primary)' : 'var(--text-muted)'
            }}
          >
            全部游戏
          </button>
          {games.map((g) => {
            const active = gameFilter === g.meta.id;
            return (
              <button
                key={g.meta.id}
                type="button"
                onClick={() => {
                  setGameFilter(g.meta.id);
                  setPage(0);
                }}
                className="rounded-full border px-3 py-1 text-xs transition"
                style={{
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: active
                    ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))'
                    : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)'
                }}
              >
                {g.meta.name}
              </button>
            );
          })}
        </div>

        {error && (
          <div
            className="mb-4 rounded-xl border px-3.5 py-2.5 text-sm"
            style={{
              borderColor: 'var(--accent-danger)',
              color: 'var(--accent-danger)',
              background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
            }}
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            正在加载对局记录...
          </div>
        ) : records.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-12 text-center"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <History className="h-8 w-8" style={{ color: 'var(--text-muted)' }} />
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              暂无符合条件的游戏记录，完成一局游戏后会自动生成汇总
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {records.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => void openDetail(rec.id)}
                className="w-full rounded-2xl border p-3.5 sm:p-4 text-left transition hover:opacity-95"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-xs"
                        style={{
                          background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                          color: 'var(--accent-primary)'
                        }}
                      >
                        {rec.gameName}
                      </span>
                      <span className="truncate text-base">{rec.roomTitle}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span className="inline-flex items-center gap-1" style={{ color: 'var(--accent-gold)' }}>
                        <Trophy className="h-3.5 w-3.5 shrink-0" />
                        {rec.winnerSummary}
                      </span>
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {rec.topicSummary}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {rec.playerCount}人
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDuration(rec.durationSec)}
                    </span>
                    <span>{formatTime(rec.endedAt)}</span>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {rec.players.map((p) => (
                    <span
                      key={p.playerSeatId}
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs"
                      style={{
                        borderColor:
                          p.isWinner === true ? 'var(--accent-gold)' : 'var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        color: p.isWinner === true ? 'var(--accent-gold)' : 'var(--text-primary)'
                      }}
                    >
                      <span>{p.avatar}</span>
                      <span>{p.nickname}</span>
                      {p.roleLabel && (
                        <span style={{ color: 'var(--text-muted)' }}>· {p.roleLabel}</span>
                      )}
                      {p.score !== null && (
                        <span style={{ color: 'var(--accent-primary)' }}>{p.score}分</span>
                      )}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        )}

        {total > PAGE_SIZE && (
          <div className="mt-4 flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>
              第 {page + 1} / {totalPages} 页 · 共 {total} 条
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 disabled:opacity-40"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>上一页</span>
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 disabled:opacity-40"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <span>下一页</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 对局详情弹窗 */}
      {(detail || detailLoading) && (
        <div
          onClick={() => {
            if (!detailLoading) {
              setDetail(null);
              setConfirmDeleteId(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 xs:p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cyber-card-glow w-full max-w-lg sm:max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto thin-scrollbar rounded-3xl p-4 xs:p-5 sm:p-6"
          >
            {detailLoading || !detail ? (
              <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                正在读取对局详情...
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-xs"
                        style={{
                          background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                          color: 'var(--accent-primary)'
                        }}
                      >
                        {detail.gameName}
                      </span>
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        房主：{detail.ownerName}
                      </span>
                    </div>
                    <h2 className="mt-1 text-lg">{detail.roomTitle}</h2>
                    <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {formatTime(detail.startedAt)} ~ {formatTime(detail.endedAt)} · 用时{' '}
                      {formatDuration(detail.durationSec)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(null)}
                    aria-label="关闭详情"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div
                  className="rounded-2xl border p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <div className="flex items-center gap-1.5 text-base" style={{ color: 'var(--accent-gold)' }}>
                    <Trophy className="h-4 w-4 shrink-0" />
                    <span>{detail.winnerSummary}</span>
                  </div>
                  <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    {detail.topicSummary}
                  </div>
                  <RecordResultSnippet detail={detail} />
                </div>

                <div>
                  <div className="mb-2 text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    参与玩家明细 ({detail.players.length})
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {detail.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
                        style={{
                          borderColor:
                            p.isWinner === true ? 'var(--accent-gold)' : 'var(--border-subtle)',
                          background: 'var(--bg-elevated)'
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="text-xl">{p.avatar}</span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm">
                              <span className="truncate">{p.nickname}</span>
                              {p.isGuest && (
                                <span
                                  className="rounded px-1.5 py-0.5 text-xs"
                                  style={{ background: 'var(--bg-surface)', color: 'var(--text-muted)' }}
                                >
                                  游客
                                </span>
                              )}
                            </div>
                            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                              {p.roleLabel || '参与者'}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right text-xs">
                          {p.score !== null && (
                            <div style={{ color: 'var(--accent-primary)' }}>{p.score} 分</div>
                          )}
                          {p.isWinner === true && (
                            <div style={{ color: 'var(--accent-gold)' }}>胜出</div>
                          )}
                          {p.isWinner === false && (
                            <div style={{ color: 'var(--text-muted)' }}>败北</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {role === 'admin' && (
                  <div className="flex justify-end border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
                    {confirmDeleteId !== detail.id ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(detail.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--accent-danger)'
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>删除该条记录</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => void handleDeleteRecord(detail.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs disabled:opacity-60"
                        style={{
                          background: 'var(--accent-danger)',
                          color: '#fff'
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{deleting ? '删除中...' : '确认永久删除'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function RecordResultSnippet({ detail }: { detail: GameRecordDetail }) {
  const r = detail.result;

  if (detail.gameId === 'undercover') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        <div>
          平民词：<span style={{ color: 'var(--text-primary)' }}>{String(r.civilianWord ?? '')}</span> ·
          卧底词：<span style={{ color: 'var(--text-primary)' }}>{String(r.undercoverWord ?? '')}</span> ·
          共 {String(r.rounds ?? 1)} 轮
        </div>
      </div>
    );
  }

  if (detail.gameId === 'turtle-soup') {
    return (
      <div className="space-y-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.surface === 'string' && (
          <div>
            汤面：<span style={{ color: 'var(--text-primary)' }}>{r.surface}</span>
          </div>
        )}
        {typeof r.truth === 'string' && (
          <div>
            汤底：<span style={{ color: 'var(--text-primary)' }}>{r.truth}</span>
          </div>
        )}
        <div>
          提问 {String(r.qaCount ?? 0)} 次 · 猜底 {String(r.guessCount ?? 0)} 次
        </div>
      </div>
    );
  }

  if (detail.gameId === 'bluff' && Array.isArray(r.questions)) {
    const items = r.questions as Array<{
      round?: number;
      promptTitle?: string;
      question?: string;
      realAnswer?: string;
    }>;
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {items.slice(0, 6).map((q, idx) => (
          <div key={idx}>
            第{q.round ?? idx + 1}轮《{q.promptTitle}》— 真相：{q.realAnswer}
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'number-bomb') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          数字区间 {String(r.initialMin ?? 1)}~{String(r.initialMax ?? 100)} · 炸弹{' '}
          <span style={{ color: 'var(--accent-danger)' }}>{String(r.secretBomb ?? '')}</span> · 共猜{' '}
          {String(r.guessCount ?? 0)} 次
        </div>
        {typeof r.punishment === 'string' && r.punishment && <div>惩罚：{r.punishment}</div>}
      </div>
    );
  }

  if (detail.gameId === 'truth-or-dare' && Array.isArray(r.items)) {
    const items = r.items as Array<{ choice?: string; text?: string; status?: string }>;
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {items.slice(0, 5).map((item, idx) => (
          <div key={idx} className="truncate">
            [{item.choice === 'dare' ? '大冒险' : '真心话'}] {item.text}
          </div>
        ))}
      </div>
    );
  }

  return null;
}
