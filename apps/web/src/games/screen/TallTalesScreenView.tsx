import type { TallTalesClientState } from '@xigames/games';
import { Eye, MessageCircleQuestion } from 'lucide-react';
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

export function TallTalesScreenView({
  state,
  players
}: PublicScreenGameProps<TallTalesClientState>) {
  const pMap = buildPlayerMap(players);
  const speaker = pMap.get(state.currentSpeakerId);
  const voters = state.seatOrder
    .filter((id) => id !== state.currentSpeakerId)
    .map((id) => pMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const currentQuestionerId = state.questionerOrder[state.questionerIndex];
  const currentQuestioner = currentQuestionerId ? pMap.get(currentQuestionerId) : undefined;

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`全桌撒谎局 · 第 ${state.round} / ${state.totalRounds} 轮`}
        title={
          state.stage === 'finished'
            ? '最佳影帝 & 测谎大师总榜'
            : state.stage === 'prepare'
              ? `${speaker?.name ?? '讲述人'} 正在私下锁定真假`
              : state.stage === 'questioning'
                ? `${speaker?.name ?? '讲述人'} 故事开讲 · 全桌追问中`
                : state.stage === 'voting'
                  ? '全桌投票：TA 是在说真话还是瞎编？'
                  : `真相揭晓：${state.revealedClaim === 'truth' ? '千真万确！' : '全在瞎编！'}`
        }
        endsAt={state.stage === 'voting' ? state.voteEndsAt : null}
      />

      {state.stage === 'finished' ? (
        <ScreenLeaderboard
          title="全桌撒谎局总榜"
          players={players}
          entries={state.seatOrder.map((pid) => ({
            playerId: pid,
            score: state.scores[pid] ?? 0,
            meta: `骗过 ${state.stats[pid]?.fooledTotal ?? 0} 人 · 识破 ${state.stats[pid]?.guessesCorrect ?? 0} 次`
          }))}
        />
      ) : (
        <div className="space-y-5">
          <ScreenStageCard glow className="py-8 text-center space-y-4">
            {speaker && (
              <div className="flex items-center justify-center gap-3">
                <UserAvatar
                  userId={speaker.userId}
                  avatar={speaker.avatar}
                  alt={speaker.name}
                  className="h-16 w-16 rounded-full text-4xl"
                />
                <div className="text-left">
                  <div className="text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
                    {speaker.name}
                  </div>
                  <Badge tone={state.claimLocked ? 'success' : 'neutral'}>
                    {state.claimLocked ? '已锁定真假底牌' : '正在准备故事...'}
                  </Badge>
                </div>
              </div>
            )}

            <div
              className="mx-auto max-w-4xl text-2xl sm:text-4xl leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              主题：{state.currentPrompt.text}
            </div>

            {state.stage === 'questioning' && currentQuestioner && (
              <Badge tone="gold" className="px-4 py-1.5 text-base">
                <MessageCircleQuestion className="h-4 w-4" />
                <span>当前追问席：{currentQuestioner.name}</span>
              </Badge>
            )}
          </ScreenStageCard>

          {state.stage === 'voting' && (
            <ScreenStageCard>
              <ScreenProgressPills
                players={voters}
                doneIds={state.votedPlayerIds}
                label="真假竞猜投票进度"
              />
            </ScreenStageCard>
          )}

          {state.stage === 'round-result' && state.lastRoundResult && (
            <ScreenStageCard glow className="space-y-4 text-center">
              <Eye className="mx-auto h-10 w-10" style={{ color: 'var(--accent-gold)' }} />
              <div className="text-3xl sm:text-4xl" style={{ color: 'var(--accent-gold)' }}>
                答案是：{state.revealedClaim === 'truth' ? '真实经历' : '纯属瞎编'}
              </div>
              <div className="flex flex-wrap justify-center gap-4 text-lg">
                <Badge tone="success" className="px-4 py-1.5 text-base">
                  识破真相：{state.lastRoundResult.correctVoterIds.length} 人
                </Badge>
                <Badge tone="danger" className="px-4 py-1.5 text-base">
                  被成功忽悠：{state.lastRoundResult.fooledVoterIds.length} 人
                </Badge>
              </div>
            </ScreenStageCard>
          )}
        </div>
      )}
    </div>
  );
}
