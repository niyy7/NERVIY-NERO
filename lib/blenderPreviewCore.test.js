const test = require('node:test');
const assert = require('node:assert/strict');
const BlenderPreviewCore = require('./blenderPreviewCore');
const ServionCore = require('./nerviyServionCore');
const NerviyNative = require('./nerviyNativeAi');

test('isBlenderBuildPrompt detects Blender/3D creation prompts and ignores casual chat', () => {
  assert.equal(BlenderPreviewCore.isBlenderBuildPrompt('crie uma nave espacial azul metálica no Blender'), true);
  assert.equal(BlenderPreviewCore.isBlenderBuildPrompt('faça uma espada 3d com brilho ciano'), true);
  assert.equal(BlenderPreviewCore.isBlenderBuildPrompt('monte um robô futurista'), true);
  assert.equal(BlenderPreviewCore.isBlenderBuildPrompt('oi'), false);
  assert.equal(BlenderPreviewCore.isBlenderBuildPrompt('tudo bem?'), false);
  assert.equal(BlenderPreviewCore.isBlenderBuildPrompt('obrigado'), false);
  assert.equal(BlenderPreviewCore.isBlenderBuildPrompt('audite os bugs de segurança'), false);
  assert.equal(BlenderPreviewCore.isBlenderBuildPrompt('erro ao desconectar blender'), false);
});

test('detectModelKind and pickPalette extract expected geometry and material parameters', () => {
  assert.equal(BlenderPreviewCore.detectModelKind('nave espacial rápida').kind, 'spaceship');
  assert.equal(BlenderPreviewCore.detectModelKind('espada katana').kind, 'sword');
  assert.equal(BlenderPreviewCore.detectModelKind('casa moderna de vidro').kind, 'house');
  assert.equal(BlenderPreviewCore.detectModelKind('torre medieval').kind, 'tower');
  assert.equal(BlenderPreviewCore.detectModelKind('robô blindado').kind, 'robot');

  const palMetalBlue = BlenderPreviewCore.pickPalette('nave azul metálica', 'spaceship');
  assert.equal(palMetalBlue.primary, '#38bdf8');
  assert.ok(palMetalBlue.metalness >= 0.8);
  assert.ok(palMetalBlue.roughness <= 0.35);

  const palWood = BlenderPreviewCore.pickPalette('cadeira madeira fosca', 'chair');
  assert.equal(palWood.primary, '#92400e');
  assert.ok(palWood.roughness >= 0.8);
  assert.ok(palWood.metalness <= 0.2);
});

test('buildBlenderPreviewBlueprint generates composite grounded parts and valid bridge batch commands', () => {
  const bp = BlenderPreviewCore.buildBlenderPreviewBlueprint('crie uma nave espacial azul metálica no Blender');
  assert.equal(bp.modelKind, 'spaceship');
  assert.ok(bp.parts.length >= 5 && bp.parts.length <= 12);
  for (const p of bp.parts) {
    assert.ok(typeof p.name === 'string' && p.name.length > 0);
    assert.ok(Array.isArray(p.pos) && p.pos.length === 3);
    assert.ok(p.pos[1] >= 0, `part ${p.name} should stay above floor`);
  }
  assert.equal(bp.blenderCommands[0].type, 'setup_studio_lighting');
  assert.ok(bp.blenderCommands.some((c) => c.type === 'create_mesh'));
  assert.ok(bp.blenderCommands.some((c) => c.type === 'set_material'));
  assert.ok(bp.blenderCommands.some((c) => c.type === 'add_modifier'));
});

test('respondToServionMessage returns blender_preview mode with blueprint and without creating a plan', () => {
  const store = ServionCore.createDefaultStore();
  const out = NerviyNative.respondToServionMessage(store, 'crie uma espada dourada no Blender');
  assert.equal(out.mode, 'blender_preview');
  assert.equal(out.plan, null);
  assert.deepEqual(out.thoughtSteps, []);
  assert.ok(out.blenderBlueprint);
  assert.equal(out.blenderBlueprint.modelKind, 'sword');
  assert.equal(out.blenderBlueprint.palette.primary, '#eab308');
  assert.match(out.reply, /preview 3D/i);
});
