const DEFAULT_OTA_STATE = Object.freeze({
  active: false,
  buildVersion: '2.0.2',
  apkUrl: '/download/nexus',
  channel: 'all',
  message: '',
  timestamp: 0,
});

function normalizeOtaState(raw = {}) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const channel = ['all', 'apk', 'pwa'].includes(String(input.channel || '').toLowerCase())
    ? String(input.channel).toLowerCase()
    : 'all';
  const version = String(input.buildVersion || DEFAULT_OTA_STATE.buildVersion).trim().slice(0, 32);
  const apkUrl = String(input.apkUrl || DEFAULT_OTA_STATE.apkUrl).trim().slice(0, 500);
  return {
    active: input.active === true,
    buildVersion: version || DEFAULT_OTA_STATE.buildVersion,
    apkUrl: apkUrl || DEFAULT_OTA_STATE.apkUrl,
    channel,
    message: String(input.message || '').trim().slice(0, 260),
    timestamp: Math.max(0, Number(input.timestamp) || 0),
    ...(input.publishedBy ? { publishedBy: String(input.publishedBy).slice(0, 48) } : {}),
  };
}

function createOtaReleaseStore(options = {}) {
  const fs = options.fs || require('node:fs');
  const path = options.path || require('node:path');
  const durableState = options.durableState || null;
  const filePath = String(options.filePath || '');

  function read() {
    if (durableState) {
      const stored = durableState.readState('ota_releases');
      if (stored && typeof stored === 'object') return normalizeOtaState(stored);
    }
    try {
      if (!filePath || !fs.existsSync(filePath)) return normalizeOtaState();
      return normalizeOtaState(JSON.parse(fs.readFileSync(filePath, 'utf8')));
    } catch (error) {
      if (error && error.code === 'DATABASE_CONTEXT_REQUIRED') throw error;
      if (error && error.code === 'DATABASE_NAMESPACE_NOT_LOADED') throw error;
      return normalizeOtaState();
    }
  }

  function write(raw) {
    const payload = normalizeOtaState(raw);
    if (durableState && durableState.writeState('ota_releases', payload)) return payload;
    if (!filePath) throw new Error('OTA_STORE_PATH_MISSING');
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temporary = filePath + '.' + process.pid + '.' + Date.now() + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temporary, filePath);
    return payload;
  }

  return { read, write };
}

module.exports = { DEFAULT_OTA_STATE, normalizeOtaState, createOtaReleaseStore };