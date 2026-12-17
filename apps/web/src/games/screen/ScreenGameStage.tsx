import type {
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
import { DuoSyncScreenView } from './DuoSyncScreenView';
import { FakeArtistScreenView } from './FakeArtistScreenView';
import { MinorityNightScreenView } from './MinorityNightScreenView';
import { MostLikelyScreenView } from './MostLikelyScreenView';
import { NumberBombScreenView } from './NumberBombScreenView';
import { OneNightWerewolfScreenView } from './OneNightWerewolfScreenView';
import { PartyToolboxScreenView } from './PartyToolboxScreenView';
import { SecretMissionsScreenView, TabooHeadScreenView } from './PrivacyShieldScreenViews';
import { ScreenStageCard } from './ScreenPrimitives';
import { TallTalesScreenView } from './TallTalesScreenView';
import { TruthOrDareScreenView } from './TruthOrDareScreenView';
import { UndercoverScreenView } from './UndercoverScreenView';
import { usePublicScreenAudio } from './usePublicScreenAudio';
import { WavelengthScreenView } from './WavelengthScreenView';
import { WhoSaidItScreenView } from './WhoSaidItScreenView';

interface ScreenGameStageProps {
  snapshot: RoomPublicSnapshot;
}

export function ScreenGameStage({ snapshot }: ScreenGameStageProps) {
  usePublicScreenAudio(snapshot);
  const { gameId, gameState, players } = snapshot;

  if (!gameState) {
    return (
      <ScreenStageCard className="py-16 text-center">
        <p className="text-xl" style={{ color: 'var(--text-muted)' }}>
          正在同步对局舞台...
        </p>
      </ScreenStageCard>
    );
  }

  switch (gameId) {
    case 'fake-artist':
      return (
        <FakeArtistScreenView
          snapshot={snapshot}
          state={gameState as FakeArtistClientState}
          players={players}
        />
      );
    case 'wavelength':
      return (
        <WavelengthScreenView
          snapshot={snapshot}
          state={gameState as WavelengthClientState}
          players={players}
        />
      );
    case 'most-likely':
      return (
        <MostLikelyScreenView
          snapshot={snapshot}
          state={gameState as MostLikelyClientState}
          players={players}
        />
      );
    case 'who-said-it':
      return (
        <WhoSaidItScreenView
          snapshot={snapshot}
          state={gameState as WhoSaidItClientState}
          players={players}
        />
      );
    case 'duo-sync':
      return (
        <DuoSyncScreenView
          snapshot={snapshot}
          state={gameState as DuoSyncClientState}
          players={players}
        />
      );
    case 'minority-night':
      return (
        <MinorityNightScreenView
          snapshot={snapshot}
          state={gameState as MinorityNightClientState}
          players={players}
        />
      );
    case 'one-night-werewolf':
      return (
        <OneNightWerewolfScreenView
          snapshot={snapshot}
          state={gameState as OneNightWerewolfClientState}
          players={players}
        />
      );
    case 'truth-or-dare':
      return (
        <TruthOrDareScreenView
          snapshot={snapshot}
          state={gameState as TruthOrDareClientState}
          players={players}
        />
      );
    case 'number-bomb':
      return (
        <NumberBombScreenView
          snapshot={snapshot}
          state={gameState as NumberBombClientState}
          players={players}
        />
      );
    case 'party-toolbox':
      return (
        <PartyToolboxScreenView
          snapshot={snapshot}
          state={gameState as PartyToolboxClientState}
          players={players}
        />
      );
    case 'undercover':
      return (
        <UndercoverScreenView
          snapshot={snapshot}
          state={gameState as UndercoverClientState}
          players={players}
        />
      );
    case 'tall-tales':
      return (
        <TallTalesScreenView
          snapshot={snapshot}
          state={gameState as TallTalesClientState}
          players={players}
        />
      );
    case 'taboo-head':
      return (
        <TabooHeadScreenView
          snapshot={snapshot}
          state={gameState as TabooHeadClientState}
          players={players}
        />
      );
    case 'secret-missions':
      return (
        <SecretMissionsScreenView
          snapshot={snapshot}
          state={gameState as SecretMissionsClientState}
          players={players}
        />
      );
  }
}
