import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GamePlayerSeed, JoinRoomSuccess, RoomPublicSnapshot } from '@xigames/shared';
import {
  buildOnuwDeck,
  evaluateOnuwResult,
  oneNightWerewolfModule,
  type OneNightWerewolfClientState,
  type OneNightWerewolfConfig,
  type OneNightWerewolfServerState,
  type OnuwRole
} from '@xigames/games';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor } from './test-helpers.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `玩家${idx + 1}`,
    avatar: '🦊',
    isAdmin: idx === 0
  }));
}

function defaultCfg(overrides?: Partial<OneNightWerewolfConfig>): OneNightWerewolfConfig {
  return {
    ...oneNightWerewolfModule.defaultConfig,
    ...overrides
  };
}

function advanceThroughAllNightSteps(
  initialState: OneNightWerewolfServerState,
  players: GamePlayerSeed[],
  perStepHook?: (
    stepRole: string,
    state: OneNightWerewolfServerState
  ) => OneNightWerewolfServerState
): OneNightWerewolfServerState {
  let state = initialState;
  let now = 2000;
  let guard = 0;
  while (state.stage === 'night' && guard < 20) {
    guard += 1;
    const stepRole = state.nightSteps[state.nightStepIndex];
    if (stepRole && perStepHook) {
      state = perStepHook(stepRole, state);
    }
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'advance-night-step', payload: { expectedStepIndex: state.nightStepIndex } },
      { playerId: 'p1', isAdmin: true, players, now: (now += 1000) }
    ).state;
  }
  return state;
}

describe('《一夜终极狼人杀》纯函数规则与状态机边界', () => {
  it('buildOnuwDeck 按 3-8 人精准配出 N+3 张牌且含必选皮匠/猎人替换逻辑', () => {
    for (let n = 3; n <= 8; n += 1) {
      const deckClassic = buildOnuwDeck(n, defaultCfg({ preset: 'classic' }));
      assert.equal(deckClassic.length, n + 3);

      const deckMindgame = buildOnuwDeck(n, defaultCfg({ preset: 'mindgame' }));
      assert.equal(deckMindgame.length, n + 3);
      if (n >= 6) {
        assert.equal(deckMindgame.filter((r) => r === 'mason').length, 2);
      }

      const withSpecials = buildOnuwDeck(
        n,
        defaultCfg({ preset: 'classic', includeTanner: true, includeHunter: true })
      );
      assert.equal(withSpecials.length, n + 3);
      assert.ok(withSpecials.includes('tanner'));
      assert.ok(withSpecials.includes('hunter'));
    }
  });

  it('双狼互认、爪牙视野、守夜人互认、预言家查双底牌、强盗换牌后失眠者仍按初始身份醒来', () => {
    const players = makePlayers(6);
    const seed = {
      playerRoles: {
        p1: 'werewolf' as OnuwRole,
        p2: 'werewolf' as OnuwRole,
        p3: 'minion' as OnuwRole,
        p4: 'mason' as OnuwRole,
        p5: 'robber' as OnuwRole,
        p6: 'insomniac' as OnuwRole
      },
      centerRoles: ['mason', 'seer', 'villager'] as [OnuwRole, OnuwRole, OnuwRole]
    };

    let state = oneNightWerewolfModule.createInitialState({
      players,
      config: defaultCfg(),
      now: 1000,
      seed
    });

    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'start-night' },
      { playerId: 'p1', isAdmin: true, players, now: 1500 }
    ).state;
    assert.equal(state.stage, 'night');

    // 验证全夜流程：强盗 p5 偷换失眠者 p6
    state = advanceThroughAllNightSteps(state, players, (stepRole, cur) => {
      if (stepRole === 'robber') {
        const res = oneNightWerewolfModule.reduce(
          cur,
          { type: 'night-action', payload: { kind: 'robber-swap', targetPlayerId: 'p6' } },
          { playerId: 'p5', isAdmin: false, players, now: 5000 }
        );
        return res.state;
      }
      return cur;
    });

    assert.equal(state.stage, 'discussion');
    // p1 与 p2 互认
    assert.ok(state.privateInsights.p1?.some((i) => i.detail.includes('玩家2')));
    assert.ok(state.privateInsights.p2?.some((i) => i.detail.includes('玩家1')));
    // p3 爪牙得知 p1、p2 是狼人
    assert.ok(
      state.privateInsights.p3?.some(
        (i) => i.detail.includes('玩家1') && i.detail.includes('玩家2')
      )
    );
    // p4 单守夜人得知另一张在中央底牌
    assert.ok(state.privateInsights.p4?.some((i) => i.detail.includes('中央底牌')));
    // p5 强盗换成失眠者
    assert.equal(state.currentRoles.p5, 'insomniac');
    assert.ok(state.privateInsights.p5?.some((i) => i.detail.includes('失眠者')));
    // p6（初始失眠者）依然醒来并得知自己被换成了强盗
    assert.equal(state.currentRoles.p6, 'robber');
    assert.ok(state.privateInsights.p6?.some((i) => i.detail.includes('强盗')));
  });

  it('独狼看底牌、预言家查玩家/双底牌、捣蛋鬼互换、酒鬼手动与超时自动盲换', () => {
    const players = makePlayers(5);
    const seed = {
      playerRoles: {
        p1: 'werewolf' as OnuwRole,
        p2: 'seer' as OnuwRole,
        p3: 'troublemaker' as OnuwRole,
        p4: 'drunk' as OnuwRole,
        p5: 'villager' as OnuwRole
      },
      centerRoles: ['werewolf', 'hunter', 'tanner'] as [OnuwRole, OnuwRole, OnuwRole]
    };

    let state = oneNightWerewolfModule.createInitialState({
      players,
      config: defaultCfg({ loneWolfPeek: true }),
      now: 1000,
      seed
    });
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'start-night' },
      { playerId: 'p1', isAdmin: true, players, now: 1200 }
    ).state;

    // 测试捣蛋鬼互换 p1 与 p5，预言家查中央底牌 0 与 2，独狼看中央底牌 1，酒鬼不手动操作由超时自动盲换
    state = advanceThroughAllNightSteps(state, players, (stepRole, cur) => {
      if (stepRole === 'werewolf') {
        const projWolf = oneNightWerewolfModule.projectState(cur, 'p1');
        assert.equal(projWolf.nightProgress.canUseLoneWolfPeek, true);
        return oneNightWerewolfModule.reduce(
          cur,
          { type: 'night-action', payload: { kind: 'werewolf-peek-center', centerIndex: 1 } },
          { playerId: 'p1', isAdmin: false, players, now: 2000 }
        ).state;
      }
      if (stepRole === 'seer') {
        return oneNightWerewolfModule.reduce(
          cur,
          { type: 'night-action', payload: { kind: 'seer-peek-center', centerIndices: [0, 2] } },
          { playerId: 'p2', isAdmin: false, players, now: 3000 }
        ).state;
      }
      if (stepRole === 'troublemaker') {
        return oneNightWerewolfModule.reduce(
          cur,
          {
            type: 'night-action',
            payload: { kind: 'troublemaker-swap', targetPlayerIds: ['p1', 'p5'] }
          },
          { playerId: 'p3', isAdmin: false, players, now: 4000 }
        ).state;
      }
      return cur;
    });

    assert.equal(state.stage, 'discussion');
    assert.ok(state.privateInsights.p1?.some((i) => i.detail.includes('猎人')));
    assert.ok(
      state.privateInsights.p2?.some((i) => i.detail.includes('狼人') && i.detail.includes('皮匠'))
    );
    // 捣蛋鬼把 p1(狼人) 与 p5(村民) 互换
    assert.equal(state.currentRoles.p1, 'villager');
    assert.equal(state.currentRoles.p5, 'werewolf');
    // 酒鬼 p4 未手动操作，自动和中央底牌之一交换
    assert.notEqual(state.currentRoles.p4, 'drunk');
    assert.ok(state.currentCenterRoles.includes('drunk'));
    assert.ok(state.privateInsights.p4?.some((i) => i.title.includes('自动完成')));
  });

  it('胜负结算：全员 1 票平安、皮匠独赢、皮匠+狼同死双赢、无狼局爪牙胜负、猎人连带处决', () => {
    const players = makePlayers(4);

    // 1) 全员各得 1 票 -> 无人出局，狼在场则狼赢
    const allTie = evaluateOnuwResult({
      players,
      currentRoles: { p1: 'werewolf', p2: 'seer', p3: 'robber', p4: 'villager' },
      votes: { p1: 'p2', p2: 'p3', p3: 'p4', p4: 'p1' }
    });
    assert.deepEqual(allTie.eliminatedPlayerIds, []);
    assert.deepEqual(allTie.winningTeams, ['werewolf']);

    // 2) 皮匠出局且无狼人出局 -> 仅皮匠获胜
    const tannerSolo = evaluateOnuwResult({
      players,
      currentRoles: { p1: 'werewolf', p2: 'tanner', p3: 'seer', p4: 'villager' },
      votes: { p1: 'p2', p2: 'p1', p3: 'p2', p4: 'p2' }
    });
    assert.deepEqual(tannerSolo.eliminatedPlayerIds, ['p2']);
    assert.deepEqual(tannerSolo.winningTeams, ['tanner']);
    assert.deepEqual(tannerSolo.winnerPlayerIds, ['p2']);

    // 3) 猎人被投出局连带狼人，且若皮匠也并列最高票 -> 好人与皮匠共赢
    const hunterCollateral = evaluateOnuwResult({
      players,
      currentRoles: { p1: 'hunter', p2: 'werewolf', p3: 'tanner', p4: 'villager' },
      votes: { p1: 'p2', p2: 'p1', p3: 'p1', p4: 'p3' }
    });
    assert.deepEqual(hunterCollateral.eliminatedPlayerIds, ['p1', 'p2']);
    assert.deepEqual(hunterCollateral.hunterCollateralIds, ['p2']);
    assert.deepEqual(hunterCollateral.winningTeams, ['village']);

    const tannerAndWolf = evaluateOnuwResult({
      players,
      currentRoles: { p1: 'tanner', p2: 'werewolf', p3: 'seer', p4: 'villager' },
      votes: { p1: 'p2', p2: 'p1', p3: 'p1', p4: 'p2' }
    });
    assert.deepEqual(tannerAndWolf.winningTeams, ['village', 'tanner']);
    assert.deepEqual(tannerAndWolf.winnerPlayerIds, ['p1', 'p3', 'p4']);

    // 4) 无狼局：有爪牙，好人错杀村民 -> 爪牙（狼人阵营）获胜
    const minionWin = evaluateOnuwResult({
      players,
      currentRoles: { p1: 'minion', p2: 'villager', p3: 'seer', p4: 'robber' },
      votes: { p1: 'p2', p2: 'p3', p3: 'p2', p4: 'p2' }
    });
    assert.deepEqual(minionWin.winningTeams, ['werewolf']);
    assert.deepEqual(minionWin.winnerPlayerIds, ['p1']);

    // 5) 无狼局：有爪牙，投死爪牙 -> 好人获胜
    const minionDied = evaluateOnuwResult({
      players,
      currentRoles: { p1: 'minion', p2: 'villager', p3: 'seer', p4: 'robber' },
      votes: { p1: 'p2', p2: 'p1', p3: 'p1', p4: 'p1' }
    });
    assert.deepEqual(minionDied.winningTeams, ['village']);
  });

  it('C06：白天身份宣称与改口顺序、投票冻结、强盗+捣蛋鬼+酒鬼连续换牌后的逐步夜晚回放逐席一致', () => {
    const players = makePlayers(5);
    let state = oneNightWerewolfModule.createInitialState({
      players,
      config: { ...defaultCfg(), enableAiRecap: false },
      now: 1000,
      seed: {
        playerRoles: {
          p1: 'robber',
          p2: 'troublemaker',
          p3: 'drunk',
          p4: 'insomniac',
          p5: 'villager'
        },
        centerRoles: ['werewolf', 'seer', 'villager']
      }
    });

    // 入夜并按序执行强盗换 p5、捣蛋鬼换 p1/p4、酒鬼换中央底牌 0、失眠者醒来
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'start-night' },
      { playerId: 'p1', isAdmin: true, players, now: 1100 }
    ).state;

    let stepGuard = 0;
    while (state.stage === 'night' && stepGuard < 20) {
      stepGuard += 1;
      const stepRole = state.nightSteps[state.nightStepIndex];
      if (stepRole === 'robber') {
        state = oneNightWerewolfModule.reduce(
          state,
          { type: 'night-action', payload: { kind: 'robber-swap', targetPlayerId: 'p5' } },
          { playerId: 'p1', isAdmin: true, players, now: 1200 + stepGuard * 100 }
        ).state;
      } else if (stepRole === 'troublemaker') {
        state = oneNightWerewolfModule.reduce(
          state,
          {
            type: 'night-action',
            payload: { kind: 'troublemaker-swap', targetPlayerIds: ['p1', 'p4'] }
          },
          { playerId: 'p2', isAdmin: false, players, now: 1200 + stepGuard * 100 }
        ).state;
      } else if (stepRole === 'drunk') {
        state = oneNightWerewolfModule.reduce(
          state,
          { type: 'night-action', payload: { kind: 'drunk-swap-center', centerIndex: 0 } },
          { playerId: 'p3', isAdmin: false, players, now: 1200 + stepGuard * 100 }
        ).state;
      }
      state = oneNightWerewolfModule.reduce(
        state,
        { type: 'advance-night-step', payload: { expectedStepIndex: state.nightStepIndex } },
        { playerId: 'p1', isAdmin: true, players, now: 1250 + stepGuard * 100 }
      ).state;
    }

    assert.equal(state.stage, 'discussion');
    const discussionDeadline = state.discussionEndsAt;

    // 两人宣称同一角色（seer）、一人先拒绝再改口为 villager；不改变身份、准备状态与倒计时
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'submit-claim', payload: { claim: 'seer' } },
      { playerId: 'p1', isAdmin: true, players, now: 5000 }
    ).state;
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'submit-claim', payload: { claim: 'seer' } },
      { playerId: 'p2', isAdmin: false, players, now: 5100 }
    ).state;
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'submit-claim', payload: { claim: 'refuse' } },
      { playerId: 'p5', isAdmin: false, players, now: 5200 }
    ).state;
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'submit-claim', payload: { claim: 'villager' } },
      { playerId: 'p5', isAdmin: false, players, now: 5300 }
    ).state;

    assert.equal(state.discussionEndsAt, discussionDeadline);
    assert.deepEqual(state.voteReadyPlayerIds, []);
    assert.equal(state.claimHistory.length, 4);
    assert.equal(state.claimsByPlayer.p5, 'villager');

    // 单人宣称改口上限拦截（最多 10 次）
    let capState = state;
    const toggleClaims: Array<'seer' | 'villager'> = ['seer', 'villager'];
    for (let i = 0; i < 12; i += 1) {
      capState = oneNightWerewolfModule.reduce(
        capState,
        { type: 'submit-claim', payload: { claim: toggleClaims[i % 2] } },
        { playerId: 'p1', isAdmin: true, players, now: 5350 + i }
      ).state;
    }
    assert.equal(capState.claimHistory.filter((c) => c.playerId === 'p1').length, 10);

    // 结算前无他人私密轨迹
    const discProj = oneNightWerewolfModule.projectState(state, 'p5');
    assert.equal(discProj.revealedSummary, undefined);

    // 开投后冻结宣称
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'start-voting' },
      { playerId: 'p1', isAdmin: true, players, now: 5400 }
    ).state;
    const afterFreeze = oneNightWerewolfModule.reduce(
      state,
      { type: 'submit-claim', payload: { claim: 'werewolf' } },
      { playerId: 'p1', isAdmin: true, players, now: 5500 }
    ).state;
    assert.equal(afterFreeze.claimsByPlayer.p1, 'seer');
    assert.equal(afterFreeze.claimHistory.length, 4);

    // 投票结算（禁用 AI 复盘，本地回放仍完整）
    for (const p of players) {
      const target = p.id === 'p3' ? 'p1' : 'p3';
      state = oneNightWerewolfModule.reduce(
        state,
        { type: 'submit-vote', payload: { targetPlayerId: target } },
        { playerId: p.id, isAdmin: p.isAdmin, players, now: 6000 }
      ).state;
    }

    assert.equal(state.stage, 'finished');
    const finalProj = oneNightWerewolfModule.projectState(state, 'p1');
    const summary = finalProj.revealedSummary;
    assert.ok(summary);
    assert.ok(summary.nightReplay.length >= 4);
    const firstStep = summary.nightReplay[0]!;
    const lastStep = summary.nightReplay[summary.nightReplay.length - 1]!;
    assert.deepEqual(firstStep.rolesAfter, summary.initialRoles);
    assert.deepEqual(firstStep.centerRolesAfter, summary.initialCenterRoles);
    // 核对中间强盗、捣蛋鬼与酒鬼换牌每一步的逐席状态与最终结算一致
    const robberStep = summary.nightReplay.find((s) => s.stepRole === 'robber');
    assert.ok(robberStep);
    assert.equal(robberStep.rolesAfter.p1, 'villager');
    assert.equal(robberStep.rolesAfter.p5, 'robber');
    const tmStep = summary.nightReplay.find((s) => s.stepRole === 'troublemaker');
    assert.ok(tmStep);
    assert.equal(tmStep.rolesAfter.p1, 'insomniac');
    assert.equal(tmStep.rolesAfter.p4, 'villager');
    const drunkStep = summary.nightReplay.find((s) => s.stepRole === 'drunk');
    assert.ok(drunkStep);
    assert.equal(drunkStep.rolesAfter.p3, 'werewolf');
    assert.equal(drunkStep.centerRolesAfter[0], 'drunk');
    // 回放最终牌面和结算逐席、逐张中央底牌完全一致
    assert.deepEqual(lastStep.rolesAfter, summary.currentRoles);
    assert.deepEqual(lastStep.centerRolesAfter, summary.currentCenterRoles);
    assert.equal(summary.currentRoles.p3, 'werewolf');
    assert.equal(summary.currentCenterRoles[0], 'drunk');
  });
});

describe('《一夜终极狼人杀》真实服务端定时编排、视角防泄密与 AI 复盘端到端流程', () => {
  it('4 人完整对局 + 服务端自动推进夜晚步骤 + 视角防泄密 + 锁房重连 + AI 复盘与战绩入库', async () => {
    let aiRecapCalls = 0;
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
        aiRecapCalls += 1;
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: `Mock AI 夜晚复盘战报 #${aiRecapCalls}：今晚换牌暗流涌动，真假身份全盘反转！`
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
      const loginRes = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-password' })
      });
      const adminCookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      const createRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '一夜狼测试局',
          gameId: 'one-night-werewolf',
          config: {
            preset: 'classic',
            nightStepSeconds: 1,
            discussionSeconds: 120,
            loneWolfPeek: true,
            includeTanner: false,
            includeHunter: false,
            enableAiRecap: true
          },
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      assert.equal(createRes.status, 201);
      const { room } = (await createRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const s1 = await pool.connect(app.baseUrl, adminCookie);
      const s2 = await pool.connect(app.baseUrl);
      const s3 = await pool.connect(app.baseUrl);
      const s4 = await pool.connect(app.baseUrl);

      const snaps = new Map<string, RoomPublicSnapshot<OneNightWerewolfClientState>>();
      const bindSnap = (sock: typeof s1, pidHolder: { id: string }) => {
        sock.on('room:snapshot', (snap) => {
          snaps.set(pidHolder.id, snap as RoomPublicSnapshot<OneNightWerewolfClientState>);
        });
      };

      const p1 = { id: '' };
      const p2 = { id: '' };
      const p3 = { id: '' };
      const p4 = { id: '' };
      bindSnap(s1, p1);
      bindSnap(s2, p2);
      bindSnap(s3, p3);
      bindSnap(s4, p4);

      const j1 = await emitAck<JoinRoomSuccess>((ack) =>
        s1.emit('room:join', { roomId: room.roomId, name: '房主甲', avatar: '🐺' }, ack)
      );
      const j2 = await emitAck<JoinRoomSuccess>((ack) =>
        s2.emit(
          'room:join',
          { inviteCode: room.inviteCode, name: '玩家乙', avatar: '🔮', roomPassword: '123456' },
          ack
        )
      );
      const j3 = await emitAck<JoinRoomSuccess>((ack) =>
        s3.emit(
          'room:join',
          { inviteCode: room.inviteCode, name: '玩家丙', avatar: '🦝', roomPassword: '123456' },
          ack
        )
      );
      const j4 = await emitAck<JoinRoomSuccess>((ack) =>
        s4.emit(
          'room:join',
          { inviteCode: room.inviteCode, name: '玩家丁', avatar: '🍺', roomPassword: '123456' },
          ack
        )
      );

      assert.equal(j1.ok && j2.ok && j3.ok && j4.ok, true);
      if (!j1.ok || !j2.ok || !j3.ok || !j4.ok) throw new Error('入房失败');

      p1.id = j1.data.playerId;
      p2.id = j2.data.playerId;
      p3.id = j3.data.playerId;
      p4.id = j4.data.playerId;
      snaps.set(p1.id, j1.data.snapshot as RoomPublicSnapshot<OneNightWerewolfClientState>);
      snaps.set(p2.id, j2.data.snapshot as RoomPublicSnapshot<OneNightWerewolfClientState>);
      snaps.set(p3.id, j3.data.snapshot as RoomPublicSnapshot<OneNightWerewolfClientState>);
      snaps.set(p4.id, j4.data.snapshot as RoomPublicSnapshot<OneNightWerewolfClientState>);

      const seatToSock = new Map([
        [p1.id, s1],
        [p2.id, s2],
        [p3.id, s3],
        [p4.id, s4]
      ]);

      // 锁房，验证后续断线重连仍可用
      const lockRes = await emitAck((ack) => s1.emit('room:toggle-lock', { locked: true }, ack));
      assert.equal(lockRes.ok, true);

      // 开局发牌
      const startRes = await emitAck((ack) => s1.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await waitFor(() =>
        [p1.id, p2.id, p3.id, p4.id].every(
          (pid) => snaps.get(pid)?.gameState?.stage === 'role-reveal'
        )
      );

      // 视角防泄密：非结束态禁止出现 revealedSummary / 服务端内部字段
      for (const pid of [p1.id, p2.id, p3.id, p4.id]) {
        const gs = snaps.get(pid)!.gameState!;
        assert.equal(gs.revealedSummary, undefined);
        assert.equal('initialRoles' in gs, false);
        assert.equal('currentRoles' in gs, false);
        assert.equal('currentCenterRoles' in gs, false);
        assert.ok(gs.myInitialRole);
      }

      // 禁止客户端伪造内部动作
      const forgedAdvance = await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'advance-night-step', payload: { expectedStepIndex: 0 } },
          ack
        )
      );
      assert.equal(forgedAdvance.ok, false);
      if (!forgedAdvance.ok) assert.equal(forgedAdvance.code, 'FORBIDDEN_ACTION');

      const forgedRecap = await emitAck((ack) =>
        s2.emit(
          'game:action',
          { type: 'set-ai-recap', payload: { status: 'ready', text: 'fake' } },
          ack
        )
      );
      assert.equal(forgedRecap.ok, false);
      if (!forgedRecap.ok) assert.equal(forgedRecap.code, 'FORBIDDEN_ACTION');

      // 全员确认记住初始底牌，自动进入夜晚
      for (const pid of [p1.id, p2.id, p3.id, p4.id]) {
        const r = await emitAck((ack) =>
          seatToSock.get(pid)!.emit('game:action', { type: 'confirm-ready-night' }, ack)
        );
        assert.equal(r.ok, true);
      }

      await waitFor(() =>
        [p1.id, p2.id, p3.id, p4.id].every((pid) => snaps.get(pid)?.gameState?.stage === 'night')
      );

      // 尝试帮当前行动者执行一次主动行动，并校验非行动者的 isMyTurn 恒为 false
      let actedDuringNight = false;
      const tryNightAct = () => {
        if (actedDuringNight) return;
        const gsList = [p1.id, p2.id, p3.id, p4.id].map((pid) => snaps.get(pid)?.gameState);
        if (gsList.some((g) => !g || g.stage !== 'night')) return;
        const stepIdx = gsList[0]!.nightProgress.currentStepIndex;
        if (gsList.some((g) => g!.nightProgress.currentStepIndex !== stepIdx)) return;

        const stepRole = gsList[0]!.nightProgress.currentStepRole;
        const turnHolders = [p1.id, p2.id, p3.id, p4.id].filter(
          (pid) => snaps.get(pid)?.gameState?.nightProgress.isMyTurn
        );
        for (const pid of [p1.id, p2.id, p3.id, p4.id]) {
          const g = snaps.get(pid)!.gameState!;
          if (g.myInitialRole !== stepRole) {
            assert.equal(g.nightProgress.isMyTurn, false);
            assert.equal(g.nightProgress.hasActedThisStep, false);
          }
        }
        if (
          turnHolders.length > 0 &&
          (stepRole === 'seer' ||
            stepRole === 'robber' ||
            stepRole === 'troublemaker' ||
            stepRole === 'drunk')
        ) {
          const actorId = turnHolders[0]!;
          const sock = seatToSock.get(actorId)!;
          const others = [p1.id, p2.id, p3.id, p4.id].filter((x) => x !== actorId);
          actedDuringNight = true;
          if (stepRole === 'seer') {
            sock.emit(
              'game:action',
              {
                type: 'night-action',
                payload: { kind: 'seer-peek-player', targetPlayerId: others[0]! }
              },
              () => {}
            );
          } else if (stepRole === 'robber') {
            sock.emit(
              'game:action',
              {
                type: 'night-action',
                payload: { kind: 'robber-swap', targetPlayerId: others[0]! }
              },
              () => {}
            );
          } else if (stepRole === 'troublemaker') {
            sock.emit(
              'game:action',
              {
                type: 'night-action',
                payload: { kind: 'troublemaker-swap', targetPlayerIds: [others[0]!, others[1]!] }
              },
              () => {}
            );
          } else if (stepRole === 'drunk') {
            sock.emit(
              'game:action',
              { type: 'night-action', payload: { kind: 'drunk-swap-center', centerIndex: 0 } },
              () => {}
            );
          }
        }
      };

      const checkTimer = setInterval(tryNightAct, 80);
      try {
        await waitFor(
          () =>
            [p1.id, p2.id, p3.id, p4.id].every(
              (pid) => snaps.get(pid)?.gameState?.stage === 'discussion'
            ),
          {
            timeoutMs: 12_000,
            intervalMs: 50,
            message: '等待服务端定时器自动完成夜晚步骤并进入白天讨论'
          }
        );
      } finally {
        clearInterval(checkTimer);
      }

      // 锁房状态下，玩家乙断线并用 reconnectToken 重连，应能恢复座位与自己的夜晚情报
      s2.removeAllListeners();
      s2.disconnect();
      const s2Rejoined = await pool.connect(app.baseUrl);
      bindSnap(s2Rejoined, p2);
      const rejoinRes = await emitAck<JoinRoomSuccess>((ack) =>
        s2Rejoined.emit(
          'room:join',
          { roomId: room.roomId, reconnectToken: j2.data.reconnectToken },
          ack
        )
      );
      assert.equal(rejoinRes.ok, true);
      if (rejoinRes.ok) {
        assert.equal(rejoinRes.data.playerId, p2.id);
        const reGs = rejoinRes.data.snapshot.gameState as OneNightWerewolfClientState;
        assert.equal(reGs.stage, 'discussion');
        assert.equal(reGs.myInitialRole, snaps.get(p2.id)!.gameState!.myInitialRole);
      }
      seatToSock.set(p2.id, s2Rejoined);

      // 房主开启投票
      const voteStartRes = await emitAck((ack) =>
        s1.emit('game:action', { type: 'start-voting' }, ack)
      );
      assert.equal(voteStartRes.ok, true);
      await waitFor(() => snaps.get(p1.id)?.gameState?.stage === 'voting');

      // 不能投自己
      const selfVoteRes = await emitAck((ack) =>
        s1.emit('game:action', { type: 'submit-vote', payload: { targetPlayerId: p1.id } }, ack)
      );
      assert.equal(selfVoteRes.ok, true);
      assert.equal(snaps.get(p1.id)!.gameState!.myVoteTargetId, null);

      // 全员投票：p1->p2, p2->p3, p3->p2, p4->p2 (p2 获得 3 票出局)
      await emitAck((ack) =>
        s1.emit('game:action', { type: 'submit-vote', payload: { targetPlayerId: p2.id } }, ack)
      );
      await emitAck((ack) =>
        s2Rejoined.emit(
          'game:action',
          { type: 'submit-vote', payload: { targetPlayerId: p3.id } },
          ack
        )
      );
      await emitAck((ack) =>
        s3.emit('game:action', { type: 'submit-vote', payload: { targetPlayerId: p2.id } }, ack)
      );
      await emitAck((ack) =>
        s4.emit('game:action', { type: 'submit-vote', payload: { targetPlayerId: p2.id } }, ack)
      );

      // 等待结算和 AI 复盘战报完成
      await waitFor(() => {
        const sum = snaps.get(p1.id)?.gameState?.revealedSummary;
        return sum && sum.aiRecap.status === 'ready' ? sum : null;
      });

      const finalSummary = snaps.get(p1.id)!.gameState!.revealedSummary!;
      assert.ok(finalSummary.eliminatedPlayerIds.includes(p2.id));
      assert.equal(finalSummary.aiRecap.origin, 'ai');
      assert.ok(finalSummary.aiRecap.text?.includes('Mock AI 夜晚复盘战报'));
      assert.equal(aiRecapCalls, 1);

      // 校验战绩写入 SQLite 并可通过 /api/records 查询
      const recRes = await fetch(`${app.baseUrl}/api/records?gameId=one-night-werewolf`, {
        headers: { cookie: adminCookie }
      });
      assert.equal(recRes.status, 200);
      const recBody = (await recRes.json()) as {
        records: Array<{ id: string; gameId: string; playerCount: number }>;
      };
      assert.equal(recBody.records.length, 1);
      assert.equal(recBody.records[0]!.gameId, 'one-night-werewolf');
      assert.equal(recBody.records[0]!.playerCount, 4);

      // 测试 return-lobby 清理定时器后正常返回大厅
      const lobbyRes = await emitAck((ack) => s1.emit('room:return-lobby', ack));
      assert.equal(lobbyRes.ok, true);
      await waitFor(() => snaps.get(p1.id)?.phase === 'lobby');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
