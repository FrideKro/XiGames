import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../../..');

for (const envPath of [path.join(REPO_ROOT, '.env'), path.resolve(process.cwd(), '.env')]) {
  if (existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  PUBLIC_ORIGIN: z.string().trim().default(''),
  ADMIN_USERNAME: z.string().trim().min(1).default('admin'),
  ADMIN_PASSWORD: z.string().optional(),
  ADMIN_SESSION_SECRET: z.string().optional(),
  DATABASE_PATH: z.string().trim().min(1).default('./data/xigames.sqlite'),
  AI_BASE_URL: z.string().trim().default('https://api.deepseek.com/v1'),
  AI_API_KEY: z.string().trim().default(''),
  AI_MODEL: z.string().trim().default('deepseek-chat'),
  AI_DISABLE_THINKING: z
    .string()
    .trim()
    .optional()
    .transform((value) => {
      const normalized = value?.toLowerCase();
      return normalized === 'true' || normalized === '1' || normalized === 'yes';
    }),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(15_000),
  TRUST_PROXY: z.string().trim().optional()
});

export type TrustProxyConfig = boolean | number | string | string[];

const PLACEHOLDER_PASSWORDS = new Set(['change-me-please', 'admin123']);
const PLACEHOLDER_SESSION_SECRET = 'replace-with-a-long-random-secret';

export function parseTrustProxy(
  raw: string | undefined,
  nodeEnv: 'development' | 'production' | 'test'
): TrustProxyConfig {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return nodeEnv === 'production' ? 1 : false;
  }

  const normalized = trimmed.toLowerCase();
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }
  if (normalized === 'true') {
    return true;
  }
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }

  const parts = trimmed
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return nodeEnv === 'production' ? 1 : false;
  }
  return parts.length === 1 ? parts[0]! : parts;
}

export interface ServerEnv {
  nodeEnv: 'development' | 'production' | 'test';
  host: string;
  port: number;
  publicOrigin: string;
  trustProxy: TrustProxyConfig;
  adminUsername: string;
  adminPassword: string;
  adminPasswordIsDefaultDev: boolean;
  adminSessionSecret: string;
  adminSessionSecretIsEphemeral: boolean;
  databasePath: string;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  aiDisableThinking: boolean;
  aiTimeoutMs: number;
}

export function loadServerEnv(overrides: Record<string, string | undefined> = {}): ServerEnv {
  const merged = {
    ...process.env,
    ...overrides
  };

  // 处理空字符串 ADMIN_USERNAME / AI_TIMEOUT_MS 回退为默认值
  if (typeof merged.ADMIN_USERNAME === 'string' && merged.ADMIN_USERNAME.trim() === '') {
    merged.ADMIN_USERNAME = undefined;
  }
  if (typeof merged.AI_TIMEOUT_MS === 'string' && merged.AI_TIMEOUT_MS.trim() === '') {
    merged.AI_TIMEOUT_MS = undefined;
  }

  const parsed = rawEnvSchema.parse(merged);

  const trimmedPassword = parsed.ADMIN_PASSWORD?.trim() ?? '';
  let adminPassword = trimmedPassword;
  let adminPasswordIsDefaultDev = false;

  if (!adminPassword) {
    if (parsed.NODE_ENV === 'production') {
      throw new Error(
        '生产环境必须配置环境变量 ADMIN_PASSWORD，禁止以空密码或默认密码启动。'
      );
    }
    adminPassword = 'admin123';
    adminPasswordIsDefaultDev = true;
  } else if (
    parsed.NODE_ENV === 'production' &&
    (PLACEHOLDER_PASSWORDS.has(adminPassword) || adminPassword.length < 8)
  ) {
    throw new Error(
      '生产环境 ADMIN_PASSWORD 强度不足，长度至少 8 位且禁止使用示例占位密码。'
    );
  }

  const trimmedSecret = parsed.ADMIN_SESSION_SECRET?.trim() ?? '';
  const isPlaceholderSecret = trimmedSecret === PLACEHOLDER_SESSION_SECRET;
  const hasValidSecret =
    trimmedSecret.length >= 16 && !(parsed.NODE_ENV === 'production' && isPlaceholderSecret);
  const adminSessionSecretIsEphemeral = !hasValidSecret;
  const adminSessionSecret = hasValidSecret ? trimmedSecret : randomBytes(32).toString('hex');

  return {
    nodeEnv: parsed.NODE_ENV,
    host: parsed.HOST,
    port: parsed.PORT,
    publicOrigin: parsed.PUBLIC_ORIGIN.replace(/\/+$/, ''),
    trustProxy: parseTrustProxy(parsed.TRUST_PROXY, parsed.NODE_ENV),
    adminUsername: parsed.ADMIN_USERNAME,
    adminPassword,
    adminPasswordIsDefaultDev,
    adminSessionSecret,
    adminSessionSecretIsEphemeral,
    databasePath: parsed.DATABASE_PATH,
    aiBaseUrl: parsed.AI_BASE_URL,
    aiApiKey: parsed.AI_API_KEY,
    aiModel: parsed.AI_MODEL,
    aiDisableThinking: parsed.AI_DISABLE_THINKING,
    aiTimeoutMs: parsed.AI_TIMEOUT_MS
  };
}
