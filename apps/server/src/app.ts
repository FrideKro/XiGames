import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { BlockList, isIP } from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  brotliCompress,
  createBrotliCompress,
  createGzip,
  gzip,
  constants as zlibConstants
} from 'node:zlib';
import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import type {
  AckResult,
  ClientToServerEvents,
  GameId,
  RoomEntryPolicy,
  ServerToClientEvents
} from '@xigames/shared';
import {
  GAME_REGISTRY,
  getGameModule,
  getGameWithSchema,
  isValidGameId,
  type BluffConfig,
  type CodenamesConfig,
  type CodenamesServerState,
  type DrawChainConfig,
  type DrawChainServerState,
  type FakeArtistConfig,
  type FakeArtistServerState,
  type OneNightWerewolfServerState,
  type TabooHeadConfig,
  type TruthOrDareChoice,
  type TruthOrDareServerState,
  type TurtleSoupConfig,
  type TurtleSoupServerState,
  type UndercoverConfig
} from '@xigames/games';
import { AiService, AiServiceError, type WordBankKey } from './ai/aiService.js';
import { ADMIN_COOKIE_NAME, AdminAuthService, type SessionVerifyResult } from './auth/adminAuth.js';
import { loadServerEnv, type ServerEnv, type TrustProxyConfig } from './config/env.js';
import { BluffQuestionRepo } from './db/bluffQuestionRepo.js';
import { CodenamesWordRepo } from './db/codenamesWordRepo.js';
import { FakeArtistWordRepo } from './db/fakeArtistWordRepo.js';
import { AppDatabase } from './db/database.js';
import { GameRecordRepo, isValidStatsPeriod } from './db/gameRecordRepo.js';
import { ShareLinkRepo } from './db/shareLinkRepo.js';
import { seedBluffQuestions } from './db/seedBluffQuestions.js';
import { seedCodenamesWords } from './db/seedCodenamesWords.js';
import { seedFakeArtistWords } from './db/seedFakeArtistWords.js';
import { seedTabooCards } from './db/seedTabooCards.js';
import { seedTruthOrDarePrompts } from './db/seedTruthOrDare.js';
import { seedTurtleSoups } from './db/seedTurtleSoups.js';
import { seedUndercoverWords } from './db/seedUndercoverWords.js';
import { SiteSettingsRepo } from './db/siteSettingsRepo.js';
import { TabooCardRepo } from './db/tabooCardRepo.js';
import { TruthOrDareRepo } from './db/truthOrDareRepo.js';
import { TurtleSoupRepo } from './db/turtleSoupRepo.js';
import { toPublicUser, UserRepo } from './db/userRepo.js';
import { WordPairRepo } from './db/wordPairRepo.js';
import { addToBoundedSet, RoomManager, type RoomRecord } from './rooms/RoomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST_DIR = path.resolve(__dirname, '../../web/dist');
const brotliCompressAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const MAX_SOCKETS_PER_IP = 60;
const SOCKET_EVENT_WINDOW_MS = 5000;
const MAX_SOCKET_EVENTS_PER_WINDOW = 40;
const INVITE_RATE_WINDOW_MS = 60_000;
const MAX_INVITE_CHECKS_PER_WINDOW = 120;
const MAX_INVITE_RATE_ENTRIES = 10_000;
const SHARE_RATE_WINDOW_MS = 60_000;
const MAX_SHARE_REQ_PER_WINDOW = 60;
const SHARE_FAIL_WINDOW_MS = 15 * 60_000;
const MAX_SHARE_FAILURES = 20;
const SHARE_FAIL_LOCK_MS = 15 * 60_000;
const MAX_SHARE_RATE_ENTRIES = 5000;
const MIN_COMPRESS_BYTES = 1024;
const HOST_HEADER_RE = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

function isAllowedOrigin(origin: string | undefined, env: ServerEnv): boolean {
  if (!origin) return true;
  if (env.nodeEnv !== 'production') return true;
  if (!env.publicOrigin) return false;
  return origin === env.publicOrigin;
}

function normalizeIp(ip: string): string {
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

function toFastifyTrustProxy(
  tp: TrustProxyConfig
): boolean | string | string[] | ((address: string, hop: number) => boolean) {
  if (typeof tp === 'number') {
    return (_address: string, hop: number) => hop < tp;
  }
  return tp;
}

function createTrustedProxyMatcher(trustProxy: TrustProxyConfig): (ip: string) => boolean {
  if (typeof trustProxy === 'boolean' || typeof trustProxy === 'number') {
    return () => false;
  }
  const blockList = new BlockList();
  const entries = Array.isArray(trustProxy) ? trustProxy : [trustProxy];
  for (const rawEntry of entries) {
    const entry = rawEntry.trim();
    if (!entry) continue;
    const lower = entry.toLowerCase();
    if (lower === 'loopback') {
      blockList.addSubnet('127.0.0.0', 8, 'ipv4');
      blockList.addSubnet('::1', 128, 'ipv6');
      continue;
    }
    if (lower === 'linklocal') {
      blockList.addSubnet('169.254.0.0', 16, 'ipv4');
      blockList.addSubnet('fe80::', 10, 'ipv6');
      continue;
    }
    if (lower === 'uniquelocal') {
      blockList.addSubnet('10.0.0.0', 8, 'ipv4');
      blockList.addSubnet('172.16.0.0', 12, 'ipv4');
      blockList.addSubnet('192.168.0.0', 16, 'ipv4');
      blockList.addSubnet('fc00::', 7, 'ipv6');
      continue;
    }
    const slashIdx = entry.indexOf('/');
    if (slashIdx > 0) {
      const addr = normalizeIp(entry.slice(0, slashIdx).trim());
      const prefix = Number(entry.slice(slashIdx + 1).trim());
      const fam = isIP(addr);
      if ((fam === 4 || fam === 6) && Number.isInteger(prefix)) {
        try {
          blockList.addSubnet(addr, prefix, fam === 4 ? 'ipv4' : 'ipv6');
        } catch {
          // ignore invalid CIDR prefix
        }
      }
      continue;
    }
    const normalized = normalizeIp(entry);
    const fam = isIP(normalized);
    if (fam === 4 || fam === 6) {
      try {
        blockList.addAddress(normalized, fam === 4 ? 'ipv4' : 'ipv6');
      } catch {
        // ignore invalid IP
      }
    }
  }
  return (ip: string) => {
    const normalized = normalizeIp(ip);
    const fam = isIP(normalized);
    if (fam === 0) return false;
    return blockList.check(normalized, fam === 4 ? 'ipv4' : 'ipv6');
  };
}

function resolveSocketClientIp(
  remoteAddress: string | undefined,
  forwardedForHeader: string | string[] | undefined,
  trustProxy: TrustProxyConfig,
  isTrustedProxy: (ip: string) => boolean
): string {
  const remoteIp = normalizeIp(remoteAddress || 'unknown');
  if (trustProxy === false || trustProxy === 0 || !forwardedForHeader) {
    return remoteIp;
  }

  const rawHeader = Array.isArray(forwardedForHeader)
    ? forwardedForHeader.join(',')
    : forwardedForHeader;
  const chain = rawHeader
    .split(',')
    .map((part) => normalizeIp(part.trim()))
    .filter(Boolean);
  if (chain.length === 0) {
    return remoteIp;
  }

  if (trustProxy === true) {
    return chain[0] ?? remoteIp;
  }
  if (typeof trustProxy === 'number') {
    const idx = Math.max(0, chain.length - trustProxy);
    return chain[idx] ?? remoteIp;
  }

  if (!isTrustedProxy(remoteIp)) {
    return remoteIp;
  }
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const candidate = chain[i]!;
    if (!isTrustedProxy(candidate)) {
      return candidate;
    }
  }
  return chain[0] ?? remoteIp;
}

function isCompressibleContentType(contentType: string): boolean {
  return (
    contentType.startsWith('text/') ||
    contentType.startsWith('application/javascript') ||
    contentType.startsWith('application/json') ||
    contentType.startsWith('image/svg+xml') ||
    contentType.startsWith('application/manifest+json')
  );
}

function appendVaryHeader(
  reply: { getHeader: (name: string) => unknown; header: (name: string, val: string) => unknown },
  value: string
): void {
  const existing = reply.getHeader('vary');
  if (!existing) {
    reply.header('Vary', value);
    return;
  }
  const str = Array.isArray(existing) ? existing.join(', ') : String(existing);
  const parts = str.split(',').map((s) => s.trim().toLowerCase());
  if (!parts.includes(value.toLowerCase())) {
    reply.header('Vary', `${str}, ${value}`);
  }
}

type SafeAck<T = unknown> = (res: AckResult<T>) => void;

function toSafeAck<T = unknown>(ack: unknown): SafeAck<T> {
  let called = false;
  return (res) => {
    if (called || typeof ack !== 'function') return;
    called = true;
    try {
      (ack as SafeAck<T>)(res);
    } catch {
      // ignore ack invocation errors on closed sockets
    }
  };
}

function runSafeSocketHandler<T = unknown>(
  rawAck: unknown,
  handler: (ack: SafeAck<T>) => void | Promise<void>
): void {
  const ack = toSafeAck<T>(rawAck);
  try {
    const maybePromise = handler(ack);
    if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
      void (maybePromise as Promise<void>).catch((err) => {
        console.error('[XiGames Socket] 异步事件处理异常:', err);
        ack({ ok: false, error: '请求处理失败，请重试', code: 'INTERNAL_ERROR' });
      });
    }
  } catch (err) {
    console.error('[XiGames Socket] 同步事件处理异常:', err);
    ack({ ok: false, error: '请求处理失败，请重试', code: 'INTERNAL_ERROR' });
  }
}

const loginBodySchema = z.object({
  username: z.string().trim().min(1, '请输入玩家昵称').max(64, '玩家昵称长度超出限制'),
  password: z.string().min(1, '请输入密码').max(256, '密码长度超出限制')
});

const createRoomBodySchema = z.object({
  title: z.string().trim().max(32).optional(),
  gameId: z.string().refine(isValidGameId, '不支持的游戏类型'),
  config: z.record(z.unknown()).optional(),
  entryPolicy: z.enum(['guest', 'registered']).optional(),
  password: z.string().trim().max(20).nullable().optional()
});

const updateSiteSettingsBodySchema = z.object({
  hideSite: z.boolean()
});

const updateSelfProfileBodySchema = z.object({
  displayName: z.string().trim().min(1, '昵称不能为空').max(20).optional(),
  avatar: z.string().trim().min(1).max(8).optional(),
  avatarData: z
    .string()
    .max(48 * 1024, '头像图片体积过大')
    .nullable()
    .optional(),
  currentPassword: z.string().max(256).optional(),
  newPassword: z.string().min(6, '新密码至少 6 位').max(128).optional()
});

const createUserBodySchema = z.object({
  username: z.string().trim().min(1, '请输入玩家昵称').max(20, '玩家昵称最多 20 个字符'),
  password: z.string().min(6, '密码至少 6 位').max(128),
  displayName: z.string().trim().max(20).optional(),
  avatar: z.string().trim().max(8).optional(),
  avatarData: z
    .string()
    .max(48 * 1024, '头像图片体积过大')
    .nullable()
    .optional(),
  role: z.enum(['admin', 'user']).optional()
});

const adminUpdateUserBodySchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, '玩家昵称不能为空')
    .max(20, '玩家昵称最多 20 个字符')
    .optional(),
  displayName: z
    .string()
    .trim()
    .min(1, '玩家昵称不能为空')
    .max(20, '玩家昵称最多 20 个字符')
    .optional(),
  avatar: z.string().trim().min(1).max(8).optional(),
  avatarData: z
    .string()
    .max(48 * 1024, '头像图片体积过大')
    .nullable()
    .optional(),
  role: z.enum(['admin', 'user']).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  password: z.string().min(6, '密码至少 6 位').max(128).optional()
});

const createShareBodySchema = z.object({
  title: z.string().trim().max(48).optional(),
  period: z.enum(['today', 'month', 'all']).default('all'),
  scope: z.enum(['mine', 'all']).default('mine'),
  recordId: z.string().trim().min(1).max(64).nullable().optional(),
  includeLeaderboard: z.boolean().default(true),
  includeRecords: z.boolean().default(true),
  includeAchievements: z.boolean().default(true),
  expiryMode: z.enum(['today', '7d', '30d', 'forever']).default('7d')
});

function buildStealthIndexHtml(rawHtml: string): string {
  let html = rawHtml
    .replace(
      /<link\b[^>]*\brel=["'](?:icon|shortcut icon|apple-touch-icon|manifest)["'][^>]*>\s*/gi,
      ''
    )
    .replace(
      /<meta\b[^>]*\bname=["'](?:apple-mobile-web-app-title|apple-mobile-web-app-capable|mobile-web-app-capable|apple-mobile-web-app-status-bar-style)["'][^>]*>\s*/gi,
      ''
    )
    .replace(/<title>[\s\S]*?<\/title>/i, '<title></title>');

  if (!/<meta\b[^>]*\bname=["']robots["'][^>]*>/i.test(html)) {
    html = html.replace(
      /<\/head>/i,
      '    <meta name="robots" content="noindex, nofollow" />\n  </head>'
    );
  }
  return html;
}

const joinRoomSocketSchema = z.object({
  inviteCode: z.string().max(64).optional(),
  roomId: z.string().max(64).optional(),
  name: z.string().max(64).optional(),
  avatar: z.string().max(32).optional(),
  roomPassword: z.string().max(32).optional(),
  reconnectToken: z.string().max(128).optional()
});

const verifyInviteBodySchema = z.object({
  name: z.string().max(64).optional(),
  roomPassword: z.string().max(32).optional()
});

const updateProfileSocketSchema = z.object({
  name: z.string().max(64),
  avatar: z.string().max(32).optional().default('')
});

const toggleReadySocketSchema = z.object({
  ready: z.boolean()
});

const updateConfigSocketSchema = z.object({
  config: z.record(z.unknown())
});

const switchGameSocketSchema = z.object({
  gameId: z.string().refine(isValidGameId, '未知游戏类型'),
  config: z.record(z.unknown()).optional()
});

const toggleLockSocketSchema = z.object({
  locked: z.boolean()
});

const updateEntryPolicySocketSchema = z.object({
  entryPolicy: z.enum(['guest', 'registered'])
});

const updatePasswordSocketSchema = z.object({
  password: z.string().trim().max(20).nullable()
});

const kickSocketSchema = z.object({
  targetPlayerId: z.string().min(1).max(64)
});

const gameActionSocketSchema = z.object({
  type: z.string().min(1).max(64),
  payload: z.unknown().optional()
});

const expandWordBankBodySchema = z.object({
  bank: z.enum([
    'wordPairs',
    'turtleSoups',
    'bluffQuestions',
    'truthOrDarePrompts',
    'tabooCards',
    'codenamesWords',
    'fakeArtistWords'
  ]),
  count: z.number().int().min(1).max(35),
  theme: z.string().trim().max(80).optional(),
  questionType: z.enum(['mixed', 'rare-word', 'trivia']).optional(),
  choice: z.enum(['mixed', 'truth', 'dare']).optional(),
  relation: z.enum(['all', 'friends', 'besties', 'couple', 'drinking']).optional(),
  intensity: z.enum(['mixed', 'mild', 'spicy']).optional(),
  cardMode: z.enum(['mixed', 'word', 'action']).optional()
});

export interface AppInstance {
  env: ServerEnv;
  fastify: FastifyInstance;
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  userRepo: UserRepo;
  gameRecordRepo: GameRecordRepo;
  shareLinkRepo: ShareLinkRepo;
  wordPairRepo: WordPairRepo;
  turtleSoupRepo: TurtleSoupRepo;
  bluffQuestionRepo: BluffQuestionRepo;
  truthOrDareRepo: TruthOrDareRepo;
  tabooCardRepo: TabooCardRepo;
  codenamesWordRepo: CodenamesWordRepo;
  fakeArtistWordRepo: FakeArtistWordRepo;
  siteSettingsRepo: SiteSettingsRepo;
  aiService: AiService;
  port: number;
  baseUrl: string;
  start: () => Promise<void>;
  close: () => Promise<void>;
}

export async function createApp(options?: {
  envOverrides?: Record<string, string | undefined>;
  logger?: boolean;
  aiFetcher?: typeof fetch;
  aiTimeoutMs?: number;
  webDistDir?: string;
}): Promise<AppInstance> {
  const env = loadServerEnv(options?.envOverrides);
  const database = new AppDatabase(env.databasePath);
  seedUndercoverWords(database);
  seedTurtleSoups(database);
  seedBluffQuestions(database);
  seedTruthOrDarePrompts(database);
  seedTabooCards(database);
  seedCodenamesWords(database);
  seedFakeArtistWords(database);
  const wordPairRepo = new WordPairRepo(database);
  const turtleSoupRepo = new TurtleSoupRepo(database);
  const bluffQuestionRepo = new BluffQuestionRepo(database);
  const truthOrDareRepo = new TruthOrDareRepo(database);
  const tabooCardRepo = new TabooCardRepo(database);
  const codenamesWordRepo = new CodenamesWordRepo(database);
  const fakeArtistWordRepo = new FakeArtistWordRepo(database);
  const siteSettingsRepo = new SiteSettingsRepo(database);
  const userRepo = new UserRepo(database);
  const gameRecordRepo = new GameRecordRepo(database);
  const shareLinkRepo = new ShareLinkRepo(database);
  userRepo.ensureRootAdmin(env.adminUsername, env.adminPassword);

  const aiService = new AiService(
    env,
    {
      wordPairs: wordPairRepo,
      turtleSoups: turtleSoupRepo,
      bluffQuestions: bluffQuestionRepo,
      truthOrDarePrompts: truthOrDareRepo,
      tabooCards: tabooCardRepo,
      codenamesWords: codenamesWordRepo,
      fakeArtistWords: fakeArtistWordRepo
    },
    {
      fetcher: options?.aiFetcher,
      timeoutMs: options?.aiTimeoutMs
    }
  );

  const auth = new AdminAuthService(env, database, userRepo);
  const isTrustedProxy = createTrustedProxyMatcher(env.trustProxy);
  const adminClosingRooms = new Set<string>();
  const socketSessionCheckers = new Map<string, () => SessionVerifyResult>();
  const launchingRooms = new Set<string>();
  const aiBusyRooms = new Set<string>();
  const expandingWordBanks = new Set<WordBankKey>();
  const roomTimers = new Map<string, NodeJS.Timeout>();
  const socketConnectionsByIp = new Map<string, number>();
  const inviteAttempts = new Map<string, number[]>();

  const fastify = Fastify({
    logger: options?.logger ?? false,
    trustProxy: toFastifyTrustProxy(env.trustProxy),
    bodyLimit: 256 * 1024
  });

  await fastify.register(fastifyCookie);
  await fastify.register(fastifyCors, {
    origin: (origin, cb) => cb(null, isAllowedOrigin(origin, env)),
    credentials: true
  });

  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(fastify.server, {
    maxHttpBufferSize: 64 * 1024,
    cors: {
      origin: (origin, cb) => cb(null, isAllowedOrigin(origin, env)),
      credentials: true
    },
    allowRequest(req, callback) {
      const origin = req.headers.origin;
      if (!origin || env.nodeEnv !== 'production') {
        callback(null, true);
        return;
      }
      if (env.publicOrigin) {
        callback(null, origin === env.publicOrigin);
        return;
      }
      const host = req.headers.host;
      if (!host) {
        callback(null, false);
        return;
      }
      callback(null, origin === `https://${host}` || origin === `http://${host}`);
    }
  });

  function persistRoomMatchRecord(room: RoomRecord): void {
    if (!room.gameState || !room.currentMatchId || room.currentMatchRecorded) {
      return;
    }
    const mod = getGameModule(room.gameId);
    if (!mod.extractRecordSummary) {
      return;
    }
    const playersSeed = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isAdmin: p.isAdmin
    }));
    const draft = mod.extractRecordSummary(room.gameState, playersSeed);
    if (!draft) {
      return;
    }
    room.currentMatchRecorded = true;
    const endedAt = Date.now();
    const startedAt = room.currentMatchStartedAt ?? room.updatedAt;
    const durationSec = Math.max(0, Math.round((endedAt - startedAt) / 1000));
    const playersMeta = new Map(
      room.players.map((p) => [
        p.id,
        {
          userId: p.userId,
          nickname: p.name,
          avatar: p.avatar,
          isGuest: p.isGuest
        }
      ])
    );
    try {
      gameRecordRepo.saveRecord({
        id: room.currentMatchId,
        roomId: room.roomId,
        roomTitle: room.title,
        ownerUserId: room.ownerUserId,
        ownerName: room.ownerName,
        gameId: room.gameId,
        gameName: mod.meta.name,
        entryPolicy: room.entryPolicy,
        startedAt,
        endedAt,
        durationSec,
        draft,
        playersMeta
      });
    } catch (err) {
      console.error('[XiGames] 保存对局记录失败:', err);
    }
  }

  function clearRoomTimer(roomId: string): void {
    const existing = roomTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      roomTimers.delete(roomId);
    }
  }

  const roomManager = new RoomManager({
    resolveRegisteredPlayer: (nickname) => {
      const matched = userRepo.findActiveByNickname(nickname);
      if (!matched) return null;
      return {
        userId: matched.id,
        displayName: matched.displayName,
        avatar: matched.avatar
      };
    },
    onBeforeRoomReset: (room) => {
      clearRoomTimer(room.roomId);
      persistRoomMatchRecord(room);
    },
    onRoomDeleted: (roomId, socketIds) => {
      clearRoomTimer(roomId);
      aiService.clearRoomQuota(roomId);
      if (!adminClosingRooms.has(roomId) && socketIds.length > 0) {
        io.to(roomId).emit('room:closed', { reason: '房间长时间无活动已自动关闭' });
        for (const sid of socketIds) {
          io.sockets.sockets.get(sid)?.leave(roomId);
        }
      }
    }
  });

  function auditLog(
    level: 'info' | 'warn',
    event: string,
    details: Record<string, string | number | boolean>
  ): void {
    if (env.nodeEnv !== 'production') return;
    const line = JSON.stringify({ ts: new Date().toISOString(), event, ...details });
    if (level === 'warn') {
      console.warn(line);
    } else {
      console.info(line);
    }
  }

  function consumeInviteQuota(ip: string, now = Date.now()): boolean {
    const existing = inviteAttempts.get(ip) ?? [];
    const recent = existing.filter((ts) => now - ts < INVITE_RATE_WINDOW_MS);
    if (recent.length >= MAX_INVITE_CHECKS_PER_WINDOW) {
      inviteAttempts.set(ip, recent);
      return false;
    }
    if (!inviteAttempts.has(ip) && inviteAttempts.size >= MAX_INVITE_RATE_ENTRIES) {
      for (const [key, list] of inviteAttempts) {
        const active = list.filter((ts) => now - ts < INVITE_RATE_WINDOW_MS);
        if (active.length === 0) {
          inviteAttempts.delete(key);
        }
      }
      while (inviteAttempts.size >= MAX_INVITE_RATE_ENTRIES) {
        const oldest = inviteAttempts.keys().next().value;
        if (!oldest) break;
        inviteAttempts.delete(oldest);
      }
    }
    recent.push(now);
    inviteAttempts.set(ip, recent);
    return true;
  }

  const shareReqBuckets = new Map<string, number[]>();
  const shareFailBuckets = new Map<
    string,
    { count: number; windowStart: number; lockedUntil: number }
  >();

  function consumeShareAccessQuota(ip: string, now = Date.now()): { allowed: boolean } {
    const failRec = shareFailBuckets.get(ip);
    if (failRec && failRec.lockedUntil > now) {
      return { allowed: false };
    }
    const existing = shareReqBuckets.get(ip) ?? [];
    const recent = existing.filter((ts) => now - ts < SHARE_RATE_WINDOW_MS);
    if (recent.length >= MAX_SHARE_REQ_PER_WINDOW) {
      shareReqBuckets.set(ip, recent);
      return { allowed: false };
    }
    if (!shareReqBuckets.has(ip) && shareReqBuckets.size >= MAX_SHARE_RATE_ENTRIES) {
      for (const [k, list] of shareReqBuckets) {
        if (list.every((ts) => now - ts >= SHARE_RATE_WINDOW_MS)) {
          shareReqBuckets.delete(k);
        }
      }
      while (shareReqBuckets.size >= MAX_SHARE_RATE_ENTRIES) {
        const oldest = shareReqBuckets.keys().next().value;
        if (!oldest) break;
        shareReqBuckets.delete(oldest);
      }
    }
    recent.push(now);
    shareReqBuckets.set(ip, recent);
    return { allowed: true };
  }

  function recordShareFailure(ip: string, now = Date.now()): void {
    const existing = shareFailBuckets.get(ip);
    if (!existing || now - existing.windowStart > SHARE_FAIL_WINDOW_MS) {
      if (!existing && shareFailBuckets.size >= MAX_SHARE_RATE_ENTRIES) {
        for (const [k, rec] of shareFailBuckets) {
          if (rec.lockedUntil <= now && now - rec.windowStart > SHARE_FAIL_WINDOW_MS) {
            shareFailBuckets.delete(k);
          }
        }
        while (shareFailBuckets.size >= MAX_SHARE_RATE_ENTRIES) {
          let victim: string | undefined;
          let newest = -Infinity;
          for (const [k, rec] of shareFailBuckets) {
            if (rec.lockedUntil > now) continue;
            if (rec.windowStart > newest) {
              newest = rec.windowStart;
              victim = k;
            }
          }
          if (!victim) victim = [...shareFailBuckets.keys()].pop();
          if (!victim) break;
          shareFailBuckets.delete(victim);
        }
      }
      shareFailBuckets.set(ip, { count: 1, windowStart: now, lockedUntil: 0 });
      return;
    }
    existing.count += 1;
    if (existing.count >= MAX_SHARE_FAILURES) {
      existing.lockedUntil = now + SHARE_FAIL_LOCK_MS;
    }
  }

  fastify.addHook('onSend', async (req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    if (env.nodeEnv === 'production') {
      reply.header(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
      );
      if (!env.publicOrigin.startsWith('http://')) {
        reply.header('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
      }
    }
    if (siteSettingsRepo.isSiteHidden()) {
      reply.header('X-Robots-Tag', 'noindex, nofollow');
    }
    if (req.url.startsWith('/api/') && !reply.hasHeader('cache-control')) {
      reply.header('Cache-Control', 'private, no-store');
    }

    if (
      payload == null ||
      req.method === 'HEAD' ||
      reply.statusCode !== 200 ||
      reply.hasHeader('content-encoding')
    ) {
      return payload;
    }

    const contentType = String(reply.getHeader('content-type') ?? '').toLowerCase();
    if (!isCompressibleContentType(contentType)) {
      return payload;
    }

    const acceptEncoding = String(req.headers['accept-encoding'] ?? '').toLowerCase();
    const encoding = /\bbr\b/.test(acceptEncoding)
      ? 'br'
      : /\bgzip\b/.test(acceptEncoding)
        ? 'gzip'
        : null;
    if (!encoding) {
      return payload;
    }

    if (typeof payload === 'string' || Buffer.isBuffer(payload)) {
      if (Buffer.byteLength(payload) < MIN_COMPRESS_BYTES) {
        return payload;
      }
      const compressed =
        encoding === 'br'
          ? await brotliCompressAsync(payload, {
              params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 }
            })
          : await gzipAsync(payload, { level: 6 });
      reply.header('Content-Encoding', encoding);
      appendVaryHeader(reply, 'Accept-Encoding');
      reply.removeHeader('content-length');
      return compressed;
    }

    if (payload instanceof Readable) {
      const compressor =
        encoding === 'br'
          ? createBrotliCompress({ params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 } })
          : createGzip({ level: 6 });
      payload.on('error', (err) => {
        compressor.destroy(err);
      });
      reply.header('Content-Encoding', encoding);
      appendVaryHeader(reply, 'Accept-Encoding');
      reply.removeHeader('content-length');
      return payload.pipe(compressor);
    }

    return payload;
  });

  function broadcastRoomSnapshots(room: RoomRecord): void {
    for (const player of room.players) {
      if (!player.socketId) continue;
      const targetSocket = io.sockets.sockets.get(player.socketId);
      if (!targetSocket) continue;
      const session = socketSessionCheckers.get(player.socketId)?.();
      const isAdminSessionValid = Boolean(
        session?.valid && session.userId && session.userId === room.ownerUserId
      );
      targetSocket.emit(
        'room:snapshot',
        roomManager.buildSnapshotForPlayer(room, player.id, { isAdminSessionValid })
      );
    }
  }

  function broadcastToast(
    room: RoomRecord,
    toast?: { level: 'info' | 'warn' | 'error' | 'success'; message: string }
  ): void {
    if (!toast) return;
    io.to(room.roomId).emit('room:toast', toast);
  }

  function syncRoomTimer(room: RoomRecord): void {
    clearRoomTimer(room.roomId);
    if (room.phase !== 'playing' || !room.gameState) {
      return;
    }

    const expectedEpoch = room.sessionEpoch;
    const roomId = room.roomId;

    if (room.gameId === 'codenames') {
      const cn = room.gameState as CodenamesServerState;
      if ((cn.stage === 'clue' || cn.stage === 'guess') && typeof cn.turnEndsAt === 'number') {
        const expectedTurnNumber = cn.turnNumber;
        const expectedStage = cn.stage;
        const delayMs = Math.max(20, cn.turnEndsAt - Date.now());
        const timer = setTimeout(() => {
          if (roomTimers.get(roomId) !== timer) return;
          roomTimers.delete(roomId);

          const latestRoom = roomManager.getRoom(roomId);
          if (
            !latestRoom ||
            latestRoom.phase !== 'playing' ||
            latestRoom.gameId !== 'codenames' ||
            latestRoom.sessionEpoch !== expectedEpoch
          ) {
            return;
          }
          const latestState = latestRoom.gameState as CodenamesServerState | null;
          if (
            !latestState ||
            latestState.stage !== expectedStage ||
            latestState.turnNumber !== expectedTurnNumber
          ) {
            return;
          }

          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = roomManager.applyInternalGameAction(
            roomId,
            actorId,
            {
              type: 'timeout-turn',
              payload: { expectedTurnNumber, expectedStage }
            },
            { expectedEpoch }
          );
          if (applied.ok) {
            broadcastRoomSnapshots(applied.room);
            broadcastToast(applied.room, applied.toast);
            syncRoomTimer(applied.room);
          }
        }, delayMs);
        timer.unref();
        roomTimers.set(roomId, timer);
      }
      return;
    }

    if (room.gameId === 'draw-chain') {
      const dc = room.gameState as DrawChainServerState;
      if (
        (dc.stage === 'prompt' || dc.stage === 'playing') &&
        typeof dc.stepEndsAt === 'number'
      ) {
        const expectedStep = dc.currentStep;
        const delayMs = Math.max(20, dc.stepEndsAt - Date.now());
        const timer = setTimeout(() => {
          if (roomTimers.get(roomId) !== timer) return;
          roomTimers.delete(roomId);

          const latestRoom = roomManager.getRoom(roomId);
          if (
            !latestRoom ||
            latestRoom.phase !== 'playing' ||
            latestRoom.gameId !== 'draw-chain' ||
            latestRoom.sessionEpoch !== expectedEpoch
          ) {
            return;
          }
          const latestState = latestRoom.gameState as DrawChainServerState | null;
          if (
            !latestState ||
            (latestState.stage !== 'prompt' && latestState.stage !== 'playing') ||
            latestState.currentStep !== expectedStep
          ) {
            return;
          }

          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = roomManager.applyInternalGameAction(
            roomId,
            actorId,
            { type: 'timeout-step' },
            { expectedEpoch }
          );
          if (applied.ok) {
            broadcastRoomSnapshots(applied.room);
            broadcastToast(applied.room, applied.toast);
            syncRoomTimer(applied.room);
          }
        }, delayMs);
        timer.unref();
        roomTimers.set(roomId, timer);
      }
      return;
    }

    if (room.gameId === 'fake-artist') {
      const fa = room.gameState as FakeArtistServerState;
      if (fa.stage === 'drawing' && typeof fa.turnEndsAt === 'number') {
        const expectedRound = fa.currentRound;
        const expectedTurnIndex = fa.currentTurnIndex;
        const delayMs = Math.max(20, fa.turnEndsAt - Date.now());
        const timer = setTimeout(() => {
          if (roomTimers.get(roomId) !== timer) return;
          roomTimers.delete(roomId);

          const latestRoom = roomManager.getRoom(roomId);
          if (
            !latestRoom ||
            latestRoom.phase !== 'playing' ||
            latestRoom.gameId !== 'fake-artist' ||
            latestRoom.sessionEpoch !== expectedEpoch
          ) {
            return;
          }
          const latestState = latestRoom.gameState as FakeArtistServerState | null;
          if (
            !latestState ||
            latestState.stage !== 'drawing' ||
            latestState.currentRound !== expectedRound ||
            latestState.currentTurnIndex !== expectedTurnIndex
          ) {
            return;
          }

          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = roomManager.applyInternalGameAction(
            roomId,
            actorId,
            { type: 'timeout-turn' },
            { expectedEpoch }
          );
          if (applied.ok) {
            broadcastRoomSnapshots(applied.room);
            broadcastToast(applied.room, applied.toast);
            syncRoomTimer(applied.room);
          }
        }, delayMs);
        timer.unref();
        roomTimers.set(roomId, timer);
      }
      return;
    }

    if (room.gameId !== 'one-night-werewolf') {
      return;
    }

    const onuw = room.gameState as OneNightWerewolfServerState;

    if (onuw.stage === 'night' && typeof onuw.stepEndsAt === 'number') {
      const expectedStepIndex = onuw.nightStepIndex;
      const delayMs = Math.max(20, onuw.stepEndsAt - Date.now());
      const timer = setTimeout(() => {
        if (roomTimers.get(roomId) !== timer) return;
        roomTimers.delete(roomId);

        const latestRoom = roomManager.getRoom(roomId);
        if (
          !latestRoom ||
          latestRoom.phase !== 'playing' ||
          latestRoom.gameId !== 'one-night-werewolf' ||
          latestRoom.sessionEpoch !== expectedEpoch
        ) {
          return;
        }
        const latestState = latestRoom.gameState as OneNightWerewolfServerState | null;
        if (
          !latestState ||
          latestState.stage !== 'night' ||
          latestState.nightStepIndex !== expectedStepIndex
        ) {
          return;
        }

        const actorId = latestRoom.players[0]?.id ?? '';
        const applied = roomManager.applyInternalGameAction(
          roomId,
          actorId,
          { type: 'advance-night-step', payload: { expectedStepIndex } },
          { expectedEpoch }
        );
        if (applied.ok) {
          broadcastRoomSnapshots(applied.room);
          broadcastToast(applied.room, applied.toast);
          syncRoomTimer(applied.room);
        }
      }, delayMs);
      timer.unref();
      roomTimers.set(roomId, timer);
      return;
    }

    if (onuw.stage === 'discussion' && typeof onuw.discussionEndsAt === 'number') {
      const delayMs = Math.max(20, onuw.discussionEndsAt - Date.now());
      const timer = setTimeout(() => {
        if (roomTimers.get(roomId) !== timer) return;
        roomTimers.delete(roomId);

        const latestRoom = roomManager.getRoom(roomId);
        if (
          !latestRoom ||
          latestRoom.phase !== 'playing' ||
          latestRoom.gameId !== 'one-night-werewolf' ||
          latestRoom.sessionEpoch !== expectedEpoch
        ) {
          return;
        }
        const latestState = latestRoom.gameState as OneNightWerewolfServerState | null;
        if (!latestState || latestState.stage !== 'discussion') {
          return;
        }

        const actorId = latestRoom.players[0]?.id ?? '';
        const applied = roomManager.applyInternalGameAction(
          roomId,
          actorId,
          { type: 'start-voting', payload: { auto: true } },
          { expectedEpoch }
        );
        if (applied.ok) {
          broadcastRoomSnapshots(applied.room);
          broadcastToast(applied.room, applied.toast);
          syncRoomTimer(applied.room);
        }
      }, delayMs);
      timer.unref();
      roomTimers.set(roomId, timer);
    }
  }

  async function triggerOnuwAiRecap(roomId: string, expectedEpoch: number): Promise<void> {
    if (aiBusyRooms.has(roomId)) return;
    const room = roomManager.getRoom(roomId);
    if (
      !room ||
      room.phase !== 'ended' ||
      room.gameId !== 'one-night-werewolf' ||
      room.sessionEpoch !== expectedEpoch ||
      !room.gameState
    ) {
      return;
    }

    const onuw = room.gameState as OneNightWerewolfServerState;
    if (onuw.stage !== 'finished' || !onuw.winReason) return;

    aiBusyRooms.add(roomId);
    try {
      const actorId = room.players[0]?.id ?? '';
      const markGen = roomManager.applyInternalGameAction(
        roomId,
        actorId,
        { type: 'set-ai-recap', payload: { status: 'generating' } },
        { expectedEpoch, allowEnded: true }
      );
      if (markGen.ok) {
        broadcastRoomSnapshots(markGen.room);
      }

      const recap = await aiService.generateOnuwNightRecap({
        roomId,
        players: room.players.map((p) => ({ id: p.id, name: p.name })),
        initialRoles: onuw.initialRoles,
        currentRoles: onuw.currentRoles,
        initialCenterRoles: onuw.initialCenterRoles,
        currentCenterRoles: onuw.currentCenterRoles,
        nightEvents: onuw.nightEvents,
        votes: onuw.votes,
        eliminatedPlayerIds: onuw.eliminatedPlayerIds,
        winningTeams: onuw.winningTeams,
        winReason: onuw.winReason
      });

      const latestRoom = roomManager.getRoom(roomId);
      if (
        !latestRoom ||
        latestRoom.phase !== 'ended' ||
        latestRoom.gameId !== 'one-night-werewolf' ||
        latestRoom.sessionEpoch !== expectedEpoch
      ) {
        return;
      }

      const applied = roomManager.applyInternalGameAction(
        roomId,
        actorId,
        {
          type: 'set-ai-recap',
          payload: { status: 'ready', text: recap.text, origin: recap.origin }
        },
        { expectedEpoch, allowEnded: true }
      );
      if (applied.ok) {
        broadcastRoomSnapshots(applied.room);
      }
    } catch (err) {
      console.error('[XiGames] 一夜狼复盘战报生成异常:', err);
    } finally {
      aiBusyRooms.delete(roomId);
    }
  }

  // -------------------- REST API --------------------

  fastify.get('/api/health', async () => {
    if (env.nodeEnv === 'production') {
      return {
        ok: true,
        time: Date.now()
      };
    }
    return {
      ok: true,
      node: process.version,
      time: Date.now()
    };
  });

  fastify.get('/api/games', async (req, reply) => {
    if (siteSettingsRepo.isSiteHidden() && !auth.verifyRequest(req).valid) {
      return reply.code(404).send({ ok: false, error: 'Not Found' });
    }
    const games = (Object.keys(GAME_REGISTRY) as GameId[]).map((id) => getGameWithSchema(id));
    return { games };
  });

  function requireAuthenticated(
    req: Parameters<typeof auth.verifyRequest>[0],
    reply: FastifyReply
  ): SessionVerifyResult | null {
    const verified = auth.verifyRequest(req);
    if (!verified.valid || !verified.userId || !verified.user) {
      void reply.code(401).send({ ok: false, error: '请先登录' });
      return null;
    }
    return verified;
  }

  function requireAdminRole(
    req: Parameters<typeof auth.verifyRequest>[0],
    reply: FastifyReply
  ): SessionVerifyResult | null {
    const verified = requireAuthenticated(req, reply);
    if (!verified) return null;
    if (verified.role !== 'admin') {
      void reply.code(403).send({ ok: false, error: '需要管理员权限' });
      return null;
    }
    return verified;
  }

  const handleMe = async (req: Parameters<typeof auth.verifyRequest>[0]) => {
    const verified = auth.verifyRequest(req);
    return {
      authenticated: verified.valid,
      username: verified.username ?? null,
      role: verified.role ?? null,
      user: verified.user ?? null,
      hideSite: siteSettingsRepo.isSiteHidden()
    };
  };

  fastify.get('/api/auth/me', handleMe);
  fastify.get('/api/admin/me', handleMe);

  fastify.get('/api/admin/settings', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    return {
      ok: true,
      settings: siteSettingsRepo.getSettings()
    };
  });

  fastify.patch('/api/admin/settings', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    const parsed = updateSiteSettingsBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '设置参数无效'
      });
    }
    const settings = siteSettingsRepo.updateSettings(parsed.data);
    auditLog('info', 'admin_site_settings_updated', {
      ip: req.ip || 'unknown',
      hideSite: settings.hideSite
    });
    return { ok: true, settings };
  });

  const handleLogin = async (
    req: Parameters<typeof auth.verifyRequest>[0],
    reply: FastifyReply
  ) => {
    const ip = req.ip || 'unknown';
    const ipRate = auth.checkRateLimit(ip);
    if (!ipRate.allowed) {
      auditLog('warn', 'admin_login_rate_limited', {
        ip,
        retryAfterSec: ipRate.retryAfterSec ?? 60
      });
      return reply.code(429).send({
        ok: false,
        error: `登录尝试过于频繁，请 ${ipRate.retryAfterSec ?? 60} 秒后再试`
      });
    }

    const parsed = loginBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '请求参数无效'
      });
    }

    const { username, password } = parsed.data;
    const rate = auth.checkRateLimit(ip, undefined, username);
    if (!rate.allowed) {
      auditLog('warn', 'admin_login_rate_limited', {
        ip,
        username: username.slice(0, 32),
        retryAfterSec: rate.retryAfterSec ?? 60
      });
      return reply.code(429).send({
        ok: false,
        error: `登录尝试过于频繁，请 ${rate.retryAfterSec ?? 60} 秒后再试`
      });
    }

    const authRes = auth.authenticate(username, password);
    if (!authRes.ok) {
      auth.recordFailure(ip, undefined, username);
      auditLog('warn', 'admin_login_failed', {
        ip,
        username: username.slice(0, 32),
        reason: authRes.reason
      });
      if (authRes.reason === 'disabled') {
        return reply.code(403).send({
          ok: false,
          error: '账号已被禁用，请联系管理员'
        });
      }
      return reply.code(401).send({
        ok: false,
        error: '账号或密码错误'
      });
    }

    auth.clearFailures(ip, authRes.user.username);
    const token = auth.issueSessionToken(authRes.user);
    reply.setCookie(ADMIN_COOKIE_NAME, token, {
      ...auth.getCookieOptions(),
      maxAge: 7 * 24 * 60 * 60
    });
    auditLog('info', 'admin_login_success', {
      ip,
      username: authRes.user.username,
      role: authRes.user.role
    });

    return {
      ok: true,
      username: authRes.user.username,
      role: authRes.user.role,
      user: toPublicUser(authRes.user)
    };
  };

  fastify.post('/api/auth/login', handleLogin);
  fastify.post('/api/admin/login', handleLogin);

  const handleLogout = async (
    req: Parameters<typeof auth.verifyRequest>[0],
    reply: FastifyReply
  ) => {
    const current = auth.verifyRequest(req);
    auth.revokeSessionToken(req.cookies[ADMIN_COOKIE_NAME]);
    reply.clearCookie(ADMIN_COOKIE_NAME, auth.getCookieOptions());
    auditLog('info', 'admin_logout', { ip: req.ip || 'unknown' });
    for (const summary of roomManager.listAdminRooms()) {
      const room = roomManager.getRoom(summary.roomId);
      if (
        room &&
        (!current.userId || room.ownerUserId === current.userId) &&
        room.players.some((p) => p.isAdmin && p.online)
      ) {
        broadcastRoomSnapshots(room);
      }
    }
    return { ok: true };
  };

  fastify.post('/api/auth/logout', handleLogout);
  fastify.post('/api/admin/logout', handleLogout);

  fastify.patch('/api/auth/profile', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId) return;

    const parsed = updateSelfProfileBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '资料参数无效'
      });
    }

    const isEditingProfile =
      parsed.data.displayName !== undefined ||
      parsed.data.avatar !== undefined ||
      parsed.data.avatarData !== undefined;
    if (isEditingProfile && verified.role !== 'admin') {
      return reply.code(403).send({
        ok: false,
        error: '头像与昵称不支持自行修改，仅可修改密码',
        code: 'PROFILE_EDIT_LOCKED'
      });
    }

    const isChangingPassword = Boolean(
      parsed.data.newPassword && parsed.data.newPassword.length > 0
    );
    if (isChangingPassword) {
      const pwdRate = auth.checkPasswordChangeRateLimit(verified.userId);
      if (!pwdRate.allowed) {
        reply.header('Retry-After', String(pwdRate.retryAfterSec ?? 60));
        return reply.code(429).send({
          ok: false,
          error: `原密码校验失败次数过多，请 ${pwdRate.retryAfterSec ?? 60} 秒后再试`
        });
      }
    }

    const updated = userRepo.updateSelfProfile(verified.userId, parsed.data);
    if (!updated.ok) {
      if (updated.code === 'WRONG_PASSWORD') {
        auth.recordPasswordChangeFailure(verified.userId);
      }
      const status =
        updated.code === 'WRONG_PASSWORD' ? 403 : updated.code === 'USERNAME_EXISTS' ? 409 : 400;
      return reply.code(status).send(updated);
    }

    if (isChangingPassword) {
      auth.clearPasswordChangeFailures(verified.userId);
    }

    if (updated.passwordChanged) {
      auth.revokeSessionToken(req.cookies[ADMIN_COOKIE_NAME]);
      const nextToken = auth.issueSessionToken(updated.user);
      reply.setCookie(ADMIN_COOKIE_NAME, nextToken, {
        ...auth.getCookieOptions(),
        maxAge: 7 * 24 * 60 * 60
      });
    }

    return {
      ok: true,
      user: toPublicUser(updated.user)
    };
  });

  fastify.get('/api/users/avatars', async (req, reply) => {
    if (!requireAuthenticated(req, reply)) return;
    const rawIds =
      typeof (req.query as { ids?: unknown })?.ids === 'string'
        ? String((req.query as { ids: string }).ids)
        : '';
    const ids = rawIds
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    return {
      ok: true,
      avatars: userRepo.getAvatarsByIds(ids)
    };
  });

  // -------------------- 用户管理（仅管理员） --------------------

  fastify.get('/api/admin/users', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    return {
      ok: true,
      users: userRepo.listUsers()
    };
  });

  fastify.post('/api/admin/users', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    const parsed = createUserBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '用户参数无效'
      });
    }
    const created = userRepo.createUser(parsed.data);
    if (!created.ok) {
      const status =
        created.code === 'USERNAME_EXISTS'
          ? 409
          : created.code === 'ROLE_CHANGE_FORBIDDEN'
            ? 403
            : 400;
      return reply.code(status).send(created);
    }
    auditLog('info', 'admin_user_created', {
      ip: req.ip || 'unknown',
      targetUserId: created.user.id,
      role: created.user.role
    });
    return reply.code(201).send({ ok: true, user: created.user });
  });

  fastify.patch('/api/admin/users/:userId', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    const { userId } = req.params as { userId: string };
    const parsed = adminUpdateUserBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '用户参数无效'
      });
    }
    const updated = userRepo.adminUpdateUser(userId, parsed.data);
    if (!updated.ok) {
      const code =
        updated.code === 'USER_NOT_FOUND'
          ? 404
          : updated.code === 'ROOT_ADMIN_PROTECTED' || updated.code === 'ROLE_CHANGE_FORBIDDEN'
            ? 403
            : updated.code === 'USERNAME_EXISTS'
              ? 409
              : 400;
      return reply.code(code).send(updated);
    }
    auditLog('info', 'admin_user_updated', {
      ip: req.ip || 'unknown',
      targetUserId: userId,
      status: updated.user.status,
      role: updated.user.role
    });
    return { ok: true, user: updated.user };
  });

  fastify.delete('/api/admin/users/:userId', async (req, reply) => {
    const verified = requireAdminRole(req, reply);
    if (!verified || !verified.userId) return;
    const { userId } = req.params as { userId: string };
    const deleted = userRepo.deleteUser(userId, verified.userId);
    if (!deleted.ok) {
      const code =
        deleted.code === 'USER_NOT_FOUND'
          ? 404
          : deleted.code === 'ROOT_ADMIN_PROTECTED'
            ? 403
            : 400;
      return reply.code(code).send(deleted);
    }
    auditLog('info', 'admin_user_deleted', { ip: req.ip || 'unknown', targetUserId: userId });
    return { ok: true };
  });

  // -------------------- 房间管理（登录用户均可开房，各自隔离） --------------------

  const handleListRooms = async (
    req: Parameters<typeof auth.verifyRequest>[0],
    reply: FastifyReply
  ) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId) return;
    const scope = (req.query as { scope?: string } | undefined)?.scope;
    const showAll = verified.role === 'admin' && scope === 'all';
    return {
      ok: true,
      rooms: roomManager.listAdminRooms(showAll ? undefined : { ownerUserId: verified.userId })
    };
  };

  fastify.get('/api/rooms', handleListRooms);
  fastify.get('/api/admin/rooms', handleListRooms);

  fastify.get('/api/admin/stats', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    return {
      ok: true,
      ai: aiService.getStatus(),
      wordPairs: wordPairRepo.getStats(),
      turtleSoups: turtleSoupRepo.getStats(),
      bluffQuestions: bluffQuestionRepo.getStats(),
      truthOrDarePrompts: truthOrDareRepo.getStats(),
      tabooCards: tabooCardRepo.getStats(),
      codenamesWords: codenamesWordRepo.getStats(),
      fakeArtistWords: fakeArtistWordRepo.getStats()
    };
  });

  fastify.post('/api/admin/wordbank/expand', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;

    const parsed = expandWordBankBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '扩展词库参数无效'
      });
    }

    const { bank } = parsed.data;
    if (expandingWordBanks.has(bank)) {
      return reply.code(409).send({
        ok: false,
        error: '该词库正在扩展中，请稍候'
      });
    }

    expandingWordBanks.add(bank);
    try {
      const result = await aiService.expandWordBank(parsed.data);
      return {
        ok: true,
        ...result
      };
    } catch (err) {
      if (err instanceof AiServiceError) {
        const statusCode =
          err.code === 'AI_NOT_CONFIGURED' ? 400 : err.code === 'AI_RATE_LIMITED' ? 429 : 502;
        return reply.code(statusCode).send({
          ok: false,
          error: err.message
        });
      }
      return reply.code(502).send({
        ok: false,
        error: err instanceof Error ? err.message : 'AI 扩展词库失败'
      });
    } finally {
      expandingWordBanks.delete(bank);
    }
  });

  const handleCreateRoom = async (
    req: Parameters<typeof auth.verifyRequest>[0],
    reply: FastifyReply
  ) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.user) return;

    const parsed = createRoomBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '房间参数无效'
      });
    }

    const created = roomManager.createRoom({
      title: parsed.data.title,
      gameId: parsed.data.gameId,
      config: parsed.data.config,
      ownerUserId: verified.userId,
      ownerName: verified.user.displayName,
      ownerRole: verified.role,
      entryPolicy: parsed.data.entryPolicy,
      password: parsed.data.password
    });

    if (!created.ok) {
      return reply.code(400).send(created);
    }

    const rawHost = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
    const safeHost = HOST_HEADER_RE.test(rawHost) ? rawHost : `localhost:${env.port}`;
    const origin = env.publicOrigin || `${req.protocol}://${safeHost}`;

    auditLog('info', 'admin_room_created', {
      ip: req.ip || 'unknown',
      roomId: created.room.roomId,
      gameId: created.room.gameId,
      ownerUserId: verified.userId,
      entryPolicy: created.room.entryPolicy,
      hasPassword: Boolean(created.room.roomPassword)
    });

    return reply.code(201).send({
      ok: true,
      room: {
        roomId: created.room.roomId,
        title: created.room.title,
        gameId: created.room.gameId,
        entryPolicy: created.room.entryPolicy,
        hasPassword: Boolean(created.room.roomPassword),
        ownerUserId: created.room.ownerUserId,
        ownerName: created.room.ownerName,
        inviteCode: created.room.inviteCode,
        inviteUrl: `${origin}/j/${created.room.inviteCode}`
      }
    });
  };

  fastify.post('/api/rooms', handleCreateRoom);
  fastify.post('/api/admin/rooms', handleCreateRoom);

  const handleDeleteRoom = async (
    req: Parameters<typeof auth.verifyRequest>[0],
    reply: FastifyReply
  ) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;
    const { roomId } = req.params as { roomId: string };
    let closed: ReturnType<RoomManager['closeRoomByActor']>;
    adminClosingRooms.add(roomId);
    try {
      closed = roomManager.closeRoomByActor(roomId, {
        userId: verified.userId,
        role: verified.role
      });
    } finally {
      adminClosingRooms.delete(roomId);
    }
    if (closed.status === 'not_found') {
      return reply.code(404).send({ ok: false, error: '房间不存在' });
    }
    if (closed.status === 'forbidden') {
      return reply.code(403).send({ ok: false, error: '无权解散他人创建的房间' });
    }

    auditLog('info', 'admin_room_closed', {
      ip: req.ip || 'unknown',
      roomId,
      actorUserId: verified.userId
    });

    io.to(roomId).emit('room:closed', { reason: '房主已解散该房间' });
    for (const sid of closed.socketIds) {
      const s = io.sockets.sockets.get(sid);
      s?.leave(roomId);
    }

    return { ok: true };
  };

  fastify.delete('/api/rooms/:roomId', handleDeleteRoom);
  fastify.delete('/api/admin/rooms/:roomId', handleDeleteRoom);

  // -------------------- 游戏记录 --------------------

  fastify.get('/api/records/stats', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;

    const query = req.query as { period?: string; scope?: string };
    const periodRaw = typeof query.period === 'string' ? query.period.trim() : 'all';
    if (!isValidStatsPeriod(periodRaw)) {
      return reply.code(400).send({ ok: false, error: '无效的时间周期参数' });
    }
    const scope = verified.role === 'admin' && query.scope === 'all' ? 'all' : 'mine';
    const stats = gameRecordRepo.getStats({
      period: periodRaw,
      viewerUserId: verified.userId,
      viewerRole: verified.role,
      scope
    });
    return { ok: true, ...stats };
  });

  fastify.get('/api/records', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;

    const query = req.query as {
      gameId?: string;
      scope?: string;
      limit?: string;
      offset?: string;
    };

    const gameId =
      typeof query.gameId === 'string' && isValidGameId(query.gameId)
        ? (query.gameId as GameId)
        : undefined;
    const scope = query.scope === 'all' ? 'all' : 'mine';
    const limitRaw = Number.parseInt(query.limit ?? '20', 10);
    const offsetRaw = Number.parseInt(query.offset ?? '0', 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, limitRaw)) : 20;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

    const result = gameRecordRepo.listRecords({
      viewerUserId: verified.userId,
      viewerRole: verified.role,
      scope,
      gameId,
      limit,
      offset
    });

    return {
      ok: true,
      records: result.records,
      total: result.total,
      limit,
      offset
    };
  });

  fastify.get('/api/records/:recordId', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;
    const { recordId } = req.params as { recordId: string };

    const detail = gameRecordRepo.getRecordDetail(recordId, {
      userId: verified.userId,
      role: verified.role
    });
    if (detail.status === 'not_found') {
      return reply.code(404).send({ ok: false, error: '游戏记录不存在' });
    }
    if (detail.status === 'forbidden') {
      return reply.code(403).send({ ok: false, error: '无权查看他人对局记录' });
    }
    return {
      ok: true,
      record: detail.record
    };
  });

  fastify.delete('/api/records/:recordId', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    const { recordId } = req.params as { recordId: string };
    if (!gameRecordRepo.deleteRecord(recordId)) {
      return reply.code(404).send({ ok: false, error: '游戏记录不存在' });
    }
    auditLog('info', 'admin_record_deleted', { ip: req.ip || 'unknown', recordId });
    return { ok: true };
  });

  // -------------------- 战报分享短链 --------------------

  fastify.get('/api/shares', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;
    return {
      ok: true,
      shares: shareLinkRepo.listActiveShares(verified.userId, verified.role === 'admin')
    };
  });

  fastify.post('/api/shares', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;
    const parsed = createShareBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '分享参数无效'
      });
    }

    const data = parsed.data;
    const recordId = data.recordId ?? null;
    let defaultTitle = '聚会战报';
    if (recordId) {
      const detail = gameRecordRepo.getRecordDetail(recordId, {
        userId: verified.userId,
        role: verified.role
      });
      if (detail.status !== 'ok') {
        return reply.code(404).send({ ok: false, error: '对局记录不存在或无权分享' });
      }
      defaultTitle = `${detail.record.gameName} · 复盘战报`;
    } else if (!data.includeLeaderboard && !data.includeRecords && !data.includeAchievements) {
      return reply.code(400).send({ ok: false, error: '请至少勾选一项展示模块' });
    }

    const scope = verified.role === 'admin' && data.scope === 'all' ? 'all' : 'mine';
    const share = shareLinkRepo.createShare({
      title: data.title && data.title.length > 0 ? data.title : defaultTitle,
      creatorUserId: verified.userId,
      scope,
      period: data.period,
      recordId,
      includeLeaderboard: data.includeLeaderboard,
      includeRecords: data.includeRecords,
      includeAchievements: data.includeAchievements,
      expiryMode: data.expiryMode
    });

    return reply.code(201).send({ ok: true, share });
  });

  fastify.delete('/api/shares/:shareId', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;
    const { shareId } = req.params as { shareId: string };
    const status = shareLinkRepo.deleteShare(shareId, verified.userId, verified.role === 'admin');
    if (status === 'not_found') {
      return reply.code(404).send({ ok: false, error: '分享链接不存在' });
    }
    if (status === 'forbidden') {
      return reply.code(403).send({ ok: false, error: '无权删除他人的分享链接' });
    }
    return { ok: true };
  });

  fastify.get('/api/s/:code', async (req, reply) => {
    const ip = req.ip || 'unknown';
    if (!consumeShareAccessQuota(ip).allowed) {
      return reply.code(429).send({ ok: false, error: '访问过于频繁，请稍后再试' });
    }
    const { code } = req.params as { code: string };
    const now = Date.now();
    const share = shareLinkRepo.findByCode(code);
    if (!share || (share.expiresAt !== null && share.expiresAt <= now)) {
      recordShareFailure(ip, now);
      return reply.code(404).send({ ok: false, error: '分享链接无效或已过期' });
    }

    const publicShare = {
      code: share.code,
      title: share.title,
      period: share.period,
      recordId: share.recordId,
      includeLeaderboard: share.includeLeaderboard,
      includeRecords: share.includeRecords,
      includeAchievements: share.includeAchievements,
      expiresAt: share.expiresAt,
      createdAt: share.createdAt
    };

    if (share.recordId) {
      const detail = gameRecordRepo.getRecordDetail(share.recordId, {
        userId: share.creatorUserId,
        role: share.creatorRole
      });
      if (detail.status !== 'ok') {
        recordShareFailure(ip, now);
        return reply.code(404).send({ ok: false, error: '分享的对局记录已不存在' });
      }
      return {
        ok: true,
        share: publicShare,
        record: detail.record
      };
    }

    const scope = share.creatorRole === 'admin' && share.scope === 'all' ? 'all' : 'mine';
    const needStats = share.includeLeaderboard || share.includeAchievements;
    const stats = needStats
      ? gameRecordRepo.getStats({
          period: share.period,
          viewerUserId: share.creatorUserId,
          viewerRole: share.creatorRole,
          scope,
          now
        })
      : undefined;
    const records = share.includeRecords
      ? gameRecordRepo.listRecordsByPeriod({
          period: share.period,
          viewerUserId: share.creatorUserId,
          viewerRole: share.creatorRole,
          scope,
          limit: 30,
          now
        })
      : undefined;

    return {
      ok: true,
      share: publicShare,
      ...(stats ? { stats } : {}),
      ...(records ? { records } : {})
    };
  });

  fastify.get('/api/invite/:code', async (req, reply) => {
    const ip = req.ip || 'unknown';
    if (!consumeInviteQuota(ip)) {
      return reply.code(429).send({
        valid: false,
        reason: '查询过于频繁，请稍后再试'
      });
    }
    const { code } = req.params as { code: string };
    const session = auth.verifyRequest(req);
    return roomManager.checkInvite(code, { valid: session.valid, userId: session.userId });
  });

  fastify.post('/api/invite/:code/verify', async (req, reply) => {
    const ip = req.ip || 'unknown';
    if (!consumeInviteQuota(ip)) {
      return reply.code(429).send({
        ok: false,
        error: '校验过于频繁，请稍后再试',
        code: 'RATE_LIMITED'
      });
    }
    const parsed = verifyInviteBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: '请求参数无效',
        code: 'INVALID_PAYLOAD'
      });
    }
    const { code } = req.params as { code: string };
    const session = auth.verifyRequest(req);
    const verified = roomManager.verifyInviteEntry({
      inviteCode: code,
      session: session.valid
        ? {
            valid: true,
            userId: session.userId,
            displayName: session.user?.displayName,
            avatar: session.user?.avatar,
            role: session.role
          }
        : { valid: false },
      name: parsed.data.name,
      roomPassword: parsed.data.roomPassword
    });

    if (!verified.ok) {
      const status =
        verified.code === 'ROOM_NOT_FOUND'
          ? 404
          : verified.code === 'ROOM_LOCKED' ||
              verified.code === 'ROOM_PASSWORD_REQUIRED' ||
              verified.code === 'INVALID_ROOM_PASSWORD' ||
              verified.code === 'REGISTERED_PLAYER_NOT_FOUND'
            ? 403
            : 400;
      return reply.code(status).send(verified);
    }

    return {
      ok: true,
      roomId: verified.roomId,
      ...(verified.matchedUser ? { matchedUser: verified.matchedUser } : {})
    };
  });

  fastify.get('/robots.txt', async (_req, reply) => {
    if (!siteSettingsRepo.isSiteHidden()) {
      return reply.code(404).type('text/plain; charset=utf-8').send('Not Found');
    }
    reply.header('Cache-Control', 'no-cache, no-store, must-revalidate');
    return reply.type('text/plain; charset=utf-8').send('User-agent: *\nDisallow: /\n');
  });

  // -------------------- Socket.IO --------------------

  io.on('connection', (socket) => {
    const clientIp = resolveSocketClientIp(
      socket.handshake.address,
      socket.handshake.headers['x-forwarded-for'],
      env.trustProxy,
      isTrustedProxy
    );
    const activeCount = socketConnectionsByIp.get(clientIp) ?? 0;
    if (activeCount >= MAX_SOCKETS_PER_IP) {
      socket.disconnect(true);
      return;
    }
    socketConnectionsByIp.set(clientIp, activeCount + 1);

    const rawCookieHeader = socket.handshake.headers.cookie;
    const getSocketSession = () => auth.verifyCookieHeader(rawCookieHeader);
    const hasValidHostSession = (): boolean => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return false;
      const s = getSocketSession();
      return Boolean(s.valid && s.userId && s.userId === binding.room.ownerUserId);
    };
    socketSessionCheckers.set(socket.id, getSocketSession);
    let eventTimestamps: number[] = [];

    function consumeSocketEventQuota(now = Date.now()): boolean {
      eventTimestamps = eventTimestamps.filter((ts) => now - ts < SOCKET_EVENT_WINDOW_MS);
      if (eventTimestamps.length >= MAX_SOCKET_EVENTS_PER_WINDOW) {
        return false;
      }
      eventTimestamps.push(now);
      return true;
    }

    function rejectIfRateLimited<T = unknown>(ack: SafeAck<T>): boolean {
      if (consumeSocketEventQuota()) {
        return false;
      }
      ack({ ok: false, error: '操作过于频繁，请稍后再试', code: 'RATE_LIMITED' });
      return true;
    }

    socket.on('room:join', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = joinRoomSocketSchema.safeParse(payload ?? {});
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }

        const s = getSocketSession();
        const joined = roomManager.joinRoom({
          payload: parsed.data,
          socketId: socket.id,
          session: s.valid
            ? {
                valid: true,
                userId: s.userId,
                displayName: s.user?.displayName,
                avatar: s.user?.avatar,
                role: s.role
              }
            : { valid: false }
        });

        if (!joined.ok) {
          ack({ ok: false, error: joined.error, code: joined.code });
          return;
        }

        if (joined.detachedRoom) {
          socket.leave(joined.detachedRoom.roomId);
          broadcastRoomSnapshots(joined.detachedRoom);
        }

        if (joined.replacedSocketId) {
          const oldSocket = io.sockets.sockets.get(joined.replacedSocketId);
          oldSocket?.leave(joined.room.roomId);
        }

        socket.join(joined.room.roomId);
        ack({ ok: true, data: joined.result });
        broadcastRoomSnapshots(joined.room);
      });
    });

    socket.on('room:update-profile', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = updateProfileSocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        const s = getSocketSession();
        if (!(s.valid && s.role === 'admin')) {
          ack({ ok: false, error: '头像与昵称不支持自行修改', code: 'PROFILE_EDIT_LOCKED' });
          return;
        }
        const res = roomManager.updateProfile(socket.id, parsed.data.name, parsed.data.avatar);
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
      });
    });

    socket.on('room:toggle-ready', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = toggleReadySocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        const res = roomManager.toggleReady(socket.id, parsed.data.ready);
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
      });
    });

    socket.on('room:update-config', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = updateConfigSocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        const res = roomManager.updateConfig(socket.id, parsed.data.config, hasValidHostSession());
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
      });
    });

    socket.on('room:update-entry-policy', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = updateEntryPolicySocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        const res = roomManager.updateEntryPolicy(
          socket.id,
          parsed.data.entryPolicy as RoomEntryPolicy,
          hasValidHostSession()
        );
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
      });
    });

    socket.on('room:update-password', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = updatePasswordSocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        const res = roomManager.updatePassword(
          socket.id,
          parsed.data.password,
          hasValidHostSession()
        );
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
      });
    });

    socket.on('room:switch-game', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = switchGameSocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        const res = roomManager.switchGame(
          socket.id,
          parsed.data.gameId as GameId,
          parsed.data.config,
          hasValidHostSession()
        );
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
      });
    });

    socket.on('room:toggle-lock', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = toggleLockSocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        const res = roomManager.toggleLock(socket.id, parsed.data.locked, hasValidHostSession());
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
      });
    });

    socket.on('room:reset-invite', (...args) => {
      const rawAck = (args as unknown[])[(args as unknown[]).length - 1];
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const res = roomManager.resetInvite(socket.id, hasValidHostSession());
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: { inviteCode: res.inviteCode } });
        broadcastRoomSnapshots(res.room);
      });
    });

    socket.on('room:kick', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = kickSocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        const res = roomManager.kickPlayer(
          socket.id,
          parsed.data.targetPlayerId,
          hasValidHostSession()
        );
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        if (res.kickedSocketId) {
          const kickedSocket = io.sockets.sockets.get(res.kickedSocketId);
          if (kickedSocket) {
            kickedSocket.emit('room:kicked', { reason: '你已被房主移出房间' });
            kickedSocket.leave(res.room.roomId);
          }
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
      });
    });

    async function handleLaunchGame(socketId: string, isRestart: boolean, ack: SafeAck<void>) {
      const adminOk = hasValidHostSession();
      const check = roomManager.validateAdminCanStart(socketId, adminOk);
      if (!check.ok) {
        ack({ ok: false, error: check.error, code: check.code });
        return;
      }

      const roomId = check.room.roomId;
      if (launchingRooms.has(roomId)) {
        ack({ ok: false, error: '正在发牌出词中，请勿重复点击', code: 'LAUNCH_IN_PROGRESS' });
        return;
      }

      const expectedEpoch = check.room.sessionEpoch;
      const expectedGameId = check.room.gameId;
      launchingRooms.add(roomId);
      try {
        let seed: unknown;
        if (expectedGameId === 'undercover') {
          const cfg = check.room.gameConfig as Partial<UndercoverConfig>;
          seed = await aiService.resolveUndercoverWordPair({
            roomId,
            wordSource: cfg.wordSource === 'builtin' ? 'builtin' : 'ai',
            theme: typeof cfg.theme === 'string' ? cfg.theme : '',
            excludeWords: check.room.usedWordTerms,
            excludeKeys: check.room.usedWordPairKeys
          });
        } else if (expectedGameId === 'turtle-soup') {
          const cfg = check.room.gameConfig as Partial<TurtleSoupConfig>;
          seed = await aiService.resolveTurtleSoup({
            roomId,
            source: cfg.source === 'builtin' ? 'builtin' : 'ai',
            genre: typeof cfg.genre === 'string' ? cfg.genre : '',
            excludeTitles: check.room.usedTurtleSoupTitles
          });
        } else if (expectedGameId === 'bluff') {
          const cfg = check.room.gameConfig as Partial<BluffConfig>;
          const rounds = typeof cfg.rounds === 'number' ? cfg.rounds : 3;
          seed = await aiService.resolveBluffQuestions({
            roomId,
            count: rounds,
            questionType:
              cfg.questionType === 'rare-word' || cfg.questionType === 'trivia'
                ? cfg.questionType
                : 'mixed',
            excludeQuestions: check.room.usedBluffQuestions
          });
        } else if (expectedGameId === 'taboo-head') {
          const cfg = check.room.gameConfig as Partial<TabooHeadConfig>;
          const lives = typeof cfg.lives === 'number' ? cfg.lives : 1;
          seed = await aiService.resolveTabooCards({
            roomId,
            count: check.room.players.length * lives + 4,
            source: cfg.source === 'builtin' ? 'builtin' : 'ai',
            sceneRaw: typeof cfg.scene === 'string' ? cfg.scene : '',
            cardMode: cfg.cardMode === 'word' || cfg.cardMode === 'action' ? cfg.cardMode : 'mixed',
            excludeContents: check.room.usedTabooCards
          });
        } else if (expectedGameId === 'codenames') {
          const cfg = check.room.gameConfig as Partial<CodenamesConfig>;
          seed = await aiService.resolveCodenamesBoard({
            roomId,
            source: cfg.source === 'builtin' ? 'builtin' : 'ai',
            themeRaw: typeof cfg.theme === 'string' ? cfg.theme : '',
            excludeWords: check.room.usedCodenamesWords
          });
        } else if (expectedGameId === 'fake-artist') {
          const cfg = check.room.gameConfig as Partial<FakeArtistConfig>;
          seed = await aiService.resolveFakeArtistWord({
            roomId,
            source: cfg.wordSource === 'builtin' ? 'builtin' : 'ai',
            categoryRaw: typeof cfg.category === 'string' ? cfg.category : '',
            excludeWords: check.room.usedFakeArtistWords
          });
        } else if (expectedGameId === 'draw-chain') {
          const cfg = check.room.gameConfig as Partial<DrawChainConfig>;
          seed = await aiService.resolveDrawChainPrompts({
            roomId,
            count: check.room.players.length * 3,
            source: cfg.promptSource === 'builtin' ? 'builtin' : 'ai',
            themeRaw: typeof cfg.theme === 'string' ? cfg.theme : '',
            excludePrompts: check.room.usedDrawChainPrompts
          });
        }

        const expected = { epoch: expectedEpoch, gameId: expectedGameId };
        const res = isRestart
          ? roomManager.restartGame(socketId, seed, hasValidHostSession(), expected)
          : roomManager.startGame(socketId, seed, hasValidHostSession(), expected);

        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
        syncRoomTimer(res.room);
      } catch (err) {
        console.error('[XiGames] 开局初始化异常:', err);
        ack({ ok: false, error: '开局初始化失败，请重试', code: 'LAUNCH_FAILED' });
      } finally {
        launchingRooms.delete(roomId);
      }
    }

    socket.on('room:start', (...args) => {
      const rawAck = (args as unknown[])[(args as unknown[]).length - 1];
      runSafeSocketHandler(rawAck, async (ack) => {
        if (rejectIfRateLimited(ack)) return;
        await handleLaunchGame(socket.id, false, ack);
      });
    });

    socket.on('room:restart', (...args) => {
      const rawAck = (args as unknown[])[(args as unknown[]).length - 1];
      runSafeSocketHandler(rawAck, async (ack) => {
        if (rejectIfRateLimited(ack)) return;
        await handleLaunchGame(socket.id, true, ack);
      });
    });

    socket.on('room:return-lobby', (...args) => {
      const rawAck = (args as unknown[])[(args as unknown[]).length - 1];
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const res = roomManager.returnToLobby(socket.id, hasValidHostSession());
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
      });
    });

    async function handleTurtleSoupAsyncAction(
      socketId: string,
      actionType: 'ask-question' | 'submit-guess',
      payload: unknown,
      ack: SafeAck<void>
    ) {
      const ctx = roomManager.getGameActionContext(socketId);
      if (!ctx.ok) {
        ack({ ok: false, error: ctx.error, code: ctx.code });
        return;
      }

      const { room, player } = ctx;
      const soupState = room.gameState as TurtleSoupServerState;
      if (soupState.stage !== 'investigating') {
        ack({ ok: false, error: '当前海龟汤已揭晓，无法继续提问', code: 'GAME_ENDED' });
        return;
      }

      if (aiBusyRooms.has(room.roomId)) {
        ack({ ok: false, error: 'AI 裁判正在判定上一条，请稍候', code: 'AI_BUSY' });
        return;
      }

      const expectedEpoch = room.sessionEpoch;

      if (actionType === 'ask-question') {
        const question =
          payload && typeof payload === 'object'
            ? String((payload as { question?: unknown }).question ?? '').trim()
            : '';
        if (!question) {
          ack({ ok: false, error: '请输入要向 AI 裁判提问的问题', code: 'EMPTY_QUESTION' });
          return;
        }
        const clippedQuestion = question.slice(0, 120);

        aiBusyRooms.add(room.roomId);
        const streamId = randomUUID();
        const label = `${player.name}：${clippedQuestion}`;
        io.to(room.roomId).emit('game:stream', {
          streamId,
          gameId: 'turtle-soup',
          status: 'start',
          label,
          text: ''
        });

        try {
          const judged = await aiService.judgeTurtleSoupQuestion({
            roomId: room.roomId,
            title: soupState.title,
            surface: soupState.surface,
            truth: soupState.truth,
            keyClues: soupState.keyClues,
            qaHistory: soupState.qaLog.map((q) => ({
              question: q.question,
              verdict: q.verdict,
              reply: q.reply
            })),
            question: clippedQuestion,
            onDelta: (replySoFar) => {
              if (roomManager.getRoom(room.roomId)?.sessionEpoch !== expectedEpoch) return;
              io.to(room.roomId).emit('game:stream', {
                streamId,
                gameId: 'turtle-soup',
                status: 'delta',
                label,
                text: replySoFar
              });
            }
          });

          if (roomManager.getRoom(room.roomId)?.sessionEpoch !== expectedEpoch) {
            ack({ ok: false, error: '对局状态已变更，操作已取消', code: 'STALE_ACTION' });
            return;
          }

          io.to(room.roomId).emit('game:stream', {
            streamId,
            gameId: 'turtle-soup',
            status: 'done',
            label,
            text: judged.reply
          });

          const applied = roomManager.applyInternalGameAction(
            room.roomId,
            player.id,
            {
              type: 'record-qa',
              payload: {
                id: streamId,
                playerId: player.id,
                question: clippedQuestion,
                verdict: judged.verdict,
                reply: judged.reply,
                ...(judged.matchedClue ? { matchedClue: judged.matchedClue } : {}),
                usedAi: judged.usedAi,
                createdAt: Date.now()
              }
            },
            { expectedEpoch }
          );

          if (!applied.ok) {
            ack({ ok: false, error: applied.error, code: applied.code });
            return;
          }
          ack({ ok: true, data: undefined });
          broadcastRoomSnapshots(applied.room);
        } catch (err) {
          console.error('[XiGames] 海龟汤提问判定异常:', err);
          if (roomManager.getRoom(room.roomId)?.sessionEpoch === expectedEpoch) {
            io.to(room.roomId).emit('game:stream', {
              streamId,
              gameId: 'turtle-soup',
              status: 'done',
              label,
              text: ''
            });
          }
          ack({ ok: false, error: 'AI 裁判暂时不可用，请重试', code: 'AI_JUDGE_FAILED' });
        } finally {
          aiBusyRooms.delete(room.roomId);
        }
        return;
      }

      // submit-guess
      const guess =
        payload && typeof payload === 'object'
          ? String((payload as { guess?: unknown }).guess ?? '').trim()
          : '';
      if (!guess) {
        ack({ ok: false, error: '请输入你的汤底推理', code: 'EMPTY_GUESS' });
        return;
      }
      const clippedGuess = guess.slice(0, 300);

      aiBusyRooms.add(room.roomId);
      try {
        const evalRes = await aiService.evaluateTurtleSoupGuess({
          roomId: room.roomId,
          surface: soupState.surface,
          truth: soupState.truth,
          keyClues: soupState.keyClues,
          guess: clippedGuess
        });

        if (roomManager.getRoom(room.roomId)?.sessionEpoch !== expectedEpoch) {
          ack({ ok: false, error: '对局状态已变更，操作已取消', code: 'STALE_ACTION' });
          return;
        }

        const applied = roomManager.applyInternalGameAction(
          room.roomId,
          player.id,
          {
            type: 'record-guess',
            payload: {
              id: randomUUID(),
              playerId: player.id,
              guess: clippedGuess,
              solved: evalRes.solved,
              score: evalRes.score,
              feedback: evalRes.feedback,
              usedAi: evalRes.usedAi,
              createdAt: Date.now()
            }
          },
          { expectedEpoch }
        );

        if (!applied.ok) {
          ack({ ok: false, error: applied.error, code: applied.code });
          return;
        }
        if (applied.room.phase === 'ended') {
          persistRoomMatchRecord(applied.room);
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(applied.room);
        broadcastToast(applied.room, applied.toast);
      } catch (err) {
        console.error('[XiGames] 海龟汤猜底评估异常:', err);
        ack({ ok: false, error: '推理评估失败，请重试', code: 'AI_EVAL_FAILED' });
      } finally {
        aiBusyRooms.delete(room.roomId);
      }
    }

    async function handleTruthOrDareAsyncAction(
      socketId: string,
      actionType: 'pick-choice' | 'reroll-prompt',
      payload: unknown,
      ack: SafeAck<void>
    ) {
      const ctx = roomManager.getGameActionContext(socketId);
      if (!ctx.ok) {
        ack({ ok: false, error: ctx.error, code: ctx.code });
        return;
      }

      const { room, player } = ctx;
      const todState = room.gameState as TruthOrDareServerState;
      const isValidAdmin = player.isAdmin && hasValidHostSession();

      if (!isValidAdmin && player.id !== todState.selectedPlayerId) {
        ack({ ok: false, error: '只有被选中玩家或房主可以操作本轮', code: 'FORBIDDEN' });
        return;
      }

      if (actionType === 'pick-choice' && todState.stage !== 'choosing') {
        ack({ ok: false, error: '当前不在选择真心话或大冒险阶段', code: 'INVALID_STAGE' });
        return;
      }

      if (
        actionType === 'reroll-prompt' &&
        (todState.stage !== 'prompt' || !todState.currentChoice)
      ) {
        ack({ ok: false, error: '当前没有可更换的题目', code: 'INVALID_STAGE' });
        return;
      }

      if (aiBusyRooms.has(room.roomId)) {
        ack({ ok: false, error: '正在为你定制题目，请稍候', code: 'AI_BUSY' });
        return;
      }

      const rawChoice =
        payload && typeof payload === 'object'
          ? (payload as { choice?: unknown }).choice
          : undefined;
      const choice: TruthOrDareChoice =
        actionType === 'reroll-prompt'
          ? (todState.currentChoice ?? 'truth')
          : rawChoice === 'dare'
            ? 'dare'
            : 'truth';

      const targetPlayer = room.players.find((p) => p.id === todState.selectedPlayerId);
      const expectedEpoch = room.sessionEpoch;
      const expectedSelectedId = todState.selectedPlayerId;
      const expectedStage = todState.stage;

      aiBusyRooms.add(room.roomId);
      try {
        const resolved = await aiService.resolveTruthOrDarePrompt({
          roomId: room.roomId,
          choice,
          relation: todState.config.relation,
          intensity: todState.config.intensity,
          source: todState.config.source,
          targetPlayerName: targetPlayer?.name,
          excludeContents: room.usedTruthOrDarePrompts
        });

        const latestRoom = roomManager.getRoom(room.roomId);
        const latestState =
          latestRoom?.gameId === 'truth-or-dare'
            ? (latestRoom.gameState as TruthOrDareServerState | null)
            : null;
        if (
          !latestRoom ||
          latestRoom.phase !== 'playing' ||
          latestRoom.sessionEpoch !== expectedEpoch ||
          !latestState ||
          latestState.selectedPlayerId !== expectedSelectedId ||
          latestState.stage !== expectedStage
        ) {
          ack({ ok: false, error: '本轮状态已变更，请重试', code: 'STALE_ACTION' });
          return;
        }

        addToBoundedSet(latestRoom.usedTruthOrDarePrompts, resolved.text);

        const applied = roomManager.applyInternalGameAction(
          latestRoom.roomId,
          player.id,
          {
            type: 'set-prompt',
            payload: {
              choice: resolved.choice,
              text: resolved.text,
              relation: resolved.relation,
              intensity: resolved.intensity,
              origin: resolved.origin,
              isReroll: actionType === 'reroll-prompt'
            }
          },
          { expectedEpoch, hasAdminSession: isValidAdmin }
        );

        if (!applied.ok) {
          ack({ ok: false, error: applied.error, code: applied.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(applied.room);
        broadcastToast(applied.room, applied.toast);
      } catch (err) {
        console.error('[XiGames] 真心话大冒险出题异常:', err);
        ack({ ok: false, error: '出题失败，请重试', code: 'TOD_PROMPT_FAILED' });
      } finally {
        aiBusyRooms.delete(room.roomId);
      }
    }

    async function handleCodenamesSubmitClue(
      socketId: string,
      payload: unknown,
      ack: SafeAck<void>
    ) {
      const ctx = roomManager.getGameActionContext(socketId);
      if (!ctx.ok) {
        ack({ ok: false, error: ctx.error, code: ctx.code });
        return;
      }

      const { room, player } = ctx;
      const cnState = room.gameState as CodenamesServerState;
      const isValidAdmin = player.isAdmin && hasValidHostSession();

      if (cnState.stage !== 'clue') {
        ack({ ok: false, error: '当前不是出线索阶段', code: 'INVALID_STAGE' });
        return;
      }

      if (player.id !== cnState.spymasters[cnState.currentTeam]) {
        const teamName = cnState.currentTeam === 'red' ? '红队' : '蓝队';
        ack({ ok: false, error: `当前轮到${teamName}队长给出线索`, code: 'FORBIDDEN' });
        return;
      }

      const payloadParsed = z
        .object({
          word: z.string(),
          count: z.number().int().min(0).max(9).default(1),
          unlimited: z.boolean().optional(),
          force: z.boolean().optional()
        })
        .safeParse(payload);

      if (!payloadParsed.success) {
        ack({ ok: false, error: '线索参数无效', code: 'INVALID_PAYLOAD' });
        return;
      }

      const { word, count, unlimited, force } = payloadParsed.data;
      const expectedEpoch = room.sessionEpoch;
      const expectedTurnNumber = cnState.turnNumber;

      if (force) {
        const applied = roomManager.applyInternalGameAction(
          room.roomId,
          player.id,
          {
            type: 'commit-clue',
            payload: { word, count, unlimited: Boolean(unlimited), aiOverride: true }
          },
          { expectedEpoch, hasAdminSession: isValidAdmin }
        );
        if (!applied.ok) {
          ack({ ok: false, error: applied.error, code: applied.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(applied.room);
        broadcastToast(applied.room, applied.toast);
        syncRoomTimer(applied.room);
        return;
      }

      if (aiBusyRooms.has(room.roomId)) {
        ack({ ok: false, error: '正在检验线索词，请稍候', code: 'AI_BUSY' });
        return;
      }

      aiBusyRooms.add(room.roomId);
      try {
        const check = await aiService.checkCodenamesClue({
          roomId: room.roomId,
          clueWord: word,
          boardWords: cnState.cards
        });

        const latestRoom = roomManager.getRoom(room.roomId);
        const latestState =
          latestRoom?.gameId === 'codenames'
            ? (latestRoom.gameState as CodenamesServerState | null)
            : null;
        if (
          !latestRoom ||
          latestRoom.phase !== 'playing' ||
          latestRoom.sessionEpoch !== expectedEpoch ||
          !latestState ||
          latestState.stage !== 'clue' ||
          latestState.turnNumber !== expectedTurnNumber
        ) {
          ack({ ok: false, error: '当前回合状态已变更，请重试', code: 'STALE_ACTION' });
          return;
        }

        if (!check.valid) {
          ack({
            ok: false,
            error: check.reason ?? '线索词不符合行动代号规则',
            code: 'CLUE_REJECTED'
          });
          return;
        }

        const applied = roomManager.applyInternalGameAction(
          latestRoom.roomId,
          player.id,
          {
            type: 'commit-clue',
            payload: { word, count, unlimited: Boolean(unlimited), aiOverride: false }
          },
          { expectedEpoch, hasAdminSession: isValidAdmin }
        );

        if (!applied.ok) {
          ack({ ok: false, error: applied.error, code: applied.code });
          return;
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(applied.room);
        broadcastToast(
          applied.room,
          applied.toast ??
            (check.degraded
              ? { level: 'info', message: 'AI 校验暂时不可用，已按本地规则通过线索' }
              : undefined)
        );
        syncRoomTimer(applied.room);
      } catch (err) {
        console.error('[XiGames] 行动代号线索检验异常:', err);
        ack({ ok: false, error: '线索检验失败，请重试', code: 'CODENAMES_CLUE_CHECK_FAILED' });
      } finally {
        aiBusyRooms.delete(room.roomId);
      }
    }

    socket.on('game:action', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, async (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = gameActionSocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }

        const actionType = parsed.data.type;
        const ctxCheck = roomManager.getSocketBinding(socket.id);
        if (
          (ctxCheck?.room.gameId === 'turtle-soup' &&
            (actionType === 'record-qa' || actionType === 'record-guess')) ||
          (ctxCheck?.room.gameId === 'truth-or-dare' && actionType === 'set-prompt') ||
          (ctxCheck?.room.gameId === 'one-night-werewolf' &&
            (actionType === 'advance-night-step' || actionType === 'set-ai-recap')) ||
          (ctxCheck?.room.gameId === 'codenames' &&
            (actionType === 'commit-clue' || actionType === 'timeout-turn')) ||
          (ctxCheck?.room.gameId === 'fake-artist' && actionType === 'timeout-turn') ||
          (ctxCheck?.room.gameId === 'draw-chain' && actionType === 'timeout-step')
        ) {
          ack({ ok: false, error: '不允许执行该内部操作', code: 'FORBIDDEN_ACTION' });
          return;
        }

        if (ctxCheck?.room.gameId === 'one-night-werewolf' && actionType === 'regenerate-recap') {
          const room = ctxCheck.room;
          if (room.phase !== 'ended') {
            ack({ ok: false, error: '对局结束后才能重新生成战报', code: 'INVALID_STAGE' });
            return;
          }
          if (aiBusyRooms.has(room.roomId)) {
            ack({ ok: false, error: '正在生成复盘战报，请稍候', code: 'AI_BUSY' });
            return;
          }
          const applied = roomManager.applyInternalGameAction(
            room.roomId,
            ctxCheck.player.id,
            { type: 'regenerate-recap' },
            {
              expectedEpoch: room.sessionEpoch,
              hasAdminSession: hasValidHostSession(),
              allowEnded: true
            }
          );
          if (!applied.ok) {
            ack({ ok: false, error: applied.error, code: applied.code });
            return;
          }
          ack({ ok: true, data: undefined });
          broadcastRoomSnapshots(applied.room);
          broadcastToast(applied.room, applied.toast);
          if (!applied.toast) {
            void triggerOnuwAiRecap(applied.room.roomId, applied.room.sessionEpoch);
          }
          return;
        }

        if (
          ctxCheck?.room.gameId === 'turtle-soup' &&
          (actionType === 'ask-question' || actionType === 'submit-guess')
        ) {
          await handleTurtleSoupAsyncAction(socket.id, actionType, parsed.data.payload, ack);
          return;
        }

        if (
          ctxCheck?.room.gameId === 'truth-or-dare' &&
          (actionType === 'pick-choice' || actionType === 'reroll-prompt')
        ) {
          await handleTruthOrDareAsyncAction(socket.id, actionType, parsed.data.payload, ack);
          return;
        }

        if (
          ctxCheck?.room.gameId === 'codenames' &&
          actionType === 'submit-clue' &&
          (ctxCheck.room.gameState as CodenamesServerState | null)?.config.clueCheckMode === 'ai'
        ) {
          await handleCodenamesSubmitClue(socket.id, parsed.data.payload, ack);
          return;
        }

        const res = roomManager.handleGameAction(
          socket.id,
          {
            type: actionType,
            payload: parsed.data.payload
          },
          hasValidHostSession()
        );
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        if (res.room.phase === 'ended') {
          clearRoomTimer(res.room.roomId);
          persistRoomMatchRecord(res.room);
          if (
            res.room.gameId === 'one-night-werewolf' &&
            (res.room.gameState as OneNightWerewolfServerState | null)?.config.enableAiRecap
          ) {
            void triggerOnuwAiRecap(res.room.roomId, res.room.sessionEpoch);
          }
        } else {
          syncRoomTimer(res.room);
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
      });
    });

    socket.on('disconnect', () => {
      socketSessionCheckers.delete(socket.id);
      const count = socketConnectionsByIp.get(clientIp) ?? 0;
      if (count <= 1) {
        socketConnectionsByIp.delete(clientIp);
      } else {
        socketConnectionsByIp.set(clientIp, count - 1);
      }

      const room = roomManager.handleDisconnect(socket.id);
      if (room) {
        broadcastRoomSnapshots(room);
      }
    });
  });

  // -------------------- 生产静态产物托管 --------------------

  const webDistDir = options?.webDistDir ?? WEB_DIST_DIR;
  if (existsSync(webDistDir)) {
    const indexHtmlPath = path.join(webDistDir, 'index.html');
    const rawIndexHtml = existsSync(indexHtmlPath) ? readFileSync(indexHtmlPath, 'utf8') : null;
    const stealthIndexHtml = rawIndexHtml ? buildStealthIndexHtml(rawIndexHtml) : null;

    const sendIndexHtml = (req: Parameters<typeof auth.verifyRequest>[0], reply: FastifyReply) => {
      const hidden = siteSettingsRepo.isSiteHidden();
      const isAdmin = hidden ? auth.verifyRequest(req).valid : false;
      appendVaryHeader(reply, 'Cookie');
      reply.header('Cache-Control', hidden ? 'no-cache, no-store, must-revalidate' : 'no-cache');
      if (rawIndexHtml !== null && stealthIndexHtml !== null) {
        return reply
          .type('text/html; charset=utf-8')
          .send(hidden && !isAdmin ? stealthIndexHtml : rawIndexHtml);
      }
      return reply.sendFile('index.html');
    };

    await fastify.register(fastifyStatic, {
      root: webDistDir,
      prefix: '/',
      index: false,
      cacheControl: false,
      setHeaders(res, filePath) {
        const normalizedPath = filePath.replace(/\\/g, '/');
        if (normalizedPath.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (
          normalizedPath.endsWith('/index.html') ||
          normalizedPath.endsWith('/manifest.webmanifest') ||
          normalizedPath.endsWith('/sw.js')
        ) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      }
    });

    fastify.get('/', (req, reply) => sendIndexHtml(req, reply));
    fastify.get('/index.html', (req, reply) => sendIndexHtml(req, reply));

    const registerStealthGuardedStatic = (routePath: string, fileName: string) => {
      fastify.get(routePath, (req, reply) => {
        const hidden = siteSettingsRepo.isSiteHidden();
        const isAdmin = hidden ? auth.verifyRequest(req).valid : false;
        appendVaryHeader(reply, 'Cookie');
        if (hidden && !isAdmin) {
          reply.header('Cache-Control', 'no-store');
          return reply.code(404).send({ ok: false, error: 'Not Found' });
        }
        reply.header('Cache-Control', 'no-cache');
        return reply.sendFile(fileName);
      });
    };

    registerStealthGuardedStatic('/manifest.webmanifest', 'manifest.webmanifest');
    registerStealthGuardedStatic('/sw.js', 'sw.js');
    registerStealthGuardedStatic('/favicon.svg', 'favicon.svg');
    registerStealthGuardedStatic('/apple-touch-icon.png', 'apple-touch-icon.png');
    registerStealthGuardedStatic('/pwa-192x192.png', 'pwa-192x192.png');
    registerStealthGuardedStatic('/pwa-512x512.png', 'pwa-512x512.png');

    fastify.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/socket.io/')) {
        return reply.code(404).send({ ok: false, error: 'Not Found' });
      }
      return sendIndexHtml(req, reply);
    });
  }

  let actualPort = env.port;
  let actualBaseUrl = '';

  return {
    env,
    fastify,
    io,
    roomManager,
    userRepo,
    gameRecordRepo,
    shareLinkRepo,
    wordPairRepo,
    turtleSoupRepo,
    bluffQuestionRepo,
    truthOrDareRepo,
    tabooCardRepo,
    codenamesWordRepo,
    fakeArtistWordRepo,
    siteSettingsRepo,
    aiService,
    get port() {
      return actualPort;
    },
    get baseUrl() {
      return actualBaseUrl;
    },
    async start() {
      await fastify.listen({ host: env.host, port: env.port });
      const addr = fastify.server.address();
      if (addr && typeof addr === 'object') {
        actualPort = addr.port;
      }
      const displayHost = env.host === '0.0.0.0' ? '127.0.0.1' : env.host;
      actualBaseUrl = `http://${displayHost}:${actualPort}`;
    },
    async close() {
      for (const timer of roomTimers.values()) {
        clearTimeout(timer);
      }
      roomTimers.clear();
      roomManager.dispose();
      await io.close();
      await fastify.close();
      database.close();
    }
  };
}
