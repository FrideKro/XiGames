import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Crown,
  Flag,
  Flame,
  RotateCcw,
  SkipForward
} from 'lucide-react';
import {
  getDuoTemperatureMeta,
  type DareLadderClientState,
  type DareLadderSeatId,
  type DuoBoundaryTag
} from '@xigames/games';
import { ConsentUnlockGate } from '../components/ConsentUnlockGate';
import { SplitScreenLayout } from '../components/SplitScreenLayout';

interface DareLadderViewProps {
  state: DareLadderClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

export function DareLadderView({ state, isAdmin, onAction, onRestart }: DareLadderViewProps) {
  const isOnline = state.playMode === 'online';
  const isBlind = state.config.subMode === 'blind-bid';
  const selfSeat: DareLadderSeatId = state.selfSeat ?? 'bottom';

  const handleToggleBoundary = (tag: DuoBoundaryTag) => {
    void onAction('toggle-boundary', { tag });
  };

  const handleConfirmConsent = () => {
    void onAction('confirm-consent', isOnline ? { seatId: selfSeat } : {});
  };

  // ==================== 阶段 1：共识解锁与禁区屏蔽 ====================
  if (state.stage === 'consent') {
    const confirmedCount =
      (state.consentConfirmed.bottom ? 1 : 0) + (state.consentConfirmed.top ? 1 : 0);
    const selfConfirmed = state.selfSeat ? state.consentConfirmed[state.selfSeat] : false;
    const tempMeta = getDuoTemperatureMeta(state.config.maxTemperature);

    return (
      <div className="space-y-4">
        <div className="cyber-card rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex items-center gap-2 text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              <Flame className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>寸步不让 · 5 阶心跳胆小鬼</span>
            </div>
            <span
              className="rounded-full border px-3 py-1 text-xs"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-gold)' }}
            >
              {isBlind ? '暗标最高阶' : '交替推进'} · {tempMeta.label}
            </span>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            每轮翻出一套 5 阶渐进挑战梯，退缩认怂方支付 1 枚特权筹码；双方寸步不让推到第 5
            阶即触发双人高能兑现
          </p>
        </div>

        <ConsentUnlockGate
          title="勾选私密禁区并长按开启 5 阶挑战"
          subtitle={
            isOnline
              ? '先私密划掉不想出现的方向，双方各自长按 2 秒开启挑战梯'
              : '双方共同确认后长按 2 秒翻开第 1 套 5 阶挑战梯'
          }
          confirmedCount={confirmedCount}
          requiredCount={isOnline ? 2 : 1}
          selfConfirmed={isOnline ? selfConfirmed : false}
          showBoundaries
          selectedBoundaries={state.myBoundaries}
          onToggleBoundary={handleToggleBoundary}
          onConfirm={handleConfirmConsent}
        />
      </div>
    );
  }

  // ==================== 阶段 4：结束结算 ====================
  if (state.stage === 'finished') {
    const winnerText =
      state.winnerSeat === 'draw'
        ? '旗鼓相当 · 谁都没怂'
        : state.winnerSeat
          ? `${state.seats[state.winnerSeat].avatar} ${state.seats[state.winnerSeat].name} 筹码胜出`
          : '挑战已收官';

    return (
      <div className="space-y-4">
        <div className="cyber-card-glow rounded-3xl p-6 text-center space-y-4">
          <Award className="mx-auto h-8 w-8" style={{ color: 'var(--accent-gold)' }} />
          <div className="space-y-1.5">
            <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
              {winnerText}
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              特权筹码：{state.seats.bottom.name} {state.chips.bottom} : {state.chips.top}{' '}
              {state.seats.top.name} · 登顶第 5 阶 {state.peaksReachedCount} 次
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-2 rounded-2xl border px-5 py-3 text-sm transition cursor-pointer"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-surface))',
                color: 'var(--text-primary)'
              }}
            >
              <RotateCcw className="h-4 w-4" />
              <span>再开一局寸步不让</span>
            </button>
          )}
        </div>

        {state.history.length > 0 && (
          <div className="cyber-card rounded-3xl p-5 space-y-3">
            <div className="text-sm" style={{ color: 'var(--accent-gold)' }}>
              5 阶博弈回放
            </div>
            <div className="space-y-2">
              {state.history.map((item) => (
                <div
                  key={item.roundNumber}
                  className="rounded-2xl border px-3.5 py-2.5 text-xs space-y-1"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-primary)' }}>
                      第 {item.roundNumber} 轮 · {item.ladderTitle}
                    </span>
                    <span
                      style={{
                        color: item.peakReached ? 'var(--accent-primary)' : 'var(--accent-gold)'
                      }}
                    >
                      {item.skipped
                        ? '温柔跳过'
                        : item.peakReached
                          ? '登顶 5 阶'
                          : `定格 ${item.finalLevel} 阶`}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>{item.chipTransferText}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== 顶部筹码栏 ====================
  const scoreBar = (
    <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span style={{ color: 'var(--text-secondary)' }}>
          第 {state.roundNumber} / {state.targetRounds} 套挑战梯
        </span>
        <span style={{ color: 'var(--accent-gold)' }}>
          已登顶第 5 阶：{state.peaksReachedCount} 次
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div
          className="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between"
          style={{
            borderColor:
              !isBlind && state.stage === 'playing' && state.activeTurnSeat === 'bottom'
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
            background: 'var(--bg-elevated)'
          }}
        >
          <span style={{ color: 'var(--text-primary)' }}>
            {state.seats.bottom.avatar} {state.seats.bottom.name}
          </span>
          <span style={{ color: 'var(--accent-gold)' }}>{state.chips.bottom} 筹码</span>
        </div>
        <div
          className="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between"
          style={{
            borderColor:
              !isBlind && state.stage === 'playing' && state.activeTurnSeat === 'top'
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
            background: 'var(--bg-elevated)'
          }}
        >
          <span style={{ color: 'var(--text-primary)' }}>
            {state.seats.top.avatar} {state.seats.top.name}
          </span>
          <span style={{ color: 'var(--accent-gold)' }}>{state.chips.top} 筹码</span>
        </div>
      </div>
    </div>
  );

  // ==================== 5 阶暖木阶梯卡片 ====================
  const ladderCard = (
    <div className="cyber-card-glow rounded-3xl p-5 space-y-3">
      <div className="space-y-1">
        <div className="text-base sm:text-lg" style={{ color: 'var(--text-primary)' }}>
          {state.currentLadder.title}
        </div>
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          {state.currentLadder.subtitle}
        </p>
      </div>

      <div className="space-y-2">
        {[...state.currentLadder.rungs].reverse().map((rung) => {
          const isCurrent =
            state.stage === 'execute'
              ? state.lastOutcome?.finalLevel === rung.level
              : !isBlind && state.currentLevel === rung.level;
          const isPassed = !isBlind && state.stage === 'playing' && rung.level < state.currentLevel;

          return (
            <div
              key={rung.level}
              className="rounded-2xl border px-4 py-3 transition"
              style={{
                borderColor: isCurrent
                  ? 'var(--accent-primary)'
                  : rung.level === 5
                    ? 'color-mix(in srgb, var(--accent-gold) 42%, var(--border-subtle))'
                    : 'var(--border-subtle)',
                background: isCurrent
                  ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                  : isPassed
                    ? 'color-mix(in srgb, var(--accent-gold) 8%, var(--bg-surface))'
                    : 'var(--bg-elevated)'
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  style={{
                    color: isCurrent
                      ? 'var(--accent-primary)'
                      : rung.level === 5
                        ? 'var(--accent-gold)'
                        : 'var(--text-secondary)'
                  }}
                >
                  {rung.label}
                </span>
                {isCurrent && (
                  <span style={{ color: 'var(--accent-primary)' }}>
                    {state.stage === 'execute' ? '本轮定格阶数' : '当前刻度'}
                  </span>
                )}
              </div>
              <div
                className="mt-1 text-sm leading-relaxed"
                style={{ color: 'var(--text-primary)' }}
              >
                {rung.task}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  // ==================== 阶段 3：定格揭晓与兑现 ====================
  if (state.stage === 'execute' && state.lastOutcome) {
    return (
      <div className="space-y-4">
        {scoreBar}

        <div className="cyber-card-glow rounded-3xl p-5 sm:p-6 space-y-4 text-center">
          {state.lastOutcome.peakReached ? (
            <Crown className="mx-auto h-8 w-8" style={{ color: 'var(--accent-gold)' }} />
          ) : (
            <Flame className="mx-auto h-7 w-7" style={{ color: 'var(--accent-primary)' }} />
          )}

          <div className="space-y-1.5">
            <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
              {state.lastOutcome.skipped
                ? '本套阶梯已温柔跳过'
                : state.lastOutcome.peakReached
                  ? '双双寸步不让 · 登顶第 5 阶'
                  : `最终定格：第 ${state.lastOutcome.finalLevel} 阶`}
            </h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--accent-gold)' }}>
              {state.lastOutcome.chipTransferText}
            </p>
          </div>

          {!state.lastOutcome.skipped && (
            <div
              className="rounded-2xl border p-4 text-left space-y-1.5"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated))'
              }}
            >
              <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                请共同兑现第 {state.lastOutcome.finalLevel} 阶任务
              </div>
              <div className="text-base leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {state.lastOutcome.finalTask}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => void onAction('complete-execution')}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border px-6 py-3 text-sm transition cursor-pointer"
            style={{
              borderColor: 'var(--accent-primary)',
              background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-surface))',
              color: 'var(--text-primary)'
            }}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {state.roundNumber >= state.targetRounds ? '查看最终战报' : '兑现完成 · 下一套阶梯'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // ==================== 阶段 2A：暗标最高阶（支持单机 180° 分屏与双端联机） ====================
  if (isBlind) {
    const renderBidPanel = (seatId: DareLadderSeatId, compact = false) => {
      const seat = state.seats[seatId];
      const submitted = state.blindBidSubmitted[seatId];

      return (
        <div className={`cyber-card rounded-3xl ${compact ? 'p-4 space-y-3' : 'p-5 space-y-4'}`}>
          <div className="flex items-center justify-between text-xs">
            <span style={{ color: 'var(--text-primary)' }}>
              {seat.avatar} {seat.name} · 暗标自己敢接受的最高阶
            </span>
            <span style={{ color: submitted ? 'var(--accent-gold)' : 'var(--text-muted)' }}>
              {submitted ? '已秘密锁定' : '等待选择'}
            </span>
          </div>

          {submitted ? (
            <div
              className="rounded-2xl border p-4 text-center text-sm"
              style={{
                borderColor: 'var(--accent-gold)',
                background: 'var(--bg-elevated)',
                color: 'var(--accent-gold)'
              }}
            >
              已锁定暗标，等待对方选择后同步揭晓
            </div>
          ) : (
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() =>
                    void onAction('submit-blind-bid', {
                      level: lv,
                      ...(isOnline ? {} : { seatId })
                    })
                  }
                  className="rounded-2xl border py-3 text-sm transition cursor-pointer"
                  style={{
                    borderColor: lv === 5 ? 'var(--accent-primary)' : 'var(--border-strong)',
                    background:
                      lv === 5
                        ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                        : 'var(--bg-elevated)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {lv} 阶
                </button>
              ))}
            </div>
          )}
        </div>
      );
    };

    if (!isOnline) {
      return (
        <div className="space-y-4">
          {scoreBar}
          {ladderCard}
          <SplitScreenLayout
            topHalf={renderBidPanel('top', true)}
            centerBar={
              <div className="text-center text-xs" style={{ color: 'var(--accent-gold)' }}>
                同时暗标最高阶，取较小值执行，胆小方交 1 筹码
              </div>
            }
            bottomHalf={renderBidPanel('bottom', true)}
          />
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {scoreBar}
        {ladderCard}
        {renderBidPanel(selfSeat)}
      </div>
    );
  }

  // ==================== 阶段 2B：交替推进模式 ====================
  const activeSeat = state.seats[state.activeTurnSeat];
  const canAct = !isOnline || selfSeat === state.activeTurnSeat || isAdmin;

  return (
    <div className="space-y-4">
      {scoreBar}
      {ladderCard}

      <div className="cyber-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span style={{ color: 'var(--text-primary)' }}>
            轮到 {activeSeat.avatar} {activeSeat.name} 抉择
          </span>
          <span className="text-xs" style={{ color: 'var(--accent-gold)' }}>
            当前停留在第 {state.currentLevel} 阶
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={!canAct}
            onClick={() => void onAction('back-down')}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-3.5 text-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-default"
            style={{
              borderColor: 'var(--border-strong)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-secondary)'
            }}
          >
            <Flag className="h-4 w-4" />
            <span>停在第 {state.currentLevel} 阶（认怂）</span>
          </button>

          <button
            type="button"
            disabled={!canAct}
            onClick={() => void onAction('push-up')}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-3.5 text-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-default"
            style={{
              borderColor: 'var(--accent-primary)',
              background: 'color-mix(in srgb, var(--accent-primary) 20%, var(--bg-elevated))',
              color: 'var(--text-primary)'
            }}
          >
            <ArrowUpRight className="h-4 w-4" />
            <span>寸步不让 · 推进到 {state.currentLevel + 1} 阶</span>
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void onAction('soft-skip')}
            className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>温柔跳过本套阶梯</span>
          </button>
        </div>
      </div>
    </div>
  );
}
