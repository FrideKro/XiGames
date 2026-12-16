import { randomUUID } from 'node:crypto';
import type {
  PartyShareOptions,
  ShareExpiryMode,
  ShareLinkItem,
  StatsPeriod,
  UserRole
} from '@xigames/shared';
import type { AppDatabase } from './database.js';
import { generateInviteCode } from '../utils/id.js';

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

interface ShareLinkRow {
  id: string;
  code: string;
  title: string;
  creator_user_id: string;
  scope: string;
  period: string;
  record_id: string | null;
  party_session_id?: string | null;
  share_options_json?: string | null;
  include_leaderboard: number;
  include_records: number;
  include_achievements: number;
  expires_at: number | null;
  created_at: number;
}

export interface ShareLinkFullRecord extends ShareLinkItem {
  creatorUserId: string;
  creatorRole: UserRole;
}

export function resolveShareExpiryMs(mode: ShareExpiryMode, now = Date.now()): number | null {
  if (mode === 'forever') return null;
  const shanghaiDate = new Date(now + SHANGHAI_OFFSET_MS);
  const year = shanghaiDate.getUTCFullYear();
  const month = shanghaiDate.getUTCMonth();
  const day = shanghaiDate.getUTCDate();
  const days = mode === 'today' ? 1 : mode === '7d' ? 7 : 30;
  return Date.UTC(year, month, day + days) - SHANGHAI_OFFSET_MS;
}

function parseShareOptions(raw: string | null | undefined): PartyShareOptions | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PartyShareOptions>;
    return {
      includeStats: Boolean(parsed.includeStats),
      includeAwards: Boolean(parsed.includeAwards),
      includeRecords: Boolean(parsed.includeRecords),
      includeSummary: Boolean(parsed.includeSummary),
      includeArtworks: Boolean(parsed.includeArtworks)
    };
  } catch {
    return null;
  }
}

function mapRow(row: ShareLinkRow): ShareLinkItem {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    period:
      row.period === 'today' || row.period === 'month' || row.period === 'all' ? row.period : 'all',
    scope: row.scope === 'all' ? 'all' : 'mine',
    recordId: row.record_id,
    partySessionId: row.party_session_id ?? null,
    shareOptions: parseShareOptions(row.share_options_json),
    includeLeaderboard: row.include_leaderboard === 1,
    includeRecords: row.include_records === 1,
    includeAchievements: row.include_achievements === 1,
    expiresAt: row.expires_at,
    createdAt: row.created_at
  };
}

export class ShareLinkRepo {
  constructor(private readonly database: AppDatabase) {}

  createShare(input: {
    title: string;
    creatorUserId: string;
    scope: 'mine' | 'all';
    period: StatsPeriod;
    recordId?: string | null;
    partySessionId?: string | null;
    shareOptions?: PartyShareOptions | null;
    includeLeaderboard: boolean;
    includeRecords: boolean;
    includeAchievements: boolean;
    expiryMode: ShareExpiryMode;
    now?: number;
  }): ShareLinkItem {
    const db = this.database.db;
    const now = input.now ?? Date.now();
    const id = `shr_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const expiresAt = resolveShareExpiryMs(input.expiryMode, now);
    const shareOptionsJson = input.shareOptions ? JSON.stringify(input.shareOptions) : null;

    // 碰撞兜底重试
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateInviteCode(10);
      try {
        db.prepare(
          `
          INSERT INTO share_links (
            id, code, title, creator_user_id, scope, period, record_id,
            party_session_id, share_options_json,
            include_leaderboard, include_records, include_achievements,
            expires_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `
        ).run(
          id,
          code,
          input.title.trim().slice(0, 48) || '聚会战报',
          input.creatorUserId,
          input.scope,
          input.period,
          input.recordId ?? null,
          input.partySessionId ?? null,
          shareOptionsJson,
          input.includeLeaderboard ? 1 : 0,
          input.includeRecords ? 1 : 0,
          input.includeAchievements ? 1 : 0,
          expiresAt,
          now
        );
        const inserted = db
          .prepare('SELECT * FROM share_links WHERE id = ? LIMIT 1')
          .get(id) as unknown as ShareLinkRow;
        return mapRow(inserted);
      } catch (err) {
        if (attempt === 4) throw err;
      }
    }
    throw new Error('生成分享短链失败');
  }

  listActiveShares(viewerUserId: string, isAdmin: boolean, now = Date.now()): ShareLinkItem[] {
    const db = this.database.db;
    const rows = isAdmin
      ? (db
          .prepare(
            `
            SELECT * FROM share_links
            WHERE (expires_at IS NULL OR expires_at > ?)
            ORDER BY created_at DESC
            LIMIT 50
            `
          )
          .all(now) as unknown as ShareLinkRow[])
      : (db
          .prepare(
            `
            SELECT * FROM share_links
            WHERE creator_user_id = ?
              AND (expires_at IS NULL OR expires_at > ?)
            ORDER BY created_at DESC
            LIMIT 50
            `
          )
          .all(viewerUserId, now) as unknown as ShareLinkRow[]);

    return rows.map(mapRow);
  }

  findByCode(code: string): ShareLinkFullRecord | null {
    const db = this.database.db;
    const row = db
      .prepare(
        `
        SELECT sl.*, u.role AS creator_role
        FROM share_links sl
        LEFT JOIN users u ON u.id = sl.creator_user_id
        WHERE sl.code = ?
        LIMIT 1
        `
      )
      .get(code.trim()) as (ShareLinkRow & { creator_role: string | null }) | undefined;

    if (!row) return null;
    return {
      ...mapRow(row),
      creatorUserId: row.creator_user_id,
      creatorRole: row.creator_role === 'admin' ? 'admin' : 'user'
    };
  }

  deleteShare(
    shareId: string,
    actorUserId: string,
    isAdmin: boolean
  ): 'deleted' | 'not_found' | 'forbidden' {
    const db = this.database.db;
    const row = db
      .prepare('SELECT id, creator_user_id FROM share_links WHERE id = ? LIMIT 1')
      .get(shareId) as { id: string; creator_user_id: string } | undefined;
    if (!row) return 'not_found';
    if (!isAdmin && row.creator_user_id !== actorUserId) return 'forbidden';

    db.prepare('DELETE FROM share_links WHERE id = ?').run(shareId);
    return 'deleted';
  }
}
