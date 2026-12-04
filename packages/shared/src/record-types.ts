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
