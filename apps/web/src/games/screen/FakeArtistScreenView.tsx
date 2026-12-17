import type { FakeArtistClientState } from '@xigames/games';
import { Brush, Crown, Sparkles, Vote } from 'lucide-react';
import { renderArtworkStroke } from '../../components/FakeArtistArtwork';
import { Badge } from '../../components/ui';
import {
  buildPlayerMap,
  ScreenBanner,
  ScreenPlayerChip,
  ScreenProgressPills,
  ScreenStageCard
} from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

const STAGE_LABEL: Record<FakeArtistClientState['stage'], string> = {
  drawing: '荧光接力作画中',
  'suspect-stroke': '指认可疑笔迹',
  voting: '全员投票揪卧底',
  'fake-guess': '卧底终极反猜词',
  finished: '本局真相揭晓'
};

export function FakeArtistScreenView({
  state,
  players
}: PublicScreenGameProps<FakeArtistClientState>) {
  const pMap = buildPlayerMap(players);
  const currentDrawer = state.currentDrawerId ? pMap.get(state.currentDrawerId) : undefined;
  const isBlindMode = state.canvasStyle === 'simultaneous-blind';

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`卧底画画 · ${state.category || '聚会大类'}`}
        title={STAGE_LABEL[state.stage]}
        subtitle={
          state.stage === 'drawing'
            ? isBlindMode
              ? '全员同步盲画中，画完后一齐公开展览'
              : currentDrawer
                ? `第 ${state.currentRound} / ${state.totalRounds} 轮 · 当前画手：${currentDrawer.name}`
                : `第 ${state.currentRound} / ${state.totalRounds} 轮`
            : state.revealedSummary
              ? state.revealedSummary.winReason
              : '公屏隐藏真词，全桌一起围观破案'
        }
        endsAt={state.stage === 'drawing' ? state.turnEndsAt : null}
      />

      {state.stage === 'finished' && state.revealedSummary && (
        <ScreenStageCard glow>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <Badge
                tone={state.revealedSummary.winner === 'artists' ? 'success' : 'danger'}
                className="text-sm"
              >
                <Crown className="h-3.5 w-3.5" />
                <span>
                  {state.revealedSummary.winner === 'artists' ? '画师阵营获胜' : '卧底绝地翻盘'}
                </span>
              </Badge>
              <div className="text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
                真词：{state.revealedSummary.secretWord}
                {state.revealedSummary.fakeWord
                  ? ` · 卧底词：${state.revealedSummary.fakeWord}`
                  : '（白板卧底）'}
              </div>
              <div className="text-base sm:text-lg" style={{ color: 'var(--text-secondary)' }}>
                卧底是：{pMap.get(state.revealedSummary.fakePlayerId)?.name ?? '未知'}
                {state.revealedSummary.fakeGuess
                  ? ` · 反猜「${state.revealedSummary.fakeGuess.guess}」（${state.revealedSummary.fakeGuess.correct ? '猜中' : '未中'}）`
                  : ''}
              </div>
            </div>
            {state.revealedSummary.awards.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {state.revealedSummary.awards.map((award) => (
                  <Badge key={award.id} tone="gold" className="px-3 py-1.5 text-sm">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {award.title}：
                      {award.winnerPlayerId
                        ? (pMap.get(award.winnerPlayerId)?.name ?? '玩家')
                        : (award.artworkCode ?? '画作')}
                    </span>
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </ScreenStageCard>
      )}

      {isBlindMode && state.blindArtworks.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {state.blindArtworks.map((art) => (
            <ScreenStageCard key={art.id} className="p-4 sm:p-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-base" style={{ color: 'var(--text-primary)' }}>
                  {art.playerId ? (pMap.get(art.playerId)?.name ?? art.code) : `画作 ${art.code}`}
                </span>
                <Badge tone="neutral">{art.strokes.length} 笔</Badge>
              </div>
              <svg
                viewBox="0 0 1000 700"
                className="w-full rounded-2xl border"
                style={{
                  background: '#17110d',
                  borderColor: 'var(--border-subtle)'
                }}
              >
                {art.strokes.map((s, idx) =>
                  renderArtworkStroke(
                    {
                      id: `${art.id}-${idx}`,
                      round: 1,
                      turnIndex: idx,
                      playerId: art.playerId ?? '',
                      color: s.color,
                      width: s.width,
                      points: s.points
                    },
                    false
                  )
                )}
              </svg>
            </ScreenStageCard>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.75fr)]">
          {/* 中央共享画布 */}
          <ScreenStageCard glow className="flex flex-col justify-center p-4 sm:p-5">
            {isBlindMode && state.stage === 'drawing' ? (
              <div className="py-12">
                <ScreenProgressPills
                  players={players}
                  doneIds={state.blindSubmittedPlayerIds}
                  label="同步盲画提交进度"
                />
              </div>
            ) : (
              <svg
                viewBox="0 0 1000 700"
                className="w-full max-h-[62vh] rounded-2xl border"
                style={{
                  background: '#17110d',
                  borderColor: 'var(--border-glow)'
                }}
              >
                {state.strokes.map((stroke) => renderArtworkStroke(stroke, false))}
              </svg>
            )}
          </ScreenStageCard>

          {/* 右侧画手色卡 / 投票进度 */}
          <div className="space-y-4">
            <ScreenStageCard className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <span
                  className="inline-flex items-center gap-2 text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Brush className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
                  <span>画手顺位与色卡</span>
                </span>
                <Badge tone="neutral">{state.strokes.length} 笔</Badge>
              </div>
              <div className="space-y-2.5">
                {state.roundTurnOrder.map((pid) => {
                  const p = pMap.get(pid);
                  const color = state.playerColors[pid];
                  const isCurrent = state.stage === 'drawing' && state.currentDrawerId === pid;
                  return (
                    <ScreenPlayerChip
                      key={pid}
                      player={p}
                      highlight={isCurrent}
                      accentColor={isCurrent ? (color?.hex ?? undefined) : undefined}
                      subtitle={
                        isCurrent
                          ? '正在执笔作画...'
                          : state.isAnonymousHidden
                            ? '匿名笔迹模式'
                            : color?.name
                      }
                      badge={
                        !state.isAnonymousHidden && color ? (
                          <span
                            className="h-5 w-5 shrink-0 rounded-full border border-white/30"
                            style={{ background: color.hex }}
                          />
                        ) : null
                      }
                    />
                  );
                })}
              </div>
            </ScreenStageCard>

            {(state.stage === 'voting' || state.stage === 'suspect-stroke') && (
              <ScreenStageCard className="p-5">
                <div
                  className="mb-2 flex items-center gap-2 text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Vote className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
                  <span>
                    {state.stage === 'voting'
                      ? `已投票 ${state.votedPlayerIds.length} / ${players.length}`
                      : `已标可疑笔 ${state.suspectStrokePickedPlayerIds.length} / ${players.length}`}
                  </span>
                </div>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  请大家在各自手机上完成选择，全员提交后大屏即时揭晓
                </p>
              </ScreenStageCard>
            )}

            {state.stage === 'fake-guess' && state.pendingFakeGuess && (
              <ScreenStageCard glow className="p-5 space-y-2">
                <Badge tone="danger">卧底已被揪出 · 终极反猜</Badge>
                <div className="text-xl" style={{ color: 'var(--text-primary)' }}>
                  {pMap.get(state.caughtFakePlayerId ?? '')?.name ?? '卧底'} 正在猜测真词...
                </div>
                {state.pendingFakeGuess.guess && (
                  <div className="text-2xl" style={{ color: 'var(--accent-gold)' }}>
                    反猜：「{state.pendingFakeGuess.guess}」
                  </div>
                )}
              </ScreenStageCard>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
