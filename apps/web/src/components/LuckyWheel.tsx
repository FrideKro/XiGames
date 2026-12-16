import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAvatarStore } from '../stores/avatarStore';

export interface LuckyWheelItem {
  id: string;
  label: string;
  avatar?: string;
  userId?: string | null;
}

interface LuckyWheelProps {
  items: LuckyWheelItem[];
  spinSeq: number;
  targetIndex: number | null;
  canSpin?: boolean;
  centerLabel?: string;
  onSpin?: () => void;
  onSpinComplete?: () => void;
}

const SLICE_FILLS = [
  'color-mix(in srgb, var(--accent-primary) 28%, var(--bg-elevated))',
  'color-mix(in srgb, var(--accent-secondary) 24%, var(--bg-elevated))',
  'color-mix(in srgb, var(--accent-gold) 24%, var(--bg-elevated))',
  'color-mix(in srgb, var(--accent-success) 22%, var(--bg-elevated))',
  'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-surface))',
  'color-mix(in srgb, var(--accent-secondary) 16%, var(--bg-surface))'
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad)
  };
}

function describeSlicePath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function clipLabel(text: string, maxLen = 7): string {
  const chars = [...text.trim()];
  if (chars.length <= maxLen) return chars.join('');
  return `${chars.slice(0, maxLen - 1).join('')}…`;
}

export function LuckyWheel({
  items,
  spinSeq,
  targetIndex,
  canSpin = true,
  centerLabel = '抽选',
  onSpin,
  onSpinComplete
}: LuckyWheelProps) {
  const count = items.length;
  const sliceDeg = count > 0 ? 360 / count : 360;
  const avatarCache = useAvatarStore((s) => s.cache);
  const clipBaseId = useId();

  const initialAngle = useMemo(() => {
    if (count < 2 || targetIndex === null || targetIndex < 0 || targetIndex >= count) {
      return 0;
    }
    return (360 - ((targetIndex * sliceDeg) % 360)) % 360;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [rotation, setRotation] = useState(initialAngle);
  const [isSpinning, setIsSpinning] = useState(false);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rotationRef = useRef(initialAngle);
  const lastSeqRef = useRef(spinSeq);
  const onCompleteRef = useRef(onSpinComplete);
  onCompleteRef.current = onSpinComplete;

  useEffect(() => {
    rotationRef.current = rotation;
  }, [rotation]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) {
        clearTimeout(spinTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (spinSeq <= lastSeqRef.current) return;
    lastSeqRef.current = spinSeq;

    if (count < 2 || targetIndex === null || targetIndex < 0 || targetIndex >= count) {
      return;
    }

    const currentMod = ((rotationRef.current % 360) + 360) % 360;
    const targetMod = (360 - ((targetIndex * sliceDeg) % 360)) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    const nextRotation = rotationRef.current + 5 * 360 + delta;

    rotationRef.current = nextRotation;
    setIsSpinning(true);
    setRotation(nextRotation);

    if (spinTimerRef.current !== null) {
      clearTimeout(spinTimerRef.current);
    }
    spinTimerRef.current = setTimeout(() => {
      spinTimerRef.current = null;
      setIsSpinning(false);
      onCompleteRef.current?.();
    }, 2250);
  }, [spinSeq, targetIndex, count, sliceDeg]);

  if (count < 2) {
    return (
      <div
        className="mx-auto flex h-56 w-56 xs:h-64 xs:w-64 short-landscape:h-48 short-landscape:w-48 flex-col items-center justify-center rounded-full border border-dashed text-center text-xs px-6"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        至少需要 2 个可抽选项目才能转动转盘
      </div>
    );
  }

  return (
    <div className="relative mx-auto flex w-full max-w-[min(300px,56dvh)] xs:max-w-[min(320px,58dvh)] short-landscape:max-w-[min(220px,58dvh)] flex-col items-center select-none">
      {/* 顶部固定指针 */}
      <div
        aria-hidden="true"
        className="z-20 -mb-3 h-0 w-0 border-x-[11px] border-t-[20px] border-x-transparent drop-shadow"
        style={{ borderTopColor: 'var(--accent-gold)' }}
      />

      <div className="relative aspect-square w-full">
        <svg
          viewBox="0 0 320 320"
          className="h-full w-full overflow-visible"
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: isSpinning ? 'transform 2200ms cubic-bezier(0.15, 0.85, 0.18, 1)' : 'none'
          }}
        >
          <circle
            cx={160}
            cy={160}
            r={150}
            fill="var(--bg-elevated)"
            stroke="var(--border-glow)"
            strokeWidth={3}
          />

          {items.map((item, idx) => {
            const startDeg = idx * sliceDeg - sliceDeg / 2;
            const endDeg = idx * sliceDeg + sliceDeg / 2;
            const midDeg = idx * sliceDeg;
            const isHighlighted = !isSpinning && targetIndex === idx && spinSeq > 0;
            const fill = isHighlighted
              ? 'color-mix(in srgb, var(--accent-gold) 36%, var(--bg-elevated))'
              : SLICE_FILLS[idx % SLICE_FILLS.length]!;

            const imgSrc = item.userId ? (avatarCache[item.userId]?.src ?? null) : null;
            const hasImage = Boolean(imgSrc && imgSrc.startsWith('data:image/'));
            const clipId = `${clipBaseId}-slice-${idx}`;

            return (
              <g key={`${item.id}-${idx}`}>
                <path
                  d={describeSlicePath(160, 160, 146, startDeg, endDeg)}
                  fill={fill}
                  stroke={isHighlighted ? 'var(--accent-gold)' : 'var(--border-subtle)'}
                  strokeWidth={isHighlighted ? 2.2 : 1}
                />
                <g transform={`rotate(${midDeg} 160 160)`}>
                  {hasImage && imgSrc ? (
                    <>
                      <defs>
                        <clipPath id={clipId}>
                          <circle cx={160} cy={46} r={count > 10 ? 9 : 11} />
                        </clipPath>
                      </defs>
                      <image
                        href={imgSrc}
                        x={160 - (count > 10 ? 9 : 11)}
                        y={46 - (count > 10 ? 9 : 11)}
                        width={(count > 10 ? 9 : 11) * 2}
                        height={(count > 10 ? 9 : 11) * 2}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#${clipId})`}
                      />
                    </>
                  ) : (
                    item.avatar && (
                      <text
                        x={160}
                        y={48}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={count > 10 ? 13 : 16}
                      >
                        {item.avatar}
                      </text>
                    )
                  )}
                  <text
                    x={160}
                    y={hasImage || item.avatar ? 72 : 62}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="var(--text-primary)"
                    fontSize={count > 10 ? 13 : 14}
                  >
                    {clipLabel(item.label, count > 10 ? 5 : 6)}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>

        {/* 中心操作钮 */}
        <button
          type="button"
          disabled={!canSpin || isSpinning}
          onClick={onSpin}
          className="absolute left-1/2 top-1/2 z-10 flex h-[64px] w-[64px] xs:h-[68px] xs:w-[68px] short-landscape:h-14 short-landscape:w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs shadow-lg transition active:scale-95 disabled:cursor-default disabled:opacity-75"
          style={{
            borderColor: 'var(--border-glow)',
            background: canSpin && !isSpinning ? 'var(--accent-primary)' : 'var(--bg-elevated)',
            color: canSpin && !isSpinning ? 'var(--text-inverse)' : 'var(--text-primary)',
            boxShadow:
              canSpin && !isSpinning
                ? '0 0 0 4px color-mix(in srgb, var(--accent-primary) 22%, transparent), 0 8px 20px rgba(0, 0, 0, 0.35)'
                : undefined
          }}
        >
          {isSpinning ? '抽选中' : centerLabel}
        </button>
      </div>
    </div>
  );
}
