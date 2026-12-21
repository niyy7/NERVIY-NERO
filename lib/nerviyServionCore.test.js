const test = require('node:test');
const assert = require('node:assert/strict');
const Servion = require('./nerviyServionCore');
const OrionCore = require('./orionCore');

test('createZeroedProfile starts strictly at 0 with all 6 skills zeroed', () => {
  const p = Servion.createZeroedProfile();
  assert.equal(p.intelligencePoints, 0);
  assert.equal(p.generation, 0);
  assert.equal(p.percent, 0);
  for (const key of ['falar', 'homework', 'codigo', 'leitura', 'planejamento', 'ideias']) {
    assert.ok(p.skills[key]);
    assert.equal(p.skills[key].value, 0);
    assert.equal(p.skills[key].delta, 0);
  }
});

test('applyVerifiedLesson only awards points when verified and learned, and scrubs secrets/emails', () => {
  const store = {
    version: 1,
    profile: Servion.createZeroedProfile(),
    lessons: [],
    videoSessions: [],
    plans: [],
    bugAgent: { agentName: 'Agente de Bugs', paused: false, reports: [] },
  };

  // Unverified or unlearned must NOT increment intelligence
  const skipped = Servion.applyVerifiedLesson(store, {
    sourceType: 'video',
    title: 'Teste sem aprendizado',
    summary: 'Nada verificado',
    skillKey: 'codigo',
    pointsAwarded: 50,
    learned: false,
    verified: true,
  });
  assert.equal(skipped.applied, false);
  assert.equal(store.profile.intelligencePoints, 0);

  // Verified lesson increments points and scrubs PII/tokens
  const fakeKey = 'sk-' + 'proj-abcdefghijklmnopqrstuvwxyz123456';
  const applied = Servion.applyVerifiedLesson(store, {
    source: 'distilled_ai_success',
    title: 'Arquitetura segura ' + fakeKey,
    summary: 'Contato fellipealvesdossantosreidelas@gmail.com e token ' + fakeKey,
    extraTip: 'Valide sempre em branch separada.',
    skillGains: { codigo: 2.5, planejamento: 1.0 },
    learned: true,
    verified: true,
  });
  assert.equal(applied.applied, true);
  assert.equal(store.profile.intelligencePoints, 21);
  assert.ok(store.profile.skills.codigo.value > 0);
  assert.equal(store.lessons[0].summary.includes('fellipealvesdossantosreidelas@gmail.com'), false);
  assert.equal(store.lessons[0].summary.includes(fakeKey), false);
});

test('upsertBugReport tracks occurrences, persisting/resolved state, and GitHub guard fixPrompt', () => {
  const store = {
    version: 1,
    profile: Servion.createZeroedProfile(),
    lessons: [],
    videoSessions: [],
    plans: [],
    bugAgent: { agentName: 'Sentinela QA', paused: false, reports: [] },
  };

  const first = Servion.upsertBugReport(store, {
    category: 'voice_sync',
    area: 'Voz & Chat',
    title: 'Atraso na sincronia de voz',
    description: 'Texto terminou antes da voz.',
    evidence: 'Atraso: 3.4s',
    fingerprint: 'voice_sync:lag_test',
  });
  assert.equal(first.status, 'open');
  assert.equal(first.occurrences, 1);
  assert.match(first.fixPrompt, /GITHUB_RULES_GUARD\.md/);
  assert.match(first.fixPrompt, /Sentinela QA/);

  const second = Servion.upsertBugReport(store, {
    category: 'voice_sync',
    area: 'Voz & Chat',
    title: 'Atraso na sincronia de voz',
    description: 'Texto terminou antes da voz.',
    evidence: 'Atraso: 4.1s',
    fingerprint: 'voice_sync:lag_test',
  });
  assert.equal(second.id, first.id);
  assert.equal(second.occurrences, 2);
  assert.equal(second.status, 'persisting');
});

test('validateBackupBundle accepts both NERVIY-NERO and legacy NEXUS-ORION bundles', () => {
  const legacy = OrionCore.validateBackupBundle({ app: 'NEXUS-ORION', version: '1.0.9', conversations: [] });
  const modern = OrionCore.validateBackupBundle({ app: 'NERVIY-NERO', version: '2.0.0', conversations: [], servion: {}, bugAgent: {} });
  assert.equal(legacy.valid, true);
  assert.equal(modern.valid, true);
  assert.ok(modern.sections.includes('servion'));
  assert.ok(modern.sections.includes('bugAgent'));
});

test('upsertBugReport accepts security/console categories and getPublicOverview omits in-app GitHub banner', () => {
  const store = {
    version: 1,
    profile: Servion.createZeroedProfile(),
    lessons: [],
    videoSessions: [],
    plans: [],
    bugAgent: { agentName: 'Agente QA', paused: false, reports: [] },
    githubTarget: { owner: 'niyy7', repo: 'NERVIY-NERO', visibility: 'private', defaultBranch: 'main' },
  };
  const secBug = Servion.upsertBugReport(store, {
    category: 'security',
    severity: 'critical',
    area: 'Segurança / Exposição',
    title: 'Token exposto no localStorage',
    description: 'Chave encontrada em armazenamento local.',
    fingerprint: 'security:storage_test',
  });
  assert.equal(secBug.category, 'security');
  assert.equal(secBug.severity, 'critical');
  const ov = Servion.getPublicOverview(store, { isCreator: true });
  assert.equal(ov.creatorGuardNote, null);
});
