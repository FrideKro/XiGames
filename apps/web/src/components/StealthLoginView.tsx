import { type FormEvent, useState } from 'react';
import { api } from '../lib/api';
import { useSiteStore } from '../stores/siteStore';

interface StealthLoginViewProps {
  onSuccess?: () => void;
}

export function StealthLoginView({ onSuccess }: StealthLoginViewProps) {
  const setAuthState = useSiteStore((s) => s.setAuthState);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(username, password);
      setPassword('');
      setAuthState(true, res.username, res.role, res.user);
      onSuccess?.();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoggingIn(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm items-center justify-center safe-x safe-pt safe-pb">
      <form onSubmit={handleSubmit} className="cyber-card w-full rounded-2xl p-6">
        <div className="space-y-3">
          <input
            type="text"
            required
            aria-label="玩家昵称"
            placeholder="玩家昵称"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />

          <input
            type="password"
            required
            aria-label="密码"
            placeholder="密码"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />

          {authError && (
            <div
              className="rounded-xl border px-3 py-2 text-sm"
              style={{
                borderColor: 'var(--accent-danger)',
                color: 'var(--accent-danger)',
                background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
              }}
            >
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full rounded-xl py-2.5 text-sm transition active:scale-98 disabled:opacity-60"
            style={{
              background: 'var(--accent-primary)',
              color: 'var(--text-inverse)'
            }}
          >
            {loggingIn ? '验证中...' : '登录'}
          </button>
        </div>
      </form>
    </div>
  );
}
