import type { GameId } from './game-types.js';
import type { PartyQueueItemInput, RoomEntryPolicy, RoomPublicSnapshot } from './room-types.js';

export type AckResult<T = void> =
  { ok: true; data: T } | { ok: false; error: string; code?: string };

export interface JoinRoomPayload {
  inviteCode?: string;
  roomId?: string;
  name?: string;
  avatar?: string;
  roomPassword?: string;
  reconnectToken?: string;
}

export interface JoinRoomSuccess {
  roomId: string;
  playerId: string;
  reconnectToken: string;
  snapshot: RoomPublicSnapshot;
}

export interface JoinScreenPayload {
  inviteCode?: string;
  roomId?: string;
  roomPassword?: string;
  screenToken?: string;
}

export interface JoinScreenSuccess {
  roomId: string;
  screenId: string;
  snapshot: RoomPublicSnapshot;
}

export type PartyActionPayload =
  | {
      type: 'start';
      title?: string;
      presetId?: string | null;
      steps: PartyQueueItemInput[];
    }
  | {
      type: 'update-queue';
      steps: Array<{
        stepId?: string;
        gameId: GameId;
        config?: Record<string, unknown>;
        label?: string;
      }>;
    }
  | {
      type: 'insert';
      index?: number;
      step: PartyQueueItemInput;
    }
  | {
      type: 'skip';
      stepId?: string;
      discardCurrent?: boolean;
    }
  | {
      type: 'replay';
      stepId?: string;
    }
  | {
      type: 'advance';
      targetStepId?: string;
      discardCurrent?: boolean;
    }
  | {
      type: 'end';
      discardCurrent?: boolean;
    };

export interface ClientToServerEvents {
  'room:join': (payload: JoinRoomPayload, ack: (res: AckResult<JoinRoomSuccess>) => void) => void;
  'room:join-screen': (
    payload: JoinScreenPayload,
    ack: (res: AckResult<JoinScreenSuccess>) => void
  ) => void;
  'room:update-profile': (
    payload: { name: string; avatar: string },
    ack: (res: AckResult) => void
  ) => void;
  'room:toggle-ready': (payload: { ready: boolean }, ack: (res: AckResult) => void) => void;
  'room:update-config': (
    payload: { config: Record<string, unknown> },
    ack: (res: AckResult) => void
  ) => void;
  'room:switch-game': (
    payload: { gameId: GameId; config?: Record<string, unknown> },
    ack: (res: AckResult) => void
  ) => void;
  'room:toggle-lock': (payload: { locked: boolean }, ack: (res: AckResult) => void) => void;
  'room:update-entry-policy': (
    payload: { entryPolicy: RoomEntryPolicy },
    ack: (res: AckResult) => void
  ) => void;
  'room:update-password': (
    payload: { password: string | null },
    ack: (res: AckResult) => void
  ) => void;
  'room:reset-invite': (ack: (res: AckResult<{ inviteCode: string }>) => void) => void;
  'room:reset-screen-token': (ack: (res: AckResult<{ screenToken: string }>) => void) => void;
  'room:kick': (payload: { targetPlayerId: string }, ack: (res: AckResult) => void) => void;
  'room:start': (ack: (res: AckResult) => void) => void;
  'room:restart': (ack: (res: AckResult) => void) => void;
  'room:return-lobby': (ack: (res: AckResult) => void) => void;
  'room:party-action': (payload: PartyActionPayload, ack: (res: AckResult) => void) => void;
  'game:action': (
    payload: { type: string; payload?: unknown },
    ack: (res: AckResult) => void
  ) => void;
}

export interface ServerToClientEvents {
  'room:snapshot': (snapshot: RoomPublicSnapshot) => void;
  'room:kicked': (payload: { reason: string }) => void;
  'room:closed': (payload: { reason: string }) => void;
  'room:toast': (payload: {
    level: 'info' | 'warn' | 'error' | 'success';
    message: string;
  }) => void;
  'game:stream': (payload: {
    streamId: string;
    gameId: GameId;
    status: 'start' | 'delta' | 'done';
    label?: string;
    text: string;
  }) => void;
}
