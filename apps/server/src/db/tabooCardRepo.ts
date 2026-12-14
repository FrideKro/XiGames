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

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export class TabooCardRepo {
  private readonly selectCardsStmt: PreparedStmt;
  private readonly selectRecentContentsStmt: PreparedStmt;
  private readonly incUsedStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    this.selectCardsStmt = db.prepare(
      `SELECT id, content, kind, scene, hint, source
       FROM taboo_cards
       WHERE ($kind IS NULL OR kind = $kind)
         AND ($scenes IS NULL OR scene IN (SELECT value FROM json_each($scenes)))
         AND content NOT IN (SELECT value FROM json_each($exclude))
       ORDER BY used_count ASC, random()
       LIMIT $limit`
    );
    this.selectRecentContentsStmt = db.prepare(
      `SELECT content
       FROM taboo_cards
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.incUsedStmt = db.prepare(
      'UPDATE taboo_cards SET used_count = used_count + 1 WHERE content = ?'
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
    const desiredScenes = [...pref.scenes, ...pref.customScenes];
    const pickedRows: TabooCardRow[] = [];
    const append = (scenes: string[] | null, exclusions: Set<string>) => {
      if (pickedRows.length >= params.count) return;
      const rows = this.selectCardsStmt.all({
        kind: params.cardMode === 'mixed' ? null : params.cardMode,
        scenes: scenes && JSON.stringify(scenes),
        exclude: JSON.stringify([...exclusions, ...pickedRows.map((row) => row.content)]),
        limit: params.count - pickedRows.length
      }) as unknown as TabooCardRow[];
      pickedRows.push(...rows);
    };

    if (desiredScenes.length) append(desiredScenes, exclude);
    append(null, exclude);
    if (exclude.size) append(null, new Set());

    for (const row of pickedRows) {
      this.incUsedStmt.run(row.content);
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

    const seen = new Set<string>();
    for (const card of cards) {
      const content = card.content.trim();
      if (!content || seen.has(content)) continue;
      seen.add(content);
      const res = this.insertAiStmt.run(
        content,
        card.kind,
        card.scene.trim() || 'icebreaker',
        (card.hint ?? '').trim(),
        initialUsedCount,
        now
      );
      if (Number(res.changes ?? 0) > 0) {
        inserted += 1;
      } else if (initialUsedCount > 0) {
        this.incUsedStmt.run(content);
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
