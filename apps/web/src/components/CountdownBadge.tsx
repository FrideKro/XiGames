import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAudioStore } from '../stores/audioStore';

interface CountdownBadgeProps {
  endsAt: number | null;
  warnThresholdSec?: number;
  variant?: 'pill' | 'chip';
}

export function CountdownBadge({
  endsAt,
  warnThresholdSec = 10,
  variant = 'pill'
}: CountdownBadgeProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    lastTickSecRef.current = null;
    if (endsAt === null) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [endsAt]);

  const remainSeconds = endsAt !== null ? Math.max(0, Math.ceil((endsAt - nowMs) / 1000)) : 0;

  useEffect(() => {
    if (endsAt === null) return;
    if (remainSeconds >= 1 && remainSeconds <= 5 && lastTickSecRef.current !== remainSeconds) {
      lastTickSecRef.current = remainSeconds;
      useAudioStore.getState().playSfx(remainSeconds <= 3 ? 'tick-urgent' : 'tick');
    }
  }, [endsAt, remainSeconds]);

  if (endsAt === null) return null;

  const isWarning = remainSeconds <= warnThresholdSec;

  if (variant === 'chip') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs"
        style={{
          background: isWarning
            ? 'color-mix(in srgb, var(--accent-danger) 18%, transparent)'
            : 'var(--bg-elevated)',
          color: isWarning ? 'var(--accent-danger)' : 'var(--text-primary)'
        }}
      >
        <Clock className="h-3.5 w-3.5" />
        <span>{remainSeconds}s</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1${isWarning ? ' animate-pulse' : ''}`}
      style={{
        borderColor: isWarning ? 'var(--accent-danger)' : 'var(--border-subtle)',
        background: isWarning
          ? 'color-mix(in srgb, var(--accent-danger) 12%, var(--bg-elevated))'
          : 'var(--bg-elevated)',
        color: isWarning ? 'var(--accent-danger)' : 'var(--accent-primary)'
      }}
    >
      <Clock className="h-3.5 w-3.5" />
      <span>{remainSeconds}s</span>
    </span>
  );
}
