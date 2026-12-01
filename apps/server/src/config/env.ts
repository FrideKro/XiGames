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
  AI_MODEL: z.string().trim().default('deepseek-chat')
});

export interface ServerEnv {
  nodeEnv: 'development' | 'production' | 'test';
  host: string;
  port: number;
  publicOrigin: string;
  adminUsername: string;
  adminPassword: string;
  adminPasswordIsDefaultDev: boolean;
  adminSessionSecret: string;
  databasePath: string;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
}

export function loadServerEnv(overrides: Record<string, string | undefined> = {}): ServerEnv {
  const merged = {
    ...process.env,
    ...overrides
  };

  // 处理空字符串 ADMIN_USERNAME 回退为默认 admin
  if (typeof merged.ADMIN_USERNAME === 'string' && merged.ADMIN_USERNAME.trim() === '') {
    merged.ADMIN_USERNAME = undefined;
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
  }

  const trimmedSecret = parsed.ADMIN_SESSION_SECRET?.trim() ?? '';
  const adminSessionSecret =
    trimmedSecret.length >= 16 ? trimmedSecret : randomBytes(32).toString('hex');

  return {
    nodeEnv: parsed.NODE_ENV,
    host: parsed.HOST,
    port: parsed.PORT,
    publicOrigin: parsed.PUBLIC_ORIGIN.replace(/\/+$/, ''),
    adminUsername: parsed.ADMIN_USERNAME,
    adminPassword,
    adminPasswordIsDefaultDev,
    adminSessionSecret,
    databasePath: parsed.DATABASE_PATH,
    aiBaseUrl: parsed.AI_BASE_URL,
    aiApiKey: parsed.AI_API_KEY,
    aiModel: parsed.AI_MODEL
  };
}
