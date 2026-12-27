import { useMemo } from 'react';
import { DUO_SYNC_THEME_LABELS, type DuoSyncClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import {
  CustomPromptSubmitSheet,
  HostStageBar,
  PhaseHeader,
  PodiumLeaderboard,
  WaitingPlayersBar
} from '../components/game';
import { Badge, Button } from '../components/ui';

interface DuoSyncViewProps {
  state: DuoSyncClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

const STEPS = [
  { key: 'answering', label: '盲选与押注' },
  { key: 'predictions-revealed', label: '押注分布' },
  { key: 'round-result', label: '默契揭晓' }
] as const;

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
  const spectatorIds = useMemo(
    () => state.seatOrder.filter((id) => !state.duoIds.includes(id)),
    [state.seatOrder, state.duoIds]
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
        themeLabel={`${DUO_SYNC_THEME_LABELS[state.currentQuestion.theme]}${state.currentQuestion.origin === 'ai' ? ' · AI 定制' : state.currentQuestion.origin === 'custom' ? ' · 本桌内梗' : ''}`}
        steps={state.stage === 'finished' ? undefined : STEPS}
        activeStepKey={state.stage}
        endsAt={state.roundEndsAt && state.stage === 'answering' ? state.roundEndsAt : null}
      >
        {state.stage !== 'finished' ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
              <Badge tone="primary">{duoA?.name ?? '主角A'}</Badge>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                ×
              </span>
              <Badge tone="teal">{duoB?.name ?? '主角B'}</Badge>
            </div>
            <div
              className="break-words text-base leading-relaxed sm:text-lg"
              style={{ color: 'var(--text-primary)' }}
            >
              {state.currentQuestion.text}
            </div>
          </div>
        ) : undefined}
      </PhaseHeader>

      {state.stage !== 'finished' && isSeated && (
        <CustomPromptSubmitSheet
          mode="multi-options"
          queueCount={state.customQueueCount ?? 0}
          remaining={state.myCustomRemaining ?? 0}
          onSubmit={onAction}
        />
      )}

      {state.stage === 'answering' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <WaitingPlayersBar
              players={players}
              eligibleIds={state.duoIds}
              completedIds={state.answeredDuoIds}
              countLabel="主角已答"
              allDoneText="两位主角已锁定"
            />
            {spectatorIds.length > 0 && (
              <WaitingPlayersBar
                players={players}
                eligibleIds={spectatorIds}
                completedIds={state.predictedSpectatorIds}
                countLabel="旁观已预测"
                allDoneText="旁观全员已押注"
              />
            )}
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
                    aria-pressed={selected}
                    onClick={() => void onAction('submit-answer', { optionIndex: idx })}
                    className="w-full min-h-12 rounded-2xl border px-4 py-3 text-left text-sm transition active:scale-[0.99]"
                    style={{
                      background: selected ? 'var(--accent-primary)' : 'var(--bg-soft)',
                      color: selected ? 'var(--text-inverse)' : 'var(--text-primary)',
                      borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      boxShadow: selected ? 'var(--glow-shadow)' : undefined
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
                className="space-y-1.5 rounded-2xl border p-3 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-soft)',
                  color: 'var(--text-secondary)'
                }}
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
                  aria-pressed={state.myPrediction === 'same'}
                  onClick={() => void onAction('submit-prediction', { guess: 'same' })}
                  className="min-h-12 rounded-2xl border px-4 py-3.5 text-sm transition active:scale-[0.985]"
                  style={{
                    background:
                      state.myPrediction === 'same' ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                    color:
                      state.myPrediction === 'same' ? 'var(--text-inverse)' : 'var(--text-primary)',
                    borderColor:
                      state.myPrediction === 'same'
                        ? 'var(--accent-secondary)'
                        : 'var(--border-subtle)'
                  }}
                >
                  默契同选
                </button>
                <button
                  type="button"
                  aria-pressed={state.myPrediction === 'different'}
                  onClick={() => void onAction('submit-prediction', { guess: 'different' })}
                  className="min-h-12 rounded-2xl border px-4 py-3.5 text-sm transition active:scale-[0.985]"
                  style={{
                    background:
                      state.myPrediction === 'different'
                        ? 'var(--accent-primary)'
                        : 'var(--bg-soft)',
                    color:
                      state.myPrediction === 'different'
                        ? 'var(--text-inverse)'
                        : 'var(--text-primary)',
                    borderColor:
                      state.myPrediction === 'different'
                        ? 'var(--accent-primary)'
                        : 'var(--border-subtle)'
                  }}
                >
                  一定错开
                </button>
              </div>
            </div>
          ) : null}

          <HostStageBar isAdmin={isAdmin} waitingText="等待主角作答与旁观押注…">
            <Button variant="secondary" size="sm" onClick={() => void onAction('reroll-question')}>
              换题
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void onAction('re-pair')}>
              换人重配
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void onAction('skip-round')}
              style={{ color: 'var(--accent-danger)' }}
            >
              跳过本轮
            </Button>
            <Button variant="primary" size="sm" onClick={() => void onAction('lock-round')}>
              锁定并看预测
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'predictions-revealed' && state.revealedPredictions && (
        <section className="cyber-card-glow rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center text-sm" style={{ color: 'var(--text-primary)' }}>
            全桌押注分布已揭晓，准备公布两份答案
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div
              className="rounded-2xl border p-3.5 text-center"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--accent-secondary)' }}>
                押「默契同选」
              </div>
              <div className="mt-1 text-lg tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {state.revealedPredictions.sameIds.length} 人
              </div>
            </div>
            <div
              className="rounded-2xl border p-3.5 text-center"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                押「一定错开」
              </div>
              <div className="mt-1 text-lg tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {state.revealedPredictions.differentIds.length} 人
              </div>
            </div>
          </div>

          {isAdmin || isDuo ? (
            <div className="flex justify-center">
              <Button
                variant="primary"
                size="lg"
                shimmer
                onClick={() => void onAction('reveal-answers')}
              >
                同时揭晓两份答案
              </Button>
            </div>
          ) : (
            <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              等待主角或房主揭晓两份答案…
            </div>
          )}
        </section>
      )}

      {state.stage === 'round-result' && state.lastRoundResult && (
        <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="tavern-wood-dock rounded-2xl p-4 text-center">
            {state.lastRoundResult.incomplete ? (
              <div className="text-sm" style={{ color: 'var(--text-on-wood-muted)' }}>
                有主角未完成作答，本轮不计分
              </div>
            ) : (
              <div
                className="text-lg sm:text-xl"
                style={{
                  color: state.lastRoundResult.matched ? '#5eead4' : '#fbbf24'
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
                  className="rounded-2xl border p-3.5"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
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

          <HostStageBar isAdmin={isAdmin} waitingText="等待房主开启下一轮配对…">
            {state.round < state.totalRounds && (
              <Button variant="secondary" size="sm" onClick={() => void onAction('finish-game')}>
                提前结算
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => void onAction('next-round')}>
              {state.round >= state.totalRounds ? '查看最终排名' : '下一轮配对'}
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'finished' && (
        <PodiumLeaderboard
          title="默契拷问 · 终局榜单"
          entries={ranked.map((pid) => {
            const p = playerMap.get(pid);
            return {
              id: pid,
              userId: p?.userId,
              name: p?.name ?? '离席玩家',
              avatar: p?.avatar ?? '🦊',
              scoreLabel: `${state.scores[pid] ?? 0} 分`,
              meta: `默契同选 ${state.syncCount[pid] ?? 0} 次 · 旁观猜中 ${state.correctPredictionCount[pid] ?? 0} 次`,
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
