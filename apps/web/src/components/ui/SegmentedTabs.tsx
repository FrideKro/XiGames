import type { ReactNode } from 'react';
import { triggerHaptic } from '../../lib/haptics';

export interface SegmentedTabOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
}

export interface SegmentedTabsProps<T extends string> {
  options: readonly SegmentedTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'sm',
  fullWidth = false,
  disabled = false,
  className = ''
}: SegmentedTabsProps<T>) {
  const itemHeight =
    size === 'md' ? 'min-h-11 sm:min-h-10 px-3.5 text-sm' : 'min-h-10 sm:min-h-9 px-3 text-xs';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`${
        fullWidth ? 'flex w-full' : 'inline-flex max-w-full'
      } flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border p-1 ${className}`.trim()}
      style={{
        borderColor: 'var(--border-subtle)',
        background: 'var(--bg-sunken)'
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={(e) => {
              triggerHaptic('tap');
              e.currentTarget.scrollIntoView?.({
                block: 'nearest',
                inline: 'center',
                behavior: 'smooth'
              });
              onChange(opt.value);
            }}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg py-1 transition active:scale-[0.98] disabled:opacity-50 ${
              fullWidth ? 'flex-1' : ''
            } ${itemHeight}`}
            style={{
              background: active ? 'var(--bg-elevated)' : 'transparent',
              color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
              boxShadow: active
                ? 'inset 0 1px 0 var(--surface-highlight), 0 1px 3px rgba(36, 23, 16, 0.14)'
                : undefined
            }}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {opt.badge}
          </button>
        );
      })}
    </div>
  );
}
