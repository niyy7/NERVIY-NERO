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

test('bucketSystemErrorLogs preserves 21+ distinct errors without over-collapsing', () => {
  const logs = [];
  for (let i = 1; i <= 21; i += 1) {
    logs.push({
      id: `e-${i}`,
      category: i % 3 === 0 ? 'api' : 'runtime',
      module: i % 2 === 0 ? 'ChatCore' : 'NeuralNet',
      message: `Falha distinta numero ${i} ao processar modulo ${i}`,
      hint: `Endpoint /api/task/${i}`,
    });
  }
  // Add 2 exact duplicates to verify identical entries still aggregate count
  logs.push({ ...logs[0] });
  logs.push({ ...logs[0] });

  const buckets = Servion.bucketSystemErrorLogs(logs);
  assert.equal(buckets.length, 21);
  assert.equal(buckets[0].count, 3);
  assert.equal(buckets[1].count, 1);
});

test('extractInteractionMetrics computes latency and token breakdown safely', () => {
  const m = Servion.extractInteractionMetrics(
    { usage: { total_input_tokens: 180, total_output_tokens: 95, total_thought_tokens: 45, total_tokens: 320 } },
    Date.now() - 420,
    'gemini-3.5-flash-lite',
  );
  assert.equal(m.model, 'gemini-3.5-flash-lite');
  assert.ok(m.latencyMs >= 400);
  assert.equal(m.totalTokens, 320);
  assert.equal(m.inputTokens, 180);
  assert.equal(m.outputTokens, 95);
  assert.equal(m.thoughtTokens, 45);
});

test('auditAndResetUnverifiedIntelligence zeroes passive chat XP while preserving verified video lessons and cleans stale QA false positives', () => {
  const store = {
    version: 1,
    intelligenceAuditVersion: 1,
    profile: { ...Servion.createZeroedProfile(), intelligenceAuditVersion: 1, intelligencePoints: 172, generation: 2 },
    neuralModel: { ...Servion.createDefaultNeuralModel(), epoch: 5, accuracyPct: 70.18 },
    lessons: [
      { id: 'chat_fake', source: 'distilled_ai_success', verified: true, learned: true, title: 'Chat passivo', summary: 'Fake XP', skillGains: { codigo: 4 }, pointsAdded: 172 },
      { id: 'real_vid', source: 'tutorial_video', verified: true, learned: true, title: 'Blender Real', summary: 'Geometria PBR', skillGains: { codigo: 3.0 }, durationSec: 180 },
    ],
    videoSessions: [],
    plans: [],
    bugAgent: {
      agentName: 'Agente de Bugs',
      paused: false,
      reports: [
        { id: 'fp1', fingerprint: 'voice_sync:no_speech_api', title: 'Sem voz', status: 'open', occurrences: 12 },
        { id: 'fp2', fingerprint: 'profile_visibility:missing_profile_entry', title: 'Perfil oculto', status: 'open', occurrences: 9 },
        { id: 'real1', fingerprint: 'api_error:502_test', title: 'Erro 502 real', status: 'open', occurrences: 45 },
      ],
    },
  };

  const res = Servion.auditAndResetUnverifiedIntelligence(store);
  assert.equal(res.resetPerformed, true);
  assert.equal(store.intelligenceAuditVersion, 2);
  // Only real video lesson remains
  assert.equal(store.lessons.length, 1);
  assert.equal(store.lessons[0].source, 'tutorial_video');
  assert.ok(store.profile.intelligencePoints < 100);
  // Stale QA false positives purged; real bug preserved & capped
  assert.equal(store.bugAgent.reports.length, 1);
  assert.equal(store.bugAgent.reports[0].fingerprint, 'api_error:502_test');
  assert.equal(store.bugAgent.reports[0].occurrences, 12);
});

test('upsertBugReport with fromSweep=true does not inflate occurrences on repeated sweeps', () => {
  const store = Servion.createDefaultStore();
  Servion.upsertBugReport(store, {
    category: 'api_error',
    area: 'Chat',
    title: 'Erro real unico',
    fingerprint: 'sys_err:unique_1',
    occurrences: 3,
    fromSweep: true,
  });
  const second = Servion.upsertBugReport(store, {
    category: 'api_error',
    area: 'Chat',
    title: 'Erro real unico',
    fingerprint: 'sys_err:unique_1',
    occurrences: 3,
    fromSweep: true,
  });
  assert.equal(second.occurrences, 3);
});

