import { z } from 'zod';
import type { GameConfigField, GameMeta, GameModule } from '@xigames/shared';

export const bluffConfigSchema = z.object({
  rounds: z.number().int().min(1).max(8).default(3),
  questionType: z.enum(['mixed', 'rare-word', 'trivia']).default('mixed'),
  writeSeconds: z.number().int().min(20).max(120).default(45)
});

export type BluffConfig = z.infer<typeof bluffConfigSchema>;

export interface BluffServerState {
  currentRound: number;
  totalRounds: number;
  promptTitle: string;
  promptQuestion: string;
  realAnswer: string;
  writeSeconds: number;
}

export interface BluffClientState {
  kind: 'bluff';
  currentRound: number;
  totalRounds: number;
  promptTitle: string;
  promptQuestion: string;
  writeSeconds: number;
  note: string;
}

export type BluffAction = { type: 'noop'; payload?: unknown };

export const bluffMeta: GameMeta = {
  id: 'bluff',
  name: '瞎掰王',
  tagline: '胡说八道骗投票 · 真假冷知识乱斗',
  description:
    '面对极度冷门的生僻词或离谱冷知识，全员匿名编造“看起来最像真的”解释。系统混入真答案后一起投票，骗到别人就能拿分！（阶段 3 接入完整对局）',
  minPlayers: 3,
  maxPlayers: 10,
  estimatedMinutes: '10-15 分钟',
  tags: ['爆笑破冰', '匿名创作', '计分排行'],
  aiPowered: true,
  status: 'preview'
};

export const bluffConfigFields: GameConfigField[] = [
  {
    key: 'rounds',
    label: '总轮数',
    type: 'number',
    min: 1,
    max: 8,
    step: 1
  },
  {
    key: 'questionType',
    label: '题库类型',
    type: 'select',
    options: [
      { label: '冷词 + 冷知识混合', value: 'mixed' },
      { label: '生僻冷词释义', value: 'rare-word' },
      { label: '离谱冷知识问答', value: 'trivia' }
    ]
  },
  {
    key: 'writeSeconds',
    label: '每轮编造倒计时（秒）',
    type: 'number',
    min: 20,
    max: 120,
    step: 5
  }
];

export const bluffModule: GameModule<
  BluffConfig,
  BluffServerState,
  BluffClientState,
  BluffAction
> = {
  meta: bluffMeta,
  configSchema: bluffConfigSchema,
  defaultConfig: bluffConfigSchema.parse({}),
  configFields: bluffConfigFields,

  createInitialState({ config }) {
    return {
      currentRound: 1,
      totalRounds: config.rounds,
      promptTitle: '冷词猜义 · 示例题目',
      promptQuestion: '请问古汉语中的「叆叇（ài dài）」是什么意思？',
      realAnswer: '形容云彩很厚、浓云蔽日的样子。',
      writeSeconds: config.writeSeconds
    };
  },

  reduce(state) {
    return { state };
  },

  projectState(state) {
    return {
      kind: 'bluff',
      currentRound: state.currentRound,
      totalRounds: state.totalRounds,
      promptTitle: state.promptTitle,
      promptQuestion: state.promptQuestion,
      writeSeconds: state.writeSeconds,
      note: '阶段 1 底座预览态：匿名提交假答案、混入真答案乱序投票与揭晓计分将于阶段 3 上线。'
    };
  }
};
