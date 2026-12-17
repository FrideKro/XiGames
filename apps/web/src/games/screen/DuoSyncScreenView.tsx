import type { DuoSyncClientState } from '@xigames/games';
import { HeartHandshake, Sparkles } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { Badge } from '../../components/ui';
import {
  buildPlayerMap,
  ScreenBanner,
  ScreenLeaderboard,
  ScreenStageCard
} from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

export function DuoSyncScreenView({ state, players }: PublicScreenGameProps<DuoSyncClientState>) {
  const pMap = buildPlayerMap(players);
  const [duoAId, duoBId] = state.duoIds;
  const duoA = pMap.get(duoAId);
  const duoB = pMap.get(duoBId);
  const spectators = players.filter((p) => p.id !== duoAId && p.id !== duoBId);

  const sameCount = state.revealedPredictions?.sameIds.length ?? 0;
  const diffCount = state.revealedPredictions?.differentIds.length ?? 0;
  const totalPred = sameCount + diffCount;
  const samePct = totalPred > 0 ? Math.round((sameCount / totalPred) * 100) : 50;

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`默契拷问 · 第 ${state.round} / ${state.totalRounds} 轮`}
        title={
          state.stage === 'finished'
            ? '全桌默契总榜'
            : state.stage === 'answering'
              ? '双人盲选 + 旁观押注中'
              : state.stage === 'predictions-revealed'
                ? '旁观押注已锁定 · 即将掀牌'
                : state.lastRoundResult?.matched
                  ? '心有灵犀！两人撞答案了！'
                  : '默契翻车！两人选了不同项！'
        }
        endsAt={state.stage === 'answering' ? state.roundEndsAt : null}
      />

      {state.stage === 'finished' ? (
        <ScreenLeaderboard
          title="默契拷问总榜"
          players={players}
          entries={state.seatOrder.map((pid) => ({
            playerId: pid,
            score: state.scores[pid] ?? 0,
            meta: `同选 ${state.syncCount[pid] ?? 0} 次 · 旁观猜中 ${state.correctPredictionCount[pid] ?? 0} 次`
          }))}
        />
      ) : (
        <div className="space-y-5">
          {/* 双主角对峙区 */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center">
            {[duoA, duoB]
              .map((p, idx) => {
                const pid = idx === 0 ? duoAId : duoBId;
                const answered = state.answeredDuoIds.includes(pid);
                const revealedIdx = state.revealedAnswers?.[pid];
                const revealedOption =
                  revealedIdx !== undefined ? state.currentQuestion.options[revealedIdx] : null;
                return (
                  <ScreenStageCard
                    key={pid}
                    glow={state.stage === 'round-result' && Boolean(state.lastRoundResult?.matched)}
                    className="flex flex-col items-center gap-3 py-6 text-center"
                  >
                    {p && (
                      <UserAvatar
                        userId={p.userId}
                        avatar={p.avatar}
                        alt={p.name}
                        className="h-16 w-16 rounded-full text-4xl"
                      />
                    )}
                    <div className="text-2xl" style={{ color: 'var(--text-primary)' }}>
                      {p?.name ?? '主角'}
                    </div>
                    {revealedOption ? (
                      <Badge tone="gold" className="px-4 py-1.5 text-lg">
                        选择：{revealedOption}
                      </Badge>
                    ) : (
                      <Badge
                        tone={answered ? 'success' : 'neutral'}
                        className="px-3.5 py-1 text-sm"
                      >
                        {answered ? '已锁定答案' : '正在纠结...'}
                      </Badge>
                    )}
                  </ScreenStageCard>
                );
              })
              .reduce<React.ReactNode[]>((acc, el, i) => {
                if (i === 1) {
                  acc.push(
                    <div key="vs" className="flex flex-col items-center justify-center py-2">
                      <HeartHandshake
                        className="h-10 w-10"
                        style={{ color: 'var(--accent-gold)' }}
                      />
                      <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
                        默契连线
                      </span>
                    </div>
                  );
                }
                acc.push(el);
                return acc;
              }, [])}
          </div>

          {/* 题目与选项卡片 */}
          <ScreenStageCard glow className="space-y-4 text-center">
            <div
              className="text-2xl sm:text-3xl xl:text-4xl"
              style={{ color: 'var(--text-primary)' }}
            >
              {state.currentQuestion.text}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {state.currentQuestion.options.map((opt, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border px-5 py-3.5 text-lg sm:text-xl"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)'
                  }}
                >
                  {String.fromCharCode(65 + idx)}. {opt}
                </div>
              ))}
            </div>
          </ScreenStageCard>

          {/* 旁观押注分布条 */}
          {spectators.length > 0 && (
            <ScreenStageCard className="space-y-3">
              <div className="flex items-center justify-between text-base sm:text-lg">
                <span
                  className="inline-flex items-center gap-2"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Sparkles className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
                  <span>旁观席押注</span>
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  已押注 {state.predictedSpectatorIds.length} / {spectators.length}
                </span>
              </div>
              {state.revealedPredictions && (
                <div className="space-y-2">
                  <div className="flex justify-between text-base">
                    <span style={{ color: 'var(--accent-success)' }}>
                      看好同选：{sameCount} 人（{samePct}%）
                    </span>
                    <span style={{ color: 'var(--accent-danger)' }}>
                      看好翻车：{diffCount} 人（{100 - samePct}%）
                    </span>
                  </div>
                  <div
                    className="flex h-4 overflow-hidden rounded-full"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <div
                      className="h-full transition-all duration-500"
                      style={{ width: `${samePct}%`, background: 'var(--accent-success)' }}
                    />
                    <div
                      className="h-full transition-all duration-500"
                      style={{ width: `${100 - samePct}%`, background: 'var(--accent-danger)' }}
                    />
                  </div>
                </div>
              )}
            </ScreenStageCard>
          )}
        </div>
      )}
    </div>
  );
}
