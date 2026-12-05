import { EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { api } from '../../lib/api';
import { useSiteStore } from '../../stores/siteStore';

export function AdminSettingsPage() {
  const role = useSiteStore((s) => s.role);
  const hideSite = useSiteStore((s) => s.hideSite);
  const setHideSite = useSiteStore((s) => s.setHideSite);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
        setError(err instanceof Error ? err.message : '读取站点设置失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role, setHideSite]);

  if (role !== 'admin') {
    return <Navigate to="/admin/rooms" replace />;
  }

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
    <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
      <div className="mb-4 short-landscape:mb-3">
        <h1 className="text-lg">站点设置</h1>
        <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
          控制站点对外可见性与访问入口行为，保存后立即生效
        </p>
      </div>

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
          className="relative inline-flex h-9 w-16 shrink-0 items-center self-end rounded-full border p-1 transition active:scale-95 disabled:opacity-60 sm:self-center short-landscape:self-center"
          style={{
            borderColor: hideSite ? 'var(--accent-primary)' : 'var(--border-subtle)',
            background: hideSite ? 'var(--accent-primary)' : 'var(--bg-input)'
          }}
        >
          <span
            className="inline-block h-7 w-7 rounded-full transition-transform"
            style={{
              background: hideSite ? 'var(--text-inverse)' : 'var(--text-primary)',
              transform: hideSite ? 'translateX(28px)' : 'translateX(0)'
            }}
          />
        </button>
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
  );
}
