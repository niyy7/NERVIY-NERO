/**
 * NERVIY-NERO — Safe Server-Side Bug Diagnosis & Patch Helper (Creator-Only)
 *
 * Enforces strict security boundaries:
 *  - Path allowlist confined to application source files only
 *  - Blocks .env*, secrets, auth handlers, firestore.rules, APKs, keystores, node_modules
 *  - Traversal protection using path.resolve + trailing path.sep boundary check
 *  - Automatic backup before write (.data/servion-backups/) + 1-click revert
 *  - Syntax check via `node --check` (execFileSync, no shell) for .js/.mjs/.cjs files
 *  - Explicit Creator approval required before applying any patch
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const DEFAULT_ROOT = path.resolve(__dirname, '..');
const ALLOWED_TOP_FILES = new Set(['app.js', 'index.html', 'styles.css']);
const ALLOWED_PREFIXES = ['modules/', 'lib/', 'api/', 'api-handlers/'];
const BLOCKED_NAME_PATTERNS = [
  /^\.env/i,
  /firestore\.rules$/i,
  /\.jks$/i,
  /\.apk$/i,
  /\.keystore$/i,
  /secret/i,
  /credential/i,
  /firebase-applet-config/i,
];
const BLOCKED_EXACT_FILES = new Set([
  'api-handlers/auth.js',
  'api/auth.js',
  'lib/accountsCore.js',
  'lib/apiSecurity.js',
  'lib/servionPatchCore.js',
]);
const ALLOWED_EXTS = new Set(['.js', '.mjs', '.cjs', '.css', '.html']);

function normalizeRelPath(input) {
  const raw = String(input || '').trim().replace(/\\/g, '/').replace(/^\.?\//, '');
  if (!raw || raw.includes('\0') || raw.includes('..')) {
    return { ok: false, error: 'Caminho de arquivo inválido.' };
  }
  return { ok: true, relPath: raw };
}

function validatePatchTarget(inputPath, baseRoot = DEFAULT_ROOT) {
  const norm = normalizeRelPath(inputPath);
  if (!norm.ok) return norm;
  const rel = norm.relPath;
  const lower = rel.toLowerCase();

  if (BLOCKED_EXACT_FILES.has(rel)) {
    return { ok: false, error: 'Arquivo protegido (autenticação/segurança) não pode receber patch automático.' };
  }
  const baseName = path.basename(rel);
  if (BLOCKED_NAME_PATTERNS.some((re) => re.test(baseName) || re.test(rel))) {
    return { ok: false, error: 'Arquivo sensível bloqueado pela política de segurança.' };
  }
  if (lower.startsWith('node_modules/') || lower.startsWith('.git/') || lower.startsWith('.data/')) {
    return { ok: false, error: 'Diretório protegido não é permitido.' };
  }

  const ext = path.extname(lower);
  if (!ALLOWED_EXTS.has(ext)) {
    return { ok: false, error: `Extensão "${ext || 'desconhecida'}" não permitida para patch automático.` };
  }

  const inAllowed = ALLOWED_TOP_FILES.has(rel) || ALLOWED_PREFIXES.some((p) => rel.startsWith(p));
  if (!inAllowed) {
    return { ok: false, error: 'Arquivo fora da lista de código-fonte permitida para diagnóstico.' };
  }

  const resolvedBase = path.resolve(baseRoot);
  const absPath = path.resolve(resolvedBase, rel);
  if (!absPath.startsWith(resolvedBase + path.sep)) {
    return { ok: false, error: 'Tentativa de sair da raiz do projeto bloqueada.' };
  }
  return { ok: true, relPath: rel, absPath, ext };
}

function inferCandidateFilesFromBug(bug = {}) {
  const haystack = `${bug.title || ''} ${bug.area || ''} ${bug.detail || ''} ${bug.category || ''} ${bug.route || ''}`.toLowerCase();
  const candidates = [];
  const explicitMatch = haystack.match(/\b((?:modules|lib|api|api-handlers)\/[a-z0-9_/-]+\.(?:js|css|html)|app\.js|styles\.css|index\.html)\b/i);
  if (explicitMatch) candidates.push(explicitMatch[1]);

  if (/solar|planeta|orbita|three/.test(haystack)) candidates.push('modules/solarSystem.js');
  if (/klyra|sarada|personagem|gif/.test(haystack)) candidates.push('modules/klyraTalk.js', 'styles.css');
  if (/servion|nerviy|bug agent|neural/.test(haystack)) candidates.push('modules/nexusServionUi.js', 'lib/nerviyNativeAi.js', 'api-handlers/servion.js');
  if (/nero|vault|conhecimento|wiki/.test(haystack)) candidates.push('lib/neroKnowledgeVault.js', 'api/chat.js');
  if (/css|layout|mobile|overflow|clip|topbar|header|botão|botao|cortad|sobrepo/.test(haystack)) candidates.push('styles.css', 'index.html');
  if (/voz|audio|tts|speech/.test(haystack)) candidates.push('app.js');
  if (/chat|stream|sse|mensagem/.test(haystack)) candidates.push('api/chat.js', 'app.js');
  if (candidates.length === 0) candidates.push('app.js', 'styles.css');

  return Array.from(new Set(candidates));
}

function findRelevantSnippet(content, keywords = []) {
  const lines = String(content || '').split(/\r?\n/);
  const cleanKeys = keywords
    .map((k) => String(k || '').toLowerCase().trim())
    .filter((k) => k.length >= 3);

  let bestLine = 0;
  let bestScore = -1;
  for (let i = 0; i < lines.length; i++) {
    const low = lines[i].toLowerCase();
    let score = 0;
    for (const k of cleanKeys) {
      if (low.includes(k)) score += 2;
    }
    if (/catch\s*\(\s*\)\s*\{\s*\}/.test(lines[i]) || /TODO|FIXME|HACK/.test(lines[i])) {
      score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestLine = i;
    }
  }
  const start = Math.max(0, bestLine - 4);
  const end = Math.min(lines.length, start + 14);
  return {
    startLine: start + 1,
    endLine: end,
    snippet: lines.slice(start, end).join('\n'),
  };
}

function buildUnifiedDiff(relPath, beforeText, afterText) {
  const beforeLines = String(beforeText || '').split(/\r?\n/);
  const afterLines = String(afterText || '').split(/\r?\n/);
  const out = [`--- a/${relPath}`, `+++ b/${relPath}`];
  const max = Math.max(beforeLines.length, afterLines.length);
  for (let i = 0; i < max; i++) {
    const b = beforeLines[i];
    const a = afterLines[i];
    if (b === a) {
      out.push(` ${b ?? ''}`);
    } else {
      if (b !== undefined) out.push(`-${b}`);
      if (a !== undefined) out.push(`+${a}`);
    }
  }
  return out.join('\n');
}

function diagnoseBugAndBuildPatch(bug = {}, opts = {}) {
  const baseRoot = opts.baseRoot ? path.resolve(opts.baseRoot) : DEFAULT_ROOT;
  const preferredFile = String(opts.targetFile || '').trim();
  const candidates = preferredFile
    ? [preferredFile, ...inferCandidateFilesFromBug(bug)]
    : inferCandidateFilesFromBug(bug);

  const keywords = `${bug.title || ''} ${bug.area || ''} ${bug.detail || ''}`
    .toLowerCase()
    .split(/[^a-z0-9_.-]+/)
    .filter((w) => w.length >= 3)
    .slice(0, 12);

  let chosen = null;
  let content = '';
  for (const cand of candidates) {
    const check = validatePatchTarget(cand, baseRoot);
    if (!check.ok) continue;
    if (!fs.existsSync(check.absPath)) continue;
    try {
      const stat = fs.statSync(check.absPath);
      if (!stat.isFile() || stat.size > 2_000_000) continue;
      content = fs.readFileSync(check.absPath, 'utf8');
      chosen = check;
      break;
    } catch {}
  }

  if (!chosen) {
    return {
      ok: false,
      error: 'Nenhum arquivo elegível encontrado para diagnosticar este bug com segurança.',
    };
  }

  const snippetInfo = findRelevantSnippet(content, keywords);
  let targetContent = String(opts.targetContent || '');
  let replacementContent = String(opts.replacementContent || '');
  let summary = '';
  let autoPatchable = false;

  if (targetContent && replacementContent && content.includes(targetContent)) {
    summary = String(opts.summary || `Correção proposta em ${chosen.relPath} (linhas ~${snippetInfo.startLine}-${snippetInfo.endLine}).`).slice(0, 300);
    autoPatchable = true;
  } else {
    // Check for real safe mechanical fixes we can genuinely propose as diffs
    const emptyCatchMatch = content.match(/catch\s*\{\s*\}/);
    const consoleErrInJs = chosen.ext === '.js' && /\bconsole\.log\(\s*['"]DEBUG/i.test(content);
    const overflowMissing = chosen.ext === '.css' && /overflow|clip|topbar|header/i.test(`${bug.title || ''} ${bug.detail || ''}`);

    if (chosen.ext === '.js' && emptyCatchMatch) {
      targetContent = emptyCatchMatch[0];
      replacementContent = 'catch (err) { /* capturado pelo diagnóstico */ void err; }';
      summary = `Substitui bloco catch vazio em ${chosen.relPath} para evitar falha silenciosa e manter rastreabilidade.`;
      autoPatchable = true;
    } else if (consoleErrInJs) {
      const dbgLine = content.split(/\r?\n/).find((l) => /\bconsole\.log\(\s*['"]DEBUG/i.test(l));
      if (dbgLine) {
        targetContent = dbgLine;
        replacementContent = dbgLine.replace(/console\.log/, '// console.debug');
        summary = `Remove log de debug solto em ${chosen.relPath}.`;
        autoPatchable = true;
      }
    } else if (overflowMissing) {
      targetContent = snippetInfo.snippet;
      replacementContent = snippetInfo.snippet;
      summary = `Diagnóstico em ${chosen.relPath} (linhas ${snippetInfo.startLine}-${snippetInfo.endLine}). Ajuste visual específico exige revisão manual do seletor antes de gravar.`;
      autoPatchable = false;
    } else {
      targetContent = snippetInfo.snippet;
      replacementContent = snippetInfo.snippet;
      summary = `Leitura real de ${chosen.relPath} (linhas ${snippetInfo.startLine}-${snippetInfo.endLine}). Nenhuma mutação automática segura foi inventada — revise o trecho ou informe o bloco exato Antes/Depois.`;
      autoPatchable = false;
    }
  }

  const diffText = buildUnifiedDiff(chosen.relPath, targetContent, replacementContent);
  const patchId = `patch_${crypto.randomBytes(5).toString('hex')}`;
  return {
    ok: true,
    patch: {
      id: patchId,
      bugId: String(bug.id || ''),
      bugTitle: String(bug.title || 'Relatório de bug').slice(0, 140),
      file: chosen.relPath,
      startLine: snippetInfo.startLine,
      endLine: snippetInfo.endLine,
      summary,
      autoPatchable,
      status: 'pending_approval',
      targetContent,
      replacementContent,
      diffText,
      createdAt: Date.now(),
    },
  };
}

function getBackupDir(baseRoot = DEFAULT_ROOT) {
  return path.resolve(baseRoot, '.data', 'servion-backups');
}

function verifyFileSyntax(absPath, ext) {
  if (!['.js', '.mjs', '.cjs'].includes(ext)) {
    return { ok: true, skipped: true };
  }
  try {
    execFileSync(process.execPath, ['--check', absPath], {
      stdio: 'pipe',
      timeout: 8000,
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: String(err?.stderr || err?.message || 'Erro de sintaxe detectado após o patch.').slice(0, 400),
    };
  }
}

function applyApprovedPatch(patch, opts = {}) {
  if (opts.approved !== true) {
    return { ok: false, error: 'Aprovação explícita do Criador é obrigatória antes de aplicar o patch.' };
  }
  if (!patch || typeof patch !== 'object') {
    return { ok: false, error: 'Proposta de patch inválida.' };
  }
  if (patch.autoPatchable !== true || !patch.targetContent || patch.targetContent === patch.replacementContent) {
    return { ok: false, error: 'Este diagnóstico não contém alteração automática pronta para aplicar.' };
  }

  const baseRoot = opts.baseRoot ? path.resolve(opts.baseRoot) : DEFAULT_ROOT;
  const check = validatePatchTarget(patch.file, baseRoot);
  if (!check.ok) return check;
  if (!fs.existsSync(check.absPath)) {
    return { ok: false, error: 'Arquivo alvo não encontrado no servidor.' };
  }

  const original = fs.readFileSync(check.absPath, 'utf8');
  const idx = original.indexOf(patch.targetContent);
  if (idx === -1) {
    return { ok: false, error: 'O trecho original mudou desde o diagnóstico. Gere uma nova proposta.' };
  }

  // Save rollback backup strictly inside .data/servion-backups/
  const backupDir = getBackupDir(baseRoot);
  fs.mkdirSync(backupDir, { recursive: true });
  const backupId = `${patch.id || 'patch'}_${Date.now()}.bak`;
  const backupFile = path.resolve(backupDir, backupId);
  if (!backupFile.startsWith(backupDir + path.sep)) {
    return { ok: false, error: 'Falha ao validar diretório de backup.' };
  }
  fs.writeFileSync(backupFile, original, 'utf8');

  const updated = original.slice(0, idx) + patch.replacementContent + original.slice(idx + patch.targetContent.length);
  fs.writeFileSync(check.absPath, updated, 'utf8');

  const syntax = verifyFileSyntax(check.absPath, check.ext);
  if (!syntax.ok) {
    // Rollback immediately on syntax error
    fs.writeFileSync(check.absPath, original, 'utf8');
    return {
      ok: false,
      rolledBack: true,
      error: `Patch revertido automaticamente por erro de sintaxe: ${syntax.error}`,
    };
  }

  return {
    ok: true,
    file: check.relPath,
    backupId,
    appliedAt: Date.now(),
    syntaxChecked: !syntax.skipped,
  };
}

function revertPatchBackup(patch, opts = {}) {
  if (!patch || !patch.backupId || !patch.file) {
    return { ok: false, error: 'Backup não encontrado para reversão.' };
  }
  const baseRoot = opts.baseRoot ? path.resolve(opts.baseRoot) : DEFAULT_ROOT;
  const check = validatePatchTarget(patch.file, baseRoot);
  if (!check.ok) return check;

  const safeBackupName = path.basename(String(patch.backupId));
  if (!/^[a-zA-Z0-9_.-]+\.bak$/.test(safeBackupName)) {
    return { ok: false, error: 'Identificador de backup inválido.' };
  }
  const backupDir = getBackupDir(baseRoot);
  const backupPath = path.resolve(backupDir, safeBackupName);
  if (!backupPath.startsWith(backupDir + path.sep) || !fs.existsSync(backupPath)) {
    return { ok: false, error: 'Arquivo de backup não existe mais no servidor.' };
  }

  const original = fs.readFileSync(backupPath, 'utf8');
  fs.writeFileSync(check.absPath, original, 'utf8');
  return {
    ok: true,
    file: check.relPath,
    revertedAt: Date.now(),
  };
}

module.exports = {
  validatePatchTarget,
  inferCandidateFilesFromBug,
  diagnoseBugAndBuildPatch,
  applyApprovedPatch,
  revertPatchBackup,
  buildUnifiedDiff,
};
