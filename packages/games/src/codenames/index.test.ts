import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { codenamesModule } from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐸', isAdmin: false },
  { id: 'p4', name: '丁', avatar: '🦁', isAdmin: false }
];

describe('codenamesModule', () => {
  it('锁定阵营前不泄露底色，锁定后仅队长可见底色；支持房主 force-skip-turn 防死锁', () => {
    let state = codenamesModule.createInitialState({
      players: PLAYERS,
      config: codenamesModule.defaultConfig,
      now: 1000
    });

    // setup 阶段不可看底色
    const setupView = codenamesModule.projectState(state, 'p1');
    expect(setupView.cards.every((c) => c.role === null)).toBe(true);

    // 随机分队并锁定
    state = codenamesModule.reduce(
      state,
      { type: 'randomize-teams' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    ).state;
    state = codenamesModule.reduce(
      state,
      { type: 'lock-teams' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1200 }
    ).state;
    expect(state.stage).toBe('clue');

    const redSpy = state.spymasters.red!;
    const redOp = PLAYERS.find(
      (p) => state.teams[p.id] === 'red' && p.id !== redSpy && p.id !== state.spymasters.blue
    );

    expect(codenamesModule.projectState(state, redSpy).cards.every((c) => c.role !== null)).toBe(
      true
    );
    if (redOp) {
      expect(
        codenamesModule.projectState(state, redOp.id).cards.every((c) => c.role === null)
      ).toBe(true);
    }

    const firstTeam = state.currentTeam;
    // 非房主不可强制跳过
    const blocked = codenamesModule.reduce(
      state,
      { type: 'force-skip-turn' },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 1300 }
    );
    expect(blocked.state.currentTeam).toBe(firstTeam);

    // 房主强制跳过切至对方出线索
    const skipped = codenamesModule.reduce(
      state,
      { type: 'force-skip-turn' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1400 }
    );
    expect(skipped.state.currentTeam).not.toBe(firstTeam);
    expect(skipped.state.stage).toBe('clue');
  });
});
