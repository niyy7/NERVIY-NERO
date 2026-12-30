(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NerviyPersistenceAudit = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const SCHEMA_VERSION = 1;
  const SESSION_TTL_DAYS = 90;

  const TIER_META = {
    permanent_cloud_local: {
      id: 'permanent_cloud_local',
      label: 'Permanente (Nuvem + Dispositivo)',
      shortLabel: 'Nuvem + Local',
      desc: 'Salvo no Firestore e com backup automático em IndexedDB para sobreviver a dias, reinícios do servidor e troca de aparelho.',
    },
    permanent_local: {
      id: 'permanent_local',
      label: 'Local Permanente (Dispositivo)',
      shortLabel: 'Só Dispositivo',
      desc: 'Mantido em IndexedDB/localStorage por ser mídia pesada, cache visual rápido ou preferência de dispositivo.',
    },
    ephemeral_session: {
      id: 'ephemeral_session',
      label: 'Temporário (Sessão / Segredo)',
      shortLabel: 'Temporário',
      desc: 'Nunca é gravado em backup de nuvem por segurança (tokens/senhas) ou por ser estado momentâneo de tela.',
    },
  };

  // Complete inventory of what NERVIY & KlyraTalk do and whether each option must be saved forever.
  const PERSISTENCE_CATALOG = [
    // Conta & Sessão
    { id: 'auth_session_90d', group: 'Conta & Sessão', label: 'Sessão conectada (90 dias + renovação)', tier: 'permanent_cloud_local', storage: 'Cookie HttpOnly + Firebase Auth', scope: 'session', field: 'sessionExpiresAt', reason: 'Evita digitar login/dados toda vez que o app fecha ou o servidor reinicia.' },
    { id: 'user_profile', group: 'Perfil & Identidade', label: 'Nome, apelido, bio, status e região', tier: 'permanent_cloud_local', storage: 'Firestore userProfiles + IndexedDB', scope: 'profile', field: 'displayName', reason: 'Identidade principal do usuário em todos os dispositivos.' },
    { id: 'user_avatar_banner', group: 'Perfil & Identidade', label: 'Avatar e banner (compactados)', tier: 'permanent_cloud_local', storage: 'Firestore userProfiles + IndexedDB', scope: 'profile', field: 'avatarUrl', reason: 'Preserva foto e enquadramento mesmo após atualizações do app.' },
    { id: 'onboarding_done', group: 'Conta & Sessão', label: 'Status de onboarding concluído', tier: 'permanent_cloud_local', storage: 'Firestore + Accounts + IndexedDB', scope: 'profile', field: 'onboardingDone', reason: 'Impede que o app peça cadastro inicial novamente.' },

    // NERVIY Núcleo & IA
    { id: 'interface_mode', group: 'NERVIY Núcleo & IA', label: 'Modo de interface (NEXUS / Flock)', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'interfaceMode', reason: 'Escolha principal de experiência ao abrir o app.' },
    { id: 'active_model', group: 'NERVIY Núcleo & IA', label: 'Modelo de IA e nível de esforço', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'activeModel', reason: 'Mantém seu motor neural favorito selecionado sempre.' },
    { id: 'active_agent', group: 'NERVIY Núcleo & IA', label: 'Agente ativo e modo JARVIS', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'activeAgent', reason: 'Mantém o estilo de resposta configurado.' },
    { id: 'hud_config', group: 'NERVIY Núcleo & IA', label: 'Configurações de HUD e qualidade visual', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'hudConfig', reason: 'Preserva densidade, tema e efeitos visuais escolhidos.' },
    { id: 'graphics_config', group: 'NERVIY Núcleo & IA', label: 'Configurações gráficas e estilo de foto', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'graphicsConfig', reason: 'Mantém aparência calibrada em todos os acessos.' },
    { id: 'voice_config', group: 'NERVIY Núcleo & IA', label: 'Voz ativa e preferências de áudio', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'voiceConfig', reason: 'Evita reconfigurar voz, velocidade e ativação a cada uso.' },
    { id: 'latency_weather', group: 'NERVIY Núcleo & IA', label: 'Região de latência, clima e auto-heal', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'weatherCity', reason: 'Preferências regionais e de estabilidade contínua.' },
    { id: 'memory_items', group: 'NERVIY Núcleo & IA', label: 'Memória persistente e switch ativado', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'memory', reason: 'Contexto que a IA precisa lembrar por meses.' },
    { id: 'projects_missions', group: 'NERVIY Núcleo & IA', label: 'Projetos, missões e projeto ativo', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'projects', reason: 'Trabalho do usuário — perda é inaceitável.' },
    { id: 'custom_commands', group: 'NERVIY Núcleo & IA', label: 'Comandos personalizados e skills favoritas', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'customCommands', reason: 'Produtividade e atalhos criados pelo usuário.' },
    { id: 'disabled_modules', group: 'NERVIY Núcleo & IA', label: 'Módulos ativados/desativados', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'disabledModules', reason: 'Personalização estrutural do painel.' },
    { id: 'chat_conversations', group: 'NERVIY Núcleo & IA', label: 'Conversas e histórico recente (sem blobs)', tier: 'permanent_cloud_local', storage: 'Firestore appWorkspaceState + IndexedDB', scope: 'app', field: 'conversations', reason: 'Continua conversas exatamente de onde parou.' },
    { id: 'global_rules_brand', group: 'NERVIY Núcleo & IA', label: 'Regras globais e ícone do app (Criador)', tier: 'permanent_cloud_local', storage: 'Firestore appConfig + IndexedDB', scope: 'app', field: 'appDisplayName', reason: 'Identidade e governança global do NERVIY-NERO.' },
    { id: 'servion_snapshot', group: 'NERVIY Núcleo & IA', label: 'Evolução e inteligência do NEXUS SERVION', tier: 'permanent_cloud_local', storage: 'Firestore nerviyServion + IndexedDB', scope: 'app', field: 'workspaceProfile', reason: 'Garante que o aprendizado acumulado não seja perdido.' },

    // KlyraTalk & +18
    { id: 'kl_theme_lang', group: 'KlyraTalk & +18', label: 'Tema e idioma do KlyraTalk', tier: 'permanent_cloud_local', storage: 'Firestore klyraProfiles + klyraStateJson', scope: 'klyra', field: 'lang', reason: 'Aparência e idioma consistentes ao reabrir.' },
    { id: 'kl_age_tier', group: 'KlyraTalk & +18', label: 'Verificação de idade e camada SFW/+18', tier: 'permanent_cloud_local', storage: 'Firestore klyraProfiles + IndexedDB + Servidor', scope: 'klyraSettings', field: 'communityTier', reason: 'Impede re-perguntar idade e mantém isolamento seguro SFW/+18.' },
    { id: 'kl_include_nsfw', group: 'KlyraTalk & +18', label: 'Filtro +18 ativado no Explorar', tier: 'permanent_cloud_local', storage: 'Firestore klyraStateJson + IndexedDB', scope: 'klyra', field: 'includeNsfw', reason: 'Corrige bug onde +18 desativava visualmente ao sair do app.' },
    { id: 'kl_personal_info', group: 'KlyraTalk & +18', label: 'Informações pessoais (nome, gênero, bio, exibir)', tier: 'permanent_cloud_local', storage: 'Firestore klyraStateJson + IndexedDB', scope: 'klyraSettings', field: 'displayName', reason: 'Evita redigitar perfil pessoal no KlyraTalk.' },
    { id: 'kl_switches', group: 'KlyraTalk & +18', label: 'Switches (fonte, voz auto, push, Enter)', tier: 'permanent_cloud_local', storage: 'Firestore klyraStateJson + IndexedDB', scope: 'klyraSettings', field: 'autoVoicePlay', reason: 'Todas as chaves de Configurações devem sobreviver a reloads.' },
    { id: 'kl_safety_switches', group: 'KlyraTalk & +18', label: 'Modo Puro e Controle Parental', tier: 'permanent_cloud_local', storage: 'Firestore klyraStateJson + IndexedDB', scope: 'klyraSettings', field: 'pureMode', reason: 'Escolhas críticas de segurança e conforto.' },
    { id: 'kl_nexus_learning', group: 'KlyraTalk & +18', label: 'Aprendizado de emoção do NEXUS (opt-in/out)', tier: 'permanent_cloud_local', storage: 'Firestore klyraStateJson + IndexedDB', scope: 'klyraSettings', field: 'nexusEmotionLearning', reason: 'Respeita permanentemente a preferência de privacidade.' },
    { id: 'kl_discover_filters', group: 'KlyraTalk & +18', label: 'Aba Explorar, categoria, ordem e filtros', tier: 'permanent_cloud_local', storage: 'Firestore klyraStateJson + IndexedDB', scope: 'klyra', field: 'discoverMode', reason: 'Volta sempre para o feed e filtro preferidos.' },
    { id: 'kl_social_lists', group: 'KlyraTalk & +18', label: 'Favoritos, assinaturas e lista de bloqueio', tier: 'permanent_cloud_local', storage: 'Firestore klyraStateJson + IndexedDB', scope: 'klyra', field: 'favoriteIds', reason: 'Relações e bloqueios pessoais nunca podem sumir.' },
    { id: 'kl_drafts', group: 'KlyraTalk & +18', label: 'Rascunhos de mensagens por personagem', tier: 'permanent_cloud_local', storage: 'Firestore klyraStateJson + IndexedDB', scope: 'klyra', field: 'chatDraftsByChar', reason: 'Evita perder texto digitado ao alternar de app.' },
    { id: 'kl_creations', group: 'KlyraTalk & +18', label: 'Personagens, histórias e lorebooks criados', tier: 'permanent_cloud_local', storage: 'Firestore coleções Klyra + Servidor', scope: 'klyra', field: 'discoverTab', reason: 'Conteúdo autoral do usuário salvo permanentemente.' },

    // Estúdio & Mídias (Local Permanente)
    { id: 'heavy_media_blobs', group: 'Estúdio & Mídias', label: 'Vídeos, áudios pesados e imagens originais', tier: 'permanent_local', storage: 'IndexedDB / Storage local', scope: 'local', field: 'hdMediaCache', reason: 'Arquivos acima de 1 MB excedem o limite por documento do Firestore.' },
    { id: 'graphics_hd_cache', group: 'Estúdio & Mídias', label: 'Cache de texturas/gráficos HD e offline shell', tier: 'permanent_local', storage: 'IndexedDB + Service Worker Cache', scope: 'local', field: 'offlineShell', reason: 'Acelera abertura do app; pode ser regerado se limpo.' },
    { id: 'ui_scroll_state', group: 'Estúdio & Mídias', label: 'Posição de rolagem e último zoom visual', tier: 'permanent_local', storage: 'localStorage', scope: 'local', field: 'uiScrollCache', reason: 'Conforto local por aparelho; não precisa consumir cota de nuvem.' },

    // Temporário & Segredos (Nunca salvar em snapshot de nuvem)
    { id: 'secrets_keys', group: 'Temporário & Segredos', label: 'Senhas, tokens de API e chaves do Cofre', tier: 'ephemeral_session', storage: 'Servidor criptografado (AES-256) / RAM', scope: 'secret', field: 'apiKey', isSecret: true, reason: 'PROIBIDO salvar em backup JSON, Firestore do cliente ou localStorage.' },
    { id: 'streaming_buffers', group: 'Temporário & Segredos', label: 'Buffers de streaming de IA e indicadores "Digitando"', tier: 'ephemeral_session', storage: 'Memória RAM', scope: 'ram', field: 'chatStreamText', reason: 'Dado transitório que perde sentido ao fechar a tela.' },
    { id: 'loading_modal_flags', group: 'Temporário & Segredos', label: 'Flags de loading, modais abertos e travas de turno', tier: 'ephemeral_session', storage: 'Memória RAM', scope: 'ram', field: 'modalState', reason: 'Reabrir um modal ou travar botão após horas causaria bugs.' },
  ];

  const SECRET_KEY_RE = /(password|senha|secret|api[_-]?key|id[_-]?token|access[_-]?token|refresh[_-]?token|private[_-]?key|pin1|pin2)/i;

  function hasValue(obj, key) {
    if (!obj || typeof obj !== 'object') return false;
    const val = obj[key];
    if (val === undefined || val === null) return false;
    if (typeof val === 'string') return val.length > 0;
    if (Array.isArray(val)) return true;
    return true;
  }

  function detectLeakedSecrets(payload) {
    const leaks = [];
    const seen = new Set();
    const walk = (node, prefix) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        node.slice(0, 20).forEach((item, i) => walk(item, `${prefix}[${i}]`));
        return;
      }
      for (const [k, v] of Object.entries(node)) {
        const path = prefix ? `${prefix}.${k}` : k;
        if (SECRET_KEY_RE.test(k) && v !== '' && v !== null && v !== undefined && v !== false) {
          if (!seen.has(path)) {
            seen.add(path);
            leaks.push(path);
          }
        }
        if (v && typeof v === 'object' && path.split('.').length < 4) {
          walk(v, path);
        }
      }
    };
    walk(payload, '');
    return leaks;
  }

  function stripSecretsDeep(value) {
    if (Array.isArray(value)) return value.map(stripSecretsDeep);
    if (!value || typeof value !== 'object') return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY_RE.test(k)) continue;
      out[k] = stripSecretsDeep(v);
    }
    return out;
  }

  function auditPersistence(ctx = {}) {
    const appState = ctx.appState && typeof ctx.appState === 'object' ? ctx.appState : {};
    const klyraPrefs = ctx.klyraPrefs && typeof ctx.klyraPrefs === 'object' ? ctx.klyraPrefs : {};
    const klyraSettings = ctx.klyraSettings && typeof ctx.klyraSettings === 'object' ? ctx.klyraSettings : {};
    const cloudStatus = ctx.cloudStatus && typeof ctx.cloudStatus === 'object' ? ctx.cloudStatus : {};
    const sessionInfo = ctx.sessionInfo && typeof ctx.sessionInfo === 'object' ? ctx.sessionInfo : {};
    const cloudReady = Boolean(cloudStatus.signedIn && !cloudStatus.error);
    const localReady = ctx.localVaultAvailable !== false;

    const counts = {
      permanent_cloud_local: 0,
      permanent_local: 0,
      ephemeral_session: 0,
      synced: 0,
      pending: 0,
      localOnly: 0,
      ephemeralOk: 0,
    };

    const items = PERSISTENCE_CATALOG.map((entry) => {
      counts[entry.tier] = (counts[entry.tier] || 0) + 1;
      let status = 'synced';
      let present = true;

      if (entry.tier === 'ephemeral_session') {
        status = 'ephemeral_ok';
        counts.ephemeralOk += 1;
      } else if (entry.tier === 'permanent_local') {
        status = localReady ? 'local_only' : 'pending';
        if (status === 'local_only') counts.localOnly += 1;
        else counts.pending += 1;
      } else {
        // permanent_cloud_local
        if (entry.scope === 'session') {
          present = Boolean(sessionInfo.userAuthenticated || sessionInfo.creatorDeviceTrusted || cloudStatus.signedIn);
          status = present && Number(sessionInfo.sessionTtlDays || SESSION_TTL_DAYS) >= 30 ? 'synced' : 'pending';
        } else if (entry.scope === 'profile') {
          present = hasValue(appState.auth?.user || appState.profile || appState, entry.field)
            || Boolean(appState.auth?.user?.onboardingDone && entry.field === 'onboardingDone')
            || hasValue(klyraSettings, entry.field);
          status = cloudReady ? 'synced' : (localReady ? 'pending' : 'pending');
        } else if (entry.scope === 'klyra') {
          present = hasValue(klyraPrefs, entry.field);
          status = cloudReady && !ctx.hasPendingCloudWrites ? 'synced' : 'pending';
        } else if (entry.scope === 'klyraSettings') {
          present = hasValue(klyraSettings, entry.field) || hasValue(klyraPrefs.userSettingsSnapshot, entry.field);
          status = cloudReady && !ctx.hasPendingCloudWrites ? 'synced' : 'pending';
        } else {
          present = hasValue(appState, entry.field);
          status = cloudReady && !ctx.hasPendingCloudWrites ? 'synced' : 'pending';
        }
        if (status === 'synced') counts.synced += 1;
        else counts.pending += 1;
      }

      return { ...entry, present, status };
    });

    const secretsLeaked = [
      ...detectLeakedSecrets(klyraPrefs),
      ...detectLeakedSecrets(klyraSettings),
    ];

    const cloudItemsTotal = counts.permanent_cloud_local || 1;
    const baseScore = Math.round(((counts.synced + (localReady ? counts.permanent_local : 0)) / (cloudItemsTotal + counts.permanent_local)) * 100);
    const penalty = secretsLeaked.length > 0 ? Math.min(40, secretsLeaked.length * 10) : 0;
    const scorePct = Math.max(0, Math.min(100, baseScore - penalty));

    return {
      schemaVersion: SCHEMA_VERSION,
      auditedAt: Date.now(),
      sessionTtlDays: Number(sessionInfo.sessionTtlDays || SESSION_TTL_DAYS),
      cloudReady,
      localReady,
      total: items.length,
      counts,
      scorePct,
      pendingIds: items.filter((i) => i.status === 'pending').map((i) => i.id),
      secretsLeaked,
      items,
    };
  }

  function buildSafeExportSnapshot({ appState = {}, klyraPrefs = {}, klyraSettings = {} } = {}) {
    return {
      format: 'nerviy_persistent_backup_v1',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: Date.now(),
      appWorkspace: stripSecretsDeep({
        workspaceProfile: appState.workspaceProfile,
        interfaceMode: appState.interfaceMode || 'nexus',
        activeModel: appState.activeModel || 'nexus-neural-free',
        effortLevel: appState.effortLevel || 'default',
        activeAgent: appState.activeAgent || 'auto',
        jarvisMode: Boolean(appState.jarvisMode),
        voiceEnabled: Boolean(appState.voiceEnabled),
        voiceConfig: appState.voiceConfig || {},
        hudConfig: appState.hudConfig || {},
        graphicsConfig: appState.graphicsConfig || {},
        photoStyleConfig: appState.photoStyleConfig || {},
        weatherCity: appState.weatherCity || '',
        autoHeal7ms: appState.autoHeal7ms !== false,
        latencyRegionMode: appState.latencyRegionMode || 'both',
        effortAnimStyle: appState.effortAnimStyle || 'matrix',
        memoryEnabled: appState.memoryEnabled !== false,
        memory: Array.isArray(appState.memory) ? appState.memory.slice(0, 80) : [],
        projects: Array.isArray(appState.projects) ? appState.projects.slice(0, 80) : [],
        activeProjectId: appState.activeProjectId || null,
        missions: Array.isArray(appState.missions) ? appState.missions.slice(0, 80) : [],
        favoriteSkills: Array.isArray(appState.favoriteSkills) ? appState.favoriteSkills : [],
        disabledModules: Array.isArray(appState.disabledModules) ? appState.disabledModules : [],
        customCommands: Array.isArray(appState.customCommands) ? appState.customCommands.slice(0, 30) : [],
        appDisplayName: appState.appDisplayName || 'NERVIY-NERO',
        chatAssistantName: appState.chatAssistantName || 'ORIO',
        clientUpdatedMs: Date.now(),
      }),
      klyraWorkspace: stripSecretsDeep({
        ...klyraPrefs,
        userSettingsSnapshot: stripSecretsDeep(klyraSettings),
        clientUpdatedMs: Date.now(),
      }),
    };
  }

  function validateImportSnapshot(raw) {
    let parsed = raw;
    if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw);
      } catch {
        return { valid: false, error: 'Arquivo JSON inválido.' };
      }
    }
    if (!parsed || typeof parsed !== 'object' || parsed.format !== 'nerviy_persistent_backup_v1') {
      return { valid: false, error: 'Este arquivo não é um backup válido do NERVIY.' };
    }
    const appWorkspace = parsed.appWorkspace && typeof parsed.appWorkspace === 'object'
      ? stripSecretsDeep(parsed.appWorkspace)
      : {};
    const klyraWorkspace = parsed.klyraWorkspace && typeof parsed.klyraWorkspace === 'object'
      ? stripSecretsDeep(parsed.klyraWorkspace)
      : {};
    return {
      valid: true,
      exportedAt: Number(parsed.exportedAt || Date.now()),
      appWorkspace,
      klyraWorkspace,
    };
  }

  return {
    SCHEMA_VERSION,
    SESSION_TTL_DAYS,
    TIER_META,
    PERSISTENCE_CATALOG,
    detectLeakedSecrets,
    stripSecretsDeep,
    auditPersistence,
    buildSafeExportSnapshot,
    validateImportSnapshot,
  };
}));
