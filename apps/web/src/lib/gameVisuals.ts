import type { GameId } from '@xigames/shared';

export type SceneMood = 'salon' | 'mystery' | 'party' | 'creative' | 'epic' | 'night';

export interface GameVisualMeta {
  coverImage: string;
  mood: SceneMood;
  sceneTag: string;
  accentHex: string;
  glowHex: string;
  fallbackGradient: string;
}

export const HERO_TABLETOP_IMAGE = '/images/hero-tabletop.webp';

export const GAME_VISUALS: Record<GameId, GameVisualMeta> = {
  undercover: {
    coverImage: '/images/games/undercover.webp',
    mood: 'mystery',
    sceneTag: '暗流博弈',
    accentHex: '#c2410c',
    glowHex: '#d97706',
    fallbackGradient: 'linear-gradient(135deg, #432116 0%, #7c2d12 45%, #b45309 100%)'
  },
  'one-night-werewolf': {
    coverImage: '/images/games/one-night-werewolf.webp',
    mood: 'mystery',
    sceneTag: '月夜推理',
    accentHex: '#b45309',
    glowHex: '#0f766e',
    fallbackGradient: 'linear-gradient(135deg, #1b2832 0%, #243b4a 48%, #7c4a1d 100%)'
  },
  'turtle-soup': {
    coverImage: '/images/games/turtle-soup.webp',
    mood: 'mystery',
    sceneTag: '烛光探案',
    accentHex: '#0f766e',
    glowHex: '#b45309',
    fallbackGradient: 'linear-gradient(135deg, #1e2e2c 0%, #115e59 50%, #92400e 100%)'
  },
  bluff: {
    coverImage: '/images/games/bluff.webp',
    mood: 'party',
    sceneTag: '巧舌奇谈',
    accentHex: '#b45309',
    glowHex: '#c2410c',
    fallbackGradient: 'linear-gradient(135deg, #4a2c16 0%, #92400e 52%, #d97706 100%)'
  },
  'number-bomb': {
    coverImage: '/images/games/number-bomb.webp',
    mood: 'party',
    sceneTag: '心跳倒数',
    accentHex: '#be123c',
    glowHex: '#c2410c',
    fallbackGradient: 'linear-gradient(135deg, #4c1721 0%, #9f1239 48%, #c2410c 100%)'
  },
  'truth-or-dare': {
    coverImage: '/images/games/truth-or-dare.webp',
    mood: 'party',
    sceneTag: '烛火真心',
    accentHex: '#c2410c',
    glowHex: '#be123c',
    fallbackGradient: 'linear-gradient(135deg, #522019 0%, #c2410c 52%, #d97706 100%)'
  },
  'party-toolbox': {
    coverImage: '/images/games/party-toolbox.webp',
    mood: 'party',
    sceneTag: '聚会百宝',
    accentHex: '#b45309',
    glowHex: '#0f766e',
    fallbackGradient: 'linear-gradient(135deg, #3f2817 0%, #b45309 50%, #0f766e 100%)'
  },
  'taboo-head': {
    coverImage: '/images/games/taboo-head.webp',
    mood: 'party',
    sceneTag: '欢笑猜词',
    accentHex: '#c2410c',
    glowHex: '#d97706',
    fallbackGradient: 'linear-gradient(135deg, #512b17 0%, #c2410c 55%, #eab308 100%)'
  },
  codenames: {
    coverImage: '/images/games/codenames.webp',
    mood: 'mystery',
    sceneTag: '双阵密电',
    accentHex: '#0f766e',
    glowHex: '#be123c',
    fallbackGradient: 'linear-gradient(135deg, #27201c 0%, #881337 46%, #115e59 100%)'
  },
  'fake-artist': {
    coverImage: '/images/games/fake-artist.webp',
    mood: 'creative',
    sceneTag: '画笔潜行',
    accentHex: '#0f766e',
    glowHex: '#c2410c',
    fallbackGradient: 'linear-gradient(135deg, #1f3332 0%, #0f766e 50%, #c2410c 100%)'
  },
  'draw-chain': {
    coverImage: '/images/games/draw-chain.svg',
    mood: 'creative',
    sceneTag: '涂鸦接龙',
    accentHex: '#0f766e',
    glowHex: '#b45309',
    fallbackGradient: 'linear-gradient(135deg, #26362e 0%, #0f766e 52%, #d97706 100%)'
  },
  wavelength: {
    coverImage: '/images/games/wavelength.webp',
    mood: 'creative',
    sceneTag: '同频共振',
    accentHex: '#b45309',
    glowHex: '#0f766e',
    fallbackGradient: 'linear-gradient(135deg, #2b231e 0%, #0f766e 48%, #d97706 100%)'
  },
  'infinite-script': {
    coverImage: '/images/games/infinite-script.webp',
    mood: 'epic',
    sceneTag: '史诗副本',
    accentHex: '#b45309',
    glowHex: '#15803d',
    fallbackGradient: 'linear-gradient(135deg, #1f241c 0%, #14532d 46%, #b45309 100%)'
  },
  'sync-pick': {
    coverImage: '/images/games/sync-pick.svg',
    mood: 'party',
    sceneTag: '双人默契',
    accentHex: '#be123c',
    glowHex: '#d97706',
    fallbackGradient: 'linear-gradient(135deg, #3a1f1c 0%, #7c2d23 50%, #b45309 100%)'
  },
  'duo-cipher': {
    coverImage: '/images/games/duo-cipher.svg',
    mood: 'mystery',
    sceneTag: '语音拆弹',
    accentHex: '#d97706',
    glowHex: '#92400e',
    fallbackGradient: 'linear-gradient(135deg, #2c1d16 0%, #5c3621 52%, #9a5b1e 100%)'
  },
  'love-auction': {
    coverImage: '/images/games/love-auction.svg',
    mood: 'party',
    sceneTag: '筹码博弈',
    accentHex: '#b45309',
    glowHex: '#be123c',
    fallbackGradient: 'linear-gradient(135deg, #381b1a 0%, #7c2d23 50%, #b45309 100%)'
  },
  'deep-talk': {
    coverImage: '/images/games/deep-talk.svg',
    mood: 'salon',
    sceneTag: '深夜升温',
    accentHex: '#ea580c',
    glowHex: '#be123c',
    fallbackGradient: 'linear-gradient(135deg, #221512 0%, #5c2718 50%, #9a3412 100%)'
  },
  'guess-who-duo': {
    coverImage: '/images/games/guess-who-duo.svg',
    mood: 'mystery',
    sceneTag: '翻牌推理',
    accentHex: '#be123c',
    glowHex: '#d97706',
    fallbackGradient: 'linear-gradient(135deg, #2b1b18 0%, #5c2b22 52%, #9a4b1f 100%)'
  },
  'micro-duels': {
    coverImage: '/images/games/micro-duels.svg',
    mood: 'party',
    sceneTag: '桌面微操',
    accentHex: '#d97706',
    glowHex: '#0f766e',
    fallbackGradient: 'linear-gradient(135deg, #221814 0%, #4d2c1b 50%, #92400e 100%)'
  },
  'desire-match': {
    coverImage: '/images/games/desire-match.svg',
    mood: 'salon',
    sceneTag: '双盲共振',
    accentHex: '#be123c',
    glowHex: '#d97706',
    fallbackGradient: 'linear-gradient(135deg, #241418 0%, #5c2231 50%, #8a3324 100%)'
  },
  'sensory-dice': {
    coverImage: '/images/games/sensory-dice.svg',
    mood: 'night',
    sceneTag: '感官剧本',
    accentHex: '#ea580c',
    glowHex: '#be123c',
    fallbackGradient: 'linear-gradient(135deg, #1f1410 0%, #4a2618 50%, #7c331c 100%)'
  },
  'tease-hold': {
    coverImage: '/images/games/tease-hold.svg',
    mood: 'party',
    sceneTag: '推拉博弈',
    accentHex: '#e11d48',
    glowHex: '#d97706',
    fallbackGradient: 'linear-gradient(135deg, #221216 0%, #4d1d29 50%, #882920 100%)'
  },
  'dare-ladder': {
    coverImage: '/images/games/dare-ladder.svg',
    mood: 'night',
    sceneTag: '五阶升温',
    accentHex: '#be123c',
    glowHex: '#ea580c',
    fallbackGradient: 'linear-gradient(135deg, #1e1411 0%, #452319 50%, #882d1d 100%)'
  },
  'flirt-bluff': {
    coverImage: '/images/games/flirt-bluff.svg',
    mood: 'mystery',
    sceneTag: '测谎调情',
    accentHex: '#e11d48',
    glowHex: '#f59e0b',
    fallbackGradient: 'linear-gradient(135deg, #1f131b 0%, #481f30 50%, #7c2e24 100%)'
  },
  'intimate-board': {
    coverImage: '/images/games/intimate-board.svg',
    mood: 'salon',
    sceneTag: '暖木棋盘',
    accentHex: '#d97706',
    glowHex: '#be123c',
    fallbackGradient: 'linear-gradient(135deg, #1d130f 0%, #442317 50%, #7c2d1c 100%)'
  }
};

export function getGameVisual(gameId: GameId): GameVisualMeta {
  return GAME_VISUALS[gameId];
}
