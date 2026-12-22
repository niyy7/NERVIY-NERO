const LanCore = require('./lanServerCore');

const BUNDLED_APP_ORIGINS = new Set([
  'https://nexus-nero.local',
  'http://nexus-nero.local',
  'https://nexus-axiom.local',
  'http://nexus-axiom.local',
  'https://appassets.androidplatform.net',
]);

const OFFICIAL_WEB_ORIGINS = new Set([
  'https://nexus-nero.com',
  'http://nexus-nero.com',
  'https://www.nexus-nero.com',
  'http://www.nexus-nero.com',
]);

function isEphemeralPreviewOrigin(origin) {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return /^ais-(?:dev|pre)-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app$/i.test(host) || host === 'ais-dev.run.app';
  } catch {
    return false;
  }
}

function sanitizePublicServerUrl(rawUrl) {
  const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean || !/^https:\/\//i.test(clean)) return '';
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    return '';
  }
  const host = parsed.hostname.toLowerCase();
  if (!host) return '';
  if (isEphemeralPreviewOrigin(clean) || /^ais-(?:dev|pre)-/i.test(host) || /(?:^|\.)run\.app$/i.test(host)) {
    return '';
  }
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    LanCore.isPrivateLanHostname(host) ||
    BUNDLED_APP_ORIGINS.has(`${parsed.protocol}//${host}`)
  ) {
    return '';
  }
  return `${parsed.protocol}//${parsed.host}`;
}

function getAllowedHostSet(req) {
  const forwardedHost = String(req?.headers?.['x-forwarded-host'] || '');
  const rawHost = String(req?.headers?.host || '');
  const envOrigins = [
    process.env.APP_URL,
    process.env.NEXUS_PUBLIC_SERVER_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
    process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '',
    ...(String(process.env.ALLOWED_ORIGINS || '').split(',')),
  ];

  const hosts = new Set(
    `${forwardedHost},${rawHost}`
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean)
  );

  for (const item of envOrigins) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    try {
      const parsed = new URL(/^https?:\/\//i.test(clean) ? clean : `https://${clean}`);
      if (parsed.host) hosts.add(parsed.host.toLowerCase());
    } catch {
      // Ignore malformed origin env value
    }
  }

  return hosts;
}

function isAllowedCorsOrigin(origin, req) {
  const cleanOrigin = String(origin || '').trim();
  if (!cleanOrigin || cleanOrigin === 'null') return false;
  const lower = cleanOrigin.toLowerCase();
  if (BUNDLED_APP_ORIGINS.has(lower) || OFFICIAL_WEB_ORIGINS.has(lower)) return true;

  let parsed;
  try {
    parsed = new URL(cleanOrigin);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;

  const allowedHosts = getAllowedHostSet(req);
  if (allowedHosts.has(parsed.host.toLowerCase())) return true;

  const isLocalDev = !process.env.VERCEL && LanCore.isPrivateLanHostname(parsed.hostname);
  if (isLocalDev) return true;

  // Allow AI Studio preview origin only when the host itself is served from that same preview
  if (isEphemeralPreviewOrigin(cleanOrigin)) {
    return allowedHosts.has(parsed.host.toLowerCase());
  }

  return false;
}

function checkSameOrigin(req) {
  const origin = String(req?.headers?.origin || '').trim();
  const allowedHosts = getAllowedHostSet(req);
  if (allowedHosts.size === 0 && !origin) return true;

  if (BUNDLED_APP_ORIGINS.has(origin.toLowerCase()) || OFFICIAL_WEB_ORIGINS.has(origin.toLowerCase())) {
    return true;
  }

  if (!origin || origin === 'null') {
    const referer = String(req?.headers?.referer || '').trim();
    if (referer) {
      try {
        const refHost = new URL(referer).host.toLowerCase();
        return allowedHosts.has(refHost);
      } catch {
        return false;
      }
    }
    return !origin;
  }

  return isAllowedCorsOrigin(origin, req);
}

function applyApiSecurityHeaders(req, res) {
  if (res && typeof res.setHeader === 'function') {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  }

  const origin = String(req?.headers?.origin || '').trim();
  const allowed = origin ? isAllowedCorsOrigin(origin, req) : false;

  if (allowed && res && typeof res.setHeader === 'function') {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type,Authorization,Accept,x-nexus-access,x-nexus-access-code,x-jarvis-access-code,x-nexus-creator-device,x-klyra-guest-id,x-nexus-lan-pair,x-nexus-mcp-token,mcp-session-id'
    );
  }

  if (req?.method === 'OPTIONS') {
    if (origin && !allowed) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Origem CORS não permitida.' }));
      return true;
    }
    res.statusCode = 204;
    res.end();
    return true;
  }

  return false;
}

module.exports = {
  BUNDLED_APP_ORIGINS,
  OFFICIAL_WEB_ORIGINS,
  isEphemeralPreviewOrigin,
  sanitizePublicServerUrl,
  getAllowedHostSet,
  isAllowedCorsOrigin,
  checkSameOrigin,
  applyApiSecurityHeaders,
};
