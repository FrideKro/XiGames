import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowRight, Dices, Lock, ShieldAlert, Users } from 'lucide-react';
import {
  AVATAR_PRESETS,
  generateRandomNickname,
  pickRandomAvatar,
  type InviteCheckResponse
} from '@xigames/shared';
import { api } from '../lib/api';
import { getRoomToken, getSavedProfile, saveProfile } from '../lib/storage';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

export function JoinPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();

  const savedProfile = getSavedProfile();
  const [name, setName] = useState(savedProfile?.name || generateRandomNickname());
  const [avatar, setAvatar] = useState(savedProfile?.avatar || pickRandomAvatar());
  const [checking, setChecking] = useState(true);
  const [inviteInfo, setInviteInfo] = useState<InviteCheckResponse | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setChecking(true);
    api
      .checkInvite(code)
      .then((info) => {
        if (!active) return;
        setInviteInfo(info);

        // 若本地已有该房间的断线重连凭证，直接跳入房间自动恢复座位（即便已锁房也能回）
        if (info.valid && info.roomId) {
          const existingToken = getRoomToken(info.roomId);
          if (existingToken) {
            navigate(`/room/${info.roomId}`, { replace: true });
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : '校验邀请码失败');
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [code, navigate]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!inviteInfo?.valid || !inviteInfo.roomId) return;
    const cleanName = name.trim() || generateRandomNickname();
    saveProfile({ name: cleanName, avatar });
    navigate(`/room/${inviteInfo.roomId}?invite=${encodeURIComponent(code)}`);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-6">
      <header className="mb-6 flex items-center justify-between">
        <Link to="/" className="text-sm font-bold tracking-wide">
          XiGames
        </Link>
        <ThemeSwitcher />
      </header>

      <main className="my-auto">
        {checking ? (
          <div className="cyber-card rounded-3xl p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            正在校验聚会邀请链接...
          </div>
        ) : error || !inviteInfo?.valid ? (
          <div className="cyber-card rounded-3xl p-6 text-center">
            <ShieldAlert className="mx-auto mb-3 h-10 w-10" style={{ color: 'var(--accent-danger)' }} />
            <h1 className="mb-2 text-lg font-bold">无法加入房间</h1>
            <p className="mb-5 text-sm" style={{ color: 'var(--text-muted)' }}>
              {error || inviteInfo?.reason || '邀请链接无效或已作废'}
            </p>
            <Link
              to="/"
              className="inline-block rounded-xl border px-4 py-2 text-xs font-medium"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              返回首页
            </Link>
          </div>
        ) : inviteInfo.locked ? (
          <div className="cyber-card rounded-3xl p-6 text-center">
            <Lock className="mx-auto mb-3 h-10 w-10" style={{ color: 'var(--accent-gold)' }} />
            <h1 className="mb-2 text-lg font-bold">{inviteInfo.roomTitle}</h1>
            <p className="mb-3 text-sm" style={{ color: 'var(--text-muted)' }}>
              房主已锁定该房间，暂不允许新玩家进入。
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              如果你之前已经在房间内但误清了浏览器缓存，请联系房主暂时解锁。
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="cyber-card-glow rounded-3xl p-6">
            <div className="mb-4">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                受邀加入聚会房间
              </div>
              <h1 className="text-xl font-extrabold">{inviteInfo.roomTitle}</h1>
              <div className="mt-1.5 flex items-center gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                <span>当前游戏：《{inviteInfo.gameName}》</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  {inviteInfo.playerCount}/{inviteInfo.maxPlayers}
                </span>
              </div>
            </div>

            <div className="mb-4">
              <div className="mb-2 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                选择你的头像
              </div>
              <div className="grid grid-cols-6 gap-2">
                {AVATAR_PRESETS.map((item) => {
                  const selected = avatar === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setAvatar(item)}
                      className="flex h-11 items-center justify-center rounded-xl border text-xl transition"
                      style={{
                        borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        background: selected
                          ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-elevated))'
                          : 'var(--bg-elevated)'
                      }}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mb-5">
              <label className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                聚会昵称
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="cyber-input flex-1 rounded-xl px-3.5 py-2.5 text-sm"
                  placeholder="输入大家认识你的名字"
                />
                <button
                  type="button"
                  onClick={() => setName(generateRandomNickname())}
                  title="随机昵称"
                  className="rounded-xl border px-3"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <Dices className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold transition active:scale-98"
              style={{
                background: 'var(--accent-primary)',
                color: 'var(--text-inverse)'
              }}
            >
              <span>进入房间</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
