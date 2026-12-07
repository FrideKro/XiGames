import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import {
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  Eraser,
  Flame,
  Heart,
  Lock,
  Palette,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  SkipForward,
  Sparkles,
  Trash2,
  Undo2
} from 'lucide-react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import {
  DRAW_CHAIN_PALETTE,
  type DrawChainClientState,
  type DrawChainEntry,
  type DrawChainStroke
} from '@xigames/games';
import { UserAvatar } from '../components/UserAvatar';

interface DrawChainViewProps {
  state: DrawChainClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

const BRUSH_SIZES = [
  { label: '细', value: 5 },
  { label: '中', value: 9 },
  { label: '粗', value: 16 }
] as const;

const MAX_STROKES = 60;

function promptOriginBadge(origin: DrawChainClientState['promptOrigin']) {
  if (origin === 'ai') {
    return { label: 'AI 脑洞灵感', icon: Sparkles, color: 'var(--accent-gold)' };
  }
  if (origin === 'ai-fallback') {
    return { label: '本地兜底灵感', icon: Database, color: 'var(--accent-primary)' };
  }
  return { label: '精选内置灵感', icon: Cpu, color: 'var(--accent-primary)' };
}

function buildSmoothSvgPath(points: Array<[number, number]>): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const [x, y] = points[0]!;
    return `M ${x} ${y} L ${x} ${y}`;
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
    const mx = Math.round((cx + nx) / 2);
    const my = Math.round((cy + ny) / 2);
    d += ` Q ${cx} ${cy} ${mx} ${my}`;
  }
  const last = points[points.length - 1]!;
  d += ` L ${last[0]} ${last[1]}`;
  return d;
}

function downsamplePoints(
  points: Array<[number, number]>,
  maxPoints = 150
): Array<[number, number]> {
  if (points.length <= maxPoints) return points;
  const result: Array<[number, number]> = [points[0]!];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i += 1) {
    const idx = Math.round(i * step);
    const pt = points[idx];
    if (pt) result.push(pt);
  }
  result.push(points[points.length - 1]!);
  return result;
}

function renderStrokeElement(stroke: DrawChainStroke) {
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

function VectorDrawingCard({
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
            <pattern id="dc-readonly-grid" width="100" height="100" patternUnits="userSpaceOnUse">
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
          <rect width="1000" height="1000" fill="url(#dc-readonly-grid)" />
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

function VectorDrawingCanvas({
  strokes,
  onChange,
  disabled
}: {
  strokes: DrawChainStroke[];
  onChange: (next: DrawChainStroke[]) => void;
  disabled: boolean;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const draftPointsRef = useRef<Array<[number, number]>>([]);

  const [activePoints, setActivePoints] = useState<Array<[number, number]>>([]);
  const [brushColor, setBrushColor] = useState<string>(DRAW_CHAIN_PALETTE[0]!.hex);
  const [brushWidth, setBrushWidth] = useState<number>(9);

  function toCanvasPoint(e: PointerEvent<SVGSVGElement>): [number, number] | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(
      0,
      Math.min(1000, Math.round(((e.clientX - rect.left) / rect.width) * 1000))
    );
    const y = Math.max(
      0,
      Math.min(1000, Math.round(((e.clientY - rect.top) / rect.height) * 1000))
    );
    return [x, y];
  }

  function handlePointerDown(e: PointerEvent<SVGSVGElement>) {
    if (disabled || strokes.length >= MAX_STROKES) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const pt = toCanvasPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    draftPointsRef.current = [pt];
    setActivePoints([pt]);
  }

  function handlePointerMove(e: PointerEvent<SVGSVGElement>) {
    if (activePointerIdRef.current !== e.pointerId || disabled) return;
    const pt = toCanvasPoint(e);
    if (!pt) return;
    const prev = draftPointsRef.current[draftPointsRef.current.length - 1];
    if (prev) {
      const dx = pt[0] - prev[0];
      const dy = pt[1] - prev[1];
      if (dx * dx + dy * dy < 16) return;
    }
    const next = [...draftPointsRef.current, pt];
    draftPointsRef.current = next;
    setActivePoints(next);
  }

  function finishStroke(e: PointerEvent<SVGSVGElement>) {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    activePointerIdRef.current = null;
    const pts = downsamplePoints(draftPointsRef.current, 150);
    draftPointsRef.current = [];
    setActivePoints([]);
    if (pts.length === 0 || strokes.length >= MAX_STROKES) return;
    onChange([
      ...strokes,
      {
        id: `stroke-${Date.now()}-${strokes.length + 1}`,
        color: brushColor,
        width: brushWidth,
        points: pts
      }
    ]);
  }

  return (
    <div className="space-y-3">
      {/* 调色盘与笔刷 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {DRAW_CHAIN_PALETTE.map((c) => {
            const active = brushColor === c.hex;
            return (
              <button
                key={c.hex}
                type="button"
                disabled={disabled}
                onClick={() => setBrushColor(c.hex)}
                title={c.name}
                aria-label={c.name}
                className="relative h-7 w-7 rounded-full border transition active:scale-90 disabled:opacity-50"
                style={{
                  background: c.hex,
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  boxShadow: active ? '0 0 0 2px var(--accent-primary)' : undefined
                }}
              >
                {c.hex === '#FFFFFF' && (
                  <Eraser className="mx-auto h-3.5 w-3.5" style={{ color: '#64748B' }} />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {BRUSH_SIZES.map((sz) => {
            const active = brushWidth === sz.value;
            return (
              <button
                key={sz.value}
                type="button"
                disabled={disabled}
                onClick={() => setBrushWidth(sz.value)}
                className="min-h-8 rounded-lg border px-2.5 text-xs transition active:scale-95 disabled:opacity-50"
                style={{
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                  background: active
                    ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                    : 'var(--bg-elevated)'
                }}
              >
                {sz.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SVG 画板 */}
      <div
        className="relative mx-auto aspect-square w-full max-w-[440px] overflow-hidden rounded-2xl border"
        style={{
          borderColor: disabled ? 'var(--border-subtle)' : 'var(--accent-primary)',
          background: '#FFFFFF'
        }}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 1000 1000"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="h-full w-full touch-none select-none"
          style={{ cursor: disabled ? 'default' : 'crosshair' }}
        >
          <defs>
            <pattern id="dc-canvas-grid" width="100" height="100" patternUnits="userSpaceOnUse">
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
          <rect width="1000" height="1000" fill="url(#dc-canvas-grid)" />
          {strokes.map((stroke) => renderStrokeElement(stroke))}
          {activePoints.length > 0 &&
            renderStrokeElement({
              id: 'draft-active',
              color: brushColor,
              width: brushWidth,
              points: activePoints
            })}
        </svg>
      </div>

      {/* 撤销 / 清空 / 笔画数 */}
      <div
        className="flex items-center justify-between gap-2 text-xs"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>
          笔画 {strokes.length}/{MAX_STROKES}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={disabled || strokes.length === 0}
            onClick={() => onChange(strokes.slice(0, -1))}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 text-xs transition active:scale-95 disabled:opacity-40"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)'
            }}
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>撤销</span>
          </button>
          <button
            type="button"
            disabled={disabled || strokes.length === 0}
            onClick={() => onChange([])}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 text-xs transition active:scale-95 disabled:opacity-40"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)'
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>清空</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function DrawChainView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: DrawChainViewProps) {
  const [textInput, setTextInput] = useState('');
  const [inspirationIndex, setInspirationIndex] = useState(0);
  const [draftStrokes, setDraftStrokes] = useState<DrawChainStroke[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [finishedChainIdx, setFinishedChainIdx] = useState(0);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const originInfo = promptOriginBadge(state.promptOrigin);
  const OriginIcon = originInfo.icon;

  // 倒计时刷新
  useEffect(() => {
    if ((state.stage !== 'prompt' && state.stage !== 'playing') || !state.stepEndsAt) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, [state.stage, state.stepEndsAt]);

  // 切换步数时重置本地草稿
  useEffect(() => {
    setTextInput('');
    setDraftStrokes([]);
    setInspirationIndex(0);
  }, [state.currentStep, state.stage]);

  const remainSeconds =
    state.stepEndsAt !== null ? Math.max(0, Math.ceil((state.stepEndsAt - nowMs) / 1000)) : null;

  const isSubmitted = Boolean(state.myTask?.mySubmission);
  const submittedCount = state.submittedPlayerIds.length;
  const totalParticipants = state.seatOrder.length;

  function handleSubmitText(e: FormEvent) {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean) return;
    const actionType = state.stepKind === 'prompt' ? 'submit-prompt' : 'submit-guess';
    void onAction(actionType, { text: clean });
  }

  function handleApplyInspiration() {
    const list = state.myTask?.inspirations ?? [];
    if (list.length === 0) return;
    const current = list[inspirationIndex % list.length] ?? '';
    setTextInput(current);
  }

  function handleNextInspiration() {
    const list = state.myTask?.inspirations ?? [];
    if (list.length <= 1) return;
    setInspirationIndex((prev) => (prev + 1) % list.length);
  }

  function renderEntryCard(chainId: string, entry: DrawChainEntry, stepLabel: string) {
    const author = playerMap.get(entry.authorId);
    const likedByMe = entry.likes.includes(selfPlayerId);

    return (
      <div
        key={`${chainId}-${entry.stepIndex}`}
        className="space-y-3 rounded-2xl border p-3.5"
        style={{
          borderColor: 'var(--border-subtle)',
          background: 'var(--bg-elevated)'
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserAvatar
              avatar={author?.avatar ?? '🎨'}
              alt={author?.name ?? '玩家'}
              className="h-8 w-8 rounded-full text-base"
            />
            <div className="min-w-0">
              <div className="truncate text-sm" style={{ color: 'var(--text-primary)' }}>
                {author?.name ?? '未知玩家'}
              </div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {stepLabel}
                {entry.timedOut ? ' · 超时自动补齐' : ''}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void onAction('toggle-like', { chainId, stepIndex: entry.stepIndex })}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition active:scale-95"
            style={{
              borderColor: likedByMe ? 'var(--accent-pink)' : 'var(--border-subtle)',
              background: likedByMe
                ? 'color-mix(in srgb, var(--accent-pink) 14%, transparent)'
                : 'var(--bg-surface)',
              color: likedByMe ? 'var(--accent-pink)' : 'var(--text-muted)'
            }}
          >
            <Heart className="h-3.5 w-3.5" />
            <span>{entry.likes.length > 0 ? entry.likes.length : '赞'}</span>
          </button>
        </div>

        {entry.kind === 'draw' ? (
          <VectorDrawingCard strokes={entry.strokes} timedOut={entry.timedOut} compact />
        ) : (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-base"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-surface)',
              color: entry.kind === 'prompt' ? 'var(--accent-gold)' : 'var(--accent-primary)'
            }}
          >
            「{entry.text ?? '（空）'}」
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 顶部状态栏 */}
      <div className="cyber-card rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: originInfo.color
              }}
            >
              <OriginIcon className="h-3.5 w-3.5" />
              <span>{originInfo.label}</span>
            </span>
            <span
              className="rounded-full border px-2.5 py-1"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-muted)'
              }}
            >
              主题：{state.themeLabel}
            </span>
          </div>

          {(state.stage === 'prompt' || state.stage === 'playing') && (
            <div className="flex items-center gap-2 text-xs">
              <span
                className="rounded-full border px-2.5 py-1"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
              >
                第 {state.currentStep + 1}/{state.totalSteps} 棒 ·{' '}
                {state.stepKind === 'prompt'
                  ? '写开局短句'
                  : state.stepKind === 'draw'
                    ? '看句画画'
                    : '看画猜词'}
              </span>
              {remainSeconds !== null && (
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1"
                  style={{
                    borderColor:
                      remainSeconds <= 10 ? 'var(--accent-pink)' : 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: remainSeconds <= 10 ? 'var(--accent-pink)' : 'var(--accent-primary)'
                  }}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>{remainSeconds}s</span>
                </span>
              )}
            </div>
          )}
        </div>

        {(state.stage === 'prompt' || state.stage === 'playing') && (
          <div className="mt-3 space-y-2">
            <div
              className="flex items-center justify-between text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>
                已提交进度：{submittedCount}/{totalParticipants} 人
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void onAction('force-advance-step')}
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs transition active:scale-95"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-muted)'
                  }}
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  <span>提前推进</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {state.seatOrder.map((pid) => {
                const p = playerMap.get(pid);
                const done = state.submittedPlayerIds.includes(pid);
                return (
                  <span
                    key={pid}
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
                    style={{
                      borderColor: done ? 'var(--accent-green)' : 'var(--border-subtle)',
                      background: done
                        ? 'color-mix(in srgb, var(--accent-green) 12%, transparent)'
                        : 'var(--bg-elevated)',
                      color: done ? 'var(--accent-green)' : 'var(--text-muted)'
                    }}
                  >
                    {done && <Check className="h-3 w-3" />}
                    <span>{p?.name ?? '玩家'}</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 阶段 1 & 2：并行写句 / 画画 / 猜词 */}
      {(state.stage === 'prompt' || state.stage === 'playing') && state.myTask && (
        <div className="cyber-card-glow rounded-2xl p-4 sm:p-5 space-y-4">
          {isSubmitted ? (
            <div className="space-y-4 py-4 text-center">
              <div
                className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border"
                style={{
                  borderColor: 'var(--accent-green)',
                  background: 'color-mix(in srgb, var(--accent-green) 14%, transparent)',
                  color: 'var(--accent-green)'
                }}
              >
                <Check className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                  本步已提交，等待其他玩家完成 ({submittedCount}/{totalParticipants})
                </div>
                {state.myTask.mySubmission?.text && (
                  <div className="text-sm" style={{ color: 'var(--accent-primary)' }}>
                    你的内容：「{state.myTask.mySubmission.text}」
                  </div>
                )}
              </div>
              {state.myTask.mySubmission?.kind === 'draw' && (
                <VectorDrawingCard strokes={state.myTask.mySubmission.strokes} compact />
              )}
              <div>
                <button
                  type="button"
                  onClick={() => void onAction('unsubmit-step')}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-4 py-2 text-sm transition active:scale-95"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <Undo2 className="h-4 w-4" />
                  <span>撤回修改</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Step 0: 写开局短句 */}
              {state.myTask.kind === 'prompt' && (
                <form onSubmit={handleSubmitText} className="space-y-4">
                  <div className="space-y-1">
                    <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                      写下一句脑洞短句，交给下家去画
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      建议包含「谁 + 在干嘛 / 什么反差场景」，越具体越好玩
                    </div>
                  </div>

                  {state.myTask.inspirations.length > 0 && (
                    <div
                      className="rounded-xl border p-3 space-y-2"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className="inline-flex items-center gap-1"
                          style={{ color: 'var(--accent-gold)' }}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>脑洞灵感推荐</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleNextInspiration}
                            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs transition active:scale-95"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              background: 'var(--bg-surface)',
                              color: 'var(--text-muted)'
                            }}
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>换一句</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleApplyInspiration}
                            className="rounded-lg border px-2 py-1 text-xs transition active:scale-95"
                            style={{
                              borderColor: 'var(--accent-primary)',
                              color: 'var(--accent-primary)',
                              background:
                                'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
                            }}
                          >
                            填入输入框
                          </button>
                        </div>
                      </div>
                      <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                        「
                        {
                          state.myTask.inspirations[
                            inspirationIndex % state.myTask.inspirations.length
                          ]
                        }
                        」
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      maxLength={36}
                      placeholder="输入 1~36 字脑洞短句"
                      className="cyber-input flex-1 rounded-xl px-3.5 py-2.5 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={!textInput.trim()}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
                      style={{
                        background: 'var(--accent-primary)',
                        color: 'var(--text-on-accent)'
                      }}
                    >
                      <Send className="h-4 w-4" />
                      <span>提交短句</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Step 奇数: 看句画画 */}
              {state.myTask.kind === 'draw' && (
                <div className="space-y-4">
                  <div
                    className="rounded-xl border p-3.5 space-y-1"
                    style={{
                      borderColor: 'var(--accent-primary)',
                      background: 'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
                    }}
                  >
                    <div
                      className="flex items-center gap-1.5 text-xs"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      <Palette className="h-3.5 w-3.5" />
                      <span>请把下面这句话画出来</span>
                    </div>
                    <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
                      「{state.myTask.previousEntry?.text ?? '（空）'}」
                    </div>
                  </div>

                  <VectorDrawingCanvas
                    strokes={draftStrokes}
                    onChange={setDraftStrokes}
                    disabled={false}
                  />

                  <button
                    type="button"
                    disabled={draftStrokes.length === 0}
                    onClick={() => void onAction('submit-drawing', { strokes: draftStrokes })}
                    className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
                    style={{
                      background: 'var(--accent-primary)',
                      color: 'var(--text-on-accent)'
                    }}
                  >
                    <Check className="h-4 w-4" />
                    <span>提交画作</span>
                  </button>
                </div>
              )}

              {/* Step 偶数: 看画猜词 */}
              {state.myTask.kind === 'guess' && (
                <form onSubmit={handleSubmitText} className="space-y-4">
                  <div className="space-y-1">
                    <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                      看看上家画了什么，用一句话描述出来
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      你的猜词将传给下一位继续作画或收尾
                    </div>
                  </div>

                  <VectorDrawingCard
                    strokes={state.myTask.previousEntry?.strokes}
                    timedOut={state.myTask.previousEntry?.timedOut}
                  />

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      maxLength={36}
                      placeholder="输入你猜出的短句或画面描述"
                      className="cyber-input flex-1 rounded-xl px-3.5 py-2.5 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={!textInput.trim()}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
                      style={{
                        background: 'var(--accent-primary)',
                        color: 'var(--text-on-accent)'
                      }}
                    >
                      <Send className="h-4 w-4" />
                      <span>提交猜词</span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      )}

      {/* 阶段 3：公屏逐条回放秀 */}
      {state.stage === 'showcase' && (
        <div className="space-y-4">
          <div className="cyber-card-glow rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex items-center gap-1.5 text-base"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Flame className="h-4 w-4" />
                <span>公屏回放秀 · 灵魂变形记</span>
              </div>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                第 {state.showcaseChainIndex + 1}/{state.chainOutline.length} 条链
              </span>
            </div>

            {/* 传话链切换胶囊 */}
            <div className="flex flex-wrap gap-1.5">
              {state.chainOutline.map((outline, idx) => {
                const owner = playerMap.get(outline.ownerId);
                const isCurrent = idx === state.showcaseChainIndex;
                const locked = outline.revealedCount === 0;
                return (
                  <button
                    key={outline.id}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => void onAction('showcase-select-chain', { chainIndex: idx })}
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition active:scale-95 disabled:cursor-default"
                    style={{
                      borderColor: isCurrent ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background: isCurrent
                        ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                        : 'var(--bg-elevated)',
                      color: isCurrent ? 'var(--accent-primary)' : 'var(--text-muted)'
                    }}
                  >
                    {locked && <Lock className="h-3 w-3" />}
                    <span>{owner?.name ?? `链${idx + 1}`}</span>
                    <span>
                      ({outline.revealedCount}/{outline.totalEntries})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 当前链已揭晓条目时间轴 */}
            {state.visibleChains[state.showcaseChainIndex] && (
              <div className="space-y-3 pt-1">
                {state.visibleChains[state.showcaseChainIndex]!.entries.map((entry) =>
                  renderEntryCard(
                    state.visibleChains[state.showcaseChainIndex]!.id,
                    entry,
                    entry.kind === 'prompt'
                      ? '第 1 棒 · 开局短句'
                      : entry.kind === 'draw'
                        ? `第 ${entry.stepIndex + 1} 棒 · 看句画画`
                        : `第 ${entry.stepIndex + 1} 棒 · 看画猜词`
                  )
                )}
              </div>
            )}

            {/* 房主回放控制条 */}
            {isAdmin ? (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={state.showcaseChainIndex === 0 && state.showcaseEntryIndex === 0}
                  onClick={() => void onAction('showcase-prev')}
                  className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border px-3.5 text-sm transition active:scale-95 disabled:opacity-40"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>上一步</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onAction('showcase-next')}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl px-4 text-sm transition active:scale-98"
                  style={{
                    background: 'var(--accent-primary)',
                    color: 'var(--text-on-accent)'
                  }}
                >
                  <span>揭晓下一步</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void onAction('finish-showcase')}
                  className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border px-3.5 text-sm transition active:scale-95"
                  style={{
                    borderColor: 'var(--accent-gold)',
                    background: 'color-mix(in srgb, var(--accent-gold) 12%, transparent)',
                    color: 'var(--accent-gold)'
                  }}
                >
                  <Award className="h-4 w-4" />
                  <span>全部解锁结算</span>
                </button>
              </div>
            ) : (
              <div className="pt-1 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                房主正在主持公屏揭晓，点击右上角按钮为喜欢的画作和神猜词点赞
              </div>
            )}
          </div>
        </div>
      )}

      {/* 阶段 4：结算荣誉榜与完整回放 */}
      {state.stage === 'finished' && (
        <div className="space-y-4">
          {/* 荣誉榜 */}
          <div className="cyber-card-glow rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div
                className="flex items-center gap-1.5 text-base"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Award className="h-4 w-4" />
                <span>本局荣誉榜</span>
              </div>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                全场累计 {state.awards?.totalLikes ?? 0} 个赞
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div
                className="rounded-xl border p-3 space-y-1"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  全场灵魂画手
                </div>
                <div className="text-sm" style={{ color: 'var(--accent-primary)' }}>
                  {(state.awards?.topArtistIds ?? []).length > 0
                    ? state
                        .awards!.topArtistIds.map((id) => playerMap.get(id)?.name ?? '未知玩家')
                        .join('、')
                    : '暂无获赞画作'}
                </div>
              </div>
              <div
                className="rounded-xl border p-3 space-y-1"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  脑洞文案王
                </div>
                <div className="text-sm" style={{ color: 'var(--accent-gold)' }}>
                  {(state.awards?.topWriterIds ?? []).length > 0
                    ? state
                        .awards!.topWriterIds.map((id) => playerMap.get(id)?.name ?? '未知玩家')
                        .join('、')
                    : '暂无获赞文案'}
                </div>
              </div>
            </div>
          </div>

          {/* 完整传话链自由查看 */}
          <div className="cyber-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {state.visibleChains.map((chain, idx) => {
                const owner = playerMap.get(chain.ownerId);
                const active = idx === finishedChainIdx;
                return (
                  <button
                    key={chain.id}
                    type="button"
                    onClick={() => setFinishedChainIdx(idx)}
                    className="rounded-full border px-3 py-1 text-xs transition active:scale-95"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background: active
                        ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                        : 'var(--bg-elevated)',
                      color: active ? 'var(--accent-primary)' : 'var(--text-primary)'
                    }}
                  >
                    {owner?.name ?? `链${idx + 1}`} 的传话链
                  </button>
                );
              })}
            </div>

            {state.visibleChains[finishedChainIdx] && (
              <div className="space-y-3">
                {state.visibleChains[finishedChainIdx]!.entries.map((entry) =>
                  renderEntryCard(
                    state.visibleChains[finishedChainIdx]!.id,
                    entry,
                    entry.kind === 'prompt'
                      ? '第 1 棒 · 开局短句'
                      : entry.kind === 'draw'
                        ? `第 ${entry.stepIndex + 1} 棒 · 看句画画`
                        : `第 ${entry.stepIndex + 1} 棒 · 看画猜词`
                  )
                )}
              </div>
            )}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onRestart}
              className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm transition active:scale-98"
              style={{
                background: 'var(--accent-primary)',
                color: 'var(--text-on-accent)'
              }}
            >
              <RotateCcw className="h-4 w-4" />
              <span>再来一局</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
