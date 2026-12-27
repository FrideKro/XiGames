import { useEffect, useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import { WHO_SAID_IT_THEME_LABELS, type WhoSaidItClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import {
  CustomPromptSubmitSheet,
  HostStageBar,
  PhaseHeader,
  PodiumLeaderboard,
  WaitingPlayersBar
} from '../components/game';
import { Badge, Button } from '../components/ui';

interface WhoSaidItViewProps {
  state: WhoSaidItClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | void;
  onRestart: () => void;
}

const STEPS = [
  { key: 'writing', label: '匿名作答' },
  { key: 'guessing', label: '逐条猜人' },
  { key: 'round-result', label: '作者揭晓' }
] as const;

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
      <PhaseHeader
        round={state.round}
        totalRounds={state.totalRounds}
        themeLabel={`${WHO_SAID_IT_THEME_LABELS[state.currentPrompt.theme]}${state.currentPrompt.origin === 'ai' ? ' · AI 定制' : state.currentPrompt.origin === 'custom' ? ' · 本桌内梗' : ''}`}
        steps={state.stage === 'finished' ? undefined : STEPS}
        activeStepKey={state.stage}
        endsAt={
          state.stageEndsAt && (state.stage === 'writing' || state.stage === 'guessing')
            ? state.stageEndsAt
            : null
        }
        prompt={state.stage !== 'finished' ? state.currentPrompt.text : undefined}
      />

      {state.stage !== 'finished' && isSeated && (
        <CustomPromptSubmitSheet
          mode="single-text"
          queueCount={state.customQueueCount ?? 0}
          remaining={state.myCustomRemaining ?? 0}
          onSubmit={onAction}
        />
      )}

      {state.stage === 'writing' && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
            写下一条匿名短回答（上限 {state.config.maxAnswerLength} 字，支持表情）
          </div>

          <WaitingPlayersBar
            players={players}
            eligibleIds={state.seatOrder}
            completedIds={state.respondedPlayerIds}
            countLabel="已提交/跳过"
          />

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
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void onAction('skip-answer')}
                  >
                    本轮跳过
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={charCount === 0 || tooLong}
                    onClick={() => void onAction('submit-answer', { text: draft.trim() })}
                  >
                    {state.myAnswer ? '更新回答' : '提交匿名回答'}
                  </Button>
                </div>
              </div>
            </div>
          )}

          <HostStageBar isAdmin={isAdmin} waitingText="等待全员提交匿名回答或房主开猜…">
            <Button variant="secondary" size="sm" onClick={() => void onAction('reroll-prompt')}>
              换题
            </Button>
            <Button variant="teal" size="sm" onClick={() => void onAction('lock-writing')}>
              截止作答并打乱开猜
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'guessing' && state.currentEntry && (
        <section className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <Badge tone="gold">
              正在猜 {state.currentEntry.label}（第 {state.activeEntryIndex + 1} /{' '}
              {state.totalEntries} 条）
            </Badge>
            <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
              已猜 {state.guessedPlayerIds.length} / {Math.max(0, state.seatOrder.length - 1)}
            </span>
          </div>

          <div className="tavern-wood-dock rounded-2xl p-4 text-center">
            <div
              className="break-words text-base leading-relaxed sm:text-lg"
              style={{ color: 'var(--text-on-wood)' }}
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
                        aria-pressed={selected}
                        onClick={() =>
                          void onAction('submit-guess', {
                            anonId: state.currentEntry!.anonId,
                            targetPlayerId: pid
                          })
                        }
                        className="min-h-11 truncate rounded-2xl border px-3 py-2.5 text-sm transition active:scale-[0.985]"
                        style={{
                          background: selected ? 'var(--accent-primary)' : 'var(--bg-soft)',
                          color: selected ? 'var(--text-inverse)' : 'var(--text-primary)',
                          borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          boxShadow: selected ? 'var(--glow-shadow)' : undefined
                        }}
                      >
                        {p?.name ?? '离席玩家'}
                      </button>
                    );
                  })}
              </div>
            </div>
          ) : null}

          <HostStageBar isAdmin={isAdmin} waitingText="等待大家猜完或房主切到下一条…">
            <Button variant="primary" size="sm" onClick={() => void onAction('next-answer')}>
              {state.activeEntryIndex + 1 >= state.totalEntries ? '揭晓全部作者' : '下一条回答'}
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'round-result' && state.lastRoundResult && (
        <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="tavern-wood-dock rounded-2xl p-3.5 text-center">
            <div className="text-base sm:text-lg" style={{ color: 'var(--text-on-wood)' }}>
              本轮匿名作者大揭晓
            </div>
          </div>

          <div className="space-y-2.5">
            {(() => {
              const likeCounts = state.roundLikeCounts ?? {};
              const maxLikes = Math.max(
                0,
                ...state.lastRoundResult.revealedEntries.map(
                  (e) => likeCounts[e.anonId] ?? e.likeCount ?? 0
                )
              );
              return state.lastRoundResult.revealedEntries.map((item) => {
                const authorName = playerMap.get(item.authorId)?.name ?? '离席玩家';
                const hitRate =
                  item.totalGuesses > 0
                    ? Math.round((item.correctGuesserIds.length / item.totalGuesses) * 100)
                    : 0;
                const count = likeCounts[item.anonId] ?? item.likeCount ?? 0;
                const isMine = item.matchedAuthorIds.includes(selfPlayerId);
                const isLikedByMe = state.myLikedAnonId === item.anonId;
                const isLeading = maxLikes >= 1 && count === maxLikes;
                return (
                  <div
                    key={item.anonId}
                    className="rounded-2xl border p-3.5 space-y-1.5"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: isLeading ? 'var(--accent-gold)' : 'var(--border-subtle)'
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span style={{ color: 'var(--accent-primary)' }}>
                        {item.label} · 作者：{authorName}
                        {isLeading && (
                          <span className="ml-1.5" style={{ color: 'var(--accent-gold)' }}>
                            · 本轮领跑爆梗
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          命中率 {hitRate}%（{item.correctGuesserIds.length}/{item.totalGuesses}）
                        </span>
                        {state.config.enablePunchlineLikes && isSeated && (
                          <button
                            type="button"
                            disabled={isMine}
                            onClick={() =>
                              void onAction('toggle-like-entry', { anonId: item.anonId })
                            }
                            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition active:scale-95 disabled:opacity-45"
                            style={{
                              borderColor: isLikedByMe
                                ? 'var(--accent-gold)'
                                : 'var(--border-subtle)',
                              background: isLikedByMe
                                ? 'color-mix(in srgb, var(--accent-gold) 16%, var(--bg-soft))'
                                : 'var(--bg-soft)',
                              color: isLikedByMe ? 'var(--accent-gold)' : 'var(--text-secondary)'
                            }}
                          >
                            <Flame className="h-3 w-3" />
                            <span>爆梗赞 {count}</span>
                          </button>
                        )}
                      </div>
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
              });
            })()}
          </div>

          <HostStageBar isAdmin={isAdmin} waitingText="等待房主开启下一轮…">
            {state.round < state.totalRounds && (
              <Button variant="secondary" size="sm" onClick={() => void onAction('finish-game')}>
                提前结算
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => void onAction('next-round')}>
              {state.round >= state.totalRounds ? '查看终局榜单' : '下一轮'}
            </Button>
          </HostStageBar>
        </section>
      )}

      {state.stage === 'finished' && (
        <PodiumLeaderboard
          title="谁说的 · 终局命中榜"
          subtitle="原始自由文本不写入公开战报，仅保留统计成绩"
          entries={ranked.map((pid) => {
            const p = playerMap.get(pid);
            const st = state.stats[pid];
            const hitRate =
              st && st.guessesTotal > 0
                ? Math.round((st.guessesCorrect / st.guessesTotal) * 100)
                : 0;
            return {
              id: pid,
              userId: p?.userId,
              name: p?.name ?? '离席玩家',
              avatar: p?.avatar ?? '🦊',
              scoreLabel: `${state.scores[pid] ?? 0} 分`,
              meta: `作答 ${st?.answersWritten ?? 0} 条 · 命中率 ${hitRate}%${(st?.likesReceived ?? 0) > 0 ? ` · 获赞 ${st?.likesReceived}` : ''}`,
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
