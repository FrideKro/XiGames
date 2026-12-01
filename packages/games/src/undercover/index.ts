import { z } from 'zod';
import type { GameConfigField, GameMeta, GameModule } from '@xigames/shared';

export const undercoverConfigSchema = z.object({
  undercoverCount: z.number().int().min(1).max(3).default(1),
  blankCount: z.number().int().min(0).max(2).default(0),
  wordSource: z.enum(['ai', 'builtin']).default('ai'),
  theme: z.string().trim().max(30).default('日常美食'),
  allowBlankGuess: z.boolean().default(true)
});

export type UndercoverConfig = z.infer<typeof undercoverConfigSchema>;

export type UndercoverRole = 'civilian' | 'undercover' | 'blank';

export interface UndercoverServerState {
  stage: 'preview-dealt' | 'preview-revealed';
  category: string;
  civilianWord: string;
  undercoverWord: string;
  speakerOrder: string[];
  currentSpeakerIndex: number;
  rolesByPlayer: Record<
    string,
    {
      role: UndercoverRole;
      word: string | null;
    }
  >;
  startedAt: number;
}

export interface UndercoverClientState {
  kind: 'undercover';
  stage: 'preview-dealt' | 'preview-revealed';
  category: string;
  myWord: string | null;
  myRoleLabel?: string;
  speakerOrder: string[];
  currentSpeakerId: string | null;
  revealedRoles?: Record<string, { role: UndercoverRole; word: string | null }>;
  note: string;
}

export type UndercoverAction =
  | { type: 'next-speaker'; payload?: unknown }
  | { type: 'toggle-reveal'; payload?: unknown };

const PREVIEW_WORD_PAIRS = [
  { category: '日常饮品', civilianWord: '珍珠奶茶', undercoverWord: '芝士奶盖' },
  { category: '经典美食', civilianWord: '火锅', undercoverWord: '麻辣烫' },
  { category: '休闲娱乐', civilianWord: '狼人杀', undercoverWord: '剧本杀' },
  { category: '生活物品', civilianWord: '蓝牙耳机', undercoverWord: '头戴耳机' }
] as const;

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export const undercoverMeta: GameMeta = {
  id: 'undercover',
  name: '谁是卧底',
  tagline: '词卡防窥 · AI 主题发词 · 经典轮流发言投票',
  description:
    '平民拿到相同词语，卧底拿到相似词，白板无词全靠现场编。阶段 1 已实现服务端视角隔离发词与长按防窥演示，阶段 2 接入完整 AI 词库与投票出局。',
  minPlayers: 3,
  maxPlayers: 12,
  estimatedMinutes: '10-15 分钟',
  tags: ['4-6人极佳', 'AI发词', '防偷看'],
  aiPowered: true,
  status: 'ready'
};

export const undercoverConfigFields: GameConfigField[] = [
  {
    key: 'undercoverCount',
    label: '卧底人数',
    description: '4-6 人局建议设为 1 人',
    type: 'number',
    min: 1,
    max: 3,
    step: 1
  },
  {
    key: 'blankCount',
    label: '白板人数',
    description: '白板没有词，靠听描述现编（6 人局推荐 1 个）',
    type: 'number',
    min: 0,
    max: 2,
    step: 1
  },
  {
    key: 'wordSource',
    label: '词库来源',
    type: 'select',
    options: [
      { label: 'AI 实时生成（本地兜底）', value: 'ai' },
      { label: '仅本地精选词库', value: 'builtin' }
    ]
  },
  {
    key: 'theme',
    label: 'AI 出词主题',
    description: '例如：日常美食、二次元、互联网黑话、校园生活',
    type: 'text',
    placeholder: '日常美食',
    maxLength: 30
  },
  {
    key: 'allowBlankGuess',
    label: '允许白板猜词翻盘',
    description: '白板出局前若猜中平民词可直接逆转获胜',
    type: 'boolean'
  }
];

export const undercoverModule: GameModule<
  UndercoverConfig,
  UndercoverServerState,
  UndercoverClientState,
  UndercoverAction
> = {
  meta: undercoverMeta,
  configSchema: undercoverConfigSchema,
  defaultConfig: undercoverConfigSchema.parse({}),
  configFields: undercoverConfigFields,

  createInitialState({ players, config, now }) {
    const pair =
      PREVIEW_WORD_PAIRS[Math.floor(Math.random() * PREVIEW_WORD_PAIRS.length)] ??
      PREVIEW_WORD_PAIRS[0];
    const shuffledIds = shuffle(players.map((p) => p.id));

    // 确保至少保留 1 名平民
    const maxSpecial = Math.max(0, shuffledIds.length - 1);
    const undercoverNum = Math.min(config.undercoverCount, Math.max(1, maxSpecial));
    const blankNum = Math.min(config.blankCount, Math.max(0, maxSpecial - undercoverNum));

    const rolesByPlayer: UndercoverServerState['rolesByPlayer'] = {};
    shuffledIds.forEach((playerId, idx) => {
      if (idx < undercoverNum) {
        rolesByPlayer[playerId] = { role: 'undercover', word: pair.undercoverWord };
      } else if (idx < undercoverNum + blankNum) {
        rolesByPlayer[playerId] = { role: 'blank', word: null };
      } else {
        rolesByPlayer[playerId] = { role: 'civilian', word: pair.civilianWord };
      }
    });

    return {
      stage: 'preview-dealt',
      category: config.theme.trim() ? `${pair.category}（主题：${config.theme.trim()}）` : pair.category,
      civilianWord: pair.civilianWord,
      undercoverWord: pair.undercoverWord,
      speakerOrder: shuffle(players.map((p) => p.id)),
      currentSpeakerIndex: 0,
      rolesByPlayer,
      startedAt: now
    };
  },

  reduce(state, action, context) {
    if (action.type === 'next-speaker') {
      if (!context.isAdmin) {
        return {
          state,
          toast: { level: 'warn', message: '仅房主可切换下一位发言人' }
        };
      }
      const nextIndex =
        state.speakerOrder.length > 0
          ? (state.currentSpeakerIndex + 1) % state.speakerOrder.length
          : 0;
      return {
        state: {
          ...state,
          currentSpeakerIndex: nextIndex
        }
      };
    }

    if (action.type === 'toggle-reveal') {
      if (!context.isAdmin) {
        return {
          state,
          toast: { level: 'warn', message: '仅房主可公开演示底牌' }
        };
      }
      return {
        state: {
          ...state,
          stage: state.stage === 'preview-dealt' ? 'preview-revealed' : 'preview-dealt'
        }
      };
    }

    return { state };
  },

  projectState(state, playerId) {
    const mine = state.rolesByPlayer[playerId];
    const isRevealed = state.stage === 'preview-revealed';

    const clientState: UndercoverClientState = {
      kind: 'undercover',
      stage: state.stage,
      category: state.category,
      myWord: mine ? mine.word : null,
      speakerOrder: state.speakerOrder,
      currentSpeakerId: state.speakerOrder[state.currentSpeakerIndex] ?? null,
      note: '阶段 1 发牌与视角隔离演示中；完整 AI 出词与投票结算将于阶段 2 接入。'
    };

    if (isRevealed && mine) {
      clientState.myRoleLabel =
        mine.role === 'undercover' ? '卧底' : mine.role === 'blank' ? '白板' : '平民';
      clientState.revealedRoles = state.rolesByPlayer;
    }

    return clientState;
  }
};
