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

      // 验证 V2 自动存档已落库（第 1 幕完成后写入）、可列出且可查询主神档案称号
      const savesRes = await fetch(`${app.baseUrl}/api/infinite-script/saves`, {
        headers: { cookie: adminCookie }
      });
      const savesBody = (await savesRes.json()) as {
        saves: Array<{ saveId: string; actIndex: number; scenarioTitle: string }>;
      };
      assert.equal(savesBody.saves.length, 1);
      assert.equal(savesBody.saves[0]?.actIndex, 2);

      // 读档续关：新建房间携带 resumeSaveId，直接恢复第 2 幕与原线索
      const resumeCreateRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '读档续关局',
          gameId: 'infinite-script',
          entryPolicy: 'guest',
          password: '123456',
          config: { resumeSaveId: savesBody.saves[0]!.saveId }
        })
      });
      assert.equal(resumeCreateRes.status, 201);
      const resumeRoom = (await resumeCreateRes.json()) as {
        room: { inviteCode: string };
      };
      const rs1 = await pool.connect(app.baseUrl, adminCookie);
      const rs2 = await pool.connect(app.baseUrl);
      let rSnap1: RoomPublicSnapshot<InfiniteScriptClientState> | null = null;
      rs1.on('room:snapshot', (s) => {
        rSnap1 = s as RoomPublicSnapshot<InfiniteScriptClientState>;
      });
      await emitAck<JoinRoomSuccess>((ack) =>
        rs1.emit(
          'room:join',
          {
            inviteCode: resumeRoom.room.inviteCode,
            name: '阿明',
            avatar: '🦊',
            roomPassword: '123456'
          },
          ack
        )
      );
      await emitAck<JoinRoomSuccess>((ack) =>
        rs2.emit(
          'room:join',
          {
            inviteCode: resumeRoom.room.inviteCode,
            name: '小红',
            avatar: '🐼',
            roomPassword: '123456'
          },
          ack
        )
      );
      const resumeStart = await emitAck((ack) => rs1.emit('room:start', ack));
      assert.equal(resumeStart.ok, true);
      await waitFor(() => rSnap1?.gameState?.phase === 'scene-discuss');
      assert.equal(rSnap1!.gameState!.actIndex, 2);
      assert.equal(rSnap1!.gameState!.publicClues.length, 1);

      // 验证主神称号与积分聚合接口
      const profileRes = await fetch(`${app.baseUrl}/api/infinite-script/profile`, {
        headers: { cookie: adminCookie }
      });
      const profileBody = (await profileRes.json()) as {
        profile: { totalRuns: number; clearedRuns: number; titles: Array<{ id: string }> };
      };
      assert.ok(profileBody.profile.totalRuns >= 1);
      assert.ok(profileBody.profile.clearedRuns >= 1);
      assert.ok(profileBody.profile.titles.some((t) => t.id === 'survivor'));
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
      await waitFor(
        () =>
          snap1?.gameState?.phase === 'character-select' &&
          snap2?.gameState?.phase === 'character-select'
      );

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

  it('V2 自定义 AI 副本：一句话生成沉淀 → 脱敏预览 → 建房开局加载 → 删除清理', async () => {
    const customSkeletonJson = JSON.stringify({
      title: '午夜岭南录像厅',
      genre: '规则怪谈',
      openingLocation: '二楼放映室门口',
      openingTitle: '雪花屏里的倒计时',
      openingHook:
        '1998 年的潮湿夏夜，停运已久的岭南录像厅突然亮起霓虹灯。你们被反锁在走廊尽头，老式显像管电视正闪烁着雪花，屏幕上出现了你们十分钟后的身影。',
      openingVoice: '午夜十二点已过，停运的岭南录像厅重新营业，请遵守贴在售票口的守则。',
      openingSuggestedActions: ['检查售票口纸质守则', '推开放映室铁门', '查看墙上停摆挂钟'],
      ironRules: [
        '电视出现雪花时不要直视屏幕超过三秒',
        '听到粤语老歌响起必须立刻蹲下',
        '不要相信穿着红色雨衣的检票员'
      ],
      coreTruth: '录像厅老板用磁带困住了所有逾期未归还录影带的客人，必须销毁母带才能逃出。',
      milestones: [
        { actHint: 1, event: '发现售票口隐藏的旧登记簿' },
        { actHint: 3, event: '检票员巡逻并触发停电危机' },
        { actHint: 5, event: '潜入放映室找到母带播放机' },
        { actHint: 7, event: '在黎明前销毁母带脱逃' }
      ],
      cluePool: [
        { id: 'c-1', title: '泛黄借阅簿', content: '记录着失踪客人的名字', keyClue: true },
        { id: 'c-2', title: '磁带编号表', content: '标注母带编号 000', keyClue: true },
        { id: 'c-3', title: '放映室钥匙', content: '藏在爆米花机底座下', keyClue: true },
        { id: 'c-4', title: '检票员胸牌', content: '照片被刮花', keyClue: false },
        { id: 'c-5', title: '旧收音机留言', content: '提醒别看红色画面', keyClue: false },
        { id: 'c-6', title: '电闸维修单', content: '标明备用电源开关', keyClue: false }
      ],
      itemPool: [
        { id: 'it-1', name: '强光手电', desc: '照亮昏暗走廊', consumable: false },
        { id: 'it-2', name: '空白磁带', desc: '可替换播放机内磁带', consumable: true },
        { id: 'it-3', name: '螺丝刀', desc: '撬开生锈门锁或电箱', consumable: false },
        { id: 'it-4', name: '清凉油', desc: '缓解精神恍惚', consumable: true },
        { id: 'it-5', name: '老式对讲机', desc: '远距离联络队友', consumable: false }
      ],
      winCondition: '找到并销毁 000 号母带，打开正门铁闸逃离录像厅。',
      roleTemplates: [
        {
          id: 'r-1',
          name: '音像店学徒',
          tagline: '熟悉老式磁带机结构',
          stats: { body: 2, observe: 3, social: 2, nerve: 3 },
          talentName: '精准倒带',
          talentDesc: '操作机械与音像设备时更有把握',
          startingItemIds: ['it-1', 'it-2']
        },
        {
          id: 'r-2',
          name: '夜班保安',
          tagline: '胆大心细的老江湖',
          stats: { body: 4, observe: 2, social: 1, nerve: 3 },
          talentName: '铁闸破拆',
          talentDesc: '体魄对抗与护卫队友更占优',
          startingItemIds: ['it-1', 'it-3']
        },
        {
          id: 'r-3',
          name: '报社实习生',
          tagline: '总能从细节里挖出猛料',
          stats: { body: 1, observe: 4, social: 3, nerve: 2 },
          talentName: '速记直觉',
          talentDesc: '搜证与观察检定更易捕捉关键线索',
          startingItemIds: ['it-4', 'it-5']
        },
        {
          id: 'r-4',
          name: '港片发烧友',
          tagline: '能跟任何人聊成一片',
          stats: { body: 2, observe: 2, social: 4, nerve: 2 },
          talentName: '熟脸套话',
          talentDesc: '与神秘 NPC 交涉时更游刃有余',
          startingItemIds: ['it-2', 'it-5']
        },
        {
          id: 'r-5',
          name: '电工师傅',
          tagline: '线路图刻在脑子里',
          stats: { body: 3, observe: 3, social: 1, nerve: 3 },
          talentName: '强电抢修',
          talentDesc: '处理断电与机械故障极少失手',
          startingItemIds: ['it-3', 'it-4']
        },
        {
          id: 'r-6',
          name: '心理系学生',
          tagline: '面对怪谈仍能保持冷静',
          stats: { body: 1, observe: 3, social: 2, nerve: 4 },
          talentName: '情绪锚点',
          talentDesc: '抵抗理智崩溃与安抚队友更有效',
          startingItemIds: ['it-4', 'it-1']
        }
      ]
    });

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-custom-key',
        AI_MODEL: 'mock-gm'
      },
      aiFetcher: async () => makeJsonCompletionResponse(customSkeletonJson)
    });

    const pool = createSocketPool();
    try {
      await app.start();
      const loginRes = await fetch(`${app.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-password' })
      });
      const adminCookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      // 1. 一句话生成自定义副本骨架
      const genRes = await fetch(`${app.baseUrl}/api/infinite-script/scenarios/generate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          promptSeed: '1998年停运的岭南录像厅，午夜十二点电视自动播放客人的未来',
          genre: '规则怪谈'
        })
      });
      assert.equal(genRes.status, 201);
      const genBody = (await genRes.json()) as {
        ok: true;
        scenario: { id: string; title: string; openingHook: string; ironRules: string[] };
      };
      assert.equal(genBody.scenario.title, '午夜岭南录像厅');
      assert.equal('coreTruth' in genBody.scenario, false);

      // 2. 列表接口可见
      const listRes = await fetch(`${app.baseUrl}/api/infinite-script/scenarios`);
      const listBody = (await listRes.json()) as {
        scenarios: Array<{ id: string; title: string }>;
      };
      assert.ok(listBody.scenarios.some((s) => s.id === genBody.scenario.id));

      // 3. 用自定义 scenarioId 建房并开局，验证加载自定义标题与铁律且不泄露真相
      const createRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '自定义副本局',
          gameId: 'infinite-script',
          entryPolicy: 'guest',
          password: '123456',
          config: {
            scenarioId: genBody.scenario.id,
            pace: 'fast',
            secretAgendaMode: 'personal'
          }
        })
      });
      assert.equal(createRes.status, 201);
      const createdBody = (await createRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };
      const inviteCode = createdBody.room.inviteCode;

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);
      let snap1: RoomPublicSnapshot<InfiniteScriptClientState> | null = null;
      s1.on('room:snapshot', (snap) => {
        snap1 = snap as RoomPublicSnapshot<InfiniteScriptClientState>;
      });

      const j1 = await emitAck<JoinRoomSuccess>((ack) =>
        s1.emit('room:join', { inviteCode, name: '房主', avatar: 'a', roomPassword: '123456' }, ack)
      );
      assert.equal(j1.ok, true);
      const j2 = await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit('room:join', { inviteCode, name: '队友', avatar: 'b', roomPassword: '123456' }, ack)
      );
      assert.equal(j2.ok, true);

      const startRes = await emitAck((ack) => s1.emit('room:start', ack));
      assert.equal(startRes.ok, true);
      await waitFor(() => snap1?.gameState?.phase === 'character-select');
      assert.equal(snap1!.gameState!.scenarioTitle, '午夜岭南录像厅');
      assert.equal(snap1!.gameState!.ironRules.length, 3);
      assert.equal('scenarioSkeleton' in snap1!.gameState!, false);
      assert.equal(snap1!.gameState!.revealedTruth, undefined);

      // 4. 删除自定义副本
      const delRes = await fetch(
        `${app.baseUrl}/api/infinite-script/scenarios/${encodeURIComponent(genBody.scenario.id)}`,
        { method: 'DELETE', headers: { cookie: adminCookie } }
      );
      assert.equal(delRes.status, 200);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
