import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import type {
  ClientToServerEvents,
  GameId,
  ServerToClientEvents
} from '@xigames/shared';
import {
  GAME_REGISTRY,
  getGameWithSchema,
  isValidGameId,
  type BluffConfig,
  type TruthOrDareChoice,
  type TruthOrDareServerState,
  type TurtleSoupConfig,
  type TurtleSoupServerState,
  type UndercoverConfig
} from '@xigames/games';
import { AiService } from './ai/aiService.js';
import { ADMIN_COOKIE_NAME, AdminAuthService } from './auth/adminAuth.js';
import { loadServerEnv, type ServerEnv, type TrustProxyConfig } from './config/env.js';
import { BluffQuestionRepo } from './db/bluffQuestionRepo.js';
import { AppDatabase } from './db/database.js';
import { seedBluffQuestions } from './db/seedBluffQuestions.js';
import { seedTruthOrDarePrompts } from './db/seedTruthOrDare.js';
import { seedTurtleSoups } from './db/seedTurtleSoups.js';
import { seedUndercoverWords } from './db/seedUndercoverWords.js';
import { TruthOrDareRepo } from './db/truthOrDareRepo.js';
import { TurtleSoupRepo } from './db/turtleSoupRepo.js';
import { WordPairRepo } from './db/wordPairRepo.js';
import { RoomManager, type RoomRecord } from './rooms/RoomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST_DIR = path.resolve(__dirname, '../../web/dist');

const MAX_SOCKETS_PER_IP = 60;
const SOCKET_EVENT_WINDOW_MS = 5000;
const MAX_SOCKET_EVENTS_PER_WINDOW = 40;
const INVITE_RATE_WINDOW_MS = 60_000;
const MAX_INVITE_CHECKS_PER_WINDOW = 120;
const MAX_INVITE_RATE_ENTRIES = 10_000;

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

function resolveSocketClientIp(
  remoteAddress: string | undefined,
  forwardedForHeader: string | string[] | undefined,
  trustProxy: TrustProxyConfig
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

  const trustedSet = new Set((Array.isArray(trustProxy) ? trustProxy : [trustProxy]).map(normalizeIp));
  if (!trustedSet.has(remoteIp)) {
    return remoteIp;
  }
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const candidate = chain[i]!;
    if (!trustedSet.has(candidate)) {
      return candidate;
    }
  }
  return chain[0] ?? remoteIp;
}

const loginBodySchema = z.object({
  username: z.string().trim().min(1, '请输入账号').max(64, '账号长度超出限制'),
  password: z.string().min(1, '请输入密码').max(256, '密码长度超出限制')
});

const createRoomBodySchema = z.object({
  title: z.string().trim().max(32).optional(),
  gameId: z.string().refine(isValidGameId, '不支持的游戏类型'),
  config: z.record(z.unknown()).optional()
});

export interface AppInstance {
  env: ServerEnv;
  fastify: FastifyInstance;
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  wordPairRepo: WordPairRepo;
  turtleSoupRepo: TurtleSoupRepo;
  bluffQuestionRepo: BluffQuestionRepo;
  truthOrDareRepo: TruthOrDareRepo;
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
}): Promise<AppInstance> {
  const env = loadServerEnv(options?.envOverrides);
  const database = new AppDatabase(env.databasePath);
  seedUndercoverWords(database);
  seedTurtleSoups(database);
  seedBluffQuestions(database);
  seedTruthOrDarePrompts(database);
  const wordPairRepo = new WordPairRepo(database);
  const turtleSoupRepo = new TurtleSoupRepo(database);
  const bluffQuestionRepo = new BluffQuestionRepo(database);
  const truthOrDareRepo = new TruthOrDareRepo(database);
  const aiService = new AiService(
    env,
    {
      wordPairs: wordPairRepo,
      turtleSoups: turtleSoupRepo,
      bluffQuestions: bluffQuestionRepo,
      truthOrDarePrompts: truthOrDareRepo
    },
    {
      fetcher: options?.aiFetcher,
      timeoutMs: options?.aiTimeoutMs
    }
  );

  const auth = new AdminAuthService(env);
  const roomManager = new RoomManager({
    onRoomDeleted: (roomId) => aiService.clearRoomQuota(roomId)
  });
  const launchingRooms = new Set<string>();
  const aiBusyRooms = new Set<string>();
  const socketConnectionsByIp = new Map<string, number>();
  const inviteAttempts = new Map<string, number[]>();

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

  const fastify = Fastify({
    logger: options?.logger ?? false,
    trustProxy: toFastifyTrustProxy(env.trustProxy),
    bodyLimit: 256 * 1024
  });

  fastify.addHook('onSend', async (_req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    if (env.nodeEnv === 'production') {
      reply.header(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
      );
    }
    return payload;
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

  function broadcastRoomSnapshots(room: RoomRecord): void {
    for (const player of room.players) {
      if (!player.socketId) continue;
      const targetSocket = io.sockets.sockets.get(player.socketId);
      if (!targetSocket) continue;
      targetSocket.emit('room:snapshot', roomManager.buildSnapshotForPlayer(room, player.id));
    }
  }

  function broadcastToast(
    room: RoomRecord,
    toast?: { level: 'info' | 'warn' | 'error' | 'success'; message: string }
  ): void {
    if (!toast) return;
    io.to(room.roomId).emit('room:toast', toast);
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

  fastify.get('/api/games', async () => {
    const games = (Object.keys(GAME_REGISTRY) as GameId[]).map((id) => getGameWithSchema(id));
    return { games };
  });

  fastify.get('/api/admin/me', async (req) => {
    const verified = auth.verifyRequest(req);
    return {
      authenticated: verified.valid,
      username: verified.username ?? null
    };
  });

  fastify.post('/api/admin/login', async (req, reply) => {
    const ip = req.ip || 'unknown';
    const rate = auth.checkRateLimit(ip);
    if (!rate.allowed) {
      auditLog('warn', 'admin_login_rate_limited', { ip, retryAfterSec: rate.retryAfterSec ?? 60 });
      return reply.code(429).send({
        ok: false,
        error: `登录尝试过于频繁，请 ${rate.retryAfterSec ?? 60} 秒后再试`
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
    if (!auth.verifyCredentials(username, password)) {
      auth.recordFailure(ip);
      auditLog('warn', 'admin_login_failed', { ip, username: username.slice(0, 32) });
      return reply.code(401).send({
        ok: false,
        error: '账号或密码错误'
      });
    }

    auth.clearFailures(ip);
    const token = auth.issueSessionToken(env.adminUsername);
    reply.setCookie(ADMIN_COOKIE_NAME, token, {
      ...auth.getCookieOptions(),
      maxAge: 7 * 24 * 60 * 60
    });
    auditLog('info', 'admin_login_success', { ip, username: env.adminUsername });

    return {
      ok: true,
      username: env.adminUsername
    };
  });

  fastify.post('/api/admin/logout', async (req, reply) => {
    auth.revokeSessionToken(req.cookies[ADMIN_COOKIE_NAME]);
    reply.clearCookie(ADMIN_COOKIE_NAME, auth.getCookieOptions());
    auditLog('info', 'admin_logout', { ip: req.ip || 'unknown' });
    return { ok: true };
  });

  fastify.get('/api/admin/rooms', async (req, reply) => {
    const verified = auth.verifyRequest(req);
    if (!verified.valid) {
      return reply.code(401).send({ ok: false, error: '请先登录' });
    }
    return {
      ok: true,
      rooms: roomManager.listAdminRooms()
    };
  });

  fastify.get('/api/admin/stats', async (req, reply) => {
    const verified = auth.verifyRequest(req);
    if (!verified.valid) {
      return reply.code(401).send({ ok: false, error: '请先登录' });
    }
    return {
      ok: true,
      ai: aiService.getStatus(),
      wordPairs: wordPairRepo.getStats(),
      turtleSoups: turtleSoupRepo.getStats(),
      bluffQuestions: bluffQuestionRepo.getStats(),
      truthOrDarePrompts: truthOrDareRepo.getStats()
    };
  });

  fastify.post('/api/admin/rooms', async (req, reply) => {
    const verified = auth.verifyRequest(req);
    if (!verified.valid) {
      return reply.code(401).send({ ok: false, error: '请先登录' });
    }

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
      config: parsed.data.config
    });

    if (!created.ok) {
      return reply.code(400).send(created);
    }

    const origin =
      env.publicOrigin || `${req.protocol}://${req.headers.host ?? `localhost:${env.port}`}`;

    auditLog('info', 'admin_room_created', {
      ip: req.ip || 'unknown',
      roomId: created.room.roomId,
      gameId: created.room.gameId
    });

    return reply.code(201).send({
      ok: true,
      room: {
        roomId: created.room.roomId,
        title: created.room.title,
        gameId: created.room.gameId,
        inviteCode: created.room.inviteCode,
        inviteUrl: `${origin}/j/${created.room.inviteCode}`
      }
    });
  });

  fastify.delete('/api/admin/rooms/:roomId', async (req, reply) => {
    const verified = auth.verifyRequest(req);
    if (!verified.valid) {
      return reply.code(401).send({ ok: false, error: '请先登录' });
    }
    const { roomId } = req.params as { roomId: string };
    const closed = roomManager.closeRoomByAdmin(roomId);
    if (!closed) {
      return reply.code(404).send({ ok: false, error: '房间不存在' });
    }

    auditLog('info', 'admin_room_closed', { ip: req.ip || 'unknown', roomId });

    io.to(roomId).emit('room:closed', { reason: '房主已解散该房间' });
    for (const sid of closed.socketIds) {
      const s = io.sockets.sockets.get(sid);
      s?.leave(roomId);
    }

    return { ok: true };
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
    return roomManager.checkInvite(code);
  });

  // -------------------- Socket.IO --------------------

  io.on('connection', (socket) => {
    const clientIp = resolveSocketClientIp(
      socket.handshake.address,
      socket.handshake.headers['x-forwarded-for'],
      env.trustProxy
    );
    const activeCount = socketConnectionsByIp.get(clientIp) ?? 0;
    if (activeCount >= MAX_SOCKETS_PER_IP) {
      socket.disconnect(true);
      return;
    }
    socketConnectionsByIp.set(clientIp, activeCount + 1);

    const rawCookieHeader = socket.handshake.headers.cookie;
    const hasValidAdminSession = () => auth.verifyCookieHeader(rawCookieHeader).valid;
    let eventTimestamps: number[] = [];

    function consumeSocketEventQuota(now = Date.now()): boolean {
      eventTimestamps = eventTimestamps.filter((ts) => now - ts < SOCKET_EVENT_WINDOW_MS);
      if (eventTimestamps.length >= MAX_SOCKET_EVENTS_PER_WINDOW) {
        return false;
      }
      eventTimestamps.push(now);
      return true;
    }

    function rejectIfRateLimited(
      ack?: (res: { ok: false; error: string; code?: string }) => void
    ): boolean {
      if (consumeSocketEventQuota()) {
        return false;
      }
      ack?.({ ok: false, error: '操作过于频繁，请稍后再试', code: 'RATE_LIMITED' });
      return true;
    }

    socket.on('room:join', (payload, ack) => {
      if (rejectIfRateLimited(ack)) return;
      const joined = roomManager.joinRoom({
        payload: payload ?? {},
        socketId: socket.id,
        isAdminSession: hasValidAdminSession()
      });

      if (!joined.ok) {
        ack?.({ ok: false, error: joined.error, code: joined.code });
        return;
      }

      if (joined.replacedSocketId) {
        const oldSocket = io.sockets.sockets.get(joined.replacedSocketId);
        oldSocket?.leave(joined.room.roomId);
      }

      socket.join(joined.room.roomId);
      ack?.({ ok: true, data: joined.result });
      broadcastRoomSnapshots(joined.room);
    });

    socket.on('room:update-profile', (payload, ack) => {
      if (rejectIfRateLimited(ack)) return;
      const res = roomManager.updateProfile(socket.id, payload?.name ?? '', payload?.avatar ?? '');
      if (!res.ok) {
        ack?.({ ok: false, error: res.error, code: res.code });
        return;
      }
      ack?.({ ok: true, data: undefined });
      broadcastRoomSnapshots(res.room);
    });

    socket.on('room:toggle-ready', (payload, ack) => {
      if (rejectIfRateLimited(ack)) return;
      const res = roomManager.toggleReady(socket.id, Boolean(payload?.ready));
      if (!res.ok) {
        ack?.({ ok: false, error: res.error, code: res.code });
        return;
      }
      ack?.({ ok: true, data: undefined });
      broadcastRoomSnapshots(res.room);
    });

    socket.on('room:update-config', (payload, ack) => {
      if (rejectIfRateLimited(ack)) return;
      const res = roomManager.updateConfig(socket.id, payload?.config ?? {}, hasValidAdminSession());
      if (!res.ok) {
        ack?.({ ok: false, error: res.error, code: res.code });
        return;
      }
      ack?.({ ok: true, data: undefined });
      broadcastRoomSnapshots(res.room);
    });

    socket.on('room:switch-game', (payload, ack) => {
      if (rejectIfRateLimited(ack)) return;
      const res = roomManager.switchGame(
        socket.id,
        payload?.gameId,
        payload?.config,
        hasValidAdminSession()
      );
      if (!res.ok) {
        ack?.({ ok: false, error: res.error, code: res.code });
        return;
      }
      ack?.({ ok: true, data: undefined });
      broadcastRoomSnapshots(res.room);
      broadcastToast(res.room, res.toast);
    });

    socket.on('room:toggle-lock', (payload, ack) => {
      if (rejectIfRateLimited(ack)) return;
      const res = roomManager.toggleLock(
        socket.id,
        Boolean(payload?.locked),
        hasValidAdminSession()
      );
      if (!res.ok) {
        ack?.({ ok: false, error: res.error, code: res.code });
        return;
      }
      ack?.({ ok: true, data: undefined });
      broadcastRoomSnapshots(res.room);
      broadcastToast(res.room, res.toast);
    });

    socket.on('room:reset-invite', (ack) => {
      if (rejectIfRateLimited(ack)) return;
      const res = roomManager.resetInvite(socket.id, hasValidAdminSession());
      if (!res.ok) {
        ack?.({ ok: false, error: res.error, code: res.code });
        return;
      }
      ack?.({ ok: true, data: { inviteCode: res.inviteCode } });
      broadcastRoomSnapshots(res.room);
    });

    socket.on('room:kick', (payload, ack) => {
      if (rejectIfRateLimited(ack)) return;
      const res = roomManager.kickPlayer(
        socket.id,
        payload?.targetPlayerId ?? '',
        hasValidAdminSession()
      );
      if (!res.ok) {
        ack?.({ ok: false, error: res.error, code: res.code });
        return;
      }
      if (res.kickedSocketId) {
        const kickedSocket = io.sockets.sockets.get(res.kickedSocketId);
        if (kickedSocket) {
          kickedSocket.emit('room:kicked', { reason: '你已被房主移出房间' });
          kickedSocket.leave(res.room.roomId);
        }
      }
      ack?.({ ok: true, data: undefined });
      broadcastRoomSnapshots(res.room);
      broadcastToast(res.room, res.toast);
    });

    async function handleLaunchGame(
      socketId: string,
      isRestart: boolean,
      ack?: (res: { ok: true; data: void } | { ok: false; error: string; code?: string }) => void
    ) {
      const adminOk = hasValidAdminSession();
      const check = roomManager.validateAdminCanStart(socketId, adminOk);
      if (!check.ok) {
        ack?.({ ok: false, error: check.error, code: check.code });
        return;
      }

      const roomId = check.room.roomId;
      if (launchingRooms.has(roomId)) {
        ack?.({ ok: false, error: '正在发牌出词中，请勿重复点击', code: 'LAUNCH_IN_PROGRESS' });
        return;
      }

      launchingRooms.add(roomId);
      try {
        let seed: unknown;
        if (check.room.gameId === 'undercover') {
          const cfg = check.room.gameConfig as Partial<UndercoverConfig>;
          seed = await aiService.resolveUndercoverWordPair({
            roomId,
            wordSource: cfg.wordSource === 'builtin' ? 'builtin' : 'ai',
            theme: typeof cfg.theme === 'string' ? cfg.theme : '',
            excludeWords: check.room.usedWordTerms,
            excludeKeys: check.room.usedWordPairKeys
          });
        } else if (check.room.gameId === 'turtle-soup') {
          const cfg = check.room.gameConfig as Partial<TurtleSoupConfig>;
          seed = await aiService.resolveTurtleSoup({
            roomId,
            source: cfg.source === 'builtin' ? 'builtin' : 'ai',
            genre:
              cfg.genre === 'urban' || cfg.genre === 'thriller' || cfg.genre === 'comedy'
                ? cfg.genre
                : 'classic',
            excludeTitles: check.room.usedTurtleSoupTitles
          });
        } else if (check.room.gameId === 'bluff') {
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
        }

        const res = isRestart
          ? roomManager.restartGame(socketId, seed, hasValidAdminSession())
          : roomManager.startGame(socketId, seed, hasValidAdminSession());

        if (!res.ok) {
          ack?.({ ok: false, error: res.error, code: res.code });
          return;
        }
        ack?.({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
      } finally {
        launchingRooms.delete(roomId);
      }
    }

    socket.on('room:start', (ack) => {
      if (rejectIfRateLimited(ack)) return;
      void handleLaunchGame(socket.id, false, ack);
    });

    socket.on('room:restart', (ack) => {
      if (rejectIfRateLimited(ack)) return;
      void handleLaunchGame(socket.id, true, ack);
    });

    socket.on('room:return-lobby', (ack) => {
      if (rejectIfRateLimited(ack)) return;
      const res = roomManager.returnToLobby(socket.id, hasValidAdminSession());
      if (!res.ok) {
        ack?.({ ok: false, error: res.error, code: res.code });
        return;
      }
      ack?.({ ok: true, data: undefined });
      broadcastRoomSnapshots(res.room);
      broadcastToast(res.room, res.toast);
    });

    async function handleTurtleSoupAsyncAction(
      socketId: string,
      actionType: 'ask-question' | 'submit-guess',
      payload: unknown,
      ack?: (res: { ok: true; data: void } | { ok: false; error: string; code?: string }) => void
    ) {
      const ctx = roomManager.getGameActionContext(socketId);
      if (!ctx.ok) {
        ack?.({ ok: false, error: ctx.error, code: ctx.code });
        return;
      }

      const { room, player } = ctx;
      const soupState = room.gameState as TurtleSoupServerState;
      if (soupState.stage !== 'investigating') {
        ack?.({ ok: false, error: '当前海龟汤已揭晓，无法继续提问', code: 'GAME_ENDED' });
        return;
      }

      if (aiBusyRooms.has(room.roomId)) {
        ack?.({ ok: false, error: 'AI 裁判正在判定上一条，请稍候', code: 'AI_BUSY' });
        return;
      }

      if (actionType === 'ask-question') {
        const question =
          payload && typeof payload === 'object'
            ? String((payload as { question?: unknown }).question ?? '').trim()
            : '';
        if (!question) {
          ack?.({ ok: false, error: '请输入要向 AI 裁判提问的问题', code: 'EMPTY_QUESTION' });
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
              io.to(room.roomId).emit('game:stream', {
                streamId,
                gameId: 'turtle-soup',
                status: 'delta',
                label,
                text: replySoFar
              });
            }
          });

          io.to(room.roomId).emit('game:stream', {
            streamId,
            gameId: 'turtle-soup',
            status: 'done',
            label,
            text: judged.reply
          });

          const applied = roomManager.applyInternalGameAction(room.roomId, player.id, {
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
          });

          if (!applied.ok) {
            ack?.({ ok: false, error: applied.error, code: applied.code });
            return;
          }
          ack?.({ ok: true, data: undefined });
          broadcastRoomSnapshots(applied.room);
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
        ack?.({ ok: false, error: '请输入你的汤底推理', code: 'EMPTY_GUESS' });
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

        const applied = roomManager.applyInternalGameAction(room.roomId, player.id, {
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
        });

        if (!applied.ok) {
          ack?.({ ok: false, error: applied.error, code: applied.code });
          return;
        }
        ack?.({ ok: true, data: undefined });
        broadcastRoomSnapshots(applied.room);
        broadcastToast(applied.room, applied.toast);
      } finally {
        aiBusyRooms.delete(room.roomId);
      }
    }

    async function handleTruthOrDareAsyncAction(
      socketId: string,
      actionType: 'pick-choice' | 'reroll-prompt',
      payload: unknown,
      ack?: (res: { ok: true; data: void } | { ok: false; error: string; code?: string }) => void
    ) {
      const ctx = roomManager.getGameActionContext(socketId);
      if (!ctx.ok) {
        ack?.({ ok: false, error: ctx.error, code: ctx.code });
        return;
      }

      const { room, player } = ctx;
      const todState = room.gameState as TruthOrDareServerState;

      if (!player.isAdmin && player.id !== todState.selectedPlayerId) {
        ack?.({ ok: false, error: '只有被选中玩家或房主可以操作本轮', code: 'FORBIDDEN' });
        return;
      }

      if (actionType === 'pick-choice' && todState.stage !== 'choosing') {
        ack?.({ ok: false, error: '当前不在选择真心话或大冒险阶段', code: 'INVALID_STAGE' });
        return;
      }

      if (actionType === 'reroll-prompt' && (todState.stage !== 'prompt' || !todState.currentChoice)) {
        ack?.({ ok: false, error: '当前没有可更换的题目', code: 'INVALID_STAGE' });
        return;
      }

      if (aiBusyRooms.has(room.roomId)) {
        ack?.({ ok: false, error: '正在为你定制题目，请稍候', code: 'AI_BUSY' });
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

        room.usedTruthOrDarePrompts.add(resolved.text);

        const applied = roomManager.applyInternalGameAction(room.roomId, player.id, {
          type: 'set-prompt',
          payload: {
            choice: resolved.choice,
            text: resolved.text,
            relation: resolved.relation,
            intensity: resolved.intensity,
            origin: resolved.origin,
            isReroll: actionType === 'reroll-prompt'
          }
        });

        if (!applied.ok) {
          ack?.({ ok: false, error: applied.error, code: applied.code });
          return;
        }
        ack?.({ ok: true, data: undefined });
        broadcastRoomSnapshots(applied.room);
        broadcastToast(applied.room, applied.toast);
      } finally {
        aiBusyRooms.delete(room.roomId);
      }
    }

    socket.on('game:action', (payload, ack) => {
      if (rejectIfRateLimited(ack)) return;
      const actionType = String(payload?.type ?? '');
      const ctxCheck = roomManager.getSocketBinding(socket.id);
      if (
        (ctxCheck?.room.gameId === 'turtle-soup' &&
          (actionType === 'record-qa' || actionType === 'record-guess')) ||
        (ctxCheck?.room.gameId === 'truth-or-dare' && actionType === 'set-prompt')
      ) {
        ack?.({ ok: false, error: '不允许执行该内部操作', code: 'FORBIDDEN_ACTION' });
        return;
      }

      if (
        ctxCheck?.room.gameId === 'turtle-soup' &&
        (actionType === 'ask-question' || actionType === 'submit-guess')
      ) {
        void handleTurtleSoupAsyncAction(socket.id, actionType, payload?.payload, ack);
        return;
      }

      if (
        ctxCheck?.room.gameId === 'truth-or-dare' &&
        (actionType === 'pick-choice' || actionType === 'reroll-prompt')
      ) {
        void handleTruthOrDareAsyncAction(socket.id, actionType, payload?.payload, ack);
        return;
      }

      const res = roomManager.handleGameAction(
        socket.id,
        {
          type: actionType,
          payload: payload?.payload
        },
        hasValidAdminSession()
      );
      if (!res.ok) {
        ack?.({ ok: false, error: res.error, code: res.code });
        return;
      }
      ack?.({ ok: true, data: undefined });
      broadcastRoomSnapshots(res.room);
      broadcastToast(res.room, res.toast);
    });

    socket.on('disconnect', () => {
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

  if (existsSync(WEB_DIST_DIR)) {
    await fastify.register(fastifyStatic, {
      root: WEB_DIST_DIR,
      prefix: '/'
    });

    fastify.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/socket.io/')) {
        return reply.code(404).send({ ok: false, error: 'Not Found' });
      }
      return reply.sendFile('index.html');
    });
  }

  let actualPort = env.port;
  let actualBaseUrl = '';

  return {
    env,
    fastify,
    io,
    roomManager,
    wordPairRepo,
    turtleSoupRepo,
    bluffQuestionRepo,
    truthOrDareRepo,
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
      roomManager.dispose();
      await io.close();
      await fastify.close();
      database.close();
    }
  };
}
