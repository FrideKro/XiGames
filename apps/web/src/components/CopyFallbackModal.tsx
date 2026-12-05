import { useEffect, useRef } from 'react';
import { ModalSheet } from './ModalSheet';

interface CopyFallbackModalProps {
  text: string | null;
  title?: string;
  onClose: () => void;
}

// 微信或非 HTTPS 环境下自动复制可能失败，兜底展示自动全选文本供长按复制
export function CopyFallbackModal({
  text,
  title = '手动复制内容',
  onClose
}: CopyFallbackModalProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (text === null) return;
    textareaRef.current?.focus();
    textareaRef.current?.select();
  }, [text]);

  return (
    <ModalSheet open={text !== null} onClose={onClose} title={title} closeLabel="关闭复制弹窗">
      <div className="space-y-3">
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          自动复制受限，请长按下方文本框手动选择复制
        </p>
        <textarea
          ref={textareaRef}
          readOnly
          value={text ?? ''}
          rows={6}
          className="cyber-input w-full resize-none rounded-xl p-3 font-mono text-sm leading-relaxed select-all"
        />
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 w-full rounded-xl py-2.5 text-base transition active:scale-98"
          style={{
            background: 'var(--accent-primary)',
            color: 'var(--text-inverse)'
          }}
        >
          完成
        </button>
      </div>
    </ModalSheet>
  );
}
