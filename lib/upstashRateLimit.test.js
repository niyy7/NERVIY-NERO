const test = require('node:test');
const assert = require('node:assert/strict');
const { createUpstashRateLimiter } = require('./upstashRateLimit');

test('Upstash rate limiter sends one atomic Lua command and hashes client identity', async () => {
  let request;
  const limiter = createUpstashRateLimiter({
    url: 'https://example.upstash.io',
    token: 'test-token-not-real',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, json: async () => ({ result: 3 }) };
    },
  });

  const result = await limiter.consume('203.0.113.10', { limit: 3, windowMs: 60000, scope: 'chat' });
  assert.equal(result.allowed, true);
  assert.equal(result.count, 3);
  assert.equal(request.url, 'https://example.upstash.io/');
  assert.equal(request.options.method, 'POST');
  assert.match(request.options.headers.Authorization, /^Bearer /);
  assert.equal(request.options.redirect, 'error');
  const command = JSON.parse(request.options.body);
  assert.equal(command[0], 'EVAL');
  assert.match(command[3], /^nerviy:ratelimit:chat:[a-f0-9]{40}$/);
  assert.equal(command[3].includes('203.0.113.10'), false);
});

test('Upstash limiter reports blocked requests once the atomic counter exceeds the limit', async () => {
  const limiter = createUpstashRateLimiter({
    url: 'https://example.upstash.io',
    token: 'test-token-not-real',
    fetchImpl: async () => ({ ok: true, json: async () => ({ result: 4 }) }),
  });
  const result = await limiter.consume('test-user', { limit: 3 });
  assert.equal(result.allowed, false);
});

test('Upstash limiter remains optional when no server secrets are configured', async () => {
  const limiter = createUpstashRateLimiter({ env: {} });
  const result = await limiter.consume('test-user');
  assert.deepEqual(result, { configured: false, allowed: null, count: null });
});

test('Upstash limiter rejects non-HTTPS and credential-bearing endpoint URLs', () => {
  const insecure = createUpstashRateLimiter({ url: 'http://example.upstash.io', token: 'x' });
  assert.throws(() => insecure.getConfig(), /UPSTASH_REDIS_URL_INVALID/);
  const embedded = createUpstashRateLimiter({ url: 'https://user:pass@example.upstash.io', token: 'x' });
  assert.throws(() => embedded.getConfig(), /UPSTASH_REDIS_URL_INVALID/);
});
