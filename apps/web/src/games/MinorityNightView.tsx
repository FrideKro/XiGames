import { useMemo } from 'react';
import { MINORITY_NIGHT_THEME_LABELS, type MinorityNightClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import { CountdownBadge } from '../components/CountdownBadge';

interface MinorityNightViewProps {
  state: MinorityNightClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

export function MinorityNightView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: MinorityNightViewProps) {
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const isSeated = state.seatOrder.includes(selfPlayerId);

  const ranked = useMemo(
    () => [...state.seatOrder].sort((a, b) => (state.scores[b] ?? 0) - (state.scores[a] ?? 0)),
    [state.seatOrder, state.scores]
  );

  const stageLabel =
    state.stage === 'choosing'
      ? '阶段一：私下表态'
      : state.stage === 'predicting'
        ? '阶段二：预判少数派'
        : state.stage === 'round-result'
          ? '本轮揭晓'
          : '终局统计';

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
              {MINORITY_NIGHT_THEME_LABELS[state.currentDilemma.theme]}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {stageLabel}
            </span>
          </div>
          {state.stageEndsAt && (state.stage === 'choosing' || state.stage === 'predicting') && (
            <CountdownBadge endsAt={state.stageEndsAt} />
          )}
        </div>

        {state.stage !== 'finished' && (
          <div
            className="mt-4 rounded-2xl p-4 text-center"
            style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
          >
            <div
              className="break-words text-base leading-relaxed sm:text-lg"
              style={{ color: 'var(--text-primary)' }}
            >
              {state.currentDilemma.prompt}
            </div>
          </div>
        )}
      </section>

      {state.stage === 'choosing' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              私下二选一（锁定前可修改，不公开个人选择）
            </div>
            <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              已表态 {state.chosenPlayerIds.length} / {state.seatOrder.length}
            </div>
          </div>

          {isSeated && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void onAction('submit-choice', { choice: 'A' })}
                className="rounded-2xl p-4 text-left text-sm transition active:scale-[0.98]"
                style={{
                  background: state.myChoice === 'A' ? 'var(--accent-primary)' : 'var(--bg-soft)',
                  color: state.myChoice === 'A' ? '#fffaf3' : 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div className="text-xs opacity-80">选项 A</div>
                <div className="mt-1 break-words">{state.currentDilemma.optionA}</div>
              </button>
              <button
                type="button"
                onClick={() => void onAction('submit-choice', { choice: 'B' })}
                className="rounded-2xl p-4 text-left text-sm transition active:scale-[0.98]"
                style={{
                  background: state.myChoice === 'B' ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                  color: state.myChoice === 'B' ? '#fffaf3' : 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div className="text-xs opacity-80">选项 B</div>
                <div className="mt-1 break-words">{state.currentDilemma.optionB}</div>
              </button>
            </div>
          )}

          {isAdmin && (
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => void onAction('reroll-question')}
                className="rounded-xl px-3 py-2 text-xs"
                style={{
                  background: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                换题
              </button>
              <button
                type="button"
                onClick={() => void onAction('advance-to-predict')}
                className="rounded-xl px-4 py-2 text-xs"
                style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
              >
                锁定表态并预测
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'predicting' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              {state.myChoice
                ? `你已锁定选项 ${state.myChoice}，猜猜自己是不是少数派`
                : '你本轮未表态，等待已表态玩家完成预测'}
            </div>
            <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              已预测 {state.predictedPlayerIds.length} / {state.chosenPlayerIds.length}
            </div>
          </div>

          {isSeated && state.myChoice && (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void onAction('submit-prediction', { isMinority: true })}
                className="rounded-2xl px-4 py-3.5 text-sm transition active:scale-[0.98]"
                style={{
                  background:
                    state.myPrediction === true ? 'var(--accent-primary)' : 'var(--bg-soft)',
                  color: state.myPrediction === true ? '#fffaf3' : 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                我是少数派（猜对 +2 分）
              </button>
              <button
                type="button"
                onClick={() => void onAction('submit-prediction', { isMinority: false })}
                className="rounded-2xl px-4 py-3.5 text-sm transition active:scale-[0.98]"
                style={{
                  background:
                    state.myPrediction === false ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                  color: state.myPrediction === false ? '#fffaf3' : 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                我不是少数派（猜对 +1 分）
              </button>
            </div>
          )}

          {isAdmin && (
            <div className="flex justify-end">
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

      {state.stage === 'round-result' && state.lastRoundSummary && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div
            className="rounded-2xl p-4 text-center"
            style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
          >
            {state.lastRoundSummary.voided ? (
              <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                有效选择不足两人，本轮作废不计分
              </div>
            ) : (
              <>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  本轮少数派揭晓
                </div>
                <div className="mt-1 text-lg" style={{ color: 'var(--accent-primary)' }}>
                  {state.lastRoundSummary.minoritySide === null
                    ? '平分或全员同选 · 本轮无少数派'
                    : `选项 ${state.lastRoundSummary.minoritySide} 是少数派`}
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div
              className="rounded-2xl p-3.5"
              style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                选项 A · {state.lastRoundSummary.countA} 人
              </div>
              <div className="mt-1 break-words text-xs" style={{ color: 'var(--text-secondary)' }}>
                {state.lastRoundSummary.optionA}
              </div>
            </div>
            <div
              className="rounded-2xl p-3.5"
              style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--accent-secondary)' }}>
                选项 B · {state.lastRoundSummary.countB} 人
              </div>
              <div className="mt-1 break-words text-xs" style={{ color: 'var(--text-secondary)' }}>
                {state.lastRoundSummary.optionB}
              </div>
            </div>
          </div>

          {state.myLastOutcome && !state.lastRoundSummary.voided && (
            <div
              className="rounded-2xl p-3.5 text-xs"
              style={{ background: 'var(--bg-soft)', color: 'var(--text-primary)' }}
            >
              你的本轮结算：
              {state.myLastOutcome.choice === null
                ? '本轮弃权（+0 分）'
                : `选了 ${state.myLastOutcome.choice}（${state.myLastOutcome.actualInMinority ? '身处少数派' : '非少数派'}），预测${state.myLastOutcome.predictedMinority === null ? '未提交' : state.myLastOutcome.predictionCorrect ? '命中' : '失误'}，本轮 +${state.myLastOutcome.pointsEarned} 分`}
            </div>
          )}

          {isAdmin && (
            <div className="flex flex-wrap justify-end gap-2">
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
                {state.round >= state.totalRounds ? '查看终局统计' : '下一轮'}
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'finished' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center">
            <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
              少数派之夜 · 终局榜单
            </div>
          </div>

          <div className="space-y-2">
            {ranked.map((pid, idx) => {
              const p = playerMap.get(pid);
              const st = state.stats[pid];
              const acc =
                st && st.predictionsTotal > 0
                  ? Math.round((st.predictionsCorrect / st.predictionsTotal) * 100)
                  : 0;
              return (
                <div
                  key={pid}
                  className="flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-sm"
                  style={{ background: 'var(--bg-soft)' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate" style={{ color: 'var(--text-primary)' }}>
                      #{idx + 1} {p?.name ?? '离席玩家'}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      少数派 {st?.minorityTimes ?? 0} 次 · 预测准确率 {acc}%
                    </div>
                  </div>
                  <span
                    className="shrink-0 tabular-nums"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {state.scores[pid] ?? 0} 分
                  </span>
                </div>
              );
            })}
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
