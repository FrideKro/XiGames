import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { DareLadderClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《寸步不让》端到端 5 阶胆小鬼博弈与暗标防偷看流程', () => {
  it('双人联机暗标模式：未揭晓前严格防偷看对方阶数、按较小值定格转移筹码并入库战报', async () => {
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
      const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

      const createRes = await fetch(`${baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({
          title: '寸步不让测试房',
          gameId: 'dare-ladder',
          config: {
            playMode: 'online',
            subMode: 'blind-bid',
            scene: 'online',
            maxTemperature: 'spicy',
            targetRounds: 2,
            initialChips: 4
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
      const guest = await pool.connect(baseUrl);
      const getHostSnap = trackLatestSnapshot(host);
      const getGuestSnap = trackLatestSnapshot(guest);

      await emitAck<JoinRoomSuccess>((ack) =>
        host.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            name: '小夏',
            avatar: '🌸'
          },
          ack
        )
      );
      await emitAck<JoinRoomSuccess>((ack) =>
        guest.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            name: '阿林',
            avatar: '🌙'
          },
          ack
        )
      );
      await emitAck((ack) => guest.emit('room:toggle-ready', { ready: true }, ack));
      assert.equal((await emitAck((ack) => host.emit('room:start', ack))).ok, true);

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as DareLadderClientState | null;
        return gs?.kind === 'dare-ladder' && gs.stage === 'consent';
      });

      await emitAck((ack) => host.emit('game:action', { type: 'confirm-consent' }, ack));
      await emitAck((ack) => guest.emit('game:action', { type: 'confirm-consent' }, ack));

      await waitFor(() => (getHostSnap()?.gameState as DareLadderClientState)?.stage === 'playing');

      // 第 1 轮：房主暗标 4 阶，客端视角下绝不能看到房主具体出价
      await emitAck((ack) =>
        host.emit('game:action', { type: 'submit-blind-bid', payload: { level: 4 } }, ack)
      );
      await waitFor(() => {
        const gs = getGuestSnap()?.gameState as DareLadderClientState | null;
        return Boolean(gs?.blindBidSubmitted.bottom);
      });
      const guestMid = getGuestSnap()?.gameState as DareLadderClientState;
      assert.equal(guestMid.myBlindBid, null);
      assert.equal(guestMid.lastOutcome, null);

      // 客端暗标 2 阶 → 揭晓定格第 2 阶，筹码变为 5:3
      await emitAck((ack) =>
        guest.emit('game:action', { type: 'submit-blind-bid', payload: { level: 2 } }, ack)
      );
      await waitFor(() => (getHostSnap()?.gameState as DareLadderClientState)?.stage === 'execute');
      const hostExec = getHostSnap()?.gameState as DareLadderClientState;
      assert.equal(hostExec.currentLevel, 2);
      assert.deepEqual(hostExec.chips, { bottom: 5, top: 3 });

      await emitAck((ack) => host.emit('game:action', { type: 'complete-execution' }, ack));
      await waitFor(() => (getHostSnap()?.gameState as DareLadderClientState)?.roundNumber === 2);

      // 第 2 轮：双方同时暗标第 5 阶 → 登顶双人高能兑现，筹码变为 6:4
      await emitAck((ack) =>
        host.emit('game:action', { type: 'submit-blind-bid', payload: { level: 5 } }, ack)
      );
      await emitAck((ack) =>
        guest.emit('game:action', { type: 'submit-blind-bid', payload: { level: 5 } }, ack)
      );
      await waitFor(() => (getHostSnap()?.gameState as DareLadderClientState)?.stage === 'execute');
      assert.equal((getHostSnap()?.gameState as DareLadderClientState).peaksReachedCount, 1);

      await emitAck((ack) => host.emit('game:action', { type: 'complete-execution' }, ack));
      await waitFor(
        () => (getHostSnap()?.gameState as DareLadderClientState)?.stage === 'finished'
      );

      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=dare-ladder`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsBody = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string; winnerSummary: string }>;
      };
      assert.equal(recordsBody.records.length, 1);
      assert.ok(recordsBody.records[0]!.winnerSummary.includes('小夏'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
