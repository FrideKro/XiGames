import { useMemo, useState } from 'react';
import { SECRET_MISSION_CATEGORY_LABELS, type SecretMissionsClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import { CountdownBadge } from '../components/CountdownBadge';
import { SecretCard } from '../components/SecretCard';

interface SecretMissionsViewProps {
  state: SecretMissionsClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

export function SecretMissionsView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: SecretMissionsViewProps) {
  const [accuseTarget, setAccuseTarget] = useState('');
  const [guessText, setGuessText] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const isSeated = state.seatOrder.includes(selfPlayerId);
  const otherSeatIds = useMemo(
    () => state.seatOrder.filter((id) => id !== selfPlayerId),
    [state.seatOrder, selfPlayerId]
  );

  const ranked = useMemo(
    () => [...state.seatOrder].sort((a, b) => (state.scores[b] ?? 0) - (state.scores[a] ?? 0)),
    [state.seatOrder, state.scores]
  );

  const claim = state.activeClaim;
  const canVoteClaim = Boolean(claim && claim.eligibleJudgeIds.includes(selfPlayerId));
  const canCancelClaim = Boolean(
    claim &&
    (claim.initiatorId === selfPlayerId ||
      (isAdmin && !claim.stakeholderIds.includes(selfPlayerId)))
  );

  const handleSubmitAccuse = () => {
    if (!accuseTarget || guessText.trim().length < 2) return;
    void onAction('accuse-player', {
      targetPlayerId: accuseTarget,
      guessText: guessText.trim()
    });
    setGuessText('');
    setAccuseTarget('');
  };

  return (
    <div className="space-y-4">
      <section className="cyber-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs"
              style={{ background: 'var(--bg-soft)', color: 'var(--accent-primary)' }}
            >
              {SECRET_MISSION_CATEGORY_LABELS[state.config.category]}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {state.stage === 'playing' ? '饭局潜行中 · 少看手机自然触发' : '已结算'}
            </span>
          </div>
          {state.endsAt && state.stage === 'playing' && <CountdownBadge endsAt={state.endsAt} />}
        </div>
      </section>

      {state.stage === 'playing' && claim && (
        <section
          className="cyber-card-glow rounded-3xl p-4 sm:p-5 space-y-3"
          style={{ border: '1px solid var(--accent-primary)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs"
              style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
            >
              {claim.kind === 'complete' ? '申请任务完成' : '现场识破指认'}
            </span>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              同意 {claim.approveCount} / 需 {claim.majorityNeeded} 票 · 反对 {claim.rejectCount}
            </span>
          </div>

          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            {claim.kind === 'complete'
              ? `${playerMap.get(claim.initiatorId)?.name ?? '玩家'} 申请已完成下方秘密任务`
              : `${playerMap.get(claim.initiatorId)?.name ?? '玩家'} 指认 ${playerMap.get(claim.targetPlayerId)?.name ?? '玩家'} 的任务`}
          </div>

          {claim.kind === 'accuse' && claim.guessText && (
            <div
              className="rounded-2xl p-3 text-xs"
              style={{ background: 'var(--bg-soft)', color: 'var(--text-secondary)' }}
            >
              指认猜测：「{claim.guessText}」
            </div>
          )}

          <div
            className="rounded-2xl p-3.5"
            style={{ background: 'var(--bg-soft)', border: '1px solid var(--border-subtle)' }}
          >
            <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
              已揭晓任务：{claim.revealedMission.title}
            </div>
            <div className="mt-1 break-words text-sm" style={{ color: 'var(--text-primary)' }}>
              {claim.revealedMission.condition}
            </div>
          </div>

          {canVoteClaim ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  void onAction('vote-claim', { claimId: claim.claimId, decision: 'approve' })
                }
                className="rounded-2xl px-4 py-3 text-sm transition active:scale-[0.98]"
                style={{
                  background:
                    claim.myVote === 'approve' ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                  color: claim.myVote === 'approve' ? '#fffaf3' : 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                认可有效（+1 分）
              </button>
              <button
                type="button"
                onClick={() =>
                  void onAction('vote-claim', { claimId: claim.claimId, decision: 'reject' })
                }
                className="rounded-2xl px-4 py-3 text-sm transition active:scale-[0.98]"
                style={{
                  background: claim.myVote === 'reject' ? 'var(--accent-danger)' : 'var(--bg-soft)',
                  color: claim.myVote === 'reject' ? '#fffaf3' : 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                未达标 / 猜偏了
              </button>
            </div>
          ) : (
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              你是本次当事人，等待其余无利害关系玩家过半裁定
            </div>
          )}

          {canCancelClaim && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void onAction('cancel-claim', { claimId: claim.claimId })}
                className="rounded-xl px-3 py-1.5 text-xs"
                style={{
                  background: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                撤销本次争议
              </button>
            </div>
          )}
        </section>
      )}

      {state.stage === 'playing' && isSeated && state.myMission && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <SecretCard
            title={`我的秘密任务（长按查看 · 第 ${state.myMission.version} 张）`}
            secretText={`${state.myMission.mission.title}：${state.myMission.mission.condition}`}
            secretSubtitle="未揭晓前仅你本人可见，看完可收起手机"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={Boolean(claim) || state.myMission.swapsLeft <= 0}
              onClick={() => void onAction('swap-mission')}
              className="rounded-xl px-3.5 py-2 text-xs disabled:opacity-45"
              style={{
                background: 'var(--bg-soft)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              更换任务（剩余 {state.myMission.swapsLeft} 次）
            </button>
            <button
              type="button"
              disabled={Boolean(claim)}
              onClick={() =>
                void onAction('claim-complete', { missionVersion: state.myMission!.version })
              }
              className="rounded-xl px-4 py-2 text-xs disabled:opacity-45"
              style={{ background: 'var(--accent-secondary)', color: '#fffaf3' }}
            >
              我完成了！申请确认
            </button>
          </div>
        </section>
      )}

      {state.stage === 'playing' && isSeated && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            识破他人任务（需先写下猜测再揭晓卡片）
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {otherSeatIds.map((pid) => {
              const p = playerMap.get(pid);
              const selected = accuseTarget === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  disabled={Boolean(claim)}
                  onClick={() => setAccuseTarget(pid)}
                  className="truncate rounded-xl px-3 py-2 text-xs disabled:opacity-45"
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
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={guessText}
              onChange={(e) => setGuessText(e.target.value)}
              maxLength={80}
              placeholder="写下你猜TA正在执行的任务（2～80 字）"
              className="cyber-input flex-1 rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={Boolean(claim) || !accuseTarget || guessText.trim().length < 2}
              onClick={handleSubmitAccuse}
              className="rounded-xl px-4 py-2 text-xs disabled:opacity-45"
              style={{ background: 'var(--accent-primary)', color: '#fffaf3' }}
            >
              发起识破指认
            </button>
          </div>
        </section>
      )}

      {state.stage === 'playing' && isAdmin && (
        <div className="flex justify-end">
          {!confirmEnd ? (
            <button
              type="button"
              onClick={() => setConfirmEnd(true)}
              className="rounded-xl px-4 py-2 text-xs"
              style={{
                background: 'var(--bg-soft)',
                color: 'var(--accent-danger)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              结束本场并结算
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmEnd(false)}
                className="rounded-xl px-3 py-2 text-xs"
                style={{ background: 'var(--bg-soft)', color: 'var(--text-secondary)' }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmEnd(false);
                  void onAction('finish-game');
                }}
                className="rounded-xl px-4 py-2 text-xs"
                style={{ background: 'var(--accent-danger)', color: '#fffaf3' }}
              >
                确认立即结算
              </button>
            </div>
          )}
        </div>
      )}

      {state.stage === 'finished' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center">
            <div className="text-lg" style={{ color: 'var(--text-primary)' }}>
              秘密任务 · 终局成绩单
            </div>
            <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              未揭晓的隐藏任务保持私密，仅汇总已确认成绩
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
                      完成 {state.completedCount[pid] ?? 0} 次 · 识破 {state.spottedCount[pid] ?? 0}{' '}
                      次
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
