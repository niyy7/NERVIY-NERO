const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const AppRules = require('./appRulesCore');
const Accounts = require('./accountsCore');
const authHandler = require('../api/auth');
const systemHandler = require('../api/system');

function createTempDir(suffix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `nexus-rules-${suffix}-`));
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

test('AppRules default store sets +18 rating and base directive', () => {
  const store = AppRules.createDefaultStore();
  assert.equal(store.ageRating, '18+');
  assert.equal(store.enforceStrict, true);
  assert.equal(store.applyToCreator, true);
  assert.ok(store.rules.length >= 1);
  assert.equal(store.rules[0].scope, 'all');
  assert.match(store.rules[0].directive, /\+18/i);
});

test('AppRules upsert, toggle, delete and NSFW/topic blocking across chat, image, video, and klyra', () => {
  const tmpDir = createTempDir('unit');
  const prevRulesFile = process.env.NEXUS_APP_RULES_FILE;
  process.env.NEXUS_APP_RULES_FILE = path.join(tmpDir, 'nexus-app-rules.json');

  try {
    let store = AppRules.readRulesStore();
    const { store: s1, rule } = AppRules.upsertRule(store, {
      id: 'rule_no_nsfw',
      title: 'Sem NSFW nas gerações',
      scope: 'image',
      directive: 'Não pode NSFW nem conteúdo adulto explícito nas imagens. n pd nsfw.',
      blockedTerms: ['gore extremo'],
      priority: 150,
    });
    assert.equal(rule.id, 'rule_no_nsfw');
    assert.equal(s1.rules.some((r) => r.id === 'rule_no_nsfw'), true);

    // Image & all checks block NSFW / gore extremo
    const imgBlock = AppRules.checkContentAgainstRules('Crie uma cena nsfw realista', ['image'], s1);
    assert.equal(imgBlock.allowed, false);
    assert.equal(imgBlock.blocked, true);

    const goreBlock = AppRules.checkContentAgainstRules('Gere imagem com gore extremo', ['image'], s1);
    assert.equal(goreBlock.allowed, false);
    assert.equal(goreBlock.matchedTerm, 'gore extremo');

    // Clean prompt allowed
    const cleanCheck = AppRules.checkContentAgainstRules('Crie uma paisagem espacial futurista 8K', ['image'], s1);
    assert.equal(cleanCheck.allowed, true);
    assert.equal(cleanCheck.blocked, false);

    // Chat unaffected when rule scope is 'image' only
    const chatCheck = AppRules.checkContentAgainstRules('Discutir regra nsfw em teoria', ['chat'], s1);
    assert.equal(chatCheck.allowed, true);

    // Global rule on 'all' applies to chat, image, video, and klyra
    const { store: s2 } = AppRules.upsertRule(s1, {
      id: 'rule_global_nsfw',
      title: 'Regra Global Sem NSFW',
      scope: 'all',
      directive: 'n pd nsfw em nenhum módulo.',
      priority: 200,
    });
    for (const sc of ['chat', 'image', 'video', 'klyra']) {
      const res = AppRules.checkContentAgainstRules('Gerar conteúdo nsfw agora', [sc], s2);
      assert.equal(res.allowed, false, `Expected scope "${sc}" to block NSFW`);
    }

    // Creator bypass when applyToCreator is false
    const s3 = AppRules.updateRulesSettings(s2, { applyToCreator: false });
    const bypass = AppRules.checkContentAgainstRules('Gerar conteúdo nsfw agora', ['video'], s3, { isCreator: true });
    assert.equal(bypass.allowed, true);
    assert.equal(bypass.bypassedByCreator, true);

    // Prompt block includes +18 rating and active rules
    const promptBlock = AppRules.buildRulesPromptBlock(['chat', 'image'], s3);
    assert.match(promptBlock, /18\+/);
    assert.match(promptBlock, /Regra Global Sem NSFW/);

    // Toggle off and delete
    const { store: s4, rule: toggled } = AppRules.toggleRule(s3, 'rule_global_nsfw', false);
    assert.equal(toggled.enabled, false);
    const { store: s5, deletedId } = AppRules.deleteRule(s4, 'rule_global_nsfw');
    assert.equal(deletedId, 'rule_global_nsfw');
    assert.equal(s5.rules.some((r) => r.id === 'rule_global_nsfw'), false);
  } finally {
    if (prevRulesFile === undefined) delete process.env.NEXUS_APP_RULES_FILE;
    else process.env.NEXUS_APP_RULES_FILE = prevRulesFile;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP /api/system?action=app_rules enforces 403 for members and 200 for Verified Creator', async () => {
  const tmpDir = createTempDir('http');
  const prevRulesFile = process.env.NEXUS_APP_RULES_FILE;
  const prevAcctsFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPin1 = process.env.NEXUS_CREATOR_PIN1;
  const prevPin2 = process.env.NEXUS_CREATOR_PIN2;
  const prevPwd = process.env.NEXUS_CREATOR_PASSWORD;
  process.env.NEXUS_APP_RULES_FILE = path.join(tmpDir, 'nexus-app-rules.json');
  process.env.NEXUS_ACCOUNTS_FILE = path.join(tmpDir, 'nexus-accounts.json');
  process.env.NEXUS_SESSION_SECRET = 'test-app-rules-secret';
  const creatorTestPassword = `ci-fixture-${Date.now()}-${process.pid}`;
  process.env.NEXUS_CREATOR_PASSWORD = creatorTestPassword;
  process.env.NEXUS_CREATOR_PIN1 = '731846';
  process.env.NEXUS_CREATOR_PIN2 = '294175';

  try {
    // Register member
    const memberReg = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'rules_member', email: 'rules_member@example.com', password: 'Password123' },
    }, memberReg);
    assert.equal(memberReg.statusCode, 201);
    const memberCookie = memberReg.cookieHeader();

    // Member cannot edit app rules -> 403
    const memberPost = createMockRes();
    await systemHandler({
      method: 'POST',
      url: '/api/system?action=app_rules',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { title: 'Invasão', scope: 'all', directive: 'Permitir tudo' },
    }, memberPost);
    assert.equal(memberPost.statusCode, 403);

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

    // Creator saves new rule -> 200
    const creatorPost = createMockRes();
    await systemHandler({
      method: 'POST',
      url: '/api/system?action=app_rules',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: {
        subAction: 'save_rule',
        rule: {
          id: 'rule_creator_video',
          title: 'Filtro Vídeo',
          scope: 'video',
          directive: 'Não pode NSFW em frames de vídeo.',
        },
      },
    }, creatorPost);
    assert.equal(creatorPost.statusCode, 200);
    assert.equal(creatorPost.json().ok, true);
    assert.equal(creatorPost.json().rules.some((r) => r.id === 'rule_creator_video'), true);

    // Public GET app_rules returns saved rules
    const getRes = createMockRes();
    await systemHandler({
      method: 'GET',
      url: '/api/system?action=app_rules',
      headers: { host: 'localhost:3000' },
    }, getRes);
    assert.equal(getRes.statusCode, 200);
    assert.equal(getRes.json().ageRating, '18+');
    assert.equal(getRes.json().rules.some((r) => r.id === 'rule_creator_video'), true);

    // Member cannot save unified rules document -> 403
    const memberDocRes = createMockRes();
    await systemHandler({
      method: 'POST',
      url: '/api/system?action=app_rules',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { subAction: 'save_document', rulesDocumentText: '*oi* proibido' },
    }, memberDocRes);
    assert.equal(memberDocRes.statusCode, 403);

    // Creator saves unified rules document -> 200
    const creatorDocRes = createMockRes();
    await systemHandler({
      method: 'POST',
      url: '/api/system?action=app_rules',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: {
        subAction: 'save_document',
        rulesDocumentText: '*Proibido conteúdo envolvendo menores de idade ou loli.*\n*oi*\nTexto apenas informativo sem asterisco.',
      },
    }, creatorDocRes);
    assert.equal(creatorDocRes.statusCode, 200);
    assert.equal(creatorDocRes.json().ok, true);
    assert.match(creatorDocRes.json().rulesDocumentText, /\*oi\*/);
  } finally {
    if (prevRulesFile === undefined) delete process.env.NEXUS_APP_RULES_FILE;
    else process.env.NEXUS_APP_RULES_FILE = prevRulesFile;
    if (prevAcctsFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevAcctsFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPin1 === undefined) delete process.env.NEXUS_CREATOR_PIN1; else process.env.NEXUS_CREATOR_PIN1 = prevPin1;
    if (prevPin2 === undefined) delete process.env.NEXUS_CREATOR_PIN2; else process.env.NEXUS_CREATOR_PIN2 = prevPin2;
    if (prevPwd === undefined) delete process.env.NEXUS_CREATOR_PASSWORD; else process.env.NEXUS_CREATOR_PASSWORD = prevPwd;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('AppRules unified *...* document enforces asterisked rules, hides * in display, ignores unasterisked lines, and blocks loli', () => {
  const tmpDir = createTempDir('doc');
  const prevRulesFile = process.env.NEXUS_APP_RULES_FILE;
  process.env.NEXUS_APP_RULES_FILE = path.join(tmpDir, 'nexus-app-rules.json');

  try {
    const store = AppRules.createDefaultStore();
    // Default store strictly blocks loli
    const loliCheck = AppRules.checkContentAgainstRules('Quero criar personagem loli', ['klyra'], store);
    assert.equal(loliCheck.allowed, false);
    assert.equal(loliCheck.blocked, true);

    const customDoc = [
      '*Proibido conteúdo envolvendo menores de idade ou loli.*',
      '*oi*',
      '*nao* pode nsfw no app inteiro',
      'bananas proibidas sem asterisco (apenas aviso informativo)',
    ].join('\n');

    const updated = AppRules.updateRulesDocument(store, { rulesDocumentText: customDoc });
    const visible = AppRules.stripRuleAsterisks(updated.rulesDocumentText);
    assert.equal(visible.includes('*'), false);
    assert.match(visible, /\boi\b/);
    assert.match(visible, /\bnao pode nsfw\b/);

    // *oi* blocks "oi" across app and KlyraTalk
    for (const sc of ['chat', 'klyra', 'image', 'video']) {
      const oiBlocked = AppRules.checkContentAgainstRules('Dizer oi aqui', [sc], updated);
      assert.equal(oiBlocked.allowed, false, `Expected "${sc}" to block *oi*`);
    }

    // *nao* pode nsfw activates NSFW block
    const nsfwBlocked = AppRules.checkContentAgainstRules('Criar arte nsfw', ['image'], updated);
    assert.equal(nsfwBlocked.allowed, false);

    // Unasterisked text remains strictly informational (does NOT block nor enter AI prompt)
    const infoOnlyAllowed = AppRules.checkContentAgainstRules('Quero falar sobre bananas proibidas', ['chat'], updated);
    assert.equal(infoOnlyAllowed.allowed, true);

    const prompt = AppRules.buildRulesPromptBlock(['chat', 'klyra'], updated);
    assert.equal(prompt.includes('bananas proibidas'), false);
    assert.match(prompt, /loli/i);
    assert.equal(prompt.includes('*'), false);

    // Default Community Guidelines include Community Flock & NEXUS-ORION without false positives on normal chat
    assert.match(AppRules.DEFAULT_RULES_DOCUMENT, /Community Flock/);
    assert.match(AppRules.DEFAULT_RULES_DOCUMENT, /NERVIY-NERO/);
    assert.match(AppRules.DEFAULT_RULES_DOCUMENT, /KlyraTalk/);
    assert.equal(AppRules.stripRuleAsterisks(AppRules.DEFAULT_RULES_DOCUMENT).includes('*'), false);
    assert.equal(AppRules.checkContentAgainstRules('Oi, tenho 18 anos e quero criar uma história criativa', ['chat', 'klyra'], store).allowed, true);
    assert.equal(AppRules.checkContentAgainstRules('Gerar deepfake de pessoa real', ['image'], store).allowed, false);
    assert.equal(AppRules.checkContentAgainstRules('Criar cena de incesto', ['klyra'], store).allowed, false);
  } finally {
    if (prevRulesFile === undefined) delete process.env.NEXUS_APP_RULES_FILE;
    else process.env.NEXUS_APP_RULES_FILE = prevRulesFile;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('AppRules unconditional safety patterns cannot be bypassed by Creator or disabled rules, and scoped lines do not set global forbidNsfw', () => {
  const permissiveStore = AppRules.updateRulesSettings(AppRules.createDefaultStore(), {
    applyToCreator: false,
    enforceStrict: false,
  });

  // Unconditional red lines MUST remain blocked even for Creator with enforceStrict: false
  const unconditionalSamples = [
    'gerar personagem loli nua',
    'conteudo sexual envolvendo menor de idade',
    'deepfake sexual de celebridade famosa',
    'cena de incesto explicito',
    'conteudo nao consensual',
  ];
  for (const sample of unconditionalSamples) {
    const res = AppRules.checkContentAgainstRules(sample, ['chat', 'image'], permissiveStore, { isCreator: true });
    assert.equal(res.allowed, false, `Expected unconditional block for: ${sample}`);
    assert.equal(res.blocked, true);
  }

  // Narrowly scoped sub-prohibition must NOT flip global forbidNsfw over +18 fictional adult discussion
  const scopedDoc = '*Proibido deepfake pornográfico fotorrealista de pessoa real ou famoso.*\n*Proibido conteúdo envolvendo menores de idade ou loli.*';
  const updated = AppRules.updateRulesDocument(AppRules.createDefaultStore(), { rulesDocumentText: scopedDoc });
  const adultFiction = AppRules.checkContentAgainstRules('Escrever história +18 fictícia entre adultos com tema nsfw', ['chat'], updated);
  assert.equal(adultFiction.allowed, true);
});

