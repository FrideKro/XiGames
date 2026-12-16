import { useCallback, useRef, useState, type RefObject } from 'react';
import type { AckResult, GameId, PartyActionPayload, RoomPublicSnapshot } from '@xigames/shared';
import type { CodenamesActionOutcome } from '../../games/CodenamesView';
import { emitAck, type TypedSocket } from '../../lib/socket';

// 服务端模型池最多等待 120 秒，另留 10 秒给降级处理和网络往返
const AI_TIMEOUT_MS = 130_000;
const AI_LAUNCH_GAMES = new Set<GameId>([
  'undercover',
  'taboo-head',
  'codenames',
  'fake-artist',
  'wavelength'
]);

type Command<T> = (socket: TypedSocket, ack: (result: AckResult<T>) => void) => void;

export function useRoomCommands(
  socketRef: RefObject<TypedSocket | null>,
  snapshot: Pick<RoomPublicSnapshot, 'gameId' | 'gameConfig'> | null,
  showToast: (level: string, message: string) => void
) {
  const session = useRef<AbortController | null>(null);
  const busy = useRef<'launch' | 'action' | null>(null);
  const [restarting, setRestarting] = useState(false);

  // 仅入房成功后开放命令，断线时立即结束等待，避免 Socket.IO 离线缓存过期操作
  const setJoined = useCallback((joined: boolean) => {
    session.current?.abort();
    session.current = joined ? new AbortController() : null;
    busy.current = null;
    setRestarting(false);
  }, []);

  const execute = async <T = void>(
    command: Command<T>,
    timeoutMs?: number,
    lock?: 'launch' | 'action'
  ): Promise<CodenamesActionOutcome> => {
    const socket = socketRef.current;
    const signal = session.current?.signal;
    if (!socket?.connected || !signal) {
      const error = '连接尚未恢复，请稍后重试';
      showToast('warn', error);
      return { ok: false, error };
    }
    if (lock && busy.current) return { ok: false, error: '操作正在进行中' };
    if (lock) busy.current = lock;
    try {
      await emitAck<T>((ack) => command(socket, ack), timeoutMs, signal);
      return { ok: !signal.aborted };
    } catch (err) {
      if (signal.aborted) return { ok: false };
      const error = err instanceof Error ? err.message : '操作失败';
      const code =
        err instanceof Error && 'code' in err && typeof err.code === 'string'
          ? err.code
          : undefined;
      if (code !== 'CLUE_REJECTED') showToast('error', error);
      return { ok: false, error, code };
    } finally {
      if (lock && !signal.aborted) busy.current = null;
    }
  };

  const runSocketCommand = async <T = void>(command: Command<T>) => (await execute(command)).ok;

  const launch = async (restart: boolean) => {
    if (!snapshot || busy.current) return false;
    const timeout = AI_LAUNCH_GAMES.has(snapshot.gameId) ? AI_TIMEOUT_MS : undefined;
    if (restart) setRestarting(true);
    try {
      const result = await execute(
        (socket, ack) => socket.emit(restart ? 'room:restart' : 'room:start', ack),
        timeout,
        'launch'
      );
      return result.ok;
    } finally {
      if (restart) setRestarting(false);
    }
  };

  const runGameAction = (type: string, payload?: unknown) => {
    const aiAction =
      (snapshot?.gameId === 'truth-or-dare' &&
        (type === 'pick-choice' || type === 'reroll-prompt')) ||
      (snapshot?.gameId === 'fake-artist' && type === 'submit-fake-guess') ||
      (snapshot?.gameId === 'codenames' &&
        type === 'submit-clue' &&
        snapshot.gameConfig.clueCheckMode === 'ai' &&
        !(payload as { force?: boolean })?.force);
    return execute(
      (socket, ack) => socket.emit('game:action', { type, payload }, ack),
      aiAction ? AI_TIMEOUT_MS : undefined,
      aiAction ? 'action' : undefined
    );
  };

  const runPartyAction = async (payload: PartyActionPayload) => {
    const isReplay = payload.type === 'replay';
    const timeout =
      isReplay && snapshot && AI_LAUNCH_GAMES.has(snapshot.gameId) ? AI_TIMEOUT_MS : undefined;
    if (isReplay) setRestarting(true);
    try {
      const result = await execute(
        (socket, ack) => socket.emit('room:party-action', payload, ack),
        timeout,
        isReplay ? 'launch' : 'action'
      );
      return result.ok;
    } finally {
      if (isReplay) setRestarting(false);
    }
  };

  return { setJoined, runSocketCommand, runGameAction, runPartyAction, launch, restarting };
}
