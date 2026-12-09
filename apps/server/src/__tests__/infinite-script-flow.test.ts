import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import type { InfiniteScriptClientState } from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor } from './test-helpers.js';

function makeSseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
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

function makeJsonCompletionResponse(content: string): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }]
    }),
    {
      status: 200,
      headers: { 'content-type': 'application/json' }
    }
  );
}

async function loginAndCreateInfiniteScriptRoom(
  baseUrl: string,
  config: Record<string, unknown> = {}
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
      title: '无限流剧本测试局',
      gameId: 'infinite-script',
      config: { scenarioId: 'subway-404', pace: 'fast', ...config },
      entryPolicy: 'guest',
      password: '123456'
    })
  });
  assert.equal(createRes.status, 201);
  const created = (await createRes.json()) as {
    room: { roomId: string; inviteCode: string };
  };
  return {
    adminCookie,
    roomId: created.room.roomId,
    inviteCode: created.room.inviteCode
  };
}

describe('《无限流剧本》端到端流程、流式演绎、防泄密与容灾重试', () => {
  it('完整跑通建卡 → 行动评估掷骰 → SSE 流式演绎与私密线索裁剪 → 终局写库与内部 Action 防伪造', async () => {
    let resolveTurn = 0;
    let p1Id = '';
    let p2Id = '';

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-infinite-key',
        AI_MODEL: 'mock-infinite-model'
      },
      aiFetcher: async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as { stream?: boolean };
        if (!body.stream) {
          return makeJsonCompletionResponse(
            JSON.stringify({
              assessments: [
                {
                  playerId: p1Id,
                  stat: 'observe',
                  difficulty: 9,
                  itemBonus: 1,
                  reason: '仔细核对广播与纸质守则'
                },
                {
                  playerId: p2Id,
                  stat: 'body',
                  difficulty: 9,
                  itemBonus: 0,
                  reason: '推开连接门探查前节车厢'
                }
              ]
            })
          );
        }

        resolveTurn += 1;
        if (resolveTurn === 1) {
          const jsonBlock = JSON.stringify({
            sceneTitle: '红灯下的异常车厢',
            narrative:
              '车厢骤然陷入红光，阿明在扶手暗槽发现被涂改的纸质守则，小红则在门缝间捡到了十年前的旧车票。',
            voiceSummary: '红灯亮起，你们找到涂改守则，小红悄悄收起了一张泛黄旧车票。',
            location: '2 号车厢',
            suggestedActions: ['盘问小红手里的旧车票', '继续向 1 号驾驶室前进'],
            stateDeltas: [
              { playerId: p1Id, hpDelta: 0, sanDelta: -1 },
              { playerId: p2Id, hpDelta: -1, sanDelta: 0 }
            ],
            doomDelta: 1,
            unlockClues: [
              { clueId: 'c-rule-note', visibility: 'public' },
              { clueId: 'c-old-ticket', visibility: 'private', ownerPlayerId: p2Id }
            ],
            memorySummary: '第 1 幕解锁了纸质守则与旧车票，全员向 2 号车厢推进。'
          });
          return makeSseResponse([
            'NARRATIVE:\n车厢骤然陷入红光，阿明在扶手暗槽发现被涂改的纸质守则，',
            '小红则在门缝间捡到了十年前的旧车票。\n---JSON---\n',
            jsonBlock
          ]);
        }

        const endingJson = JSON.stringify({
          sceneTitle: '现世晨光',
          narrative: '你们合力扳下驾驶室绿色换轨杆，404 号列车冲出黑雾，稳稳停靠在清晨第一班站台。',
          voiceSummary: '换轨成功，你们逃离了 404 号幽灵列车，安全返回现世。',
          location: '1 号驾驶室',
          suggestedActions: ['查看主神战报', '返回大厅'],
          stateDeltas: [],
          doomDelta: 1,
          unlockClues: [{ clueId: 'c-route-map', visibility: 'public' }],
          memorySummary: '全员成功扳动换轨杆通关。',
          ending: {
            outcome: 'victory',
            grade: 'S',
            epilogue: '凭借默契分工与关键线索拼图，全员毫发无损地破除了 404 号列车的执念回环。',
            highlights: ['第 1 幕精准发现守则矛盾', '第 2 幕果断换轨全员生还']
          }
        });
        return makeSseResponse([
          'NARRATIVE:\n你们合力扳下驾驶室绿色换轨杆，404 号列车冲出黑雾。\n---JSON---\n',
          endingJson
        ]);
      }
    });

    await app.start();
    const pool = createSocketPool();
    try {
      const { adminCookie, roomId, inviteCode } = await loginAndCreateInfiniteScriptRoom(
        app.baseUrl
      );

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);

      let snap1: RoomPublicSnapshot<InfiniteScriptClientState> | null = null;
      let snap2: RoomPublicSnapshot<InfiniteScriptClientState> | null = null;
      const streamEvents: Array<{ status: string; text: string }> = [];

      s1.on('room:snapshot', (s) => {
        snap1 = s as RoomPublicSnapshot<InfiniteScriptClientState>;
      });
      s2.on('room:snapshot', (s) => {
        snap2 = s as RoomPublicSnapshot<InfiniteScriptClientState>;
      });
      s1.on('game:stream', (ev) => {
        streamEvents.push(ev);
      });

      const join1 = await emitAck<JoinRoomSuccess>((ack) =>
        s1.emit(
          'room:join',
          { inviteCode, name: '阿明', avatar: '🦊', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(join1.ok, true);
      if (!join1.ok) return;
      p1Id = join1.data.playerId;

      const join2 = await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit(
          'room:join',
          { inviteCode, name: '小红', avatar: '🐼', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(join2.ok, true);
      if (!join2.ok) return;
      p2Id = join2.data.playerId;

      await emitAck((ack) => s2.emit('room:toggle-ready', { ready: true }, ack));
      const started = await emitAck((ack) => s1.emit('room:start', ack));
      assert.equal(started.ok, true);

      await waitFor(() => snap1?.gameState?.phase === 'character-select');

      // 防伪造内部 Action 拦截验证
      const forged = await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'apply-assessment-rolls', payload: { jobId: 'fake', results: [] } },
          ack
        )
      );
      assert.equal(forged.ok, false);
      if (!forged.ok) {
        assert.equal(forged.code, 'FORBIDDEN_ACTION');
      }

      // 两位玩家分别选角
      const gs1Init = snap1!.gameState!;
      const gs2Init = snap2!.gameState!;
      assert.equal(gs1Init.myRoleOptions.length, 3);
      assert.equal(gs2Init.myRoleOptions.length, 3);

      await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'select-role', payload: { roleId: gs1Init.myRoleOptions[0]!.id } },
          ack
        )
      );
      await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'select-role', payload: { roleId: gs2Init.myRoleOptions[0]!.id } },
          ack
        )
      );

      await waitFor(() => snap1?.gameState?.phase === 'scene-discuss');

      // 全员提交行动 → 自动锁单并调用 Mock AI 评估 + 2d6 掷骰
      await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'submit-action', payload: { actionText: '核对纸质守则与广播差异' } },
          ack
        )
      );
      await emitAck((ack) =>
        s2.emit(
          'game:action',
          {
            type: 'submit-action',
            payload: { actionText: '观察 2 号车厢门缝', assistPlayerId: p1Id }
          },
          ack
        )
      );

      await waitFor(() => snap1?.gameState?.phase === 'action-rolled');
      const rolledGs = snap1!.gameState!;
      assert.equal(rolledGs.currentRolls.length, 2);
      const p1Roll = rolledGs.currentRolls.find((r) => r.playerId === p1Id);
      assert.ok(p1Roll);
      assert.equal(p1Roll.assistBonus, 1);

      // 房主推进至主神演绎（SSE 流式）
      const beginRes = await emitAck((ack) =>
        s1.emit('game:action', { type: 'begin-resolve' }, ack)
      );
      assert.equal(beginRes.ok, true);

      await waitFor(
        () =>
          snap1?.gameState?.phase === 'scene-discuss' &&
          snap1?.gameState?.actIndex === 2 &&
          snap2?.gameState?.phase === 'scene-discuss' &&
          snap2?.gameState?.actIndex === 2
      );

      assert.ok(streamEvents.some((e) => e.status === 'start'));
      assert.ok(streamEvents.some((e) => e.status === 'done' && e.text.includes('纸质守则')));

      // 验证视角裁剪：p1 看不到 p2 的私密线索，仅看到计数
      const act2P1 = snap1!.gameState!;
      const act2P2 = snap2!.gameState!;
      assert.equal(act2P1.publicClues.length, 1);
      assert.equal(act2P1.myPrivateClues.length, 0);
      assert.equal(act2P1.characters.find((c) => c.playerId === p2Id)?.privateClueCount, 1);
      assert.equal(act2P2.myPrivateClues.length, 1);
      assert.equal(act2P2.myPrivateClues[0]?.id, 'c-old-ticket');

      // 第 2 幕提交并触发终局
      await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'submit-action', payload: { actionText: '冲入 1 号驾驶室扳动绿色换轨杆' } },
          ack
        )
      );
      await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'submit-action', payload: { actionText: '出示旧车票掩护阿明进入驾驶室' } },
          ack
        )
      );

      await waitFor(() => snap1?.gameState?.phase === 'action-rolled');
      await emitAck((ack) => s1.emit('game:action', { type: 'begin-resolve' }, ack));

      await waitFor(() => snap1?.phase === 'ended');
      const endState = snap1!.gameState!;
      assert.equal(endState.phase, 'ending');
      assert.equal(endState.ending?.outcome, 'victory');
      assert.equal(endState.ending?.grade, 'S');
      assert.ok(endState.revealedTruth);

      // 验证终局写入 game_records
      const recordsRes = await fetch(`${app.baseUrl}/api/records?gameId=infinite-script`, {
        headers: { cookie: adminCookie }
      });
      const recordsBody = (await recordsRes.json()) as {
        records: Array<{ roomId: string; gameId: string; winnerSummary: string }>;
      };
      assert.equal(recordsBody.records.length, 1);
      assert.equal(recordsBody.records[0]?.roomId, roomId);
      assert.ok(recordsBody.records[0]?.winnerSummary.includes('S 级评价'));
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('AI 评估异常时安全回退到 scene-discuss 保留行动，且支持房主点击重试恢复', async () => {
    let shouldFail = true;
    let p1Id = '';
    let p2Id = '';

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-retry-key',
        AI_MODEL: 'mock-retry-model'
      },
      aiFetcher: async () => {
        if (shouldFail) {
          return new Response('upstream error', { status: 500 });
        }
        return makeJsonCompletionResponse(
          JSON.stringify({
            assessments: [
              {
                playerId: p1Id,
                stat: 'nerve',
                difficulty: 9,
                itemBonus: 0,
                reason: '稳定情绪重整队形'
              },
              {
                playerId: p2Id,
                stat: 'observe',
                difficulty: 7,
                itemBonus: 0,
                reason: '排查周围环境'
              }
            ]
          })
        );
      }
    });

    await app.start();
    const pool = createSocketPool();
    try {
      const { adminCookie, inviteCode } = await loginAndCreateInfiniteScriptRoom(app.baseUrl);
      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);

      let snap1: RoomPublicSnapshot<InfiniteScriptClientState> | null = null;
      let snap2: RoomPublicSnapshot<InfiniteScriptClientState> | null = null;
      s1.on('room:snapshot', (s) => {
        snap1 = s as RoomPublicSnapshot<InfiniteScriptClientState>;
      });
      s2.on('room:snapshot', (s) => {
        snap2 = s as RoomPublicSnapshot<InfiniteScriptClientState>;
      });

      const j1 = await emitAck<JoinRoomSuccess>((ack) =>
        s1.emit(
          'room:join',
          { inviteCode, name: '队长', avatar: '🦊', roomPassword: '123456' },
          ack
        )
      );
      const j2 = await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit(
          'room:join',
          { inviteCode, name: '队员', avatar: '🐼', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(j1.ok, true);
      assert.equal(j2.ok, true);
      if (!j1.ok || !j2.ok) return;
      p1Id = j1.data.playerId;
      p2Id = j2.data.playerId;

      await emitAck((ack) => s2.emit('room:toggle-ready', { ready: true }, ack));
      await emitAck((ack) => s1.emit('room:start', ack));
      await waitFor(() => snap1?.gameState?.phase === 'character-select');

      const g1 = snap1!.gameState!;
      const g2 = snap2!.gameState!;
      await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'select-role', payload: { roleId: g1.myRoleOptions[0]!.id } },
          ack
        )
      );
      await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'select-role', payload: { roleId: g2.myRoleOptions[0]!.id } },
          ack
        )
      );
      await waitFor(() => snap1?.gameState?.phase === 'scene-discuss');

      // 首次提交触发 AI 500 → 安全回退到 scene-discuss 且保留已提交行动
      await emitAck((ack) =>
        s1.emit(
          'game:action',
          { type: 'submit-action', payload: { actionText: '稳住队友情绪' } },
          ack
        )
      );
      await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'submit-action', payload: { actionText: '查看地面脚印' } },
          ack
        )
      );

      await waitFor(
        () => snap1?.gameState?.phase === 'scene-discuss' && Boolean(snap1?.gameState?.lastAiError)
      );
      const afterFail = snap1!.gameState!;
      assert.equal(afterFail.submittedPlayerIds.length, 2);

      // 恢复 AI 节点，房主点击重试（lock-actions）→ 成功进入 action-rolled
      shouldFail = false;
      const retryRes = await emitAck((ack) =>
        s1.emit('game:action', { type: 'lock-actions' }, ack)
      );
      assert.equal(retryRes.ok, true);
      await waitFor(() => snap1?.gameState?.phase === 'action-rolled');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
