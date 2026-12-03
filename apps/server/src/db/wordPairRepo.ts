import type { AppDatabase } from './database.js';

export interface WordPairRecord {
  id: number;
  civilianWord: string;
  undercoverWord: string;
  category: string;
  theme: string;
  source: 'builtin' | 'ai';
}

interface WordPairRow {
  id: number;
  civilian_word: string;
  undercover_word: string;
  category: string;
  theme: string;
  source: string;
  used_count: number;
}

const MAX_AI_ROWS = 2000;

export function makePairKey(wordA: string, wordB: string): string {
  const a = wordA.trim().toLowerCase();
  const b = wordB.trim().toLowerCase();
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function mapRow(row: WordPairRow): WordPairRecord {
  return {
    id: row.id,
    civilianWord: row.civilian_word,
    undercoverWord: row.undercover_word,
    category: row.category,
    theme: row.theme,
    source: row.source === 'ai' ? 'ai' : 'builtin'
  };
}

function pickFromMinUsedTier<T extends { used_count: number }>(candidates: T[]): T | null {
  if (candidates.length === 0) return null;
  const minUsed = candidates[0]!.used_count;
  let tierEnd = 1;
  while (tierEnd < candidates.length && candidates[tierEnd]!.used_count === minUsed) {
    tierEnd += 1;
  }
  return candidates[Math.floor(Math.random() * tierEnd)] ?? candidates[0]!;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export class WordPairRepo {
  private readonly selectByThemeStmt: PreparedStmt;
  private readonly selectAllStmt: PreparedStmt;
  private readonly incUsedStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    this.selectByThemeStmt = db.prepare(
      `SELECT id, civilian_word, undercover_word, category, theme, source, used_count
       FROM word_pairs
       WHERE INSTR(theme, ?) > 0 OR INSTR(?, theme) > 0 OR INSTR(category, ?) > 0
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectAllStmt = db.prepare(
      `SELECT id, civilian_word, undercover_word, category, theme, source, used_count
       FROM word_pairs
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.incUsedStmt = db.prepare('UPDATE word_pairs SET used_count = used_count + 1 WHERE id = ?');
    this.insertAiStmt = db.prepare(
      `INSERT OR IGNORE INTO word_pairs (
        civilian_word,
        undercover_word,
        category,
        theme,
        source,
        used_count,
        created_at
      ) VALUES (?, ?, ?, ?, 'ai', 1, ?)`
    );
    this.pruneAiStmt = db.prepare(
      `DELETE FROM word_pairs
       WHERE id IN (
         SELECT id FROM word_pairs WHERE source = 'ai' ORDER BY created_at DESC LIMIT -1 OFFSET ?
       )`
    );
    this.statsStmt = db.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
        SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
      FROM word_pairs`
    );
  }

  pickWordPair(params: {
    theme?: string;
    excludeKeys?: Set<string>;
  }): WordPairRecord | null {
    const excludeKeys = params.excludeKeys ?? new Set<string>();
    const themeQuery = params.theme?.trim() ?? '';
    const limit = Math.min(300, Math.max(48, excludeKeys.size + 32));

    const notUsedInRoom = (row: WordPairRow) =>
      !excludeKeys.has(makePairKey(row.civilian_word, row.undercover_word));

    let chosen: WordPairRow | null = null;
    if (themeQuery) {
      const themeRows = this.selectByThemeStmt.all(
        themeQuery,
        themeQuery,
        themeQuery,
        limit
      ) as unknown as WordPairRow[];
      chosen = pickFromMinUsedTier(themeRows.filter(notUsedInRoom));
    }

    if (!chosen) {
      const allRows = this.selectAllStmt.all(limit) as unknown as WordPairRow[];
      if (allRows.length === 0) {
        return null;
      }
      chosen =
        pickFromMinUsedTier(allRows.filter(notUsedInRoom)) ?? pickFromMinUsedTier(allRows);
    }

    if (!chosen) {
      return null;
    }

    this.incUsedStmt.run(chosen.id);
    return mapRow(chosen);
  }

  saveAiWordPair(params: {
    civilianWord: string;
    undercoverWord: string;
    category: string;
    theme: string;
  }): boolean {
    const res = this.insertAiStmt.run(
      params.civilianWord.trim(),
      params.undercoverWord.trim(),
      params.category.trim(),
      params.theme.trim() || 'AI 自定义',
      Date.now()
    );
    const inserted = Number(res.changes ?? 0) > 0;
    if (inserted) {
      this.pruneAiStmt.run(MAX_AI_ROWS);
    }
    return inserted;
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
