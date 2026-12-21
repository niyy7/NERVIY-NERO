import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  DATABASE_URL: z.string().trim().optional().default(''),
  POSTGRES_HOST: z.string().trim().optional().default(''),
  POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  POSTGRES_DB: z.string().trim().optional().default('nexus_core'),
  POSTGRES_USER: z.string().trim().optional().default('nexus'),
  POSTGRES_PASSWORD: z.string().optional().default(''),
  REDIS_ENABLED: z.enum(['true', 'false']).optional().default('false'),
  REDIS_URL: z.string().trim().optional().default(''),
  NEXUS_CORE_SHARED_SECRET: z.string().optional().default(''),
  ALLOWED_ORIGINS: z
    .string()
    .optional()
    .default('http://localhost:3000,http://127.0.0.1:3000'),
  AI_PROVIDER_MODE: z
    .enum(['unconfigured', 'gemini', 'openrouter', 'test_simulated'])
    .optional()
    .default('unconfigured'),
});

export interface NexusCoreConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  host: string;
  databaseUrl: string;
  pg: {
    host: string;
    port: number;
    database: string;
    user: string;
    passwordSet: boolean;
  };
  redisEnabled: boolean;
  redisConfigured: boolean;
  sharedSecretConfigured: boolean;
  allowedOrigins: string[];
  aiProviderMode: 'unconfigured' | 'gemini' | 'openrouter' | 'test_simulated';
  budgetTier: 'FREE_R0';
}

export function loadConfig(rawEnv: NodeJS.ProcessEnv = process.env): NexusCoreConfig {
  const parsed = EnvSchema.parse(rawEnv);
  const allowedOrigins = parsed.ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    host: parsed.HOST,
    databaseUrl: parsed.DATABASE_URL,
    pg: {
      host: parsed.POSTGRES_HOST,
      port: parsed.POSTGRES_PORT,
      database: parsed.POSTGRES_DB,
      user: parsed.POSTGRES_USER,
      passwordSet: Boolean(parsed.POSTGRES_PASSWORD),
    },
    redisEnabled: parsed.REDIS_ENABLED === 'true',
    redisConfigured: Boolean(parsed.REDIS_URL),
    sharedSecretConfigured: Boolean(parsed.NEXUS_CORE_SHARED_SECRET),
    allowedOrigins,
    aiProviderMode: parsed.AI_PROVIDER_MODE,
    budgetTier: 'FREE_R0',
  };
}

export function redactSensitiveText(input: string): string {
  return String(input || '').replace(
    /(AIza[0-9A-Za-z_-]{16,}|sk-[0-9A-Za-z_-]{12,}|ghp_[0-9A-Za-z]{12,}|hf_[0-9A-Za-z]{12,}|postgres(?:ql)?:\/\/[^:\s]+:[^@\s]+@)/g,
    '[REDACTED]',
  );
}

export function getPublicConfigSnapshot(cfg: NexusCoreConfig) {
  return {
    nodeEnv: cfg.nodeEnv,
    port: cfg.port,
    host: cfg.host,
    budgetTier: cfg.budgetTier,
    postgresConfigured: Boolean(cfg.databaseUrl || (cfg.pg.host && cfg.pg.passwordSet)),
    postgresTarget: cfg.pg.host ? `${cfg.pg.host}:${cfg.pg.port}/${cfg.pg.database}` : 'unconfigured',
    redisOptionalEnabled: cfg.redisEnabled,
    sharedSecretConfigured: cfg.sharedSecretConfigured,
    allowedOriginsCount: cfg.allowedOrigins.length,
    aiProviderMode: cfg.aiProviderMode,
  };
}
