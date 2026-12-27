import { describe, expect, it } from 'vitest';
import {
  applyStagePenaltyAction,
  deriveStagePenaltySuggestions,
  STAGE_PENALTY_SUPPORTED_GAMES
} from './stagePenalty.js';

describe('stagePenalty 通用全站惩罚池联动', () => {
  it('覆盖全部 11 款非内置惩罚玩法', () => {
    expect(STAGE_PENALTY_SUPPORTED_GAMES.size).toBe(11);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('undercover')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('one-night-werewolf')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('fake-artist')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('taboo-head')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('wavelength')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('most-likely')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('tall-tales')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('duo-sync')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('secret-missions')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('minority-night')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('who-said-it')).toBe(true);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('number-bomb')).toBe(false);
    expect(STAGE_PENALTY_SUPPORTED_GAMES.has('party-toolbox')).toBe(false);
  });

  it('能从各玩法阶段推导受罚候选人（出局、落败阵营、票王、独狼点名、默契翻车、垫底）', () => {
    const players = [
      { id: 'p1', name: '甲' },
      { id: 'p2', name: '乙' },
      { id: 'p3', name: '丙' },
      { id: 'p4', name: '丁' }
    ];

    expect(
      deriveStagePenaltySuggestions(
        'undercover',
        { stage: 'round-result', rounds: [{ eliminatedPlayerId: 'p2' }] },
        players
      ).suggestedTargets
    ).toEqual([{ playerId: 'p2', reason: '本轮被投出局' }]);

    expect(
      deriveStagePenaltySuggestions(
        'one-night-werewolf',
        {
          stage: 'finished',
          winningTeams: ['village'],
          eliminatedPlayerIds: ['p3'],
          currentRoles: { p1: 'seer', p2: 'werewolf', p3: 'minion', p4: 'tanner' }
        },
        players
      ).suggestedTargets.map((t) => t.playerId)
    ).toEqual(['p3', 'p2', 'p4']);

    expect(
      deriveStagePenaltySuggestions(
        'fake-artist',
        {
          stage: 'finished',
          winner: 'artists',
          fakePlayerId: 'p3',
          turnOrder: ['p1', 'p2', 'p3', 'p4']
        },
        players
      ).suggestedTargets
    ).toEqual([{ playerId: 'p3', reason: '画作卧底落败' }]);

    expect(
      deriveStagePenaltySuggestions(
        'most-likely',
        { stage: 'round-result', lastRoundResult: { isAllAbstain: false, winnerIds: ['p2'] } },
        players
      ).suggestedTargets
    ).toEqual([{ playerId: 'p2', reason: '本轮票王' }]);

    expect(
      deriveStagePenaltySuggestions(
        'minority-night',
        {
          stage: 'round-result',
          lastRoundSummary: { voided: false, loneWolfTargetId: 'p4' }
        },
        players
      ).suggestedTargets
    ).toEqual([{ playerId: 'p4', reason: '被独狼暴击点名' }]);

    expect(
      deriveStagePenaltySuggestions(
        'duo-sync',
        {
          stage: 'round-result',
          lastRoundResult: {
            skipped: false,
            incomplete: false,
            matched: false,
            duoIds: ['p1', 'p2']
          }
        },
        players
      ).suggestedTargets.map((t) => t.playerId)
    ).toEqual(['p1', 'p2']);

    expect(
      deriveStagePenaltySuggestions(
        'who-said-it',
        {
          stage: 'finished',
          seatOrder: ['p1', 'p2', 'p3', 'p4'],
          scores: { p1: 3, p2: 2, p3: 0, p4: 1 }
        },
        players
      ).suggestedTargets
    ).toEqual([{ playerId: 'p3', reason: '终局积分垫底' }]);
  });

  it('抽卡、换题、切非饮酒替代、改抽真心话与确认/跳过均正确更新去重记录与活跃惩罚', () => {
    const players = [
      { id: 'p1', name: '甲' },
      { id: 'p2', name: '乙' }
    ];
    const base = {
      gameId: 'most-likely' as const,
      players,
      usedPenaltyIds: [] as string[],
      customPenalties: ['本桌定制罚酒口令'],
      nonAlcohol: false,
      activePenalty: null,
      now: 1000
    };

    const draw1 = applyStagePenaltyAction(base, {
      type: 'stage-penalty:draw',
      payload: { targetPlayerId: 'p2' }
    });
    expect(draw1.ok).toBe(true);
    expect(draw1.activePenalty?.targetPlayerId).toBe('p2');
    expect(draw1.usedPenaltyIds.length).toBe(1);

    const toggled = applyStagePenaltyAction(
      { ...base, usedPenaltyIds: draw1.usedPenaltyIds, activePenalty: draw1.activePenalty },
      { type: 'stage-penalty:toggle-non-alcohol' }
    );
    expect(toggled.ok).toBe(true);
    expect(toggled.nonAlcohol).toBe(true);

    const rerolled = applyStagePenaltyAction(
      {
        ...base,
        usedPenaltyIds: toggled.usedPenaltyIds,
        nonAlcohol: toggled.nonAlcohol,
        activePenalty: toggled.activePenalty
      },
      { type: 'stage-penalty:reroll' }
    );
    expect(rerolled.ok).toBe(true);
    expect(rerolled.activePenalty?.itemId).not.toBe(draw1.activePenalty?.itemId);

    const truth = applyStagePenaltyAction(
      {
        ...base,
        usedPenaltyIds: rerolled.usedPenaltyIds,
        activePenalty: rerolled.activePenalty
      },
      { type: 'stage-penalty:draw-truth' }
    );
    expect(truth.ok).toBe(true);
    expect(truth.activePenalty?.source).toBe('truth');
    expect(truth.activePenalty?.category).toBe('truth');

    const resolved = applyStagePenaltyAction(
      {
        ...base,
        usedPenaltyIds: truth.usedPenaltyIds,
        activePenalty: truth.activePenalty
      },
      { type: 'stage-penalty:resolve', payload: { skipped: false } }
    );
    expect(resolved.ok).toBe(true);
    expect(resolved.activePenalty).toBeNull();
  });
});
