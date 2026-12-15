import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import type { GameId, JoinRoomSuccess } from '@xigames/shared';
import type {
  NumberBombServerState,
  TruthOrDareClientState,
  TruthOrDareServerState,
  WavelengthServerState
} from '@xigames/games';
import { createApp } from '../app.js';
import { RoomManager } from '../rooms/RoomManager.js';
import { RoomTimerScheduler } from '../rooms/RoomTimerScheduler.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function controlledReply<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function createSeats(manager: RoomManager, gameId: GameId, config?: Record<string, unknown>) {
  const result = manager.createRoom({ gameId, config, ownerUserId: 'host' });
  assert.ok(result.ok);
  const { room } = result;
  for (const id of ['host', 'second', 'third', 'fourth']) {
    const joined = manager.joinRoom({
      socketId: id,
      payload: { inviteCode: room.inviteCode },
      session: { valid: true, role: 'user', userId: id, displayName: id }
    });
    assert.ok(joined.ok);
  }
  return room;
}

it('昵称换设备不会新增离线副本，原设备锁房重连后可正常开局', (t) => {
  const manager = new RoomManager({
    resolveRegisteredPlayer: (name) => ({ userId: 'registered', displayName: name, avatar: '🙂' })
  });
  t.after(() => manager.dispose());
  const room = createSeats(manager, 'undercover');
  const payload = { inviteCode: room.inviteCode, name: '老朋友' };
  const original = manager.joinRoom({ socketId: 'old', payload });
  assert.ok(original.ok);
  manager.handleDisconnect('old');
  const duplicate = manager.joinRoom({ socketId: 'new', payload });
  assert.ok(!duplicate.ok && duplicate.code === 'PLAYER_ALREADY_IN_ROOM');
  assert.equal(manager.verifyInviteEntry(payload).ok, false);
  assert.equal(room.players.length, 5);
  const start = manager.startGame('host');
  assert.ok(!start.ok && start.code === 'PLAYER_OFFLINE');
  manager.toggleLock('host', true);
  const rejoin = manager.joinRoom({
    socketId: 'rejoin',
    payload: { roomId: room.roomId, reconnectToken: original.result.reconnectToken }
  });
  assert.ok(rejoin.ok);
  assert.equal(rejoin.result.playerId, original.result.playerId);
  assert.ok(manager.startGame('host').ok);
  assert.equal(
    manager.buildSnapshotForPlayer(room, original.result.playerId).inviteCode,
    undefined
  );
});

it('对局保留席位，波长只允许房主跳过离线出题人，工具箱可动态移出', (t) => {
  const manager = new RoomManager();
  t.after(() => manager.dispose());
  const room = createSeats(manager, 'wavelength');
  assert.ok(manager.startGame('host').ok);
  const act = (id: string, type: string, payload?: unknown) =>
    manager.handleGameAction(id, { type, payload });
  act('host', 'submit-clue', { clue: '啤酒' });
  act('host', 'reveal-now');
  act('host', 'next-round');
  const second = room.players[1]!;
  const game = () => room.gameState as WavelengthServerState;
  assert.equal(game().psychicId, second.id);
  const kick = manager.kickPlayer('host', second.id);
  assert.ok(!kick.ok && kick.code === 'GAME_IN_PROGRESS');
  assert.equal(act('host', 'skip-clue').ok, false);
  manager.handleDisconnect('second');
  assert.equal(act('third', 'skip-clue').ok, false);
  assert.equal(manager.handleGameAction('host', { type: 'skip-clue' }, false).ok, false);
  assert.ok(act('host', 'skip-clue').ok);
  assert.equal(game().currentRound, 3);
  assert.equal(game().psychicId, room.players[2]!.id);
  assert.equal(game().history.length, 1);
  assert.equal(manager.restartGame('host').ok, false);
  assert.ok(manager.switchGame('host', 'party-toolbox').ok);
  assert.ok(manager.startGame('host').ok);
  assert.ok(manager.kickPlayer('host', second.id).ok);
});

it('限时换边不会续期空房，在线房间也按创建时间硬过期', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: 1_750_000_000_000 });
  const manager = new RoomManager({ onRoomDeleted: (id) => scheduler.clearRoomTimer(id) });
  const scheduler = new RoomTimerScheduler({
    roomManager: manager,
    broadcastRoomSnapshots: () => {},
    broadcastToast: () => {},
    persistRoomMatchRecord: () => {}
  });
  t.after(() => {
    scheduler.clearAll();
    manager.dispose();
  });
  const advanceHours = (hours: number) => {
    for (let i = 0; i < hours * 60; i++) t.mock.timers.tick(60_000);
  };
  const idle = createSeats(manager, 'codenames', { turnSeconds: 300, teamAssignMode: 'auto' });
  assert.ok(manager.startGame('host').ok);
  scheduler.syncRoomTimer(idle);
  for (const p of idle.players) manager.handleDisconnect(p.socketId!);
  advanceHours(3);
  assert.ok(manager.getRoom(idle.roomId));
  advanceHours(1);
  assert.equal(manager.getRoom(idle.roomId), undefined);
  const active = createSeats(manager, 'number-bomb');
  advanceHours(23);
  assert.ok(manager.toggleReady('second', true).ok);
  advanceHours(1);
  assert.equal(manager.getRoom(active.roomId), undefined);
});

async function socketRoom(t: TestContext, gameId: GameId, count = 2) {
  const app = await createApp({
    envOverrides: {
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DATABASE_PATH: ':memory:',
      AI_API_KEY: '',
      ADMIN_USERNAME: 'host',
      ADMIN_PASSWORD: 'room-test-password',
      ADMIN_SESSION_SECRET: 'room-regressions-test-secret'
    },
    aiFetcher: async () => {
      throw new Error('不应访问外部 AI');
    }
  });
  const pool = createSocketPool();
  t.after(async () => {
    pool.disconnectAll();
    await app.close();
  });
  await app.start();
  const login = await app.fastify.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { username: 'host', password: 'room-test-password' }
  });
  assert.equal(login.statusCode, 200);
  const cookie = login.cookies[0]!;
  const created = app.roomManager.createRoom({ gameId, entryPolicy: 'guest', password: '123456' });
  assert.ok(created.ok);
  const { room } = created;
  const sockets: TestSocket[] = [];
  for (let i = 0; i < count; i++) {
    const socket = await pool.connect(
      app.baseUrl,
      i === 0 ? `${cookie.name}=${cookie.value}` : undefined
    );
    const join = await emitAck<JoinRoomSuccess>((ack) =>
      socket.emit(
        'room:join',
        { inviteCode: room.inviteCode, roomPassword: '123456', name: `玩家${i}` },
        ack
      )
    );
    assert.ok(join.ok);
    sockets.push(socket);
  }
  const host = sockets[0]!;
  const action = (socket: TestSocket, type: string, payload?: unknown) =>
    emitAck((ack) => socket.emit('game:action', { type, payload }, ack));
  const start = () => emitAck((ack) => host.emit('room:start', ack));
  return { app, room, sockets, host, action, start, pool };
}

it('开局出题后修改配置会作废旧题，新局同时排除两张词卡并拒绝迟到笔画', async (t) => {
  const { app, room, host, sockets, start, action } = await socketRoom(t, 'fake-artist', 4);
  const deferred =
    controlledReply<Awaited<ReturnType<typeof app.aiService.resolveFakeArtistWord>>>();
  const resolve = t.mock.method(app.aiService, 'resolveFakeArtistWord', () => deferred.promise);
  const launch = start();
  await waitFor(() => resolve.mock.callCount() === 1);
  const config = { mode: 'similar-word', customWord: '火锅', customFakeWord: '麻辣烫' };
  assert.ok((await emitAck((ack) => host.emit('room:update-config', { config }, ack))).ok);
  deferred.resolve({ word: '香蕉', category: '水果', wordOrigin: 'ai' });
  const old = await launch;
  assert.ok(!old.ok && old.code === 'STALE_ACTION');
  assert.equal(room.phase, 'lobby');
  resolve.mock.restore();
  assert.ok((await start()).ok);
  assert.deepEqual([...room.usedFakeArtistWords], ['火锅', '麻辣烫']);
  const state = room.gameState as { turnOrder: string[]; strokes: unknown[] };
  const drawer = sockets[room.players.findIndex((p) => p.id === state.turnOrder[0])]!;
  const stale = await action(drawer, 'submit-stroke', {
    points: [
      [0, 0],
      [100, 100]
    ],
    expectedRound: 0,
    expectedTurnIndex: 0
  });
  assert.ok(!stale.ok && stale.code === 'STROKE_REJECTED');
  assert.equal(state.strokes.length, 0);
});

it('真心话新房公平轮转，第九轮出题和换题才升档，旧配置保留原随机和两轮升温', async (t) => {
  const { app, room, host, start, action } = await socketRoom(t, 'truth-or-dare', 8);
  assert.equal(room.gameConfig.spinMode, 'fair');
  assert.equal(room.gameConfig.escalateEvery, 'cycle');
  assert.equal(room.gameConfig.autoEscalate, false);
  const legacy = app.roomManager.createRoom({
    gameId: 'truth-or-dare',
    config: { autoEscalate: true }
  });
  assert.ok(legacy.ok);
  assert.equal(legacy.room.gameConfig.spinMode, 'random');
  assert.equal(legacy.room.gameConfig.escalateEvery, 'two-rounds');
  const config = { intensity: 'mild', autoEscalate: true };
  assert.ok((await emitAck((ack) => host.emit('room:update-config', { config }, ack))).ok);
  const resolve = t.mock.method(app.aiService, 'resolveTruthOrDarePrompt');
  let view: TruthOrDareClientState | undefined;
  host.on('room:snapshot', (snapshot) => {
    view = snapshot.gameState as TruthOrDareClientState;
  });
  assert.ok((await start()).ok);
  const seen = new Set<string>();
  for (let round = 1; round <= 9; round++) {
    assert.ok((await action(host, 'spin')).ok);
    assert.ok((await action(host, 'pick-choice', { choice: 'truth' })).ok);
    const state = await waitFor(() =>
      view?.roundNumber === round && view.stage === 'prompt' ? view : undefined
    );
    assert.equal(state.coveredCount, (round - 1) % 8);
    assert.equal(state.completedCycles, round === 9 ? 1 : 0);
    assert.equal(state.effectiveIntensity, round === 9 ? 'flirt' : 'mild');
    assert.equal(state.nextIntensity, round === 9 ? 'spicy' : 'flirt');
    assert.equal(state.currentPrompt?.intensity, state.effectiveIntensity);
    assert.ok(state.selectedPlayerId);
    if (round <= 8) seen.add(state.selectedPlayerId);
    if (round === 9) assert.ok((await action(host, 'reroll-prompt')).ok);
    assert.ok((await action(host, 'complete-round')).ok);
  }
  assert.equal(seen.size, 8);
  assert.deepEqual(
    resolve.mock.calls.map(({ arguments: [params] }) => params.intensity),
    [...Array(8).fill('mild'), 'flirt', 'flirt']
  );
});

it('真心话仅房主可标注暂离，锁房重连恢复覆盖数，迟到换题不写入新轮', async (t) => {
  const { app, room, host, sockets, pool, start, action } = await socketRoom(t, 'truth-or-dare', 3);
  const seat = room.players[1]!;
  const absent = { status: 'skipped', reason: 'absent' };
  const state = () => room.gameState as TruthOrDareServerState;
  assert.ok((await emitAck((ack) => host.emit('room:toggle-lock', { locked: true }, ack))).ok);
  assert.ok((await start()).ok);
  assert.ok((await action(host, 'spin', { targetPlayerId: seat.id })).ok);
  await action(sockets[1]!, 'complete-round', absent);
  assert.equal(state().stage, 'choosing');
  sockets[1]!.disconnect();
  await waitFor(() => !seat.online);
  assert.ok((await action(host, 'complete-round', absent)).ok);
  const socket = await pool.connect(app.baseUrl);
  const joined = await emitAck<JoinRoomSuccess>((ack) =>
    socket.emit(
      'room:join',
      {
        roomId: room.roomId,
        reconnectToken: seat.reconnectToken
      },
      ack
    )
  );
  assert.ok(joined.ok);
  assert.equal(joined.data.playerId, seat.id);
  const view = joined.data.snapshot.gameState as TruthOrDareClientState;
  assert.equal(view.coveredCount, 1);
  assert.equal(view.history[0]?.text, '玩家暂离，房主跳过本轮');
  assert.equal(view.history[0]?.choice, null);
  assert.equal('coveredIds' in view, false);
  assert.equal('choiceTotals' in view, false);
  assert.ok((await action(host, 'spin', { targetPlayerId: room.players[2]!.id })).ok);
  assert.ok((await action(host, 'pick-choice', { choice: 'truth' })).ok);
  await action(socket, 'complete-round', absent);
  assert.equal(state().stage, 'prompt');
  const deferred =
    controlledReply<Awaited<ReturnType<typeof app.aiService.resolveTruthOrDarePrompt>>>();
  const resolve = t.mock.method(app.aiService, 'resolveTruthOrDarePrompt', () => deferred.promise);
  const pending = action(host, 'reroll-prompt');
  await waitFor(() => resolve.mock.callCount() === 1);
  assert.ok((await action(host, 'complete-round', absent)).ok);
  assert.ok((await action(host, 'spin')).ok);
  deferred.resolve({
    choice: 'truth',
    text: '迟到换题',
    intensity: 'spicy',
    relation: 'friends',
    origin: 'ai'
  });
  const result = await pending;
  assert.ok(!result.ok && result.code === 'STALE_ACTION');
  assert.equal(state().history[1]?.text, '玩家暂离，房主跳过本轮');
  assert.equal(state().selectedPlayerId, room.players[0]!.id);
  assert.equal(state().currentPrompt, null);
  assert.equal(room.usedTruthOrDarePrompts.has('迟到换题'), false);
});

it('真心话双人攻守结算后必定换人，房主点名也不能连抽', async (t) => {
  const { room, host, start, action } = await socketRoom(t, 'truth-or-dare');
  assert.ok((await start()).ok);
  const state = () => room.gameState as TruthOrDareServerState;
  assert.ok((await action(host, 'spin')).ok);
  const first = state().selectedPlayerId;
  assert.ok(first);
  assert.ok((await action(host, 'complete-round', { status: 'skipped', reason: 'absent' })).ok);
  assert.ok((await action(host, 'spin', { targetPlayerId: first })).ok);
  assert.equal(state().selectedPlayerId, room.players.find((p) => p.id !== first)!.id);
});

it('真心话取消抽人后再选同一人，旧请求不能覆盖新轮', async (t) => {
  const { app, room, host, sockets, start, action } = await socketRoom(t, 'truth-or-dare', 3);
  assert.ok((await start()).ok);
  const spin = () => action(host, 'spin', { targetPlayerId: room.players[1]!.id });
  await spin();
  const deferred =
    controlledReply<Awaited<ReturnType<typeof app.aiService.resolveTruthOrDarePrompt>>>();
  const resolve = t.mock.method(app.aiService, 'resolveTruthOrDarePrompt', () => deferred.promise);
  const pick = action(sockets[1]!, 'pick-choice', { choice: 'truth' });
  await waitFor(() => resolve.mock.callCount() === 1);
  await action(host, 'reselect-player');
  await spin();
  deferred.resolve({
    choice: 'truth',
    text: '上一轮的问题',
    intensity: 'mild',
    relation: 'friends',
    origin: 'ai'
  });
  const result = await pick;
  assert.ok(!result.ok && result.code === 'STALE_ACTION');
  assert.equal((room.gameState as TruthOrDareServerState).stage, 'choosing');
  assert.equal(room.usedTruthOrDarePrompts.size, 0);
});

it('战报写入失败不会标记成功，返回大厅时按原编号与结算时间补存一次', async (t) => {
  const { app, room, host, sockets, start, action } = await socketRoom(t, 'number-bomb');
  assert.ok((await start()).ok);
  const save = app.gameRecordRepo.saveRecord.bind(app.gameRecordRepo);
  const mock = t.mock.method(app.gameRecordRepo, 'saveRecord', save);
  mock.mock.mockImplementationOnce(() => {
    throw new Error('模拟短时写入失败');
  });
  const log = t.mock.method(console, 'error', () => {});
  const state = room.gameState as NumberBombServerState;
  const actor = sockets[room.players.findIndex((p) => p.id === state.turnOrder[0])]!;
  const id = room.currentMatchId!;
  assert.ok((await action(actor, 'guess', { value: state.secretBomb })).ok);
  assert.equal(room.phase, 'ended');
  assert.equal(room.currentMatchRecorded, false);
  assert.equal(log.mock.callCount(), 1);
  assert.ok((await emitAck((ack) => host.emit('room:return-lobby', ack))).ok);
  assert.equal(mock.mock.callCount(), 2);
  assert.deepEqual(mock.mock.calls[0]!.arguments, mock.mock.calls[1]!.arguments);
  const records = app.gameRecordRepo.listRecords({
    viewerUserId: room.ownerUserId,
    viewerRole: 'admin',
    scope: 'all'
  });
  assert.equal(records.total, 1);
  assert.equal(records.records[0]!.id, id);
});
