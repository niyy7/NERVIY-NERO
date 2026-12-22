// NEXUS-ORION Cloud Persistence (Firebase Firestore + Auth) & Local IndexedDB Vault
// Zero-build ESM module using Firebase v11.4.0 CDN

import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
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
let reconcileBootDone = false;
const statusListeners = new Set();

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

async function testConnection() {
  if (!firebaseDb || !firebaseAuth?.currentUser) return false;
  try {
    await getDocFromServer(doc(firebaseDb, 'test', 'connection'));
    connectionVerified = true;
    lastCloudError = '';
    notifyListeners();
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      lastCloudError = 'Sem conexão com o banco Firestore.';
    } else if (error instanceof Error && error.message.includes('permission-denied')) {
      connectionVerified = true;
      lastCloudError = '';
    }
    notifyListeners();
    return connectionVerified;
  }
}

async function init() {
  if (initPromise) return initPromise;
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
      firebaseDb = firebaseConfig.firestoreDatabaseId
        ? getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId)
        : getFirestore(firebaseApp);

      onAuthStateChanged(firebaseAuth, (fbUser) => {
        currentCloudUser = fbUser || null;
        if (fbUser) {
          testConnection().catch(() => {});
        } else {
          connectionVerified = false;
        }
        notifyListeners();
      });
      return true;
    } catch (err) {
      lastCloudError = err?.message || 'Firebase não inicializado.';
      notifyListeners();
      return false;
    }
  })();
  return initPromise;
}

async function signInGoogle() {
  const ready = await init();
  if (!ready || !firebaseAuth) {
    throw new Error(lastCloudError || 'Firebase Auth ainda não está disponível.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(firebaseAuth, provider);
  currentCloudUser = cred.user;
  await testConnection();
  notifyListeners();
  return cred.user;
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
      posX: Math.max(0, Math.min(100, Number(avatarObj.posX ?? 50))),
      posY: Math.max(0, Math.min(100, Number(avatarObj.posY ?? 50))),
      scale: Math.max(50, Math.min(300, Number(avatarObj.scale ?? 100))),
    },
    banner: {
      url: String(bannerObj.url || ''),
      posX: Math.max(0, Math.min(100, Number(bannerObj.posX ?? 50))),
      posY: Math.max(0, Math.min(100, Number(bannerObj.posY ?? 50))),
      scale: Math.max(50, Math.min(300, Number(bannerObj.scale ?? 100))),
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
            posX: Number(d.avatarPosX ?? 50),
            posY: Number(d.avatarPosY ?? 50),
            scale: Number(d.avatarScale ?? 100),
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
    const shouldRestoreProfile = force || (seedWiped && snapCustomized) || (snapTime > serverUpdatedAt + 2000 && snapCustomized);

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

  return {
    restored: restoredAnything,
    user: restoredUser,
    rules: restoredRules,
    brand: restoredBrand,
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
          <h3>☁ Backup Permanente &amp; Nuvem Firebase</h3>
          <p class="panel-note">Protege sua foto de perfil, capa, nome, preferências visuais, ícone do app e regras globais contra reinicializações ou atualizações do sistema.</p>
        </div>
        <span class="badge-chip ${st.signedIn ? 'tone-cyan' : ''}">${st.signedIn ? 'Nuvem Ativa' : 'Cofre Local Ativo'}</span>
      </div>

      <div class="cloud-sync-status-row">
        <div>
          <strong>${st.signedIn ? `Conectado: ${esc(st.email || st.displayName)}` : 'Modo Cofre Local (IndexedDB ativo)'}</strong>
          <small>${st.signedIn
            ? `Firestore sincronizado · Último envio: ${esc(syncTimeLabel)}`
            : 'Conecte sua conta Google para replicar seu perfil e regras na nuvem Firebase em qualquer aparelho.'}</small>
          ${st.lastError ? `<small style="color:#fda4af;display:block;margin-top:3px;">Aviso: ${esc(st.lastError)}</small>` : ''}
        </div>
        <div class="cloud-sync-actions">
          ${st.signedIn
            ? `<button class="primary-btn btn-xs" id="cloudSyncNowBtn" type="button">☁ Enviar Agora</button>
               <button class="secondary-btn btn-xs" id="cloudRestoreNowBtn" type="button">↺ Restaurar da Nuvem</button>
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
        if (user) await saveProfile(user);
        const curRules = window.NexusAppRulesEditorUi?.getCachedRules?.();
        if (user?.isCreator && curRules) await saveRules(curRules);
        onToast('☁ Perfil e Regras salvos na nuvem Firebase!');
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
          onToast('✔ Perfil e Regras restaurados com sucesso!');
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

init();

const NexusCloudSync = {
  init,
  testConnection,
  signInGoogle,
  signOutGoogle,
  saveProfile,
  saveRules,
  saveLauncherBrand,
  saveServionSnapshot,
  loadServionSnapshot,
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
