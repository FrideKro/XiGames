import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { FlirtBluffClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《真假诱惑》端到端测谎防泄密与反杀流程', () => {
  it('双人联机模式：隔离命运底牌、猜错受挑逗与猜对得分、终局结算入库', async () => {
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
          title: '真假诱惑测试房',
          gameId: 'flirt-bluff',
          config: {
            playMode: 'online',
            scene: 'both',
            maxTemperature: 'spicy',
            probeDurationSec: 20,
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
        const gs = getHostSnap()?.gameState as FlirtBluffClientState | null;
        return gs?.kind === 'flirt-bluff' && gs.stage === 'consent';
      });

      await emitAck((ack) => host.emit('game:action', { type: 'confirm-consent' }, ack));
      await emitAck((ack) => guest.emit('game:action', { type: 'confirm-consent' }, ack));

      await waitFor(
        () => (getHostSnap()?.gameState as FlirtBluffClientState)?.stage === 'speaking'
      );

      // 视角裁剪：房主(讲述者)看到底牌，客端(测谎者)看不到底牌
      const hostSpeak = getHostSnap()?.gameState as FlirtBluffClientState;
      const guestSpeak = getGuestSnap()?.gameState as FlirtBluffClientState;
      assert.ok(hostSpeak.visibleSecretCard === 'truth' || hostSpeak.visibleSecretCard === 'lie');
      assert.equal(guestSpeak.visibleSecretCard, null);
      assert.equal(guestSpeak.secretHiddenForViewer, true);

      // 第 1 轮：讲述完成 → 客端故意猜错
      await emitAck((ack) => host.emit('game:action', { type: 'finish-speaking' }, ack));
      await waitFor(() => (getHostSnap()?.gameState as FlirtBluffClientState)?.stage === 'judging');

      const wrongGuess = hostSpeak.visibleSecretCard === 'truth' ? 'lie' : 'truth';
      await emitAck((ack) =>
        guest.emit('game:action', { type: 'submit-guess', payload: { guess: wrongGuess } }, ack)
      );
      await waitFor(() => (getHostSnap()?.gameState as FlirtBluffClientState)?.stage === 'reveal');
      assert.deepEqual((getHostSnap()?.gameState as FlirtBluffClientState).chips, {
        bottom: 5,
        top: 3
      });

      // 第 2 轮：攻守互换，房主猜对
      await emitAck((ack) => host.emit('game:action', { type: 'next-round' }, ack));
      await waitFor(() => (getGuestSnap()?.gameState as FlirtBluffClientState)?.roundNumber === 2);

      const guestSpeak2 = getGuestSnap()?.gameState as FlirtBluffClientState;
      assert.ok(guestSpeak2.visibleSecretCard);
      assert.equal((getHostSnap()?.gameState as FlirtBluffClientState).visibleSecretCard, null);

      await emitAck((ack) => guest.emit('game:action', { type: 'finish-speaking' }, ack));
      await waitFor(() => (getHostSnap()?.gameState as FlirtBluffClientState)?.stage === 'judging');
      await emitAck((ack) =>
        host.emit(
          'game:action',
          { type: 'submit-guess', payload: { guess: guestSpeak2.visibleSecretCard } },
          ack
        )
      );
      await waitFor(() => (getHostSnap()?.gameState as FlirtBluffClientState)?.stage === 'reveal');
      await emitAck((ack) => host.emit('game:action', { type: 'next-round' }, ack));
      await waitFor(
        () => (getHostSnap()?.gameState as FlirtBluffClientState)?.stage === 'finished'
      );

      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=flirt-bluff`, {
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
