import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { WavelengthSpectrumItem } from '@xigames/games';
import { useAvatarStore } from '../../stores/avatarStore';

export interface WavelengthDialMarker {
  playerId: string;
  userId?: string | null;
  name: string;
  avatar: string;
  value: number;
  score: 4 | 3 | 2 | 0;
  isSelf?: boolean;
}

interface WavelengthDialProps {
  spectrum: WavelengthSpectrumItem;
  targetValue: number | null;
  showTarget: boolean;
  privacyToggleable?: boolean;
  masked?: boolean;
  onMaskedChange?: (masked: boolean) => void;
  interactive?: boolean;
  value?: number;
  onChange?: (value: number) => void;
  markers?: WavelengthDialMarker[];
}

const CX = 180;
const CY = 184;
const OUTER_R = 138;
const INNER_R = 72;
const POINTER_R = 128;

function valueToAngle(val: number): number {
  const clamped = Math.max(0, Math.min(100, val));
  return Math.PI * (1 - clamped / 100);
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy - r * Math.sin(angleRad)
  };
}

function describeSectorRing(
  startVal: number,
  endVal: number,
  innerR: number,
  outerR: number
): string {
  const v1 = Math.max(0, Math.min(100, startVal));
  const v2 = Math.max(0, Math.min(100, endVal));
  if (v2 <= v1) return '';

  const a1 = valueToAngle(v1);
  const a2 = valueToAngle(v2);

  const p1Out = polarToCartesian(CX, CY, outerR, a1);
  const p2Out = polarToCartesian(CX, CY, outerR, a2);
  const p2In = polarToCartesian(CX, CY, innerR, a2);
  const p1In = polarToCartesian(CX, CY, innerR, a1);

  return [
    `M ${p1Out.x.toFixed(2)} ${p1Out.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 0 1 ${p2Out.x.toFixed(2)} ${p2Out.y.toFixed(2)}`,
    `L ${p2In.x.toFixed(2)} ${p2In.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 0 0 ${p1In.x.toFixed(2)} ${p1In.y.toFixed(2)}`,
    'Z'
  ].join(' ');
}

export function WavelengthDial({
  spectrum,
  targetValue,
  showTarget,
  privacyToggleable = false,
  masked: controlledMasked,
  onMaskedChange,
  interactive = false,
  value = 50,
  onChange,
  markers = []
}: WavelengthDialProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const avatarCache = useAvatarStore((s) => s.cache);
  const clipBaseId = useId();
  const [internalMasked, setInternalMasked] = useState(false);

  const masked = controlledMasked ?? internalMasked;
  const toggleMasked = () => {
    const next = !masked;
    if (onMaskedChange) {
      onMaskedChange(next);
    } else {
      setInternalMasked(next);
    }
  };

  const shouldRenderTarget = showTarget && !masked && typeof targetValue === 'number';

  const updateFromPointer = (clientX: number, clientY: number) => {
    if (!interactive || !onChange || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = -20 + ((clientX - rect.left) / rect.width) * 400;
    const svgY = -14 + ((clientY - rect.top) / rect.height) * 232;
    const dx = svgX - CX;
    const dy = CY - svgY;

    // 拖到基线以下时投影到最近的端点，避免左端负角度映射到 100
    const angle = Math.atan2(Math.max(0, dy), dx);

    const nextValue = Math.max(0, Math.min(100, Math.round((1 - angle / Math.PI) * 100)));
    onChange(nextValue);
  };

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!interactive || !dragging) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const pointerAngle = valueToAngle(value);
  const pointerTip = polarToCartesian(CX, CY, POINTER_R, pointerAngle);

  const sortedMarkers = [...markers].sort((a, b) => a.value - b.value);
  const markerLayers: number[] = [];
  for (let i = 0; i < sortedMarkers.length; i += 1) {
    const prev = sortedMarkers[i - 1];
    const curr = sortedMarkers[i]!;
    if (prev && Math.abs(curr.value - prev.value) <= 7) {
      markerLayers.push(((markerLayers[i - 1] ?? 0) + 1) % 3);
    } else {
      markerLayers.push(0);
    }
  }

  return (
    <div className="space-y-3">
      {privacyToggleable && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {masked ? '靶心已遮罩（防旁边偷看）' : `目标刻度：${targetValue ?? '--'}`}
          </span>
          <button
            type="button"
            onClick={toggleMasked}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition"
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)'
            }}
          >
            {masked ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {masked ? '显示靶心' : '遮罩防偷看'}
          </button>
        </div>
      )}

      <div className="relative mx-auto w-full max-w-[380px] select-none">
        <svg
          ref={svgRef}
          viewBox="-20 -14 400 232"
          className={`w-full overflow-visible ${interactive ? 'cursor-pointer touch-none' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-label="波长刻度转盘"
        >
          {/* 外圈背景扇环 */}
          <path
            d={describeSectorRing(0, 100, INNER_R, OUTER_R)}
            fill="var(--bg-elevated)"
            stroke="var(--border-subtle)"
            strokeWidth="1.5"
          />

          {/* 隐藏时的遮罩纹理提示 */}
          {!shouldRenderTarget && (
            <path
              d={describeSectorRing(0, 100, INNER_R + 4, OUTER_R - 4)}
              fill="color-mix(in srgb, var(--accent-primary) 7%, transparent)"
              stroke="var(--border-subtle)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
          )}

          {/* 揭晓 / 心灵感应者可见的靶心扇区 */}
          {shouldRenderTarget && targetValue !== null && (
            <g>
              {/* 2 分区 */}
              <path
                d={describeSectorRing(targetValue - 19, targetValue + 19, INNER_R, OUTER_R)}
                fill="color-mix(in srgb, var(--accent-secondary) 28%, transparent)"
              />
              {/* 3 分区 */}
              <path
                d={describeSectorRing(targetValue - 11, targetValue + 11, INNER_R, OUTER_R)}
                fill="color-mix(in srgb, var(--accent-warn) 38%, transparent)"
              />
              {/* 4 分区 */}
              <path
                d={describeSectorRing(targetValue - 4, targetValue + 4, INNER_R, OUTER_R)}
                fill="color-mix(in srgb, var(--accent-primary) 58%, transparent)"
              />
              {/* 靶心中心线 */}
              {(() => {
                const a = valueToAngle(targetValue);
                const pIn = polarToCartesian(CX, CY, INNER_R, a);
                const pOut = polarToCartesian(CX, CY, OUTER_R + 4, a);
                const labelPos = polarToCartesian(CX, CY, (INNER_R + OUTER_R) / 2, a);
                return (
                  <g>
                    <line
                      x1={pIn.x}
                      y1={pIn.y}
                      x2={pOut.x}
                      y2={pOut.y}
                      stroke="var(--accent-primary)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle cx={labelPos.x} cy={labelPos.y} r="11" fill="var(--bg-surface)" />
                    <text
                      x={labelPos.x}
                      y={labelPos.y + 4}
                      textAnchor="middle"
                      fontSize="12"
                      fill="var(--accent-primary)"
                    >
                      4
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* 刻度线 */}
          {Array.from({ length: 21 }, (_, idx) => {
            const v = idx * 5;
            const isMajor = v % 10 === 0;
            const a = valueToAngle(v);
            const p1 = polarToCartesian(CX, CY, OUTER_R - (isMajor ? 10 : 5), a);
            const p2 = polarToCartesian(CX, CY, OUTER_R, a);
            return (
              <line
                key={v}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={isMajor ? 'var(--text-muted)' : 'var(--border-subtle)'}
                strokeWidth={isMajor ? '1.5' : '1'}
              />
            );
          })}

          {/* 左右端刻度值 */}
          <text
            x={CX - OUTER_R - 2}
            y={CY + 16}
            textAnchor="middle"
            fontSize="12"
            fill="var(--text-muted)"
          >
            0
          </text>
          <text
            x={CX}
            y={CY - OUTER_R - 8}
            textAnchor="middle"
            fontSize="12"
            fill="var(--text-muted)"
          >
            50
          </text>
          <text
            x={CX + OUTER_R + 2}
            y={CY + 16}
            textAnchor="middle"
            fontSize="12"
            fill="var(--text-muted)"
          >
            100
          </text>

          {/* 交互指针 */}
          {interactive && (
            <g>
              <line
                x1={CX}
                y1={CY}
                x2={pointerTip.x}
                y2={pointerTip.y}
                stroke="var(--accent-primary)"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <circle
                cx={pointerTip.x}
                cy={pointerTip.y}
                r="8"
                fill="var(--accent-primary)"
                stroke="var(--bg-surface)"
                strokeWidth="2.5"
              />
            </g>
          )}

          {/* 揭晓阶段玩家落点标记 */}
          {sortedMarkers.map((m, idx) => {
            const a = valueToAngle(m.value);
            const offsetR = OUTER_R + 15 + (markerLayers[idx] ?? 0) * 14;
            const dotPos = polarToCartesian(CX, CY, OUTER_R - 4, a);
            const badgePos = polarToCartesian(CX, CY, offsetR, a);
            const badgeColor =
              m.score === 4
                ? 'var(--accent-primary)'
                : m.score === 3
                  ? 'var(--accent-warn)'
                  : m.score === 2
                    ? 'var(--accent-secondary)'
                    : 'var(--text-muted)';

            return (
              <g key={m.playerId}>
                <line
                  x1={dotPos.x}
                  y1={dotPos.y}
                  x2={badgePos.x}
                  y2={badgePos.y}
                  stroke={badgeColor}
                  strokeWidth="1.5"
                  strokeDasharray="2 2"
                />
                <circle
                  cx={dotPos.x}
                  cy={dotPos.y}
                  r="4"
                  fill={badgeColor}
                  stroke="var(--bg-surface)"
                  strokeWidth="1.5"
                />
                <rect
                  x={badgePos.x - 16}
                  y={badgePos.y - 11}
                  width="32"
                  height="22"
                  rx="11"
                  fill="var(--bg-surface)"
                  stroke={badgeColor}
                  strokeWidth="1.5"
                />
                {(() => {
                  const imgSrc = m.userId ? (avatarCache[m.userId]?.src ?? null) : null;
                  const hasImage = Boolean(imgSrc && imgSrc.startsWith('data:image/'));
                  const clipId = `${clipBaseId}-marker-${m.playerId}`;
                  if (hasImage && imgSrc) {
                    return (
                      <>
                        <defs>
                          <clipPath id={clipId}>
                            <circle cx={badgePos.x} cy={badgePos.y} r="9" />
                          </clipPath>
                        </defs>
                        <image
                          href={imgSrc}
                          x={badgePos.x - 9}
                          y={badgePos.y - 9}
                          width="18"
                          height="18"
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#${clipId})`}
                        />
                      </>
                    );
                  }
                  return (
                    <text
                      x={badgePos.x}
                      y={badgePos.y + 4}
                      textAnchor="middle"
                      fontSize="12"
                      fill={badgeColor}
                    >
                      {m.avatar}
                    </text>
                  );
                })()}
              </g>
            );
          })}

          {/* 中心转轴 */}
          <circle
            cx={CX}
            cy={CY}
            r="26"
            fill="var(--bg-surface)"
            stroke="var(--border-subtle)"
            strokeWidth="2"
          />
          <text x={CX} y={CY + 5} textAnchor="middle" fontSize="14" fill="var(--text-primary)">
            {interactive ? value : shouldRenderTarget && targetValue !== null ? targetValue : '?'}
          </text>
        </svg>
      </div>

      {/* 光谱两端概念卡 */}
      <div className="grid grid-cols-2 gap-3">
        <div
          className="rounded-xl px-3 py-2.5 text-left"
          style={{
            background: 'color-mix(in srgb, var(--accent-secondary) 12%, var(--bg-elevated))',
            border: '1px solid color-mix(in srgb, var(--accent-secondary) 35%, transparent)'
          }}
        >
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            0 端概念
          </div>
          <div className="mt-0.5 text-base" style={{ color: 'var(--text-primary)' }}>
            {spectrum.left}
          </div>
        </div>
        <div
          className="rounded-xl px-3 py-2.5 text-right"
          style={{
            background: 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated))',
            border: '1px solid color-mix(in srgb, var(--accent-primary) 35%, transparent)'
          }}
        >
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            100 端概念
          </div>
          <div className="mt-0.5 text-base" style={{ color: 'var(--text-primary)' }}>
            {spectrum.right}
          </div>
        </div>
      </div>
    </div>
  );
}
