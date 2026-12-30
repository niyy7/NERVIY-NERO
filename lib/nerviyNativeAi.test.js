const test = require('node:test');
const assert = require('node:assert/strict');
const ServionCore = require('./nerviyServionCore');
const NerviyNative = require('./nerviyNativeAi');

function createTestStore() {
  return ServionCore.createDefaultStore();
}

test('generateNativePlan runs locally with nerviy-core-v2 and targets open bugs without Gemini', () => {
  const store = createTestStore();
  ServionCore.upsertBugReport(store, {
    category: 'security',
    severity: 'critical',
    area: 'Auth & Links',
    title: 'Link externo sem noopener',
    fingerprint: 'security:tabnabbing_test',
  });
  ServionCore.upsertBugReport(store, {
    category: 'api_error',
    severity: 'high',
    area: 'API / Logs',
    title: 'Rota retornou erro 502',
    fingerprint: 'api_error:502_test',
  });

  const out = NerviyNative.generateNativePlan(store, 'Audite os bugs e corrija segurança e API no app todo');
  assert.equal(out.metrics.model, 'nerviy-core-v2');
  assert.ok(out.metrics.latencyMs >= 1);
  assert.ok(out.metrics.totalTokens > 20);
  assert.equal(out.targetBugIds.length, 2);
  assert.equal(out.githubSafe, true);
  assert.match(out.reply, /NERVIY Core/i);
  assert.ok(out.planSteps.length >= 3);
});

test('trainAndExecutePlan resolves bugs, advances training epoch/accuracy, and awards verified XP', () => {
  const store = createTestStore();
  const b1 = ServionCore.upsertBugReport(store, {
    category: 'interface',
    severity: 'medium',
    area: 'Rede Neural',
    title: 'Letras borradas ao diminuir zoom',
    fingerprint: 'ui:zoom_blur',
  });
  const b2 = ServionCore.upsertBugReport(store, {
    category: 'api_error',
    severity: 'high',
    area: 'Sistema',
    title: 'Desencontro entre 11 e 21 erros',
    fingerprint: 'api:sync_21',
  });

  const plan = {
    id: 'plan_test_exec',
    prompt: 'Corrija todos os bugs de zoom e sincronização no app todo',
    planTitle: 'Plano NERVIY · Correção Global',
    planSteps: ['Corrigir textos em screen-space', 'Sincronizar 21 logs no Agente QA'],
    targetBugIds: [b1.id, b2.id],
    targetDomains: ['interface', 'api_error'],
    suggestedBranch: 'fix/ui-sync',
  };

  const execRes = NerviyNative.trainAndExecutePlan(store, plan, {
    verifiedProbePassIds: [b1.id, b2.id],
  });
  assert.equal(execRes.ok, true);
  assert.equal(execRes.plan.status, 'executed');
  assert.equal(execRes.resolvedBugIds.length, 2);
  assert.equal(execRes.remainingOpen, 0);
  assert.ok(execRes.pointsAdded > 0);
  assert.equal(store.neuralModel.epoch, 1);
  assert.ok(store.neuralModel.accuracyPct > 54.0);
  assert.ok(store.neuralModel.loss < 0.68);
  assert.ok(store.neuralModel.learnedPatterns.length >= 1);
  assert.equal(store.lessons.length, 1);
  assert.equal(store.lessons[0].sourceModel, 'nerviy-core-v2');
});

test('analyzeMediaChunkNative and finalizeMediaTrainingNative train NERVIY without Gemini', () => {
  const store = createTestStore();
  const chunk = NerviyNative.analyzeMediaChunkNative(store, {
    frames: [{ dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(16000) }],
    startSec: 0,
    endSec: 20,
    attempt: 1,
    title: 'Tutorial Blender PBR',
    note: 'Shader metalico e bevel',
    clientClarityScore: 84,
  });
  assert.equal(chunk.understood, true);
  assert.equal(chunk.needsRewind, false);
  assert.equal(chunk.metrics.model, 'nerviy-core-v2');

  const fin = NerviyNative.finalizeMediaTrainingNative(store, {
    title: 'Tutorial Blender PBR',
    source: 'tutorial_video',
    durationSec: 120,
    rewindCount: 0,
    chunkNotes: [{ observedSummary: chunk.observedSummary, understood: true, clarityScore: 84 }],
  });
  assert.equal(fin.learned, true);
  assert.ok(fin.applied.pointsAdded > 0);
  assert.ok(store.neuralModel.epoch >= 1);

  const honestNoTelemetry = NerviyNative.analyzeMediaChunkNative(store, {
    frames: [{ dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(20000) }],
    startSec: 0,
    endSec: 15,
    attempt: 1,
    title: 'Vídeo sem telemetria',
  });
  assert.equal(honestNoTelemetry.analysisMode, 'metadata_only');
  assert.equal(honestNoTelemetry.understood, false);
  assert.equal(honestNoTelemetry.needsRewind, true);
});

test('trainAndExecutePlan grants 0 XP when zero real bugs are resolved (no empty chat inflation)', () => {
  const store = createTestStore();
  const plan = {
    id: 'plan_empty_chat',
    prompt: 'Ola',
    planTitle: 'Conversa simples',
    planSteps: ['Responder mensagem'],
    targetBugIds: [],
    targetDomains: ['general'],
  };
  const execRes = NerviyNative.trainAndExecutePlan(store, plan);
  assert.equal(execRes.ok, true);
  assert.equal(execRes.resolvedBugIds.length, 0);
  assert.equal(execRes.pointsAdded, 0);
  assert.equal(store.profile.intelligencePoints, 0);
});

test('respondToServionMessage replies naturally to casual greetings without plans or repeated bug alerts', () => {
  const store = createTestStore();
  const urgent = ServionCore.upsertBugReport(store, {
    category: 'security',
    severity: 'critical',
    area: 'Auth',
    title: 'Cabeçalho CSP ausente',
    fingerprint: 'sec:csp_missing_chat_test',
  });

  const first = NerviyNative.respondToServionMessage(store, 'oi');
  assert.equal(first.mode, 'chat');
  assert.equal(first.plan, null);
  assert.deepEqual(first.thoughtSteps, []);
  assert.doesNotMatch(first.reply, /Aprovar Plano|Diagnóstico do modelo próprio/i);
  assert.match(first.alertNotice, /Agente de Bugs/i);
  assert.ok(first.newlyNotifiedBugIds.includes(urgent.id));

  // Second casual greeting must NOT repeat the same alert once notified
  const second = NerviyNative.respondToServionMessage(store, 'tudo bem?', {
    notifiedBugIds: first.newlyNotifiedBugIds,
  });
  assert.equal(second.mode, 'chat');
  assert.equal(second.plan, null);
  assert.equal(second.alertNotice, '');

  const third = NerviyNative.respondToServionMessage(store, 'obrigado');
  assert.equal(third.mode, 'chat');
  assert.equal(third.plan, null);
  assert.equal(third.alertNotice, '');

  // Explicit audit request MUST switch to plan mode
  const audit = NerviyNative.respondToServionMessage(store, 'Audite os bugs e gere um plano de correção');
  assert.equal(audit.mode, 'plan');
  assert.ok(Array.isArray(audit.planSteps) && audit.planSteps.length >= 3);
  assert.ok(audit.targetBugIds.includes(urgent.id));
});

test('syncClientOpenReportsIntoStore feeds live client bugs into trainAndExecutePlan with accurate before/after counts', () => {
  const store = createTestStore();
  const clientOpenReports = [
    {
      id: 'bug_cli_1',
      fingerprint: 'interface:overflow_mobile_card',
      category: 'interface',
      severity: 'medium',
      area: 'Layout',
      title: 'Card com overflow horizontal',
      occurrences: 2,
      status: 'open',
    },
  ];
  const plan = {
    id: 'plan_cli_sync',
    prompt: 'Corrigir layout e bugs do app todo',
    planTitle: 'Plano NERVIY · Layout',
    planSteps: ['Aplicar correção DOM e rodar varredura QA'],
    targetBugIds: [],
    targetDomains: ['interface'],
  };
  const out = NerviyNative.trainAndExecutePlan(store, plan, {
    clientOpenReports,
    domFixesApplied: 2,
  });
  assert.equal(out.ok, true);
  assert.equal(out.beforeOpenCount, 1);
  assert.equal(out.afterOpenCount, 1);
  assert.equal(out.queuedForRetestIds.length, 1);
  assert.equal(out.resolvedBugIds.length, 0);
  assert.equal(out.domFixesCount, 2);
  assert.match(out.summaryText, /aguardando reteste/i);
  assert.match(out.summaryText, /2.*DOM/i);
});


test('respondToServionMessage replies naturally to casual greetings without plans or repeated bug alerts', () => {
  const store = createTestStore();
  const urgent = ServionCore.upsertBugReport(store, {
    category: 'security',
    severity: 'critical',
    area: 'Auth',
    title: 'Cabeçalho CSP ausente',
    fingerprint: 'sec:csp_missing_chat_test',
  });

  const first = NerviyNative.respondToServionMessage(store, 'oi');
  assert.equal(first.mode, 'chat');
  assert.equal(first.plan, null);
  assert.deepEqual(first.thoughtSteps, []);
  assert.doesNotMatch(first.reply, /Aprovar Plano|Diagnóstico do modelo próprio/i);
  assert.match(first.alertNotice, /Agente de Bugs/i);
  assert.ok(first.newlyNotifiedBugIds.includes(urgent.id));

  // Second casual greeting must NOT repeat the same alert once notified
  const second = NerviyNative.respondToServionMessage(store, 'tudo bem?', {
    notifiedBugIds: first.newlyNotifiedBugIds,
  });
  assert.equal(second.mode, 'chat');
  assert.equal(second.plan, null);
  assert.equal(second.alertNotice, '');

  const third = NerviyNative.respondToServionMessage(store, 'obrigado');
  assert.equal(third.mode, 'chat');
  assert.equal(third.plan, null);
  assert.equal(third.alertNotice, '');

  // Explicit audit request MUST switch to plan mode
  const audit = NerviyNative.respondToServionMessage(store, 'Audite os bugs e gere um plano de correção');
  assert.equal(audit.mode, 'plan');
  assert.ok(Array.isArray(audit.planSteps) && audit.planSteps.length >= 3);
  assert.ok(audit.targetBugIds.includes(urgent.id));
});

test('syncClientOpenReportsIntoStore feeds live client bugs into trainAndExecutePlan with accurate before/after counts', () => {
  const store = createTestStore();
  const clientOpenReports = [
    {
      id: 'bug_cli_1',
      fingerprint: 'interface:overflow_mobile_card',
      category: 'interface',
      severity: 'medium',
      area: 'Layout',
      title: 'Card com overflow horizontal',
      occurrences: 2,
      status: 'open',
    },
  ];
  const plan = {
    id: 'plan_cli_sync',
    prompt: 'Corrigir layout e bugs do app todo',
    planTitle: 'Plano NERVIY · Layout',
    planSteps: ['Aplicar correção DOM e rodar varredura QA'],
    targetBugIds: [],
    targetDomains: ['interface'],
  };
  const out = NerviyNative.trainAndExecutePlan(store, plan, {
    clientOpenReports,
    domFixesApplied: 2,
  });
  assert.equal(out.ok, true);
  assert.equal(out.beforeOpenCount, 1);
  assert.equal(out.afterOpenCount, 1);
  assert.equal(out.queuedForRetestIds.length, 1);
  assert.equal(out.resolvedBugIds.length, 0);
  assert.equal(out.domFixesCount, 2);
  assert.match(out.summaryText, /aguardando reteste/i);
});

test('trainAndExecutePlan never auto-resolves bugs without real probe verification and caps batch to 2', () => {
  const store = createTestStore();
  const ids = [];
  for (let i = 1; i <= 5; i += 1) {
    const b = ServionCore.upsertBugReport(store, {
      category: 'interface',
      severity: 'medium',
      area: 'UI',
      title: `Bug de teste #${i}`,
      fingerprint: `ui:cap_test_${i}`,
    });
    ids.push(b.id);
  }
  const plan = {
    id: 'plan_cap_test',
    prompt: 'Corrija todos os bugs da UI',
    planTitle: 'Plano NERVIY · UI',
    planSteps: ['Aplicar correção', 'Reverificar'],
    targetBugIds: ids,
    targetDomains: ['interface'],
  };
  const outUnverified = NerviyNative.trainAndExecutePlan(store, plan);
  assert.equal(outUnverified.ok, true);
  assert.equal(outUnverified.resolvedBugIds.length, 0);
  assert.equal(outUnverified.queuedForRetestIds.length, 2);
  assert.equal(outUnverified.remainingOpen, 5);

  const outVerified = NerviyNative.trainAndExecutePlan(store, plan, { verifiedProbePassIds: ids });
  assert.equal(outVerified.resolvedBugIds.length, 2);
  assert.equal(outVerified.remainingOpen, 3);
});
