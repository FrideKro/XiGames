import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import type { ServerEnv } from '../config/env.js';

export const ADMIN_COOKIE_NAME = 'xigames_admin';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const LOCK_DURATION_MS = 5 * 60 * 1000;
const MAX_FAILURES = 10;
const MAX_ATTEMPT_ENTRIES = 10_000;
const MAX_REVOKED_TOKENS = 1000;
const COMPARE_KEY = randomBytes(32);

interface AdminSessionPayload {
  u: string;
  exp: number;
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
  const result: Record<string, string> = {};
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

export class AdminAuthService {
  private readonly env: ServerEnv;
  private readonly attempts = new Map<string, LoginAttemptRecord>();
  private readonly revokedTokenHashes = new Map<string, number>();

  constructor(env: ServerEnv) {
    this.env = env;
  }

  private signPayload(encodedPayload: string): string {
    return createHmac('sha256', this.env.adminSessionSecret)
      .update(encodedPayload)
      .digest('base64url');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  private pruneAttempts(now: number): void {
    for (const [ip, rec] of this.attempts) {
      if (now - rec.windowStart > RATE_WINDOW_MS && rec.lockedUntil <= now) {
        this.attempts.delete(ip);
      }
    }
    while (this.attempts.size >= MAX_ATTEMPT_ENTRIES) {
      const oldestKey = this.attempts.keys().next().value;
      if (!oldestKey) break;
      this.attempts.delete(oldestKey);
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

  checkRateLimit(ip: string, now = Date.now()): { allowed: boolean; retryAfterSec?: number } {
    const record = this.attempts.get(ip);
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
      this.attempts.delete(ip);
      return { allowed: true };
    }
    return { allowed: true };
  }

  recordFailure(ip: string, now = Date.now()): void {
    const existing = this.attempts.get(ip);
    if (!existing || now - existing.windowStart > RATE_WINDOW_MS) {
      if (!existing && this.attempts.size >= MAX_ATTEMPT_ENTRIES) {
        this.pruneAttempts(now);
      }
      this.attempts.set(ip, {
        failures: 1,
        windowStart: now,
        lockedUntil: 0
      });
      return;
    }

    const failures = existing.failures + 1;
    const lockedUntil = failures >= MAX_FAILURES ? now + LOCK_DURATION_MS : 0;
    this.attempts.set(ip, {
      failures,
      windowStart: existing.windowStart,
      lockedUntil
    });
  }

  clearFailures(ip: string): void {
    this.attempts.delete(ip);
  }

  verifyCredentials(username: string, password: string): boolean {
    const uOk = constantTimeEquals(username.trim(), this.env.adminUsername);
    const pOk = constantTimeEquals(password, this.env.adminPassword);
    return uOk && pOk;
  }

  issueSessionToken(username: string, now = Date.now()): string {
    const payload: AdminSessionPayload = {
      u: username,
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
        this.pruneRevokedTokens(now);
        this.revokedTokenHashes.set(this.hashToken(token), payload.exp);
      }
    } catch {
      // ignore invalid token
    }
  }

  verifySessionToken(token: string | undefined, now = Date.now()): { valid: boolean; username?: string } {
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

    const tokenHash = this.hashToken(token);
    const revokedExp = this.revokedTokenHashes.get(tokenHash);
    if (revokedExp !== undefined) {
      if (revokedExp > now) {
        return { valid: false };
      }
      this.revokedTokenHashes.delete(tokenHash);
    }

    try {
      const json = Buffer.from(encoded, 'base64url').toString('utf8');
      const payload = JSON.parse(json) as Partial<AdminSessionPayload>;
      if (
        typeof payload.u !== 'string' ||
        typeof payload.exp !== 'number' ||
        payload.exp <= now
      ) {
        return { valid: false };
      }
      if (!constantTimeEquals(payload.u, this.env.adminUsername)) {
        return { valid: false };
      }
      return { valid: true, username: payload.u };
    } catch {
      return { valid: false };
    }
  }

  verifyRequest(req: FastifyRequest): { valid: boolean; username?: string } {
    const token = req.cookies[ADMIN_COOKIE_NAME];
    return this.verifySessionToken(token);
  }

  verifyCookieHeader(cookieHeader: string | undefined): { valid: boolean; username?: string } {
    const cookies = parseCookieHeader(cookieHeader);
    return this.verifySessionToken(cookies[ADMIN_COOKIE_NAME]);
  }
}
