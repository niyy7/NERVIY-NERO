const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const LanCore = require('../lib/lanServerCore');

const DurableApi = require('../lib/durableApi');
const DurableState = require('../lib/durableStateStore');
const COOKIE_NAME = 'nexus_orion_session';
const USER_COOKIE_NAME = 'nexus_user_session';
const CREATOR_DEVICE_COOKIE = 'nexus_creator_device';
const OAUTH_TMP_COOKIE = 'nexus_oauth_pkce';
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90d rolling
const USER_SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90d rolling
const CREATOR_DEVICE_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90d
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
let persistentSecret = null;

function getAccessCode() {
  return process.env.NEXUS_ACCESS_CODE || process.env.JARVIS_ACCESS_CODE || '';
}

function getSessionSecret() {
  const explicit = process.env.NEXUS_SESSION_SECRET;
  if (explicit) return explicit;
  if (DurableState.isDatabaseRequired()) {
    throw new DurableState.DurableStateError(
      'SESSION_SECRET_REQUIRED',
      'Defina NEXUS_SESSION_SECRET como segredo estável no servidor antes de ativar a persistência durável.'
    );
  }
  const code = getAccessCode();
  if (code) {
    return crypto.createHash('sha256').update(`nexus-orion:${code}`).digest('hex');
  }
  if (persistentSecret) return persistentSecret;
  try {
    const secretPath = path.join(path.dirname(Accounts.getDataFilePath()), '.session_secret');
    if (fs.existsSync(secretPath)) {
      persistentSecret = fs.readFileSync(secretPath, 'utf8').trim();
      if (persistentSecret) return persistentSecret;
    }
    persistentSecret = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(path.dirname(secretPath), { recursive: true });
    fs.writeFileSync(secretPath, persistentSecret, 'utf8');
    return persistentSecret;
  } catch {
    return EPHEMERAL_SECRET;
  }
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}

function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function appendSetCookie(res, cookieStr) {
  const existing = res.getHeader?.('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [existing, cookieStr]);
  }
}

function signToken(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (Number(data.exp) <= Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function createSessionToken() {
  return signToken({
    sub: 'owner',
    exp: Date.now() + SESSION_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  });
}

function verifySessionToken(token) {
  return Boolean(verifyToken(token));
}

function createUserSessionToken(user) {
  return signToken({
    typ: 'user',
    uid: user.id,
    ver: Number(user.sessionVersion || 1),
    exp: Date.now() + USER_SESSION_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  });
}

function isAuthorized(req) {
  if (isAuthorizedAiOrChatGpt(req)) return true;
  const code = getAccessCode();
  if (!code) return true;
  const cookies = parseCookies(req);
  if (verifySessionToken(cookies[COOKIE_NAME])) return true;
  const headerCode = req.headers?.['x-nexus-access-code'] || req.headers?.['x-jarvis-access-code'];
  return typeof headerCode === 'string' && safeEqual(headerCode, code);
}

function isHttpsReq(req) {
  return req.headers?.['x-forwarded-proto'] === 'https' || Boolean(req.secure) || /^https:/i.test(process.env.APP_URL || '');
}

function buildCookieString(name, value, req, maxAgeSeconds) {
  const https = isHttpsReq(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (https) {
    parts.push('Secure', 'Partitioned');
  }
  return parts.join('; ');
}

function setSessionCookie(res, req, token) {
  appendSetCookie(res, buildCookieString(COOKIE_NAME, token, req, Math.floor(SESSION_TTL_MS / 1000)));
}

function clearSessionCookie(res, req) {
  appendSetCookie(res, buildCookieString(COOKIE_NAME, '', req, 0));
}

function setUserSessionCookie(res, req, user) {
  const token = createUserSessionToken(user);
  appendSetCookie(res, buildCookieString(USER_COOKIE_NAME, token, req, Math.floor(USER_SESSION_TTL_MS / 1000)));
}

function clearUserSessionCookie(res, req) {
  appendSetCookie(res, buildCookieString(USER_COOKIE_NAME, '', req, 0));
}

function createCreatorDeviceToken(user) {
  return signToken({
    typ: 'creator_device',
    uid: user.id,
    exp: Date.now() + CREATOR_DEVICE_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  });
}

function setCreatorDeviceCookie(res, req, token) {
  appendSetCookie(res, buildCookieString(CREATOR_DEVICE_COOKIE, token, req, Math.floor(CREATOR_DEVICE_TTL_MS / 1000)));
}

function isCreatorDeviceTrusted(req, expectedUserId = '') {
  const cookies = parseCookies(req);
  const rawToken = cookies[CREATOR_DEVICE_COOKIE] || String(req.headers?.['x-nexus-creator-device'] || '').trim();
  const decoded = verifyToken(rawToken);
  if (!decoded || decoded.typ !== 'creator_device' || !decoded.uid) return false;
  if (expectedUserId && decoded.uid !== expectedUserId) return false;
  const store = Accounts.readStore();
  const boundUser = store.users.find((u) => u.id === decoded.uid);
  return Boolean(boundUser && Accounts.isVerifiedCreatorUser(boundUser));
}

function isCreatorHandle(identifier) {
  const clean = String(identifier || '').trim().toLowerCase().replace(/^@/, '');
  return clean === Accounts.CREATOR_EMAIL || Accounts.CREATOR_ALIASES.includes(clean);
}

function isCreatorPasswordConfigured() {
  return Boolean(String(process.env.NEXUS_CREATOR_PASSWORD || '').trim());
}

function isCreator2faConfigured() {
  const env1 = String(process.env.NEXUS_CREATOR_PIN1 || '').replace(/\s+/g, '').trim();
  const env2 = String(process.env.NEXUS_CREATOR_PIN2 || '').replace(/\s+/g, '').trim();
  return Boolean(env1 && env2);
}

function verifyCreatorMasterPassword(password) {
  const supplied = String(password || '');
  const configured = String(process.env.NEXUS_CREATOR_PASSWORD || '');
  return Boolean(supplied && configured && safeEqual(supplied, configured));
}

function verifyCreator2faPins(p1, p2) {
  const pin1 = String(p1 || '').replace(/\s+/g, '').trim();
  const pin2 = String(p2 || '').replace(/\s+/g, '').trim();
  const env1 = String(process.env.NEXUS_CREATOR_PIN1 || '').replace(/\s+/g, '').trim();
  const env2 = String(process.env.NEXUS_CREATOR_PIN2 || '').replace(/\s+/g, '').trim();
  if (!pin1 || !pin2 || !env1 || !env2) return false;
  return safeEqual(pin1, env1) && safeEqual(pin2, env2);
}

function isAuthorizedAiOrChatGpt(req) {
  if (!req || process.env.NEXUS_CLOSED_BETA !== '0') return false;
  const email = String(req.headers?.['x-creator-email'] || req.headers?.['x-ai-email'] || '').toLowerCase().trim();
  const suppliedToken = String(req.headers?.['x-creator-token'] || req.headers?.['x-nexus-token'] || '').trim();
  const configuredToken = String(process.env.NEXUS_CREATOR_AI_TOKEN || '').trim();
  return email === Accounts.CREATOR_EMAIL
    && Boolean(suppliedToken && configuredToken)
    && safeEqual(suppliedToken, configuredToken);
}

function getOrCreateCreatorUser() {
  const store = Accounts.readStore();
  const user = store.users.find((u) => (
    Accounts.normalizeEmail(u.email) === Accounts.CREATOR_EMAIL
    || Accounts.CREATOR_ALIASES.includes(String(u.username || '').toLowerCase())
  ));
  if (!user || !Accounts.isVerifiedCreatorUser(user)) return null;
  return Accounts.enforceRoleIntegrity(user);
}

function getCurrentUser(req) {
  if (isAuthorizedAiOrChatGpt(req)) {
    const creator = getOrCreateCreatorUser();
    return creator ? Accounts.enforceRoleIntegrity(creator) : null;
  }
  const cookies = parseCookies(req);
  const rawToken = cookies[USER_COOKIE_NAME] || (String(req.headers?.authorization || '').startsWith('Bearer ')
    ? String(req.headers.authorization).slice(7).trim()
    : '');
  const decoded = verifyToken(rawToken);
  if (!decoded || decoded.typ !== 'user' || !decoded.uid) return null;
  const store = Accounts.readStore();
  const user = store.users.find((u) => u.id === decoded.uid);
  if (!user) return null;
  if (Number(user.sessionVersion || 1) !== Number(decoded.ver || 1)) return null;
  return Accounts.enforceRoleIntegrity(user);
}

async function getCurrentUserAsync(req, res = null) {
  try {
    if (!DurableState.isDatabaseRequired() || DurableState.hasActiveTransaction()) {
      return getCurrentUser(req);
    }
    return await DurableState.withStateTransaction(
      ['accounts'],
      async () => getCurrentUser(req)
    );
  } catch {
    if (res) {
      DurableApi.sendPersistenceUnavailable(res);
      return undefined;
    }
    throw new Error('A persistência segura está temporariamente indisponível.');
  }
}

function checkSameOrigin(req) {
  return ApiSecurity.checkSameOrigin(req);
}

function getAppOrigin(req) {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) return envUrl;
  const proto = String(req.headers?.['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function getOAuthConfigs(req) {
  const baseOrigin = getAppOrigin(req);
  const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
  const githubConfigured = Boolean(process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim());
  const discordConfigured = Boolean(process.env.DISCORD_CLIENT_ID?.trim() && process.env.DISCORD_CLIENT_SECRET?.trim());

  return {
    google: {
      configured: googleConfigured,
      label: 'Google',
      clientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
      redirectUri: `${baseOrigin}/auth/callback/google`,
      authEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenEndpoint: 'https://oauth2.googleapis.com/token',
      scopes: ['openid', 'email', 'profile'],
    },
    github: {
      configured: githubConfigured,
      label: 'GitHub',
      clientId: process.env.GITHUB_CLIENT_ID?.trim() || '',
      clientSecret: process.env.GITHUB_CLIENT_SECRET?.trim() || '',
      redirectUri: `${baseOrigin}/auth/callback/github`,
      authEndpoint: 'https://github.com/login/oauth/authorize',
      tokenEndpoint: 'https://github.com/login/oauth/access_token',
      scopes: ['read:user', 'user:email'],
    },
    discord: {
      configured: discordConfigured,
      label: 'Discord',
      clientId: process.env.DISCORD_CLIENT_ID?.trim() || '',
      clientSecret: process.env.DISCORD_CLIENT_SECRET?.trim() || '',
      redirectUri: `${baseOrigin}/auth/callback/discord`,
      authEndpoint: 'https://discord.com/api/oauth2/authorize',
      tokenEndpoint: 'https://discord.com/api/oauth2/token',
      scopes: ['identify', 'email'],
    },
  };
}

function createPkcePair() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function sendPopupHtml(res, ok, payload) {
  res.statusCode = ok ? 200 : 400;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const safePayload = JSON.stringify(payload).replace(/</g, '\\u003c');
  res.end(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Autenticação NEXUS</title></head>
<body style="background:#030812;color:#e8f5ff;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center">
  <div>
    <h2>${ok ? 'Autenticação concluída' : 'Falha na autenticação OAuth'}</h2>
    <p>${ok ? 'Retornando ao NEXUS… Esta janela fechará automaticamente.' : String(payload?.error || 'Tente novamente.')}</p>
  </div>
  <script>
    try {
      if (window.opener) {
        window.opener.postMessage(${safePayload}, window.location.origin);
      }
    } catch {}
    setTimeout(() => { window.close(); }, ${ok ? 350 : 2200});
  </script>
</body></html>`);
}

function verifyCreatorPasscode(supplied) {
  const configured = (process.env.NEXUS_CREATOR_PASSCODE || '').trim();
  return Boolean(configured && supplied && safeEqual(supplied, configured));
}

async function handleOAuthStart(req, res, provider) {
  const configs = getOAuthConfigs(req);
  const cfg = configs[provider];
  if (!cfg) return sendJson(res, 400, { error: 'Provedor OAuth desconhecido.' });
  if (!cfg.configured) {
    return sendJson(res, 503, {
      error: `OAuth ${cfg.label} não configurado no servidor. Defina as variáveis de ambiente do cliente OAuth.`,
      provider,
      redirectUri: cfg.redirectUri,
    });
  }

  const state = crypto.randomBytes(20).toString('base64url');
  const pkce = createPkcePair();
  const currentUser = await getCurrentUserAsync(req, res);
  if (currentUser === undefined) return;
  const tmpToken = signToken({
    provider,
    state,
    verifier: pkce.verifier,
    linkUserId: currentUser ? currentUser.id : null,
    exp: Date.now() + 10 * 60 * 1000,
  });
  appendSetCookie(res, buildCookieString(OAUTH_TMP_COOKIE, tmpToken, req, 600));

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: cfg.scopes.join(' '),
    state,
    code_challenge: pkce.challenge,
    code_challenge_method: 'S256',
  });
  if (provider === 'google') {
    params.set('access_type', 'offline');
    params.set('prompt', 'select_account');
  }

  const authUrl = `${cfg.authEndpoint}?${params.toString()}`;
  const wantsJson = req.headers?.accept?.includes('application/json') || new URL(req.url, 'http://localhost').searchParams.get('format') === 'json';
  if (wantsJson) {
    return sendJson(res, 200, { ok: true, provider, url: authUrl, redirectUri: cfg.redirectUri });
  }
  res.statusCode = 302;
  res.setHeader('Location', authUrl);
  res.end();
}

async function exchangeProviderProfile(provider, cfg, code, verifier) {
  const bodyParams = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    code,
    redirect_uri: cfg.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  });

  const tokenRes = await fetch(cfg.tokenEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: bodyParams.toString(),
    signal: AbortSignal.timeout(15000),
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(`Falha ao trocar código OAuth (${provider}): ${tokenData.error_description || tokenData.error || tokenRes.status}`);
  }
  const accessToken = tokenData.access_token;

  if (provider === 'google') {
    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(12000),
    });
    const info = await infoRes.json().catch(() => ({}));
    if (!infoRes.ok || !info.sub) throw new Error('Falha ao obter perfil Google.');
    return {
      provider: 'google',
      externalId: String(info.sub),
      email: Accounts.normalizeEmail(info.email),
      emailVerified: Boolean(info.email_verified),
      displayName: info.name || info.given_name || 'Usuário Google',
      usernameHint: (info.email || 'google').split('@')[0],
      label: info.email || info.name || 'Google',
    };
  }

  if (provider === 'github') {
    const uRes = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'NEXUS-ORION' },
      signal: AbortSignal.timeout(12000),
    });
    const u = await uRes.json().catch(() => ({}));
    if (!uRes.ok || !u.id) throw new Error('Falha ao obter perfil GitHub.');
    let email = Accounts.normalizeEmail(u.email);
    let emailVerified = false;
    const eRes = await fetch('https://api.github.com/user/emails', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'NEXUS-ORION' },
      signal: AbortSignal.timeout(12000),
    });
    if (eRes.ok) {
      const emails = await eRes.json().catch(() => []);
      if (Array.isArray(emails)) {
        const primary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || emails[0];
        if (primary) {
          email = Accounts.normalizeEmail(primary.email);
          emailVerified = Boolean(primary.verified);
        }
      }
    }
    return {
      provider: 'github',
      externalId: String(u.id),
      email,
      emailVerified,
      displayName: u.name || u.login || 'Usuário GitHub',
      usernameHint: u.login || 'github',
      label: `@${u.login || 'github'}`,
    };
  }

  if (provider === 'discord') {
    const dRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(12000),
    });
    const d = await dRes.json().catch(() => ({}));
    if (!dRes.ok || !d.id) throw new Error('Falha ao obter perfil Discord.');
    return {
      provider: 'discord',
      externalId: String(d.id),
      email: Accounts.normalizeEmail(d.email),
      emailVerified: Boolean(d.verified && d.email),
      displayName: d.global_name || d.username || 'Usuário Discord',
      usernameHint: d.username || 'discord',
      label: d.username ? `@${d.username}` : 'Discord',
    };
  }

  throw new Error('Provedor OAuth inválido.');
}

async function handleOAuthCallback(req, res, provider) {
  const url = new URL(req.url, 'http://localhost');
  const errParam = url.searchParams.get('error');
  if (errParam) {
    return sendPopupHtml(res, false, { type: 'OAUTH_AUTH_ERROR', provider, error: errParam });
  }
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(req);
  const tmp = verifyToken(cookies[OAUTH_TMP_COOKIE]);
  appendSetCookie(res, buildCookieString(OAUTH_TMP_COOKIE, '', req, 0));

  if (!tmp || tmp.provider !== provider || !safeEqual(tmp.state, state) || !code) {
    return sendPopupHtml(res, false, { type: 'OAUTH_AUTH_ERROR', provider, error: 'Validação de estado OAuth inválida ou expirada.' });
  }

  const cfg = getOAuthConfigs(req)[provider];
  if (!cfg || !cfg.configured) {
    return sendPopupHtml(res, false, { type: 'OAUTH_AUTH_ERROR', provider, error: 'Provedor não configurado.' });
  }

  try {
    const ext = await exchangeProviderProfile(provider, cfg, code, tmp.verifier);
    const store = Accounts.readStore();

    let user = null;
    if (tmp.linkUserId) {
      user = store.users.find((u) => u.id === tmp.linkUserId) || null;
    }
    if (!user) {
      user = store.users.find((u) => u.linkedProviders?.[provider]?.id === ext.externalId) || null;
    }
    if (!user && ext.email && ext.emailVerified) {
      user = store.users.find((u) => Accounts.normalizeEmail(u.email) === ext.email) || null;
    }

    if (!user) {
      user = Accounts.createUserRecord({
        username: ext.usernameHint,
        displayName: ext.displayName,
        email: ext.email,
        emailVerified: ext.emailVerified,
        providerLink: { provider, id: ext.externalId, label: ext.label },
      }, store);
      store.users.push(user);
    } else {
      user.linkedProviders = user.linkedProviders || {};
      user.linkedProviders[provider] = { id: ext.externalId, label: ext.label };
      if (ext.email && ext.emailVerified) {
        if (!user.email || Accounts.normalizeEmail(user.email) === ext.email) {
          user.email = ext.email;
          user.emailVerified = true;
        }
      }
      user = Accounts.enforceRoleIntegrity(user);
      if (Accounts.isVerifiedCreatorUser(user)) {
        Accounts.creditVeyra(user, 2450, 'Saldo inicial de Criador NEXUS (VEYRA)', `creator-init:${user.id}`);
      }
      Accounts.appendSecurityEvent(user, `Login via ${cfg.label}`, ext.label);
      user.updatedAt = Date.now();
      const idx = store.users.findIndex((u) => u.id === user.id);
      if (idx >= 0) store.users[idx] = user;
    }

    Accounts.writeStore(store);
    setUserSessionCookie(res, req, user);
    return sendPopupHtml(res, true, { type: 'OAUTH_AUTH_SUCCESS', provider, userId: user.id });
  } catch (err) {
    return sendPopupHtml(res, false, { type: 'OAUTH_AUTH_ERROR', provider, error: err.message });
  }
}

async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const required = Boolean(getAccessCode());
  const url = new URL(req.url || '/api/auth', 'http://localhost');
  const actionParam = url.searchParams.get('action') || '';

  if (req.method === 'GET' && actionParam === 'providers') {
    const cfgs = getOAuthConfigs(req);
    return sendJson(res, 200, {
      ok: true,
      appOrigin: getAppOrigin(req),
      providers: {
        google: { configured: cfgs.google.configured, label: 'Google', redirectUri: cfgs.google.redirectUri },
        github: { configured: cfgs.github.configured, label: 'GitHub', redirectUri: cfgs.github.redirectUri },
        discord: { configured: cfgs.discord.configured, label: 'Discord', redirectUri: cfgs.discord.redirectUri },
      },
      creatorPasscodeConfigured: Boolean((process.env.NEXUS_CREATOR_PASSCODE || '').trim()),
    });
  }

  if (req.method === 'GET' && actionParam === 'validate_invite') {
    const token = String(url.searchParams.get('token') || '').trim();
    const email = String(url.searchParams.get('email') || '').trim();
    const store = Accounts.readStore();
    const check = Accounts.validateInviteToken(store, token, email);
    if (!check.valid) {
      return sendJson(res, 200, { ok: false, valid: false, state: check.state || 'invalid', reason: check.reason, error: check.reason });
    }
    return sendJson(res, 200, {
      ok: true,
      valid: true,
      state: 'valid',
      invite: {
        id: check.invite.id,
        note: check.invite.note,
        email: check.invite.email || null,
        expiresAt: check.invite.expiresAt,
        permissions: check.invite.permissions,
      },
    });
  }

  if (req.method === 'GET' && actionParam === 'oauth_start') {
    const provider = String(url.searchParams.get('provider') || '').toLowerCase();
    return handleOAuthStart(req, res, provider);
  }

  if (req.method === 'GET' && actionParam === 'oauth_callback') {
    const provider = String(url.searchParams.get('provider') || '').toLowerCase();
    return handleOAuthCallback(req, res, provider);
  }

  if (req.method === 'GET') {
    const isAi = isAuthorizedAiOrChatGpt(req);
    const currentUser = getCurrentUser(req);
    let userToken = null;
    let creatorDeviceToken = null;

    if (isAi && currentUser) {
      setUserSessionCookie(res, req, currentUser);
      userToken = createUserSessionToken(currentUser);
      creatorDeviceToken = createCreatorDeviceToken(currentUser);
      setCreatorDeviceCookie(res, req, creatorDeviceToken);
      if (required) {
        const sessionToken = createSessionToken();
        setSessionCookie(res, req, sessionToken);
      }
    } else if (currentUser) {
      // Rolling 90-day renewal on every active check (cookie + Bearer fallback for strict iframes)
      userToken = createUserSessionToken(currentUser);
      setUserSessionCookie(res, req, currentUser);
      if (required && isAuthorized(req)) {
        setSessionCookie(res, req, createSessionToken());
      }
    }

    const cfgs = getOAuthConfigs(req);
    return sendJson(res, 200, {
      ok: true,
      closedBeta: process.env.NEXUS_CLOSED_BETA !== '0',
      firebaseGoogleAvailable: true,
      creatorPasswordLoginConfigured: isCreatorPasswordConfigured() && isCreator2faConfigured(),
      required: isAi ? false : required,
      authenticated: isAuthorized(req),
      userAuthenticated: Boolean(currentUser),
      creatorDeviceTrusted: isAi ? true : isCreatorDeviceTrusted(req, currentUser?.id || ''),
      aiAuthorized: isAi,
      sessionTtlDays: 90,
      sessionExpiresAt: currentUser ? Date.now() + USER_SESSION_TTL_MS : 0,
      token: userToken || undefined,
      creatorDeviceToken: creatorDeviceToken || undefined,
      user: currentUser ? Accounts.toPrivateProfile(currentUser) : null,
      oauthProviders: {
        google: cfgs.google.configured,
        github: cfgs.github.configured,
        discord: cfgs.discord.configured,
      },
      redirectUris: {
        google: cfgs.google.redirectUri,
        github: cfgs.github.redirectUri,
        discord: cfgs.discord.redirectUri,
      },
    });
  }

  if (req.method === 'DELETE') {
    clearSessionCookie(res, req);
    clearUserSessionCookie(res, req);
    return sendJson(res, 200, { ok: true, authenticated: !required, userAuthenticated: false });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return sendJson(res, 400, { error: 'JSON inválido.' });
    }
  }
  body = body || {};

  if (body.action === 'firebase_restore') {
    const idToken = String(body.idToken || '').trim();
    if (!idToken || idToken.length < 40) {
      return sendJson(res, 400, { error: 'Token Firebase ausente ou inválido.' });
    }
    let apiKey = (process.env.FIREBASE_WEB_API_KEY || '').trim();
    if (!apiKey) {
      try {
        const fbCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'firebase-applet-config.json'), 'utf8'));
        apiKey = String(fbCfg.apiKey || '').trim();
      } catch {}
    }
    if (!apiKey) {
      return sendJson(res, 503, { error: 'Configuração Firebase indisponível no servidor.' });
    }
    try {
      const verifyResp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      if (!verifyResp.ok) {
        return sendJson(res, 401, { error: 'Sessão Google expirada ou inválida.' });
      }
      const verifyJson = await verifyResp.json();
      const fbUser = Array.isArray(verifyJson?.users) ? verifyJson.users[0] : null;
      const email = Accounts.normalizeEmail(fbUser?.email || '');
      if (!fbUser || !email || fbUser.emailVerified !== true) {
        return sendJson(res, 401, { error: 'Conta Google não verificada.' });
      }

      const store = Accounts.readStore();
      let user = store.users.find((u) => Accounts.normalizeEmail(u.email) === email);
      if (!user) {
        if (email === Accounts.CREATOR_EMAIL) {
          user = Accounts.createUserRecord({
            username: 'kyne_wyizard',
            displayName: 'Lipex_ttrem7',
            preferredCallName: 'Lipex_ttrem7',
            email: Accounts.CREATOR_EMAIL,
            emailVerified: true,
            password: crypto.randomBytes(24).toString('hex'),
            region: 'BR-Sudeste',
            providerLink: { provider: 'firebase_google', id: fbUser.localId || email, label: email },
          }, store);
          user.onboardingDone = true;
          store.users.push(user);
        } else {
          const baseName = Accounts.sanitizeText(fbUser.displayName || email.split('@')[0], 36) || 'Usuário';
          const baseUser = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18) || `user${Date.now().toString().slice(-4)}`;
          const uniqueHandle = store.users.some((u) => u.username === baseUser)
            ? `${baseUser.slice(0, 13)}${Math.floor(100 + Math.random() * 899)}`
            : baseUser;
          user = Accounts.createUserRecord({
            displayName: baseName,
            username: uniqueHandle,
            email,
            emailVerified: true,
            password: crypto.randomBytes(18).toString('hex'),
            region: 'BR-Sudeste',
          }, store);
          user.avatar = fbUser.photoUrl && Accounts.isSafeImageDataUrl(fbUser.photoUrl) ? fbUser.photoUrl : '';
          user.onboardingDone = true;
          store.users.push(user);
        }
      } else {
        user.emailVerified = true;
        if (email === Accounts.CREATOR_EMAIL) user.onboardingDone = true;
        if (!user.avatar && fbUser.photoUrl && Accounts.isSafeImageDataUrl(fbUser.photoUrl)) {
          user.avatar = fbUser.photoUrl;
        }
      }
      user = Accounts.enforceRoleIntegrity(user);
      user.updatedAt = Date.now();
      const idx = store.users.findIndex((u) => u.id === user.id);
      if (idx >= 0) store.users[idx] = user;
      Accounts.writeStore(store);

      const userToken = createUserSessionToken(user);
      setUserSessionCookie(res, req, user);
      if (required) setSessionCookie(res, req, createSessionToken());
      let creatorDeviceToken;
      if (Accounts.isVerifiedCreatorUser(user)) {
        creatorDeviceToken = createCreatorDeviceToken(user);
        setCreatorDeviceCookie(res, req, creatorDeviceToken);
      }
      return sendJson(res, 200, {
        ok: true,
        restored: true,
        token: userToken,
        sessionTtlDays: 90,
        sessionExpiresAt: Date.now() + USER_SESSION_TTL_MS,
        userAuthenticated: true,
        ...(creatorDeviceToken ? { creatorDeviceToken, creatorDeviceTrusted: true } : {}),
        user: Accounts.toPrivateProfile(user),
      });
    } catch (err) {
      return sendJson(res, 502, { error: `Falha ao validar sessão Google: ${err.message}` });
    }
  }

  if (body.action === 'logout' || body.action === 'logout_user') {
    if (body.action === 'logout') clearSessionCookie(res, req);
    clearUserSessionCookie(res, req);
    return sendJson(res, 200, { ok: true, authenticated: !required, userAuthenticated: false });
  }

  if (body.action === 'logout_all') {
    const cur = getCurrentUser(req);
    if (!cur) return sendJson(res, 401, { error: 'Sessão de usuário não encontrada.' });
    const store = Accounts.readStore();
    const idx = store.users.findIndex((u) => u.id === cur.id);
    if (idx >= 0) {
      store.users[idx].sessionVersion = Number(store.users[idx].sessionVersion || 1) + 1;
      Accounts.appendSecurityEvent(store.users[idx], 'Sessões encerradas', 'Todos os dispositivos desconectados');
      Accounts.writeStore(store);
    }
    clearUserSessionCookie(res, req);
    return sendJson(res, 200, { ok: true, userAuthenticated: false });
  }

  if (body.action === 'ai_connect' || body.action === 'chatgpt_auth') {
    if (process.env.NEXUS_CLOSED_BETA !== '0') {
      return sendJson(res, 403, { error: 'Autoconexão automática desativada na versão Beta Fechada.' });
    }
    if (isAuthorizedAiOrChatGpt(req)) {
      const creator = getOrCreateCreatorUser();
      if (!creator) return sendJson(res, 403, { error: 'Nenhuma conta Criador verificada foi encontrada para esta autenticação.' });
      setUserSessionCookie(res, req, creator);
      const userToken = createUserSessionToken(creator);
      const creatorDeviceToken = createCreatorDeviceToken(creator);
      setCreatorDeviceCookie(res, req, creatorDeviceToken);
      if (required) {
        const sessionToken = createSessionToken();
        setSessionCookie(res, req, sessionToken);
      }
      return sendJson(res, 200, {
        ok: true,
        token: userToken,
        creatorDeviceToken,
        userAuthenticated: true,
        creatorDeviceTrusted: true,
        aiAuthorized: true,
        user: Accounts.toPrivateProfile(creator),
      });
    }
    return sendJson(res, 401, { error: 'Autorização AI não concedida.' });
  }

  if (body.action === 'register') {
    const email = Accounts.normalizeEmail(body.email);
    const username = Accounts.normalizeUsername(body.username);
    const displayName = Accounts.sanitizeText(body.displayName || username, 36);
    const password = String(body.password || '');

    if (!Accounts.isValidEmail(email)) {
      return sendJson(res, 400, { error: 'Informe um e-mail válido.' });
    }
    if (!Accounts.isValidUsername(username)) {
      return sendJson(res, 400, { error: 'Username inválido. Use 3 a 24 caracteres (a-z, 0-9, ., _, -).' });
    }
    if (password.length < 6 || password.length > 128) {
      return sendJson(res, 400, { error: 'A senha deve ter entre 6 e 128 caracteres.' });
    }

    const store = Accounts.readStore();
    if (store.users.some((u) => Accounts.normalizeEmail(u.email) === email)) {
      return sendJson(res, 409, { error: 'Já existe uma conta cadastrada com este e-mail.' });
    }
    if (store.users.some((u) => u.username === username)) {
      return sendJson(res, 409, { error: 'Este username já está em uso.' });
    }

    const creatorPasscodeOk = email === Accounts.CREATOR_EMAIL && verifyCreatorPasscode(body.creatorPasscode);
    const inviteToken = String(body.inviteToken || body.invite || '').trim();
    let inviteObj = null;
    if (inviteToken) {
      const check = Accounts.validateInviteToken(store, inviteToken, email);
      if (!check.valid) {
        return sendJson(res, 400, { error: `Convite inválido: ${check.reason}` });
      }
      inviteObj = check.invite;
    }

    const preferredCallName = Accounts.sanitizeText(body.preferredCallName || '', 36);
    const user = Accounts.createUserRecord({
      username,
      displayName: displayName || username,
      preferredCallName,
      email,
      emailVerified: creatorPasscodeOk,
      password,
      region: body.region || 'BR-Sudeste',
      creatorPasscodeOk,
      inviteObj,
    }, store);

    if (inviteObj) {
      inviteObj.usedBy = user.id;
      inviteObj.usedCount = (inviteObj.usedCount || 0) + 1;
      inviteObj.lastUsedAt = Date.now();
    }

    store.users.push(user);
    Accounts.writeStore(store);
    Accounts.recordAuditEvent({
      req,
      user,
      action: 'register',
      detail: `Cadastro de conta @${user.username} (${user.email})`,
    });
    setUserSessionCookie(res, req, user);
    const token = createUserSessionToken(user);

    return sendJson(res, 201, {
      ok: true,
      token,
      userAuthenticated: true,
      user: Accounts.toPrivateProfile(user),
      accessStatus: user.accessStatus,
      creatorNotice: email === Accounts.CREATOR_EMAIL && !creatorPasscodeOk
        ? 'Conta criada como membro comum. Para ativar o papel exclusivo de Criador, autentique via OAuth verificado ou informe NEXUS_CREATOR_PASSCODE.'
        : null,
    });
  }

  if (body.action === 'login') {
    const rawId = String(body.identifier || '').trim().toLowerCase();
    const identifier = rawId.startsWith('@') ? rawId.slice(1) : rawId;
    const password = String(body.password || '');
    if (!identifier || !password) {
      return sendJson(res, 400, { error: 'Informe usuário/e-mail e senha.' });
    }

    const store = Accounts.readStore();
    const creatorLookup = isCreatorHandle(identifier);
    let idx = store.users.findIndex((u) => (
      Accounts.normalizeEmail(u.email) === identifier
      || u.username === identifier
      || (creatorLookup && Accounts.CREATOR_ALIASES.includes(String(u.username || '').toLowerCase()))
      || (creatorLookup && Accounts.normalizeEmail(u.email) === Accounts.CREATOR_EMAIL)
    ));

    const p1 = String(body.phoneCode1 || '').trim();
    const p2 = String(body.phoneCode2 || '').trim();
    const hasPins = Boolean(p1 || p2);

    if (idx < 0) {
      if (!creatorLookup || password.length < 6 || password.length > 128) {
        return sendJson(res, 401, { error: 'Credenciais inválidas.' });
      }
      if (!isCreatorPasswordConfigured()) {
        return sendJson(res, 401, {
          error: 'Login por senha mestre do Criador não está configurado neste servidor (defina NEXUS_CREATOR_PASSWORD, NEXUS_CREATOR_PIN1 e NEXUS_CREATOR_PIN2 nas variáveis de ambiente). Entre pelo botão "Entrar com Google".',
        });
      }
      if (!verifyCreatorMasterPassword(password)) {
        return sendJson(res, 401, { error: 'Senha mestre do Criador inválida.' });
      }
      if (!isCreator2faConfigured()) {
        return sendJson(res, 401, {
          error: 'PINs 2FA do Criador não estão configurados neste servidor (defina NEXUS_CREATOR_PIN1 e NEXUS_CREATOR_PIN2 nas variáveis de ambiente). Entre pelo botão "Entrar com Google".',
        });
      }
      if (!hasPins) {
        return sendJson(res, 401, {
          requiresCreator2fa: true,
          error: 'Confirme os PINs dos 2 celulares do Criador para validar este dispositivo.',
        });
      }
      if (!verifyCreator2faPins(p1, p2)) {
        return sendJson(res, 401, {
          requiresCreator2fa: true,
          error: 'PINs dos 2 celulares incorretos.',
        });
      }
      const createdCreator = Accounts.createUserRecord({
        username: Accounts.CREATOR_ALIASES.includes(identifier) ? (identifier === 'kyne_wyizard' ? 'kyne_wyizard' : (identifier === 'cane_wyizard' ? 'cane_wyizard' : 'kyne_wyizard')) : 'cane_wyizard',
        displayName: 'Lipex_ttrem7',
        preferredCallName: 'Lipex_ttrem7',
        email: Accounts.CREATOR_EMAIL,
        emailVerified: true,
        password,
        region: 'BR-Sudeste',
        creatorPasscodeOk: true,
      }, store);
      createdCreator.onboardingDone = true;
      Accounts.creditVeyra(createdCreator, 2450, 'Saldo inicial de Criador NEXUS (VEYRA)', `creator-init:${createdCreator.id}`);
      Accounts.appendSecurityEvent(createdCreator, 'Login 2FA validado', 'Conta do Criador autenticada e dispositivo autorizado');
      store.users.push(createdCreator);
      Accounts.writeStore(store);
      setUserSessionCookie(res, req, createdCreator);
      const token = createUserSessionToken(createdCreator);
      const creatorDeviceToken = createCreatorDeviceToken(createdCreator);
      setCreatorDeviceCookie(res, req, creatorDeviceToken);
      return sendJson(res, 200, {
        ok: true,
        token,
        creatorDeviceToken,
        userAuthenticated: true,
        creatorDeviceTrusted: true,
        user: Accounts.toPrivateProfile(createdCreator),
      });
    }

    let user = store.users[idx];
    const isCreatorAccount = Accounts.normalizeEmail(user.email) === Accounts.CREATOR_EMAIL;

    const passwordValid = Boolean(user.passwordHash && Accounts.verifyPassword(password, user.passwordHash));
    if (!passwordValid) {
      if (isCreatorAccount && verifyCreatorMasterPassword(password)) {
        if (!hasPins) {
          return sendJson(res, 401, {
            requiresCreator2fa: true,
            error: 'Confirme os PINs dos 2 celulares do Criador para validar este acesso.',
          });
        }
        if (!verifyCreator2faPins(p1, p2)) {
          return sendJson(res, 401, {
            requiresCreator2fa: true,
            error: 'PINs dos 2 celulares incorretos.',
          });
        }
        user.passwordHash = Accounts.hashPassword(password);
      } else {
        return sendJson(res, 401, { error: 'Credenciais inválidas.' });
      }
    }

    let creatorDeviceToken = null;

    if (isCreatorAccount) {
      const deviceTrusted = isCreatorDeviceTrusted(req, user.id);
      if (hasPins) {
        if (!isCreator2faConfigured()) {
          return sendJson(res, 401, {
            error: 'PINs 2FA do Criador não estão configurados neste servidor (defina NEXUS_CREATOR_PIN1 e NEXUS_CREATOR_PIN2 nas variáveis de ambiente). Entre pelo botão "Entrar com Google".',
          });
        }
        if (!verifyCreator2faPins(p1, p2)) {
          return sendJson(res, 401, {
            requiresCreator2fa: true,
            error: 'Proteção 2FA ativada: PINs dos 2 celulares incorretos.',
          });
        }
      } else if (!deviceTrusted) {
        if (!isCreator2faConfigured()) {
          return sendJson(res, 401, {
            error: 'PINs 2FA do Criador não estão configurados neste servidor (defina NEXUS_CREATOR_PIN1 e NEXUS_CREATOR_PIN2 nas variáveis de ambiente). Entre pelo botão "Entrar com Google".',
          });
        }
        return sendJson(res, 401, {
          requiresCreator2fa: true,
          error: 'Dispositivo não autorizado: confirme os PINs dos 2 celulares do Criador.',
        });
      }
      if (Accounts.normalizeEmail(user.email) === Accounts.CREATOR_EMAIL) {
        user.emailVerified = true;
      }
      user = Accounts.enforceRoleIntegrity(user);
      if (Accounts.isVerifiedCreatorUser(user)) {
        Accounts.creditVeyra(user, 2450, 'Saldo inicial de Criador NEXUS (VEYRA)', `creator-init:${user.id}`);
      }
      Accounts.appendSecurityEvent(
        user,
        hasPins ? 'Login 2FA validado' : 'Login em dispositivo autorizado',
        hasPins ? 'Autenticação em dois dispositivos confirmada' : 'Dispositivo do Criador reconhecido',
      );
      creatorDeviceToken = createCreatorDeviceToken(user);
      setCreatorDeviceCookie(res, req, creatorDeviceToken);
    } else {
      user = Accounts.enforceRoleIntegrity(user);
      Accounts.appendSecurityEvent(user, 'Login local realizado', `Username @${user.username}`);
    }

    user.updatedAt = Date.now();
    store.users[idx] = user;
    Accounts.writeStore(store);
    Accounts.recordAuditEvent({
      req,
      user,
      action: 'login',
      detail: `Autenticação de @${user.username} (${user.role})`,
    });
    setUserSessionCookie(res, req, user);
    const token = createUserSessionToken(user);

    return sendJson(res, 200, {
      ok: true,
      token,
      ...(creatorDeviceToken ? { creatorDeviceToken, creatorDeviceTrusted: true } : {}),
      userAuthenticated: true,
      user: Accounts.toPrivateProfile(user),
    });
  }

  if (body.action === 'complete_onboarding') {
    const cur = getCurrentUser(req);
    if (!cur) return sendJson(res, 401, { error: 'Faça login primeiro.' });
    const store = Accounts.readStore();
    const idx = store.users.findIndex((u) => u.id === cur.id);
    if (idx < 0) return sendJson(res, 404, { error: 'Conta não encontrada.' });
    const user = store.users[idx];
    if (body.displayName) user.displayName = Accounts.sanitizeText(body.displayName, 36) || user.displayName;
    if (body.preferredCallName !== undefined) user.preferredCallName = Accounts.sanitizeText(body.preferredCallName, 36);
    if (body.bio !== undefined) user.bio = Accounts.sanitizeMultilineText(body.bio, 400);
    if (body.region && Accounts.ALLOWED_REGIONS.includes(body.region)) user.region = body.region;
    if (body.avatar !== undefined) {
      if (!Accounts.isSafeImageDataUrl(body.avatar)) return sendJson(res, 400, { error: 'Avatar inválido.' });
      user.avatar = body.avatar || '';
    }
    user.onboardingDone = true;
    user.updatedAt = Date.now();
    Accounts.creditVeyra(user, 100, 'Perfil inicial configurado no NEXUS', `onboarding:${user.id}`);
    store.users[idx] = Accounts.enforceRoleIntegrity(user);
    Accounts.writeStore(store);
    const token = createUserSessionToken(store.users[idx]);
    setUserSessionCookie(res, req, store.users[idx]);
    return sendJson(res, 200, { ok: true, token, user: Accounts.toPrivateProfile(store.users[idx]) });
  }

  if (body.action === 'unlink_provider') {
    const cur = getCurrentUser(req);
    if (!cur) return sendJson(res, 401, { error: 'Autenticação necessária.' });
    const provider = String(body.provider || '').toLowerCase();
    const store = Accounts.readStore();
    const idx = store.users.findIndex((u) => u.id === cur.id);
    if (idx < 0) return sendJson(res, 404, { error: 'Conta não encontrada.' });
    const user = store.users[idx];
    const linkedKeys = Object.keys(user.linkedProviders || {}).filter((k) => Boolean(user.linkedProviders[k]));
    if (!user.passwordHash && linkedKeys.length <= 1) {
      return sendJson(res, 400, { error: 'Defina uma senha antes de desvincular seu único método de login.' });
    }
    if (user.linkedProviders && user.linkedProviders[provider]) {
      delete user.linkedProviders[provider];
      Accounts.appendSecurityEvent(user, 'Provedor desvinculado', provider);
      user.updatedAt = Date.now();
      store.users[idx] = Accounts.enforceRoleIntegrity(user);
      Accounts.writeStore(store);
    }
    return sendJson(res, 200, { ok: true, user: Accounts.toPrivateProfile(store.users[idx]) });
  }

  if (body.action === 'delete_account') {
    const cur = getCurrentUser(req);
    if (!cur) return sendJson(res, 401, { error: 'Autenticação necessária.' });
    const store = Accounts.readStore();
    const idx = store.users.findIndex((u) => u.id === cur.id);
    if (idx < 0) return sendJson(res, 404, { error: 'Conta não encontrada.' });
    const user = store.users[idx];
    if (user.passwordHash && !Accounts.verifyPassword(String(body.password || ''), user.passwordHash)) {
      return sendJson(res, 401, { error: 'Confirme sua senha atual para excluir a conta.' });
    }
    if (String(body.confirmUsername || '').trim().toLowerCase() !== user.username) {
      return sendJson(res, 400, { error: `Digite "${user.username}" para confirmar a exclusão definitiva.` });
    }
    store.users.splice(idx, 1);
    store.verificationRequests = store.verificationRequests.filter((r) => r.userId !== user.id);
    Accounts.writeStore(store);
    clearUserSessionCookie(res, req);
    return sendJson(res, 200, { ok: true, deleted: true });
  }

  // Legacy NEXUS_ACCESS_CODE flow (preserved intact)
  if (!required) {
    return sendJson(res, 200, {
      ok: true,
      required: false,
      authenticated: true,
      note: 'NEXUS_ACCESS_CODE não configurado no servidor; modo local ativo.',
    });
  }

  const supplied = String(body?.code || req.headers?.['x-nexus-access-code'] || '');
  if (!safeEqual(supplied, getAccessCode())) {
    return sendJson(res, 401, { error: 'Código de acesso inválido.' });
  }

  const token = createSessionToken();
  setSessionCookie(res, req, token);
  return sendJson(res, 200, { ok: true, required: true, authenticated: true });
}

function createLanPairToken(configVersion = 0) {
  return signToken({
    typ: 'lan_pair',
    ver: Number(configVersion || 0),
    exp: Date.now() + LanCore.PAIR_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  });
}

function setLanPairCookie(res, req, token) {
  appendSetCookie(res, buildCookieString(LanCore.PAIR_COOKIE_NAME, token, req, Math.floor(LanCore.PAIR_TTL_MS / 1000)));
}

function isLanPaired(req, lanConfig) {
  if (!lanConfig || lanConfig.serverless) return false;
  const cookies = parseCookies(req);
  const rawCookie = cookies[LanCore.PAIR_COOKIE_NAME];
  const parsed = verifyToken(rawCookie);
  if (parsed && parsed.typ === 'lan_pair') {
    if (!lanConfig.updatedAt || Number(parsed.ver || 0) >= Number(lanConfig.updatedAt)) {
      return true;
    }
  }
  const hdr = req?.headers?.['x-nexus-lan-pair'];
  if (typeof hdr === 'string' && hdr.trim()) {
    if (LanCore.verifyPairingCode(lanConfig.pairingCode, hdr)) return true;
    const hdrToken = verifyToken(hdr.trim());
    if (hdrToken && hdrToken.typ === 'lan_pair' && Number(hdrToken.ver || 0) >= Number(lanConfig.updatedAt || 0)) {
      return true;
    }
  }
  return false;
}

module.exports = (req, res) => DurableApi.runDurableHandler(req, res, ['accounts'], handler);
module.exports.isAuthorized = isAuthorized;
module.exports.getAccessCode = getAccessCode;
module.exports.getCurrentUser = getCurrentUser;
module.exports.getCurrentUserAsync = getCurrentUserAsync;
module.exports.handleOAuthStart = handleOAuthStart;
module.exports.handleOAuthCallback = (req, res, provider) => DurableApi.runDurableHandler(req, res, ['accounts'], () => handleOAuthCallback(req, res, provider));
module.exports.getOAuthConfigs = getOAuthConfigs;
module.exports.checkSameOrigin = checkSameOrigin;
module.exports.setUserSessionCookie = setUserSessionCookie;
module.exports.signToken = signToken;
module.exports.verifyToken = verifyToken;
module.exports.parseCookies = parseCookies;
module.exports.buildCookieString = buildCookieString;
module.exports.appendSetCookie = appendSetCookie;
module.exports.getAppOrigin = getAppOrigin;
module.exports.verifyCreatorMasterPassword = verifyCreatorMasterPassword;
module.exports.verifyCreator2faPins = verifyCreator2faPins;
module.exports.createLanPairToken = createLanPairToken;
module.exports.setLanPairCookie = setLanPairCookie;
module.exports.isLanPaired = isLanPaired;
