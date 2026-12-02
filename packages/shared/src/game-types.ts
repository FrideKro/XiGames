import type { ZodType, ZodTypeDef } from 'zod';

export type GameId =
  | 'undercover'
  | 'turtle-soup'
  | 'bluff'
  | 'number-bomb'
  | 'truth-or-dare'
  | 'party-toolbox';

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

export interface GameMeta {
  id: GameId;
  name: string;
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
}
