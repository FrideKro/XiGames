import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gift,
  Heart,
  Play,
  RefreshCw,
  Shuffle,
  Sparkles,
  Trophy,
  Zap
} from 'lucide-react';
import {
  MICRO_DUEL_MINIGAME_META,
  type MicroDuelMiniGame,
  type MicroDuelsClientState,
  type MicroDuelsSeatId
} from '@xigames/games';
import { SplitScreenLayout } from '../components/SplitScreenLayout';

interface MicroDuelsViewProps {
  state: MicroDuelsClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

const GOLD_CELLS = new Set([5, 6, 9, 10]);

// ==================== 单机同屏 2D 实时木质冰球场 ====================
interface LocalPuckArenaProps {
  topName: string;
  bottomName: string;
  onFinish: (winner: MicroDuelsSeatId, topGoals: number, bottomGoals: number) => void;
}

function LocalPuckArena({ topName, bottomName, onFinish }: LocalPuckArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scores, setScores] = useState({ top: 0, bottom: 0 });
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 320;
    const H = 440;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const GOAL_W = 128;
    const GOAL_L = (W - GOAL_W) / 2;
    const GOAL_R = GOAL_L + GOAL_W;
    const PADDLE_R = 26;
    const PUCK_R = 14;
    const TARGET_GOALS = 3;

    const topPaddle = { x: W / 2, y: 66, vx: 0, vy: 0, tx: W / 2, ty: 66 };
    const botPaddle = { x: W / 2, y: H - 66, vx: 0, vy: 0, tx: W / 2, ty: H - 66 };
    const puck = { x: W / 2, y: H / 2, vx: (Math.random() > 0.5 ? 1 : -1) * 1.6, vy: 2.2 };
    const pointers = new Map<number, 'top' | 'bottom'>();
    let scoreTop = 0;
    let scoreBot = 0;
    let rafId = 0;

    const toLocal = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return { x: W / 2, y: H / 2 };
      }
      return {
        x: ((clientX - rect.left) / rect.width) * W,
        y: ((clientY - rect.top) / rect.height) * H
      };
    };

    const handleDown = (e: PointerEvent) => {
      canvas.setPointerCapture?.(e.pointerId);
      const pt = toLocal(e.clientX, e.clientY);
      const side: 'top' | 'bottom' = pt.y < H / 2 ? 'top' : 'bottom';
      pointers.set(e.pointerId, side);
      if (side === 'top') {
        topPaddle.tx = Math.max(PADDLE_R + 6, Math.min(W - PADDLE_R - 6, pt.x));
        topPaddle.ty = Math.max(PADDLE_R + 12, Math.min(H / 2 - PADDLE_R - 6, pt.y));
      } else {
        botPaddle.tx = Math.max(PADDLE_R + 6, Math.min(W - PADDLE_R - 6, pt.x));
        botPaddle.ty = Math.max(H / 2 + PADDLE_R + 6, Math.min(H - PADDLE_R - 12, pt.y));
      }
    };

    const handleMove = (e: PointerEvent) => {
      const side = pointers.get(e.pointerId);
      if (!side) return;
      const pt = toLocal(e.clientX, e.clientY);
      if (side === 'top') {
        topPaddle.tx = Math.max(PADDLE_R + 6, Math.min(W - PADDLE_R - 6, pt.x));
        topPaddle.ty = Math.max(PADDLE_R + 12, Math.min(H / 2 - PADDLE_R - 6, pt.y));
      } else {
        botPaddle.tx = Math.max(PADDLE_R + 6, Math.min(W - PADDLE_R - 6, pt.x));
        botPaddle.ty = Math.max(H / 2 + PADDLE_R + 6, Math.min(H - PADDLE_R - 12, pt.y));
      }
    };

    const handleUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
    };

    canvas.addEventListener('pointerdown', handleDown);
    canvas.addEventListener('pointermove', handleMove);
    canvas.addEventListener('pointerup', handleUp);
    canvas.addEventListener('pointercancel', handleUp);

    const resetPuck = (toward: 'top' | 'bottom') => {
      puck.x = W / 2;
      puck.y = H / 2;
      puck.vx = (Math.random() - 0.5) * 2.2;
      puck.vy = toward === 'top' ? -2.4 : 2.4;
    };

    const collidePaddle = (pad: typeof topPaddle) => {
      const dx = puck.x - pad.x;
      const dy = puck.y - pad.y;
      const dist = Math.hypot(dx, dy);
      const minDist = PADDLE_R + PUCK_R;
      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : 0;
        const ny = dist > 0.001 ? dy / dist : pad === topPaddle ? 1 : -1;
        puck.x = pad.x + nx * (minDist + 0.5);
        puck.y = pad.y + ny * (minDist + 0.5);
        const relVx = puck.vx - pad.vx;
        const relVy = puck.vy - pad.vy;
        const dot = relVx * nx + relVy * ny;
        if (dot < 0) {
          puck.vx -= 1.85 * dot * nx;
          puck.vy -= 1.85 * dot * ny;
        }
        puck.vx += pad.vx * 0.45;
        puck.vy += pad.vy * 0.45;
        const spd = Math.hypot(puck.vx, puck.vy);
        if (spd > 10.5) {
          puck.vx = (puck.vx / spd) * 10.5;
          puck.vy = (puck.vy / spd) * 10.5;
        }
      }
    };

    const tick = () => {
      // 平滑移动击球器
      const prevTopX = topPaddle.x;
      const prevTopY = topPaddle.y;
      topPaddle.x += (topPaddle.tx - topPaddle.x) * 0.42;
      topPaddle.y += (topPaddle.ty - topPaddle.y) * 0.42;
      topPaddle.vx = topPaddle.x - prevTopX;
      topPaddle.vy = topPaddle.y - prevTopY;

      const prevBotX = botPaddle.x;
      const prevBotY = botPaddle.y;
      botPaddle.x += (botPaddle.tx - botPaddle.x) * 0.42;
      botPaddle.y += (botPaddle.ty - botPaddle.y) * 0.42;
      botPaddle.vx = botPaddle.x - prevBotX;
      botPaddle.vy = botPaddle.y - prevBotY;

      puck.x += puck.vx;
      puck.y += puck.vy;
      puck.vx *= 0.992;
      puck.vy *= 0.992;

      // 左右反弹
      if (puck.x - PUCK_R < 8) {
        puck.x = 8 + PUCK_R;
        puck.vx = Math.abs(puck.vx) * 0.92;
      } else if (puck.x + PUCK_R > W - 8) {
        puck.x = W - 8 - PUCK_R;
        puck.vx = -Math.abs(puck.vx) * 0.92;
      }

      // 上下反弹与进球判定
      if (puck.y - PUCK_R < 8) {
        if (puck.x > GOAL_L && puck.x < GOAL_R) {
          scoreBot += 1;
          setScores({ top: scoreTop, bottom: scoreBot });
          if (scoreBot >= TARGET_GOALS && !finishedRef.current) {
            finishedRef.current = true;
            onFinishRef.current('bottom', scoreTop, scoreBot);
            return;
          }
          resetPuck('top');
        } else {
          puck.y = 8 + PUCK_R;
          puck.vy = Math.abs(puck.vy) * 0.92;
        }
      } else if (puck.y + PUCK_R > H - 8) {
        if (puck.x > GOAL_L && puck.x < GOAL_R) {
          scoreTop += 1;
          setScores({ top: scoreTop, bottom: scoreBot });
          if (scoreTop >= TARGET_GOALS && !finishedRef.current) {
            finishedRef.current = true;
            onFinishRef.current('top', scoreTop, scoreBot);
            return;
          }
          resetPuck('bottom');
        } else {
          puck.y = H - 8 - PUCK_R;
          puck.vy = -Math.abs(puck.vy) * 0.92;
        }
      }

      collidePaddle(topPaddle);
      collidePaddle(botPaddle);

      // 绘制木质冰球场
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#3b2419';
      ctx.fillRect(0, 0, W, H);

      // 边框
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, W - 12, H - 12);

      // 球门槽
      ctx.fillStyle = '#1c110c';
      ctx.fillRect(GOAL_L, 2, GOAL_W, 10);
      ctx.fillRect(GOAL_L, H - 12, GOAL_W, 10);

      // 中线与中圈
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.25)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(8, H / 2);
      ctx.lineTo(W - 8, H / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 42, 0, Math.PI * 2);
      ctx.stroke();

      // 上方击球器
      ctx.beginPath();
      ctx.arc(topPaddle.x, topPaddle.y, PADDLE_R, 0, Math.PI * 2);
      ctx.fillStyle = '#0f766e';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#99f6e4';
      ctx.stroke();

      // 下方击球器
      ctx.beginPath();
      ctx.arc(botPaddle.x, botPaddle.y, PADDLE_R, 0, Math.PI * 2);
      ctx.fillStyle = '#be123c';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fecdd3';
      ctx.stroke();

      // 冰球
      ctx.beginPath();
      ctx.arc(puck.x, puck.y, PUCK_R, 0, Math.PI * 2);
      ctx.fillStyle = '#fef3c7';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#f59e0b';
      ctx.stroke();

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', handleDown);
      canvas.removeEventListener('pointermove', handleMove);
      canvas.removeEventListener('pointerup', handleUp);
      canvas.removeEventListener('pointercancel', handleUp);
    };
  }, []);

  return (
    <div className="cyber-card rounded-3xl p-4 space-y-3">
      <div
        className="flex items-center justify-between text-xs"
        style={{ color: 'var(--text-primary)' }}
      >
        <span>
          {topName}（上方青色）{scores.top} : {scores.bottom}（下方绯红）{bottomName}
        </span>
        <span style={{ color: 'var(--text-muted)' }}>先得 3 球胜</span>
      </div>
      <div className="flex justify-center">
        <canvas
          ref={canvasRef}
          width={320}
          height={440}
          className="rounded-2xl max-w-full"
          style={{
            touchAction: 'none',
            width: '100%',
            maxWidth: '340px',
            aspectRatio: '320 / 440'
          }}
        />
      </div>
      <div className="text-xs text-center" style={{ color: 'var(--text-muted)' }}>
        双指分别在上下半场拖动木质击球器，将金色冰球撞入对方球门
      </div>
    </div>
  );
}

// ==================== 主视图 ====================
export function MicroDuelsView({ state, isAdmin, onAction, onRestart }: MicroDuelsViewProps) {
  const [busy, setBusy] = useState(false);
  const [disableTopRotate, setDisableTopRotate] = useState(false);
  const [editingNames, setEditingNames] = useState(false);
  const [topNameDraft, setTopNameDraft] = useState(state.seats.top.name);
  const [bottomNameDraft, setBottomNameDraft] = useState(state.seats.bottom.name);

  // 心跳 5.20s 本地计时器状态（支持单机双席独立计时 + 联机单席计时）
  const [hbStart, setHbStart] = useState<Record<MicroDuelsSeatId, number | null>>({
    top: null,
    bottom: null
  });
  const [hbElapsed, setHbElapsed] = useState<Record<MicroDuelsSeatId, number>>({
    top: 0,
    bottom: 0
  });
  const submittingSeatsRef = useRef<Record<MicroDuelsSeatId, boolean>>({
    top: false,
    bottom: false
  });

  // 反应对决本地亮灯状态
  const [reactionLit, setReactionLit] = useState(false);
  const reactionLitAtRef = useRef<number | null>(null);
  const [stareElapsedMs, setStareElapsedMs] = useState(0);
  const stareStartRef = useRef<number | null>(null);

  // 联机冰球瞄准角度与力度
  const [puckAngle, setPuckAngle] = useState(-90);
  const [puckPower, setPuckPower] = useState(0.75);

  const runAction = async (type: string, payload?: unknown) => {
    if (busy) return;
    setBusy(true);
    try {
      await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  // 回合变化时重置本地计时状态
  useEffect(() => {
    setHbStart({ top: null, bottom: null });
    setHbElapsed({ top: 0, bottom: 0 });
    submittingSeatsRef.current = { top: false, bottom: false };
    setReactionLit(false);
    reactionLitAtRef.current = null;
  }, [state.matchNumber, state.roundNumber, state.stage, state.currentMinigame]);

  // 心跳 5.20s 实时刷新（只在前 2 秒显示数字，之后隐藏）
  useEffect(() => {
    if (state.stage !== 'playing' || state.currentMinigame !== 'heartbeat') return;
    if (hbStart.top === null && hbStart.bottom === null) return;
    const id = window.setInterval(() => {
      const now = performance.now();
      setHbElapsed((prev) => ({
        top: hbStart.top !== null ? now - hbStart.top : prev.top,
        bottom: hbStart.bottom !== null ? now - hbStart.bottom : prev.bottom
      }));
    }, 30);
    return () => window.clearInterval(id);
  }, [state.stage, state.currentMinigame, hbStart.top, hbStart.bottom]);

  // 反应对决定时亮灯
  const reactionDelayMs = state.reaction?.delayMs ?? 0;
  useEffect(() => {
    if (state.stage !== 'playing' || state.currentMinigame !== 'reaction' || !reactionDelayMs) {
      return;
    }
    setReactionLit(false);
    reactionLitAtRef.current = null;
    const timer = window.setTimeout(() => {
      reactionLitAtRef.current = performance.now();
      setReactionLit(true);
    }, reactionDelayMs);
    return () => window.clearTimeout(timer);
  }, [state.matchNumber, state.stage, state.currentMinigame, state.roundNumber, reactionDelayMs]);

  // 凝视挑战实时计时
  useEffect(() => {
    if (state.stage !== 'playing' || state.currentMinigame !== 'stare') {
      stareStartRef.current = null;
      setStareElapsedMs(0);
      return;
    }
    stareStartRef.current = performance.now();
    setStareElapsedMs(0);
    const id = window.setInterval(() => {
      if (stareStartRef.current !== null) {
        setStareElapsedMs(performance.now() - stareStartRef.current);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [state.matchNumber, state.roundNumber, state.stage, state.currentMinigame]);

  // 联机冰球轮换时设置默认朝向对方球门的角度
  const puckActiveTurn = state.puck?.activeTurn ?? null;
  useEffect(() => {
    if (puckActiveTurn === 'bottom') {
      setPuckAngle(-90);
    } else if (puckActiveTurn === 'top') {
      setPuckAngle(90);
    }
  }, [puckActiveTurn, state.roundNumber]);

  const handleSaveNames = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const t = topNameDraft.trim();
      const b = bottomNameDraft.trim();
      if (t && t !== state.seats.top.name) {
        await onAction('rename-seat', { seat: 'top', name: t });
      }
      if (b && b !== state.seats.bottom.name) {
        await onAction('rename-seat', { seat: 'bottom', name: b });
      }
      setEditingNames(false);
    } finally {
      setBusy(false);
    }
  };

  const mySeat: MicroDuelsSeatId | null =
    state.viewerSeat === 'spectator' ? null : state.viewerSeat;
  const meta = MICRO_DUEL_MINIGAME_META[state.currentMinigame];

  const handleHeartbeatButton = (seat: MicroDuelsSeatId) => {
    if (!state.heartbeat || state.heartbeat.submitted[seat] || submittingSeatsRef.current[seat]) {
      return;
    }
    if (hbStart[seat] === null) {
      const now = performance.now();
      setHbStart((prev) => ({ ...prev, [seat]: now }));
      setHbElapsed((prev) => ({ ...prev, [seat]: 0 }));
    } else {
      const elapsed = Math.round(performance.now() - hbStart[seat]!);
      submittingSeatsRef.current[seat] = true;
      setHbStart((prev) => ({ ...prev, [seat]: null }));
      setHbElapsed((prev) => ({ ...prev, [seat]: elapsed }));
      void onAction('submit-heartbeat', { seat, elapsedMs: elapsed }).finally(() => {
        submittingSeatsRef.current[seat] = false;
      });
    }
  };

  const handleReactionTap = (seat: MicroDuelsSeatId) => {
    if (!state.reaction) return;
    if (state.playMode === 'split') {
      if (busy) return;
      if (!reactionLit || reactionLitAtRef.current === null) {
        const winner: MicroDuelsSeatId = seat === 'bottom' ? 'top' : 'bottom';
        void runAction('resolve-local-round', {
          winnerSeat: winner,
          summaryText: `${state.seats[seat].name} 提前抢跑犯规，${state.seats[winner].name} 直接胜出`
        });
      } else {
        const ms = Math.max(1, Math.round(performance.now() - reactionLitAtRef.current));
        void runAction('resolve-local-round', {
          winnerSeat: seat,
          summaryText: `${state.seats[seat].name} 以 ${ms}ms 率先拍亮木灯`
        });
      }
      return;
    }

    if (state.reaction.submitted[seat] || submittingSeatsRef.current[seat]) return;
    submittingSeatsRef.current[seat] = true;
    const payload =
      !reactionLit || reactionLitAtRef.current === null
        ? { seat, foul: true }
        : {
            seat,
            reactionMs: Math.max(1, Math.round(performance.now() - reactionLitAtRef.current)),
            foul: false
          };
    void onAction('submit-reaction', payload).finally(() => {
      submittingSeatsRef.current[seat] = false;
    });
  };

  const renderHeartbeatSeatBox = (seat: MicroDuelsSeatId) => {
    const submitted = state.heartbeat?.submitted[seat] ?? false;
    const revealedMs = state.heartbeat?.revealedValues[seat] ?? null;
    const running = hbStart[seat] !== null;
    const curMs = hbElapsed[seat];
    const hidden = running && curMs >= (state.heartbeat?.hideAfterMs ?? 2000);

    return (
      <div className="space-y-2.5 text-center">
        <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
          {state.seats[seat].avatar} {state.seats[seat].name}
        </div>
        <div
          className="text-2xl py-2 rounded-2xl border"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: running ? 'var(--accent-primary)' : 'var(--text-primary)'
          }}
        >
          {submitted
            ? revealedMs !== null
              ? `${(revealedMs / 1000).toFixed(2)}s`
              : '已锁定等待揭晓'
            : running
              ? hidden
                ? '?.??s（盲数中）'
                : `${(curMs / 1000).toFixed(2)}s`
              : '0.00s'}
        </div>
        <button
          type="button"
          disabled={submitted || (state.playMode === 'online' && mySeat !== seat)}
          onClick={() => handleHeartbeatButton(seat)}
          className="btn-primary w-full py-3 rounded-2xl text-sm inline-flex items-center justify-center gap-1.5"
        >
          <Heart className="w-4 h-4" />
          <span>{submitted ? '已停表' : running ? '就现在，点击停表' : '开始盲数 5.20 秒'}</span>
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 顶部大比分栏 */}
      <div className="cyber-card rounded-3xl p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex items-center gap-2 text-base"
            style={{ color: 'var(--text-primary)' }}
          >
            <Zap className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <span>桌面微操合集 · 第 {state.roundNumber} 小局</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="text-xs px-2.5 py-0.5 rounded-full"
              style={{
                background: 'color-mix(in srgb, var(--accent-secondary) 16%, transparent)',
                color: 'var(--accent-secondary)'
              }}
            >
              先胜 {state.config.targetWins} 局制胜
            </span>
            {state.playMode === 'split' && (
              <button
                type="button"
                onClick={() => {
                  setTopNameDraft(state.seats.top.name);
                  setBottomNameDraft(state.seats.bottom.name);
                  setEditingNames((v) => !v);
                }}
                className="btn-secondary text-xs px-2.5 py-1 rounded-lg"
              >
                改昵称
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {(['bottom', 'top'] as const).map((seat) => {
            const info = state.seats[seat];
            const isSelf = state.playMode === 'online' && mySeat === seat;
            return (
              <div
                key={seat}
                className="rounded-2xl px-3.5 py-2.5 border flex items-center justify-between"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <span className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                  {info.avatar} {info.name}
                  {isSelf ? '（你）' : ''}
                </span>
                <span className="text-lg" style={{ color: 'var(--accent-primary)' }}>
                  {state.wins[seat]} 胜
                </span>
              </div>
            );
          })}
        </div>

        {editingNames && state.playMode === 'split' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="text"
              value={bottomNameDraft}
              onChange={(e) => setBottomNameDraft(e.target.value)}
              maxLength={12}
              placeholder="下方昵称"
              className="cyber-input flex-1 min-w-[110px] rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={topNameDraft}
              onChange={(e) => setTopNameDraft(e.target.value)}
              maxLength={12}
              placeholder="上方昵称"
              className="cyber-input flex-1 min-w-[110px] rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveNames()}
              className="btn-primary text-xs px-3 py-2 rounded-xl"
            >
              保存
            </button>
          </div>
        )}
      </div>

      {/* 阶段 1：小局准备 */}
      {state.stage === 'ready' && (
        <div className="cyber-card-glow rounded-3xl p-5 space-y-4 text-center">
          <div className="text-4xl">{meta.emoji}</div>
          <div className="space-y-1">
            <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
              {meta.name}
            </div>
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {meta.rule}
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {(['heartbeat', 'reaction', 'territory', 'puck', 'stare'] as MicroDuelMiniGame[]).map(
              (gid) => {
                const item = MICRO_DUEL_MINIGAME_META[gid];
                const active = state.currentMinigame === gid;
                return (
                  <button
                    key={gid}
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction('switch-minigame', { minigame: gid })}
                    className="text-xs px-3 py-1.5 rounded-xl border transition-colors"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background: active
                        ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                        : 'var(--bg-elevated)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    {item.emoji} {item.name}
                  </button>
                );
              }
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction('start-round')}
              className="btn-primary px-6 py-3 rounded-2xl text-sm inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4" />
              <span>开始第 {state.roundNumber} 小局</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction('switch-minigame')}
              className="btn-secondary px-4 py-3 rounded-2xl text-sm inline-flex items-center gap-1.5"
            >
              <Shuffle className="w-4 h-4" />
              <span>换一个项目</span>
            </button>
          </div>
        </div>
      )}

      {/* 阶段 2：进行小游戏 */}
      {state.stage === 'playing' &&
        state.currentMinigame === 'heartbeat' &&
        state.heartbeat &&
        (state.playMode === 'split' ? (
          <SplitScreenLayout
            disableTopRotate={disableTopRotate}
            topHalf={renderHeartbeatSeatBox('top')}
            bottomHalf={renderHeartbeatSeatBox('bottom')}
            centerBar={
              <div
                className="flex items-center justify-between px-2 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>目标：盲数到 5.20 秒（2 秒后隐藏读数）</span>
                <button
                  type="button"
                  onClick={() => setDisableTopRotate((v) => !v)}
                  className="btn-secondary text-xs px-2 py-1 rounded-lg"
                >
                  {disableTopRotate ? '对向旋转' : '并排同看'}
                </button>
              </div>
            }
          />
        ) : (
          <div className="cyber-card rounded-3xl p-5 space-y-4">
            <div className="text-center space-y-1">
              <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                💓 心跳 5.20 秒（2 秒后自动隐藏读数）
              </div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                双方各自盲数停表后自动揭晓误差
              </div>
            </div>
            {mySeat ? (
              renderHeartbeatSeatBox(mySeat)
            ) : (
              <div className="text-sm text-center" style={{ color: 'var(--text-muted)' }}>
                观战中，等待双方完成 5.20 秒盲数
              </div>
            )}
          </div>
        ))}

      {state.stage === 'playing' &&
        state.currentMinigame === 'reaction' &&
        state.reaction &&
        (state.playMode === 'split' ? (
          <SplitScreenLayout
            disableTopRotate={disableTopRotate}
            topHalf={
              <button
                type="button"
                disabled={busy}
                onPointerDown={() => handleReactionTap('top')}
                className="w-full py-10 rounded-2xl text-base border transition-all"
                style={{
                  borderColor: reactionLit ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: reactionLit
                    ? 'color-mix(in srgb, var(--accent-primary) 26%, var(--bg-elevated))'
                    : 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
              >
                {reactionLit ? '⚡ 亮灯了，立刻点击' : `${state.seats.top.name} 准备，亮灯前别按`}
              </button>
            }
            bottomHalf={
              <button
                type="button"
                disabled={busy}
                onPointerDown={() => handleReactionTap('bottom')}
                className="w-full py-10 rounded-2xl text-base border transition-all"
                style={{
                  borderColor: reactionLit ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: reactionLit
                    ? 'color-mix(in srgb, var(--accent-primary) 26%, var(--bg-elevated))'
                    : 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
              >
                {reactionLit
                  ? '⚡ 亮灯了，立刻点击'
                  : `${state.seats.bottom.name} 准备，亮灯前别按`}
              </button>
            }
            centerBar={
              <div className="flex items-center justify-center py-1">
                <div
                  className="px-4 py-1.5 rounded-full text-xs transition-all"
                  style={{
                    background: reactionLit ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                    color: reactionLit ? '#fffbeb' : 'var(--text-muted)'
                  }}
                >
                  {reactionLit ? '✨ 琥珀木灯已亮起' : '🕯️ 等待木灯随机亮起'}
                </div>
              </div>
            }
          />
        ) : (
          <div className="cyber-card rounded-3xl p-5 space-y-4 text-center">
            <div className="text-base" style={{ color: 'var(--text-primary)' }}>
              ⚡ 木灯反应对决
            </div>
            <div
              className="mx-auto w-24 h-24 rounded-full flex items-center justify-center text-3xl border-2 transition-all"
              style={{
                borderColor: reactionLit ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: reactionLit
                  ? 'color-mix(in srgb, var(--accent-primary) 30%, var(--bg-elevated))'
                  : 'var(--bg-elevated)'
              }}
            >
              {reactionLit ? '⚡' : '🕯️'}
            </div>
            {mySeat ? (
              <button
                type="button"
                disabled={busy || state.reaction.submitted[mySeat]}
                onPointerDown={() => handleReactionTap(mySeat)}
                className="btn-primary w-full py-5 rounded-2xl text-base"
              >
                {state.reaction.submitted[mySeat]
                  ? '已提交反应成绩，等待对方'
                  : reactionLit
                    ? '亮灯了，立刻抢点'
                    : '等待亮灯（提前按会判抢跑）'}
              </button>
            ) : (
              <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                观战中，等待双方抢点
              </div>
            )}
          </div>
        ))}

      {state.stage === 'playing' && state.currentMinigame === 'territory' && state.territory && (
        <div className="cyber-card rounded-3xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span style={{ color: 'var(--text-primary)' }}>
              当前轮到：{state.seats[state.territory.activeTurn].avatar}{' '}
              {state.seats[state.territory.activeTurn].name}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {state.seats.bottom.name} {state.territory.scores.bottom} 分（
              {state.territory.lines.bottom} 连线）vs {state.seats.top.name}{' '}
              {state.territory.scores.top} 分（{state.territory.lines.top} 连线）
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 max-w-sm mx-auto">
            {state.territory.cells.map((owner, idx) => {
              const isGold = GOLD_CELLS.has(idx);
              const canClick =
                !busy &&
                owner === null &&
                (state.playMode === 'split' || mySeat === state.territory?.activeTurn);
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!canClick}
                  onClick={() =>
                    void runAction('claim-cell', {
                      seat: state.territory?.activeTurn,
                      index: idx
                    })
                  }
                  className="aspect-square rounded-2xl border flex flex-col items-center justify-center transition-all text-sm"
                  style={{
                    borderColor:
                      owner === 'bottom'
                        ? 'var(--accent-primary)'
                        : owner === 'top'
                          ? 'var(--accent-secondary)'
                          : isGold
                            ? 'color-mix(in srgb, var(--accent-primary) 45%, var(--border-subtle))'
                            : 'var(--border-subtle)',
                    background:
                      owner === 'bottom'
                        ? 'color-mix(in srgb, var(--accent-primary) 24%, var(--bg-elevated))'
                        : owner === 'top'
                          ? 'color-mix(in srgb, var(--accent-secondary) 24%, var(--bg-elevated))'
                          : isGold
                            ? 'color-mix(in srgb, var(--accent-primary) 8%, var(--bg-elevated))'
                            : 'var(--bg-elevated)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {owner ? (
                    <span className="text-xl">{state.seats[owner].avatar}</span>
                  ) : (
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {isGold ? '★ 2分' : '1分'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="text-xs text-center" style={{ color: 'var(--text-muted)' }}>
            中央 4 格金色心动格值 2 分，任意横/纵/斜 3 连线额外 +2 分
          </div>
        </div>
      )}

      {state.stage === 'playing' && state.currentMinigame === 'stare' && state.stare && (
        <div className="cyber-card-glow rounded-3xl p-5 space-y-5 text-center">
          <div className="space-y-1">
            <div className="text-xs tracking-wider" style={{ color: 'var(--accent-gold)' }}>
              近距离凝视挑战 · 谁先眨眼或笑场谁认输
            </div>
            <div
              className="font-mono text-4xl tabular-nums"
              style={{ color: 'var(--accent-primary)' }}
            >
              {(stareElapsedMs / 1000).toFixed(1)}s
            </div>
          </div>

          <div
            className="rounded-2xl border px-4 py-3 text-sm leading-relaxed"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-gold) 36%, var(--border-subtle))',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)'
            }}
          >
            {
              state.stare.teasePrompts[
                Math.floor(stareElapsedMs / 6000) % Math.max(1, state.stare.teasePrompts.length)
              ]
            }
          </div>

          {state.playMode === 'split' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['top', 'bottom'] as MicroDuelsSeatId[]).map((seat) => (
                <button
                  key={seat}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction('submit-stare-blink', {
                      seat,
                      elapsedMs: Math.round(stareElapsedMs)
                    })
                  }
                  className="rounded-2xl border px-4 py-4 text-sm transition active:scale-98 disabled:opacity-50"
                  style={{
                    borderColor: 'var(--border-strong)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {state.seats[seat].avatar} {state.seats[seat].name}：我先破防认输
                </button>
              ))}
            </div>
          ) : mySeat ? (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction('submit-stare-blink', {
                  seat: mySeat,
                  elapsedMs: Math.round(stareElapsedMs)
                })
              }
              className="w-full rounded-2xl border px-5 py-4 text-base transition active:scale-98 disabled:opacity-50"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))',
                color: 'var(--accent-primary)'
              }}
            >
              我先眨眼 / 笑场了（认输）
            </button>
          ) : (
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              观战中，等待双方凝视对决分出胜负…
            </p>
          )}
        </div>
      )}

      {state.stage === 'playing' &&
        state.currentMinigame === 'puck' &&
        state.puck &&
        (state.playMode === 'split' ? (
          <LocalPuckArena
            topName={state.seats.top.name}
            bottomName={state.seats.bottom.name}
            onFinish={(winner, topGoals, bottomGoals) => {
              void runAction('resolve-local-round', {
                winnerSeat: winner,
                summaryText: `实时冰球 ${state.seats.bottom.name} ${bottomGoals} : ${topGoals} ${state.seats.top.name}`
              });
            }}
          />
        ) : (
          <div className="cyber-card rounded-3xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span style={{ color: 'var(--text-primary)' }}>
                回合制弹射冰球 · {state.seats.bottom.name} {state.puck.scores.bottom} :{' '}
                {state.puck.scores.top} {state.seats.top.name}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                剩余 {Math.max(0, state.puck.maxShots - state.puck.shotsTaken)} 杆 · 先入{' '}
                {state.puck.targetGoals} 球胜
              </span>
            </div>

            {/* SVG 联机冰球台 */}
            <div className="flex justify-center">
              <svg
                viewBox="0 0 100 140"
                className="w-full max-w-[260px] rounded-2xl border"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: '#3b2419'
                }}
              >
                {/* 上方球门（bottom 进攻目标） */}
                <rect
                  x="28"
                  y="0"
                  width="44"
                  height="5"
                  fill="#1c110c"
                  stroke="#f59e0b"
                  strokeWidth="1"
                />
                {/* 下方球门（top 进攻目标） */}
                <rect
                  x="28"
                  y="135"
                  width="44"
                  height="5"
                  fill="#1c110c"
                  stroke="#14b8a6"
                  strokeWidth="1"
                />
                {/* 中线 */}
                <line
                  x1="4"
                  y1="70"
                  x2="96"
                  y2="70"
                  stroke="#fde68a"
                  strokeOpacity="0.25"
                  strokeDasharray="3 3"
                />
                <circle cx="50" cy="70" r="14" fill="none" stroke="#fde68a" strokeOpacity="0.25" />

                {/* 上一次弹射轨迹 */}
                {state.puck.lastTrail.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#fbbf24"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                    strokeDasharray="2 2"
                    points={state.puck.lastTrail.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                )}

                {/* 瞄准指示线（仅当前操作方可见） */}
                {mySeat === state.puck.activeTurn && (
                  <line
                    x1={state.puck.ballX}
                    y1={state.puck.ballY}
                    x2={
                      state.puck.ballX +
                      Math.cos((puckAngle * Math.PI) / 180) * (14 + puckPower * 22)
                    }
                    y2={
                      state.puck.ballY +
                      Math.sin((puckAngle * Math.PI) / 180) * (14 + puckPower * 22)
                    }
                    stroke="#fef3c7"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                )}

                {/* 冰球 */}
                <circle
                  cx={state.puck.ballX}
                  cy={state.puck.ballY}
                  r="5.5"
                  fill="#fef3c7"
                  stroke="#f59e0b"
                  strokeWidth="1.5"
                />
              </svg>
            </div>

            {mySeat === state.puck.activeTurn ? (
              <div className="space-y-2.5 max-w-sm mx-auto">
                <div className="text-xs text-center" style={{ color: 'var(--accent-primary)' }}>
                  轮到你弹射，目标：{mySeat === 'bottom' ? '上方金色球门' : '下方青色球门'}
                </div>
                <label className="block space-y-1">
                  <div
                    className="flex justify-between text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>弹射方向</span>
                    <span>{puckAngle}°</span>
                  </div>
                  <input
                    type="range"
                    min={mySeat === 'bottom' ? -165 : 15}
                    max={mySeat === 'bottom' ? -15 : 165}
                    value={puckAngle}
                    onChange={(e) => setPuckAngle(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <div
                    className="flex justify-between text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>弹射力度</span>
                    <span>{Math.round(puckPower * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1}
                    step={0.05}
                    value={puckPower}
                    onChange={(e) => setPuckPower(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction('flick-puck', { angleDeg: puckAngle, power: puckPower })
                  }
                  className="btn-primary w-full py-2.5 rounded-xl text-sm"
                >
                  发力弹射冰球
                </button>
              </div>
            ) : (
              <div className="text-xs text-center" style={{ color: 'var(--text-muted)' }}>
                等待 {state.seats[state.puck.activeTurn].name} 瞄准并弹射冰球
              </div>
            )}
          </div>
        ))}

      {/* 阶段 3：小局结算 */}
      {state.stage === 'round-result' && (
        <div className="cyber-card-glow rounded-3xl p-5 text-center space-y-3">
          <div className="text-base" style={{ color: 'var(--text-primary)' }}>
            {state.lastRoundWinner === 'draw'
              ? `第 ${state.roundNumber} 小局打平`
              : state.lastRoundWinner
                ? `${state.seats[state.lastRoundWinner].avatar} ${state.seats[state.lastRoundWinner].name} 赢下第 ${state.roundNumber} 小局`
                : '本小局结束'}
          </div>
          <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {state.lastRoundSummary}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('next-round')}
            className="btn-primary px-6 py-2.5 rounded-2xl text-sm inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            <span>进入下一小局</span>
          </button>
        </div>
      )}

      {/* 阶段 4：输家抽取夸夸 / 小惩罚卡 */}
      {state.stage === 'penalty' && state.matchWinner && state.penaltyLoser && (
        <div className="cyber-card-glow rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex items-center gap-2 text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              <Trophy className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
              <span>
                {state.seats[state.matchWinner].avatar} {state.seats[state.matchWinner].name}{' '}
                赢得本场对决
              </span>
            </div>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              请 {state.seats[state.penaltyLoser].name} 兑现卡片
            </span>
          </div>

          {state.penaltyCard && (
            <div
              className="rounded-2xl p-5 border space-y-2 text-center"
              style={{
                borderColor: 'color-mix(in srgb, var(--accent-primary) 50%, var(--border-subtle))',
                background:
                  'linear-gradient(180deg, color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated)) 0%, var(--bg-elevated) 100%)'
              }}
            >
              <div
                className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full"
                style={{
                  background: 'color-mix(in srgb, var(--accent-primary) 18%, transparent)',
                  color: 'var(--accent-primary)'
                }}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>
                  {state.penaltyCard.tone === 'sweet'
                    ? '心动夸夸卡'
                    : state.penaltyCard.tone === 'flirt'
                      ? '暧昧挑逗卡'
                      : state.penaltyCard.tone === 'intimate'
                        ? '深夜亲密卡'
                        : '搞怪小惩罚卡'}
                </span>
              </div>
              <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
                {state.penaltyCard.title}
              </div>
              <div className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {state.penaltyCard.prompt}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || state.penaltyRerollsLeft <= 0}
              onClick={() => void runAction('reroll-penalty')}
              className="btn-secondary flex-1 min-w-[130px] py-2.5 px-4 rounded-xl text-sm inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              <span>换一张（剩 {state.penaltyRerollsLeft} 次）</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction('complete-penalty')}
              className="btn-primary flex-1 min-w-[140px] py-2.5 px-4 rounded-xl text-sm inline-flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>已兑现，完成本场</span>
            </button>
          </div>
        </div>
      )}

      {/* 阶段 5：全场结束回顾 */}
      {state.stage === 'finished' && state.matchWinner && (
        <div className="cyber-card-glow rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-lg" style={{ color: 'var(--text-primary)' }}>
            <Trophy className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
            <span>
              本场冠军：{state.seats[state.matchWinner].avatar}{' '}
              {state.seats[state.matchWinner].name}
            </span>
          </div>
          {state.penaltyCard && (
            <div
              className="rounded-2xl p-3.5 border text-xs space-y-1"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-muted)'
              }}
            >
              <div style={{ color: 'var(--text-primary)' }}>
                已兑现卡片：{state.penaltyCard.title}
              </div>
              <div>{state.penaltyCard.prompt}</div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {isAdmin ? (
              <button
                type="button"
                disabled={busy}
                onClick={onRestart}
                className="btn-primary flex-1 min-w-[140px] py-2.5 px-4 rounded-xl text-sm"
              >
                再来一场三局两胜
              </button>
            ) : (
              <div className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
                等待房主开启下一场对决
              </div>
            )}
          </div>
        </div>
      )}

      {/* 小局战绩列表 */}
      {state.history.length > 0 && (
        <div className="cyber-card rounded-2xl p-3.5 space-y-1.5">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            本场小局回顾
          </div>
          <div className="space-y-1">
            {state.history.map((item) => (
              <div
                key={item.roundNumber}
                className="text-xs flex items-center justify-between gap-2"
              >
                <span style={{ color: 'var(--text-primary)' }}>
                  第 {item.roundNumber} 局 · {MICRO_DUEL_MINIGAME_META[item.minigame].emoji}{' '}
                  {MICRO_DUEL_MINIGAME_META[item.minigame].name}
                </span>
                <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                  {item.summaryText}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
