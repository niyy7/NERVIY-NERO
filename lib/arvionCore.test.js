const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ArvionCore = require('./arvionCore');

const CREATOR = {
  id: 'usr_creator',
  username: 'cane_wyizard',
  email: 'fellipealvesdossantosreidelas@gmail.com',
  emailVerified: true,
  role: 'creator',
};

const MEMBER = {
  id: 'usr_member',
  username: 'player_one',
  email: 'player@example.com',
  emailVerified: true,
  role: 'member',
};

test('ARVION path confinement blocks traversal, .env, .data and secret paths', () => {
  assert.equal(ArvionCore.isSafeRepoRelativePath('.env'), false);
  assert.equal(ArvionCore.isSafeRepoRelativePath('.data/nexus-accounts.json'), false);
  assert.equal(ArvionCore.isSafeRepoRelativePath('../outside.js'), false);
  assert.equal(ArvionCore.isSafeRepoRelativePath('lib/orionCore.js'), true);

  assert.throws(() => ArvionCore.resolveRepoPath('.env'), /política de segurança/i);
  assert.throws(() => ArvionCore.resolveRepoPath('../../etc/passwd'), /política de segurança|limites/i);
});

test('ARVION URL validation rejects localhost and private IP SSRF targets', () => {
  assert.equal(ArvionCore.isSafeExternalUrl('http://127.0.0.1:8080/mcp').ok, false);
  assert.equal(ArvionCore.isSafeExternalUrl('http://169.254.169.254/latest').ok, false);
  assert.equal(ArvionCore.isSafeExternalUrl('http://192.168.1.50/api').ok, false);
  assert.equal(ArvionCore.isSafeExternalUrl('file:///etc/passwd').ok, false);
  assert.equal(ArvionCore.isSafeExternalUrl('https://mcp.example.com/sse').ok, true);
});

test('ARVION proposal lifecycle: create, apply, and revert atomically while blocking non-creators', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arvion-test-'));
  const targetRel = 'notes/sample.txt';
  fs.mkdirSync(path.join(tmpDir, 'notes'), { recursive: true });
  fs.writeFileSync(path.join(tmpDir, targetRel), 'linha original\n', 'utf8');

  const store = ArvionCore.readArvionStore(path.join(tmpDir, 'arvion-store.json'));

  assert.throws(() => ArvionCore.createProposal(store, MEMBER, {
    title: 'Tentativa não autorizada',
    files: [{ path: targetRel, newContent: 'hacked' }],
  }, tmpDir), /Acesso negado/i);

  const prop = ArvionCore.createProposal(store, CREATOR, {
    title: 'Atualizar nota de exemplo',
    summary: 'Teste controlado de patch e reversão',
    files: [{ path: targetRel, newContent: 'linha original\nlinha nova\n' }],
  }, tmpDir);

  assert.equal(prop.status, 'draft');
  assert.equal(prop.files[0].diffStats.added, 1);
  assert.match(prop.branchName, /^arvion\//);

  ArvionCore.applyProposalLocally(store, CREATOR, prop.id, tmpDir);
  assert.equal(prop.status, 'applied');
  assert.equal(fs.readFileSync(path.join(tmpDir, targetRel), 'utf8'), 'linha original\nlinha nova\n');

  ArvionCore.revertProposalLocally(store, CREATOR, prop.id, tmpDir);
  assert.equal(prop.status, 'reverted');
  assert.equal(fs.readFileSync(path.join(tmpDir, targetRel), 'utf8'), 'linha original\n');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('ARVION secret encryption masks tokens in public connector status', () => {
  const sampleGh = ['ghp', '1234567890abcdef'].join('_');
  const enc = ArvionCore.encryptSecret(sampleGh);
  assert.notEqual(enc, sampleGh);
  assert.equal(ArvionCore.decryptSecret(enc), sampleGh);

  const status = ArvionCore.getConnectorsPublicStatus({
    connectors: {
      github: { owner: 'niyy7', repo: 'NERVIY-NERO', defaultBranch: 'main', tokenEnc: enc },
      vercel: { projectId: '', teamId: '', tokenEnc: '' },
      mcpServers: [],
    },
  });
  assert.equal(status.github.configured, true);
  assert.equal(status.github.tokenHint, 'ghp_••••cdef');
  assert.equal(JSON.stringify(status).includes(sampleGh), false);
});

test('ARVION ChatGPT, Claude, and GitHub connectors mask keys and sanitize per-provider permissions', () => {
  const sampleGpt = ['sk', 'proj', 'openai', 'secret', '9999'].join('-');
  const sampleClaude = ['sk', 'ant', 'api03', 'claude', '8888'].join('-');
  const gptEnc = ArvionCore.encryptSecret(sampleGpt);
  const claudeEnc = ArvionCore.encryptSecret(sampleClaude);
  const status = ArvionCore.getConnectorsPublicStatus({
    connectors: {
      github: { owner: 'niyy7', repo: 'NERVIY-NERO', permissions: { readRepo: true, createBranches: true, commitChanges: false } },
      vercel: {},
      chatgpt: { model: 'gpt-4.1', apiKeyEnc: gptEnc, permissions: { readRepo: true, proposeUpdates: true, pushGithubBranch: false } },
      claude: { model: 'claude-3-7-sonnet-latest', apiKeyEnc: claudeEnc, permissions: { readRepo: false, proposeUpdates: true, generateCode: true } },
      mcpServers: [],
    },
  });

  assert.equal(status.chatgpt.configured, true);
  assert.equal(status.chatgpt.tokenHint, 'sk-p••••9999');
  assert.equal(status.chatgpt.permissions.pushGithubBranch, false);
  assert.equal(status.claude.configured, true);
  assert.equal(status.claude.tokenHint, 'sk-a••••8888');
  assert.equal(status.claude.permissions.readRepo, false);
  assert.equal(status.github.permissions.commitChanges, false);
  assert.equal(JSON.stringify(status).includes('openai-secret'), false);
  assert.equal(JSON.stringify(status).includes('claude-8888'), false);
});

test('ARVION exposes build_apk local command and vaultBuilder NEXUS Self-Builder permissions', () => {
  assert.equal(ArvionCore.ALLOWED_LOCAL_COMMANDS.build_apk.cmd, 'bash');
  assert.deepEqual(ArvionCore.ALLOWED_LOCAL_COMMANDS.build_apk.args, ['scripts/build-apk.sh']);

  const status = ArvionCore.getConnectorsPublicStatus({
    connectors: {
      github: {},
      vercel: {},
      vaultBuilder: { enabled: true, permissions: { buildApk: true, pushGithubBranch: false, runTests: true } },
      mcpServers: [],
    },
  });
  assert.equal(status.vaultBuilder.enabled, true);
  assert.equal(status.vaultBuilder.permissions.buildApk, true);
  assert.equal(status.vaultBuilder.permissions.pushGithubBranch, false);
  assert.equal(status.vaultBuilder.permissions.runTests, true);
});

test('ARVION autonomous agent sandbox tools inspect, mutate, block forbidden paths, and rollback sessions', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arvion-agent-'));
  fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(tmpDir, 'src/demo.js'), 'const mode = "old";\nconsole.log(mode);\n', 'utf8');
  fs.writeFileSync(path.join(tmpDir, '.vault_key'), 'secret-do-not-touch', 'utf8');

  assert.equal(ArvionCore.isSafeRepoRelativePath('.vault_key'), false);
  assert.equal(ArvionCore.isSafeRepoRelativePath('firebase-applet-config.json'), false);
  assert.throws(() => ArvionCore.writeFileSafe('.vault_key', 'override', null, tmpDir), /política de segurança/i);
  assert.throws(() => ArvionCore.writeFileSafe('src/bad.exe', 'binary', null, tmpDir), /Extensão bloqueada/i);

  const list = ArvionCore.listDirSafe('', tmpDir);
  assert.ok(list.entries.some((e) => e.path === 'src' && e.type === 'dir'));

  const slice = ArvionCore.readFileSliceSafe('src/demo.js', 1, 10, tmpDir);
  assert.equal(slice.totalLines, 3);
  assert.match(slice.content, /1: const mode = "old";/);

  const grepRes = ArvionCore.grepRepo('console.log', 'src', tmpDir);
  assert.equal(grepRes.length, 1);
  assert.equal(grepRes[0].line, 2);

  const store = ArvionCore.readArvionStore(path.join(tmpDir, 'arvion-store.json'));
  assert.throws(() => ArvionCore.createAgentSession(store, MEMBER, 'hack'), /Acesso negado/i);

  const session = ArvionCore.createAgentSession(store, CREATOR, 'Refatorar demo e adicionar helper', 'Gemini 4 Hydrogen');
  ArvionCore.replaceFileSafe('src/demo.js', 'const mode = "old";', 'const mode = "new";', session, tmpDir);
  ArvionCore.writeFileSafe('src/extra.js', 'export const ok = true;\n', session, tmpDir);
  assert.equal(fs.readFileSync(path.join(tmpDir, 'src/demo.js'), 'utf8').includes('"new"'), true);
  assert.equal(fs.existsSync(path.join(tmpDir, 'src/extra.js')), true);

  ArvionCore.deleteFileSafe('src/extra.js', session, tmpDir);
  assert.equal(fs.existsSync(path.join(tmpDir, 'src/extra.js')), false);

  const pub = ArvionCore.toPublicAgentSession(session);
  assert.equal(pub.snapshotCount, 2);
  assert.equal(pub.changedFiles.length, 2);

  const rb = ArvionCore.rollbackAgentSession(store, CREATOR, session.id, tmpDir);
  assert.equal(rb.session.status, 'reverted');
  assert.equal(fs.readFileSync(path.join(tmpDir, 'src/demo.js'), 'utf8'), 'const mode = "old";\nconsole.log(mode);\n');
  assert.equal(fs.existsSync(path.join(tmpDir, 'src/extra.js')), false);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

