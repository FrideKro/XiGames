import type { PublicSharePayload } from '@xigames/shared';
import { Check, Clock, Copy, Download, Share2, ShieldAlert, Trophy, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { BrandLogo } from '../components/BrandLogo';
import { CopyFallbackModal } from '../components/CopyFallbackModal';
import { RecordResultSnippet } from '../components/RecordResultSnippet';
import { StatsBoardSection } from '../components/StatsBoardSection';
import { UserAvatar } from '../components/UserAvatar';
import { Badge, Button } from '../components/ui';
import { useTransientFlag } from '../hooks/useTransientFlag';
import { api } from '../lib/api';
import { canUseNativeShare, copyTextToClipboard, shareNative } from '../lib/clipboard';
import { triggerHaptic } from '../lib/haptics';
import { downloadPartyPoster } from '../lib/partyPoster';
import {
  formatRecordWechatReport,
  formatStatsWechatReport,
  getPeriodLabel
} from '../lib/shareReport';
import { useSyncAvatars } from '../stores/avatarStore';
import { useSiteStore } from '../stores/siteStore';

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

export function ShareLandingPage() {
  const { code = '' } = useParams<{ code: string }>();
  const [payload, setPayload] = useState<PublicSharePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, triggerCopied] = useTransientFlag();
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const siteInitialized = useSiteStore((s) => s.initialized);
  const hideSite = useSiteStore((s) => s.hideSite);
  const authenticated = useSiteStore((s) => s.authenticated);
  const stealthActive = !siteInitialized || (hideSite && !authenticated);

  const shareAvatarUsers = useMemo(() => {
    const list: Array<{ id?: string | null; avatarVersion?: number }> = [];
    if (!payload) return list;
    if (payload.partyReport) {
      for (const p of payload.partyReport.participants ?? []) {
        if (!p.isGuest && p.userId) list.push({ id: p.userId, avatarVersion: p.avatarVersion });
      }
      for (const a of payload.partyReport.awards ?? []) {
        for (const h of a.holders) {
          if (!h.isGuest && h.userId) list.push({ id: h.userId, avatarVersion: h.avatarVersion });
        }
      }
    }
    if (payload.record) {
      for (const p of payload.record.players) {
        if (!p.isGuest && p.userId) list.push({ id: p.userId, avatarVersion: p.avatarVersion });
      }
    }
    if (payload.stats) {
      for (const p of payload.stats.leaderboard) {
        list.push({ id: p.userId, avatarVersion: p.avatarVersion });
      }
      for (const a of payload.stats.achievements) {
        for (const h of a.holders) {
          list.push({ id: h.userId, avatarVersion: h.avatarVersion });
        }
      }
    }
    if (payload.records) {
      for (const r of payload.records) {
        for (const p of r.players) {
          if (!p.isGuest && p.userId) list.push({ id: p.userId, avatarVersion: p.avatarVersion });
        }
      }
    }
    return list;
  }, [payload]);

  const shareAvatarFetcher = useCallback(
    (ids: string[]) => api.getPublicShareAvatars(code, ids),
    [code]
  );
  useSyncAvatars(code ? shareAvatarUsers : [], shareAvatarFetcher);

  useEffect(() => {
    if (!code) {
      setError('分享链接无效');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    void api
      .getPublicShare(code)
      .then((res) => {
        if (active) setPayload(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : '分享链接无效或已过期');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  const nativeShareAvailable = canUseNativeShare();

  const handleCopyReport = async () => {
    if (!payload) return;
    const shareUrl = typeof window !== 'undefined' ? window.location.href : undefined;
    const text = payload.record
      ? formatRecordWechatReport(payload.record, shareUrl)
      : payload.stats
        ? formatStatsWechatReport(payload.stats, payload.share.title, shareUrl)
        : `🎮【${payload.share.title}】\n🔗 ${shareUrl ?? ''}`;

    const ok = await copyTextToClipboard(text);
    if (ok) {
      triggerHaptic('confirm');
      triggerCopied();
    } else {
      setFallbackText(text);
    }
  };

  const handleNativeShare = async () => {
    if (!payload) return;
    const shareUrl = typeof window !== 'undefined' ? window.location.href : undefined;
    const text = payload.record
      ? formatRecordWechatReport(payload.record)
      : payload.stats
        ? formatStatsWechatReport(payload.stats, payload.share.title)
        : `🎮【${payload.share.title}】`;
    const result = await shareNative({
      title: payload.share.title,
      text,
      url: shareUrl
    });
    if (result === 'unsupported') {
      void handleCopyReport();
    }
  };

  return (
    <div className="min-h-dvh safe-x safe-pt safe-pb-lg py-6">
      <div className="mx-auto w-full max-w-3xl space-y-4">
        {/* 深胡桃木聚会纪念票根顶栏 */}
        <header className="tavern-wood-dock rounded-3xl px-4 py-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div
              className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest"
              style={{ color: '#fbbf24' }}
            >
              <Trophy className="h-3.5 w-3.5 shrink-0" />
              <span>嘻游宝盒 · 聚会纪念战报</span>
            </div>
            <h1 className="truncate text-lg sm:text-xl" style={{ color: 'var(--text-on-wood)' }}>
              {payload?.share.title ?? '嘻游宝盒战报'}
            </h1>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {payload?.partyReport && (
              <Button
                variant="wood"
                size="md"
                onClick={() => downloadPartyPoster(payload.partyReport!)}
                className="min-h-10 text-xs"
              >
                <Download className="h-3.5 w-3.5" style={{ color: '#5eead4' }} />
                <span>导出海报</span>
              </Button>
            )}
            {payload && (
              <>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => void handleCopyReport()}
                  className="min-h-10 text-xs"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? '已复制战报' : '复制微信战报'}</span>
                </Button>
                {nativeShareAvailable && (
                  <Button
                    variant="wood"
                    size="md"
                    onClick={() => void handleNativeShare()}
                    className="min-h-10 text-xs"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>系统分享</span>
                  </Button>
                )}
              </>
            )}
          </div>
        </header>

        {loading ? (
          <section
            className="cyber-card-glow rounded-3xl p-8 text-center text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            正在加载战报数据...
          </section>
        ) : error || !payload ? (
          <section className="cyber-card-glow rounded-3xl p-8 text-center space-y-3">
            <ShieldAlert className="mx-auto h-10 w-10" style={{ color: 'var(--accent-danger)' }} />
            <div className="text-base">{error || '分享链接不存在或已过期'}</div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              请联系创建战报的朋友重新分享最新链接
            </p>
            {!stealthActive && (
              <div className="pt-2">
                <Link
                  to="/"
                  className="inline-flex min-h-10 items-center rounded-xl border px-4 py-2 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  返回首页
                </Link>
              </div>
            )}
          </section>
        ) : payload.partyReport ? (
          <div className="space-y-4">
            <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base" style={{ color: 'var(--text-primary)' }}>
                  {payload.partyReport.title}
                </h2>
                <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {formatTime(payload.partyReport.startedAt)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div
                  className="rounded-xl border p-2.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <p style={{ color: 'var(--text-muted)' }}>聚会总时长</p>
                  <p className="text-sm mt-0.5 tabular-nums">
                    {formatDuration(payload.partyReport.sessionDurationSec)}
                  </p>
                </div>
                <div
                  className="rounded-xl border p-2.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <p style={{ color: 'var(--text-muted)' }}>对局累计</p>
                  <p className="text-sm mt-0.5 tabular-nums">
                    {formatDuration(payload.partyReport.totalPlayDurationSec)}
                  </p>
                </div>
                <div
                  className="rounded-xl border p-2.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <p style={{ color: 'var(--text-muted)' }}>有效结算</p>
                  <p className="text-sm mt-0.5 tabular-nums">{payload.partyReport.matchCount} 局</p>
                </div>
                <div
                  className="rounded-xl border p-2.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <p style={{ color: 'var(--text-muted)' }}>参与人数</p>
                  <p className="text-sm mt-0.5 tabular-nums">
                    {payload.partyReport.playerCount} 人
                  </p>
                </div>
              </div>
              {payload.partyReport.summary && (
                <div
                  className="rounded-xl border p-3 space-y-1 text-xs leading-relaxed"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    {payload.partyReport.summary.headline}
                  </p>
                  {payload.partyReport.summary.paragraphs.map((p, idx) => (
                    <p key={idx} style={{ color: 'var(--text-secondary)' }}>
                      {p}
                    </p>
                  ))}
                </div>
              )}
            </section>

            {payload.partyReport.awards && (
              <section className="cyber-card rounded-2xl p-4 space-y-2.5">
                <h3 className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  本场趣味称号
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {payload.partyReport.awards.map((award) => (
                    <div
                      key={award.id}
                      className="rounded-xl border p-3 space-y-1"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-surface)'
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm">
                          {award.emoji} {award.title}
                        </span>
                        <span style={{ color: 'var(--accent-primary)' }}>{award.metricLabel}</span>
                      </div>
                      <div
                        className="flex flex-wrap items-center gap-1.5"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {award.holders.length > 0
                          ? award.holders.map((h, idx) => (
                              <span
                                key={h.participantKey}
                                className="inline-flex items-center gap-1"
                              >
                                <UserAvatar
                                  avatar={h.avatar || '🦊'}
                                  userId={h.isGuest ? null : h.userId}
                                  alt={h.nickname}
                                  inline
                                  className="h-4 w-4 rounded-full text-xs"
                                />
                                <span>
                                  {h.nickname}
                                  {idx < award.holders.length - 1 ? '、' : ''}
                                </span>
                              </span>
                            ))
                          : '本场暂无人解锁'}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {payload.partyReport.participants && (
              <section className="cyber-card rounded-2xl p-4 space-y-2">
                <h3 className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  同场成员统计
                </h3>
                {payload.partyReport.participants.map((p) => (
                  <div
                    key={p.participantKey}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <UserAvatar
                        avatar={p.avatar || '🦊'}
                        userId={p.isGuest ? null : p.userId}
                        alt={p.nickname}
                        inline
                        className="h-5 w-5 rounded-full text-xs"
                      />
                      <span className="truncate">{p.nickname}</span>
                    </span>
                    <span
                      className="shrink-0 tabular-nums"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {p.gamesPlayed} 局 · 胜 {p.wins} / 负 {p.losses}
                    </span>
                  </div>
                ))}
              </section>
            )}

            {payload.partyReport.records && payload.partyReport.records.length > 0 && (
              <section className="cyber-card rounded-2xl p-4 space-y-2">
                <h3 className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  对局摘要
                </h3>
                {payload.partyReport.records.map((r, idx) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                  >
                    <span className="truncate">
                      #{idx + 1} 《{r.gameName}》 · {r.winnerSummary}
                    </span>
                    <span className="shrink-0 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {formatDuration(r.durationSec)}
                    </span>
                  </div>
                ))}
              </section>
            )}

            {payload.partyReport.artworks && payload.partyReport.artworks.length > 0 && (
              <section className="cyber-card rounded-2xl p-4 space-y-2">
                <h3 className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  经允许展示的作品回放
                </h3>
                {payload.partyReport.artworks.map((art) => (
                  <div
                    key={art.recordId}
                    className="rounded-xl border px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                  >
                    🎨 {art.title} · {art.caption}
                  </div>
                ))}
              </section>
            )}
          </div>
        ) : payload.record ? (
          <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 xs:p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="primary">{payload.record.gameName}</Badge>
                <span className="text-sm">{payload.record.roomTitle}</span>
              </div>
              <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {formatTime(payload.record.endedAt)} · 用时{' '}
                {formatDuration(payload.record.durationSec)}
              </span>
            </div>

            <div
              className="rounded-2xl border p-4 space-y-2"
              style={{ borderColor: 'var(--border-accent)', background: 'var(--bg-elevated)' }}
            >
              <div
                className="flex items-center gap-1.5 text-base"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Trophy className="h-4 w-4 shrink-0" />
                <span>{payload.record.winnerSummary}</span>
              </div>
              <div className="text-sm">{payload.record.topicSummary}</div>
              <RecordResultSnippet detail={payload.record} />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {payload.record.players.map((p) => (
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
                    <UserAvatar
                      avatar={p.avatar}
                      userId={p.isGuest ? null : p.userId}
                      alt={p.nickname}
                      className="h-9 w-9 rounded-xl text-xl"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm">{p.nickname}</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {p.roleLabel || '参与者'}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs tabular-nums">
                    {p.score !== null && (
                      <div style={{ color: 'var(--accent-primary)' }}>{p.score} 分</div>
                    )}
                    {p.isWinner === true && <div style={{ color: 'var(--accent-gold)' }}>胜出</div>}
                    {p.isWinner === false && <div style={{ color: 'var(--text-muted)' }}>败北</div>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <div className="space-y-4">
            <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 space-y-4">
              <div
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>统计时段：{getPeriodLabel(payload.share.period)}</span>
                <span>创建于 {formatTime(payload.share.createdAt)}</span>
              </div>

              {payload.stats && (
                <StatsBoardSection
                  stats={payload.stats}
                  showLeaderboard={payload.share.includeLeaderboard}
                  showAchievements={payload.share.includeAchievements}
                />
              )}
            </section>

            {payload.share.includeRecords && payload.records && (
              <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 space-y-3">
                <h2 className="text-base">对局流水 ({payload.records.length})</h2>
                {payload.records.length === 0 ? (
                  <div className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    该时段暂无对局流水记录
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {payload.records.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-2xl border p-3.5 space-y-2"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)'
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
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
                            <span className="text-sm">{rec.roomTitle}</span>
                          </div>
                          <span
                            className="inline-flex items-center gap-1 text-xs tabular-nums"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Clock className="h-3 w-3" />
                            <span>{formatTime(rec.endedAt)}</span>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                          <span
                            className="inline-flex items-center gap-1"
                            style={{ color: 'var(--accent-gold)' }}
                          >
                            <Trophy className="h-3.5 w-3.5 shrink-0" />
                            <span>{rec.winnerSummary}</span>
                          </span>
                          <span
                            className="inline-flex items-center gap-1 tabular-nums"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Users className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {rec.playerCount} 人 · {formatDuration(rec.durationSec)}
                            </span>
                          </span>
                        </div>

                        <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                          {rec.topicSummary}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
        {!stealthActive && payload && (
          <footer className="cyber-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo className="h-8 w-8 shrink-0 rounded-lg" />
              <div className="min-w-0">
                <div className="truncate text-sm">嘻游宝盒 · XiGames</div>
                <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                  多人线下聚会专用暖木桌游盒
                </div>
              </div>
            </div>
            <Link
              to="/"
              className="btn-tavern btn-tavern-wood min-h-10 shrink-0 rounded-xl px-3.5 text-xs"
            >
              了解嘻游宝盒
            </Link>
          </footer>
        )}
      </div>

      <CopyFallbackModal
        text={fallbackText}
        title="复制战报内容"
        onClose={() => setFallbackText(null)}
      />
    </div>
  );
}
