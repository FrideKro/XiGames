import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { DuoCipherClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《双人密码锁》端到端联机与单机记忆接力流程', () => {
  it('双人联机模式：视角严格裁剪、非操作者越权拦截、内部超时动作拦截与锁房断线重连', async () => {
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
          title: '密码锁拆弹房',
          gameId: 'duo-cipher',
          config: {
            difficulty: 'standard',
            totalStages: 4,
            swapRolesEachStage: true,
            memorizeSeconds: 8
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

      // 开局
      const startAck = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startAck.ok, true);

      await waitFor(() => {
        const s = getHostSnap()?.gameState as DuoCipherClientState | null;
        return s?.stage === 'briefing';
      });

      // 互换角色并启动第 1 关
      const swapAck = await emitAck((ack) => host.emit('game:action', { type: 'swap-roles' }, ack));
      assert.equal(swapAck.ok, true);

      const stageStartAck = await emitAck((ack) =>
        host.emit('game:action', { type: 'start-stage' }, ack)
      );
      assert.equal(stageStartAck.ok, true);

      await waitFor(() => {
        const hs = getHostSnap()?.gameState as DuoCipherClientState | null;
        const gs = getGuestSnap()?.gameState as DuoCipherClientState | null;
        return hs?.stage === 'defusing' && gs?.stage === 'defusing';
      });

      // 互换后 guest 为操作者，host 为提示者
      const hostView = getHostSnap()?.gameState as DuoCipherClientState;
      const guestView = getGuestSnap()?.gameState as DuoCipherClientState;
      assert.equal(hostView.myRole, 'guide');
      assert.equal(hostView.operatorPanel, null);
      assert.notEqual(hostView.guideManual, null);
      assert.equal(hostView.solutionSummary, null);

      assert.equal(guestView.myRole, 'operator');
      assert.notEqual(guestView.operatorPanel, null);
      assert.equal(guestView.guideManual, null);
      assert.equal(guestView.solutionSummary, null);

      // 提示者试图操作面板应保持状态不变（不改变 mistakes 且不推进进度）
      const beforeMistakes = guestView.mistakes;
      const illegalOp = await emitAck((ack) =>
        host.emit('game:action', { type: 'press-wire', payload: { wireIndex: 0 } }, ack)
      );
      assert.equal(illegalOp.ok, true);
      const afterGuestView = getGuestSnap()?.gameState as DuoCipherClientState;
      assert.equal(afterGuestView.mistakes, beforeMistakes);
      assert.equal(afterGuestView.stage, 'defusing');

      // 客户端直接伪造内部超时动作应被拦截
      const illegalInternal = await emitAck((ack) =>
        host.emit('game:action', { type: 'timeout-stage' }, ack)
      );
      assert.equal(illegalInternal.ok, false);

      // 锁房后 guest 断线凭 reconnectToken 恢复原操作者视角
      const lockAck = await emitAck((ack) => host.emit('room:toggle-lock', { locked: true }, ack));
      assert.equal(lockAck.ok, true);

      guest.disconnect();
      const guestReconnected = await pool.connect(baseUrl);
      const getReconnectedSnap = trackLatestSnapshot(guestReconnected);
      const rejoinAck = await emitAck<JoinRoomSuccess>((ack) =>
        guestReconnected.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            name: '小满',
            avatar: '🐰',
            reconnectToken: guestJoin.data.reconnectToken
          },
          ack
        )
      );
      assert.equal(rejoinAck.ok, true);

      await waitFor(() => {
        const s = getReconnectedSnap()?.gameState as DuoCipherClientState | null;
        return s?.stage === 'defusing' && s?.myRole === 'operator';
      });
      const rejoinedState = getReconnectedSnap()?.gameState as DuoCipherClientState;
      assert.notEqual(rejoinedState.operatorPanel, null);
      assert.equal(rejoinedState.guideManual, null);

      // 提前结算整局
      const finishAck = await emitAck((ack) =>
        host.emit('game:action', { type: 'finish-game' }, ack)
      );
      assert.equal(finishAck.ok, true);
      await waitFor(() => getHostSnap()?.phase === 'ended');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('单人单机记忆接力模式：memorize -> handoff 防窥 -> defusing -> peek-manual', async () => {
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
          title: '单机记忆接力房',
          gameId: 'duo-cipher',
          config: {
            difficulty: 'chill',
            totalStages: 3,
            swapRolesEachStage: true,
            memorizeSeconds: 8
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

      const hostJoin = await emitAck<JoinRoomSuccess>((ack) =>
        host.emit(
          'room:join',
          {
            inviteCode: created.room.inviteCode,
            roomPassword: '123456',
            name: '小鹿',
            avatar: '🦊'
          },
          ack
        )
      );
      assert.equal(hostJoin.ok, true);

      const startAck = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startAck.ok, true);

      await waitFor(() => {
        const s = getHostSnap()?.gameState as DuoCipherClientState | null;
        return s?.playMode === 'solo-relay' && s?.stage === 'briefing';
      });

      // 开始看图纸
      await emitAck((ack) => host.emit('game:action', { type: 'start-stage' }, ack));
      await waitFor(
        () => (getHostSnap()?.gameState as DuoCipherClientState | null)?.stage === 'memorize'
      );
      const memState = getHostSnap()?.gameState as DuoCipherClientState;
      assert.notEqual(memState.guideManual, null);
      assert.equal(memState.operatorPanel, null);

      // 结束看图 -> handoff 防窥
      await emitAck((ack) => host.emit('game:action', { type: 'finish-memorize' }, ack));
      await waitFor(
        () => (getHostSnap()?.gameState as DuoCipherClientState | null)?.stage === 'handoff'
      );
      const handoffState = getHostSnap()?.gameState as DuoCipherClientState;
      assert.equal(handoffState.guideManual, null);
      assert.equal(handoffState.operatorPanel, null);

      // 操作者接机 -> defusing
      await emitAck((ack) => host.emit('game:action', { type: 'confirm-handoff' }, ack));
      await waitFor(
        () => (getHostSnap()?.gameState as DuoCipherClientState | null)?.stage === 'defusing'
      );
      const defuseState = getHostSnap()?.gameState as DuoCipherClientState;
      assert.notEqual(defuseState.operatorPanel, null);
      assert.equal(defuseState.guideManual, null);
      assert.equal(defuseState.peekAvailable, true);

      // 紧急回看图纸
      await emitAck((ack) => host.emit('game:action', { type: 'peek-manual' }, ack));
      await waitFor(
        () => (getHostSnap()?.gameState as DuoCipherClientState | null)?.stage === 'memorize'
      );
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
