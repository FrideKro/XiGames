import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, Monitor, RefreshCw, Tv } from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard';
import { useTransientFlag } from '../hooks/useTransientFlag';
import { CopyFallbackModal } from './CopyFallbackModal';
import { ModalSheet } from './ModalSheet';
import { Badge, Button } from './ui';

interface PublicScreenModalProps {
  open: boolean;
  onClose: () => void;
  inviteCode: string;
  screenToken?: string;
  screenCount: number;
  onResetScreenToken: () => void;
}

export function PublicScreenModal({
  open,
  onClose,
  inviteCode,
  screenToken,
  screenCount,
  onResetScreenToken
}: PublicScreenModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, triggerCopied] = useTransientFlag();
  const [confirmReset, setConfirmReset] = useState(false);
  const [fallbackText, setFallbackText] = useState<string | null>(null);

  const screenUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/screen/${inviteCode}${
          screenToken ? `?st=${encodeURIComponent(screenToken)}` : ''
        }`
      : `/screen/${inviteCode}`;

  useEffect(() => {
    if (!open || !inviteCode) return;
    let active = true;
    QRCode.toDataURL(screenUrl, {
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
  }, [open, inviteCode, screenUrl]);

  const handleCopy = async () => {
    const success = await copyTextToClipboard(screenUrl);
    if (success) {
      triggerCopied();
    } else {
      setFallbackText(screenUrl);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="投屏到电视 / 平板公屏"
      subtitle="免入座只读大屏，自动隐藏底牌与私密词，适合接管全房语音与音效公放"
      closeLabel="关闭公屏弹窗"
      maxWidthClass="sm:max-w-lg fold:max-w-xl"
    >
      <div className="grid grid-cols-1 gap-5 fold:grid-cols-[auto_minmax(0,1fr)] fold:items-center">
        <div className="flex flex-col items-center gap-2">
          <div
            className="gilded-corner-frame rounded-2xl border p-3"
            style={{
              borderColor: 'var(--border-glow)',
              background: '#fffcf7',
              boxShadow: 'var(--card-shadow)'
            }}
          >
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="公屏直连二维码"
                className="h-44 w-44 xs:h-52 xs:w-52 rounded-lg"
              />
            ) : (
              <div
                className="flex h-44 w-44 xs:h-52 xs:w-52 items-center justify-center text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                二维码生成中...
              </div>
            )}
          </div>
          <Badge tone={screenCount > 0 ? 'success' : 'neutral'}>
            <Tv className="h-3.5 w-3.5" />
            <span>{screenCount > 0 ? `已有 ${screenCount} 块公屏在线` : '暂无公屏连接'}</span>
          </Badge>
        </div>

        <div className="space-y-3">
          <div
            className="rounded-2xl border p-3 text-xs leading-relaxed"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-secondary)'
            }}
          >
            <div
              className="mb-1 flex items-center gap-1.5 text-sm"
              style={{ color: 'var(--text-primary)' }}
            >
              <Monitor className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
              <span>使用建议</span>
            </div>
            <p>1. 用电视浏览器、iPad 或电脑扫码打开，进入后点击「一键全屏并公放」</p>
            <p>2. 链接内含本房直连令牌，无需登录或重输房密，房间解散后自动失效</p>
            <p>3. 切换到《害你在心口难开》《秘密任务》时会自动进入防窥保护看板</p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              variant="primary"
              size="md"
              onClick={() => window.open(screenUrl, '_blank', 'noopener,noreferrer')}
              className="w-full"
            >
              <ExternalLink className="h-4 w-4" />
              <span>本机新窗口打开</span>
            </Button>
            <Button variant="secondary" size="md" onClick={handleCopy} className="w-full">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? '已复制链接' : '复制公屏链接'}</span>
            </Button>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              若公屏链接泄露，可重置令牌并断开旧投屏
            </span>
            {confirmReset ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    onResetScreenToken();
                    setConfirmReset(false);
                  }}
                >
                  确认重置
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
                  取消
                </Button>
              </div>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmReset(true)}>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>重置公屏令牌</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      <CopyFallbackModal
        title="复制公屏直连链接"
        text={fallbackText}
        onClose={() => setFallbackText(null)}
      />
    </ModalSheet>
  );
}
