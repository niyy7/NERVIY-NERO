const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const DurableState = require('./durableStateStore');

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
const TASKS_FILE = path.join(DATA_DIR, 'nexus-persistent-tasks.json');

const TASK_STATES = {
  QUEUED: 'QUEUED',
  PLANNING: 'PLANNING',
  RUNNING: 'RUNNING',
  VERIFYING: 'VERIFYING',
  AWAITING_APPROVAL: 'AWAITING_APPROVAL',
  PAUSED: 'PAUSED',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
};

const TERMINAL_STATES = new Set([
  TASK_STATES.COMPLETED,
  TASK_STATES.FAILED,
  TASK_STATES.CANCELLED,
]);

function readTasksStore(filePath = TASKS_FILE) {
  try {
    const durable = DurableState.readState('tasks');
    if (durable) return Array.isArray(durable.items) ? durable.items : [];
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error instanceof DurableState.DurableStateError) throw error;
    return [];
  }
}

function writeTasksStore(tasks, filePath = TASKS_FILE) {
  const boundedTasks = (Array.isArray(tasks) ? tasks : []).slice(0, 120);
  if (DurableState.writeState('tasks', { items: boundedTasks })) return tasks;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(boundedTasks, null, 2), 'utf8');
  return tasks;
}

function computeTaskProgress(task) {
  const steps = Array.isArray(task?.steps) ? task.steps : [];
  if (steps.length === 0) {
    return {
      completed: task?.status === TASK_STATES.COMPLETED ? 1 : 0,
      total: 1,
      percent: task?.status === TASK_STATES.COMPLETED ? 100 : 0,
    };
  }
  const completed = steps.filter((s) => s.status === 'completed').length;
  const percent = Math.round((completed / steps.length) * 100);
  return { completed, total: steps.length, percent };
}

function computeBackoffMs(attempt, baseMs = 450, maxMs = 8000) {
  const n = Math.max(1, Number(attempt) || 1);
  return Math.min(maxMs, baseMs * (2 ** (n - 1)));
}

function createPersistentTask(tasks, {
  userId,
  title,
  intentMode = 'planning',
  steps = [],
  idempotencyKey = '',
  tokenBudget = 16000,
  model = 'openrouter/free',
}) {
  const cleanIdem = String(idempotencyKey || '').trim();
  if (cleanIdem) {
    const duplicate = tasks.find((t) => t.idempotencyKey === cleanIdem && t.userId === String(userId));
    if (duplicate) {
      return { task: duplicate, deduplicated: true };
    }
  }

  const now = Date.now();
  const normalizedSteps = (Array.isArray(steps) ? steps : []).map((st, idx) => ({
    id: st.id || `step_${idx + 1}`,
    title: String(st.title || `Etapa ${idx + 1}`).slice(0, 140),
    tool: st.tool || null,
    status: 'pending',
    checkpoint: null,
    startedAt: null,
    finishedAt: null,
  }));

  const task = {
    id: `tsk_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    userId: String(userId || 'anonymous'),
    title: String(title || 'Tarefa Persistente NEXUS').slice(0, 160),
    intentMode,
    status: TASK_STATES.QUEUED,
    steps: normalizedSteps,
    currentStepIndex: 0,
    idempotencyKey: cleanIdem || `auto_${now}_${crypto.randomBytes(3).toString('hex')}`,
    tokenBudget: Math.max(500, Number(tokenBudget) || 16000),
    tokensUsed: 0,
    retries: 0,
    pendingApproval: null,
    error: null,
    artifacts: [],
    createdAt: now,
    updatedAt: now,
  };

  tasks.unshift(task);
  return { task, deduplicated: false };
}

function transitionTaskState(task, nextStatus, patch = {}) {
  if (!task || !Object.values(TASK_STATES).includes(nextStatus)) {
    throw new Error(`Estado de tarefa inválido: ${nextStatus}`);
  }
  if (TERMINAL_STATES.has(task.status) && nextStatus !== task.status) {
    throw new Error(`Tarefa ${task.id} já está em estado terminal (${task.status}).`);
  }
  task.status = nextStatus;
  task.updatedAt = Date.now();
  Object.assign(task, patch);
  return task;
}

function recordStepCheckpoint(task, stepIndex, status, checkpointData = null) {
  if (!task || !Array.isArray(task.steps) || !task.steps[stepIndex]) return task;
  const st = task.steps[stepIndex];
  const now = Date.now();
  if (!st.startedAt) st.startedAt = now;
  st.status = status;
  if (checkpointData !== null && checkpointData !== undefined) {
    st.checkpoint = checkpointData;
  }
  if (status === 'completed' || status === 'failed' || status === 'skipped') {
    st.finishedAt = now;
    task.currentStepIndex = Math.min(task.steps.length, stepIndex + 1);
  }
  task.updatedAt = now;
  return task;
}

function pauseTask(task) {
  if (TERMINAL_STATES.has(task.status)) {
    throw new Error('Não é possível pausar uma tarefa já finalizada.');
  }
  return transitionTaskState(task, TASK_STATES.PAUSED);
}

function resumeTask(task) {
  if (task.status !== TASK_STATES.PAUSED && task.status !== TASK_STATES.AWAITING_APPROVAL) {
    throw new Error('Somente tarefas pausadas ou aguardando aprovação podem ser retomadas.');
  }
  return transitionTaskState(task, TASK_STATES.RUNNING, { pendingApproval: null });
}

function cancelTask(task) {
  if (TERMINAL_STATES.has(task.status)) return task;
  return transitionTaskState(task, TASK_STATES.CANCELLED);
}

function addTaskTokens(task, tokens) {
  const delta = Math.max(0, Number(tokens) || 0);
  task.tokensUsed = (task.tokensUsed || 0) + delta;
  task.updatedAt = Date.now();
  return {
    tokensUsed: task.tokensUsed,
    tokenBudget: task.tokenBudget,
    overBudget: task.tokensUsed > task.tokenBudget,
  };
}

function toPublicTask(task) {
  const progress = computeTaskProgress(task);
  return {
    ...task,
    progress,
  };
}

module.exports = {
  TASK_STATES,
  TERMINAL_STATES,
  readTasksStore,
  writeTasksStore,
  computeTaskProgress,
  computeBackoffMs,
  createPersistentTask,
  transitionTaskState,
  recordStepCheckpoint,
  pauseTask,
  resumeTask,
  cancelTask,
  addTaskTokens,
  toPublicTask,
};
