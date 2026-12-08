import type { DrawChainStroke } from '@xigames/games';
import { Pause, PenTool, Play } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

export function buildSmoothSvgPath(points: Array<[number, number]>): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const [x, y] = points[0]!;
    return `M ${x} ${y} L ${x + 0.01} ${y + 0.01}`;
  }
  if (points.length === 2) {
    const [x0, y0] = points[0]!;
    const [x1, y1] = points[1]!;
    return `M ${x0} ${y0} L ${x1} ${y1}`;
  }
  let d = `M ${points[0]![0]} ${points[0]![1]}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [cx, cy] = points[i]!;
    const [nx, ny] = points[i + 1]!;
    const mx = (cx + nx) / 2;
    const my = (cy + ny) / 2;
    d += ` Q ${cx} ${cy} ${mx} ${my}`;
  }
  const last = points[points.length - 1]!;
  d += ` L ${last[0]} ${last[1]}`;
  return d;
}

export function renderStrokeElement(stroke: DrawChainStroke) {
  if (stroke.points.length === 1) {
    const [x, y] = stroke.points[0]!;
    return (
      <circle key={stroke.id} cx={x} cy={y} r={Math.max(2, stroke.width / 2)} fill={stroke.color} />
    );
  }
  return (
    <path
      key={stroke.id}
      d={buildSmoothSvgPath(stroke.points)}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

export function VectorDrawingCard({
  strokes,
  timedOut,
  compact = false
}: {
  strokes?: DrawChainStroke[];
  timedOut?: boolean;
  compact?: boolean;
}) {
  const list = strokes ?? [];
  const [replayCount, setReplayCount] = useState<number | null>(null);
  const gridPatternId = useId();

  useEffect(() => {
    if (replayCount === null) return;
    if (replayCount >= list.length) {
      const doneTimer = setTimeout(() => setReplayCount(null), 900);
      return () => clearTimeout(doneTimer);
    }
    const timer = setTimeout(() => {
      setReplayCount((prev) => (prev === null ? null : prev + 1));
    }, 260);
    return () => clearTimeout(timer);
  }, [replayCount, list.length]);

  if (list.length === 0) {
    return (
      <div
        className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-2xl border p-4 text-center"
        style={{
          borderColor: 'var(--border-subtle)',
          background: 'var(--bg-elevated)',
          color: 'var(--text-muted)'
        }}
      >
        <PenTool className="h-6 w-6 opacity-60" />
        <div className="text-sm">{timedOut ? '超时未作画（空白画布）' : '暂无笔画内容'}</div>
      </div>
    );
  }

  const visibleList = replayCount === null ? list : list.slice(0, replayCount);

  return (
    <div className="space-y-2">
      <div
        className={`relative mx-auto aspect-square w-full overflow-hidden rounded-2xl border ${
          compact ? 'max-w-[300px]' : 'max-w-[420px]'
        }`}
        style={{
          borderColor: 'var(--border-subtle)',
          background: '#FFFFFF'
        }}
      >
        <svg viewBox="0 0 1000 1000" className="h-full w-full select-none">
          <defs>
            <pattern id={gridPatternId} width="100" height="100" patternUnits="userSpaceOnUse">
              <path
                d="M 100 0 L 0 0 0 100"
                fill="none"
                stroke="#E5E7EB"
                strokeWidth="1.5"
                strokeOpacity="0.6"
              />
            </pattern>
          </defs>
          <rect width="1000" height="1000" fill="#FFFFFF" />
          <rect width="1000" height="1000" fill={`url(#${gridPatternId})`} />
          {visibleList.map((stroke) => renderStrokeElement(stroke))}
        </svg>
      </div>
      {list.length > 1 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setReplayCount(replayCount === null ? 0 : null)}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition active:scale-95"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-muted)'
            }}
          >
            {replayCount === null ? (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>回放笔画 ({list.length} 笔)</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>
                  回放中 ({Math.min(replayCount, list.length)}/{list.length})
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
