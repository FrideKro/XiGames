import { useMemo, useState } from 'react';
import { SECRET_MISSION_CATEGORY_LABELS, type SecretMissionsClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import {
  CustomPromptSubmitSheet,
  HostStageBar,
  PhaseHeader,
  PodiumLeaderboard
} from '../components/game';
import { SecretCard } from '../components/SecretCard';
import { Badge, Button } from '../components/ui';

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
      <PhaseHeader
        themeLabel={SECRET_MISSION_CATEGORY_LABELS[state.config.category]}
        stageLabel={state.stage === 'playing' ? '饭局潜行中 · 少看手机自然触发' : '已结算'}
        endsAt={state.endsAt && state.stage === 'playing' ? state.endsAt : null}
      />

      {state.stage === 'playing' && isSeated && (
        <CustomPromptSubmitSheet
          mode="secret-mission"
          buttonLabel="匿名塞秘密任务"
          queueCount={state.customQueueCount ?? 0}
          remaining={state.myCustomRemaining ?? 0}
          onSubmit={onAction}
        />
      )}

      {state.stage === 'playing' && claim && (
        <section
          className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 sm:p-5 space-y-3"
          style={{ borderColor: 'var(--accent-primary)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="primary">
              {claim.kind === 'complete' ? '申请任务完成' : '现场识破指认'}
            </Badge>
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
              className="rounded-2xl border p-3 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-soft)',
                color: 'var(--text-secondary)'
              }}
            >
              指认猜测：「{claim.guessText}」
            </div>
          )}

          <div
            className="rounded-2xl border p-3.5"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-accent)' }}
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
                aria-pressed={claim.myVote === 'approve'}
                onClick={() =>
                  void onAction('vote-claim', { claimId: claim.claimId, decision: 'approve' })
                }
                className="min-h-12 rounded-2xl border px-4 py-3 text-sm transition active:scale-[0.985]"
                style={{
                  background:
                    claim.myVote === 'approve' ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                  color: claim.myVote === 'approve' ? 'var(--text-inverse)' : 'var(--text-primary)',
                  borderColor:
                    claim.myVote === 'approve' ? 'var(--accent-secondary)' : 'var(--border-subtle)'
                }}
              >
                认可有效（+1 分）
              </button>
              <button
                type="button"
                aria-pressed={claim.myVote === 'reject'}
                onClick={() =>
                  void onAction('vote-claim', { claimId: claim.claimId, decision: 'reject' })
                }
                className="min-h-12 rounded-2xl border px-4 py-3 text-sm transition active:scale-[0.985]"
                style={{
                  background: claim.myVote === 'reject' ? 'var(--accent-danger)' : 'var(--bg-soft)',
                  color: claim.myVote === 'reject' ? 'var(--text-inverse)' : 'var(--text-primary)',
                  borderColor:
                    claim.myVote === 'reject' ? 'var(--accent-danger)' : 'var(--border-subtle)'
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
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void onAction('cancel-claim', { claimId: claim.claimId })}
              >
                撤销本次争议
              </Button>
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
            <Button
              variant="secondary"
              size="md"
              disabled={Boolean(claim) || state.myMission.swapsLeft <= 0}
              onClick={() => void onAction('swap-mission')}
            >
              更换任务（剩余 {state.myMission.swapsLeft} 次）
            </Button>
            <Button
              variant="teal"
              size="md"
              disabled={Boolean(claim)}
              onClick={() =>
                void onAction('claim-complete', { missionVersion: state.myMission!.version })
              }
            >
              我完成了！申请确认
            </Button>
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
                  className="min-h-10 truncate rounded-xl border px-3 py-2 text-xs transition active:scale-[0.98] disabled:opacity-45"
                  style={{
                    background: selected ? 'var(--accent-primary)' : 'var(--bg-soft)',
                    color: selected ? 'var(--text-inverse)' : 'var(--text-primary)',
                    borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)'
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
              className="cyber-input min-h-11 flex-1 rounded-xl px-3 py-2 text-sm"
            />
            <Button
              variant="primary"
              size="md"
              disabled={Boolean(claim) || !accuseTarget || guessText.trim().length < 2}
              onClick={handleSubmitAccuse}
            >
              发起识破指认
            </Button>
          </div>
        </section>
      )}

      {state.stage === 'playing' && (
        <section className="cyber-card rounded-3xl px-4 py-3 sm:px-5">
          <HostStageBar isAdmin={isAdmin} waitingText="潜行进行中，随时由房主宣布终局结算">
            {!confirmEnd ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmEnd(true)}
                style={{ color: 'var(--accent-danger)' }}
              >
                结束本场并结算
              </Button>
            ) : (
              <>
                <Button variant="secondary" size="sm" onClick={() => setConfirmEnd(false)}>
                  取消
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setConfirmEnd(false);
                    void onAction('finish-game');
                  }}
                >
                  确认立即结算
                </Button>
              </>
            )}
          </HostStageBar>
        </section>
      )}

      {state.stage === 'finished' && (
        <PodiumLeaderboard
          title="秘密任务 · 终局成绩单"
          subtitle="未揭晓的隐藏任务保持私密，仅汇总已确认成绩"
          entries={ranked.map((pid) => {
            const p = playerMap.get(pid);
            return {
              id: pid,
              userId: p?.userId,
              name: p?.name ?? '离席玩家',
              avatar: p?.avatar ?? '🦊',
              scoreLabel: `${state.scores[pid] ?? 0} 分`,
              meta: `完成 ${state.completedCount[pid] ?? 0} 次 · 识破 ${state.spottedCount[pid] ?? 0} 次`,
              isSelf: pid === selfPlayerId
            };
          })}
          isAdmin={isAdmin}
          onRestart={onRestart}
        />
      )}
    </div>
  );
}
