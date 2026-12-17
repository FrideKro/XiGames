import type { GameId } from './game-types.js';

export type RoomPhase = 'lobby' | 'playing' | 'ended';

export type PartySessionStatus = 'active' | 'ended';
export type PartyStepStatus = 'pending' | 'playing' | 'completed' | 'skipped';

export interface PartyQueueItemInput {
  gameId: GameId;
  config?: Record<string, unknown>;
  label?: string;
}

export interface PartyQueueStepSnapshot {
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

export interface PartySessionSnapshot {
  sessionId: string;
  title: string;
  presetId: string | null;
  status: PartySessionStatus;
  currentStepIndex: number;
  steps: PartyQueueStepSnapshot[];
  startedAt: number;
  endedAt: number | null;
}

export type UserRole = 'admin' | 'user';
export type UserStatus = 'active' | 'disabled';
export type RoomEntryPolicy = 'guest' | 'registered';

export interface AuthUserPublic {
  id: string;
  username: string;
  displayName: string;
  avatar: string;
  avatarVersion?: number;
  role: UserRole;
  status: UserStatus;
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number | null;
}

export interface UserAvatarsBatchResponse {
  ok: true;
  avatars: Record<string, { version: number; data: string | null }>;
}

export interface PlayerPublic {
  id: string;
  userId?: string | null;
  name: string;
  avatar: string;
  avatarVersion?: number;
  isAdmin: boolean;
  isGuest: boolean;
  ready: boolean;
  online: boolean;
  joinedAt: number;
}

export interface RoomPublicSnapshot<TClientGameState = unknown> {
  roomId: string;
  title: string;
  phase: RoomPhase;
  locked: boolean;
  hasPassword: boolean;
  roomPassword?: string | null;
  entryPolicy: RoomEntryPolicy;
  ownerUserId: string;
  ownerName: string;
  gameId: GameId;
  gameConfig: Record<string, unknown>;
  players: PlayerPublic[];
  selfPlayerId: string;
  isSelfAdmin: boolean;
  isPublicScreen?: boolean;
  screenCount?: number;
  screenToken?: string;
  inviteCode?: string;
  gameState: TClientGameState | null;
  partySession?: PartySessionSnapshot | null;
  createdAt: number;
  updatedAt: number;
}

export interface InviteCheckResponse {
  valid: boolean;
  reason?: string;
  roomId?: string;
  roomTitle?: string;
  ownerName?: string;
  entryPolicy?: RoomEntryPolicy;
  requiresLogin?: boolean;
  hasPassword?: boolean;
  isOwner?: boolean;
  gameId?: GameId;
  gameName?: string;
  playerCount?: number;
  maxPlayers?: number;
  locked?: boolean;
}

export interface AdminRoomSummary {
  roomId: string;
  title: string;
  ownerUserId: string;
  ownerName: string;
  entryPolicy: RoomEntryPolicy;
  hasPassword: boolean;
  gameId: GameId;
  gameName: string;
  phase: RoomPhase;
  locked: boolean;
  inviteCode: string;
  playerCount: number;
  onlineCount: number;
  maxPlayers: number;
  createdAt: number;
  updatedAt: number;
}

export const AVATAR_PRESETS = [
  '🦊',
  '🐱',
  '🐼',
  '🦉',
  '🐺',
  '🐸',
  '🦄',
  '🐙',
  '👾',
  '🤖',
  '🕵️',
  '🎭'
] as const;

const NICKNAME_ADJECTIVES = [
  '霓虹',
  '赛博',
  '潜行',
  '机智',
  '迷雾',
  '夜行',
  '量子',
  '幽灵',
  '星际',
  '摸鱼'
] as const;

const NICKNAME_NOUNS = [
  '侦探',
  '猫头鹰',
  '卧底',
  '狐狸',
  '领航员',
  '玩家',
  '卡牌师',
  '黑客',
  '赌徒',
  '路人'
] as const;

export function generateRandomNickname(): string {
  const adj = NICKNAME_ADJECTIVES[Math.floor(Math.random() * NICKNAME_ADJECTIVES.length)] ?? '霓虹';
  const noun = NICKNAME_NOUNS[Math.floor(Math.random() * NICKNAME_NOUNS.length)] ?? '玩家';
  return `${adj}${noun}`;
}

export function pickRandomAvatar(): string {
  return AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)] ?? '🦊';
}

export function generateRoomPassword(): string {
  const webCrypto = (
    globalThis as { crypto?: { getRandomValues: (arr: Uint32Array) => Uint32Array } }
  ).crypto;
  if (webCrypto?.getRandomValues) {
    const bytes = new Uint32Array(1);
    // 拒绝采样避免 2^32 % 1_000_000 带来的模偏差
    const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
    let value: number;
    do {
      webCrypto.getRandomValues(bytes);
      value = bytes[0]!;
    } while (value >= limit);
    return String(value % 1_000_000).padStart(6, '0');
  }
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
}
