import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldAlert, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { triggerHaptic } from '../lib/haptics';

const TOUCH_SCROLL_CANCEL_PX = 12;

interface SecretCardProps {
  title: string;
  secretText: string | null;
  emptyPlaceholder?: string;
  subtitle?: string;
  secretSubtitle?: string;
}

export function SecretCard({
  title,
  secretText,
  emptyPlaceholder = '你是白板（无词）',
  subtitle = '按住不放即可查看，松手自动加密遮盖',
  secretSubtitle
}: SecretCardProps) {
  const [peeking, setPeeking] = useState(false);
  const pointerStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    pointerType: string;
  } | null>(null);

  useEffect(() => {
    if (!peeking) return;
    const hide = () => {
      pointerStartRef.current = null;
      setPeeking(false);
    };
    const handlePointerEnd = (ev: globalThis.PointerEvent) => {
      if (pointerStartRef.current && ev.pointerId !== pointerStartRef.current.pointerId) return;
      hide();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        hide();
      }
    };
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [peeking]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (peeking && pointerStartRef.current !== null && !e.isPrimary) return;
    pointerStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      pointerType: e.pointerType
    };
    if (e.pointerType !== 'touch') {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    setPeeking(true);
    triggerHaptic('tap');
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!peeking || !start) return;
    if (e.pointerId !== start.pointerId) return;
    if (start.pointerType === 'touch' || e.pointerType === 'touch') {
      const dist = Math.hypot(e.clientX - start.startX, e.clientY - start.startY);
      if (dist > TOUCH_SCROLL_CANCEL_PX) {
        pointerStartRef.current = null;
        setPeeking(false);
      }
    }
  };

  const handlePointerRelease = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerStartRef.current && e.pointerId !== pointerStartRef.current.pointerId) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
    pointerStartRef.current = null;
    setPeeking(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      setPeeking(true);
    }
  };

  const handleKeyUp = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      setPeeking(false);
    }
  };

  return (
    <motion.div
      layout
      role="button"
      tabIndex={0}
      aria-label={`${title}，按住或按住空格查看底牌`}
      aria-pressed={peeking}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      onLostPointerCapture={() => {
        pointerStartRef.current = null;
        setPeeking(false);
      }}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={() => {
        pointerStartRef.current = null;
        setPeeking(false);
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="cyber-card-glow relative select-none overflow-hidden rounded-2xl p-4 xs:p-5 sm:p-6 short-landscape:p-3.5 text-center transition touch-pan-y no-touch-callout cursor-pointer focus:outline-none focus-visible:ring-2"
      style={{
        borderColor: peeking ? 'var(--accent-primary)' : 'var(--border-glow)',
        background: peeking
          ? 'linear-gradient(155deg, color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated)) 0%, var(--bg-surface) 58%, color-mix(in srgb, var(--accent-primary) 10%, var(--bg-elevated)) 100%)'
          : 'var(--bg-surface)',
        boxShadow: peeking
          ? 'inset 0 1px 0 var(--surface-highlight), 0 0 0 1px color-mix(in srgb, var(--accent-primary) 42%, transparent), 0 18px 36px -14px rgba(194, 65, 12, 0.36)'
          : undefined
      }}
    >
      {/* 桌游烫金四角装饰线 */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 rounded-tl border-l border-t transition-colors"
        style={{ borderColor: peeking ? 'var(--accent-primary)' : 'var(--border-strong)' }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 rounded-tr border-r border-t transition-colors"
        style={{ borderColor: peeking ? 'var(--accent-primary)' : 'var(--border-strong)' }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 rounded-bl border-b border-l transition-colors"
        style={{ borderColor: peeking ? 'var(--accent-primary)' : 'var(--border-strong)' }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 rounded-br border-b border-r transition-colors"
        style={{ borderColor: peeking ? 'var(--accent-primary)' : 'var(--border-strong)' }}
      />

      {peeking && <div aria-hidden="true" className="secret-peek-halo" />}
      {!peeking && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, var(--accent-gold) 0, var(--accent-gold) 1px, transparent 1px, transparent 16px), repeating-linear-gradient(-45deg, var(--accent-gold) 0, var(--accent-gold) 1px, transparent 1px, transparent 16px)'
          }}
        />
      )}

      <div
        className="relative z-10 mb-3 short-landscape:mb-2 flex items-center justify-center gap-2 text-xs uppercase tracking-widest"
        style={{ color: 'var(--accent-primary)' }}
      >
        {peeking ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        <span>{peeking ? '正在查看 · 松手立即隐藏' : title}</span>
      </div>

      <div className="relative z-10 my-3.5 sm:my-5 short-landscape:my-2 flex min-h-16 sm:min-h-20 short-landscape:min-h-12 items-center justify-center">
        {peeking ? (
          <motion.div
            initial={{ scale: 0.92, opacity: 0.35 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="inline-flex items-center gap-2 px-2 text-2xl xs:text-3xl short-landscape:text-2xl tracking-wide break-words"
            style={{
              color: secretText ? 'var(--accent-gold)' : 'var(--accent-secondary)'
            }}
          >
            <Sparkles className="h-5 w-5 shrink-0 opacity-75" />
            <span>{secretText ?? emptyPlaceholder}</span>
          </motion.div>
        ) : (
          <div className="flex flex-col items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-full border"
              style={{
                borderColor: 'rgba(251, 191, 36, 0.55)',
                background: 'linear-gradient(155deg, #c2410c 0%, #8a2209 100%)',
                boxShadow: '0 4px 14px -4px rgba(138, 34, 9, 0.55)',
                color: '#fffaf2'
              }}
            >
              <Lock className="h-4 w-4" />
            </div>
            <div
              className="tavern-wood-dock shimmer-surface rounded-xl px-5 xs:px-6 py-2.5 short-landscape:py-2 text-sm sm:text-base tracking-wider"
              style={{
                borderColor: 'rgba(251, 191, 36, 0.32)',
                color: 'var(--text-on-wood)'
              }}
            >
              [ 机密内容已隐藏 · 长按查看 ]
            </div>
          </div>
        )}
      </div>

      <div
        className="relative z-10 flex items-center justify-center gap-1.5 text-xs"
        style={{ color: 'var(--text-muted)' }}
      >
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        <span>{peeking && secretSubtitle ? secretSubtitle : subtitle}</span>
      </div>
    </motion.div>
  );
}
