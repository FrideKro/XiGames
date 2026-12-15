import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import {
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Download,
  Droplets,
  Eraser,
  Palette,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  RotateCw,
  Send,
  SkipForward,
  Sparkles,
  Vote,
  X
} from 'lucide-react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import { computeStrokeLength, type FakeArtistClientState } from '@xigames/games';
import { CountdownBadge } from '../components/CountdownBadge';
import { downloadFakeArtistPoster, renderArtworkStroke } from '../components/FakeArtistArtwork';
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
  if (origin === 'custom') {
    return { label: '房主自定义题', icon: PenTool, color: 'var(--accent-gold)' };
  }
  if (origin === 'ai') {
    return { label: 'AI 实时出词', icon: Sparkles, color: 'var(--accent-gold)' };
  }
  if (origin === 'ai-fallback') {
    return { label: '本地兜底词库', icon: Database, color: 'var(--accent-primary)' };
  }
  return { label: '精选内置词库', icon: Cpu, color: 'var(--accent-primary)' };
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

function judgeLabel(judgedBy?: 'exact' | 'ai' | 'manual'): string {
  if (judgedBy === 'ai') return 'AI 语义裁判';
  if (judgedBy === 'manual') return '房主裁定';
  return '精确匹配';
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
  const draftLengthRef = useRef<number>(0);

  const [activePoints, setActivePoints] = useState<Array<[number, number]>>([]);
  const [pendingDraft, setPendingDraft] = useState<Array<[number, number]> | null>(null);
  const [inkExhausted, setInkExhausted] = useState(false);
  const [brushWidth, setBrushWidth] = useState<number>(10);
  const [submittingStroke, setSubmittingStroke] = useState(false);
  const [strokeFailed, setStrokeFailed] = useState(false);
  const submittingRef = useRef(false);
  const [highlightPlayerId, setHighlightPlayerId] = useState<string | null>(null);
  const [replayCount, setReplayCount] = useState<number | null>(null);
  const [isReplaying, setIsReplaying] = useState(false);
  const [fakeGuessInput, setFakeGuessInput] = useState('');
  const [submittingGuess, setSubmittingGuess] = useState(false);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const originInfo = wordOriginBadge(state.wordOrigin);
  const OriginIcon = originInfo.icon;

  const isMyDrawTurn =
    state.stage === 'drawing' && state.currentDrawerId === selfPlayerId && !submittingStroke;
  const currentDrawer = state.currentDrawerId ? playerMap.get(state.currentDrawerId) : undefined;
  const selfColor = state.playerColors[selfPlayerId]?.hex ?? '#00C2FF';
  const displayOrder = state.roundTurnOrder?.length ? state.roundTurnOrder : state.turnOrder;
  const isSnakeReversed =
    state.stage === 'drawing' && state.turnOrderMode === 'snake' && state.currentRound % 2 === 0;

  // 切换回合或阶段时重置本地草稿
  useEffect(() => {
    activePointerIdRef.current = null;
    draftPointsRef.current = [];
    draftLengthRef.current = 0;
    setActivePoints([]);
    setPendingDraft(null);
    setInkExhausted(false);
    setSubmittingStroke(false);
    submittingRef.current = false;
    setStrokeFailed(false);
    setSubmittingGuess(false);
    setFakeGuessInput('');
    setHighlightPlayerId(null);
    setReplayCount(null);
    setIsReplaying(false);
  }, [state.stage, state.currentRound, state.currentTurnIndex, state.currentDrawerId]);

  const submitPoints = useCallback(async () => {
    // 同一画手可能在蛇形轮次交界连续落笔，旧定时器与回执不能处理下一笔
    if (
      !isMyDrawTurn ||
      !pendingDraft ||
      draftPointsRef.current !== pendingDraft ||
      submittingRef.current
    )
      return;
    submittingRef.current = true;
    setSubmittingStroke(true);
    let accepted = false;
    try {
      const result = await onAction('submit-stroke', {
        points: downsamplePoints(pendingDraft, 240),
        width: brushWidth,
        expectedRound: state.currentRound,
        expectedTurnIndex: state.currentTurnIndex
      });
      accepted = result !== false;
    } catch {
      // 失败时保留草稿，只允许手动重试
    }
    if (draftPointsRef.current !== pendingDraft) return;
    submittingRef.current = false;
    setSubmittingStroke(false);
    setStrokeFailed(!accepted);
    if (accepted) {
      draftPointsRef.current = [];
      setPendingDraft(null);
      setInkExhausted(false);
    }
  }, [
    isMyDrawTurn,
    pendingDraft,
    onAction,
    brushWidth,
    state.currentRound,
    state.currentTurnIndex
  ]);

  // 单点可能是误触，必须手动确认；自动提交失败后避免循环重试
  useEffect(() => {
    if (
      !isMyDrawTurn ||
      !pendingDraft ||
      pendingDraft.length < 2 ||
      strokeFailed ||
      !state.turnEndsAt
    )
      return;
    const delay = Math.max(0, state.turnEndsAt - Date.now() - 1200);
    const timer = setTimeout(() => void submitPoints(), delay);
    return () => clearTimeout(timer);
  }, [isMyDrawTurn, pendingDraft, strokeFailed, state.turnEndsAt, submitPoints]);

  // 逐笔回放定时器
  useEffect(() => {
    if (!isReplaying || replayCount === null) return;
    if (replayCount >= state.strokes.length) {
      const doneTimer = setTimeout(() => {
        setIsReplaying(false);
      }, 900);
      return () => clearTimeout(doneTimer);
    }
    const stepTimer = setTimeout(() => {
      setReplayCount((prev) => (prev === null ? null : Math.min(state.strokes.length, prev + 1)));
    }, 550);
    return () => clearTimeout(stepTimer);
  }, [isReplaying, replayCount, state.strokes.length]);

  const toNormalizedPoint = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = Math.min(1000, Math.max(0, Math.round(((clientX - rect.left) / rect.width) * 1000)));
    const ny = Math.min(1000, Math.max(0, Math.round(((clientY - rect.top) / rect.height) * 1000)));
    return [nx, ny];
  };

  const canDraw = isMyDrawTurn && !pendingDraft;

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!canDraw || e.button !== 0) return;
    if (activePointerIdRef.current !== null) return;
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    draftPointsRef.current = [pt];
    draftLengthRef.current = 0;
    setPendingDraft(null);
    setInkExhausted(false);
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

      if (state.inkLimit > 0) {
        const segLen = Math.hypot(dx, dy);
        if (draftLengthRef.current >= state.inkLimit) {
          setInkExhausted(true);
          return;
        }
        if (draftLengthRef.current + segLen > state.inkLimit) {
          const remain = Math.max(0, state.inkLimit - draftLengthRef.current);
          const ratio = remain / segLen;
          const clipped: [number, number] = [
            Math.min(1000, Math.max(0, Math.round(last[0] + dx * ratio))),
            Math.min(1000, Math.max(0, Math.round(last[1] + dy * ratio)))
          ];
          const next = [...current, clipped];
          draftPointsRef.current = next;
          draftLengthRef.current = state.inkLimit;
          setActivePoints(next);
          setInkExhausted(true);
          return;
        }
        draftLengthRef.current += segLen;
      }
    }

    const next = [...current, pt];
    draftPointsRef.current = next;
    setActivePoints(next);
  };

  const finishDraftStroke = (pointerId: number, el?: SVGSVGElement) => {
    if (activePointerIdRef.current !== pointerId) return;
    activePointerIdRef.current = null;
    if (el?.hasPointerCapture?.(pointerId)) {
      el.releasePointerCapture(pointerId);
    }

    const rawPoints = draftPointsRef.current;
    if (rawPoints.length === 0) return;
    // 先画后交：松手进入待确认草稿，防止手机误触直接交卷
    setPendingDraft(rawPoints);
    setActivePoints([]);
  };

  const handleClearDraft = () => {
    draftPointsRef.current = [];
    draftLengthRef.current = 0;
    setActivePoints([]);
    setPendingDraft(null);
    setInkExhausted(false);
    setStrokeFailed(false);
  };

  const cancelDraftStroke = (e: PointerEvent<SVGSVGElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    handleClearDraft();
  };

  const handleFakeGuessSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const guess = fakeGuessInput.trim();
    if (!guess || submittingGuess) return;
    setSubmittingGuess(true);
    try {
      await onAction('submit-fake-guess', { guess });
      setFakeGuessInput('');
    } finally {
      setSubmittingGuess(false);
    }
  };

  const visibleStrokes = replayCount !== null ? state.strokes.slice(0, replayCount) : state.strokes;
  const activeReplayStroke =
    replayCount !== null && replayCount > 0 ? (state.strokes[replayCount - 1] ?? null) : null;
  const canInspectStrokes = state.stage === 'voting' || state.stage === 'finished';

  const currentDraftPoints = activePoints.length > 0 ? activePoints : (pendingDraft ?? []);
  const currentDraftLength =
    state.inkLimit > 0
      ? Math.min(state.inkLimit, Math.round(computeStrokeLength(currentDraftPoints)))
      : 0;
  const inkPercentLeft =
    state.inkLimit > 0
      ? Math.max(0, Math.round(((state.inkLimit - currentDraftLength) / state.inkLimit) * 100))
      : 100;

  const toggleReplay = () => {
    if (isReplaying) {
      setIsReplaying(false);
      return;
    }
    if (replayCount === null || replayCount >= state.strokes.length) {
      setReplayCount(1);
    }
    setIsReplaying(true);
  };

  const stepReplayPrev = () => {
    setIsReplaying(false);
    setReplayCount((prev) => {
      if (prev === null) return Math.max(0, state.strokes.length - 1);
      return Math.max(0, prev - 1);
    });
  };

  const stepReplayNext = () => {
    setIsReplaying(false);
    setReplayCount((prev) => {
      if (prev === null) return Math.min(state.strokes.length, 1);
      return Math.min(state.strokes.length, prev + 1);
    });
  };

  const handleDownloadPoster = () => {
    if (!state.revealedSummary) return;
    const summary = state.revealedSummary;
    downloadFakeArtistPoster({
      strokes: state.strokes,
      secretWord: summary.secretWord,
      fakeWord: summary.fakeWord,
      category: state.category,
      fakePlayerName: playerMap.get(summary.fakePlayerId)?.name ?? '未知',
      winnerText: summary.winner === 'artists' ? '画家阵营获胜' : '卧底画家获胜',
      legend: state.turnOrder.map((pid) => ({
        name: playerMap.get(pid)?.name ?? '画手',
        color: state.playerColors[pid]?.hex ?? '#00C2FF',
        isFake: pid === summary.fakePlayerId
      }))
    });
  };

  const secretCardTitle =
    state.mode === 'similar-word' && state.myRole === 'unknown'
      ? '你的绘画词牌（身份未知，长按查看）'
      : '你的绘画词牌（长按查看）';

  const secretCardSubtitle =
    state.mode === 'similar-word' && state.myRole === 'unknown'
      ? '每人只看自己的词，按顺序画一笔，再从画里找卧底'
      : '按住不放查看秘密底牌，松手立即隐藏防窥';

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
          <span
            className="rounded-lg border px-2 py-0.5 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              color: state.mode === 'similar-word' ? 'var(--accent-gold)' : 'var(--text-muted)'
            }}
          >
            {state.mode === 'similar-word' ? '相近词卧底' : '经典白板'}
          </span>
          <span>大类：{state.category}</span>
          <CountdownBadge
            endsAt={state.stage === 'drawing' ? state.turnEndsAt : null}
            warnThresholdSec={8}
            variant="chip"
          />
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
          title={secretCardTitle}
          secretText={state.myWord}
          emptyPlaceholder={`你是卧底画家 · 仅知大类：${state.category}`}
          subtitle={secretCardSubtitle}
        />
      )}

      {/* 玩家专属荧光色图例与轮次指示 */}
      <div className="cyber-card rounded-2xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="min-w-0 break-all" style={{ color: 'var(--text-muted)' }}>
            {state.stage === 'drawing' && currentDrawer
              ? state.currentDrawerId === selfPlayerId
                ? pendingDraft
                  ? pendingDraft.length === 1
                    ? '单点需手动确认落笔，或点击「重画这笔」'
                    : '已画好草稿：点击「确认落笔」或「重画这笔」'
                  : '轮到你作画：一笔画完后可预览确认，避免误触'
                : `正在等待 ${currentDrawer.name} 落笔${isSnakeReversed ? '（本轮蛇形倒序）' : ''}`
              : canInspectStrokes
                ? '点击玩家头像可高亮查看其专属笔画'
                : '本局画手顺序与专属画笔色'}
          </span>
          {canInspectStrokes && state.strokes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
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
                onClick={stepReplayPrev}
                disabled={replayCount === 0}
                className="inline-flex items-center rounded-lg border px-2 py-1 text-xs disabled:opacity-40"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
                aria-label="上一笔"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleReplay}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--accent-primary)'
                }}
              >
                {isReplaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>暂停回放</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>逐笔回放</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={stepReplayNext}
                disabled={replayCount === null || replayCount >= state.strokes.length}
                className="inline-flex items-center rounded-lg border px-2 py-1 text-xs disabled:opacity-40"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
                aria-label="下一笔"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              {replayCount !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setIsReplaying(false);
                    setReplayCount(null);
                  }}
                  className="rounded-lg border px-2 py-1 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  看全图
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {displayOrder.map((pid, idx) => {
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
                className="flex max-w-full items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition"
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
                <span className="break-all">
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
            onPointerUp={(e) => finishDraftStroke(e.pointerId, e.currentTarget)}
            aria-label="共享画布"
            onPointerCancel={cancelDraftStroke}
            onLostPointerCapture={cancelDraftStroke}
            onContextMenu={(e) => e.preventDefault()}
            className={`h-full w-full select-none ${
              canDraw ? 'cursor-crosshair touch-none' : 'cursor-default touch-pan-y'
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
              renderArtworkStroke(
                stroke,
                Boolean(highlightPlayerId && stroke.playerId !== highlightPlayerId)
              )
            )}

            {activePoints.length > 0 &&
              renderArtworkStroke(
                {
                  id: 'active-draft-stroke',
                  round: state.currentRound,
                  turnIndex: state.currentTurnIndex,
                  playerId: selfPlayerId,
                  color: selfColor,
                  width: brushWidth,
                  points: activePoints
                },
                false
              )}

            {pendingDraft &&
              pendingDraft.length > 0 &&
              renderArtworkStroke(
                {
                  id: 'pending-draft-stroke',
                  round: state.currentRound,
                  turnIndex: state.currentTurnIndex,
                  playerId: selfPlayerId,
                  color: selfColor,
                  width: brushWidth,
                  points: pendingDraft
                },
                false,
                true
              )}
          </svg>

          {/* 回放当前笔徽章 */}
          {activeReplayStroke && (
            <div
              className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
                color: 'var(--text-primary)'
              }}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: activeReplayStroke.color }}
              />
              <span>
                第 {activeReplayStroke.round} 轮 · 第 {replayCount}/{state.strokes.length} 笔 ·{' '}
                {playerMap.get(activeReplayStroke.playerId)?.name ?? '画手'}
              </span>
            </div>
          )}

          {state.strokes.length === 0 && activePoints.length === 0 && !pendingDraft && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm"
              style={{ color: 'var(--text-muted)' }}
            >
              {isMyDrawTurn ? '按住画布一笔画下你的第一笔' : '等待第一位画手落笔'}
            </div>
          )}
        </div>

        {/* 单笔墨水进度条 */}
        {state.stage === 'drawing' && state.inkLimit > 0 && isMyDrawTurn && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1"
                style={{ color: 'var(--text-muted)' }}
              >
                <Droplets className="h-3.5 w-3.5" style={{ color: selfColor }} />
                <span>{inkExhausted ? '本笔墨水已用尽，可确认提交或重画' : '本笔剩余墨水'}</span>
              </span>
              <span
                style={{
                  color: inkPercentLeft <= 15 ? 'var(--accent-danger)' : 'var(--text-primary)'
                }}
              >
                {inkPercentLeft}%
              </span>
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${inkPercentLeft}%`,
                  background: inkPercentLeft <= 15 ? 'var(--accent-danger)' : selfColor
                }}
              />
            </div>
          </div>
        )}

        {/* 先画后交确认条 */}
        {isMyDrawTurn && strokeFailed && (
          <p role="alert" className="text-sm" style={{ color: 'var(--accent-danger)' }}>
            落笔失败，草稿已保留，请重新确认
          </p>
        )}
        {state.stage === 'drawing' && pendingDraft && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void submitPoints()}
              disabled={submittingStroke}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm text-white transition active:scale-98 disabled:opacity-50"
              style={{ background: 'var(--accent-primary)' }}
            >
              <Send className="h-4 w-4" />
              <span>{submittingStroke ? '提交中…' : '确认落笔'}</span>
            </button>
            <button
              type="button"
              onClick={handleClearDraft}
              disabled={submittingStroke}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm transition"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              <Eraser className="h-4 w-4" />
              <span>重画这笔</span>
            </button>
          </div>
        )}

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

      {/* 卧底反猜面板（含 AI 语义裁判后的房主复核态） */}
      {state.stage === 'fake-guess' && (
        <div className="cyber-card-glow rounded-2xl p-4 space-y-3">
          <div className="text-base" style={{ color: 'var(--accent-gold)' }}>
            卧底 {playerMap.get(state.caughtFakePlayerId ?? '')?.name ?? '未知'} 已被投出
          </div>

          {state.pendingFakeGuess ? (
            <div className="space-y-3">
              <div
                className="rounded-xl border p-3 text-sm space-y-1.5"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <div>
                  卧底反猜：
                  <span style={{ color: 'var(--accent-gold)' }}>
                    「{state.pendingFakeGuess.guess}」
                  </span>
                </div>
                {state.pendingFakeGuess.aiFeedback && (
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    AI 裁判参考：{state.pendingFakeGuess.aiFeedback}
                  </div>
                )}
              </div>

              {isAdmin ? (
                <div className="space-y-2">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    未触发精确命中，请由房主最终裁定该反猜是否算猜中平民主题
                  </p>
                  {state.myRole === 'fake' && (
                    <p className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                      提示：你本局是卧底，请与其他玩家协商达成一致后再点击裁定
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void onAction('judge-fake-guess', { accepted: true })}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm text-white transition"
                      style={{ background: 'var(--accent-gold)' }}
                    >
                      <Check className="h-4 w-4" />
                      <span>算猜中（卧底翻盘）</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onAction('judge-fake-guess', { accepted: false })}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm text-white transition"
                      style={{ background: 'var(--accent-primary)' }}
                    >
                      <X className="h-4 w-4" />
                      <span>未猜中（画家胜）</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  等待房主最终裁定卧底反猜是否命中
                </p>
              )}
            </div>
          ) : (
            <>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                {state.myRole === 'fake'
                  ? state.mode === 'similar-word' && state.myWord
                    ? `你其实是卧底（拿到的混淆词是「${state.myWord}」），现在猜出平民真实主题即可绝地反杀`
                    : '你有最后 1 次机会猜出绘画主题，猜中即可绝地反杀获胜'
                  : '等待卧底尝试反猜本局平民绘画主题'}
              </p>

              {state.myRole === 'fake' ? (
                <form onSubmit={(e) => void handleFakeGuessSubmit(e)} className="space-y-2.5">
                  <input
                    type="text"
                    value={fakeGuessInput}
                    onChange={(e) => setFakeGuessInput(e.target.value)}
                    placeholder="输入你猜的平民绘画主题"
                    maxLength={24}
                    disabled={submittingGuess}
                    className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={submittingGuess || !fakeGuessInput.trim()}
                      className="flex-1 rounded-xl py-2.5 text-sm text-white transition disabled:opacity-50"
                      style={{ background: 'var(--accent-primary)' }}
                    >
                      {submittingGuess ? '正在判定反猜...' : '提交反猜'}
                    </button>
                    <button
                      type="button"
                      disabled={submittingGuess}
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
            </>
          )}
        </div>
      )}

      {/* 结算复盘面板 */}
      {state.stage === 'finished' && state.revealedSummary && (
        <div className="cyber-card-glow rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex items-center gap-2 text-lg"
              style={{ color: 'var(--accent-gold)' }}
            >
              <Award className="h-5 w-5" />
              <span>
                {state.revealedSummary.winner === 'artists' ? '画家阵营获胜' : '卧底画家获胜'}
              </span>
            </div>

            {state.strokes.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadPoster}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>保存画作海报</span>
              </button>
            )}
          </div>

          <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
            {state.revealedSummary.winReason}
          </p>

          <div
            className="grid grid-cols-1 gap-2 rounded-xl border p-3 text-sm sm:grid-cols-2"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div>
              平民主题：
              <span style={{ color: 'var(--accent-gold)' }}>
                {state.revealedSummary.secretWord}
              </span>
            </div>
            {state.revealedSummary.fakeWord && (
              <div>
                卧底混淆词：
                <span style={{ color: 'var(--accent-danger)' }}>
                  {state.revealedSummary.fakeWord}
                </span>
              </div>
            )}
            <div>
              卧底画家：
              <span style={{ color: 'var(--accent-danger)' }}>
                {playerMap.get(state.revealedSummary.fakePlayerId)?.name ?? '未知'}
              </span>
            </div>
            {state.revealedSummary.fakeGuess && (
              <div className="sm:col-span-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                卧底反猜：「{state.revealedSummary.fakeGuess.guess}」（
                {state.revealedSummary.fakeGuess.correct ? '命中' : '未中'} ·{' '}
                {judgeLabel(state.revealedSummary.fakeGuess.judgedBy)}
                {state.revealedSummary.fakeGuess.feedback
                  ? ` · ${state.revealedSummary.fakeGuess.feedback}`
                  : ''}
                ）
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
