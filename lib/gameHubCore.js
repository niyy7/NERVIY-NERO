(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.NexusGameHubCore = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const RENDERER_PROFILES = {
    ECO: {
      id: 'ECO',
      label: 'ECO',
      title: 'Modo Eco (Economia)',
      targetFps: 30,
      dprCap: 1.0,
      graphicsPreset: 'baixo',
      throttleMs: 2400,
      desc: 'Limita o renderizador NEXUS a 30 FPS e DPR 1.0x para reduzir aquecimento e consumo.',
    },
    BALANCEADO: {
      id: 'BALANCEADO',
      label: 'BALANCEADO',
      title: 'Modo Balanceado',
      targetFps: 60,
      dprCap: 1.35,
      graphicsPreset: 'medio',
      throttleMs: 1600,
      desc: 'Alvo estável de 60 FPS no renderizador NEXUS equilibrando nitidez e estabilidade térmica.',
    },
    DESEMPENHO: {
      id: 'DESEMPENHO',
      label: 'DESEMPENHO',
      title: 'Modo Desempenho',
      targetFps: 120,
      dprCap: 2.0,
      graphicsPreset: 'alto',
      throttleMs: 900,
      desc: 'Prioriza fluidez até a taxa da tela no renderizador NEXUS com DPR até 2.0x.',
    },
  };

  function normalizeGameProfile(profileId) {
    const key = String(profileId || '').trim().toUpperCase();
    return RENDERER_PROFILES[key] || RENDERER_PROFILES.BALANCEADO;
  }

  function estimateHzFromSamples(intervalsMs) {
    if (!Array.isArray(intervalsMs) || intervalsMs.length < 4) {
      return {
        hz: null,
        source: 'UNMEASURED',
        avgMs: null,
      };
    }
    const valid = intervalsMs
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n >= 2 && n <= 100);
    if (valid.length < 4) {
      return { hz: null, source: 'UNMEASURED', avgMs: null };
    }
    const sorted = [...valid].sort((a, b) => a - b);
    const trimmed = sorted.slice(1, sorted.length - 1);
    const avgMs = trimmed.reduce((acc, v) => acc + v, 0) / trimmed.length;
    const rawHz = 1000 / avgMs;
    const tiers = [60, 75, 90, 120, 144, 165, 240];
    let nearest = tiers[0];
    let bestDiff = Math.abs(rawHz - nearest);
    for (const tier of tiers) {
      const diff = Math.abs(rawHz - tier);
      if (diff < bestDiff) {
        bestDiff = diff;
        nearest = tier;
      }
    }
    return {
      hz: bestDiff <= nearest * 0.14 ? nearest : Math.round(rawHz),
      rawHz: Math.round(rawHz),
      avgMs: Number(avgMs.toFixed(2)),
      source: 'MEASURED_RAF',
    };
  }

  function buildGameHubDiagnostics(input = {}) {
    const androidNative = Boolean(input.androidNative);
    const screenHz = Number.isFinite(Number(input.screenHz)) && Number(input.screenHz) > 0
      ? Math.round(Number(input.screenHz))
      : null;
    const measuredNexusFps = Number.isFinite(Number(input.measuredNexusFps)) && Number(input.measuredNexusFps) >= 0
      ? Math.round(Number(input.measuredNexusFps))
      : null;
    const batteryPct = Number.isFinite(Number(input.batteryPct)) && Number(input.batteryPct) >= 0
      ? Math.min(100, Math.round(Number(input.batteryPct)))
      : null;
    const batteryCharging = typeof input.batteryCharging === 'boolean' ? input.batteryCharging : null;
    const thermalSupported = Boolean(input.thermalSupported);
    const thermalLabel = thermalSupported
      ? String(input.thermalLabel || 'NONE')
      : 'NOT_SUPPORTED';
    const dndGranted = androidNative && Boolean(input.dndGranted);
    const profile = normalizeGameProfile(input.activeProfile);
    const touchGuardEnabled = Boolean(input.touchGuardEnabled);

    const capabilities = [
      {
        id: 'nexus_renderer_profiles',
        label: 'Perfis do Renderizador NEXUS (Eco / Balanceado / Desempenho)',
        status: 'ONLINE',
        detail: `Ativo em ${profile.id} (alvo ${profile.targetFps} FPS · DPR máx. ${profile.dprCap}x no globo e visualizadores 3D NEXUS).`,
      },
      {
        id: 'nexus_fps_meter',
        label: 'Medidor Real de FPS do NEXUS (requestAnimationFrame)',
        status: 'ONLINE',
        detail: measuredNexusFps !== null
          ? `Medição ativa no navegador: ${measuredNexusFps} FPS (tela: ${screenHz ? `${screenHz} Hz` : 'calculando'}).`
          : 'Aguardando amostragem real de quadros via requestAnimationFrame.',
      },
      {
        id: 'touch_edge_guard',
        label: 'Trava de Toque Acidental / Bordas no NEXUS',
        status: 'ONLINE',
        detail: touchGuardEnabled
          ? 'Ativa no contêiner NEXUS (overscroll bloqueado e keep-screen-on quando nativo).'
          : 'Disponível para ativar no contêiner NEXUS.',
      },
      {
        id: 'dnd_mode',
        label: 'Modo Não Perturbe (Sistema)',
        status: androidNative ? (dndGranted ? 'ONLINE' : 'PERMISSION_REQUIRED') : 'NOT_SUPPORTED',
        detail: androidNative
          ? (dndGranted
              ? 'Permissão Android concedida (NotificationManager).'
              : 'Requer permissão explícita nas configurações do Android (ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).')
          : 'NOT_SUPPORTED neste navegador web. Disponível somente no APK Android nativo.',
      },
      {
        id: 'app_launcher',
        label: 'Inicializador de Apps / Jogos Instalados',
        status: androidNative ? 'ONLINE' : 'NOT_SUPPORTED',
        detail: androidNative
          ? 'Ponte Android ativa via Intent LAUNCHER (launchAppPackage).'
          : 'NOT_SUPPORTED em sandbox web por isolamento do navegador.',
      },
      {
        id: 'thermal_sensor',
        label: 'Sensor Térmico do Aparelho',
        status: thermalSupported ? 'ONLINE' : 'NOT_SUPPORTED',
        detail: thermalSupported
          ? `Leitura nativa PowerManager: ${thermalLabel}.`
          : 'NOT_SUPPORTED na Web API padrão (exposto apenas via APK Android 10+).',
      },
      {
        id: 'external_game_fps',
        label: 'FPS em Tempo Real de Jogos Externos (Overlay Global)',
        status: 'NOT_SUPPORTED',
        detail: 'NOT_SUPPORTED: navegadores e WebViews não têm permissão de sistema para ler framebuffers ou SurfaceFlinger de outros aplicativos.',
      },
      {
        id: 'vrs',
        label: 'VRS (Variable Rate Shading)',
        status: 'NOT_SUPPORTED',
        detail: 'NOT_SUPPORTED: recurso exclusivo de driver Vulkan/DirectX 12 nativo sem exposição em WebGL2/navegador.',
      },
      {
        id: 'super_resolution',
        label: 'Super-Resolution de Driver (DLSS / FSR / Snapdragon GSR)',
        status: 'NOT_SUPPORTED',
        detail: 'NOT_SUPPORTED: upscaling proprietário de GPU externa não está disponível para apps web/WebView.',
      },
    ];

    return {
      androidNative,
      screenHz,
      screenHzSource: androidNative ? 'ANDROID_DISPLAY_API' : (screenHz ? 'MEASURED_RAF' : 'UNAVAILABLE'),
      measuredNexusFps,
      batteryPct,
      batteryCharging,
      thermalSupported,
      thermalLabel,
      dndGranted,
      touchGuardEnabled,
      activeProfile: profile,
      capabilities,
    };
  }

  function summarizeRouterCosts(catalog = [], tasks = []) {
    const rows = Array.isArray(catalog) ? catalog : [];
    const freeRoutes = rows.filter((r) => r.tier === 'FREE');
    const configuredFreeRoutes = freeRoutes.filter((r) => r.configured);
    const paidRoutes = rows.filter((r) => r.tier === 'PAID');
    const configuredPaidRoutes = paidRoutes.filter((r) => r.configured);

    const safeTasks = Array.isArray(tasks) ? tasks : [];
    const totalTokensUsed = safeTasks.reduce((sum, t) => sum + Math.max(0, Number(t?.tokensUsed || 0)), 0);
    const totalTokenBudget = safeTasks.reduce((sum, t) => sum + Math.max(0, Number(t?.tokenBudget || 0)), 0);
    const monthlyFreeTokens = freeRoutes.reduce((sum, r) => sum + Math.max(0, Number(r?.usageTokensMonth || 0)), 0);

    return {
      policyMode: 'FREE_FIRST_EXPLICIT_402',
      silentPaidBillingBlocked: true,
      freeRoutesTotal: freeRoutes.length,
      freeRoutesReady: configuredFreeRoutes.length,
      paidRoutesReady: configuredPaidRoutes.length,
      totalTokensUsed,
      totalTokenBudget,
      monthlyFreeTokens,
      catalog: rows,
    };
  }

  return {
    RENDERER_PROFILES,
    normalizeGameProfile,
    estimateHzFromSamples,
    buildGameHubDiagnostics,
    summarizeRouterCosts,
  };
}));
