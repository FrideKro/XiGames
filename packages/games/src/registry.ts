import type { GameId, GameMeta, GameModule } from '@xigames/shared';
import { undercoverModule } from './undercover/index.js';
import { oneNightWerewolfModule } from './one-night-werewolf/index.js';
import { numberBombModule } from './number-bomb/index.js';
import { truthOrDareModule } from './truth-or-dare/index.js';
import { partyToolboxModule } from './party-toolbox/index.js';
import { tabooHeadModule } from './taboo-head/index.js';
import { codenamesModule } from './codenames/index.js';
import { fakeArtistModule } from './fake-artist/index.js';
import { wavelengthModule } from './wavelength/index.js';
import { mostLikelyModule } from './most-likely/index.js';
import { tallTalesModule } from './tall-tales/index.js';
import { duoSyncModule } from './duo-sync/index.js';
import { secretMissionsModule } from './secret-missions/index.js';
import { minorityNightModule } from './minority-night/index.js';
import { whoSaidItModule } from './who-said-it/index.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAME_REGISTRY: Record<GameId, GameModule<any, any, any, any>> = {
  undercover: undercoverModule,
  'one-night-werewolf': oneNightWerewolfModule,
  'number-bomb': numberBombModule,
  'truth-or-dare': truthOrDareModule,
  'party-toolbox': partyToolboxModule,
  'taboo-head': tabooHeadModule,
  codenames: codenamesModule,
  'fake-artist': fakeArtistModule,
  wavelength: wavelengthModule,
  'most-likely': mostLikelyModule,
  'tall-tales': tallTalesModule,
  'duo-sync': duoSyncModule,
  'secret-missions': secretMissionsModule,
  'minority-night': minorityNightModule,
  'who-said-it': whoSaidItModule
};

export const GAME_LIST: GameMeta[] = Object.values(GAME_REGISTRY).map((mod) => mod.meta);

export function isValidGameId(value: string): value is GameId {
  return Object.prototype.hasOwnProperty.call(GAME_REGISTRY, value);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getGameModule(id: GameId): GameModule<any, any, any, any> {
  return GAME_REGISTRY[id];
}

export function getGameWithSchema(id: GameId) {
  const mod = getGameModule(id);
  return {
    meta: mod.meta,
    defaultConfig: mod.defaultConfig,
    configFields: mod.configFields
  };
}
