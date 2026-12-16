import type { ReactNode } from 'react';

export interface SectionHeaderProps {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  action,
  className = ''
}: SectionHeaderProps) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-2.5 ${className}`.trim()}>
      <div className="min-w-0 flex-1 space-y-1">
        {eyebrow && (
          <div
            className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider"
            style={{ color: 'var(--accent-gold)' }}
          >
            {eyebrow}
          </div>
        )}
        <div className="text-base sm:text-lg leading-snug" style={{ color: 'var(--text-primary)' }}>
          {title}
        </div>
        {subtitle && (
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
