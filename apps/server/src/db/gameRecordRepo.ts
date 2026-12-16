import type {
  AchievementBadgeItem,
  GameId,
  GameRecordDetail,
  GameRecordPlayerItem,
  GameRecordSummary,
  GameRecordSummaryDraft,
  PlayerLeaderboardItem,
  RecordStatsData,
  RoomEntryPolicy,
  StatsPeriod,
  UserRole
} from '@xigames/shared';
import type { AppDatabase } from './database.js';

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

export function isValidStatsPeriod(value: string): value is StatsPeriod {
  return value === 'today' || value === 'month' || value === 'all';
}

export function resolvePeriodStartMs(period: StatsPeriod, now = Date.now()): number | null {
  if (period === 'all') return null;
  const shanghaiDate = new Date(now + SHANGHAI_OFFSET_MS);
  const year = shanghaiDate.getUTCFullYear();
  const month = shanghaiDate.getUTCMonth();
  const day = shanghaiDate.getUTCDate();
  if (period === 'today') {
    return Date.UTC(year, month, day) - SHANGHAI_OFFSET_MS;
  }
  return Date.UTC(year, month, 1) - SHANGHAI_OFFSET_MS;
}

interface GameRecordRow {
  id: string;
  room_id: string;
  room_title: string;
  owner_user_id: string | null;
  owner_name: string;
  owner_display_name?: string | null;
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
  party_session_id?: string | null;
  party_step_id?: string | null;
  match_id?: string | null;
}

interface GameRecordPlayerRow {
  id: number;
  record_id: string;
  user_id: string | null;
  player_seat_id: string;
  nickname: string;
  avatar: string;
  user_display_name?: string | null;
  user_avatar?: string | null;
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
  partySessionId?: string | null;
  partyStepId?: string | null;
  matchId?: string | null;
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

function mapSummaryPlayer(row: GameRecordPlayerRow): GameRecordSummary['players'][number] {
  return {
    userId: row.user_id,
    playerSeatId: row.player_seat_id,
    nickname: row.is_guest ? row.nickname : (row.user_display_name ?? row.nickname),
    avatar: row.is_guest ? row.avatar : (row.user_avatar ?? row.avatar),
    isGuest: row.is_guest === 1,
    roleLabel: row.role_label,
    score: row.score,
    isWinner: row.is_winner === null ? null : row.is_winner === 1
  };
}

function mapPlayerRow(row: GameRecordPlayerRow): GameRecordPlayerItem {
  return {
    ...mapSummaryPlayer(row),
    id: row.id,
    recordId: row.record_id,
    detail: row.detail_json ? safeJsonParse(row.detail_json) : null
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function mapRecordSummary(
  row: GameRecordRow,
  players: GameRecordSummary['players'],
  result?: Record<string, unknown>
): GameRecordSummary {
  let winnerSummary = row.winner_summary;
  // 列表只为需要额外结算字段的玩法解析 JSON，避免逐局解析画作等大对象
  if (row.game_id === 'number-bomb') {
    const { loserPlayerId, secretBomb } = result ?? safeJsonParse(row.result_json);
    const losers = players.filter((p) =>
      loserPlayerId == null ? p.isWinner === false : p.playerSeatId === loserPlayerId
    );
    if (losers.length === 1 && typeof secretBomb === 'number') {
      winnerSummary = `${losers[0]!.nickname} 踩中炸弹（${secretBomb}）`;
    }
  } else if (row.game_id === 'taboo-head' || row.game_id === 'wavelength') {
    const winners = players.filter((p) => p.isWinner).map((p) => p.nickname);
    if (winners.length) {
      winnerSummary = `${winners.join('、')} ${row.game_id === 'taboo-head' ? '胜出' : '夺冠'}`;
    }
  } else if (row.game_id === 'party-toolbox') {
    const { scoreEntries, transactionCount } = result ?? safeJsonParse(row.result_json);
    const top: unknown = Array.isArray(scoreEntries) ? scoreEntries[0] : null;
    if (
      isObject(top) &&
      typeof top.score === 'number' &&
      typeof transactionCount === 'number' &&
      transactionCount > 0
    ) {
      const leader = players.find((p) => p.playerSeatId === top.playerId);
      if (leader) winnerSummary = `记分领跑：${leader.nickname}（${top.score} 分）`;
    }
  }

  return {
    id: row.id,
    roomId: row.room_id,
    roomTitle: row.room_title,
    ownerUserId: row.owner_user_id,
    ownerName: row.owner_display_name ?? row.owner_name,
    gameId: row.game_id as GameId,
    gameName: row.game_name,
    entryPolicy: row.entry_policy === 'registered' ? 'registered' : 'guest',
    playerCount: row.player_count,
    winnerSummary,
    topicSummary: row.topic_summary,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationSec: row.duration_sec,
    partySessionId: row.party_session_id ?? null,
    partyStepId: row.party_step_id ?? null,
    matchId: row.match_id ?? null,
    players
  };
}

// 只修改本次读取解析出的结构化昵称，不回写快照，也不在词条、题目、转盘选项中替换文字
function mapRecordResult(
  row: GameRecordRow,
  playerRows: GameRecordPlayerRow[],
  players: GameRecordPlayerItem[]
): Record<string, unknown> {
  const result = safeJsonParse(row.result_json);
  const names = new Map(players.map((p) => [p.playerSeatId, p.nickname]));
  // 老版的部分角色字段只存了昵称，同一局内能唯一确定席位时才可恢复
  const resolveName = (seat: unknown, snapshot: unknown) => {
    if (typeof seat === 'string') return names.get(seat) ?? snapshot;
    const matches = playerRows.filter((p) => p.nickname === snapshot);
    return matches.length === 1 ? (names.get(matches[0]!.player_seat_id) ?? snapshot) : snapshot;
  };

  switch (row.game_id) {
    case 'fake-artist': {
      result.playerNames = {
        ...(isObject(result.playerNames) ? result.playerNames : {}),
        ...Object.fromEntries(names)
      };
      result.fakePlayerName = resolveName(result.fakePlayerId, result.fakePlayerName);
      break;
    }
    case 'taboo-head': {
      // 旧版 cardsSummary 和参局明细均按 playerOrder 写入，明细按自增 id 读取
      if (Array.isArray(result.cardsSummary)) {
        const cards = result.cardsSummary;
        cards.forEach((item: unknown, index) => {
          if (!isObject(item)) return;
          const seat =
            cards.length === players.length && item.playerName === playerRows[index]?.nickname
              ? players[index]?.playerSeatId
              : undefined;
          item.playerName = resolveName(
            item.playerSeatId ?? item.playerId ?? seat,
            item.playerName
          );
        });
      }
      break;
    }
    case 'wavelength': {
      const winners = players.filter((p) => p.isWinner).map((p) => p.nickname);
      if (winners.length) result.winnerNames = winners;
      if (Array.isArray(result.leaderboard)) {
        for (const entry of result.leaderboard) {
          if (isObject(entry)) entry.name = resolveName(entry.playerId, entry.name);
        }
      }
      if (Array.isArray(result.roundHighlights)) {
        for (const round of result.roundHighlights) {
          if (isObject(round)) round.psychicName = resolveName(round.psychicId, round.psychicName);
        }
      }
      break;
    }
    case 'party-toolbox': {
      if (Array.isArray(result.scoreEntries)) {
        for (const entry of result.scoreEntries) {
          if (isObject(entry) && typeof entry.playerId === 'string') {
            entry.name = resolveName(entry.playerId, entry.name);
          }
        }
      }
      break;
    }
    case 'one-night-werewolf': {
      const eliminated = players.filter((p) => p.detail?.eliminated === true);
      if (!eliminated.length) break;
      result.eliminatedNames = eliminated.map((p) => p.nickname);
      const description = (snapshot: boolean) =>
        eliminated
          .map((p) => {
            const name = snapshot
              ? playerRows.find((pr) => pr.player_seat_id === p.playerSeatId)?.nickname
              : p.nickname;
            return `${name}（${p.roleLabel?.split('→').at(-1)}）`;
          })
          .join('、');
      const prefix = `被处决者：${description(true)}。`;
      if (typeof result.winReason === 'string' && result.winReason.startsWith(prefix)) {
        result.winReason = `被处决者：${description(false)}。${result.winReason.slice(prefix.length)}`;
      }
      break;
    }
    case 'codenames': {
      if (Array.isArray(result.clueSummary)) {
        for (const clue of result.clueSummary) {
          if (!isObject(clue)) continue;
          clue.spymasterName = resolveName(clue.spymasterId, clue.spymasterName);
          if (!Array.isArray(clue.guesses)) continue;
          for (const guess of clue.guesses) {
            if (isObject(guess)) guess.playerName = resolveName(guess.byPlayerId, guess.playerName);
          }
        }
      }
      break;
    }
  }
  return result;
}

export class GameRecordRepo {
  private readonly checkUserExistsStmt: PreparedStmt;
  private readonly checkPartySessionExistsStmt: PreparedStmt;
  private readonly insertRecordStmt: PreparedStmt;
  private readonly insertPlayerStmt: PreparedStmt;
  private readonly findRecordByIdStmt: PreparedStmt;
  private readonly findPlayersByRecordIdStmt: PreparedStmt;
  private readonly updateRecordSummaryStmt: PreparedStmt;
  private readonly deleteRecordStmt: PreparedStmt;

  constructor(private readonly database: AppDatabase) {
    const db = database.db;
    this.checkUserExistsStmt = db.prepare('SELECT 1 FROM users WHERE id = ? LIMIT 1');
    this.checkPartySessionExistsStmt = db.prepare(
      'SELECT 1 FROM party_sessions WHERE id = ? LIMIT 1'
    );
    this.insertRecordStmt = db.prepare(`
      INSERT OR IGNORE INTO game_records (
        id, room_id, room_title, owner_user_id, owner_name, game_id, game_name,
        entry_policy, player_count, winner_summary, topic_summary, result_json,
        started_at, ended_at, duration_sec, party_session_id, party_step_id, match_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this.insertPlayerStmt = db.prepare(`
      INSERT INTO game_record_players (
        record_id, user_id, player_seat_id, nickname, avatar, is_guest,
        role_label, score, is_winner, detail_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this.findRecordByIdStmt = db.prepare(`
      SELECT r.*, u.display_name AS owner_display_name
      FROM game_records r
      LEFT JOIN users u ON u.id = r.owner_user_id
      WHERE r.id = ?
      LIMIT 1
    `);
    this.findPlayersByRecordIdStmt = db.prepare(`
      SELECT
        grp.*,
        u.display_name AS user_display_name,
        u.avatar AS user_avatar
      FROM game_record_players grp
      LEFT JOIN users u ON u.id = grp.user_id
      WHERE grp.record_id = ?
      ORDER BY grp.id ASC
    `);
    this.updateRecordSummaryStmt = db.prepare(
      'UPDATE game_records SET winner_summary = ?, topic_summary = ?, result_json = ? WHERE id = ?'
    );
    this.deleteRecordStmt = db.prepare('DELETE FROM game_records WHERE id = ?');
  }

  updateRecordSummary(
    id: string,
    summary: { winnerSummary: string; topicSummary: string; result: Record<string, unknown> }
  ): void {
    this.updateRecordSummaryStmt.run(
      summary.winnerSummary,
      summary.topicSummary,
      JSON.stringify(summary.result ?? {}),
      id
    );
  }

  private resolveExistingUserId(userId: string | null | undefined): string | null {
    if (!userId) return null;
    const exists = this.checkUserExistsStmt.get(userId);
    return exists ? userId : null;
  }

  private resolveExistingPartySessionId(sessionId: string | null | undefined): string | null {
    if (!sessionId) return null;
    const exists = this.checkPartySessionExistsStmt.get(sessionId);
    return exists ? sessionId : null;
  }

  saveRecord(input: SaveGameRecordInput): void {
    const db = this.database.db;
    const ownerUserId = this.resolveExistingUserId(input.ownerUserId);
    const partySessionId = this.resolveExistingPartySessionId(input.partySessionId);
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
        input.durationSec,
        partySessionId,
        input.partyStepId ?? null,
        input.matchId ?? input.id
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
        `SELECT r.*, u.display_name AS owner_display_name
         FROM game_records r
         LEFT JOIN users u ON u.id = r.owner_user_id
         ${whereClause}
         ORDER BY r.ended_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset) as unknown as GameRecordRow[];

    return { records: this.mapSummaries(rows), total };
  }

  private mapSummaries(rows: GameRecordRow[]): GameRecordSummary[] {
    if (rows.length === 0) return [];
    const db = this.database.db;
    const ids = rows.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(',');
    const playerRows = db
      .prepare(
        `SELECT
           grp.*,
           u.display_name AS user_display_name,
           u.avatar AS user_avatar
         FROM game_record_players grp
         LEFT JOIN users u ON u.id = grp.user_id
         WHERE grp.record_id IN (${placeholders})
         ORDER BY grp.id ASC`
      )
      .all(...ids) as unknown as GameRecordPlayerRow[];

    const playersByRecord = new Map<string, GameRecordSummary['players']>();
    for (const pr of playerRows) {
      const list = playersByRecord.get(pr.record_id) ?? [];
      list.push(mapSummaryPlayer(pr));
      playersByRecord.set(pr.record_id, list);
    }
    return rows.map((row) => mapRecordSummary(row, playersByRecord.get(row.id) ?? []));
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

    const result = mapRecordResult(row, playerRows, players);
    return {
      status: 'ok',
      record: { ...mapRecordSummary(row, players, result), result, players }
    };
  }

  deleteRecord(recordId: string): boolean {
    const res = this.deleteRecordStmt.run(recordId);
    return res.changes > 0;
  }

  listRecordsByPeriod(options: {
    period: StatsPeriod;
    viewerUserId: string;
    viewerRole: UserRole;
    scope?: 'mine' | 'all';
    limit?: number;
    now?: number;
  }): GameRecordSummary[] {
    const db = this.database.db;
    const limit = Math.min(50, Math.max(1, options.limit ?? 30));
    const showAll = options.viewerRole === 'admin' && options.scope === 'all';
    const startMs = resolvePeriodStartMs(options.period, options.now);

    const whereParts: string[] = [];
    const params: Array<string | number> = [];
    if (!showAll) {
      whereParts.push(
        '(r.owner_user_id = ? OR EXISTS (SELECT 1 FROM game_record_players grp WHERE grp.record_id = r.id AND grp.user_id = ?))'
      );
      params.push(options.viewerUserId, options.viewerUserId);
    }
    if (startMs !== null) {
      whereParts.push('r.ended_at >= ?');
      params.push(startMs);
    }

    const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT r.*, u.display_name AS owner_display_name
         FROM game_records r
         LEFT JOIN users u ON u.id = r.owner_user_id
         ${whereClause}
         ORDER BY r.ended_at DESC, r.id DESC
         LIMIT ?`
      )
      .all(...params, limit) as unknown as GameRecordRow[];

    return this.mapSummaries(rows);
  }

  getStats(options: {
    period: StatsPeriod;
    viewerUserId: string;
    viewerRole: UserRole;
    scope?: 'mine' | 'all';
    now?: number;
  }): RecordStatsData {
    const db = this.database.db;
    const showAll = options.viewerRole === 'admin' && options.scope === 'all';
    const startMs = resolvePeriodStartMs(options.period, options.now);

    const whereParts: string[] = [];
    const params: Array<string | number> = [];
    if (!showAll) {
      whereParts.push(
        '(r.owner_user_id = ? OR EXISTS (SELECT 1 FROM game_record_players grp WHERE grp.record_id = r.id AND grp.user_id = ?))'
      );
      params.push(options.viewerUserId, options.viewerUserId);
    }
    if (startMs !== null) {
      whereParts.push('r.ended_at >= ?');
      params.push(startMs);
    }

    const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
    const recordRows = db
      .prepare(
        `SELECT id, game_id, game_name FROM game_records r ${whereClause} ORDER BY r.ended_at ASC, r.id ASC`
      )
      .all(...params) as Array<{ id: string; game_id: string; game_name: string }>;

    if (recordRows.length === 0) {
      return {
        period: options.period,
        totalGames: 0,
        totalPlayers: 0,
        leaderboard: [],
        achievements: buildEmptyAchievements()
      };
    }

    const recordMetaMap = new Map(
      recordRows.map((r) => [r.id, { gameId: r.game_id, gameName: r.game_name }])
    );

    const playerJoinWhere = whereClause ? `${whereClause} AND` : 'WHERE';
    const playerRows = db
      .prepare(
        `
        SELECT
          grp.record_id,
          grp.user_id,
          grp.nickname,
          grp.avatar,
          grp.is_guest,
          grp.is_winner,
          u.display_name AS user_display_name,
          u.avatar AS user_avatar,
          u.avatar_version AS user_avatar_version
        FROM game_record_players grp
        INNER JOIN game_records r ON r.id = grp.record_id
        LEFT JOIN users u ON u.id = grp.user_id
        ${playerJoinWhere} grp.is_guest = 0
          AND grp.user_id IS NOT NULL
        ORDER BY grp.id ASC
        `
      )
      .all(...params) as Array<{
      record_id: string;
      user_id: string;
      nickname: string;
      avatar: string;
      is_guest: number;
      is_winner: number | null;
      user_display_name: string | null;
      user_avatar: string | null;
      user_avatar_version: number | null;
    }>;

    interface PlayerAcc {
      userId: string;
      nickname: string;
      avatar: string;
      avatarVersion: number;
      totalGames: number;
      wins: number;
      losses: number;
      maxWinStreak: number;
      currentWinStreak: number;
      undercoverWins: number;
      gameCounts: Map<string, number>;
    }

    const accByUser = new Map<string, PlayerAcc>();
    const rowsByRecord = new Map<string, typeof playerRows>();
    for (const pr of playerRows) {
      const list = rowsByRecord.get(pr.record_id) ?? [];
      list.push(pr);
      rowsByRecord.set(pr.record_id, list);
    }

    // 按对局时间升序逐场统计，保证连胜严格按真实时间顺序推导
    for (const rec of recordRows) {
      const meta = recordMetaMap.get(rec.id);
      const playersInRec = rowsByRecord.get(rec.id) ?? [];
      const seenInRec = new Set<string>();

      for (const p of playersInRec) {
        if (!p.user_id || seenInRec.has(p.user_id)) continue;
        seenInRec.add(p.user_id);

        let acc = accByUser.get(p.user_id);
        if (!acc) {
          acc = {
            userId: p.user_id,
            nickname: p.user_display_name ?? p.nickname,
            avatar: p.user_avatar ?? p.avatar,
            avatarVersion: p.user_avatar_version ?? 0,
            totalGames: 0,
            wins: 0,
            losses: 0,
            maxWinStreak: 0,
            currentWinStreak: 0,
            undercoverWins: 0,
            gameCounts: new Map()
          };
          accByUser.set(p.user_id, acc);
        } else {
          acc.nickname = p.user_display_name ?? p.nickname;
          acc.avatar = p.user_avatar ?? p.avatar;
          acc.avatarVersion = p.user_avatar_version ?? acc.avatarVersion;
        }

        acc.totalGames += 1;
        if (meta?.gameName) {
          acc.gameCounts.set(meta.gameName, (acc.gameCounts.get(meta.gameName) ?? 0) + 1);
        }

        if (p.is_winner === 1) {
          acc.wins += 1;
          acc.currentWinStreak += 1;
          if (acc.currentWinStreak > acc.maxWinStreak) {
            acc.maxWinStreak = acc.currentWinStreak;
          }
          if (meta?.gameId === 'undercover') {
            acc.undercoverWins += 1;
          }
        } else if (p.is_winner === 0) {
          acc.losses += 1;
          acc.currentWinStreak = 0;
        }
      }
    }

    const leaderboard: PlayerLeaderboardItem[] = [...accByUser.values()]
      .map((acc) => {
        const judged = acc.wins + acc.losses;
        const winRate = judged > 0 ? Math.round((acc.wins / judged) * 100) : 0;
        let favoriteGameName: string | null = null;
        let topGameCount = 0;
        for (const [name, cnt] of acc.gameCounts) {
          if (cnt > topGameCount) {
            topGameCount = cnt;
            favoriteGameName = name;
          }
        }
        return {
          userId: acc.userId,
          nickname: acc.nickname,
          avatar: acc.avatar,
          avatarVersion: acc.avatarVersion,
          totalGames: acc.totalGames,
          wins: acc.wins,
          losses: acc.losses,
          winRate,
          maxWinStreak: acc.maxWinStreak,
          currentWinStreak: acc.currentWinStreak,
          favoriteGameName
        };
      })
      .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || b.totalGames - a.totalGames);

    const achievements = computeAchievements(leaderboard, accByUser);

    return {
      period: options.period,
      totalGames: recordRows.length,
      totalPlayers: leaderboard.length,
      leaderboard,
      achievements
    };
  }
}

function buildEmptyAchievements(): AchievementBadgeItem[] {
  return [
    {
      id: 'win-rate-king',
      title: '胜率之王',
      emoji: '👑',
      metricLabel: '需 ≥2 局有效胜负',
      holders: []
    },
    { id: 'streak-master', title: '连胜王者', emoji: '🔥', metricLabel: '需 ≥2 连胜', holders: [] },
    { id: 'iron-man', title: '局王劳模', emoji: '🛡️', metricLabel: '虚位以待', holders: [] },
    { id: 'undercover-ace', title: '卧底克星', emoji: '🕵️', metricLabel: '虚位以待', holders: [] }
  ];
}

function computeAchievements(
  leaderboard: PlayerLeaderboardItem[],
  accByUser: Map<string, { undercoverWins: number }>
): AchievementBadgeItem[] {
  const toHolder = (item: PlayerLeaderboardItem) => ({
    userId: item.userId,
    nickname: item.nickname,
    avatar: item.avatar
  });

  // 1. 胜率之王（至少 2 局有效胜负且胜率 > 0）
  const rateCandidates = leaderboard.filter((p) => p.wins + p.losses >= 2 && p.winRate > 0);
  const maxWinRate = rateCandidates.reduce((m, p) => Math.max(m, p.winRate), 0);
  const winRateHolders =
    maxWinRate > 0 ? rateCandidates.filter((p) => p.winRate === maxWinRate).map(toHolder) : [];

  // 2. 连胜王者（最高连胜 >= 2）
  const streakCandidates = leaderboard.filter((p) => p.maxWinStreak >= 2);
  const maxStreak = streakCandidates.reduce((m, p) => Math.max(m, p.maxWinStreak), 0);
  const streakHolders =
    maxStreak >= 2
      ? streakCandidates.filter((p) => p.maxWinStreak === maxStreak).map(toHolder)
      : [];

  // 3. 局王劳模（参战 >= 1 局）
  const maxGames = leaderboard.reduce((m, p) => Math.max(m, p.totalGames), 0);
  const ironHolders =
    maxGames >= 1 ? leaderboard.filter((p) => p.totalGames === maxGames).map(toHolder) : [];

  // 4. 卧底克星（谁是卧底胜场 >= 1）
  const maxUcWins = leaderboard.reduce(
    (m, p) => Math.max(m, accByUser.get(p.userId)?.undercoverWins ?? 0),
    0
  );
  const ucHolders =
    maxUcWins >= 1
      ? leaderboard
          .filter((p) => (accByUser.get(p.userId)?.undercoverWins ?? 0) === maxUcWins)
          .map(toHolder)
      : [];

  return [
    {
      id: 'win-rate-king',
      title: '胜率之王',
      emoji: '👑',
      metricLabel: winRateHolders.length > 0 ? `${maxWinRate}% 胜率` : '需 ≥2 局有效胜负',
      holders: winRateHolders
    },
    {
      id: 'streak-master',
      title: '连胜王者',
      emoji: '🔥',
      metricLabel: streakHolders.length > 0 ? `${maxStreak} 连胜` : '需 ≥2 连胜',
      holders: streakHolders
    },
    {
      id: 'iron-man',
      title: '局王劳模',
      emoji: '🛡️',
      metricLabel: ironHolders.length > 0 ? `参战 ${maxGames} 局` : '虚位以待',
      holders: ironHolders
    },
    {
      id: 'undercover-ace',
      title: '卧底克星',
      emoji: '🕵️',
      metricLabel: ucHolders.length > 0 ? `卧底 ${maxUcWins} 胜` : '虚位以待',
      holders: ucHolders
    }
  ];
}
