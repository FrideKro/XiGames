import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { intimateBoardModule } from './index.js';

const DUO_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true },
  { id: 'p2', name: '阿林', avatar: '🌙', isAdmin: false }
];

describe('intimate-board（微醺步步惊心）游戏引擎', () => {
  it('双人联机模式：1~3 点木骰前进、命运岔路捷径、道具卡与抵达终点赢得终极特权券', () => {
    let state = intimateBoardModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        playMode: 'online',
        scene: 'offline',
        maxTemperature: 'intimate',
        ultimateVoucher: '今晚 10 分钟全权指挥券'
      },
      now: 1000
    });

    state = intimateBoardModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1100 }
    ).state;
    state = intimateBoardModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1200 }
    ).state;
    expect(state.stage).toBe('playing');

    let sawFork = false;
    let t = 2000;
    // 驱动完整棋局直到一方抵达第 21 格终点
    for (let step = 0; step < 60 && state.stage === 'playing'; step += 1) {
      const actorSeat = state.activeTurnSeat;
      const actorId = state.seats[actorSeat].playerId;
      const isAdmin = actorId === 'p1';

      if (state.turnPhase === 'ready-to-roll') {
        state = intimateBoardModule.reduce(
          state,
          { type: 'roll-dice' },
          { playerId: actorId, isAdmin, players: DUO_PLAYERS, now: t }
        ).state;
        expect(state.lastDice).toBeGreaterThanOrEqual(1);
        expect(state.lastDice).toBeLessThanOrEqual(3);
      } else if (state.turnPhase === 'choose-fork') {
        sawFork = true;
        state = intimateBoardModule.reduce(
          state,
          { type: 'choose-fork', payload: { route: actorSeat === 'bottom' ? 'shortcut' : 'safe' } },
          { playerId: actorId, isAdmin, players: DUO_PLAYERS, now: t }
        ).state;
      } else if (state.turnPhase === 'resolve-event') {
        // 如果手上有反转卡则顺手测试使用
        if (state.items[actorSeat].includes('reverse')) {
          state = intimateBoardModule.reduce(
            state,
            { type: 'use-item', payload: { item: 'reverse' } },
            { playerId: actorId, isAdmin, players: DUO_PLAYERS, now: t }
          ).state;
          expect(state.activeEvent?.reversed).toBe(true);
        }
        state = intimateBoardModule.reduce(
          state,
          { type: 'complete-event' },
          { playerId: actorId, isAdmin, players: DUO_PLAYERS, now: t + 10 }
        ).state;
      }
      t += 100;
    }

    expect(sawFork).toBe(true);
    expect(state.stage).toBe('finished');
    expect(state.winnerSeat).toBeTruthy();
    const summary = intimateBoardModule.extractRecordSummary?.(state, DUO_PLAYERS);
    expect(summary?.winnerSummary).toContain('今晚 10 分钟全权指挥券');
  });
});
