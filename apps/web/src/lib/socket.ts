import { io, type Socket } from 'socket.io-client';
import type { AckResult, ClientToServerEvents, ServerToClientEvents } from '@xigames/shared';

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
  timeoutMs = 20_000,
  signal?: AbortSignal
): Promise<T> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('请求超时，请检查网络后重试', { cause: 'ACK_TIMEOUT' }));
    }, timeoutMs);
    const onAbort = () => {
      cleanup();
      reject(signal?.reason);
    };
    function cleanup() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      exec((res) => {
        cleanup();
        if (res.ok) {
          resolve(res.data);
        } else {
          const err = new Error(res.error) as Error & { code?: string };
          err.code = res.code;
          reject(err);
        }
      });
    } catch (err) {
      cleanup();
      reject(err);
    }
  });
}
