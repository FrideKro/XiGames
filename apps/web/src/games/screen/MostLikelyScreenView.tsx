import type { MostLikelyClientState } from '@xigames/games';
import { Award, Flame } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { Badge } from '../../components/ui';
import {
  buildPlayerMap,
  ScreenBanner,
  ScreenLeaderboard,
  ScreenProgressPills,
  ScreenStageCard
} from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

export function MostLikelyScreenView({
  state,
  players
}: PublicScreenGameProps<MostLikelyClientState>) {
  const pMap = buildPlayerMap(players);
  const seatedPlayers = state.seatOrder
    .map((id) => pMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`今晚谁最像 · 第 ${state.round} / ${state.totalRounds} 轮`}
        title={
          state.stage === 'finished'
            ? '全桌称号颁奖典礼'
            : state.stage === 'voting'
              ? '匿名投票指人'
              : state.stage === 'predicting'
                ? '预测本轮票王'
                : '票王揭晓时刻'
        }
        endsAt={state.stage === 'voting' || state.stage === 'predicting' ? state.stageEndsAt : null}
      />

      {state.stage !== 'finished' && (
        <ScreenStageCard glow className="py-8 text-center space-y-3">
          <Badge tone="primary" className="px-3.5 py-1 text-sm">
            <Flame className="h-3.5 w-3.5" />
            <span>本轮灵魂拷问</span>
          </Badge>
          <div
            className="mx-auto max-w-4xl text-3xl sm:text-4xl xl:text-5xl leading-snug"
            style={{ color: 'var(--text-primary)' }}
          >
            {state.currentPrompt.text}
          </div>
        </ScreenStageCard>
      )}

      {state.stage === 'voting' && (
        <ScreenStageCard>
          <ScreenProgressPills
            players={seatedPlayers}
            doneIds={state.votedPlayerIds}
            label="匿名指人投票进度"
          />
        </ScreenStageCard>
      )}

      {state.stage === 'predicting' && (
        <ScreenStageCard>
          <ScreenProgressPills
            players={seatedPlayers}
            doneIds={state.predictedPlayerIds}
            label="预测谁会当选票王"
          />
        </ScreenStageCard>
      )}

      {state.stage === 'round-result' && state.lastRoundResult && (
        <ScreenStageCard glow className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-2xl sm:text-3xl" style={{ color: 'var(--accent-gold)' }}>
              本轮票王：
              {state.lastRoundResult.winnerIds.length > 0
                ? state.lastRoundResult.winnerIds
                    .map((id) => pMap.get(id)?.name ?? '玩家')
                    .join('、')
                : '本轮弃权'}
              {state.lastRoundResult.isTie ? '（并列）' : ''}
            </div>
            <Badge tone="gold" className="text-base">
              最高 {state.lastRoundResult.maxVotes} 票
            </Badge>
          </div>
          <div className="space-y-3">
            {state.lastRoundResult.tallies.map((item) => {
              const p = pMap.get(item.playerId);
              const pct =
                state.lastRoundResult!.totalVotes > 0
                  ? Math.round((item.votes / state.lastRoundResult!.totalVotes) * 100)
                  : 0;
              const isWinner = state.lastRoundResult!.winnerIds.includes(item.playerId);
              return (
                <div key={item.playerId} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {p && (
                        <UserAvatar
                          userId={p.userId}
                          avatar={p.avatar}
                          alt={p.name}
                          className="h-9 w-9 rounded-full text-xl"
                        />
                      )}
                      <span className="text-lg sm:text-xl" style={{ color: 'var(--text-primary)' }}>
                        {p?.name ?? '玩家'}
                      </span>
                    </div>
                    <span
                      className="text-xl tabular-nums"
                      style={{ color: isWinner ? 'var(--accent-gold)' : 'var(--text-secondary)' }}
                    >
                      {item.votes} 票（{pct}%）
                    </span>
                  </div>
                  <div
                    className="h-3.5 overflow-hidden rounded-full"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(4, pct)}%`,
                        background: isWinner ? 'var(--accent-gold)' : 'var(--accent-primary)'
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {state.lastRoundResult.kingChallenges &&
            Object.keys(state.lastRoundResult.kingChallenges).length > 0 && (
              <div
                className="space-y-2 border-t pt-4"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {Object.values(state.lastRoundResult.kingChallenges).map((ch) => {
                  const kingName = pMap.get(ch.kingId)?.name ?? '票王';
                  const suspectName = pMap.get(ch.suspectId)?.name ?? '玩家';
                  const reactionText =
                    ch.reaction === 'appeal'
                      ? '「纯属污蔑！」'
                      : ch.reaction === 'toast'
                        ? '「来都来了干一杯！」'
                        : '「行吧我认栽！」';
                  return (
                    <div
                      key={ch.kingId}
                      className="text-lg sm:text-xl"
                      style={{
                        color: ch.hit ? 'var(--accent-gold)' : 'var(--text-secondary)'
                      }}
                    >
                      👑 {kingName} {reactionText} 盲抓 {suspectName} ——{' '}
                      {ch.hit ? '🎯 命中真凶，反杀 +1 分！' : '😅 冤枉好人！'}
                    </div>
                  );
                })}
              </div>
            )}
        </ScreenStageCard>
      )}

      {state.stage === 'finished' && (
        <div className="space-y-5">
          {state.awards.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {state.awards.map((award) => (
                <ScreenStageCard key={award.title} glow className="space-y-2 text-center">
                  <Award className="mx-auto h-8 w-8" style={{ color: 'var(--accent-gold)' }} />
                  <div className="text-2xl" style={{ color: 'var(--accent-gold)' }}>
                    {award.title}
                  </div>
                  <div className="text-xl" style={{ color: 'var(--text-primary)' }}>
                    {award.playerIds.map((id) => pMap.get(id)?.name ?? '玩家').join('、')}
                  </div>
                  <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                    {award.metricLabel} · {award.description}
                  </div>
                </ScreenStageCard>
              ))}
            </div>
          )}
          <ScreenLeaderboard
            title="读心预测总榜"
            players={players}
            entries={state.seatOrder.map((pid) => ({
              playerId: pid,
              score: state.scores[pid] ?? 0
            }))}
          />
        </div>
      )}
    </div>
  );
}
