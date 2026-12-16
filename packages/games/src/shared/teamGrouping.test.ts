import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { generateTeamGrouping } from './teamGrouping.js';
import { partyToolboxModule } from '../party-toolbox/index.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `玩家${i + 1}`,
    avatar: '🦊',
    isAdmin: i === 0
  }));
}

describe('D04 快速分组与配对纯函数', () => {
  it('覆盖 5 人配对（轮空下轮优先）、7 人三队、16 人两队，每个席位恰好出现一次', () => {
    // 5 人配对
    const p5 = makePlayers(5);
    const r5a = generateTeamGrouping({ players: p5, mode: 'pairs', now: 100 });
    expect(r5a.ok).toBe(true);
    if (!r5a.ok) throw new Error('expected ok');
    expect(r5a.assignment.teams).toHaveLength(2);
    expect(r5a.assignment.teams.map((t) => t.playerIds.length)).toEqual([2, 2]);
    expect(r5a.assignment.byePlayerId).toBeTruthy();
    const seen5 = [
      ...r5a.assignment.teams.flatMap((t) => t.playerIds),
      r5a.assignment.byePlayerId!
    ];
    expect(new Set(seen5).size).toBe(5);

    // 下一轮配对：上轮轮空者优先安排，不会连续轮空
    const r5b = generateTeamGrouping({
      players: p5,
      mode: 'pairs',
      lastByePlayerId: r5a.assignment.byePlayerId,
      now: 200
    });
    expect(r5b.ok).toBe(true);
    if (!r5b.ok) throw new Error('expected ok');
    expect(r5b.assignment.byePlayerId).not.toBe(r5a.assignment.byePlayerId);

    // 7 人三队 -> 3/2/2
    const p7 = makePlayers(7);
    const r7 = generateTeamGrouping({ players: p7, mode: 'three-teams', now: 300 });
    expect(r7.ok).toBe(true);
    if (!r7.ok) throw new Error('expected ok');
    expect(r7.assignment.teams.map((t) => t.playerIds.length).sort((a, b) => b - a)).toEqual([
      3, 2, 2
    ]);
    expect(new Set(r7.assignment.teams.flatMap((t) => t.playerIds)).size).toBe(7);

    // 16 人两队 -> 8/8
    const p16 = makePlayers(16);
    const r16 = generateTeamGrouping({ players: p16, mode: 'two-teams', now: 400 });
    expect(r16.ok).toBe(true);
    if (!r16.ok) throw new Error('expected ok');
    expect(r16.assignment.teams.map((t) => t.playerIds.length)).toEqual([8, 8]);
    expect(new Set(r16.assignment.teams.flatMap((t) => t.playerIds)).size).toBe(16);
  });

  it('人数不足、同组与分组冲突、传递冲突及超容量冲突均精准指出冲突原因', () => {
    const p2 = makePlayers(2);
    const tooFew = generateTeamGrouping({ players: p2, mode: 'three-teams' });
    expect(tooFew.ok).toBe(false);

    const p4 = makePlayers(4);
    // 直接矛盾
    const direct = generateTeamGrouping({
      players: p4,
      mode: 'two-teams',
      constraints: [
        { id: 'c1', type: 'same', playerA: 'p1', playerB: 'p2' },
        { id: 'c2', type: 'apart', playerA: 'p1', playerB: 'p2' }
      ]
    });
    expect(direct.ok).toBe(false);
    if (!direct.ok) {
      expect(direct.conflictingConstraintIds).toEqual(expect.arrayContaining(['c1', 'c2']));
    }

    // 传递矛盾：p1-p2 同队，p2-p3 同队，p1-p3 分开
    const transitive = generateTeamGrouping({
      players: makePlayers(6),
      mode: 'two-teams',
      constraints: [
        { id: 'c1', type: 'same', playerA: 'p1', playerB: 'p2' },
        { id: 'c2', type: 'same', playerA: 'p2', playerB: 'p3' },
        { id: 'c3', type: 'apart', playerA: 'p1', playerB: 'p3' }
      ]
    });
    expect(transitive.ok).toBe(false);
    if (!transitive.ok) {
      expect(transitive.conflictingConstraintIds).toContain('c3');
    }

    // 4 人两队时 3 人绑定同队超单队上限（2 人）
    const capOverflow = generateTeamGrouping({
      players: p4,
      mode: 'two-teams',
      constraints: [
        { id: 'c1', type: 'same', playerA: 'p1', playerB: 'p2' },
        { id: 'c2', type: 'same', playerA: 'p2', playerB: 'p3' }
      ]
    });
    expect(capOverflow.ok).toBe(false);

    // 正常满足同队与分开约束
    const solved = generateTeamGrouping({
      players: p4,
      mode: 'two-teams',
      constraints: [
        { id: 'c1', type: 'same', playerA: 'p1', playerB: 'p2' },
        { id: 'c2', type: 'apart', playerA: 'p1', playerB: 'p3' }
      ]
    });
    expect(solved.ok).toBe(true);
    if (solved.ok) {
      const tOf = (id: string) =>
        solved.assignment.teams.findIndex((t) => t.playerIds.includes(id));
      expect(tOf('p1')).toBe(tOf('p2'));
      expect(tOf('p1')).not.toBe(tOf('p3'));
    }
  });

  it('工具箱分组预览未确认不覆盖积分板余额，确认后清空临时关系约束并支持同步积分板与手工加减分', () => {
    const p4 = makePlayers(4);
    let state = partyToolboxModule.createInitialState({
      players: p4,
      config: { ...partyToolboxModule.defaultConfig, initialScore: 100 },
      now: 100
    });
    const host = { playerId: 'p1', isAdmin: true, players: p4, now: 110 };

    // 先调整 p1 积分至 150
    state = partyToolboxModule.reduce(
      state,
      { type: 'adjust-score', payload: { entryId: 'p-p1', delta: 50 } },
      host
    ).state;

    // 添加约束并生成预览：积分板余额不受影响
    state = partyToolboxModule.reduce(
      state,
      { type: 'group-add-constraint', payload: { type: 'same', playerA: 'p1', playerB: 'p2' } },
      host
    ).state;
    state = partyToolboxModule.reduce(state, { type: 'group-preview' }, host).state;
    expect(state.grouping.preview).not.toBeNull();
    expect(state.grouping.confirmed).toBeNull();
    expect(state.scoreEntries.find((e) => e.entryId === 'p-p1')?.score).toBe(150);

    // 确认并同步到积分板：清空临时约束，生成队伍记分项且支持手工加分
    state = partyToolboxModule.reduce(
      state,
      { type: 'group-confirm', payload: { syncScoreboard: true } },
      { ...host, now: 120 }
    ).state;
    expect(state.grouping.confirmed).not.toBeNull();
    expect(state.grouping.constraints).toEqual([]);
    expect(state.scoreEntries).toHaveLength(2);
    const firstTeamEntryId = state.scoreEntries[0]!.entryId;
    state = partyToolboxModule.reduce(
      state,
      { type: 'adjust-score', payload: { entryId: firstTeamEntryId, delta: 20 } },
      { ...host, now: 130 }
    ).state;
    expect(state.scoreEntries[0]?.score).toBe(120);
  });
});
