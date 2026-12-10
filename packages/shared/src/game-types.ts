import type { ZodType, ZodTypeDef } from 'zod';
import type { GameRecordSummaryDraft } from './record-types.js';

export type GameId =
  | 'undercover'
  | 'one-night-werewolf'
  | 'turtle-soup'
  | 'bluff'
  | 'number-bomb'
  | 'truth-or-dare'
  | 'party-toolbox'
  | 'taboo-head'
  | 'codenames'
  | 'fake-artist'
  | 'draw-chain'
  | 'wavelength'
  | 'infinite-script'
  | 'sync-pick'
  | 'duo-cipher'
  | 'love-auction'
  | 'deep-talk'
  | 'guess-who-duo'
  | 'micro-duels'
  | 'desire-match'
  | 'sensory-dice'
  | 'tease-hold'
  | 'dare-ladder'
  | 'flirt-bluff'
  | 'intimate-board';

export interface GameConfigOption {
  label: string;
  value: string;
}

export type GameConfigField =
  | {
      key: string;
      label: string;
      description?: string;
      type: 'number';
      min: number;
      max: number;
      step?: number;
    }
  | {
      key: string;
      label: string;
      description?: string;
      type: 'boolean';
    }
  | {
      key: string;
      label: string;
      description?: string;
      type: 'select';
      options: GameConfigOption[];
    }
  | {
      key: string;
      label: string;
      description?: string;
      type: 'text';
      placeholder?: string;
      maxLength?: number;
    };

export type GameCategory = 'reasoning' | 'party' | 'warmup';

export interface GameCategoryMeta {
  id: GameCategory;
  label: string;
  description: string;
}

export const GAME_CATEGORIES: readonly GameCategoryMeta[] = [
  { id: 'reasoning', label: '推理策略', description: '身份博弈、线索推理与心理战' },
  { id: 'party', label: '爆笑互动', description: '脑洞创作、社交破冰与整活互动' },
  { id: 'warmup', label: '暖场工具', description: '快速热身、随机抽签与聚会辅助' }
];

export interface GameMeta {
  id: GameId;
  name: string;
  category: GameCategory;
  tagline: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: string;
  tags: string[];
  aiPowered: boolean;
  status: 'ready' | 'preview';
}

export interface GamePlayerSeed {
  id: string;
  name: string;
  avatar: string;
  isAdmin: boolean;
}

export interface GameActionContext {
  playerId: string;
  isAdmin: boolean;
  players: GamePlayerSeed[];
  now: number;
}

export interface GameReduceResult<TState> {
  state: TState;
  ended?: boolean;
  toast?: {
    level: 'info' | 'warn' | 'error' | 'success';
    message: string;
  };
}

export interface GameModule<
  TConfig extends Record<string, unknown> = Record<string, unknown>,
  TState = unknown,
  TClientState = unknown,
  TAction extends { type: string; payload?: unknown } = { type: string; payload?: unknown }
> {
  meta: GameMeta;
  configSchema: ZodType<TConfig, ZodTypeDef, unknown>;
  defaultConfig: TConfig;
  configFields: GameConfigField[];
  createInitialState: (params: {
    players: GamePlayerSeed[];
    config: TConfig;
    now: number;
    seed?: unknown;
  }) => TState;
  reduce: (
    state: TState,
    action: TAction,
    context: GamePlayerSeed extends never ? never : GameActionContext
  ) => GameReduceResult<TState>;
  projectState: (state: TState, playerId: string) => TClientState;
  extractRecordSummary?: (
    state: TState,
    players: GamePlayerSeed[]
  ) => GameRecordSummaryDraft | null;
}
