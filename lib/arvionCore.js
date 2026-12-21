const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const OrionCore = require('./orionCore');
const Accounts = require('./accountsCore');

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

const FORBIDDEN_PATH_PATTERNS = [
  /^\.env(\.|$)/i,
  /\.data(\/|$)/i,
  /node_modules(\/|$)/i,
  /\.git(\/|$)/i,
  /\.playwright-cli(\/|$)/i,
  /^\.session_secret$/i,
  /(\/|\\)\.session_secret$/i,
  /^\.vault_key$/i,
  /(\/|\\)\.vault_key$/i,
  /^firebase[^/]*$/i,
  /(\/|\\)firebase[^/]*$/i,
];

const ALLOWED_WRITE_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.html', '.css', '.json', '.md', '.txt', '.yml', '.yaml',
  '.svg', '.webmanifest',
]);

const ALLOWED_LOCAL_COMMANDS = {
  test: { cmd: 'npm', args: ['test'], label: 'Suíte de Testes Unitários (npm test)' },
  lint: { cmd: 'npm', args: ['run', 'lint'], label: 'Verificação Sintática (npm run lint)' },
  build: { cmd: 'npm', args: ['run', 'build'], label: 'Verificação de Build (npm run build)' },
  build_apk: { cmd: 'bash', args: ['scripts/build-apk.sh'], label: 'Compilar Novo APK Android (scripts/build-apk.sh)' },
};

function getArvionStorePath() {
  if (process.env.NEXUS_ARVION_FILE) return process.env.NEXUS_ARVION_FILE;
  const dir = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
  return path.join(dir, 'nexus-arvion.json');
}

function getSecretKey() {
  const raw = process.env.NEXUS_SESSION_SECRET || process.env.NEXUS_ACCESS_CODE || 'nexus-arvion-local-key';
  return crypto.createHash('sha256').update(`arvion-store:${raw}`).digest();
}

function encryptSecret(plaintext) {
  const value = String(plaintext || '').trim();
  if (!value) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getSecretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(payload) {
  if (!payload || typeof payload !== 'string' || !payload.includes(':')) return '';
  try {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getSecretKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return '';
  }
}

function maskSecret(secret) {
  const s = String(secret || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

function isSafeRepoRelativePath(relPath) {
  const clean = String(relPath || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean || clean.includes('..') || clean.includes('\0')) return false;
  return !FORBIDDEN_PATH_PATTERNS.some((rx) => rx.test(clean));
}

function resolveRepoPath(relPath, baseDir = ROOT_DIR) {
  const clean = String(relPath || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!isSafeRepoRelativePath(clean)) {
    throw new Error('Caminho bloqueado pela política de segurança do ARVION.');
  }
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, clean);
  if (target !== resolvedBase && !target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Caminho fora dos limites do repositório.');
  }
  return { relPath: clean, fullPath: target };
}

function isSafeExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return { ok: false, error: 'URL vazia.' };
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'URL inválida.' };
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return { ok: false, error: 'Apenas URLs HTTP/HTTPS são permitidas.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost'
    || host === '127.0.0.1'
    || host === '::1'
    || host === '0.0.0.0'
    || host.endsWith('.local')
    || host.startsWith('10.')
    || host.startsWith('192.168.')
    || host.startsWith('169.254.')
    || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { ok: false, error: 'Endereços locais ou privados não são permitidos em conectores externos.' };
  }
  return { ok: true, url: parsed.toString(), host };
}

const DEFAULT_GITHUB_PERMISSIONS = {
  readRepo: true,
  createBranches: true,
  commitChanges: false,
};

const DEFAULT_AI_CONNECTOR_PERMISSIONS = {
  readRepo: true,
  proposeUpdates: true,
  generateCode: true,
  pushGithubBranch: false,
  runTests: true,
  buildApk: true,
  chatAssistant: true,
};

function sanitizeGithubPermissions(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    readRepo: src.readRepo !== undefined ? Boolean(src.readRepo) : DEFAULT_GITHUB_PERMISSIONS.readRepo,
    createBranches: src.createBranches !== undefined ? Boolean(src.createBranches) : DEFAULT_GITHUB_PERMISSIONS.createBranches,
    commitChanges: src.commitChanges !== undefined ? Boolean(src.commitChanges) : DEFAULT_GITHUB_PERMISSIONS.commitChanges,
  };
}

function sanitizeAiConnectorPermissions(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    readRepo: src.readRepo !== undefined ? Boolean(src.readRepo) : DEFAULT_AI_CONNECTOR_PERMISSIONS.readRepo,
    proposeUpdates: src.proposeUpdates !== undefined ? Boolean(src.proposeUpdates) : DEFAULT_AI_CONNECTOR_PERMISSIONS.proposeUpdates,
    generateCode: src.generateCode !== undefined ? Boolean(src.generateCode) : DEFAULT_AI_CONNECTOR_PERMISSIONS.generateCode,
    pushGithubBranch: src.pushGithubBranch !== undefined ? Boolean(src.pushGithubBranch) : DEFAULT_AI_CONNECTOR_PERMISSIONS.pushGithubBranch,
    runTests: src.runTests !== undefined ? Boolean(src.runTests) : DEFAULT_AI_CONNECTOR_PERMISSIONS.runTests,
    buildApk: src.buildApk !== undefined ? Boolean(src.buildApk) : DEFAULT_AI_CONNECTOR_PERMISSIONS.buildApk,
    chatAssistant: src.chatAssistant !== undefined ? Boolean(src.chatAssistant) : DEFAULT_AI_CONNECTOR_PERMISSIONS.chatAssistant,
  };
}

function defaultStore() {
  return {
    connectors: {
      github: { owner: '', repo: '', defaultBranch: 'main', tokenEnc: '', permissions: { ...DEFAULT_GITHUB_PERMISSIONS }, updatedAt: null },
      vercel: { projectId: '', teamId: '', tokenEnc: '', updatedAt: null },
      chatgpt: { enabled: true, model: 'gpt-4.1', baseUrl: 'https://api.openai.com/v1', apiKeyEnc: '', permissions: { ...DEFAULT_AI_CONNECTOR_PERMISSIONS }, updatedAt: null },
      claude: { enabled: true, model: 'claude-3-7-sonnet-latest', apiKeyEnc: '', permissions: { ...DEFAULT_AI_CONNECTOR_PERMISSIONS }, updatedAt: null },
      vaultBuilder: { enabled: true, permissions: { ...DEFAULT_AI_CONNECTOR_PERMISSIONS }, updatedAt: null },
      mcpServers: [],
    },
    proposals: [],
    agentSessions: [],
    auditLog: [],
  };
}

function readArvionStore(filePath = getArvionStorePath()) {
  try {
    if (!fs.existsSync(filePath)) return defaultStore();
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const base = defaultStore();
    const ghRaw = raw?.connectors?.github || {};
    const gptRaw = raw?.connectors?.chatgpt || {};
    const claudeRaw = raw?.connectors?.claude || {};
    const vbRaw = raw?.connectors?.vaultBuilder || {};
    return {
      connectors: {
        github: {
          ...base.connectors.github,
          ...ghRaw,
          permissions: sanitizeGithubPermissions(ghRaw.permissions),
        },
        vercel: { ...base.connectors.vercel, ...(raw?.connectors?.vercel || {}) },
        chatgpt: {
          ...base.connectors.chatgpt,
          ...gptRaw,
          permissions: sanitizeAiConnectorPermissions(gptRaw.permissions),
        },
        claude: {
          ...base.connectors.claude,
          ...claudeRaw,
          permissions: sanitizeAiConnectorPermissions(claudeRaw.permissions),
        },
        vaultBuilder: {
          ...base.connectors.vaultBuilder,
          ...vbRaw,
          permissions: sanitizeAiConnectorPermissions(vbRaw.permissions),
        },
        mcpServers: Array.isArray(raw?.connectors?.mcpServers) ? raw.connectors.mcpServers : [],
      },
      proposals: Array.isArray(raw?.proposals) ? raw.proposals : [],
      agentSessions: Array.isArray(raw?.agentSessions) ? raw.agentSessions : [],
      auditLog: Array.isArray(raw?.auditLog) ? raw.auditLog : [],
    };
  } catch {
    return defaultStore();
  }
}

function writeArvionStore(store, filePath = getArvionStorePath()) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function appendAudit(store, actor, action, detail, meta = {}) {
  store.auditLog.unshift({
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    at: Date.now(),
    actorId: actor?.id || 'system',
    actorUsername: actor?.username || 'system',
    action: Accounts.sanitizeText(action, 80),
    detail: Accounts.sanitizeText(detail, 220),
    meta,
  });
  store.auditLog = store.auditLog.slice(0, 120);
}

function listRepoTree(baseDir = ROOT_DIR, maxFiles = 180) {
  const results = [];
  const skipDirs = new Set(['node_modules', '.git', '.data', '.playwright-cli', '.gmp_cache', 'public']);

  function walk(currentDir, relPrefix = '') {
    if (results.length >= maxFiles) return;
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (results.length >= maxFiles) break;
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        if (skipDirs.has(ent.name) || ent.name.startsWith('.')) continue;
        walk(path.join(currentDir, ent.name), rel);
      } else if (ent.isFile() && isSafeRepoRelativePath(rel)) {
        let size = 0;
        try { size = fs.statSync(path.join(currentDir, ent.name)).size; } catch {}
        results.push({ path: rel, size });
      }
    }
  }

  walk(baseDir);
  return results;
}

function readRepoFile(relPath, baseDir = ROOT_DIR) {
  const { relPath: clean, fullPath } = resolveRepoPath(relPath, baseDir);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Arquivo não encontrado: ${clean}`);
  }
  const stat = fs.statSync(fullPath);
  if (!stat.isFile()) throw new Error('O caminho selecionado não é um arquivo.');
  if (stat.size > 260_000) {
    throw new Error('Arquivo excede o limite de leitura direta (260 KB).');
  }
  const content = fs.readFileSync(fullPath, 'utf8');
  return { path: clean, size: stat.size, lines: content.split(/\r?\n/).length, content };
}

function createProposal(store, actorUser, payload = {}, baseDir = ROOT_DIR) {
  if (!Accounts.isVerifiedCreatorUser(actorUser)) {
    throw new Error('Acesso negado: apenas a conta do Criador pode criar propostas ARVION.');
  }
  const title = Accounts.sanitizeText(payload.title || '', 120);
  if (title.length < 4) {
    throw new Error('Informe um título descritivo para a alteração (mínimo 4 caracteres).');
  }
  const summary = Accounts.sanitizeMultilineText(payload.summary || '', 800);
  const rawFiles = Array.isArray(payload.files) ? payload.files : [];
  if (rawFiles.length === 0 || rawFiles.length > 8) {
    throw new Error('Inclua entre 1 e 8 arquivos na proposta.');
  }

  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'update';
  const branchName = `arvion/${new Date().toISOString().slice(0, 10)}-${slug}-${crypto.randomBytes(2).toString('hex')}`;

  const preparedFiles = rawFiles.map((f) => {
    const { relPath, fullPath } = resolveRepoPath(f.path, baseDir);
    const ext = path.extname(relPath).toLowerCase();
    if (!ALLOWED_WRITE_EXTENSIONS.has(ext)) {
      throw new Error(`Extensão não permitida para edição pelo ARVION: ${relPath}`);
    }
    const newContent = String(f.newContent ?? '');
    if (newContent.length > 260_000) {
      throw new Error(`Conteúdo excede 260 KB em ${relPath}.`);
    }
    const existed = fs.existsSync(fullPath);
    const oldContent = existed ? fs.readFileSync(fullPath, 'utf8') : '';
    const diff = OrionCore.computeLineDiff(oldContent, newContent);
    return {
      path: relPath,
      action: existed ? 'modify' : 'create',
      existed,
      oldContent,
      newContent,
      diffStats: {
        added: diff.added,
        removed: diff.removed,
        unchanged: diff.unchanged,
      },
      diffOps: diff.ops.slice(0, 160),
    };
  });

  const proposal = {
    id: `arv_${crypto.randomBytes(6).toString('hex')}`,
    title,
    summary,
    branchName,
    status: 'draft',
    files: preparedFiles,
    testResults: null,
    previewInfo: null,
    githubSync: null,
    createdAt: Date.now(),
    createdBy: actorUser.username,
    approvedAt: null,
    approvedBy: null,
    appliedAt: null,
    revertedAt: null,
  };

  store.proposals.unshift(proposal);
  store.proposals = store.proposals.slice(0, 40);
  appendAudit(store, actorUser, 'Proposta criada', `${proposal.title} (${proposal.branchName})`, { proposalId: proposal.id });
  return proposal;
}

function applyProposalLocally(store, actorUser, proposalId, baseDir = ROOT_DIR) {
  if (!Accounts.isVerifiedCreatorUser(actorUser)) {
    throw new Error('Acesso negado: aprovação exclusiva do Criador.');
  }
  const prop = store.proposals.find((p) => p.id === proposalId);
  if (!prop) throw new Error('Proposta não encontrada.');
  if (prop.status === 'applied') throw new Error('Esta proposta já foi aplicada.');
  if (IS_SERVERLESS && path.resolve(baseDir) === ROOT_DIR) {
    throw new Error('Ambiente serverless read-only: use a sincronização de branch via conector GitHub.');
  }

  for (const file of prop.files) {
    const { fullPath } = resolveRepoPath(file.path, baseDir);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, file.newContent, 'utf8');
  }

  prop.status = 'applied';
  prop.approvedAt = prop.approvedAt || Date.now();
  prop.approvedBy = actorUser.username;
  prop.appliedAt = Date.now();
  appendAudit(store, actorUser, 'Proposta aplicada com aprovação', `${prop.title} (${prop.files.length} arquivo(s))`, { proposalId: prop.id });
  return prop;
}

function revertProposalLocally(store, actorUser, proposalId, baseDir = ROOT_DIR) {
  if (!Accounts.isVerifiedCreatorUser(actorUser)) {
    throw new Error('Acesso negado: reversão exclusiva do Criador.');
  }
  const prop = store.proposals.find((p) => p.id === proposalId);
  if (!prop) throw new Error('Proposta não encontrada.');
  if (prop.status !== 'applied') throw new Error('Apenas propostas aplicadas podem ser revertidas.');
  if (IS_SERVERLESS && path.resolve(baseDir) === ROOT_DIR) {
    throw new Error('Ambiente serverless read-only: reverta a branch diretamente pelo conector GitHub.');
  }

  for (const file of prop.files) {
    const { fullPath } = resolveRepoPath(file.path, baseDir);
    if (file.existed) {
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, file.oldContent, 'utf8');
    } else if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }

  prop.status = 'reverted';
  prop.revertedAt = Date.now();
  appendAudit(store, actorUser, 'Alteração revertida', prop.title, { proposalId: prop.id });
  return prop;
}

function listDirSafe(subPath = '', baseDir = ROOT_DIR) {
  const cleanSub = String(subPath || '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  let targetDir = path.resolve(baseDir);
  if (cleanSub) {
    const resolved = resolveRepoPath(cleanSub, baseDir);
    targetDir = resolved.fullPath;
  }
  if (!fs.existsSync(targetDir)) throw new Error(`Diretório não encontrado: ${cleanSub || '.'}`);
  const st = fs.statSync(targetDir);
  if (!st.isDirectory()) throw new Error(`O caminho não é um diretório: ${cleanSub || '.'}`);
  const skipDirs = new Set(['node_modules', '.git', '.data', '.playwright-cli', '.gmp_cache']);
  const entries = fs.readdirSync(targetDir, { withFileTypes: true })
    .filter((ent) => {
      if (skipDirs.has(ent.name) || ent.name.startsWith('.')) return false;
      const rel = cleanSub ? `${cleanSub}/${ent.name}` : ent.name;
      return isSafeRepoRelativePath(rel);
    })
    .map((ent) => {
      const rel = cleanSub ? `${cleanSub}/${ent.name}` : ent.name;
      let size = 0;
      if (ent.isFile()) {
        try { size = fs.statSync(path.join(targetDir, ent.name)).size; } catch {}
      }
      return {
        name: ent.name,
        path: rel,
        type: ent.isDirectory() ? 'dir' : 'file',
        size,
      };
    })
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : (a.type === 'dir' ? -1 : 1)));
  return { path: cleanSub || '.', entries: entries.slice(0, 200) };
}

function readFileSliceSafe(relPath, startLine = 1, endLine = 400, baseDir = ROOT_DIR) {
  const full = readRepoFile(relPath, baseDir);
  const allLines = full.content.split(/\r?\n/);
  const s = Math.max(1, Number(startLine) || 1);
  const e = Math.min(allLines.length, Math.max(s, Number(endLine) || (s + 399)));
  const slice = allLines.slice(s - 1, e).map((line, i) => `${s + i}: ${line}`).join('\n');
  return {
    path: full.path,
    totalLines: allLines.length,
    startLine: s,
    endLine: e,
    content: slice.slice(0, 36_000),
  };
}

function grepRepo(query, subPath = '', baseDir = ROOT_DIR, maxMatches = 60) {
  const needle = String(query || '').trim();
  if (!needle) throw new Error('Informe um termo para busca no código.');
  const lowerNeedle = needle.toLowerCase();
  const cleanSub = String(subPath || '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  let startDir = path.resolve(baseDir);
  if (cleanSub) {
    const resolved = resolveRepoPath(cleanSub, baseDir);
    startDir = resolved.fullPath;
  }
  const matches = [];
  const skipDirs = new Set(['node_modules', '.git', '.data', '.playwright-cli', '.gmp_cache', 'public']);

  function scanFile(fullPath, rel) {
    if (matches.length >= maxMatches) return;
    const ext = path.extname(rel).toLowerCase();
    if (!ALLOWED_WRITE_EXTENSIONS.has(ext)) return;
    let st;
    try { st = fs.statSync(fullPath); } catch { return; }
    if (!st.isFile() || st.size > 320_000) return;
    let lines;
    try {
      lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
    } catch { return; }
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].toLowerCase().includes(lowerNeedle)) {
        matches.push({ path: rel, line: i + 1, text: lines[i].trim().slice(0, 180) });
        if (matches.length >= maxMatches) break;
      }
    }
  }

  function walk(dir, relPrefix = '') {
    if (matches.length >= maxMatches) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (matches.length >= maxMatches) break;
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        if (skipDirs.has(ent.name) || ent.name.startsWith('.')) continue;
        walk(path.join(dir, ent.name), rel);
      } else if (ent.isFile() && isSafeRepoRelativePath(rel)) {
        scanFile(path.join(dir, ent.name), rel);
      }
    }
  }

  if (fs.existsSync(startDir)) {
    const st = fs.statSync(startDir);
    if (st.isFile()) scanFile(startDir, cleanSub);
    else walk(startDir, cleanSub);
  }
  return matches;
}

function createAgentSession(store, actorUser, goal, providerLabel = 'Gemini 4 Hydrogen') {
  if (!Accounts.isVerifiedCreatorUser(actorUser)) {
    throw new Error('Acesso negado: o NEXUS Studio Autônomo é exclusivo do Criador verificado.');
  }
  if (!Array.isArray(store.agentSessions)) store.agentSessions = [];
  const session = {
    id: `ags_${crypto.randomBytes(6).toString('hex')}`,
    goal: Accounts.sanitizeMultilineText(goal || '', 1200),
    providerLabel: Accounts.sanitizeText(providerLabel, 80),
    status: 'running',
    createdAt: Date.now(),
    finishedAt: null,
    revertedAt: null,
    actorUsername: actorUser.username,
    snapshots: {}, // relPath -> { existed, oldContent }
    changedFiles: [], // [{ path, action, diffStats, diffOps }]
    steps: [],
    summary: '',
  };
  store.agentSessions.unshift(session);
  store.agentSessions = store.agentSessions.slice(0, 15);
  return session;
}

function capturePreMutationSnapshot(session, relPath, fullPath) {
  if (!session) return;
  if (!session.snapshots) session.snapshots = {};
  if (Object.prototype.hasOwnProperty.call(session.snapshots, relPath)) return;
  const existed = fs.existsSync(fullPath);
  session.snapshots[relPath] = {
    existed,
    oldContent: existed ? fs.readFileSync(fullPath, 'utf8') : '',
  };
}

function recordSessionFileChange(session, relPath, action, oldContent, newContent) {
  if (!session) return null;
  const diff = OrionCore.computeLineDiff(oldContent, newContent);
  const entry = {
    path: relPath,
    action,
    diffStats: {
      added: diff.added,
      removed: diff.removed,
      unchanged: diff.unchanged,
    },
    diffOps: diff.ops.slice(0, 140),
  };
  const existingIdx = session.changedFiles.findIndex((f) => f.path === relPath);
  if (existingIdx >= 0) session.changedFiles[existingIdx] = entry;
  else session.changedFiles.push(entry);
  return entry;
}

function assertWriteAllowedForAgent(relPath, baseDir = ROOT_DIR) {
  const { relPath: clean, fullPath } = resolveRepoPath(relPath, baseDir);
  const ext = path.extname(clean).toLowerCase();
  if (!ALLOWED_WRITE_EXTENSIONS.has(ext)) {
    throw new Error(`Extensão bloqueada pelo NEXUS Studio: ${clean}`);
  }
  if (IS_SERVERLESS && path.resolve(baseDir) === ROOT_DIR) {
    throw new Error('Ambiente serverless read-only: use propostas/GitHub para editar arquivos.');
  }
  return { clean, fullPath };
}

function writeFileSafe(relPath, content, session = null, baseDir = ROOT_DIR) {
  const { clean, fullPath } = assertWriteAllowedForAgent(relPath, baseDir);
  const nextText = String(content ?? '');
  if (nextText.length > 260_000) {
    throw new Error(`Conteúdo excede 260 KB em ${clean}.`);
  }
  capturePreMutationSnapshot(session, clean, fullPath);
  const existed = fs.existsSync(fullPath);
  const oldContent = existed ? fs.readFileSync(fullPath, 'utf8') : '';
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, nextText, 'utf8');
  const change = recordSessionFileChange(session, clean, existed ? 'modify' : 'create', oldContent, nextText);
  return {
    ok: true,
    path: clean,
    action: existed ? 'modify' : 'create',
    bytes: Buffer.byteLength(nextText, 'utf8'),
    diffStats: change?.diffStats || null,
    diffOps: change?.diffOps || [],
  };
}

function replaceFileSafe(relPath, targetContent, replacementContent, session = null, baseDir = ROOT_DIR) {
  const { clean, fullPath } = assertWriteAllowedForAgent(relPath, baseDir);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Arquivo não encontrado para edição: ${clean}`);
  }
  const current = fs.readFileSync(fullPath, 'utf8');
  const target = String(targetContent ?? '');
  const replacement = String(replacementContent ?? '');
  if (!target) throw new Error('targetContent não pode ser vazio em replace_file.');
  const firstIdx = current.indexOf(target);
  if (firstIdx === -1) {
    throw new Error(`Trecho alvo não encontrado em ${clean}. Leia o arquivo antes para copiar o texto exato.`);
  }
  const secondIdx = current.indexOf(target, firstIdx + target.length);
  if (secondIdx !== -1) {
    throw new Error(`Trecho alvo aparece múltiplas vezes em ${clean}. Inclua mais contexto para edição única.`);
  }
  const nextText = current.slice(0, firstIdx) + replacement + current.slice(firstIdx + target.length);
  if (nextText.length > 260_000) {
    throw new Error(`Arquivo resultante excede 260 KB em ${clean}.`);
  }
  capturePreMutationSnapshot(session, clean, fullPath);
  fs.writeFileSync(fullPath, nextText, 'utf8');
  const change = recordSessionFileChange(session, clean, 'modify', current, nextText);
  return {
    ok: true,
    path: clean,
    action: 'modify',
    diffStats: change?.diffStats || null,
    diffOps: change?.diffOps || [],
  };
}

function deleteFileSafe(relPath, session = null, baseDir = ROOT_DIR) {
  const { clean, fullPath } = assertWriteAllowedForAgent(relPath, baseDir);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Arquivo não encontrado para exclusão: ${clean}`);
  }
  capturePreMutationSnapshot(session, clean, fullPath);
  const oldContent = fs.readFileSync(fullPath, 'utf8');
  fs.unlinkSync(fullPath);
  const change = recordSessionFileChange(session, clean, 'delete', oldContent, '');
  return {
    ok: true,
    path: clean,
    action: 'delete',
    diffStats: change?.diffStats || null,
    diffOps: change?.diffOps || [],
  };
}

function rollbackAgentSession(store, actorUser, sessionId, baseDir = ROOT_DIR) {
  if (!Accounts.isVerifiedCreatorUser(actorUser)) {
    throw new Error('Acesso negado: reversão exclusiva do Criador.');
  }
  const session = (store.agentSessions || []).find((s) => s.id === sessionId);
  if (!session) throw new Error('Sessão do NEXUS Studio não encontrada.');
  if (session.status === 'reverted') throw new Error('Esta sessão já foi revertida.');
  if (IS_SERVERLESS && path.resolve(baseDir) === ROOT_DIR) {
    throw new Error('Ambiente serverless read-only.');
  }

  const entries = Object.entries(session.snapshots || {});
  const restored = [];
  for (const [relPath, snap] of entries) {
    const { fullPath } = resolveRepoPath(relPath, baseDir);
    if (snap.existed) {
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, snap.oldContent ?? '', 'utf8');
      restored.push({ path: relPath, action: 'restored' });
    } else if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      restored.push({ path: relPath, action: 'removed' });
    }
  }
  session.status = 'reverted';
  session.revertedAt = Date.now();
  appendAudit(store, actorUser, 'Sessão NEXUS Studio revertida', `${session.goal.slice(0, 60)} (${restored.length} arquivo(s))`, { sessionId: session.id });
  return { session: toPublicAgentSession(session), restored };
}

function toPublicAgentSession(session) {
  if (!session) return null;
  return {
    id: session.id,
    goal: session.goal,
    providerLabel: session.providerLabel,
    status: session.status,
    createdAt: session.createdAt,
    finishedAt: session.finishedAt,
    revertedAt: session.revertedAt,
    actorUsername: session.actorUsername,
    changedFiles: (session.changedFiles || []).map((f) => ({
      path: f.path,
      action: f.action,
      diffStats: f.diffStats,
      diffOps: (f.diffOps || []).slice(0, 100),
    })),
    snapshotCount: Object.keys(session.snapshots || {}).length,
    steps: (session.steps || []).slice(-40),
    summary: session.summary || '',
  };
}

function getConnectorsPublicStatus(store) {
  const gh = store.connectors?.github || {};
  const vc = store.connectors?.vercel || {};
  const gpt = store.connectors?.chatgpt || {};
  const claude = store.connectors?.claude || {};
  const envGhToken = (process.env.GITHUB_TOKEN || '').trim();
  const envVcToken = (process.env.VERCEL_TOKEN || '').trim();
  const envOpenAiKey = (process.env.OPENAI_API_KEY || '').trim();
  const envAnthropicKey = (process.env.ANTHROPIC_API_KEY || '').trim();
  const ghToken = decryptSecret(gh.tokenEnc) || envGhToken;
  const vcToken = decryptSecret(vc.tokenEnc) || envVcToken;
  const gptKey = decryptSecret(gpt.apiKeyEnc) || envOpenAiKey;
  const claudeKey = decryptSecret(claude.apiKeyEnc) || envAnthropicKey;

  return {
    github: {
      configured: Boolean(ghToken && gh.owner && gh.repo),
      owner: gh.owner || '',
      repo: gh.repo || '',
      defaultBranch: gh.defaultBranch || 'main',
      tokenHint: ghToken ? maskSecret(ghToken) : '',
      source: decryptSecret(gh.tokenEnc) ? 'connector-store' : (envGhToken ? 'env' : 'none'),
      permissions: sanitizeGithubPermissions(gh.permissions),
      updatedAt: gh.updatedAt || null,
    },
    vercel: {
      configured: Boolean(vcToken && vc.projectId),
      projectId: vc.projectId || '',
      teamId: vc.teamId || '',
      tokenHint: vcToken ? maskSecret(vcToken) : '',
      source: decryptSecret(vc.tokenEnc) ? 'connector-store' : (envVcToken ? 'env' : 'none'),
      updatedAt: vc.updatedAt || null,
    },
    chatgpt: {
      configured: Boolean(gptKey),
      enabled: gpt.enabled !== false,
      model: gpt.model || 'gpt-4.1',
      baseUrl: gpt.baseUrl || 'https://api.openai.com/v1',
      tokenHint: gptKey ? maskSecret(gptKey) : '',
      source: decryptSecret(gpt.apiKeyEnc) ? 'connector-store' : (envOpenAiKey ? 'env' : 'none'),
      permissions: sanitizeAiConnectorPermissions(gpt.permissions),
      updatedAt: gpt.updatedAt || null,
    },
    claude: {
      configured: Boolean(claudeKey),
      enabled: claude.enabled !== false,
      model: claude.model || (process.env.ANTHROPIC_MODEL || 'claude-3-7-sonnet-latest'),
      tokenHint: claudeKey ? maskSecret(claudeKey) : '',
      source: decryptSecret(claude.apiKeyEnc) ? 'connector-store' : (envAnthropicKey ? 'env' : 'none'),
      permissions: sanitizeAiConnectorPermissions(claude.permissions),
      updatedAt: claude.updatedAt || null,
    },
    vaultBuilder: {
      enabled: store.connectors?.vaultBuilder?.enabled !== false,
      permissions: sanitizeAiConnectorPermissions(store.connectors?.vaultBuilder?.permissions),
      updatedAt: store.connectors?.vaultBuilder?.updatedAt || null,
    },
    mcpServers: (store.connectors?.mcpServers || []).map((srv) => ({
      id: srv.id,
      name: srv.name,
      url: srv.url,
      tools: srv.tools || [],
      enabled: srv.enabled !== false,
      hasAuthToken: Boolean(srv.tokenEnc),
      tokenHint: srv.tokenEnc ? maskSecret(decryptSecret(srv.tokenEnc)) : '',
      updatedAt: srv.updatedAt || null,
    })),
    storageMode: IS_SERVERLESS ? 'ephemeral-readonly' : 'local-workspace',
  };
}

function toPublicProposal(prop) {
  return {
    id: prop.id,
    title: prop.title,
    summary: prop.summary,
    branchName: prop.branchName,
    status: prop.status,
    files: (prop.files || []).map((f) => ({
      path: f.path,
      action: f.action,
      existed: f.existed,
      diffStats: f.diffStats,
      diffOps: (f.diffOps || []).slice(0, 100),
    })),
    testResults: prop.testResults || null,
    previewInfo: prop.previewInfo || null,
    githubSync: prop.githubSync || null,
    createdAt: prop.createdAt,
    createdBy: prop.createdBy,
    approvedAt: prop.approvedAt,
    approvedBy: prop.approvedBy,
    appliedAt: prop.appliedAt,
    revertedAt: prop.revertedAt,
  };
}

module.exports = {
  ROOT_DIR,
  IS_SERVERLESS,
  ALLOWED_LOCAL_COMMANDS,
  ALLOWED_WRITE_EXTENSIONS,
  DEFAULT_GITHUB_PERMISSIONS,
  DEFAULT_AI_CONNECTOR_PERMISSIONS,
  sanitizeGithubPermissions,
  sanitizeAiConnectorPermissions,
  getArvionStorePath,
  encryptSecret,
  decryptSecret,
  maskSecret,
  isSafeRepoRelativePath,
  resolveRepoPath,
  isSafeExternalUrl,
  readArvionStore,
  writeArvionStore,
  appendAudit,
  listRepoTree,
  listDirSafe,
  readRepoFile,
  readFileSliceSafe,
  grepRepo,
  createAgentSession,
  writeFileSafe,
  replaceFileSafe,
  deleteFileSafe,
  rollbackAgentSession,
  toPublicAgentSession,
  createProposal,
  applyProposalLocally,
  revertProposalLocally,
  getConnectorsPublicStatus,
  toPublicProposal,
};
