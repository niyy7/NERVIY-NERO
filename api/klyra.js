const crypto = require('node:crypto');
const { GoogleGenAI } = require('@google/genai');
const Klyra = require('../lib/klyraCore');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const AppRules = require('../lib/appRulesCore');
const AiVault = require('../lib/aiVaultCore');
const OpenRouterFreePool = require('../lib/openRouterFreePool');
const ScaleRouter = require('../lib/klyraScaleRouter');
const MemoryEvolution = require('../lib/nexusMemoryEvolution');
const StudioFeatures = require('../lib/klyraStudioFeatures');
const VoiceCore = require('../lib/voiceCore');
const { isAuthorized, getCurrentUser, checkSameOrigin } = require('./auth');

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
let cachedAudioAi = null;
function getAudioGeminiClient() {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedAudioAi) {
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAudioAi;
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

let cachedFreePoolModels = OpenRouterFreePool.VERIFIED_FREE_DEFAULTS;
let cachedFreePoolAt = 0;
let freePoolRefreshInFlight = false;

function getCachedFreePoolModels() {
  const now = Date.now();
  if (!freePoolRefreshInFlight && now - cachedFreePoolAt > 10 * 60 * 1000) {
    freePoolRefreshInFlight = true;
    OpenRouterFreePool.getLiveFreeModels()
      .then((list) => {
        if (Array.isArray(list) && list.length) cachedFreePoolModels = list;
        cachedFreePoolAt = Date.now();
      })
      .catch(() => {
        cachedFreePoolAt = Date.now();
      })
      .finally(() => {
        freePoolRefreshInFlight = false;
      });
  }
  return cachedFreePoolModels;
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
      // Avoid duplicating openrouter/free when OpenRouter itself is already present in the pool.
      const alreadyHasSameOpenRouter = candidates.some(
        (c) => (c.headerProviderId === 'openrouter' || c.spec?.id === 'openrouter') && c.model === mappedModel
      );
      if (alreadyHasSameOpenRouter) continue;
      candidates.push({
        spec,
        headerProviderId: 'openrouter',
        apiKey: openrouterResolved.apiKey,
        baseUrl: openrouterSpec.baseUrl.replace(/\/+$/, ''),
        model: mappedModel,
        fallbackModel: 'openrouter/free',
        adultRoleplayEnabled: Boolean(policy.adultRoleplayEnabled),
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
      adultRoleplayEnabled: Boolean(policy.adultRoleplayEnabled),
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
  if (err?.preserveMessage && raw) {
    return raw;
  }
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
    const detail = extracted && !/overloaded|UNAVAILABLE/i.test(extracted) ? ` (${extracted.slice(0, 120)})` : '';
    return `O modelo de IA retornou indisponibilidade temporária${status ? ` [${status}]` : ''}${detail}. Tente novamente em instantes.`;
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|rate limit|quota/i.test(extracted)) {
    return `Limite temporário de uso atingido no provedor [${status || 429}]. Aguarde alguns segundos e tente novamente.`;
  }
  if (status === 404 || /not found|no longer available/i.test(extracted)) {
    return `Modelo de IA indisponível ou removido [${status || 404}]. Ajuste o modelo no Cofre de IA.`;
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

function stripInlineThinkTags(raw) {
  return String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\/?think>/gi, '')
    .trim();
}

async function callSingleVaultCandidate(
  candidate,
  messages,
  systemInstruction,
  temperature = 0.88,
  onDelta = null,
  options = {}
) {
  const { externalSignal = null, retryWithoutReasoning = false } = options;
  const checked = AiVault.isSafeExternalUrl(candidate.baseUrl);
  if (!checked.ok) {
    const err = new Error(checked.error);
    err.statusCode = 400;
    throw err;
  }
  const base = checked.url.replace(/\/+$/, '');
  const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const headers = { 'Content-Type': 'application/json' };
  if (candidate.apiKey) headers.Authorization = `Bearer ${candidate.apiKey}`;
  const isOpenRouter = candidate.spec.id === 'openrouter' || candidate.headerProviderId === 'openrouter';
  if (isOpenRouter) {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://nexus-nero.com/niy';
    headers['X-Title'] = 'NERVIY-NERO · KlyraTalk';
  }

  const wantsStream = typeof onDelta === 'function';
  const modelLower = String(candidate.model || '').toLowerCase();
  const skipPenalties = isOpenRouter && (modelLower.includes('gemma-4') || modelLower.includes('nemotron'));
  const reqBody = {
    model: candidate.model,
    temperature,
    max_tokens: retryWithoutReasoning ? 1100 : 720,
    stream: wantsStream,
    messages: [
      { role: 'system', content: systemInstruction },
      ...messages.slice(-8).map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.text || m.content || '').slice(0, 1800) || '...',
      })),
    ],
  };
  if (!skipPenalties) {
    reqBody.frequency_penalty = 0.65;
    reqBody.presence_penalty = 0.45;
  }
  if (isOpenRouter) {
    // Route to highest-throughput upstream provider for fast ~1s responses.
    reqBody.provider = { sort: 'throughput' };
    // Disable optional reasoning tokens so models emit chat content immediately instead of burning max_tokens thinking.
    if (!retryWithoutReasoning) {
      reqBody.reasoning = { enabled: false, exclude: true };
    } else {
      reqBody.reasoning = { exclude: true };
    }
  }

  // Short 4.5s timeout strictly for headers / first byte; once stream opens, cancel timer so reply finishes smoothly.
  const ac = new AbortController();
  const startedAt = Date.now();
  let timedOut = false;
  let abortedByHedge = false;
  const onExternalAbort = () => {
    abortedByHedge = true;
    ac.abort(new Error('aborted_by_hedge'));
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      const e = new Error('aborted_by_hedge');
      e.abortedByHedge = true;
      throw e;
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const ttfbTimer = setTimeout(() => {
    timedOut = true;
    ac.abort(new Error('timeout'));
  }, 4500);
  const candKey = candidate.key || ScaleRouter.makeCandidateKey(candidate.headerProviderId || candidate.spec.id, candidate.model);
  ScaleRouter.defaultBus.recordRpmHit(candidate.headerProviderId || candidate.spec.id);

  try {
    const r = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(reqBody),
      signal: ac.signal,
    });
    clearTimeout(ttfbTimer);

    const contentType = String(r.headers?.get?.('content-type') || '').toLowerCase();
    const isSseResponse = contentType.includes('text/event-stream');

    if (r.ok && wantsStream && isSseResponse && r.body && typeof r.body.getReader === 'function') {
      const reader = r.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      let reasoningChars = 0;
      let finishReason = '';
      let streamErrObj = null;
      let firstTokenRecorded = false;
      let thinkBuffer = '';
      let insideThink = false;

      const emitVisible = (piece) => {
        if (!piece) return;
        let chunk = piece;
        if (insideThink) {
          thinkBuffer += chunk;
          const closeIdx = thinkBuffer.toLowerCase().indexOf('</think>');
          if (closeIdx === -1) return;
          chunk = thinkBuffer.slice(closeIdx + 8);
          thinkBuffer = '';
          insideThink = false;
        }
        const openIdx = chunk.toLowerCase().indexOf('<think>');
        if (openIdx !== -1) {
          const before = chunk.slice(0, openIdx);
          const rest = chunk.slice(openIdx + 7);
          const closeIdx = rest.toLowerCase().indexOf('</think>');
          if (closeIdx !== -1) {
            chunk = before + rest.slice(closeIdx + 8);
          } else {
            insideThink = true;
            thinkBuffer = rest;
            chunk = before;
          }
        }
        if (!chunk) return;
        if (!firstTokenRecorded) {
          firstTokenRecorded = true;
          ScaleRouter.recordCandidateSuccess(candKey, Date.now() - startedAt);
        }
        fullText += chunk;
        onDelta(chunk, fullText);
      };

      const processLine = (rawLine) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;
        const payloadStr = line.slice(5).trim();
        if (!payloadStr || payloadStr === '[DONE]') return;
        try {
          const parsed = JSON.parse(payloadStr);
          if (parsed?.error?.message) {
            streamErrObj = parsed.error;
            return;
          }
          const choice = parsed?.choices?.[0];
          if (choice?.finish_reason) finishReason = String(choice.finish_reason);
          const rPiece = choice?.delta?.reasoning || choice?.delta?.reasoning_content || choice?.message?.reasoning || '';
          if (rPiece) reasoningChars += String(rPiece).length;
          const delta = choice?.delta?.content ?? choice?.message?.content ?? '';
          if (delta) emitVisible(String(delta));
        } catch {
          // ignore partial SSE line
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const rawLine of lines) processLine(rawLine);
        if (streamErrObj) break;
      }
      if (buffer.trim() && !streamErrObj) processLine(buffer);

      if (streamErrObj && !fullText.trim()) {
        const sErr = new Error(String(streamErrObj.message || 'Erro no stream'));
        sErr.statusCode = Number(streamErrObj.code || 502);
        ScaleRouter.recordCandidateFailure(candKey, sErr);
        throw sErr;
      }

      const cleaned = deduplicateRepeatedLines(stripInlineThinkTags(fullText));
      if (cleaned) {
        if (!firstTokenRecorded) ScaleRouter.recordCandidateSuccess(candKey, Date.now() - startedAt);
        return { text: cleaned, model: candKey, ttftMs: Date.now() - startedAt };
      }
      const diag = finishReason === 'content_filter'
        ? 'Filtro do provedor bloqueou a resposta (content_filter)'
        : (reasoningChars > 0 || finishReason === 'length'
          ? `Modelo gastou tokens pensando sem responder (${finishReason || 'sem texto'})`
          : `Resposta vazia do modelo${finishReason ? ` (${finishReason})` : ''}`);
      const emptyErr = new Error(diag);
      emptyErr.statusCode = 502;
      ScaleRouter.recordCandidateFailure(candKey, emptyErr);
      throw emptyErr;
    }

    const data = await r.json().catch(() => ({}));
    if (r.ok) {
      const msgObj = data?.choices?.[0]?.message || {};
      const finishReason = String(data?.choices?.[0]?.finish_reason || '');
      const text = deduplicateRepeatedLines(stripInlineThinkTags(msgObj.content || ''));
      if (text) {
        ScaleRouter.recordCandidateSuccess(candKey, Date.now() - startedAt);
        if (typeof onDelta === 'function') onDelta(text, text);
        return { text, model: candKey, ttftMs: Date.now() - startedAt };
      }
      const diag = finishReason === 'content_filter'
        ? 'Filtro do provedor bloqueou a resposta (content_filter)'
        : ((msgObj.reasoning || msgObj.reasoning_content || finishReason === 'length')
          ? `Modelo gastou tokens pensando sem responder (${finishReason || 'sem texto'})`
          : `Resposta vazia do modelo${finishReason ? ` (${finishReason})` : ''}`);
      const emptyErr = new Error(diag);
      emptyErr.statusCode = 502;
      ScaleRouter.recordCandidateFailure(candKey, emptyErr);
      throw emptyErr;
    }

    const rawErrMsg = String(data?.error?.message || `HTTP ${r.status}`);
    // If a mandatory-reasoning model rejects `reasoning: { enabled: false }` with 400, retry once cleanly.
    if (r.status === 400 && isOpenRouter && !retryWithoutReasoning && /reasoning/i.test(rawErrMsg)) {
      return await callSingleVaultCandidate(candidate, messages, systemInstruction, temperature, onDelta, {
        externalSignal,
        retryWithoutReasoning: true,
      });
    }
    const err = new Error(rawErrMsg);
    err.statusCode = r.status || 502;
    ScaleRouter.recordCandidateFailure(candKey, err);
    throw err;
  } catch (err) {
    clearTimeout(ttfbTimer);
    if (abortedByHedge) {
      const hedgeErr = new Error('aborted_by_hedge');
      hedgeErr.abortedByHedge = true;
      throw hedgeErr;
    }
    if (timedOut) {
      const timeoutErr = new Error('Timeout de resposta (>4.5s)');
      timeoutErr.statusCode = 504;
      ScaleRouter.recordCandidateFailure(candKey, timeoutErr);
      throw timeoutErr;
    }
    ScaleRouter.recordCandidateFailure(candKey, err);
    throw err;
  } finally {
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

function computeDynamicTemperature({ mode = 'reply', hasLorebook = false, historyLen = 0 } = {}) {
  if (mode === 'continue') return 0.68;
  if (mode === 'regenerate') return 0.96;
  if (hasLorebook) return 0.72;
  if (historyLen <= 2) return 0.86;
  return 0.8;
}

function hasTrailingDuplicateLoop(text) {
  const s = String(text || '');
  if (s.length < 140) return false;
  const tail = s.slice(-70).toLowerCase().replace(/\s+/g, ' ').trim();
  if (tail.length < 24) return false;
  const head = s.slice(0, -70).toLowerCase().replace(/\s+/g, ' ');
  return head.includes(tail);
}

async function callGeminiFastForKlyra(messages, systemInstruction, onDelta = null) {
  const ai = getGeminiClient();
  if (!ai) return null;

  const modelId = 'gemini-helium';
  const recentMessages = messages.slice(-8);
  const inputTurns = recentMessages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    content: String(m.text || m.content || '').slice(0, 1600) || '...',
  }));

  // Prefer modern Interactions API (`store: false`) with `thinking_level: "minimal"` for ~1s fluid streaming.
  // Do NOT pass deprecated `temperature`/`top_p` or tight `max_output_tokens` to gemini-helium.
  if (ai.interactions && typeof ai.interactions.create === 'function') {
    const compactInput = inputTurns
      .map((t) => `${t.role === 'model' ? 'Personagem' : 'Usuário'}: ${t.content}`)
      .join('\n\n');
    const fastSystemInstruction = `${systemInstruction}\n\n[ESTILO POLYBUZZ & VELOCIDADE]: Reaja como uma pessoa real em tempo real (1 a 3 frases curtas + micro-ação em *itálico* e fala natural entre "aspas"). Sem discurso robótico, sem enrolação e sem narrar ações pelo usuário.`;

    const interaction = await ai.interactions.create({
      model: modelId,
      store: false,
      system_instruction: fastSystemInstruction,
      input: compactInput,
      generation_config: {
        thinking_level: 'minimal',
      },
      stream: typeof onDelta === 'function',
    });

    if (typeof onDelta === 'function' && interaction && typeof interaction[Symbol.asyncIterator] === 'function') {
      let full = '';
      for await (const ev of interaction) {
        let piece = '';
        if (ev?.event_type === 'step.delta' && ev?.delta?.type === 'text') {
          piece = ev.delta.text || '';
        } else if (!ev?.event_type && (ev?.delta?.text || ev?.text)) {
          piece = ev?.delta?.text || ev?.text || '';
        }
        if (piece) {
          full += piece;
          if (hasTrailingDuplicateLoop(full)) break;
          onDelta(piece, full);
        }
      }
      const cleaned = deduplicateRepeatedLines(full);
      if (cleaned) return { text: cleaned, model: `gemini:${modelId}` };
    } else {
      const directText = interaction?.output_text
        || interaction?.outputs?.map((o) => o?.text || '').join('')
        || '';
      const cleaned = deduplicateRepeatedLines(directText);
      if (cleaned) {
        if (typeof onDelta === 'function') onDelta(cleaned, cleaned);
        return { text: cleaned, model: `gemini:${modelId}` };
      }
    }
  }

  return null;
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
  lorebooks = [],
  onDelta = null,
}) {
  const recentContextText = (Array.isArray(historyMessages) ? historyMessages : [])
    .slice(-8)
    .map((m) => String(m?.text || ''))
    .join('\n');
  const lorebookEntries = Klyra.matchLorebookEntries(
    lorebooks,
    Array.isArray(character?.lorebookIds) ? character.lorebookIds : [],
    `${recentContextText}\n${scenarioCard?.title || ''}\n${character?.scenario || ''}`
  );
  const baseInstruction = Klyra.buildKlyraSystemInstruction({
    character,
    globalRules,
    memories,
    mode,
    thread,
    scenarioCard,
    lorebookEntries,
  });
  const varietyDirective = ScaleRouter.buildLongConversationVarietyDirective(historyMessages, mode);
  const multiCharDirective = ScaleRouter.buildMultiCharacterSceneDirective(character, thread?.activeSupporting || []);
  const appRulesBlock = AppRules.buildRulesPromptBlock(['all', 'chat', 'klyra']);
  const oocNote = arguments[0]?.oocDirective ? `[INSTRUÇÃO FORA DA CENA (OOC) — SIGA NA PRÓXIMA FALA SEM CITAR]\n${String(arguments[0].oocDirective).slice(0, 400)}` : '';
  const systemInstruction = [appRulesBlock, baseInstruction, multiCharDirective, varietyDirective, oocNote].filter(Boolean).join('\n\n');

  const preset = StudioFeatures.getWritingPreset(thread?.writingPreset);
  const maxRounds = Math.max(8, Math.min(18, Number(thread?.maxRememberedRounds || preset.maxTurnsInContext || 12)));
  const trimmed = (Array.isArray(historyMessages) ? historyMessages : []).slice(-maxRounds);
  const messages = trimmed.map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    text: String(m.text || '').slice(0, 1800) || '...',
  }));

  if (mode === 'continue') {
    messages.push({
      role: 'user',
      text: 'Dê sequência à cena em uma NOVA fala curta, natural e inédita, sem repetir o que já foi escrito.',
    });
  } else if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    messages.push({
      role: 'user',
      text: `Inicie ou dê sequência à cena no papel de ${character.name}.`,
    });
  }

  const temperature = computeDynamicTemperature({
    mode,
    hasLorebook: lorebookEntries.length > 0,
    historyLen: messages.length,
  });

  const adultMode = isAdultCharacter(character);
  const vault = AiVault.readVault();
  const rawProviders = resolveAvailableVaultProviders(vault);
  const liveFreePool = getCachedFreePoolModels();

  // Expand ALL configured providers into UNIQUE model candidates for true multi-AI free+paid load balancing
  const expandedCandidates = [];
  const seenCandidateKeys = new Set();
  for (const provider of rawProviders) {
    const isOpenRouter = provider.spec.id === 'openrouter' || provider.headerProviderId === 'openrouter';
    let models;
    if (isOpenRouter) {
      if (provider.model === 'openrouter/free') {
        // Prefer fast concrete free models ahead of the random openrouter/free meta-router for ~1s responses.
        const concrete = OpenRouterFreePool.buildFallbackCandidates(
          (liveFreePool || []).find((m) => m && m !== 'openrouter/free') || 'nvidia/nemotron-3.5-lightning:free',
          liveFreePool
        );
        models = [...concrete, 'openrouter/free'];
      } else {
        models = OpenRouterFreePool.buildFallbackCandidates(provider.model, liveFreePool);
      }
    } else {
      models = [provider.model, ...(provider.fallbackModel && provider.fallbackModel !== provider.model ? [provider.fallbackModel] : [])];
    }

    models.forEach((mId, idx) => {
      const key = ScaleRouter.makeCandidateKey(provider.headerProviderId || provider.spec.id, mId);
      if (seenCandidateKeys.has(key)) return;
      seenCandidateKeys.add(key);
      expandedCandidates.push({
        ...provider,
        model: mId,
        isPrimaryModel: idx === 0,
        key,
      });
    });
  }

  const rankedCandidates = ScaleRouter.rankCandidates(expandedCandidates, { adultMode });

  let lastUpstreamErr = null;
  let lastFailedKey = '';
  let onlyLocalQuotaBlocked = rawProviders.length > 0;
  let lastLocalQuotaReason = '';
  const failureTrace = [];

  const tryVaultSwarm = async () => {
    const pool = rankedCandidates.slice(0, 5);
    if (!pool.length) return null;

    // Parallel hedged race: starts candidate #1 immediately; if no first token arrives in 1.1s (or on error),
    // launches candidate #2 in parallel so users get ~1s responses instead of waiting sequentially on slow/empty models.
    const result = await new Promise((resolve) => {
      let settled = false;
      let winnerIdx = -1;
      let inFlight = 0;
      let nextIdx = 0;
      let hedgeTimer = null;
      const controllers = new Map();

      const clearHedgeTimer = () => {
        if (hedgeTimer) {
          clearTimeout(hedgeTimer);
          hedgeTimer = null;
        }
      };

      const abortAllExcept = (keepIdx) => {
        for (const [k, ac] of controllers.entries()) {
          if (k !== keepIdx) {
            try { ac.abort(); } catch {}
          }
        }
      };

      const scheduleHedge = () => {
        clearHedgeTimer();
        if (settled || winnerIdx !== -1 || nextIdx >= pool.length || inFlight >= 3) return;
        hedgeTimer = setTimeout(() => {
          hedgeTimer = null;
          if (!settled && winnerIdx === -1) launchNext();
        }, 1100);
      };

      const launchNext = () => {
        while (nextIdx < pool.length) {
          const idx = nextIdx++;
          const candidate = pool[idx];
          const access = AiVault.checkProviderAccessForUser(vault, currentUser, candidate.spec.id);
          if (!access.allowed) {
            if (access.quotaExceeded) {
              lastLocalQuotaReason = access.reason || 'Cota mensal definida pelo Criador atingida.';
            }
            continue;
          }
          onlyLocalQuotaBlocked = false;
          inFlight += 1;
          const ac = new AbortController();
          controllers.set(idx, ac);

          const guardedOnDelta = typeof onDelta === 'function'
            ? (delta, fullText) => {
              if (settled) return;
              if (winnerIdx === -1) {
                winnerIdx = idx;
                clearHedgeTimer();
                abortAllExcept(idx);
              }
              if (winnerIdx !== idx) return;
              onDelta(delta, fullText);
            }
            : null;

          callSingleVaultCandidate(candidate, messages, systemInstruction, temperature, guardedOnDelta, {
            externalSignal: ac.signal,
          })
            .then((res) => {
              inFlight -= 1;
              if (settled) return;
              if (winnerIdx !== -1 && winnerIdx !== idx) return;
              if (res?.text) {
                settled = true;
                winnerIdx = idx;
                clearHedgeTimer();
                abortAllExcept(idx);
                resolve({ res, candidate, idx });
              } else if (winnerIdx === -1) {
                launchNext();
                if (inFlight === 0 && nextIdx >= pool.length && !settled) {
                  settled = true;
                  clearHedgeTimer();
                  resolve(null);
                }
              }
            })
            .catch((err) => {
              inFlight -= 1;
              if (!err?.abortedByHedge) {
                lastUpstreamErr = err;
                lastFailedKey = candidate.key;
                const code = Number(err?.statusCode || err?.status || 0) || 'ERR';
                const shortMsg = String(err?.message || 'falha').replace(/\s+/g, ' ').slice(0, 75);
                failureTrace.push(`${candidate.model} [${code}: ${shortMsg}]`);
              }
              if (settled) return;
              if (winnerIdx === idx) {
                // Winning stream broke mid-flight without completing
                settled = true;
                clearHedgeTimer();
                resolve(null);
                return;
              }
              if (winnerIdx === -1) {
                launchNext();
                if (inFlight === 0 && nextIdx >= pool.length && !settled) {
                  settled = true;
                  clearHedgeTimer();
                  resolve(null);
                }
              }
            });

          scheduleHedge();
          return;
        }

        if (inFlight === 0 && !settled) {
          settled = true;
          clearHedgeTimer();
          resolve(null);
        }
      };

      launchNext();
    });

    if (result?.res?.text) {
      if (currentUser?.id) {
        const estTokens = Math.max(25, Math.ceil((result.res.text.length + systemInstruction.length * 0.15) / 4));
        AiVault.recordProviderUsage(vault, currentUser.id, result.candidate.spec.id, estTokens);
        AiVault.writeVault(vault);
      }
      return {
        ...result.res,
        temperature,
        routedAdultExternal: adultMode,
        failoverAttempts: result.idx,
      };
    }
    return null;
  };

  // 1) ADULT 18+ ROUTE: Multi-provider external AI Vault swarm FIRST (circuit breaker + free/paid balancing)
  if (adultMode) {
    const vaultRes = await tryVaultSwarm();
    if (vaultRes?.text && StudioFeatures.isUsableAiReply(vaultRes.text)) {
      return { ...vaultRes, text: StudioFeatures.sanitizeAiReplyText(vaultRes.text) };
    }

    if (onlyLocalQuotaBlocked && lastLocalQuotaReason) {
      const err = new Error(lastLocalQuotaReason);
      err.statusCode = 429;
      err.preserveMessage = true;
      throw err;
    }

    // Smooth anti-empty rescue: try Gemini fast if available, else contextual local reply (never dead 502)
    try {
      const geminiRescue = await callGeminiFastForKlyra(messages, systemInstruction, onDelta);
      if (geminiRescue?.text && StudioFeatures.isUsableAiReply(geminiRescue.text)) {
        return {
          ...geminiRescue,
          text: StudioFeatures.sanitizeAiReplyText(geminiRescue.text),
          fallbackNotice: 'Modelo externo oscilou; resposta recuperada sem interrupção.',
        };
      }
    } catch {}

    const rescueText = buildContextualKlyraRoleplayReply(character, messages, mode);
    if (typeof onDelta === 'function') onDelta(rescueText, rescueText);
    return {
      text: rescueText,
      model: 'local:contextual-rescue',
      temperature,
      fallbackNotice: rawProviders.length === 0
        ? 'Modo de resgate ativo (adicione um provedor 18+ no Cofre de IA para respostas ainda mais livres).'
        : 'Os modelos externos oscilaram; geramos uma resposta de continuidade para não travar sua cena.',
    };
  }

  // 2) GENERAL / 16- ROUTE: Fast direct streaming via Gemini (`gemini-helium`, thinking_level: minimal)
  try {
    const geminiRes = await callGeminiFastForKlyra(messages, systemInstruction, onDelta);
    if (geminiRes?.text) {
      return { ...geminiRes };
    }
  } catch (err) {
    lastUpstreamErr = err;
    failureTrace.push(`gemini-helium [${Number(err?.statusCode || err?.status || 0) || 'ERR'}]`);
  }

  // 3) FALLBACK: Ranked multi-provider free/paid swarm
  const fallbackRes = await tryVaultSwarm();
  if (fallbackRes?.text) return { ...fallbackRes, fallbackUsed: true };

  if (onlyLocalQuotaBlocked && lastLocalQuotaReason) {
    const err = new Error(lastLocalQuotaReason);
    err.statusCode = 429;
    err.preserveMessage = true;
    throw err;
  }

  const err = new Error(
    failureTrace.length
      ? `Nenhum modelo respondeu agora (${failureTrace.slice(0, 2).join(' • ')}). Tente novamente em alguns segundos.`
      : (lastUpstreamErr ? formatKlyraErrorMessage(lastUpstreamErr) : 'Nenhum modelo de IA respondeu agora. Toque em "Tentar novamente".')
  );
  err.statusCode = 503;
  err.preserveMessage = true;
  throw err;
}

function isAdultCharacter(char) {
  return Boolean(char?.nsfw || char?.category === 'NSFW +18' || char?.category === 'Futas');
}

function canOwnerViewAdult(store, ownerKey) {
  const s = Klyra.getUserSettings(store, ownerKey);
  if (s.ageContested) return false;
  if (s.ageRevalidateAfter && Date.now() > Number(s.ageRevalidateAfter)) return false;
  return Boolean(s.isAdultVerified && s.communityTier === 'adult_18' && !s.pureMode && !s.parentalControl);
}

function getAvailableRealModels() {
  const models = [];
  const vault = AiVault.readVault();
  const providers = resolveAvailableVaultProviders(vault);
  for (const p of providers) {
    models.push({
      id: `${p.spec.id}:${p.model}`,
      provider: p.spec.id,
      providerLabel: p.spec.label || p.spec.id,
      model: p.model,
      available: true,
    });
  }
  if (process.env.GEMINI_API_KEY) {
    models.push({
      id: 'gemini:gemini-helium',
      provider: 'gemini',
      providerLabel: 'Gemini',
      model: 'gemini-helium',
      available: true,
    });
  }
  return models;
}

function trackTurnUsage(store, ownerKey, aiReply, operation = 'chat') {
  if (!aiReply || !aiReply.text) return;
  const modelStr = String(aiReply.model || 'klyra-local');
  const provider = modelStr.includes(':') ? modelStr.split(':')[0] : (modelStr === 'klyra-local-roleplay' ? 'local' : 'ai');
  const tokensApprox = Math.max(15, Math.ceil(String(aiReply.text).length / 4));
  Klyra.recordUsage(store, ownerKey, { model: modelStr, provider, operation, tokensApprox });
}

async function optimizeTextWithRealAi(sourceText, kind = 'bio', characterName = '') {
  const clean = String(sourceText || '').trim().slice(0, 6000);
  if (!clean) {
    const err = new Error('Escreva um rascunho antes de pedir otimização.');
    err.statusCode = 400;
    throw err;
  }
  const sys = kind === 'persona'
    ? 'Você é um editor especializado em fichas de personagens de roleplay em português brasileiro. Reescreva e organize o texto preservando a ideia original, separando personalidade, fala, objetivos e limites em formato claro e natural. Retorne APENAS o texto otimizado, sem explicações extras.'
    : 'Você é um editor de histórias e personagens em português brasileiro. Melhore a clareza, fluidez e impacto emocional desta biografia mantendo todos os fatos originais. Retorne APENAS o texto revisado, sem introduções ou comentários.';
  const userPrompt = characterName ? `Personagem: ${characterName}\n\nTexto original:\n${clean}` : clean;

  const vault = AiVault.readVault();
  const providers = resolveAvailableVaultProviders(vault);
  for (const provider of providers) {
    try {
      const r = await callSingleVaultCandidate(
        provider,
        [{ role: 'user', text: userPrompt }],
        sys,
        0.55,
        null
      );
      if (r?.text) return { text: r.text.trim(), model: r.model || `${provider.spec.id}:${provider.model}` };
    } catch {
      // try next provider
    }
  }

  const ai = getGeminiClient();
  if (ai && ai.interactions && typeof ai.interactions.create === 'function') {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: userPrompt,
      system_instruction: sys,
      store: false,
    });
    const out = String(interaction?.output_text || interaction?.outputs?.[0]?.text || '').trim();
    if (out) return { text: out, model: 'gemini:gemini-helium' };
  }

  const err = new Error('Nenhum provedor de IA externo está configurado no momento para otimização automática.');
  err.statusCode = 503;
  throw err;
}

module.exports = async function klyraHandler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  if (!isAuthorized(req)) {
    return sendJson(res, 401, { error: 'Sessão NEXUS não autorizada.' });
  }
  if (!checkRateLimit(req)) {
    return sendJson(res, 429, { error: 'Limite temporário de requisições do KlyraTalk atingido. Aguarde um instante.' });
  }

  const currentUser = getCurrentUser(req);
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
      const onlyGif = url.searchParams.get('gif') === '1';
      const gender = url.searchParams.get('gender') || 'all';
      const rawTags = String(url.searchParams.get('tags') || '').trim();
      const filterTags = rawTags ? rawTags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8) : [];
      return sendJson(res, 200, {
        ...Klyra.toClientOverview(store, {
          ownerKey,
          viewerUser: currentUser,
          query,
          category,
          includeNsfw,
          feed,
          sortBy,
          onlyGif,
          gender,
          filterTags,
        }),
        aiConfigured: Boolean(resolveAvailableVaultProvider() || process.env.GEMINI_API_KEY),
      });
    }

    if (action === 'ranking') {
      const type = url.searchParams.get('type') === 'creators' ? 'creators' : 'characters';
      const period = String(url.searchParams.get('period') || 'weekly').slice(0, 20);
      const includeNsfw = canOwnerViewAdult(store, ownerKey) && url.searchParams.get('nsfw') !== '0';
      const items = type === 'creators'
        ? Klyra.computeCreatorRankings(store.characters, store, { period, includeNsfw })
        : Klyra.computeCharacterRankings(store.characters, store, { period, includeNsfw });
      return sendJson(res, 200, {
        ok: true,
        type,
        period,
        items,
        formula: type === 'creators'
          ? 'score = soma(personagens) + (seguidores × 2.0)'
          : 'score = (conversas × 1.0) + (favoritos × 4.0) + (comentários × 3.0) + (visualizações × 0.5)',
      });
    }

    if (action === 'events') {
      return sendJson(res, 200, {
        ok: true,
        events: (store.events || []).slice(0, 40),
        bannerConfig: store.bannerConfig || Klyra.DEFAULT_BANNER_CONFIG,
        communityLinks: store.communityLinks || {},
      });
    }

    if (action === 'stories') {
      const allowAdult = canOwnerViewAdult(store, ownerKey);
      const isCreatorAdmin = Klyra.isCreatorGlobalRulesAuthorized(currentUser);
      const viewerId = currentUser?.id || '';
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const stories = (store.stories || []).filter((s) => (
        (s.visibility !== 'private' || (viewerId && s.creatorId === viewerId) || isCreatorAdmin)
        && (!s.nsfw || allowAdult)
        && (!q || `${s.title} ${s.description} ${s.world}`.toLowerCase().includes(q))
      ));
      return sendJson(res, 200, { ok: true, stories });
    }

    if (action === 'lorebooks') {
      const isCreatorAdmin = Klyra.isCreatorGlobalRulesAuthorized(currentUser);
      const viewerId = currentUser?.id || '';
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const lorebooks = (store.lorebooks || []).filter((lb) => (
        (lb.visibility !== 'private' || (viewerId && lb.creatorId === viewerId) || isCreatorAdmin)
        && (!q || `${lb.title} ${lb.description} ${lb.world}`.toLowerCase().includes(q))
      ));
      return sendJson(res, 200, { ok: true, lorebooks });
    }

    if (action === 'notifications') {
      const list = Array.isArray(store.notificationsByOwner?.[ownerKey]) ? store.notificationsByOwner[ownerKey] : [];
      const cat = String(url.searchParams.get('category') || 'all');
      const filtered = cat === 'all' ? list : list.filter((n) => n.category === cat);
      return sendJson(res, 200, {
        ok: true,
        notifications: filtered,
        unreadCount: list.filter((n) => !n.read).length,
      });
    }

    if (action === 'usage') {
      return sendJson(res, 200, {
        ok: true,
        usageSummary: Klyra.getUsageSummary(store, ownerKey),
      });
    }

    if (action === 'models') {
      const models = getAvailableRealModels();
      return sendJson(res, 200, {
        ok: true,
        models,
        imageProviderAvailable: false,
        videoProviderAvailable: false,
      });
    }

    if (action === 'search') {
      const q = String(url.searchParams.get('q') || '').trim();
      const allowAdult = canOwnerViewAdult(store, ownerKey);
      const overview = Klyra.toClientOverview(store, {
        ownerKey,
        viewerUser: currentUser,
        query: q,
        category: 'Popular',
        includeNsfw: allowAdult,
      });
      const rankingPreview = Klyra.computeCharacterRankings(store.characters, store, { period: 'weekly', includeNsfw: allowAdult }).slice(0, 6);
      return sendJson(res, 200, {
        ok: true,
        query: q,
        characters: overview.characters.slice(0, 30),
        stories: overview.stories.filter((s) => !q || `${s.title} ${s.description}`.toLowerCase().includes(q.toLowerCase())).slice(0, 12),
        lorebooks: overview.lorebooks.filter((l) => !q || `${l.title} ${l.description}`.toLowerCase().includes(q.toLowerCase())).slice(0, 12),
        rankingPreview,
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
      if (isAdultCharacter(char) && !canOwnerViewAdult(store, ownerKey)) {
        return sendJson(res, 403, { error: 'Conteúdo restrito a contas verificadas como 18+.', ageRestricted: true });
      }
      const subs = Array.isArray(store.subscriptionsByOwner?.[ownerKey]) ? store.subscriptionsByOwner[ownerKey] : [];
      const blockedIds = Array.isArray(store.blockedByOwner?.[ownerKey]) ? store.blockedByOwner[ownerKey] : [];
      const comments = Array.isArray(store.commentsByChar?.[char.id]) ? store.commentsByChar[char.id] : [];
      const allowAdult = canOwnerViewAdult(store, ownerKey);
      const creatorCharacters = store.characters.filter((c) => (
        c.visibility !== 'private' && c.creatorHandle && char.creatorHandle
        && c.creatorHandle.toLowerCase() === char.creatorHandle.toLowerCase()
        && (allowAdult || !isAdultCharacter(c))
      )).slice(0, 12);
      const relatedCharacters = store.characters.filter((c) => (
        c.id !== char.id && c.visibility !== 'private'
        && (allowAdult || !isAdultCharacter(c))
        && (c.category === char.category || (c.tags || []).some((t) => (char.tags || []).includes(t)))
      )).slice(0, 8);
      const linkedLorebooks = (store.lorebooks || []).filter((lb) => (char.lorebookIds || []).includes(lb.id));
      return sendJson(res, 200, {
        ok: true,
        character: char,
        scenarioCards: Klyra.getCharacterScenarioCards(char, store.gallery),
        comments,
        isSubscribed: subs.some((h) => h.toLowerCase() === String(char.creatorHandle || '').toLowerCase()),
        isBlocked: blockedIds.includes(char.id),
        creatorCharacters,
        relatedCharacters,
        linkedLorebooks,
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
      if (isAdultCharacter(char) && !canOwnerViewAdult(store, ownerKey)) {
        return sendJson(res, 403, { error: 'Conteúdo restrito a contas verificadas como 18+.', ageRestricted: true });
      }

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
        availableModels: getAvailableRealModels(),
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
      const targetMsg = (thread.messages || []).find((m) => m.id === String(body.messageId || ''));
      const removed = Klyra.deleteMessageAt(thread, String(body.messageId || ''));
      if (targetMsg?.role === 'assistant' && typeof Klyra.recordRejectedResponse === 'function') {
        Klyra.recordRejectedResponse(store, {
          characterId: char.id,
          ownerKey,
          reason: 'deleted_reply',
          model: targetMsg.model || '',
        });
      }
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, deletedId: removed.id, thread });
    }

    if (action === 'record_rejection') {
      const charId = String(body.characterId || '');
      if (typeof Klyra.recordRejectedResponse === 'function') {
        Klyra.recordRejectedResponse(store, {
          characterId: charId,
          ownerKey,
          reason: Accounts.sanitizeText(body.reason || 'user_dislike', 48),
          model: Accounts.sanitizeText(body.model || '', 80),
        });
        Klyra.writeKlyraStore(store);
      }
      return sendJson(res, 200, { ok: true });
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
      if (typeof patch.authorsNote === 'string') {
        thread.authorsNote = Accounts.sanitizeMultilineText(patch.authorsNote, 500);
      }
      if (['short', 'balanced', 'novel', 'intense'].includes(patch.writingPreset)) {
        thread.writingPreset = patch.writingPreset;
        if (patch.writingPreset === 'novel') thread.writingMode = 'novel';
        else thread.writingMode = 'chat';
      }
      if (patch.creativity !== undefined) {
        thread.creativity = Math.max(0.2, Math.min(1.2, Number(patch.creativity) || 0.82));
      }
      if (typeof patch.scenarioId === 'string') {
        thread.scenarioId = patch.scenarioId.slice(0, 48);
      }
      if (typeof patch.activePersonaId === 'string') {
        thread.activePersonaId = patch.activePersonaId.slice(0, 48);
        const usNow = Klyra.getUserSettings(store, ownerKey);
        const picked = (usNow.personas || []).find((p) => p && p.id === thread.activePersonaId);
        if (picked) {
          thread.userPersona = {
            name: picked.name,
            traits: [picked.gender, picked.traits].filter(Boolean).join(' · '),
            avatarUrl: picked.avatarUrl || '',
          };
        }
      }
      if (typeof patch.sceneSummary === 'string') {
        thread.sceneSummary = Accounts.sanitizeMultilineText(patch.sceneSummary, 1200);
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

    if (action === 'update_user_settings' || action === 'update_settings') {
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
      if (isAdultCharacter(char) && !canOwnerViewAdult(store, ownerKey)) {
        return sendJson(res, 403, { error: 'Conteúdo restrito a contas verificadas como 18+.', ageRestricted: true });
      }
      const text = Accounts.sanitizeMultilineText(body.text, MAX_MESSAGE_CHARS);
      if (!text) return sendJson(res, 400, { error: 'Digite uma mensagem para enviar.' });
      const ruleCheck = AppRules.checkContentAgainstRules(text, ['all', 'chat', 'klyra'], AppRules.readRulesStore(), {
        isCreator: Accounts.isVerifiedCreatorUser(currentUser),
      });
      if (!ruleCheck.allowed) {
        return sendJson(res, 403, { error: ruleCheck.reason, ruleBlocked: true });
      }

      const turnLockKey = ScaleRouter.createTurnKey(ownerKey, char.id);
      if (!ScaleRouter.defaultBus.acquireLock(turnLockKey)) {
        return sendJson(res, 429, { error: 'Aguarde um instante — sua mensagem anterior ainda está sendo respondida.' });
      }
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const userSettings = Klyra.getUserSettings(store, ownerKey);
      const multiCheck = ScaleRouter.detectSupportingCharacters(
        text,
        char.name,
        thread.activeSupporting || [],
        { catalogNames: store.characters.filter((c) => c.id !== char.id && (!isAdultCharacter(c) || canOwnerViewAdult(store, ownerKey))).map((c) => c.name) }
      );
      thread.activeSupporting = multiCheck.active;

      const oocParsed = StudioFeatures.extractOocInstruction(text);
      const effectiveUserText = oocParsed.text || (oocParsed.ooc ? '(Continue a cena seguindo a nota de direção)' : text);
      if (!oocParsed.ooc) {
        Klyra.appendMessage(thread, 'user', text);
      } else if (oocParsed.text) {
        Klyra.appendMessage(thread, 'user', oocParsed.text);
      }
      char.chatCount = Number(char.chatCount || 0) + 1;
      const cards = Klyra.getCharacterScenarioCards(char, store.gallery);
      const scenarioCard = cards.find((c) => c.id === thread.activeCardId) || cards[0] || null;
      const wantsStream = Boolean(body.stream);

      const recordNexusSignalSafe = (replyText, signalType = 'engagement') => {
        if (!StudioFeatures.isNeroLearningEnabled(userSettings)) return;
        try {
          const evoStore = MemoryEvolution.readEvolutionStore();
          MemoryEvolution.recordKlyraConversationalSignal(evoStore, {
            userText: effectiveUserText,
            replyText,
            signalType,
            adultTier: isAdultCharacter(char) && canOwnerViewAdult(store, ownerKey),
            multiCharacter: Array.isArray(thread.activeSupporting) && thread.activeSupporting.length > 0,
            styleTag: (thread.activeSupporting || []).length > 0
              ? 'multi_character'
              : (thread.writingMode === 'novel' ? 'narrative_novel' : 'action_dialogue'),
          });
          MemoryEvolution.writeEvolutionStore(evoStore);
        } catch {
          // Non-fatal background learning bridge
        }
      };

      if (wantsStream) {
        startSse(res);
        writeSseEvent(res, 'meta', {
          characterId: char.id,
          mode: 'reply',
          activeSupporting: thread.activeSupporting || [],
        });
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
            lorebooks: store.lorebooks || [],
            oocDirective: oocParsed.ooc,
            onDelta: (delta, fullText) => writeSseEvent(res, 'delta', { delta, text: fullText }),
          });
          const safeReplyText = StudioFeatures.sanitizeAiReplyText(aiReply.text);
          const assistantMsg = Klyra.appendMessage(thread, 'assistant', safeReplyText);
          StudioFeatures.ensureMessageVariants(assistantMsg);
          assistantMsg.model = aiReply.model || '';
          thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, text, aiReply.text);
          Klyra.advanceThreadProgress(thread, text, aiReply.text);
          trackTurnUsage(store, ownerKey, aiReply, 'chat');
          recordNexusSignalSafe(aiReply.text, 'engagement');
          Klyra.writeKlyraStore(store);
          writeSseEvent(res, 'done', {
            ok: true,
            character: char,
            thread,
            reply: assistantMsg,
            moodState: thread.moodState,
            activeSupporting: thread.activeSupporting || [],
            model: aiReply.model,
            fallbackNotice: aiReply.fallbackNotice || '',
          });
          return res.end();
        } catch (streamErr) {
          writeSseEvent(res, 'error', { error: formatKlyraErrorMessage(streamErr) });
          return res.end();
        } finally {
          ScaleRouter.defaultBus.releaseLock(turnLockKey);
        }
      }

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
          lorebooks: store.lorebooks || [],
          oocDirective: oocParsed.ooc,
        });
        const safeReplyText = StudioFeatures.sanitizeAiReplyText(aiReply.text);
        const assistantMsg = Klyra.appendMessage(thread, 'assistant', safeReplyText);
        StudioFeatures.ensureMessageVariants(assistantMsg);
        assistantMsg.model = aiReply.model || '';
        thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, text, aiReply.text);
        Klyra.advanceThreadProgress(thread, text, aiReply.text);
        trackTurnUsage(store, ownerKey, aiReply, 'chat');
        recordNexusSignalSafe(aiReply.text, 'engagement');
        Klyra.writeKlyraStore(store);
        return sendJson(res, 200, {
          ok: true,
          character: char,
          thread,
          reply: assistantMsg,
          moodState: thread.moodState,
          activeSupporting: thread.activeSupporting || [],
          model: aiReply.model,
          fallbackNotice: aiReply.fallbackNotice || '',
        });
      } finally {
        ScaleRouter.defaultBus.releaseLock(turnLockKey);
      }
    }

    if (action === 'dismiss_supporting_character') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const key = String(body.supportingKey || '').trim();
      thread.activeSupporting = key === 'all' || !key
        ? []
        : (thread.activeSupporting || []).filter((s) => s && s.key !== key);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread, activeSupporting: thread.activeSupporting });
    }

    if (action === 'regenerate_message') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      if (isAdultCharacter(char) && !canOwnerViewAdult(store, ownerKey)) {
        return sendJson(res, 403, { error: 'Conteúdo restrito a contas verificadas como 18+.', ageRestricted: true });
      }
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const regenTarget = (thread.messages || []).find((m) => m.id === String(body.messageId || ''));
      if (regenTarget?.role === 'assistant' && typeof Klyra.recordRejectedResponse === 'function') {
        Klyra.recordRejectedResponse(store, {
          characterId: char.id,
          ownerKey,
          reason: 'regenerated',
          model: regenTarget.model || '',
        });
        try {
          const us = Klyra.getUserSettings(store, ownerKey);
          if (us.nexusEmotionLearning !== false) {
            const evoStore = MemoryEvolution.readEvolutionStore();
            MemoryEvolution.recordKlyraConversationalSignal(evoStore, {
              signalType: 'regenerated',
              adultTier: isAdultCharacter(char) && canOwnerViewAdult(store, ownerKey),
              multiCharacter: Array.isArray(thread.activeSupporting) && thread.activeSupporting.length > 0,
            });
            MemoryEvolution.writeEvolutionStore(evoStore);
          }
        } catch {}
      }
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
            mode: 'regenerate',
            currentUser,
            thread,
            scenarioCard,
            lorebooks: store.lorebooks || [],
            onDelta: (delta, fullText) => writeSseEvent(res, 'delta', { delta, text: fullText }),
          });
          const assistantMsg = Klyra.appendMessage(thread, 'assistant', aiReply.text);
          assistantMsg.model = aiReply.model || '';
          const lastUserText = [...thread.messages].reverse().find((m) => m.role === 'user')?.text || '';
          thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, lastUserText, aiReply.text);
          trackTurnUsage(store, ownerKey, aiReply, 'regenerate');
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
        lorebooks: store.lorebooks || [],
      });
      const assistantMsg = Klyra.appendMessage(thread, 'assistant', aiReply.text);
      const lastUserText = [...thread.messages].reverse().find((m) => m.role === 'user')?.text || '';
      thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, lastUserText, aiReply.text);
      trackTurnUsage(store, ownerKey, aiReply, 'regenerate');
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
      if (isAdultCharacter(char) && !canOwnerViewAdult(store, ownerKey)) {
        return sendJson(res, 403, { error: 'Conteúdo restrito a contas verificadas como 18+.', ageRestricted: true });
      }
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const lastAssistant = [...thread.messages].reverse().find((m) => m.role === 'assistant');
      const cards = Klyra.getCharacterScenarioCards(char, store.gallery);
      const scenarioCard = cards.find((c) => c.id === thread.activeCardId) || cards[0] || null;
      const wantsStream = Boolean(body.stream);

      const finalizeContinue = (aiReply) => {
        // ALWAYS create a separate new bubble by default (fixes infinite merged chat block bug)
        let updatedMsg;
        if (lastAssistant && body.appendInline === true) {
          lastAssistant.text = `${lastAssistant.text}\n\n${aiReply.text}`;
          lastAssistant.updatedAt = Date.now();
          updatedMsg = lastAssistant;
        } else {
          updatedMsg = Klyra.appendMessage(thread, 'assistant', aiReply.text);
          updatedMsg.model = aiReply.model || '';
        }
        const lastUserText = [...thread.messages].reverse().find((m) => m.role === 'user')?.text || '';
        thread.moodState = Klyra.deriveCharacterMoodTelemetry(thread, lastUserText, aiReply.text);
        Klyra.advanceThreadProgress(thread, '', aiReply.text);
        trackTurnUsage(store, ownerKey, aiReply, 'continue');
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
            lorebooks: store.lorebooks || [],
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
        lorebooks: store.lorebooks || [],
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

    // --- KlyraTalk v4 Endpoints ---
    if (action === 'verify_age') {
      const result = Klyra.verifyUserAge(store, ownerKey, {
        birthDate: body.birthDate,
        preferredCategories: body.preferredCategories,
        acceptedTerms: Boolean(body.acceptedTerms),
      });
      const TTL_MS = 90 * 24 * 60 * 60 * 1000;
      result.settings.ageRevalidateAfter = Date.now() + TTL_MS;
      result.settings.ageUpdatedAt = Date.now();
      result.settings.ageContested = Boolean(result.settings.ageContested);
      if (result.settings.ageContested) {
        result.settings.isAdultVerified = false;
        result.settings.communityTier = 'teen_sfw';
      }
      Klyra.pushNotification(store, ownerKey, {
        category: 'system',
        title: result.isAdult ? 'Verificação de idade concluída' : 'Modo Seguro ativado',
        body: result.isAdult
          ? 'Sua conta está verificada como maior de 18 anos (válido por 90 dias). Você pode ajustar o filtro SFW/18+ nas configurações.'
          : 'Por segurança, o KlyraTalk está configurado exclusivamente no modo SFW leve para você.',
        route: 'discover',
      });
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, {
        ok: true,
        userSettings: result.settings,
        age: result.age,
        isAdult: result.isAdult && !result.settings.ageContested,
      });
    }

    if (action === 'restore_age_profile') {
      const cur = Klyra.getUserSettings(store, ownerKey);
      const ageVerifiedAt = Math.max(0, Number(body.ageVerifiedAt || 0) || 0);
      const ageRevalidateAfter = Math.max(0, Number(body.ageRevalidateAfter || (ageVerifiedAt ? ageVerifiedAt + 90 * 24 * 60 * 60 * 1000 : 0)) || 0);
      const expired = ageVerifiedAt > 0 && ageRevalidateAfter > 0 && Date.now() > ageRevalidateAfter;
      const contested = Boolean(cur.ageContested || body.ageContested);
      const nextAdult = !contested && !expired && Boolean(body.isAdultVerified) && body.communityTier === 'adult_18';
      const next = {
        ...cur,
        ageVerifiedAt: expired ? 0 : ageVerifiedAt,
        ageRevalidateAfter: expired ? 0 : ageRevalidateAfter,
        ageContested: contested,
        isAdultVerified: nextAdult,
        communityTier: nextAdult ? 'adult_18' : 'teen_sfw',
        pureMode: Boolean(body.pureMode),
        preferredCategories: Array.isArray(body.preferredCategories)
          ? body.preferredCategories.slice(0, 12).map((c) => Accounts.sanitizeText(c, 32)).filter(Boolean)
          : (cur.preferredCategories || []),
        theme: ['nexus-cyan', 'violet-dusk', 'slate-dark', 'light'].includes(body.theme) ? body.theme : (cur.theme || 'violet-dusk'),
        language: ['pt-BR', 'en-US', 'es-ES'].includes(body.language) ? body.language : (cur.language || 'pt-BR'),
        ageUpdatedAt: Date.now(),
      };
      if (!store.userSettingsByOwner) store.userSettingsByOwner = {};
      store.userSettingsByOwner[ownerKey] = next;
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, userSettings: next });
    }

    if (action === 'batch_import_characters') {
      const items = Array.isArray(body.items) ? body.items.slice(0, 200) : [];
      if (!items.length) return sendJson(res, 400, { error: 'Nenhum cartão válido enviado no lote.' });
      const allowAdult = canOwnerViewAdult(store, ownerKey);
      const imported = [];
      const skipped = [];
      const existingNames = new Set(
        (store.characters || [])
          .filter((c) => !c.deletedAt)
          .map((c) => `${String(c.name || '').trim().toLowerCase()}|${String(c.avatarUrl || '').trim().toLowerCase()}`)
      );

      for (const raw of items) {
        try {
          const parsed = typeof Klyra.parseImportedCharacterCard === 'function'
            ? Klyra.parseImportedCharacterCard(raw)
            : (raw?.data || raw);
          const name = Accounts.sanitizeText(parsed?.name || '', 48);
          if (!name || name.length < 2) {
            skipped.push({ name: name || 'Sem nome', reason: 'Nome inválido' });
            continue;
          }
          const isNsfw = Boolean(parsed?.nsfw || parsed?.category === 'NSFW +18' || parsed?.category === 'Futas');
          if (isNsfw && !allowAdult) {
            skipped.push({ name, reason: 'Exige verificação 18+' });
            continue;
          }
          const avatarUrl = String(parsed?.avatarUrl || '').trim();
          const dedupKey = `${name.toLowerCase()}|${avatarUrl.toLowerCase()}`;
          if (existingNames.has(dedupKey)) {
            skipped.push({ name, reason: 'Duplicado no catálogo' });
            continue;
          }
          const saved = Klyra.upsertCharacter(store, {
            ...parsed,
            name,
            nsfw: isNsfw,
            visibility: body.visibility === 'private' ? 'private' : (parsed?.visibility || 'public'),
          }, currentUser);
          existingNames.add(dedupKey);
          imported.push(saved);
        } catch (err) {
          skipped.push({ name: String(raw?.name || raw?.data?.name || 'Item'), reason: err.message || 'Falha' });
        }
      }
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, {
        ok: true,
        importedCount: imported.length,
        skippedCount: skipped.length,
        imported,
        skipped: skipped.slice(0, 50),
      });
    }

    if (action === 'save_story') {
      const story = Klyra.upsertStory(store, body.story || body, currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, story });
    }

    if (action === 'delete_story') {
      const removed = Klyra.deleteStory(store, String(body.storyId || ''), currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, deletedId: removed.id });
    }

    if (action === 'save_lorebook') {
      const lorebook = Klyra.upsertLorebook(store, body.lorebook || body, currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, lorebook });
    }

    if (action === 'delete_lorebook') {
      const removed = Klyra.deleteLorebook(store, String(body.lorebookId || ''), currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, deletedId: removed.id });
    }

    if (action === 'save_event') {
      const event = Klyra.upsertEvent(store, body.event || body, currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, event, events: store.events || [] });
    }

    if (action === 'delete_event') {
      const removed = Klyra.deleteEvent(store, String(body.eventId || ''), currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, deletedId: removed?.id || '', events: store.events || [] });
    }

    if (action === 'save_banner') {
      if (!Klyra.isCreatorGlobalRulesAuthorized(currentUser)) {
        return sendJson(res, 403, { error: 'Somente o Criador pode atualizar o banner promocional.' });
      }
      const b = body.banner || body;
      store.bannerConfig = {
        enabled: b.enabled !== false,
        badge: Accounts.sanitizeText(b.badge || 'NOVO', 16),
        title: Accounts.sanitizeText(b.title || 'KlyraTalk Studio', 80),
        subtitle: Accounts.sanitizeText(b.subtitle || '', 120),
        targetRoute: Accounts.sanitizeText(b.targetRoute || 'events', 48),
      };
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, bannerConfig: store.bannerConfig });
    }

    if (action === 'save_community_links') {
      if (!Klyra.isCreatorGlobalRulesAuthorized(currentUser)) {
        return sendJson(res, 403, { error: 'Somente o Criador pode editar links de comunidade.' });
      }
      const links = body.links && typeof body.links === 'object' ? body.links : {};
      const safe = {};
      for (const k of ['discord', 'instagram', 'telegram', 'youtube', 'x']) {
        const val = String(links[k] || '').trim();
        if (val && /^https:\/\//i.test(val)) safe[k] = val.slice(0, 240);
      }
      store.communityLinks = safe;
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, communityLinks: safe });
    }

    if (action === 'mark_notification_read') {
      const id = String(body.notificationId || '');
      const list = Array.isArray(store.notificationsByOwner?.[ownerKey]) ? store.notificationsByOwner[ownerKey] : [];
      const found = list.find((n) => n.id === id);
      if (found) found.read = true;
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, unreadCount: list.filter((n) => !n.read).length });
    }

    if (action === 'mark_all_notifications_read') {
      const list = Array.isArray(store.notificationsByOwner?.[ownerKey]) ? store.notificationsByOwner[ownerKey] : [];
      for (const n of list) n.read = true;
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, unreadCount: 0 });
    }

    if (action === 'daily_checkin') {
      const result = Klyra.performDailyCheckIn(store, ownerKey);
      if (!result.alreadyCheckedIn) {
        Klyra.pushNotification(store, ownerKey, {
          category: 'news',
          title: `Check-in Dia ${result.checkIn.streak}`,
          body: `Você registrou +${result.reward} pontos bônus de atividade no KlyraTalk.`,
          route: 'credits',
        });
      }
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (action === 'optimize_bio') {
      const resAi = await optimizeTextWithRealAi(body.text, body.kind || 'bio', Accounts.sanitizeText(body.name || '', 48));
      Klyra.recordUsage(store, ownerKey, {
        model: resAi.model,
        provider: String(resAi.model || '').split(':')[0] || 'ai',
        operation: 'optimize_bio',
        tokensApprox: Math.max(20, Math.ceil(resAi.text.length / 4)),
      });
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, optimizedText: resAi.text, model: resAi.model });
    }

    if (action === 'import_character') {
      const preview = Klyra.parseImportedCharacterCard(body.card || body);
      if (!body.confirm) {
        return sendJson(res, 200, { ok: true, preview });
      }
      const saved = Klyra.upsertCharacter(store, {
        ...preview,
        ...(body.overrides && typeof body.overrides === 'object' ? body.overrides : {}),
      }, currentUser);
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, character: saved });
    }

    if (action === 'create_group_thread') {
      const ids = Array.isArray(body.characterIds) ? body.characterIds : [];
      const allowAdult = canOwnerViewAdult(store, ownerKey);
      const blockedByAge = ids.some((id) => {
        const c = store.characters.find((x) => x.id === id);
        return c && isAdultCharacter(c) && !allowAdult;
      });
      if (blockedByAge) {
        return sendJson(res, 403, { error: 'Um ou mais personagens selecionados exigem verificação 18+.' });
      }
      const group = Klyra.createGroupThread(store, ownerKey, {
        title: body.title,
        characterIds: ids,
        scenario: body.scenario,
      });
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, group });
    }

    if (action === 'send_group_message') {
      const groupId = String(body.groupId || '');
      const list = Array.isArray(store.groupThreadsByOwner?.[ownerKey]) ? store.groupThreadsByOwner[ownerKey] : [];
      const group = list.find((g) => g.id === groupId);
      if (!group) return sendJson(res, 404, { error: 'Conversa em grupo não encontrada.' });
      const text = Accounts.sanitizeMultilineText(body.text, MAX_MESSAGE_CHARS);
      if (!text) return sendJson(res, 400, { error: 'Digite uma mensagem para o grupo.' });
      const userMsg = {
        id: `gmsg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'user',
        speakerName: Accounts.sanitizeText(currentUser?.displayName || 'Você', 48),
        text,
        createdAt: Date.now(),
      };
      group.messages.push(userMsg);
      const replies = [];
      const allIds = (group.characterIds || []).slice(0, 6);
      const targets = body.nextOnly
        ? [StudioFeatures.pickNextGroupSpeaker(allIds, group.messages, String(body.nextCharacterId || ''))].filter(Boolean)
        : (body.nextCharacterId ? [String(body.nextCharacterId)] : allIds.slice(0, 2));
      for (const cid of targets) {
        const char = store.characters.find((c) => c.id === cid);
        if (!char) continue;
        const historyForChar = group.messages.slice(-14).map((m) => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          text: m.role === 'user' ? m.text : `[${m.speakerName || 'Outro'}]: ${m.text}`,
        }));
        const aiReply = await generateKlyraTurn({
          character: char,
          globalRules: store.globalRules,
          memories: group.scenario ? [`Cenário em grupo: ${group.scenario}`] : [],
          historyMessages: historyForChar,
          mode: 'reply',
          currentUser,
          lorebooks: store.lorebooks || [],
        });
        const rMsg = {
          id: `gmsg_${crypto.randomBytes(4).toString('hex')}`,
          role: 'assistant',
          characterId: char.id,
          speakerName: char.name,
          avatarUrl: char.avatarUrl,
          text: aiReply.text,
          createdAt: Date.now(),
        };
        group.messages.push(rMsg);
        replies.push(rMsg);
        trackTurnUsage(store, ownerKey, aiReply, 'group_chat');
      }
      group.messages = group.messages.slice(-120);
      group.updatedAt = Date.now();
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, group, replies });
    }

    if (action === 'clear_recent_chats') {
      if (!body.confirm) return sendJson(res, 400, { error: 'Confirmação explícita necessária para limpar conversas.' });
      let removedCount = 0;
      for (const [k, t] of Object.entries(store.threads || {})) {
        if (t && t.ownerKey === ownerKey) {
          delete store.threads[k];
          removedCount += 1;
        }
      }
      if (store.groupThreadsByOwner?.[ownerKey]) {
        removedCount += store.groupThreadsByOwner[ownerKey].length;
        store.groupThreadsByOwner[ownerKey] = [];
      }
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, removedCount });
    }

    if (action === 'delete_account_klyra') {
      if (!body.confirm) return sendJson(res, 400, { error: 'Confirmação explícita necessária para excluir os dados da conta.' });
      for (const [k, t] of Object.entries(store.threads || {})) {
        if (t && t.ownerKey === ownerKey) delete store.threads[k];
      }
      delete store.favoritesByOwner?.[ownerKey];
      delete store.subscriptionsByOwner?.[ownerKey];
      delete store.blockedByOwner?.[ownerKey];
      delete store.userSettingsByOwner?.[ownerKey];
      delete store.notificationsByOwner?.[ownerKey];
      delete store.usageRecordsByOwner?.[ownerKey];
      delete store.dailyCheckInByOwner?.[ownerKey];
      delete store.groupThreadsByOwner?.[ownerKey];
      if (currentUser?.id && !Klyra.isCreatorGlobalRulesAuthorized(currentUser)) {
        store.characters = (store.characters || []).filter((c) => c.creatorId !== currentUser.id);
        store.stories = (store.stories || []).filter((s) => s.creatorId !== currentUser.id);
        store.lorebooks = (store.lorebooks || []).filter((l) => l.creatorId !== currentUser.id);
      }
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true });
    }

    if (action === 'generate_image_safe') {
      return sendJson(res, 503, {
        error: 'Nenhum provedor de geração de imagem está configurado no servidor no momento. Use upload ou URLs seguras na Galeria enquanto integra um provedor.',
        providerAvailable: false,
      });
    }

    if (action === 'generate_video_safe') {
      return sendJson(res, 503, {
        error: 'Nenhum provedor de geração de vídeo está configurado no servidor no momento.',
        providerAvailable: false,
      });
    }

    // --- KlyraTalk Studio 14 Competitor Features & NERO Emotional Learning ---
    if (action === 'swipe_variant') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const target = (thread.messages || []).find((m) => m.id === String(body.messageId || '') && m.role === 'assistant');
      if (!target) return sendJson(res, 404, { error: 'Mensagem da IA não encontrada para variação.' });
      const targetIdx = thread.messages.indexOf(target);
      const historyBefore = thread.messages.slice(0, targetIdx);
      const cards = Klyra.getCharacterScenarioCards(char, store.gallery);
      const scenarioCard = cards.find((c) => c.id === thread.activeCardId) || cards[0] || null;
      const aiReply = await generateKlyraTurn({
        character: char,
        globalRules: store.globalRules,
        memories: thread.memories,
        historyMessages: historyBefore,
        mode: 'regenerate',
        currentUser,
        thread,
        scenarioCard,
        lorebooks: store.lorebooks || [],
      });
      const vRes = StudioFeatures.addMessageVariant(target, aiReply.text, { model: aiReply.model });
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread, message: target, ...vRes, fallbackNotice: aiReply.fallbackNotice || '' });
    }

    if (action === 'select_variant') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const target = (thread.messages || []).find((m) => m.id === String(body.messageId || '') && m.role === 'assistant');
      if (!target) return sendJson(res, 404, { error: 'Mensagem não encontrada.' });
      const vRes = StudioFeatures.selectMessageVariant(target, Number(body.variantIdx));
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread, message: target, ...vRes });
    }

    if (action === 'toggle_pin_message') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const pinRes = StudioFeatures.toggleMessagePin(thread, String(body.messageId || ''));
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread, ...pinRes });
    }

    if (action === 'rewind_thread') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const rew = StudioFeatures.rewindThreadToMessage(thread, String(body.messageId || ''), { inclusive: body.inclusive !== false });
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread, ...rew });
    }

    if (action === 'fork_thread') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const srcThread = Klyra.getOrCreateThread(store, ownerKey, char);
      const forked = StudioFeatures.forkThreadFromMessage(srcThread, String(body.messageId || ''), { title: body.title || `Ramo · ${char.name}` });
      store.threads[forked.id] = forked;
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, forkedThread: forked, forkId: forked.id });
    }

    if (action === 'list_forks') {
      const charId = String(body.characterId || '');
      const forks = Object.values(store.threads || {})
        .filter((t) => t && t.ownerKey === ownerKey && t.characterId === charId && String(t.id || '').startsWith('fork_'))
        .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
        .slice(0, 12)
        .map((t) => ({ id: t.id, title: t.title, messageCount: (t.messages || []).length, updatedAt: t.updatedAt }));
      return sendJson(res, 200, { ok: true, forks });
    }

    if (action === 'switch_fork') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const fork = store.threads[String(body.forkId || '')];
      if (!fork || fork.ownerKey !== ownerKey) return sendJson(res, 404, { error: 'Ramificação não encontrada.' });
      const mainKey = `${ownerKey}::${char.id}`;
      const prevMain = store.threads[mainKey];
      if (prevMain && (prevMain.messages || []).length) {
        const backupId = `fork_${Date.now().toString(36)}_bak`;
        store.threads[backupId] = { ...prevMain, id: backupId, title: `Original · ${char.name}` };
      }
      const nextMain = { ...fork, id: mainKey, updatedAt: Date.now() };
      store.threads[mainKey] = nextMain;
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, thread: nextMain });
    }

    if (action === 'search_thread') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const hits = StudioFeatures.searchThreadMessages(thread, String(body.query || ''), 30);
      return sendJson(res, 200, { ok: true, hits });
    }

    if (action === 'summarize_scene') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      let summary = '';
      const ai = getGeminiClient();
      if (ai?.interactions && (thread.messages || []).length > 0) {
        try {
          const transcript = thread.messages.slice(-24).map((m) => `${m.role === 'user' ? 'Usuário' : char.name}: ${String(m.text || '').slice(0, 220)}`).join('\n');
          const r = await ai.interactions.create({
            model: 'gemini-helium',
            store: false,
            system_instruction: 'Resuma em português brasileiro (máx. 4 frases curtas e diretas) o que já aconteceu nesta cena, decisões importantes, clima emocional e onde eles estão agora. Sem títulos ou listas.',
            input: transcript,
            generation_config: { thinking_level: 'low' },
          });
          summary = String(r?.output_text || r?.outputs?.map((o) => o?.text || '').join('') || '').trim().slice(0, 1200);
        } catch {}
      }
      if (!summary) summary = StudioFeatures.buildCompactSummaryFallback(thread);
      thread.sceneSummary = summary;
      thread.sceneSummaryUpdatedAt = Date.now();
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, summary, thread });
    }

    if (action === 'generate_quick_replies') {
      const char = store.characters.find((c) => c.id === String(body.characterId || ''));
      if (!char) return sendJson(res, 404, { error: 'Personagem não encontrado.' });
      const thread = Klyra.getOrCreateThread(store, ownerKey, char);
      const lastBot = [...(thread.messages || [])].reverse().find((m) => m.role === 'assistant');
      const adultOk = isAdultCharacter(char) && canOwnerViewAdult(store, ownerKey);
      const fallbackArgs = { lastBotText: lastBot?.text || '', charName: char.name, mood: thread.moodState?.mood || 'curiosa', adultAllowed: adultOk };
      let suggestions = StudioFeatures.buildContextualQuickReplies(fallbackArgs);
      const ai = getGeminiClient();
      if (ai?.interactions && lastBot?.text && !adultOk) {
        try {
          const r = await ai.interactions.create({
            model: 'gemini-helium',
            store: false,
            system_instruction: 'Gere EXATAMENTE 3 sugestões curtas e naturais de resposta em primeira pessoa do usuário (português brasileiro), misturando fala e micro-ação em *itálico*. Retorne SOMENTE um array JSON de 3 strings curtas (máx. 110 chars cada).',
            input: `Personagem (${char.name}) acabou de dizer:\n${String(lastBot.text).slice(0, 500)}`,
            generation_config: { thinking_level: 'minimal' },
          });
          const raw = String(r?.output_text || r?.outputs?.map((o) => o?.text || '').join('') || '');
          suggestions = StudioFeatures.parseQuickRepliesJson(raw, fallbackArgs);
        } catch {}
      }
      return sendJson(res, 200, { ok: true, suggestions });
    }

    if (action === 'save_persona') {
      const us = Klyra.getUserSettings(store, ownerKey);
      const { list, persona } = StudioFeatures.upsertPersona(us.personas || [], body.persona || {});
      Klyra.updateUserSettings(store, ownerKey, { personas: list });
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, personas: list, persona, userSettings: Klyra.getUserSettings(store, ownerKey) });
    }

    if (action === 'delete_persona') {
      const us = Klyra.getUserSettings(store, ownerKey);
      const list = StudioFeatures.deletePersona(us.personas || [], String(body.personaId || ''));
      Klyra.updateUserSettings(store, ownerKey, { personas: list });
      Klyra.writeKlyraStore(store);
      return sendJson(res, 200, { ok: true, personas: list, userSettings: Klyra.getUserSettings(store, ownerKey) });
    }

    if (action === 'nero_learning_status') {
      const us = Klyra.getUserSettings(store, ownerKey);
      const evo = MemoryEvolution.readEvolutionStore();
      const agg = evo.klyraCollectiveSignals || {};
      return sendJson(res, 200, {
        ok: true,
        enabled: StudioFeatures.isNeroLearningEnabled(us),
        totalSignals: Number(agg.totalSignals || 0),
        positiveSignals: Number(agg.positiveSignals || 0),
        adultTierSignals: Number(agg.adultTierSignals || 0),
        emotionCounts: agg.emotionCounts || {},
        updatedAt: Number(agg.updatedAt || 0),
      });
    }

    if (action === 'nero_sync_all_chats') {
      const us = Klyra.getUserSettings(store, ownerKey);
      if (!StudioFeatures.isNeroLearningEnabled(us)) {
        return sendJson(res, 400, { error: 'Ative primeiro a permissão da IA NERO nas Configurações.' });
      }
      const allowAdult = canOwnerViewAdult(store, ownerKey);
      const evo = MemoryEvolution.readEvolutionStore();
      let threadsScanned = 0;
      let totalPairs = 0;
      let adultSignals = 0;
      for (const th of Object.values(store.threads || {})) {
        if (!th || th.ownerKey !== ownerKey) continue;
        const char = store.characters.find((c) => c.id === th.characterId);
        const scan = StudioFeatures.analyzeThreadForNero(th, {
          isAdultCharacter: Boolean(char && isAdultCharacter(char)),
          adultAllowed: allowAdult,
        });
        threadsScanned += 1;
        totalPairs += scan.pairsAnalyzed;
        adultSignals += scan.adultHits;
        for (const [tone, cnt] of Object.entries(scan.emotionCounts || {})) {
          const capped = Math.min(8, Number(cnt) || 0);
          for (let i = 0; i < capped; i += 1) {
            MemoryEvolution.recordKlyraConversationalSignal(evo, {
              emotionTone: tone,
              adultTier: tone === 'mature_consensual' && allowAdult,
              signalType: 'engagement',
            });
          }
        }
      }
      MemoryEvolution.writeEvolutionStore(evo);
      return sendJson(res, 200, {
        ok: true,
        threadsScanned,
        totalPairs,
        adultSignals,
        totalSignals: Number(evo.klyraCollectiveSignals?.totalSignals || 0),
        emotionCounts: evo.klyraCollectiveSignals?.emotionCounts || {},
      });
    }

    if (action === 'nero_clear_learning') {
      const evo = MemoryEvolution.readEvolutionStore();
      MemoryEvolution.resetKlyraCollectiveSignals(evo);
      MemoryEvolution.writeEvolutionStore(evo);
      return sendJson(res, 200, { ok: true, totalSignals: 0 });
    }

    if (action === 'tts_speech') {
      const cleanText = String(body.text || '').replace(/\*[^*]+\*/g, '').replace(/"/g, '').trim().slice(0, 600);
      if (!cleanText) return sendJson(res, 400, { error: 'Texto vazio para áudio.' });
      const audioAi = getAudioGeminiClient();
      if (!audioAi) return sendJson(res, 200, { ok: true, fallbackBrowser: true });
      const direction = VoiceCore.buildSpeechDirection(
        body.voiceProfileId || body.voice || 'velvet_formal',
        body.rawText || cleanText,
        body.emotion || ''
      );
      const baseVoice = ['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'].includes(body.baseVoice)
        ? body.baseVoice
        : direction.baseVoice;
      const stylePrompt = String(body.stylePrompt || '').trim()
        ? `${String(body.stylePrompt).trim().slice(0, 400)} Emoção atual da frase: ${VoiceCore.EMOTION_STYLE_MAP[direction.emotion] || VoiceCore.EMOTION_STYLE_MAP.neutro}.`
        : direction.style;
      try {
        const ttsRes = await audioAi.interactions.create({
          model: 'gemini-3.8-flash-tts',
          input: [
            {
              type: 'text',
              text: cleanText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: stylePrompt,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'pt-BR',
                voice: baseVoice,
              },
            ],
          },
          store: false,
        });
        const audioData = ttsRes?.output_audio?.data
          || (Array.isArray(ttsRes?.outputs) ? ttsRes.outputs.find((o) => o?.type === 'audio' && o?.data)?.data : '');
        if (audioData) {
          return sendJson(res, 200, {
            ok: true,
            audioBase64: audioData,
            mimeType: 'audio/wav',
            voiceProfileId: direction.voiceId,
            baseVoice,
            emotion: direction.emotion,
          });
        }
      } catch {}
      return sendJson(res, 200, { ok: true, fallbackBrowser: true, voiceProfileId: direction.voiceId, emotion: direction.emotion });
    }

    if (action === 'detect_character_voice') {
      const charName = String(body.name || '').trim().slice(0, 80);
      const charDesc = String(body.description || '').trim().slice(0, 400);
      const imageDataUrl = String(body.imageUrl || body.avatarDataUrl || '').trim();
      const imgMatch = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
      const catalogIds = VoiceCore.CHARACTER_VOICE_CATALOG.map((v) => `${v.id}: ${v.label} (${v.gender}, ${v.desc})`).join('\n');

      const client = getGeminiClient();
      if (client && imgMatch && imgMatch[2].length < 5_000_000) {
        try {
          const mime = imgMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : imgMatch[1].toLowerCase();
          const visionPrompt = `Analise esta imagem de personagem (mesmo se estiver de costas, observe cabelo, cor, formato do traje, emblemas traseiros, acessórios e vibe geral). Nome informado: "${charName || 'não informado'}". Descrição: "${charDesc || 'nenhuma'}".\nEscolha o melhor perfil vocal ORIGINAL deste catálogo:\n${catalogIds}\nResponda APENAS um JSON válido no formato: {"voiceProfileId":"id_exato","visualCue":"breve descricao do que identificou (roupa/cabelo/costas)","confidence":0.85}`;
          const inter = await client.interactions.create({
            model: 'gemini-helium',
            input: [
              { type: 'text', text: visionPrompt },
              { type: 'image', data: imgMatch[2], mime_type: mime },
            ],
            generation_config: { thinking_level: 'low' },
            store: false,
          });
          const outText = (inter?.outputs || []).filter((o) => o.type === 'text' && o.text).map((o) => o.text).join('').trim();
          const jsonMatch = outText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            const picked = VoiceCore.getCharacterVoiceProfile(parsed.voiceProfileId);
            return sendJson(res, 200, {
              ok: true,
              voiceProfileId: picked.id,
              voiceLabel: picked.label,
              baseVoice: picked.baseVoice,
              visualCue: String(parsed.visualCue || 'Identificado pela aparência da foto').slice(0, 140),
              confidence: Math.max(0.5, Math.min(0.99, Number(parsed.confidence) || 0.8)),
              source: 'vision',
            });
          }
        } catch {}
      }

      const fallback = VoiceCore.matchVoiceByVisualCues(`${charName} ${charDesc}`);
      return sendJson(res, 200, {
        ok: true,
        voiceProfileId: fallback.voiceProfile.id,
        voiceLabel: fallback.voiceProfile.label,
        baseVoice: fallback.voiceProfile.baseVoice,
        visualCue: fallback.matchedHints.length
          ? `Arquétipo sugerido por: ${fallback.matchedHints.slice(0, 3).join(', ')}`
          : 'Perfil original recomendado pelo catálogo',
        confidence: fallback.confidence,
        source: 'heuristic',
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
