import type { GameConfigField, GameId } from '@xigames/shared';
import {
  CODENAMES_THEME_PRESETS,
  DRAW_CHAIN_THEME_PRESETS,
  FAKE_ARTIST_CATEGORY_PRESETS,
  LOVE_AUCTION_THEME_PRESETS,
  SYNC_PICK_THEME_PRESETS,
  TABOO_SCENE_PRESETS,
  TURTLE_SOUP_GENRE_LABELS,
  TURTLE_SOUP_GENRE_PRESETS,
  UNDERCOVER_THEME_PRESETS,
  WAVELENGTH_THEME_PRESETS,
  parseCodenamesThemes,
  parseDrawChainThemes,
  parseFakeArtistCategories,
  parseLoveAuctionThemes,
  parseSyncPickThemes,
  parseTabooDisplayTokens,
  parseTurtleSoupGenrePreference,
  parseUndercoverThemes,
  parseWavelengthThemes
} from '@xigames/games';
import { Minus, Plus } from 'lucide-react';

interface TextPresetConfig {
  anyLabel: string;
  options: readonly string[];
  parse: (raw: string) => string[];
}

function parseTurtleSoupDisplayTokens(raw: string): string[] {
  const pref = parseTurtleSoupGenrePreference(raw);
  return [...pref.genres.map((g) => TURTLE_SOUP_GENRE_LABELS[g]), ...pref.customThemes];
}

const DEEP_TALK_THEME_PRESETS = [
  '暧昧试探',
  '初遇回忆',
  '异地恋日常',
  '三观与未来',
  '深夜慢聊'
] as const;

function parseDeepTalkThemes(raw: string): string[] {
  return raw
    .split(/[、,，/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const TEXT_FIELD_PRESETS: Partial<Record<GameId, Record<string, TextPresetConfig>>> = {
  undercover: {
    theme: {
      anyLabel: '任意类型',
      options: UNDERCOVER_THEME_PRESETS,
      parse: parseUndercoverThemes
    }
  },
  'turtle-soup': {
    genre: {
      anyLabel: '任意题材',
      options: TURTLE_SOUP_GENRE_PRESETS,
      parse: parseTurtleSoupDisplayTokens
    }
  },
  'taboo-head': {
    scene: {
      anyLabel: '任意场景',
      options: TABOO_SCENE_PRESETS,
      parse: parseTabooDisplayTokens
    }
  },
  codenames: {
    theme: {
      anyLabel: '任意主题',
      options: CODENAMES_THEME_PRESETS,
      parse: parseCodenamesThemes
    }
  },
  'fake-artist': {
    category: {
      anyLabel: '任意大类',
      options: FAKE_ARTIST_CATEGORY_PRESETS,
      parse: parseFakeArtistCategories
    }
  },
  'draw-chain': {
    theme: {
      anyLabel: '任意主题',
      options: DRAW_CHAIN_THEME_PRESETS,
      parse: parseDrawChainThemes
    }
  },
  wavelength: {
    theme: {
      anyLabel: '任意主题',
      options: WAVELENGTH_THEME_PRESETS,
      parse: parseWavelengthThemes
    }
  },
  'sync-pick': {
    theme: {
      anyLabel: '综合混搭',
      options: SYNC_PICK_THEME_PRESETS,
      parse: parseSyncPickThemes
    }
  },
  'love-auction': {
    theme: {
      anyLabel: '综合特权',
      options: LOVE_AUCTION_THEME_PRESETS,
      parse: parseLoveAuctionThemes
    }
  },
  'deep-talk': {
    theme: {
      anyLabel: '精选 36 问',
      options: DEEP_TALK_THEME_PRESETS,
      parse: parseDeepTalkThemes
    }
  }
};

interface DynamicConfigFormProps {
  gameId?: GameId;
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
  gameId,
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
              className="flex h-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 short-landscape:py-2.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="min-w-0">
                <div className="text-sm leading-5">{field.label}</div>
                {field.description && (
                  <div
                    className="mt-0.5 text-xs leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {field.description}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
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
                <span className="min-w-12 px-1 text-center font-mono text-sm tabular-nums">
                  {num}
                </span>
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
              className="flex h-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 short-landscape:py-2.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="min-w-0">
                <div className="text-sm leading-5">{field.label}</div>
                {field.description && (
                  <div
                    className="mt-0.5 text-xs leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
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
              className="flex h-full flex-col justify-between gap-2 rounded-2xl border px-4 py-3 short-landscape:py-2.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="min-w-0">
                <div className="text-sm leading-5">{field.label}</div>
                {field.description && (
                  <div
                    className="mt-0.5 text-xs leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {field.description}
                  </div>
                )}
              </div>
              <select
                disabled={disabled}
                value={selected}
                onChange={(e) => updateKey(field.key, e.target.value)}
                className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3 py-2 text-sm"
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
        const maxLength = field.maxLength ?? 40;
        const presetConfig = gameId ? TEXT_FIELD_PRESETS[gameId]?.[field.key] : undefined;
        const selectedTokens = presetConfig ? presetConfig.parse(textVal) : [];
        const isAnySelected = selectedTokens.length === 0;

        const handleTogglePreset = (option: string) => {
          if (selectedTokens.includes(option)) {
            updateKey(field.key, selectedTokens.filter((item) => item !== option).join('、'));
            return;
          }
          const nextValue = [...selectedTokens, option].join('、');
          if (nextValue.length <= maxLength) {
            updateKey(field.key, nextValue);
          }
        };

        return (
          <div
            key={field.key}
            className={`space-y-2 rounded-2xl border px-4 py-3 short-landscape:py-2.5 ${TEXT_SPAN_CLASS_MAP[twoColumnAt]}`.trim()}
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div className="min-w-0">
              <div className="text-sm leading-5">{field.label}</div>
              {field.description && (
                <div
                  className="mt-0.5 text-xs leading-relaxed"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {field.description}
                </div>
              )}
            </div>
            {presetConfig && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={isAnySelected}
                  onClick={() => updateKey(field.key, '')}
                  className="min-h-8 rounded-full border px-3 py-1 text-xs transition active:scale-95 disabled:opacity-40"
                  style={{
                    borderColor: isAnySelected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: isAnySelected
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                      : 'var(--bg-input)',
                    color: isAnySelected ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                >
                  {presetConfig.anyLabel}
                </button>
                {presetConfig.options.map((opt) => {
                  const active = selectedTokens.includes(opt);
                  const wouldExceed =
                    !active && [...selectedTokens, opt].join('、').length > maxLength;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={disabled || wouldExceed}
                      aria-pressed={active}
                      onClick={() => handleTogglePreset(opt)}
                      className="min-h-8 rounded-full border px-3 py-1 text-xs transition active:scale-95 disabled:opacity-40"
                      style={{
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        background: active
                          ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                          : 'var(--bg-input)',
                        color: active ? 'var(--accent-primary)' : 'var(--text-muted)'
                      }}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}
            <input
              type="text"
              disabled={disabled}
              value={textVal}
              maxLength={maxLength}
              placeholder={field.placeholder}
              onChange={(e) => updateKey(field.key, e.target.value)}
              className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
        );
      })}
    </div>
  );
}
