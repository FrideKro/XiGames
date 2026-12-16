import {
  CheckCircle2,
  Flame,
  MessageCircleQuestion,
  RefreshCw,
  SkipForward,
  WineOff
} from 'lucide-react';
import {
  PENALTY_CATEGORY_LABELS,
  type ActivePenaltyDraw,
  type PenaltyCategory
} from '@xigames/games';

interface PenaltyDrawCardProps {
  penalty: ActivePenaltyDraw;
  nonAlcohol: boolean;
  canAct: boolean;
  busy?: boolean;
  confirmLabel?: string;
  skipLabel?: string;
  onReroll: () => void;
  onDrawTruth: () => void;
  onToggleNonAlcohol: () => void;
  onConfirm: () => void;
  onSkip: () => void;
}

function getCategoryLabel(category: PenaltyCategory | 'truth'): string {
  if (category === 'truth') return '原位真心话';
  return PENALTY_CATEGORY_LABELS[category] ?? '聚会惩罚';
}

export function PenaltyDrawCard({
  penalty,
  nonAlcohol,
  canAct,
  busy = false,
  confirmLabel = '确认完成',
  skipLabel = '跳过',
  onReroll,
  onDrawTruth,
  onToggleNonAlcohol,
  onConfirm,
  onSkip
}: PenaltyDrawCardProps) {
  return (
    <div
      className="rounded-2xl border p-4 space-y-3.5 text-left"
      style={{
        borderColor: 'var(--border-accent)',
        background: 'var(--bg-elevated)'
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5"
            style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>{getCategoryLabel(penalty.category)}</span>
          </span>
          {penalty.targetPlayerName && (
            <span style={{ color: 'var(--text-secondary)' }}>对象：{penalty.targetPlayerName}</span>
          )}
          {penalty.isCustom && <span style={{ color: 'var(--text-muted)' }}>本场房主自定义</span>}
          {penalty.nonAlcoholApplied && (
            <span style={{ color: 'var(--accent-success)' }}>已切换非饮酒替代</span>
          )}
        </div>

        {canAct && (
          <button
            type="button"
            disabled={busy}
            onClick={onToggleNonAlcohol}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
            style={{
              borderColor: nonAlcohol ? 'var(--accent-success)' : 'var(--border-subtle)',
              background: nonAlcohol ? 'var(--bg-surface)' : 'transparent',
              color: nonAlcohol ? 'var(--accent-success)' : 'var(--text-muted)'
            }}
          >
            <WineOff className="h-3.5 w-3.5" />
            <span>{nonAlcohol ? '非饮酒：已开' : '非饮酒替代'}</span>
          </button>
        )}
      </div>

      <p className="text-base leading-relaxed break-words" style={{ color: 'var(--text-primary)' }}>
        {penalty.text}
      </p>

      {penalty.poolRotated && (
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          本场惩罚池已轮完，已自动重新洗牌防重
        </p>
      )}

      {canAct ? (
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onReroll}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition disabled:opacity-50"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>换一题</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onDrawTruth}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition disabled:opacity-50"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-secondary)' }}
          >
            <MessageCircleQuestion className="h-3.5 w-3.5" />
            <span>改抽真心话</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onSkip}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition disabled:opacity-50"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>{skipLabel}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex min-h-10 flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs transition disabled:opacity-50"
            style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      ) : (
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          等待当事人或房主确认惩罚结果
        </p>
      )}
    </div>
  );
}
