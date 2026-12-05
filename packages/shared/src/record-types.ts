import type { GameId } from './game-types.js';
import type { RoomEntryPolicy } from './room-types.js';

export interface GameRecordPlayerDraft {
  playerSeatId: string;
  roleLabel?: string | null;
  score?: number | null;
  isWinner?: boolean | null;
  detail?: Record<string, unknown> | null;
}

export interface GameRecordSummaryDraft {
  winnerSummary: string;
  topicSummary: string;
  result: Record<string, unknown>;
  players: GameRecordPlayerDraft[];
}

export interface GameRecordPlayerItem {
  id: number;
  recordId: string;
  userId: string | null;
  playerSeatId: string;
  nickname: string;
  avatar: string;
  isGuest: boolean;
  roleLabel: string | null;
  score: number | null;
  isWinner: boolean | null;
  detail: Record<string, unknown> | null;
}

export interface GameRecordSummary {
  id: string;
  roomId: string;
  roomTitle: string;
  ownerUserId: string | null;
  ownerName: string;
  gameId: GameId;
  gameName: string;
  entryPolicy: RoomEntryPolicy;
  playerCount: number;
  winnerSummary: string;
  topicSummary: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  players: Array<{
    playerSeatId: string;
    userId: string | null;
    nickname: string;
    avatar: string;
    isGuest: boolean;
    roleLabel: string | null;
    score: number | null;
    isWinner: boolean | null;
  }>;
}

export interface GameRecordDetail extends GameRecordSummary {
  result: Record<string, unknown>;
  players: GameRecordPlayerItem[];
}

export type StatsPeriod = 'today' | 'month' | 'all';
export type ShareExpiryMode = 'today' | '7d' | '30d' | 'forever';

export interface PlayerLeaderboardItem {
  userId: string;
  nickname: string;
  avatar: string;
  avatarVersion?: number;
  totalGames: number;
  wins: number;
  losses: number;
  winRate: number;
  maxWinStreak: number;
  currentWinStreak: number;
  favoriteGameName: string | null;
}

export interface AchievementBadgeItem {
  id: 'win-rate-king' | 'streak-master' | 'iron-man' | 'undercover-ace';
  title: string;
  emoji: string;
  metricLabel: string;
  holders: Array<{
    userId: string;
    nickname: string;
    avatar: string;
  }>;
}

export interface RecordStatsData {
  period: StatsPeriod;
  totalGames: number;
  totalPlayers: number;
  leaderboard: PlayerLeaderboardItem[];
  achievements: AchievementBadgeItem[];
}

export interface RecordStatsResponse extends RecordStatsData {
  ok: true;
}

export interface ShareLinkItem {
  id: string;
  code: string;
  title: string;
  period: StatsPeriod;
  scope: 'mine' | 'all';
  recordId: string | null;
  includeLeaderboard: boolean;
  includeRecords: boolean;
  includeAchievements: boolean;
  expiresAt: number | null;
  createdAt: number;
}

export interface PublicSharePayload {
  ok: true;
  share: Omit<ShareLinkItem, 'id' | 'scope'>;
  record?: GameRecordDetail;
  stats?: RecordStatsData;
  records?: GameRecordSummary[];
}
