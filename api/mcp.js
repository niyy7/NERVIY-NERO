const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const authHandler = require('./auth');
const McpCore = require('../lib/mcpServerCore');

const MAX_QUEUE_ITEMS = 100;

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length > 0 && left.length === right.length && crypto.timingSafeEqual(left, right);
}

function getMcpStatePath() {
  return path.join(path.dirname(Accounts.getDataFilePath()), 'nexus-mcp-bridge.json');
}

function generateMcpToken() {
  return `nxmcp_${crypto.randomBytes(24).toString('base64url')}`;
}

function readMcpState() {
  const statePath = getMcpStatePath();
  let state = null;
  try {
    if (fs.existsSync(statePath)) {
      state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    }
  } catch {
    state = null;
  }

  const envToken = String(process.env.NEXUS_MCP_TOKEN || '').trim();
  const dirty = !state || typeof state !== 'object' || !state.token;
  if (!state || typeof state !== 'object') {
    state = {
      token: envToken || generateMcpToken(),
      blenderPort: 8765,
      commandQueue: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }
  if (!state.token || typeof state.token !== 'string') {
    state.token = envToken || generateMcpToken();
  }
  if (!Array.isArray(state.commandQueue)) {
    state.commandQueue = [];
  }
  if (!Number.isFinite(Number(state.blenderPort))) {
    state.blenderPort = 8765;
  }
  if (dirty) {
    writeMcpState(state);
  }
  return state;
}

function writeMcpState(state) {
  const statePath = getMcpStatePath();
  try {
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    fs.writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Non-fatal on read-only paths; state remains in memory for the current request
  }
  return state;
}

function extractMcpTokenFromReq(req, parsedUrl) {
  const authHdr = String(req?.headers?.authorization || '').trim();
  if (/^Bearer\s+/i.test(authHdr)) {
    return authHdr.replace(/^Bearer\s+/i, '').trim();
  }
  const customHdr = String(req?.headers?.['x-nexus-mcp-token'] || '').trim();
  if (customHdr) return customHdr;
  const queryToken = String(parsedUrl?.searchParams?.get('token') || '').trim();
  if (queryToken) return queryToken;
  return '';
}

function isTokenAuthorized(req, parsedUrl, state) {
  const supplied = extractMcpTokenFromReq(req, parsedUrl);
  if (!supplied) return false;
  const envToken = String(process.env.NEXUS_MCP_TOKEN || '').trim();
  if (envToken && safeEqual(supplied, envToken)) return true;
  if (state?.token && safeEqual(supplied, state.token)) return true;
  return false;
}

function isBrowserSameOriginAuthorized(req, currentUser = null) {
  if (!authHandler.isAuthorized(req)) return false;
  if (currentUser) return true;

  const origin = String(req?.headers?.origin || '').trim();
  if (origin && ApiSecurity.isAllowedCorsOrigin(origin, req)) {
    return true;
  }

  const referer = String(req?.headers?.referer || '').trim();
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      return ApiSecurity.isAllowedCorsOrigin(refOrigin, req);
    } catch {
      return false;
    }
  }
  return false;
}

function isMcpRequestAuthorized(req, parsedUrl, state, currentUser = null) {
  return isTokenAuthorized(req, parsedUrl, state) || isBrowserSameOriginAuthorized(req, currentUser);
}

function resolvePublicMcpUrl(req) {
  const hostHdr = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  const protoHdr = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  if (hostHdr && /^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.)/i.test(hostHdr)) {
    return `${protoHdr || 'http'}://${hostHdr}/mcp`;
  }
  if (hostHdr) {
    return `${protoHdr || 'https'}://${hostHdr}/mcp`;
  }
  return 'https://nexus-nero.com/mcp';
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function buildPrepairedBlenderAddon({ token = '', port = 8765 } = {}) {
  const addonPath = path.join(__dirname, '..', 'tools', 'blender-addon', 'nexus_blender_bridge.py');
  let source = fs.readFileSync(addonPath, 'utf8');
  const safePort = Math.max(1024, Math.min(65535, Number(port) || 8765));
  const safeToken = String(token || '').replace(/["\\\r\n]/g, '').slice(0, 96);

  source = source.replace(
    /port:\s*IntProperty\(name="Porta Localhost",\s*default=\d+/,
    `port: IntProperty(name="Porta Localhost", default=${safePort}`
  );
  if (safeToken) {
    source = source.replace(
      /pairing_token:\s*StringProperty\(name="Token de Pareamento",\s*default="[^"]*"/,
      `pairing_token: StringProperty(name="Token de Pareamento", default="${safeToken}"`
    );
  }
  return source;
}

function buildMcpContext(req, state, currentUser = null) {
  return {
    runtimeLabel: process.env.VERCEL ? 'NEXUS-NERO Cloud (Vercel)' : 'NEXUS-NERO Local/Node Server',
    blenderPort: state.blenderPort || 8765,
    clientName: currentUser ? `@${currentUser.username}` : 'mcp-bearer-client',
    queue: state.commandQueue,
    enqueueCommand: async (cmd) => {
      const entry = {
        id: `bcmd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        action: cmd.action,
        target: cmd.target || 'NexusTarget',
        params: cmd.params || {},
        confirmDestructive: Boolean(cmd.confirmDestructive),
        origin: cmd.origin || 'mcp',
        createdAt: new Date().toISOString(),
      };
      state.commandQueue.push(entry);
      if (state.commandQueue.length > MAX_QUEUE_ITEMS) {
        state.commandQueue = state.commandQueue.slice(-MAX_QUEUE_ITEMS);
      }
      state.updatedAt = Date.now();
      writeMcpState(state);
      return entry;
    },
    readQueue: async ({ ack = false, limit = 20 } = {}) => {
      const slice = state.commandQueue.slice(0, limit);
      if (ack && slice.length > 0) {
        state.commandQueue = state.commandQueue.slice(slice.length);
        state.updatedAt = Date.now();
        writeMcpState(state);
      }
      return slice;
    },
    readResource: async (uri) => {
      if (uri === 'nexus://bridge/blender-addon') {
        return buildPrepairedBlenderAddon({ token: state.token, port: state.blenderPort });
      }
      if (uri === 'nexus://docs/team-sync') {
        const syncPath = path.join(__dirname, '..', 'docs', 'TEAM_SYNC.md');
        return fs.existsSync(syncPath) ? fs.readFileSync(syncPath, 'utf8') : '';
      }
      return '';
    },
  };
}

async function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body || '{}');
    }
    return req.body;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;

  const parsedUrl = new URL(req.url || '/api/mcp', 'http://localhost');
  const action = String(parsedUrl.searchParams.get('action') || '').trim().toLowerCase();
  const state = readMcpState();

  // Public discovery metadata (never returns tokens or private queue state)
  if (req.method === 'GET' && (action === 'manifest' || parsedUrl.pathname === '/.well-known/mcp.json')) {
    return sendJson(res, 200, {
      ok: true,
      name: McpCore.SERVER_INFO.name,
      title: McpCore.SERVER_INFO.title,
      version: McpCore.SERVER_INFO.version,
      mcpEndpoint: resolvePublicMcpUrl(req),
      protocolVersions: McpCore.SUPPORTED_PROTOCOL_VERSIONS,
      transports: ['streamable-http', 'sse'],
      auth: { type: 'bearer', header: 'Authorization' },
      toolsCount: McpCore.listAllTools().length,
    });
  }

  // Prefer the dedicated MCP bearer token; only browser-session requests need an account lookup.
  let currentUser = null;
  if (!isTokenAuthorized(req, parsedUrl, state) && authHandler.isAuthorized(req)) {
    currentUser = await authHandler.getCurrentUserAsync(req, res);
    if (currentUser === undefined) return;
  }

  // Require Bearer MCP token or verified same-origin browser session for all operational routes
  if (!isMcpRequestAuthorized(req, parsedUrl, state, currentUser)) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="nexus-nero-mcp"');
    return sendJson(res, 401, {
      ok: false,
      error: 'Autenticação MCP necessária. Envie Authorization: Bearer <token> ou conecte a partir da sessão NEXUS autenticada.',
    });
  }

  const effectiveToken = String(process.env.NEXUS_MCP_TOKEN || '').trim() || state.token;

  if (req.method === 'GET' && (action === 'status' || action === 'client_config')) {
    const mcpUrl = resolvePublicMcpUrl(req);
    const cfg = McpCore.buildClaudeDesktopConfig({ mcpUrl, token: effectiveToken });
    return sendJson(res, 200, {
      ok: true,
      server: McpCore.SERVER_INFO,
      mcpUrl,
      token: effectiveToken,
      tokenMasked: `${effectiveToken.slice(0, 8)}...${effectiveToken.slice(-4)}`,
      blenderPort: state.blenderPort || 8765,
      toolsCount: McpCore.listAllTools().length,
      tools: McpCore.listAllTools().map((t) => ({ name: t.name, title: t.title })),
      queueLength: state.commandQueue.length,
      claudeDesktopConfigJson: cfg.desktopConfigJson,
      directHttpConfigJson: cfg.directHttpConfigJson,
    });
  }

  if (req.method === 'GET' && action === 'blender_addon') {
    const requestedPort = Number(parsedUrl.searchParams.get('port')) || state.blenderPort || 8765;
    const requestedToken = String(req.headers?.['x-nexus-bridge-token'] || '').trim() || effectiveToken;
    const scriptText = buildPrepairedBlenderAddon({ token: requestedToken, port: requestedPort });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="nexus_blender_bridge.py"');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(scriptText);
  }

  if (req.method === 'GET' && action === 'blender_queue') {
    const ack = parsedUrl.searchParams.get('ack') === '1' || parsedUrl.searchParams.get('ack') === 'true';
    const limit = Math.max(1, Math.min(50, Number(parsedUrl.searchParams.get('limit')) || 20));
    const ctx = buildMcpContext(req, state, currentUser);
    const items = await ctx.readQueue({ ack, limit });
    return sendJson(res, 200, {
      ok: true,
      count: items.length,
      remaining: state.commandQueue.length,
      items,
    });
  }

  if (req.method === 'GET' && String(req.headers?.accept || '').includes('text/event-stream')) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();
    res.write(`event: endpoint\ndata: /api/mcp\n\n`);
    const timer = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 20000);
    req.on('close', () => {
      clearInterval(timer);
      if (!res.writableEnded) res.end();
    });
    return;
  }

  if (req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      server: McpCore.SERVER_INFO,
      mcpUrl: resolvePublicMcpUrl(req),
      toolsCount: McpCore.listAllTools().length,
      queueLength: state.commandQueue.length,
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return sendJson(res, 405, { ok: false, error: 'Método não permitido.' });
  }

  if (action === 'rotate_token') {
    state.token = generateMcpToken();
    state.updatedAt = Date.now();
    writeMcpState(state);
    const mcpUrl = resolvePublicMcpUrl(req);
    const cfg = McpCore.buildClaudeDesktopConfig({ mcpUrl, token: state.token });
    return sendJson(res, 200, {
      ok: true,
      mcpUrl,
      token: state.token,
      tokenMasked: `${state.token.slice(0, 8)}...${state.token.slice(-4)}`,
      claudeDesktopConfigJson: cfg.desktopConfigJson,
      directHttpConfigJson: cfg.directHttpConfigJson,
    });
  }

  if (action === 'clear_queue') {
    const cleared = state.commandQueue.length;
    state.commandQueue = [];
    state.updatedAt = Date.now();
    writeMcpState(state);
    return sendJson(res, 200, { ok: true, cleared });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Erro de parse JSON no payload MCP.' },
    });
  }

  const ctx = buildMcpContext(req, state, currentUser);
  res.setHeader('Mcp-Session-Id', String(req.headers?.['mcp-session-id'] || `nx_${state.createdAt}`));

  if (Array.isArray(body)) {
    const responses = [];
    for (const item of body) {
      const outcome = await McpCore.handleJsonRpcMessage(item, ctx);
      if (outcome.response) responses.push(outcome.response);
    }
    if (responses.length === 0) {
      res.statusCode = 202;
      return res.end();
    }
    return sendJson(res, 200, responses);
  }

  const outcome = await McpCore.handleJsonRpcMessage(body, ctx);
  if (outcome.notification || !outcome.response) {
    res.statusCode = 202;
    return res.end();
  }
  return sendJson(res, outcome.status || 200, outcome.response);
}

module.exports = handler;
module.exports.readMcpState = readMcpState;
module.exports.buildPrepairedBlenderAddon = buildPrepairedBlenderAddon;
