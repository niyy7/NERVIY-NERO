const fs = require('node:fs');
const path = require('node:path');
const Accounts = require('./accountsCore');
const DurableState = require('./durableStateStore');

const SCHEDULE_STATES = ['available', 'in_dev', 'countdown'];

const DEFAULT_NEXUS_FEATURE_ENTRIES = [
  { id: 'feature:central', kind: 'feature', target: 'central', label: 'Central NEXUS · Telemetria' },
  { id: 'feature:chat', kind: 'feature', target: 'chat', label: 'Chat Neural Multiagente' },
  { id: 'feature:solar', kind: 'feature', target: 'solar', label: 'Sistema Solar, Galáxia & Universo 3D' },
  { id: 'feature:maps', kind: 'feature', target: 'maps', label: 'Google Maps Platform' },
  { id: 'feature:earth-live', kind: 'feature', target: 'earth-live', label: 'Terra ao Vivo 3D & MAHORAGA' },
  { id: 'feature:blender-studio', kind: 'feature', target: 'blender-studio', label: 'Blender Studio 3D Ultra' },
  { id: 'feature:mine-pc', kind: 'feature', target: 'mine-pc', label: 'Mine PC Cockpit 3D' },
  { id: 'feature:klyra', kind: 'feature', target: 'klyra', label: 'KlyraTalk (Personagens IA)' },
  { id: 'feature:flock', kind: 'feature', target: 'flock', label: 'FLOCK Rede Social & Loja VEYRA' },
  { id: 'feature:music', kind: 'feature', target: 'music', label: 'Hub Musical · SoundCloud' },
  { id: 'feature:projects', kind: 'feature', target: 'projects', label: 'Projetos & Memória IA' },
  { id: 'feature:missions', kind: 'feature', target: 'missions', label: 'Missões & Recompensas' },
  { id: 'feature:skills', kind: 'feature', target: 'skills', label: 'Central de Skills (18+5)' },
  { id: 'feature:vision', kind: 'feature', target: 'vision', label: 'OLHO Câmera & Visão de Tela' },
  { id: 'feature:leaderboard', kind: 'feature', target: 'leaderboard', label: 'Ranking Econômico VEYRA' },
];

function getScheduleFilePath() {
  if (process.env.NEXUS_FEATURE_SCHEDULE_FILE) {
    return process.env.NEXUS_FEATURE_SCHEDULE_FILE;
  }
  return path.join(path.dirname(Accounts.getDataFilePath()), 'nexus-feature-schedule.json');
}

function readScheduleStore(filePath = getScheduleFilePath()) {
  try {
    const durable = DurableState.readState('feature_schedule');
    if (durable) {
      return {
        version: 1,
        items: durable.items && typeof durable.items === 'object' ? durable.items : {},
        updatedAt: Number(durable.updatedAt || 0),
      };
    }
    if (!fs.existsSync(filePath)) {
      return { version: 1, items: {}, updatedAt: 0 };
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return {
      version: 1,
      items: parsed?.items && typeof parsed.items === 'object' ? parsed.items : {},
      updatedAt: Number(parsed?.updatedAt || 0),
    };
  } catch (error) {
    if (error instanceof DurableState.DurableStateError) throw error;
    return { version: 1, items: {}, updatedAt: 0 };
  }
}

function writeScheduleStore(store, filePath = getScheduleFilePath()) {
  const payload = {
    version: 1,
    items: store?.items && typeof store.items === 'object' ? store.items : {},
    updatedAt: Date.now(),
  };
  if (DurableState.writeState('feature_schedule', payload)) return payload;
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
  return payload;
}

function normalizeScheduleEntry(id, raw = {}) {
  const cleanId = Accounts.sanitizeText(id, 120);
  if (!cleanId) return null;
  const state = SCHEDULE_STATES.includes(raw.state) ? raw.state : 'available';
  let releaseAt = null;
  if (state === 'countdown') {
    if (Number.isFinite(Number(raw.releaseAt)) && Number(raw.releaseAt) > 0) {
      releaseAt = Math.round(Number(raw.releaseAt));
    } else if (typeof raw.releaseAt === 'string' && raw.releaseAt.trim()) {
      const parsed = Date.parse(raw.releaseAt.trim());
      if (Number.isFinite(parsed) && parsed > 0) releaseAt = parsed;
    } else if (Number.isFinite(Number(raw.offsetDays)) && Number(raw.offsetDays) > 0) {
      releaseAt = Date.now() + Math.round(Number(raw.offsetDays) * 86_400_000);
    } else if (Number.isFinite(Number(raw.offsetHours)) && Number(raw.offsetHours) > 0) {
      releaseAt = Date.now() + Math.round(Number(raw.offsetHours) * 3_600_000);
    }
  }
  return {
    id: cleanId,
    state,
    releaseAt,
    note: Accounts.sanitizeText(raw.note || '', 160),
    updatedAt: Number(raw.updatedAt || Date.now()),
  };
}

function updateScheduleItems(updates = {}, filePath = getScheduleFilePath()) {
  const store = readScheduleStore(filePath);
  const entries = Array.isArray(updates)
    ? updates
    : Object.entries(updates || {}).map(([id, val]) => ({ id, ...(val || {}) }));

  for (const item of entries) {
    if (!item || !item.id) continue;
    const normalized = normalizeScheduleEntry(item.id, item);
    if (!normalized) continue;
    if (normalized.state === 'available' && !normalized.note) {
      delete store.items[normalized.id];
    } else {
      store.items[normalized.id] = normalized;
    }
  }
  return writeScheduleStore(store, filePath);
}

function evaluateScheduleAccess(itemId, user, store = readScheduleStore(), now = Date.now()) {
  const isCreator = Accounts.isVerifiedCreatorUser(user);
  const rule = store?.items?.[itemId] || null;
  if (!rule || rule.state === 'available') {
    return {
      allowed: true,
      state: 'available',
      creatorBypass: false,
      releaseAt: null,
      remainingMs: 0,
      note: '',
    };
  }
  if (rule.state === 'in_dev') {
    return {
      allowed: isCreator,
      state: 'in_dev',
      creatorBypass: isCreator,
      releaseAt: null,
      remainingMs: 0,
      note: rule.note || 'Em desenvolvimento exclusivo pelo Criador.',
    };
  }
  if (rule.state === 'countdown') {
    const targetTs = Number(rule.releaseAt || 0);
    const remaining = Math.max(0, targetTs - now);
    if (remaining <= 0) {
      return {
        allowed: true,
        state: 'unlocked',
        justUnlocked: true,
        creatorBypass: false,
        releaseAt: targetTs,
        remainingMs: 0,
        note: rule.note || '',
      };
    }
    return {
      allowed: isCreator,
      state: 'countdown',
      creatorBypass: isCreator,
      releaseAt: targetTs,
      remainingMs: remaining,
      note: rule.note || 'Lançamento programado pelo Criador.',
    };
  }
  return { allowed: true, state: 'available', creatorBypass: false, releaseAt: null, remainingMs: 0, note: '' };
}

function getClientSchedulePayload(user, filePath = getScheduleFilePath(), now = Date.now()) {
  const store = readScheduleStore(filePath);
  const isCreator = Accounts.isVerifiedCreatorUser(user);
  const statuses = {};
  for (const [id, rule] of Object.entries(store.items || {})) {
    statuses[id] = {
      ...rule,
      access: evaluateScheduleAccess(id, user, store, now),
    };
  }
  return {
    ok: true,
    isCreator,
    serverNow: now,
    catalog: DEFAULT_NEXUS_FEATURE_ENTRIES,
    items: store.items || {},
    statuses,
    updatedAt: store.updatedAt || 0,
  };
}

module.exports = {
  SCHEDULE_STATES,
  DEFAULT_NEXUS_FEATURE_ENTRIES,
  getScheduleFilePath,
  readScheduleStore,
  writeScheduleStore,
  normalizeScheduleEntry,
  updateScheduleItems,
  evaluateScheduleAccess,
  getClientSchedulePayload,
};
