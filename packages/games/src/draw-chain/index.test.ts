import { describe, expect, it } from 'vitest';
import {
  DRAW_CHAIN_BUILTIN_PROMPTS,
  computeTotalSteps,
  drawChainModule,
  getChainIndexForSeat,
  getSeatIndexForChain,
  getStepKind,
  type DrawChainAction,
  type DrawChainServerState
} from './index.js';

const PLAYERS = [
  { id: 'p1', name: '房主', avatar: '👑', isAdmin: true },
  { id: 'p2', name: '小明', avatar: '🦊', isAdmin: false },
  { id: 'p3', name: '小红', avatar: '🐼', isAdmin: false },
  { id: 'p4', name: '小刚', avatar: '🐸', isAdmin: false }
];

function reduceAction(
  state: DrawChainServerState,
  playerId: string,
  action: DrawChainAction,
  now = 2000
) {
  return drawChainModule.reduce(state, action, {
    playerId,
    isAdmin: playerId === 'p1',
    players: PLAYERS,
    now
  });
}

describe('《传话涂鸦》领域状态机', () => {
  it('内置灵感库至少包含 60 条且环形调度无碰撞无重复', () => {
    expect(DRAW_CHAIN_BUILTIN_PROMPTS.length).toBeGreaterThanOrEqual(60);

    for (const n of [3, 4, 5, 6, 8]) {
      const seenPerChain = Array.from({ length: n }, () => new Set<number>());
      for (let step = 0; step < n; step += 1) {
        const assignedChains = new Set<number>();
        for (let seat = 0; seat < n; seat += 1) {
          const chainIdx = getChainIndexForSeat(seat, step, n);
          expect(getSeatIndexForChain(chainIdx, step, n)).toBe(seat);
          assignedChains.add(chainIdx);
          expect(seenPerChain[chainIdx]!.has(seat)).toBe(false);
          seenPerChain[chainIdx]!.add(seat);
        }
        expect(assignedChains.size).toBe(n);
      }
    }

    expect(computeTotalSteps(4, 'full')).toBe(4);
    expect(computeTotalSteps(4, 'quick')).toBe(3);
    expect(computeTotalSteps(6, 'quick')).toBe(5);
    expect(getStepKind(0)).toBe('prompt');
    expect(getStepKind(1)).toBe('draw');
    expect(getStepKind(2)).toBe('guess');
  });

  it('4 人全员并行写句、画画、猜词与视角裁剪严格防泄密', () => {
    let state = drawChainModule.createInitialState({
      players: PLAYERS,
      config: {
        roundMode: 'full',
        drawSeconds: 60,
        writeSeconds: 45,
        promptSource: 'builtin',
        theme: ''
      },
      now: 1000,
      seed: {
        inspirations: Array.from({ length: 12 }, (_, idx) => `脑洞短句${idx + 1}`),
        promptOrigin: 'builtin',
        themeLabel: '综合脑洞'
      }
    });

    expect(state.stage).toBe('prompt');
    expect(state.totalSteps).toBe(4);

    // Step 0: 每个玩家只能看到自己的 3 条灵感，看不到他人的
    const p1View0 = drawChainModule.projectState(state, 'p1');
    const p2View0 = drawChainModule.projectState(state, 'p2');
    expect(p1View0.myTask?.inspirations.length).toBe(3);
    expect(p2View0.myTask?.inspirations.length).toBe(3);
    expect(p1View0.myTask?.inspirations).not.toEqual(p2View0.myTask?.inspirations);
    expect(p1View0.visibleChains).toEqual([]);

    // 撤回与重提
    state = reduceAction(state, 'p1', {
      type: 'submit-prompt',
      payload: { text: '猫在弹钢琴' }
    }).state;
    expect(state.currentSubmissions.p1?.text).toBe('猫在弹钢琴');
    state = reduceAction(state, 'p1', { type: 'unsubmit-step' }).state;
    expect(state.currentSubmissions.p1).toBeUndefined();

    // 全员提交开局短句 -> 自动进入 Step 1 (draw)
    for (const p of PLAYERS) {
      state = reduceAction(state, p.id, {
        type: 'submit-prompt',
        payload: { text: `${p.name}的短句` }
      }).state;
    }
    expect(state.stage).toBe('playing');
    expect(state.currentStep).toBe(1);
    expect(getStepKind(state.currentStep)).toBe('draw');

    // Step 1: 每人只能看到自己要画的那条链的上一步短句
    const p1View1 = drawChainModule.projectState(state, 'p1');
    expect(p1View1.myTask?.kind).toBe('draw');
    expect(p1View1.myTask?.previousEntry?.kind).toBe('prompt');
    expect(p1View1.visibleChains).toEqual([]);

    // 笔画清洗：非法颜色与越界坐标会被安全钳位
    for (const p of PLAYERS) {
      state = reduceAction(state, p.id, {
        type: 'submit-drawing',
        payload: {
          strokes: [
            {
              id: 's1',
              color: '#BADBAD',
              width: 99,
              points: [
                [-50, 1200],
                [500, 500]
              ]
            }
          ]
        }
      }).state;
    }

    expect(state.currentStep).toBe(2);
    expect(getStepKind(state.currentStep)).toBe('guess');
    const p2View2 = drawChainModule.projectState(state, 'p2');
    expect(p2View2.myTask?.previousEntry?.kind).toBe('draw');
    expect(p2View2.myTask?.previousEntry?.strokes?.[0]?.color).toBe('#111827');
    expect(p2View2.myTask?.previousEntry?.strokes?.[0]?.width).toBe(28);
    expect(p2View2.myTask?.previousEntry?.strokes?.[0]?.points[0]).toEqual([0, 1000]);

    // Step 2: 猜词
    for (const p of PLAYERS) {
      state = reduceAction(state, p.id, {
        type: 'submit-guess',
        payload: { text: `${p.name}猜的词` }
      }).state;
    }
    expect(state.currentStep).toBe(3);

    // Step 3: 超时自动补齐并进入 showcase
    state = reduceAction(state, 'p1', { type: 'timeout-step' }).state;
    expect(state.stage).toBe('showcase');

    // 公屏回放：未揭晓条目绝不泄露给客户端
    const showcaseView0 = drawChainModule.projectState(state, 'p2');
    expect(showcaseView0.visibleChains.length).toBe(1);
    expect(showcaseView0.visibleChains[0]?.entries.length).toBe(1);

    // 点赞未揭晓条目会被拦截
    const likeEarly = reduceAction(state, 'p2', {
      type: 'toggle-like',
      payload: { chainId: 'chain-1', stepIndex: 1 }
    });
    expect(likeEarly.toast?.level).toBe('warn');

    // 点赞已揭晓条目成功
    state = reduceAction(state, 'p2', {
      type: 'toggle-like',
      payload: { chainId: 'chain-1', stepIndex: 0 }
    }).state;
    expect(state.chains[0]?.entries[0]?.likes).toEqual(['p2']);

    // 房主推进至全部解锁结算
    const finished = reduceAction(state, 'p1', { type: 'finish-showcase' });
    expect(finished.ended).toBe(true);
    expect(finished.state.stage).toBe('finished');

    const summary = drawChainModule.extractRecordSummary?.(finished.state, PLAYERS);
    expect(summary).toBeTruthy();
    expect(summary?.players.length).toBe(4);
  });
});
