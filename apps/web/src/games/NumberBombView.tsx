import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bomb,
  Flame,
  Minus,
  Plus,
  RotateCw,
  SkipForward,
  Sparkles
} from 'lucide-react';
import { motion } from 'motion/react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type { NumberBombClientState } from '@xigames/games';

interface NumberBombViewProps {
  state: NumberBombClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

export function NumberBombView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: NumberBombViewProps) {
  const [inputVal, setInputVal] = useState(() =>
    String(Math.floor((state.minBound + state.maxBound) / 2))
  );
  const [submitting, setSubmitting] = useState(false);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const totalSpan = Math.max(1, state.initialMax - state.initialMin + 1);
  const ratio = Math.min(1, Math.max(0, state.remainingCount / totalSpan));

  useEffect(() => {
    const mid = Math.floor((state.minBound + state.maxBound) / 2);
    setInputVal(String(mid));
  }, [state.minBound, state.maxBound]);

  const currentTurnPlayer = state.currentTurnPlayerId
    ? playerMap.get(state.currentTurnPlayerId)
    : undefined;
  const loserPlayer = state.loserPlayerId ? playerMap.get(state.loserPlayerId) : undefined;

  const parsedNum = Number(inputVal);
  const isValidInput =
    Number.isInteger(parsedNum) && parsedNum >= state.minBound && parsedNum <= state.maxBound;

  const progressColor =
    ratio > 0.45
      ? 'var(--accent-primary)'
      : ratio > 0.18
        ? 'var(--accent-gold)'
        : 'var(--accent-danger)';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidInput || submitting || !state.isMyTurn) return;
    setSubmitting(true);
    try {
      await onAction('guess', { value: parsedNum });
    } finally {
      setSubmitting(false);
    }
  };

  const quickMid = Math.floor((state.minBound + state.maxBound) / 2);

  return (
    <div className="space-y-4 short-landscape:space-y-3">
      <div
        className={
          state.stage === 'playing'
            ? 'grid grid-cols-1 gap-4 short-landscape:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] short-landscape:gap-3 short-landscape:items-start'
            : ''
        }
      >
        {/* 核心安全区间展示卡 */}
        <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4 short-landscape:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2">
              <Bomb
                className="h-4 w-4"
                style={{
                  color:
                    state.stage === 'exploded' ? 'var(--accent-danger)' : 'var(--accent-primary)'
                }}
              />
              <span className="text-base">
                {state.stage === 'exploded' ? '炸弹已引爆' : '当前安全区间'}
              </span>
            </div>
            <span
              className="rounded-full border px-2.5 py-0.5 font-mono text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              初始 1 - {state.initialMax}
            </span>
          </div>

          {state.stage === 'playing' ? (
            <>
              <div
                className="flex flex-col items-center justify-center rounded-2xl border py-5 px-4 text-center"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <div className="flex items-baseline justify-center gap-3 font-mono text-4xl xs:text-5xl tracking-tight">
                  <span style={{ color: 'var(--accent-primary)' }}>{state.minBound}</span>
                  <span className="text-xl" style={{ color: 'var(--text-muted)' }}>
                    ~
                  </span>
                  <span style={{ color: 'var(--accent-primary)' }}>{state.maxBound}</span>
                </div>

                <div className="mt-3 w-full max-w-xs space-y-1.5">
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ background: 'var(--bg-input)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(4, Math.round(ratio * 100))}%`,
                        background: progressColor
                      }}
                    />
                  </div>
                  <div
                    className="flex items-center justify-between text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>剩余候选：{state.remainingCount} 个数</span>
                    <span>{Math.round(ratio * 100)}% 空间</span>
                  </div>
                </div>

                {state.remainingCount === 1 && (
                  <div
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs animate-pulse"
                    style={{
                      background: 'color-mix(in srgb, var(--accent-danger) 18%, transparent)',
                      color: 'var(--accent-danger)'
                    }}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>只剩唯一数字，一触即爆</span>
                  </div>
                )}
              </div>

              {/* 本局惩罚预告 */}
              <div
                className="flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-sm"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <Flame
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--accent-gold)' }}
                />
                <div className="min-w-0">
                  <span style={{ color: 'var(--text-muted)' }}>本局踩雷惩罚：</span>
                  <span>{state.punishment}</span>
                </div>
              </div>
            </>
          ) : (
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="rounded-2xl border p-5 text-center space-y-3"
              style={{
                borderColor: 'var(--accent-danger)',
                background: 'color-mix(in srgb, var(--accent-danger) 12%, var(--bg-elevated))'
              }}
            >
              <div
                className="text-xs uppercase tracking-widest"
                style={{ color: 'var(--accent-danger)' }}
              >
                BOOM · 炸弹数字揭晓
              </div>
              <div className="font-mono text-5xl" style={{ color: 'var(--accent-gold)' }}>
                {state.revealedBomb}
              </div>
              <div className="text-base">
                {loserPlayer ? `${loserPlayer.avatar} ${loserPlayer.name}` : '倒霉玩家'} 精准踩雷
              </div>
              <div
                className="mx-auto max-w-sm rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                <span style={{ color: 'var(--text-muted)' }}>接受小惩罚：</span>
                <strong style={{ color: 'var(--accent-gold)' }}>{state.punishment}</strong>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl px-5 py-2.5 text-sm transition active:scale-98"
                  style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>再来一局</span>
                </button>
              )}
            </motion.div>
          )}
        </section>

        {/* 轮流顺位与报数面板 */}
        {state.stage === 'playing' && (
          <section className="cyber-card rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4 short-landscape:space-y-3">
            {state.strictTurnOrder ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span style={{ color: 'var(--text-muted)' }}>
                    当前报数：
                    <strong className="ml-1" style={{ color: 'var(--text-primary)' }}>
                      {currentTurnPlayer
                        ? `${currentTurnPlayer.avatar} ${currentTurnPlayer.name}`
                        : '待定'}
                    </strong>
                    {state.currentTurnPlayerId === selfPlayerId && (
                      <span className="ml-1.5" style={{ color: 'var(--accent-primary)' }}>
                        （轮到你）
                      </span>
                    )}
                  </span>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void onAction('skip-turn')}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      <span>跳过当前玩家</span>
                    </button>
                  )}
                </div>

                <div className="flex gap-1.5 overflow-x-auto pb-1 thin-scrollbar">
                  {state.turnOrder.map((pid) => {
                    const p = playerMap.get(pid);
                    if (!p) return null;
                    const active = pid === state.currentTurnPlayerId;
                    return (
                      <div
                        key={pid}
                        className="flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
                        style={{
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          background: active
                            ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                            : 'var(--bg-elevated)',
                          color: active ? 'var(--accent-primary)' : 'var(--text-muted)'
                        }}
                      >
                        <span>{p.avatar}</span>
                        <span>{p.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div
                className="flex items-center gap-1.5 text-xs"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>自由抢答模式：任意成员随时输入数字报数</span>
              </div>
            )}

            {state.isMyTurn ? (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="减 1"
                    disabled={submitting || (isValidInput && parsedNum <= state.minBound)}
                    onClick={() => {
                      const base = isValidInput ? parsedNum : quickMid;
                      setInputVal(String(Math.max(state.minBound, base - 1)));
                    }}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition active:scale-95 disabled:opacity-40"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={state.minBound}
                    max={state.maxBound}
                    step={1}
                    value={inputVal}
                    onChange={(e) => setInputVal(e.target.value)}
                    className="cyber-input min-h-12 min-w-0 flex-1 rounded-2xl px-3 py-2.5 text-center font-mono text-xl"
                  />
                  <button
                    type="button"
                    aria-label="加 1"
                    disabled={submitting || (isValidInput && parsedNum >= state.maxBound)}
                    onClick={() => {
                      const base = isValidInput ? parsedNum : quickMid;
                      setInputVal(String(Math.min(state.maxBound, base + 1)));
                    }}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition active:scale-95 disabled:opacity-40"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <input
                  type="range"
                  min={state.minBound}
                  max={state.maxBound}
                  step={1}
                  value={isValidInput ? parsedNum : quickMid}
                  onChange={(e) => setInputVal(e.target.value)}
                  className="cyber-range"
                />

                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { label: `下限 ${state.minBound}`, val: state.minBound },
                    { label: `中位 ${quickMid}`, val: quickMid },
                    { label: `上限 ${state.maxBound}`, val: state.maxBound }
                  ].map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => setInputVal(String(q.val))}
                      className="min-h-10 rounded-xl border py-2 font-mono transition active:scale-95"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={!isValidInput || submitting}
                  className="min-h-12 w-full rounded-2xl px-5 py-3 text-base transition active:scale-98 disabled:opacity-45"
                  style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                >
                  {submitting ? '提交中' : '报数'}
                </button>
              </form>
            ) : (
              <div
                className="rounded-2xl border border-dashed py-4 text-center text-sm"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                等待 {currentTurnPlayer?.name ?? '当前玩家'} 报数中…
              </div>
            )}
          </section>
        )}
      </div>

      {/* 历史报数记录 */}
      {state.history.length > 0 && (
        <section className="cyber-card rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-2.5">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            报数记录 ({state.history.length})
          </div>
          <div className="space-y-1.5 max-h-56 short-landscape:max-h-40 overflow-y-auto thin-scrollbar pr-1">
            {[...state.history].reverse().map((item) => {
              const p = playerMap.get(item.playerId);
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span>{p?.avatar ?? '🎲'}</span>
                    <span className="truncate">{p?.name ?? '玩家'}</span>
                    <span
                      className="font-mono text-base"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {item.guess}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.result === 'boom' ? (
                      <span
                        className="inline-flex items-center gap-1"
                        style={{ color: 'var(--accent-danger)' }}
                      >
                        <Bomb className="h-3.5 w-3.5" />
                        引爆
                      </span>
                    ) : item.result === 'too-low' ? (
                      <span
                        className="inline-flex items-center gap-0.5"
                        style={{ color: 'var(--accent-gold)' }}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                        偏小（{item.minAfter}~{item.maxAfter}）
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-0.5"
                        style={{ color: 'var(--accent-secondary)' }}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                        偏大（{item.minAfter}~{item.maxAfter}）
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
