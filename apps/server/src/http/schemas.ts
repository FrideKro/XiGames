import { z } from 'zod';
import { isValidGameId } from '@xigames/games';

export const loginBodySchema = z.object({
  username: z.string().trim().min(1, '请输入玩家昵称').max(64, '玩家昵称长度超出限制'),
  password: z.string().min(1, '请输入密码').max(256, '密码长度超出限制')
});

export const createRoomBodySchema = z.object({
  title: z.string().trim().max(32).optional(),
  gameId: z.string().refine(isValidGameId, '不支持的游戏类型'),
  config: z.record(z.unknown()).optional(),
  entryPolicy: z.enum(['guest', 'registered']).optional(),
  password: z.string().trim().max(20).nullable().optional()
});

export const updateSiteSettingsBodySchema = z.object({
  hideSite: z.boolean()
});

export const updateSelfProfileBodySchema = z.object({
  displayName: z.string().trim().min(1, '昵称不能为空').max(20).optional(),
  avatar: z.string().trim().min(1).max(8).optional(),
  avatarData: z
    .string()
    .max(48 * 1024, '头像图片体积过大')
    .nullable()
    .optional(),
  currentPassword: z.string().max(256).optional(),
  newPassword: z.string().min(6, '新密码至少 6 位').max(128).optional()
});

export const createUserBodySchema = z.object({
  username: z.string().trim().min(1, '请输入玩家昵称').max(20, '玩家昵称最多 20 个字符'),
  password: z
    .string()
    .max(128, '密码长度不能超过 128 位')
    .refine((val) => val.length === 0 || val.length >= 6, '密码至少 6 位')
    .optional(),
  displayName: z.string().trim().max(20).optional(),
  avatar: z.string().trim().max(8).optional(),
  avatarData: z
    .string()
    .max(48 * 1024, '头像图片体积过大')
    .nullable()
    .optional(),
  role: z.enum(['admin', 'user']).optional()
});

export const adminUpdateUserBodySchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, '玩家昵称不能为空')
    .max(20, '玩家昵称最多 20 个字符')
    .optional(),
  displayName: z
    .string()
    .trim()
    .min(1, '玩家昵称不能为空')
    .max(20, '玩家昵称最多 20 个字符')
    .optional(),
  avatar: z.string().trim().min(1).max(8).optional(),
  avatarData: z
    .string()
    .max(48 * 1024, '头像图片体积过大')
    .nullable()
    .optional(),
  role: z.enum(['admin', 'user']).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  password: z.string().min(6, '密码至少 6 位').max(128).optional()
});

export const partyShareOptionsSchema = z.object({
  includeStats: z.boolean().default(true),
  includeAwards: z.boolean().default(true),
  includeRecords: z.boolean().default(false),
  includeSummary: z.boolean().default(false),
  includeArtworks: z.boolean().default(false)
});

export const createShareBodySchema = z.object({
  title: z.string().trim().max(48).optional(),
  period: z.enum(['today', 'month', 'all']).default('all'),
  scope: z.enum(['mine', 'all']).default('mine'),
  recordId: z.string().trim().min(1).max(64).nullable().optional(),
  partySessionId: z.string().trim().min(1).max(64).nullable().optional(),
  shareOptions: partyShareOptionsSchema.nullable().optional(),
  includeLeaderboard: z.boolean().default(true),
  includeRecords: z.boolean().default(true),
  includeAchievements: z.boolean().default(true),
  expiryMode: z.enum(['today', '7d', '30d', 'forever']).default('7d')
});

export const joinRoomSocketSchema = z.object({
  inviteCode: z.string().max(64).optional(),
  roomId: z.string().max(64).optional(),
  name: z.string().max(64).optional(),
  avatar: z.string().max(32).optional(),
  roomPassword: z.string().max(32).optional(),
  reconnectToken: z.string().max(128).optional()
});

export const joinScreenSocketSchema = z.object({
  inviteCode: z.string().max(64).optional(),
  roomId: z.string().max(64).optional(),
  roomPassword: z.string().max(32).optional(),
  screenToken: z.string().max(128).optional()
});

export const verifyInviteBodySchema = z.object({
  name: z.string().max(64).optional(),
  roomPassword: z.string().max(32).optional()
});

export const updateProfileSocketSchema = z.object({
  name: z.string().max(64),
  avatar: z.string().max(32).optional().default('')
});

export const toggleReadySocketSchema = z.object({
  ready: z.boolean()
});

export const updateConfigSocketSchema = z.object({
  config: z.record(z.unknown())
});

export const switchGameSocketSchema = z.object({
  gameId: z.string().refine(isValidGameId, '未知游戏类型'),
  config: z.record(z.unknown()).optional()
});

export const toggleLockSocketSchema = z.object({
  locked: z.boolean()
});

export const updateEntryPolicySocketSchema = z.object({
  entryPolicy: z.enum(['guest', 'registered'])
});

export const updatePasswordSocketSchema = z.object({
  password: z.string().trim().max(20).nullable()
});

export const kickSocketSchema = z.object({
  targetPlayerId: z.string().min(1).max(64)
});

export const gameActionSocketSchema = z.object({
  type: z.string().min(1).max(64),
  payload: z.unknown().optional()
});

const partyQueueItemSchema = z.object({
  stepId: z.string().min(1).max(64).optional(),
  gameId: z.string().refine(isValidGameId, '未知游戏类型'),
  config: z.record(z.unknown()).optional(),
  label: z.string().trim().max(40).optional()
});

export const partyActionSocketSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('start'),
    title: z.string().trim().max(40).optional(),
    presetId: z.string().trim().max(40).nullable().optional(),
    steps: z.array(partyQueueItemSchema).min(1, '至少需要选择 1 个游戏环节').max(16)
  }),
  z.object({
    type: z.literal('update-queue'),
    steps: z.array(partyQueueItemSchema).min(1, '队列不能为空').max(16)
  }),
  z.object({
    type: z.literal('insert'),
    index: z.number().int().min(0).max(16).optional(),
    step: partyQueueItemSchema
  }),
  z.object({
    type: z.literal('skip'),
    stepId: z.string().min(1).max(64).optional(),
    discardCurrent: z.boolean().optional()
  }),
  z.object({
    type: z.literal('replay'),
    stepId: z.string().min(1).max(64).optional()
  }),
  z.object({
    type: z.literal('advance'),
    targetStepId: z.string().min(1).max(64).optional(),
    discardCurrent: z.boolean().optional()
  }),
  z.object({
    type: z.literal('end'),
    discardCurrent: z.boolean().optional()
  })
]);

export const expandWordBankBodySchema = z.object({
  bank: z.enum(['wordPairs', 'truthOrDarePrompts', 'tabooCards', 'fakeArtistWords']),
  count: z.number().int().min(1).max(35),
  theme: z.string().trim().max(80).optional(),
  questionType: z.enum(['mixed', 'rare-word', 'trivia']).optional(),
  choice: z.enum(['mixed', 'truth', 'dare']).optional(),
  relation: z.enum(['all', 'friends', 'besties', 'couple', 'drinking']).optional(),
  intensity: z.enum(['mixed', 'mild', 'flirt', 'spicy', 'intimate']).optional(),
  cardMode: z.enum(['mixed', 'word', 'action']).optional()
});

const httpUrlSchema = z
  .string()
  .trim()
  .min(1, '接口地址不能为空')
  .max(300, '接口地址过长')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, '请输入合法的 http:// 或 https:// 接口地址');

export const updateAiPolicyBodySchema = z.object({
  sortMode: z.enum(['manual', 'auto']).optional(),
  timeoutMs: z.number().int().min(1000).max(120_000).optional(),
  failoverThreshold: z.number().int().min(1).max(20).optional(),
  failoverCooldownMs: z.number().int().min(1000).max(3_600_000).optional(),
  envModelEnabled: z.boolean().optional(),
  envModelPriority: z.number().int().min(-10_000).max(100_000).optional()
});

export const createAiChannelBodySchema = z.object({
  name: z.string().trim().min(1, '渠道名称不能为空').max(60, '渠道名称不能超过 60 字'),
  baseUrl: httpUrlSchema,
  apiKey: z.string().trim().min(1, 'API Key 不能为空').max(500, 'API Key 过长'),
  enabled: z.boolean().optional()
});

export const updateAiChannelBodySchema = z.object({
  name: z.string().trim().min(1, '渠道名称不能为空').max(60, '渠道名称不能超过 60 字').optional(),
  baseUrl: httpUrlSchema.optional(),
  apiKey: z.string().trim().max(500, 'API Key 过长').optional(),
  enabled: z.boolean().optional()
});

export const createAiModelBodySchema = z.object({
  channelId: z.string().trim().min(1, '请选择所属渠道').max(64),
  model: z.string().trim().min(1, '模型名称不能为空').max(120, '模型名称过长'),
  label: z.string().trim().max(60, '显示别名不能超过 60 字').optional(),
  enabled: z.boolean().optional(),
  priority: z.number().int().min(-10_000).max(100_000).optional(),
  timeoutMs: z.number().int().min(1000).max(120_000).nullable().optional(),
  extraParams: z.string().max(4000, '推理参数不能超过 4000 字符').nullable().optional()
});

export const updateAiModelBodySchema = z.object({
  channelId: z.string().trim().min(1).max(64).optional(),
  model: z.string().trim().min(1, '模型名称不能为空').max(120, '模型名称过长').optional(),
  label: z.string().trim().max(60, '显示别名不能超过 60 字').optional(),
  enabled: z.boolean().optional(),
  priority: z.number().int().min(-10_000).max(100_000).optional(),
  timeoutMs: z.number().int().min(1000).max(120_000).nullable().optional(),
  extraParams: z.string().max(4000, '推理参数不能超过 4000 字符').nullable().optional()
});

export const reorderAiModelsBodySchema = z.object({
  orderedIds: z.array(z.string().trim().min(1).max(64)).min(1).max(200)
});
