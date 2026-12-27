import type { NumberBombClientState } from '@xigames/games';
import { Bomb, Flame, Zap } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { Badge } from '../../components/ui';
import {
  buildPlayerMap,
  ScreenBanner,
  ScreenPlayerChip,
  ScreenStageCard
} from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

export function NumberBombScreenView({
  state,
  players
}: PublicScreenGameProps<NumberBombClientState>) {
  const pMap = buildPlayerMap(players);
  const currentActorId = state.borrowedTurnPlayerId ?? state.currentTurnPlayerId;
  const currentActor = currentActorId ? pMap.get(currentActorId) : undefined;
  const loser = state.loserPlayerId ? pMap.get(state.loserPlayerId) : undefined;

  const totalSpan = Math.max(1, state.initialMax - state.initialMin);
  const leftPct = Math.max(
    0,
    Math.min(100, ((state.minBound - state.initialMin) / totalSpan) * 100)
  );
  const widthPct = Math.max(
    2,
    Math.min(100 - leftPct, ((state.maxBound - state.minBound) / totalSpan) * 100)
  );
  const latestSkill = state.skillLog[state.skillLog.length - 1];
  const recentGuesses = [...state.history].slice(-6).reverse();

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`数字炸弹 · 剩余 ${state.remainingCount} 个候选数字`}
        title={
          state.stage === 'exploded'
            ? `BOOM！${loser?.name ?? '玩家'} 踩中炸弹 ${state.revealedBomb ?? ''}！`
            : currentActor
              ? `轮到 ${currentActor.name} 报数`
              : '轮流报数，不断压缩死亡区间'
        }
        subtitle={
          state.stage === 'exploded'
            ? `惩罚：${state.activePenalty?.text ?? state.punishment}`
            : `当前安全范围：${state.minBound} ～ ${state.maxBound}`
        }
        endsAt={state.stage === 'playing' ? state.turnEndsAt : null}
        tone={state.stage === 'exploded' ? 'danger' : 'gold'}
      />

      {state.stage === 'exploded' ? (
        <ScreenStageCard glow className="py-12 text-center space-y-5">
          <Bomb className="mx-auto h-20 w-20" style={{ color: 'var(--accent-danger)' }} />
          <div
            className="text-5xl sm:text-7xl tabular-nums"
            style={{ color: 'var(--accent-danger)' }}
          >
            {state.revealedBomb}
          </div>
          {loser && (
            <div
              className="flex items-center justify-center gap-3 text-3xl"
              style={{ color: 'var(--text-primary)' }}
            >
              <UserAvatar
                userId={loser.userId}
                avatar={loser.avatar}
                alt={loser.name}
                className="h-14 w-14 rounded-full text-3xl"
              />
              <span>{loser.name} 中雷！</span>
            </div>
          )}
          <div
            className="mx-auto max-w-3xl rounded-2xl border px-6 py-4 text-xl sm:text-2xl"
            style={{
              borderColor: 'var(--accent-gold)',
              background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-elevated))',
              color: 'var(--text-primary)'
            }}
          >
            {state.activePenalty?.text ?? state.punishment}
          </div>
        </ScreenStageCard>
      ) : (
        <div className="space-y-5">
          <ScreenStageCard glow className="space-y-6 py-8">
            {state.lastDangerCue && (
              <div
                className="mx-auto max-w-3xl rounded-2xl border px-5 py-3 text-lg sm:text-xl animate-pulse"
                style={{
                  borderColor:
                    state.lastDangerCue.kind === 'lockdown'
                      ? 'var(--accent-danger)'
                      : 'var(--accent-gold)',
                  background:
                    state.lastDangerCue.kind === 'lockdown'
                      ? 'color-mix(in srgb, var(--accent-danger) 16%, var(--bg-elevated))'
                      : 'color-mix(in srgb, var(--accent-gold) 16%, var(--bg-elevated))',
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
            <div className="flex items-baseline justify-between px-2 tabular-nums">
              <div className="text-5xl sm:text-7xl" style={{ color: 'var(--accent-primary)' }}>
                {state.minBound}
              </div>
              <div className="text-center">
                <div className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
                  危险区剩余数字
                </div>
                <div className="text-3xl sm:text-4xl" style={{ color: 'var(--accent-gold)' }}>
                  {state.remainingCount} 个
                </div>
              </div>
              <div className="text-5xl sm:text-7xl" style={{ color: 'var(--accent-primary)' }}>
                {state.maxBound}
              </div>
            </div>

            <div
              className="relative h-6 overflow-hidden rounded-full"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <div
                className="absolute top-0 bottom-0 rounded-full transition-all duration-500"
                style={{
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                  background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-danger))'
                }}
              />
            </div>

            {latestSkill && (
              <div
                className="flex items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-base sm:text-lg"
                style={{
                  borderColor: 'var(--accent-gold)',
                  background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-elevated))',
                  color: 'var(--text-primary)'
                }}
              >
                <Zap className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
                <span>{latestSkill.summary}</span>
              </div>
            )}
          </ScreenStageCard>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)]">
            <ScreenStageCard>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-lg" style={{ color: 'var(--text-primary)' }}>
                  轮流顺位（{state.turnDirection === 1 ? '顺时针 →' : '← 逆时针'}）
                </span>
                {state.extraGuessesRemaining > 0 && (
                  <Badge tone="danger">
                    <Flame className="h-3.5 w-3.5" />
                    <span>加班连报中</span>
                  </Badge>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {state.turnOrder.map((pid) => (
                  <ScreenPlayerChip
                    key={pid}
                    player={pMap.get(pid)}
                    highlight={pid === currentActorId}
                    subtitle={pid === currentActorId ? '正在报数...' : undefined}
                  />
                ))}
              </div>
            </ScreenStageCard>

            <ScreenStageCard>
              <div className="mb-3 text-lg" style={{ color: 'var(--text-primary)' }}>
                最近报数记录
              </div>
              {recentGuesses.length === 0 ? (
                <p className="py-6 text-center text-base" style={{ color: 'var(--text-muted)' }}>
                  等待第一枪报数...
                </p>
              ) : (
                <div className="space-y-2">
                  {recentGuesses.map((g, idx) => (
                    <div
                      key={`${g.id}-${idx}`}
                      className="flex items-center justify-between rounded-xl border px-3.5 py-2 text-base tabular-nums"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {pMap.get(g.playerId)?.name ?? '玩家'}
                      </span>
                      <span style={{ color: 'var(--accent-gold)' }}>报了 {g.guess}</span>
                    </div>
                  ))}
                </div>
              )}
            </ScreenStageCard>
          </div>
        </div>
      )}
    </div>
  );
}
