import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { tabooHeadModule } from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐸', isAdmin: false }
];

describe('tabooHeadModule', () => {
  it('参与者看不到自己卡面但可看他人卡面，非参与者看不到任何人的当前禁忌卡', () => {
    const state = tabooHeadModule.createInitialState({
      players: PLAYERS,
      config: tabooHeadModule.defaultConfig,
      now: 1000
    });

    const p1View = tabooHeadModule.projectState(state, 'p1');
    expect(p1View.mySlot.currentCard).toBeNull();
    expect(p1View.players.p2?.currentCard).not.toBeNull();

    const outsiderView = tabooHeadModule.projectState(state, 'outsider');
    for (const slot of Object.values(outsiderView.players)) {
      expect(slot.currentCard).toBeNull();
    }
  });
});
