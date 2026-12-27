import { useMemo } from 'react';
import { TALL_TALES_THEME_LABELS, type TallTalesClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import {
  CustomPromptSubmitSheet,
  HostStageBar,
  PhaseHeader,
  PodiumLeaderboard,
  WaitingPlayersBar
} from '../components/game';
import { SecretCard } from '../components/SecretCard';
import { Button } from '../components/ui';

interface TallTalesViewProps {
  state: TallTalesClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

const STEPS = [
  { key: 'prepare', label: '锁真假' },
  { key: 'questioning', label: '追问' },
  { key: 'voting', label: '全桌审判' },
  { key: 'round-result', label: '揭晓' }
] as const;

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

  const eligibleVoterIds = useMemo(
    () => state.seatOrder.filter((id) => id !== state.currentSpeakerId),
    [state.seatOrder, state.currentSpeakerId]
  );

  const ranked = useMemo(
    () => [...state.seatOrder].sort((a, b) => (state.scores[b] ?? 0) - (state.scores[a] ?? 0)),
    [state.seatOrder, state.scores]
  );

  return (
    <div className="space-y-4">
      <PhaseHeader
        round={state.round}
        totalRounds={state.totalRounds}
        themeLabel={`${TALL_TALES_THEME_LABELS[state.currentPrompt.theme]}${state.currentPrompt.origin === 'ai' ? ' · AI 定制' : state.currentPrompt.origin === 'custom' ? ' · 本桌内梗' : ''}`}
        steps={state.stage === 'finished' ? undefined : STEPS}
        activeStepKey={state.stage}
        endsAt={state.voteEndsAt && state.stage === 'voting' ? state.voteEndsAt : null}
        promptEyebrow={
          state.stage !== 'finished'
            ? `本轮讲述者：${speaker?.name ?? '离席玩家'}${isSpeaker ? '（就是你）' : ''}`
            : undefined
        }
        prompt={state.stage !== 'finished' ? `灵感题：${state.currentPrompt.text}` : undefined}
      />

      {state.stage !== 'finished' && isSeated && (
        <CustomPromptSubmitSheet
          mode="single-text"
          queueCount={state.customQueueCount ?? 0}
          remaining={state.myCustomRemaining ?? 0}
          onSubmit={onAction}
        />
      )}

      {state.stage === 'prepare' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          {isSpeaker ? (
            <>
              <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                请先私下锁定本轮你要讲的是「真话」还是「瞎编」（锁定后不可修改）
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="teal"
                  size="lg"
                  fullWidth
                  onClick={() => void onAction('lock-claim', { claim: 'truth' })}
                >
                  锁定：这是真话
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  onClick={() => void onAction('lock-claim', { claim: 'lie' })}
                >
                  锁定：这是瞎编
                </Button>
              </div>
            </>
          ) : (
            <div className="text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              等待 {speaker?.name ?? '讲述者'} 私下锁定真假标签，请勿偷看对方屏幕
            </div>
          )}

          {(isSpeaker || isAdmin) && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => void onAction('reroll-prompt')}>
                换一道灵感题
              </Button>
              {isAdmin && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void onAction('skip-speaker')}
                  style={{ color: 'var(--accent-danger)' }}
                >
                  跳过本轮（不计分）
                </Button>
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
            className="rounded-2xl border p-3.5"
            style={{ background: 'var(--bg-soft)', borderColor: 'var(--border-subtle)' }}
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
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void onAction('next-questioner')}
              >
                下一位追问
              </Button>
            )}
            {(isAdmin || isSpeaker) && (
              <Button variant="primary" size="sm" onClick={() => void onAction('start-voting')}>
                结束追问并开票
              </Button>
            )}
            {isAdmin && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void onAction('skip-speaker')}
                style={{ color: 'var(--accent-danger)' }}
              >
                跳过本轮
              </Button>
            )}
          </div>
        </section>
      )}

      {state.stage === 'voting' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            {isSpeaker ? '你正在接受全桌审判，静待投票结果' : '判断这段故事是真话还是瞎编'}
          </div>

          <WaitingPlayersBar
            players={players}
            eligibleIds={eligibleVoterIds}
            completedIds={state.votedPlayerIds}
            countLabel="已投票"
          />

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
                aria-pressed={state.myVote === 'truth'}
                onClick={() => void onAction('cast-vote', { guess: 'truth' })}
                className="min-h-12 rounded-2xl border px-4 py-3.5 text-sm transition active:scale-[0.985]"
                style={{
                  background:
                    state.myVote === 'truth' ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                  color: state.myVote === 'truth' ? 'var(--text-inverse)' : 'var(--text-primary)',
                  borderColor:
                    state.myVote === 'truth' ? 'var(--accent-secondary)' : 'var(--border-subtle)'
                }}
              >
                我信TA是真话
              </button>
              <button
                type="button"
                aria-pressed={state.myVote === 'lie'}
                onClick={() => void onAction('cast-vote', { guess: 'lie' })}
                className="min-h-12 rounded-2xl border px-4 py-3.5 text-sm transition active:scale-[0.985]"
                style={{
                  background: state.myVote === 'lie' ? 'var(--accent-primary)' : 'var(--bg-soft)',
                  color: state.myVote === 'lie' ? 'var(--text-inverse)' : 'var(--text-primary)',
                  borderColor:
                    state.myVote === 'lie' ? 'var(--accent-primary)' : 'var(--border-subtle)'
                }}
              >
                绝对在瞎编
              </button>
            </div>
          ) : null}

          <HostStageBar isAdmin={isAdmin} waitingText="等待全员投票或房主揭晓底牌…">
            <Button variant="primary" size="sm" onClick={() => void onAction('reveal-round')}>
              提前揭晓本轮
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'round-result' && state.lastRoundResult && (
        <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="tavern-wood-dock rounded-2xl p-4 text-center space-y-1">
            <div className="text-xs" style={{ color: '#fbbf24' }}>
              {speaker?.name ?? '讲述者'} 本轮底牌揭晓
            </div>
            <div className="text-lg sm:text-xl" style={{ color: 'var(--text-on-wood)' }}>
              {state.lastRoundResult.lockedClaim === 'truth'
                ? '真话 · 确有其事'
                : '瞎编 · 影帝附体'}
            </div>
            <div className="text-xs" style={{ color: 'var(--text-on-wood-muted)' }}>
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

          <HostStageBar isAdmin={isAdmin} waitingText="等待房主切换下一位讲述者…">
            {state.round < state.totalRounds && (
              <Button variant="secondary" size="sm" onClick={() => void onAction('finish-game')}>
                提前结算
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => void onAction('next-round')}>
              {state.round >= state.totalRounds ? '查看终局复盘' : '下一位讲述者'}
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'finished' && (
        <PodiumLeaderboard
          title="全桌撒谎局 · 终局复盘"
          subtitle="仅记录真假标签、骗过人数与识破率，不保存任何口述原文"
          entries={ranked.map((pid) => {
            const p = playerMap.get(pid);
            const st = state.stats[pid];
            const rate =
              st && st.guessesTotal > 0
                ? Math.round((st.guessesCorrect / st.guessesTotal) * 100)
                : 0;
            return {
              id: pid,
              userId: p?.userId,
              name: p?.name ?? '离席玩家',
              avatar: p?.avatar ?? '🦊',
              scoreLabel: `${state.scores[pid] ?? 0} 分`,
              meta: `骗过 ${st?.fooledTotal ?? 0} 人 · 识破率 ${rate}%`,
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
