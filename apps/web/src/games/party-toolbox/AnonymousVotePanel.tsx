import { useState, type FormEvent } from 'react';
import { CheckCircle2, RotateCcw, Shuffle, Sparkles, Users, Vote } from 'lucide-react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import {
  PARTY_VOTE_PRESET_QUESTIONS,
  type ToolboxVoteClientState,
  type ToolboxVoteHistoryItem
} from '@xigames/games';
import { CountdownBadge } from '../../components/CountdownBadge';
import { UserAvatar } from '../../components/UserAvatar';

interface AnonymousVotePanelProps {
  vote: ToolboxVoteClientState | null | undefined;
  voteHistory: ToolboxVoteHistoryItem[];
  players: RoomPublicSnapshot['players'];
  selfPlayerId?: string;
  canMutate: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}

const DURATION_OPTIONS: Array<{ label: string; value: number }> = [
  { label: '不限时', value: 0 },
  { label: '30 秒', value: 30 },
  { label: '60 秒', value: 60 }
];

export function AnonymousVotePanel({
  vote,
  voteHistory,
  players,
  selfPlayerId,
  canMutate,
  onAction
}: AnonymousVotePanelProps) {
  const [questionDraft, setQuestionDraft] = useState('');
  const [allowSelfVote, setAllowSelfVote] = useState(false);
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const [durationSec, setDurationSec] = useState(0);
  const [busy, setBusy] = useState(false);

  const runVoteAction = async (type: string, payload?: unknown) => {
    if (busy) return false;
    setBusy(true);
    try {
      return await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  const handleStartVote = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!canMutate || players.length < 3) return;
    const ok = await runVoteAction('start-vote', {
      question: questionDraft.trim() || undefined,
      allowSelfVote,
      durationSec
    });
    if (ok) {
      setQuestionDraft('');
    }
  };

  const fillRandomQuestion = () => {
    const candidates = PARTY_VOTE_PRESET_QUESTIONS.filter((q) => q !== questionDraft.trim());
    const pool = candidates.length > 0 ? candidates : PARTY_VOTE_PRESET_QUESTIONS;
    const picked = pool[Math.floor(Math.random() * pool.length)] ?? '';
    setQuestionDraft(picked);
  };

  return (
    <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-base" style={{ color: 'var(--text-primary)' }}>
          <Vote className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span>全员匿名投票</span>
        </div>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          全程隐藏投票人关系
        </span>
      </div>

      {/* 1. 无进行中投票：发起配置页 */}
      {!vote && (
        <div className="space-y-4">
          {players.length < 3 ? (
            <div
              className="rounded-2xl border p-4 text-center space-y-1.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div
                className="flex items-center justify-center gap-1.5 text-sm"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Users className="h-4 w-4" />
                <span>等待更多玩家入座（当前 {players.length}/3 人）</span>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                匿名投票至少需要 3 位玩家在场，人齐后即可随时开票
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleStartVote(e)} className="space-y-3.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    本轮题目（留空自动随机抽题）
                  </label>
                  <button
                    type="button"
                    disabled={!canMutate || busy}
                    onClick={fillRandomQuestion}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--accent-primary)'
                    }}
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>换一道题</span>
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={40}
                  disabled={!canMutate || busy}
                  value={questionDraft}
                  onChange={(e) => setQuestionDraft(e.target.value)}
                  placeholder="例如：谁最会藏私房钱"
                  className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm disabled:opacity-60"
                />
                <div className="flex flex-wrap gap-1.5">
                  {PARTY_VOTE_PRESET_QUESTIONS.slice(0, 6).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={!canMutate || busy}
                      onClick={() => setQuestionDraft(preset)}
                      className="rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
                      style={{
                        borderColor:
                          questionDraft === preset
                            ? 'var(--accent-primary)'
                            : 'var(--border-subtle)',
                        background: questionDraft === preset ? 'var(--bg-elevated)' : 'transparent',
                        color:
                          questionDraft === preset ? 'var(--text-primary)' : 'var(--text-muted)'
                      }}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label
                  className="inline-flex items-center gap-2 text-xs cursor-pointer select-none"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <input
                    type="checkbox"
                    disabled={!canMutate || busy}
                    checked={allowSelfVote}
                    onChange={(e) => setAllowSelfVote(e.target.checked)}
                    className="h-4 w-4 rounded accent-[var(--accent-primary)]"
                  />
                  <span>允许投给自己</span>
                </label>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    限时
                  </span>
                  {DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={!canMutate || busy}
                      onClick={() => setDurationSec(opt.value)}
                      className="rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
                      style={{
                        borderColor:
                          durationSec === opt.value
                            ? 'var(--accent-primary)'
                            : 'var(--border-subtle)',
                        background:
                          durationSec === opt.value ? 'var(--accent-primary)' : 'transparent',
                        color:
                          durationSec === opt.value ? 'var(--text-inverse)' : 'var(--text-muted)'
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {canMutate ? (
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-11 rounded-2xl px-4 py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
                  style={{
                    background: 'var(--accent-primary)',
                    color: 'var(--text-inverse)'
                  }}
                >
                  发起匿名投票（锁定当前 {players.length} 人）
                </button>
              ) : (
                <p className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  等待房主发起匿名投票，开票后全员均可匿名选择
                </p>
              )}
            </form>
          )}
        </div>
      )}

      {/* 2. 投票进行中 */}
      {vote && vote.status === 'voting' && (
        <div className="space-y-4">
          <div
            className="rounded-2xl border p-4 space-y-2"
            style={{ borderColor: 'var(--border-accent)', background: 'var(--bg-elevated)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span style={{ color: 'var(--accent-gold)' }}>第 {vote.roundSeq} 轮匿名投票</span>
              <div className="flex items-center gap-2">
                {vote.endsAt && <CountdownBadge endsAt={vote.endsAt} />}
                <span style={{ color: 'var(--text-secondary)' }}>
                  进度：{vote.votedCount} / {vote.eligibleCount} 人已投
                </span>
              </div>
            </div>
            <p className="text-lg break-words" style={{ color: 'var(--text-primary)' }}>
              {vote.question}
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {vote.allowSelfVote
                ? '可投给自己 · 未截止前可随时改票或撤回'
                : '不可投给自己 · 未截止前可随时改票或撤回'}
            </p>
          </div>

          {!vote.canVote ? (
            <div
              className="rounded-2xl border p-3.5 text-center text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              本轮投票已锁定席位，你将在下一轮参与投票
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {vote.eligibleSeats.map((seat) => {
                  const isSelf = Boolean(selfPlayerId && seat.id === selfPlayerId);
                  const disabledSelf = !vote.allowSelfVote && isSelf;
                  const selected = vote.myVote === seat.id;
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      disabled={busy || disabledSelf}
                      onClick={() =>
                        void runVoteAction('cast-vote', {
                          voteId: vote.voteId,
                          targetPlayerId: seat.id
                        })
                      }
                      className="flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition active:scale-98 disabled:opacity-45"
                      style={{
                        borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        background: selected ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      <UserAvatar
                        avatar={seat.avatar}
                        userId={playerMap.get(seat.id)?.userId}
                        alt={seat.name}
                        inline
                        className="h-5 w-5 rounded-full text-xs"
                      />
                      <span className="min-w-0 flex-1 truncate">{seat.name}</span>
                      {selected && (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0"
                          style={{ color: 'var(--accent-primary)' }}
                        />
                      )}
                      {disabledSelf && (
                        <span className="shrink-0 text-xs" style={{ color: 'var(--text-muted)' }}>
                          本人
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {vote.myVote && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span style={{ color: 'var(--accent-success)' }}>
                    已投给：
                    {vote.eligibleSeats.find((s) => s.id === vote.myVote)?.name ?? '已选对象'}
                    （仅本人可见）
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runVoteAction('retract-vote', { voteId: vote.voteId })}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 transition disabled:opacity-50"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)'
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>撤回投票</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {canMutate && (
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void runVoteAction('finish-vote', { voteId: vote.voteId })}
                className="min-h-10 rounded-xl border px-4 py-2 text-xs transition disabled:opacity-50"
                style={{
                  borderColor: 'var(--accent-gold)',
                  color: 'var(--accent-gold)'
                }}
              >
                提前收票并揭晓
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3. 已揭晓结果 */}
      {vote && vote.status === 'revealed' && vote.result && (
        <div className="space-y-4">
          <div
            className="rounded-2xl border p-4 space-y-2"
            style={{ borderColor: 'var(--border-accent)', background: 'var(--bg-elevated)' }}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span style={{ color: 'var(--text-muted)' }}>第 {vote.roundSeq} 轮匿名结果</span>
              <span style={{ color: 'var(--text-muted)' }}>
                {vote.result.endedReason === 'all_voted'
                  ? '全员完成'
                  : vote.result.endedReason === 'timeout'
                    ? '超时收票'
                    : '提前收票'}
              </span>
            </div>
            <p className="text-base break-words" style={{ color: 'var(--text-primary)' }}>
              {vote.question}
            </p>
            <div
              className="flex items-center gap-1.5 text-base pt-1"
              style={{ color: 'var(--accent-gold)' }}
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              {vote.result.isAllAbstain ? (
                <span>本轮全员弃票，无人得票</span>
              ) : vote.result.isTie ? (
                <span>
                  并列最高票：{vote.result.winners.map((w) => w.name).join('、')}（各{' '}
                  {vote.result.maxVotes} 票）
                </span>
              ) : (
                <span>
                  最高票：{vote.result.winners[0]?.name}（{vote.result.maxVotes} 票）
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {vote.result.tallies.map((item) => {
              const isWinner =
                !vote.result!.isAllAbstain &&
                vote.result!.winners.some((w) => w.playerId === item.playerId);
              const pct =
                vote.result!.totalVotes > 0
                  ? Math.round((item.votes / vote.result!.totalVotes) * 100)
                  : 0;
              return (
                <div
                  key={item.playerId}
                  className="rounded-xl border px-3 py-2 space-y-1.5"
                  style={{
                    borderColor: isWinner ? 'var(--accent-gold)' : 'var(--border-subtle)',
                    background: 'var(--bg-surface)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        avatar={item.avatar}
                        userId={playerMap.get(item.playerId)?.userId}
                        alt={item.name}
                        inline
                        className="h-5 w-5 rounded-full text-xs"
                      />
                      <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                        {item.name}
                      </span>
                    </div>
                    <span
                      className="shrink-0 text-xs"
                      style={{ color: isWinner ? 'var(--accent-gold)' : 'var(--text-secondary)' }}
                    >
                      {item.votes} 票{vote.result!.totalVotes > 0 ? ` (${pct}%)` : ''}
                    </span>
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        background: isWinner ? 'var(--accent-gold)' : 'var(--accent-primary)'
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>
              有效票 {vote.result.totalVotes} 票 · 弃票 {vote.result.abstainCount} 人 · 不公开投票人
            </span>
            {canMutate && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runVoteAction('clear-vote', { voteId: vote.voteId })}
                className="min-h-9 rounded-xl px-3.5 py-1.5 text-xs transition disabled:opacity-50"
                style={{
                  background: 'var(--accent-primary)',
                  color: 'var(--text-inverse)'
                }}
              >
                发起下一轮
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. 历史匿名结果（仅统计） */}
      {voteHistory.length > 0 && (
        <div className="border-t pt-3 space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            近期匿名投票记录（仅统计票数）
          </div>
          <div className="space-y-1.5">
            {[...voteHistory]
              .reverse()
              .slice(0, 5)
              .map((h) => (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                  style={{ background: 'var(--bg-elevated)' }}
                >
                  <span
                    className="min-w-0 flex-1 truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {h.question}
                  </span>
                  <span className="shrink-0" style={{ color: 'var(--accent-gold)' }}>
                    {h.isAllAbstain
                      ? '全员弃票'
                      : `${h.winners.map((w) => w.name).join('、')} (${h.winners[0]?.votes ?? 0}票)`}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}
    </section>
  );
}
