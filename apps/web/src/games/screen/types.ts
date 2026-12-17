import type { PlayerPublic, RoomPublicSnapshot } from '@xigames/shared';

export interface PublicScreenGameProps<TState = unknown> {
  snapshot: RoomPublicSnapshot;
  state: TState;
  players: PlayerPublic[];
}
