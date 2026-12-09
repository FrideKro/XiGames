import crypto from 'node:crypto';
import { scenarioSkeletonSchema, type ScenarioSkeleton } from '@xigames/games';
import type { AppDatabase } from './database.js';

export interface InfiniteScriptScenarioSummary {
  id: string;
  title: string;
  genre: string;
  promptSeed: string;
  openingTitle: string;
  openingLocation: string;
  openingHook: string;
  ironRules: string[];
  creatorUserId: string | null;
  source: 'builtin' | 'ai';
  playCount: number;
  createdAt: number;
}

interface ScenarioRow {
  id: string;
  title: string;
  genre: string;
  prompt_seed: string;
  skeleton_json: string;
  creator_user_id: string | null;
  source: string;
  play_count: number;
  created_at: number;
}

function rowToSummary(row: ScenarioRow): InfiniteScriptScenarioSummary | null {
  try {
    const parsed = scenarioSkeletonSchema.safeParse(JSON.parse(row.skeleton_json));
    if (!parsed.success) return null;
    const sk = parsed.data;
    return {
      id: row.id,
      title: row.title,
      genre: row.genre,
      promptSeed: row.prompt_seed,
      openingTitle: sk.openingTitle,
      openingLocation: sk.openingLocation,
      openingHook: sk.openingHook,
      ironRules: sk.ironRules,
      creatorUserId: row.creator_user_id,
      source: row.source === 'builtin' ? 'builtin' : 'ai',
      playCount: row.play_count,
      createdAt: row.created_at
    };
  } catch {
    return null;
  }
}

export class InfiniteScriptScenarioRepo {
  constructor(private readonly database: AppDatabase) {}

  create(params: {
    skeleton: ScenarioSkeleton;
    promptSeed: string;
    creatorUserId: string | null;
    source?: 'builtin' | 'ai';
  }): InfiniteScriptScenarioSummary {
    const id = params.skeleton.id || `custom-${crypto.randomBytes(6).toString('hex')}`;
    const skeleton: ScenarioSkeleton = { ...params.skeleton, id };
    const now = Date.now();
    this.database.db
      .prepare(
        `
        INSERT INTO infinite_script_scenarios (
          id, title, genre, prompt_seed, skeleton_json, creator_user_id, source, play_count, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `
      )
      .run(
        id,
        skeleton.title,
        skeleton.genre,
        params.promptSeed.trim().slice(0, 200),
        JSON.stringify(skeleton),
        params.creatorUserId,
        params.source ?? 'ai',
        now
      );

    return {
      id,
      title: skeleton.title,
      genre: skeleton.genre,
      promptSeed: params.promptSeed.trim().slice(0, 200),
      openingTitle: skeleton.openingTitle,
      openingLocation: skeleton.openingLocation,
      openingHook: skeleton.openingHook,
      ironRules: skeleton.ironRules,
      creatorUserId: params.creatorUserId,
      source: params.source ?? 'ai',
      playCount: 0,
      createdAt: now
    };
  }

  list(limit = 30): InfiniteScriptScenarioSummary[] {
    const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
    const rows = this.database.db
      .prepare(
        `
        SELECT id, title, genre, prompt_seed, skeleton_json, creator_user_id, source, play_count, created_at
        FROM infinite_script_scenarios
        ORDER BY play_count DESC, created_at DESC
        LIMIT ?
      `
      )
      .all(safeLimit) as unknown as ScenarioRow[];

    const result: InfiniteScriptScenarioSummary[] = [];
    for (const row of rows) {
      const summary = rowToSummary(row);
      if (summary) result.push(summary);
    }
    return result;
  }

  getSkeletonById(id: string): ScenarioSkeleton | null {
    const row = this.database.db
      .prepare('SELECT skeleton_json FROM infinite_script_scenarios WHERE id = ?')
      .get(id) as { skeleton_json: string } | undefined;
    if (!row) return null;
    try {
      const parsed = scenarioSkeletonSchema.safeParse(JSON.parse(row.skeleton_json));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  incrementPlayCount(id: string): void {
    this.database.db
      .prepare('UPDATE infinite_script_scenarios SET play_count = play_count + 1 WHERE id = ?')
      .run(id);
  }

  deleteById(
    id: string,
    actorUserId: string,
    isAdmin: boolean
  ): 'deleted' | 'not_found' | 'forbidden' {
    const row = this.database.db
      .prepare('SELECT creator_user_id FROM infinite_script_scenarios WHERE id = ?')
      .get(id) as { creator_user_id: string | null } | undefined;
    if (!row) return 'not_found';
    if (!isAdmin && row.creator_user_id !== actorUserId) {
      return 'forbidden';
    }
    this.database.db.prepare('DELETE FROM infinite_script_scenarios WHERE id = ?').run(id);
    return 'deleted';
  }
}
