import type {
  GameId,
  GameRecordSummary,
  PartyAwardHolder,
  PartyAwardItem,
  PartyParticipantSummary,
  PartySessionReport,
  PartySessionSummaryItem,
  PartyShareOptions,
  PartySummaryResult,
  PublicPartyReportPayload,
  UserRole
} from '@xigames/shared';
import type { AppDatabase } from './database.js';

interface PartySessionRow {
  id: string;
  room_id: string;
  room_title: string;
  owner_user_id: string | null;
  owner_name: string;
  owner_display_name?: string | null;
  title: string;
  preset_id: string | null;
  status: string;
  started_at: number;
  ended_at: number | null;
  created_at: number;
  updated_at: number;
}

interface SessionMatchRow {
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
  party_session_id: string | null;
  party_step_id: string | null;
  match_id: string | null;
}

interface SessionPlayerRow {
  record_id: string;
  user_id: string | null;
  player_seat_id: string;
  nickname: string;
  avatar: string;
  user_display_name?: string | null;
  user_avatar?: string | null;
  user_avatar_version?: number | null;
  is_guest: number;
  role_label: string | null;
  score: number | null;
  is_winner: number | null;
  detail_json: string | null;
}

export interface UpsertPartySessionInput {
  id: string;
  roomId: string;
  roomTitle: string;
  ownerUserId: string | null;
  ownerName: string;
  title: string;
  presetId: string | null;
  status: 'active' | 'ended';
  startedAt: number;
  endedAt: number | null;
}

interface ParticipantAccumulator {
  participantKey: string;
  userId: string | null;
  playerSeatId: string;
  nickname: string;
  avatar: string;
  avatarVersion: number;
  isGuest: boolean;
  gamesPlayed: number;
  decidedGames: number;
  wins: number;
  losses: number;
  actingWins: number;
  actingGames: number;
  soulMateCount: number;
  artistCount: number;
  artistAwards: number;
  pitDiggerCount: number;
  seerCount: number;
  seerGames: number;
}

const ACTING_GAMES = new Set<string>([
  'undercover',
  'one-night-werewolf',
  'fake-artist',
  'tall-tales',
  'secret-missions'
]);

const PIT_DIGGER_GAMES = new Set<string>([
  'taboo-head',
  'most-likely',
  'truth-or-dare',
  'minority-night'
]);

const SEER_GAMES = new Set<string>([
  'who-said-it',
  'tall-tales',
  'undercover',
  'one-night-werewolf',
  'wavelength'
]);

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

function toParticipantKey(row: Pick<SessionPlayerRow, 'user_id' | 'player_seat_id'>): string {
  // 注册成员按已确认用户归属，游客按本场席位归属：改名不拆人，同名不合并
  return row.user_id ? `user:${row.user_id}` : `seat:${row.player_seat_id}`;
}

function toHolder(acc: ParticipantAccumulator): PartyAwardHolder {
  return {
    participantKey: acc.participantKey,
    userId: acc.userId,
    nickname: acc.nickname,
    avatar: acc.avatar,
    avatarVersion: acc.avatarVersion,
    isGuest: acc.isGuest
  };
}

function formatDurationLabel(sec: number): string {
  if (sec < 60) return `${sec} 秒`;
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${mins} 分钟`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} 小时 ${m} 分钟` : `${h} 小时`;
}

export function buildPartyTemplateSummary(report: {
  title: string;
  playerCount: number;
  matchCount: number;
  sessionDurationSec: number;
  totalPlayDurationSec: number;
  gameNames: string[];
  awards: PartyAwardItem[];
}): PartySummaryResult {
  const gamesText = report.gameNames.length > 0 ? report.gameNames.join('、') : '多款聚会玩法';
  const mvp = report.awards.find((a) => a.id === 'party-mvp' && a.holders.length > 0);
  const highlightAwards = report.awards.filter((a) => a.holders.length > 0).slice(0, 3);

  const headline = `${report.title} · ${report.playerCount} 人连玩 ${report.matchCount} 局`;
  const paragraphs: string[] = [
    `本场聚会历时 ${formatDurationLabel(report.sessionDurationSec)}（对局累计 ${formatDurationLabel(report.totalPlayDurationSec)}），${report.playerCount} 位玩家先后完成了 ${report.matchCount} 局有效结算，体验了 ${gamesText}。`
  ];

  if (mvp) {
    const names = mvp.holders.map((h) => h.nickname).join('、');
    paragraphs.push(`本场 MVP 由 ${names} 摘得（${mvp.metricLabel}）。`);
  }

  if (highlightAwards.length > 0) {
    const snippets = highlightAwards.map(
      (a) =>
        `${a.emoji} ${a.title}：${a.holders.map((h) => h.nickname).join('、')}（${a.metricLabel}）`
    );
    paragraphs.push(`本场亮点称号：${snippets.join('；')}。`);
  }

  return {
    source: 'template',
    headline,
    paragraphs,
    generatedAt: Date.now()
  };
}

function computePartyAwards(accs: ParticipantAccumulator[]): PartyAwardItem[] {
  const awards: PartyAwardItem[] = [];

  // 1. 本场 MVP：至少参与 2 局可判胜负对局，优先按胜率，其次胜场，再次参与局数；并列共享
  const mvpEligible = accs.filter((a) => a.decidedGames >= 2 && a.wins > 0);
  let mvpHolders: ParticipantAccumulator[] = [];
  let mvpMetric = '需至少 2 局可判胜负对局';
  if (mvpEligible.length > 0) {
    mvpEligible.sort((a, b) => {
      const rateDiff = b.wins / b.decidedGames - a.wins / a.decidedGames;
      if (Math.abs(rateDiff) > 1e-6) return rateDiff;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.gamesPlayed - a.gamesPlayed;
    });
    const best = mvpEligible[0]!;
    const bestRate = best.wins / best.decidedGames;
    mvpHolders = mvpEligible.filter(
      (a) => Math.abs(a.wins / a.decidedGames - bestRate) <= 1e-6 && a.wins === best.wins
    );
    mvpMetric = `胜率 ${Math.round(bestRate * 100)}%（${best.wins}/${best.decidedGames} 局）`;
  }
  awards.push({
    id: 'party-mvp',
    title: '本场 MVP',
    emoji: '🏆',
    description: '至少 2 局可判胜负对局中胜率最高',
    metricLabel: mvpMetric,
    holders: mvpHolders.map(toHolder)
  });

  // 2. 最佳演技：演技类游戏胜场最多（最低 1 胜）
  const actorEligible = accs.filter((a) => a.actingWins >= 1);
  let actorHolders: ParticipantAccumulator[] = [];
  let actorMetric = '暂无演技类胜场';
  if (actorEligible.length > 0) {
    const maxWins = Math.max(...actorEligible.map((a) => a.actingWins));
    actorHolders = actorEligible.filter((a) => a.actingWins === maxWins);
    const sampleGames = actorHolders[0]!.actingGames;
    actorMetric = `演技类 ${maxWins} 胜 / ${sampleGames} 局`;
  }
  awards.push({
    id: 'best-actor',
    title: '最佳演技',
    emoji: '🎭',
    description: '卧底、狼人杀、卧底画画、撒谎局、秘密任务胜场最多',
    metricLabel: actorMetric,
    holders: actorHolders.map(toHolder)
  });

  // 3. 全场倒霉蛋：可判胜负对局落败次数最多（最低 1 败），同败场比败率
  const unluckyEligible = accs.filter((a) => a.losses >= 1);
  let unluckyHolders: ParticipantAccumulator[] = [];
  let unluckyMetric = '暂无落败记录';
  if (unluckyEligible.length > 0) {
    unluckyEligible.sort((a, b) => {
      if (b.losses !== a.losses) return b.losses - a.losses;
      return b.losses / Math.max(1, b.decidedGames) - a.losses / Math.max(1, a.decidedGames);
    });
    const worst = unluckyEligible[0]!;
    const worstRate = worst.losses / Math.max(1, worst.decidedGames);
    unluckyHolders = unluckyEligible.filter(
      (a) =>
        a.losses === worst.losses &&
        Math.abs(a.losses / Math.max(1, a.decidedGames) - worstRate) <= 1e-6
    );
    unluckyMetric = `落败 ${worst.losses}/${worst.decidedGames} 局`;
  }
  awards.push({
    id: 'unlucky-star',
    title: '全场倒霉蛋',
    emoji: '💣',
    description: '可判胜负对局中落败或踩雷次数最多',
    metricLabel: unluckyMetric,
    holders: unluckyHolders.map(toHolder)
  });

  // 4. 灵魂知己：波长默契榜或默契拷问达标次数最多（最低 1 次）
  const soulEligible = accs.filter((a) => a.soulMateCount >= 1);
  let soulHolders: ParticipantAccumulator[] = [];
  let soulMetric = '暂无默契局样本';
  if (soulEligible.length > 0) {
    const maxCount = Math.max(...soulEligible.map((a) => a.soulMateCount));
    soulHolders = soulEligible.filter((a) => a.soulMateCount === maxCount);
    soulMetric = `默契达标 ${maxCount} 次`;
  }
  awards.push({
    id: 'soul-mate',
    title: '灵魂知己',
    emoji: '💞',
    description: '波长关系榜或默契拷问中默契达标最多',
    metricLabel: soulMetric,
    holders: soulHolders.map(toHolder)
  });

  // 5. 抽象艺术家：卧底画画获奖或高能参赛最多（最低 1 局）
  const artistEligible = accs.filter((a) => a.artistAwards >= 1 || a.artistCount >= 1);
  let artistHolders: ParticipantAccumulator[] = [];
  let artistMetric = '暂无卧底画画样本';
  if (artistEligible.length > 0) {
    artistEligible.sort((a, b) =>
      b.artistAwards !== a.artistAwards
        ? b.artistAwards - a.artistAwards
        : b.artistCount - a.artistCount
    );
    const top = artistEligible[0]!;
    artistHolders = artistEligible.filter(
      (a) => a.artistAwards === top.artistAwards && a.artistCount === top.artistCount
    );
    artistMetric =
      top.artistAwards > 0
        ? `画作获奖 ${top.artistAwards} 次（参与 ${top.artistCount} 局）`
        : `参与卧底画画 ${top.artistCount} 局`;
  }
  awards.push({
    id: 'abstract-artist',
    title: '抽象艺术家',
    emoji: '🎨',
    description: '卧底画画中获奖或出镜次数最多',
    metricLabel: artistMetric,
    holders: artistHolders.map(toHolder)
  });

  // 6. 全场挖坑王：互损/坑人玩法获胜或高光次数最多（最低 1 次）
  const pitEligible = accs.filter((a) => a.pitDiggerCount >= 1);
  let pitHolders: ParticipantAccumulator[] = [];
  let pitMetric = '暂无互损局样本';
  if (pitEligible.length > 0) {
    const maxCount = Math.max(...pitEligible.map((a) => a.pitDiggerCount));
    pitHolders = pitEligible.filter((a) => a.pitDiggerCount === maxCount);
    pitMetric = `互损玩法高光 ${maxCount} 局`;
  }
  awards.push({
    id: 'pit-digger',
    title: '全场挖坑王',
    emoji: '😈',
    description: '禁忌词、今晚谁最像、真心话、少数派之夜中胜出最多',
    metricLabel: pitMetric,
    holders: pitHolders.map(toHolder)
  });

  // 7. 看透一切的人：推理/识破玩法胜出最多（最低 1 次）
  const seerEligible = accs.filter((a) => a.seerCount >= 1);
  let seerHolders: ParticipantAccumulator[] = [];
  let seerMetric = '暂无推理识破样本';
  if (seerEligible.length > 0) {
    const maxCount = Math.max(...seerEligible.map((a) => a.seerCount));
    seerHolders = seerEligible.filter((a) => a.seerCount === maxCount);
    seerMetric = `识破胜出 ${maxCount}/${seerHolders[0]!.seerGames} 局`;
  }
  awards.push({
    id: 'seer-master',
    title: '看透一切的人',
    emoji: '🔮',
    description: '谁说的、撒谎局、卧底、狼人杀、波长中识破最多',
    metricLabel: seerMetric,
    holders: seerHolders.map(toHolder)
  });

  return awards;
}

export class PartySessionRepo {
  constructor(private readonly database: AppDatabase) {}

  upsertSession(input: UpsertPartySessionInput): void {
    const db = this.database.db;
    const now = Date.now();
    const ownerExists = input.ownerUserId
      ? Boolean(db.prepare('SELECT 1 FROM users WHERE id = ? LIMIT 1').get(input.ownerUserId))
      : false;
    db.prepare(
      `
      INSERT INTO party_sessions (
        id, room_id, room_title, owner_user_id, owner_name, title, preset_id,
        status, started_at, ended_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        status = excluded.status,
        ended_at = COALESCE(excluded.ended_at, party_sessions.ended_at),
        updated_at = excluded.updated_at
    `
    ).run(
      input.id,
      input.roomId,
      input.roomTitle,
      ownerExists ? input.ownerUserId : null,
      input.ownerName,
      input.title.slice(0, 60),
      input.presetId,
      input.status,
      input.startedAt,
      input.endedAt,
      now,
      now
    );
  }

  markSessionEnded(sessionId: string, endedAt = Date.now()): void {
    this.database.db
      .prepare(
        "UPDATE party_sessions SET status = 'ended', ended_at = COALESCE(ended_at, ?), updated_at = ? WHERE id = ?"
      )
      .run(endedAt, endedAt, sessionId);
  }

  private getMatchesForSession(sessionId: string): {
    matches: SessionMatchRow[];
    playersByRecord: Map<string, SessionPlayerRow[]>;
  } {
    const db = this.database.db;
    const matches = db
      .prepare(
        `
        SELECT * FROM game_records
        WHERE party_session_id = ?
        ORDER BY ended_at ASC, id ASC
      `
      )
      .all(sessionId) as unknown as SessionMatchRow[];

    const playersByRecord = new Map<string, SessionPlayerRow[]>();
    if (matches.length === 0) return { matches, playersByRecord };

    const placeholders = matches.map(() => '?').join(',');
    const playerRows = db
      .prepare(
        `
        SELECT
          grp.record_id, grp.user_id, grp.player_seat_id, grp.nickname, grp.avatar,
          grp.is_guest, grp.role_label, grp.score, grp.is_winner, grp.detail_json,
          u.display_name AS user_display_name, u.avatar AS user_avatar,
          u.avatar_version AS user_avatar_version
        FROM game_record_players grp
        LEFT JOIN users u ON u.id = grp.user_id
        WHERE grp.record_id IN (${placeholders})
        ORDER BY grp.id ASC
      `
      )
      .all(...matches.map((m) => m.id)) as unknown as SessionPlayerRow[];

    for (const p of playerRows) {
      const list = playersByRecord.get(p.record_id) ?? [];
      list.push(p);
      playersByRecord.set(p.record_id, list);
    }

    return { matches, playersByRecord };
  }

  private buildReportFromRow(row: PartySessionRow): PartySessionReport {
    const { matches, playersByRecord } = this.getMatchesForSession(row.id);
    const accMap = new Map<string, ParticipantAccumulator>();
    const gameNamesSet = new Set<string>();
    let totalPlayDurationSec = 0;
    let lastMatchEndedAt = row.started_at;

    const records: GameRecordSummary[] = [];

    for (const m of matches) {
      totalPlayDurationSec += Math.max(0, m.duration_sec);
      if (m.ended_at > lastMatchEndedAt) lastMatchEndedAt = m.ended_at;
      gameNamesSet.add(m.game_name);

      const mPlayers = playersByRecord.get(m.id) ?? [];
      const parsedResult = safeJsonParse(m.result_json);

      // B03 波长默契榜识别：若 result.relationships.bestSync 存在，记录对应席位
      const bestSyncSeats = new Set<string>();
      if (m.game_id === 'wavelength') {
        const rel = parsedResult.relationships as
          { bestSync?: Array<{ pair?: [string, string] }> } | undefined;
        if (Array.isArray(rel?.bestSync)) {
          for (const item of rel.bestSync) {
            if (Array.isArray(item.pair)) {
              for (const seat of item.pair) bestSyncSeats.add(seat);
            }
          }
        }
      }

      // 卧底画画获奖席位识别
      const fakeArtistAwardSeats = new Set<string>();
      if (m.game_id === 'fake-artist') {
        const awardsObj = parsedResult.awards as
          Array<{ playerId?: string; winners?: string[] }> | undefined;
        if (Array.isArray(awardsObj)) {
          for (const a of awardsObj) {
            if (typeof a.playerId === 'string') fakeArtistAwardSeats.add(a.playerId);
            if (Array.isArray(a.winners)) {
              for (const w of a.winners) fakeArtistAwardSeats.add(w);
            }
          }
        }
      }

      const summaryPlayers: GameRecordSummary['players'] = [];

      for (const p of mPlayers) {
        const key = toParticipantKey(p);
        const displayName = p.is_guest ? p.nickname : (p.user_display_name ?? p.nickname);
        const displayAvatar = p.is_guest ? p.avatar : (p.user_avatar ?? p.avatar);
        const avatarVersion = p.is_guest ? 0 : (p.user_avatar_version ?? 0);
        const isWinner = p.is_winner === null ? null : p.is_winner === 1;

        summaryPlayers.push({
          playerSeatId: p.player_seat_id,
          userId: p.user_id,
          nickname: displayName,
          avatar: displayAvatar,
          avatarVersion,
          isGuest: p.is_guest === 1,
          roleLabel: p.role_label,
          score: p.score,
          isWinner
        });

        let acc = accMap.get(key);
        if (!acc) {
          acc = {
            participantKey: key,
            userId: p.user_id,
            playerSeatId: p.player_seat_id,
            nickname: displayName,
            avatar: displayAvatar,
            avatarVersion,
            isGuest: p.is_guest === 1,
            gamesPlayed: 0,
            decidedGames: 0,
            wins: 0,
            losses: 0,
            actingWins: 0,
            actingGames: 0,
            soulMateCount: 0,
            artistCount: 0,
            artistAwards: 0,
            pitDiggerCount: 0,
            seerCount: 0,
            seerGames: 0
          };
          accMap.set(key, acc);
        } else {
          // 保留同场最新昵称和头像，改名不拆人
          acc.nickname = displayName;
          acc.avatar = displayAvatar;
          acc.avatarVersion = avatarVersion;
        }

        acc.gamesPlayed += 1;
        if (isWinner !== null) {
          acc.decidedGames += 1;
          if (isWinner) acc.wins += 1;
          else acc.losses += 1;
        }

        if (ACTING_GAMES.has(m.game_id)) {
          acc.actingGames += 1;
          if (isWinner) acc.actingWins += 1;
        }
        if (m.game_id === 'duo-sync' && isWinner) {
          acc.soulMateCount += 1;
        }
        if (bestSyncSeats.has(p.player_seat_id)) {
          acc.soulMateCount += 1;
        }
        if (m.game_id === 'fake-artist') {
          acc.artistCount += 1;
          if (fakeArtistAwardSeats.has(p.player_seat_id) || isWinner) {
            acc.artistAwards += 1;
          }
        }
        if (PIT_DIGGER_GAMES.has(m.game_id) && isWinner) {
          acc.pitDiggerCount += 1;
        }
        if (SEER_GAMES.has(m.game_id)) {
          acc.seerGames += 1;
          if (isWinner) acc.seerCount += 1;
        }
      }

      records.push({
        id: m.id,
        roomId: m.room_id,
        roomTitle: m.room_title,
        ownerUserId: m.owner_user_id,
        ownerName: m.owner_name,
        gameId: m.game_id as GameId,
        gameName: m.game_name,
        entryPolicy: m.entry_policy === 'registered' ? 'registered' : 'guest',
        playerCount: m.player_count,
        winnerSummary: m.winner_summary,
        topicSummary: m.topic_summary,
        startedAt: m.started_at,
        endedAt: m.ended_at,
        durationSec: m.duration_sec,
        partySessionId: m.party_session_id,
        partyStepId: m.party_step_id,
        matchId: m.match_id,
        players: summaryPlayers
      });
    }

    const accList = [...accMap.values()];
    const participants: PartyParticipantSummary[] = accList
      .map((a) => ({
        participantKey: a.participantKey,
        userId: a.userId,
        playerSeatId: a.playerSeatId,
        nickname: a.nickname,
        avatar: a.avatar,
        avatarVersion: a.avatarVersion,
        isGuest: a.isGuest,
        gamesPlayed: a.gamesPlayed,
        decidedGames: a.decidedGames,
        wins: a.wins,
        losses: a.losses,
        winRate: a.decidedGames > 0 ? Math.round((a.wins / a.decidedGames) * 100) : null
      }))
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
        return a.nickname.localeCompare(b.nickname, 'zh-CN');
      });

    const awards = computePartyAwards(accList);
    const effectiveEnd = row.ended_at ?? (matches.length > 0 ? lastMatchEndedAt : row.updated_at);
    const sessionDurationSec = Math.max(0, Math.round((effectiveEnd - row.started_at) / 1000));
    const gameNames = [...gameNamesSet];

    const summaryBase = {
      id: row.id,
      roomId: row.room_id,
      roomTitle: row.room_title,
      ownerUserId: row.owner_user_id,
      ownerName: row.owner_display_name ?? row.owner_name,
      title: row.title,
      presetId: row.preset_id,
      status: (row.status === 'ended' ? 'ended' : 'active') as 'active' | 'ended',
      startedAt: row.started_at,
      endedAt: row.ended_at,
      sessionDurationSec,
      totalPlayDurationSec,
      matchCount: matches.length,
      playerCount: participants.length,
      gameNames
    };

    return {
      ...summaryBase,
      participants,
      awards,
      records,
      templateSummary: buildPartyTemplateSummary({
        ...summaryBase,
        awards
      })
    };
  }

  listSessions(options: {
    viewerUserId: string;
    viewerRole: UserRole;
    scope?: 'mine' | 'all';
    limit?: number;
  }): PartySessionSummaryItem[] {
    const db = this.database.db;
    const isAll = options.viewerRole === 'admin' && options.scope === 'all';
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));

    const rows = (isAll
      ? db
          .prepare(
            `
              SELECT ps.*, u.display_name AS owner_display_name
              FROM party_sessions ps
              LEFT JOIN users u ON u.id = ps.owner_user_id
              WHERE EXISTS (SELECT 1 FROM game_records gr WHERE gr.party_session_id = ps.id)
              ORDER BY ps.started_at DESC
              LIMIT ?
            `
          )
          .all(limit)
      : db
          .prepare(
            `
              SELECT ps.*, u.display_name AS owner_display_name
              FROM party_sessions ps
              LEFT JOIN users u ON u.id = ps.owner_user_id
              WHERE EXISTS (SELECT 1 FROM game_records gr WHERE gr.party_session_id = ps.id)
                AND (
                  ps.owner_user_id = ?
                  OR EXISTS (
                    SELECT 1 FROM game_records gr
                    JOIN game_record_players grp ON grp.record_id = gr.id
                    WHERE gr.party_session_id = ps.id AND grp.user_id = ?
                  )
                )
              ORDER BY ps.started_at DESC
              LIMIT ?
            `
          )
          .all(options.viewerUserId, options.viewerUserId, limit)) as unknown as PartySessionRow[];

    return rows.map((row) => {
      const report = this.buildReportFromRow(row);
      const { participants: _p, awards: _a, records: _r, templateSummary: _t, ...summary } = report;
      return summary;
    });
  }

  getSessionReport(
    sessionId: string,
    viewer?: { userId: string; role: UserRole }
  ):
    | { status: 'ok'; report: PartySessionReport }
    | { status: 'not_found' }
    | { status: 'forbidden' } {
    const db = this.database.db;
    const row = db
      .prepare(
        `
        SELECT ps.*, u.display_name AS owner_display_name
        FROM party_sessions ps
        LEFT JOIN users u ON u.id = ps.owner_user_id
        WHERE ps.id = ?
        LIMIT 1
      `
      )
      .get(sessionId) as unknown as PartySessionRow | undefined;

    if (!row) return { status: 'not_found' };

    const report = this.buildReportFromRow(row);
    if (viewer && viewer.role !== 'admin') {
      const isOwner = row.owner_user_id === viewer.userId;
      const isParticipant = report.participants.some((p) => p.userId === viewer.userId);
      if (!isOwner && !isParticipant) {
        return { status: 'forbidden' };
      }
    }

    return { status: 'ok', report };
  }

  /**
   * 按分享选项构建脱敏的公开聚会战报：
   * 仅返回被勾选且允许公开的聚合字段，严禁泄露个人自由文本、真实回答、匿名票向映射与私密任务。
   */
  buildPublicPartyReport(
    report: PartySessionReport,
    options: PartyShareOptions,
    summaryOverride?: PartySummaryResult | null
  ): PublicPartyReportPayload {
    const payload: PublicPartyReportPayload = {
      id: report.id,
      title: report.title,
      roomTitle: report.roomTitle,
      startedAt: report.startedAt,
      endedAt: report.endedAt,
      sessionDurationSec: report.sessionDurationSec,
      totalPlayDurationSec: report.totalPlayDurationSec,
      matchCount: report.matchCount,
      playerCount: report.playerCount,
      gameNames: report.gameNames
    };

    if (options.includeStats) {
      payload.participants = report.participants.map((p) => ({ ...p }));
    }
    if (options.includeAwards) {
      payload.awards = report.awards.map((a) => ({
        ...a,
        holders: a.holders.map((h) => ({ ...h }))
      }));
    }
    if (options.includeRecords) {
      // 公开对局列表只返回脱敏摘要（不含 topicSummary 隐私词条、不含逐人私密 detail）
      payload.records = report.records.map((r) => ({
        id: r.id,
        gameId: r.gameId,
        gameName: r.gameName,
        winnerSummary: r.winnerSummary,
        durationSec: r.durationSec,
        playerCount: r.playerCount,
        endedAt: r.endedAt
      }));
    }
    if (options.includeSummary) {
      payload.summary = summaryOverride ?? report.templateSummary;
    }
    if (options.includeArtworks) {
      payload.artworks = report.records
        .filter((r) => r.gameId === 'fake-artist')
        .map((r) => ({
          recordId: r.id,
          title: `${r.gameName} 作品回放`,
          caption: r.winnerSummary
        }));
    }

    return payload;
  }
}
