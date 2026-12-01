import { z } from 'zod';
import type { GameConfigField, GameMeta, GameModule } from '@xigames/shared';

export const turtleSoupConfigSchema = z.object({
  source: z.enum(['builtin', 'ai']).default('ai'),
  genre: z.enum(['classic', 'urban', 'thriller', 'comedy']).default('classic'),
  maxHints: z.number().int().min(0).max(5).default(2)
});

export type TurtleSoupConfig = z.infer<typeof turtleSoupConfigSchema>;

export interface TurtleSoupServerState {
  title: string;
  surface: string;
  genre: TurtleSoupConfig['genre'];
  remainingHints: number;
  secretTruth: string;
  sampleLog: Array<{ question: string; verdict: string }>;
}

export interface TurtleSoupClientState {
  kind: 'turtle-soup';
  title: string;
  surface: string;
  genre: TurtleSoupConfig['genre'];
  remainingHints: number;
  sampleLog: Array<{ question: string; verdict: string }>;
  note: string;
}

export type TurtleSoupAction = { type: 'noop'; payload?: unknown };

export const turtleSoupMeta: GameMeta = {
  id: 'turtle-soup',
  name: 'AI 海龟汤',
  tagline: '全员都是玩家 · AI 裁判流式回复是/否/无关',
  description:
    '无需牺牲一位朋友当主持人！AI 持有完整汤底，实时判定玩家提问并自动提炼关键线索板（阶段 3 接入流式 AI 裁判）。',
  minPlayers: 1,
  maxPlayers: 10,
  estimatedMinutes: '10-20 分钟',
  tags: ['AI裁判', '合作推理', '流式回复'],
  aiPowered: true,
  status: 'preview'
};

export const turtleSoupConfigFields: GameConfigField[] = [
  {
    key: 'source',
    label: '题目来源',
    type: 'select',
    options: [
      { label: 'AI 现编/题库混合', value: 'ai' },
      { label: '仅本地精选汤库', value: 'builtin' }
    ]
  },
  {
    key: 'genre',
    label: '题材偏好',
    type: 'select',
    options: [
      { label: '本格推理', value: 'classic' },
      { label: '都市日常', value: 'urban' },
      { label: '微恐脑洞', value: 'thriller' },
      { label: '搞笑反转', value: 'comedy' }
    ]
  },
  {
    key: 'maxHints',
    label: 'AI 提示次数上限',
    description: '卡壳时房主可消耗提示次数获取线索',
    type: 'number',
    min: 0,
    max: 5,
    step: 1
  }
];

export const turtleSoupModule: GameModule<
  TurtleSoupConfig,
  TurtleSoupServerState,
  TurtleSoupClientState,
  TurtleSoupAction
> = {
  meta: turtleSoupMeta,
  configSchema: turtleSoupConfigSchema,
  defaultConfig: turtleSoupConfigSchema.parse({}),
  configFields: turtleSoupConfigFields,

  createInitialState({ config }) {
    return {
      title: '半夜的电梯停在了 7 楼',
      surface:
        '凌晨两点，加班回家的程序员独自走进空无一人的电梯，按了 12 楼。电梯却在 7 楼停下并打开了门，他看了一眼门外，立刻疯狂按关门键。第二天新闻报道这栋楼昨夜发生了命案。',
      genre: config.genre,
      remainingHints: config.maxHints,
      secretTruth: '阶段 3 接入完整汤底与 AI 裁判判定引擎',
      sampleLog: [
        { question: '门外有人正在作案吗？', verdict: '否（阶段 3 将由 AI 裁判实时判定）' }
      ]
    };
  },

  reduce(state) {
    return { state };
  },

  projectState(state) {
    return {
      kind: 'turtle-soup',
      title: state.title,
      surface: state.surface,
      genre: state.genre,
      remainingHints: state.remainingHints,
      sampleLog: state.sampleLog,
      note: '阶段 1 底座预览态：已验证房内无缝切游戏与配置透传，流式 AI 裁判将于阶段 3 上线。'
    };
  }
};
