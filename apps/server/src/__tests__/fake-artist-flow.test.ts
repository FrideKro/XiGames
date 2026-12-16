import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { FakeArtistClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《卧底画画》端到端联机对局与安全防窥流程', () => {
  it('覆盖建房、4人入房、一笔接力作画、防窥隔离、投票抓卧底反猜、断线重连恢复与内部动作拦截', async () => {
    const app = await createApp({
      aiFetcher: async () => {
        throw new Error('测试禁止外部 AI 请求');
      },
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
          title: '灵魂画手局',
          gameId: 'fake-artist',
          config: { rounds: 1, turnSeconds: 0, allowFakeGuess: true },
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
      const p2 = await pool.connect(baseUrl);
      const p3 = await pool.connect(baseUrl);
      const p4 = await pool.connect(baseUrl);

      const sockets = [host, p2, p3, p4];
      const getSnaps = sockets.map((s) => trackLatestSnapshot(s));
      const joinedList: JoinRoomSuccess[] = [];

      for (let i = 0; i < sockets.length; i += 1) {
        const sock = sockets[i]!;
        const res = await emitAck<JoinRoomSuccess>((ack) =>
          sock.emit(
            'room:join',
            {
              inviteCode: created.room.inviteCode,
              name: `画手${i + 1}`,
              avatar: '🎨',
              roomPassword: '123456'
            },
            ack
          )
        );
        assert.equal(res.ok, true);
        if (res.ok) joinedList.push(res.data);
      }

      for (const s of [p2, p3, p4]) {
        const ready = await emitAck((ack) => s.emit('room:toggle-ready', { ready: true }, ack));
        assert.equal(ready.ok, true);
      }

      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(() =>
        getSnaps.every((getSnap) => {
          const snap = getSnap();
          return (
            snap?.phase === 'playing' &&
            (snap.gameState as FakeArtistClientState | null)?.stage === 'drawing'
          );
        })
      );

      const playerSocketMap = new Map<string, TestSocket>();
      joinedList.forEach((j, idx) => {
        playerSocketMap.set(j.playerId, sockets[idx]!);
      });

      // 验证防窥：恰好 1 名卧底 myWord 为 null，其余 3 名平民有相同主题词
      const firstStates = joinedList.map(
        (_j, idx) => getSnaps[idx]?.()?.gameState as FakeArtistClientState
      );
      const fakeStates = firstStates.filter((s) => s.myRole === 'fake');
      const artistStates = firstStates.filter((s) => s.myRole === 'artist');
      assert.equal(fakeStates.length, 1);
      assert.equal(artistStates.length, 3);
      assert.equal(fakeStates[0]!.myWord, null);
      const secretWord = artistStates[0]!.myWord!;
      assert.ok(secretWord.length > 0);
      for (const st of artistStates) {
        assert.equal(st.myWord, secretWord);
      }

      // 禁止客户端直接发送内部 timeout-turn
      const forbiddenRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'timeout-turn' }, ack)
      );
      assert.equal(forbiddenRes.ok, false);
      if (!forbiddenRes.ok) {
        assert.equal(forbiddenRes.code, 'FORBIDDEN_ACTION');
      }

      // 非当前画手落笔应被拒绝（不增加 strokes）
      const initState = firstStates[0]!;
      assert.equal(initState.mode, 'classic');
      assert.notEqual(
        initState.turnOrder[0],
        joinedList[firstStates.findIndex((s) => s.myRole === 'fake')]!.playerId
      );
      const wrongDrawerId = initState.turnOrder.find((id) => id !== initState.currentDrawerId)!;
      const wrongDrawerSock = playerSocketMap.get(wrongDrawerId)!;
      await emitAck((ack) =>
        wrongDrawerSock.emit(
          'game:action',
          {
            type: 'submit-stroke',
            payload: {
              points: [
                [100, 100],
                [200, 200]
              ],
              width: 8
            }
          },
          ack
        )
      );
      await waitFor(
        () => (getSnaps[0]?.()?.gameState as FakeArtistClientState).strokes.length === 0
      );

      // 4 名玩家按顺序完成 1 轮作画
      for (let step = 0; step < 4; step += 1) {
        const current = getSnaps[0]?.()?.gameState as FakeArtistClientState;
        const drawerId = current.currentDrawerId!;
        const drawerSocket = playerSocketMap.get(drawerId)!;
        const strokeRes = await emitAck((ack) =>
          drawerSocket.emit(
            'game:action',
            {
              type: 'submit-stroke',
              payload: {
                points: [
                  [100 + step * 50, 120],
                  [220 + step * 50, 340]
                ],
                width: 8
              }
            },
            ack
          )
        );
        assert.equal(strokeRes.ok, true);
        await waitFor(
          () => (getSnaps[0]?.()?.gameState as FakeArtistClientState).strokes.length === step + 1
        );
      }

      await waitFor(() => (getSnaps[0]?.()?.gameState as FakeArtistClientState).stage === 'voting');
      assert.equal((getSnaps[0]?.()?.gameState as FakeArtistClientState).strokes.length, 4);

      assert.equal(
        (await emitAck((ack) => p2.emit('room:toggle-lock', { locked: true }, ack))).ok,
        false
      );
      assert.equal(
        (await emitAck((ack) => host.emit('room:toggle-lock', { locked: true }, ack))).ok,
        true
      );
      // 锁房后凭原座位重连，词卡与顺位不变
      const p2Join = joinedList[1]!;
      p2.disconnect();
      const p2Reconnected = await pool.connect(baseUrl);
      const rejoinRes = await emitAck<JoinRoomSuccess>((ack) =>
        p2Reconnected.emit(
          'room:join',
          {
            roomId: created.room.roomId,
            reconnectToken: p2Join.reconnectToken
          },
          ack
        )
      );
      assert.equal(rejoinRes.ok, true);
      if (rejoinRes.ok) {
        const reconnectedState = rejoinRes.data.snapshot.gameState as FakeArtistClientState;
        assert.equal(reconnectedState.strokes.length, 4);
        assert.equal(reconnectedState.myRole, firstStates[1]!.myRole);
        assert.equal(reconnectedState.myWord, firstStates[1]!.myWord);
        assert.deepEqual(reconnectedState.turnOrder, initState.turnOrder);
      }
      playerSocketMap.set(p2Join.playerId, p2Reconnected);

      // 找出卧底并让全员投出卧底
      const fakeIdx = firstStates.findIndex((s) => s.myRole === 'fake');
      const fakePlayerId = joinedList[fakeIdx]!.playerId;
      const firstArtistId = joinedList.find((j) => j.playerId !== fakePlayerId)!.playerId;

      for (const j of joinedList) {
        const sock = playerSocketMap.get(j.playerId)!;
        const targetPlayerId = j.playerId === fakePlayerId ? firstArtistId : fakePlayerId;
        const voteRes = await emitAck((ack) =>
          sock.emit(
            'game:action',
            {
              type: 'submit-vote',
              payload: { targetPlayerId }
            },
            ack
          )
        );
        assert.equal(voteRes.ok, true);
      }

      await waitFor(
        () => (getSnaps[0]?.()?.gameState as FakeArtistClientState).stage === 'fake-guess'
      );

      // 卧底精准反猜命中主题，绝地翻盘
      const fakeSock = playerSocketMap.get(fakePlayerId)!;
      const guessRes = await emitAck((ack) =>
        fakeSock.emit(
          'game:action',
          {
            type: 'submit-fake-guess',
            payload: { guess: secretWord }
          },
          ack
        )
      );
      assert.equal(guessRes.ok, true);

      await waitFor(() => getSnaps[0]?.()?.phase === 'ended');
      const endSnap = getSnaps[0]?.();
      assert.ok(endSnap);
      const endState = endSnap.gameState as FakeArtistClientState;
      assert.equal(endState.stage, 'finished');
      assert.equal(endState.revealedSummary?.winner, 'fake');
      assert.equal(endState.revealedSummary?.secretWord, secretWord);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('支持相近词卧底模式、自定义出题与未精确反猜后的房主人工裁定', async () => {
    const app = await createApp({
      aiFetcher: async () => {
        throw new Error('测试禁止外部 AI 请求');
      },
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
          title: '相近词对决',
          gameId: 'fake-artist',
          config: {
            mode: 'similar-word',
            avoidFirstFake: 'auto',
            rounds: 1,
            turnSeconds: 0,
            allowFakeGuess: true,
            customWord: '埃菲尔铁塔',
            customFakeWord: '信号塔'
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
      const p2 = await pool.connect(baseUrl);
      const p3 = await pool.connect(baseUrl);
      const p4 = await pool.connect(baseUrl);
      const sockets = [host, p2, p3, p4];
      const getSnaps = sockets.map((s) => trackLatestSnapshot(s));
      const joinedList: JoinRoomSuccess[] = [];

      for (let i = 0; i < sockets.length; i += 1) {
        const res = await emitAck<JoinRoomSuccess>((ack) =>
          sockets[i]!.emit(
            'room:join',
            {
              inviteCode: created.room.inviteCode,
              name: `玩家${i + 1}`,
              avatar: '🎨',
              roomPassword: '123456'
            },
            ack
          )
        );
        assert.equal(res.ok, true);
        if (res.ok) joinedList.push(res.data);
      }

      for (const s of [p2, p3, p4]) {
        await emitAck((ack) => s.emit('room:toggle-ready', { ready: true }, ack));
      }
      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(() =>
        getSnaps.every((g) => (g()?.gameState as FakeArtistClientState | null)?.stage === 'drawing')
      );

      // 安全防泄密：非房主玩家的 snapshot.gameConfig 严禁包含自定义平民词与卧底词
      for (let i = 1; i < getSnaps.length; i += 1) {
        const guestCfg = getSnaps[i]?.()?.gameConfig as Record<string, unknown> | undefined;
        assert.equal(guestCfg?.customWord, undefined);
        assert.equal(guestCfg?.customFakeWord, undefined);
      }

      // 相近词模式开局全员 myRole === 'unknown'，3人拿平民词，1人拿卧底词
      const initStates = joinedList.map(
        (_j, idx) => getSnaps[idx]?.()?.gameState as FakeArtistClientState
      );
      assert.equal(
        initStates.every((s) => s.myRole === 'unknown'),
        true
      );
      assert.equal(initStates.filter((s) => s.myWord === '埃菲尔铁塔').length, 3);
      assert.equal(initStates.filter((s) => s.myWord === '信号塔').length, 1);

      for (const state of initStates) {
        assert.equal(state.mode, 'similar-word');
        assert.deepEqual(state.roundTurnOrder, initStates[0]!.turnOrder);
        assert.equal(state.currentDrawerId, state.turnOrder[0]);
        assert.equal(state.caughtFakePlayerId, null);
        assert.equal(state.revealedSummary, undefined);
        assert.ok(!('fakePlayerId' in state) && !('fakeWord' in state) && !('secretWord' in state));
      }
      // 禁止客户端伪造内部 apply-fake-guess-result
      const forbidden = await emitAck((ack) =>
        host.emit('game:action', { type: 'apply-fake-guess-result', payload: { guess: 'x' } }, ack)
      );
      assert.equal(forbidden.ok, false);
      if (!forbidden.ok) assert.equal(forbidden.code, 'FORBIDDEN_ACTION');

      // 房主快速跳过 4 人落笔进入投票
      for (let i = 0; i < 4; i += 1) {
        await emitAck((ack) => host.emit('game:action', { type: 'skip-turn' }, ack));
      }
      await waitFor(() => (getSnaps[0]?.()?.gameState as FakeArtistClientState).stage === 'voting');

      const fakeIdx = initStates.findIndex((s) => s.myWord === '信号塔');
      const fakeId = joinedList[fakeIdx]!.playerId;
      const otherId = joinedList.find((j) => j.playerId !== fakeId)!.playerId;

      for (let i = 0; i < joinedList.length; i += 1) {
        const j = joinedList[i]!;
        await emitAck((ack) =>
          sockets[i]!.emit(
            'game:action',
            {
              type: 'submit-vote',
              payload: { targetPlayerId: j.playerId === fakeId ? otherId : fakeId }
            },
            ack
          )
        );
      }

      await waitFor(
        () => (getSnaps[0]?.()?.gameState as FakeArtistClientState).stage === 'fake-guess'
      );

      // 卧底反猜同义别名「巴黎铁塔」→ 进入房主裁定态
      const guessRes = await emitAck((ack) =>
        sockets[fakeIdx]!.emit(
          'game:action',
          { type: 'submit-fake-guess', payload: { guess: '巴黎铁塔' } },
          ack
        )
      );
      assert.equal(guessRes.ok, true);

      await waitFor(
        () =>
          (getSnaps[0]?.()?.gameState as FakeArtistClientState).pendingFakeGuess?.guess ===
          '巴黎铁塔'
      );

      // 防止卧底在房主裁定期间重复提交反猜试错
      const retryGuessRes = await emitAck((ack) =>
        sockets[fakeIdx]!.emit(
          'game:action',
          { type: 'submit-fake-guess', payload: { guess: '埃菲尔铁塔' } },
          ack
        )
      );
      assert.equal(retryGuessRes.ok, false);
      if (!retryGuessRes.ok) assert.equal(retryGuessRes.code, 'ALREADY_SUBMITTED');

      // 房主一键裁定算猜中
      const judgeRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'judge-fake-guess', payload: { accepted: true } }, ack)
      );
      assert.equal(judgeRes.ok, true);

      await waitFor(() => getSnaps[0]?.()?.phase === 'ended');
      const endState = getSnaps[0]?.()?.gameState as FakeArtistClientState;
      assert.equal(endState.revealedSummary?.winner, 'fake');
      assert.equal(endState.revealedSummary?.fakeWord, '信号塔');
      assert.equal(endState.revealedSummary?.fakeGuess?.judgedBy, 'manual');
      const duplicate = await emitAck((ack) =>
        host.emit('game:action', { type: 'judge-fake-guess', payload: { accepted: true } }, ack)
      );
      assert.equal(duplicate.ok, false);
      const records = await fetch(`${baseUrl}/api/records`, { headers: { cookie } });
      assert.equal(((await records.json()) as { total: number }).total, 1);

      // 原房重开后不沿用上一局的揭晓信息
      assert.equal((await emitAck((ack) => host.emit('room:restart', ack))).ok, true);
      await waitFor(() => getSnaps.every((g) => g()?.phase === 'playing'));
      for (const getSnap of getSnaps) {
        const fresh = getSnap()!.gameState as FakeArtistClientState;
        assert.equal(fresh.myRole, 'unknown');
        assert.equal(fresh.revealedSummary, undefined);
      }
      assert.equal((await emitAck((ack) => host.emit('room:return-lobby', ack))).ok, true);
      const config = {
        mode: 'similar-word',
        customWord: '灯塔',
        customFakeWord: '灯 塔！',
        avoidFirstFake: 'auto'
      };
      assert.equal(
        (await emitAck((ack) => p2.emit('room:update-config', { config }, ack))).ok,
        false
      );
      assert.equal(
        (await emitAck((ack) => host.emit('room:update-config', { config }, ack))).ok,
        true
      );
      for (const socket of [p2, p3, p4])
        assert.equal(
          (await emitAck((ack) => socket.emit('room:toggle-ready', { ready: true }, ack))).ok,
          true
        );
      assert.equal((await emitAck((ack) => host.emit('room:start', ack))).ok, true);
      await waitFor(() =>
        getSnaps.every((g) => (g()?.gameState as FakeArtistClientState | null)?.mode === 'classic')
      );
      const fallback = getSnaps.map((g) => g()!.gameState as FakeArtistClientState);
      const first = joinedList.findIndex((j) => j.playerId === fallback[0]!.turnOrder[0]);
      assert.equal(fallback[first]!.myRole, 'artist');
      assert.equal(fallback[first]!.myWord, '灯塔');
      assert.equal(fallback.filter((s) => s.myRole === 'fake' && s.myWord === null).length, 1);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('C05 同时盲画端到端：独立交稿隔离、禁止按 playerId 反查作者、锁房重连稳定编号与多画布战报落库', async () => {
    const app = await createApp({
      aiFetcher: async () => {
        throw new Error('测试禁止外部 AI 请求');
      },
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
          title: '盲画展局',
          gameId: 'fake-artist',
          config: {
            canvasStyle: 'simultaneous-blind',
            turnSeconds: 60,
            allowFakeGuess: false,
            customWord: '电风扇'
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

      const sockets = [
        await pool.connect(baseUrl, cookie),
        await pool.connect(baseUrl),
        await pool.connect(baseUrl),
        await pool.connect(baseUrl)
      ];
      const getSnaps = sockets.map((s) => trackLatestSnapshot(s));
      const joinedList: JoinRoomSuccess[] = [];
      for (let i = 0; i < sockets.length; i += 1) {
        const res = await emitAck<JoinRoomSuccess>((ack) =>
          sockets[i]!.emit(
            'room:join',
            {
              inviteCode: created.room.inviteCode,
              name: `盲画手${i + 1}`,
              avatar: '🖌️',
              roomPassword: '123456'
            },
            ack
          )
        );
        assert.equal(res.ok, true);
        if (res.ok) joinedList.push(res.data);
      }

      const host = sockets[0]!;
      assert.equal(
        (await emitAck((ack) => host.emit('room:toggle-lock', { locked: true }, ack))).ok,
        true
      );
      assert.equal((await emitAck((ack) => host.emit('room:start', ack))).ok, true);
      await waitFor(() =>
        getSnaps.every((g) => (g()?.gameState as FakeArtistClientState | null)?.stage === 'drawing')
      );

      // 前 3 人交稿，校验锁定前他人看不到作品且看不到他人已交名单
      for (let i = 0; i < 3; i += 1) {
        const res = await emitAck((ack) =>
          sockets[i]!.emit(
            'game:action',
            {
              type: 'submit-blind-canvas',
              payload: {
                strokes: [
                  {
                    color: '#2B2118',
                    width: 8,
                    points: [
                      [100 + i * 20, 100],
                      [300 + i * 20, 300]
                    ]
                  }
                ]
              }
            },
            ack
          )
        );
        assert.equal(res.ok, true);
      }
      await waitFor(
        () =>
          (getSnaps[3]?.()?.gameState as FakeArtistClientState | null)?.blindSubmittedCount === 3
      );
      const p4Drawing = getSnaps[3]?.()?.gameState as FakeArtistClientState;
      assert.equal(p4Drawing.blindArtworks.length, 0);
      assert.deepEqual(p4Drawing.blindSubmittedPlayerIds, []);

      // 第 4 人交稿，全员进入匿名画展投票
      const lastSub = await emitAck((ack) =>
        sockets[3]!.emit(
          'game:action',
          {
            type: 'submit-blind-canvas',
            payload: {
              strokes: [
                {
                  color: '#2B2118',
                  width: 8,
                  points: [
                    [200, 200],
                    [450, 450]
                  ]
                }
              ]
            }
          },
          ack
        )
      );
      assert.equal(lastSub.ok, true);
      await waitFor(() =>
        getSnaps.every((g) => (g()?.gameState as FakeArtistClientState | null)?.stage === 'voting')
      );

      const p1Voting = getSnaps[0]?.()?.gameState as FakeArtistClientState;
      assert.equal(p1Voting.blindArtworks.length, 4);
      assert.ok(p1Voting.blindArtworks.every((a) => a.playerId === null));
      const initialCodes = p1Voting.blindArtworks.map((a) => `${a.id}:${a.code}`);

      // 恶意按真实 playerId 投票反查作者必须被私有拒绝
      const probeVote = await emitAck((ack) =>
        host.emit(
          'game:action',
          { type: 'submit-vote', payload: { targetPlayerId: joinedList[1]!.playerId } },
          ack
        )
      );
      assert.equal(probeVote.ok, false);

      // 锁房重连后匿名作品编号顺序完全一致
      sockets[1]!.disconnect();
      const p2Reconnected = await pool.connect(baseUrl);
      const p2Snap = trackLatestSnapshot(p2Reconnected);
      const rejoin = await emitAck<JoinRoomSuccess>((ack) =>
        p2Reconnected.emit(
          'room:join',
          { roomId: created.room.roomId, reconnectToken: joinedList[1]!.reconnectToken },
          ack
        )
      );
      assert.equal(rejoin.ok, true);
      if (rejoin.ok) {
        const rs = rejoin.data.snapshot.gameState as FakeArtistClientState;
        assert.deepEqual(
          rs.blindArtworks.map((a) => `${a.id}:${a.code}`),
          initialCodes
        );
      }
      sockets[1] = p2Reconnected;
      getSnaps[1] = p2Snap;

      // 每人票选最佳并按匿名作品 ID 投票直至结束
      for (let i = 0; i < sockets.length; i += 1) {
        const view = (
          i === 1 && rejoin.ok ? rejoin.data.snapshot.gameState : getSnaps[i]?.()?.gameState
        ) as FakeArtistClientState;
        const otherArt = view.blindArtworks.find((a) => !a.isMine)!;
        const bestRes = await emitAck((ack) =>
          sockets[i]!.emit(
            'game:action',
            { type: 'pick-best-artwork', payload: { targetId: otherArt.id } },
            ack
          )
        );
        assert.equal(bestRes.ok, true);
        const voteRes = await emitAck((ack) =>
          sockets[i]!.emit(
            'game:action',
            { type: 'submit-vote', payload: { targetArtworkId: otherArt.id } },
            ack
          )
        );
        assert.equal(voteRes.ok, true);
      }

      await waitFor(
        () => (getSnaps[0]?.()?.gameState as FakeArtistClientState | null)?.stage === 'finished'
      );
      const finished = getSnaps[0]?.()?.gameState as FakeArtistClientState;
      assert.ok((finished.revealedSummary?.awards.length ?? 0) >= 2);
      assert.ok(finished.blindArtworks.every((a) => typeof a.playerId === 'string'));

      // 校验战报落库包含 canvasStyle 与 blindArtworks
      const recordsRes = await fetch(`${baseUrl}/api/records?limit=5`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsBody = (await recordsRes.json()) as {
        ok: true;
        records: Array<{ id: string; gameId: string }>;
      };
      const rec = recordsBody.records.find((r) => r.gameId === 'fake-artist');
      assert.ok(rec);
      const detailRes = await fetch(`${baseUrl}/api/records/${rec!.id}`, {
        headers: { cookie }
      });
      const detailBody = (await detailRes.json()) as {
        ok: true;
        record: { result: { canvasStyle?: string; blindArtworks?: unknown[] } };
      };
      assert.equal(detailBody.record.result.canvasStyle, 'simultaneous-blind');
      assert.equal(detailBody.record.result.blindArtworks?.length, 4);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
