const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const express = require('express');

// Load local .env safely without overriding existing process.env variables
(function loadLocalEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore malformed .env file
  }
}());

const Accounts = require('./lib/accountsCore');
const ApiSecurity = require('./lib/apiSecurity');
const LanCore = require('./lib/lanServerCore');
const chatHandler = require('./api/chat');
const authHandler = require('./api/auth');
const accountsHandler = require('./api/accounts');
const systemHandler = require('./api/system');
const mapsHandler = require('./api-handlers/maps');
const scienceHandler = require('./api/science');
const arvionHandler = require('./api-handlers/arvion');
const musicHandler = require('./api-handlers/music');
const flockHandler = require('./api-handlers/flock');
const klyraHandler = require('./api/klyra');
const klyraMediaHandler = require('./api/klyra-media');
const voiceHandler = require('./api-handlers/voice');
const nexusAgentHandler = require('./api-handlers/nexus-agent');
const mcpHandler = require('./api-handlers/mcp');
const satellitesHandler = require('./api-handlers/satellites');
const servionHandler = require('./api-handlers/servion');
const NeroVault = require('./lib/neroKnowledgeVault');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (
    req.method === 'HEAD' ||
    req.headers.range ||
    !/\bgzip\b/i.test(acceptEncoding) ||
    /^\/(downloads|public\/downloads|assets\/aistudio|assets\/voice|api\/voice)\b/i.test(req.path || '') ||
    /\.(apk|mp3|wav|mp4|webm|ogg|jpe?g|png|webp|gif|woff2?)$/i.test(req.path || '')
  ) {
    return next();
  }

  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);
  const origWriteHead = res.writeHead.bind(res);
  let gzip = null;
  let decided = false;

  let waitingSocketDrain = false;
  const onSocketDrain = () => {
    if (!waitingSocketDrain) return;
    waitingSocketDrain = false;
    if (gzip && !gzip.destroyed) gzip.resume();
  };

  const decideCompression = () => {
    if (decided) return;
    decided = true;
    const status = res.statusCode;
    const ctype = String(res.getHeader('content-type') || '').toLowerCase();
    const cenc = String(res.getHeader('content-encoding') || '');
    const isCompressible = /(text\/(?!event-stream)|application\/(json|javascript|manifest\+json|xml)|image\/svg\+xml)/i.test(ctype);
    if (status === 204 || status === 304 || cenc || !isCompressible) return;
    res.removeHeader('Content-Length');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    gzip = zlib.createGzip({ level: 6 });
    res.on('drain', onSocketDrain);
    gzip.on('data', (chunk) => {
      if (!origWrite(chunk)) {
        waitingSocketDrain = true;
        gzip.pause();
      }
    });
    gzip.on('drain', () => {
      if (!waitingSocketDrain && !res.writableEnded) {
        res.emit('drain');
      }
    });
    gzip.on('end', () => {
      res.off('drain', onSocketDrain);
      if (!res.writableEnded) origEnd();
    });
    gzip.on('error', () => {
      res.off('drain', onSocketDrain);
      if (!res.writableEnded) origEnd();
    });
    res.on('close', () => {
      res.off('drain', onSocketDrain);
      if (gzip && !gzip.destroyed) {
        try { gzip.destroy(); } catch {}
      }
    });
  };

  res.writeHead = (statusCode, reasonPhrase, headersArg) => {
    res.statusCode = statusCode;
    const hdrObj = typeof reasonPhrase === 'object' && reasonPhrase !== null ? reasonPhrase : headersArg;
    if (hdrObj && typeof hdrObj === 'object') {
      for (const [k, v] of Object.entries(hdrObj)) {
        if (v !== undefined) res.setHeader(k, v);
      }
    }
    decideCompression();
    return typeof reasonPhrase === 'string'
      ? origWriteHead(statusCode, reasonPhrase)
      : origWriteHead(statusCode);
  };

  res.write = (chunk, encoding, cb) => {
    decideCompression();
    if (gzip) return gzip.write(chunk, encoding, cb);
    return origWrite(chunk, encoding, cb);
  };

  res.end = (chunk, encoding, cb) => {
    decideCompression();
    if (gzip) {
      if (typeof chunk === 'function') {
        gzip.once('end', chunk);
        return gzip.end();
      }
      if (typeof cb === 'function') gzip.once('end', cb);
      return chunk !== undefined ? gzip.end(chunk, encoding) : gzip.end();
    }
    return origEnd(chunk, encoding, cb);
  };

  next();
});

app.use((req, res, next) => {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  next();
});

// Raw streaming binary media upload & HTTP Range 206 playback (bypasses JSON parser)
app.all('/api/klyra-media*', (req, res) => klyraMediaHandler(req, res));

app.use(express.json({ limit: '35mb' }));

app.use((err, _req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Corpo JSON inválido.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Solicitação acima do limite permitido.' });
  }
  next(err);
});

let cachedLanConfig = null;
let cachedLanConfigAt = 0;
function getCachedLanConfig(dataDir) {
  const now = Date.now();
  if (cachedLanConfig && now - cachedLanConfigAt < 2000) {
    return cachedLanConfig;
  }
  cachedLanConfig = LanCore.readLanConfig(dataDir, { isServerless: false });
  cachedLanConfigAt = now;
  return cachedLanConfig;
}

// Enforce secure Wi-Fi Local (LAN) pairing & strict origin isolation guard for private LAN clients
app.use('/api', (req, res, next) => {
  if (req.method === 'OPTIONS') return next();
  const reqPath = req.path || '';
  const dataDir = path.join(__dirname, '.data');
  const lanConfig = getCachedLanConfig(dataDir);
  const peerIp = LanCore.extractDirectPeerIp(req);

  const hostCandidates = new Set(
    `${req.headers?.['x-forwarded-host'] || ''},${req.headers?.host || ''}`
      .split(',')
      .map((h) => h.trim().split(':')[0].toLowerCase())
      .filter(Boolean)
  );
  const isCloudProxyHost = Array.from(hostCandidates).some((h) => !LanCore.isPrivateLanHostname(h));

  // Prevent external browser sites from leaking data from a local Wi-Fi server
  if (lanConfig.lanOnlyStrict && !isCloudProxyHost && (LanCore.isPrivateLanIpv4(peerIp) || LanCore.isLoopbackIp(peerIp))) {
    const reqOrigin = String(req.headers?.origin || '').trim();
    if (reqOrigin && reqOrigin !== 'null' && !ApiSecurity.BUNDLED_APP_ORIGINS.has(reqOrigin.toLowerCase())) {
      try {
        const originUrl = new URL(reqOrigin);
        const originHost = originUrl.hostname.toLowerCase();
        const originIsLocal = LanCore.isPrivateLanHostname(originHost);
        const matchesHost = hostCandidates.has(originHost);
        if (!originIsLocal && !matchesHost) {
          return res.status(403).json({
            error: 'Modo Wi-Fi Seguro (Isolamento Estrito): origem externa bloqueada para evitar vazamento de dados.',
          });
        }
      } catch {
        return res.status(403).json({ error: 'Origem inválida bloqueada pelo modo Wi-Fi Seguro.' });
      }
    }
  }

  const sysAction = String(req.query?.action || '');
  const hasMcpTokenHeader = Boolean(req.headers?.['x-nexus-mcp-token'] || /^Bearer\s+nxmcp_/i.test(String(req.headers?.authorization || '')));
  if (isCloudProxyHost || reqPath === '/ping' || (reqPath === '/satellites' && req.method === 'GET') || (reqPath === '/mcp' && hasMcpTokenHeader) || (reqPath === '/system' && (sysAction === 'lan_pair' || (req.method === 'GET' && (sysAction === 'brand_emblem' || sysAction === 'apk_status' || sysAction === 'github_release_status' || sysAction === 'workflow_yaml' || sysAction === 'app_links'))))) {
    return next();
  }
  const currentUser = authHandler.getCurrentUser(req);
  const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
  const paired = authHandler.isLanPaired(req, lanConfig);
  const policy = LanCore.checkLanAccessPolicy({
    config: lanConfig,
    peerIp,
    isPaired: paired,
    isCreator,
  });
  if (!policy.allowed) {
    return res.status(policy.statusCode || 403).json({
      error: policy.error,
      lanPairingRequired: policy.pairingRequired,
      wifiEnabled: lanConfig.wifiEnabled,
    });
  }
  next();
});

app.all('/api/auth', (req, res) => authHandler(req, res));
app.get('/api/auth/oauth/start', (req, res) => {
  const provider = String(req.query.provider || '').toLowerCase();
  return authHandler.handleOAuthStart(req, res, provider);
});
app.get(['/auth/callback/soundcloud', '/auth/callback/soundcloud/'], (req, res) => musicHandler.handleSoundCloudCallback(req, res));
app.get(['/auth/callback/tiktok', '/auth/callback/tiktok/'], (req, res) => flockHandler.handleTikTokCallback(req, res));
app.get('/auth/callback/:provider', (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  return authHandler.handleOAuthCallback(req, res, provider);
});
app.all('/api/accounts', (req, res) => accountsHandler(req, res));
app.all('/api/chat', (req, res) => chatHandler(req, res));
app.all('/api/system', (req, res) => systemHandler(req, res));
app.all('/api/maps', (req, res) => mapsHandler(req, res));
app.all('/api/arvion', (req, res) => arvionHandler(req, res));
app.all('/api/music', (req, res) => musicHandler(req, res));
app.all('/api/flock', (req, res) => flockHandler(req, res));
app.all('/api/klyra', (req, res) => klyraHandler(req, res));
app.all('/api/voice', (req, res) => voiceHandler(req, res));
app.all('/api/nexus-agent', (req, res) => nexusAgentHandler(req, res));
app.all(['/api/mcp', '/mcp', '/.well-known/mcp.json'], (req, res) => mcpHandler(req, res));
app.all('/api/ping', (req, res) => scienceHandler(req, res));
app.all('/api/astronomy', (req, res) => scienceHandler(req, res));
app.all('/api/weather', (req, res) => scienceHandler(req, res));
app.all('/api/satellites', (req, res) => satellitesHandler(req, res));
app.all('/api/servion', (req, res) => servionHandler(req, res));

app.get(['/api/chatgpt', '/inspect', '/api/preview_summary'], (req, res) => {
  const Accounts = require('./lib/accountsCore');
  const cur = authHandler.getCurrentUser(req);
  if (!cur || !Accounts.isVerifiedCreatorUser(cur)) {
    return res.status(403).json({ error: 'Acesso restrito exclusivamente à conta do Criador.' });
  }
  const store = Accounts.readStore();
  const summary = {
    appName: 'NERVIY-NERO',
    authorizedCreator: 'FLLIPE (spekt · Nero · soul · Lipex_ttrem7 · Lipexniy7) · fellipealvesdossantosreidelas@gmail.com',
    aiInspectionAuthorized: true,
    description: 'Sistema Operacional Web Futurista com Realismo Cinematográfico 3D, Chat Multiagente, Google Maps, MAHORAGA, Economia VEYRA e ARVION.',
    modules: [
      { id: 'central', name: 'Central Principal & Telemetria Global' },
      { id: 'chat', name: 'Chat Multiagente (Gemini, Antigravity, Decisions)' },
      { id: 'solar', name: 'Sistema Solar 3D (J2000 em tempo real), Via Láctea 3D e Universo Observável' },
      { id: 'maps', name: 'Google Maps Platform com Pesquisa de Locais e Rotas' },
      { id: 'earth-live', name: 'Terra ao Vivo 3D e MAHORAGA Engine' },
      { id: 'mine-pc', name: 'Mine PC Cockpit Imersivo' },
      { id: 'profile', name: 'Perfil Social Discord-style com Estúdio de Foto, Formato e Bordas' },
      { id: 'leaderboard', name: 'Classificação Econômica VEYRA' },
      { id: 'arvion', name: 'ARVION Sistema de Engenharia de Software Autônomo' },
      { id: 'music', name: 'Hub Musical SoundCloud / YouTube / VEYRA' },
      { id: 'flock', name: 'Interface FLOCK (Comunidades, Feed Social, Loja de Cosméticos & Inventário)' },
      { id: 'klyra', name: 'KlyraTalk (Chatbots com Personagens de IA, Categorias Organizadas & Regras Globais)' },
      { id: 'skills', name: '18+5 Skills e Ferramentas Integradas' },
      { id: 'system', name: 'NEXUS System Manager & Diagnósticos' },
    ],
    previewInstructions: 'Acesso exclusivo para o Criador FLLIPE (spekt · Nero · soul · Lipex_ttrem7 · Lipexniy7) · fellipealvesdossantosreidelas@gmail.com.',
    economy: Accounts.getEconomySummary(store),
    totalUsers: store.users.length,
    timestamp: new Date().toISOString(),
  };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(summary, null, 2));
});

const staticFiles = [
  '/index.html',
  '/app.js',
  '/styles.css',
  '/sw.js',
  '/nexus-runtime-config.js',
  '/firebase-applet-config.json',
];

app.get(['/', '/beta', '/beta/', '/niy', '/niy/', '/niyy', '/niyy/'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get(['/download', '/download/', '/download/nexus', '/download/nexus/'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.sendFile(path.join(__dirname, 'public/download.html'));
});

app.get('/tools/blender-addon/nexus_blender_bridge.py', (_req, res) => {
  const addonPath = path.join(__dirname, 'tools', 'blender-addon', 'nexus_blender_bridge.py');
  if (!fs.existsSync(addonPath)) {
    return res.status(404).json({ error: 'Add-on do Blender não encontrado.' });
  }
  res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="nexus_blender_bridge.py"');
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  return res.sendFile(addonPath);
});

app.get('/manifest.webmanifest', (_req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  try {
    const manifestPath = path.join(__dirname, 'manifest.webmanifest');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const emblemFile = path.join(path.dirname(Accounts.getDataFilePath()), 'nexus-brand-emblem.json');
    let launcherUpdatedAt = 0;
    if (fs.existsSync(emblemFile)) {
      try {
        const meta = JSON.parse(fs.readFileSync(emblemFile, 'utf8'));
        launcherUpdatedAt = Number(meta?.launcherUpdatedAt || 0);
      } catch {}
    }
    if (launcherUpdatedAt > 0 && Array.isArray(manifest.icons)) {
      manifest.icons = manifest.icons.map((ic) => ({
        ...ic,
        src: `${String(ic.src || '').split('?')[0]}?v=${launcherUpdatedAt}`,
      }));
    }
    res.end(JSON.stringify(manifest, null, 2));
  } catch {
    res.sendFile(path.join(__dirname, 'manifest.webmanifest'));
  }
});

for (const file of staticFiles) {
  app.get(file, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.sendFile(path.join(__dirname, file.slice(1)));
  });
}

app.use('/lib', express.static(path.join(__dirname, 'lib'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.test.js')) {
      res.statusCode = 404;
    } else {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
  },
}));
app.use('/modules', express.static(path.join(__dirname, 'modules'), {
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  },
}));
app.get(['/assets/icon-192.png', '/assets/icon-512.png', '/assets/icon-maskable-512.png', '/assets/apple-touch-icon.png'], (req, res, next) => {
  const fileName = path.basename(req.path);
  const customFile = path.join(path.dirname(Accounts.getDataFilePath()), 'launcher-icons', fileName);
  if (fs.existsSync(customFile)) {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    return res.sendFile(customFile);
  }
  return next();
});
app.use('/assets', express.static(path.join(__dirname, 'public', 'assets'), { maxAge: '1h' }));
app.use('/assets', express.static(path.join(__dirname, 'assets'), { maxAge: '1h' }));
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.use('/downloads', express.static(path.join(__dirname, 'public', 'downloads'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.apk')) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="nexus-axiom-beta.apk"');
      res.setHeader('Cache-Control', 'no-store');
    }
  },
}));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three/build'), { maxAge: '7d' }));
app.use('/vendor/three-jsm', express.static(path.join(__dirname, 'node_modules/three/examples/jsm'), { maxAge: '7d' }));
app.use('/vendor/world-atlas', express.static(path.join(__dirname, 'node_modules/world-atlas'), { maxAge: '7d' }));
app.use('/vendor/topojson-client', express.static(path.join(__dirname, 'node_modules/topojson-client/dist'), { maxAge: '7d' }));

app.listen(PORT, HOST, () => {
  console.log(`NERVIY-NERO listening on http://${HOST}:${PORT}`);
  try {
    const lanUrls = LanCore.discoverLanUrls(os.networkInterfaces(), PORT, 'http');
    if (lanUrls.length > 0) {
      console.log(`NEXUS Wi-Fi LAN URLs: ${lanUrls.map((u) => u.url).join(' | ')}`);
    }
  } catch {
    // Non-fatal
  }

  // Lightweight in-process NERO scheduler (runs every 30 min only when Start is enabled)
  const NERO_INTERVAL_MS = 30 * 60 * 1000;
  let neroCycleRunning = false;
  const neroTimer = setInterval(async () => {
    if (neroCycleRunning) return;
    try {
      const vault = NeroVault.readVault();
      if (!vault.enabled) return;
      neroCycleRunning = true;
      await NeroVault.runLearningCycle('');
    } catch {
      // Non-fatal: retries on next cycle
    } finally {
      neroCycleRunning = false;
    }
  }, NERO_INTERVAL_MS);
  if (typeof neroTimer.unref === 'function') neroTimer.unref();
});
