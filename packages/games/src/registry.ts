import type { GameId, GameMeta, GameModule } from '@xigames/shared';
import { undercoverModule } from './undercover/index.js';
import { oneNightWerewolfModule } from './one-night-werewolf/index.js';
import { turtleSoupModule } from './turtle-soup/index.js';
import { bluffModule } from './bluff/index.js';
import { numberBombModule } from './number-bomb/index.js';
import { truthOrDareModule } from './truth-or-dare/index.js';
import { partyToolboxModule } from './party-toolbox/index.js';
import { tabooHeadModule } from './taboo-head/index.js';
import { codenamesModule } from './codenames/index.js';
import { fakeArtistModule } from './fake-artist/index.js';
import { drawChainModule } from './draw-chain/index.js';
import { wavelengthModule } from './wavelength/index.js';
import { infiniteScriptModule } from './infinite-script/index.js';
import { syncPickModule } from './sync-pick/index.js';
import { duoCipherModule } from './duo-cipher/index.js';
import { loveAuctionModule } from './love-auction/index.js';
import { deepTalkModule } from './deep-talk/index.js';
import { guessWhoDuoModule } from './guess-who-duo/index.js';
import { microDuelsModule } from './micro-duels/index.js';
import { desireMatchModule } from './desire-match/index.js';
import { sensoryDiceModule } from './sensory-dice/index.js';
import { teaseHoldModule } from './tease-hold/index.js';
import { dareLadderModule } from './dare-ladder/index.js';
import { flirtBluffModule } from './flirt-bluff/index.js';
import { intimateBoardModule } from './intimate-board/index.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAME_REGISTRY: Record<GameId, GameModule<any, any, any, any>> = {
  undercover: undercoverModule,
  'one-night-werewolf': oneNightWerewolfModule,
  'turtle-soup': turtleSoupModule,
  bluff: bluffModule,
  'number-bomb': numberBombModule,
  'truth-or-dare': truthOrDareModule,
  'party-toolbox': partyToolboxModule,
  'taboo-head': tabooHeadModule,
  codenames: codenamesModule,
  'fake-artist': fakeArtistModule,
  'draw-chain': drawChainModule,
  wavelength: wavelengthModule,
  'infinite-script': infiniteScriptModule,
  'sync-pick': syncPickModule,
  'duo-cipher': duoCipherModule,
  'love-auction': loveAuctionModule,
  'deep-talk': deepTalkModule,
  'guess-who-duo': guessWhoDuoModule,
  'micro-duels': microDuelsModule,
  'desire-match': desireMatchModule,
  'sensory-dice': sensoryDiceModule,
  'tease-hold': teaseHoldModule,
  'dare-ladder': dareLadderModule,
  'flirt-bluff': flirtBluffModule,
  'intimate-board': intimateBoardModule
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
