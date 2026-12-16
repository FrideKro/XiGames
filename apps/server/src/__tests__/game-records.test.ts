import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { NumberBombClientState } from '@xigames/games';
import type {
  AuthUserPublic,
  GameId,
  GameRecordDetail,
  GameRecordSummary,
  GameRecordSummaryDraft,
  JoinRoomSuccess,
  RoomPublicSnapshot
} from '@xigames/shared';
import { GameRecordRepo } from '../db/gameRecordRepo.js';
import { PartySessionRepo } from '../db/partySessionRepo.js';
import { AppDatabase } from '../db/database.js';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor } from './test-helpers.js';

function createTestEnv() {
  return {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '0',
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: 'admin-password-123',
    ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
    DATABASE_PATH: ':memory:',
    AI_API_KEY: ''
  };
}

async function loginAs(baseUrl: string, username: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  assert.equal(res.status, 200);
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

describe('游戏对局记录自动落库与权限过滤测试', () => {
  it('《数字炸弹》结算时应自动落库，参与者可见而无关用户无权查看，管理员可全局巡检与删除', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    const pool = createSocketPool();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');

      for (const u of [
        { username: 'alice', password: 'alice-pass-123', displayName: '爱丽丝' },
        { username: 'bob', password: 'bob-pass-123', displayName: '鲍勃' },
        { username: 'charlie', password: 'charlie-pass-123', displayName: '查理' }
      ]) {
        const res = await fetch(`${app.baseUrl}/api/admin/users`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie: adminCookie },
          body: JSON.stringify(u)
        });
        assert.equal(res.status, 201);
      }

      const aliceCookie = await loginAs(app.baseUrl, 'alice', 'alice-pass-123');
      const bobCookie = await loginAs(app.baseUrl, 'bob', 'bob-pass-123');
      const charlieCookie = await loginAs(app.baseUrl, 'charlie', 'charlie-pass-123');

      const aliceMe = (await (
        await fetch(`${app.baseUrl}/api/auth/me`, { headers: { cookie: aliceCookie } })
      ).json()) as { user: AuthUserPublic };

      // alice 开数字炸弹房（区间 1~50，二分猜测最多 6 步必定引爆）
      const roomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: aliceCookie },
        body: JSON.stringify({
          title: '周五聚会局',
          gameId: 'number-bomb',
          config: { rangeMax: '50', strictTurnOrder: false, customPunishment: '喝一杯' },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      assert.equal(roomRes.status, 201);
      const { room } = (await roomRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const sAlice = await pool.connect(app.baseUrl, aliceCookie);
      const sBob = await pool.connect(app.baseUrl, bobCookie);
      const sGuest = await pool.connect(app.baseUrl);

      let latestSnap: RoomPublicSnapshot<NumberBombClientState> | null = null;
      sAlice.on('room:snapshot', (s) => {
        latestSnap = s as RoomPublicSnapshot<NumberBombClientState>;
      });

      const j1 = await emitAck<JoinRoomSuccess>((ack) =>
        sAlice.emit('room:join', { roomId: room.roomId }, ack)
      );
      const j2 = await emitAck<JoinRoomSuccess>((ack) =>
        sBob.emit('room:join', { inviteCode: room.inviteCode, roomPassword: '123456' }, ack)
      );
      const j3 = await emitAck<JoinRoomSuccess>((ack) =>
        sGuest.emit(
          'room:join',
          { inviteCode: room.inviteCode, name: '路人游客', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(j1.ok && j2.ok && j3.ok, true);

      assert.equal((await emitAck((ack) => sAlice.emit('room:start', ack))).ok, true);
      await waitFor(() => latestSnap?.phase === 'playing');

      // 二分猜数直到炸弹引爆
      for (let step = 0; step < 10; step += 1) {
        const snap = latestSnap as RoomPublicSnapshot<NumberBombClientState> | null;
        if (!snap || snap.phase === 'ended' || !snap.gameState) break;
        const prevLen = snap.gameState.history.length;
        const guessNum = Math.floor((snap.gameState.minBound + snap.gameState.maxBound) / 2);
        const actor = step % 2 === 0 ? sBob : sGuest;
        const res = await emitAck((ack) =>
          actor.emit('game:action', { type: 'guess', payload: { value: guessNum } }, ack)
        );
        assert.equal(res.ok, true);
        await waitFor(
          () =>
            latestSnap?.phase === 'ended' || (latestSnap?.gameState?.history.length ?? 0) > prevLen
        );
      }

      const endedSnap = await waitFor(() => (latestSnap?.phase === 'ended' ? latestSnap : null));
      const revealedBomb = endedSnap.gameState?.revealedBomb;
      assert.equal(typeof revealedBomb, 'number');

      // 1. 房主 alice 与参与者 bob 均能查询到该条游戏记录
      const aliceRecords = (await (
        await fetch(`${app.baseUrl}/api/records`, { headers: { cookie: aliceCookie } })
      ).json()) as { ok: true; records: GameRecordSummary[]; total: number };
      assert.equal(aliceRecords.total, 1);
      const rec = aliceRecords.records[0]!;
      assert.equal(rec.gameId, 'number-bomb');
      assert.equal(rec.roomTitle, '周五聚会局');
      assert.equal(rec.ownerUserId, aliceMe.user.id);
      assert.equal(rec.playerCount, 3);
      assert.ok(rec.topicSummary.includes(`炸弹 ${revealedBomb}`));
      assert.equal(rec.players.filter((p) => p.isGuest).length, 1);
      assert.equal(rec.players.filter((p) => p.isWinner === false).length, 1);
      assert.equal(rec.players.filter((p) => p.isWinner === true).length, 2);

      const bobRecords = (await (
        await fetch(`${app.baseUrl}/api/records`, { headers: { cookie: bobCookie } })
      ).json()) as { ok: true; records: GameRecordSummary[]; total: number };
      assert.equal(bobRecords.total, 1);

      // 2. 无关用户 charlie 看不到且不能请求详情
      const charlieRecords = (await (
        await fetch(`${app.baseUrl}/api/records`, { headers: { cookie: charlieCookie } })
      ).json()) as { ok: true; records: GameRecordSummary[]; total: number };
      assert.equal(charlieRecords.total, 0);

      const charlieDetail = await fetch(`${app.baseUrl}/api/records/${rec.id}`, {
        headers: { cookie: charlieCookie }
      });
      assert.equal(charlieDetail.status, 403);

      // 3. 参与者可查详情，普通用户无权删除，管理员可全局查看并删除
      const bobDetailRes = await fetch(`${app.baseUrl}/api/records/${rec.id}`, {
        headers: { cookie: bobCookie }
      });
      assert.equal(bobDetailRes.status, 200);
      const bobDetail = (await bobDetailRes.json()) as { ok: true; record: GameRecordDetail };
      assert.equal(bobDetail.record.result.secretBomb, revealedBomb);

      const aliceDelete = await fetch(`${app.baseUrl}/api/records/${rec.id}`, {
        method: 'DELETE',
        headers: { cookie: aliceCookie }
      });
      assert.equal(aliceDelete.status, 403);

      const adminAll = (await (
        await fetch(`${app.baseUrl}/api/records?scope=all`, { headers: { cookie: adminCookie } })
      ).json()) as { ok: true; total: number };
      assert.equal(adminAll.total, 1);

      const adminDelete = await fetch(`${app.baseUrl}/api/records/${rec.id}`, {
        method: 'DELETE',
        headers: { cookie: adminCookie }
      });
      assert.equal(adminDelete.status, 200);

      const afterDelete = (await (
        await fetch(`${app.baseUrl}/api/records?scope=all`, { headers: { cookie: adminCookie } })
      ).json()) as { ok: true; total: number };
      assert.equal(afterDelete.total, 0);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('《真心话大冒险》零轮次返回大厅不写空记录，完成至少一轮后返回大厅应落库汇总', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    const pool = createSocketPool();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');
      const roomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '暖场真心话',
          gameId: 'truth-or-dare',
          config: { allowAnySpin: true, duoTurnMode: false },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      const { room } = (await roomRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);
      let snap: RoomPublicSnapshot | null = null;
      s1.on('room:snapshot', (s) => {
        snap = s;
      });

      const j1 = await emitAck<JoinRoomSuccess>((ack) =>
        s1.emit('room:join', { roomId: room.roomId, name: '房主' }, ack)
      );
      const j2 = await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit(
          'room:join',
          { inviteCode: room.inviteCode, name: '玩家二', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(j1.ok && j2.ok, true);
      if (!j1.ok || !j2.ok) throw new Error('join failed');

      // 第一次：开局后未抽选直接返回大厅 -> 不落库
      assert.equal((await emitAck((ack) => s1.emit('room:start', ack))).ok, true);
      await waitFor(() => snap?.phase === 'playing');
      assert.equal((await emitAck((ack) => s1.emit('room:return-lobby', ack))).ok, true);
      await waitFor(() => snap?.phase === 'lobby');

      const emptyList = (await (
        await fetch(`${app.baseUrl}/api/records`, { headers: { cookie: adminCookie } })
      ).json()) as { total: number };
      assert.equal(emptyList.total, 0);

      // 第二次：完成 1 轮抽题后返回大厅 -> 落库 1 条
      assert.equal((await emitAck((ack) => s1.emit('room:start', ack))).ok, true);
      await waitFor(() => snap?.phase === 'playing');
      assert.equal(
        (
          await emitAck((ack) =>
            s1.emit(
              'game:action',
              { type: 'spin', payload: { targetPlayerId: j2.data.playerId } },
              ack
            )
          )
        ).ok,
        true
      );
      assert.equal(
        (
          await emitAck((ack) =>
            s2.emit('game:action', { type: 'pick-choice', payload: { choice: 'truth' } }, ack)
          )
        ).ok,
        true
      );
      assert.equal(
        (
          await emitAck((ack) =>
            s2.emit(
              'game:action',
              { type: 'complete-round', payload: { status: 'completed' } },
              ack
            )
          )
        ).ok,
        true
      );
      assert.equal((await emitAck((ack) => s1.emit('room:return-lobby', ack))).ok, true);

      const savedList = (await (
        await fetch(`${app.baseUrl}/api/records?gameId=truth-or-dare`, {
          headers: { cookie: adminCookie }
        })
      ).json()) as { total: number; records: GameRecordSummary[] };
      assert.equal(savedList.total, 1);
      assert.ok(savedList.records[0]?.winnerSummary.includes('完成 1 轮'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('按席位同步历史摘要、结果和既有分享，保留同名词条、游客与删号快照', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    try {
      const cookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');
      const admin = app.userRepo.findByUsername('admin')!;
      const created = app.userRepo.createUser({ username: '苹果' });
      assert.ok(created.ok);
      const userId = created.user.id;
      const viewer = { userId: admin.id, role: admin.role };
      const save = (
        gameId: GameId,
        winnerSummary: string,
        result: GameRecordSummaryDraft['result'],
        players: GameRecordSummaryDraft['players'],
        guestName = '游客'
      ) => {
        app.gameRecordRepo.saveRecord({
          id: gameId,
          roomId: 'room',
          roomTitle: '苹果局',
          gameName: gameId,
          gameId,
          entryPolicy: 'guest',
          ownerUserId: admin.id,
          ownerName: admin.displayName,
          startedAt: 1000,
          endedAt: 2000,
          durationSec: 1,
          draft: { winnerSummary, topicSummary: '词条：苹果', result, players },
          playersMeta: new Map([
            ['a', { userId, nickname: '苹果', avatar: 'A', isGuest: false }],
            ['g', { userId: null, nickname: guestName, avatar: 'G', isGuest: true }]
          ])
        });
      };
      const detail = (id: string) => {
        const response = app.gameRecordRepo.getRecordDetail(id, viewer);
        assert.equal(response.status, 'ok');
        return response.record;
      };
      const tied = [
        { playerSeatId: 'g', score: 6, isWinner: true },
        { playerSeatId: 'a', score: 6, isWinner: true }
      ];
      save(
        'number-bomb',
        '苹果 踩中炸弹（42）',
        {
          loserPlayerId: 'a',
          secretBomb: 42,
          punishment: '吃苹果'
        },
        [
          { playerSeatId: 'g', isWinner: true },
          { playerSeatId: 'a', isWinner: false }
        ]
      );
      save(
        'fake-artist',
        '卧底画家获胜',
        {
          fakePlayerId: 'a',
          fakePlayerName: '苹果',
          playerNames: { a: '苹果', g: '苹果' },
          secretWord: '苹果',
          fakeGuess: { guess: '苹果' }
        },
        tied,
        '苹果'
      );
      save(
        'taboo-head',
        '苹果、苹果 胜出',
        {
          cardsSummary: [
            { playerName: '苹果', cards: ['苹果'] },
            { playerName: '苹果', cards: ['苹果'] }
          ]
        },
        tied,
        '苹果'
      );
      save(
        'wavelength',
        '游客、苹果 夺冠',
        {
          topScore: 6,
          winnerNames: ['游客', '苹果'],
          leaderboard: [
            { playerId: 'g', name: '游客', score: 6 },
            { playerId: 'a', name: '苹果', score: 6 }
          ],
          roundHighlights: [{ psychicName: '苹果', clue: '苹果', left: '苹果' }]
        },
        tied
      );
      save(
        'party-toolbox',
        '记分领跑：苹果（8 分）',
        {
          transactionCount: 1,
          scoreEntries: [
            { playerId: 'a', name: '苹果', score: 8 },
            { playerId: null, name: '苹果', score: 7 }
          ],
          wheelHistory: [{ label: '苹果' }]
        },
        [{ playerSeatId: 'a', score: 8 }]
      );
      save(
        'one-night-werewolf',
        '好人阵营获胜',
        {
          eliminatedNames: ['苹果'],
          winReason: '被处决者：苹果（狼人）。好人阵营获胜！'
        },
        [{ playerSeatId: 'a', roleLabel: '村民→狼人', detail: { eliminated: true } }]
      );
      save(
        'codenames',
        '误触杀手词「苹果」',
        {
          clueSummary: [
            { spymasterName: '苹果', word: '苹果', guesses: [{ playerName: '游客', word: '苹果' }] }
          ]
        },
        tied
      );
      save('turtle-soup' as GameId, '往日结算', { surface: '苹果' }, tied);

      const createLink = async (params: object) => {
        const response = await fetch(`${app.baseUrl}/api/shares`, {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify(params)
        });
        assert.equal(response.status, 201);
        const { share } = (await response.json()) as { share: { code: string } };
        return `${app.baseUrl}/api/s/${share.code}`;
      };
      const single = await createLink({ recordId: 'wavelength' });
      const period = await createLink({ period: 'all', includeRecords: true });
      assert.ok(app.userRepo.updateSelfProfile(userId, { displayName: '新昵称' }).ok);
      const expected = {
        'number-bomb': '新昵称 踩中炸弹（42）',
        'taboo-head': '苹果、新昵称 胜出',
        wavelength: '游客、新昵称 夺冠',
        'party-toolbox': '记分领跑：新昵称（8 分）',
        codenames: '误触杀手词「苹果」',
        'turtle-soup': '往日结算'
      };
      const list = app.gameRecordRepo.listRecords({
        viewerUserId: admin.id,
        viewerRole: admin.role
      });
      const shared = (await (await fetch(period)).json()) as { records: GameRecordSummary[] };
      for (const [id, summary] of Object.entries(expected)) {
        for (const records of [list.records, shared.records]) {
          const record = records.find((r) => r.id === id);
          assert.equal(record?.winnerSummary, summary);
          assert.equal(record.topicSummary, '词条：苹果');
          assert.ok(!('result' in record));
        }
        assert.equal(detail(id).winnerSummary, summary);
      }
      assert.equal(detail('number-bomb').result.punishment, '吃苹果');
      assert.deepEqual(detail('fake-artist').result, {
        fakePlayerId: 'a',
        fakePlayerName: '新昵称',
        playerNames: { a: '新昵称', g: '苹果' },
        secretWord: '苹果',
        fakeGuess: { guess: '苹果' }
      });
      assert.deepEqual(detail('taboo-head').result.cardsSummary, [
        { playerName: '苹果', cards: ['苹果'] },
        { playerName: '新昵称', cards: ['苹果'] }
      ]);
      const singleRecord = (await (await fetch(single)).json()) as { record: GameRecordDetail };
      assert.equal(singleRecord.record.winnerSummary, expected.wavelength);
      assert.deepEqual(singleRecord.record.result, {
        topScore: 6,
        winnerNames: ['游客', '新昵称'],
        leaderboard: [
          { playerId: 'g', name: '游客', score: 6 },
          { playerId: 'a', name: '新昵称', score: 6 }
        ],
        roundHighlights: [{ psychicName: '新昵称', clue: '苹果', left: '苹果' }]
      });
      assert.deepEqual(detail('party-toolbox').result, {
        transactionCount: 1,
        scoreEntries: [
          { playerId: 'a', name: '新昵称', score: 8 },
          { playerId: null, name: '苹果', score: 7 }
        ],
        wheelHistory: [{ label: '苹果' }]
      });
      assert.deepEqual(detail('one-night-werewolf').result, {
        eliminatedNames: ['新昵称'],
        winReason: '被处决者：新昵称（狼人）。好人阵营获胜！'
      });
      assert.deepEqual(detail('codenames').result.clueSummary, [
        { spymasterName: '新昵称', word: '苹果', guesses: [{ playerName: '游客', word: '苹果' }] }
      ]);
      assert.equal(detail('turtle-soup').result.surface, '苹果');

      // 历史记录缺少席位 ID 时只认唯一匹配，不能把重名游客也改成注册玩家
      app.gameRecordRepo.updateRecordSummary('taboo-head', {
        winnerSummary: '苹果、苹果 胜出',
        topicSummary: '词条：苹果',
        result: { cardsSummary: [{ playerName: '苹果', cards: ['苹果'] }] }
      });
      assert.deepEqual(detail('taboo-head').result.cardsSummary, [
        { playerName: '苹果', cards: ['苹果'] }
      ]);
      app.gameRecordRepo.updateRecordSummary('number-bomb', {
        winnerSummary: '苹果 踩中炸弹（42）',
        topicSummary: '炸弹 42',
        result: { secretBomb: 42 }
      });
      assert.equal(detail('number-bomb').winnerSummary, '新昵称 踩中炸弹（42）');
      assert.ok(app.userRepo.deleteUser(userId, admin.id).ok);
      assert.equal(detail('number-bomb').winnerSummary, '苹果 踩中炸弹（42）');
      assert.equal(detail('fake-artist').result.fakePlayerName, '苹果');
      assert.deepEqual(detail('wavelength').result.winnerNames, ['游客', '苹果']);
    } finally {
      await app.close();
    }
  });

  it('用户更名或换头像后，历史记录列表、详情与战报分享应动态显示最新信息，删号后回退快照', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    const pool = createSocketPool();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');

      const createAlice = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: '旧名阿丽',
          displayName: '旧名阿丽',
          avatar: '🦊',
          password: 'alice-password'
        })
      });
      assert.equal(createAlice.status, 201);
      const { user: aliceUser } = (await createAlice.json()) as { user: AuthUserPublic };
      const aliceCookie = await loginAs(app.baseUrl, '旧名阿丽', 'alice-password');

      // 管理员开房，阿丽以注册身份参战
      const roomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '更名同步验证局',
          gameId: 'truth-or-dare',
          config: { allowAnySpin: true, duoTurnMode: false },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      assert.equal(roomRes.status, 201);
      const { room } = (await roomRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const sAdmin = await pool.connect(app.baseUrl, adminCookie);
      const sAlice = await pool.connect(app.baseUrl, aliceCookie);
      let snap: RoomPublicSnapshot | null = null;
      sAdmin.on('room:snapshot', (s) => {
        snap = s;
      });

      const jAdmin = await emitAck<JoinRoomSuccess>((ack) =>
        sAdmin.emit('room:join', { roomId: room.roomId, name: '管理员' }, ack)
      );
      const jAlice = await emitAck<JoinRoomSuccess>((ack) =>
        sAlice.emit(
          'room:join',
          { inviteCode: room.inviteCode, name: '旧名阿丽', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(jAdmin.ok && jAlice.ok, true);
      if (!jAdmin.ok || !jAlice.ok) throw new Error('join failed');

      assert.equal((await emitAck((ack) => sAdmin.emit('room:start', ack))).ok, true);
      await waitFor(() => snap?.phase === 'playing');
      assert.equal(
        (
          await emitAck((ack) =>
            sAdmin.emit(
              'game:action',
              { type: 'spin', payload: { targetPlayerId: jAlice.data.playerId } },
              ack
            )
          )
        ).ok,
        true
      );
      assert.equal(
        (
          await emitAck((ack) =>
            sAlice.emit('game:action', { type: 'pick-choice', payload: { choice: 'truth' } }, ack)
          )
        ).ok,
        true
      );
      assert.equal(
        (
          await emitAck((ack) =>
            sAlice.emit(
              'game:action',
              { type: 'complete-round', payload: { status: 'completed' } },
              ack
            )
          )
        ).ok,
        true
      );
      assert.equal((await emitAck((ack) => sAdmin.emit('room:return-lobby', ack))).ok, true);

      const initialList = (await (
        await fetch(`${app.baseUrl}/api/records`, { headers: { cookie: adminCookie } })
      ).json()) as { records: GameRecordSummary[] };
      const recordId = initialList.records[0]?.id;
      assert.ok(recordId);

      // 1) 管理员更新自身昵称与头像，并给阿丽改名换头像
      const patchSelfRes = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ displayName: '超级房主', avatar: '🦁' })
      });
      assert.equal(patchSelfRes.status, 200);

      const patchAliceRes = await fetch(`${app.baseUrl}/api/admin/users/${aliceUser.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ displayName: '新名阿丽', avatar: '🐱' })
      });
      assert.equal(patchAliceRes.status, 200);

      // 2) 记录列表应反映最新房主名与玩家昵称/头像
      const listAfter = (await (
        await fetch(`${app.baseUrl}/api/records`, { headers: { cookie: adminCookie } })
      ).json()) as { records: GameRecordSummary[] };
      const listed = listAfter.records.find((r) => r.id === recordId);
      assert.ok(listed);
      assert.equal(listed.ownerName, '超级房主');
      const listedAlice = listed.players.find((p) => p.userId === aliceUser.id);
      assert.equal(listedAlice?.nickname, '新名阿丽');
      assert.equal(listedAlice?.avatar, '🐱');

      // 3) 记录详情应反映最新房主名与玩家昵称/头像
      const detailAfter = (await (
        await fetch(`${app.baseUrl}/api/records/${recordId}`, { headers: { cookie: adminCookie } })
      ).json()) as { record: GameRecordDetail };
      assert.equal(detailAfter.record.ownerName, '超级房主');
      const detailAlice = detailAfter.record.players.find((p) => p.userId === aliceUser.id);
      assert.equal(detailAlice?.nickname, '新名阿丽');
      assert.equal(detailAlice?.avatar, '🐱');

      // 4) 单局分享与时段分享均应反映最新名称
      const singleShareRes = await fetch(`${app.baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ recordId })
      });
      assert.equal(singleShareRes.status, 201);
      const { share: singleShare } = (await singleShareRes.json()) as { share: { code: string } };
      const singleSharePublic = (await (
        await fetch(`${app.baseUrl}/api/s/${singleShare.code}`)
      ).json()) as { record: GameRecordDetail };
      assert.equal(singleSharePublic.record.ownerName, '超级房主');
      assert.equal(
        singleSharePublic.record.players.find((p) => p.userId === aliceUser.id)?.nickname,
        '新名阿丽'
      );

      const periodShareRes = await fetch(`${app.baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          period: 'all',
          includeLeaderboard: true,
          includeRecords: true,
          includeAchievements: false
        })
      });
      assert.equal(periodShareRes.status, 201);
      const { share: periodShare } = (await periodShareRes.json()) as { share: { code: string } };
      const periodSharePublic = (await (
        await fetch(`${app.baseUrl}/api/s/${periodShare.code}`)
      ).json()) as { records: GameRecordSummary[] };
      const sharedRec = periodSharePublic.records.find((r) => r.id === recordId);
      assert.equal(sharedRec?.ownerName, '超级房主');
      assert.equal(sharedRec?.players.find((p) => p.userId === aliceUser.id)?.nickname, '新名阿丽');

      // 5) 删除普通玩家后应安全回退至落库快照昵称
      const delAliceRes = await fetch(`${app.baseUrl}/api/admin/users/${aliceUser.id}`, {
        method: 'DELETE',
        headers: { cookie: adminCookie }
      });
      assert.equal(delAliceRes.status, 200);

      const detailAfterDelete = (await (
        await fetch(`${app.baseUrl}/api/records/${recordId}`, { headers: { cookie: adminCookie } })
      ).json()) as { record: GameRecordDetail };
      const fallbackAlice = detailAfterDelete.record.players.find(
        (p) => p.playerSeatId === jAlice.data.playerId
      );
      assert.equal(fallbackAlice?.userId, null);
      assert.equal(fallbackAlice?.nickname, '旧名阿丽');
      assert.equal(fallbackAlice?.avatar, '🦊');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('F03 聚会场次战报：同房两场跨午夜不串场、matchId 幂等去重、游客改名不拆人同名不合并与七大称号', async () => {
    const db = new AppDatabase(':memory:');
    try {
      const recordRepo = new GameRecordRepo(db);
      const partyRepo = new PartySessionRepo(db);

      const t0 = new Date('2026-12-16T23:40:00+08:00').getTime();
      const t1 = new Date('2026-12-17T00:25:00+08:00').getTime(); // 跨午夜
      const t2 = new Date('2026-12-17T01:00:00+08:00').getTime();

      partyRepo.upsertSession({
        id: 'pty_night1',
        roomId: 'rm_shared',
        roomTitle: '老友聚会房',
        ownerUserId: null,
        ownerName: '房主',
        title: '第一场 · 跨午夜场',
        presetId: 'old-friends',
        status: 'ended',
        startedAt: t0,
        endedAt: t1
      });

      partyRepo.upsertSession({
        id: 'pty_night2',
        roomId: 'rm_shared',
        roomTitle: '老友聚会房',
        ownerUserId: null,
        ownerName: '房主',
        title: '第二场 · 凌晨加场',
        presetId: null,
        status: 'ended',
        startedAt: t2,
        endedAt: t2 + 600_000
      });

      // 第一场第 1 局：谁是卧底，包含两名同名游客（不同席位）以及席位 seat_a
      const match1Input = {
        id: 'rec_m1',
        matchId: 'match_unique_1',
        partySessionId: 'pty_night1',
        partyStepId: 'stp_1',
        roomId: 'rm_shared',
        roomTitle: '老友聚会房',
        ownerUserId: null,
        ownerName: '房主',
        gameId: 'undercover' as const,
        gameName: '谁是卧底',
        entryPolicy: 'guest' as const,
        startedAt: t0 + 60_000,
        endedAt: t0 + 360_000,
        durationSec: 300,
        draft: {
          winnerSummary: '卧底阵营胜出',
          topicSummary: '测试',
          result: {},
          players: [
            { playerSeatId: 'seat_a', isWinner: true, score: 100 },
            { playerSeatId: 'seat_dup1', isWinner: false, score: 0 },
            { playerSeatId: 'seat_dup2', isWinner: true, score: 100 }
          ]
        },
        playersMeta: new Map([
          ['seat_a', { userId: null, nickname: '小王旧名', avatar: '🦊', isGuest: true }],
          ['seat_dup1', { userId: null, nickname: '同名游客', avatar: '🐱', isGuest: true }],
          ['seat_dup2', { userId: null, nickname: '同名游客', avatar: '🐼', isGuest: true }]
        ])
      };
      recordRepo.saveRecord(match1Input);
      // 模拟保存重试（不同 recordId 但相同 matchId）：必须幂等去重不重复写入
      recordRepo.saveRecord({ ...match1Input, id: 'rec_m1_retry' });

      // 第一场第 2 局：seat_a 改名为「小王新名」，但同一席位不拆人；卧底画画 + 默契
      recordRepo.saveRecord({
        id: 'rec_m2',
        matchId: 'match_unique_2',
        partySessionId: 'pty_night1',
        partyStepId: 'stp_2',
        roomId: 'rm_shared',
        roomTitle: '老友聚会房',
        ownerUserId: null,
        ownerName: '房主',
        gameId: 'fake-artist',
        gameName: '卧底画画',
        entryPolicy: 'guest',
        startedAt: t1 - 400_000,
        endedAt: t1 - 100_000,
        durationSec: 300,
        draft: {
          winnerSummary: '画家阵营胜出',
          topicSummary: '画画',
          result: { awards: [{ playerId: 'seat_a' }] },
          players: [
            { playerSeatId: 'seat_a', isWinner: true, score: 10 },
            { playerSeatId: 'seat_dup1', isWinner: false, score: 0 }
          ]
        },
        playersMeta: new Map([
          ['seat_a', { userId: null, nickname: '小王新名', avatar: '🦊', isGuest: true }],
          ['seat_dup1', { userId: null, nickname: '同名游客', avatar: '🐱', isGuest: true }]
        ])
      });

      // 第二场第 1 局：同房间不同场次，不得串场到第一场
      recordRepo.saveRecord({
        id: 'rec_m3',
        matchId: 'match_unique_3',
        partySessionId: 'pty_night2',
        partyStepId: 'stp_1',
        roomId: 'rm_shared',
        roomTitle: '老友聚会房',
        ownerUserId: null,
        ownerName: '房主',
        gameId: 'number-bomb',
        gameName: '数字炸弹',
        entryPolicy: 'guest',
        startedAt: t2 + 10_000,
        endedAt: t2 + 130_000,
        durationSec: 120,
        draft: {
          winnerSummary: '爆炸',
          topicSummary: '1-100',
          result: {},
          players: [{ playerSeatId: 'seat_a', isWinner: false, score: 0 }]
        },
        playersMeta: new Map([
          ['seat_a', { userId: null, nickname: '小王新名', avatar: '🦊', isGuest: true }]
        ])
      });

      const r1 = partyRepo.getSessionReport('pty_night1');
      assert.equal(r1.status, 'ok');
      assert.equal(r1.report.matchCount, 2); // 去重成功且未串入第二场
      assert.equal(r1.report.sessionDurationSec, 2700); // 45 分钟实际起止时长
      assert.equal(r1.report.totalPlayDurationSec, 600); // 10 分钟对局累计时长

      // 3 个独立参与者：seat_a 改名不拆人，seat_dup1 与 seat_dup2 同名不合并
      assert.equal(r1.report.participants.length, 3);
      const seatA = r1.report.participants.find((p) => p.participantKey === 'seat:seat_a')!;
      assert.equal(seatA.nickname, '小王新名');
      assert.equal(seatA.gamesPlayed, 2);
      assert.equal(seatA.wins, 2);
      assert.equal(seatA.winRate, 100);

      // 七大称号齐全且计算准确
      assert.equal(r1.report.awards.length, 7);
      const mvp = r1.report.awards.find((a) => a.id === 'party-mvp')!;
      assert.deepEqual(
        mvp.holders.map((h) => h.participantKey),
        ['seat:seat_a']
      );
      const unlucky = r1.report.awards.find((a) => a.id === 'unlucky-star')!;
      assert.deepEqual(
        unlucky.holders.map((h) => h.participantKey),
        ['seat:seat_dup1']
      );
      const artist = r1.report.awards.find((a) => a.id === 'abstract-artist')!;
      assert.deepEqual(
        artist.holders.map((h) => h.participantKey),
        ['seat:seat_a']
      );

      // 删除第一场的一条对局不影响第二场
      assert.equal(recordRepo.deleteRecord('rec_m2'), true);
      const r1AfterDel = partyRepo.getSessionReport('pty_night1');
      const r2 = partyRepo.getSessionReport('pty_night2');
      assert.equal(r1AfterDel.status, 'ok');
      assert.equal(r1AfterDel.report.matchCount, 1);
      assert.equal(r2.status, 'ok');
      assert.equal(r2.report.matchCount, 1);
    } finally {
      db.close();
    }
  });
});
