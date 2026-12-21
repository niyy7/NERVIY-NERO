import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { loadConfig, redactSensitiveText, type NexusCoreConfig } from './config/env.js';
import { AppError } from './errors/AppError.js';
import { createPostgresPool } from './db/postgres.js';
import { createAiProvider } from './ai/provider.js';
import { registerV1Routes } from './routes/v1.js';
import { emitStructuredLog } from './utils/logger.js';

export async function buildNexusCoreApp(customConfig?: NexusCoreConfig) {
  const config = customConfig ?? loadConfig();
  const pool = createPostgresPool(config);
  const aiProvider = createAiProvider(config);
  const startedAt = Date.now();

  const app = Fastify({
    logger: false,
    trustProxy: true,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (config.allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error('Origem bloqueada pela política CORS do NEXUS CORE.'), false);
    },
    credentials: true,
  });

  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'NEXUS CORE API',
        description: 'Infraestrutura backend central do ecossistema NEXUS AXIOM (ARM64 / PostgreSQL / R$0).',
        version: '1.0.0',
      },
      tags: [
        { name: 'System', description: 'Saúde, disponibilidade PostgreSQL, ARM64 e configuração' },
        { name: 'Integrations', description: 'Contratos modulares NEXUS AXIOM, FLOCK, KlyraTalk, VYNTARA e SANTRA' },
      ],
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
  });

  app.setErrorHandler((err, req, reply) => {
    const isApp = err instanceof AppError;
    const statusCode = isApp ? err.statusCode : (Number((err as { statusCode?: number })?.statusCode) || 500);
    const code = isApp ? err.code : 'INTERNAL_ERROR';
    const message = redactSensitiveText(err instanceof Error ? err.message : 'Erro interno no servidor.');

    emitStructuredLog(statusCode >= 500 ? 'error' : 'warn', 'request_error', {
      statusCode,
      code,
      message,
      url: req.url,
    }, req.id);

    reply.code(statusCode).send({
      ok: false,
      error: {
        code,
        message,
        ...(isApp && err.details ? { details: err.details } : {}),
      },
    });
  });

  await registerV1Routes(app, { config, pool, aiProvider, startedAt });

  app.addHook('onClose', async () => {
    if (pool) {
      await pool.end().catch(() => {});
    }
  });

  return app;
}
