import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { GuessWhoDuoClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《心动猜猜看》端到端联机与 AI 定制牌组流程', () => {
  it('双人联机模式：覆盖底牌脱敏防泄密、翻牌排查、锁房重连恢复、终极猜牌与战绩入库', async () => {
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
          title: '心动猜猜看联机房',
          gameId: 'guess-who-duo',
          config: {
            playMode: 'auto',
            theme: 'date-spots',
            customTheme: '',
            maxWrongGuesses: 2,
            useAiDeck: false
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
            name: '小夏',
            avatar: '🌸'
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
            name: '阿林',
            avatar: '🌙'
          },
          ack
        )
      );
      assert.equal(guestJoin.ok, true);
      const guestReconnectToken = guestJoin.data.reconnectToken;

      // 客端准备后开局
      const readyRes = await emitAck((ack) =>
        guest.emit('room:toggle-ready', { ready: true }, ack)
      );
      assert.equal(readyRes.ok, true);

      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as GuessWhoDuoClientState | null;
        return gs?.kind === 'guess-who-duo' && gs.stage === 'pick-secret';
      });

      const initState = getHostSnap()!.gameState as GuessWhoDuoClientState;
      assert.equal(initState.playMode, 'online');
      assert.equal(initState.cards.length, 16);

      const hostCard = initState.cards[0]!;
      const guestCard = initState.cards[4]!;
      const wrongCard = initState.cards[9]!;

      // 房主先锁底牌，客端视图必须看不到房主底牌
      const pick1 = await emitAck((ack) =>
        host.emit('game:action', { type: 'pick-secret', payload: { cardId: hostCard.id } }, ack)
      );
      assert.equal(pick1.ok, true);

      await waitFor(() => {
        const gs = getGuestSnap()?.gameState as GuessWhoDuoClientState | null;
        return Boolean(gs?.secretLocked.bottom);
      });
      const guestBefore = getGuestSnap()!.gameState as GuessWhoDuoClientState;
      assert.equal(guestBefore.mySecretCardId, null);
      assert.equal(guestBefore.revealedSecrets, null);
      assert.equal(guestBefore.splitBoards, null);

      // 客端锁底牌 -> playing
      const pick2 = await emitAck((ack) =>
        guest.emit('game:action', { type: 'pick-secret', payload: { cardId: guestCard.id } }, ack)
      );
      assert.equal(pick2.ok, true);

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as GuessWhoDuoClientState | null;
        return gs?.stage === 'playing';
      });

      // 锁房后客端断线重连仍能恢复原座位并看到自己的底牌
      const lockRes = await emitAck((ack) => host.emit('room:toggle-lock', { locked: true }, ack));
      assert.equal(lockRes.ok, true);

      guest.disconnect();
      const guestReconnected = await pool.connect(baseUrl);
      const getGuestReSnap = trackLatestSnapshot(guestReconnected);
      const rejoin = await emitAck<JoinRoomSuccess>((ack) =>
        guestReconnected.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            reconnectToken: guestReconnectToken
          },
          ack
        )
      );
      assert.equal(rejoin.ok, true);

      await waitFor(() => {
        const gs = getGuestReSnap()?.gameState as GuessWhoDuoClientState | null;
        return gs?.mySecretCardId === guestCard.id;
      });

      // 房主猜错一次 -> 轮到客端
      const missRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'make-guess', payload: { cardId: wrongCard.id } }, ack)
      );
      assert.equal(missRes.ok, true);

      await waitFor(() => {
        const gs = getGuestReSnap()?.gameState as GuessWhoDuoClientState | null;
        return gs?.activeTurn === 'top';
      });

      // 客端精准猜中房主底牌 -> 结束
      const winRes = await emitAck((ack) =>
        guestReconnected.emit(
          'game:action',
          { type: 'make-guess', payload: { cardId: hostCard.id } },
          ack
        )
      );
      assert.equal(winRes.ok, true);

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as GuessWhoDuoClientState | null;
        return gs?.stage === 'finished' && gs.winnerSeat === 'top';
      });

      // 验证战绩已持久化
      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=guess-who-duo`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsJson = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string }>;
      };
      assert.ok(recordsJson.records.some((r) => r.gameId === 'guess-who-duo'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('自定义主题触发 AI 牌组生成（mock aiFetcher）并支持单机 12 卡分屏', async () => {
    let aiCalled = 0;
    const mockCards = Array.from({ length: 16 }, (_, idx) => ({
      title: `周杰伦歌曲${idx + 1}`,
      subtitle: `经典旋律第${idx + 1}首`,
      emoji: '🎵',
      traits: ['抒情', '青春', 'KTV']
    }));

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        DATABASE_PATH: ':memory:',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-admin-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-1234567890',
        AI_BASE_URL: 'https://mock-ai.local/v1',
        AI_API_KEY: 'mock-test-key',
        AI_MODEL: 'mock-model'
      },
      aiFetcher: async () => {
        aiCalled += 1;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ cards: mockCards }) } }]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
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
          title: 'AI 定制猜猜看',
          gameId: 'guess-who-duo',
          config: {
            playMode: 'auto',
            theme: 'custom',
            customTheme: '周杰伦经典歌单',
            maxWrongGuesses: 2,
            useAiDeck: true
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
      const getHostSnap = trackLatestSnapshot(host);
      await emitAck<JoinRoomSuccess>((ack) =>
        host.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            name: '单机房主',
            avatar: '🎧'
          },
          ack
        )
      );

      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as GuessWhoDuoClientState | null;
        return gs?.kind === 'guess-who-duo' && gs.origin === 'ai';
      });

      const gs = getHostSnap()!.gameState as GuessWhoDuoClientState;
      assert.equal(aiCalled, 1);
      assert.equal(gs.playMode, 'split');
      assert.equal(gs.cards.length, 12);
      assert.equal(gs.themeLabel, '周杰伦经典歌单');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
