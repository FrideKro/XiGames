import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Lock, RefreshCw, Unlock, X } from 'lucide-react';
import { motion } from 'motion/react';

interface QrInviteModalProps {
  open: boolean;
  onClose: () => void;
  inviteCode: string;
  locked: boolean;
  onToggleLock: () => void;
  onResetInvite: () => void;
}

export function QrInviteModal({
  open,
  onClose,
  inviteCode,
  locked,
  onToggleLock,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className="cyber-card-glow w-full max-w-sm rounded-2xl p-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">扫码邀请朋友加入</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              高熵随机短链，仅受邀成员可进入
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:opacity-80"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 flex flex-col items-center">
          <div className="rounded-2xl bg-slate-50 p-3 shadow-inner">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="房间邀请二维码" className="h-52 w-52 rounded-lg" />
            ) : (
              <div className="flex h-52 w-52 items-center justify-center text-xs text-slate-500">
                生成二维码中...
              </div>
            )}
          </div>
          <div
            className="mt-3 w-full truncate rounded-lg border px-3 py-2 text-center font-mono text-xs"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-input)' }}
          >
            {inviteUrl}
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition active:scale-98"
            style={{
              background: 'var(--accent-primary)',
              color: 'var(--text-inverse)'
            }}
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? '已复制邀请链接' : '复制邀请链接'}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleLock}
              className="flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium"
              style={{
                borderColor: locked ? 'var(--accent-gold)' : 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: locked ? 'var(--accent-gold)' : 'var(--text-primary)'
              }}
            >
              {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              <span>{locked ? '已锁房（点此解锁）' : '人齐锁房'}</span>
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>重置短链</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onResetInvite();
                  setConfirmReset(false);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold"
                style={{
                  background: 'var(--accent-secondary)',
                  color: '#fff'
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>确认作废旧码</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
