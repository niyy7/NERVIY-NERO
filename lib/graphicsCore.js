(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.NexusGraphicsCore = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const MAX_FPS = 277;
  const MIN_FPS = 24;
  const FPS_OPTIONS = [30, 60, 90, 120, 144, 165, 240, 277];

  const FORZA_PRESETS = {
    auto: {
      id: 'auto',
      label: 'Auto (Adaptativo)',
      desc: 'Calibra GPU, DPR e blur automaticamente conforme dispositivo (otimizado para Galaxy M55 5G 120Hz e PC).',
      dprCap: 1.75,
      textureSize: 2048,
      particleScale: 0.9,
      shadowsGlow: 'high',
      antialias: true,
      atmosphere: true,
      backdropBlur: 'medium',
      telemetryThrottleMs: 1400,
    },
    'muito-baixo': {
      id: 'muito-baixo',
      label: 'Muito Baixo',
      desc: 'Máxima leveza para bateria e zero engasgos, preservando geometria e cores principais.',
      dprCap: 1.0,
      textureSize: 512,
      particleScale: 0.3,
      shadowsGlow: 'off',
      antialias: false,
      atmosphere: false,
      backdropBlur: 'off',
      telemetryThrottleMs: 3000,
    },
    baixo: {
      id: 'baixo',
      label: 'Baixo',
      desc: 'Foco em fluidez constante mantendo camada atmosférica leve e brilho essencial.',
      dprCap: 1.15,
      textureSize: 1024,
      particleScale: 0.5,
      shadowsGlow: 'low',
      antialias: false,
      atmosphere: true,
      backdropBlur: 'low',
      telemetryThrottleMs: 2400,
    },
    medio: {
      id: 'medio',
      label: 'Médio',
      desc: 'Equilíbrio estilo Forza Performance para telas 90–120Hz sem sobrecarga de shader.',
      dprCap: 1.35,
      textureSize: 1024,
      particleScale: 0.72,
      shadowsGlow: 'medium',
      antialias: true,
      atmosphere: true,
      backdropBlur: 'low',
      telemetryThrottleMs: 1800,
    },
    alto: {
      id: 'alto',
      label: 'Alto',
      desc: 'Alta definição em texturas 2K, partículas suaves e iluminação volumétrica nítida.',
      dprCap: 1.65,
      textureSize: 2048,
      particleScale: 0.9,
      shadowsGlow: 'high',
      antialias: true,
      atmosphere: true,
      backdropBlur: 'medium',
      telemetryThrottleMs: 1200,
    },
    ultra: {
      id: 'ultra',
      label: 'Ultra',
      desc: 'Visual completo estilo Forza Quality com PBR nítido, reflexos e partículas ricas.',
      dprCap: 2.0,
      textureSize: 4096,
      particleScale: 1.0,
      shadowsGlow: 'ultra',
      antialias: true,
      atmosphere: true,
      backdropBlur: 'high',
      telemetryThrottleMs: 1000,
    },
    extremo: {
      id: 'extremo',
      label: 'Extremo Máximo (8K)',
      desc: 'Fidelidade 8K máxima para projetos e ativos 3D em segundo plano (limite máximo de arquivo/app até 28 GB), DPR máximo, partículas e glows ultra.',
      dprCap: 2.75,
      textureSize: 8192,
      particleScale: 1.4,
      shadowsGlow: 'ultra',
      antialias: true,
      atmosphere: true,
      backdropBlur: 'high',
      telemetryThrottleMs: 900,
    },
  };

  const HD_CACHE_BUDGET_GB = 28;
  const HD_CACHE_BUDGET_BYTES = HD_CACHE_BUDGET_GB * 1024 * 1024 * 1024;
  const ALLOWED_TEXTURE_SIZES = [512, 1024, 2048, 4096, 8192];

  const DEFAULT_GRAPHICS_CONFIG = {
    preset: 'extremo',
    maxFps: 165,
    dprCap: 2.75,
    textureSize: 8192,
    particleScale: 1.4,
    shadowsGlow: 'ultra',
    antialias: true,
    atmosphere: true,
    backdropBlur: 'high',
    m55Boost: true,
    customMode: false,
  };

  const BORDER_STYLES = [
    'solid',
    'double',
    'dashed',
    'gradient-neon',
    'holographic',
    'cyber-pulse',
    'fire',
  ];

  const EXPORT_FORMATS = ['image/webp', 'image/jpeg', 'image/png'];
  const ASPECT_SHAPES = ['square', '16:9', '3:4', 'circle'];
  const OBJECT_FITS = ['cover', 'contain', 'fill'];

  const DEFAULT_PHOTO_STYLE = {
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
  };

  function clamp(num, min, max, fallback) {
    const n = Number(num);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function clampFps(fps) {
    const val = Math.round(clamp(fps, MIN_FPS, MAX_FPS, DEFAULT_GRAPHICS_CONFIG.maxFps));
    return val;
  }

  function sanitizeHexColor(raw, fallback = '#2ac8ff') {
    const s = String(raw || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
  }

  function normalizeGraphicsConfig(input = {}, legacyQuality = '') {
    let presetId = String(input?.preset || '').toLowerCase();
    if (!FORZA_PRESETS[presetId]) {
      const legacyMap = {
        AUTO: 'auto',
        LOW: 'baixo',
        MEDIUM: 'medio',
        HIGH: 'alto',
        ULTRA: 'ultra',
        EXTREMO: 'extremo',
      };
      presetId = legacyMap[String(legacyQuality || '').toUpperCase()] || 'extremo';
    }
    const base = FORZA_PRESETS[presetId] || FORZA_PRESETS.extremo;
    const customMode = Boolean(input?.customMode);
    const maxFps = clampFps(input?.maxFps ?? DEFAULT_GRAPHICS_CONFIG.maxFps);
    const m55Boost = input?.m55Boost !== undefined ? Boolean(input.m55Boost) : true;

    const rawTex = Number(input?.textureSize);
    const textureSize = customMode && ALLOWED_TEXTURE_SIZES.includes(rawTex) ? rawTex : base.textureSize;
    const dprCap = customMode ? clamp(input?.dprCap, 0.75, 3, base.dprCap) : base.dprCap;
    const particleScale = customMode ? clamp(input?.particleScale, 0.2, 1.5, base.particleScale) : base.particleScale;
    const shadowsGlow = customMode && ['off', 'low', 'medium', 'high', 'ultra'].includes(input?.shadowsGlow)
      ? input.shadowsGlow
      : base.shadowsGlow;
    const antialias = customMode && input?.antialias !== undefined ? Boolean(input.antialias) : base.antialias;
    const atmosphere = customMode && input?.atmosphere !== undefined ? Boolean(input.atmosphere) : base.atmosphere;
    const backdropBlur = customMode && ['off', 'low', 'medium', 'high'].includes(input?.backdropBlur)
      ? input.backdropBlur
      : base.backdropBlur;

    return {
      preset: presetId,
      maxFps,
      dprCap: Number(dprCap.toFixed(2)),
      textureSize,
      particleScale: Number(particleScale.toFixed(2)),
      shadowsGlow,
      antialias,
      atmosphere,
      backdropBlur,
      m55Boost,
      customMode,
    };
  }

  function clampTextureToGpuCap(targetSize, maxGpuTexSize) {
    const cap = Number(maxGpuTexSize);
    if (!Number.isFinite(cap) || cap <= 0) return targetSize;
    const fitting = ALLOWED_TEXTURE_SIZES.filter((sz) => sz <= targetSize && sz <= cap);
    return fitting.length ? fitting[fitting.length - 1] : Math.min(512, Math.max(256, cap));
  }

  function resolveEffectiveGraphics(config = {}, envHint = {}) {
    const cfg = normalizeGraphicsConfig(config);
    const isMobile = Boolean(envHint.isMobile || (Number(envHint.viewportWidth || 1280) <= 900));
    const dpr = clamp(envHint.devicePixelRatio ?? 1, 1, 4, 1);
    const isSoftwareGl = Boolean(envHint.isSoftwareGl);

    let effectiveDpr = Math.min(dpr, cfg.dprCap);
    let effectiveTexture = cfg.textureSize;
    let effectiveBlur = cfg.backdropBlur;
    let effectiveParticleScale = cfg.particleScale;
    let effectiveAntialias = cfg.antialias;
    let effectiveTelemetryMs = (FORZA_PRESETS[cfg.preset] || FORZA_PRESETS.extremo).telemetryThrottleMs;

    if (isSoftwareGl) {
      effectiveDpr = Math.min(effectiveDpr, 1.0);
      effectiveTexture = Math.min(effectiveTexture, 1024);
      effectiveParticleScale = Math.min(effectiveParticleScale, 0.5);
      effectiveBlur = 'off';
    } else if (cfg.m55Boost && isMobile) {
      // Galaxy M55 5G / Mobile 120Hz+ boost: preserves Extremo 8K quality while keeping frame pacing silky.
      effectiveDpr = Math.min(dpr, Math.max(cfg.dprCap, 1.85));
      effectiveTexture = cfg.textureSize;
      effectiveBlur = cfg.backdropBlur;
      effectiveParticleScale = cfg.particleScale;
      effectiveAntialias = cfg.antialias;
      effectiveTelemetryMs = Math.max(effectiveTelemetryMs, 1100);
    }

    if (envHint.maxTextureSize) {
      effectiveTexture = clampTextureToGpuCap(effectiveTexture, envHint.maxTextureSize);
    }

    return {
      ...cfg,
      effectiveDpr: Number(effectiveDpr.toFixed(2)),
      effectiveTexture,
      effectiveBlur,
      effectiveParticleScale: Number(effectiveParticleScale.toFixed(2)),
      effectiveAntialias,
      effectiveTelemetryMs,
      frameIntervalMs: Math.max(1000 / MAX_FPS, 1000 / cfg.maxFps),
      hdCacheBudgetGb: HD_CACHE_BUDGET_GB,
      hdCacheBudgetBytes: HD_CACHE_BUDGET_BYTES,
      preferBackgroundHdCache: !isSoftwareGl && effectiveTexture >= 2048,
    };
  }

  function normalizePhotoStyle(raw = {}) {
    const p = raw && typeof raw === 'object' ? raw : {};
    return {
      exportFormat: EXPORT_FORMATS.includes(p.exportFormat) ? p.exportFormat : DEFAULT_PHOTO_STYLE.exportFormat,
      exportQuality: Math.round(clamp(p.exportQuality, 40, 100, DEFAULT_PHOTO_STYLE.exportQuality)),
      aspectShape: ASPECT_SHAPES.includes(p.aspectShape) ? p.aspectShape : DEFAULT_PHOTO_STYLE.aspectShape,
      objectFit: OBJECT_FITS.includes(p.objectFit) ? p.objectFit : DEFAULT_PHOTO_STYLE.objectFit,
      zoom: Math.round(clamp(p.zoom, 60, 260, DEFAULT_PHOTO_STYLE.zoom)),
      panX: Math.round(clamp(p.panX, 0, 100, DEFAULT_PHOTO_STYLE.panX)),
      panY: Math.round(clamp(p.panY, 0, 100, DEFAULT_PHOTO_STYLE.panY)),
      rotation: Math.round(clamp(p.rotation, -180, 180, DEFAULT_PHOTO_STYLE.rotation)),
      brightness: Math.round(clamp(p.brightness, 60, 160, DEFAULT_PHOTO_STYLE.brightness)),
      contrast: Math.round(clamp(p.contrast, 60, 180, DEFAULT_PHOTO_STYLE.contrast)),
      saturate: Math.round(clamp(p.saturate, 40, 200, DEFAULT_PHOTO_STYLE.saturate)),
      blur: Number(clamp(p.blur, 0, 8, DEFAULT_PHOTO_STYLE.blur).toFixed(1)),
      borderWidth: Math.round(clamp(p.borderWidth, 0, 8, DEFAULT_PHOTO_STYLE.borderWidth)),
      borderRadius: Math.round(clamp(p.borderRadius, 0, 50, DEFAULT_PHOTO_STYLE.borderRadius)),
      borderStyle: BORDER_STYLES.includes(p.borderStyle) ? p.borderStyle : DEFAULT_PHOTO_STYLE.borderStyle,
      borderColor: sanitizeHexColor(p.borderColor, DEFAULT_PHOTO_STYLE.borderColor),
      glowIntensity: Math.round(clamp(p.glowIntensity, 0, 100, DEFAULT_PHOTO_STYLE.glowIntensity)),
      shadowDepth: Math.round(clamp(p.shadowDepth, 0, 100, DEFAULT_PHOTO_STYLE.shadowDepth)),
    };
  }

  function buildPhotoFilterCss(raw = {}) {
    const s = normalizePhotoStyle(raw);
    const parts = [
      `brightness(${(s.brightness / 100).toFixed(2)})`,
      `contrast(${(s.contrast / 100).toFixed(2)})`,
      `saturate(${(s.saturate / 100).toFixed(2)})`,
    ];
    if (s.blur > 0) parts.push(`blur(${s.blur}px)`);
    return parts.join(' ');
  }

  function buildPhotoContainerStyle(raw = {}) {
    const s = normalizePhotoStyle(raw);
    const radius = s.aspectShape === 'circle' ? '50%' : `${s.borderRadius}px`;
    const glowPx = Math.round((s.glowIntensity / 100) * 28);
    const shadowPx = Math.round((s.shadowDepth / 100) * 32);
    const color = s.borderColor;
    const isAnimatedBorder = ['gradient-neon', 'holographic', 'cyber-pulse', 'fire'].includes(s.borderStyle);
    const cssBorderStyle = s.borderStyle === 'double'
      ? 'double'
      : (s.borderStyle === 'dashed' ? 'dashed' : 'solid');

    let borderCss = s.borderWidth > 0 ? `${s.borderWidth}px ${cssBorderStyle} ${color}` : '0px solid transparent';
    if (s.borderWidth > 0 && s.borderStyle === 'fire') {
      borderCss = `${s.borderWidth}px solid #ff6a2b`;
    } else if (s.borderWidth > 0 && s.borderStyle === 'holographic') {
      borderCss = `${s.borderWidth}px solid #a855f7`;
    }

    const boxShadowParts = [];
    if (shadowPx > 0) boxShadowParts.push(`0 ${Math.round(shadowPx * 0.45)}px ${shadowPx}px rgba(0, 0, 0, 0.72)`);
    if (glowPx > 0) {
      const glowColor = s.borderStyle === 'fire'
        ? 'rgba(255, 106, 43, 0.55)'
        : (s.borderStyle === 'holographic' ? 'rgba(168, 85, 247, 0.55)' : `${color}88`);
      boxShadowParts.push(`0 0 ${glowPx}px ${glowColor}`);
    }

    return {
      borderRadius: radius,
      border: borderCss,
      boxShadow: boxShadowParts.join(', ') || 'none',
      borderClass: `photo-border-${s.borderStyle}`,
      isAnimatedBorder,
      aspectRatio: s.aspectShape === '16:9' ? '16 / 9' : (s.aspectShape === '3:4' ? '3 / 4' : '1 / 1'),
      imageTransform: `scale(${(s.zoom / 100).toFixed(2)}) rotate(${s.rotation}deg)`,
      objectPosition: `${s.panX}% ${s.panY}%`,
      objectFit: s.objectFit,
      filter: buildPhotoFilterCss(s),
    };
  }

  return {
    MAX_FPS,
    MIN_FPS,
    FPS_OPTIONS,
    FORZA_PRESETS,
    DEFAULT_GRAPHICS_CONFIG,
    BORDER_STYLES,
    EXPORT_FORMATS,
    ASPECT_SHAPES,
    OBJECT_FITS,
    DEFAULT_PHOTO_STYLE,
    clampFps,
    normalizeGraphicsConfig,
    resolveEffectiveGraphics,
    normalizePhotoStyle,
    buildPhotoFilterCss,
    buildPhotoContainerStyle,
  };
}));
