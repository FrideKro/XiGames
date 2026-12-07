import type { AppDatabase } from './database.js';

export interface CodenamesWordRowRecord {
  id: number;
  word: string;
  theme: string;
  source: 'builtin' | 'ai';
}

interface CodenamesWordRow {
  id: number;
  word: string;
  theme: string;
  source: string;
  used_count: number;
}

const MAX_AI_ROWS = 2000;

function pickTierBatch<T extends { used_count: number }>(candidates: T[], count: number): T[] {
  if (candidates.length === 0 || count <= 0) return [];
  const selected: T[] = [];
  let cursor = 0;

  while (cursor < candidates.length && selected.length < count) {
    const tierUsed = candidates[cursor]!.used_count;
    let tierEnd = cursor + 1;
    while (tierEnd < candidates.length && candidates[tierEnd]!.used_count === tierUsed) {
      tierEnd += 1;
    }
    const tierSlice = candidates.slice(cursor, tierEnd);
    for (let i = tierSlice.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = tierSlice[i]!;
      tierSlice[i] = tierSlice[j]!;
      tierSlice[j] = tmp;
    }
    const need = count - selected.length;
    selected.push(...tierSlice.slice(0, need));
    cursor = tierEnd;
  }

  return selected;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export class CodenamesWordRepo {
  private readonly selectAllStmt: PreparedStmt;
  private readonly selectRecentWordsStmt: PreparedStmt;
  private readonly incUsedByWordStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    this.selectAllStmt = db.prepare(
      `SELECT id, word, theme, source, used_count
       FROM codenames_words
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectRecentWordsStmt = db.prepare(
      `SELECT word
       FROM codenames_words
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.incUsedByWordStmt = db.prepare(
      'UPDATE codenames_words SET used_count = used_count + 1 WHERE word = ?'
    );
    this.insertAiStmt = db.prepare(
      `INSERT OR IGNORE INTO codenames_words (
        word,
        theme,
        source,
        used_count,
        created_at
      ) VALUES (?, ?, 'ai', ?, ?)`
    );
    this.pruneAiStmt = db.prepare(
      `DELETE FROM codenames_words
       WHERE id IN (
         SELECT id FROM codenames_words WHERE source = 'ai' ORDER BY created_at DESC LIMIT -1 OFFSET ?
       )`
    );
    this.statsStmt = db.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
        SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
      FROM codenames_words`
    );
  }

  pickBoardWords(params: {
    count?: number;
    themes?: string[];
    excludeWords?: Set<string>;
  }): string[] {
    const needed = Math.max(1, Math.min(50, params.count ?? 25));
    const exclude = params.excludeWords ?? new Set<string>();
    const themeTokens = (params.themes ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);

    const limit = Math.min(600, Math.max(280, needed * 8 + exclude.size));
    const candidates = this.selectAllStmt.all(limit) as unknown as CodenamesWordRow[];
    const notExcluded = candidates.filter((r) => !exclude.has(r.word));

    const themeMatched =
      themeTokens.length > 0
        ? notExcluded.filter((r) => {
            const lowerTheme = r.theme.toLowerCase();
            return themeTokens.some((tok) => lowerTheme.includes(tok) || tok.includes(lowerTheme));
          })
        : notExcluded;

    const pickedRows: CodenamesWordRow[] = [];
    const seenWords = new Set<string>();

    const appendFrom = (pool: CodenamesWordRow[]) => {
      if (pickedRows.length >= needed) return;
      const filtered = pool.filter((r) => !seenWords.has(r.word));
      for (const row of pickTierBatch(filtered, needed - pickedRows.length)) {
        if (!seenWords.has(row.word)) {
          seenWords.add(row.word);
          pickedRows.push(row);
        }
      }
    };

    appendFrom(themeMatched);
    appendFrom(notExcluded);
    appendFrom(candidates);

    const words = pickedRows.map((r) => r.word);
    this.markUsed(words);
    return words;
  }

  insertAiWords(
    words: string[],
    theme: string,
    options?: { initialUsedCount?: number }
  ): number {
    if (words.length === 0) return 0;
    const now = Date.now();
    const cleanTheme = theme.trim() || '自定义主题';
    const initialUsedCount = options?.initialUsedCount ?? 1;
    let inserted = 0;

    for (const raw of words) {
      const cleanWord = raw.trim();
      if (!cleanWord) continue;
      const res = this.insertAiStmt.run(cleanWord, cleanTheme, initialUsedCount, now);
      if (Number(res.changes ?? 0) > 0) {
        inserted += 1;
      }
    }

    if (inserted > 0) {
      this.pruneAiStmt.run(MAX_AI_ROWS);
    }
    return inserted;
  }

  listRecentWords(limit = 40): string[] {
    const rows = this.selectRecentWordsStmt.all(limit) as unknown as Array<{ word: string }>;
    return rows.map((row) => row.word);
  }

  markUsed(words: string[]): void {
    for (const raw of words) {
      const w = raw.trim();
      if (w) {
        this.incUsedByWordStmt.run(w);
      }
    }
  }

  getStats(): { total: number; builtinCount: number; aiCount: number } {
    const row = this.statsStmt.get() as unknown as {
      total: number | null;
      builtin_count: number | null;
      ai_count: number | null;
    };

    return {
      total: Number(row?.total ?? 0),
      builtinCount: Number(row?.builtin_count ?? 0),
      aiCount: Number(row?.ai_count ?? 0)
    };
  }
}
