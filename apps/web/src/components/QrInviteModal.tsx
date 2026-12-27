import { generateRoomPassword, type RoomEntryPolicy } from '@xigames/shared';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Dices, KeyRound, Lock, RefreshCw, Share2, Unlock, Users } from 'lucide-react';
import { canUseNativeShare, copyTextToClipboard, shareNative } from '../lib/clipboard';
import { triggerHaptic } from '../lib/haptics';
import { useTransientFlag } from '../hooks/useTransientFlag';
import { CopyFallbackModal } from './CopyFallbackModal';
import { ModalSheet } from './ModalSheet';
import { Button, Switch } from './ui';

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
        dark: '#241710',
        light: '#fffcf7'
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
      triggerHaptic('confirm');
      triggerCopied();
    } else {
      setFallbackTitle('复制邀请链接');
      setFallbackText(inviteUrl);
    }
  };

  const nativeShareAvailable = canUseNativeShare();

  const handleNativeShare = async () => {
    const text =
      hasPassword && roomPassword
        ? `来一起玩嘻游宝盒！房间密码：${roomPassword}`
        : '来一起玩嘻游宝盒，点开链接直接入座';
    const result = await shareNative({
      title: '嘻游宝盒 · 聚会房间邀请',
      text,
      url: inviteUrl
    });
    if (result === 'unsupported') {
      void handleCopy();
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
          <div
            className="gilded-corner-frame rounded-2xl border p-3 sm:p-3.5"
            style={{
              borderColor: 'var(--border-glow)',
              background: '#fffcf7',
              boxShadow: 'var(--card-shadow)'
            }}
          >
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="房间邀请二维码"
                className="h-44 w-44 xs:h-52 xs:w-52 short-landscape:h-36 short-landscape:w-36 rounded-lg"
              />
            ) : (
              <div
                className="flex h-44 w-44 xs:h-52 xs:w-52 short-landscape:h-36 short-landscape:w-36 items-center justify-center text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                生成二维码中...
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-2.5">
          <div
            className="w-full truncate rounded-xl border px-3 py-2.5 text-center font-mono text-xs select-all"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-input)',
              color: 'var(--text-secondary)'
            }}
          >
            {inviteUrl}
          </div>

          <div className={nativeShareAvailable ? 'grid grid-cols-1 xs:grid-cols-2 gap-2' : ''}>
            <Button variant="primary" size="md" fullWidth shimmer onClick={() => void handleCopy()}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? '已复制邀请链接' : '复制邀请链接'}</span>
            </Button>
            {nativeShareAvailable && (
              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => void handleNativeShare()}
              >
                <Share2 className="h-4 w-4" />
                <span>系统分享</span>
              </Button>
            )}
          </div>

          <div className="space-y-2">
            <Switch
              checked={hasPassword}
              onChange={() => onUpdatePassword(hasPassword ? null : generateRoomPassword())}
              ariaLabel="房间密码"
              label="房间密码"
              icon={
                <KeyRound
                  className="h-3.5 w-3.5 shrink-0"
                  style={{
                    color: hasPassword ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                />
              }
            />

            <Switch
              checked={entryPolicy === 'guest'}
              disabled={!hasPassword}
              onChange={onToggleEntryPolicy}
              ariaLabel="允许游客"
              label={hasPassword ? '允许游客' : '允许游客（需先设密码）'}
              icon={
                <Users
                  className="h-3.5 w-3.5 shrink-0"
                  style={{
                    color: entryPolicy === 'guest' ? 'var(--accent-primary)' : 'var(--text-muted)'
                  }}
                />
              }
            />

            {hasPassword && roomPassword && (
              <div
                className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                style={{
                  borderColor: 'var(--border-accent)',
                  background: 'var(--bg-input)'
                }}
              >
                <span className="min-w-0 truncate font-mono text-sm tracking-wider select-all">
                  {roomPassword}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCopyPassword()}
                    title="复制密码"
                    aria-label="复制房间密码"
                  >
                    {copiedPwd ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedPwd ? '已复制' : '复制'}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onUpdatePassword(generateRoomPassword())}
                    title="随机生成新 6 位密码"
                    aria-label="随机生成新 6 位密码"
                  >
                    <Dices className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                    <span>随机</span>
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant={locked ? 'gold' : 'secondary'}
                size="md"
                onClick={onToggleLock}
                className="px-2.5 text-xs"
              >
                {locked ? (
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Unlock className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{locked ? '已锁房' : '人齐锁房'}</span>
              </Button>

              {!confirmReset ? (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setConfirmReset(true)}
                  className="px-2.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                  <span>重置短链</span>
                </Button>
              ) : (
                <Button
                  variant="danger"
                  size="md"
                  onClick={() => {
                    onResetInvite();
                    setConfirmReset(false);
                  }}
                  className="px-2.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                  <span>确认作废旧码</span>
                </Button>
              )}
            </div>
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
