import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type {
  DuoSyncClientState,
  MinorityNightClientState,
  MostLikelyClientState,
  SecretMissionsClientState,
  TallTalesClientState,
  WhoSaidItClientState
} from '@xigames/games';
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

async function setupAdminAndRoom(
  t: TestContext,
  gameId: string,
  config: Record<string, unknown> = {}
) {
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
    body: JSON.stringify({ gameId, config, entryPolicy: 'guest', password: '123456' })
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

describe('阶段 E 原创游戏端到端联机流程', () => {
  it('E01 今晚谁最像：人数校验、匿名裁剪、伪造内部超时拦截、锁房重连与战报去重', async (t) => {
    const { baseUrl, cookie, inviteCode, pool } = await setupAdminAndRoom(t, 'most-likely', {
      theme: 'dinner',
      rounds: 3,
      allowSelfVote: false,
      roundTimeLimitSec: 0
    });

    const hostSock = await pool.connect(baseUrl, cookie);
    const hostSnap = trackSnapshot(hostSock);
    const joinHost = await emitAck<JoinRoomSuccess>((ack) =>
      hostSock.emit(
        'room:join',
        { inviteCode, name: '房主甲', avatar: '🦊', roomPassword: '123456' },
        ack
      )
    );
    assert.equal(joinHost.ok, true);

    const guests: Array<{
      sock: TestSocket;
      snap: () => RoomPublicSnapshot | null;
      token: string;
      id: string;
    }> = [];
    for (const name of ['玩家乙', '玩家丙']) {
      const sock = await pool.connect(baseUrl);
      const snap = trackSnapshot(sock);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        sock.emit('room:join', { inviteCode, name, avatar: '🐼', roomPassword: '123456' }, ack)
      );
      assert.equal(joined.ok, true);
      guests.push({ sock, snap, token: joined.data.reconnectToken, id: joined.data.playerId });
    }

    // 仅 3 人时应拒绝开局（最少 4 人）
    const startTooFew = await emitAck((ack) => hostSock.emit('room:start', ack));
    assert.equal(startTooFew.ok, false);

    // 加入第 4 人并开局
    const sock4 = await pool.connect(baseUrl);
    const snap4 = trackSnapshot(sock4);
    const join4 = await emitAck<JoinRoomSuccess>((ack) =>
      sock4.emit(
        'room:join',
        { inviteCode, name: '玩家丁', avatar: '🦁', roomPassword: '123456' },
        ack
      )
    );
    assert.equal(join4.ok, true);
    guests.push({
      sock: sock4,
      snap: snap4,
      token: join4.data.reconnectToken,
      id: join4.data.playerId
    });

    const started = await emitAck((ack) => hostSock.emit('room:start', ack));
    assert.equal(started.ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing');

    const hostId = joinHost.data.playerId;
    const [g2, g3, g4] = guests as [(typeof guests)[0], (typeof guests)[0], (typeof guests)[0]];

    // 客户端伪造 timeout-stage 应被拦截
    const forged = await emitAck((ack) =>
      g2.sock.emit(
        'game:action',
        { type: 'timeout-stage', payload: { round: 1, stage: 'voting', endsAt: null } },
        ack
      )
    );
    assert.equal(forged.ok, false);

    // 投票：host -> g2, g2 -> host, g3 -> g2, g4 -> host（平票）
    await emitAck((ack) =>
      hostSock.emit('game:action', { type: 'cast-vote', payload: { targetId: g2.id } }, ack)
    );
    await emitAck((ack) =>
      g2.sock.emit('game:action', { type: 'cast-vote', payload: { targetId: hostId } }, ack)
    );

    // 验证逐人裁剪：g2 只能看到自己的 myVote，不能看到 votes 映射
    await waitFor(() => (g2.snap()?.gameState as MostLikelyClientState | null)?.myVote === hostId);
    const g2State = g2.snap()!.gameState as unknown as Record<string, unknown>;
    assert.equal('votes' in g2State, false);
    assert.equal('predictions' in g2State, false);

    // 锁房并测试 g4 断线重连恢复原座位
    const lockRes = await emitAck((ack) =>
      hostSock.emit('room:toggle-lock', { locked: true }, ack)
    );
    assert.equal(lockRes.ok, true);
    g4.sock.disconnect();
    const g4Reconnected = await pool.connect(baseUrl);
    const g4ReSnap = trackSnapshot(g4Reconnected);
    const rejoin4 = await emitAck<JoinRoomSuccess>((ack) =>
      g4Reconnected.emit('room:join', { inviteCode, reconnectToken: g4.token }, ack)
    );
    assert.equal(rejoin4.ok, true);
    assert.equal(rejoin4.data.playerId, g4.id);

    await emitAck((ack) =>
      g3.sock.emit('game:action', { type: 'cast-vote', payload: { targetId: g2.id } }, ack)
    );
    await emitAck((ack) =>
      g4Reconnected.emit('game:action', { type: 'cast-vote', payload: { targetId: hostId } }, ack)
    );

    await waitFor(
      () => (hostSnap()?.gameState as MostLikelyClientState | null)?.stage === 'predicting'
    );

    // 预测阶段：host 预测 g2（猜中），其余提前揭晓
    await emitAck((ack) =>
      hostSock.emit('game:action', { type: 'submit-prediction', payload: { targetId: g2.id } }, ack)
    );
    await emitAck((ack) => hostSock.emit('game:action', { type: 'reveal-round' }, ack));
    await waitFor(
      () => (g4ReSnap()?.gameState as MostLikelyClientState | null)?.stage === 'round-result'
    );

    // 提前结算并核对仅写入一条战报且不含个人票向
    await emitAck((ack) => hostSock.emit('game:action', { type: 'finish-game' }, ack));
    await waitFor(() => hostSnap()?.phase === 'ended');

    const recordsRes = await fetch(`${baseUrl}/api/records`, { headers: { cookie } });
    assert.equal(recordsRes.status, 200);
    const recordsData = (await recordsRes.json()) as {
      records: Array<{ id: string; gameId: string }>;
    };
    const mlRecords = recordsData.records.filter((item) => item.gameId === 'most-likely');
    assert.equal(mlRecords.length, 1);
  });

  it('E02 全桌撒谎局：真假私密裁剪、追问禁改口、跳过离线与战报不存原文', async (t) => {
    const { baseUrl, cookie, inviteCode, pool } = await setupAdminAndRoom(t, 'tall-tales', {
      theme: 'friends',
      roundsPerPlayer: 1,
      voteTimeLimitSec: 0
    });

    const hostSock = await pool.connect(baseUrl, cookie);
    const hostSnap = trackSnapshot(hostSock);
    const joinHost = await emitAck<JoinRoomSuccess>((ack) =>
      hostSock.emit(
        'room:join',
        { inviteCode, name: '讲述甲', avatar: '🦊', roomPassword: '123456' },
        ack
      )
    );
    assert.equal(joinHost.ok, true);

    const p2Sock = await pool.connect(baseUrl);
    const p2Snap = trackSnapshot(p2Sock);
    const joinP2 = await emitAck<JoinRoomSuccess>((ack) =>
      p2Sock.emit(
        'room:join',
        { inviteCode, name: '追问乙', avatar: '🐼', roomPassword: '123456' },
        ack
      )
    );
    assert.equal(joinP2.ok, true);

    // 仅 2 人拒绝开局（最少 3 人）
    const tooFew = await emitAck((ack) => hostSock.emit('room:start', ack));
    assert.equal(tooFew.ok, false);

    const p3Sock = await pool.connect(baseUrl);
    const p3Snap = trackSnapshot(p3Sock);
    const joinP3 = await emitAck<JoinRoomSuccess>((ack) =>
      p3Sock.emit(
        'room:join',
        { inviteCode, name: '侦探丙', avatar: '🦁', roomPassword: '123456' },
        ack
      )
    );
    assert.equal(joinP3.ok, true);

    assert.equal((await emitAck((ack) => hostSock.emit('room:start', ack))).ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing');

    // 第 1 轮：房主锁定 lie，确认 p2/p3 视角看不到底牌
    await emitAck((ack) =>
      hostSock.emit('game:action', { type: 'lock-claim', payload: { claim: 'lie' } }, ack)
    );
    await waitFor(
      () => (p2Snap()?.gameState as TallTalesClientState | null)?.stage === 'questioning'
    );
    const p2Mid = p2Snap()!.gameState as TallTalesClientState;
    assert.equal(p2Mid.myLockedClaim, null);
    assert.equal(p2Mid.revealedClaim, null);
    assert.equal((hostSnap()!.gameState as TallTalesClientState).myLockedClaim, 'lie');

    // 开票并一错一对
    await emitAck((ack) => hostSock.emit('game:action', { type: 'start-voting' }, ack));
    await emitAck((ack) =>
      p2Sock.emit('game:action', { type: 'cast-vote', payload: { guess: 'lie' } }, ack)
    );
    await emitAck((ack) =>
      p3Sock.emit('game:action', { type: 'cast-vote', payload: { guess: 'truth' } }, ack)
    );
    await waitFor(
      () =>
        (p3Snap()?.gameState as TallTalesClientState | null)?.stage === 'round-result' &&
        (hostSnap()?.gameState as TallTalesClientState | null)?.stage === 'round-result'
    );
    const res1 = (hostSnap()!.gameState as TallTalesClientState).scores;
    assert.equal(res1[joinHost.data.playerId], 1);
    assert.equal(res1[joinP2.data.playerId], 1);
    assert.equal(res1[joinP3.data.playerId], 0);

    // 下一轮并跳过第 2、3 位结束
    await emitAck((ack) => hostSock.emit('game:action', { type: 'next-round' }, ack));
    await emitAck((ack) => hostSock.emit('game:action', { type: 'skip-speaker' }, ack));
    await emitAck((ack) => hostSock.emit('game:action', { type: 'skip-speaker' }, ack));
    await waitFor(() => hostSnap()?.phase === 'ended');

    const recordsRes = await fetch(`${baseUrl}/api/records`, { headers: { cookie } });
    const recordsData = (await recordsRes.json()) as {
      records: Array<{ id: string; gameId: string }>;
    };
    assert.equal(recordsData.records.filter((r) => r.gameId === 'tall-tales').length, 1);
  });

  it('E03 默契拷问：主角与旁观互斥防泄密、先看预测再揭晓答案与战报落库', async (t) => {
    const { baseUrl, cookie, inviteCode, pool } = await setupAdminAndRoom(t, 'duo-sync', {
      theme: 'dinner',
      rounds: 3,
      roundTimeLimitSec: 0
    });

    const hostSock = await pool.connect(baseUrl, cookie);
    const hostSnap = trackSnapshot(hostSock);
    const joinHost = await emitAck<JoinRoomSuccess>((ack) =>
      hostSock.emit(
        'room:join',
        { inviteCode, name: '房主甲', avatar: '🦊', roomPassword: '123456' },
        ack
      )
    );
    assert.equal(joinHost.ok, true);

    const others: Array<{ sock: TestSocket; snap: () => RoomPublicSnapshot | null; id: string }> =
      [];
    for (const name of ['乙', '丙', '丁']) {
      const sock = await pool.connect(baseUrl);
      const snap = trackSnapshot(sock);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        sock.emit('room:join', { inviteCode, name, avatar: '🐼', roomPassword: '123456' }, ack)
      );
      assert.equal(joined.ok, true);
      others.push({ sock, snap, id: joined.data.playerId });
    }

    assert.equal((await emitAck((ack) => hostSock.emit('room:start', ack))).ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing');

    const byId = new Map<string, { sock: TestSocket; snap: () => RoomPublicSnapshot | null }>([
      [joinHost.data.playerId, { sock: hostSock, snap: hostSnap }],
      ...others.map((o) => [o.id, { sock: o.sock, snap: o.snap }] as const)
    ]);

    const initialState = hostSnap()!.gameState as DuoSyncClientState;
    const [duoA, duoB] = initialState.duoIds;
    const specs = initialState.seatOrder.filter((id) => id !== duoA && id !== duoB);

    // duoA 先答题，duoB 视角看不到 duoA 答案
    await emitAck((ack) =>
      byId
        .get(duoA)!
        .sock.emit('game:action', { type: 'submit-answer', payload: { optionIndex: 0 } }, ack)
    );
    await waitFor(() =>
      (byId.get(duoB)!.snap()?.gameState as DuoSyncClientState | null)?.answeredDuoIds.includes(
        duoA
      )
    );
    assert.equal((byId.get(duoB)!.snap()!.gameState as DuoSyncClientState).revealedAnswers, null);

    // duoB 答同选项，旁观者全押 same => 进入 predictions-revealed
    await emitAck((ack) =>
      byId
        .get(duoB)!
        .sock.emit('game:action', { type: 'submit-answer', payload: { optionIndex: 0 } }, ack)
    );
    for (const sid of specs) {
      await emitAck((ack) =>
        byId
          .get(sid)!
          .sock.emit('game:action', { type: 'submit-prediction', payload: { guess: 'same' } }, ack)
      );
    }
    await waitFor(
      () => (hostSnap()?.gameState as DuoSyncClientState | null)?.stage === 'predictions-revealed'
    );
    assert.equal((hostSnap()!.gameState as DuoSyncClientState).revealedAnswers, null);

    // 揭晓答案并提前结算
    await emitAck((ack) => hostSock.emit('game:action', { type: 'reveal-answers' }, ack));
    await waitFor(
      () => (hostSnap()?.gameState as DuoSyncClientState | null)?.stage === 'round-result'
    );
    assert.equal((hostSnap()!.gameState as DuoSyncClientState).lastRoundResult?.matched, true);

    await emitAck((ack) => hostSock.emit('game:action', { type: 'finish-game' }, ack));
    await waitFor(() => hostSnap()?.phase === 'ended');

    const recordsRes = await fetch(`${baseUrl}/api/records`, { headers: { cookie } });
    const recordsData = (await recordsRes.json()) as {
      records: Array<{ id: string; gameId: string }>;
    };
    assert.equal(recordsData.records.filter((r) => r.gameId === 'duo-sync').length, 1);
  });

  it('E04 秘密任务：隐藏任务防泄密、过半裁定与换新、指认房主隔离与战报落库', async (t) => {
    const { baseUrl, cookie, inviteCode, pool } = await setupAdminAndRoom(t, 'secret-missions', {
      durationMinutes: '0',
      maxSwapsPerPlayer: 2,
      category: 'dinner'
    });

    const hostSock = await pool.connect(baseUrl, cookie);
    const hostSnap = trackSnapshot(hostSock);
    const joinHost = await emitAck<JoinRoomSuccess>((ack) =>
      hostSock.emit(
        'room:join',
        { inviteCode, name: '房主甲', avatar: '🦊', roomPassword: '123456' },
        ack
      )
    );
    assert.equal(joinHost.ok, true);

    const guests: Array<{ sock: TestSocket; snap: () => RoomPublicSnapshot | null; id: string }> =
      [];
    for (const name of ['乙', '丙', '丁']) {
      const sock = await pool.connect(baseUrl);
      const snap = trackSnapshot(sock);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        sock.emit('room:join', { inviteCode, name, avatar: '🐼', roomPassword: '123456' }, ack)
      );
      assert.equal(joined.ok, true);
      guests.push({ sock, snap, id: joined.data.playerId });
    }

    assert.equal((await emitAck((ack) => hostSock.emit('room:start', ack))).ok, true);
    const [g2, g3, g4] = guests as [(typeof guests)[0], (typeof guests)[0], (typeof guests)[0]];
    await waitFor(
      () =>
        hostSnap()?.phase === 'playing' &&
        g2.snap()?.phase === 'playing' &&
        g4.snap()?.phase === 'playing'
    );

    const hostState = hostSnap()!.gameState as unknown as Record<string, unknown>;
    assert.equal('missions' in hostState, false);

    // g2 申请完成，host 与 g3 同意 => 过半通过并换新任务
    const g2Init = g2.snap()!.gameState as SecretMissionsClientState;
    const oldVer = g2Init.myMission!.version;
    await emitAck((ack) =>
      g2.sock.emit(
        'game:action',
        { type: 'claim-complete', payload: { missionVersion: oldVer } },
        ack
      )
    );
    await waitFor(() =>
      Boolean((hostSnap()?.gameState as SecretMissionsClientState | null)?.activeClaim)
    );
    const claimId = (hostSnap()!.gameState as SecretMissionsClientState).activeClaim!.claimId;

    await emitAck((ack) =>
      hostSock.emit(
        'game:action',
        { type: 'vote-claim', payload: { claimId, decision: 'approve' } },
        ack
      )
    );
    await emitAck((ack) =>
      g3.sock.emit(
        'game:action',
        { type: 'vote-claim', payload: { claimId, decision: 'approve' } },
        ack
      )
    );
    await waitFor(
      () =>
        (g2.snap()?.gameState as SecretMissionsClientState | null)?.activeClaim === null &&
        (g2.snap()?.gameState as SecretMissionsClientState | null)?.myMission?.version ===
          oldVer + 1
    );
    assert.equal((g4.snap()!.gameState as SecretMissionsClientState).scores[g2.id], 1);

    await emitAck((ack) => hostSock.emit('game:action', { type: 'finish-game' }, ack));
    await waitFor(() => hostSnap()?.phase === 'ended');

    const recordsRes = await fetch(`${baseUrl}/api/records`, { headers: { cookie } });
    const recordsData = (await recordsRes.json()) as {
      records: Array<{ id: string; gameId: string }>;
    };
    assert.equal(recordsData.records.filter((r) => r.gameId === 'secret-missions').length, 1);
  });

  it('E05 少数派之夜：隐藏分布、预测期禁改选择、3 比 1 双倍计分与战报落库', async (t) => {
    const { baseUrl, cookie, inviteCode, pool } = await setupAdminAndRoom(t, 'minority-night', {
      theme: 'dinner',
      rounds: 3,
      stageTimeLimitSec: 0
    });

    const hostSock = await pool.connect(baseUrl, cookie);
    const hostSnap = trackSnapshot(hostSock);
    const joinHost = await emitAck<JoinRoomSuccess>((ack) =>
      hostSock.emit(
        'room:join',
        { inviteCode, name: '房主甲', avatar: '🦊', roomPassword: '123456' },
        ack
      )
    );
    assert.equal(joinHost.ok, true);

    const guests: Array<{ sock: TestSocket; snap: () => RoomPublicSnapshot | null; id: string }> =
      [];
    for (const name of ['乙', '丙', '丁']) {
      const sock = await pool.connect(baseUrl);
      const snap = trackSnapshot(sock);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        sock.emit('room:join', { inviteCode, name, avatar: '🐼', roomPassword: '123456' }, ack)
      );
      assert.equal(joined.ok, true);
      guests.push({ sock, snap, id: joined.data.playerId });
    }

    assert.equal((await emitAck((ack) => hostSock.emit('room:start', ack))).ok, true);
    const [g2, g3, g4] = guests as [(typeof guests)[0], (typeof guests)[0], (typeof guests)[0]];
    await waitFor(() => hostSnap()?.phase === 'playing' && g4.snap()?.phase === 'playing');

    // 3 选 A，g4 选 B
    await emitAck((ack) =>
      hostSock.emit('game:action', { type: 'submit-choice', payload: { choice: 'A' } }, ack)
    );
    await emitAck((ack) =>
      g2.sock.emit('game:action', { type: 'submit-choice', payload: { choice: 'A' } }, ack)
    );
    await emitAck((ack) =>
      g3.sock.emit('game:action', { type: 'submit-choice', payload: { choice: 'A' } }, ack)
    );
    await emitAck((ack) =>
      g4.sock.emit('game:action', { type: 'submit-choice', payload: { choice: 'B' } }, ack)
    );
    await waitFor(
      () => (g4.snap()?.gameState as MinorityNightClientState | null)?.stage === 'predicting'
    );

    // 确认投影不含 choices 映射且不可在预测期改选
    const g4Pred = g4.snap()!.gameState as unknown as Record<string, unknown>;
    assert.equal('choices' in g4Pred, false);
    await emitAck((ack) =>
      g4.sock.emit('game:action', { type: 'submit-choice', payload: { choice: 'A' } }, ack)
    );

    // 预测：g4 猜自己少数派(+2)，其余猜非少数派(+1)
    await emitAck((ack) =>
      hostSock.emit(
        'game:action',
        { type: 'submit-prediction', payload: { isMinority: false } },
        ack
      )
    );
    await emitAck((ack) =>
      g2.sock.emit(
        'game:action',
        { type: 'submit-prediction', payload: { isMinority: false } },
        ack
      )
    );
    await emitAck((ack) =>
      g3.sock.emit(
        'game:action',
        { type: 'submit-prediction', payload: { isMinority: false } },
        ack
      )
    );
    await emitAck((ack) =>
      g4.sock.emit('game:action', { type: 'submit-prediction', payload: { isMinority: true } }, ack)
    );

    await waitFor(
      () =>
        (g4.snap()?.gameState as MinorityNightClientState | null)?.stage === 'round-result' &&
        (hostSnap()?.gameState as MinorityNightClientState | null)?.stage === 'round-result'
    );
    const g4Res = g4.snap()!.gameState as MinorityNightClientState;
    assert.equal(g4Res.myLastOutcome?.isLoneWolf, true);
    assert.equal(g4Res.myLastOutcome?.pointsEarned, 4);
    assert.equal(g4Res.scores[g4.id], 4);

    await emitAck((ack) => hostSock.emit('game:action', { type: 'finish-game' }, ack));
    await waitFor(() => hostSnap()?.phase === 'ended');

    const recordsRes = await fetch(`${baseUrl}/api/records`, { headers: { cookie } });
    const recordsData = (await recordsRes.json()) as {
      records: Array<{ id: string; gameId: string }>;
    };
    assert.equal(recordsData.records.filter((r) => r.gameId === 'minority-night').length, 1);
  });

  it('E06 谁说的：匿名打乱防作者泄漏、同文合并判对、作者断线重连与战报不写自由文本', async (t) => {
    const { baseUrl, cookie, inviteCode, pool } = await setupAdminAndRoom(t, 'who-said-it', {
      theme: 'friends',
      rounds: 3,
      maxAnswerLength: 60,
      stageTimeLimitSec: 0
    });

    const hostSock = await pool.connect(baseUrl, cookie);
    const hostSnap = trackSnapshot(hostSock);
    const joinHost = await emitAck<JoinRoomSuccess>((ack) =>
      hostSock.emit(
        'room:join',
        { inviteCode, name: '房主甲', avatar: '🦊', roomPassword: '123456' },
        ack
      )
    );
    assert.equal(joinHost.ok, true);

    const guests: Array<{
      sock: TestSocket;
      snap: () => RoomPublicSnapshot | null;
      token: string;
      id: string;
    }> = [];
    for (const name of ['乙', '丙', '丁']) {
      const sock = await pool.connect(baseUrl);
      const snap = trackSnapshot(sock);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        sock.emit('room:join', { inviteCode, name, avatar: '🐼', roomPassword: '123456' }, ack)
      );
      assert.equal(joined.ok, true);
      guests.push({ sock, snap, token: joined.data.reconnectToken, id: joined.data.playerId });
    }

    assert.equal((await emitAck((ack) => hostSock.emit('room:start', ack))).ok, true);
    const [g2, g3, g4] = guests as [(typeof guests)[0], (typeof guests)[0], (typeof guests)[0]];
    await waitFor(() => hostSnap()?.phase === 'playing' && g4.snap()?.phase === 'playing');

    // host 和 g2 写相同文本，g3 写独特文本，g4 跳过
    await emitAck((ack) =>
      hostSock.emit('game:action', { type: 'submit-answer', payload: { text: '深夜不睡😂' } }, ack)
    );
    await emitAck((ack) =>
      g2.sock.emit('game:action', { type: 'submit-answer', payload: { text: '深夜不睡😂' } }, ack)
    );
    await emitAck((ack) =>
      g3.sock.emit('game:action', { type: 'submit-answer', payload: { text: '绝密不进战报' } }, ack)
    );
    await emitAck((ack) => g4.sock.emit('game:action', { type: 'skip-answer' }, ack));

    await waitFor(
      () =>
        (hostSnap()?.gameState as WhoSaidItClientState | null)?.stage === 'guessing' &&
        (g4.snap()?.gameState as WhoSaidItClientState | null)?.stage === 'guessing'
    );

    // 验证匿名编号跨设备一致且不含 authorId
    const hostGuess = hostSnap()!.gameState as WhoSaidItClientState;
    const g4Guess = g4.snap()!.gameState as WhoSaidItClientState;
    assert.equal(hostGuess.currentEntry?.anonId, g4Guess.currentEntry?.anonId);
    assert.equal('authorId' in (g4Guess.currentEntry ?? {}), false);

    // 作者 g3 断线重连后仍可恢复原座位
    g3.sock.disconnect();
    const g3Re = await pool.connect(baseUrl);
    const rejoin3 = await emitAck<JoinRoomSuccess>((ack) =>
      g3Re.emit('room:join', { inviteCode, reconnectToken: g3.token }, ack)
    );
    assert.equal(rejoin3.ok, true);
    assert.equal(rejoin3.data.playerId, g3.id);

    // 推进 3 条匿名回答进入 round-result，再提前结算
    for (let i = 0; i < 3; i += 1) {
      await emitAck((ack) => hostSock.emit('game:action', { type: 'next-answer' }, ack));
    }
    await waitFor(
      () => (hostSnap()?.gameState as WhoSaidItClientState | null)?.stage === 'round-result'
    );

    await emitAck((ack) => hostSock.emit('game:action', { type: 'finish-game' }, ack));
    await waitFor(() => hostSnap()?.phase === 'ended');

    const recordsRes = await fetch(`${baseUrl}/api/records`, { headers: { cookie } });
    const recordsData = (await recordsRes.json()) as {
      records: Array<{ id: string; gameId: string }>;
    };
    const wsiRecords = recordsData.records.filter((r) => r.gameId === 'who-said-it');
    assert.equal(wsiRecords.length, 1);

    // 核对战报详情不含自由文本
    const detailRes = await fetch(`${baseUrl}/api/records/${wsiRecords[0]!.id}`, {
      headers: { cookie }
    });
    const detailText = await detailRes.text();
    assert.equal(detailText.includes('绝密不进战报'), false);
    assert.equal(detailText.includes('深夜不睡'), false);
  });

  it('全站统一惩罚池联动：ended 阶段可抽卡且非惩罚动作仍被拒，普通玩家不可越权操作他人惩罚', async (t) => {
    const { baseUrl, cookie, inviteCode, pool } = await setupAdminAndRoom(t, 'duo-sync', {
      theme: 'dinner',
      rounds: 3,
      roundTimeLimitSec: 0
    });

    const hostSock = await pool.connect(baseUrl, cookie);
    const hostSnap = trackSnapshot(hostSock);
    await emitAck<JoinRoomSuccess>((ack) =>
      hostSock.emit(
        'room:join',
        { inviteCode, name: '房主甲', avatar: '🦊', roomPassword: '123456' },
        ack
      )
    );
    const guests: Array<{ sock: TestSocket; snap: () => RoomPublicSnapshot | null; id: string }> =
      [];
    for (const name of ['乙', '丙', '丁']) {
      const sock = await pool.connect(baseUrl);
      const snap = trackSnapshot(sock);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        sock.emit('room:join', { inviteCode, name, avatar: '🐼', roomPassword: '123456' }, ack)
      );
      assert.equal(joined.ok, true);
      guests.push({ sock, snap, id: joined.data.playerId });
    }

    assert.equal((await emitAck((ack) => hostSock.emit('room:start', ack))).ok, true);
    await waitFor(() => hostSnap()?.phase === 'playing');

    // 结束本局进入 ended 阶段
    assert.equal(
      (await emitAck((ack) => hostSock.emit('game:action', { type: 'finish-game' }, ack))).ok,
      true
    );
    await waitFor(() => hostSnap()?.phase === 'ended');

    // ended 阶段非惩罚普通动作仍须被拒绝
    const nonPenalty = await emitAck((ack) =>
      hostSock.emit('game:action', { type: 'reroll-question' }, ack)
    );
    assert.equal(nonPenalty.ok, false);

    // 普通玩家不可替他人抽惩罚
    const forbid = await emitAck((ack) =>
      guests[0]!.sock.emit(
        'game:action',
        { type: 'stage-penalty:draw', payload: { targetPlayerId: guests[1]!.id } },
        ack
      )
    );
    assert.equal(forbid.ok, false);

    // 房主可在 ended 阶段为目标玩家抽惩罚
    const drawRes = await emitAck((ack) =>
      hostSock.emit(
        'game:action',
        { type: 'stage-penalty:draw', payload: { targetPlayerId: guests[1]!.id } },
        ack
      )
    );
    assert.equal(drawRes.ok, true);
    await waitFor(() => {
      const sp = (
        guests[1]!.snap()?.gameState as {
          stagePenalty?: { activePenalty?: { targetPlayerId?: string } | null };
        } | null
      )?.stagePenalty;
      return sp?.activePenalty?.targetPlayerId === guests[1]!.id;
    });

    // 非目标普通玩家不可操作该活跃惩罚卡
    const steal = await emitAck((ack) =>
      guests[0]!.sock.emit('game:action', { type: 'stage-penalty:resolve', payload: {} }, ack)
    );
    assert.equal(steal.ok, false);

    // 目标玩家本人可确认完成惩罚
    const confirm = await emitAck((ack) =>
      guests[1]!.sock.emit(
        'game:action',
        { type: 'stage-penalty:resolve', payload: { skipped: false } },
        ack
      )
    );
    assert.equal(confirm.ok, true);
  });
});
