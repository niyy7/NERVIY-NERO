const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Graphics = require('./graphicsCore');
const DurableState = require('./durableStateStore');

const CREATOR_EMAIL = 'fellipealvesdossantosreidelas@gmail.com';
const CREATOR_USERNAME = 'kyne_wyizard';
const CREATOR_ALIASES = [
  'kyne_wyizard',
  'cane_wyizard',
  'fllipe',
  'spekt',
  'nero',
  'soul',
  'lipex_ttrem7',
  'lipexniy7',
];
const CURRENCY_NAME = 'VEYRA';
const CURRENCY_CODE = 'VYR';
const CURRENCY_SYMBOL = 'V';

const DEFAULT_HUD_CONFIG = {
  preset: 'NEXUS',
  accentColor: '#2ac8ff',
  density: 'conforto',
  glassBlur: true,
  fxEnabled: true,
  pulseBars: true,
  uiMotionLevel: '120hz-reactive',
};

const DEFAULT_VALKYRIE_CONFIG = {
  enabled: true,
  customUrl: '',
  placement: 'banner',
  shape: 'square',
  fit: 'cover',
  scale: 100,
  brightness: 100,
  glow: 'cyan-fire',
  opacity: 0.9,
  bannerCollapsed: false,
  borderRadius: 14,
};

const DEFAULT_VOICE_CONFIG = {
  voiceEnabled: true,
  voiceStyleMode: 'current',
  rate: 0.92,
  pitch: 1.06,
};

const DEFAULT_LAUNCHER_ICON_CONFIG = {
  url: '',
  shape: 'squircle',
  bgColor: '#02050b',
  paddingPct: 8,
  updatedAt: 0,
};

const DEFAULT_USER_PREFERENCES = {
  creatorPhoto: '',
  brandEmblemUrl: '',
  appDisplayName: 'NERVIY-NERO',
  chatAssistantName: 'ORIO',
  chatAssistantAvatarUrl: '',
  interfaceMode: 'nexus',
  hudConfig: { ...DEFAULT_HUD_CONFIG },
  graphicsConfig: { ...Graphics.DEFAULT_GRAPHICS_CONFIG },
  valkyrieConfig: { ...DEFAULT_VALKYRIE_CONFIG },
  photoStyleConfig: { ...Graphics.DEFAULT_PHOTO_STYLE },
  voiceConfig: { ...DEFAULT_VOICE_CONFIG },
  launcherIconConfig: { ...DEFAULT_LAUNCHER_ICON_CONFIG },
  latencyRegionMode: 'both',
  effortAnimStyle: 'matrix',
};

const CREATOR_EXCLUSIVES = [
  { id: 'appPhotoStudio', label: 'Foto e Formato do App', desc: 'Personalização global de foto/logo da abertura e do aplicativo.' },
  { id: 'betaAdmin', label: 'Central Beta & Contas', desc: 'Aprovação de contas, convites, permissões e cotas.' },
  { id: 'arvionDev', label: 'ARVION Dev & Código Fonte', desc: 'Leitura/edição de código, testes locais e reversão.' },
  { id: 'aiBridges', label: 'Conectores ChatGPT / Claude / GitHub', desc: 'Integração com OpenAI, Anthropic e sincronização GitHub.' },
  { id: 'globalRules', label: 'Regras Globais (KlyraTalk)', desc: 'Diretrizes globais aplicadas a todos os personagens.' },
  { id: 'creatorEmblem', label: 'Emblema Exclusivo do Criador', desc: 'Insígnia e personalização visual exclusiva da conta oficial.' },
  { id: 'veyraReserve', label: 'Reserva & Emissão VEYRA', desc: 'Controle da reserva econômica e ajustes administrativos.' },
  { id: 'otaPush', label: 'Push de Atualização OTA', desc: 'Disparo de aviso de nova versão APK para usuários.' },
  { id: 'systemManager', label: 'System Manager & Rede Neural', desc: 'Diagnósticos internos, arquivos e matriz neural.' },
];

const PERMISSION_CATALOG = [
  { id: 'chat', label: 'Chat IA', group: 'IA & Comunicação', desc: 'Conversas com agentes de IA no chat principal.' },
  { id: 'klyra', label: 'KlyraTalk', group: 'IA & Comunicação', desc: 'Acesso aos personagens e galeria KlyraTalk.' },
  { id: 'flock', label: 'FLOCK & Loja', group: 'IA & Comunicação', desc: 'Comunidades FLOCK, feed social e loja em VEYRA.' },
  { id: 'globe', label: 'Globo 3D', group: '3D & Mapas', desc: 'Visualização do globo terrestre e rotas submarinas.' },
  { id: 'globeRepair', label: 'Reparo / Simulação Globo', group: '3D & Mapas', desc: 'Auto-reparo 7ms, reparo manual e simulação de rompimentos.' },
  { id: 'blenderStudio', label: 'Blender Studio 3D', group: '3D & Mapas', desc: 'Viewport Three.js, Live Build e Performance View.' },
  { id: 'maps', label: 'Google Maps', group: '3D & Mapas', desc: 'Busca de locais, rotas e mapa vetorial.' },
  { id: 'solar', label: 'Sistema Solar 3D', group: '3D & Mapas', desc: 'Simulação orbital J2000 e efemérides NASA/JPL.' },
  { id: 'minePc', label: 'Mine PC', group: 'Ferramentas & Mídia', desc: 'Cockpit 3D e comandos do Mine PC.' },
  { id: 'music', label: 'Música · SC', group: 'Ferramentas & Mídia', desc: 'Player SoundCloud, playlists e atividade musical.' },
  { id: 'vision', label: 'Visão & Tela', group: 'Ferramentas & Mídia', desc: 'Câmera OLHO e captura manual de tela.' },
  { id: 'code', label: 'Código / Luau', group: 'Ferramentas & Mídia', desc: 'Ferramentas de código Luau/JS e referências técnicas.' },
  { id: 'skills', label: 'Skills (18+5)', group: 'Ferramentas & Mídia', desc: 'Central de utilitários e habilidades do sistema.' },
  { id: 'missions', label: 'Missões & Projetos', group: 'Ferramentas & Mídia', desc: 'Projetos, missões e memórias pessoais.' },
  { id: 'integrations', label: 'Integrações', group: 'Ferramentas & Mídia', desc: 'Painel de integrações permitidas ao usuário.' },
  { id: 'vfx', label: 'VFX & Perfil', group: 'Ferramentas & Mídia', desc: 'Efeitos visuais e personalização básica do próprio perfil.' },
];

const DEFAULT_PERMISSIONS = {
  chat: true,
  klyra: true,
  flock: true,
  globe: true,
  globeRepair: true,
  blenderStudio: true,
  maps: true,
  solar: true,
  minePc: true,
  music: true,
  vision: true,
  code: true,
  skills: true,
  missions: true,
  integrations: true,
  vfx: true,
};

const DEFAULT_QUOTAS = {
  dailyAiMessages: 100,
  dailyVeyraCap: 1000,
  storageQuotaMb: 100,
};

const DEFAULT_FLOCK_COSMETICS = {
  owned: [],
  equipped: {
    avatarDecoration: null,
    profileFrame: null,
    profileEffect: null,
    animatedBanner: null,
    nameplate: null,
    profileTheme: null,
    mascot: null,
    serverDecoration: null,
    badge: null,
    reactionEffect: null,
  },
  favorites: [],
  animationMode: 'all',
};

const ALLOWED_STATUSES = ['online', 'idle', 'dnd', 'invisible'];
const ALLOWED_REGIONS = [
  'BR-Sudeste',
  'BR-Sul',
  'BR-Nordeste',
  'BR-Centro-Oeste',
  'BR-Norte',
  'América do Sul',
  'América do Norte',
  'Europa',
  'Ásia',
  'Oceania',
  'Global',
];
const EMBLEM_SHAPES = ['hex', 'shield', 'crown', 'star', 'orbit'];
const EMBLEM_SYMBOLS = ['nexus', 'crown', 'spark', 'bolt', 'infinity'];
const EMBLEM_ANIMATIONS = ['pulse', 'orbit', 'shimmer', 'none'];

const DEFAULT_CREATOR_EMBLEM = {
  shape: 'hex',
  symbol: 'crown',
  primaryColor: '#2ac8ff',
  secondaryColor: '#7c3aed',
  glow: 85,
  borderStyle: 'luminous',
  animation: 'pulse',
};

function getDataFilePath() {
  if (process.env.NEXUS_ACCOUNTS_FILE) {
    return process.env.NEXUS_ACCOUNTS_FILE;
  }
  const rootDir = path.resolve(__dirname, '..');
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const dataDir = isServerless ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(rootDir, '.data');
  return path.join(dataDir, 'nexus-accounts.json');
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isValidEmail(email) {
  const e = normalizeEmail(email);
  return e.length >= 5 && e.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

function normalizeUsername(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 24);
}

function isValidUsername(username) {
  return /^[a-z0-9][a-z0-9._-]{2,23}$/.test(String(username || ''));
}

function sanitizeText(val, maxLen = 120) {
  return String(val ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMultilineText(val, maxLen = 400) {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function isSafeImageDataUrl(url, maxChars = 12_000_000) {
  if (!url) return true;
  if (typeof url === 'object' && url !== null) {
    return isSafeImageDataUrl(url.url, maxChars);
  }
  if (typeof url !== 'string' || url.length > maxChars) return false;
  return /^data:(image\/(png|jpeg|webp|gif)|video\/(mp4|webm|quicktime));base64,[A-Za-z0-9+/]+={0,2}$/.test(url);
}

function hashPassword(password) {
  const pwd = String(password || '');
  if (pwd.length < 6 || pwd.length > 128) {
    throw new Error('A senha deve ter entre 6 e 128 caracteres.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pwd, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string' || !stored.startsWith('scrypt:')) return false;
  const parts = stored.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  const derived = crypto.scryptSync(String(password || ''), salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function ensureEconomy(store) {
  if (!store || typeof store !== 'object') return { systemReserve: 0, history: [], updatedAt: null, updatedBy: null };
  if (!store.economy || typeof store.economy !== 'object') {
    store.economy = { systemReserve: 0, history: [], updatedAt: null, updatedBy: null };
  }
  const reserveRaw = Number(store.economy.systemReserve ?? 0);
  store.economy.systemReserve = Number.isFinite(reserveRaw) && reserveRaw >= 0
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.round(reserveRaw))
    : 0;
  if (!Array.isArray(store.economy.history)) store.economy.history = [];
  return store.economy;
}

function normalizeAccountStore(parsed) {
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users)) return null;
  const store = {
    users: parsed.users,
    verificationRequests: Array.isArray(parsed.verificationRequests) ? parsed.verificationRequests : [],
    betaInvites: Array.isArray(parsed.betaInvites) ? parsed.betaInvites : [],
    economy: parsed.economy && typeof parsed.economy === 'object'
      ? parsed.economy
      : { systemReserve: 0, history: [], updatedAt: null, updatedBy: null },
  };
  ensureEconomy(store);
  return store;
}

function emptyAccountStore() {
  return {
    users: [],
    verificationRequests: [],
    betaInvites: [],
    economy: { systemReserve: 0, history: [], updatedAt: null, updatedBy: null },
  };
}

function readStore(filePath = getDataFilePath()) {
  // Inside a durable request transaction, use the request-scoped PostgreSQL snapshot.
  if (filePath === getDataFilePath()) {
    const durableStore = DurableState.readState('accounts');
    if (durableStore !== null) {
      const normalized = normalizeAccountStore(durableStore);
      if (!normalized) {
        throw new DurableState.DurableStateError(
          'DATABASE_PAYLOAD_INVALID',
          'O estado de contas persistido não possui o formato esperado.'
        );
      }
      return normalized;
    }
  }

  // Read the primary store first. A valid empty account list is different from a corrupt file.
  try {
    if (fs.existsSync(filePath)) {
      const primary = normalizeAccountStore(JSON.parse(fs.readFileSync(filePath, 'utf8')));
      if (primary) return primary;
    }
  } catch {}

  // Restore a last-known-good snapshot if the primary file is missing or malformed.
  const backupFile = path.join(path.dirname(filePath), 'nexus-accounts-backup.json');
  try {
    if (fs.existsSync(backupFile)) {
      const backupEnvelope = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
      const backupStore = normalizeAccountStore(backupEnvelope?.store || backupEnvelope);
      if (backupStore) {
        try {
          fs.mkdirSync(path.dirname(filePath), { recursive: true });
          const restorePath = `${filePath}.${process.pid}.${Date.now()}.restore.tmp`;
          fs.writeFileSync(restorePath, JSON.stringify(backupStore, null, 2), 'utf8');
          fs.renameSync(restorePath, filePath);
        } catch {}
        return backupStore;
      }
    }
  } catch {}

  return emptyAccountStore();
}

function getAuditFilePath() {
  if (process.env.NEXUS_AUDIT_LOG_FILE) return process.env.NEXUS_AUDIT_LOG_FILE;
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const dataDir = isServerless ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(path.resolve(__dirname, '..'), '.data');
  return path.join(dataDir, 'nexus-audit-log.json');
}

function writeStore(store, filePath = getDataFilePath()) {
  if (filePath === getDataFilePath() && DurableState.writeState('accounts', store)) {
    return store;
  }

  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);

  // Automatic profile snapshot on every store write for disaster recovery
  try {
    const backupFile = path.join(dir, 'nexus-accounts-backup.json');
    fs.writeFileSync(backupFile, JSON.stringify({
      backupVersion: 1,
      savedAt: Date.now(),
      iso: new Date().toISOString(),
      totalAccounts: Array.isArray(store?.users) ? store.users.length : 0,
      store,
    }, null, 2), 'utf8');
  } catch {}
}

function recordAuditEvent(payload = {}, auditFilePath = getAuditFilePath()) {
  try {
    const req = payload.req;
    const ip = req
      ? (String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || '127.0.0.1')
      : (payload.ip || '127.0.0.1');
    const userAgent = String(req?.headers?.['user-agent'] || payload.userAgent || 'Desconhecido').slice(0, 240);
    const country = String(req?.headers?.['cf-ipcountry'] || req?.headers?.['x-vercel-ip-country'] || req?.headers?.['x-country'] || payload.country || 'BR').toUpperCase();
    const region = String(req?.headers?.['x-vercel-ip-country-region'] || req?.headers?.['x-region'] || payload.region || 'Desconhecido');
    const city = String(req?.headers?.['x-vercel-ip-city'] || req?.headers?.['x-city'] || payload.city || 'Desconhecida');

    const entry = {
      id: `aud_${crypto.randomBytes(6).toString('hex')}`,
      timestamp: Date.now(),
      iso: new Date().toISOString(),
      action: String(payload.action || 'access').slice(0, 48),
      userId: payload.user?.id || payload.userId || 'anon',
      username: payload.user?.username || payload.username || 'anon',
      email: payload.user?.email || payload.email || 'anon',
      displayName: payload.user?.displayName || payload.displayName || '',
      role: payload.user?.role || payload.role || 'member',
      ip,
      geo: {
        country,
        region,
        city,
        summary: `${city !== 'Desconhecida' ? `${city}, ` : ''}${region} (${country})`,
      },
      userAgent,
      platform: /android/i.test(userAgent) ? 'Android APK / WebView' : (/iphone|ipad/i.test(userAgent) ? 'iOS Mobile' : (/windows/i.test(userAgent) ? 'Windows PC' : (/mac/i.test(userAgent) ? 'macOS PC' : 'Navegador Web'))),
      detail: String(payload.detail || '').slice(0, 240),
    };

    let list = [];
    if (fs.existsSync(auditFilePath)) {
      try { list = JSON.parse(fs.readFileSync(auditFilePath, 'utf8')); } catch { list = []; }
    }
    if (!Array.isArray(list)) list = [];
    list.unshift(entry);
    if (list.length > 2000) list = list.slice(0, 2000);

    const dir = path.dirname(auditFilePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(auditFilePath, JSON.stringify(list, null, 2), 'utf8');
    return entry;
  } catch {
    return null;
  }
}

function readAuditLogs(limit = 100, auditFilePath = getAuditFilePath()) {
  try {
    if (!fs.existsSync(auditFilePath)) return [];
    const list = JSON.parse(fs.readFileSync(auditFilePath, 'utf8'));
    return Array.isArray(list) ? list.slice(0, Math.min(1000, Math.max(1, limit))) : [];
  } catch {
    return [];
  }
}

function exportAuditReport(filterUserId = null, auditFilePath = getAuditFilePath()) {
  const logs = readAuditLogs(2000, auditFilePath);
  const filtered = filterUserId ? logs.filter((l) => l.userId === filterUserId || l.username === filterUserId) : logs;
  return {
    title: 'NERVIY-NERO — Relatório de Auditoria e Conformidade Legal',
    generatedAt: new Date().toISOString(),
    creatorTarget: '@kyne_wyizard (fellipealvesdossantosreidelas@gmail.com)',
    totalEntries: filtered.length,
    entries: filtered,
  };
}

function createProfilesBackupSnapshot(store, note = 'Backup automático') {
  const dir = path.dirname(getDataFilePath());
  const backupFile = path.join(dir, 'nexus-accounts-backup.json');
  const timestamp = Date.now();
  const snapshot = {
    backupVersion: 1,
    timestamp,
    iso: new Date(timestamp).toISOString(),
    note,
    totalAccounts: Array.isArray(store?.users) ? store.users.length : 0,
    store,
  };
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(backupFile, JSON.stringify(snapshot, null, 2), 'utf8');
    return { ok: true, timestamp, totalAccounts: snapshot.totalAccounts, backupFile };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function isVerifiedCreatorUser(user) {
  if (!user) return false;
  const isCreatorEmail = normalizeEmail(user.email) === CREATOR_EMAIL;
  const isCreatorHandle = CREATOR_ALIASES.includes(String(user.username || '').toLowerCase());
  return (
    (user.role === 'creator' || user.isCreator === true)
    && isCreatorEmail
    && user.emailVerified === true
  );
}

function isAdultVerifiedUser(user) {
  if (!user) return false;
  if (isVerifiedCreatorUser(user)) return true;
  return user.adultVerified === true;
}

function sanitizePermissions(raw = {}, isCreator = false) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const key of Object.keys(DEFAULT_PERMISSIONS)) {
    out[key] = isCreator ? true : (src[key] === undefined ? DEFAULT_PERMISSIONS[key] : Boolean(src[key]));
  }
  for (const ex of CREATOR_EXCLUSIVES) {
    out[ex.id] = Boolean(isCreator);
  }
  return out;
}

function hasUserPermission(user, permKey) {
  if (!permKey) return true;
  if (isVerifiedCreatorUser(user)) return true;
  if (CREATOR_EXCLUSIVES.some((ex) => ex.id === permKey)) return false;
  if (user && user.permissions && user.permissions[permKey] === false) return false;
  return true;
}

function enforceRoleIntegrity(user) {
  const copy = { ...user };
  const verifiedCreator = normalizeEmail(copy.email) === CREATOR_EMAIL && copy.emailVerified === true;
  if (verifiedCreator) {
    copy.role = 'creator';
    copy.verified = true;
    copy.adultVerified = true;
    if (!Array.isArray(copy.badges)) copy.badges = [];
    if (!copy.badges.includes('criador')) copy.badges.unshift('criador');
    if (!copy.badges.includes('verified')) copy.badges.push('verified');
    if (!copy.creatorEmblem || typeof copy.creatorEmblem !== 'object') {
      copy.creatorEmblem = { ...DEFAULT_CREATOR_EMBLEM };
    }
    copy.permissions = sanitizePermissions(copy.permissions, true);
  } else {
    if (copy.role === 'creator') copy.role = 'member';
    copy.adultVerified = copy.adultVerified === true;
    if (Array.isArray(copy.badges)) {
      copy.badges = copy.badges.filter((b) => b !== 'criador');
    } else {
      copy.badges = [];
    }
    copy.creatorEmblem = null;
    copy.permissions = sanitizePermissions(copy.permissions, false);
    if (!copy.verified && copy.badges.includes('verified')) {
      copy.badges = copy.badges.filter((b) => b !== 'verified');
    }
  }
  return copy;
}

function sanitizeColorHex(val, fallback) {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
}

function sanitizeCreatorEmblem(patch, current = DEFAULT_CREATOR_EMBLEM) {
  const cur = { ...DEFAULT_CREATOR_EMBLEM, ...(current || {}) };
  const shape = EMBLEM_SHAPES.includes(patch?.shape) ? patch.shape : cur.shape;
  const symbol = EMBLEM_SYMBOLS.includes(patch?.symbol) ? patch.symbol : cur.symbol;
  const animation = EMBLEM_ANIMATIONS.includes(patch?.animation) ? patch.animation : cur.animation;
  const borderStyle = ['luminous', 'chrome', 'neon', 'obsidian'].includes(patch?.borderStyle)
    ? patch.borderStyle
    : cur.borderStyle;
  const glowRaw = Number(patch?.glow ?? cur.glow);
  const glow = Number.isFinite(glowRaw) ? Math.max(0, Math.min(100, Math.round(glowRaw))) : cur.glow;

  return {
    shape,
    symbol,
    primaryColor: sanitizeColorHex(patch?.primaryColor, cur.primaryColor),
    secondaryColor: sanitizeColorHex(patch?.secondaryColor, cur.secondaryColor),
    glow,
    borderStyle,
    animation,
  };
}

function sanitizeHudConfig(patch = {}, current = DEFAULT_HUD_CONFIG) {
  const cur = { ...DEFAULT_HUD_CONFIG, ...(current && typeof current === 'object' ? current : {}) };
  const p = patch && typeof patch === 'object' ? patch : {};
  const preset = ['NEXUS', 'ORION', 'STEALTH', 'SOLAR', 'CUSTOM'].includes(String(p.preset || '').toUpperCase())
    ? String(p.preset).toUpperCase()
    : cur.preset;
  const density = ['compacto', 'conforto', 'padrao', 'compact', 'confortavel'].includes(p.density) ? p.density : cur.density;
  const allowedMotion = ['120hz-reactive', 'balanced', 'minimal'];
  const uiMotionLevel = allowedMotion.includes(p.uiMotionLevel)
    ? p.uiMotionLevel
    : (allowedMotion.includes(cur.uiMotionLevel) ? cur.uiMotionLevel : '120hz-reactive');
  return {
    ...cur,
    preset,
    accentColor: sanitizeColorHex(p.accentColor, cur.accentColor),
    density,
    glassBlur: p.glassBlur !== undefined ? Boolean(p.glassBlur) : cur.glassBlur !== false,
    fxEnabled: p.fxEnabled !== undefined ? Boolean(p.fxEnabled) : cur.fxEnabled !== false,
    pulseBars: p.pulseBars !== undefined ? Boolean(p.pulseBars) : cur.pulseBars !== false,
    uiMotionLevel,
    ...(p.cinemaMode !== undefined ? { cinemaMode: Boolean(p.cinemaMode) } : {}),
    ...(p.clock !== undefined ? { clock: Boolean(p.clock) } : {}),
    ...(p.agents !== undefined ? { agents: Boolean(p.agents) } : {}),
    ...(p.score !== undefined ? { score: Boolean(p.score) } : {}),
    ...(p.quickDock !== undefined ? { quickDock: Boolean(p.quickDock) } : {}),
    ...(typeof p.visualQuality === 'string' ? { visualQuality: sanitizeText(p.visualQuality, 16) } : {}),
    ...(typeof p.chatEnvMode === 'string' ? { chatEnvMode: sanitizeText(p.chatEnvMode, 24) } : {}),
  };
}

function sanitizeValkyrieConfig(patch = {}, current = DEFAULT_VALKYRIE_CONFIG) {
  const cur = { ...DEFAULT_VALKYRIE_CONFIG, ...(current && typeof current === 'object' ? current : {}) };
  const p = patch && typeof patch === 'object' ? patch : {};
  let customUrl = cur.customUrl || '';
  if (p.customUrl !== undefined) {
    if (p.customUrl === '' || p.customUrl === null) customUrl = '';
    else if (typeof p.customUrl === 'string' && (p.customUrl.startsWith('/public/') || isSafeImageDataUrl(p.customUrl))) {
      customUrl = p.customUrl;
    }
  }
  const allowedPlacements = ['banner', 'wallpaper', 'all', 'icon-only', 'hidden'];
  const placement = allowedPlacements.includes(p.placement)
    ? p.placement
    : (allowedPlacements.includes(cur.placement) ? cur.placement : 'banner');
  const shape = ['square', 'circle', 'banner', 'portrait', '16:9', '3:4'].includes(p.shape)
    ? p.shape
    : (['square', 'circle', 'banner', 'portrait', '16:9', '3:4'].includes(cur.shape) ? cur.shape : 'square');
  const fit = ['cover', 'contain', 'fill'].includes(p.fit)
    ? p.fit
    : (['cover', 'contain', 'fill'].includes(cur.fit) ? cur.fit : 'cover');
  const scaleRaw = Number(p.scale ?? cur.scale);
  const scale = Number.isFinite(scaleRaw) ? Math.max(50, Math.min(260, Math.round(scaleRaw))) : cur.scale;
  const brightRaw = Number(p.brightness ?? cur.brightness);
  const brightness = Number.isFinite(brightRaw) ? Math.max(50, Math.min(180, Math.round(brightRaw))) : cur.brightness;
  const radiusRaw = Number(p.borderRadius ?? cur.borderRadius);
  const borderRadius = Number.isFinite(radiusRaw) ? Math.max(0, Math.min(50, Math.round(radiusRaw))) : cur.borderRadius;
  const opacityRaw = Number(p.opacity ?? cur.opacity);
  const opacity = Number.isFinite(opacityRaw) ? Number(Math.max(0.2, Math.min(1, opacityRaw)).toFixed(2)) : 0.9;
  const allowedGlows = ['cyan-fire', 'purple-arise', 'subtle', 'none'];
  const normalizeGlow = (val, fallback = 'cyan-fire') => {
    if (typeof val === 'string' && allowedGlows.includes(val)) return val;
    if (val === true) return 'cyan-fire';
    if (val === false) return 'none';
    return fallback;
  };
  const glow = normalizeGlow(p.glow, normalizeGlow(cur.glow, 'cyan-fire'));
  const bannerCollapsed = p.bannerCollapsed !== undefined ? Boolean(p.bannerCollapsed) : Boolean(cur.bannerCollapsed);

  return {
    enabled: p.enabled !== undefined ? Boolean(p.enabled) : cur.enabled !== false,
    customUrl,
    placement,
    shape,
    fit,
    scale,
    brightness,
    glow,
    opacity,
    bannerCollapsed,
    borderRadius,
  };
}

function sanitizeVoiceConfig(patch = {}, current = DEFAULT_VOICE_CONFIG) {
  const cur = { ...DEFAULT_VOICE_CONFIG, ...(current && typeof current === 'object' ? current : {}) };
  const p = patch && typeof patch === 'object' ? patch : {};
  const rateRaw = Number(p.rate ?? cur.rate);
  const pitchRaw = Number(p.pitch ?? cur.pitch);
  const voiceStyleMode = p.voiceStyleMode === 'cloned'
    ? 'cloned'
    : (p.voiceStyleMode === 'current'
      ? 'current'
      : (cur.voiceStyleMode === 'cloned' ? 'cloned' : 'current'));
  return {
    voiceEnabled: p.voiceEnabled !== undefined ? Boolean(p.voiceEnabled) : Boolean(cur.voiceEnabled),
    voiceStyleMode,
    rate: Number.isFinite(rateRaw) ? Number(Math.max(0.6, Math.min(1.8, rateRaw)).toFixed(2)) : cur.rate,
    pitch: Number.isFinite(pitchRaw) ? Number(Math.max(0.6, Math.min(1.6, pitchRaw)).toFixed(2)) : cur.pitch,
  };
}

function sanitizeLauncherIconConfig(patch = {}, current = DEFAULT_LAUNCHER_ICON_CONFIG) {
  const cur = { ...DEFAULT_LAUNCHER_ICON_CONFIG, ...(current && typeof current === 'object' ? current : {}) };
  const p = patch && typeof patch === 'object' ? patch : {};
  let url = typeof cur.url === 'string' ? cur.url : '';
  if (p.url !== undefined) {
    if (p.url === '' || p.url === null) {
      url = '';
    } else if (
      typeof p.url === 'string'
      && (p.url.startsWith('/public/') || p.url.startsWith('/assets/') || isSafeImageDataUrl(p.url, 4_500_000) || /^https?:\/\//i.test(p.url))
    ) {
      url = p.url;
    }
  }
  const allowedShapes = ['squircle', 'circle', 'rounded', 'full'];
  const shape = allowedShapes.includes(p.shape)
    ? p.shape
    : (allowedShapes.includes(cur.shape) ? cur.shape : 'squircle');
  const bgColor = sanitizeColorHex(p.bgColor, cur.bgColor || '#02050b');
  const padRaw = Number(p.paddingPct ?? cur.paddingPct ?? 8);
  const paddingPct = Number.isFinite(padRaw) ? Math.max(0, Math.min(30, Math.round(padRaw))) : 8;
  const updatedAt = Number(p.updatedAt ?? cur.updatedAt ?? 0) || 0;
  return { url, shape, bgColor, paddingPct, updatedAt };
}

function sanitizePreferences(patch = {}, current = DEFAULT_USER_PREFERENCES) {
  const cur = current && typeof current === 'object' ? current : DEFAULT_USER_PREFERENCES;
  const p = patch && typeof patch === 'object' ? patch : {};
  let creatorPhoto = typeof cur.creatorPhoto === 'string' ? cur.creatorPhoto : '';
  if (p.creatorPhoto !== undefined) {
    if (p.creatorPhoto === '' || p.creatorPhoto === null) creatorPhoto = '';
    else if (typeof p.creatorPhoto === 'string' && (p.creatorPhoto.startsWith('/public/') || isSafeImageDataUrl(p.creatorPhoto))) {
      creatorPhoto = p.creatorPhoto;
    }
  }
  let brandEmblemUrl = typeof cur.brandEmblemUrl === 'string' ? cur.brandEmblemUrl : '';
  if (p.brandEmblemUrl !== undefined) {
    if (p.brandEmblemUrl === '' || p.brandEmblemUrl === null) brandEmblemUrl = '';
    else if (typeof p.brandEmblemUrl === 'string' && (p.brandEmblemUrl.startsWith('/public/') || p.brandEmblemUrl.startsWith('/assets/') || isSafeImageDataUrl(p.brandEmblemUrl) || /^https?:\/\//i.test(p.brandEmblemUrl))) {
      brandEmblemUrl = p.brandEmblemUrl;
    }
  }
  let chatAssistantAvatarUrl = typeof cur.chatAssistantAvatarUrl === 'string' ? cur.chatAssistantAvatarUrl : '';
  if (p.chatAssistantAvatarUrl !== undefined) {
    if (p.chatAssistantAvatarUrl === '' || p.chatAssistantAvatarUrl === null) chatAssistantAvatarUrl = '';
    else if (typeof p.chatAssistantAvatarUrl === 'string' && (p.chatAssistantAvatarUrl.startsWith('/public/') || p.chatAssistantAvatarUrl.startsWith('/assets/') || isSafeImageDataUrl(p.chatAssistantAvatarUrl, 4_500_000) || /^https?:\/\//i.test(p.chatAssistantAvatarUrl))) {
      chatAssistantAvatarUrl = p.chatAssistantAvatarUrl;
    }
  }
  const appDisplayName = sanitizeText(p.appDisplayName ?? cur.appDisplayName ?? 'NERVIY-NERO', 36) || 'NERVIY-NERO';
  const chatAssistantName = sanitizeText(p.chatAssistantName ?? cur.chatAssistantName ?? 'ORIO', 16) || 'ORIO';

  const interfaceMode = p.interfaceMode === 'flock'
    ? 'flock'
    : (p.interfaceMode === 'nexus' ? 'nexus' : (cur.interfaceMode === 'flock' ? 'flock' : 'nexus'));

  const latencyRegionMode = ['both', 'sp', 'us'].includes(p.latencyRegionMode)
    ? p.latencyRegionMode
    : (['both', 'sp', 'us'].includes(cur.latencyRegionMode) ? cur.latencyRegionMode : 'both');
  const effortAnimStyle = ['matrix', 'slider', 'dial'].includes(p.effortAnimStyle)
    ? p.effortAnimStyle
    : (['matrix', 'slider', 'dial'].includes(cur.effortAnimStyle) ? cur.effortAnimStyle : 'matrix');

  return {
    creatorPhoto,
    brandEmblemUrl,
    appDisplayName,
    chatAssistantName,
    chatAssistantAvatarUrl,
    interfaceMode,
    hudConfig: sanitizeHudConfig(p.hudConfig, cur.hudConfig),
    graphicsConfig: Graphics.normalizeGraphicsConfig({ ...(cur.graphicsConfig || {}), ...(p.graphicsConfig || {}) }),
    valkyrieConfig: sanitizeValkyrieConfig(p.valkyrieConfig, cur.valkyrieConfig),
    photoStyleConfig: Graphics.normalizePhotoStyle({ ...(cur.photoStyleConfig || {}), ...(p.photoStyleConfig || {}) }),
    voiceConfig: sanitizeVoiceConfig(p.voiceConfig, cur.voiceConfig),
    launcherIconConfig: sanitizeLauncherIconConfig(p.launcherIconConfig, cur.launcherIconConfig),
    latencyRegionMode,
    effortAnimStyle,
  };
}

function sanitizeFlockCosmetics(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const owned = Array.isArray(src.owned)
    ? [...new Set(src.owned.map((id) => sanitizeText(id, 64)).filter(Boolean))]
    : [];
  const favorites = Array.isArray(src.favorites)
    ? [...new Set(src.favorites.map((id) => sanitizeText(id, 64)).filter(Boolean))]
    : [];
  const eq = src.equipped && typeof src.equipped === 'object' ? src.equipped : {};
  const slots = Object.keys(DEFAULT_FLOCK_COSMETICS.equipped);
  const equipped = {};
  for (const slot of slots) {
    const val = eq[slot] ? sanitizeText(eq[slot], 64) : null;
    equipped[slot] = val && (owned.length === 0 || owned.includes(val)) ? val : null;
  }
  const animationMode = ['all', 'reduced', 'off'].includes(src.animationMode) ? src.animationMode : 'all';
  return { owned, equipped, favorites, animationMode };
}

function ensureUserVeyra(user) {
  if (!user.veyra || typeof user.veyra !== 'object') {
    user.veyra = { balance: 0, ledger: [] };
  }
  const bal = Number(user.veyra.balance ?? 0);
  user.veyra.balance = Number.isFinite(bal) && bal >= 0 ? Math.min(Number.MAX_SAFE_INTEGER, Math.round(bal)) : 0;
  if (!Array.isArray(user.veyra.ledger)) user.veyra.ledger = [];
  return user.veyra;
}

function parseExactIntegerAmount(rawValue, { allowZero = false } = {}) {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return { ok: false, error: 'Informe uma quantidade válida de VEYRA.' };
  }
  const str = String(rawValue).trim();
  if (!/^\d+$/.test(str)) {
    return { ok: false, error: 'Use apenas números inteiros não negativos para a quantidade de VEYRA.' };
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || (!allowZero && num <= 0) || num < 0) {
    return {
      ok: false,
      error: allowZero
        ? `Quantidade de VEYRA inválida (use um inteiro entre 0 e ${Number.MAX_SAFE_INTEGER.toLocaleString('pt-BR')}).`
        : `Quantidade de VEYRA inválida (use um inteiro positivo até ${Number.MAX_SAFE_INTEGER.toLocaleString('pt-BR')}).`,
    };
  }
  return { ok: true, value: num };
}

function creditVeyra(user, amount, reason, idempotencyKey) {
  const numericAmount = Math.round(Number(amount || 0));
  if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 50_000) {
    return { credited: false, reason: 'Quantidade de VEYRA inválida.' };
  }
  const veyra = ensureUserVeyra(user);
  if (idempotencyKey && veyra.ledger.some((tx) => tx.idempotencyKey === idempotencyKey)) {
    return { credited: false, duplicate: true, balance: veyra.balance };
  }
  veyra.balance = Math.max(0, Number(veyra.balance || 0) + numericAmount);
  veyra.ledger.unshift({
    id: `tx_${crypto.randomBytes(6).toString('hex')}`,
    type: 'credit',
    amount: numericAmount,
    balanceAfter: veyra.balance,
    currency: CURRENCY_CODE,
    reason: sanitizeText(reason, 140),
    idempotencyKey: idempotencyKey || null,
    at: Date.now(),
  });
  veyra.ledger = veyra.ledger.slice(0, 60);
  return { credited: true, balance: veyra.balance };
}

function spendVeyra(user, amount, reason, idempotencyKey) {
  const numericAmount = Math.round(Number(amount || 0));
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return { success: false, reason: 'Quantidade de VEYRA inválida.' };
  }
  const veyra = ensureUserVeyra(user);
  if (veyra.balance < numericAmount) {
    return { success: false, reason: 'Saldo insuficiente de VEYRA.' };
  }
  if (idempotencyKey && veyra.ledger.some((tx) => tx.idempotencyKey === idempotencyKey)) {
    return { success: false, duplicate: true, balance: veyra.balance };
  }
  veyra.balance = Math.max(0, Number(veyra.balance || 0) - numericAmount);
  veyra.ledger.unshift({
    id: `tx_${crypto.randomBytes(6).toString('hex')}`,
    type: 'debit',
    amount: -numericAmount,
    balanceAfter: veyra.balance,
    currency: CURRENCY_CODE,
    reason: sanitizeText(reason, 140),
    idempotencyKey: idempotencyKey || null,
    at: Date.now(),
  });
  veyra.ledger = veyra.ledger.slice(0, 60);
  return { success: true, balance: veyra.balance };
}

function getEconomySummary(store) {
  const economy = ensureEconomy(store);
  const users = Array.isArray(store?.users) ? store.users : [];
  let totalCirculating = 0;
  for (const u of users) {
    totalCirculating += Math.max(0, Math.round(Number(u?.veyra?.balance || 0)));
  }
  return {
    currencyName: CURRENCY_NAME,
    currencyCode: CURRENCY_CODE,
    currencySymbol: CURRENCY_SYMBOL,
    systemReserve: economy.systemReserve,
    totalCirculating,
    totalPlayers: users.length,
    updatedAt: economy.updatedAt || null,
    updatedBy: economy.updatedBy || null,
    history: economy.history.slice(0, 40),
  };
}

function findUserByIdentifier(store, identifier) {
  const raw = String(identifier || '').trim();
  if (!raw) return null;
  const users = Array.isArray(store?.users) ? store.users : [];
  const exactId = users.find((u) => u.id === raw);
  if (exactId) return exactId;
  const cleanHandle = normalizeUsername(raw.replace(/^@/, ''));
  if (!cleanHandle) return null;
  return users.find((u) => u.username === cleanHandle) || null;
}

function searchPlayers(store, query = '', options = {}) {
  const users = Array.isArray(store?.users) ? store.users : [];
  const qRaw = String(query || '').trim().toLowerCase();
  const qNoAt = qRaw.replace(/^@/, '');
  const limit = Math.max(1, Math.min(50, Number(options.limit || 20)));
  const excludeUserId = options.excludeUserId || null;

  const filtered = users
    .map((u) => enforceRoleIntegrity(u))
    .filter((u) => !excludeUserId || u.id !== excludeUserId)
    .filter((u) => {
      if (!qRaw) return true;
      const idMatch = String(u.id || '').toLowerCase().includes(qRaw);
      const userMatch = String(u.username || '').toLowerCase().includes(qNoAt);
      const nameMatch = String(u.displayName || '').toLowerCase().includes(qRaw);
      return idMatch || userMatch || nameMatch;
    })
    .sort((a, b) => {
      if (qNoAt) {
        const aExact = a.username === qNoAt || a.id === qRaw ? 1 : 0;
        const bExact = b.username === qNoAt || b.id === qRaw ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
      }
      return (b.veyra?.balance || 0) - (a.veyra?.balance || 0);
    })
    .slice(0, limit);

  return filtered.map((u) => {
    const pub = toPublicProfile(u);
    return {
      id: pub.id,
      username: pub.username,
      displayName: pub.displayName,
      avatar: pub.avatar,
      role: pub.role,
      isCreator: pub.isCreator,
      verified: pub.verified,
      veyraBalance: pub.veyraBalance,
    };
  });
}

function adminSetVeyraBalance(store, adminUser, payload = {}) {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: somente administradores autorizados (Criador verificado) podem gerenciar reservas e saldos VEYRA.');
  }
  const economy = ensureEconomy(store);
  const parsedAmount = parseExactIntegerAmount(payload.amount, { allowZero: true });
  if (!parsedAmount.ok) {
    throw new Error(parsedAmount.error);
  }
  const targetAmount = parsedAmount.value;
  const reason = sanitizeText(payload.reason || '', 140);
  const targetType = String(payload.target || 'system').trim();
  const now = Date.now();

  if (targetType === 'system') {
    const prevReserve = economy.systemReserve;
    economy.systemReserve = targetAmount;
    economy.updatedAt = now;
    economy.updatedBy = adminUser.username;
    const entry = {
      id: `eco_${crypto.randomBytes(6).toString('hex')}`,
      type: 'system_reserve_set',
      currency: CURRENCY_CODE,
      previousAmount: prevReserve,
      newAmount: targetAmount,
      delta: targetAmount - prevReserve,
      actorId: adminUser.id,
      actorUsername: adminUser.username,
      reason: reason || `Reserva do sistema definida manualmente para ${targetAmount.toLocaleString('pt-BR')} V`,
      at: now,
    };
    economy.history.unshift(entry);
    economy.history = economy.history.slice(0, 80);

    const adminInStore = store.users.find((u) => u.id === adminUser.id);
    if (adminInStore) {
      appendSecurityEvent(adminInStore, 'Reserva VEYRA ajustada', `${prevReserve.toLocaleString('pt-BR')} → ${targetAmount.toLocaleString('pt-BR')} V`);
      adminInStore.updatedAt = now;
    }

    return {
      target: 'system',
      entry,
      economy: getEconomySummary(store),
      targetProfile: null,
    };
  }

  const targetIdentifier = targetType === 'self' ? adminUser.id : (payload.targetUserId || targetType);
  const targetUser = findUserByIdentifier(store, targetIdentifier);
  if (!targetUser) {
    throw new Error('Jogador alvo não encontrado.');
  }

  const veyra = ensureUserVeyra(targetUser);
  const prevBalance = veyra.balance;
  const delta = targetAmount - prevBalance;
  veyra.balance = targetAmount;
  veyra.ledger.unshift({
    id: `tx_${crypto.randomBytes(6).toString('hex')}`,
    type: 'admin_set',
    amount: delta,
    balanceAfter: targetAmount,
    currency: CURRENCY_CODE,
    reason: reason || `Definição administrativa de saldo (${prevBalance.toLocaleString('pt-BR')} → ${targetAmount.toLocaleString('pt-BR')} V)`,
    actorId: adminUser.id,
    actorUsername: adminUser.username,
    at: now,
  });
  veyra.ledger = veyra.ledger.slice(0, 60);
  targetUser.updatedAt = now;
  appendSecurityEvent(targetUser, 'Saldo VEYRA definido pelo Admin', `${prevBalance.toLocaleString('pt-BR')} → ${targetAmount.toLocaleString('pt-BR')} V`);

  const entry = {
    id: `eco_${crypto.randomBytes(6).toString('hex')}`,
    type: 'player_balance_set',
    currency: CURRENCY_CODE,
    targetUserId: targetUser.id,
    targetUsername: targetUser.username,
    previousAmount: prevBalance,
    newAmount: targetAmount,
    delta,
    actorId: adminUser.id,
    actorUsername: adminUser.username,
    reason: reason || `Saldo de @${targetUser.username} definido para ${targetAmount.toLocaleString('pt-BR')} V`,
    at: now,
  };
  economy.history.unshift(entry);
  economy.history = economy.history.slice(0, 80);
  economy.updatedAt = now;
  economy.updatedBy = adminUser.username;

  return {
    target: 'player',
    entry,
    economy: getEconomySummary(store),
    targetProfile: toPublicProfile(targetUser),
  };
}

function transferVeyra(store, actorUser, payload = {}) {
  if (!isVerifiedCreatorUser(actorUser)) {
    throw new Error('Acesso negado: somente administradores autorizados (Criador verificado) podem realizar transferências administrativas de VEYRA.');
  }
  const economy = ensureEconomy(store);
  const parsedAmount = parseExactIntegerAmount(payload.amount, { allowZero: false });
  if (!parsedAmount.ok) {
    throw new Error(parsedAmount.error);
  }
  const amount = parsedAmount.value;
  const source = payload.source === 'system' ? 'system' : 'wallet';
  const note = sanitizeText(payload.note || '', 140);
  const recipientQuery = payload.toUserId || payload.recipient || '';
  const recipient = findUserByIdentifier(store, recipientQuery);
  if (!recipient) {
    throw new Error('Jogador destinatário não encontrado.');
  }

  const sender = store.users.find((u) => u.id === actorUser.id);
  if (!sender) {
    throw new Error('Conta remetente não encontrada.');
  }

  const now = Date.now();
  const recipientVeyra = ensureUserVeyra(recipient);

  if (source === 'wallet') {
    if (sender.id === recipient.id) {
      throw new Error('Não é possível transferir VEYRA para sua própria carteira pela mesma origem.');
    }
    const senderVeyra = ensureUserVeyra(sender);
    if (senderVeyra.balance < amount) {
      throw new Error(`Saldo VEYRA insuficiente na carteira (${senderVeyra.balance.toLocaleString('pt-BR')} V disponíveis).`);
    }
    const nextSenderBal = senderVeyra.balance - amount;
    const nextRecipientBal = recipientVeyra.balance + amount;
    if (!Number.isSafeInteger(nextRecipientBal)) {
      throw new Error('O saldo do destinatário excederia o limite inteiro seguro.');
    }
    senderVeyra.balance = nextSenderBal;
    recipientVeyra.balance = nextRecipientBal;

    senderVeyra.ledger.unshift({
      id: `tx_${crypto.randomBytes(6).toString('hex')}`,
      type: 'transfer_out',
      amount: -amount,
      balanceAfter: nextSenderBal,
      currency: CURRENCY_CODE,
      counterpartyId: recipient.id,
      counterpartyUsername: recipient.username,
      reason: note
        ? `Envio para @${recipient.username}: ${note}`
        : `Transferência VEYRA para @${recipient.username}`,
      at: now,
    });
    senderVeyra.ledger = senderVeyra.ledger.slice(0, 60);

    recipientVeyra.ledger.unshift({
      id: `tx_${crypto.randomBytes(6).toString('hex')}`,
      type: 'transfer_in',
      amount,
      balanceAfter: nextRecipientBal,
      currency: CURRENCY_CODE,
      counterpartyId: sender.id,
      counterpartyUsername: sender.username,
      reason: note
        ? `Recebido de @${sender.username}: ${note}`
        : `Transferência VEYRA recebida de @${sender.username}`,
      at: now,
    });
    recipientVeyra.ledger = recipientVeyra.ledger.slice(0, 60);

    sender.updatedAt = now;
    recipient.updatedAt = now;
    appendSecurityEvent(sender, 'Transferência VEYRA enviada', `${amount.toLocaleString('pt-BR')} V → @${recipient.username}`);
    appendSecurityEvent(recipient, 'Transferência VEYRA recebida', `${amount.toLocaleString('pt-BR')} V ← @${sender.username}`);
  } else {
    if (economy.systemReserve < amount) {
      throw new Error(`Reserva do sistema insuficiente (${economy.systemReserve.toLocaleString('pt-BR')} V disponíveis). Defina mais VEYRA na reserva antes de enviar.`);
    }
    const nextRecipientBal = recipientVeyra.balance + amount;
    if (!Number.isSafeInteger(nextRecipientBal)) {
      throw new Error('O saldo do destinatário excederia o limite inteiro seguro.');
    }
    economy.systemReserve -= amount;
    recipientVeyra.balance = nextRecipientBal;

    recipientVeyra.ledger.unshift({
      id: `tx_${crypto.randomBytes(6).toString('hex')}`,
      type: 'transfer_in',
      amount,
      balanceAfter: nextRecipientBal,
      currency: CURRENCY_CODE,
      counterpartyId: 'system',
      counterpartyUsername: 'sistema',
      reason: note
        ? `Atribuição da Reserva do Sistema: ${note}`
        : 'Atribuição direta da Reserva do Sistema (Admin)',
      at: now,
    });
    recipientVeyra.ledger = recipientVeyra.ledger.slice(0, 60);
    recipient.updatedAt = now;
    appendSecurityEvent(sender, 'Distribuição da Reserva VEYRA', `${amount.toLocaleString('pt-BR')} V → @${recipient.username}`);
    appendSecurityEvent(recipient, 'VEYRA atribuído pelo Sistema', `+${amount.toLocaleString('pt-BR')} V`);
  }

  const entry = {
    id: `eco_${crypto.randomBytes(6).toString('hex')}`,
    type: 'transfer',
    source,
    currency: CURRENCY_CODE,
    fromUserId: source === 'system' ? 'system' : sender.id,
    fromUsername: source === 'system' ? 'Reserva do Sistema' : sender.username,
    toUserId: recipient.id,
    toUsername: recipient.username,
    amount,
    note,
    actorId: sender.id,
    actorUsername: sender.username,
    at: now,
  };
  economy.history.unshift(entry);
  economy.history = economy.history.slice(0, 80);
  economy.updatedAt = now;
  economy.updatedBy = sender.username;

  return {
    entry,
    economy: getEconomySummary(store),
    sender: toPrivateProfile(sender),
    recipient: toPublicProfile(recipient),
  };
}

function toPublicProfile(user) {
  const clean = enforceRoleIntegrity(user);
  const priv = clean.privacy || {};
  const isCreator = isVerifiedCreatorUser(clean);
  const showStatus = priv.showStatus !== false;
  const showRegion = priv.showRegion !== false;
  const showLinked = priv.showLinked !== false;

  const linkedList = showLinked && clean.linkedProviders
    ? Object.keys(clean.linkedProviders).filter((k) => Boolean(clean.linkedProviders[k]))
    : [];

  const avatarObj = typeof clean.avatar === 'object' && clean.avatar !== null
    ? {
        url: clean.avatar.url || '',
        posX: Number(clean.avatar.posX ?? 50),
        posY: Number(clean.avatar.posY ?? 50),
        scale: Number(clean.avatar.scale ?? 100),
      }
    : {
        url: typeof clean.avatar === 'string' ? clean.avatar : '',
        posX: 50,
        posY: 50,
        scale: 100,
      };

  const bannerObj = typeof clean.banner === 'object' && clean.banner !== null
    ? {
        url: clean.banner.url || '',
        posX: Number(clean.banner.posX ?? 50),
        posY: Number(clean.banner.posY ?? 50),
        scale: Number(clean.banner.scale ?? 100),
      }
    : {
        url: typeof clean.banner === 'string' ? clean.banner : '',
        posX: 50,
        posY: 50,
        scale: 100,
      };

  return {
    id: clean.id,
    username: clean.username,
    displayName: clean.displayName,
    preferredCallName: sanitizeText(clean.preferredCallName || '', 36),
    avatar: avatarObj,
    banner: bannerObj,
    bio: clean.bio || '',
    role: clean.role,
    isCreator,
    verified: Boolean(clean.verified),
    badges: clean.badges || [],
    creatorEmblem: isCreator ? clean.creatorEmblem : null,
    status: showStatus ? (clean.status || { state: 'online', text: '' }) : { state: 'hidden', text: '' },
    region: showRegion ? (clean.region || 'Global') : 'Privado',
    linkedProviders: linkedList,
    veyraBalance: Math.max(0, Number(clean.veyra?.balance || 0)),
    profileVisibility: priv.profileVisibility || 'public',
    flockCosmetics: sanitizeFlockCosmetics(clean.flockCosmetics),
    createdAt: clean.createdAt,
  };
}

function toPrivateProfile(user) {
  const clean = enforceRoleIntegrity(user);
  return {
    ...toPublicProfile(clean),
    email: clean.email || '',
    emailVerified: Boolean(clean.emailVerified),
    hasPassword: Boolean(clean.passwordHash),
    onboardingDone: Boolean(clean.onboardingDone),
    permissions: sanitizePermissions(clean.permissions, isVerifiedCreatorUser(clean)),
    creatorExclusivesLocked: !isVerifiedCreatorUser(clean),
    adultVerified: isAdultVerifiedUser(clean),
    quotas: clean.quotas ? { ...DEFAULT_QUOTAS, ...clean.quotas } : { ...DEFAULT_QUOTAS },
    usage: clean.usage && typeof clean.usage === 'object' ? { ...clean.usage } : { aiMessagesDate: '', aiMessagesToday: 0 },
    accessStatus: clean.accessStatus || 'active',
    privacy: {
      profileVisibility: clean.privacy?.profileVisibility || 'public',
      showRegion: clean.privacy?.showRegion !== false,
      showInLeaderboard: clean.privacy?.showInLeaderboard !== false,
      showStatus: clean.privacy?.showStatus !== false,
      showLinked: clean.privacy?.showLinked !== false,
    },
    region: clean.region || 'BR-Sudeste',
    status: clean.status || { state: 'online', text: '' },
    linkedProviders: {
      google: clean.linkedProviders?.google ? { id: clean.linkedProviders.google.id, label: clean.linkedProviders.google.label || 'Google' } : null,
      github: clean.linkedProviders?.github ? { id: clean.linkedProviders.github.id, label: clean.linkedProviders.github.label || 'GitHub' } : null,
      discord: clean.linkedProviders?.discord ? { id: clean.linkedProviders.discord.id, label: clean.linkedProviders.discord.label || 'Discord' } : null,
    },
    veyra: {
      balance: Math.max(0, Number(clean.veyra?.balance || 0)),
      currencyName: CURRENCY_NAME,
      currencyCode: CURRENCY_CODE,
      currencySymbol: CURRENCY_SYMBOL,
      nonMonetaryNotice: 'Moeda virtual interna da plataforma (sem valor monetário real).',
      ledger: Array.isArray(clean.veyra?.ledger) ? clean.veyra.ledger.slice(0, 40) : [],
    },
    preferences: sanitizePreferences(clean.preferences || {}, DEFAULT_USER_PREFERENCES),
    flockCosmetics: sanitizeFlockCosmetics(clean.flockCosmetics),
    verificationStatus: clean.verificationStatus || (clean.verified ? 'approved' : 'none'),
    securityLog: Array.isArray(clean.securityLog) ? clean.securityLog.slice(0, 20) : [],
  };
}

function appendSecurityEvent(user, action, detail = '') {
  if (!Array.isArray(user.securityLog)) user.securityLog = [];
  user.securityLog.unshift({
    id: `sec_${crypto.randomBytes(5).toString('hex')}`,
    action: sanitizeText(action, 60),
    detail: sanitizeText(detail, 140),
    at: Date.now(),
  });
  user.securityLog = user.securityLog.slice(0, 25);
}

function createUniqueUsername(base, store) {
  let clean = normalizeUsername(base);
  if (clean.length < 3) clean = `nexus${Math.floor(100 + Math.random() * 900)}`;
  let candidate = clean.slice(0, 20);
  let suffix = 1;
  while (store.users.some((u) => u.username === candidate)) {
    candidate = `${clean.slice(0, 18)}${suffix}`;
    suffix++;
  }
  return candidate;
}

function createUserRecord({
  username,
  displayName,
  preferredCallName = '',
  email,
  emailVerified = false,
  password = null,
  avatar = '',
  region = 'BR-Sudeste',
  providerLink = null,
  creatorPasscodeOk = false,
  inviteObj = null,
  accessStatus = null,
  permissions = null,
  quotas = null,
}, store) {
  const normEmail = normalizeEmail(email);
  const uname = createUniqueUsername(username || (normEmail ? normEmail.split('@')[0] : 'nexususer'), store);
  const isCreatorVerified = Boolean(normEmail === CREATOR_EMAIL && (emailVerified || creatorPasscodeOk));

  let finalStatus = 'active';
  if (isCreatorVerified) {
    finalStatus = 'active';
  } else if (accessStatus) {
    finalStatus = accessStatus;
  } else if (inviteObj && inviteObj.status === 'active') {
    finalStatus = 'active';
  } else {
    finalStatus = 'pending_approval';
  }

  const finalPermissions = permissions
    ? { ...DEFAULT_PERMISSIONS, ...permissions }
    : (inviteObj?.permissions ? { ...DEFAULT_PERMISSIONS, ...inviteObj.permissions } : { ...DEFAULT_PERMISSIONS });

  const finalQuotas = quotas
    ? { ...DEFAULT_QUOTAS, ...quotas }
    : (inviteObj?.quotas ? { ...DEFAULT_QUOTAS, ...inviteObj.quotas } : { ...DEFAULT_QUOTAS });

  const user = {
    id: `usr_${crypto.randomBytes(8).toString('hex')}`,
    username: uname,
    displayName: sanitizeText(displayName || uname, 36) || uname,
    preferredCallName: isCreatorVerified ? 'Lipex_ttrem7' : sanitizeText(preferredCallName || '', 36),
    email: normEmail,
    emailVerified: Boolean(emailVerified || isCreatorVerified),
    passwordHash: password ? hashPassword(password) : null,
    avatar: isSafeImageDataUrl(avatar) ? { url: avatar, posX: 50, posY: 50, scale: 100 } : { url: '', posX: 50, posY: 50, scale: 100 },
    banner: { url: '', posX: 50, posY: 50, scale: 100 },
    bio: isCreatorVerified ? 'Criador e arquiteto do NERVIY-NERO.' : '',
    role: isCreatorVerified ? 'creator' : 'member',
    verified: isCreatorVerified,
    verificationStatus: isCreatorVerified ? 'approved' : 'none',
    badges: isCreatorVerified ? ['criador', 'verified', 'developer'] : ['early_member'],
    creatorEmblem: isCreatorVerified ? { ...DEFAULT_CREATOR_EMBLEM } : null,
    status: { state: 'online', text: isCreatorVerified ? 'Arquiteto NEXUS' : '' },
    region: ALLOWED_REGIONS.includes(region) ? region : 'BR-Sudeste',
    privacy: {
      profileVisibility: 'restricted',
      showRegion: false,
      showInLeaderboard: true,
      showStatus: false,
      showLinked: false,
    },
    linkedProviders: providerLink ? { [providerLink.provider]: { id: providerLink.id, label: providerLink.label } } : {},
    veyra: { balance: 0, ledger: [] },
    preferences: sanitizePreferences({}, DEFAULT_USER_PREFERENCES),
    flockCosmetics: sanitizeFlockCosmetics(DEFAULT_FLOCK_COSMETICS),
    permissions: finalPermissions,
    quotas: finalQuotas,
    accessStatus: finalStatus,
    inviteUsed: inviteObj?.token || null,
    onboardingDone: false,
    sessionVersion: 1,
    securityLog: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  if (isCreatorVerified) {
    creditVeyra(user, 2450, 'Saldo inicial de Criador NEXUS (VEYRA)', `creator-init:${user.id}`);
    appendSecurityEvent(user, 'Conta Criador vinculada', `Verificado por ${providerLink ? providerLink.provider : 'passcode'}`);
  } else {
    creditVeyra(user, 250, 'Bônus inicial de boas-vindas NEXUS', `welcome:${user.id}`);
    appendSecurityEvent(user, 'Conta criada', providerLink ? `Via ${providerLink.provider}` : 'Registro local');
  }

  return enforceRoleIntegrity(user);
}

function getLeaderboard(store, options = {}) {
  const tab = options.tab === 'regional' ? 'regional' : 'global';
  const regionFilter = sanitizeText(options.region || '', 40);
  const viewerId = options.viewerId || null;

  const eligible = (store.users || [])
    .map((u) => enforceRoleIntegrity(u))
    .filter((u) => {
      const priv = u.privacy || {};
      if (priv.showInLeaderboard === false && u.id !== viewerId) return false;
      if (tab === 'regional') {
        if (priv.showRegion === false && u.id !== viewerId) return false;
        if (regionFilter && regionFilter !== 'Todas' && u.region !== regionFilter) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const balDiff = (b.veyra?.balance || 0) - (a.veyra?.balance || 0);
      if (balDiff !== 0) return balDiff;
      if (a.verified !== b.verified) return a.verified ? -1 : 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

  return eligible.slice(0, 50).map((u, idx) => {
    const pub = toPublicProfile(u);
    return {
      rank: idx + 1,
      id: pub.id,
      username: pub.username,
      displayName: pub.displayName,
      avatar: pub.avatar,
      role: pub.role,
      isCreator: pub.isCreator,
      verified: pub.verified,
      badges: pub.badges,
      creatorEmblem: pub.creatorEmblem,
      region: pub.region,
      veyraBalance: pub.veyraBalance,
      isSelf: viewerId ? pub.id === viewerId : false,
    };
  });
}

function submitVerificationRequest(store, userId, payload = {}) {
  const user = store.users.find((u) => u.id === userId);
  if (!user) throw new Error('Conta não encontrada.');
  if (user.verified) throw new Error('Esta conta já possui o selo oficial de verificação.');

  const pending = store.verificationRequests.find((r) => r.userId === userId && r.status === 'pending');
  if (pending) throw new Error('Já existe uma solicitação de verificação em análise.');

  const category = sanitizeText(payload.category || 'Criador de Conteúdo / Dev', 60);
  const reason = sanitizeMultilineText(payload.reason || '', 360);
  const evidence = sanitizeText(payload.evidence || '', 180);
  if (reason.length < 10) {
    throw new Error('Descreva o motivo da verificação com pelo menos 10 caracteres.');
  }

  const reqObj = {
    id: `ver_${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    category,
    reason,
    evidence,
    status: 'pending',
    createdAt: Date.now(),
    reviewedAt: null,
    reviewedBy: null,
    reviewNote: '',
  };
  store.verificationRequests.unshift(reqObj);
  user.verificationStatus = 'pending';
  user.updatedAt = Date.now();
  appendSecurityEvent(user, 'Solicitação de verificação enviada', category);
  return reqObj;
}

function reviewVerificationRequest(store, reviewerUser, payload = {}) {
  if (!isVerifiedCreatorUser(reviewerUser)) {
    throw new Error('Acesso negado: somente a conta exclusiva do Criador verificada pode aprovar ou revogar verificações.');
  }
  const decision = String(payload.decision || '').toLowerCase();
  if (!['approve', 'reject', 'revoke'].includes(decision)) {
    throw new Error('Decisão inválida. Use approve, reject ou revoke.');
  }

  const targetUserId = payload.userId;
  const reqId = payload.requestId;
  let verReq = reqId ? store.verificationRequests.find((r) => r.id === reqId) : null;
  const user = store.users.find((u) => u.id === (verReq ? verReq.userId : targetUserId));
  if (!user) throw new Error('Usuário alvo não encontrado.');

  const note = sanitizeText(payload.note || '', 160);
  if (decision === 'approve') {
    user.verified = true;
    user.verificationStatus = 'approved';
    if (!Array.isArray(user.badges)) user.badges = [];
    if (!user.badges.includes('verified')) user.badges.push('verified');
    if (verReq) {
      verReq.status = 'approved';
      verReq.reviewedAt = Date.now();
      verReq.reviewedBy = reviewerUser.id;
      verReq.reviewNote = note;
    }
    creditVeyra(user, 500, 'Recompensa por aprovação no Programa de Verificação NEXUS', `verified-bonus:${user.id}`);
    appendSecurityEvent(user, 'Verificação oficial aprovada', note || 'Aprovado pelo Criador');
  } else if (decision === 'reject') {
    user.verified = false;
    user.verificationStatus = 'rejected';
    if (verReq) {
      verReq.status = 'rejected';
      verReq.reviewedAt = Date.now();
      verReq.reviewedBy = reviewerUser.id;
      verReq.reviewNote = note;
    }
    appendSecurityEvent(user, 'Solicitação de verificação recusada', note);
  } else if (decision === 'revoke') {
    if (isVerifiedCreatorUser(user)) {
      throw new Error('Não é possível revogar o selo permanente da conta exclusiva do Criador.');
    }
    user.verified = false;
    user.verificationStatus = 'revoked';
    user.badges = (user.badges || []).filter((b) => b !== 'verified');
    if (verReq) {
      verReq.status = 'revoked';
      verReq.reviewedAt = Date.now();
      verReq.reviewedBy = reviewerUser.id;
      verReq.reviewNote = note;
    }
    appendSecurityEvent(user, 'Selo de verificação revogado', note || 'Revogado pelo Criador');
  }
  user.updatedAt = Date.now();
  return { user: toPublicProfile(user), request: verReq || null };
}

function generateBetaInvite(store, adminUser, payload = {}) {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: apenas o Criador verificado pode gerar convites beta.');
  }
  if (!Array.isArray(store.betaInvites)) store.betaInvites = [];
  const token = `nexus_beta_${crypto.randomBytes(18).toString('hex')}`;
  const email = normalizeEmail(payload.email || '');
  const note = sanitizeText(payload.note || 'Convidado Beta Fechado', 80);
  const maxUsesRaw = Number(payload.maxUses ?? 1);
  const maxUses = Number.isFinite(maxUsesRaw) ? Math.max(1, Math.min(100, Math.round(maxUsesRaw))) : 1;
  const permissions = {
    ...DEFAULT_PERMISSIONS,
    ...(payload.permissions && typeof payload.permissions === 'object' ? payload.permissions : {}),
  };
  const quotas = payload.quotas && typeof payload.quotas === 'object'
    ? {
        dailyAiMessages: Number.isFinite(Number(payload.quotas.dailyAiMessages)) ? Math.max(0, Math.round(Number(payload.quotas.dailyAiMessages))) : DEFAULT_QUOTAS.dailyAiMessages,
        dailyVeyraCap: Number.isFinite(Number(payload.quotas.dailyVeyraCap)) ? Math.max(0, Math.round(Number(payload.quotas.dailyVeyraCap))) : DEFAULT_QUOTAS.dailyVeyraCap,
        storageQuotaMb: Number.isFinite(Number(payload.quotas.storageQuotaMb)) ? Math.max(10, Math.round(Number(payload.quotas.storageQuotaMb))) : DEFAULT_QUOTAS.storageQuotaMb,
      }
    : { ...DEFAULT_QUOTAS };

  const expiresDays = Number(payload.expiresDays ?? 14);
  const expiresAt = expiresDays > 0 ? Date.now() + (expiresDays * 86400000) : null;

  const invite = {
    id: `inv_${crypto.randomBytes(6).toString('hex')}`,
    token,
    email,
    note,
    status: 'active',
    maxUses,
    usedCount: 0,
    usedBy: null,
    createdBy: adminUser.username,
    createdAt: Date.now(),
    expiresAt,
    permissions,
    quotas,
  };
  store.betaInvites.unshift(invite);
  store.betaInvites = store.betaInvites.slice(0, 120);
  return invite;
}

function revokeBetaInvite(store, adminUser, inviteId) {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: apenas o Criador verificado pode revogar convites beta.');
  }
  if (!Array.isArray(store.betaInvites)) store.betaInvites = [];
  const inv = store.betaInvites.find((i) => i.id === inviteId || i.token === inviteId);
  if (!inv) throw new Error('Convite não encontrado.');
  inv.status = 'revoked';
  inv.revokedAt = Date.now();
  inv.updatedAt = Date.now();
  return inv;
}

function adminManageUserPermissions(store, adminUser, targetUserId, permissions = {}) {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: apenas o Criador verificado pode gerenciar permissões de contas.');
  }
  const target = store.users.find((u) => u.id === targetUserId);
  if (!target) throw new Error('Usuário não encontrado.');
  if (isVerifiedCreatorUser(target)) {
    throw new Error('As permissões do Criador são totais e não podem ser reduzidas.');
  }
  const cleanPerms = {};
  for (const key of Object.keys(DEFAULT_PERMISSIONS)) {
    if (permissions[key] !== undefined) {
      cleanPerms[key] = Boolean(permissions[key]);
    }
  }
  target.permissions = sanitizePermissions({
    ...(target.permissions || DEFAULT_PERMISSIONS),
    ...cleanPerms,
  }, false);
  target.updatedAt = Date.now();
  appendSecurityEvent(target, 'Permissões atualizadas pelo Admin', adminUser.username);
  return toPrivateProfile(target);
}

function adminManageUserAccessStatus(store, adminUser, targetUserId, status) {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: apenas o Criador verificado pode gerenciar status de acesso.');
  }
  const target = store.users.find((u) => u.id === targetUserId);
  if (!target) throw new Error('Usuário não encontrado.');
  if (isVerifiedCreatorUser(target)) {
    throw new Error('Não é possível bloquear a conta exclusiva do Criador.');
  }
  const st = String(status || '').toLowerCase();
  if (!['active', 'pending_approval', 'suspended', 'blocked'].includes(st)) {
    throw new Error('Status inválido. Use active, pending_approval, suspended ou blocked.');
  }
  target.accessStatus = st;
  target.updatedAt = Date.now();
  appendSecurityEvent(target, `Status de acesso alterado para ${st}`, adminUser.username);
  return toPrivateProfile(target);
}

function adminSetAdultVerified(store, adminUser, targetUserId, approved) {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: apenas o Criador verificado pode aprovar ou revogar o selo 18+.');
  }
  const target = store.users.find((u) => u.id === targetUserId);
  if (!target) throw new Error('Usuário não encontrado.');
  if (isVerifiedCreatorUser(target)) {
    target.adultVerified = true;
    return toPrivateProfile(target);
  }
  const nextVal = Boolean(approved);
  target.adultVerified = nextVal;
  target.adultVerifiedAt = nextVal ? Date.now() : null;
  target.adultVerifiedBy = nextVal ? adminUser.id : null;
  target.updatedAt = Date.now();
  appendSecurityEvent(
    target,
    nextVal ? 'Selo 18+ aprovado pelo Criador' : 'Selo 18+ revogado pelo Criador',
    adminUser.username
  );
  return toPrivateProfile(target);
}

function validateInviteToken(store, token, email = '', userId = '') {
  if (!token || typeof token !== 'string' || !token.trim()) {
    return { valid: false, state: 'invalid', reason: 'Convite não informado.' };
  }
  let clean = token.trim();
  const urlMatch = clean.match(/[?&#](?:invite|beta-invite)=([^&#\s]+)/i);
  if (urlMatch && urlMatch[1]) {
    try { clean = decodeURIComponent(urlMatch[1]).trim(); } catch { clean = urlMatch[1].trim(); }
  }
  const invites = Array.isArray(store?.betaInvites) ? store.betaInvites : [];
  const inv = invites.find((i) => i.token === clean);
  if (!inv) {
    return { valid: false, state: 'unauthorized', reason: 'Código de convite inválido ou não autorizado.' };
  }
  if (inv.status === 'revoked') {
    return { valid: false, state: 'revoked', reason: 'Este convite foi revogado pelo desenvolvedor.' };
  }
  if (inv.expiresAt && Date.now() > inv.expiresAt) {
    return { valid: false, state: 'expired', reason: 'Este convite expirou.' };
  }
  const maxUses = Number(inv.maxUses || 1);
  const usedCount = Number(inv.usedCount || 0);
  if (inv.usedBy && userId && inv.usedBy !== userId && usedCount >= maxUses) {
    return { valid: false, state: 'used', reason: 'Este convite exclusivo já foi utilizado por outra conta.' };
  }
  if (!userId && inv.usedBy && usedCount >= maxUses) {
    return { valid: false, state: 'used', reason: 'Este convite já atingiu o limite de uso.' };
  }
  if (inv.email && email && normalizeEmail(inv.email) !== normalizeEmail(email)) {
    return { valid: false, state: 'unauthorized', reason: 'Este convite é exclusivo para outro endereço de e-mail autorizado.' };
  }
  return { valid: true, state: 'valid', invite: inv };
}

function claimBetaInvite(store, user, token) {
  if (!user) throw new Error('Autenticação necessária.');
  const target = store.users.find((u) => u.id === user.id);
  if (!target) throw new Error('Conta não encontrada.');
  const check = validateInviteToken(store, token, target.email, target.id);
  if (!check.valid) {
    const err = new Error(check.reason || 'Convite inválido.');
    err.inviteState = check.state;
    throw err;
  }
  const inv = check.invite;
  if (inv.email && normalizeEmail(inv.email) !== normalizeEmail(target.email)) {
    const err = new Error('Este convite é exclusivo para outro e-mail.');
    err.inviteState = 'unauthorized';
    throw err;
  }
  inv.usedBy = target.id;
  inv.usedCount = Number(inv.usedCount || 0) + 1;
  inv.lastUsedAt = Date.now();
  target.accessStatus = 'active';
  target.inviteUsed = inv.token;
  if (inv.permissions && typeof inv.permissions === 'object') {
    target.permissions = { ...DEFAULT_PERMISSIONS, ...(target.permissions || {}), ...inv.permissions };
  }
  if (inv.quotas && typeof inv.quotas === 'object') {
    target.quotas = { ...DEFAULT_QUOTAS, ...(target.quotas || {}), ...inv.quotas };
  }
  target.updatedAt = Date.now();
  appendSecurityEvent(target, 'Convite Beta VIP ativado', inv.id);
  return { user: toPrivateProfile(target), invite: inv };
}

function checkBetaFeatureAccess(user, featureKey = '') {
  if (!user) return { allowed: true };
  if (isVerifiedCreatorUser(user)) return { allowed: true };
  const status = user.accessStatus || 'active';
  if (status === 'pending_approval') {
    return {
      allowed: false,
      statusCode: 403,
      accessStatus: status,
      error: 'Sua conta está aguardando aprovação na Beta Fechada do NERVIY-NERO. O desenvolvedor precisa liberar seu acesso.',
    };
  }
  if (status === 'suspended' || status === 'blocked') {
    return {
      allowed: false,
      statusCode: 403,
      accessStatus: status,
      error: 'Acesso suspenso ou bloqueado nesta conta pelo desenvolvedor.',
    };
  }
  if (featureKey && !hasUserPermission(user, featureKey)) {
    return {
      allowed: false,
      statusCode: 403,
      permissionBlocked: featureKey,
      error: CREATOR_EXCLUSIVES.some((ex) => ex.id === featureKey)
        ? 'Recurso exclusivo da conta oficial do Criador.'
        : `Permissão "${featureKey}" desativada para a sua conta pelo desenvolvedor.`,
    };
  }
  return { allowed: true };
}

function consumeDailyAiMessageQuota(store, userId) {
  if (!store || !userId) return { allowed: true };
  const target = store.users.find((u) => u.id === userId);
  if (!target) return { allowed: true };
  if (isVerifiedCreatorUser(target)) return { allowed: true, remaining: Infinity };

  const today = new Date().toISOString().slice(0, 10);
  if (!target.usage || typeof target.usage !== 'object') {
    target.usage = { aiMessagesDate: today, aiMessagesToday: 0 };
  }
  if (target.usage.aiMessagesDate !== today) {
    target.usage.aiMessagesDate = today;
    target.usage.aiMessagesToday = 0;
  }

  const limit = Number(target.quotas?.dailyAiMessages ?? DEFAULT_QUOTAS.dailyAiMessages);
  if (target.usage.aiMessagesToday >= limit) {
    return {
      allowed: false,
      limit,
      used: target.usage.aiMessagesToday,
      error: `Cota diária de mensagens IA atingida (${target.usage.aiMessagesToday}/${limit}). Solicite aumento ao desenvolvedor.`,
    };
  }
  target.usage.aiMessagesToday += 1;
  target.updatedAt = Date.now();
  return { allowed: true, limit, used: target.usage.aiMessagesToday, remaining: Math.max(0, limit - target.usage.aiMessagesToday) };
}

function approveUserAccess(store, adminUser, targetUserId, options = {}) {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: apenas o Criador verificado pode aprovar contas.');
  }
  const target = store.users.find((u) => u.id === targetUserId);
  if (!target) throw new Error('Usuário não encontrado.');
  target.accessStatus = 'active';
  if (options.permissions && typeof options.permissions === 'object') {
    target.permissions = { ...(target.permissions || DEFAULT_PERMISSIONS), ...options.permissions };
  }
  if (options.quotas && typeof options.quotas === 'object') {
    target.quotas = { ...(target.quotas || DEFAULT_QUOTAS), ...options.quotas };
  }
  target.updatedAt = Date.now();
  appendSecurityEvent(target, 'Acesso Beta aprovado pelo Desenvolvedor', adminUser.username);
  return toPrivateProfile(target);
}

function approveAllPendingUsers(store, adminUser) {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: apenas o Criador verificado pode aprovar contas.');
  }
  const approved = [];
  const now = Date.now();
  for (const u of store.users) {
    if (u.accessStatus === 'pending_approval') {
      u.accessStatus = 'active';
      u.updatedAt = now;
      appendSecurityEvent(u, 'Acesso Beta aprovado em lote pelo Desenvolvedor', adminUser.username);
      approved.push(toPrivateProfile(u));
    }
  }
  return approved;
}

function rejectUserAccess(store, adminUser, targetUserId, reason = '') {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: apenas o Criador verificado pode rejeitar contas.');
  }
  const target = store.users.find((u) => u.id === targetUserId);
  if (!target) throw new Error('Usuário não encontrado.');
  if (isVerifiedCreatorUser(target)) {
    throw new Error('Não é possível rejeitar a conta exclusiva do Criador.');
  }
  target.accessStatus = 'blocked';
  target.updatedAt = Date.now();
  appendSecurityEvent(target, 'Acesso Beta rejeitado pelo Desenvolvedor', reason || adminUser.username);
  return toPrivateProfile(target);
}

function updateUserQuotas(store, adminUser, targetUserId, quotas = {}) {
  if (!isVerifiedCreatorUser(adminUser)) {
    throw new Error('Acesso negado: apenas o Criador verificado pode definir cotas de uso.');
  }
  const target = store.users.find((u) => u.id === targetUserId);
  if (!target) throw new Error('Usuário não encontrado.');
  const cur = target.quotas || DEFAULT_QUOTAS;
  target.quotas = {
    dailyAiMessages: Number.isFinite(Number(quotas.dailyAiMessages)) ? Math.max(0, Math.round(Number(quotas.dailyAiMessages))) : cur.dailyAiMessages,
    dailyVeyraCap: Number.isFinite(Number(quotas.dailyVeyraCap)) ? Math.max(0, Math.round(Number(quotas.dailyVeyraCap))) : cur.dailyVeyraCap,
    storageQuotaMb: Number.isFinite(Number(quotas.storageQuotaMb)) ? Math.max(10, Math.round(Number(quotas.storageQuotaMb))) : cur.storageQuotaMb,
  };
  target.updatedAt = Date.now();
  appendSecurityEvent(target, 'Cotas de uso atualizadas pelo Admin', adminUser.username);
  return toPrivateProfile(target);
}

function extractColorFromPrompt(text) {
  const lower = String(text || '').toLowerCase();
  const hexMatch = /#([0-9a-f]{6})\b/i.exec(text);
  if (hexMatch) return `#${hexMatch[1].toLowerCase()}`;
  const map = [
    [/ciano|cyan|azul[- ]?claro|ice/, '#2ac8ff'],
    [/azul|cobalt|safira/, '#3b82f6'],
    [/dourad|ouro|gold|âmbar|ambar/, '#f59e0b'],
    [/vermelh|rubi|crimson|fogo/, '#ef4444'],
    [/verde|esmeralda|emerald/, '#10b981'],
    [/roxo|violeta|purple|neon/, '#a855f7'],
    [/rosa|pink|magenta/, '#ec4899'],
    [/prata|silver|branco|gelo/, '#e2e8f0'],
  ];
  for (const [rx, hex] of map) {
    if (rx.test(lower)) return hex;
  }
  return null;
}

function parseChatCustomizationIntent(rawText, user) {
  const text = String(rawText || '').trim();
  const lower = text.toLocaleLowerCase('pt-BR');
  if (!text) return null;

  const mentionsProfileOrEmblem = /(perfil|bio|sobre mim|nome de exibi|apelido|nick|me cham[ae]|cham[ae]r de|como (?:o app|voc[eê]) (?:me )?chama|status|privacidade|regi[aã]o|ranking|classifica|emblema|ins[ií]gnia|selo|avatar|banner|criador)/i.test(lower);
  const hasEditVerb = /(mud[ae]|mudar|alter[ae]|alterar|atualiz[ae]|atualizar|troc[ao]|trocar|troque|defin[ae]|definir|coloc[ao]|colocar|coloque|personaliz[ae]|personalizar|edit[ae]|editar|ocult[ae]|ocultar|escond[ae]|esconder|mostr[ae]|mostrar|ativ[ae]|ativar|deix[ae]|deixar|me cham[ae]|cham[ae] de|quero ser chamad)/i.test(lower);
  if (!mentionsProfileOrEmblem || !hasEditVerb) return null;

  const changes = {};
  const summaryLines = [];
  let blockedReason = null;
  let requiresCreatorRole = false;

  // Bio / Sobre mim
  const bioMatch = /(?:bio|sobre mim)\s*(?:para|como|:|=)\s*["“]?([^"”\n]{3,300})["”]?/i.exec(text);
  if (bioMatch) {
    changes.bio = sanitizeMultilineText(bioMatch[1], 400);
    summaryLines.push(`Bio ("Sobre mim") → "${changes.bio}"`);
  }

  // Preferred Call Name ("me chame de X")
  const callNameMatch = /(?:me\s+cham[ae]\s+de|quero\s+ser\s+chamad[oa]\s+de|como\s+(?:o\s+app|voc[eê])\s+(?:me\s+)?chama\s*(?:para|como|:|=)?)\s*["“]?([^"”\n]{2,36})["”]?/i.exec(text);
  if (callNameMatch) {
    changes.preferredCallName = sanitizeText(callNameMatch[1], 36);
    summaryLines.push(`Como o NEXUS te chama → "${changes.preferredCallName}"`);
  }

  // Display name / nick
  const nameMatch = /(?:nome de exibi[cç][aã]o|display\s*name|apelido|nick)\s*(?:para|como|:|=)\s*["“]?([^"”\n]{2,36})["”]?/i.exec(text);
  if (nameMatch) {
    changes.displayName = sanitizeText(nameMatch[1], 36);
    summaryLines.push(`Nome de exibição → "${changes.displayName}"`);
  }

  // Status
  if (/status/i.test(lower)) {
    if (/ocupad|n[aã]o perturbe|dnd/i.test(lower)) {
      changes.status = { ...(changes.status || {}), state: 'dnd' };
      summaryLines.push('Status → Não perturbe (Ocupado)');
    } else if (/ausent|idle|inativo/i.test(lower)) {
      changes.status = { ...(changes.status || {}), state: 'idle' };
      summaryLines.push('Status → Ausente');
    } else if (/invis[ií]vel|offline/i.test(lower)) {
      changes.status = { ...(changes.status || {}), state: 'invisible' };
      summaryLines.push('Status → Invisível');
    } else if (/online|dispon[ií]vel/i.test(lower)) {
      changes.status = { ...(changes.status || {}), state: 'online' };
      summaryLines.push('Status → Online');
    }
    const statusTextMatch = /status(?:\s+personalizado)?\s*(?:para|como|:|=)\s*["“]?([^"”\n]{2,60})["”]?/i.exec(text);
    if (statusTextMatch && !/^(online|ocupado|ausente|invisivel|invisível)$/i.test(statusTextMatch[1].trim())) {
      changes.status = { ...(changes.status || { state: user?.status?.state || 'online' }), text: sanitizeText(statusTextMatch[1], 60) };
      summaryLines.push(`Frase de status → "${changes.status.text}"`);
    }
  }

  // Privacy & Region
  if (/privacidade|ranking|classifica|regi[aã]o/i.test(lower)) {
    if (/restrit|privad/i.test(lower) && /perfil|privacidade/i.test(lower)) {
      changes.privacy = { ...(changes.privacy || {}), profileVisibility: 'restricted' };
      summaryLines.push('Visibilidade do perfil → Restrita');
    } else if (/p[uú]blic/i.test(lower) && /perfil|privacidade/i.test(lower)) {
      changes.privacy = { ...(changes.privacy || {}), profileVisibility: 'public' };
      summaryLines.push('Visibilidade do perfil → Pública');
    }
    if (/(oculta|esconde).*(regi[aã]o)/i.test(lower)) {
      changes.privacy = { ...(changes.privacy || {}), showRegion: false };
      summaryLines.push('Região pública → Oculta');
    } else if (/(mostra|exibe).*(regi[aã]o)/i.test(lower)) {
      changes.privacy = { ...(changes.privacy || {}), showRegion: true };
      summaryLines.push('Região pública → Visível');
    }
    if (/(oculta|sai|tirar).*(ranking|classifica)/i.test(lower)) {
      changes.privacy = { ...(changes.privacy || {}), showInLeaderboard: false };
      summaryLines.push('Exibição na Classificação → Oculta');
    } else if (/(mostra|entra|ativa).*(ranking|classifica)/i.test(lower)) {
      changes.privacy = { ...(changes.privacy || {}), showInLeaderboard: true };
      summaryLines.push('Exibição na Classificação → Ativa');
    }
  }

  // Creator Emblem customization
  if (/(emblema|ins[ií]gnia)/i.test(lower)) {
    requiresCreatorRole = true;
    const emblemPatch = {};
    const primaryColor = extractColorFromPrompt(text);
    if (primaryColor) emblemPatch.primaryColor = primaryColor;
    if (/escudo|shield/i.test(lower)) emblemPatch.shape = 'shield';
    else if (/coroa|crown/i.test(lower)) emblemPatch.shape = 'crown';
    else if (/estrela|star/i.test(lower)) emblemPatch.shape = 'star';
    else if (/hex|hex[aá]gono/i.test(lower)) emblemPatch.shape = 'hex';
    else if (/orbita|[oó]rbita/i.test(lower)) emblemPatch.shape = 'orbit';

    if (/raio|bolt/i.test(lower)) emblemPatch.symbol = 'bolt';
    else if (/fa[ií]sca|spark|estrela/i.test(lower)) emblemPatch.symbol = 'spark';
    else if (/infinito|infinity/i.test(lower)) emblemPatch.symbol = 'infinity';
    else if (/nexus|n\b/i.test(lower)) emblemPatch.symbol = 'nexus';
    else if (/coroa|crown/i.test(lower)) emblemPatch.symbol = 'crown';

    if (/brilho|glow|intenso|neon/i.test(lower)) emblemPatch.glow = 95;
    if (/cintila|shimmer/i.test(lower)) emblemPatch.animation = 'shimmer';
    else if (/pulso|pulse/i.test(lower)) emblemPatch.animation = 'pulse';
    else if (/gir|orbita|[oó]rbita/i.test(lower)) emblemPatch.animation = 'orbit';

    if (!isVerifiedCreatorUser(user)) {
      blockedReason = 'Apenas a conta exclusiva do Criador verificada (fellipealvesdossantosreidelas@gmail.com) pode personalizar ou ativar o Emblema de Criador.';
    } else {
      changes.creatorEmblem = sanitizeCreatorEmblem(emblemPatch, user?.creatorEmblem);
      summaryLines.push(`Emblema de Criador → formato ${changes.creatorEmblem.shape}, ícone ${changes.creatorEmblem.symbol}, cor ${changes.creatorEmblem.primaryColor}`);
    }
  }

  if (/selo\s+verificad/i.test(lower) && !isVerifiedCreatorUser(user)) {
    blockedReason = 'O selo oficial de Conta Verificada não pode ser ativado por comando de usuário; envie uma solicitação no Programa de Verificação.';
  }

  if (Object.keys(changes).length === 0 && !blockedReason) {
    return null;
  }

  return {
    id: `prop_${crypto.randomBytes(5).toString('hex')}`,
    requiresCreatorRole,
    blockedReason,
    summary: summaryLines,
    changes,
    createdAt: Date.now(),
  };
}

module.exports = {
  CREATOR_EMAIL,
  CURRENCY_NAME,
  CURRENCY_CODE,
  CURRENCY_SYMBOL,
  ALLOWED_STATUSES,
  ALLOWED_REGIONS,
  EMBLEM_SHAPES,
  EMBLEM_SYMBOLS,
  EMBLEM_ANIMATIONS,
  DEFAULT_CREATOR_EMBLEM,
  DEFAULT_HUD_CONFIG,
  DEFAULT_VALKYRIE_CONFIG,
  DEFAULT_VOICE_CONFIG,
  DEFAULT_LAUNCHER_ICON_CONFIG,
  DEFAULT_USER_PREFERENCES,
  DEFAULT_FLOCK_COSMETICS,
  getDataFilePath,
  normalizeEmail,
  isValidEmail,
  normalizeUsername,
  isValidUsername,
  sanitizeText,
  sanitizeMultilineText,
  isSafeImageDataUrl,
  hashPassword,
  verifyPassword,
  readStore,
  writeStore,
  ensureEconomy,
  ensureUserVeyra,
  isVerifiedCreatorUser,
  isAdultVerifiedUser,
  enforceRoleIntegrity,
  sanitizeCreatorEmblem,
  sanitizeHudConfig,
  sanitizeValkyrieConfig,
  sanitizeVoiceConfig,
  sanitizeLauncherIconConfig,
  sanitizePreferences,
  sanitizeFlockCosmetics,
  creditVeyra,
  spendVeyra,
  getEconomySummary,
  findUserByIdentifier,
  searchPlayers,
  adminSetVeyraBalance,
  transferVeyra,
  toPublicProfile,
  toPrivateProfile,
  appendSecurityEvent,
  createUniqueUsername,
  createUserRecord,
  getLeaderboard,
  submitVerificationRequest,
  reviewVerificationRequest,
  parseChatCustomizationIntent,
  DEFAULT_PERMISSIONS,
  CREATOR_EXCLUSIVES,
  PERMISSION_CATALOG,
  sanitizePermissions,
  hasUserPermission,
  DEFAULT_QUOTAS,
  generateBetaInvite,
  revokeBetaInvite,
  validateInviteToken,
  claimBetaInvite,
  checkBetaFeatureAccess,
  consumeDailyAiMessageQuota,
  approveUserAccess,
  approveAllPendingUsers,
  rejectUserAccess,
  updateUserQuotas,
  adminManageUserPermissions,
  adminManageUserAccessStatus,
  adminSetAdultVerified,
  CREATOR_USERNAME,
  CREATOR_ALIASES,
  getAuditFilePath,
  recordAuditEvent,
  readAuditLogs,
  exportAuditReport,
  createProfilesBackupSnapshot,
};
