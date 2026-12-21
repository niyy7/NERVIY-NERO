const fs = require('node:fs');
const path = require('node:path');
const satCore = require('../lib/satelliteCatalogCore');

const CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const DISK_CACHE_PATH = path.join(__dirname, '..', '.data', 'celestrak-cache.json');

let memoryCache = null;
let inflight = null;

function readDiskCache() {
  try {
    if (!fs.existsSync(DISK_CACHE_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(DISK_CACHE_PATH, 'utf8'));
    if (raw && Array.isArray(raw.satellites) && raw.satellites.length > 0) {
      return raw;
    }
  } catch {}
  return null;
}

function writeDiskCache(payload) {
  try {
    fs.mkdirSync(path.dirname(DISK_CACHE_PATH), { recursive: true });
    fs.writeFileSync(DISK_CACHE_PATH, JSON.stringify(payload), 'utf8');
  } catch {}
}

async function fetchJsonArray(url, timeoutMs = 6500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'NEXUS-ORION-OrbitTrack/1.0' },
    });
    if (!resp.ok) return null;
    const text = (await resp.text()).trim();
    if (!text || text[0] !== '[') return null;
    const arr = JSON.parse(text);
    return Array.isArray(arr) ? arr : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function refreshFromCelesTrak() {
  const singleCatnrs = [
    [20580, 'science'],
    [40697, 'science'],
    [49260, 'science'],
    [25994, 'science'],
    [27424, 'science'],
  ];

  const [stationsRaw, weatherRaw, gpsRaw, starlinkRaw, ...singlesRaw] = await Promise.all([
    fetchJsonArray('https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=json'),
    fetchJsonArray('https://celestrak.org/NORAD/elements/gp.php?GROUP=weather&FORMAT=json'),
    fetchJsonArray('https://celestrak.org/NORAD/elements/gp.php?GROUP=gps-ops&FORMAT=json'),
    fetchJsonArray('https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=json'),
    ...singleCatnrs.map(([id]) => fetchJsonArray(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${id}&FORMAT=json`)),
  ]);

  const byNorad = new Map();
  const addList = (arr, category, limit = 10) => {
    if (!Array.isArray(arr)) return;
    let added = 0;
    for (const raw of arr) {
      if (added >= limit) break;
      const norm = satCore.normalizeCelesTrakRecord(raw, category);
      if (norm && !byNorad.has(norm.noradId)) {
        byNorad.set(norm.noradId, norm);
        added++;
      }
    }
  };

  // Prioritize iconic stations first
  if (Array.isArray(stationsRaw)) {
    const priority = stationsRaw.filter((r) => [25544, 48274, 49044].includes(Number(r.NORAD_CAT_ID)));
    addList(priority, 'station', 4);
    addList(stationsRaw, 'station', 4);
  }
  singlesRaw.forEach((arr, i) => addList(arr, singleCatnrs[i][1], 1));
  if (Array.isArray(weatherRaw)) {
    const geo = weatherRaw.filter((r) => Number(r.MEAN_MOTION) < 1.2 && /GOES|METEOSAT/i.test(String(r.OBJECT_NAME || '')));
    addList(geo, 'weather', 6);
    addList(weatherRaw, 'weather', 6);
  }
  addList(gpsRaw, 'gps', 6);
  addList(starlinkRaw, 'starlink', 8);

  const gotLive = byNorad.size >= 4;
  // Merge missing iconic satellites from SEED_SATELLITES so constellation is always rich and complete
  for (const seed of satCore.SEED_SATELLITES) {
    if (!byNorad.has(seed.noradId)) {
      byNorad.set(seed.noradId, seed);
    }
  }

  const nowMs = Date.now();
  const payload = {
    ok: true,
    updatedAt: nowMs,
    updatedIso: new Date(nowMs).toISOString(),
    source: gotLive ? 'CelesTrak GP Live' : 'Snapshot GP',
    isLive: gotLive,
    satellites: Array.from(byNorad.values()),
  };
  memoryCache = payload;
  if (gotLive) writeDiskCache(payload);
  return payload;
}

module.exports = async function satellitesHandler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  if (!memoryCache) {
    memoryCache = readDiskCache();
  }

  const nowMs = Date.now();
  if (memoryCache && memoryCache.isLive && nowMs - memoryCache.updatedAt < CACHE_TTL_MS) {
    res.status(200).json({ ...memoryCache, cached: true });
    return;
  }

  if (!inflight) {
    inflight = refreshFromCelesTrak().finally(() => { inflight = null; });
  }
  try {
    const data = await inflight;
    res.status(200).json({ ...data, cached: false });
  } catch {
    const fallback = memoryCache || {
      ok: true,
      updatedAt: nowMs,
      updatedIso: new Date(nowMs).toISOString(),
      source: 'Snapshot GP',
      isLive: false,
      satellites: satCore.SEED_SATELLITES,
    };
    res.status(200).json({ ...fallback, cached: true });
  }
};
