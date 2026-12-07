import { parseTurtleSoupGenrePreference } from '@xigames/games';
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
  used_count: number;
}

const MAX_AI_ROWS = 2000;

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

export class TurtleSoupRepo {
  private readonly selectByGenreStmt: PreparedStmt;
  private readonly selectAllStmt: PreparedStmt;
  private readonly selectRecentTitlesStmt: PreparedStmt;
  private readonly incUsedStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    this.selectByGenreStmt = db.prepare(
      `SELECT id, title, surface, truth, key_clues_json, genre, source, used_count
       FROM turtle_soups
       WHERE genre = ?
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectAllStmt = db.prepare(
      `SELECT id, title, surface, truth, key_clues_json, genre, source, used_count
       FROM turtle_soups
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectRecentTitlesStmt = db.prepare(
      `SELECT title
       FROM turtle_soups
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.incUsedStmt = db.prepare(
      'UPDATE turtle_soups SET used_count = used_count + 1 WHERE id = ?'
    );
    this.insertAiStmt = db.prepare(
      `INSERT OR IGNORE INTO turtle_soups (
        title,
        surface,
        truth,
        key_clues_json,
        genre,
        source,
        used_count,
        created_at
      ) VALUES (?, ?, ?, ?, ?, 'ai', ?, ?)`
    );
    this.pruneAiStmt = db.prepare(
      `DELETE FROM turtle_soups
       WHERE id IN (
         SELECT id FROM turtle_soups WHERE source = 'ai' ORDER BY created_at DESC LIMIT -1 OFFSET ?
       )`
    );
    this.statsStmt = db.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
        SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
      FROM turtle_soups`
    );
  }

  pickSoup(params: { genre?: string; excludeTitles?: Set<string> }): TurtleSoupRecord | null {
    const excludeTitles = params.excludeTitles ?? new Set<string>();
    const limit = Math.min(300, Math.max(48, excludeTitles.size + 32));
    const notUsed = (r: TurtleSoupRow) => !excludeTitles.has(r.title);
    const pref = parseTurtleSoupGenrePreference(params.genre ?? '');

    let chosen: TurtleSoupRow | null = null;
    if (pref.genres.length > 0) {
      const matchedById = new Map<number, TurtleSoupRow>();
      for (const genreItem of pref.genres) {
        const genreRows = this.selectByGenreStmt.all(
          genreItem,
          limit
        ) as unknown as TurtleSoupRow[];
        for (const row of genreRows) {
          matchedById.set(row.id, row);
        }
      }
      const mergedRows = Array.from(matchedById.values()).sort(
        (a, b) => a.used_count - b.used_count || a.id - b.id
      );
      chosen = pickFromMinUsedTier(mergedRows.filter(notUsed));
    }

    if (!chosen) {
      const rows = this.selectAllStmt.all(limit) as unknown as TurtleSoupRow[];
      if (rows.length === 0) return null;
      chosen = pickFromMinUsedTier(rows.filter(notUsed)) ?? pickFromMinUsedTier(rows);
    }

    if (!chosen) return null;

    this.incUsedStmt.run(chosen.id);
    return mapRow(chosen);
  }

  saveAiSoup(params: {
    title: string;
    surface: string;
    truth: string;
    keyClues: string[];
    genre: SoupGenre;
    initialUsedCount?: number;
  }): boolean {
    const res = this.insertAiStmt.run(
      params.title.trim(),
      params.surface.trim(),
      params.truth.trim(),
      JSON.stringify(params.keyClues),
      params.genre,
      params.initialUsedCount ?? 1,
      Date.now()
    );
    const inserted = Number(res.changes ?? 0) > 0;
    if (inserted) {
      this.pruneAiStmt.run(MAX_AI_ROWS);
    }
    return inserted;
  }

  listRecentTitles(limit = 30): string[] {
    const rows = this.selectRecentTitlesStmt.all(limit) as unknown as Array<{ title: string }>;
    return rows.map((row) => row.title);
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
