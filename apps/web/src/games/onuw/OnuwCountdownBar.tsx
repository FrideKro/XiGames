import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAudioStore } from '../../stores/audioStore';

function formatClockSeconds(sec: number): string {
  const safe = Math.max(0, Math.ceil(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

export function OnuwNightCountdown({
  serverNow,
  stepEndsAt,
  totalSeconds,
  roleLabel,
  isMyTurn
}: {
  serverNow: number;
  stepEndsAt: number | null;
  totalSeconds: number;
  roleLabel: string;
  isMyTurn: boolean;
}) {
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [clockOffset, setClockOffset] = useState(() => serverNow - Date.now());
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    setClockOffset(serverNow - Date.now());
  }, [serverNow]);

  useEffect(() => {
    lastTickSecRef.current = null;
    setNowTick(Date.now());
    const id = window.setInterval(() => {
      setNowTick(Date.now());
    }, 150);
    return () => window.clearInterval(id);
  }, [stepEndsAt]);

  const totalMs = Math.max(1000, totalSeconds * 1000);
  const remainingMs = stepEndsAt !== null ? Math.max(0, stepEndsAt - (nowTick + clockOffset)) : 0;
  const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

  useEffect(() => {
    if (stepEndsAt === null) return;
    if (remainingSec >= 1 && remainingSec <= 3 && lastTickSecRef.current !== remainingSec) {
      lastTickSecRef.current = remainingSec;
      useAudioStore.getState().playSfx('tick');
    }
  }, [stepEndsAt, remainingSec]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <span
            className="h-2.5 w-2.5 rounded-full animate-pulse"
            style={{ background: 'var(--accent-primary)' }}
          />
          <span>当前唤醒：{roleLabel}</span>
        </div>
        <span
          className="inline-flex items-center gap-1 font-mono text-sm"
          style={{ color: 'var(--accent-gold)' }}
        >
          <Clock className="h-3.5 w-3.5" />
          {formatClockSeconds(remainingMs / 1000)}
        </span>
      </div>

      <div
        className="h-2 w-full overflow-hidden rounded-full"
        style={{ background: 'var(--bg-input)' }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-150 ease-linear"
          style={{
            width: `${progressPct}%`,
            background: isMyTurn ? 'var(--accent-gold)' : 'var(--accent-primary)'
          }}
        />
      </div>
    </>
  );
}

export function OnuwDiscussionCountdown({
  serverNow,
  discussionEndsAt
}: {
  serverNow: number;
  discussionEndsAt: number | null;
}) {
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [clockOffset, setClockOffset] = useState(() => serverNow - Date.now());
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    setClockOffset(serverNow - Date.now());
  }, [serverNow]);

  useEffect(() => {
    lastTickSecRef.current = null;
    setNowTick(Date.now());
    const id = window.setInterval(() => {
      setNowTick(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [discussionEndsAt]);

  const remainingMs =
    discussionEndsAt !== null ? Math.max(0, discussionEndsAt - (nowTick + clockOffset)) : 0;
  const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));

  useEffect(() => {
    if (discussionEndsAt === null) return;
    if (remainingSec >= 1 && remainingSec <= 5 && lastTickSecRef.current !== remainingSec) {
      lastTickSecRef.current = remainingSec;
      useAudioStore.getState().playSfx(remainingSec <= 3 ? 'tick-urgent' : 'tick');
    }
  }, [discussionEndsAt, remainingSec]);

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-3 py-1 font-mono text-xs"
      style={{ borderColor: 'var(--border-glow)', color: 'var(--accent-gold)' }}
    >
      <Clock className="h-3.5 w-3.5" />
      <span>剩余 {formatClockSeconds(remainingMs / 1000)}</span>
    </span>
  );
}
