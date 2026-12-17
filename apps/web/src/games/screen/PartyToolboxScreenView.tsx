import type { PartyToolboxClientState } from '@xigames/games';
import { Bell, Trophy, Users, Vote } from 'lucide-react';
import { LuckyWheel, type LuckyWheelItem } from '../../components/LuckyWheel';
import { Badge } from '../../components/ui';
import { buildPlayerMap, ScreenBanner, ScreenStageCard } from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

export function PartyToolboxScreenView({
  state,
  players
}: PublicScreenGameProps<PartyToolboxClientState>) {
  const pMap = buildPlayerMap(players);
  const wheelItems: LuckyWheelItem[] =
    state.wheelMode === 'players'
      ? state.wheelPlayerIds.map((pid) => {
          const p = pMap.get(pid);
          return {
            id: pid,
            label: p?.name ?? '玩家',
            avatar: p?.avatar ?? '🦊',
            userId: p?.userId
          };
        })
      : state.customWheelItems.map((label, idx) => ({ id: `custom-${idx}`, label }));

  const sortedScores = [...state.scoreEntries].sort((a, b) => b.score - a.score);
  const activeDinnerEvent = state.dinnerEvent?.activeEvent ?? null;
  const activeTeams = state.grouping?.confirmed?.teams ?? state.grouping?.preview?.teams ?? [];

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge="聚会工具箱 · 桌游电视墙"
        title={
          state.vote && state.vote.status === 'voting'
            ? `匿名投票：${state.vote.question}`
            : activeDinnerEvent
              ? `饭局突发事件：${activeDinnerEvent.title}`
              : '同步转盘与实时桌面积分板'
        }
        subtitle={
          activeDinnerEvent
            ? activeDinnerEvent.description
            : state.wheelLastResult
              ? `最近转盘结果：${state.wheelLastResult.label}`
              : '支持转盘点名、匿名投票、快速分组与打牌麻将计分'
        }
        endsAt={
          state.vote?.status === 'voting'
            ? state.vote.endsAt
            : activeDinnerEvent
              ? activeDinnerEvent.endsAt
              : null
        }
      />

      {activeDinnerEvent && (
        <ScreenStageCard glow className="flex items-center gap-4 py-6">
          <Bell className="h-10 w-10 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          <div className="space-y-1">
            <Badge tone="gold" className="text-sm">
              饭局随机事件触发
            </Badge>
            <div className="text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
              {activeDinnerEvent.title} — {activeDinnerEvent.description}
            </div>
          </div>
        </ScreenStageCard>
      )}

      {state.vote && (
        <ScreenStageCard glow className="space-y-4">
          <div className="flex items-center justify-between">
            <span
              className="inline-flex items-center gap-2 text-xl"
              style={{ color: 'var(--text-primary)' }}
            >
              <Vote className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
              <span>{state.vote.question}</span>
            </span>
            <Badge tone="gold">
              {state.vote.status === 'voting'
                ? `已投 ${state.vote.votedCount} / ${state.vote.eligibleCount} 人`
                : '投票结果已揭晓'}
            </Badge>
          </div>
          {state.vote.result && (
            <div className="space-y-2.5">
              {state.vote.result.tallies.map((t) => {
                const name = pMap.get(t.playerId)?.name ?? '玩家';
                const pct =
                  state.vote!.result!.totalVotes > 0
                    ? Math.round((t.votes / state.vote!.result!.totalVotes) * 100)
                    : 0;
                return (
                  <div key={t.playerId} className="space-y-1">
                    <div className="flex justify-between text-lg">
                      <span style={{ color: 'var(--text-primary)' }}>{name}</span>
                      <span className="tabular-nums" style={{ color: 'var(--accent-gold)' }}>
                        {t.votes} 票（{pct}%）
                      </span>
                    </div>
                    <div
                      className="h-3 overflow-hidden rounded-full"
                      style={{ background: 'var(--bg-elevated)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(4, pct)}%`, background: 'var(--accent-gold)' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScreenStageCard>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* 左侧同步转盘 */}
        <ScreenStageCard className="flex flex-col items-center justify-center py-6 space-y-3">
          <div className="w-full max-w-sm">
            <LuckyWheel
              items={wheelItems}
              spinSeq={state.wheelSpinSeq}
              targetIndex={state.wheelLastResult?.targetIndex ?? null}
              canSpin={false}
              centerLabel="同步"
            />
          </div>
          {state.wheelLastResult && (
            <Badge tone="gold" className="px-4 py-1.5 text-lg">
              最新抽中：{state.wheelLastResult.label}
            </Badge>
          )}
        </ScreenStageCard>

        {/* 右侧大号桌面积分板 + 分组 */}
        <div className="space-y-5">
          <ScreenStageCard glow className="space-y-4">
            <div className="flex items-center justify-between">
              <span
                className="inline-flex items-center gap-2 text-xl"
                style={{ color: 'var(--text-primary)' }}
              >
                <Trophy className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
                <span>桌面积分榜</span>
              </span>
              <Badge tone="neutral">{sortedScores.length} 位成员</Badge>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {sortedScores.map((entry, idx) => (
                <div
                  key={entry.entryId}
                  className="flex items-center justify-between rounded-2xl border px-4 py-3"
                  style={{
                    borderColor: idx === 0 ? 'var(--accent-gold)' : 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div
                    className="flex items-center gap-2.5 text-lg"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span>{entry.avatar}</span>
                    <span className="truncate">{entry.name}</span>
                  </div>
                  <div
                    className="text-2xl tabular-nums"
                    style={{
                      color: entry.score >= 0 ? 'var(--accent-gold)' : 'var(--accent-danger)'
                    }}
                  >
                    {entry.score}
                  </div>
                </div>
              ))}
            </div>
          </ScreenStageCard>

          {activeTeams.length > 0 && (
            <ScreenStageCard className="space-y-3">
              <div
                className="flex items-center gap-2 text-lg"
                style={{ color: 'var(--text-primary)' }}
              >
                <Users className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
                <span>快速分组结果</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {activeTeams.map((team) => (
                  <div
                    key={team.id}
                    className="rounded-2xl border p-3"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="mb-1 text-base" style={{ color: 'var(--accent-gold)' }}>
                      {team.avatar} {team.name}
                    </div>
                    <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                      {team.playerIds.map((id) => pMap.get(id)?.name ?? '玩家').join('、')}
                    </div>
                  </div>
                ))}
              </div>
            </ScreenStageCard>
          )}
        </div>
      </div>
    </div>
  );
}
