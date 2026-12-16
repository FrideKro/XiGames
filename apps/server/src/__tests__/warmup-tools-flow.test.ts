import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type {
  NumberBombClientState,
  NumberBombServerState,
  PartyToolboxClientState,
  TruthOrDareClientState
} from '@xigames/games';
import { createApp } from '../app.js';
import { AppDatabase } from '../db/database.js';
import { BUILTIN_TRUTH_OR_DARE_PROMPTS, seedTruthOrDarePrompts } from '../db/seedTruthOrDare.js';
import { TruthOrDareRepo } from '../db/truthOrDareRepo.js';
import { createSocketPool, emitAck, waitFor } from './test-helpers.js';

async function loginAdmin(baseUrl: string): Promise<string> {
  const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'test-password' })
  });
  return (loginRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

describe('聚会暖场小工具（数字炸弹 / 真心话大冒险 / 聚会工具箱）完整流程', () => {
  it('《数字炸弹》：视角防泄密、越界与回合校验、跳过回合、引爆结算与重开', async () => {
    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: ''
      }
    });

    await app.start();
    const pool = createSocketPool();
    try {
      const adminCookie = await loginAdmin(app.baseUrl);
      const createRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '数字炸弹热身',
          gameId: 'number-bomb',
          config: { rangeMax: '100', strictTurnOrder: true, customPunishment: '唱两句歌' },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      const created = (await createRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };
      const { roomId, inviteCode } = created.room;

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);
      const snaps = new Map<string, RoomPublicSnapshot<NumberBombClientState>>();

      const j1 = await emitAck<JoinRoomSuccess>((ack) =>
        s1.emit('room:join', { roomId, name: '房主' }, ack)
      );
      const j2 = await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit('room:join', { inviteCode, name: '玩家二', roomPassword: '123456' }, ack)
      );
      assert.equal(j1.ok && j2.ok, true);
      if (!j1.ok || !j2.ok) throw new Error('join failed');

      const p1Id = j1.data.playerId;
      const p2Id = j2.data.playerId;
      s1.on('room:snapshot', (snap) =>
        snaps.set(p1Id, snap as RoomPublicSnapshot<NumberBombClientState>)
      );
      s2.on('room:snapshot', (snap) =>
        snaps.set(p2Id, snap as RoomPublicSnapshot<NumberBombClientState>)
      );

      assert.equal((await emitAck((ack) => s1.emit('room:start', ack))).ok, true);
      await waitFor(
        () => snaps.get(p1Id)?.phase === 'playing' && Boolean(snaps.get(p1Id)?.gameState)
      );

      const clientState = snaps.get(p1Id)?.gameState;
      assert.ok(clientState);
      assert.equal('secretBomb' in clientState, false);
      assert.equal(clientState.revealedBomb, null);
      assert.equal(clientState.punishment, '唱两句歌');

      const serverRoom = app.roomManager.getRoom(roomId)!;
      const serverBomb = (serverRoom.gameState as NumberBombServerState).secretBomb;

      const firstTurnId = clientState.currentTurnPlayerId!;
      const firstSocket = firstTurnId === p1Id ? s1 : s2;
      const otherSocket = firstTurnId === p1Id ? s2 : s1;

      // 1. 非当前回合玩家报数被拦截
      await emitAck((ack) =>
        otherSocket.emit('game:action', { type: 'guess', payload: { value: 50 } }, ack)
      );
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(snaps.get(p1Id)?.gameState?.history.length, 0);

      // 2. 越界报数被拦截
      await emitAck((ack) =>
        firstSocket.emit('game:action', { type: 'guess', payload: { value: 101 } }, ack)
      );
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(snaps.get(p1Id)?.gameState?.history.length, 0);

      // 3. 报一个非炸弹数字缩小区间（若炸弹 > 1 则猜 1 偏小，否则猜 100 偏大）
      const safeGuess = serverBomb > 1 ? 1 : 100;
      await emitAck((ack) =>
        firstSocket.emit('game:action', { type: 'guess', payload: { value: safeGuess } }, ack)
      );
      await waitFor(() => snaps.get(p1Id)?.gameState?.history.length === 1);

      const afterSafe = snaps.get(p1Id)?.gameState;
      assert.ok(afterSafe);
      assert.equal(afterSafe.history.length, 1);
      if (serverBomb > 1) {
        assert.equal(afterSafe.minBound, 2);
        assert.equal(afterSafe.maxBound, 100);
      } else {
        assert.equal(afterSafe.minBound, 1);
        assert.equal(afterSafe.maxBound, 99);
      }
      assert.notEqual(afterSafe.currentTurnPlayerId, firstTurnId);

      // 4. 管理员跳过当前玩家，回合回到 firstTurnId
      await emitAck((ack) => s1.emit('game:action', { type: 'skip-turn' }, ack));
      await waitFor(() => snaps.get(p1Id)?.gameState?.currentTurnPlayerId === firstTurnId);
      assert.equal(snaps.get(p1Id)?.gameState?.currentTurnPlayerId, firstTurnId);

      // 5. 精准踩中炸弹，结束游戏并揭晓炸弹
      await emitAck((ack) =>
        firstSocket.emit('game:action', { type: 'guess', payload: { value: serverBomb } }, ack)
      );
      await waitFor(
        () => snaps.get(p1Id)?.phase === 'ended' && snaps.get(p1Id)?.gameState?.stage === 'exploded'
      );

      const endSnap = snaps.get(p1Id)!;
      assert.equal(endSnap.phase, 'ended');
      assert.equal(endSnap.gameState?.stage, 'exploded');
      assert.equal(endSnap.gameState?.revealedBomb, serverBomb);
      assert.equal(endSnap.gameState?.loserPlayerId, firstTurnId);

      // 6. 再来一局恢复正常
      assert.equal((await emitAck((ack) => s1.emit('room:restart', ack))).ok, true);
      await waitFor(
        () =>
          snaps.get(p1Id)?.phase === 'playing' && snaps.get(p1Id)?.gameState?.revealedBomb === null
      );
      assert.equal(snaps.get(p1Id)?.phase, 'playing');
      assert.equal(snaps.get(p1Id)?.gameState?.revealedBomb, null);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('《数字炸弹》双目标与限时：拦截客户端伪造超时，两颗炸弹命中仅生成一条终局战报', async () => {
    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: ''
      }
    });

    await app.start();
    const pool = createSocketPool();
    try {
      const adminCookie = await loginAdmin(app.baseUrl);
      const createRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '数字炸弹双目标',
          gameId: 'number-bomb',
          config: {
            rangeMax: '100',
            playMode: 'dual',
            turnTimeLimitSec: '10',
            strictTurnOrder: true
          },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };
      const { roomId, inviteCode } = created.room;

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);
      const snaps = new Map<string, RoomPublicSnapshot<NumberBombClientState>>();

      const j1 = await emitAck<JoinRoomSuccess>((ack) =>
        s1.emit('room:join', { roomId, name: '双雷甲' }, ack)
      );
      const j2 = await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit('room:join', { inviteCode, name: '双雷乙', roomPassword: '123456' }, ack)
      );
      assert.equal(j1.ok && j2.ok, true);
      if (!j1.ok || !j2.ok) throw new Error('join failed');
      const p1Id = j1.data.playerId;
      const p2Id = j2.data.playerId;

      s1.on('room:snapshot', (snap) => {
        snaps.set(p1Id, snap as RoomPublicSnapshot<NumberBombClientState>);
      });
      s2.on('room:snapshot', (snap) => {
        snaps.set(p2Id, snap as RoomPublicSnapshot<NumberBombClientState>);
      });

      assert.equal((await emitAck((ack) => s1.emit('room:start', ack))).ok, true);
      await waitFor(() => snaps.get(p1Id)?.gameState?.playMode === 'dual');

      // 客户端伪造 timeout-turn 被拦截
      const spoofRes = await emitAck((ack) =>
        s1.emit('game:action', { type: 'timeout-turn' }, ack)
      );
      assert.equal(spoofRes.ok, false);

      const serverState = app.roomManager.getRoom(roomId)?.gameState as NumberBombServerState;
      const [bomb1, bomb2] = serverState.secretBombs;
      assert.ok(typeof bomb1 === 'number' && typeof bomb2 === 'number' && bomb1 !== bomb2);

      const turn1Id = snaps.get(p1Id)!.gameState!.currentTurnPlayerId!;
      const sock1 = turn1Id === p1Id ? s1 : s2;
      await emitAck((ack) =>
        sock1.emit('game:action', { type: 'guess', payload: { value: bomb1 } }, ack)
      );

      await waitFor(() => snaps.get(p1Id)?.gameState?.activeBombIndex === 1);
      assert.equal(snaps.get(p1Id)?.phase, 'playing');
      assert.deepEqual(snaps.get(p1Id)?.gameState?.excludedNumbers, [bomb1]);
      assert.equal(
        app.gameRecordRepo.listRecords({
          viewerUserId: 'admin',
          viewerRole: 'admin',
          scope: 'all',
          limit: 10
        }).total,
        0
      );

      const turn2Id = snaps.get(p1Id)!.gameState!.currentTurnPlayerId!;
      const sock2 = turn2Id === p1Id ? s1 : s2;
      await emitAck((ack) =>
        sock2.emit('game:action', { type: 'guess', payload: { value: bomb2 } }, ack)
      );

      await waitFor(() => snaps.get(p1Id)?.phase === 'ended');
      assert.equal(
        app.gameRecordRepo.listRecords({
          viewerUserId: 'admin',
          viewerRole: 'admin',
          scope: 'all',
          limit: 10
        }).total,
        1
      );
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('AI 定制《真心话大冒险》：内置 72 题入库 + Mock AI 定制沉淀 + 换题去重 + 异常降级本地库', async () => {
    let aiCalls = 0;

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-tod-key'
      },
      aiFetcher: async () => {
        aiCalls += 1;
        if (aiCalls === 3) {
          return new Response('server error', { status: 500 });
        }
        const text =
          aiCalls === 1
            ? '说出你最近一次熬夜刷手机是在看什么有意思的内容'
            : '你在在场朋友面前做过最社死但现在很搞笑的一件事是什么';

        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ content: text }) } }]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    });

    await app.start();
    const pool = createSocketPool();
    try {
      assert.equal(
        app.truthOrDareRepo.getStats().builtinCount,
        BUILTIN_TRUTH_OR_DARE_PROMPTS.length
      );

      const adminCookie = await loginAdmin(app.baseUrl);
      const createRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '真心话夜聊局',
          gameId: 'truth-or-dare',
          config: {
            relation: 'besties',
            intensity: 'mild',
            allowAnySpin: false,
            duoTurnMode: false
          },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      const created = (await createRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };
      const { roomId, inviteCode } = created.room;

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);
      const snaps = new Map<string, RoomPublicSnapshot<TruthOrDareClientState>>();

      const j1 = await emitAck<JoinRoomSuccess>((ack) =>
        s1.emit('room:join', { roomId, name: '房主' }, ack)
      );
      const j2 = await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit('room:join', { inviteCode, name: '死党小李', roomPassword: '123456' }, ack)
      );
      assert.equal(j1.ok && j2.ok, true);
      if (!j1.ok || !j2.ok) throw new Error('join failed');

      const p1Id = j1.data.playerId;
      const p2Id = j2.data.playerId;
      s1.on('room:snapshot', (snap) =>
        snaps.set(p1Id, snap as RoomPublicSnapshot<TruthOrDareClientState>)
      );
      s2.on('room:snapshot', (snap) =>
        snaps.set(p2Id, snap as RoomPublicSnapshot<TruthOrDareClientState>)
      );

      assert.equal((await emitAck((ack) => s1.emit('room:start', ack))).ok, true);
      await waitFor(
        () => snaps.get(p1Id)?.phase === 'playing' && snaps.get(p1Id)?.gameState?.stage === 'idle'
      );
      assert.equal(snaps.get(p1Id)?.gameState?.stage, 'idle');

      // 1. 非房主无法在 allowAnySpin=false 时转动转盘
      await emitAck((ack) => s2.emit('game:action', { type: 'spin' }, ack));
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(snaps.get(p1Id)?.gameState?.stage, 'idle');

      // 2. 房主转动转盘确定性选中 p2Id
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'spin', payload: { targetPlayerId: p2Id } }, ack)
      );
      await waitFor(
        () =>
          snaps.get(p2Id)?.gameState?.stage === 'choosing' &&
          snaps.get(p2Id)?.gameState?.selectedPlayerId === p2Id
      );
      assert.equal(snaps.get(p2Id)?.gameState?.stage, 'choosing');
      assert.equal(snaps.get(p2Id)?.gameState?.selectedPlayerId, p2Id);

      // 3. p2 选择真心话 -> Mock AI 出题并沉淀
      const pickRes = await emitAck((ack) =>
        s2.emit('game:action', { type: 'pick-choice', payload: { choice: 'truth' } }, ack)
      );
      assert.equal(pickRes.ok, true);
      await waitFor(
        () =>
          snaps.get(p2Id)?.gameState?.stage === 'prompt' &&
          snaps.get(p2Id)?.gameState?.currentPrompt?.origin === 'ai'
      );

      const afterPick = snaps.get(p2Id)?.gameState;
      assert.ok(afterPick);
      assert.equal(afterPick.stage, 'prompt');
      assert.equal(afterPick.currentPrompt?.origin, 'ai');
      assert.equal(app.truthOrDareRepo.getStats().aiCount, 1);
      const firstText = afterPick.currentPrompt!.text;

      // 4. p2 一键换题 -> 第 2 次 AI 调用返回不重复新题
      const reroll1 = await emitAck((ack) =>
        s2.emit('game:action', { type: 'reroll-prompt' }, ack)
      );
      assert.equal(reroll1.ok, true);
      await waitFor(() => snaps.get(p2Id)?.gameState?.rerollCount === 1);

      const afterReroll1 = snaps.get(p2Id)?.gameState;
      assert.ok(afterReroll1);
      assert.equal(afterReroll1.rerollCount, 1);
      assert.equal(afterReroll1.currentPrompt?.origin, 'ai');
      assert.notEqual(afterReroll1.currentPrompt?.text, firstText);
      assert.equal(app.truthOrDareRepo.getStats().aiCount, 2);

      // 5. 第 3 次换题模拟 AI 500 故障 -> 自动降级本地精选库 (ai-fallback)
      const reroll2 = await emitAck((ack) =>
        s2.emit('game:action', { type: 'reroll-prompt' }, ack)
      );
      assert.equal(reroll2.ok, true);
      await waitFor(() => snaps.get(p2Id)?.gameState?.rerollCount === 2);

      const afterFallback = snaps.get(p2Id)?.gameState;
      assert.ok(afterFallback);
      assert.equal(afterFallback.rerollCount, 2);
      assert.equal(afterFallback.currentPrompt?.origin, 'ai-fallback');
      assert.ok(afterFallback.currentPrompt!.text.length > 0);

      // 6. 完成挑战，归档并更新统计回到 idle
      await emitAck((ack) =>
        s2.emit('game:action', { type: 'complete-round', payload: { status: 'completed' } }, ack)
      );
      await waitFor(
        () =>
          snaps.get(p1Id)?.gameState?.stage === 'idle' &&
          snaps.get(p1Id)?.gameState?.history.length === 1
      );

      const afterComplete = snaps.get(p1Id)?.gameState;
      assert.ok(afterComplete);
      assert.equal(afterComplete.stage, 'idle');
      assert.equal(afterComplete.history.length, 1);
      assert.equal(afterComplete.stats[p2Id]?.truthCount, 1);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('《真心话大冒险》seedTruthOrDarePrompts 应自动淘汰过时 builtin 题并保留既有 AI 题', () => {
    const db = new AppDatabase(':memory:');
    try {
      const repo = new TruthOrDareRepo(db);
      db.db
        .prepare(
          `INSERT INTO truth_or_dare_prompts (choice, relation, intensity, content, source, used_count, created_at)
           VALUES ('truth', 'friends', 'mild', '旧版过时保守内置题', 'builtin', 3, 1000)`
        )
        .run();
      repo.saveAiPrompt({
        choice: 'truth',
        relation: 'drinking',
        intensity: 'spicy',
        content: '历史 AI 生成的酒局真心话题目'
      });

      const inserted = seedTruthOrDarePrompts(db);
      assert.equal(inserted, BUILTIN_TRUTH_OR_DARE_PROMPTS.length);
      const stats = repo.getStats();
      assert.equal(stats.builtinCount, BUILTIN_TRUTH_OR_DARE_PROMPTS.length);
      assert.equal(stats.aiCount, 1);

      const staleRow = db.db
        .prepare(`SELECT id FROM truth_or_dare_prompts WHERE content = '旧版过时保守内置题'`)
        .get();
      assert.equal(staleRow, undefined);

      const aiRow = db.db
        .prepare(
          `SELECT id FROM truth_or_dare_prompts WHERE content = '历史 AI 生成的酒局真心话题目'`
        )
        .get();
      assert.ok(aiRow);
    } finally {
      db.close();
    }
  });

  it('《通用聚会工具箱》：单人即可开启 + 自定义转盘同步 + 积分板增减/原子转分/撤销/同步成员与权限控制', async () => {
    const app = await createApp({
      aiFetcher: async () => {
        throw new Error('工具箱不应触发 AI');
      },
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: ''
      }
    });

    await app.start();
    const pool = createSocketPool();
    try {
      const adminCookie = await loginAdmin(app.baseUrl);
      const createRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '麻将计分与抽签工具箱',
          gameId: 'party-toolbox',
          config: { defaultTab: 'scoreboard', initialScore: 100, allowAllEditScore: true },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      const created = (await createRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };
      const { roomId, inviteCode } = created.room;

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const snaps = new Map<string, RoomPublicSnapshot<PartyToolboxClientState>>();

      const j1 = await emitAck<JoinRoomSuccess>((ack) =>
        s1.emit('room:join', { roomId, name: '房主东家' }, ack)
      );
      assert.equal(j1.ok, true);
      if (!j1.ok) throw new Error('join failed');
      const p1Id = j1.data.playerId;

      s1.on('room:snapshot', (snap) =>
        snaps.set(p1Id, snap as RoomPublicSnapshot<PartyToolboxClientState>)
      );

      // 1. 单人即可直接开局 (minPlayers: 1)
      const startRes = await emitAck((ack) => s1.emit('room:start', ack));
      assert.equal(startRes.ok, true);
      await waitFor(
        () => snaps.get(p1Id)?.phase === 'playing' && Boolean(snaps.get(p1Id)?.gameState)
      );
      assert.equal(snaps.get(p1Id)?.phase, 'playing');

      // 2. 自定义转盘更新与抽签
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'set-wheel-mode', payload: { mode: 'custom' } }, ack)
      );
      await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'set-custom-wheel-items', payload: { items: ['东家先', '南家先', '西家先'] } },
          ack
        )
      );
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'spin-wheel', payload: { targetIndex: 1 } }, ack)
      );
      await waitFor(() => snaps.get(p1Id)?.gameState?.wheelSpinSeq === 1);

      const afterWheel = snaps.get(p1Id)?.gameState;
      assert.ok(afterWheel);
      assert.equal(afterWheel.wheelSpinSeq, 1);
      assert.equal(afterWheel.wheelLastResult?.label, '南家先');
      assert.equal(afterWheel.wheelHistory.length, 1);

      // 3. 新玩家加入并同步到积分板 + 添加线下成员
      const s2 = await pool.connect(app.baseUrl);
      const j2 = await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit('room:join', { inviteCode, name: '南家阿强', roomPassword: '123456' }, ack)
      );
      assert.equal(j2.ok, true);
      if (!j2.ok) throw new Error('join p2 failed');
      const p2Id = j2.data.playerId;

      await emitAck((ack) => s1.emit('game:action', { type: 'sync-room-players' }, ack));
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'add-score-entry', payload: { name: '线下小明' } }, ack)
      );
      await waitFor(() => (snaps.get(p1Id)?.gameState?.scoreEntries.length ?? 0) === 3);

      const entries = snaps.get(p1Id)?.gameState?.scoreEntries ?? [];
      assert.equal(entries.length, 3);
      const p1Entry = entries.find((e) => e.playerId === p1Id)!;
      const p2Entry = entries.find((e) => e.playerId === p2Id)!;
      assert.equal(p1Entry.score, 100);
      assert.equal(p2Entry.score, 100);

      // 4. 加分与原子转分
      await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'adjust-score', payload: { entryId: p1Entry.entryId, delta: 20 } },
          ack
        )
      );
      await emitAck((ack) =>
        s1.emit(
          'game:action',
          {
            type: 'transfer-score',
            payload: { fromEntryId: p2Entry.entryId, toEntryId: p1Entry.entryId, amount: 30 }
          },
          ack
        )
      );
      await waitFor(() => {
        const list = snaps.get(p1Id)?.gameState?.scoreEntries ?? [];
        return (
          list.find((e) => e.entryId === p1Entry.entryId)?.score === 150 &&
          list.find((e) => e.entryId === p2Entry.entryId)?.score === 70
        );
      });

      let curEntries = snaps.get(p1Id)?.gameState?.scoreEntries;
      assert.ok(curEntries);
      assert.equal(curEntries.find((e) => e.entryId === p1Entry.entryId)?.score, 150);
      assert.equal(curEntries.find((e) => e.entryId === p2Entry.entryId)?.score, 70);

      // 5. 撤销上一步转分
      await emitAck((ack) => s1.emit('game:action', { type: 'undo-score' }, ack));
      await waitFor(() => {
        const list = snaps.get(p1Id)?.gameState?.scoreEntries ?? [];
        return (
          list.find((e) => e.entryId === p1Entry.entryId)?.score === 120 &&
          list.find((e) => e.entryId === p2Entry.entryId)?.score === 100
        );
      });
      curEntries = snaps.get(p1Id)?.gameState?.scoreEntries;
      assert.ok(curEntries);
      assert.equal(curEntries.find((e) => e.entryId === p1Entry.entryId)?.score, 120);
      assert.equal(curEntries.find((e) => e.entryId === p2Entry.entryId)?.score, 100);

      // 6. 全部清零（恢复为 initialScore = 100）
      await emitAck((ack) => s1.emit('game:action', { type: 'reset-scores' }, ack));
      await waitFor(() => {
        const list = snaps.get(p1Id)?.gameState?.scoreEntries ?? [];
        return list.length === 3 && list.every((e) => e.score === 100);
      });
      assert.equal(
        snaps.get(p1Id)?.gameState?.scoreEntries.every((e) => e.score === 100),
        true
      );

      // 7. 切回大厅关闭 allowAllEditScore 后重启，非房主无法修改分数
      await emitAck((ack) => s1.emit('room:return-lobby', ack));
      await emitAck((ack) =>
        s1.emit(
          'room:update-config',
          { config: { defaultTab: 'scoreboard', initialScore: 0, allowAllEditScore: false } },
          ack
        )
      );
      await emitAck((ack) => s1.emit('room:start', ack));
      await waitFor(
        () =>
          snaps.get(p1Id)?.phase === 'playing' &&
          snaps.get(p1Id)?.gameState?.scoreEntries[0]?.score === 0
      );

      const lockedEntryId = snaps.get(p1Id)!.gameState!.scoreEntries[0]!.entryId;
      await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'adjust-score', payload: { entryId: lockedEntryId, delta: 50 } },
          ack
        )
      );
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(snaps.get(p1Id)?.gameState?.scoreEntries[0]?.score, 0);

      // 8. 同版本连点只抽一次，进出房实时同步，断线不移除席位
      const wheel = () => snaps.get(p1Id)!.gameState!;
      assert.equal(wheel().wheelRule, 'random');
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'set-wheel-rule', payload: { rule: 'cycle' } }, ack)
      );
      await waitFor(() => wheel().wheelRule === 'cycle');
      const revision = wheel().wheelRevision;
      await Promise.all(
        [0, 1].map(() =>
          emitAck((ack) =>
            s1.emit(
              'game:action',
              { type: 'spin-wheel', payload: { revision, targetIndex: 0 } },
              ack
            )
          )
        )
      );
      await waitFor(() => wheel().wheelSpinSeq === 1);
      await emitAck((ack) => s2.emit('game:action', { type: 'reset-wheel' }, ack));
      await emitAck((ack) => s2.emit('game:action', { type: 'spin-wheel' }, ack));
      await emitAck((ack) =>
        s1.emit('room:update-profile', { name: '改名东家', avatar: '南' }, ack)
      );
      await waitFor(() => snaps.get(p1Id)?.players.some((p) => p.name === '改名东家') === true);
      assert.deepEqual(wheel().drawnPlayerIds, [p1Id]);
      assert.equal(wheel().wheelSpinSeq, 1);
      const s3 = await pool.connect(app.baseUrl);
      const extra = await emitAck<JoinRoomSuccess>((ack) =>
        s3.emit('room:join', { inviteCode, name: '西家', roomPassword: '123456' }, ack)
      );
      assert.ok(extra.ok);
      const third = extra.data.playerId;
      await waitFor(() => wheel().wheelPlayerIds.includes(third));
      assert.deepEqual(wheel().drawnPlayerIds, [p1Id]);
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'spin-wheel', payload: { targetIndex: 2 } }, ack)
      );
      await waitFor(() => wheel().drawnPlayerIds?.includes(third));
      await emitAck((ack) => s1.emit('room:kick', { targetPlayerId: third }, ack));
      await waitFor(() => !wheel().wheelPlayerIds.includes(third));
      assert.deepEqual(wheel().drawnPlayerIds, [p1Id]);
      await emitAck((ack) => s1.emit('room:toggle-lock', { locked: true }, ack));
      s2.disconnect();
      await waitFor(
        () => snaps.get(p1Id)?.players.some((p) => p.id === p2Id && !p.online) === true
      );
      const restored = await pool.connect(app.baseUrl);
      restored.on('room:snapshot', (snap) =>
        snaps.set(p2Id, snap as RoomPublicSnapshot<PartyToolboxClientState>)
      );
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        restored.emit('room:join', { roomId, reconnectToken: j2.data.reconnectToken }, ack)
      );
      assert.ok(joined.ok);
      assert.equal(joined.data.playerId, p2Id);
      await waitFor(() => !!snaps.get(p2Id)?.gameState);
      const guest = snaps.get(p2Id)!.gameState!;
      assert.equal(guest.canEdit, false);
      assert.deepEqual(guest.drawnPlayerIds, [p1Id]);
      assert.equal('removedPlayerScores' in guest, false);
      assert.equal('startedAt' in wheel(), false);
      await emitAck((ack) => s1.emit('game:action', { type: 'spin-wheel' }, ack));
      await waitFor(() => snaps.get(p2Id)?.gameState?.wheelSpinSeq === 3);
      assert.equal(snaps.get(p2Id)?.gameState?.wheelLastResult?.playerId, p2Id);
      assert.deepEqual(snaps.get(p2Id)?.gameState?.drawnPlayerIds, []);
      await emitAck((ack) => s1.emit('room:restart', ack));
      await waitFor(() => snaps.get(p1Id)?.gameState?.wheelSpinSeq === 0);
      assert.deepEqual(wheel().wheelHistory, []);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
