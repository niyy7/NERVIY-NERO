const crypto = require('node:crypto');
const Accounts = require('../lib/accountsCore');
const ArvionCore = require('../lib/arvionCore');
const MusicCore = require('../lib/musicCore');
const ApiSecurity = require('../lib/apiSecurity');
const {
  getCurrentUser,
  checkSameOrigin,
  signToken,
  verifyToken,
  parseCookies,
  buildCookieString,
  appendSetCookie,
  getAppOrigin,
} = require('./auth');

const DurableApi = require('../lib/durableApi');
const SC_OAUTH_COOKIE = 'nexus_sc_oauth';

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function sendPopupHtml(res, ok, payload) {
  res.statusCode = ok ? 200 : 400;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const safePayload = JSON.stringify(payload).replace(/</g, '\\u003c');
  res.end(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>SoundCloud · NEXUS</title></head>
<body style="background:#030812;color:#e8f5ff;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center">
  <div>
    <h2>${ok ? 'SoundCloud conectado ao NEXUS' : 'Falha ao conectar SoundCloud'}</h2>
    <p>${ok ? 'Retornando ao aplicativo… Esta janela fechará automaticamente.' : String(payload?.error || 'Tente novamente.')}</p>
  </div>
  <script>
    try {
      if (window.opener) {
        window.opener.postMessage(${safePayload}, '*');
      }
    } catch {}
    setTimeout(() => { window.close(); }, ${ok ? 400 : 2500});
  </script>
</body></html>`);
}

function getSoundCloudConfig(req) {
  const clientId = (process.env.SOUNDCLOUD_CLIENT_ID || '').trim();
  const clientSecret = (process.env.SOUNDCLOUD_CLIENT_SECRET || '').trim();
  const baseOrigin = getAppOrigin(req);
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri: `${baseOrigin}/auth/callback/soundcloud`,
  };
}

function createPkce() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

function parseBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return { error: 'JSON inválido.' };
    }
  }
  return { data: body || {} };
}

async function fetchSoundCloudOEmbed(officialUrl) {
  const apiUrl = `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(officialUrl)}`;
  const r = await fetch(apiUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'NEXUS-ORION' },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) {
    throw new Error(`SoundCloud não retornou metadados públicos para esta URL (HTTP ${r.status}).`);
  }
  const data = await r.json().catch(() => ({}));
  return {
    url: officialUrl,
    title: Accounts.sanitizeText(data.title || 'Faixa SoundCloud', 120),
    artist: Accounts.sanitizeText(data.author_name || 'Artista SoundCloud', 80),
    authorUrl: data.author_url || '',
    artworkUrl: /^https:\/\//i.test(String(data.thumbnail_url || '')) ? String(data.thumbnail_url) : '',
    widgetUrl: MusicCore.buildSoundCloudWidgetUrl(officialUrl),
  };
}

async function handleSoundCloudCallback(req, res) {
  const url = new URL(req.url || '/auth/callback/soundcloud', 'http://localhost');
  const errParam = url.searchParams.get('error');
  if (errParam) {
    return sendPopupHtml(res, false, { type: 'SOUNDCLOUD_OAUTH_ERROR', error: errParam });
  }
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(req);
  const tmp = verifyToken(cookies[SC_OAUTH_COOKIE]);
  appendSetCookie(res, buildCookieString(SC_OAUTH_COOKIE, '', req, 0));

  if (!tmp || tmp.provider !== 'soundcloud' || tmp.state !== state || !code || !tmp.userId) {
    return sendPopupHtml(res, false, { type: 'SOUNDCLOUD_OAUTH_ERROR', error: 'Sessão OAuth inválida ou expirada.' });
  }

  const cfg = getSoundCloudConfig(req);
  if (!cfg.configured) {
    return sendPopupHtml(res, false, { type: 'SOUNDCLOUD_OAUTH_ERROR', error: 'SoundCloud OAuth não configurado no servidor.' });
  }

  try {
    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      code_verifier: tmp.verifier,
      code,
    });
    const tokenRes = await fetch('https://secure.soundcloud.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: params.toString(),
      signal: AbortSignal.timeout(12000),
    });
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || `HTTP ${tokenRes.status}`);
    }

    let me = {};
    const meRes = await fetch('https://api.soundcloud.com/me', {
      headers: { Authorization: `OAuth ${tokenData.access_token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (meRes.ok) {
      me = await meRes.json().catch(() => ({}));
    }

    const store = MusicCore.readMusicStore();
    store.connections[tmp.userId] = store.connections[tmp.userId] || {};
    store.connections[tmp.userId].soundcloud = {
      externalId: String(me.id || ''),
      username: Accounts.sanitizeText(me.username || me.full_name || 'SoundCloud User', 60),
      avatarUrl: /^https:\/\//i.test(String(me.avatar_url || '')) ? me.avatar_url : '',
      permalinkUrl: /^https:\/\//i.test(String(me.permalink_url || '')) ? me.permalink_url : '',
      scope: String(tokenData.scope || ''),
      tokenEnc: ArvionCore.encryptSecret(tokenData.access_token),
      connectedAt: Date.now(),
    };
    MusicCore.writeMusicStore(store);

    return sendPopupHtml(res, true, { type: 'SOUNDCLOUD_OAUTH_SUCCESS', provider: 'soundcloud' });
  } catch (err) {
    return sendPopupHtml(res, false, { type: 'SOUNDCLOUD_OAUTH_ERROR', error: err.message });
  }
}

async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url || '/api/music', 'http://localhost');
  const action = url.searchParams.get('action') || 'overview';
  if (req.method === 'GET' && action === 'oauth_callback') {
    return handleSoundCloudCallback(req, res);
  }
  const currentUser = getCurrentUser(req);
  if (process.env.NEXUS_CLOSED_BETA !== '0' && !currentUser) {
    return sendJson(res, 401, { error: 'Beta Fechada: faça login com uma conta aprovada para acessar o Hub Musical.' });
  }
  if (currentUser) {
    const betaCheck = Accounts.checkBetaFeatureAccess(currentUser, 'music');
    if (!betaCheck.allowed) {
      return sendJson(res, 403, {
        error: betaCheck.error,
        accessStatus: betaCheck.accessStatus,
        permissionBlocked: betaCheck.permissionBlocked,
      });
    }
  }
  const scCfg = getSoundCloudConfig(req);

  if (req.method === 'GET' && action === 'oauth_url') {
    if (!currentUser) return sendJson(res, 401, { error: 'Faça login no NEXUS antes de conectar sua conta SoundCloud.' });
    if (!scCfg.configured) {
      return sendJson(res, 503, {
        error: 'SoundCloud OAuth pendente de configuração no servidor (defina SOUNDCLOUD_CLIENT_ID e SOUNDCLOUD_CLIENT_SECRET).',
        redirectUri: scCfg.redirectUri,
      });
    }
    const state = crypto.randomBytes(20).toString('base64url');
    const pkce = createPkce();
    const tmpToken = signToken({
      provider: 'soundcloud',
      state,
      verifier: pkce.verifier,
      userId: currentUser.id,
      exp: Date.now() + 10 * 60 * 1000,
    });
    appendSetCookie(res, buildCookieString(SC_OAUTH_COOKIE, tmpToken, req, 600));

    const authParams = new URLSearchParams({
      client_id: scCfg.clientId,
      redirect_uri: scCfg.redirectUri,
      response_type: 'code',
      code_challenge: pkce.challenge,
      code_challenge_method: 'S256',
      state,
    });
    return sendJson(res, 200, {
      ok: true,
      url: `https://secure.soundcloud.com/authorize?${authParams.toString()}`,
      redirectUri: scCfg.redirectUri,
    });
  }

  if (req.method === 'GET' && action === 'resolve_oembed') {
    if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
    const rawUrl = url.searchParams.get('url') || '';
    const checked = MusicCore.parseOfficialSoundCloudUrl(rawUrl);
    if (!checked.ok) return sendJson(res, 400, { error: checked.error });
    try {
      const meta = await fetchSoundCloudOEmbed(checked.url);
      return sendJson(res, 200, { ok: true, track: meta });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'GET' && action === 'overview') {
    if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
    const musicStore = MusicCore.readMusicStore();
    const accountsStore = Accounts.readStore();
    const conn = musicStore.connections[currentUser.id]?.soundcloud || null;
    const playlists = musicStore.playlists.filter((p) => p.isPublic || p.ownerId === currentUser.id);
    const myStats = musicStore.userStats[currentUser.id] || { totalSeconds: 0, completedTracks: 0, totalPlays: 0, lastPlayedAt: null };
    const myAct = musicStore.activities[currentUser.id] || { shareEnabled: false, currentTrack: null };
    const myHistory = musicStore.playEvents.filter((e) => e.userId === currentUser.id).slice(0, 20);

    const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
    return sendJson(res, 200, {
      ok: true,
      creatorAccountEmail: isCreator ? Accounts.CREATOR_EMAIL : '',
      soundcloud: {
        oauthConfigured: scCfg.configured,
        redirectUri: scCfg.redirectUri,
        creatorAccountEmail: isCreator ? Accounts.CREATOR_EMAIL : '',
        connected: Boolean(conn),
        profile: conn ? {
          username: conn.username,
          avatarUrl: conn.avatarUrl,
          permalinkUrl: conn.permalinkUrl,
          connectedAt: conn.connectedAt,
        } : null,
        apiLimitations: conn
          ? 'Reprodução via SoundCloud Widget API oficial; criação/edição de playlists remotas depende dos escopos aprovados no app SoundCloud.'
          : 'Modo público via SoundCloud Widget API oficial e oEmbed ativo. Conecte sua conta OAuth para vincular seu perfil SoundCloud.',
      },
      playlists,
      shareEnabled: Boolean(myAct.shareEnabled),
      currentTrack: myAct.currentTrack || null,
      myStats,
      myHistory,
      sharedActivity: MusicCore.getSharedMusicalActivity(musicStore, accountsStore),
      rankings: MusicCore.getMusicRankings(musicStore, accountsStore),
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
  }
  if (!currentUser) {
    return sendJson(res, 401, { error: 'Autenticação necessária.' });
  }

  const parsed = parseBody(req);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const body = parsed.data;
  const postAction = body.action || action;
  const musicStore = MusicCore.readMusicStore();

  if (postAction === 'disconnect_soundcloud') {
    if (musicStore.connections[currentUser.id]) {
      delete musicStore.connections[currentUser.id].soundcloud;
      MusicCore.writeMusicStore(musicStore);
    }
    return sendJson(res, 200, { ok: true });
  }

  if (postAction === 'toggle_share') {
    const enabled = Boolean(body.shareEnabled);
    musicStore.activities[currentUser.id] = musicStore.activities[currentUser.id] || {
      userId: currentUser.id,
      shareEnabled: false,
      currentTrack: null,
      updatedAt: Date.now(),
    };
    musicStore.activities[currentUser.id].shareEnabled = enabled;
    MusicCore.writeMusicStore(musicStore);
    return sendJson(res, 200, { ok: true, shareEnabled: enabled });
  }

  if (postAction === 'save_playlist') {
    try {
      const pl = MusicCore.createOrUpdatePlaylist(musicStore, currentUser, body);
      MusicCore.writeMusicStore(musicStore);
      return sendJson(res, 200, { ok: true, playlist: pl });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'add_track') {
    try {
      let trackMeta = body;
      const checked = MusicCore.parseOfficialSoundCloudUrl(body.url);
      if (!checked.ok) return sendJson(res, 400, { error: checked.error });
      if (!body.title) {
        try {
          trackMeta = await fetchSoundCloudOEmbed(checked.url);
        } catch {
          trackMeta = { url: checked.url, title: 'Faixa SoundCloud', artist: 'SoundCloud' };
        }
      }
      const pl = MusicCore.addTrackToPlaylist(musicStore, currentUser, body.playlistId, trackMeta);
      MusicCore.writeMusicStore(musicStore);
      return sendJson(res, 200, { ok: true, playlist: pl });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'reorder_tracks') {
    try {
      const pl = MusicCore.reorderPlaylistTracks(musicStore, currentUser, body.playlistId, body.orderedIds);
      MusicCore.writeMusicStore(musicStore);
      return sendJson(res, 200, { ok: true, playlist: pl });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'playback_event') {
    try {
      const resEvt = MusicCore.recordPlaybackEvent(musicStore, currentUser, body);
      MusicCore.writeMusicStore(musicStore);
      let veyraReward = 0;
      if (resEvt.newlyCompleted) {
        const accStore = Accounts.readStore();
        const uIdx = accStore.users.findIndex((u) => u.id === currentUser.id);
        if (uIdx >= 0) {
          const credit = Accounts.creditVeyra(
            accStore.users[uIdx],
            20,
            'Faixa musical concluída no SoundCloud Hub',
            `music-complete:${currentUser.id}:${body.idempotencyKey}`,
          );
          if (credit.credited) {
            veyraReward = 20;
            Accounts.writeStore(accStore);
          }
        }
      }
      return sendJson(res, 200, { ok: true, ...resEvt, veyraReward });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  return sendJson(res, 400, { error: 'Ação POST desconhecida.' });
}

module.exports = (req, res) => DurableApi.runDurableHandler(req, res, ['accounts', 'music'], handler);
module.exports.handleSoundCloudCallback = (req, res) => DurableApi.runDurableHandler(req, res, ['music'], () => handleSoundCloudCallback(req, res));
