import { timingSafeEqual } from 'node:crypto';
import {
  generateRandomNickname,
  pickRandomAvatar,
  type AdminRoomSummary,
  type GameId,
  type InviteCheckResponse,
  type JoinRoomPayload,
  type JoinRoomSuccess,
  type PlayerPublic,
  type RoomEntryPolicy,
  type RoomPhase,
  type RoomPublicSnapshot,
  type UserRole
} from '@xigames/shared';
import {
  getGameModule,
  syncToolboxWheelPlayers,
  type PartyToolboxServerState,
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
  gameId: GameId;
  gameConfig: Record<string, unknown>;
  players: PlayerRecord[];
  gameState: unknown;
  sessionEpoch: number;
  currentMatchId: string | null;
  currentMatchStartedAt: number | null;
  currentMatchRecorded: boolean;
  usedWordPairKeys: Set<string>;
  usedWordTerms: string[];
  usedUndercoverChallenges: string[];
  usedTruthOrDarePrompts: Set<string>;
  usedTabooCards: Set<string>;
  usedCodenamesWords: Set<string>;
  usedFakeArtistWords: Set<string>;
  usedWavelengthSpectrums: Set<string>;
  usedPenaltyIds: string[];
  customPenalties: string[];
  penaltyNonAlcohol: boolean;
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
  codenames: new Set(['commit-clue', 'timeout-turn']),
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

export class RoomManager {
  private readonly rooms = new Map<string, RoomRecord>();
  private readonly inviteIndex = new Map<string, string>();
  private readonly socketToPlayer = new Map<string, { roomId: string; playerId: string }>();
  private readonly cleanupTimer: NodeJS.Timeout;
  private readonly onRoomDeleted?: (roomId: string, socketIds: string[], room: RoomRecord) => void;
  private readonly onBeforeRoomReset?: (room: RoomRecord) => void;
  private readonly resolveRegisteredPlayer?: (nickname: string) => RegisteredPlayerMatch | null;

  constructor(options?: {
    onRoomDeleted?: (roomId: string, socketIds: string[], room: RoomRecord) => void;
    onBeforeRoomReset?: (room: RoomRecord) => void;
    resolveRegisteredPlayer?: (nickname: string) => RegisteredPlayerMatch | null;
  }) {
    this.onRoomDeleted = options?.onRoomDeleted;
    this.onBeforeRoomReset = options?.onBeforeRoomReset;
    this.resolveRegisteredPlayer = options?.resolveRegisteredPlayer;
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
    room.sessionEpoch += 1;
    const socketIds = room.players.map((p) => p.socketId).filter((id): id is string => Boolean(id));
    this.inviteIndex.delete(room.inviteCode);
    for (const player of room.players) {
      if (player.socketId) {
        this.socketToPlayer.delete(player.socketId);
      }
    }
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
      gameId: params.gameId,
      gameConfig: parsedConfig.data as Record<string, unknown>,
      players: [],
      gameState: null,
      sessionEpoch: 0,
      currentMatchId: null,
      currentMatchStartedAt: null,
      currentMatchRecorded: false,
      usedWordPairKeys: new Set<string>(),
      usedWordTerms: [],
      usedUndercoverChallenges: [],
      usedTruthOrDarePrompts: new Set<string>(),
      usedTabooCards: new Set<string>(),
      usedCodenamesWords: new Set<string>(),
      usedFakeArtistWords: new Set<string>(),
      usedWavelengthSpectrums: new Set<string>(),
      usedPenaltyIds: [],
      customPenalties: [],
      penaltyNonAlcohol: false,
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
    ctx.room.gameId = gameId;
    ctx.room.gameConfig = parsed.data as Record<string, unknown>;
    ctx.room.phase = 'lobby';
    ctx.room.gameState = null;
    ctx.room.currentMatchId = null;
    ctx.room.currentMatchStartedAt = null;
    ctx.room.currentMatchRecorded = false;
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
    const minPlayers =
      ctx.room.gameId === 'wavelength' &&
      (ctx.room.gameConfig.targetMode === 'know_me' || ctx.room.gameConfig.targetMode === 'table')
        ? 3
        : mod.meta.minPlayers;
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
      } else if (room.gameId === 'codenames') {
        const s = seed as { words?: unknown[] };
        if (Array.isArray(s.words)) {
          for (const word of s.words) {
            if (typeof word === 'string' && word.trim()) {
              addToBoundedSet(room.usedCodenamesWords, word.trim());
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
      }
    }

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
    ctx.room.phase = 'lobby';
    ctx.room.gameState = null;
    ctx.room.currentMatchId = null;
    ctx.room.currentMatchStartedAt = null;
    ctx.room.currentMatchRecorded = false;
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

    room.gameState = res.state;
    syncRoomPenaltyPool(room);
    if (res.ended) {
      room.phase = 'ended';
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
    ctx.room.gameState = res.state;
    syncRoomPenaltyPool(ctx.room);
    if (res.ended) {
      ctx.room.phase = 'ended';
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

    const publicPlayers: PlayerPublic[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isAdmin: p.isAdmin,
      isGuest: p.isGuest,
      ready: p.ready,
      online: p.online,
      joinedAt: p.joinedAt
    }));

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
      gameConfig:
        !isSelfAdmin && room.gameId === 'fake-artist'
          ? (() => {
              const { customWord: _cw, customFakeWord: _cfw, ...safeConfig } = room.gameConfig;
              return safeConfig;
            })()
          : room.gameConfig,
      players: publicPlayers,
      selfPlayerId: playerId,
      isSelfAdmin,
      ...(isSelfAdmin ? { inviteCode: room.inviteCode } : {}),
      gameState: room.gameState ? mod.projectState(room.gameState, playerId) : null,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt
    };
  }
}
