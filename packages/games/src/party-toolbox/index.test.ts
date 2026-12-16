import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  partyToolboxModule,
  partyToolboxConfigSchema,
  syncToolboxWheelPlayers,
  type PartyToolboxAction
} from './index.js';
import { tallyAnonymousVotes } from '../shared/anonymousVote.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false }
];

describe('partyToolboxModule', () => {
  it('移除转分一方时不允许只撤销一半，同步成员后可完整撤销', () => {
    const host = { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1000 };
    let state = partyToolboxModule.createInitialState({
      players: PLAYERS,
      config: { ...partyToolboxModule.defaultConfig, initialScore: 100 },
      now: 0
    });
    state = partyToolboxModule.reduce(
      state,
      {
        type: 'transfer-score',
        payload: { fromEntryId: 'p-p1', toEntryId: 'p-p2', amount: 20 }
      },
      host
    ).state;
    state = partyToolboxModule.reduce(
      state,
      { type: 'remove-score-entry', payload: { entryId: 'p-p2' } },
      host
    ).state;
    expect(partyToolboxModule.reduce(state, { type: 'undo-score' }, host).state).toBe(state);
    state = partyToolboxModule.reduce(state, { type: 'sync-room-players' }, host).state;
    expect(state.scoreEntries.map((entry) => entry.score)).toEqual([80, 120]);
    state = partyToolboxModule.reduce(state, { type: 'undo-score' }, host).state;
    expect(state.scoreEntries.map((entry) => entry.score)).toEqual([100, 100]);
    expect(state.scoreTransactions).toEqual([]);
  });

  it('拒绝布尔值隐式转换为分数并正确执行原子转分与撤销', () => {
    let state = partyToolboxModule.createInitialState({
      players: PLAYERS,
      config: partyToolboxModule.defaultConfig,
      now: 1000
    });

    const badRes = partyToolboxModule.reduce(
      state,
      { type: 'adjust-score', payload: { entryId: 'p-p1', delta: true } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    );
    expect(badRes.state.scoreEntries.find((e) => e.entryId === 'p-p1')?.score).toBe(0);

    state = partyToolboxModule.reduce(
      state,
      { type: 'transfer-score', payload: { fromEntryId: 'p-p1', toEntryId: 'p-p2', amount: 5 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1200 }
    ).state;
    expect(state.scoreEntries.find((e) => e.entryId === 'p-p1')?.score).toBe(-5);
    expect(state.scoreEntries.find((e) => e.entryId === 'p-p2')?.score).toBe(5);
  });
});

describe('工具箱转盘', () => {
  const start = (players = PLAYERS) =>
    partyToolboxModule.createInitialState({
      players,
      config: partyToolboxModule.defaultConfig,
      now: 100
    });
  const host = { players: PLAYERS, now: 110, isAdmin: true, playerId: 'p1' };
  it('旧配置保留普通随机，切换规则暂停并恢复当圈，改名和旧请求不重抽', () => {
    expect(partyToolboxConfigSchema.parse({}).wheelRule).toBe('random');
    let state = start();
    expect(state.wheelRule).toBe('cycle');
    const spin = { type: 'spin-wheel', payload: { targetIndex: 0 } } as const;
    state = partyToolboxModule.reduce(state, spin, host).state;
    expect(
      partyToolboxModule.reduce(state, { type: 'spin-wheel', payload: { revision: 100 } }, host)
        .state
    ).toBe(state);
    expect(partyToolboxModule.reduce(state, spin, host).state).toBe(state);
    state = partyToolboxModule.reduce(
      state,
      { type: 'set-wheel-rule', payload: { rule: 'random' } },
      host
    ).state;
    state = partyToolboxModule.reduce(state, spin, host).state;
    expect(state.wheelSpinSeq).toBe(2);
    state = partyToolboxModule.reduce(
      state,
      { type: 'set-wheel-rule', payload: { rule: 'cycle' } },
      host
    ).state;
    state = partyToolboxModule.reduce(
      state,
      { type: 'spin-wheel' },
      { ...host, players: PLAYERS.map((p) => ({ ...p, name: '同名' })) }
    ).state;
    expect(state.wheelLastResult).toMatchObject({ playerId: 'p2', targetIndex: 1, label: '同名' });
    expect(state.drawnPlayerIds).toEqual([]);
    expect(partyToolboxModule.reduce(state, spin, host).state.drawnPlayerIds).toEqual(['p1']);
  });
  it('自定义盘编辑期间进出房会同步席位，只有转盘操作使旧编辑失效', () => {
    const custom = partyToolboxModule.reduce(
      start(),
      { type: 'set-wheel-mode', payload: { mode: 'custom' } },
      host
    ).state;
    const extra = { ...PLAYERS[1]!, id: 'p3' };
    const joined = syncToolboxWheelPlayers(custom, [...PLAYERS, extra]);
    expect(joined.wheelPlayerIds).toEqual(['p1', 'p2', 'p3']);
    expect(joined.wheelRevision).toBe(custom.wheelRevision);
    const revision = custom.wheelRevision;
    const items = ['同名', '同名', '新项'];
    const result = partyToolboxModule.reduce(
      joined,
      { type: 'set-custom-wheel-items', payload: { items, revision } },
      { ...host, players: [PLAYERS[0]!, extra] }
    );
    expect(result.toast?.level).toBe('success');
    expect(result.state.wheelPlayerIds).toEqual(['p1', 'p3']);
    expect(result.state.customWheelItems).toEqual(items);
    const mine = partyToolboxModule.projectState(result.state, host.playerId);
    const other = partyToolboxModule.projectState(result.state, extra.id);
    expect(mine.customItemsEditedByMe).toBe(true);
    expect(other.customItemsEditedByMe).toBe(false);
    expect(other).not.toHaveProperty('lastCustomEditorId');
    const conflict = partyToolboxModule.reduce(
      result.state,
      { type: 'set-custom-wheel-items', payload: { items: ['旧', '请求'], revision } },
      { ...host, players: [PLAYERS[0]!, extra] }
    );
    expect(conflict.state).toBe(result.state);
    expect(conflict.toast).toMatchObject({
      level: 'warn',
      message: expect.stringContaining('已更新')
    });
  });
  it('成员盘席位变化后拒绝旧版本抽选，避免索引指向其他玩家', () => {
    const initial = start();
    const result = partyToolboxModule.reduce(
      initial,
      { type: 'spin-wheel', payload: { revision: initial.wheelRevision, targetIndex: 0 } },
      { ...host, players: [...PLAYERS].reverse() }
    );
    expect(result.state.wheelPlayerIds).toEqual(['p2', 'p1']);
    expect(result.state.wheelSpinSeq).toBe(0);
    expect(result.toast?.level).toBe('warn');
  });
  it('单人不能抽成员，16 人整圈保留完整盘面和累计次数', () => {
    const solo = { ...host, players: PLAYERS.slice(0, 1) };
    const single = partyToolboxModule.reduce(
      start(solo.players),
      { type: 'set-wheel-mode', payload: { mode: 'players' } },
      solo
    ).state;
    expect(
      partyToolboxModule.reduce(single, { type: 'spin-wheel' }, solo).toast?.message
    ).toContain('不足');
    const players = Array.from({ length: 16 }, (_, i) => ({ ...PLAYERS[0]!, id: String(i) }));
    let state = start(players);
    const seen = new Set<string>();
    for (let i = 0; i < 16; i++) {
      state = partyToolboxModule.reduce(state, { type: 'spin-wheel' }, { ...host, players }).state;
      seen.add(state.wheelLastResult!.playerId!);
      expect(state.wheelLastResult?.itemsSnapshot).toHaveLength(16);
    }
    expect(seen.size).toBe(16);
    expect(state.wheelHistory).toHaveLength(15);
    expect(state.drawnPlayerIds).toEqual([]);
    expect(partyToolboxModule.extractRecordSummary?.(state, players)?.result).toMatchObject({
      wheelCount: 16
    });
  });
  it('同名按位置抽取，编辑只重置自定义圈，手动重置保留历史及可撤销积分', () => {
    let state = start();
    function act(action: PartyToolboxAction) {
      state = partyToolboxModule.reduce(state, action, host).state;
    }
    act({ type: 'adjust-score', payload: { entryId: 'p-p1', delta: 7 } });
    act({ type: 'spin-wheel', payload: { targetIndex: 0 } });
    act({ type: 'set-wheel-mode', payload: { mode: 'custom' } });
    const items = ['同名', '同名'];
    act({ type: 'set-custom-wheel-items', payload: { items } });
    act({ type: 'spin-wheel', payload: { targetIndex: 1 } });
    act({ type: 'set-custom-wheel-items', payload: { items } });
    expect(state.drawnCustomIndices).toEqual([1]);
    act({ type: 'spin-wheel' });
    expect(state.wheelLastResult?.targetIndex).toBe(0);
    expect(state.drawnCustomIndices).toEqual([]);
    act({ type: 'spin-wheel' });
    act({ type: 'set-custom-wheel-items', payload: { items: ['新', '同名'] } });
    expect(state.drawnCustomIndices).toEqual([]);
    act({ type: 'spin-wheel', payload: { targetIndex: 1 } });
    act({ type: 'set-wheel-mode', payload: { mode: 'players' } });
    expect(state.drawnPlayerIds).toEqual(['p1']);
    const before = state;
    act({ type: 'reset-wheel' });
    expect(state.drawnPlayerIds).toEqual([]);
    expect(state.drawnCustomIndices).toEqual([1]);
    expect(state.wheelHistory).toBe(before.wheelHistory);
    expect(state.scoreTransactions).toBe(before.scoreTransactions);
    expect(state.scoreEntries).toBe(before.scoreEntries);
    act({ type: 'undo-score' });
    expect(state.scoreEntries[0]?.score).toBe(0);
  });
});

describe('D01 全员匿名投票', () => {
  const THREE: GamePlayerSeed[] = [
    { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
    { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
    { id: 'p3', name: '丙', avatar: '🦁', isAdmin: false }
  ];
  const FOUR: GamePlayerSeed[] = [...THREE, { id: 'p4', name: '丁', avatar: '🐯', isAdmin: false }];

  it('不足 3 人拒绝开票，满 3 人开票冻结席位并隔离新加入者', () => {
    const s2 = partyToolboxModule.createInitialState({
      players: PLAYERS,
      config: partyToolboxModule.defaultConfig,
      now: 100
    });
    const denied = partyToolboxModule.reduce(
      s2,
      { type: 'start-vote', payload: { question: '谁最会藏私房钱' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 110 }
    );
    expect(denied.state.vote).toBeNull();
    expect(denied.toast?.level).toBe('warn');

    let s3 = partyToolboxModule.createInitialState({
      players: THREE,
      config: { ...partyToolboxModule.defaultConfig, allowAllEditScore: false },
      now: 100
    });
    s3 = partyToolboxModule.reduce(
      s3,
      { type: 'start-vote', payload: { question: '谁最会藏私房钱' } },
      { playerId: 'p1', isAdmin: true, players: THREE, now: 110 }
    ).state;
    expect(s3.vote?.status).toBe('voting');
    expect(s3.vote?.eligibleSeats.map((x) => x.id)).toEqual(['p1', 'p2', 'p3']);

    // 新加入的 p4 不能参与本轮投票
    const p4Vote = partyToolboxModule.reduce(
      s3,
      { type: 'cast-vote', payload: { voteId: s3.vote!.voteId, targetPlayerId: 'p1' } },
      { playerId: 'p4', isAdmin: false, players: FOUR, now: 120 }
    );
    expect(p4Vote.toast?.level).toBe('warn');
    expect(partyToolboxModule.projectState(s3, 'p4').vote?.canVote).toBe(false);

    // 即使 allowAllEditScore: false，普通玩家 p2 依然可以投票、改票、撤回
    const selfDenied = partyToolboxModule.reduce(
      s3,
      { type: 'cast-vote', payload: { voteId: s3.vote!.voteId, targetPlayerId: 'p2' } },
      { playerId: 'p2', isAdmin: false, players: FOUR, now: 125 }
    );
    expect(selfDenied.toast?.level).toBe('warn');

    s3 = partyToolboxModule.reduce(
      s3,
      { type: 'cast-vote', payload: { voteId: s3.vote!.voteId, targetPlayerId: 'p1' } },
      { playerId: 'p2', isAdmin: false, players: FOUR, now: 130 }
    ).state;
    expect(partyToolboxModule.projectState(s3, 'p2').vote?.myVote).toBe('p1');
    // 隐私裁剪：p1 看不到 p2 的投票，也看不到 votes 映射
    const p1Proj = partyToolboxModule.projectState(s3, 'p1');
    expect(p1Proj.vote?.myVote).toBeNull();
    expect(p1Proj.vote?.votedCount).toBe(1);
    expect('votes' in (p1Proj.vote ?? {})).toBe(false);

    // 改票与撤回
    s3 = partyToolboxModule.reduce(
      s3,
      { type: 'cast-vote', payload: { voteId: s3.vote!.voteId, targetPlayerId: 'p3' } },
      { playerId: 'p2', isAdmin: false, players: FOUR, now: 135 }
    ).state;
    expect(partyToolboxModule.projectState(s3, 'p2').vote?.myVote).toBe('p3');
    s3 = partyToolboxModule.reduce(
      s3,
      { type: 'retract-vote', payload: { voteId: s3.vote!.voteId } },
      { playerId: 'p2', isAdmin: false, players: FOUR, now: 140 }
    ).state;
    expect(partyToolboxModule.projectState(s3, 'p2').vote?.votedCount).toBe(0);
  });

  it('覆盖平票、全弃票、提前收票与战报脱敏', () => {
    let state = partyToolboxModule.createInitialState({
      players: THREE,
      config: partyToolboxModule.defaultConfig,
      now: 100
    });
    // 全弃票
    state = partyToolboxModule.reduce(
      state,
      { type: 'start-vote', payload: { question: '谁最爱说回家却又转场' } },
      { playerId: 'p1', isAdmin: true, players: THREE, now: 110 }
    ).state;
    state = partyToolboxModule.reduce(
      state,
      { type: 'finish-vote', payload: { voteId: state.vote!.voteId } },
      { playerId: 'p1', isAdmin: true, players: THREE, now: 120 }
    ).state;
    expect(state.vote?.status).toBe('revealed');
    expect(state.vote?.result?.isAllAbstain).toBe(true);
    expect(state.vote?.result?.abstainCount).toBe(3);
    expect(state.vote?.result?.winners).toEqual([]);

    // 平票（p1 投 p2，p2 投 p3，p3 投 p1 -> 三方并列 1 票）
    state = partyToolboxModule.reduce(
      state,
      { type: 'start-vote', payload: { question: '谁最容易酒后吹牛' } },
      { playerId: 'p1', isAdmin: true, players: THREE, now: 200 }
    ).state;
    const vid = state.vote!.voteId;
    state = partyToolboxModule.reduce(
      state,
      { type: 'cast-vote', payload: { voteId: vid, targetPlayerId: 'p2' } },
      { playerId: 'p1', isAdmin: true, players: THREE, now: 210 }
    ).state;
    state = partyToolboxModule.reduce(
      state,
      { type: 'cast-vote', payload: { voteId: vid, targetPlayerId: 'p3' } },
      { playerId: 'p2', isAdmin: false, players: THREE, now: 220 }
    ).state;
    state = partyToolboxModule.reduce(
      state,
      { type: 'cast-vote', payload: { voteId: vid, targetPlayerId: 'p1' } },
      { playerId: 'p3', isAdmin: false, players: THREE, now: 230 }
    ).state;
    expect(state.vote?.status).toBe('revealed');
    expect(state.vote?.result?.isTie).toBe(true);
    expect(state.vote?.result?.winners).toHaveLength(3);
    expect(state.vote?.result?.abstainCount).toBe(0);

    // 战报与历史不包含任何个人票向
    const summary = partyToolboxModule.extractRecordSummary?.(state, THREE);
    expect(summary).not.toBeNull();
    expect(JSON.stringify(summary)).not.toContain('"votes":{');

    // 独立计票纯函数校验：c 投自己被忽略，a→b 与 b→c 并列 1 票
    const tally = tallyAnonymousVotes(['a', 'b', 'c'], { a: 'b', b: 'c', c: 'c' }, false);
    expect(tally.winnerIds).toEqual(['b', 'c']);
    expect(tally.isTie).toBe(true);
    expect(tally.abstainCount).toBe(1);
  });
});

describe('D03 双重转盘与饭局定时事件', () => {
  const THREE: GamePlayerSeed[] = [
    { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
    { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
    { id: 'p3', name: '丙', avatar: '🦁', isAdmin: false }
  ];

  it('双重转盘：锁定人选防连点重选、换任务保留被抽人、目标离场单独标记且与惩罚防重独立', () => {
    let state = partyToolboxModule.createInitialState({
      players: THREE,
      config: partyToolboxModule.defaultConfig,
      now: 100
    });
    const ctx = { playerId: 'p1', isAdmin: true, players: THREE, now: 110 };

    // 1. 第一段锁人
    state = partyToolboxModule.reduce(
      state,
      { type: 'dual-spin-player', payload: { targetPlayerId: 'p2' } },
      ctx
    ).state;
    expect(state.dualWheel?.stage).toBe('player-locked');
    expect(state.dualWheel?.targetPlayerId).toBe('p2');
    expect(state.drawnPlayerIds).toEqual(['p2']);

    // 重复点击第一段不重新选人
    const dupSpin = partyToolboxModule.reduce(
      state,
      { type: 'dual-spin-player', payload: { targetPlayerId: 'p3' } },
      ctx
    );
    expect(dupSpin.state).toBe(state);

    // 2. 第二段从 D02 抽任务并换任务（保留 p2）
    state = partyToolboxModule.reduce(
      state,
      { type: 'dual-draw-task', payload: { roundId: state.dualWheel!.roundId } },
      { ...ctx, now: 120 }
    ).state;
    expect(state.dualWheel?.stage).toBe('task-drawn');
    const firstTaskId = state.dualWheel?.task?.itemId;
    expect(firstTaskId).toBeTruthy();

    state = partyToolboxModule.reduce(
      state,
      { type: 'dual-reroll-task', payload: { roundId: state.dualWheel!.roundId } },
      { ...ctx, now: 130 }
    ).state;
    expect(state.dualWheel?.targetPlayerId).toBe('p2');
    expect(state.dualWheel?.task?.itemId).not.toBe(firstTaskId);
    expect(state.usedPenaltyIds.length).toBeGreaterThanOrEqual(2);

    // 3. 目标离场：标记 targetLeft=true，拒绝换任务，允许取消整轮
    const withoutP2 = [THREE[0]!, THREE[2]!];
    const afterLeave = syncToolboxWheelPlayers(state, withoutP2);
    expect(afterLeave.dualWheel?.targetLeft).toBe(true);
    const blocked = partyToolboxModule.reduce(
      afterLeave,
      { type: 'dual-reroll-task', payload: { roundId: afterLeave.dualWheel!.roundId } },
      { playerId: 'p1', isAdmin: true, players: withoutP2, now: 140 }
    );
    expect(blocked.toast?.level).toBe('warn');
    const cancelled = partyToolboxModule.reduce(
      afterLeave,
      { type: 'dual-cancel', payload: { roundId: afterLeave.dualWheel!.roundId } },
      { playerId: 'p1', isAdmin: true, players: withoutP2, now: 150 }
    ).state;
    expect(cancelled.dualWheel).toBeNull();
  });

  it('饭局定时事件：不叠加、暂停恢复精准保留剩余时间、拒绝过期回调', () => {
    let state = partyToolboxModule.createInitialState({
      players: THREE,
      config: partyToolboxModule.defaultConfig,
      now: 1000
    });
    const host = (now: number) => ({ playerId: 'p1', isAdmin: true, players: THREE, now });

    // 开启 60 秒定时间隔
    state = partyToolboxModule.reduce(
      state,
      { type: 'event-start', payload: { intervalSec: 60 } },
      host(1000)
    ).state;
    expect(state.dinnerEvent.status).toBe('waiting');
    expect(state.dinnerEvent.nextTriggerAt).toBe(61_000);

    // 过期 trigger-event 回调被忽略
    const staleTrigger = partyToolboxModule.reduce(
      state,
      { type: 'trigger-event', payload: { nextTriggerAt: 99_999 } },
      host(61_000)
    );
    expect(staleTrigger.state).toBe(state);

    // 正常触发进入 active
    state = partyToolboxModule.reduce(
      state,
      { type: 'trigger-event', payload: { nextTriggerAt: 61_000 } },
      host(61_000)
    ).state;
    expect(state.dinnerEvent.status).toBe('active');
    const activeEvt = state.dinnerEvent.activeEvent!;
    expect(activeEvt.endsAt).toBe(61_000 + activeEvt.durationSec * 1000);

    // 进行中再次 event-start 不叠加新卡
    const noStack = partyToolboxModule.reduce(
      state,
      { type: 'event-start', payload: { intervalSec: 120, triggerNow: true } },
      host(70_000)
    ).state;
    expect(noStack.dinnerEvent.activeEvent?.eventId).toBe(activeEvt.eventId);

    // 暂停后保留剩余毫秒数，恢复后精确还原截止时间
    const paused = partyToolboxModule.reduce(state, { type: 'event-pause' }, host(81_000)).state;
    expect(paused.dinnerEvent.status).toBe('paused');
    const expectedRem = activeEvt.endsAt! - 81_000;
    expect(paused.dinnerEvent.activeEvent?.remainingActiveMs).toBe(expectedRem);
    expect(paused.dinnerEvent.activeEvent?.endsAt).toBeNull();

    const resumed = partyToolboxModule.reduce(
      paused,
      { type: 'event-resume' },
      host(100_000)
    ).state;
    expect(resumed.dinnerEvent.status).toBe('active');
    expect(resumed.dinnerEvent.activeEvent?.endsAt).toBe(100_000 + expectedRem);

    // 手动完成回到 waiting 并排程下一次
    const done = partyToolboxModule.reduce(
      resumed,
      { type: 'event-complete', payload: { eventId: activeEvt.eventId } },
      host(105_000)
    ).state;
    expect(done.dinnerEvent.status).toBe('waiting');
    expect(done.dinnerEvent.activeEvent).toBeNull();
    expect(done.dinnerEvent.nextTriggerAt).toBe(105_000 + 60_000);
    expect(done.dinnerEvent.history).toHaveLength(1);
  });
});
