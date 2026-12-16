import { lazy, Suspense, useEffect, useRef } from 'react';
import type {
  CodenamesClientState,
  DuoSyncClientState,
  FakeArtistClientState,
  MinorityNightClientState,
  MostLikelyClientState,
  NumberBombClientState,
  OneNightWerewolfClientState,
  PartyToolboxClientState,
  SecretMissionsClientState,
  TabooHeadClientState,
  TallTalesClientState,
  TruthOrDareClientState,
  UndercoverClientState,
  WavelengthClientState,
  WhoSaidItClientState
} from '@xigames/games';
import type { RoomPublicSnapshot } from '@xigames/shared';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { CodenamesActionOutcome } from '../../games/CodenamesView';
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
const CodenamesView = lazy(() =>
  import('../../games/CodenamesView').then((m) => ({ default: m.CodenamesView }))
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
  onCodenamesAction: (type: string, payload?: unknown) => Promise<CodenamesActionOutcome>;
  onRestart: () => void;
}

export function RoomGameStage({
  snapshot,
  isAdmin,
  subscribeStream: _subscribeStream,
  onAction,
  onCodenamesAction,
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

        {Boolean(snapshot.gameState) && kind === 'codenames' && (
          <CodenamesView
            state={snapshot.gameState as CodenamesClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onCodenamesAction}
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
      </Suspense>
    </ErrorBoundary>
  );
}
