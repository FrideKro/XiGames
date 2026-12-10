import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  deepTalkModule,
  filterByDuoSceneAndBoundaries,
  getDuoTemperatureMeta,
  getNextDuoTemperature,
  getScenarioSkeleton,
  loveAuctionModule,
  microDuelsModule,
  resolveTruthOrDareRoundIntensity,
  syncPickModule,
  truthOrDareModule,
  wavelengthModule
} from '../index.js';

const DUO_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '小鹿', avatar: '🦌', isAdmin: true },
  { id: 'p2', name: '阿风', avatar: '🦊', isAdmin: false }
];

describe('Phase 0 + Phase 1 双人暧昧与亲密升级', () => {
  it('Phase 0：四档温度分级、递进与双场景/禁区过滤正确', () => {
    expect(getDuoTemperatureMeta('intimate').requiresConsent).toBe(true);
    expect(getNextDuoTemperature('sweet')).toBe('flirt');
    expect(getNextDuoTemperature('intimate')).toBe('intimate');

    const filtered = filterByDuoSceneAndBoundaries(
      [
        { id: 'a', scene: 'offline', boundaryTags: ['kissing'] },
        { id: 'b', scene: 'online', boundaryTags: ['ex'] },
        { id: 'c', scene: 'both', boundaryTags: [] }
      ],
      'online',
      ['ex']
    );
    expect(filtered.map((x) => x.id)).toEqual(['c']);
  });

  it('truth-or-dare：支持四档自动升温、双人攻守轮换与共识解锁', () => {
    expect(resolveTruthOrDareRoundIntensity({ intensity: 'mild', autoEscalate: true }, 1)).toBe(
      'mild'
    );
    expect(resolveTruthOrDareRoundIntensity({ intensity: 'mild', autoEscalate: true }, 3)).toBe(
      'flirt'
    );
    expect(resolveTruthOrDareRoundIntensity({ intensity: 'mild', autoEscalate: true }, 5)).toBe(
      'spicy'
    );
    expect(resolveTruthOrDareRoundIntensity({ intensity: 'mild', autoEscalate: true }, 7)).toBe(
      'intimate'
    );

    let state = truthOrDareModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        ...truthOrDareModule.defaultConfig,
        relation: 'couple',
        intensity: 'intimate',
        duoTurnMode: true
      },
      now: 1000
    });

    // 房主在双人攻守模式下触发进入下一位
    const spun = truthOrDareModule.reduce(
      state,
      { type: 'spin' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1100 }
    );
    expect(spun.state.stage).toBe('choosing');
    expect(truthOrDareModule.projectState(spun.state, 'p1').isDuoMode).toBe(true);

    // 双人共识解锁
    state = truthOrDareModule.reduce(
      spun.state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1200 }
    ).state;
    expect(state.consentUnlocked).toBe(false);
    state = truthOrDareModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1300 }
    ).state;
    expect(state.consentUnlocked).toBe(true);
  });

  it('love-auction：暗盒盲拍轮次在落槌前脱敏标题，落槌后揭晓', () => {
    let state = loveAuctionModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        ...loveAuctionModule.defaultConfig,
        rounds: 4,
        mysteryBoxMode: true,
        theme: '深夜特权'
      },
      now: 2000
    });

    // 推进到第 3 轮（暗盒轮）
    for (let r = 0; r < 2; r += 1) {
      state = loveAuctionModule.reduce(
        state,
        { type: 'submit-bid', payload: { amount: 10 } },
        { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 2100 + r }
      ).state;
      state = loveAuctionModule.reduce(
        state,
        { type: 'submit-bid', payload: { amount: 5 } },
        { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 2200 + r }
      ).state;
      state = loveAuctionModule.reduce(
        state,
        { type: 'next-round' },
        { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 2300 + r }
      ).state;
    }

    expect(state.currentRound).toBe(3);
    const hiddenView = loveAuctionModule.projectState(state, 'p1');
    expect(hiddenView.isMysteryRound).toBe(true);
    expect(hiddenView.currentCard.title).toContain('神秘暗盒');

    state = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { amount: 15 } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 2400 }
    ).state;
    state = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { amount: 10 } },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 2450 }
    ).state;
    const revealedView = loveAuctionModule.projectState(state, 'p1');
    expect(revealedView.stage).toBe('reveal');
    expect(revealedView.currentCard.title).not.toContain('神秘暗盒');
  });

  it('deep-talk：四档炽热越界需双人解锁且支持切换追问语气', () => {
    let state = deepTalkModule.createInitialState({
      players: DUO_PLAYERS,
      config: { ...deepTalkModule.defaultConfig, startTier: 'icebreak' },
      now: 3000
    });
    expect(state.heatUnlocked).toBe(false);

    // 未解锁时切到 heat 被拦住
    const blocked = deepTalkModule.reduce(
      state,
      { type: 'select-tier', payload: { tier: 'heat' } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 3100 }
    );
    expect(blocked.state.activeTier).toBe('icebreak');

    // 双方确认解锁后自动切至 heat
    state = deepTalkModule.reduce(
      state,
      { type: 'confirm-heat-unlock' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 3200 }
    ).state;
    expect(state.heatUnlocked).toBe(false);
    state = deepTalkModule.reduce(
      state,
      { type: 'confirm-heat-unlock' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 3300 }
    ).state;
    expect(state.heatUnlocked).toBe(true);
    expect(state.activeTier).toBe('heat');

    state = deepTalkModule.reduce(
      state,
      { type: 'set-followup-tone', payload: { tone: 'tease' } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 3400 }
    ).state;
    expect(state.followupTone).toBe('tease');
  });

  it('micro-duels：支持凝视挑战（stare）与 flirt/intimate 输家惩罚卡', () => {
    let state = microDuelsModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        playMode: 'online',
        targetWins: 1,
        modePool: 'stare',
        penaltyTone: 'intimate'
      },
      now: 4000
    });
    state = microDuelsModule.reduce(
      state,
      { type: 'start-round' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 4100 }
    ).state;
    expect(state.currentMinigame).toBe('stare');
    expect(state.stare).not.toBeNull();

    state = microDuelsModule.reduce(
      state,
      { type: 'submit-stare-blink', payload: { elapsedMs: 12400 } },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 4200 }
    ).state;
    expect(state.stage).toBe('penalty');

    state = microDuelsModule.reduce(
      state,
      { type: 'draw-penalty' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 4300 }
    ).state;
    expect(state.penaltyCard?.tone).toBe('intimate');
  });

  it('wavelength 与 sync-pick：支持 couple_meter 自由定刻度与 who_more 双人互指', () => {
    let wState = wavelengthModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        rounds: 2,
        targetMode: 'couple_meter',
        theme: '',
        guessSeconds: 60,
        allowReroll: true
      },
      now: 5000
    });
    wState = wavelengthModule.reduce(
      wState,
      { type: 'submit-clue', payload: { clue: '今晚心跳藏不住', targetValue: 86 } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 5100 }
    ).state;
    expect(wState.targetValue).toBe(86);

    let sState = syncPickModule.createInitialState({
      players: [DUO_PLAYERS[0]!],
      config: {
        ...syncPickModule.defaultConfig,
        subMode: 'who_more',
        playMode: 'split',
        rounds: 4
      },
      now: 6000
    });
    expect(sState.currentQuestion.optionB).toContain('小鹿');
    sState = syncPickModule.reduce(
      sState,
      { type: 'rename-seat', payload: { seatId: 'top', name: '晚星' } },
      { playerId: 'p1', isAdmin: true, players: [DUO_PLAYERS[0]!], now: 6100 }
    ).state;
    expect(sState.currentQuestion.optionA).toContain('晚星');
  });

  it('infinite-script：内置双人暧昧剧本《雨夜顶层套房》可正常读取', () => {
    const scenario = getScenarioSkeleton('rainy-suite');
    expect(scenario.id).toBe('rainy-suite');
    expect(scenario.title).toBe('雨夜顶层套房');
    expect(scenario.roleTemplates.length).toBeGreaterThanOrEqual(6);
  });
});
