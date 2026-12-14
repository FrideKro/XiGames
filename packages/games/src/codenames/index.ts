import type { GameModule, GamePlayerSeed, GameRecordSummaryDraft } from '@xigames/shared';
import { z } from 'zod';

export const CODENAMES_THEME_PRESETS = [
  '酒局夜生活',
  '婚恋成人',
  '经典日常',
  '美食餐饮',
  '影视动漫',
  '科技互联网',
  '自然地理',
  '历史人文',
  '运动娱乐',
  '脑洞奇幻'
] as const;

const CODENAMES_ANY_THEME_TOKENS = new Set([
  '任意',
  '任意主题',
  '任意类型',
  '不限',
  '不限主题',
  '全部',
  '全部主题',
  '随机',
  '随机主题'
]);

/** 将主题偏好输入拆分为去重后的有效主题词列表；空数组代表任意主题 */
export function parseCodenamesThemes(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const tokens = trimmed
    .split(/[、,，/|+;\s]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !CODENAMES_ANY_THEME_TOKENS.has(part));
  return Array.from(new Set(tokens));
}

export const codenamesConfigSchema = z.object({
  theme: z.string().trim().max(80).default(''),
  teamAssignMode: z.enum(['lobby-setup', 'auto']).default('lobby-setup'),
  clueCheckMode: z.enum(['local', 'ai', 'off']).default('local'),
  turnSeconds: z.number().int().min(0).max(300).default(0),
  allowExtraGuess: z.boolean().default(true)
});

export type CodenamesConfig = z.infer<typeof codenamesConfigSchema>;

export type CodenamesTeam = 'red' | 'blue';
export type CodenamesCardRole = 'red' | 'blue' | 'neutral' | 'assassin';
export type CodenamesStage = 'setup' | 'clue' | 'guess' | 'ended';
export type CodenamesOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type CodenamesWinType = 'cleared' | 'assassin' | 'opponent-help';
export type CodenamesPlayerRole = 'spymaster' | 'operative' | 'spectator';

export interface CodenamesInitSeed {
  words: string[];
  themeLabel?: string;
  origin?: CodenamesOrigin;
}

export interface CodenamesCardServer {
  index: number;
  word: string;
  role: CodenamesCardRole;
  revealed: boolean;
  revealedByPlayerId: string | null;
  revealedByTeam: CodenamesTeam | null;
  revealedAt: number | null;
  marks: string[];
}

export interface CodenamesCardClient {
  index: number;
  word: string;
  role: CodenamesCardRole | null;
  revealed: boolean;
  revealedByPlayerId: string | null;
  revealedByTeam: CodenamesTeam | null;
  revealedAt: number | null;
  marks: string[];
}

export interface CodenamesGuessRecord {
  cardIndex: number;
  word: string;
  role: CodenamesCardRole;
  byPlayerId: string;
}

export interface CodenamesClueRecord {
  id: number;
  round: number;
  team: CodenamesTeam;
  spymasterId: string;
  word: string;
  count: number;
  unlimited: boolean;
  aiOverride?: boolean;
  guesses: CodenamesGuessRecord[];
  createdAt: number;
}

export interface CodenamesLastReveal {
  seq: number;
  cardIndex: number;
  word: string;
  role: CodenamesCardRole;
  team: CodenamesTeam;
  byPlayerId: string;
  at: number;
}

export interface CodenamesActiveClue {
  word: string;
  count: number;
  unlimited: boolean;
  spymasterId: string;
  guessesRemaining: number | null;
  guessesMade: number;
}

export interface CodenamesServerState {
  kind: 'codenames';
  stage: CodenamesStage;
  config: CodenamesConfig;
  themeLabel: string;
  origin: CodenamesOrigin;
  startingTeam: CodenamesTeam;
  currentTeam: CodenamesTeam;
  turnNumber: number;
  turnEndsAt: number | null;
  teams: Record<string, CodenamesTeam>;
  spymasters: {
    red: string;
    blue: string;
  };
  cards: CodenamesCardServer[];
  remaining: {
    red: number;
    blue: number;
  };
  activeClue: CodenamesActiveClue | null;
  clueHistory: CodenamesClueRecord[];
  lastReveal: CodenamesLastReveal | null;
  winner: CodenamesTeam | null;
  winType: CodenamesWinType | null;
  winReason: string | null;
  startedAt: number;
  endedAt: number | null;
}

export interface CodenamesClientState {
  kind: 'codenames';
  stage: CodenamesStage;
  config: CodenamesConfig;
  themeLabel: string;
  origin: CodenamesOrigin;
  startingTeam: CodenamesTeam;
  currentTeam: CodenamesTeam;
  turnNumber: number;
  turnEndsAt: number | null;
  selfTeam: CodenamesTeam | null;
  selfRole: CodenamesPlayerRole;
  canSeeKey: boolean;
  teams: Record<string, CodenamesTeam>;
  spymasters: {
    red: string;
    blue: string;
  };
  cards: CodenamesCardClient[];
  remaining: {
    red: number;
    blue: number;
  };
  activeClue: CodenamesActiveClue | null;
  clueHistory: CodenamesClueRecord[];
  lastReveal: CodenamesLastReveal | null;
  winner: CodenamesTeam | null;
  winType: CodenamesWinType | null;
  winReason: string | null;
  startedAt: number;
  endedAt: number | null;
}

export type CodenamesAction =
  | { type: 'join-team'; payload: { team: CodenamesTeam } }
  | { type: 'claim-spymaster'; payload?: { team?: CodenamesTeam } }
  | {
      type: 'admin-assign';
      payload: { playerId: string; team: CodenamesTeam; asSpymaster?: boolean };
    }
  | { type: 'randomize-teams'; payload?: Record<string, never> }
  | { type: 'lock-teams'; payload?: Record<string, never> }
  | {
      type: 'submit-clue';
      payload: { word: string; count: number; unlimited?: boolean; force?: boolean };
    }
  | {
      type: 'commit-clue';
      payload: { word: string; count: number; unlimited?: boolean; aiOverride?: boolean };
    }
  | { type: 'toggle-mark'; payload: { cardIndex: number } }
  | { type: 'reveal-card'; payload: { cardIndex: number } }
  | { type: 'end-turn'; payload?: Record<string, never> }
  | {
      type: 'timeout-turn';
      payload: { expectedTurnNumber: number; expectedStage: 'clue' | 'guess' };
    }
  | { type: 'force-skip-turn'; payload?: Record<string, never> };

const FALLBACK_BOARD_WORDS = [
  '苹果',
  '火箭',
  '长城',
  '咖啡',
  '钢琴',
  '熊猫',
  '月亮',
  '地铁',
  '火锅',
  '医生',
  '玫瑰',
  '沙漠',
  '侦探',
  '台风',
  '相机',
  '图书馆',
  '皇冠',
  '彩虹',
  '帆船',
  '密码',
  '太阳',
  '冰山',
  '骑士',
  '灯塔',
  '耳机',
  '蝴蝶',
  '极光',
  '地图',
  '吉他',
  '火车'
] as const;

function shuffleArray<T>(list: readonly T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function getOtherTeam(team: CodenamesTeam): CodenamesTeam {
  return team === 'red' ? 'blue' : 'red';
}

function getTeamLabel(team: CodenamesTeam): string {
  return team === 'red' ? '红队' : '蓝队';
}

function getCardRoleLabel(role: CodenamesCardRole): string {
  if (role === 'red') return '红队词';
  if (role === 'blue') return '蓝队词';
  if (role === 'assassin') return '杀手词';
  return '中立词';
}

function buildBoardWords(seedWords?: readonly string[]): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();

  for (const raw of seedWords ?? []) {
    const w = typeof raw === 'string' ? raw.trim() : '';
    if (!w || seen.has(w)) continue;
    seen.add(w);
    unique.push(w);
    if (unique.length >= 25) break;
  }

  if (unique.length < 25) {
    for (const w of shuffleArray(FALLBACK_BOARD_WORDS)) {
      if (seen.has(w)) continue;
      seen.add(w);
      unique.push(w);
      if (unique.length >= 25) break;
    }
  }

  return shuffleArray(unique).slice(0, 25);
}

function assignBalancedTeams(
  players: readonly GamePlayerSeed[],
  startingTeam: CodenamesTeam
): {
  teams: Record<string, CodenamesTeam>;
  spymasters: { red: string; blue: string };
} {
  const shuffled = shuffleArray(players);
  const teams: Record<string, CodenamesTeam> = {};
  const redMembers: string[] = [];
  const blueMembers: string[] = [];
  const secondTeam = getOtherTeam(startingTeam);

  shuffled.forEach((player, idx) => {
    const team = idx % 2 === 0 ? startingTeam : secondTeam;
    teams[player.id] = team;
    if (team === 'red') {
      redMembers.push(player.id);
    } else {
      blueMembers.push(player.id);
    }
  });

  return {
    teams,
    spymasters: {
      red: redMembers[0] ?? '',
      blue: blueMembers[0] ?? ''
    }
  };
}

function findTeamMembers(teams: Record<string, CodenamesTeam>, team: CodenamesTeam): string[] {
  return Object.entries(teams)
    .filter(([, t]) => t === team)
    .map(([id]) => id);
}

function normalizeSpymastersAfterMove(
  teams: Record<string, CodenamesTeam>,
  spymasters: { red: string; blue: string },
  preferred?: Partial<{ red: string; blue: string }>
): { red: string; blue: string } {
  const redMembers = findTeamMembers(teams, 'red');
  const blueMembers = findTeamMembers(teams, 'blue');

  const nextRed =
    preferred?.red && teams[preferred.red] === 'red'
      ? preferred.red
      : teams[spymasters.red] === 'red'
        ? spymasters.red
        : (redMembers[0] ?? '');

  const nextBlue =
    preferred?.blue && teams[preferred.blue] === 'blue'
      ? preferred.blue
      : teams[spymasters.blue] === 'blue'
        ? spymasters.blue
        : (blueMembers[0] ?? '');

  return { red: nextRed, blue: nextBlue };
}

/** 校验线索词是否符合本地基础与字面合规规则 */
export function validateCodenamesClueLocal(
  rawWord: string,
  cards: ReadonlyArray<{ word: string; revealed: boolean }>,
  mode: 'local' | 'off' = 'local'
): { ok: true; word: string } | { ok: false; error: string } {
  const word = rawWord.trim();
  if (!word) {
    return { ok: false, error: '请输入线索词' };
  }
  if (word.length > 12) {
    return { ok: false, error: '线索词最多 12 个字符' };
  }
  if (/\s/.test(word)) {
    return { ok: false, error: '线索词必须是单个词语，不能包含空格' };
  }
  if (/^[\d\p{P}\p{S}]+$/u.test(word)) {
    return { ok: false, error: '线索词不能为纯数字或标点符号' };
  }

  if (mode === 'off') {
    return { ok: true, word };
  }

  const lowerClue = word.toLowerCase();
  for (const card of cards) {
    if (card.revealed) continue;
    const cardWord = card.word.trim();
    const lowerCard = cardWord.toLowerCase();
    if (!lowerCard) continue;
    if (lowerClue === lowerCard) {
      return { ok: false, error: `线索词不能与未翻开词语「${cardWord}」相同` };
    }
    if (lowerCard.includes(lowerClue) || lowerClue.includes(lowerCard)) {
      return {
        ok: false,
        error: `线索词「${word}」与未翻开词语「${cardWord}」存在字面包含关系`
      };
    }
  }

  return { ok: true, word };
}

function getNextTurnEndsAt(config: CodenamesConfig, now: number): number | null {
  return config.turnSeconds > 0 ? now + config.turnSeconds * 1000 : null;
}

function clearCardMarks(cards: CodenamesCardServer[]): CodenamesCardServer[] {
  return cards.map((card) => (card.marks.length > 0 ? { ...card, marks: [] } : card));
}

function switchToOpponentClue(
  state: CodenamesServerState,
  now: number,
  cardsOverride?: CodenamesCardServer[]
): CodenamesServerState {
  const nextTeam = getOtherTeam(state.currentTeam);
  return {
    ...state,
    stage: 'clue',
    currentTeam: nextTeam,
    turnNumber: state.turnNumber + 1,
    turnEndsAt: getNextTurnEndsAt(state.config, now),
    cards: clearCardMarks(cardsOverride ?? state.cards),
    activeClue: null
  };
}

function commitClueState(
  state: CodenamesServerState,
  spymasterId: string,
  word: string,
  rawCount: number,
  unlimitedFlag: boolean,
  aiOverride: boolean,
  now: number
): { ok: true; state: CodenamesServerState } | { ok: false; error: string } {
  const unlimited = unlimitedFlag || rawCount === 0;
  const count = unlimited ? (unlimitedFlag ? 0 : 0) : Math.floor(rawCount);
  if (!unlimited && (!Number.isFinite(count) || count < 1 || count > 9)) {
    return { ok: false, error: '关联词数须在 1 到 9 之间，或选择 0 / ∞' };
  }

  const guessesRemaining = unlimited ? null : count + (state.config.allowExtraGuess ? 1 : 0);

  const nextClueRecord: CodenamesClueRecord = {
    id: state.clueHistory.length + 1,
    round: state.turnNumber,
    team: state.currentTeam,
    spymasterId,
    word,
    count: unlimited ? 0 : count,
    unlimited,
    ...(aiOverride ? { aiOverride: true } : {}),
    guesses: [],
    createdAt: now
  };

  return {
    ok: true,
    state: {
      ...state,
      stage: 'guess',
      turnEndsAt: getNextTurnEndsAt(state.config, now),
      activeClue: {
        word,
        count: unlimited ? 0 : count,
        unlimited,
        spymasterId,
        guessesRemaining,
        guessesMade: 0
      },
      clueHistory: [...state.clueHistory, nextClueRecord]
    }
  };
}

const joinTeamPayloadSchema = z.object({
  team: z.enum(['red', 'blue'])
});

const claimSpymasterPayloadSchema = z
  .object({
    team: z.enum(['red', 'blue']).optional()
  })
  .optional();

const adminAssignPayloadSchema = z.object({
  playerId: z.string().min(1),
  team: z.enum(['red', 'blue']),
  asSpymaster: z.boolean().optional()
});

const submitCluePayloadSchema = z.object({
  word: z.string(),
  count: z.number().int().min(0).max(9).default(1),
  unlimited: z.boolean().optional(),
  force: z.boolean().optional()
});

const commitCluePayloadSchema = z.object({
  word: z.string(),
  count: z.number().int().min(0).max(9).default(1),
  unlimited: z.boolean().optional(),
  aiOverride: z.boolean().optional()
});

const cardIndexPayloadSchema = z.object({
  cardIndex: z.number().int().min(0).max(24)
});

const timeoutTurnPayloadSchema = z.object({
  expectedTurnNumber: z.number().int().min(1),
  expectedStage: z.enum(['clue', 'guess'])
});

export const codenamesModule: GameModule<
  CodenamesConfig,
  CodenamesServerState,
  CodenamesClientState,
  CodenamesAction
> = {
  meta: {
    id: 'codenames',
    name: '行动代号',
    category: 'reasoning',
    tagline: '红蓝双队对抗，队长用一言一数串联 25 格秘密词汇避开杀手',
    description:
      '桌面共享 5×5 共 25 个词语，红蓝两队各自选出队长。唯有两位队长能看到底色密钥图，用「1 个线索词 + 1 个数字」引导队员精准破译本方全部词汇，避开对方词与致命杀手词',
    minPlayers: 4,
    maxPlayers: 10,
    estimatedMinutes: '10-20 分钟',
    tags: ['分队对抗', '联想推理', '非对称视角'],
    aiPowered: true,
    status: 'ready'
  },
  configSchema: codenamesConfigSchema,
  defaultConfig: {
    theme: '',
    teamAssignMode: 'lobby-setup',
    clueCheckMode: 'local',
    turnSeconds: 0,
    allowExtraGuess: true
  },
  configFields: [
    {
      key: 'teamAssignMode',
      label: '分队与队长模式',
      description: '自由分队可在开局前换队并选队长；自动分队则随机分配并立即开始',
      type: 'select',
      options: [
        { label: '自由分队与选队长（推荐）', value: 'lobby-setup' },
        { label: '自动均匀分队并直接开局', value: 'auto' }
      ]
    },
    {
      key: 'clueCheckMode',
      label: '线索合规检验',
      description: '防止队长说出棋盘上的字面词汇或谐音拆字违规线索',
      type: 'select',
      options: [
        { label: '本地字面检验（快速）', value: 'local' },
        { label: 'AI 语义+字面检验（支持豁免）', value: 'ai' },
        { label: '关闭检验（仅检查非空）', value: 'off' }
      ]
    },
    {
      key: 'turnSeconds',
      label: '单阶段限时（秒）',
      description: '队长出线索与队员猜词分别倒计时，设为 0 则不限时',
      type: 'number',
      min: 0,
      max: 300,
      step: 30
    },
    {
      key: 'allowExtraGuess',
      label: '开启 +1 追猜机会',
      description: '标准规则：队员最多可猜「线索数字 + 1」次，用于补猜上一轮遗留线索',
      type: 'boolean'
    },
    {
      key: 'theme',
      label: '主题偏好',
      description:
        '留空为任意主题混合抽取；可点选多个内置主题或输入自定义题材（逗号/顿号/空格分隔）',
      type: 'text',
      placeholder: '例如：酒局夜生活、婚恋成人、美食餐饮',
      maxLength: 80
    }
  ],

  createInitialState({ players, config, now, seed }) {
    const parsedConfig = codenamesConfigSchema.parse(config ?? {});
    const initSeed = (seed ?? {}) as Partial<CodenamesInitSeed>;
    const words = buildBoardWords(initSeed.words);
    const startingTeam: CodenamesTeam = Math.random() < 0.5 ? 'red' : 'blue';
    const otherTeam = getOtherTeam(startingTeam);

    const rolePool: CodenamesCardRole[] = [
      ...Array<CodenamesCardRole>(9).fill(startingTeam),
      ...Array<CodenamesCardRole>(8).fill(otherTeam),
      ...Array<CodenamesCardRole>(7).fill('neutral'),
      'assassin'
    ];
    const shuffledRoles = shuffleArray(rolePool);

    const cards: CodenamesCardServer[] = words.map((word, index) => ({
      index,
      word,
      role: shuffledRoles[index] ?? 'neutral',
      revealed: false,
      revealedByPlayerId: null,
      revealedByTeam: null,
      revealedAt: null,
      marks: []
    }));

    const { teams, spymasters } = assignBalancedTeams(players, startingTeam);
    const initialStage: CodenamesStage = parsedConfig.teamAssignMode === 'auto' ? 'clue' : 'setup';

    const parsedThemes = parseCodenamesThemes(parsedConfig.theme);
    const themeLabel =
      initSeed.themeLabel?.trim() ||
      (parsedThemes.length > 0 ? parsedThemes.join('、') : '任意主题');
    const origin: CodenamesOrigin = initSeed.origin ?? 'ai-fallback';

    return {
      kind: 'codenames',
      stage: initialStage,
      config: parsedConfig,
      themeLabel,
      origin,
      startingTeam,
      currentTeam: startingTeam,
      turnNumber: 1,
      turnEndsAt: initialStage === 'clue' ? getNextTurnEndsAt(parsedConfig, now) : null,
      teams,
      spymasters,
      cards,
      remaining: {
        red: startingTeam === 'red' ? 9 : 8,
        blue: startingTeam === 'blue' ? 9 : 8
      },
      activeClue: null,
      clueHistory: [],
      lastReveal: null,
      winner: null,
      winType: null,
      winReason: null,
      startedAt: now,
      endedAt: null
    };
  },

  reduce(state, action, context) {
    if (state.stage === 'ended') {
      return {
        state,
        toast: { level: 'warn', message: '本局行动代号已结束' }
      };
    }

    const { playerId, isAdmin, players, now } = context;

    if (action.type === 'join-team') {
      if (state.stage !== 'setup') {
        return { state, toast: { level: 'warn', message: '开局后无法更换阵营' } };
      }
      const parsed = joinTeamPayloadSchema.safeParse(action.payload);
      if (!parsed.success) {
        return { state, toast: { level: 'error', message: '阵营参数无效' } };
      }
      if (!players.some((p) => p.id === playerId)) {
        return { state, toast: { level: 'error', message: '未找到你的座位信息' } };
      }
      const nextTeam = parsed.data.team;
      const nextTeams: Record<string, CodenamesTeam> = {
        ...state.teams,
        [playerId]: nextTeam
      };
      const nextSpymasters = normalizeSpymastersAfterMove(nextTeams, state.spymasters);
      return {
        state: {
          ...state,
          teams: nextTeams,
          spymasters: nextSpymasters
        }
      };
    }

    if (action.type === 'claim-spymaster') {
      if (state.stage !== 'setup') {
        return { state, toast: { level: 'warn', message: '开局后无法更换队长' } };
      }
      const parsed = claimSpymasterPayloadSchema.safeParse(action.payload);
      if (!parsed.success) {
        return { state, toast: { level: 'error', message: '队长参数无效' } };
      }
      const targetTeam = parsed.data?.team ?? state.teams[playerId];
      if (!targetTeam) {
        return { state, toast: { level: 'warn', message: '请先选择加入红队或蓝队' } };
      }
      const nextTeams: Record<string, CodenamesTeam> = {
        ...state.teams,
        [playerId]: targetTeam
      };
      const nextSpymasters = normalizeSpymastersAfterMove(nextTeams, state.spymasters, {
        [targetTeam]: playerId
      });
      return {
        state: {
          ...state,
          teams: nextTeams,
          spymasters: nextSpymasters
        }
      };
    }

    if (action.type === 'admin-assign') {
      if (!isAdmin) {
        return { state, toast: { level: 'error', message: '仅房主可调整阵营与队长' } };
      }
      if (state.stage !== 'setup') {
        return { state, toast: { level: 'warn', message: '开局后无法调整分队' } };
      }
      const parsed = adminAssignPayloadSchema.safeParse(action.payload);
      if (!parsed.success) {
        return { state, toast: { level: 'error', message: '分队参数无效' } };
      }
      if (!players.some((p) => p.id === parsed.data.playerId)) {
        return { state, toast: { level: 'error', message: '目标玩家不在房间内' } };
      }
      const nextTeams: Record<string, CodenamesTeam> = {
        ...state.teams,
        [parsed.data.playerId]: parsed.data.team
      };
      const nextSpymasters = normalizeSpymastersAfterMove(
        nextTeams,
        state.spymasters,
        parsed.data.asSpymaster ? { [parsed.data.team]: parsed.data.playerId } : undefined
      );
      return {
        state: {
          ...state,
          teams: nextTeams,
          spymasters: nextSpymasters
        }
      };
    }

    if (action.type === 'randomize-teams') {
      if (!isAdmin) {
        return { state, toast: { level: 'error', message: '仅房主可一键随机分队' } };
      }
      if (state.stage !== 'setup') {
        return { state, toast: { level: 'warn', message: '仅准备分队阶段可随机重排' } };
      }
      const { teams, spymasters } = assignBalancedTeams(players, state.startingTeam);
      return {
        state: {
          ...state,
          teams,
          spymasters
        },
        toast: { level: 'info', message: '已重新随机分队并指定双方队长' }
      };
    }

    if (action.type === 'lock-teams') {
      if (!isAdmin) {
        return { state, toast: { level: 'error', message: '仅房主可锁定阵容开局' } };
      }
      if (state.stage !== 'setup') {
        return { state, toast: { level: 'warn', message: '对局已经开始' } };
      }
      const redMembers = findTeamMembers(state.teams, 'red');
      const blueMembers = findTeamMembers(state.teams, 'blue');
      if (redMembers.length < 2 || blueMembers.length < 2) {
        return {
          state,
          toast: { level: 'warn', message: '红蓝两队每队至少需要 2 名成员（1 队长 + 1 队员）' }
        };
      }
      if (
        !state.spymasters.red ||
        !state.spymasters.blue ||
        state.teams[state.spymasters.red] !== 'red' ||
        state.teams[state.spymasters.blue] !== 'blue'
      ) {
        return {
          state,
          toast: { level: 'warn', message: '红蓝两队都需要指定 1 名队长后才能开局' }
        };
      }

      return {
        state: {
          ...state,
          stage: 'clue',
          turnNumber: 1,
          turnEndsAt: getNextTurnEndsAt(state.config, now)
        },
        toast: {
          level: 'success',
          message: `阵容已锁定！由${getTeamLabel(state.startingTeam)}（9 词先手）队长率先出线索`
        }
      };
    }

    if (action.type === 'submit-clue' || action.type === 'commit-clue') {
      if (state.stage !== 'clue') {
        return { state, toast: { level: 'warn', message: '当前不是出线索阶段' } };
      }
      const currentSpymaster = state.spymasters[state.currentTeam];
      if (playerId !== currentSpymaster) {
        return {
          state,
          toast: {
            level: 'warn',
            message: `当前轮到${getTeamLabel(state.currentTeam)}队长给出线索`
          }
        };
      }

      if (action.type === 'submit-clue') {
        const parsed = submitCluePayloadSchema.safeParse(action.payload);
        if (!parsed.success) {
          return { state, toast: { level: 'error', message: '线索参数无效' } };
        }
        const localCheck = validateCodenamesClueLocal(
          parsed.data.word,
          state.cards,
          state.config.clueCheckMode === 'off' ? 'off' : 'local'
        );
        if (!localCheck.ok) {
          return { state, toast: { level: 'warn', message: localCheck.error } };
        }
        const committed = commitClueState(
          state,
          playerId,
          localCheck.word,
          parsed.data.count,
          Boolean(parsed.data.unlimited),
          Boolean(parsed.data.force),
          now
        );
        if (!committed.ok) {
          return { state, toast: { level: 'warn', message: committed.error } };
        }
        return { state: committed.state };
      }

      const parsed = commitCluePayloadSchema.safeParse(action.payload);
      if (!parsed.success) {
        return { state, toast: { level: 'error', message: '内部线索提交参数无效' } };
      }
      const basicCheck = validateCodenamesClueLocal(
        parsed.data.word,
        state.cards,
        state.config.clueCheckMode === 'off' || parsed.data.aiOverride ? 'off' : 'local'
      );
      if (!basicCheck.ok) {
        return { state, toast: { level: 'warn', message: basicCheck.error } };
      }
      const committed = commitClueState(
        state,
        playerId,
        basicCheck.word,
        parsed.data.count,
        Boolean(parsed.data.unlimited),
        Boolean(parsed.data.aiOverride),
        now
      );
      if (!committed.ok) {
        return { state, toast: { level: 'warn', message: committed.error } };
      }
      return { state: committed.state };
    }

    if (action.type === 'toggle-mark') {
      if (state.stage !== 'guess') {
        return { state, toast: { level: 'warn', message: '仅猜词阶段可标记意向' } };
      }
      const myTeam = state.teams[playerId];
      if (myTeam !== state.currentTeam || playerId === state.spymasters[state.currentTeam]) {
        return {
          state,
          toast: { level: 'warn', message: `仅${getTeamLabel(state.currentTeam)}队员可标记意向` }
        };
      }
      const parsed = cardIndexPayloadSchema.safeParse(action.payload);
      if (!parsed.success) {
        return { state, toast: { level: 'error', message: '卡牌序号无效' } };
      }
      const target = state.cards[parsed.data.cardIndex];
      if (!target || target.revealed) {
        return { state, toast: { level: 'warn', message: '该词语已翻开，无法标记' } };
      }
      const hasMark = target.marks.includes(playerId);
      const nextMarks = hasMark
        ? target.marks.filter((id) => id !== playerId)
        : [...target.marks, playerId];
      const nextCards = state.cards.map((card, idx) =>
        idx === parsed.data.cardIndex ? { ...card, marks: nextMarks } : card
      );
      return {
        state: {
          ...state,
          cards: nextCards
        }
      };
    }

    if (action.type === 'reveal-card') {
      if (state.stage !== 'guess' || !state.activeClue) {
        return { state, toast: { level: 'warn', message: '当前不是猜词阶段' } };
      }
      const myTeam = state.teams[playerId];
      if (myTeam !== state.currentTeam || playerId === state.spymasters[state.currentTeam]) {
        return {
          state,
          toast: { level: 'warn', message: `当前仅${getTeamLabel(state.currentTeam)}队员可以翻牌` }
        };
      }
      const parsed = cardIndexPayloadSchema.safeParse(action.payload);
      if (!parsed.success) {
        return { state, toast: { level: 'error', message: '卡牌序号无效' } };
      }
      const card = state.cards[parsed.data.cardIndex];
      if (!card) {
        return { state, toast: { level: 'error', message: '未找到目标词语' } };
      }
      if (card.revealed) {
        return { state, toast: { level: 'warn', message: '该词语已被翻开' } };
      }

      const currentTeam = state.currentTeam;
      const otherTeam = getOtherTeam(currentTeam);
      const nextSeq = (state.lastReveal?.seq ?? 0) + 1;

      const updatedCards = state.cards.map((item, idx) =>
        idx === card.index
          ? {
              ...item,
              revealed: true,
              revealedByPlayerId: playerId,
              revealedByTeam: currentTeam,
              revealedAt: now,
              marks: []
            }
          : item
      );

      const nextHistory = state.clueHistory.map((entry, idx) =>
        idx === state.clueHistory.length - 1
          ? {
              ...entry,
              guesses: [
                ...entry.guesses,
                {
                  cardIndex: card.index,
                  word: card.word,
                  role: card.role,
                  byPlayerId: playerId
                }
              ]
            }
          : entry
      );

      const nextLastReveal: CodenamesLastReveal = {
        seq: nextSeq,
        cardIndex: card.index,
        word: card.word,
        role: card.role,
        team: currentTeam,
        byPlayerId: playerId,
        at: now
      };

      const baseNextState: CodenamesServerState = {
        ...state,
        cards: updatedCards,
        clueHistory: nextHistory,
        lastReveal: nextLastReveal
      };

      if (card.role === 'assassin') {
        const winReason = `${getTeamLabel(currentTeam)}误触杀手词「${card.word}」，${getTeamLabel(otherTeam)}直接获胜`;
        return {
          ended: true,
          state: {
            ...baseNextState,
            stage: 'ended',
            turnEndsAt: null,
            activeClue: null,
            winner: otherTeam,
            winType: 'assassin',
            winReason,
            endedAt: now
          },
          toast: { level: 'error', message: winReason }
        };
      }

      if (card.role === otherTeam) {
        const nextRemaining = {
          ...state.remaining,
          [otherTeam]: Math.max(0, state.remaining[otherTeam] - 1)
        };
        if (nextRemaining[otherTeam] <= 0) {
          const winReason = `${getTeamLabel(currentTeam)}误翻${getTeamLabel(otherTeam)}最后一张词卡「${card.word}」，${getTeamLabel(otherTeam)}获胜`;
          return {
            ended: true,
            state: {
              ...baseNextState,
              remaining: nextRemaining,
              stage: 'ended',
              turnEndsAt: null,
              activeClue: null,
              winner: otherTeam,
              winType: 'opponent-help',
              winReason,
              endedAt: now
            },
            toast: { level: 'warn', message: winReason }
          };
        }
        return {
          state: switchToOpponentClue(
            {
              ...baseNextState,
              remaining: nextRemaining
            },
            now
          ),
          toast: {
            level: 'warn',
            message: `「${card.word}」属于${getTeamLabel(otherTeam)}！本回合立即结束`
          }
        };
      }

      if (card.role === 'neutral') {
        return {
          state: switchToOpponentClue(baseNextState, now),
          toast: {
            level: 'info',
            message: `「${card.word}」是中立词，轮换至${getTeamLabel(otherTeam)}`
          }
        };
      }

      // 翻中己方词
      const nextRemaining = {
        ...state.remaining,
        [currentTeam]: Math.max(0, state.remaining[currentTeam] - 1)
      };
      if (nextRemaining[currentTeam] <= 0) {
        const totalTeamWords = currentTeam === state.startingTeam ? 9 : 8;
        const winReason = `${getTeamLabel(currentTeam)}率先找齐全部 ${totalTeamWords} 个己方词汇，获得胜利`;
        return {
          ended: true,
          state: {
            ...baseNextState,
            remaining: nextRemaining,
            stage: 'ended',
            turnEndsAt: null,
            activeClue: null,
            winner: currentTeam,
            winType: 'cleared',
            winReason,
            endedAt: now
          },
          toast: { level: 'success', message: winReason }
        };
      }

      const nextGuessesMade = state.activeClue.guessesMade + 1;
      const nextGuessesRemaining =
        state.activeClue.guessesRemaining === null
          ? null
          : Math.max(0, state.activeClue.guessesRemaining - 1);

      if (nextGuessesRemaining !== null && nextGuessesRemaining <= 0) {
        return {
          state: switchToOpponentClue(
            {
              ...baseNextState,
              remaining: nextRemaining
            },
            now
          ),
          toast: {
            level: 'success',
            message: `命中「${card.word}」！本回合次数用尽，轮换至${getTeamLabel(otherTeam)}`
          }
        };
      }

      return {
        state: {
          ...baseNextState,
          remaining: nextRemaining,
          activeClue: {
            ...state.activeClue,
            guessesMade: nextGuessesMade,
            guessesRemaining: nextGuessesRemaining
          }
        },
        toast: {
          level: 'success',
          message: `命中${getCardRoleLabel(card.role)}「${card.word}」！可继续猜词或结束回合`
        }
      };
    }

    if (action.type === 'end-turn') {
      if (state.stage !== 'guess') {
        return { state, toast: { level: 'warn', message: '仅猜词阶段可结束回合' } };
      }
      const myTeam = state.teams[playerId];
      const isActiveOperative =
        myTeam === state.currentTeam && playerId !== state.spymasters[state.currentTeam];
      if (!isActiveOperative && !isAdmin) {
        return {
          state,
          toast: {
            level: 'warn',
            message: `仅${getTeamLabel(state.currentTeam)}队员或房主可结束回合`
          }
        };
      }
      const nextTeam = getOtherTeam(state.currentTeam);
      return {
        state: switchToOpponentClue(state, now),
        toast: {
          level: 'info',
          message: `${getTeamLabel(state.currentTeam)}主动结束回合，轮到${getTeamLabel(nextTeam)}出线索`
        }
      };
    }

    if (action.type === 'timeout-turn') {
      const parsed = timeoutTurnPayloadSchema.safeParse(action.payload);
      if (!parsed.success) {
        return { state };
      }
      if (
        (state.stage !== 'clue' && state.stage !== 'guess') ||
        state.stage !== parsed.data.expectedStage ||
        state.turnNumber !== parsed.data.expectedTurnNumber
      ) {
        return { state };
      }
      const prevTeam = state.currentTeam;
      const nextTeam = getOtherTeam(prevTeam);
      return {
        state: switchToOpponentClue(state, now),
        toast: {
          level: 'warn',
          message: `${getTeamLabel(prevTeam)}回合超时，已自动轮换至${getTeamLabel(nextTeam)}`
        }
      };
    }

    if (action.type === 'force-skip-turn') {
      if (!isAdmin) {
        return { state, toast: { level: 'warn', message: '只有房主可以强制跳过当前回合' } };
      }
      if (state.stage !== 'clue' && state.stage !== 'guess') {
        return { state, toast: { level: 'warn', message: '当前阶段无需跳过回合' } };
      }
      const prevTeam = state.currentTeam;
      const nextTeam = getOtherTeam(prevTeam);
      return {
        state: switchToOpponentClue(state, now),
        toast: {
          level: 'warn',
          message: `房主已跳过${getTeamLabel(prevTeam)}本回合，轮换至${getTeamLabel(nextTeam)}`
        }
      };
    }

    return { state, toast: { level: 'warn', message: '未知操作指令' } };
  },

  projectState(state, playerId) {
    const selfTeam = state.teams[playerId] ?? null;
    const isSpymaster = state.spymasters.red === playerId || state.spymasters.blue === playerId;
    const selfRole: CodenamesPlayerRole = isSpymaster
      ? 'spymaster'
      : selfTeam
        ? 'operative'
        : 'spectator';

    // 安全红线：setup 阶段所有人都不看底色；进行中仅双方队长看全部底色，队员仅看已翻开底色
    const canSeeKey =
      state.stage === 'ended' || (state.stage !== 'setup' && selfRole === 'spymaster');

    const projectedCards: CodenamesCardClient[] = state.cards.map((card) => ({
      index: card.index,
      word: card.word,
      role: canSeeKey || card.revealed ? card.role : null,
      revealed: card.revealed,
      revealedByPlayerId: card.revealedByPlayerId,
      revealedByTeam: card.revealedByTeam,
      revealedAt: card.revealedAt,
      marks: card.marks
    }));

    return {
      kind: 'codenames',
      stage: state.stage,
      config: state.config,
      themeLabel: state.themeLabel,
      origin: state.origin,
      startingTeam: state.startingTeam,
      currentTeam: state.currentTeam,
      turnNumber: state.turnNumber,
      turnEndsAt: state.turnEndsAt,
      selfTeam,
      selfRole,
      canSeeKey,
      teams: state.teams,
      spymasters: state.spymasters,
      cards: projectedCards,
      remaining: state.remaining,
      activeClue: state.activeClue,
      clueHistory: state.clueHistory,
      lastReveal: state.lastReveal,
      winner: state.winner,
      winType: state.winType,
      winReason: state.winReason,
      startedAt: state.startedAt,
      endedAt: state.endedAt
    };
  },

  extractRecordSummary(state, players: GamePlayerSeed[]): GameRecordSummaryDraft | null {
    if (state.stage !== 'ended' || !state.winner) return null;

    const nameMap = new Map(players.map((p) => [p.id, p.name]));
    const assassinCard = state.cards.find((c) => c.role === 'assassin');
    const winnerSummary = state.winReason ?? `${getTeamLabel(state.winner)}获胜`;
    const topicSummary = `${state.themeLabel} · ${state.clueHistory.length} 轮线索`;

    const clueSummary = state.clueHistory.map((item) => ({
      round: item.round,
      team: item.team,
      spymasterName: nameMap.get(item.spymasterId) ?? '队长',
      word: item.word,
      count: item.count,
      unlimited: item.unlimited,
      guesses: item.guesses.map((g) => ({
        word: g.word,
        role: g.role,
        playerName: nameMap.get(g.byPlayerId) ?? '队员'
      }))
    }));

    return {
      winnerSummary,
      topicSummary,
      result: {
        winner: state.winner,
        winType: state.winType,
        winReason: winnerSummary,
        themeLabel: state.themeLabel,
        startingTeam: state.startingTeam,
        remaining: state.remaining,
        clueCount: state.clueHistory.length,
        assassinWord: assassinCard?.word ?? '',
        clueSummary
      },
      players: players.map((player) => {
        const team = state.teams[player.id] ?? null;
        const isSpymaster =
          state.spymasters.red === player.id || state.spymasters.blue === player.id;
        const teamText = team === 'red' ? '红队' : team === 'blue' ? '蓝队' : '旁观';
        const roleText = team ? (isSpymaster ? `${teamText}队长` : `${teamText}队员`) : '旁观';
        const isWinner = team !== null && team === state.winner;
        return {
          playerSeatId: player.id,
          roleLabel: roleText,
          score: isWinner ? 1 : 0,
          isWinner,
          detail: {
            team,
            isSpymaster
          }
        };
      })
    };
  }
};
