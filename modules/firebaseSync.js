// NEXUS-ORION Cloud Persistence (Firebase Firestore + Auth) & Local IndexedDB Vault
// Zero-build ESM module using Firebase v11.4.0 CDN

import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  query,
  orderBy,
  where,
  limit,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const IDB_NAME = 'nexus_persistent_vault_v1';
const IDB_STORE = 'snapshots';
const IDB_VERSION = 1;

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

let firebaseApp = null;
let firebaseAuth = null;
let firebaseDb = null;
let firebaseConfig = null;
let initPromise = null;
let currentCloudUser = null;
let connectionVerified = false;
let lastCloudError = '';
let lastSyncAt = 0;
let isSyncing = false;
let reconcileBootDone = false;
const statusListeners = new Set();

function syncCore() {
  return (typeof window !== 'undefined' && window.NexusCloudSyncCore) ? window.NexusCloudSyncCore : null;
}

function safeDocId(raw, prefix = 'doc') {
  const c = syncCore();
  if (c?.sanitizeDocId) return c.sanitizeDocId(raw, prefix);
  return String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || `${prefix}_${Date.now().toString(36)}`;
}

function isCreatorCloudUser() {
  const email = String(firebaseAuth?.currentUser?.email || '').toLowerCase();
  return Boolean(
    firebaseDb
    && firebaseAuth?.currentUser?.emailVerified
    && email === 'fellipealvesdossantosreidelas@gmail.com'
  );
}

function setSyncing(next) {
  isSyncing = Boolean(next);
  notifyListeners();
}

function notifyListeners() {
  const status = getStatus();
  for (const fn of statusListeners) {
    try { fn(status); } catch {}
  }
  try {
    window.dispatchEvent(new CustomEvent('nexus:cloud-status', { detail: status }));
  } catch {}
}

function openVaultDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Falha ao abrir vault local.'));
  });
}

async function idbGet(key) {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result?.value || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    try {
      const raw = localStorage.getItem(`nexus_vault_fb_${key}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}

async function idbSet(key, value) {
  try {
    const db = await openVaultDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ key, value, savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    try {
      localStorage.setItem(`nexus_vault_fb_${key}`, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
}

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth?.currentUser?.uid,
      email: firebaseAuth?.currentUser?.email,
      emailVerified: firebaseAuth?.currentUser?.emailVerified,
      isAnonymous: firebaseAuth?.currentUser?.isAnonymous,
    },
    operationType,
    path,
  };
  lastCloudError = errInfo.error;
  console.error('Firestore Error:', JSON.stringify(errInfo));
  notifyListeners();
  throw new Error(errInfo.error);
}

async function compressImageDataUrlForCloud(dataUrl, maxDim = 512, maxChars = 260000) {
  const str = String(dataUrl || '').trim();
  if (!str) return '';
  if (!str.startsWith('data:')) {
    return str.length <= maxChars ? str : '';
  }
  if (!str.startsWith('data:image/')) {
    // Video blobs stay in IndexedDB local vault; avoid overflowing Firestore 1MB limit
    return '';
  }
  if (str.length <= maxChars) return str;
  if (typeof document === 'undefined') return '';

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let w = img.naturalWidth || img.width || maxDim;
      let h = img.naturalHeight || img.height || maxDim;
      const ratio = Math.min(1, maxDim / Math.max(w, h));
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      let out = canvas.toDataURL('image/webp', 0.84);
      if (out.length > maxChars) {
        out = canvas.toDataURL('image/webp', 0.68);
      }
      if (out.length > maxChars) {
        const half = document.createElement('canvas');
        half.width = Math.max(64, Math.round(w * 0.6));
        half.height = Math.max(64, Math.round(h * 0.6));
        half.getContext('2d').drawImage(canvas, 0, 0, half.width, half.height);
        out = half.toDataURL('image/webp', 0.65);
      }
      resolve(out.length <= maxChars ? out : '');
    };
    img.onerror = () => resolve('');
    img.src = str;
  });
}

function browserOnline() {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function isTransientNetworkError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    code === 'auth/network-request-failed'
    || code === 'unavailable'
    || msg.includes('network-request-failed')
    || msg.includes('the client is offline')
    || msg.includes('failed to fetch')
    || msg.includes('networkerror')
  );
}

function formatAuthError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || err || '');
  if (code === 'auth/network-request-failed' || /network-request-failed|failed to fetch|networkerror/i.test(msg)) {
    return 'Sem conexão com o servidor de login Google no momento. Verifique sua internet/bloqueador ou tente novamente — seus dados seguem salvos no dispositivo.';
  }
  if (code === 'auth/popup-blocked') {
    return 'O navegador bloqueou a janela de login Google. Permita pop-ups para este site e tente novamente.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Janela de login Google fechada antes de concluir.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Solicitação de login Google cancelada por outra janela aberta.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Este domínio ainda não está autorizado no Firebase Authentication.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas de login seguidas. Aguarde alguns segundos e tente novamente.';
  }
  return msg || 'Não foi possível conectar à conta Google agora.';
}

async function testConnection() {
  if (!firebaseDb || !firebaseAuth?.currentUser) return false;
  if (!browserOnline()) {
    lastCloudError = 'Sem conexão com a internet. Modo cofre local (IndexedDB) ativo.';
    notifyListeners();
    return false;
  }
  try {
    await getDocFromServer(doc(firebaseDb, 'test', 'connection'));
    connectionVerified = true;
    lastCloudError = '';
    notifyListeners();
    return true;
  } catch (error) {
    if (isTransientNetworkError(error)) {
      lastCloudError = 'Sem conexão com o banco Firestore agora. Usando cofre local (IndexedDB).';
    } else if (error instanceof Error && error.message.includes('permission-denied')) {
      connectionVerified = true;
      lastCloudError = '';
    }
    notifyListeners();
    return connectionVerified;
  }
}

let authGuardsBound = false;

function bindAuthNetworkGuards() {
  if (authGuardsBound || typeof window === 'undefined') return;
  authGuardsBound = true;
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const code = String(reason?.code || '').toLowerCase();
    const msg = String(reason?.message || '');
    if (code === 'auth/network-request-failed' || /auth\/network-request-failed/i.test(msg)) {
      event.preventDefault();
      lastCloudError = formatAuthError(reason);
      console.warn('Firebase Auth background network request deferred:', lastCloudError);
      notifyListeners();
    }
  });
  window.addEventListener('online', () => {
    if (firebaseAuth?.currentUser && firebaseDb) {
      testConnection().catch(() => {});
      if (dirtyWorkspace || workspaceSyncTimer) {
        flushWorkspaceToCloud({ force: true }).catch(() => {});
      }
    }
  });
  window.addEventListener('offline', () => {
    connectionVerified = false;
    lastCloudError = 'Dispositivo offline. Salvando alterações localmente no IndexedDB.';
    notifyListeners();
  });
}

async function init() {
  if (initPromise) return initPromise;
  bindAuthNetworkGuards();
  initPromise = (async () => {
    try {
      const res = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('Configuração Firebase indisponível.');
      firebaseConfig = await res.json();
      if (!firebaseConfig?.projectId || !firebaseConfig?.apiKey) {
        throw new Error('Configuração Firebase incompleta.');
      }
      firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
      firebaseAuth = getAuth(firebaseApp);
      try {
        await setPersistence(firebaseAuth, browserLocalPersistence);
      } catch (persistErr) {
        console.warn('Firebase Auth persistence fallback:', persistErr?.message || persistErr);
      }
      firebaseDb = firebaseConfig.firestoreDatabaseId
        ? getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId)
        : getFirestore(firebaseApp);

      onAuthStateChanged(
        firebaseAuth,
        (fbUser) => {
          currentCloudUser = fbUser || null;
          if (fbUser && browserOnline()) {
            testConnection().catch(() => {});
          } else if (!fbUser) {
            connectionVerified = false;
          }
          notifyListeners();
        },
        (err) => {
          if (isTransientNetworkError(err)) {
            lastCloudError = formatAuthError(err);
            console.warn('Firebase Auth state listener offline:', err?.code || err?.message);
          } else {
            lastCloudError = formatAuthError(err);
          }
          notifyListeners();
        }
      );
      return true;
    } catch (err) {
      lastCloudError = isTransientNetworkError(err) ? formatAuthError(err) : (err?.message || 'Firebase não inicializado.');
      notifyListeners();
      return false;
    }
  })();
  return initPromise;
}

async function signInGoogle() {
  if (!browserOnline()) {
    lastCloudError = formatAuthError({ code: 'auth/network-request-failed' });
    notifyListeners();
    const offlineErr = new Error(lastCloudError);
    offlineErr.code = 'auth/network-request-failed';
    throw offlineErr;
  }
  const ready = await init();
  if (!ready || !firebaseAuth) {
    throw new Error(lastCloudError || 'Firebase Auth ainda não está disponível.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(firebaseAuth, provider);
    currentCloudUser = cred.user;
    lastCloudError = '';
    await testConnection();
    notifyListeners();
    return cred.user;
  } catch (err) {
    const friendly = formatAuthError(err);
    lastCloudError = friendly;
    notifyListeners();
    const wrapped = new Error(friendly);
    if (err?.code) wrapped.code = err.code;
    throw wrapped;
  }
}

async function signOutGoogle() {
  if (!firebaseAuth) return;
  await signOut(firebaseAuth);
  currentCloudUser = null;
  connectionVerified = false;
  notifyListeners();
}

function sanitizePrefsForCloud(prefs = {}) {
  const src = prefs && typeof prefs === 'object' ? prefs : {};
  const clone = {};
  const keys = Object.keys(src).slice(0, 38);
  for (const k of keys) {
    const val = src[k];
    if (val === undefined) continue;
    if (typeof val === 'string') {
      clone[k] = val.length > 160000 ? '' : val;
    } else if (val && typeof val === 'object' && !Array.isArray(val)) {
      const sub = {};
      for (const [sk, sv] of Object.entries(val)) {
        if (sv === undefined) continue;
        if (typeof sv === 'string' && sv.length > 160000) {
          sub[sk] = '';
        } else {
          sub[sk] = sv;
        }
      }
      clone[k] = sub;
    } else {
      clone[k] = val;
    }
  }
  return clone;
}

function buildLocalProfileSnapshot(user) {
  if (!user) return null;
  const avatarObj = typeof user.avatar === 'object' && user.avatar !== null
    ? user.avatar
    : { url: typeof user.avatar === 'string' ? user.avatar : '', posX: 50, posY: 50, scale: 100 };
  const bannerObj = typeof user.banner === 'object' && user.banner !== null
    ? user.banner
    : { url: typeof user.banner === 'string' ? user.banner : '', posX: 50, posY: 50, scale: 100 };

  return {
    userId: String(user.id || ''),
    email: String(user.email || ''),
    username: String(user.username || ''),
    displayName: String(user.displayName || 'Lipex_ttrem7').slice(0, 80),
    preferredCallName: String(user.preferredCallName || '').slice(0, 60),
    bio: String(user.bio || '').slice(0, 400),
    statusState: ['online', 'idle', 'dnd', 'invisible'].includes(user.status?.state) ? user.status.state : 'online',
    statusText: String(user.status?.text || '').slice(0, 100),
    region: String(user.region || 'BR-Sudeste').slice(0, 40),
    avatar: {
      url: String(avatarObj.url || ''),
      posX: Number.isFinite(Number(avatarObj.posX)) ? Math.max(0, Math.min(100, Math.round(Number(avatarObj.posX)))) : 50,
      posY: Number.isFinite(Number(avatarObj.posY)) ? Math.max(0, Math.min(100, Math.round(Number(avatarObj.posY)))) : 50,
      scale: Number.isFinite(Number(avatarObj.scale)) ? Math.max(100, Math.min(220, Math.round(Number(avatarObj.scale)))) : 100,
    },
    banner: {
      url: String(bannerObj.url || ''),
      posX: Number.isFinite(Number(bannerObj.posX)) ? Math.max(0, Math.min(100, Math.round(Number(bannerObj.posX)))) : 50,
      posY: Number.isFinite(Number(bannerObj.posY)) ? Math.max(0, Math.min(100, Math.round(Number(bannerObj.posY)))) : 50,
      scale: Number.isFinite(Number(bannerObj.scale)) ? Math.max(100, Math.min(220, Math.round(Number(bannerObj.scale)))) : 100,
    },
    preferences: user.preferences && typeof user.preferences === 'object' ? user.preferences : {},
    creatorEmblem: user.creatorEmblem || null,
    clientUpdatedMs: Number(user.updatedAt || Date.now()),
  };
}

async function saveProfile(user) {
  if (!user) return { ok: false };
  const snap = buildLocalProfileSnapshot(user);
  snap.clientUpdatedMs = Date.now();
  await idbSet('profile', snap);
  if (user.isCreator && user.preferences?.launcherIconConfig) {
    await idbSet('launcherBrand', {
      launcherIconUrl: user.preferences.launcherIconConfig.url || '',
      launcherShape: user.preferences.launcherIconConfig.shape || 'squircle',
      launcherBgColor: user.preferences.launcherIconConfig.bgColor || '#02050b',
      launcherPaddingPct: Number(user.preferences.launcherIconConfig.paddingPct ?? 8),
      brandEmblemUrl: user.preferences.brandEmblemUrl || '',
      brandThemePreset: user.preferences.brandThemePreset || 'original',
      clientUpdatedMs: snap.clientUpdatedMs,
    });
  }

  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser || !firebaseAuth.currentUser.emailVerified) {
    notifyListeners();
    return { ok: true, localOnly: true };
  }

  const uid = firebaseAuth.currentUser.uid;
  const docPath = `userProfiles/${uid}`;
  try {
    const avatarUrl = await compressImageDataUrlForCloud(snap.avatar.url, 512, 260000);
    const bannerUrl = await compressImageDataUrlForCloud(snap.banner.url, 960, 260000);
    const prefsCloud = sanitizePrefsForCloud(snap.preferences);
    if (prefsCloud.valkyrieConfig?.customUrl) {
      prefsCloud.valkyrieConfig.customUrl = await compressImageDataUrlForCloud(prefsCloud.valkyrieConfig.customUrl, 640, 140000);
    }
    if (prefsCloud.creatorPhoto) {
      prefsCloud.creatorPhoto = await compressImageDataUrlForCloud(prefsCloud.creatorPhoto, 480, 120000);
    }
    if (prefsCloud.brandEmblemUrl) {
      prefsCloud.brandEmblemUrl = await compressImageDataUrlForCloud(prefsCloud.brandEmblemUrl, 384, 120000);
    }
    if (prefsCloud.launcherIconConfig?.url) {
      prefsCloud.launcherIconConfig.url = await compressImageDataUrlForCloud(prefsCloud.launcherIconConfig.url, 256, 120000);
    }

    const basePayload = {
      displayName: snap.displayName || 'NEXUS User',
      preferredCallName: snap.preferredCallName,
      bio: snap.bio,
      statusState: snap.statusState,
      statusText: snap.statusText,
      region: snap.region,
      avatarUrl,
      avatarPosX: snap.avatar.posX,
      avatarPosY: snap.avatar.posY,
      avatarScale: snap.avatar.scale,
      bannerUrl,
      preferences: prefsCloud,
      clientUpdatedMs: snap.clientUpdatedMs,
    };

    const ref = doc(firebaseDb, 'userProfiles', uid);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    }
    lastSyncAt = Date.now();
    lastCloudError = '';
    notifyListeners();
    return { ok: true, cloud: true };
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    } catch (loggedErr) {
      return { ok: true, localOnly: true, error: loggedErr.message };
    }
  }
}

async function saveRules(rulesStore) {
  if (!rulesStore || typeof rulesStore !== 'object') return { ok: false };
  const clientUpdatedMs = Number(rulesStore.updatedAt || Date.now());
  const localSnap = {
    ageRating: ['18+', '16+', '12+', 'all'].includes(rulesStore.ageRating) ? rulesStore.ageRating : '18+',
    enforceStrict: rulesStore.enforceStrict !== false,
    applyToCreator: rulesStore.applyToCreator !== false,
    rulesDocumentText: String(rulesStore.rulesDocumentText || '').slice(0, 24000),
    rules: Array.isArray(rulesStore.rules) ? rulesStore.rules.slice(0, 100) : [],
    clientUpdatedMs,
  };
  await idbSet('rules', localSnap);

  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser || !firebaseAuth.currentUser.emailVerified) {
    notifyListeners();
    return { ok: true, localOnly: true };
  }

  const uid = firebaseAuth.currentUser.uid;
  const docPath = 'appConfig/globalRules';
  try {
    const cleanRules = localSnap.rules.map((r) => ({
      id: String(r.id || '').slice(0, 64),
      title: String(r.title || '').slice(0, 100),
      scope: String(r.scope || 'all').slice(0, 24),
      ruleType: String(r.ruleType || 'enforced').slice(0, 24),
      directive: String(r.directive || '').slice(0, 1200),
      blockedTerms: Array.isArray(r.blockedTerms) ? r.blockedTerms.slice(0, 40) : [],
      enabled: r.enabled !== false,
      priority: Number(r.priority || 100),
      updatedAt: Number(r.updatedAt || clientUpdatedMs),
    }));

    const basePayload = {
      updatedByUid: uid,
      ageRating: localSnap.ageRating,
      rulesDocument: localSnap.rulesDocumentText,
      rulesCount: cleanRules.length,
      rules: cleanRules,
      clientUpdatedMs,
    };

    const ref = doc(firebaseDb, 'appConfig', 'globalRules');
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    }
    lastSyncAt = Date.now();
    lastCloudError = '';
    notifyListeners();
    return { ok: true, cloud: true };
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    } catch (loggedErr) {
      return { ok: true, localOnly: true, error: loggedErr.message };
    }
  }
}

async function saveLauncherBrand(brandConfig = {}) {
  const clientUpdatedMs = Number(brandConfig.updatedAt || Date.now());
  const localSnap = {
    launcherIconUrl: String(brandConfig.launcherIconUrl || ''),
    launcherShape: ['squircle', 'circle', 'rounded', 'full'].includes(brandConfig.launcherShape) ? brandConfig.launcherShape : 'squircle',
    launcherBgColor: /^#[0-9a-fA-F]{6}$/.test(String(brandConfig.launcherBgColor || '')) ? String(brandConfig.launcherBgColor).toLowerCase() : '#02050b',
    launcherPaddingPct: Math.max(0, Math.min(30, Math.round(Number(brandConfig.launcherPaddingPct ?? 8)))),
    brandEmblemUrl: String(brandConfig.brandEmblemUrl || ''),
    brandThemePreset: String(brandConfig.brandThemePreset || 'original'),
    png192DataUrl: String(brandConfig.png192DataUrl || ''),
    png512DataUrl: String(brandConfig.png512DataUrl || ''),
    clientUpdatedMs,
  };
  await idbSet('launcherBrand', localSnap);

  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser || !firebaseAuth.currentUser.emailVerified) {
    notifyListeners();
    return { ok: true, localOnly: true };
  }

  const uid = firebaseAuth.currentUser.uid;
  const docPath = 'appConfig/launcherBrand';
  try {
    const cloudLauncherUrl = await compressImageDataUrlForCloud(localSnap.launcherIconUrl || localSnap.png512DataUrl, 512, 280000);
    const cloudEmblemUrl = await compressImageDataUrlForCloud(localSnap.brandEmblemUrl, 512, 260000);
    const basePayload = {
      updatedByUid: uid,
      launcherIconUrl: cloudLauncherUrl,
      iconShape: localSnap.launcherShape,
      bgColor: localSnap.launcherBgColor,
      paddingPct: localSnap.launcherPaddingPct,
      brandEmblemUrl: cloudEmblemUrl,
      clientUpdatedMs,
    };
    const ref = doc(firebaseDb, 'appConfig', 'launcherBrand');
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    }
    lastSyncAt = Date.now();
    lastCloudError = '';
    notifyListeners();
    return { ok: true, cloud: true };
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    } catch (loggedErr) {
      return { ok: true, localOnly: true, error: loggedErr.message };
    }
  }
}

async function loadBestProfileSnapshot() {
  const localSnap = await idbGet('profile');
  let cloudSnap = null;

  await init();
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified) {
    try {
      const ref = doc(firebaseDb, 'userProfiles', firebaseAuth.currentUser.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const d = snap.data();
        cloudSnap = {
          displayName: d.displayName,
          preferredCallName: d.preferredCallName,
          bio: d.bio,
          statusState: d.statusState,
          statusText: d.statusText,
          region: d.region,
          avatar: {
            url: d.avatarUrl || '',
            posX: Number.isFinite(Number(d.avatarPosX)) ? Math.max(0, Math.min(100, Math.round(Number(d.avatarPosX)))) : 50,
            posY: Number.isFinite(Number(d.avatarPosY)) ? Math.max(0, Math.min(100, Math.round(Number(d.avatarPosY)))) : 50,
            scale: Number.isFinite(Number(d.avatarScale)) ? Math.max(100, Math.min(220, Math.round(Number(d.avatarScale)))) : 100,
          },
          banner: {
            url: d.bannerUrl || '',
            posX: 50,
            posY: 50,
            scale: 100,
          },
          preferences: d.preferences || {},
          clientUpdatedMs: Number(d.clientUpdatedMs || 0),
        };
      }
    } catch (err) {
      console.warn('Cloud profile read skipped:', err?.message || err);
    }
  }

  if (cloudSnap && localSnap) {
    return (cloudSnap.clientUpdatedMs || 0) >= (localSnap.clientUpdatedMs || 0)
      ? {
        ...localSnap,
        ...cloudSnap,
        avatar: cloudSnap.avatar?.url ? cloudSnap.avatar : localSnap.avatar,
        banner: cloudSnap.banner?.url ? cloudSnap.banner : localSnap.banner,
        preferences: { ...(localSnap.preferences || {}), ...(cloudSnap.preferences || {}) },
      }
      : localSnap;
  }
  return cloudSnap || localSnap || null;
}

async function loadBestRulesSnapshot() {
  const localSnap = await idbGet('rules');
  let cloudSnap = null;
  await init();
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified) {
    try {
      const snap = await getDoc(doc(firebaseDb, 'appConfig', 'globalRules'));
      if (snap.exists()) {
        const d = snap.data();
        cloudSnap = {
          ageRating: d.ageRating || '18+',
          rulesDocumentText: d.rulesDocument || '',
          rules: Array.isArray(d.rules) ? d.rules : [],
          clientUpdatedMs: Number(d.clientUpdatedMs || 0),
        };
      }
    } catch {}
  }
  if (cloudSnap && localSnap) {
    return (cloudSnap.clientUpdatedMs || 0) >= (localSnap.clientUpdatedMs || 0)
      ? { ...localSnap, ...cloudSnap }
      : localSnap;
  }
  return cloudSnap || localSnap || null;
}

async function loadBestBrandSnapshot() {
  const localSnap = await idbGet('launcherBrand');
  let cloudSnap = null;
  await init();
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified) {
    try {
      const snap = await getDoc(doc(firebaseDb, 'appConfig', 'launcherBrand'));
      if (snap.exists()) {
        const d = snap.data();
        cloudSnap = {
          launcherIconUrl: d.launcherIconUrl || '',
          launcherShape: d.iconShape || 'squircle',
          launcherBgColor: d.bgColor || '#02050b',
          launcherPaddingPct: Number(d.paddingPct ?? 8),
          brandEmblemUrl: d.brandEmblemUrl || '',
          clientUpdatedMs: Number(d.clientUpdatedMs || 0),
        };
      }
    } catch {}
  }
  if (cloudSnap && localSnap) {
    return (cloudSnap.clientUpdatedMs || 0) >= (localSnap.clientUpdatedMs || 0)
      ? { ...localSnap, ...cloudSnap }
      : localSnap;
  }
  return cloudSnap || localSnap || null;
}

function isServerProfileSeedDefault(serverUser) {
  if (!serverUser) return true;
  const avUrl = typeof serverUser.avatar === 'object' ? serverUser.avatar?.url : serverUser.avatar;
  const bnUrl = serverUser.banner?.url;
  const isDefaultName = !serverUser.displayName || serverUser.displayName === 'Lipex_ttrem7';
  const hasDefaultCall = !serverUser.preferredCallName || serverUser.preferredCallName === 'Lipex_ttrem7';
  const hasNoBio = !serverUser.bio || /Arquiteto Principal.*NEXUS-ORION/i.test(serverUser.bio);
  return isDefaultName && hasDefaultCall && !avUrl && !bnUrl && hasNoBio;
}

async function reconcileOnBoot({ serverUser, apiFetch, force = false } = {}) {
  if (reconcileBootDone && !force) return { restored: false };
  reconcileBootDone = true;
  if (!serverUser || !apiFetch) return { restored: false };

  let restoredUser = null;
  let restoredRules = null;
  let restoredBrand = null;
  let restoredAnything = false;

  // 1. Reconcile User Profile & Visual Preferences
  const bestProfile = await loadBestProfileSnapshot();
  if (bestProfile) {
    const serverUpdatedAt = Number(serverUser.updatedAt || 0);
    const snapTime = Number(bestProfile.clientUpdatedMs || 0);
    const seedWiped = isServerProfileSeedDefault(serverUser);
    const snapCustomized = Boolean(
      bestProfile.avatar?.url
      || bestProfile.banner?.url
      || (bestProfile.displayName && bestProfile.displayName !== 'Lipex_ttrem7')
      || (bestProfile.preferredCallName && bestProfile.preferredCallName !== 'Lipex_ttrem7')
      || bestProfile.bio
    );
    const hasCustomPrefs = Boolean(
      bestProfile.preferences
      && typeof bestProfile.preferences === 'object'
      && Object.keys(bestProfile.preferences).length > 0
    );
    const shouldRestoreProfile = force || (seedWiped && (snapCustomized || hasCustomPrefs)) || (snapTime > serverUpdatedAt + 2000 && (snapCustomized || hasCustomPrefs));

    if (shouldRestoreProfile) {
      try {
        const res = await apiFetch('/api/accounts?action=update_profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            displayName: bestProfile.displayName || serverUser.displayName,
            preferredCallName: bestProfile.preferredCallName ?? serverUser.preferredCallName,
            bio: bestProfile.bio ?? serverUser.bio,
            region: bestProfile.region || serverUser.region,
            status: {
              state: bestProfile.statusState || serverUser.status?.state || 'online',
              text: bestProfile.statusText ?? (serverUser.status?.text || ''),
            },
            avatar: bestProfile.avatar?.url ? bestProfile.avatar : undefined,
            banner: bestProfile.banner?.url ? bestProfile.banner : undefined,
            preferences: bestProfile.preferences || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.user) {
          restoredUser = data.user;
          restoredAnything = true;
        }
      } catch {}
    } else {
      // Server already holds newer or equal customized profile -> keep vault up-to-date
      await idbSet('profile', buildLocalProfileSnapshot(serverUser));
    }
  } else {
    // First-time baseline snapshot
    await idbSet('profile', buildLocalProfileSnapshot(serverUser));
  }

  // 2. Reconcile Global Rules & Brand Icon (Creator only)
  if (serverUser.isCreator) {
    try {
      const bestRules = await loadBestRulesSnapshot();
      const rulesRes = await apiFetch('/api/system?action=app_rules', { cache: 'no-store' });
      const serverRules = rulesRes.ok ? await rulesRes.json().catch(() => null) : null;
      if (bestRules && serverRules) {
        const defDoc = window.NexusAppRulesCore?.DEFAULT_RULES_DOCUMENT || '';
        const serverIsDefault = !serverRules.rulesDocumentText || serverRules.rulesDocumentText.trim() === defDoc.trim();
        const snapHasCustomRules = Boolean(bestRules.rulesDocumentText && bestRules.rulesDocumentText.trim() !== defDoc.trim());
        const shouldRestoreRules = force || (serverIsDefault && snapHasCustomRules) || ((bestRules.clientUpdatedMs || 0) > Number(serverRules.updatedAt || 0) + 2000 && snapHasCustomRules);
        if (shouldRestoreRules) {
          const postR = await apiFetch('/api/system?action=app_rules', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              subAction: 'save_document',
              rulesDocumentText: bestRules.rulesDocumentText,
              ageRating: bestRules.ageRating || '18+',
              enforceStrict: bestRules.enforceStrict !== false,
              applyToCreator: bestRules.applyToCreator !== false,
            }),
          });
          if (postR.ok) {
            restoredRules = await postR.json().catch(() => null);
            restoredAnything = true;
          }
        }
      } else if (serverRules && !bestRules) {
        await idbSet('rules', {
          ageRating: serverRules.ageRating || '18+',
          enforceStrict: serverRules.enforceStrict !== false,
          applyToCreator: serverRules.applyToCreator !== false,
          rulesDocumentText: serverRules.rulesDocumentText || '',
          rules: serverRules.rules || [],
          clientUpdatedMs: Number(serverRules.updatedAt || Date.now()),
        });
      }
    } catch {}

    try {
      const bestBrand = await loadBestBrandSnapshot();
      const brandRes = await apiFetch('/api/system?action=brand_emblem', { cache: 'no-store' });
      const serverBrand = brandRes.ok ? await brandRes.json().catch(() => null) : null;
      if (bestBrand && serverBrand) {
        const serverEmptyBrand = !serverBrand.brandEmblemUrl && !serverBrand.launcherIconUrl;
        const snapHasBrand = Boolean(bestBrand.brandEmblemUrl || bestBrand.launcherIconUrl || bestBrand.png192DataUrl);
        if (snapHasBrand && (force || serverEmptyBrand || (bestBrand.clientUpdatedMs || 0) > Number(serverBrand.updatedAt || 0) + 2000)) {
          if (bestBrand.brandEmblemUrl) {
            await apiFetch('/api/system?action=brand_emblem', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                brandEmblemUrl: bestBrand.brandEmblemUrl,
                brandThemePreset: bestBrand.brandThemePreset || 'original',
              }),
            });
          }
          if (bestBrand.png192DataUrl && bestBrand.png512DataUrl) {
            const lRes = await apiFetch('/api/accounts?action=update_launcher_icon', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                iconUrl: bestBrand.launcherIconUrl,
                shape: bestBrand.launcherShape || 'squircle',
                bgColor: bestBrand.launcherBgColor || '#02050b',
                paddingPct: bestBrand.launcherPaddingPct ?? 8,
                png192DataUrl: bestBrand.png192DataUrl,
                png512DataUrl: bestBrand.png512DataUrl,
              }),
            });
            if (lRes.ok) {
              const ld = await lRes.json().catch(() => null);
              if (ld?.user) restoredUser = ld.user;
            }
          }
          restoredBrand = bestBrand;
          restoredAnything = true;
        }
      }
    } catch {}
  }

  // 3. Reconcile Full Workspace State (Settings, Modules, KlyraTalk)
  let restoredWorkspace = null;
  try {
    const bestWs = await loadAppSettings();
    if (bestWs && typeof bestWs === 'object') {
      restoredWorkspace = bestWs;
      const localRaw = (() => {
        try { return JSON.parse(localStorage.getItem('nexus-orion-state-v1') || 'null'); } catch { return null; }
      })();
      const localTs = Number(localRaw?.clientUpdatedMs || 0);
      const wsTs = Number(bestWs.clientUpdatedMs || bestWs.savedAt || 0);
      if (force || !localRaw || wsTs > localTs + 1500) {
        restoredAnything = true;
      }
    }
  } catch {}

  // 4. Reconcile Chat Conversations (per-document Firestore sync, anti-reset merge)
  try {
    const cloudConvs = await loadConversationsFromCloud().catch(() => []);
    if (cloudConvs.length > 0 && restoredWorkspace && typeof restoredWorkspace === 'object') {
      const c = syncCore();
      const mergedConvs = c?.mergeConversationsSafe
        ? c.mergeConversationsSafe(restoredWorkspace.conversations || [], cloudConvs)
        : cloudConvs;
      restoredWorkspace = { ...restoredWorkspace, conversations: mergedConvs, clientUpdatedMs: Math.max(Number(restoredWorkspace.clientUpdatedMs || 0), Date.now()) };
      restoredAnything = true;
    } else if (cloudConvs.length > 0 && !restoredWorkspace) {
      restoredWorkspace = { conversations: cloudConvs, clientUpdatedMs: Date.now() };
      restoredAnything = true;
    }
  } catch {}

  // 5. Reconcile Custom Voices (Firestore <-> server .data/custom-voices.json)
  try {
    const voiceRes = await loadCustomVoicesFromCloud({ apiFetch }).catch(() => null);
    if (voiceRes?.mergedCount > 0) {
      restoredAnything = true;
    }
  } catch {}

  // 6. Reconcile NERO Eternal Knowledge Vault (Creator-only, append-only)
  if (serverUser.isCreator && isCreatorCloudUser()) {
    try {
      const neroRes = await loadNeroVaultFromCloud({ apiFetch }).catch(() => null);
      if (neroRes?.restored) {
        restoredAnything = true;
      }
    } catch {}
    try {
      await loadServionSnapshot().catch(() => null);
    } catch {}
  }

  return {
    restored: restoredAnything,
    user: restoredUser,
    rules: restoredRules,
    brand: restoredBrand,
    workspace: restoredWorkspace,
  };
}

function getStatus() {
  return {
    initialized: Boolean(firebaseApp && firebaseDb),
    signedIn: Boolean(currentCloudUser),
    emailVerified: Boolean(currentCloudUser?.emailVerified),
    email: currentCloudUser?.email || '',
    displayName: currentCloudUser?.displayName || '',
    uid: currentCloudUser?.uid || '',
    connectionVerified,
    syncing: isSyncing,
    lastSyncAt,
    lastError: lastCloudError,
  };
}

function subscribe(fn) {
  if (typeof fn === 'function') statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

function renderCloudCard(containerEl, opts = {}) {
  if (!containerEl) return;
  const st = getStatus();
  const apiFetch = opts.apiFetch || fetch;
  const onRestored = opts.onRestored || (() => {});
  const onToast = opts.onToast || (() => {});
  const getCurrentUser = opts.getCurrentUser || (() => null);

  const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const syncTimeLabel = st.lastSyncAt
    ? new Date(st.lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'Automático no dispositivo (IndexedDB)';

  containerEl.innerHTML = `
    <div class="cloud-sync-card">
      <div class="cloud-sync-head">
        <div>
          <h3>☁ Backup Completo &amp; Nuvem Firebase</h3>
          <p class="panel-note">Salva automaticamente todo o app: foto de perfil (sem zoom bugado), capa, nome, configurações de todos os módulos, memória, preferências visuais e KlyraTalk contra atualizações ou longos períodos fechado.</p>
        </div>
        <span class="badge-chip ${st.signedIn ? 'tone-cyan' : ''}">${st.signedIn ? 'Nuvem Ativa' : 'Cofre Local Ativo'}</span>
      </div>

      <div class="cloud-sync-status-row">
        <div>
          <strong>${st.signedIn ? `Conectado: ${esc(st.email || st.displayName)}` : 'Modo Cofre Local (IndexedDB ativo)'}</strong>
          <small>${st.signedIn
            ? `Firestore sincronizado (Perfil + Espaço Completo + KlyraTalk) · Último envio: ${esc(syncTimeLabel)}`
            : 'Conecte sua conta Google para sincronizar TODO o app na nuvem Firebase e recuperar tudo em qualquer aparelho.'}</small>
          ${st.lastError ? `<small style="color:#fda4af;display:block;margin-top:3px;">Aviso: ${esc(st.lastError)}</small>` : ''}
        </div>
        <div class="cloud-sync-actions">
          ${st.signedIn
            ? `<button class="primary-btn btn-xs" id="cloudSyncNowBtn" type="button">☁ Salvar Tudo Agora</button>
               <button class="secondary-btn btn-xs" id="cloudRestoreNowBtn" type="button">↺ Restaurar Tudo</button>
               <button class="secondary-btn btn-xs" id="cloudSignOutBtn" type="button">Desconectar</button>`
            : `<button class="primary-btn btn-xs" id="cloudSignInGoogleBtn" type="button">🔐 Conectar Google Cloud (Firebase)</button>
               <button class="secondary-btn btn-xs" id="cloudRestoreLocalBtn" type="button">↺ Restaurar Cofre Local</button>`}
        </div>
      </div>
    </div>
  `;

  const signInBtn = containerEl.querySelector('#cloudSignInGoogleBtn');
  if (signInBtn) {
    signInBtn.onclick = async () => {
      signInBtn.disabled = true;
      try {
        await signInGoogle();
        const user = getCurrentUser();
        if (user) {
          await saveProfile(user);
          const curRules = window.NexusAppRulesEditorUi?.getCachedRules?.();
          if (user.isCreator && curRules) await saveRules(curRules);
        }
        onToast('☁ Nuvem Firebase conectada! Perfil e regras sincronizados.');
        renderCloudCard(containerEl, opts);
      } catch (err) {
        onToast(err?.message || 'Não foi possível conectar ao Firebase.');
        signInBtn.disabled = false;
        renderCloudCard(containerEl, opts);
      }
    };
  }

  const signOutBtn = containerEl.querySelector('#cloudSignOutBtn');
  if (signOutBtn) {
    signOutBtn.onclick = async () => {
      await signOutGoogle();
      onToast('Conta Google Firebase desconectada (o cofre local IndexedDB continua ativo).');
      renderCloudCard(containerEl, opts);
    };
  }

  const syncNowBtn = containerEl.querySelector('#cloudSyncNowBtn');
  if (syncNowBtn) {
    syncNowBtn.onclick = async () => {
      syncNowBtn.disabled = true;
      try {
        const user = getCurrentUser();
        const curRules = window.NexusAppRulesEditorUi?.getCachedRules?.();
        const out = await syncAllToCloud({
          serverUser: user,
          apiFetch,
          getRules: () => curRules,
        });
        if (out?.cloud) {
          onToast('☁ Tudo salvo na nuvem Firebase (Conta, Chats, KlyraTalk, Servion, NERO e Vozes)!');
        } else {
          onToast(out?.error || 'Salvo apenas neste aparelho. Conecte Google para sincronizar na nuvem.');
        }
        renderCloudCard(containerEl, opts);
      } catch (err) {
        onToast(err?.message || 'Falha ao enviar para a nuvem.');
        syncNowBtn.disabled = false;
      }
    };
  }

  const restoreBtn = containerEl.querySelector('#cloudRestoreNowBtn') || containerEl.querySelector('#cloudRestoreLocalBtn');
  if (restoreBtn) {
    restoreBtn.onclick = async () => {
      restoreBtn.disabled = true;
      try {
        const user = getCurrentUser();
        const result = await reconcileOnBoot({ serverUser: user, apiFetch, force: true });
        if (result.restored) {
          onRestored(result);
          onToast('✔ Conta, chats, KlyraTalk, NERO e vozes restaurados com sucesso!');
        } else {
          onToast('Seus dados já estão sincronizados e atualizados.');
        }
      } catch (err) {
        onToast(err?.message || 'Erro ao restaurar.');
      } finally {
        restoreBtn.disabled = false;
        renderCloudCard(containerEl, opts);
      }
    };
  }
}

async function saveSpacecraftConfig(rawCfg = {}) {
  const clean = window.NexusSpacecraftPhysicsCore?.sanitizeSpacecraftConfig
    ? window.NexusSpacecraftPhysicsCore.sanitizeSpacecraftConfig(rawCfg)
    : rawCfg;
  await idbSet('spacecraftConfig', { ...clean, savedAt: Date.now() });
  const localProf = await idbGet('profile');
  if (localProf) {
    localProf.preferences = { ...(localProf.preferences || {}), spacecraft: clean };
    await idbSet('profile', localProf);
  }
  await init();
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified) {
    try {
      const uid = firebaseAuth.currentUser.uid;
      const ref = doc(firebaseDb, 'userProfiles', uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const curPrefs = sanitizePrefsForCloud(snap.data().preferences || {});
        curPrefs.spacecraft = clean;
        await updateDoc(ref, {
          preferences: curPrefs,
          clientUpdatedMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
      }
      return { ok: true, cloud: true, config: clean };
    } catch (err) {
      console.warn('Spacecraft cloud sync skipped:', err?.message || err);
    }
  }
  return { ok: true, localOnly: true, config: clean };
}

async function loadSpacecraftConfig() {
  const localCfg = await idbGet('spacecraftConfig');
  await init();
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified) {
    try {
      const snap = await getDoc(doc(firebaseDb, 'userProfiles', firebaseAuth.currentUser.uid));
      const cloudCfg = snap.exists() ? snap.data()?.preferences?.spacecraft : null;
      if (cloudCfg && typeof cloudCfg === 'object') {
        const clean = window.NexusSpacecraftPhysicsCore?.sanitizeSpacecraftConfig
          ? window.NexusSpacecraftPhysicsCore.sanitizeSpacecraftConfig(cloudCfg)
          : cloudCfg;
        await idbSet('spacecraftConfig', { ...clean, savedAt: Date.now() });
        return clean;
      }
    } catch {}
  }
  if (localCfg && typeof localCfg === 'object') {
    return window.NexusSpacecraftPhysicsCore?.sanitizeSpacecraftConfig
      ? window.NexusSpacecraftPhysicsCore.sanitizeSpacecraftConfig(localCfg)
      : localCfg;
  }
  return window.NexusSpacecraftPhysicsCore?.DEFAULT_SPACECRAFT_CONFIG || null;
}

async function saveOperatorOrbitPrefs(prefs = {}) {
  const clean = {
    displayName: String(prefs.displayName || '').trim().slice(0, 60),
    callsign: String(prefs.callsign || 'ORBIT-OP').trim().slice(0, 24),
    role: String(prefs.role || 'Flight Operator').trim().slice(0, 32),
    units: prefs.units === 'mi' ? 'mi' : 'km',
    solarCycleAuto: prefs.solarCycleAuto !== false,
    solarSpeed: Math.max(0, Math.min(20, Number(prefs.solarSpeed ?? 1))),
    sfxEnabled: prefs.sfxEnabled !== false,
    avatarUrl: String(prefs.avatarUrl || '').slice(0, 120000),
  };
  await idbSet('orbitOperatorPrefs', clean);
  return clean;
}

async function loadOperatorOrbitPrefs() {
  return (await idbGet('orbitOperatorPrefs')) || null;
}

async function upsertOperatorScore(rawEntry = {}) {
  const clean = window.NexusSpacecraftPhysicsCore?.sanitizeLeaderboardEntry
    ? window.NexusSpacecraftPhysicsCore.sanitizeLeaderboardEntry(rawEntry)
    : rawEntry;

  const prevLocal = (await idbGet('orbitOperatorStats')) || { missionsCompleted: 0, flightTimeSec: 0, safeReentries: 0, score: 0 };
  const merged = {
    ...clean,
    missionsCompleted: Math.max(prevLocal.missionsCompleted || 0, clean.missionsCompleted || 0),
    flightTimeSec: Math.max(prevLocal.flightTimeSec || 0, clean.flightTimeSec || 0),
    safeReentries: Math.max(prevLocal.safeReentries || 0, clean.safeReentries || 0),
  };
  merged.score = window.NexusSpacecraftPhysicsCore?.computeOperatorScore
    ? window.NexusSpacecraftPhysicsCore.computeOperatorScore(merged)
    : merged.missionsCompleted * 450 + merged.safeReentries * 320 + Math.floor(merged.flightTimeSec * 1.5);
  await idbSet('orbitOperatorStats', merged);

  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser?.emailVerified) {
    return { ok: true, localOnly: true, entry: merged };
  }
  const uid = firebaseAuth.currentUser.uid;
  const docPath = `operatorLeaderboard/${uid}`;
  try {
    const avatarSafe = await compressImageDataUrlForCloud(merged.avatarUrl || '', 192, 110000);
    const payload = {
      callsign: merged.callsign || 'ORBIT-OP',
      displayName: merged.displayName || 'Operador',
      avatarUrl: avatarSafe,
      missionsCompleted: merged.missionsCompleted,
      flightTimeSec: merged.flightTimeSec,
      safeReentries: merged.safeReentries,
      score: merged.score,
    };
    const ref = doc(firebaseDb, 'operatorLeaderboard', uid);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
    return { ok: true, cloud: true, entry: { ...merged, ownerId: uid } };
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    } catch (loggedErr) {
      return { ok: true, localOnly: true, entry: merged, error: loggedErr.message };
    }
  }
}

async function fetchOperatorLeaderboard() {
  const localStats = (await idbGet('orbitOperatorStats')) || {
    callsign: 'ORBIT-LEAD',
    displayName: currentCloudUser?.displayName || 'Operador Local',
    missionsCompleted: 1,
    flightTimeSec: 185,
    safeReentries: 1,
    score: 1047,
  };
  let cloudRows = [];
  await init();
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified) {
    try {
      const q = query(
        collection(firebaseDb, 'operatorLeaderboard'),
        orderBy('score', 'desc'),
        limit(20)
      );
      const snap = await getDocs(q);
      cloudRows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.warn('Leaderboard query skipped:', err?.message || err);
    }
  }

  const currentUid = firebaseAuth?.currentUser?.uid || 'local-operator';
  const rows = [...cloudRows];
  if (!rows.some((r) => r.ownerId === currentUid || r.id === currentUid)) {
    rows.push({
      ownerId: currentUid,
      callsign: localStats.callsign || 'ORBIT-LEAD',
      displayName: localStats.displayName || 'Operador Local',
      avatarUrl: localStats.avatarUrl || '',
      missionsCompleted: localStats.missionsCompleted || 0,
      flightTimeSec: localStats.flightTimeSec || 0,
      safeReentries: localStats.safeReentries || 0,
      score: localStats.score || 0,
      isCurrent: true,
    });
  }
  rows.sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
  return rows.slice(0, 20).map((r, i) => ({
    ...r,
    rank: i + 1,
    isCurrent: (r.ownerId === currentUid || r.id === currentUid),
  }));
}

let servionSyncTimer = null;

async function saveServionSnapshot() {
  try {
    const servionState = window.NexusServionUi?.getSnapshot?.() || null;
    const bugState = window.NerviyBugAgent?.getState?.() || null;
    const rawLocalServion = (() => {
      try { return JSON.parse(localStorage.getItem('nerviy_servion_local_v1') || 'null'); } catch { return null; }
    })();
    const profileObj = servionState?.profile || rawLocalServion?.profile || {
      intelligencePoints: 0,
      generation: 0,
      percent: 0,
    };
    const agentName = String(bugState?.agentName || 'Agente de Bugs').trim().slice(0, 48) || 'Agente de Bugs';
    const reports = Array.isArray(bugState?.reports) ? bugState.reports.slice(0, 80) : [];
    const clientUpdatedMs = Date.now();
    const profileJson = JSON.stringify(profileObj).slice(0, 39500);
    const bugReportsJson = JSON.stringify(reports).slice(0, 119000);

    await idbSet('nerviyServion', {
      intelligenceAuditVersion: 2,
      intelligencePoints: Math.max(0, Number(profileObj.intelligencePoints || 0)),
      generation: Math.max(0, Number(profileObj.generation || 0)),
      percent: Math.max(0, Math.min(100, Number(profileObj.percent || 0))),
      agentName,
      profileJson,
      bugReportsJson,
      clientUpdatedMs,
    });

    await init();
    const userEmail = String(firebaseAuth?.currentUser?.email || '').toLowerCase();
    const isCreatorCloud = Boolean(
      firebaseDb
      && firebaseAuth?.currentUser?.emailVerified
      && userEmail === 'fellipealvesdossantosreidelas@gmail.com'
    );
    if (!isCreatorCloud) {
      return { ok: true, localOnly: true };
    }

    const uid = firebaseAuth.currentUser.uid;
    const ref = doc(firebaseDb, 'nerviyServion', 'state');
    const basePayload = {
      updatedByUid: uid,
      intelligenceAuditVersion: 2,
      intelligencePoints: Math.max(0, Math.min(10000000, Number(profileObj.intelligencePoints || 0))),
      generation: Math.max(0, Math.min(10000, Number(profileObj.generation || 0))),
      percent: Math.max(0, Math.min(100, Number(profileObj.percent || 0))),
      agentName,
      profileJson,
      bugReportsJson,
      clientUpdatedMs,
    };
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      await updateDoc(ref, { ...basePayload, updatedAt: serverTimestamp() });
    }
    lastSyncAt = Date.now();
    notifyListeners();
    return { ok: true, cloud: true };
  } catch (err) {
    console.warn('Servion cloud auto-sync skipped:', err?.message || err);
    return { ok: false, localOnly: true };
  }
}

async function loadServionSnapshot() {
  const localSnap = await idbGet('nerviyServion');
  await init();
  const userEmail = String(firebaseAuth?.currentUser?.email || '').toLowerCase();
  let cloudSnap = null;
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified && userEmail === 'fellipealvesdossantosreidelas@gmail.com') {
    try {
      const snap = await getDoc(doc(firebaseDb, 'nerviyServion', 'state'));
      if (snap.exists()) cloudSnap = snap.data();
    } catch {}
  }
  const sanitizeSnap = (snap) => {
    if (!snap || typeof snap !== 'object') return null;
    if ((Number(snap.intelligenceAuditVersion) || 0) < 2) {
      return {
        ...snap,
        intelligenceAuditVersion: 2,
        intelligencePoints: 0,
        generation: 0,
        percent: 0,
        profileJson: '',
      };
    }
    return snap;
  };
  const cleanCloud = sanitizeSnap(cloudSnap);
  const cleanLocal = sanitizeSnap(localSnap);
  if (cleanCloud && cleanLocal) {
    return (Number(cleanCloud.clientUpdatedMs) || 0) >= (Number(cleanLocal.clientUpdatedMs) || 0)
      ? cleanCloud
      : cleanLocal;
  }
  return cleanCloud || cleanLocal || null;
}

function scheduleServionAutoSync() {
  if (servionSyncTimer) clearTimeout(servionSyncTimer);
  servionSyncTimer = setTimeout(() => {
    saveServionSnapshot().catch(() => {});
  }, 1800);
}

if (typeof window !== 'undefined') {
  window.addEventListener('nerviy:servion-updated', scheduleServionAutoSync);
  window.addEventListener('nerviy:bug-agent-update', scheduleServionAutoSync);
}

let workspaceSyncTimer = null;
let pendingWorkspaceObj = null;
let pendingKlyraObj = null;
let dirtyWorkspace = false;
let lastWorkspaceSig = '';

function simplePayloadSig(a, b) {
  const s = `${a.length}:${a.slice(0, 180)}:${a.slice(-180)}|${b.length}:${b.slice(0, 180)}:${b.slice(-180)}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${a.length}:${b.length}:${(h >>> 0).toString(36)}`;
}

async function flushWorkspaceToCloud(opts = {}) {
  const force = Boolean(opts && opts.force);
  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser || !firebaseAuth.currentUser.emailVerified) {
    return { ok: true, localOnly: true };
  }
  const uid = firebaseAuth.currentUser.uid;
  const docPath = `appWorkspaceState/${uid}`;
  try {
    const localSettings = pendingWorkspaceObj || (await idbGet('app_settings')) || {};
    const localKlyra = pendingKlyraObj || (await idbGet('klyra_workspace')) || {};
    const c = syncCore();
    const compactSettings = { ...localSettings };
    const convsToSync = Array.isArray(compactSettings.conversations) ? compactSettings.conversations : [];
    // Conversations live in their own subcollection to prevent JSON truncation
    if (convsToSync.length > 0) {
      delete compactSettings.conversations;
    }
    const stateJson = c?.safeJsonStringifyBounded
      ? c.safeJsonStringifyBounded(compactSettings, 235000).json
      : JSON.stringify(compactSettings);
    const klyraStateJson = c?.safeJsonStringifyBounded
      ? c.safeJsonStringifyBounded(localKlyra, 118000).json
      : JSON.stringify(localKlyra);
    if (stateJson.length > 239000 || klyraStateJson.length > 119000) {
      lastCloudError = 'Espaço local muito grande; conversas continuam salvas individualmente na nuvem.';
    }
    const sig = simplePayloadSig(stateJson, klyraStateJson);
    if (!force && sig === lastWorkspaceSig && !dirtyWorkspace) {
      return { ok: true, cloud: true, skippedNoOp: true };
    }
    if (convsToSync.length > 0) {
      syncConversationsToCloud(convsToSync).catch(() => {});
    }
    const clientUpdatedMs = Math.max(Number(localSettings.clientUpdatedMs || 0), Number(localKlyra.clientUpdatedMs || 0), Date.now());
    const ref = doc(firebaseDb, 'appWorkspaceState', uid);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        stateJson,
        klyraStateJson,
        clientUpdatedMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        stateJson,
        klyraStateJson,
        clientUpdatedMs,
        updatedAt: serverTimestamp(),
      });
    }
    lastWorkspaceSig = sig;
    dirtyWorkspace = false;
    lastSyncAt = Date.now();
    lastCloudError = '';
    notifyListeners();
    return { ok: true, cloud: true, syncedAt: lastSyncAt };
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    } catch (loggedErr) {
      return { ok: true, localOnly: true, error: loggedErr.message };
    }
  }
}

function scheduleWorkspaceCloudFlush() {
  dirtyWorkspace = true;
  if (workspaceSyncTimer) clearTimeout(workspaceSyncTimer);
  workspaceSyncTimer = setTimeout(() => {
    workspaceSyncTimer = null;
    flushWorkspaceToCloud().catch(() => {});
  }, 1100);
}

if (typeof window !== 'undefined') {
  const flushNow = () => {
    if (workspaceSyncTimer || dirtyWorkspace) {
      if (workspaceSyncTimer) {
        clearTimeout(workspaceSyncTimer);
        workspaceSyncTimer = null;
      }
      flushWorkspaceToCloud({ force: true }).catch(() => {});
    }
  };
  window.addEventListener('pagehide', flushNow);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushNow();
    });
  }
}

async function saveAppSettings(settingsObj) {
  if (!settingsObj || typeof settingsObj !== 'object') return false;
  const payload = { ...settingsObj, savedAt: Date.now(), clientUpdatedMs: Number(settingsObj.clientUpdatedMs || Date.now()) };
  pendingWorkspaceObj = payload;
  const ok = await idbSet('app_settings', payload);
  scheduleWorkspaceCloudFlush();
  return ok;
}

async function loadAppSettings() {
  const localSnap = await idbGet('app_settings');
  let cloudSnap = null;
  await init();
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified) {
    try {
      const snap = await getDoc(doc(firebaseDb, 'appWorkspaceState', firebaseAuth.currentUser.uid));
      if (snap.exists()) {
        const d = snap.data();
        const parsed = d.stateJson ? JSON.parse(d.stateJson) : null;
        if (parsed && typeof parsed === 'object') {
          cloudSnap = { ...parsed, clientUpdatedMs: Number(d.clientUpdatedMs || parsed.clientUpdatedMs || 0) };
        }
      }
    } catch {}
  }
  if (cloudSnap && localSnap) {
    return (Number(cloudSnap.clientUpdatedMs || 0) >= Number(localSnap.clientUpdatedMs || localSnap.savedAt || 0))
      ? { ...localSnap, ...cloudSnap }
      : localSnap;
  }
  return cloudSnap || localSnap || null;
}

async function saveKlyraWorkspace(klyraObj = {}) {
  const existing = pendingKlyraObj || (await idbGet('klyra_workspace').catch(() => null)) || {};
  const clean = {
    ...existing,
    ...(klyraObj && typeof klyraObj === 'object' ? klyraObj : {}),
    clientUpdatedMs: Date.now(),
  };
  pendingKlyraObj = clean;
  await idbSet('klyra_workspace', clean);
  scheduleWorkspaceCloudFlush();
  return true;
}

async function loadKlyraWorkspace() {
  const localSnap = await idbGet('klyra_workspace');
  let cloudSnap = null;
  await init();
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified) {
    try {
      const snap = await getDoc(doc(firebaseDb, 'appWorkspaceState', firebaseAuth.currentUser.uid));
      if (snap.exists() && snap.data().klyraStateJson) {
        const parsed = JSON.parse(snap.data().klyraStateJson);
        if (parsed && typeof parsed === 'object') cloudSnap = parsed;
      }
    } catch {}
  }
  if (cloudSnap && localSnap) {
    return (Number(cloudSnap.clientUpdatedMs || 0) >= Number(localSnap.clientUpdatedMs || 0))
      ? { ...localSnap, ...cloudSnap }
      : localSnap;
  }
  return cloudSnap || localSnap || null;
}

const KLYRA_AGE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

function normalizeKlyraProfileRecord(raw = {}, fallback = {}) {
  const allowedThemes = ['nexus-cyan', 'violet-dusk', 'slate-dark', 'light'];
  const allowedLangs = ['pt-BR', 'en-US', 'es-ES'];
  const ageVerifiedAt = Math.max(0, Number(raw.ageVerifiedAt ?? fallback.ageVerifiedAt ?? 0) || 0);
  const ageRevalidateAfter = Math.max(
    0,
    Number(
      raw.ageRevalidateAfter
      ?? fallback.ageRevalidateAfter
      ?? (ageVerifiedAt > 0 ? ageVerifiedAt + KLYRA_AGE_TTL_MS : 0)
    ) || 0
  );
  const ageContested = Boolean(raw.ageContested ?? fallback.ageContested ?? false);
  const ttlExpired = ageVerifiedAt > 0 && ageRevalidateAfter > 0 && Date.now() > ageRevalidateAfter;
  const rawAdult = Boolean(raw.isAdultVerified ?? fallback.isAdultVerified ?? false);
  const rawTier = (raw.communityTier ?? fallback.communityTier) === 'adult_18' ? 'adult_18' : 'teen_sfw';
  const effectiveAdult = !ageContested && !ttlExpired && rawAdult && rawTier === 'adult_18';
  const preferredCategories = Array.isArray(raw.preferredCategories)
    ? raw.preferredCategories.slice(0, 12).map((c) => String(c || '').trim().slice(0, 32)).filter(Boolean)
    : (Array.isArray(fallback.preferredCategories) ? fallback.preferredCategories.slice(0, 12) : []);

  return {
    theme: allowedThemes.includes(raw.theme) ? raw.theme : (allowedThemes.includes(fallback.theme) ? fallback.theme : 'violet-dusk'),
    language: allowedLangs.includes(raw.language) ? raw.language : (allowedLangs.includes(fallback.language) ? fallback.language : 'pt-BR'),
    communityTier: effectiveAdult ? 'adult_18' : 'teen_sfw',
    isAdultVerified: effectiveAdult,
    ageVerifiedAt: ttlExpired ? 0 : ageVerifiedAt,
    ageRevalidateAfter: ttlExpired ? 0 : ageRevalidateAfter,
    ageContested,
    pureMode: Boolean(raw.pureMode ?? fallback.pureMode ?? false),
    preferredCategories,
    clientUpdatedMs: Math.max(0, Number(raw.clientUpdatedMs || raw.savedAt || Date.now()) || Date.now()),
  };
}

async function saveKlyraProfile(profile = {}) {
  const clean = normalizeKlyraProfileRecord({
    ...profile,
    clientUpdatedMs: Number(profile.clientUpdatedMs || Date.now()),
  });
  await idbSet('klyra_profile', { ...clean, savedAt: clean.clientUpdatedMs });
  try {
    localStorage.setItem('klyra_age_vault_v2', JSON.stringify(clean));
  } catch {}
  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser?.emailVerified) return { ok: true, localOnly: true, profile: clean };
  const uid = firebaseAuth.currentUser.uid;
  const docPath = `klyraProfiles/${uid}`;
  try {
    const ref = doc(firebaseDb, 'klyraProfiles', uid);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        theme: clean.theme,
        language: clean.language,
        communityTier: clean.communityTier,
        isAdultVerified: clean.isAdultVerified,
        ageVerifiedAt: clean.ageVerifiedAt,
        ageRevalidateAfter: clean.ageRevalidateAfter,
        ageContested: false,
        pureMode: clean.pureMode,
        preferredCategories: clean.preferredCategories,
        clientUpdatedMs: clean.clientUpdatedMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existingSnap.data() || {};
      const patch = {
        theme: clean.theme,
        language: clean.language,
        communityTier: existingData.ageContested ? 'teen_sfw' : clean.communityTier,
        isAdultVerified: existingData.ageContested ? false : clean.isAdultVerified,
        ageVerifiedAt: clean.ageVerifiedAt,
        ageRevalidateAfter: clean.ageRevalidateAfter,
        pureMode: clean.pureMode,
        preferredCategories: clean.preferredCategories,
        clientUpdatedMs: clean.clientUpdatedMs,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, patch);
    }
    return { ok: true, cloud: true, profile: clean };
  } catch (err) {
    try { handleFirestoreError(err, OperationType.WRITE, docPath); } catch (e) { return { ok: true, localOnly: true, profile: clean, error: e.message }; }
  }
}

async function loadKlyraProfile() {
  let localSnap = await idbGet('klyra_profile').catch(() => null);
  try {
    const rawLs = localStorage.getItem('klyra_age_vault_v2');
    if (rawLs) {
      const parsed = JSON.parse(rawLs);
      if (!localSnap || Number(parsed?.clientUpdatedMs || 0) >= Number(localSnap?.clientUpdatedMs || localSnap?.savedAt || 0)) {
        localSnap = parsed;
      }
    }
  } catch {}

  let cloudSnap = null;
  await init();
  if (firebaseDb && firebaseAuth?.currentUser?.emailVerified) {
    try {
      const ref = doc(firebaseDb, 'klyraProfiles', firebaseAuth.currentUser.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) cloudSnap = snap.data();
    } catch {}
  }

  if (cloudSnap && localSnap) {
    if (cloudSnap.ageContested) {
      return normalizeKlyraProfileRecord({ ...localSnap, ...cloudSnap, ageContested: true, isAdultVerified: false, communityTier: 'teen_sfw' });
    }
    const cloudTs = Number(cloudSnap.clientUpdatedMs || cloudSnap.ageVerifiedAt || 0);
    const localTs = Number(localSnap.clientUpdatedMs || localSnap.ageVerifiedAt || localSnap.savedAt || 0);
    if (cloudTs === localTs && Boolean(cloudSnap.isAdultVerified) !== Boolean(localSnap.isAdultVerified)) {
      // On exact timestamp conflict with mismatched tier, default strictly to safest tier (teen_sfw)
      return normalizeKlyraProfileRecord({ ...cloudSnap, isAdultVerified: false, communityTier: 'teen_sfw' });
    }
    const winner = cloudTs >= localTs ? { ...localSnap, ...cloudSnap } : { ...cloudSnap, ...localSnap };
    return normalizeKlyraProfileRecord(winner);
  }
  const single = cloudSnap || localSnap;
  return single ? normalizeKlyraProfileRecord(single) : null;
}

async function reconcileKlyraAgeProfile({ serverSettings = null, apiPost = null } = {}) {
  const best = await loadKlyraProfile();
  const s = serverSettings || {};
  const srvVerifiedAt = Math.max(0, Number(s.ageVerifiedAt || 0) || 0);
  const srvUpdated = Math.max(srvVerifiedAt, Number(s.ageUpdatedAt || 0) || 0);
  const bestTs = best ? Math.max(Number(best.clientUpdatedMs || 0), Number(best.ageVerifiedAt || 0)) : 0;

  if (best && (best.ageContested || (best.ageVerifiedAt > 0 && bestTs >= srvUpdated))) {
    const expired = best.ageRevalidateAfter > 0 && Date.now() > best.ageRevalidateAfter;
    if (!expired && !best.ageContested && apiPost && srvVerifiedAt === 0 && best.ageVerifiedAt > 0) {
      try {
        const res = await apiPost('restore_age_profile', {
          ageVerifiedAt: best.ageVerifiedAt,
          ageRevalidateAfter: best.ageRevalidateAfter,
          communityTier: best.communityTier,
          isAdultVerified: best.isAdultVerified,
          preferredCategories: best.preferredCategories,
          pureMode: best.pureMode,
          theme: best.theme,
          language: best.language,
          ageContested: best.ageContested,
        });
        if (res?.userSettings) return { source: 'reconciled_to_server', profile: best, serverSettings: res.userSettings };
      } catch {}
    }
    return { source: best.ageContested ? 'contested' : (expired ? 'ttl_expired' : 'vault_or_cloud'), profile: best, serverSettings: s };
  }

  if (srvVerifiedAt > 0) {
    const synced = normalizeKlyraProfileRecord({
      theme: s.theme || best?.theme || 'violet-dusk',
      language: s.language || best?.language || 'pt-BR',
      communityTier: s.communityTier || 'teen_sfw',
      isAdultVerified: Boolean(s.isAdultVerified),
      ageVerifiedAt: srvVerifiedAt,
      ageRevalidateAfter: s.ageRevalidateAfter || (srvVerifiedAt + KLYRA_AGE_TTL_MS),
      ageContested: Boolean(s.ageContested),
      pureMode: Boolean(s.pureMode),
      preferredCategories: s.preferredCategories || [],
      clientUpdatedMs: srvUpdated || Date.now(),
    });
    await saveKlyraProfile(synced).catch(() => {});
    return { source: 'server_newer', profile: synced, serverSettings: s };
  }

  return { source: 'unverified', profile: best, serverSettings: s };
}

async function getIdToken(forceRefresh = false) {
  if (!browserOnline()) return '';
  await init();
  if (!firebaseAuth) return '';
  try {
    if (typeof firebaseAuth.authStateReady === 'function') {
      await Promise.race([
        firebaseAuth.authStateReady(),
        new Promise((resolve) => setTimeout(resolve, 5000)),
      ]);
    }
  } catch {}
  const user = firebaseAuth.currentUser;
  if (!user) return '';
  try {
    return await user.getIdToken(Boolean(forceRefresh));
  } catch (err) {
    if (isTransientNetworkError(err)) {
      lastCloudError = formatAuthError(err);
      notifyListeners();
    }
    return '';
  }
}

async function syncConversationsToCloud(conversations = []) {
  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser?.emailVerified) {
    return { ok: true, localOnly: true };
  }
  const uid = firebaseAuth.currentUser.uid;
  const list = Array.isArray(conversations) ? conversations.slice(0, 40) : [];
  if (list.length === 0) return { ok: true, cloud: true, count: 0 };
  const c = syncCore();
  let savedCount = 0;
  for (const conv of list) {
    if (!conv || !conv.id) continue;
    const payload = c?.sanitizeConversationForCloud
      ? c.sanitizeConversationForCloud(conv, uid)
      : null;
    if (!payload) continue;
    const docPath = `userChats/${uid}/conversations/${payload.convId}`;
    try {
      const ref = doc(firebaseDb, 'userChats', uid, 'conversations', payload.convId);
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists()) {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      } else {
        const prevMs = Number(existingSnap.data()?.clientUpdatedMs || 0);
        const prevCount = Number(existingSnap.data()?.messageCount || 0);
        if (payload.clientUpdatedMs >= prevMs || payload.messageCount > prevCount) {
          await updateDoc(ref, {
            title: payload.title,
            projectId: payload.projectId,
            messageCount: payload.messageCount,
            messages: payload.messages,
            clientUpdatedMs: payload.clientUpdatedMs,
            updatedAt: serverTimestamp(),
          });
        }
      }
      savedCount += 1;
    } catch (err) {
      console.warn('Conversation cloud sync skipped:', docPath, err?.message || err);
    }
  }
  if (savedCount > 0) {
    lastSyncAt = Date.now();
    notifyListeners();
  }
  return { ok: true, cloud: true, count: savedCount };
}

async function loadConversationsFromCloud() {
  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser?.emailVerified) return [];
  const uid = firebaseAuth.currentUser.uid;
  try {
    const q = query(
      collection(firebaseDb, 'userChats', uid, 'conversations'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.convId || d.id,
        title: data.title || 'Nova conversa',
        projectId: data.projectId || '',
        messages: Array.isArray(data.messages) ? data.messages : [],
        updatedAt: Number(data.clientUpdatedMs || 0),
        clientUpdatedMs: Number(data.clientUpdatedMs || 0),
      };
    });
  } catch (err) {
    console.warn('Cloud conversations read skipped:', err?.message || err);
    return [];
  }
}

async function syncNeroVaultToCloud({ apiFetch } = {}) {
  await init();
  if (!isCreatorCloudUser()) return { ok: true, localOnly: true };
  const fetcher = apiFetch || (typeof window !== 'undefined' && window.NexusApiFetch) || fetch;
  try {
    const res = await fetcher('/api/servion?action=nero_vault_export', { cache: 'no-store' });
    if (!res.ok) return { ok: false, error: 'Não foi possível exportar o cofre do NERO.' };
    const data = await res.json().catch(() => null);
    const vault = data?.vault;
    if (!vault || typeof vault !== 'object') return { ok: false };
    const uid = firebaseAuth.currentUser.uid;
    const stateRef = doc(firebaseDb, 'neroKnowledgeVault', 'state');
    const statePayload = {
      updatedByUid: uid,
      enabled: Boolean(vault.enabled),
      eternalGuard: true,
      topicCursor: Math.max(0, Math.min(10000, Math.floor(Number(vault.topicCursor) || 0))),
      totalVerifiedCount: Math.max(0, Number(vault.totalVerifiedCount || vault.records?.length || 0)),
      totalDiscardedCount: Math.max(0, Number(vault.totalDiscardedCount || 0)),
      lastRunAt: Math.max(0, Number(vault.lastRunAt || 0)),
      lastTopic: String(vault.lastTopic || '').slice(0, 120),
      discoveredQueue: Array.isArray(vault.discoveredQueue)
        ? vault.discoveredQueue.filter((q) => typeof q === 'string').slice(0, 500)
        : [],
      clientUpdatedMs: Math.max(Date.now(), Number(vault.updatedAt || 0)),
    };
    const existingState = await getDoc(stateRef);
    if (!existingState.exists()) {
      await setDoc(stateRef, { ...statePayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      await updateDoc(stateRef, { ...statePayload, updatedAt: serverTimestamp() });
    }

    const facts = Array.isArray(vault.records) ? vault.records.slice(0, 200) : [];
    let factsSynced = 0;
    for (const f of facts) {
      if (!f || !f.id || !f.summary || !String(f.sourceUrl || '').startsWith('https://')) continue;
      const factId = safeDocId(f.id, 'nf');
      const fRef = doc(firebaseDb, 'neroKnowledgeVault', 'state', 'facts', factId);
      const factPayload = {
        updatedByUid: uid,
        id: factId,
        title: String(f.title || '').trim().slice(0, 180),
        summary: String(f.summary || '').trim().slice(0, 2000),
        topic: String(f.topic || '').trim().slice(0, 100),
        sourceUrl: String(f.sourceUrl || '').trim().slice(0, 500),
        sourceDomain: String(f.sourceDomain || '').trim().slice(0, 120),
        sourceName: String(f.sourceName || '').trim().slice(0, 80),
        verified: true,
        contentTier: f.contentTier === 'adulto_18' ? 'adulto_18' : 'geral',
        fetchedAt: Math.max(0, Number(f.fetchedAt || Date.now())),
        clientUpdatedMs: Math.max(0, Number(f.updatedAt || Date.now())),
      };
      if (!factPayload.title || factPayload.summary.length < 10) continue;
      const existingFact = await getDoc(fRef);
      if (!existingFact.exists()) {
        await setDoc(fRef, { ...factPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        factsSynced += 1;
      } else if (factPayload.summary.length > String(existingFact.data()?.summary || '').length || factPayload.clientUpdatedMs > Number(existingFact.data()?.clientUpdatedMs || 0)) {
        await updateDoc(fRef, {
          updatedByUid: uid,
          title: factPayload.title,
          summary: factPayload.summary,
          topic: factPayload.topic,
          sourceUrl: factPayload.sourceUrl,
          sourceDomain: factPayload.sourceDomain,
          sourceName: factPayload.sourceName,
          verified: true,
          contentTier: factPayload.contentTier,
          fetchedAt: factPayload.fetchedAt,
          clientUpdatedMs: factPayload.clientUpdatedMs,
          updatedAt: serverTimestamp(),
        });
        factsSynced += 1;
      }
    }
    lastSyncAt = Date.now();
    notifyListeners();
    return { ok: true, cloud: true, factsSynced };
  } catch (err) {
    console.warn('NERO cloud sync skipped:', err?.message || err);
    return { ok: false, error: err?.message || String(err) };
  }
}

async function loadNeroVaultFromCloud({ apiFetch } = {}) {
  await init();
  if (!isCreatorCloudUser()) return { ok: true, localOnly: true, restored: false };
  const fetcher = apiFetch || (typeof window !== 'undefined' && window.NexusApiFetch) || fetch;
  try {
    const stateSnap = await getDoc(doc(firebaseDb, 'neroKnowledgeVault', 'state'));
    const cloudState = stateSnap.exists() ? stateSnap.data() : null;
    const fq = query(
      collection(firebaseDb, 'neroKnowledgeVault', 'state', 'facts'),
      where('verified', '==', true),
      limit(100)
    );
    const factsSnap = await getDocs(fq);
    const facts = factsSnap.docs.map((d) => d.data());
    if (!cloudState && facts.length === 0) return { ok: true, restored: false };
    const r = await fetcher('/api/servion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'nero_vault_merge',
        state: cloudState || null,
        facts,
      }),
    });
    const out = await r.json().catch(() => ({}));
    return { ok: r.ok, restored: Boolean((out?.addedCount || 0) > 0 || (out?.updatedCount || 0) > 0), summary: out?.vaultSummary || null };
  } catch (err) {
    console.warn('NERO cloud restore skipped:', err?.message || err);
    return { ok: false, restored: false };
  }
}

async function syncCustomVoicesToCloud({ apiFetch } = {}) {
  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser?.emailVerified) return { ok: true, localOnly: true };
  const fetcher = apiFetch || (typeof window !== 'undefined' && window.NexusApiFetch) || fetch;
  try {
    const res = await fetcher('/api/voice?action=catalog', { cache: 'no-store' });
    if (!res.ok) return { ok: false };
    const data = await res.json().catch(() => null);
    const list = Array.isArray(data?.customVoices) ? data.customVoices : [];
    const uid = firebaseAuth.currentUser.uid;
    let synced = 0;
    for (const v of list.slice(0, 60)) {
      if (!v || !v.id || !v.label || !v.isMine) continue;
      const voiceId = safeDocId(v.id, 'vc');
      const vRef = doc(firebaseDb, 'customVoices', voiceId);
      const payload = {
        ownerId: uid,
        voiceId,
        label: String(v.label).trim().slice(0, 80),
        provider: v.provider === 'elevenlabs' ? 'elevenlabs' : 'gemini_voice_design',
        baseVoice: String(v.baseVoice || 'Kore').slice(0, 40),
        externalVoiceId: String(v.externalVoiceId || '').slice(0, 128),
        stylePrompt: String(v.stylePrompt || '').slice(0, 1000),
        ownerDisplayName: String(v.ownerDisplayName || firebaseAuth.currentUser.displayName || 'Criador').slice(0, 80),
        ownerHandle: String(v.ownerHandle || '').slice(0, 60),
        visibility: v.visibility === 'private' ? 'private' : 'public',
        hasUploadedSample: Boolean(v.hasUploadedSample),
        consentAccepted: Boolean(v.consentAccepted),
        rate: Math.max(0.5, Math.min(2, Number(v.settings?.rate ?? 0.95))),
        pitch: Math.max(0.5, Math.min(2, Number(v.settings?.pitch ?? 1.0))),
        stability: Math.max(0, Math.min(1, Number(v.settings?.stability ?? 0.5))),
        similarity: Math.max(0, Math.min(1, Number(v.settings?.similarity ?? 0.78))),
        clientUpdatedMs: Math.max(0, Number(v.updatedAt || v.createdAt || Date.now())),
      };
      const existing = await getDoc(vRef);
      if (!existing.exists()) {
        await setDoc(vRef, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        synced += 1;
      } else if (existing.data()?.ownerId === uid) {
        const { ownerId, voiceId: _vid, ...patch } = payload;
        await updateDoc(vRef, { ...patch, updatedAt: serverTimestamp() });
        synced += 1;
      }
    }
    return { ok: true, cloud: true, synced };
  } catch (err) {
    console.warn('Custom voices cloud sync skipped:', err?.message || err);
    return { ok: false };
  }
}

async function loadCustomVoicesFromCloud({ apiFetch } = {}) {
  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser?.emailVerified) return { ok: true, localOnly: true, mergedCount: 0 };
  const fetcher = apiFetch || (typeof window !== 'undefined' && window.NexusApiFetch) || fetch;
  try {
    const q = query(
      collection(firebaseDb, 'customVoices'),
      where('visibility', '==', 'public'),
      limit(80)
    );
    const snap = await getDocs(q);
    const voices = snap.docs.map((d) => {
      const x = d.data();
      return { ...x, id: x.voiceId || d.id };
    });
    if (voices.length === 0) return { ok: true, mergedCount: 0 };
    const r = await fetcher('/api/voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'merge_custom_voices', voices }),
    });
    const out = await r.json().catch(() => ({}));
    return { ok: r.ok, mergedCount: Number(out?.total || 0) };
  } catch (err) {
    console.warn('Custom voices cloud restore skipped:', err?.message || err);
    return { ok: false, mergedCount: 0 };
  }
}

async function syncAllToCloud({ serverUser, apiFetch, getState, getRules } = {}) {
  await init();
  if (!firebaseDb || !firebaseAuth?.currentUser?.emailVerified) {
    return { ok: true, localOnly: true, error: 'Conecte sua conta Google para salvar tudo na nuvem Firebase.' };
  }
  setSyncing(true);
  try {
    const user = serverUser || null;
    if (user) await saveProfile(user);
    const rulesObj = typeof getRules === 'function' ? getRules() : window.NexusAppRulesEditorUi?.getCachedRules?.();
    if (user?.isCreator && rulesObj) await saveRules(rulesObj);
    await flushWorkspaceToCloud({ force: true });
    const curState = typeof getState === 'function' ? getState() : window.NerviyPersistenceBridge?.getState?.();
    if (curState?.conversations?.length) {
      await syncConversationsToCloud(curState.conversations);
    }
    await syncCustomVoicesToCloud({ apiFetch });
    await saveServionSnapshot().catch(() => {});
    if (user?.isCreator && isCreatorCloudUser()) {
      await syncNeroVaultToCloud({ apiFetch });
    }
    lastSyncAt = Date.now();
    lastCloudError = '';
    return { ok: true, cloud: true, syncedAt: lastSyncAt };
  } catch (err) {
    lastCloudError = err?.message || 'Erro ao sincronizar tudo na nuvem.';
    return { ok: false, localOnly: true, error: lastCloudError };
  } finally {
    setSyncing(false);
  }
}

function renderSyncBadge(btnEl, opts = {}) {
  if (!btnEl) return;
  const st = getStatus();
  const c = syncCore();
  const view = c?.resolveSyncBadgeState
    ? c.resolveSyncBadgeState(st, { online: browserOnline() })
    : {
      mode: st.signedIn && st.emailVerified ? 'cloud' : 'local_only',
      label: st.signedIn && st.emailVerified ? 'Nuvem ativa' : 'Apenas local · Conectar Google',
      tone: st.signedIn && st.emailVerified ? 'ok' : 'warn',
      detail: st.signedIn && st.emailVerified ? 'Firestore sincronizado.' : 'Conecte Google para backup na nuvem.',
    };
  btnEl.dataset.syncMode = view.mode;
  btnEl.dataset.syncTone = view.tone;
  btnEl.title = view.detail;
  btnEl.setAttribute('aria-label', `${view.label}. ${view.detail}`);
  btnEl.textContent = view.mode === 'cloud'
    ? `☁ ${view.label}`
    : view.mode === 'syncing'
      ? `↻ ${view.label}`
      : view.mode === 'offline'
        ? `○ ${view.label}`
        : `⚠ ${view.label}`;
  btnEl.onclick = async () => {
    if (typeof opts.onClick === 'function') {
      opts.onClick(view, st);
      return;
    }
    if (view.mode === 'local_only') {
      try {
        await signInGoogle();
        if (typeof opts.onConnected === 'function') await opts.onConnected();
      } catch (err) {
        opts.onToast?.(err?.message || 'Não foi possível conectar Google.');
      }
    } else if (view.mode === 'cloud' || view.mode === 'error') {
      const out = await syncAllToCloud(opts);
      if (out?.cloud) opts.onToast?.('☁ Tudo sincronizado com a nuvem Firestore!');
      else if (out?.error) opts.onToast?.(out.error);
    }
  };
}

let neroSyncTimer = null;
let voiceSyncTimer = null;
if (typeof window !== 'undefined') {
  window.addEventListener('nerviy:nero-vault-updated', () => {
    if (neroSyncTimer) clearTimeout(neroSyncTimer);
    neroSyncTimer = setTimeout(() => { syncNeroVaultToCloud().catch(() => {}); }, 1500);
  });
  window.addEventListener('nerviy:custom-voice-updated', () => {
    if (voiceSyncTimer) clearTimeout(voiceSyncTimer);
    voiceSyncTimer = setTimeout(() => { syncCustomVoicesToCloud().catch(() => {}); }, 1200);
  });
}

function hasPendingWrites() {
  return Boolean(dirtyWorkspace || workspaceSyncTimer);
}

function getLastSyncAt() {
  return Number(lastSyncAt || 0);
}

async function getFullWorkspaceBundle() {
  const appSettings = await loadAppSettings().catch(() => null);
  const klyraWorkspace = await loadKlyraWorkspace().catch(() => null);
  const klyraProfile = await loadKlyraProfile().catch(() => null);
  return { appSettings, klyraWorkspace, klyraProfile, lastSyncAt };
}

async function restoreFullWorkspaceBundle(bundle = {}) {
  if (!bundle || typeof bundle !== 'object') return false;
  if (bundle.appWorkspace && typeof bundle.appWorkspace === 'object') {
    await saveAppSettings({ ...bundle.appWorkspace, clientUpdatedMs: Date.now() });
  }
  if (bundle.klyraWorkspace && typeof bundle.klyraWorkspace === 'object') {
    await saveKlyraWorkspace({ ...bundle.klyraWorkspace, clientUpdatedMs: Date.now() });
  }
  return flushWorkspaceToCloud({ force: true });
}

init();

const NexusCloudSync = {
  init,
  testConnection,
  signInGoogle,
  signOutGoogle,
  getIdToken,
  hasPendingWrites,
  getLastSyncAt,
  getFullWorkspaceBundle,
  restoreFullWorkspaceBundle,
  saveProfile,
  saveAppSettings,
  loadAppSettings,
  saveKlyraWorkspace,
  loadKlyraWorkspace,
  saveKlyraProfile,
  loadKlyraProfile,
  reconcileKlyraAgeProfile,
  flushWorkspaceToCloud,
  saveRules,
  saveLauncherBrand,
  saveServionSnapshot,
  loadServionSnapshot,
  syncConversationsToCloud,
  loadConversationsFromCloud,
  syncNeroVaultToCloud,
  loadNeroVaultFromCloud,
  syncCustomVoicesToCloud,
  loadCustomVoicesFromCloud,
  syncAllToCloud,
  renderSyncBadge,
  saveSpacecraftConfig,
  loadSpacecraftConfig,
  saveOperatorOrbitPrefs,
  loadOperatorOrbitPrefs,
  upsertOperatorScore,
  fetchOperatorLeaderboard,
  reconcileOnBoot,
  loadBestProfileSnapshot,
  loadBestRulesSnapshot,
  loadBestBrandSnapshot,
  getStatus,
  subscribe,
  renderCloudCard,
};

window.NexusCloudSync = NexusCloudSync;
export default NexusCloudSync;
