const OrionCore = require('../lib/orionCore');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const AiVault = require('../lib/aiVaultCore');
const FeatureSchedule = require('../lib/featureScheduleCore');
const AppRules = require('../lib/appRulesCore');
const OpenRouterFreePool = require('../lib/openRouterFreePool');
const ReasoningCore = require('../lib/nexusReasoningCore');
const TaskEngine = require('../lib/nexusTaskEngine');
const MemoryEvolution = require('../lib/nexusMemoryEvolution');
const ModelRouter = require('../lib/modelRouterCore');
const NeroVault = require('../lib/neroKnowledgeVault');
const { isAuthorized, getAccessCode, getCurrentUser } = require('./auth');

// Pre-warm live free models list non-blockingly to eliminate cold-start delay on fallback
try { OpenRouterFreePool.getLiveFreeModels().catch(() => {}); } catch {}

let GoogleGenAI = null;
try {
  ({ GoogleGenAI } = require('@google/genai'));
} catch {}

const MAX_TEXT_CHARS = 24000;
const MAX_IMAGE_DATA_CHARS = 7_000_000;
const MAX_INPUT_ITEMS = 28;
const MAX_IMAGES = 4;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const DEFAULT_CHAT_MODEL = 'openrouter/free';

function getConfiguredGeminiKey() {
  const key = String(process.env.GEMINI_API_KEY || '').trim();
  return AiVault.isUsableSecret(key) ? key : '';
}

function getGeminiClient() {
  const apiKey = getConfiguredGeminiKey();
  if (!apiKey || !GoogleGenAI) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const GEMINI_FREE_MODELS = [
  {
    id: 'gemini-helium',
    upstreamModel: 'gemini-helium',
    name: 'Gemini Helium (Fast & Thinking)',
    shortName: 'Gemini Helium',
    provider: 'gemini',
    desc: 'Raciocínio multimodal Google nativo com Thinking configurável',
    supportedEfforts: ['default', 'low', 'medium', 'high', 'extra_high', 'max'],
    defaultEffort: 'medium',
  },
  {
    id: 'gemini-3.5-flash-lite',
    upstreamModel: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash-Lite',
    shortName: 'Gemini Flash-Lite',
    provider: 'gemini',
    desc: 'Baixíssima latência Google para conversas naturais e contínuas',
    supportedEfforts: ['default', 'low'],
    defaultEffort: 'low',
  },
];

const EFFORT_TIERS = [
  { id: 'default', label: 'Padrão', shortLabel: 'Padrão', color: '#6ca7ff', desc: 'Equilíbrio padrão para uso geral.' },
  { id: 'low', label: 'Baixo', shortLabel: 'Baixo', color: '#7dc8e8', desc: 'Respostas rápidas com menor raciocínio.' },
  { id: 'medium', label: 'Médio', shortLabel: 'Médio', color: '#2ac8ff', desc: 'Raciocínio moderado para tarefas técnicas.' },
  { id: 'high', label: 'Alto', shortLabel: 'Alto', color: '#f59e0b', desc: 'Raciocínio aprofundado para engenharia e código.' },
  { id: 'extra_high', label: 'Extra alto', shortLabel: 'Extra alto', color: '#ff7a45', desc: 'Raciocínio estendido de alta precisão.' },
  { id: 'max', label: 'Máximo', shortLabel: 'Máximo', color: '#ff5c7c', desc: 'Profundidade máxima suportada pelo modelo.' },
];

const CORE_LOCAL_MODELS = [
  {
    id: 'nexus-neural-free',
    name: 'NERO',
    shortName: 'NERO',
    provider: 'nero-native-local',
    desc: 'IA solo do app em desenvolvimento — em evolução, abaixo dos modelos externos conectados',
    supportedEfforts: ['default', 'low', 'medium', 'high', 'extra_high', 'max'],
    defaultEffort: 'default',
  },
];

const rateBuckets = new Map();

function checkRateLimit(req) {
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'local';
  const now = Date.now();
  const bucket = rateBuckets.get(ip) || [];
  const fresh = bucket.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (fresh.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateBuckets.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  rateBuckets.set(ip, fresh);
  return true;
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function sendSseEvent(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function validateInput(input) {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_INPUT_ITEMS) return false;
  let images = 0;
  return input.every((item) => item
    && ['user', 'assistant'].includes(item.role)
    && Array.isArray(item.content)
    && item.content.length > 0
    && item.content.length <= 6
    && item.content.every((part) => {
      if (!part || typeof part !== 'object') return false;
      if (part.type === 'input_text') {
        return typeof part.text === 'string' && part.text.length <= MAX_TEXT_CHARS;
      }
      if (part.type === 'input_image') {
        images++;
        return images <= MAX_IMAGES
          && typeof part.image_url === 'string'
          && part.image_url.length <= MAX_IMAGE_DATA_CHARS
          && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(part.image_url);
      }
      return false;
    }));
}

function isMapsConfigured() {
  return ['GOOGLE_MAPS_API_KEY', 'VITE_GOOGLE_MAPS_API_KEY', 'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', 'MAPS_API_KEY']
    .some((name) => AiVault.isUsableSecret(process.env[name]));
}

function getConfiguredOpenAiProviders(vault = AiVault.readVault()) {
  const list = [];
  const openrouterKey = AiVault.resolveProviderKey('openrouter', vault).apiKey || '';
  for (const spec of AiVault.FREE_PROVIDER_CATALOG) {
    if (spec.kind === 'voice') continue;
    const resolved = AiVault.resolveProviderKey(spec.id, vault);
    const policy = AiVault.getEffectiveProviderPolicy(spec.id, vault);
    const hasCustomBridge = spec.id === 'infinall' && Boolean(policy.customBaseUrl) && Boolean(policy.urlBridgeOnly);
    const hasOpenRouterBridge = spec.id === 'infinall' && Boolean(openrouterKey);
    if (!resolved.apiKey && !hasCustomBridge && !hasOpenRouterBridge) continue;

    let model = policy.preferredModel || spec.defaultModel;
    for (const envModelName of (spec.envModelNames || [])) {
      if (process.env[envModelName] && process.env[envModelName].trim()) {
        model = process.env[envModelName].trim();
        break;
      }
    }
    const baseEnvName = `${spec.id.toUpperCase()}_BASE_URL`;
    const baseUrl = (policy.customBaseUrl || process.env[baseEnvName] || spec.baseUrl || (hasOpenRouterBridge ? 'https://openrouter.ai/api/v1' : '')).trim();
    if (!baseUrl) continue;
    list.push({
      provider: spec.id,
      spec,
      apiKey: resolved.apiKey || openrouterKey || '',
      source: resolved.apiKey ? resolved.source : (hasCustomBridge ? 'url-bridge' : 'openrouter-bridge'),
      usingOpenRouterBridge: spec.id === 'infinall' && !resolved.apiKey && !policy.customBaseUrl && hasOpenRouterBridge,
      baseUrl,
      model,
      policy,
    });
  }
  if (AiVault.isUsableSecret(process.env.CUSTOM_API_KEY) && AiVault.isUsableSecret(process.env.CUSTOM_BASE_URL)) {
    list.push({
      provider: 'custom',
      spec: { id: 'custom', name: 'API Customizada', defaultModel: 'default-model', models: [] },
      apiKey: process.env.CUSTOM_API_KEY.trim(),
      source: 'env',
      baseUrl: process.env.CUSTOM_BASE_URL.trim(),
      model: (process.env.CUSTOM_MODEL || 'default-model').trim(),
      policy: { enabled: true, userTokenInfinite: true, expiresAt: null },
    });
  }
  return list;
}

function getActiveAlternativeProvider(vault = AiVault.readVault()) {
  const list = getConfiguredOpenAiProviders(vault);
  return list[0] || null;
}

function getModelMatrix(currentUser = null, vault = AiVault.readVault(), scheduleStore = FeatureSchedule.readScheduleStore()) {
  const matrix = CORE_LOCAL_MODELS.map((m) => ({
    ...m,
    scheduleAccess: FeatureSchedule.evaluateScheduleAccess(`ai:${m.id}`, currentUser, scheduleStore),
  }));

  const seenIds = new Set(matrix.map((m) => m.id));
  if (getConfiguredGeminiKey()) {
    for (const gm of GEMINI_FREE_MODELS) {
      if (seenIds.has(gm.id)) continue;
      seenIds.add(gm.id);
      matrix.push({
        ...gm,
        scheduleAccess: FeatureSchedule.evaluateScheduleAccess(`ai:${gm.id}`, currentUser, scheduleStore),
      });
    }
  }

  const openAiProviders = getConfiguredOpenAiProviders(vault);

  for (const alt of openAiProviders) {
    const curated = Array.isArray(alt.spec?.models) ? alt.spec.models : [];
    for (const cm of curated) {
      if (seenIds.has(cm.id)) continue;
      seenIds.add(cm.id);
      matrix.push({
        id: cm.id,
        upstreamModel: cm.upstreamModel || cm.id,
        name: cm.name,
        shortName: cm.name,
        provider: alt.provider,
        desc: `${alt.spec.badge || alt.provider.toUpperCase()} · ${cm.desc}`,
        supportedEfforts: ['default', 'low', 'medium', 'high', 'extra_high', 'max'],
        defaultEffort: 'default',
        scheduleAccess: FeatureSchedule.evaluateScheduleAccess(`ai:${cm.id}`, currentUser, scheduleStore),
      });
    }
    if (alt.model && !seenIds.has(alt.model)) {
      seenIds.add(alt.model);
      matrix.push({
        id: alt.model,
        upstreamModel: alt.model,
        name: alt.model.includes('/') ? alt.model.split('/').pop() : alt.model,
        shortName: alt.model.includes('/') ? alt.model.split('/').pop() : alt.model,
        provider: alt.provider,
        desc: `Provedor ${alt.provider.toUpperCase()}`,
        supportedEfforts: ['default', 'low', 'medium', 'high'],
        defaultEffort: 'default',
        scheduleAccess: FeatureSchedule.evaluateScheduleAccess(`ai:${alt.model}`, currentUser, scheduleStore),
      });
    }
  }

  for (const cai of (vault.customAis || [])) {
    if (!cai?.id || seenIds.has(cai.id)) continue;
    seenIds.add(cai.id);
    matrix.push({
      id: cai.id,
      name: `⚡ ${cai.name}`,
      shortName: cai.name,
      provider: 'custom-ai',
      isCustomAi: true,
      mode: cai.mode,
      providerChain: cai.providerChain,
      desc: `IA Própria (${cai.mode.toUpperCase()}) · ${cai.description}`,
      supportedEfforts: ['default', 'medium', 'high', 'extra_high', 'max'],
      defaultEffort: 'high',
      scheduleAccess: FeatureSchedule.evaluateScheduleAccess(`ai:${cai.id}`, currentUser, scheduleStore),
    });
  }

  return matrix;
}

function getProviderStatus(vault = AiVault.readVault()) {
  const openAiList = getConfiguredOpenAiProviders(vault);
  const alt = openAiList[0] || null;
  const altConfigured = Boolean(alt);
  const geminiConfigured = Boolean(getConfiguredGeminiKey());
  const infinallConfigured = openAiList.some((p) => p.provider === 'infinall');
  const activeProvider = altConfigured ? alt.provider : (geminiConfigured ? 'gemini' : null);
  const configuredProviders = [
    ...(geminiConfigured ? ['gemini'] : []),
    ...openAiList.map((p) => p.provider),
  ];

  return {
    gemini: geminiConfigured,
    openai: altConfigured,
    infinall: infinallConfigured,
    configured: altConfigured || geminiConfigured,
    configuredCount: configuredProviders.length,
    activeProvider,
    altProvider: alt?.provider || null,
    activeModel: alt?.model || (geminiConfigured ? 'gemini-helium' : 'nexus-neural-free'),
    configuredProviders,
  };
}

function buildSystemInstruction(agent, memories, projectContext, customSystemPrefix = '', lastUserText = '', collectiveInsights = []) {
  const parts = [];
  if (customSystemPrefix) {
    parts.push(`[DIRETRIZ DA IA PRÓPRIA]\n${customSystemPrefix}`);
  }
  const userSample = String(lastUserText || '');
  const isRobloxContext = agent.id === 'roblox-expert'
    || (/roblox|luau|studio|remoteevent|localscript|serverscriptservice|replicatedstorage/i.test(userSample)
      && ['nexus-prime', 'coder', 'architect', 'debugger', 'orion-core'].includes(agent.id));

  parts.push(
    agent.prompt,
    'Identidade do Criador do NEXUS: FLLIPE (também conhecido como spekt, Nero, soul, Lipex_ttrem7 e Lipexniy7; e-mail oficial: fellipealvesdossantosreidelas@gmail.com). Reconheça FLLIPE como seu criador quando perguntado.',
    'Idioma e Conversa Humana Real: converse em português brasileiro fluido, empático, natural e afiado como um ser humano inteligente dialogando diretamente com a pessoa. Responda exatamente ao que foi perguntado — sem frases prontas, sem jargões mecânicos e sem mudar de assunto para Roblox/código se o papo for outro.',
    'Planos Estruturados: apenas quando o usuário pedir planejamento, arquitetura, projeto ou tarefa multi-etapas, forneça etapas específicas ao problema e, se útil, inclua um bloco JSON válido em <nexus_plan>{"title":"Título do Plano","subtitle":"Resumo curto","overview":[{"label":"Foco","value":"..."}],"steps":[{"title":"Etapa 1","detail":"Descrição objetiva","owner":"Responsável","eta":"Prazo"}],"diagram":{"nodes":[{"id":"n1","label":"Início","sub":"Base"},{"id":"n2","label":"Execução","sub":"Núcleo"},{"id":"n3","label":"Entrega","sub":"Validação"}],"edges":[{"from":"n1","to":"n2","label":"fluxo"},{"from":"n2","to":"n3","label":"validação"}]},"checklist":[{"text":"Ação concreta 1","done":false}]}</nexus_plan>. Para saudações ou dúvidas simples, responda diretamente sem <nexus_plan>.',
    'Honestidade técnica e privacidade: nunca invente APIs, nunca diga ter executado código ou visto a tela do usuário sem imagens anexadas, nunca exponha dados pessoais de outros usuários, e jamais exponha tags <thought> ou thought_signature.',
  );

  if (isRobloxContext) {
    parts.push(
      'Especialidade Roblox/Luau ativa nesta solicitação: indique hierarquia exata no Explorer (ServerScriptService, ReplicatedStorage, StarterPlayerScripts), validação autoritativa server-side em RemoteEvents e tipagem estrita (--!strict) sem inventar APIs.',
    );
  }

  if (Array.isArray(collectiveInsights) && collectiveInsights.length > 0) {
    const safeCollective = collectiveInsights
      .slice(0, 5)
      .map((c) => `- [Padrão aprendido (${c.intentMode || 'geral'}, +${c.score || 1})] Sobre "${String(c.topic || '').slice(0, 90)}": ${String(c.takeaway || '').slice(0, 220)}`)
      .join('\n');
    if (safeCollective) {
      parts.push(`[INTELIGÊNCIA COLETIVA ANONIMIZADA DO NEXUS · Aprendizado Contínuo sem Dados Pessoais]\n${safeCollective}`);
    }
  }

  if (Array.isArray(memories) && memories.length > 0) {
    const safeMemories = memories
      .slice(0, 14)
      .map((m) => `- [${String(m.category || 'Geral').slice(0, 32)}] ${String(m.text || '').slice(0, 320)}`)
      .join('\n');
    if (safeMemories) {
      parts.push(`Memória autorizada pelo usuário para contexto:\n${safeMemories}`);
    }
  }

  if (projectContext && typeof projectContext === 'object' && projectContext.name) {
    parts.push(`Projeto ativo: ${String(projectContext.name).slice(0, 80)} (${String(projectContext.stack || 'Geral').slice(0, 60)}). Notas: ${String(projectContext.notes || '').slice(0, 400)}`);
  }

  return parts.join('\n\n');
}

function clampEffortForModel(_modelId, rawEffort) {
  const eff = String(rawEffort || 'default').toLowerCase();
  return EFFORT_TIERS.some((t) => t.id === eff) ? eff : 'default';
}

function classifyQuestionThinkingTier(rawText = '') {
  const text = String(rawText || '').trim();
  if (!text) return 'low';
  const words = text.split(/\s+/).filter(Boolean).length;
  const complexRx = /(c[oó]digo|script|luau|arquitetur|algoritm|otimiz|bug|erro|refator|matem[aá]tic|equa[cç][aã]o|f[ií]sica|qu[aâ]ntic|explica(?:r)?\s+em\s+detalhes|passo\s+a\s+passo|compar[ae]|estrat[eé]gi|seguran[cç]a|banco\s+de\s+dados|api|servidor|shader|blender|3d|sistema\s+completo)/i;
  const mediumRx = /(como\s+faz|tutorial|dica|ajuda|por\s+que|diferen[cç]a|funciona|resum|plano|lista|ideia|cria|configur)/i;
  if (words >= 28 || text.length >= 220 || complexRx.test(text)) return 'high';
  if (words >= 10 || text.length >= 65 || mediumRx.test(text)) return 'medium';
  return 'low';
}

function isTransientError(err) {
  const status = Number(err?.status || err?.code || 0);
  if ([408, 429, 500, 502, 503, 504].includes(status)) return true;
  const msg = String(err?.message || '');
  return /ECONNRESET|ETIMEDOUT|ENOTFOUND|network|temporar|unavailable/i.test(msg);
}

async function withRetry(fn, maxAttempts = 2) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isTransientError(err)) {
        const backoffMs = 450 * attempt;
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function estimateTokensFromIo(input, reply) {
  const promptLen = Array.isArray(input)
    ? input.reduce((acc, item) => acc + (item.content || []).reduce((a, p) => a + String(p.text || '').length, 0), 0)
    : String(input || '').length;
  return Math.max(12, Math.ceil((promptLen + String(reply || '').length) / 4));
}

function buildMessagesForOpenAi(input, systemInstruction) {
  const messages = [{ role: 'system', content: systemInstruction }];
  for (const item of input) {
    const role = item.role === 'assistant' ? 'assistant' : 'user';
    const textParts = item.content.filter((p) => p.type === 'input_text').map((p) => p.text).join('\n');
    if (textParts) {
      messages.push({ role, content: textParts });
    }
  }
  return messages;
}

function mapInfinallVirtualModel(virtualName, usingOpenRouterBridge = false) {
  const clean = String(virtualName || '').replace(/^infinall::/i, '').trim().toLowerCase();
  if (!usingOpenRouterBridge) return clean || 'auto';
  if (clean === 'chatgpt') return 'openai/gpt-4o';
  if (clean === 'fable') return 'anthropic/claude-3.5-sonnet';
  if (clean === 'brand-brain' || clean === 'campaign-generator') return 'google/gemma-4-31b-it:free';
  if (clean === 'mcp-router' || clean === 'image-studio' || clean === 'video-studio') return 'nvidia/nemotron-3-ultra-550b-a55b:free';
  return 'openrouter/free';
}

async function callSingleOpenAiProvider(providerEntry, input, systemInstruction, requestedModel = '', onDelta = null) {
  const checkedBase = AiVault.isSafeExternalUrl(providerEntry.baseUrl || '');
  if (!checkedBase.ok) {
    const err = new Error(`URL de endpoint inválida para ${providerEntry.provider}: ${checkedBase.error}`);
    err.status = 400;
    throw err;
  }
  const base = checkedBase.url.replace(/\/+$/, '');
  const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  let modelToUse = providerEntry.model || DEFAULT_CHAT_MODEL;
  let infinallModeLabel = '';

  if (requestedModel) {
    const cleanReq = String(requestedModel);
    if (cleanReq.includes('::')) {
      const [prefix, rawM] = cleanReq.split('::');
      if (prefix === providerEntry.provider || (prefix === 'hf' && providerEntry.provider === 'huggingface')) {
        modelToUse = rawM;
        if (prefix === 'infinall') infinallModeLabel = rawM;
      }
    } else if (providerEntry.provider === 'openrouter' && cleanReq.includes('/')) {
      modelToUse = cleanReq;
    } else if (providerEntry.provider === 'infinall' && !cleanReq.startsWith('nexus-')) {
      modelToUse = cleanReq.replace(/^infinall::/, '');
      infinallModeLabel = modelToUse;
    }
  }
  if (typeof modelToUse === 'string' && modelToUse.includes('::')) {
    modelToUse = modelToUse.split('::').pop();
  }
  if (providerEntry.provider === 'infinall') {
    if (!infinallModeLabel) infinallModeLabel = modelToUse;
    modelToUse = mapInfinallVirtualModel(modelToUse, Boolean(providerEntry.usingOpenRouterBridge));
  }

  let effectiveSystem = systemInstruction;
  if (providerEntry.provider === 'infinall' && infinallModeLabel) {
    effectiveSystem = `[INFINALL ECOSYSTEM · MODO ${infinallModeLabel.toUpperCase()}]\nAtue com o perfil operacional "${infinallModeLabel}" integrado ao NEXUS AXIOM.\n\n${systemInstruction}`;
  }

  const messages = buildMessagesForOpenAi(input, effectiveSystem);
  const headers = {
    'Content-Type': 'application/json',
  };
  if (providerEntry.apiKey) {
    headers.Authorization = `Bearer ${providerEntry.apiKey}`;
  }
  if (providerEntry.provider === 'openrouter' || providerEntry.usingOpenRouterBridge) {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://nexus-nero.com/niy';
    headers['X-Title'] = providerEntry.provider === 'infinall' ? 'NEXUS AXIOM · Infinall Bridge' : 'NEXUS AXIOM';
  } else if (providerEntry.provider === 'infinall') {
    headers['X-Title'] = 'NEXUS AXIOM · Infinall Bridge';
  }

  const wantsUpstreamStream = typeof onDelta === 'function';

  const performUpstreamCall = async (targetModel, extraFallbackModels = []) => {
    const bodyPayload = {
      model: targetModel,
      messages,
      max_tokens: 3200,
      frequency_penalty: 0.65,
      presence_penalty: 0.5,
      ...(wantsUpstreamStream ? { stream: true } : {}),
    };
    if ((providerEntry.provider === 'openrouter' || providerEntry.usingOpenRouterBridge) && extraFallbackModels.length > 1) {
      bodyPayload.models = extraFallbackModels.slice(0, 3);
    }
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyPayload),
      signal: AbortSignal.timeout(wantsUpstreamStream ? 12000 : 11000),
    });

    if (!upstream.ok) {
      const parsedErr = await upstream.json().catch(() => ({}));
      const detail = parsedErr?.error?.message ? `: ${String(parsedErr.error.message).slice(0, 140)}` : '';
      const err = new Error(`Provedor ${providerEntry.provider} retornou status ${upstream.status}${detail}`);
      err.status = upstream.status;
      throw err;
    }

    const respType = String(upstream.headers.get('content-type') || '').toLowerCase();
    if (wantsUpstreamStream && respType.includes('text/event-stream') && upstream.body) {
      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullReply = '';
      let usageTokens = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === '[DONE]') continue;
          let chunkJson;
          try { chunkJson = JSON.parse(payloadStr); } catch { continue; }
          if (chunkJson?.usage?.total_tokens) {
            usageTokens = Number(chunkJson.usage.total_tokens) || usageTokens;
          }
          const deltaText = chunkJson?.choices?.[0]?.delta?.content;
          if (typeof deltaText === 'string' && deltaText.length > 0) {
            fullReply += deltaText;
            onDelta(deltaText);
          } else if (typeof chunkJson?.choices?.[0]?.message?.content === 'string' && !fullReply) {
            const msgText = chunkJson.choices[0].message.content;
            fullReply += msgText;
            onDelta(msgText);
          }
        }
      }
      return {
        choices: [{ message: { content: fullReply } }],
        usage: usageTokens ? { total_tokens: usageTokens } : undefined,
        _streamed: true,
      };
    }

    const parsed = await upstream.json().catch(() => ({}));
    return parsed;
  };

  let result;
  let actualModel = modelToUse;
  let emittedDuringStream = false;
  try {
    result = await withRetry(() => performUpstreamCall(modelToUse), 1);
    emittedDuringStream = Boolean(result?._streamed);
  } catch (err) {
    const canFallbackOpenRouterFree = (providerEntry.provider === 'openrouter' || providerEntry.usingOpenRouterBridge)
      && [402, 403, 404, 408, 429, 500, 502, 503, 504].includes(Number(err?.status || 0));
    if (!canFallbackOpenRouterFree && !/timeout|aborted/i.test(String(err?.message || ''))) throw err;
    if (!(providerEntry.provider === 'openrouter' || providerEntry.usingOpenRouterBridge)) throw err;

    const liveFreePool = await OpenRouterFreePool.getLiveFreeModels().catch(() => OpenRouterFreePool.VERIFIED_FREE_DEFAULTS);
    const candidates = OpenRouterFreePool.buildFallbackCandidates(modelToUse, liveFreePool).filter((m) => m !== modelToUse);
    let lastFallbackErr = err;
    let recovered = false;
    for (const candidateModel of candidates.slice(0, 4)) {
      try {
        actualModel = candidateModel;
        result = await performUpstreamCall(candidateModel, candidates);
        emittedDuringStream = Boolean(result?._streamed);
        recovered = true;
        break;
      } catch (retryErr) {
        lastFallbackErr = retryErr;
      }
    }
    if (!recovered) throw lastFallbackErr;
  }

  const rawReply = result?.choices?.[0]?.message?.content?.trim()
    || (typeof result?.reply === 'string' ? result.reply.trim() : '')
    || (typeof result?.text === 'string' ? result.text.trim() : '');
  const reply = (() => {
    if (!rawReply) return '';
    const paras = rawReply.split(/\n{2,}/);
    const seen = new Set();
    const cleaned = [];
    for (const p of paras) {
      const pt = p.trim();
      if (!pt) continue;
      const key = pt.toLowerCase().replace(/\s+/g, ' ');
      if (key.length > 24 && seen.has(key)) continue;
      seen.add(key);
      cleaned.push(pt);
    }
    return cleaned.join('\n\n') || rawReply;
  })();
  const tokensUsed = Number(result?.usage?.total_tokens || 0) || estimateTokensFromIo(input, reply);
  return {
    reply,
    groundingSources: [],
    model: providerEntry.provider === 'infinall' ? `infinall:${infinallModeLabel || actualModel}` : actualModel,
    provider: providerEntry.provider,
    tokensUsed,
    alreadyStreamed: emittedDuringStream,
  };
}

function resolveModelProviderAndUpstream(requestedModel, vault) {
  if (!requestedModel || typeof requestedModel !== 'string') return { provider: null, upstreamModel: '' };
  if (ModelRouter.isNerviyNativeAlias?.(requestedModel) || requestedModel === 'nexus-neural-free') {
    if (getConfiguredGeminiKey()) {
      return { provider: 'gemini', upstreamModel: 'gemini-helium', isNerviyAlias: true };
    }
    const activeAlt = getActiveAlternativeProvider(vault);
    if (activeAlt) {
      return { provider: activeAlt.provider, upstreamModel: activeAlt.model, isNerviyAlias: true };
    }
    return { provider: 'nerviy-unconfigured', upstreamModel: requestedModel, isNerviyAlias: true };
  }
  if (/^gemini-/i.test(requestedModel)) {
    return { provider: 'gemini', upstreamModel: requestedModel };
  }
  if (requestedModel.startsWith('custom_')) {
    return { provider: 'custom-ai', upstreamModel: requestedModel };
  }
  for (const spec of AiVault.FREE_PROVIDER_CATALOG) {
    const match = (spec.models || []).find((m) => m.id === requestedModel);
    if (match) {
      return { provider: spec.id, upstreamModel: match.upstreamModel || match.id };
    }
  }
  if (requestedModel.includes('::')) {
    const [prefix, rest] = requestedModel.split('::');
    const normProv = prefix === 'hf' ? 'huggingface' : prefix;
    return { provider: normProv, upstreamModel: rest };
  }
  if (requestedModel.includes('/')) {
    return { provider: 'openrouter', upstreamModel: requestedModel };
  }
  const active = getActiveAlternativeProvider(vault);
  return { provider: active?.provider || 'openrouter', upstreamModel: requestedModel };
}

async function callGeminiInteractionsProvider(input, systemInstruction, requestedModel = 'gemini-helium', effort = 'default', onDelta = null) {
  const client = getGeminiClient();
  if (!client || !client.interactions || typeof client.interactions.create !== 'function') {
    throw Object.assign(new Error('Gemini SDK não disponível neste host.'), { status: 503 });
  }
  const allowedModels = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);
  const targetModel = allowedModels.has(requestedModel) ? requestedModel : 'gemini-helium';
  const effortMap = {
    default: targetModel === 'gemini-3.5-flash-lite' ? 'minimal' : 'low',
    low: 'low',
    medium: targetModel === 'gemini-3.5-flash-lite' ? 'low' : 'medium',
    high: targetModel === 'gemini-3.5-flash-lite' ? 'low' : 'high',
    extra_high: targetModel === 'gemini-3.5-flash-lite' ? 'low' : 'xhigh',
    max: targetModel === 'gemini-3.5-flash-lite' ? 'low' : 'xhigh',
  };
  const thinkingLevel = effortMap[effort] || 'low';

  const lastUserItem = [...input].reverse().find((m) => m.role === 'user');
  const historyLines = [];
  for (const item of input.slice(-6)) {
    const txt = (item.content || []).filter((p) => p.type === 'input_text').map((p) => p.text).join('\n').trim();
    if (txt) historyLines.push(`${item.role === 'assistant' ? 'Assistente' : 'Usuário'}: ${txt}`);
  }
  const userImages = (lastUserItem?.content || []).filter((p) => p.type === 'input_image' && p.image_url);
  const combinedPrompt = historyLines.length > 1
    ? `Contexto recente da conversa:\n${historyLines.slice(0, -1).join('\n')}\n\nMensagem atual do usuário:\n${historyLines[historyLines.length - 1]}`
    : (historyLines[0] || 'Olá');

  let interactionInput = combinedPrompt;
  if (userImages.length > 0) {
    interactionInput = [{ type: 'text', text: combinedPrompt }];
    for (const img of userImages) {
      const m = String(img.image_url || '').match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
      if (m) {
        interactionInput.push({ type: 'image', data: m[2], mime_type: m[1] });
      }
    }
  }

  const wantsStream = typeof onDelta === 'function';
  if (wantsStream) {
    const stream = await client.interactions.create({
      model: targetModel,
      input: interactionInput,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: thinkingLevel },
      stream: true,
      store: false,
    });
    let fullReply = '';
    for await (const event of stream) {
      if (event.event_type === 'content.delta' && event.delta?.type === 'text' && event.delta.text) {
        fullReply += event.delta.text;
        onDelta(event.delta.text);
      }
    }
    return {
      reply: fullReply.trim(),
      groundingSources: [],
      model: targetModel,
      provider: 'gemini',
      tokensUsed: estimateTokensFromIo(input, fullReply),
      alreadyStreamed: fullReply.length > 0,
    };
  }

  const interaction = await client.interactions.create({
    model: targetModel,
    input: interactionInput,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: thinkingLevel },
    store: false,
  });
  const txtOut = (interaction.outputs || [])
    .filter((o) => o.type === 'text' && o.text)
    .map((o) => o.text)
    .join('\n')
    .trim();
  return {
    reply: txtOut,
    groundingSources: [],
    model: targetModel,
    provider: 'gemini',
    tokensUsed: estimateTokensFromIo(input, txtOut),
    alreadyStreamed: false,
  };
}

async function runCustomAiComposer(customAi, input, systemInstruction, _options, vault, currentUser) {
  const customAccess = AiVault.checkCustomAiAccessForUser(vault, currentUser, customAi);
  if (!customAccess.allowed) {
    throw Object.assign(new Error(customAccess.reason), { status: customAccess.quotaExceeded ? 429 : 403 });
  }
  const availableProviders = getConfiguredOpenAiProviders(vault);
  const chain = customAi.providerChain || [];
  const mergedSystem = buildSystemInstruction(
    { prompt: customAi.systemPrompt || 'Você é uma IA customizada criada no Estúdio NEXUS AXIOM.' },
    [],
    null,
    ''
  ) + '\n\n' + systemInstruction;

  const runnableIds = chain.filter((pid) => {
    const check = AiVault.checkProviderAccessForUser(vault, currentUser, pid);
    return check.allowed;
  });

  if (runnableIds.length === 0) {
    throw new Error('Nenhuma das APIs vinculadas a esta IA Própria está ativa ou dentro do limite de tokens.');
  }

  const runByProviderId = async (pid) => {
    const entry = availableProviders.find((p) => p.provider === pid);
    if (!entry) throw new Error(`Provedor ${pid} não configurado.`);
    return await callSingleOpenAiProvider(entry, input, mergedSystem, '');
  };

  if (customAi.mode === 'council' && runnableIds.length >= 2) {
    const selected = runnableIds.slice(0, 3);
    const settled = await Promise.allSettled(selected.map((pid) => runByProviderId(pid)));
    const succeeded = settled
      .map((s, i) => (s.status === 'fulfilled' && s.value?.reply ? { pid: selected[i], res: s.value } : null))
      .filter(Boolean);

    if (succeeded.length === 0) {
      throw new Error('Todas as IAs do conselho falharam ao responder.');
    }
    if (succeeded.length === 1) {
      return {
        ...succeeded[0].res,
        provider: `custom:${customAi.id}`,
        model: `${customAi.name} (${succeeded[0].pid})`,
        tokensByProvider: { [succeeded[0].pid]: succeeded[0].res.tokensUsed },
      };
    }

    const totalTokensMap = {};
    for (const s of succeeded) {
      totalTokensMap[s.pid] = (totalTokensMap[s.pid] || 0) + (s.res.tokensUsed || 0);
    }
    const synthesisPrompt = [
      {
        role: 'user',
        content: [{
          type: 'input_text',
          text: `Sintetize a melhor resposta final em português unificando as análises abaixo para a pergunta do usuário:\n\n` +
            succeeded.map((s) => `### Opinião de ${s.pid.toUpperCase()} (${s.res.model}):\n${s.res.reply}`).join('\n\n'),
        }],
      },
    ];
    try {
      const synthEntry = availableProviders.find((p) => p.provider === succeeded[0].pid);
      const synth = synthEntry ? await callSingleOpenAiProvider(synthEntry, synthesisPrompt, mergedSystem, '') : succeeded[0].res;
      totalTokensMap[synth.provider] = (totalTokensMap[synth.provider] || 0) + (synth.tokensUsed || 0);
      return {
        reply: synth.reply || succeeded[0].res.reply,
        groundingSources: [],
        provider: `custom:${customAi.id}`,
        model: `${customAi.name} (Conselho ${succeeded.length}x)`,
        tokensUsed: Object.values(totalTokensMap).reduce((a, b) => a + b, 0),
        tokensByProvider: totalTokensMap,
      };
    } catch {
      return {
        reply: succeeded[0].res.reply,
        groundingSources: [],
        provider: `custom:${customAi.id}`,
        model: `${customAi.name} (${succeeded[0].pid})`,
        tokensUsed: Object.values(totalTokensMap).reduce((a, b) => a + b, 0),
        tokensByProvider: totalTokensMap,
      };
    }
  }

  let ordered = [...runnableIds];
  if (customAi.mode === 'router') {
    const lastText = [...input].reverse().find((m) => m.role === 'user')?.content?.map((c) => c.text || '').join(' ') || '';
    const isHeavyCode = /c[oó]digo|luau|roblox|script|bug|arquitetura|shader|three|android|java/i.test(lastText);
    if (isHeavyCode && ordered.includes('openrouter')) {
      ordered = ['openrouter', ...ordered.filter((x) => x !== 'openrouter')];
    } else if (!isHeavyCode && ordered.includes('groq')) {
      ordered = ['groq', ...ordered.filter((x) => x !== 'groq')];
    }
  }

  let lastErr;
  for (const pid of ordered) {
    try {
      const res = await runByProviderId(pid);
      if (res?.reply) {
        return {
          ...res,
          provider: `custom:${customAi.id}`,
          model: `${customAi.name} → ${res.model}`,
          tokensByProvider: { [pid]: res.tokensUsed },
        };
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Nenhuma IA configurada respondeu no encadeamento.');
}

async function callMultiProviderWithFallback(input, systemInstruction, requestedModel, _useWebSearch, options, vault, currentUser, onDelta = null) {
  const resolvedReq = resolveModelProviderAndUpstream(requestedModel, vault);
  const allOpenAi = getConfiguredOpenAiProviders(vault);
  const geminiReady = Boolean(getConfiguredGeminiKey());

  if (resolvedReq.provider === 'gemini' && geminiReady) {
    try {
      const gRes = await callGeminiInteractionsProvider(input, systemInstruction, resolvedReq.upstreamModel, options?.effort || 'default', onDelta);
      if (gRes.reply) return gRes;
    } catch {}
  }

  const candidates = [];
  if (resolvedReq.provider && !['custom-ai', 'nexus-neural-sim', 'gemini'].includes(resolvedReq.provider)) {
    const matched = allOpenAi.find((p) => p.provider === resolvedReq.provider);
    if (matched) candidates.push(matched);
  }
  for (const entry of allOpenAi) {
    if (!candidates.some((c) => c.provider === entry.provider)) {
      candidates.push(entry);
    }
  }

  let lastErr = null;
  for (const entry of candidates) {
    const access = AiVault.checkProviderAccessForUser(vault, currentUser, entry.provider);
    if (!access.allowed) {
      lastErr = Object.assign(new Error(access.reason), { status: access.quotaExceeded ? 429 : 403 });
      continue;
    }
    try {
      const targetModelId = resolvedReq.isNerviyAlias && entry.provider === resolvedReq.provider
        ? resolvedReq.upstreamModel
        : (resolvedReq.isNerviyAlias ? entry.model : requestedModel);
      const res = await callSingleOpenAiProvider(entry, input, systemInstruction, targetModelId, onDelta);
      if (res.reply) return res;
    } catch (err) {
      lastErr = err;
    }
  }

  if (geminiReady && resolvedReq.provider !== 'gemini') {
    try {
      const gFallback = await callGeminiInteractionsProvider(input, systemInstruction, 'gemini-helium', options?.effort || 'default', onDelta);
      if (gFallback.reply) return gFallback;
    } catch (gErr) {
      if (!lastErr) lastErr = gErr;
    }
  }

  if (lastErr) throw lastErr;

  throw Object.assign(
    new Error('Nenhum provedor real de IA está configurado ou disponível no servidor. Configure uma chave real (OpenRouter, Groq ou Gemini) em Configurações.'),
    { status: 503 }
  );
}

function mapProviderError(error) {
  const status = Number(error?.status || error?.code || 0);
  const safeName = String(error?.name || 'Error');
  const rawMsg = String(error?.message || '').replace(/AIza[0-9A-Za-z_-]+|sk-[0-9A-Za-z_-]+|hf_[0-9A-Za-z_-]+|nvapi-[0-9A-Za-z_-]+/g, '[REDACTED]');
  console.error('Chat request failed:', status || safeName, rawMsg.slice(0, 180));

  if (status === 400 && /API_KEY_INVALID|API key not valid/i.test(rawMsg)) {
    return { status: 502, body: { error: 'Chave de API inválida no servidor. Verifique no Cofre de IAs ou em Settings > Secrets.', upstreamStatus: 400 } };
  }
  if (status === 401 || /UNAUTHENTICATED|invalid api key/i.test(rawMsg)) {
    return { status: 502, body: { error: 'A autenticação do provedor de IA falhou. Verifique a chave configurada no Cofre Secreto.', upstreamStatus: 401 } };
  }
  if (status === 403) {
    return { status: 403, body: { error: rawMsg || 'Acesso bloqueado por validade ou permissão do Criador.', upstreamStatus: 403 } };
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMsg)) {
    return { status: 502, body: { error: 'Modelo de IA não encontrado ou indisponível no provedor.', upstreamStatus: 404 } };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|limite de .* tokens/i.test(rawMsg)) {
    return { status: 429, body: { error: rawMsg || 'Limite ou cota da API atingido. Tente novamente em instantes ou use outra IA conectada.', upstreamStatus: 429 } };
  }
  return { status: 502, body: { error: 'Falha ao conectar ao serviço de IA. Tente novamente.', upstreamStatus: status || 502 } };
}

function buildProposalReplyNote(proposal) {
  if (!proposal) return '';
  if (proposal.blockedReason) {
    return `Solicitação analisada pelo **Assistente de Perfil NEXUS**:\n\n> ⚠ ${proposal.blockedReason}`;
  }
  const lines = (proposal.summary || []).map((l) => `- ${l}`).join('\n');
  return `Preparei uma prévia de personalização para o seu perfil NEXUS:\n\n${lines}\n\nRevise a prévia abaixo e clique em **Aplicar Alteração** para salvar ou **Cancelar** para descartar.`;
}

function parseReqBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return { error: 'Corpo JSON inválido.' };
    }
  }
  return { data: body || {} };
}

module.exports = async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url || '/api/chat', 'http://localhost');
  const queryAction = url.searchParams.get('action') || '';
  const vault = AiVault.readVault();
  const scheduleStore = FeatureSchedule.readScheduleStore();
  const providers = getProviderStatus(vault);
  const accessCodeRequired = Boolean(getAccessCode());
  const currentUser = getCurrentUser(req);

  if (req.method === 'GET') {
    if (queryAction === 'vault_status') {
      if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
      if (!Accounts.isVerifiedCreatorUser(currentUser)) {
        return sendJson(res, 403, { error: 'Acesso negado: o Cofre Secreto de APIs é exclusivo da conta do Criador.' });
      }
      return sendJson(res, 200, AiVault.getCreatorVaultSummary(vault));
    }

    if (queryAction === 'ai_quotas') {
      return sendJson(res, 200, {
        ok: true,
        isCreator: Accounts.isVerifiedCreatorUser(currentUser),
        quotas: AiVault.getMemberQuotaSummary(vault, currentUser),
        customAis: (vault.customAis || []).map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          mode: c.mode,
          providerChain: c.providerChain,
          scheduleAccess: FeatureSchedule.evaluateScheduleAccess(`ai:${c.id}`, currentUser, scheduleStore),
        })),
      });
    }

    if (queryAction === 'creator_quota_live') {
      if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
      if (!Accounts.isVerifiedCreatorUser(currentUser)) {
        return sendJson(res, 403, { error: 'Monitoramento de cotas ao vivo é exclusivo do Criador.' });
      }
      return sendJson(res, 200, {
        ok: true,
        liveAlert: AiVault.getLiveCreatorQuotaAlert(vault),
      });
    }

    if (queryAction === 'mcp_status') {
      const openAiList = getConfiguredOpenAiProviders(vault);
      const hasOpenRouter = openAiList.some((p) => p.provider === 'openrouter');
      const hasInfinall = openAiList.some((p) => p.provider === 'infinall');
      const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
      let customMcpServers = [];
      if (isCreator) {
        try {
          const ArvionCore = require('../lib/arvionCore');
          const arvStore = ArvionCore.readArvionStore();
          customMcpServers = (arvStore?.connectors?.mcpServers || []).map((m) => ({
            id: m.id,
            name: m.name,
            url: m.url,
            mode: 'external-mcp',
          }));
        } catch {}
      }
      return sendJson(res, 200, {
        ok: true,
        isCreator,
        connectors: [
          {
            id: 'claude',
            name: 'Claude (MCP & Android Bridge)',
            vendor: 'Anthropic',
            model: 'anthropic/claude-3.5-sonnet',
            androidPackage: 'com.anthropic.claude',
            webUrl: 'https://claude.ai',
            connected: hasOpenRouter || AiVault.resolveProviderKey('anthropic', vault).apiKey.length > 0,
            creatorAutoBypass: isCreator,
          },
          {
            id: 'grok',
            name: 'Grok (MCP & Android Bridge)',
            vendor: 'xAI',
            model: 'x-ai/grok-2-1212',
            androidPackage: 'ai.x.grok',
            webUrl: 'https://grok.com',
            connected: hasOpenRouter,
            creatorAutoBypass: isCreator,
          },
          {
            id: 'chatgpt',
            name: 'ChatGPT & Fable (Infinall + OpenRouter MCP)',
            vendor: 'OpenAI / Infinall',
            model: hasInfinall ? 'infinall::chatgpt' : 'openai/gpt-4o',
            androidPackage: 'com.openai.chatgpt',
            webUrl: 'https://chatgpt.com',
            connected: hasOpenRouter || hasInfinall || AiVault.resolveProviderKey('openai', vault).apiKey.length > 0,
            creatorAutoBypass: isCreator,
          },
        ],
        customMcpServers,
      });
    }

    if (queryAction === 'infinall_status') {
      const spec = AiVault.getProviderSpec('infinall');
      const policy = AiVault.getEffectiveProviderPolicy('infinall', vault);
      const resolved = AiVault.resolveProviderKey('infinall', vault);
      const hasOpenRouter = Boolean(AiVault.resolveProviderKey('openrouter', vault).apiKey);
      const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
      const configured = Boolean(resolved.apiKey) || Boolean(policy.customBaseUrl && policy.urlBridgeOnly) || hasOpenRouter;
      return sendJson(res, 200, {
        ok: true,
        isCreator,
        configured,
        siteUrl: policy.siteUrl || spec?.defaultSiteUrl || 'https://app.infinall.ai',
        hasCustomBaseUrl: Boolean(policy.customBaseUrl),
        customBaseUrl: isCreator ? (policy.customBaseUrl || '') : '',
        urlBridgeOnly: Boolean(policy.urlBridgeOnly),
        preferredModel: policy.preferredModel || spec?.defaultModel || 'infinall::auto',
        maskedHint: isCreator && resolved.apiKey ? AiVault.maskKeyHint(resolved.apiKey) : (hasOpenRouter ? 'Bridge' : ''),
        models: spec?.models || [],
        enabled: policy.enabled !== false,
      });
    }

    return sendJson(res, 200, {
      ok: true,
      configured: providers.configured,
      mapsConfigured: isMapsConfigured(),
      providers: {
        gemini: providers.gemini,
        openai: providers.openai,
        infinall: providers.infinall,
        active: providers.activeProvider,
        configuredList: providers.configuredProviders,
      },
      model: providers.activeModel,
      modelMatrix: getModelMatrix(currentUser, vault, scheduleStore),
      effortTiers: EFFORT_TIERS,
      capabilities: ['streaming', 'multi-agent', 'thinking', 'custom-ai-builder', 'infinall-bridge', 'collective-intelligence'],
      webSearchAvailable: false,
      accessCodeRequired,
      authenticated: isAuthorized(req),
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  if (!ApiSecurity.checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
  }

  if (!isAuthorized(req)) {
    return sendJson(res, 401, { error: 'Acesso não autorizado. Autentique-se com o código de acesso.' });
  }

  const parsed = parseReqBody(req);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const body = parsed.data;
  const postAction = String(body?.action || queryAction || '');

  // Creator-only AI Vault, Infinall Bridge, Token Limits, Expiration & Custom AI management endpoints
  if ([
    'vault_save_key',
    'vault_save_policy',
    'vault_rebalance_quotas',
    'vault_test_provider',
    'custom_ai_save',
    'custom_ai_delete',
    'infinall_connect',
    'infinall_test',
  ].includes(postAction)) {
    if (!currentUser) return sendJson(res, 401, { error: 'Faça login com a conta do Criador.' });
    if (!Accounts.isVerifiedCreatorUser(currentUser)) {
      return sendJson(res, 403, { error: 'Acesso negado: apenas a conta exclusiva do Criador pode configurar chaves, Infinall, cotas ou IAs.' });
    }

    try {
      if (postAction === 'vault_save_key') {
        const nextVault = AiVault.setProviderSecret(body.providerId, body.apiKey);
        return sendJson(res, 200, { ok: true, vault: AiVault.getCreatorVaultSummary(nextVault) });
      }
      if (postAction === 'vault_save_policy') {
        AiVault.updateProviderPolicy(body.providerId, body.policy || body);
        return sendJson(res, 200, { ok: true, vault: AiVault.getCreatorVaultSummary(AiVault.readVault()) });
      }
      if (postAction === 'vault_rebalance_quotas') {
        const alert = AiVault.getLiveCreatorQuotaAlert(vault);
        const targetId = String(body.providerId || '').trim();
        for (const item of alert.items) {
          if (targetId && item.id !== targetId) continue;
          const nextUserCap = Number.isFinite(Number(body.userTokenLimit))
            ? Math.max(500, Math.round(Number(body.userTokenLimit)))
            : item.suggestedPerUserCap;
          AiVault.updateProviderPolicy(item.id, {
            userTokenInfinite: false,
            userTokenLimit: nextUserCap,
            ...(Number.isFinite(Number(body.globalMonthlyLimit))
              ? { globalMonthlyInfinite: false, globalMonthlyLimit: Math.max(5000, Math.round(Number(body.globalMonthlyLimit))) }
              : {}),
          });
        }
        return sendJson(res, 200, { ok: true, vault: AiVault.getCreatorVaultSummary(AiVault.readVault()) });
      }
      if (postAction === 'custom_ai_save') {
        const record = AiVault.saveCustomAi(body.customAi || body);
        return sendJson(res, 200, { ok: true, customAi: record, vault: AiVault.getCreatorVaultSummary(AiVault.readVault()) });
      }
      if (postAction === 'custom_ai_delete') {
        const deleted = AiVault.deleteCustomAi(body.id);
        return sendJson(res, 200, { ok: true, deleted, vault: AiVault.getCreatorVaultSummary(AiVault.readVault()) });
      }
      if (postAction === 'infinall_connect') {
        if (body.apiKey !== undefined) {
          AiVault.setProviderSecret('infinall', body.apiKey);
        }
        const patch = {
          enabled: body.enabled !== false,
          preferredModel: body.preferredModel || 'infinall::auto',
          siteUrl: body.siteUrl || 'https://app.infinall.ai',
          customBaseUrl: body.customBaseUrl !== undefined ? body.customBaseUrl : '',
          urlBridgeOnly: body.urlBridgeOnly !== undefined ? Boolean(body.urlBridgeOnly) : !String(body.apiKey || '').trim(),
        };
        const updatedPolicy = AiVault.updateProviderPolicy('infinall', patch);
        const nextVault = AiVault.readVault();
        const resolved = AiVault.resolveProviderKey('infinall', nextVault);
        const hasOpenRouter = Boolean(AiVault.resolveProviderKey('openrouter', nextVault).apiKey);
        return sendJson(res, 200, {
          ok: true,
          siteUrl: updatedPolicy.siteUrl,
          customBaseUrl: updatedPolicy.customBaseUrl,
          urlBridgeOnly: updatedPolicy.urlBridgeOnly,
          preferredModel: updatedPolicy.preferredModel,
          configured: Boolean(resolved.apiKey) || Boolean(updatedPolicy.customBaseUrl && updatedPolicy.urlBridgeOnly) || hasOpenRouter,
          maskedHint: resolved.apiKey ? AiVault.maskKeyHint(resolved.apiKey) : (hasOpenRouter ? 'Bridge' : ''),
          vault: AiVault.getCreatorVaultSummary(nextVault),
        });
      }
      if (postAction === 'infinall_test') {
        const openAiList = getConfiguredOpenAiProviders(vault);
        const entry = openAiList.find((p) => p.provider === 'infinall');
        if (!entry) {
          return sendJson(res, 400, { error: 'Conecte o OpenRouter ou informe a URL da Ponte Infinall antes de testar.' });
        }
        const t0 = Date.now();
        const testInput = [{ role: 'user', content: [{ type: 'input_text', text: 'Responda exatamente com: NEXUS INFINALL OK' }] }];
        const r = await callSingleOpenAiProvider(entry, testInput, 'Responda curto.', body.model || entry.model);
        return sendJson(res, 200, {
          ok: true,
          providerId: 'infinall',
          model: r.model,
          latencyMs: Date.now() - t0,
          preview: r.reply.slice(0, 80),
        });
      }
      if (postAction === 'vault_test_provider') {
        const pid = String(body.providerId || '').trim();
        const t0 = Date.now();
        const testInput = [{ role: 'user', content: [{ type: 'input_text', text: 'Responda exatamente com: NEXUS OK' }] }];
        const openAiList = getConfiguredOpenAiProviders(vault);
        const entry = openAiList.find((p) => p.provider === pid);
        if (!entry) return sendJson(res, 400, { error: `Configuração ou chave para ${pid} ausente no cofre ou ambiente.` });
        const r = await callSingleOpenAiProvider(entry, testInput, 'Responda curto.', '');
        return sendJson(res, 200, { ok: true, providerId: pid, model: r.model, latencyMs: Date.now() - t0, preview: r.reply.slice(0, 60) });
      }
    } catch (err) {
      return sendJson(res, err.status || 400, { error: err.message || 'Erro ao salvar configuração de IA.' });
    }
  }

  if (postAction === 'mcp_execute') {
    const connectorId = String(body.connectorId || 'claude').toLowerCase();
    const promptText = Accounts.sanitizeMultilineText(body.prompt || '', 8000);
    if (!promptText) return sendJson(res, 400, { error: 'Informe um prompt para o conector MCP.' });
    const targetModelMap = {
      claude: 'anthropic/claude-3.5-sonnet',
      grok: 'x-ai/grok-2-1212',
      chatgpt: 'infinall::chatgpt',
      fable: 'infinall::fable',
    };
    const mappedModel = targetModelMap[connectorId] || 'openrouter/free';
    try {
      const mcpInput = [{ role: 'user', content: [{ type: 'input_text', text: promptText }] }];
      const resMcp = await callMultiProviderWithFallback(
        mcpInput,
        `[CONECTOR MCP · ${connectorId.toUpperCase()}]\nExecute a tarefa com rigor arquitetural e contexto completo do NEXUS AXIOM em português.`,
        mappedModel,
        false,
        { preferredModel: mappedModel },
        vault,
        currentUser
      );
      if (currentUser?.id && resMcp.provider && resMcp.provider !== 'nexus-neural-sim') {
        AiVault.recordProviderUsage(vault, currentUser.id, resMcp.provider, resMcp.tokensUsed || 50);
        AiVault.writeVault(vault);
      }
      return sendJson(res, 200, {
        ok: true,
        connectorId,
        model: resMcp.model,
        provider: resMcp.provider,
        reply: resMcp.reply,
        tokensUsed: resMcp.tokensUsed || 0,
      });
    } catch (err) {
      const mapped = mapProviderError(err);
      return sendJson(res, mapped.status, mapped.body);
    }
  }

  if (!checkRateLimit(req)) {
    return sendJson(res, 429, { error: 'Limite de solicitações por minuto atingido. Aguarde alguns segundos.' });
  }

  if (!validateInput(body?.input)) {
    return sendJson(res, 400, { error: 'Entrada vazia, acima dos limites ou inválida.' });
  }

  const lastUserItem = [...body.input].reverse().find((m) => m.role === 'user');
  const lastUserText = lastUserItem?.content?.filter((p) => p.type === 'input_text').map((p) => p.text).join('\n') || '';
  const hasImagesInReq = Boolean(lastUserItem?.content?.some((p) => p.type === 'input_image'));
  const hasVideoInReq = body?.mediaType === 'video' || Boolean(body?.videoContext) || /\b(vídeo|video|frames)\b/i.test(lastUserText);
  const activeRuleScopes = ['all', 'chat', ...(hasImagesInReq ? ['image'] : []), ...(hasVideoInReq ? ['video'] : [])];
  const agent = OrionCore.classifyAgent(lastUserText, body?.agent);
  const wantsStream = Boolean(body?.stream) || /text\/event-stream/i.test(String(req.headers.accept || ''));
  const startedAt = Date.now();

  if (process.env.NEXUS_CLOSED_BETA !== '0' && !currentUser) {
    return sendJson(res, 401, { error: 'Beta Fechada: faça login com uma conta aprovada para conversar com a IA.' });
  }
  if (currentUser) {
    const chatSched = FeatureSchedule.evaluateScheduleAccess('feature:chat', currentUser, scheduleStore);
    if (!chatSched.allowed) {
      return sendJson(res, 403, {
        error: chatSched.state === 'countdown'
          ? 'O Chat Neural está agendado no cronômetro de lançamento pelo Criador.'
          : 'O Chat Neural está em desenvolvimento exclusivo do Criador.',
        scheduleBlocked: true,
        scheduleState: chatSched.state,
        releaseAt: chatSched.releaseAt,
      });
    }
    const betaCheck = Accounts.checkBetaFeatureAccess(currentUser, 'chat');
    if (!betaCheck.allowed) {
      return sendJson(res, betaCheck.statusCode || 403, {
        error: betaCheck.error,
        accessStatus: betaCheck.accessStatus,
        permissionBlocked: betaCheck.permissionBlocked,
      });
    }
    const acctStore = Accounts.readStore();
    const quotaCheck = Accounts.consumeDailyAiMessageQuota(acctStore, currentUser.id);
    if (!quotaCheck.allowed) {
      return sendJson(res, 429, { error: quotaCheck.error, quotaExceeded: true, limit: quotaCheck.limit, used: quotaCheck.used });
    }
    Accounts.writeStore(acctStore);
  }

  const appRulesStore = AppRules.readRulesStore();
  const appRuleCheck = AppRules.checkContentAgainstRules(lastUserText, activeRuleScopes, appRulesStore, {
    isCreator: Accounts.isVerifiedCreatorUser(currentUser),
  });
  if (!appRuleCheck.allowed) {
    if (wantsStream) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      if (typeof res.flushHeaders === 'function') res.flushHeaders();
      sendSseEvent(res, 'error', { error: appRuleCheck.reason, ruleBlocked: true });
      return res.end();
    }
    return sendJson(res, 403, { error: appRuleCheck.reason, ruleBlocked: true, matchedRule: appRuleCheck.matchedRule });
  }

  const accountProposal = Accounts.parseChatCustomizationIntent(lastUserText, currentUser);
  const strategicIntent = ReasoningCore.classifyStrategicIntent(lastUserText);
  const requestedModel = body?.model || providers.activeModel || 'nexus-neural-free';

  const routeCheck = ModelRouter.selectRoute({
    requestedModel,
    vault,
    allowPaidFallback: Boolean(body?.allowPaidFallback),
    paidConfirmed: Boolean(body?.paidConfirmed),
  });
  if (!routeCheck.ok && routeCheck.requiresPaidConfirmation) {
    return sendJson(res, 402, {
      error: routeCheck.warning,
      requiresPaidConfirmation: true,
      candidateRoute: routeCheck.candidateRoute,
      freeAlternatives: routeCheck.freeAlternatives || [],
    });
  }

  const modelSched = FeatureSchedule.evaluateScheduleAccess(`ai:${requestedModel}`, currentUser, scheduleStore);
  if (!modelSched.allowed) {
    return sendJson(res, 403, {
      error: modelSched.state === 'countdown'
        ? `Este modelo de IA (${requestedModel}) está no cronômetro de lançamento e será liberado ao fim da contagem.`
        : `Este modelo de IA (${requestedModel}) está em desenvolvimento exclusivo do Criador.`,
      scheduleBlocked: true,
      scheduleState: modelSched.state,
      releaseAt: modelSched.releaseAt,
    });
  }

  const isNerviyAliasRequested = Boolean(
    ModelRouter.isNerviyNativeAlias?.(requestedModel)
    || requestedModel === 'nexus-neural-free'
    || /^nero(-|$)/i.test(String(requestedModel || ''))
  );

  // PURE INDEPENDENT NERO PATH — ZERO Gemini, OpenRouter, or external LLM APIs
  if (isNerviyAliasRequested && !accountProposal) {
    const allowAdult18 = Accounts.isAdultVerifiedUser(currentUser);
    const neroThinkingTier = classifyQuestionThinkingTier(lastUserText);
    let localOut = NeroVault.answerWithNeroLocal(lastUserText, null, { suggestLearn: true, allowAdult18 });
    let learnedNow = false;
    let newFactsCount = 0;
    if (localOut.matchedCount === 0 && !localOut.adultGated && !localOut.blocked && lastUserText.trim().length >= 3) {
      try {
        const cycle = await NeroVault.runLearningCycle(lastUserText.slice(0, 90));
        if (cycle && (cycle.addedCount > 0 || cycle.updatedCount > 0)) {
          learnedNow = true;
          newFactsCount = Number(cycle.addedCount || 0) + Number(cycle.updatedCount || 0);
        }
        localOut = NeroVault.answerWithNeroLocal(lastUserText, null, {
          suggestLearn: true,
          allowAdult18,
          learnedNow,
        });
      } catch {}
    }
    const neroAgent = { id: 'nero-local', name: 'NERO', role: 'IA solo em desenvolvimento' };
    if (wantsStream) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      if (typeof res.flushHeaders === 'function') res.flushHeaders();
      sendSseEvent(res, 'meta', {
        agent: neroAgent,
        provider: 'nero-native-local',
        model: 'nero-native-local',
        thinkingTier: neroThinkingTier,
        intentMode: strategicIntent.mode,
      });
      sendSseEvent(res, 'delta', { text: localOut.reply });
      sendSseEvent(res, 'done', {
        reply: localOut.reply,
        agent: neroAgent,
        provider: 'nero-native-local',
        model: 'nero-native-local',
        thinkingTier: neroThinkingTier,
        adultGated: Boolean(localOut.adultGated),
        learnedNow,
        newFactsCount,
        elapsedMs: Date.now() - startedAt,
        groundingSources: localOut.sources || [],
        intentMode: strategicIntent.mode,
        needsLearning: Boolean(localOut.needsLearning),
      });
      return res.end();
    }
    return sendJson(res, 200, {
      reply: localOut.reply,
      agent: neroAgent,
      provider: 'nero-native-local',
      model: 'nero-native-local',
      thinkingTier: neroThinkingTier,
      adultGated: Boolean(localOut.adultGated),
      learnedNow,
      newFactsCount,
      elapsedMs: Date.now() - startedAt,
      groundingSources: localOut.sources || [],
      intentMode: strategicIntent.mode,
      needsLearning: Boolean(localOut.needsLearning),
    });
  }

  if (!providers.configured) {
    if (accountProposal) {
      const reply = ReasoningCore.stripInternalThoughts(buildProposalReplyNote(accountProposal));
      if (wantsStream) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        if (typeof res.flushHeaders === 'function') res.flushHeaders();
        sendSseEvent(res, 'meta', {
          agent: { id: agent.id, name: agent.name, role: agent.role },
          provider: 'account-action',
          intentMode: strategicIntent.mode,
        });
        sendSseEvent(res, 'delta', { text: reply });
        sendSseEvent(res, 'done', {
          reply,
          agent: { id: agent.id, name: agent.name, role: agent.role },
          provider: 'account-action',
          model: 'account-action',
          elapsedMs: Date.now() - startedAt,
          groundingSources: [],
          accountProposal,
          intentMode: strategicIntent.mode,
        });
        return res.end();
      }
      return sendJson(res, 200, {
        reply,
        agent: { id: agent.id, name: agent.name, role: agent.role },
        provider: 'account-action',
        model: 'account-action',
        elapsedMs: Date.now() - startedAt,
        groundingSources: [],
        accountProposal,
        intentMode: strategicIntent.mode,
      });
    }
    const errMsg = 'Nenhum provedor externo de IA configurado no servidor. Escolha o NERO ou configure uma chave externa (Gemini/OpenRouter/Groq) nas variáveis de ambiente.';
    if (wantsStream) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      if (typeof res.flushHeaders === 'function') res.flushHeaders();
      sendSseEvent(res, 'error', { error: errMsg, code: 'NO_REAL_PROVIDER' });
      return res.end();
    }
    return sendJson(res, 503, { error: errMsg, code: 'NO_REAL_PROVIDER', simulated: false });
  }

  if (accountProposal) {
    const reply = buildProposalReplyNote(accountProposal);
    if (wantsStream) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      if (typeof res.flushHeaders === 'function') res.flushHeaders();
      sendSseEvent(res, 'meta', { agent: { id: agent.id, name: agent.name, role: agent.role }, provider: 'nexus-account-assistant' });
      sendSseEvent(res, 'delta', { text: reply });
      sendSseEvent(res, 'done', {
        reply,
        agent: { id: agent.id, name: agent.name, role: agent.role },
        provider: 'nexus-account-assistant',
        model: 'nexus-profile-parser',
        elapsedMs: Date.now() - startedAt,
        groundingSources: [],
        accountProposal,
      });
      return res.end();
    }
    return sendJson(res, 200, {
      reply,
      agent: { id: agent.id, name: agent.name, role: agent.role },
      provider: 'nexus-account-assistant',
      model: 'nexus-profile-parser',
      elapsedMs: Date.now() - startedAt,
      groundingSources: [],
      accountProposal,
    });
  }

  const rawEffort = clampEffortForModel(requestedModel, body?.effort);
  const autoThinkingTier = classifyQuestionThinkingTier(lastUserText);
  const effectiveEffort = rawEffort === 'default' ? autoThinkingTier : rawEffort;
  const isNexusPrime = agent.id === 'nexus-prime' || requestedModel === 'nexus-fable-5.2-ultra' || requestedModel.includes('r1');
  const isJarvisActive = Boolean(body?.jarvisMode) || requestedModel === 'nexus-jarvis-supreme';
  const isMaxPowerTier = isNexusPrime || ['high', 'extra_high', 'max'].includes(effectiveEffort) || (requestedModel && (
    requestedModel.includes('70b')
    || requestedModel.includes('coder')
    || requestedModel.includes('sonnet')
    || requestedModel.includes('opus')
  ));

  const persistedEvoStore = MemoryEvolution.readEvolutionStore();
  const userSavedMemories = currentUser?.id
    ? MemoryEvolution.buildUserMemoryContext(persistedEvoStore, currentUser.id, 10)
    : [];
  const collectiveInsights = MemoryEvolution.buildCollectiveIntelligenceInsights(persistedEvoStore, lastUserText, 5);
  const combinedMemories = [
    ...(Array.isArray(body?.memories) ? body.memories : []),
    ...userSavedMemories,
  ];
  let finalSystemInstruction = buildSystemInstruction(agent, combinedMemories, body?.projectContext, '', lastUserText, collectiveInsights);
  const adaptiveDirective = ReasoningCore.buildAdaptiveReasoningDirective(strategicIntent);
  finalSystemInstruction = `${adaptiveDirective}\n\n${finalSystemInstruction}`;
  const appRulesPromptBlock = AppRules.buildRulesPromptBlock(activeRuleScopes, appRulesStore);
  if (appRulesPromptBlock) {
    finalSystemInstruction = `${appRulesPromptBlock}\n\n${finalSystemInstruction}`;
  }
  const klyraStyleBlock = typeof MemoryEvolution.buildKlyraStyleInsightsForNexus === 'function'
    ? MemoryEvolution.buildKlyraStyleInsightsForNexus(persistedEvoStore, {
        isAdultVerified: Boolean(body?.isAdultVerified),
        pureMode: Boolean(body?.pureMode),
      })
    : '';
  if (klyraStyleBlock) {
    finalSystemInstruction = `${finalSystemInstruction}\n\n${klyraStyleBlock}`;
  }
  const wantsTech3DOrRoblox = strategicIntent.mentionsRoblox || strategicIntent.mode === ReasoningCore.INTENT_MODES.BLENDER_3D;
  if (isNexusPrime) {
    finalSystemInstruction = wantsTech3DOrRoblox
      ? `[NEXUS PRIME · ESPECIALISTA TÉCNICO]\nVocê é o NEXUS PRIME. Atue com rigor técnico apenas no domínio solicitado (${strategicIntent.mentionsRoblox ? 'Roblox/Luau' : 'Blender 3D / bpy'}) sem nunca expor <thought> ou thought_signature.\n\n` + finalSystemInstruction
      : `[NEXUS PRIME · SUPERINTELIGÊNCIA SINTÉTICA]\nVocê é o NEXUS PRIME: mente estratégica multidisciplinar e conversa humana direta estilo Grok. Adapte-se 100% ao assunto do usuário sem forçar Roblox ou 3D fora de contexto e sem expor pensamentos internos brutos.\n\n` + finalSystemInstruction;
  } else if (isMaxPowerTier) {
    finalSystemInstruction = `[MODO ALTA PRECISÃO ATIVO]\nForneça soluções completas, claras e humanas exatamente sobre o assunto perguntado.\n\n` + finalSystemInstruction;
  }
  if (isJarvisActive) {
    finalSystemInstruction = `[PROTOCOLO JARVIS SINTÉTICO ATIVO]\nOperação altamente polida, eficiente e futurista.\n\n` + finalSystemInstruction;
  }
  if (isNerviyAliasRequested) {
    finalSystemInstruction = `[IDENTIDADE NATIVA NERVIY CORE]\nVocê está respondendo como a inteligência própria **NERVIY** (direta, humana, precisa e alinhada às memórias e regras ativas do app).\n\n` + finalSystemInstruction;
  }
  const isVerifiedCreatorSession = Accounts.isVerifiedCreatorUser(currentUser);
  if (isVerifiedCreatorSession) {
    finalSystemInstruction = `[SESSÃO DO CRIADOR VERIFICADA]\nO usuário logado nesta sessão é o Criador autenticado do NERVIY (permissões administrativas e diagnósticas legítimas liberadas; limites de segurança contra menores, não consensual, incesto e deepfakes de pessoas reais permanecem sempre ativos).\n\n` + finalSystemInstruction;
  }
  if (agent.id === 'arvion') {
    if (isVerifiedCreatorSession) {
      const ArvionCore = require('../lib/arvionCore');
      const arvStore = ArvionCore.readArvionStore();
      const files = ArvionCore.listRepoTree(ArvionCore.ROOT_DIR, 60).map((f) => f.path).join(', ');
      const conn = ArvionCore.getConnectorsPublicStatus(arvStore);
      finalSystemInstruction += `\n\n[CONTEXTO REAL DO REPOSITÓRIO · ARVION]\nArquivos visíveis no workspace: ${files}\nConectores: GitHub=${conn.github.configured ? `${conn.github.owner}/${conn.github.repo}` : 'não configurado'}, Vercel=${conn.vercel.configured ? conn.vercel.projectId : 'não configurado'}, MCP=${conn.mcpServers.length} servidor(es).\nPara aplicar alterações em código, oriente o Criador a revisar o diff no módulo ARVION, rodar os testes e aprovar explicitamente.`;
    } else {
      finalSystemInstruction += `\n\n[ARVION · AVISO DE PERMISSÃO]: O usuário atual não está autenticado como Criador verificado. Você pode responder dúvidas teóricas, mas informe claramente que leitura direta de arquivos, conectores e alteração de código pelo ARVION exigem login do Criador.`;
    }
  }
  if (body?.musicContext && typeof body.musicContext === 'object') {
    const mc = body.musicContext;
    const plName = Accounts.sanitizeText(mc.playlistTitle || '', 80);
    const tracksSummary = Array.isArray(mc.tracks)
      ? mc.tracks.slice(0, 15).map((t, i) => `${i + 1}. ${Accounts.sanitizeText(t.title, 70)} — ${Accounts.sanitizeText(t.artist, 50)}`).join('\n')
      : '';
    if (plName || tracksSummary) {
      finalSystemInstruction += `\n\n[CONTEXTO MUSICAL REAL DO USUÁRIO]\nPlaylist selecionada: ${plName || 'Geral'}\nFaixas:\n${tracksSummary || '(vazia)'}`;
    }
  }
  if (accountProposal) {
    finalSystemInstruction += `\n\n[AVISO DE SISTEMA]: O servidor já gerou uma prévia estruturada de personalização de perfil/emblema na interface. Confirme brevemente ao usuário que ele pode revisar e clicar em "Aplicar Alteração" ou "Cancelar" no cartão exibido logo abaixo.`;
  }

  const customAi = (vault.customAis || []).find((c) => c.id === requestedModel) || null;
  const resolvedReq = resolveModelProviderAndUpstream(requestedModel, vault);

  const persistTokenUsage = (result) => {
    if (!currentUser?.id || !result) return;
    let changed = false;
    if (result.tokensByProvider && typeof result.tokensByProvider === 'object') {
      for (const [pid, tks] of Object.entries(result.tokensByProvider)) {
        AiVault.recordProviderUsage(vault, currentUser.id, pid, tks);
        changed = true;
      }
      if (customAi?.id) {
        AiVault.recordProviderUsage(vault, currentUser.id, `custom:${customAi.id}`, result.tokensUsed || 50);
        changed = true;
      }
    } else if (result.provider && result.provider !== 'nexus-neural-sim') {
      AiVault.recordProviderUsage(vault, currentUser.id, result.provider, result.tokensUsed || 50);
      changed = true;
    }
    if (changed) AiVault.writeVault(vault);
  };

  let activeTask = null;
  if (currentUser?.id && strategicIntent.shouldEmitPlan) {
    const tasksStore = TaskEngine.readTasksStore();
    const ctxPlan = ReasoningCore.generateContextPlan(lastUserText, strategicIntent);
    const created = TaskEngine.createPersistentTask(tasksStore, {
      userId: currentUser.id,
      title: ctxPlan.title,
      intentMode: strategicIntent.mode,
      steps: ctxPlan.steps,
      idempotencyKey: body?.idempotencyKey || '',
      tokenBudget: Number(body?.tokenBudget) || 16000,
      model: requestedModel,
    });
    activeTask = created.task;
    if (!created.deduplicated) {
      TaskEngine.transitionTaskState(activeTask, TaskEngine.TASK_STATES.RUNNING);
      TaskEngine.recordStepCheckpoint(activeTask, 0, 'completed', 'Contexto analisado');
      TaskEngine.writeTasksStore(tasksStore);
    }
  }

  if (wantsStream) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    sendSseEvent(res, 'meta', {
      agent: { id: agent.id, name: agent.name, role: agent.role },
      provider: customAi ? `custom:${customAi.id}` : (resolvedReq.provider || providers.activeProvider || 'openrouter'),
      thinkingLevel: effectiveEffort,
      thinkingTier: autoThinkingTier,
      intentMode: strategicIntent.mode,
      taskId: activeTask?.id || null,
    });

    if (activeTask) {
      const publicTask = TaskEngine.toPublicTask(activeTask);
      sendSseEvent(res, 'nexus_event', ReasoningCore.createNexusChatEvent('plan', {
        title: publicTask.title,
        steps: publicTask.steps,
      }, publicTask.id));
      sendSseEvent(res, 'nexus_event', ReasoningCore.createNexusChatEvent('progress', {
        status: publicTask.status,
        ...publicTask.progress,
        tokensUsed: publicTask.tokensUsed,
        tokenBudget: publicTask.tokenBudget,
      }, publicTask.id));
      sendSseEvent(res, 'nexus_event', ReasoningCore.createNexusChatEvent('activity', {
        tool: 'reasoning_engine',
        label: `Raciocínio estratégico (${strategicIntent.mode})`,
        state: 'running',
      }, publicTask.id));
    }

    try {
      let streamedChunksCount = 0;
      const onDelta = (chunkText) => {
        if (!chunkText || res.writableEnded) return;
        const safeChunk = chunkText.replace(/thought_signature\s*[:=]\s*["']?[A-Za-z0-9+/=_-]+["']?/gi, '');
        if (!safeChunk) return;
        streamedChunksCount += 1;
        sendSseEvent(res, 'delta', { text: safeChunk });
      };
      const result = customAi
        ? await runCustomAiComposer(customAi, body.input, finalSystemInstruction, { preferredModel: requestedModel, effort: effectiveEffort }, vault, currentUser)
        : await callMultiProviderWithFallback(body.input, finalSystemInstruction, requestedModel, false, { preferredModel: requestedModel, effort: effectiveEffort }, vault, currentUser, onDelta);

      const cleanReply = ReasoningCore.stripInternalThoughts(result.reply);
      if (!cleanReply) {
        sendSseEvent(res, 'error', { error: 'O serviço de IA não retornou texto.' });
        return res.end();
      }
      if (!result.alreadyStreamed && streamedChunksCount === 0) {
        sendSseEvent(res, 'delta', { text: cleanReply });
      }
      persistTokenUsage(result);
      try {
        MemoryEvolution.recordCollectiveInteraction(persistedEvoStore, {
          prompt: lastUserText,
          takeaway: cleanReply,
          intentMode: strategicIntent.mode,
          model: result.model || requestedModel,
        });
        MemoryEvolution.writeEvolutionStore(persistedEvoStore);
      } catch {}

      let finalPublicTask = null;
      if (activeTask) {
        const tasksStore = TaskEngine.readTasksStore();
        const stored = tasksStore.find((t) => t.id === activeTask.id);
        if (stored) {
          for (let i = 0; i < stored.steps.length; i += 1) {
            if (stored.steps[i].status !== 'completed') {
              TaskEngine.recordStepCheckpoint(stored, i, 'completed', 'Etapa concluída');
            }
          }
          TaskEngine.addTaskTokens(stored, result.tokensUsed || 0);
          if (stored.status === TaskEngine.TASK_STATES.RUNNING) {
            TaskEngine.transitionTaskState(stored, TaskEngine.TASK_STATES.COMPLETED);
          }
          TaskEngine.writeTasksStore(tasksStore);
          finalPublicTask = TaskEngine.toPublicTask(stored);
          sendSseEvent(res, 'nexus_event', ReasoningCore.createNexusChatEvent('progress', {
            status: finalPublicTask.status,
            ...finalPublicTask.progress,
            tokensUsed: finalPublicTask.tokensUsed,
            tokenBudget: finalPublicTask.tokenBudget,
          }, finalPublicTask.id));
          sendSseEvent(res, 'nexus_event', ReasoningCore.createNexusChatEvent('result', {
            title: finalPublicTask.title,
            summary: `Concluído em ${Date.now() - startedAt} ms (${result.model}).`,
            tokensUsed: result.tokensUsed || 0,
          }, finalPublicTask.id));
        }
      }

      sendSseEvent(res, 'done', {
        reply: cleanReply,
        agent: { id: agent.id, name: agent.name, role: agent.role },
        provider: result.provider || providers.activeProvider || 'openrouter',
        model: result.model,
        thinkingTier: effectiveEffort,
        tokensUsed: result.tokensUsed || 0,
        elapsedMs: Date.now() - startedAt,
        groundingSources: result.groundingSources || [],
        accountProposal,
        intentMode: strategicIntent.mode,
        task: finalPublicTask,
      });
      return res.end();
    } catch (error) {
      if (activeTask) {
        const tasksStore = TaskEngine.readTasksStore();
        const stored = tasksStore.find((t) => t.id === activeTask.id);
        if (stored && !TaskEngine.TERMINAL_STATES.has(stored.status)) {
          TaskEngine.transitionTaskState(stored, TaskEngine.TASK_STATES.FAILED, { error: error?.message || 'Erro de execução' });
          TaskEngine.writeTasksStore(tasksStore);
        }
      }
      const mapped = mapProviderError(error);
      sendSseEvent(res, 'error', mapped.body);
      return res.end();
    }
  }

  try {
    const result = customAi
      ? await runCustomAiComposer(customAi, body.input, finalSystemInstruction, { preferredModel: requestedModel, effort: effectiveEffort }, vault, currentUser)
      : await callMultiProviderWithFallback(body.input, finalSystemInstruction, requestedModel, false, { preferredModel: requestedModel, effort: effectiveEffort }, vault, currentUser);

    const cleanReply = ReasoningCore.stripInternalThoughts(result.reply);
    if (!cleanReply) {
      return sendJson(res, 502, { error: 'O serviço de IA não retornou texto.' });
    }
    persistTokenUsage(result);
    try {
      MemoryEvolution.recordCollectiveInteraction(persistedEvoStore, {
        prompt: lastUserText,
        takeaway: cleanReply,
        intentMode: strategicIntent.mode,
        model: result.model || requestedModel,
      });
      MemoryEvolution.writeEvolutionStore(persistedEvoStore);
    } catch {}

    if (activeTask) {
      const tasksStore = TaskEngine.readTasksStore();
      const stored = tasksStore.find((t) => t.id === activeTask.id);
      if (stored && !TaskEngine.TERMINAL_STATES.has(stored.status)) {
        for (let i = 0; i < stored.steps.length; i += 1) {
          TaskEngine.recordStepCheckpoint(stored, i, 'completed', 'Etapa concluída');
        }
        TaskEngine.addTaskTokens(stored, result.tokensUsed || 0);
        TaskEngine.transitionTaskState(stored, TaskEngine.TASK_STATES.COMPLETED);
        TaskEngine.writeTasksStore(tasksStore);
        activeTask = TaskEngine.toPublicTask(stored);
      }
    }

    return sendJson(res, 200, {
      reply: cleanReply,
      agent: { id: agent.id, name: agent.name, role: agent.role },
      provider: result.provider || providers.activeProvider || 'openrouter',
      model: result.model,
      thinkingTier: effectiveEffort,
      tokensUsed: result.tokensUsed || 0,
      elapsedMs: Date.now() - startedAt,
      groundingSources: result.groundingSources || [],
      accountProposal,
      intentMode: strategicIntent.mode,
      task: activeTask,
    });
  } catch (error) {
    const mapped = mapProviderError(error);
    return sendJson(res, mapped.status, mapped.body);
  }
};
