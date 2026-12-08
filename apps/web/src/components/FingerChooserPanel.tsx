import { useEffect, useMemo, useRef, useState } from 'react';
import { Fingerprint, Plus, RotateCcw, Sparkles } from 'lucide-react';

interface TouchPoint {
  id: number;
  x: number;
  y: number;
  color: string;
  isSim?: boolean;
  label?: string;
}

const FINGER_COLORS = [
  '#22d3ee',
  '#f43f5e',
  '#fbbf24',
  '#34d399',
  '#a78bfa',
  '#fb923c',
  '#38bdf8',
  '#e879f9'
];

const COUNTDOWN_DURATION_MS = 2000;

export function FingerChooserPanel() {
  const padRef = useRef<HTMLDivElement | null>(null);
  const nextSimIdRef = useRef(-1);

  const [winnerCount, setWinnerCount] = useState<1 | 2 | 3>(1);
  const [livePointers, setLivePointers] = useState<TouchPoint[]>([]);
  const [simPointers, setSimPointers] = useState<TouchPoint[]>([]);
  const [phase, setPhase] = useState<'waiting' | 'countdown' | 'locked'>('waiting');
  const [countdownMs, setCountdownMs] = useState(COUNTDOWN_DURATION_MS);
  const [lockedSnapshot, setLockedSnapshot] = useState<TouchPoint[]>([]);
  const [winnerIds, setWinnerIds] = useState<number[]>([]);

  const allPointers = useMemo(() => [...livePointers, ...simPointers], [livePointers, simPointers]);
  const minRequired = Math.max(2, winnerCount + 1);

  const allPointersRef = useRef(allPointers);
  allPointersRef.current = allPointers;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // 当触点数变化且处于 waiting/countdown 时重新判定是否开始 2 秒倒计时
  useEffect(() => {
    if (phaseRef.current === 'locked') return;

    if (allPointers.length < minRequired) {
      setPhase('waiting');
      setCountdownMs(COUNTDOWN_DURATION_MS);
      return;
    }

    setPhase('countdown');
    const startedAt = Date.now();
    setCountdownMs(COUNTDOWN_DURATION_MS);

    const interval = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const remain = Math.max(0, COUNTDOWN_DURATION_MS - elapsed);
      setCountdownMs(remain);

      if (remain <= 0) {
        clearInterval(interval);
        const current = allPointersRef.current;
        if (current.length < minRequired) return;

        // Fisher-Yates 无偏洗牌
        const shuffled = [...current];
        for (let i = shuffled.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
        }
        const picked = shuffled.slice(0, winnerCount).map((p) => p.id);

        setLockedSnapshot(current);
        setWinnerIds(picked);
        setPhase('locked');

        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([70, 40, 120]);
          }
        } catch {
          // 忽略部分浏览器震动限制
        }
      }
    }, 50);

    return () => clearInterval(interval);
  }, [allPointers.length, minRequired, winnerCount]);

  const toLocalCoords = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.max(28, Math.min(rect.width - 28, clientX - rect.left)),
      y: Math.max(28, Math.min(rect.height - 28, clientY - rect.top))
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase === 'locked') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const { x, y } = toLocalCoords(e.clientX, e.clientY);
    setLivePointers((prev) => {
      if (prev.some((p) => p.id === e.pointerId)) return prev;
      const color = FINGER_COLORS[(prev.length + simPointers.length) % FINGER_COLORS.length]!;
      return [...prev, { id: e.pointerId, x, y, color }];
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase === 'locked') return;
    const { x, y } = toLocalCoords(e.clientX, e.clientY);
    setLivePointers((prev) => prev.map((p) => (p.id === e.pointerId ? { ...p, x, y } : p)));
  };

  const removeLivePointer = (pointerId: number) => {
    setLivePointers((prev) => prev.filter((p) => p.id !== pointerId));
  };

  const handleAddSimFinger = () => {
    if (phase === 'locked') return;
    const rect = padRef.current?.getBoundingClientRect();
    const w = rect?.width || 280;
    const h = rect?.height || 260;
    const id = nextSimIdRef.current--;
    const index = livePointers.length + simPointers.length;
    const angle = (index * 137.5 * Math.PI) / 180;
    const radius = Math.min(w, h) * 0.28;
    const x = Math.max(36, Math.min(w - 36, w / 2 + Math.cos(angle) * radius));
    const y = Math.max(36, Math.min(h - 36, h / 2 + Math.sin(angle) * radius));
    const color = FINGER_COLORS[index % FINGER_COLORS.length]!;

    setSimPointers((prev) => [...prev, { id, x, y, color, isSim: true, label: `${index + 1}` }]);
  };

  const handleReset = () => {
    setPhase('waiting');
    setCountdownMs(COUNTDOWN_DURATION_MS);
    setLockedSnapshot([]);
    setWinnerIds([]);
    setLivePointers([]);
    setSimPointers([]);
  };

  const displayedPointers = phase === 'locked' ? lockedSnapshot : allPointers;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs">
          <span style={{ color: 'var(--text-muted)' }}>抽取人数：</span>
          {([1, 2, 3] as const).map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => {
                setWinnerCount(cnt);
                if (phase === 'locked') handleReset();
              }}
              className="min-h-9 rounded-lg border px-2.5 py-1 transition active:scale-95"
              style={{
                borderColor: winnerCount === cnt ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background:
                  winnerCount === cnt
                    ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                    : 'var(--bg-elevated)',
                color: winnerCount === cnt ? 'var(--accent-primary)' : 'var(--text-primary)'
              }}
            >
              {cnt} 人
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={phase === 'locked' || allPointers.length >= 10}
            onClick={handleAddSimFinger}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-45"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>模拟手指</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>重置</span>
          </button>
        </div>
      </div>

      {/* 多指触控画板 */}
      <div
        ref={padRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => removeLivePointer(e.pointerId)}
        onPointerCancel={(e) => removeLivePointer(e.pointerId)}
        className="relative h-[min(52dvh,400px)] min-h-72 short-landscape:h-[max(12.5rem,calc(100dvh-11.5rem))] short-landscape:min-h-48 w-full overflow-hidden rounded-3xl border-2 select-none"
        style={{
          touchAction: 'none',
          borderColor:
            phase === 'locked'
              ? 'var(--accent-gold)'
              : phase === 'countdown'
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
          background:
            'radial-gradient(circle at center, color-mix(in srgb, var(--accent-primary) 8%, var(--bg-elevated)), var(--bg-input))'
        }}
      >
        {/* 中心引导提示 */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          {phase === 'waiting' && (
            <>
              <Fingerprint
                className="mb-2 h-10 w-10 opacity-75"
                style={{ color: 'var(--accent-primary)' }}
              />
              <div className="text-base">大家把手指同时按在屏幕上（至少 {minRequired} 根手指）</div>
              <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                稳住 2 秒自动抽出 {winnerCount} 位幸运先手；单机也可点上方「模拟手指」体验
              </div>
            </>
          )}

          {phase === 'countdown' && (
            <div
              className="w-56 rounded-2xl border px-4 py-2.5 backdrop-blur-sm space-y-1.5"
              style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-surface)' }}
            >
              <div className="font-mono text-2xl" style={{ color: 'var(--accent-primary)' }}>
                {(countdownMs / 1000).toFixed(1)}s
              </div>
              <div className="text-xs">已锁定 {allPointers.length} 根手指，别松手…</div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full"
                style={{ background: 'var(--bg-input)' }}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-75"
                  style={{
                    width: `${Math.min(100, Math.max(0, Math.round((1 - countdownMs / COUNTDOWN_DURATION_MS) * 100)))}%`,
                    background: 'var(--accent-primary)'
                  }}
                />
              </div>
            </div>
          )}

          {phase === 'locked' && (
            <div
              className="pointer-events-auto z-20 rounded-2xl border px-4 py-3 text-center backdrop-blur-md"
              style={{ borderColor: 'var(--accent-gold)', background: 'var(--bg-surface)' }}
            >
              <div
                className="flex items-center justify-center gap-1.5 text-base"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Sparkles className="h-4 w-4" />
                <span>金环幸运儿已选出</span>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="mt-2 min-h-9 rounded-xl px-4 py-1.5 text-xs transition active:scale-95"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                再抽一次
              </button>
            </div>
          )}
        </div>

        {/* 触点光环 */}
        {displayedPointers.map((pt, index) => {
          const isWinner = phase === 'locked' && winnerIds.includes(pt.id);
          const isDimmed = phase === 'locked' && !isWinner;

          return (
            <div
              key={pt.id}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-200"
              style={{
                left: pt.x,
                top: pt.y,
                opacity: isDimmed ? 0.25 : 1,
                transform: `translate(-50%, -50%) scale(${isWinner ? 1.25 : 1})`
              }}
            >
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-full border-4 font-mono text-base shadow-lg ${
                  isWinner ? 'animate-pulse' : ''
                }`}
                style={{
                  borderColor: isWinner ? 'var(--accent-gold)' : pt.color,
                  background: isWinner
                    ? 'color-mix(in srgb, var(--accent-gold) 35%, transparent)'
                    : `${pt.color}33`,
                  boxShadow: isWinner
                    ? '0 0 24px rgba(251, 191, 36, 0.75)'
                    : `0 0 16px ${pt.color}55`,
                  color: 'var(--text-primary)'
                }}
              >
                {isWinner ? 'WIN' : (pt.label ?? index + 1)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
