import type { GameConfigField, GameId } from '@xigames/shared';
import {
  CODENAMES_THEME_PRESETS,
  FAKE_ARTIST_CATEGORY_PRESETS,
  TABOO_SCENE_PRESETS,
  UNDERCOVER_THEME_PRESETS,
  WAVELENGTH_THEME_PRESETS,
  resolveWavelengthRounds,
  parseCodenamesThemes,
  parseFakeArtistCategories,
  parseTabooDisplayTokens,
  parseUndercoverThemes,
  parseWavelengthThemes
} from '@xigames/games';
import { Minus, Plus } from 'lucide-react';

interface TextPresetConfig {
  anyLabel: string;
  options: readonly string[];
  parse: (raw: string) => string[];
}

const knowMeThemes: TextPresetConfig = {
  anyLabel: '不限主题',
  options: [
    '酒桌人性',
    '夫妻认知',
    '前任边界',
    '私房钱',
    '家庭关系',
    '亲密关系',
    '老友往事',
    '深夜话题'
  ],
  parse: parseWavelengthThemes
};
const TEXT_FIELD_PRESETS: Partial<Record<GameId, Record<string, TextPresetConfig>>> = {
  undercover: {
    theme: {
      anyLabel: '任意类型',
      options: UNDERCOVER_THEME_PRESETS,
      parse: parseUndercoverThemes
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
  wavelength: {
    theme: {
      anyLabel: '任意主题',
      options: WAVELENGTH_THEME_PRESETS,
      parse: parseWavelengthThemes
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
  const wavelength = gameId === 'wavelength' ? resolveWavelengthRounds(value, 0) : null;
  const numberBombStrictLocked =
    gameId === 'number-bomb' &&
    (value.playMode === 'skills' ||
      (typeof value.turnTimeLimitSec === 'string' && value.turnTimeLimitSec !== '0'));
  const isLocalMode = (mode: unknown) => mode === 'know_me' || mode === 'table';
  const updateKey = (key: string, nextVal: unknown) => {
    const forceNumberBombStrict =
      gameId === 'number-bomb' &&
      ((key === 'playMode' && nextVal === 'skills') ||
        (key === 'turnTimeLimitSec' && nextVal !== '0'));
    onChange({
      ...value,
      ...(wavelength &&
      key === 'targetMode' &&
      isLocalMode(nextVal) !== isLocalMode(value.targetMode)
        ? { theme: '' }
        : {}),
      ...(wavelength && key === 'roundMode' && nextVal === 'manual' && value.rounds === undefined
        ? { rounds: 4 }
        : {}),
      ...(wavelength &&
      ((key === 'tableVisibility' && nextVal === 'named') ||
        (key === 'targetMode' && nextVal !== 'table' && value.targetMode === 'table'))
        ? { guessAuthors: false }
        : {}),
      ...(forceNumberBombStrict ? { strictTurnOrder: true } : {}),
      [key]: nextVal
    });
  };

  return (
    <div className={GRID_CLASS_MAP[twoColumnAt]}>
      {fields.map((field) => {
        if (numberBombStrictLocked && field.key === 'strictTurnOrder') return null;
        if (wavelength && field.key === 'rounds' && wavelength.mode !== 'manual') return null;
        if (wavelength && (field.key === 'tableVisibility' || field.key === 'guessAuthors')) {
          if (
            value.targetMode !== 'table' ||
            (field.key === 'guessAuthors' && value.tableVisibility === 'named')
          )
            return null;
        }
        const raw = wavelength && field.key === 'roundMode' ? wavelength.mode : value[field.key];

        if (field.type === 'number') {
          const num =
            typeof raw === 'number'
              ? raw
              : wavelength && field.key === 'rounds'
                ? wavelength.rounds
                : field.min;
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
          const selected =
            gameId === 'fake-artist' && field.key === 'avoidFirstFake' && typeof raw === 'boolean'
              ? raw
                ? 'always'
                : 'off'
              : typeof raw === 'string'
                ? raw
                : (field.options[0]?.value ?? '');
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
        const localTheme = wavelength && isLocalMode(value.targetMode) && field.key === 'theme';
        const presetConfig = localTheme
          ? knowMeThemes
          : gameId
            ? TEXT_FIELD_PRESETS[gameId]?.[field.key]
            : undefined;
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
                  {localTheme ? '仅从本地专属题库抽题，可多选偏好' : field.description}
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
            {!localTheme && (
              <input
                type="text"
                disabled={disabled}
                value={textVal}
                maxLength={maxLength}
                placeholder={field.placeholder}
                onChange={(e) => updateKey(field.key, e.target.value)}
                className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3 py-2 text-sm"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
