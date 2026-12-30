/**
 * NERVIY-NERO — Independent NERO Knowledge Vault & Verified Web Learner
 * - ZERO external LLM APIs (Gemini/OpenRouter/etc.)
 * - Append-only / upsert-only eternal memory (strict anti-reset guard)
 * - Deterministic fact/URL hashing so updates or restarts NEVER wipe learned facts
 * - Anti-fake-news filter requiring trusted HTTPS source + factual content + date
 * - Real TF-IDF/BM25 retrieval over verified knowledge with real citations
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY);
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
const VAULT_FILE = path.join(DATA_DIR, 'nero-eternal-knowledge.json');

const TRUSTED_DOMAINS = [
  'pt.wikipedia.org',
  'en.wikipedia.org',
  'wikipedia.org',
  'wikidata.org',
  'nasa.gov',
  'esa.int',
  'who.int',
  'nih.gov',
  'nature.com',
  'science.org',
  'arxiv.org',
  'scielo.br',
  'agenciabrasil.ebc.com.br',
  'gov.br',
  'bbc.com',
  'bbc.co.uk',
  'reuters.com',
  'apnews.com',
];

const RUMOR_PATTERNS = /(urgente!!!|compartilhe antes que apaguem|cura milagrosa|segredo que a m[íi]dia esconde|100% garantido|fake news confirmada|boato sem fonte)/i;

const LEARNING_TOPICS = [
  'Física quântica',
  'Astronomia',
  'Inteligência artificial',
  'História do Brasil',
  'Biologia celular',
  'Sistema Solar',
  'Engenharia de software',
  'Matemática aplicada',
  'Energia renovável',
  'Neurociência',
  'Química orgânica',
  'Geografia do Brasil',
  'Cibersegurança',
  'Robótica',
  'Climatologia',
  'Exploração espacial',
];

function normalizeText(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(raw) {
  const stop = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'um', 'uma', 'para', 'por', 'com', 'que', 'e', 'ou', 'se', 'como', 'sobre', 'mais', 'muito', 'foi', 'ser', 'sao', 'ter', 'este', 'esta', 'isso', 'qual', 'quais', 'voce', 'me', 'meu', 'minha', 'seu', 'sua', 'the', 'and', 'of', 'to', 'in', 'is', 'for', 'on', 'with']);
  return normalizeText(raw)
    .split(' ')
    .filter((t) => t.length >= 2 && !stop.has(t));
}

function computeFactId(url, title) {
  const key = `${String(url || '').trim().toLowerCase()}::${normalizeText(title)}`;
  return `nf_${crypto.createHash('sha1').update(key).digest('hex').slice(0, 16)}`;
}

function isTrustedHttpsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  return TRUSTED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}

function validateKnowledgeCandidate(candidate = {}) {
  const title = String(candidate.title || '').trim().slice(0, 180);
  const summary = String(candidate.summary || '').trim().slice(0, 1800);
  const sourceUrl = String(candidate.sourceUrl || candidate.url || '').trim();
  const publishedOrFetchedAt = Number(candidate.publishedOrFetchedAt || candidate.fetchedAt || Date.now());

  if (!title || title.length < 2) {
    return { ok: false, reason: 'Título ausente ou curto demais.' };
  }
  if (!summary || summary.length < 35) {
    return { ok: false, reason: 'Resumo insuficiente para verificação factual.' };
  }
  if (!isTrustedHttpsUrl(sourceUrl)) {
    return { ok: false, reason: 'Fonte não confiável ou sem HTTPS obrigatório.' };
  }
  if (RUMOR_PATTERNS.test(`${title} ${summary}`)) {
    return { ok: false, reason: 'Padrão de boato/sensacionalismo descartado.' };
  }
  if (!Number.isFinite(publishedOrFetchedAt) || publishedOrFetchedAt <= 0) {
    return { ok: false, reason: 'Data de verificação inválida.' };
  }

  let sourceDomain = '';
  try { sourceDomain = new URL(sourceUrl).hostname.toLowerCase(); } catch {}

  const id = computeFactId(sourceUrl, title);
  return {
    ok: true,
    record: {
      id,
      title,
      summary,
      topic: String(candidate.topic || title).trim().slice(0, 80),
      sourceUrl,
      sourceDomain,
      sourceName: String(candidate.sourceName || sourceDomain).trim().slice(0, 64),
      verified: true,
      fetchedAt: publishedOrFetchedAt,
      updatedAt: Date.now(),
    },
  };
}

/**
 * STRICT ANTI-RESET APPEND-ONLY / UPSERT-ONLY MERGE.
 * Never deletes previously saved records and never replaces existing records with an empty list.
 */
function mergeKnowledgeAppendOnly(existingRecords, incomingRecords) {
  const safeExisting = Array.isArray(existingRecords) ? existingRecords.filter((r) => r && r.id && r.summary) : [];
  const safeIncoming = Array.isArray(incomingRecords) ? incomingRecords.filter((r) => r && r.id && r.summary) : [];

  if (safeIncoming.length === 0) {
    return { records: safeExisting, addedCount: 0, updatedCount: 0 };
  }

  const byId = new Map();
  for (const rec of safeExisting) {
    byId.set(rec.id, rec);
  }

  let addedCount = 0;
  let updatedCount = 0;
  for (const rec of safeIncoming) {
    const prev = byId.get(rec.id);
    if (!prev) {
      byId.set(rec.id, rec);
      addedCount += 1;
    } else if (String(rec.summary || '').length > String(prev.summary || '').length || Number(rec.updatedAt || 0) > Number(prev.updatedAt || 0)) {
      byId.set(rec.id, { ...prev, ...rec, fetchedAt: prev.fetchedAt || rec.fetchedAt });
      updatedCount += 1;
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
  return { records: merged, addedCount, updatedCount };
}

function createDefaultVault() {
  return {
    version: 1,
    eternalGuard: true,
    enabled: false,
    topicCursor: 0,
    totalVerifiedCount: 0,
    totalDiscardedCount: 0,
    lastRunAt: 0,
    lastTopic: '',
    lastError: '',
    records: [],
    discardedLog: [],
    updatedAt: Date.now(),
  };
}

function readVault() {
  try {
    if (!fs.existsSync(VAULT_FILE)) return createDefaultVault();
    const raw = JSON.parse(fs.readFileSync(VAULT_FILE, 'utf8'));
    if (!raw || typeof raw !== 'object') return createDefaultVault();
    const base = createDefaultVault();
    const records = Array.isArray(raw.records) ? raw.records.filter((r) => r && r.id && r.summary) : [];
    return {
      ...base,
      ...raw,
      eternalGuard: true,
      enabled: Boolean(raw.enabled),
      topicCursor: Math.max(0, Math.floor(Number(raw.topicCursor) || 0)),
      records,
      totalVerifiedCount: Math.max(records.length, Number(raw.totalVerifiedCount) || 0),
      totalDiscardedCount: Math.max(0, Number(raw.totalDiscardedCount) || 0),
      discardedLog: Array.isArray(raw.discardedLog) ? raw.discardedLog.slice(0, 40) : [],
    };
  } catch {
    return createDefaultVault();
  }
}

function writeVaultSafe(nextVault) {
  // ANTI-RESET GUARD: refuse to overwrite non-empty vault on disk with empty records array
  const onDisk = readVault();
  const merged = mergeKnowledgeAppendOnly(onDisk.records, nextVault?.records || []);
  const finalVault = {
    ...onDisk,
    ...(nextVault || {}),
    eternalGuard: true,
    records: merged.records,
    totalVerifiedCount: Math.max(merged.records.length, Number(onDisk.totalVerifiedCount) || 0, Number(nextVault?.totalVerifiedCount) || 0),
    totalDiscardedCount: Math.max(Number(onDisk.totalDiscardedCount) || 0, Number(nextVault?.totalDiscardedCount) || 0),
    updatedAt: Date.now(),
  };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${VAULT_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(finalVault, null, 2), 'utf8');
  fs.renameSync(tmp, VAULT_FILE);
  return { vault: finalVault, addedCount: merged.addedCount, updatedCount: merged.updatedCount };
}

async function fetchWikipediaSummary(lang, query) {
  const safeLang = lang === 'en' ? 'en' : 'pt';
  const searchUrl = `https://${safeLang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3&utf8=1&format=json`;
  const searchRes = await fetch(searchUrl, {
    headers: { 'User-Agent': 'NERVIY-NERO-KnowledgeLearner/1.0 (https://github.com/niyy7/NERVIY-NERO)' },
    signal: AbortSignal.timeout(8000),
  });
  if (!searchRes.ok) return [];
  const searchJson = await searchRes.json().catch(() => ({}));
  const hits = Array.isArray(searchJson?.query?.search) ? searchJson.query.search : [];
  const out = [];
  for (const hit of hits.slice(0, 2)) {
    const title = String(hit?.title || '').trim();
    if (!title) continue;
    try {
      const sumUrl = `https://${safeLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
      const sumRes = await fetch(sumUrl, {
        headers: { 'User-Agent': 'NERVIY-NERO-KnowledgeLearner/1.0 (https://github.com/niyy7/NERVIY-NERO)' },
        signal: AbortSignal.timeout(8000),
      });
      if (!sumRes.ok) continue;
      const sumJson = await sumRes.json().catch(() => ({}));
      const pageUrl = sumJson?.content_urls?.desktop?.page || `https://${safeLang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
      out.push({
        title: String(sumJson?.title || title),
        summary: String(sumJson?.extract || '').trim(),
        sourceUrl: pageUrl,
        sourceName: `Wikipedia (${safeLang.toUpperCase()})`,
        topic: query,
        publishedOrFetchedAt: Date.now(),
      });
    } catch {}
  }
  return out;
}

async function fetchVerifiedWebKnowledge(topic) {
  const cleanTopic = String(topic || '').trim().slice(0, 100);
  if (!cleanTopic) return { accepted: [], discarded: [] };

  let rawCandidates = [];
  try {
    rawCandidates = await fetchWikipediaSummary('pt', cleanTopic);
    if (rawCandidates.length === 0) {
      rawCandidates = await fetchWikipediaSummary('en', cleanTopic);
    }
  } catch (err) {
    return { accepted: [], discarded: [{ title: cleanTopic, reason: err?.message || 'Falha de rede na consulta.' }] };
  }

  const accepted = [];
  const discarded = [];
  for (const item of rawCandidates) {
    const check = validateKnowledgeCandidate(item);
    if (check.ok) accepted.push(check.record);
    else discarded.push({ title: item.title || cleanTopic, reason: check.reason, ts: Date.now() });
  }
  return { accepted, discarded };
}

async function runLearningCycle(customTopic = '') {
  const current = readVault();
  const topic = String(customTopic || '').trim() || LEARNING_TOPICS[current.topicCursor % LEARNING_TOPICS.length];
  const { accepted, discarded } = await fetchVerifiedWebKnowledge(topic);

  const nextCursor = customTopic ? current.topicCursor : (current.topicCursor + 1) % LEARNING_TOPICS.length;
  const saved = writeVaultSafe({
    ...current,
    topicCursor: nextCursor,
    lastRunAt: Date.now(),
    lastTopic: topic,
    lastError: accepted.length === 0 && discarded.length === 0 ? 'Nenhum resultado verificado retornado.' : '',
    totalDiscardedCount: current.totalDiscardedCount + discarded.length,
    discardedLog: [...discarded, ...(current.discardedLog || [])].slice(0, 40),
    records: accepted,
  });

  return {
    ok: true,
    topic,
    addedCount: saved.addedCount,
    updatedCount: saved.updatedCount,
    discardedCount: discarded.length,
    accepted,
    discarded,
    vaultSummary: getVaultSummary(saved.vault),
  };
}

function formatDurationPt(totalMinutes) {
  const mins = Math.max(0, Math.ceil(Number(totalMinutes) || 0));
  if (mins === 0) return 'Fila inicial concluída';
  if (mins < 60) return `~${mins} min`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `~${hours}h ${rem}min` : `~${hours}h`;
}

/**
 * Computes an HONEST ETA for the current curated topic queue and clearly
 * notes that crawling the entire public internet is continuous/infinite.
 */
function estimateLearningEta(vaultObj = null, opts = {}) {
  const v = vaultObj || readVault();
  const intervalMinutes = Math.max(1, Math.round(Number(opts.intervalMinutes) || 30));
  const topicsTotal = LEARNING_TOPICS.length;
  const coveredTopics = new Set(
    (Array.isArray(v.records) ? v.records : [])
      .map((r) => normalizeText(r.topic || r.title || ''))
      .filter(Boolean)
  );
  const topicsRemainingList = LEARNING_TOPICS.filter((t) => {
    const nt = normalizeText(t);
    return !Array.from(coveredTopics).some((c) => c === nt || c.includes(nt) || nt.includes(c));
  });
  const topicsRemaining = topicsRemainingList.length;
  const topicsCovered = topicsTotal - topicsRemaining;
  const queueEtaMinutes = topicsRemaining * intervalMinutes;
  const manualBurstSecondsPerTopic = Math.max(2, Math.round(Number(opts.avgCycleSec) || 6));
  const manualBurstMinutes = Math.ceil((topicsRemaining * manualBurstSecondsPerTopic) / 60);
  const queueEtaLabel = topicsRemaining === 0
    ? `Ciclo inicial (${topicsTotal}/${topicsTotal}) concluído — seguindo em atualização contínua`
    : `${formatDurationPt(queueEtaMinutes)} no modo automático (${intervalMinutes} min/tema) · ~${Math.max(1, manualBurstMinutes)} min se rodar manualmente`;

  return {
    topicsTotal,
    topicsCovered,
    topicsRemaining,
    nextTopic: topicsRemainingList[0] || LEARNING_TOPICS[v.topicCursor % topicsTotal],
    intervalMinutes,
    queueEtaMinutes,
    queueEtaLabel,
    manualBurstSeconds: topicsRemaining * manualBurstSecondsPerTopic,
    isContinuousInfiniteWeb: true,
    fullInternetNote: 'A internet pública é contínua e praticamente infinita — não existe tempo fixo para baixar "tudo". O tempo acima mostra apenas quanto falta para concluir a fila inicial de temas confiáveis antes de continuar monitorando novos assuntos.',
  };
}

function getVaultSummary(vaultObj = null) {
  const v = vaultObj || readVault();
  return {
    enabled: Boolean(v.enabled),
    eternalGuard: true,
    totalFacts: v.records.length,
    totalDiscarded: v.totalDiscardedCount,
    lastRunAt: v.lastRunAt,
    lastTopic: v.lastTopic,
    lastError: v.lastError || '',
    topicCursor: v.topicCursor,
    topicsTotal: LEARNING_TOPICS.length,
    eta: estimateLearningEta(v),
    recentFacts: v.records.slice(0, 12),
    recentDiscarded: (v.discardedLog || []).slice(0, 8),
  };
}

function searchVaultBM25(query, records = [], limit = 4) {
  const qTokens = tokenize(query);
  if (!qTokens.length || !Array.isArray(records) || records.length === 0) return [];
  const docTokens = records.map((r) => tokenize(`${r.title} ${r.topic} ${r.summary}`));
  const avgLen = docTokens.reduce((s, t) => s + t.length, 0) / Math.max(1, docTokens.length);
  const N = records.length;

  const df = new Map();
  for (const tokens of docTokens) {
    for (const uniq of new Set(tokens)) {
      df.set(uniq, (df.get(uniq) || 0) + 1);
    }
  }

  const k1 = 1.4;
  const b = 0.72;
  const scored = records.map((record, i) => {
    const tokens = docTokens[i];
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    let score = 0;
    for (const qt of qTokens) {
      const freq = tf.get(qt) || 0;
      if (!freq) continue;
      const docFreq = df.get(qt) || 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const norm = freq + k1 * (1 - b + b * (tokens.length / Math.max(1, avgLen)));
      score += idf * ((freq * (k1 + 1)) / Math.max(0.0001, norm));
    }
    return { record, score };
  });

  return scored
    .filter((s) => s.score > 0.25)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Pure independent NERO response builder — ZERO Gemini / OpenRouter / external LLM APIs!
 */
function answerWithNeroLocal(query, records = null, opts = {}) {
  const q = String(query || '').trim();
  const list = Array.isArray(records) ? records : readVault().records;

  if (/^(oi|olá|ola|bom dia|boa tarde|boa noite|e aí|ea[ií]|hey|hello)[!.?\s]*$/i.test(q)) {
    return {
      reply: `Olá! Sou o **NERO**, o motor próprio independente do app (sem APIs externas de IA).\nNo momento tenho **${list.length} fato(s) verificado(s)** guardados na minha memória permanente.\nPode me perguntar sobre qualquer assunto que já aprendi ou ligar **Start** no Servion para eu continuar estudando fontes confiáveis.`,
      sources: [],
      matchedCount: 0,
      model: 'nero-native-local',
      provider: 'nero-native-local',
    };
  }

  const hits = searchVaultBM25(q, list, 3);
  if (hits.length > 0) {
    const top = hits[0].record;
    const extra = hits.slice(1).map((h) => `• **${h.record.title}**: ${h.record.summary.slice(0, 180)}...`).join('\n');
    const sources = hits.map((h) => ({ title: `${h.record.title} (${h.record.sourceName})`, uri: h.record.sourceUrl }));
    const reply = [
      `**${top.title}** *(memória verificada do NERO)*`,
      top.summary.slice(0, 900),
      extra ? `\n**Relacionados no cofre:**\n${extra}` : '',
      `\nFontes verificadas: ${sources.map((s) => `[${s.title}](${s.uri})`).join(' · ')}`,
    ].filter(Boolean).join('\n\n');

    return {
      reply,
      sources,
      matchedCount: hits.length,
      model: 'nero-native-local',
      provider: 'nero-native-local',
    };
  }

  const totalFacts = list.length;
  return {
    reply: `Ainda não tenho dados verificados sobre **"${q.slice(0, 90)}"** na minha memória local (**${totalFacts} registro(s)** salvos).\nNão vou inventar resposta nem chamar outra IA externa: ative o modo **Start** no **NERVIY Servion** (ou peça para buscar agora) para que eu colete fontes confiáveis verificadas e guarde permanentemente.`,
    sources: [],
    matchedCount: 0,
    model: 'nero-native-local',
    provider: 'nero-native-local',
    needsLearning: Boolean(opts.suggestLearn !== false),
  };
}

module.exports = {
  VAULT_FILE,
  TRUSTED_DOMAINS,
  LEARNING_TOPICS,
  computeFactId,
  isTrustedHttpsUrl,
  validateKnowledgeCandidate,
  mergeKnowledgeAppendOnly,
  readVault,
  writeVaultSafe,
  fetchVerifiedWebKnowledge,
  runLearningCycle,
  estimateLearningEta,
  getVaultSummary,
  searchVaultBM25,
  answerWithNeroLocal,
};
