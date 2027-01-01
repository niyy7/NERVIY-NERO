const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const { isAuthorized, getCurrentUserAsync } = require('./auth');
const Telemetry = require('../lib/nexusTelemetry');

const CACHE_TTL_MS = 5 * 60 * 1000;
const responseCache = new Map();

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function getCached(key) {
  const entry = responseCache.get(key);
  if (entry && Date.now() - entry.at < CACHE_TTL_MS) {
    return entry.data;
  }
  return null;
}

function setCached(key, data) {
  responseCache.set(key, { at: Date.now(), data });
  if (responseCache.size > 64) {
    const oldest = responseCache.keys().next().value;
    if (oldest) responseCache.delete(oldest);
  }
}

const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const LanCore = require('../lib/lanServerCore');
const { isLanPaired } = require('./auth');

let cachedApkInspection = null;
let cachedApkMtimeMs = -1;
let lastApkStatCheckAt = 0;

function inspectApkBinary() {
  try {
    const now = Date.now();
    if (cachedApkInspection && now - lastApkStatCheckAt < 15000) {
      return cachedApkInspection;
    }
    lastApkStatCheckAt = now;
    const apkPath = path.resolve(__dirname, '..', 'public', 'downloads', 'nexus-axiom-beta.apk');
    if (!fs.existsSync(apkPath)) {
      cachedApkInspection = { exists: false, hasBundledWebUi: false, sizeBytes: 0 };
      cachedApkMtimeMs = -1;
      return cachedApkInspection;
    }
    const stat = fs.statSync(apkPath);
    const mtimeMs = Number(stat.mtimeMs || 0);
    if (cachedApkInspection && mtimeMs === cachedApkMtimeMs && cachedApkInspection.sizeBytes === Number(stat.size || 0)) {
      return cachedApkInspection;
    }
    const buf = fs.readFileSync(apkPath);
    const hasBundledWebUi = buf.includes(Buffer.from('assets/www/index.html', 'utf8'));
    cachedApkMtimeMs = mtimeMs;
    cachedApkInspection = {
      exists: true,
      hasBundledWebUi,
      sizeBytes: Number(stat.size || 0),
    };
    return cachedApkInspection;
  } catch {
    return { exists: null, hasBundledWebUi: null, sizeBytes: 0 };
  }
}

async function handlePing(req, res, urlObj = null) {
  const vercelRegion = String(process.env.VERCEL_REGION || '').trim().toLowerCase();
  const isSaoPaulo = vercelRegion === 'gru1';
  const isCloudRunPreview = Boolean(process.env.K_SERVICE || process.env.GOOGLE_CLOUD_PROJECT);
  const serverRegion = isSaoPaulo
    ? 'gru1'
    : (vercelRegion || (isCloudRunPreview ? 'us-east1' : 'local'));
  const edgeNode = isSaoPaulo
    ? 'BR-GRU (São Paulo)'
    : (isCloudRunPreview ? 'US-EAST1 (Preview Cloud Run)' : (vercelRegion ? vercelRegion.toUpperCase() : 'Servidor Local'));

  const wantFull = Boolean(urlObj && (urlObj.searchParams.get('full') === '1' || urlObj.searchParams.get('diag') === '1'));
  if (!wantFull) {
    // Pure lightweight RTT probe: zero disk I/O, zero APK read, zero auth lookup overhead.
    return sendJson(res, 200, {
      ok: true,
      serverTime: Date.now(),
      iso: new Date().toISOString(),
      serverRegion,
      edgeNode,
      isSaoPaulo,
      nominalMs: isSaoPaulo ? 8 : (isCloudRunPreview ? 165 : 1),
    });
  }

  const cur = await getCurrentUserAsync(req, res);
  if (cur === undefined) return;
  const isCreator = Accounts.isVerifiedCreatorUser(cur);
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const dataDir = isServerless ? path.join(os.tmpdir(), 'nexus-orion-data') : path.resolve(__dirname, '..', '.data');
  const lanConfig = LanCore.readLanConfig(dataDir, { isServerless });
  const peerIp = LanCore.extractDirectPeerIp(req);
  const paired = isLanPaired(req, lanConfig);
  const lanPolicy = LanCore.checkLanAccessPolicy({
    config: lanConfig,
    peerIp,
    isPaired: paired,
    isCreator,
  });

  if (lanPolicy.isLanClient && !lanConfig.wifiEnabled) {
    return sendJson(res, 403, {
      ok: false,
      error: lanPolicy.error,
      lanMode: {
        isLanClient: true,
        wifiEnabled: false,
        requirePairing: lanConfig.requirePairing,
        paired: false,
      },
    });
  }

  return sendJson(res, 200, {
    ok: true,
    serverTime: Date.now(),
    iso: new Date().toISOString(),
    serverRegion,
    edgeNode,
    isSaoPaulo,
    nominalMs: isSaoPaulo ? 8 : (isCloudRunPreview ? 165 : 1),
    apkStatus: inspectApkBinary(),
    lanMode: {
      isLanClient: lanPolicy.isLanClient,
      wifiEnabled: lanConfig.wifiEnabled,
      requirePairing: lanConfig.requirePairing,
      paired: !lanPolicy.isLanClient || paired || isCreator || !lanConfig.requirePairing,
      pairingRequired: lanPolicy.pairingRequired,
    },
    ...(isCreator ? { nodeVersion: process.version, uptimeSeconds: Math.floor(process.uptime()) } : {}),
  });
}

async function handleAstronomy(req, res, url) {
  const planetId = String(url.searchParams.get('target') || 'earth').toLowerCase();
  const planet = Telemetry.SOLAR_PLANETS.find((p) => p.id === planetId || p.horizonsId === planetId);
  if (!planet) {
    return sendJson(res, 400, { ok: false, error: 'Corpo celeste desconhecido.' });
  }

  const cacheKey = `horizons:${planet.id}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return sendJson(res, 200, { ...cached, cached: true });
  }

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const startStr = now.toISOString().slice(0, 10);
  const stopStr = tomorrow.toISOString().slice(0, 10);

  const horizonsUrl = `https://ssd-api.jpl.nasa.gov/api/horizons.api?format=json&COMMAND='${encodeURIComponent(planet.horizonsId)}'&OBJ_DATA='YES'&MAKE_EPHEM='YES'&EPHEM_TYPE='VECTORS'&CENTER='500@10'&START_TIME='${startStr}'&STOP_TIME='${stopStr}'&STEP_SIZE='1d'`;

  try {
    const upstream = await fetch(horizonsUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!upstream.ok) {
      throw new Error(`NASA/JPL Horizons retornou HTTP ${upstream.status}`);
    }
    const json = await upstream.json();
    const parsed = Telemetry.normalizeHorizonsSummary(planet.id, json?.result || '');
    const payload = {
      ok: true,
      live: true,
      planet,
      ephemeris: parsed,
      referenceUrl: 'https://ssd-api.jpl.nasa.gov/doc/horizons.html',
    };
    setCached(cacheKey, payload);
    return sendJson(res, 200, payload);
  } catch (err) {
    return sendJson(res, 200, {
      ok: true,
      live: false,
      planet,
      ephemeris: {
        planetId: planet.id,
        targetBody: planet.name,
        hasEphemeris: false,
        ephemerisExcerpt: null,
        source: 'Catálogo físico IAU/NASA local (JPL Horizons inacessível no momento)',
        checkedAt: new Date().toISOString(),
        error: err.message,
      },
      referenceUrl: 'https://ssd-api.jpl.nasa.gov/doc/horizons.html',
    });
  }
}

async function handleWeather(req, res, url) {
  const city = (url.searchParams.get('city') || '').trim();
  let lat = Number(url.searchParams.get('lat'));
  let lon = Number(url.searchParams.get('lon'));
  let locationLabel = (url.searchParams.get('label') || '').trim();

  if (city && (!Number.isFinite(lat) || !Number.isFinite(lon))) {
    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=pt&format=json`;
      const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
      if (!geoRes.ok) throw new Error(`Geocoding HTTP ${geoRes.status}`);
      const geoJson = await geoRes.json();
      const first = geoJson?.results?.[0];
      if (!first) {
        return sendJson(res, 404, { ok: false, error: `Cidade "${city}" não encontrada no Open-Meteo.` });
      }
      lat = Number(first.latitude);
      lon = Number(first.longitude);
      locationLabel = [first.name, first.admin1, first.country_code].filter(Boolean).join(', ');
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: `Falha ao localizar cidade: ${err.message}` });
    }
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return sendJson(res, 400, { ok: false, error: 'Informe uma cidade ou coordenadas válidas (lat/lon).' });
  }

  const cacheKey = `weather:${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return sendJson(res, 200, { ...cached, cached: true });
  }

  try {
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,relative_humidity_2m,is_day,weather_code,wind_speed_10m&timezone=auto`;
    const upstream = await fetch(forecastUrl, { signal: AbortSignal.timeout(6000) });
    if (!upstream.ok) throw new Error(`Open-Meteo HTTP ${upstream.status}`);
    const json = await upstream.json();
    const normalized = Telemetry.normalizeOpenMeteoWeather(json, locationLabel || `${lat.toFixed(2)}, ${lon.toFixed(2)}`);
    if (!normalized.ok) {
      return sendJson(res, 200, { ...normalized, live: false });
    }
    const payload = {
      ...normalized,
      live: true,
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      timezone: json.timezone || null,
    };
    setCached(cacheKey, payload);
    return sendJson(res, 200, payload);
  } catch (err) {
    return sendJson(res, 200, {
      ok: false,
      live: false,
      error: `Open-Meteo indisponível no momento: ${err.message}`,
    });
  }
}

module.exports = async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url, 'http://localhost');
  const route = (url.searchParams.get('route') || url.pathname || '').toLowerCase();

  if (route === '/api/ping' || route === 'ping') {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return sendJson(res, 405, { error: 'Método não permitido.' });
    }
    return handlePing(req, res, url);
  }

  if (!isAuthorized(req)) {
    return sendJson(res, 401, { error: 'Autenticação necessária.' });
  }

  if (process.env.NEXUS_CLOSED_BETA !== '0') {
    const currentUser = await getCurrentUserAsync(req, res);
    if (currentUser === undefined) return;
    if (!currentUser) {
      return sendJson(res, 401, { error: 'Autenticação de usuário necessária na Beta Fechada.' });
    }
    const gate = Accounts.checkBetaFeatureAccess(currentUser);
    if (!gate.allowed) {
      return sendJson(res, gate.statusCode || 403, { error: gate.error, accessStatus: gate.accessStatus });
    }
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  if (route === '/api/astronomy' || route === 'astronomy') {
    return handleAstronomy(req, res, url);
  }
  if (route === '/api/weather' || route === 'weather') {
    return handleWeather(req, res, url);
  }

  return sendJson(res, 404, { error: 'Rota científica não encontrada.' });
};
