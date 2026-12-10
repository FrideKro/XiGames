import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { teaseHoldModule } from './index.js';

const DUO_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true },
  { id: 'p2', name: '阿林', avatar: '🌙', isAdmin: false }
];

describe('tease-hold（忍住别动心）游戏引擎', () => {
  it('联机模式：向克制者隐藏挑逗战术卡、稳住下轮赌注翻倍、破防赢筹码并结算', () => {
    let state = teaseHoldModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        playMode: 'online',
        scene: 'both',
        maxTemperature: 'spicy',
        roundDurationSec: 30,
        targetRounds: 2
      },
      now: 1000
    });

    expect(state.stage).toBe('consent');
    state = teaseHoldModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1100 }
    ).state;
    state = teaseHoldModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1200 }
    ).state;
    expect(state.stage).toBe('briefing');

    // 验证视角裁剪：p1(挑逗者)可见战术卡，p2(克制者)不可见
    const p1Brief = teaseHoldModule.projectState(state, 'p1');
    const p2Brief = teaseHoldModule.projectState(state, 'p2');
    expect(p1Brief.visibleTactic).toBeTruthy();
    expect(p2Brief.visibleTactic).toBeNull();
    expect(p2Brief.tacticHiddenForHolder).toBe(true);

    // 换一次战术卡并开始第 1 轮计时
    const oldTacticId = state.currentTactic.id;
    state = teaseHoldModule.reduce(
      state,
      { type: 'reroll-tactic' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1300 }
    ).state;
    expect(state.tacticRerolled).toBe(true);
    expect(state.currentTactic.id).not.toBe(oldTacticId);

    state = teaseHoldModule.reduce(
      state,
      { type: 'start-timer' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 2000 }
    ).state;
    expect(state.stage).toBe('active');

    // 第 1 轮：p2 稳住扛到结束 → 下一轮角色互换且赌注翻倍至 2
    state = teaseHoldModule.reduce(
      state,
      { type: 'claim-hold' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 32000 }
    ).state;
    expect(state.stage).toBe('round-result');
    expect(state.holdsCount.top).toBe(1);

    state = teaseHoldModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 33000 }
    ).state;
    expect(state.roundNumber).toBe(2);
    expect(state.teaserSeat).toBe('top');
    expect(state.holderSeat).toBe('bottom');
    expect(state.currentStake).toBe(2);

    // 第 2 轮：开始后第 12 秒 p1 破防 → p2 赢得 2 枚筹码并弹出奖励卡
    state = teaseHoldModule.reduce(
      state,
      { type: 'start-timer' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 34000 }
    ).state;
    state = teaseHoldModule.reduce(
      state,
      { type: 'report-break' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 46000 }
    ).state;
    expect(state.scores.top).toBe(2);
    expect(state.lastSurvivedSec).toBe(12);
    expect(state.lastReward).toBeTruthy();

    // 进入最终结算
    const endRes = teaseHoldModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 47000 }
    );
    expect(endRes.ended).toBe(true);
    expect(endRes.state.stage).toBe('finished');
    const summary = teaseHoldModule.extractRecordSummary?.(endRes.state, DUO_PLAYERS);
    expect(summary?.winnerSummary).toContain('阿林');
  });

  it('online 场景严格过滤纯 offline 守则与战术卡', () => {
    const solo = [DUO_PLAYERS[0]!];
    let state = teaseHoldModule.createInitialState({
      players: solo,
      config: {
        playMode: 'auto',
        scene: 'online',
        maxTemperature: 'flirt',
        roundDurationSec: 30,
        targetRounds: 4
      },
      now: 5000
    });
    state = teaseHoldModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: solo, now: 5100 }
    ).state;
    expect(state.currentRule.scene).not.toBe('offline');
    expect(state.currentTactic.scene).not.toBe('offline');
  });
});
