import { parseUndercoverThemes } from '@xigames/games';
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
  private readonly selectRecentStmt: PreparedStmt;
  private readonly existsPairStmt: PreparedStmt;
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
    this.selectRecentStmt = db.prepare(
      `SELECT civilian_word, undercover_word
       FROM word_pairs
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.existsPairStmt = db.prepare(
      `SELECT 1 FROM word_pairs
       WHERE (LOWER(civilian_word) = LOWER(?) AND LOWER(undercover_word) = LOWER(?))
          OR (LOWER(civilian_word) = LOWER(?) AND LOWER(undercover_word) = LOWER(?))
       LIMIT 1`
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
      ) VALUES (?, ?, ?, ?, 'ai', ?, ?)`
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

  pickWordPair(params: { theme?: string; excludeKeys?: Set<string> }): WordPairRecord | null {
    const excludeKeys = params.excludeKeys ?? new Set<string>();
    const themes = parseUndercoverThemes(params.theme ?? '');
    const limit = Math.min(300, Math.max(48, excludeKeys.size + 32));

    const notUsedInRoom = (row: WordPairRow) =>
      !excludeKeys.has(makePairKey(row.civilian_word, row.undercover_word));

    let chosen: WordPairRow | null = null;
    if (themes.length > 0) {
      const matchedById = new Map<number, WordPairRow>();
      for (const themeItem of themes) {
        const themeRows = this.selectByThemeStmt.all(
          themeItem,
          themeItem,
          themeItem,
          limit
        ) as unknown as WordPairRow[];
        for (const row of themeRows) {
          matchedById.set(row.id, row);
        }
      }
      const mergedRows = Array.from(matchedById.values()).sort(
        (a, b) => a.used_count - b.used_count || a.id - b.id
      );
      chosen = pickFromMinUsedTier(mergedRows.filter(notUsedInRoom));
    }

    if (!chosen) {
      const allRows = this.selectAllStmt.all(limit) as unknown as WordPairRow[];
      if (allRows.length === 0) {
        return null;
      }
      chosen = pickFromMinUsedTier(allRows.filter(notUsedInRoom)) ?? pickFromMinUsedTier(allRows);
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
    initialUsedCount?: number;
  }): boolean {
    const w1 = params.civilianWord.trim();
    const w2 = params.undercoverWord.trim();
    if (!w1 || !w2) return false;

    const existing = this.existsPairStmt.get(w1, w2, w2, w1);
    if (existing) {
      return false;
    }

    const res = this.insertAiStmt.run(
      w1,
      w2,
      params.category.trim(),
      params.theme.trim() || 'AI 自定义',
      params.initialUsedCount ?? 1,
      Date.now()
    );
    const inserted = Number(res.changes ?? 0) > 0;
    if (inserted) {
      this.pruneAiStmt.run(MAX_AI_ROWS);
    }
    return inserted;
  }

  listRecentSamples(limit = 30): string[] {
    const rows = this.selectRecentStmt.all(limit) as unknown as Array<{
      civilian_word: string;
      undercover_word: string;
    }>;
    return rows.map((row) => `${row.civilian_word}/${row.undercover_word}`);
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
