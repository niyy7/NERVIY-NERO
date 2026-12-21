(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NexusLocalDeviceEngine = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const GB = 1024 * 1024 * 1024;
  const MB = 1024 * 1024;
  const MAX_QUOTA_GB = 28;
  const MAX_QUOTA_BYTES = MAX_QUOTA_GB * GB;
  const RESERVE_DEVICE_HEADROOM_BYTES = 512 * MB;
  const GLOBAL_EMBLEM_STORAGE_KEY = 'nexus_global_brand_emblem_v1';
  const LOCAL_USERS_STORAGE_KEY = 'nexus_ondevice_users_v1';
  const LOCAL_STATE_STORAGE_KEY = 'nexus_ondevice_state_v1';

  function formatBytes(bytes) {
    const n = Math.max(0, Number(bytes || 0));
    if (n >= GB) return `${(n / GB).toFixed(2)} GB`;
    if (n >= MB) return `${(n / MB).toFixed(1)} MB`;
    if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${Math.round(n)} B`;
  }

  function computeDynamicQuota(input = {}) {
    const usedBytes = Math.max(0, Number(input.usedBytes || 0));
    const deviceTotalBytes = Math.max(0, Number(input.deviceTotalBytes || 0));
    const deviceFreeBytes = Math.max(0, Number(input.deviceFreeBytes || 0));

    let effectiveCapBytes = MAX_QUOTA_BYTES;
    if (deviceFreeBytes > 0) {
      const availableForApp = Math.max(usedBytes, deviceFreeBytes + usedBytes - RESERVE_DEVICE_HEADROOM_BYTES);
      effectiveCapBytes = Math.min(MAX_QUOTA_BYTES, Math.max(256 * MB, availableForApp));
    }

    const rawBd = input.breakdown && typeof input.breakdown === 'object' ? input.breakdown : {};
    const breakdown = {
      projectsBytes: Math.max(0, Number(rawBd.projectsBytes || 0)),
      cache3dBytes: Math.max(0, Number(rawBd.cache3dBytes || 0)),
      aiCacheBytes: Math.max(0, Number(rawBd.aiCacheBytes || 0)),
      mediaBytes: Math.max(0, Number(rawBd.mediaBytes || 0)),
    };

    const pct = effectiveCapBytes > 0
      ? Math.min(100, Math.round((usedBytes / effectiveCapBytes) * 10000) / 100)
      : 0;

    return {
      ok: true,
      maxCapGb: MAX_QUOTA_GB,
      maxCapBytes: MAX_QUOTA_BYTES,
      effectiveCapBytes,
      effectiveCapGb: Math.round((effectiveCapBytes / GB) * 100) / 100,
      deviceTotalBytes,
      deviceFreeBytes,
      usedBytes,
      remainingBytes: Math.max(0, effectiveCapBytes - usedBytes),
      usagePercent: pct,
      usedLabel: formatBytes(usedBytes),
      capLabel: formatBytes(effectiveCapBytes),
      maxLabel: '28.00 GB',
      deviceFreeLabel: deviceFreeBytes > 0 ? formatBytes(deviceFreeBytes) : 'N/D',
      breakdown,
      source: input.source || 'device',
    };
  }

  function estimateLocalStorageBytes() {
    if (typeof localStorage === 'undefined') return 0;
    let total = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        const v = localStorage.getItem(k) || '';
        total += (k.length + v.length) * 2;
      }
    } catch {}
    return total;
  }

  async function getDeviceStorageTelemetry() {
    try {
      if (typeof window !== 'undefined' && window.NexusAndroid && typeof window.NexusAndroid.getStorageQuotaJson === 'function') {
        const parsed = JSON.parse(window.NexusAndroid.getStorageQuotaJson() || '{}');
        if (parsed && parsed.ok !== false) {
          return computeDynamicQuota({
            ...parsed,
            source: 'android-native-statfs',
          });
        }
      }
    } catch {}

    let estQuota = MAX_QUOTA_BYTES;
    let estUsage = estimateLocalStorageBytes();
    try {
      if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        if (typeof est.usage === 'number' && est.usage >= 0) {
          estUsage = Math.max(estUsage, est.usage);
        }
        if (typeof est.quota === 'number' && est.quota > 0) {
          estQuota = Math.min(MAX_QUOTA_BYTES, est.quota);
        }
      }
    } catch {}

    const lsStateRaw = (() => {
      try { return localStorage.getItem('nexus_orion_state_v2') || localStorage.getItem(LOCAL_STATE_STORAGE_KEY) || ''; } catch { return ''; }
    })();
    const projLen = lsStateRaw ? lsStateRaw.length * 2 : 0;
    const emblemLen = (() => {
      try { return (localStorage.getItem(GLOBAL_EMBLEM_STORAGE_KEY) || '').length * 2; } catch { return 0; }
    })();

    return computeDynamicQuota({
      usedBytes: estUsage,
      deviceFreeBytes: estQuota,
      breakdown: {
        projectsBytes: projLen,
        cache3dBytes: Math.max(0, Math.round((estUsage - projLen - emblemLen) * 0.45)),
        aiCacheBytes: Math.max(0, Math.round((estUsage - projLen - emblemLen) * 0.3)),
        mediaBytes: emblemLen + Math.max(0, Math.round((estUsage - projLen - emblemLen) * 0.25)),
      },
      source: 'web-storage-estimate',
    });
  }

  async function clearDeviceStorageBucket(scope = 'all') {
    const clean = String(scope || 'all').trim().toLowerCase();
    try {
      if (typeof window !== 'undefined' && window.NexusAndroid && typeof window.NexusAndroid.clearLocalDeviceCache === 'function') {
        window.NexusAndroid.clearLocalDeviceCache(clean);
      }
    } catch {}
    if (typeof caches !== 'undefined' && (clean === 'all' || clean === 'media')) {
      try {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      } catch {}
    }
    return getDeviceStorageTelemetry();
  }

  function buildJsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Nexus-Local-Fallback': '1',
      },
    });
  }

  function readLocalJson(key, fallback) {
    try {
      if (typeof localStorage === 'undefined') return fallback;
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeLocalJson(key, value) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify(value));
      }
    } catch {}
  }

  function readSavedLocalUsers() {
    const saved = readLocalJson(LOCAL_USERS_STORAGE_KEY, []);
    return Array.isArray(saved) ? saved : [];
  }

  function buildDefaultLocalUser(identifier) {
    const clean = String(identifier || 'usuario@nexus.local').trim();
    const isEmail = clean.includes('@');
    const cleanLower = clean.toLowerCase().replace(/^@/, '');
    const creatorHandles = new Set([
      'fellipealvesdossantosreidelas@gmail.com',
      'kyne_wyizard',
      'cane_wyizard',
      'fllipe',
      'spekt',
      'nero',
      'soul',
      'lipex_ttrem7',
      'lipexniy7',
    ]);
    const isCreatorHint = creatorHandles.has(cleanLower);
    const username = isCreatorHint
      ? 'kyne_wyizard'
      : clean.replace(/^@/, '').split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase() || 'nexus.user';
    return {
      id: `local-${username}`,
      username,
      displayName: isCreatorHint ? 'Lipex_ttrem7' : username,
      preferredCallName: isCreatorHint ? 'Lipex_ttrem7' : '',
      email: isEmail ? clean : (isCreatorHint ? 'fellipealvesdossantosreidelas@gmail.com' : `${username}@nexus.local`),
      role: isCreatorHint ? 'creator' : 'member',
      isCreator: isCreatorHint,
      verified: true,
      accessStatus: 'approved',
      region: 'BR-Sudeste',
      veyra: { balance: isCreatorHint ? 99999 : 500, history: [] },
      preferences: {
        brandEmblemUrl: (() => {
          try { return localStorage.getItem(GLOBAL_EMBLEM_STORAGE_KEY) || ''; } catch { return ''; }
        })(),
      },
      localOfflineAccount: true,
    };
  }

  async function handleOfflineLocalApi(rawPath, options = {}) {
    const url = new URL(rawPath.startsWith('http') ? rawPath : `https://nexus-axiom.local${rawPath.startsWith('/') ? rawPath : `/${rawPath}`}`);
    const pathname = url.pathname;
    const action = url.searchParams.get('action') || '';
    const method = String(options.method || 'GET').toUpperCase();

    let body = {};
    if (options.body && typeof options.body === 'string') {
      try { body = JSON.parse(options.body); } catch {}
    }

    if (pathname === '/api/ping') {
      let info = { ok: true, mode: 'on-device-local', ts: Date.now() };
      try {
        if (typeof window !== 'undefined' && window.NexusAndroid?.getLocalWifiServerInfoJson) {
          const nativeInfo = JSON.parse(window.NexusAndroid.getLocalWifiServerInfoJson() || '{}');
          info = { ...info, ...nativeInfo };
        }
      } catch {}
      return buildJsonResponse(info, 200);
    }

    if (pathname === '/api/auth') {
      if (method === 'GET') {
        const users = readSavedLocalUsers();
        const savedActive = readLocalJson('nexus_authenticated_user_v1', null);
        return buildJsonResponse({
          ok: true,
          authenticated: Boolean(savedActive),
          userAuthenticated: Boolean(savedActive),
          closedBeta: false,
          accessCodeRequired: false,
          localDeviceMode: true,
          oauthProviders: {},
          user: savedActive || users[0] || null,
        }, 200);
      }

      const postAct = String(body.action || action || '').toLowerCase();
      if (postAct === 'logout' || postAct === 'logout_user') {
        try { localStorage.removeItem('nexus_authenticated_user_v1'); } catch {}
        return buildJsonResponse({ ok: true, user: null }, 200);
      }
      if (postAct === 'access_code') {
        return buildJsonResponse({ ok: true, authorized: true }, 200);
      }
      if (postAct === 'complete_onboarding') {
        const users = readSavedLocalUsers();
        let activeUser = readLocalJson('nexus_authenticated_user_v1', null) || users[0] || null;
        if (!activeUser) {
          return buildJsonResponse({ error: 'Faça login primeiro para concluir seu perfil inicial.' }, 401);
        }
        if (!body.skip) {
          if (body.displayName && String(body.displayName).trim()) {
            activeUser.displayName = String(body.displayName).trim().slice(0, 36);
          }
          if (body.bio !== undefined) activeUser.bio = String(body.bio).slice(0, 400);
          if (body.region) activeUser.region = String(body.region).slice(0, 32);
          if (body.avatar !== undefined) activeUser.avatar = body.avatar;
        }
        activeUser.onboardingDone = true;
        activeUser.updatedAt = Date.now();
        if (!activeUser.onboardingVeyraCredited) {
          if (!activeUser.veyra || typeof activeUser.veyra !== 'object') {
            activeUser.veyra = { balance: 500, history: [] };
          }
          activeUser.veyra.balance = Number(activeUser.veyra.balance || 0) + 100;
          activeUser.veyra.history = [
            ...(Array.isArray(activeUser.veyra.history) ? activeUser.veyra.history : []),
            { amount: 100, reason: 'Boas-vindas ao NEXUS AXIOM', at: Date.now() },
          ];
          activeUser.onboardingVeyraCredited = true;
        }
        const nextUsers = users.some((u) => u.id === activeUser.id)
          ? users.map((u) => (u.id === activeUser.id ? activeUser : u))
          : [activeUser, ...users];
        writeLocalJson(LOCAL_USERS_STORAGE_KEY, nextUsers.slice(0, 20));
        writeLocalJson('nexus_authenticated_user_v1', activeUser);
        return buildJsonResponse({
          ok: true,
          localDeviceSession: true,
          isolatedOwnDevice: true,
          token: `local-token-${activeUser.id}`,
          user: activeUser,
        }, 200);
      }

      const idf = String(body.identifier || body.email || body.username || 'nexus.user').trim();
      if (!idf) {
        return buildJsonResponse({ error: 'Informe e-mail ou @username.' }, 400);
      }
      const users = readSavedLocalUsers();
      let found = users.find((u) => u.email?.toLowerCase() === idf.toLowerCase() || u.username?.toLowerCase() === idf.replace(/^@/, '').toLowerCase());
      if (!found) {
        found = buildDefaultLocalUser(idf);
        if (body.displayName) found.displayName = String(body.displayName).slice(0, 36);
        users.unshift(found);
        writeLocalJson(LOCAL_USERS_STORAGE_KEY, users.slice(0, 20));
      }
      writeLocalJson('nexus_authenticated_user_v1', found);
      return buildJsonResponse({
        ok: true,
        localDeviceSession: true,
        isolatedOwnDevice: true,
        token: `local-token-${found.id}`,
        user: found,
      }, 200);
    }

    if (pathname === '/api/accounts') {
      const cur = readLocalJson('nexus_authenticated_user_v1', null) || buildDefaultLocalUser('kyne_wyizard');
      const postAct = String(body.action || action || '').toLowerCase();
      if (method === 'POST') {
        if (postAct === 'save_feature_schedule') {
          if (!cur.isCreator) {
            return buildJsonResponse({ error: 'Acesso negado: apenas o Criador pode configurar cronogramas.' }, 403);
          }
          const items = readLocalJson('nexus_feature_schedule_local_v1', {});
          const incoming = Array.isArray(body.items) ? body.items : (body.updates || (body.id ? [body] : []));
          for (const it of incoming) {
            if (!it?.id) continue;
            if (it.state === 'available' && !it.note) delete items[it.id];
            else items[it.id] = { id: it.id, state: it.state || 'available', releaseAt: it.releaseAt || null, note: String(it.note || ''), updatedAt: Date.now() };
          }
          writeLocalJson('nexus_feature_schedule_local_v1', items);
          return buildJsonResponse({ ok: true, isCreator: true, serverNow: Date.now(), items, updatedAt: Date.now() }, 200);
        }
        if (postAct === 'update_app_photo' && !cur.isCreator) {
          return buildJsonResponse({
            error: 'Acesso negado: apenas a conta exclusiva do Criador pode alterar as imagens e o símbolo oficial do app.',
          }, 403);
        }
        if (postAct === 'update_app_photo' || postAct === 'update_preferences' || postAct === 'update_profile') {
          if (body.displayName) cur.displayName = String(body.displayName).slice(0, 36);
          if (body.bio !== undefined) cur.bio = String(body.bio).slice(0, 400);
          const incomingPrefs = { ...(body.preferences || {}) };
          if (!cur.isCreator) {
            delete incomingPrefs.creatorPhoto;
            delete incomingPrefs.valkyrieConfig;
            delete incomingPrefs.brandEmblemUrl;
            delete incomingPrefs.brandThemePreset;
          }
          cur.preferences = {
            ...(cur.preferences || {}),
            ...incomingPrefs,
          };
          if (body.photoStyleConfig) cur.preferences.photoStyleConfig = body.photoStyleConfig;
            if (cur.isCreator) {
              if (body.valkyrieConfig) cur.preferences.valkyrieConfig = body.valkyrieConfig;
              if (body.creatorPhoto !== undefined) cur.preferences.creatorPhoto = String(body.creatorPhoto || '');
              if (body.brandEmblemUrl !== undefined) cur.preferences.brandEmblemUrl = String(body.brandEmblemUrl || '');
              if (body.brandThemePreset !== undefined) cur.preferences.brandThemePreset = String(body.brandThemePreset || 'original');
              if (body.appDisplayName !== undefined) cur.preferences.appDisplayName = String(body.appDisplayName || 'NEXUS AXIOM').slice(0, 28);
              if (body.chatAssistantName !== undefined) cur.preferences.chatAssistantName = String(body.chatAssistantName || 'ORIO').slice(0, 16);
              if (body.chatAssistantAvatarUrl !== undefined) cur.preferences.chatAssistantAvatarUrl = String(body.chatAssistantAvatarUrl || '');
              if (body.brandEmblemUrl !== undefined || body.brandThemePreset !== undefined || body.appDisplayName !== undefined || body.chatAssistantName !== undefined || body.chatAssistantAvatarUrl !== undefined) {
                const prevBrand = readLocalJson('nexus_brand_emblem_local_meta_v1', {});
                writeLocalJson('nexus_brand_emblem_local_meta_v1', {
                  ...prevBrand,
                  brandEmblemUrl: body.brandEmblemUrl !== undefined ? (cur.preferences.brandEmblemUrl || '') : (prevBrand.brandEmblemUrl || ''),
                  brandThemePreset: body.brandThemePreset !== undefined ? (cur.preferences.brandThemePreset || 'original') : (prevBrand.brandThemePreset || 'original'),
                  appDisplayName: body.appDisplayName !== undefined ? cur.preferences.appDisplayName : (prevBrand.appDisplayName || 'NEXUS AXIOM'),
                  chatAssistantName: body.chatAssistantName !== undefined ? cur.preferences.chatAssistantName : (prevBrand.chatAssistantName || 'ORIO'),
                  chatAssistantAvatarUrl: body.chatAssistantAvatarUrl !== undefined ? cur.preferences.chatAssistantAvatarUrl : (prevBrand.chatAssistantAvatarUrl || ''),
                  updatedAt: Date.now(),
                });
              }
            }
          writeLocalJson('nexus_authenticated_user_v1', cur);
        }
        return buildJsonResponse({ ok: true, user: cur, localDeviceMode: true }, 200);
      }
      if (action === 'check_ota_update') {
        return buildJsonResponse({
          ok: true,
          otaState: { active: false, buildVersion: '1.0.9', apkUrl: '/downloads/nexus-axiom-beta.apk', timestamp: 0 },
        }, 200);
      }
      if (action === 'feature_schedule') {
        const items = readLocalJson('nexus_feature_schedule_local_v1', {});
        return buildJsonResponse({ ok: true, isCreator: Boolean(cur.isCreator), serverNow: Date.now(), items, updatedAt: Date.now() }, 200);
      }
      return buildJsonResponse({ ok: true, user: cur, entries: [cur] }, 200);
    }

    if (pathname === '/api/system') {
      if (action === 'brand_emblem') {
        const cur = readLocalJson('nexus_authenticated_user_v1', null);
        const saved = readLocalJson('nexus_brand_emblem_local_meta_v1', {
          brandEmblemUrl: '',
          brandThemePreset: 'original',
          appDisplayName: 'NEXUS AXIOM',
          chatAssistantName: 'ORIO',
          chatAssistantAvatarUrl: '',
          updatedAt: 0,
        });
        if (method === 'POST') {
          if (!cur?.isCreator) {
            return buildJsonResponse({ error: 'Acesso negado: apenas o Criador verificado pode alterar nome e imagens oficiais do app.' }, 403);
          }
          const payload = {
            ...saved,
            brandEmblemUrl: body.brandEmblemUrl !== undefined ? String(body.brandEmblemUrl || '') : (saved.brandEmblemUrl || ''),
            brandThemePreset: body.brandThemePreset !== undefined ? String(body.brandThemePreset || 'original') : (saved.brandThemePreset || 'original'),
            appDisplayName: body.appDisplayName !== undefined ? (String(body.appDisplayName || '').trim().slice(0, 28) || 'NEXUS AXIOM') : (saved.appDisplayName || 'NEXUS AXIOM'),
            chatAssistantName: body.chatAssistantName !== undefined ? (String(body.chatAssistantName || '').trim().slice(0, 16) || 'ORIO') : (saved.chatAssistantName || 'ORIO'),
            chatAssistantAvatarUrl: body.chatAssistantAvatarUrl !== undefined ? String(body.chatAssistantAvatarUrl || '') : (saved.chatAssistantAvatarUrl || ''),
            updatedAt: Date.now(),
          };
          writeLocalJson('nexus_brand_emblem_local_meta_v1', payload);
          return buildJsonResponse({ ok: true, ...payload }, 200);
        }
        return buildJsonResponse({ ok: true, ...saved }, 200);
      }
      if (action === 'app_rules') {
        const cur = readLocalJson('nexus_authenticated_user_v1', null);
        const RulesCore = (typeof window !== 'undefined' && window.NexusAppRulesCore) || null;
        let stored = readLocalJson('nexus_app_rules_local_v1', null);
        if (!stored && RulesCore) stored = RulesCore.createDefaultStore();
        if (!stored) stored = { version: 1, ageRating: '18+', enforceStrict: true, applyToCreator: true, rules: [], updatedAt: Date.now() };
        if (method === 'POST') {
          if (!cur?.isCreator) {
            return buildJsonResponse({ error: 'Acesso negado: apenas o Criador verificado pode alterar as regras globais do aplicativo.' }, 403);
          }
          const sub = String(body.subAction || body.mode || 'save_rule').toLowerCase();
          if (RulesCore) {
            if (sub === 'save_settings') stored = RulesCore.updateRulesSettings(stored, body);
            else if (sub === 'toggle_rule') stored = RulesCore.toggleRule(stored, body.ruleId, body.enabled).store;
            else if (sub === 'delete_rule') stored = RulesCore.deleteRule(stored, body.ruleId).store;
            else stored = RulesCore.upsertRule(stored, body.rule || body).store;
          }
          writeLocalJson('nexus_app_rules_local_v1', stored);
          return buildJsonResponse({ ok: true, ...stored }, 200);
        }
        return buildJsonResponse({ ok: true, ...stored }, 200);
      }
      if (action === 'storage_quota') {
        const quota = method === 'POST' && body.clearScope
          ? await clearDeviceStorageBucket(body.clearScope)
          : await getDeviceStorageTelemetry();
        return buildJsonResponse(quota, 200);
      }
      if (action === 'state') {
        if (method === 'POST') {
          writeLocalJson(LOCAL_STATE_STORAGE_KEY, { ...body, updatedAt: Date.now() });
          return buildJsonResponse({ ok: true, updatedAt: Date.now(), storageMode: 'android-device-28gb' }, 200);
        }
        const saved = readLocalJson(LOCAL_STATE_STORAGE_KEY, null);
        return buildJsonResponse({ ok: true, hasServerState: Boolean(saved), storageMode: 'android-device-28gb', state: saved }, 200);
      }
      if (action === 'lan_status' || action === 'lan_config') {
        let lan = { ok: true, wifiEnabled: true, requirePairing: true, port: 3000, lanUrls: [] };
        try {
          if (typeof window !== 'undefined' && window.NexusAndroid?.getLocalWifiServerInfoJson) {
            const info = JSON.parse(window.NexusAndroid.getLocalWifiServerInfoJson() || '{}');
            lan = {
              ...lan,
              ...info,
              pairingCode: info.pin || '',
              lanUrls: info.wifiUrl ? [{ url: info.wifiUrl, interface: 'Wi-Fi Celular' }] : [],
            };
          }
        } catch {}
        return buildJsonResponse(lan, 200);
      }
      const quota = await getDeviceStorageTelemetry();
      return buildJsonResponse({
        ok: true,
        version: '1.0.9-ondevice',
        engine: 'NEXUS On-Device Core',
        isolatedOwnDevice: true,
        storage: quota,
        storageMode: 'android-device-28gb',
      }, 200);
    }

    if (pathname === '/api/chat') {
      const localEffortTiers = [
        { id: 'default', label: 'Padrão', shortLabel: 'Padrão', color: '#6ca7ff', desc: 'Equilíbrio padrão para uso geral.' },
        { id: 'low', label: 'Baixo', shortLabel: 'Baixo', color: '#7dc8e8', desc: 'Respostas rápidas com menor raciocínio.' },
        { id: 'medium', label: 'Médio', shortLabel: 'Médio', color: '#2ac8ff', desc: 'Raciocínio moderado para tarefas técnicas.' },
        { id: 'high', label: 'Alto', shortLabel: 'Alto', color: '#f59e0b', desc: 'Raciocínio aprofundado para engenharia e código.' },
        { id: 'extra_high', label: 'Extra alto', shortLabel: 'Extra alto', color: '#ff7a45', desc: 'Raciocínio estendido de alta precisão.' },
        { id: 'max', label: 'Máximo', shortLabel: 'Máximo', color: '#ff5c7c', desc: 'Profundidade máxima suportada pelo modelo.' },
      ];
      const allEfforts = ['default', 'low', 'medium', 'high', 'extra_high', 'max'];
      const localModelMatrix = [
        { id: 'nexus-neural-free', name: 'NEXUS Neural Free (Integrado)', shortName: 'NEXUS Free', provider: 'nexus-neural-sim', desc: 'Motor conversacional próprio do NEXUS', supportedEfforts: allEfforts, defaultEffort: 'default' },
        { id: 'gemini-helium', name: 'Gemini Helium (Fast & Thinking)', shortName: 'Gemini Helium', provider: 'gemini', desc: 'Raciocínio multimodal Google nativo com Thinking', supportedEfforts: allEfforts, defaultEffort: 'medium' },
        { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', shortName: 'Gemini Flash-Lite', provider: 'gemini', desc: 'Respostas naturais ultrarrápidas Google', supportedEfforts: ['default', 'low'], defaultEffort: 'low' },
        { id: 'openrouter/free', name: 'OpenRouter · Auto Free (:free)', shortName: 'Auto Free', provider: 'openrouter', desc: 'Roteador automático de modelos gratuitos', supportedEfforts: allEfforts, defaultEffort: 'default' },
        { id: 'google/gemma-4-31b-it:free', name: 'OpenRouter · Gemma 4 31B (:free)', shortName: 'Gemma 4 31B', provider: 'openrouter', desc: 'Modelo rápido e expressivo em português', supportedEfforts: allEfforts, defaultEffort: 'default' },
        { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'OpenRouter · Nemotron 3 Ultra (:free)', shortName: 'Nemotron 3 Ultra', provider: 'openrouter', desc: 'Arquitetura avançada, escrita e código', supportedEfforts: allEfforts, defaultEffort: 'high' },
        { id: 'anthropic/claude-3.5-sonnet', name: 'OpenRouter · Claude 3.5 Sonnet', shortName: 'Claude 3.5 Sonnet', provider: 'openrouter', desc: 'Engenharia e análise sênior', supportedEfforts: allEfforts, defaultEffort: 'high' },
        { id: 'x-ai/grok-2-1212', name: 'OpenRouter · Grok 2', shortName: 'Grok 2', provider: 'openrouter', desc: 'Diálogo direto e raciocínio rápido', supportedEfforts: allEfforts, defaultEffort: 'default' },
        { id: 'openai/gpt-4o', name: 'OpenRouter · GPT-4o', shortName: 'GPT-4o', provider: 'openrouter', desc: 'Modelo multimodal flagship', supportedEfforts: allEfforts, defaultEffort: 'default' },
        { id: 'infinall::auto', name: 'Infinall · Auto Router', shortName: 'Infinall Auto', provider: 'infinall', desc: 'Roteador automático Infinall', supportedEfforts: allEfforts, defaultEffort: 'default' },
        { id: 'infinall::chatgpt', name: 'Infinall · ChatGPT (Bridge Grátis)', shortName: 'ChatGPT Bridge', provider: 'infinall', desc: 'ChatGPT integrado via Infinall', supportedEfforts: allEfforts, defaultEffort: 'default' },
        { id: 'infinall::fable', name: 'Infinall · Fable Studio (Grátis)', shortName: 'Fable Studio', provider: 'infinall', desc: 'Motor criativo Fable integrado', supportedEfforts: allEfforts, defaultEffort: 'high' },
        { id: 'groq::llama-3.3-70b-versatile', name: 'Groq · Llama 3.3 70B', shortName: 'Llama 3.3 70B', provider: 'groq', desc: 'Velocidade extrema para conversa e código', supportedEfforts: allEfforts, defaultEffort: 'default' },
      ];
      if (method === 'GET') {
        const cur = readLocalJson('nexus_authenticated_user_v1', null);
        if (action === 'vault_status') {
          if (!cur?.isCreator) {
            return buildJsonResponse({ error: 'Acesso negado: o Cofre Secreto de APIs é exclusivo da conta do Criador.' }, 403);
          }
          return buildJsonResponse({
            ok: true,
            localDeviceMode: true,
            providers: [],
            customAis: [],
          }, 200);
        }
        if (action === 'ai_quotas') {
          return buildJsonResponse({
            ok: true,
            isCreator: Boolean(cur?.isCreator),
            localDeviceMode: true,
            quotas: [],
            customAis: [],
          }, 200);
        }
        if (action === 'infinall_status') {
          return buildJsonResponse({
            ok: true,
            isCreator: Boolean(cur?.isCreator),
            configured: false,
            siteUrl: 'https://app.infinall.ai',
            models: [],
            localDeviceMode: true,
          }, 200);
        }
        return buildJsonResponse({
          ok: true,
          configured: true,
          localDeviceEngine: true,
          providers: { active: 'android-local', gemini: true, openai: true, infinall: true, localDevice: true },
          model: 'nexus-neural-free',
          modelMatrix: localModelMatrix,
          effortTiers: localEffortTiers,
        }, 200);
      }
      const cur = readLocalJson('nexus_authenticated_user_v1', null);
      const lastInput = Array.isArray(body.input) && body.input.length ? body.input[body.input.length - 1] : null;
      const inputTxt = lastInput?.content?.filter((p) => p.type === 'input_text').map((p) => p.text).join(' ') || '';
      const prompt = String(body.message || inputTxt || '').trim();
      const RulesCore = (typeof window !== 'undefined' && window.NexusAppRulesCore) || null;
      const storedRules = readLocalJson('nexus_app_rules_local_v1', null);
      if (RulesCore && storedRules && prompt) {
        const chk = RulesCore.checkContentAgainstRules(prompt, ['all', 'chat'], storedRules, { isCreator: Boolean(cur?.isCreator) });
        if (!chk.allowed) {
          return buildJsonResponse({ error: chk.reason, ruleBlocked: true }, 403);
        }
      }
      const orionMod = typeof window !== 'undefined' && window.NexusOrionCore;
      const humanReply = orionMod?.generateSimulationReply
        ? orionMod.generateSimulationReply(prompt, { id: 'coder', name: 'NEXUS', role: 'Assistente Pessoal' })
        : `Entendi sobre "${prompt.slice(0, 120)}". Tô por aqui no aparelho — me conta mais do que você quer fazer ou conecta seu servidor em Configurações para modelos em nuvem.`;
      return buildJsonResponse({
        ok: true,
        provider: 'android-local',
        model: body.model || 'nexus-neural-free',
        reply: humanReply,
      }, 200);
    }

    return buildJsonResponse({ ok: true, localDeviceMode: true, items: [], entries: [] }, 200);
  }

  return {
    MAX_QUOTA_GB,
    MAX_QUOTA_BYTES,
    GLOBAL_EMBLEM_STORAGE_KEY,
    formatBytes,
    computeDynamicQuota,
    getDeviceStorageTelemetry,
    clearDeviceStorageBucket,
    handleOfflineLocalApi,
  };
}));
