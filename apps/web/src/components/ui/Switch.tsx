import type { ReactNode } from 'react';

export interface SwitchProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
  label?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  title?: string;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  ariaLabel,
  label,
  description,
  icon,
  disabled = false,
  title,
  className = ''
}: SwitchProps) {
  const track = (
    <span
      aria-hidden="true"
      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition"
      style={{
        borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
        background: checked ? 'var(--accent-primary)' : 'var(--bg-sunken)'
      }}
    >
      <span
        className="inline-block h-4.5 w-4.5 rounded-full transition-transform"
        style={{
          background: checked ? 'var(--text-inverse)' : 'var(--bg-elevated)',
          boxShadow: '0 1px 3px rgba(36, 23, 16, 0.25)',
          transform: checked ? 'translateX(20px)' : 'translateX(0)'
        }}
      />
    </span>
  );

  if (!label && !description) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-disabled={disabled}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        onClick={onChange}
        className={`inline-flex min-h-11 items-center justify-center rounded-full transition ${
          disabled ? 'cursor-not-allowed opacity-60' : 'active:scale-95'
        } ${className}`.trim()}
      >
        {track}
      </button>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      onClick={onChange}
      className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
        disabled ? 'cursor-not-allowed opacity-60' : 'active:scale-[0.99]'
      } ${className}`.trim()}
      style={{
        borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
        background: checked
          ? 'color-mix(in srgb, var(--accent-primary) 6%, var(--bg-elevated))'
          : 'var(--bg-elevated)',
        color: 'var(--text-primary)'
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm">
          {icon}
          <span className="min-w-0 break-words leading-snug">{label}</span>
        </div>
        {description && (
          <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {description}
          </div>
        )}
      </div>
      {track}
    </button>
  );
}
