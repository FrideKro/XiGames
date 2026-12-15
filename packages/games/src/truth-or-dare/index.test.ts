import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  truthOrDareModule,
  truthOrDareConfigSchema,
  type TruthOrDareAction,
  type TruthOrDareConfig
} from './index.js';

afterEach(() => {
  vi.restoreAllMocks();
});

function table(count: number, patch: Partial<TruthOrDareConfig> = {}) {
  const players = Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: `玩家${i}`,
    avatar: '🦊',
    isAdmin: i === 0
  }));
  const host = { players, playerId: 'p0', isAdmin: true, now: 1 };
  let state = truthOrDareModule.createInitialState({
    players,
    now: 0,
    config: { ...truthOrDareModule.defaultConfig, intensity: 'mild', autoEscalate: true, ...patch }
  });
  function act(action: TruthOrDareAction, actor = host) {
    state = truthOrDareModule.reduce(state, action, actor).state;
    return state;
  }
  return {
    host,
    act,
    view: () => truthOrDareModule.projectState(state, 'p0'),
    spin: (targetPlayerId?: string) =>
      act({ type: 'spin', payload: { targetPlayerId } }).selectedPlayerId,
    finish: () => {
      act({ type: 'set-prompt', payload: { text: '测试' } });
      return act({ type: 'complete-round' });
    }
  };
}

describe('抽选与按圈升温', () => {
  it.each([2, 6, 8, 12])('%i 人连续四圈全员各一次，跨圈不连抽', (count) => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const t = table(count);
    let last = null;
    for (const [cycle, intensity] of ['mild', 'flirt', 'spicy', 'intimate'].entries()) {
      const seen = new Set();
      for (let n = 0; n < count; n++) {
        expect(t.view()).toMatchObject({
          effectiveIntensity: intensity,
          completedCycles: cycle,
          coveredCount: n
        });
        const id = t.spin();
        expect(id).not.toBe(last);
        seen.add(id);
        last = id;
        expect(t.view().effectiveIntensity).toBe(intensity);
        t.finish();
      }
      expect(seen.size).toBe(count);
    }
    expect(t.view()).toMatchObject({
      completedCycles: 4,
      coveredCount: 0,
      nextIntensity: null,
      effectiveIntensity: 'intimate'
    });
  });
  it('取消释放席位，换题、指定重复与重复结算均不挤占他人名额', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const t = table(3);
    const id = t.spin();
    t.act({ type: 'reselect-player' });
    expect(t.spin()).toBe(id);
    t.act({ type: 'set-prompt', payload: { text: '题一' } });
    t.act({ type: 'set-prompt', payload: { text: '题二', isReroll: true } });
    expect(t.view()).toMatchObject({ spinSeq: 2, roundNumber: 1, coveredCount: 0, rerollCount: 1 });
    const settled = t.act({ type: 'complete-round', payload: { status: 'skipped' } });
    expect(t.act({ type: 'complete-round' })).toBe(settled);
    t.spin('p0');
    t.finish();
    expect(t.view()).toMatchObject({
      coveredCount: 1,
      stats: { p0: { truthCount: 1, skipCount: 1 } }
    });
    expect(t.spin()).toBe('p1');
    t.finish();
    expect(t.spin()).toBe('p2');
  });
  it('仅房主能在选题前标注暂离，战报不虚增题型', () => {
    const t = table(3);
    t.spin('p1');
    const skip = {
      type: 'complete-round',
      payload: { status: 'skipped', reason: 'absent' }
    } as const;
    expect(t.act(skip, { ...t.host, isAdmin: false, playerId: 'p1' }).stage).toBe('choosing');
    const state = t.act(skip);
    expect(t.view()).toMatchObject({
      coveredCount: 1,
      history: [{ choice: null, text: expect.stringContaining('暂离') }]
    });
    expect(state.choiceTotals).toEqual({ truth: 0, dare: 0 });
    expect(truthOrDareModule.extractRecordSummary?.(state, t.host.players)?.result).toMatchObject({
      totalRounds: 1,
      skippedCount: 1,
      completedCount: 0
    });
  });
  it('权重随机排除上一位，已跳过一次的首席占余下两席的 1/3', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.33);
    const t = table(3, { spinMode: 'weighted', autoEscalate: false });
    t.spin('p0');
    t.act({ type: 'complete-round', payload: { status: 'skipped', reason: 'absent' } });
    t.spin('p1');
    t.finish();
    expect(t.spin()).toBe('p0');
    t.act({ type: 'reselect-player' });
    random.mockReturnValue(0.34);
    expect(t.spin()).toBe('p2');
    t.finish();
    expect(t.view()).toMatchObject({ effectiveIntensity: 'mild', nextIntensity: null });
  });
  it('旧配置保留经典随机和每两轮升温', () => {
    const config = truthOrDareConfigSchema.parse({ autoEscalate: true, intensity: 'mild' });
    expect(config).toMatchObject({ spinMode: 'random', escalateEvery: 'two-rounds' });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const t = table(6, config);
    t.spin();
    t.finish();
    t.spin();
    t.finish();
    expect(t.spin()).toBe('p0');
    expect(t.view().effectiveIntensity).toBe('flirt');
  });
  it('双人攻守轮换不允许服务端点名覆盖交替顺序', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const t = table(2);
    expect(t.spin('p0')).toBe('p0');
    t.finish();
    expect(t.spin('p0')).toBe('p1');
  });
});

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false }
];

describe('truthOrDareModule', () => {
  const host = { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1000 };

  it('取消抽人只递增转盘序号，完成或跳过两轮才升温', () => {
    let state = truthOrDareModule.createInitialState({
      players: PLAYERS,
      config: { ...truthOrDareModule.defaultConfig, intensity: 'mild', autoEscalate: true },
      now: 0
    });
    for (let i = 0; i < 2; i++) {
      state = truthOrDareModule.reduce(state, { type: 'spin' }, host).state;
      state = truthOrDareModule.reduce(state, { type: 'reselect-player' }, host).state;
    }
    expect(state).toMatchObject({ spinSeq: 2, roundNumber: 0, history: [] });
    for (const status of ['completed', 'skipped']) {
      state = truthOrDareModule.reduce(state, { type: 'spin' }, host).state;
      expect(truthOrDareModule.projectState(state, 'p1').effectiveIntensity).toBe('mild');
      state = truthOrDareModule.reduce(
        state,
        { type: 'set-prompt', payload: { text: '测试' } },
        host
      ).state;
      state = truthOrDareModule.reduce(
        state,
        { type: 'complete-round', payload: { status } },
        host
      ).state;
    }
    expect(state).toMatchObject({
      spinSeq: 4,
      roundNumber: 2,
      history: [{ round: 1 }, { round: 2 }]
    });
    expect(truthOrDareModule.projectState(state, 'p1').effectiveIntensity).toBe('flirt');
  });

  it('第 31 轮后只裁剪明细，累计轮数、完成、跳过与题型次数仍覆盖全局', () => {
    let state = truthOrDareModule.createInitialState({
      players: PLAYERS,
      config: truthOrDareModule.defaultConfig,
      now: 0
    });
    for (let round = 1; round <= 31; round++) {
      const choice = round % 2 ? 'truth' : 'dare';
      const status = round <= 2 ? 'skipped' : 'completed';
      state = truthOrDareModule.reduce(state, { type: 'spin' }, host).state;
      state = truthOrDareModule.reduce(
        state,
        { type: 'set-prompt', payload: { choice, text: '测试' } },
        host
      ).state;
      state = truthOrDareModule.reduce(
        state,
        { type: 'complete-round', payload: { status } },
        host
      ).state;
    }
    state = truthOrDareModule.reduce(state, { type: 'spin' }, host).state;
    const summary = truthOrDareModule.extractRecordSummary?.(state, PLAYERS);
    expect(summary?.result).toMatchObject({ totalRounds: 31, completedCount: 29, skippedCount: 2 });
    expect(summary?.topicSummary).toBe('真心话 16 次 · 大冒险 15 次');
    expect(state.history).toHaveLength(30);
    expect(state.history[0]?.round).toBe(2);
    expect(summary?.result.items).toHaveLength(30);
  });

  it('关闭双人攻守后支持房主点名、设置题目与完成回合', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    let state = truthOrDareModule.createInitialState({
      players: PLAYERS,
      config: { ...truthOrDareModule.defaultConfig, duoTurnMode: false },
      now: 1000
    });

    state = truthOrDareModule.reduce(
      state,
      { type: 'spin', payload: { targetPlayerId: 'p2' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    ).state;
    expect(state.selectedPlayerId).toBe('p2');

    state = truthOrDareModule.reduce(
      state,
      { type: 'set-prompt', payload: { choice: 'truth', text: '测试真心话', origin: 'builtin' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1200 }
    ).state;
    expect(state.stage).toBe('prompt');

    state = truthOrDareModule.reduce(
      state,
      { type: 'complete-round', payload: { status: 'done' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1300 }
    ).state;
    expect(state.history).toHaveLength(1);
    expect(state.stage).toBe('idle');
    expect(state.roundNumber).toBe(1);
  });
});
