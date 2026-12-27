import { timingSafeEqual } from 'node:crypto';
import {
  generateRandomNickname,
  pickRandomAvatar,
  type AdminRoomSummary,
  type GameId,
  type InviteCheckResponse,
  type JoinRoomPayload,
  type JoinRoomSuccess,
  type JoinScreenPayload,
  type JoinScreenSuccess,
  type PartyActionPayload,
  type PartyQueueItemInput,
  type PartyQueueStepSnapshot,
  type PartySessionSnapshot,
  type PartySessionStatus,
  type PartyStepStatus,
  type PlayerPublic,
  type RoomEntryPolicy,
  type RoomPhase,
  type RoomPublicSnapshot,
  type UserRole
} from '@xigames/shared';
import {
  applyStagePenaltyAction,
  deriveStagePenaltySuggestions,
  getGameModule,
  isStagePenaltyActionType,
  STAGE_PENALTY_SUPPORTED_GAMES,
  syncToolboxWheelPlayers,
  type ActivePenaltyDraw,
  type PartyToolboxServerState,
  type StagePenaltyAction,
  type StagePenaltyClientState,
  isValidGameId,
  resolveUndercoverRoleCounts,
  type UndercoverServerState,
  type UndercoverConfig,
  wavelengthSpectrumKey,
  type WavelengthServerState
} from '@xigames/games';
import { makePairKey } from '../db/wordPairRepo.js';
import {
  generateInviteCode,
  generatePartySessionId,
  generatePartyStepId,
  generatePlayerId,
  generateReconnectToken,
  generateRecordId,
  generateRoomId
} from '../utils/id.js';

export interface PlayerRecord extends PlayerPublic {
  userId: string | null;
  reconnectToken: string;
  socketId: string | null;
}

export interface RoomSessionContext {
  valid: boolean;
  userId?: string;
  displayName?: string;
  avatar?: string;
  role?: UserRole;
}

export interface PartyQueueStepRecord {
  stepId: string;
  gameId: GameId;
  gameName: string;
  label?: string;
  config: Record<string, unknown>;
  status: PartyStepStatus;
  matchIds: string[];
  replayCount: number;
  minPlayers: number;
  maxPlayers: number;
}

export interface PartySessionRecord {
  sessionId: string;
  title: string;
  presetId: string | null;
  status: PartySessionStatus;
  currentStepIndex: number;
  steps: PartyQueueStepRecord[];
  startedAt: number;
  endedAt: number | null;
}

export interface RoomRecord {
  roomId: string;
  title: string;
  ownerUserId: string;
  ownerName: string;
  entryPolicy: RoomEntryPolicy;
  roomPassword: string | null;
  phase: RoomPhase;
  locked: boolean;
  inviteCode: string;
  screenToken: string;
  screenSockets: Set<string>;
  gameId: GameId;
  gameConfig: Record<string, unknown>;
  players: PlayerRecord[];
  gameState: unknown;
  sessionEpoch: number;
  currentMatchId: string | null;
  currentMatchStartedAt: number | null;
  currentMatchRecorded: boolean;
  currentMatchPartySessionId: string | null;
  currentMatchPartyStepId: string | null;
  partySession: PartySessionRecord | null;
  usedWordPairKeys: Set<string>;
  usedWordTerms: string[];
  usedUndercoverChallenges: string[];
  usedTruthOrDarePrompts: Set<string>;
  usedTabooCards: Set<string>;
  usedFakeArtistWords: Set<string>;
  usedWavelengthSpectrums: Set<string>;
  usedPenaltyIds: string[];
  customPenalties: string[];
  penaltyNonAlcohol: boolean;
  activeStagePenalty: ActivePenaltyDraw | null;
  usedLightPartyPrompts: Set<string>;
  createdAt: number;
  updatedAt: number;
}

export interface RoomOperationError {
  ok: false;
  error: string;
  code: string;
}

export interface RoomMutationResult {
  ok: true;
  room: RoomRecord;
  kickedSocketId?: string | null;
  replacedSocketId?: string | null;
  toast?: { level: 'info' | 'warn' | 'error' | 'success'; message: string };
}

export type RoomActionOutcome = RoomMutationResult | RoomOperationError;

const ROOM_IDLE_TTL_MS = 4 * 60 * 60 * 1000;
const ROOM_HARD_TTL_MS = 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
const MAX_ROOMS = 200;
const MAX_ROOMS_PER_USER = 5;
const MAX_SCREENS_PER_ROOM = 8;
export const PUBLIC_SCREEN_VIEWER_ID = '__public_screen__';

function sanitizeProjectedStateForPublicScreen(gameId: GameId, projected: unknown): unknown {
  if (!projected || typeof projected !== 'object') {
    return projected;
  }
  if (gameId === 'taboo-head') {
    const state = projected as Record<string, unknown>;
    const isFinished = state.stage === 'finished';
    const rawPlayers = state.players as Record<string, Record<string, unknown>> | undefined;
    const safePlayers: Record<string, Record<string, unknown>> = {};
    if (rawPlayers && typeof rawPlayers === 'object') {
      for (const [id, slot] of Object.entries(rawPlayers)) {
        safePlayers[id] = {
          ...slot,
          currentCard: isFinished ? (slot.currentCard ?? null) : null
        };
      }
    }
    return {
      ...state,
      players: safePlayers,
      myHunterTask: null
    };
  }
  if (gameId === 'secret-missions') {
    const state = projected as Record<string, unknown>;
    return {
      ...state,
      myMission: null
    };
  }
  return projected;
}

export function addToBoundedSet<T>(set: Set<T>, value: T, maxSize = 500): void {
  if (maxSize <= 0) {
    set.clear();
    return;
  }
  if (set.has(value)) {
    set.delete(value);
  }
  while (set.size >= maxSize) {
    const oldest = set.values().next();
    if (oldest.done) break;
    set.delete(oldest.value);
  }
  set.add(value);
}

export const INTERNAL_ONLY_ACTIONS: Partial<Record<GameId, ReadonlySet<string>>> = {
  'truth-or-dare': new Set(['set-prompt', 'truth-timeout']),
  'one-night-werewolf': new Set(['advance-night-step', 'set-ai-recap', 'auto-start-voting']),
  'taboo-head': new Set(['timeout-taboo', 'timeout-rescue']),
  'fake-artist': new Set(['timeout-turn', 'apply-fake-guess-result']),
  wavelength: new Set(['timeout-guess']),
  undercover: new Set(['timeout-elimination-window']),
  'number-bomb': new Set(['timeout-turn']),
  'party-toolbox': new Set(['timeout-vote', 'trigger-event', 'timeout-event']),
  'most-likely': new Set(['timeout-stage']),
  'tall-tales': new Set(['timeout-vote']),
  'duo-sync': new Set(['timeout-round']),
  'secret-missions': new Set(['timeout-game']),
  'minority-night': new Set(['timeout-stage']),
  'who-said-it': new Set(['timeout-stage'])
};

export function isInternalOnlyAction(gameId: GameId, actionType: string): boolean {
  return Boolean(INTERNAL_ONLY_ACTIONS[gameId]?.has(actionType));
}

function normalizeRoomPassword(
  raw: string | null | undefined
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  const clean = raw.trim();
  if (!clean) {
    return { ok: true, value: null };
  }
  if (clean.length > 20 || /\s/.test(clean)) {
    return { ok: false, error: '房间密码需为 1~20 位字符，不能包含空格' };
  }
  return { ok: true, value: clean };
}

function verifyRoomPassword(expected: string, provided: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

export interface RegisteredPlayerMatch {
  userId: string;
  displayName: string;
  avatar: string;
}

function syncToolboxSeats(room: RoomRecord) {
  if (room.gameId === 'party-toolbox' && room.gameState) {
    room.gameState = syncToolboxWheelPlayers(
      room.gameState as PartyToolboxServerState,
      room.players
    );
  }
}

function syncRoomPenaltyPool(room: RoomRecord) {
  if (
    (room.gameId === 'party-toolbox' ||
      room.gameId === 'number-bomb' ||
      room.gameId === 'truth-or-dare') &&
    room.gameState &&
    typeof room.gameState === 'object'
  ) {
    const st = room.gameState as {
      usedPenaltyIds?: unknown;
      customPenalties?: unknown;
      penaltyNonAlcohol?: unknown;
    };
    if (Array.isArray(st.usedPenaltyIds)) {
      room.usedPenaltyIds = st.usedPenaltyIds
        .filter((id): id is string => typeof id === 'string')
        .slice(-200);
    }
    if (Array.isArray(st.customPenalties)) {
      room.customPenalties = st.customPenalties
        .filter((t): t is string => typeof t === 'string')
        .slice(0, 30);
    }
    if (typeof st.penaltyNonAlcohol === 'boolean') {
      room.penaltyNonAlcohol = st.penaltyNonAlcohol;
    }
  }
}

function resolveEffectiveMinPlayers(gameId: GameId, config: Record<string, unknown>): number {
  const mod = getGameModule(gameId);
  if (
    gameId === 'wavelength' &&
    (config.targetMode === 'know_me' || config.targetMode === 'table')
  ) {
    return 3;
  }
  return mod.meta.minPlayers;
}

function sanitizeGameConfigForPlayer(
  gameId: GameId,
  config: Record<string, unknown>,
  isSelfAdmin: boolean
): Record<string, unknown> {
  if (!isSelfAdmin && gameId === 'fake-artist') {
    const { customWord: _cw, customFakeWord: _cfw, ...safeConfig } = config;
    return safeConfig;
  }
  return config;
}

function buildPartyStepRecord(
  input: PartyQueueItemInput & { stepId?: string },
  existing?: PartyQueueStepRecord
): { ok: true; step: PartyQueueStepRecord } | RoomOperationError {
  if (!isValidGameId(input.gameId)) {
    return { ok: false, error: '队列中包含未知游戏类型', code: 'INVALID_GAME' };
  }
  const mod = getGameModule(input.gameId);
  const parsed = mod.configSchema.safeParse(input.config ?? mod.defaultConfig);
  if (!parsed.success) {
    return { ok: false, error: `《${mod.meta.name}》参数配置无效`, code: 'INVALID_CONFIG' };
  }
  const normalizedConfig = parsed.data as Record<string, unknown>;
  const trimmedLabel = input.label?.trim().slice(0, 40);
  return {
    ok: true,
    step: {
      stepId: existing?.stepId ?? input.stepId ?? generatePartyStepId(),
      gameId: input.gameId,
      gameName: mod.meta.name,
      ...(trimmedLabel ? { label: trimmedLabel } : {}),
      config: normalizedConfig,
      status: existing?.status ?? 'pending',
      matchIds: existing ? [...existing.matchIds] : [],
      replayCount: existing?.replayCount ?? 0,
      minPlayers: resolveEffectiveMinPlayers(input.gameId, normalizedConfig),
      maxPlayers: mod.meta.maxPlayers
    }
  };
}

function syncPartyStepOnMatchEnd(room: RoomRecord): void {
  const session = room.partySession;
  if (!session || session.status !== 'active') return;
  if (!room.currentMatchPartySessionId || room.currentMatchPartySessionId !== session.sessionId) {
    return;
  }
  const step = session.steps.find((s) => s.stepId === room.currentMatchPartyStepId);
  if (step && step.status === 'playing') {
    step.status = 'completed';
  }
}

function finalizePartyStepOnReset(room: RoomRecord, discarded = false): void {
  const session = room.partySession;
  if (!session || session.status !== 'active') return;
  if (!room.currentMatchPartySessionId || room.currentMatchPartySessionId !== session.sessionId) {
    return;
  }
  const step = session.steps.find((s) => s.stepId === room.currentMatchPartyStepId);
  if (!step || step.status !== 'playing') return;
  if (discarded) {
    if (room.currentMatchId) {
      step.matchIds = step.matchIds.filter((id) => id !== room.currentMatchId);
      step.replayCount = Math.max(0, step.matchIds.length - 1);
    }
    step.status = step.matchIds.length > 0 ? 'completed' : 'pending';
    return;
  }
  if (room.currentMatchRecorded || room.phase === 'ended') {
    step.status = 'completed';
  } else {
    if (room.currentMatchId) {
      step.matchIds = step.matchIds.filter((id) => id !== room.currentMatchId);
      step.replayCount = Math.max(0, step.matchIds.length - 1);
    }
    step.status = step.matchIds.length > 0 ? 'completed' : 'pending';
  }
}

export class RoomManager {
  private readonly rooms = new Map<string, RoomRecord>();
  private readonly inviteIndex = new Map<string, string>();
  private readonly socketToPlayer = new Map<string, { roomId: string; playerId: string }>();
  private readonly socketToScreen = new Map<string, string>();
  private readonly cleanupTimer: NodeJS.Timeout;
  private readonly onRoomDeleted?: (roomId: string, socketIds: string[], room: RoomRecord) => void;
  private readonly onBeforeRoomReset?: (room: RoomRecord) => void;
  private readonly resolveRegisteredPlayer?: (nickname: string) => RegisteredPlayerMatch | null;
  private readonly getAvatarVersions?: (userIds: string[]) => Record<string, number>;

  constructor(options?: {
    onRoomDeleted?: (roomId: string, socketIds: string[], room: RoomRecord) => void;
    onBeforeRoomReset?: (room: RoomRecord) => void;
    resolveRegisteredPlayer?: (nickname: string) => RegisteredPlayerMatch | null;
    getAvatarVersions?: (userIds: string[]) => Record<string, number>;
  }) {
    this.onRoomDeleted = options?.onRoomDeleted;
    this.onBeforeRoomReset = options?.onBeforeRoomReset;
    this.resolveRegisteredPlayer = options?.resolveRegisteredPlayer;
    this.getAvatarVersions = options?.getAvatarVersions;
    this.cleanupTimer = setInterval(() => {
      this.cleanupIdleRooms();
    }, CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
  }

  dispose(): void {
    clearInterval(this.cleanupTimer);
  }

  private cleanupIdleRooms(now = Date.now()): void {
    for (const [roomId, room] of this.rooms) {
      const hasOnline = room.players.some((p) => p.online);
      const idleExpired = !hasOnline && now - room.updatedAt >= ROOM_IDLE_TTL_MS;
      const hardExpired = now - room.createdAt >= ROOM_HARD_TTL_MS;
      if (idleExpired || hardExpired) {
        this.deleteRoomInternal(roomId);
      }
    }
  }

  private deleteRoomInternal(roomId: string): RoomRecord | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    this.onBeforeRoomReset?.(room);
    finalizePartyStepOnReset(room);
    if (room.partySession && room.partySession.status === 'active') {
      room.partySession.status = 'ended';
      room.partySession.endedAt = Date.now();
    }
    room.sessionEpoch += 1;
    const socketIds = [
      ...room.players.map((p) => p.socketId).filter((id): id is string => Boolean(id)),
      ...room.screenSockets
    ];
    this.inviteIndex.delete(room.inviteCode);
    for (const player of room.players) {
      if (player.socketId) {
        this.socketToPlayer.delete(player.socketId);
      }
    }
    for (const sid of room.screenSockets) {
      this.socketToScreen.delete(sid);
    }
    room.screenSockets.clear();
    this.rooms.delete(roomId);
    this.onRoomDeleted?.(roomId, socketIds, room);
    return room;
  }

  private allocateUniqueInviteCode(): string {
    for (let i = 0; i < 10; i += 1) {
      const code = generateInviteCode(10);
      if (!this.inviteIndex.has(code)) {
        return code;
      }
    }
    return generateInviteCode(12);
  }

  createRoom(params: {
    title?: string;
    gameId: GameId;
    config?: Record<string, unknown>;
    ownerUserId?: string;
    ownerName?: string;
    ownerRole?: UserRole;
    entryPolicy?: RoomEntryPolicy;
    password?: string | null;
  }): { ok: true; room: RoomRecord } | RoomOperationError {
    if (this.rooms.size >= MAX_ROOMS) {
      return {
        ok: false,
        error: '当前活跃房间数已达上限，请先解散闲置房间',
        code: 'TOO_MANY_ROOMS'
      };
    }

    const ownerUserId = params.ownerUserId?.trim() || 'usr_root_admin';
    const ownerName = params.ownerName?.trim().slice(0, 20) || 'admin';
    const normalizedPwd = normalizeRoomPassword(params.password);
    if (!normalizedPwd.ok) {
      return { ok: false, error: normalizedPwd.error, code: 'INVALID_ROOM_PASSWORD' };
    }
    const requestedPolicy = params.entryPolicy;
    if (requestedPolicy === 'guest' && !normalizedPwd.value) {
      return {
        ok: false,
        error: '必须开启房间密码才能允许游客加入',
        code: 'PASSWORD_REQUIRED_FOR_GUEST'
      };
    }
    const entryPolicy: RoomEntryPolicy =
      requestedPolicy === 'guest' || (requestedPolicy === undefined && Boolean(normalizedPwd.value))
        ? 'guest'
        : 'registered';

    if (params.ownerRole !== 'admin') {
      let ownedCount = 0;
      for (const room of this.rooms.values()) {
        if (room.ownerUserId === ownerUserId) {
          ownedCount += 1;
        }
      }
      if (ownedCount >= MAX_ROOMS_PER_USER) {
        return {
          ok: false,
          error: `单账号最多同时保留 ${MAX_ROOMS_PER_USER} 个活跃房间，请先解散闲置房间`,
          code: 'TOO_MANY_USER_ROOMS'
        };
      }
    }

    if (!isValidGameId(params.gameId)) {
      return { ok: false, error: '不支持的游戏类型', code: 'INVALID_GAME' };
    }
    const mod = getGameModule(params.gameId);
    const parsedConfig = mod.configSchema.safeParse(params.config ?? mod.defaultConfig);
    if (!parsedConfig.success) {
      return { ok: false, error: '游戏参数校验失败', code: 'INVALID_CONFIG' };
    }

    const now = Date.now();
    const roomId = generateRoomId();
    const inviteCode = this.allocateUniqueInviteCode();
    const trimmedTitle = params.title?.trim() || `${ownerName} 的聚会房`;

    const room: RoomRecord = {
      roomId,
      title: trimmedTitle.slice(0, 32),
      ownerUserId,
      ownerName,
      entryPolicy,
      roomPassword: normalizedPwd.value,
      phase: 'lobby',
      locked: false,
      inviteCode,
      screenToken: generateReconnectToken(),
      screenSockets: new Set<string>(),
      gameId: params.gameId,
      gameConfig: parsedConfig.data as Record<string, unknown>,
      players: [],
      gameState: null,
      sessionEpoch: 0,
      currentMatchId: null,
      currentMatchStartedAt: null,
      currentMatchRecorded: false,
      currentMatchPartySessionId: null,
      currentMatchPartyStepId: null,
      partySession: null,
      usedWordPairKeys: new Set<string>(),
      usedWordTerms: [],
      usedUndercoverChallenges: [],
      usedTruthOrDarePrompts: new Set<string>(),
      usedTabooCards: new Set<string>(),
      usedFakeArtistWords: new Set<string>(),
      usedWavelengthSpectrums: new Set<string>(),
      usedPenaltyIds: [],
      customPenalties: [],
      penaltyNonAlcohol: false,
      activeStagePenalty: null,
      usedLightPartyPrompts: new Set<string>(),
      createdAt: now,
      updatedAt: now
    };

    this.rooms.set(roomId, room);
    this.inviteIndex.set(inviteCode, roomId);
    return { ok: true, room };
  }

  listAdminRooms(options?: { ownerUserId?: string }): AdminRoomSummary[] {
    const list: AdminRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (options?.ownerUserId && room.ownerUserId !== options.ownerUserId) {
        continue;
      }
      const mod = getGameModule(room.gameId);
      list.push({
        roomId: room.roomId,
        title: room.title,
        ownerUserId: room.ownerUserId,
        ownerName: room.ownerName,
        entryPolicy: room.entryPolicy,
        hasPassword: Boolean(room.roomPassword),
        gameId: room.gameId,
        gameName: mod.meta.name,
        phase: room.phase,
        locked: room.locked,
        inviteCode: room.inviteCode,
        playerCount: room.players.length,
        onlineCount: room.players.filter((p) => p.online).length,
        maxPlayers: mod.meta.maxPlayers,
        createdAt: room.createdAt,
        updatedAt: room.updatedAt
      });
    }
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  getRoom(roomId: string): RoomRecord | undefined {
    return this.rooms.get(roomId);
  }

  checkInvite(
    inviteCode: string,
    viewer?: { valid: boolean; userId?: string } | null
  ): InviteCheckResponse {
    const roomId = this.inviteIndex.get(inviteCode.trim());
    if (!roomId) {
      return {
        valid: false,
        reason: '邀请链接无效或已过期'
      };
    }
    const room = this.rooms.get(roomId);
    if (!room) {
      return {
        valid: false,
        reason: '房间不存在或已解散'
      };
    }
    const mod = getGameModule(room.gameId);
    const isOwner = Boolean(viewer?.valid && viewer.userId && viewer.userId === room.ownerUserId);
    return {
      valid: true,
      roomId: room.roomId,
      roomTitle: room.title,
      ownerName: room.ownerName,
      entryPolicy: room.entryPolicy,
      requiresLogin: false,
      hasPassword: Boolean(room.roomPassword),
      isOwner,
      gameId: room.gameId,
      gameName: mod.meta.name,
      playerCount: room.players.length,
      maxPlayers: mod.meta.maxPlayers,
      locked: room.locked
    };
  }

  private validateNewPlayerEntry(params: {
    room: RoomRecord;
    session: RoomSessionContext;
    isOwnerSession: boolean;
    rawName: string;
    rawRoomPassword: string;
  }): { ok: true; matchedRegisteredUser: RegisteredPlayerMatch | null } | RoomOperationError {
    const { room, session, isOwnerSession, rawName, rawRoomPassword } = params;

    if (room.phase === 'playing' && !isOwnerSession && room.gameId !== 'party-toolbox') {
      return {
        ok: false,
        error: '游戏正在进行中，暂不允许新玩家中途加入',
        code: 'GAME_IN_PROGRESS'
      };
    }

    if (room.locked && !isOwnerSession) {
      return { ok: false, error: '房间已锁定，暂不接受新玩家加入', code: 'ROOM_LOCKED' };
    }

    if (room.roomPassword && !isOwnerSession) {
      if (!rawRoomPassword) {
        return {
          ok: false,
          error: '该房间已开启密码保护，请输入房间密码',
          code: 'ROOM_PASSWORD_REQUIRED'
        };
      }
      if (!verifyRoomPassword(room.roomPassword, rawRoomPassword)) {
        return { ok: false, error: '房间密码不正确', code: 'INVALID_ROOM_PASSWORD' };
      }
    }

    if (!session.valid && !rawName) {
      return { ok: false, error: '请先输入玩家昵称', code: 'NICKNAME_REQUIRED' };
    }

    let matchedRegisteredUser: RegisteredPlayerMatch | null = null;
    if (room.entryPolicy === 'registered' && !session.valid) {
      matchedRegisteredUser = this.resolveRegisteredPlayer?.(rawName) ?? null;
      if (!matchedRegisteredUser) {
        return {
          ok: false,
          error: '该房间不允许游客，未找到匹配的已注册玩家',
          code: 'REGISTERED_PLAYER_NOT_FOUND'
        };
      }
      const { userId } = matchedRegisteredUser;
      const existing = room.players.find((p) => p.userId === userId);
      if (existing) {
        return {
          ok: false,
          error: existing.online
            ? '该玩家已在房间内在线，请勿重复加入'
            : '已有离线座位，请用原设备重连、登录后入座或请房主移除旧座位',
          code: 'PLAYER_ALREADY_IN_ROOM'
        };
      }
    }

    const mod = getGameModule(room.gameId);
    if (room.players.length >= mod.meta.maxPlayers) {
      return { ok: false, error: '房间人数已达上限', code: 'ROOM_FULL' };
    }

    return { ok: true, matchedRegisteredUser };
  }

  verifyInviteEntry(params: {
    inviteCode: string;
    session?: RoomSessionContext | null;
    name?: string;
    roomPassword?: string;
  }):
    | {
        ok: true;
        roomId: string;
        matchedUser?: { displayName: string; avatar: string };
      }
    | RoomOperationError {
    const cleanCode = params.inviteCode.trim();
    const roomId = cleanCode ? this.inviteIndex.get(cleanCode) : undefined;
    const room = roomId ? this.rooms.get(roomId) : undefined;
    if (!room) {
      return { ok: false, error: '房间不存在或邀请链接已失效', code: 'ROOM_NOT_FOUND' };
    }

    const session: RoomSessionContext = params.session ?? { valid: false };
    const isOwnerSession = Boolean(
      session.valid && session.userId && session.userId === room.ownerUserId
    );
    const rawName = typeof params.name === 'string' ? params.name.trim() : '';
    const rawRoomPassword =
      typeof params.roomPassword === 'string' ? params.roomPassword.trim() : '';

    // 与 joinRoom 的已登录席位恢复路径一致，不把老玩家当作新入房人数
    if (
      session.valid &&
      session.userId &&
      session.role !== 'admin' &&
      room.players.some((p) => p.userId === session.userId && (!p.isAdmin || isOwnerSession))
    ) {
      return { ok: true, roomId: room.roomId };
    }
    const check = this.validateNewPlayerEntry({
      room,
      session,
      isOwnerSession,
      rawName,
      rawRoomPassword
    });
    if (!check.ok) {
      return check;
    }

    return {
      ok: true,
      roomId: room.roomId,
      ...(check.matchedRegisteredUser
        ? {
            matchedUser: {
              displayName: check.matchedRegisteredUser.displayName,
              avatar: check.matchedRegisteredUser.avatar
            }
          }
        : {})
    };
  }

  joinRoom(params: {
    payload: JoinRoomPayload;
    socketId: string;
    session?: RoomSessionContext | null;
    isAdminSession?: boolean;
  }):
    | {
        ok: true;
        room: RoomRecord;
        result: JoinRoomSuccess;
        replacedSocketId: string | null;
        detachedRoom: RoomRecord | null;
      }
    | RoomOperationError {
    const { payload, socketId } = params;
    const session: RoomSessionContext = params.session ?? {
      valid: Boolean(params.isAdminSession),
      userId: params.isAdminSession ? 'usr_root_admin' : undefined,
      role: params.isAdminSession ? 'admin' : undefined
    };

    const now = Date.now();
    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: '无效的加入参数', code: 'INVALID_PAYLOAD' };
    }

    const inviteCode = typeof payload.inviteCode === 'string' ? payload.inviteCode.trim() : '';
    const roomId = typeof payload.roomId === 'string' ? payload.roomId.trim() : '';
    const reconnectToken =
      typeof payload.reconnectToken === 'string' ? payload.reconnectToken.trim() : '';
    const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
    const rawAvatar = typeof payload.avatar === 'string' ? payload.avatar.trim() : '';
    const rawRoomPassword =
      typeof payload.roomPassword === 'string' ? payload.roomPassword.trim() : '';

    let targetRoom: RoomRecord | undefined;
    if (inviteCode) {
      const byInviteId = this.inviteIndex.get(inviteCode);
      if (byInviteId) {
        targetRoom = this.rooms.get(byInviteId);
      }
    } else if (roomId) {
      targetRoom = this.rooms.get(roomId);
    }

    if (!targetRoom) {
      return { ok: false, error: '房间不存在或邀请链接已失效', code: 'ROOM_NOT_FOUND' };
    }

    const isOwnerSession = Boolean(
      session.valid && session.userId && session.userId === targetRoom.ownerUserId
    );

    // 1. 优先尝试通过 reconnectToken 恢复既有玩家座位（即使已锁房或切换了门槛也允许既有玩家重连）
    if (reconnectToken) {
      const existing = targetRoom.players.find((p) => p.reconnectToken === reconnectToken);
      if (existing) {
        if (existing.isAdmin && !isOwnerSession) {
          return {
            ok: false,
            error: '房主重连需要有效的房主登录态',
            code: 'ADMIN_SESSION_REQUIRED'
          };
        }
        const oldSocketId = existing.socketId;
        if (oldSocketId && oldSocketId !== socketId) {
          this.socketToPlayer.delete(oldSocketId);
        }
        // 若此前此 socket 已绑定别的玩家，清理旧绑定
        const prevRoom = this.detachSocket(socketId);
        const detachedRoom = prevRoom && prevRoom.roomId !== targetRoom.roomId ? prevRoom : null;

        existing.socketId = socketId;
        existing.online = true;
        if (isOwnerSession) {
          existing.isAdmin = true;
        }
        targetRoom.updatedAt = now;
        this.socketToPlayer.set(socketId, {
          roomId: targetRoom.roomId,
          playerId: existing.id
        });

        return {
          ok: true,
          room: targetRoom,
          replacedSocketId: oldSocketId && oldSocketId !== socketId ? oldSocketId : null,
          detachedRoom,
          result: {
            roomId: targetRoom.roomId,
            playerId: existing.id,
            reconnectToken: existing.reconnectToken,
            snapshot: this.buildSnapshotForPlayer(targetRoom, existing.id, {
              isAdminSessionValid: isOwnerSession
            })
          }
        };
      }
    }

    // 2. 新玩家入房：必须通过有效 inviteCode，或者房主直接凭 roomId 进房
    const hasValidInvite =
      Boolean(inviteCode) && this.inviteIndex.get(inviteCode) === targetRoom.roomId;

    if (!hasValidInvite && !isOwnerSession) {
      return { ok: false, error: '请通过房主分享的邀请链接加入房间', code: 'INVITE_REQUIRED' };
    }

    // 2.1 若为已登录普通玩家（非管理员多终端场景），且房间内已有同 userId 座位，直接复用/接管原座位
    if (session.valid && session.userId && session.role !== 'admin') {
      const sameUserSeat = targetRoom.players.find((p) => p.userId === session.userId);
      if (sameUserSeat) {
        if (sameUserSeat.isAdmin && !isOwnerSession) {
          return {
            ok: false,
            error: '房主重连需要有效的房主登录态',
            code: 'ADMIN_SESSION_REQUIRED'
          };
        }
        const oldSocketId = sameUserSeat.socketId;
        if (oldSocketId && oldSocketId !== socketId) {
          this.socketToPlayer.delete(oldSocketId);
        }
        const prevRoom = this.detachSocket(socketId);
        const detachedRoom = prevRoom && prevRoom.roomId !== targetRoom.roomId ? prevRoom : null;

        sameUserSeat.socketId = socketId;
        sameUserSeat.online = true;
        if (isOwnerSession) {
          sameUserSeat.isAdmin = true;
        }
        targetRoom.updatedAt = now;
        this.socketToPlayer.set(socketId, {
          roomId: targetRoom.roomId,
          playerId: sameUserSeat.id
        });

        return {
          ok: true,
          room: targetRoom,
          replacedSocketId: oldSocketId && oldSocketId !== socketId ? oldSocketId : null,
          detachedRoom,
          result: {
            roomId: targetRoom.roomId,
            playerId: sameUserSeat.id,
            reconnectToken: sameUserSeat.reconnectToken,
            snapshot: this.buildSnapshotForPlayer(targetRoom, sameUserSeat.id, {
              isAdminSessionValid: isOwnerSession
            })
          }
        };
      }
    }

    const entryCheck = this.validateNewPlayerEntry({
      room: targetRoom,
      session,
      isOwnerSession,
      rawName,
      rawRoomPassword
    });
    if (!entryCheck.ok) {
      return entryCheck;
    }

    // 如果同一 socket 先前在其他房间，先解绑
    const prevRoom = this.detachSocket(socketId);
    const detachedRoom = prevRoom && prevRoom.roomId !== targetRoom.roomId ? prevRoom : null;

    const matchedUser = entryCheck.matchedRegisteredUser;
    let playerUserId: string | null = null;
    let cleanName: string;
    let cleanAvatar: string;
    let isGuest = true;

    if (session.valid) {
      const forceAccountProfile = session.role !== 'admin';
      playerUserId = session.userId ?? null;
      isGuest = false;
      cleanName = forceAccountProfile
        ? session.displayName?.trim().slice(0, 20) || generateRandomNickname()
        : rawName.slice(0, 20) ||
          session.displayName?.trim().slice(0, 20) ||
          generateRandomNickname();
      cleanAvatar = forceAccountProfile
        ? session.avatar?.trim().slice(0, 8) || pickRandomAvatar()
        : rawAvatar.slice(0, 8) || session.avatar?.trim().slice(0, 8) || pickRandomAvatar();
    } else if (matchedUser) {
      playerUserId = matchedUser.userId;
      isGuest = false;
      cleanName = matchedUser.displayName.trim().slice(0, 20) || generateRandomNickname();
      cleanAvatar = matchedUser.avatar.trim().slice(0, 8) || pickRandomAvatar();
    } else {
      cleanName = rawName.slice(0, 20);
      cleanAvatar = rawAvatar.slice(0, 8) || pickRandomAvatar();
    }

    const newPlayer: PlayerRecord = {
      id: generatePlayerId(),
      userId: playerUserId,
      name: cleanName,
      avatar: cleanAvatar,
      isAdmin: isOwnerSession,
      isGuest,
      ready: isOwnerSession,
      online: true,
      joinedAt: now,
      reconnectToken: generateReconnectToken(),
      socketId
    };

    targetRoom.players.push(newPlayer);
    syncToolboxSeats(targetRoom);
    targetRoom.updatedAt = now;
    this.socketToPlayer.set(socketId, {
      roomId: targetRoom.roomId,
      playerId: newPlayer.id
    });

    return {
      ok: true,
      room: targetRoom,
      replacedSocketId: null,
      detachedRoom,
      result: {
        roomId: targetRoom.roomId,
        playerId: newPlayer.id,
        reconnectToken: newPlayer.reconnectToken,
        snapshot: this.buildSnapshotForPlayer(targetRoom, newPlayer.id, {
          isAdminSessionValid: isOwnerSession
        })
      }
    };
  }

  private detachSocket(socketId: string): RoomRecord | null {
    const screenRoomId = this.socketToScreen.get(socketId);
    if (screenRoomId) {
      this.socketToScreen.delete(socketId);
      const screenRoom = this.rooms.get(screenRoomId);
      if (screenRoom) {
        screenRoom.screenSockets.delete(socketId);
        return screenRoom;
      }
      return null;
    }

    const binding = this.socketToPlayer.get(socketId);
    if (!binding) return null;
    this.socketToPlayer.delete(socketId);

    const room = this.rooms.get(binding.roomId);
    if (!room) return null;

    const player = room.players.find((p) => p.id === binding.playerId);
    if (player && player.socketId === socketId) {
      player.socketId = null;
      player.online = false;
      room.updatedAt = Date.now();
    }
    return room;
  }

  joinScreen(params: {
    payload: JoinScreenPayload;
    socketId: string;
    session?: RoomSessionContext;
    siteHidden?: boolean;
  }):
    | {
        ok: true;
        room: RoomRecord;
        detachedRoom?: RoomRecord | null;
        result: JoinScreenSuccess;
      }
    | RoomOperationError {
    const { payload, socketId, session, siteHidden = false } = params;

    let targetRoom: RoomRecord | undefined;
    if (payload.roomId) {
      targetRoom = this.rooms.get(payload.roomId);
    } else if (payload.inviteCode) {
      const rid = this.inviteIndex.get(payload.inviteCode.trim());
      if (rid) targetRoom = this.rooms.get(rid);
    }

    if (!targetRoom) {
      return { ok: false, error: '房间不存在或已解散', code: 'ROOM_NOT_FOUND' };
    }

    const isOwnerSession = Boolean(
      session?.valid && session.userId && session.userId === targetRoom.ownerUserId
    );
    const providedToken = typeof payload.screenToken === 'string' ? payload.screenToken.trim() : '';
    const hasValidScreenToken =
      providedToken.length > 0 && verifyRoomPassword(targetRoom.screenToken, providedToken);

    if (!isOwnerSession && !hasValidScreenToken) {
      if (providedToken.length > 0) {
        return {
          ok: false,
          error: '公屏直连令牌已失效，请重新扫码投屏',
          code: 'INVALID_SCREEN_TOKEN'
        };
      }
      if (siteHidden && !session?.valid) {
        return {
          ok: false,
          error: '请使用房主提供的公屏直连二维码或先登录账号',
          code: 'AUTH_REQUIRED'
        };
      }
      if (targetRoom.roomPassword) {
        const providedPwd =
          typeof payload.roomPassword === 'string' ? payload.roomPassword.trim() : '';
        if (!providedPwd) {
          return {
            ok: false,
            error: '该房间已开启密码保护，请输入房间密码后连接公屏',
            code: 'PASSWORD_REQUIRED'
          };
        }
        if (!verifyRoomPassword(targetRoom.roomPassword, providedPwd)) {
          return {
            ok: false,
            error: '房间密码不正确，请核对后重试',
            code: 'INVALID_ROOM_PASSWORD'
          };
        }
      }
    }

    const prevRoom = this.detachSocket(socketId);
    const detachedRoom = prevRoom && prevRoom.roomId !== targetRoom.roomId ? prevRoom : null;

    if (
      !targetRoom.screenSockets.has(socketId) &&
      targetRoom.screenSockets.size >= MAX_SCREENS_PER_ROOM
    ) {
      return {
        ok: false,
        error: `单个房间最多同时连接 ${MAX_SCREENS_PER_ROOM} 块公屏`,
        code: 'TOO_MANY_SCREENS'
      };
    }

    targetRoom.screenSockets.add(socketId);
    this.socketToScreen.set(socketId, targetRoom.roomId);
    targetRoom.updatedAt = Date.now();

    return {
      ok: true,
      room: targetRoom,
      detachedRoom,
      result: {
        roomId: targetRoom.roomId,
        screenId: socketId,
        snapshot: this.buildSnapshotForScreen(targetRoom)
      }
    };
  }

  resetScreenToken(
    socketId: string,
    hasOwnerSession = true
  ):
    | { ok: true; room: RoomRecord; screenToken: string; revokedSocketIds: string[] }
    | RoomOperationError {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;

    const nextToken = generateReconnectToken();
    ctx.room.screenToken = nextToken;
    const revokedSocketIds = [...ctx.room.screenSockets];
    for (const sid of revokedSocketIds) {
      this.socketToScreen.delete(sid);
    }
    ctx.room.screenSockets.clear();
    ctx.room.updatedAt = Date.now();

    return {
      ok: true,
      room: ctx.room,
      screenToken: nextToken,
      revokedSocketIds
    };
  }

  handleDisconnect(socketId: string): RoomRecord | null {
    return this.detachSocket(socketId);
  }

  getSocketBinding(socketId: string): { room: RoomRecord; player: PlayerRecord } | null {
    const binding = this.socketToPlayer.get(socketId);
    if (!binding) return null;
    const room = this.rooms.get(binding.roomId);
    if (!room) return null;
    const player = room.players.find((p) => p.id === binding.playerId);
    if (!player) return null;
    return { room, player };
  }

  updateProfile(socketId: string, name: string, avatar: string): RoomActionOutcome {
    const ctx = this.getSocketBinding(socketId);
    if (!ctx) {
      return { ok: false, error: '未加入任何房间', code: 'NOT_IN_ROOM' };
    }
    const trimmedName = typeof name === 'string' ? name.trim().slice(0, 16) : '';
    if (!trimmedName) {
      return { ok: false, error: '昵称不能为空', code: 'INVALID_NAME' };
    }
    ctx.player.name = trimmedName;
    const trimmedAvatar = typeof avatar === 'string' ? avatar.trim().slice(0, 8) : '';
    if (trimmedAvatar) {
      ctx.player.avatar = trimmedAvatar;
    }
    ctx.room.updatedAt = Date.now();
    return { ok: true, room: ctx.room };
  }

  toggleReady(socketId: string, ready: boolean): RoomActionOutcome {
    const ctx = this.getSocketBinding(socketId);
    if (!ctx) {
      return { ok: false, error: '未加入任何房间', code: 'NOT_IN_ROOM' };
    }
    if (ctx.room.phase !== 'lobby') {
      return { ok: false, error: '游戏进行中无法切换准备状态', code: 'INVALID_PHASE' };
    }
    ctx.player.ready = ready;
    ctx.room.updatedAt = Date.now();
    return { ok: true, room: ctx.room };
  }

  private requireAdmin(
    socketId: string,
    hasOwnerSession = true
  ): { room: RoomRecord; player: PlayerRecord } | RoomOperationError {
    const ctx = this.getSocketBinding(socketId);
    if (!ctx) {
      return { ok: false, error: '未加入任何房间', code: 'NOT_IN_ROOM' };
    }
    if (!ctx.player.isAdmin) {
      return { ok: false, error: '仅房主可执行此操作', code: 'FORBIDDEN' };
    }
    if (!hasOwnerSession) {
      return { ok: false, error: '登录态已失效，请重新登录', code: 'ADMIN_SESSION_EXPIRED' };
    }
    return ctx;
  }

  updateConfig(
    socketId: string,
    config: Record<string, unknown>,
    hasOwnerSession = true
  ): RoomActionOutcome {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;
    if (ctx.room.phase !== 'lobby') {
      return { ok: false, error: '请先返回大厅再修改参数', code: 'INVALID_PHASE' };
    }
    const mod = getGameModule(ctx.room.gameId);
    const merged = { ...ctx.room.gameConfig, ...config };
    if (ctx.room.gameId === 'wavelength' && 'rounds' in config && !('roundMode' in config)) {
      merged.roundMode = 'manual';
    }
    const parsed = mod.configSchema.safeParse(merged);
    if (!parsed.success) {
      return { ok: false, error: '参数格式不符合要求', code: 'INVALID_CONFIG' };
    }
    ctx.room.gameConfig = parsed.data as Record<string, unknown>;
    if (ctx.room.partySession?.status === 'active') {
      const currentStep = ctx.room.partySession.steps[ctx.room.partySession.currentStepIndex];
      if (
        currentStep &&
        currentStep.gameId === ctx.room.gameId &&
        currentStep.status === 'pending'
      ) {
        currentStep.config = { ...ctx.room.gameConfig };
        currentStep.minPlayers = resolveEffectiveMinPlayers(currentStep.gameId, currentStep.config);
      }
    }
    // 出题使用的是提交时的参数，配置变更后旧结果不得用于新局
    ctx.room.sessionEpoch += 1;
    ctx.room.updatedAt = Date.now();
    return { ok: true, room: ctx.room };
  }

  updateEntryPolicy(
    socketId: string,
    entryPolicy: RoomEntryPolicy,
    hasOwnerSession = true
  ): RoomActionOutcome {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;
    if (ctx.room.phase !== 'lobby') {
      return { ok: false, error: '请先返回大厅再调整游客权限', code: 'INVALID_PHASE' };
    }
    const nextPolicy: RoomEntryPolicy = entryPolicy === 'registered' ? 'registered' : 'guest';
    if (nextPolicy === 'guest' && !ctx.room.roomPassword) {
      return {
        ok: false,
        error: '必须先开启房间密码，才能允许游客加入',
        code: 'PASSWORD_REQUIRED_FOR_GUEST'
      };
    }
    ctx.room.entryPolicy = nextPolicy;
    ctx.room.updatedAt = Date.now();
    return {
      ok: true,
      room: ctx.room,
      toast: {
        level: 'info',
        message:
          ctx.room.entryPolicy === 'registered'
            ? '已关闭「允许游客」（仅注册玩家可进）'
            : '已开启「允许游客」'
      }
    };
  }

  updatePassword(
    socketId: string,
    password: string | null,
    hasOwnerSession = true
  ): RoomActionOutcome {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;
    const normalized = normalizeRoomPassword(password);
    if (!normalized.ok) {
      return { ok: false, error: normalized.error, code: 'INVALID_ROOM_PASSWORD' };
    }
    const hadPassword = Boolean(ctx.room.roomPassword);
    ctx.room.roomPassword = normalized.value;
    let autoDisabledGuest = false;
    if (!normalized.value && ctx.room.entryPolicy === 'guest') {
      ctx.room.entryPolicy = 'registered';
      autoDisabledGuest = true;
    }
    ctx.room.updatedAt = Date.now();
    const message = normalized.value
      ? hadPassword
        ? '已更新房间密码'
        : '已开启房间密码'
      : autoDisabledGuest
        ? '已关闭房间密码，并自动关闭「允许游客」（仅注册玩家可进）'
        : '已关闭房间密码';
    return {
      ok: true,
      room: ctx.room,
      toast: {
        level: 'info',
        message
      }
    };
  }

  switchGame(
    socketId: string,
    gameId: GameId,
    config?: Record<string, unknown>,
    hasOwnerSession = true
  ): RoomActionOutcome {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;
    if (!isValidGameId(gameId)) {
      return { ok: false, error: '未知游戏类型', code: 'INVALID_GAME' };
    }
    const mod = getGameModule(gameId);
    const parsed = mod.configSchema.safeParse(config ?? mod.defaultConfig);
    if (!parsed.success) {
      return { ok: false, error: '目标游戏参数无效', code: 'INVALID_CONFIG' };
    }

    this.onBeforeRoomReset?.(ctx.room);
    finalizePartyStepOnReset(ctx.room);
    ctx.room.gameId = gameId;
    ctx.room.gameConfig = parsed.data as Record<string, unknown>;
    ctx.room.phase = 'lobby';
    ctx.room.gameState = null;
    ctx.room.activeStagePenalty = null;
    ctx.room.currentMatchId = null;
    ctx.room.currentMatchStartedAt = null;
    ctx.room.currentMatchRecorded = false;
    ctx.room.currentMatchPartySessionId = null;
    ctx.room.currentMatchPartyStepId = null;
    ctx.room.sessionEpoch += 1;
    for (const p of ctx.room.players) {
      p.ready = p.isAdmin;
    }
    ctx.room.updatedAt = Date.now();

    return {
      ok: true,
      room: ctx.room,
      toast: { level: 'info', message: `房主已将游戏切换为《${mod.meta.name}》` }
    };
  }

  toggleLock(socketId: string, locked: boolean, hasOwnerSession = true): RoomActionOutcome {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;
    ctx.room.locked = locked;
    ctx.room.updatedAt = Date.now();
    return {
      ok: true,
      room: ctx.room,
      toast: {
        level: 'info',
        message: locked ? '房间已锁定，新玩家无法通过邀请链接加入' : '房间已解锁'
      }
    };
  }

  resetInvite(
    socketId: string,
    hasOwnerSession = true
  ): { ok: true; room: RoomRecord; inviteCode: string } | RoomOperationError {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;

    this.inviteIndex.delete(ctx.room.inviteCode);
    const nextCode = this.allocateUniqueInviteCode();
    ctx.room.inviteCode = nextCode;
    this.inviteIndex.set(nextCode, ctx.room.roomId);
    ctx.room.updatedAt = Date.now();

    return { ok: true, room: ctx.room, inviteCode: nextCode };
  }

  kickPlayer(socketId: string, targetPlayerId: string, hasOwnerSession = true): RoomActionOutcome {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;

    if (ctx.room.phase === 'playing' && ctx.room.gameId !== 'party-toolbox') {
      return {
        ok: false,
        error: '对局中需要保留玩家座位，请先返回大厅再移出',
        code: 'GAME_IN_PROGRESS'
      };
    }
    if (ctx.player.id === targetPlayerId) {
      return { ok: false, error: '不能踢出自己', code: 'CANNOT_KICK_SELF' };
    }
    const idx = ctx.room.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) {
      return { ok: false, error: '目标玩家不在房间内', code: 'PLAYER_NOT_FOUND' };
    }

    const [removed] = ctx.room.players.splice(idx, 1);
    if (ctx.room.activeStagePenalty?.targetPlayerId === targetPlayerId) {
      ctx.room.activeStagePenalty = null;
    }
    syncToolboxSeats(ctx.room);
    const kickedSocketId = removed?.socketId ?? null;
    if (kickedSocketId) {
      this.socketToPlayer.delete(kickedSocketId);
    }
    ctx.room.updatedAt = Date.now();

    return {
      ok: true,
      room: ctx.room,
      kickedSocketId,
      toast: {
        level: 'info',
        message: `玩家「${removed?.name ?? '未知'}」已被移出房间`
      }
    };
  }

  validateAdminCanStart(
    socketId: string,
    hasOwnerSession = true
  ): { ok: true; room: RoomRecord } | RoomOperationError {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;

    const mod = getGameModule(ctx.room.gameId);
    const activePlayers = ctx.room.players;
    const minPlayers = resolveEffectiveMinPlayers(ctx.room.gameId, ctx.room.gameConfig);
    if (activePlayers.length < minPlayers) {
      return {
        ok: false,
        error: `《${mod.meta.name}》至少需要 ${minPlayers} 名玩家`,
        code: 'NOT_ENOUGH_PLAYERS'
      };
    }
    if (activePlayers.length > mod.meta.maxPlayers) {
      return {
        ok: false,
        error: `《${mod.meta.name}》最多支持 ${mod.meta.maxPlayers} 名玩家`,
        code: 'TOO_MANY_PLAYERS'
      };
    }
    if (ctx.room.gameId !== 'party-toolbox') {
      const offline = activePlayers.find((player) => !player.online);
      if (offline) {
        return {
          ok: false,
          error: `「${offline.name}」已离线，请等待重连或在大厅移出后再开始`,
          code: 'PLAYER_OFFLINE'
        };
      }
    }
    return { ok: true, room: ctx.room };
  }

  private launchGame(room: RoomRecord, seed?: unknown, toastMessage?: string): RoomActionOutcome {
    this.onBeforeRoomReset?.(room);
    finalizePartyStepOnReset(room);
    const mod = getGameModule(room.gameId);
    const now = Date.now();

    if (room.gameId === 'undercover') {
      seed = {
        ...(seed && typeof seed === 'object' ? seed : {}),
        recentChallenges: room.usedUndercoverChallenges
      };
    }

    if (room.gameId === 'wavelength') {
      seed = {
        ...(seed && typeof seed === 'object' ? seed : {}),
        used: room.usedWavelengthSpectrums
      };
    }

    if (
      room.gameId === 'party-toolbox' ||
      room.gameId === 'number-bomb' ||
      room.gameId === 'truth-or-dare'
    ) {
      seed = {
        ...(seed && typeof seed === 'object' ? seed : {}),
        penaltyPool: {
          usedPenaltyIds: room.usedPenaltyIds,
          customPenalties: room.customPenalties,
          nonAlcohol: room.penaltyNonAlcohol
        }
      };
    }

    if (seed && typeof seed === 'object') {
      if (room.gameId === 'undercover') {
        const s = seed as { civilianWord?: unknown; undercoverWord?: unknown; groupKey?: unknown };
        if (typeof s.groupKey === 'string' && s.groupKey.trim()) {
          addToBoundedSet(room.usedWordPairKeys, s.groupKey.trim());
        }
        if (typeof s.civilianWord === 'string' && typeof s.undercoverWord === 'string') {
          addToBoundedSet(room.usedWordPairKeys, makePairKey(s.civilianWord, s.undercoverWord));
          room.usedWordTerms = [...room.usedWordTerms, s.civilianWord, s.undercoverWord].slice(-40);
        }
      } else if (room.gameId === 'taboo-head') {
        const s = seed as { cards?: Array<{ content?: unknown }> };
        if (Array.isArray(s.cards)) {
          for (const card of s.cards) {
            if (typeof card?.content === 'string' && card.content.trim()) {
              addToBoundedSet(room.usedTabooCards, card.content.trim());
            }
          }
        }
      } else if (room.gameId === 'fake-artist') {
        const s = seed as { word?: unknown; fakeWord?: unknown };
        for (const word of [s.word, s.fakeWord]) {
          if (typeof word === 'string' && word.trim()) {
            addToBoundedSet(room.usedFakeArtistWords, word.trim());
          }
        }
      } else if (
        room.gameId === 'most-likely' ||
        room.gameId === 'minority-night' ||
        room.gameId === 'duo-sync' ||
        room.gameId === 'who-said-it' ||
        room.gameId === 'tall-tales' ||
        room.gameId === 'secret-missions'
      ) {
        const s = seed as {
          items?: Array<{ text?: unknown; prompt?: unknown; title?: unknown }>;
        };
        if (Array.isArray(s.items)) {
          for (const item of s.items) {
            const key =
              typeof item?.text === 'string'
                ? item.text.trim()
                : typeof item?.prompt === 'string'
                  ? item.prompt.trim()
                  : typeof item?.title === 'string'
                    ? item.title.trim()
                    : '';
            if (key) {
              addToBoundedSet(room.usedLightPartyPrompts, key, 200);
            }
          }
        }
      }
    }

    room.activeStagePenalty = null;
    room.gameState = mod.createInitialState({
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isAdmin: p.isAdmin
      })),
      config: room.gameConfig,
      now,
      seed
    });
    if (room.gameId === 'wavelength') {
      const state = room.gameState as WavelengthServerState;
      addToBoundedSet(room.usedWavelengthSpectrums, wavelengthSpectrumKey(state.currentSpectrum));
    }
    room.phase = 'playing';
    room.currentMatchId = generateRecordId();
    room.currentMatchStartedAt = now;
    room.currentMatchRecorded = false;
    room.currentMatchPartySessionId = null;
    room.currentMatchPartyStepId = null;
    if (room.partySession?.status === 'active') {
      const currentStep = room.partySession.steps[room.partySession.currentStepIndex];
      if (currentStep && currentStep.gameId === room.gameId) {
        currentStep.status = 'playing';
        currentStep.matchIds.push(room.currentMatchId);
        currentStep.replayCount = Math.max(0, currentStep.matchIds.length - 1);
        room.currentMatchPartySessionId = room.partySession.sessionId;
        room.currentMatchPartyStepId = currentStep.stepId;
      }
    }
    room.sessionEpoch += 1;
    room.updatedAt = now;

    let message = toastMessage ?? `《${mod.meta.name}》已开始！`;
    if (room.gameId === 'undercover') {
      room.usedUndercoverChallenges = (room.gameState as UndercoverServerState).challengeHistory;
      const config = room.gameConfig as UndercoverConfig;
      const actual = resolveUndercoverRoleCounts(room.players.length, config);
      if (
        actual.undercoverCount !== config.undercoverCount ||
        actual.blankCount !== config.blankCount
      ) {
        message += ` 已按人数调整为 ${actual.undercoverCount} 名卧底、${actual.blankCount} 名白板`;
      }
    }
    return { ok: true, room, toast: { level: 'success', message } };
  }

  startGame(
    socketId: string,
    seed?: unknown,
    hasOwnerSession = true,
    expected?: { epoch?: number; gameId?: GameId }
  ): RoomActionOutcome {
    const check = this.validateAdminCanStart(socketId, hasOwnerSession);
    if (!check.ok) return check;
    if (
      (expected?.epoch !== undefined && check.room.sessionEpoch !== expected.epoch) ||
      (expected?.gameId !== undefined && check.room.gameId !== expected.gameId)
    ) {
      return { ok: false, error: '房间状态已变更，请重试', code: 'STALE_ACTION' };
    }
    return this.launchGame(check.room, seed);
  }

  restartGame(
    socketId: string,
    seed?: unknown,
    hasOwnerSession = true,
    expected?: { epoch?: number; gameId?: GameId }
  ): RoomActionOutcome {
    const check = this.validateAdminCanStart(socketId, hasOwnerSession);
    if (!check.ok) return check;
    if (
      (expected?.epoch !== undefined && check.room.sessionEpoch !== expected.epoch) ||
      (expected?.gameId !== undefined && check.room.gameId !== expected.gameId)
    ) {
      return { ok: false, error: '房间状态已变更，请重试', code: 'STALE_ACTION' };
    }
    const mod = getGameModule(check.room.gameId);
    return this.launchGame(check.room, seed, `《${mod.meta.name}》新一局已开始！`);
  }

  returnToLobby(socketId: string, hasOwnerSession = true): RoomActionOutcome {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;

    this.onBeforeRoomReset?.(ctx.room);
    finalizePartyStepOnReset(ctx.room);
    ctx.room.phase = 'lobby';
    ctx.room.gameState = null;
    ctx.room.activeStagePenalty = null;
    ctx.room.currentMatchId = null;
    ctx.room.currentMatchStartedAt = null;
    ctx.room.currentMatchRecorded = false;
    ctx.room.currentMatchPartySessionId = null;
    ctx.room.currentMatchPartyStepId = null;
    ctx.room.sessionEpoch += 1;
    for (const p of ctx.room.players) {
      p.ready = p.isAdmin;
    }
    ctx.room.updatedAt = Date.now();

    return {
      ok: true,
      room: ctx.room,
      toast: { level: 'info', message: '已返回房间大厅' }
    };
  }

  private resetRoomToStepLobby(
    room: RoomRecord,
    step: PartyQueueStepRecord,
    discardCurrent = false
  ): void {
    if (discardCurrent) {
      room.currentMatchRecorded = true;
    }
    this.onBeforeRoomReset?.(room);
    finalizePartyStepOnReset(room, discardCurrent);
    room.gameId = step.gameId;
    room.gameConfig = { ...step.config };
    room.phase = 'lobby';
    room.gameState = null;
    room.activeStagePenalty = null;
    room.currentMatchId = null;
    room.currentMatchStartedAt = null;
    room.currentMatchRecorded = false;
    room.currentMatchPartySessionId = null;
    room.currentMatchPartyStepId = null;
    room.sessionEpoch += 1;
    for (const p of room.players) {
      p.ready = p.isAdmin;
    }
    room.updatedAt = Date.now();
  }

  preparePartyReplay(
    socketId: string,
    stepId: string | undefined,
    hasOwnerSession = true
  ): { ok: true; room: RoomRecord; step: PartyQueueStepRecord } | RoomOperationError {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;
    const session = ctx.room.partySession;
    if (!session || session.status !== 'active') {
      return { ok: false, error: '当前没有进行中的聚会场次', code: 'NO_ACTIVE_PARTY' };
    }
    const targetIndex = stepId
      ? session.steps.findIndex((s) => s.stepId === stepId)
      : session.currentStepIndex;
    const targetStep = session.steps[targetIndex];
    if (!targetStep) {
      return { ok: false, error: '未找到目标聚会环节', code: 'STEP_NOT_FOUND' };
    }
    if (targetStep.status === 'skipped') {
      return { ok: false, error: '已跳过的环节不能直接加赛', code: 'INVALID_STEP_STATUS' };
    }
    if (ctx.room.phase !== 'lobby' && ctx.room.gameId !== targetStep.gameId) {
      this.onBeforeRoomReset?.(ctx.room);
      finalizePartyStepOnReset(ctx.room);
      ctx.room.phase = 'lobby';
      ctx.room.gameState = null;
      ctx.room.currentMatchId = null;
      ctx.room.currentMatchStartedAt = null;
      ctx.room.currentMatchRecorded = false;
      ctx.room.currentMatchPartySessionId = null;
      ctx.room.currentMatchPartyStepId = null;
      ctx.room.sessionEpoch += 1;
    }
    session.currentStepIndex = targetIndex;
    ctx.room.gameId = targetStep.gameId;
    ctx.room.gameConfig = { ...targetStep.config };
    return { ok: true, room: ctx.room, step: targetStep };
  }

  handlePartyAction(
    socketId: string,
    payload: Exclude<PartyActionPayload, { type: 'replay' }>,
    hasOwnerSession = true
  ): RoomActionOutcome {
    const ctx = this.requireAdmin(socketId, hasOwnerSession);
    if ('ok' in ctx) return ctx;
    const room = ctx.room;
    const now = Date.now();

    if (payload.type === 'start') {
      const builtSteps: PartyQueueStepRecord[] = [];
      for (const item of payload.steps) {
        const res = buildPartyStepRecord(item);
        if (!res.ok) return res;
        builtSteps.push(res.step);
      }
      if (builtSteps.length === 0) {
        return { ok: false, error: '至少需要选择 1 个游戏环节', code: 'EMPTY_QUEUE' };
      }
      if (room.partySession && room.partySession.status === 'active') {
        room.partySession.status = 'ended';
        room.partySession.endedAt = now;
      }
      const firstStep = builtSteps[0]!;
      this.resetRoomToStepLobby(room, firstStep, false);
      const title = payload.title?.trim().slice(0, 40) || `${room.title} · 聚会模式`;
      room.partySession = {
        sessionId: generatePartySessionId(),
        title,
        presetId: payload.presetId ?? null,
        status: 'active',
        currentStepIndex: 0,
        steps: builtSteps,
        startedAt: now,
        endedAt: null
      };
      room.updatedAt = now;
      return {
        ok: true,
        room,
        toast: {
          level: 'success',
          message: `已开启聚会模式，共 ${builtSteps.length} 个环节，首项《${firstStep.gameName}》已就绪`
        }
      };
    }

    const session = room.partySession;
    if (!session || session.status !== 'active') {
      return { ok: false, error: '当前没有进行中的聚会场次', code: 'NO_ACTIVE_PARTY' };
    }

    if (payload.type === 'update-queue') {
      const existingById = new Map(session.steps.map((s) => [s.stepId, s]));
      const activeStep = session.steps[session.currentStepIndex];
      const nextSteps: PartyQueueStepRecord[] = [];
      for (const item of payload.steps) {
        const existing = item.stepId ? existingById.get(item.stepId) : undefined;
        if (
          existing &&
          (existing.status === 'playing' ||
            existing.status === 'completed' ||
            existing.status === 'skipped')
        ) {
          // 已开始或已结束的环节保留原状态和归属，不允许篡改游戏类型
          nextSteps.push({ ...existing });
          continue;
        }
        const res = buildPartyStepRecord(item, existing);
        if (!res.ok) return res;
        nextSteps.push(res.step);
      }
      if (
        activeStep &&
        activeStep.status === 'playing' &&
        !nextSteps.some((s) => s.stepId === activeStep.stepId)
      ) {
        return { ok: false, error: '正在进行中的环节不能移除', code: 'STEP_IN_PROGRESS' };
      }
      session.steps = nextSteps;
      let nextIdx = activeStep ? nextSteps.findIndex((s) => s.stepId === activeStep.stepId) : 0;
      if (nextIdx === -1) {
        nextIdx = nextSteps.findIndex((s) => s.status === 'pending');
        if (nextIdx === -1) nextIdx = Math.max(0, nextSteps.length - 1);
      }
      session.currentStepIndex = nextIdx;
      const cur = session.steps[nextIdx];
      if (room.phase === 'lobby' && cur && cur.status === 'pending') {
        room.gameId = cur.gameId;
        room.gameConfig = { ...cur.config };
        room.sessionEpoch += 1;
      }
      room.updatedAt = now;
      return {
        ok: true,
        room,
        toast: { level: 'info', message: '聚会队列已更新' }
      };
    }

    if (payload.type === 'insert') {
      if (session.steps.length >= 16) {
        return { ok: false, error: '聚会队列最多支持 16 个环节', code: 'QUEUE_FULL' };
      }
      const res = buildPartyStepRecord(payload.step);
      if (!res.ok) return res;
      const insertIndex =
        payload.index !== undefined
          ? Math.max(0, Math.min(payload.index, session.steps.length))
          : Math.min(session.currentStepIndex + 1, session.steps.length);
      session.steps.splice(insertIndex, 0, res.step);
      if (insertIndex <= session.currentStepIndex) {
        session.currentStepIndex += 1;
      }
      room.updatedAt = now;
      return {
        ok: true,
        room,
        toast: { level: 'info', message: `已插入环节《${res.step.gameName}》` }
      };
    }

    if (payload.type === 'skip') {
      const targetIndex = payload.stepId
        ? session.steps.findIndex((s) => s.stepId === payload.stepId)
        : session.currentStepIndex;
      const targetStep = session.steps[targetIndex];
      if (!targetStep) {
        return { ok: false, error: '未找到目标聚会环节', code: 'STEP_NOT_FOUND' };
      }
      if (targetStep.status === 'completed' || targetStep.status === 'skipped') {
        return { ok: false, error: '该环节已结束或已跳过', code: 'INVALID_STEP_STATUS' };
      }
      const skippingCurrent = targetIndex === session.currentStepIndex;
      if (skippingCurrent && room.phase === 'playing') {
        if (payload.discardCurrent) {
          room.currentMatchRecorded = true;
        }
        this.onBeforeRoomReset?.(room);
        finalizePartyStepOnReset(room, Boolean(payload.discardCurrent));
      }
      targetStep.status = 'skipped';

      if (skippingCurrent) {
        const nextPendingIndex = session.steps.findIndex(
          (s, idx) => idx > targetIndex && s.status === 'pending'
        );
        const fallbackPendingIndex =
          nextPendingIndex !== -1
            ? nextPendingIndex
            : session.steps.findIndex((s) => s.status === 'pending');
        if (fallbackPendingIndex !== -1) {
          session.currentStepIndex = fallbackPendingIndex;
          const nextStep = session.steps[fallbackPendingIndex]!;
          this.resetRoomToStepLobby(room, nextStep, false);
          return {
            ok: true,
            room,
            toast: {
              level: 'info',
              message: `已跳过《${targetStep.gameName}》，切换至《${nextStep.gameName}》`
            }
          };
        }
        // 已无剩余待玩环节，回到大厅保留当前队列供加赛或结束聚会
        room.phase = 'lobby';
        room.gameState = null;
        room.currentMatchId = null;
        room.currentMatchStartedAt = null;
        room.currentMatchRecorded = false;
        room.currentMatchPartySessionId = null;
        room.currentMatchPartyStepId = null;
        room.sessionEpoch += 1;
        room.updatedAt = now;
        return {
          ok: true,
          room,
          toast: {
            level: 'info',
            message: `已跳过《${targetStep.gameName}》，队列中暂无更多待玩环节`
          }
        };
      }

      room.updatedAt = now;
      return {
        ok: true,
        room,
        toast: { level: 'info', message: `已跳过队列中的《${targetStep.gameName}》` }
      };
    }

    if (payload.type === 'advance') {
      let targetIndex: number;
      if (payload.targetStepId) {
        targetIndex = session.steps.findIndex((s) => s.stepId === payload.targetStepId);
      } else {
        targetIndex = session.steps.findIndex(
          (s, idx) => idx > session.currentStepIndex && s.status === 'pending'
        );
        if (targetIndex === -1) {
          targetIndex = session.steps.findIndex(
            (s, idx) => idx !== session.currentStepIndex && s.status === 'pending'
          );
        }
      }
      const targetStep = session.steps[targetIndex];
      if (!targetStep) {
        return { ok: false, error: '队列中已无下一个待玩环节', code: 'NO_NEXT_STEP' };
      }
      if (targetStep.status === 'skipped') {
        return { ok: false, error: '目标环节已跳过', code: 'INVALID_STEP_STATUS' };
      }
      session.currentStepIndex = targetIndex;
      this.resetRoomToStepLobby(room, targetStep, Boolean(payload.discardCurrent));
      return {
        ok: true,
        room,
        toast: {
          level: 'info',
          message: `已切换至下一环节《${targetStep.gameName}》，确认人数后即可开始`
        }
      };
    }

    // payload.type === 'end'
    if (room.phase === 'playing') {
      if (payload.discardCurrent) {
        room.currentMatchRecorded = true;
      }
      this.onBeforeRoomReset?.(room);
      finalizePartyStepOnReset(room, Boolean(payload.discardCurrent));
      room.phase = 'lobby';
      room.gameState = null;
      room.currentMatchId = null;
      room.currentMatchStartedAt = null;
      room.currentMatchRecorded = false;
      room.currentMatchPartySessionId = null;
      room.currentMatchPartyStepId = null;
      room.sessionEpoch += 1;
      for (const p of room.players) {
        p.ready = p.isAdmin;
      }
    }
    session.status = 'ended';
    session.endedAt = now;
    room.updatedAt = now;
    return {
      ok: true,
      room,
      toast: { level: 'success', message: '本场聚会已结束，已回归自由单局模式' }
    };
  }

  getGameActionContext(
    socketId: string
  ): { ok: true; room: RoomRecord; player: PlayerRecord } | RoomOperationError {
    const ctx = this.getSocketBinding(socketId);
    if (!ctx) {
      return { ok: false, error: '未加入任何房间', code: 'NOT_IN_ROOM' };
    }
    if (ctx.room.phase !== 'playing' || !ctx.room.gameState) {
      return { ok: false, error: '当前不在对局中', code: 'NOT_PLAYING' };
    }
    return { ok: true, room: ctx.room, player: ctx.player };
  }

  applyInternalGameAction(
    roomId: string,
    playerId: string,
    action: { type: string; payload?: unknown },
    options?: { expectedEpoch?: number; hasAdminSession?: boolean; allowEnded?: boolean }
  ): RoomActionOutcome {
    const room = this.rooms.get(roomId);
    const phaseAllowed =
      room && (room.phase === 'playing' || (options?.allowEnded && room.phase === 'ended'));
    if (!room || !phaseAllowed || !room.gameState) {
      return { ok: false, error: '对局已结束或房间不存在', code: 'NOT_PLAYING' };
    }
    if (options?.expectedEpoch !== undefined && room.sessionEpoch !== options.expectedEpoch) {
      return { ok: false, error: '房间状态已变更，请重试', code: 'STALE_ACTION' };
    }
    const actor = room.players.find((p) => p.id === playerId);
    const mod = getGameModule(room.gameId);
    const now = Date.now();
    const res = mod.reduce(room.gameState, action, {
      playerId,
      isAdmin: Boolean(actor?.isAdmin) && (options?.hasAdminSession ?? true),
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isAdmin: p.isAdmin
      })),
      now
    });

    const prevStage = (room.gameState as { stage?: unknown } | null)?.stage;
    room.gameState = res.state;
    const nextStage = (res.state as { stage?: unknown } | null)?.stage;
    if (prevStage !== nextStage) {
      room.activeStagePenalty = null;
    }
    syncRoomPenaltyPool(room);
    if (res.ended) {
      room.phase = 'ended';
      syncPartyStepOnMatchEnd(room);
    }
    // 无人在线时，定时换边等内部动作不能延长房间的空闲寿命
    if (room.players.some((p) => p.online)) room.updatedAt = now;

    return {
      ok: true,
      room,
      toast: res.toast
    };
  }

  handleGameAction(
    socketId: string,
    action: { type: string; payload?: unknown },
    hasOwnerSession = true
  ): RoomActionOutcome {
    const ctx = this.getSocketBinding(socketId);
    if (!ctx) {
      return { ok: false, error: '未加入任何房间', code: 'NOT_IN_ROOM' };
    }
    if (isStagePenaltyActionType(action.type)) {
      if (!STAGE_PENALTY_SUPPORTED_GAMES.has(ctx.room.gameId) || !ctx.room.gameState) {
        return { ok: false, error: '当前玩法不支持通用惩罚池联动', code: 'NOT_SUPPORTED' };
      }
      if (ctx.room.phase !== 'playing' && ctx.room.phase !== 'ended') {
        return { ok: false, error: '当前不在对局或结算阶段', code: 'NOT_PLAYING' };
      }
      const isValidAdmin = ctx.player.isAdmin && hasOwnerSession;
      const stageAction = action as StagePenaltyAction;
      if (stageAction.type === 'stage-penalty:draw') {
        const rawTargetId = stageAction.payload?.targetPlayerId;
        const suggestions = deriveStagePenaltySuggestions(
          ctx.room.gameId,
          ctx.room.gameState,
          ctx.room.players
        ).suggestedTargets;
        let targetId = typeof rawTargetId === 'string' && rawTargetId ? rawTargetId : '';
        if (!targetId && isValidAdmin && suggestions.length > 0) {
          targetId = suggestions[Math.floor(Math.random() * suggestions.length)]!.playerId;
        }
        const isLoneWolfCaller =
          ctx.room.gameId === 'minority-night' &&
          (
            ctx.room.gameState as {
              stage?: string;
              lastRoundSummary?: {
                loneWolfPlayerId?: string | null;
                loneWolfTargetId?: string | null;
              } | null;
            }
          )?.stage === 'round-result' &&
          (
            ctx.room.gameState as {
              lastRoundSummary?: { loneWolfPlayerId?: string | null } | null;
            }
          )?.lastRoundSummary?.loneWolfPlayerId === ctx.player.id &&
          (
            ctx.room.gameState as {
              lastRoundSummary?: { loneWolfTargetId?: string | null } | null;
            }
          )?.lastRoundSummary?.loneWolfTargetId === targetId;
        const canDraw =
          isValidAdmin || targetId === ctx.player.id || (Boolean(targetId) && isLoneWolfCaller);
        if (!canDraw) {
          return {
            ok: false,
            error: '仅房主、独狼暴击玩家或本人可发起抽罚',
            code: 'FORBIDDEN'
          };
        }
        const applied = applyStagePenaltyAction(
          {
            gameId: ctx.room.gameId,
            players: ctx.room.players.map((p) => ({ id: p.id, name: p.name })),
            usedPenaltyIds: ctx.room.usedPenaltyIds,
            customPenalties: ctx.room.customPenalties,
            nonAlcohol: ctx.room.penaltyNonAlcohol,
            activePenalty: ctx.room.activeStagePenalty,
            now: Date.now()
          },
          { type: 'stage-penalty:draw', payload: { targetPlayerId: targetId } }
        );
        if (!applied.ok) {
          return { ok: false, error: applied.error ?? '抽罚失败', code: 'ACTION_REJECTED' };
        }
        ctx.room.usedPenaltyIds = applied.usedPenaltyIds;
        ctx.room.penaltyNonAlcohol = applied.nonAlcohol;
        ctx.room.activeStagePenalty = applied.activePenalty;
        ctx.room.updatedAt = Date.now();
        return { ok: true, room: ctx.room, toast: applied.toast };
      }

      const active = ctx.room.activeStagePenalty;
      if (!active) {
        return { ok: false, error: '当前没有活跃的惩罚卡', code: 'ACTION_REJECTED' };
      }
      if (!isValidAdmin && active.targetPlayerId !== ctx.player.id) {
        return { ok: false, error: '仅房主或受罚当事人可操作惩罚卡', code: 'FORBIDDEN' };
      }
      const applied = applyStagePenaltyAction(
        {
          gameId: ctx.room.gameId,
          players: ctx.room.players.map((p) => ({ id: p.id, name: p.name })),
          usedPenaltyIds: ctx.room.usedPenaltyIds,
          customPenalties: ctx.room.customPenalties,
          nonAlcohol: ctx.room.penaltyNonAlcohol,
          activePenalty: active,
          now: Date.now()
        },
        stageAction
      );
      if (!applied.ok) {
        return { ok: false, error: applied.error ?? '操作失败', code: 'ACTION_REJECTED' };
      }
      ctx.room.usedPenaltyIds = applied.usedPenaltyIds;
      ctx.room.penaltyNonAlcohol = applied.nonAlcohol;
      ctx.room.activeStagePenalty = applied.activePenalty;
      ctx.room.updatedAt = Date.now();
      return { ok: true, room: ctx.room, toast: applied.toast };
    }

    if (ctx.room.phase !== 'playing' || !ctx.room.gameState) {
      return { ok: false, error: '当前不在对局中', code: 'NOT_PLAYING' };
    }
    if (INTERNAL_ONLY_ACTIONS[ctx.room.gameId]?.has(action.type)) {
      return { ok: false, error: '不允许执行该内部操作', code: 'FORBIDDEN_ACTION' };
    }

    if (ctx.room.gameId === 'wavelength' && action.type === 'skip-clue') {
      const state = ctx.room.gameState as WavelengthServerState;
      if (state.targetMode === 'know_me') {
        if (ctx.player.id !== state.psychicId && !(ctx.player.isAdmin && hasOwnerSession)) {
          return { ok: false, error: '仅主角或房主可跳过', code: 'FORBIDDEN' };
        }
      } else {
        if (!ctx.player.isAdmin || !hasOwnerSession) {
          return { ok: false, error: '仅房主可跳过出题', code: 'FORBIDDEN' };
        }
        if (
          state.stage !== 'clue' ||
          ctx.room.players.some((p) => p.id === state.psychicId && p.online)
        ) {
          return { ok: false, error: '仅在当前出题人离线时可跳过', code: 'INVALID_STAGE' };
        }
      }
    }

    const mod = getGameModule(ctx.room.gameId);
    const now = Date.now();
    if (ctx.room.gameId === 'number-bomb' && action.type === 'use-skill') {
      const targetPlayerId =
        action.payload && typeof action.payload === 'object'
          ? (action.payload as { targetPlayerId?: unknown }).targetPlayerId
          : undefined;
      if (typeof targetPlayerId === 'string' && targetPlayerId.length > 0) {
        const targetPlayer = ctx.room.players.find((p) => p.id === targetPlayerId);
        if (targetPlayer && !targetPlayer.online) {
          return {
            ok: false,
            error: '目标玩家当前离线，请选择在线成员',
            code: 'ACTION_REJECTED'
          };
        }
      }
    }

    const res = mod.reduce(ctx.room.gameState, action, {
      playerId: ctx.player.id,
      isAdmin: ctx.player.isAdmin && hasOwnerSession,
      players: ctx.room.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isAdmin: p.isAdmin
      })),
      now
    });

    if (res.state === ctx.room.gameState) {
      if (ctx.room.gameId === 'fake-artist' && action.type === 'submit-stroke') {
        return {
          ok: false,
          error: res.toast?.message ?? '笔画未提交，请重试',
          code: 'STROKE_REJECTED'
        };
      }
      const privateReject =
        (ctx.room.gameId === 'fake-artist' &&
          (action.type === 'submit-blind-canvas' ||
            action.type === 'submit-vote' ||
            action.type === 'submit-suspect-stroke' ||
            action.type === 'pick-best-artwork')) ||
        (ctx.room.gameId === 'number-bomb' && action.type === 'use-skill') ||
        (ctx.room.gameId === 'one-night-werewolf' && action.type === 'submit-claim') ||
        (ctx.room.gameId === 'party-toolbox' &&
          (action.type === 'cast-vote' || action.type === 'retract-vote'));
      if (
        privateReject &&
        res.toast &&
        (res.toast.level === 'error' || res.toast.level === 'warn')
      ) {
        return {
          ok: false,
          error: res.toast.message,
          code: 'ACTION_REJECTED'
        };
      }
    }
    if (ctx.room.gameId === 'wavelength') {
      const before = ctx.room.gameState as WavelengthServerState;
      const after = res.state as WavelengthServerState;
      if (after.nextSpectrumCursor !== before.nextSpectrumCursor) {
        addToBoundedSet(
          ctx.room.usedWavelengthSpectrums,
          wavelengthSpectrumKey(after.currentSpectrum)
        );
      }
    }
    if (ctx.room.gameId === 'undercover') {
      ctx.room.usedUndercoverChallenges = (res.state as UndercoverServerState).challengeHistory;
    }
    const isStealthPrivateAction =
      !res.ended &&
      ((ctx.room.gameId === 'one-night-werewolf' && action.type === 'night-action') ||
        (ctx.room.gameId === 'undercover' &&
          (action.type === 'submit-eliminated-prediction' ||
            (action.type === 'submit-blank-guess' &&
              (res.state as UndercoverServerState).stage === 'elimination-window'))));
    const prevHandleStage = (ctx.room.gameState as { stage?: unknown } | null)?.stage;
    ctx.room.gameState = res.state;
    const nextHandleStage = (res.state as { stage?: unknown } | null)?.stage;
    if (prevHandleStage !== nextHandleStage) {
      ctx.room.activeStagePenalty = null;
    }
    syncRoomPenaltyPool(ctx.room);
    if (res.ended) {
      ctx.room.phase = 'ended';
      syncPartyStepOnMatchEnd(ctx.room);
    }
    if (!isStealthPrivateAction) {
      ctx.room.updatedAt = now;
    }

    return {
      ok: true,
      room: ctx.room,
      toast: res.toast
    };
  }

  closeRoomByAdmin(roomId: string): { room: RoomRecord; socketIds: string[] } | null {
    const existing = this.rooms.get(roomId);
    if (!existing) return null;
    const socketIds = existing.players
      .map((p) => p.socketId)
      .filter((id): id is string => Boolean(id));
    this.deleteRoomInternal(roomId);
    return { room: existing, socketIds };
  }

  closeRoomByActor(
    roomId: string,
    actor: { userId: string; role: UserRole }
  ):
    | { status: 'closed'; room: RoomRecord; socketIds: string[] }
    | { status: 'not_found' }
    | { status: 'forbidden' } {
    const existing = this.rooms.get(roomId);
    if (!existing) {
      return { status: 'not_found' };
    }
    if (existing.ownerUserId !== actor.userId && actor.role !== 'admin') {
      return { status: 'forbidden' };
    }
    const socketIds = existing.players
      .map((p) => p.socketId)
      .filter((id): id is string => Boolean(id));
    this.deleteRoomInternal(roomId);
    return { status: 'closed', room: existing, socketIds };
  }

  buildSnapshotForPlayer(
    room: RoomRecord,
    playerId: string,
    options?: { isAdminSessionValid?: boolean }
  ): RoomPublicSnapshot {
    const target = room.players.find((p) => p.id === playerId);
    const isSelfAdmin = Boolean(target?.isAdmin) && (options?.isAdminSessionValid ?? true);
    const mod = getGameModule(room.gameId);

    const registeredIds = room.players
      .filter((p) => !p.isGuest && typeof p.userId === 'string' && p.userId.length > 0)
      .map((p) => p.userId as string);
    const avatarVersions =
      registeredIds.length > 0 && this.getAvatarVersions
        ? this.getAvatarVersions(registeredIds)
        : {};

    const publicPlayers: PlayerPublic[] = room.players.map((p) => ({
      id: p.id,
      userId: p.isGuest ? null : p.userId,
      name: p.name,
      avatar: p.avatar,
      avatarVersion: !p.isGuest && p.userId ? (avatarVersions[p.userId] ?? 0) : 0,
      isAdmin: p.isAdmin,
      isGuest: p.isGuest,
      ready: p.ready,
      online: p.online,
      joinedAt: p.joinedAt
    }));

    const partySession: PartySessionSnapshot | null = room.partySession
      ? {
          sessionId: room.partySession.sessionId,
          title: room.partySession.title,
          presetId: room.partySession.presetId,
          status: room.partySession.status,
          currentStepIndex: room.partySession.currentStepIndex,
          steps: room.partySession.steps.map((step): PartyQueueStepSnapshot => ({
            stepId: step.stepId,
            gameId: step.gameId,
            gameName: step.gameName,
            ...(step.label ? { label: step.label } : {}),
            config: sanitizeGameConfigForPlayer(step.gameId, step.config, isSelfAdmin),
            status: step.status,
            matchIds: [...step.matchIds],
            replayCount: step.replayCount,
            minPlayers: step.minPlayers,
            maxPlayers: step.maxPlayers
          })),
          startedAt: room.partySession.startedAt,
          endedAt: room.partySession.endedAt
        }
      : null;

    return {
      roomId: room.roomId,
      title: room.title,
      phase: room.phase,
      locked: room.locked,
      hasPassword: Boolean(room.roomPassword),
      ...(isSelfAdmin ? { roomPassword: room.roomPassword } : {}),
      entryPolicy: room.entryPolicy,
      ownerUserId: room.ownerUserId,
      ownerName: room.ownerName,
      gameId: room.gameId,
      gameConfig: sanitizeGameConfigForPlayer(room.gameId, room.gameConfig, isSelfAdmin),
      players: publicPlayers,
      selfPlayerId: playerId,
      isSelfAdmin,
      screenCount: room.screenSockets.size,
      ...(isSelfAdmin ? { inviteCode: room.inviteCode, screenToken: room.screenToken } : {}),
      gameState: (() => {
        if (!room.gameState) return null;
        const projected = mod.projectState(room.gameState, playerId);
        if (
          STAGE_PENALTY_SUPPORTED_GAMES.has(room.gameId) &&
          projected &&
          typeof projected === 'object'
        ) {
          const suggestions = deriveStagePenaltySuggestions(
            room.gameId,
            room.gameState,
            room.players
          );
          const stagePenalty: StagePenaltyClientState = {
            activePenalty: room.activeStagePenalty,
            nonAlcohol: room.penaltyNonAlcohol,
            triggerTitle: suggestions.triggerTitle,
            suggestedTargets: suggestions.suggestedTargets
          };
          return { ...(projected as Record<string, unknown>), stagePenalty };
        }
        return projected;
      })(),
      partySession,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt
    };
  }

  buildSnapshotForScreen(room: RoomRecord): RoomPublicSnapshot {
    const mod = getGameModule(room.gameId);

    const registeredIds = room.players
      .filter((p) => !p.isGuest && typeof p.userId === 'string' && p.userId.length > 0)
      .map((p) => p.userId as string);
    const avatarVersions =
      registeredIds.length > 0 && this.getAvatarVersions
        ? this.getAvatarVersions(registeredIds)
        : {};

    const publicPlayers: PlayerPublic[] = room.players.map((p) => ({
      id: p.id,
      userId: p.isGuest ? null : p.userId,
      name: p.name,
      avatar: p.avatar,
      avatarVersion: !p.isGuest && p.userId ? (avatarVersions[p.userId] ?? 0) : 0,
      isAdmin: p.isAdmin,
      isGuest: p.isGuest,
      ready: p.ready,
      online: p.online,
      joinedAt: p.joinedAt
    }));

    const partySession: PartySessionSnapshot | null = room.partySession
      ? {
          sessionId: room.partySession.sessionId,
          title: room.partySession.title,
          presetId: room.partySession.presetId,
          status: room.partySession.status,
          currentStepIndex: room.partySession.currentStepIndex,
          steps: room.partySession.steps.map((step): PartyQueueStepSnapshot => ({
            stepId: step.stepId,
            gameId: step.gameId,
            gameName: step.gameName,
            ...(step.label ? { label: step.label } : {}),
            config: sanitizeGameConfigForPlayer(step.gameId, step.config, false),
            status: step.status,
            matchIds: [...step.matchIds],
            replayCount: step.replayCount,
            minPlayers: step.minPlayers,
            maxPlayers: step.maxPlayers
          })),
          startedAt: room.partySession.startedAt,
          endedAt: room.partySession.endedAt
        }
      : null;

    const rawProjected = room.gameState
      ? sanitizeProjectedStateForPublicScreen(
          room.gameId,
          mod.projectState(room.gameState, PUBLIC_SCREEN_VIEWER_ID)
        )
      : null;
    const projected = (() => {
      if (
        rawProjected &&
        typeof rawProjected === 'object' &&
        room.gameState &&
        STAGE_PENALTY_SUPPORTED_GAMES.has(room.gameId)
      ) {
        const suggestions = deriveStagePenaltySuggestions(
          room.gameId,
          room.gameState,
          room.players
        );
        const stagePenalty: StagePenaltyClientState = {
          activePenalty: room.activeStagePenalty,
          nonAlcohol: room.penaltyNonAlcohol,
          triggerTitle: suggestions.triggerTitle,
          suggestedTargets: suggestions.suggestedTargets
        };
        return { ...(rawProjected as Record<string, unknown>), stagePenalty };
      }
      return rawProjected;
    })();

    return {
      roomId: room.roomId,
      title: room.title,
      phase: room.phase,
      locked: room.locked,
      hasPassword: Boolean(room.roomPassword),
      entryPolicy: room.entryPolicy,
      ownerUserId: room.ownerUserId,
      ownerName: room.ownerName,
      gameId: room.gameId,
      gameConfig: sanitizeGameConfigForPlayer(room.gameId, room.gameConfig, false),
      players: publicPlayers,
      selfPlayerId: '',
      isSelfAdmin: false,
      isPublicScreen: true,
      screenCount: room.screenSockets.size,
      ...(room.phase === 'lobby' ? { inviteCode: room.inviteCode } : {}),
      gameState: projected,
      partySession,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt
    };
  }
}
