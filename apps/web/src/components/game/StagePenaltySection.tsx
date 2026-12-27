import { useState } from 'react';
import { Dices, Flame } from 'lucide-react';
import type { StagePenaltyClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import { PenaltyDrawCard } from '../PenaltyDrawCard';
import { UserAvatar } from '../UserAvatar';
import { Button } from '../ui';

export interface StagePenaltySectionProps {
  stagePenalty?: StagePenaltyClientState | null;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  gameId?: string;
  loneWolfPlayerId?: string | null;
  loneWolfTargetId?: string | null;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}

export function StagePenaltySection({
  stagePenalty,
  players,
  selfPlayerId,
  isAdmin,
  gameId,
  loneWolfPlayerId,
  loneWolfTargetId,
  onAction
}: StagePenaltySectionProps) {
  const [busy, setBusy] = useState(false);

  if (!stagePenalty) return null;
  const { activePenalty, nonAlcohol, triggerTitle, suggestedTargets } = stagePenalty;
  if (!activePenalty && suggestedTargets.length === 0) return null;

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const canActActive = Boolean(
    activePenalty && (isAdmin || activePenalty.targetPlayerId === selfPlayerId)
  );
  const canDrawFor = (targetId: string) =>
    isAdmin ||
    targetId === selfPlayerId ||
    (gameId === 'minority-night' &&
      loneWolfPlayerId === selfPlayerId &&
      loneWolfTargetId === targetId);

  const run = async (type: string, payload?: unknown) => {
    setBusy(true);
    try {
      await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  if (activePenalty) {
    return (
      <div className="mt-4">
        <PenaltyDrawCard
          penalty={activePenalty}
          nonAlcohol={nonAlcohol}
          canAct={canActActive}
          busy={busy}
          confirmLabel="已完成惩罚"
          skipLabel="跳过"
          onReroll={() => void run('stage-penalty:reroll')}
          onDrawTruth={() => void run('stage-penalty:draw-truth')}
          onToggleNonAlcohol={() => void run('stage-penalty:toggle-non-alcohol')}
          onConfirm={() => void run('stage-penalty:resolve', { skipped: false })}
          onSkip={() => void run('stage-penalty:resolve', { skipped: true })}
        />
      </div>
    );
  }

  return (
    <section
      className="mt-4 rounded-3xl border p-4 space-y-3"
      style={{
        borderColor: 'var(--border-accent)',
        background:
          'linear-gradient(160deg, color-mix(in srgb, var(--accent-gold) 7%, var(--bg-soft)) 0%, var(--bg-soft) 100%)'
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex items-center gap-1.5 text-sm"
          style={{ color: 'var(--accent-gold)' }}
        >
          <Flame className="h-4 w-4" />
          <span>{triggerTitle ?? '酒桌惩罚池联动'}</span>
        </div>
        {isAdmin && suggestedTargets.length > 1 && (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => void run('stage-penalty:draw', {})}
          >
            <Dices className="h-3.5 w-3.5" />
            <span>随机抽一位受罚</span>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {suggestedTargets.map((item) => {
          const p = playerMap.get(item.playerId);
          if (!p) return null;
          const allowed = canDrawFor(item.playerId);
          return (
            <button
              key={item.playerId}
              type="button"
              disabled={!allowed || busy}
              onClick={() => void run('stage-penalty:draw', { targetPlayerId: item.playerId })}
              className="flex min-h-11 items-center gap-2 rounded-2xl border px-3 py-2 text-left text-xs transition active:scale-[0.98] disabled:opacity-60"
              style={{
                borderColor: allowed ? 'var(--accent-gold)' : 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              <UserAvatar
                userId={p.userId}
                avatar={p.avatar}
                alt={p.name}
                className="h-7 w-7 rounded-full text-sm"
              />
              <div className="min-w-0">
                <div className="truncate">{p.name}</div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {item.reason}
                  {allowed
                    ? item.playerId === selfPlayerId
                      ? ' · 点此自领惩罚'
                      : ' · 点此抽惩罚'
                    : ''}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
