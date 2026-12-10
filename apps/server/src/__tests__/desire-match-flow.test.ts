import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { DesireMatchClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《双盲欲望单》端到端双盲防偷看与共振盲盒流程', () => {
  it('双人联机模式：禁区静默隔离、双盲表态裁剪、共振盲盒与结算入库', async () => {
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
          title: '双盲欲望单测试房',
          gameId: 'desire-match',
          config: {
            playMode: 'online',
            scene: 'both',
            maxTemperature: 'spicy',
            theme: 'all',
            cardCount: 8,
            curiosityChips: 2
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
        const gs = getHostSnap()?.gameState as DesireMatchClientState | null;
        return gs?.kind === 'desire-match' && gs.stage === 'consent';
      });

      // 房主静默屏蔽 kissing，客端不应看到房主勾选了什么
      await emitAck((ack) =>
        host.emit('game:action', { type: 'toggle-boundary', payload: { tag: 'kissing' } }, ack)
      );
      await waitFor(() => {
        const gs = getGuestSnap()?.gameState as DesireMatchClientState | null;
        return gs?.mergedBoundaryCount === 1;
      });
      const guestConsent = getGuestSnap()?.gameState as DesireMatchClientState;
      assert.deepEqual(guestConsent.myBoundaries, []);

      // 双方长按确认共识
      await emitAck((ack) => host.emit('game:action', { type: 'confirm-consent' }, ack));
      await emitAck((ack) => guest.emit('game:action', { type: 'confirm-consent' }, ack));

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as DesireMatchClientState | null;
        return gs?.stage === 'swiping';
      });

      const deck = (getHostSnap()?.gameState as DesireMatchClientState).deck;
      assert.equal(deck.length, 8);

      // 房主前 2 张选 want，第 3 张选 want（测试单方面不泄露），其余 skip
      for (let i = 0; i < deck.length; i += 1) {
        await emitAck((ack) =>
          host.emit(
            'game:action',
            {
              type: 'submit-choice',
              payload: { cardId: deck[i]!.id, choice: i <= 2 ? 'want' : 'skip' }
            },
            ack
          )
        );
      }

      // 客端视角下不应泄露房主任何单卡选择
      await waitFor(() => {
        const gs = getGuestSnap()?.gameState as DesireMatchClientState | null;
        return Boolean(gs?.progress.bottom.done);
      });
      const guestMid = getGuestSnap()?.gameState as DesireMatchClientState;
      assert.deepEqual(guestMid.myChoices, {});
      assert.deepEqual(guestMid.resonances, []);

      // 客端第 0 张 want，第 1 张 maybe，第 2 张 skip（与房主单方面错开）
      for (let i = 0; i < deck.length; i += 1) {
        const choice = i === 0 ? 'want' : i === 1 ? 'maybe' : 'skip';
        await emitAck((ack) =>
          guest.emit(
            'game:action',
            { type: 'submit-choice', payload: { cardId: deck[i]!.id, choice } },
            ack
          )
        );
      }

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as DesireMatchClientState | null;
        return gs?.stage === 'reveal';
      });

      const hostReveal = getHostSnap()?.gameState as DesireMatchClientState;
      assert.equal(hostReveal.resonances.length, 2);
      assert.equal(
        hostReveal.resonances.some((r) => r.card.id === deck[2]!.id),
        false
      );

      // 抽盲盒并结束保存记录
      await emitAck((ack) => host.emit('game:action', { type: 'draw-blind-box' }, ack));
      await emitAck((ack) => host.emit('game:action', { type: 'finish-session' }, ack));

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as DesireMatchClientState | null;
        return gs?.stage === 'finished';
      });

      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=desire-match`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsBody = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string; winnerSummary: string }>;
      };
      assert.equal(recordsBody.records.length, 1);
      assert.ok(recordsBody.records[0]!.winnerSummary.includes('2 项双向共振'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
