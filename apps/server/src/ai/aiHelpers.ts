import { z } from 'zod';
import type {
  TabooHeadConfig,
  TruthOrDareChoice,
  TruthOrDareIntensity,
  TruthOrDareRelation
} from '@xigames/games';
import type { BluffQuestionCategory } from '../db/seedBluffQuestions.js';
import type { SoupGenre } from '../db/seedTurtleSoups.js';
import { normalizeWordGroup } from '../db/wordPairRepo.js';

export type ContentOrigin = 'ai' | 'builtin' | 'ai-fallback';

export interface ResolvedUndercoverWords {
  civilianWord: string;
  undercoverWord: string;
  groupKey?: string;
  category: string;
  wordOrigin: ContentOrigin;
}

export interface ResolvedTurtleSoup {
  title: string;
  surface: string;
  truth: string;
  keyClues: string[];
  genre: SoupGenre;
  origin: ContentOrigin;
}

export type SoupVerdict = 'yes' | 'no' | 'irrelevant' | 'partial';

export interface JudgeSoupResult {
  verdict: SoupVerdict;
  reply: string;
  matchedClue?: string;
  usedAi: boolean;
}

export interface EvaluateSoupGuessResult {
  solved: boolean;
  score: number;
  feedback: string;
  usedAi: boolean;
}

export interface ResolvedBluffQuestions {
  questions: Array<{
    promptTitle: string;
    question: string;
    realAnswer: string;
    questionType: BluffQuestionCategory;
  }>;
  origin: ContentOrigin;
}

export interface ResolvedTruthOrDarePrompt {
  choice: TruthOrDareChoice;
  relation: TruthOrDareRelation;
  intensity: TruthOrDareIntensity;
  text: string;
  origin: ContentOrigin;
}

export interface ResolvedOnuwRecap {
  text: string;
  origin: 'ai' | 'local';
}

export type WordBankKey =
  | 'wordPairs'
  | 'turtleSoups'
  | 'bluffQuestions'
  | 'truthOrDarePrompts'
  | 'tabooCards'
  | 'codenamesWords'
  | 'fakeArtistWords';

export interface ExpandWordBankParams {
  bank: WordBankKey;
  count: number;
  theme?: string;
  questionType?: 'mixed' | 'rare-word' | 'trivia';
  choice?: 'mixed' | 'truth' | 'dare';
  relation?: 'all' | TruthOrDareRelation;
  intensity?: 'mixed' | TruthOrDareIntensity;
  cardMode?: TabooHeadConfig['cardMode'];
}

export interface ExpandWordBankResult {
  bank: WordBankKey;
  requestedCount: number;
  generatedCount: number;
  insertedCount: number;
  duplicateCount: number;
  preview: string[];
  stats: {
    total: number;
    builtinCount: number;
    aiCount: number;
  };
}

export class AiServiceError extends Error {
  readonly code: 'AI_NOT_CONFIGURED' | 'AI_RATE_LIMITED' | 'AI_UPSTREAM_ERROR';

  constructor(
    code: 'AI_NOT_CONFIGURED' | 'AI_RATE_LIMITED' | 'AI_UPSTREAM_ERROR',
    message: string
  ) {
    super(message);
    this.name = 'AiServiceError';
    this.code = code;
  }
}

export const aiWordPairSchema = z.union([
  z.object({
    words: z.array(z.string().trim().min(1).max(16)).min(2).max(6),
    category: z.string().trim().min(1).max(20)
  }),
  z.object({
    civilianWord: z.string().trim().min(1).max(16),
    undercoverWord: z.string().trim().min(1).max(16),
    category: z.string().trim().min(1).max(20)
  })
]);

export function extractWordsFromAiSchema(item: z.infer<typeof aiWordPairSchema>): string[] {
  const raw = 'words' in item ? item.words : [item.civilianWord, item.undercoverWord];
  return normalizeWordGroup(raw).slice(0, 6);
}

export const aiTurtleSoupSchema = z.object({
  title: z.string().trim().min(2).max(24),
  surface: z.string().trim().min(12).max(260),
  truth: z.string().trim().min(12).max(400),
  keyClues: z.array(z.string().trim().min(2).max(80)).min(2).max(5),
  genre: z.enum(['classic', 'urban', 'thriller', 'comedy']).optional()
});

export const aiSoupGuessSchema = z.object({
  solved: z.boolean(),
  score: z.number().min(0).max(100),
  feedback: z.string().trim().min(2).max(160)
});

export const aiBluffQuestionSchema = z.object({
  promptTitle: z.string().trim().min(2).max(20),
  question: z.string().trim().min(6).max(120),
  realAnswer: z.string().trim().min(4).max(60),
  questionType: z.enum(['rare-word', 'trivia']).default('trivia')
});

export const aiBluffListSchema = z.object({
  questions: z.array(aiBluffQuestionSchema).min(1).max(10)
});

export const aiTruthOrDareSchema = z.object({
  content: z.string().trim().min(6).max(120)
});

export const aiTabooCardItemSchema = z.object({
  content: z.string().trim().min(2).max(24),
  kind: z.enum(['word', 'action']).default('word'),
  scene: z.string().trim().min(1).max(20).optional(),
  hint: z.string().trim().max(40).optional()
});

export const aiTabooListSchema = z.object({
  cards: z.array(aiTabooCardItemSchema).min(1).max(24)
});

export const aiCodenamesWordsSchema = z.object({
  words: z.array(z.string().trim().min(1).max(16)).min(5).max(40),
  themeLabel: z.string().trim().max(40).optional()
});

export const aiCodenamesClueCheckSchema = z.object({
  valid: z.boolean(),
  reason: z.string().trim().max(120).optional()
});

export const aiFakeArtistWordSchema = z.object({
  word: z.string().trim().min(1).max(16),
  category: z.string().trim().min(1).max(20)
});

export const aiFakeArtistSimilarPairSchema = z.object({
  word: z.string().trim().min(1).max(16),
  fakeWord: z.string().trim().min(1).max(16),
  category: z.string().trim().min(1).max(20)
});

export const aiFakeArtistGuessJudgeSchema = z.object({
  correct: z.boolean(),
  feedback: z.string().trim().max(80).optional()
});

export const aiFakeArtistWordListSchema = z.object({
  words: z
    .array(
      z.object({
        word: z.string().trim().min(1).max(16),
        category: z.string().trim().min(1).max(20)
      })
    )
    .min(1)
    .max(30)
});

export const aiWordPairListSchema = z.object({
  pairs: z.array(aiWordPairSchema).min(1).max(20)
});

export const aiTurtleSoupListSchema = z.object({
  soups: z.array(aiTurtleSoupSchema).min(1).max(8)
});

export const aiTruthOrDareBatchItemSchema = z.object({
  content: z.string().trim().min(6).max(120),
  choice: z.enum(['truth', 'dare']).optional(),
  relation: z.enum(['friends', 'besties', 'couple', 'drinking']).optional(),
  intensity: z.enum(['mild', 'flirt', 'spicy', 'intimate']).optional()
});

export const aiTruthOrDareListSchema = z.object({
  prompts: z.array(aiTruthOrDareBatchItemSchema).min(1).max(20)
});

export const TOD_RELATION_DESC: Record<TruthOrDareRelation, string> = {
  friends: '普通朋友聚会（轻松破冰、不尴尬、不冒犯）',
  besties: '熟人死党局（幽默互损、回忆黑历史、互动感强）',
  couple: '情侣升温局（甜蜜互动、默契考验、轻微心动感）',
  drinking: '微醺酒局（气氛热烈、搞怪放开、适合现场互动）'
};

export const TOD_INTENSITY_DESC: Record<TruthOrDareIntensity, string> = {
  mild: '温和轻松（日常破冰、轻松自然、不涉及隐私底线）',
  flirt: '推拉调情（暧昧试探、轻度撩人、拉近心理与眼神距离）',
  spicy: '热辣挑逗（高能真心话、明显感官与心跳互动，张力十足但不低俗）',
  intimate: '深夜两性（亲密情侣专属、探索两性偏好与感官升温，高级克制且尊重边界）'
};

export const RATE_WINDOW_MS = 60_000;
export const GLOBAL_RATE_WINDOW_MS = 60 * 60 * 1000;
export const MAX_GENERATION_PER_WINDOW = 6;
export const MAX_JUDGE_PER_WINDOW = 30;
export const MAX_GLOBAL_AI_PER_HOUR = 300;
export const MAX_COMPLETION_RESPONSE_BYTES = 256 * 1024;
export const MAX_STREAM_TOTAL_BYTES = 128 * 1024;
export const MAX_STREAM_LINE_BYTES = 32 * 1024;
export const STREAM_DELTA_THROTTLE_MS = 60;

export function sanitizePromptInput(text: string, maxLen: number): string {
  return (
    text
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
      .replace(/[<>]/g, (ch) => (ch === '<' ? '＜' : '＞'))
      .trim()
      .slice(0, maxLen)
  );
}

export function extractJsonValue(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1]!.trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('AI 返回内容不是合法 JSON');
  }
}

export function normalizeVerdict(raw: string): SoupVerdict {
  const v = raw.trim().toLowerCase();
  if (v === 'yes' || (v.includes('是') && !v.includes('不是') && !v.includes('部分'))) return 'yes';
  if (v === 'partial' || v.includes('部分') || v.includes('接近')) return 'partial';
  if (v === 'irrelevant' || v.includes('无关')) return 'irrelevant';
  if (v === 'no' || v.includes('否') || v.includes('不是')) return 'no';
  return 'irrelevant';
}

export function parseJudgeOutput(
  rawText: string,
  knownClues: string[]
): { verdict: SoupVerdict; reply: string; matchedClue?: string } {
  const trimmed = rawText.trim();

  if (trimmed.startsWith('{') || trimmed.includes('```json')) {
    try {
      const obj = extractJsonValue(trimmed) as {
        verdict?: unknown;
        reply?: unknown;
        matchedClue?: unknown;
      };
      const verdict = normalizeVerdict(String(obj.verdict ?? 'irrelevant'));
      const reply = String(obj.reply ?? '').trim() || '请换个方向继续提问。';
      const clueRaw = typeof obj.matchedClue === 'string' ? obj.matchedClue.trim() : '';
      return {
        verdict,
        reply: reply.slice(0, 80),
        ...(clueRaw && clueRaw.toUpperCase() !== 'NONE' ? { matchedClue: clueRaw } : {})
      };
    } catch {
      // fall through to line parser
    }
  }

  let verdictRaw = '';
  let clueRaw = '';
  let replyRaw = '';

  const lines = trimmed.split(/\r?\n/);
  for (const line of lines) {
    const upper = line.trim();
    if (/^VERDICT\s*[:：]/i.test(upper)) {
      verdictRaw = upper.replace(/^VERDICT\s*[:：]/i, '').trim();
    } else if (/^CLUE\s*[:：]/i.test(upper)) {
      clueRaw = upper.replace(/^CLUE\s*[:：]/i, '').trim();
    } else if (/^REPLY\s*[:：]/i.test(upper)) {
      replyRaw = upper.replace(/^REPLY\s*[:：]/i, '').trim();
    } else if (replyRaw) {
      replyRaw = `${replyRaw} ${upper}`.trim();
    }
  }

  const verdict = normalizeVerdict(verdictRaw || trimmed);
  const reply = (
    replyRaw ||
    trimmed.replace(/VERDICT.*|CLUE.*/gi, '').trim() ||
    '继续推理！'
  ).slice(0, 80);

  let matchedClue: string | undefined;
  if (clueRaw && clueRaw.toUpperCase() !== 'NONE' && clueRaw !== '无') {
    matchedClue = knownClues.find((c) => c.includes(clueRaw) || clueRaw.includes(c)) ?? clueRaw;
  }

  return {
    verdict,
    reply,
    ...(matchedClue ? { matchedClue } : {})
  };
}

export function extractBigrams(text: string): Set<string> {
  const clean = text.replace(/[\s，。？！、：“”"'（）()《》【】[\],.!?:;]/g, '').toLowerCase();
  const grams = new Set<string>();
  for (let i = 0; i < clean.length - 1; i += 1) {
    grams.add(clean.slice(i, i + 2));
  }
  return grams;
}

export function localKeywordOverlap(query: string, target: string): number {
  const qGrams = extractBigrams(query);
  const tGrams = extractBigrams(target);
  if (qGrams.size === 0 || tGrams.size === 0) return 0;
  let hits = 0;
  for (const g of qGrams) {
    if (tGrams.has(g)) hits += 1;
  }
  return hits;
}
