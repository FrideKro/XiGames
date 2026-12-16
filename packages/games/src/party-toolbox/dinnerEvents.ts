export interface DinnerEventTemplate {
  id: string;
  title: string;
  description: string;
  durationSec: number;
}

export interface ActiveDinnerEvent {
  eventId: string;
  templateId: string;
  title: string;
  description: string;
  durationSec: number;
  startedAt: number;
  endsAt: number | null;
  remainingActiveMs: number | null;
}

export interface DinnerEventState {
  status: 'off' | 'waiting' | 'paused' | 'active';
  intervalSec: number;
  nextTriggerAt: number | null;
  remainingWaitMs: number | null;
  activeEvent: ActiveDinnerEvent | null;
  usedTemplateIds: string[];
  eventSeq: number;
  history: Array<{
    eventId: string;
    title: string;
    outcome: 'completed' | 'skipped' | 'timeout';
    endedAt: number;
  }>;
}

export const DINNER_EVENT_TEMPLATES: readonly DinnerEventTemplate[] = [
  {
    id: 'evt-title',
    title: '限时专属称谓',
    description: '接下来 3 分钟内，全桌互称「老板」或「宝贝」，叫错或忘喊的当场领罚一口',
    durationSec: 180
  },
  {
    id: 'evt-no-realname',
    title: '禁说真名令',
    description: '接下来 3 分钟全场禁止直呼任何人的真实姓名或微信昵称，说漏嘴自罚半杯',
    durationSec: 180
  },
  {
    id: 'evt-embarrassing',
    title: '最近一件糗事',
    description: '倒计时结束前，顺时针每人 15 秒讲一件最近最社死的小糗事，最尴尬的获得全桌掌声',
    durationSec: 180
  },
  {
    id: 'evt-vote-pick',
    title: '突发匿名点名',
    description: '切到「匿名投票」马上发一题：今晚谁最会装醉逃酒？票数最高者接受全桌审问',
    durationSec: 120
  },
  {
    id: 'evt-how-we-met',
    title: '两人讲认识经历',
    description: '房主点名两位最熟的老友或伴侣，轮流讲讲第一次见面时对彼此最真实的吐槽印象',
    durationSec: 150
  },
  {
    id: 'evt-no-drink-word',
    title: '禁说「喝」字',
    description: '接下来 3 分钟内任何人说出「喝」字立刻补一口（不喝酒则改夸左边的人两句）',
    durationSec: 180
  },
  {
    id: 'evt-phone-down',
    title: '手机黑屏挑战',
    description: '所有人手机扣桌，接下来 3 分钟内谁先忍不住点亮屏幕看消息，谁就领罚',
    durationSec: 180
  },
  {
    id: 'evt-praise-chain',
    title: '熟人嘴甜接龙',
    description: '从房主开始顺时针每人夸右边的人一句具体优点，卡壳超过 5 秒或说得太敷衍重来',
    durationSec: 120
  }
];

export function createInitialDinnerEventState(): DinnerEventState {
  return {
    status: 'off',
    intervalSec: 300,
    nextTriggerAt: null,
    remainingWaitMs: null,
    activeEvent: null,
    usedTemplateIds: [],
    eventSeq: 0,
    history: []
  };
}

export function pickDinnerEventTemplate(
  usedTemplateIds: readonly string[],
  random: () => number = Math.random
): { template: DinnerEventTemplate; usedTemplateIds: string[] } {
  const usedSet = new Set(usedTemplateIds);
  let candidates = DINNER_EVENT_TEMPLATES.filter((t) => !usedSet.has(t.id));
  let nextUsed = [...usedTemplateIds];
  if (candidates.length === 0) {
    nextUsed = [];
    candidates = [...DINNER_EVENT_TEMPLATES];
  }
  const idx = Math.floor(random() * candidates.length);
  const template = candidates[Math.min(Math.max(idx, 0), candidates.length - 1)]!;
  return {
    template,
    usedTemplateIds: [...nextUsed, template.id]
  };
}
