import { z } from 'zod';
import type {
  TabooHeadConfig,
  TruthOrDareChoice,
  TruthOrDareIntensity,
  TruthOrDareRelation
} from '@xigames/games';
import { normalizeWordGroup } from '../db/wordPairRepo.js';

export type ContentOrigin = 'ai' | 'builtin' | 'ai-fallback';

export interface ResolvedUndercoverWords {
  civilianWord: string;
  undercoverWord: string;
  groupKey?: string;
  category: string;
  wordOrigin: ContentOrigin;
}

export interface ResolvedTruthOrDarePrompt {
  choice: TruthOrDareChoice;
  relation: TruthOrDareRelation;
  intensity: TruthOrDareIntensity;
  options?: string[];
  text: string;
  origin: ContentOrigin;
}

export interface ResolvedOnuwRecap {
  text: string;
  origin: 'ai' | 'local';
}

export type WordBankKey =
  'wordPairs' | 'truthOrDarePrompts' | 'tabooCards' | 'codenamesWords' | 'fakeArtistWords';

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

export const aiTruthOrDareSchema = z.object({
  content: z.string().trim().min(6).max(120),
  choice: z.enum(['truth', 'dare']).optional(),
  relation: z.enum(['friends', 'besties', 'couple', 'drinking']).optional(),
  intensity: z.enum(['mild', 'flirt', 'spicy', 'intimate']).optional()
});

export const aiTruthGuessSchema = aiTruthOrDareSchema.extend({
  scene: z.enum(['both', 'online', 'offline']).optional(),
  options: z
    .array(z.string().trim().min(1).max(80))
    .min(2)
    .max(4)
    .refine((options) => new Set(options).size === options.length)
});

// 均可纯语音回答，线上和线下共用，按当前档位抽取。
export const truthGuessPool: Record<TruthOrDareIntensity, { text: string; options: string[] }[]> = {
  mild: [
    {
      text: '朋友聚餐散场时，你最可能是哪一种人？',
      options: ['张罗下一场', '悄悄先溜', '负责叫车', '留下算账']
    },
    {
      text: '饭桌上突然冷场，你通常会怎么办？',
      options: ['讲自己的糗事', '点名损老友', '埋头夹菜']
    },
    {
      text: '如果今晚全桌都抢着买单，你会怎么做？',
      options: ['提前结账', '抢两下就算了', '约好下次我请']
    },
    { text: '你最容易在哪件事上超预算？', options: ['吃喝', '旅行', '兴趣装备', '送礼'] }
  ],
  flirt: [
    {
      text: '前任半夜发来一句睡了吗，你第一反应是什么？',
      options: ['装睡', '直接问来意', '截图给死党', '拉黑']
    },
    {
      text: '你对喜欢的人最藏不住的表现是什么？',
      options: ['秒回消息', '故意抬杠', '找借口约见面']
    },
    { text: '暧昧期你最吃哪一种主动？', options: ['直接告白', '撒娇示弱', '记住小习惯'] },
    {
      text: '如果伴侣被人当面示好，你会怎么做？',
      options: ['当场宣示主权', '等对方处理', '回家再酸两句']
    }
  ],
  spicy: [
    {
      text: '如果你有一笔私房钱，最可能藏在哪里？',
      options: ['另开的银行卡', '电子钱包', '家里某个角落', '根本藏不住']
    },
    {
      text: '你最怕老朋友在伴侣面前抖出哪段黑历史？',
      options: ['追前任的糗事', '酒后失态', '消费瞒报', '吹过的牛']
    },
    {
      text: '伴侣突然问起一件贵价新玩意，你会怎么报价格？',
      options: ['照实说', '抹掉一个零', '说是抽奖送的']
    },
    {
      text: '微醺后你最容易给谁发出第二天想撤回的消息？',
      options: ['前任', '暗恋对象', '老板', '家族群']
    }
  ],
  intimate: [
    { text: '亲密时刻你更希望谁来掌握节奏？', options: ['自己主动', '对方主动', '轮流主导'] },
    { text: '伴侣哪种示爱方式最容易让你心动？', options: ['耳边情话', '突然拥吻', '长时间对视'] },
    {
      text: '你更愿意怎样告诉伴侣自己的亲密偏好？',
      options: ['直接说', '靠动作暗示', '发私密消息']
    },
    {
      text: '你最介意伴侣在亲热时做什么？',
      options: ['看手机', '提起前任', '突然讲笑话', '聊家务']
    }
  ]
};

export const aiTabooCardItemSchema = z.object({
  content: z.string().trim().min(2).max(24),
  kind: z.enum(['word', 'action']).default('word'),
  scene: z.string().trim().min(1).max(20).optional(),
  hint: z.string().trim().max(40).optional()
});

export const MAX_TABOO_CARDS = 28;

export const aiTabooListSchema = z.object({
  cards: z.array(aiTabooCardItemSchema).min(1).max(MAX_TABOO_CARDS)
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

export const aiTruthOrDareListSchema = z.object({
  prompts: z.array(aiTruthOrDareSchema).min(1).max(20)
});

export const TOD_RELATION_DESC: Record<TruthOrDareRelation, string> = {
  friends:
    '饭局熟人聚会（玩家均为成年人或已婚好友，热衷八卦、社交黑历史、婚恋吐槽与酒桌互损，无需保守）',
  besties:
    '老友死党局（极熟好友或夫妻同场，敢聊私房钱、伴侣吐槽、前任往事、社死断片与毒舌互坑，尺度放得开）',
  couple: '夫妻情侣局（成年伴侣或已婚夫妻，直球调情、亲密互动、感官挑逗与无保留私密坦白）',
  drinking: '微醺酒局（成年人喝酒起哄、罚酒交杯、酒后吐真言、荤素搭配与高能大冒险，气氛炸裂）'
};

export const TOD_INTENSITY_DESC: Record<TruthOrDareIntensity, string> = {
  mild: '一档 · 饭局热身（成年人轻松八卦、社交消费趣事与轻度酒桌互损/小罚酒，自然好玩但不幼稚）',
  flirt: '二档 · 微醺撩拨（前任与初恋往事、暧昧试探、伴侣吃醋八卦、眼神/耳语/交杯等轻辣互动）',
  spicy:
    '三档 · 熟人高能（荤素搭配、私房钱与婚后瞒报、断片社死黑历史、翻手机/发肉麻消息/大胆挑战，拒答可自罚一杯）',
  intimate:
    '四档 · 深夜放飞（成年人重口直白两性话题、床第偏好与翻车经历、敏感点与幻想坦白、高能感官大冒险，无需扭捏保守）'
};

export const aiWavelengthSchema = z.object({
  spectrums: z
    .array(
      z.object({
        left: z.string().trim().min(1).max(12),
        right: z.string().trim().min(1).max(12),
        category: z.string().trim().max(12).optional()
      })
    )
    .min(1)
});

export const MAX_COMPLETION_BUDGET_MS = 120_000;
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

export function parseJson<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>): (text: string) => T {
  return (text) => schema.parse(extractJsonValue(text));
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
