import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { SensoryDiceClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《微醺三面骰》端到端感官掷骰与筹码反制流程', () => {
  it('双人联机模式：私密屏蔽骰面、抛骰、攻守反转/升级筹码、自动升温与结算入库', async () => {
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
          title: '微醺三面骰测试房',
          gameId: 'sensory-dice',
          config: {
            playMode: 'online',
            scene: 'offline',
            startTemperature: 'sweet',
            autoEscalate: true,
            targetRounds: 4,
            enableConditionDice: true,
            tacticalChips: 3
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
        const gs = getHostSnap()?.gameState as SensoryDiceClientState | null;
        return gs?.kind === 'sensory-dice' && gs.stage === 'consent';
      });

      // 客端私密划掉一个具体部位骰面，房主看不到具体 ID
      await emitAck((ack) =>
        guest.emit(
          'game:action',
          { type: 'toggle-block-face', payload: { faceId: 'off-tgt-4' } },
          ack
        )
      );
      await waitFor(() => {
        const gs = getHostSnap()?.gameState as SensoryDiceClientState | null;
        return gs?.mergedBlockedCount === 1;
      });
      const hostConsent = getHostSnap()?.gameState as SensoryDiceClientState;
      assert.deepEqual(hostConsent.myBlockedFaceIds, []);

      // 双方确认共识
      await emitAck((ack) => host.emit('game:action', { type: 'confirm-consent' }, ack));
      await emitAck((ack) => guest.emit('game:action', { type: 'confirm-consent' }, ack));

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as SensoryDiceClientState | null;
        return gs?.stage === 'playing' && gs.turnPhase === 'ready-to-roll';
      });

      // 第 1 轮掷骰 + 客端攻守反转 + 完成
      await emitAck((ack) => host.emit('game:action', { type: 'roll-dice' }, ack));
      await waitFor(() => {
        const gs = getGuestSnap()?.gameState as SensoryDiceClientState | null;
        return gs?.turnPhase === 'rolled' && Boolean(gs.currentRoll);
      });
      await emitAck((ack) =>
        guest.emit('game:action', { type: 'use-chip', payload: { chipType: 'reverse-role' } }, ack)
      );
      await waitFor(() => {
        const gs = getHostSnap()?.gameState as SensoryDiceClientState | null;
        return Boolean(gs?.currentRoll?.reversed);
      });
      await emitAck((ack) => host.emit('game:action', { type: 'complete-round' }, ack));

      // 第 2 轮客端掷骰 + 完成 -> 自动升温到 flirt
      await waitFor(() => {
        const gs = getGuestSnap()?.gameState as SensoryDiceClientState | null;
        return gs?.completedRounds === 1 && gs.activeActorSeat === 'top';
      });
      await emitAck((ack) => guest.emit('game:action', { type: 'roll-dice' }, ack));
      await emitAck((ack) => guest.emit('game:action', { type: 'complete-round' }, ack));

      await waitFor(() => {
        const gs = getHostSnap()?.gameState as SensoryDiceClientState | null;
        return gs?.completedRounds === 2 && gs.currentTemperature === 'flirt';
      });

      // 提前温柔收官并校验对局记录入库
      await emitAck((ack) => host.emit('game:action', { type: 'finish-session' }, ack));
      await waitFor(() => {
        const gs = getHostSnap()?.gameState as SensoryDiceClientState | null;
        return gs?.stage === 'finished';
      });

      const recordsRes = await fetch(`${baseUrl}/api/records?gameId=sensory-dice`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsBody = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ gameId: string; winnerSummary: string }>;
      };
      assert.equal(recordsBody.records.length, 1);
      assert.ok(recordsBody.records[0]!.winnerSummary.includes('完成 2 轮感官剧本'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
