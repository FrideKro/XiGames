import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  buildRoomPenaltyPool,
  drawFromPenaltyPool,
  drawInPlaceTruth,
  filterPenaltyPool
} from './penaltyPool.js';
import { numberBombModule } from '../number-bomb/index.js';
import { truthOrDareModule } from '../truth-or-dare/index.js';
import { partyToolboxModule } from '../party-toolbox/index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🦁', isAdmin: false }
];

describe('D02 统一惩罚池纯函数', () => {
  it('支持分类筛选、非饮酒替代、池耗尽自动轮换与安全空池退出', () => {
    const pool = buildRoomPenaltyPool(['房主私密惩罚：学猫叫十秒']);
    const customOnly = filterPenaltyPool(pool, { category: 'custom' });
    expect(customOnly).toHaveLength(1);
    expect(customOnly[0]?.isCustom).toBe(true);

    // 非饮酒模式自动应用替代文案
    const drinkDraw = drawFromPenaltyPool(pool, [], {
      filter: { category: 'drinking', nonAlcoholOnly: true },
      random: () => 0
    });
    expect(drinkDraw.exhausted).toBe(false);
    expect(drinkDraw.nonAlcoholApplied).toBe(true);
    expect(drinkDraw.displayText).not.toBe(drinkDraw.item?.text);

    // 池耗尽时自动轮换并标记 rotated
    const allCustomIds = customOnly.map((c) => c.id);
    const rotated = drawFromPenaltyPool(pool, allCustomIds, {
      filter: { category: 'custom' },
      random: () => 0
    });
    expect(rotated.rotated).toBe(true);
    expect(rotated.item?.id).toBe(customOnly[0]?.id);

    // 缺少匹配题时安全返回 exhausted: true
    const empty = drawFromPenaltyPool(buildRoomPenaltyPool([]), [], {
      filter: { category: 'custom' }
    });
    expect(empty.exhausted).toBe(true);
    expect(empty.item).toBeNull();

    // 原位真心话可抽且防重
    const t1 = drawInPlaceTruth([], undefined, () => 0);
    const t2 = drawInPlaceTruth(t1.usedIds, t1.id, () => 0);
    expect(t2.id).not.toBe(t1.id);
  });
});

describe('D02 三款游戏统一惩罚池接入', () => {
  it('数字炸弹：经典模式即刻结算不变；开启统一惩罚池后进入 penalty 阶段，保留旧自定义优先且战报不泄露私密自定义', () => {
    // 1. 经典默认 usePenaltyPool=false 保持命中即结束
    const classic = numberBombModule.createInitialState({
      players: PLAYERS,
      config: numberBombModule.defaultConfig,
      now: 100,
      seed: { secretBomb: 42, turnOrder: ['p1', 'p2', 'p3'] }
    });
    const classicBoom = numberBombModule.reduce(
      classic,
      { type: 'guess', payload: { value: 42 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 110 }
    );
    expect(classicBoom.ended).toBe(true);
    expect(classicBoom.state.stage).toBe('exploded');

    // 2. 开启统一惩罚池 + 填写旧 customPunishment 时优先展示旧自定义，支持换题、真心话与确认结束
    const state = numberBombModule.createInitialState({
      players: PLAYERS,
      config: {
        ...numberBombModule.defaultConfig,
        usePenaltyPool: true,
        customPunishment: '私密旧自定义惩罚'
      },
      now: 200,
      seed: {
        secretBomb: 50,
        turnOrder: ['p1', 'p2', 'p3'],
        penaltyPool: { customPenalties: ['房间私密惩罚'], usedPenaltyIds: [], nonAlcohol: false }
      }
    });
    const boomRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 50 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 210 }
    );
    expect(boomRes.ended).toBeFalsy();
    expect(boomRes.state.stage).toBe('penalty');
    expect(boomRes.state.activePenalty?.source).toBe('legacy-custom');
    expect(boomRes.state.activePenalty?.text).toBe('私密旧自定义惩罚');

    // 确认结算：自定义私密惩罚不进入战报
    const resolved = numberBombModule.reduce(
      boomRes.state,
      { type: 'resolve-penalty', payload: { triggerKey: boomRes.state.activePenalty!.triggerKey } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 220 }
    );
    expect(resolved.ended).toBe(true);
    expect(resolved.state.stage).toBe('exploded');
    const summary = numberBombModule.extractRecordSummary?.(resolved.state, PLAYERS);
    expect(JSON.stringify(summary)).not.toContain('私密旧自定义惩罚');
  });

  it('聚会工具箱与真心话大冒险：triggerKey 幂等防连点，跳过确认只计一次', () => {
    let tb = partyToolboxModule.createInitialState({
      players: PLAYERS,
      config: partyToolboxModule.defaultConfig,
      now: 100
    });
    const draw1 = partyToolboxModule.reduce(
      tb,
      { type: 'draw-penalty', payload: { triggerKey: 'k1' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 110 }
    );
    tb = draw1.state;
    const drawDup = partyToolboxModule.reduce(
      tb,
      { type: 'draw-penalty', payload: { triggerKey: 'k1' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 115 }
    );
    expect(drawDup.state).toBe(tb);

    // 真心话跳过抽取与确认
    let tod = truthOrDareModule.createInitialState({
      players: PLAYERS,
      config: truthOrDareModule.defaultConfig,
      now: 100
    });
    tod = truthOrDareModule.reduce(
      tod,
      { type: 'spin', payload: { targetPlayerId: 'p2' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 110 }
    ).state;
    tod = truthOrDareModule.reduce(
      tod,
      {
        type: 'set-prompt',
        payload: { choice: 'truth', text: '测试题', relation: 'friends', intensity: 'mild' }
      },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 120 }
    ).state;
    const dSkip = truthOrDareModule.reduce(
      tod,
      { type: 'draw-skip-penalty', payload: { triggerKey: 'tod-k1' } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 130 }
    ).state;
    expect(dSkip.activeSkipPenalty?.triggerKey).toBe('tod-k1');
    // 重复相同 triggerKey 不重抽
    const dSkipDup = truthOrDareModule.reduce(
      dSkip,
      { type: 'draw-skip-penalty', payload: { triggerKey: 'tod-k1' } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 135 }
    ).state;
    expect(dSkipDup).toBe(dSkip);

    const confirmed = truthOrDareModule.reduce(
      dSkip,
      { type: 'confirm-skip-penalty', payload: { triggerKey: 'tod-k1' } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 140 }
    ).state;
    expect(confirmed.stage).toBe('idle');
    expect(confirmed.stats['p2']?.skipCount).toBe(1);
    expect(confirmed.activeSkipPenalty).toBeNull();
  });
});
