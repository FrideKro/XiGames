import { AVATAR_PRESETS, type AuthUserPublic, type UserRole } from '@xigames/shared';
import { KeyRound, Plus, Search, Shield, Trash2, UserCheck, UserX } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router';
import { ModalSheet } from '../../components/ModalSheet';
import { api } from '../../lib/api';
import { useAdminContext } from './AdminLayout';

const ROOT_ADMIN_USER_ID = 'usr_root_admin';

export function AdminUsersPage() {
  const { role, user: selfUser } = useAdminContext();

  const [users, setUsers] = useState<AuthUserPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // 创建用户表单
  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newAvatar, setNewAvatar] = useState<string>(AVATAR_PRESETS[0]);
  const [newRole, setNewRole] = useState<UserRole>('user');
  const [creating, setCreating] = useState(false);

  // 重置密码弹窗
  const [resetTarget, setResetTarget] = useState<AuthUserPublic | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  // 二次确认删除
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listUsers();
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载用户列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (role === 'admin') {
      void loadUsers();
    }
  }, [loadUsers, role]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => {
      setConfirmDeleteId(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q)
    );
  }, [search, users]);

  if (role !== 'admin') {
    return <Navigate to="/admin/rooms" replace />;
  }

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setCreating(true);
    try {
      const res = await api.createUser({
        username: newUsername.trim(),
        password: newPassword,
        displayName: newDisplayName.trim() || undefined,
        avatar: newAvatar,
        role: newRole
      });
      setUsers((prev) => [...prev, res.user]);
      setNewUsername('');
      setNewPassword('');
      setNewDisplayName('');
      setNewRole('user');
      setCreateOpen(false);
      setNotice(`已创建账号「${res.user.displayName}」（${res.user.username}）`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建账号失败');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (target: AuthUserPublic) => {
    setError('');
    setNotice('');
    const nextStatus = target.status === 'active' ? 'disabled' : 'active';
    try {
      const res = await api.updateUser(target.id, { status: nextStatus });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      setNotice(
        nextStatus === 'disabled'
          ? `已禁用「${target.displayName}」并立即吊销其登录态`
          : `已重新启用「${target.displayName}」`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新状态失败');
    }
  };

  const handleToggleRole = async (target: AuthUserPublic) => {
    setError('');
    setNotice('');
    const nextRole: UserRole = target.role === 'admin' ? 'user' : 'admin';
    try {
      const res = await api.updateUser(target.id, { role: nextRole });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      setNotice(
        `已将「${target.displayName}」权限调整为${nextRole === 'admin' ? '管理员' : '普通玩家'}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改角色失败');
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setError('');
    setNotice('');
    setResetting(true);
    try {
      await api.updateUser(resetTarget.id, { password: resetPassword });
      setNotice(`已重置「${resetTarget.displayName}」的密码，旧会话已自动失效`);
      setResetTarget(null);
      setResetPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '重置密码失败');
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteUser = async (target: AuthUserPublic) => {
    setError('');
    setNotice('');
    try {
      await api.deleteUser(target.id);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      setConfirmDeleteId(null);
      setNotice(`已删除账号「${target.displayName}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除账号失败');
    }
  };

  return (
    <div className="space-y-4 short-landscape:space-y-3">
      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        <div className="mb-4 short-landscape:mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg">用户管理 ({users.length})</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              统一创建与管理玩家账号；每个注册玩家均可独立开房、查看个人游戏记录
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm transition active:scale-98"
            style={{
              background: 'var(--accent-primary)',
              color: 'var(--text-inverse)'
            }}
          >
            <Plus className="h-4 w-4" />
            <span>{createOpen ? '收起表单' : '新建玩家账号'}</span>
          </button>
        </div>

        {createOpen && (
          <form
            onSubmit={handleCreateUser}
            className="mb-5 short-landscape:mb-3.5 rounded-2xl border p-4 short-landscape:p-3.5 space-y-4 short-landscape:space-y-3"
            style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
          >
            <div className="text-sm">创建新账号</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 short-landscape:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                  登录账号（2~32位字母/数字/_.-）
                </label>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3 py-2 text-sm"
                  placeholder="例如：xiaoming"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                  初始密码（至少 6 位）
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3 py-2 text-sm"
                  placeholder="输入初始登录密码"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                  显示昵称（选填，默认同账号）
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3 py-2 text-sm"
                  placeholder="例如：小明"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                  账号角色
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setNewRole('user')}
                    className="min-h-11 short-landscape:min-h-10 flex-1 rounded-xl border py-2 text-xs transition active:scale-95"
                    style={{
                      borderColor:
                        newRole === 'user' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background:
                        newRole === 'user'
                          ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                          : 'var(--bg-surface)',
                      color: newRole === 'user' ? 'var(--accent-primary)' : 'var(--text-muted)'
                    }}
                  >
                    普通玩家
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewRole('admin')}
                    className="min-h-11 short-landscape:min-h-10 flex-1 rounded-xl border py-2 text-xs transition active:scale-95"
                    style={{
                      borderColor:
                        newRole === 'admin' ? 'var(--accent-gold)' : 'var(--border-subtle)',
                      background:
                        newRole === 'admin'
                          ? 'color-mix(in srgb, var(--accent-gold) 14%, transparent)'
                          : 'var(--bg-surface)',
                      color: newRole === 'admin' ? 'var(--accent-gold)' : 'var(--text-muted)'
                    }}
                  >
                    管理员
                  </button>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                默认头像
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AVATAR_PRESETS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setNewAvatar(av)}
                    className="flex h-10 w-10 short-landscape:h-9 short-landscape:w-9 items-center justify-center rounded-xl border text-lg transition active:scale-95"
                    style={{
                      borderColor:
                        newAvatar === av ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background:
                        newAvatar === av
                          ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                          : 'var(--bg-surface)'
                    }}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-10 short-landscape:min-h-9 rounded-xl border px-4 py-2 text-xs transition active:scale-95"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                取消
              </button>
              <button
                type="submit"
                disabled={creating}
                className="min-h-10 short-landscape:min-h-9 rounded-xl px-4 py-2 text-xs transition active:scale-95 disabled:opacity-60"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                {creating ? '创建中...' : '确认创建'}
              </button>
            </div>
          </form>
        )}

        <div className="mb-4 flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="按账号或昵称搜索..."
              className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl pl-9 pr-3 py-2 text-sm"
            />
          </div>
        </div>

        {error && (
          <div
            className="mb-4 rounded-xl border px-3.5 py-2.5 text-sm"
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
            className="mb-4 rounded-xl border px-3.5 py-2.5 text-sm"
            style={{
              borderColor: 'var(--border-glow)',
              color: 'var(--accent-primary)',
              background: 'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
            }}
          >
            {notice}
          </div>
        )}

        {loading ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            正在加载账号列表...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            未找到匹配的用户账号
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredUsers.map((u) => {
              const isRoot = u.id === ROOT_ADMIN_USER_ID;
              const isSelf = u.id === selfUser?.id;
              return (
                <div
                  key={u.id}
                  className="flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    opacity: u.status === 'disabled' ? 0.68 : 1
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-2xl"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-surface)'
                      }}
                    >
                      {u.avatar}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-base">{u.displayName}</span>
                        <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                          @{u.username}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs"
                          style={{
                            background:
                              u.role === 'admin'
                                ? 'color-mix(in srgb, var(--accent-gold) 18%, transparent)'
                                : 'color-mix(in srgb, var(--accent-primary) 14%, transparent)',
                            color:
                              u.role === 'admin' ? 'var(--accent-gold)' : 'var(--accent-primary)'
                          }}
                        >
                          {isRoot ? '内置超管' : u.role === 'admin' ? '管理员' : '玩家'}
                        </span>
                        {u.status === 'disabled' && (
                          <span
                            className="rounded-full px-2 py-0.5 text-xs"
                            style={{
                              background:
                                'color-mix(in srgb, var(--accent-danger) 16%, transparent)',
                              color: 'var(--accent-danger)'
                            }}
                          >
                            已禁用
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                        {u.lastLoginAt
                          ? `最近登录：${new Date(u.lastLoginAt).toLocaleString('zh-CN')}`
                          : '尚未登录过'}
                      </div>
                    </div>
                  </div>

                  {!isRoot && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(u);
                          setResetPassword('');
                        }}
                        className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-3 py-1 text-xs transition active:scale-95"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-surface)'
                        }}
                      >
                        <KeyRound
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--accent-primary)' }}
                        />
                        <span>重置密码</span>
                      </button>

                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleToggleRole(u)}
                            className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-3 py-1 text-xs transition active:scale-95"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              background: 'var(--bg-surface)'
                            }}
                          >
                            <Shield
                              className="h-3.5 w-3.5"
                              style={{ color: 'var(--accent-gold)' }}
                            />
                            <span>{u.role === 'admin' ? '设回玩家' : '设为管理员'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(u)}
                            className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-3 py-1 text-xs transition active:scale-95"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              background: 'var(--bg-surface)',
                              color:
                                u.status === 'active'
                                  ? 'var(--accent-gold)'
                                  : 'var(--accent-success)'
                            }}
                          >
                            {u.status === 'active' ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>禁用</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>启用</span>
                              </>
                            )}
                          </button>

                          {confirmDeleteId !== u.id ? (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(u.id)}
                              aria-label={`删除 ${u.username}`}
                              className="flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-95"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--accent-danger)'
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u)}
                              className="inline-flex min-h-9 items-center gap-1 rounded-xl px-3 py-1 text-xs transition active:scale-95"
                              style={{
                                background: 'var(--accent-danger)',
                                color: 'var(--text-on-danger)'
                              }}
                            >
                              确认删除
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ModalSheet
        open={Boolean(resetTarget)}
        onClose={() => {
          if (!resetting) setResetTarget(null);
        }}
        disableBackdropClose={resetting}
        maxWidthClass="sm:max-w-sm short-landscape:max-w-md"
        title={resetTarget ? `重置密码：${resetTarget.displayName}` : undefined}
        subtitle={resetTarget ? `@${resetTarget.username}` : undefined}
        closeLabel="关闭重置密码弹窗"
      >
        {resetTarget && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                新密码（至少 6 位，重置后将强制旧登录失效）
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3.5 py-2.5 text-sm"
                placeholder="输入新密码"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetTarget(null)}
                className="min-h-10 rounded-xl border px-4 py-2 text-xs transition active:scale-95 disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                取消
              </button>
              <button
                type="submit"
                disabled={resetting}
                className="min-h-10 rounded-xl px-4 py-2 text-xs transition active:scale-95 disabled:opacity-60"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                {resetting ? '提交中...' : '确认重置'}
              </button>
            </div>
          </form>
        )}
      </ModalSheet>
    </div>
  );
}
