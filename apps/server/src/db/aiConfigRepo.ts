import type { ServerEnv } from '../config/env.js';
import { generateAiChannelId, generateAiModelId } from '../utils/id.js';
import type { AppDatabase } from './database.js';

export const ENV_CHANNEL_ID = 'env-default';
export const ENV_MODEL_ID = 'env-default-model';
const AI_POLICY_SETTING_KEY = 'ai_policy';

export const RESERVED_EXTRA_PARAM_KEYS = new Set(['model', 'messages', 'stream']);

export type AiSortMode = 'manual' | 'auto';
export type AiNodeSource = 'env' | 'custom';

export interface AiPolicyConfig {
  sortMode: AiSortMode;
  timeoutMs: number;
  failoverThreshold: number;
  failoverCooldownMs: number;
  envModelEnabled: boolean;
  envModelPriority: number;
}

export const DEFAULT_AI_POLICY: Readonly<AiPolicyConfig> = {
  sortMode: 'manual',
  timeoutMs: 10_000,
  failoverThreshold: 2,
  failoverCooldownMs: 60_000,
  envModelEnabled: true,
  envModelPriority: 0
};

export interface AiChannelRecord {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AiModelRecord {
  id: string;
  channelId: string;
  model: string;
  label: string;
  enabled: boolean;
  priority: number;
  timeoutMs: number | null;
  extraParams: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface AiChannelView {
  id: string;
  source: AiNodeSource;
  readonly: boolean;
  name: string;
  baseUrl: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AiResolvedEndpoint {
  id: string;
  source: AiNodeSource;
  readonly: boolean;
  channelId: string;
  channelName: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  label: string;
  channelEnabled: boolean;
  modelEnabled: boolean;
  enabled: boolean;
  configured: boolean;
  priority: number;
  timeoutMs: number | null;
  effectiveTimeoutMs: number;
  extraParams: Record<string, unknown> | null;
  extraParamsRaw: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface AiResolvedConfigSnapshot {
  policy: AiPolicyConfig;
  channels: AiChannelView[];
  endpoints: AiResolvedEndpoint[];
  allApiKeys: string[];
}

export class AiConfigValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiConfigValidationError';
  }
}

interface SiteSettingRow {
  value: string;
}

interface AiChannelRow {
  id: string;
  name: string;
  base_url: string;
  api_key: string;
  enabled: number;
  created_at: number;
  updated_at: number;
}

interface AiModelRow {
  id: string;
  channel_id: string;
  model: string;
  label: string;
  enabled: number;
  priority: number;
  timeout_ms: number | null;
  extra_params: string | null;
  created_at: number;
  updated_at: number;
}

type PreparedStmt = ReturnType<AppDatabase['db']['prepare']>;

export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.length <= 8) {
    return '****';
  }
  return `${trimmed.slice(0, 3)}****${trimmed.slice(-4)}`;
}

export function normalizeExtraParams(raw: string | null | undefined): {
  normalizedJson: string | null;
  parsed: Record<string, unknown> | null;
} {
  if (raw === undefined || raw === null) {
    return { normalizedJson: null, parsed: null };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { normalizedJson: null, parsed: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new AiConfigValidationError('推理参数必须是合法的 JSON 对象');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AiConfigValidationError(
      '推理参数必须是 JSON 对象，例如 {"chat_template_kwargs": {"enable_thinking": false}}'
    );
  }

  const record = parsed as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (RESERVED_EXTRA_PARAM_KEYS.has(key)) {
      throw new AiConfigValidationError(`推理参数不允许覆盖保留字段 "${key}"`);
    }
  }

  return {
    normalizedJson: JSON.stringify(record),
    parsed: record
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value);
  return Math.min(max, Math.max(min, rounded));
}

function mapChannelRow(row: AiChannelRow): AiChannelRecord {
  return {
    id: row.id,
    name: row.name,
    baseUrl: row.base_url,
    apiKey: row.api_key,
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapModelRow(row: AiModelRow): AiModelRecord {
  return {
    id: row.id,
    channelId: row.channel_id,
    model: row.model,
    label: row.label,
    enabled: row.enabled === 1,
    priority: row.priority,
    timeoutMs: row.timeout_ms,
    extraParams: row.extra_params,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class AiConfigRepo {
  private readonly db: AppDatabase['db'];
  private readonly selectSettingStmt: PreparedStmt;
  private readonly upsertSettingStmt: PreparedStmt;
  private readonly listChannelsStmt: PreparedStmt;
  private readonly getChannelStmt: PreparedStmt;
  private readonly insertChannelStmt: PreparedStmt;
  private readonly updateChannelStmt: PreparedStmt;
  private readonly deleteChannelStmt: PreparedStmt;
  private readonly listModelsStmt: PreparedStmt;
  private readonly getModelStmt: PreparedStmt;
  private readonly insertModelStmt: PreparedStmt;
  private readonly updateModelStmt: PreparedStmt;
  private readonly updateModelPriorityStmt: PreparedStmt;
  private readonly deleteModelStmt: PreparedStmt;
  private readonly maxPriorityStmt: PreparedStmt;

  constructor(database: AppDatabase) {
    this.db = database.db;
    this.selectSettingStmt = this.db.prepare(
      'SELECT value FROM site_settings WHERE key = ? LIMIT 1'
    );
    this.upsertSettingStmt = this.db.prepare(`
      INSERT INTO site_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `);
    this.listChannelsStmt = this.db.prepare(
      'SELECT * FROM ai_channels ORDER BY created_at ASC, id ASC'
    );
    this.getChannelStmt = this.db.prepare('SELECT * FROM ai_channels WHERE id = ? LIMIT 1');
    this.insertChannelStmt = this.db.prepare(`
      INSERT INTO ai_channels (id, name, base_url, api_key, enabled, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    this.updateChannelStmt = this.db.prepare(`
      UPDATE ai_channels
      SET name = ?, base_url = ?, api_key = ?, enabled = ?, updated_at = ?
      WHERE id = ?
    `);
    this.deleteChannelStmt = this.db.prepare('DELETE FROM ai_channels WHERE id = ?');

    this.listModelsStmt = this.db.prepare(
      'SELECT * FROM ai_models ORDER BY priority ASC, created_at ASC, id ASC'
    );
    this.getModelStmt = this.db.prepare('SELECT * FROM ai_models WHERE id = ? LIMIT 1');
    this.insertModelStmt = this.db.prepare(`
      INSERT INTO ai_models (
        id, channel_id, model, label, enabled, priority, timeout_ms, extra_params, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this.updateModelStmt = this.db.prepare(`
      UPDATE ai_models
      SET channel_id = ?, model = ?, label = ?, enabled = ?, priority = ?, timeout_ms = ?, extra_params = ?, updated_at = ?
      WHERE id = ?
    `);
    this.updateModelPriorityStmt = this.db.prepare(
      'UPDATE ai_models SET priority = ?, updated_at = ? WHERE id = ?'
    );
    this.deleteModelStmt = this.db.prepare('DELETE FROM ai_models WHERE id = ?');
    this.maxPriorityStmt = this.db.prepare('SELECT MAX(priority) AS maxPriority FROM ai_models');
  }

  getPolicy(): AiPolicyConfig {
    const row = this.selectSettingStmt.get(AI_POLICY_SETTING_KEY) as SiteSettingRow | undefined;
    if (!row?.value) {
      return { ...DEFAULT_AI_POLICY };
    }
    try {
      const raw = JSON.parse(row.value) as Partial<AiPolicyConfig>;
      return {
        sortMode: raw.sortMode === 'auto' ? 'auto' : 'manual',
        timeoutMs: clampInt(raw.timeoutMs, 1000, 120_000, DEFAULT_AI_POLICY.timeoutMs),
        failoverThreshold: clampInt(
          raw.failoverThreshold,
          1,
          20,
          DEFAULT_AI_POLICY.failoverThreshold
        ),
        failoverCooldownMs: clampInt(
          raw.failoverCooldownMs,
          1000,
          3_600_000,
          DEFAULT_AI_POLICY.failoverCooldownMs
        ),
        envModelEnabled:
          typeof raw.envModelEnabled === 'boolean'
            ? raw.envModelEnabled
            : DEFAULT_AI_POLICY.envModelEnabled,
        envModelPriority: clampInt(
          raw.envModelPriority,
          -10_000,
          100_000,
          DEFAULT_AI_POLICY.envModelPriority
        )
      };
    } catch {
      return { ...DEFAULT_AI_POLICY };
    }
  }

  updatePolicy(patch: Partial<AiPolicyConfig>): AiPolicyConfig {
    const current = this.getPolicy();
    const next: AiPolicyConfig = {
      sortMode:
        patch.sortMode === 'auto' || patch.sortMode === 'manual'
          ? patch.sortMode
          : current.sortMode,
      timeoutMs:
        patch.timeoutMs !== undefined
          ? clampInt(patch.timeoutMs, 1000, 120_000, current.timeoutMs)
          : current.timeoutMs,
      failoverThreshold:
        patch.failoverThreshold !== undefined
          ? clampInt(patch.failoverThreshold, 1, 20, current.failoverThreshold)
          : current.failoverThreshold,
      failoverCooldownMs:
        patch.failoverCooldownMs !== undefined
          ? clampInt(patch.failoverCooldownMs, 1000, 3_600_000, current.failoverCooldownMs)
          : current.failoverCooldownMs,
      envModelEnabled:
        typeof patch.envModelEnabled === 'boolean'
          ? patch.envModelEnabled
          : current.envModelEnabled,
      envModelPriority:
        patch.envModelPriority !== undefined
          ? clampInt(patch.envModelPriority, -10_000, 100_000, current.envModelPriority)
          : current.envModelPriority
    };

    this.upsertSettingStmt.run(AI_POLICY_SETTING_KEY, JSON.stringify(next), Date.now());
    return next;
  }

  listCustomChannels(): AiChannelRecord[] {
    const rows = this.listChannelsStmt.all() as unknown as AiChannelRow[];
    return rows.map(mapChannelRow);
  }

  getCustomChannel(id: string): AiChannelRecord | undefined {
    const row = this.getChannelStmt.get(id) as AiChannelRow | undefined;
    return row ? mapChannelRow(row) : undefined;
  }

  createChannel(input: {
    name: string;
    baseUrl: string;
    apiKey: string;
    enabled?: boolean;
  }): AiChannelRecord {
    const now = Date.now();
    const id = generateAiChannelId();
    const name = input.name.trim();
    const baseUrl = input.baseUrl.trim().replace(/\/+$/, '');
    const apiKey = input.apiKey.trim();
    const enabled = input.enabled ?? true;

    this.insertChannelStmt.run(id, name, baseUrl, apiKey, enabled ? 1 : 0, now, now);
    return { id, name, baseUrl, apiKey, enabled, createdAt: now, updatedAt: now };
  }

  updateChannel(
    id: string,
    patch: {
      name?: string;
      baseUrl?: string;
      apiKey?: string;
      enabled?: boolean;
    }
  ): AiChannelRecord | null {
    if (id === ENV_CHANNEL_ID) {
      throw new AiConfigValidationError('环境变量打底渠道不可修改');
    }
    const existing = this.getCustomChannel(id);
    if (!existing) {
      return null;
    }

    const now = Date.now();
    const next: AiChannelRecord = {
      ...existing,
      name: patch.name !== undefined ? patch.name.trim() : existing.name,
      baseUrl:
        patch.baseUrl !== undefined ? patch.baseUrl.trim().replace(/\/+$/, '') : existing.baseUrl,
      apiKey:
        patch.apiKey !== undefined && patch.apiKey.trim() !== ''
          ? patch.apiKey.trim()
          : existing.apiKey,
      enabled: patch.enabled !== undefined ? patch.enabled : existing.enabled,
      updatedAt: now
    };

    this.updateChannelStmt.run(
      next.name,
      next.baseUrl,
      next.apiKey,
      next.enabled ? 1 : 0,
      next.updatedAt,
      id
    );
    return next;
  }

  deleteChannel(id: string): boolean {
    if (id === ENV_CHANNEL_ID) {
      throw new AiConfigValidationError('环境变量打底渠道不可删除');
    }
    const result = this.deleteChannelStmt.run(id);
    return Number(result.changes) > 0;
  }

  listCustomModels(): AiModelRecord[] {
    const rows = this.listModelsStmt.all() as unknown as AiModelRow[];
    return rows.map(mapModelRow);
  }

  getCustomModel(id: string): AiModelRecord | undefined {
    const row = this.getModelStmt.get(id) as AiModelRow | undefined;
    return row ? mapModelRow(row) : undefined;
  }

  createModel(input: {
    channelId: string;
    model: string;
    label?: string;
    enabled?: boolean;
    priority?: number;
    timeoutMs?: number | null;
    extraParams?: string | null;
  }): AiModelRecord {
    if (input.channelId === ENV_CHANNEL_ID) {
      throw new AiConfigValidationError('环境变量渠道为只读打底渠道，请先新建自定义渠道再添加模型');
    }
    const channel = this.getCustomChannel(input.channelId);
    if (!channel) {
      throw new AiConfigValidationError('指定的 AI 渠道不存在');
    }

    const { normalizedJson } = normalizeExtraParams(input.extraParams);
    const now = Date.now();
    const id = generateAiModelId();
    const model = input.model.trim();
    const label = (input.label ?? '').trim();
    const enabled = input.enabled ?? true;
    const timeoutMs =
      input.timeoutMs === undefined || input.timeoutMs === null
        ? null
        : clampInt(input.timeoutMs, 1000, 120_000, DEFAULT_AI_POLICY.timeoutMs);

    let priority = input.priority;
    if (priority === undefined) {
      const row = this.maxPriorityStmt.get() as { maxPriority: number | null } | undefined;
      const envPriority = this.getPolicy().envModelPriority;
      const maxExisting = Math.max(row?.maxPriority ?? 0, envPriority);
      priority = maxExisting + 10;
    }

    this.insertModelStmt.run(
      id,
      input.channelId,
      model,
      label,
      enabled ? 1 : 0,
      priority,
      timeoutMs,
      normalizedJson,
      now,
      now
    );

    return {
      id,
      channelId: input.channelId,
      model,
      label,
      enabled,
      priority,
      timeoutMs,
      extraParams: normalizedJson,
      createdAt: now,
      updatedAt: now
    };
  }

  updateModel(
    id: string,
    patch: {
      channelId?: string;
      model?: string;
      label?: string;
      enabled?: boolean;
      priority?: number;
      timeoutMs?: number | null;
      extraParams?: string | null;
    }
  ): AiModelRecord | null {
    if (id === ENV_MODEL_ID) {
      const hasForbiddenChange =
        patch.channelId !== undefined ||
        patch.model !== undefined ||
        patch.label !== undefined ||
        patch.timeoutMs !== undefined ||
        patch.extraParams !== undefined;
      if (hasForbiddenChange) {
        throw new AiConfigValidationError('环境变量模型不可修改，仅支持启用/禁用与调整排序');
      }
      this.updatePolicy({
        ...(patch.enabled !== undefined ? { envModelEnabled: patch.enabled } : {}),
        ...(patch.priority !== undefined ? { envModelPriority: patch.priority } : {})
      });
      return null;
    }

    const existing = this.getCustomModel(id);
    if (!existing) {
      return null;
    }

    const nextChannelId = patch.channelId ?? existing.channelId;
    if (nextChannelId === ENV_CHANNEL_ID) {
      throw new AiConfigValidationError('不能将自定义模型移动到只读的环境变量渠道');
    }
    if (nextChannelId !== existing.channelId && !this.getCustomChannel(nextChannelId)) {
      throw new AiConfigValidationError('指定的 AI 渠道不存在');
    }

    const nextExtraParams =
      patch.extraParams !== undefined
        ? normalizeExtraParams(patch.extraParams).normalizedJson
        : existing.extraParams;

    const nextTimeoutMs =
      patch.timeoutMs === undefined
        ? existing.timeoutMs
        : patch.timeoutMs === null
          ? null
          : clampInt(patch.timeoutMs, 1000, 120_000, DEFAULT_AI_POLICY.timeoutMs);

    const now = Date.now();
    const next: AiModelRecord = {
      ...existing,
      channelId: nextChannelId,
      model: patch.model !== undefined ? patch.model.trim() : existing.model,
      label: patch.label !== undefined ? patch.label.trim() : existing.label,
      enabled: patch.enabled !== undefined ? patch.enabled : existing.enabled,
      priority: patch.priority !== undefined ? Math.round(patch.priority) : existing.priority,
      timeoutMs: nextTimeoutMs,
      extraParams: nextExtraParams,
      updatedAt: now
    };

    this.updateModelStmt.run(
      next.channelId,
      next.model,
      next.label,
      next.enabled ? 1 : 0,
      next.priority,
      next.timeoutMs,
      next.extraParams,
      next.updatedAt,
      id
    );
    return next;
  }

  deleteModel(id: string): boolean {
    if (id === ENV_MODEL_ID) {
      throw new AiConfigValidationError('环境变量模型不可删除，可选择禁用');
    }
    const result = this.deleteModelStmt.run(id);
    return Number(result.changes) > 0;
  }

  reorderModels(orderedIds: string[]): void {
    const now = Date.now();
    const seen = new Set<string>();
    const uniqueIds: string[] = [];
    for (const id of orderedIds) {
      if (!seen.has(id)) {
        seen.add(id);
        uniqueIds.push(id);
      }
    }

    let nextEnvPriority: number | undefined;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      uniqueIds.forEach((id, index) => {
        const priority = index * 10;
        if (id === ENV_MODEL_ID) {
          nextEnvPriority = priority;
        } else {
          this.updateModelPriorityStmt.run(priority, now, id);
        }
      });
      if (nextEnvPriority !== undefined) {
        this.updatePolicy({ envModelPriority: nextEnvPriority });
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  resolveSnapshot(env: ServerEnv): AiResolvedConfigSnapshot {
    const policy = this.getPolicy();
    const customChannels = this.listCustomChannels();
    const customModels = this.listCustomModels();

    const envApiKey = env.aiApiKey.trim();
    const envBaseUrl = env.aiBaseUrl.trim().replace(/\/+$/, '');
    const envModelName = env.aiModel.trim();
    const envConfigured = Boolean(envApiKey && envBaseUrl && envModelName);

    const envChannelView: AiChannelView = {
      id: ENV_CHANNEL_ID,
      source: 'env',
      readonly: true,
      name: '环境变量默认渠道',
      baseUrl: envBaseUrl,
      hasApiKey: Boolean(envApiKey),
      apiKeyMasked: maskApiKey(envApiKey),
      enabled: true,
      createdAt: 0,
      updatedAt: 0
    };

    const channelMap = new Map<string, AiChannelRecord>();
    const channelViews: AiChannelView[] = [envChannelView];
    const allApiKeys: string[] = [];
    if (envApiKey) {
      allApiKeys.push(envApiKey);
    }

    for (const ch of customChannels) {
      channelMap.set(ch.id, ch);
      if (ch.apiKey.trim()) {
        allApiKeys.push(ch.apiKey.trim());
      }
      channelViews.push({
        id: ch.id,
        source: 'custom',
        readonly: false,
        name: ch.name,
        baseUrl: ch.baseUrl,
        hasApiKey: Boolean(ch.apiKey.trim()),
        apiKeyMasked: maskApiKey(ch.apiKey),
        enabled: ch.enabled,
        createdAt: ch.createdAt,
        updatedAt: ch.updatedAt
      });
    }

    const endpoints: AiResolvedEndpoint[] = [
      {
        id: ENV_MODEL_ID,
        source: 'env',
        readonly: true,
        channelId: ENV_CHANNEL_ID,
        channelName: envChannelView.name,
        baseUrl: envBaseUrl,
        apiKey: envApiKey,
        model: envModelName,
        label: 'ENV 默认模型',
        channelEnabled: true,
        modelEnabled: policy.envModelEnabled,
        enabled: policy.envModelEnabled,
        configured: envConfigured,
        priority: policy.envModelPriority,
        timeoutMs: null,
        effectiveTimeoutMs: policy.timeoutMs,
        extraParams: null,
        extraParamsRaw: null,
        createdAt: 0,
        updatedAt: 0
      }
    ];

    for (const mdl of customModels) {
      const ch = channelMap.get(mdl.channelId);
      if (!ch) continue;
      let parsedExtra: Record<string, unknown> | null = null;
      if (mdl.extraParams) {
        try {
          parsedExtra = normalizeExtraParams(mdl.extraParams).parsed;
        } catch {
          parsedExtra = null;
        }
      }
      const configured = Boolean(ch.apiKey.trim() && ch.baseUrl.trim() && mdl.model.trim());
      endpoints.push({
        id: mdl.id,
        source: 'custom',
        readonly: false,
        channelId: ch.id,
        channelName: ch.name,
        baseUrl: ch.baseUrl,
        apiKey: ch.apiKey,
        model: mdl.model,
        label: mdl.label,
        channelEnabled: ch.enabled,
        modelEnabled: mdl.enabled,
        enabled: ch.enabled && mdl.enabled,
        configured,
        priority: mdl.priority,
        timeoutMs: mdl.timeoutMs,
        effectiveTimeoutMs: mdl.timeoutMs ?? policy.timeoutMs,
        extraParams: parsedExtra,
        extraParamsRaw: mdl.extraParams,
        createdAt: mdl.createdAt,
        updatedAt: mdl.updatedAt
      });
    }

    endpoints.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      return a.id.localeCompare(b.id);
    });

    return {
      policy,
      channels: channelViews,
      endpoints,
      allApiKeys
    };
  }
}
