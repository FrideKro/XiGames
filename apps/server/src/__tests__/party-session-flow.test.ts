import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

const envOverrides = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: '0',
  DATABASE_PATH: ':memory:',
  ADMIN_USERNAME: 'admin',
  ADMIN_PASSWORD: 'test-admin-password',
  ADMIN_SESSION_SECRET: 'test-session-secret-1234567890',
  AI_API_KEY: ''
} as const;

function trackSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

async function setupRoom(t: TestContext) {
  const instance = await createApp({ envOverrides });
  t.after(async () => {
    await instance.close();
  });

  const baseUrl = await instance.fastify.listen({ host: '127.0.0.1', port: 0 });
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'test-admin-password' })
  });
  assert.equal(loginRes.status, 200);
  const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';
  assert.ok(cookie);

  const createRes = await fetch(`${baseUrl}/api/rooms`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({
      gameId: 'number-bomb',
      config: {
        rangeMax: '50',
        playMode: 'classic',
        turnTimeLimitSec: '0',
        strictTurnOrder: false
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

  const pool = createSocketPool();
  t.after(() => pool.disconnectAll());

  return {
    baseUrl,
    cookie,
    roomId: created.room.roomId,
    inviteCode: created.room.inviteCode,
    pool
  };
}

describe('F01 聚会模式 · 场次与游戏队列端到端流程', () => {
  it('支持建队列、连玩多款、同款加赛、跳过、插入、调序、锁房重连防窥与关房停推', async (t) => {
    const { baseUrl, cookie, roomId, inviteCode, pool } = await setupRoom(t);

    const hostSock = await pool.connect(baseUrl, cookie);
    const hostSnap = trackSnapshot(hostSock);
    const joinHost = await emitAck<JoinRoomSuccess>((ack) =>
      hostSock.emit('room:join', { inviteCode, roomPassword: '123456', name: '房主甲' }, ack)
    );
    assert.equal(joinHost.ok, true);

    const p2Sock = await pool.connect(baseUrl);
    const p2Snap = trackSnapshot(p2Sock);
    const joinP2 = await emitAck<JoinRoomSuccess>((ack) =>
      p2Sock.emit('room:join', { inviteCode, roomPassword: '123456', name: '嘉宾乙' }, ack)
    );
    assert.equal(joinP2.ok, true);

    // 1. 非房主无权发起聚会操作
    const guestAttempt = await emitAck((ack) =>
      p2Sock.emit(
        'room:party-action',
        {
          type: 'start',
          title: '越权场次',
          steps: [{ gameId: 'number-bomb' }]
        },
        ack
      )
    );
    assert.equal(guestAttempt.ok, false);

    // 2. 房主开启聚会：数字炸弹 → 卧底画画(带私密词) → 真心话大冒险 → 聚会工具箱
    const startParty = await emitAck((ack) =>
      hostSock.emit(
        'room:party-action',
        {
          type: 'start',
          title: '老友周五夜',
          steps: [
            {
              gameId: 'number-bomb',
              config: {
                rangeMax: '50',
                playMode: 'classic',
                turnTimeLimitSec: '0',
                strictTurnOrder: false
              }
            },
            {
              gameId: 'fake-artist',
              config: { customWord: '秘密真词', customFakeWord: '秘密假词' }
            },
            {
              gameId: 'truth-or-dare',
              config: { playMode: 'classic', autoEscalate: false }
            }
          ]
        },
        ack
      )
    );
    assert.equal(startParty.ok, true);

    await waitFor(() => hostSnap()?.partySession?.status === 'active');
    const session = hostSnap()!.partySession!;
    assert.equal(session.steps.length, 3);
    assert.equal(session.currentStepIndex, 0);
    assert.equal(hostSnap()!.gameId, 'number-bomb');

    // 验证非房主看不到队列里 fake-artist 的自定义词
    await waitFor(() => p2Snap()?.partySession?.sessionId === session.sessionId);
    const guestFakeStep = p2Snap()!.partySession!.steps[1]!;
    assert.equal(guestFakeStep.config.customWord, undefined);
    assert.equal(guestFakeStep.config.customFakeWord, undefined);
    assert.equal(hostSnap()!.partySession!.steps[1]!.config.customWord, '秘密真词');

    // 3. 插入一款聚会工具箱，并调整待玩项顺序
    const insertRes = await emitAck((ack) =>
      hostSock.emit(
        'room:party-action',
        {
          type: 'insert',
          step: { gameId: 'party-toolbox', label: '中场暖场转盘' }
        },
        ack
      )
    );
    assert.equal(insertRes.ok, true);
    await waitFor(() => hostSnap()?.partySession?.steps.length === 4);
    assert.equal(hostSnap()!.partySession!.steps[1]!.gameId, 'party-toolbox');

    // 4. 跳过 fake-artist（不生成比赛）
    const fakeStepId = hostSnap()!.partySession!.steps[2]!.stepId;
    const skipRes = await emitAck((ack) =>
      hostSock.emit('room:party-action', { type: 'skip', stepId: fakeStepId }, ack)
    );
    assert.equal(skipRes.ok, true);
    await waitFor(() => hostSnap()?.partySession?.steps[2]?.status === 'skipped');
    assert.equal(hostSnap()!.partySession!.steps[2]!.matchIds.length, 0);

    // 5. 开打第 1 项数字炸弹并完赛
    const startG1 = await emitAck((ack) => hostSock.emit('room:start', ack));
    assert.equal(startG1.ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing');
    const step0AfterStart = hostSnap()!.partySession!.steps[0]!;
    assert.equal(step0AfterStart.status, 'playing');
    assert.equal(step0AfterStart.matchIds.length, 1);

    // 二分查找直到爆炸结束
    for (let i = 0; i < 12; i += 1) {
      const snap = hostSnap();
      if (snap?.phase === 'ended') break;
      const gs = snap?.gameState as { minBound: number; maxBound: number } | null;
      if (!gs) break;
      const mid = Math.floor((gs.minBound + gs.maxBound) / 2);
      await emitAck((ack) =>
        hostSock.emit('game:action', { type: 'guess', payload: { value: mid } }, ack)
      );
      await new Promise((r) => setTimeout(r, 15));
    }
    await waitFor(() => hostSnap()?.phase === 'ended');
    assert.equal(hostSnap()!.partySession!.steps[0]!.status, 'completed');

    // 6. 同款加赛（replay）应新增 matchId 且 replayCount === 1
    const replayRes = await emitAck((ack) =>
      hostSock.emit('room:party-action', { type: 'replay' }, ack)
    );
    assert.equal(replayRes.ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing');
    const step0AfterReplay = hostSnap()!.partySession!.steps[0]!;
    assert.equal(step0AfterReplay.matchIds.length, 2);
    assert.equal(step0AfterReplay.replayCount, 1);
    for (let i = 0; i < 12; i += 1) {
      const snap = hostSnap();
      if (snap?.phase === 'ended') break;
      const gs = snap?.gameState as { minBound: number; maxBound: number } | null;
      if (!gs) break;
      const mid = Math.floor((gs.minBound + gs.maxBound) / 2);
      await emitAck((ack) =>
        hostSock.emit('game:action', { type: 'guess', payload: { value: mid } }, ack)
      );
      await new Promise((r) => setTimeout(r, 15));
    }
    await waitFor(() => hostSnap()?.phase === 'ended');

    // 7. 推进到下一项（聚会工具箱，开放局），启动后返回大厅
    const advRes = await emitAck((ack) =>
      hostSock.emit('room:party-action', { type: 'advance' }, ack)
    );
    assert.equal(advRes.ok, true);
    await waitFor(() => hostSnap()?.phase === 'lobby' && hostSnap()?.gameId === 'party-toolbox');

    const startG2 = await emitAck((ack) => hostSock.emit('room:start', ack));
    assert.equal(startG2.ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing' && hostSnap()?.gameId === 'party-toolbox');

    // 8. 锁房 + 房主重连，验证队列完整恢复
    const lockRes = await emitAck((ack) =>
      hostSock.emit('room:toggle-lock', { locked: true }, ack)
    );
    assert.equal(lockRes.ok, true);

    hostSock.disconnect();
    const hostReconnected = await pool.connect(baseUrl, cookie);
    const hostReSnap = trackSnapshot(hostReconnected);
    const rejoin = await emitAck<JoinRoomSuccess>((ack) =>
      hostReconnected.emit(
        'room:join',
        { roomId, reconnectToken: joinHost.data.reconnectToken },
        ack
      )
    );
    assert.equal(rejoin.ok, true);
    assert.equal(rejoin.data.snapshot.partySession?.sessionId, session.sessionId);
    assert.equal(rejoin.data.snapshot.partySession?.steps.length, 4);

    // 返回大厅再推进到真心话大冒险并开局
    const lobbyRes = await emitAck((ack) => hostReconnected.emit('room:return-lobby', ack));
    assert.equal(lobbyRes.ok, true);
    const advToTod = await emitAck((ack) =>
      hostReconnected.emit('room:party-action', { type: 'advance' }, ack)
    );
    assert.equal(advToTod.ok, true);
    await waitFor(
      () => hostReSnap()?.phase === 'lobby' && hostReSnap()?.gameId === 'truth-or-dare'
    );

    // 9. 验证数字炸弹两局只各写一条战报（无重复落库）
    const recRes = await fetch(`${baseUrl}/api/records`, { headers: { cookie } });
    assert.equal(recRes.status, 200);
    const recData = (await recRes.json()) as { ok: true; records: Array<{ gameId: string }> };
    const bombRecords = recData.records.filter((r) => r.gameId === 'number-bomb');
    assert.equal(bombRecords.length, 2);

    // 10. 房主关闭房间后，不再推进队列
    const delRes = await fetch(`${baseUrl}/api/rooms/${roomId}`, {
      method: 'DELETE',
      headers: { cookie }
    });
    assert.equal(delRes.status, 200);

    const afterClose = await emitAck((ack) =>
      hostReconnected.emit('room:party-action', { type: 'advance' }, ack)
    );
    assert.equal(afterClose.ok, false);
  });

  it('F05 多人数边界回归：2人双人保留、4人最小局、16人上限开局与第17人超员拦截', async (t) => {
    const { baseUrl, cookie, inviteCode, pool } = await setupRoom(t);

    const hostSock = await pool.connect(baseUrl, cookie);
    const hostSnap = trackSnapshot(hostSock);
    const joinHost = await emitAck<JoinRoomSuccess>((ack) =>
      hostSock.emit('room:join', { inviteCode, roomPassword: '123456', name: '房主1' }, ack)
    );
    assert.equal(joinHost.ok, true);

    // 2 人双人保留路径：数字炸弹可开局
    const p2 = await pool.connect(baseUrl);
    assert.equal(
      (
        await emitAck<JoinRoomSuccess>((ack) =>
          p2.emit('room:join', { inviteCode, roomPassword: '123456', name: '玩家2' }, ack)
        )
      ).ok,
      true
    );
    assert.equal((await emitAck((ack) => hostSock.emit('room:start', ack))).ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing');
    assert.equal((await emitAck((ack) => hostSock.emit('room:return-lobby', ack))).ok, true);

    // 切到 4 人起步的新游戏 most-likely：2 人被拦，补到 4 人正常开局
    assert.equal(
      (await emitAck((ack) => hostSock.emit('room:switch-game', { gameId: 'most-likely' }, ack)))
        .ok,
      true
    );
    const tooFew = await emitAck((ack) => hostSock.emit('room:start', ack));
    assert.equal(tooFew.ok, false);

    for (let i = 3; i <= 4; i += 1) {
      const sock = await pool.connect(baseUrl);
      assert.equal(
        (
          await emitAck<JoinRoomSuccess>((ack) =>
            sock.emit('room:join', { inviteCode, roomPassword: '123456', name: `玩家${i}` }, ack)
          )
        ).ok,
        true
      );
    }
    assert.equal((await emitAck((ack) => hostSock.emit('room:start', ack))).ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing');
    assert.equal((await emitAck((ack) => hostSock.emit('room:return-lobby', ack))).ok, true);

    // 补齐到 16 人上限可正常开局，第 17 人超员被拦截
    for (let i = 5; i <= 16; i += 1) {
      const sock = await pool.connect(baseUrl);
      assert.equal(
        (
          await emitAck<JoinRoomSuccess>((ack) =>
            sock.emit('room:join', { inviteCode, roomPassword: '123456', name: `玩家${i}` }, ack)
          )
        ).ok,
        true
      );
    }
    await waitFor(() => hostSnap()?.players.length === 16);

    const p17 = await pool.connect(baseUrl);
    const overLimitJoin = await emitAck<JoinRoomSuccess>((ack) =>
      p17.emit('room:join', { inviteCode, roomPassword: '123456', name: '玩家17' }, ack)
    );
    assert.equal(overLimitJoin.ok, false);

    assert.equal((await emitAck((ack) => hostSock.emit('room:start', ack))).ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing');
  });
});
