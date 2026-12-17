import type { SecretMissionsClientState, TabooHeadClientState } from '@xigames/games';
import { Heart, Shield, Sparkles } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { Badge } from '../../components/ui';
import {
  buildPlayerMap,
  ScreenBanner,
  ScreenLeaderboard,
  ScreenPrivacyNotice,
  ScreenStageCard
} from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

export function TabooHeadScreenView({
  state,
  players
}: PublicScreenGameProps<TabooHeadClientState>) {
  const pMap = buildPlayerMap(players);
  const recentEvents = [...state.events].slice(-5).reverse();

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge="害你在心口难开 · 防窥看板"
        title={state.stage === 'finished' ? '本局已结束，战绩揭晓' : '聊天设局诱导踩雷'}
        subtitle="公屏自动隐藏全部额头禁忌词与秘密狩猎任务，请放心投屏展示战况"
        endsAt={state.stage === 'playing' ? state.endsAt : null}
      />

      {state.stage !== 'finished' && (
        <ScreenPrivacyNotice
          title="防窥保护已开启"
          description="所有玩家的禁忌词仅在各自手机上反视角可见，大屏绝不展示任何未揭晓禁忌词"
        />
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ScreenStageCard glow>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-xl sm:text-2xl" style={{ color: 'var(--text-primary)' }}>
              全员状态看板
            </h3>
            <Badge tone="gold">
              <Shield className="h-3.5 w-3.5" />
              <span>{state.config.mode === 'classic' ? '生命值淘汰制' : '不淘汰积分畅玩'}</span>
            </Badge>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {state.playerOrder.map((pid) => {
              const p = pMap.get(pid);
              const slot = state.players[pid];
              if (!p || !slot) return null;
              return (
                <div
                  key={pid}
                  className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3"
                  style={{
                    borderColor: slot.eliminated ? 'var(--border-subtle)' : 'var(--border-glow)',
                    background: 'var(--bg-elevated)',
                    opacity: slot.eliminated ? 0.55 : 1
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      userId={p.userId}
                      avatar={p.avatar}
                      alt={p.name}
                      className="h-11 w-11 shrink-0 rounded-full text-2xl"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-lg" style={{ color: 'var(--text-primary)' }}>
                        {p.name}
                      </div>
                      <div className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                        抓现行 {slot.catchesCount} 次 · 踩雷 {slot.triggersCount} 次
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    {state.config.mode === 'classic' ? (
                      <div className="flex items-center justify-end gap-1">
                        {Array.from({ length: Math.max(0, slot.livesLeft) }).map((_, idx) => (
                          <Heart
                            key={idx}
                            className="h-4 w-4 fill-current"
                            style={{ color: 'var(--accent-danger)' }}
                          />
                        ))}
                        {slot.eliminated && <Badge tone="danger">已出局</Badge>}
                      </div>
                    ) : (
                      <div className="text-xl tabular-nums" style={{ color: 'var(--accent-gold)' }}>
                        {slot.score} 分
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </ScreenStageCard>

        <ScreenStageCard>
          <h3 className="mb-4 text-xl sm:text-2xl" style={{ color: 'var(--text-primary)' }}>
            现场战况播报
          </h3>
          {recentEvents.length === 0 ? (
            <p className="py-10 text-center text-base" style={{ color: 'var(--text-muted)' }}>
              大家聊起来，等待第一位踩雷选手出现...
            </p>
          ) : (
            <ul className="space-y-2.5">
              {recentEvents.map((ev) => {
                const targetName = pMap.get(ev.targetPlayerId)?.name ?? '玩家';
                const actorName = pMap.get(ev.actorPlayerId)?.name ?? '玩家';
                const text =
                  ev.type === 'trigger'
                    ? `${actorName} 抓到 ${targetName} 踩雷${ev.eliminated ? '（已出局）' : ''}`
                    : ev.type === 'replace'
                      ? `${targetName} 已更换新的禁忌词`
                      : `对 ${targetName} 的抓现行指认未通过`;
                return (
                  <li
                    key={ev.id}
                    className="rounded-2xl border px-4 py-3 text-sm sm:text-base"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    {text}
                  </li>
                );
              })}
            </ul>
          )}
        </ScreenStageCard>
      </div>
    </div>
  );
}

export function SecretMissionsScreenView({
  state,
  players
}: PublicScreenGameProps<SecretMissionsClientState>) {
  const pMap = buildPlayerMap(players);
  const recentHistory = [...state.history].slice(-5).reverse();

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge="秘密任务 · 防窥看板"
        title={state.stage === 'finished' ? '暗线特工结算榜' : '饭局暗流涌动中'}
        subtitle="所有个人秘密任务均在公屏隐藏，仅同步公开申报、识破裁定与积分"
        endsAt={state.stage !== 'finished' ? state.endsAt : null}
      />

      {state.stage !== 'finished' && (
        <ScreenPrivacyNotice
          title="任务内容已隐藏"
          description="边吃边聊自然完成手上的私密任务，公屏仅在发起公开申报或识破裁定时同步播报"
        />
      )}

      {state.activeClaim && (
        <ScreenStageCard glow>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <Badge tone="primary" className="text-sm">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {state.activeClaim.kind === 'complete'
                    ? '正在裁定：任务完成申报'
                    : '正在裁定：抓包识破'}
                </span>
              </Badge>
              <div className="text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
                {pMap.get(state.activeClaim.initiatorId)?.name ?? '玩家'} 发起裁定
                {state.activeClaim.targetPlayerId !== state.activeClaim.initiatorId
                  ? ` → 指认 ${pMap.get(state.activeClaim.targetPlayerId)?.name ?? '玩家'}`
                  : ''}
              </div>
              {state.activeClaim.revealedMission && (
                <div className="text-lg" style={{ color: 'var(--accent-gold)' }}>
                  公开核对任务：{state.activeClaim.revealedMission.title}
                </div>
              )}
              {state.activeClaim.guessText && (
                <div className="text-lg" style={{ color: 'var(--accent-gold)' }}>
                  识破猜测：{state.activeClaim.guessText}
                </div>
              )}
            </div>
            <div className="flex gap-4 text-center tabular-nums">
              <div
                className="rounded-2xl border px-5 py-3"
                style={{ borderColor: 'var(--accent-success)', background: 'var(--bg-elevated)' }}
              >
                <div className="text-3xl" style={{ color: 'var(--accent-success)' }}>
                  {state.activeClaim.approveCount}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  赞成（需 {state.activeClaim.majorityNeeded}）
                </div>
              </div>
              <div
                className="rounded-2xl border px-5 py-3"
                style={{ borderColor: 'var(--accent-danger)', background: 'var(--bg-elevated)' }}
              >
                <div className="text-3xl" style={{ color: 'var(--accent-danger)' }}>
                  {state.activeClaim.rejectCount}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  否决
                </div>
              </div>
            </div>
          </div>
        </ScreenStageCard>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <ScreenLeaderboard
          title="特工积分榜"
          players={players}
          entries={state.seatOrder.map((pid) => ({
            playerId: pid,
            score: state.scores[pid] ?? 0,
            meta: `完成 ${state.completedCount[pid] ?? 0} · 识破 ${state.spottedCount[pid] ?? 0}`
          }))}
        />

        <ScreenStageCard>
          <h3 className="mb-4 text-xl sm:text-2xl" style={{ color: 'var(--text-primary)' }}>
            最新裁定播报
          </h3>
          {recentHistory.length === 0 ? (
            <p className="py-10 text-center text-base" style={{ color: 'var(--text-muted)' }}>
              暂无公开裁定，暗战进行中...
            </p>
          ) : (
            <ul className="space-y-2.5">
              {recentHistory.map((item) => (
                <li
                  key={item.claimId}
                  className="rounded-2xl border px-4 py-3 text-sm sm:text-base"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <div>
                    {item.kind === 'complete' ? '完成申报' : '识破指认'} ·{' '}
                    {item.outcome === 'approved' ? '裁定通过' : '已被否决'}
                  </div>
                  <div className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                    {item.missionTitle}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ScreenStageCard>
      </div>
    </div>
  );
}
