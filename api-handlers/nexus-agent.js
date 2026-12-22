const Accounts = require('../lib/accountsCore');
const DurableApi = require('../lib/durableApi');
const DurableState = require('../lib/durableStateStore');
const ApiSecurity = require('../lib/apiSecurity');
const ArvionCore = require('../lib/arvionCore');
const AiVault = require('../lib/aiVaultCore');
const ToolRegistry = require('../lib/nexusToolRegistry');
const MemoryEvolution = require('../lib/nexusMemoryEvolution');
const ReasoningCore = require('../lib/nexusReasoningCore');
const TaskEngine = require('../lib/nexusTaskEngine');
const ModelRouter = require('../lib/modelRouterCore');
const { getCurrentUserAsync, checkSameOrigin } = require('./auth');

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function parseBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return { error: 'JSON inválido.' };
    }
  }
  return { data: body || {} };
}

async function probeNexusCoreService() {
  const baseUrl = String(process.env.NEXUS_CORE_URL || 'http://127.0.0.1:4000').replace(/\/+$/, '');
  const t0 = Date.now();
  try {
    const r = await fetch(`${baseUrl}/api/v1/ready`, {
      signal: AbortSignal.timeout(1400),
    });
    const json = await r.json().catch(() => null);
    if (!r.ok || !json) {
      return {
        connected: false,
        status: 'OFFLINE',
        url: baseUrl,
        latencyMs: Date.now() - t0,
        note: `HTTP ${r.status} ao consultar NEXUS CORE.`,
      };
    }
    return {
      connected: true,
      status: 'ONLINE',
      url: baseUrl,
      latencyMs: Date.now() - t0,
      readyForDatabase: Boolean(json.readyForDatabase),
      database: json.database || null,
      arm64: json.arm64 || null,
    };
  } catch {
    return {
      connected: false,
      status: 'OFFLINE',
      url: baseUrl,
      latencyMs: null,
      note: 'Serviço NEXUS CORE (:4000) não está ativo neste host. Suba via nexus-core/docker-compose.yml ou npm start em nexus-core.',
    };
  }
}

async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url || '/api/nexus-agent', 'http://localhost');
  const action = String(url.searchParams.get('action') || 'overview');
  if (req.method === 'GET' && action === 'core_status') {
    const core = await probeNexusCoreService();
    return sendJson(res, 200, { ok: true, nexusCore: core });
  }

  const currentUser = await getCurrentUserAsync(req, res);
  if (currentUser === undefined) return;

  if (req.method === 'GET') {

    if (!currentUser) {
      return sendJson(res, 401, { error: 'Faça login para acessar tarefas, memória e ferramentas do agente.' });
    }

    const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
    const evoStore = MemoryEvolution.readEvolutionStore();
    const evoSummary = MemoryEvolution.getEvolutionSummary(evoStore, currentUser.id, isCreator);
    const allTasks = TaskEngine.readTasksStore();
    const userTasks = allTasks
      .filter((t) => isCreator || t.userId === currentUser.id)
      .slice(0, 40)
      .map(TaskEngine.toPublicTask);

    if (action === 'export_memory') {
      return sendJson(res, 200, {
        ok: true,
        exportedAt: new Date().toISOString(),
        ownerId: currentUser.id,
        ...evoSummary,
      });
    }

    const nexusCore = await probeNexusCoreService();
    return sendJson(res, 200, {
      ok: true,
      isCreator,
      tools: ToolRegistry.listRegisteredTools(currentUser),
      auditLog: ToolRegistry.listAuditEntries(50, isCreator ? null : currentUser.id),
      tasks: userTasks,
      evolution: evoSummary,
      routerCatalog: ModelRouter.inspectRouterCatalog(AiVault.readVault()),
      nexusCore,
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
  }
  if (!currentUser) {
    return sendJson(res, 401, { error: 'Autenticação necessária.' });
  }

  const parsed = parseBody(req);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const body = parsed.data;
  const postAction = String(body.action || action || '');
  const isCreator = Accounts.isVerifiedCreatorUser(currentUser);

  try {
    // 1. Memory & Evolution operations
    if (postAction === 'memory_save') {
      const store = MemoryEvolution.readEvolutionStore();
      const entry = MemoryEvolution.upsertMemoryEntry(store, currentUser.id, body);
      MemoryEvolution.writeEvolutionStore(store);
      ToolRegistry.appendAuditEntry({
        userId: currentUser.id,
        toolName: 'memory_save_entry',
        riskLevel: ToolRegistry.RISK_LEVELS.LOCAL_REVERSIBLE,
        status: 'executed',
        summary: `Memória salva (${entry.scope}): ${entry.title}`,
        args: { scope: entry.scope, title: entry.title },
      });
      return sendJson(res, 200, {
        ok: true,
        entry,
        evolution: MemoryEvolution.getEvolutionSummary(store, currentUser.id, isCreator),
      });
    }

    if (postAction === 'memory_delete') {
      const store = MemoryEvolution.readEvolutionStore();
      const deleted = MemoryEvolution.deleteMemoryEntry(store, currentUser.id, String(body.id || ''), isCreator);
      MemoryEvolution.writeEvolutionStore(store);
      return sendJson(res, 200, {
        ok: true,
        deleted,
        evolution: MemoryEvolution.getEvolutionSummary(store, currentUser.id, isCreator),
      });
    }

    if (postAction === 'skill_save') {
      const store = MemoryEvolution.readEvolutionStore();
      const skill = MemoryEvolution.saveSkillRecipe(store, currentUser.id, body);
      MemoryEvolution.writeEvolutionStore(store);
      return sendJson(res, 200, {
        ok: true,
        skill,
        evolution: MemoryEvolution.getEvolutionSummary(store, currentUser.id, isCreator),
      });
    }

    if (postAction === 'eval_record') {
      const store = MemoryEvolution.readEvolutionStore();
      const evaluation = MemoryEvolution.recordSelfEvaluation(store, currentUser.id, {
        ...body,
        promptSnippet: body.promptSnippet || '',
        replySnippet: body.replySnippet || '',
      });
      MemoryEvolution.writeEvolutionStore(store);
      return sendJson(res, 200, {
        ok: true,
        evaluation,
        evolution: MemoryEvolution.getEvolutionSummary(store, currentUser.id, isCreator),
      });
    }

    if (postAction === 'experiment_create') {
      const store = MemoryEvolution.readEvolutionStore();
      const experiment = MemoryEvolution.createExperimentTrial(store, currentUser.id, body);
      MemoryEvolution.writeEvolutionStore(store);
      return sendJson(res, 200, {
        ok: true,
        experiment,
        evolution: MemoryEvolution.getEvolutionSummary(store, currentUser.id, isCreator),
      });
    }

    if (postAction === 'experiment_promote') {
      const store = MemoryEvolution.readEvolutionStore();
      const experiment = MemoryEvolution.promoteExperimentTrial(store, String(body.id || ''), body.promote !== false);
      MemoryEvolution.writeEvolutionStore(store);
      return sendJson(res, 200, {
        ok: true,
        experiment,
        evolution: MemoryEvolution.getEvolutionSummary(store, currentUser.id, isCreator),
      });
    }

    // 2. Persistent Tasks lifecycle (pause, resume, cancel, create, advance)
    if (postAction === 'task_create') {
      const tasks = TaskEngine.readTasksStore();
      const intent = ReasoningCore.classifyStrategicIntent(body.goal || body.title || '');
      const plan = Array.isArray(body.steps) && body.steps.length
        ? { title: body.title || body.goal, steps: body.steps }
        : ReasoningCore.generateContextPlan(body.goal || body.title, intent);
      const { task, deduplicated } = TaskEngine.createPersistentTask(tasks, {
        userId: currentUser.id,
        title: plan.title,
        intentMode: intent.mode,
        steps: plan.steps,
        idempotencyKey: body.idempotencyKey || '',
        tokenBudget: body.tokenBudget || 16000,
      });
      if (!deduplicated && task.status === TaskEngine.TASK_STATES.QUEUED) {
        TaskEngine.transitionTaskState(task, TaskEngine.TASK_STATES.RUNNING);
      }
      TaskEngine.writeTasksStore(tasks);
      return sendJson(res, deduplicated ? 200 : 201, {
        ok: true,
        deduplicated,
        task: TaskEngine.toPublicTask(task),
      });
    }

    if (['task_pause', 'task_resume', 'task_cancel', 'task_step_complete'].includes(postAction)) {
      const tasks = TaskEngine.readTasksStore();
      const task = tasks.find((t) => t.id === String(body.taskId || ''));
      if (!task) return sendJson(res, 404, { error: 'Tarefa não encontrada.' });
      if (task.userId !== currentUser.id && !isCreator) {
        return sendJson(res, 403, { error: 'Sem permissão para controlar esta tarefa.' });
      }
      if (postAction === 'task_pause') TaskEngine.pauseTask(task);
      else if (postAction === 'task_resume') TaskEngine.resumeTask(task);
      else if (postAction === 'task_cancel') TaskEngine.cancelTask(task);
      else if (postAction === 'task_step_complete') {
        const idx = Number.isInteger(Number(body.stepIndex)) ? Number(body.stepIndex) : task.currentStepIndex;
        TaskEngine.recordStepCheckpoint(task, idx, 'completed', body.checkpoint || 'Concluída manualmente');
        const prog = TaskEngine.computeTaskProgress(task);
        if (prog.completed >= prog.total) {
          TaskEngine.transitionTaskState(task, TaskEngine.TASK_STATES.COMPLETED);
        }
      }
      TaskEngine.writeTasksStore(tasks);
      return sendJson(res, 200, { ok: true, task: TaskEngine.toPublicTask(task) });
    }

    // 3. Tool Registry & Human Approval Gates
    if (postAction === 'approval_decide') {
      const resDec = ToolRegistry.decideApprovalRequest({
        approvalId: body.approvalId,
        approved: Boolean(body.approved),
        actorUser: currentUser,
      });
      if (!resDec.ok) return sendJson(res, 400, { error: resDec.error });

      if (resDec.approval.taskId) {
        const tasks = TaskEngine.readTasksStore();
        const task = tasks.find((t) => t.id === resDec.approval.taskId);
        if (task) {
          if (resDec.approval.status === 'approved') {
            TaskEngine.transitionTaskState(task, TaskEngine.TASK_STATES.RUNNING, { pendingApproval: null });
          } else {
            TaskEngine.transitionTaskState(task, TaskEngine.TASK_STATES.CANCELLED, {
              pendingApproval: null,
              error: 'Ação recusada pelo usuário.',
            });
          }
          TaskEngine.writeTasksStore(tasks);
        }
      }

      return sendJson(res, 200, { ok: true, approval: resDec.approval });
    }

    if (postAction === 'tool_execute') {
      const authz = ToolRegistry.authorizeToolInvocation({
        toolName: body.toolName,
        args: body.args || {},
        currentUser,
        approvalId: body.approvalId || null,
        taskId: body.taskId || null,
      });
      if (!authz.allowed) {
        if (authz.requiresApproval) {
          return sendJson(res, 202, {
            ok: false,
            requiresApproval: true,
            event: ReasoningCore.createNexusChatEvent('approval_request', {
              approval: authz.approval,
              tool: authz.tool,
            }, body.taskId || null),
          });
        }
        return sendJson(res, authz.statusCode || 403, { error: authz.error });
      }

      let toolOutput = null;
      if (authz.tool.name === 'system_diagnostics') {
        toolOutput = {
          nexusCore: await probeNexusCoreService(),
          serverUptimeSec: Math.round(process.uptime()),
          arch: process.arch,
        };
      } else if (authz.tool.name === 'memory_lookup') {
        const evo = MemoryEvolution.readEvolutionStore();
        const q = String(authz.validatedArgs.query || '').toLowerCase();
        const items = MemoryEvolution.buildUserMemoryContext(evo, currentUser.id, 20)
          .filter((m) => !q || m.text.toLowerCase().includes(q));
        toolOutput = { count: items.length, items };
      } else if (authz.tool.name === 'repo_inspect') {
        toolOutput = ArvionCore.readFileSliceSafe(authz.validatedArgs.path, 1, 180, ArvionCore.ROOT_DIR);
      } else if (authz.tool.name === 'memory_save_entry') {
        const store = MemoryEvolution.readEvolutionStore();
        const entry = MemoryEvolution.upsertMemoryEntry(store, currentUser.id, authz.validatedArgs);
        MemoryEvolution.writeEvolutionStore(store);
        toolOutput = { saved: true, entry };
      } else {
        toolOutput = {
          queued: true,
          tool: authz.tool.name,
          args: authz.validatedArgs,
          note: 'Autorização validada e auditada pelo backend.',
        };
      }

      ToolRegistry.appendAuditEntry({
        userId: currentUser.id,
        toolName: authz.tool.name,
        riskLevel: authz.tool.riskLevel,
        status: 'executed',
        approvedBy: body.approvalId ? currentUser.id : null,
        summary: `Execução concluída: ${authz.tool.label}`,
        args: authz.validatedArgs,
      });

      return sendJson(res, 200, {
        ok: true,
        tool: authz.tool.name,
        output: toolOutput,
        event: ReasoningCore.createNexusChatEvent('result', {
          title: authz.tool.label,
          summary: `Ferramenta ${authz.tool.name} executada com auditoria.`,
          details: toolOutput,
        }, body.taskId || null),
      });
    }

    if (postAction === 'router_select') {
      const decision = ModelRouter.selectRoute({
        requestedModel: body.requestedModel || '',
        vault: AiVault.readVault(),
        allowPaidFallback: Boolean(body.allowPaidFallback),
        paidConfirmed: Boolean(body.paidConfirmed),
      });
      return sendJson(res, decision.ok ? 200 : 402, { ok: decision.ok, decision });
    }

    return sendJson(res, 400, { error: 'Ação POST desconhecida no NEXUS Agent.' });
  } catch (err) {
    if (err instanceof DurableState.DurableStateError) throw err;
    return sendJson(res, 400, { error: err?.message || 'Erro ao processar solicitação do agente.' });
  }
}

module.exports = (req, res) => {
  const url = new URL(req.url || '/api/nexus-agent', 'http://localhost');
  if (req.method === 'OPTIONS' || (req.method === 'GET' && url.searchParams.get('action') === 'core_status')) return handler(req, res);
  return DurableApi.runDurableHandler(
    req,
    res,
    ['accounts', 'ai_vault', 'memory_evolution', 'tasks'],
    handler
  );
};
