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
}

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

export class WordPairRepo {
  private readonly database: AppDatabase;

  constructor(database: AppDatabase) {
    this.database = database;
  }

  pickWordPair(params: {
    theme?: string;
    excludeKeys?: Set<string>;
  }): WordPairRecord | null {
    const excludeKeys = params.excludeKeys ?? new Set<string>();
    const themeQuery = params.theme?.trim() ?? '';

    const allRows = this.database.db
      .prepare(
        `SELECT id, civilian_word, undercover_word, category, theme, source
         FROM word_pairs
         ORDER BY used_count ASC, RANDOM()`
      )
      .all() as unknown as WordPairRow[];

    if (allRows.length === 0) {
      return null;
    }

    const notUsedInRoom = (row: WordPairRow) =>
      !excludeKeys.has(makePairKey(row.civilian_word, row.undercover_word));

    const themeMatches = (row: WordPairRow) => {
      if (!themeQuery) return true;
      return (
        row.theme.includes(themeQuery) ||
        themeQuery.includes(row.theme) ||
        row.category.includes(themeQuery)
      );
    };

    const chosen =
      allRows.find((r) => themeMatches(r) && notUsedInRoom(r)) ??
      allRows.find((r) => notUsedInRoom(r)) ??
      allRows[0]!;

    this.database.db
      .prepare('UPDATE word_pairs SET used_count = used_count + 1 WHERE id = ?')
      .run(chosen.id);

    return mapRow(chosen);
  }

  saveAiWordPair(params: {
    civilianWord: string;
    undercoverWord: string;
    category: string;
    theme: string;
  }): boolean {
    const res = this.database.db
      .prepare(
        `INSERT OR IGNORE INTO word_pairs (
          civilian_word,
          undercover_word,
          category,
          theme,
          source,
          used_count,
          created_at
        ) VALUES (?, ?, ?, ?, 'ai', 1, ?)`
      )
      .run(
        params.civilianWord.trim(),
        params.undercoverWord.trim(),
        params.category.trim(),
        params.theme.trim() || 'AI 自定义',
        Date.now()
      );
    return Number(res.changes ?? 0) > 0;
  }

  getStats(): { total: number; builtinCount: number; aiCount: number } {
    const row = this.database.db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
          SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
        FROM word_pairs`
      )
      .get() as unknown as {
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
