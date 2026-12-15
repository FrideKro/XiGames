import type { GamePlayerSeed } from '@xigames/shared';
import {
  parseTabooScenePreference,
  type TabooCard,
  type TabooHeadConfig,
  type TabooSceneKey
} from './index.js';

const topics: Record<TabooSceneKey, string> = {
  dinner: '买单',
  drinking: '酒量',
  banter: '黑历史',
  adult: '前任',
  workplace: '加班',
  icebreaker: '爱好'
};

const traps = {
  word: ['条件触发', '连续否认', '指定对象', '替人辩护'],
  action: ['话题反应', '组合动作']
} as const;

export function dealTrap(
  card: TabooCard,
  config: TabooHeadConfig,
  playerId: string,
  players: GamePlayerSeed[],
  occupied: Set<string>
): TabooCard {
  if (!config.traps) return card;

  // 用牌和持牌人稳定抽样，避免重放时改变陷阱或对象
  let roll = 2166136261;
  for (const char of `${card.id}:${playerId}`) {
    roll = Math.imul(roll ^ char.charCodeAt(0), 16777619) >>> 0;
  }
  if (roll % 5 !== 0) return card;

  const kind = config.cardMode === 'mixed' ? card.kind : config.cardMode;
  const pool = traps[kind];
  const trap = pool[(roll >>> 8) % pool.length];
  if (!trap) return card;

  const preference = parseTabooScenePreference(config.scene);
  const baseScene = parseTabooScenePreference(card.scene).scenes[0];
  const scene =
    baseScene && preference.scenes.includes(baseScene)
      ? baseScene
      : (preference.scenes[0] ?? baseScene);
  const topic = scene ? topics[scene] : (preference.customScenes[0] ?? '聚会');
  const special = {
    id: card.id,
    kind,
    scene: scene ?? card.scene,
    origin: 'builtin' as const,
    trap
  };
  let content: string;
  let subjectId: string | undefined;
  switch (trap) {
    case '条件触发':
      content = `被问到“${topic}”时，第一句话里说“我”`;
      break;
    case '连续否认':
      content = `被问到“${topic}”时，连说两次“没有”或连说两次“不是”`;
      break;
    case '话题反应':
      content = `听到别人说“${topic}”后，3 秒内笑出声`;
      break;
    case '组合动作':
      content = `听到别人说“${topic}”后，5 秒内先摇头再摆手`;
      break;
    case '指定对象':
    case '替人辩护': {
      const others = players.filter((player) => player.id !== playerId && player.name.trim());
      const subject = others[(roll >>> 16) % others.length];
      if (!subject) return card;
      subjectId = subject.id;
      content =
        trap === '指定对象'
          ? `向「${subject.name}」提问，问题里带“${topic}”`
          : `有人拿“${topic}”调侃「${subject.name}」时，替其说“不是”或“没有”`;
      break;
    }
  }
  if (occupied.has(content)) return card;
  return subjectId ? { ...special, content, subjectId } : { ...special, content };
}
