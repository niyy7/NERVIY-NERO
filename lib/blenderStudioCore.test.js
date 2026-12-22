const test = require('node:test');
const assert = require('node:assert/strict');
const BlenderStudioCore = require('./blenderStudioCore');

test('Performance View presets adapt honestly for software WebGL, Galaxy M55 5G, and RedMagic 12 Pro', () => {
  const sw = BlenderStudioCore.getPerformanceConfig('AUTO', { isSoftwareWebGL: true });
  assert.equal(sw.resolvedMode, 'ECO');
  assert.equal(sw.shadowMap, false);
  assert.ok(sw.maxPixelRatio <= 1.0);

  const m55 = BlenderStudioCore.getPerformanceConfig('AUTO', { deviceHint: 'Samsung Galaxy M55 5G' });
  assert.equal(m55.resolvedMode, 'BALANCED');

  const rm12 = BlenderStudioCore.getPerformanceConfig('AUTO', { deviceHint: 'RedMagic 12 Pro' });
  assert.equal(rm12.resolvedMode, 'HIGH_QUALITY');
  assert.equal(rm12.shadowMap, true);
});

test('Arvion 3D operation planner builds composite assets and flags destructive commands', () => {
  const swordPlan = BlenderStudioCore.buildArvionOperationPlan('Arvion, crie uma espada futurista 3D, com lâmina energética azul e materiais metálicos');
  assert.equal(swordPlan.assetKind, 'sword');
  assert.ok(swordPlan.parts.length >= 5);
  assert.equal(swordPlan.requiresDestructiveConfirmation, false);
  assert.match(swordPlan.bpyScript, /import bpy/);

  const clearPlan = BlenderStudioCore.buildArvionOperationPlan('Limpar tudo e criar cristal roxo');
  assert.equal(clearPlan.requiresDestructiveConfirmation, true);
  assert.equal(clearPlan.operations[0].action, 'clear_scene');
  assert.equal(clearPlan.operations[0].destructive, true);

  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'delete_object' }).requiresConfirmation, true);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'create_mesh' }).requiresConfirmation, false);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'rm_rf_system' }).valid, false);
});

test('Project conflict detection catches diverging revisions and recommends backup snapshot', () => {
  const conflict = BlenderStudioCore.detectProjectConflict(
    { name: 'espada.blend', revision: 2, sha256: 'aaa111', updatedAt: 1000 },
    { name: 'espada.blend', revision: 4, sha256: 'bbb222', updatedAt: 2000 },
  );
  assert.equal(conflict.hasConflict, true);
  assert.equal(conflict.status, 'conflict');
  assert.ok(conflict.recommendedActions.includes('create_backup_snapshot'));

  const synced = BlenderStudioCore.detectProjectConflict(
    { name: 'espada.blend', revision: 4, sha256: 'bbb222', updatedAt: 2000 },
    { name: 'espada.blend', revision: 4, sha256: 'bbb222', updatedAt: 2000 },
  );
  assert.equal(synced.hasConflict, false);
  assert.equal(synced.status, 'in_sync');
});

test('Phase 1 Compatibility Audit includes all 6 mandatory sections', () => {
  const audit = BlenderStudioCore.getPhase1AuditReport();
  assert.equal(audit.sections.length, 6);
  assert.match(audit.blenderTarget, /5\.3\.0 Alpha/);
});

test('Bridge token, loopback guard, rigging allowlist, and real deterministic self-checks work honestly', () => {
  const tok = BlenderStudioCore.generatePairingToken(20);
  assert.equal(tok.length, 20);
  assert.equal(BlenderStudioCore.isSafeLocalBridgeUrl('http://127.0.0.1:8765'), true);
  assert.equal(BlenderStudioCore.isSafeLocalBridgeUrl('https://remote.site:8765'), false);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'add_armature' }).valid, true);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'viewport_capture' }).valid, true);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'run_custom_python_script' }).valid, false);

  const offlineCap = BlenderStudioCore.evaluateBridgeCapabilityStatus({ bridgeOnline: false, androidNative: false, webglAvailable: true });
  assert.equal(offlineCap.find((c) => c.id === 'blender_bridge').status, 'OFFLINE');
  assert.equal(offlineCap.find((c) => c.id === 'android_apk_ipc').status, 'NOT_SUPPORTED');

  const verify = BlenderStudioCore.runStudioVerificationChecks({ bridgeOnline: false, androidNative: false, webglAvailable: true });
  assert.ok(verify.total >= 7);
  assert.equal(verify.passed, verify.total);
  assert.equal(verify.failed, 0);

  const swordPlan = BlenderStudioCore.buildArvionOperationPlan('espada futurista azul');
  const batch = BlenderStudioCore.buildOptimizedBlenderBatch(swordPlan);
  assert.equal(batch.requiresDestructiveConfirmation, false);
  assert.ok(batch.commands.length >= 10);
  assert.equal(batch.commands[0].action, 'organize_collection');
  assert.ok(batch.commands.some((c) => c.action === 'create_mesh' && Array.isArray(c.params?.location)));
  assert.ok(batch.commands.some((c) => c.action === 'set_material' && c.params?.metalness >= 0.8));

  assert.deepEqual(BlenderStudioCore.BRIDGE_STATES, ['STANDBY', 'CONNECTING', 'CONNECTED', 'PROCESSING', 'ERROR', 'OFFLINE']);
  assert.equal(BlenderStudioCore.normalizeBridgeState('connected'), 'CONNECTED');
  assert.equal(BlenderStudioCore.normalizeBridgeState('bogus'), 'STANDBY');
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'inspect_scene' }).valid, true);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'edit_mesh' }).valid, true);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'set_render_config' }).valid, true);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'batch_commands' }).valid, true);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'remove_modifier' }).requiresConfirmation, true);
  assert.equal(BlenderStudioCore.validateBlenderCommand({ action: 'save_blend' }, { targetExists: true }).requiresConfirmation, true);
});

