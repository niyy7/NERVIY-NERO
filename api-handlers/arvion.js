const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Accounts = require('../lib/accountsCore');
const ArvionCore = require('../lib/arvionCore');
const AiVault = require('../lib/aiVaultCore');
const ApiSecurity = require('../lib/apiSecurity');
const BlenderStudioCore = require('../lib/blenderStudioCore');
const { getCurrentUserAsync, checkSameOrigin } = require('./auth');

const { GoogleGenAI, Type } = require('@google/genai');

function getGeminiStudioClient() {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function writeSseEvent(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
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

function getApkBuildInfo() {
  const apkPath = path.join(ArvionCore.ROOT_DIR, 'public', 'downloads', 'nexus-axiom-beta.apk');
  try {
    if (!fs.existsSync(apkPath)) return { exists: false, sizeBytes: 0, updatedAt: null, url: '/downloads/nexus-axiom-beta.apk' };
    const st = fs.statSync(apkPath);
    return {
      exists: true,
      sizeBytes: st.size,
      updatedAt: st.mtimeMs,
      url: '/downloads/nexus-axiom-beta.apk',
    };
  } catch {
    return { exists: false, sizeBytes: 0, updatedAt: null, url: '/downloads/nexus-axiom-beta.apk' };
  }
}

function listVaultBuilderModels(vault = AiVault.readVault()) {
  const list = [];
  for (const spec of AiVault.FREE_PROVIDER_CATALOG) {
    const resolved = AiVault.resolveProviderKey(spec.id, vault);
    const policy = AiVault.getEffectiveProviderPolicy(spec.id, vault);
    const hasInfinallBridge = spec.id === 'infinall' && Boolean(policy.customBaseUrl) && Boolean(policy.urlBridgeOnly);
    if (!resolved.apiKey && !hasInfinallBridge) continue;
    list.push({
      id: `vault:${spec.id}`,
      providerId: spec.id,
      name: spec.name,
      badge: spec.badge,
      model: policy.preferredModel || spec.defaultModel,
      source: resolved.apiKey ? resolved.source : 'url-bridge',
    });
  }
  for (const cai of (vault.customAis || [])) {
    if (!cai?.id) continue;
    list.push({
      id: `vault:custom:${cai.id}`,
      providerId: 'custom',
      name: `⚡ ${cai.name}`,
      badge: `IA Própria (${cai.mode || 'fallback'})`,
      model: cai.id,
      providerChain: cai.providerChain || [],
    });
  }
  return list;
}

function runSafeLocalCommand(commandKey) {
  const spec = ArvionCore.ALLOWED_LOCAL_COMMANDS[commandKey];
  if (!spec) {
    return Promise.reject(new Error('Comando não permitido na sandbox do ARVION.'));
  }
  const timeoutMs = commandKey === 'build_apk' ? 180_000 : 45_000;
  return new Promise((resolve) => {
    const startedAt = Date.now();
    execFile(
      spec.cmd,
      spec.args,
      {
        cwd: ArvionCore.ROOT_DIR,
        timeout: timeoutMs,
        maxBuffer: 2 * 1024 * 1024,
        shell: false,
      },
      (err, stdout, stderr) => {
        const combined = `${stdout || ''}\n${stderr || ''}`.trim().slice(-6000);
        resolve({
          commandKey,
          label: spec.label,
          ok: !err,
          exitCode: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
          durationMs: Date.now() - startedAt,
          output: combined || '(sem saída)',
          ranAt: Date.now(),
        });
      },
    );
  });
}

function resolveConnectorTokens(store) {
  const ghToken = ArvionCore.decryptSecret(store.connectors?.github?.tokenEnc) || (process.env.GITHUB_TOKEN || '').trim();
  const vcToken = ArvionCore.decryptSecret(store.connectors?.vercel?.tokenEnc) || (process.env.VERCEL_TOKEN || '').trim();
  const gptKey = ArvionCore.decryptSecret(store.connectors?.chatgpt?.apiKeyEnc) || (process.env.OPENAI_API_KEY || '').trim();
  const claudeKey = ArvionCore.decryptSecret(store.connectors?.claude?.apiKeyEnc) || (process.env.ANTHROPIC_API_KEY || '').trim();
  return { ghToken, vcToken, gptKey, claudeKey };
}

async function callSingleVaultProviderForBuilder(providerId, sysPrompt, userPrompt, vault) {
  const spec = AiVault.getProviderSpec(providerId);
  if (!spec) throw new Error(`Provedor ${providerId} não encontrado.`);
  const resolved = AiVault.resolveProviderKey(providerId, vault);
  const policy = AiVault.getEffectiveProviderPolicy(providerId, vault);
  const hasInfinallBridge = providerId === 'infinall' && Boolean(policy.customBaseUrl) && Boolean(policy.urlBridgeOnly);
  if (!resolved.apiKey && !hasInfinallBridge) {
    throw new Error(`Chave para ${spec.name} não configurada no Cofre de IAs.`);
  }
  const rawModel = policy.preferredModel || spec.defaultModel;
  const model = String(rawModel || '').includes('::') ? String(rawModel).split('::').pop() : rawModel;

  const baseUrl = String(policy.customBaseUrl || spec.baseUrl || '').replace(/\/+$/, '');
  const checked = ArvionCore.isSafeExternalUrl(baseUrl);
  if (!checked.ok) throw new Error(checked.error);
  const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
  const headers = {
    'Content-Type': 'application/json',
  };
  if (resolved.apiKey) {
    headers.Authorization = `Bearer ${resolved.apiKey}`;
  }
  if (providerId === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://nexus-nero.com/niy';
    headers['X-Title'] = 'NEXUS AXIOM Self-Builder';
  }
  const r = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 4096,
    }),
    signal: AbortSignal.timeout(55000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new Error(`${spec.name} retornou HTTP ${r.status}: ${data?.error?.message || 'falha na API'}`);
  }
  return {
    text: String(data?.choices?.[0]?.message?.content || data?.reply || '').trim(),
    modelLabel: `${spec.name} (${model})`,
  };
}

async function callArvionAiProvider(rawProviderId, sysPrompt, userPrompt, store, vault) {
  const providerId = String(rawProviderId || 'chatgpt').trim();
  const lower = providerId.toLowerCase();

  if (lower.startsWith('vault:')) {
    const vbCfg = store.connectors?.vaultBuilder || {};
    const perms = ArvionCore.sanitizeAiConnectorPermissions(vbCfg.permissions);
    if (vbCfg.enabled === false) {
      throw Object.assign(new Error('O Auto-Construtor via Cofre de IAs está desativado nas permissões.'), { status: 403 });
    }
    if (!perms.proposeUpdates || !perms.generateCode) {
      throw Object.assign(new Error('Permissão negada no Auto-Construtor: ative "Propor atualizações" e "Gerar código".'), { status: 403 });
    }
    const sub = providerId.slice(6);
    if (sub.startsWith('custom:')) {
      const customId = sub.slice(7);
      const customAi = (vault.customAis || []).find((c) => c.id === customId);
      if (!customAi) throw new Error('IA Própria selecionada não encontrada.');
      const mergedSys = customAi.systemPrompt ? `${customAi.systemPrompt}\n\n${sysPrompt}` : sysPrompt;
      let lastErr = null;
      for (const pid of (customAi.providerChain || [])) {
        try {
          const out = await callSingleVaultProviderForBuilder(pid, mergedSys, userPrompt, vault);
          if (out.text) return { ...out, perms, modelLabel: `${customAi.name} → ${out.modelLabel}` };
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('Nenhuma IA configurada na cadeia desta IA Própria respondeu.');
    }
    const out = await callSingleVaultProviderForBuilder(sub, sysPrompt, userPrompt, vault);
    return { ...out, perms };
  }

  const connId = lower === 'claude' ? 'claude' : 'chatgpt';
  const provCfg = store.connectors?.[connId] || {};
  const perms = ArvionCore.sanitizeAiConnectorPermissions(provCfg.permissions);
  if (provCfg.enabled === false) {
    throw Object.assign(new Error(`Conector ${connId === 'claude' ? 'Claude' : 'ChatGPT'} está desativado.`), { status: 403 });
  }
  if (!perms.proposeUpdates || !perms.generateCode) {
    throw Object.assign(new Error(`Permissão negada nas configurações do ${connId === 'claude' ? 'Claude' : 'ChatGPT'}: ative "Propor atualizações" e "Gerar código".`), { status: 403 });
  }
  const { gptKey, claudeKey } = resolveConnectorTokens(store);
  const apiKey = connId === 'claude' ? claudeKey : gptKey;
  if (!apiKey) {
    throw Object.assign(new Error(`Chave de API do ${connId === 'claude' ? 'Claude (Anthropic)' : 'ChatGPT (OpenAI)'} não configurada.`), { status: 400 });
  }

  if (connId === 'claude') {
    const model = provCfg.model || 'claude-3-7-sonnet-latest';
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: sysPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
      signal: AbortSignal.timeout(45000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      throw new Error(`Claude retornou HTTP ${r.status}: ${data?.error?.message || 'falha na API'}`);
    }
    const text = Array.isArray(data?.content)
      ? data.content.filter((b) => b?.type === 'text').map((b) => b.text).join('\n')
      : '';
    return { text: text.trim(), perms, modelLabel: `Claude (${model})` };
  }

  const baseUrl = String(provCfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const checked = ArvionCore.isSafeExternalUrl(baseUrl);
  if (!checked.ok) throw new Error(checked.error);
  const model = provCfg.model || 'gpt-4.1';
  const r = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 4096,
    }),
    signal: AbortSignal.timeout(45000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new Error(`ChatGPT retornou HTTP ${r.status}: ${data?.error?.message || 'falha na API'}`);
  }
  return { text: String(data?.choices?.[0]?.message?.content || '').trim(), perms, modelLabel: `ChatGPT (${model})` };
}

async function syncProposalToGitHubBranch(store, proposal) {
  const { ghToken } = resolveConnectorTokens(store);
  const ghPerms = ArvionCore.sanitizeGithubPermissions(store.connectors?.github?.permissions);
  if (!ghPerms.createBranches || !ghPerms.commitChanges) {
    throw new Error('Permissão do conector GitHub insuficiente: ative "Criar branches" e "Enviar commits" em ARVION → Conectores.');
  }
  const owner = store.connectors?.github?.owner || '';
  const repo = store.connectors?.github?.repo || '';
  const baseBranch = store.connectors?.github?.defaultBranch || 'main';
  if (!ghToken || !owner || !repo) {
    throw new Error('Conector GitHub incompleto (configure owner, repo e token com escopo repo).');
  }

  const headers = {
    Authorization: `Bearer ${ghToken}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'NEXUS-ARVION',
    'Content-Type': 'application/json',
  };

  const refRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${encodeURIComponent(baseBranch)}`, {
    headers,
    signal: AbortSignal.timeout(12000),
  });
  const refData = await refRes.json().catch(() => ({}));
  if (!refRes.ok || !refData?.object?.sha) {
    throw new Error(`Não foi possível ler branch base ${baseBranch} no GitHub (${refData?.message || refRes.status}).`);
  }

  const branchName = proposal.branchName;
  const createRefRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ref: `refs/heads/${branchName}`,
      sha: refData.object.sha,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!createRefRes.ok && createRefRes.status !== 422) {
    const errBody = await createRefRes.json().catch(() => ({}));
    throw new Error(`Falha ao criar branch ${branchName}: ${errBody?.message || createRefRes.status}`);
  }

  const commits = [];
  for (const file of proposal.files || []) {
    const fileUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${file.path.split('/').map(encodeURIComponent).join('/')}`;
    const existingRes = await fetch(`${fileUrl}?ref=${encodeURIComponent(branchName)}`, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    const existingData = existingRes.ok ? await existingRes.json().catch(() => null) : null;

    const putRes = await fetch(fileUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: `arvion: ${proposal.title} (${file.path})`,
        content: Buffer.from(String(file.newContent || ''), 'utf8').toString('base64'),
        branch: branchName,
        ...(existingData?.sha ? { sha: existingData.sha } : {}),
      }),
      signal: AbortSignal.timeout(12000),
    });
    const putData = await putRes.json().catch(() => ({}));
    if (!putRes.ok) {
      throw new Error(`Erro ao enviar ${file.path} para branch ${branchName}: ${putData?.message || putRes.status}`);
    }
    commits.push({ path: file.path, sha: putData?.commit?.sha || '' });
  }

  return {
    owner,
    repo,
    branchName,
    branchUrl: `https://github.com/${owner}/${repo}/tree/${branchName}`,
    commits,
    syncedAt: Date.now(),
  };
}

const RELEASE_EXCLUDED_DIRS = new Set([
  '.git',
  '.data',
  '.aistudio',
  'node_modules',
  'tmp',
  '.tmp',
  'dist',
  'coverage',
  '.vercel',
  '.next',
]);

const RELEASE_EXCLUDED_PATH_RE = /(^\.env(\.|$)|\/\.env(\.|$)|\.vault_key|\.session_secret|nexus-ai-vault\.json|nexus-accounts-backup\.json|accounts-store\.json|audit-logs\.json|klyra-store\.json|arvion-store\.json|nexus-ota-push\.json|\.(log|key|pem|keystore|jks)$|android\/app\/build\/|android\/\.gradle\/|android\/build\/)/i;
const TEXT_EXT_RE = /\.(js|mjs|cjs|ts|tsx|jsx|json|html|css|md|txt|sh|bat|xml|gradle|properties|yml|yaml|svg)$/i;
const SECRET_LEAK_RE = /(sk-or-v1-[a-zA-Z0-9]{16,}|sk-ant-[a-zA-Z0-9_-]{16,}|ghp_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9_]{20,}|AIza[0-9A-Za-z_-]{28,}|hf_[a-zA-Z0-9]{20,})/;

function gitBlobSha1(buf) {
  return crypto
    .createHash('sha1')
    .update(`blob ${buf.length}\0`)
    .update(buf)
    .digest('hex');
}

function collectSafeReleaseFilesForGitHub(rootDir) {
  const files = [];
  const skippedSecrets = [];
  const maxFileBytes = 45 * 1024 * 1024;

  function walk(dirRel) {
    const absDir = dirRel ? path.join(rootDir, dirRel) : rootDir;
    let entries = [];
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const rel = dirRel ? `${dirRel}/${ent.name}` : ent.name;
      const normRel = rel.replace(/\\/g, '/');
      if (ent.isDirectory()) {
        if (RELEASE_EXCLUDED_DIRS.has(ent.name)) continue;
        if (RELEASE_EXCLUDED_PATH_RE.test(`${normRel}/`)) continue;
        walk(normRel);
      } else if (ent.isFile()) {
        if (RELEASE_EXCLUDED_PATH_RE.test(normRel)) {
          skippedSecrets.push(normRel);
          continue;
        }
        const absFile = path.join(rootDir, normRel);
        let st;
        try { st = fs.statSync(absFile); } catch { continue; }
        if (!st || st.size > maxFileBytes) continue;
        const buf = fs.readFileSync(absFile);
        if (TEXT_EXT_RE.test(normRel) && st.size < 2 * 1024 * 1024) {
          const text = buf.toString('utf8');
          if (SECRET_LEAK_RE.test(text)) {
            skippedSecrets.push(normRel);
            continue;
          }
        }
        files.push({
          path: normRel,
          buf,
          sha: gitBlobSha1(buf),
          mode: normRel.endsWith('.sh') ? '100755' : '100644',
          isBinary: !TEXT_EXT_RE.test(normRel),
        });
      }
    }
  }

  walk('');
  return { files, skippedSecrets };
}

async function syncFullReleaseToGitHub(store, options = {}) {
  const { ghToken } = resolveConnectorTokens(store);
  const ghPerms = ArvionCore.sanitizeGithubPermissions(store.connectors?.github?.permissions);
  if (!ghPerms.commitChanges) {
    throw new Error('Permissão do conector GitHub insuficiente: ative "Gravar commits após aprovação" em ARVION → Conectores.');
  }
  const owner = store.connectors?.github?.owner || '';
  const repo = store.connectors?.github?.repo || '';
  const targetBranch = Accounts.sanitizeText(options.branch || store.connectors?.github?.defaultBranch || 'main', 80) || 'main';
  if (!ghToken || !owner || !repo) {
    throw new Error('Conector GitHub incompleto (configure owner, repo e Personal Access Token em ARVION → Conectores).');
  }

  const headers = {
    Authorization: `Bearer ${ghToken}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'NEXUS-ARVION',
    'Content-Type': 'application/json',
  };
  const apiBase = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  const refRes = await fetch(`${apiBase}/git/ref/heads/${encodeURIComponent(targetBranch)}`, {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  const refData = await refRes.json().catch(() => ({}));
  if (!refRes.ok || !refData?.object?.sha) {
    throw new Error(`Branch "${targetBranch}" não encontrada no GitHub (${refData?.message || refRes.status}).`);
  }
  const parentCommitSha = refData.object.sha;

  const commitRes = await fetch(`${apiBase}/git/commits/${encodeURIComponent(parentCommitSha)}`, {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  const commitData = await commitRes.json().catch(() => ({}));
  const remoteTreeSha = commitData?.tree?.sha || '';

  const remoteShaMap = new Map();
  if (remoteTreeSha) {
    const treeRes = await fetch(`${apiBase}/git/trees/${encodeURIComponent(remoteTreeSha)}?recursive=1`, {
      headers,
      signal: AbortSignal.timeout(20000),
    });
    const treeData = await treeRes.json().catch(() => ({}));
    if (treeRes.ok && Array.isArray(treeData?.tree)) {
      for (const item of treeData.tree) {
        if (item.type === 'blob' && item.path && item.sha) {
          remoteShaMap.set(item.path, item.sha);
        }
      }
    }
  }

  const { files, skippedSecrets } = collectSafeReleaseFilesForGitHub(ArvionCore.ROOT_DIR);
  const treeEntries = [];
  let uploadedBlobs = 0;

  const toUpload = [];
  for (const f of files) {
    const remoteSha = remoteShaMap.get(f.path);
    if (remoteSha && remoteSha === f.sha) {
      treeEntries.push({ path: f.path, mode: f.mode, type: 'blob', sha: remoteSha });
    } else {
      toUpload.push(f);
    }
  }

  const BATCH_SIZE = 6;
  for (let i = 0; i < toUpload.length; i += BATCH_SIZE) {
    const chunk = toUpload.slice(i, i + BATCH_SIZE);
    const uploaded = await Promise.all(chunk.map(async (f) => {
      const bRes = await fetch(`${apiBase}/git/blobs`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          content: f.buf.toString('base64'),
          encoding: 'base64',
        }),
        signal: AbortSignal.timeout(60000),
      });
      const bData = await bRes.json().catch(() => ({}));
      if (!bRes.ok || !bData?.sha) {
        throw new Error(`Falha ao enviar ${f.path}: ${bData?.message || bRes.status}`);
      }
      uploadedBlobs += 1;
      return { path: f.path, mode: f.mode, type: 'blob', sha: bData.sha };
    }));
    treeEntries.push(...uploaded);
  }

  const newTreeRes = await fetch(`${apiBase}/git/trees`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ tree: treeEntries }),
    signal: AbortSignal.timeout(25000),
  });
  const newTreeData = await newTreeRes.json().catch(() => ({}));
  if (!newTreeRes.ok || !newTreeData?.sha) {
    throw new Error(`Falha ao criar árvore no GitHub: ${newTreeData?.message || newTreeRes.status}`);
  }

  const commitMsg = Accounts.sanitizeText(
    options.message || 'chore(release): sync NEXUS AXIOM Web + APK bundle (secrets excluded)',
    140,
  );
  const newCommitRes = await fetch(`${apiBase}/git/commits`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: commitMsg,
      tree: newTreeData.sha,
      parents: [parentCommitSha],
    }),
    signal: AbortSignal.timeout(15000),
  });
  const newCommitData = await newCommitRes.json().catch(() => ({}));
  if (!newCommitRes.ok || !newCommitData?.sha) {
    throw new Error(`Falha ao criar commit no GitHub: ${newCommitData?.message || newCommitRes.status}`);
  }

  const patchRefRes = await fetch(`${apiBase}/git/refs/heads/${encodeURIComponent(targetBranch)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ sha: newCommitData.sha, force: false }),
    signal: AbortSignal.timeout(15000),
  });
  const patchRefData = await patchRefRes.json().catch(() => ({}));
  if (!patchRefRes.ok) {
    throw new Error(`Falha ao atualizar branch ${targetBranch}: ${patchRefData?.message || patchRefRes.status}`);
  }

  const repoUrl = `https://github.com/${owner}/${repo}`;
  const commitUrl = `${repoUrl}/commit/${newCommitData.sha}`;
  const apkExists = files.some((f) => f.path === 'public/downloads/nexus-axiom-beta.apk');
  const apkDownloadUrl = apkExists
    ? `https://github.com/${owner}/${repo}/raw/${encodeURIComponent(targetBranch)}/public/downloads/nexus-axiom-beta.apk`
    : '';

  return {
    owner,
    repo,
    branch: targetBranch,
    commitSha: newCommitData.sha,
    commitUrl,
    repoUrl,
    apkDownloadUrl,
    filesSynced: treeEntries.length,
    uploadedBlobs,
    skippedSecretsCount: skippedSecrets.length,
    syncedAt: Date.now(),
  };
}

module.exports = async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const currentUser = await getCurrentUserAsync(req, res);
  if (currentUser === undefined) return;
  if (!currentUser) {
    return sendJson(res, 401, { error: 'Autenticação necessária para acessar o ARVION.' });
  }
  if (!Accounts.isVerifiedCreatorUser(currentUser)) {
    return sendJson(res, 403, { error: 'Acesso restrito: operações de engenharia e conectores do ARVION são exclusivas do Criador verificado.' });
  }

  const url = new URL(req.url || '/api/arvion', 'http://localhost');
  const action = url.searchParams.get('action') || 'overview';
  const store = ArvionCore.readArvionStore();

  if (req.method === 'GET') {
    if (action === 'overview') {
      return sendJson(res, 200, {
        ok: true,
        geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
        connectors: ArvionCore.getConnectorsPublicStatus(store),
        vaultModels: listVaultBuilderModels(),
        apkInfo: getApkBuildInfo(),
        proposals: store.proposals.map(ArvionCore.toPublicProposal),
        agentSessions: (store.agentSessions || []).map(ArvionCore.toPublicAgentSession),
        auditLog: store.auditLog.slice(0, 50),
        repoTree: ArvionCore.listRepoTree(ArvionCore.ROOT_DIR, 180),
        commands: Object.entries(ArvionCore.ALLOWED_LOCAL_COMMANDS).map(([id, spec]) => ({ id, label: spec.label })),
      });
    }

    if (action === 'file') {
      const filePath = url.searchParams.get('path') || '';
      try {
        const fileData = ArvionCore.readRepoFile(filePath, ArvionCore.ROOT_DIR);
        return sendJson(res, 200, { ok: true, file: fileData });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (action === 'blender_addon_download') {
      const addonPath = path.join(ArvionCore.ROOT_DIR, 'tools', 'blender-addon', 'nexus_blender_bridge.py');
      if (!fs.existsSync(addonPath)) {
        return sendJson(res, 404, { error: 'Addon nexus_blender_bridge.py não encontrado no servidor.' });
      }
      const scriptText = fs.readFileSync(addonPath, 'utf8');
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="nexus_blender_bridge.py"');
      res.setHeader('Cache-Control', 'no-store');
      return res.end(scriptText);
    }

    if (action === 'blender_manifest_download') {
      const manifestPath = path.join(ArvionCore.ROOT_DIR, 'tools', 'blender-addon', 'blender_manifest.toml');
      if (!fs.existsSync(manifestPath)) {
        return sendJson(res, 404, { error: 'Manifesto blender_manifest.toml não encontrado no servidor.' });
      }
      const tomlText = fs.readFileSync(manifestPath, 'utf8');
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/toml; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="blender_manifest.toml"');
      res.setHeader('Cache-Control', 'no-store');
      return res.end(tomlText);
    }

    if (action === 'blender_bridge_token') {
      const token = crypto.randomBytes(18).toString('base64url');
      return sendJson(res, 200, {
        ok: true,
        recommendedPort: 8765,
        suggestedToken: token,
        instructions: 'Cole este token nas preferências do addon NEXUS Blender Bridge em 127.0.0.1:8765 e no painel Bridge do NEXUS 3D Studio.',
      });
    }

    return sendJson(res, 400, { error: 'Ação GET inválida.' });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
  }

  const parsed = parseBody(req);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const body = parsed.data;
  const postAction = body.action || action;

  if (postAction === 'run_tests') {
    const commandKey = String(body.commandKey || 'test').trim();
    if (!ArvionCore.ALLOWED_LOCAL_COMMANDS[commandKey]) {
      return sendJson(res, 400, { error: 'Comando não permitido na lista segura.' });
    }
    const result = await runSafeLocalCommand(commandKey);
    if (body.proposalId) {
      const prop = store.proposals.find((p) => p.id === body.proposalId);
      if (prop) {
        prop.testResults = result;
        if (result.ok && prop.status === 'draft') prop.status = 'tested';
      }
    }
    ArvionCore.appendAudit(store, currentUser, `Execução ${commandKey}`, result.ok ? `Passou (${result.durationMs}ms)` : `Falhou (código ${result.exitCode})`);
    ArvionCore.writeArvionStore(store);
    return sendJson(res, 200, {
      ok: true,
      result,
      apkInfo: getApkBuildInfo(),
      proposals: store.proposals.map(ArvionCore.toPublicProposal),
      auditLog: store.auditLog.slice(0, 50),
    });
  }

  if (postAction === 'create_proposal') {
    try {
      const prop = ArvionCore.createProposal(store, currentUser, body, ArvionCore.ROOT_DIR);
      ArvionCore.writeArvionStore(store);
      return sendJson(res, 201, {
        ok: true,
        proposal: ArvionCore.toPublicProposal(prop),
        proposals: store.proposals.map(ArvionCore.toPublicProposal),
        auditLog: store.auditLog.slice(0, 50),
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'apply_proposal') {
    try {
      const prop = ArvionCore.applyProposalLocally(store, currentUser, body.proposalId, ArvionCore.ROOT_DIR);
      ArvionCore.writeArvionStore(store);
      return sendJson(res, 200, {
        ok: true,
        proposal: ArvionCore.toPublicProposal(prop),
        proposals: store.proposals.map(ArvionCore.toPublicProposal),
        auditLog: store.auditLog.slice(0, 50),
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'revert_proposal') {
    try {
      const prop = ArvionCore.revertProposalLocally(store, currentUser, body.proposalId, ArvionCore.ROOT_DIR);
      ArvionCore.writeArvionStore(store);
      return sendJson(res, 200, {
        ok: true,
        proposal: ArvionCore.toPublicProposal(prop),
        proposals: store.proposals.map(ArvionCore.toPublicProposal),
        auditLog: store.auditLog.slice(0, 50),
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'reject_proposal') {
    const prop = store.proposals.find((p) => p.id === body.proposalId);
    if (!prop) return sendJson(res, 404, { error: 'Proposta não encontrada.' });
    prop.status = 'rejected';
    ArvionCore.appendAudit(store, currentUser, 'Proposta descartada', prop.title, { proposalId: prop.id });
    ArvionCore.writeArvionStore(store);
    return sendJson(res, 200, {
      ok: true,
      proposals: store.proposals.map(ArvionCore.toPublicProposal),
      auditLog: store.auditLog.slice(0, 50),
    });
  }

  if (postAction === 'push_github_branch') {
    const prop = store.proposals.find((p) => p.id === body.proposalId);
    if (!prop) return sendJson(res, 404, { error: 'Proposta não encontrada.' });
    try {
      const syncInfo = await syncProposalToGitHubBranch(store, prop);
      prop.githubSync = syncInfo;
      ArvionCore.appendAudit(store, currentUser, 'Branch criada no GitHub', `${syncInfo.owner}/${syncInfo.repo}@${syncInfo.branchName}`, { proposalId: prop.id });
      ArvionCore.writeArvionStore(store);
      return sendJson(res, 200, {
        ok: true,
        proposal: ArvionCore.toPublicProposal(prop),
        proposals: store.proposals.map(ArvionCore.toPublicProposal),
        auditLog: store.auditLog.slice(0, 50),
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'sync_full_release_github') {
    try {
      const release = await syncFullReleaseToGitHub(store, body);
      ArvionCore.appendAudit(
        store,
        currentUser,
        'Release Web + APK sincronizada no GitHub',
        `${release.owner}/${release.repo}@${release.branch} (${release.uploadedBlobs} blobs novos, ${release.filesSynced} arquivos, ${release.skippedSecretsCount} segredos protegidos)`,
      );
      ArvionCore.writeArvionStore(store);
      return sendJson(res, 200, {
        ok: true,
        release,
        auditLog: store.auditLog.slice(0, 50),
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'ai_propose_update') {
    const providerId = String(body.provider || 'chatgpt').trim();
    const filePath = String(body.path || '').trim();
    const instruction = Accounts.sanitizeMultilineText(body.instruction || '', 1600);
    if (!filePath || instruction.length < 6) {
      return sendJson(res, 400, { error: 'Informe o arquivo alvo e uma instrução clara (mínimo 6 caracteres).' });
    }

    let fileData;
    try {
      fileData = ArvionCore.readRepoFile(filePath, ArvionCore.ROOT_DIR);
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }

    const vault = AiVault.readVault();
    const vbPerms = ArvionCore.sanitizeAiConnectorPermissions(store.connectors?.vaultBuilder?.permissions);
    const connPerms = providerId.startsWith('vault:')
      ? vbPerms
      : ArvionCore.sanitizeAiConnectorPermissions(store.connectors?.[providerId === 'claude' ? 'claude' : 'chatgpt']?.permissions);

    let relatedContext = '';
    if (connPerms.readRepo && Array.isArray(body.relatedPaths)) {
      const extras = body.relatedPaths.slice(0, 3).map((rp) => {
        try {
          const rf = ArvionCore.readRepoFile(rp, ArvionCore.ROOT_DIR);
          return `--- Referência (${rf.path}) ---\n${rf.content.slice(0, 12000)}`;
        } catch {
          return '';
        }
      }).filter(Boolean);
      if (extras.length) relatedContext = `\n\nContexto adicional do repositório:\n${extras.join('\n\n')}`;
    }

    const sourceSnippet = connPerms.readRepo
      ? `Arquivo atual (${fileData.path}):\n\`\`\`\n${fileData.content.slice(0, 60000)}\n\`\`\`${relatedContext}`
      : 'Nota: A permissão "Ler repositório" está desativada. Gere uma proposta baseada apenas na instrução e no caminho informado.';

    const sysPrompt = 'Você é o engenheiro sênior autônomo do NEXUS AXIOM via ARVION. Retorne APENAS o conteúdo completo atualizado do arquivo solicitado dentro de um único bloco ```...``` sem omitir código.';
    const userPrompt = `Objetivo do Criador: ${instruction}\nCaminho do arquivo: ${fileData.path}\n\n${sourceSnippet}`;

    try {
      const aiRes = await callArvionAiProvider(providerId, sysPrompt, userPrompt, store, vault);
      const fenceMatch = /```[a-zA-Z0-9_-]*\n([\s\S]*?)```/.exec(aiRes.text);
      const cleanCode = (fenceMatch ? fenceMatch[1] : aiRes.text).trim();
      if (!cleanCode) {
        return sendJson(res, 502, { error: 'A IA conectada não retornou conteúdo utilizável para a proposta.' });
      }

      const prop = ArvionCore.createProposal(store, currentUser, {
        title: `[${aiRes.modelLabel.slice(0, 32)}] ${instruction.slice(0, 72)}`,
        summary: `Proposta gerada via ${aiRes.modelLabel}. Revise o diff antes de aplicar ou compilar APK.`,
        files: [{ path: fileData.path, newContent: `${cleanCode}\n` }],
      }, ArvionCore.ROOT_DIR);

      ArvionCore.writeArvionStore(store);
      return sendJson(res, 201, {
        ok: true,
        proposal: ArvionCore.toPublicProposal(prop),
        proposals: store.proposals.map(ArvionCore.toPublicProposal),
        auditLog: store.auditLog.slice(0, 50),
      });
    } catch (err) {
      return sendJson(res, err.status || 502, { error: `Falha ao gerar proposta via IA: ${err.message}` });
    }
  }

  if (postAction === 'rollback_agent_session') {
    try {
      const result = ArvionCore.rollbackAgentSession(store, currentUser, body.sessionId, ArvionCore.ROOT_DIR);
      ArvionCore.writeArvionStore(store);
      return sendJson(res, 200, {
        ok: true,
        ...result,
        agentSessions: (store.agentSessions || []).map(ArvionCore.toPublicAgentSession),
        auditLog: store.auditLog.slice(0, 50),
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'ai_agent_stream') {
    const goal = Accounts.sanitizeMultilineText(body.goal || body.instruction || '', 2200);
    if (goal.length < 4) {
      return sendJson(res, 400, { error: 'Descreva o comando ou alteração para o NEXUS Studio executar.' });
    }
    const preferredProvider = String(body.provider || 'gemini-4-hydrogen').trim();
    const geminiAi = getGeminiStudioClient();
    const vault = AiVault.readVault();

    if (preferredProvider === 'gemini-4-hydrogen' && !geminiAi && !listVaultBuilderModels(vault).length) {
      return sendJson(res, 400, { error: 'Chave Gemini ou provedor no Cofre de IAs não configurado no servidor.' });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const providerLabel = preferredProvider === 'gemini-4-hydrogen' && geminiAi
      ? 'NEXUS Studio · Gemini 4 Hydrogen'
      : preferredProvider;
    const session = ArvionCore.createAgentSession(store, currentUser, goal, providerLabel);
    ArvionCore.writeArvionStore(store);
    writeSseEvent(res, 'session', {
      sessionId: session.id,
      providerLabel: session.providerLabel,
      goal: session.goal,
    });

    const recordStep = (type, detail) => {
      const step = { id: `st_${Date.now().toString(36)}_${session.steps.length}`, at: Date.now(), type, detail };
      session.steps.push(step);
      return step;
    };

    async function executeStudioTool(name, rawArgs = {}) {
      const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
      if (name === 'list_dir') {
        return ArvionCore.listDirSafe(args.subPath || '', ArvionCore.ROOT_DIR);
      }
      if (name === 'view_file') {
        return ArvionCore.readFileSliceSafe(args.path, args.startLine || 1, args.endLine || 350, ArvionCore.ROOT_DIR);
      }
      if (name === 'grep_search') {
        return { matches: ArvionCore.grepRepo(args.query, args.subPath || '', ArvionCore.ROOT_DIR, 50) };
      }
      if (name === 'write_file') {
        const resWrite = ArvionCore.writeFileSafe(args.path, args.content, session, ArvionCore.ROOT_DIR);
        writeSseEvent(res, 'diff', {
          path: resWrite.path,
          action: resWrite.action,
          diffStats: resWrite.diffStats,
          diffOps: (resWrite.diffOps || []).slice(0, 80),
        });
        return { ok: true, path: resWrite.path, action: resWrite.action, diffStats: resWrite.diffStats };
      }
      if (name === 'replace_file') {
        const resRep = ArvionCore.replaceFileSafe(args.path, args.targetContent, args.replacementContent, session, ArvionCore.ROOT_DIR);
        writeSseEvent(res, 'diff', {
          path: resRep.path,
          action: resRep.action,
          diffStats: resRep.diffStats,
          diffOps: (resRep.diffOps || []).slice(0, 80),
        });
        return { ok: true, path: resRep.path, action: resRep.action, diffStats: resRep.diffStats };
      }
      if (name === 'delete_file') {
        const resDel = ArvionCore.deleteFileSafe(args.path, session, ArvionCore.ROOT_DIR);
        writeSseEvent(res, 'diff', {
          path: resDel.path,
          action: 'delete',
          diffStats: resDel.diffStats,
          diffOps: [],
        });
        return { ok: true, path: resDel.path, action: 'delete' };
      }
      if (name === 'run_command') {
        const cmdKey = String(args.commandKey || '').trim();
        if (!ArvionCore.ALLOWED_LOCAL_COMMANDS[cmdKey]) {
          return { ok: false, error: 'Comando inválido. Use apenas: test, lint, build, build_apk.' };
        }
        return await runSafeLocalCommand(cmdKey);
      }
      return { ok: false, error: `Ferramenta desconhecida: ${name}` };
    }

    const studioDeclarations = [
      {
        name: 'list_dir',
        description: 'Lista arquivos e pastas dentro do repositório (caminhos relativos).',
        parameters: {
          type: Type.OBJECT,
          properties: {
            subPath: { type: Type.STRING, description: 'Subpasta relativa opcional, ex.: modules ou lib (vazio = raiz)' },
          },
        },
      },
      {
        name: 'view_file',
        description: 'Lê linhas numeradas de um arquivo do projeto antes de editá-lo.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            path: { type: Type.STRING, description: 'Caminho relativo do arquivo (ex.: lib/orionCore.js)' },
            startLine: { type: Type.INTEGER, description: 'Linha inicial (1-indexed)' },
            endLine: { type: Type.INTEGER, description: 'Linha final' },
          },
          required: ['path'],
        },
      },
      {
        name: 'grep_search',
        description: 'Busca ocorrências de texto ou função no código-fonte.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: { type: Type.STRING, description: 'Trecho a pesquisar' },
            subPath: { type: Type.STRING, description: 'Subdiretório opcional' },
          },
          required: ['query'],
        },
      },
      {
        name: 'replace_file',
        description: 'Substitui exatamente um bloco único de código existente por outro em um arquivo.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            path: { type: Type.STRING, description: 'Caminho relativo do arquivo' },
            targetContent: { type: Type.STRING, description: 'Trecho exato atual que deve ser substituído' },
            replacementContent: { type: Type.STRING, description: 'Novo código completo que substituirá o trecho' },
          },
          required: ['path', 'targetContent', 'replacementContent'],
        },
      },
      {
        name: 'write_file',
        description: 'Cria um novo arquivo ou sobrescreve completamente um arquivo existente.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            path: { type: Type.STRING, description: 'Caminho relativo do arquivo' },
            content: { type: Type.STRING, description: 'Conteúdo completo do arquivo' },
          },
          required: ['path', 'content'],
        },
      },
      {
        name: 'delete_file',
        description: 'Remove um arquivo permitido do repositório.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            path: { type: Type.STRING, description: 'Caminho relativo do arquivo' },
          },
          required: ['path'],
        },
      },
      {
        name: 'run_command',
        description: 'Executa verificação segura no projeto: lint, build, test ou build_apk.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            commandKey: { type: Type.STRING, description: 'Um de: lint, build, test, build_apk' },
          },
          required: ['commandKey'],
        },
      },
    ];

    const sysInstruction = [
      'Você é o NEXUS Studio — Agente de Engenharia Autônomo exclusivo do Criador.',
      'Você possui ferramentas reais para inspecionar pastas (list_dir), ler arquivos (view_file), buscar código (grep_search), editar blocos cirúrgicos (replace_file), criar/reescrever arquivos (write_file), remover arquivos (delete_file) e rodar validações reais (run_command com lint, build, test ou build_apk).',
      'Regras operacionais obrigatórias:',
      '1) SEMPRE leia os arquivos antes de editá-los usando view_file ou grep_search.',
      '2) Prefira replace_file em vez de reescrever arquivos inteiros quando alterar apenas uma parte.',
      '3) Após fazer qualquer edição, execute run_command com lint e test (ou build) para confirmar que nada quebrou.',
      '4) Nunca exponha ou peça chaves/segredos, e nunca modifique .env ou arquivos sensíveis.',
      '5) Responda ao Criador em Português do Brasil de forma objetiva explicando exatamente o que foi inspecionado, editado e verificado.',
    ].join('\n');

    try {
      let finalSummary = '';

      if (geminiAi && (preferredProvider === 'gemini-4-hydrogen' || !preferredProvider)) {
        const contents = [{ role: 'user', parts: [{ text: goal }] }];
        for (let turn = 0; turn < 12; turn += 1) {
          writeSseEvent(res, 'status', { label: `Turno ${turn + 1}: analisando repositório com Gemini 4 Hydrogen…` });
          const resp = await geminiAi.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config: {
              systemInstruction: sysInstruction,
              tools: [{ functionDeclarations: studioDeclarations }],
            },
          });

          const modelContent = resp.candidates?.[0]?.content;
          if (modelContent) contents.push(modelContent);
          const calls = Array.isArray(resp.functionCalls) && resp.functionCalls.length
            ? resp.functionCalls
            : (modelContent?.parts || []).filter((p) => p.functionCall).map((p) => p.functionCall);

          if (!calls || calls.length === 0) {
            finalSummary = String(resp.text || '').trim();
            if (finalSummary) writeSseEvent(res, 'delta', { text: finalSummary });
            break;
          }

          const responseParts = [];
          for (const fc of calls) {
            const callName = fc.name;
            const callArgs = fc.args || {};
            const previewArg = callArgs.path || callArgs.query || callArgs.commandKey || callArgs.subPath || '';
            const callStep = recordStep('tool_call', `${callName}(${previewArg})`);
            writeSseEvent(res, 'tool_call', { id: callStep.id, name: callName, args: callArgs });

            let resultObj;
            let ok = true;
            try {
              resultObj = await executeStudioTool(callName, callArgs);
            } catch (err) {
              ok = false;
              resultObj = { ok: false, error: err.message };
            }

            const summaryText = ok
              ? (callName === 'run_command' ? `${resultObj.ok ? 'PASSOU' : 'FALHOU'} (${resultObj.durationMs}ms)` : 'OK')
              : `Erro: ${resultObj.error}`;
            const resStep = recordStep('tool_result', `${callName}: ${summaryText}`);
            writeSseEvent(res, 'tool_result', {
              id: resStep.id,
              name: callName,
              ok,
              summary: summaryText,
              result: callName === 'run_command' ? resultObj : undefined,
            });

            responseParts.push({
              functionResponse: {
                id: fc.id,
                name: callName,
                response: { result: resultObj },
              },
            });
          }
          contents.push({ role: 'user', parts: responseParts });
        }
      } else {
        // Fallback/External Provider Tool Loop (OpenRouter / ChatGPT / Vault)
        const openAiTools = studioDeclarations.map((fd) => ({
          type: 'function',
          function: {
            name: fd.name,
            description: fd.description,
            parameters: {
              type: 'object',
              properties: Object.fromEntries(
                Object.entries(fd.parameters?.properties || {}).map(([k, v]) => [
                  k,
                  { type: String(v.type || 'STRING').toLowerCase(), description: v.description || '' },
                ]),
              ),
              required: fd.parameters?.required || [],
            },
          },
        }));

        const resolveExternalEndpoint = () => {
          if (preferredProvider.startsWith('vault:')) {
            const pid = preferredProvider.slice(6).replace(/^custom:/, '');
            const spec = AiVault.getProviderSpec(pid);
            const resolved = AiVault.resolveProviderKey(pid, vault);
            const policy = AiVault.getEffectiveProviderPolicy(pid, vault);
            const baseUrl = String(policy.customBaseUrl || spec?.baseUrl || '').replace(/\/+$/, '');
            const modelRaw = policy.preferredModel || spec?.defaultModel || '';
            const model = modelRaw.includes('::') ? modelRaw.split('::').pop() : modelRaw;
            return {
              endpoint: baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`,
              apiKey: resolved.apiKey,
              model,
              label: `${spec?.name || pid} (${model})`,
            };
          }
          const gptCfg = store.connectors?.chatgpt || {};
          const { gptKey } = resolveConnectorTokens(store);
          if (gptKey) {
            const base = String(gptCfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
            return {
              endpoint: `${base}/chat/completions`,
              apiKey: gptKey,
              model: gptCfg.model || 'gpt-4.1',
              label: `ChatGPT (${gptCfg.model || 'gpt-4.1'})`,
            };
          }
          throw new Error('Provedor selecionado sem chave configurada.');
        };

        const extCfg = resolveExternalEndpoint();
        const checkedExt = ArvionCore.isSafeExternalUrl(extCfg.endpoint);
        if (!checkedExt.ok) throw new Error(checkedExt.error);
        session.providerLabel = extCfg.label;

        const messages = [
          { role: 'system', content: sysInstruction },
          { role: 'user', content: goal },
        ];

        for (let turn = 0; turn < 10; turn += 1) {
          writeSseEvent(res, 'status', { label: `Turno ${turn + 1}: executando com ${extCfg.label}…` });
          const r = await fetch(extCfg.endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(extCfg.apiKey ? { Authorization: `Bearer ${extCfg.apiKey}` } : {}),
            },
            body: JSON.stringify({
              model: extCfg.model,
              messages,
              tools: openAiTools,
              tool_choice: 'auto',
              max_tokens: 4096,
            }),
            signal: AbortSignal.timeout(55_000),
          });
          const data = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(data?.error?.message || `HTTP ${r.status}`);
          const msg = data?.choices?.[0]?.message || {};
          messages.push(msg);

          const tcalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
          if (tcalls.length === 0) {
            finalSummary = String(msg.content || '').trim();
            if (finalSummary) writeSseEvent(res, 'delta', { text: finalSummary });
            break;
          }

          for (const tc of tcalls) {
            const callName = tc.function?.name;
            let callArgs = {};
            try { callArgs = JSON.parse(tc.function?.arguments || '{}'); } catch {}
            const previewArg = callArgs.path || callArgs.query || callArgs.commandKey || callArgs.subPath || '';
            const callStep = recordStep('tool_call', `${callName}(${previewArg})`);
            writeSseEvent(res, 'tool_call', { id: callStep.id, name: callName, args: callArgs });

            let resultObj;
            let ok = true;
            try {
              resultObj = await executeStudioTool(callName, callArgs);
            } catch (err) {
              ok = false;
              resultObj = { ok: false, error: err.message };
            }
            const summaryText = ok
              ? (callName === 'run_command' ? `${resultObj.ok ? 'PASSOU' : 'FALHOU'} (${resultObj.durationMs}ms)` : 'OK')
              : `Erro: ${resultObj.error}`;
            const resStep = recordStep('tool_result', `${callName}: ${summaryText}`);
            writeSseEvent(res, 'tool_result', { id: resStep.id, name: callName, ok, summary: summaryText });

            messages.push({
              role: 'tool',
              tool_call_id: tc.id,
              content: JSON.stringify(resultObj),
            });
          }
        }
      }

      session.status = 'completed';
      session.finishedAt = Date.now();
      session.summary = Accounts.sanitizeMultilineText(finalSummary || 'Execução concluída pelo NEXUS Studio.', 4000);
      ArvionCore.appendAudit(
        store,
        currentUser,
        'NEXUS Studio Agente concluído',
        `${session.goal.slice(0, 60)} · ${session.changedFiles.length} arquivo(s) alterado(s)`,
        { sessionId: session.id },
      );
      ArvionCore.writeArvionStore(store);

      writeSseEvent(res, 'done', {
        ok: true,
        session: ArvionCore.toPublicAgentSession(session),
        agentSessions: (store.agentSessions || []).map(ArvionCore.toPublicAgentSession),
        auditLog: store.auditLog.slice(0, 50),
      });
      return res.end();
    } catch (err) {
      session.status = 'failed';
      session.finishedAt = Date.now();
      session.summary = err.message || 'Falha na execução do agente.';
      ArvionCore.writeArvionStore(store);
      writeSseEvent(res, 'error', {
        error: err.message || 'Erro no NEXUS Studio.',
        session: ArvionCore.toPublicAgentSession(session),
      });
      return res.end();
    }
  }

  if (postAction === 'ai_auto_plan') {
    const providerId = String(body.provider || 'chatgpt').trim();
    const goal = Accounts.sanitizeMultilineText(body.goal || body.instruction || '', 1800);
    if (goal.length < 6) {
      return sendJson(res, 400, { error: 'Descreva o objetivo de construção/atualização para o NEXUS planejar (mínimo 6 caracteres).' });
    }
    const vault = AiVault.readVault();
    const vbPerms = ArvionCore.sanitizeAiConnectorPermissions(store.connectors?.vaultBuilder?.permissions);
    const connPerms = providerId.startsWith('vault:')
      ? vbPerms
      : ArvionCore.sanitizeAiConnectorPermissions(store.connectors?.[providerId === 'claude' ? 'claude' : 'chatgpt']?.permissions);

    const treeSummary = connPerms.readRepo
      ? ArvionCore.listRepoTree(ArvionCore.ROOT_DIR, 140).map((f) => f.path).join('\n')
      : '(leitura de árvore desativada pelas permissões)';

    const contextPaths = [...new Set([body.path, ...(Array.isArray(body.relatedPaths) ? body.relatedPaths : []), 'package.json'].filter(Boolean))].slice(0, 4);
    const contextFiles = connPerms.readRepo
      ? contextPaths.map((p) => {
        try {
          const rf = ArvionCore.readRepoFile(p, ArvionCore.ROOT_DIR);
          return `### ${rf.path} (${rf.lines} linhas)\n\`\`\`\n${rf.content.slice(0, 14000)}\n\`\`\``;
        } catch {
          return '';
        }
      }).filter(Boolean).join('\n\n')
      : '';

    const sysPrompt = 'Você é o Auto-Construtor NEXUS (nível engenheiro sênior full-stack & Android). Responda EXCLUSIVAMENTE em JSON válido com o formato: {"title":"...","summary":"...","steps":["1. ...","2. ..."],"risks":["..."],"files":[{"path":"caminho/relativo.js","newContent":"conteudo completo se alteracao direta for pedida ou array vazio [] se apenas plano"}]}. Nunca inclua chaves de API ou segredos.';
    const userPrompt = `Missão do Criador: ${goal}\n\nÁrvore do repositório:\n${treeSummary}\n\nArquivos de contexto:\n${contextFiles || '(nenhum)'}`;

    try {
      const aiRes = await callArvionAiProvider(providerId, sysPrompt, userPrompt, store, vault);
      const jsonMatch = /\{[\s\S]*\}/.exec(aiRes.text);
      let parsedPlan = null;
      if (jsonMatch) {
        try { parsedPlan = JSON.parse(jsonMatch[0]); } catch {}
      }
      const plan = {
        title: Accounts.sanitizeText(parsedPlan?.title || goal.slice(0, 80), 100),
        summary: Accounts.sanitizeMultilineText(parsedPlan?.summary || aiRes.text.slice(0, 800), 1000),
        steps: Array.isArray(parsedPlan?.steps) ? parsedPlan.steps.slice(0, 8).map((s) => Accounts.sanitizeText(s, 220)) : [],
        risks: Array.isArray(parsedPlan?.risks) ? parsedPlan.risks.slice(0, 5).map((s) => Accounts.sanitizeText(s, 180)) : [],
        providerLabel: aiRes.modelLabel,
        createdAt: Date.now(),
      };

      let proposal = null;
      if (body.autoCreateProposal !== false && Array.isArray(parsedPlan?.files) && parsedPlan.files.length > 0) {
        const validFiles = parsedPlan.files
          .filter((f) => f && f.path && typeof f.newContent === 'string' && f.newContent.trim().length > 0)
          .slice(0, 6);
        if (validFiles.length > 0) {
          proposal = ArvionCore.createProposal(store, currentUser, {
            title: `[Auto-Plano · ${aiRes.modelLabel.slice(0, 24)}] ${plan.title.slice(0, 64)}`,
            summary: plan.summary,
            files: validFiles,
          }, ArvionCore.ROOT_DIR);
        }
      }

      ArvionCore.appendAudit(store, currentUser, 'Auto-Plano NEXUS gerado', `${plan.title} (${aiRes.modelLabel})`);
      ArvionCore.writeArvionStore(store);
      return sendJson(res, 200, {
        ok: true,
        plan,
        proposal: proposal ? ArvionCore.toPublicProposal(proposal) : null,
        proposals: store.proposals.map(ArvionCore.toPublicProposal),
        auditLog: store.auditLog.slice(0, 50),
      });
    } catch (err) {
      return sendJson(res, err.status || 502, { error: `Falha no Auto-Construtor NEXUS: ${err.message}` });
    }
  }

  if (postAction === 'save_connector') {
    const kind = String(body.kind || '').trim();
    if (kind === 'github') {
      const owner = Accounts.sanitizeText(body.owner || '', 80);
      const repo = Accounts.sanitizeText(body.repo || '', 100);
      const defaultBranch = Accounts.sanitizeText(body.defaultBranch || 'main', 60) || 'main';
      if (!owner || !repo) return sendJson(res, 400, { error: 'Informe owner e repo do GitHub.' });
      store.connectors.github.owner = owner;
      store.connectors.github.repo = repo;
      store.connectors.github.defaultBranch = defaultBranch;
      if (body.permissions && typeof body.permissions === 'object') {
        store.connectors.github.permissions = ArvionCore.sanitizeGithubPermissions(body.permissions);
      }
      if (body.token && String(body.token).trim()) {
        store.connectors.github.tokenEnc = ArvionCore.encryptSecret(String(body.token).trim());
      }
      store.connectors.github.updatedAt = Date.now();
      ArvionCore.appendAudit(store, currentUser, 'Conector GitHub atualizado', `${owner}/${repo} (${defaultBranch})`);
    } else if (kind === 'chatgpt') {
      const model = Accounts.sanitizeText(body.model || 'gpt-4.1', 80) || 'gpt-4.1';
      const baseUrlRaw = String(body.baseUrl || 'https://api.openai.com/v1').trim();
      const checkedUrl = ArvionCore.isSafeExternalUrl(baseUrlRaw);
      if (!checkedUrl.ok) return sendJson(res, 400, { error: checkedUrl.error });
      store.connectors.chatgpt.model = model;
      store.connectors.chatgpt.baseUrl = checkedUrl.url.replace(/\/+$/, '');
      if (body.enabled !== undefined) store.connectors.chatgpt.enabled = Boolean(body.enabled);
      if (body.permissions && typeof body.permissions === 'object') {
        store.connectors.chatgpt.permissions = ArvionCore.sanitizeAiConnectorPermissions(body.permissions);
      }
      const keyVal = body.apiKey || body.token;
      if (keyVal && String(keyVal).trim()) {
        store.connectors.chatgpt.apiKeyEnc = ArvionCore.encryptSecret(String(keyVal).trim());
      }
      store.connectors.chatgpt.updatedAt = Date.now();
      ArvionCore.appendAudit(store, currentUser, 'Conector ChatGPT atualizado', `${model}`);
    } else if (kind === 'claude') {
      const model = Accounts.sanitizeText(body.model || 'claude-3-7-sonnet-latest', 80) || 'claude-3-7-sonnet-latest';
      store.connectors.claude.model = model;
      if (body.enabled !== undefined) store.connectors.claude.enabled = Boolean(body.enabled);
      if (body.permissions && typeof body.permissions === 'object') {
        store.connectors.claude.permissions = ArvionCore.sanitizeAiConnectorPermissions(body.permissions);
      }
      const keyVal = body.apiKey || body.token;
      if (keyVal && String(keyVal).trim()) {
        store.connectors.claude.apiKeyEnc = ArvionCore.encryptSecret(String(keyVal).trim());
      }
      store.connectors.claude.updatedAt = Date.now();
      ArvionCore.appendAudit(store, currentUser, 'Conector Claude atualizado', `${model}`);
    } else if (kind === 'vercel') {
      const projectId = Accounts.sanitizeText(body.projectId || '', 120);
      const teamId = Accounts.sanitizeText(body.teamId || '', 120);
      if (!projectId) return sendJson(res, 400, { error: 'Informe o Project ID da Vercel.' });
      store.connectors.vercel.projectId = projectId;
      store.connectors.vercel.teamId = teamId;
      if (body.token && String(body.token).trim()) {
        store.connectors.vercel.tokenEnc = ArvionCore.encryptSecret(String(body.token).trim());
      }
      store.connectors.vercel.updatedAt = Date.now();
      ArvionCore.appendAudit(store, currentUser, 'Conector Vercel atualizado', projectId);
    } else if (kind === 'mcp') {
      const name = Accounts.sanitizeText(body.name || '', 80);
      const checkedUrl = ArvionCore.isSafeExternalUrl(body.url || '');
      if (name.length < 2) return sendJson(res, 400, { error: 'Informe o nome do servidor MCP.' });
      if (!checkedUrl.ok) return sendJson(res, 400, { error: checkedUrl.error });
      const tools = String(body.tools || '')
        .split(',')
        .map((t) => Accounts.sanitizeText(t, 60))
        .filter(Boolean)
        .slice(0, 24);
      const srv = {
        id: `mcp_${crypto.randomBytes(5).toString('hex')}`,
        name,
        url: checkedUrl.url,
        tools,
        enabled: true,
        tokenEnc: body.token && String(body.token).trim() ? ArvionCore.encryptSecret(String(body.token).trim()) : '',
        updatedAt: Date.now(),
      };
      store.connectors.mcpServers.unshift(srv);
      store.connectors.mcpServers = store.connectors.mcpServers.slice(0, 12);
      ArvionCore.appendAudit(store, currentUser, 'Servidor MCP adicionado', `${name} (${checkedUrl.host})`);
    } else if (kind === 'vaultBuilder') {
      if (!store.connectors.vaultBuilder) {
        store.connectors.vaultBuilder = { enabled: true, permissions: {}, updatedAt: null };
      }
      if (body.enabled !== undefined) store.connectors.vaultBuilder.enabled = Boolean(body.enabled);
      if (body.permissions && typeof body.permissions === 'object') {
        store.connectors.vaultBuilder.permissions = ArvionCore.sanitizeAiConnectorPermissions(body.permissions);
      }
      store.connectors.vaultBuilder.updatedAt = Date.now();
      ArvionCore.appendAudit(store, currentUser, 'Permissões do Auto-Construtor atualizadas', 'Cofre de IAs Grátis');
    } else if (kind === 'remove_mcp') {
      store.connectors.mcpServers = (store.connectors.mcpServers || []).filter((s) => s.id !== body.id);
      ArvionCore.appendAudit(store, currentUser, 'Servidor MCP removido', String(body.id || ''));
    } else {
      return sendJson(res, 400, { error: 'Tipo de conector inválido.' });
    }

    ArvionCore.writeArvionStore(store);
    return sendJson(res, 200, {
      ok: true,
      connectors: ArvionCore.getConnectorsPublicStatus(store),
      auditLog: store.auditLog.slice(0, 50),
    });
  }

  if (postAction === 'test_connector') {
    const kind = String(body.kind || '').trim();
    const { ghToken, vcToken, gptKey, claudeKey } = resolveConnectorTokens(store);

    if (kind === 'chatgpt') {
      const gpt = store.connectors?.chatgpt || {};
      if (!gptKey) {
        return sendJson(res, 400, { error: 'Configure sua API Key da OpenAI (ChatGPT) antes de testar.' });
      }
      const baseUrl = String(gpt.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const checked = ArvionCore.isSafeExternalUrl(baseUrl);
      if (!checked.ok) return sendJson(res, 400, { error: checked.error });
      try {
        const r = await fetch(`${baseUrl}/models`, {
          headers: { Authorization: `Bearer ${gptKey}` },
          signal: AbortSignal.timeout(10000),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) return sendJson(res, 502, { error: `ChatGPT retornou HTTP ${r.status}: ${data?.error?.message || 'falha'}` });
        const count = Array.isArray(data?.data) ? data.data.length : 0;
        return sendJson(res, 200, {
          ok: true,
          message: `ChatGPT (OpenAI) conectado (${count} modelo(s) disponíveis; ativo: ${gpt.model || 'gpt-4.1'}).`,
        });
      } catch (err) {
        return sendJson(res, 502, { error: `Falha ao contatar OpenAI: ${err.message}` });
      }
    }

    if (kind === 'claude') {
      const claude = store.connectors?.claude || {};
      if (!claudeKey) {
        return sendJson(res, 400, { error: 'Configure sua API Key da Anthropic (Claude) antes de testar.' });
      }
      try {
        const r = await fetch('https://api.anthropic.com/v1/models', {
          headers: { 'x-api-key': claudeKey, 'anthropic-version': '2023-06-01' },
          signal: AbortSignal.timeout(10000),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) return sendJson(res, 502, { error: `Claude retornou HTTP ${r.status}: ${data?.error?.message || 'falha'}` });
        const count = Array.isArray(data?.data) ? data.data.length : 0;
        return sendJson(res, 200, {
          ok: true,
          message: `Claude (Anthropic) conectado (${count} modelo(s) disponíveis; ativo: ${claude.model || 'claude-3-7-sonnet-latest'}).`,
        });
      } catch (err) {
        return sendJson(res, 502, { error: `Falha ao contatar Anthropic: ${err.message}` });
      }
    }

    if (kind === 'github') {
      const gh = store.connectors?.github || {};
      if (!ghToken || !gh.owner || !gh.repo) {
        return sendJson(res, 400, { error: 'Configure owner, repo e token do GitHub antes de testar.' });
      }
      try {
        const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}`, {
          headers: { Authorization: `Bearer ${ghToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'NEXUS-ARVION' },
          signal: AbortSignal.timeout(10000),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) return sendJson(res, 502, { error: `GitHub retornou HTTP ${r.status}: ${data?.message || 'falha'}` });
        return sendJson(res, 200, {
          ok: true,
          message: `Conectado a ${data.full_name} (branch padrão: ${data.default_branch}, privado: ${data.private ? 'sim' : 'não'}).`,
        });
      } catch (err) {
        return sendJson(res, 502, { error: `Falha ao contatar GitHub: ${err.message}` });
      }
    }

    if (kind === 'vercel') {
      const vc = store.connectors?.vercel || {};
      if (!vcToken || !vc.projectId) {
        return sendJson(res, 400, { error: 'Configure Project ID e Token da Vercel antes de testar.' });
      }
      try {
        const teamQ = vc.teamId ? `?teamId=${encodeURIComponent(vc.teamId)}` : '';
        const r = await fetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(vc.projectId)}${teamQ}`, {
          headers: { Authorization: `Bearer ${vcToken}` },
          signal: AbortSignal.timeout(10000),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) return sendJson(res, 502, { error: `Vercel retornou HTTP ${r.status}: ${data?.error?.message || 'falha'}` });
        const latest = Array.isArray(data.latestDeployments) ? data.latestDeployments[0] : null;
        return sendJson(res, 200, {
          ok: true,
          message: `Projeto Vercel "${data.name || vc.projectId}" conectado.${latest?.url ? ` Último deploy: https://${latest.url}` : ''}`,
        });
      } catch (err) {
        return sendJson(res, 502, { error: `Falha ao contatar Vercel: ${err.message}` });
      }
    }

    if (kind === 'mcp') {
      const srv = (store.connectors?.mcpServers || []).find((s) => s.id === body.id);
      if (!srv) return sendJson(res, 404, { error: 'Servidor MCP não encontrado.' });
      const checked = ArvionCore.isSafeExternalUrl(srv.url);
      if (!checked.ok) return sendJson(res, 400, { error: checked.error });
      try {
        const token = ArvionCore.decryptSecret(srv.tokenEnc);
        const r = await fetch(checked.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
          signal: AbortSignal.timeout(10000),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) return sendJson(res, 502, { error: `MCP "${srv.name}" retornou HTTP ${r.status}.` });
        const toolCount = Array.isArray(data?.result?.tools) ? data.result.tools.length : 0;
        return sendJson(res, 200, { ok: true, message: `MCP "${srv.name}" respondeu (${toolCount} ferramenta(s) anunciada(s)).` });
      } catch (err) {
        return sendJson(res, 502, { error: `Falha ao contatar MCP "${srv.name}": ${err.message}` });
      }
    }

    return sendJson(res, 400, { error: 'Conector desconhecido.' });
  }

  if (postAction === 'blender_ai_plan') {
    const promptText = Accounts.sanitizeMultilineText(body.prompt || body.instruction || '', 1600);
    if (promptText.length < 3) {
      return sendJson(res, 400, { error: 'Descreva o modelo ou comando 3D para o Blender planejar.' });
    }
    const basePlan = BlenderStudioCore.buildArvionOperationPlan(promptText);
    const geminiAi = getGeminiStudioClient();
    if (!geminiAi) {
      return sendJson(res, 200, {
        ok: true,
        source: 'deterministic-core',
        plan: basePlan,
      });
    }

    const allowedList = BlenderStudioCore.ALLOWED_COMMANDS.join(', ');
    const sceneCtx = body.sceneSummary ? String(body.sceneSummary).slice(0, 1200) : 'Cena padrao Blender 5.3.0';
    const sysPrompt = [
      'Voce e o planejador 3D seguro do NEXUS Blender Bridge para Blender Android 5.3.0-release.',
      `Retorne APENAS JSON valido contendo comandos estruturados da allowlist: ${allowedList}.`,
      'Nunca inclua codigo Python arbitrario. Operacoes destrutivas (delete_object, clear_scene, remove_modifier) devem ter destructive: true.',
      'Para shapes em create_mesh use apenas: cube, cylinder, cone, torus, sphere, plane, ico_sphere, monkey.',
      'Em create_mesh preencha params.shape, params.location ([x,y,z]) e params.scale. Em set_material preencha params.objectName, params.color, params.metalness, params.roughness e params.emission.',
    ].join(' ');
    const userPrompt = `Contexto da cena:\n${sceneCtx}\n\nPedido do usuario:\n${promptText}`;

    const runWithTimeout = (promise, ms) => Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout')), ms)),
    ]);

    try {
      let usedModel = 'gemini-helium';
      let interaction = null;
      try {
        interaction = await runWithTimeout(geminiAi.interactions.create({
          model: 'gemini-helium',
          system_instruction: sysPrompt,
          input: userPrompt,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                summary: { type: 'string' },
                operations: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      action: { type: 'string' },
                      target: { type: 'string' },
                      label: { type: 'string' },
                      params: { type: 'object' },
                    },
                    required: ['action', 'target', 'label'],
                  },
                },
              },
              required: ['title', 'summary', 'operations'],
            },
          },
          generation_config: { thinking_level: 'low' },
          store: false,
        }), 8500);
      } catch {
        usedModel = 'gemini-3.5-flash-lite';
        interaction = await runWithTimeout(geminiAi.interactions.create({
          model: 'gemini-3.5-flash-lite',
          system_instruction: `${sysPrompt} Responda ESTRITAMENTE com um objeto JSON { "title": string, "summary": string, "operations": [{ "action": string, "target": string, "label": string, "params": object }] } sem markdown.`,
          input: userPrompt,
          store: false,
        }), 10000);
      }

      const rawText = (
        interaction?.output_text
        || (interaction?.outputs || []).find((o) => o?.type === 'text')?.text
        || ''
      ).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsedAi = rawText ? JSON.parse(rawText) : null;
      const safeOps = [];
      for (let i = 0; i < (parsedAi?.operations || []).length; i += 1) {
        const rawOp = parsedAi.operations[i];
        const check = BlenderStudioCore.validateBlenderCommand(rawOp);
        if (!check.valid || check.action === 'batch_commands') continue;
        safeOps.push({
          id: `ai_op_${i + 1}`,
          action: check.action,
          target: Accounts.sanitizeText(rawOp.target || 'NexusObject', 64) || 'NexusObject',
          label: Accounts.sanitizeText(rawOp.label || check.action, 140),
          params: rawOp.params && typeof rawOp.params === 'object' ? rawOp.params : {},
          destructive: check.destructive,
        });
      }
      if (!safeOps.length) {
        return sendJson(res, 200, { ok: true, source: 'deterministic-core', plan: basePlan });
      }
      const mergedPlan = {
        ...basePlan,
        title: Accounts.sanitizeText(parsedAi.title || basePlan.title, 80),
        summary: Accounts.sanitizeText(parsedAi.summary || basePlan.summary, 300),
        operations: safeOps,
        requiresDestructiveConfirmation: safeOps.some((op) => op.destructive),
        aiEnhanced: true,
      };
      return sendJson(res, 200, { ok: true, source: usedModel, plan: mergedPlan });
    } catch {
      return sendJson(res, 200, { ok: true, source: 'deterministic-core', plan: basePlan });
    }
  }

  return sendJson(res, 400, { error: 'Ação POST desconhecida.' });
};
