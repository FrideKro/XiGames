import type { GameConfigField, GameModule, GamePlayerSeed } from '@xigames/shared';
import { z } from 'zod';

export type OnuwRole =
  | 'werewolf'
  | 'minion'
  | 'mason'
  | 'seer'
  | 'robber'
  | 'troublemaker'
  | 'drunk'
  | 'insomniac'
  | 'tanner'
  | 'hunter'
  | 'villager';

export type OnuwNightStepRole =
  'werewolf' | 'minion' | 'mason' | 'seer' | 'robber' | 'troublemaker' | 'drunk' | 'insomniac';

export type OnuwTeam = 'village' | 'werewolf' | 'tanner';

export type OnuwPreset = 'classic' | 'chaos' | 'mindgame';

export type OnuwStage = 'role-reveal' | 'night' | 'discussion' | 'voting' | 'finished';

export interface OnuwRoleMeta {
  id: OnuwRole;
  name: string;
  team: OnuwTeam;
  wakeOrder: number | null;
  summary: string;
  nightPrompt: string;
}

export const ONUW_NIGHT_ORDER: readonly OnuwNightStepRole[] = [
  'werewolf',
  'minion',
  'mason',
  'seer',
  'robber',
  'troublemaker',
  'drunk',
  'insomniac'
];

export const ONUW_ROLE_ORDER: readonly OnuwRole[] = [
  'werewolf',
  'minion',
  'mason',
  'seer',
  'robber',
  'troublemaker',
  'drunk',
  'insomniac',
  'tanner',
  'hunter',
  'villager'
];

export const ONUW_ROLE_META: Record<OnuwRole, OnuwRoleMeta> = {
  werewolf: {
    id: 'werewolf',
    name: '狼人',
    team: 'werewolf',
    wakeOrder: 1,
    summary: '彼此互认狼队友；若自己是场上唯一狼人且开启独狼看牌，可偷看 1 张中央底牌',
    nightPrompt: '确认狼队友；若为独狼且允许看牌，可选择查看 1 张中央底牌'
  },
  minion: {
    id: 'minion',
    name: '爪牙',
    team: 'werewolf',
    wakeOrder: 2,
    summary:
      '属于狼人阵营，夜晚知道谁是狼人（狼人不知道你是爪牙）；若自身被投出局且狼人全活，狼队依然获胜',
    nightPrompt: '查看场上哪些玩家持有初始狼人身份'
  },
  mason: {
    id: 'mason',
    name: '守夜人',
    team: 'village',
    wakeOrder: 3,
    summary: '好人阵营，夜晚两张守夜人彼此互认；若只见自己一人，则另一张在中央底牌区',
    nightPrompt: '确认另一名初始守夜人身份是否在场'
  },
  seer: {
    id: 'seer',
    name: '预言家',
    team: 'village',
    wakeOrder: 4,
    summary: '好人阵营，夜晚可查验 1 名其他玩家的当前身份，或查看 2 张中央底牌',
    nightPrompt: '选择查验 1 名其他玩家，或查看 2 张中央底牌'
  },
  robber: {
    id: 'robber',
    name: '强盗',
    team: 'village',
    wakeOrder: 5,
    summary: '夜晚可与 1 名其他玩家交换身份牌，并立即查看自己换来的新身份（按新身份结算阵营）',
    nightPrompt: '选择 1 名其他玩家交换底牌并查看你的新身份'
  },
  troublemaker: {
    id: 'troublemaker',
    name: '捣蛋鬼',
    team: 'village',
    wakeOrder: 6,
    summary: '好人阵营，夜晚可秘密互换另外 2 名玩家的底牌（不查看牌面）',
    nightPrompt: '选择 2 名其他玩家秘密互换他们的底牌'
  },
  drunk: {
    id: 'drunk',
    name: '酒鬼',
    team: 'village',
    wakeOrder: 7,
    summary: '必须将自己的身份牌与 1 张中央底牌互换，且不知道换来的新身份是什么',
    nightPrompt: '选择 1 张中央底牌与你自己的身份牌互换（不查看新牌）'
  },
  insomniac: {
    id: 'insomniac',
    name: '失眠者',
    team: 'village',
    wakeOrder: 8,
    summary: '好人阵营，夜晚最后醒来查看自己当前持有的最终身份（判断是否被强盗或捣蛋鬼换走）',
    nightPrompt: '查看你当前持有的身份牌是否已被他人交换'
  },
  tanner: {
    id: 'tanner',
    name: '皮匠',
    team: 'tanner',
    wakeOrder: null,
    summary: '独立第三阵营！只有自己被投票出局时才获胜（若狼人未死则独占胜利，狼人同死则共赢）',
    nightPrompt: '夜晚无行动，天亮后设法诱导大家投你出局'
  },
  hunter: {
    id: 'hunter',
    name: '猎人',
    team: 'village',
    wakeOrder: null,
    summary: '好人阵营，若自己在投票中出局，你投票指向的玩家也会被一同连带处决',
    nightPrompt: '夜晚无行动，投票阶段你的每一票都可能触发连带处决'
  },
  villager: {
    id: 'villager',
    name: '村民',
    team: 'village',
    wakeOrder: null,
    summary: '纯正的好人阵营成员，没有任何夜晚技能，全靠白天倾听与逻辑推理找出狼人',
    nightPrompt: '夜晚安心熟睡，天亮后结合发言推断真假线索'
  }
};

export const oneNightWerewolfConfigSchema = z.object({
  preset: z.enum(['classic', 'chaos', 'mindgame']).default('classic'),
  nightStepSeconds: z.number().int().min(1).max(30).default(12),
  discussionSeconds: z.number().int().min(5).max(600).default(240),
  loneWolfPeek: z.boolean().default(true),
  includeTanner: z.boolean().default(false),
  includeHunter: z.boolean().default(false),
  enableAiRecap: z.boolean().default(true)
});

export type OneNightWerewolfConfig = z.infer<typeof oneNightWerewolfConfigSchema>;

export interface OnuwPrivateInsight {
  id: string;
  stepRole: OnuwNightStepRole;
  title: string;
  detail: string;
  revealedRoles?: Array<{ label: string; role: OnuwRole }>;
  createdAt: number;
}

export type OnuwClaimValue = OnuwRole | 'refuse';

export interface OnuwClaimEntry {
  seq: number;
  playerId: string;
  claim: OnuwClaimValue;
  createdAt: number;
}

export interface OnuwNightReplayStep {
  stepIndex: number;
  stepRole: OnuwNightStepRole | 'initial';
  actorPlayerId: string | null;
  actionKind: string;
  summary: string;
  rolesAfter: Record<string, OnuwRole>;
  centerRolesAfter: [OnuwRole, OnuwRole, OnuwRole];
  changedPlayerIds: string[];
  changedCenterIndices: number[];
}

export interface OnuwNightEvent {
  seq: number;
  stepRole: OnuwNightStepRole;
  actorPlayerId: string | null;
  actionKind: string;
  summary: string;
  swapDetail?: {
    fromLabel: string;
    toLabel: string;
    fromRole: OnuwRole;
    toRole: OnuwRole;
  };
  changedPlayerIds?: string[];
  changedCenterIndices?: number[];
  rolesAfter?: Record<string, OnuwRole>;
  centerRolesAfter?: [OnuwRole, OnuwRole, OnuwRole];
  createdAt: number;
}

export interface OnuwAiRecapState {
  status: 'idle' | 'generating' | 'ready';
  text: string | null;
  origin: 'ai' | 'local' | null;
}

export interface OnuwRevealedSummary {
  initialRoles: Record<string, OnuwRole>;
  currentRoles: Record<string, OnuwRole>;
  initialCenterRoles: [OnuwRole, OnuwRole, OnuwRole];
  currentCenterRoles: [OnuwRole, OnuwRole, OnuwRole];
  votes: Record<string, string>;
  tallies: Record<string, number>;
  eliminatedPlayerIds: string[];
  hunterCollateralIds: string[];
  winningTeams: OnuwTeam[];
  winnerPlayerIds: string[];
  winReason: string;
  nightEvents: OnuwNightEvent[];
  nightReplay: OnuwNightReplayStep[];
  claimsByPlayer: Record<string, OnuwClaimValue>;
  claimHistory: OnuwClaimEntry[];
  aiRecap: OnuwAiRecapState;
}

export interface OneNightWerewolfServerState {
  stage: OnuwStage;
  config: OneNightWerewolfConfig;
  deckRoles: OnuwRole[];
  participantIds?: string[];
  initialRoles: Record<string, OnuwRole>;
  currentRoles: Record<string, OnuwRole>;
  initialCenterRoles: [OnuwRole, OnuwRole, OnuwRole];
  currentCenterRoles: [OnuwRole, OnuwRole, OnuwRole];
  readyForNightIds: string[];
  nightSteps: OnuwNightStepRole[];
  nightStepIndex: number;
  stepStartedAt: number | null;
  stepEndsAt: number | null;
  stepActedBy: string[];
  privateInsights: Record<string, OnuwPrivateInsight[]>;
  nightEvents: OnuwNightEvent[];
  discussionStartedAt: number | null;
  discussionEndsAt: number | null;
  claimsByPlayer: Record<string, OnuwClaimValue>;
  claimHistory: OnuwClaimEntry[];
  voteReadyPlayerIds: string[];
  votes: Record<string, string>;
  eliminatedPlayerIds: string[];
  hunterCollateralIds: string[];
  winningTeams: OnuwTeam[];
  winnerPlayerIds: string[];
  winReason: string | null;
  aiRecap: OnuwAiRecapState;
  startedAt: number;
}

export interface OneNightWerewolfClientState {
  kind: 'one-night-werewolf';
  stage: OnuwStage;
  config: OneNightWerewolfConfig;
  deckRoles: OnuwRole[];
  myInitialRole: OnuwRole | null;
  readyForNightIds: string[];
  nightProgress: {
    steps: OnuwNightStepRole[];
    currentStepIndex: number;
    currentStepRole: OnuwNightStepRole | null;
    stepStartedAt: number | null;
    stepEndsAt: number | null;
    isMyTurn: boolean;
    hasActedThisStep: boolean;
    canUseLoneWolfPeek: boolean;
  };
  myNightInsights: OnuwPrivateInsight[];
  discussionEndsAt: number | null;
  claimsByPlayer: Record<string, OnuwClaimValue>;
  claimHistory: OnuwClaimEntry[];
  voteReadyPlayerIds: string[];
  votedPlayerIds: string[];
  myVoteTargetId: string | null;
  serverNow: number;
  revealedSummary?: OnuwRevealedSummary;
}

export type OnuwNightActionPayload =
  | { kind: 'werewolf-peek-center'; centerIndex: number }
  | { kind: 'seer-peek-player'; targetPlayerId: string }
  | { kind: 'seer-peek-center'; centerIndices: [number, number] }
  | { kind: 'robber-swap'; targetPlayerId: string }
  | { kind: 'troublemaker-swap'; targetPlayerIds: [string, string] }
  | { kind: 'drunk-swap-center'; centerIndex: number }
  | { kind: 'skip' };

export type OneNightWerewolfAction =
  | { type: 'confirm-ready-night'; payload?: unknown }
  | { type: 'start-night'; payload?: unknown }
  | { type: 'night-action'; payload?: OnuwNightActionPayload | unknown }
  | { type: 'advance-night-step'; payload?: { expectedStepIndex?: unknown } | unknown }
  | { type: 'submit-claim'; payload?: { claim?: unknown } | unknown }
  | { type: 'toggle-vote-ready'; payload?: unknown }
  | { type: 'start-voting'; payload?: unknown }
  | { type: 'auto-start-voting'; payload?: unknown }
  | { type: 'submit-vote'; payload?: { targetPlayerId?: unknown } | unknown }
  | { type: 'finalize-voting'; payload?: unknown }
  | {
      type: 'set-ai-recap';
      payload?: { status?: unknown; text?: unknown; origin?: unknown } | unknown;
    }
  | { type: 'regenerate-recap'; payload?: unknown };

export interface OnuwInitSeed {
  playerRoles?: Record<string, OnuwRole>;
  centerRoles?: [OnuwRole, OnuwRole, OnuwRole];
}

const CLASSIC_POOL: readonly OnuwRole[] = [
  'werewolf',
  'werewolf',
  'seer',
  'robber',
  'troublemaker',
  'villager',
  'drunk',
  'insomniac',
  'minion',
  'hunter',
  'villager'
];

const CHAOS_POOL: readonly OnuwRole[] = [
  'werewolf',
  'werewolf',
  'robber',
  'troublemaker',
  'drunk',
  'insomniac',
  'seer',
  'tanner',
  'minion',
  'hunter',
  'villager'
];

const MINDGAME_BY_COUNT: Record<number, readonly OnuwRole[]> = {
  3: ['werewolf', 'werewolf', 'seer', 'robber', 'troublemaker', 'minion'],
  4: ['werewolf', 'werewolf', 'seer', 'robber', 'troublemaker', 'minion', 'tanner'],
  5: ['werewolf', 'werewolf', 'seer', 'robber', 'troublemaker', 'minion', 'tanner', 'insomniac'],
  6: [
    'werewolf',
    'werewolf',
    'seer',
    'robber',
    'troublemaker',
    'minion',
    'mason',
    'mason',
    'tanner'
  ],
  7: [
    'werewolf',
    'werewolf',
    'seer',
    'robber',
    'troublemaker',
    'minion',
    'mason',
    'mason',
    'tanner',
    'hunter'
  ],
  8: [
    'werewolf',
    'werewolf',
    'seer',
    'robber',
    'troublemaker',
    'minion',
    'mason',
    'mason',
    'tanner',
    'hunter',
    'drunk'
  ]
};

function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function sortDeckRoles(roles: readonly OnuwRole[]): OnuwRole[] {
  const orderMap = new Map<OnuwRole, number>(ONUW_ROLE_ORDER.map((r, idx) => [r, idx]));
  return [...roles].sort((a, b) => (orderMap.get(a) ?? 99) - (orderMap.get(b) ?? 99));
}

function replaceSlotForExtraRole(
  deck: OnuwRole[],
  targetRole: 'tanner' | 'hunter',
  protectedRole: 'tanner' | 'hunter'
): void {
  if (deck.includes(targetRole)) return;

  for (let i = deck.length - 1; i >= 0; i -= 1) {
    if (deck[i] === 'villager') {
      deck[i] = targetRole;
      return;
    }
  }

  for (let i = deck.length - 1; i >= 0; i -= 1) {
    const role = deck[i]!;
    if (role !== 'werewolf' && role !== 'mason' && role !== protectedRole) {
      deck[i] = targetRole;
      return;
    }
  }
}

export function buildOnuwDeck(
  playerCount: number,
  config: Pick<OneNightWerewolfConfig, 'preset' | 'includeTanner' | 'includeHunter'>
): OnuwRole[] {
  const clampedCount = Math.max(3, Math.min(8, Math.floor(playerCount)));
  const deckSize = clampedCount + 3;

  let deck: OnuwRole[];
  if (config.preset === 'mindgame') {
    deck = [...(MINDGAME_BY_COUNT[clampedCount] ?? MINDGAME_BY_COUNT[4]!)];
  } else if (config.preset === 'chaos') {
    deck = CHAOS_POOL.slice(0, deckSize);
  } else {
    deck = CLASSIC_POOL.slice(0, deckSize);
  }

  if (config.includeTanner) {
    replaceSlotForExtraRole(deck, 'tanner', 'hunter');
  }
  if (config.includeHunter) {
    replaceSlotForExtraRole(deck, 'hunter', 'tanner');
  }

  return sortDeckRoles(deck);
}

function parseSeed(seed: unknown, players: readonly GamePlayerSeed[]): OnuwInitSeed | null {
  if (!seed || typeof seed !== 'object') return null;
  const raw = seed as Partial<OnuwInitSeed>;
  if (
    !raw.playerRoles ||
    !raw.centerRoles ||
    !Array.isArray(raw.centerRoles) ||
    raw.centerRoles.length !== 3
  ) {
    return null;
  }
  const validRole = (val: unknown): val is OnuwRole =>
    typeof val === 'string' && ONUW_ROLE_ORDER.includes(val as OnuwRole);

  const playerRoles: Record<string, OnuwRole> = {};
  for (const p of players) {
    const role = raw.playerRoles[p.id];
    if (!validRole(role)) return null;
    playerRoles[p.id] = role;
  }
  if (!raw.centerRoles.every(validRole)) return null;

  return {
    playerRoles,
    centerRoles: [raw.centerRoles[0]!, raw.centerRoles[1]!, raw.centerRoles[2]!]
  };
}

function playerNameMap(players: readonly GamePlayerSeed[]): Map<string, string> {
  return new Map(players.map((p) => [p.id, p.name]));
}

function appendInsight(
  privateInsights: Record<string, OnuwPrivateInsight[]>,
  playerId: string,
  insight: OnuwPrivateInsight
): Record<string, OnuwPrivateInsight[]> {
  const existing = privateInsights[playerId] ?? [];
  return {
    ...privateInsights,
    [playerId]: [...existing, insight]
  };
}

function getParticipantIds(state: OneNightWerewolfServerState): string[] {
  return state.participantIds && state.participantIds.length > 0
    ? state.participantIds
    : Object.keys(state.initialRoles);
}

function buildParticipantSeeds(
  participantIds: readonly string[],
  players: readonly GamePlayerSeed[]
): GamePlayerSeed[] {
  const byId = new Map(players.map((p) => [p.id, p]));
  return participantIds.map(
    (id) => byId.get(id) ?? { id, name: '已离席玩家', avatar: '👻', isAdmin: false }
  );
}

function findInitialRoleHolders(
  initialRoles: Record<string, OnuwRole>,
  players: readonly GamePlayerSeed[],
  role: OnuwRole
): string[] {
  return players.filter((p) => initialRoles[p.id] === role).map((p) => p.id);
}

function enterNightStep(
  state: OneNightWerewolfServerState,
  stepIndex: number,
  players: readonly GamePlayerSeed[],
  now: number
): OneNightWerewolfServerState {
  const stepRole = state.nightSteps[stepIndex];
  if (!stepRole) {
    return {
      ...state,
      stage: 'discussion',
      nightStepIndex: state.nightSteps.length,
      stepStartedAt: null,
      stepEndsAt: null,
      stepActedBy: [],
      discussionStartedAt: now,
      discussionEndsAt: now + state.config.discussionSeconds * 1000,
      voteReadyPlayerIds: []
    };
  }

  let privateInsights = { ...state.privateInsights };
  const nightEvents = [...state.nightEvents];
  let seq = nightEvents.length + 1;
  const participantIds = getParticipantIds(state);
  const participantSeeds = buildParticipantSeeds(participantIds, players);
  const names = playerNameMap(participantSeeds);

  const initialWolves = findInitialRoleHolders(state.initialRoles, participantSeeds, 'werewolf');

  if (stepRole === 'werewolf') {
    if (initialWolves.length === 0) {
      nightEvents.push({
        seq,
        stepRole: 'werewolf',
        actorPlayerId: null,
        actionKind: 'werewolf-none',
        summary: '狼人睁眼：场上没有玩家拿到狼人，狼人牌全在中央底牌区',
        createdAt: now
      });
    } else if (initialWolves.length === 1) {
      const loneId = initialWolves[0]!;
      const loneName = names.get(loneId) ?? loneId;
      const hint = state.config.loneWolfPeek
        ? '你是场上唯一的独狼！可在倒计时结束前偷看 1 张中央底牌'
        : '你是场上唯一的独狼（本局未开启独狼查看中央底牌）';
      privateInsights = appendInsight(privateInsights, loneId, {
        id: `insight-${now}-${seq}`,
        stepRole: 'werewolf',
        title: '狼人阵营视野（独狼）',
        detail: hint,
        createdAt: now
      });
      nightEvents.push({
        seq,
        stepRole: 'werewolf',
        actorPlayerId: loneId,
        actionKind: 'werewolf-lone',
        summary: `${loneName}（初始狼人）醒来发现自己是独狼`,
        createdAt: now
      });
    } else {
      const allWolfNames = initialWolves.map((id) => names.get(id) ?? id).join('、');
      for (const wid of initialWolves) {
        const mates = initialWolves.filter((id) => id !== wid).map((id) => names.get(id) ?? id);
        privateInsights = appendInsight(privateInsights, wid, {
          id: `insight-${now}-${seq}-${wid}`,
          stepRole: 'werewolf',
          title: '狼人阵营互认',
          detail: `你的狼人同伴是：${mates.join('、')}`,
          revealedRoles: initialWolves
            .filter((id) => id !== wid)
            .map((id) => ({ label: names.get(id) ?? id, role: 'werewolf' })),
          createdAt: now
        });
      }
      nightEvents.push({
        seq,
        stepRole: 'werewolf',
        actorPlayerId: null,
        actionKind: 'werewolf-meet',
        summary: `狼人互认：${allWolfNames} 互相确认了狼人身份`,
        createdAt: now
      });
    }
  } else if (stepRole === 'minion') {
    const minions = findInitialRoleHolders(state.initialRoles, participantSeeds, 'minion');
    if (minions.length === 0) {
      nightEvents.push({
        seq,
        stepRole: 'minion',
        actorPlayerId: null,
        actionKind: 'minion-none',
        summary: '爪牙醒来：爪牙牌在中央底牌区，无人持有',
        createdAt: now
      });
    } else {
      for (const mid of minions) {
        const mName = names.get(mid) ?? mid;
        if (initialWolves.length === 0) {
          privateInsights = appendInsight(privateInsights, mid, {
            id: `insight-${now}-${seq}`,
            stepRole: 'minion',
            title: '爪牙视野',
            detail: '场上没有玩家是初始狼人，所有狼人牌都在中央底牌区！请设法保护自己或帮他人背锅',
            createdAt: now
          });
          nightEvents.push({
            seq: seq++,
            stepRole: 'minion',
            actorPlayerId: mid,
            actionKind: 'minion-peek',
            summary: `${mName}（爪牙）醒来，得知场上没有初始狼人`,
            createdAt: now
          });
        } else {
          const wolfNames = initialWolves.map((id) => names.get(id) ?? id);
          privateInsights = appendInsight(privateInsights, mid, {
            id: `insight-${now}-${seq}`,
            stepRole: 'minion',
            title: '爪牙视野',
            detail: `你效忠的初始狼人是：${wolfNames.join('、')}`,
            revealedRoles: initialWolves.map((id) => ({
              label: names.get(id) ?? id,
              role: 'werewolf'
            })),
            createdAt: now
          });
          nightEvents.push({
            seq: seq++,
            stepRole: 'minion',
            actorPlayerId: mid,
            actionKind: 'minion-peek',
            summary: `${mName}（爪牙）醒来，确认初始狼人为 ${wolfNames.join('、')}`,
            createdAt: now
          });
        }
      }
    }
  } else if (stepRole === 'mason') {
    const masons = findInitialRoleHolders(state.initialRoles, players, 'mason');
    if (masons.length === 0) {
      nightEvents.push({
        seq,
        stepRole: 'mason',
        actorPlayerId: null,
        actionKind: 'mason-none',
        summary: '守夜人醒来：两张守夜人牌都在中央底牌区',
        createdAt: now
      });
    } else if (masons.length === 1) {
      const loneMasonId = masons[0]!;
      const loneName = names.get(loneMasonId) ?? loneMasonId;
      privateInsights = appendInsight(privateInsights, loneMasonId, {
        id: `insight-${now}-${seq}`,
        stepRole: 'mason',
        title: '守夜人视野',
        detail: '只有你自己是初始守夜人，另一张守夜人牌在中央底牌区',
        createdAt: now
      });
      nightEvents.push({
        seq,
        stepRole: 'mason',
        actorPlayerId: loneMasonId,
        actionKind: 'mason-lone',
        summary: `${loneName}（守夜人）醒来，发现另一张守夜人在中央底牌区`,
        createdAt: now
      });
    } else {
      const masonNames = masons.map((id) => names.get(id) ?? id).join('、');
      for (const mid of masons) {
        const mates = masons.filter((id) => id !== mid).map((id) => names.get(id) ?? id);
        privateInsights = appendInsight(privateInsights, mid, {
          id: `insight-${now}-${seq}-${mid}`,
          stepRole: 'mason',
          title: '守夜人互认',
          detail: `另一名初始守夜人是：${mates.join('、')}`,
          revealedRoles: masons
            .filter((id) => id !== mid)
            .map((id) => ({ label: names.get(id) ?? id, role: 'mason' })),
          createdAt: now
        });
      }
      nightEvents.push({
        seq,
        stepRole: 'mason',
        actorPlayerId: null,
        actionKind: 'mason-meet',
        summary: `守夜人互认：${masonNames} 互相确认了守夜人身份`,
        createdAt: now
      });
    }
  } else if (stepRole === 'insomniac') {
    const insomniacs = findInitialRoleHolders(state.initialRoles, players, 'insomniac');
    if (insomniacs.length === 0) {
      nightEvents.push({
        seq,
        stepRole: 'insomniac',
        actorPlayerId: null,
        actionKind: 'insomniac-none',
        summary: '失眠者醒来：失眠者牌在中央底牌区，无人持有',
        createdAt: now
      });
    } else {
      for (const iid of insomniacs) {
        const iName = names.get(iid) ?? iid;
        const finalRole = state.currentRoles[iid] ?? 'insomniac';
        const roleName = ONUW_ROLE_META[finalRole].name;
        const swapped = finalRole !== 'insomniac';
        privateInsights = appendInsight(privateInsights, iid, {
          id: `insight-${now}-${seq}`,
          stepRole: 'insomniac',
          title: '失眠者清晨确认',
          detail: swapped
            ? `你的身份牌已被人换走！你现在的真实身份是「${roleName}」`
            : `你的身份牌未被换走，你依然是「${roleName}」`,
          revealedRoles: [{ label: '你当前底牌', role: finalRole }],
          createdAt: now
        });
        nightEvents.push({
          seq: seq++,
          stepRole: 'insomniac',
          actorPlayerId: iid,
          actionKind: 'insomniac-check',
          summary: swapped
            ? `${iName}（初始失眠者）最后睁眼，发现自己已被换成了「${roleName}」`
            : `${iName}（初始失眠者）最后睁眼，确认自己依然是「失眠者」`,
          createdAt: now
        });
      }
    }
  }

  return {
    ...state,
    stage: 'night',
    nightStepIndex: stepIndex,
    stepStartedAt: now,
    stepEndsAt: now + state.config.nightStepSeconds * 1000,
    stepActedBy: [],
    privateInsights,
    nightEvents
  };
}

function isCenterIndex(idx: unknown): idx is 0 | 1 | 2 {
  return idx === 0 || idx === 1 || idx === 2;
}

function applyDrunkSwap(
  state: OneNightWerewolfServerState,
  drunkPlayerId: string,
  centerIdx: 0 | 1 | 2,
  players: readonly GamePlayerSeed[],
  now: number,
  isAutoTimeout: boolean
): OneNightWerewolfServerState {
  const names = playerNameMap(players);
  const drunkName = names.get(drunkPlayerId) ?? drunkPlayerId;
  const selfBefore = state.currentRoles[drunkPlayerId]!;
  const centerBefore = state.currentCenterRoles[centerIdx]!;

  const nextCurrentRoles = {
    ...state.currentRoles,
    [drunkPlayerId]: centerBefore
  };
  const nextCenterRoles: [OnuwRole, OnuwRole, OnuwRole] = [...state.currentCenterRoles] as [
    OnuwRole,
    OnuwRole,
    OnuwRole
  ];
  nextCenterRoles[centerIdx] = selfBefore;

  const centerLabel = `中央底牌 ${centerIdx + 1}`;
  const nextInsights = appendInsight(state.privateInsights, drunkPlayerId, {
    id: `insight-${now}-${state.nightEvents.length + 1}`,
    stepRole: 'drunk',
    title: isAutoTimeout ? '酒鬼醉意换牌（自动完成）' : '酒鬼盲换底牌',
    detail: `你已将自己的牌与「${centerLabel}」交换（酒鬼无法查看换来的新身份）`,
    createdAt: now
  });

  const nextEvents: OnuwNightEvent[] = [
    ...state.nightEvents,
    {
      seq: state.nightEvents.length + 1,
      stepRole: 'drunk',
      actorPlayerId: drunkPlayerId,
      actionKind: isAutoTimeout ? 'drunk-auto-swap' : 'drunk-swap-center',
      summary: `${drunkName}（初始酒鬼）${isAutoTimeout ? '超时由系统代为' : ''}与${centerLabel}交换了身份（${ONUW_ROLE_META[selfBefore].name} ↔ ${ONUW_ROLE_META[centerBefore].name}）`,
      swapDetail: {
        fromLabel: drunkName,
        toLabel: centerLabel,
        fromRole: selfBefore,
        toRole: centerBefore
      },
      changedPlayerIds: [drunkPlayerId],
      changedCenterIndices: [centerIdx],
      rolesAfter: { ...nextCurrentRoles },
      centerRolesAfter: [...nextCenterRoles] as [OnuwRole, OnuwRole, OnuwRole],
      createdAt: now
    }
  ];

  return {
    ...state,
    currentRoles: nextCurrentRoles,
    currentCenterRoles: nextCenterRoles,
    stepActedBy: state.stepActedBy.includes(drunkPlayerId)
      ? state.stepActedBy
      : [...state.stepActedBy, drunkPlayerId],
    privateInsights: nextInsights,
    nightEvents: nextEvents
  };
}

export function evaluateOnuwResult(params: {
  players: readonly GamePlayerSeed[];
  currentRoles: Record<string, OnuwRole>;
  votes: Record<string, string>;
}): {
  tallies: Record<string, number>;
  eliminatedPlayerIds: string[];
  hunterCollateralIds: string[];
  winningTeams: OnuwTeam[];
  winnerPlayerIds: string[];
  winReason: string;
} {
  const { players, currentRoles, votes } = params;
  const names = playerNameMap(players);

  const tallies: Record<string, number> = {};
  for (const p of players) {
    tallies[p.id] = 0;
  }

  for (const [voterId, targetId] of Object.entries(votes)) {
    if (voterId === targetId) continue;
    if (tallies[targetId] !== undefined) {
      tallies[targetId] += 1;
    }
  }

  let maxVotes = 0;
  for (const count of Object.values(tallies)) {
    if (count > maxVotes) maxVotes = count;
  }

  const eliminatedSet = new Set<string>();
  if (maxVotes >= 2) {
    for (const p of players) {
      if ((tallies[p.id] ?? 0) === maxVotes) {
        eliminatedSet.add(p.id);
      }
    }
  }

  // 猎人连带处决（按最终身份判定，循环收敛处理连环猎人场景）
  const collateralSet = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const eid of Array.from(eliminatedSet)) {
      if (currentRoles[eid] === 'hunter') {
        const targetId = votes[eid];
        if (
          targetId &&
          targetId !== eid &&
          tallies[targetId] !== undefined &&
          !eliminatedSet.has(targetId)
        ) {
          eliminatedSet.add(targetId);
          collateralSet.add(targetId);
          changed = true;
        }
      }
    }
  }

  const eliminatedPlayerIds = players.filter((p) => eliminatedSet.has(p.id)).map((p) => p.id);
  const hunterCollateralIds = players.filter((p) => collateralSet.has(p.id)).map((p) => p.id);

  const finalWolves = players.filter((p) => currentRoles[p.id] === 'werewolf').map((p) => p.id);
  const finalMinions = players.filter((p) => currentRoles[p.id] === 'minion').map((p) => p.id);

  const tannerDied = eliminatedPlayerIds.some((id) => currentRoles[id] === 'tanner');
  const wolfDied = eliminatedPlayerIds.some((id) => currentRoles[id] === 'werewolf');
  const minionDied = eliminatedPlayerIds.some((id) => currentRoles[id] === 'minion');

  const winningTeams: OnuwTeam[] = [];
  let winReason: string;

  const eliminatedDesc =
    eliminatedPlayerIds.length > 0
      ? `被处决者：${eliminatedPlayerIds
          .map((id) => `${names.get(id) ?? id}（${ONUW_ROLE_META[currentRoles[id]!].name}）`)
          .join('、')}`
      : '本局无人得票达到 2 票，平安无人出局';

  if (tannerDied && !wolfDied) {
    winningTeams.push('tanner');
    winReason = `${eliminatedDesc}。皮匠成功诱使众人投出自己且没有狼人出局，皮匠独自获胜！`;
  } else if (tannerDied && wolfDied) {
    winningTeams.push('village', 'tanner');
    winReason = `${eliminatedDesc}。皮匠与狼人同时出局，好人阵营与皮匠共同获胜！`;
  } else if (finalWolves.length > 0) {
    if (wolfDied) {
      winningTeams.push('village');
      winReason = `${eliminatedDesc}。狼人被成功找出并处决，好人阵营获胜！`;
    } else {
      winningTeams.push('werewolf');
      winReason = `${eliminatedDesc}。场上仍有狼人存活且无人出局命中狼人，狼人阵营获胜！`;
    }
  } else {
    // 场上没有任何最终狼人（全在中央底牌区）
    if (finalMinions.length > 0) {
      if (eliminatedPlayerIds.length === 0 || minionDied) {
        winningTeams.push('village');
        winReason = `${eliminatedDesc}。场上并无玩家持有狼人且未误杀好人，好人阵营获胜！`;
      } else {
        winningTeams.push('werewolf');
        winReason = `${eliminatedDesc}。场上虽无狼人，但爪牙成功误导好人投出无辜者，狼人阵营（爪牙）获胜！`;
      }
    } else {
      if (eliminatedPlayerIds.length === 0) {
        winningTeams.push('village');
        winReason = `${eliminatedDesc}。狼人全部藏在中央底牌区，全员平票无人出局，好人阵营获胜！`;
      } else {
        winReason = `${eliminatedDesc}。狼人全部在中央底牌区，大家却错杀了无辜玩家，本局全员皆输！`;
      }
    }
  }

  const winningTeamSet = new Set<OnuwTeam>(winningTeams);
  const winnerPlayerIds = players
    .filter((p) => {
      const role = currentRoles[p.id];
      if (!role) return false;
      const team = ONUW_ROLE_META[role].team;
      if (!winningTeamSet.has(team)) return false;
      if (team === 'tanner') {
        return eliminatedSet.has(p.id);
      }
      return true;
    })
    .map((p) => p.id);

  return {
    tallies,
    eliminatedPlayerIds,
    hunterCollateralIds,
    winningTeams,
    winnerPlayerIds,
    winReason
  };
}

function buildNightReplay(state: OneNightWerewolfServerState): OnuwNightReplayStep[] {
  let runningRoles: Record<string, OnuwRole> = { ...state.initialRoles };
  let runningCenter: [OnuwRole, OnuwRole, OnuwRole] = [...state.initialCenterRoles] as [
    OnuwRole,
    OnuwRole,
    OnuwRole
  ];

  const steps: OnuwNightReplayStep[] = [
    {
      stepIndex: 0,
      stepRole: 'initial',
      actorPlayerId: null,
      actionKind: 'deal',
      summary: '初始发牌完成（含 3 张中央底牌）',
      rolesAfter: { ...runningRoles },
      centerRolesAfter: [...runningCenter] as [OnuwRole, OnuwRole, OnuwRole],
      changedPlayerIds: [],
      changedCenterIndices: []
    }
  ];

  for (const ev of state.nightEvents) {
    if (ev.rolesAfter) {
      runningRoles = { ...ev.rolesAfter };
    }
    if (ev.centerRolesAfter) {
      runningCenter = [...ev.centerRolesAfter] as [OnuwRole, OnuwRole, OnuwRole];
    }
    steps.push({
      stepIndex: steps.length,
      stepRole: ev.stepRole,
      actorPlayerId: ev.actorPlayerId,
      actionKind: ev.actionKind,
      summary: ev.summary,
      rolesAfter: { ...runningRoles },
      centerRolesAfter: [...runningCenter] as [OnuwRole, OnuwRole, OnuwRole],
      changedPlayerIds: ev.changedPlayerIds ? [...ev.changedPlayerIds] : [],
      changedCenterIndices: ev.changedCenterIndices ? [...ev.changedCenterIndices] : []
    });
  }

  return steps;
}

function finalizeOnuwVoting(
  state: OneNightWerewolfServerState,
  players: readonly GamePlayerSeed[],
  _now: number
): OneNightWerewolfServerState {
  const participantSeeds = buildParticipantSeeds(getParticipantIds(state), players);
  const result = evaluateOnuwResult({
    players: participantSeeds,
    currentRoles: state.currentRoles,
    votes: state.votes
  });

  return {
    ...state,
    stage: 'finished',
    stepStartedAt: null,
    stepEndsAt: null,
    discussionEndsAt: null,
    eliminatedPlayerIds: result.eliminatedPlayerIds,
    hunterCollateralIds: result.hunterCollateralIds,
    winningTeams: result.winningTeams,
    winnerPlayerIds: result.winnerPlayerIds,
    winReason: result.winReason,
    aiRecap: {
      status: state.config.enableAiRecap ? 'generating' : 'idle',
      text: null,
      origin: null
    }
  };
}

export const oneNightWerewolfModule: GameModule<
  OneNightWerewolfConfig,
  OneNightWerewolfServerState,
  OneNightWerewolfClientState,
  OneNightWerewolfAction
> = {
  meta: {
    id: 'one-night-werewolf',
    name: '一夜终极狼人杀',
    category: 'reasoning',
    tagline: '静默手机入夜换牌、三张中央底牌与一轮极限推理投票',
    description:
      '告别实体摸牌撞手与法官语音播报，全员在各自手机上静默完成夜晚查验与偷换底牌，系统精准追踪 3 张中央底牌与真实换牌链路，天亮后一轮嘴炮直接投票结算胜负，赛后更有 AI 生成趣味夜晚复盘战报',
    minPlayers: 3,
    maxPlayers: 8,
    estimatedMinutes: '5-10 分钟',
    tags: ['一夜一票', '静默换牌', '无中途出局'],
    aiPowered: true,
    status: 'ready'
  },

  configSchema: oneNightWerewolfConfigSchema,

  defaultConfig: {
    preset: 'classic',
    nightStepSeconds: 12,
    discussionSeconds: 240,
    loneWolfPeek: true,
    includeTanner: false,
    includeHunter: false,
    enableAiRecap: true
  },

  configFields: [
    {
      key: 'preset',
      label: '板子预设',
      description: '根据人数自动装配 N+3 张角色牌池（含 3 张中央底牌）',
      type: 'select',
      options: [
        { label: '经典均衡（狼人+预言家+强盗+捣蛋鬼+酒鬼/失眠者）', value: 'classic' },
        { label: '混乱博弈（换牌全开+皮匠搅局）', value: 'chaos' },
        { label: '高阶读心（爪牙+守夜人+皮匠精准编排）', value: 'mindgame' }
      ]
    },
    {
      key: 'nightStepSeconds',
      label: '夜晚每步时长（秒）',
      description: '每个角色步骤固定倒计时，确保不会通过耗时泄露谁有技能',
      type: 'number',
      min: 6,
      max: 30,
      step: 2
    },
    {
      key: 'discussionSeconds',
      label: '白天讨论时长（秒）',
      description: '天亮后推理嘴炮时间，全员准备好投票或到期自动开投',
      type: 'number',
      min: 60,
      max: 600,
      step: 30
    },
    {
      key: 'loneWolfPeek',
      label: '允许独狼查 1 张中央底牌',
      description: '当场上只有 1 名初始狼人时，可额外偷看 1 张中央底牌',
      type: 'boolean'
    },
    {
      key: 'includeTanner',
      label: '必定加入皮匠',
      description: '第三阵营搅局者，诱导众人投自己出局即获胜',
      type: 'boolean'
    },
    {
      key: 'includeHunter',
      label: '必定加入猎人',
      description: '猎人被投出局时，其投票目标将被一同连带处决',
      type: 'boolean'
    },
    {
      key: 'enableAiRecap',
      label: '赛后 AI 夜晚复盘战报',
      description: '结算后根据真实换牌链路自动生成趣味复盘战报',
      type: 'boolean'
    }
  ] satisfies GameConfigField[],

  createInitialState({ players, config, now, seed }) {
    const parsedSeed = parseSeed(seed, players);
    let deckRoles: OnuwRole[];
    const initialRoles: Record<string, OnuwRole> = {};
    let initialCenterRoles: [OnuwRole, OnuwRole, OnuwRole];

    if (parsedSeed) {
      for (const p of players) {
        initialRoles[p.id] = parsedSeed.playerRoles![p.id]!;
      }
      initialCenterRoles = [...parsedSeed.centerRoles!] as [OnuwRole, OnuwRole, OnuwRole];
      deckRoles = sortDeckRoles([...Object.values(initialRoles), ...initialCenterRoles]);
    } else {
      deckRoles = buildOnuwDeck(players.length, config);
      const dealt = shuffle(deckRoles);
      players.forEach((p, idx) => {
        initialRoles[p.id] = dealt[idx]!;
      });
      initialCenterRoles = [
        dealt[players.length]!,
        dealt[players.length + 1]!,
        dealt[players.length + 2]!
      ];
    }

    const deckRoleSet = new Set(deckRoles);
    const nightSteps = ONUW_NIGHT_ORDER.filter((role) => deckRoleSet.has(role));

    return {
      stage: 'role-reveal',
      config,
      deckRoles,
      participantIds: players.map((p) => p.id),
      initialRoles,
      currentRoles: { ...initialRoles },
      initialCenterRoles,
      currentCenterRoles: [...initialCenterRoles] as [OnuwRole, OnuwRole, OnuwRole],
      readyForNightIds: [],
      nightSteps,
      nightStepIndex: 0,
      stepStartedAt: null,
      stepEndsAt: null,
      stepActedBy: [],
      privateInsights: {},
      nightEvents: [],
      discussionStartedAt: null,
      discussionEndsAt: null,
      claimsByPlayer: {},
      claimHistory: [],
      voteReadyPlayerIds: [],
      votes: {},
      eliminatedPlayerIds: [],
      hunterCollateralIds: [],
      winningTeams: [],
      winnerPlayerIds: [],
      winReason: null,
      aiRecap: {
        status: 'idle',
        text: null,
        origin: null
      },
      startedAt: now
    };
  },

  reduce(state, action, context) {
    const { playerId, isAdmin, players, now } = context;
    const names = playerNameMap(players);

    if (action.type === 'set-ai-recap') {
      const p = (action.payload && typeof action.payload === 'object' ? action.payload : {}) as {
        status?: unknown;
        text?: unknown;
        origin?: unknown;
      };
      const status =
        p.status === 'generating' || p.status === 'ready' || p.status === 'idle'
          ? p.status
          : state.aiRecap.status;
      return {
        state: {
          ...state,
          aiRecap: {
            status,
            text:
              typeof p.text === 'string'
                ? p.text
                : status === 'generating'
                  ? null
                  : state.aiRecap.text,
            origin:
              p.origin === 'ai' || p.origin === 'local'
                ? p.origin
                : status === 'generating'
                  ? null
                  : state.aiRecap.origin
          }
        }
      };
    }

    if (action.type === 'regenerate-recap') {
      if (state.stage !== 'finished') {
        return { state, toast: { level: 'warn', message: '对局结束后才能生成复盘战报' } };
      }
      if (!isAdmin) {
        return { state, toast: { level: 'warn', message: '仅房主可重新生成复盘战报' } };
      }
      return {
        state: {
          ...state,
          aiRecap: { status: 'generating', text: null, origin: null }
        }
      };
    }

    if (state.stage === 'finished') {
      return { state };
    }

    if (action.type === 'confirm-ready-night') {
      if (state.stage !== 'role-reveal') return { state };
      if (!state.initialRoles[playerId]) return { state };
      if (state.readyForNightIds.includes(playerId)) return { state };

      const participantIds = getParticipantIds(state);
      const nextReady = [...state.readyForNightIds, playerId];
      if (nextReady.length >= participantIds.length) {
        const nextState = enterNightStep(
          { ...state, readyForNightIds: nextReady },
          0,
          players,
          now
        );
        return {
          state: nextState,
          toast: { level: 'info', message: '全员已记住初始身份，天黑请闭眼' }
        };
      }
      return {
        state: {
          ...state,
          readyForNightIds: nextReady
        }
      };
    }

    if (action.type === 'start-night') {
      if (state.stage !== 'role-reveal') return { state };
      if (!isAdmin) {
        return { state, toast: { level: 'warn', message: '仅房主可直接开启夜晚阶段' } };
      }
      const nextState = enterNightStep(state, 0, players, now);
      return {
        state: nextState,
        toast: { level: 'info', message: '天黑请闭眼，按角色顺序静默行动中' }
      };
    }

    if (action.type === 'night-action') {
      if (state.stage !== 'night') return { state };
      const currentStepRole = state.nightSteps[state.nightStepIndex];
      if (!currentStepRole) return { state };

      if (state.initialRoles[playerId] !== currentStepRole) {
        return { state, toast: { level: 'warn', message: '当前不是你的夜晚行动回合' } };
      }
      if (state.stepActedBy.includes(playerId)) {
        return { state, toast: { level: 'info', message: '你本回合已完成操作，请静候倒计时结束' } };
      }

      const payload = (
        action.payload && typeof action.payload === 'object' ? action.payload : {}
      ) as Partial<OnuwNightActionPayload>;
      const actorName = names.get(playerId) ?? playerId;

      if (payload.kind === 'skip') {
        const canSkip =
          currentStepRole === 'seer' ||
          currentStepRole === 'robber' ||
          currentStepRole === 'troublemaker' ||
          (currentStepRole === 'werewolf' &&
            state.config.loneWolfPeek &&
            findInitialRoleHolders(state.initialRoles, players, 'werewolf').length === 1);
        if (!canSkip) {
          return { state, toast: { level: 'warn', message: '当前角色不支持跳过该行动' } };
        }
        const nextInsights = appendInsight(state.privateInsights, playerId, {
          id: `insight-${now}-${state.nightEvents.length + 1}`,
          stepRole: currentStepRole,
          title: `${ONUW_ROLE_META[currentStepRole].name}跳过行动`,
          detail: '你选择本回合不发动技能',
          createdAt: now
        });
        return {
          state: {
            ...state,
            stepActedBy: [...state.stepActedBy, playerId],
            privateInsights: nextInsights,
            nightEvents: [
              ...state.nightEvents,
              {
                seq: state.nightEvents.length + 1,
                stepRole: currentStepRole,
                actorPlayerId: playerId,
                actionKind: 'skip',
                summary: `${actorName}（初始${ONUW_ROLE_META[currentStepRole].name}）选择跳过技能`,
                createdAt: now
              }
            ]
          }
        };
      }

      if (currentStepRole === 'werewolf') {
        const wolves = findInitialRoleHolders(state.initialRoles, players, 'werewolf');
        if (wolves.length !== 1 || !state.config.loneWolfPeek) {
          return {
            state,
            toast: { level: 'warn', message: '仅独狼且开启独狼看牌时可查看中央底牌' }
          };
        }
        if (payload.kind !== 'werewolf-peek-center' || !isCenterIndex(payload.centerIndex)) {
          return { state, toast: { level: 'warn', message: '请选择有效的中央底牌编号' } };
        }
        const idx = payload.centerIndex;
        const seenRole = state.currentCenterRoles[idx]!;
        const centerLabel = `中央底牌 ${idx + 1}`;
        return {
          state: {
            ...state,
            stepActedBy: [...state.stepActedBy, playerId],
            privateInsights: appendInsight(state.privateInsights, playerId, {
              id: `insight-${now}-${state.nightEvents.length + 1}`,
              stepRole: 'werewolf',
              title: '独狼偷看中央底牌',
              detail: `${centerLabel} 是「${ONUW_ROLE_META[seenRole].name}」`,
              revealedRoles: [{ label: centerLabel, role: seenRole }],
              createdAt: now
            }),
            nightEvents: [
              ...state.nightEvents,
              {
                seq: state.nightEvents.length + 1,
                stepRole: 'werewolf',
                actorPlayerId: playerId,
                actionKind: 'werewolf-peek-center',
                summary: `${actorName}（独狼）偷看了${centerLabel}（${ONUW_ROLE_META[seenRole].name}）`,
                createdAt: now
              }
            ]
          }
        };
      }

      if (currentStepRole === 'seer') {
        if (payload.kind === 'seer-peek-player') {
          const targetId = payload.targetPlayerId;
          if (
            typeof targetId !== 'string' ||
            targetId === playerId ||
            !state.currentRoles[targetId]
          ) {
            return { state, toast: { level: 'warn', message: '请选择 1 名其他玩家进行查验' } };
          }
          const targetName = names.get(targetId) ?? targetId;
          const seenRole = state.currentRoles[targetId]!;
          return {
            state: {
              ...state,
              stepActedBy: [...state.stepActedBy, playerId],
              privateInsights: appendInsight(state.privateInsights, playerId, {
                id: `insight-${now}-${state.nightEvents.length + 1}`,
                stepRole: 'seer',
                title: '预言家查验玩家',
                detail: `${targetName} 的身份牌是「${ONUW_ROLE_META[seenRole].name}」`,
                revealedRoles: [{ label: targetName, role: seenRole }],
                createdAt: now
              }),
              nightEvents: [
                ...state.nightEvents,
                {
                  seq: state.nightEvents.length + 1,
                  stepRole: 'seer',
                  actorPlayerId: playerId,
                  actionKind: 'seer-peek-player',
                  summary: `${actorName}（初始预言家）查验了 ${targetName}，看到「${ONUW_ROLE_META[seenRole].name}」`,
                  createdAt: now
                }
              ]
            }
          };
        }

        if (payload.kind === 'seer-peek-center') {
          const indices = payload.centerIndices;
          if (
            !Array.isArray(indices) ||
            indices.length !== 2 ||
            !isCenterIndex(indices[0]) ||
            !isCenterIndex(indices[1]) ||
            indices[0] === indices[1]
          ) {
            return { state, toast: { level: 'warn', message: '请选择 2 张不同的中央底牌' } };
          }
          const [i1, i2] = [indices[0], indices[1]];
          const r1 = state.currentCenterRoles[i1]!;
          const r2 = state.currentCenterRoles[i2]!;
          const l1 = `中央底牌 ${i1 + 1}`;
          const l2 = `中央底牌 ${i2 + 1}`;
          return {
            state: {
              ...state,
              stepActedBy: [...state.stepActedBy, playerId],
              privateInsights: appendInsight(state.privateInsights, playerId, {
                id: `insight-${now}-${state.nightEvents.length + 1}`,
                stepRole: 'seer',
                title: '预言家查验中央底牌',
                detail: `${l1} 是「${ONUW_ROLE_META[r1].name}」，${l2} 是「${ONUW_ROLE_META[r2].name}」`,
                revealedRoles: [
                  { label: l1, role: r1 },
                  { label: l2, role: r2 }
                ],
                createdAt: now
              }),
              nightEvents: [
                ...state.nightEvents,
                {
                  seq: state.nightEvents.length + 1,
                  stepRole: 'seer',
                  actorPlayerId: playerId,
                  actionKind: 'seer-peek-center',
                  summary: `${actorName}（初始预言家）查验了${l1}（${ONUW_ROLE_META[r1].name}）和${l2}（${ONUW_ROLE_META[r2].name}）`,
                  createdAt: now
                }
              ]
            }
          };
        }
        return { state, toast: { level: 'warn', message: '无效的预言家行动指令' } };
      }

      if (currentStepRole === 'robber') {
        if (payload.kind !== 'robber-swap') {
          return { state, toast: { level: 'warn', message: '无效的强盗行动指令' } };
        }
        const targetId = payload.targetPlayerId;
        if (
          typeof targetId !== 'string' ||
          targetId === playerId ||
          !state.currentRoles[targetId]
        ) {
          return { state, toast: { level: 'warn', message: '请选择 1 名其他玩家交换底牌' } };
        }
        const targetName = names.get(targetId) ?? targetId;
        const selfBefore = state.currentRoles[playerId]!;
        const targetBefore = state.currentRoles[targetId]!;

        const nextCurrentRoles = {
          ...state.currentRoles,
          [playerId]: targetBefore,
          [targetId]: selfBefore
        };

        return {
          state: {
            ...state,
            currentRoles: nextCurrentRoles,
            stepActedBy: [...state.stepActedBy, playerId],
            privateInsights: appendInsight(state.privateInsights, playerId, {
              id: `insight-${now}-${state.nightEvents.length + 1}`,
              stepRole: 'robber',
              title: '强盗换牌结果',
              detail: `你与 ${targetName} 交换了底牌，你现在的新身份是「${ONUW_ROLE_META[targetBefore].name}」`,
              revealedRoles: [{ label: '你的新身份', role: targetBefore }],
              createdAt: now
            }),
            nightEvents: [
              ...state.nightEvents,
              {
                seq: state.nightEvents.length + 1,
                stepRole: 'robber',
                actorPlayerId: playerId,
                actionKind: 'robber-swap',
                summary: `${actorName}（初始强盗）偷换了 ${targetName} 的「${ONUW_ROLE_META[targetBefore].name}」，把「${ONUW_ROLE_META[selfBefore].name}」留给了对方`,
                swapDetail: {
                  fromLabel: actorName,
                  toLabel: targetName,
                  fromRole: selfBefore,
                  toRole: targetBefore
                },
                changedPlayerIds: [playerId, targetId],
                changedCenterIndices: [],
                rolesAfter: { ...nextCurrentRoles },
                centerRolesAfter: [...state.currentCenterRoles] as [OnuwRole, OnuwRole, OnuwRole],
                createdAt: now
              }
            ]
          }
        };
      }

      if (currentStepRole === 'troublemaker') {
        if (payload.kind !== 'troublemaker-swap') {
          return { state, toast: { level: 'warn', message: '无效的捣蛋鬼行动指令' } };
        }
        const ids = payload.targetPlayerIds;
        if (
          !Array.isArray(ids) ||
          ids.length !== 2 ||
          typeof ids[0] !== 'string' ||
          typeof ids[1] !== 'string' ||
          ids[0] === ids[1] ||
          ids[0] === playerId ||
          ids[1] === playerId ||
          !state.currentRoles[ids[0]] ||
          !state.currentRoles[ids[1]]
        ) {
          return { state, toast: { level: 'warn', message: '请选择 2 名不同的其他玩家互换底牌' } };
        }
        const [aId, bId] = [ids[0], ids[1]];
        const aName = names.get(aId) ?? aId;
        const bName = names.get(bId) ?? bId;
        const aBefore = state.currentRoles[aId]!;
        const bBefore = state.currentRoles[bId]!;

        const nextCurrentRoles = {
          ...state.currentRoles,
          [aId]: bBefore,
          [bId]: aBefore
        };

        return {
          state: {
            ...state,
            currentRoles: nextCurrentRoles,
            stepActedBy: [...state.stepActedBy, playerId],
            privateInsights: appendInsight(state.privateInsights, playerId, {
              id: `insight-${now}-${state.nightEvents.length + 1}`,
              stepRole: 'troublemaker',
              title: '捣蛋鬼秘密换牌',
              detail: `你已悄悄将 ${aName} 与 ${bName} 的底牌互换（不查看牌面）`,
              createdAt: now
            }),
            nightEvents: [
              ...state.nightEvents,
              {
                seq: state.nightEvents.length + 1,
                stepRole: 'troublemaker',
                actorPlayerId: playerId,
                actionKind: 'troublemaker-swap',
                summary: `${actorName}（初始捣蛋鬼）秘密互换了 ${aName}（原${ONUW_ROLE_META[aBefore].name}）与 ${bName}（原${ONUW_ROLE_META[bBefore].name}）的底牌`,
                swapDetail: {
                  fromLabel: aName,
                  toLabel: bName,
                  fromRole: aBefore,
                  toRole: bBefore
                },
                changedPlayerIds: [aId, bId],
                changedCenterIndices: [],
                rolesAfter: { ...nextCurrentRoles },
                centerRolesAfter: [...state.currentCenterRoles] as [OnuwRole, OnuwRole, OnuwRole],
                createdAt: now
              }
            ]
          }
        };
      }

      if (currentStepRole === 'drunk') {
        if (payload.kind !== 'drunk-swap-center' || !isCenterIndex(payload.centerIndex)) {
          return { state, toast: { level: 'warn', message: '请选择 1 张中央底牌进行盲换' } };
        }
        return {
          state: applyDrunkSwap(state, playerId, payload.centerIndex, players, now, false)
        };
      }

      return { state, toast: { level: 'warn', message: '当前步骤无需主动操作' } };
    }

    if (action.type === 'advance-night-step') {
      if (state.stage !== 'night') return { state };
      const p = (action.payload && typeof action.payload === 'object' ? action.payload : {}) as {
        expectedStepIndex?: unknown;
      };
      if (typeof p.expectedStepIndex === 'number' && p.expectedStepIndex !== state.nightStepIndex) {
        return { state };
      }

      let working = state;
      const currentStepRole = working.nightSteps[working.nightStepIndex];
      if (currentStepRole) {
        if (currentStepRole === 'drunk') {
          const drunks = findInitialRoleHolders(working.initialRoles, players, 'drunk');
          if (drunks.length === 0) {
            working = {
              ...working,
              nightEvents: [
                ...working.nightEvents,
                {
                  seq: working.nightEvents.length + 1,
                  stepRole: 'drunk',
                  actorPlayerId: null,
                  actionKind: 'drunk-none',
                  summary: '酒鬼醒来：酒鬼牌在中央底牌区，无人持有',
                  createdAt: now
                }
              ]
            };
          } else {
            for (const did of drunks) {
              if (!working.stepActedBy.includes(did)) {
                const randIdx = Math.floor(Math.random() * 3) as 0 | 1 | 2;
                working = applyDrunkSwap(working, did, randIdx, players, now, true);
              }
            }
          }
        } else if (
          currentStepRole === 'seer' ||
          currentStepRole === 'robber' ||
          currentStepRole === 'troublemaker'
        ) {
          const holders = findInitialRoleHolders(working.initialRoles, players, currentStepRole);
          if (holders.length === 0) {
            working = {
              ...working,
              nightEvents: [
                ...working.nightEvents,
                {
                  seq: working.nightEvents.length + 1,
                  stepRole: currentStepRole,
                  actorPlayerId: null,
                  actionKind: `${currentStepRole}-none`,
                  summary: `${ONUW_ROLE_META[currentStepRole].name}醒来：该牌在中央底牌区，无人持有`,
                  createdAt: now
                }
              ]
            };
          } else {
            for (const hid of holders) {
              if (!working.stepActedBy.includes(hid)) {
                const hName = names.get(hid) ?? hid;
                working = {
                  ...working,
                  nightEvents: [
                    ...working.nightEvents,
                    {
                      seq: working.nightEvents.length + 1,
                      stepRole: currentStepRole,
                      actorPlayerId: hid,
                      actionKind: `${currentStepRole}-timeout`,
                      summary: `${hName}（初始${ONUW_ROLE_META[currentStepRole].name}）在倒计时内未发动技能`,
                      createdAt: now
                    }
                  ]
                };
              }
            }
          }
        }
      }

      const nextIndex = working.nightStepIndex + 1;
      const nextState = enterNightStep(working, nextIndex, players, now);
      if (nextState.stage === 'discussion') {
        return {
          state: nextState,
          toast: { level: 'success', message: '天亮了！进入白天自由发言讨论阶段' }
        };
      }
      return { state: nextState };
    }

    if (action.type === 'submit-claim') {
      if (state.stage !== 'discussion') return { state };
      if (!state.initialRoles[playerId]) return { state };
      const p = (action.payload && typeof action.payload === 'object' ? action.payload : {}) as {
        claim?: unknown;
      };
      const rawClaim = p.claim;
      const isValidClaim =
        rawClaim === 'refuse' ||
        (typeof rawClaim === 'string' && state.deckRoles.includes(rawClaim as OnuwRole));
      if (!isValidClaim) {
        return { state, toast: { level: 'warn', message: '请选择本局牌池中的角色或拒绝透露' } };
      }
      const claim = rawClaim as OnuwClaimValue;
      const prevClaims = state.claimsByPlayer ?? {};
      if (prevClaims[playerId] === claim) {
        return { state };
      }
      const prevHistory = state.claimHistory ?? [];
      const playerClaimCount = prevHistory.filter((item) => item.playerId === playerId).length;
      if (playerClaimCount >= 10 || prevHistory.length >= 64) {
        return { state, toast: { level: 'warn', message: '本局身份宣称改口次数已达上限' } };
      }
      return {
        state: {
          ...state,
          claimsByPlayer: {
            ...prevClaims,
            [playerId]: claim
          },
          claimHistory: [
            ...prevHistory,
            {
              seq: prevHistory.length + 1,
              playerId,
              claim,
              createdAt: now
            }
          ]
        }
      };
    }

    if (action.type === 'toggle-vote-ready') {
      if (state.stage !== 'discussion') return { state };
      if (!state.initialRoles[playerId]) return { state };
      const exists = state.voteReadyPlayerIds.includes(playerId);
      const nextReady = exists
        ? state.voteReadyPlayerIds.filter((id) => id !== playerId)
        : [...state.voteReadyPlayerIds, playerId];

      const participantIds = getParticipantIds(state);
      if (nextReady.length >= participantIds.length) {
        return {
          state: {
            ...state,
            stage: 'voting',
            discussionEndsAt: null,
            voteReadyPlayerIds: nextReady,
            votes: {}
          },
          toast: { level: 'info', message: '全员已准备好投票，开始公投！' }
        };
      }
      return {
        state: {
          ...state,
          voteReadyPlayerIds: nextReady
        }
      };
    }

    if (action.type === 'start-voting') {
      if (state.stage !== 'discussion') return { state };
      if (!isAdmin) {
        return { state, toast: { level: 'warn', message: '仅房主可提前结束讨论并开启投票' } };
      }
      return {
        state: {
          ...state,
          stage: 'voting',
          discussionEndsAt: null,
          votes: {}
        },
        toast: {
          level: 'info',
          message: '房主开启公投，请选出你认为的狼人！'
        }
      };
    }

    if (action.type === 'auto-start-voting') {
      if (state.stage !== 'discussion') return { state };
      return {
        state: {
          ...state,
          stage: 'voting',
          discussionEndsAt: null,
          votes: {}
        },
        toast: {
          level: 'info',
          message: '白天讨论倒计时结束，进入投票阶段！'
        }
      };
    }

    if (action.type === 'submit-vote') {
      if (state.stage !== 'voting') return { state };
      if (!state.initialRoles[playerId]) return { state };
      if (state.votes[playerId]) {
        return { state, toast: { level: 'info', message: '你已完成投票，等待其他玩家' } };
      }
      const p = (action.payload && typeof action.payload === 'object' ? action.payload : {}) as {
        targetPlayerId?: unknown;
      };
      const targetId = p.targetPlayerId;
      if (typeof targetId !== 'string' || targetId === playerId || !state.initialRoles[targetId]) {
        return { state, toast: { level: 'warn', message: '只能投票给 1 名其他玩家' } };
      }

      const nextVotes = {
        ...state.votes,
        [playerId]: targetId
      };
      const working: OneNightWerewolfServerState = {
        ...state,
        votes: nextVotes
      };

      const participantIds = getParticipantIds(state);
      if (Object.keys(nextVotes).length >= participantIds.length) {
        const finished = finalizeOnuwVoting(working, players, now);
        return {
          state: finished,
          ended: true,
          toast: { level: 'success', message: finished.winReason ?? '投票结束，真相揭晓！' }
        };
      }
      return { state: working };
    }

    if (action.type === 'finalize-voting') {
      if (state.stage !== 'voting') return { state };
      if (!isAdmin) {
        return { state, toast: { level: 'warn', message: '仅房主可提前强制结算投票' } };
      }
      if (Object.keys(state.votes).length === 0) {
        return { state, toast: { level: 'warn', message: '至少需要 1 名玩家完成投票后才能结算' } };
      }
      const finished = finalizeOnuwVoting(state, players, now);
      return {
        state: finished,
        ended: true,
        toast: { level: 'success', message: finished.winReason ?? '投票提前结算，真相揭晓！' }
      };
    }

    return { state };
  },

  projectState(state, playerId, now = Date.now()) {
    const participantIds = getParticipantIds(state);
    const currentStepRole =
      state.stage === 'night' ? (state.nightSteps[state.nightStepIndex] ?? null) : null;
    const myInitialRole = state.initialRoles[playerId] ?? null;
    const isMyTurn =
      state.stage === 'night' && currentStepRole !== null && myInitialRole === currentStepRole;

    let initialWolfCount = 0;
    if (isMyTurn && currentStepRole === 'werewolf') {
      for (const pid of participantIds) {
        if (state.initialRoles[pid] === 'werewolf') initialWolfCount += 1;
      }
    }

    const canUseLoneWolfPeek =
      isMyTurn &&
      currentStepRole === 'werewolf' &&
      state.config.loneWolfPeek &&
      initialWolfCount === 1;

    const clientState: OneNightWerewolfClientState = {
      kind: 'one-night-werewolf',
      stage: state.stage,
      config: state.config,
      deckRoles: state.deckRoles,
      myInitialRole,
      readyForNightIds: state.readyForNightIds,
      nightProgress: {
        steps: state.nightSteps,
        currentStepIndex: state.nightStepIndex,
        currentStepRole,
        stepStartedAt: state.stepStartedAt,
        stepEndsAt: state.stepEndsAt,
        isMyTurn,
        hasActedThisStep: isMyTurn ? state.stepActedBy.includes(playerId) : false,
        canUseLoneWolfPeek
      },
      myNightInsights: state.privateInsights[playerId] ?? [],
      discussionEndsAt: state.discussionEndsAt,
      claimsByPlayer: state.claimsByPlayer ?? {},
      claimHistory: state.claimHistory ?? [],
      voteReadyPlayerIds: state.voteReadyPlayerIds,
      votedPlayerIds: Object.keys(state.votes),
      myVoteTargetId: state.votes[playerId] ?? null,
      serverNow: now
    };

    if (state.stage === 'finished' && state.winReason) {
      const tallies: Record<string, number> = {};
      for (const pid of Object.keys(state.initialRoles)) {
        tallies[pid] = 0;
      }
      for (const [voterId, targetId] of Object.entries(state.votes)) {
        if (voterId !== targetId && tallies[targetId] !== undefined) {
          tallies[targetId] += 1;
        }
      }

      clientState.revealedSummary = {
        initialRoles: state.initialRoles,
        currentRoles: state.currentRoles,
        initialCenterRoles: state.initialCenterRoles,
        currentCenterRoles: state.currentCenterRoles,
        votes: state.votes,
        tallies,
        eliminatedPlayerIds: state.eliminatedPlayerIds,
        hunterCollateralIds: state.hunterCollateralIds,
        winningTeams: state.winningTeams,
        winnerPlayerIds: state.winnerPlayerIds,
        winReason: state.winReason,
        nightEvents: state.nightEvents,
        nightReplay: buildNightReplay(state),
        claimsByPlayer: state.claimsByPlayer ?? {},
        claimHistory: state.claimHistory ?? [],
        aiRecap: state.aiRecap
      };
    }

    return clientState;
  },

  extractRecordSummary(state, players) {
    if (state.stage !== 'finished' || !state.winReason) {
      return null;
    }

    const names = playerNameMap(players);
    const winnerTeamLabels: Record<OnuwTeam, string> = {
      village: '好人阵营',
      werewolf: '狼人阵营',
      tanner: '皮匠'
    };

    const winnerSummary =
      state.winningTeams.length === 0
        ? '平局 / 全员皆输'
        : state.winningTeams.map((t) => winnerTeamLabels[t]).join(' & ') + '获胜';

    const swapCount = state.nightEvents.filter((ev) => Boolean(ev.swapDetail)).length;
    const eliminatedNames = state.eliminatedPlayerIds.map((id) => names.get(id) ?? id);
    const winnerSet = new Set(state.winnerPlayerIds);

    const playerRows = players.map((p) => {
      const initialRole = state.initialRoles[p.id];
      const finalRole = state.currentRoles[p.id];
      const roleLabel =
        initialRole && finalRole
          ? initialRole === finalRole
            ? ONUW_ROLE_META[finalRole].name
            : `${ONUW_ROLE_META[initialRole].name}→${ONUW_ROLE_META[finalRole].name}`
          : null;

      return {
        playerSeatId: p.id,
        roleLabel,
        score: null,
        isWinner: finalRole ? winnerSet.has(p.id) : null,
        detail:
          initialRole && finalRole
            ? {
                initialRole,
                finalRole,
                votedTargetId: state.votes[p.id] ?? null,
                eliminated: state.eliminatedPlayerIds.includes(p.id)
              }
            : null
      };
    });

    const presetLabel =
      state.config.preset === 'chaos'
        ? '混乱博弈'
        : state.config.preset === 'mindgame'
          ? '高阶读心'
          : '经典均衡';

    return {
      winnerSummary,
      topicSummary: `${presetLabel} · ${players.length}人局（${swapCount} 次换牌）`,
      result: {
        preset: state.config.preset,
        winReason: state.winReason,
        winningTeams: state.winningTeams,
        swapCount,
        eliminatedNames,
        initialCenterRoles: state.initialCenterRoles,
        currentCenterRoles: state.currentCenterRoles,
        nightHighlights: state.nightEvents.slice(0, 12).map((ev) => ev.summary),
        aiRecap: state.aiRecap.text
      },
      players: playerRows
    };
  }
};
