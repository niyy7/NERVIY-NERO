const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createOtaReleaseStore } = require('./otaReleaseCore');

test('OTA store normalizes invalid channels and bounded public metadata', () => {
  const store = createOtaReleaseStore({ filePath: '' });
  const normalized = require('./otaReleaseCore').normalizeOtaState({
    active: true, buildVersion: ' 2.0.3 ', channel: 'invalid', message: 'x'.repeat(300), timestamp: -2,
  });
  assert.equal(normalized.active, true);
  assert.equal(normalized.buildVersion, '2.0.3');
  assert.equal(normalized.channel, 'all');
  assert.equal(normalized.message.length, 260);
  assert.equal(normalized.timestamp, 0);
  assert.equal(store.read().active, false);
});

test('OTA store uses the durable namespace as the source of truth', () => {
  let value = { active: false, buildVersion: '2.0.2' };
  const durableState = {
    readState: (namespace) => { assert.equal(namespace, 'ota_releases'); return value; },
    writeState: (namespace, next) => { assert.equal(namespace, 'ota_releases'); value = next; return true; },
  };
  const store = createOtaReleaseStore({ durableState, filePath: '/unused/ota.json' });
  const written = store.write({ active: true, buildVersion: '2.0.3', channel: 'pwa', timestamp: 100 });
  assert.equal(written.active, true);
  assert.equal(store.read().buildVersion, '2.0.3');
  assert.equal(store.read().channel, 'pwa');
});

test('OTA store falls back to an atomic local file when durable storage is not active', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nerviy-ota-'));
  const filePath = path.join(dir, 'ota.json');
  try {
    const durableState = { readState: () => null, writeState: () => false };
    const store = createOtaReleaseStore({ durableState, filePath });
    store.write({ active: true, buildVersion: '2.0.2', channel: 'apk', timestamp: 999 });
    const restored = store.read();
    assert.equal(restored.active, true);
    assert.equal(restored.channel, 'apk');
    assert.equal(restored.timestamp, 999);
    assert.equal(fs.existsSync(filePath), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});