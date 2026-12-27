import { lazy, Suspense, useEffect, useRef } from 'react';
import type {
  DuoSyncClientState,
  FakeArtistClientState,
  MinorityNightClientState,
  MostLikelyClientState,
  NumberBombClientState,
  OneNightWerewolfClientState,
  PartyToolboxClientState,
  SecretMissionsClientState,
  StagePenaltyClientState,
  TabooHeadClientState,
  TallTalesClientState,
  TruthOrDareClientState,
  UndercoverClientState,
  WavelengthClientState,
  WhoSaidItClientState
} from '@xigames/games';
import type { RoomPublicSnapshot } from '@xigames/shared';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { StagePenaltySection } from '../../components/game';
import type { StreamListener } from '../../lib/stream';
import { useAudioStore } from '../../stores/audioStore';

const NumberBombView = lazy(() =>
  import('../../games/NumberBombView').then((m) => ({ default: m.NumberBombView }))
);
const PartyToolboxView = lazy(() =>
  import('../../games/PartyToolboxView').then((m) => ({ default: m.PartyToolboxView }))
);
const TruthOrDareView = lazy(() =>
  import('../../games/TruthOrDareView').then((m) => ({ default: m.TruthOrDareView }))
);
const UndercoverView = lazy(() =>
  import('../../games/UndercoverView').then((m) => ({ default: m.UndercoverView }))
);
const OneNightWerewolfView = lazy(() =>
  import('../../games/OneNightWerewolfView').then((m) => ({ default: m.OneNightWerewolfView }))
);
const TabooHeadView = lazy(() =>
  import('../../games/TabooHeadView').then((m) => ({ default: m.TabooHeadView }))
);
const FakeArtistView = lazy(() =>
  import('../../games/FakeArtistView').then((m) => ({ default: m.FakeArtistView }))
);
const WavelengthView = lazy(() =>
  import('../../games/WavelengthView').then((m) => ({ default: m.WavelengthView }))
);
const MostLikelyView = lazy(() =>
  import('../../games/MostLikelyView').then((m) => ({ default: m.MostLikelyView }))
);
const TallTalesView = lazy(() =>
  import('../../games/TallTalesView').then((m) => ({ default: m.TallTalesView }))
);
const DuoSyncView = lazy(() =>
  import('../../games/DuoSyncView').then((m) => ({ default: m.DuoSyncView }))
);
const SecretMissionsView = lazy(() =>
  import('../../games/SecretMissionsView').then((m) => ({ default: m.SecretMissionsView }))
);
const MinorityNightView = lazy(() =>
  import('../../games/MinorityNightView').then((m) => ({ default: m.MinorityNightView }))
);
const WhoSaidItView = lazy(() =>
  import('../../games/WhoSaidItView').then((m) => ({ default: m.WhoSaidItView }))
);

interface RoomGameStageProps {
  snapshot: RoomPublicSnapshot;
  isAdmin: boolean;
  subscribeStream: (listener: StreamListener) => () => void;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

const KNOWN_GAME_KINDS = new Set([
  'undercover',
  'one-night-werewolf',
  'number-bomb',
  'truth-or-dare',
  'party-toolbox',
  'taboo-head',
  'fake-artist',
  'wavelength',
  'most-likely',
  'tall-tales',
  'duo-sync',
  'secret-missions',
  'minority-night',
  'who-said-it'
]);

export function RoomGameStage({
  snapshot,
  isAdmin,
  subscribeStream: _subscribeStream,
  onAction,
  onRestart
}: RoomGameStageProps) {
  const rawState = snapshot.gameState as {
    kind?: string;
    stage?: string;
    exploded?: boolean;
  } | null;
  const kind = rawState?.kind;
  const stage = rawState?.stage;
  const exploded = rawState?.exploded;
  const hasSupportedStage = Boolean(snapshot.gameState && kind && KNOWN_GAME_KINDS.has(kind));

  const prevGameTrackRef = useRef<{
    kind?: string;
    stage?: string;
    exploded?: boolean;
  } | null>(null);

  // 为全站游戏提供统一的关键节点音效（一夜终极狼人杀由专属语音法官编排，避免重复发声）
  useEffect(() => {
    const prev = prevGameTrackRef.current;
    prevGameTrackRef.current = { kind, stage, exploded };

    if (!prev || !kind || kind === 'one-night-werewolf') return;

    const store = useAudioStore.getState();
    if (prev.kind !== kind) {
      store.playSfx('phase-start');
      return;
    }

    if (kind === 'number-bomb' && exploded && !prev.exploded) {
      store.playSfx('alarm');
      return;
    }

    if (stage && stage !== prev.stage) {
      if (stage === 'voting' || stage === 'tiebreak') {
        store.playSfx('vote-start');
      } else if (
        stage === 'reveal' ||
        stage === 'execute' ||
        stage === 'round-result' ||
        stage === 'judging' ||
        stage === 'whiteboard-guess' ||
        stage === 'spy-guess'
      ) {
        store.playSfx('reveal');
      } else if (stage === 'finished' || stage === 'ended') {
        store.playSfx(kind === 'number-bomb' ? 'alarm' : 'victory');
      }
    }
  }, [kind, stage, exploded]);

  return (
    <ErrorBoundary compact title="游戏视图加载或渲染异常">
      <Suspense
        fallback={
          <div
            className="cyber-card rounded-3xl p-6 text-center text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            正在加载游戏视图...
          </div>
        }
      >
        {Boolean(snapshot.gameState) && kind === 'undercover' && (
          <UndercoverView
            state={snapshot.gameState as UndercoverClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={(type, payload) => void onAction(type, payload)}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'one-night-werewolf' && (
          <OneNightWerewolfView
            state={snapshot.gameState as OneNightWerewolfClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={(type, payload) => void onAction(type, payload)}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'number-bomb' && (
          <NumberBombView
            state={snapshot.gameState as NumberBombClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'truth-or-dare' && (
          <TruthOrDareView
            state={snapshot.gameState as TruthOrDareClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'party-toolbox' && (
          <PartyToolboxView
            state={snapshot.gameState as PartyToolboxClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'taboo-head' && (
          <TabooHeadView
            state={snapshot.gameState as TabooHeadClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={(type, payload) => void onAction(type, payload)}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'fake-artist' && (
          <FakeArtistView
            state={snapshot.gameState as FakeArtistClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'wavelength' && (
          <WavelengthView
            state={snapshot.gameState as WavelengthClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'most-likely' && (
          <MostLikelyView
            state={snapshot.gameState as MostLikelyClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'tall-tales' && (
          <TallTalesView
            state={snapshot.gameState as TallTalesClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'duo-sync' && (
          <DuoSyncView
            state={snapshot.gameState as DuoSyncClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'secret-missions' && (
          <SecretMissionsView
            state={snapshot.gameState as SecretMissionsClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'minority-night' && (
          <MinorityNightView
            state={snapshot.gameState as MinorityNightClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'who-said-it' && (
          <WhoSaidItView
            state={snapshot.gameState as WhoSaidItClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {hasSupportedStage && Boolean(snapshot.gameState) && (
          <StagePenaltySection
            stagePenalty={
              (snapshot.gameState as { stagePenalty?: StagePenaltyClientState | null }).stagePenalty
            }
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            gameId={snapshot.gameId}
            loneWolfPlayerId={
              kind === 'minority-night'
                ? ((snapshot.gameState as MinorityNightClientState).lastRoundSummary
                    ?.loneWolfPlayerId ?? null)
                : null
            }
            loneWolfTargetId={
              kind === 'minority-night'
                ? ((snapshot.gameState as MinorityNightClientState).lastRoundSummary
                    ?.loneWolfTargetId ?? null)
                : null
            }
            onAction={onAction}
          />
        )}

        {!hasSupportedStage && (
          <div
            role="status"
            className="cyber-card rounded-3xl p-6 text-center space-y-2"
            style={{ color: 'var(--text-muted)' }}
          >
            <div className="text-base" style={{ color: 'var(--text-primary)' }}>
              {snapshot.gameState ? '暂不支持展示当前玩法状态' : '正在同步牌桌对局状态...'}
            </div>
            <p className="text-xs leading-relaxed">
              {snapshot.gameState
                ? '请刷新页面或由房主返回房间大厅重新开局'
                : '若长时间未响应，可刷新页面自动重连回原座位'}
            </p>
          </div>
        )}
      </Suspense>
    </ErrorBoundary>
  );
}
