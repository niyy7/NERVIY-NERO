// Pure logic engine for KlyraTalk's 14 competitor-grade features,
// long-chat performance windowing, navigation deduplication,
// empty-reply sanitization, and NERO emotional/+18 learning helpers.

const crypto = require('node:crypto');

const MAX_SWIPE_VARIANTS = 6;
const MAX_PERSONAS = 12;
const DEFAULT_VISIBLE_MESSAGES = 40;
const MAX_AUTHORS_NOTE_CHARS = 500;
const MAX_MESSAGE_EDIT_CHARS = 6000;
const MAX_SUMMARY_CHARS = 1200;

// Clean single-home navigation definitions (ZERO overlap between bottom bar & drawer extras)
const KLYRA_BOTTOM_TABS = Object.freeze([
  { id: 'discover', label: 'Início', icon: 'home' },
  { id: 'chats', label: 'Conversas', icon: 'chats' },
  { id: 'create', label: 'Criar', icon: 'plus', primary: true },
  { id: 'search', label: 'Explorar', icon: 'compass' },
  { id: 'profile', label: 'Perfil', icon: 'user' },
]);

const KLYRA_DRAWER_EXTRAS = Object.freeze([
  { id: 'studio-image', label: 'Estúdio de Imagem', icon: 'studio-image' },
  { id: 'studio-video', label: 'Estúdio de Vídeo', icon: 'studio-video' },
  { id: 'videos18', label: 'Vídeos 18+', icon: 'videos', adultOnly: true },
  { id: 'events', label: 'Eventos', icon: 'events' },
  { id: 'ranking', label: 'Ranking', icon: 'ranking' },
  { id: 'rules', label: 'Regras Globais', icon: 'rules', creatorOnly: true },
]);

const WRITING_PRESETS = Object.freeze({
  short: {
    id: 'short',
    label: 'Curta & Ágil',
    desc: 'Respostas diretas (1–2 frases vivas), ritmo rápido de celular.',
    directive: 'Responda de forma curta, direta e natural (1 a 2 frases curtas + no máximo 1 micro-ação em *itálico*). Zero enrolação.',
    maxTurnsInContext: 10,
    creativityDefault: 0.72,
  },
  balanced: {
    id: 'balanced',
    label: 'Equilibrada',
    desc: 'Equilíbrio natural entre diálogo falado e expressão corporal.',
    directive: 'Mantenha respostas naturais e expressivas (1 a 2 blocos curtos alternando *ações* sutis e "falas" reais).',
    maxTurnsInContext: 12,
    creativityDefault: 0.82,
  },
  novel: {
    id: 'novel',
    label: 'Romance Longo',
    desc: 'Cenas ricas com subtexto emocional, atmosfera e detalhes.',
    directive: 'Escreva no estilo romance literário (2 a 4 parágrafos bem ritmados com atmosfera sensorial, emoção sutil e diálogo marcante).',
    maxTurnsInContext: 14,
    creativityDefault: 0.88,
  },
  intense: {
    id: 'intense',
    label: 'Criativa / Intensa',
    desc: 'Mais surpresa, iniciativa própria e tensão emocional na cena.',
    directive: 'Traga iniciativa própria, contraste emocional genuíno, detalhes inesperados e ritmo intenso sem repetir clichês.',
    maxTurnsInContext: 12,
    creativityDefault: 0.94,
  },
});

const SCENARIO_PRESETS = Object.freeze([
  {
    id: 'default',
    label: 'Abertura Original',
    shortDesc: 'Primeira cena clássica do personagem.',
    adultOnly: false,
    promptHint: '',
    greetingTemplate: '',
  },
  {
    id: 'casual_coffee',
    label: 'Encontro Casual',
    shortDesc: 'Fim de tarde tranquilo em um café com chuva lá fora.',
    adultOnly: false,
    promptHint: 'Ambientação: café aconchegante ao entardecer com chuva fina na janela. Clima leve, olhar curioso e diálogo próximo.',
    greetingTemplate: '*Apoia o queixo na mão perto da janela embaçada enquanto a chuva cai lá fora, olhando para {{user}} com um meio sorriso.* "Achei que você não ia aparecer hoje. Senta aqui... o que a gente vai aprontar primeiro?"',
  },
  {
    id: 'dramatic_tension',
    label: 'Confronto Tenso',
    shortDesc: 'Um segredo acabou de vir à tona e o silêncio pesa.',
    adultOnly: false,
    promptHint: 'Ambientação: tensão emocional alta, segredo recém-descoberto, pausas curtas e honestidade cortante.',
    greetingTemplate: '*Fecha a porta devagar e fica em silêncio por dois segundos antes de encarar {{user}}.* "Você realmente achou que eu não ia perceber? Fala logo a verdade antes que eu tire minhas próprias conclusões."',
  },
  {
    id: 'mystery_night',
    label: 'Mistério à Noite',
    shortDesc: 'Uma mensagem anônima reuniu vocês dois de madrugada.',
    adultOnly: false,
    promptHint: 'Ambientação: cidade silenciosa de madrugada, suspense leve, cumplicidade e pista misteriosa.',
    greetingTemplate: '*Aproxima o celular com a tela iluminada no escuro, falando em voz baixa.* "Você também recebeu essa mensagem? Alguém está observando a gente... confia em mim e me acompanha?"',
  },
  {
    id: 'romance_rooftop',
    label: 'Noite no Terraço',
    shortDesc: 'Luzes da cidade, vento fresco e clima romântico.',
    adultOnly: false,
    promptHint: 'Ambientação: terraço elevado com luzes da cidade, clima íntimo, afetivo e cheio de subtexto romântico.',
    greetingTemplate: '*Encosta no parapeito observando as luzes da cidade lá embaixo, virando o rosto para {{user}} com um brilho sincero.* "Lá embaixo todo mundo está correndo... mas aqui em cima parece que o tempo parou só pra nós."',
  },
  {
    id: 'mature_afterhours',
    label: 'A Sós · +18',
    shortDesc: 'Clima adulto consensual, provocação e tensão magnética.',
    adultOnly: true,
    promptHint: 'Ambientação: ambiente privado à meia-luz em roleplay adulto consensual (+18). Tensão romântica intensa, voz baixa, proximidade e naturalidade sem clichês.',
    greetingTemplate: '*Diminui a luz do quarto e se aproxima sem pressa, com um olhar atento e provocativo para {{user}}.* "Finalmente ficamos só nós dois. Hoje não tem ninguém atrapalhando... então me diz o que você quer fazer primeiro."',
  },
]);

const SLASH_COMMANDS = Object.freeze([
  { cmd: '/resumir', label: 'Resumir cena', desc: 'Atualiza o resumo automático da conversa' },
  { cmd: '/nota', label: 'Nota da cena', desc: 'Ex.: /nota mais tensão e falas curtas' },
  { cmd: '/continuar', label: 'Continuar', desc: 'Pede nova fala do personagem' },
  { cmd: '/fork', label: 'Ramificar cena', desc: 'Cria uma nova história a partir daqui' },
  { cmd: '/persona', label: 'Trocar persona', desc: 'Abre seletor rápido de identidade' },
  { cmd: '/cena', label: 'Ajustes da cena', desc: 'Abre estilo, cenário e opções do chat' },
]);

function cleanStr(val, maxLen = 400) {
  return String(val ?? '').replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

// ---------------------------------------------------------------------------
// 1. SWIPE / VARIATIONS
// ---------------------------------------------------------------------------
function ensureMessageVariants(msg) {
  if (!msg || typeof msg !== 'object') return msg;
  const baseText = String(msg.text || '');
  if (!Array.isArray(msg.variants) || msg.variants.length === 0) {
    msg.variants = [baseText];
    msg.activeVariantIdx = 0;
  } else {
    msg.variants = msg.variants.slice(0, MAX_SWIPE_VARIANTS).map((v) => String(v ?? ''));
    const idx = Number(msg.activeVariantIdx);
    msg.activeVariantIdx = Number.isFinite(idx) && idx >= 0 && idx < msg.variants.length ? idx : msg.variants.length - 1;
    msg.text = msg.variants[msg.activeVariantIdx];
  }
  return msg;
}

function addMessageVariant(msg, newText, { model = '' } = {}) {
  if (!msg || typeof msg !== 'object') throw new Error('Mensagem inválida.');
  const cleaned = sanitizeAiReplyText(newText);
  if (!cleaned) throw new Error('A variação gerada está vazia.');
  ensureMessageVariants(msg);
  if (msg.variants.length >= MAX_SWIPE_VARIANTS) {
    // Keep variant #0 (original) and replace the oldest non-original slot if full
    msg.variants.splice(1, 1);
  }
  msg.variants.push(cleaned);
  msg.activeVariantIdx = msg.variants.length - 1;
  msg.text = cleaned;
  if (model) msg.model = String(model).slice(0, 64);
  msg.updatedAt = Date.now();
  return {
    text: msg.text,
    activeVariantIdx: msg.activeVariantIdx,
    totalVariants: msg.variants.length,
  };
}

function selectMessageVariant(msg, targetIdx) {
  if (!msg || typeof msg !== 'object') throw new Error('Mensagem inválida.');
  ensureMessageVariants(msg);
  const idx = Number(targetIdx);
  if (!Number.isFinite(idx) || idx < 0 || idx >= msg.variants.length) {
    throw new Error('Índice de variação inválido.');
  }
  msg.activeVariantIdx = idx;
  msg.text = msg.variants[idx];
  msg.updatedAt = Date.now();
  return {
    text: msg.text,
    activeVariantIdx: msg.activeVariantIdx,
    totalVariants: msg.variants.length,
  };
}

// ---------------------------------------------------------------------------
// 2. EDIT & REWIND
// ---------------------------------------------------------------------------
function editMessageText(thread, messageId, nextText) {
  if (!thread || !Array.isArray(thread.messages)) throw new Error('Conversa inválida.');
  const msg = thread.messages.find((m) => m && m.id === String(messageId || ''));
  if (!msg) throw new Error('Mensagem não encontrada.');
  const cleaned = cleanStr(nextText, MAX_MESSAGE_EDIT_CHARS);
  if (!cleaned) throw new Error('O texto da mensagem não pode ficar vazio.');
  if (msg.role === 'assistant') {
    ensureMessageVariants(msg);
    msg.variants[msg.activeVariantIdx] = cleaned;
  }
  msg.text = cleaned;
  msg.editedAt = Date.now();
  thread.updatedAt = Date.now();
  return msg;
}

function rewindThreadToMessage(thread, messageId, { inclusive = true } = {}) {
  if (!thread || !Array.isArray(thread.messages)) throw new Error('Conversa inválida.');
  const idx = thread.messages.findIndex((m) => m && m.id === String(messageId || ''));
  if (idx === -1) throw new Error('Mensagem não encontrada.');
  const keepCount = inclusive ? idx + 1 : idx;
  const removedCount = Math.max(0, thread.messages.length - keepCount);
  thread.messages = thread.messages.slice(0, keepCount);
  thread.updatedAt = Date.now();
  return { keptCount: thread.messages.length, removedCount };
}

// ---------------------------------------------------------------------------
// 3. FORK / BRANCHING
// ---------------------------------------------------------------------------
function forkThreadFromMessage(sourceThread, messageId, { title = '' } = {}) {
  if (!sourceThread || !Array.isArray(sourceThread.messages)) throw new Error('Conversa de origem inválida.');
  const idx = sourceThread.messages.findIndex((m) => m && m.id === String(messageId || ''));
  const endIdx = idx >= 0 ? idx + 1 : sourceThread.messages.length;
  const clonedMessages = sourceThread.messages.slice(0, endIdx).map((m) => ({
    ...m,
    variants: Array.isArray(m.variants) ? [...m.variants] : undefined,
    pinned: Boolean(m.pinned),
  }));
  const now = Date.now();
  const branchId = `fork_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  return {
    ...sourceThread,
    id: branchId,
    title: cleanStr(title || `Ramo · ${sourceThread.title || 'Cena'}`, 80),
    parentThreadId: sourceThread.id || sourceThread.characterId || '',
    forkedFromMessageId: idx >= 0 ? sourceThread.messages[idx].id : '',
    messages: clonedMessages,
    memories: Array.isArray(sourceThread.memories) ? sourceThread.memories.map((mem) => (typeof mem === 'object' ? { ...mem } : mem)) : [],
    activeSupporting: Array.isArray(sourceThread.activeSupporting) ? sourceThread.activeSupporting.map((s) => ({ ...s })) : [],
    sceneSummary: String(sourceThread.sceneSummary || ''),
    authorsNote: String(sourceThread.authorsNote || ''),
    createdAt: now,
    updatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// 4. PINS, IN-CHAT SEARCH & LONG-CHAT WINDOWING
// ---------------------------------------------------------------------------
function toggleMessagePin(thread, messageId) {
  if (!thread || !Array.isArray(thread.messages)) throw new Error('Conversa inválida.');
  const msg = thread.messages.find((m) => m && m.id === String(messageId || ''));
  if (!msg) throw new Error('Mensagem não encontrada.');
  msg.pinned = !msg.pinned;
  thread.updatedAt = Date.now();
  return { messageId: msg.id, pinned: msg.pinned };
}

function getPinnedMessages(thread) {
  const list = Array.isArray(thread?.messages) ? thread.messages : [];
  return list.filter((m) => m && m.pinned);
}

function searchThreadMessages(thread, query, limit = 25) {
  const q = cleanStr(query, 120).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!q) return [];
  const list = Array.isArray(thread?.messages) ? thread.messages : [];
  const hits = [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const m = list[i];
    if (!m?.text) continue;
    const hay = String(m.text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (hay.includes(q)) {
      hits.push({
        id: m.id,
        index: i,
        role: m.role,
        pinned: Boolean(m.pinned),
        snippet: String(m.text).replace(/\s+/g, ' ').trim().slice(0, 140),
        createdAt: m.createdAt || 0,
      });
      if (hits.length >= limit) break;
    }
  }
  return hits;
}

function sliceVisibleMessages(messages = [], visibleLimit = DEFAULT_VISIBLE_MESSAGES) {
  const list = Array.isArray(messages) ? messages : [];
  const limit = Math.max(10, Math.min(2000, Number(visibleLimit) || DEFAULT_VISIBLE_MESSAGES));
  if (list.length <= limit) {
    return { items: list, hiddenCount: 0, startIndex: 0, totalCount: list.length };
  }
  const startIndex = list.length - limit;
  return {
    items: list.slice(startIndex),
    hiddenCount: startIndex,
    startIndex,
    totalCount: list.length,
  };
}

function buildCompactSummaryFallback(thread) {
  const msgs = Array.isArray(thread?.messages) ? thread.messages : [];
  if (msgs.length === 0) return '';
  const pinned = msgs.filter((m) => m?.pinned).slice(-4);
  const older = msgs.slice(0, Math.max(0, msgs.length - 6)).slice(-8);
  const pieces = [];
  if (pinned.length) {
    pieces.push('Pontos fixados: ' + pinned.map((m) => `"${String(m.text).replace(/\s+/g, ' ').slice(0, 80)}"`).join(' | '));
  }
  if (older.length) {
    const turns = older.map((m) => `${m.role === 'user' ? 'Você' : 'Personagem'}: ${String(m.text).replace(/\s+/g, ' ').slice(0, 75)}`);
    pieces.push('Contexto anterior: ' + turns.join(' → '));
  }
  return cleanStr(pieces.join('\n'), MAX_SUMMARY_CHARS);
}

// ---------------------------------------------------------------------------
// 5. WRITING PRESETS & AUTHOR'S NOTE & SCENARIOS
// ---------------------------------------------------------------------------
function getWritingPreset(presetId) {
  return WRITING_PRESETS[String(presetId || 'balanced')] || WRITING_PRESETS.balanced;
}

function buildPresetAndNoteDirective(thread = {}) {
  const preset = getWritingPreset(thread?.writingPreset);
  const lines = [`[ESTILO DE ESCRITA · ${preset.label.toUpperCase()}]\n${preset.directive}`];
  const note = cleanStr(thread?.authorsNote || '', MAX_AUTHORS_NOTE_CHARS);
  if (note) {
    lines.push(`[NOTA DA CENA / DIREÇÃO DO AUTOR — SIGA DISCRETAMENTE]\n${note}`);
  }
  if (thread?.sceneSummary) {
    lines.push(`[RESUMO AUTOMÁTICO DA HISTÓRIA]\n${cleanStr(thread.sceneSummary, MAX_SUMMARY_CHARS)}`);
  }
  const pinnedMsgs = getPinnedMessages(thread).slice(-6);
  if (pinnedMsgs.length) {
    const pinLines = pinnedMsgs.map((m) => `- (${m.role === 'user' ? 'Usuário' : 'Personagem'}) ${cleanStr(m.text, 180)}`).join('\n');
    lines.push(`[MENSAGENS FIXADAS IMPORTANTES]\n${pinLines}`);
  }
  const scenario = SCENARIO_PRESETS.find((s) => s.id === thread?.scenarioId && s.promptHint);
  if (scenario) {
    lines.push(`[CENÁRIO ESCOLHIDO: ${scenario.label}]\n${scenario.promptHint}`);
  }
  return lines.join('\n\n');
}

function listScenariosForTier(adultAllowed = false) {
  return SCENARIO_PRESETS.filter((s) => adultAllowed || !s.adultOnly);
}

// ---------------------------------------------------------------------------
// 6. SLASH COMMANDS & (OOC: ...) PARSER
// ---------------------------------------------------------------------------
function parseSlashCommand(input) {
  const raw = String(input || '').trim();
  if (!raw.startsWith('/')) return null;
  const m = raw.match(/^\/([a-zà-ú_-]+)(?:\s+([\s\S]*))?$/i);
  if (!m) return null;
  const cmd = `/${m[1].toLowerCase()}`;
  const arg = String(m[2] || '').trim();
  const known = SLASH_COMMANDS.find((c) => c.cmd === cmd);
  if (!known) return null;
  return { cmd, arg, meta: known };
}

function extractOocInstruction(input) {
  const raw = String(input || '').trim();
  const m = raw.match(/^\(\s*ooc\s*:\s*([\s\S]+?)\s*\)\s*([\s\S]*)$/i);
  if (!m) return { ooc: '', text: raw };
  return {
    ooc: cleanStr(m[1], 400),
    text: cleanStr(m[2] || '', MAX_MESSAGE_EDIT_CHARS),
  };
}

// ---------------------------------------------------------------------------
// 7. QUICK REPLY SUGGESTIONS
// ---------------------------------------------------------------------------
function buildContextualQuickReplies({ lastBotText = '', charName = 'ela', mood = 'curiosa', adultAllowed = false } = {}) {
  const cleanName = String(charName || 'ela').split('(')[0].trim();
  const lower = String(lastBotText || '').toLowerCase();
  if (adultAllowed && /(beij|perto|toqu|olhar|sussurr|quarto|sozinh|provoc)/i.test(lower)) {
    return [
      `*Me aproximo devagar olhando para ${cleanName}* "Você adora provocar assim, né?"`,
      '"Vem cá... para de fazer charme e me conta o que você quer."',
      '*Seguro seu olhar sem desviar, com um meio sorriso* "Continua."',
    ];
  }
  if (/\?/.test(lastBotText)) {
    return [
      '*Dou um meio sorriso sincero* "Você quer mesmo a resposta honesta?"',
      '"Depende... o que você faria se eu dissesse que sim?"',
      '*Penso por um instante e chego mais perto* "A verdade é mais simples do que parece."',
    ];
  }
  if (/(raiva|tenso|verdade|segredo|perigo|medo)/i.test(lower)) {
    return [
      '*Respiro fundo mantendo o olhar firme* "Pode falar aberto comigo, sem esconder nada."',
      '"Ei, calma... eu estou do seu lado nessa."',
      '*Cruzo os braços curioso* "Tem mais alguma coisa que você não me contou?"',
    ];
  }
  return [
    '*Chego mais perto com um olhar curioso* "Me conta o que você está pensando agora."',
    '*Dou uma risada leve* "Você sempre age assim ou hoje é especial?"',
    `"Vamos mudar um pouco o rumo dessa noite, ${cleanName}?"`,
  ];
}

function parseQuickRepliesJson(rawText, fallbackArgs = {}) {
  try {
    const cleaned = String(rawText || '').replace(/```json|```/gi, '').trim();
    const m = cleaned.match(/\[[\s\S]*\]/);
    if (m) {
      const arr = JSON.parse(m[0]);
      if (Array.isArray(arr)) {
        const list = arr.map((s) => cleanStr(s, 160)).filter((s) => s.length >= 6).slice(0, 3);
        if (list.length === 3) return list;
      }
    }
  } catch {
    // Fallback cleanly below
  }
  return buildContextualQuickReplies(fallbackArgs);
}

// ---------------------------------------------------------------------------
// 8. MULTI-PERSONA LIBRARY
// ---------------------------------------------------------------------------
function normalizePersona(input, existing = null) {
  const name = cleanStr(input?.name, 40);
  if (!name || name.length < 2) throw new Error('Informe um nome para a persona (mín. 2 caracteres).');
  const now = Date.now();
  return {
    id: existing?.id || cleanStr(input?.id, 40) || `per_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    name,
    gender: cleanStr(input?.gender, 24),
    avatarUrl: /^https?:\/\/|^\/|^data:image\//i.test(String(input?.avatarUrl || '')) ? String(input.avatarUrl).slice(0, 120000) : '',
    traits: cleanStr(input?.traits, 360),
    isDefault: Boolean(input?.isDefault),
    updatedAt: now,
  };
}

function upsertPersona(list = [], input) {
  const arr = Array.isArray(list) ? [...list] : [];
  const existingIdx = input?.id ? arr.findIndex((p) => p && p.id === String(input.id)) : -1;
  const item = normalizePersona(input, existingIdx >= 0 ? arr[existingIdx] : null);
  if (item.isDefault) {
    arr.forEach((p) => { if (p) p.isDefault = false; });
  }
  if (existingIdx >= 0) {
    arr[existingIdx] = item;
  } else {
    if (arr.length >= MAX_PERSONAS) {
      throw new Error(`Limite de ${MAX_PERSONAS} personas atingido. Exclua uma antes de criar outra.`);
    }
    arr.unshift(item);
  }
  return { list: arr, persona: item };
}

function deletePersona(list = [], personaId) {
  const arr = Array.isArray(list) ? list : [];
  return arr.filter((p) => p && p.id !== String(personaId || ''));
}

// ---------------------------------------------------------------------------
// 9. GROUP CHAT NEXT-SPEAKER ROTATION
// ---------------------------------------------------------------------------
function pickNextGroupSpeaker(characterIds = [], messages = [], requestedCharId = '') {
  const ids = (Array.isArray(characterIds) ? characterIds : []).filter(Boolean);
  if (!ids.length) return '';
  if (requestedCharId && ids.includes(requestedCharId)) return requestedCharId;
  const lastAssistant = [...(Array.isArray(messages) ? messages : [])].reverse().find((m) => m?.role === 'assistant' && m.characterId);
  if (!lastAssistant) return ids[0];
  const lastIdx = ids.indexOf(lastAssistant.characterId);
  if (lastIdx === -1) return ids[0];
  return ids[(lastIdx + 1) % ids.length];
}

// ---------------------------------------------------------------------------
// 10. EMPTY-REPLY GUARD & SANITIZER
// ---------------------------------------------------------------------------
function sanitizeAiReplyText(rawText) {
  let s = String(rawText || '');
  // Strip leaked chain-of-thought blocks some open-source models emit
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, '');
  s = s.replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '');
  s = s.replace(/^\s*(resposta|assistant|bot)\s*:\s*/i, '');
  s = s.replace(/\u0000/g, '').trim();
  return s;
}

function isUsableAiReply(rawText) {
  const clean = sanitizeAiReplyText(rawText);
  if (clean.length < 4) return false;
  if (/^(erro|error|null|undefined|\.\.\.|none|n\/a)$/i.test(clean)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// 11. NERO EMOTIONAL & +18 LEARNING HELPER (STRICT PII SCRUB + SFW ISOLATION)
// ---------------------------------------------------------------------------
const NERO_SECRET_RE = /AIza[0-9A-Za-z_-]{18,}|sk-[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{16,}|github_pat_[0-9A-Za-z_]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|password\s*[:=]\s*\S+/i;

function scrubTextForNeroSignal(text) {
  const raw = String(text || '');
  if (!raw || NERO_SECRET_RE.test(raw)) return '';
  return raw
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '')
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?\d{4,5}[-\s]?\d{4}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isNeroLearningEnabled(userSettings = {}) {
  if (typeof userSettings?.neroEmotionLearning === 'boolean') return userSettings.neroEmotionLearning;
  if (typeof userSettings?.nexusEmotionLearning === 'boolean') return userSettings.nexusEmotionLearning;
  return true;
}

function analyzeThreadForNero(thread = {}, { isAdultCharacter = false, adultAllowed = false } = {}) {
  const msgs = Array.isArray(thread?.messages) ? thread.messages : [];
  const allowAdultBucket = Boolean(isAdultCharacter && adultAllowed);
  let pairsAnalyzed = 0;
  const emotionCounts = {};
  let adultHits = 0;

  for (let i = 0; i < msgs.length; i += 1) {
    const m = msgs[i];
    if (!m?.text || m.role !== 'assistant') continue;
    const prevUser = i > 0 && msgs[i - 1]?.role === 'user' ? scrubTextForNeroSignal(msgs[i - 1].text) : '';
    const replyClean = scrubTextForNeroSignal(m.text);
    if (!replyClean) continue;
    const combined = `${prevUser} ${replyClean}`.toLowerCase();
    let tone = 'warmth';
    if (allowAdultBucket && /(tes|beij|sensual|corpo|desej|provoc|gost|cama|paix|fogo|gem|intimid)/i.test(combined)) {
      tone = 'mature_consensual';
      adultHits += 1;
    } else if (/(carinh|abraç|fof|cuid|amor|querid|saudad|aconcheg)/i.test(combined)) {
      tone = 'affection';
    } else if (/(haha|kkk|riso|piada|brinc|provoc|sorri)/i.test(combined)) {
      tone = 'playful';
    } else if (/(segred|perigo|raiva|tenso|ciúme|chora|medo|conflit|séri)/i.test(combined)) {
      tone = 'tension';
    } else if (/\?/.test(replyClean)) {
      tone = 'curious';
    } else if (replyClean.length < 180) {
      tone = 'direct';
    }
    emotionCounts[tone] = (emotionCounts[tone] || 0) + 1;
    pairsAnalyzed += 1;
  }

  return {
    pairsAnalyzed,
    emotionCounts,
    adultHits,
    adultBucket: allowAdultBucket,
  };
}

module.exports = {
  MAX_SWIPE_VARIANTS,
  MAX_PERSONAS,
  DEFAULT_VISIBLE_MESSAGES,
  KLYRA_BOTTOM_TABS,
  KLYRA_DRAWER_EXTRAS,
  WRITING_PRESETS,
  SCENARIO_PRESETS,
  SLASH_COMMANDS,
  ensureMessageVariants,
  addMessageVariant,
  selectMessageVariant,
  editMessageText,
  rewindThreadToMessage,
  forkThreadFromMessage,
  toggleMessagePin,
  getPinnedMessages,
  searchThreadMessages,
  sliceVisibleMessages,
  buildCompactSummaryFallback,
  getWritingPreset,
  buildPresetAndNoteDirective,
  listScenariosForTier,
  parseSlashCommand,
  extractOocInstruction,
  buildContextualQuickReplies,
  parseQuickRepliesJson,
  normalizePersona,
  upsertPersona,
  deletePersona,
  pickNextGroupSpeaker,
  sanitizeAiReplyText,
  isUsableAiReply,
  scrubTextForNeroSignal,
  isNeroLearningEnabled,
  analyzeThreadForNero,
};
