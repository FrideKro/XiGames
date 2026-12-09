import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  GAME_LIST,
  GAME_REGISTRY,
  getGameModule,
  getGameWithSchema,
  isValidGameId
} from './registry.js';

const TEST_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐸', isAdmin: false },
  { id: 'p4', name: '丁', avatar: '🦁', isAdmin: false }
];

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const val of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(val);
    }
  }
  return obj;
}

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

  it('所有游戏元数据与参数描述格式对齐（标签数量、时长单位、字段说明与通栏顺序）', () => {
    for (const [id, mod] of Object.entries(GAME_REGISTRY)) {
      const { meta, configFields } = mod;
      expect(meta.tags.length, `${id} tags should have 3 items`).toBe(3);
      expect(
        meta.estimatedMinutes === '随时使用' || meta.estimatedMinutes.endsWith(' 分钟'),
        `${id} estimatedMinutes format: ${meta.estimatedMinutes}`
      ).toBe(true);
      expect(meta.tagline, `${id} tagline trailing punctuation`).not.toMatch(/[。！!]$/);
      expect(meta.description, `${id} description trailing punctuation`).not.toMatch(/[。！!]$/);

      let seenTextField = false;
      for (const field of configFields) {
        expect(field.label.trim().length, `${id}.${field.key} label`).toBeGreaterThan(0);
        expect(
          field.description?.trim().length ?? 0,
          `${id}.${field.key} should have non-empty description`
        ).toBeGreaterThan(0);
        if (field.type === 'text') {
          seenTextField = true;
        } else {
          expect(
            seenTextField,
            `${id}.${field.key} (${field.type}) should appear before full-width text fields`
          ).toBe(false);
        }
      }
    }
  });

  it('所有游戏在面对未知 action 时保持纯函数不可变且非参与者视图不泄漏敏感底牌', () => {
    for (const [id, mod] of Object.entries(GAME_REGISTRY)) {
      const players = TEST_PLAYERS.slice(0, Math.max(mod.meta.minPlayers, 4));
      const state = deepFreeze(
        mod.createInitialState({
          players,
          config: mod.defaultConfig as never,
          now: 1000
        })
      );

      const res = mod.reduce(state as never, { type: '__unknown_noop__' } as never, {
        playerId: 'p1',
        isAdmin: true,
        players,
        now: 2000
      });
      expect(res.state, `${id} unknown action should not mutate`).toBeTruthy();

      const outsiderView = mod.projectState(state as never, 'outsider-ghost') as Record<
        string,
        unknown
      >;
      if (id === 'fake-artist') {
        expect(outsiderView.myWord).toBeNull();
      }
      if (id === 'taboo-head') {
        const playersMap = outsiderView.players as Record<string, { currentCard: unknown }>;
        for (const slot of Object.values(playersMap)) {
          expect(slot.currentCard).toBeNull();
        }
      }
      if (id === 'one-night-werewolf') {
        expect(outsiderView.myInitialRole).toBeNull();
      }
      if (id === 'number-bomb') {
        expect(outsiderView.revealedBomb).toBeNull();
      }
    }
  });
});
