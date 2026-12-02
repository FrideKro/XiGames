import { io as createClient, type Socket } from 'socket.io-client';
import type {
  AckResult,
  ClientToServerEvents,
  ServerToClientEvents
} from '@xigames/shared';

export type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function connectSocket(baseUrl: string, cookie?: string): Promise<TestSocket> {
  return new Promise((resolve, reject) => {
    const socket: TestSocket = createClient(baseUrl, {
      transports: ['websocket'],
      reconnection: false,
      extraHeaders: cookie ? { cookie } : undefined
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => {
      socket.disconnect();
      reject(err);
    });
  });
}

export function createSocketPool() {
  const sockets = new Set<TestSocket>();

  return {
    async connect(baseUrl: string, cookie?: string): Promise<TestSocket> {
      const socket = await connectSocket(baseUrl, cookie);
      sockets.add(socket);
      return socket;
    },
    disconnectAll(): void {
      for (const socket of sockets) {
        socket.removeAllListeners();
        socket.disconnect();
      }
      sockets.clear();
    }
  };
}

export function emitAck<T = void>(
  fn: (ack: (res: AckResult<T>) => void) => void
): Promise<AckResult<T>> {
  return new Promise((resolve) => {
    fn((res) => resolve(res));
  });
}

export async function waitFor<T>(
  check: () => T | null | undefined | false,
  options?: { timeoutMs?: number; intervalMs?: number; message?: string }
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 3000;
  const intervalMs = options?.intervalMs ?? 15;
  const deadline = Date.now() + timeoutMs;

  while (true) {
    const value = check();
    if (value) {
      return value;
    }
    if (Date.now() >= deadline) {
      throw new Error(options?.message ?? `waitFor 条件在 ${timeoutMs}ms 内未满足`);
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
