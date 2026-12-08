import { generateRoomPassword, type RoomEntryPolicy } from '@xigames/shared';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Dices, KeyRound, Lock, RefreshCw, Unlock, Users } from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard';
import { useTransientFlag } from '../hooks/useTransientFlag';
import { CopyFallbackModal } from './CopyFallbackModal';
import { ModalSheet } from './ModalSheet';

interface QrInviteModalProps {
  open: boolean;
  onClose: () => void;
  inviteCode: string;
  locked: boolean;
  entryPolicy: RoomEntryPolicy;
  hasPassword: boolean;
  roomPassword?: string | null;
  onToggleLock: () => void;
  onToggleEntryPolicy: () => void;
  onUpdatePassword: (password: string | null) => void;
  onResetInvite: () => void;
}

export function QrInviteModal({
  open,
  onClose,
  inviteCode,
  locked,
  entryPolicy,
  hasPassword,
  roomPassword,
  onToggleLock,
  onToggleEntryPolicy,
  onUpdatePassword,
  onResetInvite
}: QrInviteModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, triggerCopied] = useTransientFlag();
  const [copiedPwd, triggerCopiedPwd] = useTransientFlag();
  const [confirmReset, setConfirmReset] = useState(false);
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const [fallbackTitle, setFallbackTitle] = useState('复制邀请链接');

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/j/${inviteCode}`
      : `/j/${inviteCode}`;

  useEffect(() => {
    if (!open || !inviteCode) return;
    let active = true;
    QRCode.toDataURL(inviteUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: '#090d16',
        light: '#f8fafc'
      }
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, inviteCode, inviteUrl]);

  const handleCopy = async () => {
    const success = await copyTextToClipboard(inviteUrl);
    if (success) {
      triggerCopied();
    } else {
      setFallbackTitle('复制邀请链接');
      setFallbackText(inviteUrl);
    }
  };

  const handleCopyPassword = async () => {
    if (!roomPassword) return;
    const success = await copyTextToClipboard(roomPassword);
    if (success) {
      triggerCopiedPwd();
    } else {
      setFallbackTitle('复制房间密码');
      setFallbackText(roomPassword);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="扫码邀请朋友加入"
      subtitle="高熵随机短链，仅受邀成员可进入"
      closeLabel="关闭邀请弹窗"
      maxWidthClass="sm:max-w-lg fold:max-w-xl short-landscape:max-w-xl"
    >
      <div className="grid grid-cols-1 gap-4 fold:grid-cols-[auto_minmax(0,1fr)] fold:items-center fold:gap-6 short-landscape:grid-cols-[auto_minmax(0,1fr)] short-landscape:items-center short-landscape:gap-5">
        <div className="flex flex-col items-center">
          <div className="rounded-2xl bg-slate-50 p-2.5 sm:p-3 shadow-inner">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="房间邀请二维码"
                className="h-44 w-44 xs:h-52 xs:w-52 short-landscape:h-36 short-landscape:w-36 rounded-lg"
              />
            ) : (
              <div className="flex h-44 w-44 xs:h-52 xs:w-52 short-landscape:h-36 short-landscape:w-36 items-center justify-center text-xs text-slate-500">
                生成二维码中...
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-2.5">
          <div
            className="w-full truncate rounded-xl border px-3 py-2.5 text-center font-mono text-xs select-all"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-input)' }}
          >
            {inviteUrl}
          </div>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl py-2.5 text-base transition active:scale-98"
            style={{
              background: 'var(--accent-primary)',
              color: 'var(--text-inverse)'
            }}
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? '已复制邀请链接' : '复制邀请链接'}</span>
          </button>

          <div className="grid grid-cols-1 xs:grid-cols-2 fold:grid-cols-1 short-landscape:grid-cols-1 gap-2">
            <button
              type="button"
              onClick={onToggleLock}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border py-2.5 px-3 text-xs transition active:scale-98"
              style={{
                borderColor: locked ? 'var(--accent-gold)' : 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: locked ? 'var(--accent-gold)' : 'var(--text-primary)'
              }}
            >
              {locked ? (
                <Lock className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Unlock className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{locked ? '已锁房（点此解锁）' : '人齐锁房'}</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={hasPassword}
              aria-label="房间密码"
              onClick={() => onUpdatePassword(hasPassword ? null : generateRoomPassword())}
              className="flex min-h-11 items-center justify-between gap-2 rounded-xl border py-2.5 px-3 text-xs xs:col-span-2 fold:col-span-1 short-landscape:col-span-1 transition active:scale-98"
              style={{
                borderColor: hasPassword ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound
                  className="h-3.5 w-3.5 shrink-0"
                  style={{
                    color: hasPassword ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                />
                <span>房间密码</span>
              </span>
              <span
                aria-hidden="true"
                className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition"
                style={{
                  borderColor: hasPassword ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: hasPassword ? 'var(--accent-primary)' : 'var(--bg-input)'
                }}
              >
                <span
                  className="inline-block h-3.5 w-3.5 rounded-full transition-transform"
                  style={{
                    background: hasPassword ? 'var(--text-inverse)' : 'var(--text-primary)',
                    transform: hasPassword ? 'translateX(16px)' : 'translateX(0)'
                  }}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={entryPolicy === 'guest'}
              aria-disabled={!hasPassword}
              aria-label="允许游客"
              disabled={!hasPassword}
              onClick={onToggleEntryPolicy}
              className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border py-2.5 px-3 text-xs xs:col-span-2 fold:col-span-1 short-landscape:col-span-1 transition ${
                !hasPassword ? 'cursor-not-allowed opacity-60' : 'active:scale-98'
              }`}
              style={{
                borderColor:
                  entryPolicy === 'guest' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Users
                  className="h-3.5 w-3.5 shrink-0"
                  style={{
                    color: entryPolicy === 'guest' ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                />
                <span>{hasPassword ? '允许游客' : '允许游客（需先设密码）'}</span>
              </span>
              <span
                aria-hidden="true"
                className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition"
                style={{
                  borderColor:
                    entryPolicy === 'guest' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: entryPolicy === 'guest' ? 'var(--accent-primary)' : 'var(--bg-input)'
                }}
              >
                <span
                  className="inline-block h-3.5 w-3.5 rounded-full transition-transform"
                  style={{
                    background:
                      entryPolicy === 'guest' ? 'var(--text-inverse)' : 'var(--text-primary)',
                    transform: entryPolicy === 'guest' ? 'translateX(16px)' : 'translateX(0)'
                  }}
                />
              </span>
            </button>

            {hasPassword && roomPassword && (
              <div
                className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 xs:col-span-2 fold:col-span-1 short-landscape:col-span-1"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-input)'
                }}
              >
                <span className="min-w-0 truncate font-mono text-sm tracking-wider select-all">
                  {roomPassword}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyPassword()}
                    title="复制密码"
                    aria-label="复制房间密码"
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2 text-xs transition active:scale-95"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    {copiedPwd ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedPwd ? '已复制' : '复制'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdatePassword(generateRoomPassword())}
                    title="随机生成新 6 位密码"
                    aria-label="随机生成新 6 位密码"
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2 text-xs transition active:scale-95"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)',
                      color: 'var(--accent-primary)'
                    }}
                  >
                    <Dices className="h-3 w-3" />
                    <span>随机</span>
                  </button>
                </div>
              </div>
            )}

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border py-2.5 px-3 text-xs transition active:scale-98"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span>重置短链</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onResetInvite();
                  setConfirmReset(false);
                }}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 text-xs transition active:scale-98"
                style={{
                  background: 'var(--accent-secondary)',
                  color: 'var(--text-on-danger)'
                }}
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span>确认作废旧码</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <CopyFallbackModal
        text={fallbackText}
        title={fallbackTitle}
        onClose={() => setFallbackText(null)}
      />
    </ModalSheet>
  );
}
