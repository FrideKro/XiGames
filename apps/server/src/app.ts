import { existsSync, readFileSync } from 'node:fs';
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
import type {
  ClientToServerEvents,
  GameId,
  PartyActionPayload,
  PublicSharePayload,
  RoomEntryPolicy,
  ServerToClientEvents
} from '@xigames/shared';
import {
  GAME_REGISTRY,
  getGameModule,
  getGameWithSchema,
  isValidGameId,
  normalizeFakeArtistGuess,
  canRerollTruth,
  resolveTruthOrDareRoundIntensity,
  type DuoSyncConfig,
  type FakeArtistConfig,
  type FakeArtistServerState,
  type MinorityNightConfig,
  type MostLikelyConfig,
  type OneNightWerewolfServerState,
  type SecretMissionsConfig,
  type TabooHeadConfig,
  type TabooHeadServerState,
  type TallTalesConfig,
  type TruthOrDareChoice,
  type TruthOrDareServerState,
  type WavelengthConfig,
  resolveWavelengthRounds,
  type UndercoverConfig,
  type UndercoverServerState,
  type WhoSaidItConfig
} from '@xigames/games';
import { AiService, AiServiceError, type WordBankKey } from './ai/aiService.js';
import {
  ADMIN_COOKIE_NAME,
  AdminAuthService,
  PWA_INSTALL_TOKEN_TTL_MS,
  type SessionVerifyResult
} from './auth/adminAuth.js';
import { loadServerEnv, type ServerEnv } from './config/env.js';
import {
  AiConfigRepo,
  AiConfigValidationError,
  ENV_CHANNEL_ID,
  ENV_MODEL_ID
} from './db/aiConfigRepo.js';
import { FakeArtistWordRepo } from './db/fakeArtistWordRepo.js';
import { AppDatabase } from './db/database.js';
import {
  GameRecordRepo,
  isValidStatsPeriod,
  type SaveGameRecordInput
} from './db/gameRecordRepo.js';
import { ShareLinkRepo } from './db/shareLinkRepo.js';
import { PartySessionRepo } from './db/partySessionRepo.js';
import { seedFakeArtistWords } from './db/seedFakeArtistWords.js';
import { seedTabooCards } from './db/seedTabooCards.js';
import { seedTruthOrDarePrompts } from './db/seedTruthOrDare.js';
import { seedUndercoverWords } from './db/seedUndercoverWords.js';
import { SiteSettingsRepo } from './db/siteSettingsRepo.js';
import { TabooCardRepo } from './db/tabooCardRepo.js';
import { TruthOrDareRepo } from './db/truthOrDareRepo.js';
import { toPublicUser, UserRepo } from './db/userRepo.js';
import { WordPairRepo } from './db/wordPairRepo.js';
import {
  addToBoundedSet,
  isInternalOnlyAction,
  RoomManager,
  type RoomRecord
} from './rooms/RoomManager.js';
import { RoomTimerScheduler } from './rooms/RoomTimerScheduler.js';
import {
  appendVaryHeader,
  buildStealthIndexHtml,
  createTrustedProxyMatcher,
  HOST_HEADER_RE,
  INVITE_RATE_WINDOW_MS,
  isAllowedOrigin,
  isCompressibleContentType,
  MAX_INVITE_CHECKS_PER_WINDOW,
  MAX_INVITE_RATE_ENTRIES,
  MAX_SHARE_FAILURES,
  MAX_SHARE_RATE_ENTRIES,
  MAX_SHARE_REQ_PER_WINDOW,
  MAX_SOCKET_EVENTS_PER_WINDOW,
  MAX_SOCKETS_PER_IP,
  MIN_COMPRESS_BYTES,
  resolveSocketClientIp,
  runSafeSocketHandler,
  SHARE_FAIL_LOCK_MS,
  SHARE_FAIL_WINDOW_MS,
  SHARE_RATE_WINDOW_MS,
  SOCKET_EVENT_WINDOW_MS,
  toFastifyTrustProxy,
  type SafeAck
} from './http/security.js';
import {
  adminUpdateUserBodySchema,
  createRoomBodySchema,
  createAiChannelBodySchema,
  createAiModelBodySchema,
  createShareBodySchema,
  createUserBodySchema,
  expandWordBankBodySchema,
  gameActionSocketSchema,
  joinRoomSocketSchema,
  joinScreenSocketSchema,
  kickSocketSchema,
  loginBodySchema,
  partyActionSocketSchema,
  reorderAiModelsBodySchema,
  switchGameSocketSchema,
  toggleLockSocketSchema,
  updateAiChannelBodySchema,
  updateAiModelBodySchema,
  updateAiPolicyBodySchema,
  toggleReadySocketSchema,
  updateConfigSocketSchema,
  updateEntryPolicySocketSchema,
  updatePasswordSocketSchema,
  updateProfileSocketSchema,
  updateSelfProfileBodySchema,
  updateSiteSettingsBodySchema,
  verifyInviteBodySchema
} from './http/schemas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST_DIR = path.resolve(__dirname, '../../web/dist');
const brotliCompressAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

export interface AppInstance {
  env: ServerEnv;
  fastify: FastifyInstance;
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  userRepo: UserRepo;
  gameRecordRepo: GameRecordRepo;
  partySessionRepo: PartySessionRepo;
  shareLinkRepo: ShareLinkRepo;
  wordPairRepo: WordPairRepo;
  truthOrDareRepo: TruthOrDareRepo;
  tabooCardRepo: TabooCardRepo;
  fakeArtistWordRepo: FakeArtistWordRepo;
  siteSettingsRepo: SiteSettingsRepo;
  aiConfigRepo: AiConfigRepo;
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
  seedTruthOrDarePrompts(database);
  seedTabooCards(database);
  seedFakeArtistWords(database);
  const wordPairRepo = new WordPairRepo(database);
  const truthOrDareRepo = new TruthOrDareRepo(database);
  const tabooCardRepo = new TabooCardRepo(database);
  const fakeArtistWordRepo = new FakeArtistWordRepo(database);
  const siteSettingsRepo = new SiteSettingsRepo(database);
  const aiConfigRepo = new AiConfigRepo(database);
  const userRepo = new UserRepo(database);
  const gameRecordRepo = new GameRecordRepo(database);
  const partySessionRepo = new PartySessionRepo(database);
  const shareLinkRepo = new ShareLinkRepo(database);
  userRepo.ensureRootAdmin(env.adminUsername, env.adminPassword);

  const aiService = new AiService(
    env,
    {
      aiConfig: aiConfigRepo,
      wordPairs: wordPairRepo,
      truthOrDarePrompts: truthOrDareRepo,
      tabooCards: tabooCardRepo,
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
  let timerScheduler: RoomTimerScheduler | null = null;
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
      const host = req.headers.host;
      callback(null, isAllowedOrigin(origin, env, host));
    }
  });

  // 按对局 ID 保留结算时的快照。重开、解散后重试也不能读取新局的席位或时间
  const pendingRecords = new Map<
    string,
    {
      input: SaveGameRecordInput;
      timer: NodeJS.Timeout;
    }
  >();
  const retryDelays = [1_000, 5_000, 30_000];
  function saveMatch(input: SaveGameRecordInput, attempt = 0): void {
    const pending = pendingRecords.get(input.id);
    if (pending) {
      clearTimeout(pending.timer);
      pendingRecords.delete(input.id);
    }
    try {
      gameRecordRepo.saveRecord(input);
      const room = roomManager.getRoom(input.roomId);
      if (room?.currentMatchId === input.id) room.currentMatchRecorded = true;
    } catch (err) {
      const delay = retryDelays[attempt];
      console.error('[XiGames] 保存对局记录失败', input.id, err);
      if (delay !== undefined) {
        const timer = setTimeout(() => saveMatch(input, attempt + 1), delay);
        timer.unref();
        pendingRecords.set(input.id, { input, timer });
      } else {
        io.to(input.roomId).emit('room:toast', {
          level: 'warn',
          message: '战报保存失败，请稍后检查对局记录'
        });
      }
    }
  }

  function persistRoomMatchRecord(room: RoomRecord): void {
    if (!room.gameState || !room.currentMatchId || room.currentMatchRecorded) {
      return;
    }
    const pending = pendingRecords.get(room.currentMatchId);
    if (pending) {
      saveMatch(pending.input);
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
    const stateEndedAt =
      room.gameId === 'taboo-head' ? (room.gameState as TabooHeadServerState).endedAt : null;
    const endedAt = stateEndedAt ?? Date.now();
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
    saveMatch({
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
      partySessionId: room.currentMatchPartySessionId,
      partyStepId: room.currentMatchPartyStepId,
      matchId: room.currentMatchId,
      draft,
      playersMeta
    });
  }

  function clearRoomTimer(roomId: string): void {
    timerScheduler?.clearRoomTimer(roomId);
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
    getAvatarVersions: (ids) => userRepo.getAvatarVersionsByIds(ids),
    onBeforeRoomReset: (room) => {
      if (room.gameId === 'taboo-head' && room.phase === 'playing' && room.gameState) {
        const state = room.gameState as TabooHeadServerState;
        if (state.stage === 'playing' && state.endsAt !== null && Date.now() >= state.endsAt) {
          roomManager.applyInternalGameAction(
            room.roomId,
            state.playerOrder[0]!,
            { type: 'timeout-taboo', payload: { expectedEndsAt: state.endsAt } },
            { expectedEpoch: room.sessionEpoch }
          );
        }
      }
      clearRoomTimer(room.roomId);
      persistRoomMatchRecord(room);
    },
    onRoomDeleted: (roomId, socketIds, room) => {
      if (room?.partySession?.sessionId) {
        partySessionRepo.markSessionEnded(room.partySession.sessionId, Date.now());
      }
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

  function emitSnapshotToPlayer(room: RoomRecord, playerId: string): void {
    const player = room.players.find((p) => p.id === playerId);
    if (!player?.socketId) return;
    const targetSocket = io.sockets.sockets.get(player.socketId);
    if (!targetSocket) return;
    const session = socketSessionCheckers.get(player.socketId)?.();
    const isAdminSessionValid = Boolean(
      session?.valid && session.userId && session.userId === room.ownerUserId
    );
    targetSocket.emit(
      'room:snapshot',
      roomManager.buildSnapshotForPlayer(room, player.id, { isAdminSessionValid })
    );
  }

  function broadcastRoomSnapshots(room: RoomRecord): void {
    for (const player of room.players) {
      emitSnapshotToPlayer(room, player.id);
    }
    if (room.screenSockets.size > 0) {
      const screenSnapshot = roomManager.buildSnapshotForScreen(room);
      for (const screenSocketId of room.screenSockets) {
        const screenSocket = io.sockets.sockets.get(screenSocketId);
        if (screenSocket) {
          screenSocket.emit('room:snapshot', screenSnapshot);
        }
      }
    }
  }

  function kickSocketsForUser(targetUserId: string, reason: string): void {
    for (const summary of roomManager.listAdminRooms()) {
      const room = roomManager.getRoom(summary.roomId);
      if (!room) continue;
      const targets = room.players.filter((p) => p.userId === targetUserId && p.socketId);
      if (targets.length === 0) continue;
      let changed = false;
      for (const p of targets) {
        const sid = p.socketId!;
        const sock = io.sockets.sockets.get(sid);
        if (sock) {
          sock.emit('room:kicked', { reason });
          sock.leave(room.roomId);
          sock.disconnect(true);
        }
        p.socketId = null;
        p.online = false;
        changed = true;
      }
      if (changed) {
        broadcastRoomSnapshots(room);
      }
    }
  }

  function broadcastToast(
    room: RoomRecord,
    toast?: { level: 'info' | 'warn' | 'error' | 'success'; message: string }
  ): void {
    if (!toast) return;
    io.to(room.roomId).emit('room:toast', toast);
  }

  timerScheduler = new RoomTimerScheduler({
    roomManager,
    broadcastRoomSnapshots,
    broadcastToast,
    persistRoomMatchRecord
  });

  function syncRoomTimer(room: RoomRecord): void {
    timerScheduler?.syncRoomTimer(room);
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

  fastify.get('/api/auth/pwa-install-token', async (req, reply) => {
    if (!requireAuthenticated(req, reply)) return;
    return {
      ok: true,
      token: auth.issuePwaInstallToken(PWA_INSTALL_TOKEN_TTL_MS),
      expiresInMs: PWA_INSTALL_TOKEN_TTL_MS
    };
  });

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
    if (current.valid && current.userId) {
      for (const summary of roomManager.listAdminRooms()) {
        const room = roomManager.getRoom(summary.roomId);
        if (
          room &&
          room.ownerUserId === current.userId &&
          room.players.some((p) => p.isAdmin && p.online)
        ) {
          broadcastRoomSnapshots(room);
        }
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
    if (updated.user.status === 'disabled') {
      kickSocketsForUser(userId, '账号已被管理员禁用');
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
    kickSocketsForUser(userId, '账号已被管理员删除');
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
      truthOrDarePrompts: truthOrDareRepo.getStats(),
      tabooCards: tabooCardRepo.getStats(),
      fakeArtistWords: fakeArtistWordRepo.getStats()
    };
  });

  fastify.get('/api/admin/ai/config', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    return {
      ok: true,
      config: aiService.getAdminConfigView()
    };
  });

  fastify.patch('/api/admin/ai/policy', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    const parsed = updateAiPolicyBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'AI 策略参数无效'
      });
    }
    aiConfigRepo.updatePolicy(parsed.data);
    const config = aiService.reloadConfig();
    auditLog('info', 'admin_ai_policy_updated', {
      ip: req.ip || 'unknown',
      sortMode: config.policy.sortMode,
      timeoutMs: config.policy.timeoutMs
    });
    return { ok: true, config };
  });

  fastify.post('/api/admin/ai/channels', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    const parsed = createAiChannelBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '渠道参数无效'
      });
    }
    try {
      const channel = aiConfigRepo.createChannel(parsed.data);
      const config = aiService.reloadConfig();
      auditLog('info', 'admin_ai_channel_created', {
        ip: req.ip || 'unknown',
        channelId: channel.id,
        name: channel.name
      });
      return reply.code(201).send({ ok: true, channelId: channel.id, config });
    } catch (err) {
      if (err instanceof AiConfigValidationError) {
        return reply.code(400).send({ ok: false, error: err.message });
      }
      throw err;
    }
  });

  fastify.patch<{ Params: { channelId: string } }>(
    '/api/admin/ai/channels/:channelId',
    async (req, reply) => {
      if (!requireAdminRole(req, reply)) return;
      const parsed = updateAiChannelBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          ok: false,
          error: parsed.error.issues[0]?.message ?? '渠道参数无效'
        });
      }
      try {
        const updated = aiConfigRepo.updateChannel(req.params.channelId, parsed.data);
        if (!updated) {
          return reply.code(404).send({ ok: false, error: '渠道不存在' });
        }
        const config = aiService.reloadConfig();
        auditLog('info', 'admin_ai_channel_updated', {
          ip: req.ip || 'unknown',
          channelId: updated.id
        });
        return { ok: true, config };
      } catch (err) {
        if (err instanceof AiConfigValidationError) {
          return reply.code(400).send({ ok: false, error: err.message });
        }
        throw err;
      }
    }
  );

  fastify.delete<{ Params: { channelId: string } }>(
    '/api/admin/ai/channels/:channelId',
    async (req, reply) => {
      if (!requireAdminRole(req, reply)) return;
      try {
        const deleted = aiConfigRepo.deleteChannel(req.params.channelId);
        if (!deleted) {
          return reply.code(404).send({ ok: false, error: '渠道不存在' });
        }
        const config = aiService.reloadConfig();
        auditLog('info', 'admin_ai_channel_deleted', {
          ip: req.ip || 'unknown',
          channelId: req.params.channelId
        });
        return { ok: true, config };
      } catch (err) {
        if (err instanceof AiConfigValidationError) {
          return reply.code(400).send({ ok: false, error: err.message });
        }
        throw err;
      }
    }
  );

  fastify.post<{ Params: { channelId: string } }>(
    '/api/admin/ai/channels/:channelId/discover-models',
    async (req, reply) => {
      if (!requireAdminRole(req, reply)) return;
      if (
        req.params.channelId !== ENV_CHANNEL_ID &&
        !aiConfigRepo.getCustomChannel(req.params.channelId)
      ) {
        return reply.code(404).send({ ok: false, error: '渠道不存在' });
      }
      try {
        const models = await aiService.discoverChannelModels(req.params.channelId);
        return { ok: true, models };
      } catch (err) {
        if (err instanceof AiServiceError) {
          const statusCode = err.code === 'AI_NOT_CONFIGURED' ? 400 : 502;
          return reply.code(statusCode).send({ ok: false, error: err.message });
        }
        return reply.code(502).send({
          ok: false,
          error: err instanceof Error ? err.message : '拉取模型列表失败'
        });
      }
    }
  );

  fastify.post('/api/admin/ai/models', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    const parsed = createAiModelBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '模型参数无效'
      });
    }
    try {
      const model = aiConfigRepo.createModel(parsed.data);
      const config = aiService.reloadConfig();
      auditLog('info', 'admin_ai_model_created', {
        ip: req.ip || 'unknown',
        modelId: model.id,
        channelId: model.channelId,
        model: model.model
      });
      return reply.code(201).send({ ok: true, modelId: model.id, config });
    } catch (err) {
      if (err instanceof AiConfigValidationError) {
        return reply.code(400).send({ ok: false, error: err.message });
      }
      throw err;
    }
  });

  fastify.put('/api/admin/ai/models/reorder', async (req, reply) => {
    if (!requireAdminRole(req, reply)) return;
    const parsed = reorderAiModelsBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        error: parsed.error.issues[0]?.message ?? '排序参数无效'
      });
    }
    aiConfigRepo.reorderModels(parsed.data.orderedIds);
    const config = aiService.reloadConfig();
    auditLog('info', 'admin_ai_models_reordered', {
      ip: req.ip || 'unknown',
      count: parsed.data.orderedIds.length
    });
    return { ok: true, config };
  });

  fastify.patch<{ Params: { modelId: string } }>(
    '/api/admin/ai/models/:modelId',
    async (req, reply) => {
      if (!requireAdminRole(req, reply)) return;
      const parsed = updateAiModelBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          ok: false,
          error: parsed.error.issues[0]?.message ?? '模型参数无效'
        });
      }
      try {
        const updated = aiConfigRepo.updateModel(req.params.modelId, parsed.data);
        if (!updated && req.params.modelId !== ENV_MODEL_ID) {
          return reply.code(404).send({ ok: false, error: '模型不存在' });
        }
        const config = aiService.reloadConfig();
        auditLog('info', 'admin_ai_model_updated', {
          ip: req.ip || 'unknown',
          modelId: req.params.modelId
        });
        return { ok: true, config };
      } catch (err) {
        if (err instanceof AiConfigValidationError) {
          return reply.code(400).send({ ok: false, error: err.message });
        }
        throw err;
      }
    }
  );

  fastify.delete<{ Params: { modelId: string } }>(
    '/api/admin/ai/models/:modelId',
    async (req, reply) => {
      if (!requireAdminRole(req, reply)) return;
      try {
        const deleted = aiConfigRepo.deleteModel(req.params.modelId);
        if (!deleted) {
          return reply.code(404).send({ ok: false, error: '模型不存在' });
        }
        const config = aiService.reloadConfig();
        auditLog('info', 'admin_ai_model_deleted', {
          ip: req.ip || 'unknown',
          modelId: req.params.modelId
        });
        return { ok: true, config };
      } catch (err) {
        if (err instanceof AiConfigValidationError) {
          return reply.code(400).send({ ok: false, error: err.message });
        }
        throw err;
      }
    }
  );

  fastify.post<{ Params: { modelId: string } }>(
    '/api/admin/ai/models/:modelId/test',
    async (req, reply) => {
      if (!requireAdminRole(req, reply)) return;
      try {
        const result = await aiService.testEndpoint(req.params.modelId);
        return {
          ok: true,
          result,
          config: aiService.getAdminConfigView()
        };
      } catch (err) {
        if (err instanceof AiServiceError) {
          return reply.code(404).send({ ok: false, error: err.message });
        }
        throw err;
      }
    }
  );

  fastify.post<{ Params: { modelId: string } }>(
    '/api/admin/ai/models/:modelId/reset-health',
    async (req, reply) => {
      if (!requireAdminRole(req, reply)) return;
      const ok = aiService.resetEndpointHealth(req.params.modelId);
      if (!ok) {
        return reply.code(404).send({ ok: false, error: '模型不存在' });
      }
      return {
        ok: true,
        config: aiService.getAdminConfigView()
      };
    }
  );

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

  fastify.get('/api/rooms/:roomId/avatars', async (req, reply) => {
    const ip = req.ip || 'unknown';
    if (!consumeInviteQuota(ip)) {
      return reply.code(429).send({ ok: false, error: '查询过于频繁，请稍后再试' });
    }
    const { roomId } = req.params as { roomId: string };
    const room = roomManager.getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ ok: false, error: '房间不存在或已解散' });
    }
    const rawIds =
      typeof (req.query as { ids?: unknown })?.ids === 'string'
        ? String((req.query as { ids: string }).ids)
        : '';
    const allowedUserIds = new Set(
      room.players
        .filter((p) => !p.isGuest && typeof p.userId === 'string' && p.userId.length > 0)
        .map((p) => p.userId as string)
    );
    const ids = rawIds
      .split(',')
      .map((item) => item.trim())
      .filter((id) => id.length > 0 && allowedUserIds.has(id));
    return {
      ok: true,
      avatars: userRepo.getAvatarsByIds(ids)
    };
  });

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

  // -------------------- 今晚聚会场次战报 --------------------

  fastify.get('/api/party-sessions', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;
    const query = req.query as { scope?: string; limit?: string };
    const scope = query.scope === 'all' ? 'all' : 'mine';
    const limitRaw = Number.parseInt(query.limit ?? '20', 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, limitRaw)) : 20;
    const sessions = partySessionRepo.listSessions({
      viewerUserId: verified.userId,
      viewerRole: verified.role,
      scope,
      limit
    });
    return { ok: true, sessions };
  });

  fastify.get('/api/party-sessions/:sessionId', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;
    const { sessionId } = req.params as { sessionId: string };
    const result = partySessionRepo.getSessionReport(sessionId, {
      userId: verified.userId,
      role: verified.role
    });
    if (result.status === 'not_found') {
      return reply.code(404).send({ ok: false, error: '聚会场次不存在' });
    }
    if (result.status === 'forbidden') {
      return reply.code(403).send({ ok: false, error: '无权查看他人聚会战报' });
    }
    return { ok: true, report: result.report };
  });

  fastify.post('/api/party-sessions/:sessionId/summary', async (req, reply) => {
    const verified = requireAuthenticated(req, reply);
    if (!verified || !verified.userId || !verified.role) return;
    const { sessionId } = req.params as { sessionId: string };
    const result = partySessionRepo.getSessionReport(sessionId, {
      userId: verified.userId,
      role: verified.role
    });
    if (result.status === 'not_found') {
      return reply.code(404).send({ ok: false, error: '聚会场次不存在' });
    }
    if (result.status === 'forbidden') {
      return reply.code(403).send({ ok: false, error: '无权查看他人聚会战报' });
    }

    const report = result.report;
    const seatAliasMap = new Map<string, string>();
    const keyToAlias = new Map<string, string>();
    report.participants.forEach((p, idx) => {
      const alias = `席位${idx + 1}`;
      seatAliasMap.set(alias, p.nickname);
      keyToAlias.set(p.participantKey, alias);
    });

    const summary = await aiService.generatePartySummary({
      sessionId: report.id,
      title: report.title,
      playerCount: report.playerCount,
      matchCount: report.matchCount,
      sessionDurationSec: report.sessionDurationSec,
      totalPlayDurationSec: report.totalPlayDurationSec,
      gameNames: report.gameNames,
      anonymizedAwards: report.awards.map((a) => ({
        title: a.title,
        metricLabel: a.metricLabel,
        holders: a.holders.map((h) => keyToAlias.get(h.participantKey) ?? '席位0')
      })),
      seatAliasMap,
      fallback: report.templateSummary
    });

    return { ok: true, summary };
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
    const partySessionId = data.partySessionId ?? null;
    let defaultTitle = '聚会战报';
    let resolvedShareOptions = data.shareOptions ?? null;

    if (partySessionId) {
      const partyResult = partySessionRepo.getSessionReport(partySessionId, {
        userId: verified.userId,
        role: verified.role
      });
      if (partyResult.status === 'not_found') {
        return reply.code(404).send({ ok: false, error: '聚会场次不存在' });
      }
      if (partyResult.status === 'forbidden') {
        return reply.code(403).send({ ok: false, error: '无权分享他人聚会战报' });
      }
      const opts = resolvedShareOptions ?? {
        includeStats: true,
        includeAwards: true,
        includeRecords: false,
        includeSummary: false,
        includeArtworks: false
      };
      if (
        !opts.includeStats &&
        !opts.includeAwards &&
        !opts.includeRecords &&
        !opts.includeSummary &&
        !opts.includeArtworks
      ) {
        return reply.code(400).send({ ok: false, error: '请至少勾选一项聚会战报公开模块' });
      }
      resolvedShareOptions = opts;
      defaultTitle = `${partyResult.report.title} · 聚会战报`;
    } else if (recordId) {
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
      recordId: partySessionId ? null : recordId,
      partySessionId,
      shareOptions: resolvedShareOptions,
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

  function resolvePublicShareData(
    code: string,
    ip: string
  ): { ok: true; payload: PublicSharePayload } | { ok: false; status: number; error: string } {
    if (!consumeShareAccessQuota(ip).allowed) {
      return { ok: false, status: 429, error: '访问过于频繁，请稍后再试' };
    }
    const now = Date.now();
    const share = shareLinkRepo.findByCode(code);
    if (!share || (share.expiresAt !== null && share.expiresAt <= now)) {
      recordShareFailure(ip, now);
      return { ok: false, status: 404, error: '分享链接无效或已过期' };
    }

    const publicShare = {
      code: share.code,
      title: share.title,
      period: share.period,
      recordId: share.recordId,
      partySessionId: share.partySessionId ?? null,
      shareOptions: share.shareOptions ?? null,
      includeLeaderboard: share.includeLeaderboard,
      includeRecords: share.includeRecords,
      includeAchievements: share.includeAchievements,
      expiresAt: share.expiresAt,
      createdAt: share.createdAt
    };

    if (share.partySessionId) {
      const partyResult = partySessionRepo.getSessionReport(share.partySessionId, {
        userId: share.creatorUserId,
        role: share.creatorRole
      });
      if (partyResult.status !== 'ok') {
        recordShareFailure(ip, now);
        return { ok: false, status: 404, error: '分享的聚会场次已不存在' };
      }
      const opts = share.shareOptions ?? {
        includeStats: true,
        includeAwards: true,
        includeRecords: false,
        includeSummary: false,
        includeArtworks: false
      };
      return {
        ok: true,
        payload: {
          ok: true,
          share: publicShare,
          partyReport: partySessionRepo.buildPublicPartyReport(partyResult.report, opts)
        }
      };
    }

    if (share.recordId) {
      const detail = gameRecordRepo.getRecordDetail(share.recordId, {
        userId: share.creatorUserId,
        role: share.creatorRole
      });
      if (detail.status !== 'ok') {
        recordShareFailure(ip, now);
        return { ok: false, status: 404, error: '分享的对局记录已不存在' };
      }
      return {
        ok: true,
        payload: {
          ok: true,
          share: publicShare,
          record: detail.record
        }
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
      payload: {
        ok: true,
        share: publicShare,
        ...(stats ? { stats } : {}),
        ...(records ? { records } : {})
      }
    };
  }

  fastify.get('/api/s/:code', async (req, reply) => {
    const ip = req.ip || 'unknown';
    const { code } = req.params as { code: string };
    const result = resolvePublicShareData(code, ip);
    if (!result.ok) {
      return reply.code(result.status).send({ ok: false, error: result.error });
    }
    return result.payload;
  });

  fastify.get('/api/s/:code/avatars', async (req, reply) => {
    const ip = req.ip || 'unknown';
    const { code } = req.params as { code: string };
    const result = resolvePublicShareData(code, ip);
    if (!result.ok) {
      return reply.code(result.status).send({ ok: false, error: result.error });
    }
    const allowedIds = new Set<string>();
    const { partyReport, record, stats, records } = result.payload;
    if (partyReport) {
      for (const p of partyReport.participants ?? []) {
        if (!p.isGuest && p.userId) allowedIds.add(p.userId);
      }
      for (const a of partyReport.awards ?? []) {
        for (const h of a.holders) {
          if (!h.isGuest && h.userId) allowedIds.add(h.userId);
        }
      }
    }
    if (record) {
      for (const p of record.players) {
        if (!p.isGuest && p.userId) allowedIds.add(p.userId);
      }
    }
    if (stats) {
      for (const p of stats.leaderboard) {
        if (p.userId) allowedIds.add(p.userId);
      }
      for (const a of stats.achievements) {
        for (const h of a.holders) {
          if (h.userId) allowedIds.add(h.userId);
        }
      }
    }
    if (records) {
      for (const r of records) {
        for (const p of r.players) {
          if (!p.isGuest && p.userId) allowedIds.add(p.userId);
        }
      }
    }

    const rawIds =
      typeof (req.query as { ids?: unknown })?.ids === 'string'
        ? String((req.query as { ids: string }).ids)
        : '';
    const ids = rawIds
      .split(',')
      .map((item) => item.trim())
      .filter((id) => id.length > 0 && allowedIds.has(id));

    return {
      ok: true,
      avatars: userRepo.getAvatarsByIds(ids)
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

        const hasReconnectToken = Boolean(
          typeof parsed.data.reconnectToken === 'string' && parsed.data.reconnectToken.trim()
        );
        if (!hasReconnectToken && !consumeInviteQuota(clientIp)) {
          ack({ ok: false, error: '加入请求过于频繁，请稍后再试', code: 'RATE_LIMITED' });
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
          if (oldSocket) {
            oldSocket.emit('room:kicked', { reason: '你的座位已在其他窗口或设备重连' });
            oldSocket.leave(joined.room.roomId);
            oldSocket.disconnect(true);
          }
        }

        socket.join(joined.room.roomId);
        if (joined.room.phase === 'playing' && joined.room.gameId === 'number-bomb') {
          syncRoomTimer(joined.room);
        }
        ack({ ok: true, data: joined.result });
        broadcastRoomSnapshots(joined.room);
      });
    });

    socket.on('room:join-screen', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = joinScreenSocketSchema.safeParse(payload ?? {});
        if (!parsed.success) {
          ack({ ok: false, error: '请求参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        if (!consumeInviteQuota(clientIp)) {
          ack({ ok: false, error: '公屏连接请求过于频繁，请稍后再试', code: 'RATE_LIMITED' });
          return;
        }

        const s = getSocketSession();
        const joined = roomManager.joinScreen({
          payload: parsed.data,
          socketId: socket.id,
          siteHidden: siteSettingsRepo.isSiteHidden(),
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

    socket.on('room:reset-screen-token', (...args) => {
      const rawAck = (args as unknown[])[(args as unknown[]).length - 1];
      runSafeSocketHandler(rawAck, (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const res = roomManager.resetScreenToken(socket.id, hasValidHostSession());
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        for (const sid of res.revokedSocketIds) {
          const oldScreen = io.sockets.sockets.get(sid);
          if (oldScreen) {
            oldScreen.emit('room:kicked', { reason: '房主已重置公屏连接令牌，请重新扫码投屏' });
            oldScreen.leave(res.room.roomId);
            oldScreen.disconnect(true);
          }
        }
        ack({ ok: true, data: { screenToken: res.screenToken } });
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
      const expectedSeats = check.room.players.map((p) => p.id);
      launchingRooms.add(roomId);
      try {
        let seed: unknown;
        if (expectedGameId === 'undercover') {
          const cfg = check.room.gameConfig as Partial<UndercoverConfig>;
          seed = await aiService.resolveUndercoverWordPair({
            roomId,
            theme: typeof cfg.theme === 'string' ? cfg.theme : '',
            excludeWords: check.room.usedWordTerms,
            excludeKeys: check.room.usedWordPairKeys
          });
        } else if (expectedGameId === 'taboo-head') {
          const cfg = check.room.gameConfig as Partial<TabooHeadConfig>;
          const lives = cfg.mode === 'points' ? 3 : (cfg.lives ?? 1);
          seed = await aiService.resolveTabooCards({
            roomId,
            count: check.room.players.length * lives + 4,
            sceneRaw: typeof cfg.scene === 'string' ? cfg.scene : '',
            cardMode: cfg.cardMode === 'word' || cfg.cardMode === 'action' ? cfg.cardMode : 'mixed',
            excludeContents: check.room.usedTabooCards
          });
        } else if (expectedGameId === 'fake-artist') {
          const cfg = check.room.gameConfig as Partial<FakeArtistConfig>;
          seed = await aiService.resolveFakeArtistWord({
            roomId,
            categoryRaw: typeof cfg.category === 'string' ? cfg.category : '',
            mode: cfg.mode === 'similar-word' ? 'similar-word' : 'classic',
            customWord: typeof cfg.customWord === 'string' ? cfg.customWord : '',
            customFakeWord: typeof cfg.customFakeWord === 'string' ? cfg.customFakeWord : '',
            excludeWords: check.room.usedFakeArtistWords
          });
        } else if (expectedGameId === 'wavelength') {
          const cfg = check.room.gameConfig as Partial<WavelengthConfig>;
          const { spectrumCount } = resolveWavelengthRounds(cfg, expectedSeats.length);
          seed =
            cfg.targetMode === 'couple_meter' ||
            cfg.targetMode === 'know_me' ||
            cfg.targetMode === 'table'
              ? { used: check.room.usedWavelengthSpectrums }
              : await aiService.resolveWavelengthSpectrums({
                  roomId,
                  count: spectrumCount,
                  themeRaw: cfg.theme ?? '',
                  excludeSpectrums: check.room.usedWavelengthSpectrums
                });
        } else if (expectedGameId === 'most-likely') {
          const cfg = check.room.gameConfig as Partial<MostLikelyConfig>;
          const count = Math.min(10, Math.max(4, Math.ceil((cfg.rounds ?? 8) * 0.6)));
          seed = await aiService.resolveMostLikelySeed({
            roomId,
            theme: typeof cfg.theme === 'string' ? cfg.theme : 'mixed',
            count,
            excludeTexts: check.room.usedLightPartyPrompts
          });
        } else if (expectedGameId === 'minority-night') {
          const cfg = check.room.gameConfig as Partial<MinorityNightConfig>;
          const count = Math.min(10, Math.max(4, Math.ceil((cfg.rounds ?? 8) * 0.6)));
          seed = await aiService.resolveMinorityNightSeed({
            roomId,
            theme: typeof cfg.theme === 'string' ? cfg.theme : 'mixed',
            count,
            excludeTexts: check.room.usedLightPartyPrompts
          });
        } else if (expectedGameId === 'duo-sync') {
          const cfg = check.room.gameConfig as Partial<DuoSyncConfig>;
          const count = Math.min(10, Math.max(4, Math.ceil((cfg.rounds ?? 6) * 0.7)));
          seed = await aiService.resolveDuoSyncSeed({
            roomId,
            theme: typeof cfg.theme === 'string' ? cfg.theme : 'mixed',
            count,
            excludeTexts: check.room.usedLightPartyPrompts
          });
        } else if (expectedGameId === 'who-said-it') {
          const cfg = check.room.gameConfig as Partial<WhoSaidItConfig>;
          const count = Math.min(10, Math.max(4, Math.ceil((cfg.rounds ?? 5) * 0.8)));
          seed = await aiService.resolveWhoSaidItSeed({
            roomId,
            theme: typeof cfg.theme === 'string' ? cfg.theme : 'mixed',
            count,
            excludeTexts: check.room.usedLightPartyPrompts
          });
        } else if (expectedGameId === 'tall-tales') {
          const cfg = check.room.gameConfig as Partial<TallTalesConfig>;
          const totalTurns = (cfg.roundsPerPlayer ?? 1) * expectedSeats.length;
          const count = Math.min(10, Math.max(4, Math.ceil(totalTurns * 0.6)));
          seed = await aiService.resolveTallTalesSeed({
            roomId,
            theme: typeof cfg.theme === 'string' ? cfg.theme : 'mixed',
            count,
            excludeTexts: check.room.usedLightPartyPrompts
          });
        } else if (expectedGameId === 'secret-missions') {
          const cfg = check.room.gameConfig as Partial<SecretMissionsConfig>;
          const count = Math.min(12, Math.max(6, expectedSeats.length));
          seed = await aiService.resolveSecretMissionsSeed({
            roomId,
            category: typeof cfg.category === 'string' ? cfg.category : 'mixed',
            count,
            excludeTitles: check.room.usedLightPartyPrompts
          });
        }

        if (
          roomManager.getSocketBinding(socketId)?.room !== check.room ||
          check.room.players.length !== expectedSeats.length ||
          check.room.players.some((p, index) => p.id !== expectedSeats[index])
        ) {
          ack({ ok: false, error: '出题期间席位发生变化，请重新开局', code: 'STALE_ACTION' });
          return;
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

    socket.on('room:party-action', (payload, rawAck) => {
      runSafeSocketHandler(rawAck, async (ack) => {
        if (rejectIfRateLimited(ack)) return;
        const parsed = partyActionSocketSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: '聚会操作参数无效', code: 'INVALID_PAYLOAD' });
          return;
        }
        const binding = roomManager.getSocketBinding(socket.id);
        if (binding && launchingRooms.has(binding.room.roomId)) {
          ack({ ok: false, error: '正在发牌出词中，请勿重复操作', code: 'LAUNCH_IN_PROGRESS' });
          return;
        }
        const action = parsed.data as PartyActionPayload;
        if (action.type === 'replay') {
          const prep = roomManager.preparePartyReplay(
            socket.id,
            action.stepId,
            hasValidHostSession()
          );
          if (!prep.ok) {
            ack({ ok: false, error: prep.error, code: prep.code });
            return;
          }
          await handleLaunchGame(socket.id, true, ack);
          return;
        }
        const res = roomManager.handlePartyAction(socket.id, action, hasValidHostSession());
        if (!res.ok) {
          ack({ ok: false, error: res.error, code: res.code });
          return;
        }
        if (res.room.partySession) {
          partySessionRepo.upsertSession({
            id: res.room.partySession.sessionId,
            roomId: res.room.roomId,
            roomTitle: res.room.title,
            ownerUserId: res.room.ownerUserId,
            ownerName: res.room.ownerName,
            title: res.room.partySession.title,
            presetId: res.room.partySession.presetId,
            status: res.room.partySession.status,
            startedAt: res.room.partySession.startedAt,
            endedAt: res.room.partySession.endedAt
          });
        }
        ack({ ok: true, data: undefined });
        broadcastRoomSnapshots(res.room);
        broadcastToast(res.room, res.toast);
        syncRoomTimer(res.room);
      });
    });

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

      const request = payload as { choice?: unknown; version?: unknown } | null;
      const expectedVersion = todState.version;
      if (todState.config.truthMode !== 'classic' && request?.version !== expectedVersion) {
        ack({ ok: false, error: '题目已变更，请重试', code: 'STALE_ACTION' });
        return;
      }

      if (actionType === 'pick-choice' && todState.stage !== 'choosing') {
        ack({ ok: false, error: '当前不在选择真心话或大冒险阶段', code: 'INVALID_STAGE' });
        return;
      }

      if (
        actionType === 'reroll-prompt' &&
        (todState.stage !== 'prompt' || !todState.currentChoice || !canRerollTruth(todState))
      ) {
        ack({ ok: false, error: '当前没有可更换的题目', code: 'INVALID_STAGE' });
        return;
      }

      if (aiBusyRooms.has(room.roomId)) {
        ack({ ok: false, error: '正在为你定制题目，请稍候', code: 'AI_BUSY' });
        return;
      }

      const choice: TruthOrDareChoice =
        actionType === 'reroll-prompt'
          ? (todState.currentChoice ?? 'truth')
          : request?.choice === 'dare'
            ? 'dare'
            : 'truth';

      const targetPlayer = room.players.find((p) => p.id === todState.selectedPlayerId);
      const expectedEpoch = room.sessionEpoch;
      const expectedSelectedId = todState.selectedPlayerId;
      const expectedStage = todState.stage;

      aiBusyRooms.add(room.roomId);
      try {
        const effectiveIntensity = resolveTruthOrDareRoundIntensity(
          todState.config,
          Math.max(1, todState.roundNumber),
          todState.completedCycles
        );
        const resolved = await aiService.resolveTruthOrDarePrompt({
          roomId: room.roomId,
          choice,
          relation: todState.config.relation,
          intensity: effectiveIntensity,
          scene: todState.config.scene,
          truthMode: todState.config.truthMode,
          currentText: todState.currentPrompt?.text,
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
          latestState.version !== expectedVersion ||
          (actionType === 'reroll-prompt' && !canRerollTruth(latestState)) ||
          latestState.selectedPlayerId !== expectedSelectedId ||
          latestState.stage !== expectedStage
        ) {
          ack({ ok: false, error: '本轮状态已变更，请重试', code: 'STALE_ACTION' });
          return;
        }

        const applied = roomManager.applyInternalGameAction(
          latestRoom.roomId,
          player.id,
          {
            type: 'set-prompt',
            payload: {
              choice: resolved.choice,
              options: resolved.options,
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
        addToBoundedSet(latestRoom.usedTruthOrDarePrompts, resolved.text);
        syncRoomTimer(applied.room);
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
        if (ctxCheck && isInternalOnlyAction(ctxCheck.room.gameId, actionType)) {
          ack({ ok: false, error: '不允许执行该内部操作', code: 'FORBIDDEN_ACTION' });
          return;
        }

        if (
          ctxCheck?.room.gameId === 'fake-artist' &&
          ctxCheck.room.phase === 'playing' &&
          actionType === 'submit-fake-guess'
        ) {
          const room = ctxCheck.room;
          const player = ctxCheck.player;
          const faState = room.gameState as FakeArtistServerState | null;
          if (!faState || faState.stage !== 'fake-guess') {
            ack({ ok: false, error: '当前不在卧底反猜阶段', code: 'INVALID_STAGE' });
            return;
          }
          if (faState.pendingFakeGuess) {
            ack({ ok: false, error: '反猜已提交，请等待房主裁定', code: 'ALREADY_SUBMITTED' });
            return;
          }
          if (player.id !== faState.fakePlayerId) {
            ack({ ok: false, error: '只有被揪出的卧底才能提交反猜', code: 'FORBIDDEN_ACTION' });
            return;
          }
          const rawGuess =
            parsed.data.payload && typeof parsed.data.payload === 'object'
              ? (parsed.data.payload as { guess?: unknown }).guess
              : undefined;
          const guess = typeof rawGuess === 'string' ? rawGuess.trim() : '';
          if (!guess) {
            ack({ ok: false, error: '请输入你猜的绘画主题', code: 'EMPTY_GUESS' });
            return;
          }
          if (guess.length > 32) {
            ack({ ok: false, error: '反猜主题长度不能超过 32 个字符', code: 'INVALID_PAYLOAD' });
            return;
          }

          const expectedEpoch = room.sessionEpoch;
          // 1. 精确匹配直接结算
          if (normalizeFakeArtistGuess(guess) === normalizeFakeArtistGuess(faState.secretWord)) {
            const applied = roomManager.applyInternalGameAction(
              room.roomId,
              player.id,
              {
                type: 'apply-fake-guess-result',
                payload: { guess, correct: true, judgedBy: 'exact' }
              },
              { expectedEpoch, hasAdminSession: hasValidHostSession() }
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
            return;
          }

          // 2. 未精确命中时走 AI 语义裁判（若已配置），否则/未中时转房主一键裁定
          if (aiBusyRooms.has(room.roomId)) {
            ack({ ok: false, error: '正在判定反猜结果，请稍候', code: 'AI_BUSY' });
            return;
          }
          aiBusyRooms.add(room.roomId);
          try {
            const judgeRes = await aiService.judgeFakeArtistGuess({
              roomId: room.roomId,
              secretWord: faState.secretWord,
              category: faState.category,
              fakeWord: faState.fakeWord,
              guess
            });
            if (roomManager.getRoom(room.roomId)?.sessionEpoch !== expectedEpoch) {
              ack({ ok: false, error: '对局状态已变更，操作已取消', code: 'STALE_ACTION' });
              return;
            }
            const applied = roomManager.applyInternalGameAction(
              room.roomId,
              player.id,
              {
                type: 'apply-fake-guess-result',
                payload: {
                  guess,
                  correct: judgeRes.correct,
                  judgedBy: judgeRes.usedAi ? 'ai' : 'exact',
                  feedback: judgeRes.feedback,
                  requireManualConfirm: !judgeRes.correct
                }
              },
              { expectedEpoch, hasAdminSession: hasValidHostSession() }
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
          } finally {
            aiBusyRooms.delete(room.roomId);
          }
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
          ctxCheck?.room.gameId === 'truth-or-dare' &&
          (actionType === 'pick-choice' || actionType === 'reroll-prompt')
        ) {
          await handleTruthOrDareAsyncAction(socket.id, actionType, parsed.data.payload, ack);
          return;
        }

        const wasEndedBefore = ctxCheck?.room.phase === 'ended';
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
        const isStealthPrivateAction =
          res.room.phase === 'playing' &&
          ((res.room.gameId === 'one-night-werewolf' && actionType === 'night-action') ||
            (res.room.gameId === 'undercover' &&
              (actionType === 'submit-eliminated-prediction' ||
                (actionType === 'submit-blank-guess' &&
                  (res.room.gameState as UndercoverServerState | null)?.stage ===
                    'elimination-window'))));

        if (res.room.phase === 'ended' && !wasEndedBefore) {
          clearRoomTimer(res.room.roomId);
          persistRoomMatchRecord(res.room);
          if (
            res.room.gameId === 'one-night-werewolf' &&
            (res.room.gameState as OneNightWerewolfServerState | null)?.config.enableAiRecap
          ) {
            void triggerOnuwAiRecap(res.room.roomId, res.room.sessionEpoch);
          }
        } else if (res.room.phase === 'playing' && !isStealthPrivateAction) {
          syncRoomTimer(res.room);
        }
        ack({ ok: true, data: undefined });
        if (isStealthPrivateAction) {
          const actorBinding = roomManager.getSocketBinding(socket.id);
          if (actorBinding) {
            emitSnapshotToPlayer(res.room, actorBinding.player.id);
          }
        } else {
          broadcastRoomSnapshots(res.room);
          broadcastToast(res.room, res.toast);
        }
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

    const manifestPath = path.join(webDistDir, 'manifest.webmanifest');
    const rawManifestContent = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : null;

    const extractInstallToken = (
      req: Parameters<typeof auth.verifyRequest>[0]
    ): string | undefined => {
      const q = req.query as Record<string, unknown> | undefined;
      return typeof q?.install_token === 'string' ? q.install_token : undefined;
    };

    const buildTokenizedManifest = (installToken: string): string | null => {
      if (!rawManifestContent) return null;
      try {
        const parsed = JSON.parse(rawManifestContent) as Record<string, unknown>;
        if (Array.isArray(parsed.icons)) {
          const encodedToken = encodeURIComponent(installToken);
          parsed.icons = parsed.icons.map((icon) => {
            if (!icon || typeof icon !== 'object') return icon;
            const item = { ...(icon as Record<string, unknown>) };
            if (typeof item.src === 'string' && item.src.startsWith('/')) {
              const separator = item.src.includes('?') ? '&' : '?';
              item.src = `${item.src}${separator}install_token=${encodedToken}`;
            }
            return item;
          });
        }
        return JSON.stringify(parsed);
      } catch {
        return rawManifestContent;
      }
    };

    const registerStealthGuardedStatic = (
      routePath: string,
      fileName: string,
      allowInstallToken = false
    ) => {
      fastify.get(routePath, (req, reply) => {
        const hidden = siteSettingsRepo.isSiteHidden();
        const isAdmin = hidden ? auth.verifyRequest(req).valid : false;
        const installToken =
          hidden && !isAdmin && allowInstallToken ? extractInstallToken(req) : undefined;
        const hasValidInstallToken = Boolean(
          installToken && auth.verifyPwaInstallToken(installToken)
        );
        appendVaryHeader(reply, 'Cookie');
        if (hidden && !isAdmin && !hasValidInstallToken) {
          reply.header('Cache-Control', 'no-store');
          return reply.code(404).send({ ok: false, error: 'Not Found' });
        }
        if (hasValidInstallToken && installToken) {
          reply.header('Cache-Control', 'private, no-store');
          if (fileName === 'manifest.webmanifest') {
            const tokenized = buildTokenizedManifest(installToken);
            if (tokenized !== null) {
              return reply.type('application/manifest+json; charset=utf-8').send(tokenized);
            }
          }
          return reply.sendFile(fileName);
        }
        reply.header('Cache-Control', 'no-cache');
        return reply.sendFile(fileName);
      });
    };

    registerStealthGuardedStatic('/manifest.webmanifest', 'manifest.webmanifest', true);
    registerStealthGuardedStatic('/sw.js', 'sw.js', false);
    registerStealthGuardedStatic('/favicon.svg', 'favicon.svg', true);
    registerStealthGuardedStatic('/apple-touch-icon.png', 'apple-touch-icon.png', true);
    registerStealthGuardedStatic('/pwa-192x192.png', 'pwa-192x192.png', true);
    registerStealthGuardedStatic('/pwa-512x512.png', 'pwa-512x512.png', true);

    fastify.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/socket.io/')) {
        return reply.code(404).send({ ok: false, error: 'Not Found' });
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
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
    partySessionRepo,
    shareLinkRepo,
    wordPairRepo,
    truthOrDareRepo,
    tabooCardRepo,
    fakeArtistWordRepo,
    siteSettingsRepo,
    aiConfigRepo,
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
      timerScheduler?.clearAll();
      roomManager.dispose();
      await io.close();
      await fastify.close();
      for (const { input } of pendingRecords.values()) saveMatch(input, retryDelays.length);
      database.close();
    }
  };
}
