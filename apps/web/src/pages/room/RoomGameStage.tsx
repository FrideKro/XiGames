import { lazy, Suspense } from 'react';
import type {
  BluffClientState,
  CodenamesClientState,
  DrawChainClientState,
  FakeArtistClientState,
  NumberBombClientState,
  OneNightWerewolfClientState,
  PartyToolboxClientState,
  TabooHeadClientState,
  TruthOrDareClientState,
  TurtleSoupClientState,
  UndercoverClientState,
  WavelengthClientState
} from '@xigames/games';
import type { RoomPublicSnapshot } from '@xigames/shared';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { CodenamesActionOutcome } from '../../games/CodenamesView';
import type { StreamListener } from '../../games/TurtleSoupView';

const BluffView = lazy(() =>
  import('../../games/BluffView').then((m) => ({ default: m.BluffView }))
);
const NumberBombView = lazy(() =>
  import('../../games/NumberBombView').then((m) => ({ default: m.NumberBombView }))
);
const PartyToolboxView = lazy(() =>
  import('../../games/PartyToolboxView').then((m) => ({ default: m.PartyToolboxView }))
);
const TruthOrDareView = lazy(() =>
  import('../../games/TruthOrDareView').then((m) => ({ default: m.TruthOrDareView }))
);
const TurtleSoupView = lazy(() =>
  import('../../games/TurtleSoupView').then((m) => ({ default: m.TurtleSoupView }))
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
const DrawChainView = lazy(() =>
  import('../../games/DrawChainView').then((m) => ({ default: m.DrawChainView }))
);
const WavelengthView = lazy(() =>
  import('../../games/WavelengthView').then((m) => ({ default: m.WavelengthView }))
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
  subscribeStream,
  onAction,
  onCodenamesAction,
  onRestart
}: RoomGameStageProps) {
  const kind = (snapshot.gameState as { kind?: string } | null)?.kind;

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

        {Boolean(snapshot.gameState) && kind === 'turtle-soup' && (
          <TurtleSoupView
            state={snapshot.gameState as TurtleSoupClientState}
            players={snapshot.players}
            isAdmin={isAdmin}
            subscribeStream={subscribeStream}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'bluff' && (
          <BluffView
            state={snapshot.gameState as BluffClientState}
            players={snapshot.players}
            isAdmin={isAdmin}
            onAction={onAction}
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

        {Boolean(snapshot.gameState) && kind === 'draw-chain' && (
          <DrawChainView
            state={snapshot.gameState as DrawChainClientState}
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
      </Suspense>
    </ErrorBoundary>
  );
}
