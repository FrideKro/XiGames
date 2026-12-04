import type { GameConfigField } from '@xigames/shared';
import { ChevronDown, Minus, Plus } from 'lucide-react';

interface DynamicConfigFormProps {
  fields: GameConfigField[];
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  disabled?: boolean;
  twoColumnAt?: 'none' | 'fold' | 'lg';
}

const GRID_CLASS_MAP: Record<NonNullable<DynamicConfigFormProps['twoColumnAt']>, string> = {
  none: 'grid grid-cols-1 gap-3',
  fold: 'grid grid-cols-1 gap-3 fold:grid-cols-2 short-landscape:grid-cols-2',
  lg: 'grid grid-cols-1 gap-3 lg:grid-cols-2 short-landscape:grid-cols-2'
};

const TEXT_SPAN_CLASS_MAP: Record<NonNullable<DynamicConfigFormProps['twoColumnAt']>, string> = {
  none: '',
  fold: 'fold:col-span-2 short-landscape:col-span-2',
  lg: 'lg:col-span-2 short-landscape:col-span-2'
};

export function DynamicConfigForm({
  fields,
  value,
  onChange,
  disabled = false,
  twoColumnAt = 'none'
}: DynamicConfigFormProps) {
  const updateKey = (key: string, nextVal: unknown) => {
    onChange({
      ...value,
      [key]: nextVal
    });
  };

  return (
    <div className={GRID_CLASS_MAP[twoColumnAt]}>
      {fields.map((field) => {
        const raw = value[field.key];

        if (field.type === 'number') {
          const num = typeof raw === 'number' ? raw : field.min;
          const step = field.step ?? 1;
          return (
            <div
              key={field.key}
              className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="min-w-0">
                <div className="text-base">{field.label}</div>
                {field.description && (
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {field.description}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  aria-label={`减少 ${field.label}`}
                  disabled={disabled || num <= field.min}
                  onClick={() => updateKey(field.key, Math.max(field.min, num - step))}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border transition active:scale-95 disabled:opacity-40"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-input)' }}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center font-mono text-base">{num}</span>
                <button
                  type="button"
                  aria-label={`增加 ${field.label}`}
                  disabled={disabled || num >= field.max}
                  onClick={() => updateKey(field.key, Math.min(field.max, num + step))}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border transition active:scale-95 disabled:opacity-40"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-input)' }}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        }

        if (field.type === 'boolean') {
          const checked = Boolean(raw);
          return (
            <div
              key={field.key}
              className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="min-w-0">
                <div className="text-base">{field.label}</div>
                {field.description && (
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {field.description}
                  </div>
                )}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={field.label}
                disabled={disabled}
                onClick={() => updateKey(field.key, !checked)}
                className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition disabled:opacity-50"
                style={{
                  borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: checked ? 'var(--accent-primary)' : 'var(--bg-input)'
                }}
              >
                <span
                  className="inline-block h-5 w-5 rounded-full transition-transform"
                  style={{
                    background: checked ? 'var(--text-inverse)' : 'var(--text-primary)',
                    transform: checked ? 'translateX(20px)' : 'translateX(0)'
                  }}
                />
              </button>
            </div>
          );
        }

        if (field.type === 'select') {
          const selected = typeof raw === 'string' ? raw : (field.options[0]?.value ?? '');
          return (
            <div
              key={field.key}
              className="rounded-xl border px-3.5 py-2.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="mb-1.5 text-base">{field.label}</div>
              <div className="relative">
                <select
                  disabled={disabled}
                  value={selected}
                  onChange={(e) => updateKey(field.key, e.target.value)}
                  className="cyber-input min-h-11 w-full appearance-none rounded-lg pl-3 pr-9 py-2 text-sm"
                >
                  {field.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
              </div>
            </div>
          );
        }

        const textVal = typeof raw === 'string' ? raw : '';
        return (
          <div
            key={field.key}
            className={`rounded-xl border px-3.5 py-2.5 ${TEXT_SPAN_CLASS_MAP[twoColumnAt]}`.trim()}
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div className="mb-1 text-base">{field.label}</div>
            {field.description && (
              <div className="mb-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                {field.description}
              </div>
            )}
            <input
              type="text"
              disabled={disabled}
              value={textVal}
              maxLength={field.maxLength ?? 40}
              placeholder={field.placeholder}
              onChange={(e) => updateKey(field.key, e.target.value)}
              className="cyber-input min-h-11 w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>
        );
      })}
    </div>
  );
}
