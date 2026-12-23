const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const FeatureSchedule = require('./featureScheduleCore');
const Accounts = require('./accountsCore');
const authHandler = require('../api/auth');
const accountsHandler = require('../api/accounts');

function createTempDir(suffix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `nexus-sched-${suffix}-`));
}

function createMockRes() {
  const headers = {};
  let body = '';
  return {
    statusCode: 200,
    headers,
    getHeader(k) {
      return headers[String(k).toLowerCase()];
    },
    setHeader(k, v) {
      headers[String(k).toLowerCase()] = v;
    },
    write(chunk) {
      body += chunk;
    },
    end(chunk) {
      if (chunk) body += chunk;
    },
    json() {
      return JSON.parse(body || '{}');
    },
    cookieHeader() {
      const sc = headers['set-cookie'];
      const list = Array.isArray(sc) ? sc : (sc ? [sc] : []);
      return list.map((c) => String(c).split(';')[0]).join('; ');
    },
  };
}

test('FeatureSchedule blocks in_dev and future countdown for members while allowing Creator bypass and auto-unlock', () => {
  const tmpDir = createTempDir('unit');
  const schedPath = path.join(tmpDir, 'nexus-feature-schedule.json');

  try {
    const creator = {
      id: 'usr_creator',
      username: 'cane_wyizard',
      email: Accounts.CREATOR_EMAIL,
      emailVerified: true,
      role: 'creator',
    };
    const member = {
      id: 'usr_member',
      username: 'sched_member',
      email: 'sched_member@example.com',
      emailVerified: true,
      role: 'member',
    };

    const now = 1_765_000_000_000;
    const sevenDaysLater = now + 7 * 86_400_000;

    const store = FeatureSchedule.updateScheduleItems([
      { id: 'feature:blender-studio', state: 'in_dev', note: 'Ajustes 8K pelo Criador' },
      { id: 'feature:mine-pc', state: 'countdown', releaseAt: sevenDaysLater, note: 'Liberação em 7 dias' },
    ], schedPath);

    // in_dev blocks members and lets Creator bypass
    const memDev = FeatureSchedule.evaluateScheduleAccess('feature:blender-studio', member, store, now);
    assert.equal(memDev.allowed, false);
    assert.equal(memDev.state, 'in_dev');

    const creDev = FeatureSchedule.evaluateScheduleAccess('feature:blender-studio', creator, store, now);
    assert.equal(creDev.allowed, true);
    assert.equal(creDev.creatorBypass, true);

    // countdown blocks members before releaseAt and bypasses for Creator
    const memPre = FeatureSchedule.evaluateScheduleAccess('feature:mine-pc', member, store, now + 1000);
    assert.equal(memPre.allowed, false);
    assert.equal(memPre.state, 'countdown');
    assert.ok(memPre.remainingMs > 0);

    const crePre = FeatureSchedule.evaluateScheduleAccess('feature:mine-pc', creator, store, now + 1000);
    assert.equal(crePre.allowed, true);
    assert.equal(crePre.creatorBypass, true);

    // Once countdown finishes, it automatically unlocks with justUnlocked flag
    const memPost = FeatureSchedule.evaluateScheduleAccess('feature:mine-pc', member, store, sevenDaysLater + 100);
    assert.equal(memPost.allowed, true);
    assert.equal(memPost.state, 'unlocked');
    assert.equal(memPost.justUnlocked, true);
    assert.equal(memPost.remainingMs, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP /api/accounts?action=save_feature_schedule enforces 403 for non-creators and persists for Creator', async () => {
  const tmpDir = createTempDir('http');
  const prevSched = process.env.NEXUS_FEATURE_SCHEDULE_FILE;
  const prevAccts = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPin1 = process.env.NEXUS_CREATOR_PIN1;
  const prevPin2 = process.env.NEXUS_CREATOR_PIN2;
  const prevPwd = process.env.NEXUS_CREATOR_PASSWORD;
  process.env.NEXUS_FEATURE_SCHEDULE_FILE = path.join(tmpDir, 'nexus-feature-schedule.json');
  process.env.NEXUS_ACCOUNTS_FILE = path.join(tmpDir, 'nexus-accounts.json');
  process.env.NEXUS_SESSION_SECRET = 'test-sched-http-secret';
  const creatorTestPassword = `ci-fixture-${Date.now()}-${process.pid}`;
  process.env.NEXUS_CREATOR_PASSWORD = creatorTestPassword;
  process.env.NEXUS_CREATOR_PIN1 = '731846';
  process.env.NEXUS_CREATOR_PIN2 = '294175';

  try {
    const memberReg = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'sched_user', email: 'sched_user@example.com', password: 'Password123' },
    }, memberReg);
    const memberCookie = memberReg.cookieHeader();

    const memberSave = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=save_feature_schedule',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { id: 'feature:klyra', state: 'in_dev' },
    }, memberSave);
    assert.equal(memberSave.statusCode, 403);

    const creatorLogin = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: 'cane_wyizard', password: creatorTestPassword, phoneCode1: process.env.NEXUS_CREATOR_PIN1, phoneCode2: process.env.NEXUS_CREATOR_PIN2 },
    }, creatorLogin);
    const creatorCookie = creatorLogin.cookieHeader();

    const creatorSave = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=save_feature_schedule',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: {
        items: [
          { id: 'feature:klyra', state: 'countdown', offsetDays: 7, note: 'Abertura global em 7 dias' },
        ],
      },
    }, creatorSave);
    assert.equal(creatorSave.statusCode, 200);
    const payload = creatorSave.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.items['feature:klyra'].state, 'countdown');
    assert.ok(payload.items['feature:klyra'].releaseAt > Date.now());
  } finally {
    if (prevSched === undefined) delete process.env.NEXUS_FEATURE_SCHEDULE_FILE;
    else process.env.NEXUS_FEATURE_SCHEDULE_FILE = prevSched;
    if (prevAccts === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevAccts;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPin1 === undefined) delete process.env.NEXUS_CREATOR_PIN1; else process.env.NEXUS_CREATOR_PIN1 = prevPin1;
    if (prevPin2 === undefined) delete process.env.NEXUS_CREATOR_PIN2; else process.env.NEXUS_CREATOR_PIN2 = prevPin2;
    if (prevPwd === undefined) delete process.env.NEXUS_CREATOR_PASSWORD; else process.env.NEXUS_CREATOR_PASSWORD = prevPwd;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
