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
  exec: (ack: (res: AckResult<T>) => void) => void,
  timeoutMs = 20_000
): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('请求超时，请检查网络后重试'));
    }, timeoutMs);

    exec((res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (res.ok) {
        resolve(res.data);
      } else {
        const err = new Error(res.error) as Error & { code?: string };
        err.code = res.code;
        reject(err);
      }
    });
  });
}
