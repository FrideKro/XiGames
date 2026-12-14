import type { TruthOrDareChoice, TruthOrDareIntensity, TruthOrDareRelation } from '@xigames/games';
import type { AppDatabase } from './database.js';

export interface TruthOrDarePromptRecord {
  id: number;
  choice: TruthOrDareChoice;
  relation: TruthOrDareRelation;
  intensity: TruthOrDareIntensity;
  content: string;
  source: 'builtin' | 'ai';
}

interface TruthOrDareRow {
  id: number;
  choice: string;
  relation: string;
  intensity: string;
  content: string;
  source: string;
  used_count: number;
}

const MAX_AI_ROWS = 2000;

function mapRow(row: TruthOrDareRow): TruthOrDarePromptRecord {
  const relation: TruthOrDareRelation =
    row.relation === 'besties' || row.relation === 'couple' || row.relation === 'drinking'
      ? row.relation
      : 'friends';
  const intensity: TruthOrDareIntensity =
    row.intensity === 'flirt' || row.intensity === 'spicy' || row.intensity === 'intimate'
      ? row.intensity
      : 'mild';
  return {
    id: row.id,
    choice: row.choice === 'dare' ? 'dare' : 'truth',
    relation,
    intensity,
    content: row.content,
    source: row.source === 'ai' ? 'ai' : 'builtin'
  };
}

const OFFLINE_PHYSICAL_RE =
  /公主抱|背背|拥抱|十指紧扣|牵手|摸手|额头|耳垂|锁骨|颈侧|轻吻|亲吻|腰侧|贴耳|手背|右手边|左手边|交杯|壁咚|捧脸|吻痕|怀里|挑起对方下巴/;

function matchesTodScene(
  content: string,
  scene: 'both' | 'offline' | 'online' | undefined
): boolean {
  if (!scene || scene === 'both' || scene === 'offline') return true;
  return !OFFLINE_PHYSICAL_RE.test(content);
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

export class TruthOrDareRepo {
  private readonly selectExactStmt: PreparedStmt;
  private readonly selectByChoiceStmt: PreparedStmt;
  private readonly selectRecentContentsStmt: PreparedStmt;
  private readonly incUsedStmt: PreparedStmt;
  private readonly insertAiStmt: PreparedStmt;
  private readonly pruneAiStmt: PreparedStmt;
  private readonly statsStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    const db = database.db;
    this.selectExactStmt = db.prepare(
      `SELECT id, choice, relation, intensity, content, source, used_count
       FROM truth_or_dare_prompts
       WHERE choice = ? AND relation = ? AND intensity = ?
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectByChoiceStmt = db.prepare(
      `SELECT id, choice, relation, intensity, content, source, used_count
       FROM truth_or_dare_prompts
       WHERE choice = ?
       ORDER BY used_count ASC, id ASC
       LIMIT ?`
    );
    this.selectRecentContentsStmt = db.prepare(
      `SELECT content
       FROM truth_or_dare_prompts
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    );
    this.incUsedStmt = db.prepare(
      'UPDATE truth_or_dare_prompts SET used_count = used_count + 1 WHERE id = ?'
    );
    this.insertAiStmt = db.prepare(
      `INSERT OR IGNORE INTO truth_or_dare_prompts (
        choice,
        relation,
        intensity,
        content,
        source,
        used_count,
        created_at
      ) VALUES (?, ?, ?, ?, 'ai', ?, ?)`
    );
    this.pruneAiStmt = db.prepare(
      `DELETE FROM truth_or_dare_prompts
       WHERE id IN (
         SELECT id FROM truth_or_dare_prompts WHERE source = 'ai' ORDER BY created_at DESC LIMIT -1 OFFSET ?
       )`
    );
    this.statsStmt = db.prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
        SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
      FROM truth_or_dare_prompts`
    );
  }

  pickPrompt(params: {
    choice: TruthOrDareChoice;
    relation: TruthOrDareRelation;
    intensity: TruthOrDareIntensity;
    scene?: 'both' | 'offline' | 'online';
    excludeContents?: Set<string>;
  }): TruthOrDarePromptRecord {
    const exclude = params.excludeContents ?? new Set<string>();
    const limit = Math.min(300, Math.max(48, exclude.size + 32));

    const exactRows = this.selectExactStmt.all(
      params.choice,
      params.relation,
      params.intensity,
      limit
    ) as unknown as TruthOrDareRow[];

    let picked =
      pickFromMinUsedTier(
        exactRows.filter((r) => !exclude.has(r.content) && matchesTodScene(r.content, params.scene))
      ) ?? pickFromMinUsedTier(exactRows.filter((r) => !exclude.has(r.content)));

    if (!picked) {
      const choiceRows = this.selectByChoiceStmt.all(
        params.choice,
        limit
      ) as unknown as TruthOrDareRow[];

      picked =
        pickFromMinUsedTier(
          choiceRows.filter(
            (r) =>
              r.relation === params.relation &&
              !exclude.has(r.content) &&
              matchesTodScene(r.content, params.scene)
          )
        ) ??
        pickFromMinUsedTier(
          choiceRows.filter((r) => r.relation === params.relation && !exclude.has(r.content))
        ) ??
        pickFromMinUsedTier(
          choiceRows.filter((r) => r.intensity === params.intensity && !exclude.has(r.content))
        ) ??
        pickFromMinUsedTier(choiceRows.filter((r) => !exclude.has(r.content))) ??
        pickFromMinUsedTier(exactRows) ??
        pickFromMinUsedTier(choiceRows);
    }

    if (!picked) {
      return {
        id: 0,
        choice: params.choice,
        relation: params.relation,
        intensity: params.intensity,
        content:
          params.choice === 'truth'
            ? '坦白一件你最近瞒着伴侣或老友偷偷干过的小事，不说自罚一杯'
            : '端起酒杯和右手边的朋友碰一杯，并附赠一句带点损意的真心评价',
        source: 'builtin'
      };
    }

    this.incUsedStmt.run(picked.id);
    return mapRow(picked);
  }

  saveAiPrompt(params: {
    choice: TruthOrDareChoice;
    relation: TruthOrDareRelation;
    intensity: TruthOrDareIntensity;
    content: string;
    initialUsedCount?: number;
  }): boolean {
    const res = this.insertAiStmt.run(
      params.choice,
      params.relation,
      params.intensity,
      params.content.trim(),
      params.initialUsedCount ?? 1,
      Date.now()
    );
    const inserted = Number(res.changes ?? 0) > 0;
    if (inserted) {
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
