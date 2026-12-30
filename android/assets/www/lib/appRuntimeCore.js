(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NexusRuntimeCore = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const BUNDLED_ORIGINS = [
    'https://nexus-nero.local',
    'http://nexus-nero.local',
    'https://nexus-axiom.local',
    'http://nexus-axiom.local',
    'https://appassets.androidplatform.net',
  ];

  // Empty by default so the standalone APK never hardcodes a temporary AI Studio preview URL.
  // Configure a real Vercel/Node backend URL via NEXUS_PUBLIC_SERVER_URL at build time or inside the app.
  const DEFAULT_INDEPENDENT_SERVER_URL = '';
  const OFFICIAL_WEB_ORIGIN = 'https://nexus-nero.com';
  const OFFICIAL_WEB_URL = 'https://nexus-nero.com/niy';
  const LEGACY_PLACEHOLDER_HOSTS = new Set(['nexus-axiom.app', 'www.nexus-axiom.app', 'nexus-nero.app']);
  const LOCAL_VIRTUAL_HOSTS = new Set(['nexus-nero.local', 'nexus-axiom.local', 'appassets.androidplatform.net']);

  const LAYER_TOKENS = Object.freeze({
    base: 1,
    sticky: 200,
    sidebarScrim: 290,
    sidebar: 300,
    dropdown: 400,
    tooltip: 500,
    drawer: 600,
    modal: 700,
    critical: 800,
    toast: 900,
  });

  function isBundledAndroidOrigin(origin, protocol) {
    const cleanOrigin = String(origin || '').trim().toLowerCase().replace(/\/+$/, '');
    const cleanProto = String(protocol || '').trim().toLowerCase();
    if (cleanProto === 'file:') return true;
    return BUNDLED_ORIGINS.includes(cleanOrigin);
  }

  function isEphemeralPreviewHost(hostname) {
    const host = String(hostname || '').trim().toLowerCase();
    if (typeof window !== 'undefined' && window.location && window.location.hostname && window.location.hostname.toLowerCase() === host) {
      return false;
    }
    return /^ais-(?:dev|pre)-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app$/i.test(host) || host === 'ais-dev.run.app';
  }


  function isLocalVirtualHost(hostname) {
    const host = String(hostname || '').trim().toLowerCase();
    return LOCAL_VIRTUAL_HOSTS.has(host);
  }

  function isUnreachablePlaceholderHost(hostname) {
    const host = String(hostname || '').trim().toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return false;
    return LEGACY_PLACEHOLDER_HOSTS.has(host) || isLocalVirtualHost(host) || isEphemeralPreviewHost(host);
  }

  function normalizeServerUrl(rawUrl, fallbackUrl = DEFAULT_INDEPENDENT_SERVER_URL) {
    const rawFallback = String(fallbackUrl || '').trim().replace(/\/+$/, '');
    const fallback = (rawFallback && rawFallback !== rawUrl) ? rawFallback : '';
    if (typeof rawUrl !== 'string') return fallback;
    const trimmed = rawUrl.trim().replace(/\/+$/, '');
    if (!trimmed) return fallback;
    if (!/^https?:\/\//i.test(trimmed)) return fallback;
    try {
      const parsed = new URL(trimmed);
      if (!parsed.hostname || isUnreachablePlaceholderHost(parsed.hostname)) {
        return fallback;
      }
      return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`;
    } catch {
      return fallback;
    }
  }

  function getDefaultServerUrlForContext(locationOrigin, locationProtocol, buildConfiguredServerUrl = '') {
    const safeBuildUrl = normalizeServerUrl(buildConfiguredServerUrl, '');
    if (isBundledAndroidOrigin(locationOrigin, locationProtocol)) {
      return safeBuildUrl || DEFAULT_INDEPENDENT_SERVER_URL;
    }
    const cleanOrigin = String(locationOrigin || '').trim().replace(/\/+$/, '');
    if (/^https?:\/\//i.test(cleanOrigin)) {
      try {
        const parsed = new URL(cleanOrigin);
        if (parsed.hostname && !isUnreachablePlaceholderHost(parsed.hostname)) {
          return `${parsed.protocol}//${parsed.host}`;
        }
      } catch {
        // Fallback below
      }
    }
    return safeBuildUrl || DEFAULT_INDEPENDENT_SERVER_URL;
  }

  function isRelativeBackendPath(rawPath) {
    const str = String(rawPath || '').trim();
    if (!str.startsWith('/')) return false;
    if (str.startsWith('//')) return false;
    return (
      str === '/api' || str.startsWith('/api/') ||
      str === '/auth' || str.startsWith('/auth/') ||
      str === '/downloads' || str.startsWith('/downloads/') ||
      str === '/inspect' || str.startsWith('/inspect?')
    );
  }

  function shouldRewriteFetchUrl(rawUrl, locationOrigin, locationProtocol, serverBaseUrl = '') {
    const bundled = isBundledAndroidOrigin(locationOrigin, locationProtocol);
    const cleanOrigin = String(locationOrigin || '').trim().replace(/\/+$/, '');
    const normalizedBase = serverBaseUrl ? normalizeServerUrl(serverBaseUrl, '') : '';
    const hasCustomRemoteServer = Boolean(
      normalizedBase &&
      cleanOrigin &&
      normalizedBase.toLowerCase() !== cleanOrigin.toLowerCase()
    );
    if (!bundled && !hasCustomRemoteServer) return false;
    const str = String(rawUrl || '').trim();
    if (isRelativeBackendPath(str)) return true;
    if (cleanOrigin && str.startsWith(cleanOrigin + '/')) {
      const rel = str.slice(cleanOrigin.length);
      return isRelativeBackendPath(rel);
    }
    return false;
  }

  function resolveApiUrl(rawUrl, serverBaseUrl, locationOrigin, locationProtocol) {
    const str = String(rawUrl || '').trim();
    if (!shouldRewriteFetchUrl(str, locationOrigin, locationProtocol, serverBaseUrl)) {
      return str;
    }
    const cleanOrigin = String(locationOrigin || '').trim().replace(/\/+$/, '');
    const relPath = cleanOrigin && str.startsWith(cleanOrigin + '/')
      ? str.slice(cleanOrigin.length)
      : str;
    const base = normalizeServerUrl(serverBaseUrl, getDefaultServerUrlForContext(locationOrigin, locationProtocol));
    if (!base) return str;
    return `${base}${relPath}`;
  }

  function resolveAndroidBackAction(snapshot = {}) {
    if (snapshot.hasCustomFullscreen) return 'close_custom_view';
    if (snapshot.criticalModalOpen) return 'close_critical_modal';
    if (snapshot.openModalId) return 'close_modal';
    if (snapshot.openPopoverId) return 'close_popover';
    if (snapshot.globeImmersive) return 'exit_globe_immersive';
    if (snapshot.sidebarOpen) return 'close_sidebar';
    if (snapshot.moreDrawerOpen) return 'close_more_drawer';
    const historyLen = Array.isArray(snapshot.viewHistory) ? snapshot.viewHistory.length : Number(snapshot.viewHistoryLength || 0);
    if (historyLen > 0 || (snapshot.activeView && snapshot.activeView !== 'central')) {
      return 'navigate_back';
    }
    return 'confirm_exit';
  }

  function deriveConnectionBannerState(input = {}) {
    const online = input.navigatorOnline !== false;
    const healthOk = Boolean(input.healthOk);
    const lastError = String(input.lastError || '').trim();
    const serverUrl = normalizeServerUrl(input.serverUrl || '', '');
    const isRemoteCloudUrl = Boolean(serverUrl && !/127\.0\.0\.1|localhost/i.test(serverUrl));
    const hasNativeLocalServer = Boolean(input.nativeLocalServerActive)
      || (typeof window !== 'undefined' && Boolean(window.NexusAndroid && typeof window.NexusAndroid.getLocalLoopbackUrl === 'function'));

    if (input.bundledAndroid && healthOk && isRemoteCloudUrl) {
      return {
        visible: false,
        severity: 'online',
        title: 'Nuvem NEXUS Conectada no Wi-Fi',
        detail: '',
        serverUrl,
      };
    }
    if (!online) {
      return {
        visible: true,
        severity: 'offline',
        title: 'Modo Local 28 GB no Aparelho Ativo',
        detail: 'Sem internet no momento. Seus projetos, Blender Bridge e chat local seguem ativos no aparelho.',
        serverUrl: serverUrl || 'http://127.0.0.1:3000',
      };
    }
    if (input.bundledAndroid && !isRemoteCloudUrl) {
      return {
        visible: false,
        severity: 'online',
        title: 'Servidor Pessoal Wi-Fi (28 GB) Ativo',
        detail: hasNativeLocalServer ? 'Conecte um servidor em nuvem em Configurações para usar modelos cloud.' : '',
        serverUrl: serverUrl || 'http://127.0.0.1:3000',
      };
    }
    if (input.checkedOnce && !healthOk && input.bundledAndroid && isRemoteCloudUrl) {
      return {
        visible: true,
        severity: 'degraded',
        title: 'Usando Servidor Pessoal do Aparelho (28 GB)',
        detail: lastError || `Servidor remoto (${serverUrl}) não respondeu agora; seu servidor local no Wi-Fi segue ativo.`,
        serverUrl,
      };
    }
    return {
      visible: false,
      severity: 'online',
      title: 'Conectado',
      detail: '',
      serverUrl,
    };
  }

  function isPrivateLanHostClient(hostname) {
    const clean = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
    const parts = clean.split('.');
    if (parts.length !== 4) return false;
    const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : -1));
    if (nums.some((n) => n < 0 || n > 255)) return false;
    const [a, b] = nums;
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }

  function isInstalledAppMode(ctx = {}) {
    if (ctx.isBundledAndroid || ctx.isNativeAndroid) return true;
    if (ctx.inIframe) return false;
    let host = String(ctx.hostname || '').trim().toLowerCase();
    if (!host && ctx.locationOrigin) {
      try {
        host = new URL(ctx.locationOrigin).hostname.toLowerCase();
      } catch {}
    }
    if (host && isEphemeralPreviewHost(host)) return false;
    if (ctx.isStandalone) return true;
    if (host && isPrivateLanHostClient(host)) return true;
    return false;
  }

  function normalizeMediafireUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    if (!/^https:\/\//i.test(trimmed)) return '';
    try {
      const parsed = new URL(trimmed);
      const host = String(parsed.hostname || '').toLowerCase();
      if (!host || isUnreachablePlaceholderHost(host)) return '';
      if (parsed.protocol !== 'https:') return '';
      if (/^ais-(?:dev|pre)-/i.test(host) || /(?:^|\.)run\.app$/i.test(host)) return '';
      if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1' || isPrivateLanHostClient(host)) return '';
      return parsed.toString();
    } catch {
      return '';
    }
  }

  function getOfficialShareUrl(configuredServerUrl = '', locationOrigin = '', locationHref = '') {
    const cleanConfigured = normalizeServerUrl(configuredServerUrl, '');
    if (cleanConfigured) {
      try {
        const host = new URL(cleanConfigured).hostname.toLowerCase();
        if (!isPrivateLanHostClient(host) && host !== 'localhost' && host !== '127.0.0.1') {
          if (host === 'nexus-nero.com' || host === 'www.nexus-nero.com') {
            return OFFICIAL_WEB_URL;
          }
          return cleanConfigured;
        }
      } catch {}
    }

    const cleanOrigin = String(locationOrigin || '').trim().replace(/\/+$/, '');
    if (/^https?:\/\//i.test(cleanOrigin)) {
      try {
        const parsed = new URL(cleanOrigin);
        const host = parsed.hostname.toLowerCase();
        if (host === 'nexus-nero.com' || host === 'www.nexus-nero.com') {
          return OFFICIAL_WEB_URL;
        }
        if (isEphemeralPreviewHost(host) || isLocalVirtualHost(host) || LEGACY_PLACEHOLDER_HOSTS.has(host)) {
          return OFFICIAL_WEB_URL;
        }
        if (!isPrivateLanHostClient(host) && host !== 'localhost' && host !== '127.0.0.1') {
          return `${parsed.protocol}//${parsed.host}/niy`;
        }
      } catch {}
    }

    if (typeof locationHref === 'string' && /^https?:\/\//i.test(locationHref)) {
      try {
        const parsedHref = new URL(locationHref);
        if (isEphemeralPreviewHost(parsedHref.hostname) || isLocalVirtualHost(parsedHref.hostname)) {
          return OFFICIAL_WEB_URL;
        }
      } catch {}
    }

    return OFFICIAL_WEB_URL;
  }

  return {
    BUNDLED_ORIGINS,
    DEFAULT_INDEPENDENT_SERVER_URL,
    OFFICIAL_WEB_ORIGIN,
    OFFICIAL_WEB_URL,
    LAYER_TOKENS,
    isBundledAndroidOrigin,
    isEphemeralPreviewHost,
    isLocalVirtualHost,
    isUnreachablePlaceholderHost,
    isInstalledAppMode,
    normalizeMediafireUrl,
    getDefaultServerUrlForContext,
    getOfficialShareUrl,
    normalizeServerUrl,
    isRelativeBackendPath,
    shouldRewriteFetchUrl,
    resolveApiUrl,
    resolveAndroidBackAction,
    deriveConnectionBannerState,
  };
}));
