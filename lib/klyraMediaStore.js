const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Accounts = require('./accountsCore');

const MB = 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

const GB = 1024 * MB;

const MEDIA_LIMITS = {
  photo: { maxBytes: 77 * MB, label: 'Foto (até 77 MB)' },
  chat_bg: { maxBytes: 300 * MB, label: 'Fundo animado (até 300 MB)' },
  video_18: { maxBytes: 10 * GB, maxDurationSec: 17 * 60, label: 'Vídeo 18+ (até 17 min e 10 GB)' },
};

const PLAN_QUOTAS = {
  free: {
    plan: 'free',
    maxTotalBytes: 10 * GB, // 10 GB per free account
    maxVideos: 30,
    label: 'Plano Free (10 GB)',
  },
  pro: {
    plan: 'pro',
    maxTotalBytes: 100 * GB, // 100 GB per pro account
    maxVideos: 300,
    label: 'Plano Pro (100 GB)',
  },
  creator: {
    plan: 'creator',
    maxTotalBytes: 500 * GB, // 500 GB creator cap
    maxVideos: 2000,
    label: 'Criador (500 GB)',
  },
};

const SOFT_DELETE_RETENTION_MS = 30 * DAY_MS;

const ALLOWED_MIME_MAP = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

// Regex checking explicit underage indicators in metadata/caption/tags — instant moderation block
const UNDERAGE_BLOCK_RE = /\b(loli|lolicon|shota|shotacon|crian[cç]a|menor\s*de\s*(idade|18)|novinha\s*(de\s*)?1[0-7]|1[0-7]\s*anos|colegial\s*menor|underage|child|minor\s*sex|csam|csae|cp)\b/i;

function getDataDir() {
  return path.dirname(Accounts.getDataFilePath());
}

function getStorePath() {
  return path.join(getDataDir(), 'klyra-media-store.json');
}

function getBlobsDir() {
  const dir = path.join(getDataDir(), 'klyra-blobs');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getStorageAdapterInfo() {
  const provider = String(process.env.STORAGE_PROVIDER || 'local_stream').trim().toLowerCase();
  if (['r2', 's3', 'gcs'].includes(provider) && process.env.STORAGE_BUCKET) {
    return {
      provider,
      bucket: String(process.env.STORAGE_BUCKET),
      publicBaseUrl: String(process.env.STORAGE_PUBLIC_URL || '').replace(/\/+$/, ''),
      configured: true,
    };
  }
  return {
    provider: 'local_stream',
    bucket: '',
    publicBaseUrl: '',
    configured: true,
  };
}

function defaultMediaStore() {
  return {
    version: 1,
    blobs: {}, // sha256 -> { hash, ext, mime, bytes, refCount, storageProvider, storageKey, createdAt, lastUsedAt }
    media: [], // uploaded asset records
    videos: [], // 18+ TikTok-style feed videos
    videoComments: {}, // videoId -> [{ id, ownerKey, authorName, text, likes, likedBy, createdAt }]
    moderationQueue: [], // [{ id, targetType, targetId, reason, status, hash, autoScore, createdAt, reviewedAt, reviewedBy }]
    blockedHashes: [], // sha256 strings banned from upload
    userPlans: {}, // ownerKey -> 'free' | 'pro'
    reports: [], // [{ id, targetType, targetId, ownerKey, reason, details, status, createdAt }]
    gcHistory: [], // [{ at, removedBlobs, freedBytes }]
  };
}

function readMediaStore() {
  const fp = getStorePath();
  if (!fs.existsSync(fp)) return defaultMediaStore();
  try {
    const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return {
      ...defaultMediaStore(),
      ...(raw && typeof raw === 'object' ? raw : {}),
      blobs: raw?.blobs && typeof raw.blobs === 'object' ? raw.blobs : {},
      media: Array.isArray(raw?.media) ? raw.media : [],
      videos: Array.isArray(raw?.videos) ? raw.videos : [],
      videoComments: raw?.videoComments && typeof raw.videoComments === 'object' ? raw.videoComments : {},
      moderationQueue: Array.isArray(raw?.moderationQueue) ? raw.moderationQueue : [],
      blockedHashes: Array.isArray(raw?.blockedHashes) ? raw.blockedHashes : [],
      userPlans: raw?.userPlans && typeof raw.userPlans === 'object' ? raw.userPlans : {},
      reports: Array.isArray(raw?.reports) ? raw.reports : [],
      gcHistory: Array.isArray(raw?.gcHistory) ? raw.gcHistory : [],
    };
  } catch {
    return defaultMediaStore();
  }
}

function writeMediaStore(store) {
  const fp = getStorePath();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, fp);
}

function detectMimeFromMagicBytes(buf, fallbackMime = '') {
  if (buf && buf.length >= 12) {
    // JPEG
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    // PNG
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    // GIF
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
    // WEBP (RIFF....WEBP)
    if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
    // WebM (EBML)
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'video/webm';
    // MP4 / MOV (ftyp at offset 4)
    if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
      const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
      return brand.includes('qt') ? 'video/quicktime' : 'video/mp4';
    }
  }
  const cleanFallback = String(fallbackMime || '').toLowerCase().split(';')[0].trim();
  return ALLOWED_MIME_MAP[cleanFallback] ? cleanFallback : '';
}

function isMimeAllowedForKind(mime, kind) {
  if (kind === 'photo') return /^image\/(jpeg|jpg|png|webp|gif)$/.test(mime);
  if (kind === 'chat_bg') return /^image\/(gif|webp|png|jpeg|jpg)$/.test(mime) || /^video\/(mp4|webm)$/.test(mime);
  if (kind === 'video_18') return /^video\/(mp4|webm|quicktime)$/.test(mime);
  return false;
}

function getOwnerPlan(store, ownerKey, currentUser = null) {
  if (Accounts.isVerifiedCreatorUser(currentUser)) return PLAN_QUOTAS.creator;
  const planId = store.userPlans?.[ownerKey] || 'free';
  return PLAN_QUOTAS[planId] || PLAN_QUOTAS.free;
}

function getOwnerUsageSummary(store, ownerKey, currentUser = null) {
  const plan = getOwnerPlan(store, ownerKey, currentUser);
  const activeMedia = store.media.filter((m) => m.ownerKey === ownerKey && !m.deletedAt);
  const activeVideos = store.videos.filter((v) => v.ownerKey === ownerKey && !v.deletedAt);
  const usedBytes = activeMedia.reduce((acc, m) => acc + Number(m.bytes || 0), 0);
  const uniqueBytes = new Set(activeMedia.map((m) => m.hash).filter(Boolean));
  let dedupSavedBytes = 0;
  for (const m of activeMedia) {
    if (m.deduplicated) dedupSavedBytes += Number(m.bytes || 0);
  }
  return {
    plan: plan.plan,
    planLabel: plan.label,
    usedBytes,
    maxTotalBytes: plan.maxTotalBytes,
    usedPct: Math.min(100, Math.round((usedBytes / Math.max(1, plan.maxTotalBytes)) * 1000) / 10),
    activeFiles: activeMedia.length,
    uniqueHashes: uniqueBytes.size,
    dedupSavedBytes,
    activeVideos: activeVideos.length,
    maxVideos: plan.maxVideos,
    storageProvider: getStorageAdapterInfo().provider,
  };
}

function classifyContentForModeration({ hash = '', title = '', caption = '', tags = [], kind = 'video_18', store = null }) {
  if (hash && store?.blockedHashes?.includes(hash)) {
    return { status: 'blocked_hash', allowed: false, reason: 'Arquivo bloqueado pela lista de segurança (hash proibido).' };
  }
  const combined = `${title || ''} ${caption || ''} ${(Array.isArray(tags) ? tags : []).join(' ')}`.trim();
  if (UNDERAGE_BLOCK_RE.test(combined)) {
    return {
      status: 'blocked_age_failure',
      allowed: false,
      reason: 'Upload bloqueado automaticamente pela classificação etária de segurança.',
    };
  }
  if (kind === 'video_18' && /\b(vazad[ao]|sem\s*consentimento|revenge|deepfake\s*real|nao\s*consensual)\b/i.test(combined)) {
    return {
      status: 'pending_review',
      allowed: true,
      visibleImmediately: false,
      reason: 'Enviado para revisão humana preventiva antes de ir ao Feed 18+.',
    };
  }
  return {
    status: 'approved',
    allowed: true,
    visibleImmediately: true,
    reason: '',
  };
}

function registerUploadedBlob(store, { hash, tempFilePath, mime, bytes, kind, ownerKey, title = '', caption = '', tags = [], durationSec = 0, currentUser = null }) {
  const ext = ALLOWED_MIME_MAP[mime] || '.bin';
  const mod = classifyContentForModeration({ hash, title, caption, tags, kind, store });
  if (!mod.allowed) {
    try { fs.unlinkSync(tempFilePath); } catch {}
    const err = new Error(mod.reason);
    err.statusCode = 403;
    err.moderationStatus = mod.status;
    throw err;
  }

  let deduplicated = false;
  let blob = store.blobs[hash];
  const now = Date.now();
  const adapter = getStorageAdapterInfo();

  if (blob && fs.existsSync(path.join(getBlobsDir(), `${hash}${blob.ext}`))) {
    deduplicated = true;
    blob.refCount = Number(blob.refCount || 0) + 1;
    blob.lastUsedAt = now;
    try { fs.unlinkSync(tempFilePath); } catch {}
  } else {
    const destName = `${hash}${ext}`;
    const destPath = path.join(getBlobsDir(), destName);
    fs.renameSync(tempFilePath, destPath);
    blob = {
      hash,
      ext,
      mime,
      bytes,
      refCount: 1,
      storageProvider: adapter.provider,
      storageKey: destName,
      createdAt: now,
      lastUsedAt: now,
    };
    store.blobs[hash] = blob;
  }

  const mediaId = `med_${crypto.randomBytes(6).toString('hex')}`;
  const url = `/api/klyra-media/blob/${hash}`;
  const record = {
    id: mediaId,
    ownerKey,
    ownerName: currentUser?.displayName || 'Usuário',
    kind,
    hash,
    mime,
    bytes,
    durationSec: Number(durationSec || 0),
    deduplicated,
    url,
    storageProvider: blob.storageProvider,
    moderationStatus: mod.status,
    deletedAt: 0,
    purgeAfterAt: 0,
    createdAt: now,
  };
  store.media.unshift(record);

  if (mod.status !== 'approved') {
    store.moderationQueue.unshift({
      id: `mod_${crypto.randomBytes(5).toString('hex')}`,
      targetType: 'media',
      targetId: mediaId,
      ownerKey,
      hash,
      reason: mod.reason,
      status: mod.status,
      autoScore: mod.status === 'pending_review' ? 0.65 : 1,
      createdAt: now,
      reviewedAt: 0,
      reviewedBy: '',
    });
  }

  return { record, blob, moderation: mod, deduplicated };
}

function createFeedVideo(store, payload, { ownerKey, currentUser = null }) {
  const now = Date.now();
  const title = Accounts.sanitizeText(payload.title || 'Clipe 18+', 90);
  const caption = Accounts.sanitizeMultilineText(payload.caption || '', 600);
  const tags = Array.isArray(payload.tags)
    ? payload.tags.slice(0, 8).map((t) => Accounts.sanitizeText(t, 28).replace(/^#+/, '')).filter(Boolean)
    : String(payload.tags || '').split(',').map((t) => Accounts.sanitizeText(t, 28).replace(/^#+/, '')).filter(Boolean).slice(0, 8);
  const videoUrl = String(payload.videoUrl || '').trim();
  const durationSec = Math.max(0, Number(payload.durationSec || 0));
  const bytes = Math.max(0, Number(payload.bytes || 0));
  const hash = String(payload.hash || '').trim().slice(0, 64);
  const characterId = Accounts.sanitizeText(payload.characterId || '', 64);
  const characterName = Accounts.sanitizeText(payload.characterName || '', 48);

  if (!videoUrl || (!videoUrl.startsWith('/api/klyra-media/blob/') && !/^https:\/\//i.test(videoUrl))) {
    const err = new Error('Informe um vídeo válido via upload ou link direto HTTPS.');
    err.statusCode = 400;
    throw err;
  }
  if (durationSec > MEDIA_LIMITS.video_18.maxDurationSec) {
    const err = new Error('O vídeo deve ter no máximo 17 minutos (1020 segundos).');
    err.statusCode = 400;
    throw err;
  }
  if (bytes > MEDIA_LIMITS.video_18.maxBytes) {
    const err = new Error('O vídeo excede o limite máximo de 10 GB.');
    err.statusCode = 413;
    throw err;
  }

  const plan = getOwnerPlan(store, ownerKey, currentUser);
  const existingCount = store.videos.filter((v) => v.ownerKey === ownerKey && !v.deletedAt).length;
  if (existingCount >= plan.maxVideos) {
    const err = new Error(`Limite de ${plan.maxVideos} vídeos do ${plan.label} atingido.`);
    err.statusCode = 429;
    throw err;
  }

  const mod = classifyContentForModeration({ hash, title, caption, tags, kind: 'video_18', store });
  if (!mod.allowed) {
    const err = new Error(mod.reason);
    err.statusCode = 403;
    err.moderationStatus = mod.status;
    throw err;
  }

  const video = {
    id: `vid_${crypto.randomBytes(6).toString('hex')}`,
    ownerKey,
    ownerId: currentUser?.id || '',
    authorName: currentUser?.displayName || 'Criador 18+',
    authorHandle: currentUser?.handle || '@criador',
    authorAvatar: currentUser?.avatar?.url || '',
    title,
    caption,
    tags,
    videoUrl,
    hash,
    bytes,
    durationSec,
    characterId,
    characterName,
    storageProvider: videoUrl.startsWith('https://') ? 'external_url' : getStorageAdapterInfo().provider,
    moderationStatus: mod.status,
    likes: 0,
    likedBy: [],
    savedBy: [],
    views: 0,
    commentCount: 0,
    deletedAt: 0,
    purgeAfterAt: 0,
    createdAt: now,
    updatedAt: now,
  };
  store.videos.unshift(video);

  if (mod.status !== 'approved') {
    store.moderationQueue.unshift({
      id: `mod_${crypto.randomBytes(5).toString('hex')}`,
      targetType: 'video',
      targetId: video.id,
      ownerKey,
      hash,
      reason: mod.reason,
      status: mod.status,
      autoScore: 0.65,
      createdAt: now,
      reviewedAt: 0,
      reviewedBy: '',
    });
  }

  return { video, moderation: mod };
}

function softDeleteVideo(store, videoId, ownerKey, isAdmin = false) {
  const video = store.videos.find((v) => v.id === videoId);
  if (!video) return null;
  if (video.ownerKey !== ownerKey && !isAdmin) {
    const err = new Error('Você só pode excluir os seus próprios vídeos.');
    err.statusCode = 403;
    throw err;
  }
  const now = Date.now();
  video.deletedAt = now;
  video.purgeAfterAt = now + SOFT_DELETE_RETENTION_MS;
  video.updatedAt = now;
  return video;
}

function restoreVideo(store, videoId, ownerKey, isAdmin = false) {
  const video = store.videos.find((v) => v.id === videoId);
  if (!video || !video.deletedAt) return null;
  if (video.ownerKey !== ownerKey && !isAdmin) {
    const err = new Error('Sem permissão para restaurar este vídeo.');
    err.statusCode = 403;
    throw err;
  }
  if (video.purgeAfterAt && Date.now() > video.purgeAfterAt) {
    const err = new Error('O prazo de retenção de 30 dias expirou.');
    err.statusCode = 410;
    throw err;
  }
  video.deletedAt = 0;
  video.purgeAfterAt = 0;
  video.updatedAt = Date.now();
  return video;
}

function runGarbageCollection(store, { graceMs = 15 * 60 * 1000 } = {}) {
  const now = Date.now();
  let removedBlobs = 0;
  let freedBytes = 0;

  // 1. Purge soft-deleted media & videos past 30-day retention
  const expiredMediaHashes = [];
  store.media = store.media.filter((m) => {
    if (m.deletedAt && m.purgeAfterAt && now >= m.purgeAfterAt) {
      if (m.hash) expiredMediaHashes.push(m.hash);
      return false;
    }
    return true;
  });
  store.videos = store.videos.filter((v) => {
    if (v.deletedAt && v.purgeAfterAt && now >= v.purgeAfterAt) {
      if (v.hash) expiredMediaHashes.push(v.hash);
      delete store.videoComments[v.id];
      return false;
    }
    return true;
  });

  for (const h of expiredMediaHashes) {
    if (store.blobs[h]) {
      store.blobs[h].refCount = Math.max(0, Number(store.blobs[h].refCount || 1) - 1);
    }
  }

  // 2. Recompute real refCount from active media + videos
  const activeRefs = new Map();
  for (const m of store.media) {
    if (m.hash) activeRefs.set(m.hash, (activeRefs.get(m.hash) || 0) + 1);
  }
  for (const v of store.videos) {
    if (v.hash) activeRefs.set(v.hash, (activeRefs.get(v.hash) || 0) + 1);
  }

  const blobsDir = getBlobsDir();
  for (const [hash, blob] of Object.entries(store.blobs)) {
    const refs = activeRefs.get(hash) || 0;
    blob.refCount = refs;
    if (refs <= 0 && now - Number(blob.lastUsedAt || blob.createdAt || 0) >= graceMs) {
      const fp = path.join(blobsDir, `${hash}${blob.ext || '.bin'}`);
      if (fs.existsSync(fp)) {
        try {
          freedBytes += fs.statSync(fp).size;
          fs.unlinkSync(fp);
        } catch {}
      }
      delete store.blobs[hash];
      removedBlobs += 1;
    }
  }

  const entry = { at: now, removedBlobs, freedBytes };
  store.gcHistory = [entry, ...(store.gcHistory || [])].slice(0, 40);
  return entry;
}

module.exports = {
  MEDIA_LIMITS,
  PLAN_QUOTAS,
  SOFT_DELETE_RETENTION_MS,
  ALLOWED_MIME_MAP,
  getBlobsDir,
  getStorageAdapterInfo,
  readMediaStore,
  writeMediaStore,
  detectMimeFromMagicBytes,
  isMimeAllowedForKind,
  getOwnerPlan,
  getOwnerUsageSummary,
  classifyContentForModeration,
  registerUploadedBlob,
  createFeedVideo,
  softDeleteVideo,
  restoreVideo,
  runGarbageCollection,
};
