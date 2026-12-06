import { Database, EyeOff, Lock, RefreshCw, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router';
import { type AdminStatsResponse, api } from '../../lib/api';
import { useSiteStore } from '../../stores/siteStore';

type WordBankStatKey = keyof Pick<
  AdminStatsResponse,
  | 'wordPairs'
  | 'turtleSoups'
  | 'bluffQuestions'
  | 'truthOrDarePrompts'
  | 'tabooCards'
  | 'codenamesWords'
>;

const WORD_BANK_ITEMS: Array<{ key: WordBankStatKey; label: string }> = [
  { key: 'wordPairs', label: '谁是卧底' },
  { key: 'turtleSoups', label: '海龟汤' },
  { key: 'bluffQuestions', label: '瞎掰王' },
  { key: 'truthOrDarePrompts', label: '真心话大冒险' },
  { key: 'tabooCards', label: '禁忌词' },
  { key: 'codenamesWords', label: '行动代号' }
];

export function AdminSettingsPage() {
  const role = useSiteStore((s) => s.role);
  const hideSite = useSiteStore((s) => s.hideSite);
  const lockPlayerProfile = useSiteStore((s) => s.lockPlayerProfile);
  const setHideSite = useSiteStore((s) => s.setHideSite);
  const setLockPlayerProfile = useSiteStore((s) => s.setLockPlayerProfile);

  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<'hideSite' | 'lockPlayerProfile' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [stats, setStats] = useState<AdminStatsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [statsError, setStatsError] = useState('');

  useEffect(() => {
    if (role !== 'admin') return;
    let active = true;

    api
      .getAdminSettings()
      .then((res) => {
        if (!active) return;
        setHideSite(res.settings.hideSite);
        setLockPlayerProfile(res.settings.lockPlayerProfile);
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
  }, [role, setHideSite, setLockPlayerProfile]);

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

  const handleToggleHideSite = async () => {
    if (savingKey !== null || loading) return;
    const nextValue = !hideSite;
    setSavingKey('hideSite');
    setError('');
    setNotice('');
    try {
      const res = await api.updateAdminSettings({ hideSite: nextValue });
      setHideSite(res.settings.hideSite);
      setLockPlayerProfile(res.settings.lockPlayerProfile);
      setNotice(
        res.settings.hideSite
          ? '已开启隐藏站点，对外仅显示极简登录页'
          : '已关闭隐藏站点，首页与公开入口已恢复'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存设置失败');
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleLockPlayerProfile = async () => {
    if (savingKey !== null || loading) return;
    const nextValue = !lockPlayerProfile;
    setSavingKey('lockPlayerProfile');
    setError('');
    setNotice('');
    try {
      const res = await api.updateAdminSettings({ lockPlayerProfile: nextValue });
      setHideSite(res.settings.hideSite);
      setLockPlayerProfile(res.settings.lockPlayerProfile);
      setNotice(
        res.settings.lockPlayerProfile
          ? '已禁止普通玩家修改头像与昵称'
          : '已允许玩家自主修改头像与昵称'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存设置失败');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-5 short-landscape:space-y-3">
      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        <div className="mb-4 short-landscape:mb-3">
          <h1 className="text-lg">系统设置</h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            管理站点访问、玩家权限、AI 服务状态与各游戏沉淀词库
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
              disabled={loading || savingKey !== null}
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

          <div
            className="flex flex-col gap-4 rounded-2xl border p-4 short-landscape:p-3.5 sm:flex-row short-landscape:flex-row sm:items-center short-landscape:items-center sm:justify-between short-landscape:justify-between"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Lock className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <span className="text-base">禁止玩家修改个人资料</span>
                <span
                  className="rounded-full border px-2.5 py-0.5 text-xs"
                  style={{
                    borderColor: lockPlayerProfile
                      ? 'var(--accent-primary)'
                      : 'var(--border-subtle)',
                    color: lockPlayerProfile ? 'var(--accent-primary)' : 'var(--text-muted)',
                    background: lockPlayerProfile
                      ? 'color-mix(in srgb, var(--accent-primary) 12%, transparent)'
                      : 'transparent'
                  }}
                >
                  {loading ? '读取中...' : lockPlayerProfile ? '已开启' : '未开启'}
                </span>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                开启后普通玩家将无法自行修改头像与昵称（含个人资料页及入房时），仍可自助修改登录密码；默认开启
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={lockPlayerProfile}
              aria-label="禁止玩家修改个人资料"
              disabled={loading || savingKey !== null}
              onClick={() => void handleToggleLockPlayerProfile()}
              className="relative inline-flex h-7 w-12 shrink-0 items-center self-end rounded-full border p-0.5 transition active:scale-95 disabled:opacity-60 sm:self-center short-landscape:self-center"
              style={{
                borderColor: lockPlayerProfile ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: lockPlayerProfile ? 'var(--accent-primary)' : 'var(--bg-input)'
              }}
            >
              <span
                className="inline-block h-5 w-5 rounded-full transition-transform"
                style={{
                  background: lockPlayerProfile ? 'var(--text-inverse)' : 'var(--text-primary)',
                  transform: lockPlayerProfile ? 'translateX(20px)' : 'translateX(0)'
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
        <div className="mb-4 short-landscape:mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles
              className="h-4 w-4 shrink-0"
              style={{ color: stats?.ai.configured ? 'var(--accent-gold)' : 'var(--text-muted)' }}
            />
            <h2 className="text-base">AI 服务</h2>
            <span
              className="rounded-full border px-2.5 py-0.5 text-xs"
              style={{
                borderColor: stats?.ai.configured ? 'var(--accent-gold)' : 'var(--border-subtle)',
                color: stats?.ai.configured ? 'var(--accent-gold)' : 'var(--text-muted)',
                background: stats?.ai.configured
                  ? 'color-mix(in srgb, var(--accent-gold) 12%, transparent)'
                  : 'transparent'
              }}
            >
              {statsLoading ? '读取中...' : stats?.ai.configured ? '已连接' : '未配置'}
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
          <div
            className="space-y-3 rounded-2xl border p-4 short-landscape:p-3.5"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {stats.ai.configured
                ? `已连接模型 ${stats.ai.model}，支持实时生成题库并自动沉淀至本地数据库`
                : '未配置 Key，对局将自动使用内置词库'}
            </p>

            {stats.ai.configured && (
              <div
                className="grid grid-cols-1 gap-2 border-t pt-3 text-xs sm:grid-cols-2"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-3 sm:block">
                  <div style={{ color: 'var(--text-muted)' }}>模型名称</div>
                  <div
                    className="mt-0.5 font-mono break-all"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {stats.ai.model}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 sm:block">
                  <div style={{ color: 'var(--text-muted)' }}>接口地址</div>
                  <div
                    className="mt-0.5 font-mono break-all"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {stats.ai.baseUrl}
                  </div>
                </div>
              </div>
            )}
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
              return (
                <div
                  key={item.key}
                  className="rounded-2xl border p-3.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    {item.label}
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
              );
            })}
          </div>
        ) : null}
      </section>
    </div>
  );
}
