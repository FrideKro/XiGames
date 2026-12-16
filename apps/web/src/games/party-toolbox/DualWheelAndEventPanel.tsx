import { useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Pause,
  Play,
  Shuffle,
  SkipForward,
  Square,
  UserCheck,
  XCircle
} from 'lucide-react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type { DinnerEventState, DualWheelState } from '@xigames/games';
import { CountdownBadge } from '../../components/CountdownBadge';
import { PenaltyDrawCard } from '../../components/PenaltyDrawCard';

interface DualWheelPanelProps {
  dualWheel: DualWheelState | null | undefined;
  penaltyNonAlcohol: boolean;
  players: RoomPublicSnapshot['players'];
  canMutate: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}

export function DualWheelPanel({
  dualWheel,
  penaltyNonAlcohol,
  players,
  canMutate,
  onAction
}: DualWheelPanelProps) {
  const [busy, setBusy] = useState(false);

  const run = async (type: string, payload?: unknown) => {
    if (busy || !canMutate) return false;
    setBusy(true);
    try {
      return await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="cyber-card rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-base" style={{ color: 'var(--text-primary)' }}>
          <Shuffle className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          <span>双重转盘（先抽人 · 再抽任务）</span>
        </div>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          成员防重与惩罚池独立
        </span>
      </div>

      {!dualWheel ? (
        <div className="space-y-2.5">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            第一段锁定房内成员，第二段直接从统一惩罚池抽取任务；换任务保留被抽人
          </p>
          <button
            type="button"
            disabled={!canMutate || busy || players.length < 2}
            onClick={() => void run('dual-spin-player')}
            className="w-full min-h-11 rounded-2xl px-4 py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
            style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
          >
            {players.length < 2 ? '至少需要 2 位玩家开启双重转盘' : '第一轮：随机锁定一位玩家'}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* 第一段锁定结果 */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-3"
            style={{
              borderColor: dualWheel.targetLeft ? 'var(--accent-danger)' : 'var(--border-accent)',
              background: 'var(--bg-elevated)'
            }}
          >
            <div className="flex items-center gap-2 text-sm min-w-0">
              <UserCheck
                className="h-4 w-4 shrink-0"
                style={{
                  color: dualWheel.targetLeft ? 'var(--accent-danger)' : 'var(--accent-gold)'
                }}
              />
              <span className="text-base shrink-0">{dualWheel.targetPlayerAvatar}</span>
              <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                已锁定：{dualWheel.targetPlayerName}
              </span>
              {dualWheel.targetLeft && (
                <span className="text-xs shrink-0" style={{ color: 'var(--accent-danger)' }}>
                  （已离场）
                </span>
              )}
            </div>
            {canMutate && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run('dual-cancel', { roundId: dualWheel.roundId })}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>取消整轮</span>
              </button>
            )}
          </div>

          {dualWheel.targetLeft ? (
            <p className="text-xs" style={{ color: 'var(--accent-danger)' }}>
              被锁定玩家已离开房间，请取消整轮后重新抽取
            </p>
          ) : dualWheel.stage === 'player-locked' ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!canMutate || busy}
                onClick={() => void run('dual-draw-task', { roundId: dualWheel.roundId })}
                className="flex min-h-11 flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                <span>第二轮：抽取惩罚任务</span>
              </button>
              <button
                type="button"
                disabled={!canMutate || busy}
                onClick={() => void run('dual-draw-truth', { roundId: dualWheel.roundId })}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-secondary)' }}
              >
                <span>直接抽真心话</span>
              </button>
            </div>
          ) : dualWheel.task ? (
            <PenaltyDrawCard
              penalty={dualWheel.task}
              nonAlcohol={penaltyNonAlcohol}
              canAct={canMutate}
              busy={busy}
              confirmLabel="完成本轮"
              skipLabel="跳过本轮"
              onReroll={() => void run('dual-reroll-task', { roundId: dualWheel.roundId })}
              onDrawTruth={() => void run('dual-draw-truth', { roundId: dualWheel.roundId })}
              onToggleNonAlcohol={() =>
                void run('toggle-penalty-nonalcohol', { nonAlcohol: !penaltyNonAlcohol })
              }
              onConfirm={() =>
                void run('dual-complete', { roundId: dualWheel.roundId, skipped: false })
              }
              onSkip={() =>
                void run('dual-complete', { roundId: dualWheel.roundId, skipped: true })
              }
            />
          ) : null}
        </div>
      )}
    </section>
  );
}

interface DinnerEventBannerProps {
  dinnerEvent: DinnerEventState | undefined;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}

const INTERVAL_OPTIONS: Array<{ label: string; sec: number }> = [
  { label: '1 分钟', sec: 60 },
  { label: '3 分钟', sec: 180 },
  { label: '5 分钟', sec: 300 },
  { label: '10 分钟', sec: 600 }
];

export function DinnerEventBanner({ dinnerEvent, isAdmin, onAction }: DinnerEventBannerProps) {
  const [busy, setBusy] = useState(false);
  const [intervalSec, setIntervalSec] = useState(dinnerEvent?.intervalSec ?? 300);

  if (!dinnerEvent) return null;

  const run = async (type: string, payload?: unknown) => {
    if (busy || !isAdmin) return false;
    setBusy(true);
    try {
      return await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  const active = dinnerEvent.activeEvent;

  // 有活跃事件时：跨页签置顶展示事件卡
  if (active) {
    const isPaused = dinnerEvent.status === 'paused';
    return (
      <section
        className="cyber-card-glow rounded-2xl border p-4 space-y-2.5"
        style={{ borderColor: 'var(--accent-gold)', background: 'var(--bg-elevated)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5" style={{ color: 'var(--accent-gold)' }}>
            <BellRing className="h-4 w-4 shrink-0" />
            <span>饭局随机事件 · {active.title}</span>
          </div>
          {isPaused ? (
            <span style={{ color: 'var(--text-muted)' }}>
              已暂停（剩余 {Math.ceil((active.remainingActiveMs ?? 0) / 1000)} 秒）
            </span>
          ) : active.endsAt ? (
            <CountdownBadge endsAt={active.endsAt} />
          ) : null}
        </div>

        <p className="text-sm leading-relaxed break-words" style={{ color: 'var(--text-primary)' }}>
          {active.description}
        </p>

        {isAdmin && (
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => void run('event-complete', { eventId: active.eventId })}
              className="inline-flex min-h-9 items-center gap-1 rounded-xl px-3 py-1.5 text-xs transition disabled:opacity-50"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>完成事件</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run('event-skip', { eventId: active.eventId })}
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>跳过</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(isPaused ? 'event-resume' : 'event-pause')}
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{isPaused ? '恢复' : '暂停'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run('event-stop')}
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <Square className="h-3.5 w-3.5" />
              <span>关闭定时</span>
            </button>
          </div>
        )}
      </section>
    );
  }

  // 无活跃事件时：仅房主可见紧凑定时控制条，或已开启时全员可见下次触发倒计时
  if (dinnerEvent.status === 'off' && !isAdmin) return null;

  return (
    <section className="cyber-card rounded-2xl p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
          <BellRing className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          <span>饭局定时事件</span>
          {dinnerEvent.status === 'waiting' && dinnerEvent.nextTriggerAt && (
            <span className="inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
              · 下次触发 <CountdownBadge endsAt={dinnerEvent.nextTriggerAt} />
            </span>
          )}
          {dinnerEvent.status === 'paused' && (
            <span style={{ color: 'var(--text-muted)' }}>
              · 已暂停（剩余 {Math.ceil((dinnerEvent.remainingWaitMs ?? 0) / 1000)} 秒）
            </span>
          )}
        </div>

        {isAdmin && dinnerEvent.status !== 'off' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(dinnerEvent.status === 'paused' ? 'event-resume' : 'event-pause')
              }
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              {dinnerEvent.status === 'paused' ? (
                <Play className="h-3 w-3" />
              ) : (
                <Pause className="h-3 w-3" />
              )}
              <span>{dinnerEvent.status === 'paused' ? '恢复' : '暂停'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run('event-stop')}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <Square className="h-3 w-3" />
              <span>关闭</span>
            </button>
          </div>
        )}
      </div>

      {isAdmin && dinnerEvent.status === 'off' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {INTERVAL_OPTIONS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                disabled={busy}
                onClick={() => setIntervalSec(opt.sec)}
                className="rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
                style={{
                  borderColor:
                    intervalSec === opt.sec ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: intervalSec === opt.sec ? 'var(--bg-elevated)' : 'transparent',
                  color: intervalSec === opt.sec ? 'var(--text-primary)' : 'var(--text-muted)'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void run('event-start', { intervalSec, triggerNow: true })}
              className="rounded-xl border px-3 py-1.5 text-xs transition disabled:opacity-50"
              style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
            >
              立即来一张
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run('event-start', { intervalSec })}
              className="rounded-xl px-3 py-1.5 text-xs transition disabled:opacity-50"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              开启定时
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
