const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Accounts = require('./accountsCore');
const DurableState = require('./durableStateStore');

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

function getMusicStorePath() {
  if (process.env.NEXUS_MUSIC_FILE) return process.env.NEXUS_MUSIC_FILE;
  const dir = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
  return path.join(dir, 'nexus-music.json');
}

function defaultMusicStore() {
  return {
    connections: {}, // userId -> { soundcloud: { externalId, username, avatarUrl, permalinkUrl, connectedAt, scope, tokenEnc } }
    playlists: [],   // { id, ownerId, title, description, source, isPublic, tracks: [], createdAt, updatedAt }
    activities: {},  // userId -> { userId, shareEnabled, currentTrack, updatedAt }
    playEvents: [],  // { id, idempotencyKey, userId, trackUrl, title, artist, artworkUrl, listenedSeconds, completed, at }
    userStats: {},   // userId -> { totalSeconds, completedTracks, totalPlays, lastPlayedAt }
  };
}

function readMusicStore(filePath = getMusicStorePath()) {
  try {
    let parsed = filePath === getMusicStorePath() ? DurableState.readState('music') : null;
    if (parsed === null) {
      if (!fs.existsSync(filePath)) return defaultMusicStore();
      parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
    const base = defaultMusicStore();
    return {
      connections: parsed?.connections && typeof parsed.connections === 'object' ? parsed.connections : base.connections,
      playlists: Array.isArray(parsed?.playlists) ? parsed.playlists : base.playlists,
      activities: parsed?.activities && typeof parsed.activities === 'object' ? parsed.activities : base.activities,
      playEvents: Array.isArray(parsed?.playEvents) ? parsed.playEvents : base.playEvents,
      userStats: parsed?.userStats && typeof parsed.userStats === 'object' ? parsed.userStats : base.userStats,
    };
  } catch (error) {
    if (error instanceof DurableState.DurableStateError) throw error;
    return defaultMusicStore();
  }
}

function writeMusicStore(store, filePath = getMusicStorePath()) {
  if (filePath === getMusicStorePath() && DurableState.writeState('music', store)) {
    return store;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function parseOfficialSoundCloudUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, error: 'Informe uma URL válida do SoundCloud.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Protocolo inválido.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'soundcloud.com' && host !== 'www.soundcloud.com' && host !== 'm.soundcloud.com') {
    return { ok: false, error: 'Informe um link oficial do domínio soundcloud.com.' };
  }
  const cleanUrl = `https://soundcloud.com${parsed.pathname.replace(/\/+$/, '')}`;
  if (cleanUrl === 'https://soundcloud.com') {
    return { ok: false, error: 'Informe o link de uma faixa, álbum ou playlist pública do SoundCloud.' };
  }
  return { ok: true, url: cleanUrl, isPlaylist: cleanUrl.includes('/sets/') };
}

function buildSoundCloudWidgetUrl(trackOrSetUrl) {
  const checked = parseOfficialSoundCloudUrl(trackOrSetUrl);
  if (!checked.ok) return '';
  const params = new URLSearchParams({
    url: checked.url,
    color: '#2ac8ff',
    auto_play: 'false',
    hide_related: 'true',
    show_comments: 'false',
    show_user: 'true',
    show_reposts: 'false',
    show_teaser: 'false',
    visual: 'false',
  });
  return `https://w.soundcloud.com/player/?${params.toString()}`;
}

function createOrUpdatePlaylist(store, user, payload = {}) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const title = Accounts.sanitizeText(payload.title || '', 80);
  if (title.length < 2) throw new Error('Nome da playlist deve ter pelo menos 2 caracteres.');
  const description = Accounts.sanitizeMultilineText(payload.description || '', 280);
  const isPublic = payload.isPublic !== false;
  const now = Date.now();

  if (payload.playlistId) {
    const pl = store.playlists.find((p) => p.id === payload.playlistId);
    if (!pl) throw new Error('Playlist não encontrada.');
    if (pl.ownerId !== user.id && !Accounts.isVerifiedCreatorUser(user)) {
      throw new Error('Sem permissão para editar esta playlist.');
    }
    pl.title = title;
    pl.description = description;
    pl.isPublic = isPublic;
    pl.updatedAt = now;
    return pl;
  }

  const created = {
    id: `pl_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: user.id,
    ownerUsername: user.username,
    title,
    description,
    source: 'nexus-collection',
    isPublic,
    tracks: [],
    createdAt: now,
    updatedAt: now,
  };
  store.playlists.unshift(created);
  store.playlists = store.playlists.slice(0, 120);
  return created;
}

function addTrackToPlaylist(store, user, playlistId, trackPayload = {}) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const pl = store.playlists.find((p) => p.id === playlistId);
  if (!pl) throw new Error('Playlist não encontrada.');
  if (pl.ownerId !== user.id && !Accounts.isVerifiedCreatorUser(user)) {
    throw new Error('Sem permissão para alterar esta playlist.');
  }
  const checked = parseOfficialSoundCloudUrl(trackPayload.url);
  if (!checked.ok) throw new Error(checked.error);
  const title = Accounts.sanitizeText(trackPayload.title || 'Faixa SoundCloud', 120);
  const artist = Accounts.sanitizeText(trackPayload.artist || 'SoundCloud', 80);
  const artworkUrl = /^https:\/\//i.test(String(trackPayload.artworkUrl || '')) ? String(trackPayload.artworkUrl).slice(0, 500) : '';
  const durationMs = Math.max(0, Math.min(3_600_000, Math.round(Number(trackPayload.durationMs || 0))));

  if (!pl.tracks.some((t) => t.url === checked.url)) {
    pl.tracks.push({
      id: `trk_${crypto.randomBytes(5).toString('hex')}`,
      url: checked.url,
      title,
      artist,
      artworkUrl,
      durationMs,
      widgetUrl: buildSoundCloudWidgetUrl(checked.url),
      addedAt: Date.now(),
    });
  }
  pl.updatedAt = Date.now();
  return pl;
}

function reorderPlaylistTracks(store, user, playlistId, orderedIds = []) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const pl = store.playlists.find((p) => p.id === playlistId);
  if (!pl) throw new Error('Playlist não encontrada.');
  if (pl.ownerId !== user.id && !Accounts.isVerifiedCreatorUser(user)) {
    throw new Error('Sem permissão para reordenar esta playlist.');
  }
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new Error('Informe a nova ordem de faixas.');
  }
  const map = new Map(pl.tracks.map((t) => [t.id, t]));
  const next = [];
  for (const id of orderedIds) {
    if (map.has(id)) {
      next.push(map.get(id));
      map.delete(id);
    }
  }
  for (const rest of map.values()) next.push(rest);
  pl.tracks = next;
  pl.updatedAt = Date.now();
  return pl;
}

function recordPlaybackEvent(store, user, payload = {}) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const checked = parseOfficialSoundCloudUrl(payload.url);
  if (!checked.ok) throw new Error(checked.error);
  const idempotencyKey = Accounts.sanitizeText(payload.idempotencyKey || '', 80);
  if (!idempotencyKey) throw new Error('Chave de sessão de reprodução obrigatória.');

  const deltaSeconds = Math.max(0, Math.min(300, Math.round(Number(payload.deltaSeconds || 0))));
  const completed = Boolean(payload.completed);
  const title = Accounts.sanitizeText(payload.title || 'Faixa SoundCloud', 120);
  const artist = Accounts.sanitizeText(payload.artist || 'Artista', 80);
  const artworkUrl = /^https:\/\//i.test(String(payload.artworkUrl || '')) ? String(payload.artworkUrl).slice(0, 500) : '';
  const now = Date.now();

  if (!store.userStats[user.id]) {
    store.userStats[user.id] = { totalSeconds: 0, completedTracks: 0, totalPlays: 0, lastPlayedAt: null };
  }
  const stats = store.userStats[user.id];

  const existingEvt = store.playEvents.find((e) => e.idempotencyKey === idempotencyKey && e.userId === user.id);
  let newlyCompleted = false;
  let newlyStarted = false;

  if (existingEvt) {
    if (deltaSeconds > 0) {
      existingEvt.listenedSeconds += deltaSeconds;
      stats.totalSeconds += deltaSeconds;
    }
    if (completed && !existingEvt.completed) {
      existingEvt.completed = true;
      stats.completedTracks += 1;
      newlyCompleted = true;
    }
    existingEvt.at = now;
  } else {
    newlyStarted = true;
    const evt = {
      id: `play_${crypto.randomBytes(6).toString('hex')}`,
      idempotencyKey,
      userId: user.id,
      trackUrl: checked.url,
      title,
      artist,
      artworkUrl,
      listenedSeconds: deltaSeconds,
      completed,
      at: now,
    };
    store.playEvents.unshift(evt);
    store.playEvents = store.playEvents.slice(0, 250);
    stats.totalPlays += 1;
    stats.totalSeconds += deltaSeconds;
    if (completed) {
      stats.completedTracks += 1;
      newlyCompleted = true;
    }
  }
  stats.lastPlayedAt = now;

  // Update shareable activity if user has sharing enabled (defaults to false unless opted-in)
  const curAct = store.activities[user.id] || { userId: user.id, shareEnabled: false, currentTrack: null, updatedAt: null };
  curAct.currentTrack = {
    url: checked.url,
    title,
    artist,
    artworkUrl,
    positionMs: Math.max(0, Math.round(Number(payload.positionMs || 0))),
    durationMs: Math.max(0, Math.round(Number(payload.durationMs || 0))),
    isPlaying: payload.isPlaying !== false,
    updatedAt: now,
  };
  curAct.updatedAt = now;
  store.activities[user.id] = curAct;

  return {
    duplicate: !newlyStarted,
    newlyCompleted,
    stats,
  };
}

function getSharedMusicalActivity(musicStore, accountsStore) {
  const usersById = new Map((accountsStore?.users || []).map((u) => [u.id, Accounts.toPublicProfile(u)]));
  const now = Date.now();
  return Object.values(musicStore.activities || {})
    .filter((a) => a.shareEnabled && a.currentTrack && (now - (a.updatedAt || 0)) < 24 * 60 * 60 * 1000)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 25)
    .map((a) => {
      const pub = usersById.get(a.userId);
      return {
        userId: a.userId,
        username: pub?.username || 'usuario',
        displayName: pub?.displayName || 'Usuário NEXUS',
        avatar: pub?.avatar || null,
        verified: Boolean(pub?.verified),
        isCreator: Boolean(pub?.isCreator),
        currentTrack: a.currentTrack,
        updatedAt: a.updatedAt,
      };
    });
}

function getMusicRankings(musicStore, accountsStore) {
  const usersById = new Map((accountsStore?.users || []).map((u) => [u.id, u]));
  return Object.entries(musicStore.userStats || {})
    .map(([userId, st]) => {
      const rawUser = usersById.get(userId);
      if (!rawUser) return null;
      if (rawUser.privacy?.showInLeaderboard === false) return null;
      const pub = Accounts.toPublicProfile(rawUser);
      return {
        userId,
        username: pub.username,
        displayName: pub.displayName,
        avatar: pub.avatar,
        verified: pub.verified,
        isCreator: pub.isCreator,
        totalSeconds: Math.max(0, Number(st.totalSeconds || 0)),
        completedTracks: Math.max(0, Number(st.completedTracks || 0)),
        totalPlays: Math.max(0, Number(st.totalPlays || 0)),
        lastPlayedAt: st.lastPlayedAt || null,
      };
    })
    .filter((r) => r && (r.totalSeconds > 0 || r.completedTracks > 0 || r.totalPlays > 0))
    .sort((a, b) => (b.totalSeconds - a.totalSeconds) || (b.completedTracks - a.completedTracks))
    .slice(0, 30)
    .map((r, idx) => ({ rank: idx + 1, ...r }));
}

module.exports = {
  getMusicStorePath,
  readMusicStore,
  writeMusicStore,
  parseOfficialSoundCloudUrl,
  buildSoundCloudWidgetUrl,
  createOrUpdatePlaylist,
  addTrackToPlaylist,
  reorderPlaylistTracks,
  recordPlaybackEvent,
  getSharedMusicalActivity,
  getMusicRankings,
};
