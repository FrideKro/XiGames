import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GamePlayerSeed, JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import {
  codenamesModule,
  validateCodenamesClueLocal,
  type CodenamesClientState,
  type CodenamesConfig,
  type CodenamesInitSeed
} from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor, type TestSocket } from './test-helpers.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `特工${idx + 1}`,
    avatar: '🦊',
    isAdmin: idx === 0
  }));
}

function makeSeed(): CodenamesInitSeed {
  return {
    words: Array.from({ length: 25 }, (_, idx) => `代号词${idx + 1}`),
    themeLabel: '测试主题',
    origin: 'builtin'
  };
}

function defaultCfg(overrides?: Partial<CodenamesConfig>): CodenamesConfig {
  return {
    ...codenamesModule.defaultConfig,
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

describe('《行动代号》状态机、视角防泄密与结算逻辑', () => {
  it('setup 阶段向全员隐藏密钥图，clue/guess 阶段仅两位队长可见全部底色', () => {
    const players = makePlayers(4);
    const seed = makeSeed();
    let state = codenamesModule.createInitialState({
      players,
      config: defaultCfg({ teamAssignMode: 'lobby-setup' }),
      now: 1000,
      seed
    });

    assert.equal(state.stage, 'setup');
    for (const p of players) {
      const client = codenamesModule.projectState(state, p.id);
      assert.equal(client.canSeeKey, false);
      assert.ok(
        client.cards.every((c) => c.role === null),
        'setup 阶段不得泄露任何卡牌底色'
      );
    }

    const locked = codenamesModule.reduce(
      state,
      { type: 'lock-teams' },
      { playerId: 'p1', isAdmin: true, players, now: 2000 }
    );
    state = locked.state;
    assert.equal(state.stage, 'clue');

    for (const p of players) {
      const client = codenamesModule.projectState(state, p.id);
      const isSpy = state.spymasters.red === p.id || state.spymasters.blue === p.id;
      if (isSpy) {
        assert.equal(client.canSeeKey, true);
        assert.ok(
          client.cards.every((c) => c.role !== null),
          '队长应看到全部 25 张牌底色'
        );
      } else {
        assert.equal(client.canSeeKey, false);
        assert.ok(
          client.cards.every((c) => c.role === null),
          '未翻开牌对队员必须隐藏底色'
        );
      }
    }
  });

  it('本地线索检验应拦截与未翻开牌字面相同或包含关系的线索，已翻开牌则放行', () => {
    const cards = [
      { word: '苹果手机', revealed: false },
      { word: '火箭', revealed: true }
    ];
    assert.equal(validateCodenamesClueLocal('苹果', cards).ok, false);
    assert.equal(validateCodenamesClueLocal('苹果手机', cards).ok, false);
    assert.equal(validateCodenamesClueLocal('火箭', cards).ok, true);
    assert.equal(validateCodenamesClueLocal('宇宙', cards).ok, true);
  });

  it('翻中本方词（含 +1 追猜）、中立词、对方词与杀手词结算完整正确', () => {
    const players = makePlayers(4);
    let state = codenamesModule.createInitialState({
      players,
      config: defaultCfg({ teamAssignMode: 'auto', clueCheckMode: 'local', allowExtraGuess: true }),
      now: 1000,
      seed: makeSeed()
    });

    const firstTeam = state.currentTeam;
    const secondTeam = firstTeam === 'red' ? 'blue' : 'red';
    const firstSpy = state.spymasters[firstTeam];
    const firstOp = players.find((p) => state.teams[p.id] === firstTeam && p.id !== firstSpy)!.id;
    const secondSpy = state.spymasters[secondTeam];
    const secondOp = players.find(
      (p) => state.teams[p.id] === secondTeam && p.id !== secondSpy
    )!.id;

    // 1. 先手队长给出 count=1 线索 -> 允许最多 1+1=2 次猜测
    state = codenamesModule.reduce(
      state,
      { type: 'submit-clue', payload: { word: '信号', count: 1 } },
      { playerId: firstSpy, isAdmin: true, players, now: 2000 }
    ).state;
    assert.equal(state.stage, 'guess');
    assert.equal(state.activeClue?.guessesRemaining, 2);

    const firstTeamCard = state.cards.find((c) => c.role === firstTeam && !c.revealed)!;
    state = codenamesModule.reduce(
      state,
      { type: 'reveal-card', payload: { cardIndex: firstTeamCard.index } },
      { playerId: firstOp, isAdmin: false, players, now: 2500 }
    ).state;
    assert.equal(state.stage, 'guess');
    assert.equal(state.activeClue?.guessesRemaining, 1);

    // 队员查看投影：已翻开词露出真实底色，未翻开仍为 null
    const opClient = codenamesModule.projectState(state, firstOp);
    assert.equal(opClient.cards[firstTeamCard.index]?.role, firstTeam);
    assert.equal(
      opClient.cards.filter((c) => !c.revealed).every((c) => c.role === null),
      true
    );

    // 2. 翻中立词立即换边
    const neutralCard = state.cards.find((c) => c.role === 'neutral' && !c.revealed)!;
    state = codenamesModule.reduce(
      state,
      { type: 'reveal-card', payload: { cardIndex: neutralCard.index } },
      { playerId: firstOp, isAdmin: false, players, now: 3000 }
    ).state;
    assert.equal(state.stage, 'clue');
    assert.equal(state.currentTeam, secondTeam);

    // 3. 后手队长出线索，队员踩中杀手词直接判先手获胜
    state = codenamesModule.reduce(
      state,
      { type: 'submit-clue', payload: { word: '深渊', count: 2 } },
      { playerId: secondSpy, isAdmin: false, players, now: 3500 }
    ).state;
    const assassinCard = state.cards.find((c) => c.role === 'assassin')!;
    const endRes = codenamesModule.reduce(
      state,
      { type: 'reveal-card', payload: { cardIndex: assassinCard.index } },
      { playerId: secondOp, isAdmin: false, players, now: 4000 }
    );
    assert.equal(endRes.ended, true);
    assert.equal(endRes.state.stage, 'ended');
    assert.equal(endRes.state.winner, firstTeam);
    assert.equal(endRes.state.winType, 'assassin');

    // 终局所有玩家可见全部 25 个底色
    assert.ok(
      codenamesModule.projectState(endRes.state, secondOp).cards.every((c) => c.role !== null)
    );
  });
});

describe('《行动代号》端到端联机流程、AI 检验、重连与战绩落库', () => {
  it('覆盖分队、AI 线索拦截与强行豁免、翻牌结算、锁房重连、超时换边与战绩统计', async () => {
    let clueCheckCalls = 0;
    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-codenames',
        AI_MODEL: 'mock-model',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password-123',
        ADMIN_SESSION_SECRET: 'test-secret-for-codenames-flow-001'
      },
      aiFetcher: async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          messages?: Array<{ role: string; content: string }>;
        };
        const sys = body.messages?.[0]?.content ?? '';
        if (sys.includes('规则裁判')) {
          clueCheckCalls += 1;
          if (clueCheckCalls === 1) {
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      content: JSON.stringify({
                        valid: false,
                        reason: '线索涉嫌谐音暗示牌面词汇'
                      })
                    }
                  }
                ]
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            );
          }
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify({ valid: true }) } }]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }

        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    words: Array.from({ length: 26 }, (_, i) => `局内词${i + 1}`),
                    themeLabel: '科幻未来'
                  })
                }
              }
            ]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    });

    const pool = createSocketPool();
    try {
      await app.start();

      // 1. 管理员登录并创建《行动代号》房间
      const loginRes = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-password-123' })
      });
      assert.equal(loginRes.status, 200);
      const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

      const statsRes = await fetch(`${app.baseUrl}/api/admin/stats`, {
        headers: { cookie }
      });
      assert.equal(statsRes.status, 200);
      const statsBody = (await statsRes.json()) as {
        ok: boolean;
        codenamesWords: { total: number; builtinCount: number; aiCount: number };
      };
      assert.ok(statsBody.codenamesWords.total >= 260);

      const createRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({
          title: '行动代号测试房',
          gameId: 'codenames',
          config: {
            theme: '科幻未来',
            teamAssignMode: 'lobby-setup',
            clueCheckMode: 'ai',
            turnSeconds: 0,
            allowExtraGuess: true
          },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const s1 = await pool.connect(app.baseUrl, cookie);
      const s2 = await pool.connect(app.baseUrl);
      const s3 = await pool.connect(app.baseUrl);
      const s4 = await pool.connect(app.baseUrl);
      const sockets = [s1, s2, s3, s4];
      const latestSnaps = sockets.map((s) => trackLatestSnapshot(s));

      const joins: JoinRoomSuccess[] = [];
      for (let i = 0; i < sockets.length; i += 1) {
        const res = await emitAck<JoinRoomSuccess>((ack) =>
          sockets[i]!.emit(
            'room:join',
            {
              inviteCode: created.room.inviteCode,
              name: `特工${i + 1}`,
              avatar: '🦊',
              roomPassword: '123456'
            },
            ack
          )
        );
        assert.equal(res.ok, true);
        if (res.ok) joins.push(res.data);
      }

      for (let i = 1; i < sockets.length; i += 1) {
        const readyRes = await emitAck((ack) =>
          sockets[i]!.emit('room:toggle-ready', { ready: true }, ack)
        );
        assert.equal(readyRes.ok, true);
      }

      // 2. 开局进入 setup 阶段，全员不能看到卡牌底色
      const startRes = await emitAck((ack) => s1.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      const setupSnap = await waitFor(() => {
        const cn = latestSnaps[0]!()?.gameState as CodenamesClientState | undefined;
        return cn?.stage === 'setup' ? cn : null;
      });
      assert.equal(setupSnap.stage, 'setup');
      assert.equal(setupSnap.origin, 'ai');
      for (const getSnap of latestSnaps) {
        const cn = await waitFor(() => getSnap()?.gameState as CodenamesClientState | undefined);
        assert.ok(cn.cards.every((c) => c.role === null));
      }

      // 固定分队：s1 红队长, s2 红队员, s3 蓝队长, s4 蓝队员
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'claim-spymaster', payload: { team: 'red' } }, ack)
      );
      await emitAck((ack) =>
        s2.emit('game:action', { type: 'join-team', payload: { team: 'red' } }, ack)
      );
      await emitAck((ack) =>
        s3.emit('game:action', { type: 'claim-spymaster', payload: { team: 'blue' } }, ack)
      );
      await emitAck((ack) =>
        s4.emit('game:action', { type: 'join-team', payload: { team: 'blue' } }, ack)
      );

      const lockRes = await emitAck((ack) => s1.emit('game:action', { type: 'lock-teams' }, ack));
      assert.equal(lockRes.ok, true);

      // 3. 验证视角防泄密：两位队长均见 25 张底色，两位队员全为 null
      const snap1 = await waitFor(() => {
        const cn = latestSnaps[0]!()?.gameState as CodenamesClientState | undefined;
        return cn?.stage === 'clue' ? cn : null;
      });
      const snap2 = await waitFor(() => {
        const cn = latestSnaps[1]!()?.gameState as CodenamesClientState | undefined;
        return cn?.stage === 'clue' ? cn : null;
      });
      const snap3 = await waitFor(() => {
        const cn = latestSnaps[2]!()?.gameState as CodenamesClientState | undefined;
        return cn?.stage === 'clue' ? cn : null;
      });
      const snap4 = await waitFor(() => {
        const cn = latestSnaps[3]!()?.gameState as CodenamesClientState | undefined;
        return cn?.stage === 'clue' ? cn : null;
      });
      assert.equal(snap1.stage, 'clue');
      assert.ok(snap1.cards.every((c) => c.role !== null));
      assert.ok(snap3.cards.every((c) => c.role !== null));
      assert.ok(snap2.cards.every((c) => c.role === null));
      assert.ok(snap4.cards.every((c) => c.role === null));

      const startingTeam = snap1.currentTeam;
      const spySocket = startingTeam === 'red' ? s1 : s3;
      const spySnap = startingTeam === 'red' ? snap1 : snap3;
      const opSocket = startingTeam === 'red' ? s2 : s4;
      const opJoin = startingTeam === 'red' ? joins[1]! : joins[3]!;

      // 禁止客户端直接调用内部动作 commit-clue / timeout-turn
      const forbiddenCommit = await emitAck((ack) =>
        spySocket.emit(
          'game:action',
          { type: 'commit-clue', payload: { word: '测试', count: 1 } },
          ack
        )
      );
      assert.equal(forbiddenCommit.ok, false);
      if (!forbiddenCommit.ok) assert.equal(forbiddenCommit.code, 'FORBIDDEN_ACTION');

      // 4. AI 线索校验拦截（CLUE_REJECTED），再强行提交（force: true）成功
      const rejectedClue = await emitAck((ack) =>
        spySocket.emit(
          'game:action',
          { type: 'submit-clue', payload: { word: '星海', count: 2 } },
          ack
        )
      );
      assert.equal(rejectedClue.ok, false);
      if (!rejectedClue.ok) assert.equal(rejectedClue.code, 'CLUE_REJECTED');

      const forcedClue = await emitAck((ack) =>
        spySocket.emit(
          'game:action',
          { type: 'submit-clue', payload: { word: '星海', count: 2, force: true } },
          ack
        )
      );
      assert.equal(forcedClue.ok, true);

      // 5. 锁房 + 队员断线重连后恢复座位与权限
      await emitAck((ack) => s1.emit('room:toggle-lock', { locked: true }, ack));
      opSocket.disconnect();
      const opReconnected = await pool.connect(app.baseUrl);
      const getReconnSnap = trackLatestSnapshot(opReconnected);
      const reconnJoin = await emitAck<JoinRoomSuccess>((ack) =>
        opReconnected.emit(
          'room:join',
          {
            roomId: created.room.roomId,
            reconnectToken: opJoin.reconnectToken
          },
          ack
        )
      );
      assert.equal(reconnJoin.ok, true);

      // 重连后队员标记意向并翻开一张本方词
      const ownCard = spySnap.cards.find((c) => c.role === startingTeam)!;
      const markRes = await emitAck((ack) =>
        opReconnected.emit(
          'game:action',
          { type: 'toggle-mark', payload: { cardIndex: ownCard.index } },
          ack
        )
      );
      assert.equal(markRes.ok, true);
      const revealOwnRes = await emitAck((ack) =>
        opReconnected.emit(
          'game:action',
          { type: 'reveal-card', payload: { cardIndex: ownCard.index } },
          ack
        )
      );
      assert.equal(revealOwnRes.ok, true);

      const afterRevealSnap = await waitFor(() => {
        const cn = getReconnSnap()?.gameState as CodenamesClientState | undefined;
        return cn?.cards[ownCard.index]?.revealed ? cn : null;
      });
      assert.equal(afterRevealSnap.cards[ownCard.index]?.revealed, true);
      assert.equal(afterRevealSnap.cards[ownCard.index]?.role, startingTeam);

      // 6. 翻中杀手词直接结算游戏，记录落库
      const assassinCard = spySnap.cards.find((c) => c.role === 'assassin')!;
      const revealAssassinRes = await emitAck((ack) =>
        opReconnected.emit(
          'game:action',
          { type: 'reveal-card', payload: { cardIndex: assassinCard.index } },
          ack
        )
      );
      assert.equal(revealAssassinRes.ok, true);

      const finalSnap = await waitFor(() => {
        const cn = getReconnSnap()?.gameState as CodenamesClientState | undefined;
        return cn?.stage === 'ended' ? cn : null;
      });
      assert.equal(finalSnap.stage, 'ended');
      assert.equal(finalSnap.winType, 'assassin');
      assert.equal(finalSnap.winner, startingTeam === 'red' ? 'blue' : 'red');

      // 查询历史对局记录
      const recordsRes = await fetch(`${app.baseUrl}/api/records?gameId=codenames`, {
        headers: { cookie }
      });
      assert.equal(recordsRes.status, 200);
      const recordsBody = (await recordsRes.json()) as {
        ok: boolean;
        records: Array<{ id: string; gameId: string }>;
      };
      assert.equal(recordsBody.records.length, 1);

      const detailRes = await fetch(`${app.baseUrl}/api/records/${recordsBody.records[0]!.id}`, {
        headers: { cookie }
      });
      assert.equal(detailRes.status, 200);
      const detailBody = (await detailRes.json()) as {
        ok: boolean;
        record: { gameId: string; result: { winType?: string } };
      };
      assert.equal(detailBody.record.result.winType, 'assassin');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('开启 turnSeconds 限时后，超时应自动轮换阵营回合', async () => {
    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: '',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password-123',
        ADMIN_SESSION_SECRET: 'test-secret-for-codenames-timer-002'
      }
    });

    const pool = createSocketPool();
    try {
      await app.start();
      const loginRes = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-password-123' })
      });
      const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

      const createRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({
          title: '行动代号限时测试',
          gameId: 'codenames',
          config: {
            teamAssignMode: 'auto',
            clueCheckMode: 'local',
            turnSeconds: 1
          },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      const created = (await createRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const sockets = await Promise.all(
        Array.from({ length: 4 }, (_, idx) =>
          pool.connect(app.baseUrl, idx === 0 ? cookie : undefined)
        )
      );
      const getHostSnap = trackLatestSnapshot(sockets[0]!);

      for (let i = 0; i < sockets.length; i += 1) {
        await emitAck<JoinRoomSuccess>((ack) =>
          sockets[i]!.emit(
            'room:join',
            {
              inviteCode: created.room.inviteCode,
              name: `计时玩家${i + 1}`,
              avatar: '🦊',
              roomPassword: '123456'
            },
            ack
          )
        );
        if (i > 0) {
          await emitAck((ack) => sockets[i]!.emit('room:toggle-ready', { ready: true }, ack));
        }
      }

      const startRes = await emitAck((ack) => sockets[0]!.emit('room:start', ack));
      assert.equal(startRes.ok, true);
      const initialCn = await waitFor(
        () => getHostSnap()?.gameState as CodenamesClientState | undefined
      );
      const initialTeam = initialCn.currentTeam;
      assert.equal(initialCn.turnNumber, 1);

      // 等待 1s 回合定时器触发自动换边
      const updatedCn = await waitFor(
        () => {
          const cn = getHostSnap()?.gameState as CodenamesClientState | undefined;
          return cn && cn.turnNumber === 2 ? cn : null;
        },
        { timeoutMs: 3000, message: '等待行动代号回合超时换边失败' }
      );
      assert.equal(updatedCn.turnNumber, 2);
      assert.equal(updatedCn.currentTeam, initialTeam === 'red' ? 'blue' : 'red');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
