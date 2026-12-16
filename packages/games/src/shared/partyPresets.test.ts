import { describe, expect, it } from 'vitest';
import { getGameModule } from '../registry.js';
import {
  PARTY_PRESETS,
  evaluatePresetForPlayerCount,
  instantiatePresetSteps
} from './partyPresets.js';

describe('F02 partyPresets 六套聚会预设与人数适配', () => {
  it('6 套预设全部引用已注册游戏且每项配置通过各自 configSchema 校验', () => {
    expect(PARTY_PRESETS).toHaveLength(6);
    for (const preset of PARTY_PRESETS) {
      expect(preset.steps.length).toBeGreaterThanOrEqual(2);
      for (const step of preset.steps) {
        const mod = getGameModule(step.gameId);
        expect(mod.meta.status).toBe('ready');
        const parsed = mod.configSchema.safeParse(step.config);
        expect(parsed.success, `${preset.id}/${step.gameId}`).toBe(true);
      }
    }
  });

  it('在 4/6/8/12/16 人下正确判定适配状态，超限时解释原因并提供可用替代项', () => {
    for (const count of [4, 6, 8, 12, 16]) {
      for (const preset of PARTY_PRESETS) {
        const evalResult = evaluatePresetForPlayerCount(preset, count);
        expect(evalResult.steps.length).toBe(preset.steps.length);
        for (const stepEval of evalResult.steps) {
          if (!stepEval.fits) {
            expect(stepEval.reason).toBeTruthy();
            expect(stepEval.alternatives.length).toBeGreaterThan(0);
            for (const alt of stepEval.alternatives) {
              expect(count).toBeGreaterThanOrEqual(alt.minPlayers);
              expect(count).toBeLessThanOrEqual(alt.maxPlayers);
            }
          }
        }
      }
    }

    // 16 人局推理专场：一夜终极狼人杀最多 8 人，必须给出原因与 16 人可玩替代项
    const deduction = PARTY_PRESETS.find((p) => p.id === 'deduction-night')!;
    const eval16 = evaluatePresetForPlayerCount(deduction, 16);
    expect(eval16.allFit).toBe(false);
    expect(eval16.steps[1]!.fits).toBe(false);
    expect(eval16.steps[1]!.reason).toContain('最多支持 8 人');
    expect(eval16.steps[1]!.alternatives.length).toBeGreaterThan(0);
  });

  it('实例化预设深拷贝隔离每项配置，不互相覆盖且不沿用旧场高尺度偏好', () => {
    const lateNight = PARTY_PRESETS.find((p) => p.id === 'late-night-talk')!;
    const first = instantiatePresetSteps(lateNight);
    const second = instantiatePresetSteps(lateNight);

    // 修改第一场的第 2 项配置不会影响第 3 项，也不会影响新场次
    first[1]!.config!.intensity = 'mild';
    expect(first[2]!.config!.intensity).toBe('intimate');
    expect(second[1]!.config!.intensity).toBe('spicy');
  });
});
