import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { DeepTalkClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《深夜篝火》端到端双端同步与同屏共享流程', () => {
  it('双人联机模式：覆盖翻卡同步、三档升温、反问卡、心动收藏、AI 深挖追问（mock 与降级）、手写卡及战绩入库', async () => {
    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        DATABASE_PATH: ':memory:',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-admin-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-1234567890',
        AI_API_KEY: 'mock-test-key',
        AI_BASE_URL: 'https://mock-ai.local/v1',
        AI_MODEL: 'mock-model'
      },
      aiFetcher: async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    question: '如果现在把这一刻拍成照片，你会给它起什么名字？'
                  })
                }
              }
            ]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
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
          title: '深夜篝火双人房',
          gameId: 'deep-talk',
          config: {
            startTier: 'icebreak',
            targetCards: 8,
            skipTokens: 2,
            reverseTokens: 2,
            aiFollowupTokens: 2,
            theme: ''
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
            name: '林晚',
            avatar: '🔥'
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
            name: '陆屿',
            avatar: '🌙'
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
        const h = getHostSnap()?.gameState as DeepTalkClientState | undefined;
        const g = getGuestSnap()?.gameState as DeepTalkClientState | undefined;
        return (
          h?.kind === 'deep-talk' &&
          g?.kind === 'deep-talk' &&
          h.resolvedPlayMode === 'online' &&
          h.currentCard?.flipped === false &&
          g.currentCard?.flipped === false
        );
      });

      // 客户端禁止直接伪造内部动作 apply-ai-followup
      const spoofRes = await emitAck((ack) =>
        guest.emit(
          'game:action',
          { type: 'apply-ai-followup', payload: { question: '伪造追问' } },
          ack
        )
      );
      assert.equal(spoofRes.ok, false);

      // 访客翻开卡片，双方同步翻面
      const flipRes = await emitAck((ack) => guest.emit('game:action', { type: 'flip-card' }, ack));
      assert.equal(flipRes.ok, true);

      await waitFor(() => {
        const h = getHostSnap()?.gameState as DeepTalkClientState | undefined;
        const g = getGuestSnap()?.gameState as DeepTalkClientState | undefined;
        return h?.currentCard?.flipped === true && g?.currentCard?.flipped === true;
      });

      // 触发 AI 深挖一问，等待服务端异步回调写回
      const fuRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'request-ai-followup' }, ack)
      );
      assert.equal(fuRes.ok, true);

      await waitFor(() => {
        const g = getGuestSnap()?.gameState as DeepTalkClientState | undefined;
        return (
          g?.currentCard?.followupLoading === false &&
          g.currentCard.followups.length === 1 &&
          g.currentCard.followups[0]?.origin === 'ai'
        );
      });

      // 收藏 + 反问卡
      await emitAck((ack) => guest.emit('game:action', { type: 'toggle-favorite' }, ack));
      await emitAck((ack) => host.emit('game:action', { type: 'use-reverse' }, ack));

      await waitFor(() => {
        const h = getHostSnap()?.gameState as DeepTalkClientState | undefined;
        return h?.currentCard?.favorited === true && h.activeSpeakerIndex === 1;
      });

      // 手写自定义卡到深夜交心档位并切换过去抽卡
      await emitAck((ack) =>
        guest.emit(
          'game:action',
          {
            type: 'add-custom-card',
            payload: { tier: 'deep', prompt: '如果明天可以瞬间去任何城市，你想带我去哪' }
          },
          ack
        )
      );
      await emitAck((ack) =>
        host.emit('game:action', { type: 'select-tier', payload: { tier: 'deep' } }, ack)
      );
      await emitAck((ack) =>
        host.emit('game:action', { type: 'draw-card', payload: { autoFlip: true } }, ack)
      );

      await waitFor(() => {
        const g = getGuestSnap()?.gameState as DeepTalkClientState | undefined;
        return (
          g?.activeTier === 'deep' &&
          g.currentCard?.card.source === 'custom' &&
          g.history.length === 1
        );
      });

      // 结束本晚篝火并校验战绩入库
      const finishRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'finish-session' }, ack)
      );
      assert.equal(finishRes.ok, true);

      await waitFor(() => {
        const h = getHostSnap();
        return (
          h?.phase === 'ended' && (h.gameState as DeepTalkClientState | null)?.stage === 'finished'
        );
      });

      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=deep-talk`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsData = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string; winnerSummary: string }>;
      };
      assert.ok(recordsData.records.length >= 1);
      assert.equal(recordsData.records[0]?.gameId, 'deep-talk');
      assert.match(recordsData.records[0]?.winnerSummary ?? '', /心动收藏 1 张/);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('单机同屏共享模式：无 AI Key 时自动降级本地深挖追问并支持席位改名与跳过券', async () => {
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
          title: '同屏篝火桌',
          gameId: 'deep-talk',
          entryPolicy: 'guest',
          password: '123456'
        })
      });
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
            name: '阿夏',
            avatar: '🔥'
          },
          ack
        )
      );
      await emitAck((ack) => host.emit('room:start', ack));

      await waitFor(() => {
        const s = getHostSnap()?.gameState as DeepTalkClientState | undefined;
        return s?.kind === 'deep-talk' && s.resolvedPlayMode === 'shared';
      });

      await emitAck((ack) =>
        host.emit(
          'game:action',
          { type: 'rename-seat', payload: { seatIndex: 1, name: '小禾' } },
          ack
        )
      );
      await emitAck((ack) => host.emit('game:action', { type: 'flip-card' }, ack));
      await emitAck((ack) => host.emit('game:action', { type: 'request-ai-followup' }, ack));

      await waitFor(() => {
        const s = getHostSnap()?.gameState as DeepTalkClientState | undefined;
        return (
          s?.seats[1].name === '小禾' &&
          s.currentCard?.followupLoading === false &&
          s.currentCard.followups.length === 1 &&
          s.currentCard.followups[0]?.origin === 'local'
        );
      });

      const beforeId = (getHostSnap()?.gameState as DeepTalkClientState).currentCard?.card.id;
      await emitAck((ack) => host.emit('game:action', { type: 'use-skip' }, ack));
      await waitFor(() => {
        const s = getHostSnap()?.gameState as DeepTalkClientState | undefined;
        return s?.skippedCount === 1 && s.currentCard?.card.id !== beforeId;
      });
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
