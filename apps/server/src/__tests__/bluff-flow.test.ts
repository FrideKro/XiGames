import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { BluffClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor } from './test-helpers.js';

describe('《瞎掰王》出题、匿名创作、混洗投票与计分排行流程', () => {
  it('内置 24 题入库 + Mock AI 批量出题沉淀 + 3人2轮完整计分与排行榜', async () => {
    let aiRoundsRequested = 0;

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-bluff-key'
      },
      aiFetcher: async () => {
        aiRoundsRequested += 1;
        const batch =
          aiRoundsRequested === 1
            ? [
                {
                  promptTitle: 'AI 冷词释义',
                  question: '测试古词「测试词甲」是什么意思？',
                  realAnswer: '真答案甲',
                  questionType: 'rare-word'
                },
                {
                  promptTitle: 'AI 冷知识',
                  question: '测试冷知识「测试题乙」的答案是？',
                  realAnswer: '真答案乙',
                  questionType: 'trivia'
                }
              ]
            : [
                {
                  promptTitle: 'AI 冷词释义',
                  question: '测试古词「测试词丙」是什么意思？',
                  realAnswer: '真答案丙',
                  questionType: 'rare-word'
                },
                {
                  promptTitle: 'AI 冷知识',
                  question: '测试冷知识「测试题丁」的答案是？',
                  realAnswer: '真答案丁',
                  questionType: 'trivia'
                }
              ];

        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ questions: batch }) } }]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    });

    await app.start();
    const pool = createSocketPool();
    try {
      assert.equal(app.bluffQuestionRepo.getStats().builtinCount, 24);

      const loginRes = await fetch(`${app.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-password' })
      });
      const adminCookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      const createRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '瞎掰大赛',
          gameId: 'bluff',
          config: { rounds: 2, questionType: 'mixed', writeSeconds: 45 },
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
      const s3 = await pool.connect(app.baseUrl);
      const sockets = [s1, s2, s3] as const;

      const snaps = new Map<string, RoomPublicSnapshot<BluffClientState>>();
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
        const pid = joinRes.data.playerId;
        playerIds.push(pid);
        sock.on('room:snapshot', (snap) => {
          snaps.set(pid, snap as RoomPublicSnapshot<BluffClientState>);
        });
      }

      assert.equal((await emitAck((ack) => s1.emit('room:start', ack))).ok, true);
      const p1Id = playerIds[0]!;
      const p2Id = playerIds[1]!;
      const p3Id = playerIds[2]!;

      await waitFor(
        () =>
          app.bluffQuestionRepo.getStats().aiCount === 2 &&
          snaps.get(p1Id)?.gameState?.stage === 'writing'
      );

      assert.equal(app.bluffQuestionRepo.getStats().aiCount, 2);
      assert.equal(snaps.get(p1Id)?.gameState?.stage, 'writing');

      // 第 1 轮：校验与真答案完全一致会被提示拒绝
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'submit-bluff', payload: { text: '真答案甲' } }, ack)
      );
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(snaps.get(p1Id)?.gameState?.mySubmission, null);

      // 三人各自提交假答案，自动推进到 voting
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'submit-bluff', payload: { text: '假答案1' } }, ack)
      );
      await emitAck((ack) =>
        s2.emit('game:action', { type: 'submit-bluff', payload: { text: '假答案2' } }, ack)
      );
      await emitAck((ack) =>
        s3.emit('game:action', { type: 'submit-bluff', payload: { text: '假答案3' } }, ack)
      );
      await waitFor(() =>
        playerIds.every(
          (pid) =>
            snaps.get(pid)?.gameState?.stage === 'voting' &&
            snaps.get(pid)?.gameState?.votingOptions.length === 4
        )
      );

      const p1Voting = snaps.get(p1Id)?.gameState;
      assert.ok(p1Voting);
      assert.equal(p1Voting.stage, 'voting');
      assert.equal(p1Voting.votingOptions.length, 4);

      const p1MineOpt = p1Voting.votingOptions.find((o) => o.isMine)!;
      const truthOpt = p1Voting.votingOptions.find((o) => o.text === '真答案甲')!;
      const p1FakeOptText = '假答案1';

      // 校验禁止投自己
      await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'submit-vote', payload: { optionId: p1MineOpt.optionId } },
          ack
        )
      );
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(snaps.get(p1Id)?.gameState?.myVoteOptionId, null);

      // P1 投真答案 (+2)，P2 投 P1 写的假答案 (P1 +1)，P3 也投 P1 写的假答案 (P1 +1)
      await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'submit-vote', payload: { optionId: truthOpt.optionId } },
          ack
        )
      );
      const p2OptForP1 = snaps
        .get(p2Id)
        ?.gameState?.votingOptions.find((o) => o.text === p1FakeOptText);
      const p3OptForP1 = snaps
        .get(p3Id)
        ?.gameState?.votingOptions.find((o) => o.text === p1FakeOptText);
      assert.ok(p2OptForP1);
      assert.ok(p3OptForP1);

      await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'submit-vote', payload: { optionId: p2OptForP1.optionId } },
          ack
        )
      );
      await emitAck((ack) =>
        s3.emit(
          'game:action',
          { type: 'submit-vote', payload: { optionId: p3OptForP1.optionId } },
          ack
        )
      );
      await waitFor(() => snaps.get(p1Id)?.gameState?.stage === 'round-result');

      const round1Result = snaps.get(p1Id)?.gameState;
      assert.ok(round1Result);
      assert.equal(round1Result.stage, 'round-result');
      assert.equal(round1Result.scores[p1Id], 4); // 选对 +2，骗到 2 人 +2
      assert.equal(round1Result.scores[p2Id], 0);
      assert.equal(round1Result.scores[p3Id], 0);

      // 进入第 2 轮
      await emitAck((ack) => s1.emit('game:action', { type: 'next-round' }, ack));
      await waitFor(
        () =>
          snaps.get(p1Id)?.gameState?.currentRound === 2 &&
          snaps.get(p1Id)?.gameState?.stage === 'writing'
      );
      assert.equal(snaps.get(p1Id)?.gameState?.currentRound, 2);
      assert.equal(snaps.get(p1Id)?.gameState?.stage, 'writing');

      // 第 2 轮提交与投票
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'submit-bluff', payload: { text: '二轮假1' } }, ack)
      );
      await emitAck((ack) =>
        s2.emit('game:action', { type: 'submit-bluff', payload: { text: '二轮假2' } }, ack)
      );
      await emitAck((ack) =>
        s3.emit('game:action', { type: 'submit-bluff', payload: { text: '二轮假3' } }, ack)
      );
      await waitFor(
        () =>
          snaps.get(p1Id)?.gameState?.stage === 'voting' &&
          snaps.get(p1Id)?.gameState?.currentRound === 2
      );

      const r2TruthId = snaps
        .get(p1Id)
        ?.gameState?.votingOptions.find((o) => o.text === '真答案乙')?.optionId;
      assert.ok(r2TruthId);
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'submit-vote', payload: { optionId: r2TruthId } }, ack)
      );
      await emitAck((ack) =>
        s2.emit('game:action', { type: 'submit-vote', payload: { optionId: r2TruthId } }, ack)
      );
      await emitAck((ack) =>
        s3.emit('game:action', { type: 'submit-vote', payload: { optionId: r2TruthId } }, ack)
      );
      await waitFor(
        () =>
          snaps.get(p1Id)?.gameState?.stage === 'round-result' &&
          snaps.get(p1Id)?.gameState?.currentRound === 2
      );

      // 结算进入终局排行榜
      await emitAck((ack) => s1.emit('game:action', { type: 'next-round' }, ack));
      await waitFor(
        () => snaps.get(p1Id)?.phase === 'ended' && snaps.get(p1Id)?.gameState?.stage === 'finished'
      );

      const finalSnap = snaps.get(p1Id)!;
      assert.equal(finalSnap.phase, 'ended');
      assert.equal(finalSnap.gameState?.stage, 'finished');
      assert.equal(finalSnap.gameState?.leaderboard?.[0]?.playerId, p1Id);
      assert.equal(finalSnap.gameState?.leaderboard?.[0]?.score, 6);
      assert.deepEqual(finalSnap.gameState?.bestBlufferIds, [p1Id]);

      // 再来一局去重出题
      await emitAck((ack) => s1.emit('room:restart', ack));
      await waitFor(
        () =>
          snaps.get(p1Id)?.phase === 'playing' &&
          snaps.get(p1Id)?.gameState?.currentRound === 1 &&
          Boolean(snaps.get(p1Id)?.gameState?.promptQuestion.includes('测试词丙'))
      );
      assert.equal(snaps.get(p1Id)?.phase, 'playing');
      assert.equal(snaps.get(p1Id)?.gameState?.currentRound, 1);
      assert.ok(snaps.get(p1Id)?.gameState?.promptQuestion.includes('测试词丙'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
