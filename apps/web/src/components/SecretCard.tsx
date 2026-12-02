import { useState } from 'react';
import { Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';

interface SecretCardProps {
  title: string;
  secretText: string | null;
  emptyPlaceholder?: string;
  subtitle?: string;
}

export function SecretCard({
  title,
  secretText,
  emptyPlaceholder = '你是白板（无词）',
  subtitle = '按住不放即可查看，松手自动加密遮盖'
}: SecretCardProps) {
  const [peeking, setPeeking] = useState(false);

  return (
    <motion.div
      layout
      onPointerDown={() => setPeeking(true)}
      onPointerUp={() => setPeeking(false)}
      onPointerLeave={() => setPeeking(false)}
      onPointerCancel={() => setPeeking(false)}
      onContextMenu={(e) => e.preventDefault()}
      className="cyber-card-glow relative select-none overflow-hidden rounded-2xl p-4 xs:p-5 sm:p-6 text-center transition touch-none cursor-pointer"
      style={{
        borderColor: peeking ? 'var(--accent-primary)' : 'var(--border-glow)'
      }}
    >
      <div className="mb-3 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--accent-primary)' }}>
        {peeking ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        <span>{title}</span>
      </div>

      <div className="my-3.5 sm:my-5 flex min-h-16 sm:min-h-20 items-center justify-center">
        {peeking ? (
          <motion.div
            initial={{ scale: 0.94, opacity: 0.4 }}
            animate={{ scale: 1, opacity: 1 }}
            className="px-2 text-2xl xs:text-3xl font-extrabold tracking-wide break-words"
            style={{
              color: secretText ? 'var(--accent-gold)' : 'var(--accent-secondary)'
            }}
          >
            {secretText ?? emptyPlaceholder}
          </motion.div>
        ) : (
          <div className="flex flex-col items-center gap-2" style={{ color: 'var(--text-muted)' }}>
            <div
              className="rounded-xl border border-dashed px-4 xs:px-6 py-3 text-xs xs:text-sm font-medium tracking-wider"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              [ 机密内容已隐藏 · 长按查看 ]
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
        <ShieldAlert className="h-3.5 w-3.5" />
        <span>{subtitle}</span>
      </div>
    </motion.div>
  );
}
