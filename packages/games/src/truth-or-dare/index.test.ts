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
    view: (id = 'p0') => truthOrDareModule.projectState(state, id),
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

function interactiveTable(count: number, truthMode: TruthOrDareConfig['truthMode'] = 'guess') {
  const t = table(count, { truthMode, duoTurnMode: false });
  t.spin('p1');
  const actor = (playerId: string, now = 1) => ({
    ...t.host,
    playerId,
    isAdmin: playerId === 'p0',
    now
  });
  const prompt = (isReroll = false, options = ['钱包', '鞋盒', '工资卡', '不藏']) =>
    t.act({ type: 'set-prompt', payload: { text: '私房钱一般藏在哪？', options, isReroll } });
  const lock = (id: string, index: number, version = t.view().version, now = 1) =>
    t.act({ type: 'lock-answer', payload: { version, index } }, actor(id, now));
  const complete = (version = t.view().version) =>
    t.act({ type: 'complete-round', payload: { version } });
  return { ...t, prompt, lock, complete, actor };
}

describe('全员竞猜', () => {
  it.each([2, 12])('%i 人独立锁定，揭晓后只结算一次', (count) => {
    const t = interactiveTable(count);
    const start = t.prompt();
    expect(t.lock('p0', 0)).toBe(start);
    expect(t.lock('p1', 4)).toBe(start);
    const vote = t.lock('p1', 0);
    expect(t.lock('p1', 1)).toBe(vote);
    expect(t.complete()).toBe(vote);
    expect(t.view('p1').interaction?.ownIndex).toBe(0);
    expect(t.view().interaction).toMatchObject({ answerIndex: null, ownIndex: null, counts: [] });
    expect(t.view().interaction).not.toHaveProperty('answers');
    for (const { id } of t.host.players) if (id !== 'p1') t.lock(id, id === 'p2' ? 1 : 0);
    expect(t.view().interaction).toMatchObject({
      phase: 'revealed',
      answerIndex: 0,
      voteCount: count - 1
    });
    expect(t.view().coveredCount).toBe(0);
    expect(t.view().points.p0).toBe(0);
    const done = t.complete();
    expect(t.complete(vote.version)).toBe(done);
    expect(done.points).toMatchObject({ p0: 1, p1: 0 });
    if (count > 2) expect(done.points.p2).toBe(0);
    expect(done.coveredIds).toEqual(['p1']);
    expect(done.stats.p1?.truthCount).toBe(1);
    const summary = truthOrDareModule.extractRecordSummary!(done, t.host.players)!;
    expect(summary.players[0]?.score).toBe(1);
    expect(JSON.stringify(summary)).not.toMatch(/钱包|answers|answerIndex/);
  });
  it('校验选项，换题、取消和重抽使旧动作失效', () => {
    const t = interactiveTable(3);
    for (const options of [['a'], ['a', ' a'], ['a', ' '], ['a', 'b', 'c', 'd', 'e']])
      expect(t.prompt(false, options).stage).toBe('choosing');
    const { version } = t.prompt();
    t.lock('p1', 0);
    t.lock('p2', 0);
    const next = t.prompt(true);
    expect(next.interaction?.answers).toEqual({});
    expect(t.lock('p1', 0, version)).toBe(next);
    expect(t.complete(version)).toBe(next);
    expect(t.act({ type: 'reselect-player', payload: { version } })).toBe(next);
    t.act({ type: 'reselect-player', payload: { version: next.version } });
    t.spin('p1');
    const fresh = t.prompt();
    expect(t.lock('p1', 1, version)).toBe(fresh);
    expect(fresh.coveredIds).toEqual([]);
    expect(fresh.roundNumber).toBe(1);
  });
  it('截止时间与版本双校验，迟到不算票，跳过不加分', () => {
    const t = interactiveTable(4);
    const { version } = t.prompt();
    t.lock('p1', 1);
    const vote = t.lock('p0', 1);
    const deadline = vote.interaction!.deadline!;
    const timeout = (now: number, v = version, d = deadline) =>
      t.act({ type: 'truth-timeout', payload: { version: v, deadline: d } }, t.actor('p0', now));
    expect(timeout(deadline - 1)).toBe(vote);
    expect(timeout(deadline, 'old')).toBe(vote);
    expect(timeout(deadline, version, deadline - 1)).toBe(vote);
    expect(t.lock('p2', 1, version, deadline)).toBe(vote);
    expect(t.act({ type: 'end-vote', payload: { version } }, t.actor('p2'))).toBe(vote);
    expect(timeout(deadline).interaction?.phase).toBe('revealed');
    expect(
      t.act({ type: 'complete-round', payload: { version, status: 'skipped' } }).points.p0
    ).toBe(0);
  });
});

describe('熟人补刀', () => {
  it.each([2, 12])('%i 人先公布代答，追问仅一次且可跳过', (n) => {
    const t = interactiveTable(n, 'proxy');
    const start = t.prompt();
    const { version } = start;
    const proxy = start.interaction!.proxyId!;
    expect(proxy).not.toBe('p1');
    expect(t.lock('p1', 1)).toBe(start);
    t.lock(proxy, 0);
    expect(t.view('p1').interaction?.proxyIndex).toBeNull();
    t.lock('p1', 1);
    expect(t.view(proxy).interaction).toMatchObject({
      proxyIndex: 0,
      answerIndex: null,
      followUp: null
    });
    const reveal = { type: 'reveal-answer', payload: { version } } as const;
    const follow = t.act(reveal);
    expect(t.view().interaction?.followUp).toContain('鞋盒');
    expect(t.complete()).toBe(follow);
    expect(t.act(reveal)).toBe(follow);
    const skip = { type: 'finish-follow-up', payload: { version, skipped: true } } as const;
    const done = t.act(skip);
    expect(t.act(skip)).toBe(done);
    expect(done.coveredIds).toEqual([]);
    expect(t.complete().coveredIds).toEqual(['p1']);
  });
  it.each([true, false])('口头代答不留回答，现场确认一致为 %s', (same) => {
    const t = interactiveTable(3, 'oral');
    const start = t.prompt();
    const { version } = start;
    const spoken = { type: 'spoken', payload: { version } } as const;
    expect(t.act(spoken, t.actor('p1'))).toBe(start);
    t.act(spoken, t.actor(start.interaction!.proxyId!));
    const compare = t.act(spoken, t.actor('p1'));
    const confirm = { type: 'compare-answers', payload: { version, same } } as const;
    expect(t.act(confirm, t.actor('p2'))).toBe(compare);
    expect(t.act(confirm).interaction).toMatchObject({
      phase: same ? 'revealed' : 'follow-up',
      answers: {}
    });
  });
});
describe('真假回答', () => {
  it.each([
    { votes: [], bonus: 0, perfect: false },
    { votes: [1, 0], bonus: 0, perfect: false },
    { votes: [0], bonus: 1, perfect: false },
    { votes: [0, 0, 1], bonus: 1, perfect: false },
    { votes: [0, 0, 0], bonus: 1, perfect: true }
  ])('按有效票判定 $votes', ({ votes, bonus, perfect }) => {
    const t = interactiveTable(4, 'bluff');
    const { version } = t.prompt();
    const speak = t.lock('p1', 1);
    expect(t.lock('p0', 0)).toBe(speak);
    expect(t.view().interaction?.answerIndex).toBeNull();
    t.act({ type: 'spoken', payload: { version } }, t.actor('p1'));
    const voters = ['p0', 'p2', 'p3'];
    votes.forEach((v, i) => t.lock(voters[i]!, v));
    const end = t.act({ type: 'end-vote', payload: { version } });
    expect(t.lock('p3', 1)).toBe(end);
    expect(t.view().interaction).toMatchObject({ perfect, fooledMajority: Boolean(bonus) });
    const done = t.complete();
    expect(done.points.p1).toBe(bonus);
    voters.forEach((id, i) => expect(done.points[id]).toBe(Number(votes[i] === 1)));
    expect(done.interaction).toBeNull();
  });
  it('取消已揭晓的全骗局不记分，旧版本无法重放', () => {
    const t = interactiveTable(2, 'bluff');
    const { version } = t.prompt();
    t.lock('p1', 1);
    t.act({ type: 'spoken', payload: { version } }, t.actor('p1'));
    t.lock('p0', 0);
    expect(t.view().interaction?.perfect).toBe(true);
    const reset = t.act({ type: 'reselect-player', payload: { version } });
    expect(reset.points.p1).toBe(0);
    expect(t.complete(version)).toBe(reset);
  });
});
