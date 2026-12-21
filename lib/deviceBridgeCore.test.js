const test = require('node:test');
const assert = require('node:assert/strict');
const BridgeCore = require('./deviceBridgeCore');

test('detectBlenderInstallations finds official, alpha, and custom Blender Android packages', () => {
  const nativeList = JSON.stringify([
    { packageName: 'com.openai.chatgpt', label: 'ChatGPT' },
    { packageName: 'org.blender.blender', label: 'Blender 5.3.0 Alpha' },
    { packageName: 'io.fork.blender_mobile', label: 'Blender Custom ARM64' },
    { packageName: 'com.android.chrome', label: 'Chrome' },
  ]);

  const found = BridgeCore.detectBlenderInstallations(nativeList);
  assert.equal(found.length, 2);
  assert.equal(found[0].packageName, 'org.blender.blender');
  assert.equal(found[1].packageName, 'io.fork.blender_mobile');
  assert.equal(found[0].installedOnDevice, true);
});

test('matchInstalledAiApps marks installed phone AIs including ChatGPT, Grok, and Claude', () => {
  const nativeList = [
    { packageName: 'com.openai.chatgpt', label: 'ChatGPT' },
    { packageName: 'ai.x.grok', label: 'Grok' },
    { packageName: 'com.anthropic.claude', label: 'Claude' },
  ];

  const matched = BridgeCore.matchInstalledAiApps(nativeList);
  const chatgpt = matched.find((a) => a.id === 'chatgpt');
  const grok = matched.find((a) => a.id === 'grok');
  const claude = matched.find((a) => a.id === 'claude');
  const deepseek = matched.find((a) => a.id === 'deepseek');

  assert.equal(chatgpt.installedOnDevice, true);
  assert.equal(grok.installedOnDevice, true);
  assert.equal(claude.installedOnDevice, true);
  assert.equal(deepseek.installedOnDevice, false);
});

test('buildPermissionSheet and createGrantRecord produce explicit permission prompts and clean grants', () => {
  const blenderSheet = BridgeCore.buildPermissionSheet('blender', {
    label: 'Blender 5.3.0 Alpha',
    packageName: 'org.blender.blender',
  });
  assert.equal(blenderSheet.kind, 'blender');
  assert.equal(blenderSheet.scopes.some((s) => s.id === 'protectDestructive'), true);
  assert.match(blenderSheet.ctaLabel, /Blender/i);

  const batchSheet = BridgeCore.buildPermissionSheet('all_ais');
  assert.equal(batchSheet.kind, 'ai_batch');
  assert.match(batchSheet.subtitle, /Claude.*Grok.*ChatGPT/);

  const grant = BridgeCore.createGrantRecord('grok', ['launchApp', 'shareContext', 'launchApp'], {
    packageName: 'ai.x.grok',
    label: 'Grok',
  });
  assert.equal(grant.granted, true);
  assert.deepEqual(grant.scopes, ['launchApp', 'shareContext']);
  assert.equal(grant.bridgeStatus, 'authorized');

  const autoGrants = BridgeCore.createCreatorAutoGrants({}, [
    { packageName: 'com.anthropic.claude', label: 'Claude' },
    { packageName: 'ai.x.grok', label: 'Grok' },
  ]);
  assert.equal(autoGrants.claude.granted, true);
  assert.equal(autoGrants.claude.creatorBypass, true);
  assert.equal(autoGrants.grok.bridgeStatus, 'bridge_live');
  assert.equal(autoGrants.chatgpt.granted, true);
});

test('formatClaudeContextPayload and summarizeBlenderProbeResults handle online and offline probes', () => {
  const ctxText = BridgeCore.formatClaudeContextPayload({
    serverUrl: 'https://nexus-nero.com/niy',
    mcpUrl: 'https://nexus-nero.com/mcp',
    user: 'Lipex_ttrem7',
    activeView: 'arvion',
    prompt: 'Gerar espada sci-fi azul',
  });
  assert.match(ctxText, /https:\/\/nexus-nero\.com\/mcp/);
  assert.match(ctxText, /Gerar espada sci-fi azul/);

  const offlineSummary = BridgeCore.summarizeBlenderProbeResults(JSON.stringify([
    { port: 8765, url: 'http://127.0.0.1:8765', ok: false, statusCode: 0, error: 'Connection refused' },
  ]));
  assert.equal(offlineSummary.online, false);
  assert.match(offlineSummary.statusLabel, /8765/);

  const onlineSummary = BridgeCore.summarizeBlenderProbeResults([
    { port: 8765, url: 'http://127.0.0.1:8765', ok: true, statusCode: 200, blenderVersion: '5.3.0 Alpha ARM64', authorized: true },
  ]);
  assert.equal(onlineSummary.online, true);
  assert.equal(onlineSummary.port, 8765);
  assert.equal(onlineSummary.distribution, '5.3.0 Alpha ARM64');

  assert.equal(BridgeCore.parseBridgeActionResult('{"ok":true,"targeted":true}').targeted, true);
  assert.equal(BridgeCore.parseBridgeActionResult('invalid').ok, false);
});

