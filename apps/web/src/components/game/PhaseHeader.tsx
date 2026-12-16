import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { CountdownBadge } from '../CountdownBadge';
import { Badge } from '../ui';

export interface PhaseStepItem {
  key: string;
  label: string;
}

export interface PhaseHeaderProps {
  round?: number;
  totalRounds?: number;
  themeLabel?: string;
  stageLabel?: string;
  steps?: readonly PhaseStepItem[];
  activeStepKey?: string;
  endsAt?: number | null;
  rightSlot?: ReactNode;
  promptEyebrow?: ReactNode;
  prompt?: ReactNode;
  children?: ReactNode;
}

export function PhaseHeader({
  round,
  totalRounds,
  themeLabel,
  stageLabel,
  steps,
  activeStepKey,
  endsAt,
  rightSlot,
  promptEyebrow,
  prompt,
  children
}: PhaseHeaderProps) {
  const activeIndex =
    steps && activeStepKey ? steps.findIndex((item) => item.key === activeStepKey) : -1;

  return (
    <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {round !== undefined && (
            <Badge tone="primary" className="tabular-nums">
              {totalRounds !== undefined ? `第 ${round} / ${totalRounds} 轮` : `第 ${round} 轮`}
            </Badge>
          )}
          {themeLabel && <Badge tone="neutral">{themeLabel}</Badge>}
          {stageLabel && !steps && (
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {stageLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {endsAt ? <CountdownBadge endsAt={endsAt} /> : null}
          {rightSlot}
        </div>
      </div>

      {steps && steps.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {steps.map((step, idx) => {
            const isCurrent = idx === activeIndex;
            const isDone = activeIndex > idx;
            return (
              <div key={step.key} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition"
                  style={{
                    borderColor: isCurrent
                      ? 'var(--accent-primary)'
                      : isDone
                        ? 'color-mix(in srgb, var(--accent-secondary) 45%, transparent)'
                        : 'var(--border-subtle)',
                    background: isCurrent
                      ? 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-elevated))'
                      : isDone
                        ? 'color-mix(in srgb, var(--accent-secondary) 10%, var(--bg-elevated))'
                        : 'var(--bg-soft)',
                    color: isCurrent
                      ? 'var(--accent-primary)'
                      : isDone
                        ? 'var(--accent-secondary)'
                        : 'var(--text-muted)'
                  }}
                >
                  {isDone ? (
                    <Check className="h-3 w-3 shrink-0" />
                  ) : (
                    <span className="font-mono text-xs">{idx + 1}</span>
                  )}
                  <span>{step.label}</span>
                </span>
                {idx < steps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="text-xs"
                    style={{ color: 'var(--border-strong)' }}
                  >
                    ·
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(prompt !== undefined || children !== undefined) && (
        <motion.div
          key={String(round ?? '') + String(activeStepKey ?? '')}
          initial={{ opacity: 0.7, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="rounded-2xl border p-4 text-center"
          style={{
            background: 'var(--bg-soft)',
            borderColor: 'var(--border-subtle)'
          }}
        >
          {promptEyebrow && (
            <div className="mb-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              {promptEyebrow}
            </div>
          )}
          {prompt !== undefined && (
            <div
              className="break-words text-base leading-relaxed sm:text-lg"
              style={{ color: 'var(--text-primary)' }}
            >
              {prompt}
            </div>
          )}
          {children}
        </motion.div>
      )}
    </section>
  );
}
