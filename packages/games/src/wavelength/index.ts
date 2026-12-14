import { z } from 'zod';
import type {
  GameConfigField,
  GameMeta,
  GameModule,
  GamePlayerSeed,
  GameRecordSummaryDraft
} from '@xigames/shared';

export const WAVELENGTH_THEME_PRESETS = [
  '酒局人间真实',
  '婚姻现实',
  '暧昧调情',
  '两性观',
  '深夜重口',
  '情感社交',
  '经典生活',
  '脑洞哲学',
  '美食日常',
  '流行文化'
] as const;

export function parseWavelengthThemes(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,，、/\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ).slice(0, 6);
}

export const wavelengthTargetModeSchema = z.enum(['classic', 'couple_meter']);
export type WavelengthTargetMode = z.infer<typeof wavelengthTargetModeSchema>;

export const wavelengthConfigSchema = z.object({
  rounds: z.number().int().min(1).max(12).default(4),
  targetMode: wavelengthTargetModeSchema.default('classic'),
  theme: z.string().trim().max(60).default(''),
  guessSeconds: z.number().int().min(30).max(180).default(60),
  allowReroll: z.boolean().default(true)
});

export type WavelengthConfig = z.infer<typeof wavelengthConfigSchema>;
export type WavelengthOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type WavelengthStage = 'clue' | 'guessing' | 'reveal' | 'finished';

export interface WavelengthSpectrumItem {
  left: string;
  right: string;
  category?: string;
}

export interface WavelengthInitSeed {
  spectrums: WavelengthSpectrumItem[];
  origin: WavelengthOrigin;
  themeLabel?: string;
}

export interface WavelengthGuessRecord {
  playerId: string;
  value: number;
  score: 4 | 3 | 2 | 0;
  diff: number;
}

export interface WavelengthRoundSummary {
  round: number;
  psychicId: string;
  spectrum: WavelengthSpectrumItem;
  targetValue: number;
  clue: string;
  guesses: WavelengthGuessRecord[];
  psychicScore: number;
  maxGuessScore: number;
  scoreDeltas: Record<string, number>;
}

export interface WavelengthLeaderboardItem {
  playerId: string;
  score: number;
  bullseyeCount: number;
}

export interface WavelengthServerState {
  stage: WavelengthStage;
  origin: WavelengthOrigin;
  targetMode: WavelengthTargetMode;
  themeLabel: string;
  currentRound: number;
  totalRounds: number;
  guessSeconds: number;
  allowReroll: boolean;
  phaseEndsAt: number | null;
  playerOrder: string[];
  psychicId: string;
  spectrumPool: WavelengthSpectrumItem[];
  nextSpectrumCursor: number;
  currentSpectrum: WavelengthSpectrumItem;
  targetValue: number;
  rerollUsedInRound: number;
  clue: string;
  guesses: Record<string, number>;
  scores: Record<string, number>;
  bullseyeCounts: Record<string, number>;
  lastRoundSummary: WavelengthRoundSummary | null;
  history: WavelengthRoundSummary[];
  leaderboard: WavelengthLeaderboardItem[];
  startedAt: number;
}

export interface WavelengthClientState {
  kind: 'wavelength';
  stage: WavelengthStage;
  origin: WavelengthOrigin;
  targetMode: WavelengthTargetMode;
  themeLabel: string;
  currentRound: number;
  totalRounds: number;
  guessSeconds: number;
  allowReroll: boolean;
  rerollUsedInRound: number;
  phaseEndsAt: number | null;
  playerOrder: string[];
  psychicId: string;
  currentSpectrum: WavelengthSpectrumItem;
  targetValue: number | null;
  clue: string;
  lockedPlayerIds: string[];
  myGuess: number | null;
  scores: Record<string, number>;
  lastRoundSummary: WavelengthRoundSummary | null;
  history: WavelengthRoundSummary[];
  leaderboard?: WavelengthLeaderboardItem[];
}

export type WavelengthAction =
  | { type: 'skip-clue'; payload?: unknown }
  | { type: 'reroll-spectrum'; payload?: unknown }
  | { type: 'submit-clue'; payload?: { clue?: unknown; targetValue?: unknown } }
  | { type: 'submit-guess'; payload?: { value?: unknown } }
  | { type: 'reveal-now'; payload?: unknown }
  | { type: 'timeout-guess'; payload?: { expectedRound?: unknown } }
  | { type: 'next-round'; payload?: unknown };

const FALLBACK_SPECTRUMS: WavelengthSpectrumItem[] = [
  { left: '酒量吹牛', right: '千杯不醉', category: '酒局人间真实' },
  { left: '微醺话痨', right: '断片发疯', category: '酒局人间真实' },
  { left: '表面客套', right: '酒后吐真言', category: '酒局人间真实' },
  { left: '上交全部工资', right: '私房钱大户', category: '婚姻现实' },
  { left: '吵架秒认错', right: '冷战到底', category: '婚姻现实' },
  { left: '纪念日拉满', right: '老夫老妻摆烂', category: '婚姻现实' },
  { left: '口是心非', right: '直球打法', category: '暧昧调情' },
  { left: '高冷克制', right: '黏人撒娇', category: '暧昧调情' },
  { left: '微醺轻甜', right: '彻夜失控', category: '暧昧调情' },
  { left: '纯爱柏拉图', right: '极致感官控', category: '两性观' },
  { left: '主动掌控', right: '喜欢被引导', category: '两性观' },
  { left: '关灯神秘感', right: '开灯视觉控', category: '两性观' },
  { left: '嘴上老司机', right: '实战老司机', category: '深夜重口' },
  { left: '体面克制', right: '放飞自我', category: '深夜重口' },
  { left: '绝对底线', right: '越羞越上头', category: '深夜重口' },
  { left: '尴尬社死', right: '高光时刻', category: '情感社交' },
  { left: '被高估', right: '被低估', category: '脑洞哲学' },
  { left: '黑暗料理', right: '人间美味', category: '美食日常' },
  { left: '便宜货', right: '奢侈品', category: '经典生活' },
  { left: '很软', right: '很硬', category: '经典生活' }
];

const COUPLE_METER_SPECTRUMS: WavelengthSpectrumItem[] = [
  { left: '完全淡定', right: '此刻极度想扑倒你', category: '我此刻的心动刻度' },
  { left: '佛系大度', right: '占有欲爆棚', category: '我吃醋时的危险指数' },
  { left: '装作若无其事', right: '一秒彻底破防', category: '你贴耳说话时我的抵抗力' },
  { left: '乖巧听话', right: '只想强势掌控', category: '今晚我想主导节奏的程度' },
  { left: '轻甜拥抱就够', right: '今晚别想早睡', category: '我对你今晚的欲望浓度' },
  { left: '一本正经', right: '脑子里全是少儿不宜', category: '我看着你时脑海里的危险度' },
  { left: '嘴硬心软', right: '一哄就投降', category: '吵架后你撒娇我的投降速度' },
  { left: '纯纯装矜持', right: '早就蓄谋已久', category: '当初我对你动坏心思的早晚' }
];

export function scoreWavelengthGuess(guess: number, target: number): 4 | 3 | 2 | 0 {
  const diff = Math.abs(guess - target);
  if (diff <= 4) return 4;
  if (diff <= 11) return 3;
  if (diff <= 19) return 2;
  return 0;
}

export function computePsychicBonus(maxGuessScore: number): number {
  if (maxGuessScore >= 4) return 3;
  if (maxGuessScore === 3) return 2;
  if (maxGuessScore === 2) return 1;
  return 0;
}

function randomTargetValue(): number {
  return 8 + Math.floor(Math.random() * 85);
}

function parseSeed(
  seed: unknown,
  needed: number,
  targetMode: WavelengthTargetMode,
  themeRaw: string
): WavelengthInitSeed {
  if (targetMode === 'couple_meter') {
    const pool: WavelengthSpectrumItem[] = [];
    for (let i = 0; i < Math.max(needed, COUPLE_METER_SPECTRUMS.length); i += 1) {
      pool.push(COUPLE_METER_SPECTRUMS[i % COUPLE_METER_SPECTRUMS.length]!);
    }
    return {
      spectrums: pool,
      origin: 'builtin',
      themeLabel: '猜我对你的刻度'
    };
  }

  if (seed && typeof seed === 'object') {
    const s = seed as Partial<WavelengthInitSeed>;
    if (Array.isArray(s.spectrums) && s.spectrums.length > 0) {
      const valid = s.spectrums.filter(
        (item): item is WavelengthSpectrumItem =>
          Boolean(item) &&
          typeof item.left === 'string' &&
          item.left.trim().length > 0 &&
          typeof item.right === 'string' &&
          item.right.trim().length > 0
      );
      if (valid.length > 0) {
        const pool: WavelengthSpectrumItem[] = [];
        for (let i = 0; i < Math.max(needed, valid.length); i += 1) {
          pool.push(valid[i % valid.length]!);
        }
        return {
          spectrums: pool,
          origin: s.origin === 'ai' || s.origin === 'ai-fallback' ? s.origin : 'builtin',
          themeLabel:
            typeof s.themeLabel === 'string' && s.themeLabel.trim()
              ? s.themeLabel.trim()
              : '综合脑洞'
        };
      }
    }
  }

  const themes = parseWavelengthThemes(themeRaw);
  const filtered =
    themes.length > 0
      ? FALLBACK_SPECTRUMS.filter((item) => item.category && themes.includes(item.category))
      : FALLBACK_SPECTRUMS;
  const source = filtered.length > 0 ? filtered : FALLBACK_SPECTRUMS;
  const pool: WavelengthSpectrumItem[] = [];
  for (let i = 0; i < Math.max(needed, source.length); i += 1) {
    pool.push(source[i % source.length]!);
  }
  return {
    spectrums: pool,
    origin: 'builtin',
    themeLabel: themes.length > 0 ? themes.join(' / ') : '综合脑洞'
  };
}

function buildLeaderboard(
  playerOrder: string[],
  scores: Record<string, number>,
  bullseyeCounts: Record<string, number>
): WavelengthLeaderboardItem[] {
  return [...playerOrder]
    .map((playerId) => ({
      playerId,
      score: scores[playerId] ?? 0,
      bullseyeCount: bullseyeCounts[playerId] ?? 0
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.bullseyeCount - a.bullseyeCount;
    });
}

function finalizeGuessingPhase(state: WavelengthServerState): WavelengthServerState {
  const guessRecords: WavelengthGuessRecord[] = [];
  const nextScores = { ...state.scores };
  const nextBullseyes = { ...state.bullseyeCounts };
  const scoreDeltas: Record<string, number> = {};

  for (const pid of state.playerOrder) {
    scoreDeltas[pid] = 0;
  }

  let maxGuessScore = 0;
  for (const pid of state.playerOrder) {
    if (pid === state.psychicId) continue;
    const rawGuess = state.guesses[pid];
    if (typeof rawGuess !== 'number') continue;
    const score = scoreWavelengthGuess(rawGuess, state.targetValue);
    const diff = Math.abs(rawGuess - state.targetValue);
    if (score > maxGuessScore) {
      maxGuessScore = score;
    }
    guessRecords.push({
      playerId: pid,
      value: rawGuess,
      score,
      diff
    });
    nextScores[pid] = (nextScores[pid] ?? 0) + score;
    scoreDeltas[pid] = score;
    if (score === 4) {
      nextBullseyes[pid] = (nextBullseyes[pid] ?? 0) + 1;
    }
  }

  const psychicScore = computePsychicBonus(maxGuessScore);
  nextScores[state.psychicId] = (nextScores[state.psychicId] ?? 0) + psychicScore;
  scoreDeltas[state.psychicId] = psychicScore;

  const summary: WavelengthRoundSummary = {
    round: state.currentRound,
    psychicId: state.psychicId,
    spectrum: state.currentSpectrum,
    targetValue: state.targetValue,
    clue: state.clue,
    guesses: guessRecords,
    psychicScore,
    maxGuessScore,
    scoreDeltas
  };

  return {
    ...state,
    stage: 'reveal',
    phaseEndsAt: null,
    scores: nextScores,
    bullseyeCounts: nextBullseyes,
    lastRoundSummary: summary,
    history: [...state.history, summary],
    leaderboard: buildLeaderboard(state.playerOrder, nextScores, nextBullseyes)
  };
}

export const wavelengthMeta: GameMeta = {
  id: 'wavelength',
  name: '波长',
  category: 'party',
  tagline: '心灵感应者给出脑洞线索，全员拨动半圆光谱表盘精准对波',
  description:
    '每轮一名心灵感应者看到两极光谱上的隐藏目标刻度并给出脑洞线索，其余玩家拖动半圆表盘猜测位置，越靠近靶心得分越高',
  minPlayers: 2,
  maxPlayers: 12,
  estimatedMinutes: '10-20 分钟',
  tags: ['脑洞破冰', '表盘猜词', '心有灵犀'],
  aiPowered: true,
  status: 'ready'
};

export const wavelengthConfigFields: GameConfigField[] = [
  {
    key: 'targetMode',
    label: '玩法模式',
    description: '经典对波由系统随机定靶心；双人专属刻度由出题人暗定真实心动值，对方拨表盘猜你',
    type: 'select',
    options: [
      { label: '经典光谱对波（多人/双人）', value: 'classic' },
      { label: '猜我对你的刻度（双人暧昧专属）', value: 'couple_meter' }
    ]
  },
  {
    key: 'rounds',
    label: '总轮数',
    description: '每轮轮换一名心灵感应者，建议设为玩家数的整数倍',
    type: 'number',
    min: 1,
    max: 12,
    step: 1
  },
  {
    key: 'guessSeconds',
    label: '猜刻度限时（秒）',
    description: '全员锁定或房主提前揭晓可跳过剩余等待',
    type: 'number',
    min: 30,
    max: 180,
    step: 10
  },
  {
    key: 'allowReroll',
    label: '允许出题人换光谱',
    description: '每轮心灵感应者可免费更换 1 次不顺手的光谱卡',
    type: 'boolean'
  },
  {
    key: 'theme',
    label: '光谱主题偏好',
    description: '留空为任意题材随机生成；可点选多个内置标签或输入自定义主题（逗号/顿号/空格分隔）',
    type: 'text',
    placeholder: '例如：酒局人间真实、婚姻现实、两性观',
    maxLength: 60
  }
];

export const wavelengthModule: GameModule<
  WavelengthConfig,
  WavelengthServerState,
  WavelengthClientState,
  WavelengthAction
> = {
  meta: wavelengthMeta,
  configSchema: wavelengthConfigSchema,
  defaultConfig: {
    rounds: 4,
    targetMode: 'classic',
    theme: '',
    guessSeconds: 60,
    allowReroll: true
  },
  configFields: wavelengthConfigFields,

  createInitialState({ players, config, now, seed }) {
    const parsedConfig = wavelengthConfigSchema.parse(config);
    const playerOrder = players.map((p) => p.id);
    const needed = parsedConfig.rounds * 2 + 2;
    const parsedSeed = parseSeed(seed, needed, parsedConfig.targetMode, parsedConfig.theme);

    const scores: Record<string, number> = {};
    const bullseyeCounts: Record<string, number> = {};
    for (const pid of playerOrder) {
      scores[pid] = 0;
      bullseyeCounts[pid] = 0;
    }

    const firstSpectrum = parsedSeed.spectrums[0] ?? FALLBACK_SPECTRUMS[0]!;
    const firstPsychic = playerOrder[0] ?? '';

    return {
      stage: 'clue',
      origin: parsedSeed.origin,
      targetMode: parsedConfig.targetMode,
      themeLabel: parsedSeed.themeLabel ?? '综合脑洞',
      currentRound: 1,
      totalRounds: parsedConfig.rounds,
      guessSeconds: parsedConfig.guessSeconds,
      allowReroll: parsedConfig.allowReroll,
      phaseEndsAt: null,
      playerOrder,
      psychicId: firstPsychic,
      spectrumPool: parsedSeed.spectrums,
      nextSpectrumCursor: 1,
      currentSpectrum: firstSpectrum,
      targetValue: randomTargetValue(),
      rerollUsedInRound: 0,
      clue: '',
      guesses: {},
      scores,
      bullseyeCounts,
      lastRoundSummary: null,
      history: [],
      leaderboard: buildLeaderboard(playerOrder, scores, bullseyeCounts),
      startedAt: now
    };
  },

  reduce(state, action, context) {
    if (state.stage === 'finished') {
      return { state };
    }

    if (action.type === 'reroll-spectrum') {
      if (state.stage !== 'clue') {
        return { state, toast: { level: 'warn', message: '仅出题阶段可更换光谱' } };
      }
      if (!state.allowReroll) {
        return { state, toast: { level: 'warn', message: '当前房间未开启换光谱功能' } };
      }
      if (context.playerId !== state.psychicId && !context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅当前心灵感应者或房主可更换光谱' } };
      }
      if (state.rerollUsedInRound >= 1) {
        return { state, toast: { level: 'warn', message: '本轮已使用过换光谱机会' } };
      }

      const poolLen = state.spectrumPool.length;
      const nextSpectrum =
        poolLen > 0
          ? (state.spectrumPool[state.nextSpectrumCursor % poolLen] ?? state.currentSpectrum)
          : state.currentSpectrum;

      return {
        state: {
          ...state,
          currentSpectrum: nextSpectrum,
          nextSpectrumCursor: state.nextSpectrumCursor + 1,
          targetValue: randomTargetValue(),
          rerollUsedInRound: state.rerollUsedInRound + 1
        },
        toast: { level: 'info', message: '已更换本轮光谱与目标刻度' }
      };
    }

    if (action.type === 'submit-clue') {
      if (state.stage !== 'clue') {
        return { state };
      }
      if (context.playerId !== state.psychicId) {
        return { state, toast: { level: 'warn', message: '等待心灵感应者给出线索' } };
      }
      const rawClue = typeof action.payload?.clue === 'string' ? action.payload.clue.trim() : '';
      const resolvedClue =
        rawClue ||
        (state.targetMode === 'couple_meter'
          ? (state.currentSpectrum.category ?? '猜猜我心里的真实刻度')
          : '');
      if (!resolvedClue) {
        return { state, toast: { level: 'warn', message: '请输入线索词语或场景描述' } };
      }
      if (resolvedClue.length > 40) {
        return { state, toast: { level: 'warn', message: '线索长度不能超过 40 字' } };
      }

      const rawTarget = action.payload?.targetValue;
      const nextTargetValue =
        state.targetMode === 'couple_meter' &&
        typeof rawTarget === 'number' &&
        Number.isFinite(rawTarget)
          ? Math.max(8, Math.min(92, Math.round(rawTarget)))
          : state.targetValue;

      return {
        state: {
          ...state,
          stage: 'guessing',
          targetValue: nextTargetValue,
          clue: resolvedClue,
          guesses: {},
          phaseEndsAt: context.now + state.guessSeconds * 1000
        }
      };
    }

    if (action.type === 'submit-guess') {
      if (state.stage !== 'guessing') {
        return { state };
      }
      if (context.playerId === state.psychicId) {
        return { state, toast: { level: 'warn', message: '心灵感应者本轮不参与猜刻度' } };
      }
      if (!state.playerOrder.includes(context.playerId)) {
        return { state, toast: { level: 'warn', message: '本局观战中，下局可参与猜刻度' } };
      }
      const rawValue = action.payload?.value;
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
        return { state, toast: { level: 'warn', message: '请选择有效的刻度数值' } };
      }
      const clamped = Math.max(0, Math.min(100, Math.round(rawValue)));
      const nextGuesses = {
        ...state.guesses,
        [context.playerId]: clamped
      };

      const guessers = state.playerOrder.filter((id) => id !== state.psychicId);
      const allLocked =
        guessers.length > 0 && guessers.every((id) => typeof nextGuesses[id] === 'number');

      const updatedState: WavelengthServerState = {
        ...state,
        guesses: nextGuesses
      };

      if (allLocked) {
        return {
          state: finalizeGuessingPhase(updatedState),
          toast: { level: 'success', message: '全员已锁定猜测，揭晓靶心！' }
        };
      }

      return { state: updatedState };
    }

    if (action.type === 'reveal-now') {
      if (state.stage !== 'guessing') {
        return { state };
      }
      if (context.playerId !== state.psychicId && !context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅心灵感应者或房主可提前揭晓' } };
      }
      return {
        state: finalizeGuessingPhase(state),
        toast: { level: 'info', message: '已提前揭晓本轮靶心' }
      };
    }

    if (action.type === 'timeout-guess') {
      if (state.stage !== 'guessing') {
        return { state };
      }
      const expectedRound = action.payload?.expectedRound;
      if (typeof expectedRound === 'number' && expectedRound !== state.currentRound) {
        return { state };
      }
      return {
        state: finalizeGuessingPhase(state),
        toast: { level: 'info', message: '猜刻度倒计时结束，自动揭晓结果' }
      };
    }

    if (action.type === 'next-round' || action.type === 'skip-clue') {
      const skipping = action.type === 'skip-clue';
      if (state.stage !== (skipping ? 'clue' : 'reveal')) {
        return { state };
      }
      if (skipping && !context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅房主可跳过本轮出题' } };
      }
      if (context.playerId !== state.psychicId && !context.isAdmin) {
        return { state, toast: { level: 'warn', message: '仅当前心灵感应者或房主可进入下一轮' } };
      }

      if (state.currentRound >= state.totalRounds) {
        const finalLeaderboard = buildLeaderboard(
          state.playerOrder,
          state.scores,
          state.bullseyeCounts
        );
        return {
          state: {
            ...state,
            stage: 'finished',
            phaseEndsAt: null,
            leaderboard: finalLeaderboard
          },
          ended: true,
          toast: { level: 'success', message: '本局《波长》结束！' }
        };
      }

      const nextRound = state.currentRound + 1;
      const nextPsychic =
        state.playerOrder[(nextRound - 1) % Math.max(1, state.playerOrder.length)] ??
        state.psychicId;
      const poolLen = state.spectrumPool.length;
      const nextSpectrum =
        poolLen > 0
          ? (state.spectrumPool[state.nextSpectrumCursor % poolLen] ?? state.currentSpectrum)
          : state.currentSpectrum;

      return {
        state: {
          ...state,
          stage: 'clue',
          currentRound: nextRound,
          psychicId: nextPsychic,
          currentSpectrum: nextSpectrum,
          nextSpectrumCursor: state.nextSpectrumCursor + 1,
          targetValue: randomTargetValue(),
          rerollUsedInRound: 0,
          clue: '',
          guesses: {},
          phaseEndsAt: null
        }
      };
    }

    return { state };
  },

  projectState(state, playerId) {
    // 跳过末轮会直接结束，只有真正揭晓过的末轮才能公开靶心
    const canSeeTarget =
      state.stage === 'finished'
        ? state.lastRoundSummary?.round === state.currentRound
        : state.stage === 'reveal' || playerId === state.psychicId;

    return {
      kind: 'wavelength',
      stage: state.stage,
      origin: state.origin,
      targetMode: state.targetMode,
      themeLabel: state.themeLabel,
      currentRound: state.currentRound,
      totalRounds: state.totalRounds,
      guessSeconds: state.guessSeconds,
      allowReroll: state.allowReroll,
      rerollUsedInRound: state.rerollUsedInRound,
      phaseEndsAt: state.phaseEndsAt,
      playerOrder: state.playerOrder,
      psychicId: state.psychicId,
      currentSpectrum: state.currentSpectrum,
      targetValue: canSeeTarget ? state.targetValue : null,
      clue: state.clue,
      lockedPlayerIds: Object.keys(state.guesses),
      myGuess: typeof state.guesses[playerId] === 'number' ? state.guesses[playerId] : null,
      scores: state.scores,
      lastRoundSummary: state.lastRoundSummary,
      history: state.history,
      leaderboard: state.stage === 'finished' ? state.leaderboard : undefined
    };
  },

  extractRecordSummary(
    state: WavelengthServerState,
    players: GamePlayerSeed[]
  ): GameRecordSummaryDraft | null {
    if (state.stage !== 'finished') {
      return null;
    }

    const nameMap = new Map(players.map((p) => [p.id, p.name]));
    const leaderboard = state.leaderboard.map((item) => ({
      playerId: item.playerId,
      name: nameMap.get(item.playerId) ?? item.playerId,
      score: item.score,
      bullseyeCount: item.bullseyeCount
    }));
    const topScore = leaderboard[0]?.score ?? 0;
    const winners = leaderboard.filter((item) => item.score === topScore).map((item) => item.name);
    const winnerIds = new Set(
      leaderboard.filter((item) => item.score === topScore).map((item) => item.playerId)
    );

    return {
      winnerSummary: winners.length > 0 ? `${winners.join('、')} 夺冠` : '对局结束',
      topicSummary: `波长 · 共 ${state.history.length} 轮（${state.themeLabel}）`,
      result: {
        winnerNames: winners,
        topScore,
        roundsPlayed: state.history.length,
        leaderboard,
        roundHighlights: state.history.map((h) => ({
          round: h.round,
          psychicName: nameMap.get(h.psychicId) ?? h.psychicId,
          left: h.spectrum.left,
          right: h.spectrum.right,
          clue: h.clue,
          targetValue: h.targetValue,
          maxGuessScore: h.maxGuessScore
        }))
      },
      players: leaderboard.map((item) => ({
        playerSeatId: item.playerId,
        roleLabel: item.bullseyeCount > 0 ? `靶心×${item.bullseyeCount}` : '参与者',
        score: item.score,
        isWinner: winnerIds.has(item.playerId)
      }))
    };
  }
};
