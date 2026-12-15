import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  computePsychicBonus,
  wavelengthConfigSchema,
  wavelengthSpectrumKey,
  resolveWavelengthRounds,
  scoreWavelengthGuess,
  wavelengthModule,
  type WavelengthInitSeed
} from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐸', isAdmin: false }
];

const SEED: WavelengthInitSeed = {
  origin: 'builtin',
  themeLabel: '经典生活',
  spectrums: [
    { left: '冷', right: '热', category: '经典生活' },
    { left: '被高估', right: '被低估', category: '脑洞哲学' },
    { left: '便宜货', right: '奢侈品', category: '经典生活' },
    { left: '无聊', right: '刺激', category: '情感社交' }
  ]
};

describe('wavelengthModule', () => {
  it('仅房主可跳过出题，不影响已有计分，中途换人、末轮结束均不揭晓跳过的靶心', () => {
    const host = { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1000 };
    const guest = { ...host, playerId: 'p2', isAdmin: false };
    const initial = wavelengthModule.createInitialState({
      players: PLAYERS,
      config: { ...wavelengthModule.defaultConfig, roundMode: 'manual', rounds: 3 },
      now: 0,
      seed: SEED
    });
    const skip = { type: 'skip-clue' } as const;
    const guessing = wavelengthModule.reduce(
      initial,
      { type: 'submit-clue', payload: { clue: '晴天' } },
      host
    ).state;
    expect(wavelengthModule.reduce(guessing, skip, host).state).toBe(guessing);
    const guessed = wavelengthModule.reduce(
      guessing,
      { type: 'submit-guess', payload: { value: guessing.targetValue } },
      guest
    ).state;
    const reveal = wavelengthModule.reduce(guessed, { type: 'reveal-now' }, host).state;
    expect(wavelengthModule.reduce(reveal, skip, host).state).toBe(reveal);
    const second = wavelengthModule.reduce(reveal, { type: 'next-round' }, host).state;
    expect(wavelengthModule.reduce(second, skip, guest).state).toBe(second);
    const third = wavelengthModule.reduce(second, skip, host).state;
    expect(third).toMatchObject({
      currentRound: 3,
      stage: 'clue',
      psychicId: 'p3',
      currentSpectrum: SEED.spectrums[2],
      guesses: {},
      phaseEndsAt: null
    });
    expect(wavelengthModule.projectState(third, 'p2').targetValue).toBeNull();
    expect(wavelengthModule.projectState(third, 'p3').targetValue).toBe(third.targetValue);
    const result = wavelengthModule.reduce(third, skip, host);
    expect(result.ended).toBe(true);
    expect(result.state).toMatchObject({
      stage: 'finished',
      scores: { p1: 3, p2: 4, p3: 0 },
      bullseyeCounts: reveal.bullseyeCounts,
      leaderboard: reveal.leaderboard
    });
    expect(result.state.history).toEqual(reveal.history);
    for (const p of PLAYERS) {
      expect(wavelengthModule.projectState(result.state, p.id).targetValue).toBeNull();
    }
    expect(wavelengthModule.extractRecordSummary?.(result.state, PLAYERS)?.result).toMatchObject({
      roundsPlayed: 1
    });
  });

  it('计分函数与心灵感应者奖励分计算正确', () => {
    expect(scoreWavelengthGuess(50, 50)).toBe(4);
    expect(scoreWavelengthGuess(54, 50)).toBe(4);
    expect(scoreWavelengthGuess(46, 50)).toBe(4);
    expect(scoreWavelengthGuess(55, 50)).toBe(3);
    expect(scoreWavelengthGuess(61, 50)).toBe(3);
    expect(scoreWavelengthGuess(62, 50)).toBe(2);
    expect(scoreWavelengthGuess(69, 50)).toBe(2);
    expect(scoreWavelengthGuess(70, 50)).toBe(0);

    expect(computePsychicBonus(4)).toBe(3);
    expect(computePsychicBonus(3)).toBe(2);
    expect(computePsychicBonus(2)).toBe(1);
    expect(computePsychicBonus(0)).toBe(0);
  });

  it('视角裁剪严格隐藏目标刻度与未揭晓猜测', () => {
    const state = wavelengthModule.createInitialState({
      players: PLAYERS,
      config: { rounds: 2, targetMode: 'classic', theme: '', guessSeconds: 60, allowReroll: true },
      now: 1000,
      seed: SEED
    });

    const psychicView = wavelengthModule.projectState(state, 'p1');
    const guesserView = wavelengthModule.projectState(state, 'p2');
    const outsiderView = wavelengthModule.projectState(state, 'outsider');

    expect(psychicView.targetValue).toBeTypeOf('number');
    expect(guesserView.targetValue).toBeNull();
    expect(outsiderView.targetValue).toBeNull();
  });

  it('支持换光谱（每轮限 1 次）、提交线索、全员锁定自动揭晓及轮换下一轮结束', () => {
    let state = wavelengthModule.createInitialState({
      players: PLAYERS,
      config: { rounds: 2, targetMode: 'classic', theme: '', guessSeconds: 60, allowReroll: true },
      now: 1000,
      seed: SEED
    });

    expect(state.psychicId).toBe('p1');
    expect(state.currentSpectrum.left).toBe('冷');

    // 非出题人不能换光谱
    const deniedReroll = wavelengthModule.reduce(
      state,
      { type: 'reroll-spectrum' },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 1100 }
    );
    expect(deniedReroll.state.currentSpectrum.left).toBe('冷');

    // 出题人换光谱成功，第二次被拦截
    state = wavelengthModule.reduce(
      state,
      { type: 'reroll-spectrum' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1200 }
    ).state;
    expect(state.currentSpectrum.left).toBe('被高估');
    expect(state.rerollUsedInRound).toBe(1);

    state = wavelengthModule.reduce(
      state,
      { type: 'reroll-spectrum' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1300 }
    ).state;
    expect(state.currentSpectrum.left).toBe('被高估');

    // 锁定已知 targetValue 便于断言计分
    state = { ...state, targetValue: 60 };

    // 提交线索进入 guessing
    state = wavelengthModule.reduce(
      state,
      { type: 'submit-clue', payload: { clue: '深夜的泡面' } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 2000 }
    ).state;
    expect(state.stage).toBe('guessing');
    expect(state.clue).toBe('深夜的泡面');
    expect(state.phaseEndsAt).toBe(62000);

    // p2 提交猜测（距离 2 -> 4 分），此时尚未全员锁定
    state = wavelengthModule.reduce(
      state,
      { type: 'submit-guess', payload: { value: 62 } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 3000 }
    ).state;
    expect(state.stage).toBe('guessing');
    expect(wavelengthModule.projectState(state, 'p3').myGuess).toBeNull();
    expect(wavelengthModule.projectState(state, 'p2').myGuess).toBe(62);

    // p3 提交猜测（距离 15 -> 2 分），全员锁定自动揭晓
    state = wavelengthModule.reduce(
      state,
      { type: 'submit-guess', payload: { value: 75 } },
      { playerId: 'p3', isAdmin: false, players: PLAYERS, now: 4000 }
    ).state;
    expect(state.stage).toBe('reveal');
    expect(state.scores.p2).toBe(4);
    expect(state.scores.p3).toBe(2);
    expect(state.scores.p1).toBe(3); // 最高猜分 4 -> 出题人 +3
    expect(state.bullseyeCounts.p2).toBe(1);

    // 进入第 2 轮，心灵感应者轮换为 p2
    state = wavelengthModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 5000 }
    ).state;
    expect(state.stage).toBe('clue');
    expect(state.currentRound).toBe(2);
    expect(state.psychicId).toBe('p2');

    state = { ...state, targetValue: 30 };
    state = wavelengthModule.reduce(
      state,
      { type: 'submit-clue', payload: { clue: '刚醒的周一' } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 6000 }
    ).state;

    // 仅 p1 提交，触发超时结算
    state = wavelengthModule.reduce(
      state,
      { type: 'submit-guess', payload: { value: 30 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 7000 }
    ).state;

    state = wavelengthModule.reduce(
      state,
      { type: 'timeout-guess', payload: { expectedRound: 2 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 66000 }
    ).state;
    expect(state.stage).toBe('reveal');
    expect(state.scores.p1).toBe(7); // 3 + 4
    expect(state.scores.p2).toBe(7); // 4 + 3
    expect(state.scores.p3).toBe(2); // 未作答 +0

    // 结束游戏
    const endRes = wavelengthModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 67000 }
    );
    expect(endRes.ended).toBe(true);
    expect(endRes.state.stage).toBe('finished');

    const summary = wavelengthModule.extractRecordSummary?.(endRes.state, PLAYERS);
    expect(summary?.winnerSummary).toBe('甲、乙 夺冠');
  });
});

describe('波长开局轮数', () => {
  it('旧配置按显式轮数，新房按人数，手动上限 24，自动档忽略旧数值', () => {
    expect(resolveWavelengthRounds(wavelengthConfigSchema.parse({}), 8).rounds).toBe(8);
    expect(resolveWavelengthRounds({ rounds: 5 }, 8)).toMatchObject({ mode: 'manual', rounds: 5 });
    expect(
      resolveWavelengthRounds({ roundMode: 'quick', rounds: 9, allowReroll: false }, 8)
    ).toMatchObject({ rounds: 4, spectrumCount: 4 });
    expect(resolveWavelengthRounds({ roundMode: 'manual', rounds: 24 }, 2).spectrumCount).toBe(48);
    for (const rounds of [0, 1.5, 25])
      expect(wavelengthConfigSchema.safeParse({ rounds }).success).toBe(false);
  });

  it.each(['reroll-spectrum', 'skip-clue'] as const)('%s 取到本地补题时切换来源', (type) => {
    const first = SEED.spectrums[0]!;
    const initial = wavelengthModule.createInitialState({
      players: PLAYERS,
      now: 0,
      config: wavelengthModule.defaultConfig,
      seed: {
        ...SEED,
        origin: 'ai',
        aiSpectrumCount: 2,
        used: new Set([wavelengthSpectrumKey(first)])
      }
    });
    expect(initial.currentSpectrum).toEqual(SEED.spectrums[1]);
    expect(wavelengthModule.projectState(initial, 'p2').origin).toBe('ai');
    const { state } = wavelengthModule.reduce(
      initial,
      { type },
      {
        players: PLAYERS,
        playerId: 'p1',
        isAdmin: true,
        now: 1
      }
    );
    expect(state.currentSpectrum).toEqual(SEED.spectrums[2]);
    const view = wavelengthModule.projectState(state, 'p2');
    expect(view.origin).toBe('builtin');
    expect(view).not.toHaveProperty('aiSpectrumCount');
  });

  it.each([
    [8, 'standard', 8, 31],
    [12, 'extended', 24, 94],
    [2, 'extended', 4, 14],
    [2, 'manual', 24, 84]
  ] as const)('%i 人 %s 轮换且每轮换题，全员命中并列夺冠', (count, roundMode, total, score) => {
    const players = Array.from({ length: count }, (_, i) => ({
      ...PLAYERS[1]!,
      id: String(i),
      name: `席位${i}`,
      isAdmin: i === 0
    }));
    const actor = (playerId: string) => ({ players, playerId, isAdmin: playerId === '0', now: 10 });
    let state = wavelengthModule.createInitialState({
      players,
      now: 1,
      config: {
        ...wavelengthModule.defaultConfig,
        roundMode,
        ...(roundMode === 'manual' ? { rounds: total } : {}),
        targetMode: count === 2 ? 'couple_meter' : 'classic'
      },
      seed: {
        spectrums: [
          { left: '冷', right: '热' },
          { left: '热', right: '冷' }
        ]
      }
    });
    expect(state.totalRounds).toBe(total);
    const seen = new Set<string>();
    for (let i = 0; i < total; i++) {
      expect(state.psychicId).toBe(String(i % count));
      const psychic = actor(state.psychicId);
      seen.add(wavelengthSpectrumKey(state.currentSpectrum));
      state = wavelengthModule.reduce(state, { type: 'reroll-spectrum' }, psychic).state;
      seen.add(wavelengthSpectrumKey(state.currentSpectrum));
      expect(wavelengthModule.reduce(state, { type: 'reroll-spectrum' }, psychic).state).toBe(
        state
      );
      state = wavelengthModule.reduce(
        state,
        { type: 'submit-clue', payload: { clue: '私密暗示', targetValue: 81 } },
        psychic
      ).state;
      if (count === 2) expect(state.targetValue).toBe(81);
      expect(wavelengthModule.reduce(state, { type: 'next-round' }, psychic).state).toBe(state);
      expect(
        wavelengthModule.reduce(
          state,
          { type: 'timeout-guess', payload: { expectedRound: i + 1 } },
          psychic
        ).state
      ).toBe(state);
      expect(
        wavelengthModule.reduce(
          state,
          { type: 'timeout-guess', payload: { expectedRound: i } },
          { ...psychic, now: 99999 }
        ).state
      ).toBe(state);
      for (const { id } of players)
        if (id !== psychic.playerId)
          state = wavelengthModule.reduce(
            state,
            { type: 'submit-guess', payload: { value: state.targetValue } },
            actor(id)
          ).state;
      expect(state.stage).toBe('reveal');
      expect(wavelengthModule.reduce(state, { type: 'reveal-now' }, psychic).state).toBe(state);
      state = wavelengthModule.reduce(state, { type: 'next-round' }, psychic).state;
    }
    expect(seen.size).toBe(total * 2);
    expect(state.stage).toBe('finished');
    expect(state.history).toHaveLength(total);
    expect(Object.values(state.scores)).toEqual(Array(count).fill(score));
    const record = wavelengthModule.extractRecordSummary!(state, players)!;
    expect(record.players.every((p) => p.isWinner)).toBe(true);
    expect(JSON.stringify(record)).not.toContain('私密暗示');
    if (count === 2) expect(JSON.stringify(record)).not.toContain('targetValue');
  });
});
