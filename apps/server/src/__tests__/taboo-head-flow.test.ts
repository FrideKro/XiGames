import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import type { GamePlayerSeed, JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import {
  tabooHeadModule,
  type TabooCard,
  type TabooHeadClientState,
  type TabooHeadConfig,
  type TabooHeadServerState,
  type TabooInitSeed
} from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `玩家${idx + 1}`,
    avatar: '🦊',
    isAdmin: idx === 0
  }));
}

function makeSeed(count: number): TabooInitSeed {
  const cards: TabooCard[] = Array.from({ length: count }, (_, idx) => ({
    id: `card-${idx + 1}`,
    content: `秘密禁忌词_${idx + 1}`,
    kind: idx % 2 === 0 ? 'word' : 'action',
    scene: 'dinner',
    hint: `诱导提示_${idx + 1}`,
    origin: 'builtin'
  }));
  return { cards, origin: 'builtin' };
}

function defaultCfg(overrides?: Partial<TabooHeadConfig>): TabooHeadConfig {
  return {
    ...tabooHeadModule.defaultConfig,
    ...overrides
  };
}

function trackLatestSnapshot(socket: TestSocket): () => RoomPublicSnapshot | null {
  let latest: RoomPublicSnapshot | null = null;
  socket.on('room:snapshot', (snap) => {
    latest = snap;
  });
  return () => latest;
}

describe('《害你在心口难开》状态机与反视角裁剪', () => {
  it('projectState 严格隐藏本人当前禁忌词，仅展示除自己以外的所有玩家禁忌', () => {
    const players = makePlayers(4);
    const seed = makeSeed(10);
    const state = tabooHeadModule.createInitialState({
      players,
      config: defaultCfg(),
      now: 1000,
      seed
    });

    for (const p of players) {
      const mySecretWord = state.players[p.id]!.currentCard!.content;
      const client = tabooHeadModule.projectState(state, p.id);

      assert.equal(client.mySlot.currentCard, null);
      assert.equal(client.players[p.id]!.currentCard, null);
      assert.ok(!JSON.stringify(client).includes(mySecretWord), '客户端快照不得包含自己的禁忌词');

      for (const other of players) {
        if (other.id === p.id) continue;
        assert.equal(
          client.players[other.id]!.currentCard?.content,
          state.players[other.id]!.currentCard!.content
        );
      }
    }
  });

  it('多数确认淘汰、反对驳回与计分结算逻辑正确', () => {
    const players = makePlayers(4);
    let state = tabooHeadModule.createInitialState({
      players,
      config: defaultCfg({ lives: 1, confirmRule: 'majority' }),
      now: 1000,
      seed: makeSeed(10)
    });

    // p1 抓 p4 现行（需除 p4 外 3 人中 2 票赞成）
    let res = tabooHeadModule.reduce(
      state,
      { type: 'accuse', payload: { targetPlayerId: 'p4' } },
      { playerId: 'p1', isAdmin: true, players, now: 2000 }
    );
    state = res.state;
    assert.equal(state.activeAccusation?.targetPlayerId, 'p4');
    assert.equal(state.activeAccusation?.approvals.length, 1);

    // p2 和 p3 投反对，达上限自动驳回
    res = tabooHeadModule.reduce(
      state,
      { type: 'vote-accusation', payload: { vote: 'reject' } },
      { playerId: 'p2', isAdmin: false, players, now: 2100 }
    );
    state = res.state;
    res = tabooHeadModule.reduce(
      state,
      { type: 'vote-accusation', payload: { vote: 'reject' } },
      { playerId: 'p3', isAdmin: false, players, now: 2200 }
    );
    state = res.state;
    assert.equal(state.activeAccusation, null);
    assert.equal(state.players.p4!.eliminated, false);

    // p2 抓 p4 现行，p1 赞成 -> 2 票通过淘汰
    state = tabooHeadModule.reduce(
      state,
      { type: 'accuse', payload: { targetPlayerId: 'p4' } },
      { playerId: 'p2', isAdmin: false, players, now: 3000 }
    ).state;
    res = tabooHeadModule.reduce(
      state,
      { type: 'vote-accusation', payload: { vote: 'approve' } },
      { playerId: 'p1', isAdmin: true, players, now: 3100 }
    );
    state = res.state;
    assert.equal(state.players.p4!.eliminated, true);
    assert.equal(state.players.p2!.score, 4); // 存活 +2 + 抓现行 +2
    assert.equal(state.players.p2!.catchesCount, 1);
    assert.equal(state.players.p1!.score, 2);
    assert.equal(state.players.p3!.score, 2);

    // 房主提前结算并验证全员揭晓
    const endRes = tabooHeadModule.reduce(
      state,
      { type: 'end-game' },
      { playerId: 'p1', isAdmin: true, players, now: 4000 }
    );
    assert.equal(endRes.ended, true);
    assert.equal(endRes.state.stage, 'finished');
    const p4View = tabooHeadModule.projectState(endRes.state, 'p4');
    assert.equal(p4View.players.p4!.triggeredCards[0]?.card.content, '秘密禁忌词_4');
    assert.equal(p4View.players.p1!.currentCard?.content, '秘密禁忌词_1');
  });

  it('多命换卡模式触犯后扣命、揭晓旧词并静默换发新词', () => {
    const players = makePlayers(3);
    let state = tabooHeadModule.createInitialState({
      players,
      config: defaultCfg({ lives: 2, confirmRule: 'two' }),
      now: 1000,
      seed: makeSeed(12)
    });

    const oldP2Card = state.players.p2!.currentCard!.content;
    state = tabooHeadModule.reduce(
      state,
      { type: 'accuse', payload: { targetPlayerId: 'p2' } },
      { playerId: 'p1', isAdmin: true, players, now: 2000 }
    ).state;
    state = tabooHeadModule.reduce(
      state,
      { type: 'vote-accusation', payload: { vote: 'approve' } },
      { playerId: 'p3', isAdmin: false, players, now: 2100 }
    ).state;

    assert.equal(state.players.p2!.eliminated, false);
    assert.equal(state.players.p2!.livesLeft, 1);
    assert.equal(state.players.p2!.triggeredCards.length, 1);
    assert.equal(state.players.p2!.triggeredCards[0]!.card.content, oldP2Card);
    assert.notEqual(state.players.p2!.currentCard!.content, oldP2Card);

    // 本人视图能看到自己触发的旧词，但绝对看不到刚换上的新词
    const p2View = tabooHeadModule.projectState(state, 'p2');
    assert.equal(p2View.mySlot.currentCard, null);
    assert.equal(p2View.mySlot.triggeredCards[0]!.card.content, oldP2Card);
    assert.ok(!JSON.stringify(p2View).includes(state.players.p2!.currentCard!.content));
  });
});

describe('《害你在心口难开》端到端集成测试', () => {
  async function createTestRoom(t: TestContext, config: Partial<TabooHeadConfig> = {}) {
    const app = await createApp({
      aiFetcher: async () => {
        throw new Error('测试禁用外部 AI');
      },
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        DATABASE_PATH: ':memory:',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password-1234',
        ADMIN_SESSION_SECRET: 'test-secret-0123456789abcdef',
        AI_API_KEY: ''
      }
    });
    await app.start();
    const pool = createSocketPool();

    t.after(async () => {
      pool.disconnectAll();
      await app.close();
    });
    const loginRes = await fetch(`${app.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'test-password-1234' })
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

    const statsRes = await fetch(`${app.baseUrl}/api/admin/stats`, {
      headers: { cookie }
    });
    const statsJson = (await statsRes.json()) as {
      ok: boolean;
      tabooCards: { total: number; builtinCount: number; aiCount: number };
    };
    assert.equal(statsJson.ok, true);
    assert.ok(statsJson.tabooCards.builtinCount >= 70);

    const createRes = await fetch(`${app.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({
        title: '饭局禁忌测试房',
        gameId: 'taboo-head',
        config: {
          scene: '饭局聚餐',
          cardMode: 'mixed',
          lives: 1,
          confirmRule: 'majority',
          ...config
        },
        entryPolicy: 'guest',
        password: '123456'
      })
    });
    const created = (await createRes.json()) as {
      ok: boolean;
      room: { roomId: string; inviteCode: string };
    };
    assert.equal(created.ok, true);

    const s1 = await pool.connect(app.baseUrl, cookie);
    const s2 = await pool.connect(app.baseUrl);
    const s3 = await pool.connect(app.baseUrl);
    const getSnap1 = trackLatestSnapshot(s1);
    const getSnap2 = trackLatestSnapshot(s2);
    const getSnap3 = trackLatestSnapshot(s3);

    const j1 = await emitAck<JoinRoomSuccess>((ack) =>
      s1.emit(
        'room:join',
        { inviteCode: created.room.inviteCode, name: '房主甲', avatar: '🦊' },
        ack
      )
    );
    const j2 = await emitAck<JoinRoomSuccess>((ack) =>
      s2.emit(
        'room:join',
        {
          inviteCode: created.room.inviteCode,
          name: '玩家乙',
          avatar: '🐼',
          roomPassword: '123456'
        },
        ack
      )
    );
    const j3 = await emitAck<JoinRoomSuccess>((ack) =>
      s3.emit(
        'room:join',
        {
          inviteCode: created.room.inviteCode,
          name: '玩家丙',
          avatar: '🐸',
          roomPassword: '123456'
        },
        ack
      )
    );
    assert.ok(j1.ok && j2.ok && j3.ok);

    await emitAck((ack) => s2.emit('room:toggle-ready', { ready: true }, ack));
    await emitAck((ack) => s3.emit('room:toggle-ready', { ready: true }, ack));

    const startAck = await emitAck((ack) => s1.emit('room:start', ack));
    assert.equal(startAck.ok, true);

    return { app, pool, cookie, created, s1, s2, s3, j1, j2, j3, getSnap1, getSnap2, getSnap3 };
  }

  it('建房、开局反视角防泄密、抓现行结算入库与锁房重连恢复', async (t) => {
    const { app, pool, cookie, created, s1, s2, s3, j1, j2, j3, getSnap1, getSnap2, getSnap3 } =
      await createTestRoom(t);
    const [snap1, snap2, snap3] = await Promise.all([
      waitFor(() => {
        const s = getSnap1();
        return s?.phase === 'playing' ? s : null;
      }),
      waitFor(() => {
        const s = getSnap2();
        return s?.phase === 'playing' ? s : null;
      }),
      waitFor(() => {
        const s = getSnap3();
        return s?.phase === 'playing' ? s : null;
      })
    ]);

    const gs1 = snap1.gameState as TabooHeadClientState;
    const gs2 = snap2.gameState as TabooHeadClientState;
    const gs3 = snap3.gameState as TabooHeadClientState;

    assert.equal(tabooHeadModule.defaultConfig.hunting, false);
    assert.equal(tabooHeadModule.defaultConfig.rescue, false);
    for (const view of [gs1, gs2, gs3]) assert.equal(view.pendingRescue, null);
    for (const view of [gs1, gs2, gs3]) assert.equal(view.myTargetId, null);
    // 反视角校验：自己的卡为 null，其他人有卡
    assert.equal(gs1.mySlot.currentCard, null);
    assert.equal(gs2.mySlot.currentCard, null);
    assert.equal(gs3.mySlot.currentCard, null);
    assert.ok(gs1.players[j2.data.playerId]!.currentCard);
    assert.ok(gs1.players[j3.data.playerId]!.currentCard);
    assert.ok(gs2.players[j1.data.playerId]!.currentCard);

    // 锁房后玩家丙断线重连仍能恢复座位且不泄密
    await emitAck((ack) => s1.emit('room:toggle-lock', { locked: true }, ack));
    s3.disconnect();
    const s3Re = await pool.connect(app.baseUrl);
    const reJoin = await emitAck<JoinRoomSuccess>((ack) =>
      s3Re.emit(
        'room:join',
        {
          roomId: created.room.roomId,
          reconnectToken: j3.data.reconnectToken,
          name: '玩家丙',
          avatar: '🐸'
        },
        ack
      )
    );
    assert.equal(reJoin.ok, true);
    if (reJoin.ok) {
      const gs3Re = reJoin.data.snapshot.gameState as TabooHeadClientState;
      assert.equal(gs3Re.mySlot.currentCard, null);
      assert.ok(gs3Re.players[j1.data.playerId]!.currentCard);
    }

    assert.ok(reJoin.ok);
    // 在同房切入计时畅玩，使用真实定时器，只缩短测试对局的截止时间。
    const room = app.roomManager.getRoom(created.room.roomId)!;
    const game = () => room.gameState as TabooHeadServerState;
    const action = (socket: TestSocket, type: string, payload?: Record<string, unknown>) =>
      emitAck((ack) => socket.emit('game:action', { type, payload }, ack));
    const targetPlayerId = j2.data.playerId;
    const accuse = () =>
      action(s1, 'accuse', {
        matchId: game().matchId,
        targetPlayerId,
        cardVersion: game().players[targetPlayerId]!.cardVersion
      });
    const approvalPayload = () => ({
      matchId: game().matchId,
      accusationId: game().activeAccusation!.id,
      vote: 'approve'
    });
    const approve = (payload = approvalPayload()) => action(s3Re, 'vote-accusation', payload);
    const restart = async () => {
      assert.ok((await emitAck((ack) => s1.emit('room:restart', ack))).ok);
      assert.equal(room.phase, 'playing');
    };
    const switchToPoints = async (second: TestSocket) => {
      assert.ok(
        (
          await emitAck((ack) =>
            s1.emit(
              'room:switch-game',
              { gameId: 'taboo-head', config: { mode: 'points', durationMinutes: '15' } },
              ack
            )
          )
        ).ok
      );
      for (const socket of [second, s3Re])
        assert.ok(
          (await emitAck((ack) => socket.emit('room:toggle-ready', { ready: true }, ack))).ok
        );
      assert.ok((await emitAck((ack) => s1.emit('room:start', ack))).ok);
    };

    const endGame = (socket: TestSocket) => action(socket, 'end-game', { matchId: game().matchId });

    // 房主提前结算并验证战绩入库
    const endAck = await endGame(s1);
    assert.equal(endAck.ok, true);
    await waitFor(() => {
      const s = getSnap1();
      return s?.phase === 'ended' ? s : null;
    });

    await switchToPoints(s2);
    const deadline = game().endsAt!;
    assert.equal(deadline - game().startedAt, 900000);
    const forbidden = await action(s2, 'timeout-taboo', { expectedEndsAt: deadline });
    assert.ok(!forbidden.ok && forbidden.code === 'FORBIDDEN_ACTION');
    await endGame(s2);
    assert.equal(room.phase, 'playing');
    const oldConfession = {
      matchId: game().matchId,
      cardVersion: game().players[targetPlayerId]!.cardVersion
    };
    await accuse();
    await approve();
    assert.equal(game().players[j1.data.playerId]!.score, 2);
    assert.equal(game().players[targetPlayerId]!.score, -1);
    s2.disconnect();
    const back = await pool.connect(app.baseUrl);
    const recovered = await emitAck<JoinRoomSuccess>((ack) =>
      back.emit(
        'room:join',
        {
          roomId: room.roomId,
          reconnectToken: j2.data.reconnectToken,
          name: '玩家乙',
          avatar: '🐼'
        },
        ack
      )
    );
    assert.ok(recovered.ok);
    const view = recovered.data.snapshot.gameState as TabooHeadClientState;
    assert.equal(view.endsAt, deadline);
    assert.equal(view.mySlot.score, -1);
    assert.equal(view.mySlot.currentCard, null);
    assert.equal(view.players[targetPlayerId]!.currentCard, null);
    assert.ok(!('reserveDeck' in view));
    assert.equal(view.matchId, game().matchId);
    assert.deepEqual(view.mySlot.triggeredCards, []);
    assert.ok(view.events.every((event) => !('cardContent' in event)));
    const epoch = room.sessionEpoch;
    await endGame(s1);
    await restart();
    assert.notEqual(game().matchId, oldConfession.matchId);
    assert.equal(game().players[targetPlayerId]!.cardVersion, oldConfession.cardVersion);
    await action(back, 'self-confess', oldConfession);
    assert.equal(game().players[targetPlayerId]!.score, 0);
    assert.equal(game().players[targetPlayerId]!.cardVersion, oldConfession.cardVersion);
    assert.equal(
      app.roomManager.applyInternalGameAction(
        room.roomId,
        targetPlayerId,
        { type: 'timeout-taboo', payload: { expectedEndsAt: deadline } },
        { expectedEpoch: epoch }
      ).ok,
      false
    );
    assert.equal(game().eventCount, 0);
    game().endsAt = Date.now() + 100;
    await accuse();
    const lateApproval = approvalPayload();
    const timed = await waitFor(() => {
      const snap = getSnap1();
      const gs = snap?.gameState as TabooHeadClientState | null;
      return snap?.phase === 'ended' && gs?.winReason?.includes('畅玩时间到') ? gs : null;
    });
    assert.match(timed.winReason!, /未决指认已取消/);
    assert.equal(timed.activeAccusation, null);
    assert.equal(timed.winnerIds.length, 3);
    assert.equal((await approve(lateApproval)).ok, false);
    await restart();
    await accuse();
    const resolvedAt = Date.now();
    game().endsAt = resolvedAt;
    await approve();
    assert.equal(game().stage, 'finished');
    assert.equal(game().players[targetPlayerId]!.score, 0);
    await restart();
    game().endsAt = Date.now() + 150;
    await accuse();
    assert.ok(
      (await emitAck((ack) => s1.emit('room:switch-game', { gameId: 'number-bomb' }, ack))).ok
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(room.gameId, 'number-bomb');
    assert.equal(room.phase, 'lobby');

    const recordsRes = await fetch(`${app.baseUrl}/api/records?gameId=taboo-head`, {
      headers: { cookie }
    });
    const recordsJson = (await recordsRes.json()) as {
      ok: boolean;
      records: Array<{
        gameId: string;
        playerCount: number;
        endedAt: number;
        durationSec: number;
      }>;
    };
    assert.equal(recordsJson.ok, true);
    assert.equal(recordsJson.records.length, 4);
    assert.equal(recordsJson.records[0]!.gameId, 'taboo-head');
    assert.equal(recordsJson.records[0]!.playerCount, 3);
    assert.equal(recordsJson.records[0]!.endedAt, resolvedAt);

    await switchToPoints(back);
    const resetDeadline = game().startedAt;
    const resetStartedAt = game().startedAt;
    game().endsAt = resetDeadline;
    assert.ok((await emitAck((ack) => s1.emit('room:return-lobby', ack))).ok);
    assert.equal(room.phase, 'lobby');
    const afterDeadlineReset = await fetch(`${app.baseUrl}/api/records?gameId=taboo-head`, {
      headers: { cookie }
    });
    const afterDeadlineJson = (await afterDeadlineReset.json()) as {
      ok: boolean;
      records: Array<{
        gameId: string;
        playerCount: number;
        endedAt: number;
        durationSec: number;
      }>;
    };
    assert.equal(afterDeadlineJson.ok, true);
    assert.equal(afterDeadlineJson.records.length, 5);
    assert.equal(afterDeadlineJson.records[0]!.gameId, 'taboo-head');
    assert.equal(afterDeadlineJson.records[0]!.playerCount, 3);
    assert.equal(afterDeadlineJson.records[0]!.endedAt, resetDeadline);
    assert.equal(
      afterDeadlineJson.records[0]!.durationSec,
      Math.max(0, Math.round((resetDeadline - resetStartedAt) / 1000))
    );
  });

  async function startHunt(t: TestContext, mode: TabooHeadConfig['mode'], rescue = false) {
    const { app, pool, created, s1, s2, s3, j1, j2, j3, getSnap1, getSnap2, getSnap3 } =
      await createTestRoom(t, {
        hunting: true,
        mode,
        confirmRule: 'two',
        rescue,
        durationMinutes: rescue && mode === 'points' ? '15' : 'manual'
      });
    const room = app.roomManager.getRoom(created.room.roomId)!;
    const game = () => room.gameState as TabooHeadServerState;
    const host = { id: j1.data.playerId, socket: s1, latest: getSnap1 };
    const guest = { id: j2.data.playerId, socket: s2, latest: getSnap2 };
    const third = { id: j3.data.playerId, socket: s3, latest: getSnap3 };
    const seats = [host, guest, third];
    const seat = (id: string) => seats.find((s) => s.id === id)!;
    const action = (id: string, type: string, payload: Record<string, unknown>) =>
      emitAck((ack) => seat(id).socket.emit('game:action', { type, payload }, ack));
    const card = (targetPlayerId: string) => ({
      matchId: game().matchId,
      targetPlayerId,
      cardVersion: game().players[targetPlayerId]!.cardVersion
    });
    const pending = () => ({ matchId: game().matchId, accusationId: game().activeAccusation!.id });
    function checkView(id: string, view: TabooHeadClientState) {
      const target = game().huntTargets[id] ?? null;
      assert.equal(view.myTargetId, target);
      assert.equal(view.mySlot.playerId, id);
      assert.equal(view.mySlot.score, game().players[id]!.score);
      assert.doesNotMatch(JSON.stringify(view), /"(huntTargets|bounty|reserveDeck)":/);
      const rescueState = game().pendingRescue;
      if (rescueState) {
        assert.equal(view.activeAccusation, null);
        assert.ok(view.pendingRescue);
        const { id, targetPlayerId, accuserPlayerId, deadline, submitted } = view.pendingRescue;
        assert.equal(id, rescueState.id);
        assert.equal(targetPlayerId, rescueState.targetPlayerId);
        assert.equal(accuserPlayerId, rescueState.accuserPlayerId);
        assert.equal(deadline, rescueState.deadline);
        assert.equal(submitted, rescueState.submitted);
      } else assert.equal(view.pendingRescue, null);
      if (game().stage === 'finished') return;
      assert.equal(view.mySlot.currentCard, null);
      assert.equal(view.players[id]!.currentCard, null);
      const secret = game().players[id]!.currentCard;
      if (secret) assert.ok(!JSON.stringify(view).includes(JSON.stringify(secret.content)));
      if (target) {
        assert.notEqual(id, target);
        assert.ok(view.players[target]!.currentCard);
        assert.equal(
          view.players[target]!.currentCard!.content,
          game().players[target]!.currentCard!.content
        );
      }
    }
    async function checkViews(previous?: Record<string, string>) {
      const state = game();
      const alive = state.playerOrder.filter((id) => !state.players[id]!.eliminated);
      const expected = state.stage === 'finished' ? [] : alive.sort();
      assert.deepEqual(Object.keys(state.huntTargets).sort(), expected);
      assert.deepEqual(Object.values(state.huntTargets).sort(), expected);
      await Promise.all(
        seats.map(async ({ id, latest }) => {
          const view = await waitFor(() => {
            const gs = latest()?.gameState as TabooHeadClientState | null;
            return gs?.matchId === state.matchId &&
              gs.eventCount === state.eventCount &&
              gs.activeAccusation?.id === state.activeAccusation?.id &&
              gs.pendingRescue?.id === state.pendingRescue?.id &&
              gs.pendingRescue?.submitted === state.pendingRescue?.submitted &&
              gs.stage === state.stage
              ? gs
              : null;
          });
          checkView(id, view);
          // 三人环只有两个方向，换卡后每个席位都应拿到新目标
          if (previous) assert.notEqual(view.myTargetId, previous[id]);
        })
      );
      return { ...state.huntTargets };
    }
    async function reconnectGuest() {
      assert.ok((await emitAck((ack) => s1.emit('room:toggle-lock', { locked: true }, ack))).ok);
      const before = { ...game().huntTargets };
      guest.socket.disconnect();
      guest.socket = await pool.connect(app.baseUrl);
      guest.latest = trackLatestSnapshot(guest.socket);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        guest.socket.emit(
          'room:join',
          {
            roomId: room.roomId,
            reconnectToken: j2.data.reconnectToken,
            name: '玩家乙',
            avatar: '🐼'
          },
          ack
        )
      );
      assert.ok(joined.ok);
      assert.equal(joined.data.playerId, guest.id);
      assert.deepEqual(game().huntTargets, before);
      checkView(guest.id, joined.data.snapshot.gameState as TabooHeadClientState);
    }
    return {
      game,
      host: host.id,
      guest: guest.id,
      third: third.id,
      action,
      card,
      pending,
      checkViews,
      reconnectGuest
    };
  }

  it('经典狩猎强制版本校验，锁房重连保持私密任务，双人确认后淘汰刷新并决出末位赢家', async (t) => {
    const { game, host, guest, third, action, card, pending, checkViews, reconnectGuest } =
      await startHunt(t, 'classic');
    const targets = await checkViews();
    const target = targets[guest]!;
    const voter = target === host ? third : host;
    const hit = card(target);
    await action(guest, 'accuse', { targetPlayerId: target });
    await action(guest, 'accuse', { targetPlayerId: target, matchId: hit.matchId });
    await action(target, 'self-confess', {});
    await action(host, 'replace-card', { targetPlayerId: guest });
    assert.equal(game().activeAccusation, null);
    assert.equal(game().eventCount, 0);
    assert.ok((await action(guest, 'accuse', hit)).ok);
    const vote = { ...pending(), vote: 'approve' };
    await reconnectGuest();
    await checkViews();
    await action(voter, 'vote-accusation', { vote: 'approve' });
    await action(target, 'vote-accusation', vote);
    await action(guest, 'host-resolve-accusation', { ...pending(), approve: true });
    assert.deepEqual(game().activeAccusation?.approvals, [guest]);
    assert.ok((await action(voter, 'vote-accusation', vote)).ok);
    assert.equal(game().players[target]!.eliminated, true);
    assert.equal(game().players[guest]!.score, 6);
    assert.equal(game().players[voter]!.score, 2);
    await checkViews();
    await action(target, 'accuse', card(guest));
    assert.equal(game().activeAccusation, null);
    await action(voter, 'accuse', card(guest));
    await action(host, 'host-resolve-accusation', { ...pending(), approve: true });
    assert.equal(game().stage, 'finished');
    assert.deepEqual(game().winnerIds, [voter]);
    await checkViews();
  });

  it('畅玩狩猎按指认时任务结算，驳回、跟票、自首和过期操作均无悬赏', async (t) => {
    const { game, host, guest, third, action, card, pending, checkViews } = await startHunt(
      t,
      'points'
    );
    const initial = await checkViews();
    const target = initial[guest]!;
    const other = target === host ? third : host;
    const hit = card(target);
    const resolve = (approve: boolean) =>
      action(host, 'host-resolve-accusation', { ...pending(), approve });
    const scores = () => [guest, target, other].map((id) => game().players[id]!.score);
    await action(guest, 'accuse', hit);
    const oldVote = { ...pending(), vote: 'approve' };
    await resolve(false);
    assert.deepEqual(scores(), [0, 0, 0]);
    assert.deepEqual(game().huntTargets, initial);
    await action(guest, 'accuse', hit);
    const current = pending();
    await action(other, 'vote-accusation', oldVote);
    assert.deepEqual(pending(), current);
    // 为非被指认者换卡，任务已反转，未决悬赏仍按原任务归属
    const swap = card(guest);
    await action(third, 'replace-card', swap);
    assert.deepEqual(card(guest), swap);
    await action(host, 'replace-card', swap);
    assert.deepEqual(pending(), current);
    const swapped = await checkViews(initial);
    await resolve(true);
    assert.deepEqual(scores(), [4, -1, 0]);
    const refreshed = await checkViews(swapped);
    await action(guest, 'accuse', hit);
    assert.equal(game().activeAccusation, null);
    // 指定猎人仅跟票，非指定发起人只拿基础分
    await action(other, 'accuse', card(target));
    await action(guest, 'vote-accusation', { ...pending(), vote: 'approve' });
    assert.deepEqual(scores(), [4, -2, 2]);
    const next = await checkViews(refreshed);
    await action(other, 'accuse', card(target));
    await action(target, 'self-confess', card(target));
    assert.deepEqual(scores(), [4, -3, 2]);
    await checkViews(next);
  });

  async function startRescue(t: TestContext, mode: TabooHeadConfig['mode']) {
    const table = await startHunt(t, mode, true);
    const { game, host, guest, third, action, card, pending, checkViews } = table;
    async function confirm(target = guest) {
      const targets = await checkViews();
      const hunter = [host, guest, third].find((id) => targets[id] === target)!;
      const voter = [host, guest, third].find((id) => id !== target && id !== hunter)!;
      const hit = card(target);
      assert.ok((await action(hunter, 'accuse', hit)).ok);
      const vote = { ...pending(), vote: 'approve' };
      const before = Date.now();
      assert.ok((await action(voter, 'vote-accusation', vote)).ok);
      const rescue = game().pendingRescue;
      assert.ok(rescue);
      assert.equal(game().activeAccusation, null);
      assert.equal(rescue.targetPlayerId, target);
      assert.equal(rescue.accuserPlayerId, hunter);
      assert.equal(rescue.submitted, false);
      assert.ok(rescue.deadline >= before + 30_000 && rescue.deadline <= Date.now() + 30_000);
      assert.deepEqual(card(target), hit);
      await checkViews();
      const payload = { matchId: game().matchId, accusationId: rescue.id };
      return { payload, hunter, hit, deadline: rescue.deadline };
    }
    return { ...table, confirm };
  }

  it('B07 锁房重连保密，反猜期间冻结操作，仅本人提交、房主裁定，猜中免扣且只记基础分', async (t) => {
    const { game, host, guest, third, action, card, confirm, reconnectGuest, checkViews } =
      await startRescue(t, 'points');
    const { payload, hunter, hit, deadline } = await confirm();
    const judge = { ...payload, correct: true };
    const blocked = await action(host, 'timeout-rescue', { ...payload, deadline });
    assert.ok(!blocked.ok && blocked.code === 'FORBIDDEN_ACTION');
    const frozen = structuredClone(game());
    await action(third, 'rescue-guess', payload);
    await action(host, 'rescue-pass', payload);
    await action(host, 'rescue-judge', judge);
    await action(guest, 'end-game', { matchId: payload.matchId });
    await action(host, 'accuse', card(third));
    await action(host, 'replace-card', card(third));
    await action(guest, 'self-confess', hit);
    const invalid = [
      { matchId: payload.matchId },
      { accusationId: payload.accusationId },
      { ...payload, matchId: 'old-match' },
      { ...payload, accusationId: 'old-accusation' }
    ];
    for (const stale of invalid) {
      await action(guest, 'rescue-guess', stale);
      await action(guest, 'rescue-pass', stale);
    }
    assert.deepEqual(game(), frozen);
    assert.ok((await action(guest, 'rescue-guess', payload)).ok);
    await reconnectGuest();
    await checkViews();
    assert.equal(game().pendingRescue?.submitted, true);
    assert.equal(game().pendingRescue?.deadline, deadline);
    const submitted = structuredClone(game());
    await action(guest, 'rescue-pass', payload);
    await action(guest, 'rescue-guess', payload);
    await action(guest, 'rescue-judge', judge);
    await action(third, 'rescue-judge', judge);
    await action(host, 'rescue-judge', payload);
    await action(host, 'rescue-judge', { ...payload, correct: 'true' });
    for (const stale of invalid) await action(host, 'rescue-judge', { ...stale, correct: true });
    assert.deepEqual(game(), submitted);
    assert.ok((await action(host, 'rescue-judge', judge)).ok);
    await action(host, 'rescue-judge', { ...payload, correct: false });
    assert.equal(game().pendingRescue, null);
    assert.equal(card(guest).cardVersion, hit.cardVersion + 1);
    assert.equal(game().players[guest]!.score, 0);
    assert.equal(game().players[hunter]!.score, 2);
    await checkViews();
  });

  it('B07 房主最后一命不能自判，旁人判对保命换卡，下一次判错淘汰并发赏', async (t) => {
    const { game, host, guest, third, action, card, confirm, checkViews } = await startRescue(
      t,
      'classic'
    );
    const first = await confirm(host);
    await action(host, 'rescue-guess', first.payload);
    const judge = { ...first.payload, correct: true };
    await action(host, 'rescue-judge', judge);
    assert.equal(game().pendingRescue?.submitted, true);
    await action(guest, 'rescue-judge', judge);
    assert.equal(game().pendingRescue, null);
    assert.equal(game().players[host]!.livesLeft, 1);
    assert.equal(game().players[first.hunter]!.score, 2);
    assert.equal(card(host).cardVersion, first.hit.cardVersion + 1);
    const second = await confirm(host);
    const previousScore = game().players[second.hunter]!.score;
    await action(host, 'rescue-guess', second.payload);
    await action(third, 'rescue-judge', judge);
    assert.equal(game().pendingRescue?.id, second.payload.accusationId);
    await action(third, 'rescue-judge', { ...second.payload, correct: false });
    assert.equal(game().pendingRescue, null);
    assert.equal(game().players[host]!.eliminated, true);
    assert.equal(game().players[second.hunter]!.score, previousScore + 6); // 抓中、悬赏、存活各 2 分
    await checkViews();
  });

  it('B07 本人放弃只结算一次，自首跳过反猜，房主可提前结束未决反猜', async (t) => {
    const { game, host, guest, action, card, confirm, checkViews } = await startRescue(t, 'points');
    const { payload, hunter, hit } = await confirm();
    await action(guest, 'rescue-pass', payload);
    await action(guest, 'rescue-pass', payload);
    assert.equal(game().pendingRescue, null);
    assert.equal(card(guest).cardVersion, hit.cardVersion + 1);
    assert.equal(game().players[guest]!.score, -1);
    assert.equal(game().players[hunter]!.score, 4);
    await action(guest, 'self-confess', card(guest));
    assert.equal(game().pendingRescue, null);
    assert.equal(game().players[guest]!.score, -2);
    await confirm();
    await action(host, 'end-game', { matchId: payload.matchId });
    assert.equal(game().stage, 'finished');
    assert.equal(game().pendingRescue, null);
    assert.equal(game().players[guest]!.score, -2);
    await checkViews();
  });

  for (const totalFirst of [false, true]) {
    it(`B07 短计时${totalFirst ? '总期限优先取消反猜' : '待裁定超时按猜错结算一次'}`, async (t) => {
      const { game, host, guest, action, card, confirm, checkViews } = await startRescue(
        t,
        'points'
      );
      const { payload, hunter, hit } = await confirm();
      // 仅缩短本房间的期限，提交后由真实 Socket 调度定时器，不再发动作推动到期
      const deadline = Date.now() + 250;
      game().pendingRescue!.deadline = deadline;
      if (totalFirst) game().endsAt = deadline;
      assert.ok((await action(guest, 'rescue-guess', payload)).ok);
      assert.equal(game().pendingRescue?.submitted, true);
      assert.equal(game().pendingRescue?.deadline, deadline);
      await waitFor(() => (game().pendingRescue === null ? game() : null));
      assert.ok(Date.now() >= deadline);
      await checkViews();
      await action(host, 'rescue-judge', { ...payload, correct: true });
      assert.equal(game().stage, totalFirst ? 'finished' : 'playing');
      if (totalFirst) assert.equal(game().endedAt, deadline);
      assert.equal(card(guest).cardVersion, hit.cardVersion + (totalFirst ? 0 : 1));
      assert.equal(game().players[guest]!.score, totalFirst ? 0 : -1);
      assert.equal(game().players[hunter]!.score, totalFirst ? 0 : 4);
    });
  }
});
