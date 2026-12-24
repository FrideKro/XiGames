import type { RecordStatsData, StatsPeriod } from '@xigames/shared';
import { Award, Flame, Trophy } from 'lucide-react';
import { RankMedalIcon } from './GameIcons';
import { UserAvatar } from './UserAvatar';

interface StatsBoardSectionProps {
  stats: RecordStatsData | null;
  loading?: boolean;
  period?: StatsPeriod;
  onChangePeriod?: (period: StatsPeriod) => void;
  showLeaderboard?: boolean;
  showAchievements?: boolean;
  avatarImages?: Map<string, string>;
}

const PERIOD_OPTIONS: Array<{ value: StatsPeriod; label: string }> = [
  { value: 'today', label: '今日' },
  { value: 'month', label: '本月' },
  { value: 'all', label: '全部' }
];

export function StatsBoardSection({
  stats,
  loading = false,
  period,
  onChangePeriod,
  showLeaderboard = true,
  showAchievements = true,
  avatarImages
}: StatsBoardSectionProps) {
  return (
    <div className="space-y-4">
      {(onChangePeriod || stats) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            统计口径：共{' '}
            <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {stats?.totalGames ?? 0}
            </span>{' '}
            局 · 注册上榜{' '}
            <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {stats?.totalPlayers ?? 0}
            </span>{' '}
            人
          </div>

          {onChangePeriod && period && (
            <div
              className="inline-flex rounded-xl border p-0.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              {PERIOD_OPTIONS.map((opt) => {
                const active = period === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangePeriod(opt.value)}
                    className="min-h-8 rounded-lg px-3 py-1 transition"
                    style={{
                      background: active
                        ? 'color-mix(in srgb, var(--accent-primary) 18%, transparent)'
                        : 'transparent',
                      color: active ? 'var(--accent-primary)' : 'var(--text-muted)'
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div
          className="rounded-2xl border p-6 text-center text-sm"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          战绩统计计算中...
        </div>
      ) : !stats ? null : (
        <>
          {showAchievements && (
            <div className="space-y-2">
              <div
                className="flex items-center gap-1.5 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <Award className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                <span>趣味成就榜</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {stats.achievements.map((ach) => {
                  const hasHolder = ach.holders.length > 0;
                  return (
                    <div
                      key={ach.id}
                      className="rounded-2xl border p-3 transition"
                      style={{
                        borderColor: hasHolder ? 'var(--border-glow)' : 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs">
                        <span style={{ color: 'var(--text-primary)' }}>{ach.title}</span>
                        <span className="text-base">{ach.emoji}</span>
                      </div>
                      <div
                        className="mt-1.5 flex flex-wrap items-center gap-1 text-sm"
                        style={{
                          color: hasHolder ? 'var(--accent-gold)' : 'var(--text-muted)'
                        }}
                      >
                        {hasHolder
                          ? ach.holders.map((h, idx) => (
                              <span key={h.userId} className="inline-flex items-center gap-1">
                                <UserAvatar
                                  avatar={h.avatar}
                                  userId={h.userId}
                                  imageSrc={avatarImages?.get(h.userId)}
                                  alt={h.nickname}
                                  inline
                                  className="h-4 w-4 rounded-full text-xs"
                                />
                                <span>
                                  {h.nickname}
                                  {idx < ach.holders.length - 1 ? '、' : ''}
                                </span>
                              </span>
                            ))
                          : '虚位以待'}
                      </div>
                      <div
                        className="mt-1 text-xs tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {ach.metricLabel}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showLeaderboard && (
            <div className="space-y-2">
              <div
                className="flex items-center gap-1.5 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <Trophy className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>注册玩家排行榜</span>
              </div>

              {stats.leaderboard.length === 0 ? (
                <div
                  className="rounded-2xl border p-6 text-center text-sm"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  当前时间段暂无已登录注册玩家的战绩数据
                </div>
              ) : (
                <div className="space-y-2">
                  {stats.leaderboard.map((p, idx) => (
                    <div
                      key={p.userId}
                      className="flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5"
                      style={{
                        borderColor: idx === 0 ? 'var(--accent-gold)' : 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex w-6 shrink-0 items-center justify-center text-sm tabular-nums"
                          style={{
                            color: idx < 3 ? 'var(--accent-gold)' : 'var(--text-muted)'
                          }}
                        >
                          {idx === 0 || idx === 1 || idx === 2 ? (
                            <RankMedalIcon rank={(idx + 1) as 1 | 2 | 3} className="h-6 w-6" />
                          ) : (
                            `${idx + 1}`
                          )}
                        </span>
                        <UserAvatar
                          avatar={p.avatar}
                          userId={p.userId}
                          imageSrc={avatarImages?.get(p.userId)}
                          alt={p.nickname}
                          className="h-9 w-9 rounded-xl text-lg"
                        />
                        <div className="min-w-0">
                          <div
                            className="truncate text-base"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {p.nickname}
                          </div>
                          <div
                            className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <span>参战 {p.totalGames} 局</span>
                            {p.maxWinStreak >= 2 && (
                              <span
                                className="inline-flex items-center gap-0.5"
                                style={{ color: 'var(--accent-gold)' }}
                              >
                                <Flame className="h-3 w-3" />
                                最高 {p.maxWinStreak} 连胜
                              </span>
                            )}
                            {p.favoriteGameName && <span>常玩：{p.favoriteGameName}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <div className="text-base" style={{ color: 'var(--accent-primary)' }}>
                          {p.winRate}%
                        </div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {p.wins} 胜 / {p.losses} 负
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                注：仅统计已登录注册玩家，游客不计入全群排行榜与成就榜
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
