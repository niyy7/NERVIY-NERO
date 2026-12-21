import { Pool } from 'pg';
import type { NexusCoreConfig } from '../config/env.js';

export interface DbAvailabilityResult {
  configured: boolean;
  connected: boolean;
  latencyMs: number | null;
  engine: 'postgresql';
  message: string;
}

export function createPostgresPool(cfg: NexusCoreConfig): Pool | null {
  if (cfg.databaseUrl) {
    return new Pool({
      connectionString: cfg.databaseUrl,
      connectionTimeoutMillis: 2500,
      max: 8,
    });
  }
  const pw = process.env.POSTGRES_PASSWORD;
  if (!cfg.pg.host || !pw) {
    return null;
  }
  return new Pool({
    host: cfg.pg.host,
    port: cfg.pg.port,
    database: cfg.pg.database,
    user: cfg.pg.user,
    password: pw,
    connectionTimeoutMillis: 2500,
    max: 8,
  });
}

export async function checkDatabaseAvailability(pool: Pool | null): Promise<DbAvailabilityResult> {
  if (!pool) {
    return {
      configured: false,
      connected: false,
      latencyMs: null,
      engine: 'postgresql',
      message: 'PostgreSQL não configurado neste ambiente (defina DATABASE_URL ou suba docker-compose.yml).',
    };
  }
  const t0 = Date.now();
  try {
    await pool.query('SELECT 1 AS ok');
    return {
      configured: true,
      connected: true,
      latencyMs: Date.now() - t0,
      engine: 'postgresql',
      message: 'PostgreSQL disponível e respondendo.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Falha desconhecida ao consultar PostgreSQL.';
    return {
      configured: true,
      connected: false,
      latencyMs: Date.now() - t0,
      engine: 'postgresql',
      message: msg,
    };
  }
}
