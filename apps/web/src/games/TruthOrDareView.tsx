import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  HeartHandshake,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles
} from 'lucide-react';
import { motion } from 'motion/react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type { TruthOrDareClientState } from '@xigames/games';
import { SecretCard } from '../components/SecretCard';
import { CountdownBadge } from '../components/CountdownBadge';
import { ConsentUnlockGate } from '../components/ConsentUnlockGate';
import { LuckyWheel, type LuckyWheelItem } from '../components/LuckyWheel';
import { PenaltyDrawCard } from '../components/PenaltyDrawCard';
import { UserAvatar } from '../components/UserAvatar';

interface TruthOrDareViewProps {
  state: TruthOrDareClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}

const TRUTH_MODES = {
  classic: ['AI 定制模式', '坦白回答问题'],
  guess: ['真心话 · 全员竞猜', '秘密作答，全桌来猜'],
  proxy: ['选择题补刀', '代答与主角分别选答案'],
  oral: ['口头补刀', '代答与主角依次口述'],
  bluff: ['真假回答', '先定真假，再骗过全桌']
} as const;

const SPIN_LABEL: Record<TruthOrDareClientState['config']['spinMode'], string> = {
  fair: '公平轮转',
  random: '普通随机',
  weighted: '权重随机'
};

const RELATION_LABEL: Record<TruthOrDareClientState['config']['relation'], string> = {
  friends: '饭局熟人',
  besties: '老友死党',
  couple: '夫妻情侣',
  drinking: '微醺酒局'
};

const INTENSITY_LABEL: Record<TruthOrDareClientState['config']['intensity'], string> = {
  mild: '饭局热身',
  flirt: '微醺撩拨',
  spicy: '熟人高能',
  intimate: '深夜放飞'
};

const SCENE_LABEL: Record<TruthOrDareClientState['config']['scene'], string> = {
  both: '线下+连麦通用',
  offline: '面对面贴贴',
  online: '线上语音连麦'
};

const ORIGIN_LABEL: Record<'ai' | 'builtin' | 'ai-fallback', string> = {
  ai: 'AI 实时定制',
  builtin: '精选内置题库',
  'ai-fallback': '降级精选题库'
};

export function TruthOrDareView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction
}: TruthOrDareViewProps) {
  const [busy, setBusy] = useState(false);
  const [wheelSettledSeq, setWheelSettledSeq] = useState(state.spinSeq);
  const [showHistory, setShowHistory] = useState(false);
  const [nomination, setNomination] = useState<{ seq: number; id: string }>();
  const targetPlayerId =
    isAdmin && !state.isDuoMode && nomination?.seq === state.spinSeq ? nomination.id : '';
  const mountedSeqRef = useRef(state.spinSeq);

  useEffect(() => {
    // 初次挂载已在某个状态中不阻塞展示；新转动时由转盘动画结束后释放
    if (state.spinSeq === mountedSeqRef.current) {
      setWheelSettledSeq(state.spinSeq);
    }
  }, [state.spinSeq]);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const wheelItems: LuckyWheelItem[] = useMemo(() => {
    const orderedIds =
      state.wheelPlayerIds.length > 0 && state.stage !== 'idle'
        ? state.wheelPlayerIds
        : players.map((p) => p.id);

    const list: LuckyWheelItem[] = [];
    for (const id of orderedIds) {
      const p = playerMap.get(id);
      if (p) {
        list.push({ id: p.id, userId: p.userId, label: p.name, avatar: p.avatar });
      }
    }
    return list.length >= 2
      ? list
      : players.map((p) => ({ id: p.id, userId: p.userId, label: p.name, avatar: p.avatar }));
  }, [players, playerMap, state.wheelPlayerIds, state.stage]);

  const selectedPlayer = state.selectedPlayerId ? playerMap.get(state.selectedPlayerId) : undefined;

  const mode = state.config.truthMode ?? 'classic';
  const guessing = mode === 'guess' || mode === 'bluff';
  const canReroll =
    !state.interaction || ['proxy', 'answer', 'speak', 'vote'].includes(state.interaction.phase);
  const revealed = state.interaction?.phase === 'revealed';
  const canSpinNow = state.stage === 'idle' && (isAdmin || state.canSpin);
  const canActCurrent = isAdmin || state.canActCurrent || state.selectedPlayerId === selfPlayerId;
  const isWheelAnimating =
    !state.isDuoMode && state.stage === 'choosing' && wheelSettledSeq < state.spinSeq;
  const activeIntensity = state.currentPrompt?.intensity ?? state.effectiveIntensity;
  const needsConsentGate =
    !state.consentUnlocked &&
    (activeIntensity === 'intimate' ||
      (state.config.relation === 'couple' && activeIntensity === 'spicy'));
  const selfConfirmedConsent = state.consentConfirmedIds.includes(selfPlayerId);

  const runAction = async (type: string, payload?: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await onAction(type, mode === 'classic' ? payload : { ...payload, version: state.version });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 [overflow-wrap:anywhere] short-landscape:space-y-3">
      {/* 顶部场景标签栏 */}
      <div className="cyber-card gilded-corner-frame flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 short-landscape:py-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-full border px-2.5 py-0.5 text-xs tabular-nums"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-primary) 40%, transparent)',
              background: 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated))',
              color: 'var(--accent-primary)'
            }}
          >
            第 {state.stage === 'idle' ? state.roundNumber + 1 : state.roundNumber} 轮
          </span>
          <span>{RELATION_LABEL[state.config.relation]}</span>
          <span
            className="rounded-full border px-2.5 py-0.5 text-xs"
            style={{
              borderColor:
                activeIntensity === 'intimate' || activeIntensity === 'spicy'
                  ? 'var(--accent-danger)'
                  : activeIntensity === 'flirt'
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color:
                activeIntensity === 'intimate' || activeIntensity === 'spicy'
                  ? 'var(--accent-danger)'
                  : activeIntensity === 'flirt'
                    ? 'var(--accent-primary)'
                    : 'var(--text-muted)'
            }}
          >
            {INTENSITY_LABEL[activeIntensity]}
          </span>
          {state.config.scene !== 'both' && (
            <span
              className="rounded-full border px-2.5 py-0.5 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)'
              }}
            >
              {SCENE_LABEL[state.config.scene]}
            </span>
          )}
        </div>

        <span
          className="inline-flex items-center gap-1 text-xs"
          style={{ color: 'var(--accent-gold)' }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{TRUTH_MODES[mode][0]}</span>
        </span>
      </div>

      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
        style={{ color: 'var(--text-secondary)' }}
      >
        <span>{state.isDuoMode ? '双人攻守' : SPIN_LABEL[state.config.spinMode]}</span>
        <span>
          本圈已覆盖 {state.coveredCount}/{players.length} 人
        </span>
        <span>已完成 {state.completedCycles} 圈</span>
        <span style={{ color: 'var(--accent-primary)' }}>
          {!state.config.autoEscalate
            ? '自动升温已关闭'
            : state.nextIntensity
              ? `${state.config.escalateEvery === 'cycle' ? '每圈' : '每两轮'}升温 · 下一档：${INTENSITY_LABEL[state.nextIntensity]}`
              : '已达最高档'}
        </span>
      </div>

      {/* 高尺度双人共识门禁 */}
      {needsConsentGate && (
        <ConsentUnlockGate
          compact
          title={`即将进入「${INTENSITY_LABEL[activeIntensity]}」档位`}
          subtitle="双方各自长按 2 秒确认开启，游玩中随时可换题或自罚一杯代过"
          confirmedCount={state.consentConfirmedIds.length}
          requiredCount={Math.min(2, Math.max(1, players.length))}
          selfConfirmed={selfConfirmedConsent}
          onConfirm={() => void runAction('confirm-consent')}
        />
      )}

      {/* 主交互舞台 */}
      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-4 space-y-5 short-landscape:space-y-3">
        {(state.stage === 'idle' || state.stage === 'choosing') && (
          <div
            className={
              state.isDuoMode
                ? 'space-y-4'
                : 'grid grid-cols-1 gap-4 short-landscape:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] short-landscape:items-center'
            }
          >
            {!state.isDuoMode && (
              <LuckyWheel
                items={wheelItems}
                spinSeq={state.spinSeq}
                targetIndex={state.selectedPlayerIndex}
                canSpin={canSpinNow && !busy}
                centerLabel={state.stage !== 'idle' ? '已锁定' : targetPlayerId ? '点名' : '开转'}
                onSpin={() =>
                  void runAction('spin', targetPlayerId ? { targetPlayerId } : undefined)
                }
                onSpinComplete={() => setWheelSettledSeq(state.spinSeq)}
              />
            )}

            <div className="space-y-3">
              {state.stage === 'idle' && (
                <div className="text-center space-y-2">
                  {state.isDuoMode && (
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      双人攻守轮换已开启 · 自动交替出题免转盘
                    </p>
                  )}
                  {isAdmin && !state.isDuoMode && (
                    <div className="flex flex-wrap items-center justify-center gap-2 text-left">
                      <label
                        htmlFor="truth-or-dare-target"
                        className="text-sm"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        房主指定
                      </label>
                      <select
                        id="truth-or-dare-target"
                        value={targetPlayerId}
                        onChange={(event) =>
                          setNomination({ seq: state.spinSeq, id: event.target.value })
                        }
                        disabled={busy}
                        className="cyber-input min-h-11 min-w-0 flex-1 rounded-xl px-3 py-2 text-sm sm:flex-none"
                      >
                        <option value="">随机抽选</option>
                        {players.map((player) => (
                          <option key={player.id} value={player.id}>
                            {player.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {canSpinNow ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction('spin', targetPlayerId ? { targetPlayerId } : undefined)
                      }
                      className="inline-flex min-h-12 w-full short-landscape:w-full sm:w-auto items-center justify-center gap-2 rounded-2xl px-6 py-3 text-base transition active:scale-98 disabled:opacity-50"
                      style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {state.isDuoMode
                          ? '进入下一位回合'
                          : targetPlayerId
                            ? '确认点名'
                            : '转动转盘抽人'}
                      </span>
                    </button>
                  ) : (
                    <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                      等待房主开启下一轮…
                    </p>
                  )}
                </div>
              )}

              {state.stage === 'choosing' && isWheelAnimating && (
                <div
                  className="text-center text-sm animate-pulse"
                  style={{ color: 'var(--accent-gold)' }}
                >
                  命运转盘飞速旋转中，即将揭晓幸运儿…
                </div>
              )}

              {state.stage === 'choosing' && !isWheelAnimating && selectedPlayer && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-3 rounded-2xl border p-4 short-landscape:p-3.5 text-center"
                  style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
                >
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    本轮选中幸运玩家
                  </div>
                  <div className="flex items-center justify-center gap-2 text-xl">
                    <UserAvatar
                      avatar={selectedPlayer.avatar}
                      userId={selectedPlayer.userId}
                      alt={selectedPlayer.name}
                      inline
                      className="h-8 w-8 rounded-xl text-lg"
                    />
                    <span>{selectedPlayer.name}</span>
                    {selectedPlayer.id === selfPlayerId && (
                      <span className="text-base" style={{ color: 'var(--accent-primary)' }}>
                        （就是你）
                      </span>
                    )}
                  </div>

                  {canActCurrent ? (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction('pick-choice', { choice: 'truth' })}
                        className="flex min-h-24 short-landscape:min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border py-4 px-3 transition active:scale-98 disabled:opacity-50"
                        style={{
                          borderColor: 'var(--accent-primary)',
                          background:
                            'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-surface))'
                        }}
                      >
                        <HeartHandshake
                          className="h-6 w-6"
                          style={{ color: 'var(--accent-primary)' }}
                        />
                        <span className="text-base">真心话</span>
                        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {busy ? '出题中…' : TRUTH_MODES[mode][1]}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction('pick-choice', { choice: 'dare' })}
                        className="flex min-h-24 short-landscape:min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border py-4 px-3 transition active:scale-98 disabled:opacity-50"
                        style={{
                          borderColor: 'var(--accent-secondary)',
                          background:
                            'color-mix(in srgb, var(--accent-secondary) 14%, var(--bg-surface))'
                        }}
                      >
                        <Flame className="h-6 w-6" style={{ color: 'var(--accent-secondary)' }} />
                        <span className="text-base">大冒险</span>
                        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {busy ? '出题中…' : '完成现场挑战'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                      等待 {selectedPlayer.name} 选择「真心话」或「大冒险」…
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          </div>
        )}

        {state.stage === 'prompt' && state.currentPrompt && selectedPlayer && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserAvatar
                  avatar={selectedPlayer.avatar}
                  userId={selectedPlayer.userId}
                  alt={selectedPlayer.name}
                  inline
                  className="h-7 w-7 rounded-lg text-base"
                />
                <span className="text-base">{selectedPlayer.name}</span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs"
                  style={{
                    background:
                      state.currentPrompt.choice === 'truth'
                        ? 'color-mix(in srgb, var(--accent-primary) 18%, transparent)'
                        : 'color-mix(in srgb, var(--accent-secondary) 18%, transparent)',
                    color:
                      state.currentPrompt.choice === 'truth'
                        ? 'var(--accent-primary)'
                        : 'var(--accent-secondary)'
                  }}
                >
                  {state.currentPrompt.choice === 'truth' ? '真心话' : '大冒险'}
                </span>
              </div>

              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {ORIGIN_LABEL[state.currentPrompt.origin]}
                {state.rerollCount > 0 ? ` · 已换 ${state.rerollCount} 次` : ''}
              </span>
            </div>

            <div
              className="rounded-2xl border p-5 text-center"
              style={{
                borderColor:
                  state.currentPrompt.choice === 'truth'
                    ? 'var(--accent-primary)'
                    : 'var(--accent-secondary)',
                background: 'var(--bg-elevated)'
              }}
            >
              <p className="text-base xs:text-lg leading-relaxed">{state.currentPrompt.text}</p>
            </div>

            {state.interaction && (
              <TruthInteraction
                key={state.version}
                state={state}
                selfPlayerId={selfPlayerId}
                isAdmin={isAdmin}
                busy={busy}
                players={players}
                runAction={runAction}
              />
            )}

            {state.activeSkipPenalty && (
              <PenaltyDrawCard
                penalty={state.activeSkipPenalty}
                nonAlcohol={state.penaltyNonAlcohol ?? false}
                canAct={canActCurrent}
                busy={busy}
                confirmLabel="认罚并结束本轮"
                skipLabel="直接跳过本轮"
                onReroll={() =>
                  void runAction('reroll-skip-penalty', {
                    triggerKey: state.activeSkipPenalty!.triggerKey
                  })
                }
                onDrawTruth={() =>
                  void runAction('draw-skip-truth', {
                    triggerKey: state.activeSkipPenalty!.triggerKey
                  })
                }
                onToggleNonAlcohol={() =>
                  void runAction('toggle-skip-nonalcohol', {
                    nonAlcohol: !(state.penaltyNonAlcohol ?? false)
                  })
                }
                onConfirm={() =>
                  void runAction('confirm-skip-penalty', {
                    triggerKey: state.activeSkipPenalty!.triggerKey,
                    skipped: false
                  })
                }
                onSkip={() =>
                  void runAction('confirm-skip-penalty', {
                    triggerKey: state.activeSkipPenalty!.triggerKey,
                    skipped: true
                  })
                }
              />
            )}

            {canActCurrent ? (
              <div className="flex flex-wrap gap-2">
                {canReroll && !state.activeSkipPenalty && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction('reroll-prompt')}
                    className="flex min-h-11 flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-2xl border py-2.5 px-3 text-sm transition active:scale-98 disabled:opacity-50"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>换一题</span>
                  </button>
                )}

                {!state.activeSkipPenalty && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction('draw-skip-penalty')}
                    className="flex min-h-11 flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-2xl border py-2.5 px-3 text-sm transition active:scale-98 disabled:opacity-50"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--accent-gold)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>抽惩罚代过</span>
                  </button>
                )}

                {!state.activeSkipPenalty && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction('complete-round', {
                        status: 'skipped',
                        softPenalty: true
                      })
                    }
                    className="flex min-h-11 flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-2xl border py-2.5 px-3 text-sm transition active:scale-98 disabled:opacity-50"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--accent-gold)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>{state.isDuoMode ? '自罚一杯代过' : '跳过认罚'}</span>
                  </button>
                )}

                {(!state.interaction || revealed) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction('complete-round', { status: 'completed' })}
                    className="flex min-h-11 flex-[1.4] min-w-[140px] items-center justify-center gap-1.5 rounded-2xl py-2.5 px-4 text-sm transition active:scale-98 disabled:opacity-50"
                    style={{ background: 'var(--accent-success)', color: 'var(--text-inverse)' }}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{revealed ? '完成挑战并结算' : '完成挑战'}</span>
                  </button>
                )}
              </div>
            ) : state.interaction ? null : (
              <div className="text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                大家一起来监督 {selectedPlayer.name} 完成这道题吧！
              </div>
            )}
          </motion.div>
        )}
        {isAdmin && state.stage !== 'idle' && !isWheelAnimating && (
          <div
            className="flex flex-wrap justify-center gap-x-4 text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction('reselect-player')}
              className="flex min-h-11 items-center gap-1 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              取消并重新抽人（不计轮次）
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction('complete-round', {
                  status: 'skipped',
                  reason: 'absent'
                })
              }
              className="flex min-h-11 items-center gap-1 disabled:opacity-50"
            >
              <SkipForward className="h-4 w-4" />
              暂离跳过（计入本圈）
            </button>
          </div>
        )}
      </section>

      {/* 历史与玩家统计折叠板 */}
      {(guessing || state.history.length > 0 || Object.keys(state.stats).length > 0) && (
        <section className="cyber-card rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="flex min-h-10 w-full items-center justify-between text-sm"
          >
            <span>本场挑战统计与历史 (最近 {state.history.length} 轮)</span>
            {showHistory ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showHistory && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 xs:grid-cols-3 gap-2">
                {players.map((p) => {
                  const s = state.stats[p.id] ?? { truthCount: 0, dareCount: 0, skipCount: 0 };
                  return (
                    <div
                      key={p.id}
                      className="rounded-xl border px-3 py-2 text-sm"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <div className="flex items-center gap-1.5 truncate text-base">
                        <UserAvatar
                          avatar={p.avatar}
                          userId={p.userId}
                          alt={p.name}
                          inline
                          className="h-6 w-6 rounded-full text-xs"
                        />
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div
                        className="mt-1 flex gap-2 text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <span>真 {s.truthCount}</span>
                        <span>冒 {s.dareCount}</span>
                        <span>跳 {s.skipCount}</span>
                      </div>
                      {guessing && (
                        <div className="text-sm text-[var(--accent-primary)]">
                          竞猜 {state.points[p.id] ?? 0} 分
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {state.history.length > 0 && (
                <div className="space-y-1.5 max-h-52 overflow-y-auto thin-scrollbar pr-1">
                  {[...state.history].reverse().map((h) => {
                    const p = playerMap.get(h.playerId);
                    return (
                      <div
                        key={h.id}
                        className="rounded-xl border px-3 py-2 text-sm space-y-1"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)'
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1">
                            <span>第{h.round}轮 ·</span>
                            <UserAvatar
                              avatar={p?.avatar ?? '🎭'}
                              userId={p?.userId}
                              alt={p?.name ?? '玩家'}
                              inline
                              className="h-4 w-4 rounded-full text-xs"
                            />
                            <span>
                              {p?.name ?? '玩家'} ·{' '}
                              {h.choice === null
                                ? '未选题'
                                : h.choice === 'truth'
                                  ? '真心话'
                                  : '大冒险'}
                            </span>
                          </span>
                          <span
                            style={{
                              color:
                                h.status === 'completed'
                                  ? 'var(--accent-success)'
                                  : 'var(--accent-gold)'
                            }}
                          >
                            {h.status === 'completed' ? '已完成' : '跳过'}
                          </span>
                        </div>
                        <div style={{ color: 'var(--text-muted)' }}>{h.text}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function TruthInteraction({
  state,
  selfPlayerId,
  isAdmin,
  busy,
  players,
  runAction
}: Pick<TruthOrDareViewProps, 'state' | 'selfPlayerId' | 'isAdmin' | 'players'> & {
  busy: boolean;
  runAction: (type: string, payload?: Record<string, unknown>) => Promise<void>;
}) {
  const round = state.interaction;
  const deadline = round?.deadline;
  const [expired, setExpired] = useState(() => deadline != null && deadline <= Date.now());
  useEffect(() => {
    if (deadline == null) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deadline]);
  if (!round) return null;
  const { phase, ownIndex, answerIndex, counts, voteCount } = round;
  const protagonist = selfPlayerId === state.selectedPlayerId;
  const revealed = phase === 'revealed';
  const mode = state.config.truthMode;
  const oral = mode === 'oral';
  const bluff = mode === 'bluff';
  const isProxy = round.proxyId === selfPlayerId;
  const proxyName = players.find((p) => p.id === round.proxyId)?.name ?? '代答者';
  const canManage = protagonist || isAdmin;
  const speaking = phase === 'speak' || (oral && (phase === 'proxy' || phase === 'answer'));
  const canLock =
    !speaking &&
    ownIndex === null &&
    state.wheelPlayerIds.includes(selfPlayerId) &&
    ((phase === 'proxy' && isProxy) ||
      (phase === 'answer' && protagonist) ||
      (phase === 'vote' && !protagonist && !expired));
  const showProxy =
    mode === 'proxy' && (phase === 'proxy-reveal' || phase === 'follow-up' || revealed);
  const showAnswer = revealed || phase === 'follow-up';
  const actionButton = (label: string, type: string, payload?: Record<string, unknown>) => (
    <button
      type="button"
      className="min-h-11 rounded-xl bg-[var(--accent-primary)] px-4 text-[var(--text-inverse)] disabled:opacity-50"
      disabled={busy}
      onClick={() => void runAction(type, payload)}
    >
      {label}
    </button>
  );
  let message = protagonist
    ? bluff
      ? '先秘密锁定真话或假话，再开口回答'
      : '请秘密选择，点击即锁定'
    : '等待主角秘密作答';
  if (speaking)
    message = phase === 'proxy' ? `请 ${proxyName} 替主角口头回答` : '请主角现场口述答案';
  else if (phase === 'proxy')
    message = isProxy ? '请替主角秘密选择，点击即锁定' : `等待 ${proxyName} 秘密代答`;
  else if (phase === 'proxy-reveal') message = '代答已公布，等待揭晓主角答案';
  else if (phase === 'compare') message = '请主角或房主确认两人说的是否一致';
  else if (phase === 'follow-up') message = '答案不同，追问一次';
  else if (phase === 'vote') {
    message = expired
      ? '预测已截止，等待揭晓'
      : protagonist
        ? '答案已锁定，等待大家预测'
        : ownIndex !== null
          ? '预测已锁定，等待揭晓'
          : bluff
            ? '主角说的是真话还是假话？点击即锁定'
            : '猜猜主角选了哪项，点击即锁定';
  } else if (revealed) {
    message =
      oral || mode === 'proxy'
        ? '补刀结束，本轮不计竞猜分'
        : protagonist
          ? '答案揭晓'
          : ownIndex === null
            ? '本题未预测'
            : ownIndex === answerIndex
              ? '猜中了，完成挑战后加 1 分'
              : '没猜中';
  }
  return (
    <div className="space-y-3 text-sm">
      <p role="status" className="text-center text-[var(--accent-primary)]">
        {message}
      </p>
      {round.proxyId && <p className="text-center">代答者：{proxyName}</p>}
      {!showAnswer && !(showProxy && isProxy) && ownIndex !== null && (
        <SecretCard
          title="本人已锁定"
          secretText={state.currentPrompt?.options?.[ownIndex] ?? null}
        />
      )}
      {phase === 'vote' && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span>
            已预测 {voteCount}/{state.wheelPlayerIds.length - 1} 人
          </span>
          <CountdownBadge endsAt={round.deadline} />
          {isAdmin && (
            <button
              type="button"
              className="min-h-11 rounded-xl border border-[var(--border-subtle)] px-3 disabled:opacity-50"
              disabled={busy}
              onClick={() => void runAction('end-vote')}
            >
              结束预测并揭晓
            </button>
          )}
        </div>
      )}
      <div className="grid gap-2">
        {state.currentPrompt?.options?.map((option, index) => {
          const correct = showAnswer && index === answerIndex;
          return (
            <button
              key={index}
              type="button"
              disabled={!canLock || busy}
              onClick={() => {
                if (deadline != null && Date.now() >= deadline) return;
                void runAction('lock-answer', { index });
              }}
              className="flex min-h-12 items-center gap-2 rounded-xl border bg-[var(--bg-elevated)] px-3 py-2 text-left enabled:active:scale-98"
              style={{ borderColor: correct ? 'var(--accent-success)' : 'var(--border-subtle)' }}
            >
              <span className="min-w-0 flex-1">{option}</span>
              {showProxy && index === round.proxyIndex && <span className="text-xs">代答答案</span>}
              {mode === 'proxy' && correct && (
                <span className="text-xs text-[var(--accent-success)]">主角答案</span>
              )}
              {revealed && (mode === 'guess' || bluff) && (
                <span className="text-right text-xs">
                  {correct && <span className="text-[var(--accent-success)]">主角答案 · </span>}
                  {!protagonist && index === ownIndex && '我的预测 · '}
                  {counts[index] ?? 0} 票
                </span>
              )}
            </button>
          );
        })}
      </div>
      {phase === 'follow-up' && (
        <p className="rounded-xl bg-[var(--bg-elevated)] p-3 text-base">{round.followUp}</p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {speaking &&
          (phase === 'proxy' ? isProxy : protagonist) &&
          actionButton('我说完了', 'spoken')}
        {canManage && phase === 'proxy-reveal' && actionButton('揭晓主角答案', 'reveal-answer')}
        {canManage && phase === 'compare' && (
          <>
            {actionButton('答案一致', 'compare-answers', { same: true })}
            {actionButton('答案不同', 'compare-answers', { same: false })}
          </>
        )}
        {canManage && phase === 'follow-up' && (
          <>
            {actionButton('已回答追问', 'finish-follow-up', { skipped: false })}
            {actionButton('跳过追问', 'finish-follow-up', { skipped: true })}
          </>
        )}
      </div>
      {bluff && revealed && (
        <p className="text-center text-[var(--accent-gold)]">
          {round.perfect && '全桌影帝 · '}
          {round.fooledMajority
            ? '被骗票数超过有效票的一半，完成挑战后主角加 1 分'
            : voteCount === 0
              ? '无人投票，本题不计分'
              : '被骗票数未过半，主角不加分'}
        </p>
      )}
      {revealed && (mode === 'guess' || bluff) && (
        <p className="text-center text-xs text-[var(--text-muted)]">
          完成挑战才计分，跳过或取消不计分
        </p>
      )}
    </div>
  );
}
