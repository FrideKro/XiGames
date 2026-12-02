import type {
  TruthOrDareChoice,
  TruthOrDareIntensity,
  TruthOrDareRelation
} from '@xigames/games';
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
}

function mapRow(row: TruthOrDareRow): TruthOrDarePromptRecord {
  const relation: TruthOrDareRelation =
    row.relation === 'besties' || row.relation === 'couple' || row.relation === 'drinking'
      ? row.relation
      : 'friends';
  return {
    id: row.id,
    choice: row.choice === 'dare' ? 'dare' : 'truth',
    relation,
    intensity: row.intensity === 'spicy' ? 'spicy' : 'mild',
    content: row.content,
    source: row.source === 'ai' ? 'ai' : 'builtin'
  };
}

export class TruthOrDareRepo {
  private readonly database: AppDatabase;

  constructor(database: AppDatabase) {
    this.database = database;
  }

  pickPrompt(params: {
    choice: TruthOrDareChoice;
    relation: TruthOrDareRelation;
    intensity: TruthOrDareIntensity;
    excludeContents?: Set<string>;
  }): TruthOrDarePromptRecord {
    const exclude = params.excludeContents ?? new Set<string>();
    const rows = this.database.db
      .prepare(
        `SELECT id, choice, relation, intensity, content, source
         FROM truth_or_dare_prompts
         WHERE choice = ?
         ORDER BY used_count ASC, RANDOM()`
      )
      .all(params.choice) as unknown as TruthOrDareRow[];

    const candidates = [
      rows.find(
        (r) =>
          r.relation === params.relation &&
          r.intensity === params.intensity &&
          !exclude.has(r.content)
      ),
      rows.find((r) => r.relation === params.relation && !exclude.has(r.content)),
      rows.find((r) => r.intensity === params.intensity && !exclude.has(r.content)),
      rows.find((r) => !exclude.has(r.content)),
      rows.find((r) => r.relation === params.relation && r.intensity === params.intensity),
      rows[0]
    ];

    const picked = candidates.find((c): c is TruthOrDareRow => Boolean(c));
    if (!picked) {
      return {
        id: 0,
        choice: params.choice,
        relation: params.relation,
        intensity: params.intensity,
        content:
          params.choice === 'truth'
            ? '分享一件最近让你开心或者笑出声的小事'
            : '对右手边的朋友竖起大拇指并真诚夸奖一句',
        source: 'builtin'
      };
    }

    this.database.db
      .prepare('UPDATE truth_or_dare_prompts SET used_count = used_count + 1 WHERE id = ?')
      .run(picked.id);

    return mapRow(picked);
  }

  saveAiPrompt(params: {
    choice: TruthOrDareChoice;
    relation: TruthOrDareRelation;
    intensity: TruthOrDareIntensity;
    content: string;
  }): boolean {
    const res = this.database.db
      .prepare(
        `INSERT OR IGNORE INTO truth_or_dare_prompts (
          choice,
          relation,
          intensity,
          content,
          source,
          used_count,
          created_at
        ) VALUES (?, ?, ?, ?, 'ai', 1, ?)`
      )
      .run(params.choice, params.relation, params.intensity, params.content.trim(), Date.now());
    return Number(res.changes ?? 0) > 0;
  }

  getStats(): { total: number; builtinCount: number; aiCount: number } {
    const row = this.database.db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN source = 'builtin' THEN 1 ELSE 0 END) AS builtin_count,
          SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count
        FROM truth_or_dare_prompts`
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
