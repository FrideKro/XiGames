import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { dareLadderModule } from './index.js';

const DUO_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true },
  { id: 'p2', name: '阿林', avatar: '🌙', isAdmin: false }
];

describe('dare-ladder（寸步不让）游戏引擎', () => {
  it('交替推进模式：逐步推到第 5 阶触发双人高能兑现，退缩方支付 1 枚特权筹码', () => {
    let state = dareLadderModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        playMode: 'online',
        subMode: 'turn-push',
        scene: 'offline',
        maxTemperature: 'spicy',
        targetRounds: 2,
        initialChips: 4
      },
      now: 1000
    });

    state = dareLadderModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1100 }
    ).state;
    state = dareLadderModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1200 }
    ).state;
    expect(state.stage).toBe('playing');

    // 第 1 轮：1 → 2 → 3 → 4 → 5（登顶第 5 阶，双方各 +1 筹码）
    state = dareLadderModule.reduce(
      state,
      { type: 'push-up' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1300 }
    ).state;
    expect(state.currentLevel).toBe(2);
    state = dareLadderModule.reduce(
      state,
      { type: 'push-up' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1400 }
    ).state;
    expect(state.currentLevel).toBe(3);
    state = dareLadderModule.reduce(
      state,
      { type: 'push-up' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1500 }
    ).state;
    expect(state.currentLevel).toBe(4);
    state = dareLadderModule.reduce(
      state,
      { type: 'push-up' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1600 }
    ).state;

    expect(state.stage).toBe('execute');
    expect(state.currentLevel).toBe(5);
    expect(state.peaksReachedCount).toBe(1);
    expect(state.chips).toEqual({ bottom: 5, top: 5 });

    // 进入第 2 轮：当前行动方直接停在第 1 阶认怂，支付 1 枚筹码
    state = dareLadderModule.reduce(
      state,
      { type: 'complete-execution' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1700 }
    ).state;
    expect(state.roundNumber).toBe(2);
    const activeId = state.seats[state.activeTurnSeat].playerId;
    state = dareLadderModule.reduce(
      state,
      { type: 'back-down' },
      { playerId: activeId, isAdmin: activeId === 'p1', players: DUO_PLAYERS, now: 1800 }
    ).state;
    expect(state.stage).toBe('execute');
    expect(state.chips.bottom + state.chips.top).toBe(10);
    expect(Math.abs(state.chips.bottom - state.chips.top)).toBe(2);

    const endRes = dareLadderModule.reduce(
      state,
      { type: 'complete-execution' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1900 }
    );
    expect(endRes.ended).toBe(true);
    expect(endRes.state.stage).toBe('finished');
  });

  it('暗标最高阶模式：未揭晓前严格防偷看对方出价，揭晓按较小值执行并转移筹码', () => {
    let state = dareLadderModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        playMode: 'online',
        subMode: 'blind-bid',
        scene: 'online',
        maxTemperature: 'spicy',
        targetRounds: 3,
        initialChips: 4
      },
      now: 2000
    });

    state = dareLadderModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 2100 }
    ).state;
    state = dareLadderModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 2200 }
    ).state;

    // p1 暗标 4 阶，p2 视角下看不到 p1 的具体数字
    state = dareLadderModule.reduce(
      state,
      { type: 'submit-blind-bid', payload: { level: 4 } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 2300 }
    ).state;
    const p2Mid = dareLadderModule.projectState(state, 'p2');
    expect(p2Mid.blindBidSubmitted.bottom).toBe(true);
    expect(p2Mid.myBlindBid).toBeNull();
    expect(p2Mid.lastOutcome).toBeNull();

    // p2 暗标 2 阶 → 揭晓按第 2 阶执行，p2 向 p1 支付 1 枚筹码
    state = dareLadderModule.reduce(
      state,
      { type: 'submit-blind-bid', payload: { level: 2 } },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 2400 }
    ).state;
    expect(state.stage).toBe('execute');
    expect(state.currentLevel).toBe(2);
    expect(state.chips).toEqual({ bottom: 5, top: 3 });
    expect(state.lastOutcome?.backedDownSeat).toBe('top');
  });
});
