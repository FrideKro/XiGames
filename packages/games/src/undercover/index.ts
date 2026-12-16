import type { GameConfigField, GameMeta, GameModule } from '@xigames/shared';
import { z } from 'zod';

export const UNDERCOVER_THEME_PRESETS = [
  '婚恋夫妻',
  '酒局夜生活',
  '成年人话题',
  '熟人社交',
  '日常美食',
  '休闲饮品',
  '生活日常',
  '娱乐影音',
  '职场校园',
  '旅行出行'
] as const;

const UNDERCOVER_ANY_THEME_TOKENS = new Set([
  '任意',
  '任意类型',
  '任意主题',
  '不限',
  '不限类型',
  '不限主题',
  '全部',
  '全部类型',
  '全部主题',
  '随机',
  '随机主题'
]);

/** 将主题输入拆分为去重后的有效主题列表；空数组表示任意类型 */
export function parseUndercoverThemes(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const tokens = trimmed
    .split(/[、,，/|+;\s]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !UNDERCOVER_ANY_THEME_TOKENS.has(part));
  return Array.from(new Set(tokens));
}

export const UNDERCOVER_SPEAKING_CHALLENGES = [
  '四字描述',
  '只谈缺点',
  '上次经历',
  '伴侣视角',
  '只谈价格',
  '吐槽',
  '关键词不重复',
  '容易想歪的描述'
] as const;

export type UndercoverRevealMode = 'classic' | 'fog' | 'blind';

export type UndercoverRoleDisplay = UndercoverRole | 'lurker' | 'unknown';

export const HIDDEN_ELIMINATION_WINDOW_MS = 15_000;

export const undercoverConfigSchema = z.object({
  undercoverCount: z.number().int().min(1).max(3).default(1),
  blankCount: z.number().int().min(0).max(2).default(0),
  theme: z.string().trim().max(80).default(''),
  allowBlankGuess: z.boolean().default(true),
  speakingChallenge: z.boolean().default(true),
  revealMode: z.enum(['classic', 'fog', 'blind']).default('classic'),
  eliminatedGuessing: z.boolean().default(true)
});

export type UndercoverConfig = z.infer<typeof undercoverConfigSchema>;

type UndercoverRoleCounts = Pick<UndercoverConfig, 'undercoverCount' | 'blankCount'>;

/** 优先保留卧底，确保首轮投对后平民人数仍占优势，保留 4 人 1 卧底 1 白板玩法 */
export function resolveUndercoverRoleCounts(
  playerCount: number,
  config: UndercoverRoleCounts
): UndercoverRoleCounts {
  const maxSpecial = Math.max(0, Math.floor(playerCount / 2));
  const undercoverCount = Math.min(config.undercoverCount, maxSpecial);
  const blankCount = Math.min(config.blankCount, maxSpecial - undercoverCount);
  return { undercoverCount, blankCount };
}

export type UndercoverRole = 'civilian' | 'undercover' | 'blank';

export type UndercoverStage =
  'speaking' | 'voting' | 'elimination-window' | 'vote-result' | 'blank-guess' | 'finished';

export type UndercoverWinner = 'civilian' | 'undercover' | 'blank' | 'undercover_and_blank';

export type UndercoverWordOrigin = 'ai' | 'builtin' | 'ai-fallback';

export interface UndercoverInitSeed {
  civilianWord: string;
  undercoverWord: string;
  category: string;
  wordOrigin: UndercoverWordOrigin;
  eliminationWindowMs?: number;
}

export interface UndercoverEliminatedPrediction {
  remainingUndercoverId: string | null;
  nextEliminatedId: string | null;
  winnerFaction: 'civilian' | 'lurker' | null;
}

export interface UndercoverEliminatedGuessScore {
  playerId: string;
  totalScore: number;
  hits: {
    remainingUndercover: boolean;
    nextEliminatedCount: number;
    winnerFaction: boolean;
  };
  latestPrediction: UndercoverEliminatedPrediction | null;
}

export interface UndercoverRoundRecord {
  round: number;
  isPk: boolean;
  votes: Record<string, string>;
  tallies: Record<string, number>;
  eliminatedPlayerId: string | null;
  eliminatedRole: UndercoverRole | null;
  eliminatedDisplay?: UndercoverRoleDisplay | null;
  tiedPlayerIds: string[];
  blankGuess?: {
    playerId: string;
    guess: string;
    correct: boolean;
  };
}

export interface UndercoverServerState {
  stage: UndercoverStage;
  round: number;
  category: string;
  wordOrigin: UndercoverWordOrigin;
  civilianWord: string;
  undercoverWord: string;
  allowBlankGuess: boolean;
  revealMode: UndercoverRevealMode;
  eliminatedGuessing: boolean;
  eliminationWindowMs: number;
  eliminationWindowEndsAt: number | null;
  initialPlayerCount: number;
  rolesByPlayer: Record<string, { role: UndercoverRole; word: string | null }>;
  alivePlayerIds: string[];
  eliminatedPlayerIds: string[];
  speakerOrder: string[];
  currentSpeakerIndex: number;
  pkCandidates: string[] | null;
  currentVotes: Record<string, string>;
  pendingBlankPlayerId: string | null;
  pendingBlankSubmitted: boolean;
  eliminatedPredictions: Record<string, Record<number, UndercoverEliminatedPrediction>>;
  lastRoundResult: UndercoverRoundRecord | null;
  history: UndercoverRoundRecord[];
  winner: UndercoverWinner | null;
  winReason: string | null;
  startedAt: number;
  currentChallenge: string | null;
  challengeHistory: string[];
  delayedSpeakerIds: string[];
}

export interface UndercoverClientState {
  kind: 'undercover';
  stage: UndercoverStage;
  round: number;
  category: string;
  wordOrigin: UndercoverWordOrigin;
  allowBlankGuess: boolean;
  revealMode: UndercoverRevealMode;
  eliminatedGuessing: boolean;
  eliminationWindowEndsAt: number | null;
  myWord: string | null;
  isSelfAlive: boolean;
  isSelfBlankGuessing: boolean;
  myBlankGuessSubmitted: boolean;
  alivePlayerIds: string[];
  eliminatedPlayerIds: string[];
  eliminatedRoles: Record<string, UndercoverRole>;
  eliminatedDisplays: Record<string, UndercoverRoleDisplay>;
  speakerOrder: string[];
  currentSpeakerId: string | null;
  speakerTurn: string;
  pkCandidates: string[] | null;
  votedPlayerIds: string[];
  myVoteTargetId: string | null;
  pendingBlankPlayerId: string | null;
  lastRoundResult: UndercoverRoundRecord | null;
  history: UndercoverRoundRecord[];
  currentChallenge: string | null;
  canDelaySpeaker: boolean;
  canSubmitEliminatedGuess: boolean;
  eliminatedGuessTargetRound: number | null;
  myEliminatedPrediction: UndercoverEliminatedPrediction | null;
  revealedSummary?: {
    civilianWord: string;
    undercoverWord: string;
    rolesByPlayer: Record<string, { role: UndercoverRole; word: string | null }>;
    winner: UndercoverWinner;
    winReason: string;
    eliminatedGuessScores: UndercoverEliminatedGuessScore[];
  };
}

export type UndercoverAction =
  | { type: 'next-speaker' | 'delay-speaker'; payload?: { speakerTurn?: unknown } }
  | { type: 'set-speaking-challenge'; payload?: { enabled?: unknown } }
  | { type: 'change-speaking-challenge'; payload?: unknown }
  | { type: 'start-voting'; payload?: unknown }
  | { type: 'submit-vote'; payload?: { targetPlayerId?: unknown } }
  | { type: 'finalize-voting'; payload?: unknown }
  | { type: 'start-pk-voting'; payload?: unknown }
  | { type: 'next-round'; payload?: unknown }
  | { type: 'submit-blank-guess'; payload?: { guess?: unknown } }
  | { type: 'skip-blank-guess'; payload?: unknown }
  | {
      type: 'submit-eliminated-prediction';
      payload?: {
        remainingUndercoverId?: unknown;
        nextEliminatedId?: unknown;
        winnerFaction?: unknown;
      };
    }
  | {
      type: 'timeout-elimination-window';
      payload?: {
        startedAt?: unknown;
        round?: unknown;
        eliminatedCount?: unknown;
        deadline?: unknown;
      };
    };

const FALLBACK_WORD_PAIRS: UndercoverInitSeed[] = [
  { category: '婚恋夫妻', civilianWord: '私房钱', undercoverWord: '零花钱', wordOrigin: 'builtin' },
  { category: '酒局夜生活', civilianWord: '微醺', undercoverWord: '断片', wordOrigin: 'builtin' },
  { category: '成年人话题', civilianWord: '海王', undercoverWord: '绿茶', wordOrigin: 'builtin' },
  { category: '婚恋夫妻', civilianWord: '前任', undercoverWord: '初恋', wordOrigin: 'builtin' },
  { category: '日常美食', civilianWord: '火锅', undercoverWord: '麻辣烫', wordOrigin: 'builtin' },
  { category: '娱乐影音', civilianWord: '狼人杀', undercoverWord: '剧本杀', wordOrigin: 'builtin' }
];

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function speakerTurn(state: UndercoverServerState) {
  // 全员延后后队首和下标都可能与开局相同，延后次数仍能区分两次发言机会
  const progress = state.currentSpeakerIndex + (state.delayedSpeakerIds?.length ?? 0);
  return `${state.startedAt}:${state.round}:${progress}:${state.speakerOrder[state.currentSpeakerIndex]}`;
}

function drawChallenge(enabled: boolean, history: string[] = []) {
  // 留两个以上候选，避免洗完一轮后固定顺序循环
  const recent = history.slice(-6);
  if (!enabled) return { currentChallenge: null, challengeHistory: recent };
  const pool = UNDERCOVER_SPEAKING_CHALLENGES.filter((card) => !recent.includes(card));
  const currentChallenge = pool[Math.floor(Math.random() * pool.length)]!;
  return { currentChallenge, challengeHistory: [...recent, currentChallenge].slice(-6) };
}

function canDelay(state: UndercoverServerState, playerId: string) {
  return (
    state.stage === 'speaking' &&
    state.round === 1 &&
    state.speakerOrder[state.currentSpeakerIndex] === playerId &&
    state.currentSpeakerIndex < state.speakerOrder.length - 1 &&
    !state.delayedSpeakerIds?.includes(playerId)
  );
}

function parseSeed(seed: unknown): UndercoverInitSeed | null {
  if (!seed || typeof seed !== 'object') return null;
  const s = seed as Partial<UndercoverInitSeed>;
  if (
    typeof s.civilianWord === 'string' &&
    s.civilianWord.trim() &&
    typeof s.undercoverWord === 'string' &&
    s.undercoverWord.trim() &&
    typeof s.category === 'string'
  ) {
    return {
      civilianWord: s.civilianWord.trim(),
      undercoverWord: s.undercoverWord.trim(),
      category: s.category.trim() || '聚会精选',
      wordOrigin:
        s.wordOrigin === 'ai' || s.wordOrigin === 'ai-fallback' || s.wordOrigin === 'builtin'
          ? s.wordOrigin
          : 'builtin'
    };
  }
  return null;
}

function evaluateWinner(
  state: UndercoverServerState
): { winner: UndercoverWinner; winReason: string } | null {
  let civilianCount = 0;
  let undercoverCount = 0;
  let blankCount = 0;

  for (const pid of state.alivePlayerIds) {
    const role = state.rolesByPlayer[pid]?.role;
    if (role === 'civilian') civilianCount += 1;
    else if (role === 'undercover') undercoverCount += 1;
    else if (role === 'blank') blankCount += 1;
  }

  const evilCount = undercoverCount + blankCount;
  if (evilCount === 0) {
    return {
      winner: 'civilian',
      winReason: '所有卧底与白板已全部出局，平民阵营获胜！'
    };
  }

  const survivalThreshold = state.initialPlayerCount >= 6 ? 3 : 2;
  if (state.alivePlayerIds.length <= survivalThreshold || evilCount >= civilianCount) {
    const winner: UndercoverWinner =
      undercoverCount > 0 && blankCount > 0
        ? 'undercover_and_blank'
        : undercoverCount > 0
          ? 'undercover'
          : 'blank';

    const label =
      winner === 'undercover_and_blank' ? '卧底与白板' : winner === 'undercover' ? '卧底' : '白板';

    return {
      winner,
      winReason: `场上仅剩 ${state.alivePlayerIds.length} 人且潜伏者成功存活，${label}阵营获胜！`
    };
  }

  return null;
}

function resolveRoleDisplay(
  role: UndercoverRole | null,
  revealMode: UndercoverRevealMode,
  finished: boolean
): UndercoverRoleDisplay | null {
  if (!role) return null;
  if (finished || revealMode === 'classic') return role;
  if (revealMode === 'fog') return role === 'civilian' ? 'civilian' : 'lurker';
  return 'unknown';
}

function sanitizeRoundRecord(
  record: UndercoverRoundRecord,
  revealMode: UndercoverRevealMode,
  finished: boolean
): UndercoverRoundRecord {
  if (finished || revealMode === 'classic') {
    return {
      ...record,
      eliminatedDisplay: record.eliminatedRole
    };
  }
  return {
    round: record.round,
    isPk: record.isPk,
    votes: record.votes,
    tallies: record.tallies,
    eliminatedPlayerId: record.eliminatedPlayerId,
    eliminatedRole: null,
    eliminatedDisplay: resolveRoleDisplay(record.eliminatedRole, revealMode, false),
    tiedPlayerIds: record.tiedPlayerIds
  };
}

function getEliminatedGuessTargetRound(
  state: UndercoverServerState,
  playerId: string
): number | null {
  if ((state.eliminatedGuessing ?? true) === false) return null;
  if (!state.eliminatedPlayerIds.includes(playerId)) return null;
  if (state.stage === 'speaking') return state.round;
  if (state.stage === 'vote-result' && !(state.pkCandidates && state.pkCandidates.length >= 2)) {
    return state.round + 1;
  }
  return null;
}

function getEffectiveEliminatedPrediction(
  state: UndercoverServerState,
  playerId: string,
  targetRound: number
): UndercoverEliminatedPrediction {
  const byRound = state.eliminatedPredictions?.[playerId];
  const current = byRound?.[targetRound];
  if (current) {
    return {
      remainingUndercoverId:
        current.remainingUndercoverId &&
        state.alivePlayerIds.includes(current.remainingUndercoverId)
          ? current.remainingUndercoverId
          : null,
      nextEliminatedId:
        current.nextEliminatedId && state.alivePlayerIds.includes(current.nextEliminatedId)
          ? current.nextEliminatedId
          : null,
      winnerFaction: current.winnerFaction
    };
  }
  if (!byRound) {
    return { remainingUndercoverId: null, nextEliminatedId: null, winnerFaction: null };
  }
  const prevRounds = Object.keys(byRound)
    .map((r) => Number(r))
    .filter((r) => Number.isFinite(r) && r < targetRound)
    .sort((a, b) => b - a);
  const latestPrev = prevRounds.length > 0 ? byRound[prevRounds[0]!] : undefined;
  if (!latestPrev) {
    return { remainingUndercoverId: null, nextEliminatedId: null, winnerFaction: null };
  }
  return {
    remainingUndercoverId:
      latestPrev.remainingUndercoverId &&
      state.alivePlayerIds.includes(latestPrev.remainingUndercoverId)
        ? latestPrev.remainingUndercoverId
        : null,
    nextEliminatedId: null,
    winnerFaction: latestPrev.winnerFaction
  };
}

function computeEliminatedGuessScores(
  state: UndercoverServerState
): UndercoverEliminatedGuessScore[] {
  if (state.stage !== 'finished' || !state.winner) return [];
  const actualWinnerFaction: 'civilian' | 'lurker' =
    state.winner === 'civilian' ? 'civilian' : 'lurker';

  const eliminatedByRound = new Map<number, string>();
  for (const rec of state.history) {
    if (rec.eliminatedPlayerId) {
      eliminatedByRound.set(rec.round, rec.eliminatedPlayerId);
    }
  }

  const scores: UndercoverEliminatedGuessScore[] = [];
  for (const [playerId, byRound] of Object.entries(state.eliminatedPredictions ?? {})) {
    const rounds = Object.keys(byRound)
      .map((r) => Number(r))
      .filter((r) => Number.isFinite(r))
      .sort((a, b) => a - b);
    if (rounds.length === 0) continue;

    let hasAnySelection = false;
    let nextEliminatedCount = 0;
    for (const r of rounds) {
      const pred = byRound[r];
      if (!pred) continue;
      if (pred.remainingUndercoverId || pred.nextEliminatedId || pred.winnerFaction) {
        hasAnySelection = true;
      }
      if (pred.nextEliminatedId && eliminatedByRound.get(r) === pred.nextEliminatedId) {
        nextEliminatedCount += 1;
      }
    }
    if (!hasAnySelection) continue;

    const latestPrediction = byRound[rounds[rounds.length - 1]!] ?? null;
    const predictedRole = latestPrediction?.remainingUndercoverId
      ? state.rolesByPlayer[latestPrediction.remainingUndercoverId]?.role
      : undefined;
    const remainingUndercover = predictedRole === 'undercover' || predictedRole === 'blank';
    const winnerFaction = latestPrediction?.winnerFaction === actualWinnerFaction;

    const totalScore =
      nextEliminatedCount * 2 + (remainingUndercover ? 2 : 0) + (winnerFaction ? 2 : 0);

    scores.push({
      playerId,
      totalScore,
      hits: {
        remainingUndercover,
        nextEliminatedCount,
        winnerFaction
      },
      latestPrediction
    });
  }

  return scores.sort((a, b) => b.totalScore - a.totalScore);
}

function resolveVotingRound(
  state: UndercoverServerState,
  now: number
): {
  nextState: UndercoverServerState;
  ended: boolean;
  toast: { level: 'info' | 'warn' | 'error' | 'success'; message: string };
} {
  const isPk = Boolean(state.pkCandidates && state.pkCandidates.length >= 2);
  const candidatePool = isPk ? state.pkCandidates! : state.alivePlayerIds;

  const tallies: Record<string, number> = {};
  for (const cid of candidatePool) {
    tallies[cid] = 0;
  }

  for (const [voterId, targetId] of Object.entries(state.currentVotes)) {
    if (!state.alivePlayerIds.includes(voterId)) continue;
    if (!candidatePool.includes(targetId) || targetId === voterId) continue;
    tallies[targetId] = (tallies[targetId] ?? 0) + 1;
  }

  let maxVotes = 0;
  for (const count of Object.values(tallies)) {
    if (count > maxVotes) maxVotes = count;
  }

  const tiedIds =
    maxVotes > 0
      ? Object.entries(tallies)
          .filter(([, count]) => count === maxVotes)
          .map(([id]) => id)
      : [];

  if (tiedIds.length !== 1) {
    const record: UndercoverRoundRecord = {
      round: state.round,
      isPk,
      votes: { ...state.currentVotes },
      tallies,
      eliminatedPlayerId: null,
      eliminatedRole: null,
      tiedPlayerIds: tiedIds
    };

    if (!isPk && tiedIds.length >= 2) {
      return {
        nextState: {
          ...state,
          stage: 'vote-result',
          pkCandidates: tiedIds,
          currentVotes: {},
          lastRoundResult: record,
          history: [...state.history, record]
        },
        ended: false,
        toast: {
          level: 'warn',
          message: `第 ${state.round} 轮出现 ${tiedIds.length} 人平票，请房主开启平票 PK 投票`
        }
      };
    }

    return {
      nextState: {
        ...state,
        stage: 'vote-result',
        pkCandidates: null,
        currentVotes: {},
        lastRoundResult: record,
        history: [...state.history, record]
      },
      ended: false,
      toast: {
        level: 'info',
        message: '本轮无人出局，可进入下一轮发言'
      }
    };
  }

  const eliminatedId = tiedIds[0]!;
  const eliminatedRole = state.rolesByPlayer[eliminatedId]?.role ?? 'civilian';
  const nextAlive = state.alivePlayerIds.filter((id) => id !== eliminatedId);
  const nextEliminated = [...state.eliminatedPlayerIds, eliminatedId];

  const record: UndercoverRoundRecord = {
    round: state.round,
    isPk,
    votes: { ...state.currentVotes },
    tallies,
    eliminatedPlayerId: eliminatedId,
    eliminatedRole,
    tiedPlayerIds: []
  };

  let nextState: UndercoverServerState = {
    ...state,
    alivePlayerIds: nextAlive,
    eliminatedPlayerIds: nextEliminated,
    pkCandidates: null,
    currentVotes: {},
    lastRoundResult: record,
    history: [...state.history, record]
  };

  const revealMode = state.revealMode ?? 'classic';
  const windowMs = state.eliminationWindowMs ?? HIDDEN_ELIMINATION_WINDOW_MS;
  const hasBlankInMatch = Object.values(state.rolesByPlayer).some((r) => r.role === 'blank');

  if (revealMode !== 'classic' && state.allowBlankGuess && hasBlankInMatch) {
    nextState = {
      ...nextState,
      stage: 'elimination-window',
      eliminationWindowEndsAt: now + windowMs,
      pendingBlankPlayerId: eliminatedRole === 'blank' ? eliminatedId : null,
      pendingBlankSubmitted: false
    };
    return {
      nextState,
      ended: false,
      toast: {
        level: 'info',
        message: '本轮投票已统计，正在确认出局结果'
      }
    };
  }

  if (eliminatedRole === 'blank' && state.allowBlankGuess) {
    nextState = {
      ...nextState,
      stage: 'blank-guess',
      pendingBlankPlayerId: eliminatedId,
      pendingBlankSubmitted: false
    };
    return {
      nextState,
      ended: false,
      toast: {
        level: 'warn',
        message: '白板被投出！触发白板猜平民词翻盘机会'
      }
    };
  }

  const outcome = evaluateWinner(nextState);
  if (outcome) {
    nextState = {
      ...nextState,
      stage: 'finished',
      winner: outcome.winner,
      winReason: outcome.winReason
    };
    return {
      nextState,
      ended: true,
      toast: { level: 'success', message: outcome.winReason }
    };
  }

  return {
    nextState: {
      ...nextState,
      stage: 'vote-result'
    },
    ended: false,
    toast: { level: 'info', message: '投票已结算，可进入下一轮发言' }
  };
}

export const undercoverMeta: GameMeta = {
  id: 'undercover',
  name: '谁是卧底',
  category: 'reasoning',
  tagline: '平民与卧底隐藏身份，轮流描述手中词卡互相试探，投票揪出潜伏者',
  description:
    '平民拿到相同词语，卧底拿到相似词，白板无词全靠现场编。支持 AI 实时出词与本地词库兜底、长按防窥、同步投票、平票 PK 与白板猜词翻盘',
  minPlayers: 3,
  maxPlayers: 12,
  estimatedMinutes: '10-15 分钟',
  tags: ['推理博弈', '身份隐藏', '防偷看'],
  aiPowered: true,
  status: 'ready'
};

export const undercoverConfigFields: GameConfigField[] = [
  {
    key: 'undercoverCount',
    label: '卧底人数',
    description: '4-6 人局建议设为 1 人',
    type: 'number',
    min: 1,
    max: 3,
    step: 1
  },
  {
    key: 'blankCount',
    label: '白板人数',
    description: '白板没有词，靠听描述现编（6 人局推荐 1 个）',
    type: 'number',
    min: 0,
    max: 2,
    step: 1
  },
  {
    key: 'allowBlankGuess',
    label: '允许白板猜词翻盘',
    description: '白板出局时若猜中平民词可直接逆转获胜',
    type: 'boolean'
  },
  {
    key: 'speakingChallenge',
    label: '开启发言挑战卡',
    description: '每轮发言全桌使用同一张挑战卡，可在现场自行遵守',
    type: 'boolean'
  },
  {
    key: 'revealMode',
    label: '出局身份公开方式',
    description: '经典公开具体角色；迷雾仅公开平民或潜伏阵营；全盲不公开身份直到终局揭晓',
    type: 'select',
    options: [
      { value: 'classic', label: '经典 · 公开角色' },
      { value: 'fog', label: '迷雾 · 仅公开阵营' },
      { value: 'blind', label: '全盲 · 终局统一揭晓' }
    ]
  },
  {
    key: 'eliminatedGuessing',
    label: '出局观战竞猜',
    description: '已出局玩家可在下轮投票前私下预测卧底、下位出局者和赢家，终局单列趣味榜',
    type: 'boolean'
  },
  {
    key: 'theme',
    label: '词库主题偏好',
    description: '留空为任意类型随机出词；可点选多个内置主题或输入自定义主题（逗号/顿号/空格分隔）',
    type: 'text',
    placeholder: '例如：婚恋夫妻、酒局夜生活、成年人话题',
    maxLength: 80
  }
];

export const undercoverModule: GameModule<
  UndercoverConfig,
  UndercoverServerState,
  UndercoverClientState,
  UndercoverAction
> = {
  meta: undercoverMeta,
  configSchema: undercoverConfigSchema,
  defaultConfig: undercoverConfigSchema.parse({}),
  configFields: undercoverConfigFields,

  createInitialState({ players, config, now, seed }) {
    const history = (seed as { recentChallenges?: unknown } | null)?.recentChallenges;
    const recent = Array.isArray(history)
      ? history.filter((item): item is string => typeof item === 'string')
      : [];
    const chosenSeed =
      parseSeed(seed) ??
      FALLBACK_WORD_PAIRS[Math.floor(Math.random() * FALLBACK_WORD_PAIRS.length)] ??
      FALLBACK_WORD_PAIRS[0]!;

    const shuffledIds = shuffle(players.map((p) => p.id));

    const { undercoverCount: undercoverNum, blankCount: blankNum } = resolveUndercoverRoleCounts(
      players.length,
      config
    );

    const rolesByPlayer: UndercoverServerState['rolesByPlayer'] = {};
    shuffledIds.forEach((playerId, idx) => {
      if (idx < undercoverNum) {
        rolesByPlayer[playerId] = { role: 'undercover', word: chosenSeed.undercoverWord };
      } else if (idx < undercoverNum + blankNum) {
        rolesByPlayer[playerId] = { role: 'blank', word: null };
      } else {
        rolesByPlayer[playerId] = { role: 'civilian', word: chosenSeed.civilianWord };
      }
    });

    const alivePlayerIds = players.map((p) => p.id);

    const rawWindowMs = (seed as { eliminationWindowMs?: unknown } | null)?.eliminationWindowMs;
    const eliminationWindowMs =
      typeof rawWindowMs === 'number' && Number.isFinite(rawWindowMs)
        ? Math.min(60_000, Math.max(50, Math.floor(rawWindowMs)))
        : HIDDEN_ELIMINATION_WINDOW_MS;

    return {
      stage: 'speaking',
      round: 1,
      category: chosenSeed.category,
      wordOrigin: chosenSeed.wordOrigin,
      civilianWord: chosenSeed.civilianWord,
      undercoverWord: chosenSeed.undercoverWord,
      allowBlankGuess: config.allowBlankGuess,
      revealMode: config.revealMode,
      eliminatedGuessing: config.eliminatedGuessing,
      eliminationWindowMs,
      eliminationWindowEndsAt: null,
      initialPlayerCount: players.length,
      rolesByPlayer,
      alivePlayerIds,
      eliminatedPlayerIds: [],
      speakerOrder: shuffle(alivePlayerIds),
      currentSpeakerIndex: 0,
      pkCandidates: null,
      currentVotes: {},
      pendingBlankPlayerId: null,
      pendingBlankSubmitted: false,
      eliminatedPredictions: {},
      lastRoundResult: null,
      history: [],
      winner: null,
      winReason: null,
      startedAt: now,
      ...drawChallenge(config.speakingChallenge, recent),
      delayedSpeakerIds: []
    };
  },

  reduce(state, action, context) {
    if (state.stage === 'finished') {
      return { state };
    }

    if (
      (action.type === 'next-speaker' || action.type === 'delay-speaker') &&
      action.payload?.speakerTurn !== undefined &&
      action.payload.speakerTurn !== speakerTurn(state)
    ) {
      return { state, toast: { level: 'info', message: '发言顺序已更新，请确认当前发言人' } };
    }

    switch (action.type) {
      case 'next-speaker': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可切换发言人' } };
        }
        if (state.stage !== 'speaking') {
          return { state };
        }
        // 旧客户端无发言标识，延后改变了队列后无法区分迟到的推进和新的推进
        if (
          state.round === 1 &&
          state.delayedSpeakerIds?.length &&
          action.payload?.speakerTurn === undefined
        ) {
          return {
            state,
            toast: { level: 'info', message: '有人延后发言，请房主刷新页面后再推进' }
          };
        }
        const nextIndex = state.currentSpeakerIndex + 1;
        if (nextIndex >= state.speakerOrder.length) {
          return { state, toast: { level: 'info', message: '本轮发言顺序已结束，可发起投票' } };
        }
        return { state: { ...state, currentSpeakerIndex: nextIndex } };
      }

      case 'delay-speaker': {
        if (!canDelay(state, context.playerId)) return { state };
        return {
          state: {
            ...state,
            speakerOrder: [
              ...state.speakerOrder.slice(0, state.currentSpeakerIndex),
              ...state.speakerOrder.slice(state.currentSpeakerIndex + 1),
              context.playerId
            ],
            delayedSpeakerIds: [...(state.delayedSpeakerIds ?? []), context.playerId]
          },
          toast: { level: 'info', message: '已移至本轮发言队尾' }
        };
      }

      case 'set-speaking-challenge':
      case 'change-speaking-challenge': {
        if (!context.isAdmin || state.stage !== 'speaking') return { state };
        const enabled = action.type === 'set-speaking-challenge' ? action.payload?.enabled : true;
        if (
          typeof enabled !== 'boolean' ||
          (action.type === 'set-speaking-challenge'
            ? enabled === Boolean(state.currentChallenge)
            : !state.currentChallenge)
        )
          return { state };
        return { state: { ...state, ...drawChallenge(enabled, state.challengeHistory) } };
      }

      case 'start-voting': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可发起投票' } };
        }
        if (state.stage !== 'speaking') {
          return { state };
        }
        return {
          state: {
            ...state,
            stage: 'voting',
            pkCandidates: null,
            currentVotes: {}
          },
          toast: { level: 'info', message: `第 ${state.round} 轮投票开始，请大家在手机上指认` }
        };
      }

      case 'submit-vote': {
        if (state.stage !== 'voting') {
          return { state, toast: { level: 'warn', message: '当前不在投票阶段' } };
        }
        if (!state.alivePlayerIds.includes(context.playerId)) {
          return { state, toast: { level: 'warn', message: '你已出局，无法参与投票' } };
        }
        const targetId =
          action.payload && typeof action.payload === 'object'
            ? String((action.payload as { targetPlayerId?: unknown }).targetPlayerId ?? '')
            : '';

        if (!state.alivePlayerIds.includes(targetId)) {
          return { state, toast: { level: 'warn', message: '目标玩家不存在或已出局' } };
        }
        if (targetId === context.playerId) {
          return { state, toast: { level: 'warn', message: '不能投票给自己' } };
        }
        if (state.pkCandidates && !state.pkCandidates.includes(targetId)) {
          return { state, toast: { level: 'warn', message: 'PK 轮只能投给平票候选人' } };
        }

        const nextVotes = {
          ...state.currentVotes,
          [context.playerId]: targetId
        };

        const updatedState: UndercoverServerState = {
          ...state,
          currentVotes: nextVotes
        };

        const eligibleVoters = state.alivePlayerIds.filter((voterId) => {
          const pool = state.pkCandidates ?? state.alivePlayerIds;
          return pool.some((cid) => cid !== voterId);
        });

        const allVoted = eligibleVoters.every((vid) => Boolean(nextVotes[vid]));
        if (allVoted) {
          const resolved = resolveVotingRound(updatedState, context.now);
          return {
            state: resolved.nextState,
            ended: resolved.ended,
            toast: resolved.toast
          };
        }

        return { state: updatedState };
      }

      case 'finalize-voting': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可提前结算投票' } };
        }
        if (state.stage !== 'voting') {
          return { state };
        }
        const resolved = resolveVotingRound(state, context.now);
        return {
          state: resolved.nextState,
          ended: resolved.ended,
          toast: resolved.toast
        };
      }

      case 'start-pk-voting': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可开启 PK 投票' } };
        }
        if (state.stage !== 'vote-result' || !state.pkCandidates || state.pkCandidates.length < 2) {
          return { state };
        }
        return {
          state: {
            ...state,
            stage: 'voting',
            currentVotes: {}
          },
          toast: { level: 'warn', message: '平票 PK 投票开始！请从平票玩家中选出一人' }
        };
      }

      case 'next-round': {
        if (!context.isAdmin) {
          return { state, toast: { level: 'warn', message: '仅房主可进入下一轮' } };
        }
        if (
          state.stage !== 'vote-result' ||
          (state.pkCandidates && state.pkCandidates.length >= 2)
        ) {
          return { state };
        }
        const nextRound = state.round + 1;
        return {
          state: {
            ...state,
            stage: 'speaking',
            round: nextRound,
            speakerOrder: shuffle(state.alivePlayerIds),
            currentSpeakerIndex: 0,
            delayedSpeakerIds: [],
            ...drawChallenge(Boolean(state.currentChallenge), state.challengeHistory),
            pkCandidates: null,
            currentVotes: {}
          },
          toast: { level: 'info', message: `进入第 ${nextRound} 轮发言` }
        };
      }

      case 'submit-blank-guess': {
        const inWindow = state.stage === 'elimination-window';
        if (
          (state.stage !== 'blank-guess' && !inWindow) ||
          !state.pendingBlankPlayerId ||
          state.pendingBlankSubmitted
        ) {
          return { state };
        }
        if (context.playerId !== state.pendingBlankPlayerId) {
          if (inWindow) return { state };
          return { state, toast: { level: 'warn', message: '仅当前出局的白板可提交猜词' } };
        }
        const rawGuess =
          action.payload && typeof action.payload === 'object'
            ? String((action.payload as { guess?: unknown }).guess ?? '').trim()
            : '';

        if (!rawGuess) {
          if (inWindow) return { state };
          return { state, toast: { level: 'warn', message: '请输入你猜测的平民词' } };
        }
        const guess = rawGuess.slice(0, 32);

        const correct = guess.toLowerCase() === state.civilianWord.trim().toLowerCase();
        const updatedHistory = [...state.history];
        const lastIdx = updatedHistory.length - 1;
        const guessInfo = {
          playerId: state.pendingBlankPlayerId,
          guess,
          correct
        };
        if (lastIdx >= 0 && updatedHistory[lastIdx]) {
          updatedHistory[lastIdx] = {
            ...updatedHistory[lastIdx]!,
            blankGuess: guessInfo
          };
        }
        const updatedLast = state.lastRoundResult
          ? { ...state.lastRoundResult, blankGuess: guessInfo }
          : null;

        if (correct) {
          return {
            state: {
              ...state,
              stage: 'finished',
              eliminationWindowEndsAt: null,
              pendingBlankPlayerId: null,
              pendingBlankSubmitted: false,
              lastRoundResult: updatedLast,
              history: updatedHistory,
              winner: 'blank',
              winReason: `白板猜中了平民词「${state.civilianWord}」，成功逆转翻盘！`
            },
            ended: true,
            toast: {
              level: 'success',
              message: `白板猜中「${state.civilianWord}」，逆转获胜！`
            }
          };
        }

        if (inWindow) {
          return {
            state: {
              ...state,
              pendingBlankSubmitted: true,
              lastRoundResult: updatedLast,
              history: updatedHistory
            }
          };
        }

        let nextState: UndercoverServerState = {
          ...state,
          pendingBlankPlayerId: null,
          pendingBlankSubmitted: false,
          lastRoundResult: updatedLast,
          history: updatedHistory
        };

        const outcome = evaluateWinner(nextState);
        if (outcome) {
          nextState = {
            ...nextState,
            stage: 'finished',
            winner: outcome.winner,
            winReason: outcome.winReason
          };
          return {
            state: nextState,
            ended: true,
            toast: { level: 'success', message: outcome.winReason }
          };
        }

        return {
          state: {
            ...nextState,
            stage: 'vote-result'
          },
          toast: { level: 'info', message: `白板猜「${guess}」未命中，游戏继续！` }
        };
      }

      case 'timeout-elimination-window': {
        if (state.stage !== 'elimination-window') {
          return { state };
        }
        const payload =
          action.payload && typeof action.payload === 'object' ? action.payload : undefined;
        if (payload?.startedAt !== undefined && payload.startedAt !== state.startedAt) {
          return { state };
        }
        if (payload?.round !== undefined && payload.round !== state.round) {
          return { state };
        }
        if (
          payload?.eliminatedCount !== undefined &&
          payload.eliminatedCount !== state.eliminatedPlayerIds.length
        ) {
          return { state };
        }
        if (payload?.deadline !== undefined && payload.deadline !== state.eliminationWindowEndsAt) {
          return { state };
        }

        let nextState: UndercoverServerState = {
          ...state,
          eliminationWindowEndsAt: null,
          pendingBlankPlayerId: null,
          pendingBlankSubmitted: false
        };
        const outcome = evaluateWinner(nextState);
        if (outcome) {
          nextState = {
            ...nextState,
            stage: 'finished',
            winner: outcome.winner,
            winReason: outcome.winReason
          };
          return {
            state: nextState,
            ended: true,
            toast: { level: 'success', message: outcome.winReason }
          };
        }
        return {
          state: {
            ...nextState,
            stage: 'vote-result'
          },
          toast: { level: 'info', message: '出局结果已确认，可进入下一轮发言' }
        };
      }

      case 'submit-eliminated-prediction': {
        const targetRound = getEliminatedGuessTargetRound(state, context.playerId);
        if (targetRound === null) {
          return { state };
        }
        const payload =
          action.payload && typeof action.payload === 'object' ? action.payload : undefined;
        const prev = getEffectiveEliminatedPrediction(state, context.playerId, targetRound);

        let remainingUndercoverId = prev.remainingUndercoverId;
        if (payload && 'remainingUndercoverId' in payload) {
          const raw = payload.remainingUndercoverId;
          if (raw === null || raw === '') {
            remainingUndercoverId = null;
          } else if (typeof raw === 'string' && state.alivePlayerIds.includes(raw)) {
            remainingUndercoverId = raw;
          }
        }

        let nextEliminatedId = prev.nextEliminatedId;
        if (payload && 'nextEliminatedId' in payload) {
          const raw = payload.nextEliminatedId;
          if (raw === null || raw === '') {
            nextEliminatedId = null;
          } else if (typeof raw === 'string' && state.alivePlayerIds.includes(raw)) {
            nextEliminatedId = raw;
          }
        }

        let winnerFaction = prev.winnerFaction;
        if (payload && 'winnerFaction' in payload) {
          const raw = payload.winnerFaction;
          if (raw === null || raw === '') {
            winnerFaction = null;
          } else if (raw === 'civilian' || raw === 'lurker') {
            winnerFaction = raw;
          }
        }

        const nextPlayerPredictions = {
          ...(state.eliminatedPredictions?.[context.playerId] ?? {}),
          [targetRound]: {
            remainingUndercoverId,
            nextEliminatedId,
            winnerFaction
          }
        };

        return {
          state: {
            ...state,
            eliminatedPredictions: {
              ...(state.eliminatedPredictions ?? {}),
              [context.playerId]: nextPlayerPredictions
            }
          }
        };
      }

      case 'skip-blank-guess': {
        if (!context.isAdmin || state.stage !== 'blank-guess') {
          return { state };
        }
        let nextState: UndercoverServerState = {
          ...state,
          pendingBlankPlayerId: null
        };
        const outcome = evaluateWinner(nextState);
        if (outcome) {
          nextState = {
            ...nextState,
            stage: 'finished',
            winner: outcome.winner,
            winReason: outcome.winReason
          };
          return {
            state: nextState,
            ended: true,
            toast: { level: 'success', message: outcome.winReason }
          };
        }
        return {
          state: {
            ...nextState,
            stage: 'vote-result'
          },
          toast: { level: 'info', message: '已跳过白板猜词，可进入下一轮' }
        };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId) {
    const revealMode: UndercoverRevealMode = state.revealMode ?? 'classic';
    const finished = state.stage === 'finished';
    const mine = state.rolesByPlayer[playerId];
    const eliminatedRoles: Record<string, UndercoverRole> = {};
    const eliminatedDisplays: Record<string, UndercoverRoleDisplay> = {};
    for (const eid of state.eliminatedPlayerIds) {
      const role = state.rolesByPlayer[eid]?.role ?? null;
      if (role) {
        if (finished || revealMode === 'classic') {
          eliminatedRoles[eid] = role;
        }
        const display = resolveRoleDisplay(role, revealMode, finished);
        if (display) {
          eliminatedDisplays[eid] = display;
        }
      }
    }

    const isBlankActive =
      (state.stage === 'blank-guess' || state.stage === 'elimination-window') &&
      state.pendingBlankPlayerId === playerId &&
      !state.pendingBlankSubmitted;

    const myBlankGuessSubmitted =
      state.stage === 'elimination-window' &&
      state.pendingBlankPlayerId === playerId &&
      Boolean(state.pendingBlankSubmitted);

    const targetRound = getEliminatedGuessTargetRound(state, playerId);
    const effectivePrediction =
      targetRound !== null ? getEffectiveEliminatedPrediction(state, playerId, targetRound) : null;
    const myEliminatedPrediction =
      effectivePrediction &&
      (effectivePrediction.remainingUndercoverId ||
        effectivePrediction.nextEliminatedId ||
        effectivePrediction.winnerFaction)
        ? effectivePrediction
        : null;

    const clientState: UndercoverClientState = {
      kind: 'undercover',
      stage: state.stage,
      round: state.round,
      category: state.category,
      wordOrigin: state.wordOrigin,
      allowBlankGuess: state.allowBlankGuess,
      revealMode,
      eliminatedGuessing: state.eliminatedGuessing ?? true,
      eliminationWindowEndsAt:
        state.stage === 'elimination-window' ? (state.eliminationWindowEndsAt ?? null) : null,
      myWord: mine ? mine.word : null,
      isSelfAlive: state.alivePlayerIds.includes(playerId),
      isSelfBlankGuessing: isBlankActive,
      myBlankGuessSubmitted,
      alivePlayerIds: state.alivePlayerIds,
      eliminatedPlayerIds: state.eliminatedPlayerIds,
      eliminatedRoles,
      eliminatedDisplays,
      speakerOrder: state.speakerOrder,
      currentSpeakerId: state.speakerOrder[state.currentSpeakerIndex] ?? null,
      pkCandidates: state.pkCandidates,
      votedPlayerIds: Object.keys(state.currentVotes),
      myVoteTargetId: state.currentVotes[playerId] ?? null,
      pendingBlankPlayerId:
        revealMode === 'classic' || finished ? state.pendingBlankPlayerId : null,
      lastRoundResult: state.lastRoundResult
        ? sanitizeRoundRecord(state.lastRoundResult, revealMode, finished)
        : null,
      history: state.history.map((rec) => sanitizeRoundRecord(rec, revealMode, finished)),
      currentChallenge: state.currentChallenge ?? null,
      speakerTurn: speakerTurn(state),
      canDelaySpeaker: canDelay(state, playerId),
      canSubmitEliminatedGuess: targetRound !== null,
      eliminatedGuessTargetRound: targetRound,
      myEliminatedPrediction
    };

    if (finished && state.winner && state.winReason) {
      clientState.revealedSummary = {
        civilianWord: state.civilianWord,
        undercoverWord: state.undercoverWord,
        rolesByPlayer: state.rolesByPlayer,
        winner: state.winner,
        winReason: state.winReason,
        eliminatedGuessScores: computeEliminatedGuessScores(state)
      };
    }

    return clientState;
  },

  extractRecordSummary(state, players) {
    if (state.stage !== 'finished' || !state.winner) {
      return null;
    }

    const winnerLabels: Record<UndercoverWinner, string> = {
      civilian: '平民阵营获胜',
      undercover: '卧底阵营获胜',
      blank: '白板猜词逆袭获胜',
      undercover_and_blank: '卧底与白板联手获胜'
    };

    const roleLabels: Record<UndercoverRole, string> = {
      civilian: '平民',
      undercover: '卧底',
      blank: '白板'
    };

    const playerRows = players.map((p) => {
      const info = state.rolesByPlayer[p.id];
      const role = info?.role;
      const isWinner =
        role === undefined
          ? null
          : state.winner === 'civilian'
            ? role === 'civilian'
            : state.winner === 'undercover'
              ? role === 'undercover'
              : state.winner === 'blank'
                ? role === 'blank'
                : role === 'undercover' || role === 'blank';

      return {
        playerSeatId: p.id,
        roleLabel: role ? roleLabels[role] : null,
        score: null,
        isWinner,
        detail: info
          ? {
              role: info.role,
              word: info.word,
              survived: state.alivePlayerIds.includes(p.id)
            }
          : null
      };
    });

    return {
      winnerSummary: winnerLabels[state.winner],
      topicSummary: `词条：${state.civilianWord} / ${state.undercoverWord}（${state.category}）`,
      result: {
        winner: state.winner,
        winReason: state.winReason,
        category: state.category,
        wordOrigin: state.wordOrigin,
        civilianWord: state.civilianWord,
        undercoverWord: state.undercoverWord,
        rounds: state.round
      },
      players: playerRows
    };
  }
};
