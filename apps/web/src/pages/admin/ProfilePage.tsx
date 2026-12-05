import { AVATAR_PRESETS } from '@xigames/shared';
import { Check, KeyRound, UserCircle } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useSiteStore } from '../../stores/siteStore';

const ROOT_ADMIN_USER_ID = 'usr_root_admin';

export function ProfilePage() {
  const user = useSiteStore((s) => s.user);
  const setUser = useSiteStore((s) => s.setUser);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [avatar, setAvatar] = useState(user?.avatar ?? AVATAR_PRESETS[0]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setAvatar(user.avatar);
    }
  }, [user]);

  const isRootAdmin = user?.id === ROOT_ADMIN_USER_ID;

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (newPassword && newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateSelfProfile({
        displayName: displayName.trim(),
        avatar,
        ...(newPassword ? { currentPassword, newPassword } : {})
      });
      setUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(newPassword ? '资料与密码已更新' : '个人资料已保存');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存资料失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
      <div className="mb-5 short-landscape:mb-3.5 flex items-center gap-3">
        <div
          className="flex h-12 w-12 items-center justify-center rounded-2xl border text-2xl"
          style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
        >
          {avatar || <UserCircle className="h-6 w-6" />}
        </div>
        <div>
          <h1 className="text-lg">个人资料</h1>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            登录账号：<span className="font-mono">@{user?.username}</span> · 身份：
            {isRootAdmin ? '内置超级管理员' : user?.role === 'admin' ? '管理员' : '注册玩家'}
          </div>
        </div>
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-5 short-landscape:space-y-3.5">
        <div>
          <label className="mb-1.5 block text-sm" style={{ color: 'var(--text-muted)' }}>
            默认头像（入房时自动带入）
          </label>
          <div className="grid grid-cols-4 xs:grid-cols-6 sm:grid-cols-12 short-landscape:grid-cols-6 gap-2">
            {AVATAR_PRESETS.map((av) => {
              const selected = avatar === av;
              return (
                <button
                  key={av}
                  type="button"
                  onClick={() => setAvatar(av)}
                  className="flex min-h-11 h-11 items-center justify-center rounded-xl border text-xl transition active:scale-95"
                  style={{
                    borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: selected
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                      : 'var(--bg-elevated)'
                  }}
                >
                  {av}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm" style={{ color: 'var(--text-muted)' }}>
            默认昵称
          </label>
          <input
            type="text"
            required
            maxLength={20}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="cyber-input min-h-11 short-landscape:min-h-10 w-full max-w-md rounded-xl px-3.5 py-2.5 short-landscape:py-2 text-sm"
          />
        </div>

        <div
          className="rounded-2xl border p-4 short-landscape:p-3.5 space-y-3"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
        >
          <div className="flex items-center gap-2 text-sm">
            <KeyRound className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
            <span>修改登录密码（不改请留空）</span>
          </div>

          {isRootAdmin ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              内置超级管理员口令由服务端环境变量配置托管，不支持在页面中修改
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 short-landscape:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                  当前密码
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                  新密码（至少 6 位）
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                  确认新密码
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-sm"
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
            className="rounded-xl border px-3.5 py-2.5 text-sm"
            style={{
              borderColor: 'var(--border-glow)',
              color: 'var(--accent-primary)',
              background: 'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
            }}
          >
            {notice}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full sm:w-auto min-h-12 short-landscape:min-h-11 items-center justify-center gap-2 rounded-2xl px-6 py-2.5 text-sm transition active:scale-98 disabled:opacity-60"
          style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
        >
          <Check className="h-4 w-4" />
          <span>{saving ? '保存中...' : '保存设置'}</span>
        </button>
      </form>
    </section>
  );
}
