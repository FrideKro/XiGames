import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  ArrowRight,
  Dices,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import {
  AVATAR_PRESETS,
  generateRandomNickname,
  pickRandomAvatar,
  type InviteCheckResponse
} from '@xigames/shared';
import { BrandLogo } from '../components/BrandLogo';
import { GameCoverBanner } from '../components/GameCoverBanner';
import { getPresetAvatarLabel, TabletopAvatarSvg } from '../components/TabletopAvatarSvg';
import { UserAvatar } from '../components/UserAvatar';
import { Badge, Button } from '../components/ui';
import { api } from '../lib/api';
import { getGameVisual } from '../lib/gameVisuals';
import { triggerHaptic } from '../lib/haptics';
import { getRoomToken, getSavedProfile, saveProfile } from '../lib/storage';
import { useSyncAvatars } from '../stores/avatarStore';
import { useSceneStore } from '../stores/sceneStore';
import { useSiteStore } from '../stores/siteStore';

export function JoinPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const siteInitialized = useSiteStore((s) => s.initialized);
  const hideSite = useSiteStore((s) => s.hideSite);
  const authenticated = useSiteStore((s) => s.authenticated);
  const role = useSiteStore((s) => s.role);
  const authUser = useSiteStore((s) => s.user);
  useSyncAvatars(
    authenticated && authUser ? [{ id: authUser.id, avatarVersion: authUser.avatarVersion }] : []
  );
  const stealthActive = !siteInitialized || (hideSite && !authenticated);
  const isProfileLocked = authenticated && role !== 'admin';

  const savedProfile = getSavedProfile();
  const [name, setName] = useState(authenticated ? authUser?.displayName || '' : '');
  const [avatar, setAvatar] = useState(
    authenticated
      ? authUser?.avatar || pickRandomAvatar()
      : savedProfile?.avatar || pickRandomAvatar()
  );
  const [roomPassword, setRoomPassword] = useState('');
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [inviteInfo, setInviteInfo] = useState<InviteCheckResponse | null>(null);
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');

  const fetchInvite = useCallback(
    async (signal?: AbortSignal) => {
      setChecking(true);
      setError('');
      try {
        const info = await api.checkInvite(code, signal);
        if (signal?.aborted) return;
        setInviteInfo(info);
        if (info.valid && info.roomId) {
          const existingToken = getRoomToken(info.roomId);
          if (existingToken) {
            navigate(`/room/${info.roomId}?invite=${encodeURIComponent(code)}`, { replace: true });
          }
        }
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof Error ? err.message : '校验邀请码失败');
      } finally {
        if (!signal?.aborted) {
          setChecking(false);
        }
      }
    },
    [code, navigate]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchInvite(controller.signal);
    return () => controller.abort();
  }, [fetchInvite]);

  useEffect(() => {
    if (authenticated && authUser) {
      setName((prev) => prev || authUser.displayName);
      setAvatar(authUser.avatar);
    }
  }, [authenticated, authUser]);

  const invitedGameId = inviteInfo?.valid ? inviteInfo.gameId : undefined;
  useEffect(() => {
    if (!invitedGameId) return;
    useSceneStore.getState().setMood(getGameVisual(invitedGameId).mood);
    return () => {
      useSceneStore.getState().resetMood();
    };
  }, [invitedGameId]);

  const needPasswordInput = Boolean(inviteInfo?.hasPassword && !inviteInfo.isOwner);
  const allowGuest = inviteInfo?.entryPolicy !== 'registered';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteInfo?.valid || !inviteInfo.roomId) return;
    setSubmitError('');

    const cleanName = name.trim();
    const cleanPassword = roomPassword.trim();

    if (!authenticated && !cleanName) {
      setSubmitError('请先输入玩家昵称');
      return;
    }
    if (needPasswordInput && !cleanPassword) {
      setSubmitError('请输入房间密码');
      return;
    }

    setSubmitting(true);
    try {
      await api.verifyInvite(code, {
        name: authenticated ? undefined : cleanName,
        roomPassword: needPasswordInput ? cleanPassword : undefined
      });
      if (!authenticated && allowGuest) {
        saveProfile({ name: cleanName, avatar });
      }
      navigate(`/room/${inviteInfo.roomId}?invite=${encodeURIComponent(code)}`, {
        state: {
          roomPassword: needPasswordInput ? cleanPassword : undefined,
          joinName: authenticated
            ? role === 'admin'
              ? cleanName || undefined
              : undefined
            : cleanName,
          joinAvatar: !authenticated && allowGuest ? avatar : undefined
        }
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '校验进房条件失败');
    } finally {
      setSubmitting(false);
    }
  };

  const displayName = isProfileLocked
    ? authUser?.displayName || '聚会玩家'
    : name.trim() || (authenticated ? authUser?.displayName || '聚会玩家' : '待输入昵称');
  const effectiveAvatar = isProfileLocked
    ? authUser?.avatar || AVATAR_PRESETS[0]
    : !authenticated && !allowGuest
      ? '🛡️'
      : avatar;
  const identityLabel = authenticated
    ? `已登录账号 (${authUser?.displayName})`
    : allowGuest
      ? '以游客身份入座'
      : '匹配已注册玩家入座';

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md fold:max-w-2xl short-landscape:max-w-3xl lg:max-w-3xl flex-col safe-x safe-pt safe-pb short-landscape:pt-2.5 short-landscape:pb-2.5">
      {!stealthActive && (
        <header className="mb-3 sm:mb-5 short-landscape:mb-2 flex items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex min-h-11 short-landscape:min-h-9 items-center gap-2 tracking-wide"
          >
            <BrandLogo className="h-7 w-7 shrink-0 rounded-lg shadow-xs" />
            <span className="text-base">嘻游宝盒</span>
            <span
              className="font-mono text-xs uppercase tracking-widest"
              style={{ color: 'var(--accent-gold)' }}
            >
              XiGames
            </span>
          </Link>
        </header>
      )}

      <main className="my-auto py-1.5 short-landscape:py-1">
        {checking ? (
          <div
            className="cyber-card mx-auto w-full max-w-md rounded-3xl p-8 text-center text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            正在校验聚会邀请链接...
          </div>
        ) : error || !inviteInfo?.valid ? (
          <div className="cyber-card mx-auto w-full max-w-md rounded-3xl p-6 text-center">
            <ShieldAlert
              className="mx-auto mb-3 h-10 w-10"
              style={{ color: 'var(--accent-danger)' }}
            />
            <h1 className="mb-2 text-lg">无法加入房间</h1>
            <p className="mb-5 text-sm" style={{ color: 'var(--text-muted)' }}>
              {error || inviteInfo?.reason || '邀请链接无效或已作废'}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button variant="secondary" onClick={() => void fetchInvite()}>
                <RefreshCw className="h-4 w-4" />
                <span>重新校验</span>
              </Button>
              {!stealthActive && (
                <Link
                  to="/"
                  className="btn-tavern btn-tavern-primary min-h-11 rounded-xl px-4 text-sm"
                >
                  返回首页
                </Link>
              )}
            </div>
          </div>
        ) : inviteInfo.locked ? (
          <div className="cyber-card mx-auto w-full max-w-md rounded-3xl p-6 text-center">
            <Lock className="mx-auto mb-3 h-10 w-10" style={{ color: 'var(--accent-gold)' }} />
            <h1 className="mb-2 text-lg">{inviteInfo.roomTitle}</h1>
            <p className="mb-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
              房主已锁定该房间，暂不允许新玩家进入
            </p>
            <p className="mb-5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              如果你之前已在房间内但误清了浏览器缓存，请联系房主暂时解锁后点击下方刷新重试
            </p>
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button variant="primary" onClick={() => void fetchInvite()}>
                <RefreshCw className="h-4 w-4" />
                <span>刷新重试</span>
              </Button>
              {!stealthActive && (
                <Link
                  to="/"
                  className="btn-tavern btn-tavern-secondary min-h-11 rounded-xl px-4 text-sm"
                >
                  返回首页
                </Link>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 xs:p-5 fold:p-7 short-landscape:rounded-2xl short-landscape:p-4"
          >
            <div className="grid grid-cols-1 gap-4 fold:grid-cols-[minmax(200px,0.82fr)_minmax(0,1.18fr)] fold:items-start fold:gap-7 short-landscape:grid-cols-[minmax(200px,0.85fr)_minmax(0,1.15fr)] short-landscape:items-start short-landscape:gap-5">
              {/* 左侧：紧凑桌牌门票信息与桌面端形象卡 */}
              <div className="space-y-3 short-landscape:space-y-2.5">
                {inviteInfo.gameId && (
                  <GameCoverBanner
                    gameId={inviteInfo.gameId}
                    gameName={inviteInfo.gameName || '桌游'}
                    heightClass="h-24 sm:h-30 short-landscape:h-22"
                    roundedClass="rounded-2xl"
                    priority
                  >
                    <div className="flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          className="truncate text-base drop-shadow-sm"
                          style={{ color: 'var(--text-on-wood)' }}
                        >
                          {inviteInfo.roomTitle}
                        </div>
                        <div
                          className="truncate text-xs"
                          style={{ color: 'var(--text-on-wood-muted)' }}
                        >
                          《{inviteInfo.gameName}》
                          {inviteInfo.ownerName ? ` · 房主 ${inviteInfo.ownerName}` : ''}
                        </div>
                      </div>
                      <Badge tone="wood" className="tabular-nums">
                        <Users className="h-3 w-3 shrink-0" />
                        <span>
                          {inviteInfo.playerCount}/{inviteInfo.maxPlayers}
                        </span>
                      </Badge>
                    </div>
                  </GameCoverBanner>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="primary">受邀入座</Badge>
                  {inviteInfo.entryPolicy === 'registered' && (
                    <Badge tone="gold">
                      <ShieldCheck className="h-3 w-3" />
                      <span>不允许游客</span>
                    </Badge>
                  )}
                  {inviteInfo.hasPassword && (
                    <Badge tone="primary">
                      <KeyRound className="h-3 w-3" />
                      <span>需房间密码</span>
                    </Badge>
                  )}
                  {!inviteInfo.gameId && (
                    <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                      {inviteInfo.roomTitle}
                    </span>
                  )}
                </div>

                {/* 宽屏与横屏形象预览牌 */}
                <div
                  className="hidden fold:flex short-landscape:flex flex-col items-center justify-center rounded-2xl border p-4 short-landscape:rounded-xl short-landscape:p-3 text-center"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <UserAvatar
                    avatar={effectiveAvatar}
                    userId={authenticated ? authUser?.id : null}
                    alt={displayName}
                    className="mb-2 short-landscape:mb-1.5 h-16 w-16 short-landscape:h-12 short-landscape:w-12 rounded-2xl text-4xl short-landscape:text-2xl"
                  />
                  <div className="max-w-full truncate text-base short-landscape:text-sm">
                    {displayName}
                  </div>
                  <div
                    className="mt-0.5 max-w-full truncate text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {identityLabel}
                  </div>
                </div>
              </div>

              {/* 右侧：紧凑选座表单，竖屏首屏直达主按钮 */}
              <div className="space-y-3.5 short-landscape:space-y-2.5">
                {isProfileLocked ? (
                  <div
                    className="rounded-2xl border p-3.5 text-sm"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        avatar={effectiveAvatar}
                        userId={authenticated ? authUser?.id : null}
                        alt={displayName}
                        className="h-11 w-11 shrink-0 rounded-xl text-2xl fold:hidden short-landscape:hidden"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Lock
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: 'var(--accent-primary)' }}
                          />
                          <span className="truncate">{displayName} · 资料已锁定</span>
                        </div>
                        <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                          将使用你的账号头像与玩家昵称直接入座
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {!authenticated && !allowGuest && (
                      <div
                        className="rounded-2xl border p-3 text-xs leading-relaxed"
                        style={{
                          borderColor: 'var(--accent-gold)',
                          background:
                            'color-mix(in srgb, var(--accent-gold) 9%, var(--bg-elevated))',
                          color: 'var(--text-primary)'
                        }}
                      >
                        该房间不允许游客加入，请输入你在系统中已注册的玩家昵称，匹配成功后将使用你的注册身份与头像入座
                      </div>
                    )}

                    {/* 昵称与实时头像预览合二为一，节省竖屏首屏高度 */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label
                          htmlFor="join-nickname-input"
                          className="text-sm short-landscape:text-xs"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          玩家昵称
                        </label>
                        <span
                          className="text-xs fold:hidden short-landscape:hidden"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {identityLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <UserAvatar
                          avatar={effectiveAvatar}
                          userId={authenticated ? authUser?.id : null}
                          alt={displayName}
                          className="h-11 w-11 shrink-0 rounded-xl text-2xl fold:hidden short-landscape:hidden"
                        />
                        <div className="relative min-w-0 flex-1">
                          <input
                            id="join-nickname-input"
                            type="text"
                            required
                            enterKeyHint={needPasswordInput ? 'next' : 'go'}
                            maxLength={20}
                            value={name}
                            onChange={(e) => {
                              setName(e.target.value);
                              if (submitError) setSubmitError('');
                            }}
                            className={`cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl pl-3.5 py-2 text-sm ${
                              name.length > 0 ? 'pr-10' : 'pr-3.5'
                            }`}
                            placeholder={
                              !authenticated && !allowGuest
                                ? '请输入已注册的玩家昵称'
                                : '输入昵称或点右侧掷骰子'
                            }
                          />
                          {name.length > 0 && (
                            <button
                              type="button"
                              aria-label="清空昵称"
                              onClick={() => {
                                triggerHaptic('tap');
                                setName('');
                                if (submitError) setSubmitError('');
                              }}
                              className="absolute right-0.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg transition active:scale-95"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        {allowGuest && (
                          <Button
                            variant="secondary"
                            size="md"
                            onClick={() => {
                              triggerHaptic('tap');
                              setName(generateRandomNickname());
                              if (submitError) setSubmitError('');
                            }}
                            title="随机昵称"
                            aria-label="随机生成昵称"
                            className="min-w-11 shrink-0 px-0"
                          >
                            <Dices className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                          </Button>
                        )}
                      </div>
                    </div>

                    {(authenticated || allowGuest) && (
                      <div>
                        <div className="mb-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                          点选桌游头像
                        </div>
                        <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                          {AVATAR_PRESETS.map((item) => {
                            const selected = avatar === item;
                            return (
                              <button
                                key={item}
                                type="button"
                                onClick={() => {
                                  triggerHaptic('tap');
                                  setAvatar(item);
                                }}
                                aria-pressed={selected}
                                className="flex min-h-11 short-landscape:min-h-10 items-center justify-center rounded-xl border p-1 transition active:scale-95"
                                style={{
                                  borderColor: selected
                                    ? 'var(--accent-primary)'
                                    : 'var(--border-subtle)',
                                  background: selected
                                    ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))'
                                    : 'var(--bg-elevated)',
                                  boxShadow: selected
                                    ? '0 0 0 1px var(--accent-primary)'
                                    : undefined
                                }}
                                title={getPresetAvatarLabel(item)}
                                aria-label={`选择头像：${getPresetAvatarLabel(item)}`}
                              >
                                <TabletopAvatarSvg
                                  avatar={item}
                                  className="h-8 w-8 short-landscape:h-7 short-landscape:w-7 rounded-lg"
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {needPasswordInput && (
                  <div>
                    <label
                      htmlFor="join-room-password-input"
                      className="mb-1.5 short-landscape:mb-1 block text-sm short-landscape:text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      房间密码
                    </label>
                    <input
                      id="join-room-password-input"
                      type="text"
                      required
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="go"
                      maxLength={20}
                      value={roomPassword}
                      onChange={(e) => {
                        setRoomPassword(e.target.value);
                        if (submitError) setSubmitError('');
                      }}
                      className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-3.5 py-2 font-mono text-sm tracking-wider"
                      placeholder="请输入房主设置的房间密码"
                    />
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl border px-3 py-2 text-sm"
                    style={{
                      borderColor: 'var(--accent-danger)',
                      color: 'var(--accent-danger)',
                      background: 'color-mix(in srgb, var(--accent-danger) 10%, var(--bg-elevated))'
                    }}
                  >
                    {submitError}
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  shimmer
                  disabled={submitting}
                >
                  <span>{submitting ? '校验中...' : '进入房间'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
