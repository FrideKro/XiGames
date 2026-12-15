import type { GamePlayerSeed } from '@xigames/shared';
import { describe, expect, it } from 'vitest';
import { tabooHeadConfigSchema, type TabooCard } from './index.js';
import { dealTrap } from './traps.js';

const players: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '', isAdmin: false }
];
const config = tabooHeadConfigSchema.parse({ traps: true, scene: '深夜熟人' });
const deck = Array.from({ length: 1000 }, (_, i): TabooCard => ({
  id: `card-${i}`,
  content: '摸头',
  kind: i % 2 ? 'action' : 'word',
  scene: 'dinner',
  origin: 'ai',
  hint: '头发乱了'
}));

describe('dealTrap', () => {
  it('默认关闭，开启后混合牌约两成变为特殊卡', () => {
    const defaults = tabooHeadConfigSchema.parse({});
    const special = deck.filter((card) => dealTrap(card, config, 'p1', players, new Set()).trap);
    expect(special.length).toBeGreaterThan(150);
    expect(special.length).toBeLessThan(250);
    expect(
      special.every((card) => dealTrap(card, defaults, 'p1', players, new Set()) === card)
    ).toBe(true);
  });

  it.each([
    ['word', ['条件触发', '连续否认', '指定对象', '替人辩护']],
    ['action', ['话题反应', '组合动作']]
  ] as const)('%s 模式只发对应类型，条件随场景变化', (cardMode, expected) => {
    const cards = deck
      .filter((card) => card.kind === cardMode)
      .map((card) => dealTrap(card, { ...config, cardMode }, 'p1', players, new Set()))
      .filter((card) => card.trap);
    expect(new Set(cards.map((card) => card.trap))).toEqual(new Set(expected));
    expect(
      cards.every((card) => card.kind === cardMode && card.content.includes('前任') && !card.hint)
    ).toBe(true);
    const sample = cards[0]!;
    const base = deck.find((card) => card.id === sample.id)!;
    expect(
      dealTrap(base, { ...config, scene: '饭局' }, 'p1', players, new Set()).content
    ).toContain('买单');
    expect(dealTrap(base, config, 'p1', players, new Set([sample.content]))).toBe(base);
  });

  it('指定对象和辩护仅选其他玩家，无对象时保留普通牌', () => {
    const seen = new Set<string>();
    for (const base of deck) {
      const card = dealTrap(base, config, 'p1', players, new Set());
      if (!card.trap || !card.subjectId) continue;
      seen.add(card.trap);
      expect(card.subjectId).toBe('p2');
      expect(card.content).toContain('乙');
      expect(dealTrap(base, config, 'p1', players.slice(0, 1), new Set())).toBe(base);
    }
    expect(seen).toEqual(new Set(['指定对象', '替人辩护']));
  });
});
