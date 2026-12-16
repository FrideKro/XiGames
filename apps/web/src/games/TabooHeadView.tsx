import type { TabooHeadClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Gavel,
  Heart,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  XCircle
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CountdownBadge } from '../components/CountdownBadge';
import { SecretCard } from '../components/SecretCard';
import { UserAvatar } from '../components/UserAvatar';

interface TabooHeadViewProps {
  state: TabooHeadClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => void;
  onRestart: () => void;
}

const CONFIRM_RULE_LABELS: Record<TabooHeadClientState['config']['confirmRule'], string> = {
  majority: '多数确认',
  two: '双人确认',
  host: '仅房主裁定'
};

function cardLabel(card: { trap?: string; kind: string }) {
  if (card.trap) return '连环陷阱';
  return card.kind === 'action' ? '禁忌动作' : '禁忌词';
}

function RescuePanel({
  rescue,
  isTarget,
  targetName,
  judgeName,
  condition,
  onAction
}: {
  rescue: NonNullable<TabooHeadClientState['pendingRescue']>;
  isTarget: boolean;
  targetName: string;
  judgeName: string;
  condition?: string;
  onAction: (type: string, payload: Record<string, unknown>) => void;
}) {
  const { deadline, submitted, canJudge, id } = rescue;
  const [expired, setExpired] = useState(() => Date.now() >= deadline);
  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deadline]);
  const guessing = isTarget && !submitted;
  const judging = !isTarget && submitted && canJudge;
  const respond = (positive: boolean) => {
    if (Date.now() >= deadline) return;
    if (judging) onAction('rescue-judge', { accusationId: id, correct: positive });
    else if (guessing) onAction(positive ? 'rescue-guess' : 'rescue-pass', { accusationId: id });
  };

  return (
    <section className="cyber-card-glow space-y-3 rounded-3xl p-4 text-sm xs:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base">反猜自救 · {isTarget ? '你' : targetName}已踩雷</h2>
        <CountdownBadge endsAt={deadline} />
      </div>
      <p>口述和裁定共用 30 秒，超时算未猜中</p>
      {expired ? (
        <p>时间到，等待结算</p>
      ) : (
        <>
          {guessing ? (
            <p>先说出你猜的完整禁忌，再提交。只有一次机会，猜中免罚并换卡</p>
          ) : judging ? (
            <p>请核对口述答案，意思相同就算猜中{condition && `。禁忌：${condition}`}</p>
          ) : (
            <p>{submitted ? `已提交，等待${judgeName}裁定` : `等待${targetName}口述并提交`}</p>
          )}
          {(guessing || judging) && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 flex-1 rounded-xl px-3"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                onClick={() => respond(true)}
              >
                {guessing ? '已口述，提交反猜' : '判定猜中'}
              </button>
              <button
                type="button"
                className="min-h-11 rounded-xl border px-4"
                style={{ borderColor: 'var(--border-subtle)' }}
                onClick={() => respond(false)}
              >
                {guessing ? '放弃自救' : '判定未猜中'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function TabooHeadView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction: sendAction,
  onRestart
}: TabooHeadViewProps) {
  const [privacyShield, setPrivacyShield] = useState(false);
  const [confessKey, setConfessKey] = useState<string | null>(null);
  const [endKey, setEndKey] = useState<string | null>(null);
  const matchKey = state.matchId ?? String(state.startedAt);
  const confirmEndGame = endKey === matchKey;
  const onAction = (type: string, payload?: Record<string, unknown>) =>
    sendAction(type, { ...payload, matchId: state.matchId });

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getName = (id: string) => playerMap.get(id)?.name ?? '玩家';
  const getAvatar = (id: string) => playerMap.get(id)?.avatar ?? '🎭';
  const getUserId = (id: string) => playerMap.get(id)?.userId;

  const mySlot = state.mySlot;
  const otherPlayerIds = state.playerOrder.filter((id) => id !== selfPlayerId);
  const aliveCount = state.playerOrder.filter((id) => !state.players[id]?.eliminated).length;
  const rescue = state.pendingRescue;
  const activeAcc = rescue ? null : state.activeAccusation;
  const points = state.config.mode === 'points';
  const currentKey = `${matchKey}-${mySlot.cardVersion}-${activeAcc?.id ?? ''}`;
  const confirmSelfConfess = confessKey === currentKey;
  const confess = () => {
    setConfessKey(confirmSelfConfess ? null : currentKey);
    if (confirmSelfConfess) onAction('self-confess', { cardVersion: mySlot.cardVersion });
  };

  if (state.stage === 'finished') {
    const rankedIds = [...state.playerOrder].sort((a, b) => {
      const sa = state.players[a];
      const sb = state.players[b];
      if (!sa || !sb) return 0;
      if (sa.score !== sb.score) return sb.score - sa.score;
      if (sa.eliminated !== sb.eliminated) return sa.eliminated ? 1 : -1;
      return (sb.eliminatedOrder ?? 999) - (sa.eliminatedOrder ?? 999);
    });

    return (
      <div className="space-y-4 [overflow-wrap:anywhere]">
        <section className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 xs:p-5 sm:p-6">
          <div className="tavern-wood-dock mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3.5">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5" style={{ color: '#fbbf24' }} />
              <h2 className="text-lg" style={{ color: 'var(--text-on-wood)' }}>
                全员禁忌大揭晓
              </h2>
            </div>
            <span
              className="rounded-full border px-3 py-0.5 text-xs"
              style={{
                borderColor: 'var(--border-wood)',
                color: 'var(--text-on-wood-muted)'
              }}
            >
              {state.origin === 'ai' ? 'AI 定制词库' : '精选词库'}
            </span>
          </div>

          {points && (
            <div className="mt-2 text-sm">
              积分畅玩 · {state.winnerIds.length > 1 ? '并列第一' : '第一名'}：
              {state.winnerIds.map(getName).join('、')} · 累计 {state.eventCount}{' '}
              条战况（每人展示最近 40 次踩雷）
            </div>
          )}
          {state.winReason && (
            <div
              className="mb-4 rounded-2xl border px-3.5 py-2.5 text-sm"
              style={{
                borderColor: 'color-mix(in srgb, var(--accent-gold) 40%, var(--border-subtle))',
                background: 'color-mix(in srgb, var(--accent-gold) 10%, transparent)',
                color: 'var(--text-primary)'
              }}
            >
              {state.winReason}
            </div>
          )}

          {state.titles.length > 0 && (
            <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {state.titles.map((award) => (
                <div
                  key={`${award.title}-${award.playerId}`}
                  className="rounded-2xl border p-3"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <div
                    className="flex items-center gap-1.5 text-xs"
                    style={{ color: 'var(--accent-gold)' }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{award.title}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-base">
                    <UserAvatar
                      avatar={getAvatar(award.playerId)}
                      userId={getUserId(award.playerId)}
                      alt={getName(award.playerId)}
                      inline
                      className="h-5 w-5 rounded-full text-xs"
                    />
                    <span className="truncate">{getName(award.playerId)}</span>
                  </div>
                  <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {award.description}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {rankedIds.map((id, idx) => {
              const slot = state.players[id];
              if (!slot) return null;
              const isWinner = state.winnerIds.includes(id);
              const isMe = id === selfPlayerId;
              const allCards = [
                ...slot.triggeredCards.map((t) => ({
                  card: t.card,
                  triggered: true
                })),
                ...(slot.currentCard ? [{ card: slot.currentCard, triggered: false }] : [])
              ];

              return (
                <div
                  key={id}
                  className="rounded-2xl border p-3.5"
                  style={{
                    borderColor: isWinner
                      ? 'color-mix(in srgb, var(--accent-gold) 55%, var(--border-subtle))'
                      : 'var(--border-subtle)',
                    background: isWinner
                      ? 'color-mix(in srgb, var(--accent-gold) 8%, var(--bg-elevated))'
                      : 'var(--bg-elevated)'
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs"
                        style={{
                          background: isWinner ? 'var(--accent-gold)' : 'var(--bg-input)',
                          color: isWinner ? 'var(--text-inverse)' : 'var(--text-muted)'
                        }}
                      >
                        {points
                          ? rankedIds.findIndex(
                              (other) => state.players[other]?.score === slot.score
                            ) + 1
                          : idx + 1}
                      </span>
                      <UserAvatar
                        avatar={getAvatar(id)}
                        userId={getUserId(id)}
                        alt={getName(id)}
                        inline
                        className="h-7 w-7 rounded-lg text-base"
                      />
                      <span className="text-base">
                        {getName(id)}
                        {isMe ? '（我）' : ''}
                      </span>
                      {!points && !slot.eliminated && (
                        <span
                          className="rounded-full px-2 py-0.5 text-xs"
                          style={{
                            background:
                              'color-mix(in srgb, var(--accent-success) 16%, transparent)',
                            color: 'var(--accent-success)'
                          }}
                        >
                          幸存
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <span style={{ color: 'var(--text-muted)' }}>
                        抓现行 {slot.catchesCount} 次{points && ` · 踩雷 ${slot.triggersCount} 次`}
                      </span>
                      <span
                        className="font-mono text-base"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        {slot.score} 分
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {allCards.map((entry, cardIdx) => (
                      <div
                        key={`${entry.card.id}-${cardIdx}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs"
                        style={{
                          borderColor: entry.triggered
                            ? 'color-mix(in srgb, var(--accent-danger) 45%, var(--border-subtle))'
                            : 'var(--border-subtle)',
                          background: 'var(--bg-input)'
                        }}
                      >
                        <span
                          style={{
                            color:
                              entry.card.kind === 'action'
                                ? 'var(--accent-gold)'
                                : 'var(--accent-primary)'
                          }}
                        >
                          [{cardLabel(entry.card)}]
                        </span>
                        <span>{entry.card.content}</span>
                        {entry.triggered && (
                          <span style={{ color: 'var(--accent-danger)' }}>· 已触发</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {isAdmin && (
            <div className="mt-4">
              <button
                type="button"
                onClick={onRestart}
                className="btn-tavern btn-tavern-primary shimmer-surface min-h-12 w-full rounded-2xl text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                <span>换一组新禁忌词再来一局</span>
              </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  const targetId = state.myTargetId;
  const target =
    state.config.hunting && !mySlot.eliminated && targetId && otherPlayerIds.includes(targetId)
      ? state.players[targetId]
      : null;
  // 全员刷新时即使目标没变，也要收起正在长按的任务卡
  const taskKey = target
    ? [matchKey, targetId, ...state.playerOrder.map((id) => state.players[id]?.cardVersion)].join(
        ':'
      )
    : null;

  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      {rescue && (
        <RescuePanel
          key={`${matchKey}-${rescue.id}-${rescue.deadline}`}
          rescue={rescue}
          isTarget={rescue.targetPlayerId === selfPlayerId}
          targetName={getName(rescue.targetPlayerId)}
          judgeName={playerMap.get(rescue.targetPlayerId)?.isAdmin ? '其他玩家' : '房主'}
          condition={
            !privacyShield && rescue.targetPlayerId !== selfPlayerId
              ? state.players[rescue.targetPlayerId]?.currentCard?.content
              : undefined
          }
          onAction={onAction}
        />
      )}

      {/* 顶部：我的额头密封卡 + 防偷看控制 */}
      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-base">我的额头禁忌卡</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full border px-2.5 py-0.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              {CONFIRM_RULE_LABELS[state.config.confirmRule]} ·{' '}
              {points ? '积分畅玩' : `存活 ${aliveCount}/${state.playerOrder.length}`}
            </span>
            <button
              type="button"
              onClick={() => setPrivacyShield((v) => !v)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition active:scale-95"
              style={{
                borderColor: privacyShield ? 'var(--accent-gold)' : 'var(--border-subtle)',
                background: privacyShield
                  ? 'color-mix(in srgb, var(--accent-gold) 15%, transparent)'
                  : 'var(--bg-elevated)',
                color: privacyShield ? 'var(--accent-gold)' : 'var(--text-muted)'
              }}
            >
              {privacyShield ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{privacyShield ? '已开启防偷看遮屏' : '遮住他人词板'}</span>
            </button>
          </div>
        </div>

        {state.config.traps && <p className="mt-3 text-sm">连环陷阱须满足卡面完整条件才能抓现行</p>}
        {state.config.rescue && !rescue && (
          <p className="mt-3 text-sm">被抓后可反猜一次，猜中免罚换卡。自首不能反猜</p>
        )}
        {points && (
          <div className="mt-3 space-y-1 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {state.endsAt != null ? (
                <>
                  <CountdownBadge endsAt={state.endsAt} />
                  到时结算，未决指认{state.config.rescue && '和反猜'}取消
                </>
              ) : (
                '不限时，房主可随时结算'
              )}
            </div>
            <p>抓中 +2 分，踩雷 −1 分并换卡，自首只扣本人分。不淘汰，最高分可并列</p>
          </div>
        )}
        <div
          className="mt-3 flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
          style={{
            borderColor: mySlot.eliminated
              ? 'color-mix(in srgb, var(--accent-danger) 45%, var(--border-subtle))'
              : 'color-mix(in srgb, var(--accent-primary) 35%, var(--border-subtle))',
            background: 'var(--bg-elevated)'
          }}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-base">
                {mySlot.eliminated
                  ? '你已踩雷出局，当前处于观战见证状态'
                  : '？？？ 未知禁忌（仅其他玩家可见）'}
              </span>
            </div>
            <div
              className="flex flex-wrap items-center gap-3 text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              {points ? (
                <span>踩雷：{mySlot.triggersCount} 次</span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  {Array.from({ length: state.config.lives }).map((_, idx) => (
                    <Heart
                      key={idx}
                      className="h-3.5 w-3.5"
                      style={{
                        color:
                          idx < mySlot.livesLeft ? 'var(--accent-danger)' : 'var(--border-subtle)',
                        fill: idx < mySlot.livesLeft ? 'var(--accent-danger)' : 'transparent'
                      }}
                    />
                  ))}
                  <span className="ml-0.5">
                    剩余生命 {mySlot.livesLeft}/{state.config.lives}
                  </span>
                </span>
              )}
              <span>当前积分：{mySlot.score}</span>
              <span>抓现行：{mySlot.catchesCount} 次</span>
            </div>
          </div>

          {!mySlot.eliminated && !activeAcc && !rescue && (
            <button
              type="button"
              onClick={confess}
              onBlur={() => setConfessKey(null)}
              className="min-h-10 shrink-0 rounded-xl border px-3.5 py-2 text-xs transition active:scale-95"
              style={{
                borderColor: confirmSelfConfess ? 'var(--accent-danger)' : 'var(--border-subtle)',
                background: confirmSelfConfess ? 'var(--accent-danger)' : 'var(--bg-input)',
                color: confirmSelfConfess ? 'var(--text-on-danger)' : 'var(--text-primary)'
              }}
            >
              {confirmSelfConfess ? '再次点击确认自首' : '我认了（自首踩雷）'}
            </button>
          )}
        </div>

        {mySlot.triggeredCards.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>我已触发揭晓的禁忌：</span>
            {mySlot.triggeredCards.map((item, idx) => (
              <span
                key={`${item.card.id}-${idx}`}
                className="rounded-lg border px-2 py-0.5"
                style={{
                  borderColor: 'color-mix(in srgb, var(--accent-danger) 40%, var(--border-subtle))',
                  background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)',
                  color: 'var(--accent-danger)'
                }}
              >
                {item.card.content}
              </span>
            ))}
          </div>
        )}
      </section>

      {!privacyShield && targetId && target?.currentCard && !target.eliminated && (
        <SecretCard
          key={taskKey}
          title="我的秘密狩猎任务"
          secretText={`目标：${getName(targetId)}`}
          secretSubtitle={`${cardLabel(target.currentCard)}：${target.currentCard.content} · 亲自抓中${state.config.rescue ? '且对方未自救成功' : ''}额外 +2 分`}
          subtitle="长按查看目标，也可抓其他人。有人踩雷或换卡后，全员任务刷新"
        />
      )}

      {/* 实时抓现行判定横幅 */}
      {activeAcc && (
        <section
          className="cyber-card rounded-3xl border p-4 xs:p-5"
          style={{
            borderColor: 'var(--accent-gold)',
            background: 'color-mix(in srgb, var(--accent-gold) 8%, var(--bg-card))'
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
              <div>
                <div className="text-base">
                  {getName(activeAcc.accuserPlayerId)} 指认 {getName(activeAcc.targetPlayerId)}{' '}
                  触犯了禁忌！
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {state.config.confirmRule === 'host'
                    ? '等待房主直接裁定或本人自首'
                    : `确认进度：${activeAcc.approvalsCount}/${activeAcc.requiredApprovals} 票赞成（反对 ${activeAcc.rejectsCount} 票）`}
                </div>
              </div>
            </div>

            {activeAcc.canCancel && (
              <button
                type="button"
                onClick={() => onAction('cancel-accusation', { accusationId: activeAcc.id })}
                className="min-h-8 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                撤回指认
              </button>
            )}
          </div>

          {!privacyShield &&
            activeAcc.targetPlayerId !== selfPlayerId &&
            state.players[activeAcc.targetPlayerId]?.currentCard && (
              <div
                className="mt-3 rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                待核对禁忌：
                <span className="ml-1" style={{ color: 'var(--accent-primary)' }}>
                  {state.players[activeAcc.targetPlayerId]!.currentCard!.content}
                </span>
              </div>
            )}

          <div className="mt-3 flex flex-wrap gap-2">
            {activeAcc.canSelfConfess && (
              <button
                type="button"
                onClick={confess}
                onBlur={() => setConfessKey(null)}
                className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm transition active:scale-95"
                style={{
                  background: 'var(--accent-danger)',
                  color: 'var(--text-on-danger)'
                }}
              >
                <Flame className="h-4 w-4" />
                <span>{confirmSelfConfess ? '再次点击确认自首' : '我认了，确实踩雷！'}</span>
              </button>
            )}

            {activeAcc.canVote && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onAction('vote-accusation', { accusationId: activeAcc.id, vote: 'approve' })
                  }
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm transition active:scale-95"
                  style={{
                    borderColor:
                      activeAcc.myVote === 'approve'
                        ? 'var(--accent-primary)'
                        : 'var(--border-subtle)',
                    background:
                      activeAcc.myVote === 'approve'
                        ? 'var(--accent-primary)'
                        : 'var(--bg-elevated)',
                    color:
                      activeAcc.myVote === 'approve' ? 'var(--text-inverse)' : 'var(--text-primary)'
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>确认踩雷</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAction('vote-accusation', { accusationId: activeAcc.id, vote: 'reject' })
                  }
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm transition active:scale-95"
                  style={{
                    borderColor:
                      activeAcc.myVote === 'reject'
                        ? 'var(--accent-danger)'
                        : 'var(--border-subtle)',
                    background:
                      activeAcc.myVote === 'reject'
                        ? 'color-mix(in srgb, var(--accent-danger) 18%, transparent)'
                        : 'var(--bg-elevated)',
                    color:
                      activeAcc.myVote === 'reject' ? 'var(--accent-danger)' : 'var(--text-primary)'
                  }}
                >
                  <XCircle className="h-4 w-4" />
                  <span>没有触犯</span>
                </button>
              </>
            )}

            {isAdmin && (
              <div className="flex w-full gap-2 pt-1 sm:w-auto sm:pt-0">
                <button
                  type="button"
                  onClick={() =>
                    onAction('host-resolve-accusation', {
                      accusationId: activeAcc.id,
                      approve: true
                    })
                  }
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs transition active:scale-95"
                  style={{
                    borderColor: 'var(--accent-gold)',
                    background: 'color-mix(in srgb, var(--accent-gold) 15%, transparent)',
                    color: 'var(--accent-gold)'
                  }}
                >
                  <Gavel className="h-3.5 w-3.5" />
                  <span>房主判中</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAction('host-resolve-accusation', {
                      accusationId: activeAcc.id,
                      approve: false
                    })
                  }
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs transition active:scale-95"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-muted)'
                  }}
                >
                  <span>房主驳回</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 他人禁忌词墙 */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-base">其他玩家的禁忌（快去套路他们）</h3>
          {isAdmin && !rescue && (
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              房主可悄悄换词（余 {state.hostReplaceRemaining} 次）
            </span>
          )}
        </div>

        {privacyShield ? (
          <div
            className="cyber-card flex flex-col items-center justify-center gap-3 rounded-3xl border border-dashed px-4 py-10 text-center"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <EyeOff className="h-8 w-8" style={{ color: 'var(--accent-gold)' }} />
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              防偷看遮屏已开启，可放心将手机放在桌面
            </div>
            <button
              type="button"
              onClick={() => setPrivacyShield(false)}
              className="min-h-10 rounded-xl border px-4 py-2 text-xs transition active:scale-95"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              恢复显示他人禁忌词
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 fold:grid-cols-2 short-landscape:grid-cols-2">
            {otherPlayerIds.map((id) => {
              const slot = state.players[id];
              if (!slot) return null;
              const card = slot.currentCard;
              const isBeingAccused = activeAcc?.targetPlayerId === id;

              return (
                <div
                  key={id}
                  className="cyber-card flex flex-col justify-between gap-3 rounded-2xl border p-4"
                  style={{
                    borderColor: isBeingAccused
                      ? 'var(--accent-gold)'
                      : slot.eliminated
                        ? 'var(--border-subtle)'
                        : 'color-mix(in srgb, var(--accent-primary) 28%, var(--border-subtle))',
                    opacity: slot.eliminated ? 0.72 : 1
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <UserAvatar
                          avatar={getAvatar(id)}
                          userId={getUserId(id)}
                          alt={getName(id)}
                          inline
                          className="h-7 w-7 rounded-lg text-base"
                        />
                        <span className="truncate text-base">{getName(id)}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-xs">
                        {points ? (
                          <span>抓中 {slot.catchesCount} 次</span>
                        ) : !slot.eliminated ? (
                          <span className="inline-flex items-center gap-0.5">
                            {Array.from({ length: state.config.lives }).map((_, idx) => (
                              <Heart
                                key={idx}
                                className="h-3.5 w-3.5"
                                style={{
                                  color:
                                    idx < slot.livesLeft
                                      ? 'var(--accent-danger)'
                                      : 'var(--border-subtle)',
                                  fill:
                                    idx < slot.livesLeft ? 'var(--accent-danger)' : 'transparent'
                                }}
                              />
                            ))}
                          </span>
                        ) : (
                          <span
                            className="rounded-full px-2 py-0.5"
                            style={{
                              background:
                                'color-mix(in srgb, var(--accent-danger) 15%, transparent)',
                              color: 'var(--accent-danger)'
                            }}
                          >
                            已出局
                          </span>
                        )}
                        <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                          {slot.score}分
                        </span>
                      </div>
                    </div>

                    {card && !slot.eliminated ? (
                      <div
                        className="mt-3 rounded-2xl border p-3 text-center"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)'
                        }}
                      >
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-xs"
                          style={{
                            background:
                              card.kind === 'action'
                                ? 'color-mix(in srgb, var(--accent-gold) 15%, transparent)'
                                : 'color-mix(in srgb, var(--accent-primary) 15%, transparent)',
                            color:
                              card.kind === 'action'
                                ? 'var(--accent-gold)'
                                : 'var(--accent-primary)'
                          }}
                        >
                          {cardLabel(card)}
                        </span>
                        <div
                          className="mt-2 text-lg leading-snug"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {card.content}
                        </div>
                        {card.hint && (
                          <div className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                            诱导思路：{card.hint}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div
                        className="mt-3 rounded-2xl border px-3 py-2.5 text-xs"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-muted)'
                        }}
                      >
                        已触发禁忌：
                        {slot.triggeredCards.map((t) => t.card.content).join('、') || '暂无'}
                      </div>
                    )}
                  </div>

                  {!rescue && !slot.eliminated && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={
                          activeAcc
                            ? !isBeingAccused ||
                              !activeAcc.canVote ||
                              activeAcc.myVote === 'approve'
                            : state.config.hunting && mySlot.eliminated
                        }
                        onClick={() =>
                          isBeingAccused
                            ? onAction('vote-accusation', {
                                accusationId: activeAcc.id,
                                vote: 'approve'
                              })
                            : onAction('accuse', {
                                targetPlayerId: id,
                                cardVersion: slot.cardVersion
                              })
                        }
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm transition active:scale-95 disabled:opacity-40"
                        style={{
                          background: isBeingAccused
                            ? 'var(--accent-gold)'
                            : 'var(--accent-danger)',
                          color: isBeingAccused ? 'var(--text-inverse)' : 'var(--text-on-danger)'
                        }}
                      >
                        <Flame className="h-4 w-4" />
                        <span>{isBeingAccused ? '跟票抓现行' : '抓现行！'}</span>
                      </button>

                      {isAdmin && state.hostReplaceRemaining > 0 && (
                        <button
                          type="button"
                          title="悄悄为该玩家更换一张新禁忌卡"
                          onClick={() =>
                            onAction('replace-card', {
                              targetPlayerId: id,
                              cardVersion: slot.cardVersion
                            })
                          }
                          className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs transition active:scale-95"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            background: 'var(--bg-elevated)',
                            color: 'var(--text-muted)'
                          }}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>换词</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 战况动态与房主提前结算 */}
      {(state.events.length > 0 || isAdmin) && (
        <section className="cyber-card rounded-3xl p-4 space-y-3">
          {state.events.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                最新战况 · 累计 {state.eventCount} 条
              </div>
              {state.events.slice(0, 6).map((evt) => (
                <div key={evt.id} className="text-xs" style={{ color: 'var(--text-primary)' }}>
                  •{' '}
                  <span style={{ color: 'var(--accent-primary)' }}>
                    {getName(evt.targetPlayerId)}
                  </span>{' '}
                  {evt.message}
                </div>
              ))}
            </div>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                if (!confirmEndGame) {
                  setEndKey(matchKey);
                  return;
                }
                setEndKey(null);
                onAction('end-game');
              }}
              onBlur={() => setEndKey(null)}
              className="min-h-10 w-full rounded-xl border px-3 py-2 text-xs transition active:scale-98"
              style={{
                borderColor: confirmEndGame ? 'var(--accent-gold)' : 'var(--border-subtle)',
                background: confirmEndGame
                  ? 'color-mix(in srgb, var(--accent-gold) 15%, transparent)'
                  : 'var(--bg-elevated)',
                color: confirmEndGame ? 'var(--accent-gold)' : 'var(--text-muted)'
              }}
            >
              {confirmEndGame ? '再次点击确认立即结算并揭晓全员禁忌' : '房主提前结算本局'}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
