import { useEffect, useMemo } from 'react';
import { MINORITY_NIGHT_THEME_LABELS, type MinorityNightClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import {
  CustomPromptSubmitSheet,
  HostStageBar,
  PhaseHeader,
  PodiumLeaderboard,
  WaitingPlayersBar
} from '../components/game';
import { Badge, Button } from '../components/ui';
import { useAudioStore } from '../stores/audioStore';

interface MinorityNightViewProps {
  state: MinorityNightClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

const STEPS = [
  { key: 'choosing', label: '私下表态' },
  { key: 'predicting', label: '预判少数派' },
  { key: 'round-result', label: '本轮揭晓' }
] as const;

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

  const loneWolfId =
    state.stage === 'round-result' ? (state.lastRoundSummary?.loneWolfPlayerId ?? null) : null;
  useEffect(() => {
    if (loneWolfId) {
      useAudioStore.getState().playSfx('crit-success');
    }
  }, [loneWolfId, state.round]);

  return (
    <div className="space-y-4">
      <PhaseHeader
        round={state.round}
        totalRounds={state.totalRounds}
        themeLabel={`${MINORITY_NIGHT_THEME_LABELS[state.currentDilemma.theme]}${state.currentDilemma.origin === 'ai' ? ' · AI 定制' : state.currentDilemma.origin === 'custom' ? ' · 本桌内梗' : ''}`}
        steps={state.stage === 'finished' ? undefined : STEPS}
        activeStepKey={state.stage}
        endsAt={
          state.stageEndsAt && (state.stage === 'choosing' || state.stage === 'predicting')
            ? state.stageEndsAt
            : null
        }
        prompt={state.stage !== 'finished' ? state.currentDilemma.prompt : undefined}
      />

      {state.stage !== 'finished' && isSeated && (
        <CustomPromptSubmitSheet
          mode="binary-dilemma"
          queueCount={state.customQueueCount ?? 0}
          remaining={state.myCustomRemaining ?? 0}
          onSubmit={onAction}
        />
      )}

      {state.stage === 'choosing' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            私下二选一（锁定前可修改，不公开个人选择）
          </div>

          <WaitingPlayersBar
            players={players}
            eligibleIds={state.seatOrder}
            completedIds={state.chosenPlayerIds}
            countLabel="已表态"
          />

          {isSeated && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={state.myChoice === 'A'}
                onClick={() => void onAction('submit-choice', { choice: 'A' })}
                className="rounded-2xl border p-4 text-left text-sm transition active:scale-[0.985]"
                style={{
                  background: state.myChoice === 'A' ? 'var(--accent-primary)' : 'var(--bg-soft)',
                  color: state.myChoice === 'A' ? 'var(--text-inverse)' : 'var(--text-primary)',
                  borderColor:
                    state.myChoice === 'A' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  boxShadow: state.myChoice === 'A' ? 'var(--glow-shadow)' : undefined
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs opacity-85">
                  <span>选项 A</span>
                  {state.myChoice === 'A' && <span>已选定</span>}
                </div>
                <div className="mt-1.5 break-words">{state.currentDilemma.optionA}</div>
              </button>
              <button
                type="button"
                aria-pressed={state.myChoice === 'B'}
                onClick={() => void onAction('submit-choice', { choice: 'B' })}
                className="rounded-2xl border p-4 text-left text-sm transition active:scale-[0.985]"
                style={{
                  background: state.myChoice === 'B' ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                  color: state.myChoice === 'B' ? 'var(--text-inverse)' : 'var(--text-primary)',
                  borderColor:
                    state.myChoice === 'B' ? 'var(--accent-secondary)' : 'var(--border-subtle)',
                  boxShadow: state.myChoice === 'B' ? 'var(--card-shadow)' : undefined
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs opacity-85">
                  <span>选项 B</span>
                  {state.myChoice === 'B' && <span>已选定</span>}
                </div>
                <div className="mt-1.5 break-words">{state.currentDilemma.optionB}</div>
              </button>
            </div>
          )}

          <HostStageBar isAdmin={isAdmin} waitingText="等待全员表态或房主锁定进入预测…">
            <Button variant="secondary" size="sm" onClick={() => void onAction('reroll-question')}>
              换题
            </Button>
            <Button variant="primary" size="sm" onClick={() => void onAction('advance-to-predict')}>
              锁定表态并预测
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'predicting' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            {state.myChoice
              ? `你已锁定选项 ${state.myChoice}，猜猜自己是不是少数派`
              : '你本轮未表态，等待已表态玩家完成预测'}
          </div>

          <WaitingPlayersBar
            players={players}
            eligibleIds={state.chosenPlayerIds}
            completedIds={state.predictedPlayerIds}
            countLabel="已预测"
          />

          {isSeated && state.myChoice && (
            <div className="grid grid-cols-1 gap-3 xs:grid-cols-2">
              <button
                type="button"
                aria-pressed={state.myPrediction === true}
                onClick={() => void onAction('submit-prediction', { isMinority: true })}
                className="min-h-12 rounded-2xl border px-4 py-3.5 text-sm transition active:scale-[0.985]"
                style={{
                  background:
                    state.myPrediction === true ? 'var(--accent-primary)' : 'var(--bg-soft)',
                  color:
                    state.myPrediction === true ? 'var(--text-inverse)' : 'var(--text-primary)',
                  borderColor:
                    state.myPrediction === true ? 'var(--accent-primary)' : 'var(--border-subtle)'
                }}
              >
                我是少数派（猜对 +2 分）
              </button>
              <button
                type="button"
                aria-pressed={state.myPrediction === false}
                onClick={() => void onAction('submit-prediction', { isMinority: false })}
                className="min-h-12 rounded-2xl border px-4 py-3.5 text-sm transition active:scale-[0.985]"
                style={{
                  background:
                    state.myPrediction === false ? 'var(--accent-secondary)' : 'var(--bg-soft)',
                  color:
                    state.myPrediction === false ? 'var(--text-inverse)' : 'var(--text-primary)',
                  borderColor:
                    state.myPrediction === false
                      ? 'var(--accent-secondary)'
                      : 'var(--border-subtle)'
                }}
              >
                我不是少数派（猜对 +1 分）
              </button>
            </div>
          )}

          <HostStageBar isAdmin={isAdmin} waitingText="等待全员完成预测或房主揭晓本轮…">
            <Button variant="primary" size="sm" onClick={() => void onAction('reveal-round')}>
              提前揭晓本轮
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'round-result' && state.lastRoundSummary && (
        <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="tavern-wood-dock rounded-2xl p-4 text-center space-y-1">
            {state.lastRoundSummary.voided ? (
              <div className="text-sm" style={{ color: 'var(--text-on-wood-muted)' }}>
                有效选择不足两人，本轮作废不计分
              </div>
            ) : (
              <>
                <div className="text-xs" style={{ color: '#fbbf24' }}>
                  本轮少数派揭晓
                </div>
                <div className="text-lg sm:text-xl" style={{ color: 'var(--text-on-wood)' }}>
                  {state.lastRoundSummary.minoritySide === null
                    ? '平分或全员同选 · 本轮无少数派'
                    : `选项 ${state.lastRoundSummary.minoritySide} 是少数派`}
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 xs:grid-cols-2">
            <div
              className="rounded-2xl border p-3.5 space-y-1.5"
              style={{
                background: 'var(--bg-elevated)',
                borderColor:
                  state.lastRoundSummary.minoritySide === 'A'
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)'
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <Badge tone="primary">选项 A</Badge>
                <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {state.lastRoundSummary.countA} 人
                </span>
              </div>
              <div className="break-words text-xs" style={{ color: 'var(--text-secondary)' }}>
                {state.lastRoundSummary.optionA}
              </div>
            </div>
            <div
              className="rounded-2xl border p-3.5 space-y-1.5"
              style={{
                background: 'var(--bg-elevated)',
                borderColor:
                  state.lastRoundSummary.minoritySide === 'B'
                    ? 'var(--accent-secondary)'
                    : 'var(--border-subtle)'
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <Badge tone="teal">选项 B</Badge>
                <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {state.lastRoundSummary.countB} 人
                </span>
              </div>
              <div className="break-words text-xs" style={{ color: 'var(--text-secondary)' }}>
                {state.lastRoundSummary.optionB}
              </div>
            </div>
          </div>

          {state.lastRoundSummary.loneWolfPlayerId && (
            <div
              className="rounded-2xl border p-3.5 space-y-2.5"
              style={{
                borderColor: 'var(--accent-gold)',
                background: 'color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated))'
              }}
            >
              <div className="text-sm" style={{ color: 'var(--accent-gold)' }}>
                🐺 独狼暴击！
                {playerMap.get(state.lastRoundSummary.loneWolfPlayerId)?.name ?? '玩家'}{' '}
                独享唯一少数派且预测命中，暴击 +4 分！
              </div>
              {state.lastRoundSummary.loneWolfTargetId ? (
                <div className="text-xs" style={{ color: 'var(--text-primary)' }}>
                  已点名受罚：
                  {playerMap.get(state.lastRoundSummary.loneWolfTargetId)?.name ?? '玩家'}
                  （可在下方惩罚池直接抽卡）
                </div>
              ) : state.lastRoundSummary.loneWolfPlayerId === selfPlayerId ? (
                <div className="space-y-2">
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    你可以指定一位在座朋友接受本轮惩罚：
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {state.seatOrder
                      .filter((pid) => pid !== selfPlayerId)
                      .map((pid) => (
                        <Button
                          key={pid}
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void onAction('pick-lone-wolf-target', { targetPlayerId: pid })
                          }
                        >
                          点名 {playerMap.get(pid)?.name ?? '玩家'}
                        </Button>
                      ))}
                  </div>
                </div>
              ) : (
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  等待独狼点名一位受罚幸运儿...
                </div>
              )}
            </div>
          )}

          {state.myLastOutcome && !state.lastRoundSummary.voided && (
            <div
              className="rounded-2xl border p-3.5 text-xs leading-relaxed"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-soft)',
                color: 'var(--text-primary)'
              }}
            >
              你的本轮结算：
              {state.myLastOutcome.choice === null
                ? '本轮弃权（+0 分）'
                : `选了 ${state.myLastOutcome.choice}（${state.myLastOutcome.actualInMinority ? '身处少数派' : '非少数派'}），预测${state.myLastOutcome.predictedMinority === null ? '未提交' : state.myLastOutcome.predictionCorrect ? '命中' : '失误'}，本轮 +${state.myLastOutcome.pointsEarned} 分`}
            </div>
          )}

          <HostStageBar isAdmin={isAdmin} waitingText="等待房主开启下一轮…">
            {state.round < state.totalRounds && (
              <Button variant="secondary" size="sm" onClick={() => void onAction('finish-game')}>
                提前结算
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => void onAction('next-round')}>
              {state.round >= state.totalRounds ? '查看终局统计' : '下一轮'}
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'finished' && (
        <PodiumLeaderboard
          title="少数派之夜 · 终局榜单"
          entries={ranked.map((pid) => {
            const p = playerMap.get(pid);
            const st = state.stats[pid];
            const acc =
              st && st.predictionsTotal > 0
                ? Math.round((st.predictionsCorrect / st.predictionsTotal) * 100)
                : 0;
            return {
              id: pid,
              userId: p?.userId,
              name: p?.name ?? '离席玩家',
              avatar: p?.avatar ?? '🦊',
              scoreLabel: `${state.scores[pid] ?? 0} 分`,
              meta: `少数派 ${st?.minorityTimes ?? 0} 次 · 预测准确率 ${acc}%`,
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
