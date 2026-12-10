import { describe, expect, it } from 'vitest';
import { microDuelsModule, simulatePuckFlick } from './index.js';

const twoPlayers = [
  { id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true },
  { id: 'p2', name: '阿林', avatar: '🌙', isAdmin: false }
];

const soloPlayers = [{ id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true }];

describe('micro-duels module', () => {
  it('runs online heartbeat + reaction foul to match victory and penalty flow', () => {
    let state = microDuelsModule.createInitialState({
      players: twoPlayers,
      config: { ...microDuelsModule.defaultConfig, targetWins: 2, modePool: 'heartbeat' },
      now: 1700000100000
    });

    expect(state.playMode).toBe('online');
    expect(state.stage).toBe('ready');
    expect(state.currentMinigame).toBe('heartbeat');

    // Outsider blocked
    const outsiderRes = microDuelsModule.reduce(
      state,
      { type: 'start-round' },
      { playerId: 'outsider', isAdmin: false, players: twoPlayers, now: 1700000100500 }
    );
    expect(outsiderRes.toast?.level).toBe('warn');
    expect(outsiderRes.state.stage).toBe('ready');

    // Start round 1 (heartbeat)
    state = microDuelsModule.reduce(
      state,
      { type: 'start-round' },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000101000 }
    ).state;
    expect(state.stage).toBe('playing');

    // p1 submits 5180ms; p2 should not see p1's exact value before submitting
    state = microDuelsModule.reduce(
      state,
      { type: 'submit-heartbeat', payload: { elapsedMs: 5180 } },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000106000 }
    ).state;
    const p2View = microDuelsModule.projectState(state, 'p2');
    expect(p2View.heartbeat?.submitted.bottom).toBe(true);
    expect(p2View.heartbeat?.revealedValues.bottom).toBeNull();

    // p2 submits 5500ms -> bottom wins round 1
    state = microDuelsModule.reduce(
      state,
      { type: 'submit-heartbeat', payload: { elapsedMs: 5500 } },
      { playerId: 'p2', isAdmin: false, players: twoPlayers, now: 1700000107000 }
    ).state;
    expect(state.stage).toBe('round-result');
    expect(state.lastRoundWinner).toBe('bottom');
    expect(state.wins.bottom).toBe(1);

    // Next round -> switch to reaction
    state = microDuelsModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000108000 }
    ).state;
    state = microDuelsModule.reduce(
      state,
      { type: 'switch-minigame', payload: { minigame: 'reaction' } },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000108500 }
    ).state;
    state = microDuelsModule.reduce(
      state,
      { type: 'start-round' },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000109000 }
    ).state;

    // p2 fouls -> bottom wins round 2 and reaches targetWins=2 -> penalty stage
    state = microDuelsModule.reduce(
      state,
      { type: 'submit-reaction', payload: { foul: true } },
      { playerId: 'p2', isAdmin: false, players: twoPlayers, now: 1700000110000 }
    ).state;
    expect(state.stage).toBe('penalty');
    expect(state.matchWinner).toBe('bottom');
    expect(state.penaltyLoser).toBe('top');
    expect(state.penaltyCard).toBeTruthy();
    expect(state.penaltyRerollsLeft).toBe(2);

    // Reroll penalty card once
    const firstCardId = state.penaltyCard!.id;
    state = microDuelsModule.reduce(
      state,
      { type: 'reroll-penalty' },
      { playerId: 'p2', isAdmin: false, players: twoPlayers, now: 1700000111000 }
    ).state;
    expect(state.penaltyRerollsLeft).toBe(1);
    expect(state.penaltyCard?.id).not.toBe(firstCardId);

    // Complete penalty -> finished
    const endRes = microDuelsModule.reduce(
      state,
      { type: 'complete-penalty' },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000112000 }
    );
    expect(endRes.ended).toBe(true);
    expect(endRes.state.stage).toBe('finished');

    const summary = microDuelsModule.extractRecordSummary?.(endRes.state, twoPlayers);
    expect(summary).toBeTruthy();
    expect(summary?.players.find((p) => p.playerSeatId === 'p1')?.isWinner).toBe(true);
  });

  it('plays territory 4x4 grid with 3-in-a-row line bonus and online puck flick', () => {
    // Verify puck flick straight into top goal from center
    const sim = simulatePuckFlick(50, 70, -90, 1);
    expect(sim.scoredBy).toBe('bottom');
    expect(sim.trail.length).toBeGreaterThan(2);

    let state = microDuelsModule.createInitialState({
      players: twoPlayers,
      config: { ...microDuelsModule.defaultConfig, targetWins: 2, modePool: 'territory' },
      now: 1700000200000
    });
    state = microDuelsModule.reduce(
      state,
      { type: 'start-round' },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000201000 }
    ).state;

    // Fill all 16 cells alternating
    for (let i = 0; i < 16; i += 1) {
      const turn = state.territory!.activeTurn;
      const actor = turn === 'bottom' ? 'p1' : 'p2';
      state = microDuelsModule.reduce(
        state,
        { type: 'claim-cell', payload: { index: i } },
        { playerId: actor, isAdmin: actor === 'p1', players: twoPlayers, now: 1700000202000 + i }
      ).state;
    }
    expect(state.stage).toBe('round-result');
    expect(state.history.length).toBe(1);

    // Next round -> switch to puck and score 2 goals
    state = microDuelsModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000203000 }
    ).state;
    state = microDuelsModule.reduce(
      state,
      { type: 'switch-minigame', payload: { minigame: 'puck' } },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000203500 }
    ).state;
    state = microDuelsModule.reduce(
      state,
      { type: 'start-round' },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000204000 }
    ).state;

    // Top starts round 2 (even round) -> shoots down (+90 deg) into bottom goal
    state = microDuelsModule.reduce(
      state,
      { type: 'flick-puck', payload: { angleDeg: 90, power: 1 } },
      { playerId: 'p2', isAdmin: false, players: twoPlayers, now: 1700000205000 }
    ).state;
    expect(state.puck?.scores.top).toBe(1);
  });

  it('supports split local resolution and seat rename', () => {
    let state = microDuelsModule.createInitialState({
      players: soloPlayers,
      config: { ...microDuelsModule.defaultConfig, targetWins: 1, modePool: 'puck' },
      now: 1700000300000
    });
    expect(state.playMode).toBe('split');

    state = microDuelsModule.reduce(
      state,
      { type: 'rename-seat', payload: { seat: 'top', name: '小周' } },
      { playerId: 'p1', isAdmin: true, players: soloPlayers, now: 1700000300500 }
    ).state;
    expect(state.seats.top.name).toBe('小周');

    state = microDuelsModule.reduce(
      state,
      { type: 'start-round' },
      { playerId: 'p1', isAdmin: true, players: soloPlayers, now: 1700000301000 }
    ).state;
    state = microDuelsModule.reduce(
      state,
      {
        type: 'resolve-local-round',
        payload: { winnerSeat: 'top', summaryText: '小周 3:1 冰球胜出' }
      },
      { playerId: 'p1', isAdmin: true, players: soloPlayers, now: 1700000302000 }
    ).state;
    expect(state.stage).toBe('penalty');
    expect(state.matchWinner).toBe('top');
    expect(state.penaltyLoser).toBe('bottom');

    // draw-penalty must not bypass reroll limit when a card is already drawn
    const originalCardId = state.penaltyCard?.id;
    const afterRedraw = microDuelsModule.reduce(
      state,
      { type: 'draw-penalty' },
      { playerId: 'p1', isAdmin: true, players: soloPlayers, now: 1700000303000 }
    ).state;
    expect(afterRedraw.penaltyCard?.id).toBe(originalCardId);
    expect(afterRedraw.penaltyRerollsLeft).toBe(2);
  });

  it('ignores non-finite reactionMs when foul is false', () => {
    let state = microDuelsModule.createInitialState({
      players: twoPlayers,
      config: { ...microDuelsModule.defaultConfig, modePool: 'reaction' },
      now: 1700000400000
    });
    state = microDuelsModule.reduce(
      state,
      { type: 'start-round' },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000401000 }
    ).state;

    const afterInvalid = microDuelsModule.reduce(
      state,
      { type: 'submit-reaction', payload: { reactionMs: Number.NaN, foul: false } },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000402000 }
    ).state;
    expect(afterInvalid.reaction?.submissions.bottom).toBeNull();
  });
});
