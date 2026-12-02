import type { GameConfigField } from '@xigames/shared';
import { Minus, Plus } from 'lucide-react';

interface DynamicConfigFormProps {
  fields: GameConfigField[];
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  disabled?: boolean;
  twoColumnAt?: 'none' | 'fold' | 'lg';
}

const GRID_CLASS_MAP: Record<NonNullable<DynamicConfigFormProps['twoColumnAt']>, string> = {
  none: 'grid grid-cols-1 gap-3',
  fold: 'grid grid-cols-1 gap-3 fold:grid-cols-2',
  lg: 'grid grid-cols-1 gap-3 lg:grid-cols-2'
};

const TEXT_SPAN_CLASS_MAP: Record<NonNullable<DynamicConfigFormProps['twoColumnAt']>, string> = {
  none: '',
  fold: 'fold:col-span-2',
  lg: 'lg:col-span-2'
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
                <div className="text-sm font-medium">{field.label}</div>
                {field.description && (
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {field.description}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={disabled || num <= field.min}
                  onClick={() => updateKey(field.key, Math.max(field.min, num - step))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border disabled:opacity-40"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-input)' }}
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-8 text-center font-mono text-sm font-bold">{num}</span>
                <button
                  type="button"
                  disabled={disabled || num >= field.max}
                  onClick={() => updateKey(field.key, Math.min(field.max, num + step))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border disabled:opacity-40"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-input)' }}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        }

        if (field.type === 'boolean') {
          const checked = Boolean(raw);
          return (
            <label
              key={field.key}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="min-w-0">
                <div className="text-sm font-medium">{field.label}</div>
                {field.description && (
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {field.description}
                  </div>
                )}
              </div>
              <input
                type="checkbox"
                disabled={disabled}
                checked={checked}
                onChange={(e) => updateKey(field.key, e.target.checked)}
                className="h-5 w-5 shrink-0 accent-cyan-400"
              />
            </label>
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
              <div className="mb-1.5 text-sm font-medium">{field.label}</div>
              <select
                disabled={disabled}
                value={selected}
                onChange={(e) => updateKey(field.key, e.target.value)}
                className="cyber-input w-full rounded-lg px-3 py-2 text-sm"
              >
                {field.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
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
            <div className="mb-1 text-sm font-medium">{field.label}</div>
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
              className="cyber-input w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>
        );
      })}
    </div>
  );
}
