import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { flirtBluffModule } from './index.js';

const DUO_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true },
  { id: 'p2', name: '阿林', avatar: '🌙', isAdmin: false }
];

describe('flirt-bluff（真假诱惑）游戏引擎', () => {
  it('联机模式：严格隐藏命运底牌给测谎者，猜对反杀与猜错受挑逗筹码转移正确', () => {
    let state = flirtBluffModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        playMode: 'online',
        scene: 'both',
        maxTemperature: 'spicy',
        probeDurationSec: 20,
        targetRounds: 2,
        initialChips: 4
      },
      now: 1000
    });

    state = flirtBluffModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1100 }
    ).state;
    state = flirtBluffModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1200 }
    ).state;
    expect(state.stage).toBe('speaking');

    // 验证视角裁剪：p1(讲述者)看到底牌，p2(测谎者)与观战者看不到底牌
    const p1View = flirtBluffModule.projectState(state, 'p1');
    const p2View = flirtBluffModule.projectState(state, 'p2');
    const outsiderView = flirtBluffModule.projectState(state, 'ghost');
    expect(p1View.visibleSecretCard).toBe(state.secretCard);
    expect(p2View.visibleSecretCard).toBeNull();
    expect(p2View.secretHiddenForViewer).toBe(true);
    expect(outsiderView.visibleSecretCard).toBeNull();

    // 第 1 轮：讲述完成 → 测谎者故意猜错
    state = flirtBluffModule.reduce(
      state,
      { type: 'finish-speaking' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1300 }
    ).state;
    expect(state.stage).toBe('judging');

    const wrongGuess = state.secretCard === 'truth' ? 'lie' : 'truth';
    state = flirtBluffModule.reduce(
      state,
      { type: 'submit-guess', payload: { guess: wrongGuess } },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1400 }
    ).state;
    expect(state.stage).toBe('reveal');
    expect(state.chips).toEqual({ bottom: 5, top: 3 });
    expect(state.lastPenalty).toBeTruthy();

    // 第 2 轮：攻守互换，p1 猜对 p2 的底牌
    state = flirtBluffModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1500 }
    ).state;
    expect(state.tellerSeat).toBe('top');
    expect(state.guesserSeat).toBe('bottom');

    state = flirtBluffModule.reduce(
      state,
      { type: 'finish-speaking' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1600 }
    ).state;

    const rightGuess = state.secretCard;
    state = flirtBluffModule.reduce(
      state,
      { type: 'submit-guess', payload: { guess: rightGuess } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1700 }
    ).state;
    expect(state.chips).toEqual({ bottom: 6, top: 2 });
    expect(state.lastRecord?.guessedCorrectly).toBe(true);

    const endRes = flirtBluffModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1800 }
    );
    expect(endRes.ended).toBe(true);
    const summary = flirtBluffModule.extractRecordSummary?.(endRes.state, DUO_PLAYERS);
    expect(summary?.winnerSummary).toContain('小夏');
  });
});
