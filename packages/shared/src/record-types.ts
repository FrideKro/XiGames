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
  avatarVersion?: number;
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
  partySessionId?: string | null;
  partyStepId?: string | null;
  matchId?: string | null;
  players: Array<{
    playerSeatId: string;
    userId: string | null;
    nickname: string;
    avatar: string;
    avatarVersion?: number;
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
    avatarVersion?: number;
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

export type PartyAwardId =
  | 'party-mvp'
  | 'best-actor'
  | 'unlucky-star'
  | 'soul-mate'
  | 'abstract-artist'
  | 'pit-digger'
  | 'seer-master';

export interface PartyAwardHolder {
  participantKey: string;
  userId: string | null;
  nickname: string;
  avatar: string;
  avatarVersion?: number;
  isGuest: boolean;
}

export interface PartyAwardItem {
  id: PartyAwardId;
  title: string;
  emoji: string;
  description: string;
  metricLabel: string;
  holders: PartyAwardHolder[];
}

export interface PartyParticipantSummary {
  participantKey: string;
  userId: string | null;
  playerSeatId: string;
  nickname: string;
  avatar: string;
  avatarVersion?: number;
  isGuest: boolean;
  gamesPlayed: number;
  decidedGames: number;
  wins: number;
  losses: number;
  winRate: number | null;
}

export interface PartySessionSummaryItem {
  id: string;
  roomId: string;
  roomTitle: string;
  ownerUserId: string | null;
  ownerName: string;
  title: string;
  presetId: string | null;
  status: 'active' | 'ended';
  startedAt: number;
  endedAt: number | null;
  sessionDurationSec: number;
  totalPlayDurationSec: number;
  matchCount: number;
  playerCount: number;
  gameNames: string[];
}

export interface PartySummaryResult {
  source: 'template' | 'ai';
  headline: string;
  paragraphs: string[];
  generatedAt: number;
}

export interface PartySessionReport extends PartySessionSummaryItem {
  participants: PartyParticipantSummary[];
  awards: PartyAwardItem[];
  records: GameRecordSummary[];
  templateSummary: PartySummaryResult;
}

export interface PartyShareOptions {
  includeStats: boolean;
  includeAwards: boolean;
  includeRecords: boolean;
  includeSummary: boolean;
  includeArtworks: boolean;
}

export interface ShareLinkItem {
  id: string;
  code: string;
  title: string;
  period: StatsPeriod;
  scope: 'mine' | 'all';
  recordId: string | null;
  partySessionId?: string | null;
  shareOptions?: PartyShareOptions | null;
  includeLeaderboard: boolean;
  includeRecords: boolean;
  includeAchievements: boolean;
  expiresAt: number | null;
  createdAt: number;
}

export interface PublicPartyReportPayload {
  id: string;
  title: string;
  roomTitle: string;
  startedAt: number;
  endedAt: number | null;
  sessionDurationSec: number;
  totalPlayDurationSec: number;
  matchCount: number;
  playerCount: number;
  gameNames: string[];
  participants?: PartyParticipantSummary[];
  awards?: PartyAwardItem[];
  records?: Array<{
    id: string;
    gameId: GameId;
    gameName: string;
    winnerSummary: string;
    durationSec: number;
    playerCount: number;
    endedAt: number;
  }>;
  summary?: PartySummaryResult | null;
  artworks?: Array<{
    recordId: string;
    title: string;
    caption: string;
  }>;
}

export interface PublicSharePayload {
  ok: true;
  share: Omit<ShareLinkItem, 'id' | 'scope'>;
  record?: GameRecordDetail;
  stats?: RecordStatsData;
  records?: GameRecordSummary[];
  partyReport?: PublicPartyReportPayload;
}
