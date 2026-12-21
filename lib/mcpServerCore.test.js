const test = require('node:test');
const assert = require('node:assert/strict');
const McpCore = require('./mcpServerCore');

test('initialize negotiates supported MCP protocol version and capabilities', async () => {
  const res = await McpCore.handleJsonRpcMessage({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      clientInfo: { name: 'claude-desktop', version: '1.0.0' },
    },
  });

  assert.equal(res.status, 200);
  assert.equal(res.response.jsonrpc, '2.0');
  assert.equal(res.response.id, 1);
  assert.equal(res.response.result.protocolVersion, '2025-03-26');
  assert.equal(res.response.result.serverInfo.name, 'nexus-nero-mcp');
  assert.ok(res.response.result.capabilities.tools);
});

test('notifications/initialized returns 202 with no response body', async () => {
  const res = await McpCore.handleJsonRpcMessage({
    jsonrpc: '2.0',
    method: 'notifications/initialized',
  });
  assert.equal(res.status, 202);
  assert.equal(res.notification, true);
  assert.equal(res.response, null);
});

test('tools/list exposes NEXUS & Blender Mobile MCP tools', async () => {
  const res = await McpCore.handleJsonRpcMessage({
    jsonrpc: '2.0',
    id: 't1',
    method: 'tools/list',
  });
  const names = res.response.result.tools.map((t) => t.name);
  assert.ok(names.includes('nexus_get_context'));
  assert.ok(names.includes('nexus_generate_blender_script'));
  assert.ok(names.includes('nexus_queue_blender_command'));
  assert.ok(names.includes('nexus_get_blender_queue'));
  assert.ok(names.includes('nexus_run_diagnostic'));
});

test('tools/call nexus_generate_blender_script creates valid bpy script and queues safe operations', async () => {
  const queued = [];
  const res = await McpCore.handleJsonRpcMessage({
    jsonrpc: '2.0',
    id: 42,
    method: 'tools/call',
    params: {
      name: 'nexus_generate_blender_script',
      arguments: {
        prompt: 'espada futurista azul',
        targetDevice: 'android_arm64',
        queueImmediately: true,
      },
    },
  }, {
    enqueueCommand: async (cmd) => {
      const entry = { id: `cmd_${queued.length + 1}`, ...cmd };
      queued.push(entry);
      return entry;
    },
  });

  assert.equal(res.status, 200);
  assert.equal(res.response.result.isError, undefined);
  const parsed = JSON.parse(res.response.result.content[0].text);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.targetDevice, 'android_arm64');
  assert.match(parsed.bpyScript, /import bpy/);
  assert.ok(parsed.queuedCommandIds.length >= 4);
  assert.ok(queued.length >= 4);
});

test('tools/call nexus_queue_blender_command blocks destructive commands without confirmDestructive=true', async () => {
  const res = await McpCore.handleJsonRpcMessage({
    jsonrpc: '2.0',
    id: 43,
    method: 'tools/call',
    params: {
      name: 'nexus_queue_blender_command',
      arguments: {
        action: 'clear_scene',
        confirmDestructive: false,
      },
    },
  });

  assert.equal(res.response.result.isError, true);
  const parsed = JSON.parse(res.response.result.content[0].text);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.requiresConfirmation, true);
});

test('buildClaudeDesktopConfig returns valid Claude Desktop & direct HTTP configs', () => {
  const cfg = McpCore.buildClaudeDesktopConfig({
    mcpUrl: 'https://nexus-nero.com/mcp',
    token: 'tok_abc123',
  });
  assert.equal(cfg.desktopConfig.mcpServers['nexus-nero'].command, 'npx');
  assert.ok(cfg.desktopConfig.mcpServers['nexus-nero'].args.includes('https://nexus-nero.com/mcp'));
  assert.equal(cfg.directHttpConfig.headers.Authorization, 'Bearer tok_abc123');
});

test('unknown JSON-RPC method returns -32601', async () => {
  const res = await McpCore.handleJsonRpcMessage({
    jsonrpc: '2.0',
    id: 99,
    method: 'unknown/method',
  });
  assert.equal(res.response.error.code, -32601);
});
