import type { AppDatabase } from './database.js';
import type { SoupGenre } from './seedTurtleSoups.js';

export interface TurtleSoupRecord {
  id: number;
  title: string;
  surface: string;
  truth: string;
  keyClues: string[];
  genre: SoupGenre;
  source: 'builtin' | 'ai';
}

interface TurtleSoupRow {
  id: number;
  title: string;
  surface: string;
  truth: string;
  key_clues_json: string;
  genre: string;
  source: string;
}

function parseGenre(value: string): SoupGenre {
  if (value === 'urban' || value === 'thriller' || value === 'comedy') {
    return value;
  }
  return 'classic';
}

function mapRow(row: TurtleSoupRow): TurtleSoupRecord {
  let keyClues: string[] = [];
  try {
    const parsed = JSON.parse(row.key_clues_json);
    if (Array.isArray(parsed)) {
      keyClues = parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
    }
  } catch {
    keyClues = [];
  }

  return {
    id: row.id,
    title: row.title,
    surface: row.surface,
    truth: row.truth,
    keyClues,
    genre: parseGenre(row.genre),
    source: row.source === 'ai' ? 'ai' : 'builtin'
  };
}

export class TurtleSoupRepo {
  private readonly database: AppDatabase;

  constructor(database: AppDatabase) {
    this.database = database;
  }

  pickSoup(params: {
    genre?: SoupGenre;
    excludeTitles?: Set<string>;
  }): TurtleSoupRecord | null {
    const excludeTitles = params.excludeTitles ?? new Set<string>();
    const rows = this.database.db
      .prepare(
        `SELECT id, title, surface, truth, key_clues_json, genre, source
         FROM turtle_soups
         ORDER BY used_count ASC, RANDOM()`
      )
      .all() as unknown as TurtleSoupRow[];

    if (rows.length === 0) return null;

    const notUsed = (r: TurtleSoupRow) => !excludeTitles.has(r.title);
    const genreMatch = (r: TurtleSoupRow) => !params.genre || r.genre === params.genre;

    const chosen =
      rows.find((r) => genreMatch(r) && notUsed(r)) ??
      rows.find((r) => notUsed(r)) ??
      rows[0]!;

    this.database.db
      .prepare('UPDATE turtle_soups SET used_count = used_count + 1 WHERE id = ?')
      .run(chosen.id);

    return mapRow(chosen);
  }

  saveAiSoup(params: {
    title: string;
    surface: string;
    truth: string;
    keyClues: string[];
    genre: SoupGenre;
  }): boolean {
    const res = this.database.db
      .prepare(
        `INSERT OR IGNORE INTO turtle_soups (
          title,
          surface,
          truth,
          key_clues_json,
          genre,
          source,
          used_count,
          created_at
        ) VALUES (?, ?, ?, ?, ?, 'ai', 1, ?)`
      )
      .run(
        params.title.trim(),
        params.surface.trim(),
        params.truth.trim(),
        JSON.stringify(params.keyClues),
        params.genre,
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
        FROM turtle_soups`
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
