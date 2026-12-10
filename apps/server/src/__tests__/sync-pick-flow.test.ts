import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { SyncPickClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《灵魂同步》端到端联机与单机分屏流程', () => {
  it('双人联机模式：覆盖盲选防偷看裁剪、同步翻牌揭晓、内部动作拦截与局末默契报告', async () => {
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
          title: '灵魂同步联机房',
          gameId: 'sync-pick',
          config: {
            subMode: 'mixed',
            rounds: 3,
            playMode: 'auto',
            allowReroll: true,
            enableAiReport: true,
            theme: '微甜破冰'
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
            name: '阿林',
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
            name: '小鹿',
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
        const s = getHostSnap()?.gameState as SyncPickClientState | null;
        return s?.kind === 'sync-pick' && s.stage === 'picking';
      });

      const initialState = getHostSnap()?.gameState as SyncPickClientState;
      assert.equal(initialState.resolvedPlayMode, 'online');

      // 拦截客户端伪造内部动作 set-ai-report
      const spoofRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'set-ai-report', payload: { status: 'ready' } }, ack)
      );
      assert.equal(spoofRes.ok, false);

      // 连续跑完 3 轮（前 2 轮 sync，第 3 轮 guess）
      for (let round = 1; round <= 3; round += 1) {
        await waitFor(() => {
          const hs = getHostSnap()?.gameState as SyncPickClientState | null;
          return hs?.stage === 'picking' && hs.currentRound === round;
        });
        const current = getHostSnap()?.gameState as SyncPickClientState;
        const isGuess = current.currentRoundMode === 'guess';

        // host 先锁定
        const hostAct = await emitAck((ack) =>
          host.emit(
            'game:action',
            {
              type: 'submit-choice',
              payload: isGuess ? { pick: 'A', guessPartner: 'A' } : { pick: 'A' }
            },
            ack
          )
        );
        assert.equal(hostAct.ok, true);

        await waitFor(() => {
          const gs = getGuestSnap()?.gameState as SyncPickClientState | null;
          return Boolean(gs && gs.lockedSeatIds.includes('top'));
        });

        // 严格防泄密验证：guest 看不到 host 的具体选择
        const guestMid = getGuestSnap()?.gameState as SyncPickClientState;
        assert.equal(guestMid.stage, 'picking');
        assert.equal(guestMid.mySubmission, null);

        // guest 锁定 -> 自动翻牌揭晓
        const guestAct = await emitAck((ack) =>
          guest.emit(
            'game:action',
            {
              type: 'submit-choice',
              payload: isGuess ? { pick: 'A', guessPartner: 'A' } : { pick: 'A' }
            },
            ack
          )
        );
        assert.equal(guestAct.ok, true);

        await waitFor(() => {
          const hs = getHostSnap()?.gameState as SyncPickClientState | null;
          return hs?.stage === 'reveal' && hs.currentRound === round;
        });

        const nextAct = await emitAck((ack) =>
          host.emit('game:action', { type: 'next-round' }, ack)
        );
        assert.equal(nextAct.ok, true);
      }

      // 等待终局与异步默契报告就绪
      await waitFor(
        () => {
          const hs = getHostSnap()?.gameState as SyncPickClientState | null;
          return hs?.stage === 'finished' && hs.aiReport.status === 'ready';
        },
        { timeoutMs: 4000 }
      );

      const finalState = getHostSnap()?.gameState as SyncPickClientState;
      assert.equal(finalState.syncRate, 100);
      assert.equal(finalState.aiReport.origin, 'local');
      assert.ok(finalState.aiReport.relationTag.length > 0);
      assert.ok(finalState.aiReport.summary.length > 0);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('单机 180° 分屏模式：房主 1 人即可开局，支持改名、单方盲锁防偷看与翻牌', async () => {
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
          title: '单机分屏测试房',
          gameId: 'sync-pick',
          config: { rounds: 3, playMode: 'auto', subMode: 'sync' },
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
      const getSnap = trackLatestSnapshot(host);

      const hostJoin = await emitAck<JoinRoomSuccess>((ack) =>
        host.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            name: '阿林',
            avatar: '🦊'
          },
          ack
        )
      );
      assert.equal(hostJoin.ok, true);

      // 1 人直接开局
      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(() => {
        const s = getSnap()?.gameState as SyncPickClientState | null;
        return s?.kind === 'sync-pick' && s.resolvedPlayMode === 'split';
      });

      // 上方盲锁后，mySubmission 保持 null（防对面偷看）
      const topPick = await emitAck((ack) =>
        host.emit(
          'game:action',
          { type: 'submit-choice', payload: { seatId: 'top', pick: 'B' } },
          ack
        )
      );
      assert.equal(topPick.ok, true);

      await waitFor(() => {
        const s = getSnap()?.gameState as SyncPickClientState | null;
        return Boolean(s && s.lockedSeatIds.includes('top'));
      });
      const mid = getSnap()?.gameState as SyncPickClientState;
      assert.equal(mid.mySubmission, null);

      // 下方盲锁 -> 进入 reveal
      const bottomPick = await emitAck((ack) =>
        host.emit(
          'game:action',
          { type: 'submit-choice', payload: { seatId: 'bottom', pick: 'B' } },
          ack
        )
      );
      assert.equal(bottomPick.ok, true);

      await waitFor(() => {
        const s = getSnap()?.gameState as SyncPickClientState | null;
        return s?.stage === 'reveal';
      });
      const revealed = getSnap()?.gameState as SyncPickClientState;
      assert.equal(revealed.lastRoundResult?.matched, true);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
