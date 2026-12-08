import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { DrawChainClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《传话涂鸦》端到端联机对局与防泄密回放流程', () => {
  it('覆盖建房、4人并行写句/撤回/画画/猜词、逐条回放防泄密、点赞结算、断线重连与内部动作拦截', async () => {
    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        DATABASE_PATH: ':memory:',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-admin-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-1234567890',
        AI_API_KEY: ''
      }
    });

    await app.fastify.listen({ port: 0, host: '127.0.0.1' });
    const address = app.fastify.server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const pool = createSocketPool();

    try {
      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-admin-password' })
      });
      assert.equal(loginRes.status, 200);
      const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

      const createRes = await fetch(`${baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({
          title: '传话涂鸦测试房',
          gameId: 'draw-chain',
          config: {
            roundMode: 'full',
            drawSeconds: 0,
            writeSeconds: 0,
            theme: '动物整活'
          },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as {
        ok: true;
        room: { roomId: string; inviteCode: string };
      };

      const host = await pool.connect(baseUrl, cookie);
      const p2 = await pool.connect(baseUrl);
      const p3 = await pool.connect(baseUrl);
      const p4 = await pool.connect(baseUrl);

      const sockets = [host, p2, p3, p4];
      const getSnaps = sockets.map((s) => trackLatestSnapshot(s));
      const joinedList: JoinRoomSuccess[] = [];

      for (let i = 0; i < sockets.length; i += 1) {
        const sock = sockets[i]!;
        const res = await emitAck<JoinRoomSuccess>((ack) =>
          sock.emit(
            'room:join',
            {
              inviteCode: created.room.inviteCode,
              name: `玩家${i + 1}`,
              avatar: '🎨',
              roomPassword: '123456'
            },
            ack
          )
        );
        assert.equal(res.ok, true);
        if (res.ok) joinedList.push(res.data);
      }

      for (const s of [p2, p3, p4]) {
        const ready = await emitAck((ack) => s.emit('room:toggle-ready', { ready: true }, ack));
        assert.equal(ready.ok, true);
      }

      // 开局
      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(
        () =>
          getSnaps.every(
            (fn) => (fn()?.gameState as DrawChainClientState | undefined)?.stage === 'prompt'
          ),
        { timeoutMs: 3000 }
      );

      // 拦截客户端伪造 timeout-step
      const forgedTimeout = await emitAck((ack) =>
        p2.emit('game:action', { type: 'timeout-step' }, ack)
      );
      assert.equal(forgedTimeout.ok, false);

      // 验证视角裁剪：每人仅看到自己的 3 条灵感，看不到他人链路
      const hostState0 = getSnaps[0]!()?.gameState as DrawChainClientState;
      const p2State0 = getSnaps[1]!()?.gameState as DrawChainClientState;
      assert.equal(hostState0.myTask?.inspirations.length, 3);
      assert.equal(p2State0.myTask?.inspirations.length, 3);
      assert.notDeepEqual(hostState0.myTask?.inspirations, p2State0.myTask?.inspirations);
      assert.equal(hostState0.visibleChains.length, 0);

      // Step 0: 写句 + 撤回 + 重提
      const submit0Host = await emitAck((ack) =>
        host.emit(
          'game:action',
          { type: 'submit-prompt', payload: { text: '猫主子在弹钢琴' } },
          ack
        )
      );
      assert.equal(submit0Host.ok, true);
      const unsubmit0 = await emitAck((ack) =>
        host.emit('game:action', { type: 'unsubmit-step' }, ack)
      );
      assert.equal(unsubmit0.ok, true);

      for (let i = 0; i < sockets.length; i += 1) {
        const res = await emitAck((ack) =>
          sockets[i]!.emit(
            'game:action',
            { type: 'submit-prompt', payload: { text: `开局短句${i + 1}` } },
            ack
          )
        );
        assert.equal(res.ok, true);
      }

      // 推进到 Step 1 (draw)
      await waitFor(
        () =>
          getSnaps.every(
            (fn) => (fn()?.gameState as DrawChainClientState | undefined)?.currentStep === 1
          ),
        { timeoutMs: 3000 }
      );

      const step1States = getSnaps.map((fn) => fn()?.gameState as DrawChainClientState);
      for (const st of step1States) {
        assert.equal(st.stage, 'playing');
        assert.equal(st.stepKind, 'draw');
        assert.equal(st.myTask?.previousEntry?.kind, 'prompt');
      }

      // Step 1: 提交多笔画画作
      for (let i = 0; i < sockets.length; i += 1) {
        const res = await emitAck((ack) =>
          sockets[i]!.emit(
            'game:action',
            {
              type: 'submit-drawing',
              payload: {
                strokes: [
                  {
                    id: `stroke-${i}-1`,
                    color: '#EF4444',
                    width: 8,
                    points: [
                      [100, 100],
                      [300, 300]
                    ]
                  },
                  {
                    id: `stroke-${i}-2`,
                    color: '#3B82F6',
                    width: 12,
                    points: [
                      [400, 200],
                      [600, 500]
                    ]
                  }
                ]
              }
            },
            ack
          )
        );
        assert.equal(res.ok, true);
      }

      // 推进到 Step 2 (guess)
      await waitFor(
        () =>
          getSnaps.every(
            (fn) => (fn()?.gameState as DrawChainClientState | undefined)?.currentStep === 2
          ),
        { timeoutMs: 3000 }
      );

      for (let i = 0; i < sockets.length; i += 1) {
        const st = getSnaps[i]!()?.gameState as DrawChainClientState;
        assert.equal(st.stepKind, 'guess');
        assert.equal(st.myTask?.previousEntry?.kind, 'draw');
        assert.equal(st.myTask?.previousEntry?.strokes?.length, 2);
      }

      // Step 2: 猜词
      for (let i = 0; i < sockets.length; i += 1) {
        const res = await emitAck((ack) =>
          sockets[i]!.emit(
            'game:action',
            { type: 'submit-guess', payload: { text: `猜词答案${i + 1}` } },
            ack
          )
        );
        assert.equal(res.ok, true);
      }

      // 推进到 Step 3 (draw)
      await waitFor(
        () =>
          getSnaps.every(
            (fn) => (fn()?.gameState as DrawChainClientState | undefined)?.currentStep === 3
          ),
        { timeoutMs: 3000 }
      );

      // 测试 p2 断线重连恢复
      const p2Join = joinedList[1]!;
      p2.disconnect();
      const p2Reconnected = await pool.connect(baseUrl);
      const getP2ReSnap = trackLatestSnapshot(p2Reconnected);
      const rejoin = await emitAck<JoinRoomSuccess>((ack) =>
        p2Reconnected.emit(
          'room:join',
          {
            roomId: created.room.roomId,
            reconnectToken: p2Join.reconnectToken,
            name: '玩家2',
            avatar: '🎨'
          },
          ack
        )
      );
      assert.equal(rejoin.ok, true);
      await waitFor(() => Boolean(getP2ReSnap()?.gameState), { timeoutMs: 2000 });
      assert.equal((getP2ReSnap()?.gameState as DrawChainClientState).currentStep, 3);

      // Step 3: 房主提前推进至公屏回放秀
      const forceAdv = await emitAck((ack) =>
        host.emit('game:action', { type: 'force-advance-step' }, ack)
      );
      assert.equal(forceAdv.ok, true);

      await waitFor(
        () =>
          (getSnaps[0]!()?.gameState as DrawChainClientState | undefined)?.stage === 'showcase' &&
          (getP2ReSnap()?.gameState as DrawChainClientState | undefined)?.stage === 'showcase',
        { timeoutMs: 3000 }
      );

      // 验证未揭晓条目防泄密：初始仅揭晓第 1 条链第 1 步
      const showcaseP2 = getP2ReSnap()?.gameState as DrawChainClientState;
      assert.equal(showcaseP2.visibleChains.length, 1);
      assert.equal(showcaseP2.visibleChains[0]?.entries.length, 1);

      // 点赞第 1 条链第 0 步
      const likeRes = await emitAck((ack) =>
        p2Reconnected.emit(
          'game:action',
          {
            type: 'toggle-like',
            payload: { chainId: showcaseP2.visibleChains[0]!.id, stepIndex: 0 }
          },
          ack
        )
      );
      assert.equal(likeRes.ok, true);

      // 房主推进下一步揭晓画作，再全部解锁结算
      const nextRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'showcase-next' }, ack)
      );
      assert.equal(nextRes.ok, true);
      await waitFor(
        () =>
          (getSnaps[0]!()?.gameState as DrawChainClientState | undefined)?.showcaseEntryIndex === 1,
        { timeoutMs: 2000 }
      );

      const finishRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'finish-showcase' }, ack)
      );
      assert.equal(finishRes.ok, true);

      await waitFor(() => getSnaps[0]!()?.phase === 'ended', { timeoutMs: 3000 });
      const endedState = getSnaps[0]!()?.gameState as DrawChainClientState;
      assert.equal(endedState.stage, 'finished');
      assert.equal(endedState.visibleChains.length, 4);
      assert.equal(endedState.awards?.totalLikes, 1);

      // 验证对局记录已持久化入库
      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=draw-chain`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsJson = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string; topicSummary: string }>;
      };
      assert.equal(recordsJson.records.length, 1);
      assert.equal(recordsJson.records[0]?.gameId, 'draw-chain');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
