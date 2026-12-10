import { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  Flame,
  HeartPulse,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SkipForward
} from 'lucide-react';
import {
  getDuoTemperatureMeta,
  type DuoBoundaryTag,
  type TeaseHoldClientState,
  type TeaseHoldSeatId
} from '@xigames/games';
import { ConsentUnlockGate } from '../components/ConsentUnlockGate';
import { SecretCard } from '../components/SecretCard';

interface TeaseHoldViewProps {
  state: TeaseHoldClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

export function TeaseHoldView({ state, isAdmin, onAction, onRestart }: TeaseHoldViewProps) {
  const isOnline = state.playMode === 'online';
  const selfSeat: TeaseHoldSeatId = state.selfSeat ?? 'bottom';
  const [remainingSec, setRemainingSec] = useState<number>(state.config.roundDurationSec);

  useEffect(() => {
    if (state.stage !== 'active' || !state.roundEndsAt) {
      setRemainingSec(state.config.roundDurationSec);
      return;
    }
    const update = () => {
      const left = Math.max(0, Math.ceil((state.roundEndsAt! - Date.now()) / 1000));
      setRemainingSec(left);
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [state.stage, state.roundEndsAt, state.config.roundDurationSec]);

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
              <HeartPulse className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>忍住别动心 · 危险禁词推拉局</span>
            </div>
            <span
              className="rounded-full border px-3 py-1 text-xs"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-gold)' }}
            >
              最高温度：{tempMeta.label}
            </span>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            每轮限时 {state.config.roundDurationSec}{' '}
            秒，挑逗者暗抽战术卡出招，克制者死守禁词与表情；扛住则下轮赌注翻倍，破防即兑现奖励
          </p>
        </div>

        <ConsentUnlockGate
          title="勾选私密禁区并长按开启推拉局"
          subtitle={
            isOnline
              ? '双方各自长按 2 秒确认准备就绪，挑逗战术卡仅对挑逗者私密可见'
              : '双方共同确认后长按 2 秒开始第 1 轮博弈'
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

  const teaser = state.seats[state.teaserSeat];
  const holder = state.seats[state.holderSeat];
  const isTeaser = !isOnline || selfSeat === state.teaserSeat;

  // ==================== 阶段 5：结束结算 ====================
  if (state.stage === 'finished') {
    const winnerText =
      state.winnerSeat === 'draw'
        ? '势均力敌 · 两人一样能忍'
        : state.winnerSeat
          ? `${state.seats[state.winnerSeat].avatar} ${state.seats[state.winnerSeat].name} 赢得心动博弈`
          : '对局已结束';

    return (
      <div className="space-y-4">
        <div className="cyber-card-glow rounded-3xl p-6 text-center space-y-4">
          <Award className="mx-auto h-8 w-8" style={{ color: 'var(--accent-gold)' }} />
          <div className="space-y-1.5">
            <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
              {winnerText}
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              心动筹码：{state.seats.bottom.name} {state.scores.bottom} : {state.scores.top}{' '}
              {state.seats.top.name}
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
              <span>再来一局推拉博弈</span>
            </button>
          )}
        </div>

        {state.history.length > 0 && (
          <div className="cyber-card rounded-3xl p-5 space-y-3">
            <div className="text-sm" style={{ color: 'var(--accent-gold)' }}>
              各轮破防战报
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
                      第 {item.roundNumber} 轮 · {state.seats[item.teaserSeat].name} 挑逗{' '}
                      {state.seats[item.holderSeat].name}
                    </span>
                    <span
                      style={{
                        color:
                          item.outcome === 'broke'
                            ? 'var(--accent-primary)'
                            : item.outcome === 'held'
                              ? 'var(--accent-gold)'
                              : 'var(--text-muted)'
                      }}
                    >
                      {item.outcome === 'broke'
                        ? `${item.survivedSec}s 破防（+${item.stake} 筹码）`
                        : item.outcome === 'held'
                          ? '稳住全场（下轮翻倍）'
                          : '温柔跳过'}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>
                    战术：{item.tacticTitle}
                    {item.rewardTitle ? ` · 奖励：${item.rewardTitle}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== 顶部比分与攻守状态栏 ====================
  const headerBar = (
    <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span style={{ color: 'var(--text-secondary)' }}>
          第 {state.roundNumber} / {state.targetRounds} 轮
        </span>
        <span
          className="rounded-full border px-3 py-1"
          style={{
            borderColor: state.currentStake > 1 ? 'var(--accent-primary)' : 'var(--border-strong)',
            color: state.currentStake > 1 ? 'var(--accent-primary)' : 'var(--accent-gold)'
          }}
        >
          本轮赌注：{state.currentStake} 枚心动筹码
          {state.currentStake > 1 ? '（已翻倍）' : ''}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div
          className="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between"
          style={{
            borderColor:
              state.teaserSeat === 'bottom' ? 'var(--accent-primary)' : 'var(--border-subtle)',
            background: 'var(--bg-elevated)'
          }}
        >
          <span style={{ color: 'var(--text-primary)' }}>
            {state.seats.bottom.avatar} {state.seats.bottom.name}
          </span>
          <span style={{ color: 'var(--accent-gold)' }}>{state.scores.bottom} 筹码</span>
        </div>
        <div
          className="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between"
          style={{
            borderColor:
              state.teaserSeat === 'top' ? 'var(--accent-primary)' : 'var(--border-subtle)',
            background: 'var(--bg-elevated)'
          }}
        >
          <span style={{ color: 'var(--text-primary)' }}>
            {state.seats.top.avatar} {state.seats.top.name}
          </span>
          <span style={{ color: 'var(--accent-gold)' }}>{state.scores.top} 筹码</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span style={{ color: 'var(--accent-primary)' }}>
          本轮挑逗者：{teaser.avatar} {teaser.name}
        </span>
        <span style={{ color: 'var(--accent-gold)' }}>
          本轮克制者：{holder.avatar} {holder.name}
        </span>
      </div>
    </div>
  );

  // ==================== 阶段 2：战前准备（规则与秘密战术卡） ====================
  if (state.stage === 'briefing') {
    return (
      <div className="space-y-4">
        {headerBar}

        {/* 克制者本轮守则 */}
        <div className="cyber-card rounded-3xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--accent-gold)' }}>
            <ShieldAlert className="h-4 w-4" />
            <span>克制者（{holder.name}）本轮防线守则</span>
          </div>
          <div className="text-base" style={{ color: 'var(--text-primary)' }}>
            {state.currentRule.title}
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {state.currentRule.detail}
          </p>
          {state.currentRule.forbiddenWords && state.currentRule.forbiddenWords.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {state.currentRule.forbiddenWords.map((word) => (
                <span
                  key={word}
                  className="rounded-xl border px-3 py-1 text-xs"
                  style={{
                    borderColor: 'var(--accent-primary)',
                    background: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))',
                    color: 'var(--accent-primary)'
                  }}
                >
                  禁词：「{word}」
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 挑逗者秘密战术卡 */}
        {state.tacticHiddenForHolder ? (
          <div className="cyber-card rounded-3xl p-5 text-center space-y-2">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              {teaser.name} 已暗抽一张挑逗战术卡
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              调整呼吸、守住防线，等对方准备就绪立即开始 {state.config.roundDurationSec} 秒倒计时
            </p>
          </div>
        ) : isOnline && state.visibleTactic ? (
          <div className="cyber-card-glow rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span style={{ color: 'var(--accent-primary)' }}>
                你的私密挑逗战术卡（对方不可见）
              </span>
              {!state.tacticRerolled && (
                <button
                  type="button"
                  onClick={() => void onAction('reroll-tactic')}
                  className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 transition cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>换一张</span>
                </button>
              )}
            </div>
            <div className="text-base" style={{ color: 'var(--text-primary)' }}>
              {state.visibleTactic.title}
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {state.visibleTactic.detail}
            </p>
          </div>
        ) : state.visibleTactic ? (
          <div className="space-y-2">
            <SecretCard
              title={`${teaser.name} 专属挑逗战术卡（长按查看）`}
              secretText={`${state.visibleTactic.title} — ${state.visibleTactic.detail}`}
              subtitle="请仅由挑逗者按住查看，松手自动加密遮盖"
            />
            {!state.tacticRerolled && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void onAction('reroll-tactic')}
                  className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>免费换一张战术卡</span>
                </button>
              </div>
            )}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void onAction('soft-skip')}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-3 text-sm transition cursor-pointer"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-surface)',
              color: 'var(--text-secondary)'
            }}
          >
            <SkipForward className="h-4 w-4" />
            <span>温柔跳过本轮</span>
          </button>

          <button
            type="button"
            onClick={() => void onAction('start-timer')}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-3 text-sm transition cursor-pointer"
            style={{
              borderColor: 'var(--accent-primary)',
              background: 'color-mix(in srgb, var(--accent-primary) 20%, var(--bg-surface))',
              color: 'var(--text-primary)'
            }}
          >
            <Play className="h-4 w-4" />
            <span>开始 {state.config.roundDurationSec}s 挑逗计时</span>
          </button>
        </div>
      </div>
    );
  }

  // ==================== 阶段 3：倒计时博弈中 ====================
  if (state.stage === 'active') {
    const progressPct = Math.round(
      (remainingSec / Math.max(1, state.config.roundDurationSec)) * 100
    );

    return (
      <div className="space-y-4">
        {headerBar}

        <div className="cyber-card-glow rounded-3xl p-5 sm:p-6 space-y-5 text-center">
          <div className="space-y-2">
            <div
              className="inline-flex items-center gap-2 text-xs"
              style={{ color: 'var(--accent-gold)' }}
            >
              <Activity className="h-4 w-4" />
              <span>克制防线：{state.currentRule.title}</span>
            </div>
            <div
              className="text-4xl tracking-wider tabular-nums"
              style={{ color: remainingSec <= 5 ? 'var(--accent-primary)' : 'var(--text-primary)' }}
            >
              {remainingSec}s
            </div>
            <div
              className="mx-auto h-2 max-w-sm overflow-hidden rounded-full"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-gold))'
                }}
              />
            </div>
          </div>

          {isTeaser && state.visibleTactic && (
            <div
              className="rounded-2xl border p-3.5 text-left text-xs space-y-1"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)'
              }}
            >
              <div style={{ color: 'var(--accent-primary)' }}>
                出招提醒：{state.visibleTactic.title}
              </div>
              <div style={{ color: 'var(--text-secondary)' }}>{state.visibleTactic.detail}</div>
            </div>
          )}

          {/* 中央大心跳破防按钮 */}
          <button
            type="button"
            onClick={() => void onAction('report-break', { reason: 'broke' })}
            className="mx-auto flex w-full max-w-sm flex-col items-center justify-center gap-1.5 rounded-3xl border px-6 py-5 transition cursor-pointer"
            style={{
              borderColor: 'var(--accent-primary)',
              background:
                'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 28%, var(--bg-elevated)) 0%, color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated)) 100%)',
              color: 'var(--text-primary)'
            }}
          >
            <HeartPulse className="h-7 w-7" style={{ color: 'var(--accent-primary)' }} />
            <span className="text-base">我破防了 / 心动认输</span>
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              笑场、躲闪或说出禁词时点击
            </span>
          </button>

          <button
            type="button"
            onClick={() => void onAction('claim-hold')}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-5 py-3 text-sm transition cursor-pointer"
            style={{
              borderColor: remainingSec === 0 ? 'var(--accent-gold)' : 'var(--border-strong)',
              background:
                remainingSec === 0
                  ? 'color-mix(in srgb, var(--accent-gold) 18%, var(--bg-surface))'
                  : 'var(--bg-surface)',
              color: 'var(--text-primary)'
            }}
          >
            <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
            <span>
              {remainingSec === 0
                ? '时间到！克制者稳住全场（下轮赌注翻倍）'
                : '克制者稳住扛到结束（提前结算）'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // ==================== 阶段 4：单轮揭晓与奖励兑现 ====================
  return (
    <div className="space-y-4">
      {headerBar}

      <div className="cyber-card-glow rounded-3xl p-5 sm:p-6 space-y-4 text-center">
        <Flame className="mx-auto h-7 w-7" style={{ color: 'var(--accent-primary)' }} />
        <div className="space-y-1.5">
          <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
            {state.lastOutcome === 'broke'
              ? `${holder.name} 在第 ${state.lastSurvivedSec} 秒心动破防`
              : state.lastOutcome === 'held'
                ? `${holder.name} 稳如泰山扛过全场`
                : '本轮已温柔跳过'}
          </h3>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {state.lastOutcome === 'broke'
              ? `${teaser.name} 赢得 ${state.currentStake} 枚心动筹码`
              : state.lastOutcome === 'held'
                ? `攻守互换，下一轮赌注将翻倍至 ${Math.min(4, state.currentStake * 2)} 枚筹码`
                : '零压力跳过，准备进入下一轮攻守互换'}
          </p>
        </div>

        {state.visibleTactic && (
          <div
            className="rounded-2xl border p-3.5 text-left text-xs space-y-1"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)'
            }}
          >
            <div style={{ color: 'var(--accent-gold)' }}>
              本轮揭晓战术：{state.visibleTactic.title}
            </div>
            <div style={{ color: 'var(--text-secondary)' }}>{state.visibleTactic.detail}</div>
          </div>
        )}

        {state.lastReward && (
          <div
            className="rounded-2xl border p-4 text-left space-y-1.5"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-primary) 45%, var(--border-subtle))',
              background: 'color-mix(in srgb, var(--accent-primary) 10%, var(--bg-elevated))'
            }}
          >
            <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
              破防兑现奖励卡
            </div>
            <div className="text-base" style={{ color: 'var(--text-primary)' }}>
              {state.lastReward.title}
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {state.lastReward.detail}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => void onAction('next-round')}
          className="w-full max-w-xs mx-auto rounded-2xl border px-5 py-3 text-sm transition cursor-pointer"
          style={{
            borderColor: 'var(--accent-primary)',
            background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-surface))',
            color: 'var(--text-primary)'
          }}
        >
          {state.roundNumber >= state.targetRounds ? '查看最终战报' : '攻守互换 · 进入下一轮'}
        </button>
      </div>
    </div>
  );
}
