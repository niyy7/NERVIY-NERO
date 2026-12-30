const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Media = require('../lib/klyraMediaStore');
const Accounts = require('../lib/accountsCore');
const Klyra = require('../lib/klyraCore');
const { getCurrentUser, checkSameOrigin } = require('./auth');

const uploadRateMap = new Map();
const UPLOAD_RATE_WINDOW_MS = 60_000;
const UPLOAD_RATE_MAX = 20;

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function resolveOwnerKey(req, user) {
  if (user?.id) return `usr:${user.id}`;
  const rawSid = String(req.headers?.['x-klyra-guest-id'] || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (rawSid && rawSid.length >= 6) return `guest:${rawSid}`;
  return 'guest:default';
}

function checkUploadRateLimit(req, ownerKey) {
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'local';
  const key = `${ip}:${ownerKey}`;
  const now = Date.now();
  const list = (uploadRateMap.get(key) || []).filter((ts) => now - ts < UPLOAD_RATE_WINDOW_MS);
  if (list.length >= UPLOAD_RATE_MAX) return false;
  list.push(now);
  uploadRateMap.set(key, list);
  return true;
}

function verifyAppCheckIfRequired(req) {
  if (process.env.REQUIRE_APP_CHECK === '1') {
    const token = String(req.headers?.['x-firebase-appcheck'] || '').trim();
    if (!token || token.length < 16) {
      return { ok: false, error: 'Validação de segurança (App Check / reCAPTCHA) obrigatória para upload.' };
    }
  }
  return { ok: true };
}

function parseJsonBody(req) {
  return new Promise((resolve) => {
    if (req.body && typeof req.body === 'object') return resolve(req.body);
    let raw = '';
    let aborted = false;
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        aborted = true;
        req.destroy();
        resolve({});
      }
    });
    req.on('end', () => {
      if (aborted) return;
      try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

function canOwnerAccessAdult(ownerKey) {
  try {
    const store = Klyra.readKlyraStore();
    const s = Klyra.getUserSettings(store, ownerKey);
    return Boolean(
      s.isAdultVerified
      && s.communityTier === 'adult_18'
      && !s.ageContested
      && !s.pureMode
      && !s.parentalControl
      && (!s.ageRevalidateAfter || Date.now() <= Number(s.ageRevalidateAfter))
    );
  } catch {
    return false;
  }
}

async function handleStreamUpload(req, res) {
  if (!checkSameOrigin(req)) return sendJson(res, 403, { error: 'Origem não autorizada.' });
  const appCheck = verifyAppCheckIfRequired(req);
  if (!appCheck.ok) return sendJson(res, 403, { error: appCheck.error, appCheckRequired: true });

  const currentUser = getCurrentUser(req);
  const ownerKey = resolveOwnerKey(req, currentUser);
  if (!checkUploadRateLimit(req, ownerKey)) {
    return sendJson(res, 429, { error: 'Muitos envios em sequência. Aguarde um minuto.' });
  }

  const kind = String(req.query?.kind || req.headers?.['x-media-kind'] || 'photo').trim();
  const limit = Media.MEDIA_LIMITS[kind];
  if (!limit) return sendJson(res, 400, { error: 'Tipo de mídia inválido.' });

  if (kind === 'video_18' && !canOwnerAccessAdult(ownerKey)) {
    return sendJson(res, 403, { error: 'O envio de vídeos 18+ exige verificação de idade 18+ ativa.', ageRestricted: true });
  }

  const declaredLength = Number(req.headers['content-length'] || 0);
  if (declaredLength > limit.maxBytes) {
    return sendJson(res, 413, { error: `Arquivo excede o limite de ${Math.round(limit.maxBytes / (1024 * 1024))} MB.` });
  }

  const durationSec = Math.max(0, Number(req.query?.durationSec || req.headers?.['x-media-duration'] || 0));
  if (kind === 'video_18' && durationSec > (limit.maxDurationSec || 1020)) {
    return sendJson(res, 400, { error: 'O vídeo deve ter no máximo 17 minutos (1020 segundos).' });
  }

  const store = Media.readMediaStore();
  const usage = Media.getOwnerUsageSummary(store, ownerKey, currentUser);
  if (declaredLength > 0 && usage.usedBytes + declaredLength > usage.maxTotalBytes) {
    return sendJson(res, 413, { error: `Cota do ${usage.planLabel} atingida. Exclua arquivos antigos ou use link HTTPS.` });
  }

  const tmpName = `.upload_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.tmp`;
  const tmpPath = path.join(Media.getBlobsDir(), tmpName);
  const ws = fs.createWriteStream(tmpPath);
  const hashObj = crypto.createHash('sha256');
  let received = 0;
  let headBuf = Buffer.alloc(0);
  let exceeded = false;

  req.on('data', (chunk) => {
    if (exceeded) return;
    received += chunk.length;
    if (received > limit.maxBytes || usage.usedBytes + received > usage.maxTotalBytes) {
      exceeded = true;
      ws.destroy();
      try { fs.unlinkSync(tmpPath); } catch {}
      sendJson(res, 413, { error: `Limite excedido (${limit.label} / ${usage.planLabel}).` });
      req.destroy();
      return;
    }
    if (headBuf.length < 32) {
      headBuf = Buffer.concat([headBuf, chunk.subarray(0, 32 - headBuf.length)]);
    }
    hashObj.update(chunk);
    if (!ws.write(chunk)) {
      req.pause();
      ws.once('drain', () => req.resume());
    }
  });

  req.on('error', () => {
    ws.destroy();
    try { fs.unlinkSync(tmpPath); } catch {}
  });

  req.on('end', () => {
    if (exceeded) return;
    ws.end(() => {
      try {
        if (received <= 0) {
          try { fs.unlinkSync(tmpPath); } catch {}
          return sendJson(res, 400, { error: 'Arquivo vazio recebido.' });
        }
        const detectedMime = Media.detectMimeFromMagicBytes(headBuf, req.headers['content-type'] || req.query?.mime || '');
        if (!detectedMime || !Media.isMimeAllowedForKind(detectedMime, kind)) {
          try { fs.unlinkSync(tmpPath); } catch {}
          return sendJson(res, 415, { error: `Formato de arquivo não permitido para ${limit.label}.` });
        }
        const hash = hashObj.digest('hex');
        const title = decodeURIComponent(String(req.headers['x-media-title'] || req.query?.title || ''));
        const caption = decodeURIComponent(String(req.headers['x-media-caption'] || req.query?.caption || ''));
        const tagsRaw = decodeURIComponent(String(req.headers['x-media-tags'] || req.query?.tags || ''));
        const tags = tagsRaw ? tagsRaw.split(',').map((t) => t.trim()).filter(Boolean) : [];

        const latestStore = Media.readMediaStore();
        const { record, deduplicated, moderation } = Media.registerUploadedBlob(latestStore, {
          hash,
          tempFilePath: tmpPath,
          mime: detectedMime,
          bytes: received,
          kind,
          ownerKey,
          title,
          caption,
          tags,
          durationSec,
          currentUser,
        });
        Media.writeMediaStore(latestStore);

        return sendJson(res, 200, {
          ok: true,
          media: record,
          url: record.url,
          hash,
          bytes: received,
          mime: detectedMime,
          deduplicated,
          moderation,
          quota: Media.getOwnerUsageSummary(latestStore, ownerKey, currentUser),
        });
      } catch (err) {
        try { fs.unlinkSync(tmpPath); } catch {}
        return sendJson(res, err.statusCode || 500, { error: err.message || 'Falha ao salvar mídia.' });
      }
    });
  });
}

function handleBlobPlayback(req, res, hashParam) {
  const hash = String(hashParam || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) return sendJson(res, 400, { error: 'Hash inválido.' });
  const store = Media.readMediaStore();
  const blob = store.blobs[hash];
  if (!blob) return sendJson(res, 404, { error: 'Mídia não encontrada.' });
  const filePath = path.join(Media.getBlobsDir(), `${hash}${blob.ext || '.bin'}`);
  if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: 'Arquivo indisponível.' });

  const stat = fs.statSync(filePath);
  const total = stat.size;
  const range = String(req.headers.range || '');

  res.setHeader('Content-Type', blob.mime || 'application/octet-stream');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (!match) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${total}`);
      return res.end();
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(total - 1, Number(match[2])) : Math.min(total - 1, start + (4 * 1024 * 1024) - 1);
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${total}`);
      return res.end();
    }
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', end - start + 1);
    return fs.createReadStream(filePath, { start, end }).pipe(res);
  }

  res.statusCode = 200;
  res.setHeader('Content-Length', total);
  return fs.createReadStream(filePath).pipe(res);
}

async function handleApi(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname || '';

  // Stream upload endpoint (raw binary, bypasses express.json)
  if (pathname === '/api/klyra-media/upload' && req.method === 'POST') {
    return handleStreamUpload(req, res);
  }

  // Range playback endpoint
  if (pathname.startsWith('/api/klyra-media/blob/') && (req.method === 'GET' || req.method === 'HEAD')) {
    const hash = pathname.slice('/api/klyra-media/blob/'.length).split('/')[0];
    return handleBlobPlayback(req, res, hash);
  }

  const currentUser = getCurrentUser(req);
  const ownerKey = resolveOwnerKey(req, currentUser);
  const isAdmin = Accounts.isVerifiedCreatorUser(currentUser);
  const action = String(url.searchParams.get('action') || '');
  const store = Media.readMediaStore();

  if (req.method === 'GET') {
    if (action === 'quota') {
      return sendJson(res, 200, {
        ok: true,
        limits: Media.MEDIA_LIMITS,
        quota: Media.getOwnerUsageSummary(store, ownerKey, currentUser),
        adapter: Media.getStorageAdapterInfo(),
      });
    }

    if (action === 'feed_videos') {
      if (!canOwnerAccessAdult(ownerKey)) {
        return sendJson(res, 403, { error: 'O Feed de Vídeos 18+ exige verificação de idade 18+ ativa.', ageRestricted: true });
      }
      const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));
      const limit = Math.min(25, Math.max(1, Number(url.searchParams.get('limit') || 10)));
      const tab = String(url.searchParams.get('tab') || 'for_you');
      let list = store.videos.filter((v) => !v.deletedAt && (v.moderationStatus === 'approved' || v.ownerKey === ownerKey || isAdmin));
      if (tab === 'mine') list = list.filter((v) => v.ownerKey === ownerKey);
      else if (tab === 'saved') list = list.filter((v) => Array.isArray(v.savedBy) && v.savedBy.includes(ownerKey));
      else if (tab === 'trash') list = store.videos.filter((v) => v.deletedAt && (v.ownerKey === ownerKey || isAdmin));
      else if (tab === 'trending') list = [...list].sort((a, b) => (b.likes * 3 + b.views) - (a.likes * 3 + a.views));

      const slice = list.slice(offset, offset + limit).map((v) => ({
        ...v,
        likedByMe: Array.isArray(v.likedBy) && v.likedBy.includes(ownerKey),
        savedByMe: Array.isArray(v.savedBy) && v.savedBy.includes(ownerKey),
        canDelete: v.ownerKey === ownerKey || isAdmin,
        commentsCount: (store.videoComments[v.id] || []).length,
      }));
      return sendJson(res, 200, {
        ok: true,
        videos: slice,
        total: list.length,
        hasMore: offset + limit < list.length,
        quota: Media.getOwnerUsageSummary(store, ownerKey, currentUser),
        limits: Media.MEDIA_LIMITS,
      });
    }

    if (action === 'video_comments') {
      if (!canOwnerAccessAdult(ownerKey)) {
        return sendJson(res, 403, { error: 'Restrito a contas verificadas 18+.', ageRestricted: true });
      }
      const videoId = String(url.searchParams.get('videoId') || '');
      const list = (store.videoComments[videoId] || []).map((c) => ({
        ...c,
        likedByMe: Array.isArray(c.likedBy) && c.likedBy.includes(ownerKey),
        canDelete: c.ownerKey === ownerKey || isAdmin,
      }));
      return sendJson(res, 200, { ok: true, comments: list });
    }

    if (action === 'moderation_queue') {
      if (!isAdmin) return sendJson(res, 403, { error: 'Acesso restrito ao Criador/Admin.' });
      return sendJson(res, 200, {
        ok: true,
        queue: store.moderationQueue.slice(0, 100),
        reports: store.reports.slice(0, 100),
        gcHistory: store.gcHistory.slice(0, 20),
      });
    }

    return sendJson(res, 400, { error: 'Ação GET inválida.' });
  }

  if (req.method === 'POST') {
    if (!checkSameOrigin(req)) return sendJson(res, 403, { error: 'Origem não autorizada.' });
    const body = await parseJsonBody(req);
    const postAction = String(body.action || action || '');

    if (postAction === 'publish_video') {
      if (!canOwnerAccessAdult(ownerKey)) {
        return sendJson(res, 403, { error: 'Publicação no Feed 18+ exige verificação de idade 18+ ativa.', ageRestricted: true });
      }
      try {
        const resObj = Media.createFeedVideo(store, body, { ownerKey, currentUser });
        Media.writeMediaStore(store);
        return sendJson(res, 200, {
          ok: true,
          video: resObj.video,
          moderation: resObj.moderation,
          quota: Media.getOwnerUsageSummary(store, ownerKey, currentUser),
        });
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { error: err.message, moderationStatus: err.moderationStatus });
      }
    }

    if (postAction === 'toggle_video_like') {
      const v = store.videos.find((x) => x.id === String(body.videoId || '') && !x.deletedAt);
      if (!v) return sendJson(res, 404, { error: 'Vídeo não encontrado.' });
      v.likedBy = Array.isArray(v.likedBy) ? v.likedBy : [];
      const has = v.likedBy.includes(ownerKey);
      v.likedBy = has ? v.likedBy.filter((k) => k !== ownerKey) : [...v.likedBy, ownerKey];
      v.likes = v.likedBy.length;
      Media.writeMediaStore(store);
      return sendJson(res, 200, { ok: true, liked: !has, likes: v.likes });
    }

    if (postAction === 'toggle_video_save') {
      const v = store.videos.find((x) => x.id === String(body.videoId || '') && !x.deletedAt);
      if (!v) return sendJson(res, 404, { error: 'Vídeo não encontrado.' });
      v.savedBy = Array.isArray(v.savedBy) ? v.savedBy : [];
      const has = v.savedBy.includes(ownerKey);
      v.savedBy = has ? v.savedBy.filter((k) => k !== ownerKey) : [...v.savedBy, ownerKey];
      Media.writeMediaStore(store);
      return sendJson(res, 200, { ok: true, saved: !has });
    }

    if (postAction === 'post_video_comment') {
      if (!canOwnerAccessAdult(ownerKey)) return sendJson(res, 403, { error: 'Restrito a contas 18+.' });
      const videoId = String(body.videoId || '');
      const v = store.videos.find((x) => x.id === videoId && !x.deletedAt);
      if (!v) return sendJson(res, 404, { error: 'Vídeo não encontrado.' });
      const text = Accounts.sanitizeMultilineText(body.text || '', 400);
      if (!text) return sendJson(res, 400, { error: 'Escreva um comentário.' });
      const comment = {
        id: `vc_${crypto.randomBytes(5).toString('hex')}`,
        ownerKey,
        authorName: currentUser?.displayName || 'Usuário',
        authorAvatar: currentUser?.avatar?.url || '',
        text,
        likes: 0,
        likedBy: [],
        createdAt: Date.now(),
      };
      store.videoComments[videoId] = [comment, ...(store.videoComments[videoId] || [])].slice(0, 200);
      v.commentCount = store.videoComments[videoId].length;
      Media.writeMediaStore(store);
      return sendJson(res, 200, { ok: true, comments: store.videoComments[videoId], commentCount: v.commentCount });
    }

    if (postAction === 'delete_video_comment') {
      const videoId = String(body.videoId || '');
      const commentId = String(body.commentId || '');
      const list = store.videoComments[videoId] || [];
      const target = list.find((c) => c.id === commentId);
      if (!target) return sendJson(res, 404, { error: 'Comentário não encontrado.' });
      if (target.ownerKey !== ownerKey && !isAdmin) return sendJson(res, 403, { error: 'Sem permissão.' });
      store.videoComments[videoId] = list.filter((c) => c.id !== commentId);
      const v = store.videos.find((x) => x.id === videoId);
      if (v) v.commentCount = store.videoComments[videoId].length;
      Media.writeMediaStore(store);
      return sendJson(res, 200, { ok: true, comments: store.videoComments[videoId] });
    }

    if (postAction === 'delete_video') {
      try {
        const v = Media.softDeleteVideo(store, String(body.videoId || ''), ownerKey, isAdmin);
        if (!v) return sendJson(res, 404, { error: 'Vídeo não encontrado.' });
        Media.writeMediaStore(store);
        return sendJson(res, 200, { ok: true, video: v, retentionDays: 30 });
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { error: err.message });
      }
    }

    if (postAction === 'restore_video') {
      try {
        const v = Media.restoreVideo(store, String(body.videoId || ''), ownerKey, isAdmin);
        if (!v) return sendJson(res, 404, { error: 'Vídeo não encontrado na lixeira.' });
        Media.writeMediaStore(store);
        return sendJson(res, 200, { ok: true, video: v });
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { error: err.message });
      }
    }

    if (postAction === 'report_video') {
      const videoId = String(body.videoId || '');
      const reason = Accounts.sanitizeText(body.reason || 'Outro', 60);
      const details = Accounts.sanitizeMultilineText(body.details || '', 400);
      const report = {
        id: `rep_${crypto.randomBytes(5).toString('hex')}`,
        targetType: 'video',
        targetId: videoId,
        ownerKey,
        reason,
        details,
        status: 'pending_review',
        createdAt: Date.now(),
      };
      store.reports.unshift(report);
      if (/menor|underage|csam|idade/i.test(`${reason} ${details}`)) {
        const v = store.videos.find((x) => x.id === videoId);
        if (v) v.moderationStatus = 'pending_review';
      }
      Media.writeMediaStore(store);
      return sendJson(res, 200, { ok: true, report });
    }

    if (postAction === 'run_gc') {
      if (!isAdmin) return sendJson(res, 403, { error: 'Acesso restrito ao Criador/Admin.' });
      const result = Media.runGarbageCollection(store);
      Media.writeMediaStore(store);
      return sendJson(res, 200, { ok: true, gc: result });
    }

    return sendJson(res, 400, { error: 'Ação POST inválida.' });
  }

  return sendJson(res, 405, { error: 'Método não permitido.' });
}

module.exports = handleApi;
