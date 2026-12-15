import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import type { GameRecordDetail, JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import {
  wavelengthSpectrumKey,
  type WavelengthClientState,
  type WavelengthServerState
} from '@xigames/games';
import { createApp } from '../app.js';
import { RoomManager } from '../rooms/RoomManager.js';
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

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《波长》端到端联机对局与防泄密流程', () => {
  for (const targetMode of ['classic', 'couple_meter'] as const) {
    it(`${targetMode} 无 seed 重开排除上一局实际展示和换过的题`, (t) => {
      const manager = new RoomManager();
      t.after(() => manager.dispose());
      const result = manager.createRoom({
        gameId: 'wavelength',
        ownerUserId: 'host',
        config: { targetMode, rounds: 1 }
      });
      assert.ok(result.ok);
      const { room } = result;
      for (const id of ['host', 'second']) {
        const joined = manager.joinRoom({
          socketId: id,
          payload: { inviteCode: room.inviteCode },
          session: { valid: true, role: 'user', userId: id, displayName: id }
        });
        assert.ok(joined.ok);
      }
      t.mock.method(Math, 'random', () => 0.25);
      const state = () => room.gameState as WavelengthServerState;
      assert.ok(manager.startGame('host').ok);
      const first = wavelengthSpectrumKey(state().currentSpectrum);
      assert.ok(manager.handleGameAction('host', { type: 'reroll-spectrum' }).ok);
      const second = wavelengthSpectrumKey(state().currentSpectrum);
      assert.notEqual(first, second);
      assert.deepEqual([...room.usedWavelengthSpectrums], [first, second]);
      manager.handleGameAction('host', {
        type: 'submit-clue',
        payload: { clue: '下班', targetValue: 60 }
      });
      manager.handleGameAction('host', { type: 'reveal-now' });
      manager.handleGameAction('host', { type: 'next-round' });
      assert.equal(room.phase, 'ended');
      assert.ok(manager.restartGame('host').ok);
      const next = state().spectrumPool.map(wavelengthSpectrumKey);
      assert.equal(new Set([first, second, ...next]).size, 4);
      assert.deepEqual([...room.usedWavelengthSpectrums], [first, second, next[0]]);
    });
  }

  it('AI 单批最多 28 张，过滤重复后补足 48 张，格式错误或超时回退本地', async (t) => {
    const generated = Array.from({ length: 30 }, (_, i) => ({ left: `左${i}`, right: `右${i}` }));
    const used = new Set([wavelengthSpectrumKey({ left: '冷', right: '热' })]);
    const prompts: string[] = [];
    const replies = [
      JSON.stringify({ spectrums: generated }),
      JSON.stringify({
        spectrums: [
          { left: '热', right: '冷' },
          generated[0],
          { left: '右0', right: '左0' },
          { left: '相同', right: '相同' }
        ]
      }),
      '非 JSON'
    ];
    const app = await createApp({
      envOverrides,
      aiFetcher: async (_, init) => {
        const body = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
        prompts.push(body.messages[1]!.content);
        const content = replies.shift();
        if (!content) throw new DOMException('模拟超时', 'TimeoutError');
        return Response.json({ choices: [{ message: { content } }] });
      }
    });
    t.after(() => app.close());
    const channel = app.aiConfigRepo.createChannel({
      name: '波长模拟',
      baseUrl: 'https://wavelength.invalid/v1',
      apiKey: 'mock'
    });
    app.aiConfigRepo.createModel({ channelId: channel.id, model: 'mock' });
    app.aiService.reloadConfig();
    for (const count of [28, 1, 0, 0]) {
      const seed = await app.aiService.resolveWavelengthSpectrums({
        roomId: 'wavelength',
        count: 48,
        themeRaw: '',
        excludeSpectrums: used
      });
      assert.equal(seed.origin, count ? 'ai' : 'ai-fallback');
      assert.equal(seed.aiSpectrumCount, count);
      const keys = seed.spectrums.map(wavelengthSpectrumKey);
      assert.equal(keys.length, 48);
      assert.equal(new Set(keys).size, 48);
      assert.ok(keys.every((key) => !used.has(key)));
      const generatedKeys = generated.map(wavelengthSpectrumKey);
      assert.deepEqual(keys.slice(0, count), generatedKeys.slice(0, count));
      assert.ok(keys.slice(count).every((key) => !generatedKeys.includes(key)));
    }
    assert.equal(prompts.length, 4);
    for (const prompt of prompts) assert.match(prompt, /请生成 28 组/);
  });

  async function startMultiplayer(t: TestContext, config: Record<string, unknown>, count: number) {
    const app = await createApp({
      envOverrides,
      aiFetcher: async () => {
        throw new Error('禁止外部 AI 请求');
      }
    });
    const pool = createSocketPool();
    t.after(async () => {
      pool.disconnectAll();
      await app.close();
    });
    const ai = t.mock.method(app.aiService, 'resolveWavelengthSpectrums');
    const baseUrl = await app.fastify.listen({ port: 0, host: '127.0.0.1' });
    const login = await app.fastify.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'admin', password: envOverrides.ADMIN_PASSWORD }
    });
    const cookie = login.cookies.map(({ name, value }) => `${name}=${value}`).join('; ');
    const created = await app.fastify.inject({
      method: 'POST',
      url: '/api/rooms',
      headers: { cookie },
      payload: {
        title: '认识我吗',
        gameId: 'wavelength',
        config,
        entryPolicy: 'guest',
        password: '123456'
      }
    });
    assert.equal(created.statusCode, 201);
    const { roomId, inviteCode } = created.json<{ room: { roomId: string; inviteCode: string } }>()
      .room;
    const room = app.roomManager.getRoom(roomId)!;
    const state = () => room.gameState as WavelengthServerState;
    const host = await pool.connect(baseUrl, cookie);
    const sockets = [host];
    const snaps = [trackLatestSnapshot(host)];
    const view = (i: number) => snaps[i]!()?.gameState as WavelengthClientState | null;
    const seats: JoinRoomSuccess[] = [];
    for (let i = 0; i < count; i++) {
      if (i) {
        const guest = await pool.connect(baseUrl);
        sockets.push(guest);
        snaps.push(trackLatestSnapshot(guest));
      }
      const socket = sockets[i]!;
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        socket.emit(
          'room:join',
          { inviteCode, roomPassword: '123456', name: `玩家${i + 1}`, avatar: '🦊' },
          ack
        )
      );
      assert.ok(joined.ok);
      seats.push(joined.data);
      if (i)
        assert.ok(
          (await emitAck((ack) => socket.emit('room:toggle-ready', { ready: true }, ack))).ok
        );
      if (i === 1) assert.equal((await emitAck((ack) => host.emit('room:start', ack))).ok, false);
    }
    assert.ok((await emitAck((ack) => host.emit('room:start', ack))).ok);
    await waitFor(() => view(0)?.stage === (config.targetMode === 'table' ? 'guessing' : 'clue'));
    const ref = () => ({
      matchId: state().matchId,
      expectedRound: state().currentRound,
      expectedReroll: state().rerollUsedInRound
    });
    const act = (i: number, type: string, extra: Record<string, unknown> = {}) =>
      emitAck((ack) =>
        sockets[i]!.emit('game:action', { type, payload: { ...ref(), ...extra } }, ack)
      );
    const reconnectGuest = async (i: number) => {
      sockets[i]!.disconnect();
      await waitFor(() => !room.players[i]!.online);
      const socket = await pool.connect(baseUrl);
      sockets[i] = socket;
      snaps[i] = trackLatestSnapshot(socket);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        socket.emit('room:join', { roomId, reconnectToken: seats[i]!.reconnectToken }, ack)
      );
      assert.ok(joined.ok);
      assert.equal(joined.data.playerId, seats[i]!.playerId);
      return waitFor(() => view(i));
    };
    const checkRecord = async () => {
      const recordId = room.currentMatchId;
      const detail = await app.fastify.inject({
        method: 'GET',
        url: `/api/records/${recordId}`,
        headers: { cookie }
      });
      assert.equal(detail.statusCode, 200);
      const { record } = detail.json<{ record: GameRecordDetail }>();
      const share = await app.fastify.inject({
        method: 'POST',
        url: '/api/shares',
        headers: { cookie },
        payload: { recordId }
      });
      assert.equal(share.statusCode, 201);
      const { code } = share.json<{ share: { code: string } }>().share;
      const published = await app.fastify.inject({ method: 'GET', url: `/api/s/${code}` });
      assert.equal(published.statusCode, 200);
      for (const body of [detail.body, published.body]) {
        assert.doesNotMatch(
          body,
          /"(?:authors|guesses|targetValue|myGuess|myAuthorGuess|partnerChoices|myPartnerChoice|history|relationships|values)":/
        );
      }
      return record;
    };
    return {
      app,
      cookie,
      host,
      room,
      state,
      view,
      ref,
      act,
      ai,
      seats,
      reconnectGuest,
      checkRecord
    };
  }

  it('know_me 五人局保护秘密刻度与锁定预测，分布后揭晓，提前或超时只结算已锁定值', async (t) => {
    const {
      app,
      cookie,
      host,
      room,
      state,
      view,
      ref,
      act,
      ai,
      seats,
      reconnectGuest,
      checkRecord
    } = await startMultiplayer(
      t,
      { targetMode: 'know_me', roundMode: 'standard', allowReroll: true },
      5
    );
    const first = ref();
    assert.ok(first.matchId);
    assert.equal(view(0)!.matchId, first.matchId);
    assert.ok(view(0)!.currentSpectrum.category);
    assert.equal(view(0)!.targetValue, null);
    assert.equal((await act(2, 'skip-clue')).ok, false);
    await act(2, 'reroll-spectrum');
    assert.equal(state().rerollUsedInRound, 0);
    await act(0, 'reroll-spectrum');
    assert.equal(room.usedWavelengthSpectrums.size, 2);
    await act(0, 'submit-clue', { ...first, targetValue: 68 });
    await act(0, 'submit-clue', { targetValue: 68.5 });
    await act(1, 'submit-clue', { targetValue: 68 });
    assert.equal(state().stage, 'clue');
    await act(0, 'submit-clue', { targetValue: 68 });
    assert.equal(
      (await act(1, 'timeout-guess', { expectedDeadline: state().phaseEndsAt })).ok,
      false
    );
    await act(1, 'reveal-now');
    await act(1, 'submit-guess', { value: 10 });
    await act(1, 'submit-guess', { value: 66 });
    await waitFor(() => view(2)?.lockedPlayerIds.length === 1);
    assert.equal(view(2)!.myGuess, null);
    assert.equal(view(2)!.distribution, undefined);
    assert.equal(view(2)!.targetValue, null);
    assert.ok((await emitAck((ack) => host.emit('room:toggle-lock', { locked: true }, ack))).ok);
    await act(1, 'set-partner', { playerId: seats[0]!.playerId });
    const reconnect = async (i: number) => {
      const snapshot = await reconnectGuest(i);
      assert.equal(snapshot.matchId, first.matchId);
      assert.equal(snapshot.targetValue, null);
      assert.equal(snapshot.lastRoundSummary, null);
      assert.deepEqual(snapshot.history, []);
      assert.ok(!('guesses' in snapshot));
      return snapshot;
    };
    const recovered = await reconnect(1);
    assert.equal(recovered.myGuess, 10);
    assert.equal(recovered.myPartnerChoice, seats[0]!.playerId);
    assert.ok(!view(0)!.myPartnerChoice);
    assert.ok(!('partnerChoices' in view(0)!));
    await act(0, 'set-partner', { playerId: seats[1]!.playerId });
    await act(2, 'submit-guess', { value: 75 });
    await act(3, 'submit-guess', { value: 50 });
    await act(4, 'submit-guess', { value: 90 });
    const distribution = await reconnect(2);
    assert.equal(distribution.stage, 'distribution');
    assert.deepEqual(distribution.distribution, [10, 50, 75, 90]);
    await act(1, 'reveal-answer');
    assert.equal(state().stage, 'distribution');
    await act(0, 'reveal-answer');
    await act(0, 'reveal-answer');
    await waitFor(() => view(2)?.stage === 'reveal');
    const revealed = view(2)!;
    assert.equal(revealed.targetValue, 68);
    assert.equal(revealed.history.length, 1);
    assert.equal(revealed.scores[revealed.psychicId], 0);
    assert.deepEqual(
      revealed.lastRoundSummary!.guesses.map((g) => g.diff),
      [58, 7, 18, 22]
    );
    await act(0, 'next-round');
    await act(1, 'submit-clue', { targetValue: 0 });
    await act(0, 'submit-guess', { value: 0 });
    await act(1, 'reveal-now');
    await waitFor(() => view(0)?.stage === 'distribution');
    assert.deepEqual(view(0)!.distribution, [0]);
    assert.equal(view(0)!.targetValue, null);
    await act(0, 'reveal-answer');
    assert.equal(state().lastRoundSummary!.guesses.length, 1);
    await act(0, 'next-round');
    // 缩短本轮等待，仍由真实调度器触发内部 timeout-guess
    state().guessSeconds = 0.5;
    await act(0, 'reroll-spectrum');
    await act(2, 'submit-clue', { targetValue: 100 });
    await act(1, 'submit-guess', { value: 94 });
    await waitFor(() => view(0)?.currentRound === 3 && view(0)?.stage === 'distribution');
    assert.deepEqual(view(0)!.distribution, [94]);
    await act(2, 'reveal-answer');
    assert.equal(state().lastRoundSummary!.guesses.length, 1);
    await act(0, 'next-round');
    await act(3, 'skip-clue');
    assert.equal(state().currentRound, 5);
    const last = ref();
    await act(0, 'skip-clue');
    assert.equal((await act(0, 'skip-clue', last)).ok, false);
    await waitFor(() => view(1)?.stage === 'finished');
    assert.equal(view(1)!.targetValue, null);
    assert.equal(view(1)!.history.length, 3);
    const pairs = view(1)!.relationships!.pairs;
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0]!.partner, true);
    assert.equal(pairs[0]!.mean, 29);
    await checkRecord();
    const records = await app.fastify.inject({
      method: 'GET',
      url: '/api/records',
      headers: { cookie }
    });
    assert.equal(records.json<{ total: number }>().total, 1);
    const used = new Set(room.usedWavelengthSpectrums);
    assert.ok((await emitAck((ack) => host.emit('room:restart', ack))).ok);
    assert.notEqual(state().matchId, first.matchId);
    assert.ok(!used.has(wavelengthSpectrumKey(state().currentSpectrum)));
    await act(0, 'submit-clue', { ...first, targetValue: 68 });
    assert.equal(state().stage, 'clue');
    assert.equal(ai.mock.callCount(), 0);
  });

  it('匿名全桌只展示排序分布，重连保留本人答案与竞猜，极端值归属须本人同意', async (t) => {
    const { host, room, state, view, ref, act, ai, seats, reconnectGuest, checkRecord } =
      await startMultiplayer(
        t,
        { targetMode: 'table', roundMode: 'manual', rounds: 2, guessAuthors: true },
        6
      );
    const first = ref();
    assert.equal(view(0)!.table!.visibility, 'anonymous');
    assert.equal(ai.mock.callCount(), 0);
    await act(2, 'reroll-spectrum');
    await act(2, 'reveal-now');
    assert.equal(state().rerollUsedInRound, 0);
    assert.equal(state().stage, 'guessing');
    assert.equal(
      (await act(1, 'timeout-guess', { expectedDeadline: state().phaseEndsAt })).ok,
      false
    );
    await act(0, 'reroll-spectrum');
    assert.equal(room.usedWavelengthSpectrums.size, 2);
    await act(0, 'submit-guess', { ...first, value: 55 });
    await act(1, 'submit-guess', { value: 8 });
    await act(1, 'skip-answer');
    await waitFor(() => view(0)?.table?.submittedCount === 1);
    assert.ok((await emitAck((ack) => host.emit('room:toggle-lock', { locked: true }, ack))).ok);
    assert.equal((await reconnectGuest(1)).myGuess, 8);
    const other = await reconnectGuest(2);
    assert.deepEqual(other.lockedPlayerIds, []);
    assert.equal(other.myGuess, null);
    assert.deepEqual(other.table!.history, []);
    assert.ok(!('guesses' in other));
    for (const [i, value] of [
      [0, 72],
      [2, 95],
      [3, 15],
      [4, 80],
      [5, 22]
    ] as const)
      await act(i, 'submit-guess', { value });
    await waitFor(() => view(3)?.stage === 'reveal');
    const round = view(3)!.table!.history[0]!;
    assert.deepEqual(round.values, [8, 15, 22, 72, 80, 95]);
    assert.equal(round.median, 47);
    assert.deepEqual(round.splits, [{ left: 22, right: 72, gap: 50 }]);
    assert.deepEqual(round.authors, []);
    assert.deepEqual(view(3)!.history, []);
    const guess = { value: 8, playerId: seats[1]!.playerId };
    await act(3, 'next-round');
    assert.equal(state().stage, 'reveal');
    await act(3, 'guess-author', { ...guess, value: 22 });
    await act(3, 'guess-author', { value: 8, playerId: seats[3]!.playerId });
    await act(3, 'reveal-author');
    const invalid = await reconnectGuest(3);
    assert.equal(invalid.table!.myAuthorGuess, undefined);
    assert.deepEqual(invalid.table!.history[0]!.authors, []);
    await act(3, 'guess-author', guess);
    const recoveredGuess = await reconnectGuest(3);
    assert.deepEqual(recoveredGuess.table!.myAuthorGuess, guess);
    assert.deepEqual(recoveredGuess.table!.history[0]!.authors, []);
    assert.ok(!('authorGuesses' in recoveredGuess.table!));
    assert.equal(view(0)!.table!.myAuthorGuess, undefined);
    await act(1, 'reveal-author');
    await waitFor(() => view(0)?.table?.history[0]?.authors.length === 1);
    assert.deepEqual(view(0)!.table!.history[0]!.authors, [guess]);
    // 使用真实定时回调，跳过及未提交者均不生成刻度
    state().guessSeconds = 0.5;
    await act(0, 'next-round');
    await act(2, 'skip-answer');
    await act(0, 'reroll-spectrum');
    assert.equal(state().rerollUsedInRound, 0);
    await act(1, 'submit-guess', { value: 0 });
    await waitFor(() => view(2)?.table?.history.length === 2);
    assert.deepEqual(view(2)!.table!.history[1]!.values, [0]);
    assert.deepEqual(view(2)!.table!.history[0]!.authors, [guess]);
    await act(0, 'next-round');
    await waitFor(() => view(0)?.stage === 'finished');
    assert.equal(view(0)!.relationships, undefined);
    const record = await checkRecord();
    assert.ok(record.players.every((p) => !p.isWinner));
    assert.doesNotMatch(record.winnerSummary, /夺冠/);
  });

  it('实名全桌在揭晓后显示作者，双向选择才标记伴侣，重开重置', async (t) => {
    const { host, view, act, seats, ref, checkRecord } = await startMultiplayer(
      t,
      { targetMode: 'table', tableVisibility: 'named', roundMode: 'manual', rounds: 2 },
      3
    );
    const first = ref();
    assert.equal(view(0)!.table!.guessAuthors, false);
    await act(1, 'set-partner', { playerId: seats[0]!.playerId });
    await act(0, 'set-partner', { playerId: seats[1]!.playerId });
    await act(2, 'set-partner', { playerId: seats[1]!.playerId });
    for (const value of [10, 30]) {
      await act(0, 'submit-guess', { value });
      await act(1, 'submit-guess', { value: 20 });
      await act(0, 'reveal-now');
      await waitFor(() => view(0)?.stage === 'reveal');
      assert.equal(view(0)!.relationships, undefined);
      assert.equal(view(0)!.table!.history.at(-1)!.authors.length, 2);
      await act(0, 'next-round');
    }
    await waitFor(() => view(2)?.stage === 'finished');
    const pairs = view(2)!.relationships!.pairs;
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0]!.partner, true);
    assert.equal(pairs[0]!.count, 2);
    assert.equal(pairs[0]!.mean, 10);
    await checkRecord();
    assert.ok((await emitAck((ack) => host.emit('room:restart', ack))).ok);
    await act(1, 'set-partner', { ...first, playerId: seats[0]!.playerId });
    await waitFor(() => view(1)?.stage === 'guessing');
    assert.ok(!view(1)!.myPartnerChoice);
    assert.deepEqual(view(1)!.table!.history, []);
  });

  it('覆盖建房、视角防泄密、换光谱、猜刻度自动揭晓、内部动作拦截、锁房断线重连与终局结算', async () => {
    const app = await createApp({
      envOverrides,
      aiFetcher: async () => {
        throw new Error('测试禁止外部 AI 请求');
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
          title: '波长测试房',
          gameId: 'wavelength',
          config: {
            rounds: 2,
            theme: '经典生活',
            guessSeconds: 60,
            allowReroll: true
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

      const sockets = [host, p2, p3];
      const getSnaps = sockets.map((s) => trackLatestSnapshot(s));
      const joinedList: JoinRoomSuccess[] = [];

      for (let i = 0; i < sockets.length; i += 1) {
        const sock = sockets[i]!;
        const res = await emitAck<JoinRoomSuccess>((ack) =>
          sock.emit(
            'room:join',
            {
              inviteCode: created.room.inviteCode,
              roomPassword: '123456',
              name: `玩家${i + 1}`,
              avatar: '🦊'
            },
            ack
          )
        );
        assert.equal(res.ok, true);
        if (res.ok) joinedList.push(res.data);
      }

      for (const s of [p2, p3]) {
        const ready = await emitAck((ack) => s.emit('room:toggle-ready', { ready: true }, ack));
        assert.equal(ready.ok, true);
      }

      const room = app.roomManager.getRoom(created.room.roomId)!;
      const serverState = () => room.gameState as WavelengthServerState;
      assert.equal((await emitAck((ack) => p2.emit('room:start', ack))).ok, false);
      const startRes = await emitAck((ack) => host.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(
        () =>
          getSnaps[0]!()?.phase === 'playing' &&
          getSnaps[1]!()?.phase === 'playing' &&
          getSnaps[2]!()?.phase === 'playing'
      );

      const hostState0 = getSnaps[0]!()!.gameState as WavelengthClientState;
      assert.equal(hostState0.totalRounds, 2);
      assert.equal(serverState().spectrumPool.length, 4);
      assert.deepEqual(
        [...room.usedWavelengthSpectrums],
        [wavelengthSpectrumKey(hostState0.currentSpectrum)]
      );
      const p2State0 = getSnaps[1]!()!.gameState as WavelengthClientState;
      const p3State0 = getSnaps[2]!()!.gameState as WavelengthClientState;

      // 视角裁剪：只有第 1 轮心灵感应者（host）可见 targetValue
      assert.equal(hostState0.stage, 'clue');
      assert.equal(typeof hostState0.targetValue, 'number');
      assert.equal(p2State0.targetValue, null);
      assert.equal(p3State0.targetValue, null);

      const firstTarget = hostState0.targetValue!;

      // 换一次光谱
      const rerollRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'reroll-spectrum' }, ack)
      );
      assert.equal(rerollRes.ok, true);

      await waitFor(() => {
        const s = getSnaps[0]!()?.gameState as WavelengthClientState | null;
        return s?.rerollUsedInRound === 1;
      });

      const updatedTarget = (getSnaps[0]!()!.gameState as WavelengthClientState).targetValue!;

      // 提交线索
      const clueRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'submit-clue', payload: { clue: '夏夜空调房' } }, ack)
      );
      assert.equal(clueRes.ok, true);

      await waitFor(() => {
        const s = getSnaps[1]!()?.gameState as WavelengthClientState | null;
        return s?.stage === 'guessing' && s.clue === '夏夜空调房';
      });

      // 客户端直接触发内部超时动作应被拒绝
      const forbiddenRes = await emitAck((ack) =>
        p2.emit('game:action', { type: 'timeout-guess' }, ack)
      );
      assert.equal(forbiddenRes.ok, false);
      if (!forbiddenRes.ok) {
        assert.equal(forbiddenRes.code, 'FORBIDDEN_ACTION');
      }

      // p2 精准命中，p3 随便猜一个值
      const guessP2 = await emitAck((ack) =>
        p2.emit('game:action', { type: 'submit-guess', payload: { value: updatedTarget } }, ack)
      );
      assert.equal(guessP2.ok, true);

      const guessP3 = await emitAck((ack) =>
        p3.emit('game:action', { type: 'submit-guess', payload: { value: 50 } }, ack)
      );
      assert.equal(guessP3.ok, true);

      // 全员锁定自动揭晓
      await waitFor(() => {
        const s = getSnaps[1]!()?.gameState as WavelengthClientState | null;
        return s?.stage === 'reveal';
      });

      const revealState = getSnaps[1]!()!.gameState as WavelengthClientState;
      const p1Id = getSnaps[0]!()!.selfPlayerId;
      const p2Id = getSnaps[1]!()!.selfPlayerId;
      assert.equal(revealState.targetValue, updatedTarget);
      assert.equal(revealState.scores[p2Id], 4);
      assert.equal(revealState.scores[p1Id], 3);
      assert.ok(typeof firstTarget === 'number');

      // 锁房并测试 p2 断线重连恢复
      const lockRes = await emitAck((ack) => host.emit('room:toggle-lock', { locked: true }, ack));
      assert.equal(lockRes.ok, true);

      p2.disconnect();
      const p2Reconnected = await pool.connect(baseUrl);
      const getP2ReconnectSnap = trackLatestSnapshot(p2Reconnected);
      const rejoinRes = await emitAck<JoinRoomSuccess>((ack) =>
        p2Reconnected.emit(
          'room:join',
          {
            roomId: created.room.roomId,
            reconnectToken: joinedList[1]!.reconnectToken
          },
          ack
        )
      );
      assert.equal(rejoinRes.ok, true);
      await waitFor(() => getP2ReconnectSnap()?.phase === 'playing');

      // 进入第 2 轮（心灵感应者轮换为 p2）
      const nextRes = await emitAck((ack) => host.emit('game:action', { type: 'next-round' }, ack));
      assert.equal(nextRes.ok, true);

      await waitFor(() => {
        const s = getP2ReconnectSnap()?.gameState as WavelengthClientState | null;
        return s?.stage === 'clue' && s.currentRound === 2;
      });

      const p2Round2 = getP2ReconnectSnap()!.gameState as WavelengthClientState;
      assert.equal(p2Round2.psychicId, p2Id);
      assert.equal(typeof p2Round2.targetValue, 'number');

      assert.equal((getSnaps[0]!()!.gameState as WavelengthClientState).targetValue, null);
      assert.equal(room.usedWavelengthSpectrums.size, 3);
      assert.deepEqual(
        [...room.usedWavelengthSpectrums],
        serverState().spectrumPool.slice(0, 3).map(wavelengthSpectrumKey)
      );
      // p2 提交线索
      const clue2Res = await emitAck((ack) =>
        p2Reconnected.emit(
          'game:action',
          { type: 'submit-clue', payload: { clue: '周五下班前一分钟' } },
          ack
        )
      );
      assert.equal(clue2Res.ok, true);

      await waitFor(() => {
        const s = getSnaps[0]!()?.gameState as WavelengthClientState | null;
        return s?.stage === 'guessing' && s.currentRound === 2;
      });

      // p1 猜一次后，由房主提前揭晓
      const guessP1 = await emitAck((ack) =>
        host.emit(
          'game:action',
          { type: 'submit-guess', payload: { value: p2Round2.targetValue } },
          ack
        )
      );
      assert.equal(guessP1.ok, true);

      const revealNowRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'reveal-now' }, ack)
      );
      assert.equal(revealNowRes.ok, true);

      await waitFor(() => {
        const s = getSnaps[0]!()?.gameState as WavelengthClientState | null;
        return s?.stage === 'reveal' && s.currentRound === 2;
      });

      // 结束对局
      const finishRes = await emitAck((ack) =>
        host.emit('game:action', { type: 'next-round' }, ack)
      );
      assert.equal(finishRes.ok, true);

      await waitFor(() => getSnaps[0]!()?.phase === 'ended');
      const endState = getSnaps[0]!()!.gameState as WavelengthClientState;
      assert.equal(endState.stage, 'finished');
      assert.ok(endState.leaderboard && endState.leaderboard.length === 3);
      const act = (socket: TestSocket, type: string, payload?: unknown) =>
        emitAck((ack) => socket.emit('game:action', { type, payload }, ack));
      assert.equal((await act(host, 'next-round')).ok, false);
      const records = await fetch(`${baseUrl}/api/records`, { headers: { cookie } });
      assert.equal(((await records.json()) as { total: number }).total, 1);
      const used = new Set(room.usedWavelengthSpectrums);
      assert.equal((await emitAck((ack) => host.emit('room:restart', ack))).ok, true);
      assert.equal(serverState().totalRounds, 2);
      assert.equal(
        serverState().spectrumPool.some((item) => used.has(wavelengthSpectrumKey(item))),
        false
      );
      assert.equal((await emitAck((ack) => host.emit('room:return-lobby', ack))).ok, true);
      const update = (config: Record<string, unknown>) =>
        emitAck((ack) => host.emit('room:update-config', { config }, ack));
      assert.equal((await update({ roundMode: 'extended', allowReroll: false })).ok, true);
      assert.equal((await emitAck((ack) => host.emit('room:start', ack))).ok, true);
      assert.equal(serverState().totalRounds, 6);
      assert.equal(serverState().spectrumPool.length, 6);
      assert.equal((await emitAck((ack) => host.emit('room:return-lobby', ack))).ok, true);
      assert.equal((await update({ roundMode: 'standard' })).ok, true);
      assert.equal((await emitAck((ack) => host.emit('room:start', ack))).ok, true);
      assert.equal(serverState().totalRounds, 3);
      await act(host, 'submit-clue', { clue: '这次不换' });
      await act(host, 'reveal-now');
      await act(host, 'next-round');
      assert.equal((await act(host, 'skip-clue')).ok, false);
      p2Reconnected.disconnect();
      await waitFor(() => !room.players[1]!.online);
      assert.equal(serverState().totalRounds, 3);
      assert.equal((await act(p3, 'skip-clue')).ok, false);
      assert.equal((await act(host, 'skip-clue')).ok, true);
      assert.equal(serverState().currentRound, 3);
      p3.disconnect();
      await waitFor(() => !room.players[2]!.online);
      assert.equal((await act(host, 'skip-clue')).ok, true);
      await waitFor(() => getSnaps[0]!()?.phase === 'ended');
      const skipped = getSnaps[0]!()!.gameState as WavelengthClientState;
      assert.equal(skipped.targetValue, null);
      assert.equal(skipped.history.length, 1);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
