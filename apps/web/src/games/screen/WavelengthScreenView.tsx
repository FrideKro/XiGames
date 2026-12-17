import type { WavelengthClientState } from '@xigames/games';
import { Radio, Sparkles } from 'lucide-react';
import { Badge } from '../../components/ui';
import { WavelengthDial, type WavelengthDialMarker } from '../wavelength/WavelengthDial';
import {
  buildPlayerMap,
  ScreenBanner,
  ScreenLeaderboard,
  ScreenProgressPills,
  ScreenStageCard
} from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

export function WavelengthScreenView({
  state,
  players
}: PublicScreenGameProps<WavelengthClientState>) {
  const pMap = buildPlayerMap(players);
  const psychic = pMap.get(state.psychicId);
  const showReveal = state.stage === 'reveal' || state.stage === 'finished';

  // 全桌三观模式专属公屏视图
  if (state.table) {
    const latestRound = state.table.history[state.table.history.length - 1];
    return (
      <div className="space-y-5">
        <ScreenBanner
          badge={`波长 · 全桌三观 · 第 ${state.currentRound} / ${state.totalRounds} 轮`}
          title={`${state.currentSpectrum.left}  ←→  ${state.currentSpectrum.right}`}
          subtitle={
            state.stage === 'guessing'
              ? '全员秘密拨动自己的真实刻度，结束后大屏揭晓全桌分布与离群吐槽'
              : '全桌刻度分布已揭晓'
          }
          endsAt={state.stage === 'guessing' ? state.phaseEndsAt : null}
        />

        {state.stage === 'guessing' ? (
          <ScreenStageCard glow>
            <ScreenProgressPills
              players={players}
              doneIds={state.lockedPlayerIds}
              label="刻度提交进度"
            />
          </ScreenStageCard>
        ) : latestRound ? (
          <ScreenStageCard glow className="space-y-5">
            <div className="flex items-center justify-between text-lg sm:text-2xl">
              <span style={{ color: 'var(--accent-primary)' }}>
                0 · {latestRound.spectrum.left}
              </span>
              <Badge tone="gold" className="px-4 py-1.5 text-base">
                中位数：{latestRound.median ?? '—'}
              </Badge>
              <span style={{ color: 'var(--accent-gold)' }}>
                {latestRound.spectrum.right} · 100
              </span>
            </div>
            <div className="space-y-3">
              {[...new Set(latestRound.values)].map((val) => {
                const names = latestRound.authors
                  .filter((a) => a.value === val)
                  .map((a) => pMap.get(a.playerId)?.name ?? '玩家');
                return (
                  <div key={val} className="space-y-1">
                    <div className="flex items-center gap-4">
                      <div
                        className="relative h-3 flex-1 rounded-full"
                        style={{ background: 'var(--bg-elevated)' }}
                      >
                        <span
                          className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/50"
                          style={{ left: `${val}%`, background: 'var(--accent-gold)' }}
                        />
                      </div>
                      <span
                        className="w-20 text-right text-xl tabular-nums"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {val}
                      </span>
                    </div>
                    {names.length > 0 && (
                      <div
                        className="text-right text-sm"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {names.join('、')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {latestRound.outliers.length > 0 && (
              <div className="text-base sm:text-lg" style={{ color: 'var(--accent-gold)' }}>
                最离群选手：{latestRound.outliers.join('、')}
              </div>
            )}
          </ScreenStageCard>
        ) : null}
      </div>
    );
  }

  const markers: WavelengthDialMarker[] =
    showReveal && state.lastRoundSummary
      ? state.lastRoundSummary.guesses.map((g) => {
          const p = pMap.get(g.playerId);
          return {
            playerId: g.playerId,
            userId: p?.userId,
            name: p?.name ?? '玩家',
            avatar: p?.avatar ?? '🦊',
            value: g.value,
            score: g.score
          };
        })
      : [];

  const guessers = players.filter((p) => p.id !== state.psychicId);

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`波长 · 第 ${state.currentRound} / ${state.totalRounds} 轮`}
        title={
          state.stage === 'clue'
            ? `等待心灵感应者 ${psychic?.name ?? ''} 给出线索...`
            : state.stage === 'guessing'
              ? `线索：「${state.clue}」`
              : state.stage === 'reveal'
                ? `靶心揭晓 · 目标刻度 ${state.lastRoundSummary?.targetValue ?? state.targetValue ?? ''}`
                : '波长全剧终 · 默契总榜'
        }
        subtitle={`两极光谱：${state.currentSpectrum.left}  ←→  ${state.currentSpectrum.right}`}
        endsAt={state.stage === 'guessing' ? state.phaseEndsAt : null}
      />

      {state.stage === 'finished' ? (
        <ScreenLeaderboard
          title="灵魂同频总榜"
          players={players}
          entries={state.playerOrder.map((pid) => ({
            playerId: pid,
            score: state.scores[pid] ?? 0
          }))}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.85fr)]">
          <ScreenStageCard glow className="flex flex-col items-center justify-center">
            {state.clue && (
              <div
                className="mb-3 flex items-center gap-2 rounded-full border px-5 py-2 text-xl sm:text-2xl"
                style={{
                  borderColor: 'var(--accent-gold)',
                  background: 'color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated))',
                  color: 'var(--text-primary)'
                }}
              >
                <Radio className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
                <span>
                  {psychic?.name ?? '出题人'} 的线索：「{state.clue}」
                </span>
              </div>
            )}
            <div className="w-full max-w-2xl">
              <WavelengthDial
                spectrum={state.currentSpectrum}
                targetValue={
                  showReveal ? (state.lastRoundSummary?.targetValue ?? state.targetValue) : null
                }
                showTarget={showReveal}
                markers={markers}
              />
            </div>
          </ScreenStageCard>

          <div className="space-y-4">
            {state.stage === 'guessing' ? (
              <ScreenStageCard>
                <ScreenProgressPills
                  players={guessers}
                  doneIds={state.lockedPlayerIds}
                  label="对波锁定进度"
                />
              </ScreenStageCard>
            ) : state.stage === 'reveal' && state.lastRoundSummary ? (
              <ScreenStageCard>
                <div
                  className="mb-3 flex items-center gap-2 text-xl"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Sparkles className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
                  <span>本轮得分明细</span>
                </div>
                <div className="space-y-2.5">
                  {state.lastRoundSummary.guesses.map((g) => {
                    const p = pMap.get(g.playerId);
                    return (
                      <div
                        key={g.playerId}
                        className="flex items-center justify-between rounded-2xl border px-4 py-2.5"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)'
                        }}
                      >
                        <span className="text-base" style={{ color: 'var(--text-primary)' }}>
                          {p?.name ?? '玩家'}（猜 {g.value}）
                        </span>
                        <Badge tone={g.score >= 3 ? 'gold' : g.score > 0 ? 'success' : 'neutral'}>
                          +{g.score} 分
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              </ScreenStageCard>
            ) : (
              <ScreenStageCard className="py-10 text-center">
                <p className="text-lg" style={{ color: 'var(--text-secondary)' }}>
                  {psychic?.name ?? '心灵感应者'} 正在手机上查看隐藏靶心并构思脑洞线索...
                </p>
              </ScreenStageCard>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
