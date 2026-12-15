import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  partyToolboxModule,
  partyToolboxConfigSchema,
  syncToolboxWheelPlayers,
  type PartyToolboxAction
} from './index.js';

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
