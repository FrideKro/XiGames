import { useMemo, useState } from 'react';
import {
  MOST_LIKELY_THEME_LABELS,
  type MostLikelyClientState,
  type MostLikelyKingReaction
} from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import {
  CustomPromptSubmitSheet,
  HostStageBar,
  PhaseHeader,
  PodiumLeaderboard,
  WaitingPlayersBar
} from '../components/game';
import { Button } from '../components/ui';
import { UserAvatar } from '../components/UserAvatar';
import { useAudioStore } from '../stores/audioStore';

interface MostLikelyViewProps {
  state: MostLikelyClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

const STEPS = [
  { key: 'voting', label: '匿名投人' },
  { key: 'predicting', label: '预测票王' },
  { key: 'round-result', label: '本轮揭晓' }
] as const;

export function MostLikelyView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: MostLikelyViewProps) {
  const [kingReaction, setKingReaction] = useState<MostLikelyKingReaction>('accept');
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const seatedPlayers = useMemo(
    () =>
      state.seatOrder.map((id) => {
        const p = playerMap.get(id);
        return {
          id,
          userId: p?.userId,
          name: p?.name ?? '离席玩家',
          avatar: p?.avatar ?? '🦊',
          online: p?.online ?? false
        };
      }),
    [state.seatOrder, playerMap]
  );

  const isSeated = state.seatOrder.includes(selfPlayerId);
  const votedSet = useMemo(() => new Set(state.votedPlayerIds), [state.votedPlayerIds]);
  const predictedSet = useMemo(() => new Set(state.predictedPlayerIds), [state.predictedPlayerIds]);

  const rankedScores = useMemo(
    () => [...seatedPlayers].sort((a, b) => (state.scores[b.id] ?? 0) - (state.scores[a.id] ?? 0)),
    [seatedPlayers, state.scores]
  );

  return (
    <div className="space-y-4">
      <PhaseHeader
        round={state.round}
        totalRounds={state.totalRounds}
        themeLabel={`${MOST_LIKELY_THEME_LABELS[state.currentPrompt.theme]}${state.currentPrompt.origin === 'ai' ? ' · AI 定制' : state.currentPrompt.origin === 'custom' ? ' · 本桌内梗' : ''}`}
        steps={state.stage === 'finished' ? undefined : STEPS}
        activeStepKey={state.stage}
        endsAt={
          state.stageEndsAt && (state.stage === 'voting' || state.stage === 'predicting')
            ? state.stageEndsAt
            : null
        }
        promptEyebrow={state.stage !== 'finished' ? '今晚在座各位中，谁最像……' : undefined}
        prompt={state.stage !== 'finished' ? state.currentPrompt.text : undefined}
      />

      {state.stage !== 'finished' && isSeated && (
        <CustomPromptSubmitSheet
          mode="single-text"
          queueCount={state.customQueueCount ?? 0}
          remaining={state.myCustomRemaining ?? 0}
          onSubmit={onAction}
        />
      )}

      {state.stage === 'voting' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            点击你认为最符合的人（全程匿名）
          </div>

          <WaitingPlayersBar
            players={players}
            eligibleIds={state.seatOrder}
            completedIds={state.votedPlayerIds}
            countLabel="已投票"
          />

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {seatedPlayers.map((p) => {
              const selected = state.myVote === p.id;
              const disabled = !isSeated || (!state.config.allowSelfVote && p.id === selfPlayerId);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => void onAction('cast-vote', { targetId: p.id })}
                  className="flex min-h-14 items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.98] disabled:opacity-45"
                  style={{
                    background: selected ? 'var(--accent-primary)' : 'var(--bg-soft)',
                    color: selected ? 'var(--text-inverse)' : 'var(--text-primary)',
                    borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    boxShadow: selected ? 'var(--glow-shadow)' : undefined
                  }}
                >
                  <UserAvatar
                    avatar={p.avatar}
                    userId={p.userId}
                    alt={p.name}
                    className="h-9 w-9 rounded-xl text-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{p.name}</div>
                    <div
                      className="text-xs"
                      style={{
                        color: selected ? 'var(--text-on-wood-muted)' : 'var(--text-muted)'
                      }}
                    >
                      {selected
                        ? '已选TA'
                        : !state.config.allowSelfVote && p.id === selfPlayerId
                          ? '不可自投'
                          : votedSet.has(p.id)
                            ? '已投完'
                            : '思考中'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <HostStageBar
            isAdmin={isAdmin}
            waitingText="等待全员投票或房主进入票王预测…"
            leftSlot={
              isSeated && state.myVote ? (
                <Button variant="secondary" size="sm" onClick={() => void onAction('retract-vote')}>
                  撤回选择
                </Button>
              ) : undefined
            }
          >
            <Button variant="secondary" size="sm" onClick={() => void onAction('reroll-prompt')}>
              更换题目
            </Button>
            <Button variant="primary" size="sm" onClick={() => void onAction('advance-to-predict')}>
              锁定投票并预测票王
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'predicting' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            投票已锁定！猜一猜谁会是本轮票王（猜中 +1 分）
          </div>

          <WaitingPlayersBar
            players={players}
            eligibleIds={state.seatOrder}
            completedIds={state.predictedPlayerIds}
            countLabel="已预测"
          />

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {seatedPlayers.map((p) => {
              const selected = state.myPrediction === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!isSeated}
                  onClick={() => void onAction('submit-prediction', { targetId: p.id })}
                  className="flex min-h-14 items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.98] disabled:opacity-45"
                  style={{
                    background: selected ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                    color: selected ? 'var(--text-inverse)' : 'var(--text-primary)',
                    borderColor: selected ? 'var(--accent-secondary)' : 'var(--border-subtle)',
                    boxShadow: selected ? 'var(--card-shadow)' : undefined
                  }}
                >
                  <UserAvatar
                    avatar={p.avatar}
                    userId={p.userId}
                    alt={p.name}
                    className="h-9 w-9 rounded-xl text-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{p.name}</div>
                    <div
                      className="text-xs"
                      style={{
                        color: selected ? 'var(--text-on-wood-muted)' : 'var(--text-muted)'
                      }}
                    >
                      {selected ? '押TA当票王' : predictedSet.has(p.id) ? '已预测' : '思考中'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <HostStageBar isAdmin={isAdmin} waitingText="等待全员预测或房主揭晓票王…">
            <Button variant="primary" size="sm" onClick={() => void onAction('reveal-round')}>
              提前揭晓本轮
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'round-result' && state.lastRoundResult && (
        <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="tavern-wood-dock rounded-2xl p-4 text-center space-y-1">
            {state.lastRoundResult.isAllAbstain ? (
              <div className="text-sm" style={{ color: 'var(--text-on-wood-muted)' }}>
                本轮全员弃票，不产生票王与预测分
              </div>
            ) : (
              <>
                <div className="text-xs" style={{ color: '#fbbf24' }}>
                  {state.lastRoundResult.isTie ? '本轮并列票王' : '本轮票王'}
                </div>
                <div className="text-lg sm:text-xl" style={{ color: 'var(--text-on-wood)' }}>
                  {state.lastRoundResult.winnerIds
                    .map((id) => playerMap.get(id)?.name ?? '离席玩家')
                    .join('、')}{' '}
                  · {state.lastRoundResult.maxVotes} 票
                </div>
                <div className="text-xs" style={{ color: 'var(--text-on-wood-muted)' }}>
                  有效票 {state.lastRoundResult.totalVotes} 票
                  {state.lastRoundResult.abstainCount > 0
                    ? ` · 弃票 ${state.lastRoundResult.abstainCount} 人`
                    : ''}
                </div>
              </>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              匿名得票分布（仅展示聚合票数）
            </div>
            {state.lastRoundResult.tallies
              .filter((item) => item.votes > 0)
              .map((item) => {
                const name = playerMap.get(item.playerId)?.name ?? '离席玩家';
                const ratio =
                  state.lastRoundResult!.totalVotes > 0
                    ? Math.round((item.votes / state.lastRoundResult!.totalVotes) * 100)
                    : 0;
                const isWinner = state.lastRoundResult!.winnerIds.includes(item.playerId);
                return (
                  <div key={item.playerId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className="truncate"
                        style={{
                          color: isWinner ? 'var(--accent-primary)' : 'var(--text-primary)'
                        }}
                      >
                        {name}
                      </span>
                      <span
                        className="shrink-0 tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {item.votes} 票（{ratio}%）
                      </span>
                    </div>
                    <div
                      className="h-2 overflow-hidden rounded-full"
                      style={{ background: 'var(--bg-sunken)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(8, ratio)}%`,
                          background: isWinner ? 'var(--accent-primary)' : 'var(--accent-secondary)'
                        }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>

          {!state.lastRoundResult.isAllAbstain && (
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              本轮猜中票王（+1 分）：
              {state.lastRoundResult.correctPredictorIds.length > 0
                ? state.lastRoundResult.correctPredictorIds
                    .map((id) => playerMap.get(id)?.name ?? '离席玩家')
                    .join('、')
                : '无人猜中'}
            </div>
          )}

          {state.config.enableVoteKingChallenge &&
            !state.lastRoundResult.isAllAbstain &&
            state.lastRoundResult.winnerIds.length > 0 && (
              <div
                className="rounded-2xl border p-3.5 space-y-3"
                style={{
                  borderColor: 'var(--border-accent)',
                  background: 'var(--bg-soft)'
                }}
              >
                <div className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                  👑 票王反击时刻：盲抓一位投你的真凶（猜中 +1 分，不泄露他人票向）
                </div>
                {state.lastRoundResult.winnerIds.includes(selfPlayerId) &&
                  !state.lastRoundResult.kingChallenges?.[selfPlayerId] && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'accept', label: '认栽不狡辩' },
                            { id: 'appeal', label: '纯属污蔑' },
                            { id: 'toast', label: '来都来了干一杯' }
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setKingReaction(opt.id)}
                            className="rounded-full border px-2.5 py-1 text-xs transition"
                            style={{
                              borderColor:
                                kingReaction === opt.id
                                  ? 'var(--accent-gold)'
                                  : 'var(--border-subtle)',
                              background:
                                kingReaction === opt.id
                                  ? 'color-mix(in srgb, var(--accent-gold) 16%, var(--bg-elevated))'
                                  : 'var(--bg-elevated)',
                              color:
                                kingReaction === opt.id
                                  ? 'var(--accent-gold)'
                                  : 'var(--text-secondary)'
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {seatedPlayers
                          .filter((p) => p.id !== selfPlayerId)
                          .map((p) => (
                            <Button
                              key={p.id}
                              variant="secondary"
                              size="sm"
                              onClick={async () => {
                                const ok = await onAction('king-revenge-guess', {
                                  suspectId: p.id,
                                  reaction: kingReaction
                                });
                                if (ok !== false) {
                                  useAudioStore.getState().playSfx('reveal');
                                }
                              }}
                            >
                              指认 {p.name}
                            </Button>
                          ))}
                      </div>
                    </div>
                  )}

                {Object.values(state.lastRoundResult.kingChallenges ?? {}).map((ch) => {
                  const kingName = playerMap.get(ch.kingId)?.name ?? '票王';
                  const suspectName = playerMap.get(ch.suspectId)?.name ?? '玩家';
                  const reactionText =
                    ch.reaction === 'appeal'
                      ? '「纯属污蔑！」'
                      : ch.reaction === 'toast'
                        ? '「来都来了干一杯！」'
                        : '「行吧我认栽！」';
                  return (
                    <div
                      key={ch.kingId}
                      className="text-xs leading-relaxed"
                      style={{
                        color: ch.hit ? 'var(--accent-success)' : 'var(--text-secondary)'
                      }}
                    >
                      {kingName} {reactionText} 盲抓 {suspectName} ——{' '}
                      {ch.hit ? '🎯 命中真凶，反杀 +1 分！' : '😅 抓错了，冤枉好人！'}
                    </div>
                  );
                })}
              </div>
            )}

          <HostStageBar isAdmin={isAdmin} waitingText="等待房主开启下一轮…">
            {state.round < state.totalRounds && (
              <Button variant="secondary" size="sm" onClick={() => void onAction('finish-game')}>
                提前结算
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => void onAction('next-round')}>
              {state.round >= state.totalRounds ? '查看终局称号榜' : '下一轮'}
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'finished' && (
        <PodiumLeaderboard
          title="今晚谁最像 · 终局榜单"
          subtitle={`共完成 ${state.history.length} 轮匿名投票与票王竞猜`}
          headerSlot={
            state.awards.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {state.awards.map((award) => (
                  <div
                    key={award.title}
                    className="rounded-2xl border p-3.5"
                    style={{
                      background: 'var(--bg-soft)',
                      borderColor: 'var(--border-accent)'
                    }}
                  >
                    <div className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                      {award.title}
                    </div>
                    <div
                      className="mt-1 break-words text-sm"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {award.playerIds
                        .map((id) => playerMap.get(id)?.name ?? '离席玩家')
                        .join('、')}
                    </div>
                    <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {award.metricLabel}
                    </div>
                  </div>
                ))}
              </div>
            ) : undefined
          }
          entries={rankedScores.map((p) => ({
            id: p.id,
            userId: p.userId,
            name: p.name,
            avatar: p.avatar,
            scoreLabel: `${state.scores[p.id] ?? 0} 分`,
            isSelf: p.id === selfPlayerId
          }))}
          isAdmin={isAdmin}
          onRestart={onRestart}
        />
      )}
    </div>
  );
}
