import type {
  GameId,
  GameRecordDetail,
  GameRecordPlayerItem,
  GameRecordSummary,
  GameRecordSummaryDraft,
  RoomEntryPolicy,
  UserRole
} from '@xigames/shared';
import type { AppDatabase } from './database.js';

interface GameRecordRow {
  id: string;
  room_id: string;
  room_title: string;
  owner_user_id: string | null;
  owner_name: string;
  game_id: string;
  game_name: string;
  entry_policy: string;
  player_count: number;
  winner_summary: string;
  topic_summary: string;
  result_json: string;
  started_at: number;
  ended_at: number;
  duration_sec: number;
}

interface GameRecordPlayerRow {
  id: number;
  record_id: string;
  user_id: string | null;
  player_seat_id: string;
  nickname: string;
  avatar: string;
  is_guest: number;
  role_label: string | null;
  score: number | null;
  is_winner: number | null;
  detail_json: string | null;
}

export interface SaveGameRecordInput {
  id: string;
  roomId: string;
  roomTitle: string;
  ownerUserId: string | null;
  ownerName: string;
  gameId: GameId;
  gameName: string;
  entryPolicy: RoomEntryPolicy;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  draft: GameRecordSummaryDraft;
  playersMeta: Map<
    string,
    {
      userId: string | null;
      nickname: string;
      avatar: string;
      isGuest: boolean;
    }
  >;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

function safeJsonParse(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function mapPlayerRow(row: GameRecordPlayerRow): GameRecordPlayerItem {
  return {
    id: row.id,
    recordId: row.record_id,
    userId: row.user_id,
    playerSeatId: row.player_seat_id,
    nickname: row.nickname,
    avatar: row.avatar,
    isGuest: row.is_guest === 1,
    roleLabel: row.role_label,
    score: row.score,
    isWinner: row.is_winner === null ? null : row.is_winner === 1,
    detail: row.detail_json ? safeJsonParse(row.detail_json) : null
  };
}

export class GameRecordRepo {
  private readonly checkUserExistsStmt: PreparedStmt;
  private readonly insertRecordStmt: PreparedStmt;
  private readonly insertPlayerStmt: PreparedStmt;
  private readonly findRecordByIdStmt: PreparedStmt;
  private readonly findPlayersByRecordIdStmt: PreparedStmt;
  private readonly deleteRecordStmt: PreparedStmt;

  constructor(private readonly database: AppDatabase) {
    const db = database.db;
    this.checkUserExistsStmt = db.prepare('SELECT 1 FROM users WHERE id = ? LIMIT 1');
    this.insertRecordStmt = db.prepare(`
      INSERT OR IGNORE INTO game_records (
        id, room_id, room_title, owner_user_id, owner_name, game_id, game_name,
        entry_policy, player_count, winner_summary, topic_summary, result_json,
        started_at, ended_at, duration_sec
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this.insertPlayerStmt = db.prepare(`
      INSERT INTO game_record_players (
        record_id, user_id, player_seat_id, nickname, avatar, is_guest,
        role_label, score, is_winner, detail_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this.findRecordByIdStmt = db.prepare('SELECT * FROM game_records WHERE id = ? LIMIT 1');
    this.findPlayersByRecordIdStmt = db.prepare(
      'SELECT * FROM game_record_players WHERE record_id = ? ORDER BY id ASC'
    );
    this.deleteRecordStmt = db.prepare('DELETE FROM game_records WHERE id = ?');
  }

  private resolveExistingUserId(userId: string | null | undefined): string | null {
    if (!userId) return null;
    const exists = this.checkUserExistsStmt.get(userId);
    return exists ? userId : null;
  }

  saveRecord(input: SaveGameRecordInput): void {
    const db = this.database.db;
    const ownerUserId = this.resolveExistingUserId(input.ownerUserId);
    const resultJson = JSON.stringify(input.draft.result ?? {});

    db.exec('BEGIN IMMEDIATE');
    try {
      const res = this.insertRecordStmt.run(
        input.id,
        input.roomId,
        input.roomTitle,
        ownerUserId,
        input.ownerName,
        input.gameId,
        input.gameName,
        input.entryPolicy,
        input.draft.players.length,
        input.draft.winnerSummary.slice(0, 120),
        input.draft.topicSummary.slice(0, 160),
        resultJson,
        input.startedAt,
        input.endedAt,
        input.durationSec
      );

      if (res.changes > 0) {
        for (const p of input.draft.players) {
          const meta = input.playersMeta.get(p.playerSeatId);
          const resolvedPlayerUserId = this.resolveExistingUserId(meta?.userId);
          const isWinnerInt =
            p.isWinner === null || p.isWinner === undefined ? null : p.isWinner ? 1 : 0;
          this.insertPlayerStmt.run(
            input.id,
            resolvedPlayerUserId,
            p.playerSeatId,
            meta?.nickname ?? '玩家',
            meta?.avatar ?? '🦊',
            meta?.isGuest === false ? 0 : 1,
            p.roleLabel ?? null,
            p.score ?? null,
            isWinnerInt,
            p.detail ? JSON.stringify(p.detail) : null
          );
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  listRecords(options: {
    viewerUserId: string;
    viewerRole: UserRole;
    scope?: 'mine' | 'all';
    gameId?: GameId;
    limit?: number;
    offset?: number;
  }): { records: GameRecordSummary[]; total: number } {
    const db = this.database.db;
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));
    const offset = Math.max(0, options.offset ?? 0);
    const showAll = options.viewerRole === 'admin' && options.scope === 'all';

    const whereParts: string[] = [];
    const params: Array<string | number> = [];

    if (!showAll) {
      whereParts.push(
        '(r.owner_user_id = ? OR EXISTS (SELECT 1 FROM game_record_players grp WHERE grp.record_id = r.id AND grp.user_id = ?))'
      );
      params.push(options.viewerUserId, options.viewerUserId);
    }

    if (options.gameId) {
      whereParts.push('r.game_id = ?');
      params.push(options.gameId);
    }

    const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

    const countRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM game_records r ${whereClause}`)
      .get(...params) as { cnt: number } | undefined;
    const total = countRow?.cnt ?? 0;

    if (total === 0) {
      return { records: [], total: 0 };
    }

    const rows = db
      .prepare(
        `SELECT r.* FROM game_records r ${whereClause} ORDER BY r.ended_at DESC LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset) as unknown as GameRecordRow[];

    if (rows.length === 0) {
      return { records: [], total };
    }

    const ids = rows.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(',');
    const playerRows = db
      .prepare(
        `SELECT * FROM game_record_players WHERE record_id IN (${placeholders}) ORDER BY id ASC`
      )
      .all(...ids) as unknown as GameRecordPlayerRow[];

    const playersByRecord = new Map<string, GameRecordPlayerItem[]>();
    for (const pr of playerRows) {
      const list = playersByRecord.get(pr.record_id) ?? [];
      list.push(mapPlayerRow(pr));
      playersByRecord.set(pr.record_id, list);
    }

    const records: GameRecordSummary[] = rows.map((r) => {
      const players = (playersByRecord.get(r.id) ?? []).map((p) => ({
        playerSeatId: p.playerSeatId,
        userId: p.userId,
        nickname: p.nickname,
        avatar: p.avatar,
        isGuest: p.isGuest,
        roleLabel: p.roleLabel,
        score: p.score,
        isWinner: p.isWinner
      }));
      return {
        id: r.id,
        roomId: r.room_id,
        roomTitle: r.room_title,
        ownerUserId: r.owner_user_id,
        ownerName: r.owner_name,
        gameId: r.game_id as GameId,
        gameName: r.game_name,
        entryPolicy: r.entry_policy === 'registered' ? 'registered' : 'guest',
        playerCount: r.player_count,
        winnerSummary: r.winner_summary,
        topicSummary: r.topic_summary,
        startedAt: r.started_at,
        endedAt: r.ended_at,
        durationSec: r.duration_sec,
        players
      };
    });

    return { records, total };
  }

  getRecordDetail(
    recordId: string,
    viewer: { userId: string; role: UserRole }
  ):
    { status: 'ok'; record: GameRecordDetail } | { status: 'not_found' } | { status: 'forbidden' } {
    const row = this.findRecordByIdStmt.get(recordId) as GameRecordRow | undefined;
    if (!row) {
      return { status: 'not_found' };
    }
    const playerRows = this.findPlayersByRecordIdStmt.all(
      recordId
    ) as unknown as GameRecordPlayerRow[];
    const players = playerRows.map(mapPlayerRow);

    if (viewer.role !== 'admin') {
      const isOwner = row.owner_user_id === viewer.userId;
      const isParticipant = players.some((p) => p.userId === viewer.userId);
      if (!isOwner && !isParticipant) {
        return { status: 'forbidden' };
      }
    }

    return {
      status: 'ok',
      record: {
        id: row.id,
        roomId: row.room_id,
        roomTitle: row.room_title,
        ownerUserId: row.owner_user_id,
        ownerName: row.owner_name,
        gameId: row.game_id as GameId,
        gameName: row.game_name,
        entryPolicy: row.entry_policy === 'registered' ? 'registered' : 'guest',
        playerCount: row.player_count,
        winnerSummary: row.winner_summary,
        topicSummary: row.topic_summary,
        result: safeJsonParse(row.result_json),
        startedAt: row.started_at,
        endedAt: row.ended_at,
        durationSec: row.duration_sec,
        players
      }
    };
  }

  deleteRecord(recordId: string): boolean {
    const res = this.deleteRecordStmt.run(recordId);
    return res.changes > 0;
  }
}
