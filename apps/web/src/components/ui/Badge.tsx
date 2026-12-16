import type { CSSProperties, HTMLAttributes } from 'react';

export type BadgeTone = 'neutral' | 'primary' | 'gold' | 'teal' | 'success' | 'danger' | 'wood';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const TONE_STYLES: Record<BadgeTone, CSSProperties> = {
  neutral: {
    borderColor: 'var(--border-subtle)',
    background: 'var(--bg-elevated)',
    color: 'var(--text-secondary)'
  },
  primary: {
    borderColor: 'color-mix(in srgb, var(--accent-primary) 42%, transparent)',
    background: 'color-mix(in srgb, var(--accent-primary) 10%, var(--bg-elevated))',
    color: 'var(--accent-primary)'
  },
  gold: {
    borderColor: 'var(--border-glow)',
    background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-elevated))',
    color: 'var(--accent-gold)'
  },
  teal: {
    borderColor: 'color-mix(in srgb, var(--accent-secondary) 40%, transparent)',
    background: 'color-mix(in srgb, var(--accent-secondary) 10%, var(--bg-elevated))',
    color: 'var(--accent-secondary)'
  },
  success: {
    borderColor: 'color-mix(in srgb, var(--accent-success) 42%, transparent)',
    background: 'color-mix(in srgb, var(--accent-success) 11%, var(--bg-elevated))',
    color: 'var(--accent-success)'
  },
  danger: {
    borderColor: 'color-mix(in srgb, var(--accent-danger) 42%, transparent)',
    background: 'color-mix(in srgb, var(--accent-danger) 10%, var(--bg-elevated))',
    color: 'var(--accent-danger)'
  },
  wood: {
    borderColor: 'var(--border-wood)',
    background: 'rgba(42, 26, 17, 0.86)',
    color: 'var(--text-on-wood)'
  }
};

export function Badge({ tone = 'neutral', className = '', style, children, ...rest }: BadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${className}`.trim()}
      style={{ ...TONE_STYLES[tone], ...style }}
      {...rest}
    >
      {children}
    </span>
  );
}
