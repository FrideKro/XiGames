import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  filterByDuoSceneAndBoundaries,
  getDuoTemperatureMeta,
  getNextDuoTemperature,
  resolveTruthOrDareRoundIntensity,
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

  it('wavelength：支持 couple_meter 自由定刻度', () => {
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
  });
});
