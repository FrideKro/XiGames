import { useMemo } from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import type { PlayerPublic } from '@xigames/shared';
import { UserAvatar } from '../UserAvatar';

export interface WaitingPlayersBarProps {
  players: readonly PlayerPublic[];
  eligibleIds: readonly string[];
  completedIds: readonly string[];
  countLabel?: string;
  allDoneText?: string;
  hidePendingNames?: boolean;
}

export function WaitingPlayersBar({
  players,
  eligibleIds,
  completedIds,
  countLabel = '已完成',
  allDoneText = '全员已锁定',
  hidePendingNames = false
}: WaitingPlayersBarProps) {
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);
  const pendingIds = useMemo(
    () => eligibleIds.filter((id) => !completedSet.has(id)),
    [eligibleIds, completedSet]
  );

  const total = eligibleIds.length;
  const doneCount = Math.min(total, completedIds.length);
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 100;
  const allDone = total > 0 && pendingIds.length === 0;

  return (
    <div
      className="rounded-2xl border p-3 space-y-2"
      style={{
        borderColor: allDone
          ? 'color-mix(in srgb, var(--accent-success) 42%, var(--border-subtle))'
          : 'var(--border-subtle)',
        background: allDone
          ? 'color-mix(in srgb, var(--accent-success) 7%, var(--bg-elevated))'
          : 'var(--bg-elevated)'
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className="inline-flex items-center gap-1.5"
          style={{ color: allDone ? 'var(--accent-success)' : 'var(--text-secondary)' }}
        >
          {allDone ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Clock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          )}
          <span>{allDone ? allDoneText : `${countLabel}进度`}</span>
        </span>
        <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {countLabel} {doneCount} / {total}
        </span>
      </div>

      <div
        className="h-1.5 w-full overflow-hidden rounded-full"
        style={{ background: 'var(--bg-sunken)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${pct}%`,
            background: allDone ? 'var(--accent-success)' : 'var(--accent-primary)'
          }}
        />
      </div>

      {!hidePendingNames && pendingIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs">
          <span style={{ color: 'var(--text-muted)' }}>还在等：</span>
          {pendingIds.slice(0, 6).map((pid) => {
            const p = playerMap.get(pid);
            return (
              <span
                key={pid}
                className="inline-flex max-w-28 items-center gap-1 truncate rounded-full border px-2 py-0.5 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-soft)',
                  color: 'var(--text-secondary)'
                }}
              >
                <UserAvatar
                  avatar={p?.avatar ?? '🎲'}
                  userId={p?.userId}
                  alt={p?.name ?? '离席玩家'}
                  inline
                  className="h-4 w-4 rounded-full text-xs"
                />
                <span className="truncate">{p?.name ?? '离席玩家'}</span>
              </span>
            );
          })}
          {pendingIds.length > 6 && (
            <span style={{ color: 'var(--text-muted)' }}>+{pendingIds.length - 6} 人</span>
          )}
        </div>
      )}
    </div>
  );
}
