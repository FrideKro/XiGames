import type { AppDatabase } from './database.js';

export interface CodenamesWordRowRecord {
  id: number;
  word: string;
  theme: string;
  source: 'builtin' | 'ai';
}

const MAX_AI_ROWS = 2000;

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export class CodenamesWordRepo {
  private readonly selectWordsStmt: PreparedStmt;
  private readonly selectRecentWordsStmt: PreparedStmt;
  private readonly incUsedByWordStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    this.selectWordsStmt = db.prepare(
      `SELECT word
       FROM codenames_words
       WHERE word NOT IN (SELECT value FROM json_each($exclude))
         AND ($tokens IS NULL OR EXISTS (
           SELECT 1 FROM json_each($tokens)
           WHERE instr(lower(theme), value) > 0 OR instr(value, lower(theme)) > 0
         ))
       ORDER BY used_count ASC, random()
       LIMIT $limit`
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

    const words: string[] = [];
    const append = (tokens: string[] | null, exclusions: Set<string>) => {
      if (words.length >= needed) return;
      const rows = this.selectWordsStmt.all({
        tokens: tokens && JSON.stringify(tokens),
        exclude: JSON.stringify([...exclusions, ...words]),
        limit: needed - words.length
      });
      for (const row of rows) words.push(String(row.word));
    };

    // 主题不足再从通用池补齐，只有全库耗尽才放开历史排除，始终排除本局已选词
    if (themeTokens.length) append(themeTokens, exclude);
    append(null, exclude);
    if (exclude.size) append(null, new Set());

    this.markUsed(words);
    return words;
  }

  insertAiWords(words: string[], theme: string, options?: { initialUsedCount?: number }): number {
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
