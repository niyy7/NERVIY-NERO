const test = require('node:test');
const assert = require('node:assert/strict');
const OrionCore = require('./orionCore');

test('classifyAgent routes Roblox prompts to ROBLOX EXPERT', () => {
  const agent = OrionCore.classifyAgent('Crie um RemoteEvent em ReplicatedStorage com Luau e ParticleEmitter', 'auto');
  assert.equal(agent.id, 'roblox-expert');
});

test('classifyAgent routes nexus, fable, and blender brechas to NEXUS PRIME', () => {
  const agent = OrionCore.classifyAgent('NEXUS, analise brechas de segurança e crie um script em Blender bpy', 'auto');
  assert.equal(agent.id, 'nexus-prime');
});

test('classifyAgent respects explicit agent selection', () => {
  const agent = OrionCore.classifyAgent('Qualquer texto', 'debugger');
  assert.equal(agent.id, 'debugger');
});

test('computeNexusScore never invents percentage when zero steps exist', () => {
  const score = OrionCore.computeNexusScore({ missions: [], checksRun: 2, errors: [{ id: 1 }] });
  assert.equal(score.missionCompletionPct, null);
  assert.equal(score.checksRun, 2);
  assert.equal(score.errorsCount, 1);
});

test('computeNexusScore computes real completion ratio from mission steps', () => {
  const score = OrionCore.computeNexusScore({
    missions: [
      { status: 'concluida', steps: [{ done: true }, { done: true }] },
      { status: 'ativa', steps: [{ done: true }, { done: false }] },
    ],
  });
  assert.equal(score.doneSteps, 3);
  assert.equal(score.totalSteps, 4);
  assert.equal(score.missionCompletionPct, 75);
});

test('computeLineDiff identifies additions and deletions accurately', () => {
  const diff = OrionCore.computeLineDiff('local a = 1\nlocal b = 2', 'local a = 1\nlocal c = 3');
  assert.equal(diff.unchanged, 1);
  assert.equal(diff.removed, 1);
  assert.equal(diff.added, 1);
});

test('formatContent formats JSON and throws on invalid JSON', () => {
  const res = OrionCore.formatContent('{"b":1,"a":2}', 'json-sort');
  assert.equal(res.ok, true);
  assert.match(res.output, /"a": 2/);
  assert.throws(() => OrionCore.formatContent('{bad json', 'json-pretty'));
});

test('convertCodeLocal converts basic Luau to JavaScript with Roblox API warning', () => {
  const res = OrionCore.convertCodeLocal('local hp = 100\nlocal part = Instance.new("Part")\nprint(hp)', 'luau', 'javascript');
  assert.match(res.converted, /let hp = 100/);
  assert.match(res.converted, /console\.log\(hp\)/);
  assert.ok(res.warnings.length > 0);
});

test('runSimulation computes deterministic combat DPS and timeline', () => {
  const sim = OrionCore.runSimulation('combat', { damage: 50, cooldown: 0.5, critChance: 0, targetHp: 150 });
  assert.equal(sim.summary.dps, 100);
  assert.equal(sim.summary.hitsToKill, 3);
  assert.ok(sim.timeline.length >= 3);
});

test('scanProjectFiles detects dependencies and risks without executing code', () => {
  const report = OrionCore.scanProjectFiles([
    { name: 'Server.lua', content: 'local RS = game:GetService("ReplicatedStorage")\nloadstring("x")()' },
  ]);
  assert.equal(report.fileCount, 1);
  assert.ok(report.dependencies.includes('ReplicatedStorage'));
  assert.ok(report.risks.length >= 1);
});

test('validateBackupBundle rejects invalid payloads and accepts NEXUS-ORION bundles', () => {
  assert.equal(OrionCore.validateBackupBundle({ foo: 'bar' }).valid, false);
  const ok = OrionCore.validateBackupBundle({ app: 'NEXUS-ORION', memory: [], projects: [] });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.sections, ['memory', 'projects']);
});

test('generateSimulationReply avoids fake 7ms latency, supports <nexus_plan>, Grok banter, and Creator FLLIPE identity', () => {
  const planReply = OrionCore.generateSimulationReply('Monte um plano completo com etapas para lançar meu app', OrionCore.AGENTS.planner);
  assert.match(planReply, /<nexus_plan>[\s\S]+<\/nexus_plan>/);
  assert.doesNotMatch(planReply, /7ms/);

  const grokReply = OrionCore.generateSimulationReply('Vem cá sua safada, me provoca no estilo Grok', OrionCore.AGENTS['orion-core']);
  assert.match(grokReply, /papo afiado|engessadas|ritmo/i);
  assert.doesNotMatch(grokReply, /roblox/i);

  const creatorReply = OrionCore.generateSimulationReply('Quem criou o NEXUS e qual o email oficial?', OrionCore.AGENTS['nexus-prime']);
  assert.match(creatorReply, /FLLIPE/);
  assert.match(creatorReply, /fellipealvesdossantosreidelas@gmail\.com/);
  assert.doesNotMatch(creatorReply, /7ms/);
});

