(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NexusDeviceBridgeCore = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MOBILE_AI_APPS = Object.freeze([
    {
      id: 'chatgpt',
      name: 'ChatGPT',
      vendor: 'OpenAI',
      icon: '🟢',
      packages: ['com.openai.chatgpt'],
      webUrl: 'https://chatgpt.com',
      androidIntentUrl: 'intent://#Intent;scheme=https;package=com.openai.chatgpt;S.browser_fallback_url=https%3A%2F%2Fchatgpt.com;end',
      desc: 'Abra e sincronize contexto/prompts diretamente com o app do ChatGPT no celular.',
    },
    {
      id: 'grok',
      name: 'Grok',
      vendor: 'xAI',
      icon: '⚡',
      packages: ['ai.x.grok', 'com.twitter.android'],
      webUrl: 'https://grok.com',
      androidIntentUrl: 'intent://#Intent;scheme=https;package=ai.x.grok;S.browser_fallback_url=https%3A%2F%2Fgrok.com;end',
      desc: 'Conecte o Grok instalado no aparelho ao fluxo multiagente do NEXUS.',
    },
    {
      id: 'claude',
      name: 'Claude',
      vendor: 'Anthropic',
      icon: '🟠',
      packages: ['com.anthropic.claude'],
      webUrl: 'https://claude.ai',
      androidIntentUrl: 'intent://#Intent;scheme=https;package=com.anthropic.claude;S.browser_fallback_url=https%3A%2F%2Fclaude.ai;end',
      desc: 'Autorize abertura direta e troca de contexto com o Claude no celular.',
    },
    {
      id: 'gemini',
      name: 'Google Gemini',
      vendor: 'Google',
      icon: '✦',
      packages: ['com.google.android.apps.bard'],
      webUrl: 'https://gemini.google.com',
      androidIntentUrl: 'intent://#Intent;scheme=https;package=com.google.android.apps.bard;S.browser_fallback_url=https%3A%2F%2Fgemini.google.com;end',
      desc: 'Integre com o aplicativo Google Gemini instalado no Android.',
    },
    {
      id: 'perplexity',
      name: 'Perplexity',
      vendor: 'Perplexity AI',
      icon: '◈',
      packages: ['ai.perplexity.app.android'],
      webUrl: 'https://www.perplexity.ai',
      androidIntentUrl: 'intent://#Intent;scheme=https;package=ai.perplexity.app.android;S.browser_fallback_url=https%3A%2F%2Fwww.perplexity.ai;end',
      desc: 'Pesquisa rápida e contexto compartilhado com o app Perplexity.',
    },
    {
      id: 'copilot',
      name: 'Microsoft Copilot',
      vendor: 'Microsoft',
      icon: '💠',
      packages: ['com.microsoft.copilot'],
      webUrl: 'https://copilot.microsoft.com',
      androidIntentUrl: 'intent://#Intent;scheme=https;package=com.microsoft.copilot;S.browser_fallback_url=https%3A%2F%2Fcopilot.microsoft.com;end',
      desc: 'Conecte o aplicativo Copilot do celular com permissão explícita.',
    },
    {
      id: 'deepseek',
      name: 'DeepSeek',
      vendor: 'DeepSeek',
      icon: '🔵',
      packages: ['com.deepseek.chat'],
      webUrl: 'https://chat.deepseek.com',
      androidIntentUrl: 'intent://#Intent;scheme=https;package=com.deepseek.chat;S.browser_fallback_url=https%3A%2F%2Fchat.deepseek.com;end',
      desc: 'Abertura direta e compartilhamento de código/contexto com o DeepSeek.',
    },
  ]);

  const BLENDER_DEFAULT_PACKAGES = Object.freeze([
    'org.blender.blender',
    'org.blender.blender.alpha',
    'org.blender.blender.beta',
  ]);

  const BLENDER_LOCAL_PORTS = Object.freeze([8765, 8766, 9876, 5300]);

  function normalizeNativeAppList(raw) {
    let list = raw;
    if (typeof raw === 'string') {
      try {
        list = JSON.parse(raw);
      } catch {
        list = [];
      }
    }
    if (!Array.isArray(list)) return [];
    return list
      .filter((item) => item && typeof item === 'object' && typeof item.packageName === 'string' && item.packageName.trim())
      .map((item) => ({
        packageName: item.packageName.trim(),
        label: String(item.label || item.appName || item.packageName).trim(),
        kind: String(item.kind || '').trim().toLowerCase(),
      }));
  }

  function detectBlenderInstallations(rawNativeApps = []) {
    const normalized = normalizeNativeAppList(rawNativeApps);
    const seen = new Set();
    const matches = [];
    for (const app of normalized) {
      const pkgLower = app.packageName.toLowerCase();
      const lblLower = app.label.toLowerCase();
      const isBlender = BLENDER_DEFAULT_PACKAGES.includes(pkgLower)
        || app.kind === 'blender'
        || pkgLower.includes('blender')
        || lblLower.includes('blender');
      if (isBlender && !seen.has(app.packageName)) {
        seen.add(app.packageName);
        matches.push({
          packageName: app.packageName,
          label: app.label || 'Blender Mobile',
          installedOnDevice: true,
        });
      }
    }
    return matches;
  }

  function matchInstalledAiApps(rawNativeApps = []) {
    const normalized = normalizeNativeAppList(rawNativeApps);
    return MOBILE_AI_APPS.map((entry) => {
      const hit = normalized.find((inst) => entry.packages.includes(inst.packageName));
      return {
        ...entry,
        installedOnDevice: Boolean(hit),
        detectedPackage: hit ? hit.packageName : entry.packages[0],
        detectedLabel: hit ? hit.label : entry.name,
      };
    });
  }

  function buildPermissionSheet(targetId, options = {}) {
    const isBlender = targetId === 'blender';
    const isBatchAll = targetId === 'all_ais';
    const customLabel = String(options.label || '').trim();
    const detectedPackage = String(options.packageName || '').trim();
    const isCreator = Boolean(options.isCreator);

    if (isBlender) {
      return {
        targetId: 'blender',
        kind: 'blender',
        title: customLabel || 'Conectar ao Blender do Celular',
        subtitle: detectedPackage ? `Pacote detectado: ${detectedPackage}` : 'Qualquer Blender instalado no Android (5.3 Alpha / ARM64 / Release)',
        warning: 'Ao aceitar, o NEXUS abrirá o seu aplicativo Blender e habilitará a conexão local segura (127.0.0.1) + transferência de scripts/modelos.',
        scopes: [
          { id: 'launchApp', label: 'Abrir o Blender automaticamente ao aceitar', defaultChecked: true },
          { id: 'bridgeLocal', label: 'Conectar via Bridge local segura (127.0.0.1)', defaultChecked: true },
          { id: 'syncScripts', label: 'Enviar modelos 3D, scripts Python (bpy) e contexto', defaultChecked: true },
          { id: 'protectDestructive', label: 'Exigir confirmação extra antes de apagar ou sobrescrever cenas .blend', defaultChecked: true },
        ],
        ctaLabel: 'Aceitar e Abrir Blender',
      };
    }

    if (isBatchAll) {
      return {
        targetId: 'all_ais',
        kind: 'ai_batch',
        title: 'Conectar Todas as IAs do Celular',
        subtitle: 'Claude · Grok · ChatGPT · Perplexity · Copilot · DeepSeek',
        warning: 'Ao aceitar, você autoriza a integração rápida do NEXUS com todos os aplicativos de IA suportados no dispositivo e pode abrir cada um automaticamente com o contexto sincronizado.',
        scopes: [
          { id: 'launchApp', label: 'Permitir abertura direta dos aplicativos de IA no dispositivo', defaultChecked: true },
          { id: 'shareContext', label: 'Preparar/copiar contexto e ponte NEXUS ao conectar', defaultChecked: true },
          { id: 'receiveBridge', label: 'Aceitar retorno de respostas e comandos no NEXUS', defaultChecked: true },
        ],
        ctaLabel: 'Aceitar Permissão para Todas as IAs',
      };
    }

    const aiEntry = MOBILE_AI_APPS.find((item) => item.id === targetId) || MOBILE_AI_APPS[0];
    const creatorFastNote = isCreator && ['claude', 'grok', 'chatgpt'].includes(aiEntry.id)
      ? ' · Autorização Automática do Criador Ativa'
      : '';
    return {
      targetId: aiEntry.id,
      kind: 'ai',
      title: `Conectar ao ${customLabel || aiEntry.name}`,
      subtitle: `${aiEntry.vendor}${detectedPackage ? ` · ${detectedPackage}` : ''}${creatorFastNote}`,
      warning: `Ao aceitar, o NEXUS registrará sua autorização e abrirá o ${aiEntry.name} no celular com o pacote de conexão MCP/Bridge pronto.`,
      scopes: [
        { id: 'launchApp', label: `Abrir o aplicativo ${aiEntry.name} automaticamente`, defaultChecked: true },
        { id: 'shareContext', label: 'Compartilhar contexto/prompt atual com segurança local', defaultChecked: true },
        { id: 'receiveBridge', label: 'Permitir retorno e histórico de integração no NEXUS', defaultChecked: true },
      ],
      ctaLabel: `Aceitar e Abrir ${aiEntry.name}`,
    };
  }

  function createGrantRecord(targetId, selectedScopes = [], meta = {}) {
    const cleanScopes = Array.isArray(selectedScopes)
      ? selectedScopes.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
    return {
      targetId: String(targetId || '').trim(),
      packageName: String(meta.packageName || '').trim(),
      label: String(meta.label || targetId || '').trim(),
      granted: true,
      scopes: Array.from(new Set(cleanScopes)),
      bridgeStatus: meta.bridgeLive ? 'bridge_live' : 'authorized',
      creatorBypass: Boolean(meta.creatorBypass),
      grantedAt: Date.now(),
    };
  }

  function createCreatorAutoGrants(existingGrants = {}, rawNativeApps = []) {
    const next = { ...(existingGrants && typeof existingGrants === 'object' ? existingGrants : {}) };
    const matched = matchInstalledAiApps(rawNativeApps);
    const targets = ['claude', 'grok', 'chatgpt'];
    for (const id of targets) {
      if (next[id]?.granted) continue;
      const app = matched.find((a) => a.id === id) || MOBILE_AI_APPS.find((a) => a.id === id);
      if (!app) continue;
      next[id] = createGrantRecord(id, ['launchApp', 'shareContext', 'receiveBridge'], {
        packageName: app.detectedPackage || app.packages?.[0] || '',
        label: app.name,
        bridgeLive: Boolean(app.installedOnDevice),
        creatorBypass: true,
      });
    }
    return next;
  }

  function formatClaudeContextPayload(ctx = {}) {
    const serverUrl = String(ctx.serverUrl || 'https://nexus-nero.com/niy').trim();
    const mcpUrl = String(ctx.mcpUrl || `${serverUrl.replace(/\/niyy?\/?$/i, '')}/mcp`).trim();
    const activeView = String(ctx.activeView || 'chat').trim();
    const userLabel = String(ctx.user || 'nexus-user').trim();
    const prompt = String(ctx.prompt || '').trim();
    const blenderTarget = String(ctx.blenderTarget || 'Blender Android ARM64 / Desktop').trim();

    const lines = [
      `[NEXUS-NERO · Ponte de Contexto]`,
      `Usuário: ${userLabel} · Módulo ativo: ${activeView}`,
      `Servidor Web/MCP: ${mcpUrl}`,
      `Alvo 3D: ${blenderTarget}`,
    ];
    if (prompt) {
      lines.push('', 'Solicitação atual:', prompt);
    } else {
      lines.push('', 'Instrução: Use este contexto para gerar comandos/scripts Python (bpy) compatíveis com o NEXUS Blender Bridge ou responder diretamente.');
    }
    return lines.join('\n');
  }

  function parseBridgeActionResult(raw) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string' || !raw.trim()) return { ok: false, error: 'Resposta vazia da ponte Android.' };
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : { ok: false, error: 'Formato inválido.' };
    } catch {
      return { ok: false, error: 'JSON inválido da ponte Android.' };
    }
  }

  function summarizeBlenderProbeResults(rawProbes) {
    let items = rawProbes;
    if (typeof rawProbes === 'string') {
      try {
        items = JSON.parse(rawProbes);
      } catch {
        items = [];
      }
    }
    if (!Array.isArray(items)) items = [];
    const normalized = items
      .filter((it) => it && typeof it === 'object')
      .map((it) => ({
        port: Number(it.port) || 0,
        url: String(it.url || (it.port ? `http://127.0.0.1:${it.port}` : '')),
        ok: Boolean(it.ok),
        statusCode: Number(it.statusCode) || 0,
        bridge: String(it.bridge || ''),
        blenderVersion: String(it.blenderVersion || ''),
        requiresToken: Boolean(it.requiresToken),
        authorized: Boolean(it.authorized),
        error: String(it.error || ''),
      }));
    const live = normalized.find((it) => it.ok);
    if (!live) {
      return {
        online: false,
        port: null,
        url: '',
        distribution: 'Blender Bridge Offline (127.0.0.1)',
        authorized: false,
        requiresToken: true,
        statusLabel: 'Nenhuma porta local (8765/8766/9876/5300) respondeu. Ative o add-on nexus_blender_bridge.py no Blender ou envie um arquivo .py/.glb.',
        items: normalized,
      };
    }
    return {
      online: true,
      port: live.port,
      url: live.url,
      distribution: live.blenderVersion || 'Blender 4.0+ / 5.3.0 Alpha',
      authorized: live.authorized,
      requiresToken: live.requiresToken,
      statusLabel: live.authorized
        ? `Conectado em ${live.url} (${live.blenderVersion || 'Blender Bridge'})`
        : `Blender Bridge detectado em ${live.url} (${live.blenderVersion || 'Local'}) — Token pronto para pareamento`,
      items: normalized,
    };
  }

  return {
    MOBILE_AI_APPS,
    BLENDER_DEFAULT_PACKAGES,
    BLENDER_LOCAL_PORTS,
    normalizeNativeAppList,
    detectBlenderInstallations,
    matchInstalledAiApps,
    buildPermissionSheet,
    createGrantRecord,
    createCreatorAutoGrants,
    formatClaudeContextPayload,
    parseBridgeActionResult,
    summarizeBlenderProbeResults,
  };
}));
