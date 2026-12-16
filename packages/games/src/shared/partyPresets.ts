import type { GameId, PartyQueueItemInput } from '@xigames/shared';
import { GAME_REGISTRY, getGameModule } from '../registry.js';

export interface PartyPresetStepSpec {
  gameId: GameId;
  label: string;
  config: Record<string, unknown>;
  estimatedMinutes: number;
  intensityTag: string;
}

export interface PartyPresetDefinition {
  id:
    | 'dinner-warmup'
    | 'old-friends'
    | 'couples-night'
    | 'drinking-party'
    | 'deduction-night'
    | 'late-night-talk';
  name: string;
  scene: string;
  description: string;
  intensityLabel: string;
  estimatedMinutes: string;
  steps: PartyPresetStepSpec[];
}

export interface PartyAlternativeGame {
  gameId: GameId;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  tagline: string;
}

export interface PartyStepFitEvaluation {
  index: number;
  step: PartyPresetStepSpec;
  minPlayers: number;
  maxPlayers: number;
  fits: boolean;
  reason: string | null;
  alternatives: PartyAlternativeGame[];
}

export interface PartyPresetEvaluation {
  preset: PartyPresetDefinition;
  playerCount: number;
  allFit: boolean;
  recommendedMinPlayers: number;
  recommendedMaxPlayers: number;
  steps: PartyStepFitEvaluation[];
}

export const PARTY_PRESETS: readonly PartyPresetDefinition[] = [
  {
    id: 'dinner-warmup',
    name: '饭局热身',
    scene: '刚落座 · 破冰起哄',
    description: '先用数字炸弹把场子热起来，再切经典波长和卧底画画让全桌迅速熟络',
    intensityLabel: '温和破冰',
    estimatedMinutes: '25-35 分钟',
    steps: [
      {
        gameId: 'number-bomb',
        label: '数字炸弹 · 经典破冰',
        config: {
          rangeMax: '100',
          playMode: 'classic',
          turnTimeLimitSec: '0',
          strictTurnOrder: true,
          usePenaltyPool: true
        },
        estimatedMinutes: 8,
        intensityTag: '轻度'
      },
      {
        gameId: 'wavelength',
        label: '波长 · 经典光谱',
        config: {
          targetMode: 'classic',
          roundMode: 'quick'
        },
        estimatedMinutes: 10,
        intensityTag: '轻度'
      },
      {
        gameId: 'fake-artist',
        label: '卧底画画 · 灵魂接力',
        config: {
          canvasStyle: 'anonymous-relay',
          avoidFirstFake: 'auto'
        },
        estimatedMinutes: 12,
        intensityTag: '轻度'
      }
    ]
  },
  {
    id: 'old-friends',
    name: '老友互损',
    scene: '熟人局 · 互挖黑料',
    description: '禁忌词互坑接谁是卧底，最后用全员匿名投票把今晚槽点一网打尽',
    intensityLabel: '熟人互损',
    estimatedMinutes: '35-45 分钟',
    steps: [
      {
        gameId: 'taboo-head',
        label: '害你在心口难开 · 积分畅玩',
        config: {
          mode: 'points',
          durationMinutes: '15'
        },
        estimatedMinutes: 15,
        intensityTag: '中度'
      },
      {
        gameId: 'undercover',
        label: '谁是卧底 · 迷雾模式',
        config: {
          revealMode: 'fog',
          eliminatedGuessing: true
        },
        estimatedMinutes: 15,
        intensityTag: '中度'
      },
      {
        gameId: 'party-toolbox',
        label: '聚会工具箱 · 全员匿名投票',
        config: {
          defaultTab: 'vote',
          wheelRule: 'cycle'
        },
        estimatedMinutes: 10,
        intensityTag: '中度'
      }
    ]
  },
  {
    id: 'couples-night',
    name: '夫妻同场',
    scene: '已婚伴侣与老友同桌',
    description: '从你真的了解我吗试探默契，再进全员竞猜和真心话大冒险聊私房钱与日常',
    intensityLabel: '伴侣直球',
    estimatedMinutes: '35-45 分钟',
    steps: [
      {
        gameId: 'wavelength',
        label: '波长 · 你真的了解我吗',
        config: {
          targetMode: 'know_me',
          roundMode: 'standard'
        },
        estimatedMinutes: 15,
        intensityTag: '中度'
      },
      {
        gameId: 'truth-or-dare',
        label: '真心话 · 全员竞猜',
        config: {
          truthMode: 'guess',
          relation: 'couple',
          intensity: 'flirt',
          spinMode: 'fair'
        },
        estimatedMinutes: 12,
        intensityTag: '热辣'
      },
      {
        gameId: 'truth-or-dare',
        label: '真心话大冒险 · 伴侣升温',
        config: {
          truthMode: 'classic',
          relation: 'couple',
          intensity: 'spicy',
          spinMode: 'fair',
          autoEscalate: true,
          escalateEvery: 'cycle'
        },
        estimatedMinutes: 15,
        intensityTag: '热辣'
      }
    ]
  },
  {
    id: 'drinking-party',
    name: '酒局尽兴',
    scene: '酒过三巡 · 技能起哄',
    description: '技能乱斗数字炸弹起手，穿插工具箱随机事件与双重转盘，最后真心话大冒险收尾',
    intensityLabel: '酒局高能',
    estimatedMinutes: '35-50 分钟',
    steps: [
      {
        gameId: 'number-bomb',
        label: '数字炸弹 · 技能乱斗',
        config: {
          rangeMax: '100',
          playMode: 'skills',
          turnTimeLimitSec: '10',
          strictTurnOrder: true,
          usePenaltyPool: true
        },
        estimatedMinutes: 12,
        intensityTag: '热辣'
      },
      {
        gameId: 'party-toolbox',
        label: '聚会工具箱 · 双重转盘与随机事件',
        config: {
          defaultTab: 'penalty',
          wheelRule: 'cycle'
        },
        estimatedMinutes: 12,
        intensityTag: '热辣'
      },
      {
        gameId: 'truth-or-dare',
        label: '真心话大冒险 · 酒局升温',
        config: {
          truthMode: 'classic',
          relation: 'drinking',
          intensity: 'spicy',
          spinMode: 'fair',
          autoEscalate: true,
          escalateEvery: 'cycle'
        },
        estimatedMinutes: 18,
        intensityTag: '高能'
      }
    ]
  },
  {
    id: 'deduction-night',
    name: '推理专场',
    scene: '高能博弈 · 演技对决',
    description: '先用谁是卧底热身话术，再进一夜终极狼人杀连环对跳与身份复盘',
    intensityLabel: '烧脑博弈',
    estimatedMinutes: '30-40 分钟',
    steps: [
      {
        gameId: 'undercover',
        label: '谁是卧底 · 经典推理',
        config: {
          revealMode: 'classic',
          eliminatedGuessing: true
        },
        estimatedMinutes: 15,
        intensityTag: '中度'
      },
      {
        gameId: 'one-night-werewolf',
        label: '一夜终极狼人杀 · 身份对跳',
        config: {},
        estimatedMinutes: 20,
        intensityTag: '烧脑'
      }
    ]
  },
  {
    id: 'late-night-talk',
    name: '深夜畅聊',
    scene: '深夜酒酣 · 直白交心',
    description: '全桌三观匿名刻度破防开场，接着熟人补刀追问和真假回答把故事聊透',
    intensityLabel: '深夜直球',
    estimatedMinutes: '35-45 分钟',
    steps: [
      {
        gameId: 'wavelength',
        label: '波长 · 全桌三观',
        config: {
          targetMode: 'table',
          roundMode: 'standard'
        },
        estimatedMinutes: 12,
        intensityTag: '热辣'
      },
      {
        gameId: 'truth-or-dare',
        label: '真心话 · 熟人补刀',
        config: {
          truthMode: 'proxy',
          relation: 'friends',
          intensity: 'spicy',
          spinMode: 'fair'
        },
        estimatedMinutes: 14,
        intensityTag: '高能'
      },
      {
        gameId: 'truth-or-dare',
        label: '真心话 · 真假回答',
        config: {
          truthMode: 'bluff',
          relation: 'friends',
          intensity: 'intimate',
          spinMode: 'fair'
        },
        estimatedMinutes: 14,
        intensityTag: '高能'
      }
    ]
  }
];

export function resolveStepEffectiveRange(
  gameId: GameId,
  config: Record<string, unknown>
): { minPlayers: number; maxPlayers: number } {
  const mod = getGameModule(gameId);
  const minPlayers =
    gameId === 'wavelength' && (config.targetMode === 'know_me' || config.targetMode === 'table')
      ? 3
      : mod.meta.minPlayers;
  return { minPlayers, maxPlayers: mod.meta.maxPlayers };
}

export function suggestAlternativeGames(
  playerCount: number,
  excludeGameIds: Set<GameId>,
  limit = 4
): PartyAlternativeGame[] {
  const candidates: PartyAlternativeGame[] = [];
  for (const mod of Object.values(GAME_REGISTRY)) {
    if (mod.meta.status !== 'ready') continue;
    if (excludeGameIds.has(mod.meta.id)) continue;
    if (playerCount >= mod.meta.minPlayers && playerCount <= mod.meta.maxPlayers) {
      candidates.push({
        gameId: mod.meta.id,
        name: mod.meta.name,
        minPlayers: mod.meta.minPlayers,
        maxPlayers: mod.meta.maxPlayers,
        tagline: mod.meta.tagline
      });
    }
  }
  return candidates.slice(0, limit);
}

export function evaluatePresetForPlayerCount(
  preset: PartyPresetDefinition,
  playerCount: number
): PartyPresetEvaluation {
  let recommendedMinPlayers = 0;
  let recommendedMaxPlayers = Number.POSITIVE_INFINITY;
  const stepGameIds = new Set(preset.steps.map((s) => s.gameId));

  const steps: PartyStepFitEvaluation[] = preset.steps.map((step, index) => {
    const { minPlayers, maxPlayers } = resolveStepEffectiveRange(step.gameId, step.config);
    recommendedMinPlayers = Math.max(recommendedMinPlayers, minPlayers);
    recommendedMaxPlayers = Math.min(recommendedMaxPlayers, maxPlayers);

    let fits = true;
    let reason: string | null = null;
    if (playerCount < minPlayers) {
      fits = false;
      reason = `至少需要 ${minPlayers} 人（当前 ${playerCount} 人）`;
    } else if (playerCount > maxPlayers) {
      fits = false;
      reason = `最多支持 ${maxPlayers} 人（当前 ${playerCount} 人），不移出玩家可替换为下方玩法`;
    }

    return {
      index,
      step,
      minPlayers,
      maxPlayers,
      fits,
      reason,
      alternatives: fits ? [] : suggestAlternativeGames(playerCount, stepGameIds)
    };
  });

  return {
    preset,
    playerCount,
    allFit: steps.every((s) => s.fits),
    recommendedMinPlayers,
    recommendedMaxPlayers: Number.isFinite(recommendedMaxPlayers) ? recommendedMaxPlayers : 16,
    steps
  };
}

export function instantiatePresetSteps(preset: PartyPresetDefinition): PartyQueueItemInput[] {
  return preset.steps.map((step) => ({
    gameId: step.gameId,
    label: step.label,
    // 深拷贝隔离每项配置快照，避免不同环节互相覆盖或继承上一场的高尺度偏好
    config: JSON.parse(JSON.stringify(step.config)) as Record<string, unknown>
  }));
}

export function getPartyPresetById(id: string): PartyPresetDefinition | undefined {
  return PARTY_PRESETS.find((preset) => preset.id === id);
}
