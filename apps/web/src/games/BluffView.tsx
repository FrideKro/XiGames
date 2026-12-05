import { useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Edit3,
  Play,
  RotateCw,
  Send,
  Sparkles,
  Trophy,
  Vote
} from 'lucide-react';
import { motion } from 'motion/react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type { BluffClientState, BluffRoundSummary } from '@xigames/games';

interface BluffViewProps {
  state: BluffClientState;
  players: RoomPublicSnapshot['players'];
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

export function BluffView({ state, players, isAdmin, onAction, onRestart }: BluffViewProps) {
  const [draft, setDraft] = useState(state.mySubmission ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(state.writeSeconds);
  const [showHistory, setShowHistory] = useState(false);

  const playerMap = new Map(players.map((p) => [p.id, p]));

  useEffect(() => {
    setDraft(state.mySubmission ?? '');
  }, [state.currentRound, state.mySubmission]);

  useEffect(() => {
    if (state.stage !== 'writing') return;
    const updateTimer = () => {
      const diff = Math.max(0, Math.ceil((state.phaseEndsAt - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 500);
    return () => clearInterval(timer);
  }, [state.stage, state.phaseEndsAt]);

  const handleSubmitBluff = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAction('submit-bluff', { text: trimmed });
    } finally {
      setSubmitting(false);
    }
  };

  const eligibleVoterCount = players.filter((_p) =>
    state.votingOptions.some((opt) => !opt.isMine)
  ).length;

  return (
    <div className="space-y-4 short-landscape:space-y-3">
      {/* 顶部轮次与积分条 */}
      <div className="cyber-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 short-landscape:py-2 text-sm">
        <div className="flex items-center gap-2">
          <span
            className="rounded-lg px-2 py-0.5 text-xs"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
              color: 'var(--accent-primary)'
            }}
          >
            第 {state.currentRound} / {state.totalRounds} 轮
          </span>
          <span style={{ color: 'var(--accent-gold)' }}>{state.promptTitle}</span>
        </div>

        {state.stage === 'writing' && (
          <span
            className="inline-flex items-center gap-1 font-mono"
            style={{ color: secondsLeft <= 10 ? 'var(--accent-danger)' : 'var(--accent-primary)' }}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{secondsLeft}s</span>
          </span>
        )}
      </div>

      {/* 阶段 1：匿名编造阶段 */}
      {state.stage === 'writing' && (
        <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-4">
          <div className="grid grid-cols-1 gap-4 short-landscape:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)] short-landscape:items-start">
            <div className="space-y-3">
              <div>
                <div
                  className="mb-1 text-xs uppercase tracking-wider"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  看题编造一个最像真的解释
                </div>
                <h2 className="text-lg leading-snug">{state.promptQuestion}</h2>
              </div>

              <div
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>
                  已提交：{state.submittedPlayerIds.length} / {players.length} 人
                </span>
                {state.mySubmission && (
                  <span style={{ color: 'var(--accent-success)' }}>已提交（可修改后重新提交）</span>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <form onSubmit={handleSubmitBluff} className="space-y-3">
                <textarea
                  rows={3}
                  required
                  maxLength={80}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="编一个专业、一本正经的解释来骗别人投票（最多 80 字）..."
                  className="cyber-input min-h-24 fold:min-h-28 short-landscape:min-h-20 w-full resize-y rounded-2xl p-3.5 text-sm"
                />

                <div
                  className="flex items-center justify-between text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>{state.mySubmission ? '当前已锁定可覆盖更新' : '提交后可随时修改'}</span>
                  <span className="font-mono">{draft.length}/80</span>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !draft.trim()}
                  className="flex min-h-12 short-landscape:min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl py-3 text-base transition active:scale-98 disabled:opacity-55"
                  style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                >
                  {state.mySubmission ? (
                    <Edit3 className="h-4 w-4" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>{state.mySubmission ? '更新我的瞎掰答案' : '提交我的瞎掰答案'}</span>
                </button>
              </form>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void onAction('lock-writing')}
                  className="min-h-11 short-landscape:min-h-10 w-full rounded-xl border py-2 text-xs transition active:scale-98"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  结束编造并立即进入投票（当前已交 {state.submittedPlayerIds.length} 人）
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 阶段 2：真假混合投票 */}
      {state.stage === 'voting' && (
        <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-4 space-y-4 short-landscape:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Vote className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span className="text-base">选出你认为是「真实答案」的选项</span>
            </div>
            <span className="font-mono text-xs" style={{ color: 'var(--accent-gold)' }}>
              已投 {state.votedPlayerIds.length}/{eligibleVoterCount}
            </span>
          </div>

          <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
            题目：{state.promptQuestion}
          </div>

          <div className="grid grid-cols-1 gap-2.5 short-landscape:grid-cols-2 lg:grid-cols-2">
            {state.votingOptions.map((opt, idx) => {
              const isPicked = state.myVoteOptionId === opt.optionId;
              return (
                <button
                  key={opt.optionId}
                  type="button"
                  disabled={opt.isMine}
                  onClick={() => void onAction('submit-vote', { optionId: opt.optionId })}
                  className="flex min-h-14 short-landscape:min-h-12 w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition active:scale-99 disabled:opacity-55"
                  style={{
                    borderColor: isPicked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: isPicked
                      ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))'
                      : 'var(--bg-elevated)'
                  }}
                >
                  <div className="text-base leading-relaxed">
                    <span
                      className="mr-2 font-mono text-xs"
                      style={{ color: 'var(--accent-gold)' }}
                    >
                      #{idx + 1}
                    </span>
                    <span>{opt.text}</span>
                  </div>
                  <div className="shrink-0 text-xs">
                    {opt.isMine ? (
                      <span style={{ color: 'var(--text-muted)' }}>你自己写的</span>
                    ) : isPicked ? (
                      <span
                        className="inline-flex items-center gap-1"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        <Check className="h-3.5 w-3.5" /> 已选
                      </span>
                    ) : (
                      <span style={{ color: 'var(--accent-primary)' }}>投票</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => void onAction('finalize-voting')}
              className="min-h-11 short-landscape:min-h-10 w-full rounded-xl border py-2 text-xs transition active:scale-98"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              提前结算本轮投票
            </button>
          )}
        </div>
      )}

      {/* 阶段 3：单轮揭晓 */}
      {state.stage === 'round-result' && state.lastRoundSummary && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="cyber-card-glow rounded-3xl p-4 xs:p-5 space-y-4"
        >
          <BluffRoundCard summary={state.lastRoundSummary} playerMap={playerMap} />

          <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              当前实时积分榜（选真答案 +2，骗到一人 +1）
            </div>
            <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-3 gap-2">
              {players
                .slice()
                .sort((a, b) => (state.scores[b.id] ?? 0) - (state.scores[a.id] ?? 0))
                .map((p) => {
                  const delta = state.lastRoundSummary?.scoreDeltas[p.id] ?? 0;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <span className="truncate">
                        {p.avatar} {p.name}
                      </span>
                      <span className="font-mono" style={{ color: 'var(--accent-gold)' }}>
                        {state.scores[p.id] ?? 0} 分{delta > 0 ? ` (+${delta})` : ''}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>

          {isAdmin ? (
            <button
              type="button"
              onClick={() => void onAction('next-round')}
              className="flex min-h-12 short-landscape:min-h-11 w-full items-center justify-center gap-2 rounded-2xl py-3 text-base transition active:scale-98"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <Play className="h-4 w-4" />
              <span>
                {state.currentRound < state.totalRounds
                  ? `进入第 ${state.currentRound + 1} 轮`
                  : '查看最终排行榜'}
              </span>
            </button>
          ) : (
            <div className="text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              等待房主进入下一轮...
            </div>
          )}
        </motion.div>
      )}

      {/* 阶段 4：终局排行榜 */}
      {state.stage === 'finished' && state.leaderboard && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 space-y-4"
        >
          <div className="text-center">
            <Trophy className="mx-auto mb-2 h-10 w-10" style={{ color: 'var(--accent-gold)' }} />
            <div
              className="text-xs uppercase tracking-widest"
              style={{ color: 'var(--accent-primary)' }}
            >
              瞎掰王 · 终局战报
            </div>
            {state.bestBlufferIds && state.bestBlufferIds.length > 0 && (
              <div
                className="mt-1 inline-flex flex-wrap items-center justify-center gap-1 text-base"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>
                  最佳忽悠王：
                  {state.bestBlufferIds.map((id) => playerMap.get(id)?.name ?? id).join(' / ')}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {state.leaderboard.map((item, idx) => {
              const p = playerMap.get(item.playerId);
              const isBestBluffer = state.bestBlufferIds?.includes(item.playerId);
              return (
                <div
                  key={item.playerId}
                  className="flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-base"
                  style={{
                    borderColor: idx === 0 ? 'var(--accent-gold)' : 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      className="w-6 shrink-0 font-mono text-xs"
                      style={{ color: 'var(--accent-gold)' }}
                    >
                      #{idx + 1}
                    </span>
                    <span className="truncate">
                      {p?.avatar} {p?.name}
                    </span>
                    {idx === 0 && (
                      <Crown className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                    )}
                    {isBestBluffer && (
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-xs"
                        style={{
                          background:
                            'color-mix(in srgb, var(--accent-secondary) 18%, transparent)',
                          color: 'var(--accent-secondary)'
                        }}
                      >
                        骗倒 {item.fooledCount} 人
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono" style={{ color: 'var(--accent-primary)' }}>
                    {item.score} 分
                  </span>
                </div>
              );
            })}
          </div>

          {state.history.length > 0 && (
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="flex min-h-10 w-full items-center justify-between text-sm"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>回看全部轮次题目与真答案 ({state.history.length} 轮)</span>
                {showHistory ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {showHistory && (
                <div className="mt-3 space-y-3">
                  {state.history.map((item) => (
                    <div
                      key={item.round}
                      className="rounded-2xl border p-3"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <BluffRoundCard summary={item} playerMap={playerMap} compact />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onRestart}
              className="flex min-h-12 short-landscape:min-h-11 w-full items-center justify-center gap-2 rounded-2xl py-3 text-base transition active:scale-98"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <RotateCw className="h-4 w-4" />
              <span>再来一局（自动换新题）</span>
            </button>
          )}
        </motion.div>
      )}
    </div>
  );
}

function BluffRoundCard({
  summary,
  playerMap,
  compact = false
}: {
  summary: BluffRoundSummary;
  playerMap: Map<string, RoomPublicSnapshot['players'][number]>;
  compact?: boolean;
}) {
  return (
    <div className="space-y-2.5">
      <div>
        <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--accent-gold)' }}>
          <Award className="h-3.5 w-3.5" />
          <span>第 {summary.round} 轮真相揭晓</span>
        </div>
        <div className={compact ? 'mt-1 text-sm' : 'mt-1 text-base'}>{summary.question}</div>
      </div>

      <div className="grid grid-cols-1 gap-2 short-landscape:grid-cols-2 lg:grid-cols-2">
        {summary.options.map((opt) => (
          <div
            key={opt.optionId}
            className="rounded-xl border p-3 text-sm space-y-1"
            style={{
              borderColor: opt.isTruth ? 'var(--accent-gold)' : 'var(--border-subtle)',
              background: opt.isTruth
                ? 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-elevated))'
                : 'var(--bg-input)'
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-base">{opt.text}</span>
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-xs"
                style={{
                  background: opt.isTruth
                    ? 'var(--accent-gold)'
                    : 'color-mix(in srgb, var(--accent-secondary) 16%, transparent)',
                  color: opt.isTruth ? 'var(--text-on-gold)' : 'var(--accent-secondary)'
                }}
              >
                {opt.isTruth
                  ? '真实答案'
                  : `${opt.authorIds.map((id) => playerMap.get(id)?.name ?? id).join('/')} 编的`}
              </span>
            </div>

            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {opt.voterIds.length > 0
                ? `投此项：${opt.voterIds
                    .map(
                      (vid) =>
                        `${playerMap.get(vid)?.avatar ?? ''} ${playerMap.get(vid)?.name ?? vid}`
                    )
                    .join('、')}`
                : '无人投票'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
