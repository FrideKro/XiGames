import type {
  GameId,
  GameRecordDetail,
  GameRecordSummary,
  PartySessionReport,
  PartySessionSummaryItem,
  PartySummaryResult,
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
import { useCallback, useEffect, useRef, useState } from 'react';
import { CopyFallbackModal } from '../../components/CopyFallbackModal';
import { RecordResultSnippet } from '../../components/RecordResultSnippet';
import { ModalSheet } from '../../components/ModalSheet';
import { ShareReportModal } from '../../components/ShareReportModal';
import { StatsBoardSection } from '../../components/StatsBoardSection';
import { PartyReportSection } from '../../components/PartyReportSection';
import { downloadPartyPoster } from '../../lib/partyPoster';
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

  const [viewTab, setViewTab] = useState<'records' | 'stats' | 'party'>('records');
  const [partySessions, setPartySessions] = useState<PartySessionSummaryItem[]>([]);
  const [partyLoading, setPartyLoading] = useState(false);
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null);
  const [partyReport, setPartyReport] = useState<PartySessionReport | null>(null);
  const [partyReportLoading, setPartyReportLoading] = useState(false);
  const [partyAiSummary, setPartyAiSummary] = useState<PartySummaryResult | null>(null);
  const [partyAiSummarizing, setPartyAiSummarizing] = useState(false);
  const [sharingPartySession, setSharingPartySession] = useState<{
    id: string;
    title: string;
  } | null>(null);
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

  const recordsAbortRef = useRef<AbortController | null>(null);
  const statsAbortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      recordsAbortRef.current?.abort();
      statsAbortRef.current?.abort();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const loadPartySessions = useCallback(async () => {
    setPartyLoading(true);
    setError('');
    try {
      const res = await api.listPartySessions({
        scope: role === 'admin' ? scope : 'mine',
        limit: 20
      });
      setPartySessions(res.sessions);
      setSelectedPartyId((prev) => {
        if (prev && res.sessions.some((s) => s.id === prev)) return prev;
        return res.sessions[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载聚会战报失败');
    } finally {
      setPartyLoading(false);
    }
  }, [role, scope]);

  useEffect(() => {
    if (viewTab === 'party') {
      void loadPartySessions();
    }
  }, [viewTab, loadPartySessions]);

  useEffect(() => {
    if (viewTab !== 'party' || !selectedPartyId) {
      setPartyReport(null);
      return;
    }
    let cancelled = false;
    setPartyReportLoading(true);
    setPartyAiSummary(null);
    void api
      .getPartySessionReport(selectedPartyId)
      .then((res) => {
        if (!cancelled) setPartyReport(res.report);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '加载场次详情失败');
      })
      .finally(() => {
        if (!cancelled) setPartyReportLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewTab, selectedPartyId]);

  const loadRecords = useCallback(async () => {
    recordsAbortRef.current?.abort();
    const controller = new AbortController();
    recordsAbortRef.current = controller;
    setLoading(true);
    setError('');
    try {
      const res = await api.listRecords(
        {
          gameId: gameFilter === 'all' ? undefined : gameFilter,
          scope: role === 'admin' ? scope : 'mine',
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setRecords(res.records);
      setTotal(res.total);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : '读取游戏记录失败');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [gameFilter, page, role, scope]);

  const loadStats = useCallback(async () => {
    statsAbortRef.current?.abort();
    const controller = new AbortController();
    statsAbortRef.current = controller;
    setStatsLoading(true);
    setError('');
    try {
      const res = await api.getRecordStats(
        {
          period: statsPeriod,
          scope: role === 'admin' ? scope : 'mine'
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setStatsData(res);

      const playersForAvatar = res.leaderboard.map((p) => ({
        id: p.userId,
        avatarVersion: p.avatarVersion ?? 0
      }));
      let cache = loadAvatarCache();
      setAvatarImages(avatarMapFromCache(playersForAvatar, cache));
      const need = diffAvatarVersions(playersForAvatar, cache);
      if (need.length > 0) {
        const needIds = need.map((n) => n.id);
        for (let i = 0; i < needIds.length; i += 50) {
          const chunk = needIds.slice(i, i + 50);
          const batch = await api.getUserAvatars(chunk);
          if (controller.signal.aborted) return;
          for (const [uid, info] of Object.entries(batch.avatars)) {
            cache = putAvatar(cache, uid, info.version, info.data);
          }
        }
        saveAvatarCache(cache);
        setAvatarImages(avatarMapFromCache(playersForAvatar, cache));
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : '计算战绩看板失败');
    } finally {
      if (!controller.signal.aborted) {
        setStatsLoading(false);
      }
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
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      setCopiedKey(key);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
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
      if (page > 0 && records.length === 1) {
        // 页码变化会触发重新加载，避免请求已不存在的末页
        setPage(page - 1);
      } else {
        await loadRecords();
      }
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
          <h1 className="text-lg">游戏记录 ({total})</h1>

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
              <button
                type="button"
                onClick={() => setViewTab('party')}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 py-1 transition"
                style={{
                  background:
                    viewTab === 'party'
                      ? 'color-mix(in srgb, var(--accent-primary) 18%, transparent)'
                      : 'transparent',
                  color: viewTab === 'party' ? 'var(--accent-primary)' : 'var(--text-muted)'
                }}
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>聚会战报</span>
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
              onClick={() =>
                void (viewTab === 'records'
                  ? loadRecords()
                  : viewTab === 'stats'
                    ? loadStats()
                    : loadPartySessions())
              }
              className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm transition active:scale-98"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>刷新</span>
            </button>
          </div>
        </div>

        {viewTab === 'party' ? (
          <PartyReportSection
            sessions={partySessions}
            loading={partyLoading}
            selectedId={selectedPartyId}
            report={partyReport}
            reportLoading={partyReportLoading}
            aiSummary={partyAiSummary}
            aiSummarizing={partyAiSummarizing}
            onSelectSession={setSelectedPartyId}
            onShareSession={(sessionId) => {
              const target = partySessions.find((s) => s.id === sessionId);
              setSharingPartySession({ id: sessionId, title: target?.title ?? '今晚聚会' });
              setShareModalOpen(true);
            }}
            onGenerateAiSummary={(sessionId) => {
              setPartyAiSummarizing(true);
              setError('');
              void api
                .generatePartySessionSummary(sessionId)
                .then((res) => setPartyAiSummary(res.summary))
                .catch((err) => setError(err instanceof Error ? err.message : '生成 AI 总结失败'))
                .finally(() => setPartyAiSummarizing(false));
            }}
            onExportPoster={(rep, summary) => {
              downloadPartyPoster({
                title: rep.title,
                roomTitle: rep.roomTitle,
                playerCount: rep.playerCount,
                matchCount: rep.matchCount,
                sessionDurationSec: rep.sessionDurationSec,
                totalPlayDurationSec: rep.totalPlayDurationSec,
                awards: rep.awards,
                summary
              });
            }}
          />
        ) : viewTab === 'stats' ? (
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
        onClose={() => {
          setShareModalOpen(false);
          setSharingPartySession(null);
        }}
        defaultPeriod={statsPeriod}
        scope={role === 'admin' ? scope : 'mine'}
        partySessionId={sharingPartySession?.id ?? null}
        partySessionTitle={sharingPartySession?.title ?? null}
      />

      <CopyFallbackModal
        text={fallbackCopy?.text ?? null}
        title={fallbackCopy?.title}
        onClose={() => setFallbackCopy(null)}
      />
    </div>
  );
}
