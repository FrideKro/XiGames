import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { sensoryDiceModule } from './index.js';

const DUO_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true },
  { id: 'p2', name: '阿林', avatar: '🌙', isAdmin: false }
];

describe('sensory-dice（微醺三面骰）游戏引擎', () => {
  it('线下模式：开局边界静默屏蔽、三大战术筹码反制、自动升温与结算', () => {
    let state = sensoryDiceModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        playMode: 'online',
        scene: 'offline',
        startTemperature: 'sweet',
        autoEscalate: true,
        targetRounds: 4,
        enableConditionDice: true,
        tacticalChips: 3
      },
      now: 1000
    });

    expect(state.stage).toBe('consent');

    // p1 屏蔽 kissing 标签，p2 屏蔽特定部位面 off-tgt-4（耳廓与耳垂）
    state = sensoryDiceModule.reduce(
      state,
      { type: 'toggle-boundary', payload: { tag: 'kissing' } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1100 }
    ).state;
    state = sensoryDiceModule.reduce(
      state,
      { type: 'toggle-block-face', payload: { faceId: 'off-tgt-4' } },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1200 }
    ).state;

    // 验证私密性：p1 看不到 p2 屏蔽了 off-tgt-4，p2 看不到 p1 屏蔽了 kissing
    const p1View = sensoryDiceModule.projectState(state, 'p1');
    const p2View = sensoryDiceModule.projectState(state, 'p2');
    expect(p1View.myBoundaries).toEqual(['kissing']);
    expect(p1View.myBlockedFaceIds).toEqual([]);
    expect(p2View.myBoundaries).toEqual([]);
    expect(p2View.myBlockedFaceIds).toEqual(['off-tgt-4']);
    expect(p1View.mergedBlockedCount).toBe(2);

    // 双方确认共识
    state = sensoryDiceModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1300 }
    ).state;
    state = sensoryDiceModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1400 }
    ).state;
    expect(state.stage).toBe('playing');

    // 第 1 轮掷骰
    state = sensoryDiceModule.reduce(
      state,
      { type: 'roll-dice' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1500 }
    ).state;
    expect(state.turnPhase).toBe('rolled');
    expect(state.currentRoll).toBeTruthy();
    expect(state.currentRoll?.condition).toBeTruthy();
    expect(state.currentRoll?.target.id).not.toBe('off-tgt-4');
    expect(state.currentRoll?.action.boundaryTags ?? []).not.toContain('kissing');

    const initialDuration = state.currentRoll!.durationSec;
    const initialActor = state.currentRoll!.actorSeat;

    // 筹码 1：p2 发动攻守反转
    state = sensoryDiceModule.reduce(
      state,
      { type: 'use-chip', payload: { chipType: 'reverse-role' } },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1600 }
    ).state;
    expect(state.currentRoll?.reversed).toBe(true);
    expect(state.currentRoll?.actorSeat).not.toBe(initialActor);
    expect(state.chipsLeft.top).toBe(2);

    // 筹码 2：p1 发动升级加码（时长翻倍）
    state = sensoryDiceModule.reduce(
      state,
      { type: 'use-chip', payload: { chipType: 'upgrade-roll' } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1700 }
    ).state;
    expect(state.currentRoll?.upgraded).toBe(true);
    expect(state.currentRoll?.durationSec).toBe(Math.min(60, initialDuration * 2));
    expect(state.chipsLeft.bottom).toBe(2);

    // 筹码 3：p1 重掷部位骰
    state = sensoryDiceModule.reduce(
      state,
      { type: 'use-chip', payload: { chipType: 'reroll-die', die: 'target' } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1800 }
    ).state;
    expect(state.currentRoll?.rerollCount).toBe(1);
    expect(state.currentRoll?.target.id).not.toBe('off-tgt-4');

    // 完成第 1 轮，温柔跳过下一轮不计入完成轮数
    state = sensoryDiceModule.reduce(
      state,
      { type: 'complete-round' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1900 }
    ).state;
    expect(state.completedRounds).toBe(1);
    expect(state.currentTemperature).toBe('sweet');

    // 投掷后温柔跳过
    state = sensoryDiceModule.reduce(
      state,
      { type: 'roll-dice' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 2000 }
    ).state;
    state = sensoryDiceModule.reduce(
      state,
      { type: 'soft-skip' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 2100 }
    ).state;
    expect(state.completedRounds).toBe(1);

    // 完成第 2 轮 → 自动升温到 flirt
    state = sensoryDiceModule.reduce(
      state,
      { type: 'roll-dice' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 2200 }
    ).state;
    state = sensoryDiceModule.reduce(
      state,
      { type: 'complete-round' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 2300 }
    ).state;
    expect(state.completedRounds).toBe(2);
    expect(state.currentTemperature).toBe('flirt');

    // 再完成 2 轮（共 4 轮）→ 自动结束并升温到 spicy
    for (let i = 0; i < 2; i += 1) {
      const actorId = state.seats[state.activeActorSeat].playerId;
      state = sensoryDiceModule.reduce(
        state,
        { type: 'roll-dice' },
        { playerId: actorId, isAdmin: actorId === 'p1', players: DUO_PLAYERS, now: 2400 + i * 100 }
      ).state;
      const res = sensoryDiceModule.reduce(
        state,
        { type: 'complete-round' },
        { playerId: actorId, isAdmin: actorId === 'p1', players: DUO_PLAYERS, now: 2450 + i * 100 }
      );
      state = res.state;
      if (i === 1) {
        expect(res.ended).toBe(true);
      }
    }

    expect(state.stage).toBe('finished');
    expect(state.currentTemperature).toBe('spicy');
    const summary = sensoryDiceModule.extractRecordSummary?.(state, DUO_PLAYERS);
    expect(summary?.winnerSummary).toContain('完成 4 轮感官剧本');
  });

  it('线上连麦模式：单机/联机均只抽取 online 声控指令骰面', () => {
    const solo = [DUO_PLAYERS[0]!];
    let state = sensoryDiceModule.createInitialState({
      players: solo,
      config: {
        playMode: 'auto',
        scene: 'online',
        startTemperature: 'flirt',
        autoEscalate: false,
        targetRounds: 4,
        enableConditionDice: false,
        tacticalChips: 2
      },
      now: 3000
    });

    expect(state.playMode).toBe('shared');
    state = sensoryDiceModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: solo, now: 3100 }
    ).state;
    expect(state.stage).toBe('playing');

    state = sensoryDiceModule.reduce(
      state,
      { type: 'roll-dice' },
      { playerId: 'p1', isAdmin: true, players: solo, now: 3200 }
    ).state;
    expect(state.currentRoll?.action.scene).toBe('online');
    expect(state.currentRoll?.target.scene).toBe('online');
    expect(state.currentRoll?.manner.scene).toBe('online');
    expect(state.currentRoll?.condition).toBeNull();
  });
});
