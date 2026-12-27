import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent
} from 'react';
import { Flame, Lock, ShieldCheck, Sparkles, Unlock } from 'lucide-react';
import { DUO_BOUNDARY_TAGS, type DuoBoundaryTag } from '@xigames/games';
import { triggerHaptic } from '../lib/haptics';

export interface ConsentUnlockGateProps {
  title?: string;
  subtitle?: string;
  holdMs?: number;
  unlocked?: boolean;
  /** 已确认人数（联机双端同步解锁时使用） */
  confirmedCount?: number;
  requiredCount?: number;
  selfConfirmed?: boolean;
  /** 是否展示开局/解锁前的私密禁区屏蔽标签 */
  showBoundaries?: boolean;
  selectedBoundaries?: readonly DuoBoundaryTag[];
  onToggleBoundary?: (tag: DuoBoundaryTag) => void;
  /** 长按完成时触发 */
  onConfirm: () => void;
  compact?: boolean;
}

export function ConsentUnlockGate({
  title = '双人共识解锁高能档位',
  subtitle = '按住下方暖光印章 2 秒确认双方都准备好进入更亲密的互动，随时可以跳过或叫停',
  holdMs = 2000,
  unlocked = false,
  confirmedCount = 0,
  requiredCount = 1,
  selfConfirmed = false,
  showBoundaries = false,
  selectedBoundaries = [],
  onToggleBoundary,
  onConfirm,
  compact = false
}: ConsentUnlockGateProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const triggeredRef = useRef(false);

  const stopHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!holding) return;
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        stopHold();
      }
    };
    window.addEventListener('blur', stopHold);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', stopHold);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [holding, stopHold]);

  const beginHold = () => {
    if (unlocked || selfConfirmed) return;
    triggeredRef.current = false;
    setHolding(true);
    startRef.current = performance.now();
    triggerHaptic('tap');

    const tick = (now: number) => {
      const elapsed = now - startRef.current;
      const ratio = Math.min(1, elapsed / Math.max(400, holdMs));
      setProgress(ratio);
      if (ratio >= 1 && !triggeredRef.current) {
        triggeredRef.current = true;
        setHolding(false);
        setProgress(1);
        triggerHaptic('confirm');
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    beginHold();
  };

  const handlePointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
    if (!triggeredRef.current) {
      stopHold();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      beginHold();
    }
  };

  const handleKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!triggeredRef.current) {
        stopHold();
      }
    }
  };

  if (unlocked) {
    return (
      <div
        className="cyber-card flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm"
        style={{
          borderColor: 'color-mix(in srgb, var(--accent-primary) 42%, var(--border-subtle))',
          background:
            'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 10%, var(--bg-surface)) 0%, var(--bg-surface) 100%)'
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Unlock className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span className="truncate" style={{ color: 'var(--text-primary)' }}>
            已达成双人共识 · 高能互动已开启
          </span>
        </div>
        <span className="shrink-0 text-xs" style={{ color: 'var(--accent-gold)' }}>
          随时可换题或叫停
        </span>
      </div>
    );
  }

  return (
    <div
      className={`cyber-card-glow rounded-2xl ${compact ? 'p-4' : 'p-5 sm:p-6'} space-y-4`}
      style={{
        borderColor: holding
          ? 'var(--accent-primary)'
          : 'color-mix(in srgb, var(--accent-gold) 36%, var(--border-subtle))'
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div
            className="flex items-center gap-2 text-base"
            style={{ color: 'var(--text-primary)' }}
          >
            <Flame className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span>{title}</span>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {subtitle}
          </p>
        </div>
        {requiredCount > 1 && (
          <span
            className="shrink-0 rounded-full border px-2.5 py-1 text-xs"
            style={{
              borderColor: 'var(--border-strong)',
              color: confirmedCount > 0 ? 'var(--accent-gold)' : 'var(--text-secondary)'
            }}
          >
            {confirmedCount}/{requiredCount} 已确认
          </span>
        )}
      </div>

      {showBoundaries && onToggleBoundary && (
        <div className="space-y-2">
          <div
            className="flex items-center gap-1.5 text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
            <span>私密禁区屏蔽（可选，任意一方勾选即静默跳过）</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {DUO_BOUNDARY_TAGS.map((tag) => {
              const active = selectedBoundaries.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => onToggleBoundary(tag.id)}
                  title={tag.hint}
                  className="rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: active
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                      : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)'
                  }}
                >
                  {active ? `已屏蔽 · ${tag.label}` : tag.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        disabled={selfConfirmed}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={() => {
          if (!triggeredRef.current) stopHold();
        }}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onContextMenu={(e) => e.preventDefault()}
        className="relative w-full overflow-hidden rounded-xl border px-4 py-3.5 text-sm transition select-none touch-none no-touch-callout cursor-pointer disabled:cursor-default"
        style={{
          borderColor: selfConfirmed
            ? 'var(--accent-gold)'
            : holding
              ? 'var(--accent-primary)'
              : 'var(--border-strong)',
          background: 'var(--bg-elevated)',
          color: 'var(--text-primary)'
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-75"
          style={{
            width: `${Math.round((selfConfirmed ? 1 : progress) * 100)}%`,
            background:
              'linear-gradient(90deg, color-mix(in srgb, var(--accent-primary) 26%, transparent) 0%, color-mix(in srgb, var(--accent-gold) 36%, transparent) 100%)'
          }}
        />
        <span className="relative z-10 flex items-center justify-center gap-2">
          {selfConfirmed ? (
            <>
              <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
              <span>你已确认 · 等待对方按住解锁</span>
            </>
          ) : holding ? (
            <>
              <Flame className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>保持按住不放… {Math.round(progress * 100)}%</span>
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
              <span>长按 {Math.round(holdMs / 1000)} 秒确认解锁</span>
            </>
          )}
        </span>
      </button>
    </div>
  );
}
