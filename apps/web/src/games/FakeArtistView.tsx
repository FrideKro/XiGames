import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import {
  Award,
  Check,
  Clock,
  Cpu,
  Database,
  Palette,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  Sparkles,
  Vote
} from 'lucide-react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type { FakeArtistClientState, FakeArtistStroke } from '@xigames/games';
import { SecretCard } from '../components/SecretCard';
import { UserAvatar } from '../components/UserAvatar';

interface FakeArtistViewProps {
  state: FakeArtistClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

const BRUSH_SIZES = [
  { label: '细', value: 6 },
  { label: '中', value: 10 },
  { label: '粗', value: 15 }
] as const;

function wordOriginBadge(origin: FakeArtistClientState['wordOrigin']) {
  if (origin === 'ai') {
    return { label: 'AI 实时出词', icon: Sparkles, color: 'var(--accent-gold)' };
  }
  if (origin === 'ai-fallback') {
    return { label: '本地兜底词库', icon: Database, color: 'var(--accent-primary)' };
  }
  return { label: '精选内置词库', icon: Cpu, color: 'var(--accent-primary)' };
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
  maxPoints = 240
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

function renderStrokeElement(stroke: FakeArtistStroke, dimmed: boolean) {
  const opacity = dimmed ? 0.16 : 0.96;
  if (stroke.points.length === 1) {
    const [x, y] = stroke.points[0]!;
    return (
      <circle
        key={stroke.id}
        cx={x}
        cy={y}
        r={Math.max(2, stroke.width / 2)}
        fill={stroke.color}
        opacity={opacity}
      />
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
      opacity={opacity}
    />
  );
}

export function FakeArtistView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: FakeArtistViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const draftPointsRef = useRef<Array<[number, number]>>([]);

  const [activePoints, setActivePoints] = useState<Array<[number, number]>>([]);
  const [brushWidth, setBrushWidth] = useState<number>(10);
  const [submittingStroke, setSubmittingStroke] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [highlightPlayerId, setHighlightPlayerId] = useState<string | null>(null);
  const [replayCount, setReplayCount] = useState<number | null>(null);
  const [fakeGuessInput, setFakeGuessInput] = useState('');

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const originInfo = wordOriginBadge(state.wordOrigin);
  const OriginIcon = originInfo.icon;

  const isMyDrawTurn =
    state.stage === 'drawing' && state.currentDrawerId === selfPlayerId && !submittingStroke;
  const currentDrawer = state.currentDrawerId ? playerMap.get(state.currentDrawerId) : undefined;
  const selfColor = state.playerColors[selfPlayerId]?.hex ?? '#00C2FF';

  // 单笔倒计时每秒刷新
  useEffect(() => {
    if (state.stage !== 'drawing' || !state.turnEndsAt) return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => clearInterval(timer);
  }, [state.stage, state.turnEndsAt]);

  // 切换回合或阶段时重置本地拖拽草稿
  useEffect(() => {
    activePointerIdRef.current = null;
    draftPointsRef.current = [];
    setActivePoints([]);
    setSubmittingStroke(false);
    if (state.stage === 'drawing') {
      setHighlightPlayerId(null);
      setReplayCount(null);
    }
  }, [state.stage, state.currentRound, state.currentTurnIndex]);

  // 逐笔回放定时器
  useEffect(() => {
    if (replayCount === null) return;
    if (replayCount >= state.strokes.length) {
      const doneTimer = setTimeout(() => setReplayCount(null), 900);
      return () => clearTimeout(doneTimer);
    }
    const stepTimer = setTimeout(() => {
      setReplayCount((prev) => (prev === null ? null : prev + 1));
    }, 550);
    return () => clearTimeout(stepTimer);
  }, [replayCount, state.strokes.length]);

  const remainingSec =
    state.stage === 'drawing' && state.turnEndsAt
      ? Math.max(0, Math.ceil((state.turnEndsAt - nowMs) / 1000))
      : null;

  const toNormalizedPoint = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = Math.min(1000, Math.max(0, Math.round(((clientX - rect.left) / rect.width) * 1000)));
    const ny = Math.min(1000, Math.max(0, Math.round(((clientY - rect.top) / rect.height) * 1000)));
    return [nx, ny];
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!isMyDrawTurn) return;
    if (activePointerIdRef.current !== null) return;
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    draftPointsRef.current = [pt];
    setActivePoints([pt]);
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    const current = draftPointsRef.current;
    const last = current[current.length - 1];
    if (last) {
      const dx = pt[0] - last[0];
      const dy = pt[1] - last[1];
      if (dx * dx + dy * dy < 36) return;
    }

    const next = [...current, pt];
    draftPointsRef.current = next;
    setActivePoints(next);
  };

  const commitDraftStroke = async (pointerId: number, el?: SVGSVGElement) => {
    if (activePointerIdRef.current !== pointerId) return;
    activePointerIdRef.current = null;
    if (el?.hasPointerCapture?.(pointerId)) {
      el.releasePointerCapture(pointerId);
    }

    const rawPoints = draftPointsRef.current;
    draftPointsRef.current = [];
    setActivePoints([]);
    if (rawPoints.length === 0) return;

    const points = downsamplePoints(rawPoints, 240);
    setSubmittingStroke(true);
    try {
      await onAction('submit-stroke', { points, width: brushWidth });
    } finally {
      setSubmittingStroke(false);
    }
  };

  const handleFakeGuessSubmit = (e: FormEvent) => {
    e.preventDefault();
    const guess = fakeGuessInput.trim();
    if (!guess) return;
    void onAction('submit-fake-guess', { guess });
    setFakeGuessInput('');
  };

  const visibleStrokes = replayCount !== null ? state.strokes.slice(0, replayCount) : state.strokes;

  const canInspectStrokes = state.stage === 'voting' || state.stage === 'finished';

  return (
    <div className="space-y-4 short-landscape:space-y-3">
      {/* 顶部状态栏 */}
      <div className="cyber-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 short-landscape:py-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-lg px-2 py-0.5 text-xs"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
              color: 'var(--accent-primary)'
            }}
          >
            {state.stage === 'drawing'
              ? `第 ${state.currentRound}/${state.totalRounds} 轮`
              : state.stage === 'voting'
                ? '投票抓卧底'
                : state.stage === 'fake-guess'
                  ? '卧底反猜中'
                  : '对局结束'}
          </span>
          <span>大类：{state.category}</span>
          {remainingSec !== null && (
            <span
              className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs"
              style={{
                background:
                  remainingSec <= 8
                    ? 'color-mix(in srgb, var(--accent-danger) 18%, transparent)'
                    : 'var(--bg-elevated)',
                color: remainingSec <= 8 ? 'var(--accent-danger)' : 'var(--text-primary)'
              }}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{remainingSec}s</span>
            </span>
          )}
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs"
          style={{ borderColor: 'var(--border-subtle)', color: originInfo.color }}
        >
          <OriginIcon className="h-3 w-3" />
          <span>{originInfo.label}</span>
        </div>
      </div>

      {/* 底牌防窥卡片 */}
      {state.stage !== 'finished' && (
        <SecretCard
          title={state.myRole === 'fake' ? '你的身份：卧底画家' : '你的绘画主题（长按查看）'}
          secretText={state.myWord}
          emptyPlaceholder={`你是卧底画家 · 仅知大类：${state.category}`}
          subtitle="按住不放查看秘密底牌，松手立即隐藏防窥"
        />
      )}

      {/* 玩家专属荧光色图例与轮次指示 */}
      <div className="cyber-card rounded-2xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span style={{ color: 'var(--text-muted)' }}>
            {state.stage === 'drawing' && currentDrawer
              ? state.currentDrawerId === selfPlayerId
                ? '轮到你作画了：在画布上一笔落笔，松手即提交'
                : `正在等待 ${currentDrawer.name} 落笔`
              : canInspectStrokes
                ? '点击玩家头像可高亮查看其专属笔画'
                : '本局画手顺序与专属画笔色'}
          </span>
          {canInspectStrokes && state.strokes.length > 0 && (
            <div className="flex items-center gap-1.5">
              {highlightPlayerId && (
                <button
                  type="button"
                  onClick={() => setHighlightPlayerId(null)}
                  className="rounded-lg border px-2 py-1 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  显示全部
                </button>
              )}
              <button
                type="button"
                onClick={() => setReplayCount((prev) => (prev === null ? 0 : null))}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--accent-primary)'
                }}
              >
                {replayCount !== null ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>停止回放</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>逐笔回放</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {state.turnOrder.map((pid, idx) => {
            const p = playerMap.get(pid);
            const colorInfo = state.playerColors[pid];
            const isActiveDrawer = state.stage === 'drawing' && state.currentDrawerId === pid;
            const isHighlighted = highlightPlayerId === pid;
            return (
              <button
                key={pid}
                type="button"
                disabled={!canInspectStrokes}
                onClick={() => {
                  if (!canInspectStrokes) return;
                  setHighlightPlayerId((prev) => (prev === pid ? null : pid));
                }}
                className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition"
                style={{
                  borderColor:
                    isActiveDrawer || isHighlighted
                      ? (colorInfo?.hex ?? 'var(--accent-primary)')
                      : 'var(--border-subtle)',
                  background:
                    isActiveDrawer || isHighlighted
                      ? 'color-mix(in srgb, var(--bg-elevated) 90%, transparent)'
                      : 'var(--bg-elevated)',
                  opacity: highlightPlayerId && !isHighlighted ? 0.55 : 1,
                  cursor: canInspectStrokes ? 'pointer' : 'default'
                }}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-full border border-white/40"
                  style={{ background: colorInfo?.hex ?? '#00C2FF' }}
                />
                {p && <UserAvatar avatar={p.avatar} className="h-5 w-5 rounded-md text-xs" />}
                <span>
                  {idx + 1}. {p?.name ?? '未知'}
                  {pid === selfPlayerId ? '（我）' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 共享矢量画布 */}
      <div className="cyber-card rounded-2xl p-3 sm:p-4 space-y-3">
        <div
          className="relative mx-auto w-full max-w-[520px] aspect-square overflow-hidden rounded-xl border"
          style={{
            borderColor: isMyDrawTurn ? selfColor : 'var(--border-subtle)',
            background: 'var(--bg-elevated)'
          }}
        >
          <svg
            ref={svgRef}
            viewBox="0 0 1000 1000"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => void commitDraftStroke(e.pointerId, e.currentTarget)}
            onPointerCancel={(e) => void commitDraftStroke(e.pointerId, e.currentTarget)}
            onContextMenu={(e) => e.preventDefault()}
            className={`h-full w-full touch-none select-none ${
              isMyDrawTurn ? 'cursor-crosshair' : 'cursor-default'
            }`}
          >
            <defs>
              <pattern id="fake-artist-grid" width="100" height="100" patternUnits="userSpaceOnUse">
                <path
                  d="M 100 0 L 0 0 0 100"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.06"
                  strokeWidth="1.5"
                />
              </pattern>
            </defs>
            <rect width="1000" height="1000" fill="url(#fake-artist-grid)" />

            {visibleStrokes.map((stroke) =>
              renderStrokeElement(
                stroke,
                Boolean(highlightPlayerId && stroke.playerId !== highlightPlayerId)
              )
            )}

            {activePoints.length > 0 &&
              renderStrokeElement(
                {
                  id: 'draft-stroke',
                  round: state.currentRound,
                  turnIndex: state.currentTurnIndex,
                  playerId: selfPlayerId,
                  color: selfColor,
                  width: brushWidth,
                  points: activePoints,
                  createdAt: 0
                },
                false
              )}
          </svg>

          {state.strokes.length === 0 && activePoints.length === 0 && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm"
              style={{ color: 'var(--text-muted)' }}
            >
              {isMyDrawTurn ? '按住画布一笔画下你的第一笔' : '等待第一位画手落笔'}
            </div>
          )}
        </div>

        {/* 画笔工具条与房主跳过按钮 */}
        {state.stage === 'drawing' && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <Palette className="h-4 w-4" style={{ color: selfColor }} />
              <span style={{ color: 'var(--text-muted)' }}>笔触</span>
              {BRUSH_SIZES.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => setBrushWidth(b.value)}
                  className="rounded-lg border px-2.5 py-1 text-xs transition"
                  style={{
                    borderColor: brushWidth === b.value ? selfColor : 'var(--border-subtle)',
                    background:
                      brushWidth === b.value
                        ? 'color-mix(in srgb, var(--accent-primary) 14%, transparent)'
                        : 'var(--bg-elevated)',
                    color: brushWidth === b.value ? 'var(--text-primary)' : 'var(--text-muted)'
                  }}
                >
                  {b.label}
                </button>
              ))}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => void onAction('skip-turn')}
                className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-muted)'
                }}
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span>跳过本笔</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 投票面板 */}
      {state.stage === 'voting' && (
        <div className="cyber-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base">
              <Vote className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>投票指认谁是卧底</span>
            </div>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              已投票 {state.votedPlayerIds.length}/{state.turnOrder.length}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {state.turnOrder.map((pid) => {
              const p = playerMap.get(pid);
              const colorInfo = state.playerColors[pid];
              const isSelf = pid === selfPlayerId;
              const isSelected = state.myVoteTargetId === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  disabled={isSelf}
                  onClick={() => void onAction('submit-vote', { targetPlayerId: pid })}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition disabled:opacity-45"
                  style={{
                    borderColor: isSelected
                      ? (colorInfo?.hex ?? 'var(--accent-primary)')
                      : 'var(--border-subtle)',
                    background: isSelected
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                      : 'var(--bg-elevated)'
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: colorInfo?.hex ?? '#00C2FF' }}
                    />
                    {p && <UserAvatar avatar={p.avatar} className="h-5 w-5 rounded-md text-xs" />}
                    <span className="truncate">{p?.name ?? '未知'}</span>
                  </div>
                  {isSelected && <Check className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => void onAction('finalize-voting')}
              className="w-full rounded-xl border py-2.5 text-sm transition"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--accent-primary)'
              }}
            >
              提前结束投票并结算
            </button>
          )}
        </div>
      )}

      {/* 卧底反猜面板 */}
      {state.stage === 'fake-guess' && (
        <div className="cyber-card-glow rounded-2xl p-4 space-y-3">
          <div className="text-base" style={{ color: 'var(--accent-gold)' }}>
            卧底 {playerMap.get(state.caughtFakePlayerId ?? '')?.name ?? '未知'} 已被投出
          </div>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {state.myRole === 'fake'
              ? '你有最后 1 次机会猜出绘画主题，猜中即可绝地反杀获胜'
              : '等待卧底尝试反猜本局绘画主题'}
          </p>

          {state.myRole === 'fake' ? (
            <form onSubmit={handleFakeGuessSubmit} className="space-y-2.5">
              <input
                type="text"
                value={fakeGuessInput}
                onChange={(e) => setFakeGuessInput(e.target.value)}
                placeholder="输入你猜的绘画主题"
                maxLength={24}
                className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-xl py-2.5 text-sm text-white transition"
                  style={{ background: 'var(--accent-primary)' }}
                >
                  提交反猜
                </button>
                <button
                  type="button"
                  onClick={() => void onAction('skip-fake-guess')}
                  className="rounded-xl border px-4 py-2.5 text-sm transition"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-muted)'
                  }}
                >
                  放弃
                </button>
              </div>
            </form>
          ) : (
            isAdmin && (
              <button
                type="button"
                onClick={() => void onAction('skip-fake-guess')}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs transition"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-muted)'
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>跳过反猜并直接结算</span>
              </button>
            )
          )}
        </div>
      )}

      {/* 结算复盘面板 */}
      {state.stage === 'finished' && state.revealedSummary && (
        <div className="cyber-card-glow rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 text-lg" style={{ color: 'var(--accent-gold)' }}>
            <Award className="h-5 w-5" />
            <span>
              {state.revealedSummary.winner === 'artists' ? '画家阵营获胜' : '卧底画家获胜'}
            </span>
          </div>

          <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
            {state.revealedSummary.winReason}
          </p>

          <div
            className="grid grid-cols-1 gap-2 rounded-xl border p-3 text-sm sm:grid-cols-2"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div>
              绘画主题：
              <span style={{ color: 'var(--accent-gold)' }}>
                {state.revealedSummary.secretWord}
              </span>
            </div>
            <div>
              卧底画家：
              <span style={{ color: 'var(--accent-danger)' }}>
                {playerMap.get(state.revealedSummary.fakePlayerId)?.name ?? '未知'}
              </span>
            </div>
            {state.revealedSummary.fakeGuess && (
              <div className="sm:col-span-2" style={{ color: 'var(--text-muted)' }}>
                卧底反猜：「{state.revealedSummary.fakeGuess.guess}」（
                {state.revealedSummary.fakeGuess.correct ? '命中' : '未中'}）
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              得票统计
            </div>
            <div className="flex flex-wrap gap-2">
              {state.turnOrder.map((pid) => {
                const p = playerMap.get(pid);
                const count = state.revealedSummary?.voteSummary.tallies[pid] ?? 0;
                const isFake = pid === state.revealedSummary?.fakePlayerId;
                return (
                  <div
                    key={pid}
                    className="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs"
                    style={{
                      borderColor: isFake ? 'var(--accent-danger)' : 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <span>{p?.name ?? '未知'}</span>
                    <span style={{ color: 'var(--accent-primary)' }}>{count} 票</span>
                    {isFake && <span style={{ color: 'var(--accent-danger)' }}>[卧底]</span>}
                  </div>
                );
              })}
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onRestart}
              className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm text-white transition active:scale-98"
              style={{ background: 'var(--accent-primary)' }}
            >
              <RotateCw className="h-4 w-4" />
              <span>再来一局</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
