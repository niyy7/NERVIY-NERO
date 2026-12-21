const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Accounts = require('./accountsCore');

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
const AUDIT_FILE = path.join(DATA_DIR, 'nexus-tool-audit.json');
const APPROVALS_FILE = path.join(DATA_DIR, 'nexus-tool-approvals.json');

const RISK_LEVELS = {
  READ_ONLY: 'READ_ONLY',
  LOCAL_REVERSIBLE: 'LOCAL_REVERSIBLE',
  EXTERNAL_OR_DESTRUCTIVE: 'EXTERNAL_OR_DESTRUCTIVE',
};

const SECRET_VALUE_RE = /(AIza[0-9A-Za-z_-]{16,}|sk-[0-9A-Za-z_-]{12,}|ghp_[0-9A-Za-z]{12,}|github_pat_[0-9A-Za-z_]{12,}|hf_[0-9A-Za-z]{12,}|nvapi-[0-9A-Za-z_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/g;

function redactSecrets(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.replace(SECRET_VALUE_RE, '[REDACTED]');
  }
  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => redactSecrets(item));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (/pass|secret|token|apikey|api_key|authorization|cookie|privatekey/i.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSecrets(v);
      }
    }
    return out;
  }
  return value;
}

function stableArgsHash(toolName, args) {
  const payload = JSON.stringify({ toolName, args: args || {} });
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 24);
}

const TOOL_DEFINITIONS = [
  {
    name: 'system_diagnostics',
    label: 'Diagnóstico do Sistema & NEXUS CORE',
    riskLevel: RISK_LEVELS.READ_ONLY,
    creatorOnly: false,
    description: 'Lê saúde real do servidor Express, conectividade opcional ao NEXUS CORE e métricas locais.',
    schema: { scope: { type: 'string', required: false, maxLen: 40 } },
  },
  {
    name: 'memory_lookup',
    label: 'Consultar Memória & Skills',
    riskLevel: RISK_LEVELS.READ_ONLY,
    creatorOnly: false,
    description: 'Busca preferências, memórias de projeto e skills salvas do usuário autenticado.',
    schema: { query: { type: 'string', required: false, maxLen: 200 } },
  },
  {
    name: 'repo_inspect',
    label: 'Inspecionar Arquivo do Repositório',
    riskLevel: RISK_LEVELS.READ_ONLY,
    creatorOnly: true,
    description: 'Lê arquivos permitidos dentro do workspace sem alterar o disco.',
    schema: { path: { type: 'string', required: true, maxLen: 220 } },
  },
  {
    name: 'memory_save_entry',
    label: 'Salvar Memória / Preferência',
    riskLevel: RISK_LEVELS.LOCAL_REVERSIBLE,
    creatorOnly: false,
    description: 'Grava entrada reversível e auditada no Memory Core (bloqueia segredos).',
    schema: {
      scope: { type: 'string', required: true, maxLen: 32 },
      title: { type: 'string', required: true, maxLen: 120 },
      content: { type: 'string', required: true, maxLen: 1500 },
    },
  },
  {
    name: 'blender_scene_op',
    label: 'Operação Segura no Blender Bridge',
    riskLevel: RISK_LEVELS.LOCAL_REVERSIBLE,
    creatorOnly: false,
    description: 'Envia comando tipado não-destrutivo ao add-on Blender Python com ponto de restauração.',
    schema: { action: { type: 'string', required: true, maxLen: 64 } },
  },
  {
    name: 'blender_destructive_op',
    label: 'Operação Destrutiva no Blender',
    riskLevel: RISK_LEVELS.EXTERNAL_OR_DESTRUCTIVE,
    creatorOnly: false,
    description: 'Limpa cena, remove objetos ou sobrescreve arquivos no Blender (exige aprovação humana).',
    schema: { action: { type: 'string', required: true, maxLen: 64 } },
  },
  {
    name: 'repo_apply_patch',
    label: 'Aplicar Patch no Repositório',
    riskLevel: RISK_LEVELS.EXTERNAL_OR_DESTRUCTIVE,
    creatorOnly: true,
    description: 'Modifica arquivo do projeto no servidor com aprovação explícita do Criador.',
    schema: { proposalId: { type: 'string', required: true, maxLen: 80 } },
  },
  {
    name: 'run_verified_check',
    label: 'Executar Verificação / Testes',
    riskLevel: RISK_LEVELS.EXTERNAL_OR_DESTRUCTIVE,
    creatorOnly: true,
    description: 'Executa suíte de testes ou compilação segura após confirmação explícita.',
    schema: { commandKey: { type: 'string', required: true, maxLen: 40 } },
  },
];

function getToolDefinition(name) {
  return TOOL_DEFINITIONS.find((t) => t.name === String(name || '').trim()) || null;
}

function listRegisteredTools(currentUser = null) {
  const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
  return TOOL_DEFINITIONS.map((t) => ({
    name: t.name,
    label: t.label,
    riskLevel: t.riskLevel,
    requiresApproval: t.riskLevel === RISK_LEVELS.EXTERNAL_OR_DESTRUCTIVE,
    creatorOnly: Boolean(t.creatorOnly),
    accessible: !t.creatorOnly || isCreator,
    description: t.description,
  }));
}

function validateToolArgs(toolDef, rawArgs) {
  if (!toolDef) return { ok: false, error: 'Ferramenta não registrada.' };
  const args = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {};
  const cleaned = {};
  for (const [field, rule] of Object.entries(toolDef.schema || {})) {
    const val = args[field];
    if (rule.required && (val === undefined || val === null || String(val).trim() === '')) {
      return { ok: false, error: `Campo obrigatório ausente: ${field}` };
    }
    if (val !== undefined && val !== null) {
      if (rule.type === 'string') {
        const str = String(val).trim();
        if (rule.maxLen && str.length > rule.maxLen) {
          return { ok: false, error: `Campo ${field} excede o limite de ${rule.maxLen} caracteres.` };
        }
        cleaned[field] = str;
      } else {
        cleaned[field] = val;
      }
    }
  }
  // Pass through validated extra primitive fields safely capped
  for (const [k, v] of Object.entries(args)) {
    if (k in cleaned) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      cleaned[k] = typeof v === 'string' ? v.slice(0, 800) : v;
    } else if (Array.isArray(v) || (v && typeof v === 'object')) {
      cleaned[k] = v;
    }
  }
  return { ok: true, args: cleaned };
}

function readJsonArray(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonArray(filePath, items) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(items, null, 2), 'utf8');
}

function appendAuditEntry(entry) {
  const list = readJsonArray(AUDIT_FILE);
  const sanitized = {
    id: `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    at: Date.now(),
    userId: String(entry.userId || 'anonymous'),
    toolName: String(entry.toolName || 'unknown'),
    riskLevel: String(entry.riskLevel || RISK_LEVELS.READ_ONLY),
    status: String(entry.status || 'executed'),
    approvedBy: entry.approvedBy ? String(entry.approvedBy) : null,
    summary: redactSecrets(String(entry.summary || '')).slice(0, 320),
    argsRedacted: redactSecrets(entry.args || {}),
  };
  list.unshift(sanitized);
  writeJsonArray(AUDIT_FILE, list.slice(0, 250));
  return sanitized;
}

function listAuditEntries(limit = 50, userId = null) {
  const list = readJsonArray(AUDIT_FILE);
  const filtered = userId ? list.filter((e) => e.userId === userId) : list;
  return filtered.slice(0, Math.max(1, Math.min(200, Number(limit) || 50)));
}

function createApprovalRequest({ userId, taskId = null, toolName, args, reason }) {
  const toolDef = getToolDefinition(toolName);
  if (!toolDef) throw new Error('Ferramenta inválida para solicitação de aprovação.');
  const approvals = readJsonArray(APPROVALS_FILE);
  const record = {
    id: `apr_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    userId: String(userId || 'anonymous'),
    taskId: taskId ? String(taskId) : null,
    toolName: toolDef.name,
    toolLabel: toolDef.label,
    riskLevel: toolDef.riskLevel,
    argsHash: stableArgsHash(toolDef.name, args),
    argsPreview: redactSecrets(args || {}),
    reason: String(reason || toolDef.description).slice(0, 260),
    status: 'pending',
    createdAt: Date.now(),
    decidedAt: null,
    decidedBy: null,
  };
  approvals.unshift(record);
  writeJsonArray(APPROVALS_FILE, approvals.slice(0, 120));
  return record;
}

function decideApprovalRequest({ approvalId, approved, actorUser }) {
  const approvals = readJsonArray(APPROVALS_FILE);
  const idx = approvals.findIndex((a) => a.id === String(approvalId || ''));
  if (idx < 0) return { ok: false, error: 'Solicitação de aprovação não encontrada.' };
  const item = approvals[idx];
  const actorId = String(actorUser?.id || '');
  const isCreator = Accounts.isVerifiedCreatorUser(actorUser);
  if (item.userId !== actorId && !isCreator) {
    return { ok: false, error: 'Sem permissão para decidir esta aprovação.' };
  }
  item.status = approved ? 'approved' : 'rejected';
  item.decidedAt = Date.now();
  item.decidedBy = actorId || 'creator';
  approvals[idx] = item;
  writeJsonArray(APPROVALS_FILE, approvals);
  appendAuditEntry({
    userId: actorId || item.userId,
    toolName: item.toolName,
    riskLevel: item.riskLevel,
    status: approved ? 'approved' : 'rejected',
    approvedBy: item.decidedBy,
    summary: `${approved ? 'Aprovado' : 'Recusado'} pelo usuário (${item.toolName})`,
    args: item.argsPreview,
  });
  return { ok: true, approval: item };
}

function authorizeToolInvocation({ toolName, args, currentUser, approvalId = null, taskId = null }) {
  if (!currentUser) {
    return { allowed: false, statusCode: 401, error: 'Autenticação necessária para executar ferramentas.' };
  }
  const toolDef = getToolDefinition(toolName);
  if (!toolDef) {
    return { allowed: false, statusCode: 400, error: `Ferramenta "${toolName}" não está registrada.` };
  }
  const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
  if (toolDef.creatorOnly && !isCreator) {
    appendAuditEntry({
      userId: currentUser.id,
      toolName: toolDef.name,
      riskLevel: toolDef.riskLevel,
      status: 'denied_rbac',
      summary: 'Acesso bloqueado: ferramenta exclusiva do Criador.',
      args,
    });
    return { allowed: false, statusCode: 403, error: 'Permissão negada: ferramenta exclusiva do Criador.' };
  }
  const validated = validateToolArgs(toolDef, args);
  if (!validated.ok) {
    return { allowed: false, statusCode: 400, error: validated.error };
  }

  if (toolDef.riskLevel === RISK_LEVELS.EXTERNAL_OR_DESTRUCTIVE) {
    if (!approvalId) {
      const approval = createApprovalRequest({
        userId: currentUser.id,
        taskId,
        toolName: toolDef.name,
        args: validated.args,
        reason: `Ação ${toolDef.label} requer aprovação humana explícita.`,
      });
      return {
        allowed: false,
        requiresApproval: true,
        statusCode: 202,
        approval,
        tool: toolDef,
        validatedArgs: validated.args,
      };
    }

    const approvals = readJsonArray(APPROVALS_FILE);
    const matched = approvals.find((a) => a.id === String(approvalId));
    const expectedHash = stableArgsHash(toolDef.name, validated.args);
    if (!matched || matched.status !== 'approved' || matched.toolName !== toolDef.name || matched.argsHash !== expectedHash) {
      return {
        allowed: false,
        statusCode: 403,
        error: 'Token de aprovação inválido, expirado ou incompatível com os parâmetros enviados.',
      };
    }
    if (matched.userId !== String(currentUser.id) && !isCreator) {
      return { allowed: false, statusCode: 403, error: 'Aprovação pertence a outra conta.' };
    }
  }

  return {
    allowed: true,
    tool: toolDef,
    validatedArgs: validated.args,
    reversible: toolDef.riskLevel === RISK_LEVELS.LOCAL_REVERSIBLE,
  };
}

module.exports = {
  RISK_LEVELS,
  TOOL_DEFINITIONS,
  redactSecrets,
  getToolDefinition,
  listRegisteredTools,
  validateToolArgs,
  authorizeToolInvocation,
  createApprovalRequest,
  decideApprovalRequest,
  appendAuditEntry,
  listAuditEntries,
};
