import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  computePsychicBonus,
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
