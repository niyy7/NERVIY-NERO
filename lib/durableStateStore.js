const { AsyncLocalStorage } = require('node:async_hooks');

const STATE_TABLE = 'nerviy_state_store';
const ALLOWED_NAMESPACES = new Set(['accounts', 'flock', 'music', 'servion']);
const stateContext = new AsyncLocalStorage();

let cachedClient = null;
let cachedConnectionFingerprint = '';

class DurableStateError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DurableStateError';
    this.code = code;
  }
}

function isDatabaseRequired() {
  return String(process.env.NEXUS_REQUIRE_DATABASE || '').trim() === '1';
}

function getDirectConnectionString() {
  const value = String(
    process.env.PRISMA_DIRECT_TCP_URL
    || process.env.DATABASE_URL
    || ''
  ).trim();

  if (!value) return '';

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new DurableStateError(
      'DATABASE_URL_INVALID',
      'A conexão Prisma Postgres não está em um formato válido.'
    );
  }

  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)
    || parsed.hostname !== 'db.prisma.io'
    || parsed.port !== '5432'
    || parsed.searchParams.get('sslmode') !== 'require') {
    throw new DurableStateError(
      'DATABASE_URL_NOT_DIRECT',
      'Use a conexão direta Prisma Postgres (db.prisma.io:5432 com sslmode=require), não a URL pooled.'
    );
  }

  return value;
}

function isDatabaseConfigured() {
  return Boolean(getDirectConnectionString());
}

function getClient() {
  const connectionString = getDirectConnectionString();
  if (!connectionString) {
    throw new DurableStateError(
      'DATABASE_URL_MISSING',
      'O banco durável não foi configurado no ambiente do servidor.'
    );
  }

  if (cachedClient && cachedConnectionFingerprint === connectionString) {
    return cachedClient;
  }

  let driver;
  try {
    driver = require('@prisma/ppg');
  } catch {
    throw new DurableStateError(
      'DATABASE_DRIVER_MISSING',
      'O driver Prisma Postgres não está instalado no servidor.'
    );
  }

  if (typeof driver.prismaPostgres !== 'function'
    || typeof driver.defaultClientConfig !== 'function') {
    throw new DurableStateError(
      'DATABASE_DRIVER_INVALID',
      'A versão instalada do driver Prisma Postgres não oferece a API esperada.'
    );
  }

  cachedClient = driver.prismaPostgres(driver.defaultClientConfig(connectionString));
  cachedConnectionFingerprint = connectionString;
  return cachedClient;
}

function assertNamespace(namespace) {
  if (!ALLOWED_NAMESPACES.has(namespace)) {
    throw new DurableStateError(
      'DATABASE_NAMESPACE_INVALID',
      'O domínio de persistência solicitado não é permitido.'
    );
  }
}

function parsePayload(value, namespace) {
  const payload = typeof value === 'string' ? JSON.parse(value) : value;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new DurableStateError(
      'DATABASE_PAYLOAD_INVALID',
      `O estado persistido de "${namespace}" não é um objeto JSON válido.`
    );
  }
  return payload;
}

function readState(namespace) {
  assertNamespace(namespace);
  const context = stateContext.getStore();

  if (context) {
    const entry = context.states.get(namespace);
    if (!entry) {
      throw new DurableStateError(
        'DATABASE_NAMESPACE_NOT_LOADED',
        `O domínio "${namespace}" não foi carregado nesta transação.`
      );
    }
    return entry.payload;
  }

  if (isDatabaseRequired()) {
    throw new DurableStateError(
      'DATABASE_CONTEXT_REQUIRED',
      'A leitura do estado exige uma transação durável ativa.'
    );
  }

  return null;
}

function writeState(namespace, payload) {
  assertNamespace(namespace);
  const context = stateContext.getStore();

  if (context) {
    const entry = context.states.get(namespace);
    if (!entry) {
      throw new DurableStateError(
        'DATABASE_NAMESPACE_NOT_LOADED',
        `O domínio "${namespace}" não foi carregado nesta transação.`
      );
    }
    entry.payload = parsePayload(payload, namespace);
    entry.dirty = true;
    return true;
  }

  if (isDatabaseRequired()) {
    throw new DurableStateError(
      'DATABASE_CONTEXT_REQUIRED',
      'A gravação do estado exige uma transação durável ativa.'
    );
  }

  return false;
}

async function collectQuery(tx, strings, ...values) {
  return tx.sql(strings, ...values).collect();
}

async function withStateTransaction(namespaces, callback, options = {}) {
  if (!Array.isArray(namespaces) || namespaces.length === 0 || typeof callback !== 'function') {
    throw new DurableStateError(
      'DATABASE_TRANSACTION_INVALID',
      'A transação exige uma lista de domínios e uma função de execução.'
    );
  }

  const orderedNamespaces = [...new Set(namespaces)].sort();
  for (const namespace of orderedNamespaces) assertNamespace(namespace);

  if (stateContext.getStore()) {
    throw new DurableStateError(
      'DATABASE_NESTED_TRANSACTION',
      'Transações duráveis aninhadas não são permitidas.'
    );
  }

  const client = options.client || getClient();

  return client.transaction(async (tx) => {
    const states = new Map();

    for (const namespace of orderedNamespaces) {
      const rows = await collectQuery(tx, [
        'SELECT payload, revision FROM ',
        ' WHERE namespace = ',
      ].map((part, index, all) => index === 0 ? part + STATE_TABLE : part), namespace);

      if (!Array.isArray(rows) || rows.length !== 1) {
        throw new DurableStateError(
          'DATABASE_STATE_NOT_INITIALIZED',
          `O estado "${namespace}" não foi inicializado. Aplique a migração SQL antes de habilitar esta rota.`
        );
      }

      const revision = Number(rows[0].revision);
      if (!Number.isSafeInteger(revision) || revision < 1) {
        throw new DurableStateError(
          'DATABASE_REVISION_INVALID',
          `A revisão persistida de "${namespace}" é inválida.`
        );
      }

      states.set(namespace, {
        payload: parsePayload(rows[0].payload, namespace),
        revision,
        dirty: false,
      });
    }

    const context = { tx, states };
    return stateContext.run(context, async () => {
      const result = await callback();

      for (const namespace of orderedNamespaces) {
        const entry = states.get(namespace);
        if (!entry.dirty) continue;

        const rows = await collectQuery(tx, [
          'UPDATE ',
          ' SET payload = ',
          '::jsonb, revision = revision + 1, updated_at = NOW() WHERE namespace = ',
          ' AND revision = ',
          ' RETURNING revision',
        ].map((part, index) => {
          if (index === 0) return part + STATE_TABLE;
          return part;
        }), JSON.stringify(entry.payload), namespace, entry.revision);

        if (!Array.isArray(rows) || rows.length !== 1) {
          throw new DurableStateError(
            'DATABASE_REVISION_CONFLICT',
            `O estado "${namespace}" mudou durante a operação. Nenhuma alteração desta transação foi confirmada; tente novamente.`
          );
        }
      }

      return result;
    });
  });
}

function resetClientForTests() {
  cachedClient = null;
  cachedConnectionFingerprint = '';
}

module.exports = {
  DurableStateError,
  isDatabaseConfigured,
  isDatabaseRequired,
  readState,
  writeState,
  withStateTransaction,
  resetClientForTests,
};
