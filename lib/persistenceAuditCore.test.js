const test = require('node:test');
const assert = require('node:assert/strict');
const Audit = require('./persistenceAuditCore');

test('PersistenceAuditCore classifies every NERVIY & KlyraTalk option cleanly across 3 tiers', () => {
  assert.ok(Audit.PERSISTENCE_CATALOG.length >= 25, 'catalog must audit all major app features');
  const ids = new Set();
  for (const item of Audit.PERSISTENCE_CATALOG) {
    assert.ok(item.id && !ids.has(item.id), `duplicate or missing id: ${item.id}`);
    ids.add(item.id);
    assert.ok(Audit.TIER_META[item.tier], `unknown tier for ${item.id}`);
    assert.ok(item.reason && item.reason.length >= 10, `missing plain explanation for ${item.id}`);
  }
  assert.ok(ids.has('auth_session_90d'));
  assert.ok(ids.has('kl_include_nsfw'));
  assert.ok(ids.has('kl_nexus_learning'));
  assert.ok(ids.has('secrets_keys'));
});

test('PersistenceAuditCore computes 100% score when cloud+local synced and detects secret leaks or pending writes', () => {
  const clean = Audit.auditPersistence({
    appState: { interfaceMode: 'nexus', activeModel: 'gemini-helium', memory: [], projects: [], disabledModules: [] },
    klyraPrefs: { includeNsfw: true, discoverMode: 'explore', lang: 'pt-BR', favoriteIds: [] },
    klyraSettings: { displayName: 'Fellipe', communityTier: 'adult_18', autoVoicePlay: true, pureMode: false, nexusEmotionLearning: true },
    cloudStatus: { signedIn: true, error: '' },
    sessionInfo: { userAuthenticated: true, sessionTtlDays: 90 },
    localVaultAvailable: true,
    hasPendingCloudWrites: false,
  });
  assert.equal(clean.secretsLeaked.length, 0);
  assert.equal(clean.pendingIds.length, 0);
  assert.equal(clean.scorePct, 100);

  const leaky = Audit.auditPersistence({
    appState: {},
    klyraPrefs: { apiKey: 'sk-LEAKED-123' },
    klyraSettings: {},
    cloudStatus: { signedIn: false, error: 'offline' },
    sessionInfo: { userAuthenticated: false, sessionTtlDays: 90 },
    localVaultAvailable: true,
    hasPendingCloudWrites: true,
  });
  assert.ok(leaky.secretsLeaked.length >= 1, 'must catch secret keys');
  assert.ok(leaky.pendingIds.length >= 10, 'must flag cloud items pending when signed out');
  assert.ok(leaky.scorePct < 50);
});

test('PersistenceAuditCore safe export strips secrets and validates round-trip JSON backup', () => {
  const snap = Audit.buildSafeExportSnapshot({
    appState: { interfaceMode: 'flock', activeModel: 'gemini-helium', memory: [{ id: '1', text: 'Fato' }], apiKey: 'SHOULD_STRIP' },
    klyraPrefs: { includeNsfw: true, discoverMode: 'explore', accessToken: 'SHOULD_STRIP' },
    klyraSettings: { displayName: 'Fellipe', password: 'SECRET', nexusEmotionLearning: true },
  });
  const json = JSON.stringify(snap);
  assert.ok(!json.includes('SHOULD_STRIP'));
  assert.ok(!json.includes('SECRET'));
  assert.equal(snap.klyraWorkspace.userSettingsSnapshot.displayName, 'Fellipe');

  const valid = Audit.validateImportSnapshot(json);
  assert.equal(valid.valid, true);
  assert.equal(valid.appWorkspace.interfaceMode, 'flock');
  assert.equal(valid.klyraWorkspace.includeNsfw, true);

  const invalid = Audit.validateImportSnapshot('{"foo":"bar"}');
  assert.equal(invalid.valid, false);
});
