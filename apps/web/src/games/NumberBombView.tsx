import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
  Sparkles,
  Wand2
} from 'lucide-react';
import { motion } from 'motion/react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import { NUMBER_BOMB_SKILLS, type NumberBombClientState } from '@xigames/games';
import { CountdownBadge } from '../components/CountdownBadge';
import { PenaltyDrawCard } from '../components/PenaltyDrawCard';
import { SecretCard } from '../components/SecretCard';
import { triggerHaptic } from '../lib/haptics';
import { UserAvatar } from '../components/UserAvatar';
import { useAudioStore } from '../stores/audioStore';

function pickNearestLegalNumber(
  target: number,
  min: number,
  max: number,
  excluded: ReadonlySet<number>
): number {
  const clamped = Math.min(max, Math.max(min, target));
  if (!excluded.has(clamped)) return clamped;
  for (let delta = 1; delta <= max - min; delta += 1) {
    if (clamped + delta <= max && !excluded.has(clamped + delta)) {
      return clamped + delta;
    }
    if (clamped - delta >= min && !excluded.has(clamped - delta)) {
      return clamped - delta;
    }
  }
  return clamped;
}

function stepLegalNumber(
  current: number,
  delta: 1 | -1,
  min: number,
  max: number,
  excluded: ReadonlySet<number>
): number {
  let next = current + delta;
  while (next >= min && next <= max && excluded.has(next)) {
    next += delta;
  }
  if (next < min || next > max) {
    return current;
  }
  return next;
}

function sanitizeSkillReason(reason: string | null): string | null {
  if (!reason) return null;
  if (
    /反转|甩锅|偷看|禁言|交换|加班|免战|封印/.test(reason) &&
    !reason.includes('你本回合被禁言')
  ) {
    return '当前局面下你的技能牌暂不可发动（长按上方手牌查看原因）';
  }
  return reason;
}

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
  const legalMin = state.legalMinBound ?? state.minBound;
  const legalMax = state.legalMaxBound ?? state.maxBound;
  const excludedKey = (state.excludedNumbers ?? []).join(',');
  const excludedSet = useMemo(
    () => new Set(state.excludedNumbers ?? []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [excludedKey]
  );
  const quickMin = pickNearestLegalNumber(legalMin, legalMin, legalMax, excludedSet);
  const quickMax = pickNearestLegalNumber(legalMax, legalMin, legalMax, excludedSet);
  const quickMid = pickNearestLegalNumber(
    Math.floor((legalMin + legalMax) / 2),
    legalMin,
    legalMax,
    excludedSet
  );

  const [inputVal, setInputVal] = useState(() => String(quickMid));
  const [submitting, setSubmitting] = useState(false);
  const [selectedSkillTarget, setSelectedSkillTarget] = useState('');
  const lastDangerSeqRef = useRef<number | null>(null);

  useEffect(() => {
    const cue = state.lastDangerCue;
    if (!cue || state.stage !== 'playing') return;
    if (lastDangerSeqRef.current === cue.seq) return;
    lastDangerSeqRef.current = cue.seq;
    triggerHaptic('warn');
    useAudioStore.getState().playSfx('tick-urgent');
  }, [state.lastDangerCue, state.stage]);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const totalSpan = Math.max(1, state.initialMax - state.initialMin + 1);
  const ratio = Math.min(1, Math.max(0, state.remainingCount / totalSpan));

  useEffect(() => {
    setInputVal(String(quickMid));
  }, [legalMin, legalMax, excludedKey, state.activeBombIndex, quickMid]);

  const currentTurnPlayer = state.currentTurnPlayerId
    ? playerMap.get(state.currentTurnPlayerId)
    : undefined;
  const loserPlayer = state.loserPlayerId ? playerMap.get(state.loserPlayerId) : undefined;

  const parsedNum = Number(inputVal);
  const isExcludedInput = Number.isInteger(parsedNum) && excludedSet.has(parsedNum);
  const isValidInput =
    Number.isInteger(parsedNum) &&
    parsedNum >= legalMin &&
    parsedNum <= legalMax &&
    !isExcludedInput;

  const mySkillMeta = state.mySkill ? NUMBER_BOMB_SKILLS[state.mySkill.type] : null;
  const skillAvail = state.skillAvailability ?? null;
  const onlineValidTargets = useMemo(() => {
    if (!skillAvail?.requiresTarget) return [];
    return skillAvail.validTargetIds.filter((tid) => playerMap.get(tid)?.online !== false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skillAvail, players]);

  useEffect(() => {
    if (!skillAvail?.requiresTarget) {
      setSelectedSkillTarget('');
      return;
    }
    if (!onlineValidTargets.includes(selectedSkillTarget)) {
      setSelectedSkillTarget(onlineValidTargets[0] ?? '');
    }
  }, [skillAvail, onlineValidTargets, selectedSkillTarget]);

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

  const handleUseSkill = async () => {
    if (!skillAvail?.canUse || submitting) return;
    if (skillAvail.requiresTarget && !selectedSkillTarget) return;
    setSubmitting(true);
    try {
      await onAction(
        'use-skill',
        skillAvail.requiresTarget ? { targetPlayerId: selectedSkillTarget } : undefined
      );
    } finally {
      setSubmitting(false);
    }
  };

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
        <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4 short-landscape:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2">
              <Bomb
                className="h-4 w-4"
                style={{
                  color:
                    state.stage !== 'playing' ? 'var(--accent-danger)' : 'var(--accent-primary)'
                }}
              />
              <span className="text-base">
                {state.stage === 'exploded'
                  ? '炸弹已引爆'
                  : state.stage === 'penalty'
                    ? '踩雷惩罚确认'
                    : '当前安全区间'}
              </span>
              {state.playMode === 'skills' && (
                <span
                  className="rounded-full border px-2 py-0.5 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
                >
                  技能乱斗 · {(state.turnDirection ?? 1) === 1 ? '顺时针 →' : '逆时针 ←'}
                </span>
              )}
              {state.playMode === 'dual' && (
                <span
                  className="rounded-full border px-2 py-0.5 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-secondary)' }}
                >
                  双目标 · 第 {(state.activeBombIndex ?? 0) + 1}/{state.totalBombs ?? 2} 颗
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {state.stage === 'playing' && typeof state.turnEndsAt === 'number' && (
                <CountdownBadge
                  endsAt={state.turnEndsAt}
                  warnThresholdSec={state.turnTimeLimitMs && state.turnTimeLimitMs <= 5000 ? 3 : 4}
                />
              )}
              <span
                className="rounded-full border px-2.5 py-0.5 font-mono text-xs"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                初始 1 - {state.initialMax}
              </span>
            </div>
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

                {state.excludedNumbers && state.excludedNumbers.length > 0 && (
                  <div className="mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    已排雷禁报：{state.excludedNumbers.join('、')}
                  </div>
                )}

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

              {/* 技能乱斗：私密手牌与安全提示 */}
              {state.playMode === 'skills' && state.mySkill && mySkillMeta && (
                <div className="space-y-2.5">
                  <SecretCard
                    title={state.mySkill.used ? '你的技能牌（已消耗）' : '你的私密技能牌'}
                    secretText={`【${mySkillMeta.name}】${mySkillMeta.description}`}
                    secretSubtitle={skillAvail?.reason ?? undefined}
                  />

                  {state.mySafeHints && state.mySafeHints.length > 0 && (
                    <SecretCard
                      title="偷看安全数字（仅你可见）"
                      secretText={`确定安全：${state.mySafeHints.join('、')}`}
                      subtitle="按住查看偷看到的确定安全数字，松手自动遮盖"
                    />
                  )}

                  {skillAvail && (
                    <div
                      className="rounded-2xl border p-3 space-y-2.5"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className="inline-flex items-center gap-1.5"
                          style={{ color: 'var(--accent-gold)' }}
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>技能出牌</span>
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          {state.mySkill.used
                            ? '已消耗'
                            : skillAvail.canUse
                              ? '当前可用'
                              : '暂不可用'}
                        </span>
                      </div>

                      {skillAvail.canUse && skillAvail.requiresTarget && (
                        <div className="flex flex-wrap gap-1.5">
                          {skillAvail.validTargetIds.map((tid) => {
                            const tp = playerMap.get(tid);
                            const isOffline = tp?.online === false;
                            const picked = selectedSkillTarget === tid;
                            return (
                              <button
                                key={tid}
                                type="button"
                                disabled={isOffline}
                                onClick={() => setSelectedSkillTarget(tid)}
                                className="min-h-9 rounded-xl border px-2.5 py-1 text-xs transition disabled:opacity-40"
                                style={{
                                  borderColor: picked
                                    ? 'var(--accent-gold)'
                                    : 'var(--border-subtle)',
                                  background: picked
                                    ? 'color-mix(in srgb, var(--accent-gold) 18%, var(--bg-surface))'
                                    : 'var(--bg-surface)'
                                }}
                              >
                                <UserAvatar
                                  avatar={tp?.avatar ?? '🎲'}
                                  userId={tp?.userId}
                                  alt={tp?.name ?? tid}
                                  inline
                                  className="mr-1 h-4 w-4 rounded-full text-xs"
                                />
                                {tp?.name ?? tid}
                                {isOffline ? '（离线）' : ''}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {sanitizeSkillReason(skillAvail.reason) && (
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {sanitizeSkillReason(skillAvail.reason)}
                        </div>
                      )}

                      {skillAvail.canUse &&
                        skillAvail.requiresTarget &&
                        onlineValidTargets.length === 0 && (
                          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            当前暂无在线目标可指定，请直接报数
                          </div>
                        )}

                      <button
                        type="button"
                        disabled={
                          !skillAvail.canUse ||
                          submitting ||
                          (skillAvail.requiresTarget && !selectedSkillTarget)
                        }
                        onClick={() => void handleUseSkill()}
                        className="min-h-10 w-full rounded-xl py-2 text-sm transition active:scale-98 disabled:opacity-45"
                        style={{
                          background: 'var(--accent-gold)',
                          color: 'var(--text-on-gold)'
                        }}
                      >
                        发动私密技能牌
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 双目标第一段已踩雷提示 */}
              {state.firstHit && (
                <div
                  className="rounded-2xl border px-3.5 py-2.5 text-xs space-y-1"
                  style={{
                    borderColor: 'var(--accent-secondary)',
                    background:
                      'color-mix(in srgb, var(--accent-secondary) 10%, var(--bg-elevated))'
                  }}
                >
                  <div style={{ color: 'var(--accent-secondary)' }}>
                    第一颗炸弹（{state.firstHit.bomb}）已被{' '}
                    {playerMap.get(state.firstHit.playerId)?.name ?? '玩家'} 踩中 ·
                    当前进入第二段排雷
                  </div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    第一段小惩罚：{state.firstHit.punishment}
                  </div>
                </div>
              )}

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
              <div className="flex items-center justify-center gap-1.5 text-base">
                {loserPlayer ? (
                  <>
                    <UserAvatar
                      avatar={loserPlayer.avatar}
                      userId={loserPlayer.userId}
                      alt={loserPlayer.name}
                      inline
                      className="h-6 w-6 rounded-full text-sm"
                    />
                    <span>{loserPlayer.name}</span>
                  </>
                ) : (
                  '倒霉玩家'
                )}{' '}
                精准踩雷
              </div>
              {state.stage === 'penalty' && state.activePenalty ? (
                <div className="mx-auto max-w-md pt-1">
                  <PenaltyDrawCard
                    penalty={state.activePenalty}
                    nonAlcohol={state.penaltyNonAlcohol ?? false}
                    canAct={isAdmin || state.loserPlayerId === selfPlayerId}
                    busy={submitting}
                    confirmLabel="确认惩罚并结束"
                    skipLabel="跳过并结束"
                    onReroll={() =>
                      void onAction('reroll-penalty', {
                        triggerKey: state.activePenalty!.triggerKey
                      })
                    }
                    onDrawTruth={() =>
                      void onAction('draw-penalty-truth', {
                        triggerKey: state.activePenalty!.triggerKey
                      })
                    }
                    onToggleNonAlcohol={() =>
                      void onAction('toggle-penalty-nonalcohol', {
                        nonAlcohol: !(state.penaltyNonAlcohol ?? false)
                      })
                    }
                    onConfirm={() =>
                      void onAction('resolve-penalty', {
                        triggerKey: state.activePenalty!.triggerKey,
                        skipped: false
                      })
                    }
                    onSkip={() =>
                      void onAction('resolve-penalty', {
                        triggerKey: state.activePenalty!.triggerKey,
                        skipped: true
                      })
                    }
                  />
                </div>
              ) : (
                <div
                  className="mx-auto max-w-sm rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>接受小惩罚：</span>
                  <strong style={{ color: 'var(--accent-gold)' }}>{state.punishment}</strong>
                </div>
              )}

              {state.firstHit && (
                <div
                  className="mx-auto max-w-sm rounded-xl border px-3.5 py-2 text-xs leading-relaxed"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <div style={{ color: 'var(--accent-secondary)' }}>
                    第一颗炸弹（{state.firstHit.bomb}）：
                    {playerMap.get(state.firstHit.playerId)?.name ?? '玩家'} 踩中
                  </div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    第一段小惩罚：{state.firstHit.punishment}
                  </div>
                </div>
              )}

              {state.stage === 'exploded' && isAdmin && (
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
            {state.lastDangerCue && (
              <div
                role="alert"
                className="rounded-2xl border px-3.5 py-2.5 text-center text-xs sm:text-sm animate-pulse"
                style={{
                  borderColor:
                    state.lastDangerCue.kind === 'lockdown'
                      ? 'var(--accent-danger)'
                      : 'var(--accent-gold)',
                  background:
                    state.lastDangerCue.kind === 'lockdown'
                      ? 'color-mix(in srgb, var(--accent-danger) 14%, var(--bg-elevated))'
                      : 'color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated))',
                  color:
                    state.lastDangerCue.kind === 'lockdown'
                      ? 'var(--accent-danger)'
                      : 'var(--accent-gold)'
                }}
              >
                {state.lastDangerCue.kind === 'lockdown'
                  ? '🔥 封门绝杀！安全数已清零，下家直面唯一炸弹！'
                  : '⚡ 擦边惊魂！上一枪贴着炸弹引线划过！'}
              </div>
            )}
            {state.strictTurnOrder ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span style={{ color: 'var(--text-muted)' }}>
                    当前报数：
                    <strong
                      className="ml-1 inline-flex items-center gap-1"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {currentTurnPlayer ? (
                        <>
                          <UserAvatar
                            avatar={currentTurnPlayer.avatar}
                            userId={currentTurnPlayer.userId}
                            alt={currentTurnPlayer.name}
                            inline
                            className="h-5 w-5 rounded-full text-xs"
                          />
                          <span>{currentTurnPlayer.name}</span>
                        </>
                      ) : (
                        '待定'
                      )}
                    </strong>
                    {state.currentTurnPlayerId === selfPlayerId && (
                      <span className="ml-1.5" style={{ color: 'var(--accent-primary)' }}>
                        （轮到你）
                      </span>
                    )}
                    {state.borrowedTurnPlayerId && (
                      <span className="ml-1.5 text-xs" style={{ color: 'var(--accent-gold)' }}>
                        · 甩锅替报
                      </span>
                    )}
                    {(state.extraGuessesRemaining ?? 0) > 0 && !state.borrowedTurnPlayerId && (
                      <span className="ml-1.5 text-xs" style={{ color: 'var(--accent-secondary)' }}>
                        · 加班连报
                      </span>
                    )}
                    {state.isCurrentTurnSealed && (
                      <span className="ml-1.5 text-xs" style={{ color: 'var(--accent-danger)' }}>
                        · 封印边界（可报 {legalMin}~{legalMax}）
                      </span>
                    )}
                    {state.isCurrentTurnSilenced && (
                      <span className="ml-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                        · 本回合禁言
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
                        <UserAvatar
                          avatar={p.avatar}
                          userId={p.userId}
                          alt={p.name}
                          inline
                          className="h-4 w-4 rounded-full text-xs"
                        />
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
                    disabled={submitting || (isValidInput && parsedNum <= quickMin)}
                    onClick={() => {
                      triggerHaptic('tap');
                      const base = Number.isInteger(parsedNum) ? parsedNum : quickMid;
                      setInputVal(
                        String(stepLegalNumber(base, -1, legalMin, legalMax, excludedSet))
                      );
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
                    enterKeyHint="send"
                    min={legalMin}
                    max={legalMax}
                    step={1}
                    value={inputVal}
                    onChange={(e) => setInputVal(e.target.value)}
                    className="cyber-input min-h-12 min-w-0 flex-1 rounded-2xl px-3 py-2.5 text-center font-mono text-xl"
                  />
                  <button
                    type="button"
                    aria-label="加 1"
                    disabled={submitting || (isValidInput && parsedNum >= quickMax)}
                    onClick={() => {
                      triggerHaptic('tap');
                      const base = Number.isInteger(parsedNum) ? parsedNum : quickMid;
                      setInputVal(
                        String(stepLegalNumber(base, 1, legalMin, legalMax, excludedSet))
                      );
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
                  min={legalMin}
                  max={legalMax}
                  step={1}
                  value={isValidInput ? parsedNum : quickMid}
                  onChange={(e) => setInputVal(e.target.value)}
                  className="cyber-range"
                />

                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { label: `下限 ${quickMin}`, val: quickMin },
                    { label: `中位 ${quickMid}`, val: quickMid },
                    { label: `上限 ${quickMax}`, val: quickMax }
                  ].map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        setInputVal(String(q.val));
                      }}
                      className="min-h-11 rounded-xl border py-2 font-mono transition active:scale-95"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>

                {isExcludedInput && (
                  <div className="text-xs text-center" style={{ color: 'var(--accent-danger)' }}>
                    数字 {parsedNum} 已在前段排雷中公开，不可重复报数
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!isValidInput || submitting}
                  className="btn-tavern btn-tavern-primary shimmer-surface min-h-12 w-full rounded-2xl px-5 py-3 text-base"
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

      {/* 技能流水 */}
      {state.skillLog && state.skillLog.length > 0 && (
        <section className="cyber-card rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-2">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            技能动作流水 ({state.skillLog.length})
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto thin-scrollbar pr-1">
            {[...state.skillLog].reverse().map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                {entry.summary}
              </div>
            ))}
          </div>
        </section>
      )}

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
                    <UserAvatar
                      avatar={p?.avatar ?? '🎲'}
                      userId={p?.userId}
                      alt={p?.name ?? '玩家'}
                      inline
                      className="h-5 w-5 rounded-full text-xs"
                    />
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
                        {item.timedOut ? '超时引爆' : '引爆'}
                      </span>
                    ) : item.result === 'first-boom' ? (
                      <span
                        className="inline-flex items-center gap-1"
                        style={{ color: 'var(--accent-secondary)' }}
                      >
                        <Bomb className="h-3.5 w-3.5" />
                        {item.timedOut ? '超时踩首雷' : '踩中第 1 颗'}
                      </span>
                    ) : item.result === 'too-low' ? (
                      <span
                        className="inline-flex items-center gap-0.5"
                        style={{ color: 'var(--accent-gold)' }}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                        {item.timedOut ? '超时 · ' : ''}偏小（{item.minAfter}~{item.maxAfter}）
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-0.5"
                        style={{ color: 'var(--accent-secondary)' }}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                        {item.timedOut ? '超时 · ' : ''}偏大（{item.minAfter}~{item.maxAfter}）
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
