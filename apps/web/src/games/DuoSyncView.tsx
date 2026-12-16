import { useMemo } from 'react';
import { DUO_SYNC_THEME_LABELS, type DuoSyncClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import { CountdownBadge } from '../components/CountdownBadge';

interface DuoSyncViewProps {
  state: DuoSyncClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

export function DuoSyncView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: DuoSyncViewProps) {
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const [duoAId, duoBId] = state.duoIds;
  const duoA = playerMap.get(duoAId);
  const duoB = playerMap.get(duoBId);
  const isDuo = state.duoIds.includes(selfPlayerId);
  const isSeated = state.seatOrder.includes(selfPlayerId);
  const spectatorCount = Math.max(0, state.seatOrder.length - 2);

  const ranked = useMemo(
    () => [...state.seatOrder].sort((a, b) => (state.scores[b] ?? 0) - (state.scores[a] ?? 0)),
    [state.seatOrder, state.scores]
  );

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
              {DUO_SYNC_THEME_LABELS[state.currentQuestion.theme]}
            </span>
          </div>
          {state.roundEndsAt && state.stage === 'answering' && (
            <CountdownBadge endsAt={state.roundEndsAt} />
          )}
        </div>

        {state.stage !== 'finished' && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
              <span
                className="rounded-full px-3 py-1"
                style={{ background: 'var(--bg-soft)', color: 'var(--accent-primary)' }}
              >
                {duoA?.name ?? '主角A'}
              </span>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                ×
              </span>
              <span
                className="rounded-full px-3 py-1"
                style={{ background: 'var(--bg-soft)', color: 'var(--accent-secondary)' }}
              >
                {duoB?.name ?? '主角B'}
              </span>
            </div>

            <div
              className="rounded-2xl p-4 text-center"
              style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
            >
              <div
                className="break-words text-base leading-relaxed"
                style={{ color: 'var(--text-primary)' }}
              >
                {state.currentQuestion.text}
              </div>
            </div>
          </div>
        )}
      </section>

      {state.stage === 'answering' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div
            className="flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>主角已答 {state.answeredDuoIds.length} / 2</span>
            <span>
              旁观已预测 {state.predictedSpectatorIds.length} / {spectatorCount}
            </span>
          </div>

          {isDuo ? (
            <div className="space-y-2.5">
              <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                你是本轮主角！私下选出你的答案（对方看不到你的选择）
              </div>
              {state.currentQuestion.options.map((opt, idx) => {
                const selected = state.myAnswer === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void onAction('submit-answer', { optionIndex: idx })}
                    className="w-full rounded-2xl px-4 py-3 text-left text-sm transition active:scale-[0.99]"
                    style={{
                      background: selected ? 'var(--accent-primary)' : 'var(--bg-soft)',
                      color: selected ? '#fffaf3' : 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    {String.fromCharCode(65 + idx)}. {opt}
                  </button>
                );
              })}
            </div>
          ) : isSeated ? (
            <div className="space-y-3">
              <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                押注时间：你觉得 {duoA?.name ?? '主角A'} 和 {duoB?.name ?? '主角B'} 会选同一项吗？
              </div>
              <div
                className="space-y-1.5 rounded-2xl p-3 text-xs"
                style={{ background: 'var(--bg-soft)', color: 'var(--text-secondary)' }}
              >
                {state.currentQuestion.options.map((opt, idx) => (
                  <div key={idx}>
                    {String.fromCharCode(65 + idx)}. {opt}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void onAction('submit-prediction', { guess: 'same' })}
                  className="rounded-2xl px-4 py-3.5 text-sm transition active:scale-[0.98]"
                  style={{
                    background:
                      state.myPrediction === 'same' ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                    color: state.myPrediction === 'same' ? '#fffaf3' : 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  默契同选
                </button>
                <button
                  type="button"
                  onClick={() => void onAction('submit-prediction', { guess: 'different' })}
                  className="rounded-2xl px-4 py-3.5 text-sm transition active:scale-[0.98]"
                  style={{
                    background:
                      state.myPrediction === 'different'
                        ? 'var(--accent-primary)'
                        : 'var(--bg-soft)',
                    color: state.myPrediction === 'different' ? '#fffaf3' : 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  一定错开
                </button>
              </div>
            </div>
          ) : null}

          {isAdmin && (
            <div className="flex flex-wrap justify-end gap-2 pt-1">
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
                onClick={() => void onAction('re-pair')}
                className="rounded-xl px-3 py-2 text-xs"
                style={{
                  background: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                换人重配
              </button>
              <button
                type="button"
                onClick={() => void onAction('skip-round')}
                className="rounded-xl px-3 py-2 text-xs"
                style={{
                  background: 'var(--bg-soft)',
                  color: 'var(--accent-danger)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                跳过本轮
              </button>
              <button
                type="button"
                onClick={() => void onAction('lock-round')}
                className="rounded-xl px-3.5 py-2 text-xs"
                style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
              >
                锁定并看预测
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'predictions-revealed' && state.revealedPredictions && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center text-sm" style={{ color: 'var(--text-primary)' }}>
            全桌押注分布已揭晓，准备公布两份答案
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div
              className="rounded-2xl p-3.5 text-center"
              style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--accent-secondary)' }}>
                押「默契同选」
              </div>
              <div className="mt-1 text-lg tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {state.revealedPredictions.sameIds.length} 人
              </div>
            </div>
            <div
              className="rounded-2xl p-3.5 text-center"
              style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                押「一定错开」
              </div>
              <div className="mt-1 text-lg tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {state.revealedPredictions.differentIds.length} 人
              </div>
            </div>
          </div>

          {(isAdmin || isDuo) && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void onAction('reveal-answers')}
                className="rounded-2xl px-6 py-2.5 text-sm"
                style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
              >
                同时揭晓两份答案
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
            {state.lastRoundResult.incomplete ? (
              <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                有主角未完成作答，本轮不计分
              </div>
            ) : (
              <div
                className="text-lg"
                style={{
                  color: state.lastRoundResult.matched
                    ? 'var(--accent-secondary)'
                    : 'var(--accent-primary)'
                }}
              >
                {state.lastRoundResult.matched ? '默契同选！两位主角各 +1 分' : '完美错开！'}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {state.duoIds.map((pid) => {
              const p = playerMap.get(pid);
              const ansIdx = state.lastRoundResult!.answers[pid];
              const optText =
                ansIdx !== undefined ? state.currentQuestion.options[ansIdx] : '未作答';
              return (
                <div
                  key={pid}
                  className="rounded-2xl p-3.5"
                  style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {p?.name ?? '离席玩家'} 选择了
                  </div>
                  <div
                    className="mt-1 break-words text-sm"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {ansIdx !== undefined ? `${String.fromCharCode(65 + ansIdx)}. ` : ''}
                    {optText}
                  </div>
                </div>
              );
            })}
          </div>

          {!state.lastRoundResult.incomplete && (
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              旁观猜中（+1 分）：
              {state.lastRoundResult.correctSpectatorIds.length > 0
                ? state.lastRoundResult.correctSpectatorIds
                    .map((id) => playerMap.get(id)?.name ?? '离席玩家')
                    .join('、')
                : '无人猜中'}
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
                {state.round >= state.totalRounds ? '查看最终排名' : '下一轮配对'}
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'finished' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center">
            <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
              默契拷问 · 终局榜单
            </div>
          </div>

          <div className="space-y-2">
            {ranked.map((pid, idx) => {
              const p = playerMap.get(pid);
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
                      默契同选 {state.syncCount[pid] ?? 0} 次 · 旁观猜中{' '}
                      {state.correctPredictionCount[pid] ?? 0} 次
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
