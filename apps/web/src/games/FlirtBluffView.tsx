import { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Eye,
  Flame,
  MessageCircleQuestion,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles
} from 'lucide-react';
import {
  getDuoTemperatureMeta,
  type DuoBoundaryTag,
  type FlirtBluffClientState,
  type FlirtBluffSeatId
} from '@xigames/games';
import { ConsentUnlockGate } from '../components/ConsentUnlockGate';
import { SecretCard } from '../components/SecretCard';

interface FlirtBluffViewProps {
  state: FlirtBluffClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

export function FlirtBluffView({ state, isAdmin, onAction, onRestart }: FlirtBluffViewProps) {
  const isOnline = state.playMode === 'online';
  const selfSeat: FlirtBluffSeatId = state.selfSeat ?? 'bottom';
  const [probeLeft, setProbeLeft] = useState<number>(state.config.probeDurationSec);

  useEffect(() => {
    if (state.stage !== 'judging' || !state.probeEndsAt) {
      setProbeLeft(state.config.probeDurationSec);
      return;
    }
    const update = () => {
      setProbeLeft(Math.max(0, Math.ceil((state.probeEndsAt! - Date.now()) / 1000)));
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [state.stage, state.probeEndsAt, state.config.probeDurationSec]);

  const handleToggleBoundary = (tag: DuoBoundaryTag) => {
    void onAction('toggle-boundary', { tag });
  };

  const handleConfirmConsent = () => {
    void onAction('confirm-consent', isOnline ? { seatId: selfSeat } : {});
  };

  // ==================== 阶段 1：共识解锁 ====================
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
              <Eye className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>真假诱惑 · 心跳测谎调情局</span>
            </div>
            <span
              className="rounded-full border px-3 py-1 text-xs"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-gold)' }}
            >
              最高温度：{tempMeta.label}
            </span>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            讲述者私密抽取「必须说真话」或「编造心动假话」底牌，测谎者追问试探并盲选真假；猜错受小挑逗，识破谎言触发真话补偿反杀
          </p>
        </div>

        <ConsentUnlockGate
          title="勾选私密禁区并长按开启测谎局"
          subtitle={
            isOnline
              ? '双方各自长按 2 秒确认准备就绪，命运底牌仅对讲述者可见'
              : '双方共同确认后长按 2 秒立即发牌'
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

  const teller = state.seats[state.tellerSeat];
  const guesser = state.seats[state.guesserSeat];
  const canTellerAct = !isOnline || selfSeat === state.tellerSeat || isAdmin;
  const canGuesserAct = !isOnline || selfSeat === state.guesserSeat || isAdmin;

  // ==================== 阶段 5：结束结算 ====================
  if (state.stage === 'finished') {
    const winnerText =
      state.winnerSeat === 'draw'
        ? '旗鼓相当 · 谁都没看透谁'
        : state.winnerSeat
          ? `${state.seats[state.winnerSeat].avatar} ${state.seats[state.winnerSeat].name} 赢得测谎调情局`
          : '对局已收官';

    return (
      <div className="space-y-4">
        <div className="cyber-card-glow rounded-3xl p-6 text-center space-y-4">
          <Award className="mx-auto h-8 w-8" style={{ color: 'var(--accent-gold)' }} />
          <div className="space-y-1.5">
            <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
              {winnerText}
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              心动筹码：{state.seats.bottom.name} {state.chips.bottom} : {state.chips.top}{' '}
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
              <span>再开一局真假诱惑</span>
            </button>
          )}
        </div>

        {state.history.length > 0 && (
          <div className="cyber-card rounded-3xl p-5 space-y-3">
            <div className="text-sm" style={{ color: 'var(--accent-gold)' }}>
              各轮测谎复盘
            </div>
            <div className="space-y-2">
              {state.history.map((item) => (
                <div
                  key={item.roundNumber}
                  className="rounded-2xl border px-3.5 py-2.5 text-xs space-y-1"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-primary)' }}>
                      第 {item.roundNumber} 轮 · {state.seats[item.tellerSeat].name} 讲述
                    </span>
                    <span style={{ color: 'var(--accent-gold)' }}>
                      {item.skipped
                        ? '温柔跳过'
                        : item.secretCard === 'truth'
                          ? '底牌：真心话'
                          : '底牌：心动假话'}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>{item.resolutionText}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== 顶部筹码与角色栏 ====================
  const headerBar = (
    <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span style={{ color: 'var(--text-secondary)' }}>
          第 {state.roundNumber} / {state.targetRounds} 轮
        </span>
        <span style={{ color: 'var(--accent-gold)' }}>
          讲述者：{teller.avatar} {teller.name} · 测谎者：{guesser.avatar} {guesser.name}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div
          className="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between"
          style={{
            borderColor:
              state.tellerSeat === 'bottom' ? 'var(--accent-primary)' : 'var(--border-subtle)',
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
              state.tellerSeat === 'top' ? 'var(--accent-primary)' : 'var(--border-subtle)',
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

  // 话题卡
  const topicCard = (
    <div className="cyber-card-glow rounded-3xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span style={{ color: 'var(--accent-gold)' }}>本轮暧昧话题</span>
        {state.stage === 'speaking' && !state.topicRerolled && (
          <button
            type="button"
            onClick={() => void onAction('reroll-topic')}
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 transition cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>换一题</span>
          </button>
        )}
      </div>
      <div className="text-base sm:text-lg leading-snug" style={{ color: 'var(--text-primary)' }}>
        {state.currentTopic.prompt}
      </div>
      <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
        追问灵感：{state.currentTopic.probeHint}
      </div>
    </div>
  );

  const secretLabel =
    state.visibleSecretCard === 'truth'
      ? '必须说真话 — 坦诚回答，哪怕让人心跳加速也别撒谎'
      : state.visibleSecretCard === 'lie'
        ? '必须编假话 — 一本正经编一个让人心动的甜言套路'
        : null;

  // ==================== 阶段 2：讲述者看底牌并作答 ====================
  if (state.stage === 'speaking') {
    return (
      <div className="space-y-4">
        {headerBar}
        {topicCard}

        {state.secretHiddenForViewer ? (
          <div className="cyber-card rounded-3xl p-5 text-center space-y-2">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              {teller.name} 正在查看命运底牌并组织语言
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              认真观察对方的眼神停顿与语气细节，说完后你将有 {state.config.probeDurationSec}{' '}
              秒追问时间
            </p>
          </div>
        ) : isOnline ? (
          <div
            className="cyber-card rounded-3xl p-5 space-y-2"
            style={{
              borderColor:
                state.visibleSecretCard === 'lie' ? 'var(--accent-primary)' : 'var(--accent-gold)'
            }}
          >
            <div
              className="flex items-center gap-1.5 text-xs"
              style={{ color: 'var(--accent-gold)' }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>你的命运底牌（仅你可见）</span>
            </div>
            <div className="text-base" style={{ color: 'var(--text-primary)' }}>
              {secretLabel}
            </div>
          </div>
        ) : (
          <SecretCard
            title={`${teller.name} 的命运底牌（长按查看）`}
            secretText={secretLabel}
            subtitle="仅由讲述者按住查看「真话 / 假话」，松手自动遮盖"
          />
        )}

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
            disabled={!canTellerAct}
            onClick={() => void onAction('finish-speaking')}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-3 text-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-default"
            style={{
              borderColor: 'var(--accent-primary)',
              background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-surface))',
              color: 'var(--text-primary)'
            }}
          >
            <MessageCircleQuestion className="h-4 w-4" />
            <span>我说完了 · 进入追问测谎</span>
          </button>
        </div>
      </div>
    );
  }

  // ==================== 阶段 3：限时追问与真假判定 ====================
  if (state.stage === 'judging') {
    return (
      <div className="space-y-4">
        {headerBar}
        {topicCard}

        <div className="cyber-card-glow rounded-3xl p-5 sm:p-6 space-y-4 text-center">
          <div className="text-xs" style={{ color: 'var(--accent-gold)' }}>
            追问盘查倒计时
          </div>
          <div className="text-3xl tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {probeLeft}s
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            请 {guesser.name} 追问细节、捕捉破绽，然后锁定你的判断
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={!canGuesserAct}
              onClick={() => void onAction('submit-guess', { guess: 'truth' })}
              className="rounded-2xl border px-4 py-4 text-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-default"
              style={{
                borderColor: 'var(--accent-gold)',
                background: 'color-mix(in srgb, var(--accent-gold) 15%, var(--bg-elevated))',
                color: 'var(--text-primary)'
              }}
            >
              你是真心的（真话）
            </button>
            <button
              type="button"
              disabled={!canGuesserAct}
              onClick={() => void onAction('submit-guess', { guess: 'lie' })}
              className="rounded-2xl border px-4 py-4 text-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-default"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-elevated))',
                color: 'var(--text-primary)'
              }}
            >
              你在套路我（假话）
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 阶段 4：翻牌揭晓与反杀/惩罚 ====================
  return (
    <div className="space-y-4">
      {headerBar}

      <div className="cyber-card-glow rounded-3xl p-5 sm:p-6 space-y-4 text-center">
        <Flame className="mx-auto h-7 w-7" style={{ color: 'var(--accent-primary)' }} />

        <div className="space-y-1.5">
          <div className="text-xs" style={{ color: 'var(--accent-gold)' }}>
            命运底牌揭晓：{state.visibleSecretCard === 'truth' ? '必须说真话' : '编造心动假话'}
          </div>
          <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
            {state.lastRecord?.skipped
              ? '本轮已温柔跳过'
              : state.lastRecord?.counterAttackTriggered
                ? '识破套路 · 触发反杀补偿'
                : state.lastRecord?.guessedCorrectly
                  ? '直觉满分 · 判定成功'
                  : '判定失误 · 落入心动套路'}
          </h3>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {state.lastRecord?.resolutionText}
          </p>
        </div>

        {state.lastPenalty && (
          <div
            className="rounded-2xl border p-4 text-left space-y-1.5"
            style={{
              borderColor: 'var(--accent-primary)',
              background: 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated))'
            }}
          >
            <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
              猜错小挑逗卡
            </div>
            <div className="text-base" style={{ color: 'var(--text-primary)' }}>
              {state.lastPenalty.title}
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {state.lastPenalty.detail}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => void onAction('next-round')}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border px-6 py-3 text-sm transition cursor-pointer"
          style={{
            borderColor: 'var(--accent-primary)',
            background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-surface))',
            color: 'var(--text-primary)'
          }}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>
            {state.roundNumber >= state.targetRounds ? '查看最终战报' : '攻守互换 · 下一轮'}
          </span>
        </button>
      </div>
    </div>
  );
}
