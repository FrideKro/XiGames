import { describe, expect, it } from 'vitest';
import { numberBombModule } from './index.js';

const PLAYERS = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false }
];

describe('numberBombModule', () => {
  it('安全报数收缩区间并推进回合，拒绝超出范围的报数', () => {
    const config = numberBombModule.configSchema.parse({
      rangeMax: '100',
      strictTurnOrder: true
    });
    let state = numberBombModule.createInitialState({
      players: PLAYERS,
      config,
      now: 1000,
      seed: {
        secretBomb: 50,
        turnOrder: ['p1', 'p2']
      }
    });

    // 非法越界报数被拒绝
    const badRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 101 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    );
    expect(badRes.state.history).toHaveLength(0);
    expect(badRes.toast?.level).toBe('warn');

    // 非当前轮次玩家报数被拒绝
    const outOfTurn = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 20 } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 1150 }
    );
    expect(outOfTurn.state.history).toHaveLength(0);
    expect(outOfTurn.toast?.level).toBe('warn');

    // p1 报 30 (too-low) -> minBound 收缩到 31，轮到 p2
    const lowRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 30 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1200 }
    );
    state = lowRes.state;
    expect(state.minBound).toBe(31);
    expect(state.maxBound).toBe(100);
    expect(state.history[0]?.result).toBe('too-low');

    // p2 报 70 (too-high) -> maxBound 收缩到 69，轮回 p1
    const highRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 70 } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 1300 }
    );
    state = highRes.state;
    expect(state.minBound).toBe(31);
    expect(state.maxBound).toBe(69);
    expect(state.history[1]?.result).toBe('too-high');

    // p1 踩中炸弹 50 -> 游戏结束
    const boomRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 50 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1400 }
    );
    expect(boomRes.ended).toBe(true);
    expect(boomRes.state.stage).toBe('exploded');
    expect(boomRes.state.loserPlayerId).toBe('p1');
  });

  it('零剧透擦边惊魂与封门绝杀：仅在窗口内至少 2 个合法候选时提示擦边，仅剩炸弹位时提示封门', () => {
    const config = numberBombModule.configSchema.parse({
      rangeMax: '100',
      strictTurnOrder: true,
      enableNearMissAlert: true
    });
    // 场景 1：炸弹 53，p1 报 50 -> 区间 51..100（余 50），距 53 <= 3 且窗口 51..53 内有 3 个合法数 => graze
    let state = numberBombModule.createInitialState({
      players: PLAYERS,
      config,
      now: 1000,
      seed: { secretBomb: 53, turnOrder: ['p1', 'p2'] }
    });
    const grazeRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 50 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    );
    expect(grazeRes.state.lastDangerCue?.kind).toBe('graze');

    // 场景 2：防剧透不变量——炸弹 51，p1 报 50 -> 区间 51..100，距 51 <= 3，但窗口 51..53 中有 51/52/53 共 3 个候选，仍为 graze；
    // 若炸弹 54，先报 50 再报 53 -> 区间 54..100（余 47），但 53 距 54 仅 1，窗口内 54..56 有 3 个合法候选 => graze
    state = numberBombModule.createInitialState({
      players: PLAYERS,
      config,
      now: 2000,
      seed: { secretBomb: 52, turnOrder: ['p1', 'p2'] }
    });
    // p1 报 50 -> 51..100 (graze)
    state = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 50 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 2100 }
    ).state;
    // p2 报 51 -> 区间 52..100（余 49），距炸弹 52 为 1，但窗口 52..54 中 52/53/54 共 3 个候选 >= 2 => graze（不剧透具体数字）
    const nearRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 51 } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 2200 }
    );
    expect(nearRes.state.lastDangerCue?.kind).toBe('graze');

    // 场景 3：封门绝杀——炸弹 2，p1 报 1 -> 区间 2..100（余 99）；再把 p2 报 100... 模拟剩唯一安全数：
    // 用 1..50 区间，炸弹 49，p1 报 1 -> 区间 2..50；若剩余合法候选只剩炸弹位前一个数（比如先排除 1..48 后报 48 使区间缩到 49..50 不，区间缩到 49..50 余 2）
    // 用 2..50 区间且炸弹 50：若 p1 报 1（非法），故改用炸弹 49 范围 50，先报 48 使区间 49..50（余 2），再报 49 会炸；
    // 若炸弹 50，范围 50，报 49 -> 区间 50..50 余 1 => lockdown！
    state = numberBombModule.createInitialState({
      players: PLAYERS,
      config: numberBombModule.configSchema.parse({
        rangeMax: '50',
        strictTurnOrder: true,
        enableNearMissAlert: true
      }),
      now: 3000,
      seed: { secretBomb: 50, turnOrder: ['p1', 'p2'] }
    });
    const lockdownRes = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 49 } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 3100 }
    );
    expect(lockdownRes.state.lastDangerCue?.kind).toBe('lockdown');
    expect(lockdownRes.state.minBound).toBe(50);
    expect(lockdownRes.state.maxBound).toBe(50);

    // 踩中炸弹后必须清空上一回合残留的惊魂/封门提示
    const boomAfterLockdown = numberBombModule.reduce(
      lockdownRes.state,
      { type: 'guess', payload: { value: 50 } },
      { playerId: 'p2', isAdmin: false, players: PLAYERS, now: 3200 }
    );
    expect(boomAfterLockdown.state.stage).toBe('exploded');
    expect(boomAfterLockdown.state.lastDangerCue).toBeNull();
  });
});

describe('numberBombModule 技能乱斗 (C02)', () => {
  const THREE = [
    { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
    { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
    { id: 'p3', name: '丙', avatar: '🐯', isAdmin: false }
  ];

  const ctx = (playerId: string, now = 1000, players = THREE) => ({
    playerId,
    isAdmin: playerId === 'p1',
    players,
    now
  });

  function makeSkillsState(
    skillsByPlayer:
      | Record<
          string,
          Parameters<typeof numberBombModule.createInitialState>[0]['seed'] extends infer _
            ? never
            : never
        >
      | Record<
          string,
          'reverse' | 'pass' | 'peek' | 'silence' | 'swap' | 'overtime' | 'dodge' | 'seal'
        >,
    secretBomb = 50,
    players = THREE
  ) {
    return numberBombModule.createInitialState({
      players,
      config: numberBombModule.configSchema.parse({
        rangeMax: '100',
        playMode: 'skills',
        strictTurnOrder: false // 技能乱斗强制严格轮转
      }),
      now: 1000,
      seed: {
        secretBomb,
        turnOrder: players.map((p) => p.id),
        skillsByPlayer: skillsByPlayer as Record<
          string,
          'reverse' | 'pass' | 'peek' | 'silence' | 'swap' | 'overtime' | 'dodge' | 'seal'
        >
      }
    });
  }

  it('双人局不发反转，经典与抢答无技能字段依赖', () => {
    for (let i = 0; i < 30; i += 1) {
      const s = numberBombModule.createInitialState({
        players: PLAYERS,
        config: numberBombModule.configSchema.parse({ playMode: 'skills' }),
        now: 1000 + i
      });
      expect(s.strictTurnOrder).toBe(true);
      expect(Object.values(s.skillsByPlayer).map((c) => c.type)).not.toContain('reverse');
    }

    const freeClassic = numberBombModule.createInitialState({
      players: PLAYERS,
      config: numberBombModule.configSchema.parse({ playMode: 'classic', strictTurnOrder: false }),
      now: 1000,
      seed: { secretBomb: 40, turnOrder: ['p1', 'p2'] }
    });
    const view = numberBombModule.projectState(freeClassic, 'p2');
    expect(view.playMode).toBe('classic');
    expect(view.mySkill).toBeNull();
    expect(view.skillAvailability).toBeNull();
    expect(view.isMyTurn).toBe(true);
  });

  it('反转、甩锅（不可连锁，报完回原顺位下一位）与免战（不可连锁）', () => {
    let s = makeSkillsState({ p1: 'reverse', p2: 'pass', p3: 'dodge' }, 50);
    // p1 使用反转并报 10 -> 方向变为 -1，下一位应是 p3
    s = numberBombModule.reduce(s, { type: 'use-skill' }, ctx('p1', 1100)).state;
    expect(s.skillsByPlayer.p1?.used).toBe(true);
    // 同回合不可重复使用
    const dup = numberBombModule.reduce(s, { type: 'use-skill' }, ctx('p1', 1110));
    expect(dup.toast?.level).toBe('warn');
    s = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 10 } },
      ctx('p1', 1200)
    ).state;
    expect(s.turnDirection).toBe(-1);
    expect(numberBombModule.projectState(s, 'p3').currentTurnPlayerId).toBe('p3');

    // p3 使用免战 -> 直接轮到下一位 p2，且 p2 本回合不可连锁出牌
    s = numberBombModule.reduce(s, { type: 'use-skill' }, ctx('p3', 1300)).state;
    expect(numberBombModule.projectState(s, 'p2').currentTurnPlayerId).toBe('p2');
    expect(numberBombModule.projectState(s, 'p2').skillAvailability?.canUse).toBe(false);
    // p2 报 20 后轮到 p1（逆时针 p2 -> p1）
    s = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 20 } },
      ctx('p2', 1400)
    ).state;
    expect(numberBombModule.projectState(s, 'p1').currentTurnPlayerId).toBe('p1');

    // 新建一局测甩锅：p1 甩锅给 p3，p3 不能连锁，p3 报完后应回到 p1 的下一位 p2
    let s2 = makeSkillsState({ p1: 'pass', p2: 'peek', p3: 'peek' }, 50);
    s2 = numberBombModule.reduce(
      s2,
      { type: 'use-skill', payload: { targetPlayerId: 'p3' } },
      ctx('p1', 2100)
    ).state;
    expect(numberBombModule.projectState(s2, 'p3').currentTurnPlayerId).toBe('p3');
    expect(numberBombModule.projectState(s2, 'p3').skillAvailability?.canUse).toBe(false);
    s2 = numberBombModule.reduce(
      s2,
      { type: 'guess', payload: { value: 30 } },
      ctx('p3', 2200)
    ).state;
    expect(numberBombModule.projectState(s2, 'p2').currentTurnPlayerId).toBe('p2');
  });

  it('偷看私密投影、禁言下次正常回合失效后解除、交换本局仅一次', () => {
    let s = makeSkillsState({ p1: 'peek', p2: 'swap', p3: 'silence' }, 50);
    // p1 偷看 -> 仅 p1 可见安全数且不为 50，不缩圈
    s = numberBombModule.reduce(s, { type: 'use-skill' }, ctx('p1', 1100)).state;
    const p1View = numberBombModule.projectState(s, 'p1');
    const p2View = numberBombModule.projectState(s, 'p2');
    expect(p1View.mySafeHints).toHaveLength(1);
    expect(p1View.mySafeHints[0]).not.toBe(50);
    expect(p2View.mySafeHints).toEqual([]);
    expect(s.minBound).toBe(1);
    expect(s.maxBound).toBe(100);
    s = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 10 } },
      ctx('p1', 1200)
    ).state;

    // p2 使用交换与 p3 交换未用牌 -> p2 获得 silence，p3 获得 swap；p2 本回合不能再出牌
    s = numberBombModule.reduce(
      s,
      { type: 'use-skill', payload: { targetPlayerId: 'p3' } },
      ctx('p2', 1300)
    ).state;
    expect(s.skillsByPlayer.p2?.type).toBe('silence');
    expect(s.skillsByPlayer.p3?.type).toBe('swap');
    expect(s.swapUsedInMatch).toBe(true);
    expect(numberBombModule.projectState(s, 'p2').skillAvailability?.canUse).toBe(false);
    s = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 20 } },
      ctx('p2', 1400)
    ).state;

    // p3 拿到 swap，但本局已触发过交换 -> 不可用，但不挡正常报数
    const p3Avail = numberBombModule.projectState(s, 'p3').skillAvailability;
    expect(p3Avail?.canUse).toBe(false);
    expect(p3Avail?.reason).toContain('仅触发过一次'.replace('仅', '已'));
    numberBombModule.reduce(s, { type: 'guess', payload: { value: 30 } }, ctx('p3', 1500));

    // 回到 p1 报 35，再到 p2 对 p3 禁言（换一局测禁言生命周期）
    let sSil = makeSkillsState({ p1: 'silence', p2: 'peek', p3: 'peek' }, 50);
    sSil = numberBombModule.reduce(
      sSil,
      { type: 'use-skill', payload: { targetPlayerId: 'p2' } },
      ctx('p1', 2000)
    ).state;
    sSil = numberBombModule.reduce(
      sSil,
      { type: 'guess', payload: { value: 10 } },
      ctx('p1', 2100)
    ).state;
    // p2 被禁言，本回合不可用技能
    expect(numberBombModule.projectState(sSil, 'p2').skillAvailability?.canUse).toBe(false);
    expect(numberBombModule.projectState(sSil, 'p2').isCurrentTurnSilenced).toBe(true);
    // p2 正常报数后禁言解除
    sSil = numberBombModule.reduce(
      sSil,
      { type: 'guess', payload: { value: 20 } },
      ctx('p2', 2200)
    ).state;
    expect(sSil.silencedPlayerIds).not.toContain('p2');
  });

  it('加班连报两次与仅剩 1 个候选自动取消、封印边界禁报与剩余 ≤3 自动解除', () => {
    let s = makeSkillsState({ p1: 'overtime', p2: 'seal', p3: 'peek' }, 50);
    s = numberBombModule.reduce(s, { type: 'use-skill' }, ctx('p1', 1100)).state;
    s = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 10 } },
      ctx('p1', 1200)
    ).state;
    // p2 需连报两次
    expect(s.extraGuessesRemaining).toBe(1);
    s = numberBombModule.reduce(
      s,
      { type: 'use-skill', payload: { targetPlayerId: 'p3' } },
      ctx('p2', 1300)
    ).state;
    s = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 20 } },
      ctx('p2', 1400)
    ).state;
    // 仍轮到 p2 报第二次
    expect(numberBombModule.projectState(s, 'p2').currentTurnPlayerId).toBe('p2');
    expect(s.extraGuessesRemaining).toBe(0);
    s = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 80 } },
      ctx('p2', 1500)
    ).state;

    // 轮到被封印的 p3，当前区间 21~79，边界 21 和 79 禁止报数
    const p3View = numberBombModule.projectState(s, 'p3');
    expect(p3View.isCurrentTurnSealed).toBe(true);
    expect(p3View.legalMinBound).toBe(22);
    expect(p3View.legalMaxBound).toBe(78);
    const badBoundary = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 21 } },
      ctx('p3', 1600)
    );
    expect(badBoundary.toast?.level).toBe('warn');
    expect(badBoundary.state.history.length).toBe(s.history.length);

    // 区间缩至 49~51（仅剩 3 个候选）时：封印自动解除，加班/封印/甩锅等受限技能按阈值禁用
    const tight = { ...s, minBound: 49, maxBound: 51 };
    const tightP3 = numberBombModule.projectState(tight, 'p3');
    expect(tightP3.isCurrentTurnSealed).toBe(false);
    expect(tightP3.legalMinBound).toBe(49);
    expect(tightP3.legalMaxBound).toBe(51);

    // 仅剩 2 个候选（49~50）时：偷看/甩锅/免战均被禁用，确保不迫使必输或暴露炸弹
    const twoLeft = makeSkillsState({ p1: 'peek', p2: 'pass', p3: 'dodge' }, 50);
    const twoTight = { ...twoLeft, minBound: 49, maxBound: 50 };
    expect(numberBombModule.projectState(twoTight, 'p1').skillAvailability?.canUse).toBe(false);
    // 失效技能不挡正常报数：p1 报 49 后只剩 50（1 个候选）
    const after49 = numberBombModule.reduce(
      twoTight,
      { type: 'guess', payload: { value: 49 } },
      ctx('p1', 1700)
    ).state;
    expect(after49.minBound).toBe(50);
    expect(after49.maxBound).toBe(50);
    expect(numberBombModule.projectState(after49, 'p2').skillAvailability?.canUse).toBe(false);
  });
});

describe('numberBombModule 双目标与限时惊心 (C03)', () => {
  const ctx = (playerId: string, now = 1000) => ({
    playerId,
    isAdmin: playerId === 'p1',
    players: PLAYERS,
    now
  });

  it('双目标（17 与 85）：第一段报 50 后第二段仍可报 85 且不能重报 17，两次命中仅一条终局记录', () => {
    let s = numberBombModule.createInitialState({
      players: PLAYERS,
      config: numberBombModule.configSchema.parse({
        rangeMax: '100',
        playMode: 'dual',
        turnTimeLimitSec: '5',
        strictTurnOrder: true
      }),
      now: 1000,
      seed: {
        secretBombs: [17, 85],
        turnOrder: ['p1', 'p2']
      }
    });

    expect(s.turnEndsAt).toBe(6000);
    // 第一段报 50 -> 相对目标一（17）偏大，缩圈到 1~49
    const r1 = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 50 } },
      ctx('p1', 1500)
    );
    expect(r1.ended).toBeUndefined();
    s = r1.state;
    expect(s.minBound).toBe(1);
    expect(s.maxBound).toBe(49);
    expect(s.activeBombIndex).toBe(0);

    // 第一段命中 17 -> 触发小惩罚，不终局，第二段回到 1~100 且排除 17
    const r2 = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 17 } },
      ctx('p2', 2000)
    );
    expect(r2.ended).toBeUndefined();
    s = r2.state;
    expect(s.stage).toBe('playing');
    expect(s.activeBombIndex).toBe(1);
    expect(s.minBound).toBe(1);
    expect(s.maxBound).toBe(100);
    expect(s.excludedNumbers).toEqual([17]);
    expect(s.firstHit?.bomb).toBe(17);
    expect(s.firstHit?.playerId).toBe('p2');
    expect(numberBombModule.extractRecordSummary?.(s, PLAYERS)).toBeNull();
    expect(numberBombModule.projectState(s, 'p1').remainingCount).toBe(99);

    // 第二段不可重报 17
    const dup17 = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 17 } },
      ctx('p1', 2500)
    );
    expect(dup17.toast?.level).toBe('warn');
    expect(dup17.state.history.length).toBe(s.history.length);

    // 第二段仍可报 85 并最终结算，仅生成一条终局记录
    const r3 = numberBombModule.reduce(
      s,
      { type: 'guess', payload: { value: 85 } },
      ctx('p1', 3000)
    );
    expect(r3.ended).toBe(true);
    expect(r3.state.stage).toBe('exploded');
    expect(r3.state.turnEndsAt).toBeNull();
    const summary = numberBombModule.extractRecordSummary?.(r3.state, PLAYERS);
    expect(summary).not.toBeNull();
    expect(summary?.topicSummary).toContain('17 / 85');
  });

  it('限时模式超时从合法候选抽数推进，且拒绝与主动报数竞争的旧定时器', () => {
    const s0 = numberBombModule.createInitialState({
      players: PLAYERS,
      config: numberBombModule.configSchema.parse({
        rangeMax: '50',
        playMode: 'classic',
        turnTimeLimitSec: '5',
        strictTurnOrder: true
      }),
      now: 1000,
      seed: {
        secretBomb: 25,
        turnOrder: ['p1', 'p2']
      }
    });
    expect(s0.turnEndsAt).toBe(6000);

    // 主动报数先到，turnSeq 变为 1
    const manual = numberBombModule.reduce(
      s0,
      { type: 'guess', payload: { value: 10 } },
      ctx('p1', 5900)
    );
    expect(manual.state.turnSeq).toBe(1);
    expect(manual.state.turnEndsAt).toBe(10900);

    // 旧定时器晚到（turnSeq=0, deadline=6000）被忽略
    const stale = numberBombModule.reduce(
      manual.state,
      { type: 'timeout-turn', payload: { startedAt: 1000, turnSeq: 0, deadline: 6000 } },
      ctx('p1', 6000)
    );
    expect(stale.state).toBe(manual.state);

    // 有效定时器到期自动从合法候选抽数
    const timed = numberBombModule.reduce(
      manual.state,
      { type: 'timeout-turn', payload: { startedAt: 1000, turnSeq: 1, deadline: 10900 } },
      ctx('p1', 10900)
    );
    expect(timed.state.history.length).toBe(2);
    expect(timed.state.history[1]?.timedOut).toBe(true);
    expect(timed.state.history[1]?.playerId).toBe('p2');
    expect(timed.state.history[1]?.guess).toBeGreaterThanOrEqual(11);
    expect(timed.state.history[1]?.guess).toBeLessThanOrEqual(50);
  });

  it('甩锅刷新限时、加班+甩锅不吞第二次报数、偷看缩圈清理与离线超时自动跳过', () => {
    const threePlayers = [
      { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
      { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
      { id: 'p3', name: '丙', avatar: '🐯', isAdmin: false }
    ];
    // 1. 开启限时自动强制严格轮流，且甩锅刷新 turnSeq 与 turnEndsAt
    const timedSkill = numberBombModule.createInitialState({
      players: threePlayers,
      config: {
        ...numberBombModule.defaultConfig,
        playMode: 'skills',
        turnTimeLimitSec: '5',
        strictTurnOrder: false
      },
      now: 1000,
      seed: {
        secretBomb: 80,
        turnOrder: ['p1', 'p2', 'p3'],
        skillsByPlayer: { p1: 'overtime', p2: 'pass', p3: 'peek' }
      }
    });
    expect(timedSkill.strictTurnOrder).toBe(true);

    const ctx3 = (playerId: string, now = 2000) => ({
      playerId,
      isAdmin: playerId === 'p1',
      players: threePlayers,
      now
    });

    // p1 发动加班后报 10（安全），轮到 p2 需连报两次
    let state = numberBombModule.reduce(timedSkill, { type: 'use-skill' }, ctx3('p1', 1500)).state;
    state = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 10 } },
      ctx3('p1', 2000)
    ).state;
    expect(state.extraGuessesRemaining).toBe(1);
    expect(numberBombModule.projectState(state, 'p2').currentTurnPlayerId).toBe('p2');

    // p2 对 p3 甩锅：刷新 turnSeq 和 turnEndsAt
    const prevSeq = state.turnSeq;
    const prevEnd = state.turnEndsAt;
    state = numberBombModule.reduce(
      state,
      { type: 'use-skill', payload: { targetPlayerId: 'p3' } },
      ctx3('p2', 4800)
    ).state;
    expect(state.turnSeq).toBe(prevSeq + 1);
    expect(state.turnEndsAt).toBe(9800);
    expect(state.turnEndsAt).not.toBe(prevEnd);
    expect(numberBombModule.projectState(state, 'p3').currentTurnPlayerId).toBe('p3');

    // p3 替报 20（安全）：加班第 2 次报数归还 p2 而非吞掉
    state = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 20 } },
      ctx3('p3', 5500)
    ).state;
    expect(state.borrowedTurnPlayerId).toBeNull();
    expect(state.extraGuessesRemaining).toBe(0);
    expect(numberBombModule.projectState(state, 'p2').currentTurnPlayerId).toBe('p2');

    // p2 完成第 2 次报数 30 -> 轮到 p3
    state = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: 30 } },
      ctx3('p2', 6000)
    ).state;
    expect(numberBombModule.projectState(state, 'p3').currentTurnPlayerId).toBe('p3');

    // p3 偷看获得安全数字，随后缩圈越界后自动清理
    state = numberBombModule.reduce(state, { type: 'use-skill' }, ctx3('p3', 6500)).state;
    const hinted = numberBombModule.projectState(state, 'p3').mySafeHints[0]!;
    expect(hinted).toBeGreaterThanOrEqual(31);
    const shrinkGuess = hinted < 80 ? hinted : 79;
    state = numberBombModule.reduce(
      state,
      { type: 'guess', payload: { value: shrinkGuess } },
      ctx3('p3', 7000)
    ).state;
    const afterHints = numberBombModule.projectState(state, 'p3').mySafeHints;
    expect(afterHints.every((n) => n >= state.minBound && n <= state.maxBound)).toBe(true);

    // 当前轮到 p1，若 p1 离线且超时，应自动跳过到在线席位 p2 而非随机爆雷
    const histLenBefore = state.history.length;
    const skipped = numberBombModule.reduce(
      state,
      {
        type: 'timeout-turn',
        payload: {
          startedAt: state.startedAt,
          turnSeq: state.turnSeq,
          deadline: state.turnEndsAt,
          onlinePlayerIds: ['p2', 'p3']
        }
      },
      ctx3('p2', (state.turnEndsAt ?? 12000) + 1)
    );
    expect(skipped.state.history.length).toBe(histLenBefore);
    expect(numberBombModule.projectState(skipped.state, 'p2').currentTurnPlayerId).toBe('p2');
  });
});
