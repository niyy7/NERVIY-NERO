const VERIFIED_FREE_DEFAULTS = [
  'nvidia/nemotron-3.5-lightning:free',
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'z-ai/glm-5.3:free',
  'openrouter/free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
];

const CACHE_TTL_MS = 5 * 60 * 1000;
let cacheState = {
  models: [...VERIFIED_FREE_DEFAULTS],
  fetchedAt: 0,
};

async function getLiveFreeModels({ forceRefresh = false, timeoutMs = 3500 } = {}) {
  const now = Date.now();
  if (!forceRefresh && cacheState.fetchedAt && (now - cacheState.fetchedAt) < CACHE_TTL_MS) {
    return cacheState.models;
  }

  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return cacheState.models;
    const payload = await res.json().catch(() => null);
    const list = Array.isArray(payload?.data) ? payload.data : [];
    const freeIds = list
      .filter((m) => {
        const id = String(m?.id || '');
        if (!id) return false;
        if (id === 'openrouter/free') return true;
        if (!id.endsWith(':free')) return false;
        const promptPrice = Number(m?.pricing?.prompt ?? 0);
        const compPrice = Number(m?.pricing?.completion ?? 0);
        return promptPrice === 0 && compPrice === 0;
      })
      .map((m) => String(m.id));

    const prioritized = [];
    for (const preferred of VERIFIED_FREE_DEFAULTS) {
      if (preferred === 'openrouter/free' || freeIds.includes(preferred)) {
        if (!prioritized.includes(preferred)) prioritized.push(preferred);
      }
    }
    for (const id of freeIds) {
      if (!prioritized.includes(id)) prioritized.push(id);
      if (prioritized.length >= 16) break;
    }

    if (prioritized.length > 0) {
      cacheState = { models: prioritized, fetchedAt: now };
    }
  } catch {
    // Keep cached or default free models when offline/sandboxed
  }
  return cacheState.models;
}

function buildFallbackCandidates(primaryModel, liveFreePool = VERIFIED_FREE_DEFAULTS) {
  const cleanPrimary = String(primaryModel || '').trim() || VERIFIED_FREE_DEFAULTS[0] || 'openrouter/free';
  const out = [cleanPrimary];
  const pool = Array.isArray(liveFreePool) && liveFreePool.length ? liveFreePool : VERIFIED_FREE_DEFAULTS;
  for (const m of pool) {
    if (m && !out.includes(m)) out.push(m);
    if (out.length >= 5) break;
  }
  return out;
}

module.exports = {
  VERIFIED_FREE_DEFAULTS,
  getLiveFreeModels,
  buildFallbackCandidates,
};
