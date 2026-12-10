import { describe, expect, it } from 'vitest';
import { guessWhoDuoModule } from './index.js';

const twoPlayers = [
  { id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true },
  { id: 'p2', name: '阿林', avatar: '🌙', isAdmin: false }
];

const soloPlayers = [{ id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true }];

describe('guess-who-duo module', () => {
  it('supports online 16-card mode with strict secret redaction and guess win flow', () => {
    let state = guessWhoDuoModule.createInitialState({
      players: twoPlayers,
      config: guessWhoDuoModule.defaultConfig,
      now: 1700000000000
    });

    expect(state.playMode).toBe('online');
    expect(state.cards.length).toBe(16);
    expect(state.stage).toBe('pick-secret');

    const cardA = state.cards[0]!;
    const cardB = state.cards[5]!;
    const wrongCard = state.cards[9]!;

    // p1 picks secret
    state = guessWhoDuoModule.reduce(
      state,
      { type: 'pick-secret', payload: { cardId: cardA.id } },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000001000 }
    ).state;

    // p2 should not see p1's secret
    const p2ViewBefore = guessWhoDuoModule.projectState(state, 'p2');
    expect(p2ViewBefore.secretLocked.bottom).toBe(true);
    expect(p2ViewBefore.secretLocked.top).toBe(false);
    expect(p2ViewBefore.mySecretCardId).toBeNull();
    expect(p2ViewBefore.revealedSecrets).toBeNull();
    expect(p2ViewBefore.splitBoards).toBeNull();

    // p2 picks secret -> playing
    state = guessWhoDuoModule.reduce(
      state,
      { type: 'pick-secret', payload: { cardId: cardB.id } },
      { playerId: 'p2', isAdmin: false, players: twoPlayers, now: 1700000002000 }
    ).state;
    expect(state.stage).toBe('playing');

    // Non-participant cannot mutate
    const outsiderRes = guessWhoDuoModule.reduce(
      state,
      { type: 'toggle-eliminate', payload: { cardId: wrongCard.id } },
      { playerId: 'outsider', isAdmin: false, players: twoPlayers, now: 1700000002500 }
    );
    expect(outsiderRes.toast?.level).toBe('warn');

    // Spectator sees no secrets or eliminated cards
    const specView = guessWhoDuoModule.projectState(state, 'outsider');
    expect(specView.viewerSeat).toBe('spectator');
    expect(specView.mySecretCardId).toBeNull();
    expect(specView.myEliminatedIds).toEqual([]);
    expect(specView.revealedSecrets).toBeNull();

    // p1 eliminates a card and makes a wrong guess -> passes turn to p2
    state = guessWhoDuoModule.reduce(
      state,
      { type: 'toggle-eliminate', payload: { cardId: state.cards[2]!.id } },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000003000 }
    ).state;
    const p2ViewMid = guessWhoDuoModule.projectState(state, 'p2');
    expect(p2ViewMid.remainingCounts.bottom).toBe(15);
    expect(p2ViewMid.myEliminatedIds).toEqual([]);

    const missRes = guessWhoDuoModule.reduce(
      state,
      { type: 'make-guess', payload: { cardId: wrongCard.id } },
      { playerId: 'p1', isAdmin: true, players: twoPlayers, now: 1700000004000 }
    );
    state = missRes.state;
    expect(state.stage).toBe('playing');
    expect(state.activeTurn).toBe('top');
    expect(state.boards.bottom.wrongGuesses).toBe(1);
    expect(state.boards.bottom.eliminatedIds).toContain(wrongCard.id);

    // p2 guesses p1's secret correctly -> finished
    const winRes = guessWhoDuoModule.reduce(
      state,
      { type: 'make-guess', payload: { cardId: cardA.id } },
      { playerId: 'p2', isAdmin: false, players: twoPlayers, now: 1700000005000 }
    );
    state = winRes.state;
    expect(winRes.ended).toBe(true);
    expect(state.stage).toBe('finished');
    expect(state.winnerSeat).toBe('top');
    expect(state.winReason).toBe('guessed');

    const finalView = guessWhoDuoModule.projectState(state, 'p1');
    expect(finalView.revealedSecrets).toEqual({ top: cardB.id, bottom: cardA.id });

    const summary = guessWhoDuoModule.extractRecordSummary?.(state, twoPlayers);
    expect(summary).toBeTruthy();
    expect(summary?.players.find((p) => p.playerSeatId === 'p2')?.isWinner).toBe(true);
  });

  it('supports split 12-card mode, random-secret, exhaustion loss and next-match', () => {
    let state = guessWhoDuoModule.createInitialState({
      players: soloPlayers,
      config: { ...guessWhoDuoModule.defaultConfig, maxWrongGuesses: 1 },
      now: 1700000010000
    });

    expect(state.playMode).toBe('split');
    expect(state.cards.length).toBe(12);

    // Rename partner in split mode
    state = guessWhoDuoModule.reduce(
      state,
      { type: 'rename-seat', payload: { seat: 'top', name: '小周' } },
      { playerId: 'p1', isAdmin: true, players: soloPlayers, now: 1700000010500 }
    ).state;
    expect(state.seats.top.name).toBe('小周');

    // Both seats pick random secrets
    state = guessWhoDuoModule.reduce(
      state,
      { type: 'random-secret', payload: { seat: 'bottom' } },
      { playerId: 'p1', isAdmin: true, players: soloPlayers, now: 1700000011000 }
    ).state;
    state = guessWhoDuoModule.reduce(
      state,
      { type: 'random-secret', payload: { seat: 'top' } },
      { playerId: 'p1', isAdmin: true, players: soloPlayers, now: 1700000012000 }
    ).state;
    expect(state.stage).toBe('playing');

    // Outsider cannot read splitBoards secrets
    const outsiderSplitView = guessWhoDuoModule.projectState(state, 'outsider');
    expect(outsiderSplitView.splitBoards).toBeNull();

    // Host can read splitBoards
    const hostSplitView = guessWhoDuoModule.projectState(state, 'p1');
    expect(hostSplitView.splitBoards).toBeTruthy();

    // Bottom guesses a wrong card with maxWrongGuesses = 1 -> top wins
    const wrongForTop = state.cards.find((c) => c.id !== state.boards.top.secretCardId)!;
    const loseRes = guessWhoDuoModule.reduce(
      state,
      { type: 'make-guess', payload: { seat: 'bottom', cardId: wrongForTop.id } },
      { playerId: 'p1', isAdmin: true, players: soloPlayers, now: 1700000013000 }
    );
    state = loseRes.state;
    expect(loseRes.ended).toBe(true);
    expect(state.winnerSeat).toBe('top');
    expect(state.winReason).toBe('opponent-exhausted');

    // Next match resets cleanly
    state = guessWhoDuoModule.reduce(
      state,
      { type: 'next-match' },
      { playerId: 'p1', isAdmin: true, players: soloPlayers, now: 1700000014000 }
    ).state;
    expect(state.stage).toBe('pick-secret');
    expect(state.matchNumber).toBe(2);
    expect(state.boards.top.secretCardId).toBeNull();
    expect(state.boards.bottom.secretCardId).toBeNull();
  });
});
