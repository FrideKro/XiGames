import { useMemo } from 'react';
import { TALL_TALES_THEME_LABELS, type TallTalesClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import { CountdownBadge } from '../components/CountdownBadge';
import { SecretCard } from '../components/SecretCard';

interface TallTalesViewProps {
  state: TallTalesClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

export function TallTalesView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: TallTalesViewProps) {
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const speaker = playerMap.get(state.currentSpeakerId);
  const isSpeaker = selfPlayerId === state.currentSpeakerId;
  const isSeated = state.seatOrder.includes(selfPlayerId);
  const currentQuestionerId = state.questionerOrder[state.questionerIndex] ?? '';
  const currentQuestioner = playerMap.get(currentQuestionerId);

  const eligibleVoterCount = Math.max(0, state.seatOrder.length - 1);

  const ranked = useMemo(
    () => [...state.seatOrder].sort((a, b) => (state.scores[b] ?? 0) - (state.scores[a] ?? 0)),
    [state.seatOrder, state.scores]
  );

  const stageLabel =
    state.stage === 'prepare'
      ? '锁定真假'
      : state.stage === 'questioning'
        ? '口述与追问'
        : state.stage === 'voting'
          ? '全桌投票'
          : state.stage === 'round-result'
            ? '本轮揭晓'
            : '终局复盘';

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
              {TALL_TALES_THEME_LABELS[state.currentPrompt.theme]}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {stageLabel}
            </span>
          </div>
          {state.voteEndsAt && state.stage === 'voting' && (
            <CountdownBadge endsAt={state.voteEndsAt} />
          )}
        </div>

        {state.stage !== 'finished' && (
          <div
            className="mt-4 rounded-2xl p-4"
            style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
          >
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              本轮讲述者：{speaker?.name ?? '离席玩家'}
              {isSpeaker ? '（就是你）' : ''}
            </div>
            <div
              className="mt-2 break-words text-base leading-relaxed"
              style={{ color: 'var(--text-primary)' }}
            >
              灵感题：{state.currentPrompt.text}
            </div>
          </div>
        )}
      </section>

      {state.stage === 'prepare' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          {isSpeaker ? (
            <>
              <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                请先私下锁定本轮你要讲的是「真话」还是「瞎编」（锁定后不可修改）
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void onAction('lock-claim', { claim: 'truth' })}
                  className="rounded-2xl px-4 py-3.5 text-sm transition active:scale-[0.98]"
                  style={{ background: 'var(--accent-secondary)', color: '#fffaf3' }}
                >
                  锁定：这是真话
                </button>
                <button
                  type="button"
                  onClick={() => void onAction('lock-claim', { claim: 'lie' })}
                  className="rounded-2xl px-4 py-3.5 text-sm transition active:scale-[0.98]"
                  style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
                >
                  锁定：这是瞎编
                </button>
              </div>
            </>
          ) : (
            <div className="text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              等待 {speaker?.name ?? '讲述者'} 私下锁定真假标签，请勿偷看对方屏幕
            </div>
          )}

          {(isSpeaker || isAdmin) && (
            <div className="flex flex-wrap justify-end gap-2">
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
                换一道灵感题
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void onAction('skip-speaker')}
                  className="rounded-xl px-3 py-2 text-xs"
                  style={{
                    background: 'var(--bg-soft)',
                    color: 'var(--accent-danger)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  跳过本轮（不计分）
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {state.stage === 'questioning' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            请 {speaker?.name ?? '讲述者'} 线下口述经历，其余朋友轮流追问细节
          </div>

          {isSpeaker && state.myLockedClaim && (
            <SecretCard
              title="我的已锁定底牌（长按防窥复看）"
              secretText={state.myLockedClaim === 'truth' ? '真话 · 亲身经历' : '瞎编 · 纯属虚构'}
              secretSubtitle="追问与投票期间不可更改"
            />
          )}

          <div
            className="rounded-2xl p-3.5"
            style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
          >
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              当前轮到追问
            </div>
            <div className="mt-1 text-base" style={{ color: 'var(--accent-primary)' }}>
              {currentQuestioner?.name ?? '其余玩家自由追问'}
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            {(isAdmin || isSpeaker || selfPlayerId === currentQuestionerId) && (
              <button
                type="button"
                onClick={() => void onAction('next-questioner')}
                className="rounded-xl px-3.5 py-2 text-xs"
                style={{
                  background: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                下一位追问
              </button>
            )}
            {(isAdmin || isSpeaker) && (
              <button
                type="button"
                onClick={() => void onAction('start-voting')}
                className="rounded-xl px-4 py-2 text-xs"
                style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
              >
                结束追问并开票
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => void onAction('skip-speaker')}
                className="rounded-xl px-3 py-2 text-xs"
                style={{
                  background: 'var(--bg-soft)',
                  color: 'var(--accent-danger)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                跳过本轮
              </button>
            )}
          </div>
        </section>
      )}

      {state.stage === 'voting' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              {isSpeaker ? '你正在接受全桌审判，静待投票结果' : '判断这段故事是真话还是瞎编'}
            </div>
            <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              已投票 {state.votedPlayerIds.length} / {eligibleVoterCount}
            </div>
          </div>

          {isSpeaker && state.myLockedClaim ? (
            <SecretCard
              title="我的已锁定底牌（长按防窥复看）"
              secretText={state.myLockedClaim === 'truth' ? '真话 · 亲身经历' : '瞎编 · 纯属虚构'}
              secretSubtitle="每骗过 1 名有效投票者 +1 分"
            />
          ) : isSeated ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void onAction('cast-vote', { guess: 'truth' })}
                className="rounded-2xl px-4 py-3.5 text-sm transition active:scale-[0.98]"
                style={{
                  background:
                    state.myVote === 'truth' ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                  color: state.myVote === 'truth' ? '#fffaf3' : 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                我信TA是真话
              </button>
              <button
                type="button"
                onClick={() => void onAction('cast-vote', { guess: 'lie' })}
                className="rounded-2xl px-4 py-3.5 text-sm transition active:scale-[0.98]"
                style={{
                  background: state.myVote === 'lie' ? 'var(--accent-primary)' : 'var(--bg-soft)',
                  color: state.myVote === 'lie' ? '#fffaf3' : 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                绝对在瞎编
              </button>
            </div>
          ) : null}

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

      {state.stage === 'round-result' && state.lastRoundResult && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div
            className="rounded-2xl p-4 text-center"
            style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
          >
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {speaker?.name ?? '讲述者'} 本轮底牌揭晓
            </div>
            <div className="mt-1 text-lg" style={{ color: 'var(--accent-primary)' }}>
              {state.lastRoundResult.lockedClaim === 'truth'
                ? '真话 · 确有其事'
                : '瞎编 · 影帝附体'}
            </div>
            <div className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              骗过 {state.lastRoundResult.fooledVoterIds.length} 人（讲述者 +
              {state.lastRoundResult.speakerPoints} 分）· 识破{' '}
              {state.lastRoundResult.correctVoterIds.length} 人（各 +1 分）
            </div>
          </div>

          <div className="space-y-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <div>
              成功识破：
              {state.lastRoundResult.correctVoterIds.length > 0
                ? state.lastRoundResult.correctVoterIds
                    .map((id) => playerMap.get(id)?.name ?? '离席玩家')
                    .join('、')
                : '无'}
            </div>
            <div>
              惨遭忽悠：
              {state.lastRoundResult.fooledVoterIds.length > 0
                ? state.lastRoundResult.fooledVoterIds
                    .map((id) => playerMap.get(id)?.name ?? '离席玩家')
                    .join('、')
                : '无'}
            </div>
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
                {state.round >= state.totalRounds ? '查看终局复盘' : '下一位讲述者'}
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'finished' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center">
            <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
              全桌撒谎局 · 终局复盘
            </div>
            <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              仅记录真假标签、骗过人数与识破率，不保存任何口述原文
            </div>
          </div>

          <div className="space-y-2">
            {ranked.map((pid, idx) => {
              const p = playerMap.get(pid);
              const st = state.stats[pid];
              const rate =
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
                      骗过 {st?.fooledTotal ?? 0} 人 · 识破率 {rate}%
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
