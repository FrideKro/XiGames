import { useEffect, useMemo, useState } from 'react';
import { WHO_SAID_IT_THEME_LABELS, type WhoSaidItClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import { CountdownBadge } from '../components/CountdownBadge';

interface WhoSaidItViewProps {
  state: WhoSaidItClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

export function WhoSaidItView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: WhoSaidItViewProps) {
  const [draft, setDraft] = useState(state.myAnswer ?? '');

  useEffect(() => {
    setDraft(state.myAnswer ?? '');
  }, [state.round, state.currentPrompt.id, state.myAnswer]);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const isSeated = state.seatOrder.includes(selfPlayerId);

  const ranked = useMemo(
    () => [...state.seatOrder].sort((a, b) => (state.scores[b] ?? 0) - (state.scores[a] ?? 0)),
    [state.seatOrder, state.scores]
  );

  const charCount = Array.from(draft.trim()).length;
  const tooLong = charCount > state.config.maxAnswerLength;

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
              {WHO_SAID_IT_THEME_LABELS[state.currentPrompt.theme]}
            </span>
          </div>
          {state.stageEndsAt && (state.stage === 'writing' || state.stage === 'guessing') && (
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
              {state.currentPrompt.text}
            </div>
          </div>
        )}
      </section>

      {state.stage === 'writing' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              写下一条匿名短回答（上限 {state.config.maxAnswerLength} 字，支持表情）
            </div>
            <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              已提交/跳过 {state.respondedPlayerIds.length} / {state.seatOrder.length}
            </div>
          </div>

          {isSeated && (
            <div className="space-y-2.5">
              <textarea
                rows={3}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="输入你的匿名回答，注意别太快暴露自己的口头禅..."
                className="cyber-input w-full rounded-2xl p-3 text-sm"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="text-xs tabular-nums"
                  style={{ color: tooLong ? 'var(--accent-danger)' : 'var(--text-muted)' }}
                >
                  {charCount} / {state.config.maxAnswerLength} 字
                  {state.mySkipped ? ' · 当前已跳过' : state.myAnswer ? ' · 已提交' : ''}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void onAction('skip-answer')}
                    className="rounded-xl px-3.5 py-2 text-xs"
                    style={{
                      background: 'var(--bg-soft)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    本轮跳过
                  </button>
                  <button
                    type="button"
                    disabled={charCount === 0 || tooLong}
                    onClick={() => void onAction('submit-answer', { text: draft.trim() })}
                    className="rounded-xl px-4 py-2 text-xs disabled:opacity-45"
                    style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
                  >
                    {state.myAnswer ? '更新回答' : '提交匿名回答'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {isAdmin && (
            <div className="flex flex-wrap justify-end gap-2 pt-1">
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
                换题
              </button>
              <button
                type="button"
                onClick={() => void onAction('lock-writing')}
                className="rounded-xl px-4 py-2 text-xs"
                style={{ background: 'var(--accent-secondary)', color: '#fffaf3' }}
              >
                截止作答并打乱开猜
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'guessing' && state.currentEntry && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div
            className="flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>
              正在猜 {state.currentEntry.label}（第 {state.activeEntryIndex + 1} /{' '}
              {state.totalEntries} 条）
            </span>
            <span className="tabular-nums">
              已猜 {state.guessedPlayerIds.length} / {Math.max(0, state.seatOrder.length - 1)}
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
              「{state.currentEntry.text}」
            </div>
          </div>

          {state.currentEntry.isMyAnswer ? (
            <div className="text-center text-sm" style={{ color: 'var(--accent-primary)' }}>
              这是你的匿名回答！保持淡定别笑场，静看大家猜谁
            </div>
          ) : isSeated ? (
            <div className="space-y-2">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                你觉得这句话是谁写的？（猜中 +1 分）
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {state.seatOrder
                  .filter((pid) => pid !== selfPlayerId)
                  .map((pid) => {
                    const p = playerMap.get(pid);
                    const selected = state.myGuess === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() =>
                          void onAction('submit-guess', {
                            anonId: state.currentEntry!.anonId,
                            targetPlayerId: pid
                          })
                        }
                        className="truncate rounded-2xl px-3 py-2.5 text-sm transition active:scale-[0.98]"
                        style={{
                          background: selected ? 'var(--accent-primary)' : 'var(--bg-soft)',
                          color: selected ? '#fffaf3' : 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)'
                        }}
                      >
                        {p?.name ?? '离席玩家'}
                      </button>
                    );
                  })}
              </div>
            </div>
          ) : null}

          {isAdmin && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void onAction('next-answer')}
                className="rounded-xl px-4 py-2 text-xs"
                style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
              >
                {state.activeEntryIndex + 1 >= state.totalEntries ? '揭晓全部作者' : '下一条回答'}
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'round-result' && state.lastRoundResult && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center text-base" style={{ color: 'var(--text-primary)' }}>
            本轮匿名作者大揭晓
          </div>

          <div className="space-y-2.5">
            {state.lastRoundResult.revealedEntries.map((item) => {
              const authorName = playerMap.get(item.authorId)?.name ?? '离席玩家';
              const hitRate =
                item.totalGuesses > 0
                  ? Math.round((item.correctGuesserIds.length / item.totalGuesses) * 100)
                  : 0;
              return (
                <div
                  key={item.anonId}
                  className="rounded-2xl p-3.5 space-y-1.5"
                  style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span style={{ color: 'var(--accent-primary)' }}>
                      {item.label} · 作者：{authorName}
                    </span>
                    <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      命中率 {hitRate}%（{item.correctGuesserIds.length}/{item.totalGuesses}）
                    </span>
                  </div>
                  <div className="break-words text-sm" style={{ color: 'var(--text-primary)' }}>
                    「{item.text}」
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    猜中（+1 分）：
                    {item.correctGuesserIds.length > 0
                      ? item.correctGuesserIds
                          .map((id) => playerMap.get(id)?.name ?? '离席玩家')
                          .join('、')
                      : '无人猜中'}
                  </div>
                </div>
              );
            })}
          </div>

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
                {state.round >= state.totalRounds ? '查看终局榜单' : '下一轮'}
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'finished' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center">
            <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
              谁说的 · 终局命中榜
            </div>
            <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              原始自由文本不写入公开战报，仅保留统计成绩
            </div>
          </div>

          <div className="space-y-2">
            {ranked.map((pid, idx) => {
              const p = playerMap.get(pid);
              const st = state.stats[pid];
              const hitRate =
                st && st.guessesTotal > 0
                  ? Math.round((st.guessesCorrect / st.guessesTotal) * 100)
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
                      作答 {st?.answersWritten ?? 0} 条 · 命中率 {hitRate}%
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
