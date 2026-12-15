import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { UndercoverClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor } from './test-helpers.js';

async function loginAndCreateRoom(
  baseUrl: string,
  config: Record<string, unknown>
): Promise<{ adminCookie: string; roomId: string; inviteCode: string }> {
  const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'test-password' })
  });
  const setCookie = loginRes.headers.get('set-cookie') ?? '';
  const adminCookie = setCookie.split(';')[0] ?? '';

  const createRes = await fetch(`${baseUrl}/api/admin/rooms`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: adminCookie
    },
    body: JSON.stringify({
      title: '卧底测试局',
      gameId: 'undercover',
      config,
      entryPolicy: 'guest',
      password: '123456'
    })
  });
  const created = (await createRes.json()) as {
    room: { roomId: string; inviteCode: string };
  };
  return {
    adminCookie,
    roomId: created.room.roomId,
    inviteCode: created.room.inviteCode
  };
}

describe('《谁是卧底》AI 词库与完整对局流程', () => {
  it('SQLite 初始化精选词库 + Mock AI 正常生成并沉淀词对 + restart 去重换词', async () => {
    let aiCalls = 0;
    const mockPairs = [
      { civilianWord: '螺蛳粉', undercoverWord: '臭豆腐', category: '重口美食' },
      { civilianWord: '冰美式', undercoverWord: '生椰拿铁', category: '提神饮品' }
    ];

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model'
      },
      aiFetcher: async () => {
        const pair = mockPairs[aiCalls] ?? mockPairs[0]!;
        aiCalls += 1;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(pair) } }]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    });

    await app.start();
    const pool = createSocketPool();
    try {
      const initialStats = app.wordPairRepo.getStats();
      assert.ok(initialStats.builtinCount >= 40);
      assert.equal(initialStats.aiCount, 0);

      const { adminCookie, roomId, inviteCode } = await loginAndCreateRoom(app.baseUrl, {
        undercoverCount: 1,
        blankCount: 0,
        theme: '美食'
      });

      const statsRes = await fetch(`${app.baseUrl}/api/admin/stats`, {
        headers: { cookie: adminCookie }
      });
      assert.equal(statsRes.status, 200);
      const statsBody = (await statsRes.json()) as { ai: { configured: boolean; model: string } };
      assert.equal(statsBody.ai.configured, true);
      assert.equal(statsBody.ai.model, 'mock-model');

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);
      const s3 = await pool.connect(app.baseUrl);

      let latestSnap: RoomPublicSnapshot<UndercoverClientState> | null = null;
      s1.on('room:snapshot', (snap) => {
        latestSnap = snap as RoomPublicSnapshot<UndercoverClientState>;
      });

      await emitAck<JoinRoomSuccess>((ack) => s1.emit('room:join', { roomId, name: 'P1' }, ack));
      await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit('room:join', { inviteCode, name: 'P2', roomPassword: '123456' }, ack)
      );
      await emitAck<JoinRoomSuccess>((ack) =>
        s3.emit('room:join', { inviteCode, name: 'P3', roomPassword: '123456' }, ack)
      );

      const startRes = await emitAck((ack) => s1.emit('room:start', ack));
      assert.equal(startRes.ok, true);
      await waitFor(
        () =>
          latestSnap?.gameState?.wordOrigin === 'ai' &&
          latestSnap?.gameState?.category === '重口美食'
      );

      const snap1 = latestSnap as RoomPublicSnapshot<UndercoverClientState> | null;
      assert.equal(aiCalls, 1);
      assert.equal(snap1?.gameState?.wordOrigin, 'ai');
      assert.equal(snap1?.gameState?.category, '重口美食');
      const firstWord = snap1?.gameState?.myWord;
      assert.ok(firstWord === '螺蛳粉' || firstWord === '臭豆腐');
      assert.equal(app.wordPairRepo.getStats().aiCount, 1);

      const firstCard = snap1?.gameState?.currentChallenge;
      assert.ok(firstCard);
      await emitAck((ack) => s1.emit('game:action', { type: 'change-speaking-challenge' }, ack));
      await waitFor(() => latestSnap?.gameState?.currentChallenge !== firstCard);
      const changed = (latestSnap as RoomPublicSnapshot<UndercoverClientState> | null)?.gameState
        ?.currentChallenge;
      assert.ok(changed);
      // 一键再来一局，应去重出第二组词
      const restartRes = await emitAck((ack) => s1.emit('room:restart', ack));
      assert.equal(restartRes.ok, true);
      await waitFor(() => latestSnap?.gameState?.category === '提神饮品');

      const snap2 = latestSnap as RoomPublicSnapshot<UndercoverClientState> | null;
      assert.ok(snap2?.gameState?.currentChallenge);
      assert.ok(![firstCard, changed].includes(snap2.gameState.currentChallenge));
      assert.equal(aiCalls, 2);
      assert.equal(snap2?.gameState?.category, '提神饮品');
      assert.equal(app.wordPairRepo.getStats().aiCount, 2);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('AI 接口返回 500 错误时自动无感降级本地精选词库 (ai-fallback)', async () => {
    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key'
      },
      aiFetcher: async () => new Response('upstream error', { status: 500 })
    });

    await app.start();
    const pool = createSocketPool();
    try {
      const { adminCookie, roomId, inviteCode } = await loginAndCreateRoom(app.baseUrl, {
        undercoverCount: 1,
        blankCount: 0,
        theme: '日常美食'
      });

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);
      const s3 = await pool.connect(app.baseUrl);

      let latestSnap: RoomPublicSnapshot<UndercoverClientState> | null = null;
      s1.on('room:snapshot', (snap) => {
        latestSnap = snap as RoomPublicSnapshot<UndercoverClientState>;
      });

      await emitAck<JoinRoomSuccess>((ack) => s1.emit('room:join', { roomId, name: 'P1' }, ack));
      await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit('room:join', { inviteCode, name: 'P2', roomPassword: '123456' }, ack)
      );
      await emitAck<JoinRoomSuccess>((ack) =>
        s3.emit('room:join', { inviteCode, name: 'P3', roomPassword: '123456' }, ack)
      );

      const startRes = await emitAck((ack) => s1.emit('room:start', ack));
      assert.equal(startRes.ok, true);
      await waitFor(
        () =>
          latestSnap?.gameState?.wordOrigin === 'ai-fallback' &&
          Boolean(latestSnap?.gameState?.myWord)
      );

      const fallbackSnap = latestSnap as RoomPublicSnapshot<UndercoverClientState> | null;
      assert.equal(fallbackSnap?.gameState?.wordOrigin, 'ai-fallback');
      assert.ok(fallbackSnap?.gameState?.myWord);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('4人局完整流程：平票触发 PK 轮，PK 投出卧底后平民获胜并公开复盘', async () => {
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
      const { adminCookie, roomId, inviteCode } = await loginAndCreateRoom(app.baseUrl, {
        undercoverCount: 1,
        blankCount: 0,
        theme: '休闲饮品'
      });

      const sockets = [
        await pool.connect(app.baseUrl, adminCookie),
        await pool.connect(app.baseUrl),
        await pool.connect(app.baseUrl),
        await pool.connect(app.baseUrl)
      ] as const;

      const snaps = new Map<string, RoomPublicSnapshot<UndercoverClientState>>();
      const playerIds: string[] = [];
      const tokens: string[] = [];

      for (let i = 0; i < sockets.length; i += 1) {
        const sock = sockets[i]!;
        const joinRes = await emitAck<JoinRoomSuccess>((ack) =>
          sock.emit(
            'room:join',
            i === 0
              ? { roomId, name: `玩家${i + 1}` }
              : { inviteCode, name: `玩家${i + 1}`, roomPassword: '123456' },
            ack
          )
        );
        assert.equal(joinRes.ok, true);
        tokens.push(joinRes.data.reconnectToken);
        playerIds.push(joinRes.data.playerId);
        sock.on('room:snapshot', (snap) => {
          snaps.set(joinRes.data.playerId, snap as RoomPublicSnapshot<UndercoverClientState>);
        });
      }

      const adminSock = sockets[0];
      assert.equal((await emitAck((ack) => adminSock.emit('room:start', ack))).ok, true);
      await waitFor(() =>
        playerIds.every(
          (pid) => snaps.get(pid)?.phase === 'playing' && Boolean(snaps.get(pid)?.gameState?.myWord)
        )
      );

      // 通过各玩家视角自己的 myWord 找出哪位是卧底（出现次数为 1 的那个词）
      const wordCounts = new Map<string, string[]>();
      for (const pid of playerIds) {
        const word = snaps.get(pid)?.gameState?.myWord ?? '';
        wordCounts.set(word, [...(wordCounts.get(word) ?? []), pid]);
      }
      const undercoverId = [...wordCounts.values()].find((list) => list.length === 1)?.[0];
      assert.ok(undercoverId);
      const civilianIds = playerIds.filter((id) => id !== undercoverId);
      assert.equal(civilianIds.length, 3);

      const first = snaps.get(playerIds[0]!)!.gameState!;
      assert.ok(first.currentChallenge);
      const guest = sockets[1];
      await emitAck((ack) => guest.emit('game:action', { type: 'change-speaking-challenge' }, ack));
      await emitAck((ack) =>
        guest.emit(
          'game:action',
          { type: 'set-speaking-challenge', payload: { enabled: false } },
          ack
        )
      );
      const speaker = sockets[playerIds.indexOf(first.currentSpeakerId!)]!;
      const payload = { speakerTurn: first.speakerTurn };
      await emitAck((ack) => speaker.emit('game:action', { type: 'delay-speaker', payload }, ack));
      await emitAck((ack) => adminSock.emit('game:action', { type: 'next-speaker', payload }, ack));
      await emitAck((ack) => adminSock.emit('game:action', { type: 'next-speaker' }, ack));
      await waitFor(() =>
        playerIds.every(
          (id) => snaps.get(id)?.gameState?.currentSpeakerId === first.speakerOrder[1]
        )
      );
      for (const id of playerIds) {
        const view = snaps.get(id)!.gameState!;
        assert.equal(view.currentChallenge, first.currentChallenge);
        assert.equal(view.speakerOrder.at(-1), first.currentSpeakerId);
        assert.equal(view.canDelaySpeaker, id === first.speakerOrder[1]);
        for (const key of [
          'rolesByPlayer',
          'challengeHistory',
          'delayedSpeakerIds',
          'civilianWord',
          'undercoverWord',
          'revealedSummary'
        ])
          assert.ok(!(key in view));
      }
      assert.ok(
        (await emitAck((ack) => adminSock.emit('room:toggle-lock', { locked: true }, ack))).ok
      );
      guest.disconnect();
      const restored = await pool.connect(app.baseUrl);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        restored.emit('room:join', { roomId, reconnectToken: tokens[1]! }, ack)
      );
      assert.ok(joined.ok);
      assert.deepEqual(joined.data.snapshot.gameState, snaps.get(playerIds[1]!)!.gameState);
      const current = snaps.get(playerIds[0]!)!.gameState!;
      assert.equal(current.currentSpeakerId, first.speakerOrder[1]);
      await emitAck((ack) =>
        adminSock.emit(
          'game:action',
          { type: 'next-speaker', payload: { speakerTurn: current.speakerTurn } },
          ack
        )
      );
      await waitFor(
        () => snaps.get(playerIds[0]!)?.gameState?.currentSpeakerId === first.speakerOrder[2]
      );
      // 房主切到投票阶段
      assert.equal(
        (await emitAck((ack) => adminSock.emit('game:action', { type: 'start-voting' }, ack))).ok,
        true
      );

      // 构造 2:2 平票：civilians[0], civilians[1] 投 undercoverId；undercoverId, civilians[2] 投 civilians[0]
      const candidateB = civilianIds[0]!;
      const sockMap = new Map(
        playerIds.map((id, idx) => [id, idx === 1 ? restored : sockets[idx]!])
      );

      await emitAck((ack) =>
        sockMap
          .get(civilianIds[0]!)!
          .emit(
            'game:action',
            { type: 'submit-vote', payload: { targetPlayerId: undercoverId } },
            ack
          )
      );
      await emitAck((ack) =>
        sockMap
          .get(civilianIds[1]!)!
          .emit(
            'game:action',
            { type: 'submit-vote', payload: { targetPlayerId: undercoverId } },
            ack
          )
      );
      await emitAck((ack) =>
        sockMap
          .get(undercoverId)!
          .emit(
            'game:action',
            { type: 'submit-vote', payload: { targetPlayerId: candidateB } },
            ack
          )
      );
      await emitAck((ack) =>
        sockMap
          .get(civilianIds[2]!)!
          .emit(
            'game:action',
            { type: 'submit-vote', payload: { targetPlayerId: candidateB } },
            ack
          )
      );

      await waitFor(() => snaps.get(playerIds[0]!)?.gameState?.stage === 'vote-result');
      const afterTie = snaps.get(playerIds[0]!)!;
      assert.equal(afterTie.gameState?.stage, 'vote-result');
      assert.equal(afterTie.gameState?.pkCandidates?.length, 2);
      assert.equal(afterTie.gameState?.revealedSummary, undefined);

      // 房主开启 PK 投票
      assert.equal(
        (await emitAck((ack) => adminSock.emit('game:action', { type: 'start-pk-voting' }, ack)))
          .ok,
        true
      );

      // PK 轮：3 位平民全部投 undercoverId，卧底投 candidateB
      for (const cid of civilianIds) {
        await emitAck((ack) =>
          sockMap
            .get(cid)!
            .emit(
              'game:action',
              { type: 'submit-vote', payload: { targetPlayerId: undercoverId } },
              ack
            )
        );
      }
      await emitAck((ack) =>
        sockMap
          .get(undercoverId)!
          .emit(
            'game:action',
            { type: 'submit-vote', payload: { targetPlayerId: candidateB } },
            ack
          )
      );

      await waitFor(
        () =>
          snaps.get(playerIds[0]!)?.phase === 'ended' &&
          snaps.get(playerIds[0]!)?.gameState?.stage === 'finished'
      );
      const finalSnap = snaps.get(playerIds[0]!)!;
      assert.equal(finalSnap.phase, 'ended');
      assert.equal(finalSnap.gameState?.stage, 'finished');
      assert.equal(finalSnap.gameState?.revealedSummary?.winner, 'civilian');
      assert.ok(finalSnap.gameState?.revealedSummary?.civilianWord);
      assert.ok(finalSnap.gameState?.revealedSummary?.undercoverWord);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('4人局含白板：首轮投出白板后，白板猜中平民词直接逆转获胜', async () => {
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
      const { adminCookie, roomId, inviteCode } = await loginAndCreateRoom(app.baseUrl, {
        undercoverCount: 1,
        blankCount: 1,
        theme: '日常美食',
        allowBlankGuess: true
      });

      const sockets = [
        await pool.connect(app.baseUrl, adminCookie),
        await pool.connect(app.baseUrl),
        await pool.connect(app.baseUrl),
        await pool.connect(app.baseUrl)
      ] as const;

      const snaps = new Map<string, RoomPublicSnapshot<UndercoverClientState>>();
      const playerIds: string[] = [];

      for (let i = 0; i < sockets.length; i += 1) {
        const sock = sockets[i]!;
        const joinRes = await emitAck<JoinRoomSuccess>((ack) =>
          sock.emit(
            'room:join',
            i === 0
              ? { roomId, name: `玩家${i + 1}` }
              : { inviteCode, name: `玩家${i + 1}`, roomPassword: '123456' },
            ack
          )
        );
        assert.equal(joinRes.ok, true);
        if (!joinRes.ok) throw new Error('join failed');
        const joinedPlayerId = joinRes.data.playerId;
        playerIds.push(joinedPlayerId);
        sock.on('room:snapshot', (snap) => {
          snaps.set(joinedPlayerId, snap as RoomPublicSnapshot<UndercoverClientState>);
        });
      }

      const adminSock = sockets[0];
      await emitAck((ack) => adminSock.emit('room:start', ack));
      await waitFor(() =>
        playerIds.every(
          (pid) =>
            snaps.get(pid)?.phase === 'playing' && snaps.get(pid)?.gameState?.stage === 'speaking'
        )
      );

      // 找到白板（myWord === null）与平民词（出现次数为 2 的词）
      let blankId = '';
      const wordCounts = new Map<string, number>();
      for (const pid of playerIds) {
        const w = snaps.get(pid)?.gameState?.myWord ?? null;
        if (w === null) {
          blankId = pid;
        } else {
          wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
        }
      }
      assert.ok(blankId);
      const civilianWord = [...wordCounts.entries()].find(([, count]) => count === 2)?.[0];
      assert.ok(civilianWord);
      assert.ok(civilianWord);

      const sockMap = new Map(playerIds.map((id, idx) => [id, sockets[idx]!]));
      const nonBlankIds = playerIds.filter((id) => id !== blankId);

      await emitAck((ack) => adminSock.emit('game:action', { type: 'start-voting' }, ack));

      for (const nid of nonBlankIds) {
        await emitAck((ack) =>
          sockMap
            .get(nid)!
            .emit('game:action', { type: 'submit-vote', payload: { targetPlayerId: blankId } }, ack)
        );
      }
      await emitAck((ack) =>
        sockMap
          .get(blankId)!
          .emit(
            'game:action',
            { type: 'submit-vote', payload: { targetPlayerId: nonBlankIds[0]! } },
            ack
          )
      );

      await waitFor(() => snaps.get(blankId)?.gameState?.stage === 'blank-guess');
      const blankSnap = snaps.get(blankId)!;
      assert.equal(blankSnap.gameState?.stage, 'blank-guess');
      assert.equal(blankSnap.gameState?.isSelfBlankGuessing, true);

      // 白板提交正确平民词
      const guessRes = await emitAck((ack) =>
        sockMap
          .get(blankId)!
          .emit(
            'game:action',
            { type: 'submit-blank-guess', payload: { guess: civilianWord } },
            ack
          )
      );
      assert.equal(guessRes.ok, true);

      await waitFor(
        () =>
          snaps.get(playerIds[0]!)?.phase === 'ended' &&
          snaps.get(playerIds[0]!)?.gameState?.stage === 'finished'
      );
      const finishedSnap = snaps.get(playerIds[0]!)!;
      assert.equal(finishedSnap.phase, 'ended');
      assert.equal(finishedSnap.gameState?.stage, 'finished');
      assert.equal(finishedSnap.gameState?.revealedSummary?.winner, 'blank');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
