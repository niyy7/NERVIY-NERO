const AiVault = require('./aiVaultCore');

const PAID_PROVIDER_ALLOWLIST = new Set([
  'openai',
  'anthropic',
  'gemini-paid',
]);

const NERVIY_NATIVE_ALIASES = new Set([
  'nerviy-core',
  'nerviy-core-v2',
  'nerviy-native',
  'nexus-neural-free',
]);

function isNerviyNativeAlias(req) {
  return NERVIY_NATIVE_ALIASES.has(String(req || '').trim().toLowerCase());
}

function inspectRouterCatalog(vault = AiVault.readVault()) {
  const geminiKeySet = AiVault.isUsableSecret(process.env.GEMINI_API_KEY);
  const routes = [];

  if (geminiKeySet) {
    routes.push({
      id: 'gemini-4-hydrogen',
      provider: 'gemini',
      label: 'Gemini 4 Hydrogen (Servidor)',
      tier: 'FREE',
      estimatedCostBrl: 0,
      configured: true,
    });
  }

  for (const spec of AiVault.FREE_PROVIDER_CATALOG) {
    if (spec.kind === 'voice') continue;
    const resolved = AiVault.resolveProviderKey(spec.id, vault);
    const policy = AiVault.getEffectiveProviderPolicy(spec.id, vault);
    const enabled = policy.enabled !== false;
    const hasBridge = spec.id === 'infinall' && Boolean(policy.customBaseUrl && policy.urlBridgeOnly);
    const configured = Boolean(resolved.apiKey || hasBridge);
    routes.push({
      id: policy.preferredModel || spec.defaultModel,
      provider: spec.id,
      label: spec.name,
      tier: 'FREE',
      estimatedCostBrl: 0,
      configured: configured && enabled,
      enabled,
      usageTokensMonth: Number(policy.usageTokensMonth || 0),
    });
  }

  const hasOpenAi = AiVault.isUsableSecret(process.env.OPENAI_API_KEY)
    || AiVault.isUsableSecret(vault?.openaiKey)
    || Boolean(AiVault.resolveProviderKey?.('openai', vault)?.apiKey);
  if (hasOpenAi) {
    routes.push({
      id: 'openai::gpt-4o-mini',
      provider: 'openai',
      label: 'OpenAI (Pago por uso)',
      tier: 'PAID',
      estimatedCostBrl: 0.02,
      configured: true,
    });
  }

  const hasAnthropic = AiVault.isUsableSecret(process.env.ANTHROPIC_API_KEY)
    || AiVault.isUsableSecret(vault?.anthropicKey)
    || Boolean(AiVault.resolveProviderKey?.('anthropic', vault)?.apiKey);
  if (hasAnthropic) {
    routes.push({
      id: 'anthropic::claude-3.5-sonnet',
      provider: 'anthropic',
      label: 'Anthropic Claude (Pago por uso)',
      tier: 'PAID',
      estimatedCostBrl: 0.03,
      configured: true,
    });
  }

  return routes;
}

function isPaidModelIdentifier(req) {
  const clean = String(req || '').trim().toLowerCase();
  if (!clean || clean.includes(':free')) return false;
  if (PAID_PROVIDER_ALLOWLIST.has(clean)) return true;
  return /^(openai::|openai\/|gpt-4|gpt-5|o1-|o3-|anthropic::|anthropic\/|claude-|gemini-paid)/.test(clean);
}

function selectRoute({
  requestedModel = '',
  vault = AiVault.readVault(),
  allowPaidFallback = false,
  paidConfirmed = false,
} = {}) {
  const catalog = inspectRouterCatalog(vault);
  const activeFree = catalog.filter((r) => r.tier === 'FREE' && r.configured);
  const activePaid = catalog.filter((r) => r.tier === 'PAID' && r.configured);

  const req = String(requestedModel || '').trim();
  if (req && isNerviyNativeAlias(req) && activeFree.length > 0) {
    return {
      ok: true,
      selectedRoute: activeFree[0],
      aliasModel: req,
      personaMode: 'nerviy-native',
      tier: 'FREE',
      isPaid: false,
      requiresPaidConfirmation: false,
      alternatives: activeFree.slice(0, 4),
    };
  }
  if (req) {
    const exactFree = activeFree.find((r) => r.id === req || r.provider === req || req.startsWith(`${r.provider}::`));
    if (exactFree && !isPaidModelIdentifier(req)) {
      return {
        ok: true,
        selectedRoute: exactFree,
        tier: 'FREE',
        isPaid: false,
        requiresPaidConfirmation: false,
        alternatives: activeFree.slice(0, 4),
      };
    }
    const matchedPaid = activePaid.find((r) => r.id === req || r.provider === req) || isPaidModelIdentifier(req);
    if (matchedPaid) {
      const candidateRoute = typeof matchedPaid === 'object'
        ? matchedPaid
        : { id: req, provider: req.split(/[/:]/)[0] || 'paid', tier: 'PAID', estimatedCostTier: 'Uso pago sob demanda' };
      if (!paidConfirmed) {
        return {
          ok: false,
          requiresPaidConfirmation: true,
          tier: 'PAID',
          isPaid: true,
          candidateRoute,
          estimatedCostTier: candidateRoute.estimatedCostTier || 'Uso pago por token',
          warning: 'Este modelo implica consumo pago. Confirme explicitamente antes de prosseguir.',
          freeAlternatives: activeFree,
        };
      }
      return {
        ok: true,
        selectedRoute: candidateRoute,
        tier: 'PAID',
        isPaid: true,
        requiresPaidConfirmation: false,
      };
    }
  }

  if (activeFree.length > 0) {
    return {
      ok: true,
      selectedRoute: activeFree[0],
      tier: 'FREE',
      isPaid: false,
      requiresPaidConfirmation: false,
      alternatives: activeFree.slice(0, 4),
    };
  }

  if (activePaid.length > 0 && allowPaidFallback && paidConfirmed) {
    return {
      ok: true,
      selectedRoute: activePaid[0],
      tier: 'PAID',
      isPaid: true,
      requiresPaidConfirmation: false,
    };
  }

  // A configured paid provider must never displace the local free route.
  // Explicit paid-model requests are handled above and remain confirmation-gated.
  return {
    ok: true,
    selectedRoute: {
      id: 'nexus-neural-free',
      provider: 'nexus-neural-sim',
      label: 'NEXUS Local Neural Free',
      tier: 'FREE',
      estimatedCostBrl: 0,
      configured: true,
    },
    tier: 'FREE',
    isPaid: false,
    requiresPaidConfirmation: false,
    alternatives: [],
  };
}

module.exports = {
  inspectRouterCatalog,
  selectRoute,
  isNerviyNativeAlias,
};
