const crypto = require('node:crypto');
const Accounts = require('../lib/accountsCore');
const ArvionCore = require('../lib/arvionCore');
const MusicCore = require('../lib/musicCore');
const FlockCore = require('../lib/flockCore');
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
const TT_OAUTH_COOKIE = 'nexus_tt_oauth';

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
<html lang="pt-BR"><head><meta charset="utf-8"><title>TikTok · FLOCK</title></head>
<body style="background:#030812;color:#e8f5ff;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center">
  <div>
    <h2>${ok ? 'TikTok conectado ao FLOCK' : 'Falha ao conectar TikTok'}</h2>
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

function getTikTokConfig(req) {
  const clientKey = (process.env.TIKTOK_CLIENT_KEY || '').trim();
  const clientSecret = (process.env.TIKTOK_CLIENT_SECRET || '').trim();
  const baseOrigin = getAppOrigin(req);
  return {
    configured: Boolean(clientKey && clientSecret),
    clientKey,
    clientSecret,
    redirectUri: `${baseOrigin}/auth/callback/tiktok`,
  };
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

async function fetchTikTokOEmbed(officialUrl) {
  const apiUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(officialUrl)}`;
  const r = await fetch(apiUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'NEXUS-ORION' },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) {
    throw new Error(`TikTok não retornou metadados públicos para este vídeo (HTTP ${r.status}).`);
  }
  const data = await r.json().catch(() => ({}));
  return {
    url: officialUrl,
    title: Accounts.sanitizeText(data.title || 'Vídeo TikTok', 120),
    author: Accounts.sanitizeText(data.author_name || '', 80),
    thumbnailUrl: /^https:\/\//i.test(String(data.thumbnail_url || '')) ? String(data.thumbnail_url) : '',
  };
}

async function handleTikTokCallback(req, res) {
  const url = new URL(req.url || '/auth/callback/tiktok', 'http://localhost');
  const errParam = url.searchParams.get('error');
  if (errParam) {
    return sendPopupHtml(res, false, { type: 'TIKTOK_OAUTH_ERROR', error: errParam });
  }
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(req);
  const tmp = verifyToken(cookies[TT_OAUTH_COOKIE]);
  appendSetCookie(res, buildCookieString(TT_OAUTH_COOKIE, '', req, 0));

  if (!tmp || tmp.provider !== 'tiktok' || tmp.state !== state || !code || !tmp.userId) {
    return sendPopupHtml(res, false, { type: 'TIKTOK_OAUTH_ERROR', error: 'Sessão OAuth TikTok inválida ou expirada.' });
  }

  const cfg = getTikTokConfig(req);
  if (!cfg.configured) {
    return sendPopupHtml(res, false, { type: 'TIKTOK_OAUTH_ERROR', error: 'TikTok OAuth não configurado no servidor.' });
  }

  try {
    const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: cfg.clientKey,
        client_secret: cfg.clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: cfg.redirectUri,
        code_verifier: tmp.verifier,
      }).toString(),
      signal: AbortSignal.timeout(12000),
    });
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || `HTTP ${tokenRes.status}`);
    }

    let displayName = 'Conta TikTok';
    let openId = String(tokenData.open_id || '');
    const infoRes = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (infoRes.ok) {
      const infoJson = await infoRes.json().catch(() => ({}));
      const u = infoJson?.data?.user;
      if (u?.display_name) displayName = Accounts.sanitizeText(u.display_name, 60);
      if (u?.open_id) openId = String(u.open_id);
    }

    const store = FlockCore.readFlockStore();
    store.connections[tmp.userId] = store.connections[tmp.userId] || {};
    store.connections[tmp.userId].tiktok = {
      openId,
      displayName,
      tokenEnc: ArvionCore.encryptSecret(tokenData.access_token),
      connectedAt: Date.now(),
    };
    FlockCore.writeFlockStore(store);

    return sendPopupHtml(res, true, { type: 'TIKTOK_OAUTH_SUCCESS', provider: 'tiktok' });
  } catch (err) {
    return sendPopupHtml(res, false, { type: 'TIKTOK_OAUTH_ERROR', error: err.message });
  }
}

async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url || '/api/flock', 'http://localhost');
  const action = url.searchParams.get('action') || 'overview';
  if (req.method === 'GET' && action === 'oauth_callback') {
    return handleTikTokCallback(req, res);
  }
  const currentUser = getCurrentUser(req);
  if (process.env.NEXUS_CLOSED_BETA !== '0' && !currentUser) {
    return sendJson(res, 401, { error: 'Beta Fechada: faça login com uma conta aprovada para acessar o FLOCK.' });
  }
  if (currentUser) {
    const betaCheck = Accounts.checkBetaFeatureAccess(currentUser, 'flock');
    if (!betaCheck.allowed) {
      return sendJson(res, 403, {
        error: betaCheck.error,
        accessStatus: betaCheck.accessStatus,
        permissionBlocked: betaCheck.permissionBlocked,
      });
    }
  }
  const ttCfg = getTikTokConfig(req);

  if (req.method === 'GET' && action === 'tiktok_oauth_url') {
    if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
    if (!ttCfg.configured) {
      return sendJson(res, 503, {
        error: 'TikTok OAuth pendente de configuração no servidor (defina TIKTOK_CLIENT_KEY e TIKTOK_CLIENT_SECRET).',
        redirectUri: ttCfg.redirectUri,
      });
    }
    const state = crypto.randomBytes(20).toString('base64url');
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const tmpToken = signToken({
      provider: 'tiktok',
      state,
      verifier,
      userId: currentUser.id,
      exp: Date.now() + 10 * 60 * 1000,
    });
    appendSetCookie(res, buildCookieString(TT_OAUTH_COOKIE, tmpToken, req, 600));
    const params = new URLSearchParams({
      client_key: ttCfg.clientKey,
      scope: 'user.info.basic,video.list',
      response_type: 'code',
      redirect_uri: ttCfg.redirectUri,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    return sendJson(res, 200, {
      ok: true,
      url: `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`,
      redirectUri: ttCfg.redirectUri,
    });
  }

  if (req.method === 'GET' && action === 'resolve_tiktok') {
    if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
    const parsed = FlockCore.parseOfficialTikTokUrl(url.searchParams.get('url') || '');
    if (!parsed.ok) return sendJson(res, 400, { error: parsed.error });
    try {
      const meta = await fetchTikTokOEmbed(parsed.url);
      return sendJson(res, 200, { ok: true, video: { ...meta, videoId: parsed.videoId } });
    } catch {
      return sendJson(res, 200, { ok: true, video: { url: parsed.url, videoId: parsed.videoId, title: 'Vídeo TikTok', author: '', thumbnailUrl: '' } });
    }
  }

  if (req.method === 'GET' && action === 'shop_catalog') {
    const category = url.searchParams.get('category') || 'all';
    const collection = url.searchParams.get('collection') || 'all';
    const q = url.searchParams.get('q') || '';
    const flockStore = FlockCore.readFlockStore();
    const catalogData = FlockCore.getShopCatalog({ category, collection, q, flockStore });
    const completed = currentUser ? (flockStore.completedMissions?.[currentUser.id] || {}) : {};
    return sendJson(res, 200, {
      ok: true,
      authenticated: Boolean(currentUser),
      guest: !currentUser,
      ...catalogData,
      completedMissions: completed,
      currency: {
        name: Accounts.CURRENCY_NAME,
        code: Accounts.CURRENCY_CODE,
        symbol: Accounts.CURRENCY_SYMBOL,
      },
      cosmetics: Accounts.sanitizeFlockCosmetics(currentUser?.flockCosmetics),
    });
  }

  if (req.method === 'GET' && action === 'overview') {
    const flockStore = FlockCore.readFlockStore();
    const accountsStore = Accounts.readStore();
    const musicStore = MusicCore.readMusicStore();
    const filter = url.searchParams.get('filter') || 'all';
    const q = url.searchParams.get('q') || '';
    const catalogData = FlockCore.getShopCatalog({ flockStore });
    const currency = {
      name: Accounts.CURRENCY_NAME,
      code: Accounts.CURRENCY_CODE,
      symbol: Accounts.CURRENCY_SYMBOL,
    };

    if (!currentUser) {
      return sendJson(res, 200, {
        ok: true,
        authenticated: false,
        guest: true,
        flockProfile: {
          user: null,
          cosmetics: Accounts.sanitizeFlockCosmetics(null),
          currency,
          followersCount: 0,
          followingCount: 0,
          connections: {
            soundcloud: { connected: false },
            tiktok: { connected: false },
          },
        },
        tiktok: {
          oauthConfigured: ttCfg.configured,
          redirectUri: ttCfg.redirectUri,
          connected: false,
          profile: null,
        },
        catalog: catalogData.items,
        missions: catalogData.missions,
        completedMissions: {},
        categories: catalogData.categories,
        collections: catalogData.collections,
        featureMatrix: FlockCore.FLOCK_FEATURE_MATRIX,
        communities: (flockStore.communities || []).map((c) => ({
          ...c,
          memberCount: Array.isArray(c.members) ? c.members.length : 0,
          joined: false,
        })),
        purchases: [],
        feed: FlockCore.getFeed(flockStore, accountsStore, null, { filter, q }),
        sharedActivity: MusicCore.getSharedMusicalActivity(musicStore, accountsStore),
        reports: [],
        blockedIds: [],
        isCreator: false,
      });
    }

    const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
    const ttConn = flockStore.connections[currentUser.id]?.tiktok || null;
    const scConn = musicStore.connections[currentUser.id]?.soundcloud || null;

    const followersCount = flockStore.follows.filter((f) => f.targetId === currentUser.id).length;
    const followingCount = flockStore.follows.filter((f) => f.followerId === currentUser.id).length;
    const privateUser = Accounts.toPrivateProfile(currentUser);
    const completedMissions = flockStore.completedMissions?.[currentUser.id] || {};

    return sendJson(res, 200, {
      ok: true,
      authenticated: true,
      guest: false,
      flockProfile: {
        user: privateUser,
        cosmetics: privateUser.flockCosmetics,
        currency,
        followersCount,
        followingCount,
        connections: {
          soundcloud: scConn ? { connected: true, username: scConn.username } : { connected: false },
          tiktok: ttConn ? { connected: true, displayName: ttConn.displayName } : { connected: false },
        },
      },
      tiktok: {
        oauthConfigured: ttCfg.configured,
        redirectUri: ttCfg.redirectUri,
        connected: Boolean(ttConn),
        profile: ttConn ? { displayName: ttConn.displayName, connectedAt: ttConn.connectedAt } : null,
      },
      catalog: catalogData.items,
      missions: catalogData.missions,
      completedMissions,
      categories: catalogData.categories,
      collections: catalogData.collections,
      featureMatrix: FlockCore.FLOCK_FEATURE_MATRIX,
      communities: (flockStore.communities || []).map((c) => ({
        ...c,
        memberCount: Array.isArray(c.members) ? c.members.length : 0,
        joined: Array.isArray(c.members) ? c.members.includes(currentUser.id) : false,
      })),
      purchases: (flockStore.purchases || []).filter((p) => p.userId === currentUser.id).slice(0, 30),
      feed: FlockCore.getFeed(flockStore, accountsStore, currentUser, { filter, q }),
      sharedActivity: MusicCore.getSharedMusicalActivity(musicStore, accountsStore),
      reports: isCreator ? flockStore.reports.slice(0, 40) : [],
      blockedIds: flockStore.blocks.filter((b) => b.userId === currentUser.id).map((b) => b.blockedId),
      isCreator,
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
  const flockStore = FlockCore.readFlockStore();

  try {
    if (postAction === 'buy_cosmetic') {
      const accountsStore = Accounts.readStore();
      const idx = accountsStore.users.findIndex((u) => u.id === currentUser.id);
      if (idx < 0) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      const result = FlockCore.purchaseCosmetic(flockStore, accountsStore, accountsStore.users[idx], body.itemId, body.idempotencyKey || '');
      accountsStore.users[idx] = Accounts.enforceRoleIntegrity(accountsStore.users[idx]);
      Accounts.writeStore(accountsStore);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 200, {
        ok: true,
        item: result.item,
        receipt: result.receipt,
        cosmetics: result.cosmetics,
        user: Accounts.toPrivateProfile(accountsStore.users[idx]),
      });
    }

    if (postAction === 'equip_cosmetic') {
      const accountsStore = Accounts.readStore();
      const idx = accountsStore.users.findIndex((u) => u.id === currentUser.id);
      if (idx < 0) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      const result = FlockCore.equipCosmetic(accountsStore, accountsStore.users[idx], body.itemId, {
        unequip: Boolean(body.unequip),
        slot: body.slot || null,
      });
      accountsStore.users[idx] = Accounts.enforceRoleIntegrity(accountsStore.users[idx]);
      Accounts.writeStore(accountsStore);
      return sendJson(res, 200, {
        ok: true,
        cosmetics: result.cosmetics,
        user: Accounts.toPrivateProfile(accountsStore.users[idx]),
      });
    }

    if (postAction === 'toggle_favorite_cosmetic') {
      const accountsStore = Accounts.readStore();
      const idx = accountsStore.users.findIndex((u) => u.id === currentUser.id);
      if (idx < 0) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      const result = FlockCore.toggleFavoriteCosmetic(accountsStore, accountsStore.users[idx], body.itemId);
      Accounts.writeStore(accountsStore);
      return sendJson(res, 200, {
        ok: true,
        favorited: result.favorited,
        cosmetics: result.cosmetics,
        user: Accounts.toPrivateProfile(accountsStore.users[idx]),
      });
    }

    if (postAction === 'set_animation_mode') {
      const accountsStore = Accounts.readStore();
      const idx = accountsStore.users.findIndex((u) => u.id === currentUser.id);
      if (idx < 0) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      const result = FlockCore.setAnimationMode(accountsStore, accountsStore.users[idx], body.mode);
      Accounts.writeStore(accountsStore);
      return sendJson(res, 200, {
        ok: true,
        cosmetics: result.cosmetics,
        user: Accounts.toPrivateProfile(accountsStore.users[idx]),
      });
    }

    if (postAction === 'create_community') {
      const community = FlockCore.createCommunity(flockStore, currentUser, body);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 201, { ok: true, community });
    }

    if (postAction === 'join_community') {
      const community = FlockCore.joinCommunity(flockStore, currentUser, body.communityId);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 200, { ok: true, community });
    }

    if (postAction === 'community_message') {
      const resMsg = FlockCore.postCommunityMessage(flockStore, currentUser, body);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 201, { ok: true, ...resMsg });
    }

    if (postAction === 'create_post') {
      let postPayload = { ...body };
      if (body.mediaType === 'tiktok' && body.mediaUrl) {
        const tt = FlockCore.parseOfficialTikTokUrl(body.mediaUrl);
        if (!tt.ok) return sendJson(res, 400, { error: tt.error });
        try {
          const meta = await fetchTikTokOEmbed(tt.url);
          postPayload = { ...postPayload, mediaUrl: tt.url, mediaTitle: meta.title, mediaAuthor: meta.author, mediaThumb: meta.thumbnailUrl };
        } catch {
          postPayload = { ...postPayload, mediaUrl: tt.url };
        }
      }
      const post = FlockCore.createPost(flockStore, currentUser, postPayload);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 201, { ok: true, post });
    }

    if (postAction === 'toggle_like') {
      const resLike = FlockCore.toggleLike(flockStore, currentUser, body.postId);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 200, { ok: true, liked: resLike.liked, likesCount: resLike.likesCount });
    }

    if (postAction === 'add_comment') {
      const comment = FlockCore.addComment(flockStore, currentUser, body.postId, body.text);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 201, { ok: true, comment });
    }

    if (postAction === 'delete_post') {
      const idx = flockStore.posts.findIndex((p) => p.id === body.postId);
      if (idx < 0) return sendJson(res, 404, { error: 'Publicação não encontrada.' });
      const post = flockStore.posts[idx];
      if (post.authorId !== currentUser.id && !Accounts.isVerifiedCreatorUser(currentUser)) {
        return sendJson(res, 403, { error: 'Sem permissão para excluir esta publicação.' });
      }
      flockStore.posts.splice(idx, 1);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 200, { ok: true });
    }

    if (postAction === 'toggle_follow') {
      const resFollow = FlockCore.toggleFollow(flockStore, currentUser, body.targetUserId);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 200, { ok: true, ...resFollow });
    }

    if (postAction === 'toggle_block') {
      const resBlock = FlockCore.toggleBlock(flockStore, currentUser, body.blockedId);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 200, { ok: true, ...resBlock });
    }

    if (postAction === 'report_post') {
      const rep = FlockCore.reportPost(flockStore, currentUser, body.postId, body.reason);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 201, { ok: true, report: rep });
    }

    if (postAction === 'moderate_post') {
      FlockCore.moderatePost(flockStore, currentUser, body.postId, body.decision || 'remove');
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 200, { ok: true });
    }

    if (postAction === 'complete_mission') {
      const accountsStore = Accounts.readStore();
      const idx = accountsStore.users.findIndex((u) => u.id === currentUser.id);
      if (idx < 0) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      const result = FlockCore.completeMission(flockStore, accountsStore, accountsStore.users[idx], body.missionId);
      accountsStore.users[idx] = Accounts.enforceRoleIntegrity(accountsStore.users[idx]);
      Accounts.writeStore(accountsStore);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 200, {
        ok: true,
        ...result,
        user: Accounts.toPrivateProfile(accountsStore.users[idx]),
      });
    }

    if (postAction === 'creator_update_pricing') {
      const result = FlockCore.creatorUpdatePricingOrMission(flockStore, currentUser, body);
      FlockCore.writeFlockStore(flockStore);
      return sendJson(res, 200, result);
    }

    if (postAction === 'disconnect_tiktok') {
      if (flockStore.connections[currentUser.id]) {
        delete flockStore.connections[currentUser.id].tiktok;
        FlockCore.writeFlockStore(flockStore);
      }
      return sendJson(res, 200, { ok: true });
    }
  } catch (err) {
    const status = /Acesso negado|Sem permissão/i.test(err.message) ? 403 : 400;
    return sendJson(res, status, { error: err.message });
  }

  return sendJson(res, 400, { error: 'Ação POST desconhecida.' });
}

module.exports = (req, res) => DurableApi.runDurableHandler(req, res, ['accounts', 'flock', 'music'], handler);
module.exports.handleTikTokCallback = (req, res) => DurableApi.runDurableHandler(req, res, ['flock'], () => handleTikTokCallback(req, res));
