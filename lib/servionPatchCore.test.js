const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ServionPatch = require('./servionPatchCore');
const NerviyNative = require('./nerviyNativeAi');
const NeroVault = require('./neroKnowledgeVault');

test('servionPatchCore blocks secrets, auth handlers, firestore.rules, and traversal', () => {
  assert.equal(ServionPatch.validatePatchTarget('.env').ok, false);
  assert.equal(ServionPatch.validatePatchTarget('.env.local').ok, false);
  assert.equal(ServionPatch.validatePatchTarget('firestore.rules').ok, false);
  assert.equal(ServionPatch.validatePatchTarget('api-handlers/auth.js').ok, false);
  assert.equal(ServionPatch.validatePatchTarget('lib/accountsCore.js').ok, false);
  assert.equal(ServionPatch.validatePatchTarget('../secret.js').ok, false);
  assert.equal(ServionPatch.validatePatchTarget('node_modules/foo/index.js').ok, false);
  assert.equal(ServionPatch.validatePatchTarget('modules/release.apk').ok, false);
  assert.equal(ServionPatch.validatePatchTarget('styles.css').ok, true);
  assert.equal(ServionPatch.validatePatchTarget('modules/solarSystem.js').ok, true);
});

test('servionPatchCore diagnose -> require approval -> apply with backup -> revert', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'servion-patch-test-'));
  try {
    fs.mkdirSync(path.join(tmpRoot, 'modules'), { recursive: true });
    const target = path.join(tmpRoot, 'modules', 'demo.js');
    const originalCode = 'function demo() {\n  try { return 1; } catch {}\n}\nmodule.exports = demo;\n';
    fs.writeFileSync(target, originalCode, 'utf8');

    const diag = ServionPatch.diagnoseBugAndBuildPatch(
      { id: 'bug_1', title: 'Falha silenciosa em modules/demo.js', area: 'demo' },
      { baseRoot: tmpRoot }
    );
    assert.equal(diag.ok, true);
    assert.equal(diag.patch.file, 'modules/demo.js');
    assert.equal(diag.patch.autoPatchable, true);
    assert.match(diag.patch.diffText, /-catch \{\}/);

    // Must reject without explicit approval
    const denied = ServionPatch.applyApprovedPatch(diag.patch, { baseRoot: tmpRoot, approved: false });
    assert.equal(denied.ok, false);
    assert.equal(fs.readFileSync(target, 'utf8'), originalCode);

    // Apply with approval -> creates backup and passes node --check
    const applied = ServionPatch.applyApprovedPatch(diag.patch, { baseRoot: tmpRoot, approved: true });
    assert.equal(applied.ok, true);
    assert.ok(applied.backupId);
    assert.notEqual(fs.readFileSync(target, 'utf8'), originalCode);

    // Revert restores byte-for-byte original
    const reverted = ServionPatch.revertPatchBackup(
      { ...diag.patch, backupId: applied.backupId },
      { baseRoot: tmpRoot }
    );
    assert.equal(reverted.ok, true);
    assert.equal(fs.readFileSync(target, 'utf8'), originalCode);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('NerviyNative chat answers with real NeroVault & bug data and never echoes Entendi:', () => {
  const store = {
    lessons: [{ title: 'Teste real', pointsAdded: 12 }],
    plans: [],
    bugAgent: {
      agentName: 'QA',
      reports: [{ id: 'b1', status: 'open', severity: 'high', title: 'Header cortado', area: 'mobile', category: 'interface' }],
      notifiedIds: [],
    },
  };
  const vaultSummary = {
    totalFacts: 7,
    generalFacts: 6,
    adultFacts: 1,
    discoveredQueueCount: 15,
    totalDiscarded: 3,
    lastTopic: 'Buraco negro',
    recentFacts: [{ title: 'Buraco negro' }],
    eta: { nextTopic: 'Física quântica', queueEtaLabel: '~30 min' },
  };

  const outVault = NerviyNative.generateNativeChatReply(store, 'como está o aprendizado do NERO na internet?', { neroVault: vaultSummary });
  assert.doesNotMatch(outVault.reply, /^Entendi:/);
  assert.match(outVault.reply, /7/);
  assert.match(outVault.reply, /Buraco negro/);

  const outFollowUp = NerviyNative.generateNativeChatReply(store, 'responde minha pergunta', {
    neroVault: vaultSummary,
    history: [{ role: 'user', text: 'quais bugs estão abertos?' }],
  });
  assert.match(outFollowUp.reply, /Header cortado/);

  const outUnknown = NerviyNative.generateNativeChatReply(store, 'xyzqwert assunto aleatório', { neroVault: vaultSummary });
  assert.doesNotMatch(outUnknown.reply, /^Entendi:/);
});

test('NeroVault responds naturally without robotic note counts', () => {
  const records = [
    { title: 'Terra', topic: 'Terra', summary: 'Terceiro planeta do Sistema Solar.', sourceName: 'Wikipedia (PT)', sourceUrl: 'https://pt.wikipedia.org/wiki/Terra', contentTier: 'geral' },
  ];
  const greet = NeroVault.answerWithNeroLocal('oi', records);
  assert.doesNotMatch(greet.reply, /nota\(s\)|registro\(s\)/i);

  const learned = NeroVault.answerWithNeroLocal('o que vc ja aprendeu sobre a internet?', records);
  assert.match(learned.reply, /Terra/);
});
