import { io, type Socket } from 'socket.io-client';
import type {
  AckResult,
  ClientToServerEvents,
  ServerToClientEvents
} from '@xigames/shared';

export type TypedSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createRoomSocket(): TypedSocket {
  return io({
    autoConnect: false,
    withCredentials: true,
    transports: ['websocket', 'polling']
  });
}

export function emitAck<T = void>(
  exec: (ack: (res: AckResult<T>) => void) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    exec((res) => {
      if (res.ok) {
        resolve(res.data);
      } else {
        reject(new Error(res.error));
      }
    });
  });
}
