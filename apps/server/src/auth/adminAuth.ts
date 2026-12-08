import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AuthUserPublic, UserRole } from '@xigames/shared';
import type { FastifyRequest } from 'fastify';
import type { ServerEnv } from '../config/env.js';
import type { AppDatabase } from '../db/database.js';
import {
  DUMMY_PASSWORD_HASH,
  ROOT_ADMIN_USER_ID,
  toPublicUser,
  verifyPasswordHash,
  type UserRecord,
  type UserRepo
} from '../db/userRepo.js';

export const ADMIN_COOKIE_NAME = 'xigames_admin';
export const PWA_INSTALL_TOKEN_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const LOCK_DURATION_MS = 5 * 60 * 1000;
const MAX_FAILURES = 10;
const MAX_ACCT_IP_FAILURES = 10;
const MAX_ACCT_FAILURES = 20;
const MAX_IP_FAILURES = 30;
const MAX_ATTEMPT_ENTRIES = 10_000;
const PASSWORD_CHANGE_MAX_FAILURES = 5;
const PASSWORD_CHANGE_LOCK_MS = 15 * 60 * 1000;
const MAX_PASSWORD_CHANGE_ENTRIES = 1000;
const MAX_REVOKED_TOKENS = 1000;
const COMPARE_KEY = randomBytes(32);

interface SessionPayload {
  u: string;
  uid?: string;
  role?: UserRole;
  tv?: number;
  exp: number;
}

interface PwaInstallTokenPayload {
  p: 'pwa-install';
  exp: number;
}

export interface SessionVerifyResult {
  valid: boolean;
  username?: string;
  userId?: string;
  role?: UserRole;
  user?: AuthUserPublic;
}

interface LoginAttemptRecord {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

function constantTimeEquals(a: string, b: string): boolean {
  const digestA = createHmac('sha256', COMPARE_KEY).update(a, 'utf8').digest();
  const digestB = createHmac('sha256', COMPARE_KEY).update(b, 'utf8').digest();
  return timingSafeEqual(digestA, digestB);
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const result = Object.create(null) as Record<string, string>;
  if (!header) {
    return result;
  }
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export class AdminAuthService {
  private readonly env: ServerEnv;
  private readonly userRepo?: UserRepo;
  private readonly attempts = new Map<string, LoginAttemptRecord>();
  private readonly passwordChangeAttempts = new Map<string, LoginAttemptRecord>();
  private readonly revokedTokenHashes = new Map<string, number>();
  private readonly insertRevokedStmt?: PreparedStmt;
  private readonly selectRevokedStmt?: PreparedStmt;
  private readonly deleteExpiredRevokedStmt?: PreparedStmt;

  constructor(env: ServerEnv, database?: AppDatabase, userRepo?: UserRepo) {
    this.env = env;
    this.userRepo = userRepo;
    if (database) {
      const db = database.db;
      this.insertRevokedStmt = db.prepare(
        'INSERT OR REPLACE INTO revoked_admin_tokens (token_hash, expires_at) VALUES (?, ?)'
      );
      this.selectRevokedStmt = db.prepare(
        'SELECT expires_at FROM revoked_admin_tokens WHERE token_hash = ?'
      );
      this.deleteExpiredRevokedStmt = db.prepare(
        'DELETE FROM revoked_admin_tokens WHERE expires_at <= ?'
      );
    }
  }

  private signPayload(encodedPayload: string): string {
    return createHmac('sha256', this.env.adminSessionSecret)
      .update(encodedPayload)
      .digest('base64url');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  // 抗洪水逐出：清理过期记录后，若仍达上限则优先逐出「窗口最新开始且未锁定」的条目，
  // 防止攻击者用随机 key 洪水灌桶把既有真实攻击记录与锁定状态挤出缓存
  private pruneAttemptMap(
    map: Map<string, LoginAttemptRecord>,
    now: number,
    maxEntries: number
  ): void {
    for (const [k, rec] of map) {
      if (now - rec.windowStart > RATE_WINDOW_MS && rec.lockedUntil <= now) {
        map.delete(k);
      }
    }
    while (map.size >= maxEntries) {
      let victimKey: string | undefined;
      let newestWindow = -Infinity;
      for (const [k, rec] of map) {
        if (rec.lockedUntil > now) continue;
        if (rec.windowStart > newestWindow) {
          newestWindow = rec.windowStart;
          victimKey = k;
        }
      }
      if (victimKey === undefined) {
        const keys = [...map.keys()];
        victimKey = keys[keys.length - 1];
      }
      if (!victimKey) break;
      map.delete(victimKey);
    }
  }

  private pruneRevokedTokens(now: number): void {
    for (const [hash, exp] of this.revokedTokenHashes) {
      if (exp <= now) {
        this.revokedTokenHashes.delete(hash);
      }
    }
    while (this.revokedTokenHashes.size >= MAX_REVOKED_TOKENS) {
      const oldestKey = this.revokedTokenHashes.keys().next().value;
      if (!oldestKey) break;
      this.revokedTokenHashes.delete(oldestKey);
    }
    this.deleteExpiredRevokedStmt?.run(now);
  }

  getCookieSecureFlag(): boolean {
    if (this.env.nodeEnv === 'production') {
      return !this.env.publicOrigin.startsWith('http://');
    }
    return this.env.publicOrigin.startsWith('https://');
  }

  getCookieOptions() {
    return {
      path: '/',
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: this.getCookieSecureFlag()
    };
  }

  private checkBucket(
    map: Map<string, LoginAttemptRecord>,
    key: string,
    now: number
  ): { allowed: boolean; retryAfterSec?: number } {
    const record = map.get(key);
    if (!record) {
      return { allowed: true };
    }
    if (record.lockedUntil > now) {
      return {
        allowed: false,
        retryAfterSec: Math.ceil((record.lockedUntil - now) / 1000)
      };
    }
    if (now - record.windowStart > RATE_WINDOW_MS) {
      map.delete(key);
      return { allowed: true };
    }
    return { allowed: true };
  }

  private recordBucketFailure(
    map: Map<string, LoginAttemptRecord>,
    key: string,
    now: number,
    maxFailures: number,
    lockMs: number,
    maxEntries: number
  ): void {
    const existing = map.get(key);
    if (!existing || now - existing.windowStart > RATE_WINDOW_MS) {
      if (!existing && map.size >= maxEntries) {
        this.pruneAttemptMap(map, now, maxEntries);
      }
      map.set(key, {
        failures: 1,
        windowStart: now,
        lockedUntil: 1 >= maxFailures ? now + lockMs : 0
      });
      return;
    }

    const failures = existing.failures + 1;
    const lockedUntil = failures >= maxFailures ? now + lockMs : 0;
    map.set(key, {
      failures,
      windowStart: existing.windowStart,
      lockedUntil
    });
  }

  checkRateLimit(
    ip: string,
    now = Date.now(),
    username?: string
  ): { allowed: boolean; retryAfterSec?: number } {
    const keys = [`ip:${ip}`];
    const normalizedUser = username?.trim().toLowerCase();
    if (normalizedUser) {
      keys.push(`acct-ip:${ip}:${normalizedUser}`, `acct:${normalizedUser}`);
    }
    for (const key of keys) {
      const state = this.checkBucket(this.attempts, key, now);
      if (!state.allowed) return state;
    }
    return { allowed: true };
  }

  recordFailure(ip: string, now = Date.now(), username?: string): void {
    const normalizedUser = username?.trim().toLowerCase();
    if (normalizedUser) {
      this.recordBucketFailure(
        this.attempts,
        `ip:${ip}`,
        now,
        MAX_IP_FAILURES,
        LOCK_DURATION_MS,
        MAX_ATTEMPT_ENTRIES
      );
      this.recordBucketFailure(
        this.attempts,
        `acct-ip:${ip}:${normalizedUser}`,
        now,
        MAX_ACCT_IP_FAILURES,
        LOCK_DURATION_MS,
        MAX_ATTEMPT_ENTRIES
      );
      this.recordBucketFailure(
        this.attempts,
        `acct:${normalizedUser}`,
        now,
        MAX_ACCT_FAILURES,
        LOCK_DURATION_MS,
        MAX_ATTEMPT_ENTRIES
      );
      return;
    }

    this.recordBucketFailure(
      this.attempts,
      `ip:${ip}`,
      now,
      MAX_FAILURES,
      LOCK_DURATION_MS,
      MAX_ATTEMPT_ENTRIES
    );
  }

  clearFailures(ip: string, username?: string): void {
    const normalizedUser = username?.trim().toLowerCase();
    if (normalizedUser) {
      // 登录成功仅清理账号维度的失败计数，不重置纯 IP 计数防密码喷洒洗白
      this.attempts.delete(`acct-ip:${ip}:${normalizedUser}`);
      this.attempts.delete(`acct:${normalizedUser}`);
      return;
    }
    this.attempts.delete(`ip:${ip}`);
  }

  checkPasswordChangeRateLimit(
    userId: string,
    now = Date.now()
  ): { allowed: boolean; retryAfterSec?: number } {
    return this.checkBucket(this.passwordChangeAttempts, `pwd:${userId}`, now);
  }

  recordPasswordChangeFailure(userId: string, now = Date.now()): void {
    this.recordBucketFailure(
      this.passwordChangeAttempts,
      `pwd:${userId}`,
      now,
      PASSWORD_CHANGE_MAX_FAILURES,
      PASSWORD_CHANGE_LOCK_MS,
      MAX_PASSWORD_CHANGE_ENTRIES
    );
  }

  clearPasswordChangeFailures(userId: string): void {
    this.passwordChangeAttempts.delete(`pwd:${userId}`);
  }

  verifyCredentials(username: string, password: string): boolean {
    const uOk = constantTimeEquals(username.trim(), this.env.adminUsername);
    const pOk = constantTimeEquals(password, this.env.adminPassword);
    return uOk && pOk;
  }

  authenticate(
    username: string,
    password: string
  ): { ok: true; user: UserRecord } | { ok: false; reason: 'invalid' | 'disabled' } {
    if (!this.userRepo) {
      if (!this.verifyCredentials(username, password)) {
        return { ok: false, reason: 'invalid' };
      }
      const now = Date.now();
      return {
        ok: true,
        user: {
          id: ROOT_ADMIN_USER_ID,
          username: this.env.adminUsername,
          displayName: this.env.adminUsername,
          avatar: '👑',
          avatarVersion: 0,
          passwordHash: '',
          role: 'admin',
          status: 'active',
          tokenVersion: 1,
          createdAt: now,
          updatedAt: now,
          lastLoginAt: now
        }
      };
    }

    const trimmed = username.trim();
    const found = this.userRepo.findByUsername(trimmed);
    if (!found || !found.passwordHash) {
      // 不存在账号或未设置密码的账号仍执行假哈希校验抹平 scrypt 耗时差
      verifyPasswordHash(password, DUMMY_PASSWORD_HASH);
      return { ok: false, reason: 'invalid' };
    }
    if (!verifyPasswordHash(password, found.passwordHash)) {
      return { ok: false, reason: 'invalid' };
    }
    if (found.status !== 'active') {
      return { ok: false, reason: 'disabled' };
    }

    this.userRepo.touchLastLogin(found.id);
    return { ok: true, user: this.userRepo.findById(found.id) ?? found };
  }

  issueSessionToken(subject: string | UserRecord, now = Date.now()): string {
    const payload: SessionPayload =
      typeof subject === 'string'
        ? {
            u: subject,
            exp: now + SESSION_TTL_MS
          }
        : {
            u: subject.username,
            uid: subject.id,
            role: subject.role,
            tv: subject.tokenVersion,
            exp: now + SESSION_TTL_MS
          };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = this.signPayload(encoded);
    return `${encoded}.${sig}`;
  }

  revokeSessionToken(token: string | undefined, now = Date.now()): void {
    if (!token) return;
    const verified = this.verifySessionToken(token, now);
    if (!verified.valid) return;
    try {
      const dotIndex = token.indexOf('.');
      const encoded = token.slice(0, dotIndex);
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
        exp?: number;
      };
      if (typeof payload.exp === 'number' && payload.exp > now) {
        const tokenHash = this.hashToken(token);
        this.pruneRevokedTokens(now);
        this.revokedTokenHashes.set(tokenHash, payload.exp);
        this.insertRevokedStmt?.run(tokenHash, payload.exp);
      }
    } catch {
      // ignore invalid token
    }
  }

  private isTokenRevoked(tokenHash: string, now: number): boolean {
    const revokedExp = this.revokedTokenHashes.get(tokenHash);
    if (revokedExp !== undefined) {
      if (revokedExp > now) {
        return true;
      }
      this.revokedTokenHashes.delete(tokenHash);
    }

    if (this.selectRevokedStmt) {
      const row = this.selectRevokedStmt.get(tokenHash) as unknown as
        { expires_at: number } | undefined;
      if (row) {
        if (row.expires_at > now) {
          this.revokedTokenHashes.set(tokenHash, row.expires_at);
          return true;
        }
      }
    }

    return false;
  }

  verifySessionToken(token: string | undefined, now = Date.now()): SessionVerifyResult {
    if (!token) {
      return { valid: false };
    }
    const dotIndex = token.indexOf('.');
    if (dotIndex <= 0) {
      return { valid: false };
    }
    const encoded = token.slice(0, dotIndex);
    const sig = token.slice(dotIndex + 1);
    const expectedSig = this.signPayload(encoded);

    if (!constantTimeEquals(sig, expectedSig)) {
      return { valid: false };
    }

    if (this.isTokenRevoked(this.hashToken(token), now)) {
      return { valid: false };
    }

    try {
      const json = Buffer.from(encoded, 'base64url').toString('utf8');
      const payload = JSON.parse(json) as Partial<SessionPayload>;
      if (typeof payload.u !== 'string' || typeof payload.exp !== 'number' || payload.exp <= now) {
        return { valid: false };
      }

      if (!this.userRepo) {
        if (!constantTimeEquals(payload.u, this.env.adminUsername)) {
          return { valid: false };
        }
        return {
          valid: true,
          username: payload.u,
          userId: ROOT_ADMIN_USER_ID,
          role: 'admin'
        };
      }

      const user = payload.uid
        ? this.userRepo.findById(payload.uid)
        : this.userRepo.findByUsername(payload.u);

      if (!user || user.status !== 'active') {
        return { valid: false };
      }
      if (typeof payload.tv === 'number' && payload.tv !== user.tokenVersion) {
        return { valid: false };
      }

      return {
        valid: true,
        username: user.username,
        userId: user.id,
        role: user.role,
        user: toPublicUser(user)
      };
    } catch {
      return { valid: false };
    }
  }

  verifyRequest(req: FastifyRequest): SessionVerifyResult {
    const token = req.cookies[ADMIN_COOKIE_NAME];
    return this.verifySessionToken(token);
  }

  verifyCookieHeader(cookieHeader: string | undefined): SessionVerifyResult {
    const cookies = parseCookieHeader(cookieHeader);
    return this.verifySessionToken(cookies[ADMIN_COOKIE_NAME]);
  }

  /** 签发短期 PWA 安装令牌，供隐身模式下无 Cookie 的 WebAPK 抓取器拉取清单与图标 */
  issuePwaInstallToken(ttlMs = PWA_INSTALL_TOKEN_TTL_MS): string {
    const payload: PwaInstallTokenPayload = {
      p: 'pwa-install',
      exp: Date.now() + Math.max(1000, ttlMs)
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    return `${encoded}.${this.signPayload(encoded)}`;
  }

  verifyPwaInstallToken(token: string | undefined, now = Date.now()): boolean {
    if (!token || token.length > 512) {
      return false;
    }
    const dotIndex = token.indexOf('.');
    if (dotIndex <= 0 || dotIndex === token.length - 1) {
      return false;
    }
    const encoded = token.slice(0, dotIndex);
    const sig = token.slice(dotIndex + 1);
    const expectedSig = this.signPayload(encoded);
    if (!constantTimeEquals(sig, expectedSig)) {
      return false;
    }
    try {
      const json = Buffer.from(encoded, 'base64url').toString('utf8');
      const payload = JSON.parse(json) as Partial<PwaInstallTokenPayload>;
      return payload.p === 'pwa-install' && typeof payload.exp === 'number' && payload.exp > now;
    } catch {
      return false;
    }
  }
}
