import { useMemo } from 'react';
import { MOST_LIKELY_THEME_LABELS, type MostLikelyClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import { CountdownBadge } from '../components/CountdownBadge';
import { UserAvatar } from '../components/UserAvatar';

interface MostLikelyViewProps {
  state: MostLikelyClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

export function MostLikelyView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: MostLikelyViewProps) {
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const seatedPlayers = useMemo(
    () =>
      state.seatOrder.map((id) => {
        const p = playerMap.get(id);
        return {
          id,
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

  const stageLabel =
    state.stage === 'voting'
      ? '阶段一：匿名投人'
      : state.stage === 'predicting'
        ? '阶段二：预测票王'
        : state.stage === 'round-result'
          ? '本轮揭晓'
          : '终局称号榜';

  return (
    <div className="space-y-4">
      <section className="cyber-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs"
              style={{ background: 'var(--bg-soft)', color: 'var(--accent-primary)' }}
            >
              第 {state.round} / {state.totalRounds} 轮
            </span>
            <span
              className="rounded-full px-3 py-1 text-xs"
              style={{ background: 'var(--bg-soft)', color: 'var(--text-secondary)' }}
            >
              {MOST_LIKELY_THEME_LABELS[state.currentPrompt.theme]}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {stageLabel}
            </span>
          </div>
          {state.stageEndsAt && (state.stage === 'voting' || state.stage === 'predicting') && (
            <CountdownBadge endsAt={state.stageEndsAt} />
          )}
        </div>

        {state.stage !== 'finished' && (
          <div
            className="mt-4 rounded-2xl p-4 text-center"
            style={{
              background: 'var(--bg-soft)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              今晚在座各位中，谁最像……
            </div>
            <div
              className="mt-2 break-words text-base leading-relaxed sm:text-lg"
              style={{ color: 'var(--text-primary)' }}
            >
              {state.currentPrompt.text}
            </div>
          </div>
        )}
      </section>

      {state.stage === 'voting' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              点击你认为最符合的人（全程匿名）
            </div>
            <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              已投票 {state.votedPlayerIds.length} / {state.seatOrder.length}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {seatedPlayers.map((p) => {
              const selected = state.myVote === p.id;
              const disabled = !isSeated || (!state.config.allowSelfVote && p.id === selfPlayerId);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => void onAction('cast-vote', { targetId: p.id })}
                  className="flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition active:scale-[0.98] disabled:opacity-45"
                  style={{
                    background: selected ? 'var(--accent-primary)' : 'var(--bg-soft)',
                    color: selected ? '#fffaf3' : 'var(--text-primary)',
                    border: selected
                      ? '1px solid var(--accent-primary)'
                      : '1px solid var(--border-subtle)'
                  }}
                >
                  <UserAvatar
                    avatar={p.avatar}
                    alt={p.name}
                    className="h-9 w-9 rounded-xl text-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{p.name}</div>
                    <div
                      className="text-xs"
                      style={{ color: selected ? '#fff3e2' : 'var(--text-muted)' }}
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

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              {isSeated && state.myVote && (
                <button
                  type="button"
                  onClick={() => void onAction('retract-vote')}
                  className="rounded-xl px-3 py-2 text-xs"
                  style={{
                    background: 'var(--bg-soft)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  撤回选择
                </button>
              )}
            </div>
            {isAdmin && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onAction('reroll-prompt')}
                  className="rounded-xl px-3 py-2 text-xs"
                  style={{
                    background: 'var(--bg-soft)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  更换题目
                </button>
                <button
                  type="button"
                  onClick={() => void onAction('advance-to-predict')}
                  className="rounded-xl px-3.5 py-2 text-xs"
                  style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
                >
                  锁定投票并预测票王
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {state.stage === 'predicting' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              投票已锁定！猜一猜谁会是本轮票王（猜中 +1 分）
            </div>
            <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              已预测 {state.predictedPlayerIds.length} / {state.seatOrder.length}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {seatedPlayers.map((p) => {
              const selected = state.myPrediction === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!isSeated}
                  onClick={() => void onAction('submit-prediction', { targetId: p.id })}
                  className="flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition active:scale-[0.98] disabled:opacity-45"
                  style={{
                    background: selected ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                    color: selected ? '#fffaf3' : 'var(--text-primary)',
                    border: selected
                      ? '1px solid var(--accent-secondary)'
                      : '1px solid var(--border-subtle)'
                  }}
                >
                  <UserAvatar
                    avatar={p.avatar}
                    alt={p.name}
                    className="h-9 w-9 rounded-xl text-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{p.name}</div>
                    <div
                      className="text-xs"
                      style={{ color: selected ? '#e6fffb' : 'var(--text-muted)' }}
                    >
                      {selected ? '押TA当票王' : predictedSet.has(p.id) ? '已预测' : '思考中'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => void onAction('reveal-round')}
                className="rounded-xl px-4 py-2 text-xs"
                style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
              >
                提前揭晓本轮
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'round-result' && state.lastRoundResult && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div
            className="rounded-2xl p-4 text-center"
            style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
          >
            {state.lastRoundResult.isAllAbstain ? (
              <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                本轮全员弃票，不产生票王与预测分
              </div>
            ) : (
              <>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {state.lastRoundResult.isTie ? '本轮并列票王' : '本轮票王'}
                </div>
                <div className="mt-1 text-lg" style={{ color: 'var(--accent-primary)' }}>
                  {state.lastRoundResult.winnerIds
                    .map((id) => playerMap.get(id)?.name ?? '离席玩家')
                    .join('、')}{' '}
                  · {state.lastRoundResult.maxVotes} 票
                </div>
                <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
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
                      style={{ background: 'var(--bg-soft)' }}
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

          {isAdmin && (
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {state.round < state.totalRounds && (
                <button
                  type="button"
                  onClick={() => void onAction('finish-game')}
                  className="rounded-xl px-3.5 py-2 text-xs"
                  style={{
                    background: 'var(--bg-soft)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  提前结算
                </button>
              )}
              <button
                type="button"
                onClick={() => void onAction('next-round')}
                className="rounded-xl px-4 py-2 text-xs"
                style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
              >
                {state.round >= state.totalRounds ? '查看终局称号榜' : '下一轮'}
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'finished' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center">
            <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
              今晚谁最像 · 终局榜单
            </div>
            <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              共完成 {state.history.length} 轮匿名投票与票王竞猜
            </div>
          </div>

          {state.awards.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {state.awards.map((award) => (
                <div
                  key={award.title}
                  className="rounded-2xl p-3.5"
                  style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                    {award.title}
                  </div>
                  <div
                    className="mt-1 break-words text-sm"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {award.playerIds.map((id) => playerMap.get(id)?.name ?? '离席玩家').join('、')}
                  </div>
                  <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {award.metricLabel}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              预测积分榜
            </div>
            {rankedScores.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl px-3 py-2 text-sm"
                style={{ background: 'var(--bg-soft)' }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-5 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    #{idx + 1}
                  </span>
                  <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                    {p.name}
                  </span>
                </div>
                <span className="shrink-0 tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                  {state.scores[p.id] ?? 0} 分
                </span>
              </div>
            ))}
          </div>

          {isAdmin && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={onRestart}
                className="rounded-2xl px-6 py-2.5 text-sm"
                style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
              >
                再来一局
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
