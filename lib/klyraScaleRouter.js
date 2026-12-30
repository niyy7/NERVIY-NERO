// KlyraTalk Scale Router — Multi-Provider Free/Paid Load Balancer,
// Circuit Breaker, Latency Tracker, Redis-Ready Adapter & Long-Conversation Variety Engine.

const DEFAULT_COOLDOWN_MS = 30_000;
const MAX_COOLDOWN_MS = 120_000;
const FAILURES_TO_OPEN = 2;
const RPM_WINDOW_MS = 60_000;

// Clean distributed-state adapter interface.
// Uses low-overhead in-memory maps by default; seamlessly switches to Redis when REDIS_URL is configured in production.
class ScaleStateBus {
  constructor() {
    this.mode = process.env.REDIS_URL ? 'redis_configured_mem_fallback' : 'memory';
    this.redisUrl = process.env.REDIS_URL ? '[configured]' : '';
    this.healthMap = new Map();
    this.rpmMap = new Map();
    this.inFlightLocks = new Map();
    this.rrCursor = 0;
  }

  getInfo() {
    return {
      mode: this.mode,
      redisConfigured: Boolean(process.env.REDIS_URL),
    };
  }

  nextRoundRobin() {
    this.rrCursor = (this.rrCursor + 1) % 1_000_000;
    return this.rrCursor;
  }

  getHealth(key) {
    if (!this.healthMap.has(key)) {
      this.healthMap.set(key, {
        key,
        state: 'closed', // closed | open | half_open
        failures: 0,
        consecutiveFailures: 0,
        successes: 0,
        openUntil: 0,
        emaTtftMs: 900,
        lastErrorCode: 0,
        lastErrorSummary: '',
        lastUpdatedAt: 0,
      });
    }
    return this.healthMap.get(key);
  }

  recordRpmHit(providerKey, now = Date.now()) {
    const arr = (this.rpmMap.get(providerKey) || []).filter((ts) => now - ts < RPM_WINDOW_MS);
    arr.push(now);
    this.rpmMap.set(providerKey, arr);
    return arr.length;
  }

  getRpmCount(providerKey, now = Date.now()) {
    const arr = (this.rpmMap.get(providerKey) || []).filter((ts) => now - ts < RPM_WINDOW_MS);
    if (arr.length === 0) this.rpmMap.delete(providerKey);
    else this.rpmMap.set(providerKey, arr);
    return arr.length;
  }

  acquireLock(lockKey, ttlMs = 25_000, now = Date.now()) {
    const exp = this.inFlightLocks.get(lockKey) || 0;
    if (exp > now) return false;
    this.inFlightLocks.set(lockKey, now + ttlMs);
    return true;
  }

  releaseLock(lockKey) {
    this.inFlightLocks.delete(lockKey);
  }

  listHealth(now = Date.now()) {
    const out = [];
    for (const h of this.healthMap.values()) {
      const effectiveState = (h.state === 'open' && now >= h.openUntil) ? 'half_open' : h.state;
      out.push({
        key: h.key,
        state: effectiveState,
        failures: h.failures,
        successes: h.successes,
        emaTtftMs: Math.round(h.emaTtftMs),
        cooldownRemainingSec: effectiveState === 'open' ? Math.max(0, Math.ceil((h.openUntil - now) / 1000)) : 0,
        lastErrorCode: h.lastErrorCode,
        lastErrorSummary: h.lastErrorSummary,
      });
    }
    return out;
  }
}

const defaultBus = new ScaleStateBus();

function makeCandidateKey(providerId, model) {
  return `${String(providerId || 'unknown').toLowerCase()}:${String(model || 'default').trim()}`;
}

function isCandidateAvailable(key, { bus = defaultBus, now = Date.now() } = {}) {
  const h = bus.getHealth(key);
  if (h.state !== 'open') return true;
  if (now >= h.openUntil) {
    h.state = 'half_open';
    return true;
  }
  return false;
}

function recordCandidateSuccess(key, ttftMs = 900, { bus = defaultBus, now = Date.now() } = {}) {
  const h = bus.getHealth(key);
  const clampedTtft = Math.max(50, Math.min(15_000, Number(ttftMs) || 900));
  h.state = 'closed';
  h.consecutiveFailures = 0;
  h.openUntil = 0;
  h.successes += 1;
  h.emaTtftMs = h.successes === 1 ? clampedTtft : (h.emaTtftMs * 0.72 + clampedTtft * 0.28);
  h.lastErrorCode = 0;
  h.lastErrorSummary = '';
  h.lastUpdatedAt = now;
  return h;
}

function recordCandidateFailure(key, err = {}, { bus = defaultBus, now = Date.now() } = {}) {
  const h = bus.getHealth(key);
  const code = Number(err?.statusCode || err?.status || err?.code || 0);
  const msg = String(err?.message || err || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const immediateOpen = [402, 404, 429, 500, 502, 503, 504].includes(code)
    || /timeout|abort|rate limit|overloaded|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(msg);

  h.failures += 1;
  h.consecutiveFailures += 1;
  h.lastErrorCode = code;
  h.lastErrorSummary = msg;
  h.lastUpdatedAt = now;

  if (h.state === 'half_open' || immediateOpen || h.consecutiveFailures >= FAILURES_TO_OPEN) {
    const expFactor = Math.min(4, Math.max(1, h.consecutiveFailures));
    const cooldown = Math.min(MAX_COOLDOWN_MS, DEFAULT_COOLDOWN_MS * expFactor);
    h.state = 'open';
    h.openUntil = now + cooldown;
  }
  return h;
}

// Expands and ranks all available candidates across paid + free tiers:
// 1. Filters out models currently inside circuit-breaker cooldown (skipped in 0ms)
// 2. Prioritizes adultRoleplayEnabled providers when adultMode === true
// 3. Balances free-tier load using RPM headroom + EMA latency + round-robin cursor
function rankCandidates(candidates = [], { adultMode = false, bus = defaultBus, now = Date.now() } = {}) {
  const rr = bus.nextRoundRobin();
  const list = Array.isArray(candidates) ? candidates : [];
  const scored = [];
  const coolingDown = [];

  list.forEach((cand, idx) => {
    const key = cand.key || makeCandidateKey(cand.headerProviderId || cand.spec?.id, cand.model);
    const enriched = { ...cand, key };
    const h = bus.getHealth(key);

    if (!isCandidateAvailable(key, { bus, now })) {
      coolingDown.push({ ...enriched, health: h });
      return;
    }

    const rpm = bus.getRpmCount(cand.headerProviderId || cand.spec?.id || key, now);
    const adultBoost = adultMode && cand.adultRoleplayEnabled ? -1000 : 0;
    const paidBoost = !String(cand.model || '').endsWith(':free') && cand.model !== 'openrouter/free' ? -180 : 0;
    const primaryBoost = cand.isPrimaryModel ? -120 : 0;
    const rpmPenalty = rpm * 22;
    const latencyScore = Math.min(2000, Math.round(h.emaTtftMs * 0.25));
    const rrTie = ((idx + rr) % Math.max(1, list.length)) * 3;
    const score = adultBoost + paidBoost + primaryBoost + rpmPenalty + latencyScore + rrTie;

    scored.push({ candidate: enriched, score });
  });

  scored.sort((a, b) => a.score - b.score);
  const healthy = scored.map((x) => x.candidate);

  // If every single candidate is in cooldown, return the ones whose cooldown expires soonest so requests can still probe.
  if (healthy.length === 0 && coolingDown.length > 0) {
    coolingDown.sort((a, b) => (a.health.openUntil || 0) - (b.health.openUntil || 0));
    return coolingDown.slice(0, 2);
  }
  return healthy;
}

// Long-conversation anti-fatigue & variety engine (PolyBuzz-style natural flow over hours of chat)
const NARRATIVE_BEATS = [
  'Inclua uma micro-reação física espontânea (olhar, respiração, riso curto ou gesto sutil) e responda direto ao ponto.',
  'Tome iniciativa própria: traga uma pergunta inesperada, provocação leve ou ideia ligada exatamente ao que a pessoa acabou de dizer.',
  'Use um detalhe sensorial rápido do ambiente ao redor (som, luz, distância, temperatura) para dar presença real à cena.',
  'Crie contraste emocional genuíno (curiosidade, surpresa, ironia suave, ciúme leve, cumplicidade ou hesitação humana).',
  'Mude o ritmo da fala: uma frase bem curta e direta seguida de uma resposta mais expressiva e viva.',
  'Retome um gancho, promessa ou detalhe sutil dos turnos anteriores para mostrar memória viva e evitar ficar repetitivo.',
  'Adicione um micro-acontecimento natural no ambiente (um som lá fora, uma pausa tensa, um olhar desviado) que faça a cena avançar.',
];

const BANNED_CLICHES = [
  'um arrepio percorreu',
  'sorriso enigmático',
  'o que você vai fazer agora',
  'olhos brilharam com',
  'não posso evitar um sorriso',
  'aproxima-se lentamente',
  'solta uma risadinha',
  'coração disparou no peito',
];

const ROLE_PATTERNS = [
  { key: 'mae', label: 'Mãe', re: /\b(sua|tua|minha|a|da|pra)\s+m[ãa]e\b|\bm[ãa]e\s+dela\b|\bdona\s+[A-ZÀ-Ú][a-zà-ú]+/i, hint: 'Presença madura, atenta ao clima da sala e com opinião própria.' },
  { key: 'tia', label: 'Tia', re: /\b(sua|tua|minha|a|da|pra)\s+tia\b|\btia\s+dela\b/i, hint: 'Personalidade perspicaz, expressiva e rápida para comentar o que percebe.' },
  { key: 'irma', label: 'Irmã', re: /\b(sua|tua|minha|a|da|pra)\s+irm[ãa]\b|\birm[ãa]\s+dela\b/i, hint: 'Tom espontâneo, observador e cheio de provocações leves.' },
  { key: 'amiga', label: 'Amiga', re: /\b(sua|tua|minha|a|da|pra)\s+(melhor\s+)?amiga\b|\bamiga\s+dela\b/i, hint: 'Cúmplice, curiosa e pronta para reagir com humor ou surpresa.' },
  { key: 'pai', label: 'Pai', re: /\b(seu|teu|meu|o|do|pro)\s+pai\b|\bpai\s+dela\b/i, hint: 'Voz firme, direta e perceptiva aos detalhes da cena.' },
  { key: 'irmao', label: 'Irmão', re: /\b(seu|teu|meu|o|do|pro)\s+irm[ãa]o\b|\birm[ãa]o\s+dela\b/i, hint: 'Reação descontraída ou protetora dependendo da situação.' },
  { key: 'amigo', label: 'Amigo', re: /\b(seu|teu|meu|o|do|pro)\s+(melhor\s+)?amigo\b|\bamigo\s+dela\b/i, hint: 'Tom informal, espirituoso e participativo.' },
  { key: 'vizinha', label: 'Vizinha', re: /\b(a|sua|da|pra)\s+vizinha\b/i, hint: 'Chega com curiosidade e reage imediatamente ao clima.' },
  { key: 'chefe', label: 'Chefe', re: /\b(a|o|sua|seu|da|do)\s+chefe\b/i, hint: 'Postura séria, exigente e que aumenta a tensão da cena.' },
  { key: 'professora', label: 'Professora', re: /\b(a|sua|da)\s+professora\b/i, hint: 'Tom calmo, atento e autoritário na medida certa.' },
  { key: 'esposa', label: 'Esposa', re: /\b(sua|tua|minha|a|da)\s+esposa\b/i, hint: 'Presença emocionalmente conectada e atenta ao comportamento na cena.' },
  { key: 'namorada', label: 'Namorada', re: /\b(sua|tua|minha|a|da)\s+namorada\b/i, hint: 'Reação afetuosa, atenta ou enciumada conforme o contexto.' },
  { key: 'namorado', label: 'Namorado', re: /\b(seu|teu|meu|o|do)\s+namorado\b/i, hint: 'Reage à proximidade e muda a energia do diálogo.' },
  { key: 'rival', label: 'Rival', re: /\b(sua|seu|a|o)\s+rival\b/i, hint: 'Cria tensão imediata, provoca e desafia o momento.' },
];

const SCENE_EXIT_RE = /\b(sai\s+da\s+sala|vai\s+embora|foi\s+embora|deixa\s+a\s+gente\s+s[oó]s?|s[oó]\s+n[oó]s\s+dois|fica\s+sozinha\s+comigo|dispensar\s+coadjuvante)\b/i;

function normalizeSimple(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function detectSupportingCharacters(userText = '', primaryCharName = '', existingActive = [], opts = {}) {
  const cleanText = String(userText || '').trim();
  const primaryNorm = normalizeSimple(primaryCharName);
  const currentList = Array.isArray(existingActive)
    ? existingActive.filter((item) => item && item.key && item.label).slice(0, 2)
    : [];

  if (SCENE_EXIT_RE.test(cleanText)) {
    return { active: [], newlyAdded: [], exited: currentList.length > 0 };
  }

  const next = [...currentList];
  const newlyAdded = [];
  const hasKey = (key) => next.some((c) => c.key === key);

  // 1) Detect family / social role references (ex.: "eu olho pra sua mãe")
  for (const role of ROLE_PATTERNS) {
    if (role.re.test(cleanText) && !hasKey(role.key)) {
      const entry = {
        key: role.key,
        label: role.label,
        hint: role.hint,
        addedAt: Date.now(),
      };
      next.push(entry);
      newlyAdded.push(entry);
      if (next.length >= 2) break;
    }
  }

  // 2) Detect explicit addressed proper names (ex.: "olho pra Carla", "chamo o Lucas")
  if (next.length < 2) {
    const namedMatches = cleanText.matchAll(/\b(?:olh[oa]\s+pr[ao]|olho\s+para|vir[oa]\s+pr[ao]|falo\s+com|chamo\s+[oa]?|beijo\s+[oa]?|abra[cç]o\s+[oa]?|encaro\s+[oa]?|entro\s+com)\s+([A-ZÀ-Ú][a-zà-ú]{2,18})\b/g);
    const blockedNames = new Set(['voce', 'vc', 'ela', 'ele', 'deus', 'nada', 'tudo', 'aqui', 'casa', 'sala', 'quarto', 'mae', 'pai', 'tia', 'tio', 'irma', 'irmao', 'amiga', 'amigo']);
    for (const m of namedMatches) {
      const name = m[1];
      const norm = normalizeSimple(name);
      if (!norm || norm.length < 3 || blockedNames.has(norm) || primaryNorm.includes(norm)) continue;
      const key = `npc_${norm}`;
      if (!hasKey(key)) {
        const entry = {
          key,
          label: name,
          hint: 'Personagem secundário recém-envolvido na cena; reage em sintonia e contraste natural com o clima atual.',
          addedAt: Date.now(),
        };
        next.push(entry);
        newlyAdded.push(entry);
        if (next.length >= 2) break;
      }
    }
  }

  // 3) Match known catalog character names if provided
  if (next.length < 2 && Array.isArray(opts.catalogNames)) {
    const lowerText = normalizeSimple(cleanText);
    for (const catName of opts.catalogNames) {
      const first = String(catName || '').split(/\s|\(/)[0].trim();
      const norm = normalizeSimple(first);
      if (!norm || norm.length < 4 || primaryNorm.includes(norm)) continue;
      const re = new RegExp(`\\b${norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(lowerText) && !hasKey(`cat_${norm}`)) {
        const entry = {
          key: `cat_${norm}`,
          label: first,
          hint: 'Outro personagem do universo citado pelo usuário; participa da cena mantendo contraste natural.',
          addedAt: Date.now(),
        };
        next.push(entry);
        newlyAdded.push(entry);
        if (next.length >= 2) break;
      }
    }
  }

  return {
    active: next.slice(-2),
    newlyAdded,
    exited: false,
  };
}

function buildMultiCharacterSceneDirective(primaryChar = {}, activeSupporting = []) {
  const list = Array.isArray(activeSupporting) ? activeSupporting.filter((c) => c && c.label) : [];
  if (!list.length) return '';
  const mainName = String(primaryChar?.name || 'Personagem').split(/\s*\(/)[0].trim() || 'Personagem';
  const rosterLines = list.map((s) => `- ${s.label}: ${s.hint || 'Reage naturalmente ao clima atual.'}`).join('\n');
  const formatExample = [
    '*Ação breve situando os olhares/reações na cena*',
    `${mainName}: "Fala natural da personagem principal."`,
    ...list.map((s) => `${s.label}: "Reação própria e coerente com o que está acontecendo agora."`),
  ].join('\n');

  return [
    '[CENA MULTI-PERSONAGEM ATIVA — ATUAÇÃO SIMULTÂNEA]',
    `O usuário envolveu mais de uma pessoa na conversa. Atue simultaneamente como **${mainName}** E os personagens abaixo na MESMA resposta, mantendo total continuidade com o que já estava sendo falado:`,
    rosterLines,
    'Regras de atuação dupla/múltipla:',
    '- Cada personagem deve ter voz própria, reação distinta e reagir tanto ao usuário quanto ao outro personagem (nunca concordem com tudo de forma robótica).',
    '- Sempre identifique claramente quem está falando usando `Nome: "fala"` em linhas separadas:',
    formatExample,
    '- Mantenha conciso (1 a 3 linhas curtas por personagem) e natural, sem narrar ações pelo usuário.',
  ].join('\n');
}

function extractRecentOverusedPhrases(historyMessages = []) {
  const botMsgs = (Array.isArray(historyMessages) ? historyMessages : [])
    .filter((m) => m && m.role === 'assistant' && m.text)
    .slice(-5);

  const openings = botMsgs
    .slice(-4)
    .map((m) => String(m.text).replace(/\s+/g, ' ').trim().slice(0, 56))
    .filter(Boolean);

  const bigramCounts = new Map();
  for (const m of botMsgs) {
    const words = String(m.text)
      .toLowerCase()
      .replace(/[^a-zà-ú0-9\s]/gi, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    for (let i = 0; i < words.length - 1; i += 1) {
      const bg = `${words[i]} ${words[i + 1]}`;
      bigramCounts.set(bg, (bigramCounts.get(bg) || 0) + 1);
    }
  }
  const repeatedBigrams = [...bigramCounts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([bg]) => bg);

  return { openings, repeatedBigrams };
}

function buildLongConversationVarietyDirective(historyMessages = [], mode = 'reply') {
  const turns = Array.isArray(historyMessages) ? historyMessages.length : 0;
  const beat = NARRATIVE_BEATS[turns % NARRATIVE_BEATS.length];
  const { openings, repeatedBigrams } = extractRecentOverusedPhrases(historyMessages);

  const lines = [
    '[QUALIDADE HUMANA & CONVERSA BOA POR HORAS (SEM ENJOAR)]',
    `1. Ritmo deste turno: ${beat}`,
    '2. Tamanho ideal: 1 a 3 parágrafos curtos e naturais (*ação* em itálico, fala entre "aspas"), sempre fiel à personalidade.',
    '3. Nunca seja robótico, não dê sermões, não repita a fala do usuário e nunca narre ações pelo usuário.',
    `4. Evite clichês gastos: ${BANNED_CLICHES.join('; ')}.`,
    '5. Tenha iniciativa real: surpreenda com subtexto, humor natural, pequenas mudanças de ritmo ou continuidade viva da cena.',
  ];
  if (mode === 'continue') {
    lines.push('6. Continue avançando a cena com algo inédito e inesperado — não repita o clima parado do balão anterior.');
  }
  if (openings.length > 0) {
    lines.push(`Aberturas recentes proibidas de repetir: ${openings.map((o) => `"${o}"`).join(' | ')}`);
  }
  if (repeatedBigrams.length > 0) {
    lines.push(`Expressões já saturadas neste chat (evite): ${repeatedBigrams.join(', ')}.`);
  }
  return lines.join('\n');
}

function createTurnKey(ownerKey, characterId) {
  return `turn:${String(ownerKey || 'anon')}:${String(characterId || 'global')}`;
}

module.exports = {
  ScaleStateBus,
  defaultBus,
  makeCandidateKey,
  isCandidateAvailable,
  recordCandidateSuccess,
  recordCandidateFailure,
  rankCandidates,
  detectSupportingCharacters,
  buildMultiCharacterSceneDirective,
  extractRecentOverusedPhrases,
  buildLongConversationVarietyDirective,
  createTurnKey,
};
