import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { getPublicConfigSnapshot, type NexusCoreConfig } from '../config/env.js';
import { AppError } from '../errors/AppError.js';
import { checkDatabaseAvailability } from '../db/postgres.js';
import { inspectArm64Compatibility } from '../utils/arm64.js';
import { HandshakeSchema, MODULE_CONTRACTS } from '../contracts/modules.js';
import { emitStructuredLog } from '../utils/logger.js';
import type { AiProviderAdapter } from '../ai/provider.js';

export interface RouteContext {
  config: NexusCoreConfig;
  pool: Pool | null;
  aiProvider: AiProviderAdapter;
  startedAt: number;
}

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function registerV1Routes(app: FastifyInstance, ctx: RouteContext) {
  app.get('/api/v1/health', {
    schema: {
      description: 'Healthcheck básico do NEXUS CORE.',
      tags: ['System'],
    },
  }, async () => ({
    ok: true,
    service: 'nexus-core',
    version: 'v1',
    uptimeSec: Math.round((Date.now() - ctx.startedAt) / 1000),
    budgetTier: ctx.config.budgetTier,
    timestamp: new Date().toISOString(),
  }));

  app.get('/api/v1/ready', {
    schema: {
      description: 'Verifica disponibilidade real do PostgreSQL e recursos da infraestrutura.',
      tags: ['System'],
    },
  }, async (_req, reply) => {
    const db = await checkDatabaseAvailability(ctx.pool);
    const arm64 = inspectArm64Compatibility();
    const status = db.connected ? 200 : 200;
    reply.code(status);
    return {
      ok: true,
      readyForDatabase: db.connected,
      database: db,
      arm64: {
        arch: arm64.arch,
        oracleAmpereA1Ready: arm64.oracleAmpereA1Ready,
        isArm64Native: arm64.isArm64Native,
      },
      aiProvider: {
        id: ctx.aiProvider.id,
        configured: ctx.aiProvider.isConfigured(),
      },
    };
  });

  app.get('/api/v1/system/arm64', {
    schema: {
      description: 'Compatibilidade ARM64, Ubuntu Server e Oracle Cloud Ampere A1.',
      tags: ['System'],
    },
  }, async () => ({
    ok: true,
    report: inspectArm64Compatibility(),
  }));

  app.get('/api/v1/system/config', {
    schema: {
      description: 'Snapshot público e sanitizado das configurações de runtime (zero segredos).',
      tags: ['System'],
    },
  }, async () => ({
    ok: true,
    config: getPublicConfigSnapshot(ctx.config),
  }));

  app.get('/api/v1/integrations/contracts', {
    schema: {
      description: 'Lista contratos de integração para NEXUS AXIOM, FLOCK, KlyraTalk, VYNTARA, SANTRA e núcleos base.',
      tags: ['Integrations'],
    },
  }, async () => ({
    ok: true,
    apiVersion: 'v1',
    contracts: MODULE_CONTRACTS,
  }));

  app.post('/api/v1/integrations/handshake', {
    schema: {
      description: 'Valida e registra handshake de integração com módulos do ecossistema.',
      tags: ['Integrations'],
    },
  }, async (req) => {
    const expectedSecret = process.env.NEXUS_CORE_SHARED_SECRET || '';
    if (expectedSecret) {
      const provided = String(req.headers['x-nexus-core-secret'] || '');
      if (!provided || !timingSafeCompare(provided, expectedSecret)) {
        throw new AppError(401, 'UNAUTHORIZED_HANDSHAKE', 'Segredo de integração inválido ou ausente.');
      }
    }

    const parsed = HandshakeSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'INVALID_HANDSHAKE_PAYLOAD', 'Payload de handshake inválido.', parsed.error.flatten());
    }

    const contract = MODULE_CONTRACTS.find((c) => c.id === parsed.data.moduleId);
    if (!contract) {
      throw new AppError(404, 'CONTRACT_NOT_FOUND', 'Contrato de módulo não encontrado.');
    }

    emitStructuredLog('info', 'integration_handshake', {
      moduleId: contract.id,
      callerVersion: parsed.data.callerVersion,
    }, req.id);

    return {
      ok: true,
      accepted: true,
      contract,
      negotiatedVersion: contract.version,
      serverTime: new Date().toISOString(),
    };
  });
}
