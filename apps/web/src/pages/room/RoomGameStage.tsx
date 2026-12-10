import { lazy, Suspense, useEffect, useRef } from 'react';
import type {
  BluffClientState,
  CodenamesClientState,
  DareLadderClientState,
  DeepTalkClientState,
  DesireMatchClientState,
  DrawChainClientState,
  DuoCipherClientState,
  FakeArtistClientState,
  FlirtBluffClientState,
  GuessWhoDuoClientState,
  InfiniteScriptClientState,
  IntimateBoardClientState,
  LoveAuctionClientState,
  MicroDuelsClientState,
  NumberBombClientState,
  OneNightWerewolfClientState,
  PartyToolboxClientState,
  SensoryDiceClientState,
  SyncPickClientState,
  TabooHeadClientState,
  TeaseHoldClientState,
  TruthOrDareClientState,
  TurtleSoupClientState,
  UndercoverClientState,
  WavelengthClientState
} from '@xigames/games';
import type { RoomPublicSnapshot } from '@xigames/shared';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { CodenamesActionOutcome } from '../../games/CodenamesView';
import type { StreamListener } from '../../games/TurtleSoupView';
import { useAudioStore } from '../../stores/audioStore';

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
const InfiniteScriptView = lazy(() =>
  import('../../games/InfiniteScriptView').then((m) => ({ default: m.InfiniteScriptView }))
);
const SyncPickView = lazy(() =>
  import('../../games/SyncPickView').then((m) => ({ default: m.SyncPickView }))
);
const DuoCipherView = lazy(() =>
  import('../../games/DuoCipherView').then((m) => ({ default: m.DuoCipherView }))
);
const LoveAuctionView = lazy(() =>
  import('../../games/LoveAuctionView').then((m) => ({ default: m.LoveAuctionView }))
);
const DeepTalkView = lazy(() =>
  import('../../games/DeepTalkView').then((m) => ({ default: m.DeepTalkView }))
);
const GuessWhoDuoView = lazy(() =>
  import('../../games/GuessWhoDuoView').then((m) => ({ default: m.GuessWhoDuoView }))
);
const MicroDuelsView = lazy(() =>
  import('../../games/MicroDuelsView').then((m) => ({ default: m.MicroDuelsView }))
);
const DesireMatchView = lazy(() =>
  import('../../games/DesireMatchView').then((m) => ({ default: m.DesireMatchView }))
);
const SensoryDiceView = lazy(() =>
  import('../../games/SensoryDiceView').then((m) => ({ default: m.SensoryDiceView }))
);
const TeaseHoldView = lazy(() =>
  import('../../games/TeaseHoldView').then((m) => ({ default: m.TeaseHoldView }))
);
const DareLadderView = lazy(() =>
  import('../../games/DareLadderView').then((m) => ({ default: m.DareLadderView }))
);
const FlirtBluffView = lazy(() =>
  import('../../games/FlirtBluffView').then((m) => ({ default: m.FlirtBluffView }))
);
const IntimateBoardView = lazy(() =>
  import('../../games/IntimateBoardView').then((m) => ({ default: m.IntimateBoardView }))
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

    if (!prev || !kind || kind === 'one-night-werewolf' || kind === 'infinite-script') return;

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

        {Boolean(snapshot.gameState) && kind === 'infinite-script' && (
          <InfiniteScriptView
            state={snapshot.gameState as InfiniteScriptClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            subscribeStream={subscribeStream}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'sync-pick' && (
          <SyncPickView
            state={snapshot.gameState as SyncPickClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'duo-cipher' && (
          <DuoCipherView
            state={snapshot.gameState as DuoCipherClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'love-auction' && (
          <LoveAuctionView
            state={snapshot.gameState as LoveAuctionClientState}
            players={snapshot.players}
            selfPlayerId={snapshot.selfPlayerId}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'deep-talk' && (
          <DeepTalkView
            state={snapshot.gameState as DeepTalkClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'guess-who-duo' && (
          <GuessWhoDuoView
            state={snapshot.gameState as GuessWhoDuoClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'micro-duels' && (
          <MicroDuelsView
            state={snapshot.gameState as MicroDuelsClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'desire-match' && (
          <DesireMatchView
            state={snapshot.gameState as DesireMatchClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'sensory-dice' && (
          <SensoryDiceView
            state={snapshot.gameState as SensoryDiceClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'tease-hold' && (
          <TeaseHoldView
            state={snapshot.gameState as TeaseHoldClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'dare-ladder' && (
          <DareLadderView
            state={snapshot.gameState as DareLadderClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'flirt-bluff' && (
          <FlirtBluffView
            state={snapshot.gameState as FlirtBluffClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}

        {Boolean(snapshot.gameState) && kind === 'intimate-board' && (
          <IntimateBoardView
            state={snapshot.gameState as IntimateBoardClientState}
            isAdmin={isAdmin}
            onAction={onAction}
            onRestart={onRestart}
          />
        )}
      </Suspense>
    </ErrorBoundary>
  );
}
