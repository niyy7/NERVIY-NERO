/**
 * NERVIY-NERO — Safe GitHub Preflight Check (niyy7/NERVIY-NERO)
 *
 * IMPORTANT: Automated history wiping, bot commits, embedded PAT URLs, and
 * `git push --force` are PERMANENTLY DISABLED to protect account `niyy7`
 * against GitHub Acceptable Use / anti-abuse suspensions.
 *
 * Always sync incrementally using the native AI Studio GitHub panel
 * or authenticated `gh` / SSH Git with your real user identity.
 */
import fs from 'node:fs';
import path from 'node:path';

const TARGET_REPO = 'https://github.com/niyy7/NERVIY-NERO';
const MAX_RECOMMENDED_BYTES = 5 * 1024 * 1024; // 5 MB soft limit for Git files
const SKIP_DIRS = new Set(['node_modules', '.git', '.gmp_cache', '.data', '.aistudio', '.playwright-cli', 'vendor']);
const FORBIDDEN_PATTERNS = [
  /\.apk$/i,
  /\.aab$/i,
  /\.jks$/i,
  /\.keystore$/i,
  /\.env(?!\.example$)/i,
  /Screen_Recording_/i,
  /Screenshot_/i,
  /public\/assets\/aistudio\/IMG-/i,
  /public\/assets\/aistudio\/file_/i,
  /\.pdf$/i,
  /\.mp4$/i,
];

function walk(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = path.relative(process.cwd(), full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (rel === 'android/bin' || rel === 'android/keystore') continue;
      walk(full, results);
    } else if (entry.isFile()) {
      const stat = fs.statSync(full);
      results.push({ rel, size: stat.size });
    }
  }
  return results;
}

console.log('==============================================================');
console.log(' NERVIY-NERO — Verificação Segura para GitHub (niyy7)');
console.log(` Repositório oficial privado: ${TARGET_REPO}`);
console.log('==============================================================');
console.log('• Este script NÃO apaga .git, NÃO usa bot falso, NÃO aceita PAT');
console.log('  por argumento e NÃO executa force-push.');
console.log('• Use o painel GitHub nativo do AI Studio para sincronizar com');
console.log('  commits incrementais e Branch Protection ativa em `main`.');
console.log('');

const files = walk(process.cwd());
const heavyWarnings = files.filter((f) => f.size > MAX_RECOMMENDED_BYTES && !FORBIDDEN_PATTERNS.some((re) => re.test(f.rel)));
const blockedAssets = files.filter((f) => FORBIDDEN_PATTERNS.some((re) => re.test(f.rel)));

console.log(`Arquivos de código inspecionados: ${files.length}`);
console.log(`Binários/mídias bloqueados pelo .gitignore encontrados localmente: ${blockedAssets.length}`);
if (heavyWarnings.length > 0) {
  console.log('\n⚠️  Arquivos grandes (>5 MB) fora da lista ignorada:');
  for (const f of heavyWarnings) {
    console.log(`   - ${f.rel} (${(f.size / (1024 * 1024)).toFixed(2)} MB)`);
  }
} else {
  console.log('✅ Nenhum arquivo de código acima de 5 MB fora das regras de exclusão.');
}
console.log('\nℹ️  Consulte GITHUB_RULES_GUARD.md antes de qualquer commit ou PR.');
