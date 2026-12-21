(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./blenderStudioCore'));
  } else {
    root.NexusMcpServerCore = factory(root.NexusBlenderStudioCore || null);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (BlenderStudioCore) {
  const DEFAULT_PROTOCOL_VERSION = '2025-03-26';
  const SUPPORTED_PROTOCOL_VERSIONS = Object.freeze([
    '2025-03-26',
    '2024-11-05',
  ]);

  const SERVER_INFO = Object.freeze({
    name: 'nexus-nero-mcp',
    title: 'NEXUS-NERO MCP Bridge (PC · Web · Mobile)',
    version: '1.0.0',
  });

  const MCP_TOOLS = Object.freeze([
    {
      name: 'nexus_get_context',
      title: 'Obter Contexto do NEXUS-NERO',
      description: 'Retorna contexto operacional, ambiente (PC/Web/APK), capacidades MCP e resumo da fila do Blender.',
      inputSchema: {
        type: 'object',
        properties: {
          includeCapabilities: { type: 'boolean', description: 'Incluir matriz de capacidades e transportes.' },
          includeQueueSummary: { type: 'boolean', description: 'Incluir contagem e últimas ações da fila Blender.' },
        },
        additionalProperties: false,
      },
    },
    {
      name: 'nexus_list_projects',
      title: 'Listar Projetos e Templates 3D',
      description: 'Lista projetos, cenas 3D e presets ativos registrados no workspace do NEXUS.',
      inputSchema: {
        type: 'object',
        properties: {
          includePresets: { type: 'boolean', description: 'Incluir presets prontos para Blender Mobile/Desktop.' },
        },
        additionalProperties: false,
      },
    },
    {
      name: 'nexus_generate_blender_script',
      title: 'Gerar Script Python (bpy) para Blender',
      description: 'Gera script Python bpy compatível com Blender 4.0+ / 5.3.0 Alpha ARM64 e Desktop a partir de uma descrição.',
      inputSchema: {
        type: 'object',
        properties: {
          prompt: { type: 'string', description: 'Descrição do objeto ou cena 3D (ex.: espada futurista azul).' },
          targetDevice: {
            type: 'string',
            enum: ['android_arm64', 'desktop'],
            description: 'Dispositivo alvo para notas de compatibilidade.',
          },
          queueImmediately: {
            type: 'boolean',
            description: 'Se true, enfileira as operações seguras geradas na Bridge do Blender.',
          },
        },
        required: ['prompt'],
        additionalProperties: false,
      },
    },
    {
      name: 'nexus_queue_blender_command',
      title: 'Enfileirar Comando Seguro para Blender',
      description: 'Valida pela allowlist e enfileira comando para execução na Bridge local (127.0.0.1:8765) do Blender Desktop ou Mobile.',
      inputSchema: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            description: 'Ação allowlisted (ex.: create_mesh, add_modifier, set_material, setup_studio_lighting, add_armature, viewport_capture, export_glb).',
          },
          target: { type: 'string', description: 'Nome do objeto, coleção ou material alvo.' },
          params: { type: 'object', description: 'Parâmetros específicos da operação Blender.' },
          confirmDestructive: {
            type: 'boolean',
            description: 'Obrigatório true para ações destrutivas (delete_object, clear_scene).',
          },
        },
        required: ['action'],
        additionalProperties: false,
      },
    },
    {
      name: 'nexus_get_blender_queue',
      title: 'Consultar Fila de Comandos Blender',
      description: 'Inspeciona ou consome comandos pendentes enviados pelo Claude/PC para o NEXUS APK ou Blender Bridge.',
      inputSchema: {
        type: 'object',
        properties: {
          ack: { type: 'boolean', description: 'Se true, marca os itens retornados como consumidos.' },
          limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Quantidade máxima de itens.' },
        },
        additionalProperties: false,
      },
    },
    {
      name: 'nexus_run_diagnostic',
      title: 'Executar Diagnóstico MCP e Pontes',
      description: 'Verifica integridade do servidor MCP, regras da allowlist do Blender e compatibilidade Android ARM64.',
      inputSchema: {
        type: 'object',
        properties: {
          target: {
            type: 'string',
            enum: ['all', 'mcp', 'blender', 'android'],
            description: 'Escopo do diagnóstico.',
          },
        },
        additionalProperties: false,
      },
    },
  ]);

  const MCP_RESOURCES = Object.freeze([
    {
      uri: 'nexus://bridge/blender-addon',
      name: 'nexus_blender_bridge.py',
      title: 'Add-on Python NEXUS Blender Bridge (127.0.0.1)',
      description: 'Add-on oficial para Blender 4.0+ / 5.3.0 Alpha Desktop & Android ARM64.',
      mimeType: 'text/x-python',
    },
    {
      uri: 'nexus://docs/team-sync',
      name: 'TEAM_SYNC.md',
      title: 'Documento de Coordenação Multi-IA (Claude / ChatGPT / Gemini)',
      description: 'Contratos compartilhados da equipe no repositório NEXUS-NERO.',
      mimeType: 'text/markdown',
    },
  ]);

  const CUSTOM_TOOL_REGISTRY = new Map();

  function registerTool(definition, handler) {
    if (!definition || typeof definition.name !== 'string' || !definition.name.trim()) {
      throw new Error('Tool definition requires a valid name.');
    }
    if (typeof handler !== 'function') {
      throw new Error(`Tool "${definition.name}" requires a handler function.`);
    }
    CUSTOM_TOOL_REGISTRY.set(definition.name.trim(), {
      definition: {
        name: definition.name.trim(),
        title: definition.title || definition.name.trim(),
        description: definition.description || '',
        inputSchema: definition.inputSchema || { type: 'object', properties: {} },
      },
      handler,
    });
  }

  function listAllTools() {
    const base = MCP_TOOLS.slice();
    for (const entry of CUSTOM_TOOL_REGISTRY.values()) {
      const idx = base.findIndex((t) => t.name === entry.definition.name);
      if (idx >= 0) base[idx] = entry.definition;
      else base.push(entry.definition);
    }
    return base;
  }

  function makeJsonRpcSuccess(id, result) {
    return {
      jsonrpc: '2.0',
      id: id !== undefined ? id : null,
      result,
    };
  }

  function makeJsonRpcError(id, code, message, data) {
    const error = { code, message: String(message || 'Erro JSON-RPC') };
    if (data !== undefined) error.data = data;
    return {
      jsonrpc: '2.0',
      id: id !== undefined ? id : null,
      error,
    };
  }

  function textResult(payload, isError = false) {
    const text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
    const out = {
      content: [{ type: 'text', text }],
    };
    if (isError) out.isError = true;
    return out;
  }

  function negotiateProtocolVersion(requested) {
    const req = String(requested || '').trim();
    if (SUPPORTED_PROTOCOL_VERSIONS.includes(req)) return req;
    return DEFAULT_PROTOCOL_VERSION;
  }

  function buildClaudeDesktopConfig({ mcpUrl = 'https://nexus-nero.com/mcp', token = '', serverName = 'nexus-nero' } = {}) {
    const cleanUrl = String(mcpUrl || 'https://nexus-nero.com/mcp').trim();
    const cleanToken = String(token || '').trim();
    const authHeader = cleanToken ? `Authorization: Bearer ${cleanToken}` : 'Authorization: Bearer SEU_TOKEN_MCP';
    const cleanName = String(serverName || 'nexus-nero').replace(/[^a-z0-9_-]/gi, '-') || 'nexus-nero';

    const desktopConfig = {
      mcpServers: {
        [cleanName]: {
          command: 'npx',
          args: [
            '-y',
            'mcp-remote',
            cleanUrl,
            '--header',
            authHeader,
          ],
        },
      },
    };

    const directHttpConfig = {
      url: cleanUrl,
      transport: 'streamable-http',
      headers: {
        Authorization: cleanToken ? `Bearer ${cleanToken}` : 'Bearer SEU_TOKEN_MCP',
        'Content-Type': 'application/json',
      },
    };

    return {
      mcpUrl: cleanUrl,
      desktopConfig,
      desktopConfigJson: JSON.stringify(desktopConfig, null, 2),
      directHttpConfig,
      directHttpConfigJson: JSON.stringify(directHttpConfig, null, 2),
    };
  }

  async function executeToolCall(name, args = {}, ctx = {}) {
    const custom = CUSTOM_TOOL_REGISTRY.get(name);
    if (custom) {
      const out = await custom.handler(args, ctx);
      if (out && Array.isArray(out.content)) return out;
      return textResult(out);
    }

    const queue = Array.isArray(ctx.queue) ? ctx.queue : [];

    if (name === 'nexus_get_context') {
      const includeCaps = args.includeCapabilities !== false;
      const includeQueue = args.includeQueueSummary !== false;
      const payload = {
        app: 'NEXUS-NERO',
        officialDomain: 'https://nexus-nero.com/niy',
        runtime: ctx.runtimeLabel || 'Node / Web / Android APK',
        timestamp: new Date().toISOString(),
        blenderTarget: 'Blender Android (Alpha/ARM64 Oficial) & Blender Desktop 4.0+',
      };
      if (includeCaps) {
        payload.transports = {
          mcpHttp: true,
          mcpSse: true,
          androidIntentShare: true,
          blenderLoopbackPort: ctx.blenderPort || 8765,
        };
      }
      if (includeQueue) {
        payload.blenderQueue = {
          pendingCount: queue.length,
          latest: queue.slice(-5).map((item) => ({
            id: item.id,
            action: item.action,
            target: item.target,
            createdAt: item.createdAt,
          })),
        };
      }
      return textResult(payload);
    }

    if (name === 'nexus_list_projects') {
      const projects = Array.isArray(ctx.projects) && ctx.projects.length > 0
        ? ctx.projects
        : [
            { id: 'proj_sword', name: 'Espada_Futurista_Axiom', format: '.blend/.glb', kind: 'weapon' },
            { id: 'proj_interceptor', name: 'Caca_Interceptor_Nero', format: '.blend/.glb', kind: 'vehicle' },
            { id: 'proj_core', name: 'Nucleo_Cristalino_Orion', format: '.blend/.glb', kind: 'prop' },
          ];
      return textResult({
        projects,
        presetsIncluded: args.includePresets !== false,
      });
    }

    if (name === 'nexus_generate_blender_script') {
      const prompt = String(args.prompt || '').trim();
      if (!prompt) {
        return textResult({ ok: false, error: 'Informe o parâmetro "prompt" para gerar o script bpy.' }, true);
      }
      if (!BlenderStudioCore || typeof BlenderStudioCore.buildArvionOperationPlan !== 'function') {
        return textResult({ ok: false, error: 'BlenderStudioCore indisponível neste ambiente.' }, true);
      }
      const plan = BlenderStudioCore.buildArvionOperationPlan(prompt);
      const targetDevice = args.targetDevice === 'desktop' ? 'desktop' : 'android_arm64';
      let queuedIds = [];

      if (args.queueImmediately && typeof ctx.enqueueCommand === 'function') {
        for (const op of plan.operations || []) {
          if (op.destructive) continue;
          const validation = BlenderStudioCore.validateBlenderCommand(op);
          if (!validation.valid) continue;
          const saved = await ctx.enqueueCommand({
            action: op.action,
            target: op.target,
            params: { label: op.label, source: 'mcp_generate_blender_script' },
            confirmDestructive: false,
            origin: ctx.clientName || 'mcp-client',
          });
          if (saved?.id) queuedIds.push(saved.id);
        }
      }

      return textResult({
        ok: true,
        targetDevice,
        title: plan.title,
        summary: plan.summary,
        requiresDestructiveConfirmation: plan.requiresDestructiveConfirmation,
        operationsCount: Array.isArray(plan.operations) ? plan.operations.length : 0,
        queuedCommandIds: queuedIds,
        operations: plan.operations,
        bpyScript: plan.bpyScript,
      });
    }

    if (name === 'nexus_queue_blender_command') {
      const action = String(args.action || '').trim();
      if (!action) {
        return textResult({ ok: false, error: 'Informe "action" (ex.: create_mesh).' }, true);
      }
      const cmd = {
        action,
        target: String(args.target || 'NexusTarget').trim() || 'NexusTarget',
        params: args.params && typeof args.params === 'object' ? args.params : {},
        confirmDestructive: Boolean(args.confirmDestructive),
      };
      if (BlenderStudioCore && typeof BlenderStudioCore.validateBlenderCommand === 'function') {
        const validation = BlenderStudioCore.validateBlenderCommand(cmd);
        if (!validation.valid) {
          return textResult({ ok: false, error: validation.error }, true);
        }
        if (validation.destructive && !cmd.confirmDestructive) {
          return textResult({
            ok: false,
            requiresConfirmation: true,
            error: `Ação destrutiva "${action}" bloqueada: reenvie com confirmDestructive=true.`,
          }, true);
        }
      }
      const queued = typeof ctx.enqueueCommand === 'function'
        ? await ctx.enqueueCommand({ ...cmd, origin: ctx.clientName || 'mcp-client' })
        : { id: `q_${Date.now()}`, ...cmd, createdAt: new Date().toISOString() };
      return textResult({
        ok: true,
        queued,
        hint: 'O NEXUS APK ou o add-on Blender Bridge local pode executar este item da fila.',
      });
    }

    if (name === 'nexus_get_blender_queue') {
      const limit = Math.max(1, Math.min(50, Number(args.limit) || 20));
      const ack = Boolean(args.ack);
      const items = typeof ctx.readQueue === 'function'
        ? await ctx.readQueue({ ack, limit })
        : queue.slice(0, limit);
      return textResult({
        ok: true,
        acknowledged: ack,
        count: items.length,
        items,
      });
    }

    if (name === 'nexus_run_diagnostic') {
      const target = String(args.target || 'all');
      const studioChecks = BlenderStudioCore && typeof BlenderStudioCore.runStudioVerificationChecks === 'function'
        ? BlenderStudioCore.runStudioVerificationChecks({ bridgeOnline: false, webglAvailable: true, androidNative: false })
        : null;
      return textResult({
        ok: true,
        target,
        server: SERVER_INFO,
        toolsAvailable: listAllTools().map((t) => t.name),
        blenderAllowlistCount: BlenderStudioCore?.ALLOWED_COMMANDS?.length || 0,
        studioVerification: studioChecks,
      });
    }

    return null;
  }

  async function handleJsonRpcMessage(msg, ctx = {}) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return {
        status: 400,
        notification: false,
        response: makeJsonRpcError(msg && typeof msg === 'object' ? msg.id : null, -32600, 'Solicitação JSON-RPC 2.0 inválida.'),
      };
    }

    const id = msg.id;
    const isNotification = id === undefined || id === null && !('id' in msg);
    const method = msg.method.trim();
    const params = msg.params && typeof msg.params === 'object' ? msg.params : {};

    if (method === 'notifications/initialized' || method === 'initialized' || method === 'notifications/cancelled') {
      return { status: 202, notification: true, response: null };
    }

    if (method === 'initialize') {
      const protocolVersion = negotiateProtocolVersion(params.protocolVersion);
      return {
        status: 200,
        notification: false,
        response: makeJsonRpcSuccess(id, {
          protocolVersion,
          capabilities: {
            tools: { listChanged: true },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
          },
          serverInfo: SERVER_INFO,
          instructions: 'NEXUS-NERO MCP Bridge ativa. Use nexus_generate_blender_script e nexus_queue_blender_command para integrar Claude ao Blender Mobile ARM64 / Desktop.',
        }),
      };
    }

    if (method === 'ping') {
      return {
        status: 200,
        notification: false,
        response: makeJsonRpcSuccess(id, {}),
      };
    }

    if (method === 'tools/list') {
      return {
        status: 200,
        notification: false,
        response: makeJsonRpcSuccess(id, {
          tools: listAllTools(),
        }),
      };
    }

    if (method === 'tools/call') {
      const toolName = String(params.name || '').trim();
      const toolArgs = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      if (!toolName) {
        return {
          status: 200,
          notification: false,
          response: makeJsonRpcError(id, -32602, 'Parâmetro obrigatório "name" ausente em tools/call.'),
        };
      }
      const allTools = listAllTools();
      if (!allTools.some((t) => t.name === toolName)) {
        return {
          status: 200,
          notification: false,
          response: makeJsonRpcError(id, -32602, `Ferramenta MCP desconhecida: ${toolName}`),
        };
      }
      try {
        const result = await executeToolCall(toolName, toolArgs, ctx);
        return {
          status: 200,
          notification: false,
          response: makeJsonRpcSuccess(id, result),
        };
      } catch (err) {
        return {
          status: 200,
          notification: false,
          response: makeJsonRpcSuccess(id, textResult({ ok: false, error: err?.message || 'Falha interna ao executar ferramenta.' }, true)),
        };
      }
    }

    if (method === 'resources/list') {
      return {
        status: 200,
        notification: false,
        response: makeJsonRpcSuccess(id, {
          resources: MCP_RESOURCES.slice(),
        }),
      };
    }

    if (method === 'resources/read') {
      const uri = String(params.uri || '').trim();
      if (!uri) {
        return {
          status: 200,
          notification: false,
          response: makeJsonRpcError(id, -32602, 'Parâmetro obrigatório "uri" ausente em resources/read.'),
        };
      }
      const resMeta = MCP_RESOURCES.find((r) => r.uri === uri);
      if (!resMeta || typeof ctx.readResource !== 'function') {
        return {
          status: 200,
          notification: false,
          response: makeJsonRpcError(id, -32002, `Recurso MCP não encontrado: ${uri}`),
        };
      }
      const content = await ctx.readResource(uri);
      return {
        status: 200,
        notification: false,
        response: makeJsonRpcSuccess(id, {
          contents: [
            {
              uri: resMeta.uri,
              mimeType: resMeta.mimeType,
              text: String(content || ''),
            },
          ],
        }),
      };
    }

    if (method === 'prompts/list') {
      return {
        status: 200,
        notification: false,
        response: makeJsonRpcSuccess(id, { prompts: [] }),
      };
    }

    if (isNotification) {
      return { status: 202, notification: true, response: null };
    }

    return {
      status: 200,
      notification: false,
      response: makeJsonRpcError(id, -32601, `Método MCP não suportado: ${method}`),
    };
  }

  return {
    DEFAULT_PROTOCOL_VERSION,
    SUPPORTED_PROTOCOL_VERSIONS,
    SERVER_INFO,
    MCP_TOOLS,
    MCP_RESOURCES,
    registerTool,
    listAllTools,
    negotiateProtocolVersion,
    buildClaudeDesktopConfig,
    handleJsonRpcMessage,
  };
}));
