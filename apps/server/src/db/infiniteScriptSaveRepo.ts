import type { InfiniteScriptServerState } from '@xigames/games';
import type { AppDatabase } from './database.js';

export const MAX_SAVES_PER_USER = 5;

export interface SavedPlayerMeta {
  oldPlayerId: string;
  userId?: string | null;
  name: string;
  roleName?: string;
}

export interface InfiniteScriptSaveSummary {
  saveId: string;
  roomTitle: string;
  scenarioId: string;
  scenarioTitle: string;
  actIndex: number;
  maxActs: number;
  playerNames: string[];
  updatedAt: number;
}

export interface InfiniteScriptLoadedSave {
  saveId: string;
  roomTitle: string;
  state: InfiniteScriptServerState;
  playersMeta: SavedPlayerMeta[];
  updatedAt: number;
}

export interface InfiniteScriptMasterProfile {
  totalPoints: number;
  totalRuns: number;
  clearedRuns: number;
  totalCritSuccess: number;
  totalCritFail: number;
  titles: Array<{ id: string; label: string; desc: string }>;
}

interface SaveRow {
  save_id: string;
  owner_user_id: string;
  room_title: string;
  scenario_id: string;
  scenario_title: string;
  act_index: number;
  max_acts: number;
  state_json: string;
  players_meta_json: string;
  updated_at: number;
}

export class InfiniteScriptSaveRepo {
  constructor(private readonly database: AppDatabase) {}

  upsertSave(params: {
    saveId: string;
    ownerUserId: string;
    roomTitle: string;
    state: InfiniteScriptServerState;
    playersMeta: SavedPlayerMeta[];
  }): void {
    const now = Date.now();
    this.database.db
      .prepare(
        `
        INSERT INTO infinite_script_saves (
          save_id, owner_user_id, room_title, scenario_id, scenario_title,
          act_index, max_acts, state_json, players_meta_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(save_id) DO UPDATE SET
          room_title = excluded.room_title,
          scenario_id = excluded.scenario_id,
          scenario_title = excluded.scenario_title,
          act_index = excluded.act_index,
          max_acts = excluded.max_acts,
          state_json = excluded.state_json,
          players_meta_json = excluded.players_meta_json,
          updated_at = excluded.updated_at
      `
      )
      .run(
        params.saveId,
        params.ownerUserId,
        params.roomTitle.slice(0, 60),
        params.state.scenarioId,
        params.state.scenarioTitle,
        params.state.actIndex,
        params.state.maxActs,
        JSON.stringify(params.state),
        JSON.stringify(params.playersMeta),
        now
      );

    // 单用户最多保留 MAX_SAVES_PER_USER 份存档，超出自动清理最旧记录
    this.database.db
      .prepare(
        `
        DELETE FROM infinite_script_saves
        WHERE owner_user_id = ?
          AND save_id NOT IN (
            SELECT save_id FROM infinite_script_saves
            WHERE owner_user_id = ?
            ORDER BY updated_at DESC
            LIMIT ?
          )
      `
      )
      .run(params.ownerUserId, params.ownerUserId, MAX_SAVES_PER_USER);
  }

  listByOwner(ownerUserId: string): InfiniteScriptSaveSummary[] {
    const rows = this.database.db
      .prepare(
        `
        SELECT save_id, owner_user_id, room_title, scenario_id, scenario_title,
               act_index, max_acts, players_meta_json, updated_at
        FROM infinite_script_saves
        WHERE owner_user_id = ?
        ORDER BY updated_at DESC
        LIMIT ?
      `
      )
      .all(ownerUserId, MAX_SAVES_PER_USER) as unknown as Omit<SaveRow, 'state_json'>[];

    return rows.map((row) => {
      let playerNames: string[] = [];
      try {
        const meta = JSON.parse(row.players_meta_json) as SavedPlayerMeta[];
        if (Array.isArray(meta)) {
          playerNames = meta.map((m) => m.name).filter(Boolean);
        }
      } catch {
        playerNames = [];
      }
      return {
        saveId: row.save_id,
        roomTitle: row.room_title,
        scenarioId: row.scenario_id,
        scenarioTitle: row.scenario_title,
        actIndex: row.act_index,
        maxActs: row.max_acts,
        playerNames,
        updatedAt: row.updated_at
      };
    });
  }

  getById(saveId: string, ownerUserId: string, isAdmin: boolean): InfiniteScriptLoadedSave | null {
    const row = this.database.db
      .prepare(
        `
        SELECT save_id, owner_user_id, room_title, state_json, players_meta_json, updated_at
        FROM infinite_script_saves
        WHERE save_id = ?
      `
      )
      .get(saveId) as
      | Pick<
          SaveRow,
          | 'save_id'
          | 'owner_user_id'
          | 'room_title'
          | 'state_json'
          | 'players_meta_json'
          | 'updated_at'
        >
      | undefined;

    if (!row) return null;
    if (!isAdmin && row.owner_user_id !== ownerUserId) return null;

    try {
      const state = JSON.parse(row.state_json) as InfiniteScriptServerState;
      const playersMeta = JSON.parse(row.players_meta_json) as SavedPlayerMeta[];
      if (!state || typeof state !== 'object' || !Array.isArray(playersMeta)) return null;
      return {
        saveId: row.save_id,
        roomTitle: row.room_title,
        state,
        playersMeta,
        updatedAt: row.updated_at
      };
    } catch {
      return null;
    }
  }

  deleteById(
    saveId: string,
    ownerUserId: string,
    isAdmin: boolean
  ): 'deleted' | 'not_found' | 'forbidden' {
    const row = this.database.db
      .prepare('SELECT owner_user_id FROM infinite_script_saves WHERE save_id = ?')
      .get(saveId) as { owner_user_id: string } | undefined;
    if (!row) return 'not_found';
    if (!isAdmin && row.owner_user_id !== ownerUserId) return 'forbidden';
    this.database.db.prepare('DELETE FROM infinite_script_saves WHERE save_id = ?').run(saveId);
    return 'deleted';
  }

  /** 基于现有 game_records / game_record_players 聚合计算跨局主神积分与展示称号（纯装饰） */
  getMasterProfile(userId: string): InfiniteScriptMasterProfile {
    const rows = this.database.db
      .prepare(
        `
        SELECT grp.score, grp.is_winner, grp.detail_json
        FROM game_record_players grp
        INNER JOIN game_records gr ON gr.id = grp.record_id
        WHERE gr.game_id = 'infinite-script' AND grp.user_id = ?
      `
      )
      .all(userId) as unknown as Array<{
      score: number;
      is_winner: number;
      detail_json: string | null;
    }>;

    let totalPoints = 0;
    const totalRuns = rows.length;
    let clearedRuns = 0;
    let totalCritSuccess = 0;
    let totalCritFail = 0;
    let traitorWins = 0;

    for (const row of rows) {
      totalPoints += Math.max(0, Math.trunc(row.score || 0));
      if (row.is_winner) clearedRuns += 1;
      if (row.detail_json) {
        try {
          const detail = JSON.parse(row.detail_json) as {
            critSuccessCount?: number;
            critFailCount?: number;
            isTraitor?: boolean;
            secretObjectiveCompleted?: boolean;
          };
          totalCritSuccess += Math.max(0, Math.trunc(detail.critSuccessCount || 0));
          totalCritFail += Math.max(0, Math.trunc(detail.critFailCount || 0));
          if (detail.isTraitor && detail.secretObjectiveCompleted) {
            traitorWins += 1;
          }
        } catch {
          // ignore malformed detail_json
        }
      }
    }

    const titles: Array<{ id: string; label: string; desc: string }> = [];
    if (clearedRuns >= 1) {
      titles.push({ id: 'survivor', label: '资深轮回者', desc: '至少通关 1 次无限流副本' });
    }
    if (clearedRuns >= 3) {
      titles.push({ id: 'chosen', label: '主神宠儿', desc: '累计通关 3 次以上无限流副本' });
    }
    if (totalCritSuccess >= 3) {
      titles.push({ id: 'lucky-star', label: '天选之骰', desc: '累计掷出 3 次以上大成功' });
    }
    if (totalCritFail >= 3) {
      titles.push({
        id: 'fail-magnet',
        label: '大失败磁铁',
        desc: '累计遭遇 3 次以上大失败名场面'
      });
    }
    if (traitorWins >= 1) {
      titles.push({ id: 'cold-dealer', label: '冷酷交易者', desc: '作为暗线执行者成功反杀' });
    }
    if (titles.length === 0) {
      titles.push({ id: 'rookie', label: '初入主神空间', desc: '完成首场副本即可解锁更多称号' });
    }

    return {
      totalPoints,
      totalRuns,
      clearedRuns,
      totalCritSuccess,
      totalCritFail,
      titles
    };
  }
}
