const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
const EVOLUTION_STORE_FILE = path.join(DATA_DIR, 'nexus-memory-evolution.json');

const VALID_MEMORY_SCOPES = new Set(['preference', 'project', 'task', 'knowledge']);

const SECRET_DETECTION_PATTERNS = [
  /AIza[0-9A-Za-z_-]{18,}/,
  /sk-[0-9A-Za-z_-]{16,}/,
  /ghp_[0-9A-Za-z]{16,}/,
  /github_pat_[0-9A-Za-z_]{16,}/,
  /hf_[0-9A-Za-z]{16,}/,
  /nvapi-[0-9A-Za-z_-]{16,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(password|senha|secret|api_key|apikey|token_secreto)\s*[:=]\s*\S{6,}/i,
];

function containsSecretOrCredential(text) {
  const raw = String(text || '');
  return SECRET_DETECTION_PATTERNS.some((re) => re.test(raw));
}

function defaultStore() {
  return {
    memories: [],
    skills: [
      {
        id: 'sk_blender_visual_loop',
        name: 'Loop Visual Blender PBR',
        category: '3D / Blender',
        triggerPattern: 'blender|espada|nave|pbr|cena 3d',
        steps: [
          'Criar coleção e geometria base via Bridge',
          'Aplicar bevel + PBR Principled BSDF',
          'Capturar viewport e validar proporções',
        ],
        createdBy: 'system',
        successCount: 0,
        failCount: 0,
        updatedAt: Date.now(),
      },
      {
        id: 'sk_strategic_debug',
        name: 'Diagnóstico Raiz Multi-Etapas',
        category: 'Engenharia',
        triggerPattern: 'bug|erro|falha|500|403|latencia',
        steps: [
          'Reproduzir e isolar entrada/rota afetada',
          'Confirmar hipótese com logs ou testes',
          'Aplicar correção mínima reversível e validar',
        ],
        createdBy: 'system',
        successCount: 0,
        failCount: 0,
        updatedAt: Date.now(),
      },
    ],
    evaluations: [],
    experiments: [],
    collectiveInsights: [],
    klyraCollectiveSignals: {
      totalSignals: 0,
      positiveSignals: 0,
      negativeSignals: 0,
      adultTierSignals: 0,
      emotionCounts: {},
      styleCounts: {},
      multiCharacterSignals: 0,
      updatedAt: 0,
    },
  };
}

function readEvolutionStore(filePath = EVOLUTION_STORE_FILE) {
  try {
    if (!fs.existsSync(filePath)) return defaultStore();
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const base = defaultStore();
    return {
      memories: Array.isArray(parsed?.memories) ? parsed.memories : [],
      skills: Array.isArray(parsed?.skills) && parsed.skills.length ? parsed.skills : base.skills,
      evaluations: Array.isArray(parsed?.evaluations) ? parsed.evaluations : [],
      experiments: Array.isArray(parsed?.experiments) ? parsed.experiments : [],
      collectiveInsights: Array.isArray(parsed?.collectiveInsights) ? parsed.collectiveInsights : [],
      klyraCollectiveSignals: parsed?.klyraCollectiveSignals && typeof parsed.klyraCollectiveSignals === 'object'
        ? { ...base.klyraCollectiveSignals, ...parsed.klyraCollectiveSignals }
        : base.klyraCollectiveSignals,
    };
  } catch {
    return defaultStore();
  }
}

function writeEvolutionStore(store, filePath = EVOLUTION_STORE_FILE) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf8');
  return store;
}

function scrubCollectivePii(text) {
  let clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (containsSecretOrCredential(clean)) return '';
  clean = clean
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email-removido]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[ip-removido]')
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?\d{4,5}[-\s]?\d{4}\b/g, '[contato-removido]');
  return clean.slice(0, 320);
}

function extractTopicKeywords(text) {
  const stopWords = new Set([
    'para', 'como', 'isso', 'essa', 'esse', 'aqui', 'voce', 'você', 'com', 'uma', 'uns', 'que',
    'por', 'sobre', 'mais', 'menos', 'onde', 'quando', 'qual', 'quais', 'tudo', 'bem', 'pode',
    'fazer', 'quero', 'preciso', 'ola', 'olá', 'oi', 'meu', 'minha', 'seu', 'sua', 'the', 'and',
  ]);
  return [...new Set(
    String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w))
  )].slice(0, 10);
}

function recordCollectiveInteraction(store, payload = {}) {
  if (!store || typeof store !== 'object') return null;
  if (!Array.isArray(store.collectiveInsights)) store.collectiveInsights = [];
  const promptClean = scrubCollectivePii(payload.prompt || '');
  const takeawayClean = scrubCollectivePii(payload.takeaway || payload.reply || '');
  if (!promptClean || promptClean.length < 4 || !takeawayClean || takeawayClean.length < 12) {
    return null;
  }
  const keywords = extractTopicKeywords(`${promptClean} ${takeawayClean}`);
  if (keywords.length === 0) return null;

  const intentMode = String(payload.intentMode || 'conversational').slice(0, 40);
  const deltaScore = payload.rating === 'down' ? -2 : (payload.rating === 'up' ? 2 : 1);
  const now = Date.now();

  const existing = store.collectiveInsights.find((item) => {
    if (!item || item.intentMode !== intentMode) return false;
    const overlap = (item.keywords || []).filter((k) => keywords.includes(k)).length;
    return overlap >= Math.min(3, Math.max(2, Math.floor(keywords.length / 2)));
  });

  if (existing) {
    existing.score = Math.max(-5, Math.min(100, Number(existing.score || 1) + deltaScore));
    existing.interactions = Number(existing.interactions || 1) + 1;
    existing.keywords = [...new Set([...(existing.keywords || []), ...keywords])].slice(0, 12);
    if (payload.rating !== 'down' && takeawayClean.length > (existing.takeaway || '').length * 0.65) {
      existing.takeaway = takeawayClean;
    }
    existing.model = String(payload.model || existing.model || 'nexus').slice(0, 64);
    existing.updatedAt = now;
    return existing;
  }

  const entry = {
    id: `col_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    intentMode,
    keywords,
    topic: promptClean.slice(0, 110),
    takeaway: takeawayClean.slice(0, 260),
    model: String(payload.model || 'nexus').slice(0, 64),
    score: Math.max(1, deltaScore),
    interactions: 1,
    createdAt: now,
    updatedAt: now,
  };
  store.collectiveInsights.unshift(entry);
  store.collectiveInsights = store.collectiveInsights
    .filter((i) => Number(i.score || 0) > -3)
    .slice(0, 240);
  return entry;
}

function buildCollectiveIntelligenceInsights(store, queryText = '', limit = 5) {
  const list = Array.isArray(store?.collectiveInsights) ? store.collectiveInsights : [];
  if (list.length === 0) return [];
  const qKeywords = extractTopicKeywords(queryText);
  return list
    .filter((item) => item && Number(item.score || 0) >= 1 && item.takeaway)
    .map((item) => {
      const overlap = qKeywords.length
        ? (item.keywords || []).filter((k) => qKeywords.includes(k)).length
        : 0;
      const rank = overlap * 10 + Math.min(20, Number(item.score || 1) * 2) + Math.min(10, Number(item.interactions || 1));
      return { item, overlap, rank };
    })
    .filter((entry) => qKeywords.length === 0 || entry.overlap > 0 || Number(entry.item.score || 0) >= 2)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit)
    .map(({ item }) => ({
      intentMode: item.intentMode,
      topic: item.topic,
      takeaway: item.takeaway,
      score: item.score,
      interactions: item.interactions,
    }));
}

function upsertMemoryEntry(store, ownerId, payload) {
  const scope = String(payload?.scope || 'preference').toLowerCase();
  if (!VALID_MEMORY_SCOPES.has(scope)) {
    throw new Error('Escopo de memória inválido. Use preference, project, task ou knowledge.');
  }
  const title = String(payload?.title || '').trim().slice(0, 120);
  const content = String(payload?.content || '').trim().slice(0, 1800);
  if (!title || !content) {
    throw new Error('Título e conteúdo são obrigatórios para salvar memória.');
  }
  if (containsSecretOrCredential(title) || containsSecretOrCredential(content)) {
    throw new Error('Bloqueado por segurança: nunca armazene senhas, tokens ou chaves de API na memória.');
  }
  const now = Date.now();
  const existingId = String(payload?.id || '').trim();
  if (existingId) {
    const idx = store.memories.findIndex((m) => m.id === existingId && m.ownerId === ownerId);
    if (idx >= 0) {
      store.memories[idx] = {
        ...store.memories[idx],
        scope,
        title,
        content,
        tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 6).map((t) => String(t).slice(0, 28)) : store.memories[idx].tags,
        updatedAt: now,
      };
      return store.memories[idx];
    }
  }

  const record = {
    id: `mem_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    ownerId: String(ownerId || 'anonymous'),
    scope,
    title,
    content,
    tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 6).map((t) => String(t).slice(0, 28)) : [],
    createdAt: now,
    updatedAt: now,
  };
  store.memories.unshift(record);
  store.memories = store.memories.slice(0, 300);
  return record;
}

function deleteMemoryEntry(store, ownerId, memoryId, isCreator = false) {
  const before = store.memories.length;
  store.memories = store.memories.filter((m) => !(m.id === memoryId && (m.ownerId === ownerId || isCreator)));
  return store.memories.length < before;
}

function saveSkillRecipe(store, ownerId, payload) {
  const name = String(payload?.name || '').trim().slice(0, 80);
  const category = String(payload?.category || 'Geral').trim().slice(0, 40);
  const triggerPattern = String(payload?.triggerPattern || '').trim().slice(0, 140);
  const steps = Array.isArray(payload?.steps)
    ? payload.steps.map((s) => String(s || '').trim().slice(0, 220)).filter(Boolean).slice(0, 10)
    : [];
  if (!name || steps.length === 0) {
    throw new Error('Informe nome e ao menos 1 etapa para salvar uma Skill reutilizável.');
  }
  if (containsSecretOrCredential(name) || steps.some(containsSecretOrCredential)) {
    throw new Error('Bloqueado por segurança: Skills não podem conter segredos ou chaves.');
  }
  const now = Date.now();
  const id = String(payload?.id || '').trim() || `sk_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const idx = store.skills.findIndex((s) => s.id === id);
  const entry = {
    id,
    name,
    category,
    triggerPattern,
    steps,
    createdBy: String(ownerId || 'creator'),
    successCount: idx >= 0 ? store.skills[idx].successCount : 0,
    failCount: idx >= 0 ? store.skills[idx].failCount : 0,
    updatedAt: now,
  };
  if (idx >= 0) store.skills[idx] = entry;
  else store.skills.unshift(entry);
  return entry;
}

function recordSelfEvaluation(store, ownerId, payload) {
  const rating = payload?.rating === 'down' ? 'down' : 'up';
  const note = String(payload?.note || '').trim().slice(0, 400);
  if (containsSecretOrCredential(note)) {
    throw new Error('Comentário bloqueado por conter possível credencial.');
  }
  const entry = {
    id: `eval_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    ownerId: String(ownerId || 'anonymous'),
    messageId: payload?.messageId ? String(payload.messageId).slice(0, 80) : null,
    taskId: payload?.taskId ? String(payload.taskId).slice(0, 80) : null,
    model: String(payload?.model || 'unknown').slice(0, 80),
    intentMode: String(payload?.intentMode || 'conversational').slice(0, 40),
    rating,
    note,
    createdAt: Date.now(),
  };
  store.evaluations.unshift(entry);
  store.evaluations = store.evaluations.slice(0, 300);

  if (payload?.skillId) {
    const sk = store.skills.find((s) => s.id === payload.skillId);
    if (sk) {
      if (rating === 'up') sk.successCount += 1;
      else sk.failCount += 1;
    }
  }
  if (payload?.promptSnippet || payload?.replySnippet || note) {
    recordCollectiveInteraction(store, {
      prompt: payload.promptSnippet || note,
      takeaway: payload.replySnippet || note,
      intentMode: entry.intentMode,
      model: entry.model,
      rating,
    });
  }
  return entry;
}

function createExperimentTrial(store, ownerId, payload) {
  const name = String(payload?.name || '').trim().slice(0, 100);
  const hypothesis = String(payload?.hypothesis || '').trim().slice(0, 320);
  const baselineConfig = String(payload?.baselineConfig || 'Padrão atual').trim().slice(0, 240);
  const candidateConfig = String(payload?.candidateConfig || '').trim().slice(0, 240);
  if (!name || !candidateConfig) {
    throw new Error('Nome do experimento e configuração candidata são obrigatórios.');
  }
  const exp = {
    id: `exp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    ownerId: String(ownerId || 'creator'),
    name,
    hypothesis,
    baselineConfig,
    candidateConfig,
    status: 'testing',
    baselineScore: null,
    candidateScore: null,
    promoted: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  store.experiments.unshift(exp);
  store.experiments = store.experiments.slice(0, 100);
  return exp;
}

function promoteExperimentTrial(store, expId, promote = true) {
  const exp = store.experiments.find((e) => e.id === expId);
  if (!exp) throw new Error('Experimento não encontrado.');
  exp.promoted = Boolean(promote);
  exp.status = promote ? 'promoted' : 'discarded';
  exp.updatedAt = Date.now();
  return exp;
}

function buildUserMemoryContext(store, ownerId, limit = 12) {
  return (store.memories || [])
    .filter((m) => m.ownerId === ownerId)
    .slice(0, limit)
    .map((m) => ({
      category: m.scope,
      text: `${m.title}: ${m.content}`,
    }));
}

function getEvolutionSummary(store, ownerId, isCreator = false) {
  const userMemories = (store.memories || []).filter((m) => isCreator || m.ownerId === ownerId);
  const userEvals = (store.evaluations || []).filter((e) => isCreator || e.ownerId === ownerId);
  const positiveCount = userEvals.filter((e) => e.rating === 'up').length;
  const negativeCount = userEvals.filter((e) => e.rating === 'down').length;
  const collectiveInsights = (store.collectiveInsights || []).slice(0, isCreator ? 30 : 8).map((c) => ({
    id: c.id,
    intentMode: c.intentMode,
    topic: c.topic,
    takeaway: c.takeaway,
    score: c.score,
    interactions: c.interactions,
    updatedAt: c.updatedAt,
  }));
  return {
    weightTrainingSupported: false,
    evolutionHonestNote: 'O NEXUS aprende continuamente com avaliações reais e memória contextual coletiva anonimizada (sem dados pessoais ou senhas) — sem treinar pesos internos.',
    memories: userMemories,
    skills: store.skills || [],
    evaluations: userEvals,
    experiments: store.experiments || [],
    collectiveInsights,
    metrics: {
      totalMemories: userMemories.length,
      totalSkills: (store.skills || []).length,
      totalEvaluations: userEvals.length,
      totalCollectiveInsights: (store.collectiveInsights || []).length,
      positiveRatePct: userEvals.length > 0 ? Math.round((positiveCount / userEvals.length) * 100) : null,
      positiveCount,
      negativeCount,
    },
  };
}

const KLYRA_EMOTION_MAP = {
  affection: 'carinho e acolhimento',
  playful: 'humor leve e provocação saudável',
  tension: 'tensão dramática e expectativa',
  curious: 'curiosidade e perguntas abertas',
  warmth: 'empatia e proximidade humana',
  direct: 'objetividade natural sem enrolação',
  drama: 'intensidade emocional para cenas/roteiros',
  mature_consensual: 'tom maduro/intenso consensual (somente contas 18+)',
};

function classifyKlyraEmotionTone(userText = '', replyText = '', isAdultTier = false) {
  const txt = `${userText} ${replyText}`.toLowerCase();
  if (isAdultTier && /(tes|beij|sensual|corpo|desej|provoc|gost|cama|paix|fogo|gem|intimid)/i.test(txt)) {
    return 'mature_consensual';
  }
  if (/(carinh|abraç|fof|cuid|amor|querid|saudad|aconcheg)/i.test(txt)) return 'affection';
  if (/(haha|kkk|riso|piada|brinc|provoc|zoeir|sorri)/i.test(txt)) return 'playful';
  if (/(segred|perigo|raiva|tenso|ciúme|chora|medo|conflit|séri)/i.test(txt)) return 'tension';
  if (/\?/.test(String(replyText || ''))) return 'curious';
  if (String(replyText || '').length < 180) return 'direct';
  return 'warmth';
}

// Strictly anonymized collective learning signal from KlyraTalk chats:
// NEVER stores user emails, IDs, credentials, or verbatim private message text.
function recordKlyraConversationalSignal(store, payload = {}) {
  if (!store || typeof store !== 'object') return null;
  if (!store.klyraCollectiveSignals || typeof store.klyraCollectiveSignals !== 'object') {
    store.klyraCollectiveSignals = defaultStore().klyraCollectiveSignals;
  }
  const agg = store.klyraCollectiveSignals;
  const adultTier = Boolean(payload.adultTier);
  const rawEmotion = String(payload.emotionTone || '').trim()
    || classifyKlyraEmotionTone(payload.userText, payload.replyText, adultTier);
  const emotionTone = (rawEmotion === 'mature_consensual' && !adultTier) ? 'tension' : (KLYRA_EMOTION_MAP[rawEmotion] ? rawEmotion : 'warmth');
  const styleTag = ['short_natural', 'action_dialogue', 'multi_character', 'narrative_novel'].includes(payload.styleTag)
    ? payload.styleTag
    : (payload.multiCharacter ? 'multi_character' : 'action_dialogue');
  const signalType = ['up', 'down', 'regenerated', 'engagement'].includes(payload.signalType)
    ? payload.signalType
    : 'engagement';

  agg.totalSignals = Number(agg.totalSignals || 0) + 1;
  if (signalType === 'down' || signalType === 'regenerated') {
    agg.negativeSignals = Number(agg.negativeSignals || 0) + 1;
  } else {
    agg.positiveSignals = Number(agg.positiveSignals || 0) + 1;
  }
  if (adultTier) agg.adultTierSignals = Number(agg.adultTierSignals || 0) + 1;
  if (payload.multiCharacter) agg.multiCharacterSignals = Number(agg.multiCharacterSignals || 0) + 1;
  agg.emotionCounts = agg.emotionCounts && typeof agg.emotionCounts === 'object' ? agg.emotionCounts : {};
  agg.styleCounts = agg.styleCounts && typeof agg.styleCounts === 'object' ? agg.styleCounts : {};
  agg.emotionCounts[emotionTone] = Number(agg.emotionCounts[emotionTone] || 0) + 1;
  agg.styleCounts[styleTag] = Number(agg.styleCounts[styleTag] || 0) + 1;
  agg.updatedAt = Date.now();

  const isPositive = signalType !== 'down' && signalType !== 'regenerated';
  if (isPositive && emotionTone !== 'mature_consensual') {
    const label = KLYRA_EMOTION_MAP[emotionTone] || emotionTone;
    const styleDesc = styleTag === 'multi_character'
      ? 'alternar falas claras de múltiplos personagens com reações distintas'
      : (styleTag === 'narrative_novel' ? 'construir tensão e detalhes sensoriais curtos' : 'puxar assunto com naturalidade e perguntas abertas');
    recordCollectiveInteraction(store, {
      intentMode: 'klyra_social_style',
      prompt: `estilo conversa natural script ${emotionTone} ${styleTag}`,
      takeaway: `Padrão aprovado no KlyraTalk: combinar ${label} com ${styleDesc} mantém a conversa viva e melhora roteiros/scripts.`,
      rating: signalType === 'up' ? 'up' : 'neutral',
      model: 'klyra-signal-agg',
    });
  }

  return {
    recorded: true,
    emotionTone,
    styleTag,
    signalType,
    adultTier,
    totalSignals: agg.totalSignals,
  };
}

function buildKlyraStyleInsightsForNexus(store, { isAdultVerified = false, pureMode = false } = {}) {
  const agg = store?.klyraCollectiveSignals;
  if (!agg || Number(agg.totalSignals || 0) === 0) return '';

  const allowAdultTone = Boolean(isAdultVerified && !pureMode);
  const topEmotions = Object.entries(agg.emotionCounts || {})
    .filter(([k]) => allowAdultTone || k !== 'mature_consensual')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => KLYRA_EMOTION_MAP[k] || k);

  const topStyles = Object.entries(agg.styleCounts || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => {
      if (k === 'multi_character') return 'diálogo multi-personagem contrastado';
      if (k === 'narrative_novel') return 'narrativa expressiva';
      if (k === 'short_natural') return 'respostas curtas diretas';
      return 'ação sutil + fala natural';
    });

  const approvalRate = agg.totalSignals > 0
    ? Math.round(((agg.positiveSignals || 0) / agg.totalSignals) * 100)
    : 0;

  return [
    '[INTELIGÊNCIA EMOCIONAL · KLYRATALK → NERO]',
    `Base anônima agregada: ${agg.totalSignals} interações analisadas (engajamento positivo: ${approvalRate}%).`,
    topEmotions.length ? `Tons emocionais com maior conexão: ${topEmotions.join('; ')}.` : '',
    topStyles.length ? `Ritmos preferidos pelos usuários: ${topStyles.join(' + ')}.` : '',
    allowAdultTone && Number(agg.adultTierSignals || 0) > 0
      ? `Modo +18 verificado: ${agg.adultTierSignals} sinais de tensão/romance adulto isolados e disponíveis.`
      : '',
    'Aplique esses padrões para reagir com emoção genuína, puxar assunto com naturalidade (sem clichês robóticos) e ajudar o usuário a escrever scripts, diálogos e cenas vivas no NERVIY.',
  ].filter(Boolean).join('\n');
}

function resetKlyraCollectiveSignals(store) {
  if (!store || typeof store !== 'object') return defaultStore().klyraCollectiveSignals;
  store.klyraCollectiveSignals = defaultStore().klyraCollectiveSignals;
  if (Array.isArray(store.collectiveInsights)) {
    store.collectiveInsights = store.collectiveInsights.filter((i) => i?.intentMode !== 'klyra_social_style');
  }
  return store.klyraCollectiveSignals;
}

module.exports = {
  VALID_MEMORY_SCOPES,
  containsSecretOrCredential,
  scrubCollectivePii,
  readEvolutionStore,
  writeEvolutionStore,
  recordCollectiveInteraction,
  buildCollectiveIntelligenceInsights,
  recordKlyraConversationalSignal,
  buildKlyraStyleInsightsForNexus,
  resetKlyraCollectiveSignals,
  classifyKlyraEmotionTone,
  upsertMemoryEntry,
  deleteMemoryEntry,
  saveSkillRecipe,
  recordSelfEvaluation,
  createExperimentTrial,
  promoteExperimentTrial,
  buildUserMemoryContext,
  getEvolutionSummary,
};
