const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const Accounts = require('./accountsCore');
const authHandler = require('../api/auth');
const accountsHandler = require('../api/accounts');

function createTempStorePath(suffix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `nexus-acct-${suffix}-`));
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
    cookieHeader() {
      const sc = headers['set-cookie'];
      const list = Array.isArray(sc) ? sc : (sc ? [sc] : []);
      return list.map((c) => String(c).split(';')[0]).join('; ');
    },
  };
}

test('readStore recovers the last valid account snapshot when the primary file is corrupt', () => {
  const tmp = createTempStorePath('backup-recovery');
  const original = {
    users: [{ id: 'user-preserved', username: 'preserved_user' }],
    verificationRequests: [{ id: 'verification-preserved' }],
    betaInvites: [{ id: 'invite-preserved' }],
    economy: { systemReserve: 321, history: [], updatedAt: 123, updatedBy: 'test' },
  };

  try {
    Accounts.writeStore(original, tmp.filePath);
    fs.writeFileSync(tmp.filePath, '{corrupted-json', 'utf8');

    const recovered = Accounts.readStore(tmp.filePath);
    assert.equal(recovered.users[0]?.id, 'user-preserved');
    assert.equal(recovered.verificationRequests[0]?.id, 'verification-preserved');
    assert.equal(recovered.betaInvites[0]?.id, 'invite-preserved');
    assert.equal(recovered.economy.systemReserve, 321);

    const restoredPrimary = JSON.parse(fs.readFileSync(tmp.filePath, 'utf8'));
    assert.equal(restoredPrimary.users[0]?.id, 'user-preserved');
  } finally {
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('Creator exclusivity is enforced strictly on email + verified status', () => {
  const store = { users: [], verificationRequests: [] };

  const unverifiedCreatorEmail = Accounts.createUserRecord({
    username: 'fakecreator',
    displayName: 'Fake Creator',
    email: Accounts.CREATOR_EMAIL,
    emailVerified: false,
    password: 'password123',
    creatorPasscodeOk: false,
  }, store);
  assert.equal(unverifiedCreatorEmail.role, 'member');
  assert.equal(unverifiedCreatorEmail.verified, false);
  assert.equal(unverifiedCreatorEmail.creatorEmblem, null);
  assert.equal(Accounts.isVerifiedCreatorUser(unverifiedCreatorEmail), false);

  const member = Accounts.createUserRecord({
    username: 'normaluser',
    displayName: 'Normal User',
    email: 'member@example.com',
    emailVerified: true,
    password: 'password123',
  }, store);
  assert.equal(member.role, 'member');
  assert.equal(member.veyra.balance, 250);

  // Tampering attempt via enforceRoleIntegrity must strip creator privileges
  const tampered = Accounts.enforceRoleIntegrity({
    ...member,
    role: 'creator',
    badges: ['criador', 'early_member'],
    creatorEmblem: { shape: 'crown', primaryColor: '#ff0000' },
  });
  assert.equal(tampered.role, 'member');
  assert.equal(tampered.creatorEmblem, null);
  assert.equal(tampered.badges.includes('criador'), false);

  // Legitimate verified Creator
  const creator = Accounts.createUserRecord({
    username: 'lipex_creator',
    displayName: 'Lipex_ttrem7',
    email: Accounts.CREATOR_EMAIL,
    emailVerified: true,
    creatorPasscodeOk: true,
  }, store);
  assert.equal(creator.role, 'creator');
  assert.equal(creator.verified, true);
  assert.equal(Accounts.isVerifiedCreatorUser(creator), true);
  assert.ok(creator.creatorEmblem && creator.creatorEmblem.shape);
  assert.equal(creator.veyra.balance, 2450);
  assert.equal(creator.badges.includes('criador'), true);
});

test('VEYRA currency crediting is idempotent and bounds-checked', () => {
  const store = { users: [], verificationRequests: [] };
  const user = Accounts.createUserRecord({
    username: 'veyrauser',
    email: 'veyra@example.com',
    password: 'password123',
  }, store);

  assert.equal(user.veyra.balance, 250);

  const first = Accounts.creditVeyra(user, 100, 'Missão teste', 'mission:1');
  assert.equal(first.credited, true);
  assert.equal(user.veyra.balance, 350);

  // Duplicate idempotencyKey must not credit again
  const dup = Accounts.creditVeyra(user, 100, 'Missão teste', 'mission:1');
  assert.equal(dup.credited, false);
  assert.equal(dup.duplicate, true);
  assert.equal(user.veyra.balance, 350);

  // Invalid / negative amounts rejected
  const neg = Accounts.creditVeyra(user, -50, 'Inválido', 'neg:1');
  assert.equal(neg.credited, false);
  assert.equal(user.veyra.balance, 350);
});

test('Verification lifecycle: member submits, Creator approves (+500 VEYRA) and revokes', () => {
  const store = { users: [], verificationRequests: [] };
  const member = Accounts.createUserRecord({
    username: 'applicant1',
    email: 'applicant1@example.com',
    password: 'password123',
  }, store);
  const creator = Accounts.createUserRecord({
    username: 'creator_official',
    email: Accounts.CREATOR_EMAIL,
    emailVerified: true,
  }, store);
  store.users.push(member, creator);

  const reqObj = Accounts.submitVerificationRequest(store, member.id, {
    category: 'Developer Luau',
    reason: 'Contribuo com módulos avançados e mapas para a comunidade NEXUS.',
    evidence: 'https://github.com/example/nexus-modules',
  });
  assert.equal(reqObj.status, 'pending');
  assert.equal(member.verificationStatus, 'pending');

  // Non-creator cannot approve
  assert.throws(() => {
    Accounts.reviewVerificationRequest(store, member, { requestId: reqObj.id, decision: 'approve' });
  }, /Acesso negado/i);

  // Creator approves
  const approved = Accounts.reviewVerificationRequest(store, creator, {
    requestId: reqObj.id,
    decision: 'approve',
    note: 'Aprovado oficialmente',
  });
  assert.equal(approved.user.verified, true);
  assert.equal(member.verificationStatus, 'approved');
  assert.equal(member.veyra.balance, 750); // 250 welcome + 500 verified bonus

  // Creator revokes
  const revoked = Accounts.reviewVerificationRequest(store, creator, {
    userId: member.id,
    requestId: reqObj.id,
    decision: 'revoke',
    note: 'Revogação de teste',
  });
  assert.equal(revoked.user.verified, false);
  assert.equal(member.verificationStatus, 'revoked');
  assert.equal(member.badges.includes('verified'), false);
});

test('Leaderboard sorts by VEYRA descending and enforces privacy filters', () => {
  const store = { users: [], verificationRequests: [] };
  const u1 = Accounts.createUserRecord({ username: 'alpha', email: 'a@example.com', region: 'BR-Sudeste', password: 'password123' }, store);
  const u2 = Accounts.createUserRecord({ username: 'bravo', email: 'b@example.com', region: 'BR-Sul', password: 'password123' }, store);
  const u3 = Accounts.createUserRecord({ username: 'charlie', email: 'c@example.com', region: 'BR-Sudeste', password: 'password123' }, store);

  Accounts.creditVeyra(u2, 500, 'Rank up', 'k2');
  Accounts.creditVeyra(u3, 900, 'Hidden leader', 'k3');
  u3.privacy.showInLeaderboard = false;

  store.users.push(u1, u2, u3);

  // Viewer u1 should not see u3 because showInLeaderboard === false
  const globalForU1 = Accounts.getLeaderboard(store, { tab: 'global', viewerId: u1.id });
  assert.deepEqual(globalForU1.map((r) => r.username), ['bravo', 'alpha']);
  assert.equal(globalForU1[0].rank, 1);
  assert.equal(globalForU1[1].isSelf, true);

  // Self viewer u3 sees themselves
  const globalForU3 = Accounts.getLeaderboard(store, { tab: 'global', viewerId: u3.id });
  assert.deepEqual(globalForU3.map((r) => r.username), ['charlie', 'bravo', 'alpha']);

  // Regional filter respects region & privacy
  const regionalSudeste = Accounts.getLeaderboard(store, { tab: 'regional', region: 'BR-Sudeste', viewerId: u1.id });
  assert.deepEqual(regionalSudeste.map((r) => r.username), ['alpha']);
});

test('parseChatCustomizationIntent parses profile updates and protects Creator Emblem', () => {
  const store = { users: [], verificationRequests: [] };
  const member = Accounts.createUserRecord({ username: 'm1', email: 'm1@example.com', password: 'password123' }, store);
  const creator = Accounts.createUserRecord({ username: 'c1', email: Accounts.CREATOR_EMAIL, emailVerified: true }, store);

  const bioIntent = Accounts.parseChatCustomizationIntent('Mude minha bio para "Engenheiro de sistemas NEXUS"', member);
  assert.ok(bioIntent);
  assert.equal(bioIntent.blockedReason, null);
  assert.equal(bioIntent.changes.bio, 'Engenheiro de sistemas NEXUS');

  const blockedEmblem = Accounts.parseChatCustomizationIntent('Altere o meu emblema de criador para coroa dourada com brilho', member);
  assert.ok(blockedEmblem);
  assert.ok(blockedEmblem.blockedReason);
  assert.equal(blockedEmblem.changes.creatorEmblem, undefined);

  const creatorEmblem = Accounts.parseChatCustomizationIntent('Altere o meu emblema de criador para escudo dourado com raio e brilho intenso', creator);
  assert.ok(creatorEmblem);
  assert.equal(creatorEmblem.blockedReason, null);
  assert.equal(creatorEmblem.changes.creatorEmblem.shape, 'shield');
  assert.equal(creatorEmblem.changes.creatorEmblem.symbol, 'bolt');
  assert.equal(creatorEmblem.changes.creatorEmblem.primaryColor, '#f59e0b');
});

test('HTTP authorization boundary: non-creator receives 403 on update_creator_emblem and review_verification', async () => {
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevPass = process.env.NEXUS_CREATOR_PASSCODE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const tmp = createTempStorePath('http');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_CREATOR_PASSCODE = 'test-creator-pass-2026';
  process.env.NEXUS_SESSION_SECRET = 'test-session-secret-nexus';

  try {
    // Register regular user
    const regMemberRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'register',
        username: 'tester01',
        displayName: 'Tester 01',
        email: 'tester01@example.com',
        password: 'password123',
      },
    }, regMemberRes);
    assert.equal(regMemberRes.statusCode, 201);
    const memberCookie = regMemberRes.cookieHeader();
    assert.ok(memberCookie.includes('nexus_user_session='));

    // Non-creator tries update_creator_emblem -> 403
    const forbidEmblemRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_creator_emblem',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { shape: 'crown', primaryColor: '#2ac8ff' },
    }, forbidEmblemRes);
    assert.equal(forbidEmblemRes.statusCode, 403);

    // Non-creator tries review_verification -> 403
    const forbidReviewRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=review_verification',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { decision: 'approve', userId: regMemberRes.json().user.id },
    }, forbidReviewRes);
    assert.equal(forbidReviewRes.statusCode, 403);

    // Register Creator with passcode
    const regCreatorRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'register',
        username: 'lipex_ttrem7',
        displayName: 'Lipex_ttrem7',
        email: Accounts.CREATOR_EMAIL,
        password: 'creatorPassword99',
        creatorPasscode: 'test-creator-pass-2026',
      },
    }, regCreatorRes);
    assert.equal(regCreatorRes.statusCode, 201);
    assert.equal(regCreatorRes.json().user.role, 'creator');
    const creatorCookie = regCreatorRes.cookieHeader();

    // Creator can update creator emblem -> 200
    const allowEmblemRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_creator_emblem',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: { shape: 'crown', symbol: 'infinity', primaryColor: '#f59e0b', glow: 92 },
    }, allowEmblemRes);
    assert.equal(allowEmblemRes.statusCode, 200);
    assert.equal(allowEmblemRes.json().user.creatorEmblem.shape, 'crown');
    assert.equal(allowEmblemRes.json().user.creatorEmblem.symbol, 'infinity');

    // Non-creator receives 403 on economy_admin, search_players, admin_set_veyra, and admin_transfer_veyra
    const forbidEconRes = createMockRes();
    await accountsHandler({
      method: 'GET',
      url: '/api/accounts?action=economy_admin',
      headers: { host: 'localhost:3000', cookie: memberCookie },
    }, forbidEconRes);
    assert.equal(forbidEconRes.statusCode, 403);

    const forbidSearchRes = createMockRes();
    await accountsHandler({
      method: 'GET',
      url: '/api/accounts?action=search_players&q=tester',
      headers: { host: 'localhost:3000', cookie: memberCookie },
    }, forbidSearchRes);
    assert.equal(forbidSearchRes.statusCode, 403);

    const forbidSetRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=admin_set_veyra',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { target: 'system', amount: 999999 },
    }, forbidSetRes);
    assert.equal(forbidSetRes.statusCode, 403);

    const forbidTransferRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=admin_transfer_veyra',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { toUserId: regCreatorRes.json().user.id, amount: 10 },
    }, forbidTransferRes);
    assert.equal(forbidTransferRes.statusCode, 403);

    // Creator sets system reserve to arbitrary large quantity (e.g. 5000000 VEYRA)
    const setReserveRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=admin_set_veyra',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: { target: 'system', amount: 5000000, reason: 'Reserva inicial da temporada' },
    }, setReserveRes);
    assert.equal(setReserveRes.statusCode, 200);
    assert.equal(setReserveRes.json().economy.systemReserve, 5000000);

    // Creator searches player by username
    const searchRes = createMockRes();
    await accountsHandler({
      method: 'GET',
      url: '/api/accounts?action=search_players&q=tester01&includeSelf=0',
      headers: { host: 'localhost:3000', cookie: creatorCookie },
    }, searchRes);
    assert.equal(searchRes.statusCode, 200);
    const players = searchRes.json().players;
    assert.equal(players.length, 1);
    assert.equal(players[0].username, 'tester01');
    assert.equal(players[0].email, undefined);

    // Creator transfers VEYRA from wallet to tester01
    const memberId = regMemberRes.json().user.id;
    const transferRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=admin_transfer_veyra',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: { toUserId: memberId, amount: 450, source: 'wallet', note: 'Premiação de evento' },
    }, transferRes);
    assert.equal(transferRes.statusCode, 200);
    assert.equal(transferRes.json().user.veyra.balance, 2000); // 2450 - 450
    assert.equal(transferRes.json().recipient.veyraBalance, 700); // 250 + 450
    assert.equal(transferRes.json().economy.history[0].amount, 450);

    // Insufficient balance check -> 400
    const overTransferRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=admin_transfer_veyra',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: { toUserId: memberId, amount: 999999, source: 'wallet' },
    }, overTransferRes);
    assert.equal(overTransferRes.statusCode, 400);
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevPass === undefined) delete process.env.NEXUS_CREATOR_PASSCODE;
    else process.env.NEXUS_CREATOR_PASSCODE = prevPass;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('Admin VEYRA controls: manual arbitrary amounts, searchPlayers, system transfers, and strict validation', () => {
  const store = {
    users: [],
    verificationRequests: [],
    economy: { systemReserve: 0, history: [], updatedAt: null, updatedBy: null },
  };
  const creator = Accounts.createUserRecord({
    username: 'lipex_creator',
    displayName: 'Lipex',
    email: Accounts.CREATOR_EMAIL,
    emailVerified: true,
  }, store);
  const playerA = Accounts.createUserRecord({
    username: 'alpha_dev',
    displayName: 'Alpha Developer',
    email: 'alpha@example.com',
    password: 'password123',
  }, store);
  store.users.push(creator, playerA);

  // Non-creator blocked
  assert.throws(() => Accounts.adminSetVeyraBalance(store, playerA, { target: 'system', amount: 1000 }), /Acesso negado/i);
  assert.throws(() => Accounts.transferVeyra(store, playerA, { toUserId: creator.id, amount: 10 }), /Acesso negado/i);

  // Admin sets player balance manually to an arbitrary large number (1_250_000)
  const setPlayer = Accounts.adminSetVeyraBalance(store, creator, {
    target: playerA.id,
    amount: 1_250_000,
    reason: 'Ajuste manual de economia',
  });
  assert.equal(setPlayer.targetProfile.veyraBalance, 1_250_000);
  assert.equal(playerA.veyra.ledger[0].type, 'admin_set');
  assert.equal(playerA.veyra.ledger[0].balanceAfter, 1_250_000);

  // Search by ID and partial displayName
  const byId = Accounts.searchPlayers(store, playerA.id);
  assert.equal(byId.length, 1);
  assert.equal(byId[0].username, 'alpha_dev');

  // Set system reserve & distribute from system reserve
  Accounts.adminSetVeyraBalance(store, creator, { target: 'system', amount: 10_000_000 });
  const sysTx = Accounts.transferVeyra(store, creator, {
    toUserId: `@${playerA.username}`,
    amount: 500_000,
    source: 'system',
    note: 'Patrocínio oficial',
  });
  assert.equal(sysTx.recipient.veyraBalance, 1_750_000);
  assert.equal(sysTx.economy.systemReserve, 9_500_000);
  assert.equal(playerA.veyra.ledger[0].type, 'transfer_in');

  // Invalid decimal / negative amount rejected
  assert.throws(() => Accounts.transferVeyra(store, creator, { toUserId: playerA.id, amount: -5, source: 'system' }), /inteiros não negativos/i);
  assert.throws(() => Accounts.transferVeyra(store, creator, { toUserId: playerA.id, amount: 12.5, source: 'system' }), /inteiros não negativos/i);
  assert.throws(() => Accounts.transferVeyra(store, creator, { toUserId: creator.id, amount: 10, source: 'wallet' }), /própria carteira/i);
});

test('Auth gateway: @username login, hidden 2FA for non-creators, clean-store creator 2FA and device trust', async () => {
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPin1 = process.env.NEXUS_CREATOR_PIN1;
  const prevPin2 = process.env.NEXUS_CREATOR_PIN2;
  const prevPwd = process.env.NEXUS_CREATOR_PASSWORD;
  const tmp = createTempStorePath('auth-device');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_SESSION_SECRET = 'test-auth-device-secret';
  process.env.NEXUS_CREATOR_PIN1 = '9182';
  process.env.NEXUS_CREATOR_PIN2 = '3746';
  process.env.NEXUS_CREATOR_PASSWORD = 'MyCreatorPassword!99';

  try {
    // 1. Fresh GET /api/auth must report creatorDeviceTrusted = false
    const getAnonRes = createMockRes();
    await authHandler({ method: 'GET', url: '/api/auth', headers: { host: 'localhost:3000' } }, getAnonRes);
    assert.equal(getAnonRes.statusCode, 200);
    assert.equal(getAnonRes.json().creatorDeviceTrusted, false);

    // 2. Register regular member and log in using @username
    const regMember = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'register',
        username: 'normal_player',
        displayName: 'Normal Player',
        email: 'normal@example.com',
        password: 'memberPass123',
      },
    }, regMember);
    assert.equal(regMember.statusCode, 201);

    const atLogin = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: '@normal_player', password: 'memberPass123' },
    }, atLogin);
    assert.equal(atLogin.statusCode, 200);
    assert.equal(atLogin.json().user.isCreator, false);
    assert.equal(atLogin.json().creatorDeviceToken, undefined);

    // 3. Unknown non-creator login returns 401 without requiresCreator2fa
    const badLogin = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: 'stranger', password: 'password123' },
    }, badLogin);
    assert.equal(badLogin.statusCode, 401);
    assert.equal(badLogin.json().requiresCreator2fa, undefined);

    // 4. A Creator-looking alias alone must not grant Creator access.
    const aliasMember = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'kyne_wyizard', email: 'alias-member@example.com', password: 'MemberPassword123' },
    }, aliasMember);
    assert.equal(aliasMember.statusCode, 201);
    const aliasLogin = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: 'kyne_wyizard', password: 'MemberPassword123' },
    }, aliasLogin);
    assert.equal(aliasLogin.statusCode, 200);
    assert.equal(aliasLogin.json().user.isCreator, false);
    assert.equal(aliasLogin.json().creatorDeviceToken, undefined);

    // Remove this isolated fixture so the following clean-store Creator provisioning test starts empty.
    const afterAliasFixture = Accounts.readStore();
    afterAliasFixture.users = afterAliasFixture.users.filter((u) => u.username !== 'kyne_wyizard');
    Accounts.writeStore(afterAliasFixture);

    // 5. Correct PINs without the configured master password cannot provision a Creator.
    delete process.env.NEXUS_CREATOR_PASSWORD;
    const noMaster = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: 'cane_wyizard', password: 'MyCreatorPassword!99', phoneCode1: '9182', phoneCode2: '3746' },
    }, noMaster);
    assert.equal(noMaster.statusCode, 401);
    assert.equal(Accounts.readStore().users.some((u) => Accounts.normalizeEmail(u.email) === Accounts.CREATOR_EMAIL), false);
    process.env.NEXUS_CREATOR_PASSWORD = 'MyCreatorPassword!99';

    // 6. Creator login on clean store without PINs prompts requiresCreator2fa
    const step1Creator = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: 'cane_wyizard', password: 'MyCreatorPassword!99' },
    }, step1Creator);
    assert.equal(step1Creator.statusCode, 401);
    assert.equal(step1Creator.json().requiresCreator2fa, true);

    // 5. Creator login with valid password + 2FA PINs succeeds and issues creatorDeviceToken
    const step2Creator = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'login',
        identifier: 'cane_wyizard',
        password: 'MyCreatorPassword!99',
        phoneCode1: '9182',
        phoneCode2: '3746',
      },
    }, step2Creator);
    assert.equal(step2Creator.statusCode, 200);
    const step2Body = step2Creator.json();
    assert.equal(step2Body.user.isCreator, true);
    assert.equal(step2Body.user.role, 'creator');
    assert.ok(step2Body.creatorDeviceToken);

    // 6. Bound creator device sees creatorDeviceTrusted = true; other device sees false
    const getBound = createMockRes();
    await authHandler({
      method: 'GET',
      url: '/api/auth',
      headers: { host: 'localhost:3000', 'x-nexus-creator-device': step2Body.creatorDeviceToken },
    }, getBound);
    assert.equal(getBound.json().creatorDeviceTrusted, true);

    const getOther = createMockRes();
    await authHandler({ method: 'GET', url: '/api/auth', headers: { host: 'localhost:3000' } }, getOther);
    assert.equal(getOther.json().creatorDeviceTrusted, false);

    // 7. Wrong password on Creator account NEVER discloses requiresCreator2fa
    const wrongPwd = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'login',
        identifier: 'cane_wyizard',
        password: 'WrongPassword123',
        phoneCode1: '9182',
        phoneCode2: '3746',
      },
    }, wrongPwd);
    assert.equal(wrongPwd.statusCode, 401);
    assert.equal(wrongPwd.json().requiresCreator2fa, undefined);
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPin1 === undefined) delete process.env.NEXUS_CREATOR_PIN1;
    else process.env.NEXUS_CREATOR_PIN1 = prevPin1;
    if (prevPin2 === undefined) delete process.env.NEXUS_CREATOR_PIN2;
    else process.env.NEXUS_CREATOR_PIN2 = prevPin2;
    if (prevPwd === undefined) delete process.env.NEXUS_CREATOR_PASSWORD;
    else process.env.NEXUS_CREATOR_PASSWORD = prevPwd;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('Auth gateway: Creator master password and two-factor PINs come only from environment', async () => {
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPin1 = process.env.NEXUS_CREATOR_PIN1;
  const prevPin2 = process.env.NEXUS_CREATOR_PIN2;
  const prevPwd = process.env.NEXUS_CREATOR_PASSWORD;
  const tmp = createTempStorePath('creator-sync');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_SESSION_SECRET = 'test-creator-sync-secret';
  const testCreatorPassword = 'test-only-creator-master-2026';
  const testPin1 = '730184';
  const testPin2 = '291637';
  process.env.NEXUS_CREATOR_PIN1 = testPin1;
  process.env.NEXUS_CREATOR_PIN2 = testPin2;
  process.env.NEXUS_CREATOR_PASSWORD = testCreatorPassword;

  try {
    // 1. Pre-populate store with Creator having a stale passwordHash
    const store = { users: [], verificationRequests: [] };
    const staleCreator = Accounts.createUserRecord({
      username: 'cane_wyizard',
      displayName: 'Criador',
      email: Accounts.CREATOR_EMAIL,
      emailVerified: true,
      password: 'OldStalePassword999',
      creatorPasscodeOk: true,
    }, store);
    store.users.push(staleCreator);
    Accounts.writeStore(store);

    // 2. Logging in with stale hash + testCreatorPassword without PINs prompts 2FA
    const step1 = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: 'cane_wyizard', password: testCreatorPassword },
    }, step1);
    assert.equal(step1.statusCode, 401);
    assert.equal(step1.json().requiresCreator2fa, true);

    // 3. Logging in with wrong PINs fails with requiresCreator2fa
    const badPins = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'login',
        identifier: 'cane_wyizard',
        password: testCreatorPassword,
        phoneCode1: '0000',
        phoneCode2: '0000',
      },
    }, badPins);
    assert.equal(badPins.statusCode, 401);
    assert.equal(badPins.json().requiresCreator2fa, true);

    // 4. Logging in with testCreatorPassword + valid 2FA phone PINs syncs hash and authenticates Creator
    const validRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'login',
        identifier: 'cane_wyizard',
        password: testCreatorPassword,
        phoneCode1: testPin1,
        phoneCode2: testPin2,
      },
    }, validRes);
    assert.equal(validRes.statusCode, 200);
    const body = validRes.json();
    assert.equal(body.ok, true);
    assert.equal(body.user.isCreator, true);
    assert.equal(body.user.role, 'creator');
    assert.equal(body.creatorDeviceTrusted, true);
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPin1 === undefined) delete process.env.NEXUS_CREATOR_PIN1;
    else process.env.NEXUS_CREATOR_PIN1 = prevPin1;
    if (prevPin2 === undefined) delete process.env.NEXUS_CREATOR_PIN2;
    else process.env.NEXUS_CREATOR_PIN2 = prevPin2;
    if (prevPwd === undefined) delete process.env.NEXUS_CREATOR_PASSWORD;
    else process.env.NEXUS_CREATOR_PASSWORD = prevPwd;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('Creator AI authentication fails closed and never auto-creates a verified account', async () => {
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevClosed = process.env.NEXUS_CLOSED_BETA;
  const prevAiToken = process.env.NEXUS_CREATOR_AI_TOKEN;
  const prevPassword = process.env.NEXUS_CREATOR_PASSWORD;
  const prevPin1 = process.env.NEXUS_CREATOR_PIN1;
  const prevPin2 = process.env.NEXUS_CREATOR_PIN2;
  const tmp = createTempStorePath('creator-auth-fail-closed');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_SESSION_SECRET = 'test-creator-auth-fail-closed-secret';
  process.env.NEXUS_CLOSED_BETA = '0';
  delete process.env.NEXUS_CREATOR_AI_TOKEN;
  delete process.env.NEXUS_CREATOR_PASSWORD;
  delete process.env.NEXUS_CREATOR_PIN1;
  delete process.env.NEXUS_CREATOR_PIN2;

  try {
    // Query parameters, a ChatGPT-like user-agent, and a body token must not create authentication.
    const queryAttempt = createMockRes();
    await authHandler({
      method: 'GET',
      url: `/api/auth?email=${encodeURIComponent(Accounts.CREATOR_EMAIL)}&token=unconfigured-token`,
      headers: { host: 'localhost:3000', 'user-agent': 'ChatGPT' },
    }, queryAttempt);
    assert.equal(queryAttempt.statusCode, 200);
    assert.equal(queryAttempt.json().user, null);

    const bodyAttempt = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'ai_connect', email: Accounts.CREATOR_EMAIL, token: 'unconfigured-token' },
    }, bodyAttempt);
    assert.equal(bodyAttempt.statusCode, 401);
    assert.equal(Accounts.readStore().users.length, 0);

    // A valid connector secret still cannot seed or verify a missing Creator account.
    process.env.NEXUS_CREATOR_AI_TOKEN = 'test-only-ai-connector-secret';
    const noCreator = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'x-creator-email': Accounts.CREATOR_EMAIL,
        'x-creator-token': process.env.NEXUS_CREATOR_AI_TOKEN,
      },
      body: { action: 'ai_connect' },
    }, noCreator);
    assert.equal(noCreator.statusCode, 403);
    assert.equal(Accounts.readStore().users.length, 0);
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE; else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET; else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevClosed === undefined) delete process.env.NEXUS_CLOSED_BETA; else process.env.NEXUS_CLOSED_BETA = prevClosed;
    if (prevAiToken === undefined) delete process.env.NEXUS_CREATOR_AI_TOKEN; else process.env.NEXUS_CREATOR_AI_TOKEN = prevAiToken;
    if (prevPassword === undefined) delete process.env.NEXUS_CREATOR_PASSWORD; else process.env.NEXUS_CREATOR_PASSWORD = prevPassword;
    if (prevPin1 === undefined) delete process.env.NEXUS_CREATOR_PIN1; else process.env.NEXUS_CREATOR_PIN1 = prevPin1;
    if (prevPin2 === undefined) delete process.env.NEXUS_CREATOR_PIN2; else process.env.NEXUS_CREATOR_PIN2 = prevPin2;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('spendVeyra debits VEYRA safely, prevents insufficient balance and duplicates', () => {
  const store = { users: [], verificationRequests: [] };
  const user = Accounts.createUserRecord({
    username: 'buyer01',
    displayName: 'Comprador',
    email: 'buyer01@example.com',
    password: 'Password123',
  }, store);
  assert.equal(user.veyra.balance, 250);

  const okSpend = Accounts.spendVeyra(user, 100, 'Compra na loja', 'buy-1');
  assert.equal(okSpend.success, true);
  assert.equal(okSpend.balance, 150);

  const dupSpend = Accounts.spendVeyra(user, 100, 'Compra na loja', 'buy-1');
  assert.equal(dupSpend.success, false);
  assert.equal(dupSpend.duplicate, true);
  assert.equal(user.veyra.balance, 150);

  const overSpend = Accounts.spendVeyra(user, 999, 'Item caro', 'buy-2');
  assert.equal(overSpend.success, false);
  assert.equal(user.veyra.balance, 150);
});

test('Account preferences persist across reload while creatorPhoto & brandEmblemUrl remain exclusive to Verified Creator', async () => {
  const accountsHandler = require('../api/accounts');
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPin1 = process.env.NEXUS_CREATOR_PIN1;
  const prevPin2 = process.env.NEXUS_CREATOR_PIN2;
  const prevPwd = process.env.NEXUS_CREATOR_PASSWORD;
  const tmp = createTempStorePath('prefs-persist');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_SESSION_SECRET = 'test-prefs-secret';
  process.env.NEXUS_CREATOR_PIN1 = '730184';
  process.env.NEXUS_CREATOR_PIN2 = '291637';
  process.env.NEXUS_CREATOR_PASSWORD = 'test-prefs-creator-password';

  try {
    const regRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'register',
        username: 'persist_tester',
        displayName: 'Tester Persistência',
        email: 'persist_tester@example.com',
        password: 'Password123',
      },
    }, regRes);
    assert.equal(regRes.statusCode, 201);
    const cookie = regRes.cookieHeader();

    const sampleImg = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const prefRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_preferences',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie },
      body: {
        preferences: {
          creatorPhoto: sampleImg,
          brandEmblemUrl: '/assets/emblem-natal.svg',
          interfaceMode: 'flock',
          graphicsConfig: { preset: 'extremo', maxFps: 277, m55Boost: true },
          photoStyleConfig: { exportFormat: 'image/webp', exportQuality: 92, borderStyle: 'fire', borderWidth: 4 },
        },
      },
    }, prefRes);
    assert.equal(prefRes.statusCode, 200);
    const savedUser = prefRes.json().user;
    assert.equal(savedUser.preferences.creatorPhoto, '');
    assert.equal(savedUser.preferences.brandEmblemUrl, '');
    assert.equal(savedUser.preferences.interfaceMode, 'flock');
    assert.equal(savedUser.preferences.graphicsConfig.maxFps, 277);
    assert.equal(savedUser.preferences.graphicsConfig.preset, 'extremo');
    assert.equal(savedUser.preferences.photoStyleConfig.borderStyle, 'fire');

    // Simulate logout + login again and verify member preferences return intact
    const loginRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'login',
        identifier: 'persist_tester',
        password: 'Password123',
      },
    }, loginRes);
    assert.equal(loginRes.statusCode, 200);
    const reloadedUser = loginRes.json().user;
    assert.equal(reloadedUser.preferences.creatorPhoto, '');
    assert.equal(reloadedUser.preferences.graphicsConfig.maxFps, 277);
    assert.equal(reloadedUser.preferences.photoStyleConfig.exportFormat, 'image/webp');
    assert.equal(reloadedUser.preferences.photoStyleConfig.borderStyle, 'fire');

    // Verified Creator DOES persist creatorPhoto & brandEmblemUrl via update_preferences
    const creatorLoginRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'login',
        identifier: 'cane_wyizard',
        password: 'test-prefs-creator-password',
        phoneCode1: '730184',
        phoneCode2: '291637',
      },
    }, creatorLoginRes);
    assert.equal(creatorLoginRes.statusCode, 200);
    const creatorCookie = creatorLoginRes.cookieHeader();

    const creatorPrefRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_preferences',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: {
        preferences: {
          creatorPhoto: sampleImg,
          brandEmblemUrl: '/assets/emblem-natal.svg',
        },
      },
    }, creatorPrefRes);
    assert.equal(creatorPrefRes.statusCode, 200);
    const creatorSaved = creatorPrefRes.json().user;
    assert.equal(creatorSaved.preferences.creatorPhoto, sampleImg);
    assert.equal(creatorSaved.preferences.brandEmblemUrl, '/assets/emblem-natal.svg');
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPin1 === undefined) delete process.env.NEXUS_CREATOR_PIN1;
    else process.env.NEXUS_CREATOR_PIN1 = prevPin1;
    if (prevPin2 === undefined) delete process.env.NEXUS_CREATOR_PIN2;
    else process.env.NEXUS_CREATOR_PIN2 = prevPin2;
    if (prevPwd === undefined) delete process.env.NEXUS_CREATOR_PASSWORD;
    else process.env.NEXUS_CREATOR_PASSWORD = prevPwd;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('Granular user permissions enforce Creator-exclusive lockout automatically for non-creators', () => {
  const store = { users: [], verificationRequests: [], betaInvites: [] };
  const creator = Accounts.createUserRecord({
    username: 'creator_perm_test',
    email: Accounts.CREATOR_EMAIL,
    emailVerified: true,
  }, store);
  const member = Accounts.createUserRecord({
    username: 'member_perm_test',
    email: 'member_perm@example.com',
    password: 'Password123',
  }, store);
  store.users.push(creator, member);

  const updated = Accounts.adminManageUserPermissions(store, creator, member.id, {
    maps: false,
    blenderStudio: false,
    globeRepair: false,
    arvionDev: true,
    appPhotoStudio: true,
    aiBridges: true,
    betaAdmin: true,
  });

  assert.equal(updated.permissions.maps, false);
  assert.equal(updated.permissions.blenderStudio, false);
  assert.equal(updated.permissions.globeRepair, false);
  assert.equal(updated.permissions.chat, true);

  for (const ex of Accounts.CREATOR_EXCLUSIVES) {
    assert.equal(updated.permissions[ex.id], false);
    assert.equal(Accounts.hasUserPermission(member, ex.id), false);
    const check = Accounts.checkBetaFeatureAccess(member, ex.id);
    assert.equal(check.allowed, false);
    assert.equal(check.statusCode, 403);
  }
  assert.equal(updated.creatorExclusivesLocked, true);

  const creatorProf = Accounts.toPrivateProfile(creator);
  assert.equal(creatorProf.creatorExclusivesLocked, false);
  for (const ex of Accounts.CREATOR_EXCLUSIVES) {
    assert.equal(creatorProf.permissions[ex.id], true);
    assert.equal(Accounts.hasUserPermission(creator, ex.id), true);
  }
});


test('Closed Beta invites and account permissions management by Creator', () => {
  const store = { users: [], verificationRequests: [], betaInvites: [] };
  const creator = Accounts.createUserRecord({
    username: 'creator_beta',
    email: Accounts.CREATOR_EMAIL,
    emailVerified: true,
  }, store);
  const tester = Accounts.createUserRecord({
    username: 'tester_user',
    email: 'tester@example.com',
    password: 'Password123',
  }, store);
  store.users.push(creator, tester);

  // Non-creator cannot generate invite
  assert.throws(() => Accounts.generateBetaInvite(store, tester, { email: 'guest@example.com' }), /Acesso negado/i);

  // Creator generates beta invite
  const inv = Accounts.generateBetaInvite(store, creator, { email: 'guest@example.com', note: 'Test invite' });
  assert.ok(inv.token);
  assert.equal(inv.status, 'active');
  assert.equal(store.betaInvites.length, 1);

  // Creator revokes beta invite
  const revoked = Accounts.revokeBetaInvite(store, creator, inv.id);
  assert.equal(revoked.status, 'revoked');

  // Creator updates tester permissions
  const updatedTester = Accounts.adminManageUserPermissions(store, creator, tester.id, { chat: false, minePc: false });
  assert.equal(updatedTester.permissions.chat, false);
  assert.equal(updatedTester.permissions.minePc, false);
  assert.equal(updatedTester.permissions.globe, true);

  // Creator suspends tester access status
  const suspendedTester = Accounts.adminManageUserAccessStatus(store, creator, tester.id, 'suspended');
  assert.equal(suspendedTester.accessStatus, 'suspended');

  // Validate invite tokens
  const activeInv = Accounts.generateBetaInvite(store, creator, { email: 'vip@nexus.app' });
  const valRes = Accounts.validateInviteToken(store, activeInv.token, 'vip@nexus.app');
  assert.equal(valRes.valid, true);

  const wrongEmailRes = Accounts.validateInviteToken(store, activeInv.token, 'other@nexus.app');
  assert.equal(wrongEmailRes.valid, false);

  const revokedVal = Accounts.validateInviteToken(store, revoked.token);
  assert.equal(revokedVal.valid, false);

  // Approve user access with custom permissions and quotas
  const pendingUser = Accounts.createUserRecord({
    username: 'applicant1',
    email: 'app1@nexus.app',
    password: 'Password123',
    accessStatus: 'pending_approval',
  }, store);
  const pendingUser2 = Accounts.createUserRecord({
    username: 'applicant2',
    email: 'app2@nexus.app',
    password: 'Password123',
    accessStatus: 'pending_approval',
  }, store);
  store.users.push(pendingUser, pendingUser2);

  const approved1 = Accounts.approveUserAccess(store, creator, pendingUser.id, {
    permissions: { chat: true, globe: true, minePc: false },
    quotas: { dailyAiMessages: 250, dailyVeyraCap: 1500, storageQuotaMb: 1024 },
  });
  assert.equal(approved1.accessStatus, 'active');
  assert.equal(approved1.permissions.minePc, false);
  assert.equal(approved1.quotas.dailyAiMessages, 250);

  // Batch approval of all pending users
  assert.equal(pendingUser2.accessStatus, 'pending_approval');
  const batchApproved = Accounts.approveAllPendingUsers(store, creator);
  assert.equal(batchApproved.length, 1);
  assert.equal(batchApproved[0].id, pendingUser2.id);
  assert.equal(pendingUser2.accessStatus, 'active');

  // Update user quotas directly
  const quotaUpdated = Accounts.updateUserQuotas(store, creator, pendingUser2.id, {
    dailyAiMessages: 500,
    dailyVeyraCap: 3000,
    storageQuotaMb: 2048,
  });
  assert.equal(quotaUpdated.quotas.dailyAiMessages, 500);
  assert.equal(quotaUpdated.quotas.dailyVeyraCap, 3000);
  assert.equal(quotaUpdated.quotas.storageQuotaMb, 2048);

  // Reject user access
  const rejected = Accounts.rejectUserAccess(store, creator, pendingUser2.id, 'Violou regras beta');
  assert.equal(rejected.accessStatus, 'blocked');
});

test('claimBetaInvite, validateInviteToken states/URL extraction, checkBetaFeatureAccess and consumeDailyAiMessageQuota', () => {
  const store = { users: [], verificationRequests: [], betaInvites: [] };
  const creator = Accounts.createUserRecord({
    username: 'creator_beta2',
    email: Accounts.CREATOR_EMAIL,
    emailVerified: true,
  }, store);
  const pending = Accounts.createUserRecord({
    username: 'pending_tester',
    email: 'vip_claim@nexus.app',
    password: 'Password123',
    accessStatus: 'pending_approval',
  }, store);
  const other = Accounts.createUserRecord({
    username: 'other_tester',
    email: 'other_claim@nexus.app',
    password: 'Password123',
    accessStatus: 'pending_approval',
  }, store);
  store.users.push(creator, pending, other);

  // Blocked while pending
  const pendingCheck = Accounts.checkBetaFeatureAccess(pending, 'chat');
  assert.equal(pendingCheck.allowed, false);
  assert.equal(pendingCheck.accessStatus, 'pending_approval');

  // Generate email-bound invite with custom permissions & quota
  const vipInvite = Accounts.generateBetaInvite(store, creator, {
    email: 'vip_claim@nexus.app',
    permissions: { chat: true, globe: true, flock: false },
    quotas: { dailyAiMessages: 2, dailyVeyraCap: 800, storageQuotaMb: 256 },
    expiresDays: 7,
  });

  // Validate pasted full URL extraction
  const urlVal = Accounts.validateInviteToken(store, `https://nexus-axiom.app/beta?invite=${vipInvite.token}`, 'vip_claim@nexus.app');
  assert.equal(urlVal.valid, true);
  assert.equal(urlVal.state, 'valid');

  // Expired invite state
  const expInvite = Accounts.generateBetaInvite(store, creator, { expiresDays: 1 });
  expInvite.expiresAt = Date.now() - 1000;
  const expCheck = Accounts.validateInviteToken(store, expInvite.token);
  assert.equal(expCheck.valid, false);
  assert.equal(expCheck.state, 'expired');

  // Revoked invite state
  const revInvite = Accounts.generateBetaInvite(store, creator, {});
  Accounts.revokeBetaInvite(store, creator, revInvite.id);
  const revCheck = Accounts.validateInviteToken(store, revInvite.token);
  assert.equal(revCheck.valid, false);
  assert.equal(revCheck.state, 'revoked');

  // Wrong user throws unauthorized
  assert.throws(
    () => Accounts.claimBetaInvite(store, other, vipInvite.token),
    (err) => err.inviteState === 'unauthorized'
  );

  // Valid claim via URL activates pending user and applies invite permissions & quotas
  const claimed = Accounts.claimBetaInvite(store, pending, `https://nexus-axiom.app/?beta-invite=${vipInvite.token}`);
  assert.equal(claimed.user.accessStatus, 'active');
  assert.equal(claimed.user.permissions.flock, false);
  assert.equal(claimed.user.quotas.dailyAiMessages, 2);

  // Used invite cannot be claimed by another account
  assert.throws(
    () => Accounts.claimBetaInvite(store, other, vipInvite.token),
    (err) => err.inviteState === 'used'
  );

  // Feature lock check
  const flockDenied = Accounts.checkBetaFeatureAccess(pending, 'flock');
  assert.equal(flockDenied.allowed, false);
  assert.equal(flockDenied.permissionBlocked, 'flock');

  // Quota enforcement + daily reset
  assert.equal(Accounts.consumeDailyAiMessageQuota(store, pending.id).allowed, true);
  assert.equal(Accounts.consumeDailyAiMessageQuota(store, pending.id).allowed, true);
  const overQuota = Accounts.consumeDailyAiMessageQuota(store, pending.id);
  assert.equal(overQuota.allowed, false);
  assert.equal(overQuota.used, 2);
  pending.usage.aiMessagesDate = '2020-01-01';
  const resetQuota = Accounts.consumeDailyAiMessageQuota(store, pending.id);
  assert.equal(resetQuota.allowed, true);
  assert.equal(resetQuota.used, 1);
});

test('HTTP Closed Beta: ai_connect blocked, validate_invite states, claim_beta_invite, and approve_all_pending_users', async () => {
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPass = process.env.NEXUS_CREATOR_PASSCODE;
  const prevClosed = process.env.NEXUS_CLOSED_BETA;
  const tmp = createTempStorePath('beta-http');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_SESSION_SECRET = 'test-beta-http-secret';
  process.env.NEXUS_CREATOR_PASSCODE = 'test-creator-beta-pass';
  process.env.NEXUS_CLOSED_BETA = '1';

  try {
    // 1. ai_connect bypass must return 403 in Closed Beta
    const aiBypassRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'ai_connect', token: 'invalid-test-token', email: Accounts.CREATOR_EMAIL },
    }, aiBypassRes);
    assert.equal(aiBypassRes.statusCode, 403);

    // 2. Register Creator
    const creatorRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: {
        action: 'register',
        username: 'creator_http',
        email: Accounts.CREATOR_EMAIL,
        password: 'CreatorPassword123',
        creatorPasscode: 'test-creator-beta-pass',
      },
    }, creatorRes);
    assert.equal(creatorRes.statusCode, 201);
    const creatorCookie = creatorRes.cookieHeader();

    // 3. Register two pending users without invite
    const u1Res = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'pending1', email: 'pending1@nexus.app', password: 'Password123' },
    }, u1Res);
    assert.equal(u1Res.statusCode, 201);
    assert.equal(u1Res.json().accessStatus, 'pending_approval');
    const u1Cookie = u1Res.cookieHeader();

    const u2Res = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'pending2', email: 'pending2@nexus.app', password: 'Password123' },
    }, u2Res);
    assert.equal(u2Res.statusCode, 201);
    assert.equal(u2Res.json().accessStatus, 'pending_approval');

    // 4. Creator generates invite for pending1
    const genRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=generate_beta_invite',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: { email: 'pending1@nexus.app', note: 'VIP Android' },
    }, genRes);
    assert.equal(genRes.statusCode, 201);
    const inviteToken = genRes.json().invite.token;

    // 5. Public validate_invite reflects valid and invalid states
    const valOk = createMockRes();
    await authHandler({
      method: 'GET',
      url: `/api/auth?action=validate_invite&token=${encodeURIComponent(inviteToken)}`,
      headers: { host: 'localhost:3000' },
    }, valOk);
    assert.equal(valOk.statusCode, 200);
    assert.equal(valOk.json().valid, true);
    assert.equal(valOk.json().state, 'valid');

    const valBad = createMockRes();
    await authHandler({
      method: 'GET',
      url: '/api/auth?action=validate_invite&token=nonexistent_token',
      headers: { host: 'localhost:3000' },
    }, valBad);
    assert.equal(valBad.statusCode, 200);
    assert.equal(valBad.json().valid, false);
    assert.equal(valBad.json().state, 'unauthorized');

    // 6. Pending user claims invite -> becomes active
    const claimRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=claim_beta_invite',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: u1Cookie },
      body: { token: inviteToken },
    }, claimRes);
    assert.equal(claimRes.statusCode, 200);
    assert.equal(claimRes.json().user.accessStatus, 'active');

    // 7. Member cannot call approve_all_pending_users -> 403
    const forbidBatch = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=approve_all_pending_users',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: u1Cookie },
      body: {},
    }, forbidBatch);
    assert.equal(forbidBatch.statusCode, 403);

    // 8. Creator approves remaining pending users in batch -> approvedCount === 1
    const batchRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=approve_all_pending_users',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: {},
    }, batchRes);
    assert.equal(batchRes.statusCode, 200);
    assert.equal(batchRes.json().approvedCount, 1);
    const p2After = batchRes.json().users.find((u) => u.username === 'pending2');
    assert.equal(p2After.accessStatus, 'active');
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPass === undefined) delete process.env.NEXUS_CREATOR_PASSCODE;
    else process.env.NEXUS_CREATOR_PASSCODE = prevPass;
    if (prevClosed === undefined) delete process.env.NEXUS_CLOSED_BETA;
    else process.env.NEXUS_CLOSED_BETA = prevClosed;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('Valkyrie app photo & format persists strictly for Creator and checkSameOrigin handles forwarded hosts', async () => {
  const accountsHandler = require('../api/accounts');
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPin1 = process.env.NEXUS_CREATOR_PIN1;
  const prevPin2 = process.env.NEXUS_CREATOR_PIN2;
  const prevPwd = process.env.NEXUS_CREATOR_PASSWORD;
  const tmp = createTempStorePath('valkyrie-photo-creator');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_SESSION_SECRET = 'test-valkyrie-secret';
  process.env.NEXUS_CREATOR_PIN1 = '730184';
  process.env.NEXUS_CREATOR_PIN2 = '291637';
  process.env.NEXUS_CREATOR_PASSWORD = 'test-valkyrie-creator-password';

  try {
    // checkSameOrigin checks
    assert.equal(authHandler.checkSameOrigin({
      headers: {
        origin: 'https://ais-dev.run.app',
        'x-forwarded-host': 'ais-dev.run.app, 127.0.0.1:3000',
        host: '127.0.0.1:3000',
      },
    }), true);
    assert.equal(authHandler.checkSameOrigin({
      headers: {
        origin: 'null',
        referer: 'https://ais-dev.run.app/',
        'x-forwarded-host': 'ais-dev.run.app',
      },
    }), true);
    assert.equal(authHandler.checkSameOrigin({
      headers: {
        origin: 'https://nexus-axiom.local',
        host: 'ais-pre-d3xvl4bxr4k7hefco6f7m5-216866550430.us-east1.run.app',
      },
    }), true);
    assert.equal(authHandler.checkSameOrigin({
      headers: {
        origin: 'https://evil.example.com',
        host: 'localhost:3000',
      },
    }), false);

    // sanitizeValkyrieConfig preserves string glow, placement, opacity, bannerCollapsed
    const san = Accounts.sanitizeValkyrieConfig({
      enabled: true,
      placement: 'all',
      fit: 'contain',
      glow: 'purple-arise',
      opacity: 0.75,
      bannerCollapsed: true,
      shape: 'circle',
      borderRadius: 24,
    });
    assert.equal(san.placement, 'all');
    assert.equal(san.fit, 'contain');
    assert.equal(san.glow, 'purple-arise');
    assert.equal(san.opacity, 0.75);
    assert.equal(san.bannerCollapsed, true);
    assert.equal(san.shape, 'circle');
    assert.equal(san.borderRadius, 24);
    assert.equal(Accounts.sanitizeValkyrieConfig({ glow: false }).glow, 'none');
    assert.equal(Accounts.sanitizeValkyrieConfig({ glow: true }).glow, 'cyan-fire');

    // Member cannot use update_app_photo -> 403
    const memberRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'member_x', email: 'member_x@example.com', password: 'Password123' },
    }, memberRes);
    const memberCookie = memberRes.cookieHeader();

    const memberPhotoRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_app_photo',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { valkyrieConfig: { placement: 'wallpaper' } },
    }, memberPhotoRes);
    assert.equal(memberPhotoRes.statusCode, 403);

    // Creator can update_app_photo and it persists across reload/login
    const creatorRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: 'cane_wyizard', password: 'test-valkyrie-creator-password', phoneCode1: '730184', phoneCode2: '291637' },
    }, creatorRes);
    assert.equal(creatorRes.statusCode, 200);
    const creatorCookie = creatorRes.cookieHeader();
    const sampleImg = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const savePhotoRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_app_photo',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: {
        valkyrieConfig: {
          enabled: true,
          customUrl: sampleImg,
          placement: 'all',
          fit: 'contain',
          glow: 'purple-arise',
          opacity: 0.85,
          shape: 'circle',
        },
        photoStyleConfig: {
          exportFormat: 'image/png',
          aspectShape: 'circle',
          objectFit: 'contain',
          borderStyle: 'holographic',
          borderWidth: 4,
        },
      },
    }, savePhotoRes);
    assert.equal(savePhotoRes.statusCode, 200);
    const u = savePhotoRes.json().user;
    assert.equal(u.preferences.valkyrieConfig.customUrl, sampleImg);
    assert.equal(u.preferences.valkyrieConfig.placement, 'all');
    assert.equal(u.preferences.valkyrieConfig.glow, 'purple-arise');
    assert.equal(u.preferences.photoStyleConfig.aspectShape, 'circle');
    assert.equal(u.preferences.photoStyleConfig.exportFormat, 'image/png');
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPin1 === undefined) delete process.env.NEXUS_CREATOR_PIN1;
    else process.env.NEXUS_CREATOR_PIN1 = prevPin1;
    if (prevPin2 === undefined) delete process.env.NEXUS_CREATOR_PIN2;
    else process.env.NEXUS_CREATOR_PIN2 = prevPin2;
    if (prevPwd === undefined) delete process.env.NEXUS_CREATOR_PASSWORD;
    else process.env.NEXUS_CREATOR_PASSWORD = prevPwd;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('sanitizeLauncherIconConfig and update_launcher_icon enforce Creator RBAC and persist launcher assets', async () => {
  const accountsHandler = require('../api/accounts');
  const prevFile = process.env.NEXUS_ACCOUNTS_FILE;
  const prevSecret = process.env.NEXUS_SESSION_SECRET;
  const prevPin1 = process.env.NEXUS_CREATOR_PIN1;
  const prevPin2 = process.env.NEXUS_CREATOR_PIN2;
  const prevPwd = process.env.NEXUS_CREATOR_PASSWORD;
  const tmp = createTempStorePath('launcher-icon-rbac');
  process.env.NEXUS_ACCOUNTS_FILE = tmp.filePath;
  process.env.NEXUS_SESSION_SECRET = 'test-launcher-icon-secret';
  process.env.NEXUS_CREATOR_PIN1 = '730184';
  process.env.NEXUS_CREATOR_PIN2 = '291637';
  process.env.NEXUS_CREATOR_PASSWORD = 'test-launcher-creator-password';

  try {
    // 1. Unit checks for sanitizeLauncherIconConfig
    const san = Accounts.sanitizeLauncherIconConfig({
      url: '/assets/icon-192.png?v=123',
      shape: 'circle',
      bgColor: '#FF00AA',
      paddingPct: 99,
      updatedAt: 123456,
    });
    assert.equal(san.shape, 'circle');
    assert.equal(san.paddingPct, 30);
    assert.equal(san.bgColor, '#ff00aa');
    assert.equal(san.url, '/assets/icon-192.png?v=123');

    const badSan = Accounts.sanitizeLauncherIconConfig({
      url: 'javascript:alert(1)',
      shape: 'triangle',
      bgColor: 'not-hex',
      paddingPct: -15,
    });
    assert.equal(badSan.url, '');
    assert.equal(badSan.shape, 'squircle');
    assert.equal(badSan.bgColor, '#02050b');
    assert.equal(badSan.paddingPct, 0);

    // 2. Non-creator member cannot set launcherIconConfig via update_preferences or update_launcher_icon
    const memberRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'register', username: 'member_icon_test', email: 'member_icon_test@example.com', password: 'Password123' },
    }, memberRes);
    const memberCookie = memberRes.cookieHeader();

    const memberPrefRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_preferences',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: {
        preferences: {
          interfaceMode: 'flock',
          launcherIconConfig: { shape: 'full', bgColor: '#ff0000', paddingPct: 0, url: '/assets/evil.png' },
        },
      },
    }, memberPrefRes);
    assert.equal(memberPrefRes.statusCode, 200);
    assert.equal(memberPrefRes.json().user.preferences.interfaceMode, 'flock');
    assert.equal(memberPrefRes.json().user.preferences.launcherIconConfig.shape, 'squircle');
    assert.equal(memberPrefRes.json().user.preferences.launcherIconConfig.url, '');

    const forbidIconRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_launcher_icon',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: memberCookie },
      body: { shape: 'circle' },
    }, forbidIconRes);
    assert.equal(forbidIconRes.statusCode, 403);

    // 3. Verified Creator updates launcher icon and then resets it
    const creatorRes = createMockRes();
    await authHandler({
      method: 'POST',
      url: '/api/auth',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      body: { action: 'login', identifier: 'cane_wyizard', password: 'test-launcher-creator-password', phoneCode1: '730184', phoneCode2: '291637' },
    }, creatorRes);
    assert.equal(creatorRes.statusCode, 200);
    const creatorCookie = creatorRes.cookieHeader();
    const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const saveIconRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_launcher_icon',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: {
        png48DataUrl: samplePng,
        png72DataUrl: samplePng,
        png96DataUrl: samplePng,
        png144DataUrl: samplePng,
        png192DataUrl: samplePng,
        png512DataUrl: samplePng,
        pngMaskable512DataUrl: samplePng,
        shape: 'circle',
        bgColor: '#0a192f',
        paddingPct: 12,
      },
    }, saveIconRes);
    assert.equal(saveIconRes.statusCode, 200);
    const savedBody = saveIconRes.json();
    assert.equal(savedBody.user.preferences.launcherIconConfig.shape, 'circle');
    assert.equal(savedBody.user.preferences.launcherIconConfig.bgColor, '#0a192f');
    assert.equal(savedBody.user.preferences.launcherIconConfig.paddingPct, 12);
    assert.equal(savedBody.launcherBrand.launcherShape, 'circle');
    assert.ok(fs.existsSync(path.join(tmp.dir, 'launcher-icons', 'icon-192.png')));
    assert.ok(fs.existsSync(path.join(tmp.dir, 'launcher-icons', 'icon-512.png')));
    assert.ok(fs.existsSync(path.join(tmp.dir, 'launcher-icons', 'mipmap-xxxhdpi.png')));

    const resetIconRes = createMockRes();
    await accountsHandler({
      method: 'POST',
      url: '/api/accounts?action=update_launcher_icon',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie: creatorCookie },
      body: { reset: true },
    }, resetIconRes);
    assert.equal(resetIconRes.statusCode, 200);
    assert.equal(resetIconRes.json().reset, true);
    assert.equal(resetIconRes.json().user.preferences.launcherIconConfig.shape, 'squircle');
    assert.equal(resetIconRes.json().user.preferences.launcherIconConfig.url, '');
    assert.equal(fs.existsSync(path.join(tmp.dir, 'launcher-icons', 'icon-192.png')), false);
  } finally {
    if (prevFile === undefined) delete process.env.NEXUS_ACCOUNTS_FILE;
    else process.env.NEXUS_ACCOUNTS_FILE = prevFile;
    if (prevSecret === undefined) delete process.env.NEXUS_SESSION_SECRET;
    else process.env.NEXUS_SESSION_SECRET = prevSecret;
    if (prevPin1 === undefined) delete process.env.NEXUS_CREATOR_PIN1;
    else process.env.NEXUS_CREATOR_PIN1 = prevPin1;
    if (prevPin2 === undefined) delete process.env.NEXUS_CREATOR_PIN2;
    else process.env.NEXUS_CREATOR_PIN2 = prevPin2;
    if (prevPwd === undefined) delete process.env.NEXUS_CREATOR_PASSWORD;
    else process.env.NEXUS_CREATOR_PASSWORD = prevPwd;
    fs.rmSync(tmp.dir, { recursive: true, force: true });
  }
});

test('sanitizeHudConfig uiMotionLevel, Creator brand identity sanitization, and brand_emblem 403 boundary', async () => {
  const systemHandler = require('../api/system');

  const motionDefault = Accounts.sanitizeHudConfig({});
  assert.equal(motionDefault.uiMotionLevel, '120hz-reactive');

  const motionBalanced = Accounts.sanitizeHudConfig({ uiMotionLevel: 'balanced' });
  assert.equal(motionBalanced.uiMotionLevel, 'balanced');

  const motionMinimal = Accounts.sanitizeHudConfig({ uiMotionLevel: 'minimal' });
  assert.equal(motionMinimal.uiMotionLevel, 'minimal');

  const motionInvalid = Accounts.sanitizeHudConfig({ uiMotionLevel: '999hz-fake' }, motionDefault);
  assert.equal(motionInvalid.uiMotionLevel, '120hz-reactive');

  const prefs = Accounts.sanitizePreferences({
    appDisplayName: 'NEXUS STUDIO CUSTOM',
    chatAssistantName: 'NOVA',
    chatAssistantAvatarUrl: '/assets/icon-192.png',
    voiceConfig: { voiceStyleMode: 'cloned' },
  });
  assert.equal(prefs.appDisplayName, 'NEXUS STUDIO CUSTOM');
  assert.equal(prefs.chatAssistantName, 'NOVA');
  assert.equal(prefs.chatAssistantAvatarUrl, '/assets/icon-192.png');
  assert.equal(prefs.voiceConfig.voiceStyleMode, 'cloned');

  const badAvatarPrefs = Accounts.sanitizePreferences({
    chatAssistantAvatarUrl: 'javascript:alert(1)',
  });
  assert.equal(badAvatarPrefs.chatAssistantAvatarUrl, '');

  const anonRes = createMockRes();
  await systemHandler({
    method: 'POST',
    url: '/api/system?action=brand_emblem',
    headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
    body: { appDisplayName: 'HACKED' },
  }, anonRes);
  assert.equal(anonRes.statusCode, 403);
});

