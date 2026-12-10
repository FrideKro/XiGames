import { z } from 'zod';
import type {
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';

export const microDuelsPlayModeSchema = z.enum(['auto', 'split', 'online']);
export type MicroDuelsPlayMode = z.infer<typeof microDuelsPlayModeSchema>;

export const microDuelsModePoolSchema = z.enum([
  'all',
  'heartbeat',
  'reaction',
  'territory',
  'puck',
  'stare'
]);
export type MicroDuelsModePool = z.infer<typeof microDuelsModePoolSchema>;

export const microDuelsPenaltyToneSchema = z.enum(['mixed', 'sweet', 'funny', 'flirt', 'intimate']);
export type MicroDuelsPenaltyTone = z.infer<typeof microDuelsPenaltyToneSchema>;

export const microDuelsConfigSchema = z.object({
  playMode: microDuelsPlayModeSchema.default('auto'),
  targetWins: z.number().int().min(1).max(3).default(2),
  modePool: microDuelsModePoolSchema.default('all'),
  penaltyTone: microDuelsPenaltyToneSchema.default('mixed')
});

export type MicroDuelsConfig = z.infer<typeof microDuelsConfigSchema>;
export type MicroDuelsResolvedPlayMode = 'split' | 'online';
export type MicroDuelsSeatId = 'top' | 'bottom';
export type MicroDuelMiniGame = 'heartbeat' | 'reaction' | 'territory' | 'puck' | 'stare';
export type MicroDuelsStage = 'ready' | 'playing' | 'round-result' | 'penalty' | 'finished';

export interface MicroDuelsSeat {
  seatId: MicroDuelsSeatId;
  playerId: string;
  name: string;
  avatar: string;
}

export interface MicroDuelsPenaltyCard {
  id: string;
  tone: 'sweet' | 'funny' | 'flirt' | 'intimate';
  title: string;
  prompt: string;
}

export interface StareRoundData {
  startedAt: number;
  teasePrompts: string[];
}

export interface HeartbeatRoundData {
  targetMs: number;
  hideAfterMs: number;
  submissions: Record<MicroDuelsSeatId, number | null>;
}

export interface ReactionSubmission {
  reactionMs: number;
  foul: boolean;
}

export interface ReactionRoundData {
  delayMs: number;
  startedAt: number;
  goAt: number;
  submissions: Record<MicroDuelsSeatId, ReactionSubmission | null>;
}

export interface TerritoryRoundData {
  cells: Array<MicroDuelsSeatId | null>;
  activeTurn: MicroDuelsSeatId;
  scores: Record<MicroDuelsSeatId, number>;
  lines: Record<MicroDuelsSeatId, number>;
}

export interface PuckTrailPoint {
  x: number;
  y: number;
}

export interface PuckRoundData {
  ballX: number;
  ballY: number;
  scores: Record<MicroDuelsSeatId, number>;
  targetGoals: number;
  activeTurn: MicroDuelsSeatId;
  shotsTaken: number;
  maxShots: number;
  lastTrail: PuckTrailPoint[];
  lastShotBy: MicroDuelsSeatId | null;
  lastScoredBy: MicroDuelsSeatId | null;
}

export interface MicroDuelsRoundHistoryItem {
  roundNumber: number;
  minigame: MicroDuelMiniGame;
  winnerSeat: MicroDuelsSeatId | 'draw';
  summaryText: string;
}

export interface MicroDuelsState {
  config: MicroDuelsConfig;
  playMode: MicroDuelsResolvedPlayMode;
  stage: MicroDuelsStage;
  matchNumber: number;
  roundNumber: number;
  currentMinigame: MicroDuelMiniGame;
  seats: Record<MicroDuelsSeatId, MicroDuelsSeat>;
  wins: Record<MicroDuelsSeatId, number>;
  heartbeat: HeartbeatRoundData | null;
  reaction: ReactionRoundData | null;
  territory: TerritoryRoundData | null;
  puck: PuckRoundData | null;
  stare: StareRoundData | null;
  lastRoundWinner: MicroDuelsSeatId | 'draw' | null;
  lastRoundSummary: string;
  history: MicroDuelsRoundHistoryItem[];
  matchWinner: MicroDuelsSeatId | null;
  penaltyLoser: MicroDuelsSeatId | null;
  penaltyCard: MicroDuelsPenaltyCard | null;
  penaltyRerollsLeft: number;
  usedPenaltyIds: string[];
  seedNonce: number;
}

export interface MicroDuelsClientHeartbeat {
  targetMs: number;
  hideAfterMs: number;
  submitted: Record<MicroDuelsSeatId, boolean>;
  revealedValues: Record<MicroDuelsSeatId, number | null>;
}

export interface MicroDuelsClientReaction {
  delayMs: number;
  startedAt: number;
  goAt: number;
  submitted: Record<MicroDuelsSeatId, boolean>;
  revealed: Record<MicroDuelsSeatId, ReactionSubmission | null>;
}

export interface MicroDuelsClientState {
  kind: 'micro-duels';
  config: MicroDuelsConfig;
  playMode: MicroDuelsResolvedPlayMode;
  stage: MicroDuelsStage;
  matchNumber: number;
  roundNumber: number;
  currentMinigame: MicroDuelMiniGame;
  seats: Record<MicroDuelsSeatId, MicroDuelsSeat>;
  viewerSeat: MicroDuelsSeatId | 'spectator';
  wins: Record<MicroDuelsSeatId, number>;
  heartbeat: MicroDuelsClientHeartbeat | null;
  reaction: MicroDuelsClientReaction | null;
  territory: TerritoryRoundData | null;
  puck: PuckRoundData | null;
  stare: StareRoundData | null;
  lastRoundWinner: MicroDuelsSeatId | 'draw' | null;
  lastRoundSummary: string;
  history: MicroDuelsRoundHistoryItem[];
  matchWinner: MicroDuelsSeatId | null;
  penaltyLoser: MicroDuelsSeatId | null;
  penaltyCard: MicroDuelsPenaltyCard | null;
  penaltyRerollsLeft: number;
}

export type MicroDuelsAction =
  | { type: 'start-round'; payload?: Record<string, never> }
  | { type: 'switch-minigame'; payload?: { minigame?: MicroDuelMiniGame } }
  | { type: 'submit-heartbeat'; payload?: { seat?: MicroDuelsSeatId; elapsedMs?: number } }
  | {
      type: 'submit-reaction';
      payload?: { seat?: MicroDuelsSeatId; reactionMs?: number; foul?: boolean };
    }
  | { type: 'claim-cell'; payload?: { seat?: MicroDuelsSeatId; index?: number } }
  | {
      type: 'flick-puck';
      payload?: { seat?: MicroDuelsSeatId; angleDeg?: number; power?: number };
    }
  | {
      type: 'submit-stare-blink';
      payload?: { seat?: MicroDuelsSeatId; elapsedMs?: number };
    }
  | {
      type: 'resolve-local-round';
      payload?: { winnerSeat?: MicroDuelsSeatId | 'draw'; summaryText?: string };
    }
  | { type: 'next-round'; payload?: Record<string, never> }
  | { type: 'draw-penalty'; payload?: Record<string, never> }
  | { type: 'reroll-penalty'; payload?: Record<string, never> }
  | { type: 'complete-penalty'; payload?: Record<string, never> }
  | { type: 'rename-seat'; payload?: { seat?: MicroDuelsSeatId; name?: string } }
  | { type: 'next-match'; payload?: Record<string, never> };

export const MICRO_DUEL_MINIGAME_META: Record<
  MicroDuelMiniGame,
  { name: string; emoji: string; rule: string }
> = {
  heartbeat: {
    name: '心跳 5.20 秒',
    emoji: '💓',
    rule: '同时开始计时，2 秒后隐藏数字，盲数到 5.20 秒停表，更接近者胜'
  },
  reaction: {
    name: '木灯反应对决',
    emoji: '⚡',
    rule: '等待暖木信号灯亮起瞬间抢点，更快者胜，提前误触直接判负'
  },
  territory: {
    name: '暖木领地抢点',
    emoji: '🪵',
    rule: '轮流点亮 4×4 木格，中央金格 2 分，每连成一条 3 连线额外 +2 分'
  },
  puck: {
    name: '桌面木质冰球',
    emoji: '🏒',
    rule: '单机实时双指对推 3 球制胜；联机回合弹射撞入对方球门 2 球制胜'
  },
  stare: {
    name: '近距离凝视挑战',
    emoji: '👀',
    rule: '手机平放桌面，两人直视彼此（或贴近镜头）不许眨眼或笑场，先破防的一方点认输'
  }
};

export const MICRO_DUELS_PENALTY_CARDS: MicroDuelsPenaltyCard[] = [
  // sweet (12)
  {
    id: 'sw-1',
    tone: 'sweet',
    title: '30 秒专属夸夸',
    prompt: '看着对方（或连麦认真）连续夸对方 3 个今天让你心动的细节，不能敷衍'
  },
  {
    id: 'sw-2',
    tone: 'sweet',
    title: '奶茶 / 饮品请客券',
    prompt: '下次见面由输家请对方喝一杯指定口味的奶茶或咖啡'
  },
  {
    id: 'sw-3',
    tone: 'sweet',
    title: '睡前晚安语音',
    prompt: '今晚睡前给对方发一条 10 秒以上的温柔晚安语音'
  },
  {
    id: 'sw-4',
    tone: 'sweet',
    title: '专属昵称一小时',
    prompt: '接下来一小时里，每句话开头都要叫对方一个由赢家指定的亲密昵称'
  },
  {
    id: 'sw-5',
    tone: 'sweet',
    title: '肩膀按摩 3 分钟',
    prompt: '给赢家认真按 3 分钟肩膀或手掌（线上改为下次见面优先兑现）'
  },
  {
    id: 'sw-6',
    tone: 'sweet',
    title: '主动牵手任务',
    prompt: '下一次出门散步时，输家必须主动牵起对方的手至少走完一条街'
  },
  {
    id: 'sw-7',
    tone: 'sweet',
    title: '手机壁纸小特权',
    prompt: '由赢家挑选一张两人喜欢的照片或可爱表情，设为输家聊天背景一天'
  },
  {
    id: 'sw-8',
    tone: 'sweet',
    title: '真心话小纸条',
    prompt: '现在认真告诉对方一件「其实你一直很欣赏 TA，但很少说出口的事」'
  },
  {
    id: 'sw-9',
    tone: 'sweet',
    title: '点歌献唱一段',
    prompt: '清唱两句赢家指定的情歌，或者念一段对方喜欢的电影台词'
  },
  {
    id: 'sw-10',
    tone: 'sweet',
    title: '约会全权决定权',
    prompt: '下一次约会的餐厅或电影由赢家全权决定，输家负责全程夸好'
  },
  {
    id: 'sw-11',
    tone: 'sweet',
    title: '对视 15 秒不许笑',
    prompt: '和对方安静对视 15 秒，谁先笑场谁就要再夸对方一句'
  },
  {
    id: 'sw-12',
    tone: 'sweet',
    title: '早安专属叫醒',
    prompt: '明天早上由输家第一个发消息或语音叫对方起床，并附一句今日祝愿'
  },
  // funny (12)
  {
    id: 'fn-1',
    tone: 'funny',
    title: '慢动作复盘惨败',
    prompt: '用 0.5 倍速的浮夸演技，声情并茂复述刚刚输掉的那一局'
  },
  {
    id: 'fn-2',
    tone: 'funny',
    title: '方言深情告白',
    prompt: '用你最不擅长的方言或播音腔，认真念一句「你今天真的太厉害了」'
  },
  {
    id: 'fn-3',
    tone: 'funny',
    title: '三连彩虹屁',
    prompt: '用三个不带重复的成语，把赢家的手速和智商吹上天'
  },
  {
    id: 'fn-4',
    tone: 'funny',
    title: '表情包现场还原',
    prompt: '由赢家指定一个手机里的常用表情包，输家现场模仿拍照（仅两人看）'
  },
  {
    id: 'fn-5',
    tone: 'funny',
    title: '单脚站立认输',
    prompt: '单脚站立 10 秒同时大声宣布「本局我心服口服，愿赌服输」'
  },
  {
    id: 'fn-6',
    tone: 'funny',
    title: '禁用口头禅 5 分钟',
    prompt: '接下来 5 分钟不能说「哈哈」「嗯」「啊」，每说一次就给赢家比个心'
  },
  {
    id: 'fn-7',
    tone: 'funny',
    title: '即兴绕口令',
    prompt: '一口气快速念完「红鲤鱼与绿鲤鱼与驴」三遍，卡壳重来'
  },
  {
    id: 'fn-8',
    tone: 'funny',
    title: '配音大师挑战',
    prompt: '用动画片反派的语气说「哼，下一次我一定会赢回来的」'
  },
  {
    id: 'fn-9',
    tone: 'funny',
    title: '土味情话攻击',
    prompt: '立刻现场编一句土味情话逗赢家笑，直到对方嘴角上扬才算过关'
  },
  {
    id: 'fn-10',
    tone: 'funny',
    title: '喝水小管家',
    prompt: '现在立刻给赢家递水或提醒喝一口水，并贴心附上今日健康忠告'
  },
  {
    id: 'fn-11',
    tone: 'funny',
    title: '灵魂画手速写',
    prompt: '30 秒内用纸笔或手机涂鸦画一个赢家的简笔画头像并签名'
  },
  {
    id: 'fn-12',
    tone: 'funny',
    title: '下一局让先手',
    prompt: '正式向赢家抱拳致敬，并承诺下一次开局无条件让对方先挑小游戏'
  },
  // 暧昧挑逗（flirt）
  {
    id: 'fl-1',
    tone: 'flirt',
    title: '气音耳畔夸奖',
    prompt: '靠近赢家耳侧（或贴近麦克风）用气音夸一句 TA 今天最让你心动的细节，持续至少 8 秒'
  },
  {
    id: 'fl-2',
    tone: 'flirt',
    title: '专属称呼惩罚',
    prompt: '接下来 5 分钟内，每次和赢家说话都必须先叫一声对方指定的暧昧昵称'
  },
  {
    id: 'fl-3',
    tone: 'flirt',
    title: '牵手对视 15 秒',
    prompt: '面对面轻轻握住赢家手指对视 15 秒不许躲闪；线上改为镜头对视或念一段低沉情话'
  },
  {
    id: 'fl-4',
    tone: 'flirt',
    title: '主动讨一个拥抱',
    prompt: '用撒娇或理直气壮的语气向赢家讨一个 10 秒拥抱（线上改为发一条 10 秒黏人语音）'
  },
  {
    id: 'fl-5',
    tone: 'flirt',
    title: '直球心跳回答',
    prompt: '赢家立刻提一个想问很久的暧昧小问题，输家必须看着对方眼睛如实作答'
  },
  // 深夜亲密（intimate）
  {
    id: 'in-1',
    tone: 'intimate',
    title: '闭眼 15 秒交出节奏',
    prompt:
      '输家闭眼 15 秒，由赢家在安全边界内轻触手背、脸颊或耳畔（线上改为闭眼听赢家低声耳语指令）'
  },
  {
    id: 'in-2',
    tone: 'intimate',
    title: '轻吻指定位置',
    prompt:
      '在手背、额头、脸颊或锁骨中由赢家任选一处轻吻一下（线上改为发一条贴麦亲吻音或直白撩人语音）'
  },
  {
    id: 'in-3',
    tone: 'intimate',
    title: '今晚 3 分钟听指挥',
    prompt: '接下来 3 分钟内，在双方舒适边界里无条件配合赢家提出的一个亲密小要求'
  },
  {
    id: 'in-4',
    tone: 'intimate',
    title: '深夜悄悄话坦白',
    prompt: '贴近对方耳边或麦克风，坦白一个你此刻最想和 TA 做的亲密小念头，不许敷衍带过'
  },
  {
    id: 'in-5',
    tone: 'intimate',
    title: '额头相抵倒数 10 秒',
    prompt:
      '两人额头轻抵静静听彼此呼吸并倒数 10 秒，结束时由赢家决定是否加码（线上改为同步轻声倒数）'
  }
];

const STARE_TEASE_PROMPTS = [
  '保持直视对方眼睛，谁都不许先移开视线',
  '稍微靠近一点，试试用极轻的声音叫一下对方的名字',
  '忍住别笑，哪怕对方嘴角已经开始上扬',
  '心里默数对方让你心动的瞬间，但脸上要装作若无其事',
  '倒计时继续拉长，看谁的防线先扛不住'
];

const ALL_MINIGAMES: MicroDuelMiniGame[] = ['heartbeat', 'reaction', 'territory', 'puck', 'stare'];

const GOLD_CELLS = new Set([5, 6, 9, 10]);

// 所有 4x4 棋盘上的 3 连线组合（每条由 3 个格子索引组成）
const TERRITORY_LINES: ReadonlyArray<readonly [number, number, number]> = [
  // 横向
  [0, 1, 2],
  [1, 2, 3],
  [4, 5, 6],
  [5, 6, 7],
  [8, 9, 10],
  [9, 10, 11],
  [12, 13, 14],
  [13, 14, 15],
  // 纵向
  [0, 4, 8],
  [4, 8, 12],
  [1, 5, 9],
  [5, 9, 13],
  [2, 6, 10],
  [6, 10, 14],
  [3, 7, 11],
  [7, 11, 15],
  // 主对角线
  [0, 5, 10],
  [5, 10, 15],
  [1, 6, 11],
  [4, 9, 14],
  // 副对角线
  [2, 5, 8],
  [3, 6, 9],
  [6, 9, 12],
  [7, 10, 13]
];

function createRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function resolvePlayMode(
  mode: MicroDuelsPlayMode,
  players: GamePlayerSeed[]
): MicroDuelsResolvedPlayMode {
  if (mode === 'split') return 'split';
  if (mode === 'online') {
    return players.length >= 2 ? 'online' : 'split';
  }
  return players.length >= 2 ? 'online' : 'split';
}

function buildSeats(
  players: GamePlayerSeed[],
  playMode: MicroDuelsResolvedPlayMode
): Record<MicroDuelsSeatId, MicroDuelsSeat> {
  const first = players[0] ?? {
    id: 'local-host',
    name: '房主',
    avatar: '✨',
    isAdmin: true
  };
  const second = players[1];

  if (playMode === 'split' || !second) {
    return {
      bottom: {
        seatId: 'bottom',
        playerId: first.id,
        name: first.name || '玩家 A',
        avatar: first.avatar || '🌟'
      },
      top: {
        seatId: 'top',
        playerId: second ? second.id : `${first.id}::partner`,
        name: second ? second.name : '对面 TA',
        avatar: second ? second.avatar : '🌙'
      }
    };
  }

  return {
    bottom: {
      seatId: 'bottom',
      playerId: first.id,
      name: first.name,
      avatar: first.avatar
    },
    top: {
      seatId: 'top',
      playerId: second.id,
      name: second.name,
      avatar: second.avatar
    }
  };
}

function getOtherSeat(seat: MicroDuelsSeatId): MicroDuelsSeatId {
  return seat === 'bottom' ? 'top' : 'bottom';
}

function isParticipant(state: MicroDuelsState, playerId: string, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  return state.seats.bottom.playerId === playerId || state.seats.top.playerId === playerId;
}

function resolveActionSeat(
  state: MicroDuelsState,
  playerId: string,
  requestedSeat?: MicroDuelsSeatId
): MicroDuelsSeatId | null {
  if (state.playMode === 'split') {
    if (requestedSeat === 'top' || requestedSeat === 'bottom') {
      return requestedSeat;
    }
    if (state.seats.top.playerId === playerId) return 'top';
    return 'bottom';
  }
  if (state.seats.bottom.playerId === playerId) return 'bottom';
  if (state.seats.top.playerId === playerId) return 'top';
  return null;
}

function pickMinigame(
  pool: MicroDuelsModePool,
  roundNumber: number,
  seed: number
): MicroDuelMiniGame {
  if (pool !== 'all') return pool;
  const rng = createRng(seed ^ (roundNumber * 2654435761));
  const idx = Math.floor(rng() * ALL_MINIGAMES.length);
  return ALL_MINIGAMES[idx]!;
}

function computeTerritoryStats(cells: Array<MicroDuelsSeatId | null>): {
  scores: Record<MicroDuelsSeatId, number>;
  lines: Record<MicroDuelsSeatId, number>;
} {
  const scores: Record<MicroDuelsSeatId, number> = { top: 0, bottom: 0 };
  const lines: Record<MicroDuelsSeatId, number> = { top: 0, bottom: 0 };

  for (let i = 0; i < cells.length; i += 1) {
    const owner = cells[i];
    if (owner) {
      scores[owner] += GOLD_CELLS.has(i) ? 2 : 1;
    }
  }

  for (const [a, b, c] of TERRITORY_LINES) {
    const owner = cells[a];
    if (owner && cells[b] === owner && cells[c] === owner) {
      lines[owner] += 1;
      scores[owner] += 2;
    }
  }

  return { scores, lines };
}

/**
 * 确定性 2D 桌面弹射冰球物理模拟（用于联机回合制模式）
 * 球台范围：x ∈ [6, 94]，y ∈ [6, 134]
 * 上球门：y <= 6 && x ∈ [28, 72]（bottom 得分）
 * 下球门：y >= 134 && x ∈ [28, 72]（top 得分）
 */
export function simulatePuckFlick(
  startX: number,
  startY: number,
  angleDeg: number,
  power: number
): {
  endX: number;
  endY: number;
  scoredBy: MicroDuelsSeatId | null;
  trail: PuckTrailPoint[];
} {
  const clampedPower = Math.max(0.2, Math.min(1, power));
  const rad = (angleDeg * Math.PI) / 180;
  let x = startX;
  let y = startY;
  const speed = 3.2 + clampedPower * 7.8;
  let vx = Math.cos(rad) * speed;
  let vy = Math.sin(rad) * speed;

  const trail: PuckTrailPoint[] = [{ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }];
  let scoredBy: MicroDuelsSeatId | null = null;

  for (let step = 0; step < 48; step += 1) {
    x += vx;
    y += vy;
    vx *= 0.945;
    vy *= 0.945;

    if (x < 6) {
      x = 6 + (6 - x);
      vx = Math.abs(vx) * 0.88;
    } else if (x > 94) {
      x = 94 - (x - 94);
      vx = -Math.abs(vx) * 0.88;
    }

    if (y <= 6) {
      if (x >= 28 && x <= 72) {
        y = 3;
        scoredBy = 'bottom';
        trail.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
        break;
      }
      y = 6 + (6 - y);
      vy = Math.abs(vy) * 0.88;
    } else if (y >= 134) {
      if (x >= 28 && x <= 72) {
        y = 137;
        scoredBy = 'top';
        trail.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
        break;
      }
      y = 134 - (y - 134);
      vy = -Math.abs(vy) * 0.88;
    }

    if (step % 2 === 1 || Math.hypot(vx, vy) < 0.25) {
      trail.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    }
    if (Math.hypot(vx, vy) < 0.2) {
      break;
    }
  }

  return {
    endX: Math.round(x * 10) / 10,
    endY: Math.round(y * 10) / 10,
    scoredBy,
    trail
  };
}

function drawPenaltyCard(
  tone: MicroDuelsPenaltyTone,
  usedIds: string[],
  seed: number
): MicroDuelsPenaltyCard {
  const pool =
    tone === 'mixed'
      ? MICRO_DUELS_PENALTY_CARDS.filter((c) => c.tone === 'sweet' || c.tone === 'funny')
      : MICRO_DUELS_PENALTY_CARDS.filter((c) => c.tone === tone);
  const unused = pool.filter((c) => !usedIds.includes(c.id));
  const candidates = unused.length > 0 ? unused : pool;
  const rng = createRng(seed);
  return candidates[Math.floor(rng() * candidates.length)]!;
}

function finalizeRound(
  state: MicroDuelsState,
  winnerSeat: MicroDuelsSeatId | 'draw',
  summaryText: string,
  now: number
): { state: MicroDuelsState; toast: { level: 'success' | 'info'; message: string } } {
  const nextWins: Record<MicroDuelsSeatId, number> = {
    top: state.wins.top + (winnerSeat === 'top' ? 1 : 0),
    bottom: state.wins.bottom + (winnerSeat === 'bottom' ? 1 : 0)
  };

  const nextHistory: MicroDuelsRoundHistoryItem[] = [
    ...state.history,
    {
      roundNumber: state.roundNumber,
      minigame: state.currentMinigame,
      winnerSeat,
      summaryText
    }
  ];

  const hasMatchWinner = winnerSeat !== 'draw' && nextWins[winnerSeat] >= state.config.targetWins;

  if (hasMatchWinner) {
    const loserSeat = getOtherSeat(winnerSeat);
    const card = drawPenaltyCard(
      state.config.penaltyTone,
      state.usedPenaltyIds,
      now ^ state.seedNonce
    );
    return {
      state: {
        ...state,
        wins: nextWins,
        history: nextHistory,
        lastRoundWinner: winnerSeat,
        lastRoundSummary: summaryText,
        stage: 'penalty',
        matchWinner: winnerSeat,
        penaltyLoser: loserSeat,
        penaltyCard: card,
        penaltyRerollsLeft: 2,
        usedPenaltyIds: [...state.usedPenaltyIds, card.id]
      },
      toast: {
        level: 'success',
        message: `${state.seats[winnerSeat].name} 赢得本场对决，请 ${state.seats[loserSeat].name} 兑现夸夸 / 小惩罚卡`
      }
    };
  }

  return {
    state: {
      ...state,
      wins: nextWins,
      history: nextHistory,
      lastRoundWinner: winnerSeat,
      lastRoundSummary: summaryText,
      stage: 'round-result'
    },
    toast: {
      level: winnerSeat === 'draw' ? 'info' : 'success',
      message:
        winnerSeat === 'draw'
          ? `第 ${state.roundNumber} 小局平局`
          : `${state.seats[winnerSeat].name} 拿下第 ${state.roundNumber} 小局`
    }
  };
}

function initRoundPayload(
  minigame: MicroDuelMiniGame,
  roundNumber: number,
  now: number,
  seedNonce: number
): Pick<MicroDuelsState, 'heartbeat' | 'reaction' | 'territory' | 'puck' | 'stare'> {
  const starter: MicroDuelsSeatId = roundNumber % 2 === 1 ? 'bottom' : 'top';
  if (minigame === 'heartbeat') {
    return {
      heartbeat: {
        targetMs: 5200,
        hideAfterMs: 2000,
        submissions: { top: null, bottom: null }
      },
      reaction: null,
      territory: null,
      puck: null,
      stare: null
    };
  }
  if (minigame === 'reaction') {
    const rng = createRng(now ^ seedNonce ^ (roundNumber * 7919));
    const delayMs = 1800 + Math.floor(rng() * 2800);
    return {
      heartbeat: null,
      reaction: {
        delayMs,
        startedAt: now,
        goAt: now + delayMs,
        submissions: { top: null, bottom: null }
      },
      territory: null,
      puck: null,
      stare: null
    };
  }
  if (minigame === 'territory') {
    return {
      heartbeat: null,
      reaction: null,
      territory: {
        cells: Array<MicroDuelsSeatId | null>(16).fill(null),
        activeTurn: starter,
        scores: { top: 0, bottom: 0 },
        lines: { top: 0, bottom: 0 }
      },
      puck: null,
      stare: null
    };
  }
  if (minigame === 'stare') {
    return {
      heartbeat: null,
      reaction: null,
      territory: null,
      puck: null,
      stare: {
        startedAt: now,
        teasePrompts: STARE_TEASE_PROMPTS
      }
    };
  }
  return {
    heartbeat: null,
    reaction: null,
    territory: null,
    stare: null,
    puck: {
      ballX: 50,
      ballY: 70,
      scores: { top: 0, bottom: 0 },
      targetGoals: 2,
      activeTurn: starter,
      shotsTaken: 0,
      maxShots: 8,
      lastTrail: [{ x: 50, y: 70 }],
      lastShotBy: null,
      lastScoredBy: null
    }
  };
}

export const microDuelsMeta: GameMeta = {
  id: 'micro-duels',
  name: '桌面微操合集',
  category: 'warmup',
  tagline: '30 秒一局三局两胜：心跳 5.20s、木灯抢点、领地连线与桌面冰球',
  description:
    '专为双人面对面与线上连麦设计的轻快微操对战合集：三局两胜轮换 4 款极简桌面小游戏，胜负揭晓后输家抽取专属「夸夸卡 / 小惩罚卡」现场兑现',
  minPlayers: 1,
  maxPlayers: 2,
  estimatedMinutes: '3-6 分钟',
  tags: ['双人微操', '三局两胜', '夸夸惩罚'],
  aiPowered: false,
  status: 'ready'
};

export const microDuelsConfigFields: GameConfigField[] = [
  {
    key: 'playMode',
    label: '游玩方式',
    description: '自动模式：1 人入房自动开启单机上下分屏，2 人入房自动开启双机联机同步',
    type: 'select',
    options: [
      { label: '自动识别（推荐）', value: 'auto' },
      { label: '单机上下分屏', value: 'split' },
      { label: '双机线上同步', value: 'online' }
    ]
  },
  {
    key: 'targetWins',
    label: '制胜局数',
    description: '2 胜为经典三局两胜，3 胜为五局三胜',
    type: 'number',
    min: 1,
    max: 3,
    step: 1
  },
  {
    key: 'modePool',
    label: '小游戏池',
    description: '默认随机轮换全部 4 款微操，也可指定单一项连战',
    type: 'select',
    options: [
      { label: '全部 5 款随机轮换', value: 'all' },
      { label: '仅玩「心跳 5.20 秒」', value: 'heartbeat' },
      { label: '仅玩「木灯反应对决」', value: 'reaction' },
      { label: '仅玩「暖木领地抢点」', value: 'territory' },
      { label: '仅玩「桌面木质冰球」', value: 'puck' },
      { label: '仅玩「近距离凝视挑战」', value: 'stare' }
    ]
  },
  {
    key: 'penaltyTone',
    label: '输家卡片风格',
    description: '设置对局结束后输家抽取的夸夸卡 / 挑逗惩罚卡口味',
    type: 'select',
    options: [
      { label: '甜宠 + 搞怪混合', value: 'mixed' },
      { label: '纯甜心动夸夸', value: 'sweet' },
      { label: '爆笑轻度整活', value: 'funny' },
      { label: '暧昧挑逗（心跳拉扯）', value: 'flirt' },
      { label: '深夜亲密（高能加码）', value: 'intimate' }
    ]
  }
];

export const microDuelsModule: GameModule<
  MicroDuelsConfig,
  MicroDuelsState,
  MicroDuelsClientState,
  MicroDuelsAction
> = {
  meta: microDuelsMeta,
  configSchema: microDuelsConfigSchema,
  defaultConfig: {
    playMode: 'auto',
    targetWins: 2,
    modePool: 'all',
    penaltyTone: 'mixed'
  },
  configFields: microDuelsConfigFields,

  createInitialState({ players, config, now }) {
    const parsed = microDuelsConfigSchema.parse(config);
    const playMode = resolvePlayMode(parsed.playMode, players);
    const seats = buildSeats(players, playMode);
    const firstMinigame = pickMinigame(parsed.modePool, 1, now);

    return {
      config: parsed,
      playMode,
      stage: 'ready',
      matchNumber: 1,
      roundNumber: 1,
      currentMinigame: firstMinigame,
      seats,
      wins: { top: 0, bottom: 0 },
      heartbeat: null,
      reaction: null,
      territory: null,
      puck: null,
      stare: null,
      lastRoundWinner: null,
      lastRoundSummary: '',
      history: [],
      matchWinner: null,
      penaltyLoser: null,
      penaltyCard: null,
      penaltyRerollsLeft: 2,
      usedPenaltyIds: [],
      seedNonce: now
    };
  },

  reduce(state, action, context) {
    if (!isParticipant(state, context.playerId, context.isAdmin)) {
      return {
        state,
        toast: { level: 'warn', message: '只有本局参与者才能操作对局' }
      };
    }

    switch (action.type) {
      case 'switch-minigame': {
        if (state.stage !== 'ready') return { state };
        const requested = action.payload?.minigame;
        let nextGame: MicroDuelMiniGame;
        if (requested && ALL_MINIGAMES.includes(requested)) {
          nextGame = requested;
        } else {
          const curIdx = ALL_MINIGAMES.indexOf(state.currentMinigame);
          nextGame = ALL_MINIGAMES[(curIdx + 1) % ALL_MINIGAMES.length]!;
        }
        return {
          state: {
            ...state,
            currentMinigame: nextGame
          }
        };
      }

      case 'start-round': {
        if (state.stage !== 'ready') return { state };
        const roundData = initRoundPayload(
          state.currentMinigame,
          state.roundNumber,
          context.now,
          state.seedNonce
        );
        return {
          state: {
            ...state,
            stage: 'playing',
            ...roundData,
            lastRoundWinner: null,
            lastRoundSummary: ''
          }
        };
      }

      case 'submit-heartbeat': {
        if (
          state.stage !== 'playing' ||
          state.currentMinigame !== 'heartbeat' ||
          !state.heartbeat
        ) {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        const rawMs = Number(action.payload?.elapsedMs);
        if (!seat || !Number.isFinite(rawMs)) {
          return { state };
        }
        if (state.heartbeat.submissions[seat] !== null) {
          return { state };
        }
        const elapsedMs = Math.max(100, Math.min(20000, Math.round(rawMs)));
        const nextSubmissions: Record<MicroDuelsSeatId, number | null> = {
          ...state.heartbeat.submissions,
          [seat]: elapsedMs
        };

        const updatedState: MicroDuelsState = {
          ...state,
          heartbeat: {
            ...state.heartbeat,
            submissions: nextSubmissions
          }
        };

        if (nextSubmissions.top !== null && nextSubmissions.bottom !== null) {
          const diffTop = Math.abs(nextSubmissions.top - state.heartbeat.targetMs);
          const diffBottom = Math.abs(nextSubmissions.bottom - state.heartbeat.targetMs);
          const winner: MicroDuelsSeatId | 'draw' =
            diffTop === diffBottom ? 'draw' : diffTop < diffBottom ? 'top' : 'bottom';
          const summaryText = `${state.seats.bottom.name} ${(nextSubmissions.bottom / 1000).toFixed(2)}s vs ${state.seats.top.name} ${(nextSubmissions.top / 1000).toFixed(2)}s（目标 5.20s）`;
          return finalizeRound(updatedState, winner, summaryText, context.now);
        }

        return { state: updatedState };
      }

      case 'submit-reaction': {
        if (state.stage !== 'playing' || state.currentMinigame !== 'reaction' || !state.reaction) {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        if (!seat || state.reaction.submissions[seat] !== null) {
          return { state };
        }
        const foul = Boolean(action.payload?.foul);
        const rawMs = Number(action.payload?.reactionMs ?? 0);
        if (!foul && !Number.isFinite(rawMs)) {
          return { state };
        }
        const reactionMs = foul ? -1 : Math.max(1, Math.min(10000, Math.round(rawMs)));

        const nextSubmissions: Record<MicroDuelsSeatId, ReactionSubmission | null> = {
          ...state.reaction.submissions,
          [seat]: { reactionMs, foul }
        };
        const updatedState: MicroDuelsState = {
          ...state,
          reaction: {
            ...state.reaction,
            submissions: nextSubmissions
          }
        };

        if (foul) {
          const winner = getOtherSeat(seat);
          const summaryText = `${state.seats[seat].name} 提前抢跑犯规，${state.seats[winner].name} 直接胜出`;
          return finalizeRound(updatedState, winner, summaryText, context.now);
        }

        if (nextSubmissions.top !== null && nextSubmissions.bottom !== null) {
          const tMs = nextSubmissions.top.reactionMs;
          const bMs = nextSubmissions.bottom.reactionMs;
          const winner: MicroDuelsSeatId | 'draw' =
            tMs === bMs ? 'draw' : tMs < bMs ? 'top' : 'bottom';
          const summaryText = `${state.seats.bottom.name} ${bMs}ms vs ${state.seats.top.name} ${tMs}ms`;
          return finalizeRound(updatedState, winner, summaryText, context.now);
        }

        return { state: updatedState };
      }

      case 'claim-cell': {
        if (
          state.stage !== 'playing' ||
          state.currentMinigame !== 'territory' ||
          !state.territory
        ) {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        const index = Number(action.payload?.index);
        if (
          !seat ||
          seat !== state.territory.activeTurn ||
          !Number.isInteger(index) ||
          index < 0 ||
          index >= 16 ||
          state.territory.cells[index] !== null
        ) {
          return { state };
        }

        const nextCells = [...state.territory.cells];
        nextCells[index] = seat;
        const { scores, lines } = computeTerritoryStats(nextCells);
        const nextTerritory: TerritoryRoundData = {
          cells: nextCells,
          activeTurn: getOtherSeat(seat),
          scores,
          lines
        };

        const updatedState: MicroDuelsState = {
          ...state,
          territory: nextTerritory
        };

        const isFull = nextCells.every((c) => c !== null);
        if (isFull) {
          const winner: MicroDuelsSeatId | 'draw' =
            scores.top === scores.bottom ? 'draw' : scores.top > scores.bottom ? 'top' : 'bottom';
          const summaryText = `${state.seats.bottom.name} ${scores.bottom} 分（${lines.bottom} 连线）vs ${state.seats.top.name} ${scores.top} 分（${lines.top} 连线）`;
          return finalizeRound(updatedState, winner, summaryText, context.now);
        }

        return { state: updatedState };
      }

      case 'flick-puck': {
        if (state.stage !== 'playing' || state.currentMinigame !== 'puck' || !state.puck) {
          return { state };
        }
        const seat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        if (!seat || seat !== state.puck.activeTurn) {
          return { state, toast: { level: 'warn', message: '当前轮到对方弹射冰球' } };
        }
        const angleDeg = Number(action.payload?.angleDeg ?? (seat === 'bottom' ? -90 : 90));
        const power = Number(action.payload?.power ?? 0.7);
        if (!Number.isFinite(angleDeg) || !Number.isFinite(power)) {
          return { state };
        }

        const sim = simulatePuckFlick(state.puck.ballX, state.puck.ballY, angleDeg, power);
        const nextScores: Record<MicroDuelsSeatId, number> = {
          top: state.puck.scores.top + (sim.scoredBy === 'top' ? 1 : 0),
          bottom: state.puck.scores.bottom + (sim.scoredBy === 'bottom' ? 1 : 0)
        };
        const nextShots = state.puck.shotsTaken + 1;
        const nextBallX = sim.scoredBy ? 50 : sim.endX;
        const nextBallY = sim.scoredBy ? 70 : sim.endY;

        const nextPuck: PuckRoundData = {
          ...state.puck,
          ballX: nextBallX,
          ballY: nextBallY,
          scores: nextScores,
          activeTurn: getOtherSeat(seat),
          shotsTaken: nextShots,
          lastTrail: sim.trail,
          lastShotBy: seat,
          lastScoredBy: sim.scoredBy
        };

        const updatedState: MicroDuelsState = {
          ...state,
          puck: nextPuck
        };

        if (
          nextScores.top >= state.puck.targetGoals ||
          nextScores.bottom >= state.puck.targetGoals
        ) {
          const winner: MicroDuelsSeatId =
            nextScores.top >= state.puck.targetGoals ? 'top' : 'bottom';
          const summaryText = `冰球比分 ${state.seats.bottom.name} ${nextScores.bottom} : ${nextScores.top} ${state.seats.top.name}`;
          return finalizeRound(updatedState, winner, summaryText, context.now);
        }

        if (nextShots >= state.puck.maxShots) {
          let winner: MicroDuelsSeatId | 'draw';
          if (nextScores.top !== nextScores.bottom) {
            winner = nextScores.top > nextScores.bottom ? 'top' : 'bottom';
          } else if (nextBallY === 70) {
            winner = 'draw';
          } else {
            // 更靠近对方球门者胜（y < 70 靠近 top 球门 -> bottom 占优）
            winner = nextBallY < 70 ? 'bottom' : 'top';
          }
          const summaryText = `回合耗尽，比分 ${state.seats.bottom.name} ${nextScores.bottom} : ${nextScores.top} ${state.seats.top.name}`;
          return finalizeRound(updatedState, winner, summaryText, context.now);
        }

        return {
          state: updatedState,
          toast: sim.scoredBy
            ? { level: 'success', message: `${state.seats[sim.scoredBy].name} 攻入一球` }
            : undefined
        };
      }

      case 'submit-stare-blink': {
        if (state.stage !== 'playing' || state.currentMinigame !== 'stare' || !state.stare) {
          return { state };
        }
        const loserSeat = resolveActionSeat(state, context.playerId, action.payload?.seat);
        if (!loserSeat) return { state };
        const winnerSeat = getOtherSeat(loserSeat);
        const rawElapsed = action.payload?.elapsedMs;
        const elapsedMs =
          typeof rawElapsed === 'number' && Number.isFinite(rawElapsed) && rawElapsed >= 0
            ? Math.round(rawElapsed)
            : Math.max(0, context.now - state.stare.startedAt);
        const secondsText = (elapsedMs / 1000).toFixed(1);
        const summaryText = `凝视坚持 ${secondsText}s 后 ${state.seats[loserSeat].name} 先破防，${state.seats[winnerSeat].name} 获胜`;
        return finalizeRound(state, winnerSeat, summaryText, context.now);
      }

      case 'resolve-local-round': {
        if (state.playMode !== 'split' || state.stage !== 'playing') {
          return { state };
        }
        const winner = action.payload?.winnerSeat;
        if (winner !== 'top' && winner !== 'bottom' && winner !== 'draw') {
          return { state };
        }
        const summaryText =
          (action.payload?.summaryText ?? '').trim().slice(0, 64) ||
          (winner === 'draw' ? '双方旗鼓相当，平局' : `${state.seats[winner].name} 赢得本小局`);
        return finalizeRound(state, winner, summaryText, context.now);
      }

      case 'next-round': {
        if (state.stage !== 'round-result') return { state };
        const nextRound = state.roundNumber + 1;
        const nextMinigame = pickMinigame(
          state.config.modePool,
          nextRound,
          state.seedNonce ^ context.now
        );
        return {
          state: {
            ...state,
            stage: 'ready',
            roundNumber: nextRound,
            currentMinigame: nextMinigame,
            heartbeat: null,
            reaction: null,
            territory: null,
            puck: null,
            stare: null
          }
        };
      }

      case 'draw-penalty': {
        if (state.stage !== 'penalty' || state.penaltyCard !== null) return { state };
        const card = drawPenaltyCard(
          state.config.penaltyTone,
          state.usedPenaltyIds,
          context.now ^ state.seedNonce
        );
        return {
          state: {
            ...state,
            penaltyCard: card,
            usedPenaltyIds: [...state.usedPenaltyIds, card.id]
          }
        };
      }

      case 'reroll-penalty': {
        if (state.stage !== 'penalty') return { state };
        if (state.penaltyRerollsLeft <= 0) {
          return { state, toast: { level: 'warn', message: '本局换卡次数已用完' } };
        }
        const card = drawPenaltyCard(
          state.config.penaltyTone,
          state.usedPenaltyIds,
          context.now ^ state.seedNonce ^ (state.penaltyRerollsLeft * 131)
        );
        return {
          state: {
            ...state,
            penaltyCard: card,
            penaltyRerollsLeft: state.penaltyRerollsLeft - 1,
            usedPenaltyIds: [...state.usedPenaltyIds, card.id]
          },
          toast: {
            level: 'info',
            message: `已换一张卡片，剩余 ${state.penaltyRerollsLeft - 1} 次换卡`
          }
        };
      }

      case 'complete-penalty': {
        if (state.stage !== 'penalty') return { state };
        return {
          state: {
            ...state,
            stage: 'finished'
          },
          ended: true,
          toast: { level: 'success', message: '本场微操对决圆满结束' }
        };
      }

      case 'rename-seat': {
        if (state.playMode !== 'split') {
          return { state, toast: { level: 'warn', message: '联机模式自动同步玩家昵称' } };
        }
        const seat = action.payload?.seat;
        const nextName = (action.payload?.name ?? '').trim().slice(0, 12);
        if ((seat !== 'top' && seat !== 'bottom') || !nextName) {
          return { state };
        }
        return {
          state: {
            ...state,
            seats: {
              ...state.seats,
              [seat]: {
                ...state.seats[seat],
                name: nextName
              }
            }
          }
        };
      }

      case 'next-match': {
        if (state.stage !== 'finished') return { state };
        const nextSeed = state.seedNonce + context.now;
        const nextGame = pickMinigame(state.config.modePool, 1, nextSeed);
        return {
          state: {
            ...state,
            stage: 'ready',
            matchNumber: state.matchNumber + 1,
            roundNumber: 1,
            currentMinigame: nextGame,
            wins: { top: 0, bottom: 0 },
            heartbeat: null,
            reaction: null,
            territory: null,
            puck: null,
            lastRoundWinner: null,
            lastRoundSummary: '',
            history: [],
            matchWinner: null,
            penaltyLoser: null,
            penaltyCard: null,
            penaltyRerollsLeft: 2,
            seedNonce: nextSeed
          },
          toast: { level: 'success', message: '已开启新一轮三局两胜对决' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    let viewerSeat: MicroDuelsSeatId | 'spectator' = 'spectator';
    if (state.seats.bottom.playerId === playerId) {
      viewerSeat = 'bottom';
    } else if (state.seats.top.playerId === playerId) {
      viewerSeat = 'top';
    }

    let clientHeartbeat: MicroDuelsClientHeartbeat | null = null;
    if (state.heartbeat) {
      const bothDone =
        state.heartbeat.submissions.top !== null && state.heartbeat.submissions.bottom !== null;
      const canSeeTop = bothDone || state.playMode === 'split' || viewerSeat === 'top';
      const canSeeBottom = bothDone || state.playMode === 'split' || viewerSeat === 'bottom';
      clientHeartbeat = {
        targetMs: state.heartbeat.targetMs,
        hideAfterMs: state.heartbeat.hideAfterMs,
        submitted: {
          top: state.heartbeat.submissions.top !== null,
          bottom: state.heartbeat.submissions.bottom !== null
        },
        revealedValues: {
          top: canSeeTop ? state.heartbeat.submissions.top : null,
          bottom: canSeeBottom ? state.heartbeat.submissions.bottom : null
        }
      };
    }

    let clientReaction: MicroDuelsClientReaction | null = null;
    if (state.reaction) {
      const bothDone =
        (state.reaction.submissions.top !== null && state.reaction.submissions.bottom !== null) ||
        state.stage !== 'playing';
      const canSeeTop = bothDone || state.playMode === 'split' || viewerSeat === 'top';
      const canSeeBottom = bothDone || state.playMode === 'split' || viewerSeat === 'bottom';
      clientReaction = {
        delayMs: state.reaction.delayMs,
        startedAt: state.reaction.startedAt,
        goAt: state.reaction.goAt,
        submitted: {
          top: state.reaction.submissions.top !== null,
          bottom: state.reaction.submissions.bottom !== null
        },
        revealed: {
          top: canSeeTop ? state.reaction.submissions.top : null,
          bottom: canSeeBottom ? state.reaction.submissions.bottom : null
        }
      };
    }

    return {
      kind: 'micro-duels',
      config: state.config,
      playMode: state.playMode,
      stage: state.stage,
      matchNumber: state.matchNumber,
      roundNumber: state.roundNumber,
      currentMinigame: state.currentMinigame,
      seats: state.seats,
      viewerSeat,
      wins: state.wins,
      heartbeat: clientHeartbeat,
      reaction: clientReaction,
      territory: state.territory,
      puck: state.puck,
      stare: state.stare,
      lastRoundWinner: state.lastRoundWinner,
      lastRoundSummary: state.lastRoundSummary,
      history: state.history,
      matchWinner: state.matchWinner,
      penaltyLoser: state.penaltyLoser,
      penaltyCard: state.penaltyCard,
      penaltyRerollsLeft: state.penaltyRerollsLeft
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    if (state.stage !== 'finished' || !state.matchWinner) {
      return null;
    }
    const winner = state.seats[state.matchWinner];
    const loserSeat = getOtherSeat(state.matchWinner);
    const loser = state.seats[loserSeat];

    return {
      winnerSummary: `${winner.name} ${state.wins[state.matchWinner]}:${state.wins[loserSeat]} 胜出`,
      topicSummary: `共 ${state.history.length} 小局 · 卡片「${state.penaltyCard?.title ?? '夸夸卡'}」`,
      result: {
        playMode: state.playMode,
        winnerName: winner.name,
        loserName: loser.name,
        winsTop: state.wins.top,
        winsBottom: state.wins.bottom,
        roundsPlayed: state.history.length,
        penaltyTitle: state.penaltyCard?.title ?? ''
      },
      players: players.map((p) => {
        const seatId: MicroDuelsSeatId | null =
          state.seats.bottom.playerId === p.id
            ? 'bottom'
            : state.seats.top.playerId === p.id
              ? 'top'
              : null;
        return {
          playerSeatId: p.id,
          roleLabel: seatId === 'bottom' ? '下方座位' : seatId === 'top' ? '上方座位' : '参与者',
          score: seatId ? state.wins[seatId] : 0,
          isWinner: seatId !== null ? seatId === state.matchWinner : null
        };
      })
    };
  }
};
