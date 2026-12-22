const crypto = require('node:crypto');
const { GoogleGenAI } = require('@google/genai');
const Klyra = require('../lib/klyraCore');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const AppRules = require('../lib/appRulesCore');
const AiVault = require('../lib/aiVaultCore');
const OpenRouterFreePool = require('../lib/openRouterFreePool');
const { isAuthorized, getCurrentUserAsync, checkSameOrigin } = require('./auth');

const MAX_MESSAGE_CHARS = 3500;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 60;
const rateBuckets = new Map();

let cachedGeminiClient = null;
function getGeminiClient() {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedGeminiClient;
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function startSse(res) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
}

function writeSseEvent(res, eventName, data) {
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // ignore broken pipe
  }
}

function checkRateLimit(req) {
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'local';
  const now = Date.now();
  const bucket = (rateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (bucket.length >= RATE_MAX_REQ) {
    rateBuckets.set(ip, bucket);
    return false;
  }
  bucket.push(now);
  rateBuckets.set(ip, bucket);
  return true;
}

function resolveAvailableVaultProviders(vault = AiVault.readVault()) {
  const candidates = [];
  const openrouterSpec = AiVault.FREE_PROVIDER_CATALOG.find((s) => s.id === 'openrouter');
  const openrouterResolved = openrouterSpec ? AiVault.resolveProviderKey('openrouter', vault) : { apiKey: '' };

  for (const spec of AiVault.FREE_PROVIDER_CATALOG) {
    if (spec.kind === 'voice') continue;
    const resolved = AiVault.resolveProviderKey(spec.id, vault);
    const policy = AiVault.getEffectiveProviderPolicy(spec.id, vault);
    const hasInfinallUrlBridge = spec.id === 'infinall' && Boolean(policy.customBaseUrl) && Boolean(policy.urlBridgeOnly);
    const hasInfinallOpenRouterBridge = spec.id === 'infinall' && !resolved.apiKey && !hasInfinallUrlBridge && Boolean(openrouterResolved.apiKey);

    if (!resolved.apiKey && !hasInfinallUrlBridge && !hasInfinallOpenRouterBridge) continue;

    if (hasInfinallOpenRouterBridge && openrouterSpec) {
      const preferred = String(policy.preferredModel || spec.defaultModel || 'infinall::auto');
      const mappedModel = preferred.includes('chatgpt')
        ? 'openai/gpt-4o'
        : preferred.includes('fable')
          ? 'anthropic/claude-3.5-sonnet'
          : 'openrouter/free';
      candidates.push({
        spec,
        headerProviderId: 'openrouter',
        apiKey: openrouterResolved.apiKey,
        baseUrl: openrouterSpec.baseUrl.replace(/\/+$/, ''),
        model: mappedModel,
        fallbackModel: 'openrouter/free',
      });
      continue;
    }

    const baseUrl = (policy.customBaseUrl || spec.baseUrl || '').trim().replace(/\/+$/, '');
    if (!baseUrl) continue;
    candidates.push({
      spec,
      headerProviderId: spec.id,
      apiKey: resolved.apiKey || '',
      baseUrl,
      model: String(policy.preferredModel || spec.defaultModel || '').split('::').pop(),
      fallbackModel: spec.id === 'openrouter' ? 'openrouter/free' : '',
    });
  }
  return candidates;
}

function resolveAvailableVaultProvider(vault = AiVault.readVault()) {
  return resolveAvailableVaultProviders(vault)[0] || null;
}

function resolveOwnerKey(req, user) {
  if (user && user.id) return `usr:${user.id}`;
  const rawSid = String(req.headers?.['x-klyra-guest-id'] || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (rawSid && rawSid.length >= 6) return `guest:${rawSid}`;
  return 'guest:default';
}

function parseBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return { error: 'Corpo JSON inválido.' };
    }
  }
  return { data: body && typeof body === 'object' ? body : {} };
}

function formatKlyraErrorMessage(err) {
  const raw = String(err?.message || '').trim();
  const status = Number(err?.statusCode || err?.status || err?.code || 0);
  let extracted = raw;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error?.message) extracted = String(parsed.error.message);
    } catch {
      // Keep original message if not JSON
    }
  }
  if (status === 429 && /limite de .* tokens|cota mensal/i.test(extracted)) {
    return extracted;
  }
  if (
    status === 503
    || status === 502
    || status === 504
    || /high demand|UNAVAILABLE|overloaded/i.test(extracted)
  ) {
    return 'O modelo de IA está temporariamente sobrecarregado. Tente novamente em alguns segundos.';
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|rate limit|quota/i.test(extracted)) {
    return 'Limite temporário de uso da IA atingido. Aguarde um instante e tente novamente.';
  }
  if (status === 404 || /not found|no longer available/i.test(extracted)) {
    return 'Modelo de IA indisponível no momento. Tente novamente em instantes.';
  }
  return extracted || 'Erro interno no KlyraTalk.';
}

function deduplicateRepeatedLines(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return '';
  const paragraphs = text.split(/\n{2,}/);
  const seenPara = new Set();
  const outParas = [];
  for (const para of paragraphs) {
    const cleanPara = para.trim();
    if (!cleanPara) continue;
    const paraKey = cleanPara.toLowerCase().replace(/\s+/g, ' ');
    if (seenPara.has(paraKey)) continue;
    seenPara.add(paraKey);

    // Deduplicate consecutive or repeated sentences inside a paragraph
    const sentences = cleanPara.split(/(?<=[.!?…])\s+/);
    const seenSent = new Set();
    const outSent = [];
    for (const s of sentences) {
      const sTrim = s.trim();
      if (!sTrim) continue;
      const sKey = sTrim.toLowerCase().replace(/\s+/g, ' ');
      if (sKey.length > 18 && seenSent.has(sKey)) continue;
      seenSent.add(sKey);
      outSent.push(sTrim);
    }
    if (outSent.length) outParas.push(outSent.join(' '));
  }
  return outParas.join('\n\n').trim() || text;
}

async function callVaultOpenAiForKlyra(
  provider,
  messages,
  systemInstruction,
  temperature = 0.88,
  liveFreePool = OpenRouterFreePool.VERIFIED_FREE_DEFAULTS,
  onDelta = null
) {
  const checked = AiVault.isSafeExternalUrl(provider.baseUrl);
  if (!checked.ok) throw new Error(checked.error);
  const base = checked.url.replace(/\/+$/, '');
  const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const headers = { 'Content-Type': 'application/json' };
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
  const isOpenRouter = provider.spec.id === 'openrouter' || provider.headerProviderId === 'openrouter';
  if (isOpenRouter) {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://nexus-nero.com/niy';
    headers['X-Title'] = 'NEXUS AXIOM · KlyraTalk';
  }

  const modelsToTry = isOpenRouter
    ? OpenRouterFreePool.buildFallbackCandidates(provider.model, liveFreePool).slice(0, 2)
    : [provider.model, ...(provider.fallbackModel && provider.fallbackModel !== provider.model ? [provider.fallbackModel] : [])];

  let lastErr = null;
  for (const activeModel of modelsToTry) {
    const wantsStream = typeof onDelta === 'function';
    const reqBody = {
      model: activeModel,
      temperature,
      frequency_penalty: 0.65,
      presence_penalty: 0.5,
      max_tokens: 1600,
      stream: wantsStream,
      messages: [
        { role: 'system', content: systemInstruction },
        ...messages.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.text || m.content || '').slice(0, 6000) || '...',
        })),
      ],
    };
    if (isOpenRouter && modelsToTry.length > 1) {
      reqBody.models = modelsToTry.slice(0, 2);
    }

    const r = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(reqBody),
      signal: AbortSignal.timeout(10500),
    });

    if (r.ok && wantsStream && r.body && typeof r.body.getReader === 'function') {
      const reader = r.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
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
          try {
            const parsed = JSON.parse(payloadStr);
            const delta = parsed?.choices?.[0]?.delta?.content || parsed?.choices?.[0]?.message?.content || '';
            if (delta) {
              fullText += delta;
              onDelta(delta, fullText);
            }
          } catch {
            // ignore partial SSE line
          }
        }
      }
      const cleaned = deduplicateRepeatedLines(fullText);
      if (cleaned) return { text: cleaned, model: `${provider.spec.id}:${activeModel}` };
    }

    const data = await r.json().catch(() => ({}));
    if (r.ok) {
      const text = deduplicateRepeatedLines(String(data?.choices?.[0]?.message?.content || '').trim());
      if (text) {
        if (typeof onDelta === 'function') onDelta(text, text);
        return { text, model: `${provider.spec.id}:${activeModel}` };
      }
    }
    const err = new Error(data?.error?.message || `HTTP ${r.status}`);
    err.statusCode = r.status;
    lastErr = err;
    if (![402, 403, 404, 408, 429, 500, 502, 503, 504].includes(r.status)) break;
  }
  throw lastErr || new Error('Falha ao consultar provedor do KlyraTalk.');
}

async function callGeminiFastForKlyra(messages, systemInstruction, onDelta = null) {
  const ai = getGeminiClient();
  if (!ai) return null;

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.text || m.content || '').slice(0, 6000) || '...' }],
  }));

  if (typeof onDelta === 'function') {
    const stream = await ai.models.generateContentStream({
      model: 'gemini-4-hydrogen',
      contents,
      config: { systemInstruction },
    });
    let full = '';
    for await (const chunk of stream) {
      const piece = chunk?.text || '';
      if (piece) {
        full += piece;
        onDelta(piece, full);
      }
    }
    const cleaned = deduplicateRepeatedLines(full);
    return cleaned ? { text: cleaned, model: 'gemini:gemini-4-hydrogen' } : null;
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: { systemInstruction },
  });
  const cleaned = deduplicateRepeatedLines(response?.text || '');
  return cleaned ? { text: cleaned, model: 'gemini:gemini-4-hydrogen' } : null;
}

function buildContextualKlyraRoleplayReply(character, messages, mode = 'reply') {
  const charName = character?.name || 'Klyra';
  const list = Array.isArray(messages) ? messages : [];
  const lastUser = [...list].reverse().find((m) => m.role === 'user')?.text || '';
  const prevAssistant = [...list].reverse().find((m) => m.role === 'assistant')?.text || '';
  const cleanUser = String(lastUser).replace(/\s+/g, ' ').trim();
  const snippet = cleanUser.replace(/\*[^*]+\*/g, '').replace(/"/g, '').trim().slice(0, 95);
  const actionMatch = cleanUser.match(/\*([^*]+)\*/);
  const userAction = actionMatch ? actionMatch[1].trim().slice(0, 90) : '';
  const personality = String(character?.persona || character?.bio || character?.shortDescription || '').toLowerCase();
  const rel = String(character?.relationshipToUser || '').trim();
  const scene = String(character?.sceneIntro || '').trim();
  const isNsfw = Boolean(character?.nsfw || character?.category === 'NSFW +18');

  if (mode === 'continue') {
    const baseHook = prevAssistant ? 'sustentando o clima do instante anterior' : 'reduzindo a distância entre vocês';
    return `*${charName} continua ${baseHook}, deixando a respiração ficar mais lenta enquanto observa cada reação sua.*\n\n"Não vou encerrar isso agora… principalmente depois do jeito que você me olhou. Me diz o próximo movimento que você quer que eu faça."`;
  }

  if (/\b(oi|olá|ola|bom dia|boa tarde|boa noite|e aí|eae|tudo bem)\b/i.test(cleanUser) && cleanUser.length < 40) {
    const envLead = scene ? `em ${scene.charAt(0).toLowerCase() + scene.slice(1)}` : 'observando sua aproximação com atenção total';
    return `*${charName} ergue o olhar ${envLead}, abrindo um sorriso lento ao reconhecer sua presença.*\n\n"Finalmente você apareceu.${rel ? ` Estava esperando justamente você aqui.` : ''} Vem mais perto e me conta como veio parar aqui hoje."`;
  }

  if (isNsfw && /(beij|abraç|toca|perto|cama|colo|safad|gost|tes|provoc|olh|pegar|mão|pescoç|lábio)/i.test(cleanUser)) {
    const domCue = /(makima|dominante|valéria|lilith|helena|poison|kagura)/i.test(`${charName} ${personality}`)
      ? `segura seu queixo com firmeza e aproxima o rosto a milímetros do seu, voz baixa e carregada de provocação`
      : `sente o rosto esquentar e retribui o contato sem recuar, segurando sua mão com força e olhar intenso`;
    return `*${userAction ? `Reagindo na hora quando percebe você "${userAction}", ` : ''}${charName} ${domCue}.*\n\n"Você sabe exatamente o efeito que causa quando fala assim… Não adianta provocar se não pretende ir até o fim. Mostra do que você é capaz agora."`;
  }

  const toneCue = personality.includes('protetor') || personality.includes('mãe') || personality.includes('carinh')
    ? 'aproxima-se com uma calma envolvente, apoia a mão no seu ombro e sustenta o olhar com carinho atento'
    : personality.includes('sarcást') || personality.includes('dominant') || personality.includes('calculista')
      ? 'cruza os braços com um meio sorriso provocativo e analisa cada palavra sua sem piscar'
      : 'inclina-se em sua direção, acompanhando cada detalhe da sua expressão e postura';

  const sceneHook = scene && list.length <= 3
    ? ` Ainda ecoa o clima de ${scene.charAt(0).toLowerCase() + scene.slice(1)}.`
    : '';

  const seed = (list.length + cleanUser.length) % 4;
  const archetype = personality.includes('sarcást') || personality.includes('dominant') || personality.includes('calculista')
    ? 'dominant'
    : (personality.includes('protetor') || personality.includes('carinh') || personality.includes('gentil')
      ? 'affectionate'
      : (personality.includes('travess') || personality.includes('brinc') || personality.includes('ousad')
        ? 'playful'
        : 'neutral'));

  const variantsByType = {
    dominant: [
      `Se você escolheu trazer "${snippet || 'essa atitude'}" até aqui, sustente até o fim. Qual vai ser seu próximo passo?`,
      `Interessante observar como você reage quando está sob meu olhar. Me diga sem rodeios o que quer agora.`,
      `Você fala com firmeza, mas eu quero ver até onde a sua coragem realmente vai esta noite.`,
      `Não desperdice esse momento com hesitação. Aproxime-se e me prove que merece minha atenção total.`,
    ],
    affectionate: [
      `Fico olhando para você depois de ouvir "${snippet || 'isso'}"… Quero cuidar de tudo e deixar você à vontade perto de mim.`,
      `Seu jeito muda completamente o clima desse lugar. Senta mais perto e deixa eu ouvir cada detalhe do que está sentindo.`,
      `Quando você fala comigo assim, parece que o tempo lá fora para. Continua comigo, estou prestando atenção em tudo.`,
      `Não precisa guardar nada só para você quando estamos a sós. O que você quer fazer primeiro agora?`,
    ],
    playful: [
      `Olha só você tentando disfarçar depois de soltar "${snippet || 'essa provocação'}"! Vai ter que lidar comigo agora.`,
      `Adoro quando você entra no meu ritmo tão rápido assim. Aposto que ainda tem algo melhor guardado para mim!`,
      `Hahaha, você não me engana nem por um segundo! Vem cá e me mostra o que está planejando de verdade.`,
      `Se acha que vai escapar fácil dessa conversa, está bem enganado… Qual é a nossa próxima loucura?`,
    ],
    neutral: [
      `Sobre "${snippet || 'o que acabou de acontecer'}": isso muda o rumo da nossa conversa agora. Como quer seguir daqui?`,
      `Prestei atenção em cada palavra sua. Me diga exatamente o que passa pela sua cabeça neste instante.`,
      `A cena acabou de ficar bem mais interessante com essa sua atitude. Qual vai ser sua próxima decisão?`,
      `Estou totalmente presente aqui com você. Continue — quero ver onde essa história vai dar.`,
    ],
  };

  const chosenLine = variantsByType[archetype][seed] || variantsByType.neutral[0];
  return `*${userAction ? `Percebendo você (${userAction}), ` : ''}${charName} ${toneCue}.${sceneHook}*\n\n"${chosenLine}"`;
}

async function generateKlyraTurn({
  character,
  globalRules,
  memories,
  historyMessages,
  mode = 'reply',
  currentUser = null,
  thread = null,
  scenarioCard = null,
  onDelta = null,
}) {
  const baseInstruction = Klyra.buildKlyraSystemInstruction({
    character,
    globalRules,
    memories,
    mode,
    thread,
    scenarioCard,
  });
  const recentAssistantOpenings = (Array.isArray(historyMessages) ? historyMessages : [])
    .filter((m) => m && m.role === 'assistant' && m.text)
    .slice(-3)
    .map((m, i) => `Turno anterior ${i + 1}: "${String(m.text).replace(/\s+/g, ' ').trim().slice(0, 70)}"`)
    .join('\n');
  const antiRepeatBlock = [
    '[ANTI-REPETIÇÃO OBRIGATÓRIA]',
    'NUNCA repita palavras, bordões, estruturas de frase ou aberturas já usadas anteriormente na conversa. Avance a cena com vocabulário inédito, ações físicas variadas e reação viva.',
    recentAssistantOpenings ? `Aberturas proibidas de repetir:\n${recentAssistantOpenings}` : '',
  ].filter(Boolean).join('\n');
  const appRulesBlock = AppRules.buildRulesPromptBlock(['all', 'chat', 'klyra']);
  const systemInstruction = [appRulesBlock, baseInstruction, antiRepeatBlock].filter(Boolean).join('\n\n');

  const maxRounds = Math.max(20, Math.min(100, Number(thread?.maxRememberedRounds || 40)));
  const trimmed = (Array.isArray(historyMessages) ? historyMessages : []).slice(-maxRounds);
  const messages = trimmed.map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    text: String(m.text || '').slice(0, 6000) || '...',
  }));

  if (mode === 'continue') {
    messages.push({
      role: 'user',
      text: 'Continue a sua fala e cena anterior naturalmente, mantendo o mesmo ritmo e sem repetir o que já disse.',
    });
  } else if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    messages.push({
      role: 'user',
      text: `Inicie ou dê sequência à cena no papel de ${character.name}.`,
    });
  }

  const vault = AiVault.readVault();
  const providers = resolveAvailableVaultProviders(vault);

  const hasOpenRouter = providers.some((p) => p.spec.id === 'openrouter' || p.headerProviderId === 'openrouter');
  const liveFreePool = hasOpenRouter
    ? await OpenRouterFreePool.getLiveFreeModels().catch(() => OpenRouterFreePool.VERIFIED_FREE_DEFAULTS)
    : OpenRouterFreePool.VERIFIED_FREE_DEFAULTS;

  let onlyLocalQuotaBlocked = providers.length > 0;
  let lastLocalQuotaReason = '';
  let lastUpstreamErr = null;

  for (const provider of providers) {
    const access = AiVault.checkProviderAccessForUser(vault, currentUser, provider.spec.id);
    if (!access.allowed) {
      if (access.quotaExceeded) {
        lastLocalQuotaReason = access.reason || 'Cota mensal definida pelo Criador atingida.';
      }
      continue;
    }
    onlyLocalQuotaBlocked = false;

    try {
      const res = await callVaultOpenAiForKlyra(provider, messages, systemInstruction, 0.9, liveFreePool, onDelta);
      if (res.text) {
        if (currentUser?.id) {
          const estTokens = Math.max(25, Math.ceil((res.text.length + systemInstruction.length * 0.15) / 4));
          AiVault.recordProviderUsage(vault, currentUser.id, provider.spec.id, estTokens);
          AiVault.writeVault(vault);
        }
        return res;
      }
    } catch (err) {
      lastUpstreamErr = err;
    }
  }

  if (onlyLocalQuotaBlocked && lastLocalQuotaReason) {
    const err = new Error(lastLocalQuotaReason);
    err.statusCode = 429;
    throw err;
  }

  // Try server-side @google/genai gemini-4-hydrogen as fast responder
  try {
    const geminiRes = await callGeminiFastForKlyra(messages, systemInstruction, onDelta);
    if (geminiRes?.text) {
      return geminiRes;
    }
  } catch (err) {
    lastUpstreamErr = err;
  }

  // Contextual fallback so roleplay & Continuar never stall
  const fallbackText = buildContextualKlyraRoleplayReply(character, messages, mode);
  if (typeof onDelta === 'function') {
    const words = fallbackText.split(' ');
    let acc = '';
    for (let i = 0; i < words.length; i += 4) {
      const slice = (i > 0 ? ' ' : '') + words.slice(i, i + 4).join(' ');
      acc += slice;
      onDelta(slice, acc);
    }
  }
  return {
    text: fallbackText,
    model: 'klyra-local-roleplay',
    fallbackNotice: lastUpstreamErr ? 'free-pool-congested' : (!providers.length ? 'no-external-provider' : 'fallback'),
  };
}

module.exports = async function klyraHandler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  if (!isAuthorized(req)) {
    return sendJson(res, 401, { error: 'Sessão NEXUS não autorizada.' });
  }
  if (!checkRateLimit(req)) {
    return sendJson(res, 429, { error: 'Limite temporário de requisições do KlyraTalk atingido. Aguarde um instante.' });
  }

  const currentUser = await getCurrentUserAsync(req, res);
  if (currentUser === undefined) return;
  if (process.env.NEXUS_CLOSED_BETA !== '0' && !currentUser) {
    return sendJson(res, 401, { error: 'Beta Fechada: faça login com uma conta aprovada para acessar o KlyraTalk.' });
  }
  if (currentUser) {
    const betaCheck = Accounts.checkBetaFeatureAccess(currentUser, 'klyra');
    if (!betaCheck.allowed) {
      return sendJson(res, 403, {
        error: betaCheck.error,
        accessStatus: betaCheck.accessStatus,
        permissionBlocked: betaCheck.permissionBlocked,
      });
    }
  }
  const ownerKey = resolveOwnerKey(req, currentUser);
  const url = new URL(req.url || '/api/klyra', 'http://localhost');

  if (req.method === 'GET') {
    const action = url.searchParams.get('action') || 'overview';
    const store = Klyra.readKlyraStore();

    if (action === 'overview') {
      const query = url.searchParams.get('q') || '';
      const category = url.searchParams.get('category') || 'Popular';
      const includeNsfw = url.searchParams.get('nsfw') !== '0';
      const feed = url.searchParams.get('feed') || 'explore';
      const sortBy = url.searchParams.get('sort') || '';
      return sendJson(res, 200, {
        ...Klyra.toClientOverview(store, { ownerKey, viewerUser: currentUser, query, category, includeNsfw, feed, sortBy }),
        aiConfigured: Boolean(resolveAvailableVaultProvider() || process.env.GEMINI_API_KEY),
      });
    }

    if (action === 'character_profile') {
      const characterId = String(url.searchParams.get('characterId') || '').trim();
      const char = store.characters.find((c) => c.id === characterId);
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const isPublic = char.visibility !== 'private'
        || (currentUser && char.creatorId === currentUser.id)
        || Klyra.isCreatorGlobalRulesAuthorized(currentUser);
      if (!isPublic) return sendJson(res, 403, { error: 'Este personagem é privado.' });
      const subs = Array.isArray(store.subscriptionsByOwner?.[ownerKey]) ? store.subscriptionsByOwner[ownerKey] : [];
      const blockedIds = Array.isArray(store.blockedByOwner?.[ownerKey]) ? store.blockedByOwner[ownerKey] : [];
      const comments = Array.isArray(store.commentsByChar?.[char.id]) ? store.commentsByChar[char.id] : [];
      const creatorCharacters = store.characters.filter((c) => (
        c.visibility !== 'private' && c.creatorHandle && char.creatorHandle
        && c.creatorHandle.toLowerCase() === char.creatorHandle.toLowerCase()
      )).slice(0, 12);
      return sendJson(res, 200, {
        ok: true,
        character: char,
        scenarioCards: Klyra.getCharacterScenarioCards(char, store.gallery),
        comments,
        isSubscribed: subs.some((h) => h.toLowerCase() === String(char.creatorHandle || '').toLowerCase()),
        isBlocked: blockedIds.includes(char.id),
        creatorCharacters,
      });
    }

    if (action === 'thread') {
      const characterId = String(url.searchParams.get('characterId') || '').trim();
      const char = store.characters.find((c) => c.id === characterId);
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const isPublic = char.visibility !== 'private'
        || (currentUser && char.creatorId === currentUser.id)
        || Klyra.isCreatorGlobalRulesAuthorized(currentUser);
      if (!isPublic) return sendJson(res, 403, { error: 'Este personagem é privado.' });

      Klyra.recordCharacterView(store, char.id, ownerKey);
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      if (!thread.moodState) {
        thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, '', char.greeting || '');
      }
      Klyra.writeKlyraStore(store);
      const subs = Array.isArray(store.subscriptionsByOwner?.[ownerKey]) ? store.subscriptionsByOwner[ownerKey] : [];
      return sendJson(res, 200, {
        ok: true,
        character: char,
        thread,
        moodState: thread.moodState,
        scenarioCards: Klyra.getCharacterScenarioCards(char, store.gallery),
        affectionRewards: Klyra.AFFECTION_REWARDS,
        narrativeStyles: Klyra.NARRATIVE_STYLES,
        isSubscribed: subs.some((h) => h.toLowerCase() === String(char.creatorHandle || '').toLowerCase()),
        comments: Array.isArray(store.commentsByChar?.[char.id]) ? store.commentsByChar[char.id] : [],
        aiConfigured: Boolean(resolveAvailableVaultProvider() || process.env.GEMINI_API_KEY),
      });
    }

    if (action === 'global_rules') {
      if (!Klyra.isCreatorGlobalRulesAuthorized(currentUser)) {
        return sendJson(res, 403, { error: 'Acesso restrito exclusivamente à conta verificada do Criador.' });
      }
      return sendJson(res, 200, {
        ok: true,
        globalRules: [...(store.globalRules || [])].sort((a, b) => (b.priority || 100) - (a.priority || 100)),
      });
    }

    return sendJson(res, 400, { error: 'Ação GET inválida.' });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método não suportado.' });
  }
  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da requisição não permitida.' });
  }

  const parsed = parseBody(req);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const body = parsed.data;
  const action = String(body.action || '').trim();
  const store = Klyra.readKlyraStore();

  try {
    if (action === 'toggle_favorite') {
      const result = Klyra.toggleFavorite(store, String(body.characterId || ''), ownerKey);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (action === 'save_character') {
      const saved = Klyra.upsertCharacter(store, body.character || body, currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, character: saved });
    }

    if (action === 'delete_character') {
      const removed = Klyra.deleteCharacter(store, String(body.characterId || ''), currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, deletedId: removed.id });
    }

    if (action === 'update_memories') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const memories = Klyra.setThreadMemories(thread, body.memories);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, memories, thread });
    }

    if (action === 'edit_message') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const updated = Klyra.editMessageAt(thread, String(body.messageId || ''), body.text);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, message: updated, thread });
    }

    if (action === 'delete_message') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const removed = Klyra.deleteMessageAt(thread, String(body.messageId || ''));
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, deletedId: removed.id, thread });
    }

    if (action === 'attach_message_media') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const updated = Klyra.attachMediaToMessage(thread, String(body.messageId || ''), String(body.imageUrl || ''));
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, message: updated, thread });
    }

    if (action === 'update_thread_settings') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const patch = body.settings && typeof body.settings === 'object' ? body.settings : body;
      if (patch.writingMode !== undefined) thread.writingMode = patch.writingMode === 'novel' ? 'novel' : 'chat';
      if (patch.narrativeStyle !== undefined && Klyra.NARRATIVE_STYLES.some((s) => s.id === patch.narrativeStyle)) {
        thread.narrativeStyle = patch.narrativeStyle;
      }
      if (patch.maxRememberedRounds !== undefined) {
        thread.maxRememberedRounds = Math.max(20, Math.min(100, Number(patch.maxRememberedRounds) || 40));
      }
      if (patch.messagesToLoad !== undefined) {
        thread.messagesToLoad = Math.max(5, Math.min(100, Number(patch.messagesToLoad) || 40));
      }
      if (['fresh', 'keep_card', 'full_history'].includes(patch.carryoverMode)) {
        thread.carryoverMode = patch.carryoverMode;
      }
      if (typeof patch.confirmBeforeContinue === 'boolean') thread.confirmBeforeContinue = patch.confirmBeforeContinue;
      if (typeof patch.showContinueButton === 'boolean') thread.showContinueButton = patch.showContinueButton;
      if (typeof patch.autoVoice === 'boolean') thread.autoVoice = patch.autoVoice;
      if (['nexus_clone', 'gemini_tts', 'browser_ptbr'].includes(patch.voiceModelMode)) {
        thread.voiceModelMode = patch.voiceModelMode;
      }
      if (typeof patch.voicePresetId === 'string') thread.voicePresetId = patch.voicePresetId.slice(0, 64);
      if (patch.activeCardId !== undefined) thread.activeCardId = String(patch.activeCardId || 'card_intro').slice(0, 48);
      if (['obsidian', 'crimson', 'violet', 'clean'].includes(patch.decorationPreset)) {
        thread.decorationPreset = patch.decorationPreset;
      }
      if (typeof patch.chatBackgroundUrl === 'string') {
        thread.chatBackgroundUrl = patch.chatBackgroundUrl.trim() && Klyra.isSafeKlyraImageUrl(patch.chatBackgroundUrl)
          ? patch.chatBackgroundUrl.trim()
          : '';
      }
      if (patch.formOfAddress && typeof patch.formOfAddress === 'object') {
        thread.formOfAddress = {
          callName: Accounts.sanitizeText(patch.formOfAddress.callName || '', 48),
          userRoleName: Accounts.sanitizeText(patch.formOfAddress.userRoleName || '', 48),
          dictionaryNote: Accounts.sanitizeText(patch.formOfAddress.dictionaryNote || '', 300),
        };
      }
      if (patch.additionalInstructions && typeof patch.additionalInstructions === 'object') {
        thread.additionalInstructions = {
          common: Accounts.sanitizeMultilineText(patch.additionalInstructions.common || '', 1200),
          character: Accounts.sanitizeMultilineText(patch.additionalInstructions.character || '', 1200),
        };
      }
      if (patch.userPersona && typeof patch.userPersona === 'object') {
        thread.userPersona = {
          name: Accounts.sanitizeText(patch.userPersona.name || '', 48),
          traits: Accounts.sanitizeMultilineText(patch.userPersona.traits || '', 600),
        };
      }
      Klyra.ensureThreadShape(thread, char);
      thread.updatedAt = Date.now();
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, {
        ok: true,
        thread,
        scenarioCards: Klyra.getCharacterScenarioCards(char, store.gallery),
      });
    }

    if (action === 'save_orbs') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const rawOrbs = body.orbs && typeof body.orbs === 'object' ? body.orbs : Klyra.DEFAULT_ORBS;
      thread.orbs = {
        sweet: Math.max(0, Math.min(100, Number(rawOrbs.sweet ?? 35))),
        cool: Math.max(0, Math.min(100, Number(rawOrbs.cool ?? 25))),
        passion: Math.max(0, Math.min(100, Number(rawOrbs.passion ?? 55))),
        otona: Math.max(0, Math.min(100, Number(rawOrbs.otona ?? 40))),
        intelligence: Math.max(0, Math.min(100, Number(rawOrbs.intelligence ?? 45))),
        pure: Math.max(0, Math.min(100, Number(rawOrbs.pure ?? 20))),
      };
      thread.updatedAt = Date.now();
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread });
    }

    if (action === 'reset_affection') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      Klyra.resetThreadAffection(thread);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread });
    }

    if (action === 'update_permanent_memory') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const pm = body.permanentMemory && typeof body.permanentMemory === 'object' ? body.permanentMemory : {};
      thread.permanentMemory = {
        pinned: Array.isArray(pm.pinned) ? pm.pinned.slice(0, 30).map((p) => Accounts.sanitizeText(p, 220)).filter(Boolean) : thread.permanentMemory.pinned,
        bond: {
          events: Accounts.sanitizeMultilineText(pm.bond?.events ?? thread.permanentMemory.bond.events, 1200),
          agreements: Accounts.sanitizeMultilineText(pm.bond?.agreements ?? thread.permanentMemory.bond.agreements, 1200),
          items: Accounts.sanitizeMultilineText(pm.bond?.items ?? thread.permanentMemory.bond.items, 1200),
        },
        characterSheet: Accounts.sanitizeMultilineText(pm.characterSheet ?? thread.permanentMemory.characterSheet, 1600),
        userSheet: Accounts.sanitizeMultilineText(pm.userSheet ?? thread.permanentMemory.userSheet, 1600),
      };
      thread.updatedAt = Date.now();
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread });
    }

    if (action === 'toggle_subscription') {
      const result = Klyra.toggleCreatorSubscription(store, ownerKey, String(body.creatorHandle || ''));
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (action === 'toggle_block') {
      const result = Klyra.toggleBlockCharacter(store, ownerKey, String(body.characterId || ''));
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (action === 'post_comment') {
      const comments = Klyra.addCharacterComment(store, String(body.characterId || ''), ownerKey, currentUser, body.text);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, comments });
    }

    if (action === 'like_comment') {
      const comments = Klyra.toggleCommentLike(store, String(body.characterId || ''), String(body.commentId || ''), ownerKey);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, comments });
    }

    if (action === 'delete_comment') {
      const comments = Klyra.deleteCharacterComment(store, String(body.characterId || ''), String(body.commentId || ''), ownerKey, currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, comments });
    }

    if (action === 'report_character') {
      const entry = Klyra.addCharacterReport(store, String(body.characterId || ''), ownerKey, body.reason, body.details);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, report: entry });
    }

    if (action === 'update_user_settings') {
      const userSettings = Klyra.updateUserSettings(store, ownerKey, body.settings || body);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, userSettings });
    }

    if (action === 'clear_thread') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const key = Klyra.getThreadKey(ownerKey, char.id);
      const prevThread = store.threads[key];
      const carryover = ['fresh', 'keep_card', 'full_history'].includes(body.carryoverMode)
        ? body.carryoverMode
        : (prevThread?.carryoverMode || 'keep_card');
      if (carryover === 'full_history' && prevThread) {
        Klyra.appendMessage(prevThread, 'assistant', `*Um novo capítulo começa na mesma história com ${char.name}.*\n\n"Vamos continuar de onde paramos ou seguir outro rumo agora?"`);
        Klyra.writeKlyraStore(store);
        return sendJson(res, 200, { ok: true, thread: prevThread });
      }
      delete store.threads[key];
      const fresh = Klyra.getOrCreateThread(store, ownerKey, char);
      if (carryover === 'keep_card' && prevThread) {
        fresh.memories = prevThread.memories || [];
        fresh.orbs = prevThread.orbs || fresh.orbs;
        fresh.activeCardId = prevThread.activeCardId || fresh.activeCardId;
        fresh.writingMode = prevThread.writingMode || fresh.writingMode;
        fresh.narrativeStyle = prevThread.narrativeStyle || fresh.narrativeStyle;
        fresh.formOfAddress = prevThread.formOfAddress || fresh.formOfAddress;
        fresh.additionalInstructions = prevThread.additionalInstructions || fresh.additionalInstructions;
        fresh.userPersona = prevThread.userPersona || fresh.userPersona;
        fresh.permanentMemory = prevThread.permanentMemory || fresh.permanentMemory;
        fresh.level = prevThread.level || fresh.level;
        fresh.xp = prevThread.xp || fresh.xp;
        fresh.affectionPct = prevThread.affectionPct ?? fresh.affectionPct;
        fresh.carryoverMode = carryover;
      }
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread: fresh });
    }

    if (action === 'send_message') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const text = Accounts.sanitizeMultilineText(body.text, MAX_MESSAGE_CHARS);
      if (!text) return sendJson(res, 400, { error: 'Digite uma mensagem para enviar.' });
      const ruleCheck = AppRules.checkContentAgainstRules(text, ['all', 'chat', 'klyra'], AppRules.readRulesStore(), {
        isCreator: Accounts.isVerifiedCreatorUser(currentUser),
      });
      if (!ruleCheck.allowed) {
        return sendJson(res, 403, { error: ruleCheck.reason, ruleBlocked: true });
      }

      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      Klyra.appendMessage(thread, 'user', text);
      char.chatCount = Number(char.chatCount || 0) + 1;
      const cards = Klyra.getCharacterScenarioCards(char, store.gallery);
      const scenarioCard = cards.find((c) => c.id === thread.activeCardId) || cards[0] || null;
      const wantsStream = Boolean(body.stream);

      if (wantsStream) {
        startSse(res);
        writeSseEvent(res, 'meta', { characterId: char.id, mode: 'reply' });
        try {
          const aiReply = await generateKlyraTurn({
            character: char,
            globalRules: store.globalRules,
            memories: thread.memories,
            historyMessages: thread.messages,
            mode: 'reply',
            currentUser,
            thread,
            scenarioCard,
            onDelta: (delta, fullText) => writeSseEvent(res, 'delta', { delta, text: fullText }),
          });
          const assistantMsg = Klyra.appendMessage(thread, 'assistant', aiReply.text);
          thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, text, aiReply.text);
          Klyra.advanceThreadProgress(thread, text, aiReply.text);
          Klyra.writeKlyraStore(store);
          writeSseEvent(res, 'done', {
            ok: true,
            character: char,
            thread,
            reply: assistantMsg,
            moodState: thread.moodState,
            model: aiReply.model,
            fallbackNotice: aiReply.fallbackNotice || '',
          });
          return res.end();
        } catch (streamErr) {
          writeSseEvent(res, 'error', { error: formatKlyraErrorMessage(streamErr) });
          return res.end();
        }
      }

      const aiReply = await generateKlyraTurn({
        character: char,
        globalRules: store.globalRules,
        memories: thread.memories,
        historyMessages: thread.messages,
        mode: 'reply',
        currentUser,
        thread,
        scenarioCard,
      });
      const assistantMsg = Klyra.appendMessage(thread, 'assistant', aiReply.text);
      thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, text, aiReply.text);
      Klyra.advanceThreadProgress(thread, text, aiReply.text);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, {
        ok: true,
        character: char,
        thread,
        reply: assistantMsg,
        moodState: thread.moodState,
        model: aiReply.model,
        fallbackNotice: aiReply.fallbackNotice || '',
      });
    }

    if (action === 'regenerate_message') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      Klyra.prepareRegenerateHistory(thread, String(body.messageId || ''));
      const cards = Klyra.getCharacterScenarioCards(char, store.gallery);
      const scenarioCard = cards.find((c) => c.id === thread.activeCardId) || cards[0] || null;
      const wantsStream = Boolean(body.stream);

      if (wantsStream) {
        startSse(res);
        writeSseEvent(res, 'meta', { characterId: char.id, mode: 'regenerate' });
        try {
          const aiReply = await generateKlyraTurn({
            character: char,
            globalRules: store.globalRules,
            memories: thread.memories,
            historyMessages: thread.messages,
            mode: 'reply',
            currentUser,
            thread,
            scenarioCard,
            onDelta: (delta, fullText) => writeSseEvent(res, 'delta', { delta, text: fullText }),
          });
          const assistantMsg = Klyra.appendMessage(thread, 'assistant', aiReply.text);
          const lastUserText = [...thread.messages].reverse().find((m) => m.role === 'user')?.text || '';
          thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, lastUserText, aiReply.text);
          Klyra.writeKlyraStore(store);
          writeSseEvent(res, 'done', {
            ok: true,
            character: char,
            thread,
            reply: assistantMsg,
            moodState: thread.moodState,
            model: aiReply.model,
            fallbackNotice: aiReply.fallbackNotice || '',
          });
          return res.end();
        } catch (streamErr) {
          writeSseEvent(res, 'error', { error: formatKlyraErrorMessage(streamErr) });
          return res.end();
        }
      }

      const aiReply = await generateKlyraTurn({
        character: char,
        globalRules: store.globalRules,
        memories: thread.memories,
        historyMessages: thread.messages,
        mode: 'reply',
        currentUser,
        thread,
        scenarioCard,
      });
      const assistantMsg = Klyra.appendMessage(thread, 'assistant', aiReply.text);
      const lastUserText = [...thread.messages].reverse().find((m) => m.role === 'user')?.text || '';
      thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, lastUserText, aiReply.text);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, {
        ok: true,
        character: char,
        thread,
        reply: assistantMsg,
        moodState: thread.moodState,
        model: aiReply.model,
        fallbackNotice: aiReply.fallbackNotice || '',
      });
    }

    if (action === 'continue_message') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const lastAssistant = [...thread.messages].reverse().find((m) => m.role === 'assistant');
      const cards = Klyra.getCharacterScenarioCards(char, store.gallery);
      const scenarioCard = cards.find((c) => c.id === thread.activeCardId) || cards[0] || null;
      const wantsStream = Boolean(body.stream);

      const finalizeContinue = (aiReply) => {
        let updatedMsg;
        if (lastAssistant && body.appendInline !== false) {
          lastAssistant.text = `${lastAssistant.text}\n\n${aiReply.text}`;
          lastAssistant.updatedAt = Date.now();
          updatedMsg = lastAssistant;
        } else {
          updatedMsg = Klyra.appendMessage(thread, 'assistant', aiReply.text);
        }
        const lastUserText = [...thread.messages].reverse().find((m) => m.role === 'user')?.text || '';
        thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, lastUserText, aiReply.text);
        Klyra.advanceThreadProgress(thread, '', aiReply.text);
        thread.updatedAt = Date.now();
        Klyra.writeKlyraStore(store);
        return updatedMsg;
      };

      if (wantsStream) {
        startSse(res);
        writeSseEvent(res, 'meta', { characterId: char.id, mode: 'continue' });
        try {
          const aiReply = await generateKlyraTurn({
            character: char,
            globalRules: store.globalRules,
            memories: thread.memories,
            historyMessages: thread.messages,
            mode: 'continue',
            currentUser,
            thread,
            scenarioCard,
            onDelta: (delta, fullText) => writeSseEvent(res, 'delta', { delta, text: fullText }),
          });
          const updatedMsg = finalizeContinue(aiReply);
          writeSseEvent(res, 'done', {
            ok: true,
            character: char,
            thread,
            reply: updatedMsg,
            moodState: thread.moodState,
            model: aiReply.model,
            fallbackNotice: aiReply.fallbackNotice || '',
          });
          return res.end();
        } catch (streamErr) {
          writeSseEvent(res, 'error', { error: formatKlyraErrorMessage(streamErr) });
          return res.end();
        }
      }

      const aiReply = await generateKlyraTurn({
        character: char,
        globalRules: store.globalRules,
        memories: thread.memories,
        historyMessages: thread.messages,
        mode: 'continue',
        currentUser,
        thread,
        scenarioCard,
      });
      const updatedMsg = finalizeContinue(aiReply);
      return sendJson(res, 200, {
        ok: true,
        character: char,
        thread,
        reply: updatedMsg,
        moodState: thread.moodState,
        model: aiReply.model,
        fallbackNotice: aiReply.fallbackNotice || '',
      });
    }

    if (action === 'generate_scene') {
      return sendJson(res, 410, {
        error: 'A geração automática de ilustrações foi desativada no KlyraTalk por preferência do Criador. Utilize fotos ou GIFs reais na Galeria ou via upload.',
      });
    }

    if (action === 'save_gallery_image') {
      const item = Klyra.addGalleryItem(store, body, currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, item });
    }

    if (action === 'delete_gallery_image') {
      const removed = Klyra.deleteGalleryItem(store, String(body.galleryId || ''), currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, deletedId: removed.id });
    }

    // Exclusive Creator-Only Global Rules Admin Endpoints
    if (action === 'save_global_rule') {
      const rule = Klyra.saveGlobalRule(store, body.rule || body, currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, {
        ok: true,
        rule,
        globalRules: [...store.globalRules].sort((a, b) => (b.priority || 100) - (a.priority || 100)),
      });
    }

    if (action === 'toggle_global_rule') {
      const rule = Klyra.toggleGlobalRule(store, String(body.ruleId || ''), body.enabled, currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, {
        ok: true,
        rule,
        globalRules: [...store.globalRules].sort((a, b) => (b.priority || 100) - (a.priority || 100)),
      });
    }

    if (action === 'delete_global_rule') {
      const removed = Klyra.deleteGlobalRule(store, String(body.ruleId || ''), currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, {
        ok: true,
        deletedId: removed.id,
        globalRules: [...store.globalRules].sort((a, b) => (b.priority || 100) - (a.priority || 100)),
      });
    }

    return sendJson(res, 400, { error: 'Ação POST desconhecida no KlyraTalk.' });
  } catch (err) {
    const status = Number(err?.statusCode || err?.status || 500);
    return sendJson(res, status >= 400 && status < 600 ? status : 500, {
      error: formatKlyraErrorMessage(err),
    });
  }
};
