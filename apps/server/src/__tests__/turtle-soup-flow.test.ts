import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { TurtleSoupClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor } from './test-helpers.js';

async function loginAndCreateSoupRoom(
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
      title: '海龟汤测试局',
      gameId: 'turtle-soup',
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

describe('《海龟汤》流式裁判与完整流程', () => {
  it('内置 12 道汤入库 + SSE 流式裁判判定 + 提示消耗 + AI 通关判定 + restart 换汤', async () => {
    let aiMode: 'ask' | 'guess' = 'ask';

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-soup-key',
        AI_MODEL: 'mock-soup-model'
      },
      aiFetcher: async () => {
        if (aiMode === 'ask') {
          const encoder = new TextEncoder();
          const chunks = [
            'VERDICT: yes\nCLUE: 门外不止一个人，表面像在搀扶醉酒者\nREPLY: 是的，',
            '门外确实站着不止一个人，表面看起来像醉酒。'
          ];
          const stream = new ReadableStream({
            start(controller) {
              for (const piece of chunks) {
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`
                  )
                );
              }
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              controller.close();
            }
          });
          return new Response(stream, {
            status: 200,
            headers: { 'content-type': 'text/event-stream' }
          });
        }

        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    solved: true,
                    score: 92,
                    feedback: '推理非常精准，完全命中凶手搬运尸体的关键反转！'
                  })
                }
              }
            ]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    });

    await app.start();
    const pool = createSocketPool();
    try {
      const soupStats = app.turtleSoupRepo.getStats();
      assert.equal(soupStats.builtinCount, 12);

      const { adminCookie, roomId, inviteCode } = await loginAndCreateSoupRoom(app.baseUrl, {
        genre: 'urban',
        maxHints: 2
      });

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);

      let latestSnap: RoomPublicSnapshot<TurtleSoupClientState> | null = null;
      const streamEvents: Array<{ status: string; text: string }> = [];

      s2.on('room:snapshot', (snap) => {
        latestSnap = snap as RoomPublicSnapshot<TurtleSoupClientState>;
      });
      s2.on('game:stream', (ev) => {
        streamEvents.push({ status: ev.status, text: ev.text });
      });

      await emitAck<JoinRoomSuccess>((ack) => s1.emit('room:join', { roomId, name: '房主' }, ack));
      await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit('room:join', { inviteCode, name: '侦探A', roomPassword: '123456' }, ack)
      );

      const startRes = await emitAck((ack) => s1.emit('room:start', ack));
      assert.equal(startRes.ok, true);
      await waitFor(() => latestSnap?.gameState?.stage === 'investigating');

      const snapStart = latestSnap as RoomPublicSnapshot<TurtleSoupClientState> | null;
      assert.equal(snapStart?.gameState?.stage, 'investigating');
      assert.equal(snapStart?.gameState?.revealedTruth, undefined);
      const firstTitle = snapStart?.gameState?.title ?? '';
      assert.ok(firstTitle);

      // 1. 玩家提问（触发 SSE 流式裁判）
      aiMode = 'ask';
      const askRes = await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'ask-question', payload: { question: '门外有两个人吗？' } },
          ack
        )
      );
      assert.equal(askRes.ok, true);
      await waitFor(
        () =>
          streamEvents.some((e) => e.status === 'done') && latestSnap?.gameState?.qaLog.length === 1
      );

      assert.ok(streamEvents.some((e) => e.status === 'start'));
      assert.ok(streamEvents.some((e) => e.status === 'delta' && e.text.includes('是的')));
      assert.ok(streamEvents.some((e) => e.status === 'done'));

      const snapAfterAsk = latestSnap as RoomPublicSnapshot<TurtleSoupClientState> | null;
      assert.equal(snapAfterAsk?.gameState?.qaLog.length, 1);
      assert.equal(snapAfterAsk?.gameState?.qaLog[0]?.verdict, 'yes');
      assert.equal(snapAfterAsk?.gameState?.qaLog[0]?.usedAi, true);
      assert.equal(snapAfterAsk?.gameState?.confirmedClues.length, 1);

      // 2. 房主消耗 1 次提示
      const hintRes = await emitAck((ack) => s1.emit('game:action', { type: 'use-hint' }, ack));
      assert.equal(hintRes.ok, true);
      await waitFor(
        () =>
          latestSnap?.gameState?.remainingHints === 1 &&
          latestSnap?.gameState?.revealedHints.length === 1
      );

      const snapAfterHint = latestSnap as RoomPublicSnapshot<TurtleSoupClientState> | null;
      assert.equal(snapAfterHint?.gameState?.remainingHints, 1);
      assert.equal(snapAfterHint?.gameState?.revealedHints.length, 1);

      // 3. 玩家提交推理，AI 判定通关并公开汤底
      aiMode = 'guess';
      const guessRes = await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'submit-guess', payload: { guess: '门外有人在搬运尸体准备进电梯灭口' } },
          ack
        )
      );
      assert.equal(guessRes.ok, true);
      await waitFor(
        () => latestSnap?.phase === 'ended' && latestSnap?.gameState?.stage === 'solved'
      );

      const snapSolved = latestSnap as RoomPublicSnapshot<TurtleSoupClientState> | null;
      assert.equal(snapSolved?.phase, 'ended');
      assert.equal(snapSolved?.gameState?.stage, 'solved');
      assert.ok(snapSolved?.gameState?.revealedTruth?.truth);

      // 4. 再来一局自动去重换新汤
      const restartRes = await emitAck((ack) => s1.emit('room:restart', ack));
      assert.equal(restartRes.ok, true);
      await waitFor(
        () =>
          latestSnap?.phase === 'playing' &&
          Boolean(latestSnap?.gameState?.title) &&
          latestSnap?.gameState?.title !== firstTitle
      );

      const snapRestart = latestSnap as RoomPublicSnapshot<TurtleSoupClientState> | null;
      assert.equal(snapRestart?.phase, 'playing');
      assert.notEqual(snapRestart?.gameState?.title, firstTitle);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
