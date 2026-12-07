import {
  parseTabooScenePreference,
  type TabooCard,
  type TabooCardKind,
  type TabooHeadConfig
} from '@xigames/games';
import type { AppDatabase } from './database.js';

export interface TabooCardRowRecord {
  id: number;
  content: string;
  kind: TabooCardKind;
  scene: string;
  hint: string;
  source: 'builtin' | 'ai';
}

interface TabooCardRow {
  id: number;
  content: string;
  kind: string;
  scene: string;
  hint: string;
  source: string;
  used_count: number;
}

const MAX_AI_ROWS = 2000;

function mapRow(row: TabooCardRow): TabooCardRowRecord {
  return {
    id: row.id,
    content: row.content,
    kind: row.kind === 'action' ? 'action' : 'word',
    scene: row.scene,
    hint: row.hint,
    source: row.source === 'ai' ? 'ai' : 'builtin'
  };
}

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

export class TabooCardRepo {
  private readonly selectAllStmt: PreparedStmt;
  private readonly selectByKindStmt: PreparedStmt;
  private readonly selectRecentContentsStmt: PreparedStmt;
  private readonly incUsedStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    this.selectAllStmt = db.prepare(
      `SELECT id, content, kind, scene, hint, source, used_count
       FROM taboo_cards
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectByKindStmt = db.prepare(
      `SELECT id, content, kind, scene, hint, source, used_count
       FROM taboo_cards
       WHERE kind = ?
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectRecentContentsStmt = db.prepare(
      `SELECT content
       FROM taboo_cards
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.incUsedStmt = db.prepare(
      'UPDATE taboo_cards SET used_count = used_count + 1 WHERE id = ?'
    );
    this.insertAiStmt = db.prepare(
      `INSERT OR IGNORE INTO taboo_cards (
        content,
        kind,
        scene,
        hint,
        source,
        used_count,
        created_at
      ) VALUES (?, ?, ?, ?, 'ai', ?, ?)`
    );
    this.pruneAiStmt = db.prepare(
      `DELETE FROM taboo_cards
       WHERE id IN (
         SELECT id FROM taboo_cards WHERE source = 'ai' ORDER BY created_at DESC LIMIT -1 OFFSET ?
       )`
    );
    this.statsStmt = db.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
        SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
      FROM taboo_cards`
    );
  }

  pickCards(params: {
    count: number;
    sceneRaw: string;
    cardMode: TabooHeadConfig['cardMode'];
    excludeContents?: Set<string>;
  }): TabooCard[] {
    const exclude = params.excludeContents ?? new Set<string>();
    const pref = parseTabooScenePreference(params.sceneRaw);
    const desiredScenes = new Set<string>([...pref.scenes, ...pref.customScenes]);
    const limit = Math.min(400, Math.max(80, params.count * 6 + exclude.size));

    const candidates = (params.cardMode === 'mixed'
      ? this.selectAllStmt.all(limit)
      : this.selectByKindStmt.all(params.cardMode, limit)) as unknown as TabooCardRow[];

    const notExcluded = candidates.filter((r) => !exclude.has(r.content));
    const sceneMatched =
      desiredScenes.size > 0 ? notExcluded.filter((r) => desiredScenes.has(r.scene)) : notExcluded;

    const pickedRows: TabooCardRow[] = [];
    const seenIds = new Set<number>();

    const firstPass = pickTierBatch(sceneMatched, params.count);
    for (const row of firstPass) {
      if (!seenIds.has(row.id)) {
        seenIds.add(row.id);
        pickedRows.push(row);
      }
    }

    if (pickedRows.length < params.count) {
      const remaining = notExcluded.filter((r) => !seenIds.has(r.id));
      for (const row of pickTierBatch(remaining, params.count - pickedRows.length)) {
        seenIds.add(row.id);
        pickedRows.push(row);
      }
    }

    if (pickedRows.length < params.count) {
      const fallbackAll = candidates.filter((r) => !seenIds.has(r.id));
      for (const row of pickTierBatch(fallbackAll, params.count - pickedRows.length)) {
        seenIds.add(row.id);
        pickedRows.push(row);
      }
    }

    for (const row of pickedRows) {
      this.incUsedStmt.run(row.id);
    }

    return pickedRows.map((row) => {
      const mapped = mapRow(row);
      return {
        id: `db-${mapped.id}`,
        content: mapped.content,
        kind: mapped.kind,
        scene: mapped.scene,
        hint: mapped.hint || undefined,
        origin: mapped.source
      };
    });
  }

  saveAiCards(
    cards: Array<{
      content: string;
      kind: TabooCardKind;
      scene: string;
      hint?: string;
    }>,
    options?: { initialUsedCount?: number }
  ): number {
    if (cards.length === 0) return 0;
    const now = Date.now();
    const initialUsedCount = options?.initialUsedCount ?? 1;
    let inserted = 0;

    for (const card of cards) {
      const res = this.insertAiStmt.run(
        card.content.trim(),
        card.kind,
        card.scene.trim() || 'icebreaker',
        (card.hint ?? '').trim(),
        initialUsedCount,
        now
      );
      if (Number(res.changes ?? 0) > 0) {
        inserted += 1;
      }
    }

    if (inserted > 0) {
      this.pruneAiStmt.run(MAX_AI_ROWS);
    }
    return inserted;
  }

  listRecentContents(limit = 30): string[] {
    const rows = this.selectRecentContentsStmt.all(limit) as unknown as Array<{
      content: string;
    }>;
    return rows.map((row) => row.content);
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
