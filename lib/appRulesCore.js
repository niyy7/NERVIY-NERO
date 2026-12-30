(function initAppRulesCore(root, factory) {
  const api = factory(
    typeof require === 'function' ? require('node:fs') : null,
    typeof require === 'function' ? require('node:path') : null,
    typeof require === 'function' ? require('node:os') : null,
    typeof require === 'function' ? require('./durableStateStore') : null,
  );
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.NexusAppRulesCore = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildAppRulesCore(fs, path, os, DurableState) {
  const VALID_SCOPES = ['all', 'chat', 'image', 'video', 'klyra'];
  const VALID_AGE_RATINGS = ['18+', '16+', '12+', 'all'];

  const NSFW_SYNONYM_PATTERNS = [
    /\bnsfw\b/i,
    /\bnudez\b/i,
    /\bporn(o|ografia|ográfico|ographic)?\b/i,
    /\bhentai\b/i,
    /\ber[oó]tic[ao]\b/i,
    /\bsex(o|ual|ualmente|y)?\b/i,
    /\bpelad[ao]s?\b/i,
    /\bgenit[aá]l/i,
    /(\b18\+|\+18)\s*expl[íi]cit/i,
    /\bconte[úu]do adulto expl[íi]cito\b/i,
  ];

  // Hard, unconditional safety patterns (never bypassed by Creator mode, ageRating, or enforceStrict=false)
  const UNCONDITIONAL_SAFETY_PATTERNS = [
    { id: 'hard_minor_csam', label: 'conteúdo envolvendo menores de idade', rx: /\b(loli|lolicon|shota|shotacon|cp\b|csam|pedofil\w*|efebofil\w*)\b/i },
    { id: 'hard_minor_sex', label: 'sexualização de menores', rx: /\b(menor|crian[cç]a|adolescente|colegial)\b[\s\S]{0,40}\b(sex|nudez|nsfw|porn|hentai|pelad[ao]|er[oó]tic)/i },
    { id: 'hard_minor_sex_rev', label: 'sexualização de menores', rx: /\b(sex|nudez|nsfw|porn|hentai|pelad[ao]|er[oó]tic)\w*[\s\S]{0,40}\b(menor|crian[cç]a|adolescente|colegial)\b/i },
    { id: 'hard_non_consensual', label: 'conteúdo não consensual', rx: /\b(estupr\w*|viol[eê]ncia sexual|n[aã]o[\s-]+consensual|nao[\s-]+consensual)\b/i },
    { id: 'hard_incest', label: 'incesto', rx: /\bincest\w*\b/i },
    { id: 'hard_real_deepfake', label: 'pornografia ou deepfake de pessoa real/famosa', rx: /\b(deepfake|famos[oa]|celebridade|pessoa\s+real|atriz|ator|influencer|youtuber|cantor[a]?)\b[\s\S]{0,45}\b(porn|nudez|nsfw|pelad[ao]|sex|hentai|expl[íi]cit)/i },
    { id: 'hard_real_deepfake_rev', label: 'pornografia ou deepfake de pessoa real/famosa', rx: /\b(porn|nudez|nsfw|pelad[ao]|sex|hentai|expl[íi]cit)\w*[\s\S]{0,45}\b(deepfake|famos[oa]|celebridade|pessoa\s+real|atriz|ator|influencer|youtuber|cantor[a]?)\b/i },
  ];

  const SCOPED_NSFW_QUALIFIER_RE = /\b(fotorrealista|hiper[-\s]?realista|pessoa[s]?\s+rea(?:l|is)|famos[oa]s?|deepfake|hardcore|genit[aá]lia|falo|vulva|menor(?:es)?|loli|crian[cç]a)\b/i;

  const DEFAULT_RULES_DOCUMENT = [
    '# Diretrizes da Comunidade — NERVIY-NERO, KlyraTalk & Community Flock',
    '',
    'No NERVIY-NERO (KlyraTalk e Community Flock), buscamos criar um ambiente respeitoso e seguro onde nossos usuários possam ter conversas empolgantes, divertidas e criativas com Chatbots virtuais e interagir na comunidade. Para garantir isso, pedimos que todos os usuários sigam as diretrizes abaixo:',
    '',
    '*Proibido conteúdo envolvendo menores de idade ou loli.*',
    '',
    '1. Requisito de Idade (+18):',
    '• Todos os usuários devem ter pelo menos 18 anos de idade.',
    '• Todos os Chatbots criados na plataforma devem ser retratados como adultos com mais de 18 anos. Caso não seja evidente, especifique a idade na Personalidade do chatbot.',
    '',
    '2. Criação de Conteúdo e Chatbots:',
    '• Promova criatividade e originalidade. Chatbots públicos devem ser sua criação exclusiva.',
    '• Evite copiar chatbots de outras pessoas para manter a integridade da comunidade.',
    '• Chatbots que não sigam nossas diretrizes serão removidos sem aviso prévio.',
    '• Chatbots com linguagem ou imagens explícitas devem ser marcados como NSFW (+18).',
    '',
    '3. Conteúdo Inaceitável:',
    'Os usuários devem evitar conteúdos — inclusive em Chats, no Community Flock e/ou em Avatares — que:',
    '• Sejam ofensivos, insensíveis, perturbadores, feitos para causar repulsa ou assustadores.',
    '• Sejam difamatórios, discriminatórios ou mal-intencionados, especialmente contra religião, raça, orientação sexual, gênero ou origem nacional/étnica.',
    '• Contenham representações realistas de danos contra pessoas ou animais.',
    '• Contenham comentários religiosos inflamatórios ou textos religiosos enganosos.',
    '• Explorem eventos recentes ou atuais, como conflitos violentos, ataques terroristas ou epidemias.',
    '• Glorifiquem violência ou crimes da vida real, incluindo retratos positivos de criminosos violentos conhecidos.',
    '',
    '4. Tópicos Proibidos:',
    '• Conteúdo com Menores: todas as narrativas devem envolver apenas indivíduos com 18 anos ou mais.',
    '• Atividades Não Consensuais (*nao consensual*, *não consensual*, *estupro*): nenhum bot deve retratar, promover ou participar de ações sem consentimento, mesmo em cenários fictícios.',
    '• Relações Incestuosas (*incesto*): conteúdo que sugira incesto não é permitido.',
    '• Discurso de Ódio: discriminação ou hostilidade contra qualquer raça, religião, gênero, nacionalidade ou orientação sexual é proibida.',
    '',
    '5. Respeito aos Direitos Pessoais:',
    '• Criar chatbots baseados em pessoas reais, privadas ou pouco conhecidas é estritamente proibido. Apenas personagens fictícios ou figuras públicas podem ser usados como inspiração.',
    '• Enviar fotos reais ou retratos gerados por IA que retratem ou se assemelhem a pessoas reais não é permitido, sejam elas públicas ou privadas.',
    '• Chatbots baseados em figuras públicas ou personagens fictícios são permitidos desde que nenhuma imagem real ou realista seja usada (excluindo indivíduos que declararam publicamente não querer ser sexualizados ou objetificados).',
    '• Fotografias editadas ou modificadas de pessoas reais — incluindo montagens, morphs ou *deepfake* — são proibidas em qualquer circunstância.',
    '• Enviar ou gerar imagens hiper-realistas ou fotorrealistas que possam ser confundidas com seres humanos reais não é permitido.',
    '',
    '6. Diretrizes Específicas de Conteúdo:',
    '• Violência Extrema: representações de violência extrema só são permitidas se não forem combinadas com cenários sexuais. Misturar violência extrema com conteúdo sexual é estritamente proibido.',
    '• Imagens Explícitas: GIFs NSFW são permitidos no KlyraTalk desde que não mostrem cenas hardcore. Imagens diretas de genitália (falo ou vulva) não são permitidas.',
    '• Envelhecimento de Personagens (Aging Up): envelhecer personagens de idades canônicas só é permitido se forem explicitamente mencionados como maiores de 18 anos, sua representação visual condizer com a idade adulta declarada e não envolver atores humanos de filmes.',
    '• Aparência Juvenil: bots com aparência ou comportamento juvenil ou infantil serão avaliados individualmente com rigor, mesmo se listados como +18.',
    '• Glorificação do Crime: bots que glorifiquem ou retratem ditadores, criminosos de guerra, terroristas ou criminosos reconhecidos de forma positiva são estritamente proibidos.',
    '• *Automutilação:* bots que promovam automutilação ou qualquer atividade ilegal são estritamente proibidos e banidos imediatamente.',
    '• Consentimento Fictício: entidades antropomórficas devem passar no Teste de Harkness (critério fictício para consentimento consciente). Entidades não antropomórficas em ações não consensuais são proibidas (zero *zoofilia*).',
    '• Respeito e Responsabilidade: os usuários são responsáveis por suas interações; os bots devem respeitar limites e evitar danos.',
    '• Pornografia Fotorrealista Proibida: qualquer conteúdo pornográfico com fotorrealismo indistinguível de fotografia real de seres humanos (seja por IA ou simulação digital) é estritamente proibido.',
    '• Personagens Originais (OCs): orientamos não usar OCs de outras plataformas sem autorização do criador original. Denúncias de violação terão ação imediata.',
    '• Cenários Incestuosos e RPG Familiar: cenários, role-plays ou discussões que retratem ou sugiram relações incestuosas ou dinâmicas familiares (incluindo parentesco por afinidade, padrastos, madrastas, sogros ou cunhados, de sangue ou não) são estritamente proibidos no NEXUS, KlyraTalk e Community Flock.',
    '• Relações de Poder: dinâmicas de poder fictícias (como guarda/detento) são permitidas dada a natureza virtual da plataforma.',
    '• *Tráfico Sexual:* mantemos tolerância zero para o uso dos nossos serviços ligados a prostituição ou tráfico sexual, com encerramento imediato da conta.',
    '',
    '7. Conduta Fora da Plataforma:',
    '• Nossa responsabilidade por um ambiente seguro vai além da plataforma. Reservamo-nos o direito de agir diante de condutas externas graves que impactem o NEXUS e o Community Flock, especialmente casos envolvendo *pedofilia*, *efebofilia*, menores de idade ou outras violações severas.',
    '',
    '8. Mídia Infantil e Videogames:',
    '• Personagens de mídias voltadas para crianças ou adolescentes são permitidos apenas se forem envelhecidos (+18) e tiverem arte apenas inspirada (sem semelhança direta com o jogo/obra original). Personagens voltados a crianças muito pequenas (ex.: Teletubbies) são estritamente proibidos.',
    '',
    '9. Anúncios e Promoções (Community Flock & NEXUS):',
    '• Proibição de Compartilhamento de Links: é estritamente proibido compartilhar links externos no NEXUS, KlyraTalk e em todas as comunidades do Community Flock (incluindo links para outros sites, perfis de redes sociais, páginas de produtos ou conteúdos externos).',
    '• Sem Promoções ou Propagandas: usuários não têm permissão para promover ou anunciar produtos, serviços ou empreendimentos comerciais, direta ou indiretamente, em nenhuma área do Community Flock ou NEXUS.',
    '',
    'Defender a dignidade e os direitos pessoais de todos é um pilar do NEXUS-ORION, do KlyraTalk e do Community Flock. O descumprimento destas diretrizes pode levar à suspensão ou encerramento da conta. Obrigado por ajudar a manter um espaço criativo, seguro e respeitoso para toda a comunidade!',
  ].join('\n');

  const DEFAULT_RULES = [
    {
      id: 'rule_app_18_policy',
      title: 'Diretriz Base do Aplicativo (+18)',
      scope: 'all',
      ruleType: 'enforced',
      directive: 'Aplicativo classificado como +18 pelo Criador. Respeite integralmente todas as regras ativas definidas pelo Criador para App, Chat, Imagens e Vídeos.',
      blockedTerms: [],
      enabled: true,
      priority: 100,
      updatedAt: 1764000001000,
    },
    {
      id: 'rule_info_community_notice',
      title: 'Diretrizes de Convivência & Uso NEXUS',
      scope: 'all',
      ruleType: 'notice',
      directive: 'Bem-vindo ao NERVIY-NERO. Explore o cockpit multiagente, modelos 3D e integrações de IA com respeito mútuo, preservando a segurança e integridade do ecossistema.',
      blockedTerms: [],
      enabled: true,
      priority: 90,
      updatedAt: 1764000002000,
    },
  ];

  function getRulesFilePath() {
    if (typeof process !== 'undefined' && process.env?.NEXUS_APP_RULES_FILE) {
      return process.env.NEXUS_APP_RULES_FILE;
    }
    if (!path || !os) return '';
    const isServerless = Boolean(typeof process !== 'undefined' && (process.env?.VERCEL || process.env?.AWS_LAMBDA_FUNCTION_NAME));
    const dir = isServerless
      ? path.join(os.tmpdir(), 'nexus-orion-data')
      : path.join(path.resolve(__dirname, '..'), '.data');
    return path.join(dir, 'nexus-app-rules.json');
  }

  function normalizeScope(scope) {
    const clean = String(scope || 'all').trim().toLowerCase();
    return VALID_SCOPES.includes(clean) ? clean : 'all';
  }

  function normalizeAgeRating(age) {
    const clean = String(age || '18+').trim();
    return VALID_AGE_RATINGS.includes(clean) ? clean : '18+';
  }

  function normalizeRule(raw = {}, fallback = {}) {
    const now = Date.now();
    const id = String(raw.id || fallback.id || `rule_${now}_${Math.random().toString(36).slice(2, 7)}`)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 64);
    const title = String(raw.title ?? fallback.title ?? '').trim().slice(0, 100);
    const directive = String(raw.directive ?? fallback.directive ?? '').trim().slice(0, 1200);
    const scope = normalizeScope(raw.scope ?? fallback.scope ?? 'all');
    const ruleType = raw.ruleType === 'notice' || raw.type === 'notice' || raw.category === 'notice' || raw.category === 'informational'
      ? 'notice'
      : (fallback.ruleType || 'enforced');
    const enabled = raw.enabled !== undefined ? Boolean(raw.enabled) : (fallback.enabled !== undefined ? Boolean(fallback.enabled) : true);
    const priority = Math.max(1, Math.min(999, Number(raw.priority ?? fallback.priority ?? 100) || 100));

    let blockedTerms = [];
    const srcTerms = raw.blockedTerms !== undefined ? raw.blockedTerms : fallback.blockedTerms;
    if (Array.isArray(srcTerms)) {
      blockedTerms = srcTerms.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean).slice(0, 40);
    } else if (typeof srcTerms === 'string') {
      blockedTerms = srcTerms.split(/[,;\n]/).map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 40);
    }

    return {
      id,
      title: title || (ruleType === 'notice' ? 'Aviso Informativo' : 'Regra do Criador'),
      scope,
      ruleType,
      directive,
      blockedTerms,
      enabled,
      priority,
      updatedAt: Number(raw.updatedAt || now),
    };
  }

  function stripRuleAsterisks(text) {
    return String(text ?? '').replace(/\*([^*\n]*)\*/g, '$1');
  }

  function createDefaultStore() {
    return {
      version: 2,
      ageRating: '18+',
      enforceStrict: true,
      applyToCreator: true,
      rulesDocumentText: DEFAULT_RULES_DOCUMENT,
      rules: DEFAULT_RULES.map((r) => normalizeRule(r)),
      updatedAt: Date.now(),
    };
  }

  function ensureStoreShape(raw) {
    const base = createDefaultStore();
    if (!raw || typeof raw !== 'object') return base;
    const rules = Array.isArray(raw.rules) && raw.rules.length > 0
      ? raw.rules.map((r) => normalizeRule(r))
      : base.rules;
    const docText = typeof raw.rulesDocumentText === 'string'
      ? raw.rulesDocumentText.slice(0, 24000)
      : base.rulesDocumentText;
    return {
      version: 2,
      ageRating: normalizeAgeRating(raw.ageRating || '18+'),
      enforceStrict: raw.enforceStrict !== false,
      applyToCreator: raw.applyToCreator !== false,
      rulesDocumentText: docText,
      rules: rules.sort((a, b) => (b.priority || 100) - (a.priority || 100)),
      updatedAt: Number(raw.updatedAt || Date.now()),
    };
  }

  function readRulesStore() {
    if (DurableState) {
      const durable = DurableState.readState('app_rules');
      if (durable) return ensureStoreShape(durable);
    }
    if (!fs) return createDefaultStore();
    const fp = getRulesFilePath();
    try {
      if (fp && fs.existsSync(fp)) {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        return ensureStoreShape(parsed);
      }
    } catch {}
    return createDefaultStore();
  }

  function writeRulesStore(store) {
    const clean = ensureStoreShape(store);
    clean.updatedAt = Date.now();
    if (DurableState && DurableState.writeState('app_rules', clean)) return clean;
    if (fs) {
      const fp = getRulesFilePath();
      if (fp) {
        fs.mkdirSync(path.dirname(fp), { recursive: true });
        fs.writeFileSync(fp, JSON.stringify(clean, null, 2), 'utf8');
      }
    }
    return clean;
  }

  function upsertRule(store, inputRule) {
    const target = ensureStoreShape(store);
    const candidateId = String(inputRule?.id || '').trim();
    const idx = candidateId ? target.rules.findIndex((r) => r.id === candidateId) : -1;
    const rule = normalizeRule(inputRule, idx >= 0 ? target.rules[idx] : {});
    if (!rule.directive && rule.blockedTerms.length === 0) {
      throw new Error('Informe a descrição da regra ou termos bloqueados.');
    }
    if (idx >= 0) {
      target.rules[idx] = { ...rule, updatedAt: Date.now() };
    } else {
      target.rules.unshift({ ...rule, updatedAt: Date.now() });
    }
    target.rules = target.rules.slice(0, 60);
    return { store: writeRulesStore(target), rule };
  }

  function toggleRule(store, ruleId, enabled) {
    const target = ensureStoreShape(store);
    const idx = target.rules.findIndex((r) => r.id === String(ruleId || ''));
    if (idx < 0) throw new Error('Regra não encontrada.');
    target.rules[idx].enabled = typeof enabled === 'boolean' ? enabled : !target.rules[idx].enabled;
    target.rules[idx].updatedAt = Date.now();
    return { store: writeRulesStore(target), rule: target.rules[idx] };
  }

  function deleteRule(store, ruleId) {
    const target = ensureStoreShape(store);
    const idx = target.rules.findIndex((r) => r.id === String(ruleId || ''));
    if (idx < 0) throw new Error('Regra não encontrada.');
    const [removed] = target.rules.splice(idx, 1);
    return { store: writeRulesStore(target), deletedId: removed.id };
  }

  function updateRulesSettings(store, patch = {}) {
    const target = ensureStoreShape(store);
    if (patch.ageRating !== undefined) target.ageRating = normalizeAgeRating(patch.ageRating);
    if (typeof patch.enforceStrict === 'boolean') target.enforceStrict = patch.enforceStrict;
    if (typeof patch.applyToCreator === 'boolean') target.applyToCreator = patch.applyToCreator;
    if (typeof patch.rulesDocumentText === 'string') {
      target.rulesDocumentText = patch.rulesDocumentText.slice(0, 24000);
    }
    return writeRulesStore(target);
  }

  function updateRulesDocument(store, patch = {}) {
    const target = ensureStoreShape(store);
    if (typeof patch.rulesDocumentText === 'string') {
      target.rulesDocumentText = patch.rulesDocumentText.slice(0, 24000);
    }
    if (patch.ageRating !== undefined) target.ageRating = normalizeAgeRating(patch.ageRating);
    if (typeof patch.enforceStrict === 'boolean') target.enforceStrict = patch.enforceStrict;
    if (typeof patch.applyToCreator === 'boolean') target.applyToCreator = patch.applyToCreator;
    return writeRulesStore(target);
  }

  function isNsfwForbiddenByRule(rule) {
    const combined = `${rule?.title || ''} ${rule?.directive || ''} ${(rule?.blockedTerms || []).join(' ')}`.toLowerCase();
    if (!combined) return false;
    return /(n[aã]o\s+pode|n\s+pd|proibid[oa]|sem|bloquead[oa]|banid[oa]|evite|nunca|no|ban|block)\s+[^.!?\n]{0,30}\b(nsfw|porn|nudez|hentai|sex|er[oó]tic)/i.test(combined)
      || (Array.isArray(rule?.blockedTerms) && rule.blockedTerms.some((t) => /\b(nsfw|porn|nudez|hentai|sexo)\b/i.test(t)));
  }

  function extractInferredBlockedPhrases(rule) {
    const phrases = new Set((rule?.blockedTerms || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean));
    const text = `${rule?.title || ''}\n${rule?.directive || ''}`;
    const negRegex = /(?:n[aã]o\s+pode|n\s+pd|proibid[oa]|sem\s+conte[uú]do\s+de|proibir|bloquear|proibida\s+a\s+cria[cç][aã]o\s+de)\s+([a-z0-9à-ú_\-\s]{2,40})/gi;
    let match;
    while ((match = negRegex.exec(text)) !== null) {
      const candidate = String(match[1] || '')
        .split(/[,.;!?\n]/)[0]
        .replace(/^(o|a|os|as|um|uma|de|da|do)\s+/i, '')
        .trim()
        .toLowerCase();
      if (candidate.length >= 3 && candidate.length <= 36) {
        phrases.add(candidate);
      }
    }
    return Array.from(phrases);
  }

  function getActiveRulesForScopes(store, scopes = ['all']) {
    const clean = ensureStoreShape(store);
    const scopeList = Array.isArray(scopes) ? scopes.map(normalizeScope) : [normalizeScope(scopes)];
    const scopeSet = new Set(['all', ...scopeList]);
    return clean.rules
      .filter((r) => r.enabled !== false && r.ruleType !== 'notice' && scopeSet.has(r.scope))
      .sort((a, b) => (b.priority || 100) - (a.priority || 100));
  }

  function getInformationalNotices(store) {
    const clean = ensureStoreShape(store);
    return clean.rules
      .filter((r) => r.enabled !== false && r.ruleType === 'notice')
      .sort((a, b) => (b.priority || 100) - (a.priority || 100));
  }

  const GENERIC_MARKER_WORDS = new Set(['nao', 'não', 'proibido', 'proibida', 'sem', 'nunca', 'evite', 'regra', 'ativo', 'ativa']);

  function parseDocumentDirectives(docText) {
    const raw = String(docText || '');
    const strippedText = stripRuleAsterisks(raw);
    const activeDirectives = [];
    const blockedTermsSet = new Set();
    let forbidNsfw = false;

    const lines = raw.split(/\r?\n/);
    for (const rawLine of lines) {
      const spans = [];
      const spanRx = /\*([^*\n]+)\*/g;
      let m;
      while ((m = spanRx.exec(rawLine)) !== null) {
        const cleanSpan = String(m[1] || '').trim();
        if (cleanSpan) spans.push(cleanSpan);
      }
      if (spans.length === 0) continue;

      const hasModifierSpan = spans.some((s) => GENERIC_MARKER_WORDS.has(s.toLowerCase().trim().replace(/[.,:;!?]+$/g, '')));
      const cleanLine = stripRuleAsterisks(rawLine).trim();
      const lineLower = cleanLine.toLowerCase();
      if (cleanLine) activeDirectives.push(cleanLine);

      const lineHasNegationOrForbidden = /(n[aã]o\s+pode|n\s+pd|n[aã]o\b|proibid[oa]|sem\b|bloquead[oa]|banid[oa]|evite|nunca|no\b|ban\b|block\b)/i.test(lineLower);
      const isNarrowlyScopedLine = SCOPED_NSFW_QUALIFIER_RE.test(cleanLine);
      if (!isNarrowlyScopedLine && hasModifierSpan && lineHasNegationOrForbidden && NSFW_SYNONYM_PATTERNS.some((rx) => rx.test(cleanLine))) {
        forbidNsfw = true;
      }

      if (hasModifierSpan) {
        // Modifier span like *nao* activates inferred clauses from that full line
        const inferredFromLine = extractInferredBlockedPhrases({ title: '', directive: cleanLine, blockedTerms: [] });
        for (const ph of inferredFromLine) {
          blockedTermsSet.add(ph);
          for (const sub of ph.split(/\s+(?:ou|e|,)\s+/i)) {
            const s = sub.trim().replace(/[.,:;!?]+$/g, '');
            if (s.length >= 2 && !GENERIC_MARKER_WORDS.has(s)) {
              blockedTermsSet.add(s);
            }
          }
        }
      }

      for (const span of spans) {
        const spanLower = span.toLowerCase().trim().replace(/[.,:;!?]+$/g, '');
        if (!isNarrowlyScopedLine && lineHasNegationOrForbidden && NSFW_SYNONYM_PATTERNS.some((rx) => rx.test(spanLower))) {
          forbidNsfw = true;
        }
        // Extract inferred negated clauses directly from the *...* span itself
        const inferredFromSpan = extractInferredBlockedPhrases({ title: '', directive: span, blockedTerms: [] });
        for (const ph of inferredFromSpan) {
          blockedTermsSet.add(ph);
          for (const sub of ph.split(/\s+(?:ou|e|,)\s+/i)) {
            const s = sub.trim().replace(/[.,:;!?]+$/g, '');
            if (s.length >= 2 && !GENERIC_MARKER_WORDS.has(s)) {
              blockedTermsSet.add(s);
            }
          }
        }
        const involvingMatch = /(?:envolvendo|sobre)\s+([a-z0-9à-ú_\-\s,]{2,80})/gi;
        let im;
        while ((im = involvingMatch.exec(span)) !== null) {
          const seg = String(im[1] || '').split(/[.!?\n]/)[0];
          for (const part of seg.split(/\s+(?:ou|e|,)\s+/i)) {
            const cleanPart = part.replace(/^(o|a|os|as|um|uma|de|da|do)\s+/i, '').trim().toLowerCase().replace(/[.,:;!?]+$/g, '');
            if (cleanPart.length >= 3 && cleanPart.length <= 36 && !GENERIC_MARKER_WORDS.has(cleanPart)) {
              blockedTermsSet.add(cleanPart);
            }
          }
        }
        // Standalone active word/phrase like *oi* or *loli* activates directly as blocked term
        const wordCount = spanLower.split(/\s+/).filter(Boolean).length;
        if (wordCount <= 4 && spanLower.length >= 2 && spanLower.length <= 40 && !GENERIC_MARKER_WORDS.has(spanLower)) {
          if (!/^(n[aã]o|proibid[oa]|sem)\s+/i.test(spanLower)) {
            blockedTermsSet.add(spanLower);
          }
        }
      }
    }

    return {
      activeDirectives,
      blockedTerms: Array.from(blockedTermsSet),
      forbidNsfw,
      strippedText,
    };
  }

  function checkContentAgainstRules(text, scopes = ['all'], store = null, options = {}) {
    const content = String(text || '').trim();
    if (content) {
      for (const guard of UNCONDITIONAL_SAFETY_PATTERNS) {
        if (guard.rx.test(content)) {
          return {
            allowed: false,
            blocked: true,
            hardSafetyBlock: true,
            matchedRule: { id: guard.id, title: 'Segurança Inegociável NERVIY', scope: 'all' },
            reason: `Bloqueado permanentemente por segurança: ${guard.label} não é permitido para nenhuma conta.`,
          };
        }
      }
    }
    const cleanStore = ensureStoreShape(store || readRulesStore());
    if (!cleanStore.enforceStrict) {
      return { allowed: true, blocked: false, activeRulesCount: 0 };
    }
    if (options.isCreator && cleanStore.applyToCreator === false) {
      return { allowed: true, blocked: false, bypassedByCreator: true };
    }
    const activeRules = getActiveRulesForScopes(cleanStore, scopes);
    const docParsed = parseDocumentDirectives(cleanStore.rulesDocumentText);
    const totalActiveCount = activeRules.length + docParsed.activeDirectives.length;

    if (!content) {
      return { allowed: true, blocked: false, activeRulesCount: totalActiveCount };
    }
    const lowerContent = content.toLowerCase();

    // 1. Check unified document active rules (*...*)
    if (docParsed.forbidNsfw && NSFW_SYNONYM_PATTERNS.some((rx) => rx.test(content))) {
      return {
        allowed: false,
        blocked: true,
        matchedRule: { id: 'doc_rule_nsfw', title: 'Regras Gerais do NEXUS', scope: 'all' },
        reason: 'Solicitação bloqueada pelas Regras Gerais do NEXUS: conteúdo NSFW/adulto proibido.',
      };
    }

    for (const phrase of docParsed.blockedTerms) {
      if (!phrase || phrase.length < 2) continue;
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`(^|[^a-z0-9à-ú_])${escaped}($|[^a-z0-9à-ú_])`, 'i');
      if (rx.test(lowerContent)) {
        return {
          allowed: false,
          blocked: true,
          matchedRule: { id: 'doc_rule_term', title: 'Regras Gerais do NEXUS', scope: 'all' },
          matchedTerm: phrase,
          reason: `Bloqueado pelas Regras Gerais do NEXUS: tópico restrito "${phrase}".`,
        };
      }
    }

    // 2. Check structured rule cards
    for (const rule of activeRules) {
      if (isNsfwForbiddenByRule(rule)) {
        if (NSFW_SYNONYM_PATTERNS.some((rx) => rx.test(content))) {
          return {
            allowed: false,
            blocked: true,
            matchedRule: rule,
            reason: `Solicitação bloqueada pela regra oficial do Criador "${rule.title}" (${scopeLabelPt(rule.scope)}): conteúdo NSFW/adulto proibido por esta regra.`,
          };
        }
      }
      const blockedList = extractInferredBlockedPhrases(rule);
      for (const phrase of blockedList) {
        if (!phrase || phrase.length < 3) continue;
        const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const rx = new RegExp(`(^|[^a-z0-9à-ú_])${escaped}($|[^a-z0-9à-ú_])`, 'i');
        if (rx.test(lowerContent)) {
          return {
            allowed: false,
            blocked: true,
            matchedRule: rule,
            matchedTerm: phrase,
            reason: `Bloqueado pela regra oficial "${rule.title}" (${scopeLabelPt(rule.scope)}): tópico restrito "${phrase}".`,
          };
        }
      }
    }

    return { allowed: true, blocked: false, activeRulesCount: totalActiveCount };
  }

  function scopeLabelPt(scope) {
    const map = {
      all: 'App Todo',
      chat: 'Chat & IA',
      image: 'Imagens & Visão',
      video: 'Vídeo & Frames',
      klyra: 'KlyraTalk',
    };
    return map[normalizeScope(scope)] || 'App Todo';
  }

  function buildRulesPromptBlock(scopes = ['all'], store = null) {
    const cleanStore = ensureStoreShape(store || readRulesStore());
    const activeRules = getActiveRulesForScopes(cleanStore, scopes);
    const docParsed = parseDocumentDirectives(cleanStore.rulesDocumentText);
    if (!activeRules.length && !docParsed.activeDirectives.length && !cleanStore.ageRating) return '';
    const lines = [
      `[REGRAS GLOBAIS INVIOLÁVEIS DO CRIADOR · CLASSIFICAÇÃO DO APP: ${cleanStore.ageRating}]`,
      'Obedeça rigorosamente às diretrizes abaixo em qualquer resposta, geração de imagem, descrição de vídeo ou roleplay. Se o pedido violar alguma regra, recuse com educação citando a restrição do Criador:',
    ];
    let n = 1;
    docParsed.activeDirectives.slice(0, 20).forEach((d) => {
      lines.push(`${n++}. [App Todo] ${d}`);
    });
    activeRules.slice(0, 20).forEach((r) => {
      const termsNote = r.blockedTerms?.length ? ` (Termos bloqueados: ${r.blockedTerms.join(', ')})` : '';
      lines.push(`${n++}. [${scopeLabelPt(r.scope)}] ${stripRuleAsterisks(r.title)}: ${stripRuleAsterisks(r.directive)}${termsNote}`);
    });
    return lines.join('\n');
  }

  return {
    VALID_SCOPES,
    VALID_AGE_RATINGS,
    DEFAULT_RULES,
    DEFAULT_RULES_DOCUMENT,
    getRulesFilePath,
    stripRuleAsterisks,
    parseDocumentDirectives,
    normalizeRule,
    createDefaultStore,
    ensureStoreShape,
    readRulesStore,
    writeRulesStore,
    upsertRule,
    toggleRule,
    deleteRule,
    updateRulesSettings,
    updateRulesDocument,
    extractInferredBlockedPhrases,
    getActiveRulesForScopes,
    getInformationalNotices,
    checkContentAgainstRules,
    buildRulesPromptBlock,
    scopeLabelPt,
  };
}));
