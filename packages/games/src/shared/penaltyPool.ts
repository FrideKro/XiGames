export type PenaltyCategory = 'drinking' | 'roast' | 'romance' | 'couple' | 'late_night' | 'custom';

export type PenaltyRelation = 'any' | 'friends' | 'couples';
export type PenaltyIntensity = 1 | 2 | 3 | 4;

export interface PenaltyItem {
  id: string;
  category: PenaltyCategory;
  text: string;
  minPlayers: number;
  maxPlayers?: number;
  relation: PenaltyRelation;
  intensity: PenaltyIntensity;
  involvesAlcohol: boolean;
  nonAlcoholAlternative?: string;
  isCustom?: boolean;
}

export interface PenaltyPoolSeed {
  usedPenaltyIds?: string[];
  customPenalties?: string[];
  nonAlcohol?: boolean;
}

export interface ActivePenaltyDraw {
  triggerKey: string;
  source: 'pool' | 'truth' | 'legacy-custom';
  itemId: string;
  category: PenaltyCategory | 'truth';
  text: string;
  originalText: string;
  nonAlcoholAlternative?: string;
  involvesAlcohol: boolean;
  nonAlcoholApplied: boolean;
  isCustom: boolean;
  targetPlayerId?: string;
  targetPlayerName?: string;
  rerollCount: number;
  poolRotated: boolean;
  createdAt: number;
}

export interface PenaltyFilterOptions {
  playerCount?: number;
  category?: PenaltyCategory | 'all';
  relation?: PenaltyRelation | 'all';
  maxIntensity?: PenaltyIntensity;
  nonAlcoholOnly?: boolean;
  includeCustom?: boolean;
}

export interface PenaltyDrawResult {
  item: PenaltyItem | null;
  displayText: string;
  nonAlcoholApplied: boolean;
  usedIds: string[];
  rotated: boolean;
  exhausted: boolean;
}

export const PENALTY_CATEGORY_LABELS: Record<PenaltyCategory, string> = {
  drinking: '酒桌起哄',
  roast: '老友揭短',
  romance: '婚恋八卦',
  couple: '夫妻互损',
  late_night: '深夜话题',
  custom: '房主自定义'
};

export const BUILTIN_PENALTY_POOL: readonly PenaltyItem[] = [
  // 酒桌起哄
  {
    id: 'pen-drink-1',
    category: 'drinking',
    text: '满上一杯，现场点一位老友陪你干半杯，并说出选 TA 的损人理由',
    minPlayers: 2,
    relation: 'any',
    intensity: 1,
    involvesAlcohol: true,
    nonAlcoholAlternative: '现场点一位老友互夸对方 3 句肉麻话，说到笑场重来'
  },
  {
    id: 'pen-drink-2',
    category: 'drinking',
    text: '双手捧杯站起来做一段 15 秒的「今夜获奖感言」，说完一口闷',
    minPlayers: 2,
    relation: 'any',
    intensity: 1,
    involvesAlcohol: true,
    nonAlcoholAlternative: '站起来用播音腔发表 15 秒「今夜认栽宣言」，全场鼓掌才算过'
  },
  {
    id: 'pen-drink-3',
    category: 'drinking',
    text: '左右两边邻座各给你倒一口不同饮品混在一起，一口喝完不准皱眉',
    minPlayers: 3,
    relation: 'friends',
    intensity: 2,
    involvesAlcohol: true,
    nonAlcoholAlternative: '左右两边邻座各出一个表情包动作，你当场模仿定格 10 秒'
  },
  {
    id: 'pen-drink-4',
    category: 'drinking',
    text: '选桌上最能喝的人碰杯，对方喝一口你喝两口，并夸对方三句酒量惊人',
    minPlayers: 2,
    relation: 'any',
    intensity: 2,
    involvesAlcohol: true,
    nonAlcoholAlternative: '在今晚的微信群里发一个拼手气小红包，手气最差的人指定你下一轮外号'
  },
  {
    id: 'pen-drink-5',
    category: 'drinking',
    text: '接下来两轮每次举杯前都要先喊一句「各位老板我错了」，忘喊一次补半杯',
    minPlayers: 3,
    relation: 'friends',
    intensity: 2,
    involvesAlcohol: true,
    nonAlcoholAlternative:
      '接下来两轮每次开口说话前必须先称呼对方「尊贵的老板」，忘喊一次发一句语音夸对方'
  },
  {
    id: 'pen-drink-6',
    category: 'drinking',
    text: '指定一位玩家给你起一个今晚专属外号，接下来 15 分钟谁叫你外号你都要举杯回应',
    minPlayers: 2,
    relation: 'any',
    intensity: 1,
    involvesAlcohol: true,
    nonAlcoholAlternative:
      '指定一位玩家给你起一个今晚专属外号，接下来 15 分钟谁叫你外号你都要立刻应「到」'
  },

  // 老友揭短
  {
    id: 'pen-roast-1',
    category: 'roast',
    text: '当众交代你最近一次偷偷花钱但没敢报实价的东西和真实价格',
    minPlayers: 2,
    relation: 'any',
    intensity: 1,
    involvesAlcohol: false
  },
  {
    id: 'pen-roast-2',
    category: 'roast',
    text: '选在场一位最熟的朋友，说出 TA 最让你无语但一直没好意思当面吐槽的一个习惯',
    minPlayers: 3,
    relation: 'friends',
    intensity: 2,
    involvesAlcohol: false
  },
  {
    id: 'pen-roast-3',
    category: 'roast',
    text: '把手机相册翻到去年今天（或最近的第 10 张照片），给全桌看 3 秒并解释背景',
    minPlayers: 2,
    relation: 'friends',
    intensity: 2,
    involvesAlcohol: false
  },
  {
    id: 'pen-roast-4',
    category: 'roast',
    text: '坦白一次你喝断片或聚会迟到时编过的最离谱借口',
    minPlayers: 2,
    relation: 'any',
    intensity: 1,
    involvesAlcohol: false
  },
  {
    id: 'pen-roast-5',
    category: 'roast',
    text: '用 20 秒模仿在场某位朋友喝多或生气时的经典口头禅，让大家猜你学的是谁',
    minPlayers: 3,
    relation: 'friends',
    intensity: 2,
    involvesAlcohol: false
  },
  {
    id: 'pen-roast-6',
    category: 'roast',
    text: '打开外卖或购物记录，大声念出你最近一笔最像冤大头的消费',
    minPlayers: 2,
    relation: 'any',
    intensity: 1,
    involvesAlcohol: false
  },

  // 婚恋八卦
  {
    id: 'pen-romance-1',
    category: 'romance',
    text: '坦白你人生中做过最恋爱脑的一件事，细节讲够 30 秒，讲不够罚半杯',
    minPlayers: 2,
    relation: 'any',
    intensity: 2,
    involvesAlcohol: true,
    nonAlcoholAlternative: '坦白你人生中做过最恋爱脑的一件事，细节讲够 30 秒'
  },
  {
    id: 'pen-romance-2',
    category: 'romance',
    text: '如果前任现在突然发消息说「最近还好吗」，当场念出你会回的原话',
    minPlayers: 2,
    relation: 'any',
    intensity: 2,
    involvesAlcohol: false
  },
  {
    id: 'pen-romance-3',
    category: 'romance',
    text: '说出你选伴侣时嘴上说不在乎、心里其实最看重的一个现实条件',
    minPlayers: 2,
    relation: 'any',
    intensity: 2,
    involvesAlcohol: false
  },
  {
    id: 'pen-romance-4',
    category: 'romance',
    text: '分享一次你相亲或暧昧期遇到最下头的瞬间，不点名但要还原对话',
    minPlayers: 2,
    relation: 'any',
    intensity: 2,
    involvesAlcohol: false
  },
  {
    id: 'pen-romance-5',
    category: 'romance',
    text: '如果在场有一位异性/同性朋友被你拉去假装男女朋友见家长，你会选谁并说明理由',
    minPlayers: 3,
    relation: 'friends',
    intensity: 3,
    involvesAlcohol: false
  },

  // 夫妻互损
  {
    id: 'pen-couple-1',
    category: 'couple',
    text: '当着全桌的面吐槽另一半一个「婚前没发现、婚后天天忍」的小毛病，说完必须补一句夸奖',
    minPlayers: 2,
    relation: 'couples',
    intensity: 2,
    involvesAlcohol: false
  },
  {
    id: 'pen-couple-2',
    category: 'couple',
    text: '坦白你有没有藏过私房钱或小金库，最高峰存过多少、藏在哪（单身则说你最想怎么管钱）',
    minPlayers: 2,
    relation: 'any',
    intensity: 2,
    involvesAlcohol: false
  },
  {
    id: 'pen-couple-3',
    category: 'couple',
    text: '现场给另一半（或左边玩家）深情对视 15 秒并夸出对方三个具体优点，笑场就喝一口',
    minPlayers: 2,
    relation: 'couples',
    intensity: 2,
    involvesAlcohol: true,
    nonAlcoholAlternative:
      '现场给另一半（或左边玩家）深情对视 15 秒并夸出对方三个具体优点，笑场重来'
  },
  {
    id: 'pen-couple-4',
    category: 'couple',
    text: '如实交代最近一次和伴侣吵架/冷战谁先低头、导火索是什么，不许敷衍',
    minPlayers: 2,
    relation: 'couples',
    intensity: 2,
    involvesAlcohol: false
  },
  {
    id: 'pen-couple-5',
    category: 'couple',
    text: '如果今天你们互换手机解锁看 3 分钟，你最怕对方先点开哪个 App',
    minPlayers: 2,
    relation: 'couples',
    intensity: 3,
    involvesAlcohol: false
  },

  // 深夜话题
  {
    id: 'pen-night-1',
    category: 'late_night',
    text: '用 1 到 10 分给自己最近的亲密生活打分，并说出一个最想提升的细节',
    minPlayers: 2,
    relation: 'any',
    intensity: 4,
    involvesAlcohol: false
  },
  {
    id: 'pen-night-2',
    category: 'late_night',
    text: '坦白一个你觉得最有氛围感的调情细节或最容易让你瞬间上头的瞬间',
    minPlayers: 2,
    relation: 'any',
    intensity: 3,
    involvesAlcohol: false
  },
  {
    id: 'pen-night-3',
    category: 'late_night',
    text: '说说你在亲密关系里最主动的一次，或者最想尝试但一直没开口提过的场景',
    minPlayers: 2,
    relation: 'any',
    intensity: 4,
    involvesAlcohol: false
  },
  {
    id: 'pen-night-4',
    category: 'late_night',
    text: '如果你喝到微醺，会变得更粘人、更话痨还是更大胆？让在场最了解你的人当场验证',
    minPlayers: 2,
    relation: 'any',
    intensity: 3,
    involvesAlcohol: true,
    nonAlcoholAlternative: '坦白你心动上头时最明显的反常表现，让在场最了解你的人当场验证'
  },
  {
    id: 'pen-night-5',
    category: 'late_night',
    text: '直白回答：你更看重「颜值身材」「情绪价值」还是「夜生活契合度」，按心里真实顺序排出来',
    minPlayers: 2,
    relation: 'any',
    intensity: 3,
    involvesAlcohol: false
  }
];

export const IN_PLACE_TRUTH_PROMPTS: readonly { id: string; text: string }[] = [
  { id: 'ipt-1', text: '在场所有人里，如果只能选一个人借你十万块且不打欠条，你觉得谁最可能秒转？' },
  { id: 'ipt-2', text: '说出你手机里备注最敷衍、但联系频率却很高的一个人是谁' },
  { id: 'ipt-3', text: '最近一年里，你有没有对伴侣或老友撒过一个至今没被拆穿的小谎？' },
  { id: 'ipt-4', text: '如果能一键删掉自己过去感情里最尴尬的一晚，你会删掉哪件事？' },
  { id: 'ipt-5', text: '坦白说，今晚饭局散场后你心里最想立刻回家睡觉，还是其实想继续转场？' },
  { id: 'ipt-6', text: '你觉得自己在伴侣眼中最大的优点和最让人抓狂的缺点分别是什么？' },
  { id: 'ipt-7', text: '有没有哪一次聚会你假装喝多或假装有事提前溜走，真实原因是什么？' },
  { id: 'ipt-8', text: '直说：你对另一半的异性/同性好朋友，真实容忍底线到底在哪里？' },
  { id: 'ipt-9', text: '你刷手机时最不想被旁边人突然瞥见的搜索记录或关注列表是什么类型？' },
  { id: 'ipt-10', text: '在场谁给你的第一印象和现在熟了之后的反差最大？具体差在哪？' }
];

export function makeCustomPenaltyId(text: string): string {
  const normalized = text.trim();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) | 0;
  }
  return `pen-custom-${Math.abs(hash).toString(36)}-${normalized.length}`;
}

export function buildRoomPenaltyPool(customPenalties: readonly string[] = []): PenaltyItem[] {
  const seen = new Set<string>();
  const customItems: PenaltyItem[] = [];
  for (const raw of customPenalties) {
    const text = typeof raw === 'string' ? raw.trim().slice(0, 80) : '';
    if (!text) continue;
    const id = makeCustomPenaltyId(text);
    if (seen.has(id)) continue;
    seen.add(id);
    customItems.push({
      id,
      category: 'custom',
      text,
      minPlayers: 1,
      relation: 'any',
      intensity: 2,
      involvesAlcohol: false,
      isCustom: true
    });
  }
  return [...customItems, ...BUILTIN_PENALTY_POOL];
}

export function filterPenaltyPool(
  pool: readonly PenaltyItem[],
  filter: PenaltyFilterOptions = {}
): PenaltyItem[] {
  const {
    playerCount,
    category = 'all',
    relation = 'all',
    maxIntensity = 4,
    nonAlcoholOnly = false,
    includeCustom = true
  } = filter;

  return pool.filter((item) => {
    if (!includeCustom && item.isCustom) return false;
    if (category !== 'all' && item.category !== category) return false;
    if (
      typeof playerCount === 'number' &&
      playerCount > 0 &&
      (item.minPlayers > playerCount ||
        (item.maxPlayers !== undefined && item.maxPlayers < playerCount))
    ) {
      return false;
    }
    if (relation !== 'all' && item.relation !== 'any' && item.relation !== relation) {
      return false;
    }
    if (!item.isCustom && item.intensity > maxIntensity) {
      return false;
    }
    if (nonAlcoholOnly && item.involvesAlcohol && !item.nonAlcoholAlternative) {
      return false;
    }
    return true;
  });
}

export function resolvePenaltyDisplayText(
  item: PenaltyItem,
  nonAlcoholOnly: boolean
): { displayText: string; nonAlcoholApplied: boolean } {
  if (nonAlcoholOnly && item.involvesAlcohol && item.nonAlcoholAlternative) {
    return {
      displayText: item.nonAlcoholAlternative,
      nonAlcoholApplied: true
    };
  }
  return {
    displayText: item.text,
    nonAlcoholApplied: false
  };
}

export function drawFromPenaltyPool(
  pool: readonly PenaltyItem[],
  usedIds: readonly string[],
  options: {
    filter?: PenaltyFilterOptions;
    excludeId?: string;
    preferCustom?: boolean;
    random?: () => number;
  } = {}
): PenaltyDrawResult {
  const rng = options.random ?? Math.random;
  const nonAlcoholOnly = options.filter?.nonAlcoholOnly === true;
  const matching = filterPenaltyPool(pool, options.filter);

  if (matching.length === 0) {
    return {
      item: null,
      displayText: '',
      nonAlcoholApplied: false,
      usedIds: [...usedIds],
      rotated: false,
      exhausted: true
    };
  }

  const usedSet = new Set(usedIds);
  let candidates = matching.filter((item) => !usedSet.has(item.id));
  let rotated = false;
  let nextUsed = [...usedIds];

  if (candidates.length === 0) {
    rotated = true;
    const matchIds = new Set(matching.map((m) => m.id));
    nextUsed = nextUsed.filter((id) => !matchIds.has(id));
    candidates = [...matching];
  }

  if (options.excludeId && candidates.length > 1) {
    const filtered = candidates.filter((item) => item.id !== options.excludeId);
    if (filtered.length > 0) {
      candidates = filtered;
    }
  }

  if (options.preferCustom) {
    const customCandidates = candidates.filter((item) => item.isCustom);
    if (customCandidates.length > 0) {
      candidates = customCandidates;
    }
  }

  const idx = Math.floor(rng() * candidates.length);
  const picked = candidates[Math.min(Math.max(idx, 0), candidates.length - 1)]!;
  const resolved = resolvePenaltyDisplayText(picked, nonAlcoholOnly);
  const updatedUsed = [...nextUsed.filter((id) => id !== picked.id), picked.id].slice(-200);

  return {
    item: picked,
    displayText: resolved.displayText,
    nonAlcoholApplied: resolved.nonAlcoholApplied,
    usedIds: updatedUsed,
    rotated,
    exhausted: false
  };
}

export function drawInPlaceTruth(
  usedIds: readonly string[],
  excludeId?: string,
  random: () => number = Math.random
): { id: string; text: string; usedIds: string[]; rotated: boolean } {
  const usedSet = new Set(usedIds);
  let candidates = IN_PLACE_TRUTH_PROMPTS.filter((p) => !usedSet.has(p.id));
  let rotated = false;
  let nextUsed = [...usedIds];

  if (candidates.length === 0) {
    rotated = true;
    const truthIds = new Set(IN_PLACE_TRUTH_PROMPTS.map((p) => p.id));
    nextUsed = nextUsed.filter((id) => !truthIds.has(id));
    candidates = [...IN_PLACE_TRUTH_PROMPTS];
  }

  if (excludeId && candidates.length > 1) {
    const filtered = candidates.filter((p) => p.id !== excludeId);
    if (filtered.length > 0) {
      candidates = filtered;
    }
  }

  const idx = Math.floor(random() * candidates.length);
  const picked = candidates[Math.min(Math.max(idx, 0), candidates.length - 1)]!;
  const updatedUsed = [...nextUsed.filter((id) => id !== picked.id), picked.id].slice(-200);

  return {
    id: picked.id,
    text: picked.text,
    usedIds: updatedUsed,
    rotated
  };
}
