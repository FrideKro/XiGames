import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { truthOrDareModule } from './index.js';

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

  it('支持抽签、设置题目与完成回合', () => {
    let state = truthOrDareModule.createInitialState({
      players: PLAYERS,
      config: truthOrDareModule.defaultConfig,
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
