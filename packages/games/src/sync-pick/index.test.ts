import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { computeSyncRate, syncPickModule } from './index.js';

const DUO_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '阿林', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '小鹿', avatar: '🐰', isAdmin: false }
];

const SOLO_PLAYER: GamePlayerSeed[] = [{ id: 'p1', name: '阿林', avatar: '🦊', isAdmin: true }];

describe('syncPickModule', () => {
  it('双人联机模式：盲选阶段严格裁剪对方选择，双方锁定后翻牌计分', () => {
    let state = syncPickModule.createInitialState({
      players: DUO_PLAYERS,
      config: { ...syncPickModule.defaultConfig, rounds: 3, subMode: 'sync', playMode: 'auto' },
      now: 1000
    });

    expect(state.resolvedPlayMode).toBe('online');
    expect(state.stage).toBe('picking');

    // p1 锁定选择 A
    state = syncPickModule.reduce(
      state,
      { type: 'submit-choice', payload: { pick: 'A' } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1100 }
    ).state;

    // 裁剪验证：p1 可见自己的提交，p2 看不到 p1 选了什么，只能看到 top 已锁
    const p1View = syncPickModule.projectState(state, 'p1');
    const p2View = syncPickModule.projectState(state, 'p2');
    expect(p1View.lockedSeatIds).toEqual(['top']);
    expect(p1View.mySubmission?.pick).toBe('A');
    expect(p2View.lockedSeatIds).toEqual(['top']);
    expect(p2View.mySubmission).toBeNull();
    expect(p2View.lastRoundResult).toBeNull();

    // p2 锁定选择 A -> 自动进入 reveal
    state = syncPickModule.reduce(
      state,
      { type: 'submit-choice', payload: { pick: 'A' } },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1200 }
    ).state;

    expect(state.stage).toBe('reveal');
    expect(state.lastRoundResult?.matched).toBe(true);
    expect(state.totalScore).toBe(10);
    expect(state.currentStreak).toBe(1);
    expect(computeSyncRate(state.totalScore, state.maxPossibleScore)).toBe(100);
  });

  it('猜 TA 选什么模式：必须同时提交自己选择与猜测对方选择，互猜正确得满分', () => {
    let state = syncPickModule.createInitialState({
      players: DUO_PLAYERS,
      config: { ...syncPickModule.defaultConfig, rounds: 3, subMode: 'guess', playMode: 'online' },
      now: 1000
    });

    // 缺少 guessPartner 会提示警告且不锁定
    const warnRes = syncPickModule.reduce(
      state,
      { type: 'submit-choice', payload: { pick: 'A' } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1100 }
    );
    expect(warnRes.toast?.level).toBe('warn');
    expect(Object.keys(warnRes.state.submissions)).toHaveLength(0);

    // 双方完整提交且互猜命中
    state = syncPickModule.reduce(
      state,
      { type: 'submit-choice', payload: { pick: 'A', guessPartner: 'B' } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1200 }
    ).state;
    state = syncPickModule.reduce(
      state,
      { type: 'submit-choice', payload: { pick: 'B', guessPartner: 'A' } },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1300 }
    ).state;

    expect(state.stage).toBe('reveal');
    expect(state.lastRoundResult?.topGuessedRight).toBe(true);
    expect(state.lastRoundResult?.bottomGuessedRight).toBe(true);
    expect(state.lastRoundResult?.roundScore).toBe(20);
    expect(state.currentStreak).toBe(1);
  });

  it('单机 180° 分屏模式：1 人开局自动启用分屏，单方锁定后隐藏选项防止偷看', () => {
    let state = syncPickModule.createInitialState({
      players: SOLO_PLAYER,
      config: { ...syncPickModule.defaultConfig, rounds: 3, playMode: 'auto' },
      now: 1000
    });

    expect(state.resolvedPlayMode).toBe('split');

    // 支持改名
    state = syncPickModule.reduce(
      state,
      { type: 'rename-seat', payload: { seatId: 'top', name: '小橘' } },
      { playerId: 'p1', isAdmin: true, players: SOLO_PLAYER, now: 1050 }
    ).state;
    expect(state.seats[0].name).toBe('小橘');

    // 上方先盲选锁定
    state = syncPickModule.reduce(
      state,
      { type: 'submit-choice', payload: { seatId: 'top', pick: 'B' } },
      { playerId: 'p1', isAdmin: true, players: SOLO_PLAYER, now: 1100 }
    ).state;

    const view = syncPickModule.projectState(state, 'p1');
    expect(view.lockedSeatIds).toEqual(['top']);
    expect(view.mySubmission).toBeNull();

    // 下方锁定后立即翻牌
    state = syncPickModule.reduce(
      state,
      { type: 'submit-choice', payload: { seatId: 'bottom', pick: 'A' } },
      { playerId: 'p1', isAdmin: true, players: SOLO_PLAYER, now: 1200 }
    ).state;

    expect(state.stage).toBe('reveal');
    expect(state.lastRoundResult?.matched).toBe(false);
    expect(state.totalScore).toBe(0);
  });

  it('支持换题与完整结算及 AI 报告写入', () => {
    let state = syncPickModule.createInitialState({
      players: DUO_PLAYERS,
      config: { ...syncPickModule.defaultConfig, rounds: 3, enableAiReport: true },
      now: 1000
    });

    const firstPrompt = state.currentQuestion.prompt;
    state = syncPickModule.reduce(
      state,
      { type: 'reroll-question' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1050 }
    ).state;
    expect(state.rerollUsedInRound).toBe(1);
    expect(state.currentQuestion.prompt).not.toBe(firstPrompt);

    // 跑完 3 轮
    for (let r = 1; r <= 3; r += 1) {
      state = syncPickModule.reduce(
        state,
        { type: 'submit-choice', payload: { pick: 'A' } },
        { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1000 + r * 100 }
      ).state;
      state = syncPickModule.reduce(
        state,
        { type: 'submit-choice', payload: { pick: 'A' } },
        { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1050 + r * 100 }
      ).state;
      const adv = syncPickModule.reduce(
        state,
        { type: 'next-round' },
        { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1090 + r * 100 }
      );
      state = adv.state;
      if (r === 3) {
        expect(adv.ended).toBe(true);
      }
    }

    expect(state.stage).toBe('finished');
    expect(state.aiReport.status).toBe('loading');

    state = syncPickModule.reduce(
      state,
      {
        type: 'set-ai-report',
        payload: {
          status: 'ready',
          relationTag: '灵魂共振 · 天作之合',
          summary: '你们在三轮选择中完全一致，默契满分',
          highlight: '继续保持这份同频',
          origin: 'ai'
        }
      },
      { playerId: 'system', isAdmin: true, players: DUO_PLAYERS, now: 2000 }
    ).state;

    expect(state.aiReport.status).toBe('ready');
    const summary = syncPickModule.extractRecordSummary?.(state, DUO_PLAYERS);
    expect(summary?.winnerSummary).toContain('100%');
    expect(summary?.topicSummary).toContain('3 题');
  });

  it('旁观者无权换题，且战绩统计中旁观者记为观战与 0 分', () => {
    const players = [...DUO_PLAYERS, { id: 'p3', name: '路人', avatar: '👀', isAdmin: false }];
    let state = syncPickModule.createInitialState({
      players,
      config: {
        ...syncPickModule.defaultConfig,
        subMode: 'sync',
        rounds: 3,
        playMode: 'online',
        allowReroll: true
      },
      now: 1000
    });

    const initialPrompt = state.currentQuestion.prompt;
    const deniedReroll = syncPickModule.reduce(
      state,
      { type: 'reroll-question' },
      { playerId: 'p3', isAdmin: false, players, now: 1050 }
    );
    expect(deniedReroll.state.currentQuestion.prompt).toBe(initialPrompt);
    expect(deniedReroll.toast?.level).toBe('warn');

    for (let r = 1; r <= 3; r += 1) {
      state = syncPickModule.reduce(
        state,
        { type: 'submit-choice', payload: { pick: 'A' } },
        { playerId: 'p1', isAdmin: true, players, now: 1100 + r * 100 }
      ).state;
      state = syncPickModule.reduce(
        state,
        { type: 'submit-choice', payload: { pick: 'A' } },
        { playerId: 'p2', isAdmin: false, players, now: 1120 + r * 100 }
      ).state;
      state = syncPickModule.reduce(
        state,
        { type: 'next-round' },
        { playerId: 'p1', isAdmin: true, players, now: 1150 + r * 100 }
      ).state;
    }

    const summary = syncPickModule.extractRecordSummary?.(state, players);
    expect(summary).toBeTruthy();
    const spectator = summary?.players.find((p) => p.playerSeatId === 'p3');
    expect(spectator?.roleLabel).toBe('观战');
    expect(spectator?.score).toBe(0);
    expect(spectator?.isWinner).toBe(false);
  });
});
