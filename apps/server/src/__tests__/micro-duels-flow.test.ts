import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { MicroDuelsClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《桌面微操合集》端到端联机与单机分屏流程', () => {
  it('双人联机模式：覆盖心跳 5.20s 防偷看、反应抢跑、惩罚卡换卡与完成结算入库', async () => {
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
          title: '桌面微操联机房',
          gameId: 'micro-duels',
          config: {
            playMode: 'auto',
            targetWins: 2,
            modePool: 'heartbeat',
            penaltyTone: 'mixed'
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
      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as MicroDuelsClientState | null;
        return gs?.kind === 'micro-duels' && gs.stage === 'ready';
      });

      // 开始第 1 小局（心跳 5.20s）
      await emitAck((ack) => host.emit('game:action', { type: 'start-round' }, ack));
      await waitFor(() => {
        const gs = getHostSnap()?.gameState as MicroDuelsClientState | null;
        return gs?.stage === 'playing' && gs.currentMinigame === 'heartbeat';
      });

      // 房主提交 5210ms，客端在提交前不应看到房主的具体数值
      await emitAck((ack) =>
        host.emit('game:action', { type: 'submit-heartbeat', payload: { elapsedMs: 5210 } }, ack)
      );
      await waitFor(() => {
        const gs = getGuestSnap()?.gameState as MicroDuelsClientState | null;
        return Boolean(gs?.heartbeat?.submitted.bottom);
      });
      const guestViewMid = getGuestSnap()!.gameState as MicroDuelsClientState;
      assert.equal(guestViewMid.heartbeat?.revealedValues.bottom, null);

      // 客端提交 5800ms -> 房主赢下第 1 小局
      await emitAck((ack) =>
        guest.emit('game:action', { type: 'submit-heartbeat', payload: { elapsedMs: 5800 } }, ack)
      );
      await waitFor(() => {
        const gs = getHostSnap()?.gameState as MicroDuelsClientState | null;
        return gs?.stage === 'round-result' && gs.wins.bottom === 1;
      });

      // 进入第 2 小局并切换为反应对决
      await emitAck((ack) => host.emit('game:action', { type: 'next-round' }, ack));
      await emitAck((ack) =>
        host.emit(
          'game:action',
          { type: 'switch-minigame', payload: { minigame: 'reaction' } },
          ack
        )
      );
      await emitAck((ack) => host.emit('game:action', { type: 'start-round' }, ack));

      // 客端抢跑犯规 -> 房主 2:0 进入惩罚卡阶段
      await emitAck((ack) =>
        guest.emit('game:action', { type: 'submit-reaction', payload: { foul: true } }, ack)
      );
      await waitFor(() => {
        const gs = getHostSnap()?.gameState as MicroDuelsClientState | null;
        return gs?.stage === 'penalty' && gs.matchWinner === 'bottom';
      });

      // 换一次惩罚卡并完成兑现
      await emitAck((ack) => guest.emit('game:action', { type: 'reroll-penalty' }, ack));
      await emitAck((ack) => host.emit('game:action', { type: 'complete-penalty' }, ack));

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as MicroDuelsClientState | null;
        return gs?.stage === 'finished';
      });

      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=micro-duels`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsJson = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string }>;
      };
      assert.ok(recordsJson.records.some((r) => r.gameId === 'micro-duels'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
