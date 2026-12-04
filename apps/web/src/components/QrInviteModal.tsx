import type { RoomEntryPolicy } from '@xigames/shared';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Lock, RefreshCw, ShieldCheck, Unlock, Users, X } from 'lucide-react';
import { motion } from 'motion/react';

interface QrInviteModalProps {
  open: boolean;
  onClose: () => void;
  inviteCode: string;
  locked: boolean;
  entryPolicy: RoomEntryPolicy;
  onToggleLock: () => void;
  onToggleEntryPolicy: () => void;
  onResetInvite: () => void;
}

export function QrInviteModal({
  open,
  onClose,
  inviteCode,
  locked,
  entryPolicy,
  onToggleLock,
  onToggleEntryPolicy,
  onResetInvite
}: QrInviteModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const inviteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/j/${inviteCode}` : `/j/${inviteCode}`;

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

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback: prompt selection
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 xs:p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="cyber-card-glow w-full max-w-sm fold:max-w-xl short-landscape:max-w-xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto thin-scrollbar rounded-2xl sm:rounded-3xl p-4 sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg">扫码邀请朋友加入</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              高熵随机短链，仅受邀成员可进入
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭邀请弹窗"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:opacity-80"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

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
              className="w-full truncate rounded-lg border px-3 py-2 text-center font-mono text-xs"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-input)' }}
            >
              {inviteUrl}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-base transition active:scale-98"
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
                className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 px-3 text-xs"
                style={{
                  borderColor: locked ? 'var(--accent-gold)' : 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: locked ? 'var(--accent-gold)' : 'var(--text-primary)'
                }}
              >
                {locked ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <Unlock className="h-3.5 w-3.5 shrink-0" />}
                <span>{locked ? '已锁房（点此解锁）' : '人齐锁房'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleEntryPolicy}
                className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 px-3 text-xs xs:col-span-2 fold:col-span-1 short-landscape:col-span-1"
                style={{
                  borderColor:
                    entryPolicy === 'registered' ? 'var(--accent-gold)' : 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color:
                    entryPolicy === 'registered' ? 'var(--accent-gold)' : 'var(--text-primary)'
                }}
              >
                {entryPolicy === 'registered' ? (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Users className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {entryPolicy === 'registered'
                    ? '门槛：仅注册玩家（点击切回允许游客）'
                    : '门槛：允许游客（点击限注册玩家）'}
                </span>
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 px-3 text-xs"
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
                  className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 text-xs"
                  style={{
                    background: 'var(--accent-secondary)',
                    color: '#fff'
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                  <span>确认作废旧码</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
