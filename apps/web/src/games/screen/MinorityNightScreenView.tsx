import type { MinorityNightClientState } from '@xigames/games';
import { Scale } from 'lucide-react';
import { Badge } from '../../components/ui';
import {
  buildPlayerMap,
  ScreenBanner,
  ScreenLeaderboard,
  ScreenProgressPills,
  ScreenStageCard
} from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

export function MinorityNightScreenView({
  state,
  players
}: PublicScreenGameProps<MinorityNightClientState>) {
  const pMap = buildPlayerMap(players);
  const seatedPlayers = state.seatOrder
    .map((id) => pMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const summary = state.stage === 'round-result' ? state.lastRoundSummary : null;
  const totalVoted = summary ? summary.countA + summary.countB : 0;
  const pctA = totalVoted > 0 ? Math.round(((summary?.countA ?? 0) / totalVoted) * 100) : 50;
  const pctB = 100 - pctA;

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`少数派之夜 · 第 ${state.round} / ${state.totalRounds} 轮`}
        title={
          state.stage === 'choosing'
            ? '全员秘密二选一表态'
            : state.stage === 'predicting'
              ? '押注自己是否落入少数派'
              : state.stage === 'round-result'
                ? summary?.voided
                  ? '全员一边倒或平票，本轮作废'
                  : `少数派阵营揭晓：选项 ${summary?.minoritySide ?? ''}`
                : '小众读心总榜'
        }
        endsAt={
          state.stage === 'choosing' || state.stage === 'predicting' ? state.stageEndsAt : null
        }
      />

      {state.stage === 'finished' ? (
        <ScreenLeaderboard
          title="少数派之夜总榜"
          players={players}
          entries={state.seatOrder.map((pid) => ({
            playerId: pid,
            score: state.scores[pid] ?? 0,
            meta: `落入少数派 ${state.stats[pid]?.minorityTimes ?? 0} 次 · 猜中 ${state.stats[pid]?.predictionsCorrect ?? 0} 次`
          }))}
        />
      ) : (
        <div className="space-y-5">
          <ScreenStageCard glow className="space-y-5 text-center">
            <Badge tone="gold" className="px-3.5 py-1 text-sm">
              <Scale className="h-3.5 w-3.5" />
              <span>犀利二选一</span>
            </Badge>
            <div
              className="mx-auto max-w-4xl text-2xl sm:text-4xl leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              {state.currentDilemma.prompt}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(['A', 'B'] as const).map((side) => {
                const label =
                  side === 'A' ? state.currentDilemma.optionA : state.currentDilemma.optionB;
                const count = side === 'A' ? (summary?.countA ?? 0) : (summary?.countB ?? 0);
                const pct = side === 'A' ? pctA : pctB;
                const isMinority = summary && !summary.voided && summary.minoritySide === side;
                return (
                  <div
                    key={side}
                    className="rounded-3xl border p-6 text-left space-y-3"
                    style={{
                      borderColor: isMinority ? 'var(--accent-gold)' : 'var(--border-subtle)',
                      background: isMinority
                        ? 'color-mix(in srgb, var(--accent-gold) 15%, var(--bg-elevated))'
                        : 'var(--bg-elevated)'
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <Badge tone={isMinority ? 'gold' : 'neutral'} className="text-base">
                        选项 {side}
                        {isMinority ? ' · 少数派双倍区' : ''}
                      </Badge>
                      {summary && (
                        <span
                          className="text-2xl tabular-nums"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {count} 人（{pct}%）
                        </span>
                      )}
                    </div>
                    <div className="text-xl sm:text-2xl" style={{ color: 'var(--text-primary)' }}>
                      {label}
                    </div>
                    {summary && (
                      <div
                        className="h-3 overflow-hidden rounded-full"
                        style={{ background: 'var(--bg-sunken)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(4, pct)}%`,
                            background: isMinority ? 'var(--accent-gold)' : 'var(--accent-primary)'
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </ScreenStageCard>

          {summary?.loneWolfPlayerId && (
            <ScreenStageCard glow className="py-6 text-center space-y-2">
              <div className="text-2xl sm:text-3xl" style={{ color: 'var(--accent-gold)' }}>
                🐺 独狼暴击！
                {pMap.get(summary.loneWolfPlayerId)?.name ?? '玩家'} 独享唯一少数派且预测命中，暴击
                +4 分！
              </div>
              {summary.loneWolfTargetId && (
                <div className="text-lg sm:text-xl" style={{ color: 'var(--text-primary)' }}>
                  独狼点名受罚：{pMap.get(summary.loneWolfTargetId)?.name ?? '玩家'}
                </div>
              )}
            </ScreenStageCard>
          )}

          {(state.stage === 'choosing' || state.stage === 'predicting') && (
            <ScreenStageCard>
              <ScreenProgressPills
                players={seatedPlayers}
                doneIds={
                  state.stage === 'choosing' ? state.chosenPlayerIds : state.predictedPlayerIds
                }
                label={state.stage === 'choosing' ? '秘密表态进度' : '少数派押注进度'}
              />
            </ScreenStageCard>
          )}
        </div>
      )}
    </div>
  );
}
