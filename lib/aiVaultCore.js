const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Accounts = require('./accountsCore');
const DurableState = require('./durableStateStore');

const FREE_PROVIDER_CATALOG = [
  {
    id: 'openrouter',
    name: 'OpenRouter (All-Models Router)',
    badge: 'Router Mundial',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    models: [
      { id: 'openrouter/free', name: 'OpenRouter · Auto Free (:free)', desc: 'Roteador automático dos melhores modelos gratuitos ativos' },
      { id: 'google/gemma-4-31b-it:free', name: 'OpenRouter · Gemma 4 31B (:free)', desc: 'Modelo denso rápido e expressivo em português gratuito' },
      { id: 'google/gemma-4-26b-a4b-it:free', name: 'OpenRouter · Gemma 4 26B MoE (:free)', desc: 'Baixa latência para chat contínuo e roleplay gratuito' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'OpenRouter · Nemotron 3 Ultra (:free)', desc: 'Arquitetura avançada, escrita e código gratuito' },
      { id: 'nvidia/nemotron-3.5-lightning:free', name: 'OpenRouter · Nemotron 3.5 Lightning (:free)', desc: 'Respostas instantâneas gratuitas com alta estabilidade' },
      { id: 'anthropic/claude-3.5-sonnet', name: 'OpenRouter · Claude 3.5 Sonnet', desc: 'Arquitetura avançada, escrita e código sênior' },
      { id: 'x-ai/grok-2-1212', name: 'OpenRouter · Grok 2', desc: 'Raciocínio direto e análise rápida xAI' },
      { id: 'openai/gpt-4o', name: 'OpenRouter · GPT-4o', desc: 'Modelo multimodal flagship OpenAI via OpenRouter' },
    ],
    envKeyNames: ['OPENROUTER_API_KEY'],
    envModelNames: ['OPENROUTER_MODEL'],
    signupUrl: 'https://openrouter.ai/keys',
    renovationType: 'Renovação Diária & Créditos',
    renewsMonthly: true,
    renewsDaily: true,
    accumulatesUnused: false,
    renewalSummary: 'Cota gratuita renovada diariamente (~50 req/dia gratuitas; até 1.000 req/dia com créditos) além de modelos pagos (Claude, Grok, GPT-4o).',
    rolloverPolicy: 'Cota diária gratuita reseta a cada ciclo; créditos comprados permanecem no saldo.',
  },
  {
    id: 'infinall',
    name: 'Infinall IA (ChatGPT + Fable Grátis)',
    badge: 'Infinall Studio',
    baseUrl: '',
    defaultSiteUrl: 'https://app.infinall.ai',
    defaultModel: 'infinall::auto',
    models: [
      { id: 'infinall::auto', upstreamModel: 'auto', name: 'Infinall · Auto Router', desc: 'Roteador automático das IAs conectadas no Infinall' },
      { id: 'infinall::chatgpt', upstreamModel: 'chatgpt', name: 'Infinall · ChatGPT (Bridge Grátis)', desc: 'ChatGPT conectado por trás do ecossistema Infinall gratuitamente' },
      { id: 'infinall::fable', upstreamModel: 'fable', name: 'Infinall · Fable Studio (Grátis)', desc: 'Motor criativo Fable gratuito integrado via Infinall' },
      { id: 'infinall::brand-brain', upstreamModel: 'brand-brain', name: 'Infinall · Brand Brain', desc: 'Estratégia, contexto e criação multimídia' },
      { id: 'infinall::campaign-generator', upstreamModel: 'campaign-generator', name: 'Infinall · Campaign Generator', desc: 'Campanhas, textos e lançamentos completos' },
      { id: 'infinall::image-studio', upstreamModel: 'image-studio', name: 'Infinall · Image Studio', desc: 'Direção criativa e prompts visuais de alta precisão' },
      { id: 'infinall::video-studio', upstreamModel: 'video-studio', name: 'Infinall · Video Studio', desc: 'Roteiros, cenas e storyboard para vídeo' },
      { id: 'infinall::mcp-router', upstreamModel: 'mcp-router', name: 'Infinall · MCP Router', desc: 'Orquestração de ferramentas e conectores Infinall' },
    ],
    envKeyNames: ['INFINALL_API_KEY'],
    envModelNames: ['INFINALL_MODEL'],
    signupUrl: 'https://app.infinall.ai',
    renovationType: 'Plano Infinall (ChatGPT + Fable Grátis)',
    renewsMonthly: true,
    renewsDaily: false,
    accumulatesUnused: false,
    renewalSummary: 'Conecta o estúdio Infinall (app.infinall.ai) liberando ChatGPT e Fable gratuitamente no NEXUS via Ponte/OpenRouter.',
    rolloverPolicy: 'Controlado diretamente pelo seu plano no Infinall e pelas cotas mensais definidas pelo Criador no NEXUS.',
  },
  {
    id: 'groq',
    name: 'GroqCloud (LPU Grátis)',
    badge: 'Ultra-Velocidade',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'groq::llama-3.3-70b-versatile', upstreamModel: 'llama-3.3-70b-versatile', name: 'Groq · Llama 3.3 70B', desc: 'Velocidade extrema para chat e Luau' },
      { id: 'groq::llama-3.1-8b-instant', upstreamModel: 'llama-3.1-8b-instant', name: 'Groq · Llama 3.1 8B Instant', desc: 'Latência mínima para respostas rápidas' },
      { id: 'groq::qwen-qwq-32b', upstreamModel: 'qwen-qwq-32b', name: 'Groq · Qwen QwQ 32B', desc: 'Raciocínio rápido e programação' },
    ],
    envKeyNames: ['GROQ_API_KEY'],
    envModelNames: ['GROQ_MODEL'],
    signupUrl: 'https://console.groq.com/keys',
    renovationType: 'Renovação por Minuto & Diária',
    renewsMonthly: true,
    renewsDaily: true,
    accumulatesUnused: false,
    renewalSummary: 'Tier gratuito com renovação automática por minuto e diária (TPD/RPD sem cobrar cartão).',
    rolloverPolicy: 'Não acumula tokens sobressalentes para o dia ou mês seguinte; janela diária reseta do zero.',
  },
  {
    id: 'cerebras',
    name: 'Cerebras Inference (Free Tier)',
    badge: '1M Tokens/Dia Grátis',
    baseUrl: 'https://api.cerebras.ai/v1',
    defaultModel: 'llama-3.3-70b',
    models: [
      { id: 'cerebras::llama-3.3-70b', upstreamModel: 'llama-3.3-70b', name: 'Cerebras · Llama 3.3 70B', desc: 'Inferência ultrarrápida com 1M tokens/dia grátis' },
      { id: 'cerebras::qwen-3-32b', upstreamModel: 'qwen-3-32b', name: 'Cerebras · Qwen 3 32B', desc: 'Raciocínio e estrutura técnica' },
    ],
    envKeyNames: ['CEREBRAS_API_KEY'],
    envModelNames: ['CEREBRAS_MODEL'],
    signupUrl: 'https://cloud.cerebras.ai/',
    renovationType: 'Renovação Diária (~1M/dia)',
    renewsMonthly: true,
    renewsDaily: true,
    accumulatesUnused: false,
    renewalSummary: 'Nível gratuito com cerca de 1 milhão de tokens por dia renovados a cada 24h.',
    rolloverPolicy: 'Tokens não consumidos expiram ao final do ciclo diário e não acumulam no mês.',
  },
  {
    id: 'mistral',
    name: 'Mistral La Plateforme (Experiment Free)',
    badge: 'Europeu / Codestral',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    models: [
      { id: 'mistral::mistral-small-latest', upstreamModel: 'mistral-small-latest', name: 'Mistral Small Latest', desc: 'Conversa e tarefas estruturadas gratuitas' },
      { id: 'mistral::codestral-latest', upstreamModel: 'codestral-latest', name: 'Mistral Codestral', desc: 'Focado em código e automação' },
    ],
    envKeyNames: ['MISTRAL_API_KEY'],
    envModelNames: ['MISTRAL_MODEL'],
    signupUrl: 'https://console.mistral.ai/api-keys/',
    renovationType: 'Renovação Mensal',
    renewsMonthly: true,
    renewsDaily: false,
    accumulatesUnused: false,
    renewalSummary: 'Plano Experiment gratuito com cota mensal generosa de tokens e controle por segundo.',
    rolloverPolicy: 'Não acumula tokens não usados de um mês para o outro; a cota mensal é reiniciada.',
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Router (Free Credits)',
    badge: 'Open Models Hub',
    baseUrl: 'https://router.huggingface.co/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    models: [
      { id: 'hf::Qwen/Qwen2.5-72B-Instruct', upstreamModel: 'Qwen/Qwen2.5-72B-Instruct', name: 'HF · Qwen 2.5 72B', desc: 'Modelo aberto avançado via HF Router' },
    ],
    envKeyNames: ['HUGGINGFACE_API_KEY', 'HF_TOKEN'],
    envModelNames: ['HUGGINGFACE_MODEL'],
    signupUrl: 'https://huggingface.co/settings/tokens',
    renovationType: 'Créditos Mensais Gratuitos',
    renewsMonthly: true,
    renewsDaily: false,
    accumulatesUnused: false,
    renewalSummary: 'Créditos mensais gratuitos para inferência serverless, renovados todo mês.',
    rolloverPolicy: 'Não acumula créditos mensais não usados após o fechamento do mês.',
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM (Developer Free Credits)',
    badge: 'Créditos Iniciais',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'meta/llama-3.3-70b-instruct',
    models: [
      { id: 'nvidia::meta/llama-3.3-70b-instruct', upstreamModel: 'meta/llama-3.3-70b-instruct', name: 'NVIDIA · Llama 3.3 70B', desc: 'Hospedado em GPUs NVIDIA NIM' },
    ],
    envKeyNames: ['NVIDIA_API_KEY'],
    envModelNames: ['NVIDIA_MODEL'],
    signupUrl: 'https://build.nvidia.com/',
    renovationType: 'Crédito Inicial (Não Renova Mensal)',
    renewsMonthly: false,
    renewsDaily: false,
    accumulatesUnused: true,
    renewalSummary: 'Oferece pacote inicial gratuito de créditos (~1.000 a 5.000 chamadas). NÃO renova todo mês gratuitamente após esgotar.',
    rolloverPolicy: 'O saldo inicial permanece disponível até ser gasto ou expirar conforme campanha da conta.',
  },
  {
    id: 'sambanova',
    name: 'SambaNova Cloud (Free Tier)',
    badge: 'RDU Rápido Grátis',
    baseUrl: 'https://api.sambanova.ai/v1',
    defaultModel: 'Meta-Llama-3.3-70B-Instruct',
    models: [
      { id: 'sambanova::Meta-Llama-3.3-70B-Instruct', upstreamModel: 'Meta-Llama-3.3-70B-Instruct', name: 'SambaNova · Llama 3.3 70B', desc: 'Inferência gratuita em RDU de alta velocidade' },
    ],
    envKeyNames: ['SAMBANOVA_API_KEY'],
    envModelNames: ['SAMBANOVA_MODEL'],
    signupUrl: 'https://cloud.sambanova.ai/',
    renovationType: 'Renovação Diária Gratuita',
    renewsMonthly: true,
    renewsDaily: true,
    accumulatesUnused: false,
    renewalSummary: 'Plano Developer gratuito com renovação diária automática de requisições/tokens sem exigir cartão.',
    rolloverPolicy: 'Não acumula cota diária não usada entre ciclos.',
  },
  {
    id: 'cohere',
    name: 'Cohere Trial (Free Tier)',
    badge: '1.000 Chamadas/Mês',
    baseUrl: 'https://api.cohere.ai/compatibility/v1',
    defaultModel: 'command-a-03-2025',
    models: [
      { id: 'cohere::command-a-03-2025', upstreamModel: 'command-a-03-2025', name: 'Cohere · Command A', desc: 'Raciocínio multilíngue e ferramentas' },
    ],
    envKeyNames: ['COHERE_API_KEY'],
    envModelNames: ['COHERE_MODEL'],
    signupUrl: 'https://dashboard.cohere.com/api-keys',
    renovationType: 'Renovação Mensal (Trial)',
    renewsMonthly: true,
    renewsDaily: false,
    accumulatesUnused: false,
    renewalSummary: 'Chave Trial gratuita com cerca de 1.000 chamadas mensais e limite por minuto.',
    rolloverPolicy: 'Não acumula chamadas mensais não usadas para o mês seguinte.',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek API',
    badge: 'Raciocínio / Código',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: [
      { id: 'deepseek::deepseek-chat', upstreamModel: 'deepseek-chat', name: 'DeepSeek Chat', desc: 'Alta eficiência técnica e programação' },
    ],
    envKeyNames: ['DEEPSEEK_API_KEY'],
    envModelNames: ['DEEPSEEK_MODEL'],
    signupUrl: 'https://platform.deepseek.com/',
    renovationType: 'Saldo / Créditos Iniciais',
    renewsMonthly: false,
    renewsDaily: false,
    accumulatesUnused: true,
    renewalSummary: 'Usa créditos pré-pagos ou saldo promocional inicial; não renova mensalmente de forma gratuita.',
    rolloverPolicy: 'Saldo de créditos adquiridos permanece até o consumo ou validade informada na conta.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    badge: 'Engenharia Avançada',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-7-sonnet-latest',
    models: [
      { id: 'anthropic::claude-3-7-sonnet-latest', upstreamModel: 'claude-3-7-sonnet-latest', name: 'Claude 3.7 Sonnet', desc: 'Arquitetura e escrita técnica de ponta' },
    ],
    envKeyNames: ['ANTHROPIC_API_KEY'],
    envModelNames: ['ANTHROPIC_MODEL'],
    signupUrl: 'https://console.anthropic.com/',
    renovationType: 'Saldo Pré-Pago / Trial',
    renewsMonthly: false,
    renewsDaily: false,
    accumulatesUnused: true,
    renewalSummary: 'Requer créditos pré-pagos ou trial inicial; não possui renovação mensal gratuita automática na API.',
    rolloverPolicy: 'Créditos pagos têm validade contratual; saldo gratuito de teste não acumula após expiração.',
  },
  {
    id: 'openai',
    name: 'OpenAI API',
    badge: 'GPT / Reasoning',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: [
      { id: 'openai::gpt-4o-mini', upstreamModel: 'gpt-4o-mini', name: 'OpenAI · GPT-4o Mini', desc: 'Rápido e compatível com API OpenAI' },
    ],
    envKeyNames: ['OPENAI_API_KEY'],
    envModelNames: ['OPENAI_MODEL'],
    signupUrl: 'https://platform.openai.com/',
    renovationType: 'Saldo Pré-Pago',
    renewsMonthly: false,
    renewsDaily: false,
    accumulatesUnused: false,
    renewalSummary: 'Faturamento por uso pré-pago; não há renovação gratuita mensal automática via API.',
    rolloverPolicy: 'Créditos pré-pagos expiram após o prazo da plataforma (geralmente 1 ano) e não geram bônus cumulativo.',
  },
  {
    id: 'huggingface_tts',
    kind: 'voice',
    name: 'Chatterbox + Edge Neural (Voz Clonada Grátis)',
    badge: 'Clonagem Gratuita',
    baseUrl: 'https://resembleai-chatterbox-multilingual-tts.hf.space',
    defaultModel: 'chatterbox-multilingual',
    models: [],
    envKeyNames: ['HUGGINGFACE_TTS_KEY', 'HF_TOKEN', 'HUGGINGFACE_API_KEY'],
    envModelNames: [],
    signupUrl: 'https://huggingface.co/settings/tokens',
    renovationType: 'Clonagem Zero-Shot + Neural PT-BR',
    renewsMonthly: true,
    renewsDaily: true,
    accumulatesUnused: false,
    renewalSummary: 'Clonagem zero-shot multilíngue gratuita com o timbre feminino extraído do vídeo + backup neural PT-BR (sem voz Google).',
    rolloverPolicy: 'Uso sem custo fixo; token Hugging Face é opcional para prioridade em fila.',
  },
  {
    id: 'elevenlabs',
    kind: 'voice',
    name: 'ElevenLabs (Instant Voice Clone)',
    badge: 'Voz Ultra-Fiel',
    baseUrl: 'https://api.elevenlabs.io/v1',
    defaultModel: 'eleven_multilingual_v2',
    models: [],
    envKeyNames: ['ELEVENLABS_API_KEY'],
    envModelNames: [],
    signupUrl: 'https://elevenlabs.io/app/settings/api-keys',
    renovationType: 'Créditos Mensais ElevenLabs',
    renewsMonthly: true,
    renewsDaily: false,
    accumulatesUnused: false,
    renewalSummary: 'Clona automaticamente o timbre feminino extraído e reproduz respostas em PT-BR com fidelidade máxima.',
    rolloverPolicy: 'Caracteres mensais renovam todo mês conforme seu plano ElevenLabs.',
  },
  {
    id: 'fishaudio',
    kind: 'voice',
    name: 'Fish Audio (s3-pro Zero-Shot Clone)',
    badge: 'Voz Expressiva',
    baseUrl: 'https://api.fish.audio/v1',
    defaultModel: 'default',
    models: [],
    envKeyNames: ['FISH_AUDIO_API_KEY'],
    envModelNames: [],
    signupUrl: 'https://fish.audio/go-api/',
    renovationType: 'Créditos Fish Audio',
    renewsMonthly: false,
    renewsDaily: false,
    accumulatesUnused: true,
    renewalSummary: 'Motor s3-pro rápido com reference_id clonado da voz feminina.',
    rolloverPolicy: 'Consumo por caracteres/áudio conforme saldo Fish Audio.',
  },
];

function getVaultFilePath() {
  if (process.env.NEXUS_AI_VAULT_FILE) {
    return process.env.NEXUS_AI_VAULT_FILE;
  }
  return path.join(path.dirname(Accounts.getDataFilePath()), 'nexus-ai-vault.json');
}

function getVaultCipherKey() {
  const explicit = (process.env.NEXUS_VAULT_SECRET || process.env.NEXUS_SESSION_SECRET || '').trim();
  if (explicit) {
    return crypto.createHash('sha256').update(`nexus-vault:${explicit}`).digest();
  }
  const keyFile = path.join(path.dirname(getVaultFilePath()), '.vault_key');
  try {
    if (fs.existsSync(keyFile)) {
      const saved = fs.readFileSync(keyFile, 'utf8').trim();
      if (saved.length >= 32) {
        return crypto.createHash('sha256').update(`nexus-vault:${saved}`).digest();
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(path.dirname(keyFile), { recursive: true });
    fs.writeFileSync(keyFile, generated, { encoding: 'utf8', mode: 0o600 });
    return crypto.createHash('sha256').update(`nexus-vault:${generated}`).digest();
  } catch {
    return crypto.createHash('sha256').update('nexus-vault-ephemeral-runtime-key').digest();
  }
}

function encryptSecret(plaintext) {
  const raw = String(plaintext || '').trim();
  if (!raw) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(raw, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

function decryptSecret(payload) {
  const str = String(payload || '').trim();
  if (!str) return '';
  if (!str.startsWith('enc:v1:')) return str;
  const parts = str.split(':');
  if (parts.length !== 5) return '';
  try {
    const iv = Buffer.from(parts[2], 'base64url');
    const tag = Buffer.from(parts[3], 'base64url');
    const enc = Buffer.from(parts[4], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getVaultCipherKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8').trim();
  } catch {
    return '';
  }
}

function isUsableSecret(val) {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (trimmed.length < 10) return false;
  if (/^(MY_GEMINI_API_KEY|YOUR_|TODO|PLACEHOLDER|REPLACE_ME)/i.test(trimmed)) return false;
  return true;
}

function maskKeyHint(secret) {
  const s = String(secret || '').trim();
  if (!s) return '';
  const tail = s.slice(-4);
  return `••••${tail}`;
}

function isSafeExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return { ok: false, error: 'URL vazia.' };
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'URL inválida.' };
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return { ok: false, error: 'Apenas URLs HTTP/HTTPS são permitidas.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost'
    || host === '127.0.0.1'
    || host === '::1'
    || host === '[::1]'
    || host === '0.0.0.0'
    || host.endsWith('.local')
    || host.startsWith('10.')
    || host.startsWith('192.168.')
    || host.startsWith('169.254.')
    || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { ok: false, error: 'Endereços locais ou privados não são permitidos em conectores externos.' };
  }
  return { ok: true, url: parsed.toString().replace(/\/+$/, ''), host };
}

function defaultPolicyForProvider(spec) {
  return {
    enabled: true,
    userTokenInfinite: true,
    userTokenLimit: 100000,
    globalMonthlyInfinite: true,
    globalMonthlyLimit: 2500000,
    expiresAt: null,
    preferredModel: spec?.defaultModel || '',
    customBaseUrl: '',
    siteUrl: spec?.defaultSiteUrl || '',
    urlBridgeOnly: spec?.id === 'infinall',
    updatedAt: null,
  };
}

function createEmptyVault() {
  const policies = {};
  for (const p of FREE_PROVIDER_CATALOG) {
    policies[p.id] = defaultPolicyForProvider(p);
  }
  return {
    version: 1,
    encryptedKeys: {},
    policies,
    customAis: [],
    usageByUser: {},
    updatedAt: Date.now(),
  };
}

function readVault(filePath = getVaultFilePath()) {
  const fallback = createEmptyVault();
  let parsed = DurableState.readState('ai_vault');

  if (!parsed) {
    try {
      if (!fs.existsSync(filePath)) return fallback;
      parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      return fallback;
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
  const policies = { ...fallback.policies };
  if (parsed?.policies && typeof parsed.policies === 'object') {
    for (const p of FREE_PROVIDER_CATALOG) {
      const cur = parsed.policies[p.id];
      if (cur && typeof cur === 'object') {
        policies[p.id] = {
          enabled: cur.enabled !== false,
          userTokenInfinite: cur.userTokenInfinite !== false,
          userTokenLimit: Number.isFinite(Number(cur.userTokenLimit)) && Number(cur.userTokenLimit) >= 0
            ? Math.round(Number(cur.userTokenLimit))
            : 100000,
          globalMonthlyInfinite: cur.globalMonthlyInfinite !== false,
          globalMonthlyLimit: Number.isFinite(Number(cur.globalMonthlyLimit)) && Number(cur.globalMonthlyLimit) >= 0
            ? Math.round(Number(cur.globalMonthlyLimit))
            : 2500000,
          expiresAt: cur.expiresAt && Number(cur.expiresAt) > 0 ? Number(cur.expiresAt) : null,
          preferredModel: Accounts.sanitizeText(cur.preferredModel || p.defaultModel, 140) || p.defaultModel,
          customBaseUrl: Accounts.sanitizeText(cur.customBaseUrl || '', 260),
          siteUrl: Accounts.sanitizeText(cur.siteUrl || p.defaultSiteUrl || '', 260),
          urlBridgeOnly: cur.urlBridgeOnly !== undefined ? Boolean(cur.urlBridgeOnly) : (p.id === 'infinall'),
          updatedAt: Number(cur.updatedAt || 0) || null,
        };
      }
    }
  }

  return {
    version: 1,
    encryptedKeys: parsed?.encryptedKeys && typeof parsed.encryptedKeys === 'object' ? parsed.encryptedKeys : {},
    policies,
    customAis: Array.isArray(parsed?.customAis) ? parsed.customAis : [],
    usageByUser: parsed?.usageByUser && typeof parsed.usageByUser === 'object' ? parsed.usageByUser : {},
    updatedAt: Number(parsed?.updatedAt || Date.now()),
  };
}

function writeVault(vault, filePath = getVaultFilePath()) {
  vault.updatedAt = Date.now();
  if (DurableState.writeState('ai_vault', vault)) return vault;

  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(vault, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, filePath);
  return vault;
}

function getProviderSpec(providerId) {
  return FREE_PROVIDER_CATALOG.find((p) => p.id === providerId) || null;
}

function resolveProviderKey(providerId, vault = readVault()) {
  const enc = vault.encryptedKeys?.[providerId];
  if (enc) {
    const plain = decryptSecret(enc);
    if (isUsableSecret(plain)) {
      return { apiKey: plain, source: 'vault' };
    }
  }
  const spec = getProviderSpec(providerId);
  if (spec) {
    for (const envName of spec.envKeyNames) {
      if (isUsableSecret(process.env[envName])) {
        return { apiKey: process.env[envName].trim(), source: 'env' };
      }
    }
  }
  return { apiKey: '', source: null };
}

function getEffectiveProviderPolicy(providerId, vault = readVault()) {
  const spec = getProviderSpec(providerId);
  const base = defaultPolicyForProvider(spec);
  return { ...base, ...(vault.policies?.[providerId] || {}) };
}

function getCurrentMonthKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 7);
}

function isProviderExpired(policy, now = Date.now()) {
  return Boolean(policy?.expiresAt && Number(policy.expiresAt) > 0 && now >= Number(policy.expiresAt));
}

function getUserProviderUsage(vault, userId, providerId, now = Date.now()) {
  if (!userId) return { tokensUsed: 0, requestsCount: 0, monthKey: getCurrentMonthKey(now), updatedAt: null };
  const monthKey = getCurrentMonthKey(now);
  const spec = getProviderSpec(providerId);
  const uMap = vault.usageByUser?.[userId];
  const entry = uMap?.[providerId];
  if (!entry) {
    return { tokensUsed: 0, requestsCount: 0, monthKey, updatedAt: null };
  }
  // If provider renews monthly and does not accumulate unused quotas, reset counters each month
  if (spec?.renewsMonthly && !spec?.accumulatesUnused && entry.monthKey && entry.monthKey !== monthKey) {
    return { tokensUsed: 0, requestsCount: 0, monthKey, updatedAt: entry.updatedAt || null };
  }
  return {
    tokensUsed: Math.max(0, Math.round(Number(entry.tokensUsed || 0))),
    requestsCount: Math.max(0, Math.round(Number(entry.requestsCount || 0))),
    monthKey: entry.monthKey || monthKey,
    updatedAt: entry.updatedAt || null,
  };
}

function getProviderMonthlyTotals(vault, providerId, now = Date.now()) {
  const monthKey = getCurrentMonthKey(now);
  let tokensUsed = 0;
  let requestsCount = 0;
  let activeUsers = 0;
  let lastUpdatedAt = null;
  for (const userUsage of Object.values(vault.usageByUser || {})) {
    const e = userUsage?.[providerId];
    if (!e) continue;
    if (e.monthKey && e.monthKey !== monthKey) continue;
    const t = Math.max(0, Number(e.tokensUsed || 0));
    const r = Math.max(0, Number(e.requestsCount || 0));
    if (t > 0 || r > 0) {
      activeUsers += 1;
      tokensUsed += t;
      requestsCount += r;
      if (!lastUpdatedAt || Number(e.updatedAt || 0) > lastUpdatedAt) {
        lastUpdatedAt = Number(e.updatedAt || 0) || null;
      }
    }
  }
  return { tokensUsed, requestsCount, activeUsers, monthKey, lastUpdatedAt };
}

function checkProviderAccessForUser(vault, user, providerId, now = Date.now()) {
  const spec = getProviderSpec(providerId);
  if (!spec) return { allowed: false, reason: 'Provedor de IA desconhecido.' };
  const resolved = resolveProviderKey(providerId, vault);
  const policy = getEffectiveProviderPolicy(providerId, vault);
  const openrouterFallback = providerId === 'infinall' ? resolveProviderKey('openrouter', vault) : { apiKey: '' };
  const hasInfinallUrlBridge = providerId === 'infinall'
    && ((Boolean(policy.customBaseUrl) && Boolean(policy.urlBridgeOnly)) || Boolean(openrouterFallback.apiKey));
  if (!resolved.apiKey && !hasInfinallUrlBridge) {
    return { allowed: false, reason: `${spec.name} ainda não possui chave configurada no cofre secreto.` };
  }

  const isCreator = Accounts.isVerifiedCreatorUser(user);

  if (policy.enabled === false && !isCreator) {
    return { allowed: false, reason: `${spec.name} está desativada para usuários no momento.` };
  }
  if (isProviderExpired(policy, now) && !isCreator) {
    return { allowed: false, expired: true, reason: `A validade configurada para ${spec.name} expirou.` };
  }
  if (!isCreator && policy.globalMonthlyInfinite === false && Number(policy.globalMonthlyLimit || 0) >= 0) {
    const monthly = getProviderMonthlyTotals(vault, providerId, now);
    const gCap = Math.max(0, Number(policy.globalMonthlyLimit || 0));
    if (monthly.tokensUsed >= gCap) {
      return {
        allowed: false,
        quotaExceeded: true,
        globalQuotaExceeded: true,
        tokensUsed: monthly.tokensUsed,
        tokenLimit: gCap,
        reason: `A cota mensal global de ${spec.name} (${gCap.toLocaleString('pt-BR')} tokens) foi reservada pelo Criador para equilibrar o mês.`,
      };
    }
  }
  if (!isCreator && policy.userTokenInfinite !== true && user?.id) {
    const usage = getUserProviderUsage(vault, user.id, providerId, now);
    const cap = Math.max(0, Number(policy.userTokenLimit || 0));
    if (usage.tokensUsed >= cap) {
      return {
        allowed: false,
        quotaExceeded: true,
        tokensUsed: usage.tokensUsed,
        tokenLimit: cap,
        reason: `Seu limite de ${cap.toLocaleString('pt-BR')} tokens em ${spec.name} foi atingido (${usage.tokensUsed.toLocaleString('pt-BR')} usados).`,
      };
    }
  }
  return {
    allowed: true,
    apiKey: resolved.apiKey || openrouterFallback.apiKey || '',
    source: resolved.apiKey ? resolved.source : (policy.customBaseUrl ? 'url-bridge' : 'infinall-openrouter-bridge'),
    policy,
    spec,
  };
}

function recordProviderUsage(vault, userId, providerId, tokensDelta = 0, now = Date.now()) {
  if (!userId || !providerId) return;
  const delta = Math.max(1, Math.round(Number(tokensDelta || 0)));
  const monthKey = getCurrentMonthKey(now);
  const spec = getProviderSpec(providerId);
  if (!vault.usageByUser || typeof vault.usageByUser !== 'object') vault.usageByUser = {};
  if (!vault.usageByUser[userId] || typeof vault.usageByUser[userId] !== 'object') {
    vault.usageByUser[userId] = {};
  }
  const existing = vault.usageByUser[userId][providerId];
  const shouldReset = spec?.renewsMonthly && !spec?.accumulatesUnused && existing?.monthKey && existing.monthKey !== monthKey;
  const prevTokens = shouldReset ? 0 : Math.max(0, Number(existing?.tokensUsed || 0));
  const prevReq = shouldReset ? 0 : Math.max(0, Number(existing?.requestsCount || 0));
  vault.usageByUser[userId][providerId] = {
    tokensUsed: prevTokens + delta,
    requestsCount: prevReq + 1,
    monthKey,
    updatedAt: now,
  };
}

function checkCustomAiAccessForUser(vault, user, customAi, now = Date.now()) {
  if (!customAi) return { allowed: false, reason: 'IA Própria não encontrada.' };
  const isCreator = Accounts.isVerifiedCreatorUser(user);
  if (!isCreator && customAi.expiresAt && Number(customAi.expiresAt) > 0 && now >= Number(customAi.expiresAt)) {
    return { allowed: false, expired: true, reason: `A validade configurada para "${customAi.name}" expirou.` };
  }
  if (!isCreator && customAi.tokenInfinite === false && user?.id) {
    const bucketKey = `custom:${customAi.id}`;
    const entry = vault.usageByUser?.[user.id]?.[bucketKey];
    const used = Math.max(0, Math.round(Number(entry?.tokensUsed || 0)));
    const cap = Math.max(0, Number(customAi.tokenLimit || 0));
    if (used >= cap) {
      return {
        allowed: false,
        quotaExceeded: true,
        tokensUsed: used,
        tokenLimit: cap,
        reason: `Seu limite de ${cap.toLocaleString('pt-BR')} tokens na IA "${customAi.name}" foi atingido.`,
      };
    }
  }
  return { allowed: true };
}

function setProviderSecret(providerId, rawKey, filePath = getVaultFilePath()) {
  const spec = getProviderSpec(providerId);
  if (!spec) throw new Error('Provedor inválido.');
  const vault = readVault(filePath);
  const clean = String(rawKey || '').trim();
  if (!clean) {
    delete vault.encryptedKeys[providerId];
  } else {
    if (!isUsableSecret(clean)) {
      throw new Error('Chave de API inválida ou curta demais.');
    }
    vault.encryptedKeys[providerId] = encryptSecret(clean);
  }
  writeVault(vault, filePath);
  return vault;
}

function updateProviderPolicy(providerId, patch = {}, filePath = getVaultFilePath()) {
  const spec = getProviderSpec(providerId);
  if (!spec) throw new Error('Provedor inválido.');
  const vault = readVault(filePath);
  const cur = getEffectiveProviderPolicy(providerId, vault);
  const next = { ...cur };
  if (patch.enabled !== undefined) next.enabled = Boolean(patch.enabled);
  if (patch.userTokenInfinite !== undefined) next.userTokenInfinite = Boolean(patch.userTokenInfinite);
  if (patch.userTokenLimit !== undefined) {
    const n = Number(patch.userTokenLimit);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error('Limite de tokens inválido.');
    }
    next.userTokenLimit = Math.min(1_000_000_000, Math.round(n));
  }
  if (patch.globalMonthlyInfinite !== undefined) next.globalMonthlyInfinite = Boolean(patch.globalMonthlyInfinite);
  if (patch.globalMonthlyLimit !== undefined) {
    const g = Number(patch.globalMonthlyLimit);
    if (!Number.isFinite(g) || g < 0) {
      throw new Error('Limite mensal global inválido.');
    }
    next.globalMonthlyLimit = Math.min(10_000_000_000, Math.round(g));
  }
  if (patch.expiresAt !== undefined) {
    if (patch.expiresAt === null || patch.expiresAt === '' || Number(patch.expiresAt) === 0) {
      next.expiresAt = null;
    } else {
      const ts = typeof patch.expiresAt === 'number' ? patch.expiresAt : Date.parse(String(patch.expiresAt));
      if (!Number.isFinite(ts) || ts <= 0) {
        throw new Error('Data de expiração da API inválida.');
      }
      next.expiresAt = ts;
    }
  }
  if (patch.preferredModel !== undefined) {
    const cleanModel = Accounts.sanitizeText(patch.preferredModel, 140);
    if (cleanModel) next.preferredModel = cleanModel;
  }
  if (patch.customBaseUrl !== undefined) {
    const rawBase = String(patch.customBaseUrl || '').trim();
    if (!rawBase) {
      next.customBaseUrl = '';
    } else {
      const checked = isSafeExternalUrl(rawBase);
      if (!checked.ok) throw new Error(checked.error);
      next.customBaseUrl = checked.url;
    }
  }
  if (patch.siteUrl !== undefined) {
    const rawSite = String(patch.siteUrl || '').trim();
    if (!rawSite) {
      next.siteUrl = spec.defaultSiteUrl || '';
    } else {
      const checked = isSafeExternalUrl(rawSite);
      if (!checked.ok) throw new Error(checked.error);
      next.siteUrl = checked.url;
    }
  }
  if (patch.urlBridgeOnly !== undefined) {
    next.urlBridgeOnly = Boolean(patch.urlBridgeOnly);
  }
  next.updatedAt = Date.now();
  vault.policies[providerId] = next;
  writeVault(vault, filePath);
  return next;
}

function saveCustomAi(payload = {}, filePath = getVaultFilePath()) {
  const vault = readVault(filePath);
  const name = Accounts.sanitizeText(payload.name || '', 50);
  if (name.length < 2) throw new Error('Informe um nome com pelo menos 2 caracteres para a sua IA.');
  const rawId = Accounts.normalizeUsername(payload.id || `custom_${name}`).replace(/\./g, '_');
  const id = rawId.startsWith('custom_') ? rawId : `custom_${rawId}`;
  const mode = ['fallback', 'council', 'router'].includes(payload.mode) ? payload.mode : 'fallback';
  const chainRaw = Array.isArray(payload.providerChain) ? payload.providerChain : [];
  const providerChain = [...new Set(chainRaw.filter((pid) => Boolean(getProviderSpec(pid))))];
  if (providerChain.length === 0) {
    throw new Error('Selecione pelo menos 1 API de IA conectada para compor esta IA própria.');
  }
  const systemPrompt = Accounts.sanitizeMultilineText(payload.systemPrompt || '', 2000);
  const description = Accounts.sanitizeText(payload.description || `IA criada no Estúdio NEXUS (${mode})`, 140);
  const tokenInfinite = payload.tokenInfinite !== false;
  const tokenLimit = Number.isFinite(Number(payload.tokenLimit)) && Number(payload.tokenLimit) >= 0
    ? Math.round(Number(payload.tokenLimit))
    : 50000;
  let expiresAt = null;
  if (payload.expiresAt) {
    const ts = typeof payload.expiresAt === 'number' ? payload.expiresAt : Date.parse(String(payload.expiresAt));
    if (Number.isFinite(ts) && ts > 0) expiresAt = ts;
  }

  const now = Date.now();
  const existingIdx = vault.customAis.findIndex((c) => c.id === id);
  const record = {
    id,
    name,
    description,
    mode,
    providerChain,
    systemPrompt,
    tokenInfinite,
    tokenLimit,
    expiresAt,
    createdAt: existingIdx >= 0 ? vault.customAis[existingIdx].createdAt : now,
    updatedAt: now,
  };
  if (existingIdx >= 0) vault.customAis[existingIdx] = record;
  else vault.customAis.unshift(record);
  vault.customAis = vault.customAis.slice(0, 40);
  writeVault(vault, filePath);
  return record;
}

function deleteCustomAi(customId, filePath = getVaultFilePath()) {
  const vault = readVault(filePath);
  const before = vault.customAis.length;
  vault.customAis = vault.customAis.filter((c) => c.id !== customId);
  if (vault.customAis.length !== before) {
    writeVault(vault, filePath);
    return true;
  }
  return false;
}

function getCreatorVaultSummary(vault = readVault(), now = Date.now()) {
  const openrouterResolved = resolveProviderKey('openrouter', vault);
  const providers = FREE_PROVIDER_CATALOG.map((spec) => {
    const resolved = resolveProviderKey(spec.id, vault);
    const policy = getEffectiveProviderPolicy(spec.id, vault);
    const expired = isProviderExpired(policy, now);
    const configured = Boolean(resolved.apiKey)
      || Boolean(spec.id === 'infinall' && ((policy.customBaseUrl && policy.urlBridgeOnly) || openrouterResolved.apiKey))
      || Boolean(spec.id === 'huggingface_tts');
    const monthly = getProviderMonthlyTotals(vault, spec.id, now);
    return {
      id: spec.id,
      kind: spec.kind || 'chat',
      name: spec.name,
      badge: spec.badge,
      defaultModel: spec.defaultModel,
      models: spec.models,
      signupUrl: spec.signupUrl,
      siteUrl: policy.siteUrl || spec.defaultSiteUrl || spec.signupUrl || '',
      customBaseUrl: policy.customBaseUrl || '',
      hasCustomBaseUrl: Boolean(policy.customBaseUrl),
      configured,
      source: resolved.apiKey
        ? resolved.source
        : (spec.id === 'infinall' && openrouterResolved.apiKey ? 'openrouter-bridge' : (configured ? 'url-bridge' : null)),
      maskedHint: resolved.apiKey ? maskKeyHint(resolved.apiKey) : (spec.id === 'infinall' && openrouterResolved.apiKey ? 'Bridge' : ''),
      renovationType: spec.renovationType,
      renewsMonthly: spec.renewsMonthly,
      renewsDaily: spec.renewsDaily,
      accumulatesUnused: spec.accumulatesUnused,
      renewalSummary: spec.renewalSummary,
      rolloverPolicy: spec.rolloverPolicy,
      policy: {
        ...policy,
        expired,
      },
      totals: {
        tokensUsed: monthly.tokensUsed,
        requestsCount: monthly.requestsCount,
        activeUsers: monthly.activeUsers,
      },
    };
  });

  return {
    ok: true,
    providers,
    customAis: vault.customAis,
    liveAlert: getLiveCreatorQuotaAlert(vault, now),
    updatedAt: vault.updatedAt,
  };
}

function getLiveCreatorQuotaAlert(vault = readVault(), now = Date.now()) {
  const dt = new Date(now);
  const year = dt.getUTCFullYear();
  const monthIdx = dt.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const dayOfMonth = Math.max(1, dt.getUTCDate());
  const daysLeft = Math.max(1, daysInMonth - dayOfMonth + 1);
  const openrouterResolved = resolveProviderKey('openrouter', vault);

  const items = [];
  let highestSeverity = 'ok';
  let totalTokensMonth = 0;
  let totalRequestsMonth = 0;
  const uniqueUsers = new Set();

  for (const [uid, pMap] of Object.entries(vault.usageByUser || {})) {
    const monthKey = getCurrentMonthKey(now);
    const hasActivity = Object.values(pMap || {}).some((entry) => (!entry?.monthKey || entry.monthKey === monthKey) && (Number(entry?.tokensUsed || 0) > 0 || Number(entry?.requestsCount || 0) > 0));
    if (hasActivity) uniqueUsers.add(uid);
  }

  for (const spec of FREE_PROVIDER_CATALOG) {
    if (spec.kind === 'voice') continue;
    const resolved = resolveProviderKey(spec.id, vault);
    const policy = getEffectiveProviderPolicy(spec.id, vault);
    const configured = Boolean(resolved.apiKey)
      || Boolean(spec.id === 'infinall' && ((policy.customBaseUrl && policy.urlBridgeOnly) || openrouterResolved.apiKey));
    if (!configured && !policy.enabled) continue;

    const monthly = getProviderMonthlyTotals(vault, spec.id, now);
    totalTokensMonth += monthly.tokensUsed;
    totalRequestsMonth += monthly.requestsCount;

    const hasGlobalCap = policy.globalMonthlyInfinite === false && Number(policy.globalMonthlyLimit || 0) > 0;
    const globalLimit = hasGlobalCap ? Number(policy.globalMonthlyLimit) : null;
    const dailyRate = Math.round(monthly.tokensUsed / dayOfMonth);
    const projectedMonthEnd = Math.round(dailyRate * daysInMonth);
    const pctUsed = globalLimit ? Math.min(100, Math.round((monthly.tokensUsed / globalLimit) * 100)) : 0;
    const pctProjected = globalLimit ? Math.round((projectedMonthEnd / globalLimit) * 100) : 0;

    let severity = 'ok';
    if (globalLimit && (pctUsed >= 85 || pctProjected >= 115)) severity = 'critical';
    else if (globalLimit && (pctUsed >= 60 || pctProjected >= 90)) severity = 'warning';
    else if (!hasGlobalCap && policy.userTokenInfinite === true && monthly.activeUsers >= 3 && monthly.tokensUsed > 50000) severity = 'warning';

    if (severity === 'critical') highestSeverity = 'critical';
    else if (severity === 'warning' && highestSeverity !== 'critical') highestSeverity = 'warning';

    const remainingGlobal = globalLimit ? Math.max(0, globalLimit - monthly.tokensUsed) : null;
    const activeDenominator = Math.max(2, monthly.activeUsers || uniqueUsers.size || 2);
    const suggestedPerUserCap = remainingGlobal !== null
      ? Math.max(2000, Math.floor(remainingGlobal / activeDenominator))
      : Math.max(15000, Math.min(150000, Math.round(250000 / activeDenominator)));

    items.push({
      id: spec.id,
      name: spec.name,
      configured,
      enabled: policy.enabled !== false,
      tokensUsed: monthly.tokensUsed,
      monthlyTokensUsed: monthly.tokensUsed,
      requestsCount: monthly.requestsCount,
      activeUsers: monthly.activeUsers,
      userTokenInfinite: policy.userTokenInfinite !== false,
      userTokenLimit: policy.userTokenLimit,
      globalMonthlyInfinite: policy.globalMonthlyInfinite !== false,
      globalMonthlyLimit: globalLimit,
      pctUsed,
      monthlyPercent: pctUsed,
      dailyRate,
      dailyBurnRate: dailyRate,
      projectedMonthEnd,
      daysLeft,
      severity,
      suggestedPerUserCap,
      lastUpdatedAt: monthly.lastUpdatedAt,
    });
  }

  return {
    monthKey: getCurrentMonthKey(now),
    dayOfMonth,
    daysInMonth,
    daysLeft,
    daysRemaining: daysLeft,
    severity: highestSeverity,
    totalTokensMonth,
    totalRequestsMonth,
    totalRequests: totalRequestsMonth,
    activeUsersCount: uniqueUsers.size,
    totalActiveUsers: uniqueUsers.size,
    items,
    updatedAt: now,
  };
}

function getMemberQuotaSummary(vault = readVault(), user = null, now = Date.now()) {
  const isCreator = Accounts.isVerifiedCreatorUser(user);
  const openrouterResolved = resolveProviderKey('openrouter', vault);
  return FREE_PROVIDER_CATALOG.filter((spec) => spec.kind !== 'voice').map((spec) => {
    const resolved = resolveProviderKey(spec.id, vault);
    const policy = getEffectiveProviderPolicy(spec.id, vault);
    const usage = user?.id ? getUserProviderUsage(vault, user.id, spec.id, now) : { tokensUsed: 0, requestsCount: 0 };
    const configured = Boolean(resolved.apiKey)
      || Boolean(spec.id === 'infinall' && ((policy.customBaseUrl && policy.urlBridgeOnly) || openrouterResolved.apiKey));
    return {
      id: spec.id,
      name: spec.name,
      badge: spec.badge,
      configured,
      siteUrl: policy.siteUrl || spec.defaultSiteUrl || spec.signupUrl || '',
      enabled: Boolean(policy.enabled),
      expired: isProviderExpired(policy, now),
      tokenInfinite: isCreator || policy.userTokenInfinite === true,
      tokenLimit: isCreator || policy.userTokenInfinite === true ? null : policy.userTokenLimit,
      tokensUsed: usage.tokensUsed,
      expiresAt: policy.expiresAt,
      renovationType: spec.renovationType,
      renewsMonthly: spec.renewsMonthly,
      accumulatesUnused: spec.accumulatesUnused,
      rolloverPolicy: spec.rolloverPolicy,
    };
  });
}

module.exports = {
  FREE_PROVIDER_CATALOG,
  isSafeExternalUrl,
  getVaultFilePath,
  encryptSecret,
  decryptSecret,
  isUsableSecret,
  maskKeyHint,
  readVault,
  writeVault,
  getProviderSpec,
  resolveProviderKey,
  getEffectiveProviderPolicy,
  isProviderExpired,
  getProviderMonthlyTotals,
  getUserProviderUsage,
  checkProviderAccessForUser,
  checkCustomAiAccessForUser,
  recordProviderUsage,
  setProviderSecret,
  updateProviderPolicy,
  saveCustomAi,
  deleteCustomAi,
  getCreatorVaultSummary,
  getLiveCreatorQuotaAlert,
  getMemberQuotaSummary,
};
