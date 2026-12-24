import type { PlayerPublic } from '@xigames/shared';
import type { ReactNode } from 'react';
import { Check, Crown, ShieldAlert } from 'lucide-react';
import { CountdownBadge } from '../../components/CountdownBadge';
import { UserAvatar } from '../../components/UserAvatar';
import { Badge } from '../../components/ui';

export function buildPlayerMap(players: PlayerPublic[]): Map<string, PlayerPublic> {
  return new Map(players.map((p) => [p.id, p]));
}

export function ScreenBanner({
  badge,
  title,
  subtitle,
  endsAt,
  tone = 'gold'
}: {
  badge?: string;
  title: string;
  subtitle?: string;
  endsAt?: number | null;
  tone?: 'gold' | 'primary' | 'success' | 'danger';
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 space-y-1.5">
        {badge && (
          <Badge tone={tone} className="px-3 py-1 text-sm">
            <span>{badge}</span>
          </Badge>
        )}
        <h2
          className="text-2xl sm:text-3xl xl:text-4xl leading-tight tracking-tight"
          style={{ color: 'var(--text-primary)' }}
        >
          {title}
        </h2>
        {subtitle && (
          <p className="text-base sm:text-lg" style={{ color: 'var(--text-secondary)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {typeof endsAt === 'number' && endsAt > 0 && (
        <div className="shrink-0 scale-125 origin-right">
          <CountdownBadge endsAt={endsAt} />
        </div>
      )}
    </div>
  );
}

export function ScreenStageCard({
  children,
  glow = false,
  className = ''
}: {
  children: ReactNode;
  glow?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`${glow ? 'cyber-card-glow' : 'cyber-card'} rounded-3xl p-5 sm:p-7 xl:p-8 ${className}`}
    >
      {children}
    </div>
  );
}

export function ScreenPlayerChip({
  player,
  subtitle,
  highlight = false,
  dimmed = false,
  badge,
  accentColor
}: {
  player?: PlayerPublic;
  subtitle?: string;
  highlight?: boolean;
  dimmed?: boolean;
  badge?: ReactNode;
  accentColor?: string;
}) {
  if (!player) return null;
  return (
    <div
      className="flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 transition"
      style={{
        borderColor: accentColor
          ? accentColor
          : highlight
            ? 'var(--accent-gold)'
            : 'var(--border-subtle)',
        background: highlight
          ? 'color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated))'
          : 'var(--bg-elevated)',
        opacity: dimmed ? 0.52 : 1
      }}
    >
      <UserAvatar
        userId={player.userId}
        avatar={player.avatar}
        alt={player.name}
        className="h-11 w-11 shrink-0 rounded-full text-2xl"
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-base sm:text-lg" style={{ color: 'var(--text-primary)' }}>
          {player.name}
        </div>
        {subtitle && (
          <div className="truncate text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
            {subtitle}
          </div>
        )}
      </div>
      {badge}
    </div>
  );
}

export function ScreenProgressPills({
  players,
  doneIds,
  label = '提交进度'
}: {
  players: PlayerPublic[];
  doneIds: readonly string[] | Set<string>;
  label?: string;
}) {
  const doneSet = doneIds instanceof Set ? doneIds : new Set(doneIds);
  const doneCount = players.filter((p) => doneSet.has(p.id)).length;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm sm:text-base">
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span className="tabular-nums" style={{ color: 'var(--accent-gold)' }}>
          {doneCount} / {players.length}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {players.map((p) => {
          const done = doneSet.has(p.id);
          return (
            <ScreenPlayerChip
              key={p.id}
              player={p}
              highlight={done}
              subtitle={done ? '已完成' : '思考中...'}
              badge={
                done ? (
                  <span
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                    style={{
                      background: 'var(--accent-success)',
                      color: 'var(--text-inverse)'
                    }}
                  >
                    <Check className="h-4 w-4" />
                  </span>
                ) : null
              }
            />
          );
        })}
      </div>
    </div>
  );
}

export interface ScreenRankEntry {
  playerId: string;
  score: number;
  meta?: string;
  tag?: string;
}

export function ScreenLeaderboard({
  title = '当前积分榜',
  entries,
  players
}: {
  title?: string;
  entries: ScreenRankEntry[];
  players: PlayerPublic[];
}) {
  const pMap = buildPlayerMap(players);
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  return (
    <ScreenStageCard>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-xl sm:text-2xl" style={{ color: 'var(--text-primary)' }}>
          {title}
        </h3>
        <Crown className="h-6 w-6" style={{ color: 'var(--accent-gold)' }} />
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {sorted.map((item, idx) => {
          const player = pMap.get(item.playerId);
          if (!player) return null;
          const isTop = idx === 0 && item.score > 0;
          return (
            <div
              key={item.playerId}
              className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3"
              style={{
                borderColor: isTop ? 'var(--accent-gold)' : 'var(--border-subtle)',
                background: isTop
                  ? 'color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated))'
                  : 'var(--bg-elevated)'
              }}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm tabular-nums"
                  style={{
                    background: isTop ? 'var(--accent-gold)' : 'var(--bg-sunken)',
                    color: isTop ? 'var(--text-inverse)' : 'var(--text-secondary)'
                  }}
                >
                  {idx + 1}
                </span>
                <UserAvatar
                  userId={player.userId}
                  avatar={player.avatar}
                  alt={player.name}
                  className="h-11 w-11 shrink-0 rounded-full text-2xl"
                />
                <div className="min-w-0">
                  <div className="truncate text-lg" style={{ color: 'var(--text-primary)' }}>
                    {player.name}
                  </div>
                  {(item.meta || item.tag) && (
                    <div
                      className="truncate text-xs sm:text-sm"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {[item.tag, item.meta].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </div>
              </div>
              <div
                className="shrink-0 text-2xl tabular-nums"
                style={{ color: isTop ? 'var(--accent-gold)' : 'var(--accent-primary)' }}
              >
                {item.score} 分
              </div>
            </div>
          );
        })}
      </div>
    </ScreenStageCard>
  );
}

export function ScreenPrivacyNotice({
  title,
  description
}: {
  title: string;
  description: string;
}) {
  return (
    <div
      className="flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm sm:text-base"
      style={{
        borderColor: 'var(--accent-gold)',
        background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-elevated))',
        color: 'var(--text-primary)'
      }}
    >
      <ShieldAlert className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
      <div>
        <span>{title}：</span>
        <span style={{ color: 'var(--text-secondary)' }}>{description}</span>
      </div>
    </div>
  );
}
