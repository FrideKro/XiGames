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
  scene: z.string().trim().max(80).default(''),
  cardMode: z.enum(['mixed', 'word', 'action']).default('mixed'),
  lives: z.number().int().min(1).max(3).default(1),
  confirmRule: z.enum(['majority', 'two', 'host']).default('majority')
});

export type TabooHeadConfig = z.infer<typeof tabooHeadConfigSchema>;
export type TabooCardKind = 'word' | 'action';
export type TabooCardOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type TabooConfirmRule = TabooHeadConfig['confirmRule'];

export interface TabooCard {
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
  playerId: string;
  livesLeft: number;
  eliminated: boolean;
  eliminatedOrder: number | null;
  score: number;
  catchesCount: number;
  currentCard: TabooCard | null;
  triggeredCards: TabooTriggeredRecord[];
}

export interface TabooAccusation {
  id: string;
  targetPlayerId: string;
  accuserPlayerId: string;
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

export interface TabooHeadServerState {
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
  stage: 'playing' | 'finished';
  config: TabooHeadConfig;
  origin: TabooCardOrigin;
  playerOrder: string[];
  mySlot: TabooPlayerPublicSlot;
  players: Record<string, TabooPlayerPublicSlot>;
  activeAccusation: TabooClientAccusation | null;
  hostReplaceRemaining: number;
  reserveCount: number;
  events: TabooEvent[];
  winnerIds: string[];
  winReason: string | null;
  titles: TabooTitleAward[];
  startedAt: number;
  endedAt: number | null;
}

export type TabooHeadAction =
  | { type: 'accuse'; payload?: { targetPlayerId?: unknown } }
  | { type: 'vote-accusation'; payload?: { vote?: unknown } }
  | { type: 'cancel-accusation'; payload?: unknown }
  | { type: 'self-confess'; payload?: unknown }
  | { type: 'host-resolve-accusation'; payload?: { approve?: unknown } }
  | { type: 'replace-card'; payload?: { targetPlayerId?: unknown } }
  | { type: 'end-game'; payload?: unknown };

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
  const topWinnerId = state.winnerIds[0];
  if (topWinnerId) {
    const winnerSlot = state.players[topWinnerId];
    if (winnerSlot) {
      awards.push({
        title: winnerSlot.eliminated ? '积分霸主' : '最后幸存者',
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
      score: slot.eliminated ? slot.score : slot.score + 3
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
  const winnerIds = rankedIds.filter((id) => nextPlayers[id]!.score === topScore);

  return {
    ...state,
    stage: 'finished',
    players: nextPlayers,
    activeAccusation: null,
    winnerIds,
    winReason: reason,
    endedAt: now
  };
}

function resolveTriggerHit(
  state: TabooHeadServerState,
  targetPlayerId: string,
  catcherId: string | null,
  method: 'accuse' | 'confess' | 'host',
  now: number,
  actorPlayerId: string
): { state: TabooHeadServerState; ended: boolean; toastMessage: string } {
  const target = state.players[targetPlayerId];
  if (!target || target.eliminated || !target.currentCard) {
    return { state, ended: false, toastMessage: '目标玩家当前无有效禁忌卡' };
  }

  const hitCard = target.currentCard;
  const nextLives = Math.max(0, target.livesLeft - 1);
  const willEliminate = nextLives === 0;

  let nextDeck = state.reserveDeck;
  let nextCard: TabooCard | null = null;
  if (!willEliminate) {
    if (nextDeck.length > 0) {
      nextCard = nextDeck[0]!;
      nextDeck = nextDeck.slice(1);
    } else {
      const usedContents = new Set<string>();
      for (const s of Object.values(state.players)) {
        if (s.currentCard) usedContents.add(s.currentCard.content);
        for (const t of s.triggeredCards) usedContents.add(t.card.content);
      }
      nextCard = {
        ...buildFallbackDeck(1, state.config.cardMode, usedContents)[0]!,
        id: `extra-${now}-${targetPlayerId}`
      };
    }
  }

  const nextEliminatedCount = willEliminate ? state.eliminatedCount + 1 : state.eliminatedCount;
  const nextPlayers: Record<string, TabooPlayerServerSlot> = {};

  for (const id of state.playerOrder) {
    const slot = state.players[id];
    if (!slot) continue;

    if (id === targetPlayerId) {
      nextPlayers[id] = {
        ...slot,
        livesLeft: nextLives,
        eliminated: willEliminate,
        eliminatedOrder: willEliminate ? nextEliminatedCount : slot.eliminatedOrder,
        currentCard: nextCard,
        triggeredCards: [
          ...slot.triggeredCards,
          { card: hitCard, triggeredAt: now, catcherId, method }
        ]
      };
    } else {
      let addedScore = willEliminate && !slot.eliminated ? 2 : 0;
      let addedCatches = 0;
      if (catcherId && id === catcherId) {
        addedScore += 2;
        addedCatches = 1;
      }
      nextPlayers[id] = {
        ...slot,
        score: slot.score + addedScore,
        catchesCount: slot.catchesCount + addedCatches
      };
    }
  }

  const event: TabooEvent = {
    id: `evt-${now}-${state.events.length + 1}`,
    type: 'trigger',
    targetPlayerId,
    actorPlayerId,
    cardContent: hitCard.content,
    cardKind: hitCard.kind,
    livesLeft: nextLives,
    eliminated: willEliminate,
    message: willEliminate
      ? `踩中禁忌「${hitCard.content}」，已被淘汰出局`
      : `踩中禁忌「${hitCard.content}」，扣除 1 点生命（剩余 ${nextLives} 点）并换发新词`,
    createdAt: now
  };

  let nextState: TabooHeadServerState = {
    ...state,
    players: nextPlayers,
    reserveDeck: nextDeck,
    activeAccusation: null,
    eliminatedCount: nextEliminatedCount,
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
    toastMessage: willEliminate
      ? `抓获现行！禁忌「${hitCard.content}」已揭晓`
      : `抓获现行！「${hitCard.content}」已扣命并换发新词`
  };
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
      '每位玩家拥有自己的未知禁忌词或禁忌动作，手机端为每人隐藏自身禁忌、仅展示其他人的禁忌，通过对话诱导对方触犯后点击「抓现行」确认淘汰计分',
    minPlayers: 3,
    maxPlayers: 8,
    estimatedMinutes: '10-15 分钟',
    tags: ['反视角', '社交破冰', '爆笑整活'],
    aiPowered: true,
    status: 'ready'
  },

  configSchema: tabooHeadConfigSchema,

  defaultConfig: {
    scene: '',
    cardMode: 'mixed',
    lives: 1,
    confirmRule: 'majority'
  },

  configFields: [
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
      label: '每人生命值',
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
    const minNeeded = players.length * config.lives + 4;
    const cards: TabooCard[] =
      parsedSeed && Array.isArray(parsedSeed.cards) && parsedSeed.cards.length >= players.length
        ? parsedSeed.cards
        : buildFallbackDeck(minNeeded, config.cardMode);

    const origin: TabooCardOrigin = parsedSeed?.origin ?? 'builtin';
    const playerOrder = players.map((p) => p.id);
    const playerSlots: Record<string, TabooPlayerServerSlot> = {};

    players.forEach((player, idx) => {
      const assigned = cards[idx] ?? buildFallbackDeck(1, config.cardMode)[0]!;
      playerSlots[player.id] = {
        playerId: player.id,
        livesLeft: config.lives,
        eliminated: false,
        eliminatedOrder: null,
        score: 0,
        catchesCount: 0,
        currentCard: assigned,
        triggeredCards: []
      };
    });

    const reserveDeck = cards.slice(players.length);

    return {
      stage: 'playing',
      config,
      origin,
      players: playerSlots,
      playerOrder,
      reserveDeck,
      activeAccusation: null,
      hostReplaceRemaining: 3,
      eliminatedCount: 0,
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

    const actorSlot = state.players[context.playerId];
    if (!actorSlot) {
      return { state, toast: { level: 'error', message: '你不在当前对局中' } };
    }

    if (action.type === 'accuse') {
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
        // 多人同时抓同一目标时自动转为确认赞成票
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
          activeAccusation: {
            id: `acc-${context.now}`,
            targetPlayerId,
            accuserPlayerId: context.playerId,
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
          id: `evt-${context.now}-${state.events.length + 1}`,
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
      const catcherId = acc?.targetPlayerId === context.playerId ? acc.accuserPlayerId : null;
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
      const approve = Boolean(action.payload?.approve);
      if (!approve) {
        const dismissEvt: TabooEvent = {
          id: `evt-${context.now}-${state.events.length + 1}`,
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

      let nextDeck = state.reserveDeck;
      let nextCard: TabooCard;
      if (nextDeck.length > 0) {
        nextCard = nextDeck[0]!;
        nextDeck = nextDeck.slice(1);
      } else {
        const usedContents = new Set<string>();
        for (const s of Object.values(state.players)) {
          if (s.currentCard) usedContents.add(s.currentCard.content);
          for (const t of s.triggeredCards) usedContents.add(t.card.content);
        }
        nextCard = {
          ...buildFallbackDeck(1, state.config.cardMode, usedContents)[0]!,
          id: `replace-${context.now}-${targetPlayerId}`
        };
      }

      const nextActiveAccusation =
        state.activeAccusation?.targetPlayerId === targetPlayerId ? null : state.activeAccusation;

      const replaceEvt: TabooEvent = {
        id: `evt-${context.now}-${state.events.length + 1}`,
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
              currentCard: nextCard
            }
          },
          reserveDeck: nextDeck,
          activeAccusation: nextActiveAccusation,
          hostReplaceRemaining: state.hostReplaceRemaining - 1,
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
    const isFinished = state.stage === 'finished';
    const isParticipant = state.playerOrder.includes(playerId);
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
        currentCard: canSeeCurrentCard ? slot.currentCard : null,
        triggeredCards: slot.triggeredCards
      };
    }

    const mySlot: TabooPlayerPublicSlot = projectedPlayers[playerId] ?? {
      playerId,
      livesLeft: 0,
      eliminated: true,
      eliminatedOrder: null,
      score: 0,
      catchesCount: 0,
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

    return {
      kind: 'taboo-head',
      stage: state.stage,
      config: state.config,
      origin: state.origin,
      playerOrder: state.playerOrder,
      mySlot,
      players: projectedPlayers,
      activeAccusation: clientAccusation,
      hostReplaceRemaining: state.hostReplaceRemaining,
      reserveCount: state.reserveDeck.length,
      events: state.events,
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
    const topicSummary = `${sceneLabel} · ${state.config.lives} 命局`;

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
