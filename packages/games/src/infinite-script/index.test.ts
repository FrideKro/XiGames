import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  computeActionRollResult,
  INFINITE_SCRIPT_DEFAULT_CONFIG,
  INFINITE_SCRIPT_SCENARIOS,
  infiniteScriptModule
} from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '阿明', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '小红', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '老王', avatar: '🦁', isAdmin: false }
];

function makeCtx(playerId: string, now = 2000) {
  const player = PLAYERS.find((p) => p.id === playerId);
  return {
    playerId,
    isAdmin: Boolean(player?.isAdmin),
    players: PLAYERS,
    now
  };
}

describe('infinite-script scenarios integrity', () => {
  it('四套内置剧本骨架字段、职业属性和与初始道具均合法', () => {
    const scenarios = Object.values(INFINITE_SCRIPT_SCENARIOS);
    expect(scenarios.length).toBe(4);

    for (const s of scenarios) {
      expect(s.ironRules.length).toBeGreaterThanOrEqual(2);
      expect(s.cluePool.length).toBeGreaterThanOrEqual(6);
      expect(s.itemPool.length).toBeGreaterThanOrEqual(4);
      expect(s.roleTemplates.length).toBeGreaterThanOrEqual(6);

      const itemIds = new Set(s.itemPool.map((i) => i.id));
      for (const role of s.roleTemplates) {
        const sum = role.stats.body + role.stats.observe + role.stats.social + role.stats.nerve;
        expect(sum, `${s.id}/${role.id} 属性点总和应为 10`).toBe(10);
        for (const itemId of role.startingItemIds) {
          expect(itemIds.has(itemId), `${s.id}/${role.id} 初始道具 ${itemId} 应在道具池中`).toBe(
            true
          );
        }
      }
    }
  });
});

describe('computeActionRollResult (2d6 五档检定)', () => {
  it('自然双 6 与自然双 1 拥有最高优先级', () => {
    const critSuccess = computeActionRollResult({
      playerId: 'p1',
      stat: 'body',
      difficulty: 13,
      dice: [6, 6],
      statValue: 1,
      isCollapsed: true
    });
    expect(critSuccess.tier).toBe('crit-success');

    const critFail = computeActionRollResult({
      playerId: 'p1',
      stat: 'body',
      difficulty: 7,
      dice: [1, 1],
      statValue: 4,
      itemBonus: 2,
      assistBonus: 1
    });
    expect(critFail.tier).toBe('crit-fail');
  });

  it('正确计算成功、代价成功、失败、协助 +1 与崩溃惩罚 -1', () => {
    // 2+3=5 + stat 3 + assist 1 = 9 === 9 -> success
    const success = computeActionRollResult({
      playerId: 'p1',
      stat: 'observe',
      difficulty: 9,
      dice: [2, 3],
      statValue: 3,
      assistBonus: 1
    });
    expect(success.total).toBe(9);
    expect(success.tier).toBe('success');

    // 2+3=5 + stat 3 + collapse(-1) = 7 vs 9 -> fail; vs 8? difficulty 9 -> 8 is partial
    const partial = computeActionRollResult({
      playerId: 'p1',
      stat: 'observe',
      difficulty: 9,
      dice: [3, 3],
      statValue: 3,
      isCollapsed: true
    });
    expect(partial.total).toBe(8);
    expect(partial.tier).toBe('partial');

    const fail = computeActionRollResult({
      playerId: 'p1',
      stat: 'observe',
      difficulty: 9,
      dice: [2, 2],
      statValue: 3
    });
    expect(fail.total).toBe(7);
    expect(fail.tier).toBe('fail');

    const auto = computeActionRollResult({
      playerId: 'p1',
      stat: 'none',
      difficulty: 0,
      dice: [1, 1],
      statValue: 1
    });
    expect(auto.tier).toBe('auto');
  });
});

describe('infiniteScriptModule 状态机、防泄密与护栏', () => {
  function setupDiscussState() {
    let state = infiniteScriptModule.createInitialState({
      players: PLAYERS,
      config: { ...INFINITE_SCRIPT_DEFAULT_CONFIG, scenarioId: 'subway-404', pace: 'fast' },
      now: 1000
    });

    for (const p of PLAYERS) {
      const firstRole = state.roleOptionsByPlayer[p.id]?.[0];
      expect(firstRole).toBeTruthy();
      state = infiniteScriptModule.reduce(
        state,
        { type: 'select-role', payload: { roleId: firstRole!.id } },
        makeCtx(p.id, 1500)
      ).state;
    }

    expect(state.phase).toBe('scene-discuss');
    return state;
  }

  it('视角裁剪不泄露 coreTruth、他人候选卡、他人私密线索，仅暴露私密线索计数', () => {
    const initState = infiniteScriptModule.createInitialState({
      players: PLAYERS,
      config: INFINITE_SCRIPT_DEFAULT_CONFIG,
      now: 1000
    });

    const p1InitView = infiniteScriptModule.projectState(initState, 'p1');
    expect(p1InitView.myRoleOptions.length).toBe(3);
    expect(p1InitView.revealedTruth).toBeUndefined();
    expect('coreTruth' in p1InitView).toBe(false);
    expect('memorySummary' in p1InitView).toBe(false);

    const outsiderView = infiniteScriptModule.projectState(initState, 'outsider');
    expect(outsiderView.myRoleOptions.length).toBe(0);

    // 推进一幕并下发 1 条公共线索 + 1 条 p2 私密线索
    let state = setupDiscussState();
    state = infiniteScriptModule.reduce(
      state,
      { type: 'submit-action', payload: { actionText: '查看车厢守则' } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      { type: 'lock-actions', payload: { jobId: 'job-1' } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      {
        type: 'apply-assessment-rolls',
        payload: {
          jobId: 'job-1',
          results: [
            computeActionRollResult({
              playerId: 'p1',
              stat: 'observe',
              difficulty: 9,
              dice: [5, 5],
              statValue: 3
            })
          ]
        }
      },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      { type: 'begin-resolve', payload: { jobId: 'job-2' } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      {
        type: 'apply-scene-resolution',
        payload: {
          jobId: 'job-2',
          resolution: {
            sceneTitle: '红灯闪烁的 3 号车厢',
            narrative:
              '灯光骤然转红，你们在扶手下发现了一份被涂改的纸质守则，同时小红在角落拾起了一张泛黄车票。',
            voiceSummary: '车厢灯光转红，你们发现纸质守则的秘密，小红似乎藏起了一张旧车票。',
            location: '3 号车厢',
            suggestedActions: ['盘问小红', '前往 2 号车厢'],
            stateDeltas: [],
            doomDelta: 1,
            unlockClues: [
              { clueId: 'c-rule-note', visibility: 'public' },
              { clueId: 'c-old-ticket', visibility: 'private', ownerPlayerId: 'p2' }
            ],
            memorySummary: '第 1 幕解锁了纸质守则与旧车票。'
          }
        }
      },
      makeCtx('p1')
    ).state;

    const p1View = infiniteScriptModule.projectState(state, 'p1');
    const p2View = infiniteScriptModule.projectState(state, 'p2');
    expect(p1View.publicClues.map((c) => c.id)).toEqual(['c-rule-note']);
    expect(p1View.myPrivateClues.length).toBe(0);
    expect(p1View.characters.find((c) => c.playerId === 'p2')?.privateClueCount).toBe(1);
    expect(p2View.myPrivateClues.map((c) => c.id)).toEqual(['c-old-ticket']);
  });

  it('非法 AI Delta 被硬裁剪，非法道具/线索 ID 被忽略', () => {
    let state = setupDiscussState();
    state = infiniteScriptModule.reduce(
      state,
      { type: 'submit-action', payload: { actionText: '强行撬开配电箱' } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      { type: 'lock-actions', payload: { jobId: 'j1' } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      {
        type: 'apply-assessment-rolls',
        payload: {
          jobId: 'j1',
          results: [
            computeActionRollResult({
              playerId: 'p1',
              stat: 'body',
              difficulty: 11,
              dice: [1, 1],
              statValue: 2
            })
          ]
        }
      },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      { type: 'begin-resolve', payload: { jobId: 'j2' } },
      makeCtx('p1')
    ).state;

    const res = infiniteScriptModule.reduce(
      state,
      {
        type: 'apply-scene-resolution',
        payload: {
          jobId: 'j2',
          resolution: {
            sceneTitle: '配电箱爆炸',
            narrative: '电流反噬令阿明重伤，但系统护栏限制了单幕最大扣血幅度，避免瞬间被秒杀。',
            voiceSummary: '配电箱剧烈火花炸开，阿明被迫后退，危机正在逼近。',
            location: '3 号车厢连接处',
            suggestedActions: ['急救阿明', '后撤观望'],
            stateDeltas: [
              {
                playerId: 'p1',
                hpDelta: -99,
                sanDelta: -50,
                gainItemId: 'non-existent-item'
              }
            ],
            doomDelta: 99,
            unlockClues: [
              { clueId: 'non-existent-clue', visibility: 'public' },
              { clueId: 'c-rule-note', visibility: 'public' },
              { clueId: 'c-rule-note', visibility: 'public' }
            ],
            memorySummary: '发生爆炸。'
          }
        }
      },
      makeCtx('p1')
    );

    // 单幕最多扣 4 点 HP/SAN，危机最多 +2
    expect(res.state.characters.p1?.hp).toBe(6);
    expect(res.state.characters.p1?.san).toBe(6);
    expect(res.state.doom).toBe(2);
    expect(res.state.clues.map((c) => c.id)).toEqual(['c-rule-note']);
  });

  it('危机满格或到达最大幕数时强制收敛到 ending 并生成对局记录摘要', () => {
    let state = setupDiscussState();
    state = { ...state, actIndex: state.maxActs, doom: state.maxDoom - 1 };

    state = infiniteScriptModule.reduce(
      state,
      { type: 'submit-action', payload: { actionText: '全力冲进驾驶室' } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      { type: 'lock-actions', payload: { jobId: 'end-1' } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      {
        type: 'apply-assessment-rolls',
        payload: {
          jobId: 'end-1',
          results: [
            computeActionRollResult({
              playerId: 'p1',
              stat: 'nerve',
              difficulty: 11,
              dice: [4, 4],
              statValue: 3
            })
          ]
        }
      },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      { type: 'begin-resolve', payload: { jobId: 'end-2' } },
      makeCtx('p1')
    ).state;

    // AI 故意不返回 ending，验证服务端兜底强制收敛
    const resolved = infiniteScriptModule.reduce(
      state,
      {
        type: 'apply-scene-resolution',
        payload: {
          jobId: 'end-2',
          resolution: {
            sceneTitle: '终点站台',
            narrative: '列车在刺耳刹车声中冲破黑雾，终于迎来了最后的审判时刻。',
            voiceSummary: '列车抵达终点站台，最终命运即将揭晓。',
            location: '1 号驾驶室',
            suggestedActions: ['等待结算', '查看战报'],
            stateDeltas: [],
            doomDelta: 1,
            unlockClues: [],
            memorySummary: '抵达终点。'
          }
        }
      },
      makeCtx('p1')
    );

    expect(resolved.ended).toBe(true);
    expect(resolved.state.phase).toBe('ending');
    expect(resolved.state.ending?.isFallback).toBe(true);

    const endView = infiniteScriptModule.projectState(resolved.state, 'p1');
    expect(endView.revealedTruth).toBeTruthy();

    const summary = infiniteScriptModule.extractRecordSummary?.(resolved.state, PLAYERS);
    expect(summary).toBeTruthy();
    expect(summary?.players.length).toBe(3);
    expect(summary?.topicSummary).toContain('末班 404 号地铁');
  });

  it('AI 调用失败时安全回退阶段并保留玩家已提交行动', () => {
    let state = setupDiscussState();
    state = infiniteScriptModule.reduce(
      state,
      { type: 'submit-action', payload: { actionText: '尝试重启应急广播' } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      { type: 'lock-actions', payload: { jobId: 'retry-1' } },
      makeCtx('p1')
    ).state;
    expect(state.phase).toBe('action-assessing');

    const failed = infiniteScriptModule.reduce(
      state,
      {
        type: 'ai-failed',
        payload: {
          jobId: 'retry-1',
          message: 'AI 节点超时',
          revertPhase: 'scene-discuss'
        }
      },
      makeCtx('p1')
    );
    expect(failed.state.phase).toBe('scene-discuss');
    expect(failed.state.lastAiError).toContain('AI 节点超时');
    expect(failed.state.submissions.p1?.actionText).toBe('尝试重启应急广播');
  });

  it('隐藏暗线模式：personal 视角隔离、traitor 4 人局精确抽 1 内鬼、终局统一揭晓', () => {
    const fourPlayers = [...PLAYERS, { id: 'p4', name: '小赵', avatar: 'd', isAdmin: false }];
    let state = infiniteScriptModule.createInitialState({
      players: fourPlayers,
      config: {
        scenarioId: 'subway-404',
        pace: 'fast',
        discussSeconds: 0,
        autoVoiceNarration: true,
        secretAgendaMode: 'traitor'
      },
      now: 1700000100000
    });

    // 房主强制开局，触发暗线分配
    state = infiniteScriptModule.reduce(
      state,
      { type: 'force-start-scene' },
      { players: fourPlayers, playerId: 'p1', isAdmin: true, now: 1700000105000 }
    ).state;

    expect(state.phase).toBe('scene-discuss');
    const objectives = fourPlayers.map((p) => state.characters[p.id]?.secretObjective);
    expect(objectives.every(Boolean)).toBe(true);
    const traitors = objectives.filter((o) => o?.isTraitor);
    expect(traitors.length).toBe(1);

    // 视角隔离：对局中仅本人 myCharacter 可见 secretObjective，公共 characters 不含
    const p1View = infiniteScriptModule.projectState(state, 'p1');
    expect(p1View.myCharacter?.secretObjective).toBeTruthy();
    expect(p1View.revealedObjectives).toBeUndefined();
    for (const pub of p1View.characters) {
      expect('secretObjective' in pub).toBe(false);
    }

    // 3 人局选 traitor 自动降级为全员 personal（无内鬼）
    let smallState = infiniteScriptModule.createInitialState({
      players: PLAYERS,
      config: {
        scenarioId: 'subway-404',
        pace: 'fast',
        discussSeconds: 0,
        autoVoiceNarration: true,
        secretAgendaMode: 'traitor'
      },
      now: 1700000200000
    });
    smallState = infiniteScriptModule.reduce(
      smallState,
      { type: 'force-start-scene' },
      makeCtx('p1')
    ).state;
    const smallTraitors = PLAYERS.map((p) => smallState.characters[p.id]?.secretObjective).filter(
      (o) => o?.isTraitor
    );
    expect(smallTraitors.length).toBe(0);

    // 推进至终局并验证 objectiveUpdates 与 revealedObjectives
    const traitorId = fourPlayers.find(
      (p) => state.characters[p.id]?.secretObjective?.isTraitor
    )!.id;
    state = { ...state, phase: 'scene-resolving', pendingAiJobId: 'end-obj' };
    const endedRes = infiniteScriptModule.reduce(
      state,
      {
        type: 'apply-scene-resolution',
        payload: {
          jobId: 'end-obj',
          resolution: {
            sceneTitle: '暗流涌动的终点站',
            narrative: '内鬼暗中破坏了列车制动阀，全队错失最佳脱逃时机。',
            voiceSummary: '制动阀遭暗中破坏，列车滑向失控边缘。',
            location: '控制室',
            suggestedActions: ['复盘真相', '重新挑战'],
            stateDeltas: [],
            doomDelta: 2,
            unlockClues: [],
            objectiveUpdates: [{ playerId: traitorId, completed: true }],
            memorySummary: '内鬼达成目标。',
            ending: {
              outcome: 'defeat',
              grade: 'C',
              epilogue: '暗线执行者在最后关头引爆了危机，独自笑到最后。',
              highlights: ['内鬼反杀成功']
            }
          }
        }
      },
      { players: fourPlayers, playerId: 'p1', isAdmin: true, now: 1700000110000 }
    );

    expect(endedRes.ended).toBe(true);
    const endView = infiniteScriptModule.projectState(endedRes.state, 'p1');
    expect(endView.revealedObjectives?.length).toBe(4);
    const traitorReveal = endView.revealedObjectives?.find((item) => item.playerId === traitorId);
    expect(traitorReveal?.objective.isTraitor).toBe(true);
    expect(traitorReveal?.objective.completed).toBe(true);

    const summary = infiniteScriptModule.extractRecordSummary?.(endedRes.state, fourPlayers);
    const traitorRecord = summary?.players.find((p) => p.playerSeatId === traitorId);
    expect(traitorRecord?.isWinner).toBe(true);
  });

  it('V2 进阶规则：天赋主动技 +2、多人协助 +2 与大失败共担、流血/恐慌词条与离线兜底', () => {
    // 检定修正：多人协助上限 +2，天赋 +2，恐慌仅惩罚 nerve -1
    const rNerve = computeActionRollResult({
      playerId: 'p1',
      stat: 'nerve',
      difficulty: 11,
      dice: [3, 3],
      statValue: 2,
      assistBonus: 3, // 上限裁剪为 2
      talentBonus: 2,
      isPanicked: true
    });
    expect(rNerve.assistBonus).toBe(2);
    expect(rNerve.talentBonus).toBe(2);
    expect(rNerve.collapsePenalty).toBe(-1);
    expect(rNerve.total).toBe(6 + 2 + 2 + 2 - 1);
    expect(rNerve.tier).toBe('success');

    // 天赋发动消耗 + 流血扣血 + 大失败共担 + 离线兜底切换
    let state = setupDiscussState();
    state = infiniteScriptModule.reduce(
      state,
      { type: 'toggle-offline-fallback', payload: { enabled: true } },
      makeCtx('p1')
    ).state;
    expect(state.offlineFallbackMode).toBe(true);

    state = infiniteScriptModule.reduce(
      state,
      { type: 'submit-action', payload: { actionText: '硬扛铁门', useTalent: true } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      { type: 'submit-action', payload: { actionText: '掩护阿明', assistPlayerId: 'p1' } },
      makeCtx('p2')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      { type: 'lock-actions', payload: { jobId: 'adv-1' } },
      makeCtx('p1')
    ).state;
    state = infiniteScriptModule.reduce(
      state,
      {
        type: 'apply-assessment-rolls',
        payload: {
          jobId: 'adv-1',
          results: [
            computeActionRollResult({
              playerId: 'p1',
              stat: 'body',
              difficulty: 11,
              dice: [1, 1],
              statValue: 2,
              assistBonus: 1,
              talentBonus: 2
            })
          ]
        }
      },
      makeCtx('p1')
    ).state;
    expect(state.characters.p1?.talentUsed).toBe(true);

    // 预置 p1 流血状态，演绎结算时 p1 流血 HP -1，协助者 p2 共担 SAN -1
    state.characters.p1!.statusEffects = ['bleeding'];
    state = infiniteScriptModule.reduce(
      state,
      { type: 'begin-resolve', payload: { jobId: 'adv-2' } },
      makeCtx('p1')
    ).state;
    const afterRes = infiniteScriptModule.reduce(
      state,
      {
        type: 'apply-scene-resolution',
        payload: {
          jobId: 'adv-2',
          resolution: {
            sceneTitle: '铁门反震',
            narrative: '铁门剧烈震颤，阿明流血不止，协助他的小红也受到惊吓。',
            voiceSummary: '铁门剧烈震颤，小队受挫。',
            location: '3 号车厢',
            suggestedActions: ['急救处理', '暂退商议'],
            stateDeltas: [{ playerId: 'p1', hpDelta: 0, sanDelta: 0, addStatus: 'panicked' }],
            doomDelta: 1,
            unlockClues: [],
            memorySummary: '铁门反震。'
          }
        }
      },
      makeCtx('p1')
    ).state;

    expect(afterRes.characters.p1?.hp).toBe(9);
    expect(afterRes.characters.p1?.statusEffects).toContain('panicked');
    expect(afterRes.characters.p2?.san).toBe(9);
  });
});
