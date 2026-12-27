import type { WhoSaidItClientState } from '@xigames/games';
import { MessageSquareQuote, Sparkles } from 'lucide-react';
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

export function WhoSaidItScreenView({
  state,
  players
}: PublicScreenGameProps<WhoSaidItClientState>) {
  const pMap = buildPlayerMap(players);
  const seatedPlayers = state.seatOrder
    .map((id) => pMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`谁说的 · 第 ${state.round} / ${state.totalRounds} 轮`}
        title={
          state.stage === 'writing'
            ? '匿名写一句大实话'
            : state.stage === 'guessing'
              ? `第 ${state.activeEntryIndex + 1} / ${state.totalEntries} 条匿名发言 · 猜作者`
              : state.stage === 'round-result'
                ? '本轮真实作者全揭晓'
                : '语癖侦探总榜'
        }
        subtitle={`题目：${state.currentPrompt.text}`}
        endsAt={state.stage === 'writing' || state.stage === 'guessing' ? state.stageEndsAt : null}
      />

      {state.stage === 'writing' && (
        <div className="space-y-5">
          <ScreenStageCard glow className="py-8 text-center">
            <div
              className="mx-auto max-w-4xl text-3xl sm:text-4xl xl:text-5xl leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              「{state.currentPrompt.text}」
            </div>
          </ScreenStageCard>
          <ScreenStageCard>
            <ScreenProgressPills
              players={seatedPlayers}
              doneIds={state.respondedPlayerIds}
              label="匿名回答提交进度"
            />
          </ScreenStageCard>
        </div>
      )}

      {state.stage === 'guessing' && state.currentEntry && (
        <div className="space-y-5">
          <ScreenStageCard glow className="py-10 text-center space-y-4">
            <Badge tone="gold" className="px-4 py-1 text-base">
              <MessageSquareQuote className="h-4 w-4" />
              <span>{state.currentEntry.label}</span>
            </Badge>
            <div
              className="mx-auto max-w-4xl text-3xl sm:text-5xl leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              “{state.currentEntry.text}”
            </div>
            <p className="text-base sm:text-lg" style={{ color: 'var(--text-secondary)' }}>
              全桌品一品这股语癖，在手机上选出你认定的作者
            </p>
          </ScreenStageCard>
          <ScreenStageCard>
            <ScreenProgressPills
              players={seatedPlayers}
              doneIds={state.guessedPlayerIds}
              label="猜作者进度"
            />
          </ScreenStageCard>
        </div>
      )}

      {state.stage === 'round-result' && state.lastRoundResult && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(() => {
            const likeCounts = state.roundLikeCounts ?? {};
            const maxLikes = Math.max(
              0,
              ...state.lastRoundResult.revealedEntries.map(
                (e) => likeCounts[e.anonId] ?? e.likeCount ?? 0
              )
            );
            return state.lastRoundResult.revealedEntries.map((entry) => {
              const author = pMap.get(entry.authorId);
              const likes = likeCounts[entry.anonId] ?? entry.likeCount ?? 0;
              const isLeading = maxLikes >= 1 && likes === maxLikes;
              return (
                <ScreenStageCard key={entry.anonId} glow className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="gold">{entry.label}</Badge>
                    <div className="flex items-center gap-2">
                      {state.config.enablePunchlineLikes && likes > 0 && (
                        <Badge tone={isLeading ? 'gold' : 'primary'}>
                          🔥 爆梗赞 {likes}
                          {isLeading ? ' · 领跑' : ''}
                        </Badge>
                      )}
                      <Badge tone="success">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{entry.correctGuesserIds.length} 人猜中</span>
                      </Badge>
                    </div>
                  </div>
                  <div className="text-2xl leading-snug" style={{ color: 'var(--text-primary)' }}>
                    “{entry.text}”
                  </div>
                  <div
                    className="flex items-center justify-between border-t pt-3"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2.5">
                      {author && (
                        <UserAvatar
                          userId={author.userId}
                          avatar={author.avatar}
                          alt={author.name}
                          className="h-9 w-9 rounded-full text-xl"
                        />
                      )}
                      <span className="text-lg" style={{ color: 'var(--accent-gold)' }}>
                        作者：{author?.name ?? '玩家'}
                      </span>
                    </div>
                    {entry.correctGuesserIds.length > 0 && (
                      <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
                        猜中：
                        {entry.correctGuesserIds.map((id) => pMap.get(id)?.name ?? '').join('、')}
                      </span>
                    )}
                  </div>
                </ScreenStageCard>
              );
            });
          })()}
        </div>
      )}

      {state.stage === 'finished' && (
        <ScreenLeaderboard
          title="熟人语癖识别总榜"
          players={players}
          entries={state.seatOrder.map((pid) => ({
            playerId: pid,
            score: state.scores[pid] ?? 0,
            meta: `猜中 ${state.stats[pid]?.guessesCorrect ?? 0} / ${state.stats[pid]?.guessesTotal ?? 0}`
          }))}
        />
      )}
    </div>
  );
}
