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
  wavelength: {
    coverImage: '/images/games/wavelength.webp',
    mood: 'creative',
    sceneTag: '同频共振',
    accentHex: '#b45309',
    glowHex: '#0f766e',
    fallbackGradient: 'linear-gradient(135deg, #2b231e 0%, #0f766e 48%, #d97706 100%)'
  },
  'most-likely': {
    coverImage: '/images/games/party-toolbox.webp',
    mood: 'party',
    sceneTag: '熟人票选',
    accentHex: '#c2410c',
    glowHex: '#d97706',
    fallbackGradient: 'linear-gradient(135deg, #4b2317 0%, #b45309 50%, #c2410c 100%)'
  },
  'tall-tales': {
    coverImage: '/images/games/truth-or-dare.webp',
    mood: 'night',
    sceneTag: '真假难辨',
    accentHex: '#b45309',
    glowHex: '#be123c',
    fallbackGradient: 'linear-gradient(135deg, #3c1b22 0%, #7c2d12 50%, #b45309 100%)'
  },
  'duo-sync': {
    coverImage: '/images/games/wavelength.webp',
    mood: 'creative',
    sceneTag: '默契撞车',
    accentHex: '#0f766e',
    glowHex: '#d97706',
    fallbackGradient: 'linear-gradient(135deg, #1b3130 0%, #0f766e 48%, #b45309 100%)'
  },
  'secret-missions': {
    coverImage: '/images/games/taboo-head.webp',
    mood: 'mystery',
    sceneTag: '潜行任务',
    accentHex: '#b45309',
    glowHex: '#0f766e',
    fallbackGradient: 'linear-gradient(135deg, #2a2118 0%, #7c2d12 48%, #0f766e 100%)'
  },
  'minority-night': {
    coverImage: '/images/games/one-night-werewolf.webp',
    mood: 'night',
    sceneTag: '小众博弈',
    accentHex: '#0f766e',
    glowHex: '#be123c',
    fallbackGradient: 'linear-gradient(135deg, #1b2832 0%, #0f766e 48%, #881337 100%)'
  },
  'who-said-it': {
    coverImage: '/images/games/fake-artist.webp',
    mood: 'creative',
    sceneTag: '匿名语癖',
    accentHex: '#c2410c',
    glowHex: '#0f766e',
    fallbackGradient: 'linear-gradient(135deg, #3b2416 0%, #c2410c 48%, #0f766e 100%)'
  }
};

export function getGameVisual(gameId: GameId): GameVisualMeta {
  return GAME_VISUALS[gameId];
}
