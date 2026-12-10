import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { IntimateBoardClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《微醺步步惊心》端到端暖木飞行棋与终极特权流程', () => {
  it('双人联机模式：掷骰前进、岔路选择、事件结算与提前收官战报入库', async () => {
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
          title: '微醺飞行棋测试房',
          gameId: 'intimate-board',
          config: {
            playMode: 'online',
            scene: 'offline',
            maxTemperature: 'intimate',
            ultimateVoucher: '今晚 10 分钟全权指挥券'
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
        const gs = getHostSnap()?.gameState as IntimateBoardClientState | null;
        return gs?.kind === 'intimate-board' && gs.stage === 'consent';
      });

      await emitAck((ack) => host.emit('game:action', { type: 'confirm-consent' }, ack));
      await emitAck((ack) => guest.emit('game:action', { type: 'confirm-consent' }, ack));

      await waitFor(
        () => (getHostSnap()?.gameState as IntimateBoardClientState)?.stage === 'playing'
      );

      // 房主掷骰前进并完成事件
      await emitAck((ack) => host.emit('game:action', { type: 'roll-dice' }, ack));
      await waitFor(() => {
        const gs = getHostSnap()?.gameState as IntimateBoardClientState | null;
        return gs?.turnPhase === 'resolve-event' && gs.positions.bottom > 0;
      });
      await emitAck((ack) => host.emit('game:action', { type: 'complete-event' }, ack));

      // 客端掷骰前进并完成事件
      await waitFor(() => {
        const gs = getGuestSnap()?.gameState as IntimateBoardClientState | null;
        return gs?.turnPhase === 'ready-to-roll' && gs.activeTurnSeat === 'top';
      });
      await emitAck((ack) => guest.emit('game:action', { type: 'roll-dice' }, ack));
      await waitFor(() => {
        const gs = getGuestSnap()?.gameState as IntimateBoardClientState | null;
        return gs?.turnPhase === 'resolve-event' && gs.positions.top > 0;
      });
      await emitAck((ack) => guest.emit('game:action', { type: 'complete-event' }, ack));

      // 提前收官并校验对局记录入库
      await emitAck((ack) => host.emit('game:action', { type: 'finish-session' }, ack));
      await waitFor(
        () => (getHostSnap()?.gameState as IntimateBoardClientState)?.stage === 'finished'
      );

      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=intimate-board`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsBody = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string; topicSummary: string }>;
      };
      assert.equal(recordsBody.records.length, 1);
      assert.ok(recordsBody.records[0]!.topicSummary.includes('今晚 10 分钟全权指挥券'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
