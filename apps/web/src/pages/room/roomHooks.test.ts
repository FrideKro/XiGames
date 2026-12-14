import { act, renderHook, waitFor } from '@testing-library/react';
import type { AckResult, GameId } from '@xigames/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type GameCatalogItem } from '../../lib/api';
import type { TypedSocket } from '../../lib/socket';
import { useLobbyConfig } from './useLobbyConfig';
import { useRoomCatalog } from './useRoomCatalog';
import { useRoomCommands } from './useRoomCommands';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('useRoomCatalog', () => {
  it.each(['手动重试', '网络恢复', '重新连接'])(
    '首次失败后可通过%s恢复，合并并发请求',
    async (trigger) => {
      const games = [{ meta: { id: 'codenames' } } as GameCatalogItem];
      const getGames = vi
        .spyOn(api, 'getGames')
        .mockRejectedValueOnce(new Error('离线'))
        .mockResolvedValue({ games });
      const { result } = renderHook(useRoomCatalog);
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.games).toEqual([]);
      await act(async () => {
        if (trigger === '手动重试') void result.current.load();
        else if (trigger === '网络恢复') window.dispatchEvent(new Event('online'));
        else result.current.recover();
        expect(getGames).toHaveBeenCalledTimes(2);
        result.current.recover();
      });
      expect(result.current.games).toEqual(games);
      result.current.recover();
      expect(getGames).toHaveBeenCalledTimes(2);
    }
  );
});

function pendingSave() {
  let finish!: (ok: boolean) => void;
  const promise = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  return { promise, finish };
}

describe('useLobbyConfig', () => {
  it('连续输入不发包，保存途中继续编辑后先提交新值，再开局一次', async () => {
    const first = pendingSave();
    const second = pendingSave();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const launch = vi.fn().mockResolvedValue(true);
    const { result, rerender } = renderHook((theme) => useLobbyConfig({ theme }, save, launch), {
      initialProps: ''
    });
    act(() => {
      result.current.change({ theme: '老' });
      result.current.change({ theme: '老友' });
    });
    rerender('旧快照');
    expect(result.current.value.theme).toBe('老友');
    expect(save).not.toHaveBeenCalled();
    act(() => {
      void result.current.submit(false);
      result.current.change({ theme: '老友局' });
      void result.current.submit(true);
      void result.current.submit(true);
    });
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith({ theme: '老友' });
    await act(async () => first.finish(true));
    rerender('老友');
    expect(result.current.value.theme).toBe('老友局');
    expect(save).toHaveBeenLastCalledWith({ theme: '老友局' });
    expect(launch).not.toHaveBeenCalled();
    await act(async () => second.finish(true));
    expect(launch).toHaveBeenCalledOnce();
    expect(result.current.dirty).toBe(false);
    expect(result.current.value.theme).toBe('老友局');
    rerender('老友局');
    rerender('更新的参数');
    expect(result.current.value.theme).toBe('更新的参数');
  });

  it('保存失败保留草稿并阻止开局，切换游戏后忽略旧回执', async () => {
    const retry = pendingSave();
    const save = vi.fn().mockResolvedValueOnce(false).mockReturnValueOnce(retry.promise);
    const launch = vi.fn().mockResolvedValue(true);
    const { result, rerender } = renderHook((value) => useLobbyConfig(value, save, launch), {
      initialProps: { theme: '初始' }
    });
    await act(async () => {
      result.current.change({ theme: '新词' });
      await result.current.submit(true);
    });
    expect(result.current.dirty).toBe(true);
    expect(result.current.starting).toBe(false);
    expect(result.current.value.theme).toBe('新词');
    act(() => {
      void result.current.submit(true);
    });
    act(() => result.current.reset());
    rerender({ theme: '新游戏' });
    await act(async () => retry.finish(true));
    expect(result.current.value.theme).toBe('新游戏');
    expect(launch).not.toHaveBeenCalled();
  });
});

function roomCommands(gameId: GameId) {
  const emit = vi.fn<(...args: unknown[]) => void>();
  const socket = { connected: true, emit };
  const socketRef = { current: socket as unknown as TypedSocket };
  const snapshot = { gameId, gameConfig: { clueCheckMode: 'ai' } };
  const toast = vi.fn();
  const { result } = renderHook(() => useRoomCommands(socketRef, snapshot, toast));
  act(() => result.current.setJoined(true));
  const ack = (value: AckResult = { ok: true, data: undefined }) => {
    const callback = emit.mock.lastCall?.at(-1) as (response: AckResult) => void;
    callback(value);
  };
  return { result, socket, emit, ack, toast };
}

describe('useRoomCommands', () => {
  it.each([false, true])('AI 开局或重开等待慢回包且阻止连点，restart=%s', async (restart) => {
    vi.useFakeTimers();
    const { result, emit, toast, ack } = roomCommands('codenames');
    await act(async () => {
      const pending = result.current.launch(restart);
      await vi.advanceTimersByTimeAsync(120_000);
      expect(await result.current.launch(restart)).toBe(false);
      expect(emit).toHaveBeenCalledOnce();
      expect(emit).toHaveBeenCalledWith(
        restart ? 'room:restart' : 'room:start',
        expect.any(Function)
      );
      ack();
      expect(await pending).toBe(true);
    });
    expect(toast).not.toHaveBeenCalled();
  });

  it.each([
    ['truth-or-dare', 'pick-choice'],
    ['truth-or-dare', 'reroll-prompt'],
    ['fake-artist', 'submit-fake-guess'],
    ['codenames', 'submit-clue']
  ] as const)('%s 的 %s 等待超过 20 秒仍能收到成功回执', async (gameId, action) => {
    vi.useFakeTimers();
    const { result, emit, toast, ack } = roomCommands(gameId);
    const pending = result.current.runGameAction(action);
    await vi.advanceTimersByTimeAsync(25_000);
    expect((await result.current.runGameAction(action)).ok).toBe(false);
    expect(emit).toHaveBeenCalledOnce();
    ack();
    expect((await pending).ok).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });

  it('常规操作仍在 20 秒超时，AI 等待上限为 130 秒', async () => {
    vi.useFakeTimers();
    const { result, toast } = roomCommands('truth-or-dare');
    const usual = result.current.runGameAction('spin');
    const slow = result.current.runGameAction('pick-choice');
    await vi.advanceTimersByTimeAsync(20_000);
    expect((await usual).ok).toBe(false);
    await vi.advanceTimersByTimeAsync(109_999);
    expect(toast).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect((await slow).ok).toBe(false);
    expect(toast).toHaveBeenCalledTimes(2);
  });

  it('断线取消在途画稿，未重新入房前禁止排队，重新入房后可手动提交', async () => {
    const { result, socket, emit, ack } = roomCommands('fake-artist');
    const pending = result.current.runGameAction('submit-stroke');
    socket.connected = false;
    act(() => result.current.setJoined(false));
    expect((await pending).ok).toBe(false);
    ack();
    expect((await result.current.runGameAction('submit-stroke')).ok).toBe(false);
    socket.connected = true;
    expect((await result.current.runGameAction('submit-stroke')).ok).toBe(false);
    expect(emit).toHaveBeenCalledOnce();
    act(() => result.current.setJoined(true));
    const retry = result.current.runGameAction('submit-stroke');
    ack();
    expect((await retry).ok).toBe(true);
  });
});
