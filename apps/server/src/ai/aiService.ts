import { z } from 'zod';
import type { ServerEnv } from '../config/env.js';
import { makePairKey, type WordPairRepo } from '../db/wordPairRepo.js';

export type WordOrigin = 'ai' | 'builtin' | 'ai-fallback';

export interface ResolvedUndercoverWords {
  civilianWord: string;
  undercoverWord: string;
  category: string;
  wordOrigin: WordOrigin;
}

const aiWordPairSchema = z.object({
  civilianWord: z.string().trim().min(1).max(16),
  undercoverWord: z.string().trim().min(1).max(16),
  category: z.string().trim().min(1).max(20)
});

const RATE_WINDOW_MS = 60_000;
const MAX_CALLS_PER_ROOM_WINDOW = 6;

function extractJsonObject(rawText: string): unknown {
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

export class AiService {
  private readonly env: ServerEnv;
  private readonly repo: WordPairRepo;
  private readonly fetcher: typeof fetch;
  private readonly timeoutMs: number;
  private readonly roomRateMap = new Map<string, number[]>();

  constructor(
    env: ServerEnv,
    repo: WordPairRepo,
    options?: { fetcher?: typeof fetch; timeoutMs?: number }
  ) {
    this.env = env;
    this.repo = repo;
    this.fetcher = options?.fetcher ?? fetch;
    this.timeoutMs = options?.timeoutMs ?? 8000;
  }

  getStatus(): { configured: boolean; model: string; baseUrl: string } {
    return {
      configured: Boolean(this.env.aiApiKey.trim()),
      model: this.env.aiModel,
      baseUrl: this.env.aiBaseUrl
    };
  }

  private consumeRoomQuota(roomId: string, now = Date.now()): boolean {
    const timestamps = this.roomRateMap.get(roomId) ?? [];
    const recent = timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recent.length >= MAX_CALLS_PER_ROOM_WINDOW) {
      this.roomRateMap.set(roomId, recent);
      return false;
    }
    recent.push(now);
    this.roomRateMap.set(roomId, recent);
    return true;
  }

  private pickFromRepo(params: {
    theme: string;
    excludeKeys: Set<string>;
    origin: WordOrigin;
  }): ResolvedUndercoverWords {
    const picked = this.repo.pickWordPair({
      theme: params.theme,
      excludeKeys: params.excludeKeys
    });
    if (picked) {
      return {
        civilianWord: picked.civilianWord,
        undercoverWord: picked.undercoverWord,
        category: picked.category,
        wordOrigin: params.origin
      };
    }

    return {
      civilianWord: '珍珠奶茶',
      undercoverWord: '芝士奶盖',
      category: '日常饮品',
      wordOrigin: params.origin
    };
  }

  async resolveUndercoverWordPair(params: {
    roomId: string;
    wordSource: 'ai' | 'builtin';
    theme: string;
    excludeWords: string[];
    excludeKeys: Set<string>;
  }): Promise<ResolvedUndercoverWords> {
    const { roomId, wordSource, theme, excludeWords, excludeKeys } = params;

    if (wordSource !== 'ai' || !this.env.aiApiKey.trim()) {
      return this.pickFromRepo({ theme, excludeKeys, origin: 'builtin' });
    }

    if (!this.consumeRoomQuota(roomId)) {
      return this.pickFromRepo({ theme, excludeKeys, origin: 'ai-fallback' });
    }

    try {
      const generated = await this.requestUndercoverFromAi({
        theme,
        excludeWords,
        excludeKeys
      });

      this.repo.saveAiWordPair({
        civilianWord: generated.civilianWord,
        undercoverWord: generated.undercoverWord,
        category: generated.category,
        theme
      });

      return {
        ...generated,
        wordOrigin: 'ai'
      };
    } catch (err) {
      console.warn(
        '[XiGames AI] 卧底出词失败，已降级至本地精选词库:',
        err instanceof Error ? err.message : String(err)
      );
      return this.pickFromRepo({ theme, excludeKeys, origin: 'ai-fallback' });
    }
  }

  private async requestUndercoverFromAi(params: {
    theme: string;
    excludeWords: string[];
    excludeKeys: Set<string>;
  }): Promise<{ civilianWord: string; undercoverWord: string; category: string }> {
    const baseUrl = this.env.aiBaseUrl.replace(/\/+$/, '');
    const endpoint = `${baseUrl}/chat/completions`;
    const themeLabel = params.theme.trim() || '日常聚会热门';
    const recentExclude = params.excludeWords.slice(-20).join('、');

    const systemPrompt = [
      '你是中文聚会游戏《谁是卧底》的出题官。',
      '请生成一组非常适合 4-6 人线下聚会描述博弈的近似词对。',
      '要求：',
      '1. 两个词必须属于同一大类、日常常见且容易混淆，但存在可以含蓄描述的差异。',
      '2. 每个词长度控制在 2 到 10 个汉字或常见英文单词内，禁止两个词完全相同或互相包含。',
      '3. 严格仅输出一行合法 JSON，不要输出任何解释或额外文本，格式为：',
      '{"civilianWord":"平民词","undercoverWord":"卧底词","category":"所属分类"}'
    ].join('\n');

    const userPrompt = [
      `出题主题偏好：${themeLabel}`,
      recentExclude ? `本房间已用过以下词语，请务必避开：${recentExclude}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    const response = await this.fetcher(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.env.aiApiKey}`
      },
      body: JSON.stringify({
        model: this.env.aiModel,
        temperature: 0.9,
        max_tokens: 180,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      }),
      signal: AbortSignal.timeout(this.timeoutMs)
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('AI 响应内容为空');
    }

    const rawJson = extractJsonObject(content);
    const parsed = aiWordPairSchema.parse(rawJson);

    const w1 = parsed.civilianWord;
    const w2 = parsed.undercoverWord;
    if (w1.toLowerCase() === w2.toLowerCase() || w1.includes(w2) || w2.includes(w1)) {
      throw new Error('AI 返回词对过于重合');
    }
    if (params.excludeKeys.has(makePairKey(w1, w2))) {
      throw new Error('AI 返回词对与本房间历史重复');
    }

    return {
      civilianWord: w1,
      undercoverWord: w2,
      category: parsed.category
    };
  }
}
