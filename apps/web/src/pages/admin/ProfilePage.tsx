import { AVATAR_PRESETS } from '@xigames/shared';
import { Check, ImagePlus, KeyRound, Lock, RotateCcw } from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { UserAvatar } from '../../components/UserAvatar';
import { api } from '../../lib/api';
import {
  diffAvatarVersions,
  loadAvatarCache,
  putAvatar,
  saveAvatarCache
} from '../../lib/avatarCache';
import { fileToAvatarDataUrl } from '../../lib/avatarImage';
import { useSiteStore } from '../../stores/siteStore';

const ROOT_ADMIN_USER_ID = 'usr_root_admin';

export function ProfilePage() {
  const user = useSiteStore((s) => s.user);
  const role = useSiteStore((s) => s.role);
  const lockPlayerProfile = useSiteStore((s) => s.lockPlayerProfile);
  const setUser = useSiteStore((s) => s.setUser);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isProfileLocked = lockPlayerProfile && role !== 'admin';

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [avatar, setAvatar] = useState(user?.avatar ?? AVATAR_PRESETS[0]);
  const [avatarData, setAvatarData] = useState<string | null>(null);
  const [avatarDataDirty, setAvatarDataDirty] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setAvatar(user.avatar);
    setAvatarDataDirty(false);

    const cache = loadAvatarCache();
    const cachedSrc = cache[user.id]?.src ?? null;
    setAvatarData(cachedSrc);

    const need = diffAvatarVersions([{ id: user.id, avatarVersion: user.avatarVersion }], cache);
    if (need.length === 0) return;

    let active = true;
    void api
      .getUserAvatars([user.id])
      .then((res) => {
        if (!active) return;
        const item = res.avatars[user.id];
        if (!item) return;
        const nextCache = putAvatar(loadAvatarCache(), user.id, item.version, item.data);
        saveAvatarCache(nextCache);
        setAvatarData(item.data);
      })
      .catch(() => {
        // 忽略网络拉取失败，保留表情头像兜底
      });

    return () => {
      active = false;
    };
  }, [user]);

  const isRootAdmin = user?.id === ROOT_ADMIN_USER_ID;

  const handleSelectImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setNotice('');
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      setAvatarData(dataUrl);
      setAvatarDataDirty(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片处理失败');
    }
  };

  const handleClearImageAvatar = () => {
    setAvatarData(null);
    setAvatarDataDirty(true);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (isProfileLocked && !newPassword.trim()) {
      setError('请输入新密码');
      return;
    }

    if (newPassword && newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateSelfProfile(
        isProfileLocked
          ? {
              currentPassword,
              newPassword
            }
          : {
              displayName: displayName.trim(),
              avatar,
              ...(avatarDataDirty ? { avatarData } : {}),
              ...(newPassword ? { currentPassword, newPassword } : {})
            }
      );
      if (!isProfileLocked && avatarDataDirty) {
        const nextVersion = res.user.avatarVersion ?? 0;
        const nextCache = putAvatar(loadAvatarCache(), res.user.id, nextVersion, avatarData);
        saveAvatarCache(nextCache);
      }
      setUser(res.user);
      setAvatarDataDirty(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(
        isProfileLocked ? '登录密码已更新' : newPassword ? '资料与密码已更新' : '个人资料已保存'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存资料失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
      <div className="mb-5 short-landscape:mb-3.5 flex items-center gap-3">
        <UserAvatar
          avatar={avatar}
          imageSrc={avatarData}
          alt={displayName || '个人头像'}
          className="h-12 w-12 rounded-2xl text-2xl"
        />
        <div>
          <h1 className="text-lg">个人资料</h1>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            登录账号：<span className="font-mono">@{user?.username}</span> · 身份：
            {isRootAdmin ? '内置超级管理员' : user?.role === 'admin' ? '管理员' : '注册玩家'}
          </div>
        </div>
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-5 short-landscape:space-y-3.5">
        {isProfileLocked && (
          <div
            className="flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-muted)'
            }}
          >
            <Lock className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span>当前已开启资料锁定，头像与昵称不可自行修改，仍可修改登录密码</span>
          </div>
        )}

        {!isProfileLocked && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm" style={{ color: 'var(--text-muted)' }}>
                默认头像（入房时自动带入）
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleSelectImage(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition active:scale-95"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <ImagePlus className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  <span>上传图片头像</span>
                </button>
                {avatarData && (
                  <button
                    type="button"
                    onClick={handleClearImageAvatar}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition active:scale-95"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                    <span>恢复表情头像</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-4 xs:grid-cols-6 sm:grid-cols-12 short-landscape:grid-cols-6 gap-2">
              {AVATAR_PRESETS.map((av) => {
                const selected = !avatarData && avatar === av;
                return (
                  <button
                    key={av}
                    type="button"
                    onClick={() => {
                      setAvatar(av);
                      if (avatarData !== null) {
                        setAvatarData(null);
                        setAvatarDataDirty(true);
                      }
                    }}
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
        )}

        <div>
          <label className="mb-1.5 block text-sm" style={{ color: 'var(--text-muted)' }}>
            默认昵称
          </label>
          <input
            type="text"
            required={!isProfileLocked}
            readOnly={isProfileLocked}
            disabled={isProfileLocked}
            maxLength={20}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className={`cyber-input min-h-11 short-landscape:min-h-10 w-full max-w-md rounded-xl px-3.5 py-2.5 short-landscape:py-2 text-sm${isProfileLocked ? ' opacity-70 cursor-not-allowed' : ''}`}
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
          <span>{saving ? '保存中...' : isProfileLocked ? '修改密码' : '保存设置'}</span>
        </button>
      </form>
    </section>
  );
}
