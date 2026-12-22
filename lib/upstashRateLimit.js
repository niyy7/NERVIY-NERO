const crypto = require('node:crypto');

const RATE_LIMIT_SCRIPT = [
  "local count = redis.call('INCR', KEYS[1])",
  "if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end",
  "return count",
].join('\n');

function createUpstashRateLimiter(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || globalThis.fetch;

  function getConfig() {
    const rawUrl = String(options.url || env.UPSTASH_REDIS_REST_URL || '').trim();
    const token = String(options.token || env.UPSTASH_REDIS_REST_TOKEN || '').trim();
    if (!rawUrl || !token) return null;

    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      throw new Error('UPSTASH_REDIS_URL_INVALID');
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      throw new Error('UPSTASH_REDIS_URL_INVALID');
    }
    return { url: url.toString().replace(/\/+$/, ''), token };
  }

  async function consume(subject, settings = {}) {
    const config = getConfig();
    if (!config) return { configured: false, allowed: null, count: null };

    if (typeof fetchImpl !== 'function') throw new Error('UPSTASH_FETCH_UNAVAILABLE');
    const limit = Math.max(1, Math.floor(Number(settings.limit) || 30));
    const windowMs = Math.max(1000, Math.min(3600000, Math.floor(Number(settings.windowMs) || 60000)));
    const digest = crypto.createHash('sha256').update(String(subject || 'unknown')).digest('hex').slice(0, 40);
    const key = `nerviy:ratelimit:${String(settings.scope || 'default').replace(/[^a-z0-9:_-]/gi, '').slice(0,32)}:${digest}`;

    const response = await fetchImpl(`${config.url}/`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['EVAL', RATE_LIMIT_SCRIPT, 1, key, String(windowMs)]),
      redirect: 'error',
      signal: AbortSignal.timeout(Math.max(300, Math.min(2500, Number(settings.timeoutMs) || 900))),
    });
    if (!response.ok) throw new Error('UPSTASH_REDIS_REQUEST_FAILED');
    const payload = await response.json();
    const count = Number(payload?.result);
    if (!Number.isSafeInteger(count) || count < 1) throw new Error('UPSTASH_REDIS_RESPONSE_INVALID');

    return {
      configured: true,
      allowed: count <= limit,
      count,
      limit,
      windowMs,
    };
  }

  return { getConfig, consume };
}

module.exports = {
  RATE_LIMIT_SCRIPT,
  createUpstashRateLimiter,
};
