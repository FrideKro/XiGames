import type { ReactNode } from 'react';
import { RotateCw, Trophy } from 'lucide-react';
import { RankMedalIcon } from '../GameIcons';
import { Badge, Button } from '../ui';
import { UserAvatar } from '../UserAvatar';

export interface PodiumEntry {
  id: string;
  userId?: string | null;
  name: string;
  avatar?: string;
  scoreLabel: string;
  meta?: string;
  badge?: string;
  isSelf?: boolean;
}

export interface PodiumLeaderboardProps {
  title: string;
  subtitle?: string;
  entries: readonly PodiumEntry[];
  headerSlot?: ReactNode;
  isAdmin?: boolean;
  restartLabel?: string;
  onRestart?: () => void;
}

const RANK_LABELS = ['冠军', '亚军', '季军'] as const;

export function PodiumLeaderboard({
  title,
  subtitle,
  entries,
  headerSlot,
  isAdmin = false,
  restartLabel = '再来一局',
  onRestart
}: PodiumLeaderboardProps) {
  const rankedEntries = entries.reduce<Array<PodiumEntry & { rank: number }>>((acc, entry, idx) => {
    const prev = acc[idx - 1];
    const rank = prev && prev.scoreLabel === entry.scoreLabel ? prev.rank : idx + 1;
    acc.push({ ...entry, rank });
    return acc;
  }, []);
  const championCount = rankedEntries.filter((e) => e.rank === 1).length;
  const podiumEntries = rankedEntries.slice(0, 3);
  const restEntries = rankedEntries.slice(3);

  return (
    <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 sm:p-5 space-y-4">
      {/* 深胡桃木烫金终局横幅 */}
      <div className="tavern-wood-dock rounded-2xl px-4 py-4 text-center space-y-1">
        <div
          className="inline-flex items-center justify-center gap-1.5 text-xs uppercase tracking-widest"
          style={{ color: '#fbbf24' }}
        >
          <Trophy className="h-4 w-4 shrink-0" />
          <span>终局荣耀榜</span>
        </div>
        <div className="text-lg sm:text-xl" style={{ color: 'var(--text-on-wood)' }}>
          {title}
        </div>
        {subtitle && (
          <div className="text-xs" style={{ color: 'var(--text-on-wood-muted)' }}>
            {subtitle}
          </div>
        )}
      </div>

      {headerSlot}

      {/* 前三名领奖台卡片（每名玩家只出现一次，支持同分并列名次） */}
      {podiumEntries.length > 0 && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {podiumEntries.map((entry) => {
            const isChampion = entry.rank === 1;
            const rankTitle =
              isChampion && championCount > 1 ? '并列冠军' : (RANK_LABELS[entry.rank - 1] ?? '');
            return (
              <div
                key={entry.id}
                className="relative flex flex-col justify-between gap-2 rounded-2xl border p-3.5"
                style={{
                  borderColor: isChampion
                    ? 'var(--border-glow)'
                    : entry.isSelf
                      ? 'var(--accent-primary)'
                      : 'var(--border-subtle)',
                  background: isChampion
                    ? 'linear-gradient(160deg, color-mix(in srgb, var(--accent-gold) 15%, var(--bg-elevated)) 0%, var(--bg-elevated) 100%)'
                    : 'var(--bg-elevated)',
                  boxShadow: isChampion ? 'var(--glow-shadow)' : undefined
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(entry.rank === 1 || entry.rank === 2 || entry.rank === 3) && (
                      <RankMedalIcon rank={entry.rank} className="h-5 w-5 shrink-0" />
                    )}
                    <Badge tone={isChampion ? 'gold' : entry.rank === 2 ? 'teal' : 'neutral'}>
                      <span>
                        #{entry.rank} {rankTitle}
                      </span>
                    </Badge>
                  </div>
                  <span
                    className="font-mono text-base tabular-nums"
                    style={{ color: isChampion ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                  >
                    {entry.scoreLabel}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 min-w-0">
                  {(entry.avatar || entry.userId) && (
                    <UserAvatar
                      avatar={entry.avatar ?? '🦊'}
                      userId={entry.userId}
                      alt={entry.name}
                      className="h-10 w-10 rounded-xl text-xl"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-sm sm:text-base"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {entry.name}
                    </div>
                    {entry.badge && (
                      <div className="mt-0.5 text-xs" style={{ color: 'var(--accent-gold)' }}>
                        {entry.badge}
                      </div>
                    )}
                    {entry.meta && (
                      <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                        {entry.meta}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 第 4 名及以后明细行 */}
      {restEntries.length > 0 && (
        <div className="space-y-2">
          {restEntries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-sm"
              style={{
                borderColor: entry.isSelf ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: 'var(--bg-elevated)'
              }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  className="w-6 shrink-0 text-xs tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  #{entry.rank}
                </span>
                {(entry.avatar || entry.userId) && (
                  <UserAvatar
                    avatar={entry.avatar ?? '🦊'}
                    userId={entry.userId}
                    alt={entry.name}
                    className="h-8 w-8 rounded-lg text-base"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                      {entry.name}
                    </span>
                    {entry.badge && <Badge tone="gold">{entry.badge}</Badge>}
                  </div>
                  {entry.meta && (
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {entry.meta}
                    </div>
                  )}
                </div>
              </div>
              <span
                className="shrink-0 font-mono text-sm tabular-nums"
                style={{ color: 'var(--accent-primary)' }}
              >
                {entry.scoreLabel}
              </span>
            </div>
          ))}
        </div>
      )}

      {isAdmin && onRestart ? (
        <div className="flex justify-center pt-1">
          <Button variant="primary" size="lg" shimmer onClick={onRestart}>
            <RotateCw className="h-4 w-4 shrink-0" />
            <span>{restartLabel}</span>
          </Button>
        </div>
      ) : !isAdmin ? (
        <div className="pt-1 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          等待房主开启新一局或切换游戏…
        </div>
      ) : null}
    </section>
  );
}
