import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { TeaseHoldClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《忍住别动心》端到端推拉破防与赌注翻倍流程', () => {
  it('双人联机模式：向克制者隐藏战术卡、稳住下轮赌注翻倍、破防赢筹码并入库战报', async () => {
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
          title: '忍住别动心测试房',
          gameId: 'tease-hold',
          config: {
            playMode: 'online',
            scene: 'both',
            maxTemperature: 'spicy',
            roundDurationSec: 30,
            targetRounds: 2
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
        const gs = getHostSnap()?.gameState as TeaseHoldClientState | null;
        return gs?.kind === 'tease-hold' && gs.stage === 'consent';
      });

      await emitAck((ack) => host.emit('game:action', { type: 'confirm-consent' }, ack));
      await emitAck((ack) => guest.emit('game:action', { type: 'confirm-consent' }, ack));

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as TeaseHoldClientState | null;
        return gs?.stage === 'briefing';
      });

      // 视角裁剪：房主(挑逗者)可见战术卡，客端(克制者)不可见
      const hostBrief = getHostSnap()?.gameState as TeaseHoldClientState;
      const guestBrief = getGuestSnap()?.gameState as TeaseHoldClientState;
      assert.ok(hostBrief.visibleTactic);
      assert.equal(guestBrief.visibleTactic, null);
      assert.equal(guestBrief.tacticHiddenForHolder, true);

      // 第 1 轮：开始计时 → 客端稳住全场 → 下轮赌注翻倍
      await emitAck((ack) => host.emit('game:action', { type: 'start-timer' }, ack));
      await waitFor(() => (getHostSnap()?.gameState as TeaseHoldClientState)?.stage === 'active');
      await emitAck((ack) => guest.emit('game:action', { type: 'claim-hold' }, ack));
      await waitFor(
        () => (getHostSnap()?.gameState as TeaseHoldClientState)?.stage === 'round-result'
      );
      await emitAck((ack) => host.emit('game:action', { type: 'next-round' }, ack));

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as TeaseHoldClientState | null;
        return gs?.roundNumber === 2 && gs.currentStake === 2;
      });

      // 第 2 轮：客端挑逗 → 房主破防 → 客端赢 2 筹码并结算入库
      await emitAck((ack) => guest.emit('game:action', { type: 'start-timer' }, ack));
      await waitFor(() => (getHostSnap()?.gameState as TeaseHoldClientState)?.stage === 'active');
      await emitAck((ack) => host.emit('game:action', { type: 'report-break' }, ack));
      await waitFor(
        () => (getHostSnap()?.gameState as TeaseHoldClientState)?.stage === 'round-result'
      );
      await emitAck((ack) => host.emit('game:action', { type: 'next-round' }, ack));

      await waitFor(() => (getHostSnap()?.gameState as TeaseHoldClientState)?.stage === 'finished');

      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=tease-hold`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsBody = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string; winnerSummary: string }>;
      };
      assert.equal(recordsBody.records.length, 1);
      assert.ok(recordsBody.records[0]!.winnerSummary.includes('阿林'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
