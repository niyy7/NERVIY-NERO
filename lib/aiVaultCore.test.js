const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const AiVault = require('./aiVaultCore');
const Accounts = require('./accountsCore');
const authHandler = require('../api/auth');
const chatHandler = require('../api/chat');

function createTempDir(suffix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `nexus-vault-${suffix}-`));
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

test('AiVault encrypts secrets with AES-256-GCM, masks hints, and publishes world free-tier renewal metadata', () => {
  const tmpDir = createTempDir('crypto');
  const prevVault = process.env.NEXUS_AI_VAULT_FILE;
  const prevSecret = process.env.NEXUS_VAULT_SECRET;
  process.env.NEXUS_AI_VAULT_FILE = path.join(tmpDir, 'nexus-ai-vault.json');
  process.env.NEXUS_VAULT_SECRET = 'test-vault-cipher-secret-2026';

  try {
    const fakeKey = 'dummy-test-provider-key-xyz9876';
    const enc = AiVault.encryptSecret(fakeKey);
    assert.match(enc, /^enc:v1:/);
    assert.equal(enc.includes(fakeKey), false);
    assert.equal(AiVault.decryptSecret(enc), fakeKey);
    assert.equal(AiVault.maskKeyHint(fakeKey), '••••9876');

    const ids = AiVault.FREE_PROVIDER_CATALOG.map((p) => p.id);
    for (const reqId of ['openrouter', 'infinall', 'groq', 'cerebras', 'mistral', 'huggingface', 'nvidia', 'sambanova', 'cohere']) {
      assert.ok(ids.includes(reqId), `Missing free-tier provider ${reqId}`);
    }
    assert.equal(ids.includes('gemini'), false);

    assert.equal(AiVault.isSafeExternalUrl('https://app.infinall.ai').ok, true);
    assert.equal(AiVault.isSafeExternalUrl('http://127.0.0.1/v1').ok, false);
    assert.equal(AiVault.isSafeExternalUrl('http://169.254.169.254/latest/meta-data/').ok, false);
    assert.equal(AiVault.isSafeExternalUrl('http://192.168.1.10:3000/v1').ok, false);

    const vaultPath = process.env.NEXUS_AI_VAULT_FILE;
    AiVault.updateProviderPolicy('infinall', {
      customBaseUrl: 'https://bridge.infinall.ai/v1',
      urlBridgeOnly: true,
    }, vaultPath);
    const vBridge = AiVault.readVault(vaultPath);
    const infAccess = AiVault.checkProviderAccessForUser(vBridge, { id: 'usr_m', role: 'member' }, 'infinall');
    assert.equal(infAccess.allowed, true);

    const openrouter = AiVault.getProviderSpec('openrouter');
    assert.equal(openrouter.renewsMonthly, true);
    assert.equal(openrouter.accumulatesUnused, false);
    const nvidia = AiVault.getProviderSpec('nvidia');
    assert.equal(nvidia.renewsMonthly, false);
    assert.equal(nvidia.accumulatesUnused, true);
  } finally {
    if (prevVault === undefined) delete process.env.NEXUS_AI_VAULT_FILE;
    else process.env.NEXUS_AI_VAULT_FILE = prevVault;
    if (prevSecret === undefined) delete process.env.NEXUS_VAULT_SECRET;
    else process.env.NEXUS_VAULT_SECRET = prevSecret;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('AiVault enforces token quotas, monthly counter resets, expiration dates, Creator bypass, and Custom AI access', () => {
  const tmpDir = createTempDir('quotas');
  const prevVault = process.env.NEXUS_AI_VAULT_FILE;
  const prevSecret = process.env.NEXUS_VAULT_SECRET;
  const vaultPath = path.join(tmpDir, 'nexus-ai-vault.json');
  process.env.NEXUS_AI_VAULT_FILE = vaultPath;
  process.env.NEXUS_VAULT_SECRET = 'test-vault-quota-secret';

  try {
    const fakeKey = 'dummy-openrouter-test-token-4455';
    AiVault.setProviderSecret('openrouter', fakeKey, vaultPath);

    const creator = {
      id: 'usr_creator',
      username: 'cane_wyizard',
      email: Accounts.CREATOR_EMAIL,
      emailVerified: true,
      role: 'creator',
    };
    const member = {
      id: 'usr_member_1',
      username: 'member_quota',
      email: 'member_quota@example.com',
      emailVerified: true,
      role: 'member',
    };

    // Finite monthly quota of 500 tokens
    AiVault.updateProviderPolicy('openrouter', {
      enabled: true,
      userTokenInfinite: false,
      userTokenLimit: 500,
      expiresAt: null,
    }, vaultPath);

    let vault = AiVault.readVault(vaultPath);
    const janTs = Date.parse('2026-01-15T12:00:00Z');
    const febTs = Date.parse('2026-02-02T12:00:00Z');

    assert.equal(AiVault.checkProviderAccessForUser(vault, member, 'openrouter', janTs).allowed, true);
    AiVault.recordProviderUsage(vault, member.id, 'openrouter', 500, janTs);
    AiVault.writeVault(vault, vaultPath);

    vault = AiVault.readVault(vaultPath);
    const blockedQuota = AiVault.checkProviderAccessForUser(vault, member, 'openrouter', janTs);
    assert.equal(blockedQuota.allowed, false);
    assert.equal(blockedQuota.quotaExceeded, true);

    // Since openrouter renews monthly & does not accumulate unused quotas, February resets usage
    const febUsage = AiVault.getUserProviderUsage(vault, member.id, 'openrouter', febTs);
    assert.equal(febUsage.tokensUsed, 0);
    assert.equal(AiVault.checkProviderAccessForUser(vault, member, 'openrouter', febTs).allowed, true);

    // Expiration blocks member while Creator always bypasses expiration & token cap
    AiVault.updateProviderPolicy('openrouter', {
      expiresAt: janTs - 1000,
    }, vaultPath);
    vault = AiVault.readVault(vaultPath);
    const expiredMember = AiVault.checkProviderAccessForUser(vault, member, 'openrouter', janTs);
    assert.equal(expiredMember.allowed, false);
    assert.equal(expiredMember.expired, true);

    const creatorBypass = AiVault.checkProviderAccessForUser(vault, creator, 'openrouter', janTs);
    assert.equal(creatorBypass.allowed, true);

    // Custom AI quota + expiration
    const customAi = AiVault.saveCustomAi({
      name: 'Nexus Architect Alpha',
      mode: 'council',
      providerChain: ['openrouter', 'groq'],
      tokenInfinite: false,
      tokenLimit: 1200,
      expiresAt: febTs,
    }, vaultPath);
    vault = AiVault.readVault(vaultPath);

    assert.equal(AiVault.checkCustomAiAccessForUser(vault, member, customAi, janTs).allowed, true);
    AiVault.recordProviderUsage(vault, member.id, `custom:${customAi.id}`, 1200, janTs);
    const customQuotaBlocked = AiVault.checkCustomAiAccessForUser(vault, member, customAi, janTs);
    assert.equal(customQuotaBlocked.allowed, false);
    assert.equal(customQuotaBlocked.quotaExceeded, true);

    const customExpired = AiVault.checkCustomAiAccessForUser(vault, member, customAi, febTs + 1000);
    assert.equal(customExpired.allowed, false);
    assert.equal(customExpired.expired, true);

    assert.equal(AiVault.checkCustomAiAccessForUser(vault, creator, customAi, febTs + 1000).allowed, true);
  } finally {
    if (prevVault === undefined) delete process.env.NEXUS_AI_VAULT_FILE;
    else process.env.NEXUS_AI_VAULT_FILE = prevVault;
    if (prevSecret === undefined) delete process.env.NEXUS_VAULT_SECRET;
    else process.env.NEXUS_VAULT_SECRET = prevSecret;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP /api/chat?action=vault_status blocks members (403) and never leaks plaintext keys to Creator', async () => {
  const tmpDir = createTempDir('http');
  const prevVault = process.env.NEXUS_AI_VAULT_FILE;
  const prevAccts = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPin1 = process.env.NEXUS_CREATOR_PIN1;
  const prevPin2 = process.env.NEXUS_CREATOR_PIN2;
  const prevPwd = process.env.NEXUS_CREATOR_PASSWORD;
  const prevVaultSecret = process.env.NEXUS_VAULT_SECRET;
  process.env.NEXUS_AI_VAULT_FILE = path.join(tmpDir, 'nexus-ai-vault.json');
  process.env.NEXUS_ACCOUNTS_FILE = path.join(tmpDir, 'nexus-accounts.json');
  process.env.NEXUS_SESSION_SECRET = 'test-vault-http-secret';
  const creatorTestPassword = `ci-fixture-${Date.now()}-${process.pid}`;
  process.env.NEXUS_CREATOR_PASSWORD = creatorTestPassword;
  process.env.NEXUS_CREATOR_PIN1 = '731846';
  process.env.NEXUS_CREATOR_PIN2 = '294175';
  process.env.NEXUS_VAULT_SECRET = 'test-vault-http-cipher';

  try {
    const fakeSecret = 'dummy-secret-for-http-vault-check-9911';

    // Register normal member
    const memberReg = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'vault_member', email: 'vault_member@example.com', password: 'Password123' },
    }, memberReg);
    const memberCookie = memberReg.cookieHeader();

    const memberVaultRes = createMockRes();
    await chatHandler({
      method: 'GET',
      url: '/api/chat?action=vault_status',
      headers: { host: 'localhost:3000', cookie: memberCookie },
    }, memberVaultRes);
    assert.equal(memberVaultRes.statusCode, 403);

    // Login Creator
    const creatorLogin = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: 'cane_wyizard', password: creatorTestPassword, phoneCode1: process.env.NEXUS_CREATOR_PIN1, phoneCode2: process.env.NEXUS_CREATOR_PIN2 },
    }, creatorLogin);
    assert.equal(creatorLogin.statusCode, 200);
    const creatorCookie = creatorLogin.cookieHeader();

    // Save secret via Creator HTTP endpoint
    const saveRes = createMockRes();
    await chatHandler({
      method: 'POST',
      url: '/api/chat?action=vault_save_key',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: { action: 'vault_save_key', providerId: 'groq', apiKey: fakeSecret },
    }, saveRes);
    assert.equal(saveRes.statusCode, 200);

    // Inspect vault_status response — configured true, maskedHint present, plaintext NEVER leaked
    const creatorVaultRes = createMockRes();
    await chatHandler({
      method: 'GET',
      url: '/api/chat?action=vault_status',
      headers: { host: 'localhost:3000', cookie: creatorCookie },
    }, creatorVaultRes);
    assert.equal(creatorVaultRes.statusCode, 200);
    const summary = creatorVaultRes.json();
    const groqSummary = summary.providers.find((p) => p.id === 'groq');
    assert.equal(groqSummary.configured, true);
    assert.equal(groqSummary.maskedHint, '••••9911');
    assert.equal(JSON.stringify(summary).includes(fakeSecret), false);

    // Check public/member ai_quotas response also never contains raw secrets
    const quotasRes = createMockRes();
    await chatHandler({
      method: 'GET',
      url: '/api/chat?action=ai_quotas',
      headers: { host: 'localhost:3000', cookie: memberCookie },
    }, quotasRes);
    assert.equal(quotasRes.statusCode, 200);
    assert.equal(JSON.stringify(quotasRes.json()).includes(fakeSecret), false);
  } finally {
    if (prevVault === undefined) delete process.env.NEXUS_AI_VAULT_FILE;
    else process.env.NEXUS_AI_VAULT_FILE = prevVault;
    if (prevAccts === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevAccts;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPin1 === undefined) delete process.env.NEXUS_CREATOR_PIN1; else process.env.NEXUS_CREATOR_PIN1 = prevPin1;
    if (prevPin2 === undefined) delete process.env.NEXUS_CREATOR_PIN2; else process.env.NEXUS_CREATOR_PIN2 = prevPin2;
    if (prevPwd === undefined) delete process.env.NEXUS_CREATOR_PASSWORD; else process.env.NEXUS_CREATOR_PASSWORD = prevPwd;
    if (prevVaultSecret === undefined) delete process.env.NEXUS_VAULT_SECRET;
    else process.env.NEXUS_VAULT_SECRET = prevVaultSecret;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('AiVault enforces globalMonthlyLimit across members and computes live Creator burn-rate alert', () => {
  const tmpDir = createTempDir('global-quota');
  const prevVault = process.env.NEXUS_AI_VAULT_FILE;
  const prevSecret = process.env.NEXUS_VAULT_SECRET;
  const vaultPath = path.join(tmpDir, 'nexus-ai-vault.json');
  process.env.NEXUS_AI_VAULT_FILE = vaultPath;
  process.env.NEXUS_VAULT_SECRET = 'test-global-quota-secret';

  try {
    AiVault.setProviderSecret('openrouter', 'dummy-openrouter-global-cap-7788', vaultPath);
    AiVault.updateProviderPolicy('openrouter', {
      enabled: true,
      userTokenInfinite: true,
      globalMonthlyInfinite: false,
      globalMonthlyLimit: 1000,
    }, vaultPath);

    const m1 = { id: 'usr_g1', role: 'member' };
    const m2 = { id: 'usr_g2', role: 'member' };
    const now = Date.parse('2026-04-05T12:00:00Z');
    const vault = AiVault.readVault(vaultPath);

    AiVault.recordProviderUsage(vault, m1.id, 'openrouter', 850, now);
    AiVault.writeVault(vault, vaultPath);

    const reloaded = AiVault.readVault(vaultPath);
    const alertWarn = AiVault.getLiveCreatorQuotaAlert(reloaded, now);
    assert.ok(alertWarn.severity === 'warning' || alertWarn.severity === 'critical');
    assert.equal(alertWarn.activeUsersCount, 1);

    AiVault.recordProviderUsage(reloaded, m2.id, 'openrouter', 200, now);
    AiVault.writeVault(reloaded, vaultPath);

    const capped = AiVault.readVault(vaultPath);
    const blocked = AiVault.checkProviderAccessForUser(capped, m2, 'openrouter', now);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.globalQuotaExceeded, true);
  } finally {
    if (prevVault === undefined) delete process.env.NEXUS_AI_VAULT_FILE;
    else process.env.NEXUS_AI_VAULT_FILE = prevVault;
    if (prevSecret === undefined) delete process.env.NEXUS_VAULT_SECRET;
    else process.env.NEXUS_VAULT_SECRET = prevSecret;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
