import type { AppDatabase } from './database.js';

export interface FakeArtistWordRowRecord {
  id: number;
  word: string;
  category: string;
  source: 'builtin' | 'ai';
}

interface FakeArtistWordRow {
  id: number;
  word: string;
  category: string;
  source: string;
  used_count: number;
}

const MAX_AI_ROWS = 2000;

function pickRandomFromTopTier<T extends { used_count: number }>(candidates: T[]): T | null {
  if (candidates.length === 0) return null;
  const minUsed = candidates[0]!.used_count;
  const topTier = candidates.filter((c) => c.used_count === minUsed);
  return topTier[Math.floor(Math.random() * topTier.length)] ?? null;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export class FakeArtistWordRepo {
  private readonly selectAllStmt: PreparedStmt;
  private readonly selectRecentWordsStmt: PreparedStmt;
  private readonly incUsedByWordStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    this.selectAllStmt = db.prepare(
      `SELECT id, word, category, source, used_count
       FROM fake_artist_words
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectRecentWordsStmt = db.prepare(
      `SELECT word
       FROM fake_artist_words
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.incUsedByWordStmt = db.prepare(
      'UPDATE fake_artist_words SET used_count = used_count + 1 WHERE word = ?'
    );
    this.insertAiStmt = db.prepare(
      `INSERT OR IGNORE INTO fake_artist_words (
        word,
        category,
        source,
        used_count,
        created_at
      ) VALUES (?, ?, 'ai', ?, ?)`
    );
    this.pruneAiStmt = db.prepare(
      `DELETE FROM fake_artist_words
       WHERE id IN (
         SELECT id FROM fake_artist_words WHERE source = 'ai' ORDER BY created_at DESC LIMIT -1 OFFSET ?
       )`
    );
    this.statsStmt = db.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
        SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
      FROM fake_artist_words`
    );
  }

  pickWord(params: {
    categories?: string[];
    excludeWords?: Set<string>;
  }): { word: string; category: string } | null {
    const exclude = params.excludeWords ?? new Set<string>();
    const catTokens = (params.categories ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean);

    const limit = Math.min(400, Math.max(120, exclude.size + 80));
    const candidates = this.selectAllStmt.all(limit) as unknown as FakeArtistWordRow[];
    if (candidates.length === 0) return null;

    const notExcluded = candidates.filter((r) => !exclude.has(r.word));
    const catMatched =
      catTokens.length > 0
        ? notExcluded.filter((r) => {
            const lowerCat = r.category.toLowerCase();
            return catTokens.some((tok) => lowerCat.includes(tok) || tok.includes(lowerCat));
          })
        : notExcluded;

    const chosen =
      pickRandomFromTopTier(catMatched) ??
      pickRandomFromTopTier(notExcluded) ??
      pickRandomFromTopTier(candidates);

    if (!chosen) return null;
    this.markUsed([chosen.word]);
    return { word: chosen.word, category: chosen.category };
  }

  insertAiWords(
    items: Array<{ word: string; category: string }>,
    options?: { initialUsedCount?: number }
  ): number {
    if (items.length === 0) return 0;
    const now = Date.now();
    const initialUsedCount = options?.initialUsedCount ?? 1;
    let inserted = 0;

    for (const item of items) {
      const cleanWord = item.word.trim();
      const cleanCat = item.category.trim() || '日常物品';
      if (!cleanWord) continue;
      const res = this.insertAiStmt.run(cleanWord, cleanCat, initialUsedCount, now);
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
