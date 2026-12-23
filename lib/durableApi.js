const DurableState = require('./durableStateStore');

function createBufferedResponse(target) {
  const headers = new Map();
  const chunks = [];
  let ended = false;
  let statusCode = Number(target.statusCode || 200);
  let statusMessage = target.statusMessage;

  const response = {
    get statusCode() { return statusCode; },
    set statusCode(value) { statusCode = Number(value) || 200; },
    get statusMessage() { return statusMessage; },
    set statusMessage(value) { statusMessage = value; },
    get headersSent() { return false; },
    get writableEnded() { return ended; },
    get finished() { return ended; },
    setHeader(name, value) {
      headers.set(String(name).toLowerCase(), { name: String(name), value });
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      if (!this.hasHeader('Content-Type')) this.setHeader('Content-Type', 'application/json; charset=utf-8');
      this.end(JSON.stringify(body));
      return this;
    },
    send(body) {
      if (body && typeof body === 'object' && !Buffer.isBuffer(body)) return this.json(body);
      this.end(body);
      return this;
    },
    getHeader(name) {
      return headers.get(String(name).toLowerCase())?.value;
    },
    hasHeader(name) {
      return headers.has(String(name).toLowerCase());
    },
    removeHeader(name) {
      headers.delete(String(name).toLowerCase());
    },
    appendHeader(name, value) {
      const key = String(name).toLowerCase();
      const existing = headers.get(key);
      if (!existing) {
        headers.set(key, { name: String(name), value });
      } else {
        const oldValue = Array.isArray(existing.value) ? existing.value : [existing.value];
        const newValue = Array.isArray(value) ? value : [value];
        existing.value = [...oldValue, ...newValue];
      }
      return this;
    },
    writeHead(code, statusOrHeaders, maybeHeaders) {
      this.statusCode = code;
      const suppliedHeaders = typeof statusOrHeaders === 'string' ? maybeHeaders : statusOrHeaders;
      if (suppliedHeaders && typeof suppliedHeaders === 'object') {
        for (const [name, value] of Object.entries(suppliedHeaders)) this.setHeader(name, value);
      }
      return this;
    },
    write(chunk, encoding, callback) {
      if (ended) throw new Error('Não é possível escrever após o fim da resposta.');
      if (chunk !== undefined && chunk !== null) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8'));
      if (typeof encoding === 'function') encoding();
      else if (typeof callback === 'function') callback();
      return true;
    },
    end(chunk, encoding, callback) {
      if (ended) return this;
      if (chunk !== undefined && chunk !== null) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8'));
      }
      ended = true;
      if (typeof encoding === 'function') encoding();
      else if (typeof callback === 'function') callback();
      return this;
    },
    flushHeaders() {
      // Headers are intentionally held until the database transaction commits.
    },
    flushToTarget() {
      for (const { name, value } of headers.values()) target.setHeader(name, value);
      target.statusCode = statusCode;
      if (statusMessage !== undefined) target.statusMessage = statusMessage;
      for (const chunk of chunks) target.write(chunk);
      if (!ended) ended = true;
      target.end();
    },
  };

  return response;
}

function sendPersistenceUnavailable(target) {
  if (target.headersSent || target.writableEnded) return;
  target.statusCode = 503;
  target.setHeader('Content-Type', 'application/json; charset=utf-8');
  target.setHeader('Cache-Control', 'no-store');
  target.end(JSON.stringify({
    error: 'A persistência segura está temporariamente indisponível. Nenhuma alteração foi confirmada; tente novamente.',
    code: 'DURABLE_STORAGE_UNAVAILABLE',
  }));
}

async function runDurableHandler(req, res, namespaces, handler, options = {}) {
  if (typeof handler !== 'function') throw new TypeError('Handler inválido.');

  if (!options.force && !DurableState.isDatabaseRequired()) {
    return handler(req, res);
  }

  const buffered = createBufferedResponse(res);
  try {
    const result = await DurableState.withStateTransaction(
      namespaces,
      () => handler(req, buffered),
      options.client ? { client: options.client } : {}
    );
    buffered.flushToTarget();
    return result;
  } catch (error) {
    // Avoid leaking SQL, credentials, account details or provider errors in HTTP responses.
    const code = String(error?.code || 'DURABLE_STORAGE_ERROR').slice(0, 64);
    try {
      console.error('[NERVIY durable storage]', code);
    } catch {}
    sendPersistenceUnavailable(res);
    return undefined;
  }
}

module.exports = {
  createBufferedResponse,
  runDurableHandler,
  sendPersistenceUnavailable,
};
