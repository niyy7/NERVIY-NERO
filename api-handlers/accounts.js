const fs = require('node:fs');
const path = require('node:path');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const DurableApi = require('../lib/durableApi');
const FeatureSchedule = require('../lib/featureScheduleCore');
const DurableState = require('../lib/durableStateStore');
const OtaReleaseCore = require('../lib/otaReleaseCore');
const { getCurrentUser, checkSameOrigin, setUserSessionCookie } = require('./auth');

function getOtaReleaseStore() {
  return OtaReleaseCore.createOtaReleaseStore({
    fs,
    path,
    durableState: DurableState,
    filePath: path.join(path.dirname(Accounts.getDataFilePath()), 'nexus-ota-push.json'),
  });
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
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

function applyProfilePatchToUser(user, patch = {}, store) {
  const errors = [];

  if (patch.displayName !== undefined) {
    const cleanName = Accounts.sanitizeText(patch.displayName, 36);
    if (cleanName.length < 2) errors.push('Nome de exibição deve ter pelo menos 2 caracteres.');
    else user.displayName = cleanName;
  }

  if (patch.preferredCallName !== undefined) {
    user.preferredCallName = Accounts.sanitizeText(patch.preferredCallName, 36);
  }

  if (patch.username !== undefined) {
    const uname = Accounts.normalizeUsername(patch.username);
    if (!Accounts.isValidUsername(uname)) {
      errors.push('Username inválido. Use 3 a 24 caracteres (a-z, 0-9, ., _, -).');
    } else if (uname !== user.username && store.users.some((u) => u.id !== user.id && u.username === uname)) {
      errors.push('Este username já está em uso por outra conta.');
    } else {
      user.username = uname;
    }
  }

  if (patch.bio !== undefined) {
    user.bio = Accounts.sanitizeMultilineText(patch.bio, 400);
  }

  if (patch.region !== undefined) {
    if (Accounts.ALLOWED_REGIONS.includes(patch.region)) {
      user.region = patch.region;
    } else {
      errors.push('Região selecionada inválida.');
    }
  }

  if (patch.status !== undefined && typeof patch.status === 'object' && patch.status !== null) {
    const curStatus = user.status || { state: 'online', text: '' };
    const nextState = Accounts.ALLOWED_STATUSES.includes(patch.status.state) ? patch.status.state : curStatus.state;
    const nextText = patch.status.text !== undefined
      ? Accounts.sanitizeText(patch.status.text, 60)
      : curStatus.text;
    user.status = { state: nextState, text: nextText };
  }

  if (patch.avatar !== undefined) {
    const curAvatar = typeof user.avatar === 'object' && user.avatar !== null ? user.avatar : { url: typeof user.avatar === 'string' ? user.avatar : '', posX: 50, posY: 50, scale: 100 };
    if (typeof patch.avatar === 'object' && patch.avatar !== null) {
      const urlVal = patch.avatar.url !== undefined ? patch.avatar.url : curAvatar.url;
      if (!Accounts.isSafeImageDataUrl(urlVal)) {
        errors.push('Imagem de avatar inválida ou acima do limite.');
      } else {
        const posX = Math.max(0, Math.min(100, Math.round(Number(patch.avatar.posX ?? curAvatar.posX ?? 50))));
        const posY = Math.max(0, Math.min(100, Math.round(Number(patch.avatar.posY ?? curAvatar.posY ?? 50))));
        const scale = Math.max(50, Math.min(350, Math.round(Number(patch.avatar.scale ?? curAvatar.scale ?? 100))));
        user.avatar = { url: urlVal || '', posX, posY, scale };
      }
    } else {
      const urlVal = patch.avatar;
      if (!Accounts.isSafeImageDataUrl(urlVal)) {
        errors.push('Imagem de avatar inválida ou acima do limite.');
      } else {
        user.avatar = {
          url: urlVal || '',
          posX: curAvatar.posX ?? 50,
          posY: curAvatar.posY ?? 50,
          scale: curAvatar.scale ?? 100,
        };
      }
    }
  }

  if (patch.banner !== undefined && typeof patch.banner === 'object' && patch.banner !== null) {
    const curBanner = user.banner || { url: '', posX: 50, posY: 50, scale: 100 };
    const urlVal = patch.banner.url !== undefined ? patch.banner.url : curBanner.url;
    if (!Accounts.isSafeImageDataUrl(urlVal)) {
      errors.push('Imagem de banner inválida ou acima do limite.');
    } else {
      const posX = Math.max(0, Math.min(100, Math.round(Number(patch.banner.posX ?? curBanner.posX ?? 50))));
      const posY = Math.max(0, Math.min(100, Math.round(Number(patch.banner.posY ?? curBanner.posY ?? 50))));
      const scale = Math.max(50, Math.min(350, Math.round(Number(patch.banner.scale ?? curBanner.scale ?? 100))));
      user.banner = { url: urlVal || '', posX, posY, scale };
    }
  }

  if (patch.privacy !== undefined && typeof patch.privacy === 'object' && patch.privacy !== null) {
    const curP = user.privacy || {};
    user.privacy = {
      profileVisibility: patch.privacy.profileVisibility === 'restricted' ? 'restricted' : (patch.privacy.profileVisibility === 'public' ? 'public' : (curP.profileVisibility || 'public')),
      showRegion: patch.privacy.showRegion !== undefined ? Boolean(patch.privacy.showRegion) : curP.showRegion !== false,
      showInLeaderboard: patch.privacy.showInLeaderboard !== undefined ? Boolean(patch.privacy.showInLeaderboard) : curP.showInLeaderboard !== false,
      showStatus: patch.privacy.showStatus !== undefined ? Boolean(patch.privacy.showStatus) : curP.showStatus !== false,
      showLinked: patch.privacy.showLinked !== undefined ? Boolean(patch.privacy.showLinked) : curP.showLinked !== false,
    };
  }

  if (patch.preferences !== undefined && typeof patch.preferences === 'object' && patch.preferences !== null) {
    if (patch.preferences.creatorPhoto !== undefined && patch.preferences.creatorPhoto !== '' && patch.preferences.creatorPhoto !== null) {
      const pUrl = patch.preferences.creatorPhoto;
      if (typeof pUrl !== 'string' || (!pUrl.startsWith('/public/') && !Accounts.isSafeImageDataUrl(pUrl))) {
        errors.push('Imagem/vídeo de entrada inválido ou acima do limite.');
      }
    }
    if (patch.preferences.valkyrieConfig?.customUrl && !String(patch.preferences.valkyrieConfig.customUrl).startsWith('/public/') && !Accounts.isSafeImageDataUrl(patch.preferences.valkyrieConfig.customUrl)) {
      errors.push('Imagem personalizada inválida ou acima do limite.');
    }
    if (patch.preferences.brandEmblemUrl !== undefined && patch.preferences.brandEmblemUrl !== '' && patch.preferences.brandEmblemUrl !== null) {
      const emUrl = String(patch.preferences.brandEmblemUrl);
      if (!emUrl.startsWith('/public/') && !emUrl.startsWith('/assets/') && !Accounts.isSafeImageDataUrl(emUrl) && !/^https?:\/\//i.test(emUrl)) {
        errors.push('Imagem do símbolo global inválida.');
      }
    }
    if (errors.length === 0) {
      user.preferences = Accounts.sanitizePreferences(patch.preferences, user.preferences);
    }
  }

  return errors;
}

async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url || '/api/accounts', 'http://localhost');
  const action = url.searchParams.get('action') || '';
  const currentUser = getCurrentUser(req);

  if (req.method === 'GET') {
    const store = Accounts.readStore();

    if (action === 'me') {
      if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
      const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
      const pendingVerifications = isCreator
        ? store.verificationRequests.filter((r) => r.status === 'pending').length
        : 0;
      return sendJson(res, 200, {
        ok: true,
        user: Accounts.toPrivateProfile(currentUser),
        pendingVerifications,
      });
    }

    if (action === 'profile') {
      const username = Accounts.normalizeUsername(url.searchParams.get('username') || '');
      if (!username) return sendJson(res, 400, { error: 'Username obrigatório.' });
      const target = store.users.find((u) => u.username === username);
      if (!target) return sendJson(res, 404, { error: 'Perfil não encontrado.' });
      const isSelf = Boolean(currentUser && currentUser.id === target.id);
      const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
      if (target.privacy?.profileVisibility === 'restricted' && !isSelf && !isCreator) {
        return sendJson(res, 200, {
          ok: true,
          restricted: true,
          profile: {
            id: target.id,
            username: target.username,
            displayName: target.displayName,
            role: Accounts.enforceRoleIntegrity(target).role,
            isCreator: Accounts.isVerifiedCreatorUser(target),
            verified: Boolean(target.verified),
            profileVisibility: 'restricted',
          },
        });
      }
      return sendJson(res, 200, {
        ok: true,
        restricted: false,
        profile: Accounts.toPublicProfile(target),
      });
    }

    if (action === 'leaderboard') {
      const tab = url.searchParams.get('tab') === 'regional' ? 'regional' : 'global';
      const region = url.searchParams.get('region') || '';
      const rows = Accounts.getLeaderboard(store, {
        tab,
        region,
        viewerId: currentUser ? currentUser.id : null,
      });
      return sendJson(res, 200, {
        ok: true,
        tab,
        region: region || 'Todas',
        currency: {
          name: Accounts.CURRENCY_NAME,
          code: Accounts.CURRENCY_CODE,
          symbol: Accounts.CURRENCY_SYMBOL,
        },
        regions: Accounts.ALLOWED_REGIONS,
        entries: rows,
      });
    }

    if (action === 'verifications') {
      if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
      const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
      const mine = store.verificationRequests.filter((r) => r.userId === currentUser.id);
      if (!isCreator) {
        return sendJson(res, 200, {
          ok: true,
          isCreator: false,
          verificationStatus: currentUser.verificationStatus || (currentUser.verified ? 'approved' : 'none'),
          myRequests: mine,
          queue: [],
        });
      }
      return sendJson(res, 200, {
        ok: true,
        isCreator: true,
        verificationStatus: currentUser.verificationStatus || 'approved',
        myRequests: mine,
        queue: store.verificationRequests.slice(0, 80),
        verifiedAccounts: store.users
          .filter((u) => u.verified && !Accounts.isVerifiedCreatorUser(u))
          .map((u) => Accounts.toPublicProfile(u)),
      });
    }

    if (action === 'economy_admin') {
      if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
      if (!Accounts.isVerifiedCreatorUser(currentUser)) {
        return sendJson(res, 403, { error: 'Acesso negado: permissão administrativa exclusiva do Criador verificado.' });
      }
      return sendJson(res, 200, {
        ok: true,
        economy: Accounts.getEconomySummary(store),
        selfBalance: Math.max(0, Number(currentUser.veyra?.balance || 0)),
      });
    }

    if (action === 'search_players') {
      if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
      if (!Accounts.isVerifiedCreatorUser(currentUser)) {
        return sendJson(res, 403, { error: 'Acesso negado: pesquisa administrativa restrita ao Criador verificado.' });
      }
      const q = url.searchParams.get('q') || '';
      const includeSelf = url.searchParams.get('includeSelf') !== '0';
      const players = Accounts.searchPlayers(store, q, {
        limit: 20,
        excludeUserId: includeSelf ? null : currentUser.id,
      });
      return sendJson(res, 200, { ok: true, players });
    }

    if (action === 'beta_admin_data') {
      if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
      if (!Accounts.isVerifiedCreatorUser(currentUser)) {
        return sendJson(res, 403, { error: 'Acesso negado: apenas o Criador verificado pode acessar o painel beta.' });
      }
      return sendJson(res, 200, {
        ok: true,
        invites: Array.isArray(store.betaInvites) ? store.betaInvites : [],
        users: store.users.map((u) => Accounts.toPrivateProfile(u)),
      });
    }

    if (action === 'check_ota_update') {
      const otaState = getOtaReleaseStore().read();
      return sendJson(res, 200, { ok: true, otaState });
    }

    if (action === 'audit_logs') {
      if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
      if (!Accounts.isVerifiedCreatorUser(currentUser)) {
        return sendJson(res, 403, { error: 'Acesso negado: a Central de Auditoria e Segurança é exclusiva da conta do Criador.' });
      }
      const limitRaw = Number(url.searchParams.get('limit') || 200);
      const logs = Accounts.readAuditLogs(limitRaw);
      return sendJson(res, 200, {
        ok: true,
        isCreator: true,
        auditLogs: logs,
        totalCount: logs.length,
        serverTime: Date.now(),
      });
    }

    if (action === 'backup_profiles') {
      if (!currentUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
      if (!Accounts.isVerifiedCreatorUser(currentUser)) {
        return sendJson(res, 403, { error: 'Acesso negado: o backup de perfis é exclusivo da conta do Criador.' });
      }
      const snapshot = Accounts.createProfilesBackupSnapshot(store, 'Exportação de perfis pelo Criador');
      return sendJson(res, 200, { ok: true, snapshot, store });
    }

    if (action === 'feature_schedule') {
      return sendJson(res, 200, FeatureSchedule.getClientSchedulePayload(currentUser));
    }

    return sendJson(res, 400, { error: 'Ação GET inválida.' });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
  }

  if (!currentUser) {
    return sendJson(res, 401, { error: 'Autenticação necessária para alterar dados da conta.' });
  }

  const parsed = parseBody(req);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const body = parsed.data;
  const postAction = body.action || action;

  const store = Accounts.readStore();
  const idx = store.users.findIndex((u) => u.id === currentUser.id);
  if (idx < 0) return sendJson(res, 404, { error: 'Conta não encontrada.' });
  let user = Accounts.enforceRoleIntegrity(store.users[idx]);

  if (postAction === 'update_profile') {
    const errors = applyProfilePatchToUser(user, body, store);
    if (errors.length > 0) {
      return sendJson(res, 400, { error: errors[0] });
    }
    if (user.bio && user.bio.length >= 10 && user.displayName) {
      Accounts.creditVeyra(user, 100, 'Perfil completo no NEXUS', `profile-complete:${user.id}`);
    }
    if (user.avatar && user.banner?.url) {
      Accounts.creditVeyra(user, 75, 'Avatar e banner personalizados', `profile-media:${user.id}`);
    }
    user.updatedAt = Date.now();
    store.users[idx] = Accounts.enforceRoleIntegrity(user);
    Accounts.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      user: Accounts.toPrivateProfile(store.users[idx]),
    });
  }

  if (postAction === 'update_preferences') {
    const incomingRaw = body.preferences && typeof body.preferences === 'object' ? body.preferences : body;
    const incomingPrefs = { ...incomingRaw };
    if (!Accounts.isVerifiedCreatorUser(user)) {
      delete incomingPrefs.creatorPhoto;
      delete incomingPrefs.valkyrieConfig;
      delete incomingPrefs.brandEmblemUrl;
      delete incomingPrefs.brandThemePreset;
      delete incomingPrefs.launcherIconConfig;
      delete incomingPrefs.appDisplayName;
      delete incomingPrefs.chatAssistantName;
      delete incomingPrefs.chatAssistantAvatarUrl;
    }
    const errors = applyProfilePatchToUser(user, { preferences: incomingPrefs }, store);
    if (errors.length > 0) {
      return sendJson(res, 400, { error: errors[0] });
    }
    user.updatedAt = Date.now();
    store.users[idx] = Accounts.enforceRoleIntegrity(user);
    Accounts.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      user: Accounts.toPrivateProfile(store.users[idx]),
    });
  }

  if (postAction === 'update_password') {
    const newPassword = String(body.newPassword || '');
    const curPassword = String(body.currentPassword || '');
    if (user.passwordHash && !Accounts.verifyPassword(curPassword, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Senha atual incorreta.' });
    }
    try {
      user.passwordHash = Accounts.hashPassword(newPassword);
      user.sessionVersion = Number(user.sessionVersion || 1) + 1;
      Accounts.appendSecurityEvent(user, 'Senha atualizada', 'Alteração realizada nas configurações da conta');
      user.updatedAt = Date.now();
      store.users[idx] = Accounts.enforceRoleIntegrity(user);
      Accounts.writeStore(store);
      setUserSessionCookie(res, req, store.users[idx]);
      return sendJson(res, 200, { ok: true, user: Accounts.toPrivateProfile(store.users[idx]) });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'update_creator_emblem') {
    if (!Accounts.isVerifiedCreatorUser(user)) {
      return sendJson(res, 403, {
        error: 'Acesso negado: apenas a conta exclusiva do Criador verificada pode editar o Emblema de Criador.',
      });
    }
    user.creatorEmblem = Accounts.sanitizeCreatorEmblem(body.creatorEmblem || body, user.creatorEmblem);
    user.updatedAt = Date.now();
    Accounts.appendSecurityEvent(user, 'Emblema de Criador atualizado', `${user.creatorEmblem.shape} · ${user.creatorEmblem.primaryColor}`);
    store.users[idx] = Accounts.enforceRoleIntegrity(user);
    Accounts.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      user: Accounts.toPrivateProfile(store.users[idx]),
    });
  }

  if (postAction === 'update_app_photo') {
    if (!Accounts.isVerifiedCreatorUser(user)) {
      return sendJson(res, 403, {
        error: 'Acesso negado: apenas a conta exclusiva do Criador pode alterar as imagens e o símbolo oficial do app.',
      });
    }
    const patchPrefs = {};
    if (body.valkyrieConfig && typeof body.valkyrieConfig === 'object') {
      patchPrefs.valkyrieConfig = body.valkyrieConfig;
    }
    if (body.photoStyleConfig && typeof body.photoStyleConfig === 'object') {
      patchPrefs.photoStyleConfig = body.photoStyleConfig;
    }
    if (body.creatorPhoto !== undefined) {
      patchPrefs.creatorPhoto = body.creatorPhoto;
    }
    if (body.brandEmblemUrl !== undefined) {
      patchPrefs.brandEmblemUrl = body.brandEmblemUrl;
    }
    if (body.appDisplayName !== undefined) {
      patchPrefs.appDisplayName = body.appDisplayName;
    }
    if (body.chatAssistantName !== undefined) {
      patchPrefs.chatAssistantName = body.chatAssistantName;
    }
    if (body.chatAssistantAvatarUrl !== undefined) {
      patchPrefs.chatAssistantAvatarUrl = body.chatAssistantAvatarUrl;
    }
    const errors = applyProfilePatchToUser(user, { preferences: patchPrefs }, store);
    if (errors.length > 0) {
      return sendJson(res, 400, { error: errors[0] });
    }
    if (
      body.brandEmblemUrl !== undefined
      || body.brandThemePreset !== undefined
      || body.appDisplayName !== undefined
      || body.chatAssistantName !== undefined
      || body.chatAssistantAvatarUrl !== undefined
    ) {
      try {
        const emblemFile = path.join(path.dirname(Accounts.getDataFilePath()), 'nexus-brand-emblem.json');
        fs.mkdirSync(path.dirname(emblemFile), { recursive: true });
        let prevData = {};
        if (fs.existsSync(emblemFile)) {
          try { prevData = JSON.parse(fs.readFileSync(emblemFile, 'utf8')); } catch {}
        }
        fs.writeFileSync(emblemFile, JSON.stringify({
          ...prevData,
          brandEmblemUrl: body.brandEmblemUrl !== undefined ? (user.preferences?.brandEmblemUrl || '') : (prevData.brandEmblemUrl || ''),
          brandThemePreset: body.brandThemePreset !== undefined ? Accounts.sanitizeText(body.brandThemePreset, 32) : (prevData.brandThemePreset || 'original'),
          appDisplayName: body.appDisplayName !== undefined ? (user.preferences?.appDisplayName || 'NEXUS AXIOM') : (prevData.appDisplayName || 'NEXUS AXIOM'),
          chatAssistantName: body.chatAssistantName !== undefined ? (user.preferences?.chatAssistantName || 'ORIO') : (prevData.chatAssistantName || 'ORIO'),
          chatAssistantAvatarUrl: body.chatAssistantAvatarUrl !== undefined ? (user.preferences?.chatAssistantAvatarUrl || '') : (prevData.chatAssistantAvatarUrl || ''),
          updatedAt: Date.now(),
        }, null, 2), 'utf8');
      } catch {}
    }
    user.updatedAt = Date.now();
    Accounts.appendSecurityEvent(user, 'Foto/Símbolo oficial do App atualizado', `${user.preferences?.valkyrieConfig?.placement || 'banner'} · ${user.preferences?.photoStyleConfig?.aspectShape || 'square'}`);
    store.users[idx] = Accounts.enforceRoleIntegrity(user);
    Accounts.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      user: Accounts.toPrivateProfile(store.users[idx]),
    });
  }

  if (postAction === 'update_launcher_icon') {
    if (!Accounts.isVerifiedCreatorUser(user)) {
      return sendJson(res, 403, {
        error: 'Acesso negado: apenas a conta exclusiva do Criador pode alterar o ícone do app na tela inicial.',
      });
    }
    const dataDir = path.dirname(Accounts.getDataFilePath());
    const launcherDir = path.join(dataDir, 'launcher-icons');
    const emblemFile = path.join(dataDir, 'nexus-brand-emblem.json');
    const androidResDir = path.resolve(__dirname, '..', 'android', 'res');
    const isReset = Boolean(body.reset);

    let prevData = {};
    if (fs.existsSync(emblemFile)) {
      try { prevData = JSON.parse(fs.readFileSync(emblemFile, 'utf8')); } catch {}
    }

    if (isReset) {
      for (const fname of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'mipmap-mdpi.png', 'mipmap-hdpi.png', 'mipmap-xhdpi.png', 'mipmap-xxhdpi.png', 'mipmap-xxxhdpi.png']) {
        try {
          const p = path.join(launcherDir, fname);
          if (fs.existsSync(p)) fs.unlinkSync(p);
        } catch {}
      }
      user.preferences = Accounts.sanitizePreferences({
        launcherIconConfig: { ...Accounts.DEFAULT_LAUNCHER_ICON_CONFIG, updatedAt: Date.now() },
      }, user.preferences);
      const nextBrand = {
        ...prevData,
        launcherIconUrl: '',
        launcherShape: 'squircle',
        launcherBgColor: '#02050b',
        launcherPaddingPct: 8,
        launcherUpdatedAt: 0,
        updatedAt: Date.now(),
      };
      try {
        fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(emblemFile, JSON.stringify(nextBrand, null, 2), 'utf8');
      } catch {}
      user.updatedAt = Date.now();
      Accounts.appendSecurityEvent(user, 'Ícone da Tela Inicial restaurado', 'Padrão NEXUS AXIOM');
      store.users[idx] = Accounts.enforceRoleIntegrity(user);
      Accounts.writeStore(store);
      return sendJson(res, 200, {
        ok: true,
        reset: true,
        user: Accounts.toPrivateProfile(store.users[idx]),
        launcherBrand: nextBrand,
      });
    }

    const decodePngDataUrl = (dataUrl) => {
      if (typeof dataUrl !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl)) {
        return null;
      }
      if (dataUrl.length > 4_500_000) return null;
      return Buffer.from(dataUrl.split(',')[1], 'base64');
    };

    const buf192 = decodePngDataUrl(body.png192DataUrl);
    const buf512 = decodePngDataUrl(body.png512DataUrl);
    if (!buf192 || !buf512) {
      return sendJson(res, 400, {
        error: 'Envie os arquivos PNG válidos (192x192 e 512x512) gerados pelo editor de ícone.',
      });
    }

    const nextLauncherCfg = Accounts.sanitizeLauncherIconConfig({
      url: body.iconUrl !== undefined ? body.iconUrl : (body.png192DataUrl.length < 360000 ? body.png192DataUrl : ''),
      shape: body.shape,
      bgColor: body.bgColor,
      paddingPct: body.paddingPct,
      updatedAt: Date.now(),
    }, user.preferences?.launcherIconConfig);

    try {
      fs.mkdirSync(launcherDir, { recursive: true });
      fs.writeFileSync(path.join(launcherDir, 'icon-192.png'), buf192);
      fs.writeFileSync(path.join(launcherDir, 'icon-512.png'), buf512);
      fs.writeFileSync(path.join(launcherDir, 'icon-maskable-512.png'), decodePngDataUrl(body.pngMaskable512DataUrl) || buf512);
      fs.writeFileSync(path.join(launcherDir, 'apple-touch-icon.png'), buf192);

      const mipmapSizes = [
        ['mdpi', decodePngDataUrl(body.png48DataUrl) || buf192],
        ['hdpi', decodePngDataUrl(body.png72DataUrl) || buf192],
        ['xhdpi', decodePngDataUrl(body.png96DataUrl) || buf192],
        ['xxhdpi', decodePngDataUrl(body.png144DataUrl) || buf192],
        ['xxxhdpi', buf192],
      ];
      const canSyncAndroidRes = !process.env.NEXUS_ACCOUNTS_FILE;
      for (const [density, buf] of mipmapSizes) {
        fs.writeFileSync(path.join(launcherDir, `mipmap-${density}.png`), buf);
        if (canSyncAndroidRes) {
          const mipDir = path.join(androidResDir, `mipmap-${density}`);
          if (fs.existsSync(mipDir)) {
            fs.writeFileSync(path.join(mipDir, 'ic_launcher.png'), buf);
          }
        }
      }
    } catch (err) {
      return sendJson(res, 500, { error: `Falha ao gravar arquivos de ícone: ${err.message}` });
    }

    user.preferences = Accounts.sanitizePreferences({
      launcherIconConfig: nextLauncherCfg,
    }, user.preferences);

    const launcherUpdatedAt = Date.now();
    const nextBrand = {
      ...prevData,
      launcherIconUrl: nextLauncherCfg.url || `/assets/icon-192.png?v=${launcherUpdatedAt}`,
      launcherShape: nextLauncherCfg.shape,
      launcherBgColor: nextLauncherCfg.bgColor,
      launcherPaddingPct: nextLauncherCfg.paddingPct,
      launcherUpdatedAt,
      updatedAt: launcherUpdatedAt,
    };
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(emblemFile, JSON.stringify(nextBrand, null, 2), 'utf8');
    } catch {}

    user.updatedAt = launcherUpdatedAt;
    Accounts.appendSecurityEvent(user, 'Ícone da Tela Inicial atualizado', `${nextLauncherCfg.shape} · ${nextLauncherCfg.bgColor}`);
    store.users[idx] = Accounts.enforceRoleIntegrity(user);
    Accounts.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      user: Accounts.toPrivateProfile(store.users[idx]),
      launcherBrand: nextBrand,
    });
  }

  if (postAction === 'save_feature_schedule') {
    if (!Accounts.isVerifiedCreatorUser(user)) {
      return sendJson(res, 403, { error: 'Acesso negado: apenas o Criador pode configurar o modo Em Desenvolvimento e os cronômetros de liberação.' });
    }
    try {
      const updates = body.items || body.updates || (body.id ? [body] : []);
      FeatureSchedule.updateScheduleItems(updates);
      return sendJson(res, 200, FeatureSchedule.getClientSchedulePayload(user));
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Erro ao salvar agenda de lançamentos.' });
    }
  }

  if (postAction === 'apply_verification') {
    const betaCheck = Accounts.checkBetaFeatureAccess(user);
    if (!betaCheck.allowed) return sendJson(res, 403, { error: betaCheck.error });
    try {
      const reqObj = Accounts.submitVerificationRequest(store, user.id, body);
      Accounts.writeStore(store);
      const updated = store.users.find((u) => u.id === user.id);
      return sendJson(res, 201, {
        ok: true,
        request: reqObj,
        user: Accounts.toPrivateProfile(updated),
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (postAction === 'review_verification') {
    try {
      const result = Accounts.reviewVerificationRequest(store, user, body);
      Accounts.writeStore(store);
      return sendJson(res, 200, {
        ok: true,
        ...result,
      });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : 400;
      return sendJson(res, code, { error: err.message });
    }
  }

  if (postAction === 'veyra_reward') {
    const betaCheck = Accounts.checkBetaFeatureAccess(user);
    if (!betaCheck.allowed) return sendJson(res, 403, { error: betaCheck.error });
    const milestone = Accounts.sanitizeText(body.milestone || '', 48);
    const allowedRewards = {
      mission_completed: { amount: 120, reason: 'Missão concluída no NEXUS' },
      system_check: { amount: 40, reason: 'Verificação de integridade do sistema' },
      mine_pc_visit: { amount: 30, reason: 'Exploração inicial do modo Mine PC' },
    };
    const spec = allowedRewards[milestone];
    if (!spec) return sendJson(res, 400, { error: 'Marco de recompensa VEYRA inválido.' });
    const credit = Accounts.creditVeyra(user, spec.amount, spec.reason, `${milestone}:${user.id}:${body.refId || 'once'}`);
    user.updatedAt = Date.now();
    store.users[idx] = Accounts.enforceRoleIntegrity(user);
    Accounts.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      credited: credit.credited,
      user: Accounts.toPrivateProfile(store.users[idx]),
    });
  }

  if (postAction === 'apply_chat_proposal') {
    const changes = body.changes && typeof body.changes === 'object' ? body.changes : null;
    if (!changes) return sendJson(res, 400, { error: 'Proposta de personalização inválida.' });

    if (changes.creatorEmblem !== undefined && !Accounts.isVerifiedCreatorUser(user)) {
      return sendJson(res, 403, {
        error: 'Apenas a conta exclusiva do Criador verificada pode aplicar alterações no Emblema de Criador.',
      });
    }

    const errors = applyProfilePatchToUser(user, changes, store);
    if (errors.length > 0) {
      return sendJson(res, 400, { error: errors[0] });
    }
    if (changes.creatorEmblem && Accounts.isVerifiedCreatorUser(user)) {
      user.creatorEmblem = Accounts.sanitizeCreatorEmblem(changes.creatorEmblem, user.creatorEmblem);
    }
    Accounts.appendSecurityEvent(user, 'Personalização via Chat aplicada', 'Alterações confirmadas pelo usuário');
    user.updatedAt = Date.now();
    store.users[idx] = Accounts.enforceRoleIntegrity(user);
    Accounts.writeStore(store);
    return sendJson(res, 200, {
      ok: true,
      user: Accounts.toPrivateProfile(store.users[idx]),
    });
  }

  if (postAction === 'admin_set_veyra') {
    try {
      const result = Accounts.adminSetVeyraBalance(store, user, body);
      Accounts.writeStore(store);
      const updatedActor = store.users.find((u) => u.id === user.id);
      return sendJson(res, 200, {
        ok: true,
        ...result,
        user: Accounts.toPrivateProfile(updatedActor),
      });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message)
        ? 403
        : (/não encontrad/i.test(err.message) ? 404 : 400);
      return sendJson(res, code, { error: err.message });
    }
  }

  if (postAction === 'admin_transfer_veyra') {
    try {
      const result = Accounts.transferVeyra(store, user, body);
      Accounts.writeStore(store);
      return sendJson(res, 200, {
        ok: true,
        entry: result.entry,
        economy: result.economy,
        user: result.sender,
        recipient: result.recipient,
      });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message)
        ? 403
        : (/não encontrad/i.test(err.message) ? 404 : 400);
      return sendJson(res, code, { error: err.message });
    }
  }

  if (postAction === 'generate_beta_invite') {
    try {
      const invite = Accounts.generateBetaInvite(store, user, body);
      Accounts.writeStore(store);
      return sendJson(res, 201, { ok: true, invite, invites: store.betaInvites });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : 400;
      return sendJson(res, code, { error: err.message });
    }
  }

  if (postAction === 'revoke_beta_invite') {
    try {
      const invite = Accounts.revokeBetaInvite(store, user, body.inviteId || body.token);
      Accounts.writeStore(store);
      return sendJson(res, 200, { ok: true, invite, invites: store.betaInvites });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : 400;
      return sendJson(res, code, { error: err.message });
    }
  }

  if (postAction === 'claim_beta_invite') {
    try {
      const result = Accounts.claimBetaInvite(store, user, body.token || body.inviteToken);
      Accounts.writeStore(store);
      return sendJson(res, 200, { ok: true, user: result.user, invite: result.invite });
    } catch (err) {
      const code = err.inviteState === 'unauthorized' ? 403 : (/não encontrad/i.test(err.message) ? 404 : 400);
      return sendJson(res, code, { error: err.message, inviteState: err.inviteState });
    }
  }

  if (postAction === 'update_user_permissions') {
    try {
      const updatedProfile = Accounts.adminManageUserPermissions(store, user, body.userId, body.permissions);
      Accounts.writeStore(store);
      return sendJson(res, 200, { ok: true, user: updatedProfile, users: store.users.map((u) => Accounts.toPrivateProfile(u)) });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : (/não encontrad/i.test(err.message) ? 404 : 400);
      return sendJson(res, code, { error: err.message });
    }
  }

  if (postAction === 'update_user_access_status') {
    try {
      const updatedProfile = Accounts.adminManageUserAccessStatus(store, user, body.userId, body.status);
      Accounts.writeStore(store);
      return sendJson(res, 200, { ok: true, user: updatedProfile, users: store.users.map((u) => Accounts.toPrivateProfile(u)) });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : (/não encontrad/i.test(err.message) ? 404 : 400);
      return sendJson(res, code, { error: err.message });
    }
  }
  if (postAction === 'set_adult_verified') {
    try {
      const targetId = body.targetUserId || body.userId;
      const updatedProfile = Accounts.adminSetAdultVerified(store, user, targetId, body.approved);
      Accounts.writeStore(store);
      return sendJson(res, 200, { ok: true, user: updatedProfile, users: store.users.map((u) => Accounts.toPrivateProfile(u)) });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : (/não encontrad/i.test(err.message) ? 404 : 400);
      return sendJson(res, code, { error: err.message });
    }
  }
  if (postAction === 'approve_user_access') {
    try {
      const updatedProfile = Accounts.approveUserAccess(store, user, body.userId, body);
      Accounts.writeStore(store);
      return sendJson(res, 200, { ok: true, user: updatedProfile, users: store.users.map((u) => Accounts.toPrivateProfile(u)) });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : (/não encontrad/i.test(err.message) ? 404 : 400);
      return sendJson(res, code, { error: err.message });
    }
  }

  if (postAction === 'approve_all_pending_users') {
    try {
      const approvedList = Accounts.approveAllPendingUsers(store, user);
      Accounts.writeStore(store);
      return sendJson(res, 200, { ok: true, approvedCount: approvedList.length, approvedUsers: approvedList, users: store.users.map((u) => Accounts.toPrivateProfile(u)) });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : 400;
      return sendJson(res, code, { error: err.message });
    }
  }

  if (postAction === 'reject_user_access') {
    try {
      const updatedProfile = Accounts.rejectUserAccess(store, user, body.userId, body.reason);
      Accounts.writeStore(store);
      return sendJson(res, 200, { ok: true, user: updatedProfile, users: store.users.map((u) => Accounts.toPrivateProfile(u)) });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : (/não encontrad/i.test(err.message) ? 404 : 400);
      return sendJson(res, code, { error: err.message });
    }
  }

  if (postAction === 'update_user_quotas') {
    try {
      const updatedProfile = Accounts.updateUserQuotas(store, user, body.userId, body.quotas || body);
      Accounts.writeStore(store);
      return sendJson(res, 200, { ok: true, user: updatedProfile, users: store.users.map((u) => Accounts.toPrivateProfile(u)) });
    } catch (err) {
      const code = /Acesso negado/i.test(err.message) ? 403 : (/não encontrad/i.test(err.message) ? 404 : 400);
      return sendJson(res, code, { error: err.message });
    }
  }
  if (postAction === 'trigger_ota_update') {
    if (!currentUser || !Accounts.isVerifiedCreatorUser(currentUser)) {
      return sendJson(res, 403, { error: 'Acesso negado: apenas o Criador verificado pode disparar atualizações OTA globais.' });
    }
    try {
      const cleanVer = Accounts.sanitizeText(body.buildVersion || '2.0.2', 32) || '2.0.2';
      const cleanMsg = Accounts.sanitizeMultilineText(
        body.message || '⚡ Nova atualização disponível do NEXUS AXIOM! Atualize agora para aplicar melhorias e recursos mais recentes.',
        280
      ) || '⚡ Nova atualização disponível do NEXUS AXIOM!';
      const cleanChannel = ['all', 'apk', 'pwa'].includes(String(body.channel || '').toLowerCase())
        ? String(body.channel).toLowerCase()
        : 'all';
      const otaState = {
        active: true,
        buildVersion: cleanVer,
        apkUrl: '/download/nexus',
        channel: cleanChannel,
        message: cleanMsg,
        publishedBy: currentUser.username || 'criador',
        timestamp: Number(body.timestamp || Date.now()),
      };
      const savedOtaState = getOtaReleaseStore().write(otaState);
      return sendJson(res, 200, { ok: true, otaState: savedOtaState });
    } catch (err) {
      if (err instanceof DurableState.DurableStateError) throw err;
      return sendJson(res, 500, { error: 'Erro ao gravar estado OTA.' });
    }
  }

  if (postAction === 'export_audit_report') {
    if (!currentUser || !Accounts.isVerifiedCreatorUser(currentUser)) {
      return sendJson(res, 403, { error: 'Acesso negado: relatório de auditoria é exclusivo da conta do Criador.' });
    }
    const report = Accounts.exportAuditReport(body.filterUserId);
    return sendJson(res, 200, { ok: true, report });
  }

  if (postAction === 'save_profiles_snapshot') {
    if (!currentUser || !Accounts.isVerifiedCreatorUser(currentUser)) {
      return sendJson(res, 403, { error: 'Acesso negado: salvar snapshot de perfis é exclusivo da conta do Criador.' });
    }
    const snapshot = Accounts.createProfilesBackupSnapshot(store, body.note || 'Snapshot sob demanda');
    return sendJson(res, 200, { ok: true, snapshot });
  }

  return sendJson(res, 400, { error: 'Ação POST desconhecida.' });
}

module.exports = (req, res) => {
  const url = new URL(req.url || '/api/accounts', 'http://localhost');
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const action = String(url.searchParams.get('action') || body?.action || '');
  const namespaces = ['accounts'];
  if (action === 'feature_schedule' || action === 'save_feature_schedule') namespaces.push('feature_schedule');
  if (action === 'check_ota_update' || action === 'trigger_ota_update') namespaces.push('ota_releases');
  return DurableApi.runDurableHandler(req, res, namespaces, handler);
};
