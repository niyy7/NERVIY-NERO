const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const Accounts = require('../lib/accountsCore');
const ApiSecurity = require('../lib/apiSecurity');
const AppRuntimeCore = require('../lib/appRuntimeCore');
const LanCore = require('../lib/lanServerCore');
const AppRules = require('../lib/appRulesCore');
const ArvionCore = require('../lib/arvionCore');
const { isAuthorized, getAccessCode, getCurrentUser, checkSameOrigin, createLanPairToken, setLanPairCookie } = require('./auth');

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
const STATE_FILE = path.join(DATA_DIR, 'nexus-state.json');
const APP_LINKS_FILE = path.join(DATA_DIR, 'nexus-app-links.json');
const BRAND_EMBLEM_FILE = path.join(DATA_DIR, 'nexus-brand-emblem.json');
const APK_FILE = path.join(ROOT_DIR, 'public', 'downloads', 'nexus-axiom-beta.apk');
const ANDROID_MANIFEST_FILE = path.join(ROOT_DIR, 'android', 'AndroidManifest.xml');
const ANDROID_BUNDLE_META = path.join(ROOT_DIR, 'android', 'assets', 'www', '.nexus-bundle.json');

const ESSENTIAL_FILES = [
  'index.html',
  'styles.css',
  'app.js',
  'server.js',
  'api/chat.js',
  'api/auth.js',
  'api/accounts.js',
  'api/system.js',
  'api-handlers/maps.js',
  'api/science.js',
  'api-handlers/arvion.js',
  'api-handlers/music.js',
  'api-handlers/flock.js',
  'lib/orionCore.js',
  'lib/stateObserver.js',
  'lib/nexusTelemetry.js',
  'lib/accountsCore.js',
  'lib/graphicsCore.js',
  'lib/voiceCore.js',
  'lib/arvionCore.js',
  'lib/musicCore.js',
  'lib/flockCore.js',
  'modules/earthGlobe.js',
  'modules/minePc.js',
  'modules/accountsUi.js',
  'modules/skills.js',
  'modules/systemManager.js',
  'modules/mapsView.js',
  'modules/solarSystem.js',
  'modules/mahoraga.js',
  'modules/nexusExtras.js',
  'modules/arvionPanel.js',
  'modules/musicHub.js',
  'modules/flockUi.js',
  'modules/infinallStudio.js',
  'manifest.webmanifest',
  'sw.js',
];

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function checkIntegrity() {
  const files = ESSENTIAL_FILES.map((rel) => {
    const full = path.join(ROOT_DIR, rel);
    const exists = fs.existsSync(full);
    let size = 0;
    if (exists) {
      try {
        size = fs.statSync(full).size;
      } catch {
        size = 0;
      }
    }
    return { file: rel, exists, size };
  });

  const missing = files.filter((f) => !f.exists).map((f) => f.file);
  return {
    ok: missing.length === 0,
    totalChecked: files.length,
    missing,
    files,
  };
}

function getStateFileForUser(user) {
  if (!user || Accounts.isVerifiedCreatorUser(user)) return STATE_FILE;
  const safeId = String(user.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return STATE_FILE;
  return path.join(DATA_DIR, `nexus-state-${safeId}.json`);
}

function readPersistedState(filePath = STATE_FILE) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writePersistedState(payload, filePath = STATE_FILE) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
}

function readAppLinks() {
  const envUrl = AppRuntimeCore.normalizeMediafireUrl(process.env.NEXUS_MEDIAFIRE_APK_URL || '');
  try {
    if (fs.existsSync(APP_LINKS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(APP_LINKS_FILE, 'utf8'));
      const savedUrl = AppRuntimeCore.normalizeMediafireUrl(parsed?.mediafireApkUrl || '');
      return {
        mediafireApkUrl: savedUrl || envUrl,
        updatedAt: Number(parsed?.updatedAt || 0),
      };
    }
  } catch {}
  return { mediafireApkUrl: envUrl, updatedAt: 0 };
}

function writeAppLinks(payload) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(APP_LINKS_FILE, JSON.stringify(payload, null, 2), 'utf8');
}

function readBrandEmblem() {
  try {
    if (fs.existsSync(BRAND_EMBLEM_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BRAND_EMBLEM_FILE, 'utf8'));
      return {
        brandEmblemUrl: typeof parsed?.brandEmblemUrl === 'string' ? parsed.brandEmblemUrl : '',
        brandThemePreset: typeof parsed?.brandThemePreset === 'string' ? parsed.brandThemePreset : 'original',
        appDisplayName: typeof parsed?.appDisplayName === 'string' && parsed.appDisplayName.trim() ? parsed.appDisplayName.trim().slice(0, 36) : 'NERVIY-NERO',
        chatAssistantName: typeof parsed?.chatAssistantName === 'string' && parsed.chatAssistantName.trim() ? parsed.chatAssistantName.trim().slice(0, 16) : 'ORIO',
        chatAssistantAvatarUrl: typeof parsed?.chatAssistantAvatarUrl === 'string' ? parsed.chatAssistantAvatarUrl : '',
        launcherIconUrl: typeof parsed?.launcherIconUrl === 'string' ? parsed.launcherIconUrl : '',
        launcherShape: typeof parsed?.launcherShape === 'string' ? parsed.launcherShape : 'squircle',
        launcherBgColor: typeof parsed?.launcherBgColor === 'string' ? parsed.launcherBgColor : '#02050b',
        launcherPaddingPct: Number.isFinite(Number(parsed?.launcherPaddingPct)) ? Number(parsed.launcherPaddingPct) : 8,
        launcherUpdatedAt: Number(parsed?.launcherUpdatedAt || 0),
        updatedAt: Number(parsed?.updatedAt || 0),
      };
    }
  } catch {}
  return {
    brandEmblemUrl: '',
    brandThemePreset: 'original',
    appDisplayName: 'NERVIY-NERO',
    chatAssistantName: 'ORIO',
    chatAssistantAvatarUrl: '',
    launcherIconUrl: '',
    launcherShape: 'squircle',
    launcherBgColor: '#02050b',
    launcherPaddingPct: 8,
    launcherUpdatedAt: 0,
    updatedAt: 0,
  };
}

function writeBrandEmblem(patchOrUrl, preset = 'original') {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const prev = readBrandEmblem();
  const patch = patchOrUrl && typeof patchOrUrl === 'object'
    ? patchOrUrl
    : { brandEmblemUrl: patchOrUrl, brandThemePreset: preset };
  const nextAppName = patch.appDisplayName !== undefined
    ? (String(patch.appDisplayName || '').trim().slice(0, 36) || 'NERVIY-NERO')
    : (prev.appDisplayName || 'NERVIY-NERO');
  const nextChatName = patch.chatAssistantName !== undefined
    ? (String(patch.chatAssistantName || '').trim().slice(0, 16) || 'ORIO')
    : (prev.chatAssistantName || 'ORIO');
  const payload = {
    ...prev,
    ...(patch.brandEmblemUrl !== undefined ? { brandEmblemUrl: String(patch.brandEmblemUrl || '') } : {}),
    ...(patch.brandThemePreset !== undefined ? { brandThemePreset: String(patch.brandThemePreset || 'original').slice(0, 32) } : {}),
    appDisplayName: nextAppName,
    chatAssistantName: nextChatName,
    ...(patch.chatAssistantAvatarUrl !== undefined ? { chatAssistantAvatarUrl: String(patch.chatAssistantAvatarUrl || '') } : {}),
    updatedAt: Date.now(),
  };
  fs.writeFileSync(BRAND_EMBLEM_FILE, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

function computeWebBuildHash() {
  try {
    const hash = crypto.createHash('sha256');
    const files = ['index.html', 'styles.css', 'app.js', 'manifest.webmanifest'];
    for (const rel of files) {
      const full = path.join(ROOT_DIR, rel);
      if (fs.existsSync(full)) {
        hash.update(rel);
        hash.update(fs.readFileSync(full));
      }
    }
    const modsDir = path.join(ROOT_DIR, 'modules');
    if (fs.existsSync(modsDir)) {
      const modFiles = fs.readdirSync(modsDir).filter((f) => f.endsWith('.js')).sort();
      for (const f of modFiles) {
        hash.update(`modules/${f}`);
        hash.update(fs.readFileSync(path.join(modsDir, f)));
      }
    }
    return hash.digest('hex').slice(0, 12);
  } catch {
    return 'unknown';
  }
}

function detectLocalAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    '/usr/lib/android-sdk',
    '/opt/android-sdk',
  ].filter(Boolean);
  for (const sdkRoot of candidates) {
    const platformsDir = path.join(sdkRoot, 'platforms');
    try {
      if (!fs.existsSync(platformsDir)) continue;
      const entries = fs.readdirSync(platformsDir);
      const hasJar = entries.some((dir) => fs.existsSync(path.join(platformsDir, dir, 'android.jar')));
      if (hasJar) return { available: true, sdkRoot };
    } catch {}
  }
  return { available: false, sdkRoot: '' };
}

function readApkStatus() {
  let versionName = '2.0.0';
  let versionCode = 200;
  let manifestMtimeMs = 0;
  try {
    if (fs.existsSync(ANDROID_MANIFEST_FILE)) {
      const manifestXml = fs.readFileSync(ANDROID_MANIFEST_FILE, 'utf8');
      manifestMtimeMs = fs.statSync(ANDROID_MANIFEST_FILE).mtimeMs;
      const vNameMatch = manifestXml.match(/android:versionName="([^"]+)"/);
      const vCodeMatch = manifestXml.match(/android:versionCode="(\d+)"/);
      if (vNameMatch) versionName = vNameMatch[1];
      if (vCodeMatch) versionCode = Number(vCodeMatch[1]);
    }
  } catch {}

  const webBuildHash = computeWebBuildHash();
  let bundledAt = null;
  let bundleWebHash = '';
  try {
    if (fs.existsSync(ANDROID_BUNDLE_META)) {
      const b = JSON.parse(fs.readFileSync(ANDROID_BUNDLE_META, 'utf8'));
      bundledAt = b?.bundledAt || null;
      bundleWebHash = String(b?.webBuildHash || '');
    }
  } catch {}

  const savedLinks = readAppLinks();
  const officialExternalUrl = savedLinks.mediafireApkUrl || '';
  const exists = fs.existsSync(APK_FILE);
  const sdkStatus = detectLocalAndroidSdk();
  const hasBuildScript = fs.existsSync(path.join(ROOT_DIR, 'scripts', 'build-apk.sh'));
  const canRebuildLocal = !IS_SERVERLESS && hasBuildScript && sdkStatus.available;
  const releasesPageUrl = 'https://github.com/niyy7/NERVIY-NERO/releases';
  const latestReleaseUrl = 'https://github.com/niyy7/NERVIY-NERO/releases/latest';
  const githubActionsUrl = 'https://github.com/niyy7/NERVIY-NERO/actions/workflows/build-android-apk.yml';

  if (!exists) {
    return {
      ok: true,
      exists: false,
      fileName: 'nerviy-nero-latest.apk',
      downloadUrl: officialExternalUrl || '',
      rawDownloadUrl: '',
      officialExternalUrl,
      releasesPageUrl,
      latestReleaseUrl,
      githubActionsUrl,
      versionName,
      versionCode,
      webBuildHash,
      bundleWebHash,
      sizeBytes: 0,
      sizeLabel: officialExternalUrl ? 'Link Oficial' : 'GitHub Releases Auto',
      sha256: '',
      updatedAt: 0,
      bundledAt,
      apkBinaryStale: true,
      bundleStale: true,
      sdkInstalled: sdkStatus.available,
      canRebuildLocal,
      canRebuild: canRebuildLocal,
      releaseNotes: 'NERVIY-NERO gera o APK automaticamente pelo workflow build-android-apk.yml nas Releases de niyy7/NERVIY-NERO (ou use a versão Web / PWA em tempo real).',
    };
  }

  const stat = fs.statSync(APK_FILE);
  const bytes = stat.size;
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(APK_FILE)).digest('hex');
  const sizeLabel = bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

  const bundleStale = Boolean(bundleWebHash && webBuildHash !== 'unknown' && bundleWebHash !== webBuildHash);
  const apkBinaryStale = Boolean(
    (manifestMtimeMs && manifestMtimeMs > stat.mtimeMs + 1000) ||
    !bundleWebHash ||
    bundleStale
  );
  const cacheBust = `${versionCode}-${webBuildHash}-${Math.floor(stat.mtimeMs)}`;

  return {
    ok: true,
    exists: true,
    fileName: 'nerviy-nero-latest.apk',
    downloadUrl: `/downloads/nexus-axiom-beta.apk?v=${encodeURIComponent(cacheBust)}`,
    rawDownloadUrl: '/downloads/nexus-axiom-beta.apk',
    officialExternalUrl,
    releasesPageUrl,
    latestReleaseUrl,
    githubActionsUrl,
    versionName,
    versionCode,
    webBuildHash,
    bundleWebHash,
    sizeBytes: bytes,
    sizeLabel,
    sha256,
    updatedAt: Math.round(stat.mtimeMs),
    updatedIso: new Date(stat.mtimeMs).toISOString(),
    bundledAt,
    bundleStale,
    apkBinaryStale,
    sdkInstalled: sdkStatus.available,
    canRebuildLocal,
    canRebuild: canRebuildLocal,
    releaseNotes: apkBinaryStale
      ? `Há mudanças mais novas na web (${webBuildHash}) do que no APK (${bundleWebHash || 'versão anterior'}). Gere um novo APK via GitHub Actions Releases.`
      : `APK sincronizado com a versão web atual (${webBuildHash}).`,
  };
}

function getServerGithubConfig() {
  let owner = 'niyy7';
  let repo = 'NERVIY-NERO';
  let branch = 'main';
  let token = (process.env.GITHUB_TOKEN || '').trim();
  try {
    const store = typeof ArvionCore.readStore === 'function' ? ArvionCore.readStore() : null;
    const gh = store?.connectors?.github;
    if (gh?.owner) owner = String(gh.owner).trim();
    if (gh?.repo) repo = String(gh.repo).trim();
    if (gh?.defaultBranch) branch = String(gh.defaultBranch).trim();
    if (!token && gh?.tokenEnc && typeof ArvionCore.decryptSecret === 'function') {
      token = String(ArvionCore.decryptSecret(gh.tokenEnc) || '').trim();
    }
  } catch {}
  return { owner, repo, branch, token, tokenConfigured: Boolean(token) };
}

let ghReleaseCache = { ts: 0, data: null };

async function fetchGithubReleaseStatus({ force = false } = {}) {
  const cfg = getServerGithubConfig();
  const baseUrls = {
    repo: `${cfg.owner}/${cfg.repo}`,
    releasesPageUrl: `https://github.com/${cfg.owner}/${cfg.repo}/releases`,
    latestReleaseUrl: `https://github.com/${cfg.owner}/${cfg.repo}/releases/latest`,
    actionsUrl: `https://github.com/${cfg.owner}/${cfg.repo}/actions/workflows/build-android-apk.yml`,
    tokenConfigured: cfg.tokenConfigured,
  };
  if (!force && ghReleaseCache.data && Date.now() - ghReleaseCache.ts < 60_000) {
    return { ...ghReleaseCache.data, tokenConfigured: cfg.tokenConfigured };
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'NERVIY-NERO-ReleaseChecker/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;

  const out = {
    ok: true,
    ...baseUrls,
    hasRelease: false,
    hasApkAsset: false,
    tagName: '',
    releaseName: '',
    publishedAt: null,
    assetName: '',
    assetSizeBytes: 0,
    assetSizeLabel: '',
    downloadUrl: '',
    sha256Url: '',
    bridgeAddonUrl: '',
    latestRunStatus: '',
    latestRunConclusion: '',
    latestRunUrl: '',
    rateLimited: false,
    checkedAt: Date.now(),
    error: '',
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const relRes = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/releases/latest`, {
      headers,
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (relRes.status === 200) {
      const rel = await relRes.json();
      out.hasRelease = true;
      out.tagName = String(rel.tag_name || 'latest');
      out.releaseName = String(rel.name || rel.tag_name || 'Release');
      out.publishedAt = rel.published_at || null;
      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const apkAsset = assets.find((a) => /\.apk$/i.test(String(a?.name || '')));
      const shaAsset = assets.find((a) => /\.sha256$/i.test(String(a?.name || '')));
      const pyAsset = assets.find((a) => /nexus_blender_bridge\.py$/i.test(String(a?.name || '')));
      if (apkAsset) {
        out.hasApkAsset = true;
        out.assetName = String(apkAsset.name || 'nerviy-nero-latest.apk');
        out.assetSizeBytes = Number(apkAsset.size || 0);
        out.assetSizeLabel = out.assetSizeBytes >= 1024 * 1024
          ? `${(out.assetSizeBytes / (1024 * 1024)).toFixed(2)} MB`
          : `${Math.max(1, Math.round(out.assetSizeBytes / 1024))} KB`;
        out.downloadUrl = String(apkAsset.browser_download_url || '');
      }
      if (shaAsset) out.sha256Url = String(shaAsset.browser_download_url || '');
      if (pyAsset) out.bridgeAddonUrl = String(pyAsset.browser_download_url || '');
    } else if (relRes.status === 404) {
      out.hasRelease = false;
      out.error = cfg.tokenConfigured
        ? 'Nenhuma Release publicada ainda no GitHub. Clique em Publicar Release para compilar automaticamente.'
        : 'Repositório privado ou nenhuma Release publicada ainda. Dispare o workflow no GitHub Actions ou configure GITHUB_TOKEN no servidor.';
    } else if (relRes.status === 403 || relRes.status === 429) {
      out.rateLimited = true;
      out.error = 'Limite da API do GitHub atingido temporariamente.';
    } else {
      out.error = `GitHub respondeu HTTP ${relRes.status}.`;
    }

    if (cfg.token) {
      const c2 = new AbortController();
      const t2 = setTimeout(() => c2.abort(), 5000);
      const runRes = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/actions/workflows/build-android-apk.yml/runs?per_page=1`, {
        headers,
        signal: c2.signal,
      }).finally(() => clearTimeout(t2)).catch(() => null);
      if (runRes && runRes.ok) {
        const rd = await runRes.json().catch(() => ({}));
        const latestRun = Array.isArray(rd.workflow_runs) ? rd.workflow_runs[0] : null;
        if (latestRun) {
          out.latestRunStatus = String(latestRun.status || '');
          out.latestRunConclusion = String(latestRun.conclusion || '');
          out.latestRunUrl = String(latestRun.html_url || '');
        }
      }
    }
  } catch (err) {
    out.error = err?.name === 'AbortError' ? 'Tempo limite ao consultar o GitHub.' : 'Não foi possível consultar a API do GitHub agora.';
  }

  ghReleaseCache = { ts: Date.now(), data: out };
  return out;
}

function isUsableSecret(val) {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length < 10) return false;
  if (/^(MY_GEMINI_API_KEY|YOUR_|TODO|PLACEHOLDER|REPLACE_ME)/i.test(trimmed)) return false;
  return true;
}

const LAN_PAIR_ATTEMPTS = new Map();
function checkLanPairRateLimit(peerIp) {
  const key = String(peerIp || 'local');
  const now = Date.now();
  const recent = (LAN_PAIR_ATTEMPTS.get(key) || []).filter((ts) => now - ts < 60_000);
  if (recent.length >= 12) {
    LAN_PAIR_ATTEMPTS.set(key, recent);
    return false;
  }
  recent.push(now);
  LAN_PAIR_ATTEMPTS.set(key, recent);
  return true;
}

module.exports = async function handler(req, res) {
  if (ApiSecurity.applyApiSecurityHeaders(req, res)) return;
  const url = new URL(req.url, 'http://localhost');
  const action = url.searchParams.get('action') || 'diagnostics';

  // Public (same-origin + rate-limited) LAN Wi-Fi pairing endpoint
  if (action === 'lan_pair') {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return sendJson(res, 405, { error: 'Método não permitido.' });
    }
    if (!checkSameOrigin(req)) {
      return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
    }
    const peerIp = LanCore.extractDirectPeerIp(req);
    if (!checkLanPairRateLimit(peerIp)) {
      return sendJson(res, 429, { error: 'Muitas tentativas de PIN Wi-Fi. Aguarde 1 minuto.' });
    }
    const lanConfig = LanCore.readLanConfig(DATA_DIR, { isServerless: IS_SERVERLESS });
    if (lanConfig.serverless) {
      return sendJson(res, 200, { ok: true, paired: true, note: 'Servidor em nuvem não exige pareamento Wi-Fi.' });
    }
    if (!lanConfig.wifiEnabled) {
      return sendJson(res, 403, { error: 'Acesso via Wi-Fi Local está desativado pelo Criador neste servidor.' });
    }
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { return sendJson(res, 400, { error: 'JSON inválido.' }); }
    }
    const suppliedCode = String(body?.code || body?.pin || req.headers?.['x-nexus-lan-pair'] || '');
    if (!LanCore.verifyPairingCode(lanConfig.pairingCode, suppliedCode)) {
      return sendJson(res, 401, { error: 'PIN de pareamento Wi-Fi inválido. Confira o código exibido no NEXUS do computador.' });
    }
    const pairToken = createLanPairToken(lanConfig.updatedAt);
    setLanPairCookie(res, req, pairToken);
    return sendJson(res, 200, { ok: true, paired: true, pairToken });
  }

  // Public read-only brand emblem, app rules & live APK build metadata (needed on login gate & client guardrails)
  if (action === 'brand_emblem' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, ...readBrandEmblem() });
  }
  if (action === 'app_rules' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, ...AppRules.readRulesStore() });
  }
  if (action === 'apk_status' && req.method === 'GET') {
    return sendJson(res, 200, readApkStatus());
  }
  if (action === 'github_release_status' && req.method === 'GET') {
    const force = req.url?.includes('refresh=1') || req.url?.includes('force=1');
    const status = await fetchGithubReleaseStatus({ force });
    return sendJson(res, 200, status);
  }
  if (action === 'workflow_yaml' && req.method === 'GET') {
    const cfg = getServerGithubConfig();
    const branch = encodeURIComponent(cfg.branch || 'main');
    const targetPath = '.github/workflows/build-android-apk.yml';
    const fullPath = path.join(ROOT_DIR, targetPath);
    if (!fs.existsSync(fullPath)) {
      return sendJson(res, 404, { ok: false, error: 'Arquivo de workflow não encontrado no servidor.' });
    }
    try {
      const content = fs.readFileSync(fullPath, 'utf8');
      return sendJson(res, 200, {
        ok: true,
        repo: `${cfg.owner}/${cfg.repo}`,
        branch: cfg.branch || 'main',
        fileName: 'build-android-apk.yml',
        targetPath,
        createUrl: `https://github.com/${cfg.owner}/${cfg.repo}/new/${branch}?filename=${encodeURIComponent(targetPath)}`,
        actionsUrl: `https://github.com/${cfg.owner}/${cfg.repo}/actions`,
        settingsActionsUrl: `https://github.com/${cfg.owner}/${cfg.repo}/settings/actions`,
        releasesUrl: `https://github.com/${cfg.owner}/${cfg.repo}/releases`,
        content,
      });
    } catch {
      return sendJson(res, 500, { ok: false, error: 'Falha ao ler o arquivo de workflow.' });
    }
  }
  if (action === 'app_links' && req.method === 'GET') {
    const saved = readAppLinks();
    const viewer = getCurrentUser(req);
    const cfg = getServerGithubConfig();
    return sendJson(res, 200, {
      ok: true,
      mediafireApkUrl: saved.mediafireApkUrl || '',
      fallbackApkUrl: '/downloads/nexus-axiom-beta.apk',
      githubApkUrl: `https://github.com/${cfg.owner}/${cfg.repo}/releases/latest`,
      updatedAt: saved.updatedAt || 0,
      isCreator: Boolean(viewer && Accounts.isVerifiedCreatorUser(viewer)),
    });
  }

  if (!isAuthorized(req)) {
    return sendJson(res, 401, { error: 'Autenticação necessária para acessar diagnósticos e armazenamento do servidor.' });
  }

  const currentUser = getCurrentUser(req);
  const closedBeta = process.env.NEXUS_CLOSED_BETA !== '0';

  if (action === 'state') {
    if (closedBeta) {
      if (!currentUser) {
        return sendJson(res, 401, { error: 'Beta Fechada: faça login para sincronizar seu estado.' });
      }
      const betaCheck = Accounts.checkBetaFeatureAccess(currentUser);
      if (!betaCheck.allowed) {
        return sendJson(res, betaCheck.statusCode || 403, { error: betaCheck.error, accessStatus: betaCheck.accessStatus });
      }
    }
    const targetFile = getStateFileForUser(currentUser);

    if (req.method === 'GET') {
      const saved = readPersistedState(targetFile);
      return sendJson(res, 200, {
        ok: true,
        hasServerState: Boolean(saved),
        storageMode: IS_SERVERLESS ? 'ephemeral-tmp' : 'persistent-disk',
        state: saved,
      });
    }

    if (req.method === 'POST') {
      if (!checkSameOrigin(req)) {
        return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
      }
      let body = req.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          return sendJson(res, 400, { error: 'JSON inválido.' });
        }
      }
      if (!body || typeof body !== 'object') {
        return sendJson(res, 400, { error: 'Payload inválido.' });
      }
      try {
        const sanitized = {
          updatedAt: Date.now(),
          memory: Array.isArray(body.memory) ? body.memory.slice(0, 100) : [],
          projects: Array.isArray(body.projects) ? body.projects.slice(0, 100) : [],
          missions: Array.isArray(body.missions) ? body.missions.slice(0, 100) : [],
          archive: Array.isArray(body.archive) ? body.archive.slice(0, 150) : [],
          cards: Array.isArray(body.cards) ? body.cards.slice(0, 200) : [],
          flows: Array.isArray(body.flows) ? body.flows.slice(0, 40) : [],
          constellation: body.constellation || null,
          hudConfig: body.hudConfig || null,
          graphicsConfig: body.graphicsConfig || null,
          valkyrieConfig: body.valkyrieConfig || null,
          photoStyleConfig: body.photoStyleConfig || null,
          voiceConfig: body.voiceConfig || null,
          creatorPhoto: typeof body.creatorPhoto === 'string' && body.creatorPhoto.length < 4_500_000 ? body.creatorPhoto : '',
        };
        writePersistedState(sanitized, targetFile);
        return sendJson(res, 200, {
          ok: true,
          updatedAt: sanitized.updatedAt,
          storageMode: IS_SERVERLESS ? 'ephemeral-tmp' : 'persistent-disk',
        });
      } catch {
        return sendJson(res, 500, { error: 'Não foi possível salvar estado no armazenamento do servidor.' });
      }
    }
  }

  if (action === 'brand_emblem' && req.method === 'POST') {
    if (!currentUser || !Accounts.isVerifiedCreatorUser(currentUser)) {
      return sendJson(res, 403, { error: 'Acesso negado: apenas o Criador verificado pode alterar o símbolo global, o nome ou a imagem do chat do app.' });
    }
    if (!checkSameOrigin(req)) {
      return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
    }
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { return sendJson(res, 400, { error: 'JSON inválido.' }); }
    }
    const isValidImg = (val) => !val || val.startsWith('/public/') || val.startsWith('/assets/') || Accounts.isSafeImageDataUrl(val) || /^https?:\/\//i.test(val);
    const patch = {};
    if (body?.brandEmblemUrl !== undefined) {
      const rawUrl = body.brandEmblemUrl === null ? '' : String(body.brandEmblemUrl).trim();
      if (!isValidImg(rawUrl)) return sendJson(res, 400, { error: 'Imagem inválida para o símbolo global.' });
      patch.brandEmblemUrl = rawUrl;
    }
    if (body?.brandThemePreset !== undefined) {
      patch.brandThemePreset = String(body.brandThemePreset || 'original').slice(0, 32);
    }
    if (body?.appDisplayName !== undefined) {
      patch.appDisplayName = Accounts.sanitizeText(body.appDisplayName, 36) || 'NEXUS AXIOM';
    }
    if (body?.chatAssistantName !== undefined) {
      patch.chatAssistantName = Accounts.sanitizeText(body.chatAssistantName, 16) || 'ORIO';
    }
    if (body?.chatAssistantAvatarUrl !== undefined) {
      const rawChatUrl = body.chatAssistantAvatarUrl === null ? '' : String(body.chatAssistantAvatarUrl).trim();
      if (!isValidImg(rawChatUrl)) return sendJson(res, 400, { error: 'Imagem inválida para o avatar do chat ORIO.' });
      patch.chatAssistantAvatarUrl = rawChatUrl;
    }
    const saved = writeBrandEmblem(patch);
    return sendJson(res, 200, { ok: true, ...saved });
  }

  if (action === 'app_rules' && req.method === 'POST') {
    if (!currentUser || !Accounts.isVerifiedCreatorUser(currentUser)) {
      return sendJson(res, 403, { error: 'Acesso negado: apenas o Criador verificado pode alterar as regras globais do aplicativo.' });
    }
    if (!checkSameOrigin(req)) {
      return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
    }
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { return sendJson(res, 400, { error: 'JSON inválido.' }); }
    }
    try {
      const store = AppRules.readRulesStore();
      const subAction = String(body?.subAction || body?.mode || 'save_rule').toLowerCase();
      if (subAction === 'save_document') {
        const updated = AppRules.updateRulesDocument(store, body);
        return sendJson(res, 200, { ok: true, ...updated });
      }
      if (subAction === 'save_settings') {
        const updated = AppRules.updateRulesSettings(store, body);
        return sendJson(res, 200, { ok: true, ...updated });
      }
      if (subAction === 'toggle_rule') {
        const { store: nextStore } = AppRules.toggleRule(store, body.ruleId, body.enabled);
        return sendJson(res, 200, { ok: true, ...nextStore });
      }
      if (subAction === 'delete_rule') {
        const { store: nextStore } = AppRules.deleteRule(store, body.ruleId);
        return sendJson(res, 200, { ok: true, ...nextStore });
      }
      const { store: nextStore } = AppRules.upsertRule(store, body.rule || body);
      return sendJson(res, 200, { ok: true, ...nextStore });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Erro ao salvar regra global.' });
    }
  }

  if (action === 'rebuild_apk') {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return sendJson(res, 405, { error: 'Método não permitido.' });
    }
    if (!currentUser || !Accounts.isVerifiedCreatorUser(currentUser)) {
      return sendJson(res, 403, { error: 'Apenas o Criador verificado pode recompilar o APK.' });
    }
    if (!checkSameOrigin(req)) {
      return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
    }
    const buildScript = path.join(ROOT_DIR, 'scripts', 'build-apk.sh');
    const sdkStatus = detectLocalAndroidSdk();
    if (IS_SERVERLESS || !fs.existsSync(buildScript) || !sdkStatus.available) {
      return sendJson(res, 400, {
        ok: false,
        needsGithubActions: true,
        releasesPageUrl: 'https://github.com/niyy7/NERVIY-NERO/releases/latest',
        githubActionsUrl: 'https://github.com/niyy7/NERVIY-NERO/actions/workflows/build-android-apk.yml',
        error: 'Este ambiente web não possui Android SDK instalado. O APK é compilado automaticamente via GitHub Actions na aba Releases de niyy7/NERVIY-NERO.',
      });
    }
    return execFile('bash', [buildScript], { cwd: ROOT_DIR, timeout: 120000 }, (err, _stdout, stderr) => {
      if (err) {
        return sendJson(res, 500, {
          ok: false,
          needsGithubActions: true,
          releasesPageUrl: 'https://github.com/niyy7/NERVIY-NERO/releases/latest',
          githubActionsUrl: 'https://github.com/niyy7/NERVIY-NERO/actions/workflows/build-android-apk.yml',
          error: `Falha ao compilar APK localmente: ${stderr ? stderr.slice(0, 220) : err.message}`,
        });
      }
      return sendJson(res, 200, { ok: true, rebuilt: true, apk: readApkStatus() });
    });
  }

  if (action === 'trigger_github_apk_release') {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return sendJson(res, 405, { error: 'Método não permitido.' });
    }
    if (!currentUser || !Accounts.isVerifiedCreatorUser(currentUser)) {
      return sendJson(res, 403, { error: 'Apenas o Criador verificado pode publicar Releases no GitHub.' });
    }
    if (!checkSameOrigin(req)) {
      return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
    }
    const cfg = getServerGithubConfig();
    const actionsUrl = `https://github.com/${cfg.owner}/${cfg.repo}/actions/workflows/build-android-apk.yml`;
    const releasesPageUrl = `https://github.com/${cfg.owner}/${cfg.repo}/releases`;
    if (!cfg.token) {
      return sendJson(res, 400, {
        ok: false,
        needsGithubToken: true,
        actionsUrl,
        releasesPageUrl,
        error: 'Nenhum GITHUB_TOKEN configurado no servidor. Configure no ARVION Dev (ou variável GITHUB_TOKEN) ou abra o GitHub Actions e clique em "Run workflow" para gerar a Release.',
      });
    }
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    const publicServerUrl = ApiSecurity.sanitizePublicServerUrl(body?.publicServerUrl || process.env.APP_URL || process.env.NEXUS_PUBLIC_SERVER_URL || '');
    try {
      const dispRes = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/actions/workflows/build-android-apk.yml/dispatches`, {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${cfg.token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'NERVIY-NERO-ReleaseDispatcher/1.0',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: JSON.stringify({
          ref: cfg.branch || 'main',
          inputs: { public_server_url: publicServerUrl },
        }),
      });
      if (dispRes.status === 204) {
        ghReleaseCache = { ts: 0, data: null };
        return sendJson(res, 200, {
          ok: true,
          dispatched: true,
          repo: `${cfg.owner}/${cfg.repo}`,
          branch: cfg.branch || 'main',
          actionsUrl,
          releasesPageUrl,
          message: 'Build do APK disparado no GitHub Actions. Em cerca de 2–4 minutos a Release aparecerá automaticamente em Releases.',
        });
      }
      const errTxt = await dispRes.text().catch(() => '');
      return sendJson(res, dispRes.status >= 400 ? dispRes.status : 502, {
        ok: false,
        actionsUrl,
        releasesPageUrl,
        error: `GitHub não aceitou o disparo (HTTP ${dispRes.status}). ${errTxt ? errTxt.slice(0, 140) : 'Verifique se o token possui permissão actions:write e contents:write.'}`,
      });
    } catch (err) {
      return sendJson(res, 502, {
        ok: false,
        actionsUrl,
        releasesPageUrl,
        error: `Falha ao conectar ao GitHub Actions: ${err.message}`,
      });
    }
  }

  if (action === 'storage_quota') {
    const MAX_CAP = 28 * 1024 * 1024 * 1024;
    let used = 0;
    try {
      if (fs.existsSync(DATA_DIR)) {
        for (const f of fs.readdirSync(DATA_DIR)) {
          try { used += fs.statSync(path.join(DATA_DIR, f)).size; } catch {}
        }
      }
    } catch {}
    return sendJson(res, 200, {
      ok: true,
      maxCapGb: 28,
      maxCapBytes: MAX_CAP,
      effectiveCapBytes: MAX_CAP,
      usedBytes: used,
      source: 'server-data-dir',
    });
  }

  if (action === 'app_links') {
    if (req.method === 'GET') {
      const saved = readAppLinks();
      return sendJson(res, 200, {
        ok: true,
        mediafireApkUrl: saved.mediafireApkUrl || '',
        fallbackApkUrl: '/downloads/nexus-axiom-beta.apk',
        githubApkUrl: 'https://github.com/niyy7/NERVIY-NERO/releases',
        updatedAt: saved.updatedAt || 0,
      });
    }
    if (!currentUser) {
      return sendJson(res, 401, { error: 'Faça login para visualizar os links de instalação do aplicativo.' });
    }
    if (req.method === 'POST') {
      if (!checkSameOrigin(req)) {
        return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
      }
      if (!Accounts.isVerifiedCreatorUser(currentUser)) {
        return sendJson(res, 403, { error: 'Apenas o Criador verificado pode publicar ou alterar o link MediaFire oficial.' });
      }
      let body = req.body;
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch { return sendJson(res, 400, { error: 'JSON inválido.' }); }
      }
      const rawUrl = String(body?.mediafireApkUrl || '').trim();
      const normalized = rawUrl ? AppRuntimeCore.normalizeMediafireUrl(rawUrl) : '';
      if (rawUrl && !normalized) {
        return sendJson(res, 400, { error: 'URL inválida ou insegura. Use um link público começando com https:// (MediaFire, GitHub Releases público, Drive etc.) — links http, localhost ou de preview (ais-dev/run.app) são bloqueados.' });
      }
      const next = { mediafireApkUrl: normalized, updatedAt: Date.now() };
      writeAppLinks(next);
      return sendJson(res, 200, {
        ok: true,
        mediafireApkUrl: next.mediafireApkUrl,
        fallbackApkUrl: '/downloads/nexus-axiom-beta.apk',
        updatedAt: next.updatedAt,
      });
    }
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  const buildLanPayload = () => {
    const lanConfig = LanCore.readLanConfig(DATA_DIR, { isServerless: IS_SERVERLESS });
    const port = Number(process.env.PORT) || 3000;
    const lanUrls = IS_SERVERLESS ? [] : LanCore.discoverLanUrls(os.networkInterfaces(), port, 'http');
    const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
    return {
      ok: true,
      wifiEnabled: lanConfig.wifiEnabled,
      requirePairing: lanConfig.requirePairing,
      lanOnlyStrict: lanConfig.lanOnlyStrict,
      pairingCode: lanConfig.pairingCode,
      codeSource: lanConfig.codeSource,
      updatedAt: lanConfig.updatedAt,
      serverless: IS_SERVERLESS,
      port,
      lanUrls,
      hostRole: isCreator ? 'creator' : 'local_host',
    };
  };

  if (action === 'lan_status' || action === 'lan_config') {
    if (!currentUser) {
      return sendJson(res, 401, { error: 'Faça login para gerenciar o servidor no seu Wi-Fi.' });
    }
    const peerIp = LanCore.extractDirectPeerIp(req);
    const isCreator = Accounts.isVerifiedCreatorUser(currentUser);
    if (!LanCore.canManageLanHost({ user: currentUser, peerIp, isCreator, isServerless: IS_SERVERLESS })) {
      return sendJson(res, 403, { error: 'Para sua segurança, apenas o computador/aparelho anfitrião (localhost) ou o Criador pode alterar o PIN e as regras do Wi-Fi.' });
    }
    if (action === 'lan_status') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return sendJson(res, 405, { error: 'Método não permitido.' });
      }
      return sendJson(res, 200, buildLanPayload());
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return sendJson(res, 405, { error: 'Método não permitido.' });
    }
    if (!checkSameOrigin(req)) {
      return sendJson(res, 403, { error: 'Origem da solicitação não permitida.' });
    }
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { return sendJson(res, 400, { error: 'JSON inválido.' }); }
    }
    try {
      LanCore.updateLanConfig(DATA_DIR, {
        wifiEnabled: typeof body?.wifiEnabled === 'boolean' ? body.wifiEnabled : undefined,
        requirePairing: typeof body?.requirePairing === 'boolean' ? body.requirePairing : undefined,
        lanOnlyStrict: typeof body?.lanOnlyStrict === 'boolean' ? body.lanOnlyStrict : undefined,
        rotateCode: Boolean(body?.rotateCode),
      }, { isServerless: IS_SERVERLESS });
      return sendJson(res, 200, buildLanPayload());
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Falha ao atualizar configuração Wi-Fi.' });
    }
  }

  // Diagnostics & infrastructure telemetry: strictly exclusive to verified Creator
  if (!currentUser) {
    return sendJson(res, 401, { error: 'Autenticação necessária para acessar o System Manager.' });
  }
  if (!Accounts.isVerifiedCreatorUser(currentUser)) {
    return sendJson(res, 403, { error: 'Acesso negado: diagnósticos, logs internos e infraestrutura são exclusivos da conta do Criador.' });
  }

  if (req.method === 'GET') {
    const integrity = checkIntegrity();
    const openaiConfigured = isUsableSecret(process.env.OPENAI_API_KEY) && Boolean(process.env.OPENAI_MODEL && process.env.OPENAI_MODEL.trim());
    const mapsConfigured = ['GOOGLE_MAPS_API_KEY', 'VITE_GOOGLE_MAPS_API_KEY', 'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', 'MAPS_API_KEY']
      .some((k) => isUsableSecret(process.env[k]));
    const activeModel = openaiConfigured ? process.env.OPENAI_MODEL.trim() : 'nexus-neural-free';

    const prodUrl = ApiSecurity.sanitizePublicServerUrl(process.env.APP_URL || process.env.NEXUS_PUBLIC_SERVER_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ''));
    return sendJson(res, 200, {
      ok: true,
      version: '2.3.0',
      engine: 'NEXUS-ORION Core',
      checkedAt: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      authConfigured: Boolean(getAccessCode()),
      sessionSecretConfigured: Boolean((process.env.NEXUS_SESSION_SECRET || '').trim()),
      closedBeta: closedBeta,
      deploymentTarget: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
      publicServerUrl: prodUrl,
      mapsConfigured,
      lanStatus: buildLanPayload(),
      providers: {
        gemini: false,
        openai: openaiConfigured,
        anyConfigured: openaiConfigured,
        activeModel,
      },
      storageMode: IS_SERVERLESS ? 'ephemeral-tmp' : 'persistent-disk',
      serverStorageAvailable: true,
      hasPersistedState: fs.existsSync(STATE_FILE),
      integrity,
    });
  }

  res.setHeader('Allow', 'GET, POST');
  return sendJson(res, 405, { error: 'Método não permitido.' });
};
