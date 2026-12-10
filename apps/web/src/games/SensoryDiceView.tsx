import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Dices,
  Flame,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Timer,
  TrendingUp
} from 'lucide-react';
import {
  DUO_TEMPERATURES,
  getDuoTemperatureMeta,
  SENSORY_DIE_SLOT_LABELS,
  type DuoBoundaryTag,
  type DuoTemperature,
  type SensoryDiceClientState,
  type SensoryDiceSeatId,
  type SensoryDieSlot
} from '@xigames/games';
import { ConsentUnlockGate } from '../components/ConsentUnlockGate';

interface SensoryDiceViewProps {
  state: SensoryDiceClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

export function SensoryDiceView({ state, isAdmin, onAction, onRestart }: SensoryDiceViewProps) {
  const isOnline = state.playMode === 'online';
  const scene = state.config.scene;
  const slotLabels = SENSORY_DIE_SLOT_LABELS[scene];
  const selfSeat: SensoryDiceSeatId = state.selfSeat ?? 'bottom';

  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const [rerollPickerOpen, setRerollPickerOpen] = useState(false);

  // 每次新掷骰或切换阶段重置本地倒计时
  const rollKey = state.currentRoll
    ? `${state.currentRoll.roundNumber}-${state.currentRoll.rolledAt}-${state.currentRoll.durationSec}-${state.currentRoll.rerollCount}`
    : 'none';

  useEffect(() => {
    setCountdownLeft(null);
    setRerollPickerOpen(false);
  }, [rollKey, state.stage]);

  useEffect(() => {
    if (countdownLeft === null || countdownLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setCountdownLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdownLeft]);

  const handleToggleBoundary = (tag: DuoBoundaryTag) => {
    void onAction('toggle-boundary', { tag });
  };

  const handleToggleFace = (faceId: string) => {
    void onAction('toggle-block-face', { faceId });
  };

  const handleConfirmConsent = () => {
    void onAction('confirm-consent', isOnline ? { seatId: selfSeat } : {});
  };

  // ==================== 阶段 1：开局边界屏蔽与解锁 ====================
  if (state.stage === 'consent') {
    const confirmedCount =
      (state.consentConfirmed.bottom ? 1 : 0) + (state.consentConfirmed.top ? 1 : 0);
    const selfConfirmed = state.selfSeat ? state.consentConfirmed[state.selfSeat] : false;
    const actionFaces = state.availableBlockableFaces.filter((f) => f.slot === 'action');
    const targetFaces = state.availableBlockableFaces.filter((f) => f.slot === 'target');

    return (
      <div className="space-y-4">
        <div className="cyber-card rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex items-center gap-2 text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              <Dices className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>微醺三面骰 · 牌桌边界设定</span>
            </div>
            <span
              className="rounded-full border px-3 py-1 text-xs"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--accent-gold)'
              }}
            >
              {scene === 'online' ? '线上声控指令骰' : '线下感官三面骰'}
            </span>
          </div>

          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            开局可私密划掉不想出现的具体{slotLabels.action}或{slotLabels.target}
            ，系统自动静默剔除，不暴露是谁划掉的
          </p>

          {/* 具体骰面私密屏蔽 */}
          <div className="space-y-2.5 pt-1">
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              可选划掉不想出现的{slotLabels.action}（点击切换）
            </div>
            <div className="flex flex-wrap gap-2">
              {actionFaces.map((face) => {
                const blocked = state.myBlockedFaceIds.includes(face.id);
                return (
                  <button
                    key={face.id}
                    type="button"
                    onClick={() => handleToggleFace(face.id)}
                    className="rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
                    style={{
                      borderColor: blocked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background: blocked
                        ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                        : 'var(--bg-elevated)',
                      color: blocked ? 'var(--accent-primary)' : 'var(--text-secondary)'
                    }}
                  >
                    {blocked ? `已划掉 · ${face.label}` : face.label}
                  </button>
                );
              })}
            </div>

            <div className="text-xs pt-1" style={{ color: 'var(--text-secondary)' }}>
              可选划掉不想出现的{slotLabels.target}（点击切换）
            </div>
            <div className="flex flex-wrap gap-2">
              {targetFaces.map((face) => {
                const blocked = state.myBlockedFaceIds.includes(face.id);
                return (
                  <button
                    key={face.id}
                    type="button"
                    onClick={() => handleToggleFace(face.id)}
                    className="rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
                    style={{
                      borderColor: blocked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background: blocked
                        ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                        : 'var(--bg-elevated)',
                      color: blocked ? 'var(--accent-primary)' : 'var(--text-secondary)'
                    }}
                  >
                    {blocked ? `已划掉 · ${face.label}` : face.label}
                  </button>
                );
              })}
            </div>
          </div>

          {state.mergedBlockedCount > 0 && (
            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)'
              }}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
              <span>已静默生效 {state.mergedBlockedCount} 项边界屏蔽</span>
            </div>
          )}
        </div>

        <ConsentUnlockGate
          title="确认安全边界并开启暖木牌桌"
          subtitle={
            isOnline
              ? '双方各自长按 2 秒确认已准备好进入感官掷骰互动'
              : '双方共同确认后长按 2 秒立即进入暖木牌桌'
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

  const tempMeta = getDuoTemperatureMeta(state.currentTemperature);

  // ==================== 阶段 3：结束结算 ====================
  if (state.stage === 'finished') {
    return (
      <div className="space-y-4">
        <div className="cyber-card-glow rounded-3xl p-6 text-center space-y-4">
          <Flame className="mx-auto h-8 w-8" style={{ color: 'var(--accent-primary)' }} />
          <div className="space-y-1.5">
            <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
              本局微醺感官剧本已收官
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              共完成 {state.completedRounds} 轮互动 · 最终温度「{tempMeta.label}」· 热度{' '}
              {state.heatMeter}%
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
              <span>再开一局三面骰</span>
            </button>
          )}
        </div>

        {state.history.length > 0 && (
          <div className="cyber-card rounded-3xl p-5 space-y-3">
            <div className="text-sm" style={{ color: 'var(--accent-gold)' }}>
              今晚掷骰记忆回放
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
                      第 {item.roundNumber} 轮 · {item.actorName} → {item.receiverName}
                    </span>
                    <span
                      style={{ color: item.skipped ? 'var(--text-muted)' : 'var(--accent-gold)' }}
                    >
                      {item.skipped
                        ? '温柔跳过'
                        : getDuoTemperatureMeta(item.temperature).shortLabel}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>{item.summary}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== 阶段 2：暖木牌桌掷骰与筹码反制 ====================
  const activeActor = state.seats[state.activeActorSeat];
  const roll = state.currentRoll;
  const canRoll = !isOnline || selfSeat === state.activeActorSeat || isAdmin;
  const activeChipSeat: SensoryDiceSeatId = isOnline ? selfSeat : state.activeActorSeat;
  const myChips = state.chipsLeft[activeChipSeat];

  const diceCards: Array<{
    slot: SensoryDieSlot;
    label: string;
    value: string;
    detail: string;
  }> = roll
    ? [
        {
          slot: 'action',
          label: slotLabels.action,
          value: roll.action.label,
          detail: roll.action.detail
        },
        {
          slot: 'target',
          label: slotLabels.target,
          value: roll.target.label,
          detail: roll.target.detail
        },
        {
          slot: 'manner',
          label: slotLabels.manner,
          value: roll.manner.label,
          detail: roll.manner.detail
        },
        ...(roll.condition
          ? [
              {
                slot: 'condition' as const,
                label: slotLabels.condition,
                value: roll.condition.label,
                detail: roll.condition.detail
              }
            ]
          : [])
      ]
    : [];

  return (
    <div className="space-y-4">
      {/* 氛围温度计面板 */}
      <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-primary)' }}>
            <Flame className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <span>
              氛围温度：{tempMeta.label}（{state.heatMeter}%）
            </span>
          </div>
          <span style={{ color: 'var(--text-secondary)' }}>
            第 {state.roundNumber} 轮 · 已完成 {state.completedRounds} / {state.targetRounds}
          </span>
        </div>

        <div
          className="h-2 w-full overflow-hidden rounded-full"
          style={{ background: 'var(--bg-elevated)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${state.heatMeter}%`,
              background: 'linear-gradient(90deg, var(--accent-gold), var(--accent-primary))'
            }}
          />
        </div>

        {/* 温度快捷切换 + 筹码状态 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {DUO_TEMPERATURES.map((t) => {
              const active = t.id === state.currentTemperature;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    void onAction('set-temperature', { temperature: t.id as DuoTemperature })
                  }
                  className="rounded-xl border px-2.5 py-1 text-xs transition cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: active
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                      : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)'
                  }}
                >
                  {t.shortLabel}
                </button>
              );
            })}
          </div>

          <div
            className="flex items-center gap-3 text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span>
              {state.seats.bottom.avatar} {state.seats.bottom.name}：{state.chipsLeft.bottom} 筹码
            </span>
            <span>
              {state.seats.top.avatar} {state.seats.top.name}：{state.chipsLeft.top} 筹码
            </span>
          </div>
        </div>
      </div>

      {/* 抛骰区 / 骰面结果区 */}
      {state.turnPhase === 'ready-to-roll' || !roll ? (
        <div className="cyber-card-glow rounded-3xl p-6 sm:p-8 text-center space-y-5">
          <div className="space-y-1.5">
            <div className="text-xs" style={{ color: 'var(--accent-gold)' }}>
              本轮执骰方
            </div>
            <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
              {activeActor.avatar} {activeActor.name}
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {scene === 'online'
                ? '点击投掷暖木声控骰，随机组合语气、内容指令与附加限制'
                : '点击投掷暖木三面骰，随机组合动作、部位与方式时长'}
            </p>
          </div>

          <button
            type="button"
            disabled={!canRoll}
            onClick={() => void onAction('roll-dice')}
            className="inline-flex items-center justify-center gap-2.5 rounded-2xl border px-7 py-4 text-base transition cursor-pointer disabled:opacity-50 disabled:cursor-default"
            style={{
              borderColor: 'var(--accent-primary)',
              background:
                'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 24%, var(--bg-elevated)) 0%, color-mix(in srgb, var(--accent-gold) 18%, var(--bg-elevated)) 100%)',
              color: 'var(--text-primary)'
            }}
          >
            <Dices className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
            <span>{canRoll ? '投掷暖木感官骰' : `等待 ${activeActor.name} 抛骰`}</span>
          </button>
        </div>
      ) : (
        <div className="cyber-card-glow rounded-3xl p-5 sm:p-6 space-y-5">
          {/* 执行者 -> 体验者横幅 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              {state.seats[roll.actorSeat].avatar} {state.seats[roll.actorSeat].name} 对{' '}
              {state.seats[roll.receiverSeat].avatar} {state.seats[roll.receiverSeat].name} 执行
            </div>
            <div className="flex items-center gap-2 text-xs">
              {roll.reversed && (
                <span
                  className="rounded-full border px-2.5 py-0.5"
                  style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                >
                  已攻守反转
                </span>
              )}
              {roll.upgraded && (
                <span
                  className="rounded-full border px-2.5 py-0.5"
                  style={{ borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }}
                >
                  已升级加码
                </span>
              )}
            </div>
          </div>

          {/* 3~4 枚暖木雕刻骰子 */}
          <div
            className={`grid gap-3 ${diceCards.length === 4 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}
          >
            {diceCards.map((die) => (
              <div
                key={die.slot}
                className="rounded-2xl border p-4 space-y-2"
                style={{
                  borderColor: 'color-mix(in srgb, var(--accent-gold) 38%, var(--border-subtle))',
                  background:
                    'linear-gradient(145deg, var(--bg-elevated) 0%, color-mix(in srgb, var(--accent-gold) 8%, var(--bg-surface)) 100%)'
                }}
              >
                <div className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                  {die.label}
                </div>
                <div className="text-base sm:text-lg" style={{ color: 'var(--text-primary)' }}>
                  {die.value}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {die.detail}
                </p>
              </div>
            ))}
          </div>

          {/* 现场倒计时助手 */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)'
            }}
          >
            <div
              className="flex items-center gap-2 text-sm"
              style={{ color: 'var(--text-primary)' }}
            >
              <Timer className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
              <span>
                {countdownLeft === null
                  ? `建议时长：${roll.durationSec} 秒`
                  : countdownLeft > 0
                    ? `倒计时进行中：${countdownLeft} 秒`
                    : '倒计时结束 · 慢慢睁开眼睛'}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setCountdownLeft(
                  countdownLeft !== null && countdownLeft > 0 ? null : roll.durationSec
                )
              }
              className="rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
              style={{
                borderColor: 'var(--accent-gold)',
                color: 'var(--accent-gold)'
              }}
            >
              {countdownLeft !== null && countdownLeft > 0
                ? '重置计时'
                : `开始 ${roll.durationSec}s 倒计时`}
            </button>
          </div>

          {/* 战术木质筹码反制栏 */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--accent-gold)' }}>
                <Sparkles className="h-3.5 w-3.5" />
                <span>战术木质筹码反制（消耗 1 枚）</span>
              </span>
              <span style={{ color: 'var(--text-muted)' }}>可用筹码：{myChips} 枚</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={myChips <= 0}
                onClick={() => setRerollPickerOpen((prev) => !prev)}
                className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-default"
                style={{
                  borderColor: rerollPickerOpen ? 'var(--accent-gold)' : 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>重掷单骰</span>
              </button>

              <button
                type="button"
                disabled={myChips <= 0}
                onClick={() =>
                  void onAction('use-chip', {
                    chipType: 'reverse-role',
                    ...(isOnline ? {} : { seatId: activeChipSeat })
                  })
                }
                className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-default"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span>攻守反转</span>
              </button>

              <button
                type="button"
                disabled={myChips <= 0 || roll.upgraded}
                onClick={() =>
                  void onAction('use-chip', {
                    chipType: 'upgrade-roll',
                    ...(isOnline ? {} : { seatId: activeChipSeat })
                  })
                }
                className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-default"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                <span>升级加码</span>
              </button>
            </div>

            {rerollPickerOpen && (
              <div className="flex flex-wrap gap-2 pt-1">
                {diceCards.map((die) => (
                  <button
                    key={die.slot}
                    type="button"
                    onClick={() => {
                      setRerollPickerOpen(false);
                      void onAction('use-chip', {
                        chipType: 'reroll-die',
                        die: die.slot,
                        ...(isOnline ? {} : { seatId: activeChipSeat })
                      });
                    }}
                    className="rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
                    style={{
                      borderColor: 'var(--accent-gold)',
                      background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-surface))',
                      color: 'var(--text-primary)'
                    }}
                  >
                    重掷「{die.label}」
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 兑现完成 / 温柔跳过 */}
          <div className="grid grid-cols-2 gap-3 pt-1">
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
              onClick={() => void onAction('complete-round')}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-3 text-sm transition cursor-pointer"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-surface))',
                color: 'var(--text-primary)'
              }}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>完成兑现 · 下一轮</span>
            </button>
          </div>
        </div>
      )}

      {/* 底部提前收尾入口 */}
      {state.completedRounds > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void onAction('finish-session')}
            className="rounded-xl border px-3.5 py-2 text-xs transition cursor-pointer"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)'
            }}
          >
            提前温柔收官并保存记录
          </button>
        </div>
      )}
    </div>
  );
}
