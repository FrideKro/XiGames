import type {
  GameId,
  GameRecordDetail,
  GameRecordSummary,
  RecordStatsData,
  StatsPeriod
} from '@xigames/shared';
import {
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  History,
  Link2,
  RefreshCw,
  Share2,
  Trash2,
  Trophy,
  Users
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CopyFallbackModal } from '../../components/CopyFallbackModal';
import { ModalSheet } from '../../components/ModalSheet';
import { ShareReportModal } from '../../components/ShareReportModal';
import { StatsBoardSection } from '../../components/StatsBoardSection';
import { useAdminContext } from './AdminLayout';
import { api } from '../../lib/api';
import {
  avatarMapFromCache,
  diffAvatarVersions,
  loadAvatarCache,
  putAvatar,
  saveAvatarCache
} from '../../lib/avatarCache';
import { copyTextToClipboard } from '../../lib/clipboard';
import { formatRecordWechatReport, formatStatsWechatReport } from '../../lib/shareReport';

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

  const [viewTab, setViewTab] = useState<'records' | 'stats'>('records');
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [gameFilter, setGameFilter] = useState<GameId | 'all'>('all');
  const [page, setPage] = useState(0);
  const [records, setRecords] = useState<GameRecordSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statsPeriod, setStatsPeriod] = useState<StatsPeriod>('today');
  const [statsData, setStatsData] = useState<RecordStatsData | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [avatarImages, setAvatarImages] = useState<Map<string, string>>(new Map());

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sharingRecordId, setSharingRecordId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [fallbackCopy, setFallbackCopy] = useState<{ title: string; text: string } | null>(null);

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

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    setError('');
    try {
      const res = await api.getRecordStats({
        period: statsPeriod,
        scope: role === 'admin' ? scope : 'mine'
      });
      setStatsData(res);

      const playersForAvatar = res.leaderboard.map((p) => ({
        id: p.userId,
        avatarVersion: p.avatarVersion ?? 0
      }));
      let cache = loadAvatarCache();
      setAvatarImages(avatarMapFromCache(playersForAvatar, cache));
      const need = diffAvatarVersions(playersForAvatar, cache);
      if (need.length > 0) {
        const batch = await api.getUserAvatars(need.map((n) => n.id));
        for (const [uid, info] of Object.entries(batch.avatars)) {
          cache = putAvatar(cache, uid, info.version, info.data);
        }
        saveAvatarCache(cache);
        setAvatarImages(avatarMapFromCache(playersForAvatar, cache));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '计算战绩看板失败');
    } finally {
      setStatsLoading(false);
    }
  }, [role, scope, statsPeriod]);

  useEffect(() => {
    if (viewTab === 'records') {
      void loadRecords();
    } else {
      void loadStats();
    }
  }, [loadRecords, loadStats, viewTab]);

  const copyWithFeedback = async (key: string, title: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } else {
      setFallbackCopy({ title, text });
    }
  };

  const handleShareSingleRecord = async (rec: GameRecordDetail) => {
    if (sharingRecordId) return;
    setSharingRecordId(rec.id);
    try {
      const res = await api.createShare({
        title: `${rec.gameName} · ${rec.roomTitle}`,
        recordId: rec.id,
        expiryMode: '7d'
      });
      const url =
        typeof window !== 'undefined'
          ? `${window.location.origin}/s/${res.share.code}`
          : `/s/${res.share.code}`;
      await copyWithFeedback(`share-${rec.id}`, '复制单局分享链接', url);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成单局分享链接失败');
    } finally {
      setSharingRecordId(null);
    }
  };

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => {
      setConfirmDeleteId(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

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
    <div className="space-y-4 short-landscape:space-y-3">
      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        <div className="mb-4 short-landscape:mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg">游戏记录 ({total})</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {role === 'admin' && scope === 'all'
                ? '正在查看全站所有房间已结算的对局汇总记录'
                : '展示你创建或作为已登录玩家参与的每局对局结果'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl border p-0.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <button
                type="button"
                onClick={() => setViewTab('records')}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 py-1 transition"
                style={{
                  background:
                    viewTab === 'records'
                      ? 'color-mix(in srgb, var(--accent-primary) 18%, transparent)'
                      : 'transparent',
                  color: viewTab === 'records' ? 'var(--accent-primary)' : 'var(--text-muted)'
                }}
              >
                <History className="h-3.5 w-3.5" />
                <span>对局流水</span>
              </button>
              <button
                type="button"
                onClick={() => setViewTab('stats')}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 py-1 transition"
                style={{
                  background:
                    viewTab === 'stats'
                      ? 'color-mix(in srgb, var(--accent-primary) 18%, transparent)'
                      : 'transparent',
                  color: viewTab === 'stats' ? 'var(--accent-primary)' : 'var(--text-muted)'
                }}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>战绩看板</span>
              </button>
            </div>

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
                  className="min-h-9 rounded-lg px-3 py-1 transition"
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
                  className="min-h-9 rounded-lg px-3 py-1 transition"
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

            {viewTab === 'stats' && statsData && (
              <button
                type="button"
                onClick={() =>
                  void copyWithFeedback(
                    'stats-wechat',
                    '复制战绩群报',
                    formatStatsWechatReport(statsData)
                  )
                }
                className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm transition active:scale-98"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                {copiedKey === 'stats-wechat' ? (
                  <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                ) : (
                  <Copy className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                )}
                <span>{copiedKey === 'stats-wechat' ? '已复制群报' : '复制群报'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm transition active:scale-98"
              style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
            >
              <Share2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>分享战报</span>
            </button>

            <button
              type="button"
              onClick={() => void (viewTab === 'records' ? loadRecords() : loadStats())}
              className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm transition active:scale-98"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>刷新</span>
            </button>
          </div>
        </div>

        {viewTab === 'stats' ? (
          <>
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
            <StatsBoardSection
              stats={statsData}
              loading={statsLoading}
              period={statsPeriod}
              onChangePeriod={setStatsPeriod}
              avatarImages={avatarImages}
            />
          </>
        ) : (
          <>
            {/* 游戏类型筛选 */}
            <div className="mb-4 short-landscape:mb-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
              <button
                type="button"
                onClick={() => {
                  setGameFilter('all');
                  setPage(0);
                }}
                className="inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 py-1 text-xs transition active:scale-95"
                style={{
                  borderColor:
                    gameFilter === 'all' ? 'var(--accent-primary)' : 'var(--border-subtle)',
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
                    className="inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 py-1 text-xs transition active:scale-95"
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
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-xs"
                            style={{
                              background:
                                'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                              color: 'var(--accent-primary)'
                            }}
                          >
                            {rec.gameName}
                          </span>
                          <span className="truncate text-base">{rec.roomTitle}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                          <span
                            className="inline-flex items-center gap-1"
                            style={{ color: 'var(--accent-gold)' }}
                          >
                            <Trophy className="h-3.5 w-3.5 shrink-0" />
                            {rec.winnerSummary}
                          </span>
                          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {rec.topicSummary}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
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
                            color:
                              p.isWinner === true ? 'var(--accent-gold)' : 'var(--text-primary)'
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
              <div
                className="mt-4 flex items-center justify-between text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>
                  第 {page + 1} / {totalPages} 页 · 共 {total} 条
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1 rounded-xl border px-3 py-1.5 transition active:scale-95 disabled:opacity-40"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>上一页</span>
                  </button>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1 rounded-xl border px-3 py-1.5 transition active:scale-95 disabled:opacity-40"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <span>下一页</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* 对局详情弹窗 */}
      <ModalSheet
        open={Boolean(detail || detailLoading)}
        onClose={() => {
          if (!detailLoading && !deleting) {
            setDetail(null);
            setConfirmDeleteId(null);
          }
        }}
        disableBackdropClose={detailLoading || deleting}
        maxWidthClass="sm:max-w-2xl short-landscape:max-w-2xl"
        title={detailLoading || !detail ? '对局详情' : undefined}
        closeLabel="关闭详情"
        headerSlot={
          detail && !detailLoading ? (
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
              <h2 className="mt-1 truncate text-lg">{detail.roomTitle}</h2>
              <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                {formatTime(detail.startedAt)} ~ {formatTime(detail.endedAt)} · 用时{' '}
                {formatDuration(detail.durationSec)}
              </div>
            </div>
          ) : undefined
        }
      >
        {detailLoading || !detail ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            正在读取对局详情...
          </div>
        ) : (
          <div className="space-y-4">
            <div
              className="rounded-2xl border p-3.5 space-y-2"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div
                className="flex items-center gap-1.5 text-base"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Trophy className="h-4 w-4 shrink-0" />
                <span>{detail.winnerSummary}</span>
              </div>
              <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                {detail.topicSummary}
              </div>
              <RecordResultSnippet detail={detail} />
            </div>

            <div>
              <div
                className="mb-2 text-xs uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                参与玩家明细 ({detail.players.length})
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 short-landscape:grid-cols-2">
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
                              style={{
                                background: 'var(--bg-surface)',
                                color: 'var(--text-muted)'
                              }}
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

            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyWithFeedback(
                      `rec-wechat-${detail.id}`,
                      '复制单局微信战报',
                      formatRecordWechatReport(detail)
                    )
                  }
                  className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs transition active:scale-95"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  {copiedKey === `rec-wechat-${detail.id}` ? (
                    <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                  )}
                  <span>
                    {copiedKey === `rec-wechat-${detail.id}` ? '已复制微信战报' : '复制微信战报'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={sharingRecordId === detail.id}
                  onClick={() => void handleShareSingleRecord(detail)}
                  className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs transition active:scale-95 disabled:opacity-60"
                  style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
                >
                  {copiedKey === `share-${detail.id}` ? (
                    <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  )}
                  <span>
                    {sharingRecordId === detail.id
                      ? '生成中...'
                      : copiedKey === `share-${detail.id}`
                        ? '已复制分享链'
                        : '生成单局分享链'}
                  </span>
                </button>
              </div>

              {role === 'admin' && (
                <div>
                  {confirmDeleteId !== detail.id ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(detail.id)}
                      className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs transition active:scale-95"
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
                      className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs transition active:scale-95 disabled:opacity-60"
                      style={{
                        background: 'var(--accent-danger)',
                        color: 'var(--text-on-danger)'
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{deleting ? '删除中...' : '确认永久删除'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </ModalSheet>

      <ShareReportModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        defaultPeriod={statsPeriod}
        scope={role === 'admin' ? scope : 'mine'}
      />

      <CopyFallbackModal
        text={fallbackCopy?.text ?? null}
        title={fallbackCopy?.title}
        onClose={() => setFallbackCopy(null)}
      />
    </div>
  );
}

export function RecordResultSnippet({ detail }: { detail: GameRecordDetail }) {
  const r = detail.result;

  if (detail.gameId === 'undercover') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        <div>
          平民词：
          <span style={{ color: 'var(--text-primary)' }}>{String(r.civilianWord ?? '')}</span> ·
          卧底词：
          <span style={{ color: 'var(--text-primary)' }}>{String(r.undercoverWord ?? '')}</span> ·
          共 {String(r.rounds ?? 1)} 轮
        </div>
      </div>
    );
  }

  if (detail.gameId === 'one-night-werewolf') {
    const eliminated = Array.isArray(r.eliminatedNames)
      ? (r.eliminatedNames as unknown[]).map(String)
      : [];
    const highlights = Array.isArray(r.nightHighlights)
      ? (r.nightHighlights as unknown[]).map(String)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        <div>
          换牌次数：{String(r.swapCount ?? 0)} 次 · 出局：
          <span style={{ color: 'var(--text-primary)' }}>
            {eliminated.length > 0 ? eliminated.join('、') : '无人出局'}
          </span>
        </div>
        {highlights.length > 0 && (
          <div className="space-y-0.5 pt-0.5">
            {highlights.slice(0, 4).map((line, idx) => (
              <div key={idx} className="truncate">
                • {line}
              </div>
            ))}
          </div>
        )}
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

  if (detail.gameId === 'taboo-head') {
    const cardsSummary = Array.isArray(r.cardsSummary)
      ? (r.cardsSummary as Array<{ playerName?: string; cards?: string[]; score?: number }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        {cardsSummary.slice(0, 6).map((item, idx) => (
          <div key={idx} className="truncate">
            {item.playerName}（{String(item.score ?? 0)}分）：
            {(item.cards ?? []).join(' / ') || '无'}
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'codenames') {
    const clueSummary = Array.isArray(r.clueSummary)
      ? (r.clueSummary as Array<{
          round?: number;
          team?: string;
          word?: string;
          count?: number;
          unlimited?: boolean;
          guesses?: Array<{ word?: string }>;
        }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        <div>
          主题：{typeof r.themeLabel === 'string' ? r.themeLabel : '任意主题'} · 杀手词：
          {typeof r.assassinWord === 'string' && r.assassinWord ? r.assassinWord : '未知'}
        </div>
        {clueSummary.slice(0, 4).map((item, idx) => (
          <div key={idx} className="truncate">
            第{String(item.round ?? idx + 1)}轮 {item.team === 'red' ? '红队' : '蓝队'}「{item.word}
            ·{item.unlimited ? '∞' : String(item.count ?? 0)}」→{' '}
            {(item.guesses ?? []).map((g) => g.word).join('、') || '未翻牌'}
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'fake-artist') {
    const fakeGuess =
      r.fakeGuess && typeof r.fakeGuess === 'object'
        ? (r.fakeGuess as { guess?: string; correct?: boolean })
        : null;
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        <div>
          主题：{typeof r.secretWord === 'string' ? r.secretWord : '未知'}（
          {typeof r.category === 'string' ? r.category : '未知大类'}） · 卧底：
          {typeof r.fakePlayerName === 'string' ? r.fakePlayerName : '未知'} · 共{' '}
          {String(r.strokeCount ?? 0)} 笔
        </div>
        {fakeGuess?.guess && (
          <div>
            卧底反猜：「{fakeGuess.guess}」（{fakeGuess.correct ? '命中' : '未中'}）
          </div>
        )}
      </div>
    );
  }

  if (detail.gameId === 'draw-chain') {
    const highlights = Array.isArray(r.chainHighlights)
      ? (r.chainHighlights as Array<{
          chainId?: string;
          ownerName?: string;
          startText?: string;
          endText?: string;
        }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          主题：{typeof r.themeLabel === 'string' ? r.themeLabel : '综合脑洞'} · 共{' '}
          {String(r.totalSteps ?? 0)} 步 · 累计 {String(r.totalLikes ?? 0)} 个赞
        </div>
        {highlights.slice(0, 4).map((item, idx) => (
          <div key={item.chainId ?? idx} className="truncate">
            {item.ownerName ?? `链${idx + 1}`}：「{item.startText ?? ''}」→「
            {item.endText ?? ''}」
          </div>
        ))}
      </div>
    );
  }

  return null;
}
