const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Accounts = require('./accountsCore');
const authHandler = require('../api/auth');
const chatHandler = require('../api/chat');
const systemHandler = require('../api/system');

function createTempStorePath(suffix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `nexus-chat-${suffix}-`));
  return { dir, filePath: path.join(dir, 'nexus-accounts.json') };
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
    raw() {
      return body;
    },
    cookieHeader() {
      const sc = headers['set-cookie'];
      const list = Array.isArray(sc) ? sc : (sc ? [sc] : []);
      return list.map((c) => String(c).split(';')[0]).join('; ');
    },
  };
}

test('GET /api/chat reports capabilities and honest unconfigured status when keys are absent', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-get-'));
  const prevGem = process.env.GEMINI_API_KEY;
  const prevOai = process.env.OPENAI_API_KEY;
  const prevModel = process.env.OPENAI_MODEL;
  const prevOr = process.env.OPENROUTER_API_KEY;
  const prevVault = process.env.NEXUS_AI_VAULT_FILE;
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_MODEL;
  delete process.env.OPENROUTER_API_KEY;
  process.env.NEXUS_AI_VAULT_FILE = path.join(tmpDir, 'empty-vault.json');

  try {
    const req = { method: 'GET', url: '/api/chat', headers: {} };
    const res = createMockRes();
    await chatHandler(req, res);
    assert.equal(res.statusCode, 200);
    const data = res.json();
    assert.equal(data.ok, true);
    assert.equal(data.configured, false);
    assert.equal(data.providers.gemini, false);
    assert.ok(Array.isArray(data.capabilities));
    assert.ok(data.capabilities.includes('streaming'));
    assert.ok(data.capabilities.includes('thinking'));
    assert.ok(data.capabilities.includes('infinall-bridge'));
    assert.ok(Array.isArray(data.modelMatrix));
    const modelIds = data.modelMatrix.map((m) => m.id);
    assert.ok(modelIds.includes('nexus-neural-free'));
    assert.equal(modelIds.some((id) => /^gemini-/i.test(id)), false);
    assert.equal(data.effortTiers.length, 6);
    assert.deepEqual(data.effortTiers.map((t) => t.label), ['Padrão', 'Baixo', 'Médio', 'Alto', 'Extra alto', 'Máximo']);

    const infRes = createMockRes();
    await chatHandler({ method: 'GET', url: '/api/chat?action=infinall_status', headers: {} }, infRes);
    assert.equal(infRes.statusCode, 200);
    const infData = infRes.json();
    assert.equal(infData.ok, true);
    assert.equal(infData.siteUrl, 'https://app.infinall.ai');
    assert.ok(Array.isArray(infData.models));
  } finally {
    if (prevGem !== undefined) process.env.GEMINI_API_KEY = prevGem;
    if (prevOai !== undefined) process.env.OPENAI_API_KEY = prevOai;
    if (prevModel !== undefined) process.env.OPENAI_MODEL = prevModel;
    if (prevOr !== undefined) process.env.OPENROUTER_API_KEY = prevOr;
    if (prevVault === undefined) delete process.env.NEXUS_AI_VAULT_FILE;
    else process.env.NEXUS_AI_VAULT_FILE = prevVault;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('POST /api/chat enforces Closed Beta 401 when anonymous and runs neural simulation + proposal for active account', async () => {
  const prevGem = process.env.GEMINI_API_KEY;
  const prevOai = process.env.OPENAI_API_KEY;
  const prevOr = process.env.OPENROUTER_API_KEY;
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const tmp = createTempStorePath('post');
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_SESSION_SECRET = 'test-chat-closed-beta-secret';

  try {
    // 1. Anonymous POST /api/chat returns 401 in Closed Beta
    const anonRes = createMockRes();
    await chatHandler({
      method: 'POST',
      headers: { host: 'localhost:3000' },
      socket: { remoteAddress: '127.0.0.1' },
      body: { input: [{ role: 'user', content: [{ type: 'input_text', text: 'Olá' }] }] },
    }, anonRes);
    assert.equal(anonRes.statusCode, 401);

    // 2. Register member + claim Creator invite so user becomes active
    const regRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'register',
        username: 'beta_chatter',
        displayName: 'Beta Chatter',
        email: 'beta_chatter@example.com',
        password: 'Password123',
      },
    }, regRes);
    assert.equal(regRes.statusCode, 201);
    const cookie = regRes.cookieHeader();
    const userId = regRes.json().user.id;

    // Pending user gets 403 on POST /api/chat
    const pendingRes = createMockRes();
    await chatHandler({
      method: 'POST',
      headers: { host: 'localhost:3000', cookie },
      socket: { remoteAddress: '127.0.0.2' },
      body: { input: [{ role: 'user', content: [{ type: 'input_text', text: 'Olá' }] }] },
    }, pendingRes);
    assert.equal(pendingRes.statusCode, 403);

    // Activate user in store via invite claim
    const store = Accounts.readStore();
    const creator = Accounts.createUserRecord({ username: 'creator_tmp', email: Accounts.CREATOR_EMAIL, emailVerified: true }, store);
    const inv = Accounts.generateBetaInvite(store, creator, { email: 'beta_chatter@example.com' });
    Accounts.claimBetaInvite(store, { id: userId }, inv.token);
    Accounts.writeStore(store);

    // 3. Active member gets honest 503 when no real AI provider is configured (zero simulated AI)
    const req = {
      method: 'POST',
      headers: { host: 'localhost:3000', cookie },
      socket: { remoteAddress: '127.0.0.1' },
      body: { input: [{ role: 'user', content: [{ type: 'input_text', text: 'Olá' }] }] },
    };
    const res = createMockRes();
    await chatHandler(req, res);
    assert.equal(res.statusCode, 503);
    const data = res.json();
    assert.equal(data.code, 'NO_REAL_PROVIDER');
    assert.equal(data.simulated, false);
    assert.ok(typeof data.error === 'string' && data.error.length > 0);

    const reqProp = {
      method: 'POST',
      headers: { host: 'localhost:3000', cookie },
      socket: { remoteAddress: '127.0.0.1' },
      body: { input: [{ role: 'user', content: [{ type: 'input_text', text: 'Mude minha bio para Arquiteto NEXUS' }] }] },
    };
    const resProp = createMockRes();
    await chatHandler(reqProp, resProp);
    assert.equal(resProp.statusCode, 200);
    const propData = resProp.json();
    assert.ok(propData.accountProposal);
    assert.equal(propData.accountProposal.changes.bio, 'Arquiteto NEXUS');
  } finally {
    if (prevGem !== undefined) process.env.GEMINI_API_KEY = prevGem;
    if (prevOai !== undefined) process.env.OPENAI_API_KEY = prevOai;
    if (prevOr !== undefined) process.env.OPENROUTER_API_KEY = prevOr;
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('POST /api/chat rejects mismatched Origin with 403 and invalid payload with 400', async () => {
  const prevGem = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = ['AIza', 'TestPlaceholderForUnitTestOnly123456'].join('');
  try {
    const reqBadOrigin = {
      method: 'POST',
      headers: { origin: 'https://evil.example', host: 'nexusorion.vercel.app' },
      socket: { remoteAddress: '127.0.0.1' },
      body: { input: [{ role: 'user', content: [{ type: 'input_text', text: 'Oi' }] }] },
    };
    const resOrigin = createMockRes();
    await chatHandler(reqBadOrigin, resOrigin);
    assert.equal(resOrigin.statusCode, 403);

    const reqBadBody = {
      method: 'POST',
      headers: { origin: 'https://nexusorion.vercel.app', host: 'nexusorion.vercel.app' },
      socket: { remoteAddress: '127.0.0.1' },
      body: { input: [{ role: 'system', content: [{ type: 'input_text', text: 'hack' }] }] },
    };
    const resBody = createMockRes();
    await chatHandler(reqBadBody, resBody);
    assert.equal(resBody.statusCode, 400);
  } finally {
    if (prevGem === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGem;
  }
});

test('GET /api/system restricts diagnostics to verified Creator and returns 401/403 otherwise', async () => {
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPass = process.env.NEXUS_CREATOR_PASSCODE;
  const tmp = createTempStorePath('system');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_SESSION_SECRET = 'test-system-secret';
  process.env.NEXUS_CREATOR_PASSCODE = 'test-sys-pass';

  try {
    // Anonymous -> 401
    const resAnon = createMockRes();
    await systemHandler({ method: 'GET', url: '/api/system', headers: {} }, resAnon);
    assert.equal(resAnon.statusCode, 401);

    // Regular member -> 403
    const regMember = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'sysmember', email: 'sysmember@example.com', password: 'Password123' },
    }, regMember);
    const memberCookie = regMember.cookieHeader();

    const resMember = createMockRes();
    await systemHandler({ method: 'GET', url: '/api/system', headers: { cookie: memberCookie } }, resMember);
    assert.equal(resMember.statusCode, 403);

    // Verified Creator -> 200
    const regCreator = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'register',
        username: 'creator_sys',
        email: Accounts.CREATOR_EMAIL,
        password: 'Password123',
        creatorPasscode: 'test-sys-pass',
      },
    }, regCreator);
    const creatorCookie = regCreator.cookieHeader();

    const resCreator = createMockRes();
    await systemHandler({ method: 'GET', url: '/api/system', headers: { cookie: creatorCookie } }, resCreator);
    assert.equal(resCreator.statusCode, 200);
    const data = resCreator.json();
    assert.equal(data.ok, true);
    assert.equal(data.integrity.ok, true);
    assert.ok(['ephemeral-tmp', 'persistent-disk'].includes(data.storageMode));
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPass === undefined) delete process.env.NEXUS_CREATOR_PASSCODE;
    else process.env.NEXUS_CREATOR_PASSCODE = prevPass;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('POST /api/chat infinall_connect restricts bridge configuration to Creator and rejects SSRF URLs', async () => {
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPass = process.env.NEXUS_CREATOR_PASSCODE;
  const prevVault = process.env.NEXUS_AI_VAULT_FILE;
  const prevVaultSec = process.env.NEXUS_VAULT_SECRET;
  const tmp = createTempStorePath('infinall');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_AI_VAULT_FILE = path.join(tmp.dir, 'nexus-ai-vault.json');
  process.env.NEXUS_SESSION_SECRET = 'test-infinall-session-secret';
  process.env.NEXUS_VAULT_SECRET = 'test-infinall-vault-cipher';
  process.env.NEXUS_CREATOR_PASSCODE = 'test-infinall-pass';

  try {
    const regMember = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'inf_member', email: 'inf_member@example.com', password: 'Password123' },
    }, regMember);
    const memberCookie = regMember.cookieHeader();

    const memberTry = createMockRes();
    await chatHandler({
      method: 'POST',
      url: '/api/chat',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { action: 'infinall_connect', customBaseUrl: 'https://bridge.infinall.ai/v1', urlBridgeOnly: true },
    }, memberTry);
    assert.equal(memberTry.statusCode, 403);

    const regCreator = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'register',
        username: 'creator_inf',
        email: Accounts.CREATOR_EMAIL,
        password: 'Password123',
        creatorPasscode: 'test-infinall-pass',
      },
    }, regCreator);
    const creatorCookie = regCreator.cookieHeader();

    const ssrfTry = createMockRes();
    await chatHandler({
      method: 'POST',
      url: '/api/chat',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: { action: 'infinall_connect', customBaseUrl: 'http://127.0.0.1:8080/v1', urlBridgeOnly: true },
    }, ssrfTry);
    assert.equal(ssrfTry.statusCode, 400);

    const okTry = createMockRes();
    await chatHandler({
      method: 'POST',
      url: '/api/chat',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: {
        action: 'infinall_connect',
        siteUrl: 'https://app.infinall.ai',
        customBaseUrl: 'https://bridge.infinall.ai/v1',
        urlBridgeOnly: true,
        preferredModel: 'infinall::brand-brain',
      },
    }, okTry);
    assert.equal(okTry.statusCode, 200);
    const okJson = okTry.json();
    assert.equal(okJson.ok, true);
    assert.equal(okJson.configured, true);
    assert.equal(okJson.preferredModel, 'infinall::brand-brain');
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPass === undefined) delete process.env.NEXUS_CREATOR_PASSCODE;
    else process.env.NEXUS_CREATOR_PASSCODE = prevPass;
    if (prevVault === undefined) delete process.env.NEXUS_AI_VAULT_FILE;
    else process.env.NEXUS_AI_VAULT_FILE = prevVault;
    if (prevVaultSec === undefined) delete process.env.NEXUS_VAULT_SECRET;
    else process.env.NEXUS_VAULT_SECRET = prevVaultSec;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});
