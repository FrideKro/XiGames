import { z } from 'zod';
import type { GameConfigField, GameMeta, GameModule } from '@xigames/shared';

export const bluffConfigSchema = z.object({
  rounds: z.number().int().min(1).max(8).default(3),
  questionType: z.enum(['mixed', 'rare-word', 'trivia']).default('mixed'),
  writeSeconds: z.number().int().min(20).max(120).default(45)
});

export type BluffConfig = z.infer<typeof bluffConfigSchema>;
export type BluffOrigin = 'ai' | 'builtin' | 'ai-fallback';
export type BluffStage = 'writing' | 'voting' | 'round-result' | 'finished';

export interface BluffQuestionItem {
  promptTitle: string;
  question: string;
  realAnswer: string;
  questionType: 'rare-word' | 'trivia';
}

export interface BluffInitSeed {
  questions: BluffQuestionItem[];
  origin: BluffOrigin;
}

export interface BluffOptionInternal {
  optionId: string;
  text: string;
  isTruth: boolean;
  authorIds: string[];
}

export interface BluffRoundSummary {
  round: number;
  promptTitle: string;
  question: string;
  realAnswer: string;
  options: Array<{
    optionId: string;
    text: string;
    isTruth: boolean;
    authorIds: string[];
    voterIds: string[];
  }>;
  scoreDeltas: Record<string, number>;
}

export interface BluffLeaderboardItem {
  playerId: string;
  score: number;
  fooledCount: number;
}

export interface BluffServerState {
  stage: BluffStage;
  origin: BluffOrigin;
  currentRound: number;
  totalRounds: number;
  writeSeconds: number;
  phaseEndsAt: number;
  questions: BluffQuestionItem[];
  submissions: Record<string, string>;
  options: BluffOptionInternal[];
  votes: Record<string, string>;
  scores: Record<string, number>;
  fooledCounts: Record<string, number>;
  lastRoundSummary: BluffRoundSummary | null;
  history: BluffRoundSummary[];
  leaderboard: BluffLeaderboardItem[];
  bestBlufferIds: string[];
  startedAt: number;
}

export interface BluffClientState {
  kind: 'bluff';
  stage: BluffStage;
  origin: BluffOrigin;
  currentRound: number;
  totalRounds: number;
  writeSeconds: number;
  phaseEndsAt: number;
  promptTitle: string;
  promptQuestion: string;
  submittedPlayerIds: string[];
  mySubmission: string | null;
  votingOptions: Array<{
    optionId: string;
    text: string;
    isMine: boolean;
  }>;
  votedPlayerIds: string[];
  myVoteOptionId: string | null;
  scores: Record<string, number>;
  lastRoundSummary: BluffRoundSummary | null;
  history: BluffRoundSummary[];
  leaderboard?: BluffLeaderboardItem[];
  bestBlufferIds?: string[];
}

export type BluffAction =
  | { type: 'submit-bluff'; payload?: { text?: unknown } }
  | { type: 'lock-writing'; payload?: unknown }
  | { type: 'submit-vote'; payload?: { optionId?: unknown } }
  | { type: 'finalize-voting'; payload?: unknown }
  | { type: 'next-round'; payload?: unknown };

const FALLBACK_QUESTIONS: BluffQuestionItem[] = [
  {
    promptTitle: '生僻古词释义',
    question: '古汉语中的「叆叇（ài dài）」是什么意思？',
    realAnswer: '形容云彩很厚、浓云蔽日昏暗的样子。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '离谱冷知识',
    question: '章鱼一共有几颗心脏，它的血液是什么颜色的？',
    realAnswer: '有三颗心脏，血液因为含铜呈蓝色。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '刚出生的袋熊（Wombat）拉出的粪便最显著的特点是什么？',
    realAnswer: '是极其规整的小正方体方块形状。',
    questionType: 'trivia'
  }
];

function normalizeText(text: string): string {
  return text.replace(/[\s，。？！、,.!?:;"'“”‘’()（）]/g, '').toLowerCase();
}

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

function parseSeed(seed: unknown, rounds: number): BluffInitSeed {
  if (seed && typeof seed === 'object') {
    const s = seed as Partial<BluffInitSeed>;
    if (Array.isArray(s.questions) && s.questions.length > 0) {
      const valid = s.questions.filter(
        (q): q is BluffQuestionItem =>
          Boolean(q) &&
          typeof q.question === 'string' &&
          typeof q.realAnswer === 'string' &&
          typeof q.promptTitle === 'string'
      );
      if (valid.length > 0) {
        return {
          questions: valid.slice(0, rounds),
          origin:
            s.origin === 'ai' || s.origin === 'ai-fallback' || s.origin === 'builtin'
              ? s.origin
              : 'builtin'
        };
      }
    }
  }
  return {
    questions: FALLBACK_QUESTIONS.slice(0, rounds),
    origin: 'builtin'
  };
}

function buildVotingOptions(
  submissions: Record<string, string>,
  realAnswer: string
): BluffOptionInternal[] {
  const grouped = new Map<string, { text: string; authorIds: string[]; isTruth: boolean }>();
  const truthKey = normalizeText(realAnswer);
  grouped.set(truthKey, { text: realAnswer, authorIds: [], isTruth: true });

  for (const [playerId, rawText] of Object.entries(submissions)) {
    const clean = rawText.trim();
    if (!clean) continue;
    const key = normalizeText(clean);
    if (!key) continue;
    const existing = grouped.get(key);
    if (existing) {
      if (!existing.authorIds.includes(playerId)) {
        existing.authorIds.push(playerId);
      }
    } else {
      grouped.set(key, { text: clean, authorIds: [playerId], isTruth: false });
    }
  }

  const list = shuffle([...grouped.values()]);
  return list.map((item, idx) => ({
    optionId: `opt_${idx + 1}`,
    text: item.text,
    isTruth: item.isTruth,
    authorIds: item.authorIds
  }));
}

function settleRound(state: BluffServerState): {
  nextState: BluffServerState;
  toast: { level: 'info' | 'warn' | 'error' | 'success'; message: string };
} {
  const currentQ = state.questions[state.currentRound - 1] ?? FALLBACK_QUESTIONS[0]!;
  const scoreDeltas: Record<string, number> = {};
  const nextScores = { ...state.scores };
  const nextFooled = { ...state.fooledCounts };

  for (const pid of Object.keys(nextScores)) {
    scoreDeltas[pid] = 0;
  }

  const votersByOption = new Map<string, string[]>();
  for (const opt of state.options) {
    votersByOption.set(opt.optionId, []);
  }

  for (const [voterId, optionId] of Object.entries(state.votes)) {
    const opt = state.options.find((o) => o.optionId === optionId);
    if (!opt || opt.authorIds.includes(voterId)) continue;
    votersByOption.get(optionId)?.push(voterId);

    if (opt.isTruth) {
      scoreDeltas[voterId] = (scoreDeltas[voterId] ?? 0) + 2;
      nextScores[voterId] = (nextScores[voterId] ?? 0) + 2;
    } else {
      for (const authorId of opt.authorIds) {
        scoreDeltas[authorId] = (scoreDeltas[authorId] ?? 0) + 1;
        nextScores[authorId] = (nextScores[authorId] ?? 0) + 1;
        nextFooled[authorId] = (nextFooled[authorId] ?? 0) + 1;
      }
    }
  }

  const summary: BluffRoundSummary = {
    round: state.currentRound,
    promptTitle: currentQ.promptTitle,
    question: currentQ.question,
    realAnswer: currentQ.realAnswer,
    options: state.options.map((opt) => ({
      optionId: opt.optionId,
      text: opt.text,
      isTruth: opt.isTruth,
      authorIds: opt.authorIds,
      voterIds: votersByOption.get(opt.optionId) ?? []
    })),
    scoreDeltas
  };

  return {
    nextState: {
      ...state,
      stage: 'round-result',
      scores: nextScores,
      fooledCounts: nextFooled,
      lastRoundSummary: summary,
      history: [...state.history, summary]
    },
    toast: {
      level: 'info',
      message: `第 ${state.currentRound} 轮揭晓完毕！`
    }
  };
}

export const bluffMeta: GameMeta = {
  id: 'bluff',
  name: '瞎掰王',
  category: 'party',
  tagline: '针对冷门词条匿名编造假解释骗投票，混入真答案后互猜得分',
  description:
    '面对极度冷门的生僻词或离谱冷知识，全员匿名编造「看起来最像真的」解释，系统混入真答案后乱序投票，选对 +2 分、每骗到一人 +1 分',
  minPlayers: 3,
  maxPlayers: 10,
  estimatedMinutes: '10-15 分钟',
  tags: ['爆笑破冰', '匿名创作', '计分排行'],
  aiPowered: true,
  status: 'ready'
};

export const bluffConfigFields: GameConfigField[] = [
  {
    key: 'rounds',
    label: '总轮数',
    description: '每轮公布一题并匿名编造投票，结束后按总分排行',
    type: 'number',
    min: 1,
    max: 8,
    step: 1
  },
  {
    key: 'questionType',
    label: '题库类型',
    description: '决定本局出题偏向生僻冷词、冷知识或混合抽取',
    type: 'select',
    options: [
      { label: '冷词 + 冷知识混合', value: 'mixed' },
      { label: '生僻冷词释义', value: 'rare-word' },
      { label: '离谱冷知识问答', value: 'trivia' }
    ]
  },
  {
    key: 'writeSeconds',
    label: '每轮编造参考计时（秒）',
    description: '每轮匿名编写假答案的参考倒计时',
    type: 'number',
    min: 20,
    max: 120,
    step: 5
  }
];

export const bluffModule: GameModule<BluffConfig, BluffServerState, BluffClientState, BluffAction> =
  {
    meta: bluffMeta,
    configSchema: bluffConfigSchema,
    defaultConfig: bluffConfigSchema.parse({}),
    configFields: bluffConfigFields,

    createInitialState({ players, config, now, seed }) {
      const parsedSeed = parseSeed(seed, config.rounds);
      const totalRounds = Math.max(1, Math.min(config.rounds, parsedSeed.questions.length));
      const scores: Record<string, number> = {};
      const fooledCounts: Record<string, number> = {};
      for (const p of players) {
        scores[p.id] = 0;
        fooledCounts[p.id] = 0;
      }

      return {
        stage: 'writing',
        origin: parsedSeed.origin,
        currentRound: 1,
        totalRounds,
        writeSeconds: config.writeSeconds,
        phaseEndsAt: now + config.writeSeconds * 1000,
        questions: parsedSeed.questions.slice(0, totalRounds),
        submissions: {},
        options: [],
        votes: {},
        scores,
        fooledCounts,
        lastRoundSummary: null,
        history: [],
        leaderboard: [],
        bestBlufferIds: [],
        startedAt: now
      };
    },

    reduce(state, action, context) {
      if (state.stage === 'finished') {
        return { state };
      }

      const currentQ = state.questions[state.currentRound - 1] ?? FALLBACK_QUESTIONS[0]!;

      switch (action.type) {
        case 'submit-bluff': {
          if (state.stage !== 'writing') {
            return { state, toast: { level: 'warn', message: '当前不在编造阶段' } };
          }
          const rawText =
            action.payload && typeof action.payload === 'object'
              ? String((action.payload as { text?: unknown }).text ?? '').trim()
              : '';
          if (!rawText || normalizeText(rawText).length === 0) {
            return { state, toast: { level: 'warn', message: '请填写有效的胡编答案' } };
          }
          const clipped = rawText.slice(0, 80);
          if (normalizeText(clipped) === normalizeText(currentQ.realAnswer)) {
            return {
              state,
              toast: {
                level: 'warn',
                message: '你的答案竟然与真实答案几乎一模一样！请换一种编法'
              }
            };
          }

          const nextSubmissions = {
            ...state.submissions,
            [context.playerId]: clipped
          };

          const allSubmitted = context.players.every((p) => Boolean(nextSubmissions[p.id]));
          if (allSubmitted) {
            const options = buildVotingOptions(nextSubmissions, currentQ.realAnswer);
            return {
              state: {
                ...state,
                stage: 'voting',
                submissions: nextSubmissions,
                options,
                votes: {}
              },
              toast: { level: 'info', message: '全员提交完成！真假答案已混洗，请投票选出真答案' }
            };
          }

          return {
            state: {
              ...state,
              submissions: nextSubmissions
            }
          };
        }

        case 'lock-writing': {
          if (!context.isAdmin) {
            return { state, toast: { level: 'warn', message: '仅房主可结束编造阶段' } };
          }
          if (state.stage !== 'writing') {
            return { state };
          }
          if (Object.keys(state.submissions).length === 0) {
            return {
              state,
              toast: { level: 'warn', message: '至少需要 1 名玩家提交答案后再开启投票' }
            };
          }
          const options = buildVotingOptions(state.submissions, currentQ.realAnswer);
          return {
            state: {
              ...state,
              stage: 'voting',
              options,
              votes: {}
            },
            toast: { level: 'info', message: '编造已结束，请投票猜猜哪个是真答案！' }
          };
        }

        case 'submit-vote': {
          if (state.stage !== 'voting') {
            return { state, toast: { level: 'warn', message: '当前不在投票阶段' } };
          }
          const optionId =
            action.payload && typeof action.payload === 'object'
              ? String((action.payload as { optionId?: unknown }).optionId ?? '')
              : '';

          const targetOption = state.options.find((o) => o.optionId === optionId);
          if (!targetOption) {
            return { state, toast: { level: 'warn', message: '无效的选项' } };
          }
          if (targetOption.authorIds.includes(context.playerId)) {
            return { state, toast: { level: 'warn', message: '不能投票给自己写的答案！' } };
          }

          const nextVotes = {
            ...state.votes,
            [context.playerId]: optionId
          };

          const updatedState: BluffServerState = {
            ...state,
            votes: nextVotes
          };

          const eligibleVoters = context.players.filter((p) =>
            state.options.some((opt) => !opt.authorIds.includes(p.id))
          );
          const allVoted = eligibleVoters.every((p) => Boolean(nextVotes[p.id]));
          if (allVoted) {
            const settled = settleRound(updatedState);
            return {
              state: settled.nextState,
              toast: settled.toast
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
          const settled = settleRound(state);
          return {
            state: settled.nextState,
            toast: settled.toast
          };
        }

        case 'next-round': {
          if (!context.isAdmin) {
            return { state, toast: { level: 'warn', message: '仅房主可进入下一轮' } };
          }
          if (state.stage !== 'round-result') {
            return { state };
          }

          if (state.currentRound >= state.totalRounds) {
            const leaderboard: BluffLeaderboardItem[] = Object.keys(state.scores)
              .map((pid) => ({
                playerId: pid,
                score: state.scores[pid] ?? 0,
                fooledCount: state.fooledCounts[pid] ?? 0
              }))
              .sort((a, b) => b.score - a.score || b.fooledCount - a.fooledCount);

            let maxFooled = 0;
            for (const item of leaderboard) {
              if (item.fooledCount > maxFooled) maxFooled = item.fooledCount;
            }
            const bestBlufferIds =
              maxFooled > 0
                ? leaderboard.filter((x) => x.fooledCount === maxFooled).map((x) => x.playerId)
                : [];

            return {
              state: {
                ...state,
                stage: 'finished',
                leaderboard,
                bestBlufferIds
              },
              ended: true,
              toast: { level: 'success', message: '所有轮次结束，最终排行榜已揭晓！' }
            };
          }

          const nextRound = state.currentRound + 1;
          return {
            state: {
              ...state,
              stage: 'writing',
              currentRound: nextRound,
              phaseEndsAt: context.now + state.writeSeconds * 1000,
              submissions: {},
              options: [],
              votes: {}
            },
            toast: { level: 'info', message: `第 ${nextRound} 轮开始，请看新题开始编造！` }
          };
        }

        default:
          return { state };
      }
    },

    projectState(state, playerId) {
      const currentQ = state.questions[state.currentRound - 1] ?? FALLBACK_QUESTIONS[0]!;

      const clientState: BluffClientState = {
        kind: 'bluff',
        stage: state.stage,
        origin: state.origin,
        currentRound: state.currentRound,
        totalRounds: state.totalRounds,
        writeSeconds: state.writeSeconds,
        phaseEndsAt: state.phaseEndsAt,
        promptTitle: currentQ.promptTitle,
        promptQuestion: currentQ.question,
        submittedPlayerIds: Object.keys(state.submissions),
        mySubmission: state.submissions[playerId] ?? null,
        votingOptions:
          state.stage === 'voting'
            ? state.options.map((o) => ({
                optionId: o.optionId,
                text: o.text,
                isMine: o.authorIds.includes(playerId)
              }))
            : [],
        votedPlayerIds: Object.keys(state.votes),
        myVoteOptionId: state.votes[playerId] ?? null,
        scores: state.scores,
        lastRoundSummary:
          state.stage === 'round-result' || state.stage === 'finished'
            ? state.lastRoundSummary
            : null,
        history: state.history
      };

      if (state.stage === 'finished') {
        clientState.leaderboard = state.leaderboard;
        clientState.bestBlufferIds = state.bestBlufferIds;
      }

      return clientState;
    },

    extractRecordSummary(state, players) {
      if (state.stage !== 'finished') {
        return null;
      }

      const topScore = state.leaderboard[0]?.score ?? 0;
      const topScorerIds = state.leaderboard
        .filter((item) => item.score === topScore)
        .map((item) => item.playerId);
      const topScorerNames = topScorerIds
        .map((id) => players.find((p) => p.id === id)?.name)
        .filter((n): n is string => Boolean(n));
      const bestNames = state.bestBlufferIds
        .map((id) => players.find((p) => p.id === id)?.name)
        .filter((n): n is string => Boolean(n));

      const blufferSuffix =
        bestNames.length > 0 && bestNames.join('、') !== topScorerNames.join('、')
          ? `｜最佳瞎掰王：${bestNames.join('、')}`
          : '';
      const winnerSummary =
        topScorerNames.length > 0
          ? `${topScorerNames.join('、')} 夺魁（${topScore} 分）${blufferSuffix}`
          : '全员完赛';

      const firstTitle = state.history[0]?.promptTitle;
      const topicSummary = firstTitle
        ? `共 ${state.history.length} 轮脑洞题（含《${firstTitle}》）`
        : `共 ${state.history.length} 轮脑洞题`;

      const playerRows = players.map((p) => {
        const score = state.scores[p.id] ?? 0;
        const fooledCount = state.fooledCounts[p.id] ?? 0;
        const isWinner = topScorerIds.includes(p.id);
        const isBestBluffer = state.bestBlufferIds.includes(p.id);
        return {
          playerSeatId: p.id,
          roleLabel: isWinner ? '总分冠军' : isBestBluffer ? '最佳瞎掰王' : '编剧玩家',
          score,
          isWinner,
          detail: { fooledCount }
        };
      });

      return {
        winnerSummary,
        topicSummary,
        result: {
          totalRounds: state.totalRounds,
          origin: state.origin,
          bestBlufferIds: state.bestBlufferIds,
          questions: state.history.map((h) => ({
            round: h.round,
            promptTitle: h.promptTitle,
            question: h.question,
            realAnswer: h.realAnswer
          })),
          leaderboard: state.leaderboard
        },
        players: playerRows
      };
    }
  };
