const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ToolRegistry = require('./nexusToolRegistry');
const MemoryEvolution = require('./nexusMemoryEvolution');
const ReasoningCore = require('./nexusReasoningCore');
const TaskEngine = require('./nexusTaskEngine');
const ModelRouter = require('./modelRouterCore');

test('nexusToolRegistry enforces RBAC, redacts secrets, and gates external/destructive tools with approval', () => {
  const regularUser = { id: 'u1', username: 'user1', isCreator: false };
  const creatorUser = { id: 'c1', username: 'cane_wyizard', email: 'fellipealvesdossantosreidelas@gmail.com', isCreator: true };

  // Creator-only tool denied to regular user
  const deniedCreatorTool = ToolRegistry.authorizeToolInvocation({
    toolName: 'repo_inspect',
    args: { path: 'server.js' },
    currentUser: regularUser,
  });
  assert.equal(deniedCreatorTool.allowed, false);
  assert.equal(deniedCreatorTool.statusCode, 403);

  // Read-only tool allowed for creator
  const allowedRead = ToolRegistry.authorizeToolInvocation({
    toolName: 'system_diagnostics',
    args: {},
    currentUser: creatorUser,
  });
  assert.equal(allowedRead.allowed, true);

  // External/destructive tool requires human approval
  const destructiveArgs = { action: 'clear_scene', token: 'sk-' + 'secret-12345678901234567890' };
  const gated = ToolRegistry.authorizeToolInvocation({
    toolName: 'blender_destructive_op',
    args: destructiveArgs,
    currentUser: regularUser,
  });
  assert.equal(gated.allowed, false);
  assert.equal(gated.requiresApproval, true);
  assert.ok(gated.approval?.id);

  // Approval cannot be decided by another non-creator user
  const wrongDecider = ToolRegistry.decideApprovalRequest({
    approvalId: gated.approval.id,
    approved: true,
    actorUser: { id: 'u2', isCreator: false },
  });
  assert.equal(wrongDecider.ok, false);

  // Owner approves -> now authorized with matching validated args
  const okDecide = ToolRegistry.decideApprovalRequest({
    approvalId: gated.approval.id,
    approved: true,
    actorUser: regularUser,
  });
  assert.equal(okDecide.ok, true);

  const authorizedAfterApproval = ToolRegistry.authorizeToolInvocation({
    toolName: 'blender_destructive_op',
    args: destructiveArgs,
    currentUser: regularUser,
    approvalId: gated.approval.id,
  });
  assert.equal(authorizedAfterApproval.allowed, true);

  // Secret redaction check
  const fakeOrKey = 'sk-or-' + 'v1-abcdefghijklmnopqrstuvwxyz123456';
  const redacted = ToolRegistry.redactSecrets('Authorization: Bearer secret_token_xyz ' + fakeOrKey);
  assert.equal(redacted.includes('sk-or-' + 'v1-'), false);
  const redactedObj = ToolRegistry.redactSecrets({ authorization: 'secret_token_xyz', nested: fakeOrKey });
  assert.equal(redactedObj.authorization, '[REDACTED]');
  assert.equal(redactedObj.nested, '[REDACTED]');
});

test('nexusMemoryEvolution blocks secret storage and keeps weightTrainingSupported strictly false', () => {
  const store = { memories: [], skills: [], evaluations: [], experiments: [] };

  assert.throws(() => {
    MemoryEvolution.upsertMemoryEntry(store, 'u1', {
      scope: 'preference',
      title: 'Token',
      content: 'minha chave ' + 'sk-proj-' + 'abcdefghijklmnopqrstuvwxyz1234567890',
    });
  }, /Bloqueado|segredos|chaves/i);

  const saved = MemoryEvolution.upsertMemoryEntry(store, 'u1', {
    scope: 'project',
    title: 'Arquitetura Fastify',
    content: 'Usar PostgreSQL e Node 22 ARM64 no nexus-core.',
  });
  assert.equal(saved.scope, 'project');

  MemoryEvolution.recordSelfEvaluation(store, 'u1', { rating: 'up', agentId: 'orion-core' });
  MemoryEvolution.recordSelfEvaluation(store, 'u1', { rating: 'down', agentId: 'orion-core' });
  const summary = MemoryEvolution.getEvolutionSummary(store, 'u1', false);
  assert.equal(summary.weightTrainingSupported, false);
  assert.equal(summary.metrics.totalEvaluations, 2);
  assert.equal(summary.metrics.positiveRatePct, 50);

  // Deletion isolates owners
  assert.equal(MemoryEvolution.deleteMemoryEntry(store, 'u2', saved.id, false), false);
  assert.equal(MemoryEvolution.deleteMemoryEntry(store, 'u1', saved.id, false), true);
});

test('nexusReasoningCore handles casual conversation without Roblox bias, plans complex tasks (3-7 steps), and strips thoughts', () => {
  const casual = ReasoningCore.classifyStrategicIntent('Oi tudo bem?');
  assert.equal(casual.mode, ReasoningCore.INTENT_MODES.CONVERSATIONAL);
  assert.equal(casual.shouldEmitPlan, false);
  assert.equal(casual.mentionsRoblox, false);

  const complex = ReasoningCore.classifyStrategicIntent('Crie uma arquitetura completa de backend Fastify com PostgreSQL e testes de API');
  assert.equal(complex.shouldEmitPlan, true);
  const plan = ReasoningCore.generateContextPlan('Arquitetura Fastify + PostgreSQL', complex);
  assert.ok(plan.steps.length >= 3 && plan.steps.length <= 7);

  const directive = ReasoningCore.buildAdaptiveReasoningDirective(casual);
  assert.match(directive, /Roblox/i);

  const cleaned = ReasoningCore.stripInternalThoughts('<thought>secret chain</thought>Resposta final\nthought_signature: abc123');
  assert.equal(cleaned.includes('secret chain'), false);
  assert.equal(cleaned.includes('thought_signature'), false);
  assert.equal(cleaned, 'Resposta final');
});

test('nexusTaskEngine persists 9-state lifecycle, checkpoints, pause/resume/cancel, idempotency, and exponential backoff', () => {
  const store = [];
  const first = TaskEngine.createPersistentTask(store, {
    userId: 'u1',
    title: 'Build 3D Rig',
    steps: ['Criar esqueleto', 'Aplicar materiais', 'Validar viewport'],
    idempotencyKey: 'idem-1',
    tokenBudget: 5000,
  });
  assert.equal(first.deduplicated, false);
  assert.equal(first.task.status, TaskEngine.TASK_STATES.QUEUED);

  // Idempotent duplicate returns existing task
  const dup = TaskEngine.createPersistentTask(store, {
    userId: 'u1',
    title: 'Build 3D Rig',
    steps: ['Criar esqueleto'],
    idempotencyKey: 'idem-1',
  });
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.task.id, first.task.id);

  TaskEngine.transitionTaskState(first.task, TaskEngine.TASK_STATES.RUNNING);
  TaskEngine.recordStepCheckpoint(first.task, 0, 'completed', 'Armature criada');
  assert.equal(TaskEngine.computeTaskProgress(first.task).completed, 1);

  TaskEngine.pauseTask(first.task);
  assert.equal(first.task.status, TaskEngine.TASK_STATES.PAUSED);

  TaskEngine.resumeTask(first.task);
  assert.equal(first.task.status, TaskEngine.TASK_STATES.RUNNING);

  TaskEngine.cancelTask(first.task);
  assert.equal(first.task.status, TaskEngine.TASK_STATES.CANCELLED);

  assert.equal(TaskEngine.computeBackoffMs(1, 500), 500);
  assert.equal(TaskEngine.computeBackoffMs(3, 500), 2000);
});

test('modelRouterCore enforces free-first routing and requires explicit confirmation before paid models', () => {
  const vault = {
    openrouterKey: '',
    groqKey: '',
    cerebrasKey: '',
    openaiKey: 'sk-' + 'test-openai',
    anthropicKey: '',
  };

  // Requesting paid model without paidConfirmed triggers confirmation gate
  const blockedPaid = ModelRouter.selectRoute({
    requestedModel: 'openai/gpt-4o',
    vault,
    allowPaidFallback: true,
    paidConfirmed: false,
  });
  assert.equal(blockedPaid.ok, false);
  assert.equal(blockedPaid.requiresPaidConfirmation, true);

  // Default request without paid confirmation routes free-first
  const freeRoute = ModelRouter.selectRoute({
    requestedModel: 'openrouter/free',
    vault,
    allowPaidFallback: false,
    paidConfirmed: false,
  });
  assert.equal(freeRoute.ok, true);
  assert.equal(freeRoute.isPaid, false);
  assert.equal(freeRoute.selectedRoute.provider, 'nexus-neural-sim');

  const defaultFreeRoute = ModelRouter.selectRoute({
    vault,
    allowPaidFallback: false,
    paidConfirmed: false,
  });
  assert.equal(defaultFreeRoute.ok, true);
  assert.equal(defaultFreeRoute.isPaid, false);
  assert.equal(defaultFreeRoute.selectedRoute.provider, 'nexus-neural-sim');

  // Explicit confirmation unlocks paid route
  const confirmedPaid = ModelRouter.selectRoute({
    requestedModel: 'openai/gpt-4o',
    vault,
    allowPaidFallback: true,
    paidConfirmed: true,
  });
  assert.equal(confirmedPaid.ok, true);
  assert.equal(confirmedPaid.isPaid, true);
});
