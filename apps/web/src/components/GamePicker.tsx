import { GAME_CATEGORIES, type GameCategory, type GameId } from '@xigames/shared';
import { ArrowRight, Clock, History, RotateCcw, Search, Users, X } from 'lucide-react';
import { useMemo, useState, type PointerEvent } from 'react';
import type { GameCatalogItem } from '../lib/api';
import { GameCoverBanner } from './GameCoverBanner';

function handleCardSpotlightMove(e: PointerEvent<HTMLButtonElement>) {
  if (e.pointerType !== 'mouse') return;
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
}

type PlayerRangeFilter = 'all' | '1-3' | '4-6' | '7+';

const PLAYER_RANGE_OPTIONS: readonly {
  id: PlayerRangeFilter;
  label: string;
  min: number;
  max: number;
}[] = [
  { id: 'all', label: '人数不限', min: 1, max: 99 },
  { id: '1-3', label: '1-3 人', min: 1, max: 3 },
  { id: '4-6', label: '4-6 人', min: 4, max: 6 },
  { id: '7+', label: '7 人+', min: 7, max: 99 }
];

export interface GamePickerProps {
  games: GameCatalogItem[];
  onSelect: (game: GameCatalogItem) => void;
  selectedGameId?: GameId;
  recentGameIds?: GameId[];
  playerCountContext?: number;
  actionLabel?: string;
  compact?: boolean;
}

export function GamePicker({
  games,
  onSelect,
  selectedGameId,
  recentGameIds = [],
  playerCountContext,
  actionLabel = '选择',
  compact = false
}: GamePickerProps) {
  const [category, setCategory] = useState<'all' | GameCategory>('all');
  const [playerRange, setPlayerRange] = useState<PlayerRangeFilter>('all');
  const [onlyFitContext, setOnlyFitContext] = useState(false);
  const [query, setQuery] = useState('');

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<GameCategory, number>> = {};
    for (const item of games) {
      counts[item.meta.category] = (counts[item.meta.category] ?? 0) + 1;
    }
    return counts;
  }, [games]);

  const visibleCategories = useMemo(
    () => GAME_CATEGORIES.filter((cat) => (categoryCounts[cat.id] ?? 0) > 0),
    [categoryCounts]
  );

  const recentGames = useMemo(() => {
    if (recentGameIds.length === 0) return [];
    const byId = new Map(games.map((item) => [item.meta.id, item]));
    return recentGameIds
      .map((id) => byId.get(id))
      .filter((item): item is GameCatalogItem => Boolean(item));
  }, [games, recentGameIds]);

  const normalizedQuery = query.trim().toLowerCase();
  const hasActiveFilters =
    category !== 'all' ||
    normalizedQuery.length > 0 ||
    (playerCountContext !== undefined ? onlyFitContext : playerRange !== 'all');

  const filteredGames = useMemo(() => {
    const rangeSpec = PLAYER_RANGE_OPTIONS.find((opt) => opt.id === playerRange);
    return games.filter((item) => {
      const { meta } = item;
      if (category !== 'all' && meta.category !== category) {
        return false;
      }

      if (playerCountContext !== undefined) {
        if (
          onlyFitContext &&
          (playerCountContext < meta.minPlayers || playerCountContext > meta.maxPlayers)
        ) {
          return false;
        }
      } else if (rangeSpec && rangeSpec.id !== 'all') {
        const overlaps = meta.minPlayers <= rangeSpec.max && meta.maxPlayers >= rangeSpec.min;
        if (!overlaps) return false;
      }

      if (normalizedQuery) {
        const haystack = [meta.name, meta.tagline, meta.description, ...meta.tags]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }

      return true;
    });
  }, [category, games, normalizedQuery, onlyFitContext, playerCountContext, playerRange]);

  const resetFilters = () => {
    setCategory('all');
    setPlayerRange('all');
    setOnlyFitContext(false);
    setQuery('');
  };

  const gridClass = compact
    ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 short-landscape:grid-cols-2 lg:grid-cols-3'
    : 'grid grid-cols-1 gap-3 sm:grid-cols-2 short-landscape:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className="min-h-9 shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition"
              style={{
                borderColor: category === 'all' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background:
                  category === 'all'
                    ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-elevated))'
                    : 'var(--bg-elevated)',
                color: category === 'all' ? 'var(--accent-primary)' : 'var(--text-primary)'
              }}
            >
              全部 ({games.length})
            </button>
            {visibleCategories.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className="min-h-9 shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: active
                      ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-elevated))'
                      : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-primary)'
                  }}
                >
                  {cat.label} ({categoryCounts[cat.id] ?? 0})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索游戏或标签"
              aria-label="搜索游戏"
              className={`cyber-input min-h-10 w-full rounded-xl py-2 pl-8 text-sm sm:text-base ${
                query ? 'pr-10' : 'pr-3.5'
              }`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清空搜索"
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
          {playerCountContext !== undefined ? (
            <button
              type="button"
              onClick={() => setOnlyFitContext((v) => !v)}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs transition"
              style={{
                borderColor: onlyFitContext ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: onlyFitContext
                  ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))'
                  : 'var(--bg-elevated)',
                color: onlyFitContext ? 'var(--accent-primary)' : 'var(--text-muted)'
              }}
            >
              <Users className="h-3 w-3" />
              <span>仅看适配当前 {playerCountContext} 人</span>
            </button>
          ) : (
            PLAYER_RANGE_OPTIONS.map((opt) => {
              const active = playerRange === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPlayerRange(opt.id)}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs transition"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: active
                      ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))'
                      : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                >
                  {opt.id === 'all' && <Users className="h-3 w-3" />}
                  <span>{opt.label}</span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {!hasActiveFilters && recentGames.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-2xl border px-3 py-2.5"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
        >
          <span
            className="inline-flex items-center gap-1 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <History className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
            最近开过
          </span>
          {recentGames.map((item) => (
            <button
              key={item.meta.id}
              type="button"
              onClick={() => onSelect(item)}
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition hover:opacity-90"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)'
              }}
            >
              <span>{item.meta.name}</span>
              <ArrowRight className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
            </button>
          ))}
        </div>
      )}

      {filteredGames.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-4 py-8 text-center"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
            没有找到符合当前筛选条件的游戏
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--accent-primary)'
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>重置筛选</span>
          </button>
        </div>
      ) : (
        <div className={gridClass}>
          {filteredGames.map((item) => {
            const { meta } = item;
            const isSelected = selectedGameId === meta.id;

            let fitBadge: { label: string; highlight: boolean } | null = null;
            if (playerCountContext !== undefined) {
              if (playerCountContext < meta.minPlayers) {
                fitBadge = {
                  label: `还差 ${meta.minPlayers - playerCountContext} 人`,
                  highlight: false
                };
              } else if (playerCountContext > meta.maxPlayers) {
                fitBadge = { label: '超出上限', highlight: false };
              } else {
                fitBadge = { label: '可开玩', highlight: true };
              }
            }

            const statusBadge = isSelected ? (
              <span
                className="shrink-0 rounded-full border px-2.5 py-0.5 text-xs backdrop-blur-md"
                style={{
                  borderColor: 'rgba(255, 250, 245, 0.35)',
                  background: 'var(--accent-primary)',
                  color: 'var(--text-inverse)'
                }}
              >
                当前
              </span>
            ) : fitBadge ? (
              <span
                className="shrink-0 rounded-full border px-2.5 py-0.5 text-xs backdrop-blur-md"
                style={{
                  borderColor: fitBadge.highlight
                    ? 'rgba(255, 250, 245, 0.38)'
                    : 'rgba(255, 250, 245, 0.22)',
                  background: fitBadge.highlight
                    ? 'rgba(194, 65, 12, 0.88)'
                    : 'rgba(43, 30, 22, 0.68)',
                  color: '#fffaf5'
                }}
              >
                {fitBadge.label}
              </span>
            ) : null;

            return (
              <button
                key={item.meta.id}
                type="button"
                onClick={() => onSelect(item)}
                onPointerMove={handleCardSpotlightMove}
                className="wood-interactive-card group flex h-full flex-col justify-between overflow-hidden rounded-2xl border text-left active:scale-[0.985]"
                style={{
                  borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: isSelected
                    ? 'color-mix(in srgb, var(--accent-primary) 9%, var(--bg-elevated))'
                    : 'var(--bg-elevated)',
                  boxShadow: isSelected
                    ? '0 0 0 1px color-mix(in srgb, var(--accent-primary) 40%, transparent), var(--glow-shadow)'
                    : 'var(--card-shadow)'
                }}
              >
                <div className="relative z-10 w-full">
                  <GameCoverBanner
                    gameId={meta.id}
                    gameName={meta.name}
                    heightClass={compact ? 'h-24' : 'h-32 sm:h-36'}
                    roundedClass="rounded-none"
                    aiPowered={Boolean(meta.aiPowered)}
                    topRight={statusBadge}
                    interactiveZoom
                  >
                    <div className="flex items-end justify-between gap-2">
                      <span
                        className="truncate text-base leading-6 drop-shadow-sm"
                        style={{ color: '#fffaf5' }}
                      >
                        {meta.name}
                      </span>
                    </div>
                  </GameCoverBanner>

                  <div className={`space-y-2 ${compact ? 'p-3' : 'p-3.5 sm:p-4'}`}>
                    <p
                      className="line-clamp-2 h-12 text-sm leading-6"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {meta.tagline}
                    </p>

                    {meta.tags.length > 0 && (
                      <div className="flex min-h-[26px] flex-wrap items-center gap-1.5">
                        {meta.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md border px-2 py-0.5 text-xs"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              background: 'var(--bg-surface)',
                              color: 'var(--text-muted)'
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className={`relative z-10 flex items-center justify-between gap-2 border-t text-xs ${
                    compact ? 'px-3 py-2.5' : 'px-3.5 py-2.5 sm:px-4'
                  }`}
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'color-mix(in srgb, var(--bg-canvas) 45%, var(--bg-elevated))'
                  }}
                >
                  <div
                    className="flex min-w-0 items-center gap-2.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                      <Users className="h-3.5 w-3.5 shrink-0" />
                      {meta.minPlayers}-{meta.maxPlayers} 人
                    </span>
                    <span className="inline-flex items-center gap-1 truncate tabular-nums">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      {meta.status === 'ready' ? meta.estimatedMinutes : '预览中'}
                    </span>
                  </div>

                  <span
                    className="inline-flex shrink-0 items-center gap-0.5"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {actionLabel && <span>{actionLabel}</span>}
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
