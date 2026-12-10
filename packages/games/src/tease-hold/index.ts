import { z } from 'zod';
import type {
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';
import {
  duoBoundaryTagSchema,
  duoSceneSchema,
  duoTemperatureSchema,
  filterByDuoSceneAndBoundaries,
  type DuoBoundaryTag,
  type DuoScene,
  type DuoTemperature
} from '../shared/duoIntimate.js';

export const teaseHoldPlayModeSchema = z.enum(['auto', 'shared', 'online']);
export type TeaseHoldPlayMode = z.infer<typeof teaseHoldPlayModeSchema>;

export const teaseHoldConfigSchema = z.object({
  playMode: teaseHoldPlayModeSchema.default('auto'),
  scene: duoSceneSchema.default('both'),
  maxTemperature: duoTemperatureSchema.default('spicy'),
  roundDurationSec: z.number().int().min(20).max(60).default(35),
  targetRounds: z.number().int().min(2).max(10).default(6)
});

export type TeaseHoldConfig = z.infer<typeof teaseHoldConfigSchema>;
export type TeaseHoldResolvedPlayMode = 'shared' | 'online';
export type TeaseHoldSeatId = 'bottom' | 'top';
export type TeaseHoldStage = 'consent' | 'briefing' | 'active' | 'round-result' | 'finished';
export type TeaseHoldRoundOutcome = 'broke' | 'held' | 'skipped';

export interface TeaseHoldSeat {
  seatId: TeaseHoldSeatId;
  playerId: string;
  name: string;
  avatar: string;
}

export interface TeaseHoldRuleCard {
  id: string;
  scene: DuoScene;
  title: string;
  forbiddenWords?: string[];
  detail: string;
}

export interface TeaseHoldTacticCard {
  id: string;
  scene: DuoScene;
  temperature: DuoTemperature;
  title: string;
  detail: string;
  boundaryTags?: DuoBoundaryTag[];
}

export interface TeaseHoldRewardCard {
  id: string;
  scene: DuoScene;
  temperature: DuoTemperature;
  title: string;
  detail: string;
  boundaryTags?: DuoBoundaryTag[];
}

export interface TeaseHoldRoundHistory {
  roundNumber: number;
  teaserSeat: TeaseHoldSeatId;
  holderSeat: TeaseHoldSeatId;
  outcome: TeaseHoldRoundOutcome;
  stake: number;
  survivedSec: number;
  ruleTitle: string;
  tacticTitle: string;
  rewardTitle: string | null;
}

export interface TeaseHoldState {
  config: TeaseHoldConfig;
  playMode: TeaseHoldResolvedPlayMode;
  stage: TeaseHoldStage;
  seats: Record<TeaseHoldSeatId, TeaseHoldSeat>;
  consentConfirmed: Record<TeaseHoldSeatId, boolean>;
  privateBoundaries: Record<TeaseHoldSeatId, DuoBoundaryTag[]>;
  roundNumber: number;
  teaserSeat: TeaseHoldSeatId;
  holderSeat: TeaseHoldSeatId;
  currentStake: number;
  scores: Record<TeaseHoldSeatId, number>;
  breaksCount: Record<TeaseHoldSeatId, number>;
  holdsCount: Record<TeaseHoldSeatId, number>;
  currentRule: TeaseHoldRuleCard;
  currentTactic: TeaseHoldTacticCard;
  tacticRerolled: boolean;
  roundStartedAt: number | null;
  roundEndsAt: number | null;
  lastOutcome: TeaseHoldRoundOutcome | null;
  lastSurvivedSec: number;
  lastReward: TeaseHoldRewardCard | null;
  history: TeaseHoldRoundHistory[];
  rngSeed: number;
  startedAt: number;
  updatedAt: number;
}

export interface TeaseHoldClientState {
  kind: 'tease-hold';
  config: TeaseHoldConfig;
  playMode: TeaseHoldResolvedPlayMode;
  stage: TeaseHoldStage;
  selfSeat: TeaseHoldSeatId | null;
  seats: Record<TeaseHoldSeatId, TeaseHoldSeat>;
  consentConfirmed: Record<TeaseHoldSeatId, boolean>;
  myBoundaries: DuoBoundaryTag[];
  mergedBoundaryCount: number;
  roundNumber: number;
  targetRounds: number;
  teaserSeat: TeaseHoldSeatId;
  holderSeat: TeaseHoldSeatId;
  currentStake: number;
  scores: Record<TeaseHoldSeatId, number>;
  breaksCount: Record<TeaseHoldSeatId, number>;
  holdsCount: Record<TeaseHoldSeatId, number>;
  currentRule: TeaseHoldRuleCard;
  /** 联机模式下 briefing/active 阶段仅对挑逗者可见，防克制者提前预判 */
  visibleTactic: TeaseHoldTacticCard | null;
  tacticHiddenForHolder: boolean;
  tacticRerolled: boolean;
  roundStartedAt: number | null;
  roundEndsAt: number | null;
  lastOutcome: TeaseHoldRoundOutcome | null;
  lastSurvivedSec: number;
  lastReward: TeaseHoldRewardCard | null;
  history: TeaseHoldRoundHistory[];
  winnerSeat: TeaseHoldSeatId | 'draw' | null;
  startedAt: number;
  updatedAt: number;
}

export type TeaseHoldAction =
  | {
      type: 'toggle-boundary';
      payload: { seatId?: TeaseHoldSeatId; tag: DuoBoundaryTag };
    }
  | {
      type: 'confirm-consent';
      payload?: { seatId?: TeaseHoldSeatId };
    }
  | {
      type: 'reroll-tactic';
      payload?: Record<string, never>;
    }
  | {
      type: 'start-timer';
      payload?: Record<string, never>;
    }
  | {
      type: 'report-break';
      payload?: { reason?: 'broke' | 'forbidden-word' };
    }
  | {
      type: 'claim-hold';
      payload?: Record<string, never>;
    }
  | {
      type: 'soft-skip';
      payload?: Record<string, never>;
    }
  | {
      type: 'next-round';
      payload?: Record<string, never>;
    }
  | {
      type: 'finish-session';
      payload?: Record<string, never>;
    };

const TEMP_RANK: Record<DuoTemperature, number> = {
  sweet: 1,
  flirt: 2,
  spicy: 3,
  intimate: 4
};

export const BUILTIN_HOLDER_RULES: readonly TeaseHoldRuleCard[] = [
  {
    id: 'rule-01',
    scene: 'both',
    title: '危险禁词：不能说「别 / 停 / 好 / 干嘛」',
    forbiddenWords: ['别', '停', '好', '干嘛'],
    detail: '必须自然回应挑逗者的每一句话，一旦脱口而出任意禁词或笑场即算破防'
  },
  {
    id: 'rule-02',
    scene: 'both',
    title: '只能用「嗯」或「继续」回应',
    detail: '无论对方说什么，全程只能平静地回答「嗯」或「继续」，嘴角上扬或躲闪即破防'
  },
  {
    id: 'rule-03',
    scene: 'offline',
    title: '全程对视不许躲闪、不许低头',
    detail: '视线必须稳稳停留在对方眼睛里，移开超过 1 秒或忍不住笑场即算破防'
  },
  {
    id: 'rule-04',
    scene: 'both',
    title: '绝对冷面：不许笑场、不许叹气',
    detail: '保持最冷静的面无表情与平稳呼吸，嘴角抽动、笑出声或明显屏息即算破防'
  },
  {
    id: 'rule-05',
    scene: 'online',
    title: '声控禁区：不能说「你 / 我 / 讨厌 / 闭嘴」',
    forbiddenWords: ['你', '我', '讨厌', '闭嘴'],
    detail: '连麦全程保持开麦，每句话都要接住但绝不能碰到 4 个禁词，冷场超过 3 秒也算破防'
  },
  {
    id: 'rule-06',
    scene: 'offline',
    title: '双手放平不许抬手挡、不许往后缩',
    detail: '坐在原地保持放松姿态，下意识抬手推开、缩脖子或躲避距离即算破防'
  },
  {
    id: 'rule-07',
    scene: 'both',
    title: '慢半拍回应：必须用比平时低一度、慢一倍的语速',
    detail: '语气一旦慌乱加速、提高音调或词穷结巴，即判定心动破防'
  }
];

export const BUILTIN_TEASE_TACTICS: readonly TeaseHoldTacticCard[] = [
  {
    id: 'tac-01',
    scene: 'offline',
    temperature: 'sweet',
    title: '一拳距离眼神扫描 + 慢速夸夸',
    detail: '凑近到一拳距离，视线慢慢从眼睛滑到嘴角，用最认真的语气连夸 3 个具体细节'
  },
  {
    id: 'tac-02',
    scene: 'both',
    temperature: 'sweet',
    title: '三连直球追问不给缓冲',
    detail:
      '连续抛出三个带着停顿的直球问题（如「现在心跳快不快」「敢不敢承认你在等我靠近」），逼 TA 踩禁词'
  },
  {
    id: 'tac-03',
    scene: 'online',
    temperature: 'flirt',
    title: '贴麦气音低语攻势',
    detail: '把麦克风拉近到唇边，全程只用极轻的气音慢速叫 TA 的专属称呼并夸 TA 的声音'
  },
  {
    id: 'tac-04',
    scene: 'offline',
    temperature: 'flirt',
    title: '指尖游走手腕与耳畔试探',
    detail: '用指尖似碰非碰地从手腕滑到手背，同时贴近耳边轻声问「你确定还能忍住吗」'
  },
  {
    id: 'tac-05',
    scene: 'both',
    temperature: 'flirt',
    title: '一本正经说让 TA 脸红的旧账',
    detail: '用新闻播报般平静的语气，还原一次 TA 曾经对你动心或吃醋的小细节，细节越准杀伤力越高'
  },
  {
    id: 'tac-06',
    scene: 'offline',
    temperature: 'spicy',
    title: '贴耳 2 厘米呼吸悬停挑逗',
    detail: '凑到耳垂边停顿 3 秒什么也不说，只让呼吸掠过耳廓，再极轻地说一句平时不敢直说的话'
  },
  {
    id: 'tac-07',
    scene: 'online',
    temperature: 'spicy',
    title: '声控画面引导：描述见面后 10 秒',
    detail: '压低声音把下次见面推开门后的每一个动作慢放描述出来，刻意在关键处停顿 2 秒'
  },
  {
    id: 'tac-08',
    scene: 'both',
    temperature: 'spicy',
    title: '角色切换：占有欲反差攻势',
    detail: '瞬间切换成平时极少展现的强势或撒娇语调，连续两句直白表露占有欲',
    boundaryTags: ['roleplay']
  },
  {
    id: 'tac-09',
    scene: 'offline',
    temperature: 'intimate',
    title: '锁骨与颈侧的临界点试探',
    detail: '轻轻靠近颈侧或锁骨边缘，保持若有若无的呼吸与指尖轻触，看 TA 能在第几秒破防'
  },
  {
    id: 'tac-10',
    scene: 'online',
    temperature: 'intimate',
    title: '深夜气音倒数 + 直白渴望坦白',
    detail: '一边缓慢从 10 倒数，一边每数 2 个数字就穿插一句此刻最真实、最直白的心动念头'
  }
];

export const BUILTIN_TEASE_REWARDS: readonly TeaseHoldRewardCard[] = [
  {
    id: 'rew-01',
    scene: 'both',
    temperature: 'sweet',
    title: '真心夸夸 15 秒',
    detail: '破防方必须看着对方（或贴麦）认真夸 15 秒，不许敷衍或笑场'
  },
  {
    id: 'rew-02',
    scene: 'offline',
    temperature: 'flirt',
    title: '十指相扣对视 10 秒',
    detail: '破防方主动牵住挑逗者的手，认真对视 10 秒并承认「我刚刚确实动心了」'
  },
  {
    id: 'rew-03',
    scene: 'online',
    temperature: 'flirt',
    title: '专属称呼气音认输',
    detail: '贴近麦克风用最温柔的语气叫一声专属称呼并说「这局算你赢了」'
  },
  {
    id: 'rew-04',
    scene: 'offline',
    temperature: 'spicy',
    title: '落下一个指定位置轻吻',
    detail: '由挑逗者在手背、脸颊或耳垂中任选一处，破防方主动落下一记轻吻',
    boundaryTags: ['kissing']
  },
  {
    id: 'rew-05',
    scene: 'both',
    temperature: 'spicy',
    title: '回答挑逗者一个高能直球问题',
    detail: '挑逗者获得一次免拒绝提问权，破防方必须诚实作答'
  },
  {
    id: 'rew-06',
    scene: 'offline',
    temperature: 'intimate',
    title: '15 秒闭眼听从引导',
    detail: '破防方闭眼 15 秒，在安全边界内完全交给胜者轻触或贴耳低语'
  },
  {
    id: 'rew-07',
    scene: 'online',
    temperature: 'intimate',
    title: '录一段 10 秒专属深夜语音',
    detail: '破防方按胜者指定的一句话，用低沉或气音认真念一遍',
    boundaryTags: ['media']
  }
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function nextSeed(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

function otherSeat(seat: TeaseHoldSeatId): TeaseHoldSeatId {
  return seat === 'bottom' ? 'top' : 'bottom';
}

function resolvePlayMode(
  requested: TeaseHoldPlayMode,
  playerCount: number
): TeaseHoldResolvedPlayMode {
  if (requested === 'shared') return 'shared';
  if (requested === 'online') return playerCount >= 2 ? 'online' : 'shared';
  return playerCount >= 2 ? 'online' : 'shared';
}

function buildSeats(players: GamePlayerSeed[]): Record<TeaseHoldSeatId, TeaseHoldSeat> {
  const p1 = players[0] ?? { id: 'local-bottom', name: '玩家 A', avatar: '🦊', isAdmin: true };
  const p2 = players[1] ?? { id: 'local-top', name: '另一半', avatar: '🌙', isAdmin: false };
  return {
    bottom: { seatId: 'bottom', playerId: p1.id, name: p1.name, avatar: p1.avatar },
    top: { seatId: 'top', playerId: p2.id, name: p2.name, avatar: p2.avatar }
  };
}

function resolveSeatForActor(
  state: TeaseHoldState,
  playerId: string,
  requestedSeat?: TeaseHoldSeatId
): TeaseHoldSeatId | null {
  if (state.playMode === 'online') {
    if (state.seats.bottom.playerId === playerId) return 'bottom';
    if (state.seats.top.playerId === playerId) return 'top';
    return null;
  }
  if (requestedSeat === 'bottom' || requestedSeat === 'top') return requestedSeat;
  if (state.seats.top.playerId === playerId) return 'top';
  return 'bottom';
}

function getMergedBoundaries(state: TeaseHoldState): DuoBoundaryTag[] {
  return Array.from(new Set([...state.privateBoundaries.bottom, ...state.privateBoundaries.top]));
}

function pickRule(
  scene: DuoScene,
  seed: number,
  excludeId?: string
): { item: TeaseHoldRuleCard; seed: number } {
  let pool = filterByDuoSceneAndBoundaries(BUILTIN_HOLDER_RULES, scene, []);
  if (pool.length === 0) pool = [...BUILTIN_HOLDER_RULES];
  if (excludeId && pool.length > 1) {
    const filtered = pool.filter((r) => r.id !== excludeId);
    if (filtered.length > 0) pool = filtered;
  }
  const s = nextSeed(seed);
  return { item: pool[s % pool.length]!, seed: s };
}

function pickTactic(
  scene: DuoScene,
  maxTemp: DuoTemperature,
  blocked: readonly DuoBoundaryTag[],
  seed: number,
  excludeId?: string
): { item: TeaseHoldTacticCard; seed: number } {
  const maxRank = TEMP_RANK[maxTemp];
  let pool = filterByDuoSceneAndBoundaries(BUILTIN_TEASE_TACTICS, scene, blocked).filter(
    (t) => TEMP_RANK[t.temperature] <= maxRank
  );
  if (pool.length === 0) {
    pool = filterByDuoSceneAndBoundaries(BUILTIN_TEASE_TACTICS, scene, blocked);
  }
  if (pool.length === 0) {
    pool = filterByDuoSceneAndBoundaries(BUILTIN_TEASE_TACTICS, 'both', blocked);
  }
  if (pool.length === 0) {
    pool = [...BUILTIN_TEASE_TACTICS];
  }
  if (excludeId && pool.length > 1) {
    const filtered = pool.filter((t) => t.id !== excludeId);
    if (filtered.length > 0) pool = filtered;
  }
  const s = nextSeed(seed);
  return { item: pool[s % pool.length]!, seed: s };
}

function pickReward(
  scene: DuoScene,
  maxTemp: DuoTemperature,
  blocked: readonly DuoBoundaryTag[],
  seed: number
): { item: TeaseHoldRewardCard; seed: number } {
  const maxRank = TEMP_RANK[maxTemp];
  let pool = filterByDuoSceneAndBoundaries(BUILTIN_TEASE_REWARDS, scene, blocked).filter(
    (r) => TEMP_RANK[r.temperature] <= maxRank
  );
  if (pool.length === 0) {
    pool = filterByDuoSceneAndBoundaries(BUILTIN_TEASE_REWARDS, 'both', blocked);
  }
  if (pool.length === 0) pool = [...BUILTIN_TEASE_REWARDS];
  const s = nextSeed(seed);
  return { item: pool[s % pool.length]!, seed: s };
}

function computeWinner(scores: Record<TeaseHoldSeatId, number>): TeaseHoldSeatId | 'draw' {
  if (scores.bottom > scores.top) return 'bottom';
  if (scores.top > scores.bottom) return 'top';
  return 'draw';
}

const configFields: GameConfigField[] = [
  {
    key: 'playMode',
    label: '游玩方式',
    description: '自动模式：1 人房桌面居中共享牌桌，2 人房双端联机实时同步',
    type: 'select',
    options: [
      { label: '智能匹配（推荐）', value: 'auto' },
      { label: '单机桌面居中共享', value: 'shared' },
      { label: '双端联机实时同步', value: 'online' }
    ]
  },
  {
    key: 'scene',
    label: '互动场景',
    description: '线上连麦自动切换声控挑逗卡库与语音禁词，线下包含对视与近距离挑逗',
    type: 'select',
    options: [
      { label: '智能通用（线下 + 连麦）', value: 'both' },
      { label: '面对面贴贴（线下同屏）', value: 'offline' },
      { label: '线上连麦（远程语音）', value: 'online' }
    ]
  },
  {
    key: 'maxTemperature',
    label: '最高关系温度',
    description: '控制挑逗战术卡与破防奖励卡的最高尺度',
    type: 'select',
    options: [
      { label: '微甜破冰（轻撩试探）', value: 'sweet' },
      { label: '推拉调情（心跳拉扯）', value: 'flirt' },
      { label: '热辣挑逗（高能破防）', value: 'spicy' },
      { label: '深夜两性（亲密专属）', value: 'intimate' }
    ]
  },
  {
    key: 'roundDurationSec',
    label: '单轮博弈倒计时（秒）',
    description: '每轮挑逗者出招、克制者死守防线的限时，建议 30 到 45 秒',
    type: 'number',
    min: 20,
    max: 60,
    step: 5
  },
  {
    key: 'targetRounds',
    label: '本局总轮数',
    description: '双方交替担任挑逗者与克制者的总轮数，建议偶数保证公平',
    type: 'number',
    min: 2,
    max: 10,
    step: 2
  }
];

const meta: GameMeta = {
  id: 'tease-hold',
  name: '忍住别动心',
  category: 'party',
  tagline: '限时挑逗 × 危险禁词，看谁先心跳破防认输',
  description:
    '每轮攻守互换，克制者背负禁词或对视守则，挑逗者暗抽挑逗战术卡限时出招；扛到结束下轮赌注翻倍，破防认输立刻兑现心动奖励',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '10-15 分钟',
  tags: ['双人', '推拉博弈', '克制破防'],
  aiPowered: false,
  status: 'ready'
};

export const teaseHoldModule: GameModule<
  TeaseHoldConfig,
  TeaseHoldState,
  TeaseHoldClientState,
  TeaseHoldAction
> = {
  meta,
  configSchema: teaseHoldConfigSchema,
  defaultConfig: teaseHoldConfigSchema.parse({}),
  configFields,

  createInitialState({ players, config, now }) {
    const parsedConfig = teaseHoldConfigSchema.parse(config);
    const playMode = resolvePlayMode(parsedConfig.playMode, players.length);
    const seats = buildSeats(players);
    let seed = hashString(
      `tease-hold:${now}:${seats.bottom.playerId}:${seats.top.playerId}:${parsedConfig.scene}`
    );

    const rulePick = pickRule(parsedConfig.scene, seed);
    seed = rulePick.seed;
    const tacticPick = pickTactic(parsedConfig.scene, parsedConfig.maxTemperature, [], seed);
    seed = tacticPick.seed;

    return {
      config: parsedConfig,
      playMode,
      stage: 'consent',
      seats,
      consentConfirmed: { bottom: false, top: false },
      privateBoundaries: { bottom: [], top: [] },
      roundNumber: 1,
      teaserSeat: 'bottom',
      holderSeat: 'top',
      currentStake: 1,
      scores: { bottom: 0, top: 0 },
      breaksCount: { bottom: 0, top: 0 },
      holdsCount: { bottom: 0, top: 0 },
      currentRule: rulePick.item,
      currentTactic: tacticPick.item,
      tacticRerolled: false,
      roundStartedAt: null,
      roundEndsAt: null,
      lastOutcome: null,
      lastSurvivedSec: 0,
      lastReward: null,
      history: [],
      rngSeed: seed,
      startedAt: now,
      updatedAt: now
    };
  },

  reduce(state, action, context) {
    switch (action.type) {
      case 'toggle-boundary': {
        if (state.stage !== 'consent') return { state };
        const parsed = duoBoundaryTagSchema.safeParse(action.payload?.tag);
        if (!parsed.success) return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };

        const current = state.privateBoundaries[seatId];
        const nextList = current.includes(parsed.data)
          ? current.filter((t) => t !== parsed.data)
          : [...current, parsed.data];

        return {
          state: {
            ...state,
            privateBoundaries: {
              ...state.privateBoundaries,
              [seatId]: nextList
            },
            updatedAt: context.now
          }
        };
      }

      case 'confirm-consent': {
        if (state.stage !== 'consent') return { state };
        const seatId = resolveSeatForActor(state, context.playerId, action.payload?.seatId);
        if (!seatId) return { state };

        const nextConfirmed = {
          ...state.consentConfirmed,
          [seatId]: true
        };
        if (state.playMode === 'shared' && !action.payload?.seatId) {
          nextConfirmed.bottom = true;
          nextConfirmed.top = true;
        }
        if (!nextConfirmed.bottom || !nextConfirmed.top) {
          return {
            state: {
              ...state,
              consentConfirmed: nextConfirmed,
              updatedAt: context.now
            },
            toast: {
              level: 'info',
              message: `${state.seats[seatId].name} 已确认，等待对方完成解锁`
            }
          };
        }

        const blocked = getMergedBoundaries(state);
        const tacticPick = pickTactic(
          state.config.scene,
          state.config.maxTemperature,
          blocked,
          state.rngSeed
        );

        return {
          state: {
            ...state,
            consentConfirmed: nextConfirmed,
            currentTactic: tacticPick.item,
            rngSeed: tacticPick.seed,
            stage: 'briefing',
            updatedAt: context.now
          },
          toast: {
            level: 'success',
            message: `第 1 轮就绪：${state.seats.bottom.name} 挑逗 vs ${state.seats.top.name} 克制`
          }
        };
      }

      case 'reroll-tactic': {
        if (state.stage !== 'briefing') return { state };
        if (state.tacticRerolled) {
          return {
            state,
            toast: { level: 'info', message: '本轮已换过一次挑逗战术卡' }
          };
        }
        const actor = resolveSeatForActor(state, context.playerId);
        if (state.playMode === 'online' && actor !== state.teaserSeat && !context.isAdmin) {
          return {
            state,
            toast: { level: 'warn', message: '只有本轮挑逗者可以更换战术卡' }
          };
        }

        const blocked = getMergedBoundaries(state);
        const picked = pickTactic(
          state.config.scene,
          state.config.maxTemperature,
          blocked,
          state.rngSeed + context.now,
          state.currentTactic.id
        );
        return {
          state: {
            ...state,
            currentTactic: picked.item,
            tacticRerolled: true,
            rngSeed: picked.seed,
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已为挑逗者换了一张新战术卡' }
        };
      }

      case 'start-timer': {
        if (state.stage !== 'briefing') return { state };
        const durationMs = state.config.roundDurationSec * 1000;
        return {
          state: {
            ...state,
            stage: 'active',
            roundStartedAt: context.now,
            roundEndsAt: context.now + durationMs,
            updatedAt: context.now
          }
        };
      }

      case 'report-break': {
        if (state.stage !== 'active') return { state };
        const survivedSec = state.roundStartedAt
          ? Math.max(
              0,
              Math.min(
                state.config.roundDurationSec,
                Math.round((context.now - state.roundStartedAt) / 1000)
              )
            )
          : 0;

        const blocked = getMergedBoundaries(state);
        const rewardPick = pickReward(
          state.config.scene,
          state.config.maxTemperature,
          blocked,
          state.rngSeed + context.now
        );

        const nextScores = {
          ...state.scores,
          [state.teaserSeat]: state.scores[state.teaserSeat] + state.currentStake
        };
        const nextBreaks = {
          ...state.breaksCount,
          [state.holderSeat]: state.breaksCount[state.holderSeat] + 1
        };

        const record: TeaseHoldRoundHistory = {
          roundNumber: state.roundNumber,
          teaserSeat: state.teaserSeat,
          holderSeat: state.holderSeat,
          outcome: 'broke',
          stake: state.currentStake,
          survivedSec,
          ruleTitle: state.currentRule.title,
          tacticTitle: state.currentTactic.title,
          rewardTitle: rewardPick.item.title
        };

        return {
          state: {
            ...state,
            stage: 'round-result',
            scores: nextScores,
            breaksCount: nextBreaks,
            lastOutcome: 'broke',
            lastSurvivedSec: survivedSec,
            lastReward: rewardPick.item,
            history: [...state.history, record],
            rngSeed: rewardPick.seed,
            roundStartedAt: null,
            roundEndsAt: null,
            updatedAt: context.now
          },
          toast: {
            level: 'success',
            message: `${state.seats[state.holderSeat].name} 在第 ${survivedSec} 秒破防！${state.seats[state.teaserSeat].name} 赢得 ${state.currentStake} 枚心动筹码`
          }
        };
      }

      case 'claim-hold': {
        if (state.stage !== 'active') return { state };
        const nextHolds = {
          ...state.holdsCount,
          [state.holderSeat]: state.holdsCount[state.holderSeat] + 1
        };

        const record: TeaseHoldRoundHistory = {
          roundNumber: state.roundNumber,
          teaserSeat: state.teaserSeat,
          holderSeat: state.holderSeat,
          outcome: 'held',
          stake: state.currentStake,
          survivedSec: state.config.roundDurationSec,
          ruleTitle: state.currentRule.title,
          tacticTitle: state.currentTactic.title,
          rewardTitle: null
        };

        const nextStakePreview = Math.min(4, state.currentStake * 2);

        return {
          state: {
            ...state,
            stage: 'round-result',
            holdsCount: nextHolds,
            lastOutcome: 'held',
            lastSurvivedSec: state.config.roundDurationSec,
            lastReward: null,
            history: [...state.history, record],
            roundStartedAt: null,
            roundEndsAt: null,
            updatedAt: context.now
          },
          toast: {
            level: 'info',
            message: `${state.seats[state.holderSeat].name} 稳住扛过全场！下一轮赌注翻倍至 ${nextStakePreview} 枚筹码`
          }
        };
      }

      case 'soft-skip': {
        if (state.stage !== 'briefing' && state.stage !== 'active') return { state };
        const record: TeaseHoldRoundHistory = {
          roundNumber: state.roundNumber,
          teaserSeat: state.teaserSeat,
          holderSeat: state.holderSeat,
          outcome: 'skipped',
          stake: state.currentStake,
          survivedSec: 0,
          ruleTitle: state.currentRule.title,
          tacticTitle: state.currentTactic.title,
          rewardTitle: null
        };
        return {
          state: {
            ...state,
            stage: 'round-result',
            lastOutcome: 'skipped',
            lastSurvivedSec: 0,
            lastReward: null,
            history: [...state.history, record],
            roundStartedAt: null,
            roundEndsAt: null,
            updatedAt: context.now
          },
          toast: { level: 'info', message: '已温柔跳过本轮，准备攻守互换' }
        };
      }

      case 'next-round': {
        if (state.stage !== 'round-result') return { state };
        if (state.roundNumber >= state.config.targetRounds) {
          return {
            state: {
              ...state,
              stage: 'finished',
              updatedAt: context.now
            },
            ended: true
          };
        }

        const nextTeaser = otherSeat(state.teaserSeat);
        const nextHolder = otherSeat(state.holderSeat);
        const nextStake = state.lastOutcome === 'held' ? Math.min(4, state.currentStake * 2) : 1;

        const blocked = getMergedBoundaries(state);
        const rulePick = pickRule(
          state.config.scene,
          state.rngSeed + context.now,
          state.currentRule.id
        );
        const tacticPick = pickTactic(
          state.config.scene,
          state.config.maxTemperature,
          blocked,
          rulePick.seed,
          state.currentTactic.id
        );

        return {
          state: {
            ...state,
            stage: 'briefing',
            roundNumber: state.roundNumber + 1,
            teaserSeat: nextTeaser,
            holderSeat: nextHolder,
            currentStake: nextStake,
            currentRule: rulePick.item,
            currentTactic: tacticPick.item,
            tacticRerolled: false,
            lastOutcome: null,
            lastReward: null,
            rngSeed: tacticPick.seed,
            updatedAt: context.now
          }
        };
      }

      case 'finish-session': {
        if (state.stage === 'consent' || state.stage === 'finished') return { state };
        return {
          state: {
            ...state,
            stage: 'finished',
            roundStartedAt: null,
            roundEndsAt: null,
            updatedAt: context.now
          },
          ended: true
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const isBottom = state.seats.bottom.playerId === playerId;
    const isTop = state.seats.top.playerId === playerId;
    const selfSeat: TeaseHoldSeatId | null =
      state.playMode === 'online'
        ? isBottom
          ? 'bottom'
          : isTop
            ? 'top'
            : null
        : isTop
          ? 'top'
          : isBottom
            ? 'bottom'
            : null;

    const myBoundaries = selfSeat ? [...state.privateBoundaries[selfSeat]] : [];

    // 联机模式下 briefing/active 阶段向克制者与观战者隐藏挑逗战术卡
    const hideTactic =
      state.playMode === 'online' &&
      (state.stage === 'briefing' || state.stage === 'active') &&
      selfSeat !== state.teaserSeat;

    return {
      kind: 'tease-hold',
      config: state.config,
      playMode: state.playMode,
      stage: state.stage,
      selfSeat,
      seats: state.seats,
      consentConfirmed: state.consentConfirmed,
      myBoundaries,
      mergedBoundaryCount: getMergedBoundaries(state).length,
      roundNumber: state.roundNumber,
      targetRounds: state.config.targetRounds,
      teaserSeat: state.teaserSeat,
      holderSeat: state.holderSeat,
      currentStake: state.currentStake,
      scores: state.scores,
      breaksCount: state.breaksCount,
      holdsCount: state.holdsCount,
      currentRule: state.currentRule,
      visibleTactic: hideTactic ? null : state.currentTactic,
      tacticHiddenForHolder: hideTactic,
      tacticRerolled: state.tacticRerolled,
      roundStartedAt: state.roundStartedAt,
      roundEndsAt: state.roundEndsAt,
      lastOutcome: state.lastOutcome,
      lastSurvivedSec: state.lastSurvivedSec,
      lastReward: state.lastReward,
      history: state.history,
      winnerSeat: state.stage === 'finished' ? computeWinner(state.scores) : null,
      startedAt: state.startedAt,
      updatedAt: state.updatedAt
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    const winnerSeat = computeWinner(state.scores);
    const winnerName = winnerSeat === 'draw' ? '势均力敌' : state.seats[winnerSeat].name;
    const totalBreaks = state.breaksCount.bottom + state.breaksCount.top;
    const totalHolds = state.holdsCount.bottom + state.holdsCount.top;

    return {
      winnerSummary:
        winnerSeat === 'draw'
          ? `双方势均力敌（${state.scores.bottom} : ${state.scores.top}）`
          : `${winnerName} 赢得心动博弈（${state.scores.bottom} : ${state.scores.top}）`,
      topicSummary: `共 ${state.history.length} 轮 · 破防 ${totalBreaks} 次 · 稳住 ${totalHolds} 次`,
      result: {
        scoreBottom: state.scores.bottom,
        scoreTop: state.scores.top,
        winnerName,
        roundsPlayed: state.history.length,
        totalBreaks,
        totalHolds,
        scene: state.config.scene
      },
      players: players.slice(0, 2).map((p, idx) => {
        const seat: TeaseHoldSeatId = idx === 0 ? 'bottom' : 'top';
        return {
          playerSeatId: p.id,
          roleLabel: seat === 'bottom' ? '先手挑逗' : '后手克制',
          score: state.scores[seat],
          isWinner: winnerSeat === seat
        };
      })
    };
  }
};
