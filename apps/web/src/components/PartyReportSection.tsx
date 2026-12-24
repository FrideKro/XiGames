import { Clock, Download, Share2, Sparkles, Users } from 'lucide-react';
import type {
  PartySessionReport,
  PartySessionSummaryItem,
  PartySummaryResult
} from '@xigames/shared';
import { EmptyTabletopIllustration } from './GameIcons';
import { UserAvatar } from './UserAvatar';

interface PartyReportSectionProps {
  sessions: PartySessionSummaryItem[];
  loading: boolean;
  selectedId: string | null;
  report: PartySessionReport | null;
  reportLoading: boolean;
  aiSummary?: PartySummaryResult | null;
  aiSummarizing?: boolean;
  onSelectSession: (sessionId: string) => void;
  onShareSession?: (sessionId: string) => void;
  onGenerateAiSummary?: (sessionId: string) => void;
  onExportPoster?: (report: PartySessionReport, summary: PartySummaryResult) => void;
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec} 秒`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m < 60) return s > 0 ? `${m} 分 ${s} 秒` : `${m} 分钟`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h} 小时 ${rem} 分` : `${h} 小时`;
}

function formatTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function PartyReportSection({
  sessions,
  loading,
  selectedId,
  report,
  reportLoading,
  aiSummary,
  aiSummarizing,
  onSelectSession,
  onShareSession,
  onGenerateAiSummary,
  onExportPoster
}: PartyReportSectionProps) {
  if (loading) {
    return (
      <div
        className="cyber-card rounded-2xl p-6 text-center text-sm"
        style={{ color: 'var(--text-muted)' }}
      >
        正在加载聚会战报…
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="cyber-card rounded-2xl p-8 text-center space-y-2">
        <EmptyTabletopIllustration variant="records" className="mx-auto h-24 w-36" />
        <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
          还没有已结算的聚会场次
        </p>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          在房间大厅点击「开始聚会」并完成至少一局结算，即可自动生成今晚聚会战报
        </p>
      </div>
    );
  }

  const activeSummary = aiSummary ?? report?.templateSummary ?? null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <aside className="lg:col-span-4 space-y-2">
        {sessions.map((item) => {
          const isSelected = item.id === selectedId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSession(item.id)}
              className="w-full text-left rounded-2xl border p-3.5 space-y-1.5 transition active:scale-98"
              style={{
                borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: 'var(--bg-elevated)'
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                  {item.title}
                </span>
                <span
                  className="shrink-0 rounded-md px-1.5 py-0.5 text-xs"
                  style={{
                    background: 'var(--bg-surface)',
                    color: item.status === 'active' ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                >
                  {item.status === 'active' ? '进行中' : '已结束'}
                </span>
              </div>
              <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                {item.roomTitle} · {formatTime(item.startedAt)}
              </p>
              <div
                className="flex flex-wrap items-center gap-3 text-xs tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  {item.playerCount} 人
                </span>
                <span>{item.matchCount} 局</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatDuration(item.sessionDurationSec)}
                </span>
              </div>
            </button>
          );
        })}
      </aside>

      <div className="lg:col-span-8 space-y-4">
        {reportLoading || !report ? (
          <div
            className="cyber-card rounded-2xl p-6 text-center text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            {reportLoading ? '正在汇总本场数据…' : '请选择一场聚会查看战报'}
          </div>
        ) : (
          <>
            <section
              className="cyber-card-glow rounded-2xl p-4 sm:p-5 space-y-3"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-base truncate" style={{ color: 'var(--text-primary)' }}>
                    {report.title}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {report.roomTitle} · 房主 {report.ownerName} · {formatTime(report.startedAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {onGenerateAiSummary && (
                    <button
                      type="button"
                      disabled={aiSummarizing}
                      onClick={() => onGenerateAiSummary(report.id)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs transition active:scale-98 disabled:opacity-50"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                      <span>{aiSummarizing ? '生成总结中…' : 'AI 战报总结'}</span>
                    </button>
                  )}
                  {onExportPoster && activeSummary && (
                    <button
                      type="button"
                      onClick={() => onExportPoster(report, activeSummary)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs transition active:scale-98"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      <Download
                        className="h-3.5 w-3.5"
                        style={{ color: 'var(--accent-secondary)' }}
                      />
                      <span>导出海报</span>
                    </button>
                  )}
                  {onShareSession && (
                    <button
                      type="button"
                      onClick={() => onShareSession(report.id)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs transition active:scale-98"
                      style={{
                        background: 'var(--accent-primary)',
                        color: '#fffaf5'
                      }}
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>分享本场</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div
                  className="rounded-xl border p-2.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <p style={{ color: 'var(--text-muted)' }}>聚会总时长</p>
                  <p
                    className="text-sm mt-0.5 tabular-nums"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {formatDuration(report.sessionDurationSec)}
                  </p>
                </div>
                <div
                  className="rounded-xl border p-2.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <p style={{ color: 'var(--text-muted)' }}>对局累计时长</p>
                  <p
                    className="text-sm mt-0.5 tabular-nums"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {formatDuration(report.totalPlayDurationSec)}
                  </p>
                </div>
                <div
                  className="rounded-xl border p-2.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <p style={{ color: 'var(--text-muted)' }}>有效结算</p>
                  <p
                    className="text-sm mt-0.5 tabular-nums"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {report.matchCount} 局
                  </p>
                </div>
                <div
                  className="rounded-xl border p-2.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <p style={{ color: 'var(--text-muted)' }}>参与人数</p>
                  <p
                    className="text-sm mt-0.5 tabular-nums"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {report.playerCount} 人
                  </p>
                </div>
              </div>

              {activeSummary && (
                <div
                  className="rounded-xl border p-3 space-y-1.5 text-xs leading-relaxed"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-surface)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                      {activeSummary.headline}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {activeSummary.source === 'ai' ? 'AI 总结' : '模板总结'}
                    </span>
                  </div>
                  {activeSummary.paragraphs.map((line, idx) => (
                    <p key={idx} style={{ color: 'var(--text-secondary)' }}>
                      {line}
                    </p>
                  ))}
                </div>
              )}
            </section>

            <section
              className="cyber-card rounded-2xl p-4 space-y-3"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <h3 className="text-sm" style={{ color: 'var(--text-primary)' }}>
                本场趣味称号
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {report.awards.map((award) => (
                  <div
                    key={award.id}
                    className="rounded-xl border p-3 space-y-1.5 text-xs"
                    style={{
                      borderColor:
                        award.holders.length > 0 ? 'var(--accent-gold)' : 'var(--border-subtle)',
                      background: 'var(--bg-surface)'
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                        {award.emoji} {award.title}
                      </span>
                      <span className="tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                        {award.metricLabel}
                      </span>
                    </div>
                    <p style={{ color: 'var(--text-muted)' }}>{award.description}</p>
                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {award.holders.length > 0
                        ? award.holders.map((h, idx) => (
                            <span key={h.participantKey} className="inline-flex items-center gap-1">
                              <UserAvatar
                                avatar={h.avatar}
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

            <section
              className="cyber-card rounded-2xl p-4 space-y-3"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <h3 className="text-sm" style={{ color: 'var(--text-primary)' }}>
                同场成员统计（不跨游戏累加异量纲原始分）
              </h3>
              <div className="space-y-2">
                {report.participants.map((p) => (
                  <div
                    key={p.participantKey}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-surface)'
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        avatar={p.avatar}
                        userId={p.isGuest ? null : p.userId}
                        alt={p.nickname}
                        inline
                        className="h-6 w-6 rounded-full text-sm"
                      />
                      <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                        {p.nickname}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {p.isGuest ? '游客席位' : '注册成员'}
                      </span>
                    </div>
                    <div
                      className="flex items-center gap-3 tabular-nums"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span>参与 {p.gamesPlayed} 局</span>
                      <span>
                        胜 {p.wins} / 负 {p.losses}
                      </span>
                      <span>{p.winRate !== null ? `胜率 ${p.winRate}%` : '仅计参与'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section
              className="cyber-card rounded-2xl p-4 space-y-2.5"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <h3 className="text-sm" style={{ color: 'var(--text-primary)' }}>
                本场已结算对局（{report.records.length} 局）
              </h3>
              <div className="space-y-2">
                {report.records.map((rec, idx) => (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-surface)'
                    }}
                  >
                    <div className="min-w-0">
                      <span style={{ color: 'var(--text-primary)' }}>
                        #{idx + 1} 《{rec.gameName}》
                      </span>
                      <span className="ml-2" style={{ color: 'var(--text-muted)' }}>
                        {rec.winnerSummary}
                      </span>
                    </div>
                    <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {rec.playerCount} 人 · {formatDuration(rec.durationSec)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
