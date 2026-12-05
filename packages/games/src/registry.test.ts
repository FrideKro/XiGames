import { describe, expect, it } from 'vitest';
import {
  GAME_LIST,
  GAME_REGISTRY,
  getGameModule,
  getGameWithSchema,
  isValidGameId
} from './registry.js';

describe('GAME_REGISTRY', () => {
  it('注册表键名与每个模块 meta.id 一致且覆盖 GAME_LIST', () => {
    const entries = Object.entries(GAME_REGISTRY);
    expect(entries.length).toBe(GAME_LIST.length);
    for (const [id, mod] of entries) {
      expect(mod.meta.id).toBe(id);
      expect(isValidGameId(id)).toBe(true);
      expect(getGameModule(id as keyof typeof GAME_REGISTRY)).toBe(mod);
    }
    expect(isValidGameId('non-existent-game')).toBe(false);
  });

  it('每个游戏的 defaultConfig 均可通过自身 configSchema 校验且 configFields 键合法', () => {
    for (const [id, mod] of Object.entries(GAME_REGISTRY)) {
      const parsed = mod.configSchema.safeParse(mod.defaultConfig);
      expect(parsed.success, `${id} defaultConfig should pass configSchema`).toBe(true);

      const withSchema = getGameWithSchema(id as keyof typeof GAME_REGISTRY);
      expect(withSchema.meta.id).toBe(id);
      for (const field of withSchema.configFields) {
        expect(field.key in mod.defaultConfig, `${id} field ${field.key}`).toBe(true);
      }
    }
  });
});
