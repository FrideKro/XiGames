import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { LoveAuctionClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《心动拍卖会》端到端联机与单机分屏流程', () => {
  it('双人联机模式：覆盖暗拍视角防泄密、平局加注博弈、自定义拍品、筹码扣减与战绩入库', async () => {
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
          title: '心动拍卖联机房',
          gameId: 'love-auction',
          config: {
            rounds: 4,
            initialChips: 100,
            playMode: 'auto',
            tieRule: 'tiebreak',
            allowReroll: true,
            theme: '约会特权'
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

      const hostJoin = await emitAck<JoinRoomSuccess>((ack) =>
        host.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            name: '阿青',
            avatar: '🦊'
          },
          ack
        )
      );
      assert.equal(hostJoin.ok, true);

      const guestJoin = await emitAck<JoinRoomSuccess>((ack) =>
        guest.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            name: '小满',
            avatar: '🐰'
          },
          ack
        )
      );
      assert.equal(guestJoin.ok, true);

      const readyRes = await emitAck((ack) =>
        guest.emit('room:toggle-ready', { ready: true }, ack)
      );
      assert.equal(readyRes.ok, true);

      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(() => {
        const h = getHostSnap()?.gameState as LoveAuctionClientState | null;
        return h?.kind === 'love-auction' && h.stage === 'bidding';
      });

      const initHost = getHostSnap()?.gameState as LoveAuctionClientState;
      assert.equal(initHost.resolvedPlayMode, 'online');
      assert.equal(initHost.chips.top, 100);
      assert.equal(initHost.chips.bottom, 100);

      // 第 1 轮：房主（bottom）先出价 25，验证对方视角不可见明文出价
      const bid1 = await emitAck((ack) =>
        host.emit('game:action', { type: 'submit-bid', payload: { amount: 25 } }, ack)
      );
      assert.equal(bid1.ok, true);

      await waitFor(() => {
        const g = getGuestSnap()?.gameState as LoveAuctionClientState | null;
        return Boolean(g?.lockedSeatIds.includes('bottom'));
      });

      const hostMid = getHostSnap()?.gameState as LoveAuctionClientState;
      const guestMid = getGuestSnap()?.gameState as LoveAuctionClientState;
      assert.equal(hostMid.myBid?.amount, 25);
      assert.equal(guestMid.myBid, null);

      // 访客也出价 25 -> 触发平局加注博弈 tiebreak
      const bid2 = await emitAck((ack) =>
        guest.emit('game:action', { type: 'submit-bid', payload: { amount: 25 } }, ack)
      );
      assert.equal(bid2.ok, true);

      await waitFor(() => {
        const h = getHostSnap()?.gameState as LoveAuctionClientState | null;
        return h?.stage === 'tiebreak';
      });

      // 加注轮：访客 35 > 房主 30 -> 访客胜出
      await emitAck((ack) =>
        host.emit('game:action', { type: 'submit-bid', payload: { amount: 30 } }, ack)
      );
      await emitAck((ack) =>
        guest.emit('game:action', { type: 'submit-bid', payload: { amount: 35 } }, ack)
      );

      await waitFor(() => {
        const h = getHostSnap()?.gameState as LoveAuctionClientState | null;
        return h?.stage === 'reveal' && h.lastRoundResult?.outcome === 'sold-tiebreak';
      });

      const afterR1 = getHostSnap()?.gameState as LoveAuctionClientState;
      assert.equal(afterR1.lastRoundResult?.winnerSeatId, 'top');
      assert.equal(afterR1.chips.top, 65);
      assert.equal(afterR1.chips.bottom, 100);

      // 加入自定义拍品，确认下一轮优先登场
      const customRes = await emitAck((ack) =>
        host.emit(
          'game:action',
          {
            type: 'add-custom-card',
            payload: {
              title: '周末电影院包场选片权',
              subtitle: '本周末电影和爆米花口味全由赢家指定',
              category: '专属约定',
              suggestedBid: 25
            }
          },
          ack
        )
      );
      assert.equal(customRes.ok, true);

      // 完成第 2~4 轮
      for (let round = 2; round <= 4; round += 1) {
        const nextRes = await emitAck((ack) =>
          host.emit('game:action', { type: 'next-round' }, ack)
        );
        assert.equal(nextRes.ok, true);

        await waitFor(() => {
          const h = getHostSnap()?.gameState as LoveAuctionClientState | null;
          return h?.stage === 'bidding' && h.currentRound === round;
        });

        if (round === 2) {
          const r2State = getHostSnap()?.gameState as LoveAuctionClientState;
          assert.equal(r2State.currentCard.title, '周末电影院包场选片权');
        }

        await emitAck((ack) =>
          host.emit('game:action', { type: 'submit-bid', payload: { amount: 20 } }, ack)
        );
        await emitAck((ack) =>
          guest.emit('game:action', { type: 'submit-bid', payload: { amount: 10 } }, ack)
        );

        await waitFor(() => {
          const h = getHostSnap()?.gameState as LoveAuctionClientState | null;
          return h?.stage === 'reveal' && h.currentRound === round;
        });
      }

      // 推进至 finished
      const finishRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'next-round' }, ack)
      );
      assert.equal(finishRes.ok, true);

      await waitFor(() => {
        const h = getHostSnap()?.gameState as LoveAuctionClientState | null;
        return h?.stage === 'finished' && getHostSnap()?.phase === 'ended';
      });

      // 验证战绩已落库
      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=love-auction`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsData = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string; winnerSummary: string }>;
      };
      assert.equal(recordsData.records.length, 1);
      assert.equal(recordsData.records[0]?.gameId, 'love-auction');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('单机 180° 分屏模式：1 人建房开局，未揭晓时快照不暴露明文出价', async () => {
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
          title: '单机分屏拍卖桌',
          gameId: 'love-auction',
          config: { rounds: 4, initialChips: 80, playMode: 'auto' },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as {
        ok: true;
        room: { inviteCode: string };
      };

      const host = await pool.connect(baseUrl, cookie);
      const getHostSnap = trackLatestSnapshot(host);

      await emitAck<JoinRoomSuccess>((ack) =>
        host.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            name: '阿青',
            avatar: '🦊'
          },
          ack
        )
      );

      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(() => {
        const s = getHostSnap()?.gameState as LoveAuctionClientState | null;
        return s?.kind === 'love-auction' && s.resolvedPlayMode === 'split';
      });

      await emitAck((ack) =>
        host.emit(
          'game:action',
          { type: 'submit-bid', payload: { seatId: 'top', amount: 18 } },
          ack
        )
      );

      await waitFor(() => {
        const s = getHostSnap()?.gameState as LoveAuctionClientState | null;
        return Boolean(s?.lockedSeatIds.includes('top'));
      });

      const mid = getHostSnap()?.gameState as LoveAuctionClientState;
      assert.equal(mid.myBid, null);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
