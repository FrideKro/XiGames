import { GAME_CATEGORIES, type GameCategory, type GameId } from '@xigames/shared';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  Clock,
  History,
  LayoutGrid,
  List,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { GameCatalogItem } from '../lib/api';
import { triggerHaptic } from '../lib/haptics';
import {
  getSavedGamePickerPref,
  saveGamePickerPref,
  type GamePickerSortBy,
  type GamePickerViewMode
} from '../lib/storage';
import { GameCoverBanner } from './GameCoverBanner';
import { EmptyTabletopIllustration, GameEmblem } from './GameIcons';

function handleCardSpotlightMove(e: PointerEvent<HTMLButtonElement>) {
  if (e.pointerType !== 'mouse') return;
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
}

type PlayerRangeFilter = 'all' | 'duo' | '1-3' | '4-6' | '7+';

const PLAYER_RANGE_OPTIONS: readonly {
  id: PlayerRangeFilter;
  label: string;
  min: number;
  max: number;
}[] = [
  { id: 'all', label: '人数不限', min: 1, max: 99 },
  { id: 'duo', label: '双人专属', min: 1, max: 2 },
  { id: '1-3', label: '1-3 人', min: 1, max: 3 },
  { id: '4-6', label: '4-6 人', min: 4, max: 6 },
  { id: '7+', label: '7 人+', min: 7, max: 99 }
];

const SORT_OPTIONS: readonly {
  id: GamePickerSortBy;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'recommended', label: '推荐排序', shortLabel: '推荐' },
  { id: 'players-asc', label: '人数从少到多', shortLabel: '人数↑' },
  { id: 'players-desc', label: '人数从多到少', shortLabel: '人数↓' },
  { id: 'duration-asc', label: '时长从短到长', shortLabel: '时长↑' }
];

function parseEstimatedMinutes(raw: string): [number, number] {
  if (raw.includes('随时')) return [0, 0];
  const matches = raw.match(/\d+/g);
  if (!matches || matches.length === 0) return [999, 999];
  const first = Number(matches[0]);
  const second = matches[1] !== undefined ? Number(matches[1]) : first;
  return [Number.isFinite(first) ? first : 999, Number.isFinite(second) ? second : 999];
}

function isFitForPlayers(item: GameCatalogItem, playerCount: number): boolean {
  return playerCount >= item.meta.minPlayers && playerCount <= item.meta.maxPlayers;
}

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
  const savedPref = useMemo(() => getSavedGamePickerPref(), []);
  const [category, setCategory] = useState<'all' | GameCategory>('all');
  const [playerRange, setPlayerRange] = useState<PlayerRangeFilter>('all');
  const [onlyFitContext, setOnlyFitContext] = useState(false);
  const [onlyAi, setOnlyAi] = useState(false);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<GamePickerSortBy>(savedPref.sortBy);
  const [viewMode, setViewMode] = useState<GamePickerViewMode>(
    compact ? 'compact' : savedPref.viewMode
  );
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSortMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sortMenuOpen]);

  const updateSortBy = (nextSort: GamePickerSortBy) => {
    setSortBy(nextSort);
    setSortMenuOpen(false);
    saveGamePickerPref({ sortBy: nextSort, viewMode: compact ? savedPref.viewMode : viewMode });
  };

  const updateViewMode = (nextMode: GamePickerViewMode) => {
    setViewMode(nextMode);
    if (!compact) {
      saveGamePickerPref({ sortBy, viewMode: nextMode });
    }
  };

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<GameCategory, number>> = {};
    for (const item of games) {
      counts[item.meta.category] = (counts[item.meta.category] ?? 0) + 1;
    }
    return counts;
  }, [games]);

  const hasDuoGames = useMemo(() => games.some((item) => item.meta.maxPlayers === 2), [games]);
  const hasAiGames = useMemo(() => games.some((item) => Boolean(item.meta.aiPowered)), [games]);

  const visiblePlayerRanges = useMemo(
    () => PLAYER_RANGE_OPTIONS.filter((opt) => opt.id !== 'duo' || hasDuoGames),
    [hasDuoGames]
  );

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
    onlyAi ||
    normalizedQuery.length > 0 ||
    (playerCountContext !== undefined ? onlyFitContext : playerRange !== 'all');

  const filteredAndSortedGames = useMemo(() => {
    const rangeSpec = PLAYER_RANGE_OPTIONS.find((opt) => opt.id === playerRange);
    const filtered = games
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => {
        const { meta } = item;
        if (category !== 'all' && meta.category !== category) {
          return false;
        }

        if (onlyAi && !meta.aiPowered) {
          return false;
        }

        if (playerCountContext !== undefined) {
          if (onlyFitContext && !isFitForPlayers(item, playerCountContext)) {
            return false;
          }
        } else if (rangeSpec && rangeSpec.id !== 'all') {
          if (rangeSpec.id === 'duo') {
            if (meta.maxPlayers !== 2) return false;
          } else {
            const overlaps = meta.minPlayers <= rangeSpec.max && meta.maxPlayers >= rangeSpec.min;
            if (!overlaps) return false;
          }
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

    filtered.sort((a, b) => {
      if (sortBy === 'recommended') {
        if (playerCountContext !== undefined) {
          const aSelected = selectedGameId === a.item.meta.id ? 1 : 0;
          const bSelected = selectedGameId === b.item.meta.id ? 1 : 0;
          if (aSelected !== bSelected) return bSelected - aSelected;

          const aFit = isFitForPlayers(a.item, playerCountContext) ? 1 : 0;
          const bFit = isFitForPlayers(b.item, playerCountContext) ? 1 : 0;
          if (aFit !== bFit) return bFit - aFit;
        }
        return a.index - b.index;
      }

      if (sortBy === 'players-asc') {
        const minDiff = a.item.meta.minPlayers - b.item.meta.minPlayers;
        if (minDiff !== 0) return minDiff;
        const maxDiff = a.item.meta.maxPlayers - b.item.meta.maxPlayers;
        if (maxDiff !== 0) return maxDiff;
        return a.index - b.index;
      }

      if (sortBy === 'players-desc') {
        const maxDiff = b.item.meta.maxPlayers - a.item.meta.maxPlayers;
        if (maxDiff !== 0) return maxDiff;
        const minDiff = b.item.meta.minPlayers - a.item.meta.minPlayers;
        if (minDiff !== 0) return minDiff;
        return a.index - b.index;
      }

      const [aMin, aMax] = parseEstimatedMinutes(a.item.meta.estimatedMinutes);
      const [bMin, bMax] = parseEstimatedMinutes(b.item.meta.estimatedMinutes);
      if (aMin !== bMin) return aMin - bMin;
      if (aMax !== bMax) return aMax - bMax;
      return a.index - b.index;
    });

    return filtered.map(({ item }) => item);
  }, [
    category,
    games,
    normalizedQuery,
    onlyAi,
    onlyFitContext,
    playerCountContext,
    playerRange,
    selectedGameId,
    sortBy
  ]);

  const resetFilters = () => {
    setCategory('all');
    setPlayerRange('all');
    setOnlyFitContext(false);
    setOnlyAi(false);
    setQuery('');
  };

  const activeSortOption = SORT_OPTIONS.find((opt) => opt.id === sortBy) ?? SORT_OPTIONS[0]!;

  const gridClass =
    viewMode === 'compact'
      ? 'grid grid-cols-1 gap-2 sm:grid-cols-2'
      : compact
        ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 short-landscape:grid-cols-2 lg:grid-cols-3'
        : 'grid grid-cols-1 gap-3 sm:grid-cols-2 short-landscape:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
            <button
              type="button"
              onClick={(e) => {
                triggerHaptic('tap');
                setCategory('all');
                e.currentTarget.scrollIntoView?.({
                  block: 'nearest',
                  inline: 'center',
                  behavior: 'smooth'
                });
              }}
              className="min-h-10 sm:min-h-9 shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition"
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
                  onClick={(e) => {
                    triggerHaptic('tap');
                    setCategory(cat.id);
                    e.currentTarget.scrollIntoView?.({
                      block: 'nearest',
                      inline: 'center',
                      behavior: 'smooth'
                    });
                  }}
                  className="min-h-10 sm:min-h-9 shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition"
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

          <div className="relative w-full shrink-0 sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              enterKeyHint="search"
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
                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
            {playerCountContext !== undefined ? (
              <button
                type="button"
                onClick={(e) => {
                  triggerHaptic('tap');
                  setOnlyFitContext((v) => !v);
                  e.currentTarget.scrollIntoView?.({
                    block: 'nearest',
                    inline: 'center',
                    behavior: 'smooth'
                  });
                }}
                className="inline-flex min-h-10 sm:min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs transition"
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
              visiblePlayerRanges.map((opt) => {
                const active = playerRange === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={(e) => {
                      triggerHaptic('tap');
                      setPlayerRange(opt.id);
                      e.currentTarget.scrollIntoView?.({
                        block: 'nearest',
                        inline: 'center',
                        behavior: 'smooth'
                      });
                    }}
                    className="inline-flex min-h-10 sm:min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs transition"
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

            {hasAiGames && (
              <button
                type="button"
                onClick={(e) => {
                  triggerHaptic('tap');
                  setOnlyAi((v) => !v);
                  e.currentTarget.scrollIntoView?.({
                    block: 'nearest',
                    inline: 'center',
                    behavior: 'smooth'
                  });
                }}
                className="inline-flex min-h-10 sm:min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs transition"
                style={{
                  borderColor: onlyAi ? 'var(--accent-gold)' : 'var(--border-subtle)',
                  background: onlyAi
                    ? 'color-mix(in srgb, var(--accent-gold) 16%, var(--bg-elevated))'
                    : 'var(--bg-elevated)',
                  color: onlyAi ? 'var(--accent-gold)' : 'var(--text-muted)'
                }}
              >
                <Sparkles className="h-3 w-3" />
                <span>AI 赋能</span>
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
            <div className="relative" ref={sortMenuRef}>
              <button
                type="button"
                onClick={() => setSortMenuOpen((open) => !open)}
                aria-expanded={sortMenuOpen}
                aria-haspopup="listbox"
                aria-label="切换排序方式"
                className="inline-flex min-h-10 sm:min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition"
                style={{
                  borderColor:
                    sortBy !== 'recommended' || sortMenuOpen
                      ? 'var(--accent-primary)'
                      : 'var(--border-subtle)',
                  background:
                    sortBy !== 'recommended' || sortMenuOpen
                      ? 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated))'
                      : 'var(--bg-elevated)',
                  color:
                    sortBy !== 'recommended' || sortMenuOpen
                      ? 'var(--accent-primary)'
                      : 'var(--text-primary)'
                }}
              >
                <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
                <span className="xs:hidden">{activeSortOption.shortLabel}</span>
                <span className="hidden xs:inline">{activeSortOption.label}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    sortMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {sortMenuOpen && (
                <div
                  role="listbox"
                  aria-label="排序选项"
                  className="absolute left-0 top-full z-30 mt-1.5 w-40 overflow-hidden rounded-2xl border p-1 sm:left-auto sm:right-0"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    boxShadow: 'var(--card-shadow)'
                  }}
                >
                  {SORT_OPTIONS.map((opt) => {
                    const active = opt.id === sortBy;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => updateSortBy(opt.id)}
                        className="flex min-h-9 w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition"
                        style={{
                          background: active
                            ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                            : 'transparent',
                          color: active ? 'var(--accent-primary)' : 'var(--text-primary)'
                        }}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              className="inline-flex items-center rounded-full border p-0.5"
              role="group"
              aria-label="切换列表视图"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)'
              }}
            >
              <button
                type="button"
                onClick={() => updateViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
                aria-label="卡片视图"
                title="卡片视图"
                className="inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 py-1 text-xs transition"
                style={{
                  background:
                    viewMode === 'grid'
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                      : 'transparent',
                  color: viewMode === 'grid' ? 'var(--accent-primary)' : 'var(--text-muted)'
                }}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden xs:inline">卡片</span>
              </button>
              <button
                type="button"
                onClick={() => updateViewMode('compact')}
                aria-pressed={viewMode === 'compact'}
                aria-label="紧凑列表"
                title="紧凑列表"
                className="inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 py-1 text-xs transition"
                style={{
                  background:
                    viewMode === 'compact'
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                      : 'transparent',
                  color: viewMode === 'compact' ? 'var(--accent-primary)' : 'var(--text-muted)'
                }}
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden xs:inline">紧凑</span>
              </button>
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>
              共找到 {filteredAndSortedGames.length} / {games.length} 款游戏
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 transition hover:opacity-80"
              style={{ color: 'var(--accent-primary)' }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>重置筛选</span>
            </button>
          </div>
        )}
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

      {filteredAndSortedGames.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-4 py-8 text-center"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <EmptyTabletopIllustration variant="search" className="h-20 w-32" />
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
          {filteredAndSortedGames.map((item) => {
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

            const isMutedUnfit = Boolean(fitBadge && !fitBadge.highlight && !isSelected);

            if (viewMode === 'compact') {
              return (
                <button
                  key={item.meta.id}
                  type="button"
                  onClick={() => onSelect(item)}
                  onPointerMove={handleCardSpotlightMove}
                  className={`wood-interactive-card group flex items-center gap-3 overflow-hidden rounded-2xl border p-2.5 text-left active:scale-[0.985] ${
                    isMutedUnfit ? 'opacity-75 hover:opacity-100' : ''
                  }`}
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
                  <div className="relative z-10 shrink-0">
                    <GameCoverBanner
                      gameId={meta.id}
                      gameName={meta.name}
                      heightClass="h-16 w-20"
                      roundedClass="rounded-xl"
                      showSceneTag={false}
                      aiPowered={false}
                      interactiveZoom
                    />
                  </div>

                  <div className="relative z-10 min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <GameEmblem gameId={meta.id} className="h-3.5 w-3.5 shrink-0 opacity-85" />
                      <span
                        className="truncate text-sm sm:text-base"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {meta.name}
                      </span>
                      {meta.aiPowered && (
                        <span
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-xs"
                          style={{
                            borderColor: 'color-mix(in srgb, var(--accent-gold) 40%, transparent)',
                            background:
                              'color-mix(in srgb, var(--accent-gold) 14%, var(--bg-surface))',
                            color: 'var(--accent-gold)'
                          }}
                        >
                          <Sparkles className="h-3 w-3 shrink-0" />
                          <span>AI</span>
                        </span>
                      )}
                      {isSelected ? (
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-xs"
                          style={{
                            background: 'var(--accent-primary)',
                            color: 'var(--text-inverse)'
                          }}
                        >
                          当前
                        </span>
                      ) : fitBadge ? (
                        <span
                          className="shrink-0 rounded-full border px-2 py-0.5 text-xs"
                          style={{
                            borderColor: fitBadge.highlight
                              ? 'color-mix(in srgb, var(--accent-primary) 45%, transparent)'
                              : 'var(--border-subtle)',
                            background: fitBadge.highlight
                              ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-surface))'
                              : 'var(--bg-surface)',
                            color: fitBadge.highlight
                              ? 'var(--accent-primary)'
                              : 'var(--text-muted)'
                          }}
                        >
                          {fitBadge.label}
                        </span>
                      ) : null}
                    </div>

                    <p className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                      {meta.tagline}
                    </p>

                    <div
                      className="flex items-center gap-2.5 text-xs tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span className="inline-flex shrink-0 items-center gap-1">
                        <Users className="h-3 w-3 shrink-0" />
                        {meta.minPlayers}-{meta.maxPlayers} 人
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <Clock className="h-3 w-3 shrink-0" />
                        {meta.status === 'ready' ? meta.estimatedMinutes : '预览中'}
                      </span>
                    </div>
                  </div>

                  <span
                    className="relative z-10 inline-flex shrink-0 items-center gap-0.5 text-xs"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {actionLabel && <span>{actionLabel}</span>}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              );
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
                    ? 'rgba(185, 56, 21, 0.9)'
                    : 'rgba(42, 26, 17, 0.72)',
                  color: 'var(--text-on-wood)'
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
                className={`wood-interactive-card group flex h-full flex-col justify-between overflow-hidden rounded-2xl border text-left active:scale-[0.985] ${
                  isMutedUnfit ? 'opacity-75 hover:opacity-100' : ''
                }`}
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
                    <div
                      className="flex items-center gap-1.5"
                      style={{ color: 'var(--text-on-wood)' }}
                    >
                      <GameEmblem
                        gameId={meta.id}
                        className="h-4 w-4 shrink-0 opacity-90 drop-shadow-sm"
                      />
                      <span className="truncate text-base leading-6 drop-shadow-sm">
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
