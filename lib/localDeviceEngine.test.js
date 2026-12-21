const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('./localDeviceEngine.js');

const GB = 1024 * 1024 * 1024;

test('MAX_QUOTA_GB equals 28 GB exactly', () => {
  assert.equal(Engine.MAX_QUOTA_GB, 28);
  assert.equal(Engine.MAX_QUOTA_BYTES, 28 * GB);
});

test('computeDynamicQuota caps at 28 GB even when device has 256 GB free', () => {
  const q = Engine.computeDynamicQuota({
    usedBytes: 2 * GB,
    deviceTotalBytes: 256 * GB,
    deviceFreeBytes: 200 * GB,
    breakdown: {
      projectsBytes: 1 * GB,
      cache3dBytes: 512 * 1024 * 1024,
      aiCacheBytes: 256 * 1024 * 1024,
      mediaBytes: 256 * 1024 * 1024,
    },
    source: 'unit-test',
  });
  assert.equal(q.ok, true);
  assert.equal(q.maxCapBytes, 28 * GB);
  assert.equal(q.effectiveCapBytes, 28 * GB);
  assert.equal(q.effectiveCapGb, 28);
  assert.equal(q.remainingBytes, 26 * GB);
  assert.ok(q.usagePercent > 7 && q.usagePercent < 8);
});

test('computeDynamicQuota shrinks dynamic ceiling when device free space is below 28 GB', () => {
  const q = Engine.computeDynamicQuota({
    usedBytes: 1 * GB,
    deviceTotalBytes: 32 * GB,
    deviceFreeBytes: 5 * GB,
    source: 'unit-test-tight',
  });
  // available = 1 + 5 - 0.5 headroom = 5.5 GB
  assert.equal(q.maxCapGb, 28);
  assert.equal(q.effectiveCapGb, 5.5);
  assert.ok(q.effectiveCapBytes < Engine.MAX_QUOTA_BYTES);
  assert.equal(q.remainingBytes, 4.5 * GB);
});

test('handleOfflineLocalApi handles ping, auth login, and 28 GB storage_quota locally', async () => {
  const pingRes = await Engine.handleOfflineLocalApi('/api/ping');
  assert.equal(pingRes.status, 200);
  const pingJson = await pingRes.json();
  assert.equal(pingJson.ok, true);
  assert.equal(pingJson.mode, 'on-device-local');

  const loginRes = await Engine.handleOfflineLocalApi('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ identifier: 'fellipealvesdossantosreidelas@gmail.com' }),
  });
  assert.equal(loginRes.status, 200);
  const loginJson = await loginRes.json();
  assert.equal(loginJson.ok, true);
  assert.equal(loginJson.user.isCreator, true);
  assert.equal(loginJson.user.username, 'kyne_wyizard');

  const quotaRes = await Engine.handleOfflineLocalApi('/api/system?action=storage_quota');
  assert.equal(quotaRes.status, 200);
  const quotaJson = await quotaRes.json();
  assert.equal(quotaJson.maxCapGb, 28);
  assert.equal(quotaJson.ok, true);

  const chatRes = await Engine.handleOfflineLocalApi('/api/chat', {
    method: 'POST',
    body: JSON.stringify({ message: 'Testar motor local no aparelho' }),
  });
  assert.equal(chatRes.status, 200);
  const chatJson = await chatRes.json();
  assert.equal(chatJson.ok, true);
  assert.equal(chatJson.provider, 'android-local');

  // New third-party user creates account locally on their own phone without hitting Creator phone
  const userSignup = await Engine.handleOfflineLocalApi('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'register', identifier: 'joao.silva@gmail.com', displayName: 'João Silva' }),
  });
  assert.equal(userSignup.status, 200);
  const userJson = await userSignup.json();
  assert.equal(userJson.ok, true);
  assert.equal(userJson.isolatedOwnDevice, true);
  assert.equal(userJson.user.isCreator, false);
  assert.equal(userJson.user.role, 'member');
  assert.equal(userJson.user.accessStatus, 'approved');
  assert.equal(userJson.user.localOfflineAccount, true);
});
