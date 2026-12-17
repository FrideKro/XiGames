import type { UndercoverClientState } from '@xigames/games';
import { Crown, Mic, Sparkles, Vote } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { Badge } from '../../components/ui';
import {
  buildPlayerMap,
  ScreenBanner,
  ScreenPlayerChip,
  ScreenProgressPills,
  ScreenStageCard
} from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

export function UndercoverScreenView({
  state,
  players
}: PublicScreenGameProps<UndercoverClientState>) {
  const pMap = buildPlayerMap(players);
  const currentSpeaker = state.currentSpeakerId ? pMap.get(state.currentSpeakerId) : undefined;
  const alivePlayers = state.alivePlayerIds
    .map((id) => pMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`谁是卧底 · 第 ${state.round} 轮 · ${state.category || '聚会词库'}`}
        title={
          state.stage === 'speaking'
            ? currentSpeaker
              ? `当前发言：${currentSpeaker.name}`
              : '轮流描述词卡'
            : state.stage === 'voting'
              ? state.pkCandidates
                ? '平票 PK 投票对决'
                : '全员投票揪卧底'
              : state.stage === 'blank-guess'
                ? '白板出局 · 终极猜词翻盘'
                : state.stage === 'vote-result' || state.stage === 'elimination-window'
                  ? '本轮投票结果揭晓'
                  : '终局真相大白'
        }
        subtitle={
          state.revealedSummary
            ? state.revealedSummary.winReason
            : '公屏不展示任何词卡，请大家多观察彼此微表情'
        }
        endsAt={state.eliminationWindowEndsAt}
      />

      {state.stage === 'speaking' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <ScreenStageCard
            glow
            className="flex flex-col items-center justify-center py-10 text-center space-y-4"
          >
            <Badge tone="gold" className="px-3.5 py-1 text-sm">
              <Mic className="h-3.5 w-3.5" />
              <span>正在发言</span>
            </Badge>
            {currentSpeaker && (
              <UserAvatar
                userId={currentSpeaker.userId}
                avatar={currentSpeaker.avatar}
                alt={currentSpeaker.name}
                className="h-24 w-24 rounded-full text-5xl"
              />
            )}
            <div className="text-3xl sm:text-5xl" style={{ color: 'var(--text-primary)' }}>
              {currentSpeaker?.name ?? '准备发言'}
            </div>
            {state.currentChallenge && (
              <div
                className="mx-auto max-w-xl rounded-2xl border px-5 py-3 text-lg"
                style={{
                  borderColor: 'var(--accent-gold)',
                  background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-elevated))',
                  color: 'var(--accent-gold)'
                }}
              >
                <Sparkles className="mr-1.5 inline h-4 w-4" />
                发言挑战：{state.currentChallenge}
              </div>
            )}
          </ScreenStageCard>

          <ScreenStageCard className="space-y-3">
            <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
              本轮发言顺位与存活状态
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {players.map((p) => {
                const alive = state.alivePlayerIds.includes(p.id);
                return (
                  <ScreenPlayerChip
                    key={p.id}
                    player={p}
                    highlight={p.id === state.currentSpeakerId}
                    dimmed={!alive}
                    subtitle={
                      !alive
                        ? (state.eliminatedDisplays[p.id] ?? '已出局')
                        : p.id === state.currentSpeakerId
                          ? '正在描述...'
                          : '存活'
                    }
                  />
                );
              })}
            </div>
          </ScreenStageCard>
        </div>
      )}

      {state.stage === 'voting' && (
        <ScreenStageCard glow className="space-y-4">
          <div className="flex items-center gap-2 text-xl" style={{ color: 'var(--text-primary)' }}>
            <Vote className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
            <span>存活玩家秘密投票中</span>
          </div>
          <ScreenProgressPills
            players={alivePlayers}
            doneIds={state.votedPlayerIds}
            label="投票进度"
          />
        </ScreenStageCard>
      )}

      {state.stage === 'voting' && state.pkCandidates && state.pkCandidates.length > 0 && (
        <ScreenStageCard glow className="py-6 text-center space-y-4">
          <Badge tone="danger" className="px-4 py-1 text-base">
            平票 PK 焦点对决
          </Badge>
          <div className="flex flex-wrap justify-center gap-5">
            {state.pkCandidates.map((pid) => (
              <ScreenPlayerChip key={pid} player={pMap.get(pid)} highlight subtitle="PK 候选人" />
            ))}
          </div>
        </ScreenStageCard>
      )}

      {state.stage === 'blank-guess' && (
        <ScreenStageCard glow className="py-10 text-center space-y-3">
          <Badge tone="gold" className="px-4 py-1 text-base">
            白板反猜绝杀
          </Badge>
          <div className="text-3xl" style={{ color: 'var(--text-primary)' }}>
            {pMap.get(state.pendingBlankPlayerId ?? '')?.name ?? '白板玩家'} 正在输入猜测的平民词...
          </div>
        </ScreenStageCard>
      )}

      {(state.stage === 'vote-result' || state.stage === 'elimination-window') &&
        state.lastRoundResult && (
          <ScreenStageCard glow className="py-8 text-center space-y-3">
            <div className="text-2xl sm:text-3xl" style={{ color: 'var(--accent-gold)' }}>
              {state.lastRoundResult.eliminatedPlayerId
                ? `${pMap.get(state.lastRoundResult.eliminatedPlayerId)?.name ?? '玩家'} 被投出局`
                : '本轮无人出局'}
            </div>
            <p className="text-lg" style={{ color: 'var(--text-secondary)' }}>
              准备进入下一轮描述
            </p>
          </ScreenStageCard>
        )}

      {state.stage === 'finished' && state.revealedSummary && (
        <ScreenStageCard glow className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <Badge tone="gold" className="px-3.5 py-1 text-base">
                <Crown className="h-4 w-4" />
                <span>{state.revealedSummary.winReason}</span>
              </Badge>
              <div className="text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
                平民词：{state.revealedSummary.civilianWord} · 卧底词：
                {state.revealedSummary.undercoverWord}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {players.map((p) => {
              const info = state.revealedSummary!.rolesByPlayer[p.id];
              const roleText =
                info?.role === 'undercover' ? '卧底' : info?.role === 'blank' ? '白板' : '平民';
              return (
                <ScreenPlayerChip
                  key={p.id}
                  player={p}
                  highlight={info?.role === 'undercover' || info?.role === 'blank'}
                  subtitle={`${roleText}${info?.word ? ` · ${info.word}` : ''}`}
                />
              );
            })}
          </div>
        </ScreenStageCard>
      )}
    </div>
  );
}
