import {
  CODENAMES_THEME_PRESETS,
  FAKE_ARTIST_CATEGORY_PRESETS,
  TABOO_SCENE_PRESETS,
  TURTLE_SOUP_GENRE_OPTIONS,
  UNDERCOVER_THEME_PRESETS
} from '@xigames/games';
import { Database, EyeOff, Loader2, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router';
import { ModalSheet } from '../../components/ModalSheet';
import {
  type AdminStatsResponse,
  type AiEndpointHealth,
  type AiEndpointRole,
  type AiEndpointStatus,
  type ExpandWordBankPayload,
  type ExpandWordBankResponse,
  type WordBankKey,
  api
} from '../../lib/api';
import { useSiteStore } from '../../stores/siteStore';

const WORD_BANK_ITEMS: Array<{ key: WordBankKey; label: string }> = [
  { key: 'wordPairs', label: '谁是卧底' },
  { key: 'turtleSoups', label: '海龟汤' },
  { key: 'bluffQuestions', label: '瞎掰王' },
  { key: 'truthOrDarePrompts', label: '真心话大冒险' },
  { key: 'tabooCards', label: '禁忌词' },
  { key: 'codenamesWords', label: '行动代号' },
  { key: 'fakeArtistWords', label: '卧底画画' }
];

const EXPAND_COUNT_OPTIONS: Record<WordBankKey, number[]> = {
  wordPairs: [5, 10, 15],
  turtleSoups: [1, 3, 5],
  bluffQuestions: [5, 8, 10],
  truthOrDarePrompts: [6, 10, 15],
  tabooCards: [8, 12, 20],
  codenamesWords: [15, 25, 35],
  fakeArtistWords: [10, 15, 25]
};

const DEFAULT_EXPAND_COUNT: Record<WordBankKey, number> = {
  wordPairs: 10,
  turtleSoups: 3,
  bluffQuestions: 8,
  truthOrDarePrompts: 10,
  tabooCards: 12,
  codenamesWords: 25,
  fakeArtistWords: 15
};

const TOD_RELATION_OPTIONS: Array<{
  value: NonNullable<ExpandWordBankPayload['relation']>;
  label: string;
}> = [
  { value: 'all', label: '不限' },
  { value: 'friends', label: '普通朋友' },
  { value: 'besties', label: '熟人死党' },
  { value: 'couple', label: '情侣升温' },
  { value: 'drinking', label: '微醺酒局' }
];

function getEndpointHealthBadge(
  health: AiEndpointHealth,
  cooldownRemainingMs: number
): { label: string; color: string } {
  switch (health) {
    case 'healthy':
      return { label: '正常', color: 'var(--accent-primary)' };
    case 'degraded':
      return { label: '异常波动', color: 'var(--accent-gold)' };
    case 'cooldown': {
      const remainSec = Math.max(1, Math.ceil(cooldownRemainingMs / 1000));
      return { label: `冷却中（约 ${remainSec}s）`, color: 'var(--accent-danger)' };
    }
    case 'unconfigured':
    default:
      return { label: '未配置', color: 'var(--text-muted)' };
  }
}

function getAiServiceBadge(ai: AdminStatsResponse['ai']): { label: string; color: string } {
  if (!ai.configured) {
    return { label: '未配置', color: 'var(--text-muted)' };
  }
  if (ai.failoverActive && ai.primary.configured) {
    return { label: '备节点接管中', color: 'var(--accent-danger)' };
  }
  if (ai.primary.configured && ai.backup.configured) {
    return { label: '主备就绪', color: 'var(--accent-gold)' };
  }
  return { label: '已连接', color: 'var(--accent-gold)' };
}

function formatTimeoutSec(ms: number): string {
  const sec = ms / 1000;
  return Number.isInteger(sec) ? `${sec}s` : `${sec.toFixed(1)}s`;
}

export function AdminSettingsPage() {
  const role = useSiteStore((s) => s.role);
  const hideSite = useSiteStore((s) => s.hideSite);
  const setHideSite = useSiteStore((s) => s.setHideSite);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [stats, setStats] = useState<AdminStatsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [statsError, setStatsError] = useState('');

  const [expandTarget, setExpandTarget] = useState<{ key: WordBankKey; label: string } | null>(
    null
  );
  const [expandCount, setExpandCount] = useState(10);
  const [expandTheme, setExpandTheme] = useState('');
  const [expandQuestionType, setExpandQuestionType] =
    useState<NonNullable<ExpandWordBankPayload['questionType']>>('mixed');
  const [expandChoice, setExpandChoice] =
    useState<NonNullable<ExpandWordBankPayload['choice']>>('mixed');
  const [expandRelation, setExpandRelation] =
    useState<NonNullable<ExpandWordBankPayload['relation']>>('all');
  const [expandIntensity, setExpandIntensity] =
    useState<NonNullable<ExpandWordBankPayload['intensity']>>('mixed');
  const [expandCardMode, setExpandCardMode] =
    useState<NonNullable<ExpandWordBankPayload['cardMode']>>('mixed');
  const [expanding, setExpanding] = useState(false);
  const [expandError, setExpandError] = useState('');
  const [expandResult, setExpandResult] = useState<ExpandWordBankResponse | null>(null);

  useEffect(() => {
    if (role !== 'admin') return;
    let active = true;

    api
      .getAdminSettings()
      .then((res) => {
        if (!active) return;
        setHideSite(res.settings.hideSite);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : '读取系统设置失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    api
      .getAdminStats()
      .then((res) => {
        if (!active) return;
        setStats(res);
      })
      .catch((err) => {
        if (!active) return;
        setStatsError(err instanceof Error ? err.message : '读取 AI 与词库统计失败');
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [role, setHideSite]);

  const handleRefreshStats = useCallback(async () => {
    if (statsLoading || refreshingStats) return;
    setRefreshingStats(true);
    setStatsError('');
    try {
      const res = await api.getAdminStats();
      setStats(res);
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : '刷新 AI 与词库统计失败');
    } finally {
      setRefreshingStats(false);
    }
  }, [refreshingStats, statsLoading]);

  const bankSummary = useMemo(() => {
    if (!stats) {
      return { totalEntries: 0, totalAiEntries: 0 };
    }
    return WORD_BANK_ITEMS.reduce(
      (acc, item) => {
        const entry = stats[item.key];
        return {
          totalEntries: acc.totalEntries + entry.total,
          totalAiEntries: acc.totalAiEntries + entry.aiCount
        };
      },
      { totalEntries: 0, totalAiEntries: 0 }
    );
  }, [stats]);

  if (role !== 'admin') {
    return <Navigate to="/admin/rooms" replace />;
  }

  const openExpandModal = (item: { key: WordBankKey; label: string }) => {
    setExpandTarget(item);
    setExpandCount(DEFAULT_EXPAND_COUNT[item.key]);
    setExpandTheme('');
    setExpandQuestionType('mixed');
    setExpandChoice('mixed');
    setExpandRelation('all');
    setExpandIntensity('mixed');
    setExpandCardMode('mixed');
    setExpandError('');
    setExpandResult(null);
  };

  const closeExpandModal = () => {
    if (expanding) return;
    setExpandTarget(null);
  };

  const handleToggleThemePreset = (token: string) => {
    setExpandTheme((prev) => {
      const parts = prev
        .split(/[、,，/]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const exists = parts.includes(token);
      const next = exists ? parts.filter((s) => s !== token) : [...parts, token];
      return next.join('、');
    });
  };

  const handleExpandSubmit = async () => {
    if (!expandTarget || expanding) return;
    setExpanding(true);
    setExpandError('');

    const payload: ExpandWordBankPayload = {
      bank: expandTarget.key,
      count: expandCount
    };

    if (
      expandTarget.key === 'wordPairs' ||
      expandTarget.key === 'turtleSoups' ||
      expandTarget.key === 'tabooCards' ||
      expandTarget.key === 'codenamesWords' ||
      expandTarget.key === 'fakeArtistWords'
    ) {
      const trimmedTheme = expandTheme.trim();
      if (trimmedTheme) payload.theme = trimmedTheme;
    }

    if (expandTarget.key === 'bluffQuestions') {
      payload.questionType = expandQuestionType;
    }

    if (expandTarget.key === 'truthOrDarePrompts') {
      payload.choice = expandChoice;
      payload.relation = expandRelation;
      payload.intensity = expandIntensity;
    }

    if (expandTarget.key === 'tabooCards') {
      payload.cardMode = expandCardMode;
    }

    try {
      const res = await api.expandWordBank(payload);
      setExpandResult(res);
      setStats((prev) => (prev ? { ...prev, [res.bank]: res.stats } : prev));
    } catch (err) {
      setExpandError(err instanceof Error ? err.message : '扩展词库失败');
    } finally {
      setExpanding(false);
    }
  };

  const handleToggleHideSite = async () => {
    if (saving || loading) return;
    const nextValue = !hideSite;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await api.updateAdminSettings({ hideSite: nextValue });
      setHideSite(res.settings.hideSite);
      setNotice(
        res.settings.hideSite
          ? '已开启隐藏站点，对外仅显示极简登录页'
          : '已关闭隐藏站点，首页与公开入口已恢复'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存设置失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 short-landscape:space-y-3">
      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        <div className="mb-4 short-landscape:mb-3">
          <h1 className="text-lg">系统设置</h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            管理站点访问、AI 服务状态与各游戏沉淀词库
          </p>
        </div>

        <div className="space-y-3">
          <div
            className="flex flex-col gap-4 rounded-2xl border p-4 short-landscape:p-3.5 sm:flex-row short-landscape:flex-row sm:items-center short-landscape:items-center sm:justify-between short-landscape:justify-between"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <EyeOff className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <span className="text-base">隐藏站点</span>
                <span
                  className="rounded-full border px-2.5 py-0.5 text-xs"
                  style={{
                    borderColor: hideSite ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    color: hideSite ? 'var(--accent-primary)' : 'var(--text-muted)',
                    background: hideSite
                      ? 'color-mix(in srgb, var(--accent-primary) 12%, transparent)'
                      : 'transparent'
                  }}
                >
                  {loading ? '读取中...' : hideSite ? '已开启' : '未开启'}
                </span>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                开启后完全不对外展示首页、站点标题、图标与公开目录，未登录访问默认仅显示极简登录页；已分享邀请链接的好友仍可正常扫码进房游玩
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={hideSite}
              aria-label="隐藏站点"
              disabled={loading || saving}
              onClick={() => void handleToggleHideSite()}
              className="relative inline-flex h-7 w-12 shrink-0 items-center self-end rounded-full border p-0.5 transition active:scale-95 disabled:opacity-60 sm:self-center short-landscape:self-center"
              style={{
                borderColor: hideSite ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: hideSite ? 'var(--accent-primary)' : 'var(--bg-input)'
              }}
            >
              <span
                className="inline-block h-5 w-5 rounded-full transition-transform"
                style={{
                  background: hideSite ? 'var(--text-inverse)' : 'var(--text-primary)',
                  transform: hideSite ? 'translateX(20px)' : 'translateX(0)'
                }}
              />
            </button>
          </div>
        </div>

        {error && (
          <div
            className="mt-4 rounded-xl border px-3.5 py-2.5 text-sm"
            style={{
              borderColor: 'var(--accent-danger)',
              color: 'var(--accent-danger)',
              background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
            }}
          >
            {error}
          </div>
        )}

        {notice && !error && (
          <div
            className="mt-4 rounded-xl border px-3.5 py-2.5 text-sm"
            style={{
              borderColor: 'var(--border-glow)',
              color: 'var(--accent-primary)',
              background: 'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
            }}
          >
            {notice}
          </div>
        )}
      </section>

      <section className="cyber-card rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        {(() => {
          const serviceBadge = stats ? getAiServiceBadge(stats.ai) : null;
          return (
            <div className="mb-4 short-landscape:mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles
                  className="h-4 w-4 shrink-0"
                  style={{
                    color: stats?.ai.configured ? serviceBadge?.color : 'var(--text-muted)'
                  }}
                />
                <h2 className="text-base">AI 服务</h2>
                <span
                  className="rounded-full border px-2.5 py-0.5 text-xs"
                  style={{
                    borderColor: statsLoading
                      ? 'var(--border-subtle)'
                      : (serviceBadge?.color ?? 'var(--border-subtle)'),
                    color: statsLoading
                      ? 'var(--text-muted)'
                      : (serviceBadge?.color ?? 'var(--text-muted)'),
                    background:
                      !statsLoading && stats?.ai.configured && serviceBadge
                        ? `color-mix(in srgb, ${serviceBadge.color} 12%, transparent)`
                        : 'transparent'
                  }}
                >
                  {statsLoading ? '读取中...' : (serviceBadge?.label ?? '未配置')}
                </span>
              </div>

              <button
                type="button"
                disabled={statsLoading || refreshingStats}
                onClick={() => void handleRefreshStats()}
                className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm transition active:scale-95 disabled:opacity-60"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${statsLoading || refreshingStats ? 'animate-spin' : ''}`}
                  style={{ color: 'var(--accent-primary)' }}
                />
                <span>刷新状态</span>
              </button>
            </div>
          );
        })()}

        {statsError ? (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-sm"
            style={{
              borderColor: 'var(--accent-danger)',
              color: 'var(--accent-danger)',
              background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
            }}
          >
            {statsError}
          </div>
        ) : statsLoading && !stats ? (
          <div className="py-4 text-sm" style={{ color: 'var(--text-muted)' }}>
            正在读取 AI 服务状态...
          </div>
        ) : stats ? (
          <div className="space-y-3">
            <div
              className="space-y-2 rounded-2xl border p-4 short-landscape:p-3.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {!stats.ai.configured
                  ? '未配置 Key，对局将自动使用内置词库'
                  : stats.ai.primary.configured && stats.ai.backup.configured
                    ? stats.ai.failoverActive
                      ? `主节点异常冷却中，已自动切换备节点 ${stats.ai.model}（连续失败 ${stats.ai.failoverThreshold} 次后冷却 ${formatTimeoutSec(stats.ai.failoverCooldownMs)}）`
                      : `主节点 ${stats.ai.model} 运行中，连续失败 ${stats.ai.failoverThreshold} 次后自动切备并冷却 ${formatTimeoutSec(stats.ai.failoverCooldownMs)}，双节点均不可用时自动降级本地词库`
                    : `已连接${stats.ai.activeRole === 'backup' ? '备节点' : ''}模型 ${stats.ai.model}，支持实时生成题库并自动沉淀至本地数据库`}
              </p>

              {stats.ai.configured && (
                <div
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  <span>
                    请求超时{' '}
                    <span style={{ color: 'var(--text-primary)' }}>
                      {formatTimeoutSec(stats.ai.timeoutMs)}
                    </span>
                  </span>
                  <span>
                    思考模式{' '}
                    <span style={{ color: 'var(--text-primary)' }}>
                      {stats.ai.disableThinking ? '已关闭' : '默认'}
                    </span>
                  </span>
                  {stats.ai.primary.configured && stats.ai.backup.configured && (
                    <span>
                      熔断{' '}
                      <span style={{ color: 'var(--text-primary)' }}>
                        失败 {stats.ai.failoverThreshold} 次冷却{' '}
                        {formatTimeoutSec(stats.ai.failoverCooldownMs)}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  { role: 'primary' as AiEndpointRole, title: '主节点', data: stats.ai.primary },
                  { role: 'backup' as AiEndpointRole, title: '备节点', data: stats.ai.backup }
                ] as Array<{ role: AiEndpointRole; title: string; data: AiEndpointStatus }>
              ).map(({ role: nodeRole, title, data }) => {
                const isActive = stats.ai.activeRole === nodeRole && data.configured;
                const badge = getEndpointHealthBadge(data.health, data.cooldownRemainingMs);
                const showError =
                  (data.health === 'degraded' || data.health === 'cooldown') &&
                  Boolean(data.lastError);

                return (
                  <div
                    key={nodeRole}
                    className="flex flex-col justify-between gap-3 rounded-2xl border p-4 short-landscape:p-3.5"
                    style={{
                      borderColor: isActive ? 'var(--border-glow)' : 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                            {title}
                          </span>
                          {isActive && (
                            <span
                              className="rounded-full border px-2 py-0.5 text-xs"
                              style={{
                                borderColor: 'var(--accent-primary)',
                                color: 'var(--accent-primary)',
                                background:
                                  'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
                              }}
                            >
                              当前生效
                            </span>
                          )}
                        </div>

                        <span
                          className="rounded-full border px-2.5 py-0.5 text-xs"
                          style={{
                            borderColor:
                              data.health === 'unconfigured' ? 'var(--border-subtle)' : badge.color,
                            color: badge.color,
                            background:
                              data.health === 'unconfigured'
                                ? 'transparent'
                                : `color-mix(in srgb, ${badge.color} 10%, transparent)`
                          }}
                        >
                          {badge.label}
                        </span>
                      </div>

                      {data.configured ? (
                        <div
                          className="grid grid-cols-1 gap-2 border-t pt-3 text-xs"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                              模型名称
                            </span>
                            <span
                              className="font-mono break-all text-right"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {data.model}
                            </span>
                          </div>
                          <div className="flex items-start justify-between gap-3">
                            <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                              接口地址
                            </span>
                            <span
                              className="font-mono break-all text-right"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {data.baseUrl}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div
                          className="border-t pt-3 text-xs leading-relaxed"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)'
                          }}
                        >
                          {nodeRole === 'backup'
                            ? '可在环境变量配置 AI_BACKUP_API_KEY 启用主备容灾'
                            : '未配置 AI_API_KEY'}
                        </div>
                      )}
                    </div>

                    {showError && (
                      <div
                        className="rounded-xl border px-3 py-2 text-xs leading-relaxed break-all"
                        style={{
                          borderColor:
                            data.health === 'cooldown'
                              ? 'var(--accent-danger)'
                              : 'var(--accent-gold)',
                          color:
                            data.health === 'cooldown'
                              ? 'var(--accent-danger)'
                              : 'var(--accent-gold)',
                          background:
                            data.health === 'cooldown'
                              ? 'color-mix(in srgb, var(--accent-danger) 8%, transparent)'
                              : 'color-mix(in srgb, var(--accent-gold) 8%, transparent)'
                        }}
                      >
                        连续失败 {data.consecutiveFailures} 次：{data.lastError}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      <section className="cyber-card rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        <div className="mb-4 short-landscape:mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-base">沉淀词库</h2>
          </div>

          {stats && (
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              共 <span style={{ color: 'var(--text-primary)' }}>{bankSummary.totalEntries}</span> 条
              · AI 沉淀{' '}
              <span style={{ color: 'var(--accent-gold)' }}>{bankSummary.totalAiEntries}</span> 条
            </div>
          )}
        </div>

        {statsError ? (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-sm"
            style={{
              borderColor: 'var(--accent-danger)',
              color: 'var(--accent-danger)',
              background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
            }}
          >
            {statsError}
          </div>
        ) : statsLoading && !stats ? (
          <div className="py-4 text-sm" style={{ color: 'var(--text-muted)' }}>
            正在加载词库统计...
          </div>
        ) : stats ? (
          <div className="grid grid-cols-2 gap-3 fold:grid-cols-3 short-landscape:grid-cols-3">
            {WORD_BANK_ITEMS.map((item) => {
              const entry = stats[item.key];
              const canExpand = Boolean(stats.ai.configured);
              return (
                <div
                  key={item.key}
                  className="flex flex-col justify-between gap-3 rounded-2xl border p-3.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                        {item.label}
                      </div>
                      <button
                        type="button"
                        disabled={!canExpand}
                        onClick={() => openExpandModal(item)}
                        title={canExpand ? `通过 AI 扩展${item.label}词库` : '请先配置 AI Key'}
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
                        style={{
                          borderColor: canExpand ? 'var(--border-glow)' : 'var(--border-subtle)',
                          color: canExpand ? 'var(--accent-primary)' : 'var(--text-muted)',
                          background: canExpand
                            ? 'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
                            : 'transparent'
                        }}
                      >
                        <Wand2 className="h-3 w-3" />
                        <span>扩展</span>
                      </button>
                    </div>
                    <div
                      className="mt-1.5 font-mono text-lg"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {entry.total}
                    </div>
                    <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      内置 {entry.builtinCount} · AI {entry.aiCount}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {stats && !stats.ai.configured && (
          <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
            未配置 AI Key 时无法使用提前扩展词库功能
          </p>
        )}
      </section>

      <ModalSheet
        open={Boolean(expandTarget)}
        onClose={closeExpandModal}
        title={expandTarget ? `扩展「${expandTarget.label}」词库` : ''}
        subtitle="通过 AI 批量生成并自动去重沉淀到本地词库，新词条将在后续对局中优先抽取"
        disableBackdropClose={expanding}
      >
        {expandTarget && (
          <div className="space-y-4">
            {stats && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-muted)'
                }}
              >
                <span>当前库存</span>
                <span>
                  共{' '}
                  <span className="font-mono" style={{ color: 'var(--text-primary)' }}>
                    {stats[expandTarget.key].total}
                  </span>{' '}
                  条（内置 {stats[expandTarget.key].builtinCount} · AI{' '}
                  <span style={{ color: 'var(--accent-gold)' }}>
                    {stats[expandTarget.key].aiCount}
                  </span>
                  ）
                </span>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                本次扩展数量
              </div>
              <div className="grid grid-cols-3 gap-2">
                {EXPAND_COUNT_OPTIONS[expandTarget.key].map((num) => {
                  const active = expandCount === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={expanding}
                      onClick={() => setExpandCount(num)}
                      className="min-h-10 rounded-xl border px-3 py-2 text-sm transition active:scale-95 disabled:opacity-60"
                      style={{
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                        background: active
                          ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                          : 'var(--bg-elevated)'
                      }}
                    >
                      {num} 条
                    </button>
                  );
                })}
              </div>
            </div>

            {expandTarget.key === 'wordPairs' && (
              <div className="space-y-2">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  主题偏好（可选，留空为随机热门）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {UNDERCOVER_THEME_PRESETS.map((preset) => {
                    const selected = expandTheme
                      .split(/[、,，/]+/)
                      .map((s) => s.trim())
                      .includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={expanding}
                        onClick={() => handleToggleThemePreset(preset)}
                        className="rounded-full border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-60"
                        style={{
                          borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: selected ? 'var(--accent-primary)' : 'var(--text-muted)',
                          background: selected
                            ? 'color-mix(in srgb, var(--accent-primary) 12%, transparent)'
                            : 'var(--bg-elevated)'
                        }}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={expandTheme}
                  disabled={expanding}
                  onChange={(e) => setExpandTheme(e.target.value)}
                  placeholder="例如：日常美食、二次元动漫"
                  maxLength={80}
                  className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            {expandTarget.key === 'turtleSoups' && (
              <div className="space-y-2">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  题材偏好（可选，留空为混合题材）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TURTLE_SOUP_GENRE_OPTIONS.map((opt) => {
                    const selected = expandTheme
                      .split(/[、,，/]+/)
                      .map((s) => s.trim())
                      .includes(opt.label);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={expanding}
                        onClick={() => handleToggleThemePreset(opt.label)}
                        className="rounded-full border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-60"
                        style={{
                          borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: selected ? 'var(--accent-primary)' : 'var(--text-muted)',
                          background: selected
                            ? 'color-mix(in srgb, var(--accent-primary) 12%, transparent)'
                            : 'var(--bg-elevated)'
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={expandTheme}
                  disabled={expanding}
                  onChange={(e) => setExpandTheme(e.target.value)}
                  placeholder="可输入自定义题材，如：校园怪谈"
                  maxLength={80}
                  className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            {expandTarget.key === 'bluffQuestions' && (
              <div className="space-y-2">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  题型分布
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'mixed', label: '混合题型' },
                      { value: 'rare-word', label: '生僻词释义' },
                      { value: 'trivia', label: '离谱冷知识' }
                    ] as const
                  ).map((opt) => {
                    const active = expandQuestionType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={expanding}
                        onClick={() => setExpandQuestionType(opt.value)}
                        className="min-h-10 rounded-xl border px-2 py-2 text-xs transition active:scale-95 disabled:opacity-60"
                        style={{
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                          background: active
                            ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                            : 'var(--bg-elevated)'
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {expandTarget.key === 'truthOrDarePrompts' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    题型
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { value: 'mixed', label: '混合' },
                        { value: 'truth', label: '真心话' },
                        { value: 'dare', label: '大冒险' }
                      ] as const
                    ).map((opt) => {
                      const active = expandChoice === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={expanding}
                          onClick={() => setExpandChoice(opt.value)}
                          className="min-h-9 rounded-xl border px-2 py-1.5 text-xs transition active:scale-95 disabled:opacity-60"
                          style={{
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                            background: active
                              ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                              : 'var(--bg-elevated)'
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    聚会关系
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {TOD_RELATION_OPTIONS.map((opt) => {
                      const active = expandRelation === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={expanding}
                          onClick={() => setExpandRelation(opt.value)}
                          className="rounded-full border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-60"
                          style={{
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                            background: active
                              ? 'color-mix(in srgb, var(--accent-primary) 12%, transparent)'
                              : 'var(--bg-elevated)'
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    尺度档位
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { value: 'mixed', label: '混合' },
                        { value: 'mild', label: '温和轻松' },
                        { value: 'spicy', label: '刺激加码' }
                      ] as const
                    ).map((opt) => {
                      const active = expandIntensity === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={expanding}
                          onClick={() => setExpandIntensity(opt.value)}
                          className="min-h-9 rounded-xl border px-2 py-1.5 text-xs transition active:scale-95 disabled:opacity-60"
                          style={{
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                            background: active
                              ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                              : 'var(--bg-elevated)'
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {expandTarget.key === 'tabooCards' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    禁忌卡类型
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { value: 'mixed', label: '词+动作混合' },
                        { value: 'word', label: '仅禁忌词' },
                        { value: 'action', label: '仅禁忌动作' }
                      ] as const
                    ).map((opt) => {
                      const active = expandCardMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={expanding}
                          onClick={() => setExpandCardMode(opt.value)}
                          className="min-h-9 rounded-xl border px-2 py-1.5 text-xs transition active:scale-95 disabled:opacity-60"
                          style={{
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                            background: active
                              ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                              : 'var(--bg-elevated)'
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    适用场景（可选，留空为通用聚会）
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {TABOO_SCENE_PRESETS.map((preset) => {
                      const selected = expandTheme
                        .split(/[、,，/]+/)
                        .map((s) => s.trim())
                        .includes(preset);
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={expanding}
                          onClick={() => handleToggleThemePreset(preset)}
                          className="rounded-full border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-60"
                          style={{
                            borderColor: selected
                              ? 'var(--accent-primary)'
                              : 'var(--border-subtle)',
                            color: selected ? 'var(--accent-primary)' : 'var(--text-muted)',
                            background: selected
                              ? 'color-mix(in srgb, var(--accent-primary) 12%, transparent)'
                              : 'var(--bg-elevated)'
                          }}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={expandTheme}
                    disabled={expanding}
                    onChange={(e) => setExpandTheme(e.target.value)}
                    placeholder="例如：饭局聚餐、熟人互损"
                    maxLength={80}
                    className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            {expandTarget.key === 'codenamesWords' && (
              <div className="space-y-2">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  主题偏好（可选，留空为综合主题）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CODENAMES_THEME_PRESETS.map((preset) => {
                    const selected = expandTheme
                      .split(/[、,，/]+/)
                      .map((s) => s.trim())
                      .includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={expanding}
                        onClick={() => handleToggleThemePreset(preset)}
                        className="rounded-full border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-60"
                        style={{
                          borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: selected ? 'var(--accent-primary)' : 'var(--text-muted)',
                          background: selected
                            ? 'color-mix(in srgb, var(--accent-primary) 12%, transparent)'
                            : 'var(--bg-elevated)'
                        }}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={expandTheme}
                  disabled={expanding}
                  onChange={(e) => setExpandTheme(e.target.value)}
                  placeholder="例如：科技互联网、脑洞奇幻"
                  maxLength={80}
                  className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            {expandTarget.key === 'fakeArtistWords' && (
              <div className="space-y-2">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  大类偏好（可选，留空为综合大类）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FAKE_ARTIST_CATEGORY_PRESETS.map((preset) => {
                    const selected = expandTheme
                      .split(/[、,，/]+/)
                      .map((s) => s.trim())
                      .includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={expanding}
                        onClick={() => handleToggleThemePreset(preset)}
                        className="rounded-full border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-60"
                        style={{
                          borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: selected ? 'var(--accent-primary)' : 'var(--text-muted)',
                          background: selected
                            ? 'color-mix(in srgb, var(--accent-primary) 12%, transparent)'
                            : 'var(--bg-elevated)'
                        }}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={expandTheme}
                  disabled={expanding}
                  onChange={(e) => setExpandTheme(e.target.value)}
                  placeholder="例如：动物、美食、交通工具"
                  maxLength={80}
                  className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            {expandError && (
              <div
                className="rounded-xl border px-3.5 py-2.5 text-sm"
                style={{
                  borderColor: 'var(--accent-danger)',
                  color: 'var(--accent-danger)',
                  background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
                }}
              >
                {expandError}
              </div>
            )}

            {expandResult && !expandError && (
              <div
                className="space-y-2.5 rounded-2xl border p-3.5"
                style={{
                  borderColor: 'var(--border-glow)',
                  background: 'color-mix(in srgb, var(--accent-primary) 8%, transparent)'
                }}
              >
                <div className="text-sm" style={{ color: 'var(--accent-primary)' }}>
                  本次生成 {expandResult.generatedCount} 条，新增沉淀 {expandResult.insertedCount}{' '}
                  条
                  {expandResult.duplicateCount > 0
                    ? `，重复跳过 ${expandResult.duplicateCount} 条`
                    : ''}
                </div>

                {expandResult.preview.length > 0 &&
                  (expandResult.bank === 'codenamesWords' ? (
                    <div className="flex flex-wrap gap-1.5">
                      {expandResult.preview.map((word) => (
                        <span
                          key={word}
                          className="rounded-lg border px-2 py-0.5 text-xs"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            background: 'var(--bg-elevated)',
                            color: 'var(--text-primary)'
                          }}
                        >
                          {word}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <ul
                      className="max-h-40 space-y-1 overflow-y-auto thin-scrollbar text-xs"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {expandResult.preview.map((item, idx) => (
                        <li key={`${idx}-${item}`} className="truncate">
                          · {item}
                        </li>
                      ))}
                    </ul>
                  ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={expanding}
                onClick={closeExpandModal}
                className="min-h-10 rounded-xl border px-4 py-2 text-sm transition active:scale-95 disabled:opacity-60"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-muted)'
                }}
              >
                关闭
              </button>
              <button
                type="button"
                disabled={expanding}
                onClick={() => void handleExpandSubmit()}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border px-4 py-2 text-sm transition active:scale-95 disabled:opacity-60"
                style={{
                  borderColor: 'var(--accent-primary)',
                  background: 'var(--accent-primary)',
                  color: 'var(--text-inverse)'
                }}
              >
                {expanding ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>正在生成沉淀...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    <span>{expandResult ? '继续扩展' : '开始扩展'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
