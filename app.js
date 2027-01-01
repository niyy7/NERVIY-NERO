(function () {
  try {
    if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      localStorage.removeItem('nexus_saved_user');
      sessionStorage.removeItem('nexus_guest_mode');
    }
  } catch {}
  // Case A Google Maps Platform Quota Defense (Tier 1)
  window.gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { source: 'gm_authFailure' } }));
  };
  const origConsoleError = console.error.bind(console);
  console.error = (...args) => {
    origConsoleError(...args);
    try {
      const joined = args.map((a) => String(a ?? '')).join(' ');
      if (/OverQuotaMapError|QuotaExceededError/i.test(joined)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { source: 'console.error' } }));
      }
    } catch {
      // Ignore inspection errors
    }
  };

  const STORAGE_KEY = 'nexus-orion-state-v3';
  const LEGACY_CONV_KEY = 'nexus-orion-conversations-v2';
  const LEGACY_MEM_KEY = 'nexus-orion-memory-v1';
  const ACCESS_KEY = 'nexus-orion-access-code';
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const MAX_IMAGE_SIDE = 1600;
  const MAX_ATTACHMENTS = 4;
  const MAX_DOC_BYTES = 200 * 1024;

  const $ = (id) => document.getElementById(id);

  const WORKSPACE_PROFILES = {
    central: { defaultAgent: 'auto', tools: ['project-scanner', 'code-diff', 'data-archive', 'simulation-lab', 'vfx-lab', 'game-designer', 'flow-builder', 'backup-protocol'] },
    roblox: { defaultAgent: 'roblox-expert', tools: ['vfx-lab', 'animation-lab', 'game-designer', 'project-scanner', 'simulation-lab', 'code-converter', 'holo-designer', 'data-archive'] },
    programacao: { defaultAgent: 'coder', tools: ['code-diff', 'format-engine', 'code-converter', 'flow-builder', 'project-scanner', 'data-archive', 'knowledge-cards', 'backup-protocol'] },
    estudos: { defaultAgent: 'researcher', tools: ['knowledge-cards', 'universal-translator', 'idea-constellation', 'data-archive', 'temporal-map', 'format-engine', 'audio-reactor', 'backup-protocol'] },
    projetos: { defaultAgent: 'planner', tools: ['project-pulse', 'temporal-map', 'project-scanner', 'flow-builder', 'data-archive', 'signal-center', 'custom-deck', 'backup-protocol'] },
  };

  const state = {
    activeView: 'central',
    viewHistory: [],
    activeSkillId: null,
    skillFilter: 'all',
    skillSearch: '',
    systemTab: 'overview',
    centralDockTab: 'convs',
    workspaceProfile: 'central',
    conversations: [],
    activeId: null,
    drafts: { chat: '' },
    attachments: [],
    docAttachments: [],
    sending: false,
    controller: null,
    activeWorkingAgent: null,
    eyeEnabled: false,
    memoryEnabled: true,
    voiceEnabled: true,
    voiceConfig: {
      preset: 'reze_suave',
      voiceStyleMode: 'current',
      voiceEngine: 'auto',
      voiceURI: '',
      rate: 0.92,
      pitch: 1.06,
      volume: 0.96,
    },
    stream: null,
    frameCandidates: [],
    memory: [],
    projects: [],
    activeProjectId: '',
    missions: [],
    milestones: [],
    archive: [],
    cards: [],
    flows: null,
    constellation: null,
    holoElements: null,
    customCommands: [],
    customDeck: ['w-health', 'w-missions', 'w-pulse', 'w-recap'],
    favoriteSkills: ['code-diff', 'data-archive', 'vfx-lab'],
    disabledModules: [],
    signals: [],
    signalFilter: 'all',
    errorLogs: [],
    errorFilter: 'all',
    activityLogs: [],
    checksRun: 0,
    lastBackupAt: null,
    lastDiagnostics: null,
    lastProjectScan: null,
    health: { ok: false, configured: false, providers: {} },
    autoHeal7ms: true,
    regionalEdge: null,
    auth: (() => {
      // Security: Do not auto-restore saved user from localStorage for public web preview visitors
      return {
        closedBeta: true,
        required: false,
        authenticated: true,
        userAuthenticated: false,
        user: null,
        oauthProviders: {},
        redirectUris: {},
      };
    })(),
    bootPlayed: false,
    authLoaded: false,
    modelMatrix: [],
    effortTiers: [],
    latencyHistory: [],
    fpsHistory: [],
    routesHistory: [12, 13, 13, 14, 15, 14, 15],
    trafficHistory: [742, 768, 804, 830, 862, 879, 892.4],
    selectedOutageId: 'normal',
    hudConfig: {
      cinemaMode: true,
      clock: true,
      agents: true,
      score: true,
      quickDock: true,
      density: 'padrao',
      visualQuality: 'AUTO',
      chatEnvMode: 'atmosphere',
      uiMotionLevel: '120hz-reactive',
    },
    graphicsConfig: window.NexusGraphicsCore
      ? { ...window.NexusGraphicsCore.DEFAULT_GRAPHICS_CONFIG }
      : {
        preset: 'alto',
        maxFps: 165,
        dprCap: 1.85,
        textureSize: 2048,
        particleScale: 1.0,
        shadowsGlow: 'high',
        antialias: true,
        atmosphere: true,
        backdropBlur: 'medium',
        m55Boost: true,
        customMode: false,
      },
    valkyrieConfig: {
      enabled: true,
      placement: 'banner',
      fit: 'cover',
      glow: 'cyan-fire',
      opacity: 0.9,
      customUrl: '',
      bannerCollapsed: false,
    },
    photoStyleConfig: window.NexusGraphicsCore
      ? { ...window.NexusGraphicsCore.DEFAULT_PHOTO_STYLE }
      : {
        exportFormat: 'image/webp',
        exportQuality: 88,
        aspectShape: 'square',
        objectFit: 'cover',
        zoom: 100,
        panX: 50,
        panY: 50,
        rotation: 0,
        brightness: 100,
        contrast: 104,
        saturate: 108,
        blur: 0,
        borderWidth: 2,
        borderRadius: 14,
        borderStyle: 'gradient-neon',
        borderColor: '#2ac8ff',
        glowIntensity: 65,
        shadowDepth: 55,
      },
    interfaceMode: 'nexus',
    creatorPhoto: '',
    brandEmblemUrl: '',
    appDisplayName: 'NEXUS AXIOM',
    chatAssistantName: 'ORIO',
    chatAssistantAvatarUrl: '',
    aiAvatars: {},
    launcherIconConfig: {
      url: '',
      shape: 'squircle',
      bgColor: '#02050b',
      paddingPct: 8,
      updatedAt: 0,
    },
    references: [],
    weatherData: null,
    weatherCity: '',
    simType: 'combat',
    simParams: null,
    diffLeft: null,
    diffRight: null,
    formatInput: null,
    archiveSearch: '',
    archiveCat: 'all',
    cardSearch: '',
    sessionStartedAt: Date.now(),
    lastHealthLatencyMs: 0,
    lastApiLatencyMs: 0,
    serverPingMs: null,
    edgePingMs: null,
    edgeColo: '',
    latencyRegionMode: 'both',
    effortAnimStyle: 'matrix',
    effortLevel: 'default',
  };

  let globe = null;
  let clockInterval = null;
  let lastRenderedChatKey = '';
  const stateObserver = window.NexusStateObserver ? window.NexusStateObserver.createObserver() : null;

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[c]);
  }

  function formatDuration(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => el.classList.remove('show'), 3600);
  }

  function logActivity(module, message) {
    state.activityLogs.unshift({ id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), module, message });
    state.activityLogs = state.activityLogs.slice(0, 60);
    saveState();
    renderRightTelemetry();
  }

  function addSignal(title, message, level = 'common') {
    state.signals.unshift({ id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), title, message, level, read: false });
    state.signals = state.signals.slice(0, 60);
    saveState();
    updateNotifBadge();
  }

  window.__nexusGetErrorLogs = () => (Array.isArray(state.errorLogs) ? state.errorLogs : []);

  window.__nexusResolveErrorLogs = (resolvedFingerprints = [], resolvedLogIds = [], clearAll = false) => {
    if (!Array.isArray(state.errorLogs)) state.errorLogs = [];
    if (clearAll) {
      state.errorLogs = [];
    } else {
      const fpSet = new Set(Array.isArray(resolvedFingerprints) ? resolvedFingerprints : []);
      const idSet = new Set(Array.isArray(resolvedLogIds) ? resolvedLogIds : []);
      if (fpSet.size > 0 || idSet.size > 0) {
        state.errorLogs = state.errorLogs.filter((entry) => {
          if (entry?.id && idSet.has(entry.id)) return false;
          if (entry?.fingerprint && fpSet.has(entry.fingerprint)) return false;
          // Also match hashed sys_err fingerprint if NerviyBugAgent exposes computeLogFingerprint
          if (typeof window.NerviyBugAgent?.computeLogFingerprint === 'function') {
            const computed = window.NerviyBugAgent.computeLogFingerprint(entry);
            if (fpSet.has(computed)) return false;
          }
          return true;
        });
      }
    }
    saveState();
    renderNexusScore();
    syncGlobeTelemetry();
    try { window.dispatchEvent(new CustomEvent('nerviy:errors-updated', { detail: { count: state.errorLogs.length } })); } catch {}
    return state.errorLogs.length;
  };

  function logError(category, module, message, hint = '') {
    state.errorLogs.unshift({
      id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: Date.now(),
      category,
      module,
      message,
      hint,
    });
    state.errorLogs = state.errorLogs.slice(0, 80);
    try { window.NerviyBugAgent?.syncSystemErrors?.(state.errorLogs); } catch {}
    addSignal(`Erro em ${module}`, message, 'important');
    saveState();
    renderNexusScore();
    syncGlobeTelemetry();
  }

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        const keys = [
          'workspaceProfile', 'conversations', 'activeId', 'drafts', 'memoryEnabled', 'voiceEnabled', 'voiceConfig',
          'memory', 'projects', 'activeProjectId', 'missions', 'milestones', 'archive', 'cards',
          'flows', 'constellation', 'holoElements', 'customCommands', 'customDeck', 'favoriteSkills',
          'disabledModules', 'signals', 'errorLogs', 'activityLogs', 'checksRun', 'lastBackupAt',
          'hudConfig', 'graphicsConfig', 'valkyrieConfig', 'photoStyleConfig', 'interfaceMode', 'creatorPhoto', 'appDisplayName', 'chatAssistantName', 'chatAssistantAvatarUrl', 'aiAvatars', 'references', 'weatherCity', 'autoHeal7ms',
          'latencyRegionMode', 'effortAnimStyle', 'activeModel', 'effortLevel', 'activeAgent', 'jarvisMode', 'clientUpdatedMs',
        ];
        for (const k of keys) {
          if (saved[k] !== undefined) state[k] = saved[k];
        }
        if (state.hudConfig && typeof state.hudConfig === 'object') {
          if (!['120hz-reactive', 'balanced', 'minimal'].includes(state.hudConfig.uiMotionLevel)) {
            state.hudConfig.uiMotionLevel = '120hz-reactive';
          }
        }
        if (state.valkyrieConfig && typeof state.valkyrieConfig === 'object') {
          const rawPlacement = state.valkyrieConfig.placement;
          const migratedPlacement = rawPlacement === 'wallpaper'
            ? 'hidden'
            : (rawPlacement === 'all' ? 'banner' : (rawPlacement || 'banner'));
          state.valkyrieConfig = {
            enabled: true,
            fit: 'cover',
            glow: 'cyan-fire',
            opacity: 0.9,
            customUrl: '',
            bannerCollapsed: false,
            ...state.valkyrieConfig,
            placement: migratedPlacement,
          };
        }
        if (window.NexusGraphicsCore) {
          state.graphicsConfig = window.NexusGraphicsCore.normalizeGraphicsConfig(
            state.graphicsConfig || {},
            state.hudConfig?.visualQuality || ''
          );
          state.photoStyleConfig = window.NexusGraphicsCore.normalizePhotoStyle(state.photoStyleConfig || {});
        }
        if (window.NexusVoiceCore?.normalizeVoiceConfig) {
          state.voiceConfig = window.NexusVoiceCore.normalizeVoiceConfig(state.voiceConfig);
        }
        if (state.interfaceMode !== 'flock') state.interfaceMode = 'nexus';
        if (!state.drafts || typeof state.drafts !== 'object') state.drafts = { chat: '' };
      } else {
        // Migrate legacy v2 conversations & memory cleanly
        const legConv = JSON.parse(localStorage.getItem(LEGACY_CONV_KEY) || 'null');
        if (legConv?.conversations) state.conversations = legConv.conversations;
        if (legConv?.activeId) state.activeId = legConv.activeId;
        const legMem = JSON.parse(localStorage.getItem(LEGACY_MEM_KEY) || 'null');
        if (Array.isArray(legMem)) state.memory = legMem;
      }
    } catch {
      // Ignore corrupt storage
    }

    state.conversations = (Array.isArray(state.conversations) ? state.conversations : []).slice(0, 100).map((c) => ({
      ...c,
      messages: Array.isArray(c.messages) ? c.messages.slice(-200).map((m) => ({
        ...m,
        image: null,
        images: null,
        imageOmitted: Boolean(m.image || m.images || m.imageOmitted),
      })) : [],
    }));
    if (!state.conversations.some((c) => c.id === state.activeId)) {
      state.activeId = state.conversations[0]?.id || null;
    }
    applyHudConfig();
    applyGraphicsConfig();
  }

  function writeSavedUserSafely(user) {
    if (!user) return;
    try {
      localStorage.setItem(SAVED_USER_KEY, JSON.stringify(user));
    } catch {
      try {
        const slim = {
          ...user,
          avatar: user.avatar && typeof user.avatar === 'object'
            ? { ...user.avatar, url: String(user.avatar.url || '').length > 48000 ? '' : user.avatar.url }
            : user.avatar,
          banner: user.banner && typeof user.banner === 'object'
            ? { ...user.banner, url: String(user.banner.url || '').length > 48000 ? '' : user.banner.url }
            : user.banner,
          preferences: user.preferences ? {
            ...user.preferences,
            creatorPhoto: String(user.preferences.creatorPhoto || '').length > 48000 ? '' : user.preferences.creatorPhoto,
            chatAssistantAvatarUrl: String(user.preferences.chatAssistantAvatarUrl || '').length > 48000 ? '' : user.preferences.chatAssistantAvatarUrl,
            valkyrieConfig: user.preferences.valkyrieConfig ? {
              ...user.preferences.valkyrieConfig,
              customUrl: String(user.preferences.valkyrieConfig.customUrl || '').length > 48000 ? '' : user.preferences.valkyrieConfig.customUrl,
            } : undefined,
          } : undefined,
        };
        localStorage.setItem(SAVED_USER_KEY, JSON.stringify(slim));
      } catch {
        // Quota exceeded even for slim cache; server store holds full user record
      }
    }
  }

  function saveState() {
    const buildPayload = (stripHeavyMedia = false) => ({
      workspaceProfile: state.workspaceProfile,
      conversations: state.conversations.map((c) => ({
        ...c,
        messages: c.messages.map(({ image, images, ...m }) => ({ ...m, imageOmitted: Boolean(image || images || m.imageOmitted) })),
      })),
      activeId: state.activeId,
      drafts: state.drafts || { chat: '' },
      memoryEnabled: state.memoryEnabled,
      voiceEnabled: state.voiceEnabled,
      voiceConfig: state.voiceConfig,
      memory: state.memory.slice(0, 80),
      projects: state.projects.slice(0, 80),
      activeProjectId: state.activeProjectId,
      missions: state.missions.slice(0, 80),
      milestones: state.milestones.slice(0, 120),
      archive: state.archive.slice(0, 120),
      cards: state.cards.slice(0, 150),
      flows: state.flows,
      constellation: state.constellation,
      holoElements: state.holoElements,
      customCommands: state.customCommands.slice(0, 30),
      customDeck: state.customDeck,
      favoriteSkills: state.favoriteSkills,
      disabledModules: state.disabledModules,
      signals: state.signals.slice(0, 60),
      errorLogs: state.errorLogs.slice(0, 80),
      activityLogs: state.activityLogs.slice(0, 60),
      checksRun: state.checksRun,
      lastBackupAt: state.lastBackupAt,
      hudConfig: state.hudConfig,
      graphicsConfig: state.graphicsConfig,
      valkyrieConfig: stripHeavyMedia && String(state.valkyrieConfig?.customUrl || '').startsWith('data:')
        ? { ...state.valkyrieConfig, customUrl: '' }
        : state.valkyrieConfig,
      photoStyleConfig: state.photoStyleConfig,
      interfaceMode: state.interfaceMode || 'nexus',
      creatorPhoto: stripHeavyMedia && String(state.creatorPhoto || '').startsWith('data:')
        ? ''
        : (state.creatorPhoto || ''),
      appDisplayName: state.appDisplayName || 'NERVIY-NERO',
      chatAssistantName: state.chatAssistantName || 'ORIO',
      chatAssistantAvatarUrl: stripHeavyMedia && String(state.chatAssistantAvatarUrl || '').startsWith('data:')
        ? ''
        : (state.chatAssistantAvatarUrl || ''),
      references: (state.references || []).filter((r) => !r.sessionOnly).slice(0, 24),
      weatherCity: state.weatherCity || '',
      autoHeal7ms: state.autoHeal7ms !== false,
      latencyRegionMode: state.latencyRegionMode || 'both',
      effortAnimStyle: state.effortAnimStyle || 'matrix',
      activeModel: $('aiPowerMode')?.value || state.activeModel || 'nexus-neural-free',
      effortLevel: state.effortLevel || 'default',
      activeAgent: state.activeAgent || 'auto',
      jarvisMode: Boolean(state.jarvisMode),
      clientUpdatedMs: Date.now(),
    });

    const fullPayload = buildPayload(false);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fullPayload));
    } catch {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(buildPayload(true)));
      } catch {
        showToast('Armazenamento local cheio. Suas fotos e ajustes seguem salvos na sua conta.');
      }
    }
    try {
      window.NexusCloudSync?.saveAppSettings?.({
        workspaceProfile: fullPayload.workspaceProfile,
        appDisplayName: fullPayload.appDisplayName,
        chatAssistantName: fullPayload.chatAssistantName,
        milestones: (fullPayload.milestones || []).slice(0, 60),
        archive: (fullPayload.archive || []).slice(0, 60),
        cards: (fullPayload.cards || []).slice(0, 80),
        flows: fullPayload.flows,
        customDeck: fullPayload.customDeck,
        lastBackupAt: fullPayload.lastBackupAt,
        voiceEnabled: fullPayload.voiceEnabled,
        voiceConfig: fullPayload.voiceConfig,
        hudConfig: fullPayload.hudConfig,
        graphicsConfig: fullPayload.graphicsConfig,
        photoStyleConfig: fullPayload.photoStyleConfig,
        interfaceMode: fullPayload.interfaceMode,
        latencyRegionMode: fullPayload.latencyRegionMode,
        effortAnimStyle: fullPayload.effortAnimStyle,
        weatherCity: fullPayload.weatherCity,
        autoHeal7ms: fullPayload.autoHeal7ms,
        activeModel: fullPayload.activeModel,
        effortLevel: fullPayload.effortLevel,
        activeAgent: fullPayload.activeAgent,
        jarvisMode: fullPayload.jarvisMode,
        memoryEnabled: fullPayload.memoryEnabled,
        memory: (fullPayload.memory || []).slice(0, 60),
        projects: (fullPayload.projects || []).slice(0, 40),
        activeProjectId: fullPayload.activeProjectId,
        missions: (fullPayload.missions || []).slice(0, 40),
        favoriteSkills: fullPayload.favoriteSkills || [],
        disabledModules: fullPayload.disabledModules || [],
        customCommands: (fullPayload.customCommands || []).slice(0, 20),
        drafts: fullPayload.drafts || { chat: '' },
        activeId: fullPayload.activeId,
        conversations: (fullPayload.conversations || []).slice(0, 12).map((c) => ({
          ...c,
          messages: (c.messages || []).slice(-30).map(({ image, images, ...m }) => ({ ...m, imageOmitted: Boolean(image || images || m.imageOmitted) })),
        })),
        clientUpdatedMs: fullPayload.clientUpdatedMs,
      });
    } catch {}
  }

  // Universal auto-save guarantee when closing, switching tabs or updating the app on mobile
  try {
    window.addEventListener('pagehide', () => {
      try { saveState(); } catch {}
      try { window.NexusCloudSync?.flushWorkspaceToCloud?.(); } catch {}
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        try { saveState(); } catch {}
        try { window.NexusCloudSync?.flushWorkspaceToCloud?.(); } catch {}
      }
    });
  } catch {}

  let prefSyncTimer = null;
  async function syncPreferencesToServer(immediate = false) {
    if (!state.auth?.userAuthenticated || !state.auth?.user || isGuestSession()) return false;
    const isCreator = Boolean(state.auth?.user?.isCreator);
    const execute = async () => {
      try {
        const prefsPayload = {
          hudConfig: state.hudConfig,
          graphicsConfig: state.graphicsConfig,
          voiceConfig: { ...(state.voiceConfig || {}), enabled: Boolean(state.voiceEnabled) },
          voiceEnabled: Boolean(state.voiceEnabled),
          interfaceMode: state.interfaceMode || 'nexus',
          latencyRegionMode: state.latencyRegionMode || 'both',
          effortAnimStyle: state.effortAnimStyle || 'matrix',
          weatherCity: state.weatherCity || '',
          autoHeal7ms: state.autoHeal7ms !== false,
          activeModel: $('aiPowerMode')?.value || state.activeModel || 'nexus-neural-free',
          effortLevel: state.effortLevel || 'default',
          activeAgent: state.activeAgent || 'auto',
          jarvisMode: Boolean(state.jarvisMode),
        };
        if (isCreator) {
          prefsPayload.valkyrieConfig = state.valkyrieConfig;
          prefsPayload.creatorPhoto = state.creatorPhoto || '';
          prefsPayload.brandEmblemUrl = state.brandEmblemUrl || '';
          prefsPayload.brandThemePreset = state.brandThemePreset || 'original';
          prefsPayload.appDisplayName = state.appDisplayName || 'NEXUS AXIOM';
          prefsPayload.chatAssistantName = state.chatAssistantName || 'ORIO';
          prefsPayload.chatAssistantAvatarUrl = state.chatAssistantAvatarUrl || '';
          if (state.launcherIconConfig) prefsPayload.launcherIconConfig = state.launcherIconConfig;
        }
        prefsPayload.photoStyleConfig = state.photoStyleConfig;
        const res = await apiFetch('/api/accounts?action=update_preferences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ preferences: prefsPayload }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.user) {
          state.auth.user = data.user;
          writeSavedUserSafely(data.user);
          window.NexusCloudSync?.saveProfile?.(data.user).catch(() => {});
        }
        return res.ok;
      } catch {
        return false;
      }
    };
    if (immediate) {
      if (prefSyncTimer) {
        clearTimeout(prefSyncTimer);
        prefSyncTimer = null;
      }
      return execute();
    }
    clearTimeout(prefSyncTimer);
    prefSyncTimer = setTimeout(() => { execute(); }, 450);
    return true;
  }

  async function saveCreatorAppPhotoToServer(notify = true) {
    if (!state.auth?.userAuthenticated || !state.auth?.user?.isCreator) return false;
    saveState();
    try {
      const res = await apiFetch('/api/accounts?action=update_app_photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valkyrieConfig: state.valkyrieConfig,
          photoStyleConfig: state.photoStyleConfig,
          creatorPhoto: state.creatorPhoto || '',
          brandEmblemUrl: state.brandEmblemUrl || '',
          brandThemePreset: state.brandThemePreset || 'original',
          appDisplayName: state.appDisplayName || 'NEXUS AXIOM',
          chatAssistantName: state.chatAssistantName || 'ORIO',
          chatAssistantAvatarUrl: state.chatAssistantAvatarUrl || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar foto do app.');
      if (data.user) {
        state.auth.user = data.user;
        writeSavedUserSafely(data.user);
        window.NexusCloudSync?.saveProfile?.(data.user).catch(() => {});
      }
      if (notify) showToast('Foto e formato do app salvos na sua conta do Criador!');
      return true;
    } catch (err) {
      if (notify) showToast(err.message || 'Falha ao salvar foto do app.');
      return false;
    }
  }

  function applyServerUserPreferences(user) {
    const prefs = user?.preferences;
    if (!prefs || typeof prefs !== 'object') return;
    if (user?.isCreator && typeof prefs.brandThemePreset === 'string') {
      state.brandThemePreset = prefs.brandThemePreset;
    }
    if (user?.isCreator && typeof prefs.brandEmblemUrl === 'string') {
      state.brandEmblemUrl = prefs.brandEmblemUrl;
      applyGlobalBrandEmblem(prefs.brandEmblemUrl, { preset: prefs.brandThemePreset || 'original', persist: true, syncServer: false });
    }
    if (user?.isCreator && (typeof prefs.appDisplayName === 'string' || typeof prefs.chatAssistantName === 'string' || typeof prefs.chatAssistantAvatarUrl === 'string')) {
      applyBrandIdentity({
        appDisplayName: prefs.appDisplayName || state.appDisplayName || 'NEXUS AXIOM',
        chatAssistantName: prefs.chatAssistantName || state.chatAssistantName || 'ORIO',
        chatAssistantAvatarUrl: typeof prefs.chatAssistantAvatarUrl === 'string' ? prefs.chatAssistantAvatarUrl : state.chatAssistantAvatarUrl,
        persist: true,
        syncServer: false,
      });
    }
    if (user?.isCreator && prefs.launcherIconConfig && typeof prefs.launcherIconConfig === 'object') {
      state.launcherIconConfig = { ...state.launcherIconConfig, ...prefs.launcherIconConfig };
      syncLauncherIconControls();
      if (state.launcherIconConfig.updatedAt) {
        updateDynamicPwaLinks(state.launcherIconConfig.updatedAt);
      }
    }
    if (prefs.hudConfig && typeof prefs.hudConfig === 'object') {
      state.hudConfig = { ...state.hudConfig, ...prefs.hudConfig };
    }
    if (prefs.graphicsConfig && typeof prefs.graphicsConfig === 'object') {
      state.graphicsConfig = window.NexusGraphicsCore
        ? window.NexusGraphicsCore.normalizeGraphicsConfig(prefs.graphicsConfig, state.hudConfig?.visualQuality)
        : { ...state.graphicsConfig, ...prefs.graphicsConfig };
    }
    if (prefs.valkyrieConfig && typeof prefs.valkyrieConfig === 'object') {
      state.valkyrieConfig = { ...state.valkyrieConfig, ...prefs.valkyrieConfig };
    }
    if (prefs.photoStyleConfig && typeof prefs.photoStyleConfig === 'object') {
      state.photoStyleConfig = window.NexusGraphicsCore
        ? window.NexusGraphicsCore.normalizePhotoStyle(prefs.photoStyleConfig)
        : { ...state.photoStyleConfig, ...prefs.photoStyleConfig };
    }
    if (prefs.voiceConfig && typeof prefs.voiceConfig === 'object') {
      if (prefs.voiceConfig.enabled !== undefined) {
        state.voiceEnabled = Boolean(prefs.voiceConfig.enabled);
      } else if (prefs.voiceConfig.voiceEnabled !== undefined) {
        state.voiceEnabled = Boolean(prefs.voiceConfig.voiceEnabled);
      }
      state.voiceConfig = window.NexusVoiceCore
        ? window.NexusVoiceCore.normalizeVoiceConfig(prefs.voiceConfig)
        : { ...state.voiceConfig, ...prefs.voiceConfig };
    }
    if (typeof prefs.creatorPhoto === 'string') {
      state.creatorPhoto = prefs.creatorPhoto;
    }
    if (prefs.interfaceMode === 'flock' || prefs.interfaceMode === 'nexus') {
      state.interfaceMode = prefs.interfaceMode;
    }
    if (['both', 'sp', 'us'].includes(prefs.latencyRegionMode)) {
      state.latencyRegionMode = prefs.latencyRegionMode;
    }
    if (['matrix', 'slider', 'dial'].includes(prefs.effortAnimStyle)) {
      state.effortAnimStyle = prefs.effortAnimStyle;
    }
    if (prefs.voiceEnabled !== undefined) {
      state.voiceEnabled = Boolean(prefs.voiceEnabled);
    }
    if (typeof prefs.weatherCity === 'string') {
      state.weatherCity = prefs.weatherCity.slice(0, 80);
    }
    if (prefs.autoHeal7ms !== undefined) {
      state.autoHeal7ms = Boolean(prefs.autoHeal7ms);
    }
    if (typeof prefs.activeModel === 'string' && prefs.activeModel) {
      state.activeModel = prefs.activeModel;
      if ($('aiPowerMode')) $('aiPowerMode').value = prefs.activeModel;
    }
    if (typeof prefs.effortLevel === 'string' && prefs.effortLevel) {
      state.effortLevel = prefs.effortLevel;
    }
    if (typeof prefs.activeAgent === 'string' && prefs.activeAgent) {
      state.activeAgent = prefs.activeAgent;
    }
    if (prefs.jarvisMode !== undefined) {
      state.jarvisMode = Boolean(prefs.jarvisMode);
    }
    applyHudConfig();
    applyGraphicsConfig();
    if (typeof syncVoiceControlsUi === 'function') syncVoiceControlsUi();
    saveState();
  }

  function applyGraphicsConfig() {
    const Gfx = window.NexusGraphicsCore;
    const cfg = Gfx
      ? Gfx.normalizeGraphicsConfig(state.graphicsConfig || {}, state.hudConfig?.visualQuality)
      : (state.graphicsConfig || { preset: 'extremo', maxFps: 165, dprCap: 2.75, textureSize: 8192, particleScale: 1.4, shadowsGlow: 'ultra', antialias: true, atmosphere: true, backdropBlur: 'high', m55Boost: true, customMode: false });
    state.graphicsConfig = cfg;

    const isSoftwareGl = Boolean(globe?.isSoftwareGl || globe?.isWebDriver || (typeof navigator !== 'undefined' && navigator.webdriver));
    const effective = Gfx
      ? Gfx.resolveEffectiveGraphics(cfg, {
        isMobile: window.innerWidth <= 900,
        viewportWidth: window.innerWidth,
        devicePixelRatio: window.devicePixelRatio || 1,
        isSoftwareGl,
      })
      : { ...cfg, effectiveBlur: isSoftwareGl ? 'off' : cfg.backdropBlur, effectiveTelemetryMs: 2000 };

    document.body.dataset.graphicsPreset = cfg.preset;
    document.body.dataset.graphicsBlur = effective.effectiveBlur || 'medium';
    document.body.dataset.m55Optimized = String(Boolean(cfg.m55Boost));

    if ($('cfgForzaPreset')) $('cfgForzaPreset').value = cfg.preset;
    if ($('cfgForzaPresetDesc') && Gfx?.FORZA_PRESETS?.[cfg.preset]) {
      const m55Note = cfg.m55Boost ? ' [Otimização M55 5G ativa]' : '';
      $('cfgForzaPresetDesc').textContent = `${Gfx.FORZA_PRESETS[cfg.preset].desc}${m55Note}`;
    }
    if ($('cfgMaxFpsSlider')) $('cfgMaxFpsSlider').value = String(cfg.maxFps);
    if ($('cfgMaxFpsVal')) $('cfgMaxFpsVal').textContent = `${cfg.maxFps} FPS`;
    document.querySelectorAll('[data-fps-pick]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.fpsPick) === Number(cfg.maxFps));
    });
    if ($('cfgM55Boost')) $('cfgM55Boost').checked = Boolean(cfg.m55Boost);
    if ($('cfgGfxCustomMode')) $('cfgGfxCustomMode').checked = Boolean(cfg.customMode);
    if ($('cfgGfxDpr')) $('cfgGfxDpr').value = String(cfg.dprCap);
    if ($('cfgGfxDprVal')) $('cfgGfxDprVal').textContent = `${Number(cfg.dprCap).toFixed(2)}x`;
    if ($('cfgGfxTexSize')) $('cfgGfxTexSize').value = String(cfg.textureSize);
    if ($('cfgGfxGlow')) $('cfgGfxGlow').value = cfg.shadowsGlow;
    if ($('cfgGfxBlur')) $('cfgGfxBlur').value = cfg.backdropBlur;
    if ($('cfgGfxParticles')) $('cfgGfxParticles').value = String(cfg.particleScale);
    if ($('cfgGfxParticlesVal')) $('cfgGfxParticlesVal').textContent = `${Math.round(cfg.particleScale * 100)}%`;
    if ($('cfgGfxAtmosphere')) $('cfgGfxAtmosphere').checked = Boolean(cfg.atmosphere);
    if ($('cfgGfxAntialias')) $('cfgGfxAntialias').checked = Boolean(cfg.antialias);

    if (globe && typeof globe.setGraphicsConfig === 'function') {
      globe.setGraphicsConfig(cfg);
    }
    if (window.NexusSolarSystem && typeof window.NexusSolarSystem.setGraphicsConfig === 'function') {
      window.NexusSolarSystem.setGraphicsConfig(cfg);
    }
    if (typeof startLiveLatencyLoop === 'function' && livePingTimer) {
      startLiveLatencyLoop(effective.effectiveTelemetryMs);
    }
    try {
      if (window.NexusAndroid && typeof window.NexusAndroid.setPreferredRefreshRate === 'function') {
        window.NexusAndroid.setPreferredRefreshRate(Number(cfg.maxFps || 120));
      }
    } catch {}
  }

  function applyPhotoStudioStyles() {
    const Gfx = window.NexusGraphicsCore;
    if (!Gfx) return;
    const norm = Gfx.normalizePhotoStyle(state.photoStyleConfig || {});
    state.photoStyleConfig = norm;
    const ps = Gfx.buildPhotoContainerStyle(norm);

    if ($('cfgPhotoFormat')) $('cfgPhotoFormat').value = norm.exportFormat;
    if ($('cfgPhotoAspect')) $('cfgPhotoAspect').value = norm.aspectShape;
    if ($('cfgPhotoFit')) $('cfgPhotoFit').value = norm.objectFit;
    if ($('cfgPhotoBorderStyle')) $('cfgPhotoBorderStyle').value = norm.borderStyle;
    if ($('cfgPhotoQuality')) $('cfgPhotoQuality').value = String(norm.exportQuality);
    if ($('cfgPhotoQualityVal')) $('cfgPhotoQualityVal').textContent = `${norm.exportQuality}%`;
    if ($('cfgPhotoZoom')) $('cfgPhotoZoom').value = String(norm.zoom);
    if ($('cfgPhotoZoomVal')) $('cfgPhotoZoomVal').textContent = `${norm.zoom}%`;
    if ($('cfgPhotoRot')) $('cfgPhotoRot').value = String(norm.rotation);
    if ($('cfgPhotoRotVal')) $('cfgPhotoRotVal').textContent = `${norm.rotation}°`;
    if ($('cfgPhotoPanX')) $('cfgPhotoPanX').value = String(norm.panX);
    if ($('cfgPhotoPanY')) $('cfgPhotoPanY').value = String(norm.panY);
    if ($('cfgPhotoPanVal')) $('cfgPhotoPanVal').textContent = `${norm.panX}% / ${norm.panY}%`;
    if ($('cfgPhotoBright')) $('cfgPhotoBright').value = String(norm.brightness);
    if ($('cfgPhotoBrightVal')) $('cfgPhotoBrightVal').textContent = `${norm.brightness}%`;
    if ($('cfgPhotoContrast')) $('cfgPhotoContrast').value = String(norm.contrast);
    if ($('cfgPhotoContrastVal')) $('cfgPhotoContrastVal').textContent = `${norm.contrast}%`;
    if ($('cfgPhotoSat')) $('cfgPhotoSat').value = String(norm.saturate);
    if ($('cfgPhotoSatVal')) $('cfgPhotoSatVal').textContent = `${norm.saturate}%`;
    if ($('cfgPhotoBlur')) $('cfgPhotoBlur').value = String(norm.blur);
    if ($('cfgPhotoBlurVal')) $('cfgPhotoBlurVal').textContent = `${norm.blur}px`;
    if ($('cfgPhotoBorderWidth')) $('cfgPhotoBorderWidth').value = String(norm.borderWidth);
    if ($('cfgPhotoBwVal')) $('cfgPhotoBwVal').textContent = `${norm.borderWidth}px`;
    if ($('cfgPhotoBorderRadius')) $('cfgPhotoBorderRadius').value = String(norm.borderRadius);
    if ($('cfgPhotoBrVal')) $('cfgPhotoBrVal').textContent = `${norm.borderRadius}px`;
    if ($('cfgPhotoBorderColor')) $('cfgPhotoBorderColor').value = norm.borderColor;
    if ($('cfgPhotoGlow')) $('cfgPhotoGlow').value = String(norm.glowIntensity);
    if ($('cfgPhotoGlowVal')) $('cfgPhotoGlowVal').textContent = `${norm.glowIntensity}%`;
    if ($('cfgPhotoShadow')) $('cfgPhotoShadow').value = String(norm.shadowDepth);
    if ($('cfgPhotoShadowVal')) $('cfgPhotoShadowVal').textContent = `${norm.shadowDepth}%`;

    const applyBox = (box, img, isSquareThumbnail = false) => {
      if (box) {
        Gfx.BORDER_STYLES.forEach((st) => box.classList.remove(`photo-border-${st}`));
        box.classList.add(ps.borderClass);
        box.style.borderRadius = ps.borderRadius;
        box.style.border = ps.border;
        box.style.boxShadow = ps.boxShadow;
        box.style.setProperty('--photo-accent', norm.borderColor);
        if (!isSquareThumbnail) box.style.aspectRatio = ps.aspectRatio;
      }
      if (img) {
        img.style.objectFit = ps.objectFit;
        img.style.objectPosition = ps.objectPosition;
        img.style.transform = ps.imageTransform;
        img.style.filter = ps.filter;
      }
    };

    const cpModalImg = $('cpModalPreviewImg');
    const cpModalBox = $('cpModalPreviewBox');
    applyBox($('cfgValkyriePreviewBox'), $('cfgValkyriePreviewImg'), false);
    applyBox(cpModalBox, cpModalImg, false);
    applyBox(document.querySelector('#valkyrieBannerEl .valkyrie-banner-art'), document.querySelector('#valkyrieBannerEl .valkyrie-banner-art img'), true);
    applyBox(null, $('valkyrieLightboxImg'), true);

    const brandMark = $('appBrandMark');
    const brandImg = $('appBrandLogoImg');
    if (brandMark && state.auth?.user?.isCreator) {
      brandMark.style.borderRadius = norm.aspectShape === 'circle' ? '50%' : `${Math.min(14, norm.borderRadius)}px`;
    }
    if (brandImg) {
      brandImg.style.objectFit = ps.objectFit;
      brandImg.style.objectPosition = ps.objectPosition;
      brandImg.style.filter = ps.filter;
    }

    const creatorPrev = $('cfgCreatorPreview');
    if (creatorPrev) {
      Gfx.BORDER_STYLES.forEach((st) => creatorPrev.classList.remove(`photo-border-${st}`));
      creatorPrev.classList.add(ps.borderClass);
      creatorPrev.style.borderRadius = ps.borderRadius;
      creatorPrev.style.border = ps.border;
      creatorPrev.style.boxShadow = ps.boxShadow;
      creatorPrev.style.objectFit = ps.objectFit;
      creatorPrev.style.objectPosition = ps.objectPosition;
      creatorPrev.style.filter = ps.filter;
    }

    const bootImg = $('bootCreatorAvatar');
    if (bootImg) {
      bootImg.style.objectFit = ps.objectFit;
      bootImg.style.objectPosition = ps.objectPosition;
      bootImg.style.filter = ps.filter;
    }
    const bootWrap = $('bootCreatorAvatarWrap');
    if (bootWrap && norm.borderColor) {
      bootWrap.style.borderColor = norm.borderColor;
      if (norm.glowIntensity > 0) {
        bootWrap.style.boxShadow = `0 0 ${Math.round((norm.glowIntensity / 100) * 24)}px ${norm.borderColor}88`;
      }
    }
  }

  function applyHudConfig() {
    const cfg = state.hudConfig || {};
    const motionLevel = ['120hz-reactive', 'balanced', 'minimal'].includes(cfg.uiMotionLevel)
      ? cfg.uiMotionLevel
      : '120hz-reactive';
    cfg.uiMotionLevel = motionLevel;
    document.body.dataset.density = cfg.density || 'padrao';
    document.body.dataset.uiVfx = motionLevel;
    if ($('hudClock')) $('hudClock').hidden = cfg.clock === false;
    if ($('hudAgentsPanel')) $('hudAgentsPanel').hidden = cfg.agents === false;
    if ($('hudScoreBox')) $('hudScoreBox').hidden = cfg.score === false;
    if ($('quickDock')) $('quickDock').hidden = cfg.quickDock === false;

    if ($('cfgCinemaMode')) $('cfgCinemaMode').checked = cfg.cinemaMode !== false;
    if ($('cfgHudClock')) $('cfgHudClock').checked = cfg.clock !== false;
    if ($('cfgHudAgents')) $('cfgHudAgents').checked = cfg.agents !== false;
    if ($('cfgHudScore')) $('cfgHudScore').checked = cfg.score !== false;
    if ($('cfgQuickDock')) $('cfgQuickDock').checked = cfg.quickDock !== false;
    if ($('cfgVisualQuality')) $('cfgVisualQuality').value = cfg.visualQuality || 'AUTO';
    if ($('cfgDensity')) $('cfgDensity').value = cfg.density || 'padrao';
    if ($('cfgChatEnvMode')) $('cfgChatEnvMode').value = cfg.chatEnvMode || 'atmosphere';
    if ($('cfgUiMotionLevel')) $('cfgUiMotionLevel').value = motionLevel;
    if ($('cfgLatencyRegion')) $('cfgLatencyRegion').value = state.latencyRegionMode || 'both';
    if ($('cfgWeatherCity') && state.weatherCity) $('cfgWeatherCity').value = state.weatherCity;
    if (globe && typeof globe.setQuality === 'function') {
      globe.setQuality(cfg.visualQuality || 'AUTO');
    }
    try {
      const targetHz = motionLevel === '120hz-reactive'
        ? Math.max(120, Number(state.graphicsConfig?.maxFps || 120))
        : 60;
      window.NexusAndroid?.setPreferredRefreshRate?.(targetHz);
    } catch {}
    syncCreatorPhotoUI();
    syncVoiceControlsUi();
    applyValkyrieConfig();
    applyPhotoStudioStyles();
  }

  // Valkyrie Arise + Global Brand Emblem Replacement Engine
  const DEFAULT_VALKYRIE_ART = '/public/assets/aistudio/1796043974954_220913b8.jpg';
  const GLOBAL_EMBLEM_KEY = window.NexusLocalDeviceEngine?.GLOBAL_EMBLEM_STORAGE_KEY || 'nexus_global_brand_emblem_v1';

  function getGlobalBrandEmblemUrl() {
    if (state.brandEmblemUrl && typeof state.brandEmblemUrl === 'string' && state.brandEmblemUrl.trim()) {
      return state.brandEmblemUrl.trim();
    }
    try {
      const stored = localStorage.getItem(GLOBAL_EMBLEM_KEY);
      if (stored && stored.trim()) return stored.trim();
    } catch {}
    try {
      if (window.NexusAndroid?.getBrandEmblemDataUrl) {
        const nativeUrl = window.NexusAndroid.getBrandEmblemDataUrl();
        if (nativeUrl && nativeUrl.trim()) return nativeUrl.trim();
      }
    } catch {}
    return '';
  }

  async function applyGlobalBrandEmblem(rawUrl, { preset, persist = true, syncServer = false } = {}) {
    if (syncServer && state.auth?.user && !state.auth.user.isCreator) {
      showToast('Apenas o Criador oficial pode alterar a imagem/tema do NEXUS.');
      return;
    }
    const clean = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    const nextPreset = typeof preset === 'string' && preset.trim()
      ? preset.trim()
      : (clean.includes('emblem-natal') ? 'natal'
        : (clean.includes('emblem-cyber-gold') ? 'cyber-gold'
          : (clean.includes('emblem-aurora') ? 'aurora'
            : (clean ? 'custom' : 'original'))));
    state.brandEmblemUrl = clean;
    state.brandThemePreset = nextPreset;
    if (persist) {
      try {
        if (clean) localStorage.setItem(GLOBAL_EMBLEM_KEY, clean);
        else localStorage.removeItem(GLOBAL_EMBLEM_KEY);
      } catch {}
      try {
        if (window.NexusAndroid?.setBrandEmblemDataUrl) {
          window.NexusAndroid.setBrandEmblemDataUrl(clean);
        }
      } catch {}
    }

    // Highlight active preset button inside Creator Studio modal
    document.querySelectorAll('#creatorPhotoModal [data-brand-preset]').forEach((btn) => {
      const isSelected = btn.dataset.brandPreset === nextPreset;
      btn.classList.toggle('is-active', isSelected);
      btn.style.borderColor = isSelected ? '#2ac8ff' : '';
      btn.style.boxShadow = isSelected ? '0 0 12px rgba(42,200,255,0.35)' : '';
    });

    // 1. Replace every ".brand-mark-lg" (Login, Closed Beta, Onboarding, APK Control Center)
    document.querySelectorAll('.brand-mark-lg').forEach((el) => {
      if (clean) {
        el.innerHTML = '';
        const img = document.createElement('img');
        img.className = 'brand-emblem-img';
        img.src = clean;
        img.alt = 'NEXUS Emblem';
        el.appendChild(img);
      } else {
        el.textContent = 'N';
      }
    });

    // 2. Replace Sidebar & Boot logos
    const emblemOrArt = clean || getValkyrieArtSrc();
    const brandImg = $('appBrandLogoImg');
    const brandLetter = $('brandMarkLetter');
    if (brandImg && brandLetter) {
      brandImg.src = emblemOrArt;
      brandImg.hidden = false;
      brandLetter.hidden = true;
    }

    const bootImg = $('bootValkyrieImg');
    const bootLetter = $('bootLetterSpan');
    if (bootImg && bootLetter) {
      bootImg.src = emblemOrArt;
      bootImg.hidden = false;
      bootLetter.hidden = true;
    }

    // 3. Update Browser/PWA Favicon dynamically
    const iconLink = document.querySelector('link[rel="icon"]');
    if (iconLink) {
      iconLink.href = clean || '/assets/icon.svg';
    }

    // 4. Sync with Settings input preview if visible
    const brandUrlInput = $('cpModalBrandUrlInput');
    if (brandUrlInput && brandUrlInput.value !== clean && !clean.startsWith('data:')) {
      brandUrlInput.value = clean;
    }

    if (syncServer) {
      saveState();
      try {
        await apiFetch('/api/system?action=brand_emblem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brandEmblemUrl: clean, brandThemePreset: nextPreset }),
        });
      } catch {}
      if (state.auth?.userAuthenticated && state.auth?.user?.isCreator) {
        await saveCreatorAppPhotoToServer(false);
        window.NexusCloudSync?.saveLauncherBrand?.({
          launcherIconUrl: state.launcherIconConfig?.url || '',
          launcherShape: state.launcherIconConfig?.shape || 'squircle',
          launcherBgColor: state.launcherIconConfig?.bgColor || '#02050b',
          launcherPaddingPct: state.launcherIconConfig?.paddingPct ?? 8,
          brandEmblemUrl: clean,
          brandThemePreset: nextPreset,
          updatedAt: Date.now(),
        }).catch(() => {});
      }
    }
  }

  window.NexusApplyGlobalBrandEmblem = applyGlobalBrandEmblem;
  window.NexusGetGlobalBrandEmblem = getGlobalBrandEmblemUrl;

  async function applyBrandIdentity({
    appDisplayName,
    chatAssistantName,
    chatAssistantAvatarUrl,
    persist = true,
    syncServer = false,
  } = {}) {
    if (syncServer && state.auth?.user && !state.auth.user.isCreator) {
      showToast('Apenas o Criador oficial pode alterar o nome do app ou a imagem do chat ORIO.');
      return false;
    }
    const nextAppName = typeof appDisplayName === 'string' && appDisplayName.trim()
      ? appDisplayName.trim().slice(0, 36)
      : (state.appDisplayName || 'NEXUS AXIOM');
    const nextChatName = typeof chatAssistantName === 'string' && chatAssistantName.trim()
      ? chatAssistantName.trim().slice(0, 16)
      : (state.chatAssistantName || 'ORIO');
    const nextAvatarUrl = chatAssistantAvatarUrl !== undefined
      ? String(chatAssistantAvatarUrl || '').trim()
      : String(state.chatAssistantAvatarUrl || '').trim();

    state.appDisplayName = nextAppName;
    state.chatAssistantName = nextChatName;
    state.chatAssistantAvatarUrl = nextAvatarUrl;

    document.querySelectorAll('.brand b, .oneui-tile-label').forEach((el) => {
      el.textContent = nextAppName;
    });
    const bootNickStrong = document.querySelector('#bootNickLine strong');
    if (bootNickStrong) bootNickStrong.textContent = nextAppName;
    document.title = `${nextAppName} · Assistente Pessoal Multimodal, 3D & Lua`;
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) appleTitle.setAttribute('content', nextAppName);

    if ($('cfgAppDisplayNameInput') && $('cfgAppDisplayNameInput').value !== nextAppName) {
      $('cfgAppDisplayNameInput').value = nextAppName;
    }
    if ($('cpAppDisplayNameInput') && $('cpAppDisplayNameInput').value !== nextAppName) {
      $('cpAppDisplayNameInput').value = nextAppName;
    }
    if ($('cfgChatAvatarNameInput') && $('cfgChatAvatarNameInput').value !== nextChatName) {
      $('cfgChatAvatarNameInput').value = nextChatName;
    }
    if ($('cfgChatAvatarFallbackBadge')) {
      $('cfgChatAvatarFallbackBadge').textContent = nextChatName.slice(0, 6);
      $('cfgChatAvatarFallbackBadge').hidden = Boolean(nextAvatarUrl);
    }
    if ($('cfgChatAvatarPreview')) {
      if (nextAvatarUrl) {
        $('cfgChatAvatarPreview').src = nextAvatarUrl;
        $('cfgChatAvatarPreview').hidden = false;
      } else {
        $('cfgChatAvatarPreview').removeAttribute('src');
        $('cfgChatAvatarPreview').hidden = true;
      }
    }

    if (activeConversation()?.messages?.length) {
      renderChat(true);
    }

    if (persist) {
      saveState();
    }
    if (syncServer) {
      try {
        await apiFetch('/api/system?action=brand_emblem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appDisplayName: nextAppName,
            chatAssistantName: nextChatName,
            chatAssistantAvatarUrl: nextAvatarUrl,
          }),
        });
      } catch {}
      if (state.auth?.userAuthenticated && state.auth?.user?.isCreator) {
        await syncPreferencesToServer(true);
      }
    }
    return true;
  }
  window.NexusApplyBrandIdentity = applyBrandIdentity;

  function getValkyrieArtSrc() {
    const customGlobal = getGlobalBrandEmblemUrl();
    if (customGlobal) return customGlobal;
    if (state.auth?.user && !state.auth.user.isCreator) {
      return DEFAULT_VALKYRIE_ART;
    }
    return (state.valkyrieConfig?.customUrl || DEFAULT_VALKYRIE_ART).trim();
  }

  function applyValkyrieConfig() {
    const isCreator = Boolean(state.auth?.user?.isCreator);
    const defaultCfg = {
      enabled: true,
      placement: 'banner',
      fit: 'cover',
      glow: 'cyan-fire',
      opacity: 0.9,
      customUrl: '',
      bannerCollapsed: false,
    };
    const vcfg = isCreator ? { ...(state.valkyrieConfig || defaultCfg) } : { ...defaultCfg };
    if (vcfg.placement === 'wallpaper') vcfg.placement = 'hidden';
    if (vcfg.placement === 'all') vcfg.placement = 'banner';
    const artSrc = getValkyrieArtSrc();
    const customGlobal = getGlobalBrandEmblemUrl();

    // 1. Background Wallpaper Layer permanently removed (pure dark space theme preserved)
    const wp = $('valkyrieWallpaper');
    if (wp) {
      wp.hidden = true;
      wp.style.display = 'none';
      wp.style.backgroundImage = 'none';
      wp.style.opacity = '0';
    }

    // 2. Sidebar Brand Logo
    const brandImg = $('appBrandLogoImg');
    const brandLetter = $('brandMarkLetter');
    if (brandImg && brandLetter) {
      const showBrandLogo = Boolean(customGlobal) || (vcfg.enabled && (vcfg.placement === 'icon-only' || vcfg.placement === 'banner'));
      brandImg.src = customGlobal || artSrc;
      brandImg.hidden = !showBrandLogo;
      brandLetter.hidden = showBrandLogo;
    }

    // 3. Cinema Boot Screen Core
    const bootImg = $('bootValkyrieImg');
    const bootLetter = $('bootLetterSpan');
    if (bootImg && bootLetter) {
      const showBootImg = Boolean(customGlobal) || (vcfg.enabled && vcfg.placement !== 'hidden');
      bootImg.src = customGlobal || artSrc;
      bootImg.hidden = !showBootImg;
      bootLetter.hidden = showBootImg;
    }

    // 4. Central Banner Container
    renderCentralValkyrieBanner();

    // 5. Settings Panel & Quick Studio Preview
    syncValkyrieSettingsUi();
  }

  function renderCentralValkyrieBanner() {
    const container = $('nexusValkyrieBannerContainer');
    if (!container) return;
    const isCreator = Boolean(state.auth?.user?.isCreator);
    const rawVcfg = isCreator
      ? (state.valkyrieConfig || {})
      : { enabled: true, placement: 'banner', fit: 'cover', glow: 'cyan-fire', opacity: 0.9, bannerCollapsed: state.valkyrieConfig?.bannerCollapsed };
    const effectivePlacement = rawVcfg.placement === 'all' ? 'banner' : rawVcfg.placement;
    const vcfg = { ...rawVcfg, placement: effectivePlacement };
    const showBanner = vcfg.enabled && vcfg.placement === 'banner';
    if (!showBanner) {
      container.innerHTML = '';
      container.hidden = true;
      return;
    }
    container.hidden = false;
    const artSrc = getValkyrieArtSrc();
    const validGlows = ['cyan-fire', 'purple-arise', 'subtle', 'none'];
    const glowName = validGlows.includes(vcfg.glow) ? vcfg.glow : 'cyan-fire';
    const glowClass = `glow-${glowName}`;
    const isCollapsed = Boolean(vcfg.bannerCollapsed);

    container.innerHTML = `
      <section class="nexus-valkyrie-banner ${glowClass} ${isCollapsed ? 'is-collapsed' : ''}" id="valkyrieBannerEl">
        <div class="valkyrie-banner-art" id="valkyrieBannerArtClick" title="Clique para expandir em tela cheia">
          <img src="${esc(artSrc)}" alt="Valkyrie Arise Artwork" style="object-fit:${vcfg.fit === 'contain' ? 'contain' : (vcfg.fit === 'fill' ? 'fill' : 'cover')}; opacity:${vcfg.opacity ?? 0.9}">
          <span class="valkyrie-art-zoom-badge">4K</span>
        </div>
        <div class="valkyrie-banner-details">
          <div class="valkyrie-banner-header">
            <span class="valkyrie-banner-tag">VALKYRIE ARISE</span>
            <h2 class="valkyrie-banner-title">Identidade Visual NEXUS CORE</h2>
          </div>
          <p class="valkyrie-banner-desc">Constelação cognitiva multissistema integrando Luau, física Roblox e telemetria óptica.</p>
          <div class="valkyrie-ai-nodes">Claude · Gemini · ChatGPT · Astra / X · Grok · DeepSeek</div>
        </div>
        <div class="valkyrie-banner-actions">
          <button class="secondary-btn btn-xs" id="valkyrieQuickSettingsBtn" data-creator-only="1" ${isCreator ? '' : 'hidden'} type="button" title="Alterar foto e formato do app (Exclusivo Criador)">🎨 Foto / Formato</button>
          <button class="secondary-btn btn-xs" id="valkyrieQuickToggleCollapseBtn" type="button" title="${isCollapsed ? 'Expandir banner' : 'Recolher banner'}">${isCollapsed ? '▼ Expandir' : '▲ Recolher'}</button>
          <button class="icon-btn-xs" id="valkyrieQuickCloseBtn" type="button" title="Ocultar banner nesta sessão">✕</button>
        </div>
      </section>
    `;

    const artBtn = container.querySelector('#valkyrieBannerArtClick');
    if (artBtn) artBtn.onclick = () => openValkyrieLightbox();

    const quickSet = container.querySelector('#valkyrieQuickSettingsBtn');
    if (quickSet) quickSet.onclick = () => openCreatorPhotoModal();

    const toggleCol = container.querySelector('#valkyrieQuickToggleCollapseBtn');
    if (toggleCol) {
      toggleCol.onclick = () => {
        state.valkyrieConfig.bannerCollapsed = !state.valkyrieConfig.bannerCollapsed;
        saveState();
        renderCentralValkyrieBanner();
      };
    }

    const closeBtn = container.querySelector('#valkyrieQuickCloseBtn');
    if (closeBtn) {
      closeBtn.onclick = () => {
        if (isCreator) {
          state.valkyrieConfig.placement = 'icon-only';
          saveState();
          applyValkyrieConfig();
          saveCreatorAppPhotoToServer(false);
        } else {
          container.hidden = true;
        }
        showToast('Banner recolhido. Tema espacial escuro preservado.');
      };
    }
    applyPhotoStudioStyles();
  }

  function syncValkyrieSettingsUi() {
    const vcfg = state.valkyrieConfig || {};
    const ps = state.photoStyleConfig || {};
    const artSrc = getValkyrieArtSrc();
    const glowName = ['cyan-fire', 'purple-arise', 'subtle', 'none'].includes(vcfg.glow) ? vcfg.glow : 'cyan-fire';

    if ($('cfgValkyrieEnabled')) $('cfgValkyrieEnabled').checked = vcfg.enabled !== false;
    if ($('cfgValkyriePlacement')) $('cfgValkyriePlacement').value = vcfg.placement || 'banner';
    if ($('cfgValkyrieFit')) $('cfgValkyrieFit').value = vcfg.fit || 'cover';
    if ($('cfgValkyrieGlow')) $('cfgValkyrieGlow').value = glowName;
    if ($('cfgValkyrieOpacity')) $('cfgValkyrieOpacity').value = String(vcfg.opacity ?? 0.9);
    if ($('cfgValkyrieOpacityVal')) $('cfgValkyrieOpacityVal').textContent = `${Math.round((vcfg.opacity ?? 0.9) * 100)}%`;

    if ($('cpModalAspect')) $('cpModalAspect').value = ps.aspectShape || 'square';
    if ($('cpModalFit')) $('cpModalFit').value = ps.objectFit || vcfg.fit || 'cover';
    if ($('cpModalPlacement')) $('cpModalPlacement').value = vcfg.placement || 'banner';
    if ($('cpModalExportFormat')) $('cpModalExportFormat').value = ps.exportFormat || 'image/webp';
    if ($('cpModalBorderStyle')) $('cpModalBorderStyle').value = ps.borderStyle || 'gradient-neon';
    if ($('cpModalGlow')) $('cpModalGlow').value = glowName;
    if ($('cpModalZoom')) $('cpModalZoom').value = String(ps.zoom ?? 100);
    if ($('cpModalZoomVal')) $('cpModalZoomVal').textContent = `${ps.zoom ?? 100}%`;
    if ($('cpModalRot')) $('cpModalRot').value = String(ps.rotation ?? 0);
    if ($('cpModalRotVal')) $('cpModalRotVal').textContent = `${ps.rotation ?? 0}°`;
    if ($('cpModalRadius')) $('cpModalRadius').value = String(ps.borderRadius ?? 14);
    if ($('cpModalRadiusVal')) $('cpModalRadiusVal').textContent = `${ps.borderRadius ?? 14}px`;
    if ($('cpModalOpacity')) $('cpModalOpacity').value = String(vcfg.opacity ?? 0.9);
    if ($('cpModalOpacityVal')) $('cpModalOpacityVal').textContent = `${Math.round((vcfg.opacity ?? 0.9) * 100)}%`;

    const previewBox = $('cfgValkyriePreviewBox');
    if (previewBox) {
      previewBox.className = `valkyrie-preview-box glow-${glowName} ${vcfg.fit === 'contain' ? 'fit-contain' : ''}`;
    }
    const previewImg = $('cfgValkyriePreviewImg');
    if (previewImg) {
      previewImg.src = artSrc;
      previewImg.style.opacity = String(vcfg.opacity ?? 0.9);
      previewImg.style.objectFit = vcfg.fit === 'contain' ? 'contain' : 'cover';
    }
    const cpBox = $('cpModalPreviewBox');
    if (cpBox) {
      cpBox.className = `valkyrie-preview-box glow-${glowName} ${vcfg.fit === 'contain' ? 'fit-contain' : ''}`;
    }
    const cpImg = $('cpModalPreviewImg');
    if (cpImg) {
      cpImg.src = artSrc;
      cpImg.style.opacity = String(vcfg.opacity ?? 0.9);
    }
    const lightboxImg = $('valkyrieLightboxImg');
    if (lightboxImg) lightboxImg.src = artSrc;
    const downloadBtn = $('valkyrieDownloadBtn');
    if (downloadBtn) downloadBtn.href = artSrc;
    applyPhotoStudioStyles();
  }

  function openCreatorPhotoModal() {
    if (!state.auth?.user?.isCreator) {
      showToast('Acesso restrito ao Criador.');
      return;
    }
    const modal = $('creatorPhotoModal');
    if (!modal) return;
    syncValkyrieSettingsUi();
    syncLauncherIconControls();
    modal.hidden = false;
  }

  function closeCreatorPhotoModal() {
    const modal = $('creatorPhotoModal');
    if (modal) modal.hidden = true;
  }

  // Home Screen Launcher Icon Customizer (Android One UI / PWA / APK)
  function updateDynamicPwaLinks(verTimestamp = 0) {
    const ts = Number(verTimestamp || state.launcherIconConfig?.updatedAt || 0);
    const suffix = ts > 0 ? `?v=${ts}` : '';
    const iconLink = document.querySelector('link[rel="icon"]');
    if (iconLink && ts > 0) {
      iconLink.href = `/assets/icon-192.png${suffix}`;
      iconLink.type = 'image/png';
    } else if (iconLink && !getGlobalBrandEmblemUrl()) {
      iconLink.href = '/assets/icon.svg';
      iconLink.type = 'image/svg+xml';
    }
    const appleLink = document.querySelector('link[rel="apple-touch-icon"]');
    if (appleLink) {
      appleLink.href = `/assets/icon-192.png${suffix}`;
    }
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function renderLauncherIconPng(srcUrl, size, opts = {}) {
    const shape = opts.shape || 'squircle';
    const bgColor = /^#[0-9a-fA-F]{6}$/.test(String(opts.bgColor || '')) ? opts.bgColor : '#02050b';
    const paddingPct = Math.max(0, Math.min(30, Number(opts.paddingPct ?? 8)));
    const forceFullSquare = Boolean(opts.maskable);

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        ctx.save();
        if (!forceFullSquare) {
          if (shape === 'circle') {
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
          } else if (shape === 'squircle') {
            drawRoundedRectPath(ctx, 0, 0, size, size, size * 0.28);
            ctx.clip();
          } else if (shape === 'rounded') {
            drawRoundedRectPath(ctx, 0, 0, size, size, size * 0.18);
            ctx.clip();
          }
        }

        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, size, size);

        const pad = forceFullSquare ? Math.max(size * 0.1, (size * paddingPct) / 100) : (size * paddingPct) / 100;
        const innerSize = Math.max(8, size - pad * 2);
        const iw = img.naturalWidth || img.width || size;
        const ih = img.naturalHeight || img.height || size;
        const scale = Math.max(innerSize / iw, innerSize / ih);
        const drawW = iw * scale;
        const drawH = ih * scale;
        const drawX = (size - drawW) / 2;
        const drawY = (size - drawH) / 2;

        if (!forceFullSquare && paddingPct > 0 && shape !== 'full') {
          drawRoundedRectPath(ctx, pad, pad, innerSize, innerSize, innerSize * (shape === 'circle' ? 0.5 : 0.18));
          ctx.clip();
        }
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        ctx.restore();
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Não foi possível processar a imagem para o ícone.'));
      img.src = srcUrl || '/assets/icon-512.png';
    });
  }

  function syncLauncherIconControls() {
    const cfg = state.launcherIconConfig || { url: '', shape: 'squircle', bgColor: '#02050b', paddingPct: 8, updatedAt: 0 };
    const ts = cfg.updatedAt ? `?v=${cfg.updatedAt}` : '';
    const previewSrc = cfg.url || `/assets/icon-192.png${ts}`;
    const shape = ['squircle', 'circle', 'rounded', 'full'].includes(cfg.shape) ? cfg.shape : 'squircle';
    const bgColor = /^#[0-9a-fA-F]{6}$/.test(String(cfg.bgColor || '')) ? cfg.bgColor : '#02050b';
    const pad = Math.max(0, Math.min(30, Number(cfg.paddingPct ?? 8)));

    for (const prefix of ['cfgLauncher', 'cpLauncher']) {
      const box = $(`${prefix}PreviewBox`);
      const img = $(`${prefix}IconPreviewImg`);
      const shapeEl = $(`${prefix}IconShape`);
      const bgEl = $(`${prefix}IconBg`);
      const padEl = $(`${prefix}IconPadding`);
      const padVal = $(`${prefix}IconPaddingVal`);
      if (box) {
        box.className = `oneui-tile-box shape-${shape}`;
        box.style.backgroundColor = bgColor;
        box.style.padding = pad > 0 ? `${Math.round((pad / 100) * 68)}px` : '0px';
      }
      if (img) {
        img.src = previewSrc;
        img.style.borderRadius = shape === 'circle' ? '50%' : (pad > 0 ? '18%' : '0');
      }
      if (shapeEl) shapeEl.value = shape;
      if (bgEl) bgEl.value = bgColor;
      if (padEl) padEl.value = String(pad);
      if (padVal) padVal.textContent = `${pad}%`;
    }
    const tileLabel = $('cfgLauncherTileLabel');
    if (tileLabel) {
      tileLabel.textContent = String(state.appDisplayName || 'NERVIY-NERO').trim() || 'NERVIY-NERO';
    }
  }

  async function saveLauncherIconToServer() {
    if (!state.auth?.user?.isCreator) {
      showToast('Apenas o Criador pode alterar o ícone do app na tela inicial.');
      return false;
    }
    const cfg = state.launcherIconConfig || {};
    const srcUrl = cfg.url || '/assets/icon-512.png';
    const opts = { shape: cfg.shape || 'squircle', bgColor: cfg.bgColor || '#02050b', paddingPct: cfg.paddingPct ?? 8 };
    showToast('Gerando ícones Android / PWA…');
    try {
      const [png48, png72, png96, png144, png192, png512, pngMask] = await Promise.all([
        renderLauncherIconPng(srcUrl, 48, opts),
        renderLauncherIconPng(srcUrl, 72, opts),
        renderLauncherIconPng(srcUrl, 96, opts),
        renderLauncherIconPng(srcUrl, 144, opts),
        renderLauncherIconPng(srcUrl, 192, opts),
        renderLauncherIconPng(srcUrl, 512, opts),
        renderLauncherIconPng(srcUrl, 512, { ...opts, maskable: true }),
      ]);
      const res = await apiFetch('/api/accounts?action=update_launcher_icon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          iconUrl: png192,
          shape: opts.shape,
          bgColor: opts.bgColor,
          paddingPct: opts.paddingPct,
          png48DataUrl: png48,
          png72DataUrl: png72,
          png96DataUrl: png96,
          png144DataUrl: png144,
          png192DataUrl: png192,
          png512DataUrl: png512,
          pngMaskable512DataUrl: pngMask,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar ícone da tela inicial.');
      if (data.user) {
        state.auth.user = data.user;
        writeSavedUserSafely(data.user);
      }
      state.launcherIconConfig = {
        ...opts,
        url: data.launcherBrand?.launcherIconUrl || png192,
        renderedPng192: png192,
        updatedAt: Number(data.launcherBrand?.launcherUpdatedAt || Date.now()),
      };
      syncLauncherIconControls();
      updateDynamicPwaLinks(state.launcherIconConfig.updatedAt);
      window.NexusCloudSync?.saveLauncherBrand?.({
        launcherIconUrl: state.launcherIconConfig.url,
        launcherShape: opts.shape,
        launcherBgColor: opts.bgColor,
        launcherPaddingPct: opts.paddingPct,
        brandEmblemUrl: state.brandEmblemUrl || '',
        brandThemePreset: state.brandThemePreset || 'original',
        png192DataUrl: png192,
        png512DataUrl: png512,
        updatedAt: state.launcherIconConfig.updatedAt,
      }).catch(() => {});
      if (data.user) window.NexusCloudSync?.saveProfile?.(data.user).catch(() => {});
      showToast('✔ Ícone da Tela Inicial salvo! Reinstale/readicione o atalho se o sistema mantiver cache.');
      return true;
    } catch (err) {
      showToast(err?.message || 'Erro ao gerar ícone do app.');
      return false;
    }
  }

  async function resetLauncherIconOnServer() {
    if (!state.auth?.user?.isCreator) return false;
    try {
      const res = await apiFetch('/api/accounts?action=update_launcher_icon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Falha ao restaurar ícone padrão.');
      state.launcherIconConfig = { url: '', shape: 'squircle', bgColor: '#02050b', paddingPct: 8, updatedAt: 0 };
      if (data.user) {
        state.auth.user = data.user;
        writeSavedUserSafely(data.user);
        window.NexusCloudSync?.saveProfile?.(data.user).catch(() => {});
      }
      window.NexusCloudSync?.saveLauncherBrand?.({
        launcherIconUrl: '',
        launcherShape: 'squircle',
        launcherBgColor: '#02050b',
        launcherPaddingPct: 8,
        brandEmblemUrl: state.brandEmblemUrl || '',
        brandThemePreset: state.brandThemePreset || 'original',
        updatedAt: Date.now(),
      }).catch(() => {});
      syncLauncherIconControls();
      updateDynamicPwaLinks(0);
      showToast('↺ Ícone da Tela Inicial restaurado para o padrão.');
      return true;
    } catch (err) {
      showToast(err?.message || 'Erro ao restaurar ícone padrão.');
      return false;
    }
  }

  async function pinHomeShortcutWithBrand() {
    if (!state.auth?.user?.isCreator) {
      showToast('Apenas o Criador pode fixar o atalho personalizado com o ícone oficial.');
      return false;
    }
    const label = String($('cfgAppDisplayNameInput')?.value || $('cpAppDisplayNameInput')?.value || state.appDisplayName || 'NERVIY-NERO').trim() || 'NERVIY-NERO';
    const cfg = state.launcherIconConfig || {};
    let iconUrl = cfg.renderedPng192 || cfg.url || '';
    if (!iconUrl || !iconUrl.startsWith('data:image/png')) {
      try {
        iconUrl = await renderLauncherIconPng(cfg.url || '/assets/icon-512.png', 192, {
          shape: cfg.shape || 'squircle',
          bgColor: cfg.bgColor || '#02050b',
          paddingPct: cfg.paddingPct ?? 8,
        });
      } catch {
        iconUrl = cfg.url || '/assets/icon-192.png';
      }
    }
    if (window.NexusAndroid?.pinCustomHomeShortcut) {
      try {
        const res = JSON.parse(window.NexusAndroid.pinCustomHomeShortcut(label, iconUrl) || '{}');
        if (res.ok) {
          showToast(`📌 Atalho "${res.label || label}" enviado para a tela inicial do celular!`);
          return true;
        }
        showToast(res.error || 'Seu launcher não permitiu fixar o atalho automaticamente.');
        return false;
      } catch (err) {
        showToast(err?.message || 'Erro ao enviar atalho para a tela inicial.');
        return false;
      }
    }
    const pwaRes = await window.NexusTriggerPwaInstall?.();
    if (!pwaRes?.installed) {
      showToast('No Chrome/Edge Android, toque em (⋮) → Adicionar à tela inicial para fixar com o novo ícone e nome.');
    }
    return Boolean(pwaRes?.installed);
  }

  function openValkyrieLightbox() {
    const modal = $('valkyrieLightboxModal');
    if (!modal) return;
    const artSrc = getValkyrieArtSrc();
    if ($('valkyrieLightboxImg')) $('valkyrieLightboxImg').src = artSrc;
    modal.hidden = false;
  }

  function closeValkyrieLightbox() {
    const modal = $('valkyrieLightboxModal');
    if (modal) modal.hidden = true;
  }

  function openAppRulesNoticeModal() {
    const modal = $('appRulesNoticeModal');
    if (!modal) return;
    modal.hidden = false;
    const isCreator = Boolean(state.auth?.user?.isCreator);
    const onEditRules = () => {
      closeAppRulesNoticeModal();
      navigate('settings');
      setTimeout(() => window.__nexusOpenSettingsTab?.('regras'), 40);
    };
    if (window.NexusAppRulesEditorUi?.fetchAppRules) {
      window.NexusAppRulesEditorUi.fetchAppRules(apiFetch)
        .then((data) => {
          window.NexusAppRulesEditorUi.renderNoticesModal(modal, data, { isCreator, onEditRules });
        })
        .catch(() => {
          window.NexusAppRulesEditorUi.renderNoticesModal(modal, null, { isCreator, onEditRules });
        });
    }
  }
  window.NexusOpenAppRulesModal = openAppRulesNoticeModal;

  function closeAppRulesNoticeModal() {
    const modal = $('appRulesNoticeModal');
    if (modal) modal.hidden = true;
  }

  const USER_TOKEN_KEY = 'nexus_user_token';
  const SAVED_USER_KEY = 'nexus_saved_user';
  const CREATOR_DEVICE_KEY = 'nexus_creator_device_token';
  const GUEST_MODE_KEY = 'nexus_guest_mode';
  const GUEST_RESTRICTED_VIEWS = new Set([
    'profile',
    'leaderboard',
    'mine-pc',
    'projects',
    'missions',
    'memory',
    'skills',
    'system',
    'neural',
    'references',
    'integrations',
    'olho',
    'screen',
    'arvion',
    'music',
  ]);
  try { localStorage.removeItem('nexus_last_identifier'); } catch {}

  function isGuestSession() {
    if (state.auth?.closedBeta !== false) return false;
    if (state.auth?.userAuthenticated && state.auth?.user) return false;
    try { return sessionStorage.getItem(GUEST_MODE_KEY) === '1'; } catch { return false; }
  }

  function syncCreatorPhotoUI() {
    const user = state.auth?.user || null;
    const guest = isGuestSession();
    const rawAv = user?.avatar;
    const userAvUrl = typeof rawAv === 'object' && rawAv !== null ? (rawAv.url || '') : (typeof rawAv === 'string' ? rawAv : '');
    const avatarSrc = guest ? '' : (state.creatorPhoto || userAvUrl);
    const hasPhoto = Boolean(avatarSrc);
    if ($('bootCreatorAvatar')) {
      $('bootCreatorAvatar').hidden = !hasPhoto;
      if (hasPhoto) $('bootCreatorAvatar').src = avatarSrc;
    }
    if ($('bootCreatorEmpty')) $('bootCreatorEmpty').hidden = hasPhoto;
    if ($('cfgCreatorPreview')) {
      $('cfgCreatorPreview').hidden = guest || !state.creatorPhoto;
      if (!guest && state.creatorPhoto) $('cfgCreatorPreview').src = state.creatorPhoto;
    }
    if ($('bootGreeting')) {
      const callName = (user?.preferredCallName || user?.displayName || user?.username || '').trim();
      $('bootGreeting').textContent = guest
        ? 'Modo Convidado NEXUS.'
        : (user?.isCreator
          ? 'Olá, Criador do NEXUS.'
          : (callName ? `Olá, ${callName}.` : 'Bem-vindo ao NEXUS.'));
    }
    if ($('bootNickLine')) {
      if (guest) {
        $('bootNickLine').innerHTML = 'Sessão: <strong>Convidado (Limitado)</strong>';
      } else if (user?.isCreator) {
        $('bootNickLine').innerHTML = 'Criador: <strong>Lipex_ttrem7</strong>';
      } else if (user) {
        $('bootNickLine').innerHTML = `Conta: <strong>@${esc(user.username)}</strong>`;
      } else {
        $('bootNickLine').innerHTML = 'Sistema: <strong>NEXUS AXIOM</strong>';
      }
    }
  }

  let inMemoryLanPairToken = '';
  function getAuthHeaders() {
    const headers = {};
    const code = sessionStorage.getItem(ACCESS_KEY);
    if (code) headers['X-Nexus-Access-Code'] = code;
    const userToken = localStorage.getItem(USER_TOKEN_KEY);
    if (userToken) headers['Authorization'] = `Bearer ${userToken}`;
    const creatorDeviceToken = localStorage.getItem(CREATOR_DEVICE_KEY);
    if (creatorDeviceToken) headers['X-Nexus-Creator-Device'] = creatorDeviceToken;
    if (inMemoryLanPairToken) headers['X-Nexus-Lan-Pair'] = inMemoryLanPairToken;
    return headers;
  }
  window.NexusAuthHeaders = getAuthHeaders;

  function getApiBaseUrl() {
    if (!window.NexusRuntime?.isBundledApp?.() && !window.NexusAndroid) {
      return '';
    }
    const s = window.NexusRuntime?.getServerUrl?.() || '';
    if (s && typeof s === 'string' && /^https?:\/\//i.test(s)) {
      return s.replace(/\/+$/, '');
    }
    if (window.NexusAndroid?.getLocalLoopbackUrl) {
      const lb = window.NexusAndroid.getLocalLoopbackUrl();
      if (lb && /^https?:\/\//i.test(lb)) return lb.replace(/\/+$/, '');
    }
    return '';
  }

  async function apiFetch(path, options = {}) {
    const base = getApiBaseUrl();
    const cleanPath = path.startsWith('/') ? path : '/' + path;
    const url = base ? base + cleanPath : cleanPath;
    const opts = {
      credentials: 'include',
      ...options,
      headers: {
        ...(options.headers || {}),
        ...getAuthHeaders(),
      },
    };
    const loopback = window.NexusAndroid?.getLocalLoopbackUrl?.()?.replace(/\/+$/, '') || '';
    try {
      const res = await fetch(url, opts);
      if (base && !res.ok) {
        const ct = String(res.headers?.get?.('content-type') || '');
        if (!ct.includes('application/json')) {
          if (loopback && base !== loopback) {
            return fetch(loopback + cleanPath, opts);
          }
          if (!window.NexusRuntime?.isBundledApp?.() && !window.NexusAndroid) {
            return fetch(cleanPath, opts);
          }
        }
      }
      return res;
    } catch (err) {
      if (loopback && base !== loopback) {
        try {
          return await fetch(loopback + cleanPath, opts);
        } catch {}
      }
      if (base && !window.NexusRuntime?.isBundledApp?.() && !window.NexusAndroid) {
        return fetch(cleanPath, opts);
      }
      if ((window.NexusRuntime?.isBundledApp?.() || window.NexusAndroid) && window.NexusLocalDeviceEngine?.handleOfflineLocalApi) {
        return window.NexusLocalDeviceEngine.handleOfflineLocalApi(cleanPath, opts);
      }
      throw err;
    }
  }
  window.NexusApiFetch = apiFetch;

  async function parseJsonSafe(res) {
    const text = await res.text().catch(() => '');
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  function syncCreatorBridgeGrants(user) {
    if (!user?.isCreator || !window.NexusDeviceBridgeCore?.createCreatorAutoGrants) return;
    try {
      const next = window.NexusDeviceBridgeCore.createCreatorAutoGrants(readDeviceGrants(), getDetectedNativeAppsSafe());
      writeDeviceGrants(next);
    } catch {}
  }

  function handleUserUpdated(user) {
    state.auth.user = user || null;
    state.auth.userAuthenticated = Boolean(user);
    if (user) {
      try {
        sessionStorage.removeItem(GUEST_MODE_KEY);
        writeSavedUserSafely(user);
      } catch {}
      syncCreatorBridgeGrants(user);
    }
    syncCreatorPhotoUI();
    refreshAccountUiShell();
    if (typeof window.__nexusRefreshCreatorQuotaMonitor === 'function') {
      window.__nexusRefreshCreatorQuotaMonitor();
    }
    if ($('authGate') && !$('authGate').hidden) {
      checkAuth();
    }
  }

  function startOAuthPopup(provider) {
    if (!state.auth?.oauthProviders?.[provider]) {
      showToast(`OAuth ${String(provider || '').toUpperCase()} não está habilitado neste servidor.`);
      return;
    }
    const url = `/api/auth/oauth/start?provider=${encodeURIComponent(provider)}`;
    window.location.assign(url);
  }

  const accountAuthHandlers = {
    async submitAccessCode(code) {
      const res = await apiFetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(data?.error || 'Código incorreto.');
      sessionStorage.setItem(ACCESS_KEY, code);
      await checkAuth();
      await checkHealth();
    },
    async loginLocal({ identifier, password, creatorPasscode, phoneCode1, phoneCode2 }) {
      const payload = JSON.stringify({ action: 'login', identifier, password, creatorPasscode, phoneCode1, phoneCode2 });
      let res;
      try {
        res = await apiFetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
        });
      } catch {
        throw new Error('Falha de rede ao conectar ao servidor. Verifique sua internet ou URL em "Configurar Servidor".');
      }
      let data = await parseJsonSafe(res);
      if (!data && !window.NexusRuntime?.isBundledApp?.()) {
        try {
          res = await fetch('/api/auth', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: payload,
          });
          data = await parseJsonSafe(res);
        } catch {}
      }
      if (!data) {
        const hint = window.NexusRuntime?.isBundledApp?.()
          ? 'Verifique em "Configurar Servidor".'
          : 'Recarregue a página ou tente novamente.';
        throw new Error(`Servidor indisponível (HTTP ${res?.status || 0}). ${hint}`);
      }
      if (!res.ok) {
        const err = new Error(data.error || 'Falha no login.');
        err.requiresCreator2fa = Boolean(data.requiresCreator2fa);
        throw err;
      }
      if (data.token) {
        try { localStorage.setItem(USER_TOKEN_KEY, data.token); } catch {}
      }
      if (data.creatorDeviceToken) {
        try { localStorage.setItem(CREATOR_DEVICE_KEY, data.creatorDeviceToken); } catch {}
      }
      try {
        sessionStorage.removeItem(GUEST_MODE_KEY);
        localStorage.removeItem('nexus_last_identifier');
      } catch {}
      if (data.user) {
        writeSavedUserSafely(data.user);
      }
      await checkAuth();
      await checkHealth();
    },
    async registerLocal({ displayName, preferredCallName, username, email, region, password, creatorPasscode, inviteToken }) {
      const payload = JSON.stringify({ action: 'register', displayName, preferredCallName, username, email, region, password, creatorPasscode, inviteToken });
      let res;
      try {
        res = await apiFetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
        });
      } catch {
        throw new Error('Falha de rede ao conectar ao servidor. Verifique sua internet ou URL em "Configurar Servidor".');
      }
      let data = await parseJsonSafe(res);
      if (!data && !window.NexusRuntime?.isBundledApp?.()) {
        try {
          res = await fetch('/api/auth', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: payload,
          });
          data = await parseJsonSafe(res);
        } catch {}
      }
      if (!data) {
        const hint = window.NexusRuntime?.isBundledApp?.()
          ? 'Verifique em "Configurar Servidor".'
          : 'Recarregue a página ou tente novamente.';
        throw new Error(`Servidor indisponível (HTTP ${res?.status || 0}). ${hint}`);
      }
      if (!res.ok) throw new Error(data.error || 'Falha ao criar conta.');
      if (data.token) {
        try { localStorage.setItem(USER_TOKEN_KEY, data.token); } catch {}
      }
      try {
        sessionStorage.removeItem(GUEST_MODE_KEY);
        localStorage.removeItem('nexus_last_identifier');
      } catch {}
      if (data.user) {
        writeSavedUserSafely(data.user);
      }
      if (data.creatorNotice) showToast(data.creatorNotice);
      await checkAuth();
      await checkHealth();
    },
    async completeOnboarding(payload) {
      const res = await apiFetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'complete_onboarding', ...payload }),
      });
      const data = await parseJsonSafe(res);
      if (!res || !res.ok) throw new Error(data?.error || 'Falha no onboarding.');
      if (data?.token) {
        try { localStorage.setItem(USER_TOKEN_KEY, data.token); } catch {}
      }
      if (data?.user) {
        writeSavedUserSafely(data.user);
      }
      await checkAuth();
    },
    enterGuestMode() {
      if (state.auth?.closedBeta !== false) {
        showToast('Modo Convidado desativado na Beta Fechada. Faça login com uma conta autorizada.');
        return;
      }
      try { sessionStorage.setItem(GUEST_MODE_KEY, '1'); } catch {}
      if ($('authGate')) $('authGate').hidden = true;
      if ($('onboardingGate')) $('onboardingGate').hidden = true;
      syncCreatorPhotoUI();
      refreshAccountUiShell();
      showToast('Modo Convidado ativo. Recursos avançados e sociais exigem conta.');
      if (state.activeView !== 'central') navigate('central', { recordHistory: false });
      else {
        renderCentral();
        if (globe) globe.resumeLoop();
      }
    },
    async signInWithFirebaseGoogle() {
      if (!window.NexusCloudSync?.signInGoogle) {
        throw new Error('Login Google (Firebase) ainda está carregando. Tente novamente em instantes.');
      }
      await window.NexusCloudSync.signInGoogle();
      const idToken = await window.NexusCloudSync.getIdToken(true);
      if (!idToken) {
        throw new Error('Não foi possível obter o token verificado da conta Google.');
      }
      const res = await apiFetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'firebase_restore', idToken }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Falha ao validar sua conta Google no servidor.');
      }
      if (data.token) {
        try { localStorage.setItem(USER_TOKEN_KEY, data.token); } catch {}
      }
      if (data.creatorDeviceToken) {
        try { localStorage.setItem(CREATOR_DEVICE_KEY, data.creatorDeviceToken); } catch {}
      }
      try {
        sessionStorage.removeItem(GUEST_MODE_KEY);
        localStorage.removeItem('nexus_last_identifier');
      } catch {}
      if (data.user) {
        writeSavedUserSafely(data.user);
      }
      await window.NexusCloudSync.reconcileOnBoot?.({
        serverUser: data.user || null,
        apiFetch,
        force: true,
      }).catch(() => null);
      await checkAuth();
      await checkHealth();
    },
    startOAuthPopup,
  };

  function openBetaAdmin(initialTab = 'pending') {
    if (!state.auth?.user?.isCreator) {
      showToast('Acesso negado: painel exclusivo da conta do Criador.');
      return;
    }
    const modal = $('betaAdminModal');
    if (!modal) return;
    modal.hidden = false;
    try { window.NexusAndroid?.triggerHaptic?.('light'); } catch {}
    if (window.NexusAccountsUi?.mountBetaAdminModal) {
      window.NexusAccountsUi.mountBetaAdminModal(modal, { ...getAccountUiContext(), initialTab });
    }
  }

  function closeBetaAdmin() {
    const modal = $('betaAdminModal');
    if (modal) modal.hidden = true;
  }

  async function refreshSidebarPendingBadge() {
    const badge = $('sidebarPendingBadge');
    if (!badge) return;
    if (!state.auth?.user?.isCreator) {
      badge.hidden = true;
      return;
    }
    try {
      const r = await apiFetch('/api/accounts?action=beta_admin_data', { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      const pending = Array.isArray(d.users) ? d.users.filter((u) => u.accessStatus === 'pending_approval').length : 0;
      badge.textContent = String(pending);
      badge.hidden = pending === 0;
    } catch {}
  }

  function getAccountUiContext() {
    return {
      user: state.auth.user,
      guestMode: isGuestSession(),
      oauthProviders: state.auth.oauthProviders || {},
      redirectUris: state.auth.redirectUris || {},
      api: createBridgeApi(),
      navigate,
      openBetaAdmin,
      openAuth: () => {
        if ($('authGate')) {
          $('authGate').hidden = false;
          window.NexusAccountsUi?.renderAuthGate($('authGate'), state.auth, accountAuthHandlers);
        }
      },
      startOAuthPopup,
      onUserUpdated: (user) => handleUserUpdated(user),
      onLoggedOut: async () => {
        try { sessionStorage.removeItem(GUEST_MODE_KEY); } catch {}
        state.bootPlayed = false;
        await checkAuth();
      },
      logout: async () => {
        await apiFetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'logout_user' }),
        }).catch(() => {});
        try {
          sessionStorage.removeItem(GUEST_MODE_KEY);
          localStorage.removeItem(USER_TOKEN_KEY);
          localStorage.removeItem(SAVED_USER_KEY);
        } catch {}
        closeBetaAdmin();
        state.auth.user = null;
        state.auth.userAuthenticated = false;
        state.creatorPhoto = '';
        state.valkyrieConfig = {
          ...(state.valkyrieConfig || {}),
          customUrl: '',
        };
        state.interfaceMode = 'nexus';
        state.bootPlayed = false;
        syncCreatorPhotoUI();
        applyValkyrieConfig();
        setInterfaceMode('nexus', { skipNav: true, skipSave: true });
        saveState();
        if ($('authGate')) $('authGate').dataset.authMode = 'login';
        showToast('Você saiu da sua conta. Suas fotos e ajustes seguem salvos nela.');
        await checkAuth();
      },
    };
  }

  function syncViewGuestLock(pane, viewId, locked) {
    if (!pane) return;
    let lockEl = pane.querySelector(':scope > .guest-lock-card');
    Array.from(pane.children).forEach((child) => {
      if (child === lockEl) return;
      if (locked) {
        if (child.dataset.preGuestHidden === undefined) {
          child.dataset.preGuestHidden = child.hidden ? '1' : '0';
        }
        child.hidden = true;
      } else if (child.dataset.preGuestHidden !== undefined) {
        child.hidden = child.dataset.preGuestHidden === '1';
        delete child.dataset.preGuestHidden;
      }
    });
    if (!locked) {
      if (lockEl) lockEl.remove();
      return;
    }
    if (!lockEl) {
      lockEl = document.createElement('section');
      lockEl.className = 'holo-panel guest-lock-card';
      pane.prepend(lockEl);
    }
    const title = VIEW_TITLES[viewId] || viewId;
    lockEl.innerHTML = `
      <p class="eyebrow">MODO CONVIDADO · ACESSO LIMITADO</p>
      <h2>${esc(title)} bloqueado para visitantes</h2>
      <p class="modal-copy">Você entrou sem login como convidado. Entre em uma conta ou crie seu cadastro para liberar ${esc(title)}, carteira VEYRA, Perfil, Memória, Projetos, Missões e ferramentas avançadas.</p>
      <div class="panel-actions">
        <button class="primary-btn" data-guest-auth type="button">Entrar / Criar Conta</button>
        <button class="secondary-btn" data-guest-home type="button">Voltar à Central</button>
      </div>
    `;
    lockEl.querySelector('[data-guest-auth]').onclick = () => getAccountUiContext().openAuth();
    lockEl.querySelector('[data-guest-home]').onclick = () => navigate('central', { recordHistory: false });
  }

  function syncViewScheduleLock(pane, viewId) {
    if (!pane) return false;
    const isCreator = Boolean(state.auth?.user?.isCreator);
    const sched = window.NexusFeatureScheduler;
    const ev = sched?.evaluateClientAccess?.(`feature:${viewId}`, isCreator);
    let lockEl = pane.querySelector(':scope > .schedule-lock-card');
    if (!ev || ev.allowed) {
      pane.classList.remove('nerviy-indev-host');
      if (lockEl) {
        lockEl.remove();
      }
      [...pane.children].forEach((child) => {
        child.classList.remove('nerviy-indev-blur');
        child.removeAttribute('aria-hidden');
        if (child.dataset.preSchedHidden !== undefined) {
          child.hidden = child.dataset.preSchedHidden === '1';
          delete child.dataset.preSchedHidden;
        }
      });
      return false;
    }
    pane.classList.add('nerviy-indev-host');
    [...pane.children].forEach((child) => {
      if (child === lockEl) return;
      if (!child.hidden) {
        child.classList.add('nerviy-indev-blur');
        child.setAttribute('aria-hidden', 'true');
      }
    });
    if (!lockEl) {
      lockEl = document.createElement('section');
      lockEl.className = 'schedule-lock-card nerviy-indev-overlay';
      pane.prepend(lockEl);
    } else {
      lockEl.classList.add('nerviy-indev-overlay');
    }
    const title = VIEW_TITLES[viewId] || viewId;
    const isCountdown = ev.state === 'countdown';
    lockEl.innerHTML = `
      <div class="nerviy-indev-card" role="status" aria-live="polite">
        <p class="nerviy-indev-sub">${isCountdown ? 'Lançamento programado' : esc(title)}</p>
        <h2 class="nerviy-indev-title">Em desenvolvimento</h2>
        ${isCountdown
          ? `<div class="schedule-big-clock tabular-nums" data-schedule-clock="feature:${esc(viewId)}" style="margin:6px auto 12px;">${esc(sched.formatCountdown(ev.remainingMs))}</div>`
          : ''}
        <p class="nerviy-indev-copy">${esc(ev.note || (isCountdown ? 'Este módulo será liberado automaticamente assim que o cronômetro zerar.' : 'Estamos ajustando os últimos detalhes antes de liberar para todos os usuários.'))}</p>
        <div class="panel-actions" style="justify-content:center;">
          <button class="secondary-btn" data-sched-home type="button">Voltar à Central</button>
        </div>
      </div>
    `;
    lockEl.querySelector('[data-sched-home]').onclick = () => navigate('central', { recordHistory: false });
    return true;
  }

  const CREATOR_ONLY_VIEWS = new Set(['arvion', 'system', 'neural', 'beta-admin']);
  const VIEW_PERMISSION_MAP = {
    chat: 'chat',
    'mine-pc': 'minePc',
    music: 'music',
    flock: 'flock',
    klyra: 'klyra',
    'earth-live': 'globe',
    maps: 'maps',
    solar: 'solar',
    olho: 'vision',
    screen: 'vision',
    skills: 'skills',
    missions: 'missions',
    projects: 'missions',
    memory: 'missions',
    references: 'code',
    integrations: 'integrations',
    'blender-studio': 'blenderStudio',
  };

  function getBlockedReasonForView(viewId) {
    const user = state.auth?.user;
    const isCreator = Boolean(user?.isCreator);
    if (CREATOR_ONLY_VIEWS.has(viewId) && !isCreator) {
      return 'Módulo exclusivo da conta oficial do Criador.';
    }
    if (user && !isCreator && VIEW_PERMISSION_MAP[viewId]) {
      const permKey = VIEW_PERMISSION_MAP[viewId];
      if (user.permissions && user.permissions[permKey] === false) {
        return `Recurso "${VIEW_TITLES[viewId] || viewId}" desativado para a sua conta na Beta Fechada.`;
      }
    }
    return '';
  }

  function canRepairGlobe() {
    const user = state.auth?.user;
    if (!user) return true;
    if (user.isCreator) return true;
    return user.permissions?.globeRepair !== false;
  }

  function syncAppModeVisibility() {
    const appMode = Boolean(window.NexusRuntime?.isInstalledAppMode?.());
    document.body.dataset.appMode = appMode ? 'installed' : 'preview';
    document.querySelectorAll('[data-app-only="1"]').forEach((el) => {
      el.hidden = !appMode;
    });
    return appMode;
  }

  function applyGuestControlLocks() {
    window.__nexusIsCreatorSession = () => Boolean(state.auth?.user?.isCreator);
    window.NexusApplyControlLocks = () => applyGuestControlLocks();
    const guest = isGuestSession();
    const user = state.auth?.user || null;
    const isCreator = Boolean(user?.isCreator);
    const repairAllowed = canRepairGlobe();

    syncAppModeVisibility();

    document.querySelectorAll('[data-creator-only="1"]').forEach((el) => {
      const isToggleablePanel = el.id === 'creatorQuotaSideMonitor'
        || el.classList.contains('settings-tab-panel')
        || el.classList.contains('install-tab-pane');
      if (isToggleablePanel) {
        if (!isCreator) el.hidden = true;
      } else {
        el.hidden = !isCreator;
      }
    });
    if ($('openProfilePhotoShortcutBtn')) {
      $('openProfilePhotoShortcutBtn').textContent = isCreator ? '🖼 Foto de Perfil / App' : '🖼 Foto de Perfil';
    }

    document.querySelectorAll('.nav-item[data-nav]').forEach((btn) => {
      const v = btn.dataset.nav;
      btn.setAttribute('data-schedule-id', `feature:${v}`);
      const guestLocked = guest && GUEST_RESTRICTED_VIEWS.has(v);
      const blockedMsg = getBlockedReasonForView(v);
      const permLocked = Boolean(blockedMsg && !CREATOR_ONLY_VIEWS.has(v));
      const sched = window.NexusFeatureScheduler;
      const schedEv = sched?.evaluateClientAccess?.(`feature:${v}`, isCreator);
      const schedLocked = Boolean(schedEv && !schedEv.allowed);
      btn.classList.toggle('nav-locked', guestLocked || permLocked || schedLocked);
      let badge = btn.querySelector('.nav-sched-pill');
      if (schedLocked) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = `nav-sched-pill ${schedEv.state === 'countdown' ? 'schedule-timer-pill' : 'schedule-dev-pill'}`;
          badge.style.marginLeft = 'auto';
          badge.style.fontSize = '10px';
          badge.style.padding = '2px 6px';
          btn.append(badge);
        }
        badge.setAttribute('data-schedule-clock', `feature:${v}`);
        badge.textContent = schedEv.state === 'countdown' ? sched.formatCountdown(schedEv.remainingMs) : 'EM DEV';
      } else if (badge) {
        badge.remove();
      }
      if (guestLocked) btn.title = 'Disponível apenas para contas autenticadas';
      else if (permLocked) btn.title = blockedMsg;
      else if (schedLocked) btn.title = schedEv.note || 'Em desenvolvimento / aguardando lançamento';
      else btn.title = '';
    });

    ['repairCableBtn', 'repairCableAiBtn', 'immRepairCableBtn', 'immSeverCableBtn', 'toggleAutoHealBtn'].forEach((id) => {
      const el = $(id);
      if (el) {
        el.disabled = !repairAllowed;
        if (!repairAllowed) el.title = 'Reparo e simulação de cabos desativados para esta conta.';
      }
    });

    if ($('chatEvolveMaxBtn')) {
      $('chatEvolveMaxBtn').disabled = guest;
      if (guest) $('chatEvolveMaxBtn').title = '✦ MAX disponível após login';
    }
    if ($('attachButton')) {
      $('attachButton').disabled = guest;
      if (guest) $('attachButton').title = 'Anexos e Visão OLHO disponíveis após login';
    }
    if ($('jarvisProtocolToggle')) {
      $('jarvisProtocolToggle').disabled = guest;
    }
    if ($('webSearchWrap')) {
      $('webSearchWrap').hidden = guest || !state.health?.webSearchAvailable;
    }
    if ($('cfgCreatorPhotoInput')) $('cfgCreatorPhotoInput').disabled = guest || !isCreator;
    if ($('cfgCreatorPhotoClear')) $('cfgCreatorPhotoClear').disabled = guest || !isCreator;
    if ($('openBackupFromSettings')) $('openBackupFromSettings').disabled = guest;
    if ($('replayCinemaBtn')) $('replayCinemaBtn').disabled = guest;
    if ($('agentSelect')) {
      const arvOpt = $('agentSelect').querySelector('option[value="arvion"]');
      if (arvOpt) {
        arvOpt.hidden = !isCreator;
        arvOpt.disabled = !isCreator;
      }
      if (!isCreator && $('agentSelect').value === 'arvion') {
        $('agentSelect').value = 'auto';
      }
    }
    if (typeof window.__nexusSyncAgentPicker === 'function') {
      window.__nexusSyncAgentPicker();
    }
    if ($('rightAuthState')) {
      $('rightAuthState').textContent = isCreator
        ? 'Criador Verificado'
        : (guest
          ? 'Convidado'
          : (user?.accessStatus === 'active'
            ? 'Beta Fechada (Ativo)'
            : (state.auth?.closedBeta ? 'Beta Fechada' : 'Em Análise')));
    }
    renderRightTelemetry();
  }

  function refreshAccountUiShell() {
    if (!window.NexusAccountsUi) return;
    const ctx = getAccountUiContext();
    window.NexusAccountsUi.renderTopbarAccount($('topbarAccountMount'), state.auth.user, ctx);
    applyGuestControlLocks();
    if (getBlockedReasonForView(state.activeView)) {
      navigate('central', { recordHistory: false });
      return;
    }
    const guestLocked = isGuestSession() && GUEST_RESTRICTED_VIEWS.has(state.activeView);
    syncViewGuestLock($(`view-${state.activeView}`), state.activeView, guestLocked);
    const schedLocked = !guestLocked && syncViewScheduleLock($(`view-${state.activeView}`), state.activeView);
    if (!guestLocked && !schedLocked) {
      if (state.activeView === 'profile') {
        window.NexusAccountsUi.mountProfileView($('view-profile'), ctx);
      } else if (state.activeView === 'leaderboard') {
        window.NexusAccountsUi.mountLeaderboardView($('view-leaderboard'), ctx);
      } else if (state.activeView === 'arvion' && window.NexusArvionPanel) {
        window.NexusArvionPanel.mount($('view-arvion'), createBridgeApi(), state.auth.user);
      } else if (state.activeView === 'music' && window.NexusMusicHub) {
        window.NexusMusicHub.mount($('view-music'), createBridgeApi());
      } else if (state.activeView === 'flock' && window.NexusFlockUi) {
        window.NexusFlockUi.mount($('view-flock'), {
          ...ctx,
          exitFlock: () => setInterfaceMode('nexus'),
        });
      } else if (state.activeView === 'klyra' && window.NexusKlyraTalk) {
        document.body.dataset.immersiveModule = '1';
        window.NexusKlyraTalk.mount($('view-klyra'), {
          ...ctx,
          showToast,
          exitKlyra: () => navigate('central'),
        });
      } else if (state.activeView === 'settings') {
        mountSettingsPanels();
      } else if (state.activeView === 'integrations') {
        renderIntegrationsView();
      }
    }
    if (typeof initSettingsTabs === 'function') {
      initSettingsTabs();
    }
  }

  async function checkAuth() {
    const token = stateObserver?.beginRequest({ source: 'auth', kind: 'busy' });
    const isBundled = Boolean(window.NexusRuntime?.isBundledApp?.());
    const currentServerUrl = window.NexusRuntime?.getServerUrl?.() || '';
    try {
      if (isBundled && !currentServerUrl) {
        state.auth = {
          closedBeta: true,
          required: false,
          authenticated: true,
          userAuthenticated: false,
          user: null,
          oauthProviders: {},
          redirectUris: {},
          serverUnconfigured: true,
          serverUrl: '',
        };
        state.authLoaded = true;
        refreshAccountUiShell();
        updateConnectionBanner(false, 'Servidor de produção na Vercel ainda não configurado.');
        if (globe) globe.pauseLoop();
        if ($('cinemaBoot')) $('cinemaBoot').hidden = true;
        stopCinemaBootCanvas();
        if ($('onboardingGate')) $('onboardingGate').hidden = true;
        if ($('authGate')) {
          $('authGate').hidden = false;
          window.NexusAccountsUi?.renderAuthGate($('authGate'), state.auth, accountAuthHandlers);
        }
        return;
      }
      const authQuery = window.location.search || '';
      let r = null;
      let data = null;
      let lastFetchErr = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          r = await apiFetch('/api/auth' + authQuery, { cache: 'no-store' });
          data = await r.json().catch(() => null);
          if (data && r.status < 500) break;
          lastFetchErr = new Error(`Servidor (${currentServerUrl || window.location.origin}) respondeu HTTP ${r.status}`);
        } catch (fetchErr) {
          lastFetchErr = fetchErr;
        }
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
        }
      }
      if (!data) {
        throw (lastFetchErr || new Error(`Servidor (${currentServerUrl || window.location.origin}) sem resposta`));
      }
      if (r.status === 403 && data.lanPairingRequired) {
        if ($('lanPairGateModal')) {
          if ($('lanPairErrorText')) $('lanPairErrorText').textContent = data.error || '';
          $('lanPairGateModal').hidden = false;
        }
        return;
      }
      if (r.status === 403 && data.wifiEnabled === false) {
        updateConnectionBanner(false, data.error || 'Acesso por Wi-Fi Local desativado pelo Criador.');
      }

      if (data.token) {
        try { localStorage.setItem(USER_TOKEN_KEY, data.token); } catch {}
      }
      if (data.creatorDeviceToken) {
        try { localStorage.setItem(CREATOR_DEVICE_KEY, data.creatorDeviceToken); } catch {}
      }

      const closedBeta = data.closedBeta !== false;
      if (closedBeta) {
        try { sessionStorage.removeItem(GUEST_MODE_KEY); } catch {}
      }

      // Auto-restore 90-day server session silently from verified Firebase Auth Google account after container restart
      if (!data.userAuthenticated && window.NexusCloudSync?.getIdToken) {
        try {
          const idToken = await window.NexusCloudSync.getIdToken(false);
          if (idToken) {
            const restoreResp = await apiFetch('/api/auth', {
              method: 'POST',
              body: JSON.stringify({ action: 'firebase_restore', idToken }),
            });
            if (restoreResp.ok) {
              const restoredData = await restoreResp.json().catch(() => null);
              if (restoredData?.userAuthenticated && restoredData?.user) {
                data.userAuthenticated = true;
                data.authenticated = true;
                data.user = restoredData.user;
                data.sessionTtlDays = restoredData.sessionTtlDays || 90;
                data.sessionExpiresAt = restoredData.sessionExpiresAt || 0;
                if (restoredData.token) {
                  data.token = restoredData.token;
                  try { localStorage.setItem(USER_TOKEN_KEY, restoredData.token); } catch {}
                }
                if (restoredData.creatorDeviceToken) {
                  data.creatorDeviceToken = restoredData.creatorDeviceToken;
                  data.creatorDeviceTrusted = true;
                }
              }
            }
          }
        } catch {}
      }

      if (data.creatorDeviceToken) {
        try { localStorage.setItem(CREATOR_DEVICE_KEY, data.creatorDeviceToken); } catch {}
      }

      state.auth = {
        closedBeta,
        required: Boolean(data.required),
        authenticated: Boolean(data.authenticated),
        userAuthenticated: Boolean(data.userAuthenticated),
        creatorDeviceTrusted: Boolean(data.creatorDeviceTrusted),
        sessionTtlDays: Number(data.sessionTtlDays || 90),
        sessionExpiresAt: Number(data.sessionExpiresAt || 0),
        user: data.user || null,
        oauthProviders: data.oauthProviders || {},
        redirectUris: data.redirectUris || {},
        serverUrl: currentServerUrl,
      };
      if (data.user) {
        try {
          sessionStorage.removeItem(GUEST_MODE_KEY);
          if (window.NexusCloudSync?.reconcileOnBoot) {
            const rec = await window.NexusCloudSync.reconcileOnBoot({
              serverUser: data.user,
              apiFetch,
            }).catch(() => null);
            if (rec?.restored) {
              if (rec.user) {
                state.auth.user = rec.user;
              }
              if (rec.workspace && typeof rec.workspace === 'object') {
                applyWorkspaceSnapshotToState(rec.workspace);
              }
              if (rec.rules && window.NexusAppRulesEditorUi?.fetchAppRules) {
                window.NexusAppRulesEditorUi.fetchAppRules(apiFetch).catch(() => {});
              }
              showToast('☁ Perfil, configurações e dados do app restaurados da nuvem!');
            }
          }
          writeSavedUserSafely(state.auth.user);
        } catch {}
        applyServerUserPreferences(state.auth.user);
      }
      state.authLoaded = true;
      syncCreatorPhotoUI();
      refreshAccountUiShell();

      const needsAccess = Boolean(state.auth.required && !state.auth.authenticated);
      const guestActive = !closedBeta && !state.auth.userAuthenticated && !needsAccess && isGuestSession();
      const needsUser = (!state.auth.userAuthenticated || !state.auth.user) && !guestActive;

      if (needsAccess || needsUser) {
        if (globe) globe.pauseLoop();
        if ($('cinemaBoot')) $('cinemaBoot').hidden = true;
        stopCinemaBootCanvas();
        if ($('onboardingGate')) $('onboardingGate').hidden = true;
        if ($('authGate')) {
          $('authGate').hidden = false;
          window.NexusAccountsUi?.renderAuthGate($('authGate'), state.auth, accountAuthHandlers);
        }
        return;
      }

      // Closed Beta strict gate: pending/suspended/blocked accounts cannot bypass into app
      if (closedBeta && state.auth.user && !state.auth.user.isCreator && state.auth.user.accessStatus !== 'active') {
        if (globe) globe.pauseLoop();
        if ($('cinemaBoot')) $('cinemaBoot').hidden = true;
        stopCinemaBootCanvas();
        if ($('onboardingGate')) $('onboardingGate').hidden = true;
        if ($('authGate')) {
          $('authGate').hidden = false;
          window.NexusAccountsUi?.renderBetaAccessGate($('authGate'), state.auth.user, accountAuthHandlersForGate());
        }
        return;
      }

      if ($('authGate')) $('authGate').hidden = true;

      if (guestActive) {
        if ($('cinemaBoot')) $('cinemaBoot').hidden = true;
        if ($('onboardingGate')) $('onboardingGate').hidden = true;
        stopCinemaBootCanvas();
        if (globe && state.activeView === 'central') globe.resumeLoop();
        return;
      }

      if (!state.auth.user.onboardingDone) {
        if (globe) globe.pauseLoop();
        if ($('cinemaBoot')) $('cinemaBoot').hidden = true;
        stopCinemaBootCanvas();
        if ($('onboardingGate')) {
          $('onboardingGate').hidden = false;
          window.NexusAccountsUi?.renderOnboardingGate($('onboardingGate'), state.auth.user, accountAuthHandlers);
        }
        return;
      }

      if ($('onboardingGate')) $('onboardingGate').hidden = true;
      if (globe && state.activeView === 'central') globe.resumeLoop();
      if (!state.bootPlayed) {
        state.bootPlayed = true;
        runCinemaBoot();
      }
      if (state.auth.user?.isCreator) {
        refreshSidebarPendingBadge();
      }
      if (state.auth.authenticated) {
        await hydrateFromServer();
      }
      updateConnectionBanner(true, '');
    } catch (err) {
      updateConnectionBanner(false, err?.message || '');
      let fallbackUser = null;
      try { fallbackUser = JSON.parse(localStorage.getItem('nexus_saved_user') || 'null'); } catch {}
      if (fallbackUser && isBundled) {
        state.auth = {
          closedBeta: true,
          required: false,
          authenticated: true,
          userAuthenticated: true,
          user: fallbackUser,
          oauthProviders: {},
          redirectUris: {},
          serverConnectionError: true,
          serverUrl: currentServerUrl,
        };
        refreshAccountUiShell();
      } else {
        state.auth = {
          closedBeta: true,
          required: false,
          authenticated: true,
          userAuthenticated: false,
          user: null,
          oauthProviders: {},
          redirectUris: {},
          serverConnectionError: true,
          serverUrl: currentServerUrl,
        };
        if (globe) globe.pauseLoop();
        if ($('cinemaBoot')) $('cinemaBoot').hidden = true;
        stopCinemaBootCanvas();
        if ($('onboardingGate')) $('onboardingGate').hidden = true;
        if ($('authGate')) {
          $('authGate').hidden = false;
          window.NexusAccountsUi?.renderAuthGate($('authGate'), state.auth, accountAuthHandlers);
        }
        if (!window.__nexusAuthRetryTimer) {
          window.__nexusAuthRetryTimer = setTimeout(() => {
            window.__nexusAuthRetryTimer = null;
            if (state.auth?.serverConnectionError && $('authGate') && !$('authGate').hidden) {
              checkAuth();
            }
          }, 3500);
        }
      }
    } finally {
      if (token) stateObserver.endRequest(token);
    }
  }
  window.__nexusRetryAuth = checkAuth;

  let connectionCheckedOnce = false;
  function updateConnectionBanner(healthOk, lastError = '') {
    const banner = $('nexusNetBanner');
    if (!banner || !window.NexusRuntimeCore) return;
    const bundledAndroid = Boolean(window.NexusRuntime?.isBundledApp?.() || window.NexusAndroid);
    const serverUrl = window.NexusRuntime?.getServerUrl?.() || window.NexusRuntimeCore.DEFAULT_INDEPENDENT_SERVER_URL;
    let netJson = {};
    try {
      if (window.NexusAndroid?.getNetworkStatusJson) {
        netJson = JSON.parse(window.NexusAndroid.getNetworkStatusJson() || '{}') || {};
      }
    } catch {}
    const nativeOnline = Boolean(netJson.onlineInternet || (netJson.wifiUrl && !String(netJson.wifiUrl).includes('127.0.0.1')));
    const nativeLocalServerActive = Boolean(netJson.loopbackUrl || window.NexusAndroid?.getLocalLoopbackUrl);
    connectionCheckedOnce = true;
    const info = window.NexusRuntimeCore.deriveConnectionBannerState({
      navigatorOnline: navigator.onLine !== false || nativeOnline,
      checkedOnce: connectionCheckedOnce,
      healthOk: Boolean(healthOk),
      lastError,
      bundledAndroid,
      nativeLocalServerActive,
      serverUrl,
    });
    banner.hidden = !info.visible;
    banner.dataset.severity = info.severity;
    if ($('nexusNetTitle')) $('nexusNetTitle').textContent = info.title;
    if ($('nexusNetDetail')) $('nexusNetDetail').textContent = info.detail;
    if ($('nexusNetServerInput') && !$('nexusNetServerInput').matches(':focus')) {
      $('nexusNetServerInput').value = info.serverUrl;
    }
  }

  function accountAuthHandlersForGate() {
    const ctx = getAccountUiContext();
    return {
      ...ctx,
      logout: ctx.logout,
      onUserUpdated: (user) => handleUserUpdated(user),
    };
  }

  async function hydrateFromServer() {
    const token = stateObserver?.beginRequest({ source: 'system-hydrate', kind: 'busy' });
    try {
      const r = await apiFetch('/api/system?action=state');
      if (!r.ok) return;
      const data = await r.json();
      if (data?.hasServerState && data.state) {
        const s = data.state;
        if (!state.memory.length && Array.isArray(s.memory)) state.memory = s.memory;
        if (!state.projects.length && Array.isArray(s.projects)) state.projects = s.projects;
        if (!state.missions.length && Array.isArray(s.missions)) state.missions = s.missions;
        if (!state.archive.length && Array.isArray(s.archive)) state.archive = s.archive;
        if (!state.cards.length && Array.isArray(s.cards)) state.cards = s.cards;
        if (!state.creatorPhoto && typeof s.creatorPhoto === 'string' && s.creatorPhoto) {
          state.creatorPhoto = s.creatorPhoto;
          syncCreatorPhotoUI();
        }
        if (!state.auth?.user?.preferences) {
          if (s.hudConfig) state.hudConfig = { ...state.hudConfig, ...s.hudConfig };
          if (s.graphicsConfig && window.NexusGraphicsCore) {
            state.graphicsConfig = window.NexusGraphicsCore.normalizeGraphicsConfig(s.graphicsConfig);
          }
          if (s.valkyrieConfig) state.valkyrieConfig = { ...state.valkyrieConfig, ...s.valkyrieConfig };
          if (s.photoStyleConfig && window.NexusGraphicsCore) {
            state.photoStyleConfig = window.NexusGraphicsCore.normalizePhotoStyle(s.photoStyleConfig);
          }
          applyHudConfig();
          applyGraphicsConfig();
        }
        saveState();
      }
    } catch {
      // Optional sync
    } finally {
      if (token) stateObserver.endRequest(token);
    }
  }

  async function syncStateToServer(notify = false) {
    const token = stateObserver?.beginRequest({ source: 'system-sync', kind: 'busy' });
    try {
      const r = await fetch('/api/system?action=state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          memory: state.memory,
          projects: state.projects,
          missions: state.missions,
          archive: state.archive,
          cards: state.cards,
          flows: state.flows,
          constellation: state.constellation,
          hudConfig: state.hudConfig,
          graphicsConfig: state.graphicsConfig,
          valkyrieConfig: state.valkyrieConfig,
          photoStyleConfig: state.photoStyleConfig,
          voiceConfig: { ...(state.voiceConfig || {}), enabled: Boolean(state.voiceEnabled) },
          creatorPhoto: state.creatorPhoto || '',
        }),
      });
      await syncPreferencesToServer(true);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      if (notify) {
        logActivity('Backup/Sync', 'Estado e configurações sincronizados no servidor.');
        showToast('Dados e fotos sincronizados no servidor.');
      }
      return true;
    } catch (err) {
      if (notify) showToast(`Falha na sincronização: ${err.message}`);
      return false;
    } finally {
      if (token) stateObserver.endRequest(token);
    }
  }

  function applyObserverSnapshot(snap) {
    if (!snap) return;
    const isPulsing = Boolean(snap.isPulsing);
    document.body.dataset.systemStatus = snap.status;
    document.body.dataset.pulsing = String(isPulsing);

    // 1. Globe animations + latency-synced edge pulse (pulse-animation ONLY during busy/processing)
    const configured = Boolean(state.health?.configured);
    const online = Boolean(state.health?.ok && configured);
    if (globe) {
      globe.setMode(snap.globeMode, snap.globeEnergy);
      if (typeof globe.setSystemTelemetry === 'function') {
        globe.setSystemTelemetry({
          aiConfigured: configured,
          online,
          errorCount: state.errorLogs.length,
          processing: isPulsing,
          pulseActive: isPulsing,
          status: snap.status,
          latencyMs: isPulsing ? snap.elapsedMs : 0,
          lastLatencyMs: state.lastApiLatencyMs || snap.lastLatencyMs || state.lastHealthLatencyMs || 0,
        });
      }
    }
    if ($('globeWrap')) $('globeWrap').classList.toggle('pulse-animation', isPulsing);

    // 2. WaveBars (animate strictly on 'busy' or 'processing')
    if ($('systemWaveBars')) $('systemWaveBars').classList.toggle('pulse-animation', isPulsing);

    // 3. HUD status indicators
    if ($('globalLed')) $('globalLed').classList.toggle('pulse-animation', isPulsing);
    if ($('aiStatus')) $('aiStatus').classList.toggle('pulse-animation', isPulsing);
    if ($('hudStatusPanel')) $('hudStatusPanel').classList.toggle('pulse-animation', isPulsing);
    if ($('chatProcState')) {
      $('chatProcState').classList.toggle('pulse-animation', isPulsing);
      $('chatProcState').textContent = snap.status === 'processing'
        ? 'Processando…'
        : (snap.status === 'busy' ? 'Ocupado…' : 'Pronto');
    }
    if ($('chatTimer') && snap.status === 'processing') {
      const appPingTag = state.serverPingMs !== null ? ` · App: ${state.serverPingMs}ms` : '';
      $('chatTimer').textContent = `IA: ${(snap.elapsedMs / 1000).toFixed(1)}s${appPingTag}`;
    }

    if ($('globeModeLabel')) {
      if (snap.status === 'processing') $('globeModeLabel').textContent = 'Processando…';
      else if (snap.status === 'busy') $('globeModeLabel').textContent = 'Ocupado…';
      else {
        const secondaryLabels = { speaking: 'Falando', listening: 'Ouvindo áudio', idle: 'Ocioso' };
        $('globeModeLabel').textContent = secondaryLabels[snap.secondaryMode] || 'Ocioso';
      }
    }

    if ($('globeLatencyLabel')) {
      if (isPulsing) {
        $('globeLatencyLabel').textContent = `${snap.elapsedMs} ms`;
      } else if (state.serverPingMs !== null) {
        $('globeLatencyLabel').textContent = `${state.serverPingMs} ms`;
      } else if (state.lastApiLatencyMs > 0) {
        $('globeLatencyLabel').textContent = `${state.lastApiLatencyMs} ms`;
      } else {
        $('globeLatencyLabel').textContent = 'Indisponível';
      }
    }
  }

  function syncGlobeTelemetry() {
    if (stateObserver) {
      applyObserverSnapshot(stateObserver.getSnapshot());
    }
  }

  function drawSvgSparkline(svgId, values, color = '#2ac8ff', vbW = 120, vbH = 34) {
    const svg = $(svgId);
    if (!svg || !Array.isArray(values) || values.length === 0) return;
    const nums = values.length === 1 ? [values[0], values[0]] : values;
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const span = Math.max(1, max - min);
    const pts = nums.map((v, i) => {
      const x = (i / (nums.length - 1)) * vbW;
      const y = vbH - 4 - ((v - min) / span) * (vbH - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const lastPt = pts[pts.length - 1].split(',');
    const gradId = `spk_${svgId}`;
    svg.innerHTML = `
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.38" />
          <stop offset="100%" stop-color="${color}" stop-opacity="0" />
        </linearGradient>
      </defs>
      <polygon points="0,${vbH} ${pts.join(' ')} ${vbW},${vbH}" fill="url(#${gradId})" />
      <polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="2.4" fill="#ffffff" />
    `;
  }

  function computeRegionalPing(measuredRtt) {
    const realMs = Math.max(1, Math.round(Number(measuredRtt) || 1));
    const srvRegion = String(state.serverRegion || '').trim().toLowerCase();
    const srvNode = String(state.serverEdgeNode || '').trim();
    if (srvNode) {
      return {
        ms: realMs,
        nodeName: srvNode,
        nodeSub: `RTT real servidor (${srvRegion || 'auto'}) · ${realMs} ms`,
        regionLabel: srvRegion === 'gru1' ? 'São Paulo · Brasil' : (srvRegion === 'us-east1' ? 'EUA (us-east1 · preview)' : srvNode),
      };
    }
    return {
      ms: realMs,
      nodeName: 'Servidor NERVIY',
      nodeSub: `RTT real (/api/ping) · ${realMs} ms`,
      regionLabel: srvRegion || 'Medição direta',
    };
  }

  async function measureEdgeBrLatency() {
    const t0 = performance.now();
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch {} }, 900) : null;
    try {
      const r = await fetch('https://1.1.1.1/cdn-cgi/trace', {
        cache: 'no-store',
        mode: 'cors',
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!r.ok) return { edgeMs: null, colo: '' };
      const txt = await r.text();
      const edgeMs = Math.max(1, Math.round(performance.now() - t0));
      const m = txt.match(/colo=([A-Z]{3})/i);
      return { edgeMs, colo: m ? m[1].toUpperCase() : 'BR' };
    } catch {
      return { edgeMs: null, colo: '' };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function updateLatencyBadge(ms, edgeProbe = null) {
    if (edgeProbe && typeof edgeProbe === 'object') {
      state.edgePingMs = Number.isFinite(edgeProbe.edgeMs) && edgeProbe.edgeMs > 0 ? edgeProbe.edgeMs : null;
      if (edgeProbe.colo) state.edgeColo = edgeProbe.colo;
    }

    const valid = Number.isFinite(ms) && ms > 0;
    const edgeEl = $('hudEdgeSpChip');
    const srvEl = $('hudServerUsChip');
    const sepEl = document.querySelector('#hudLatencyBadge .lat-sep');
    const mode = state.latencyRegionMode || 'both';
    const edgeLabel = state.edgeColo ? `Edge ${state.edgeColo}` : 'Edge';
    const edgeValid = Number.isFinite(state.edgePingMs) && state.edgePingMs > 0;

    if (!valid) {
      if (edgeEl) {
        edgeEl.hidden = mode === 'us';
        edgeEl.textContent = edgeValid ? `${edgeLabel}: ${state.edgePingMs}ms` : 'Região: --';
        edgeEl.classList.toggle('is-primary', mode !== 'us');
      }
      if (srvEl) {
        srvEl.hidden = mode === 'sp' && edgeValid;
        srvEl.textContent = 'Server: Offline';
        srvEl.classList.toggle('is-primary', mode === 'us');
      }
      if (sepEl) sepEl.hidden = Boolean(edgeEl?.hidden || srvEl?.hidden);
      if ($('cardLatencyVal')) $('cardLatencyVal').textContent = '-- ms';
      if ($('cardLatencySub')) $('cardLatencySub').textContent = '/api/ping · sem resposta';
      if ($('cardNodeState')) {
        $('cardNodeState').textContent = 'Offline';
        $('cardNodeState').className = 'tcard-val tcard-val-status tone-warn';
      }
      if ($('cardNodeSub')) $('cardNodeSub').textContent = 'MAHORAGA · reconectando';
      if ($('footerConnDot')) $('footerConnDot').className = 'tcard-dot red';
      if ($('footerConnLabel')) $('footerConnLabel').textContent = 'Sem resposta do servidor';
      if (!state.sending && !(stateObserver?.getSnapshot()?.isPulsing) && $('globeLatencyLabel')) {
        $('globeLatencyLabel').textContent = '-- ms';
      }
      return;
    }

    const regional = computeRegionalPing(ms);
    const val = regional.ms;
    state.serverPingMs = val;
    state.regionalEdge = regional;
    state.latencyHistory.push(val);
    if (state.latencyHistory.length > 18) state.latencyHistory.shift();

    if (edgeEl) {
      edgeEl.hidden = mode === 'us';
      edgeEl.textContent = edgeValid ? `${edgeLabel}: ${state.edgePingMs}ms` : 'Região: --';
      edgeEl.classList.toggle('is-primary', mode !== 'us');
      edgeEl.classList.toggle('is-fast', edgeValid && state.edgePingMs <= 35);
    }
    if (srvEl) {
      const regShort = state.serverRegion === 'gru1' ? 'GRU' : (state.serverRegion === 'us-east1' ? 'US' : (state.serverRegion || 'SRV').toUpperCase().slice(0, 4));
      srvEl.hidden = mode === 'sp' && edgeValid;
      srvEl.textContent = `${regShort}: ${val}ms`;
      srvEl.title = `RTT real até o servidor (${state.serverEdgeNode || regShort}). Em produção na Vercel usa região gru1 (São Paulo).`;
      srvEl.classList.toggle('is-primary', mode === 'us' || (!edgeValid && mode !== 'sp'));
      srvEl.classList.toggle('is-fast', val <= 45);
    }
    if (sepEl) sepEl.hidden = Boolean(edgeEl?.hidden || srvEl?.hidden);

    const primaryVal = (mode === 'sp' && edgeValid) ? state.edgePingMs : val;
    const dualDetail = edgeValid
      ? `${edgeLabel} ${state.edgePingMs} ms · Server ${val} ms`
      : regional.nodeSub;

    if ($('cardLatencyVal')) $('cardLatencyVal').textContent = `${primaryVal} ms`;
    if ($('cardLatencySub')) $('cardLatencySub').textContent = dualDetail;
    window.NexusOrbitTrackHud?.updateRealLatency?.(primaryVal);
    if ($('immTopLatencyBadge')) $('immTopLatencyBadge').textContent = `${primaryVal} ms`;
    if ($('immBottomRttBadge')) $('immBottomRttBadge').textContent = `${primaryVal} ms RTT`;
    if ($('stageRouteSummary') && (!state.selectedOutageId || state.selectedOutageId === 'normal')) {
      $('stageRouteSummary').textContent = `NEXUS BACKBONE · ${edgeValid ? `${edgeLabel.toUpperCase()} ${state.edgePingMs}MS · ` : ''}SRV ${val} MS`;
    }
    if ($('cardNodeState')) {
      $('cardNodeState').textContent = 'Online';
      $('cardNodeState').className = 'tcard-val tcard-val-status tone-ok';
    }
    if ($('cardNodeSub')) $('cardNodeSub').textContent = edgeValid ? `${edgeLabel} · ${regional.nodeName}` : regional.nodeName;
    if ($('footerConnDot')) $('footerConnDot').className = 'tcard-dot green';
    if ($('footerConnLabel')) $('footerConnLabel').textContent = edgeValid ? `${edgeLabel}: ${state.edgePingMs} ms · Server: ${val} ms` : `RTT Real: ${val} ms · ${regional.regionLabel}`;
    if (!state.sending && !(stateObserver?.getSnapshot()?.isPulsing) && $('globeLatencyLabel')) {
      $('globeLatencyLabel').textContent = `${primaryVal} ms`;
    }
    if ($('immLatencyVal') && (!state.selectedOutageId || state.selectedOutageId === 'normal')) {
      $('immLatencyVal').textContent = `${primaryVal} ms`;
    }
    if ($('immEdgeLabel')) $('immEdgeLabel').textContent = dualDetail;
    drawSvgSparkline('immSparkLatency', state.latencyHistory, '#2ac8ff');
    if (state.activeView === 'central') {
      drawSvgSparkline('sparkLatency', state.latencyHistory, '#2ac8ff');
      drawSvgSparkline('sparkNode', state.latencyHistory.map((v) => Math.max(10, 100 - Math.min(80, v / 4))), '#34d399');
    }
  }

  let livePingTimer = null;
  let livePingIntervalMs = 0;
  let livePingInFlight = false;
  let edgePingTick = 0;
  async function pingServerLive() {
    if (livePingInFlight || document.visibilityState === 'hidden') return;
    livePingInFlight = true;
    const t0 = performance.now();
    edgePingTick++;
    const shouldProbeEdge = edgePingTick === 1 || edgePingTick % 2 === 0;
    try {
      const [srvRes, edgeRes] = await Promise.all([
        apiFetch('/api/ping', { cache: 'no-store' }),
        shouldProbeEdge ? measureEdgeBrLatency().catch(() => null) : Promise.resolve(null),
      ]);
      if (srvRes && srvRes.ok) {
        const pingData = await srvRes.json().catch(() => ({}));
        if (pingData && typeof pingData === 'object') {
          if (pingData.serverRegion) state.serverRegion = String(pingData.serverRegion);
          if (pingData.edgeNode) state.serverEdgeNode = String(pingData.edgeNode);
        }
        const rtt = Math.max(1, Math.round(performance.now() - t0));
        updateLatencyBadge(rtt, edgeRes);
        updateConnectionBanner(true, '');
      } else {
        updateLatencyBadge(0, edgeRes);
        updateConnectionBanner(false, `HTTP ${srvRes?.status || 0}`);
      }
    } catch (err) {
      updateLatencyBadge(0);
      updateConnectionBanner(false, err?.message || 'Sem conexão com o servidor');
    } finally {
      livePingInFlight = false;
    }
  }

  let lastOtaSeen = Number(localStorage.getItem('nexus_last_ota_seen') || 0);
  let otaCheckInFlight = false;
  let otaCheckCounter = 0;

  async function checkOtaUpdates(forceShow = false) {
    if (otaCheckInFlight) return;
    const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true;
    const authOpen = Boolean($('authGate') && !$('authGate').hidden);
    const onbOpen = Boolean($('onboardingGate') && !$('onboardingGate').hidden);
    if (!forceShow && (authOpen || onbOpen || (!window.NexusAndroid && !isStandalone))) return;

    otaCheckInFlight = true;
    try {
      const res = await apiFetch('/api/accounts?action=check_ota_update', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      const ota = data?.otaState;
      if (!ota) return;
      const channel = String(ota.channel || 'all').toLowerCase();
      const channelMatches = channel === 'all'
        || (channel === 'apk' && Boolean(window.NexusAndroid))
        || (channel === 'pwa' && isStandalone);
      if (ota.active && Number(ota.timestamp) > lastOtaSeen && (forceShow || channelMatches)) {
        if ($('otaUpdateModal')) {
          if ($('otaModalVersion')) $('otaModalVersion').textContent = ota.buildVersion || '1.0.9';
          if ($('otaModalMessage') && ota.message) $('otaModalMessage').textContent = ota.message;
          if ($('otaDownloadBtn')) $('otaDownloadBtn').hidden = !window.NexusAndroid;
          $('otaUpdateModal').hidden = false;
        }
        try {
          window.NexusAndroid?.triggerHaptic?.('heavy');
          window.NexusAndroid?.showToast?.('⚡ Nova atualização disponível do NEXUS AXIOM!');
        } catch {}
      }
    } catch {} finally {
      otaCheckInFlight = false;
    }
  }

  function triggerApkDownload(url = '/download/nexus', filename = 'nerviy-nero-latest.apk') {
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try { a.remove(); } catch {}
      }, 400);
      showToast('⬇ Download do APK iniciado! Confira as notificações ou a pasta Downloads para instalar.');
    } catch {
      window.location.href = url;
    }
  }

  let deferredInstallPrompt = null;
  const DEVICE_GRANTS_KEY = 'nexus_device_grants_v1';

  function readDeviceGrants() {
    try {
      const parsed = JSON.parse(localStorage.getItem(DEVICE_GRANTS_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeDeviceGrants(grants) {
    try {
      localStorage.setItem(DEVICE_GRANTS_KEY, JSON.stringify(grants || {}));
    } catch {}
  }

  function getDetectedNativeAppsSafe() {
    try {
      if (window.NexusAndroid?.detectInstalledAppsJson) {
        return window.NexusDeviceBridgeCore?.normalizeNativeAppList?.(
          window.NexusAndroid.detectInstalledAppsJson()
        ) || [];
      }
    } catch {}
    return [];
  }

  function launchNativeOrFallback(pkg, fallbackUrl) {
    let launched = false;
    if (pkg && window.NexusAndroid) {
      try {
        if (typeof window.NexusAndroid.launchAppPackage === 'function') {
          launched = Boolean(window.NexusAndroid.launchAppPackage(pkg));
        } else if (typeof window.NexusAndroid.openExternalApp === 'function') {
          launched = Boolean(window.NexusAndroid.openExternalApp(pkg));
        }
      } catch {}
    }
    if (!launched && fallbackUrl) {
      try {
        const a = document.createElement('a');
        a.href = fallbackUrl;
        if (/^https?:/i.test(fallbackUrl)) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { try { a.remove(); } catch {} }, 300);
      } catch {}
    }
    return launched;
  }

  function setupDevicePermissionSheet() {
    const permModal = $('devicePermissionModal');
    const closeBtn = $('closePermModalBtn');
    const cancelBtn = $('permCancelBtn');
    const acceptBtn = $('permAcceptBtn');
    const titleEl = $('permModalTitle');
    const subEl = $('permModalSubtitle');
    const warnEl = $('permWarningBox');
    const scopesEl = $('permScopesList');
    const resEl = $('permBridgeResultText');
    const extLinkEl = $('permExternalFallbackLink');
    let activeReq = null;

    const closePermModal = () => {
      if (permModal) permModal.hidden = true;
      activeReq = null;
    };

    if (closeBtn) closeBtn.onclick = closePermModal;
    if (cancelBtn) cancelBtn.onclick = closePermModal;
    if (permModal) {
      permModal.addEventListener('click', (e) => {
        if (e.target === permModal) closePermModal();
      });
    }

    const openPermissionSheet = (targetId, options = {}) => {
      const core = window.NexusDeviceBridgeCore;
      if (!core || !permModal) return;
      const sheet = core.buildPermissionSheet(targetId, {
        ...options,
        isCreator: Boolean(state.auth?.user?.isCreator),
      });
      activeReq = { targetId, options, sheet };

      if (titleEl) titleEl.textContent = sheet.title;
      if (subEl) subEl.textContent = sheet.subtitle || '';
      if (warnEl) warnEl.textContent = sheet.warning || '';
      if (resEl) {
        resEl.textContent = '';
        resEl.style.color = '#6ee7b7';
      }
      if (extLinkEl) {
        const aiMeta = core.MOBILE_AI_APPS.find((a) => a.id === targetId);
        if (aiMeta?.webUrl) {
          extLinkEl.href = aiMeta.webUrl;
          extLinkEl.textContent = `↗ Abrir ${aiMeta.name} no navegador/app`;
          extLinkEl.hidden = false;
        } else {
          extLinkEl.hidden = true;
        }
      }
      if (scopesEl) {
        scopesEl.innerHTML = (sheet.scopes || []).map((sc) => `
          <label class="perm-scope-item">
            <input type="checkbox" data-perm-scope="${esc(sc.id)}" ${sc.defaultChecked ? 'checked' : ''}>
            <span>${esc(sc.label)}</span>
          </label>
        `).join('');
      }
      if (acceptBtn) {
        acceptBtn.disabled = false;
        acceptBtn.textContent = `✔ ${sheet.ctaLabel || 'Aceitar e Abrir'}`;
      }
      permModal.hidden = false;
    };

    if (acceptBtn) {
      acceptBtn.onclick = async () => {
        if (!activeReq) return;
        const core = window.NexusDeviceBridgeCore;
        const { targetId, options, sheet } = activeReq;
        const selectedScopes = Array.from(scopesEl?.querySelectorAll('[data-perm-scope]:checked') || [])
          .map((inp) => inp.dataset.permScope);
        acceptBtn.disabled = true;
        acceptBtn.textContent = 'Conectando…';

        const grants = readDeviceGrants();
        const serverUrl = window.NexusRuntime?.getServerUrl?.() || window.location.origin;

        try {
          if (selectedScopes.includes('shareContext')) {
            const payload = JSON.stringify({
              nexusBridge: '1.0',
              target: targetId,
              serverUrl,
              user: state.auth?.user?.username || 'nexus-user',
              activeView: state.activeView,
            });
            try { await navigator.clipboard?.writeText(payload); } catch {}
          }

          if (targetId === 'all_ais') {
            const detected = getDetectedNativeAppsSafe();
            const aiList = core.matchInstalledAiApps(detected);
            for (const ai of aiList) {
              grants[ai.id] = core.createGrantRecord(ai.id, selectedScopes, {
                packageName: ai.detectedPackage,
                label: ai.name,
              });
            }
            writeDeviceGrants(grants);
            const firstInstalled = aiList.find((a) => a.installedOnDevice) || aiList[0];
            if (selectedScopes.includes('launchApp') && firstInstalled) {
              launchNativeOrFallback(firstInstalled.detectedPackage, firstInstalled.androidIntentUrl || firstInstalled.webUrl);
            }
            if (resEl) {
              resEl.textContent = `✅ Permissões salvas para ${aiList.length} IAs (${aiList.filter((a) => a.installedOnDevice).length} detectada(s) no Android)!`;
            }
            showToast('🤖 Todas as IAs autorizadas e contexto preparado!');
            window.NexusRefreshDeviceBridgeLists?.();
            setTimeout(closePermModal, 900);
            return;
          }

          if (targetId === 'blender') {
            const rec = core.createGrantRecord('blender', selectedScopes, {
              packageName: options.packageName || 'org.blender.blender',
              label: options.label || 'Blender Mobile',
            });
            grants.blender = rec;
            writeDeviceGrants(grants);

            if (typeof options.onAccepted === 'function') {
              const out = await options.onAccepted(rec);
              if (resEl) {
                resEl.textContent = out?.launched
                  ? '✅ Permissão aceita e Blender aberto no seu celular!'
                  : '✅ Permissão aceita! Ponte Blender autorizada.';
              }
              window.NexusRefreshDeviceBridgeLists?.();
              setTimeout(closePermModal, 900);
              return;
            }

            const pkg = options.packageName || 'org.blender.blender';
            const launched = selectedScopes.includes('launchApp') ? launchNativeOrFallback(pkg, '') : false;
            if (resEl) {
              resEl.textContent = launched
                ? `✅ Blender (${pkg}) aberto e conectado!`
                : '✅ Permissão salva! Abra qualquer Blender no celular para sincronizar.';
            }
            showToast(launched ? '🎨 Permissão aceita — abrindo Blender!' : '🎨 Permissão Blender salva!');
            window.NexusRefreshDeviceBridgeLists?.();
            setTimeout(closePermModal, 900);
            return;
          }

          // Single AI app
          const detected = getDetectedNativeAppsSafe();
          const matched = core.matchInstalledAiApps(detected).find((a) => a.id === targetId);
          const aiEntry = matched || core.MOBILE_AI_APPS.find((a) => a.id === targetId);
          if (aiEntry) {
            grants[aiEntry.id] = core.createGrantRecord(aiEntry.id, selectedScopes, {
              packageName: aiEntry.detectedPackage || aiEntry.packages?.[0],
              label: aiEntry.name,
            });
            writeDeviceGrants(grants);
            const isAndroidUa = /android/i.test(navigator.userAgent || '');
            const fallbackUrl = isAndroidUa ? aiEntry.androidIntentUrl : aiEntry.webUrl;
            const launched = selectedScopes.includes('launchApp')
              ? launchNativeOrFallback(aiEntry.detectedPackage || aiEntry.packages?.[0], fallbackUrl)
              : false;
            if (resEl) {
              resEl.textContent = launched
                ? `✅ ${aiEntry.name} autorizado e aberto no aparelho!`
                : `✅ ${aiEntry.name} autorizado! Link e contexto prontos.`;
            }
            showToast(`✅ ${aiEntry.name} conectado com permissão!`);
            window.NexusRefreshDeviceBridgeLists?.();
            setTimeout(closePermModal, 850);
          }
        } finally {
          acceptBtn.disabled = false;
          acceptBtn.textContent = `✔ ${sheet?.ctaLabel || 'Aceitar e Abrir'}`;
        }
      };
    }

    window.NexusOpenPermissionSheet = openPermissionSheet;
  }

  function initPwaInstall() {
    setupDevicePermissionSheet();

    const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true;
    const ua = (window.navigator?.userAgent || '').toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(ua);
    const inIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();

    const topBtn = $('pwaInstallBtn');
    const sideBtn = $('pwaInstallSideBtn');
    const modal = $('installAppModal');
    const modalPwaBtn = $('installModalPwaBtn');
    const directOpenLink = $('installOpenDirectLink');
    const iosSteps = $('installIosSteps');
    const manualSteps = $('installManualSteps');

    syncAppModeVisibility();

    let cachedApkStatus = null;
    let activeInstallTab = 'wifi';

    const renderPhoneAiBridgeList = () => {
      const container = $('phoneAiAppsGrid');
      const core = window.NexusDeviceBridgeCore;
      if (!container || !core) return;
      const detected = getDetectedNativeAppsSafe();
      const grants = readDeviceGrants();
      const apps = core.matchInstalledAiApps(detected);
      container.innerHTML = apps.map((ai) => {
        const grant = grants[ai.id];
        const statusBadge = grant?.granted
          ? '<span class="badge-chip tone-ok">Autorizada</span>'
          : (ai.installedOnDevice
            ? '<span class="badge-chip tone-cyan">Detectada no Celular</span>'
            : '<span class="badge-chip tone-muted">App / Web</span>');
        return `
          <div class="phone-bridge-row">
            <div class="phone-bridge-meta">
              <div class="phone-bridge-title">
                <span>${esc(ai.icon)}</span>
                <strong>${esc(ai.name)}</strong>
                ${statusBadge}
              </div>
              <small>${esc(ai.vendor)} · ${esc(ai.detectedPackage || ai.packages[0])}</small>
            </div>
            <button class="secondary-btn btn-xs" type="button" data-connect-ai-id="${esc(ai.id)}">
              ${grant?.granted ? '↻ Abrir' : 'Conectar'}
            </button>
          </div>
        `;
      }).join('');

      container.querySelectorAll('[data-connect-ai-id]').forEach((btn) => {
        btn.onclick = () => {
          const target = apps.find((a) => a.id === btn.dataset.connectAiId);
          window.NexusOpenPermissionSheet?.(btn.dataset.connectAiId, {
            packageName: target?.detectedPackage || target?.packages?.[0] || '',
            label: target?.name || btn.dataset.connectAiId,
          });
        };
      });
    };

    const renderPhoneBlenderScanList = () => {
      const container = $('phoneBlenderScanList');
      const core = window.NexusDeviceBridgeCore;
      if (!container || !core) return;
      const detected = getDetectedNativeAppsSafe();
      const blenders = core.detectBlenderInstallations(detected);
      const grants = readDeviceGrants();
      const list = blenders.length
        ? blenders
        : [{ packageName: 'org.blender.blender', label: 'Blender Mobile (Padrão / Qualquer Build)', installedOnDevice: false }];

      container.innerHTML = list.map((b) => `
        <div class="phone-bridge-row">
          <div class="phone-bridge-meta">
            <div class="phone-bridge-title">
              <span>🎨</span>
              <strong>${esc(b.label)}</strong>
              <span class="badge-chip ${b.installedOnDevice ? 'tone-ok' : (grants.blender?.granted ? 'tone-cyan' : 'tone-muted')}">
                ${b.installedOnDevice ? 'Instalado' : (grants.blender?.granted ? 'Autorizado' : 'Compatível')}
              </span>
            </div>
            <small>${esc(b.packageName)}</small>
          </div>
          <button class="secondary-btn btn-xs" type="button" data-connect-blender-pkg="${esc(b.packageName)}" data-connect-blender-lbl="${esc(b.label)}">
            Conectar &amp; Abrir
          </button>
        </div>
      `).join('');

      container.querySelectorAll('[data-connect-blender-pkg]').forEach((btn) => {
        btn.onclick = () => {
          window.NexusOpenPermissionSheet?.('blender', {
            packageName: btn.dataset.connectBlenderPkg,
            label: btn.dataset.connectBlenderLbl,
          });
        };
      });
    };

    window.NexusRefreshDeviceBridgeLists = () => {
      renderPhoneAiBridgeList();
      renderPhoneBlenderScanList();
    };

    const loadLanHostStatus = async () => {
      const adminBox = $('lanCreatorAdminBox');
      const titleEl = $('lanHostTitleText');
      const badge = $('lanStatusBadge');
      const pinEl = $('lanPairingCodeText');
      const wifiBtn = $('lanWifiToggleBtn');
      const reqPinBtn = $('lanRequirePinToggleBtn');
      const strictBtn = $('lanStrictToggleBtn');
      const listEl = $('lanUrlsList');
      const expEl = $('lanEnvExplanation');
      if (!state.auth?.user && !window.NexusAndroid?.getLocalWifiServerInfoJson) {
        if (adminBox) adminBox.hidden = true;
        return;
      }
      try {
        let d = null;
        if (window.NexusAndroid?.getLocalWifiServerInfoJson) {
          try {
            const devInfo = JSON.parse(window.NexusAndroid.getLocalWifiServerInfoJson() || '{}');
            if (devInfo.ok) {
              const nativeLanUrls = Array.isArray(devInfo.lanUrls) && devInfo.lanUrls.length > 0
                ? devInfo.lanUrls
                : (devInfo.wifiUrl ? [{ url: devInfo.wifiUrl, interface: 'Wi-Fi do Celular' }] : []);
              d = {
                ok: true,
                hostRole: 'android_device',
                wifiEnabled: Boolean(devInfo.wifiEnabled),
                requirePairing: Boolean(devInfo.requirePairing),
                lanOnlyStrict: true,
                pairingCode: devInfo.pin || '------',
                serverless: false,
                port: devInfo.port || 3000,
                wifiUrl: devInfo.wifiUrl || nativeLanUrls[0]?.url || '',
                loopbackUrl: devInfo.loopbackUrl || `http://127.0.0.1:${devInfo.port || 3000}`,
                lanUrls: nativeLanUrls,
                deviceCpuCores: devInfo.cpuCores,
                storage: devInfo.storage,
              };
            }
          } catch {}
        }
        if (!d) {
          const res = await fetch('/api/system?action=lan_status', { headers: getAuthHeaders(), cache: 'no-store' });
          if (res.status === 401 || res.status === 403) {
            if (adminBox) adminBox.hidden = true;
            return;
          }
          d = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(d.error || 'Erro ao consultar Wi-Fi Local');
        }
        if (adminBox) adminBox.hidden = false;
        if (titleEl) {
          titleEl.textContent = d.hostRole === 'android_device'
            ? `📱 Servidor Wi-Fi do Próprio Celular (${d.deviceCpuCores || 4} núcleos)`
            : (d.hostRole === 'creator'
              ? '🛡 Servidor Seguro no Seu Wi-Fi (Criador)'
              : '🛡 Servidor Seguro no Seu Wi-Fi (Anfitrião Local)');
        }
        if (badge) {
          badge.textContent = d.serverless ? 'Modo Nuvem' : (d.wifiEnabled ? 'Wi-Fi Isolado Ativo' : 'Wi-Fi Pausado');
          badge.className = `badge-chip ${d.wifiEnabled ? 'tone-ok' : 'tone-warn'}`;
        }
        if (pinEl) pinEl.textContent = d.pairingCode || '------';
        if (wifiBtn) {
          wifiBtn.textContent = d.wifiEnabled ? 'Wi-Fi Local: Ativo' : 'Wi-Fi Local: Pausado';
          wifiBtn.disabled = Boolean(d.serverless);
        }
        if (reqPinBtn) {
          reqPinBtn.textContent = d.requirePairing ? 'Exigir PIN: Sim' : 'Exigir PIN: Não';
          reqPinBtn.disabled = Boolean(d.serverless);
        }
        if (strictBtn) {
          const strictOn = d.lanOnlyStrict !== false;
          strictBtn.textContent = strictOn ? 'Isolamento Estrito: Sim' : 'Isolamento Estrito: Não';
          strictBtn.disabled = Boolean(d.serverless);
        }
        if ($('lanRotatePinBtn')) $('lanRotatePinBtn').disabled = Boolean(d.serverless);
        if (expEl) {
          expEl.textContent = d.serverless
            ? 'Este servidor está rodando na nuvem. Para transformar seu Wi-Fi em servidor privado sem vazar dados, inicie "npm start" localmente ou use o servidor automático dentro do APK.'
            : 'Este servidor pertence apenas a este celular e ao seu próprio Wi-Fi. Outras pessoas que criarem conta usam o próprio aparelho e o próprio Wi-Fi delas — sem gastar seu aparelho nem sua rede.';
        }
        if (listEl) {
          const urls = Array.isArray(d.lanUrls) ? d.lanUrls : [];
          if (urls.length === 0) {
            listEl.innerHTML = `<p style="font-size:11.5px;color:#94a3b8;margin:4px 0 0;">${d.serverless ? 'Sem IP Wi-Fi local na nuvem.' : `Conecte-se a uma rede Wi-Fi para liberar o IP http://192.168.x.x:${d.port || 3000} deste aparelho.`}</p>`;
          } else {
            listEl.innerHTML = `<small style="display:block;font-size:10.5px;color:#94a3b8;margin-bottom:6px;">Endereços ativos na sua rede Wi-Fi (toque para usar e conectar):</small>` + urls.map((u, idx) => `
              <div class="lan-url-row">
                <div style="display:flex;flex-direction:column;gap:2px;min-width:0;">
                  <code style="font-size:11.5px;color:#7dd3fc;">${esc(u.url)}</code>
                  <small style="font-size:10px;color:#94a3b8;">${esc(u.interface || (idx === 0 ? 'Wi-Fi Principal' : 'Rede Local'))}</small>
                </div>
                <div style="display:flex;gap:4px;">
                  <button class="primary-btn btn-xs" type="button" data-use-lan-url="${esc(u.url)}" style="min-height:40px;">Usar</button>
                  <button class="secondary-btn btn-xs" type="button" data-copy-lan-url="${esc(u.url)}" style="min-height:40px;">Copiar</button>
                </div>
              </div>
            `).join('');
            listEl.querySelectorAll('[data-use-lan-url]').forEach((b) => {
              b.onclick = () => {
                const chosenUrl = b.dataset.useLanUrl;
                const cleanPin = String(d.pairingCode || '').replace(/\D+/g, '').slice(0, 6);
                if ($('officialServerUrlInput')) $('officialServerUrlInput').value = chosenUrl;
                if ($('officialServerLanPinInput') && cleanPin) $('officialServerLanPinInput').value = cleanPin;
                if (typeof window.NexusConnectToServerNow === 'function') {
                  window.NexusConnectToServerNow(chosenUrl, cleanPin);
                } else {
                  showToast('URL Wi-Fi preenchida! Toque em "Testar & Conectar".');
                }
              };
            });
            listEl.querySelectorAll('[data-copy-lan-url]').forEach((b) => {
              b.onclick = () => {
                navigator.clipboard?.writeText(b.dataset.copyLanUrl)
                  .then(() => showToast(`Link Wi-Fi copiado: ${b.dataset.copyLanUrl}`))
                  .catch(() => showToast(b.dataset.copyLanUrl));
              };
            });
          }
        }
      } catch (err) {
        if (badge) {
          badge.textContent = 'Erro';
          badge.className = 'badge-chip tone-warn';
        }
        if (listEl) listEl.innerHTML = `<p class="tone-warn" style="font-size:11.5px;margin:4px 0 0;">${esc(err.message)}</p>`;
      }
    };

    const syncMediafireHubLink = async () => {
      const mfBtn = $('installModalMediafireBtn');
      if (!mfBtn) return;
      if (!state.auth?.user) {
        mfBtn.hidden = true;
        return;
      }
      try {
        const res = await fetch('/api/system?action=app_links', { headers: getAuthHeaders(), cache: 'no-store' });
        const d = await res.json().catch(() => null);
        if (d?.mediafireApkUrl) {
          mfBtn.href = d.mediafireApkUrl;
          mfBtn.hidden = false;
        } else {
          mfBtn.hidden = true;
        }
      } catch {
        mfBtn.hidden = true;
      }
    };

    const switchInstallTab = (tabName) => {
      const requested = String(tabName || 'wifi');
      const isCreator = Boolean(state.auth?.user?.isCreator);
      const next = (requested === 'ota' && !isCreator) ? 'wifi' : requested;
      activeInstallTab = next;

      document.querySelectorAll('[data-install-tab]').forEach((btn) => {
        const active = btn.dataset.installTab === next;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if ($('installTabPaneInstall')) $('installTabPaneInstall').hidden = next !== 'install';
      if ($('installTabPaneWifi')) $('installTabPaneWifi').hidden = next !== 'wifi';
      if ($('installTabPaneAis')) $('installTabPaneAis').hidden = next !== 'ais';
      if ($('installTabPaneBlender')) $('installTabPaneBlender').hidden = next !== 'blender';
      if ($('installTabPaneOta')) $('installTabPaneOta').hidden = next !== 'ota' || !isCreator;

      if (next === 'wifi') loadLanHostStatus();
      if (next === 'ais') {
        renderPhoneAiBridgeList();
        window.NexusMcpActions?.syncMeta?.();
      }
      if (next === 'blender') renderPhoneBlenderScanList();
      if (next === 'install') syncMediafireHubLink();
      if (next === 'ota' && isCreator) loadOtaPublishedStatus();
    };

    const syncApkStatusNotice = async () => {
      const noticeEl = $('installApkBuildNotice');
      const apkBtn = $('installModalApkBtn');
      try {
        const res = await fetch('/api/system?action=apk_status', { cache: 'no-store', headers: getAuthHeaders() });
        const data = await res.json().catch(() => null);
        cachedApkStatus = data && data.exists ? data : null;
      } catch {
        cachedApkStatus = null;
      }
      if (!noticeEl || !apkBtn) return;
      if (cachedApkStatus && cachedApkStatus.exists) {
        const shortSha = (cachedApkStatus.sha256 || '').slice(0, 12);
        const buildNum = cachedApkStatus.versionCode || 0;
        const stale = Boolean(cachedApkStatus.apkBinaryStale || cachedApkStatus.bundleStale);
        noticeEl.style.color = stale ? '#fcd34d' : '#6ee7b7';
        noticeEl.textContent = stale
          ? `⚠ APK local v${cachedApkStatus.versionName} (Build ${buildNum}) pode estar desatualizado frente ao código web atual (${(cachedApkStatus.webBuildHash || '').slice(0, 8)}). Use a página de download ou gere nova build.`
          : `✅ APK v${cachedApkStatus.versionName} (Build ${buildNum} · ${cachedApkStatus.sizeLabel}) · SHA-256: ${shortSha}… · Sincronizado com o código atual.`;
        apkBtn.textContent = stale
          ? `⬇ Abrir Central de Download (APK v${cachedApkStatus.versionName} desatualizado)`
          : `⬇ Baixar APK Android (v${cachedApkStatus.versionName} Build ${buildNum} · ${cachedApkStatus.sizeLabel})`;
        apkBtn.href = stale ? '/download/nexus' : (cachedApkStatus.downloadUrl || '/download/nexus');
      } else {
        noticeEl.style.color = '#94a3b8';
        noticeEl.textContent = 'Nenhum APK local disponível neste ambiente. Abra a Central de Download ou Releases do repositório privado niyy7/NERVIY-NERO.';
        apkBtn.textContent = '⬇ Abrir Central de Download (NERVIY-NERO)';
        apkBtn.href = cachedApkStatus?.downloadUrl || '/download/nexus';
      }
    };

    const loadOtaPublishedStatus = async () => {
      const box = $('installOtaStatusBox');
      if (!box) return;
      try {
        const res = await fetch('/api/accounts?action=check_ota_update', { cache: 'no-store', headers: getAuthHeaders() });
        const d = await res.json().catch(() => ({}));
        const ota = d?.otaState;
        if (!ota || !ota.active) {
          box.innerHTML = 'Nenhuma atualização OTA empurrada ainda nesta sessão.';
          return;
        }
        const when = ota.timestamp ? new Date(Number(ota.timestamp)).toLocaleString('pt-BR') : 'Agora';
        box.innerHTML = `<strong>Última enviada:</strong> v${esc(ota.buildVersion || '1.0.9')} · Canal: ${esc(ota.channel || 'all')} · ${esc(when)}<br><span style="color:#94a3b8;">${esc(ota.message || '')}</span>`;
      } catch {
        box.textContent = 'Não foi possível consultar o último envio OTA.';
      }
    };

    const getShareableAppUrl = () => {
      const configured = window.NexusRuntime?.getServerUrl?.() || '';
      if (window.NexusRuntimeCore?.getOfficialShareUrl) {
        return window.NexusRuntimeCore.getOfficialShareUrl(configured, window.location.origin, window.location.href);
      }
      return 'https://nexus-nero.com/niy';
    };

    const syncInstallUi = () => {
      if (isIOS && iosSteps) iosSteps.hidden = false;
      if (manualSteps) manualSteps.hidden = Boolean(deferredInstallPrompt) || isIOS;
      const appUrl = getShareableAppUrl();
      if (directOpenLink) {
        directOpenLink.href = appUrl;
        directOpenLink.hidden = !inIframe;
      }
      const serverInput = $('officialServerUrlInput');
      if (serverInput) {
        const curServer = window.NexusRuntime?.getServerUrl?.()
          || window.NexusRuntime?.getDefaultServerUrl?.()
          || '';
        serverInput.value = curServer;
      }
      const pinInput = $('officialServerLanPinInput');
      if (pinInput) {
        const cleanedPin = String(pinInput.value || '').replace(/\D+/g, '').slice(0, 6);
        if (pinInput.value !== cleanedPin) {
          pinInput.value = '';
        }
      }
      if ($('installServerStatus')) {
        $('installServerStatus').textContent = '';
        $('installServerStatus').style.color = '#94a3b8';
      }
      if (modalPwaBtn) {
        if (deferredInstallPrompt) {
          modalPwaBtn.textContent = '⚡ Instalar App no Dispositivo';
        } else if (isIOS) {
          modalPwaBtn.textContent = '🍎 Ver Passos para iPhone / iPad';
        } else {
          modalPwaBtn.textContent = inIframe ? '📋 Copiar Link para Instalar no Chrome' : '⚡ Instalar App no Chrome / Android';
        }
      }
      syncApkStatusNotice();
      if (activeInstallTab === 'wifi') loadLanHostStatus();
      if (activeInstallTab === 'ais') renderPhoneAiBridgeList();
      if (activeInstallTab === 'blender') renderPhoneBlenderScanList();
      if (activeInstallTab === 'install') syncMediafireHubLink();
      if (activeInstallTab === 'ota' && state.auth?.user?.isCreator) loadOtaPublishedStatus();
    };

    const openInstallModal = (initialTab = 'wifi') => {
      switchInstallTab(initialTab);
      syncInstallUi();
      if (modal) modal.hidden = false;
    };
    window.NexusOpenInstallModal = openInstallModal;

    const triggerPwaInstall = async () => {
      if (deferredInstallPrompt) {
        try {
          await deferredInstallPrompt.prompt();
          const choice = await deferredInstallPrompt.userChoice;
          if (choice?.outcome === 'accepted') {
            deferredInstallPrompt = null;
            if (modal) modal.hidden = true;
            syncAppModeVisibility();
            showToast('✅ NEXUS AXIOM instalado na sua tela inicial!');
            return { installed: true };
          }
          return { installed: false };
        } catch {}
      }
      return { installed: false, needsManualGuide: true };
    };
    window.NexusTriggerPwaInstall = triggerPwaInstall;

    const handleInstallTrigger = async () => {
      if (window.NexusRuntime?.isInstalledAppMode?.()) {
        openInstallModal('wifi');
        return;
      }
      await triggerPwaInstall();
    };

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      syncAppModeVisibility();
      syncInstallUi();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      if (modal) modal.hidden = true;
      syncAppModeVisibility();
      showToast('✅ Aplicativo instalado! Wi-Fi Seguro, IAs e Blender liberados no App.');
    });

    document.querySelectorAll('[data-install-tab]').forEach((btn) => {
      btn.onclick = () => switchInstallTab(btn.dataset.installTab);
    });

    if (topBtn) topBtn.onclick = handleInstallTrigger;
    if (sideBtn) {
      sideBtn.onclick = () => {
        closeSidebar();
        openInstallModal('wifi');
      };
    }
    if ($('connectAllPhoneAisBtn')) {
      $('connectAllPhoneAisBtn').onclick = () => {
        window.NexusOpenPermissionSheet?.('all_ais');
      };
    }
    if ($('hubConnectBlenderBtn')) {
      $('hubConnectBlenderBtn').onclick = () => {
        const blenders = window.NexusDeviceBridgeCore?.detectBlenderInstallations(getDetectedNativeAppsSafe()) || [];
        const first = blenders[0];
        window.NexusOpenPermissionSheet?.('blender', {
          packageName: first?.packageName || 'org.blender.blender',
          label: first?.label || 'Blender no Celular',
        });
      };
    }
    if ($('hubRescanBlenderBtn')) {
      $('hubRescanBlenderBtn').onclick = () => {
        renderPhoneBlenderScanList();
        showToast('🔍 Busca por instalações do Blender atualizada!');
      };
    }

    const buildFallbackMcpConfig = (mcpUrl, token) => {
      const cleanUrl = String(mcpUrl || 'https://nexus-nero.com/mcp').trim();
      const authHeader = token ? `Authorization: Bearer ${token}` : 'Authorization: Bearer SEU_TOKEN_MCP';
      return JSON.stringify({
        mcpServers: {
          'nexus-nero': {
            command: 'npx',
            args: ['-y', 'mcp-remote', cleanUrl, '--header', authHeader],
          },
        },
      }, null, 2);
    };

    const fetchMcpClientConfig = async () => {
      try {
        const res = await apiFetch('/api/mcp?action=client_config', { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok) return data;
      } catch {}
      if (window.NexusAndroid?.getLocalMcpInfoJson) {
        try {
          const localInfo = JSON.parse(window.NexusAndroid.getLocalMcpInfoJson() || '{}');
          if (localInfo?.ok) {
            const url = localInfo.wifiMcpUrl || localInfo.loopbackMcpUrl || 'http://127.0.0.1:3000/mcp';
            return {
              ok: true,
              localAndroid: true,
              mcpUrl: url,
              token: localInfo.token || '',
              tokenMasked: localInfo.token ? `${localInfo.token.slice(0, 8)}...` : 'local',
              toolsCount: 3,
              claudeDesktopConfigJson: buildFallbackMcpConfig(url, localInfo.token || ''),
            };
          }
        } catch {}
      }
      return null;
    };

    const syncMcpMetaLine = () => {
      const metaEl = $('claudeMcpMetaLine');
      if (!metaEl) return;
      if (window.NexusAndroid?.getLocalMcpInfoJson) {
        try {
          const info = JSON.parse(window.NexusAndroid.getLocalMcpInfoJson() || '{}');
          if (info?.ok && info.wifiMcpUrl) {
            metaEl.textContent = `APK LAN MCP: ${info.wifiMcpUrl} · Nuvem: /mcp`;
            return;
          }
        } catch {}
      }
      const base = (window.NexusRuntime?.getServerUrl?.() || window.location.origin).replace(/\/+$/, '');
      metaEl.textContent = `Endpoint MCP: ${base}/mcp · JSON-RPC 2.0`;
    };

    const shareContextToClaudeApp = async (promptOverride = '') => {
      const statusEl = $('claudeMcpStatusLine');
      const outputEl = $('claudeMcpOutputBox');
      const core = window.NexusDeviceBridgeCore;
      const cfg = await fetchMcpClientConfig();
      const draft = String(promptOverride || $('messageInput')?.value || '').trim();
      const serverUrl = window.NexusRuntime?.getServerUrl?.() || window.location.origin;
      const mcpUrl = cfg?.mcpUrl || `${serverUrl.replace(/\/+$/, '')}/mcp`;
      const payloadText = core?.formatClaudeContextPayload
        ? core.formatClaudeContextPayload({
            serverUrl,
            mcpUrl,
            activeView: state.activeView || 'chat',
            user: state.auth?.user?.username || 'nexus-user',
            prompt: draft,
          })
        : `[NEXUS-NERO]\nMCP: ${mcpUrl}\n${draft}`;

      if (outputEl) {
        outputEl.textContent = payloadText;
        outputEl.hidden = false;
      }

      if (window.NexusAndroid?.shareTextToPackage) {
        const res = core?.parseBridgeActionResult
          ? core.parseBridgeActionResult(window.NexusAndroid.shareTextToPackage('com.anthropic.claude', 'NEXUS-NERO · Contexto & MCP', payloadText))
          : {};
        if (res.ok) {
          if (statusEl) {
            statusEl.style.color = '#6ee7b7';
            statusEl.textContent = res.targeted
              ? '✅ Contexto enviado diretamente para o app do Claude (com.anthropic.claude)!'
              : '✅ Seletor Android aberto para compartilhar o contexto com o Claude.';
          }
          showToast(res.targeted ? '🟠 Enviado ao app Claude no Android!' : '📤 Escolha o Claude no seletor Android!');
          return true;
        }
      }

      try { await navigator.clipboard?.writeText(payloadText); } catch {}
      const isAndroidUa = /android/i.test(navigator.userAgent || '');
      if (isAndroidUa) {
        launchNativeOrFallback('com.anthropic.claude', 'intent://#Intent;scheme=https;package=com.anthropic.claude;S.browser_fallback_url=https%3A%2F%2Fclaude.ai;end');
      } else {
        launchNativeOrFallback('', 'https://claude.ai');
      }
      if (statusEl) {
        statusEl.style.color = '#6ee7b7';
        statusEl.textContent = '✅ Contexto copiado e Claude aberto! Cole (Ctrl+V / Colar) para continuar.';
      }
      showToast('🟠 Contexto copiado e Claude aberto!');
      return true;
    };

    const testRealMcpConnection = async () => {
      const btn = $('testMcpServerBtn');
      const statusEl = $('claudeMcpStatusLine');
      const outputEl = $('claudeMcpOutputBox');
      if (btn) btn.disabled = true;
      if (statusEl) {
        statusEl.style.color = '#7dd3fc';
        statusEl.textContent = 'Testando handshake JSON-RPC 2.0 (initialize + tools/list)…';
      }
      const t0 = performance.now();
      try {
        const initRes = await apiFetch('/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: { protocolVersion: '2025-03-26', clientInfo: { name: 'nexus-ui', version: '1.0.0' } },
          }),
        });
        const initData = await initRes.json().catch(() => ({}));
        if (!initRes.ok || initData.error) {
          throw new Error(initData?.error?.message || initData?.error || `HTTP ${initRes.status}`);
        }
        const toolsRes = await apiFetch('/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
        });
        const toolsData = await toolsRes.json().catch(() => ({}));
        const tools = toolsData?.result?.tools || [];
        const latencyMs = Math.max(1, Math.round(performance.now() - t0));
        if (statusEl) {
          statusEl.style.color = '#6ee7b7';
          statusEl.textContent = `✅ Servidor MCP ONLINE (${latencyMs} ms) · Protocolo ${initData?.result?.protocolVersion || '2025-03-26'} · ${tools.length} ferramenta(s) ativa(s).`;
        }
        if (outputEl) {
          outputEl.textContent = `Tools MCP (${tools.length}):\n${tools.map((t) => `• ${t.name} — ${t.title || t.description || ''}`).join('\n')}`;
          outputEl.hidden = false;
        }
        showToast(`✅ MCP OK (${tools.length} tools em ${latencyMs} ms)`);
      } catch (err) {
        if (statusEl) {
          statusEl.style.color = '#fca5a5';
          statusEl.textContent = `⚠ Falha no teste MCP: ${err.message}`;
        }
        showToast(`⚠ MCP: ${err.message}`);
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    window.NexusMcpActions = {
      shareContextToClaudeApp,
      fetchMcpClientConfig,
      testRealMcpConnection,
      syncMeta: syncMcpMetaLine,
    };

    if ($('sendContextClaudeAppBtn')) {
      $('sendContextClaudeAppBtn').onclick = () => shareContextToClaudeApp();
    }
    if ($('testMcpServerBtn')) {
      $('testMcpServerBtn').onclick = () => testRealMcpConnection();
    }
    if ($('copyClaudeMcpDesktopBtn')) {
      $('copyClaudeMcpDesktopBtn').onclick = async () => {
        const statusEl = $('claudeMcpStatusLine');
        const outputEl = $('claudeMcpOutputBox');
        const cfg = await fetchMcpClientConfig();
        if (!cfg?.claudeDesktopConfigJson) {
          showToast('Não foi possível obter a configuração MCP.');
          return;
        }
        if (outputEl) {
          outputEl.textContent = cfg.claudeDesktopConfigJson;
          outputEl.hidden = false;
        }
        try { await navigator.clipboard?.writeText(cfg.claudeDesktopConfigJson); } catch {}
        if (statusEl) {
          statusEl.style.color = '#6ee7b7';
          statusEl.textContent = `✅ Configuração do Claude Desktop (PC) copiada! Cole em claude_desktop_config.json (${cfg.toolsCount || 6} tools).`;
        }
        showToast('📋 Config MCP (PC / Desktop) copiada!');
      };
    }
    if ($('copyClaudeMcpRemoteUrlBtn')) {
      $('copyClaudeMcpRemoteUrlBtn').onclick = async () => {
        const statusEl = $('claudeMcpStatusLine');
        const outputEl = $('claudeMcpOutputBox');
        const cfg = await fetchMcpClientConfig();
        if (!cfg?.mcpUrl) {
          showToast('Não foi possível obter o endpoint MCP.');
          return;
        }
        const snippet = `URL MCP: ${cfg.mcpUrl}\nHeader: Authorization: Bearer ${cfg.token || 'SEU_TOKEN_MCP'}`;
        if (outputEl) {
          outputEl.textContent = snippet;
          outputEl.hidden = false;
        }
        try { await navigator.clipboard?.writeText(snippet); } catch {}
        if (statusEl) {
          statusEl.style.color = '#6ee7b7';
          statusEl.textContent = '✅ Endpoint e Bearer Token MCP copiados para Conector Remoto (Claude Web/Mobile).';
        }
        showToast('🔗 URL & Bearer MCP copiados!');
      };
    }

    const runBlenderLocalProbe = async (silent = false) => {
      const statusEl = $('phoneBlenderBridgeStatus');
      const diagEl = $('phoneBlenderPortDiag');
      const btn = $('hubProbeBlenderLocalBtn');
      const core = window.NexusDeviceBridgeCore;
      if (btn && !silent) btn.disabled = true;
      if (statusEl && !silent) {
        statusEl.style.color = '#7dd3fc';
        statusEl.textContent = 'Sondando portas locais 127.0.0.1 (8765, 8766, 9876, 5300)…';
      }
      try {
        let probes = [];
        if (window.NexusAndroid?.probeLocalBlenderPortsJson) {
          probes = JSON.parse(window.NexusAndroid.probeLocalBlenderPortsJson() || '[]');
        } else {
          const ports = core?.BLENDER_LOCAL_PORTS || [8765, 8766, 9876, 5300];
          for (const port of ports) {
            const url = `http://127.0.0.1:${port}`;
            try {
              const r = await fetch(`${url}/health`, { signal: AbortSignal.timeout(900) });
              const d = await r.json().catch(() => ({}));
              probes.push({ port, url, ok: r.ok, statusCode: r.status, bridge: d.bridge, blenderVersion: d.blenderVersion, authorized: Boolean(d.authorized), requiresToken: Boolean(d.requiresToken) });
            } catch (e) {
              probes.push({ port, url, ok: false, statusCode: 0, error: e?.message || 'Offline' });
            }
          }
        }
        if (diagEl) {
          diagEl.innerHTML = probes.map((p) => `
            <span class="blender-port-chip${p.ok ? ' is-ok' : ''}">
              <b>:${esc(String(p.port))}</b> ${p.ok ? (p.blenderVersion ? `OK v${esc(p.blenderVersion)}` : 'ONLINE') : 'fechada'}
            </span>
          `).join('');
        }
        const summary = core?.summarizeBlenderProbeResults
          ? core.summarizeBlenderProbeResults(probes)
          : { online: probes.some((p) => p.ok), statusLabel: 'Sonda concluída.' };
        if (statusEl) {
          statusEl.style.color = summary.online ? '#6ee7b7' : '#fbbf24';
          statusEl.textContent = summary.statusLabel;
        }
        if (!silent || summary.online) {
          showToast(summary.online ? `🎨 Blender Bridge detectado em ${summary.url}!` : 'Blender Bridge local offline — copie o comando rápido ou envie .py/.glb.');
        }
      } finally {
        if (btn && !silent) btn.disabled = false;
      }
    };

    if ($('hubProbeBlenderLocalBtn')) {
      $('hubProbeBlenderLocalBtn').onclick = () => runBlenderLocalProbe(false);
    }

    if ($('hubCopyBlenderQuickStartBtn')) {
      $('hubCopyBlenderQuickStartBtn').onclick = async () => {
        const statusEl = $('phoneBlenderBridgeStatus');
        const quickPy = [
          '# NEXUS AXIOM — Ativação rápida da ponte local no Blender (Scripting → Run Script)',
          'import json, threading, bpy',
          'from http.server import BaseHTTPRequestHandler, HTTPServer',
          'class H(BaseHTTPRequestHandler):',
          '    def do_GET(self):',
          '        if self.path.startswith("/health"):',
          '            self.send_response(200); self.send_header("Content-Type","application/json"); self.send_header("Access-Control-Allow-Origin","*"); self.end_headers()',
          '            self.wfile.write(json.dumps({"ok":True,"bridge":"nexus-quick","blenderVersion":bpy.app.version_string,"authorized":True}).encode())',
          '    def do_OPTIONS(self):',
          '        self.send_response(204); self.send_header("Access-Control-Allow-Origin","*"); self.send_header("Access-Control-Allow-Headers","Content-Type,Authorization"); self.end_headers()',
          '    def log_message(self,*a): pass',
          'threading.Thread(target=lambda: HTTPServer(("127.0.0.1",8765),H).serve_forever(),daemon=True).start()',
          'print("[NEXUS] Ponte local ativa em http://127.0.0.1:8765")',
        ].join('\n');
        try {
          await navigator.clipboard?.writeText(quickPy);
          if (statusEl) {
            statusEl.style.color = '#6ee7b7';
            statusEl.textContent = '✅ Comando rápido copiado! Cole em Scripting → New no Blender e toque em Run Script (▶).';
          }
          showToast('📋 Comando rápido copiado para o Blender!');
        } catch {
          downloadText('nexus_quickstart_bridge.py', quickPy, 'text/x-python;charset=utf-8');
          showToast('📜 nexus_quickstart_bridge.py baixado!');
        }
      };
    }

    // Auto-reprobe local Blender bridge whenever the user switches back from Blender floating/split window.
    const maybeAutoReprobeBlender = () => {
      const pane = $('installTabPaneBlender');
      const modal = $('installModal');
      if (document.hidden || !pane || pane.hidden || (modal && modal.hidden)) return;
      runBlenderLocalProbe(true).catch(() => {});
    };
    window.addEventListener('focus', maybeAutoReprobeBlender);
    document.addEventListener('visibilitychange', maybeAutoReprobeBlender);

    if ($('hubSendBpyToBlenderBtn')) {
      $('hubSendBpyToBlenderBtn').onclick = () => {
        const statusEl = $('phoneBlenderBridgeStatus');
        const promptInput = document.querySelector('#blenderLivePromptInput')?.value?.trim() || $('messageInput')?.value?.trim() || 'espada futurista azul';
        const plan = window.NexusBlenderStudioCore?.buildArvionOperationPlan
          ? window.NexusBlenderStudioCore.buildArvionOperationPlan(promptInput)
          : { bpyScript: '# NEXUS Blender Script\nimport bpy\nbpy.ops.mesh.primitive_cube_add(location=(0, 0, 0))\n' };
        const scriptText = plan.bpyScript || 'import bpy\n';
        const blenders = window.NexusDeviceBridgeCore?.detectBlenderInstallations(getDetectedNativeAppsSafe()) || [];
        const pkg = blenders[0]?.packageName || 'org.blender.blender';

        if (window.NexusAndroid?.shareFileToPackage) {
          const res = window.NexusDeviceBridgeCore?.parseBridgeActionResult
            ? window.NexusDeviceBridgeCore.parseBridgeActionResult(
                window.NexusAndroid.shareFileToPackage(pkg, 'nexus_mobile_scene.py', scriptText, 'text/x-python', false, 'send')
              )
            : {};
          if (res.ok) {
            if (statusEl) {
              statusEl.style.color = '#6ee7b7';
              statusEl.textContent = `✅ Script "nexus_mobile_scene.py" (${res.bytes || scriptText.length} bytes) compartilhado para ${res.targeted ? pkg : 'o seletor Android / Blender'}.`;
            }
            showToast('📜 Script .py enviado ao Blender Mobile!');
            return;
          }
        }
        downloadText('nexus_mobile_scene.py', scriptText, 'text/x-python;charset=utf-8');
        if (statusEl) {
          statusEl.style.color = '#6ee7b7';
          statusEl.textContent = '✅ Script "nexus_mobile_scene.py" baixado! Abra no Blender (Scripting → Open) para executar.';
        }
        showToast('📜 nexus_mobile_scene.py baixado!');
      };
    }

    if ($('hubDownloadBlenderAddonBtn')) {
      $('hubDownloadBlenderAddonBtn').onclick = async () => {
        const statusEl = $('phoneBlenderBridgeStatus');
        const btn = $('hubDownloadBlenderAddonBtn');
        if (btn) btn.disabled = true;
        try {
          const res = await apiFetch('/api/mcp?action=blender_addon', { cache: 'no-store' });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          if (window.NexusAndroid?.shareFileToPackage) {
            const shared = window.NexusDeviceBridgeCore?.parseBridgeActionResult
              ? window.NexusDeviceBridgeCore.parseBridgeActionResult(
                  window.NexusAndroid.shareFileToPackage('', 'nexus_blender_bridge.py', text, 'text/x-python', false, 'send')
                )
              : {};
            if (shared.ok) {
              if (statusEl) {
                statusEl.style.color = '#6ee7b7';
                statusEl.textContent = '✅ Add-on "nexus_blender_bridge.py" pré-pareado pronto para salvar/abrir no Blender Android!';
              }
              showToast('⬇ Add-on pré-pareado enviado!');
              return;
            }
          }
          downloadText('nexus_blender_bridge.py', text, 'text/x-python;charset=utf-8');
          if (statusEl) {
            statusEl.style.color = '#6ee7b7';
            statusEl.textContent = '✅ Add-on "nexus_blender_bridge.py" pré-pareado baixado! Instale no Blender em Preferences → Add-ons.';
          }
          showToast('⬇ nexus_blender_bridge.py baixado!');
        } catch (err) {
          if (statusEl) {
            statusEl.style.color = '#fca5a5';
            statusEl.textContent = `⚠ Falha ao baixar add-on: ${err.message}`;
          }
          showToast(`⚠ ${err.message}`);
        } finally {
          if (btn) btn.disabled = false;
        }
      };
    }

    if ($('creatorOtaTopBtn')) {
      $('creatorOtaTopBtn').onclick = () => openInstallModal('ota');
    }
    if ($('creatorOtaSideBtn')) {
      $('creatorOtaSideBtn').onclick = () => {
        closeSidebar();
        openInstallModal('ota');
      };
    }
    if ($('closeInstallModalBtn')) {
      $('closeInstallModalBtn').onclick = () => { if (modal) modal.hidden = true; };
    }
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.hidden = true;
      });
    }
    if (modalPwaBtn) {
      modalPwaBtn.onclick = async () => {
        const res = await triggerPwaInstall();
        if (res.installed) return;
        if (isIOS && iosSteps) {
          iosSteps.hidden = false;
          showToast('Use Compartilhar (⬆) → Adicionar à Tela de Início no Safari.');
          return;
        }
        if (manualSteps) manualSteps.hidden = false;
        const link = getShareableAppUrl();
        try {
          await navigator.clipboard?.writeText(link);
          showToast('Link copiado! Abra no Chrome fora do Preview e toque em (⋮) → Instalar aplicativo.');
        } catch {
          showToast('Use o botão "Abrir Fora do Preview" abaixo e toque em (⋮) → Instalar aplicativo.');
        }
      };
    }
    if ($('installCopyAppLinkBtn')) {
      $('installCopyAppLinkBtn').onclick = () => {
        const link = getShareableAppUrl();
        navigator.clipboard?.writeText(link)
          .then(() => showToast('Link do App copiado!'))
          .catch(() => showToast(link));
      };
    }
    if ($('installShareAppBtn')) {
      $('installShareAppBtn').onclick = async () => {
        const link = getShareableAppUrl();
        if (window.NexusAndroid?.shareInviteLink) {
          window.NexusAndroid.shareInviteLink(link, 'Instale o NEXUS AXIOM no dispositivo');
          return;
        }
        if (navigator.share) {
          try {
            await navigator.share({ title: 'NEXUS AXIOM', text: 'Instale ou abra o NEXUS AXIOM', url: link });
            return;
          } catch {}
        }
        navigator.clipboard?.writeText(link)
          .then(() => showToast('Link pronto e copiado para enviar ao celular!'))
          .catch(() => showToast(link));
      };
    }
    if ($('installModalApkBtn')) {
      $('installModalApkBtn').onclick = async (e) => {
        e.preventDefault();
        await syncApkStatusNotice();
        if (!cachedApkStatus || !cachedApkStatus.exists || cachedApkStatus.apkBinaryStale || cachedApkStatus.bundleStale) {
          window.location.href = '/download/nexus';
          return;
        }
        triggerApkDownload(cachedApkStatus.downloadUrl || '/download/nexus', 'nerviy-nero-latest.apk');
      };
    }
    syncApkStatusNotice();
    if ($('copyExclusiveDownloadUrlBtn')) {
      $('copyExclusiveDownloadUrlBtn').onclick = () => {
        const core = window.NexusRuntimeCore;
        const host = window.location.hostname;
        const baseOrigin = (core?.isEphemeralPreviewHost?.(host) || core?.isLocalVirtualHost?.(host) || !/^https?:\/\//i.test(window.location.origin))
          ? (core?.OFFICIAL_WEB_ORIGIN || 'https://nexus-nero.com')
          : window.location.origin;
        const url = baseOrigin + '/download/nexus';
        navigator.clipboard?.writeText(url)
          .then(() => showToast('Link exclusivo de download copiado: ' + url))
          .catch(() => showToast(url));
      };
    }

    // Host Wi-Fi LAN controls inside Modal (Creator or Local Host)
    const postLanConfig = async (patch) => {
      try {
        if (window.NexusAndroid?.setLocalWifiServerConfig && window.NexusAndroid?.getLocalWifiServerInfoJson) {
          const cur = JSON.parse(window.NexusAndroid.getLocalWifiServerInfoJson() || '{}');
          const nextWifi = patch.wifiEnabled !== undefined ? Boolean(patch.wifiEnabled) : Boolean(cur.wifiEnabled);
          const nextReqPair = patch.requirePairing !== undefined ? Boolean(patch.requirePairing) : Boolean(cur.requirePairing);
          const nextRotate = Boolean(patch.rotateCode);
          window.NexusAndroid.setLocalWifiServerConfig(nextWifi, nextReqPair, nextRotate);
          await loadLanHostStatus();
          showToast(patch.rotateCode ? '🔄 Novo PIN Wi-Fi gerado!' : 'Configuração Wi-Fi do celular atualizada!');
          return;
        }
        const res = await fetch('/api/system?action=lan_config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify(patch),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.error || 'Erro ao atualizar Wi-Fi Local.');
        await loadLanHostStatus();
        showToast(patch.rotateCode ? '🔄 Novo PIN Wi-Fi gerado!' : 'Configuração Wi-Fi atualizada!');
      } catch (err) {
        showToast(err.message || 'Falha ao atualizar Wi-Fi.');
      }
    };
    if ($('lanCopyPinBtn')) {
      $('lanCopyPinBtn').onclick = () => {
        const pin = $('lanPairingCodeText')?.textContent?.trim() || '';
        if (!pin || pin === '------') return;
        navigator.clipboard?.writeText(pin).then(() => showToast(`PIN ${pin} copiado!`)).catch(() => showToast(pin));
      };
    }
    if ($('lanRotatePinBtn')) $('lanRotatePinBtn').onclick = () => postLanConfig({ rotateCode: true });
    if ($('lanWifiToggleBtn')) {
      $('lanWifiToggleBtn').onclick = () => {
        const currentlyActive = /Ativo/i.test($('lanWifiToggleBtn')?.textContent || '');
        postLanConfig({ wifiEnabled: !currentlyActive });
      };
    }
    if ($('lanRequirePinToggleBtn')) {
      $('lanRequirePinToggleBtn').onclick = () => {
        const currentlyReq = /Sim/i.test($('lanRequirePinToggleBtn')?.textContent || '');
        postLanConfig({ requirePairing: !currentlyReq });
      };
    }
    if ($('lanStrictToggleBtn')) {
      $('lanStrictToggleBtn').onclick = () => {
        const currentlyStrict = /Sim/i.test($('lanStrictToggleBtn')?.textContent || '');
        postLanConfig({ lanOnlyStrict: !currentlyStrict });
      };
    }

    // Creator OTA Push directly from Preview modal
    if ($('installModalTriggerOtaBtn')) {
      $('installModalTriggerOtaBtn').onclick = async () => {
        const btn = $('installModalTriggerOtaBtn');
        const buildVersion = $('installOtaVersionInput')?.value?.trim() || '1.0.9';
        const message = $('installOtaMessageInput')?.value?.trim() || '⚡ Nova atualização do NEXUS AXIOM disponível!';
        const channel = $('installOtaChannelSelect')?.value || 'all';
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Enviando atualização…';
        }
        try {
          const res = await fetch('/api/accounts?action=trigger_ota_update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ buildVersion, message, channel, timestamp: Date.now() }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Falha ao enviar atualização OTA.');
          lastOtaSeen = Number(data.otaState?.timestamp || Date.now());
          try { localStorage.setItem('nexus_last_ota_seen', String(lastOtaSeen)); } catch {}
          await loadOtaPublishedStatus();
          showToast(`🚀 Atualização v${buildVersion} enviada para os aplicativos conectados!`);
        } catch (err) {
          showToast(err.message || 'Erro ao enviar atualização OTA.');
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = '🚀 Enviar Atualização Agora';
          }
        }
      };
    }

    // LAN Pairing Gate Modal (when accessing from another device on Wi-Fi)
    if ($('closeLanPairModalBtn')) {
      $('closeLanPairModalBtn').onclick = () => { if ($('lanPairGateModal')) $('lanPairGateModal').hidden = true; };
    }
    if ($('lanPairForm')) {
      $('lanPairForm').onsubmit = async (e) => {
        e.preventDefault();
        const pin = $('lanPairPinInput')?.value?.trim() || '';
        const errEl = $('lanPairErrorText');
        const btn = $('lanPairSubmitBtn');
        if (errEl) errEl.textContent = '';
        if (btn) btn.disabled = true;
        try {
          const res = await fetch('/api/system?action=lan_pair', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ code: pin }),
          });
          const d = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(d.error || 'PIN incorreto.');
          if (d.pairToken) inMemoryLanPairToken = d.pairToken;
          if ($('lanPairGateModal')) $('lanPairGateModal').hidden = true;
          showToast('🔓 Dispositivo pareado com segurança no Wi-Fi Local!');
          await checkAuth();
          await checkHealth();
          pingServerLive();
        } catch (err) {
          if (errEl) errEl.textContent = err.message || 'Falha ao parear dispositivo.';
        } finally {
          if (btn) btn.disabled = false;
        }
      };
    }

    const getNativeDeviceServerSnapshot = () => {
      try {
        if (window.NexusAndroid?.getLocalWifiServerInfoJson) {
          const parsed = JSON.parse(window.NexusAndroid.getLocalWifiServerInfoJson() || '{}');
          if (parsed && parsed.ok) return parsed;
        }
      } catch {}
      return null;
    };

    const sanitizePinDigits = (rawPin) => String(rawPin || '').replace(/\D+/g, '').slice(0, 6);

    if ($('officialServerLanPinInput')) {
      const pinField = $('officialServerLanPinInput');
      const enforceNumericPinOnly = () => {
        const raw = String(pinField.value || '');
        // If Android password manager injected a saved password (contains letters/symbols), clear completely
        if (/[^0-9]/.test(raw) && raw.length > 6) {
          pinField.value = '';
          return;
        }
        const digits = sanitizePinDigits(raw);
        if (raw !== digits) pinField.value = digits;
      };
      pinField.addEventListener('input', enforceNumericPinOnly);
      pinField.addEventListener('change', enforceNumericPinOnly);
    }

    async function fetchPingWithTimeout(baseUrl, timeoutMs = 4500) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      const started = performance.now();
      try {
        const res = await fetch(`${baseUrl}/api/ping`, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'include',
          signal: ctrl ? ctrl.signal : undefined,
        });
        const data = await res.json().catch(() => ({}));
        const ms = Math.max(1, Math.round(performance.now() - started));
        return { res, data, ms };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    async function probeNexusServer(rawUrl, optionalPin = '') {
      const nativeInfo = getNativeDeviceServerSnapshot();
      let clean = String(rawUrl || '').trim().replace(/\/+$/, '');
      if (!clean && nativeInfo?.loopbackUrl) {
        clean = nativeInfo.loopbackUrl;
      }
      if (!/^https?:\/\//i.test(clean)) {
        return { ok: false, error: 'Informe uma URL válida começando com https:// ou http://' };
      }
      try {
        const parsed = new URL(clean);
        if (window.NexusRuntimeCore?.isLocalVirtualHost?.(parsed.hostname)) {
          return {
            ok: false,
            error: `"${parsed.hostname}" é a origem local interna do APK. Use "Conectar no Servidor Deste Celular (1 Toque)" ou o IP do Wi-Fi Local.`,
          };
        }
        if (window.NexusRuntimeCore?.isEphemeralPreviewHost?.(parsed.hostname)) {
          return {
            ok: false,
            error: 'Endereços do Preview (*.run.app) são temporários. Use o servidor do seu celular ou Wi-Fi Local.',
          };
        }
        if (window.NexusRuntimeCore?.isUnreachablePlaceholderHost?.(parsed.hostname)) {
          return {
            ok: false,
            error: `O domínio "${parsed.hostname}" é apenas ilustrativo e não existe online.`,
          };
        }
      } catch {
        return { ok: false, error: 'Endereço de servidor inválido.' };
      }

      const cleanPin = sanitizePinDigits(optionalPin);
      const ownsTargetUrl = Boolean(nativeInfo) && (
        clean === nativeInfo.loopbackUrl
        || clean === nativeInfo.wifiUrl
        || (Array.isArray(nativeInfo.lanUrls) && nativeInfo.lanUrls.some((item) => item?.url === clean))
      );

      let targetForSave = clean;
      try {
        let pingAttempt;
        try {
          pingAttempt = await fetchPingWithTimeout(clean, ownsTargetUrl ? 2200 : 5000);
        } catch (primaryErr) {
          // If router blocks Wi-Fi client hairpin to the phone's own IP, use local device loopback transparently
          if (ownsTargetUrl && nativeInfo?.loopbackUrl && clean !== nativeInfo.loopbackUrl) {
            targetForSave = nativeInfo.loopbackUrl;
            pingAttempt = await fetchPingWithTimeout(nativeInfo.loopbackUrl, 2500);
          } else {
            throw primaryErr;
          }
        }
        const { res, data, ms } = pingAttempt;
        if (!res.ok) {
          return { ok: false, error: data.error || `Servidor respondeu HTTP ${res.status}.` };
        }
        const needsPairing = Boolean(data?.lanMode?.pairingRequired) || (Boolean(cleanPin) && !targetForSave.includes('127.0.0.1'));
        if (needsPairing && !ownsTargetUrl) {
          if (cleanPin.length !== 6) {
            return { ok: false, needsPin: true, error: 'Digite o PIN numérico de 6 dígitos exibido no servidor Wi-Fi.' };
          }
          const pairRes = await fetch(`${targetForSave}/api/system?action=lan_pair`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: cleanPin }),
          });
          const pairData = await pairRes.json().catch(() => ({}));
          if (!pairRes.ok) {
            return { ok: false, error: pairData.error || 'PIN numérico Wi-Fi inválido.' };
          }
          if (pairData.pairToken) {
            inMemoryLanPairToken = pairData.pairToken;
          }
        }
        return {
          ok: true,
          normalized: targetForSave,
          displayUrl: clean,
          ownsTargetUrl,
          wifiIp: nativeInfo?.wifiIp || '',
          ms,
        };
      } catch (err) {
        if (ownsTargetUrl && window.NexusLocalDeviceEngine?.handleOfflineLocalApi) {
          return {
            ok: true,
            normalized: nativeInfo.loopbackUrl || 'http://127.0.0.1:3000',
            displayUrl: clean,
            ownsTargetUrl: true,
            wifiIp: nativeInfo.wifiIp || '',
            ms: 1,
          };
        }
        const msg = err?.name === 'AbortError'
          ? 'Tempo esgotado (5s) ao tentar alcançar esse servidor (confira se o IP e o Wi-Fi estão corretos).'
          : 'Não foi possível conectar nesse endereço (verifique se está no mesmo Wi-Fi ou use o botão de 1 Toque acima).';
        return { ok: false, error: msg };
      }
    }

    const executeServerConnect = async (rawUrl, rawPin = '') => {
      const statusEl = $('installServerStatus');
      const btn = $('installModalSaveUrlBtn');
      const selfBtn = $('installModalSelfConnectBtn');
      if (btn) btn.disabled = true;
      if (selfBtn) selfBtn.disabled = true;
      if (statusEl) {
        statusEl.style.color = '#7dd3fc';
        statusEl.textContent = 'Conectando ao servidor…';
      }
      const probe = await probeNexusServer(rawUrl, rawPin);
      if (btn) btn.disabled = false;
      if (selfBtn) selfBtn.disabled = false;
      if (!probe.ok) {
        if (statusEl) {
          statusEl.style.color = '#fda4af';
          statusEl.textContent = probe.error;
        }
        showToast(probe.error);
        return false;
      }
      const saved = window.NexusRuntime?.setServerUrl?.(probe.normalized) || probe.normalized;
      if ($('officialServerUrlInput')) $('officialServerUrlInput').value = saved;
      const wifiSuffix = probe.ownsTargetUrl && probe.wifiIp && probe.wifiIp !== '127.0.0.1'
        ? ` · Wi-Fi real: http://${probe.wifiIp}:${getNativeDeviceServerSnapshot()?.port || 3000}`
        : '';
      if (statusEl) {
        statusEl.style.color = '#6ee7b7';
        statusEl.textContent = `✅ Conectado com segurança neste aparelho (${probe.ms} ms)${wifiSuffix}`;
      }
      showToast(`✅ Conectado em ${probe.ms} ms!`);
      checkAuth().then(checkHealth).then(pingServerLive);
      return true;
    };
    window.NexusConnectToServerNow = executeServerConnect;

    if ($('installModalSelfConnectBtn')) {
      $('installModalSelfConnectBtn').onclick = async () => {
        const nativeInfo = getNativeDeviceServerSnapshot();
        const pinField = $('officialServerLanPinInput');
        if (nativeInfo?.pin && pinField) {
          pinField.value = sanitizePinDigits(nativeInfo.pin);
        }
        const target = nativeInfo?.loopbackUrl || window.NexusRuntime?.getDefaultServerUrl?.() || window.location.origin;
        await executeServerConnect(target, nativeInfo?.pin || '');
      };
    }

    if ($('installModalSaveUrlBtn')) {
      $('installModalSaveUrlBtn').onclick = async () => {
        const raw = $('officialServerUrlInput')?.value?.trim() || '';
        const pinInput = $('officialServerLanPinInput');
        const pinRaw = pinInput ? String(pinInput.value || '') : '';
        // Reject password autofill garbage in PIN input immediately
        if (pinInput && /[^0-9]/.test(pinRaw)) {
          pinInput.value = '';
        }
        const pin = sanitizePinDigits(pinInput?.value || '');
        await executeServerConnect(raw, pin);
      };
    }
    if ($('installModalResetUrlBtn')) {
      $('installModalResetUrlBtn').onclick = () => {
        const def = window.NexusRuntime?.resetServerUrl?.() || '';
        if ($('officialServerUrlInput')) $('officialServerUrlInput').value = def;
        if ($('installServerStatus')) {
          $('installServerStatus').style.color = '#7dd3fc';
          $('installServerStatus').textContent = def
            ? `Restaurado para: ${def}`
            : 'Nenhum servidor padrão fixado. Informe sua URL da Vercel ou Wi-Fi Local.';
        }
        showToast(def ? 'URL do servidor restaurada.' : 'Informe a URL do seu servidor.');
        checkAuth().then(checkHealth).then(pingServerLive);
      };
    }
    if ($('installModalCopyUrlBtn')) {
      $('installModalCopyUrlBtn').onclick = () => {
        const url = $('officialServerUrlInput')?.value?.trim()
          || window.NexusRuntime?.getServerUrl?.()
          || window.location.origin;
        navigator.clipboard?.writeText(url).then(() => {
          showToast('URL do servidor copiada!');
        }).catch(() => {
          showToast(url);
        });
      };
    }
  }

  function dismissOtaModal() {
    lastOtaSeen = Date.now();
    try { localStorage.setItem('nexus_last_ota_seen', String(lastOtaSeen)); } catch {}
    if ($('otaUpdateModal')) $('otaUpdateModal').hidden = true;
  }

  function initOtaListeners() {
    initPwaInstall();
    if ($('otaDismissBtn')) $('otaDismissBtn').onclick = dismissOtaModal;
    if ($('otaContinueBtn')) $('otaContinueBtn').onclick = dismissOtaModal;
    if ($('otaUpdateModal')) {
      $('otaUpdateModal').addEventListener('click', (e) => {
        if (e.target === $('otaUpdateModal')) dismissOtaModal();
      });
    }
    if ($('otaDownloadBtn')) {
      $('otaDownloadBtn').onclick = async () => {
        let dlUrl = '/download/nexus';
        try {
          const r = await fetch('/api/system?action=apk_status', { cache: 'no-store' });
          const d = await r.json().catch(() => null);
          if (d?.exists && !d.apkBinaryStale && !d.bundleStale && d.downloadUrl) {
            dlUrl = d.downloadUrl;
          }
        } catch {}
        if (dlUrl === '/download/nexus') {
          window.location.href = '/download/nexus';
        } else {
          triggerApkDownload(dlUrl, 'nerviy-nero-latest.apk');
        }
        dismissOtaModal();
      };
    }
    if ($('otaReloadBtn')) {
      $('otaReloadBtn').onclick = async () => {
        dismissOtaModal();
        if (window.NexusAndroid && typeof window.NexusAndroid.retryConnection === 'function') {
          window.NexusAndroid.retryConnection();
          return;
        }
        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
          if (navigator.serviceWorker?.getRegistrations) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.update()));
          }
        } catch {}
        window.location.reload();
      };
    }
    window.addEventListener('focus', () => checkOtaUpdates());
  }

  function startLiveLatencyLoop(intervalOverrideMs) {
    const fallbackMs = 1000;
    const nextMs = Math.max(1000, Number(intervalOverrideMs || fallbackMs));
    if (livePingTimer && livePingIntervalMs === nextMs) return;
    if (livePingTimer) clearInterval(livePingTimer);
    livePingIntervalMs = nextMs;
    livePingTimer = setInterval(() => {
      const authOpen = Boolean($('authGate') && !$('authGate').hidden);
      const onbOpen = Boolean($('onboardingGate') && !$('onboardingGate').hidden);
      if (document.visibilityState === 'visible' && !authOpen && !onbOpen) {
        pingServerLive();
        otaCheckCounter++;
        if (otaCheckCounter % 15 === 0) {
          checkOtaUpdates();
        }
      }
    }, nextMs);
  }

  async function checkHealth() {
    const t0 = performance.now();
    const token = stateObserver?.beginRequest({ source: 'health', kind: 'busy' });
    try {
      const r = await apiFetch('/api/chat', { headers: { Accept: 'application/json' } });
      const data = await r.json();
      const measured = Math.max(1, Math.round(performance.now() - t0));
      state.lastHealthLatencyMs = measured;
      updateLatencyBadge(measured);
      state.health = data;
      if (Array.isArray(data.modelMatrix) && data.modelMatrix.length) {
        state.modelMatrix = data.modelMatrix;
        window.NexusFeatureScheduler?.registerExtraAis?.(data.modelMatrix);
      }
      if (Array.isArray(data.effortTiers) && data.effortTiers.length) {
        state.effortTiers = data.effortTiers;
      }
      if (typeof window.__nexusRefreshChatMatrix === 'function') {
        const autoTarget = !state.userPickedChatModel && data.configured && data.model ? data.model : '';
        window.__nexusRefreshChatMatrix(autoTarget || undefined);
      }
      const online = r.ok && data.ok && data.configured;

      if ($('aiStatus')) {
        const provLabel = data.providers?.active
          ? (data.providers.active === 'infinall' ? 'Infinall IA' : data.providers.active.toUpperCase())
          : 'Motor Local';
        $('aiStatus').textContent = online
          ? `IA Online (${provLabel})`
          : (data.ok ? 'Motor Neural Integrado' : 'Serviço indisponível');
        $('aiStatus').classList.toggle('online', online);
      }
      if ($('globalLed')) $('globalLed').classList.toggle('online', online);
      if ($('appStatus')) {
        const activeLabel = data.providers?.active === 'infinall'
          ? 'Infinall IA'
          : (data.providers?.active ? data.providers.active.toUpperCase() : 'NEXUS Neural Free');
        $('appStatus').textContent = online
          ? `Provedor ativo: ${activeLabel} · Modelo: ${data.model || 'nexus-neural-free'}.`
          : 'Motor Neural Free ativo · Conecte Infinall IA ou IAs no Cofre (Configurações).';
      }

      if ($('webSearchWrap')) {
        $('webSearchWrap').hidden = isGuestSession() || !data.webSearchAvailable;
      }
    } catch {
      state.lastHealthLatencyMs = 0;
      updateLatencyBadge(0);
      state.health = { ok: false, configured: false };
      if ($('aiStatus')) {
        $('aiStatus').textContent = 'API inacessível';
        $('aiStatus').classList.remove('online');
      }
      if ($('globalLed')) $('globalLed').classList.remove('online');
    } finally {
      if (token) stateObserver.endRequest(token, { latencyMs: state.lastHealthLatencyMs || 0 });
    }
    syncGlobeTelemetry();
    renderRightTelemetry();
  }

  async function runFullVerification() {
    const token = stateObserver?.beginRequest({ source: 'diagnostics', kind: 'busy' });
    state.checksRun += 1;
    try {
      await checkHealth();
      const r = await apiFetch('/api/system');
      if (r.ok) {
        state.lastDiagnostics = await r.json();
        logActivity('System Manager', `Verificação concluída (${state.lastDiagnostics.integrity?.totalChecked || 0} arquivos).`);
      } else {
        logError('API', 'System Manager', `Diagnóstico retornou HTTP ${r.status}.`, 'Verifique autenticação se NEXUS_ACCESS_CODE estiver ativo.');
      }
    } catch (err) {
      logError('API', 'System Manager', err.message, 'Verifique se o servidor Node.js está rodando na porta 3000.');
    } finally {
      if (token) stateObserver.endRequest(token);
    }
    saveState();
    renderNexusScore();
  }

  // Navigation across all modular views
  const VIEW_TITLES = {
    central: 'CENTRAL PRINCIPAL',
    chat: 'CHAT MULTIAGENTE',
    'mine-pc': 'MINE PC · COCKPIT IMERSIVO',
    profile: 'MEU PERFIL',
    leaderboard: 'CLASSIFICAÇÃO · VEYRA',
    integrations: 'INTEGRAÇÕES',
    infinall: 'INFINALL IA STUDIO',
    'blender-studio': 'BLENDER STUDIO · NEXUS 3D',
    releases: 'LANÇAMENTOS & CRONOGRAMA',
    'earth-live': 'TERRA AO VIVO · MAHORAGA',
    solar: 'SISTEMA SOLAR 3D',
    maps: 'GOOGLE MAPS PLATFORM',
    neural: 'REDE NEURAL & MATRIZ',
    memory: 'MEMÓRIA PERSISTENTE',
    olho: 'VISÃO · OLHO',
    screen: 'VISÃO DE TELA',
    projects: 'PROJETOS & DIGITAL TWIN',
    missions: 'MISSÕES INTELIGENTES',
    references: 'BIBLIOTECA DE REFERÊNCIAS',
    skills: 'SKILLS (18+5)',
    system: 'NEXUS SYSTEM MANAGER',
    arvion: 'ARVION · ENGENHARIA',
    music: 'MÚSICA · SOUNDCLOUD',
    flock: 'FLOCK · ESPAÇO & LOJA',
    klyra: 'KLYRATALK · PERSONAGENS IA',
    settings: 'CONFIGURAÇÕES',
    about: 'SOBRE O NERVIY-NERO',
  };

  const IMMERSIVE_VIEWS = new Set([
    'klyra', 'flock', 'blender-studio', 'arvion', 'music', 'skills', 'system',
    'earth-live', 'solar', 'maps', 'infinall', 'mine-pc', 'projects', 'missions',
    'neural', 'references', 'olho', 'screen', 'integrations', 'releases',
    'leaderboard', 'memory',
  ]);
  const SELF_EXIT_VIEWS = new Set(['klyra', 'flock']);
  const MODULE_SETTINGS_MAP = {
    chat: { title: 'Configurações do Chat & Voz', eyebrow: 'CHAT · VOZ & PROVEDORES IA', panels: ['voice', 'ai'] },
    infinall: { title: 'Configurações do Infinall & IAs', eyebrow: 'INFINALL · COFRE & MODELOS', panels: ['ai'] },
    arvion: { title: 'Configurações de IAs (Arvion)', eyebrow: 'ARVION · PROVEDORES & COTAS', panels: ['ai'] },
    integrations: { title: 'Configurações de IAs & Integrações', eyebrow: 'INTEGRAÇÕES · ROTEADOR', panels: ['ai'] },
    system: { title: 'Gráficos 8K, FPS & Cache 28 GB', eyebrow: 'SYSTEM MANAGER · DESEMPENHO', panels: ['graphics'] },
    'blender-studio': { title: 'Gráficos 8K & Renderização 3D', eyebrow: 'BLENDER STUDIO · GRÁFICOS', panels: ['graphics'] },
    'earth-live': { title: 'Gráficos 8K & Atmosfera 3D', eyebrow: 'EARTH LIVE · QUALIDADE VISUAL', panels: ['graphics'] },
    solar: { title: 'Gráficos 8K & Simulação Orbital', eyebrow: 'SISTEMA SOLAR · GRÁFICOS', panels: ['graphics'] },
    maps: { title: 'Gráficos & Fluidez de Mapas', eyebrow: 'MAPAS · QUALIDADE VISUAL', panels: ['graphics'] },
    releases: { title: 'Cronogramas & Regras do App', eyebrow: 'RELEASES · ADMINISTRAÇÃO', panels: ['rules'] },
  };
  let activeReparentedPanels = [];

  function closeModuleSettingsModal() {
    const modal = $('moduleSettingsModal');
    const body = $('moduleSettingsModalBody');
    if (body && activeReparentedPanels.length) {
      activeReparentedPanels.forEach(({ el, parent, nextSibling }) => {
        el.hidden = true;
        if (parent) {
          if (nextSibling && nextSibling.parentNode === parent) parent.insertBefore(el, nextSibling);
          else parent.appendChild(el);
        }
      });
      activeReparentedPanels = [];
    }
    if (modal) modal.hidden = true;
  }

  function openModuleSettingsModal(viewId) {
    const spec = MODULE_SETTINGS_MAP[viewId];
    const modal = $('moduleSettingsModal');
    const body = $('moduleSettingsModalBody');
    if (!spec || !modal || !body) return;
    closeModuleSettingsModal();
    if ($('moduleSettingsModalTitle')) $('moduleSettingsModalTitle').textContent = spec.title;
    if ($('moduleSettingsModalEyebrow')) $('moduleSettingsModalEyebrow').textContent = spec.eyebrow;
    if (spec.panels.includes('ai') || spec.panels.includes('rules')) {
      mountSettingsPanels();
      checkHealth();
    }
    if (spec.panels.includes('voice') && typeof window.__nexusRefreshVoiceStatus === 'function') {
      window.__nexusRefreshVoiceStatus();
    }
    spec.panels.forEach((key) => {
      const el = document.querySelector(`[data-module-settings-panel="${key}"]`);
      if (!el) return;
      activeReparentedPanels.push({ el, parent: el.parentNode, nextSibling: el.nextSibling });
      el.hidden = false;
      body.appendChild(el);
    });
    modal.hidden = false;
  }
  window.NexusOpenModuleSettings = openModuleSettingsModal;

  function setInterfaceMode(mode, opts = {}) {
    const nextMode = mode === 'flock' ? 'flock' : 'nexus';
    state.interfaceMode = nextMode;
    document.body.dataset.interfaceMode = nextMode;
    document.querySelectorAll('.iface-btn[data-interface-mode]').forEach((btn) => {
      const active = btn.dataset.interfaceMode === nextMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (!opts.skipNav) {
      if (nextMode === 'flock') {
        navigate('flock', { recordHistory: false });
      } else if (state.activeView === 'flock') {
        navigate('central', { recordHistory: false });
      }
    }
    if (!opts.skipSave) {
      saveState();
      syncPreferencesToServer();
    }
  }

  function navigateBack() {
    while (state.viewHistory.length > 0) {
      const prev = state.viewHistory.pop();
      if (prev && prev !== state.activeView && VIEW_TITLES[prev]) {
        navigate(prev, { recordHistory: false });
        return;
      }
    }
    if (state.activeView !== 'central') {
      navigate('central', { recordHistory: false });
    }
  }

  function navigate(viewId, opts = {}) {
    if (viewId === 'beta-admin') {
      openBetaAdmin();
      return;
    }
    if (viewId === 'vyntara') viewId = 'flock';
    if (!VIEW_TITLES[viewId]) viewId = 'central';
    const blockedMsg = getBlockedReasonForView(viewId);
    if (blockedMsg) {
      showToast(blockedMsg);
      closeSidebar();
      viewId = 'central';
    }
    if (state.disabledModules.includes(viewId) && !['central', 'chat', 'mine-pc', 'profile', 'leaderboard', 'system', 'settings', 'about'].includes(viewId)) {
      showToast(`O módulo "${VIEW_TITLES[viewId]}" está desativado no System Manager.`);
      return;
    }
    try { window.NexusAndroid?.triggerHaptic?.('light'); } catch {}

    if (opts.recordHistory !== false && state.activeView && state.activeView !== viewId) {
      state.viewHistory.push(state.activeView);
      if (state.viewHistory.length > 15) state.viewHistory.shift();
    }

    if (viewId !== 'skills' && window.NexusSkills?.stopAudioReactor) {
      window.NexusSkills.stopAudioReactor();
    }
    if (viewId !== 'solar' && window.NexusSolarSystem?.stop) {
      window.NexusSolarSystem.stop();
    }
    if (viewId !== 'blender-studio' && window.NexusBlenderStudio?.unmount) {
      window.NexusBlenderStudio.unmount();
    }
    if (viewId !== 'mine-pc' && window.NexusMinePc?.isOpen?.()) {
      window.NexusMinePc.exitOverlay();
    }
    if (viewId !== 'chat') {
      stopChatAtmosphere();
    }

    state.activeView = viewId;
    if (viewId !== 'flock' && state.interfaceMode === 'flock') {
      state.interfaceMode = 'nexus';
      document.body.dataset.interfaceMode = 'nexus';
      document.querySelectorAll('.iface-btn[data-interface-mode]').forEach((btn) => {
        const active = btn.dataset.interfaceMode === 'nexus';
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    } else if (viewId === 'flock' && state.interfaceMode !== 'flock') {
      state.interfaceMode = 'flock';
      document.body.dataset.interfaceMode = 'flock';
      document.querySelectorAll('.iface-btn[data-interface-mode]').forEach((btn) => {
        const active = btn.dataset.interfaceMode === 'flock';
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }

    document.querySelectorAll('.view-pane').forEach((p) => {
      p.hidden = p.id !== `view-${viewId}`;
      p.classList.toggle('active', !p.hidden);
    });
    document.body.dataset.activeView = viewId;
    const isImmersive = IMMERSIVE_VIEWS.has(viewId);
    document.body.dataset.immersiveModule = isImmersive ? '1' : '0';
    document.body.classList.toggle('nerviy-chat-focus', viewId === 'chat');
    if (viewId !== 'chat') closeChatMemoriesDrawer();
    closeModuleSettingsModal();
    const exitBtn = $('nexusImmersiveExitBtn');
    if (exitBtn) exitBtn.hidden = !(isImmersive && !SELF_EXIT_VIEWS.has(viewId));
    const modCfgBtn = $('nexusModuleSettingsFab');
    if (modCfgBtn) modCfgBtn.hidden = !MODULE_SETTINGS_MAP[viewId];
    document.querySelectorAll('.nav-item').forEach((n) => {
      n.classList.toggle('active', n.dataset.nav === viewId);
    });
    if ($('topViewTitle')) $('topViewTitle').textContent = VIEW_TITLES[viewId];
    closeSidebar();

    const guestLocked = isGuestSession() && GUEST_RESTRICTED_VIEWS.has(viewId);
    const targetPane = $(`view-${viewId}`);
    syncViewGuestLock(targetPane, viewId, guestLocked);
    if (guestLocked) {
      if (globe) globe.resize();
      return;
    }
    const schedLocked = syncViewScheduleLock(targetPane, viewId);
    if (schedLocked) {
      if (globe) globe.pauseLoop();
      return;
    }

    if (globe) {
      if (viewId === 'central') globe.resumeLoop();
      else globe.pauseLoop();
    }

    if (viewId === 'central') renderCentral();
    else if (viewId === 'chat') {
      renderChat();
      startChatAtmosphere();
    } else if (viewId === 'mine-pc' && window.NexusMinePc) {
      window.NexusMinePc.mount($('view-mine-pc'), createBridgeApi());
    } else if (viewId === 'profile' && window.NexusAccountsUi) {
      window.NexusAccountsUi.mountProfileView($('view-profile'), getAccountUiContext());
    } else if (viewId === 'leaderboard' && window.NexusAccountsUi) {
      window.NexusAccountsUi.mountLeaderboardView($('view-leaderboard'), getAccountUiContext());
    } else if (viewId === 'integrations') renderIntegrationsView();
    else if (viewId === 'infinall' && window.NexusInfinallStudio) {
      window.NexusInfinallStudio.mount($('view-infinall'), {
        user: state.auth?.user || null,
        apiFetch,
        showToast,
        onBridgeUpdated: () => checkHealth(),
        onUseModelInChat: (modelId) => {
          checkHealth().then(() => {
            navigate('chat');
            if (modelId && typeof window.__nexusRefreshChatMatrix === 'function') {
              window.__nexusRefreshChatMatrix(modelId);
            }
          });
        },
      });
    }
    else if (viewId === 'blender-studio' && window.NexusBlenderStudio) window.NexusBlenderStudio.mount($('view-blender-studio'), createBridgeApi(), state.auth.user);
    else if (viewId === 'earth-live' && window.NexusMahoraga) window.NexusMahoraga.mount($('view-earth-live'), createBridgeApi());
    else if (viewId === 'solar' && window.NexusSolarSystem) window.NexusSolarSystem.mount($('view-solar'), createBridgeApi());
    else if (viewId === 'maps' && window.NexusMapsView) window.NexusMapsView.mount($('view-maps'), createBridgeApi());
    else if (viewId === 'neural' && window.NexusExtras) window.NexusExtras.mountNeuralCore($('view-neural'), createBridgeApi());
    else if (viewId === 'references' && window.NexusExtras) window.NexusExtras.mountReferenceLibrary($('view-references'), createBridgeApi());
    else if (viewId === 'memory') renderMemoryView();
    else if (viewId === 'olho') renderOlhoView();
    else if (viewId === 'screen') renderScreenView();
    else if (viewId === 'projects') renderProjectsView();
    else if (viewId === 'missions') renderMissionsView();
    else if (viewId === 'skills') window.NexusSkills.mount($('view-skills'), createBridgeApi());
    else if (viewId === 'system') window.NexusSystemManager.mount($('view-system'), createBridgeApi());
    else if (viewId === 'arvion' && window.NexusArvionPanel) window.NexusArvionPanel.mount($('view-arvion'), createBridgeApi(), state.auth.user);
    else if (viewId === 'music' && window.NexusMusicHub) window.NexusMusicHub.mount($('view-music'), createBridgeApi());
    else if (viewId === 'flock' && window.NexusFlockUi) {
      window.NexusFlockUi.mount($('view-flock'), {
        ...getAccountUiContext(),
        exitFlock: () => setInterfaceMode('nexus'),
      });
    } else if (viewId === 'klyra' && window.NexusKlyraTalk) {
      window.NexusKlyraTalk.mount($('view-klyra'), {
        ...getAccountUiContext(),
        showToast,
        exitKlyra: () => navigate('central'),
      });
    } else if (viewId === 'settings') {
      mountSettingsPanels();
      checkHealth();
      if (typeof window.__nexusRefreshVoiceStatus === 'function') {
        window.__nexusRefreshVoiceStatus();
      }
    }

    if (globe) {
      globe.resize();
      if (viewId === 'central' && $('authGate')?.hidden !== false && $('onboardingGate')?.hidden !== false) {
        globe.resumeLoop();
      } else {
        globe.pauseLoop();
      }
    }
  }
  window.NexusNavigate = navigate;
  window.NexusShowToast = showToast;

  function closeSidebar() {
    if ($('sidebar')) $('sidebar').classList.remove('open');
    if ($('scrim')) $('scrim').classList.remove('show');
    if ($('mobileMenuBtn')) $('mobileMenuBtn').setAttribute('aria-expanded', 'false');
    document.body.classList.remove('sidebar-open');
  }

  function openSidebar() {
    if ($('sidebar')) $('sidebar').classList.add('open');
    if ($('scrim')) $('scrim').classList.add('show');
    if ($('mobileMenuBtn')) $('mobileMenuBtn').setAttribute('aria-expanded', 'true');
    document.body.classList.add('sidebar-open');
  }

  function renderIntegrationsView() {
    const box = $('integrationsList');
    if (!box) return;
    const h = state.health || {};
    const activeProv = h.providers?.active;
    const isCreator = Boolean(state.auth?.user?.isCreator);
    const items = [
      {
        ico: '❖',
        title: 'Blender Studio · NEXUS 3D',
        status: 'Etapa 1 · Three.js + Live Build',
        tone: 'tone-cyan',
        desc: 'Visualizador PBR, Live Build passo a passo com Arvion, Performance View e Bridge para Blender 5.3.0 Alpha.',
        actionLabel: 'Abrir Blender Studio',
        nav: 'blender-studio',
      },
      {
        ico: '∞',
        title: 'Infinall IA Studio (app.infinall.ai)',
        status: h.providers?.infinall ? 'Ponte Conectada' : 'Site Integrado',
        tone: h.providers?.infinall ? 'tone-ok' : 'tone-cyan',
        desc: 'Workspace app.infinall.ai + roteamento direto dos agentes Brand Brain, Campaign Generator, Image/Video Studio e MCP no NEXUS.',
        actionLabel: 'Abrir Infinall IA',
        nav: 'infinall',
      },
      {
        ico: '✦',
        title: 'Cofre de IAs (OpenRouter / Infinall / Groq)',
        status: h.configured ? `Ativo (${activeProv === 'infinall' ? 'Infinall IA' : (activeProv ? activeProv.toUpperCase() : 'Multi-Provedor')})` : 'Motor Neural Livre',
        tone: h.configured ? 'tone-ok' : 'tone-cyan',
        desc: 'Provedores globais independentes e IAs Próprias sem depender de conta Google ou Gemini.',
        actionLabel: h.configured ? 'Abrir Chat' : 'Configurar IAs',
        nav: h.configured ? 'chat' : 'settings',
      },
      {
        ico: '⌖',
        title: 'Google Maps Platform',
        status: h.mapsConfigured === true ? 'Ativo' : (h.mapsConfigured === false ? 'Pendente de Chave' : 'Disponível'),
        tone: h.mapsConfigured === false ? 'tone-warn' : 'tone-ok',
        desc: 'Vector Map, Places Search/Autocomplete e geolocalização autorizada.',
        actionLabel: 'Abrir Maps',
        nav: 'maps',
      },
      {
        ico: '◉',
        title: 'NASA GIBS & MAHORAGA Ping',
        status: state.serverPingMs ? `Online (${state.serverPingMs} ms)` : 'Indisponível',
        tone: state.serverPingMs ? 'tone-ok' : 'tone-warn',
        desc: 'Imagens orbitais diárias NASA GIBS e medição HTTP RTT em tempo real.',
        actionLabel: 'Abrir Terra ao Vivo',
        nav: 'earth-live',
      },
      {
        ico: '☼',
        title: 'NASA / JPL Horizons & J2000',
        status: 'Disponível',
        tone: 'tone-ok',
        desc: 'Efemérides planetárias em tempo real e consulta oficial ao JPL Horizons.',
        actionLabel: 'Abrir Sistema Solar',
        nav: 'solar',
      },
      {
        ico: '☁',
        title: 'Open-Meteo Clima Real',
        status: state.weatherData ? `${state.weatherData.temperatureC ?? 'Indisponível'} °C · ${state.weatherData.locationLabel || ''}` : 'Indisponível',
        tone: state.weatherData ? 'tone-ok' : 'tone-muted',
        desc: 'Dados meteorológicos reais sob demanda para o ambiente atmosférico do chat.',
        actionLabel: 'Configurar Cidade',
        nav: 'settings',
      },
      ...(isCreator ? [
        {
          ico: '🧠',
          title: 'ChatGPT, Claude & GitHub (Conectores IA)',
          status: 'Exclusivo Criador',
          tone: 'tone-cyan',
          desc: 'Conecte ChatGPT e Claude com permissões granulares para gerar atualizações e sincronizar branches no GitHub.',
          actionLabel: 'Gerenciar Conectores IA',
          nav: 'arvion',
          arvionTab: 'connectors',
        },
        {
          ico: '⌘',
          title: 'ARVION (GitHub / Vercel / MCP)',
          status: 'Disponível (Criador)',
          tone: 'tone-cyan',
          desc: 'Conectores de repositório, diffs em branch isolada, testes e rollback.',
          actionLabel: 'Abrir ARVION',
          nav: 'arvion',
        },
      ] : []),
      {
        ico: '♫',
        title: 'SoundCloud & Música',
        status: isCreator ? 'fellipealvesdossantosreidelas@gmail.com' : 'Widget API + OAuth 2.1',
        tone: 'tone-ok',
        desc: isCreator
          ? 'Player oficial, playlists públicas e atividade compartilhada vinculados à conta fellipealvesdossantosreidelas@gmail.com.'
          : 'Player oficial, playlists públicas, atividade compartilhada e Music AI.',
        actionLabel: 'Abrir Música',
        nav: 'music',
      },
      {
        ico: '▶',
        title: 'YouTube & Conta Google do Criador',
        status: isCreator ? 'fellipealvesdossantosreidelas@gmail.com' : 'Integração OAuth',
        tone: 'tone-cyan',
        desc: isCreator
          ? 'Canal e histórico de mídia configurados para Lipex_ttrem7 (fellipealvesdossantosreidelas@gmail.com).'
          : 'Acesso rápido a músicas e mídia integrada ao ecossistema Google.',
        actionLabel: 'Abrir Música / YouTube',
        nav: 'music',
      },
      {
        ico: '🕊',
        title: 'Interface FLOCK & Loja',
        status: 'Comunidades, Cosméticos & VEYRA',
        tone: 'tone-ok',
        desc: 'Interface separada com comunidades, decorações de perfil, mascotes e loja em VEYRA.',
        actionLabel: 'Abrir Interface FLOCK',
        nav: 'flock',
      },
      {
        ico: '✦',
        title: 'KlyraTalk · Personagens IA',
        status: h.configured ? 'IA 1:1 & Galeria Ativas' : 'Modo Explorar / Galeria',
        tone: 'tone-ok',
        desc: 'Chatbots de personagens com memória, editor completo e galeria visual.',
        actionLabel: 'Abrir KlyraTalk',
        nav: 'klyra',
      },
    ];

    const visibleItems = items.filter((it) => !getBlockedReasonForView(it.nav));

    box.innerHTML = visibleItems.map((it) => `
      <button class="shortcut-card integration-card" data-int-nav="${esc(it.nav)}" ${it.arvionTab ? `data-arv-open-tab="${esc(it.arvionTab)}"` : ''} type="button">
        <span class="shortcut-ico">${esc(it.ico)}</span>
        <div class="integration-card-body">
          <div class="integration-card-top">
            <b>${esc(it.title)}</b>
            <span class="badge-chip ${esc(it.tone)}">${esc(it.status)}</span>
          </div>
          <small>${esc(it.desc)}</small>
          <span class="text-link integration-cta">${esc(it.actionLabel)} →</span>
        </div>
      </button>
    `).join('');
    box.querySelectorAll('[data-int-nav]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.arvOpenTab && window.NexusArvionPanel?.setTab) {
          window.NexusArvionPanel.setTab(b.dataset.arvOpenTab);
        }
        if (b.dataset.intNav === 'flock') setInterfaceMode('flock');
        else navigate(b.dataset.intNav);
      };
    });
  }

  // Earth Globe & State Observer Bridge (secondary modes do NOT enable pulse-animation)
  function pulseGlobe(mode, energy = 0) {
    if (stateObserver) {
      stateObserver.setSecondaryMode(mode === 'thinking' ? 'idle' : mode, energy);
    } else if (globe) {
      globe.setMode(mode, energy);
    }
  }

  let activeSpeechSession = 0;
  let isSpeechPlaying = false;

  function setSpeechPlayingUi(playing) {
    isSpeechPlaying = Boolean(playing);
    if ($('chatVoiceStopBtn')) $('chatVoiceStopBtn').hidden = !isSpeechPlaying;
    if ($('cfgVoiceStopBtn')) $('cfgVoiceStopBtn').disabled = !isSpeechPlaying;
    if ($('chatVoiceWave')) $('chatVoiceWave').hidden = !isSpeechPlaying;
    document.body.classList.toggle('nexus-voice-speaking', isSpeechPlaying);
  }

  let activeClonedAudio = null;
  let activeClonedAudioUrl = '';
  let lastVoiceDiagnostic = null;
  let voiceServerStatus = null;
  const SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAA==';
  let unlockedSharedAudio = null;
  let isSharedAudioUnlocked = false;

  function unlockAudioPlayback() {
    if (typeof Audio === 'undefined') return null;
    if (!unlockedSharedAudio) {
      unlockedSharedAudio = new Audio();
      unlockedSharedAudio.preload = 'auto';
    }
    if (!isSharedAudioUnlocked) {
      try {
        unlockedSharedAudio.src = SILENT_WAV_DATA_URI;
        unlockedSharedAudio.volume = 0.001;
        const p = unlockedSharedAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            try {
              unlockedSharedAudio.pause();
              unlockedSharedAudio.currentTime = 0;
            } catch {}
            isSharedAudioUnlocked = true;
          }).catch(() => {});
        } else {
          isSharedAudioUnlocked = true;
        }
      } catch {}
    }
    return unlockedSharedAudio;
  }
  window.NexusUnlockAudio = unlockAudioPlayback;

  function stopSpeaking() {
    activeSpeechSession += 1;
    if (activeClonedAudio) {
      try {
        activeClonedAudio.pause();
        activeClonedAudio.removeAttribute('src');
        activeClonedAudio.load();
      } catch {}
      activeClonedAudio = null;
    }
    if (activeClonedAudioUrl) {
      try { URL.revokeObjectURL(activeClonedAudioUrl); } catch {}
      activeClonedAudioUrl = '';
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    setSpeechPlayingUi(false);
    pulseGlobe('idle', 0);
  }

  function applyVoiceDiagnosticUi(diag) {
    if (!diag) return;
    lastVoiceDiagnostic = diag;
    const statusEl = $('cfgVoiceStatus');
    const badgeEl = $('cfgVoiceBadge');
    if (badgeEl) {
      badgeEl.textContent = diag.badgeLabel || 'Status da Voz';
      badgeEl.classList.toggle('is-clone', Boolean(diag.isClone));
      badgeEl.classList.toggle('is-fallback', !diag.isClone);
    }
    if (statusEl && diag.statusNote) {
      statusEl.textContent = diag.statusNote;
    }
    if ($('chatVoiceToggleBtn')) {
      $('chatVoiceToggleBtn').title = diag.statusNote || diag.badgeLabel || '';
    }
  }

  function renderVoiceSamplesList(statusData) {
    const listEl = $('cfgVoiceSamplesList');
    if (!listEl) return;
    const samples = Array.isArray(statusData?.samples) ? statusData.samples : [];
    const totalDur = Number(statusData?.totalDurationSec || 0);
    const isCreator = Boolean(state.auth?.user?.isCreator);

    if (!samples.length) {
      listEl.innerHTML = `<div class="voice-samples-empty">Usando amostra padrão de referência (${esc(statusData?.sampleCount ? `${statusData.sampleCount}` : '1')} clipe base). Envie 1 ou mais vídeos/áudios abaixo para personalizar a clonagem.</div>`;
      return;
    }

    const rowsHtml = samples.map((s) => `
      <div class="voice-sample-row">
        <span class="voice-sample-name" title="${esc(s.fileName || 'Amostra')}">🎙 ${esc(s.fileName || 'amostra')}</span>
        <span class="voice-sample-dur">${esc(String(Number(s.durationSec || 0).toFixed(1)))}s</span>
        ${isCreator ? `<button class="secondary-btn btn-xs voice-sample-del-btn" type="button" data-del-voice-sample="${esc(s.id)}" aria-label="Remover amostra ${esc(s.fileName || s.id)}">✕</button>` : ''}
      </div>
    `).join('');

    listEl.innerHTML = `
      <div class="voice-samples-summary">
        <span><b>${samples.length}</b>/8 amostra(s) ativa(s)</span>
        <span>${esc(String(totalDur.toFixed(1)))}s combinados</span>
      </div>
      ${rowsHtml}
    `;

    listEl.querySelectorAll('[data-del-voice-sample]').forEach((btn) => {
      btn.onclick = async () => {
        const sampleId = btn.dataset.delVoiceSample;
        if (!sampleId) return;
        btn.disabled = true;
        try {
          const res = await apiFetch('/api/voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete_sample', sampleId }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Falha ao remover amostra.');
          showToast(data.message || 'Amostra removida.');
          await refreshVoiceStatusFromServer();
        } catch (err) {
          showToast(err.message || 'Erro ao remover amostra.');
          btn.disabled = false;
        }
      };
    });
  }

  async function refreshVoiceStatusFromServer() {
    try {
      const res = await apiFetch('/api/voice?action=status', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (!data) return null;
      voiceServerStatus = data;
      renderVoiceSamplesList(data);
      if ($('cfgVoiceRefAudioEl') && data.referenceMp3Url) {
        const audioEl = $('cfgVoiceRefAudioEl');
        const nextUrl = String(data.referenceMp3Url);
        if (!audioEl.getAttribute('src') || audioEl.getAttribute('src') !== nextUrl) {
          audioEl.src = nextUrl;
          audioEl.load();
        }
      }
      syncVoiceControlsUi();
      return data;
    } catch {
      return null;
    }
  }
  window.__nexusRefreshVoiceStatus = refreshVoiceStatusFromServer;

  function syncVoiceControlsUi() {
    const VoiceCore = window.NexusVoiceCore;
    const cfg = VoiceCore ? VoiceCore.normalizeVoiceConfig(state.voiceConfig) : (state.voiceConfig || { preset: 'reze_suave', voiceStyleMode: 'current', voiceEngine: 'auto', voiceURI: '', rate: 0.92, pitch: 1.06, volume: 0.96 });
    state.voiceConfig = cfg;
    const isClonedStyle = cfg.voiceStyleMode === 'cloned';

    if ($('voiceGlobalToggle')) {
      $('voiceGlobalToggle').setAttribute('aria-pressed', String(Boolean(state.voiceEnabled)));
      $('voiceGlobalToggle').classList.toggle('active', Boolean(state.voiceEnabled));
    }
    if ($('chatVoiceToggleBtn')) {
      $('chatVoiceToggleBtn').setAttribute('aria-pressed', String(Boolean(state.voiceEnabled)));
      $('chatVoiceToggleBtn').classList.toggle('active', Boolean(state.voiceEnabled));
      $('chatVoiceToggleBtn').textContent = state.voiceEnabled ? '🔊 Voz IA ON' : '🔇 Voz IA';
    }
    if ($('chatVoiceStyleToggleBtn')) {
      $('chatVoiceStyleToggleBtn').setAttribute('aria-pressed', String(isClonedStyle));
      $('chatVoiceStyleToggleBtn').classList.toggle('active', isClonedStyle);
      $('chatVoiceStyleToggleBtn').classList.toggle('is-cloned', isClonedStyle);
      $('chatVoiceStyleToggleBtn').textContent = isClonedStyle ? '🎙 Voz: Clonada' : '✨ Voz: Atual';
    }
    if ($('cfgVoiceStyleCurrentBtn')) {
      $('cfgVoiceStyleCurrentBtn').classList.toggle('active', !isClonedStyle);
      $('cfgVoiceStyleCurrentBtn').setAttribute('aria-pressed', String(!isClonedStyle));
    }
    if ($('cfgVoiceStyleClonedBtn')) {
      $('cfgVoiceStyleClonedBtn').classList.toggle('active', isClonedStyle);
      $('cfgVoiceStyleClonedBtn').setAttribute('aria-pressed', String(isClonedStyle));
    }
    if ($('cfgVoiceEnabled')) $('cfgVoiceEnabled').checked = Boolean(state.voiceEnabled);
    if ($('cfgVoicePreset')) $('cfgVoicePreset').value = cfg.preset;
    if ($('cfgVoiceEngine')) $('cfgVoiceEngine').value = cfg.voiceEngine || 'auto';
    if ($('cfgVoiceRate')) $('cfgVoiceRate').value = String(cfg.rate);
    if ($('cfgVoiceRateVal')) $('cfgVoiceRateVal').textContent = `${Number(cfg.rate).toFixed(2)}x`;
    if ($('cfgVoicePitch')) $('cfgVoicePitch').value = String(cfg.pitch);
    if ($('cfgVoicePitchVal')) $('cfgVoicePitchVal').textContent = Number(cfg.pitch).toFixed(2);
    if ($('cfgVoiceVolume')) $('cfgVoiceVolume').value = String(cfg.volume);
    if ($('cfgVoiceVolVal')) $('cfgVoiceVolVal').textContent = `${Math.round(Number(cfg.volume) * 100)}%`;

    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    const selectEl = $('cfgVoiceSelect');
    const statusEl = $('cfgVoiceStatus');
    const badgeEl = $('cfgVoiceBadge');

    if (synth && typeof SpeechSynthesisUtterance !== 'undefined') {
      const voices = synth.getVoices ? synth.getVoices() : [];
      const pick = VoiceCore
        ? VoiceCore.selectPreferredFemaleVoice(voices, cfg.voiceURI)
        : { voice: voices.find((v) => /pt[-_]?br/i.test(v.lang)) || voices[0] || null, candidates: [], hasPtBrFemale: false, reason: '' };

      if (selectEl) {
        const prevVal = cfg.voiceURI || '';
        const opts = ['<option value="">Automático (Priorizar Voz Natural)</option>'];
        const allList = voices.map((v) => ({ voice: v, name: v.name, lang: v.lang, voiceURI: v.voiceURI || v.name }));
        const seenUris = new Set();
        const combined = [];
        for (const c of [...(pick.candidates || []), ...allList]) {
          const uri = c.voiceURI || c.voice?.voiceURI || c.name;
          if (!uri || seenUris.has(uri)) continue;
          seenUris.add(uri);
          combined.push({ ...c, voiceURI: uri });
        }
        combined.forEach((c) => {
          const label = `${c.name || c.voiceURI} (${c.lang || 'pt-BR'})`;
          opts.push(`<option value="${esc(c.voiceURI)}" ${c.voiceURI === prevVal ? 'selected' : ''}>${esc(label)}</option>`);
        });
        selectEl.innerHTML = opts.join('');
        selectEl.value = prevVal;
      }
    }

    if (lastVoiceDiagnostic) {
      applyVoiceDiagnosticUi(lastVoiceDiagnostic);
      return;
    }

    const engines = voiceServerStatus?.engines || {};
    const hasPaidClone = Boolean(engines.elevenlabs?.configured || engines.fishaudio?.configured);
    const hasGeminiFallback = Boolean(engines.geminiTts?.configured);
    const sampleCount = Number(voiceServerStatus?.sampleCount || 0);

    if (cfg.voiceEngine === 'local') {
      if (badgeEl) {
        badgeEl.textContent = cfg.voiceLocked ? 'Offline Local (Travada)' : 'Offline Local';
        badgeEl.classList.remove('is-clone');
        badgeEl.classList.add('is-fallback');
      }
      if (statusEl) {
        statusEl.textContent = cfg.voiceLocked
          ? 'Voz local travada manualmente — nenhuma troca automática será feita.'
          : 'Modo offline do dispositivo ativo (não usa clonagem do servidor).';
      }
      return;
    }

    if (cfg.voiceEngine === 'gemini-tts') {
      if (badgeEl) {
        badgeEl.textContent = 'Fallback · Gemini 3.8 TTS';
        badgeEl.classList.remove('is-clone');
        badgeEl.classList.add('is-fallback');
      }
      if (statusEl) statusEl.textContent = 'Fallback Neural Gemini 3.8 Flash TTS selecionado (não clona seu timbre; use ElevenLabs, Fish Audio ou XTTS-v2 para clonagem real).';
      return;
    }

    if (badgeEl) {
      badgeEl.textContent = hasPaidClone ? 'Clone Real Pronto' : 'XTTS Grátis + Fallback';
      badgeEl.classList.toggle('is-clone', hasPaidClone);
      badgeEl.classList.toggle('is-fallback', !hasPaidClone);
    }
    if (statusEl) {
      if (hasPaidClone) {
        const activeClone = [engines.elevenlabs?.configured ? 'ElevenLabs IVC' : '', engines.fishaudio?.configured ? 'Fish Audio' : ''].filter(Boolean).join(' + ');
        statusEl.textContent = `Clone real configurado (${activeClone}) com ${sampleCount || 1} amostra(s) ativa(s).`;
      } else {
        statusEl.textContent = `Nenhuma chave ElevenLabs/Fish Audio no servidor; tentando XTTS-v2/Chatterbox gratuito com fallback claro para ${hasGeminiFallback ? 'Gemini 3.8 TTS / Edge PT-BR' : 'Edge PT-BR'}.`;
      }
    }
  }

  let stickyHumanVoiceEngine = '';

  async function fetchClonedAudioBlob(text, cfg, sessionId, preferredSticky = '') {
    const cleanText = String(text || '').trim().slice(0, 1200);
    if (!cleanText || (cfg.voiceEngine && cfg.voiceEngine === 'local')) return null;
    if (sessionId !== activeSpeechSession) return null;
    const reqBody = JSON.stringify({
      action: 'synthesize',
      text: cleanText,
      preset: cfg.preset || 'reze_suave',
      engine: cfg.voiceEngine || 'auto',
      stickyEngine: preferredSticky || stickyHumanVoiceEngine || '',
    });
    const maxAttempts = 2;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      if (sessionId !== activeSpeechSession) return null;
      try {
        const res = await fetch('/api/voice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: reqBody,
        });
        if (sessionId !== activeSpeechSession) return null;
        const ctype = (res.headers.get('content-type') || '').toLowerCase();
        const engineHeader = res.headers.get('x-nexus-voice-engine') || '';
        const stickyHeader = res.headers.get('x-nexus-voice-sticky') || '';
        if (stickyHeader) stickyHumanVoiceEngine = stickyHeader;
        const rawReason = res.headers.get('x-nexus-voice-fallback-reason') || '';
        let decodedReason = '';
        if (rawReason) {
          try { decodedReason = decodeURIComponent(rawReason); } catch { decodedReason = rawReason; }
        }
        if (!res.ok || (!ctype.includes('audio/') && !ctype.includes('application/octet-stream'))) {
          let fallbackMsg = '';
          if (ctype.includes('application/json')) {
            const jsonErr = await res.json().catch(() => ({}));
            fallbackMsg = jsonErr?.message || jsonErr?.error || '';
          }
          if (attempt + 1 < maxAttempts) {
            await new Promise((r) => setTimeout(r, 140));
            continue;
          }
          if (window.NexusVoiceCore?.classifyVoiceEngineResponse) {
            applyVoiceDiagnosticUi(window.NexusVoiceCore.classifyVoiceEngineResponse('local', fallbackMsg || 'Motores externos indisponíveis'));
          }
          return null;
        }
        const blob = await res.blob();
        if (!blob || blob.size < 256 || sessionId !== activeSpeechSession) {
          if (attempt + 1 < maxAttempts) {
            await new Promise((r) => setTimeout(r, 120));
            continue;
          }
          return null;
        }
        if (engineHeader && window.NexusVoiceCore?.classifyVoiceEngineResponse) {
          applyVoiceDiagnosticUi(window.NexusVoiceCore.classifyVoiceEngineResponse(engineHeader, decodedReason));
        }
        return blob;
      } catch {
        if (attempt + 1 < maxAttempts) {
          await new Promise((r) => setTimeout(r, 150));
          continue;
        }
        if (window.NexusVoiceCore?.classifyVoiceEngineResponse) {
          applyVoiceDiagnosticUi(window.NexusVoiceCore.classifyVoiceEngineResponse('local', 'Erro de rede ao sintetizar no servidor'));
        }
        return null;
      }
    }
    return null;
  }

  async function playClonedAudioBlob(blob, cfg, sessionId, onPlaying = null) {
    if (!blob || sessionId !== activeSpeechSession) return false;
    if (activeClonedAudioUrl) {
      try { URL.revokeObjectURL(activeClonedAudioUrl); } catch {}
      activeClonedAudioUrl = '';
    }
    const objUrl = URL.createObjectURL(blob);
    activeClonedAudioUrl = objUrl;
    const audio = unlockedSharedAudio || new Audio();
    activeClonedAudio = audio;
    audio.src = objUrl;
    audio.volume = Math.max(0.1, Math.min(1, Number(cfg.volume ?? 0.96)));
    audio.playbackRate = Math.max(0.82, Math.min(1.18, Number(cfg.rate ?? 0.92)));
    return await new Promise((resolve) => {
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      audio.onplaying = () => {
        if (typeof onPlaying === 'function') {
          try { onPlaying(); } catch {}
        }
        try {
          window.NerviyBugAgent?.markVoiceStarted?.({
            voiceId: cfg.preset || stickyHumanVoiceEngine || 'server-voice',
            lang: 'pt-BR',
            provider: stickyHumanVoiceEngine || 'cloned-audio',
          });
        } catch {}
      };
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => finish(false));
      }
    });
  }

  function speakLocalUtterance(chunkText, cfg, pick, sessionId, onPlaying = null) {
    return new Promise((resolve) => {
      if (sessionId !== activeSpeechSession) return resolve(false);
      if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
        return resolve(false);
      }
      const utt = new SpeechSynthesisUtterance(chunkText);
      utt.lang = pick?.voice?.lang || 'pt-BR';
      if (pick?.voice) utt.voice = pick.voice;
      utt.rate = cfg.rate;
      utt.pitch = cfg.pitch;
      utt.volume = cfg.volume;
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      utt.onstart = () => {
        if (typeof onPlaying === 'function') {
          try { onPlaying(); } catch {}
        }
      };
      utt.onend = () => done(true);
      utt.onerror = () => done(false);
      try {
        window.speechSynthesis.speak(utt);
      } catch {
        done(false);
      }
    });
  }

  function speakText(text, options = {}) {
    const forceSpeak = Boolean(options.forceSpeak);
    const onAudioStart = typeof options.onAudioStart === 'function' ? options.onAudioStart : null;
    const onAudioSkip = typeof options.onAudioSkip === 'function' ? options.onAudioSkip : null;
    let audioStartFired = false;
    const fireAudioStart = () => {
      if (audioStartFired) return;
      audioStartFired = true;
      if (onAudioStart) {
        try { onAudioStart(); } catch {}
      }
    };
    if (!forceSpeak && !state.voiceEnabled) {
      if (onAudioSkip) { try { onAudioSkip(); } catch {} }
      return false;
    }

    const VoiceCore = window.NexusVoiceCore;
    const baseCfg = VoiceCore ? VoiceCore.normalizeVoiceConfig(state.voiceConfig) : (state.voiceConfig || { rate: 0.92, pitch: 1.06, volume: 0.96, voiceURI: '', voiceEngine: 'auto', voiceStyleMode: 'current' });
    const wantClonedStyle = options.voiceMode === 'nexus_clone' || (!options.voiceMode && baseCfg.voiceStyleMode === 'cloned');
    const mappedEngine = options.voiceMode === 'browser_ptbr'
      ? 'local'
      : options.voiceMode === 'gemini_tts'
        ? 'gemini-tts'
        : wantClonedStyle
          ? (baseCfg.voiceEngine === 'local' ? 'auto' : (baseCfg.voiceEngine || 'auto'))
          : baseCfg.voiceEngine;
    const cfg = {
      ...baseCfg,
      voiceEngine: mappedEngine || baseCfg.voiceEngine,
      preset: wantClonedStyle ? (baseCfg.preset || 'reze_suave') : baseCfg.preset,
      rate: Number.isFinite(Number(options.rate)) ? Math.max(0.75, Math.min(1.35, Number(options.rate))) : baseCfg.rate,
    };
    // Short first chunk (~110 chars) starts speaking almost immediately while later chunks flow smoothly.
    const chunks = VoiceCore
      ? VoiceCore.prepareSpeechChunks(text, 280, 240, 110)
      : [String(text || '').replace(/```[\s\S]*?```/g, ' Bloco de código disponível na tela. ').replace(/[*#`]/g, '').trim()].filter((s) => s.trim());

    if (chunks.length === 0) {
      if (onAudioSkip) { try { onAudioSkip(); } catch {} }
      return false;
    }

    stopSpeaking();
    const sessionId = activeSpeechSession;
    setSpeechPlayingUi(true);
    pulseGlobe('speaking', 0.82);

    (async () => {
      const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
      const voices = synth && synth.getVoices ? synth.getVoices() : [];
      const hasLockedVoiceURI = Boolean(cfg.voiceURI);
      const lockedExactVoice = hasLockedVoiceURI
        ? voices.find((v) => (v.voiceURI || v.name) === cfg.voiceURI || v.name === cfg.voiceURI)
        : null;
      const nonGoogleVoices = voices.filter((v) => !/\bgoogle\b/i.test(String(v.name || '')));
      const pool = hasLockedVoiceURI ? voices : (nonGoogleVoices.length ? nonGoogleVoices : voices);
      const pick = lockedExactVoice
        ? { voice: lockedExactVoice, hasPtBrFemale: true, reason: `Voz travada: ${lockedExactVoice.name}` }
        : (VoiceCore
          ? VoiceCore.selectPreferredFemaleVoice(pool, cfg.voiceURI)
          : { voice: pool.find((v) => /pt[-_]?br/i.test(v.lang)) || null });

      const lockedEnginePref = cfg.lockedEngine || stickyHumanVoiceEngine || '';
      const serverEnabled = cfg.voiceEngine !== 'local';
      const strictVoiceLock = Boolean(cfg.voiceLocked && (cfg.voiceURI || (cfg.voiceEngine && cfg.voiceEngine !== 'auto')));
      let consecutiveServerFails = 0;
      let lockWarned = false;
      let nextBlobPromise = serverEnabled ? fetchClonedAudioBlob(chunks[0], cfg, sessionId, lockedEnginePref) : null;
      let anyPlayed = false;

      for (let i = 0; i < chunks.length; i += 1) {
        if (sessionId !== activeSpeechSession) return;
        const chunkText = chunks[i];
        let playedChunk = false;

        if (serverEnabled && consecutiveServerFails < 3) {
          const blob = nextBlobPromise ? await nextBlobPromise : await fetchClonedAudioBlob(chunkText, cfg, sessionId, lockedEnginePref);
          if (sessionId !== activeSpeechSession) return;

          if (i + 1 < chunks.length) {
            nextBlobPromise = fetchClonedAudioBlob(chunks[i + 1], cfg, sessionId, lockedEnginePref);
          } else {
            nextBlobPromise = null;
          }

          if (blob) {
            consecutiveServerFails = 0;
            playedChunk = await playClonedAudioBlob(blob, cfg, sessionId, i === 0 ? fireAudioStart : null);
          } else {
            consecutiveServerFails += 1;
          }
          if (sessionId !== activeSpeechSession) return;
        } else {
          nextBlobPromise = null;
        }

        if (!playedChunk) {
          if (strictVoiceLock && serverEnabled) {
            if (!lockWarned) {
              lockWarned = true;
              showToast('A voz travada no servidor falhou neste momento. Mantendo trava (sem trocar para outra voz).');
            }
            break;
          }
          if (window.NexusVoiceCore?.classifyVoiceEngineResponse) {
            applyVoiceDiagnosticUi(window.NexusVoiceCore.classifyVoiceEngineResponse('local', lastVoiceDiagnostic?.isClone ? 'Recuperando áudio humano no próximo trecho' : ''));
          }
          playedChunk = await speakLocalUtterance(chunkText, cfg, pick, sessionId, i === 0 ? fireAudioStart : null);
          if (sessionId !== activeSpeechSession) return;
        }

        if (playedChunk) anyPlayed = true;
        if (i + 1 < chunks.length) {
          await new Promise((r) => setTimeout(r, 25));
        }
      }

      if (sessionId !== activeSpeechSession) return;
      if (!audioStartFired && onAudioSkip) {
        try { onAudioSkip(); } catch {}
      }
      setSpeechPlayingUi(false);
      pulseGlobe('idle', 0);
      if (!anyPlayed && forceSpeak && (!synth || typeof SpeechSynthesisUtterance === 'undefined')) {
        showToast('Síntese de áudio indisponível offline neste navegador.');
      }
    })();

    return true;
  }

  window.NexusSpeakText = speakText;
  window.NexusStopSpeaking = stopSpeaking;

  // Conversations & Chat
  function activeConversation() {
    return state.conversations.find((c) => c.id === state.activeId) || null;
  }

  function createConversation() {
    const item = { id: crypto.randomUUID(), title: 'Nova conversa', updatedAt: Date.now(), messages: [] };
    state.conversations.unshift(item);
    state.activeId = item.id;
    saveState();
    renderConversationList();
    if (state.activeView === 'chat') renderChat();
    else navigate('chat');
    $('messageInput').focus();
  }

  function deleteConversation(id) {
    const c = state.conversations.find((x) => x.id === id);
    if (!c || !confirm(`Excluir a conversa “${c.title}”?`)) return;
    state.conversations = state.conversations.filter((x) => x.id !== id);
    if (state.activeId === id) state.activeId = state.conversations[0]?.id || null;
    saveState();
    renderConversationList();
    renderChat();
    renderCentralDock();
  }

  function renderNexusPlanSvg(diagram, steps, planIdx = 0) {
    const rawNodes = Array.isArray(diagram?.nodes) && diagram.nodes.length
      ? diagram.nodes.slice(0, 6)
      : (Array.isArray(steps) ? steps.slice(0, 5).map((s, idx) => ({
          id: `s${idx + 1}`,
          label: String(s.title || `Etapa ${idx + 1}`).slice(0, 26),
          sub: String(s.eta || s.owner || '').slice(0, 24),
        })) : []);
    if (!rawNodes.length) {
      return '<p class="muted">Sem nós visuais declarados para este plano.</p>';
    }
    const cols = Math.min(3, Math.max(1, rawNodes.length));
    const nodeW = 196;
    const nodeH = 68;
    const gapX = 36;
    const gapY = 44;
    const padX = 20;
    const padY = 20;
    const rows = Math.ceil(rawNodes.length / cols);
    const width = padX * 2 + cols * nodeW + (cols - 1) * gapX;
    const height = padY * 2 + rows * nodeH + (rows - 1) * gapY;
    const arrowId = `nexusPlanArrow_${Number(planIdx) || 0}`;

    const coords = new Map();
    rawNodes.forEach((n, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = padX + col * (nodeW + gapX);
      const y = padY + row * (nodeH + gapY);
      coords.set(String(n.id || idx), { x, y, cx: x + nodeW / 2, cy: y + nodeH / 2, node: n, idx });
    });

    const edges = Array.isArray(diagram?.edges) && diagram.edges.length
      ? diagram.edges
      : rawNodes.slice(0, -1).map((n, i) => ({ from: String(n.id || i), to: String(rawNodes[i + 1].id || i + 1), label: '' }));

    const edgeMarkup = edges.map((e) => {
      const a = coords.get(String(e.from));
      const b = coords.get(String(e.to));
      if (!a || !b) return '';
      const x1 = a.cx;
      const y1 = a.cy;
      const x2 = b.cx;
      const y2 = b.cy;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      return `
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(42,200,255,0.65)" stroke-width="2" marker-end="url(#${arrowId})" />
        ${e.label ? `<text x="${mx}" y="${my - 6}" text-anchor="middle" fill="#9fdcff" font-size="10" font-family="monospace">${esc(String(e.label).slice(0, 18))}</text>` : ''}`;
    }).join('');

    const nodeMarkup = [...coords.values()].map(({ x, y, node, idx }) => {
      const title = esc(String(node.label || `Nó ${idx + 1}`).slice(0, 26));
      const sub = esc(String(node.sub || '').slice(0, 28));
      return `
        <g transform="translate(${x},${y})">
          <rect width="${nodeW}" height="${nodeH}" rx="12" fill="rgba(8,24,44,0.96)" stroke="rgba(42,200,255,0.62)" stroke-width="1.4" />
          <circle cx="18" cy="24" r="9" fill="rgba(42,200,255,0.2)" stroke="#2ac8ff" stroke-width="1.2" />
          <text x="18" y="28" text-anchor="middle" fill="#a8f1ff" font-size="10" font-weight="700">${idx + 1}</text>
          <text x="34" y="27" fill="#f3f9ff" font-size="12.5" font-weight="700">${title}</text>
          ${sub ? `<text x="14" y="50" fill="#8bb4d4" font-size="11">${sub}</text>` : ''}
        </g>`;
    }).join('');

    return `<div class="nexus-plan-svg-wrap"><svg class="nexus-plan-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Mapa visual do plano">
      <defs>
        <marker id="${arrowId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#2ac8ff" />
        </marker>
      </defs>
      ${edgeMarkup}
      ${nodeMarkup}
    </svg></div>`;
  }

  function renderNexusPlanCard(rawJson, idx) {
    let plan;
    try {
      plan = JSON.parse(String(rawJson || '').trim());
    } catch {
      return `<pre><code class="lang-json">${esc(rawJson)}</code><button class="copy-code" type="button">Copiar</button></pre>`;
    }
    if (!plan || typeof plan !== 'object') {
      return `<pre><code class="lang-json">${esc(rawJson)}</code></pre>`;
    }

    const title = esc(String(plan.title || 'Plano Estruturado NEXUS'));
    const subtitle = esc(String(plan.subtitle || 'Visualização interativa multi-abas'));
    const overview = Array.isArray(plan.overview) ? plan.overview.slice(0, 8) : [];
    const steps = Array.isArray(plan.steps) ? plan.steps.slice(0, 12) : [];
    const checklist = Array.isArray(plan.checklist)
      ? plan.checklist.slice(0, 14).map((c) => (typeof c === 'string' ? { text: c, done: false } : { text: String(c?.text || ''), done: Boolean(c?.done) }))
      : steps.map((s) => ({ text: String(s?.title || ''), done: false }));

    const doneCount = checklist.filter((c) => c.done).length;
    const totalCount = Math.max(1, checklist.length);
    const pct = Math.round((doneCount / totalCount) * 100);

    const overviewHtml = overview.length
      ? `<div class="nexus-plan-kpi-grid">${overview.map((item) => `
          <div class="nexus-plan-kpi">
            <span>${esc(String(item.label || 'Ponto'))}</span>
            <strong>${esc(String(item.value || '—'))}</strong>
          </div>`).join('')}</div>`
      : `<p class="nexus-plan-summary">${subtitle}</p>`;

    const stepsHtml = steps.length
      ? `<ol class="nexus-plan-steps">${steps.map((s, sIdx) => `
          <li class="nexus-plan-step">
            <div class="nexus-plan-step-num">${sIdx + 1}</div>
            <div class="nexus-plan-step-body">
              <div class="nexus-plan-step-top">
                <strong>${esc(String(s.title || `Etapa ${sIdx + 1}`))}</strong>
                ${(s.owner || s.eta) ? `<span class="nexus-plan-step-meta">${esc([s.owner, s.eta].filter(Boolean).join(' · '))}</span>` : ''}
              </div>
              <p>${esc(String(s.detail || ''))}</p>
            </div>
          </li>`).join('')}</ol>`
      : '<p class="muted">Nenhuma etapa detalhada.</p>';

    const svgHtml = renderNexusPlanSvg(plan.diagram, steps, idx);

    const checklistHtml = checklist.length
      ? `<div class="nexus-plan-progress-row">
           <span class="nexus-plan-progress-label">${doneCount}/${checklist.length} concluídas (${pct}%)</span>
           <div class="nexus-plan-progress-track"><div class="nexus-plan-progress-fill" style="width:${pct}%"></div></div>
         </div>
         <div class="nexus-plan-checklist">${checklist.map((item, cIdx) => `
           <button type="button" class="nexus-plan-check${item.done ? ' is-done' : ''}" data-plan-check="${cIdx}" aria-pressed="${item.done ? 'true' : 'false'}">
             <span class="nexus-plan-check-box">${item.done ? '✓' : ''}</span>
             <span class="nexus-plan-check-text">${esc(item.text)}</span>
           </button>`).join('')}
         </div>`
      : '<p class="muted">Sem checklist declarado.</p>';

    const copyMd = [
      `# ${String(plan.title || 'Plano NEXUS')}`,
      plan.subtitle ? `${String(plan.subtitle)}\n` : '',
      overview.length ? `## Visão Geral\n${overview.map((o) => `- **${o.label}:** ${o.value}`).join('\n')}\n` : '',
      steps.length ? `## Etapas\n${steps.map((s, i) => `${i + 1}. **${s.title}** — ${s.detail}`).join('\n')}\n` : '',
      checklist.length ? `## Checklist\n${checklist.map((c) => `- [${c.done ? 'x' : ' '}] ${c.text}`).join('\n')}` : '',
    ].filter(Boolean).join('\n');

    return `<section class="nexus-plan-card" data-plan-idx="${idx}" data-plan-markdown="${esc(copyMd)}">
      <header class="nexus-plan-header">
        <div>
          <span class="nexus-plan-kicker">PLANO INTERATIVO NEXUS</span>
          <h4 class="nexus-plan-title">${title}</h4>
          <p class="nexus-plan-sub">${subtitle}</p>
        </div>
        <button type="button" class="nexus-plan-copy secondary-btn btn-xs">Copiar Plano</button>
      </header>
      <div class="nexus-plan-tabs" role="tablist">
        <button type="button" class="nexus-plan-tab active" data-plan-tab="overview" role="tab" aria-selected="true">Visão Geral</button>
        <button type="button" class="nexus-plan-tab" data-plan-tab="steps" role="tab" aria-selected="false">Etapas (${steps.length})</button>
        <button type="button" class="nexus-plan-tab" data-plan-tab="diagram" role="tab" aria-selected="false">Mapa Visual</button>
        <button type="button" class="nexus-plan-tab" data-plan-tab="checklist" role="tab" aria-selected="false">Checklist (${checklist.length})</button>
      </div>
      <div class="nexus-plan-panel active" data-plan-panel="overview">${overviewHtml}</div>
      <div class="nexus-plan-panel" data-plan-panel="steps" hidden>${stepsHtml}</div>
      <div class="nexus-plan-panel" data-plan-panel="diagram" hidden>${svgHtml}</div>
      <div class="nexus-plan-panel" data-plan-panel="checklist" hidden>${checklistHtml}</div>
    </section>`;
  }

  function markdown(text) {
    let raw = String(text || '');
    // Always strip internal chain-of-thought and thought_signature from displayed output
    raw = raw
      .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
      .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '')
      .replace(/thought_signature\s*[:=]\s*["']?[A-Za-z0-9+/=_-]+["']?/gi, '')
      .trim();

    const plans = [];
    raw = raw.replace(/<nexus_plan>([\s\S]*?)<\/nexus_plan>/gi, (_, inner) => {
      const idx = plans.push(inner.trim()) - 1;
      return `%%PLAN${idx}%%`;
    });

    let safe = esc(raw);
    const code = [];
    safe = safe.replace(/```([\w+-]*)\n?([\s\S]*?)```/g, (_, lang, source) => {
      const i = code.push(`<pre><code class="lang-${esc(lang || 'txt')}">${source}</code><button class="copy-code" type="button">Copiar</button></pre>`) - 1;
      return `%%CODE${i}%%`;
    });
    safe = safe
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/^### (.+)$/gm, '<h3>$1</h3>')
      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
      .replace(/^# (.+)$/gm, '<h1>$1</h1>')
      .replace(/^\s*[-*] (.+)$/gm, '<li>$1</li>')
      .replace(/(?:<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
    safe = safe.split(/\n{2,}/).map((part) => (/^%%CODE\d+%%$/.test(part) || /^%%PLAN\d+%%$/.test(part) || /^<(h[1-3]|ul)/.test(part) ? part : `<p>${part.replace(/\n/g, '<br>')}</p>`)).join('');
    safe = safe.replace(/%%CODE(\d+)%%/g, (_, i) => code[Number(i)] || '');
    return safe.replace(/%%PLAN(\d+)%%/g, (_, i) => renderNexusPlanCard(plans[Number(i)] || '', Number(i)));
  }

  let activeTaskLookup = {};
  async function syncPersistentTasksLookup() {
    if (!state.auth?.userAuthenticated) return;
    try {
      const r = await apiFetch('/api/nexus-agent?action=overview');
      if (!r.ok) return;
      const d = await r.json().catch(() => null);
      if (Array.isArray(d?.tasks)) {
        const nextMap = {};
        for (const t of d.tasks) {
          if (t?.id) nextMap[t.id] = t;
        }
        activeTaskLookup = nextMap;
      }
    } catch {}
  }

  function renderConversationList() {
    const q = ($('historySearch').value || '').trim().toLocaleLowerCase('pt-BR');
    const list = $('conversationList');
    list.replaceChildren();
    const filtered = state.conversations.filter((c) => !q || (c.title || '').toLocaleLowerCase('pt-BR').includes(q) || c.messages.some((m) => (m.text || '').toLocaleLowerCase('pt-BR').includes(q)));
    $('conversationCount').textContent = String(state.conversations.length);

    for (const item of filtered) {
      const row = document.createElement('div');
      row.className = `conversation-row${item.id === state.activeId ? ' selected' : ''}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'conversation-item';
      btn.textContent = item.title || 'Nova conversa';
      btn.onclick = () => {
        state.activeId = item.id;
        saveState();
        renderConversationList();
        navigate('chat');
      };
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'delete-chat';
      del.textContent = '×';
      del.setAttribute('aria-label', `Excluir ${btn.textContent}`);
      del.onclick = () => deleteConversation(item.id);
      row.append(btn, del);
      list.append(row);
    }
    renderChatMemoriesDrawer();
  }

  function closeChatMemoriesDrawer() {
    const drawer = $('chatMemoriesDrawer');
    const scrim = $('chatMemoriesScrim');
    if (drawer) drawer.hidden = true;
    if (scrim) scrim.hidden = true;
  }

  function openChatMemoriesDrawer() {
    const drawer = $('chatMemoriesDrawer');
    const scrim = $('chatMemoriesScrim');
    if (!drawer) return;
    renderChatMemoriesDrawer();
    drawer.hidden = false;
    if (scrim) scrim.hidden = false;
  }

  function renderChatMemoriesDrawer() {
    const list = $('chatMemList');
    if (!list) return;
    const q = ($('chatMemSearchInput')?.value || '').trim().toLocaleLowerCase('pt-BR');
    const allConvs = Array.isArray(state.conversations) ? state.conversations : [];
    const filtered = allConvs.filter((c) => !q
      || (c.title || '').toLocaleLowerCase('pt-BR').includes(q)
      || (c.messages || []).some((m) => (m.text || '').toLocaleLowerCase('pt-BR').includes(q)));
    if ($('chatMemCount')) $('chatMemCount').textContent = String(allConvs.length);

    const userName = state.auth?.user?.displayName || state.auth?.user?.name || state.auth?.user?.email?.split('@')[0] || 'Conta Local';
    if ($('chatMemUserName')) $('chatMemUserName').textContent = userName;
    const av = $('chatMemUserAvatar');
    if (av) {
      const pic = state.auth?.user?.avatarUrl || '';
      if (pic) {
        av.innerHTML = `<img src="${esc(pic)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;">`;
      } else {
        av.textContent = (userName[0] || 'N').toUpperCase();
      }
    }

    list.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'chat-mem-empty';
      empty.textContent = q ? 'Nenhuma conversa encontrada.' : 'Suas memórias de conversas aparecerão aqui.';
      list.append(empty);
      return;
    }

    for (const item of filtered) {
      const row = document.createElement('div');
      row.className = `chat-mem-row${item.id === state.activeId ? ' selected' : ''}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chat-mem-item';
      const titleEl = document.createElement('span');
      titleEl.className = 'chat-mem-item-title';
      titleEl.textContent = item.title || 'Nova conversa';
      const metaEl = document.createElement('small');
      metaEl.className = 'chat-mem-item-meta';
      const msgCount = (item.messages || []).length;
      metaEl.textContent = msgCount > 0 ? `${msgCount} msg` : 'Vazia';
      btn.append(titleEl, metaEl);
      btn.onclick = () => {
        state.activeId = item.id;
        saveState();
        renderConversationList();
        renderChat();
        closeChatMemoriesDrawer();
      };
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'chat-mem-del';
      del.textContent = '×';
      del.setAttribute('aria-label', `Excluir ${titleEl.textContent}`);
      del.onclick = (e) => {
        e.stopPropagation();
        deleteConversation(item.id);
      };
      row.append(btn, del);
      list.append(row);
    }
  }

  function getMergedAiAvatars() {
    const local = window.NexusMediaCropper?.readLocalAiAvatars?.() || {};
    const mem = state.aiAvatars && typeof state.aiAvatars === 'object' ? state.aiAvatars : {};
    return { ...local, ...mem };
  }

  function resolveAgentAvatarKey(fallbackAgent = '') {
    const raw = String(fallbackAgent || '').trim().toLowerCase();
    if (!raw) return 'auto';
    const agents = window.OrionCore?.AGENTS || {};
    for (const ag of Object.values(agents)) {
      const id = String(ag.id || '').toLowerCase();
      const name = String(ag.name || '').toLowerCase();
      if (raw === id || raw === name || name.includes(raw) || raw.includes(id)) {
        return id;
      }
    }
    return raw.replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'auto';
  }

  function formatDisplayModelLabel(rawName) {
    const val = String(rawName || '').trim();
    if (!val) return 'NERO';
    if (/^(nexus-neural-free|nerviy-native|nero-native-local|nero)$/i.test(val)) return 'NERO';
    if (/^gemini-helium/i.test(val)) return 'Gemini Helium';
    if (/^gemini-3\.5-flash-lite/i.test(val)) return 'Gemini Flash-Lite';
    if (/^infinall:/i.test(val)) return `Infinall · ${val.replace(/^infinall:/i, '')}`;
    const tail = val.includes('/') ? val.split('/').pop() : val;
    return tail.slice(0, 32);
  }

  function applyAssistantAvatarEl(avatarEl, fallbackAgent = '') {
    if (!avatarEl) return;
    const avatarsMap = getMergedAiAvatars();
    const agentKey = resolveAgentAvatarKey(fallbackAgent);
    const customUrl = String(avatarsMap[agentKey] || avatarsMap.auto || state.chatAssistantAvatarUrl || '').trim();
    const cleanAgent = fallbackAgent ? formatDisplayModelLabel(fallbackAgent) : '';
    const label = cleanAgent || String(state.chatAssistantName || '').trim() || 'NERO';
    avatarEl.innerHTML = '';
    if (customUrl) {
      avatarEl.classList.add('has-custom-img');
      const img = document.createElement('img');
      img.className = 'message-avatar-img';
      img.src = customUrl;
      img.alt = label;
      avatarEl.append(img);
    } else {
      avatarEl.classList.remove('has-custom-img');
      avatarEl.textContent = label.split(/\s+/)[0].slice(0, 6);
    }
  }

  function renderChat(force = false) {
    const c = activeConversation();
    $('chatTitle').textContent = c ? c.title : 'Nova conversa';
    const box = $('messages');
    const empty = $('chatEmptyState');
    const aiAvSig = Object.keys(getMergedAiAvatars()).sort().join(',');
    const renderKey = `${c?.id || 'none'}:${c?.messages?.length || 0}:${c?.updatedAt || 0}:${state.chatAssistantName || 'ORIO'}:${Boolean(state.chatAssistantAvatarUrl)}:${aiAvSig}`;
    if (!force && lastRenderedChatKey === renderKey && !state.sending) {
      resizeTextarea();
      return;
    }
    lastRenderedChatKey = renderKey;
    box.querySelectorAll('article.message').forEach((n) => n.remove());

    if (!c || c.messages.length === 0) {
      if (empty) empty.hidden = false;
      resizeTextarea();
      return;
    }
    if (empty) empty.hidden = true;

    for (let msgIdx = 0; msgIdx < c.messages.length; msgIdx += 1) {
      const m = c.messages[msgIdx];
      const row = document.createElement('article');
      row.className = `message ${m.role === 'user' ? 'user' : 'assistant'}`;
      const avatar = document.createElement('div');
      avatar.className = 'message-avatar';
      if (m.role === 'user') {
        avatar.textContent = 'VOCÊ';
      } else {
        applyAssistantAvatarEl(avatar, m.agentName);
      }

      const body = document.createElement('div');
      body.className = 'message-body';
      if (m.role === 'assistant') {
        const metaRow = document.createElement('div');
        metaRow.className = 'message-model-tag';
        const resolvedModelLabel = formatDisplayModelLabel(m.model || m.agentName || $('aiPowerMode')?.value || 'nero');
        metaRow.textContent = resolvedModelLabel;
        body.append(metaRow);
      }
      if (m.imageOmitted) {
        const note = document.createElement('div');
        note.className = 'panel-note';
        note.textContent = 'Anexo visual enviado nesta mensagem.';
        body.append(note);
      }

      if (m.role === 'assistant' && Array.isArray(m.events) && m.events.length > 0 && window.NexusChatCards) {
        const cardsWrap = window.NexusChatCards.renderEventsContainer(m.events, {
          apiFetch,
          showToast,
          taskLookup: activeTaskLookup,
          onTaskUpdated: (updatedTask, updatedApproval) => {
            if (updatedTask?.id) activeTaskLookup[updatedTask.id] = updatedTask;
            if (updatedApproval?.id && Array.isArray(m.events)) {
              for (const ev of m.events) {
                const p = ev.payload || ev.data;
                if (ev.type === 'approval_request' && p?.approval?.id === updatedApproval.id) {
                  p.approval = updatedApproval;
                }
              }
              saveState();
            }
            renderChat(true);
          },
        });
        if (cardsWrap) body.append(cardsWrap);
      }

      if (m.text) body.insertAdjacentHTML('beforeend', markdown(m.text));

      if (m.role === 'assistant' && m.blenderBlueprint && window.NexusBlenderChatPreview?.mountInlinePreview) {
        const bpWrap = document.createElement('div');
        bpWrap.className = 'chat-blender-preview-mount';
        body.append(bpWrap);
        window.NexusBlenderChatPreview.mountInlinePreview(bpWrap, m.blenderBlueprint, {
          onOpenStudio: () => navigate('blender-studio'),
        });
      }

      if (Array.isArray(m.sources) && m.sources.length > 0) {
        const srcDiv = document.createElement('div');
        srcDiv.className = 'panel-note';
        srcDiv.innerHTML = 'Fontes Web: ' + m.sources.map((s) => `<a href="${esc(s.uri)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>`).join(' · ');
        body.append(srcDiv);
      }

      if (m.accountProposal && typeof m.accountProposal === 'object') {
        const prop = m.accountProposal;
        const card = document.createElement('div');
        const isBlocked = Boolean(prop.blockedReason);
        card.className = `chat-proposal-card${isBlocked ? ' blocked' : ''}`;
        const emblemSvg = prop.emblemPreview && window.NexusAccountsUi?.renderEmblemPreviewSvg
          ? window.NexusAccountsUi.renderEmblemPreviewSvg(prop.emblemPreview, 38)
          : '';
        card.innerHTML = `
          <div class="chat-proposal-head">
            <span>◈ PRÉVIA DE PERSONALIZAÇÃO DE PERFIL</span>
            <span>${prop.applied ? 'APLICADO' : (prop.dismissed ? 'CANCELADO' : (isBlocked ? 'RESTRITO' : 'AGUARDANDO CONFIRMAÇÃO'))}</span>
          </div>
          ${emblemSvg ? `<div class="chat-proposal-preview-row">${emblemSvg}<small>Prévia ao vivo do Emblema de Criador</small></div>` : ''}
          ${Array.isArray(prop.summary) && prop.summary.length ? `<ul class="chat-proposal-list">${prop.summary.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
          ${isBlocked ? `<p class="tone-err" style="margin:0 0 8px;font-size:12px">${esc(prop.blockedReason)}</p>` : ''}
          <div class="inline-btns">
            ${!isBlocked && !prop.applied && !prop.dismissed ? `<button class="primary-btn btn-xs" data-prop-apply type="button">Aplicar Alteração</button>` : ''}
            ${!prop.applied && !prop.dismissed ? `<button class="secondary-btn btn-xs" data-prop-cancel type="button">Cancelar</button>` : ''}
          </div>
        `;
        const applyBtn = card.querySelector('[data-prop-apply]');
        if (applyBtn) {
          applyBtn.onclick = async () => {
            if (!state.auth.userAuthenticated) {
              showToast('Entre em uma conta primeiro para aplicar alterações de perfil.');
              return;
            }
            applyBtn.disabled = true;
            try {
              const res = await fetch('/api/accounts?action=apply_chat_proposal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({ changes: prop.changes }),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.error || 'Falha ao aplicar personalização.');
              prop.applied = true;
              handleUserUpdated(data.user);
              saveState();
              renderChat(true);
              showToast('Alteração aplicada no seu Perfil NEXUS!');
            } catch (err) {
              applyBtn.disabled = false;
              showToast(err.message);
            }
          };
        }
        const cancelBtn = card.querySelector('[data-prop-cancel]');
        if (cancelBtn) {
          cancelBtn.onclick = () => {
            prop.dismissed = true;
            saveState();
            renderChat(true);
            showToast('Alteração descartada.');
          };
        }
        body.append(card);
      }

      if (m.role === 'assistant' && m.text && window.NexusChatCards) {
        let prevUserPrompt = '';
        for (let k = msgIdx - 1; k >= 0; k -= 1) {
          if (c.messages[k]?.role === 'user' && c.messages[k]?.text) {
            prevUserPrompt = c.messages[k].text;
            break;
          }
        }
        const actionBar = window.NexusChatCards.buildMessageActionBar(m, {
          apiFetch,
          showToast,
          saveState,
          promptSnippet: prevUserPrompt,
          onRegenerate: prevUserPrompt ? () => sendMessage(prevUserPrompt, null, { skipUserEcho: true }) : null,
        });
        body.append(actionBar);
      }

      const foot = document.createElement('div');
      foot.className = 'msg-footer';
      const meta = document.createElement('span');
      meta.className = 'tabular-nums';
      meta.textContent = `${m.agentName ? `${m.agentName} · ` : ''}${new Date(m.createdAt || Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${m.elapsedMs ? ` · ${(m.elapsedMs / 1000).toFixed(1)}s` : ''}`;

      const actions = document.createElement('div');
      actions.className = 'msg-actions';
      if (m.role === 'assistant' && m.text) {
        const cardBtn = document.createElement('button');
        cardBtn.type = 'button';
        cardBtn.className = 'text-link';
        cardBtn.textContent = 'Salvar Card';
        cardBtn.onclick = () => {
          addKnowledgeCard({ title: c.title || 'Nota do NEXUS', topic: m.agentName || 'Chat', body: m.text.slice(0, 500) });
          showToast('Salvo em Knowledge Cards!');
        };
        const speakBtn = document.createElement('button');
        speakBtn.type = 'button';
        speakBtn.className = 'text-link';
        speakBtn.textContent = 'Ouvir';
        speakBtn.onclick = () => {
          unlockAudioPlayback();
          speakText(m.text, { forceSpeak: true });
        };
        actions.append(cardBtn, speakBtn);
      }

      foot.append(meta, actions);
      body.append(foot);
      row.append(avatar, body);
      box.append(row);
    }
    box.scrollTop = box.scrollHeight;
    resizeTextarea();
  }

  function addMessage(role, text, images = [], extra = {}) {
    if (!activeConversation()) createConversation();
    const c = activeConversation();
    c.messages.push({
      role,
      text,
      imageOmitted: images.length > 0,
      createdAt: Date.now(),
      ...extra,
    });
    if (role === 'user' && c.title === 'Nova conversa') {
      c.title = (text || 'Análise visual').trim().slice(0, 48) || 'Análise visual';
    }
    c.updatedAt = Date.now();
    state.conversations.sort((a, b) => b.updatedAt - a.updatedAt);
    saveState();
    renderConversationList();
    renderChat();
    renderCentralDock();
    renderNexusScore();
  }

  function setSending(active, agentObj = null) {
    state.sending = active;
    state.activeWorkingAgent = active ? (agentObj?.id || 'orion-core') : null;
    $('sendButton').hidden = active;
    $('stopButton').hidden = !active;
    $('sendButton').disabled = active;
    renderRightTelemetry();
  }

  async function sendMessage(overrideText = null, overrideAgent = null, overrideOpts = {}) {
    if (state.sending) return;
    const rawText = overrideText !== null ? overrideText : $('messageInput').value;
    const text = String(rawText || '').trim();
    const images = [...state.attachments];
    const docs = [...state.docAttachments];
    if (!text && !images.length && !docs.length) return;

    const fullText = docs.length
      ? `${text}\n\n${docs.map((d) => `[DOCUMENTO: ${d.name}]\n\`\`\`\n${d.content}\n\`\`\``).join('\n\n')}`.trim()
      : text;

    const ruleCheck = window.NexusAppRulesEditorUi?.checkClientContentAgainstRules?.(
      fullText,
      ['all', 'chat', ...(images.length ? ['image'] : [])],
      Boolean(state.auth?.user?.isCreator),
    );
    if (ruleCheck && !ruleCheck.allowed) {
      showToast(ruleCheck.reason || 'Mensagem bloqueada pelas regras globais do Criador.');
      if (!activeConversation()) createConversation();
      if (!overrideOpts.skipUserEcho) addMessage('user', fullText, images);
      addMessage('assistant', `⚠ **Regra Oficial do Criador Ativa**\n\n${ruleCheck.reason}`);
      return;
    }

    if (!activeConversation()) createConversation();
    if (overrideText === null) {
      $('messageInput').value = '';
      if (state.drafts) state.drafts.chat = '';
      resizeTextarea();
    }
    state.attachments = [];
    state.docAttachments = [];
    renderAttachments();

    const selectedAgent = overrideAgent || ($('agentSelect') ? $('agentSelect').value : 'auto');
    const predicted = window.OrionCore.classifyAgent(fullText, selectedAgent);
    if ($('chatMetaAgent')) $('chatMetaAgent').textContent = `Agente: ${predicted.name}`;

    if (!overrideOpts.skipUserEcho) addMessage('user', fullText, images);
    setSending(true, predicted);

    const typing = document.createElement('article');
    typing.className = 'message assistant';
    typing.id = 'typingIndicator';
    const typingAv = document.createElement('div');
    typingAv.className = 'message-avatar';
    applyAssistantAvatarEl(typingAv, predicted?.name);
    const typingBody = document.createElement('div');
    typingBody.className = 'message-body';
    const wordCount = fullText.trim().split(/\s+/).filter(Boolean).length;
    const thinkingLabel = (wordCount >= 28 || fullText.length >= 220 || /(c[oó]digo|script|luau|arquitetur|algoritm|erro|bug|passo\s+a\s+passo|detalh)/i.test(fullText))
      ? 'Analisando em detalhes…'
      : (wordCount >= 10 || fullText.length >= 65 ? 'Pensando…' : 'Pensando rápido…');
    const liveThoughtLines = [`Agente selecionado: ${predicted.name}`, thinkingLabel];
    const thinkStartedAt = Date.now();
    typingBody.innerHTML = `<details class="inline-thought-box" open style="margin-bottom:8px;padding:8px 10px;border-radius:10px;background:rgba(15,23,42,0.72);border:1px solid rgba(56,189,248,0.28);font-size:12px;color:#cbd5e1;"><summary style="cursor:pointer;color:#7dd3fc;font-weight:600;user-select:none;"><span class="thinking-live-meta"><span id="thinkingLabelSpan">${esc(thinkingLabel)}</span> · ${esc(predicted.name)} <span class="thinking-elapsed" id="thinkingElapsedSpan">0s</span></span></summary><div class="inline-thought-log" style="margin-top:6px;line-height:1.45;white-space:pre-wrap;color:#94a3b8;">${liveThoughtLines.map((l) => `• ${esc(l)}`).join('\n')}</div></details><div class="typing"><i></i><i></i><i></i></div>`;
    typing.append(typingAv, typingBody);
    $('messages').append(typing);
    $('messages').scrollTop = $('messages').scrollHeight;
    const thinkingTickerId = setInterval(() => {
      const el = $('thinkingElapsedSpan');
      if (!el || !el.isConnected) {
        clearInterval(thinkingTickerId);
        return;
      }
      el.textContent = `${Math.max(1, Math.floor((Date.now() - thinkStartedAt) / 1000))}s`;
    }, 1000);

    const reqToken = stateObserver?.beginRequest({ source: 'chat', kind: 'processing', agentId: predicted.id });
    let explicitLatency = null;
    let reqError = null;
    let paidGateShown = false;
    try {
      const c = activeConversation();
      const history = c.messages.slice(-20).map((m, idx, arr) => ({
        role: m.role,
        content: [
          { type: 'input_text', text: m.text || (m.imageOmitted ? '[Anexo visual previamente enviado]' : '') },
          ...(m.role === 'user' && idx === arr.length - 1 ? images.map((image_url) => ({ type: 'input_image', image_url })) : []),
        ].filter((part) => part.text || part.image_url),
      }));

      const guestMode = isGuestSession();
      const activeProj = guestMode ? null : (state.projects.find((p) => p.id === state.activeProjectId) || null);
      const webSearch = guestMode ? false : ($('webSearchToggle')?.checked || false);
      const requestedModel = overrideOpts.forceModel || (guestMode ? 'nexus-neural-free' : ($('aiPowerMode')?.value || 'nexus-neural-free'));

      state.controller = new AbortController();
      const res = await apiFetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({
          input: history,
          agent: guestMode ? 'orion-core' : selectedAgent,
          memories: (!guestMode && state.memoryEnabled) ? state.memory.slice(0, 10) : [],
          projectContext: activeProj,
          webSearch,
          model: requestedModel,
          effort: guestMode ? 'default' : (state.effortLevel || 'default'),
          jarvisMode: guestMode ? false : ($('jarvisProtocolToggle')?.classList.contains('active') || false),
          musicContext: guestMode ? null : (window.__nexusMusicContext || null),
          paidConfirmed: Boolean(overrideOpts.paidConfirmed),
          allowPaidFallback: Boolean(overrideOpts.allowPaidFallback),
          stream: true,
        }),
        signal: state.controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';
      let data = {};
      const streamedEvents = [];

      if (res.ok && contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamedText = '';
        let streamBubble = null;

        const ensureStreamBubble = () => {
          if (streamBubble) return streamBubble;
          const typingEl = $('typingIndicator');
          if (typingEl) {
            typingEl.id = 'streamingIndicator';
            const bodyEl = typingEl.querySelector('.message-body');
            if (bodyEl) {
              bodyEl.innerHTML = `<details class="inline-thought-box" open style="margin-bottom:8px;padding:8px 10px;border-radius:10px;background:rgba(15,23,42,0.72);border:1px solid rgba(56,189,248,0.28);font-size:12px;color:#cbd5e1;"><summary style="cursor:pointer;color:#7dd3fc;font-weight:600;user-select:none;">Executando em tempo real · ${esc(predicted.name)}</summary><div id="streamThoughtLog" style="margin-top:6px;line-height:1.45;white-space:pre-wrap;color:#94a3b8;">${liveThoughtLines.map((l) => `• ${esc(l)}`).join('\n')}</div></details><div id="streamLiveCards"></div><div id="streamLiveText"></div>`;
              streamBubble = bodyEl;
            }
          }
          return streamBubble;
        };

        let lastRenderTick = 0;
        const renderStreamPreview = (forceRender = false) => {
          const bubble = ensureStreamBubble();
          if (!bubble) return;
          const now = Date.now();
          if (!forceRender && now - lastRenderTick < 100) return;
          lastRenderTick = now;

          const cardsMount = bubble.querySelector('#streamLiveCards');
          if (cardsMount && streamedEvents.length && window.NexusChatCards) {
            const built = window.NexusChatCards.renderEventsContainer(streamedEvents, { apiFetch, showToast, taskLookup: activeTaskLookup });
            cardsMount.replaceChildren(...(built ? [built] : []));
          }

          const textMount = bubble.querySelector('#streamLiveText') || bubble;
          if (state.voiceEnabled) {
            textMount.innerHTML = `<div class="thinking-live-meta" style="padding:4px 0;"><span id="thinkingLabelSpan">Preparando voz e resposta sincronizadas…</span></div>`;
          } else {
            const cleanPreview = streamedText.replace(/<nexus_plan>[\s\S]*$/i, '\n\n*Montando plano interativo visual…*');
            if (cleanPreview) {
              textMount.innerHTML = markdown(cleanPreview);
            }
          }
          $('messages').scrollTop = $('messages').scrollHeight;
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const lines = frame.split('\n');
            let evName = 'message';
            let evData = '';
            for (const line of lines) {
              if (line.startsWith('event:')) evName = line.slice(6).trim();
              else if (line.startsWith('data:')) evData += line.slice(5).trim();
            }
            if (!evData) continue;
            let parsed;
            try { parsed = JSON.parse(evData); } catch { continue; }
            if (evName === 'nexus_event' && parsed?.type) {
              streamedEvents.push(parsed);
              const tLog = streamBubble?.querySelector('#streamThoughtLog');
              const label = parsed.title || parsed.label || parsed.message || parsed.type;
              liveThoughtLines.push(String(label).slice(0, 120));
              if (tLog) tLog.textContent = liveThoughtLines.slice(-8).map((l) => `• ${l}`).join('\n');
              renderStreamPreview(true);
            } else if (evName === 'delta' && parsed.text) {
              streamedText += parsed.text;
              renderStreamPreview(false);
            } else if (evName === 'done') {
              data = parsed;
            } else if (evName === 'error') {
              throw new Error(parsed.error || 'Falha no streaming da IA.');
            }
          }
        }
        $('streamingIndicator')?.remove();
        if (!data.reply && streamedText.trim()) {
          data.reply = streamedText.trim();
        }
      } else {
        data = await res.json().catch(() => ({}));
        if (res.status === 402 && data?.requiresPaidConfirmation && window.NexusChatCards) {
          $('typingIndicator')?.remove();
          $('streamingIndicator')?.remove();
          paidGateShown = true;
          window.NexusChatCards.renderPaidConfirmationBanner($('messages'), data, {
            onUseFree: () => {
              const fallbackModel = data.freeAlternatives?.[0]?.id || 'openrouter/free';
              if ($('aiPowerMode')) $('aiPowerMode').value = fallbackModel;
              sendMessage(fullText, selectedAgent, { skipUserEcho: true, forceModel: fallbackModel });
            },
            onConfirmPaid: () => {
              sendMessage(fullText, selectedAgent, { skipUserEcho: true, paidConfirmed: true, allowPaidFallback: true, forceModel: requestedModel });
            },
          });
          return;
        }
        if (!res.ok) {
          if (res.status === 401) checkAuth();
          throw new Error(data.error || `Erro HTTP ${res.status}`);
        }
      }

      if (!data.reply) throw new Error('Resposta vazia do servidor.');

      if (typeof data.elapsedMs === 'number') {
        explicitLatency = Math.max(1, Math.round(data.elapsedMs));
        state.lastApiLatencyMs = explicitLatency;
        if ($('chatTimer')) {
          const appPingTag = state.serverPingMs !== null ? ` · App: ${state.serverPingMs}ms` : '';
          $('chatTimer').textContent = `IA: ${(data.elapsedMs / 1000).toFixed(1)}s${appPingTag}`;
        }
      }
      if ($('chatMetaAgent')) $('chatMetaAgent').textContent = `Agente: ${data.agent?.name || predicted.name} (${data.model || data.provider || 'IA'})`;

      if (data.task?.id) {
        activeTaskLookup[data.task.id] = data.task;
      }

      const autoBlenderBp = (
        window.NexusBlenderPreviewCore?.isBlenderBuildPrompt?.(fullText)
        && window.NexusBlenderPreviewCore?.buildBlenderPreviewBlueprint
      ) ? window.NexusBlenderPreviewCore.buildBlenderPreviewBlueprint(fullText) : null;

      let replyCommitted = false;
      const commitAssistantReply = () => {
        if (replyCommitted) return;
        replyCommitted = true;
        clearInterval(thinkingTickerId);
        $('typingIndicator')?.remove();
        $('streamingIndicator')?.remove();
        addMessage('assistant', data.reply, [], {
          agentName: data.agent?.name || predicted.name,
          model: data.model || '',
          intentMode: data.intentMode || '',
          taskId: data.task?.id || null,
          events: streamedEvents,
          elapsedMs: data.elapsedMs,
          sources: data.groundingSources || [],
          accountProposal: isGuestSession() ? null : (data.accountProposal || null),
          blenderBlueprint: data.blenderBlueprint || autoBlenderBp || null,
        });
        logActivity('Chat', `${data.agent?.name || predicted.name} respondeu em ${((data.elapsedMs || 0) / 1000).toFixed(1)}s.`);
        const replyId = activeConversation()?.messages?.length || Date.now();
        try { window.NerviyBugAgent?.markTextReady?.(`chat_${replyId}`, { expectVoice: Boolean(state.voiceEnabled) }); } catch {}
      };

      if (state.voiceEnabled) {
        const lbl = $('thinkingLabelSpan');
        if (lbl) lbl.textContent = 'Sincronizando voz e resposta…';
        let syncFallbackTimer = setTimeout(() => commitAssistantReply(), 3500);
        const clearSyncAndCommit = () => {
          clearTimeout(syncFallbackTimer);
          commitAssistantReply();
        };
        const started = speakText(data.reply, {
          onAudioStart: clearSyncAndCommit,
          onAudioSkip: clearSyncAndCommit,
        });
        if (!started) clearSyncAndCommit();
      } else {
        commitAssistantReply();
      }

      // Ordinary chat does NOT grant NERVIY intelligence XP (real XP requires verified training/fixes)
    } catch (err) {
      if (paidGateShown) return;
      reqError = err.message;
      if (err.name === 'AbortError') {
        showToast('Operação interrompida pelo usuário.');
      } else {
        logError('API', 'Chat', err.message, 'Verifique OpenRouter ou Infinall IA no Cofre de IAs em Configurações.');
        addMessage('assistant', `Não consegui concluir. ${err.message}`, [], { agentName: 'SYSTEM' });
      }
    } finally {
      clearInterval(thinkingTickerId);
      if (reqToken) stateObserver.endRequest(reqToken, { latencyMs: explicitLatency, error: reqError });
      $('typingIndicator')?.remove();
      $('streamingIndicator')?.remove();
      state.controller = null;
      setSending(false);
      if (state.auth?.user?.isCreator && typeof window.__nexusRefreshCreatorQuotaMonitor === 'function') {
        window.__nexusRefreshCreatorQuotaMonitor();
      }
    }
  }

  async function askAiDirect(prompt, agentId = 'auto') {
    const reqToken = stateObserver?.beginRequest({ source: 'askAiDirect', kind: 'processing', agentId });
    let explicitLatency = null;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          input: [{ role: 'user', content: [{ type: 'input_text', text: prompt }] }],
          agent: agentId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (typeof data.elapsedMs === 'number') {
        explicitLatency = Math.max(1, Math.round(data.elapsedMs));
        state.lastApiLatencyMs = explicitLatency;
      }
      if (!res.ok) return `Erro: ${data.error || `HTTP ${res.status}`}`;
      return data.reply;
    } catch (err) {
      return `Falha de conexão: ${err.message}`;
    } finally {
      if (reqToken) stateObserver.endRequest(reqToken, { latencyMs: explicitLatency });
    }
  }

  // OLHO, Images, Video Frames & Document Reader
  function setEye(enabled) {
    state.eyeEnabled = Boolean(enabled);
    if ($('eyeToggle')) {
      $('eyeToggle').setAttribute('aria-pressed', String(state.eyeEnabled));
      $('eyeToggle').classList.toggle('active', state.eyeEnabled);
    }
    if ($('eyeState')) $('eyeState').textContent = state.eyeEnabled ? 'ATIVADO' : 'DESATIVADO';
    if ($('olhoNavDot')) $('olhoNavDot').classList.toggle('active', state.eyeEnabled);
    if ($('centralOlhoLabel')) $('centralOlhoLabel').textContent = state.eyeEnabled ? 'Ativado' : 'Desativado';
    if ($('olhoHubToggle')) $('olhoHubToggle').textContent = state.eyeEnabled ? 'Desativar OLHO' : 'Ativar OLHO';
    if (!state.eyeEnabled) {
      state.attachments = [];
      renderAttachments();
    }
    if (state.activeView === 'olho') renderOlhoView();
  }

  async function processImage(file) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Use PNG, JPG ou WebP.');
    if (file.size > MAX_IMAGE_BYTES) throw new Error('Cada imagem pode ter no máximo 5 MB.');
    const src = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('Falha ao ler imagem.'));
      r.readAsDataURL(file);
    });
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('Imagem inválida.'));
      im.src = src;
    });
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.84);
  }

  async function addImageFiles(files, autoEnableEye = false) {
    if (autoEnableEye && !state.eyeEnabled) setEye(true);
    if (!state.eyeEnabled) return showToast('Ative o OLHO para anexar imagens.');
    try {
      for (const file of files) {
        if (state.attachments.length >= MAX_ATTACHMENTS) throw new Error('Limite de 4 imagens por mensagem.');
        state.attachments.push(await processImage(file));
      }
      renderAttachments();
      if (state.activeView === 'olho') renderOlhoView();
      showToast('Imagem preparada localmente; será enviada somente ao enviar a mensagem.');
    } catch (err) {
      showToast(err.message);
      logError('Visão', 'OLHO', err.message);
    }
  }

  async function addDocFile(file) {
    if (!file) return;
    if (file.size > MAX_DOC_BYTES) return showToast('Documento excede o limite de 200 KB.');
    const content = await file.text();
    state.docAttachments.push({ name: file.name, content: content.slice(0, 8000) });
    renderAttachments();
    showToast(`Documento "${file.name}" anexado para leitura.`);
  }

  function renderAttachments() {
    const box = $('attachmentPreview');
    box.replaceChildren();
    box.hidden = !state.attachments.length && !state.docAttachments.length;

    state.attachments.forEach((data, idx) => {
      const chip = document.createElement('div');
      chip.className = 'attachment-chip';
      const img = document.createElement('img');
      img.src = data;
      img.alt = `Anexo ${idx + 1}`;
      const lbl = document.createElement('span');
      lbl.textContent = `Imagem ${idx + 1}`;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.textContent = '×';
      rm.onclick = () => { state.attachments.splice(idx, 1); renderAttachments(); };
      chip.append(img, lbl, rm);
      box.append(chip);
    });

    state.docAttachments.forEach((doc, idx) => {
      const chip = document.createElement('div');
      chip.className = 'attachment-chip';
      chip.innerHTML = `<span>▤ ${esc(doc.name)}</span>`;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.textContent = '×';
      rm.onclick = () => { state.docAttachments.splice(idx, 1); renderAttachments(); };
      chip.append(rm);
      box.append(chip);
    });
  }

  async function extractVideo(file) {
    if (!state.eyeEnabled) return showToast('Ative o OLHO para extrair quadros de vídeo.');
    const vidRuleCheck = window.NexusAppRulesEditorUi?.checkClientContentAgainstRules?.(
      file?.name || '',
      ['all', 'video', 'image'],
      Boolean(state.auth?.user?.isCreator),
    );
    if (vidRuleCheck && !vidRuleCheck.allowed) {
      return showToast(vidRuleCheck.reason || 'Vídeo bloqueado pelas regras globais do app.');
    }
    if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)) return showToast('Formato não suportado. Use MP4, WebM ou MOV.');
    if (file.size > 50 * 1024 * 1024) return showToast('O vídeo deve ter até 50 MB.');
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.src = url;
    try {
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = () => reject(new Error('Não foi possível ler este vídeo no navegador.'));
      });
      if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('Duração do vídeo inválida.');
      const times = [...new Set([0, video.duration * 0.25, video.duration * 0.5, video.duration * 0.75].filter((t) => t < video.duration))];
      state.frameCandidates = [];
      for (const time of times) {
        video.currentTime = time;
        await new Promise((resolve) => { video.onseeked = resolve; });
        const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(video.videoWidth, video.videoHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        state.frameCandidates.push({ time, data: canvas.toDataURL('image/jpeg', 0.78), selected: false });
      }
      renderFrameChoices();
      $('framesModal').hidden = false;
    } catch (err) {
      showToast(err.message);
      logError('Visão', 'OLHO Vídeo', err.message);
    } finally {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
    }
  }

  function renderFrameChoices() {
    const box = $('frameChoices');
    box.replaceChildren();
    state.frameCandidates.forEach((f, i) => {
      const label = document.createElement('label');
      label.className = 'frame-choice';
      const img = document.createElement('img');
      img.src = f.data;
      img.alt = `Quadro ${f.time.toFixed(1)}s`;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = f.selected;
      cb.onchange = () => { state.frameCandidates[i].selected = cb.checked; };
      const cap = document.createElement('span');
      cap.textContent = `${f.time.toFixed(1)}s`;
      label.append(img, cb, cap);
      box.append(label);
    });
  }

  function renderOlhoView() {
    $('olhoQueueCount').textContent = String(state.attachments.length);
    $('olhoHubNotice').textContent = state.eyeEnabled
      ? 'OLHO ativo. As imagens anexadas são enviadas somente quando você clicar em Analisar.'
      : 'OLHO desativado. Ative para preparar ou enviar imagens.';
    const q = $('olhoQueuePreview');
    q.replaceChildren();
    if (!state.attachments.length) {
      q.innerHTML = '<p class="empty-msg">Nenhuma imagem preparada.</p>';
      return;
    }
    state.attachments.forEach((src, i) => {
      const wrap = document.createElement('div');
      wrap.innerHTML = `<img src="${src}" alt="Prévia OLHO ${i + 1}"><button class="danger-btn" type="button" style="width:100%;margin-top:4px">Remover</button>`;
      wrap.querySelector('button').onclick = () => { state.attachments.splice(i, 1); renderAttachments(); renderOlhoView(); };
      q.append(wrap);
    });
  }

  // PROBLEM 2 FIX: Visão de Tela (getDisplayMedia + HTTPS + Android diagnostics + manual capture)
  function getScreenCompatibility() {
    const isAndroid = /Android/i.test(navigator.userAgent);
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const hasApi = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');
    return {
      https: window.isSecureContext,
      hasApi,
      isAndroid,
      isMobile,
      supported: window.isSecureContext && hasApi && !isAndroid,
    };
  }

  async function startScreenShare() {
    const compat = getScreenCompatibility();
    if (!compat.https) {
      const msg = 'Visão de tela exige HTTPS ou localhost.';
      showToast(msg);
      logError('Visão', 'Visão de Tela', msg);
      return;
    }
    if (!compat.hasApi) {
      const msg = compat.isAndroid
        ? 'Navegadores Android não suportam getDisplayMedia. Use "Enviar Captura de Tela Manual".'
        : 'Este navegador não suporta captura de tela via getDisplayMedia.';
      showToast(msg);
      return;
    }

    stopScreenShare();
    try {
      state.stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = state.stream.getVideoTracks()[0];
      if (!track) throw new Error('Nenhuma trilha de vídeo recebida.');
      track.addEventListener('ended', stopScreenShare);

      $('shareBanner').hidden = false;
      $('screenDot').classList.add('active');
      const vid = $('screenPreviewVideo');
      if (vid) {
        vid.srcObject = state.stream;
        vid.hidden = false;
      }
      if ($('screenStateText')) $('screenStateText').textContent = '● Compartilhamento ativo — nenhuma captura é enviada sem sua ação.';
      logActivity('Visão de Tela', 'Compartilhamento iniciado pelo usuário.');
      showToast('Tela compartilhada. Clique em "Capturar Quadro Manual" quando quiser enviar uma imagem.');
    } catch (err) {
      stopScreenShare();
      if (err.name !== 'NotAllowedError') {
        const msg = `Não foi possível iniciar captura: ${err.message || err.name}`;
        showToast(msg);
        logError('Visão', 'Visão de Tela', msg);
      } else {
        showToast('Permissão de compartilhamento cancelada.');
      }
    }
  }

  function stopScreenShare() {
    if (state.stream) {
      state.stream.getTracks().forEach((t) => t.stop());
      state.stream = null;
    }
    $('shareBanner').hidden = true;
    $('screenDot').classList.remove('active');
    const vid = $('screenPreviewVideo');
    if (vid) {
      vid.pause();
      vid.srcObject = null;
      vid.hidden = true;
    }
    if ($('screenStateText')) $('screenStateText').textContent = 'Compartilhamento inativo.';
  }

  async function captureSharedScreen() {
    if (!state.eyeEnabled) return showToast('Ative o OLHO antes de capturar um quadro.');
    if (!state.stream) return showToast('Inicie primeiro o compartilhamento de tela.');
    if (state.attachments.length >= MAX_ATTACHMENTS) return showToast('Limite de 4 imagens por mensagem.');

    const video = document.createElement('video');
    video.srcObject = state.stream;
    video.muted = true;
    video.playsInline = true;

    try {
      await Promise.race([
        new Promise((resolve, reject) => {
          video.onloadeddata = () => resolve();
          video.onerror = () => reject(new Error('Falha ao ler vídeo da tela.'));
          video.play().catch(reject);
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Tempo limite ao capturar quadro da tela.')), 4000)),
      ]);

      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      const w = Math.min(vw, MAX_IMAGE_SIDE);
      const h = Math.max(1, Math.round((w * vh) / vw));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(video, 0, 0, w, h);
      state.attachments.push(canvas.toDataURL('image/jpeg', 0.84));
      renderAttachments();
      logActivity('Visão de Tela', 'Quadro capturado manualmente e anexado ao OLHO.');
      showToast('Quadro capturado! Só será enviado quando você enviar a mensagem no Chat.');
    } catch (err) {
      showToast(err.message);
      logError('Visão', 'Visão de Tela', err.message);
    } finally {
      video.pause();
      video.srcObject = null;
    }
  }

  function renderScreenView() {
    const compat = getScreenCompatibility();
    $('screenCompatReport').innerHTML = `
      <div class="check-row"><span>Contexto Seguro (HTTPS/localhost)</span><strong class="${compat.https ? 'tone-ok' : 'tone-err'}">${compat.https ? 'Sim' : 'Não'}</strong></div>
      <div class="check-row"><span>API getDisplayMedia</span><strong class="${compat.hasApi ? 'tone-ok' : 'tone-warn'}">${compat.hasApi ? 'Disponível' : 'Indisponível'}</strong></div>
      <div class="check-row"><span>Dispositivo</span><strong>${compat.isAndroid ? 'Android (use captura manual)' : (compat.isMobile ? 'Mobile' : 'Desktop')}</strong></div>
    `;
    $('screenStartBtn').disabled = !compat.https || !compat.hasApi;
  }

  // Memory View
  function renderMemoryView() {
    $('toggleMemoryEnabled').textContent = state.memoryEnabled ? 'Memória: Ativa' : 'Memória: Desativada';
    const q = ($('memorySearch').value || '').trim().toLocaleLowerCase('pt-BR');
    const filtered = state.memory.filter((m) => !q || m.text.toLocaleLowerCase('pt-BR').includes(q) || m.category.toLocaleLowerCase('pt-BR').includes(q));
    $('memCountLabel').textContent = String(state.memory.length);
    const box = $('memoryList');
    box.replaceChildren();
    if (!filtered.length) {
      box.innerHTML = '<p class="empty-msg">Nenhuma memória encontrada.</p>';
    } else {
      filtered.forEach((m) => {
        const idx = state.memory.indexOf(m);
        const row = document.createElement('div');
        row.className = 'memory-item';
        row.innerHTML = `<div><strong>${esc(m.category)}</strong><div>${esc(m.text)}</div></div><div class="inline-btns"><button class="secondary-btn" type="button">Editar</button><button class="danger-btn" type="button">Apagar</button></div>`;
        const [editBtn, delBtn] = row.querySelectorAll('button');
        editBtn.onclick = () => {
          const next = prompt('Editar memória:', m.text);
          if (next && next.trim()) {
            state.memory[idx].text = next.trim().slice(0, 500);
            saveState();
            renderMemoryView();
          }
        };
        delBtn.onclick = () => {
          state.memory.splice(idx, 1);
          saveState();
          renderMemoryView();
        };
        box.append(row);
      });
    }
    if ($('nexusEvolutionConsoleMount') && window.NexusEvolutionUi) {
      window.NexusEvolutionUi.mount($('nexusEvolutionConsoleMount'), { apiFetch, showToast });
    }
  }

  // Projects & Missions
  function renderProjectsView() {
    $('projCountLabel').textContent = String(state.projects.length);
    const box = $('projectsList');
    box.replaceChildren();
    if (!state.projects.length) {
      box.innerHTML = '<p class="empty-msg">Nenhum projeto criado ainda.</p>';
    } else {
      state.projects.forEach((p) => {
        const active = state.activeProjectId === p.id;
        const row = document.createElement('div');
        row.className = 'archive-item';
        row.innerHTML = `
          <div class="panel-head-row">
            <strong>${esc(p.name)} ${active ? '· (Ativo no Chat)' : ''}</strong>
            <span class="tone-muted">${esc(p.stack)}</span>
          </div>
          <p class="panel-note">${esc(p.notes || 'Sem notas.')}</p>
          <div class="inline-btns">
            <button class="primary-btn" type="button">${active ? 'Projeto Ativo' : 'Usar no Chat'}</button>
            <button class="danger-btn" type="button">Excluir</button>
          </div>
        `;
        const [useBtn, delBtn] = row.querySelectorAll('button');
        useBtn.onclick = () => {
          state.activeProjectId = active ? '' : p.id;
          saveState();
          renderProjectsView();
          showToast(state.activeProjectId ? `Projeto "${p.name}" vinculado ao Chat.` : 'Contexto de projeto desvinculado.');
        };
        delBtn.onclick = () => {
          state.projects = state.projects.filter((x) => x.id !== p.id);
          if (state.activeProjectId === p.id) state.activeProjectId = '';
          saveState();
          renderProjectsView();
          renderNexusScore();
        };
        box.append(row);
      });
    }
    syncMissionProjectDropdown();
  }

  function syncMissionProjectDropdown() {
    const sel = $('missProjectInput');
    if (!sel) return;
    sel.innerHTML = '<option value="">Geral</option>' + state.projects.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  }

  function renderMissionsView() {
    syncMissionProjectDropdown();
    $('missCountLabel').textContent = String(state.missions.length);
    const box = $('missionsList');
    box.replaceChildren();
    if (!state.missions.length) {
      box.innerHTML = '<p class="empty-msg">Nenhuma missão criada. Crie tarefas ou peça ao agente PLANNER.</p>';
      return;
    }
    state.missions.forEach((m) => {
      const done = (m.steps || []).filter((s) => s.done).length;
      const total = (m.steps || []).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const card = document.createElement('article');
      card.className = 'archive-item';
      card.innerHTML = `
        <div class="panel-head-row">
          <strong>${esc(m.title)}</strong>
          <span class="tabular-nums ${m.status === 'concluida' ? 'tone-ok' : 'tone-muted'}">${esc(m.agent)} · ${done}/${total} (${pct}%) · ${esc(m.status)}</span>
        </div>
        <div class="check-stack">
          ${(m.steps || []).map((st, si) => `<label><input type="checkbox" data-step-idx="${si}" ${st.done ? 'checked' : ''}> ${esc(st.text)}</label>`).join('')}
        </div>
        <div class="inline-btns" style="margin-top:8px">
          <button class="secondary-btn" data-miss-pause type="button">${m.status === 'pausada' ? 'Retomar' : 'Pausar'}</button>
          <button class="primary-btn" data-miss-exec type="button">Executar Etapa com Agente</button>
          <button class="danger-btn" data-miss-del type="button">Excluir</button>
        </div>
      `;
      card.querySelectorAll('[data-step-idx]').forEach((cb) => {
        cb.onchange = () => {
          const wasCompleted = m.status === 'concluida';
          m.steps[Number(cb.dataset.stepIdx)].done = cb.checked;
          const allDone = m.steps.length > 0 && m.steps.every((s) => s.done);
          m.status = allDone ? 'concluida' : 'ativa';
          if (allDone) {
            addSignal('Missão Concluída', m.title, 'common');
            if (!wasCompleted && state.auth.userAuthenticated) {
              fetch('/api/accounts?action=veyra_reward', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({ milestone: 'mission_completed', refId: m.id }),
              })
                .then((r) => (r.ok ? r.json() : null))
                .then((d) => {
                  if (d?.credited && d.user) {
                    handleUserUpdated(d.user);
                    showToast('+120 VEYRA recebidos pela conclusão da missão!');
                  }
                })
                .catch(() => {});
            }
          }
          saveState();
          renderMissionsView();
          renderNexusScore();
        };
      });
      card.querySelector('[data-miss-pause]').onclick = () => {
        m.status = m.status === 'pausada' ? 'ativa' : 'pausada';
        saveState();
        renderMissionsView();
      };
      card.querySelector('[data-miss-exec]').onclick = () => {
        const nextStep = (m.steps || []).find((s) => !s.done);
        navigate('chat');
        sendMessage(`Missão: "${m.title}". Execute/oriente a próxima etapa: "${nextStep ? nextStep.text : 'Revisão final'}".`, m.agent);
      };
      card.querySelector('[data-miss-del]').onclick = () => {
        state.missions = state.missions.filter((x) => x.id !== m.id);
        saveState();
        renderMissionsView();
        renderNexusScore();
      };
      box.append(card);
    });
  }

  function updateInspectorUi(info) {
    const card = $('globeOutageCard');
    if (!info) {
      if (card) card.hidden = true;
      return;
    }
    if (card) card.hidden = false;
    if ($('inspRouteEndpoints')) $('inspRouteEndpoints').textContent = info.endpoints || 'EU-LHR → SG-SIN';
    if ($('inspCableName')) $('inspCableName').textContent = info.cableName || 'Subsea Trunk';
    if ($('inspStatusPill')) $('inspStatusPill').textContent = info.statusLabel || 'OPERACIONAL · REAL';
    if ($('inspKm')) $('inspKm').textContent = info.lengthKm || '-- km';
    if ($('inspTbps')) $('inspTbps').textContent = info.capTbps || '-- Tbps';
    if ($('inspMs')) $('inspMs').textContent = info.impactMs || '+0 ms';

    // Synchronize Immersive HUD Floating Inspector Card
    if ($('immCardEndpoints')) $('immCardEndpoints').textContent = info.endpoints || 'EU-LHR → SG-SIN';
    if ($('immCardName')) $('immCardName').textContent = info.cableName || 'Subsea Optical Trunk';
    if ($('immCardKm')) $('immCardKm').textContent = info.lengthKm || '19,036 km';
    if ($('immCardTbps')) $('immCardTbps').textContent = info.capTbps || '93.2 Tbps';
    if ($('immCardMs')) $('immCardMs').textContent = info.impactMs || '+0 ms';
    if ($('immCardStatusText')) {
      const isSevered = info.impactMs && info.impactMs !== '+0 ms' && info.impactMs !== '0 ms (7 ms RTT)';
      $('immCardStatusText').textContent = info.statusLabel || (isSevered ? 'STATUS: MANUTENÇÃO ATIVA / CORTE SUBMARINO' : 'STATUS: OPERACIONAL · REPARO DWDM DISPONÍVEL');
      $('immCardStatusText').classList.toggle('cut', !!isSevered);
    }
    if ($('immCardPill')) {
      const isSevered = info.impactMs && info.impactMs !== '+0 ms' && info.impactMs !== '0 ms (7 ms RTT)';
      $('immCardPill').textContent = isSevered ? 'MANUTENÇÃO' : 'CABO ATIVO';
    }

    const svgWrap = $('inspSvgWrap');
    if (svgWrap && Array.isArray(info.routePoints) && info.routePoints.length >= 2) {
      const pts = info.routePoints;
      const cutIdx = Number.isInteger(info.cutSegIdx) ? info.cutSegIdx : Math.floor(pts.length / 2);
      const segs = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        const isCut = i === cutIdx;
        segs.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${isCut ? '#ff335a' : '#3ad5ff'}" stroke-width="${isCut ? '2.6' : '1.9'}" ${isCut ? 'stroke-dasharray="4 3"' : ''} stroke-linecap="round" />`);
      }
      const [fx, fy] = pts[Math.min(cutIdx, pts.length - 1)];
      const [sx, sy] = pts[0];
      const [ex, ey] = pts[pts.length - 1];
      svgWrap.innerHTML = `<svg viewBox="0 0 160 84" preserveAspectRatio="none">
        <path d="M8,66 Q32,48 54,60 T106,52 T152,66" fill="none" stroke="rgba(88,208,255,0.16)" stroke-width="1"/>
        <path d="M12,24 Q48,14 78,34 T144,26" fill="none" stroke="rgba(88,208,255,0.14)" stroke-width="1"/>
        ${segs.join('')}
        <circle cx="${sx}" cy="${sy}" r="3.2" fill="#7ee8ff" />
        <circle cx="${ex}" cy="${ey}" r="3.2" fill="#7ee8ff" />
        <circle cx="${fx}" cy="${fy}" r="6.5" fill="rgba(255,51,90,0.28)" />
        <circle cx="${fx}" cy="${fy}" r="3.2" fill="#ff335a" />
      </svg>`;
    }
  }

  function updateOutageSimUi(scenario) {
    if (!scenario) return;
    state.selectedOutageId = scenario.id;
    if ($('outageBadgeText')) $('outageBadgeText').textContent = scenario.badge || 'NOMINAL · EM TEMPO REAL';
    if ($('stageRouteSummary')) {
      const realPing = state.serverPingMs !== null ? `${state.serverPingMs} MS (RTT REAL)` : 'MEDINDO RTT…';
      $('stageRouteSummary').textContent = scenario.id === 'normal'
        ? `NEXUS BACKBONE · APP ${realPing}`
        : `${scenario.fault?.endpoints || scenario.name} · ${scenario.badge}`;
    }
    const subseaOpen = Math.max(680, 714 - (scenario.corridors?.length || 0) * 12);
    if ($('cardRoutesVal')) $('cardRoutesVal').textContent = String(subseaOpen);
    if ($('cardRoutesDelta')) {
      $('cardRoutesDelta').textContent = scenario.id === 'normal' ? '714 Subsea' : `${subseaOpen}/714 Ativos`;
      $('cardRoutesDelta').className = `tcard-delta ${scenario.id === 'normal' ? 'tone-ok' : 'tone-warn'}`;
    }
    const hopsBox = $('outageHopsStrip');
    if (hopsBox && Array.isArray(scenario.hops)) {
      hopsBox.innerHTML = scenario.hops.map((h) => `
        <span class="outage-hop-chip ${h.cut ? 'cut' : ''}">${esc(h.hop)} · ${esc(h.ms)}</span>
      `).join('');
    }
    document.querySelectorAll('.outage-pill-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.outageId === scenario.id);
    });

    // Update Immersive Telemetry & Hops List
    const immHops = $('immHopsList');
    if (immHops && Array.isArray(scenario.hops)) {
      immHops.innerHTML = scenario.hops.map((h) => `
        <div class="ihud-hop-item ${h.cut ? 'cut' : ''}">
          <strong>${esc(h.hop)}</strong>
          <span>${esc(h.ms)}</span>
        </div>
      `).join('');
    }
    if ($('immLatencyVal')) {
      const baseMs = state.serverPingMs || state.regionalEdge?.ms || 0;
      const displayMs = baseMs ? (scenario.id === 'normal' ? baseMs : baseMs + (scenario.deltaMs || 0)) : null;
      $('immLatencyVal').textContent = displayMs ? `${displayMs} ms` : '-- ms';
    }
    document.querySelectorAll('.imm-scenario-btn').forEach((b) => {
      const isNominal = b.dataset.immOutage === 'normal';
      const isMatch = b.dataset.immOutage === scenario.id;
      b.classList.toggle(isNominal ? 'nominal-active' : 'active', isMatch);
    });

    // Update floating inspector card ONLY when there is an active fault scenario (keep clean in nominal mode)
    if (scenario.fault) {
      updateInspectorUi(scenario.fault);
    } else {
      updateInspectorUi(null);
      const rttTxt = state.serverPingMs !== null ? `${state.serverPingMs} ms RTT real` : 'Nominal';
      if ($('immCardEndpoints')) $('immCardEndpoints').textContent = 'BR-GRU ↔ EU-LHR ↔ SG-SIN';
      if ($('immCardName')) $('immCardName').textContent = 'Dorsal Óptica Global (Nominal)';
      if ($('immCardKm')) $('immCardKm').textContent = '18 Dorsais DWDM';
      if ($('immCardTbps')) $('immCardTbps').textContent = '1.286 Estações';
      if ($('immCardMs')) $('immCardMs').textContent = `0 ms (${rttTxt})`;
      if ($('immCardStatusText')) {
        $('immCardStatusText').textContent = 'STATUS: OPERACIONAL · 100% NOMINAL';
        $('immCardStatusText').classList.remove('cut');
      }
      if ($('immCardPill')) $('immCardPill').textContent = 'CABO ATIVO';
    }
  }

  function updateHubTooltipUi(hub) {
    if (!hub) return;
    if ($('hubTipName')) $('hubTipName').textContent = hub.name;
    if ($('hubTipCode')) $('hubTipCode').textContent = hub.code;
    if ($('hubTipRegion')) $('hubTipRegion').textContent = hub.region;
    if ($('hubTipCap')) $('hubTipCap').textContent = hub.cap;
  }

  function renderGlobalHeroTelemetry() {
    drawSvgSparkline('sparkRoutes', state.routesHistory, '#34d399');
    drawSvgSparkline('sparkTraffic', state.trafficHistory, '#3b82f6');
    if (state.latencyHistory.length > 0) {
      drawSvgSparkline('sparkLatency', state.latencyHistory, '#2ac8ff');
      drawSvgSparkline('sparkNode', state.latencyHistory.map((v) => Math.max(10, 100 - Math.min(80, v / 4))), '#34d399');
    } else {
      drawSvgSparkline('sparkLatency', [0, 0], '#2ac8ff');
      drawSvgSparkline('sparkNode', [0, 0], '#34d399');
    }

    const scenarios = window.NexusEarthGlobe?.getOutageScenarios?.() || [];
    const pillBox = $('outageScenarioList');
    if (pillBox && scenarios.length > 0) {
      if (!pillBox.dataset.bound) {
        pillBox.dataset.bound = '1';
        pillBox.innerHTML = scenarios.map((sc) => `
          <button class="outage-pill-btn ${sc.id === state.selectedOutageId ? 'active' : ''}" data-outage-id="${esc(sc.id)}" type="button">${esc(sc.name)}</button>
        `).join('');
        pillBox.querySelectorAll('.outage-pill-btn').forEach((b) => {
          b.onclick = () => {
            if (globe && typeof globe.setOutageScenario === 'function') {
              const sc = globe.setOutageScenario(b.dataset.outageId);
              updateOutageSimUi(sc);
            }
          };
        });
      }
      const cur = scenarios.find((s) => s.id === state.selectedOutageId) || scenarios[0];
      updateOutageSimUi(cur);
    }

    const hubs = window.NexusEarthGlobe?.getHubs?.() || [];
    if (hubs.length && $('hubTipName') && $('hubTipName').textContent === 'São Paulo') {
      updateHubTooltipUi(hubs[0]);
    }
  }

  // Central Dashboard & Telemetry
  function renderCentral() {
    renderGlobalHeroTelemetry();
    renderCentralValkyrieBanner();
    renderCentralDock();
    renderRightTelemetry();
    renderNexusScore();
  }

  function renderCentralDock() {
    const tab = state.centralDockTab;
    document.querySelectorAll('[data-dock-tab]').forEach((b) => b.classList.toggle('active', b.dataset.dockTab === tab));
    const body = $('centralDockBody');
    if (!body) return;
    if (isGuestSession() && tab !== 'convs') {
      body.innerHTML = '<p class="empty-msg">Recurso disponível apenas após entrar com sua conta. <button class="text-link" id="dockGuestAuthBtn" type="button">Entrar / Criar Conta</button></p>';
      const btn = body.querySelector('#dockGuestAuthBtn');
      if (btn) btn.onclick = () => getAccountUiContext().openAuth();
      return;
    }
    if (tab === 'convs') {
      body.innerHTML = state.conversations.length === 0
        ? '<p class="empty-msg">Nenhuma conversa iniciada ainda. Escreva abaixo ou clique em Nova Conversa.</p>'
        : state.conversations.slice(0, 5).map((c) => `
          <div class="check-row">
            <span>${esc(c.title)} <small class="tone-muted">(${c.messages.length} msgs)</small></span>
            <button class="secondary-btn" data-open-conv="${esc(c.id)}" type="button">Abrir</button>
          </div>
        `).join('');
      body.querySelectorAll('[data-open-conv]').forEach((b) => {
        b.onclick = () => { state.activeId = b.dataset.openConv; navigate('chat'); };
      });
    } else if (tab === 'projs') {
      body.innerHTML = state.projects.length === 0
        ? '<p class="empty-msg">Nenhum projeto cadastrado. <button class="text-link" data-nav-jump="projects" type="button">Criar projeto</button></p>'
        : state.projects.slice(0, 5).map((p) => `<div class="check-row"><span>${esc(p.name)}</span><small class="tone-muted">${esc(p.stack)}</small></div>`).join('');
      body.querySelectorAll('[data-nav-jump]').forEach((b) => { b.onclick = () => navigate(b.dataset.navJump); });
    } else if (tab === 'miss') {
      body.innerHTML = state.missions.length === 0
        ? '<p class="empty-msg">Nenhuma missão ativa. <button class="text-link" data-nav-jump="missions" type="button">Criar missão</button></p>'
        : state.missions.slice(0, 5).map((m) => `<div class="check-row"><span>${esc(m.title)}</span><small class="tone-muted">${esc(m.status)}</small></div>`).join('');
      body.querySelectorAll('[data-nav-jump]').forEach((b) => { b.onclick = () => navigate(b.dataset.navJump); });
    } else {
      // Session Recap (Extra 22)
      const acts = state.activityLogs.slice(0, 8);
      body.innerHTML = `
        <div class="panel-head-row">
          <strong>Resumo Real desta Sessão</strong>
          <button class="secondary-btn" id="saveRecapBtn" type="button">Salvar no Data Archive</button>
        </div>
        ${acts.length === 0 ? '<p class="empty-msg">Nenhuma atividade registrada nesta sessão ainda.</p>' : acts.map((a) => `<div class="feed-item"><span class="tabular-nums">${new Date(a.at).toLocaleTimeString('pt-BR')}</span><span class="feed-mod">${esc(a.module)}</span><span>${esc(a.message)}</span></div>`).join('')}
      `;
      const saveBtn = body.querySelector('#saveRecapBtn');
      if (saveBtn) {
        saveBtn.onclick = () => {
          saveToArchive({
            title: `Session Recap (${new Date().toLocaleDateString('pt-BR')})`,
            category: 'Logs',
            tags: ['session-recap'],
            content: acts.map((a) => `[${new Date(a.at).toLocaleTimeString('pt-BR')}] ${a.module}: ${a.message}`).join('\n') || 'Sessão sem atividades.',
          });
          showToast('Session Recap salvo no Data Archive!');
        };
      }
    }
  }

  let lastRightTelemetrySig = '';
  function renderRightTelemetry() {
    if ($('rightAiState')) {
      const activeProv = state.health?.providers?.active;
      $('rightAiState').textContent = state.health?.configured
        ? (activeProv === 'infinall' ? 'Infinall Ativo' : `${(activeProv || 'Cofre IA').toUpperCase()} Ativo`)
        : 'Neural Free';
      $('rightAiState').className = state.health?.configured ? 'tone-ok' : 'tone-cyan';
    }
    if ($('rightAuthState')) {
      const user = state.auth?.user || null;
      const isCreator = Boolean(user?.isCreator);
      $('rightAuthState').textContent = isCreator
        ? 'Criador Verificado'
        : (isGuestSession()
          ? 'Convidado (Limitado)'
          : (user?.accessStatus === 'active'
            ? 'Beta Fechada (Ativo)'
            : (state.auth?.closedBeta ? 'Beta Fechada' : (state.auth.required ? 'Protegido' : 'Acesso Local'))));
    }
    if ($('rightMemState')) {
      $('rightMemState').textContent = isGuestSession() ? 'Bloqueada (Convidado)' : (state.memoryEnabled ? `${state.memory.length} itens` : 'Desativada');
    }

    const isCreator = Boolean(state.auth?.user?.isCreator);
    const sig = `${isCreator ? '1' : '0'}|${state.activeWorkingAgent || ''}|${state.workspaceProfile}|${state.activityLogs[0]?.id || ''}|${state.activityLogs.length}`;
    if (sig === lastRightTelemetrySig) return;
    lastRightTelemetrySig = sig;

    const agentBox = $('rightAgentList');
    if (agentBox && window.OrionCore) {
      const visibleAgents = Object.values(window.OrionCore.AGENTS).filter((ag) => isCreator || ag.id !== 'arvion');
      if ($('hudAgentsTitle')) $('hudAgentsTitle').textContent = `Agentes Ativos (${visibleAgents.length})`;
      agentBox.innerHTML = visibleAgents.map((ag) => {
        const working = state.activeWorkingAgent === ag.id;
        return `
          <button class="agent-row ${working ? 'working' : ''}" data-pick-agent="${ag.id}" type="button">
            <span><span class="agent-name">${esc(ag.name)}</span><span class="agent-role">${esc(ag.role)}</span></span>
            <span class="agent-state">${working ? '● Ativo' : 'Ocioso'}</span>
          </button>
        `;
      }).join('');
      agentBox.querySelectorAll('[data-pick-agent]').forEach((b) => {
        b.onclick = () => {
          navigate('chat');
          if ($('agentSelect')) $('agentSelect').value = b.dataset.pickAgent;
          window.__nexusSyncAgentPicker?.();
          if ($('messageInput')) $('messageInput').focus();
        };
      });
    }

    const toolsBox = $('rightQuickTools');
    if (toolsBox && window.NexusSkills) {
      const prof = WORKSPACE_PROFILES[state.workspaceProfile] || WORKSPACE_PROFILES.central;
      toolsBox.innerHTML = prof.tools.slice(0, 6).map((sid) => {
        const sk = window.NexusSkills.CATALOG.find((x) => x.id === sid);
        return sk ? `<button class="quick-tool-btn" data-qt-skill="${sk.id}" type="button">${esc(sk.name)}</button>` : '';
      }).join('');
      toolsBox.querySelectorAll('[data-qt-skill]').forEach((b) => {
        b.onclick = () => openSkill(b.dataset.qtSkill);
      });
    }

    const feedBox = $('rightActivityFeed');
    if (feedBox) {
      feedBox.innerHTML = state.activityLogs.length === 0
        ? '<p class="empty-msg">Aguardando atividades…</p>'
        : state.activityLogs.slice(0, 6).map((a) => `
          <div class="feed-item">
            <span class="tabular-nums">${new Date(a.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
            <span class="feed-mod">${esc(a.module)}</span>
            <span>${esc(a.message)}</span>
          </div>
        `).join('');
    }
  }

  function renderNexusScore() {
    if (!window.OrionCore) return;
    const sc = window.OrionCore.computeNexusScore(state);
    if ($('scoreMissions')) $('scoreMissions').textContent = `${sc.completedMissions}/${sc.totalMissions}`;
    if ($('scoreChecks')) $('scoreChecks').textContent = String(sc.checksRun);
    if ($('scoreErrors')) $('scoreErrors').textContent = String(sc.errorsCount);
    if ($('scoreRatioText')) $('scoreRatioText').textContent = sc.missionCompletionPct !== null ? `${sc.missionCompletionPct}%` : 'Indisponível';
  }

  function updateNotifBadge() {
    const unread = state.signals.filter((s) => !s.read).length;
    $('notifCount').hidden = unread === 0;
    $('notifCount').textContent = String(unread);
  }

  // Command Matrix Modal (Skill 01)
  function openCommandMatrix() {
    $('commandMatrixModal').hidden = false;
    $('cmdPaletteSearch').value = '';
    renderCommandMatrixList();
    $('cmdPaletteSearch').focus();
  }

  function renderCommandMatrixList() {
    const q = ($('cmdPaletteSearch').value || '').trim().toLocaleLowerCase('pt-BR');
    const isCreator = Boolean(state.auth?.user?.isCreator);
    const commands = [
      ...Object.entries(VIEW_TITLES)
        .filter(([id]) => !getBlockedReasonForView(id))
        .map(([id, title]) => ({ label: `Abrir Módulo: ${title}`, target: `nav:${id}` })),
      ...(window.NexusSkills?.CATALOG || []).map((s) => ({ label: `Skill ${s.num}: ${s.name}`, target: `skill:${s.id}` })),
      { label: 'Identidade: Imagem do App Nexus (Valkyrie Arise)', target: 'action:valkyrie-art' },
      { label: 'Configurações: Personalizar Interface e Gráficos', target: 'nav:settings' },
      { label: 'Ação: Nova Conversa', target: 'action:new-chat' },
      ...(isCreator ? [
        { label: 'Admin: Central Beta & Contas', target: 'nav:beta-admin' },
        { label: 'Ação: Verificar Sistema (System Manager)', target: 'action:verify' },
      ] : []),
      { label: 'Ação: Alternar OLHO', target: 'action:toggle-eye' },
      ...state.customCommands,
    ].filter((c) => !q || c.label.toLocaleLowerCase('pt-BR').includes(q));

    const list = $('cmdPaletteList');
    list.replaceChildren();
    commands.slice(0, 20).forEach((cmd) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cmd-item';
      btn.innerHTML = `<span>${esc(cmd.label)}</span><small class="tone-muted">${esc(cmd.target)}</small>`;
      btn.onclick = () => {
        $('commandMatrixModal').hidden = true;
        runCommandTarget(cmd.target);
      };
      list.append(btn);
    });
  }

  function runCommandTarget(target) {
    if (target.startsWith('nav:')) navigate(target.slice(4));
    else if (target.startsWith('skill:')) openSkill(target.slice(6));
    else if (target === 'action:valkyrie-art') openValkyrieLightbox();
    else if (target === 'action:new-chat') createConversation();
    else if (target === 'action:verify') { navigate('system'); runFullVerification(); }
    else if (target === 'action:toggle-eye') setEye(!state.eyeEnabled);
  }

  function openSkill(skillId) {
    state.activeSkillId = skillId;
    navigate('skills');
  }

  // Archive, Cards & Backup Helpers
  function saveToArchive(item) {
    state.archive.unshift({ id: `arc-${Date.now()}`, createdAt: Date.now(), ...item });
    saveState();
    logActivity('Data Archive', `Item salvo: ${item.title}`);
  }

  function addKnowledgeCard(card) {
    state.cards.unshift({ id: `kc-${Date.now()}`, createdAt: Date.now(), ...card });
    saveState();
    logActivity('Knowledge Cards', `Cartão criado: ${card.title}`);
  }

  function downloadText(filename, text, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function downloadJson(filename, data) {
    downloadText(filename, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
  }

  function exportBackupBundle(opts = { conversations: true, memory: true, projects: true, missions: true, archive: true }) {
    const bundle = {
      app: 'NERVIY-NERO',
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
    };
    if (opts.conversations) bundle.conversations = state.conversations;
    if (opts.memory) bundle.memory = state.memory;
    if (opts.projects) { bundle.projects = state.projects; bundle.milestones = state.milestones; }
    if (opts.missions) bundle.missions = state.missions;
    if (opts.archive) { bundle.archive = state.archive; bundle.cards = state.cards; bundle.flows = state.flows; }
    bundle.settings = state.hudConfig;
    bundle.valkyrieConfig = state.valkyrieConfig;
    state.lastBackupAt = Date.now();
    saveState();
    downloadJson(`nexus-orion-backup-${Date.now()}.json`, bundle);
    logActivity('Backup Protocol', 'Backup completo exportado.');
    showToast('Backup exportado!');
  }

  function restoreBackupBundle(bundle) {
    if (Array.isArray(bundle.conversations)) state.conversations = bundle.conversations;
    if (Array.isArray(bundle.memory)) state.memory = bundle.memory;
    if (Array.isArray(bundle.projects)) state.projects = bundle.projects;
    if (Array.isArray(bundle.milestones)) state.milestones = bundle.milestones;
    if (Array.isArray(bundle.missions)) state.missions = bundle.missions;
    if (Array.isArray(bundle.archive)) state.archive = bundle.archive;
    if (Array.isArray(bundle.cards)) state.cards = bundle.cards;
    if (Array.isArray(bundle.flows)) state.flows = bundle.flows;
    if (bundle.settings) state.hudConfig = { ...state.hudConfig, ...bundle.settings };
    if (bundle.valkyrieConfig) state.valkyrieConfig = { ...state.valkyrieConfig, ...bundle.valkyrieConfig };
    applyHudConfig();
    saveState();
    logActivity('Backup Protocol', 'Backup restaurado mediante confirmação do usuário.');
    showToast('Backup restaurado com sucesso.');
  }

  function createBridgeApi() {
    return {
      getState: () => state,
      navigate,
      openSkill,
      openCommandMatrix,
      runCommandTarget,
      pulseGlobe,
      toast: showToast,
      formatDuration,
      runFullVerification,
      syncStateToServer,
      downloadJson,
      downloadText,
      exportBackupBundle,
      restoreBackupBundle,
      askAiDirect,
      sendPromptToChat: (prompt, agentId) => {
        navigate('chat');
        sendMessage(prompt, agentId);
      },
      setSystemTab: (t) => { state.systemTab = t; },
      setErrorFilter: (f) => { state.errorFilter = f; },
      clearErrorLogs: () => { state.errorLogs = []; saveState(); renderNexusScore(); syncGlobeTelemetry(); },
      toggleModule: (modId) => {
        if (state.disabledModules.includes(modId)) state.disabledModules = state.disabledModules.filter((x) => x !== modId);
        else state.disabledModules.push(modId);
        saveState();
        logActivity('System Manager', `Módulo "${modId}" alterado.`);
      },
      setSkillFilter: (f) => { state.skillFilter = f; },
      setSkillSearch: (s) => { state.skillSearch = s; },
      toggleFavoriteSkill: (id) => {
        if (state.favoriteSkills.includes(id)) state.favoriteSkills = state.favoriteSkills.filter((x) => x !== id);
        else state.favoriteSkills.push(id);
        saveState();
      },
      addCustomCommand: (label, target) => { state.customCommands.push({ label, target }); saveState(); },
      deleteCustomCommand: (idx) => { state.customCommands.splice(idx, 1); saveState(); },
      setHoloElements: (els) => { state.holoElements = els; saveState(); },
      setDiffInputs: (l, r) => { state.diffLeft = l; state.diffRight = r; },
      saveToArchive,
      deleteArchiveItem: (id) => { state.archive = state.archive.filter((x) => x.id !== id); saveState(); },
      importArchiveItems: (arr) => {
        state.archive = [...arr.slice(0, 50), ...state.archive].slice(0, 120);
        saveState();
      },
      setArchiveSearch: (s) => { state.archiveSearch = s; },
      addMilestone: (m) => { state.milestones.push({ id: `ms-${Date.now()}`, done: false, ...m }); saveState(); },
      toggleMilestone: (id) => { const m = state.milestones.find((x) => x.id === id); if (m) m.done = !m.done; saveState(); },
      deleteMilestone: (id) => { state.milestones = state.milestones.filter((x) => x.id !== id); saveState(); },
      setSimState: (t, p) => { state.simType = t; state.simParams = p; },
      setFlows: (f) => { state.flows = f; saveState(); },
      addKnowledgeCard,
      deleteKnowledgeCard: (id) => { state.cards = state.cards.filter((x) => x.id !== id); saveState(); },
      setCardSearch: (s) => { state.cardSearch = s; },
      setFormatInput: (v) => { state.formatInput = v; },
      setActiveProject: (id) => { state.activeProjectId = id; saveState(); },
      updateHudConfig: (patch) => { state.hudConfig = { ...state.hudConfig, ...patch }; applyHudConfig(); saveState(); syncPreferencesToServer(); },
      setSignalFilter: (f) => { state.signalFilter = f; },
      markSignalRead: (id) => { const s = state.signals.find((x) => x.id === id); if (s) s.read = true; saveState(); updateNotifBadge(); },
      markAllSignalsRead: () => { state.signals.forEach((s) => { s.read = true; }); saveState(); updateNotifBadge(); },
      deleteSignal: (id) => { state.signals = state.signals.filter((x) => x.id !== id); saveState(); updateNotifBadge(); },
      setConstellation: (c) => { state.constellation = c; saveState(); },
      setCustomDeck: (d) => { state.customDeck = d; saveState(); },
      setLastProjectScan: (s) => { state.lastProjectScan = s; logActivity('Project Scanner', `${s.fileCount} arquivo(s) analisados.`); },
      getAuthHeaders,
      updateLatencyBadge,
      onAccountUpdated: (user) => handleUserUpdated(user),
      openAuth: () => getAccountUiContext().openAuth(),
      addReferenceItem: (item) => {
        state.references.unshift(item);
        state.references = state.references.slice(0, 30);
        saveState();
        logActivity('Referências', `Referência adicionada: ${item.title}`);
      },
      deleteReferenceItem: (id) => {
        state.references = state.references.filter((x) => x.id !== id);
        saveState();
      },
      attachDataImageToOlho: (dataUrl) => {
        setEye(true);
        if (state.attachments.length < MAX_ATTACHMENTS) {
          state.attachments.push(dataUrl);
          renderAttachments();
        }
      },
      openValkyrieLightbox,
      apiFetch,
      applyGameHubProfile: (spec) => {
        if (!spec) return;
        state.graphicsConfig = {
          ...(state.graphicsConfig || {}),
          preset: spec.graphicsPreset || 'medio',
          maxFps: Number(spec.targetFps || 60),
          dprCap: Number(spec.dprCap || 1.35),
          customMode: false,
        };
        applyGraphicsConfig();
        saveState();
        syncPreferencesToServer();
      },
      updateValkyrieConfig: (patch) => {
        state.valkyrieConfig = { ...state.valkyrieConfig, ...patch };
        applyValkyrieConfig();
        saveState();
        syncPreferencesToServer();
      },
    };
  }

  let atmRaf = null;
  let atmTimer = null;
  function stopChatAtmosphere() {
    if (atmRaf) {
      cancelAnimationFrame(atmRaf);
      atmRaf = null;
    }
    if (atmTimer) {
      clearTimeout(atmTimer);
      atmTimer = null;
    }
  }

  let chatPointerVfx = { x: 0.5, y: 0.5, pulse: 0, active: false };
  function triggerChatVfxPulse(clientX, clientY) {
    const canvas = $('chatAtmosphereCanvas');
    if (!canvas || state.hudConfig?.uiMotionLevel === 'minimal') return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && Number.isFinite(clientX) && Number.isFinite(clientY)) {
      chatPointerVfx.x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      chatPointerVfx.y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    }
    chatPointerVfx.pulse = 1;
    chatPointerVfx.active = true;
  }

  function startChatAtmosphere() {
    stopChatAtmosphere();
    const canvas = $('chatAtmosphereCanvas');
    if (!canvas) return;
    const mode = state.hudConfig?.chatEnvMode || 'atmosphere';
    const motionLevel = state.hudConfig?.uiMotionLevel || '120hz-reactive';
    const quality = state.hudConfig?.visualQuality || 'AUTO';
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (mode === 'off' || motionLevel === 'minimal' || state.activeView !== 'chat') {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const wData = state.weatherData;
    const cond = wData?.conditionKey || 'clear';
    const isDay = wData ? Boolean(wData.isDay) : false;
    const count = quality === 'LOW' ? 18 : (motionLevel === '120hz-reactive' ? 48 : 30);
    const particles = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      v: 0.4 + Math.random() * 0.9,
      s: 1 + Math.random() * 2,
    }));

    const draw = () => {
      if (state.activeView !== 'chat' || (state.hudConfig?.chatEnvMode || 'atmosphere') === 'off' || state.hudConfig?.uiMotionLevel === 'minimal') {
        atmRaf = null;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width || window.innerWidth));
      const h = Math.max(240, Math.round(rect.height || window.innerHeight));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      if (mode === 'orbit') {
        const g = ctx.createRadialGradient(w * 0.78, h * 0.28, 12, w * 0.78, h * 0.28, 220);
        g.addColorStop(0, 'rgba(42, 200, 255, 0.28)');
        g.addColorStop(1, 'rgba(3, 8, 18, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(42, 200, 255, 0.14)';
        ctx.beginPath();
        ctx.arc(w * 0.78, h * 0.28, 110, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        if (isDay && cond === 'clear') {
          sky.addColorStop(0, 'rgba(20, 90, 150, 0.35)');
          sky.addColorStop(1, 'rgba(3, 8, 18, 0.05)');
        } else {
          sky.addColorStop(0, 'rgba(10, 32, 64, 0.42)');
          sky.addColorStop(1, 'rgba(3, 8, 18, 0.05)');
        }
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        for (const p of particles) {
          if (cond === 'rain' || cond === 'storm') {
            ctx.strokeStyle = 'rgba(130, 228, 255, 0.36)';
            ctx.beginPath();
            ctx.moveTo(p.x * w, p.y * h);
            ctx.lineTo(p.x * w - 3, p.y * h + 14);
            ctx.stroke();
            if (!reduced) {
              p.y += 0.015 * p.v;
              if (p.y > 1) p.y = 0;
            }
          } else {
            ctx.fillStyle = isDay ? 'rgba(255, 255, 255, 0.22)' : 'rgba(130, 228, 255, 0.42)';
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, p.s, 0, Math.PI * 2);
            ctx.fill();
            if (!reduced) {
              p.x += 0.0005 * p.v;
              if (p.x > 1) p.x = 0;
            }
          }
        }
      }

      if (state.hudConfig?.uiMotionLevel === '120hz-reactive' && !reduced && (chatPointerVfx.active || chatPointerVfx.pulse > 0.02)) {
        const px = chatPointerVfx.x * w;
        const py = chatPointerVfx.y * h;
        const halo = ctx.createRadialGradient(px, py, 6, px, py, 165);
        halo.addColorStop(0, `rgba(56, 189, 248, ${0.14 + chatPointerVfx.pulse * 0.2})`);
        halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, w, h);

        if (chatPointerVfx.pulse > 0.02) {
          ctx.strokeStyle = `rgba(125, 211, 252, ${chatPointerVfx.pulse * 0.45})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(px, py, (1 - chatPointerVfx.pulse) * 140 + 18, 0, Math.PI * 2);
          ctx.stroke();
          chatPointerVfx.pulse *= 0.91;
        }
      }

      if (!reduced) {
        if (navigator.webdriver) {
          atmTimer = setTimeout(() => { atmRaf = requestAnimationFrame(draw); }, 75);
        } else {
          atmRaf = requestAnimationFrame(draw);
        }
      }
    };
    draw();
  }

  async function fetchWeatherByQuery(params) {
    const statusEl = $('cfgWeatherStatus');
    const badgeEl = $('chatWeatherBadge');
    if (statusEl) statusEl.textContent = 'Consultando Open-Meteo…';
    try {
      const qs = new URLSearchParams(params);
      const r = await fetch(`/api/weather?${qs.toString()}`, { headers: getAuthHeaders() });
      const data = await r.json();
      if (!r.ok || !data.ok) throw new Error(data.error || `HTTP ${r.status}`);
      state.weatherData = data;
      if (params.city) {
        state.weatherCity = params.city;
        saveState();
      }
      const summary = `${data.locationLabel}: ${data.temperatureC}°C · ${data.conditionLabel} (${data.provider})`;
      if (statusEl) statusEl.textContent = summary;
      if (badgeEl) {
        badgeEl.textContent = `${data.locationLabel}: ${data.temperatureC}°C · ${data.conditionLabel}`;
        badgeEl.hidden = false;
      }
      if (state.activeView === 'chat') startChatAtmosphere();
      showToast(`Clima real carregado (${data.locationLabel}).`);
    } catch (err) {
      if (statusEl) statusEl.textContent = `Open-Meteo indisponível: ${err.message}`;
      showToast(err.message);
    }
  }

  function resizeTextarea() {
    const input = $('messageInput');
    if (!input) return;
    input.style.height = 'auto';
    if (input.scrollHeight > 0) {
      input.style.height = `${Math.max(42, Math.min(input.scrollHeight, 150))}px`;
    }
    if ($('charCount')) $('charCount').textContent = `${input.value.length} / 12000`;
  }

  const IMM_DRAWER_IDS = {
    stations: 'immStationsDrawer',
    telemetry: 'immTelemetryDrawer',
    inspector: 'immFloatingCard',
    scenarios: 'immScenariosDrawer',
  };

  function closeAllImmDrawers() {
    Object.values(IMM_DRAWER_IDS).forEach((id) => {
      if ($(id)) $(id).hidden = true;
    });
    document.querySelectorAll('[data-imm-toggle]').forEach((b) => {
      b.setAttribute('aria-pressed', 'false');
    });
  }

  function setImmDrawerState(name, open) {
    const id = IMM_DRAWER_IDS[name];
    const el = id ? $(id) : null;
    if (!el) return;
    const nextOpen = Boolean(open);
    if (nextOpen && window.innerWidth < 1100) {
      Object.entries(IMM_DRAWER_IDS).forEach(([otherName, otherId]) => {
        if (otherName !== name && $(otherId)) $(otherId).hidden = true;
      });
      document.querySelectorAll('[data-imm-toggle]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.immToggle === name));
      });
    } else {
      document.querySelectorAll(`[data-imm-toggle="${name}"]`).forEach((b) => {
        b.setAttribute('aria-pressed', String(nextOpen));
      });
    }
    el.hidden = !nextOpen;
  }

  function bindImmersiveGlobeControls() {
    const exitBtn = $('exitImmersiveGlobeBtn');
    if (exitBtn) {
      exitBtn.onclick = (e) => {
        e.stopPropagation();
        exitImmersiveGlobe();
      };
    }

    const stationsStrip = $('immersiveStationsStrip');
    if (stationsStrip) {
      stationsStrip.querySelectorAll('.station-chip').forEach((btn) => {
        btn.onclick = () => {
          stationsStrip.querySelectorAll('.station-chip').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const hubId = btn.dataset.hub;
          if (hubId && globe?.focusHub) {
            globe.focusHub(hubId);
            const hub = window.NexusEarthGlobe?.getHubs?.()?.find?.((h) => h.id === hubId);
            if (hub) updateHubTooltipUi(hub);
          }
        };
      });
    }

    const scenarios = window.NexusEarthGlobe?.getOutageScenarios?.() || [];
    const immScList = $('immScenarioList');
    if (immScList && scenarios.length > 0) {
      immScList.innerHTML = scenarios.map((sc) => `
        <button type="button" class="imm-scenario-btn ${sc.id === state.selectedOutageId ? (sc.id === 'normal' ? 'nominal-active' : 'active') : ''}" data-imm-outage="${esc(sc.id)}">
          <span>${sc.id === 'normal' ? '✦' : '⚡'}</span>
          <span>${esc(sc.name)}</span>
          <small class="tabular-nums">(${sc.id === 'normal' ? 'Nominal' : `+${sc.deltaMs}ms`})</small>
        </button>
      `).join('');

      immScList.querySelectorAll('.imm-scenario-btn').forEach((b) => {
        b.onclick = () => {
          if (!canRepairGlobe()) {
            showToast('Simulação e reparo de cabos desativados para esta conta.');
            return;
          }
          if (globe && typeof globe.setOutageScenario === 'function') {
            const sc = globe.setOutageScenario(b.dataset.immOutage);
            updateOutageSimUi(sc);
            window.NexusOrbitTrackHud?.pushEvent?.(`Corridor mode: ${sc.name}`);
            bindImmersiveGlobeControls();
          }
        };
      });
    }

    const immRepairBtn = $('immRepairCableBtn');
    if (immRepairBtn) {
      immRepairBtn.onclick = () => {
        if (!canRepairGlobe()) {
          showToast('Reparo de cabos bloqueado pela permissão da sua conta.');
          return;
        }
        if (globe?.repairCable) {
          const sc = globe.repairCable();
          updateOutageSimUi(sc);
          window.NexusOrbitTrackHud?.pushEvent?.('DWDM subsea cable repaired (Nominal)');
          showToast('✦ Rota óptica restaurada instantaneamente via DWDM!');
          bindImmersiveGlobeControls();
        }
      };
    }

    const immSeverBtn = $('immSeverCableBtn');
    if (immSeverBtn) {
      immSeverBtn.onclick = () => {
        if (!canRepairGlobe()) {
          showToast('Simulação de rompimento bloqueada pela permissão da sua conta.');
          return;
        }
        if (globe && typeof globe.setOutageScenario === 'function') {
          const scId = state.selectedOutageId === '2africa' ? 'red-sea' : '2africa';
          const sc = globe.setOutageScenario(scId);
          updateOutageSimUi(sc);
          window.NexusOrbitTrackHud?.pushEvent?.(`Fault simulated: ${sc.name}`);
          showToast(`⚡ Rompimento simulado em ${sc.name}. Telemetria atualizada!`);
          bindImmersiveGlobeControls();
        }
      };
    }

    const autoHealBtn = $('toggleAutoHealBtn');
    const autoHealLed = $('autoHealLed');
    state.autoHeal7ms = state.autoHeal7ms !== false;
    const triggerAutoHeal = (enabled) => {
      if (globe && typeof globe.setAutoRepair7ms === 'function') {
        globe.setAutoRepair7ms(enabled, (healed) => {
          if (healed) {
            updateOutageSimUi(healed.scenario || healed);
            window.NexusOrbitTrackHud?.pushEvent?.('Auto-Repair DWDM restored corridor');
            showToast('⚡ Auto-Reparo contínuo: rota corrigida automaticamente!');
          }
        });
      }
    };
    triggerAutoHeal(state.autoHeal7ms);

    if (autoHealBtn) {
      const updateAutoHealUi = () => {
        autoHealBtn.textContent = state.autoHeal7ms ? 'ON' : 'OFF';
        autoHealBtn.setAttribute('aria-checked', String(state.autoHeal7ms));
        autoHealBtn.classList.toggle('off', !state.autoHeal7ms);
        if (autoHealLed) autoHealLed.classList.toggle('off', !state.autoHeal7ms);
      };
      updateAutoHealUi();
      autoHealBtn.onclick = () => {
        if (!canRepairGlobe()) {
          showToast('Controle de Auto-Reparo 7ms bloqueado para esta conta.');
          return;
        }
        state.autoHeal7ms = !state.autoHeal7ms;
        saveState();
        triggerAutoHeal(state.autoHeal7ms);
        updateAutoHealUi();
        showToast(`Auto-Reparo contínuo ${state.autoHeal7ms ? 'ATIVADO' : 'DESATIVADO'}.`);
      };
    }

    if ($('immZoomInBtn')) $('immZoomInBtn').onclick = () => globe?.zoomIn?.();
    if ($('immZoomOutBtn')) $('immZoomOutBtn').onclick = () => globe?.zoomOut?.();
    if ($('immResetBtn')) $('immResetBtn').onclick = () => globe?.resetView?.();
  }

  function launchSpacecraftHangar() {
    if (!window.NexusSpacecraftMode?.openHangar) return;
    globe?.pauseLoop?.();
    const opSnap = window.NexusOrbitTrackHud?.getOperatorSnapshot?.() || {
      displayName: state.currentUser?.displayName || state.currentUser?.username || 'Operador NEXUS',
      callsign: state.currentUser?.username || 'ORBIT-LEAD',
      avatarUrl: typeof state.currentUser?.avatar === 'object' ? (state.currentUser.avatar?.url || '') : (state.currentUser?.avatar || ''),
    };
    window.NexusSpacecraftMode.openHangar({
      operator: opSnap,
      onExit: () => {
        if (document.body.classList.contains('is-globe-immersive')) {
          globe?.resumeLoop?.();
          setTimeout(() => globe?.onResize?.(), 60);
        }
      },
      onStatsUpdate: () => {
        showToast('Pontuação de voo registrada no Ranking de Operadores.');
      },
    });
  }

  function resumeOrbitGlobeAfterSubmode() {
    if (document.body.classList.contains('is-globe-immersive')) {
      globe?.resumeLoop?.();
      setTimeout(() => globe?.onResize?.(), 60);
    }
  }

  function launchLunarSasukeDirect() {
    if (!window.NexusLunarSasukeMode?.open) return;
    globe?.pauseLoop?.();
    window.NexusLunarSasukeMode.open({
      planet: 'moon',
      returnLabel: 'Voltar ao Globo',
      onReturnToShip: resumeOrbitGlobeAfterSubmode,
      onExitAll: resumeOrbitGlobeAfterSubmode,
    });
  }

  function launchGokuSurfaceDirect() {
    if (!window.NexusGokuSurfaceMode?.open) return;
    globe?.pauseLoop?.();
    window.NexusGokuSurfaceMode.open({
      planet: 'mars',
      returnLabel: 'Voltar ao Globo',
      onReturnToShip: resumeOrbitGlobeAfterSubmode,
      onExitAll: resumeOrbitGlobeAfterSubmode,
    });
  }

  function enterImmersiveGlobe() {
    const launchStation = () => {
      document.body.classList.remove('is-globe-warping');
      document.body.classList.add('is-globe-immersive');
      const immUi = $('globeImmersiveUi');
      if (immUi) immUi.hidden = false;
      const curAvatar = typeof state.currentUser?.avatar === 'object'
        ? (state.currentUser.avatar?.url || '')
        : (state.currentUser?.avatar || '');
      const curName = state.currentUser?.displayName || state.currentUser?.username || 'Operador NEXUS';
      window.NexusOrbitTrackHud?.mount?.(immUi, {
        operatorName: `${curName} · Flight Operator`,
        operatorCallsign: state.currentUser?.username || 'ORBIT-LEAD',
        operatorAvatarUrl: curAvatar,
        realRttMs: state.regionalEdge?.ms ?? state.serverPingMs ?? null,
        onRebindCore: bindImmersiveGlobeControls,
        onResetGlobe: () => globe?.resetView?.(),
        onBoardSpacecraft: launchSpacecraftHangar,
        onLaunchSasuke: launchLunarSasukeDirect,
        onLaunchGoku: launchGokuSurfaceDirect,
        onSolarCycleChange: (cfg) => {
          globe?.setSolarCycleConfig?.(cfg);
        },
        onSaveOperator: (prefs) => {
          if (prefs?.displayName) {
            showToast(`Operador atualizado: ${prefs.displayName} (${prefs.callsign || 'ORBIT-OP'})`);
          }
        },
        onSatellitesLoaded: (list) => {
          globe?.setRealSatellites?.(list);
        },
        onSatelliteSelect: (noradId) => {
          globe?.selectSatelliteByNorad?.(noradId);
        },
        onSatelliteFilter: (categoryId) => {
          globe?.setSatelliteFilter?.(categoryId);
        },
      });
      bindImmersiveGlobeControls();
      if (globe) {
        if (typeof globe.setVisualMode === 'function') {
          globe.setVisualMode('orbittrack');
        }
        if (typeof globe.setOrbitSatListener === 'function') {
          globe.setOrbitSatListener((pos) => {
            window.NexusOrbitTrackHud?.updateSatelliteScreenPos?.(pos);
          });
        }
        if (typeof globe.onResize === 'function') {
          setTimeout(() => globe.onResize(), 50);
        }
        if (typeof globe.resumeLoop === 'function') {
          globe.resumeLoop();
        }
        if (typeof globe.playEntranceAnimation === 'function') {
          globe.playEntranceAnimation({ immersive: true, fromDist: 5.55 });
        }
      }
      const scenarios = window.NexusEarthGlobe?.getOutageScenarios?.() || [];
      const curSc = scenarios.find((s) => s.id === state.selectedOutageId) || scenarios[0];
      updateOutageSimUi(curSc);
    };

    if (window.NexusHyperspaceWarp?.playWarpTransition) {
      document.body.classList.add('is-globe-warping');
      globe?.pauseLoop?.();
      window.NexusHyperspaceWarp.playWarpTransition({
        mode: 'entrance',
        durationMs: 9000,
        targetLabel: 'ORBITTRACK · CONSTELAÇÃO AO VIVO',
        onComplete: launchStation,
      });
    } else {
      launchStation();
    }
  }

  function exitImmersiveGlobe() {
    window.NexusLunarSasukeMode?.close?.();
    window.NexusGokuSurfaceMode?.close?.(false, true);
    window.NexusSpacecraftMode?.close?.();
    window.NexusOrbitTrackHud?.unmount?.();
    document.body.classList.remove('is-globe-immersive', 'is-globe-warping', 'is-spacecraft-mode', 'ot-forced-landscape');
    const immUi = $('globeImmersiveUi');
    if (immUi) immUi.hidden = true;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    if (globe) {
      globe.isImmersive = false;
      if (typeof globe.setOrbitSatListener === 'function') {
        globe.setOrbitSatListener(null);
      }
      if (typeof globe.setVisualMode === 'function') {
        globe.setVisualMode('cyberpunk');
      }
      if (typeof globe.onResize === 'function') {
        setTimeout(() => globe.onResize(), 50);
      }
      if (typeof globe.resetView === 'function') {
        globe.resetView();
      }
    }
    showToast('Modo OrbitTrack finalizado. Retornando ao NEXUS.');
  }
  window.NexusExitImmersiveGlobe = exitImmersiveGlobe;

  function initImmersiveGlobeUi() {
    const enterBtn = $('enterImmersiveGlobeBtn');
    if (enterBtn) {
      enterBtn.onclick = (e) => {
        e.stopPropagation();
        enterImmersiveGlobe();
      };
    }

    const globeCanvas = $('earthGlobe');
    if (globeCanvas) {
      let isDragging = false;
      let startX = 0;
      let startY = 0;
      globeCanvas.addEventListener('pointerdown', (e) => {
        isDragging = false;
        startX = e.clientX;
        startY = e.clientY;
      });
      globeCanvas.addEventListener('pointermove', (e) => {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) {
          isDragging = true;
        }
      });
      globeCanvas.addEventListener('click', () => {
        if (!isDragging && !document.body.classList.contains('is-globe-immersive')) {
          enterImmersiveGlobe();
        }
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('is-globe-immersive') && !document.body.classList.contains('is-spacecraft-mode')) {
        exitImmersiveGlobe();
      }
    });

    bindImmersiveGlobeControls();
  }

  // Event Wiring
  function bindEvents() {
    initImmersiveGlobeUi();
    window.addEventListener('gmp-quota-exceeded', () => {
      if ($('gmpQuotaBanner')) $('gmpQuotaBanner').hidden = false;
    });
    if ($('gmpQuotaDismiss')) {
      $('gmpQuotaDismiss').onclick = () => { if ($('gmpQuotaBanner')) $('gmpQuotaBanner').hidden = true; };
    }

    document.querySelectorAll('[data-nav]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.nav === 'skills') state.activeSkillId = null;
        navigate(b.dataset.nav);
      };
    });
    if ($('sidebarBetaAdminBtn')) {
      $('sidebarBetaAdminBtn').onclick = () => {
        closeSidebar();
        openBetaAdmin();
      };
    }
    if ($('closeBetaAdminModal')) {
      $('closeBetaAdminModal').onclick = () => closeBetaAdmin();
    }
    if ($('betaAdminModal')) {
      $('betaAdminModal').onclick = (e) => {
        if (e.target === $('betaAdminModal')) closeBetaAdmin();
      };
    }
    document.querySelectorAll('[data-nav-jump]').forEach((b) => {
      b.onclick = () => navigate(b.dataset.navJump);
    });
    document.querySelectorAll('[data-nav-back]').forEach((b) => {
      b.onclick = () => navigateBack();
    });

    window.addEventListener('message', (ev) => {
      if (ev.origin !== window.location.origin) return;
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'OAUTH_AUTH_SUCCESS') {
        showToast(`Autenticado via ${String(msg.provider || 'OAuth').toUpperCase()}!`);
        checkAuth().then(checkHealth);
      } else if (msg.type === 'OAUTH_AUTH_ERROR') {
        showToast(msg.error || 'Falha na autenticação OAuth.');
      } else if (msg.type === 'SOUNDCLOUD_OAUTH_SUCCESS') {
        showToast('Conta SoundCloud conectada com sucesso!');
        window.NexusMusicHub?.refresh?.();
        window.NexusFlockUi?.refreshActive?.();
      } else if (msg.type === 'SOUNDCLOUD_OAUTH_ERROR') {
        showToast(msg.error || 'Falha ao conectar SoundCloud.');
      } else if (msg.type === 'TIKTOK_OAUTH_SUCCESS') {
        showToast('Conta TikTok conectada ao FLOCK!');
        window.NexusFlockUi?.refreshActive?.();
      } else if (msg.type === 'TIKTOK_OAUTH_ERROR') {
        showToast(msg.error || 'Falha ao conectar TikTok.');
      }
    });

    if ($('refreshIntegrationsBtn')) {
      $('refreshIntegrationsBtn').onclick = () => checkHealth().then(() => { renderIntegrationsView(); showToast('Status das integrações atualizado.'); });
    }

    if ($('brandHomeBtn')) $('brandHomeBtn').onclick = () => navigate('central');
    const toggleSidebarDrawer = () => {
      const sb = $('sidebar');
      if (!sb) return;
      if (sb.classList.contains('open')) closeSidebar();
      else openSidebar();
    };
    if ($('sidebarExpandBtn')) $('sidebarExpandBtn').onclick = toggleSidebarDrawer;
    if ($('mobileMenuBtn')) $('mobileMenuBtn').onclick = toggleSidebarDrawer;

    const handleSetAndConnect = (url) => {
      if ($('nexusNetServerInput')) $('nexusNetServerInput').value = url;
      window.NexusRuntime?.setServerUrl?.(url);
      showToast('Testando e conectando...');
      checkAuth().then(checkHealth).then(pingServerLive);
    };
    if ($('netPresetProdBtn')) {
      $('netPresetProdBtn').onclick = () => {
        const lb = window.NexusAndroid?.getLocalLoopbackUrl?.() || 'http://127.0.0.1:3000';
        handleSetAndConnect(lb);
      };
    }
    if ($('netPresetWifiBtn')) {
      $('netPresetWifiBtn').onclick = () => {
        const wifi = window.NexusAndroid?.getLocalWifiServerUrl?.() || 'http://192.168.0.10:3000';
        handleSetAndConnect(wifi);
      };
    }
    if ($('netPresetEmulBtn')) {
      $('netPresetEmulBtn').onclick = () => handleSetAndConnect('http://10.0.2.2:3000');
    }

    if ($('nexusNetSaveBtn')) {

      $('nexusNetSaveBtn').onclick = async () => {
        const raw = $('nexusNetServerInput')?.value?.trim() || '';
        if (!/^https?:\/\//i.test(raw)) {
          showToast('Informe uma URL válida começando com https:// ou http://');
          return;
        }
        try {
          const parsed = new URL(raw);
          if (window.NexusRuntimeCore?.isUnreachablePlaceholderHost?.(parsed.hostname)) {
            showToast('Use a URL publicada do seu servidor na Vercel (não links de Preview ou nexus-axiom.local).');
            return;
          }
        } catch {
          showToast('URL do servidor inválida.');
          return;
        }
        window.NexusRuntime?.setServerUrl?.(raw);
        showToast('Conectando ao servidor configurado…');
        checkAuth().then(checkHealth).then(pingServerLive);
      };
    }
    if ($('nexusNetRetryBtn')) {
      $('nexusNetRetryBtn').onclick = () => {
        showToast('Verificando conexão…');
        checkAuth().then(checkHealth).then(pingServerLive);
      };
    }

    window.addEventListener('online', () => {
      pingServerLive();
      checkHealth();
    });
    window.addEventListener('offline', () => {
      updateConnectionBanner(false, 'Dispositivo offline');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        globe?.pauseLoop?.();
        window.NexusSolarSystem?.stop?.();
      } else {
        if (state.activeView === 'central' && $('authGate')?.hidden !== false && $('onboardingGate')?.hidden !== false) {
          globe?.resumeLoop?.();
        }
        if (navigator.onLine !== false) pingServerLive();
      }
    });

    window.NexusOnAppResume = () => {
      if (state.activeView === 'central' && $('authGate')?.hidden !== false && $('onboardingGate')?.hidden !== false) {
        globe?.resumeLoop?.();
      }
      if (navigator.onLine !== false) pingServerLive();
      window.NexusBlenderBridgeOnResume?.();
    };

    window.NexusHandleAndroidBack = () => {
      try {
        const criticalOta = Boolean($('otaUpdateModal') && !$('otaUpdateModal').hidden);
        const openModalEl = document.querySelector(
          '.modal:not([hidden]):not(#otaUpdateModal), .modal-backdrop:not([hidden]), .crop-modal-overlay, .flock-modal-overlay, .flock-modal-backdrop, .klyra-modal-backdrop'
        );
        const accMenuOpen = Boolean($('topbarAccountMenu') && !$('topbarAccountMenu').hidden);
        const powerOpen = Boolean($('aiPowerPopover') && !$('aiPowerPopover').hidden);
        const moreOpen = Boolean($('moreDrawerBackdrop') && !$('moreDrawerBackdrop').hidden);

        const act = window.NexusRuntimeCore?.resolveAndroidBackAction({
          criticalModalOpen: criticalOta,
          openModalId: openModalEl ? (openModalEl.id || 'modal') : '',
          openPopoverId: accMenuOpen ? 'topbarAccountMenu' : (powerOpen ? 'aiPowerPopover' : ''),
          globeImmersive: document.body.classList.contains('is-globe-immersive'),
          sidebarOpen: Boolean($('sidebar')?.classList.contains('open')),
          moreDrawerOpen: moreOpen,
          activeView: state.activeView,
          viewHistory: state.viewHistory,
        });

        if (act === 'close_critical_modal') {
          dismissOtaModal();
          return 'HANDLED';
        }
        if (act === 'close_modal' && openModalEl) {
          const closeBtn = openModalEl.querySelector('#closeInstallModalBtn, #closeBetaAdminModal, #closeCreatorPhotoModal, #closeCommandMatrix, #closeValkyrieLightbox, [id^="close"], .crop-cancel-btn, .flock-modal-close, .klyra-modal-close');
          if (closeBtn) closeBtn.click();
          else if (openModalEl.id) openModalEl.hidden = true;
          else openModalEl.remove();
          return 'HANDLED';
        }
        if (act === 'close_popover') {
          if (accMenuOpen) {
            $('topbarAccountMenu').hidden = true;
            $('topbarAccountBtn')?.setAttribute('aria-expanded', 'false');
          }
          if (powerOpen) $('aiPowerPopover').hidden = true;
          return 'HANDLED';
        }
        if (act === 'exit_globe_immersive') {
          $('exitImmersiveGlobeBtn')?.click();
          return 'HANDLED';
        }
        if (act === 'close_sidebar') {
          closeSidebar();
          return 'HANDLED';
        }
        if (act === 'close_more_drawer') {
          $('moreDrawerBackdrop').hidden = true;
          return 'HANDLED';
        }
        if (act === 'navigate_back') {
          navigateBack();
          return 'HANDLED';
        }
      } catch {}
      return 'EXIT';
    };
    if ($('globeZoomInBtn')) $('globeZoomInBtn').onclick = () => globe?.zoomIn?.();
    if ($('globeZoomOutBtn')) $('globeZoomOutBtn').onclick = () => globe?.zoomOut?.();
    if ($('globeResetBtn')) $('globeResetBtn').onclick = () => globe?.resetView?.();
    if ($('repairCableBtn')) {
      $('repairCableBtn').onclick = () => {
        if (globe?.repairCable) {
          const sc = globe.repairCable();
          updateOutageSimUi(sc);
          showToast('Rota óptica restaurada para Operação Nominal.');
        }
      };
    }
    if ($('repairCableAiBtn')) {
      $('repairCableAiBtn').onclick = () => {
        if (globe?.repairCableWithAI) {
          const res = globe.repairCableWithAI();
          updateOutageSimUi(res.scenario);
          showToast(res.message);
        } else if (globe?.repairCable) {
          const sc = globe.repairCable();
          updateOutageSimUi(sc);
          showToast('IA NEXUS: Rota óptica reparada automaticamente.');
        }
      };
    }
    if ($('closeInspectorBtn')) {
      $('closeInspectorBtn').onclick = () => {
        globe?.dismissInspector?.();
        if ($('globeOutageCard')) $('globeOutageCard').hidden = true;
      };
    }
    if ($('newChat')) $('newChat').onclick = createConversation;
    if ($('centralNewChat')) $('centralNewChat').onclick = createConversation;
    if ($('chatNewConvBtn')) $('chatNewConvBtn').onclick = createConversation;
    if ($('openChatHistoryDrawer')) {
      $('openChatHistoryDrawer').onclick = () => {
        if (state.activeView === 'chat' && $('chatMemoriesDrawer')) {
          openChatMemoriesDrawer();
          return;
        }
        if ($('sidebar')) $('sidebar').classList.add('open');
        if ($('scrim')) $('scrim').classList.add('show');
      };
    }
    if ($('closeChatMemoriesDrawerBtn')) $('closeChatMemoriesDrawerBtn').onclick = closeChatMemoriesDrawer;
    if ($('chatMemoriesScrim')) $('chatMemoriesScrim').onclick = closeChatMemoriesDrawer;
    if ($('chatMemSearchInput')) $('chatMemSearchInput').oninput = renderChatMemoriesDrawer;
    if ($('chatMemNewBtn')) {
      $('chatMemNewBtn').onclick = () => {
        createConversation();
        closeChatMemoriesDrawer();
      };
    }
    if ($('chatMemConnectorsBtn')) {
      $('chatMemConnectorsBtn').onclick = () => {
        closeChatMemoriesDrawer();
        const mcpBtn = $('chatMcpBtn');
        if (mcpBtn) mcpBtn.click();
      };
    }
    if ($('chatMemProfileBtn')) {
      $('chatMemProfileBtn').onclick = () => {
        const pop = $('chatLocalPrefsPopover');
        if (pop) {
          pop.hidden = !pop.hidden;
          const webBtn = $('chatToggleWebQuickBtn');
          if (webBtn && $('webSearchToggle')) {
            webBtn.textContent = `🌐 Busca Web: ${$('webSearchToggle').checked ? 'Ativa' : 'Auto'}`;
          }
        }
      };
    }
    if ($('closeChatLocalPrefsBtn')) {
      $('closeChatLocalPrefsBtn').onclick = () => { if ($('chatLocalPrefsPopover')) $('chatLocalPrefsPopover').hidden = true; };
    }
    if ($('chatOpenVoiceCreatorBtn')) {
      $('chatOpenVoiceCreatorBtn').onclick = () => {
        if ($('chatLocalPrefsPopover')) $('chatLocalPrefsPopover').hidden = true;
        closeChatMemoriesDrawer();
        if (typeof window.NexusOpenVoiceCreator === 'function') {
          window.NexusOpenVoiceCreator();
        } else {
          navigate('settings');
          setTimeout(() => document.getElementById('voiceSettingsSection')?.scrollIntoView({ behavior: 'smooth' }), 120);
        }
      };
    }
    if ($('chatToggleWebQuickBtn')) {
      $('chatToggleWebQuickBtn').onclick = () => {
        const chk = $('webSearchToggle');
        if (chk) {
          chk.checked = !chk.checked;
          $('chatToggleWebQuickBtn').textContent = `🌐 Busca Web: ${chk.checked ? 'Ativa' : 'Auto'}`;
          showToast(chk.checked ? 'Busca Web ativada neste chat.' : 'Busca Web em modo automático.');
        }
      };
    }
    if ($('chatSelectNeroQuickBtn')) {
      $('chatSelectNeroQuickBtn').onclick = () => {
        if ($('chatLocalPrefsPopover')) $('chatLocalPrefsPopover').hidden = true;
        closeChatMemoriesDrawer();
        state.userPickedChatModel = true;
        window.__nexusSyncModelEffort?.('nexus-neural-free', state.effortLevel || 'default');
        showToast('NERO ativado neste chat.');
      };
    }
    if ($('chatGoGlobalSettingsBtn')) {
      $('chatGoGlobalSettingsBtn').onclick = () => {
        if ($('chatLocalPrefsPopover')) $('chatLocalPrefsPopover').hidden = true;
        closeChatMemoriesDrawer();
        navigate('settings');
      };
    }
    document.querySelectorAll('[data-chat-mem-nav]').forEach((btn) => {
      btn.onclick = () => {
        const dest = btn.dataset.chatMemNav;
        closeChatMemoriesDrawer();
        if (dest) navigate(dest);
      };
    });
    if ($('attachSkillsAction')) {
      $('attachSkillsAction').onclick = () => {
        if ($('attachMenu')) $('attachMenu').hidden = true;
        navigate('skills');
      };
    }
    if ($('attachConnectorsAction')) {
      $('attachConnectorsAction').onclick = () => {
        if ($('attachMenu')) $('attachMenu').hidden = true;
        const mcpBtn = $('chatMcpBtn');
        if (mcpBtn) mcpBtn.click();
      };
    }
    if ($('scrim')) $('scrim').onclick = closeSidebar;
    if ($('mahoragaTopBtn')) $('mahoragaTopBtn').onclick = () => navigate('earth-live');

    if ($('workspaceProfileSelect')) {
      $('workspaceProfileSelect').value = state.workspaceProfile || 'central';
      $('workspaceProfileSelect').onchange = (e) => {
        state.workspaceProfile = e.target.value;
        const prof = WORKSPACE_PROFILES[state.workspaceProfile] || WORKSPACE_PROFILES.central;
        if ($('agentSelect')) $('agentSelect').value = prof.defaultAgent;
        window.__nexusSyncAgentPicker?.();
        saveState();
        renderRightTelemetry();
        logActivity('Workspace Profile', `Perfil alterado para ${e.target.value}.`);
      };
    }

    if ($('centralQuickForm')) {
      $('centralQuickForm').onsubmit = (e) => {
        e.preventDefault();
        const txt = $('centralQuickInput').value.trim();
        if (!txt) return;
        $('centralQuickInput').value = '';
        navigate('chat');
        sendMessage(txt);
      };
    }

    document.querySelectorAll('[data-dock-tab]').forEach((b) => {
      b.onclick = () => { state.centralDockTab = b.dataset.dockTab; renderCentralDock(); };
    });

    // Chat controls
    if ($('jarvisProtocolToggle')) {
      $('jarvisProtocolToggle').onclick = () => {
        const btn = $('jarvisProtocolToggle');
        const active = btn.classList.toggle('active');
        btn.setAttribute('aria-pressed', String(active));
        showToast(active ? 'Protocolo JARVIS Sintético Ativado.' : 'Protocolo JARVIS Desativado.');
      };
    }

    const popover = $('aiPowerPopover');
    const trigger = $('powerPopoverTrigger');
    const evolveBtn = $('chatEvolveMaxBtn');

    const DEFAULT_EFFORT_TIERS = [
      { id: 'default', label: 'Padrão', shortLabel: 'Padrão', color: '#6ca7ff', desc: 'Equilíbrio padrão para uso geral.' },
      { id: 'low', label: 'Baixo', shortLabel: 'Baixo', color: '#7dc8e8', desc: 'Respostas rápidas com menor raciocínio.' },
      { id: 'medium', label: 'Médio', shortLabel: 'Médio', color: '#2ac8ff', desc: 'Raciocínio moderado para tarefas técnicas.' },
      { id: 'high', label: 'Alto', shortLabel: 'Alto', color: '#f59e0b', desc: 'Raciocínio aprofundado para engenharia e código.' },
      { id: 'extra_high', label: 'Extra alto', shortLabel: 'Extra alto', color: '#ff7a45', desc: 'Raciocínio estendido de alta precisão.' },
      { id: 'max', label: 'Máximo', shortLabel: 'Máximo', color: '#ff5c7c', desc: 'Profundidade máxima suportada pelo modelo.' },
    ];
    const DEFAULT_MODEL_MATRIX = [
      { id: 'nexus-neural-free', name: 'NERO', shortName: 'NERO', desc: 'IA solo do app em desenvolvimento — em evolução, abaixo dos modelos externos conectados', supportedEfforts: ['default', 'low', 'medium', 'high', 'extra_high', 'max'], defaultEffort: 'default' },
      { id: 'infinall::auto', name: 'Infinall · Auto Router', shortName: 'Infinall Auto', desc: 'Roteador automático das IAs do Infinall', supportedEfforts: ['default', 'low', 'medium', 'high', 'extra_high', 'max'], defaultEffort: 'high' },
    ];
    let prevBeforeMax = { model: 'nexus-neural-free', effort: 'default' };

    const getCatalogModels = () => (Array.isArray(state.modelMatrix) && state.modelMatrix.length ? state.modelMatrix : DEFAULT_MODEL_MATRIX);
    const getCatalogTiers = () => (Array.isArray(state.effortTiers) && state.effortTiers.length ? state.effortTiers : DEFAULT_EFFORT_TIERS);

    const positionEffortOrb = () => {
      const orb = $('effortOrbCursor');
      const grid = $('effortDotGrid');
      const wrap = grid?.parentElement;
      if (!orb || !grid || !wrap) return;
      const activeCell = grid.querySelector('.v2-cell-btn.active');
      if (!activeCell) {
        orb.style.opacity = '0';
        return;
      }
      const wrapRect = wrap.getBoundingClientRect();
      const cellRect = activeCell.getBoundingClientRect();
      if (wrapRect.width <= 0 || cellRect.width <= 0) return;
      const cx = cellRect.left - wrapRect.left + cellRect.width * 0.5;
      const cy = cellRect.top - wrapRect.top + cellRect.height * 0.5;
      orb.style.left = `${cx.toFixed(1)}px`;
      orb.style.top = `${cy.toFixed(1)}px`;
      orb.style.opacity = '1';
    };

    const EFFORT_SHORT_LABELS = {
      default: 'Pad',
      low: 'Bx',
      medium: 'Med',
      high: 'Alt',
      xhigh: 'Ext',
      max: 'Max',
    };

    const renderVideo2Matrix = (selectedModelId, selectedEffortId) => {
      const grid = $('effortDotGrid');
      const hdr = $('effortHeaderCols');
      if (!grid) return;
      const models = getCatalogModels();
      const tiers = getCatalogTiers();

      if (hdr) {
        hdr.innerHTML = '';
      }

      grid.replaceChildren();
      const isCreatorUser = Boolean(state.auth?.user?.isCreator);
      models.forEach((m) => {
        const schedEv = window.NexusFeatureScheduler?.evaluateClientAccess?.(`ai:${m.id}`, isCreatorUser);
        const srvEv = m.scheduleAccess;
        const aiLocked = !isCreatorUser && ((schedEv && !schedEv.allowed) || (srvEv && srvEv.allowed === false));
        const lockState = schedEv?.state || srvEv?.state || 'available';
        const lockRem = schedEv?.remainingMs ?? srvEv?.remainingMs ?? 0;

        const isRowActive = m.id === selectedModelId;
        const row = document.createElement('div');
        row.className = `v2-matrix-row${isRowActive ? ' active-row' : ''}`;
        row.setAttribute('data-schedule-id', `ai:${m.id}`);

        const mHeader = document.createElement('div');
        mHeader.className = 'v2-row-model-header';

        const mBtn = document.createElement('button');
        mBtn.type = 'button';
        mBtn.className = 'v2-row-model-btn';
        mBtn.dataset.modelOpt = m.id;
        mBtn.disabled = aiLocked;
        if (aiLocked) {
          const tag = lockState === 'countdown' ? (window.NexusFeatureScheduler?.formatCountdown?.(lockRem) || 'Breve') : 'EM DEV';
          mBtn.innerHTML = `${esc(m.name)} <span class="${lockState === 'countdown' ? 'schedule-timer-pill' : 'schedule-dev-pill'}" data-schedule-clock="ai:${esc(m.id)}" style="margin-left:4px;font-size:10px">${esc(tag)}</span>`;
        } else {
          mBtn.textContent = m.name;
        }
        mBtn.title = aiLocked ? (schedEv?.note || srvEv?.note || 'Bloqueado pelo Criador') : (m.desc || m.name);
        mBtn.onclick = () => {
          if (aiLocked) return showToast(schedEv?.note || 'Modelo aguardando liberação.');
          state.userPickedChatModel = true;
          syncModelEffort(m.id, state.effortLevel);
        };
        mHeader.append(mBtn);

        if (isRowActive) {
          const activeBadge = document.createElement('span');
          activeBadge.className = 'v2-active-badge';
          activeBadge.textContent = '✓ Ativo';
          mHeader.append(activeBadge);
        }
        row.append(mHeader);

        const effortGrid = document.createElement('div');
        effortGrid.className = 'v2-effort-grid';

        tiers.forEach((tier) => {
          const shortLbl = EFFORT_SHORT_LABELS[tier.id] || String(tier.label || tier.id).slice(0, 3);
          const supported = !aiLocked && Array.isArray(m.supportedEfforts) && m.supportedEfforts.includes(tier.id);
          if (supported) {
            const isActiveCell = isRowActive && tier.id === selectedEffortId;
            const cBtn = document.createElement('button');
            cBtn.type = 'button';
            cBtn.className = `v2-cell-btn${isActiveCell ? ' active' : ''}`;
            cBtn.dataset.matrixModel = m.id;
            cBtn.dataset.matrixEffort = tier.id;
            cBtn.title = `${m.name} · Esforço ${tier.label}`;
            cBtn.setAttribute('aria-label', `${m.name}, esforço ${tier.label}`);
            cBtn.innerHTML = `<span class="v2-cell-label">${esc(shortLbl)}</span>`;
            cBtn.onclick = () => {
              state.userPickedChatModel = true;
              syncModelEffort(m.id, tier.id);
            };
            effortGrid.append(cBtn);
          } else {
            const emptyCell = document.createElement('span');
            emptyCell.className = 'v2-cell-empty';
            emptyCell.title = aiLocked ? 'Aguardando liberação' : `${tier.label} não suportado em ${m.name}`;
            emptyCell.textContent = '—';
            effortGrid.append(emptyCell);
          }
        });

        row.append(effortGrid);
        grid.append(row);
      });

      requestAnimationFrame(positionEffortOrb);
    };

    const syncModelEffort = (modelVal, effortVal) => {
      const models = getCatalogModels();
      const tiers = getCatalogTiers();
      const modelObj = models.find((m) => m.id === modelVal) || models[0];
      const requestedEffort = tiers.some((t) => t.id === effortVal) ? effortVal : (state.effortLevel || 'default');
      const supported = modelObj.supportedEfforts || ['default'];
      const effectiveEffort = supported.includes(requestedEffort)
        ? requestedEffort
        : (supported.includes(modelObj.defaultEffort) ? modelObj.defaultEffort : supported[supported.length - 1]);

      state.effortLevel = effectiveEffort;
      const tierObj = tiers.find((t) => t.id === effectiveEffort) || tiers[0];

      const modeSelect = $('aiPowerMode');
      if (modeSelect) {
        if (![...modeSelect.options].some((o) => o.value === modelObj.id)) {
          const opt = document.createElement('option');
          opt.value = modelObj.id;
          opt.textContent = modelObj.name;
          modeSelect.append(opt);
        }
        modeSelect.value = modelObj.id;
      }

      if ($('effortActiveModelName')) $('effortActiveModelName').textContent = modelObj.name;
      if ($('effortActiveName')) {
        $('effortActiveName').textContent = tierObj.label;
        $('effortActiveName').style.color = tierObj.color || '#2ac8ff';
      }
      if ($('aiPowerDesc')) {
        $('aiPowerDesc').textContent = `${modelObj.name} (${modelObj.desc}) · Esforço ${tierObj.label}: ${tierObj.desc}`;
      }
      if ($('currentAgentChipLabel')) {
        $('currentAgentChipLabel').textContent = `${modelObj.shortName || modelObj.name} · ${tierObj.label}`;
      }

      renderVideo2Matrix(modelObj.id, effectiveEffort);

      // Sync Effort Animation Style Shells (1. Matriz | 2. Barra Elástica | 3. Dial Radial)
      const activeStyle = ['matrix', 'slider', 'dial'].includes(state.effortAnimStyle) ? state.effortAnimStyle : 'matrix';
      if ($('effortMatrixShell')) $('effortMatrixShell').hidden = activeStyle !== 'matrix';
      if ($('effortSliderShell')) $('effortSliderShell').hidden = activeStyle !== 'slider';
      if ($('effortDialShell')) $('effortDialShell').hidden = activeStyle !== 'dial';
      document.querySelectorAll('#effortStyleSwitch [data-effort-style]').forEach((btn) => {
        const isOn = btn.dataset.effortStyle === activeStyle;
        btn.classList.toggle('active', isOn);
        btn.setAttribute('aria-selected', String(isOn));
      });

      const renderModelPills = (mountId) => {
        const box = $(mountId);
        if (!box) return;
        const isCreatorUser = Boolean(state.auth?.user?.isCreator);
        box.innerHTML = models.map((m) => {
          const schedEv = window.NexusFeatureScheduler?.evaluateClientAccess?.(`ai:${m.id}`, isCreatorUser);
          const aiLocked = !isCreatorUser && ((schedEv && !schedEv.allowed) || (m.scheduleAccess && m.scheduleAccess.allowed === false));
          return `<button type="button" class="effort-model-pill${m.id === modelObj.id ? ' active' : ''}" data-pick-model="${esc(m.id)}" ${aiLocked ? 'disabled' : ''}>${esc(m.shortName || m.name)}</button>`;
        }).join('');
        box.querySelectorAll('[data-pick-model]').forEach((b) => {
          b.onclick = () => {
            state.userPickedChatModel = true;
            syncModelEffort(b.dataset.pickModel, state.effortLevel);
          };
        });
      };
      renderModelPills('effortSliderModels');
      renderModelPills('effortDialModels');

      const tierIdx = Math.max(0, tiers.findIndex((t) => t.id === effectiveEffort));
      const pct = tiers.length > 1 ? Math.round((tierIdx / (tiers.length - 1)) * 100) : 0;
      if ($('effortSliderFill')) $('effortSliderFill').style.width = `${pct}%`;
      if ($('effortSliderThumb')) {
        $('effortSliderThumb').style.left = `${pct}%`;
        $('effortSliderThumb').style.borderColor = tierObj.color || '#2ac8ff';
      }
      if ($('effortSliderRange')) {
        $('effortSliderRange').max = String(Math.max(0, tiers.length - 1));
        $('effortSliderRange').value = String(tierIdx);
        $('effortSliderRange').oninput = (ev) => {
          const idx = Math.max(0, Math.min(tiers.length - 1, Number(ev.target.value || 0)));
          state.userPickedChatModel = true;
          syncModelEffort(modelObj.id, tiers[idx].id);
        };
      }
      if ($('effortSliderStops')) {
        $('effortSliderStops').innerHTML = tiers.map((t) => {
          const ok = supported.includes(t.id);
          return `<button type="button" class="effort-stop-btn${t.id === effectiveEffort ? ' active' : ''}" style="--stop-color:${esc(t.color || '#2ac8ff')}" data-effort-stop="${esc(t.id)}" ${ok ? '' : 'disabled'}>${esc(EFFORT_SHORT_LABELS[t.id] || t.label)}</button>`;
        }).join('');
        $('effortSliderStops').querySelectorAll('[data-effort-stop]').forEach((b) => {
          b.onclick = () => {
            state.userPickedChatModel = true;
            syncModelEffort(modelObj.id, b.dataset.effortStop);
          };
        });
      }

      if ($('effortDialArc')) {
        const dashTotal = 320;
        const offset = dashTotal - Math.round((pct / 100) * dashTotal);
        $('effortDialArc').style.strokeDashoffset = String(offset);
        $('effortDialArc').style.stroke = tierObj.color || '#2ac8ff';
      }
      if ($('effortDialNeedle')) {
        const deg = -135 + Math.round((pct / 100) * 270);
        $('effortDialNeedle').style.transform = `rotate(${deg}deg)`;
      }
      if ($('effortDialValue')) {
        $('effortDialValue').textContent = tierObj.label;
        $('effortDialValue').style.color = tierObj.color || '#ffffff';
      }
      if ($('effortDialSteps')) {
        $('effortDialSteps').innerHTML = tiers.map((t) => {
          const ok = supported.includes(t.id);
          return `<button type="button" class="effort-stop-btn${t.id === effectiveEffort ? ' active' : ''}" style="--stop-color:${esc(t.color || '#2ac8ff')}" data-effort-dial="${esc(t.id)}" ${ok ? '' : 'disabled'}>${esc(t.label)}</button>`;
        }).join('');
        $('effortDialSteps').querySelectorAll('[data-effort-dial]').forEach((b) => {
          b.onclick = () => {
            state.userPickedChatModel = true;
            syncModelEffort(modelObj.id, b.dataset.effortDial);
          };
        });
      }

      const isMaxActive = effectiveEffort === 'max';
      if (evolveBtn) {
        evolveBtn.classList.toggle('active', isMaxActive);
        evolveBtn.setAttribute('aria-pressed', String(isMaxActive));
        evolveBtn.textContent = isMaxActive ? '✦ MAX ATIVO' : '✦ MAX';
      }
    };

    document.querySelectorAll('#effortStyleSwitch [data-effort-style]').forEach((btn) => {
      btn.onclick = () => {
        state.effortAnimStyle = btn.dataset.effortStyle;
        saveState();
        syncPreferencesToServer();
        syncModelEffort($('aiPowerMode')?.value || 'nexus-neural-free', state.effortLevel || 'default');
      };
    });

    window.__nexusRefreshChatMatrix = (targetModelId) => {
      syncModelEffort(targetModelId || $('aiPowerMode')?.value || 'nexus-neural-free', state.effortLevel || 'default');
    };

    const runMaxEvolution = () => {
      const models = getCatalogModels();
      const curModel = $('aiPowerMode')?.value || 'nexus-neural-free';
      const isMaxNow = state.effortLevel === 'max';
      if (isMaxNow) {
        syncModelEffort(prevBeforeMax.model || 'nexus-neural-free', prevBeforeMax.effort || 'default');
        showToast('Modo padrão restaurado no Chat.');
      } else {
        prevBeforeMax = { model: curModel, effort: state.effortLevel || 'default' };
        const bestMaxModel = models.find((m) => m.id !== 'nexus-neural-free' && m.supportedEfforts?.includes('max'))
          || models.find((m) => m.supportedEfforts?.includes('max'))
          || models[0];
        state.userPickedChatModel = true;
        syncModelEffort(bestMaxModel.id, 'max');
        if ($('agentSelect') && $('agentSelect').value === 'auto') {
          $('agentSelect').value = 'nexus-prime';
        }
        window.__nexusSyncAgentPicker?.();
        showToast(`Inteligência evoluída para ${bestMaxModel.name} · Esforço Máximo!`);
      }
    };

    if (evolveBtn) evolveBtn.onclick = runMaxEvolution;

    // Animated Worker Role Picker Popover synced with #agentSelect
    const agentPickerBtn = $('agentPickerBtn');
    const agentPickerPopover = $('agentPickerPopover');
    const agentPickerList = $('agentPickerList');
    const renderAgentPickerList = () => {
      if (!agentPickerList || !window.OrionCore) return;
      const selectEl = $('agentSelect');
      const currentVal = selectEl?.value || 'auto';
      const isCreator = Boolean(state.auth?.user?.isCreator);
      const roles = [
        {
          id: 'auto',
          name: 'Auto (Roteador Inteligente)',
          role: 'Seleciona automaticamente a melhor função pelo seu pedido',
          desc: 'Detecta plano visual, código, diálogo Grok ou Roblox/3D na hora.',
          color: '#2ac8ff',
        },
        ...Object.values(window.OrionCore.AGENTS)
          .filter((ag) => isCreator || ag.id !== 'arvion')
          .map((ag) => ({
            id: ag.id,
            name: ag.name,
            role: ag.role,
            desc: ag.desc || ag.role,
            color: ag.color || '#2ac8ff',
          })),
      ];

      const SHORT_SUBS = {
        auto: 'Escolhe a melhor função automaticamente',
        'nexus-prime': 'Comando geral e coordenação estratégica',
        'orion-core': 'Conversa fluida, direta e raciocínio rápido',
        'roblox-expert': 'Luau estrito, Studio e sistemas server-side',
        coder: 'Código limpo, APIs e engenharia completa',
        debugger: 'Diagnóstico preciso e correção de bugs',
        architect: 'Arquitetura, escala e organização modular',
        reviewer: 'Revisão de qualidade, segurança e performance',
        researcher: 'Pesquisa profunda e síntese objetiva',
        planner: 'Planos estruturados passo a passo',
        arvion: 'Engenharia avançada e núcleo do criador',
        'music-curator': 'Curadoria musical e áudio',
      };
      const cleanRoles = roles.map((r) => {
        const cleanName = String(r.name || '')
          .replace(/\s*\([^)]*\)\s*/g, '')
          .trim() || r.name;
        const shortSub = SHORT_SUBS[r.id] || String(r.role || r.desc || '').split(/[.;]/)[0].trim().slice(0, 52);
        return { ...r, cleanName, shortSub };
      });

      agentPickerList.innerHTML = cleanRoles.map((r) => {
        const active = r.id === currentVal;
        return `
        <button type="button" class="agent-role-option grok-mode-row${active ? ' active' : ''}" data-role-id="${esc(r.id)}" role="option" aria-selected="${active ? 'true' : 'false'}">
          <span class="agent-role-dot" style="background:${esc(r.color)};box-shadow:0 0 10px ${esc(r.color)}"></span>
          <span class="agent-role-copy">
            <strong>${esc(r.cleanName)}</strong>
            <small>${esc(r.shortSub)}</small>
          </span>
          <span class="agent-role-check" aria-hidden="true">${active ? '✓' : ''}</span>
        </button>`;
      }).join('');

      const chosen = roles.find((r) => r.id === currentVal) || roles[0];
      if ($('agentChipDot')) {
        $('agentChipDot').style.background = chosen.color;
        $('agentChipDot').style.boxShadow = `0 0 8px ${chosen.color}`;
      }
      if ($('agentChipName')) {
        $('agentChipName').textContent = chosen.id === 'auto' ? 'Função: Auto' : chosen.name.replace(' (Fable 5.2 Ultra)', '');
      }
      if ($('agentPopoverActiveTitle')) {
        $('agentPopoverActiveTitle').textContent = chosen.name;
      }

      agentPickerList.querySelectorAll('.agent-role-option').forEach((btn) => {
        btn.onclick = () => {
          const id = btn.dataset.roleId;
          if ($('agentSelect')) $('agentSelect').value = id;
          renderAgentPickerList();
          if (agentPickerPopover) agentPickerPopover.hidden = true;
          agentPickerBtn?.setAttribute('aria-expanded', 'false');
          const picked = roles.find((x) => x.id === id);
          if (picked) showToast(`Função ativa: ${picked.name}`);
        };
      });
    };

    window.__nexusSyncAgentPicker = renderAgentPickerList;
    renderAgentPickerList();

    if (agentPickerBtn && agentPickerPopover) {
      agentPickerBtn.onclick = (ev) => {
        ev.stopPropagation();
        if (popover && !popover.hidden) popover.hidden = true;
        renderAgentPickerList();
        const willOpen = agentPickerPopover.hidden;
        agentPickerPopover.hidden = !willOpen;
        agentPickerBtn.setAttribute('aria-expanded', String(willOpen));
      };
      const closeAgentBtn = $('closeAgentPickerBtn');
      if (closeAgentBtn) {
        closeAgentBtn.onclick = () => {
          agentPickerPopover.hidden = true;
          agentPickerBtn.setAttribute('aria-expanded', 'false');
        };
      }
      document.addEventListener('click', (ev) => {
        if (!agentPickerPopover.hidden && !agentPickerPopover.contains(ev.target) && !agentPickerBtn.contains(ev.target)) {
          agentPickerPopover.hidden = true;
          agentPickerBtn.setAttribute('aria-expanded', 'false');
        }
      });
      $('agentSelect')?.addEventListener('change', renderAgentPickerList);
    }

    if (trigger && popover) {
      syncModelEffort($('aiPowerMode')?.value || 'nexus-neural-free', state.effortLevel || 'default');
      trigger.onclick = (ev) => {
        ev.stopPropagation();
        if (agentPickerPopover && !agentPickerPopover.hidden) {
          agentPickerPopover.hidden = true;
          agentPickerBtn?.setAttribute('aria-expanded', 'false');
        }
        popover.hidden = !popover.hidden;
        if (!popover.hidden) requestAnimationFrame(positionEffortOrb);
      };
      const closeBtn = $('closePowerPopover');
      if (closeBtn) closeBtn.onclick = () => { popover.hidden = true; };
      document.addEventListener('click', (ev) => {
        if (!popover.hidden && !popover.contains(ev.target) && !trigger.contains(ev.target)) {
          popover.hidden = true;
        }
      });
      const modeSelect = $('aiPowerMode');
      if (modeSelect) {
        modeSelect.addEventListener('change', (e) => {
          state.userPickedChatModel = true;
          syncModelEffort(e.target.value, state.effortLevel);
        });
      }
    }

    if ($('sendButton')) $('sendButton').onclick = () => { unlockAudioPlayback(); sendMessage(); };
    if ($('stopButton')) $('stopButton').onclick = () => state.controller?.abort();
    if ($('historySearch')) $('historySearch').oninput = renderConversationList;
    if ($('messageInput')) {
      $('messageInput').addEventListener('input', () => {
        if (!state.drafts) state.drafts = {};
        state.drafts.chat = $('messageInput').value;
        saveState();
        resizeTextarea();
      });
      $('messageInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          unlockAudioPlayback();
          sendMessage();
        }
      });
    }

    document.querySelectorAll('.quick-card').forEach((b) => {
      b.onclick = () => { $('messageInput').value = b.dataset.prompt; resizeTextarea(); $('messageInput').focus(); };
    });

    if ($('messages')) {
      $('messages').addEventListener('click', async (e) => {
        const planTabBtn = e.target.closest('.nexus-plan-tab');
        if (planTabBtn) {
          const card = planTabBtn.closest('.nexus-plan-card');
          const targetTab = planTabBtn.dataset.planTab;
          if (card && targetTab) {
            card.querySelectorAll('.nexus-plan-tab').forEach((tb) => {
              const active = tb === planTabBtn;
              tb.classList.toggle('active', active);
              tb.setAttribute('aria-selected', String(active));
            });
            card.querySelectorAll('.nexus-plan-panel').forEach((panel) => {
              const active = panel.dataset.planPanel === targetTab;
              panel.classList.toggle('active', active);
              panel.hidden = !active;
            });
          }
          return;
        }

        const checkBtn = e.target.closest('.nexus-plan-check');
        if (checkBtn) {
          const card = checkBtn.closest('.nexus-plan-card');
          const nextDone = !checkBtn.classList.contains('is-done');
          checkBtn.classList.toggle('is-done', nextDone);
          checkBtn.setAttribute('aria-pressed', String(nextDone));
          const box = checkBtn.querySelector('.nexus-plan-check-box');
          if (box) box.textContent = nextDone ? '✓' : '';
          if (card) {
            const allChecks = card.querySelectorAll('.nexus-plan-check');
            const doneChecks = card.querySelectorAll('.nexus-plan-check.is-done').length;
            const pct = allChecks.length ? Math.round((doneChecks / allChecks.length) * 100) : 0;
            const lbl = card.querySelector('.nexus-plan-progress-label');
            const fill = card.querySelector('.nexus-plan-progress-fill');
            if (lbl) lbl.textContent = `${doneChecks}/${allChecks.length} concluídas (${pct}%)`;
            if (fill) fill.style.width = `${pct}%`;
          }
          return;
        }

        const copyPlanBtn = e.target.closest('.nexus-plan-copy');
        if (copyPlanBtn) {
          const card = copyPlanBtn.closest('.nexus-plan-card');
          const mdText = card?.dataset?.planMarkdown || '';
          try {
            await navigator.clipboard.writeText(mdText);
            copyPlanBtn.textContent = 'Plano copiado!';
            setTimeout(() => { copyPlanBtn.textContent = 'Copiar Plano'; }, 1500);
          } catch {
            showToast('Não foi possível copiar o plano.');
          }
          return;
        }

        const btn = e.target.closest('.copy-code');
        if (!btn) return;
        try {
          await navigator.clipboard.writeText(btn.parentElement.querySelector('code').textContent);
          btn.textContent = 'Copiado!';
          setTimeout(() => { btn.textContent = 'Copiar'; }, 1400);
        } catch {
          showToast('Não foi possível copiar.');
        }
      });
    }

    // Attachments & OLHO
    if ($('attachButton')) $('attachButton').onclick = () => { if ($('attachMenu')) $('attachMenu').hidden = !$('attachMenu').hidden; };
    if ($('cameraAction')) $('cameraAction').onclick = () => { if ($('attachMenu')) $('attachMenu').hidden = true; $('cameraInput')?.click(); };
    if ($('imageAction')) $('imageAction').onclick = () => { if ($('attachMenu')) $('attachMenu').hidden = true; $('imageInput')?.click(); };
    if ($('olhoMenuAction')) {
      $('olhoMenuAction').onclick = () => {
        if ($('attachMenu')) $('attachMenu').hidden = true;
        setEye(true);
        navigate('olho');
        showToast('OLHO ativado — anexe imagens ou vídeo.');
      };
    }
    if ($('videoAction')) $('videoAction').onclick = () => { if ($('attachMenu')) $('attachMenu').hidden = true; $('videoInput')?.click(); };
    if ($('docAction')) $('docAction').onclick = () => { if ($('attachMenu')) $('attachMenu').hidden = true; $('docInput')?.click(); };
    if ($('captureAction')) $('captureAction').onclick = () => { if ($('attachMenu')) $('attachMenu').hidden = true; captureSharedScreen(); };
    if ($('archiveAction')) $('archiveAction').onclick = () => { if ($('attachMenu')) $('attachMenu').hidden = true; openSkill('data-archive'); };
    if ($('cameraInput')) $('cameraInput').onchange = (e) => { if (e.target.files?.length) { setEye(true); addImageFiles([...e.target.files], false); } e.target.value = ''; };
    if ($('imageInput')) $('imageInput').onchange = (e) => { addImageFiles([...e.target.files], state.activeView === 'screen'); e.target.value = ''; };
    if ($('videoInput')) $('videoInput').onchange = (e) => { if (e.target.files?.[0]) extractVideo(e.target.files[0]); e.target.value = ''; };
    if ($('docInput')) $('docInput').onchange = (e) => { if (e.target.files?.[0]) addDocFile(e.target.files[0]); e.target.value = ''; };

    if ($('eyeToggle')) $('eyeToggle').onclick = () => setEye(!state.eyeEnabled);
    if ($('olhoHubToggle')) $('olhoHubToggle').onclick = () => setEye(!state.eyeEnabled);
    if ($('olhoPickImage')) $('olhoPickImage').onclick = () => $('imageInput')?.click();
    if ($('olhoPickVideo')) $('olhoPickVideo').onclick = () => $('videoInput')?.click();
    if ($('olhoAnalyzeBtn')) {
      $('olhoAnalyzeBtn').onclick = () => {
        if (!state.eyeEnabled) return showToast('Ative o OLHO antes de analisar.');
        const p = $('olhoPrompt')?.value.trim() || 'Analise estas imagens detalhadamente.';
        if (!state.attachments.length) return showToast('Adicione pelo menos uma imagem primeiro.');
        if ($('olhoPrompt')) $('olhoPrompt').value = '';
        navigate('chat');
        sendMessage(p);
      };
    }

    // Frames modal
    if ($('closeFrames')) $('closeFrames').onclick = () => { if ($('framesModal')) $('framesModal').hidden = true; };
    if ($('confirmFrames')) {
      $('confirmFrames').onclick = () => {
        const picked = state.frameCandidates.filter((f) => f.selected);
        if (!picked.length) return showToast('Selecione pelo menos um quadro.');
        if (picked.length + state.attachments.length > MAX_ATTACHMENTS) return showToast('Limite total de 4 imagens.');
        state.attachments.push(...picked.map((f) => f.data));
        renderAttachments();
        if ($('framesModal')) $('framesModal').hidden = true;
        if (state.activeView === 'olho') renderOlhoView();
        showToast('Quadros preparados localmente.');
      };
    }

    // Screen Vision
    if ($('screenStartBtn')) $('screenStartBtn').onclick = startScreenShare;
    if ($('screenCaptureBtn')) $('screenCaptureBtn').onclick = captureSharedScreen;
    if ($('screenStopBtn')) $('screenStopBtn').onclick = stopScreenShare;
    if ($('stopShare')) $('stopShare').onclick = stopScreenShare;
    if ($('screenManualUploadBtn')) {
      $('screenManualUploadBtn').onclick = () => {
        setEye(true);
        $('imageInput')?.click();
      };
    }

    // Memory
    if ($('toggleMemoryEnabled')) {
      $('toggleMemoryEnabled').onclick = () => {
        state.memoryEnabled = !state.memoryEnabled;
        saveState();
        renderMemoryView();
        renderRightTelemetry();
      };
    }
    if ($('addMemory')) {
      $('addMemory').onclick = () => {
        const text = ($('memoryInput')?.value || '').trim();
        if (!text) return showToast('Digite a informação antes de salvar.');
        if (/password|senha|api[_ -]?key|token|cpf|cart[aã]o/i.test(text)) {
          return showToast('Evite guardar senhas, chaves ou dados sensíveis na memória.');
        }
        state.memory.unshift({ category: $('memoryCategory')?.value || 'Preferências', text, createdAt: Date.now() });
        state.memory = state.memory.slice(0, 80);
        if ($('memoryInput')) $('memoryInput').value = '';
        saveState();
        renderMemoryView();
        renderRightTelemetry();
        logActivity('Memória', 'Novo registro guardado.');
      };
    }
    if ($('memorySearch')) $('memorySearch').oninput = renderMemoryView;
    if ($('syncMemoryServer')) $('syncMemoryServer').onclick = () => syncStateToServer(true);

    // Projects
    if ($('addProjectBtn')) {
      $('addProjectBtn').onclick = () => {
        const name = ($('projNameInput')?.value || '').trim();
        if (!name) return showToast('Informe o nome do projeto.');
        state.projects.unshift({
          id: `p-${Date.now()}`,
          name,
          stack: $('projStackInput')?.value || 'Roblox Studio / Luau',
          notes: ($('projNotesInput')?.value || '').trim(),
          updatedAt: Date.now(),
        });
        if ($('projNameInput')) $('projNameInput').value = '';
        if ($('projNotesInput')) $('projNotesInput').value = '';
        saveState();
        renderProjectsView();
        renderNexusScore();
        logActivity('Projetos', `Projeto criado: ${name}`);
      };
    }
    if ($('openScannerFromProj')) $('openScannerFromProj').onclick = () => openSkill('project-scanner');
    if ($('openPulseFromProj')) $('openPulseFromProj').onclick = () => openSkill('project-pulse');

    // Missions
    if ($('addMissionBtn')) {
      $('addMissionBtn').onclick = () => {
        const title = ($('missTitleInput')?.value || '').trim();
        if (!title) return showToast('Informe o objetivo da missão.');
        const steps = ($('missStepsInput')?.value || '').split('\n').map((s) => s.trim()).filter(Boolean).map((text) => ({ text, done: false }));
        if (!steps.length) steps.push({ text: 'Analisar requisitos e iniciar', done: false });
        state.missions.unshift({
          id: `m-${Date.now()}`,
          title,
          agent: $('missAgentInput')?.value || 'roblox-expert',
          projectId: $('missProjectInput')?.value || '',
          steps,
          status: 'ativa',
          createdAt: Date.now(),
        });
        if ($('missTitleInput')) $('missTitleInput').value = '';
        if ($('missStepsInput')) $('missStepsInput').value = '';
        saveState();
        renderMissionsView();
        renderNexusScore();
        logActivity('Missões', `Missão criada: ${title}`);
      };
    }
    if ($('planMissionAiBtn')) {
      $('planMissionAiBtn').onclick = () => {
        const title = ($('missTitleInput')?.value || '').trim();
        if (!title) return showToast('Informe o objetivo para o PLANNER decompor.');
        navigate('chat');
        sendMessage(`Decomponha a missão "${title}" em 4 a 6 etapas pequenas, claras e verificáveis para o projeto.`, 'planner');
      };
    }

    // Auth & Settings
    if ($('authForm')) {
      $('authForm').onsubmit = async (e) => {
        e.preventDefault();
        const code = ($('authCodeInput')?.value || '').trim();
        if ($('authError')) $('authError').textContent = '';
        try {
          const res = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Código incorreto.');
          sessionStorage.setItem(ACCESS_KEY, code);
          if ($('authGate')) $('authGate').hidden = true;
          checkAuth();
          checkHealth();
        } catch (err) {
          if ($('authError')) $('authError').textContent = err.message;
        }
      };
    }

    if ($('saveAccess')) {
      $('saveAccess').onclick = async () => {
        const code = ($('accessCode')?.value || '').trim();
        try {
          const res = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Falha na autenticação.');
          if (code) sessionStorage.setItem(ACCESS_KEY, code);
          if ($('accessStatus')) $('accessStatus').textContent = data.note || 'Sessão autenticada via cookie HttpOnly.';
          checkAuth();
          checkHealth();
        } catch (err) {
          if ($('accessStatus')) $('accessStatus').textContent = err.message;
        }
      };
    }

    if ($('forgetAccess')) {
      $('forgetAccess').onclick = async () => {
        sessionStorage.removeItem(ACCESS_KEY);
        if ($('accessCode')) $('accessCode').value = '';
        await fetch('/api/auth', { method: 'DELETE' }).catch(() => {});
        if ($('accessStatus')) $('accessStatus').textContent = 'Sessão encerrada.';
        await accountAuthHandlers.logout?.().catch(() => {});
        getAccountUiContext().logout();
      };
    }

    if ($('clearHistory')) {
      $('clearHistory').onclick = () => {
        if (!confirm('Apagar permanentemente todas as conversas locais?')) return;
        state.conversations = [];
        state.activeId = null;
        saveState();
        renderConversationList();
        renderChat();
        showToast('Histórico apagado.');
      };
    }
    if ($('openBackupFromSettings')) $('openBackupFromSettings').onclick = () => openSkill('backup-protocol');

    const syncHudCheck = (id, key, labelText) => {
      if (!$(id)) return;
      $(id).onchange = (e) => {
        state.hudConfig[key] = e.target.checked;
        applyHudConfig();
        saveState();
        syncPreferencesToServer();
        showToast(`${labelText}: ${e.target.checked ? 'ativado' : 'desativado'}.`);
      };
    };
    syncHudCheck('cfgCinemaMode', 'cinemaMode', 'Abertura Cinematográfica');
    syncHudCheck('cfgHudClock', 'clock', 'Relógio no Topo');
    syncHudCheck('cfgHudAgents', 'agents', 'Painel de Agentes');
    syncHudCheck('cfgHudScore', 'score', 'NEXUS Score');
    syncHudCheck('cfgQuickDock', 'quickDock', 'Quick Dock Flutuante');

    if ($('cfgVisualQuality')) {
      $('cfgVisualQuality').onchange = (e) => {
        state.hudConfig.visualQuality = e.target.value;
        const legacyMap = { AUTO: 'auto', LOW: 'baixo', MEDIUM: 'medio', HIGH: 'alto', ULTRA: 'ultra' };
        if (!state.graphicsConfig?.customMode && legacyMap[e.target.value]) {
          state.graphicsConfig = window.NexusGraphicsCore
            ? window.NexusGraphicsCore.normalizeGraphicsConfig({ ...(state.graphicsConfig || {}), preset: legacyMap[e.target.value] })
            : { ...(state.graphicsConfig || {}), preset: legacyMap[e.target.value] };
        }
        applyHudConfig();
        applyGraphicsConfig();
        saveState();
        syncPreferencesToServer();
        showToast(`Qualidade visual definida para ${e.target.value}.`);
      };
    }
    if ($('cfgDensity')) {
      $('cfgDensity').onchange = (e) => {
        state.hudConfig.density = e.target.value;
        applyHudConfig();
        saveState();
        syncPreferencesToServer();
        showToast(`Densidade da interface: ${e.target.value}.`);
      };
    }
    if ($('cfgResetDefaults')) {
      $('cfgResetDefaults').onclick = () => {
        state.hudConfig = {
          cinemaMode: true,
          clock: true,
          agents: true,
          score: true,
          quickDock: true,
          density: 'padrao',
          visualQuality: 'AUTO',
          chatEnvMode: 'atmosphere',
        };
        state.valkyrieConfig = {
          enabled: true,
          placement: 'banner',
          fit: 'cover',
          glow: 'cyan-fire',
          opacity: 0.9,
          customUrl: '',
          bannerCollapsed: false,
        };
        if (window.NexusGraphicsCore) {
          state.graphicsConfig = { ...window.NexusGraphicsCore.DEFAULT_GRAPHICS_CONFIG };
          state.photoStyleConfig = { ...window.NexusGraphicsCore.DEFAULT_PHOTO_STYLE };
        }
        applyHudConfig();
        applyGraphicsConfig();
        saveState();
        syncPreferencesToServer(true);
        if (state.activeView === 'chat') startChatAtmosphere();
        showToast('Configurações restauradas para os padrões originais.');
      };
    }
    if ($('cfgChatEnvMode')) {
      $('cfgChatEnvMode').onchange = (e) => {
        state.hudConfig.chatEnvMode = e.target.value;
        saveState();
        syncPreferencesToServer();
        if (state.activeView === 'chat') startChatAtmosphere();
        showToast(`Ambiente do Chat atualizado (${e.target.options[e.target.selectedIndex]?.text || e.target.value}).`);
      };
    }
    if ($('cfgUiMotionLevel')) {
      $('cfgUiMotionLevel').onchange = (e) => {
        state.hudConfig.uiMotionLevel = e.target.value || '120hz-reactive';
        applyHudConfig();
        saveState();
        syncPreferencesToServer();
        if (state.activeView === 'chat') startChatAtmosphere();
        showToast(`Fluidez & VFX: ${e.target.options[e.target.selectedIndex]?.text || e.target.value}`);
      };
    }
    if ($('cfgLatencyRegion')) {
      $('cfgLatencyRegion').onchange = (e) => {
        state.latencyRegionMode = e.target.value;
        saveState();
        syncPreferencesToServer();
        pingServerLive();
        showToast(`Exibição de ping atualizada: ${e.target.options[e.target.selectedIndex]?.text || e.target.value}`);
      };
    }
    if ($('chatAtmosphereToggle')) {
      $('chatAtmosphereToggle').onclick = () => {
        const order = ['atmosphere', 'orbit', 'off'];
        const next = order[(order.indexOf(state.hudConfig.chatEnvMode || 'atmosphere') + 1) % order.length];
        state.hudConfig.chatEnvMode = next;
        applyHudConfig();
        saveState();
        syncPreferencesToServer();
        startChatAtmosphere();
        showToast(`Ambiente do Chat: ${next === 'off' ? 'Desativado' : next === 'orbit' ? 'Modo Órbita' : 'Modo Atmosfera'}`);
      };
    }
    if ($('cfgWeatherCity')) {
      $('cfgWeatherCity').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          $('cfgWeatherApplyBtn')?.click();
        }
      });
    }
    if ($('cfgWeatherApplyBtn')) {
      $('cfgWeatherApplyBtn').onclick = () => {
        const city = ($('cfgWeatherCity')?.value || '').trim();
        if (!city) return showToast('Digite o nome de uma cidade primeiro.');
        fetchWeatherByQuery({ city });
      };
    }
    if ($('cfgWeatherGeoBtn')) {
      $('cfgWeatherGeoBtn').onclick = () => {
        if (!navigator.geolocation) return showToast('Geolocalização não suportada.');
        navigator.geolocation.getCurrentPosition(
          (pos) => fetchWeatherByQuery({ lat: pos.coords.latitude, lon: pos.coords.longitude, label: 'Minha Localização' }),
          (err) => showToast(`Localização não autorizada: ${err.message}`),
          { timeout: 8000 }
        );
      };
    }
    if ($('cfgCreatorPhotoInput')) {
      $('cfgCreatorPhotoInput').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const ps = state.photoStyleConfig || {};
          const encoder = window.NexusAccountsUi?.processAvatarOrBannerFile;
          const dataUrl = encoder
            ? await encoder(file, 1400, { format: ps.exportFormat || 'image/webp', quality: (ps.exportQuality || 88) / 100 })
            : await processImage(file);
          state.creatorPhoto = dataUrl;
          syncCreatorPhotoUI();
          applyPhotoStudioStyles();
          saveState();
          await syncPreferencesToServer(true);
          showToast('Foto de entrada salva na sua conta e pronta para a abertura.');
        } catch (err) {
          showToast(err.message);
        }
        e.target.value = '';
      };
    }
    if ($('cfgCreatorPhotoClear')) {
      $('cfgCreatorPhotoClear').onclick = async () => {
        state.creatorPhoto = '';
        syncCreatorPhotoUI();
        saveState();
        await syncPreferencesToServer(true);
        showToast('Foto de entrada removida da conta.');
      };
    }
    if ($('replayCinemaBtn')) {
      $('replayCinemaBtn').onclick = () => runCinemaBoot(true);
    }
    if ($('skipCinemaBoot')) {
      $('skipCinemaBoot').onclick = () => finishCinemaBoot();
    }
    if ($('cinemaBoot')) {
      $('cinemaBoot').onclick = (e) => {
        if (e.target === $('cinemaBoot') || e.target === $('cinemaBootCanvas') || e.target.classList.contains('boot-stage')) {
          finishCinemaBoot();
        }
      };
    }

    // Valkyrie Arise - Image & Visual Identity Settings Wiring
    if ($('cfgValkyrieEnabled')) {
      $('cfgValkyrieEnabled').onchange = (e) => {
        state.valkyrieConfig.enabled = e.target.checked;
        applyValkyrieConfig();
        saveState();
        syncPreferencesToServer();
        showToast(`Imagem do App Nexus: ${e.target.checked ? 'ativada' : 'desativada'}.`);
      };
    }
    if ($('cfgValkyriePlacement')) {
      $('cfgValkyriePlacement').onchange = (e) => {
        const nextP = e.target.value === 'wallpaper' ? 'hidden' : (e.target.value === 'all' ? 'banner' : e.target.value);
        state.valkyrieConfig.placement = nextP;
        applyValkyrieConfig();
        saveState();
        syncPreferencesToServer();
        const labels = {
          banner: 'Banner Destaque na Central',
          'icon-only': 'Apenas Ícone no Menu Lateral',
          hidden: 'Ocultar na Interface',
        };
        showToast(`Exibição da imagem: ${labels[nextP] || nextP}.`);
      };
    }
    if ($('cfgValkyrieFit')) {
      $('cfgValkyrieFit').onchange = (e) => {
        state.valkyrieConfig.fit = e.target.value;
        applyValkyrieConfig();
        saveState();
        syncPreferencesToServer();
        showToast(`Enquadramento da imagem: ${e.target.value === 'contain' ? 'Inteiro (Contain)' : 'Panorâmico (Cover)'}.`);
      };
    }
    if ($('cfgValkyrieGlow')) {
      $('cfgValkyrieGlow').onchange = (e) => {
        state.valkyrieConfig.glow = e.target.value;
        applyValkyrieConfig();
        saveState();
        syncPreferencesToServer();
        showToast('Efeito de borda neon atualizado.');
      };
    }
    if ($('cfgValkyrieOpacity')) {
      $('cfgValkyrieOpacity').oninput = (e) => {
        const val = parseFloat(e.target.value) || 0.9;
        state.valkyrieConfig.opacity = val;
        if ($('cfgValkyrieOpacityVal')) $('cfgValkyrieOpacityVal').textContent = `${Math.round(val * 100)}%`;
        const wp = $('valkyrieWallpaper');
        if (wp) wp.style.opacity = String(val);
        const prevImg = $('cfgValkyriePreviewImg');
        if (prevImg) prevImg.style.opacity = String(val);
        const banArt = document.querySelector('.valkyrie-banner-art img');
        if (banArt) banArt.style.opacity = String(val);
      };
      $('cfgValkyrieOpacity').onchange = () => {
        saveState();
        syncPreferencesToServer();
      };
    }
    if ($('cfgValkyriePhotoInput')) {
      $('cfgValkyriePhotoInput').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const ps = state.photoStyleConfig || {};
          const encoder = window.NexusAccountsUi?.processAvatarOrBannerFile;
          const dataUrl = encoder
            ? await encoder(file, 1600, { format: ps.exportFormat || 'image/webp', quality: (ps.exportQuality || 88) / 100 })
            : await processImage(file);
          state.valkyrieConfig.customUrl = dataUrl;
          applyValkyrieConfig();
          saveState();
          await syncPreferencesToServer(true);
          showToast('Imagem personalizada do app salva na sua conta!');
        } catch (err) {
          showToast(err.message);
        }
        e.target.value = '';
      };
    }
    if ($('cfgValkyrieResetBtn')) {
      $('cfgValkyrieResetBtn').onclick = () => {
        state.valkyrieConfig.customUrl = '';
        state.valkyrieConfig.fit = 'cover';
        state.valkyrieConfig.glow = 'cyan-fire';
        state.valkyrieConfig.opacity = 0.9;
        state.valkyrieConfig.placement = 'banner';
        state.valkyrieConfig.enabled = true;
        applyValkyrieConfig();
        saveState();
        syncPreferencesToServer(true);
        showToast('Arte oficial Valkyrie Arise e padrões restaurados!');
      };
    }
    if ($('cfgValkyrieOpenLightboxBtn')) $('cfgValkyrieOpenLightboxBtn').onclick = openValkyrieLightbox;
    if ($('cfgValkyrieZoomBtn')) $('cfgValkyrieZoomBtn').onclick = openValkyrieLightbox;
    if ($('cfgValkyriePreviewImg')) $('cfgValkyriePreviewImg').onclick = openValkyrieLightbox;
    if ($('closeValkyrieLightbox')) $('closeValkyrieLightbox').onclick = closeValkyrieLightbox;
    if ($('valkyrieLightboxSettingsBtn')) {
      $('valkyrieLightboxSettingsBtn').onclick = () => {
        closeValkyrieLightbox();
        openCreatorPhotoModal();
      };
    }
    if ($('valkyrieLightboxModal')) {
      $('valkyrieLightboxModal').onclick = (e) => {
        if (e.target === $('valkyrieLightboxModal')) closeValkyrieLightbox();
      };
    }

    // App Rules Informational Notice Modal Wiring (!) & Sidebar Regras
    if ($('openServionNavBtn')) {
      $('openServionNavBtn').onclick = () => {
        if (!state.auth?.user?.isCreator) {
          showToast('NEXUS SERVION é exclusivo do Criador.');
          return;
        }
        closeSidebar();
        window.NexusServionUi?.open?.();
      };
    }
    if ($('appRulesNoticeBtn')) $('appRulesNoticeBtn').onclick = openAppRulesNoticeModal;
    if ($('sidebarAppRulesBtn')) {
      $('sidebarAppRulesBtn').onclick = () => {
        closeSidebar();
        openAppRulesNoticeModal();
      };
    }
    if ($('closeRulesNoticeModalBtn')) $('closeRulesNoticeModalBtn').onclick = closeAppRulesNoticeModal;
    if ($('dismissRulesNoticeModalBtn')) $('dismissRulesNoticeModalBtn').onclick = closeAppRulesNoticeModal;
    if ($('appRulesNoticeModal')) {
      $('appRulesNoticeModal').onclick = (e) => {
        if (e.target === $('appRulesNoticeModal')) closeAppRulesNoticeModal();
      };
    }

    // Creator Exclusive App Photo & Format Quick Modal Wiring
    if ($('creatorAppPhotoTopBtn')) $('creatorAppPhotoTopBtn').onclick = openCreatorPhotoModal;
    if ($('creatorAppPhotoSideBtn')) {
      $('creatorAppPhotoSideBtn').onclick = () => {
        closeSidebar();
        openCreatorPhotoModal();
      };
    }
    if ($('closeCreatorPhotoModalBtn')) $('closeCreatorPhotoModalBtn').onclick = closeCreatorPhotoModal;
    if ($('creatorPhotoModal')) {
      $('creatorPhotoModal').onclick = (e) => {
        if (e.target === $('creatorPhotoModal')) closeCreatorPhotoModal();
      };
    }
    if ($('cpModalOpenSettingsBtn')) {
      $('cpModalOpenSettingsBtn').onclick = () => {
        closeCreatorPhotoModal();
        navigate('settings');
      };
    }
    if ($('cpModalPhotoInput')) {
      $('cpModalPhotoInput').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const ps = state.photoStyleConfig || {};
          const encoder = window.NexusAccountsUi?.processAvatarOrBannerFile;
          const dataUrl = encoder
            ? await encoder(file, 1600, { format: ps.exportFormat || 'image/webp', quality: (ps.exportQuality || 88) / 100 })
            : await processImage(file);
          state.valkyrieConfig.customUrl = dataUrl;
          applyValkyrieConfig();
          await saveCreatorAppPhotoToServer(true);
        } catch (err) {
          showToast(err.message);
        }
        e.target.value = '';
      };
    }
    if ($('cpModalResetBtn')) {
      $('cpModalResetBtn').onclick = async () => {
        state.valkyrieConfig.customUrl = '';
        state.valkyrieConfig.fit = 'cover';
        state.valkyrieConfig.glow = 'cyan-fire';
        state.valkyrieConfig.opacity = 0.9;
        state.valkyrieConfig.placement = 'banner';
        state.valkyrieConfig.enabled = true;
        if (window.NexusGraphicsCore) {
          state.photoStyleConfig = { ...window.NexusGraphicsCore.DEFAULT_PHOTO_STYLE };
        }
        applyValkyrieConfig();
        await saveCreatorAppPhotoToServer(false);
        showToast('Foto e formato restaurados para o padrão do Criador.');
      };
    }
    if ($('settingsQuickRulesBtn')) {
      $('settingsQuickRulesBtn').onclick = () => {
        if (state.activeView !== 'settings') navigate('settings');
        setTimeout(() => {
          window.__nexusOpenSettingsTab?.('regras');
          $('settingsAppRulesMount')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 40);
      };
    }
    if ($('settingsQuickAppPhotoBtn')) {
      $('settingsQuickAppPhotoBtn').onclick = () => openCreatorPhotoModal();
    }
    if ($('openProfilePhotoShortcutBtn')) {
      $('openProfilePhotoShortcutBtn').onclick = () => {
        if (state.auth?.user?.isCreator) {
          openCreatorPhotoModal();
        } else {
          navigate('profile');
        }
      };
    }
    if ($('cpModalSyncAvatarBtn')) {
      $('cpModalSyncAvatarBtn').onclick = async () => {
        if (!state.auth?.user) {
          showToast('Entre em sua conta primeiro para atualizar a foto de perfil.');
          return;
        }
        const photoUrl = state.valkyrieConfig?.customUrl || state.creatorPhoto || getGlobalBrandEmblemUrl() || '/public/assets/aistudio/1796043974954_220913b8.jpg';
        try {
          const res = await apiFetch('/api/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'update_profile',
              avatar: { url: photoUrl, posX: 50, posY: 50, scale: 100 },
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Falha ao atualizar foto de perfil.');
          if (data.user) handleUserUpdated(data.user);
          showToast('✅ Foto aplicada também como Foto de Perfil do NEXUS!');
        } catch (err) {
          showToast(err.message);
        }
      };
    }
    if ($('cpModalSaveBtn')) {
      $('cpModalSaveBtn').onclick = async () => {
        applyValkyrieConfig();
        const saved = await saveCreatorAppPhotoToServer(true);
        if (saved) closeCreatorPhotoModal();
      };
    }
    if ($('cpModalBrandFileInput')) {
      $('cpModalBrandFileInput').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const encoder = window.NexusAccountsUi?.processAvatarOrBannerFile;
          const dataUrl = encoder
            ? await encoder(file, 512, { format: 'image/png', quality: 0.92 })
            : await processImage(file);
          await applyGlobalBrandEmblem(dataUrl, { persist: true, syncServer: true });
          showToast('Símbolo "N" substituído em todo o app!');
        } catch (err) {
          showToast(err.message || 'Falha ao carregar símbolo.');
        }
        e.target.value = '';
      };
    }
    if ($('cpModalApplyBrandAllBtn')) {
      $('cpModalApplyBrandAllBtn').onclick = async () => {
        const raw = $('cpModalBrandUrlInput')?.value?.trim() || '';
        if (!raw || (!/^https?:\/\//i.test(raw) && !raw.startsWith('/') && !raw.startsWith('data:image/'))) {
          showToast('Informe uma URL de imagem válida ou envie um arquivo.');
          return;
        }
        await applyGlobalBrandEmblem(raw, { persist: true, syncServer: true });
        showToast('Nova imagem aplicada em todos os "N" do app!');
      };
    }
    document.querySelectorAll('#creatorPhotoModal [data-brand-preset]').forEach((btn) => {
      btn.onclick = async () => {
        if (!state.auth?.user?.isCreator) {
          showToast('Apenas o Criador pode trocar o símbolo ou tema oficial do app.');
          return;
        }
        const presetId = btn.dataset.brandPreset || 'original';
        const presetUrl = btn.dataset.brandUrl || '';
        await applyGlobalBrandEmblem(presetUrl, { preset: presetId, persist: true, syncServer: true });
        showToast(presetUrl ? `Tema "${btn.textContent.trim()}" aplicado em todo o app!` : 'Símbolo "N" original restaurado!');
      };
    });
    if ($('cpModalResetBrandBtn')) {
      $('cpModalResetBrandBtn').onclick = async () => {
        if ($('cpModalBrandUrlInput')) $('cpModalBrandUrlInput').value = '';
        await applyGlobalBrandEmblem('', { preset: 'original', persist: true, syncServer: true });
        showToast('Símbolo "N" padrão restaurado em todo o app.');
      };
    }

    // Bind both Settings & Modal Home Screen Launcher Icon controls
    for (const prefix of ['cfgLauncher', 'cpLauncher']) {
      const fileInput = $(`${prefix}IconInput`);
      if (fileInput) {
        fileInput.onchange = async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            const cur = state.launcherIconConfig || {};
            let dataUrl = '';
            let nextShape = cur.shape || 'squircle';
            let nextBg = cur.bgColor || '#02050b';
            let nextPad = cur.paddingPct ?? 8;
            if (window.NexusMediaCropper?.openCropperForFile) {
              const cropped = await window.NexusMediaCropper.openCropperForFile(file, {
                mode: 'launcher',
                title: 'Recortar Ícone do App / APK',
                shape: nextShape,
                bgColor: nextBg,
                paddingPct: nextPad,
                outputSize: 512,
              });
              if (!cropped) { e.target.value = ''; return; }
              dataUrl = cropped.dataUrl;
              nextShape = cropped.shape || nextShape;
              nextBg = cropped.bgColor || nextBg;
              nextPad = cropped.paddingPct ?? nextPad;
            } else {
              const encoder = window.NexusAccountsUi?.processAvatarOrBannerFile;
              dataUrl = encoder
                ? await encoder(file, 512, { format: 'image/png', quality: 0.94 })
                : await processImage(file);
            }
            state.launcherIconConfig = { ...cur, url: dataUrl, shape: nextShape, bgColor: nextBg, paddingPct: nextPad };
            syncLauncherIconControls();
            showToast('Ícone recortado! Clique em "Salvar Ícone da Tela Inicial" para publicar na nuvem.');
          } catch (err) {
            showToast(err?.message || 'Erro ao carregar imagem do ícone.');
          }
          e.target.value = '';
        };
      }
      const shapeEl = $(`${prefix}IconShape`);
      if (shapeEl) {
        shapeEl.onchange = () => {
          state.launcherIconConfig = { ...(state.launcherIconConfig || {}), shape: shapeEl.value };
          syncLauncherIconControls();
        };
      }
      const bgEl = $(`${prefix}IconBg`);
      if (bgEl) {
        bgEl.oninput = () => {
          state.launcherIconConfig = { ...(state.launcherIconConfig || {}), bgColor: bgEl.value };
          syncLauncherIconControls();
        };
      }
      const padEl = $(`${prefix}IconPadding`);
      if (padEl) {
        padEl.oninput = () => {
          state.launcherIconConfig = { ...(state.launcherIconConfig || {}), paddingPct: Number(padEl.value) };
          syncLauncherIconControls();
        };
      }
      const saveBtn = $(`${prefix}IconSaveBtn`);
      if (saveBtn) {
        saveBtn.onclick = () => saveLauncherIconToServer();
      }
      const resetBtn = $(`${prefix}IconResetBtn`);
      if (resetBtn) {
        resetBtn.onclick = () => resetLauncherIconOnServer();
      }
    }

    if ($('cfgPinHomeShortcutBtn')) $('cfgPinHomeShortcutBtn').onclick = () => pinHomeShortcutWithBrand();
    if ($('cpPinHomeShortcutBtn')) $('cpPinHomeShortcutBtn').onclick = () => pinHomeShortcutWithBrand();
    if ($('cfgDownloadApkIconPngBtn')) {
      $('cfgDownloadApkIconPngBtn').onclick = async () => {
        try {
          const cfg = state.launcherIconConfig || {};
          const srcUrl = cfg.url || '/assets/icon-512.png';
          const png512 = await renderLauncherIconPng(srcUrl, 512, {
            shape: cfg.shape || 'squircle',
            bgColor: cfg.bgColor || '#02050b',
            paddingPct: cfg.paddingPct ?? 8,
          });
          const a = document.createElement('a');
          a.href = png512;
          a.download = 'nerviy-nero-icon-512.png';
          document.body.appendChild(a);
          a.click();
          a.remove();
          showToast('⬇ PNG 512×512 baixado para recompilação do APK!');
        } catch (err) {
          showToast(err?.message || 'Erro ao gerar PNG 512×512 do ícone.');
        }
      };
    }

    const saveCreatorAppDisplayName = async (sourceInputId) => {
      const val = ($(sourceInputId)?.value || '').trim();
      if (!val) return showToast('Informe um nome oficial para o aplicativo.');
      const ok = await applyBrandIdentity({ appDisplayName: val, persist: true, syncServer: true });
      if (ok) showToast(`✔ Nome oficial do app atualizado para "${state.appDisplayName}"!`);
    };
    if ($('cfgAppDisplayNameSaveBtn')) $('cfgAppDisplayNameSaveBtn').onclick = () => saveCreatorAppDisplayName('cfgAppDisplayNameInput');
    if ($('cpAppDisplayNameSaveBtn')) $('cpAppDisplayNameSaveBtn').onclick = () => saveCreatorAppDisplayName('cpAppDisplayNameInput');

    if ($('cfgChatAvatarNameInput')) {
      $('cfgChatAvatarNameInput').onchange = async (e) => {
        const nextName = (e.target.value || '').trim() || 'ORIO';
        const ok = await applyBrandIdentity({ chatAssistantName: nextName, persist: true, syncServer: true });
        if (ok) showToast(`✔ Nome do badge no chat atualizado para "${state.chatAssistantName}".`);
      };
    }

    const handleCreatorChatAvatarUpload = async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        let dataUrl = '';
        if (window.NexusMediaCropper?.openCropperForFile) {
          const cropped = await window.NexusMediaCropper.openCropperForFile(file, {
            mode: 'avatar',
            title: 'Recortar Foto da IA no Chat',
            shape: 'circle',
            outputSize: 192,
          });
          if (!cropped) return;
          dataUrl = cropped.dataUrl;
        } else {
          const encoder = window.NexusAccountsUi?.processAvatarOrBannerFile;
          dataUrl = encoder
            ? await encoder(file, 256, { format: 'image/webp', quality: 0.88 })
            : await processImage(file);
        }
        const nextMap = { ...getMergedAiAvatars(), auto: dataUrl };
        state.aiAvatars = window.NexusMediaCropper?.writeLocalAiAvatars
          ? window.NexusMediaCropper.writeLocalAiAvatars(nextMap)
          : nextMap;
        saveState();
        if (state.auth?.user?.isCreator) {
          await applyBrandIdentity({ chatAssistantAvatarUrl: dataUrl, persist: true, syncServer: true });
        }
        if (state.auth?.user) {
          window.NexusCloudSync?.saveProfile?.({ ...state.auth.user, preferences: { ...(state.auth.user.preferences || {}), aiAvatars: state.aiAvatars } }).catch(() => {});
        }
        renderAiAvatarsGrid();
        renderChat(true);
        showToast('✔ Foto da IA no chat recortada e sincronizada!');
      } catch (err) {
        showToast(err?.message || 'Erro ao carregar imagem do chat.');
      }
    };
    if ($('cfgChatAvatarFileInput')) $('cfgChatAvatarFileInput').onchange = handleCreatorChatAvatarUpload;
    if ($('cpChatAvatarFileInput')) $('cpChatAvatarFileInput').onchange = handleCreatorChatAvatarUpload;

    const resetCreatorChatAvatar = async () => {
      const nextMap = { ...getMergedAiAvatars() };
      delete nextMap.auto;
      state.aiAvatars = window.NexusMediaCropper?.writeLocalAiAvatars
        ? window.NexusMediaCropper.writeLocalAiAvatars(nextMap)
        : nextMap;
      saveState();
      if (state.auth?.user?.isCreator) {
        await applyBrandIdentity({ chatAssistantAvatarUrl: '', chatAssistantName: 'ORIO', persist: true, syncServer: true });
      }
      renderAiAvatarsGrid();
      renderChat(true);
      showToast('↺ Badge do chat restaurado para texto ORIO.');
    };
    if ($('cfgChatAvatarResetBtn')) $('cfgChatAvatarResetBtn').onclick = resetCreatorChatAvatar;
    if ($('cpChatAvatarResetBtn')) $('cpChatAvatarResetBtn').onclick = resetCreatorChatAvatar;

    const saveAiAvatarMap = (nextMap) => {
      state.aiAvatars = window.NexusMediaCropper?.writeLocalAiAvatars
        ? window.NexusMediaCropper.writeLocalAiAvatars(nextMap)
        : nextMap;
      saveState();
      if (state.auth?.user) {
        window.NexusCloudSync?.saveProfile?.({
          ...state.auth.user,
          preferences: { ...(state.auth.user.preferences || {}), aiAvatars: state.aiAvatars },
        }).catch(() => {});
      }
      renderChat(true);
      renderAiAvatarsGrid();
    };

    const renderAiAvatarsGrid = () => {
      const grid = $('cfgAiAvatarsGrid');
      if (!grid) return;
      const avatars = getMergedAiAvatars();
      const agentsMap = window.OrionCore?.AGENTS || {};
      const items = [
        { id: 'auto', name: state.chatAssistantName || 'ORIO (Auto)', color: '#2ac8ff' },
        ...Object.values(agentsMap).slice(0, 12).map((ag) => ({
          id: ag.id,
          name: String(ag.name || ag.id).replace(/\s*\([^)]*\)/g, ''),
          color: ag.color || '#38bdf8',
        })),
      ];
      grid.innerHTML = items.map((it) => {
        const src = String(avatars[it.id] || '').trim();
        return `
          <div class="ai-avatar-card">
            <div class="ai-avatar-thumb" style="border-color:${esc(it.color)}">
              ${src ? `<img src="${esc(src)}" alt="${esc(it.name)}">` : `<span>${esc(it.name.slice(0, 2).toUpperCase())}</span>`}
            </div>
            <div class="ai-avatar-meta">
              <strong>${esc(it.name)}</strong>
              <div class="ai-avatar-btns">
                <label class="secondary-btn btn-xs file-btn">
                  <span>Editar</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" data-ai-avatar-pick="${esc(it.id)}" hidden>
                </label>
                ${src ? `<button type="button" class="ghost-btn btn-xs" data-ai-avatar-reset="${esc(it.id)}">↺</button>` : ''}
              </div>
            </div>
          </div>`;
      }).join('');

      grid.querySelectorAll('[data-ai-avatar-pick]').forEach((inp) => {
        inp.onchange = async (ev) => {
          const file = ev.target.files?.[0];
          const id = inp.dataset.aiAvatarPick;
          ev.target.value = '';
          if (!file || !id) return;
          try {
            const cropped = window.NexusMediaCropper?.openCropperForFile
              ? await window.NexusMediaCropper.openCropperForFile(file, {
                  mode: 'avatar',
                  title: `Recortar Foto · ${items.find((x) => x.id === id)?.name || id}`,
                  shape: 'circle',
                  outputSize: 160,
                })
              : null;
            if (!cropped?.dataUrl) return;
            const next = { ...getMergedAiAvatars(), [id]: cropped.dataUrl };
            saveAiAvatarMap(next);
            showToast(`✔ Foto atualizada para ${items.find((x) => x.id === id)?.name || id}!`);
          } catch (err) {
            showToast(err?.message || 'Erro ao recortar foto.');
          }
        };
      });
      grid.querySelectorAll('[data-ai-avatar-reset]').forEach((btn) => {
        btn.onclick = () => {
          const id = btn.dataset.aiAvatarReset;
          if (!id) return;
          const next = { ...getMergedAiAvatars() };
          delete next[id];
          saveAiAvatarMap(next);
          showToast('↺ Foto restaurada para o padrão.');
        };
      });
    };
    window.__nexusRenderAiAvatarsGrid = renderAiAvatarsGrid;
    renderAiAvatarsGrid();

    const bindCpField = (id, applyFn, persist = false) => {
      const el = $(id);
      if (!el) return;
      el.oninput = () => {
        applyFn(el.value);
        applyValkyrieConfig();
      };
      el.onchange = () => {
        applyFn(el.value);
        applyValkyrieConfig();
        saveState();
        if (persist) saveCreatorAppPhotoToServer(false);
      };
    };
    bindCpField('cpModalAspect', (v) => {
      state.photoStyleConfig.aspectShape = v;
      state.valkyrieConfig.shape = v;
    }, true);
    bindCpField('cpModalFit', (v) => {
      state.photoStyleConfig.objectFit = v;
      state.valkyrieConfig.fit = v;
    }, true);
    bindCpField('cpModalPlacement', (v) => {
      state.valkyrieConfig.placement = v;
      state.valkyrieConfig.enabled = v !== 'hidden';
    }, true);
    bindCpField('cpModalExportFormat', (v) => {
      state.photoStyleConfig.exportFormat = v;
    }, true);
    bindCpField('cpModalBorderStyle', (v) => {
      state.photoStyleConfig.borderStyle = v;
    }, true);
    bindCpField('cpModalGlow', (v) => {
      state.valkyrieConfig.glow = v;
    }, true);
    bindCpField('cpModalZoom', (v) => {
      state.photoStyleConfig.zoom = Number(v);
    }, true);
    bindCpField('cpModalRot', (v) => {
      state.photoStyleConfig.rotation = Number(v);
    }, true);
    bindCpField('cpModalRadius', (v) => {
      state.photoStyleConfig.borderRadius = Number(v);
      state.valkyrieConfig.borderRadius = Number(v);
    }, true);
    bindCpField('cpModalOpacity', (v) => {
      state.valkyrieConfig.opacity = parseFloat(v) || 0.9;
    }, true);

    // Estúdio de Foto, Formato, Qualidade & Borda Customizada
    const bindPhotoField = (id, key, parseVal = (v) => v, onChangeSave = false) => {
      const el = $(id);
      if (!el) return;
      const update = () => {
        state.photoStyleConfig[key] = parseVal(el.value);
        applyPhotoStudioStyles();
      };
      el.oninput = () => {
        update();
        if (onChangeSave) {
          saveState();
          syncPreferencesToServer();
        }
      };
      el.onchange = () => {
        update();
        saveState();
        syncPreferencesToServer();
      };
    };
    bindPhotoField('cfgPhotoFormat', 'exportFormat', (v) => v, true);
    bindPhotoField('cfgPhotoAspect', 'aspectShape', (v) => v, true);
    bindPhotoField('cfgPhotoFit', 'objectFit', (v) => v, true);
    bindPhotoField('cfgPhotoBorderStyle', 'borderStyle', (v) => v, true);
    bindPhotoField('cfgPhotoQuality', 'exportQuality', Number);
    bindPhotoField('cfgPhotoZoom', 'zoom', Number);
    bindPhotoField('cfgPhotoRot', 'rotation', Number);
    bindPhotoField('cfgPhotoPanX', 'panX', Number);
    bindPhotoField('cfgPhotoPanY', 'panY', Number);
    bindPhotoField('cfgPhotoBright', 'brightness', Number);
    bindPhotoField('cfgPhotoContrast', 'contrast', Number);
    bindPhotoField('cfgPhotoSat', 'saturate', Number);
    bindPhotoField('cfgPhotoBlur', 'blur', Number);
    bindPhotoField('cfgPhotoBorderWidth', 'borderWidth', Number);
    bindPhotoField('cfgPhotoBorderRadius', 'borderRadius', Number);
    bindPhotoField('cfgPhotoBorderColor', 'borderColor', (v) => v);
    bindPhotoField('cfgPhotoGlow', 'glowIntensity', Number);
    bindPhotoField('cfgPhotoShadow', 'shadowDepth', Number);

    if ($('cfgPhotoResetBtn')) {
      $('cfgPhotoResetBtn').onclick = () => {
        if (window.NexusGraphicsCore) {
          state.photoStyleConfig = { ...window.NexusGraphicsCore.DEFAULT_PHOTO_STYLE };
        }
        applyPhotoStudioStyles();
        saveState();
        saveCreatorAppPhotoToServer(true);
      };
    }

    // Interface Switcher (NEXUS <-> FLOCK)
    document.querySelectorAll('.iface-btn[data-interface-mode]').forEach((btn) => {
      btn.onclick = () => setInterfaceMode(btn.dataset.interfaceMode);
    });

    // Motor Gráfico Estilo Forza & FPS (Até 277 FPS) + M55 5G
    if ($('cfgForzaPreset')) {
      $('cfgForzaPreset').onchange = (e) => {
        const presetId = e.target.value;
        state.graphicsConfig = window.NexusGraphicsCore
          ? window.NexusGraphicsCore.normalizeGraphicsConfig({ ...(state.graphicsConfig || {}), preset: presetId, customMode: false })
          : { ...(state.graphicsConfig || {}), preset: presetId, customMode: false };
        applyGraphicsConfig();
        saveState();
        syncPreferencesToServer();
        showToast(`Preset gráfico Forza: ${window.NexusGraphicsCore?.FORZA_PRESETS?.[presetId]?.label || presetId}`);
      };
    }
    if ($('cfgMaxFpsSlider')) {
      $('cfgMaxFpsSlider').oninput = (e) => {
        state.graphicsConfig.maxFps = Number(e.target.value);
        applyGraphicsConfig();
      };
      $('cfgMaxFpsSlider').onchange = () => {
        saveState();
        syncPreferencesToServer();
        showToast(`Taxa alvo definida em ${state.graphicsConfig.maxFps} FPS.`);
      };
    }
    document.querySelectorAll('[data-fps-pick]').forEach((btn) => {
      btn.onclick = () => {
        state.graphicsConfig.maxFps = Number(btn.dataset.fpsPick);
        applyGraphicsConfig();
        saveState();
        syncPreferencesToServer();
        showToast(`Limite ajustado para ${state.graphicsConfig.maxFps} FPS.`);
      };
    });
    if ($('cfgM55Boost')) {
      $('cfgM55Boost').onchange = (e) => {
        state.graphicsConfig.m55Boost = Boolean(e.target.checked);
        applyGraphicsConfig();
        saveState();
        syncPreferencesToServer();
        showToast(e.target.checked ? 'Otimização Galaxy M55 5G ativada.' : 'Otimização Galaxy M55 5G desativada.');
      };
    }
    if ($('cfgGfxCustomMode')) {
      $('cfgGfxCustomMode').onchange = (e) => {
        state.graphicsConfig.customMode = Boolean(e.target.checked);
        applyGraphicsConfig();
        saveState();
        syncPreferencesToServer();
      };
    }
    const bindGfxCustom = (id, key, parseVal = (v) => v, isCheckbox = false) => {
      const el = $(id);
      if (!el) return;
      const handler = () => {
        state.graphicsConfig.customMode = true;
        state.graphicsConfig[key] = isCheckbox ? Boolean(el.checked) : parseVal(el.value);
        applyGraphicsConfig();
      };
      el.oninput = handler;
      el.onchange = () => {
        handler();
        saveState();
        syncPreferencesToServer();
      };
    };
    bindGfxCustom('cfgGfxDpr', 'dprCap', Number);
    bindGfxCustom('cfgGfxTexSize', 'textureSize', Number);
    bindGfxCustom('cfgGfxGlow', 'shadowsGlow', (v) => v);
    bindGfxCustom('cfgGfxBlur', 'backdropBlur', (v) => v);
    bindGfxCustom('cfgGfxParticles', 'particleScale', Number);
    bindGfxCustom('cfgGfxAtmosphere', 'atmosphere', Boolean, true);
    bindGfxCustom('cfgGfxAntialias', 'antialias', Boolean, true);

    const refreshHdCacheUi = async (warmNote) => {
      const cacheMod = window.NexusHdGraphicsCache;
      const sumEl = $('gfxHdCacheSummary');
      const fillEl = $('gfxHdCacheFill');
      if (!cacheMod || !sumEl) return;
      try {
        const stats = await cacheMod.getStats();
        const prefix = warmNote ? `${warmNote} · ` : '';
        sumEl.textContent = `${prefix}Uso atual: ${stats.bytesFormatted} de ${stats.budgetGb} GB (${stats.usagePercent}%) · ${stats.itemsCount} pacotes HD · Motor: ${stats.backend}`;
        if (fillEl) fillEl.style.width = `${Math.max(stats.bytesUsed > 0 ? 2 : 0, Math.min(100, stats.usagePercent))}%`;
      } catch {
        sumEl.textContent = 'Armazenamento 3D em segundo plano pronto (máx. 28 GB por arquivo/app).';
      }
    };
    window.NexusHdGraphicsCache?.onStatusChange?.((st) => {
      if (st?.active && $('gfxHdCacheSummary')) {
        $('gfxHdCacheSummary').textContent = `${st.label || 'Gerando texturas HD…'} (${Math.round((st.progress || 0) * 100)}%)`;
      } else if ($('view-settings') && !$('view-settings').hidden) {
        refreshHdCacheUi();
      }
    });
    if ($('gfxHdCacheWarmBtn')) {
      $('gfxHdCacheWarmBtn').onclick = async () => {
        showToast('Gerando e salvando texturas 8K/HD em segundo plano sem travar...');
        try {
          if (globe?.atlasData && typeof globe.upgradeGlobeTextures === 'function') {
            globe.lastTexSize = 0;
            await globe.upgradeGlobeTextures(globe.atlasData);
          }
          await refreshHdCacheUi('Pacotes HD atualizados');
          showToast('Texturas HD salvas no limite de até 28 GB por arquivo/app!');
        } catch {
          await refreshHdCacheUi();
        }
      };
    }
    if ($('gfxHdCacheClearBtn')) {
      $('gfxHdCacheClearBtn').onclick = async () => {
        await window.NexusHdGraphicsCache?.clearCache?.();
        if (globe) globe.lastTexSize = 0;
        await refreshHdCacheUi('Cache limpo');
        showToast('Cache gráfico 3D limpo.');
      };
    }
    refreshHdCacheUi();

    // Voice TTS & STT (pt-BR Feminina calibrada)
    const toggleVoiceEnabled = () => {
      state.voiceEnabled = !state.voiceEnabled;
      if (!state.voiceEnabled) stopSpeaking();
      saveState();
      syncVoiceControlsUi();
      showToast(state.voiceEnabled ? 'Voz feminina da IA (pt-BR) ativada.' : 'Voz de resposta desativada.');
    };

    if ($('voiceGlobalToggle')) $('voiceGlobalToggle').onclick = toggleVoiceEnabled;
    if ($('chatVoiceToggleBtn')) $('chatVoiceToggleBtn').onclick = toggleVoiceEnabled;
    const setVoiceStyleMode = (nextMode) => {
      const clean = nextMode === 'cloned' ? 'cloned' : 'current';
      state.voiceConfig = {
        ...(state.voiceConfig || {}),
        voiceStyleMode: clean,
        ...(clean === 'cloned' ? { voiceEngine: state.voiceConfig?.voiceEngine === 'local' ? 'auto' : (state.voiceConfig?.voiceEngine || 'auto'), preset: state.voiceConfig?.preset || 'reze_suave' } : {}),
      };
      lastVoiceDiagnostic = null;
      saveState();
      syncVoiceControlsUi();
      syncPreferencesToServer();
      showToast(clean === 'cloned'
        ? '🎙 Voz Clonada ativada para as respostas das IAs!'
        : '✨ Voz Atual (Padrão) mantida para as respostas das IAs.');
    };
    if ($('chatVoiceStyleToggleBtn')) {
      $('chatVoiceStyleToggleBtn').onclick = () => {
        const cur = state.voiceConfig?.voiceStyleMode === 'cloned' ? 'cloned' : 'current';
        setVoiceStyleMode(cur === 'cloned' ? 'current' : 'cloned');
      };
    }
    if ($('cfgVoiceStyleCurrentBtn')) $('cfgVoiceStyleCurrentBtn').onclick = () => setVoiceStyleMode('current');
    if ($('cfgVoiceStyleClonedBtn')) $('cfgVoiceStyleClonedBtn').onclick = () => setVoiceStyleMode('cloned');
    if ($('chatVoiceStopBtn')) $('chatVoiceStopBtn').onclick = () => { stopSpeaking(); showToast('Leitura em voz interrompida.'); };
    if ($('cfgVoiceStopBtn')) $('cfgVoiceStopBtn').onclick = () => { stopSpeaking(); showToast('Leitura em voz interrompida.'); };

    if ($('cfgVoiceEnabled')) {
      $('cfgVoiceEnabled').onchange = (e) => {
        state.voiceEnabled = Boolean(e.target.checked);
        if (!state.voiceEnabled) stopSpeaking();
        saveState();
        syncVoiceControlsUi();
        syncPreferencesToServer(true);
        showToast(state.voiceEnabled ? 'Leitura automática ativada.' : 'Leitura automática desativada.');
      };
    }

    if ($('cfgVoicePreset')) {
      $('cfgVoicePreset').onchange = (e) => {
        const presetId = e.target.value;
        const preset = window.NexusVoiceCore?.VOICE_PRESETS?.[presetId];
        state.voiceConfig = {
          ...(state.voiceConfig || {}),
          preset: presetId,
          voiceLocked: true,
          ...(preset ? { rate: preset.rate, pitch: preset.pitch, volume: preset.volume } : {}),
        };
        saveState();
        syncVoiceControlsUi();
        syncPreferencesToServer(true);
        showToast(`Perfil de voz travado: ${preset?.label || presetId}`);
      };
    }

    if ($('cfgVoiceEngine')) {
      $('cfgVoiceEngine').onchange = (e) => {
        lastVoiceDiagnostic = null;
        const val = e.target.value || 'auto';
        stickyHumanVoiceEngine = val !== 'auto' ? val : '';
        state.voiceConfig = {
          ...(state.voiceConfig || {}),
          voiceEngine: val,
          lockedEngine: val !== 'auto' ? val : '',
          voiceLocked: val !== 'auto' || Boolean(state.voiceConfig?.voiceURI),
        };
        saveState();
        syncVoiceControlsUi();
        syncPreferencesToServer(true);
        showToast(val === 'auto'
          ? 'Motor automático liberado.'
          : `Motor travado: ${e.target.options[e.target.selectedIndex]?.text || val}`);
      };
    }

    if ($('cfgVoiceCloneSyncBtn')) {
      $('cfgVoiceCloneSyncBtn').onclick = async () => {
        const btn = $('cfgVoiceCloneSyncBtn');
        btn.disabled = true;
        btn.textContent = 'Sincronizando Clone…';
        try {
          const res = await apiFetch('/api/voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'clone_sync' }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Falha ao sincronizar clone no servidor.');
          if ($('cfgVoiceRefAudioEl') && data.referenceMp3Url) {
            $('cfgVoiceRefAudioEl').src = data.referenceMp3Url;
            $('cfgVoiceRefAudioEl').load();
          }
          await refreshVoiceStatusFromServer();
          showToast(data.elevenlabsVoiceId
            ? `✅ Clone ElevenLabs IVC sincronizado (${data.sampleCount || 1} amostra(s)).`
            : `✅ ${data.sampleCount || 1} amostra(s) prontas (configure ElevenLabs/Fish Audio ou use XTTS-v2/Fallback).`);
        } catch (err) {
          showToast(err.message || 'Erro ao sincronizar clone vocal.');
        } finally {
          btn.disabled = false;
          btn.textContent = '🎙 Sincronizar Clone no Servidor';
        }
      };
    }

    if ($('cfgVoiceSampleInput')) {
      $('cfgVoiceSampleInput').onchange = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (!files.length) return;
        const limited = files.slice(0, 8);
        let uploadedCount = 0;
        let lastData = null;
        try {
          for (let idx = 0; idx < limited.length; idx += 1) {
            const file = limited[idx];
            if (file.size > 24 * 1024 * 1024) {
              showToast(`"${file.name}" excede 24 MB e foi ignorado.`);
              continue;
            }
            showToast(`Extraindo amostra ${idx + 1}/${limited.length} em 24kHz (${file.name})…`);
            const dataUrl = await new Promise((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(r.result);
              r.onerror = () => reject(new Error(`Falha ao ler ${file.name}.`));
              r.readAsDataURL(file);
            });
            const res = await apiFetch('/api/voice', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'upload_sample', mode: 'append', dataUrl, fileName: file.name }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `Falha ao processar ${file.name}.`);
            lastData = data;
            uploadedCount += 1;
          }
          if (uploadedCount > 0) {
            lastVoiceDiagnostic = null;
            if ($('cfgVoiceRefAudioEl') && lastData?.referenceMp3Url) {
              $('cfgVoiceRefAudioEl').src = lastData.referenceMp3Url;
              $('cfgVoiceRefAudioEl').load();
            }
            await refreshVoiceStatusFromServer();
            showToast(`🎙 ${uploadedCount} amostra(s) adicionada(s) e combinada(s) em 24kHz!`);
          }
        } catch (err) {
          showToast(err.message || 'Erro ao processar arquivo(s) de voz.');
        }
      };
    }

    if ($('cfgVoiceClearSamplesBtn')) {
      $('cfgVoiceClearSamplesBtn').onclick = async () => {
        try {
          const res = await apiFetch('/api/voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'clear_samples' }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Falha ao limpar amostras.');
          lastVoiceDiagnostic = null;
          await refreshVoiceStatusFromServer();
          showToast(data.message || 'Amostras personalizadas limpas.');
        } catch (err) {
          showToast(err.message || 'Erro ao limpar amostras.');
        }
      };
    }

    if ($('cfgVoiceSelect')) {
      $('cfgVoiceSelect').onchange = (e) => {
        const chosen = e.target.value || '';
        state.voiceConfig = {
          ...(state.voiceConfig || {}),
          voiceURI: chosen,
          voiceLocked: Boolean(chosen),
          ...(chosen ? { voiceEngine: 'local', lockedEngine: 'local' } : {}),
        };
        if (chosen) stickyHumanVoiceEngine = 'local';
        saveState();
        syncVoiceControlsUi();
        syncPreferencesToServer(true);
        showToast(chosen
          ? 'Voz travada e salva no perfil (não troca sozinha).'
          : 'Seleção automática de voz liberada.');
      };
    }

    const bindVoiceSlider = (id, key) => {
      const el = $(id);
      if (!el) return;
      el.oninput = (e) => {
        state.voiceConfig = { ...(state.voiceConfig || {}), [key]: Number(e.target.value) };
        saveState();
        syncVoiceControlsUi();
        syncPreferencesToServer();
      };
    };
    bindVoiceSlider('cfgVoiceRate', 'rate');
    bindVoiceSlider('cfgVoicePitch', 'pitch');
    bindVoiceSlider('cfgVoiceVolume', 'volume');

    if ($('cfgVoiceTestBtn')) {
      $('cfgVoiceTestBtn').onclick = () => {
        unlockAudioPlayback();
        const sample = 'Oi! Essa é a minha voz feminina clonada direto do seu vídeo de referência aqui no NEXUS AXIOM. Tudo pronto para conversar com você!';
        const ok = speakText(sample, { forceSpeak: true });
        if (ok) showToast('Reproduzindo prévia da voz feminina clonada…');
      };
    }

    if (typeof window !== 'undefined' && window.speechSynthesis && typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', syncVoiceControlsUi);
    }
    syncVoiceControlsUi();

    // Live Creator Quota Side Monitor + Chat MCP Drawer + Settings Auditoria
    async function refreshCreatorQuotaMonitor() {
      const btn = $('creatorQuotaAlertBtn');
      const panel = $('creatorQuotaSideMonitor');
      const bodyEl = $('creatorQuotaMonitorBody');
      const metaEl = $('cqMonthMeta');
      if (!state.auth?.user?.isCreator) {
        if (btn) btn.hidden = true;
        if (panel) panel.hidden = true;
        return;
      }
      if (btn) btn.hidden = false;
      try {
        const r = await apiFetch('/api/chat?action=creator_quota_live', { cache: 'no-store' });
        if (!r.ok) return;
        const d = await r.json();
        const alert = d?.liveAlert;
        if (!alert) return;
        const sev = alert.severity || 'ok';
        const isWarnSev = sev === 'warn' || sev === 'warning';
        const badgeIcon = sev === 'critical' ? '🚨' : (isWarnSev ? '⚠' : '⚡');
        const label = sev === 'critical'
          ? `Cota Crítica (${alert.totalRequests} reqs)`
          : (isWarnSev ? `Alerta Mês (${alert.totalRequests} reqs)` : `Cotas OK · ${alert.totalRequests} reqs`);
        if (btn) {
          btn.textContent = `${badgeIcon} ${label}`;
          btn.classList.toggle('is-warn', isWarnSev);
          btn.classList.toggle('is-critical', sev === 'critical');
        }
        if (metaEl) {
          metaEl.textContent = `${alert.monthKey || ''} · Dia ${alert.dayOfMonth}/${alert.daysInMonth} (${alert.daysRemaining}d restantes) · ${alert.totalActiveUsers} usuário(s) ativos`;
        }
        if (bodyEl) {
          const items = Array.isArray(alert.items) ? alert.items : [];
          bodyEl.innerHTML = items.map((it) => {
            const itemSev = it.severity === 'warning' ? 'is-warn' : (it.severity === 'critical' ? 'is-critical' : '');
            const pct = it.globalMonthlyLimit > 0 ? Math.min(100, Math.round(it.monthlyPercent || 0)) : 0;
            const toneClass = it.severity === 'critical' ? 'tone-err' : ((it.severity === 'warn' || it.severity === 'warning') ? 'tone-warn' : 'tone-ok');
            return `
              <div class="cq-item ${itemSev}">
                <div class="cq-item-head">
                  <strong>${esc(it.name)}</strong>
                  <span class="badge-chip ${toneClass} tabular-nums">${it.globalMonthlyInfinite ? 'Livre' : `${pct}% mês`}</span>
                </div>
                <div class="cq-item-stats tabular-nums">
                  <span>Usado mês: <b>${Number(it.monthlyTokensUsed || 0).toLocaleString('pt-BR')}</b>${it.globalMonthlyInfinite ? '' : ` / ${Number(it.globalMonthlyLimit || 0).toLocaleString('pt-BR')}`}</span>
                  <span>Ativos: <b>${it.activeUsers}</b> · ~${Number(it.dailyBurnRate || 0).toLocaleString('pt-BR')}/dia</span>
                  <span>Teto/usuário: <b>${it.userTokenInfinite ? 'Ilimitado' : `${Number(it.userTokenLimit || 0).toLocaleString('pt-BR')} tk`}</b></span>
                  <span>Projeção fim do mês: <b>${Number(it.projectedMonthEnd || 0).toLocaleString('pt-BR')} tk</b></span>
                </div>
                ${!it.globalMonthlyInfinite ? `
                  <div class="cq-bar"><i style="width:${Math.max(4, pct)}%"></i></div>
                ` : ''}
                <div class="cq-item-actions">
                  <button class="secondary-btn btn-xs" type="button" data-cq-balance="${esc(it.id)}" data-cq-cap="${it.suggestedPerUserCap}">
                    ⚖ Sugerir ${Number(it.suggestedPerUserCap || 0).toLocaleString('pt-BR')} tk/usuário
                  </button>
                </div>
              </div>
            `;
          }).join('') || '<p class="panel-note">Nenhum consumo de IA registrado neste mês ainda.</p>';

          bodyEl.querySelectorAll('[data-cq-balance]').forEach((b) => {
            b.onclick = async () => {
              b.disabled = true;
              try {
                const res = await apiFetch('/api/chat', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    action: 'vault_rebalance_quotas',
                    providerId: b.dataset.cqBalance,
                    userTokenLimit: Number(b.dataset.cqCap || 20000),
                  }),
                });
                if (!res.ok) throw new Error('Falha ao equilibrar cota.');
                showToast('Cota reequilibrada para durar até o fim do mês!');
                refreshCreatorQuotaMonitor();
              } catch (err) {
                showToast(err.message);
              } finally {
                b.disabled = false;
              }
            };
          });
        }
      } catch {}
    }
    window.__nexusRefreshCreatorQuotaMonitor = refreshCreatorQuotaMonitor;

    if ($('creatorQuotaAlertBtn')) {
      $('creatorQuotaAlertBtn').onclick = () => {
        const panel = $('creatorQuotaSideMonitor');
        if (!panel) return;
        panel.hidden = !panel.hidden;
        if (!panel.hidden) refreshCreatorQuotaMonitor();
      };
    }
    if ($('closeCreatorQuotaMonitorBtn')) {
      $('closeCreatorQuotaMonitorBtn').onclick = () => {
        if ($('creatorQuotaSideMonitor')) $('creatorQuotaSideMonitor').hidden = true;
      };
    }
    if ($('cqRebalanceBtn')) {
      $('cqRebalanceBtn').onclick = async () => {
        const btn = $('cqRebalanceBtn');
        btn.disabled = true;
        try {
          const res = await apiFetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'vault_rebalance_quotas' }),
          });
          if (!res.ok) throw new Error('Falha ao equilibrar todas as cotas.');
          showToast('✅ Todas as IAs equilibradas para durar até o fim do mês!');
          refreshCreatorQuotaMonitor();
        } catch (err) {
          showToast(err.message);
        } finally {
          btn.disabled = false;
        }
      };
    }
    if ($('cqOpenVaultSettingsBtn')) {
      $('cqOpenVaultSettingsBtn').onclick = () => {
        if ($('creatorQuotaSideMonitor')) $('creatorQuotaSideMonitor').hidden = true;
        openModuleSettingsModal('chat');
        setTimeout(() => {
          $('settingsAiVaultMount')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      };
    }
    if ($('nexusImmersiveExitBtn')) {
      $('nexusImmersiveExitBtn').onclick = () => navigate('central');
    }
    if ($('nexusModuleSettingsFab')) {
      $('nexusModuleSettingsFab').onclick = () => openModuleSettingsModal(state.activeView);
    }
    if ($('closeModuleSettingsModalBtn')) {
      $('closeModuleSettingsModalBtn').onclick = () => closeModuleSettingsModal();
    }
    if ($('moduleSettingsModal')) {
      $('moduleSettingsModal').onclick = (e) => {
        if (e.target === $('moduleSettingsModal')) closeModuleSettingsModal();
      };
    }

    // Chat MCP Drawer (Claude, Grok, ChatGPT & Fable + Android Auto-Bridge)
    async function renderChatMcpDrawer() {
      const mount = $('chatMcpCards');
      if (!mount) return;
      mount.innerHTML = '<p class="panel-note">Carregando conectores MCP…</p>';
      try {
        const res = await apiFetch('/api/chat?action=mcp_status', { cache: 'no-store' });
        const d = await res.json().catch(() => ({}));
        const connectors = Array.isArray(d.connectors) ? d.connectors : [];
        mount.innerHTML = connectors.map((c) => `
          <div class="chat-mcp-card ${c.connected ? 'connected' : ''}">
            <div class="chat-mcp-card-top">
              <strong>${esc(c.name)}</strong>
              <span class="badge-chip ${c.connected ? 'tone-ok' : ''}">${c.connected ? 'MCP Ativo' : 'Opcional'}</span>
            </div>
            <small>${esc(c.vendor)} · Modelo: <code>${esc(c.model)}</code>${c.creatorAutoBypass ? ' · Criador Auto-Autorizado' : ''}</small>
            <div class="chat-mcp-card-actions">
              <button class="primary-btn btn-xs" type="button" data-mcp-run="${esc(c.id)}">⚡ Executar no Chat</button>
              <button class="secondary-btn btn-xs" type="button" data-mcp-app="${esc(c.id)}" data-mcp-pkg="${esc(c.androidPackage || '')}" data-mcp-lbl="${esc(c.name)}">📱 App Android</button>
            </div>
          </div>
        `).join('') || '<p class="panel-note">Nenhum conector MCP disponível.</p>';

        mount.querySelectorAll('[data-mcp-run]').forEach((b) => {
          b.onclick = async () => {
            const cid = b.dataset.mcpRun;
            const userDraft = ($('messageInput')?.value || '').trim();
            const prompt = userDraft || `Apresente um diagnóstico rápido e útil do projeto atual via conector MCP (${cid.toUpperCase()}).`;
            if (!activeConversation()) createConversation();
            addMessage('user', `[MCP ${cid.toUpperCase()}] ${prompt}`, []);
            b.disabled = true;
            b.textContent = 'Executando…';
            try {
              const r = await apiFetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'mcp_execute', connectorId: cid, prompt }),
              });
              const out = await r.json().catch(() => ({}));
              if (!r.ok) throw new Error(out.error || 'Falha na execução MCP.');
              addMessage('assistant', out.reply || 'Sem resposta.', [], { agentName: `MCP · ${cid.toUpperCase()} (${out.model || ''})` });
              speakText(out.reply || '');
              if (userDraft && $('messageInput')) {
                $('messageInput').value = '';
                resizeTextarea();
              }
              if ($('chatMcpDrawer')) $('chatMcpDrawer').hidden = true;
              if ($('chatMcpBtn')) $('chatMcpBtn').setAttribute('aria-expanded', 'false');
              refreshCreatorQuotaMonitor();
            } catch (err) {
              showToast(err.message);
            } finally {
              b.disabled = false;
              b.textContent = '⚡ Executar no Chat';
            }
          };
        });

        mount.querySelectorAll('[data-mcp-app]').forEach((b) => {
          b.onclick = () => {
            window.NexusOpenPermissionSheet?.(b.dataset.mcpApp, {
              packageName: b.dataset.mcpPkg || '',
              label: b.dataset.mcpLbl || b.dataset.mcpApp,
            });
          };
        });
      } catch {
        mount.innerHTML = '<p class="panel-note tone-warn">Não foi possível consultar os conectores MCP agora.</p>';
      }
    }

    if ($('chatMcpBtn')) {
      $('chatMcpBtn').onclick = () => {
        const drawer = $('chatMcpDrawer');
        if (!drawer) return;
        drawer.hidden = !drawer.hidden;
        $('chatMcpBtn').setAttribute('aria-expanded', String(!drawer.hidden));
        if (!drawer.hidden) renderChatMcpDrawer();
      };
    }
    if ($('chatMcpShareClaudeBtn')) {
      $('chatMcpShareClaudeBtn').onclick = () => {
        window.NexusMcpActions?.shareContextToClaudeApp?.();
      };
    }
    if ($('chatMcpCopyConfigBtn')) {
      $('chatMcpCopyConfigBtn').onclick = () => {
        if ($('chatMcpDrawer')) $('chatMcpDrawer').hidden = true;
        if ($('chatMcpBtn')) $('chatMcpBtn').setAttribute('aria-expanded', 'false');
        window.NexusOpenInstallModal?.('ais');
      };
    }
    if ($('closeChatMcpDrawerBtn')) {
      $('closeChatMcpDrawerBtn').onclick = () => {
        if ($('chatMcpDrawer')) $('chatMcpDrawer').hidden = true;
        if ($('chatMcpBtn')) $('chatMcpBtn').setAttribute('aria-expanded', 'false');
      };
    }

    // Auditoria de IPs & Backup de Perfis (Aba em Configurações + Atalho Central Beta)
    async function refreshSettingsAuditSummary() {
      const mount = $('settingsAuditSummaryMount');
      if (!mount || !state.auth?.user?.isCreator) return;
      mount.innerHTML = '<p class="panel-note">Carregando registros de auditoria e snapshots…</p>';
      try {
        const [auditRes, backupRes] = await Promise.all([
          apiFetch('/api/accounts?action=audit_logs&limit=25', { cache: 'no-store' }),
          apiFetch('/api/accounts?action=backup_profiles', { cache: 'no-store' }),
        ]);
        const auditData = auditRes.ok ? await auditRes.json().catch(() => ({})) : {};
        const backupData = backupRes.ok ? await backupRes.json().catch(() => ({})) : {};
        const logs = Array.isArray(auditData.auditLogs) ? auditData.auditLogs : (Array.isArray(auditData.logs) ? auditData.logs : []);
        const snapshotOk = Boolean(backupData.snapshot?.ok);
        const totalProfiles = Number(backupData.snapshot?.totalAccounts ?? backupData.store?.users?.length ?? 0);
        const lastSnapAt = backupData.snapshot?.timestamp ? new Date(backupData.snapshot.timestamp).toLocaleTimeString('pt-BR') : 'Agora';
        mount.innerHTML = `
          <div class="audit-summary-grid">
            <div class="audit-mini-stat"><span>Registros IP/Geo</span><strong class="tabular-nums">${logs.length}</strong></div>
            <div class="audit-mini-stat"><span>Snapshot Protegido</span><strong class="tabular-nums">${snapshotOk ? lastSnapAt : 'Pendente'}</strong></div>
            <div class="audit-mini-stat"><span>Perfis em Backup</span><strong class="tabular-nums">${totalProfiles}</strong></div>
          </div>
          ${logs.length ? `
            <div class="audit-mini-list">
              ${logs.slice(0, 6).map((l) => `
                <div class="audit-mini-row">
                  <strong>${esc(l.action || l.event || 'Evento')} · @${esc(l.username || 'anon')}</strong>
                  <span class="tabular-nums">${esc(l.ip || 'N/D')} · ${esc(l.geo?.summary || l.country || 'Local')} · ${esc(l.platform || '')} · ${new Date(l.timestamp || l.at || Date.now()).toLocaleString('pt-BR')}</span>
                </div>
              `).join('')}
            </div>
          ` : '<p class="panel-note">Nenhum log de IP registrado ainda.</p>'}
        `;
      } catch {
        mount.innerHTML = '<p class="panel-note">Clique em "Abrir na Central Beta" para visualizar a auditoria completa.</p>';
      }
    }
    window.__nexusRefreshSettingsAuditSummary = refreshSettingsAuditSummary;

    if ($('openBetaAuditFromSettingsBtn')) {
      $('openBetaAuditFromSettingsBtn').onclick = () => openBetaAdmin('audit');
    }
    if ($('settingsAuditRefreshBtn')) {
      $('settingsAuditRefreshBtn').onclick = () => {
        refreshSettingsAuditSummary();
        showToast('Auditoria de IPs e backups atualizados.');
      };
    }
    if ($('settingsRunAuditExportBtn')) {
      $('settingsRunAuditExportBtn').onclick = async () => {
        try {
          const r = await apiFetch('/api/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'export_audit_report' }),
          });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(d.error || 'Falha ao exportar relatório.');
          downloadJson(`nexus-auditoria-ip-${Date.now()}.json`, d.report || d);
          showToast('📄 Relatório Legal de Auditoria IP exportado!');
        } catch (err) {
          showToast(err.message);
        }
      };
    }
    if ($('settingsRunBackupBtn')) {
      $('settingsRunBackupBtn').onclick = async () => {
        try {
          const r = await apiFetch('/api/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'save_profiles_snapshot', note: 'Snapshot manual via Configurações' }),
          });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(d.error || 'Falha ao gerar backup.');
          showToast('💾 Snapshot de Backup de Perfis salvo com sucesso!');
          refreshSettingsAuditSummary();
        } catch (err) {
          showToast(err.message);
        }
      };
    }

    if ($('micInputBtn')) {
      $('micInputBtn').onclick = () => {
        const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Rec) return showToast('Reconhecimento de voz não suportado neste navegador.');
        const rec = new Rec();
        rec.lang = 'pt-BR';
        pulseGlobe('listening', 0.7);
        rec.onresult = (ev) => {
          const txt = ev.results?.[0]?.[0]?.transcript || '';
          if ($('messageInput')) {
            $('messageInput').value = ($('messageInput').value + ' ' + txt).trim();
            resizeTextarea();
          }
        };
        rec.onend = () => pulseGlobe('idle', 0);
        rec.onerror = () => pulseGlobe('idle', 0);
        rec.start();
      };
    }

    // Quick Dock, Signals, Command Matrix
    if ($('quickDockToggle')) {
      $('quickDockToggle').onclick = () => {
        const items = $('quickDockItems');
        if (items) {
          items.hidden = !items.hidden;
          $('quickDockToggle').setAttribute('aria-expanded', String(!items.hidden));
        }
      };
    }
    document.querySelectorAll('[data-dock-nav]').forEach((b) => { b.onclick = () => navigate(b.dataset.dockNav); });
    document.querySelectorAll('[data-dock-skill]').forEach((b) => { b.onclick = () => openSkill(b.dataset.dockSkill); });

    if ($('signalsTopBtn')) $('signalsTopBtn').onclick = () => openSkill('signal-center');
    if ($('settingsTop2')) $('settingsTop2').onclick = () => navigate('settings');
    if ($('cmdMatrixTop')) $('cmdMatrixTop').onclick = openCommandMatrix;
    if ($('closeCmdModal')) $('closeCmdModal').onclick = () => { if ($('commandMatrixModal')) $('commandMatrixModal').hidden = true; };
    if ($('cmdPaletteSearch')) $('cmdPaletteSearch').oninput = renderCommandMatrixList;

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCommandMatrix();
        return;
      }
      if (e.key === 'Escape') {
        if ($('commandMatrixModal')) $('commandMatrixModal').hidden = true;
        if ($('framesModal')) $('framesModal').hidden = true;
        if ($('attachMenu')) $('attachMenu').hidden = true;
        if ($('aiPowerPopover')) $('aiPowerPopover').hidden = true;
        closeBetaAdmin();
        closeCreatorPhotoModal();
        closeValkyrieLightbox();
        dismissOtaModal();
        closeSidebar();
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        openCommandMatrix();
      }
    });

    // Global Tactile 120Hz Reactive Click Ripple + Chat Atmosphere Pointer VFX
    if (!document.body.dataset.nexusTapRippleWired) {
      document.body.dataset.nexusTapRippleWired = '1';
      document.addEventListener('pointerdown', (e) => {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        if (reduced || document.body.dataset.uiVfx === 'minimal') return;
        if (state.activeView === 'chat' && e.target?.closest?.('#view-chat')) {
          triggerChatVfxPulse(e.clientX, e.clientY);
        }
        const hit = e.target?.closest?.('button, .nav-item, .quick-card, .chip-btn, .settings-tab-btn, .msg-action-pill');
        if (!hit || hit.disabled) return;
        if (document.body.dataset.uiVfx === '120hz-reactive') {
          const ripple = document.createElement('span');
          ripple.className = 'nexus-tap-ripple';
          ripple.style.left = `${e.clientX}px`;
          ripple.style.top = `${e.clientY}px`;
          document.body.appendChild(ripple);
          setTimeout(() => { try { ripple.remove(); } catch {} }, 460);
        }
      }, { passive: true });

      const chatRootEl = $('chatViewRoot');
      if (chatRootEl) {
        chatRootEl.addEventListener('pointermove', (e) => {
          if (state.activeView !== 'chat' || state.hudConfig?.uiMotionLevel !== '120hz-reactive') return;
          const canvas = $('chatAtmosphereCanvas');
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            chatPointerVfx.x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            chatPointerVfx.y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
            chatPointerVfx.active = true;
          }
        }, { passive: true });
      }
    }
  }

  function startClocks() {
    const updateClock = () => {
      const now = new Date();
      if ($('hudClock')) $('hudClock').textContent = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      if ($('footerDate')) $('footerDate').textContent = now.toLocaleDateString('pt-BR');
      const up = formatDuration(Date.now() - state.sessionStartedAt);
      if ($('rightUptime')) $('rightUptime').textContent = up;
      if ($('scoreUptime')) $('scoreUptime').textContent = up;
      if (globe && state.activeView === 'central' && document.visibilityState === 'visible') {
        const fpsVal = globe.getFps();
        state.fpsHistory.push(fpsVal);
        if (state.fpsHistory.length > 14) state.fpsHistory.shift();
        if ($('globeFpsLabel')) $('globeFpsLabel').textContent = `${fpsVal} FPS`;
        if ($('topFpsVal')) $('topFpsVal').textContent = `${fpsVal} FPS`;
        drawSvgSparkline('sparkFps', state.fpsHistory, '#34d399', 64, 20);
      }
    };
    updateClock();
    clockInterval = setInterval(updateClock, 1000);
  }

  let bootTimers = [];
  let bootCanvasRaf = null;
  let bootCanvasTimer = null;

  function stopCinemaBootCanvas() {
    if (bootCanvasRaf) {
      cancelAnimationFrame(bootCanvasRaf);
      bootCanvasRaf = null;
    }
    if (bootCanvasTimer) {
      clearTimeout(bootCanvasTimer);
      bootCanvasTimer = null;
    }
  }

  function startCinemaBootCanvas() {
    stopCinemaBootCanvas();
    const canvas = $('cinemaBootCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stars = Array.from({ length: 140 }, (_, i) => ({
      x: ((Math.sin(i * 19.31) * 43758.5) % 1 + 1) % 1 - 0.5,
      y: ((Math.cos(i * 41.73) * 19283.1) % 1 + 1) % 1 - 0.5,
      z: 0.15 + ((i * 0.618) % 1) * 0.95,
      s: 0.7 + (i % 3) * 0.6,
    }));

    const tStart = performance.now();
    const drawFrame = (now) => {
      const boot = $('cinemaBoot');
      if (!boot || boot.hidden) {
        stopCinemaBootCanvas();
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width || window.innerWidth));
      const h = Math.max(240, Math.round(rect.height || window.innerHeight));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const elapsed = (now - tStart) / 1000;
      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.clearRect(0, 0, w, h);

      // Scene 1: Deep Space Starfield Warp
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        st.z -= 0.011;
        if (st.z <= 0.04) st.z = 1.05;
        const px = cx + (st.x / st.z) * w * 0.48;
        const py = cy + (st.y / st.z) * h * 0.48;
        if (px < -10 || px > w + 10 || py < -10 || py > h + 10) continue;
        const alpha = Math.min(0.95, (1.1 - st.z) * 0.9);
        ctx.fillStyle = `rgba(170, 238, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(px, py, st.s * (1.2 - st.z * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }

      // Scene 2+: Video 3 (@uixNinja) Curved Atmospheric Blue Earth Horizon + Sweeping Orbital Arcs
      const horizonAppear = Math.min(1, Math.max(0, (elapsed - 0.35) / 1.1));
      if (horizonAppear > 0) {
        const earthR = Math.max(w, h) * 0.88;
        const earthY = h + earthR * 0.85 - horizonAppear * 16;
        const limbGrad = ctx.createRadialGradient(cx, earthY, earthR * 0.9, cx, earthY, earthR * 1.08);
        limbGrad.addColorStop(0, 'rgba(3, 12, 28, 0.95)');
        limbGrad.addColorStop(0.55, `rgba(16, 112, 224, ${0.42 * horizonAppear})`);
        limbGrad.addColorStop(0.76, `rgba(42, 200, 255, ${0.72 * horizonAppear})`);
        limbGrad.addColorStop(1, 'rgba(42, 200, 255, 0)');
        ctx.fillStyle = limbGrad;
        ctx.beginPath();
        ctx.arc(cx, earthY, earthR * 1.08, Math.PI * 1.12, Math.PI * 1.88);
        ctx.fill();

        // Sweeping luminous orbital telemetry arcs
        ctx.save();
        ctx.translate(cx, cy);
        for (let ring = 0; ring < 2; ring++) {
          ctx.save();
          ctx.rotate((ring === 0 ? -0.22 : 0.28) + elapsed * (ring === 0 ? 0.14 : -0.1));
          ctx.beginPath();
          const rx = Math.min(w, h) * (0.36 + ring * 0.09);
          const ry = rx * 0.28;
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(130, 228, 255, ${(ring === 0 ? 0.28 : 0.18) * horizonAppear})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          const satAng = elapsed * (ring === 0 ? 1.8 : -1.3) + ring * 2.1;
          const sx = Math.cos(satAng) * rx;
          const sy = Math.sin(satAng) * ry;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      if (navigator.webdriver) {
        bootCanvasTimer = setTimeout(() => { bootCanvasRaf = requestAnimationFrame(drawFrame); }, 70);
      } else {
        bootCanvasRaf = requestAnimationFrame(drawFrame);
      }
    };
    bootCanvasRaf = requestAnimationFrame(drawFrame);
  }

  function finishCinemaBoot() {
    bootTimers.forEach((t) => clearTimeout(t));
    bootTimers = [];
    const boot = $('cinemaBoot');
    if (!boot) {
      stopCinemaBootCanvas();
      return;
    }
    boot.classList.add('fade-out');
    setTimeout(() => {
      boot.hidden = true;
      boot.classList.remove('fade-out');
      stopCinemaBootCanvas();
    }, 420);
  }

  function runCinemaBoot(force = false) {
    try {
      bootTimers.forEach((t) => clearTimeout(t));
      bootTimers = [];
      const skip = !force && (
        new URLSearchParams(window.location.search).get('autostart') === '1'
        || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
        || state.hudConfig.cinemaMode === false
      );
      const boot = $('cinemaBoot');
      if (!boot) return;
      if (skip) {
        boot.hidden = true;
        stopCinemaBootCanvas();
        return;
      }
      syncCreatorPhotoUI();
      boot.classList.remove('fade-out');
      boot.hidden = false;
      startCinemaBootCanvas();
      const lbl = $('bootPhaseLabel');
      if (lbl) lbl.textContent = 'CENA 1 · ESPAÇO PROFUNDO & ESTRELAS';
      bootTimers.push(setTimeout(() => {
        if (lbl) lbl.textContent = 'CENA 2 · ÓRBITAS PLANETÁRIAS & SISTEMA SOLAR';
      }, 4250));
      bootTimers.push(setTimeout(() => {
        if (lbl) lbl.textContent = 'CENA 3 · HORIZONTE ATMOSFÉRICO & NOVA ZELÂNDIA VISTA DO ESPAÇO';
      }, 9250));
      bootTimers.push(setTimeout(() => {
        if (lbl) lbl.textContent = 'CENA 4 · NÚCLEO MULTIAGENTE SINC · OLÁ, CRIADOR DO NEXUS';
      }, 13750));
      bootTimers.push(setTimeout(() => finishCinemaBoot(), 17000));
    } catch (err) {
      console.error('Cinema boot error:', err);
      finishCinemaBoot();
    }
  }

  function applyWorkspaceSnapshotToState(idbSettings) {
    if (!idbSettings || typeof idbSettings !== 'object') return false;
    const localTs = Number(state.clientUpdatedMs || 0);
    const idbTs = Number(idbSettings.clientUpdatedMs || idbSettings.savedAt || 0);
    if (localTs > 0 && idbTs <= localTs) return false;
    if (idbSettings.voiceEnabled !== undefined) state.voiceEnabled = Boolean(idbSettings.voiceEnabled);
    if (idbSettings.voiceConfig && typeof idbSettings.voiceConfig === 'object') {
      state.voiceConfig = window.NexusVoiceCore?.normalizeVoiceConfig
        ? window.NexusVoiceCore.normalizeVoiceConfig(idbSettings.voiceConfig)
        : { ...state.voiceConfig, ...idbSettings.voiceConfig };
    }
    if (idbSettings.hudConfig && typeof idbSettings.hudConfig === 'object') {
      state.hudConfig = { ...state.hudConfig, ...idbSettings.hudConfig };
    }
    if (idbSettings.graphicsConfig && typeof idbSettings.graphicsConfig === 'object') {
      state.graphicsConfig = window.NexusGraphicsCore?.normalizeGraphicsConfig
        ? window.NexusGraphicsCore.normalizeGraphicsConfig(idbSettings.graphicsConfig, state.hudConfig?.visualQuality)
        : { ...state.graphicsConfig, ...idbSettings.graphicsConfig };
    }
    if (idbSettings.photoStyleConfig && typeof idbSettings.photoStyleConfig === 'object') {
      state.photoStyleConfig = window.NexusGraphicsCore?.normalizePhotoStyle
        ? window.NexusGraphicsCore.normalizePhotoStyle(idbSettings.photoStyleConfig)
        : { ...state.photoStyleConfig, ...idbSettings.photoStyleConfig };
    }
    if (idbSettings.interfaceMode === 'flock' || idbSettings.interfaceMode === 'nexus') {
      state.interfaceMode = idbSettings.interfaceMode;
    }
    if (['both', 'sp', 'us'].includes(idbSettings.latencyRegionMode)) state.latencyRegionMode = idbSettings.latencyRegionMode;
    if (typeof idbSettings.effortAnimStyle === 'string') state.effortAnimStyle = idbSettings.effortAnimStyle;
    if (typeof idbSettings.weatherCity === 'string') state.weatherCity = idbSettings.weatherCity;
    if (idbSettings.autoHeal7ms !== undefined) state.autoHeal7ms = Boolean(idbSettings.autoHeal7ms);
    if (typeof idbSettings.activeModel === 'string' && idbSettings.activeModel) {
      state.activeModel = idbSettings.activeModel;
      if ($('aiPowerMode')) $('aiPowerMode').value = idbSettings.activeModel;
    }
    if (typeof idbSettings.effortLevel === 'string') state.effortLevel = idbSettings.effortLevel;
    if (typeof idbSettings.activeAgent === 'string') state.activeAgent = idbSettings.activeAgent;
    if (idbSettings.jarvisMode !== undefined) state.jarvisMode = Boolean(idbSettings.jarvisMode);
    if (idbSettings.memoryEnabled !== undefined) state.memoryEnabled = Boolean(idbSettings.memoryEnabled);
    if (Array.isArray(idbSettings.memory) && idbSettings.memory.length) state.memory = idbSettings.memory;
    if (Array.isArray(idbSettings.projects) && idbSettings.projects.length) state.projects = idbSettings.projects;
    if (idbSettings.activeProjectId) state.activeProjectId = idbSettings.activeProjectId;
    if (Array.isArray(idbSettings.missions) && idbSettings.missions.length) state.missions = idbSettings.missions;
    if (Array.isArray(idbSettings.favoriteSkills)) state.favoriteSkills = idbSettings.favoriteSkills;
    if (Array.isArray(idbSettings.disabledModules)) state.disabledModules = idbSettings.disabledModules;
    if (Array.isArray(idbSettings.customCommands)) state.customCommands = idbSettings.customCommands;
    if (idbSettings.drafts && typeof idbSettings.drafts === 'object') state.drafts = idbSettings.drafts;
    if (Array.isArray(idbSettings.conversations) && idbSettings.conversations.length) {
      state.conversations = window.NexusCloudSyncCore?.mergeConversationsSafe
        ? window.NexusCloudSyncCore.mergeConversationsSafe(state.conversations, idbSettings.conversations)
        : idbSettings.conversations;
      if (idbSettings.activeId) state.activeId = idbSettings.activeId;
      renderConversationList();
    }
    if (idbSettings.workspaceProfile && typeof idbSettings.workspaceProfile === 'object') state.workspaceProfile = idbSettings.workspaceProfile;
    if (typeof idbSettings.appDisplayName === 'string' && idbSettings.appDisplayName) state.appDisplayName = idbSettings.appDisplayName;
    if (typeof idbSettings.chatAssistantName === 'string' && idbSettings.chatAssistantName) state.chatAssistantName = idbSettings.chatAssistantName;
    if (Array.isArray(idbSettings.milestones) && idbSettings.milestones.length) state.milestones = idbSettings.milestones;
    if (Array.isArray(idbSettings.archive) && idbSettings.archive.length) state.archive = idbSettings.archive;
    if (Array.isArray(idbSettings.cards) && idbSettings.cards.length) state.cards = idbSettings.cards;
    if (idbSettings.flows && typeof idbSettings.flows === 'object') state.flows = idbSettings.flows;
    if (idbSettings.customDeck && typeof idbSettings.customDeck === 'object') state.customDeck = idbSettings.customDeck;
    if (idbSettings.lastBackupAt) state.lastBackupAt = idbSettings.lastBackupAt;
    if (idbTs > 0) state.clientUpdatedMs = idbTs;
    applyHudConfig();
    applyGraphicsConfig();
    applyPhotoStudioStyles();
    syncVoiceControlsUi();
    return true;
  }

  if (typeof window !== 'undefined') {
    window.NerviyPersistenceBridge = {
      getState: () => state,
      saveAll: () => { saveState(); return window.NexusCloudSync?.flushWorkspaceToCloud?.({ force: true }); },
      applyWorkspaceBackup: (ws) => {
        if (!ws || typeof ws !== 'object') return false;
        applyWorkspaceSnapshotToState({ ...ws, clientUpdatedMs: Date.now() + 1000 });
        saveState();
        return true;
      },
      getSessionInfo: () => ({
        userAuthenticated: Boolean(state.auth?.userAuthenticated),
        creatorDeviceTrusted: Boolean(state.auth?.creatorDeviceTrusted),
        sessionTtlDays: Number(state.auth?.sessionTtlDays || 90),
        sessionExpiresAt: Number(state.auth?.sessionExpiresAt || 0),
      }),
    };
  }

  // Init
  loadState();
  bindEvents();
  if (typeof window !== 'undefined' && window.NexusCloudSync?.loadAppSettings) {
    window.NexusCloudSync.loadAppSettings().then((idbSettings) => {
      applyWorkspaceSnapshotToState(idbSettings);
    }).catch(() => {});
  }
  const syncTopbarCloudBadge = () => {
    const btn = $('topbarCloudSyncBtn');
    if (!btn || !window.NexusCloudSync?.renderSyncBadge) return;
    window.NexusCloudSync.renderSyncBadge(btn, {
      serverUser: state.auth?.user || null,
      apiFetch,
      getState: () => state,
      getRules: () => window.NexusAppRulesEditorUi?.getCachedRules?.(),
      onToast: showToast,
      onConnected: async () => {
        const idToken = await window.NexusCloudSync.getIdToken(true);
        if (idToken) {
          const r = await apiFetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'firebase_restore', idToken }),
          });
          const rd = await parseJsonSafe(r);
          if (r.ok && rd?.token) {
            try { localStorage.setItem(USER_TOKEN_KEY, rd.token); } catch {}
          }
          if (rd?.creatorDeviceToken) {
            try { localStorage.setItem(CREATOR_DEVICE_KEY, rd.creatorDeviceToken); } catch {}
          }
        }
        await window.NexusCloudSync.syncAllToCloud({
          serverUser: state.auth?.user || null,
          apiFetch,
          getState: () => state,
          getRules: () => window.NexusAppRulesEditorUi?.getCachedRules?.(),
        });
        const rec = await window.NexusCloudSync.reconcileOnBoot({
          serverUser: state.auth?.user || null,
          apiFetch,
          force: true,
        }).catch(() => null);
        if (rec?.workspace) applyWorkspaceSnapshotToState(rec.workspace);
        showToast('☁ Conta Google vinculada! Login permanente e backup total ativos.');
        await checkAuth();
      },
    });
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('nexus:cloud-status', syncTopbarCloudBadge);
    setTimeout(syncTopbarCloudBadge, 300);
    setTimeout(syncTopbarCloudBadge, 1800);
  }
  if ($('messageInput') && state.drafts?.chat) {
    $('messageInput').value = state.drafts.chat;
  }
  renderConversationList();
  renderCentral();
  updateNotifBadge();
  setEye(false);
  resizeTextarea();

  try {
    if (window.NexusEarthGlobe && $('earthGlobe')) {
      globe = new window.NexusEarthGlobe($('earthGlobe'), {
        onHubChange: (hub) => updateHubTooltipUi(hub),
        onOutageChange: (scenario) => updateOutageSimUi(scenario),
        onInspectorChange: (info) => updateInspectorUi(info),
      });
      globe.setQuality(state.hudConfig?.visualQuality || 'AUTO');
      if (typeof globe.setGraphicsConfig === 'function') {
        globe.setGraphicsConfig(state.graphicsConfig);
      }
      window.NexusGlobeInstance = globe;
      globe.pauseLoop();
    }
  } catch (err) {
    console.error('Globe init error:', err);
  }

  applyGraphicsConfig();
  applyPhotoStudioStyles();

  function mountSettingsPanels() {
    initSettingsTabs();
    if ($('settingsAiVaultMount') && window.NexusAiStudioAdmin) {
      window.NexusAiStudioAdmin.mountCreatorVault($('settingsAiVaultMount'), {
        user: state.auth?.user || null,
        apiFetch,
        showToast,
        onVaultChanged: () => checkHealth(),
        navigateToChat: (customAiId) => {
          checkHealth().then(() => {
            navigate('chat');
            if (customAiId && typeof window.__nexusRefreshChatMatrix === 'function') {
              window.__nexusRefreshChatMatrix(customAiId);
            }
          });
        },
      });
    }
    if ($('settingsMemberAiQuotaMount') && window.NexusAiStudioAdmin) {
      window.NexusAiStudioAdmin.mountMemberQuotas($('settingsMemberAiQuotaMount'), {
        user: state.auth?.user || null,
        apiFetch,
      });
    }
    if ($('settingsModelRouterMount') && window.NexusEvolutionUi) {
      window.NexusEvolutionUi.mountRouterSummary($('settingsModelRouterMount'), {
        apiFetch,
        showToast,
        userAuthenticated: Boolean(state.auth?.userAuthenticated && state.auth?.user),
      });
    }
    if ($('settingsAppRulesMount') && window.NexusAppRulesEditorUi) {
      window.NexusAppRulesEditorUi.mount($('settingsAppRulesMount'), {
        user: state.auth?.user || null,
        apiFetch,
        showToast,
      });
    }
    if ($('settingsCloudSyncMount') && window.NexusCloudSync?.renderCloudCard) {
      window.NexusCloudSync.renderCloudCard($('settingsCloudSyncMount'), {
        apiFetch,
        getCurrentUser: () => state.auth?.user || null,
        onToast: showToast,
        onRestored: (res) => {
          if (res?.user) handleUserUpdated(res.user);
          if (res?.rules && window.NexusAppRulesEditorUi) {
            window.NexusAppRulesEditorUi.fetchAppRules(apiFetch).then(() => mountSettingsPanels()).catch(() => {});
          }
        },
      });
    }
    syncLauncherIconControls();
  }

  let activeSettingsTab = 'geral';
  function initSettingsTabs() {
    const isCreator = Boolean(state.auth?.user?.isCreator);
    const bar = $('settingsTabsBar');
    if (bar) {
      bar.querySelectorAll('.settings-tab-btn').forEach((btn) => {
        const creatorOnly = btn.dataset.creatorOnly === '1';
        btn.hidden = creatorOnly && !isCreator;
        btn.onclick = () => {
          if (btn.dataset.creatorOnly === '1' && !state.auth?.user?.isCreator) return;
          window.__nexusOpenSettingsTab(btn.dataset.settingsTab || 'geral');
        };
      });
    }
    if ($('settingsOpenBrandModalBtn')) {
      $('settingsOpenBrandModalBtn').onclick = () => openCreatorPhotoModal();
    }
    if ($('settingsOpenInfinallBtn')) {
      $('settingsOpenInfinallBtn').onclick = () => navigate('infinall');
    }
    if ((activeSettingsTab === 'marca' || activeSettingsTab === 'auditoria') && !isCreator) {
      activeSettingsTab = 'geral';
    }
    window.__nexusOpenSettingsTab(activeSettingsTab);
  }

  window.__nexusOpenSettingsTab = (tabId = 'geral') => {
    const isCreator = Boolean(state.auth?.user?.isCreator);
    let nextTab = String(tabId || 'geral');
    if ((nextTab === 'marca' || nextTab === 'auditoria') && !isCreator) nextTab = 'geral';
    activeSettingsTab = nextTab;

    document.querySelectorAll('#settingsTabsBar .settings-tab-btn').forEach((btn) => {
      const isMatch = btn.dataset.settingsTab === nextTab && !btn.hidden;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });
    document.querySelectorAll('#view-settings .settings-tab-panel').forEach((panel) => {
      const creatorOnly = panel.dataset.creatorOnly === '1';
      const shouldShow = panel.dataset.settingsPanel === nextTab && (!creatorOnly || isCreator);
      panel.hidden = !shouldShow;
    });
    if (nextTab === 'auditoria' && isCreator && typeof window.__nexusRefreshSettingsAuditSummary === 'function') {
      window.__nexusRefreshSettingsAuditSummary();
    }
  };
  initSettingsTabs();

  if (state.interfaceMode === 'flock') {
    setInterfaceMode('flock', { skipSave: true });
  } else {
    setInterfaceMode('nexus', { skipNav: true, skipSave: true });
  }

  if (stateObserver) {
    window.NexusStateObserverInstance = stateObserver;
    stateObserver.subscribe(applyObserverSnapshot);
  }

  startClocks();
  initOtaListeners();
  applyGlobalBrandEmblem(getGlobalBrandEmblemUrl(), { persist: false, syncServer: false });
  applyBrandIdentity({
    appDisplayName: state.appDisplayName || 'NEXUS AXIOM',
    chatAssistantName: state.chatAssistantName || 'ORIO',
    chatAssistantAvatarUrl: state.chatAssistantAvatarUrl || '',
    persist: false,
    syncServer: false,
  });
  apiFetch('/api/system?action=brand_emblem')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d) return;
      const serverUrl = typeof d.brandEmblemUrl === 'string' ? d.brandEmblemUrl : '';
      const serverPreset = typeof d.brandThemePreset === 'string' ? d.brandThemePreset : 'original';
      if (!state.auth?.user?.isCreator || (!getGlobalBrandEmblemUrl() && serverUrl)) {
        applyGlobalBrandEmblem(serverUrl, { preset: serverPreset, persist: true, syncServer: false });
      }
      applyBrandIdentity({
        appDisplayName: d.appDisplayName || state.appDisplayName || 'NEXUS AXIOM',
        chatAssistantName: d.chatAssistantName || state.chatAssistantName || 'ORIO',
        chatAssistantAvatarUrl: typeof d.chatAssistantAvatarUrl === 'string' ? d.chatAssistantAvatarUrl : (state.chatAssistantAvatarUrl || ''),
        persist: true,
        syncServer: false,
      });
      if (d.launcherUpdatedAt || d.launcherIconUrl) {
        state.launcherIconConfig = {
          url: d.launcherIconUrl || state.launcherIconConfig?.url || '',
          shape: d.launcherShape || state.launcherIconConfig?.shape || 'squircle',
          bgColor: d.launcherBgColor || state.launcherIconConfig?.bgColor || '#02050b',
          paddingPct: Number.isFinite(Number(d.launcherPaddingPct)) ? Number(d.launcherPaddingPct) : 8,
          updatedAt: Number(d.launcherUpdatedAt || 0),
        };
        syncLauncherIconControls();
        updateDynamicPwaLinks(d.launcherUpdatedAt);
      }
    })
    .catch(() => {});
  window.NexusAppRulesEditorUi?.fetchAppRules?.(apiFetch).catch(() => {});
  if (window.NexusFeatureScheduler) {
    window.NexusFeatureScheduler.onUnlockTransition((itemId, label) => {
      showToast(`✨ ${label || itemId} foi liberado agora!`);
      applyGuestControlLocks();
      if (typeof window.__nexusRefreshChatMatrix === 'function') window.__nexusRefreshChatMatrix();
      if (itemId === `feature:${state.activeView}`) {
        navigate(state.activeView, { recordHistory: false });
      }
    });
  }
  checkAuth()
    .then(() => syncPersistentTasksLookup())
    .then(() => window.NexusFeatureScheduler?.fetchSchedule?.(apiFetch, state.auth?.user || null))
    .then(() => applyGuestControlLocks())
    .then(checkHealth)
    .then(() => {
      syncCreatorBridgeGrants(state.auth?.user);
      refreshVoiceStatusFromServer();
      if (state.auth?.user?.isCreator && typeof window.__nexusRefreshCreatorQuotaMonitor === 'function') {
        window.__nexusRefreshCreatorQuotaMonitor();
        setInterval(() => {
          if (state.auth?.user?.isCreator && document.visibilityState === 'visible') {
            window.__nexusRefreshCreatorQuotaMonitor();
          }
        }, 25000);
      }
      pingServerLive();
      startLiveLatencyLoop();
      checkOtaUpdates();
    });

  if ('serviceWorker' in navigator && !window.NexusRuntime?.isBundledApp?.()) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js')
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    });
  }
}());
