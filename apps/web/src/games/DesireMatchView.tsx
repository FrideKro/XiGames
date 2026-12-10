import { useMemo } from 'react';
import {
  CheckCircle2,
  EyeOff,
  Flame,
  Gift,
  Heart,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Undo2
} from 'lucide-react';
import {
  DESIRE_CATEGORY_META,
  getDuoTemperatureMeta,
  type DesireCardCategory,
  type DesireChoice,
  type DesireMatchClientState,
  type DesireMatchSeatId,
  type DuoBoundaryTag
} from '@xigames/games';
import { ConsentUnlockGate } from '../components/ConsentUnlockGate';
import { SplitScreenLayout } from '../components/SplitScreenLayout';

interface DesireMatchViewProps {
  state: DesireMatchClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

const CATEGORIES: DesireCardCategory[] = ['romance', 'sensory', 'roleplay', 'intimate'];

export function DesireMatchView({ state, isAdmin, onAction, onRestart }: DesireMatchViewProps) {
  const isOnline = state.playMode === 'online';
  const isPass = state.playMode === 'pass';
  const isSplit = state.playMode === 'split';

  const activeSeat: DesireMatchSeatId = isPass
    ? state.activePassSeat
    : (state.selfSeat ?? 'bottom');

  const currentCardForSeat = useMemo(() => {
    const getNextCard = (seatId: DesireMatchSeatId) => {
      if (isSplit) {
        const idx = state.progress[seatId].answered;
        return state.deck[idx] ?? null;
      }
      return state.deck.find((c) => !state.myChoices[c.id]) ?? null;
    };
    return {
      bottom: getNextCard('bottom'),
      top: getNextCard('top')
    };
  }, [isSplit, state.deck, state.myChoices, state.progress]);

  const handleToggleBoundary = (tag: DuoBoundaryTag, seatId?: DesireMatchSeatId) => {
    void onAction('toggle-boundary', { tag, ...(seatId ? { seatId } : {}) });
  };

  const handleConfirmConsent = (seatId?: DesireMatchSeatId) => {
    void onAction('confirm-consent', seatId ? { seatId } : {});
  };

  const handleChoice = (cardId: string, choice: DesireChoice, seatId?: DesireMatchSeatId) => {
    void onAction('submit-choice', { cardId, choice, ...(seatId ? { seatId } : {}) });
  };

  // ==================== 阶段 1：开局共识与禁区静默屏蔽 ====================
  if (state.stage === 'consent') {
    const confirmedCount =
      (state.consentConfirmed.bottom ? 1 : 0) + (state.consentConfirmed.top ? 1 : 0);
    const selfConfirmed = state.selfSeat ? state.consentConfirmed[state.selfSeat] : false;
    const maxTempMeta = getDuoTemperatureMeta(state.config.maxTemperature);

    return (
      <div className="space-y-4">
        <div className="cyber-card rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex items-center gap-2 text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              <Heart className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>双盲欲望单 · 开局边界对齐</span>
            </div>
            <span
              className="rounded-full border px-3 py-1 text-xs"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--accent-gold)'
              }}
            >
              最高温度：{maxTempMeta.label}
            </span>
          </div>

          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            每人独立秘密表态，结算页只展示双方都心动的双向共振卡片，任何单方面勾选都不会暴露给对方
          </p>

          {state.mergedBoundaryCount > 0 && (
            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)'
              }}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
              <span>当前已静默屏蔽 {state.mergedBoundaryCount} 类禁区标签（不显示是谁勾选）</span>
            </div>
          )}
        </div>

        <ConsentUnlockGate
          title="勾选私密禁区并长按解锁牌堆"
          subtitle={
            isOnline
              ? '先按需划掉不想出现的方向，再各自长按 2 秒确认开启双盲探索'
              : '双方共同确认屏蔽项后，长按 2 秒立即生成专属心愿牌堆'
          }
          confirmedCount={confirmedCount}
          requiredCount={isOnline ? 2 : 1}
          selfConfirmed={isOnline ? selfConfirmed : false}
          showBoundaries
          selectedBoundaries={state.myBoundaries}
          onToggleBoundary={(tag) => handleToggleBoundary(tag, isOnline ? undefined : activeSeat)}
          onConfirm={() =>
            handleConfirmConsent(isOnline ? (state.selfSeat ?? undefined) : undefined)
          }
        />
      </div>
    );
  }

  // ==================== 阶段 2：单机轮流持机交机防偷看屏 ====================
  if (state.stage === 'handoff') {
    return (
      <div className="cyber-card-glow rounded-3xl p-6 sm:p-8 text-center space-y-5">
        <div
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border"
          style={{
            borderColor: 'var(--border-strong)',
            background: 'var(--bg-elevated)'
          }}
        >
          <EyeOff className="h-6 w-6" style={{ color: 'var(--accent-gold)' }} />
        </div>

        <div className="space-y-2">
          <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
            {state.seats.bottom.name} 已完成全部秘密表态
          </h3>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            请将手机交给 {state.seats.top.name}，已自动隐藏上一位的所有选择，确保零偷看
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onAction('confirm-handoff')}
          className="w-full max-w-xs mx-auto rounded-2xl border px-5 py-3.5 text-sm transition cursor-pointer"
          style={{
            borderColor: 'var(--accent-primary)',
            background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-elevated))',
            color: 'var(--text-primary)'
          }}
        >
          我是 {state.seats.top.name}，开始我的表态
        </button>
      </div>
    );
  }

  // ==================== 阶段 3：双盲滑卡表态 ====================
  if (state.stage === 'swiping') {
    const renderSwipePanel = (seatId: DesireMatchSeatId, compact = false) => {
      const seat = state.seats[seatId];
      const prog = state.progress[seatId];
      const card = currentCardForSeat[seatId];
      const chipsLeft = state.curiosityChipsLeft[seatId];

      if (prog.done || !card) {
        return (
          <div className="cyber-card rounded-3xl p-5 text-center space-y-3">
            <CheckCircle2 className="mx-auto h-7 w-7" style={{ color: 'var(--accent-gold)' }} />
            <div className="text-base" style={{ color: 'var(--text-primary)' }}>
              {seat.name} 已完成全部 {prog.total} 张表态
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              等待另一方滑完后同步揭晓双向共振清单
            </p>
          </div>
        );
      }

      const catMeta = DESIRE_CATEGORY_META[card.category];
      const tempMeta = getDuoTemperatureMeta(card.temperature);

      return (
        <div
          className={`cyber-card-glow rounded-3xl ${compact ? 'p-4 space-y-3' : 'p-5 sm:p-6 space-y-4'}`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--text-secondary)' }}>
              {seat.avatar} {seat.name} · 第 {prog.answered + 1} / {prog.total} 张
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className="rounded-full border px-2.5 py-0.5 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--accent-gold)'
                }}
              >
                {catMeta.label}
              </span>
              <span
                className="rounded-full border px-2.5 py-0.5 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--accent-primary)'
                }}
              >
                {tempMeta.shortLabel}
              </span>
            </div>
          </div>

          {/* 进度条 */}
          <div
            className="h-1.5 w-full overflow-hidden rounded-full"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.round((prog.answered / Math.max(1, prog.total)) * 100)}%`,
                background: 'linear-gradient(90deg, var(--accent-gold), var(--accent-primary))'
              }}
            />
          </div>

          {/* 心愿卡正文 */}
          <div
            className="rounded-2xl border p-4 sm:p-5 space-y-2"
            style={{
              borderColor: 'var(--border-strong)',
              background: 'var(--bg-elevated)'
            }}
          >
            <div
              className="text-base sm:text-lg leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              {card.title}
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {card.description}
            </p>
          </div>

          {/* 三态表态按钮 */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => handleChoice(card.id, 'skip', isSplit ? seatId : undefined)}
              className="rounded-2xl border px-3 py-3 text-sm transition cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-secondary)'
              }}
            >
              先跳过
            </button>
            <button
              type="button"
              onClick={() => handleChoice(card.id, 'maybe', isSplit ? seatId : undefined)}
              className="rounded-2xl border px-3 py-3 text-sm transition cursor-pointer"
              style={{
                borderColor: 'color-mix(in srgb, var(--accent-gold) 45%, var(--border-subtle))',
                background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-surface))',
                color: 'var(--accent-gold)'
              }}
            >
              看氛围
            </button>
            <button
              type="button"
              onClick={() => handleChoice(card.id, 'want', isSplit ? seatId : undefined)}
              className="rounded-2xl border px-3 py-3 text-sm transition cursor-pointer"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-surface))',
                color: 'var(--text-primary)'
              }}
            >
              很想试
            </button>
          </div>

          {/* 撤回 + 好奇筹码 */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <button
              type="button"
              disabled={prog.answered === 0}
              onClick={() => void onAction('undo-choice', isSplit ? { seatId } : {})}
              className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-default"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)'
              }}
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>撤回上一张</span>
            </button>

            <span style={{ color: 'var(--text-muted)' }}>好奇筹码剩余：{chipsLeft} 枚</span>
          </div>
        </div>
      );
    };

    if (isSplit) {
      return (
        <SplitScreenLayout
          topHalf={renderSwipePanel('top', true)}
          centerBar={
            <div
              className="flex items-center justify-between text-xs px-2"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>
                {state.seats.top.name}：{state.progress.top.answered}/{state.progress.top.total}
              </span>
              <span style={{ color: 'var(--accent-gold)' }}>双盲独立滑卡中</span>
              <span>
                {state.seats.bottom.name}：{state.progress.bottom.answered}/
                {state.progress.bottom.total}
              </span>
            </div>
          }
          bottomHalf={renderSwipePanel('bottom', true)}
        />
      );
    }

    const partnerSeat: DesireMatchSeatId = activeSeat === 'bottom' ? 'top' : 'bottom';
    const partnerProgress = state.progress[partnerSeat];

    return (
      <div className="space-y-4">
        {isOnline && (
          <div
            className="cyber-card flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span>
              对方进度：{state.seats[partnerSeat].avatar} {state.seats[partnerSeat].name}{' '}
              {partnerProgress.answered} / {partnerProgress.total}
            </span>
            <span
              style={{ color: partnerProgress.done ? 'var(--accent-gold)' : 'var(--text-muted)' }}
            >
              {partnerProgress.done ? '对方已表态完成' : '正在秘密滑卡'}
            </span>
          </div>
        )}

        {renderSwipePanel(activeSeat)}

        {state.curiosityChipsLeft[activeSeat] > 0 && (
          <div className="cyber-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--accent-gold)' }}>
                <Sparkles className="h-3.5 w-3.5" />
                <span>好奇信号筹码（查某分类当前命中数，不泄露具体卡片）</span>
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                剩余 {state.curiosityChipsLeft[activeSeat]} 枚
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    void onAction('use-curiosity-chip', {
                      category: cat,
                      ...(isOnline ? {} : { seatId: activeSeat })
                    })
                  }
                  className="rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)'
                  }}
                >
                  探查「{DESIRE_CATEGORY_META[cat].label}」
                </button>
              ))}
            </div>
            {state.myCuriosityPeeks.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {state.myCuriosityPeeks.map((peek) => (
                  <span
                    key={peek.id}
                    className="rounded-full border px-3 py-1 text-xs"
                    style={{
                      borderColor: 'var(--accent-gold)',
                      color: 'var(--accent-gold)'
                    }}
                  >
                    {DESIRE_CATEGORY_META[peek.category].label}：已共振 {peek.matchCount} 条
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ==================== 阶段 4 & 5：双向共振清单、今晚行动盲盒与结算 ====================
  const strongResonances = state.resonances.filter((r) => r.level === 'strong');
  const warmResonances = state.resonances.filter((r) => r.level === 'warm');

  return (
    <div className="space-y-4">
      <div className="cyber-card-glow rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-lg" style={{ color: 'var(--text-primary)' }}>
            <Flame className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
            <span>{state.stage === 'finished' ? '今晚隐秘共振纪念单' : '双向隐秘共振清单'}</span>
          </div>
          <span
            className="rounded-full border px-3 py-1 text-xs"
            style={{
              borderColor: 'var(--accent-gold)',
              color: 'var(--accent-gold)'
            }}
          >
            共命中 {state.resonances.length} 项（双双想试 {strongResonances.length} · 氛围契合{' '}
            {warmResonances.length}）
          </span>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          以下仅展示双方同时心动的项目，未命中的单方面选项已永久隐藏
        </p>

        {/* 今晚行动盲盒 */}
        {state.resonances.length > 0 && (
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-primary) 45%, var(--border-subtle))',
              background:
                'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated)) 0%, var(--bg-elevated) 100%)'
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex items-center gap-2 text-sm"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Gift className="h-4 w-4" />
                <span>今晚行动盲盒</span>
              </div>
              {state.stage === 'reveal' && (
                <button
                  type="button"
                  onClick={() => void onAction('draw-blind-box')}
                  className="rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
                  style={{
                    borderColor: 'var(--accent-primary)',
                    background: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-surface))',
                    color: 'var(--text-primary)'
                  }}
                >
                  {state.blindBoxCard ? '换抽一张盲盒' : '随机抽取今晚盲盒'}
                </button>
              )}
            </div>

            {state.blindBoxCard ? (
              <div className="space-y-2">
                <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                  {state.blindBoxCard.title}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {state.blindBoxCard.description}
                </p>
                {state.stage === 'reveal' && (
                  <button
                    type="button"
                    onClick={() =>
                      void onAction('redeem-blind-box', { cardId: state.blindBoxCard?.id })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
                    style={{
                      borderColor: 'var(--accent-gold)',
                      color: 'var(--accent-gold)'
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>标记这项今晚已兑现</span>
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                点击右上角按钮，从你们的共振清单里随机抽出 1 项作为今晚的特别兑现
              </p>
            )}
          </div>
        )}
      </div>

      {/* 共振卡片列表 */}
      {state.resonances.length === 0 ? (
        <div className="cyber-card rounded-3xl p-6 text-center space-y-2">
          <div className="text-base" style={{ color: 'var(--text-primary)' }}>
            本轮刚好错开，没有同时命中的卡片
          </div>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            可以换一个主题包或调低一档温度重新探索，轻松慢热同样迷人
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {state.resonances.map((item) => {
            const catMeta = DESIRE_CATEGORY_META[item.card.category];
            return (
              <div
                key={item.card.id}
                className="cyber-card rounded-2xl p-4 space-y-2"
                style={{
                  borderColor:
                    item.level === 'strong'
                      ? 'color-mix(in srgb, var(--accent-primary) 42%, var(--border-subtle))'
                      : 'var(--border-subtle)'
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className="rounded-full border px-2.5 py-0.5"
                    style={{
                      borderColor:
                        item.level === 'strong' ? 'var(--accent-primary)' : 'var(--accent-gold)',
                      color:
                        item.level === 'strong' ? 'var(--accent-primary)' : 'var(--accent-gold)'
                    }}
                  >
                    {item.level === 'strong' ? '双双很想试' : '氛围共振'}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>{catMeta.label}</span>
                </div>
                <div className="text-sm leading-snug" style={{ color: 'var(--text-primary)' }}>
                  {item.card.title}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {item.card.description}
                </p>
                {item.redeemed && (
                  <div
                    className="inline-flex items-center gap-1 text-xs"
                    style={{ color: 'var(--accent-gold)' }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>已标记兑现</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 底部操作栏 */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {state.stage === 'reveal' && (
          <button
            type="button"
            onClick={() => void onAction('finish-session')}
            className="rounded-2xl border px-4 py-2.5 text-sm transition cursor-pointer"
            style={{
              borderColor: 'var(--accent-gold)',
              background: 'color-mix(in srgb, var(--accent-gold) 14%, var(--bg-surface))',
              color: 'var(--text-primary)'
            }}
          >
            保存本局共振记录
          </button>
        )}
        {isAdmin && state.stage === 'finished' && (
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm transition cursor-pointer"
            style={{
              borderColor: 'var(--accent-primary)',
              background: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-surface))',
              color: 'var(--text-primary)'
            }}
          >
            <RotateCcw className="h-4 w-4" />
            <span>再探索一局</span>
          </button>
        )}
      </div>
    </div>
  );
}
