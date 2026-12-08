import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { oneNightWerewolfModule } from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐸', isAdmin: false }
];

describe('oneNightWerewolfModule', () => {
  it('禁止普通玩家凭 payload.auto 绕过房主权限开启投票，auto-start-voting 可正常切换', () => {
    let state = oneNightWerewolfModule.createInitialState({
      players: PLAYERS,
      config: oneNightWerewolfModule.defaultConfig,
      now: 1000,
      seed: {
        playerRoles: { p1: 'werewolf', p2: 'seer', p3: 'villager' },
        centerRoles: ['villager', 'robber', 'troublemaker']
      }
    });

    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'start-night' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 2000 }
    ).state;

    // 快速推进完所有夜晚步骤进入讨论阶段
    for (let i = 0; i < state.nightSteps.length + 1 && state.stage === 'night'; i += 1) {
      state = oneNightWerewolfModule.reduce(
        state,
        { type: 'advance-night-step', payload: { expectedStepIndex: state.nightStepIndex } },
        { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 3000 + i * 100 }
      ).state;
    }
    expect(state.stage).toBe('discussion');

    // 普通玩家携带 auto: true 也无法跳过 isAdmin 校验
    const forged = oneNightWerewolfModule.reduce(
      state,
      { type: 'start-voting', payload: { auto: true } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 5000 }
    );
    expect(forged.state.stage).toBe('discussion');
    expect(forged.toast?.level).toBe('warn');

    // 内部动作 auto-start-voting 可切换至投票阶段
    const auto = oneNightWerewolfModule.reduce(
      state,
      { type: 'auto-start-voting' },
      { playerId: 'p1', isAdmin: false, players: PLAYERS, now: 6000 }
    );
    expect(auto.state.stage).toBe('voting');
  });

  it('局中踢人后仍以 participantIds 为基准保持独狼判断与投票结算一致', () => {
    let state = oneNightWerewolfModule.createInitialState({
      players: PLAYERS,
      config: { ...oneNightWerewolfModule.defaultConfig, loneWolfPeek: true },
      now: 1000,
      seed: {
        playerRoles: { p1: 'werewolf', p2: 'werewolf', p3: 'villager' },
        centerRoles: ['seer', 'robber', 'villager']
      }
    });

    // 模拟 p2 中途被踢出后进入夜晚
    const remainingPlayers = PLAYERS.filter((p) => p.id !== 'p2');
    state = oneNightWerewolfModule.reduce(
      state,
      { type: 'start-night' },
      { playerId: 'p1', isAdmin: true, players: remainingPlayers, now: 2000 }
    ).state;

    const p1View = oneNightWerewolfModule.projectState(state, 'p1');
    // 初始有 2 只狼，即使 p2 离开也不应错判为独狼
    expect(p1View.nightProgress.canUseLoneWolfPeek).toBe(false);
  });
});
