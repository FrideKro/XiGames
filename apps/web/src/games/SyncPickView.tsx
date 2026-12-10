import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  Heart,
  Lock,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Smartphone,
  Undo2,
  Users
} from 'lucide-react';
import type { SyncPickClientState, SyncPickOptionKey, SyncPickSeat } from '@xigames/games';
import type { RoomPublicSnapshot } from '@xigames/shared';
import { SplitScreenLayout } from '../components/SplitScreenLayout';

interface SyncPickViewProps {
  state: SyncPickClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

interface SeatDraft {
  pick: SyncPickOptionKey | null;
  guessPartner: SyncPickOptionKey | null;
}

const EMPTY_DRAFT: SeatDraft = { pick: null, guessPartner: null };

function OptionCardButton({
  tag,
  text,
  selected,
  disabled,
  tone = 'primary',
  compact = false,
  onClick
}: {
  tag: 'A' | 'B';
  text: string;
  selected: boolean;
  disabled?: boolean;
  tone?: 'primary' | 'secondary';
  compact?: boolean;
  onClick: () => void;
}) {
  const accentVar = tone === 'primary' ? 'var(--accent-primary)' : 'var(--accent-secondary)';
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full rounded-2xl border text-left transition-all active:scale-[0.98] disabled:opacity-50 ${
        compact ? 'px-3.5 py-3' : 'px-4 py-3.5'
      }`}
      style={{
        borderColor: selected ? accentVar : 'var(--border-subtle)',
        background: selected
          ? `color-mix(in srgb, ${accentVar} 14%, var(--bg-surface))`
          : 'var(--bg-elevated)',
        boxShadow: selected ? `0 0 0 1px ${accentVar}` : 'none'
      }}
    >
      <div className="flex items-start gap-2.5">
        <span
          className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs"
          style={{
            background: selected ? accentVar : 'var(--bg-surface)',
            color: selected ? '#fff' : 'var(--text-muted)',
            border: selected ? 'none' : '1px solid var(--border-subtle)'
          }}
        >
          {tag}
        </span>
        <span
          className={`${compact ? 'text-sm' : 'text-base'} leading-snug`}
          style={{ color: 'var(--text-primary)' }}
        >
          {text}
        </span>
      </div>
    </button>
  );
}

export function SyncPickView({ state, isAdmin, onAction, onRestart }: SyncPickViewProps) {
  const [busy, setBusy] = useState(false);
  const [disableTopRotate, setDisableTopRotate] = useState(false);
  const [editingSeat, setEditingSeat] = useState<'top' | 'bottom' | null>(null);
  const [seatNameInput, setSeatNameInput] = useState('');

  // 本地草稿：联机模式用 onlineDraft，单机分屏模式分 top/bottom 独立草稿
  const [onlineDraft, setOnlineDraft] = useState<SeatDraft>(EMPTY_DRAFT);
  const [splitDrafts, setSplitDrafts] = useState<Record<'top' | 'bottom', SeatDraft>>({
    top: EMPTY_DRAFT,
    bottom: EMPTY_DRAFT
  });

  // 翻牌倒计时动效（进入 reveal 后短暂展示 3-2-1 翻牌过渡，避免客户端/服务端轻度时钟偏差跳过动画）
  const [flipCountdown, setFlipCountdown] = useState<number>(0);
  const animatedRevealKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setOnlineDraft(EMPTY_DRAFT);
    setSplitDrafts({ top: EMPTY_DRAFT, bottom: EMPTY_DRAFT });
  }, [state.currentRound, state.currentQuestion.prompt]);

  useEffect(() => {
    if (state.stage !== 'reveal' || !state.revealStartedAt) {
      setFlipCountdown(0);
      return;
    }
    const revealKey = `${state.currentRound}-${state.revealStartedAt}`;
    if (animatedRevealKeyRef.current === revealKey) {
      return;
    }
    animatedRevealKeyRef.current = revealKey;

    const elapsed = Date.now() - state.revealStartedAt;
    if (elapsed >= 8000) {
      setFlipCountdown(0);
      return;
    }
    setFlipCountdown(3);
    const t1 = window.setTimeout(() => setFlipCountdown(2), 320);
    const t2 = window.setTimeout(() => setFlipCountdown(1), 640);
    const t3 = window.setTimeout(() => setFlipCountdown(0), 960);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [state.stage, state.revealStartedAt, state.currentRound]);

  const topSeat = state.seats[0];
  const bottomSeat = state.seats[1];
  const isGuessMode = state.currentRoundMode === 'guess';
  const topLocked = state.lockedSeatIds.includes('top');
  const bottomLocked = state.lockedSeatIds.includes('bottom');

  const runAction = async (type: string, payload?: unknown) => {
    if (busy) return;
    setBusy(true);
    try {
      await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  const handleRenameSubmit = async (seatId: 'top' | 'bottom') => {
    const trimmed = seatNameInput.trim();
    if (!trimmed) {
      setEditingSeat(null);
      return;
    }
    await runAction('rename-seat', { seatId, name: trimmed });
    setEditingSeat(null);
    setSeatNameInput('');
  };

  // ==================== 结算阶段 ====================
  if (state.stage === 'finished') {
    const matchedCount = state.history.filter((h) => h.matched).length;
    const report = state.aiReport;

    return (
      <div className="space-y-4">
        {/* 默契总评主卡片 */}
        <section className="cyber-card cyber-card-glow rounded-3xl p-5 text-center space-y-4">
          <div
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))',
              color: 'var(--accent-primary)'
            }}
          >
            <Heart className="h-3.5 w-3.5" />
            <span>灵魂同步 · 默契结算</span>
          </div>

          <div className="space-y-1">
            <div className="text-4xl tracking-tight" style={{ color: 'var(--accent-primary)' }}>
              {state.syncRate}%
            </div>
            <p className="text-base" style={{ color: 'var(--text-primary)' }}>
              {report.relationTag || '默契测试完成'}
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {topSeat.avatar} {topSeat.name} × {bottomSeat.avatar} {bottomSeat.name} · 共{' '}
              {state.history.length} 题 · 同频 {matchedCount} 题 · 最高连击 {state.bestStreak}
            </p>
          </div>

          {/* 进度条 */}
          <div
            className="mx-auto h-2.5 w-full max-w-sm overflow-hidden rounded-full"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${Math.max(6, state.syncRate)}%`,
                background:
                  'linear-gradient(90deg, var(--accent-primary) 0%, var(--accent-secondary) 100%)'
              }}
            />
          </div>

          {/* 双人得分概览 */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            {[topSeat, bottomSeat].map((seat) => (
              <div
                key={seat.seatId}
                className="rounded-2xl border p-3"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {seat.avatar} {seat.name}
                </div>
                <div className="mt-1 text-lg" style={{ color: 'var(--text-primary)' }}>
                  {state.seatScores[seat.seatId]} 分
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* AI 今日默契小报告 */}
        {state.enableAiReport && (
          <section className="cyber-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex items-center gap-2 text-sm"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Sparkles className="h-4 w-4" />
                <span>今日默契小报告</span>
              </div>
              {report.origin && (
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
                >
                  {report.origin === 'ai' ? 'AI 专属点评' : '默契分析'}
                </span>
              )}
            </div>

            {report.status === 'loading' ? (
              <div className="space-y-2 py-2 animate-pulse">
                <div
                  className="h-3.5 w-3/4 rounded-full"
                  style={{ background: 'var(--bg-elevated)' }}
                />
                <div
                  className="h-3.5 w-full rounded-full"
                  style={{ background: 'var(--bg-elevated)' }}
                />
                <p className="text-xs pt-1" style={{ color: 'var(--text-muted)' }}>
                  正在根据你们的作答生成专属默契小报告...
                </p>
              </div>
            ) : report.status === 'ready' ? (
              <div className="space-y-2.5">
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                  {report.summary}
                </p>
                {report.highlight && (
                  <div
                    className="rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed"
                    style={{
                      borderColor:
                        'color-mix(in srgb, var(--accent-primary) 28%, var(--border-subtle))',
                      background:
                        'color-mix(in srgb, var(--accent-primary) 8%, var(--bg-elevated))',
                      color: 'var(--text-primary)'
                    }}
                  >
                    {report.highlight}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                本局已记录全部作答，不妨挑几道反差题继续聊下去
              </p>
            )}
          </section>
        )}

        {/* 逐轮回顾 */}
        <section className="cyber-card rounded-3xl p-5 space-y-3">
          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            本局默契回顾
          </div>
          <div className="space-y-2.5">
            {state.history.map((item) => {
              const topAns = item.picks.top === 'A' ? item.question.optionA : item.question.optionB;
              const bottomAns =
                item.picks.bottom === 'A' ? item.question.optionA : item.question.optionB;
              return (
                <div
                  key={item.round}
                  className="rounded-2xl border p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm leading-snug" style={{ color: 'var(--text-primary)' }}>
                      第 {item.round} 题 · {item.question.prompt}
                    </div>
                    <span
                      className="shrink-0 rounded-full px-2.5 py-0.5 text-xs"
                      style={{
                        background: item.matched
                          ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-surface))'
                          : 'var(--bg-surface)',
                        color: item.matched ? 'var(--accent-primary)' : 'var(--text-muted)'
                      }}
                    >
                      {item.roundMode === 'guess'
                        ? `+${item.roundScore} 分`
                        : item.matched
                          ? '灵魂同频'
                          : '反差火花'}
                    </span>
                  </div>
                  <div
                    className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <div>
                      {topSeat.name}：{item.picks.top}. {topAns}
                    </div>
                    <div>
                      {bottomSeat.name}：{item.picks.bottom}. {bottomAns}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {isAdmin && (
          <button
            type="button"
            onClick={onRestart}
            className="w-full rounded-2xl py-3.5 text-sm transition-opacity active:opacity-85"
            style={{ background: 'var(--accent-primary)', color: '#fff' }}
          >
            再来一局新题
          </button>
        )}
      </div>
    );
  }

  // ==================== 公共揭晓卡片组件 ====================
  const renderRevealCard = (compact = false) => {
    if (flipCountdown > 0) {
      return (
        <div className="cyber-card cyber-card-glow rounded-3xl p-6 text-center space-y-2">
          <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
            双方已锁定 · 同步翻牌中
          </div>
          <div className="text-4xl transition-transform" style={{ color: 'var(--accent-primary)' }}>
            {flipCountdown}
          </div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            屏住呼吸，看看你们有多同频
          </p>
        </div>
      );
    }

    const res = state.lastRoundResult;
    if (!res) return null;

    const topChoiceText = res.picks.top === 'A' ? res.question.optionA : res.question.optionB;
    const bottomChoiceText = res.picks.bottom === 'A' ? res.question.optionA : res.question.optionB;

    const headline =
      res.roundMode === 'sync'
        ? res.matched
          ? '灵魂同频 · 默契 +10'
          : '意见分歧 · 触发吐槽时刻'
        : res.topGuessedRight && res.bottomGuessedRight
          ? '双向奔赴 · 互猜全中 +20'
          : res.topGuessedRight || res.bottomGuessedRight
            ? '单向读心成功 · +10'
            : '彼此都是神秘派 · +0';

    const highlightAccent =
      res.roundMode === 'sync' ? res.matched : res.topGuessedRight || res.bottomGuessedRight;

    return (
      <div
        className={`cyber-card rounded-3xl ${compact ? 'p-4' : 'p-5'} space-y-3.5`}
        style={{
          borderColor: highlightAccent
            ? 'color-mix(in srgb, var(--accent-primary) 45%, var(--border-subtle))'
            : 'var(--border-subtle)'
        }}
      >
        <div className="text-center space-y-1">
          <div
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs"
            style={{
              background: highlightAccent
                ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                : 'var(--bg-elevated)',
              color: highlightAccent ? 'var(--accent-primary)' : 'var(--text-muted)'
            }}
          >
            {highlightAccent ? (
              <Heart className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{headline}</span>
          </div>
          <p className="text-sm pt-1" style={{ color: 'var(--text-primary)' }}>
            {res.question.prompt}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {[
            {
              seat: topSeat,
              pick: res.picks.top,
              pickText: topChoiceText,
              guess: res.guesses.top,
              guessedRight: res.topGuessedRight
            },
            {
              seat: bottomSeat,
              pick: res.picks.bottom,
              pickText: bottomChoiceText,
              guess: res.guesses.bottom,
              guessedRight: res.bottomGuessedRight
            }
          ].map((entry) => (
            <div
              key={entry.seat.seatId}
              className="rounded-2xl border p-3 space-y-1"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--text-muted)' }}>
                  {entry.seat.avatar} {entry.seat.name}
                </span>
                <span style={{ color: 'var(--accent-primary)' }}>选了 {entry.pick}</span>
              </div>
              <div className="text-sm leading-snug" style={{ color: 'var(--text-primary)' }}>
                {entry.pickText}
              </div>
              {res.roundMode === 'guess' && entry.guess && (
                <div
                  className="pt-1 text-xs"
                  style={{
                    color: entry.guessedRight ? 'var(--accent-secondary)' : 'var(--text-muted)'
                  }}
                >
                  猜 TA 选 {entry.guess} · {entry.guessedRight ? '猜中 +10' : '差一点'}
                </div>
              )}
            </div>
          ))}
        </div>

        {res.question.discussHint && (
          <div
            className="rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-secondary) 28%, var(--border-subtle))',
              background: 'color-mix(in srgb, var(--accent-secondary) 8%, var(--bg-elevated))',
              color: 'var(--text-primary)'
            }}
          >
            聊天延伸：{res.question.discussHint}
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => void runAction('next-round')}
          className="w-full rounded-2xl py-3 text-sm transition-opacity active:opacity-85 disabled:opacity-50"
          style={{ background: 'var(--accent-primary)', color: '#fff' }}
        >
          {state.currentRound >= state.totalRounds ? '查看默契总评与小报告' : '进入下一题'}
        </button>
      </div>
    );
  };

  // ==================== 单机 180° 上下分屏视图 ====================
  if (state.resolvedPlayMode === 'split') {
    const renderSplitSeatPanel = (seat: SyncPickSeat, locked: boolean) => {
      const draft = splitDrafts[seat.seatId];
      const tone = seat.seatId === 'top' ? 'secondary' : 'primary';

      const handlePick = (opt: SyncPickOptionKey) => {
        if (!isGuessMode) {
          void runAction('submit-choice', { seatId: seat.seatId, pick: opt });
          return;
        }
        setSplitDrafts((prev) => ({
          ...prev,
          [seat.seatId]: { ...prev[seat.seatId], pick: opt }
        }));
      };

      const handleGuess = (opt: SyncPickOptionKey) => {
        const nextPick = draft.pick;
        setSplitDrafts((prev) => ({
          ...prev,
          [seat.seatId]: { ...prev[seat.seatId], guessPartner: opt }
        }));
        if (nextPick) {
          void runAction('submit-choice', {
            seatId: seat.seatId,
            pick: nextPick,
            guessPartner: opt
          });
        }
      };

      return (
        <div className="space-y-3">
          {/* 席位顶栏 */}
          <div className="flex items-center justify-between gap-2">
            {editingSeat === seat.seatId ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={seatNameInput}
                  maxLength={12}
                  onChange={(e) => setSeatNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleRenameSubmit(seat.seatId);
                  }}
                  placeholder="输入昵称"
                  className="cyber-input w-28 rounded-xl px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleRenameSubmit(seat.seatId)}
                  className="rounded-xl px-2.5 py-1 text-xs"
                  style={{ background: 'var(--accent-primary)', color: '#fff' }}
                >
                  保存
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingSeat(seat.seatId);
                  setSeatNameInput(seat.name);
                }}
                className="flex items-center gap-1.5 text-sm"
                style={{ color: 'var(--text-primary)' }}
              >
                <span>{seat.avatar}</span>
                <span>{seat.name}</span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  ({state.seatScores[seat.seatId]}分)
                </span>
              </button>
            )}

            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs"
              style={{
                background: locked
                  ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                  : 'var(--bg-elevated)',
                color: locked ? 'var(--accent-primary)' : 'var(--text-muted)'
              }}
            >
              {locked ? <Lock className="h-3 w-3" /> : null}
              <span>{locked ? '已盲锁防偷看' : '请选择'}</span>
            </span>
          </div>

          {/* 题干（每半屏各自可读，无需歪头） */}
          <p className="text-sm leading-snug" style={{ color: 'var(--text-primary)' }}>
            {state.currentQuestion.prompt}
          </p>

          {state.stage === 'reveal' ? (
            <div
              className="rounded-2xl border px-3.5 py-2.5 text-center text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-muted)'
              }}
            >
              已在屏幕中央翻牌揭晓，点击中央「下一题」继续
            </div>
          ) : locked ? (
            <div
              className="rounded-2xl border px-4 py-5 text-center space-y-2"
              style={{
                borderColor: 'color-mix(in srgb, var(--accent-primary) 30%, var(--border-subtle))',
                background: 'var(--bg-elevated)'
              }}
            >
              <div
                className="inline-flex items-center gap-1.5 text-sm"
                style={{ color: 'var(--accent-primary)' }}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>选择已加密隐藏</span>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                等待对方锁定后自动在中央同时翻牌
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction('unlock-choice', { seatId: seat.seatId })}
                className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>撤回重选</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {isGuessMode && (
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  第 1 步：选你的真实答案
                </div>
              )}
              <div className="grid grid-cols-1 gap-2">
                <OptionCardButton
                  tag="A"
                  text={state.currentQuestion.optionA}
                  selected={draft.pick === 'A'}
                  disabled={busy}
                  tone={tone}
                  compact
                  onClick={() => handlePick('A')}
                />
                <OptionCardButton
                  tag="B"
                  text={state.currentQuestion.optionB}
                  selected={draft.pick === 'B'}
                  disabled={busy}
                  tone={tone}
                  compact
                  onClick={() => handlePick('B')}
                />
              </div>

              {isGuessMode && (
                <div className="space-y-2 pt-1">
                  <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                    第 2 步：猜对面会选哪一项（点选即锁定）
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['A', 'B'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={busy || !draft.pick}
                        onClick={() => handleGuess(opt)}
                        className="rounded-xl border py-2 text-xs transition-all disabled:opacity-45"
                        style={{
                          borderColor:
                            draft.guessPartner === opt
                              ? 'var(--accent-primary)'
                              : 'var(--border-subtle)',
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        猜 TA 选 {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="space-y-3">
        {/* 顶部轻量工具条 */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
          <div className="flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
            <Smartphone className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>单机面对面分屏</span>
            <span>·</span>
            <span>
              第 {state.currentRound}/{state.totalRounds} 题
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDisableTopRotate((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{disableTopRotate ? '恢复 180° 对向' : '切为同向并排'}</span>
          </button>
        </div>

        <SplitScreenLayout
          disableTopRotate={disableTopRotate}
          topHalf={renderSplitSeatPanel(topSeat, topLocked)}
          centerBar={
            state.stage === 'reveal' ? (
              renderRevealCard(true)
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5"
                    style={{
                      background:
                        'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))',
                      color: 'var(--accent-primary)'
                    }}
                  >
                    {state.currentQuestion.category}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {isGuessMode ? '猜 TA 模式' : '盲选同步'} · 默契 {state.syncRate}%
                  </span>
                </div>
                {state.allowReroll &&
                  state.rerollUsedInRound < 2 &&
                  state.lockedSeatIds.length === 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction('reroll-question')}
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>换一题</span>
                    </button>
                  )}
              </div>
            )
          }
          bottomHalf={renderSplitSeatPanel(bottomSeat, bottomLocked)}
        />
      </div>
    );
  }

  // ==================== 线上双端联机同步视图 ====================
  const myLocked = state.mySeatId ? state.lockedSeatIds.includes(state.mySeatId) : false;
  const partnerSeat = state.seats.find((s) => s.seatId !== state.mySeatId) ?? topSeat;
  const partnerLocked = state.lockedSeatIds.includes(partnerSeat.seatId);

  const handleOnlineSubmit = () => {
    if (!onlineDraft.pick) return;
    if (isGuessMode && !onlineDraft.guessPartner) return;
    void runAction('submit-choice', {
      pick: onlineDraft.pick,
      guessPartner: isGuessMode ? onlineDraft.guessPartner : undefined
    });
  };

  return (
    <div className="space-y-4">
      {/* 顶部双人状态与默契栏 */}
      <section className="cyber-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Users className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span style={{ color: 'var(--text-primary)' }}>
              第 {state.currentRound} / {state.totalRounds} 题
            </span>
            <span
              className="rounded-full px-2.5 py-0.5"
              style={{
                background: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))',
                color: 'var(--accent-primary)'
              }}
            >
              {isGuessMode ? '猜 TA 选什么' : '盲选同步'}
            </span>
          </div>

          <div className="flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
            {state.currentStreak > 0 && (
              <span
                className="inline-flex items-center gap-1"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Flame className="h-3.5 w-3.5" />
                {state.currentStreak} 连击
              </span>
            )}
            <span>默契 {state.syncRate}%</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {state.seats.map((seat) => {
            const locked = state.lockedSeatIds.includes(seat.seatId);
            const isMe = seat.seatId === state.mySeatId;
            return (
              <div
                key={seat.seatId}
                className="flex items-center justify-between rounded-2xl border px-3 py-2.5"
                style={{
                  borderColor: locked
                    ? 'color-mix(in srgb, var(--accent-primary) 40%, var(--border-subtle))'
                    : 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <div className="min-w-0 truncate text-xs" style={{ color: 'var(--text-primary)' }}>
                  {seat.avatar} {seat.name}
                  {isMe ? '（我）' : ''}
                </div>
                <span
                  className="shrink-0 text-xs"
                  style={{ color: locked ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                >
                  {state.stage === 'reveal'
                    ? `${state.seatScores[seat.seatId]}分`
                    : locked
                      ? '已锁定'
                      : '思考中'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {state.stage === 'reveal' ? (
        renderRevealCard(false)
      ) : (
        <section className="cyber-card cyber-card-glow rounded-3xl p-5 space-y-4">
          {/* 题目卡 */}
          <div className="flex items-center justify-between gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs"
              style={{ background: 'var(--bg-elevated)', color: 'var(--accent-secondary)' }}
            >
              {state.currentQuestion.category}
            </span>
            {state.allowReroll &&
              state.rerollUsedInRound < 2 &&
              state.lockedSeatIds.length === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction('reroll-question')}
                  className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>换一题（剩 {2 - state.rerollUsedInRound} 次）</span>
                </button>
              )}
          </div>

          <h2 className="text-lg leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            {state.currentQuestion.prompt}
          </h2>

          {!state.mySeatId ? (
            <div
              className="rounded-2xl border p-4 text-center text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              当前为旁观席位，等待双方锁定后同步揭晓
            </div>
          ) : myLocked ? (
            <div
              className="rounded-2xl border p-5 text-center space-y-2.5"
              style={{
                borderColor: 'color-mix(in srgb, var(--accent-primary) 35%, var(--border-subtle))',
                background: 'var(--bg-elevated)'
              }}
            >
              <div
                className="inline-flex items-center gap-1.5 text-sm"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Lock className="h-4 w-4" />
                <span>
                  你已锁定选项 {state.mySubmission?.pick ?? onlineDraft.pick}
                  {isGuessMode && (state.mySubmission?.guessPartner ?? onlineDraft.guessPartner)
                    ? `（猜 TA 选 ${state.mySubmission?.guessPartner ?? onlineDraft.guessPartner}）`
                    : ''}
                </span>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {partnerLocked
                  ? '双方均已锁定，即将翻牌揭晓'
                  : `正在等待 ${partnerSeat.name} 锁定选择...`}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction('unlock-choice')}
                className="inline-flex items-center gap-1 rounded-xl border px-3.5 py-1.5 text-xs"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>撤回重选</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {isGuessMode ? '第 1 步：选择你的真实答案' : '点击选择你的答案'}
                </div>
                <OptionCardButton
                  tag="A"
                  text={state.currentQuestion.optionA}
                  selected={onlineDraft.pick === 'A'}
                  disabled={busy}
                  onClick={() => {
                    if (!isGuessMode) {
                      setOnlineDraft({ pick: 'A', guessPartner: null });
                    } else {
                      setOnlineDraft((prev) => ({ ...prev, pick: 'A' }));
                    }
                  }}
                />
                <OptionCardButton
                  tag="B"
                  text={state.currentQuestion.optionB}
                  selected={onlineDraft.pick === 'B'}
                  disabled={busy}
                  onClick={() => {
                    if (!isGuessMode) {
                      setOnlineDraft({ pick: 'B', guessPartner: null });
                    } else {
                      setOnlineDraft((prev) => ({ ...prev, pick: 'B' }));
                    }
                  }}
                />
              </div>

              {isGuessMode && (
                <div className="space-y-2.5 pt-1">
                  <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                    第 2 步：押注你猜 {partnerSeat.name} 会选哪一项
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['A', 'B'] as const).map((opt) => {
                      const active = onlineDraft.guessPartner === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={busy}
                          onClick={() => setOnlineDraft((prev) => ({ ...prev, guessPartner: opt }))}
                          className="rounded-2xl border py-3 text-sm transition-all"
                          style={{
                            borderColor: active
                              ? 'var(--accent-secondary)'
                              : 'var(--border-subtle)',
                            background: active
                              ? 'color-mix(in srgb, var(--accent-secondary) 15%, var(--bg-surface))'
                              : 'var(--bg-elevated)',
                            color: active ? 'var(--accent-secondary)' : 'var(--text-primary)'
                          }}
                        >
                          猜 TA 选 {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={busy || !onlineDraft.pick || (isGuessMode && !onlineDraft.guessPartner)}
                onClick={handleOnlineSubmit}
                className="w-full rounded-2xl py-3.5 text-sm transition-opacity active:opacity-85 disabled:opacity-40"
                style={{ background: 'var(--accent-primary)', color: '#fff' }}
              >
                锁定我的选择
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
