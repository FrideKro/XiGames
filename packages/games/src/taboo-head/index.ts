import { dealTrap } from './traps.js';
import { z } from 'zod';
import type { GameModule, GamePlayerSeed, GameRecordSummaryDraft } from '@xigames/shared';

export const TABOO_SCENE_PRESETS = [
  '酒局微醺',
  '熟人互损',
  '深夜熟人',
  '饭局聚餐',
  '职场团建',
  '温和破冰'
] as const;

export const TABOO_SCENE_KEYS = [
  'dinner',
  'drinking',
  'banter',
  'adult',
  'workplace',
  'icebreaker'
] as const;

export type TabooSceneKey = (typeof TABOO_SCENE_KEYS)[number];

export const TABOO_SCENE_LABELS: Record<TabooSceneKey, string> = {
  dinner: '饭局聚餐',
  drinking: '酒局微醺',
  banter: '熟人互损',
  adult: '深夜熟人',
  workplace: '职场团建',
  icebreaker: '温和破冰'
};

const LABEL_TO_SCENE_KEY: Record<string, TabooSceneKey> = {
  饭局聚餐: 'dinner',
  饭局: 'dinner',
  聚餐: 'dinner',
  dinner: 'dinner',
  酒局微醺: 'drinking',
  酒局: 'drinking',
  微醺: 'drinking',
  drinking: 'drinking',
  熟人互损: 'banter',
  互损: 'banter',
  熟人: 'banter',
  banter: 'banter',
  深夜熟人: 'adult',
  深夜: 'adult',
  夫妻酒局: 'adult',
  成年人: 'adult',
  adult: 'adult',
  职场团建: 'workplace',
  职场: 'workplace',
  团建: 'workplace',
  workplace: 'workplace',
  温和破冰: 'icebreaker',
  破冰: 'icebreaker',
  温和: 'icebreaker',
  icebreaker: 'icebreaker'
};

const TABOO_ANY_SCENE_TOKENS = new Set([
  '任意',
  '任意场景',
  '不限',
  '不限场景',
  '全部',
  '全部场景',
  '随机',
  '随机场景'
]);

export interface TabooScenePreference {
  scenes: TabooSceneKey[];
  customScenes: string[];
}

export function parseTabooScenePreference(raw: string): TabooScenePreference {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { scenes: [], customScenes: [] };
  }
  const tokens = trimmed
    .split(/[、,，/|+;\s]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !TABOO_ANY_SCENE_TOKENS.has(part));

  const scenes: TabooSceneKey[] = [];
  const customScenes: string[] = [];

  for (const token of tokens) {
    const matched = LABEL_TO_SCENE_KEY[token.toLowerCase()] ?? LABEL_TO_SCENE_KEY[token];
    if (matched) {
      if (!scenes.includes(matched)) {
        scenes.push(matched);
      }
    } else if (!customScenes.includes(token)) {
      customScenes.push(token);
    }
  }

  return { scenes, customScenes };
}

export function parseTabooDisplayTokens(raw: string): string[] {
  const pref = parseTabooScenePreference(raw);
  return [...pref.scenes.map((s) => TABOO_SCENE_LABELS[s]), ...pref.customScenes];
}

export const tabooHeadConfigSchema = z.object({
  rescue: z.boolean().default(false),
  traps: z.boolean().default(false),
  hunting: z.boolean().default(false),
  scene: z.string().trim().max(80).default(''),
  cardMode: z.enum(['mixed', 'word', 'action']).default('mixed'),
  mode: z.enum(['classic', 'points']).default('classic'),
  durationMinutes: z.enum(['manual', '15', '30', '60']).default('manual'),
  lives: z.number().int().min(1).max(3).default(1),
  confirmRule: z.enum(['majority', 'two', 'host']).default('majority')
});

export type TabooHeadConfig = z.infer<typeof tabooHeadConfigSchema>;
export type TabooCardKind = 'word' | 'action';
export type TabooCardOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type TabooConfirmRule = TabooHeadConfig['confirmRule'];

export interface TabooCard {
  trap?: string;
  subjectId?: string;
  id: string;
  content: string;
  kind: TabooCardKind;
  scene: string;
  hint?: string;
  origin: TabooCardOrigin;
}

export interface TabooInitSeed {
  cards: TabooCard[];
  origin: TabooCardOrigin;
}

export interface TabooTriggeredRecord {
  card: TabooCard;
  triggeredAt: number;
  catcherId: string | null;
  method: 'accuse' | 'confess' | 'host';
}

export interface TabooPlayerServerSlot {
  baseCard: TabooCard | null;
  playerId: string;
  livesLeft: number;
  eliminated: boolean;
  eliminatedOrder: number | null;
  score: number;
  catchesCount: number;
  triggersCount: number;
  cardVersion: number;
  currentCard: TabooCard | null;
  triggeredCards: TabooTriggeredRecord[];
}

export interface TabooAccusation {
  id: string;
  targetPlayerId: string;
  accuserPlayerId: string;
  cardVersion: number;
  bounty: boolean;
  approvals: string[];
  rejects: string[];
  createdAt: number;
}

export interface TabooEvent {
  id: string;
  type: 'trigger' | 'replace' | 'dismiss';
  targetPlayerId: string;
  actorPlayerId: string;
  cardContent?: string;
  cardKind?: TabooCardKind;
  livesLeft?: number;
  eliminated?: boolean;
  message: string;
  createdAt: number;
}

export interface TabooTitleAward {
  title: string;
  playerId: string;
  description: string;
}

interface Rescue extends TabooAccusation {
  deadline: number;
  submitted: boolean;
  method: 'host' | 'accuse';
  actorPlayerId: string;
}
export interface TabooHeadServerState {
  seats: GamePlayerSeed[];
  pendingRescue: Rescue | null;
  matchId: string;
  accusationSeq: number;
  huntTargets: Record<string, string>;
  stage: 'playing' | 'finished';
  config: TabooHeadConfig;
  origin: TabooCardOrigin;
  players: Record<string, TabooPlayerServerSlot>;
  playerOrder: string[];
  reserveDeck: TabooCard[];
  activeAccusation: TabooAccusation | null;
  hostReplaceRemaining: number;
  eliminatedCount: number;
  events: TabooEvent[];
  eventCount: number;
  endsAt: number | null;
  winnerIds: string[];
  winReason: string | null;
  startedAt: number;
  endedAt: number | null;
}

export interface TabooPlayerPublicSlot {
  playerId: string;
  livesLeft: number;
  eliminated: boolean;
  eliminatedOrder: number | null;
  score: number;
  catchesCount: number;
  triggersCount: number;
  cardVersion: number;
  /** 仅对除本人外玩家及终局揭晓可见；当前玩家本人始终为 null */
  currentCard: TabooCard | null;
  triggeredCards: TabooTriggeredRecord[];
}

export interface TabooClientAccusation {
  id: string;
  targetPlayerId: string;
  accuserPlayerId: string;
  approvalsCount: number;
  rejectsCount: number;
  requiredApprovals: number;
  totalVoters: number;
  myVote: 'approve' | 'reject' | null;
  canVote: boolean;
  canCancel: boolean;
  canSelfConfess: boolean;
  canHostResolve: boolean;
  createdAt: number;
}

export interface TabooHeadClientState {
  kind: 'taboo-head';
  matchId: string;
  stage: 'playing' | 'finished';
  config: TabooHeadConfig;
  origin: TabooCardOrigin;
  playerOrder: string[];
  pendingRescue:
    | (Pick<Rescue, 'id' | 'targetPlayerId' | 'accuserPlayerId' | 'deadline' | 'submitted'> & {
        canJudge: boolean;
      })
    | null;
  myTargetId: string | null;
  mySlot: TabooPlayerPublicSlot;
  players: Record<string, TabooPlayerPublicSlot>;
  activeAccusation: TabooClientAccusation | null;
  hostReplaceRemaining: number;
  reserveCount: number;
  events: TabooEvent[];
  eventCount: number;
  endsAt: number | null;
  winnerIds: string[];
  winReason: string | null;
  titles: TabooTitleAward[];
  startedAt: number;
  endedAt: number | null;
}

// 仅经典旧客户端允许省略版本字段。积分畅玩和新版客户端的校验在 reduce 中统一处理
interface TabooMatchPayload {
  matchId?: unknown;
}
type CardPayload = TabooMatchPayload & { cardVersion?: unknown };
type AccusationPayload = TabooMatchPayload & { accusationId?: unknown };

export type TabooHeadAction =
  | { type: 'rescue-guess' | 'rescue-pass'; payload?: AccusationPayload }
  | { type: 'rescue-judge'; payload?: AccusationPayload & { correct?: unknown } }
  | { type: 'timeout-rescue'; payload?: AccusationPayload & { deadline?: unknown } }
  | { type: 'timeout-taboo'; payload?: { expectedEndsAt?: unknown } }
  | { type: 'accuse'; payload?: CardPayload & { targetPlayerId?: unknown } }
  | { type: 'vote-accusation'; payload?: AccusationPayload & { vote?: unknown } }
  | { type: 'cancel-accusation'; payload?: AccusationPayload }
  | { type: 'self-confess'; payload?: CardPayload }
  | { type: 'host-resolve-accusation'; payload?: AccusationPayload & { approve?: unknown } }
  | { type: 'replace-card'; payload?: CardPayload & { targetPlayerId?: unknown } }
  | { type: 'end-game'; payload?: TabooMatchPayload };

const FALLBACK_BUILTIN_CARDS: readonly Omit<TabooCard, 'id' | 'origin'>[] = [
  { content: '说“我”字', kind: 'word', scene: 'dinner', hint: '诱导对方自我介绍或表态' },
  { content: '说“不知道”', kind: 'word', scene: 'icebreaker', hint: '故意问一个冷门或刁钻问题' },
  { content: '摸头发或挠头', kind: 'action', scene: 'banter', hint: '暗示对方头发乱了或思考难题' },
  { content: '喝水或端杯子', kind: 'action', scene: 'drinking', hint: '主动举杯或聊口渴话题' },
  { content: '说“真的吗”', kind: 'word', scene: 'banter', hint: '分享一个夸张离谱的八卦' },
  { content: '低头看手机屏幕', kind: 'action', scene: 'workplace', hint: '假装发了群消息让他看' },
  { content: '说“为什么”', kind: 'word', scene: 'icebreaker', hint: '抛出一个没头没尾的结论' },
  { content: '笑出声并拍手', kind: 'action', scene: 'dinner', hint: '讲冷笑话或夸赞某件事' },
  { content: '说“其实”', kind: 'word', scene: 'workplace', hint: '引导对方替自己辩解' },
  { content: '翘二郎腿', kind: 'action', scene: 'banter', hint: '聊坐姿或故意让对方放松' },
  { content: '说“不是吧”', kind: 'word', scene: 'drinking', hint: '编一个离奇的反转故事' },
  { content: '叹气或深呼吸', kind: 'action', scene: 'workplace', hint: '聊加班、账单或周一早起' },
  { content: '说“等一下”', kind: 'word', scene: 'dinner', hint: '快速推进话题或假装抢菜' },
  {
    content: '点头超过三次',
    kind: 'action',
    scene: 'icebreaker',
    hint: '连续输出大家都赞同的废话'
  },
  { content: '说“哈哈”', kind: 'word', scene: 'banter', hint: '制造冷场或突然讲段子' },
  { content: '说“前任”', kind: 'word', scene: 'adult', hint: '聊聊婚前那些事' },
  { content: '双手抱臂', kind: 'action', scene: 'banter', hint: '请对方评评理' },
  { content: '托腮或撑下巴', kind: 'action', scene: 'dinner', hint: '聊发呆或让对方认真听你讲' }
];

function buildFallbackDeck(
  needed: number,
  cardMode: TabooHeadConfig['cardMode'],
  excludeContents: ReadonlySet<string> = new Set()
): TabooCard[] {
  const pool = FALLBACK_BUILTIN_CARDS.filter((item) =>
    cardMode === 'mixed' ? true : item.kind === cardMode
  );
  const effectivePool = pool.length > 0 ? pool : FALLBACK_BUILTIN_CARDS;
  const freshPool = effectivePool.filter((item) => !excludeContents.has(item.content));
  const candidatePool = [...(freshPool.length > 0 ? freshPool : effectivePool)];
  // Fisher-Yates 洗牌避免每次都按固定顺序发牌
  for (let i = candidatePool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidatePool[i], candidatePool[j]] = [candidatePool[j]!, candidatePool[i]!];
  }
  const result: TabooCard[] = [];
  for (let i = 0; i < needed; i += 1) {
    const base = candidatePool[i % candidatePool.length]!;
    result.push({
      id: `fallback-${i + 1}`,
      content: base.content,
      kind: base.kind,
      scene: base.scene,
      hint: base.hint,
      origin: 'builtin'
    });
  }
  return result;
}

// 随机环保证每人只被一人追踪。换卡时至少三人存活就更换该席的猎人
function assignHunts(
  config: TabooHeadConfig,
  slots: Record<string, TabooPlayerServerSlot>,
  previous: Record<string, string> = {},
  changedId?: string
): Record<string, string> {
  if (!config.hunting) return {};
  const ids = Object.values(slots)
    .filter((s) => !s.eliminated && s.currentCard)
    .map((s) => s.playerId);
  if (ids.length < 2) return {};
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  const next = (i: number) => ids[(i + 1) % ids.length]!;
  if (
    changedId &&
    ids.length > 2 &&
    ids.some((id, i) => previous[id] === changedId && next(i) === changedId)
  )
    ids.reverse();
  return Object.fromEntries(ids.map((id, i) => [id, next(i)]));
}

function getRequiredApprovals(confirmRule: TabooConfirmRule, totalVoters: number): number {
  if (totalVoters <= 0) return 1;
  if (confirmRule === 'host') return totalVoters + 1; // 仅通过房主裁定或自首生效
  if (confirmRule === 'two') return Math.min(2, totalVoters);
  return Math.floor(totalVoters / 2) + 1;
}

function computeTitles(state: TabooHeadServerState): TabooTitleAward[] {
  if (state.stage !== 'finished') return [];
  const slots = state.playerOrder
    .map((id) => state.players[id])
    .filter((s): s is TabooPlayerServerSlot => Boolean(s));
  if (slots.length === 0) return [];

  const awards: TabooTitleAward[] = [];
  const points = state.config.mode === 'points';
  for (const topWinnerId of points ? state.winnerIds : state.winnerIds.slice(0, 1)) {
    const winnerSlot = state.players[topWinnerId];
    if (winnerSlot) {
      awards.push({
        title: points || winnerSlot.eliminated ? '积分霸主' : '最后幸存者',
        playerId: topWinnerId,
        description: `总分 ${winnerSlot.score} 分，稳坐全场 C 位`
      });
    }
  }

  const topCatcher = [...slots].sort((a, b) => b.catchesCount - a.catchesCount)[0];
  if (topCatcher && topCatcher.catchesCount > 0) {
    awards.push({
      title: '首席钓鱼王',
      playerId: topCatcher.playerId,
      description: `成功抓获 ${topCatcher.catchesCount} 次现行`
    });
  }

  const firstEliminated = [...slots]
    .filter((s) => s.eliminatedOrder !== null)
    .sort((a, b) => (a.eliminatedOrder ?? 999) - (b.eliminatedOrder ?? 999))[0];
  if (firstEliminated) {
    awards.push({
      title: '最快破防王',
      playerId: firstEliminated.playerId,
      description: '率先踩雷揭晓禁忌，贡献全场第一波笑声'
    });
  }

  return awards;
}

function finalizeGame(
  state: TabooHeadServerState,
  now: number,
  reason: string
): TabooHeadServerState {
  const nextPlayers: Record<string, TabooPlayerServerSlot> = {};
  for (const id of state.playerOrder) {
    const slot = state.players[id];
    if (!slot) continue;
    nextPlayers[id] = {
      ...slot,
      score: state.config.mode === 'points' || slot.eliminated ? slot.score : slot.score + 3
    };
  }

  const rankedIds = [...state.playerOrder].sort((a, b) => {
    const sa = nextPlayers[a]!;
    const sb = nextPlayers[b]!;
    if (sa.score !== sb.score) return sb.score - sa.score;
    if (sa.eliminated !== sb.eliminated) return sa.eliminated ? 1 : -1;
    return (sb.eliminatedOrder ?? 999) - (sa.eliminatedOrder ?? 999);
  });

  const topScore = rankedIds[0] ? nextPlayers[rankedIds[0]]!.score : 0;
  const survivors = rankedIds.filter((id) => !nextPlayers[id]!.eliminated);
  const winnerIds =
    state.config.hunting && survivors.length === 1
      ? survivors
      : rankedIds.filter((id) => nextPlayers[id]!.score === topScore);

  return {
    ...state,
    stage: 'finished',
    huntTargets: {},
    pendingRescue: null,
    players: nextPlayers,
    activeAccusation: null,
    winnerIds,
    winReason: state.pendingRescue
      ? `${reason}，未决反猜已取消，不计分`
      : state.activeAccusation
        ? `${reason}，未决指认已取消，不计分`
        : reason,
    endedAt: now
  };
}

// 初始按内容去重，备用队列与场上卡互斥。离场的卡排到队尾，优先使用新卡。
function drawReplacement(state: TabooHeadServerState, slot: TabooPlayerServerSlot) {
  const [nextCard, ...nextDeck] = state.reserveDeck;
  if (!nextCard) throw new Error('禁忌备用卡不足');
  nextDeck.push(slot.baseCard!);
  const alive = state.seats.filter((p) => !state.players[p.id]?.eliminated);
  const occupied = new Set([
    ...Object.values(state.players).map((s) => s.currentCard?.content ?? ''),
    ...nextDeck.map((c) => c.content)
  ]);
  return {
    baseCard: nextCard,
    nextCard: dealTrap(nextCard, state.config, slot.playerId, alive, occupied),
    nextDeck
  };
}

function concealCardHistory(config: TabooHeadConfig) {
  return config.mode === 'points' || config.rescue || config.traps || config.hunting;
}

function resolveTriggerHit(
  state: TabooHeadServerState,
  targetPlayerId: string,
  catcherId: string | null,
  method: 'accuse' | 'confess' | 'host',
  now: number,
  actorPlayerId: string,
  rescued?: boolean
): { state: TabooHeadServerState; ended: boolean; toastMessage: string } {
  const target = state.players[targetPlayerId];
  if (!target || target.eliminated || !target.currentCard) {
    return { state, ended: false, toastMessage: '目标玩家当前无有效禁忌卡' };
  }

  const acc = state.activeAccusation;
  if (acc && (acc.targetPlayerId !== targetPlayerId || acc.cardVersion !== target.cardVersion))
    return { state, ended: false, toastMessage: '本次指认已失效' };
  if (state.config.rescue && method !== 'confess' && acc && rescued === undefined) {
    return {
      state: {
        ...state,
        activeAccusation: null,
        pendingRescue: { ...acc, method, actorPlayerId, submitted: false, deadline: now + 30000 }
      },
      ended: false,
      toastMessage: '已确认踩雷，等待本人反猜或放弃'
    };
  }
  const bonus =
    !rescued && method !== 'confess' && acc?.bounty && acc.accuserPlayerId === catcherId ? 2 : 0;
  const hitCard = target.currentCard;
  const points = state.config.mode === 'points';
  const nextLives = points || rescued ? target.livesLeft : Math.max(0, target.livesLeft - 1);
  const willEliminate = !points && nextLives === 0;
  const { nextCard, nextDeck, baseCard } = willEliminate
    ? { baseCard: null, nextCard: null, nextDeck: state.reserveDeck }
    : drawReplacement(state, target);

  const nextEliminatedCount = willEliminate ? state.eliminatedCount + 1 : state.eliminatedCount;
  const nextPlayers: Record<string, TabooPlayerServerSlot> = {};

  for (const id of state.playerOrder) {
    const slot = state.players[id];
    if (!slot) continue;

    if (id === targetPlayerId) {
      nextPlayers[id] = {
        ...slot,
        baseCard,
        score: target.score - (points && !rescued ? 1 : 0),
        triggersCount: target.triggersCount + 1,
        cardVersion: target.cardVersion + 1,
        livesLeft: nextLives,
        eliminated: willEliminate,
        eliminatedOrder: willEliminate ? nextEliminatedCount : slot.eliminatedOrder,
        currentCard: nextCard,
        triggeredCards: [
          ...slot.triggeredCards.slice(-39),
          { card: hitCard, triggeredAt: now, catcherId, method }
        ]
      };
    } else {
      let addedScore = willEliminate && !slot.eliminated ? 2 : 0;
      let addedCatches = 0;
      if (catcherId && id === catcherId) {
        addedScore += 2 + bonus;
        addedCatches = 1;
      }
      nextPlayers[id] = {
        ...slot,
        ...(willEliminate && slot.currentCard?.subjectId === targetPlayerId
          ? { currentCard: slot.baseCard, cardVersion: slot.cardVersion + 1 }
          : {}),
        score: slot.score + addedScore,
        catchesCount: slot.catchesCount + addedCatches
      };
    }
  }

  const triggerLabel = concealCardHistory(state.config)
    ? '踩中禁忌'
    : `踩中禁忌「${hitCard.content}」`;
  const event: TabooEvent = {
    id: `evt-${now}-${state.eventCount + 1}`,
    type: 'trigger',
    targetPlayerId,
    actorPlayerId,
    cardContent: hitCard.content,
    cardKind: hitCard.kind,
    livesLeft: nextLives,
    eliminated: willEliminate,
    message: rescued
      ? '反猜成功，免罚换卡，发起人 +2 分'
      : points
        ? catcherId
          ? '踩雷 −1 分并换卡，发起人 +2 分'
          : '自首 −1 分并换卡'
        : willEliminate
          ? `${triggerLabel}，已被淘汰出局`
          : `${triggerLabel}，扣除 1 点生命（剩余 ${nextLives} 点）并换发新词`,
    createdAt: now
  };

  let nextState: TabooHeadServerState = {
    ...state,
    players: nextPlayers,
    huntTargets: assignHunts(state.config, nextPlayers, state.huntTargets, targetPlayerId),
    reserveDeck: nextDeck,
    activeAccusation: null,
    eliminatedCount: nextEliminatedCount,
    eventCount: state.eventCount + 1,
    events: [event, ...state.events].slice(0, 40)
  };

  const aliveCount = state.playerOrder.filter((id) => !nextPlayers[id]?.eliminated).length;
  if (aliveCount <= 1) {
    const lastSurvivor = state.playerOrder.find((id) => !nextPlayers[id]?.eliminated);
    nextState = finalizeGame(
      nextState,
      now,
      lastSurvivor ? '场上仅剩最后一位幸存者，游戏结束' : '全员触犯禁忌，游戏结束'
    );
    return {
      state: nextState,
      ended: true,
      toastMessage: `禁忌触发：「${hitCard.content}」！对局结算完成`
    };
  }

  return {
    state: nextState,
    ended: false,
    toastMessage: concealCardHistory(state.config)
      ? event.message
      : willEliminate
        ? `抓获现行！禁忌「${hitCard.content}」已揭晓`
        : `抓获现行！「${hitCard.content}」已扣命并换发新词`
  };
}

function canJudge(state: TabooHeadServerState, id: string, isAdmin: boolean) {
  const pending = state.pendingRescue;
  if (!pending?.submitted || pending.targetPlayerId === id || !state.playerOrder.includes(id))
    return false;
  return isAdmin || state.seats.some((p) => p.id === pending.targetPlayerId && p.isAdmin);
}

export const tabooHeadModule: GameModule<
  TabooHeadConfig,
  TabooHeadServerState,
  TabooHeadClientState,
  TabooHeadAction
> = {
  meta: {
    id: 'taboo-head',
    name: '害你在心口难开',
    category: 'party',
    tagline: '反视角额头禁忌词，聊天设局诱导他人踩雷并抓现行',
    description:
      '每位玩家拥有自己的未知禁忌词或禁忌动作，手机端为每人隐藏自身禁忌、仅展示其他人的禁忌，通过对话诱导对方触犯后点击「抓现行」，可选经典生命值或不淘汰积分畅玩',
    minPlayers: 3,
    maxPlayers: 8,
    estimatedMinutes: '10-15 分钟',
    tags: ['反视角', '社交破冰', '爆笑整活'],
    aiPowered: true,
    status: 'ready'
  },

  configSchema: tabooHeadConfigSchema,

  defaultConfig: {
    rescue: false,
    traps: false,
    hunting: false,
    scene: '',
    cardMode: 'mixed',
    mode: 'classic',
    durationMinutes: 'manual',
    lives: 1,
    confirmRule: 'majority'
  },

  configFields: [
    {
      key: 'mode',
      label: '玩法',
      type: 'select',
      options: [
        { label: '经典生命值', value: 'classic' },
        { label: '积分畅玩（不淘汰）', value: 'points' }
      ],
      description: '畅玩抓中 +2 分，踩雷 −1 分并换卡，自首只扣本人分，最高分可并列'
    },
    {
      key: 'traps',
      type: 'boolean',
      label: '连环陷阱',
      description: '约两成发牌附加现场可判断的条件，仍按原规则抓现行'
    },
    {
      key: 'rescue',
      type: 'boolean',
      label: '反猜自救',
      description: '确认后限时 30 秒口述并裁定，猜中保命或免扣分，发起人只得基础分。自首无反猜'
    },
    {
      key: 'hunting',
      label: '秘密狩猎',
      type: 'boolean',
      description:
        '秘密指定目标，亲自发起并抓中额外 +2 分。触发或换卡后重新分配，经典局最后幸存者获胜'
    },
    {
      key: 'durationMinutes',
      label: '积分畅玩时长',
      type: 'select',
      options: [
        { label: '不限时，房主手动结算', value: 'manual' },
        ...['15', '30', '60'].map((value) => ({ label: `${value} 分钟`, value }))
      ],
      description: '仅积分畅玩生效，到时取消未决指认，房主可提前结算'
    },
    {
      key: 'cardMode',
      label: '禁忌类型',
      description: '决定发放到额头的是禁忌词、禁忌动作或两者混合',
      type: 'select',
      options: [
        { label: '词 + 动作混合（推荐）', value: 'mixed' },
        { label: '纯禁忌词（说话踩雷）', value: 'word' },
        { label: '纯禁忌动作（肢体踩雷）', value: 'action' }
      ]
    },
    {
      key: 'confirmRule',
      label: '抓现行确认规则',
      description: '决定触发抓现行时需要多少人同意才会生效',
      type: 'select',
      options: [
        { label: '多数确认（除本人外过半同意）', value: 'majority' },
        { label: '双人确认（2 人同意即生效）', value: 'two' },
        { label: '仅房主裁定（房主或本人自首生效）', value: 'host' }
      ]
    },
    {
      key: 'lives',
      label: '经典模式每人生命值',
      description: '1 命为经典一触即汰；2-3 命触犯后扣命并自动换新词',
      type: 'number',
      min: 1,
      max: 3,
      step: 1
    },
    {
      key: 'scene',
      label: '聚会场景偏好',
      description:
        '留空为任意场景随机出题；可点选多个内置场景或输入自定义场景（逗号/顿号/空格分隔）',
      type: 'text',
      placeholder: '例如：深夜熟人、酒局微醺、熟人互损',
      maxLength: 80
    }
  ],

  createInitialState({ players, config, now, seed }) {
    const parsedSeed = (seed as TabooInitSeed | undefined) ?? null;
    const cards: TabooCard[] = [];
    const seen = new Set<string>();
    for (const card of parsedSeed?.cards ?? []) {
      const key = card.content.trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      cards.push(card);
    }
    if (cards.length <= players.length) {
      cards.push(...buildFallbackDeck(players.length + 1 - cards.length, config.cardMode, seen));
    }
    const origin: TabooCardOrigin = parsedSeed?.origin ?? 'builtin';
    const playerOrder = players.map((p) => p.id);
    const playerSlots: Record<string, TabooPlayerServerSlot> = {};
    const occupied = new Set(cards.map((c) => c.content));

    players.forEach((player, idx) => {
      const assigned = cards[idx] ?? buildFallbackDeck(1, config.cardMode)[0]!;
      const currentCard = dealTrap(assigned, config, player.id, players, occupied);
      occupied.add(currentCard.content);
      playerSlots[player.id] = {
        baseCard: assigned,
        playerId: player.id,
        livesLeft: config.lives,
        eliminated: false,
        eliminatedOrder: null,
        score: 0,
        catchesCount: 0,
        triggersCount: 0,
        cardVersion: 0,
        currentCard,
        triggeredCards: []
      };
    });

    const reserveDeck = cards.slice(players.length);

    return {
      // 同一毫秒重开也要区分两局；编号仅用于动作关联，不用于鉴权
      matchId: `${now}-${Math.random().toString(36).slice(2)}`,
      seats: players,
      pendingRescue: null,
      accusationSeq: 0,
      huntTargets: assignHunts(config, playerSlots),
      stage: 'playing',
      config,
      origin,
      players: playerSlots,
      playerOrder,
      reserveDeck,
      activeAccusation: null,
      hostReplaceRemaining: 3,
      eliminatedCount: 0,
      eventCount: 0,
      endsAt:
        config.mode === 'points' && config.durationMinutes !== 'manual'
          ? now + Number(config.durationMinutes) * 60000
          : null,
      events: [],
      winnerIds: [],
      winReason: null,
      startedAt: now,
      endedAt: null
    };
  },

  reduce(state, action, context) {
    if (state.stage !== 'playing') {
      return {
        state,
        toast: { level: 'warn', message: '本局已结束，请重新开局或返回大厅' }
      };
    }

    const pending = state.pendingRescue;
    if (
      action.type === 'timeout-rescue' &&
      (!pending ||
        action.payload?.matchId !== state.matchId ||
        action.payload.accusationId !== pending.id ||
        action.payload.deadline !== pending.deadline)
    )
      return { state };
    // 截止瞬间即封盘，即使最后一票比定时回调先进入事件循环。
    if (action.type === 'timeout-taboo' && action.payload?.expectedEndsAt !== state.endsAt)
      return { state };
    if (state.endsAt != null && context.now >= state.endsAt) {
      const finished = finalizeGame(state, state.endsAt, '畅玩时间到，按总分结算');
      return {
        state: finished,
        ended: true,
        toast: { level: 'success', message: finished.winReason! }
      };
    }
    if (action.type === 'timeout-taboo') return { state };
    const versioned =
      state.config.rescue ||
      state.config.traps ||
      state.config.hunting ||
      state.config.mode === 'points' ||
      action.payload?.matchId !== undefined;
    if (versioned && action.payload?.matchId !== state.matchId) return { state };
    if (
      action.type === 'vote-accusation' ||
      action.type === 'host-resolve-accusation' ||
      action.type === 'cancel-accusation'
    ) {
      const id = action.payload?.accusationId;
      if (
        (versioned || id !== undefined) &&
        (!state.activeAccusation || id !== state.activeAccusation.id)
      )
        return { state };
    }
    if (
      action.type === 'self-confess' ||
      action.type === 'replace-card' ||
      action.type === 'accuse'
    ) {
      const id = action.type === 'self-confess' ? context.playerId : action.payload?.targetPlayerId;
      const version = action.payload?.cardVersion;
      if (
        (versioned || version !== undefined) &&
        (typeof id !== 'string' || version !== state.players[id]?.cardVersion)
      )
        return { state };
    }
    const actorSlot = state.players[context.playerId];
    if (!actorSlot) {
      return { state, toast: { level: 'error', message: '你不在当前对局中' } };
    }

    if (pending) {
      const isTarget = pending.targetPlayerId === context.playerId;
      const expired = context.now >= pending.deadline;
      let correct = false;
      if (!expired) {
        if (action.type === 'end-game' && context.isAdmin) {
          return { state: finalizeGame(state, context.now, '房主提前结算'), ended: true };
        }
        if (
          action.type !== 'rescue-pass' &&
          action.type !== 'rescue-guess' &&
          action.type !== 'rescue-judge'
        )
          return { state };
        if (action.payload?.accusationId !== pending.id) return { state };
        if (action.type === 'rescue-judge') {
          if (
            !pending.submitted ||
            !canJudge(state, context.playerId, context.isAdmin) ||
            typeof action.payload.correct !== 'boolean'
          )
            return { state };
          correct = action.payload.correct;
        } else {
          if (!isTarget || pending.submitted) return { state };
          if (action.type === 'rescue-guess')
            return { state: { ...state, pendingRescue: { ...pending, submitted: true } } };
        }
      }
      const hit = resolveTriggerHit(
        { ...state, activeAccusation: pending, pendingRescue: null },
        pending.targetPlayerId,
        pending.accuserPlayerId,
        pending.method,
        expired ? pending.deadline : context.now,
        pending.actorPlayerId,
        correct
      );
      return {
        state: hit.state,
        ended: hit.ended,
        toast: { level: 'info', message: expired ? '反猜超时，按未猜中处理' : hit.toastMessage }
      };
    }
    if (
      action.type === 'rescue-guess' ||
      action.type === 'rescue-pass' ||
      action.type === 'rescue-judge' ||
      action.type === 'timeout-rescue'
    )
      return { state };
    if (action.type === 'accuse') {
      if (state.config.hunting && actorSlot.eliminated) return { state };
      const targetPlayerId =
        typeof action.payload?.targetPlayerId === 'string' ? action.payload.targetPlayerId : '';
      const targetSlot = state.players[targetPlayerId];

      if (!targetSlot || targetSlot.eliminated || !targetSlot.currentCard) {
        return { state, toast: { level: 'warn', message: '只能对存活中的玩家发起抓现行' } };
      }
      if (targetPlayerId === context.playerId) {
        return { state, toast: { level: 'warn', message: '不能对自己发起抓现行' } };
      }

      if (state.activeAccusation) {
        if (state.activeAccusation.targetPlayerId !== targetPlayerId) {
          return {
            state,
            toast: { level: 'warn', message: '当前已有正在判定的抓现行，请先完成确认' }
          };
        }
        // 新版只有携带本次指认编号的投票才可跟票，兼容经典旧客户端的同目标抓现行
        if (versioned) return { state };
        const acc = state.activeAccusation;
        if (acc.approvals.includes(context.playerId)) {
          return { state };
        }
        const nextApprovals = [...acc.approvals, context.playerId];
        const nextRejects = acc.rejects.filter((id) => id !== context.playerId);
        const totalVoters = state.playerOrder.filter((id) => id !== targetPlayerId).length;
        const required = getRequiredApprovals(state.config.confirmRule, totalVoters);

        if (nextApprovals.length >= required) {
          const hit = resolveTriggerHit(
            state,
            targetPlayerId,
            acc.accuserPlayerId,
            'accuse',
            context.now,
            context.playerId
          );
          return {
            state: hit.state,
            ended: hit.ended,
            toast: { level: 'success', message: hit.toastMessage }
          };
        }

        return {
          state: {
            ...state,
            activeAccusation: {
              ...acc,
              approvals: nextApprovals,
              rejects: nextRejects
            }
          }
        };
      }

      const totalVoters = state.playerOrder.filter((id) => id !== targetPlayerId).length;
      const required = getRequiredApprovals(state.config.confirmRule, totalVoters);
      if (required <= 1) {
        const hit = resolveTriggerHit(
          state,
          targetPlayerId,
          context.playerId,
          'accuse',
          context.now,
          context.playerId
        );
        return {
          state: hit.state,
          ended: hit.ended,
          toast: { level: 'success', message: hit.toastMessage }
        };
      }

      return {
        state: {
          ...state,
          accusationSeq: state.accusationSeq + 1,
          activeAccusation: {
            id: `acc-${state.matchId}-${state.accusationSeq + 1}`,
            targetPlayerId,
            accuserPlayerId: context.playerId,
            cardVersion: targetSlot.cardVersion,
            bounty: state.huntTargets[context.playerId] === targetPlayerId,
            approvals: [context.playerId],
            rejects: [],
            createdAt: context.now
          }
        },
        toast: { level: 'info', message: '已发起抓现行判定，等待其他玩家确认' }
      };
    }

    if (action.type === 'vote-accusation') {
      const acc = state.activeAccusation;
      if (!acc) {
        return { state, toast: { level: 'warn', message: '当前没有进行中的抓现行判定' } };
      }
      if (context.playerId === acc.targetPlayerId) {
        return {
          state,
          toast: { level: 'warn', message: '被指认人无法参与投票，可点击「我认了」自首' }
        };
      }
      const vote = action.payload?.vote;
      if (vote !== 'approve' && vote !== 'reject') {
        return { state, toast: { level: 'error', message: '无效的投票选项' } };
      }

      const nextApprovals =
        vote === 'approve'
          ? Array.from(new Set([...acc.approvals, context.playerId]))
          : acc.approvals.filter((id) => id !== context.playerId);
      const nextRejects =
        vote === 'reject'
          ? Array.from(new Set([...acc.rejects, context.playerId]))
          : acc.rejects.filter((id) => id !== context.playerId);

      const totalVoters = state.playerOrder.filter((id) => id !== acc.targetPlayerId).length;
      const required = getRequiredApprovals(state.config.confirmRule, totalVoters);

      if (nextApprovals.length >= required) {
        const hit = resolveTriggerHit(
          state,
          acc.targetPlayerId,
          acc.accuserPlayerId,
          'accuse',
          context.now,
          context.playerId
        );
        return {
          state: hit.state,
          ended: hit.ended,
          toast: { level: 'success', message: hit.toastMessage }
        };
      }

      if (state.config.confirmRule !== 'host' && nextRejects.length > totalVoters - required) {
        const dismissEvt: TabooEvent = {
          id: `evt-${context.now}-${state.eventCount + 1}`,
          type: 'dismiss',
          targetPlayerId: acc.targetPlayerId,
          actorPlayerId: context.playerId,
          message: '多数人认为未触犯禁忌，本次抓现行已驳回',
          createdAt: context.now
        };
        return {
          state: {
            ...state,
            activeAccusation: null,
            eventCount: state.eventCount + 1,
            events: [dismissEvt, ...state.events].slice(0, 40)
          },
          toast: { level: 'info', message: '反对人数已达上限，本次抓现行已驳回' }
        };
      }

      return {
        state: {
          ...state,
          activeAccusation: {
            ...acc,
            approvals: nextApprovals,
            rejects: nextRejects
          }
        }
      };
    }

    if (action.type === 'cancel-accusation') {
      const acc = state.activeAccusation;
      if (!acc) {
        return { state, toast: { level: 'warn', message: '当前没有可撤回的判定' } };
      }
      if (acc.accuserPlayerId !== context.playerId && !context.isAdmin) {
        return { state, toast: { level: 'warn', message: '只有发起人或房主可撤回' } };
      }
      return {
        state: {
          ...state,
          activeAccusation: null
        },
        toast: { level: 'info', message: '已撤回本次抓现行判定' }
      };
    }

    if (action.type === 'self-confess') {
      const acc = state.activeAccusation;
      if (actorSlot.eliminated || !actorSlot.currentCard) {
        return { state, toast: { level: 'warn', message: '你当前没有生效中的禁忌卡' } };
      }
      if (acc && acc.targetPlayerId !== context.playerId) {
        return { state, toast: { level: 'warn', message: '请先等待当前判定结束' } };
      }
      const catcherId =
        state.config.mode !== 'points' && acc?.targetPlayerId === context.playerId
          ? acc.accuserPlayerId
          : null;
      const hit = resolveTriggerHit(
        state,
        context.playerId,
        catcherId,
        'confess',
        context.now,
        context.playerId
      );
      return {
        state: hit.state,
        ended: hit.ended,
        toast: { level: 'info', message: hit.toastMessage }
      };
    }

    if (action.type === 'host-resolve-accusation') {
      if (!context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅房主可执行直接裁定' } };
      }
      const acc = state.activeAccusation;
      if (!acc) {
        return { state, toast: { level: 'warn', message: '当前没有进行中的抓现行判定' } };
      }
      const approve = action.payload?.approve;
      if (typeof approve !== 'boolean') return { state };
      if (!approve) {
        const dismissEvt: TabooEvent = {
          id: `evt-${context.now}-${state.eventCount + 1}`,
          type: 'dismiss',
          targetPlayerId: acc.targetPlayerId,
          actorPlayerId: context.playerId,
          message: '房主裁定未触犯禁忌，本次抓现行已驳回',
          createdAt: context.now
        };
        return {
          state: {
            ...state,
            activeAccusation: null,
            eventCount: state.eventCount + 1,
            events: [dismissEvt, ...state.events].slice(0, 40)
          },
          toast: { level: 'info', message: '房主已驳回本次判定' }
        };
      }
      const hit = resolveTriggerHit(
        state,
        acc.targetPlayerId,
        acc.accuserPlayerId,
        'host',
        context.now,
        context.playerId
      );
      return {
        state: hit.state,
        ended: hit.ended,
        toast: { level: 'success', message: hit.toastMessage }
      };
    }

    if (action.type === 'replace-card') {
      if (!context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅房主可执行悄悄换词' } };
      }
      if (state.hostReplaceRemaining <= 0) {
        return { state, toast: { level: 'warn', message: '本局悄悄换词次数已用完' } };
      }
      const targetPlayerId =
        typeof action.payload?.targetPlayerId === 'string' ? action.payload.targetPlayerId : '';
      if (targetPlayerId === context.playerId) {
        return { state, toast: { level: 'warn', message: '不能更换自己的未知禁忌词' } };
      }
      const targetSlot = state.players[targetPlayerId];
      if (!targetSlot || targetSlot.eliminated || !targetSlot.currentCard) {
        return { state, toast: { level: 'warn', message: '只能为存活玩家更换禁忌词' } };
      }

      const { nextCard, nextDeck, baseCard } = drawReplacement(state, targetSlot);
      const nextActiveAccusation =
        state.activeAccusation?.targetPlayerId === targetPlayerId ? null : state.activeAccusation;

      const replaceEvt: TabooEvent = {
        id: `evt-${context.now}-${state.eventCount + 1}`,
        type: 'replace',
        targetPlayerId,
        actorPlayerId: context.playerId,
        message: '房主悄悄更换了该玩家的当前禁忌词',
        createdAt: context.now
      };

      return {
        state: {
          ...state,
          players: {
            ...state.players,
            [targetPlayerId]: {
              ...targetSlot,
              cardVersion: targetSlot.cardVersion + 1,
              baseCard,
              currentCard: nextCard
            }
          },
          reserveDeck: nextDeck,
          activeAccusation: nextActiveAccusation,
          huntTargets: assignHunts(state.config, state.players, state.huntTargets, targetPlayerId),
          hostReplaceRemaining: state.hostReplaceRemaining - 1,
          eventCount: state.eventCount + 1,
          events: [replaceEvt, ...state.events].slice(0, 40)
        },
        toast: { level: 'info', message: '已悄悄更换新的禁忌卡' }
      };
    }

    if (action.type === 'end-game') {
      if (!context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅房主可提前结算本局' } };
      }
      const finishedState = finalizeGame(state, context.now, '房主提前结算，揭晓全员禁忌');
      return {
        state: finishedState,
        ended: true,
        toast: { level: 'success', message: '对局已结算，全员禁忌大揭晓' }
      };
    }

    return { state, toast: { level: 'error', message: '未知操作类型' } };
  },

  projectState(state, playerId) {
    const pending = state.pendingRescue;
    const isFinished = state.stage === 'finished';
    const isParticipant = state.playerOrder.includes(playerId);
    // 回收卡可能再次发给本人，局中统一隐藏牌面历史，避免从前后快照的差异推断新卡
    const hideHistory = !isFinished && concealCardHistory(state.config);
    const hidden = isFinished ? undefined : state.players[playerId]?.currentCard?.content.trim();
    const projectedPlayers: Record<string, TabooPlayerPublicSlot> = {};

    for (const id of state.playerOrder) {
      const slot = state.players[id];
      if (!slot) continue;
      const canSeeCurrentCard = isFinished || (isParticipant && id !== playerId);
      projectedPlayers[id] = {
        playerId: slot.playerId,
        livesLeft: slot.livesLeft,
        eliminated: slot.eliminated,
        eliminatedOrder: slot.eliminatedOrder,
        score: slot.score,
        catchesCount: slot.catchesCount,
        triggersCount: slot.triggersCount,
        cardVersion: slot.cardVersion,
        currentCard: canSeeCurrentCard ? slot.currentCard : null,
        triggeredCards: hideHistory
          ? []
          : slot.triggeredCards.filter((t) => t.card.content.trim() !== hidden)
      };
    }

    const mySlot: TabooPlayerPublicSlot = projectedPlayers[playerId] ?? {
      playerId,
      livesLeft: 0,
      eliminated: true,
      eliminatedOrder: null,
      score: 0,
      catchesCount: 0,
      triggersCount: 0,
      cardVersion: 0,
      currentCard: null,
      triggeredCards: []
    };

    let clientAccusation: TabooClientAccusation | null = null;
    if (state.activeAccusation && !isFinished) {
      const acc = state.activeAccusation;
      const totalVoters = state.playerOrder.filter((id) => id !== acc.targetPlayerId).length;
      const requiredApprovals = getRequiredApprovals(state.config.confirmRule, totalVoters);
      const isTarget = acc.targetPlayerId === playerId;
      const myVote = acc.approvals.includes(playerId)
        ? 'approve'
        : acc.rejects.includes(playerId)
          ? 'reject'
          : null;

      const requesterSeedIsAdmin = false; // 由前端结合 snapshot.players.isAdmin 展示房主按钮，服务端 reduce 二次校验
      void requesterSeedIsAdmin;

      clientAccusation = {
        id: acc.id,
        targetPlayerId: acc.targetPlayerId,
        accuserPlayerId: acc.accuserPlayerId,
        approvalsCount: acc.approvals.length,
        rejectsCount: acc.rejects.length,
        requiredApprovals,
        totalVoters,
        myVote,
        canVote: !isTarget && state.config.confirmRule !== 'host',
        canCancel: acc.accuserPlayerId === playerId,
        canSelfConfess: isTarget,
        canHostResolve: true,
        createdAt: acc.createdAt
      };
    }

    const events = hideHistory
      ? state.events.map(({ cardContent: _content, cardKind: _kind, ...event }) => event)
      : hidden
        ? state.events.filter((e) => e.cardContent?.trim() !== hidden)
        : state.events;

    return {
      kind: 'taboo-head',
      matchId: state.matchId,
      stage: state.stage,
      config: state.config,
      origin: state.origin,
      playerOrder: state.playerOrder,
      pendingRescue: pending
        ? {
            id: pending.id,
            targetPlayerId: pending.targetPlayerId,
            accuserPlayerId: pending.accuserPlayerId,
            submitted: pending.submitted,
            deadline: pending.deadline,
            canJudge: canJudge(
              state,
              playerId,
              state.seats.some((p) => p.id === playerId && p.isAdmin)
            )
          }
        : null,
      mySlot,
      myTargetId: isParticipant ? (state.huntTargets[playerId] ?? null) : null,
      players: projectedPlayers,
      activeAccusation: clientAccusation,
      hostReplaceRemaining: state.hostReplaceRemaining,
      reserveCount: state.reserveDeck.length,
      eventCount: state.eventCount,
      endsAt: state.endsAt,
      events,
      winnerIds: state.winnerIds,
      winReason: state.winReason,
      titles: computeTitles(state),
      startedAt: state.startedAt,
      endedAt: state.endedAt
    };
  },

  extractRecordSummary(state, players: GamePlayerSeed[]): GameRecordSummaryDraft | null {
    if (state.stage !== 'finished') return null;

    const nameMap = new Map(players.map((p) => [p.id, p.name]));
    const winnerNames = state.winnerIds.map((id) => nameMap.get(id) ?? '玩家');
    const winnerSummary = winnerNames.length > 0 ? `${winnerNames.join('、')} 胜出` : '对局已结算';

    const sceneLabel = parseTabooDisplayTokens(state.config.scene).join('、') || '任意场景';
    const topicSummary =
      state.config.mode === 'points'
        ? `${sceneLabel} · 积分畅玩`
        : `${sceneLabel} · ${state.config.lives} 命局`;

    const cardsSummary = state.playerOrder.map((id) => {
      const slot = state.players[id];
      const allCards = [
        ...(slot?.triggeredCards.map((t) => t.card.content) ?? []),
        ...(slot?.currentCard ? [slot.currentCard.content] : [])
      ];
      return {
        playerName: nameMap.get(id) ?? '玩家',
        cards: allCards,
        eliminated: slot?.eliminated ?? false,
        score: slot?.score ?? 0
      };
    });

    return {
      winnerSummary,
      topicSummary,
      result: {
        winReason: state.winReason ?? '对局结算完成',
        scene: sceneLabel,
        mode: state.config.mode,
        durationMinutes: state.config.durationMinutes,
        eventCount: state.eventCount,
        lives: state.config.lives,
        cardsSummary
      },
      players: state.playerOrder.map((id) => {
        const slot = state.players[id];
        const cardText =
          slot?.currentCard?.content ??
          slot?.triggeredCards[slot.triggeredCards.length - 1]?.card.content ??
          '';
        return {
          playerSeatId: id,
          roleLabel: cardText ? `禁忌：${cardText}` : slot?.eliminated ? '已淘汰' : '幸存者',
          score: slot?.score ?? 0,
          isWinner: state.winnerIds.includes(id),
          detail: {
            triggersCount: slot?.triggersCount ?? 0,
            catchesCount: slot?.catchesCount ?? 0,
            eliminated: slot?.eliminated ?? false,
            cards: [
              ...(slot?.triggeredCards.map((t) => t.card.content) ?? []),
              ...(slot?.currentCard ? [slot.currentCard.content] : [])
            ]
          }
        };
      })
    };
  }
};
