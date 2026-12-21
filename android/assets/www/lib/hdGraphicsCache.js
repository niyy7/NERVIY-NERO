(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.NexusHdGraphicsCache = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const DB_NAME = 'nexus_hd_cache_v1';
  const STORE_NAME = 'textures';
  const DB_VERSION = 1;
  const MAX_CACHE_BYTES = 28 * 1024 * 1024 * 1024; // 28 GB max file/asset cap
  const ANDROID_CHUNK_SIZE = 240 * 1024; // Keep under Android Binder 1MB limit

  let dbPromise = null;
  let warmListeners = new Set();
  let lastWarmStatus = { active: false, progress: 1, label: 'Pronto', bytesUsed: 0, budgetBytes: MAX_CACHE_BYTES };

  function notifyWarm(patch = {}) {
    lastWarmStatus = { ...lastWarmStatus, ...patch };
    warmListeners.forEach((cb) => {
      try { cb(lastWarmStatus); } catch {}
    });
  }

  function onStatusChange(cb) {
    if (typeof cb === 'function') warmListeners.add(cb);
    return () => warmListeners.delete(cb);
  }

  function getWarmStatus() {
    return { ...lastWarmStatus };
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b >= 1024 ** 3) return `${(b / (1024 ** 3)).toFixed(2)} GB`;
    if (b >= 1024 ** 2) return `${(b / (1024 ** 2)).toFixed(1)} MB`;
    if (b >= 1024) return `${(b / 1024).toFixed(0)} KB`;
    return `${b} B`;
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function idbGet(key) {
    return openDb().then((db) => new Promise((resolve) => {
      if (!db) return resolve(null);
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(String(key));
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    }));
  }

  function idbPut(record) {
    return openDb().then((db) => new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const req = tx.objectStore(STORE_NAME).put(record);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    }));
  }

  function idbGetAllMeta() {
    return openDb().then((db) => new Promise((resolve) => {
      if (!db) return resolve([]);
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    }));
  }

  function idbClear() {
    return openDb().then((db) => new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const req = tx.objectStore(STORE_NAME).clear();
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    }));
  }

  function yieldIdle(timeoutMs = 120) {
    return new Promise((resolve) => {
      if (typeof root.requestIdleCallback === 'function') {
        root.requestIdleCallback(() => resolve(), { timeout: timeoutMs });
      } else {
        setTimeout(resolve, 4);
      }
    });
  }

  async function runIdleSlices(tasks = [], { frameBudgetMs = 6, onProgress, cancelled } = {}) {
    const list = Array.isArray(tasks) ? tasks : [];
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let i = 0; i < list.length; i++) {
      if (typeof cancelled === 'function' && cancelled()) return false;
      const fn = list[i];
      if (typeof fn === 'function') {
        await fn(i, list.length);
      }
      if (typeof onProgress === 'function') {
        try { onProgress((i + 1) / Math.max(1, list.length), i + 1, list.length); } catch {}
      }
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= frameBudgetMs) {
        await yieldIdle(120);
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }
    return true;
  }

  function canvasToBlobAsync(canvas, mime = 'image/webp', quality = 0.94) {
    return new Promise((resolve) => {
      if (!canvas) return resolve(null);
      if (typeof canvas.toBlob === 'function') {
        try {
          canvas.toBlob((blob) => {
            if (blob && blob.size > 0) return resolve(blob);
            canvas.toBlob((pngBlob) => resolve(pngBlob || null), 'image/png');
          }, mime, quality);
          return;
        } catch {}
      }
      resolve(null);
    });
  }

  async function mirrorBlobToAndroid(safeKey, blob) {
    try {
      const bridge = root.NexusAndroid;
      if (!bridge || typeof bridge.saveHdCacheChunk !== 'function' || !blob) return false;
      const b64 = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || '');
          const comma = raw.indexOf(',');
          resolve(comma >= 0 ? raw.slice(comma + 1) : raw);
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      });
      if (!b64) return false;
      const totalChunks = Math.ceil(b64.length / ANDROID_CHUNK_SIZE);
      for (let i = 0; i < totalChunks; i++) {
        const chunk = b64.slice(i * ANDROID_CHUNK_SIZE, (i + 1) * ANDROID_CHUNK_SIZE);
        const ok = bridge.saveHdCacheChunk(safeKey, i, i === 0, chunk);
        if (!ok) return false;
        if (i % 4 === 3) await yieldIdle(90);
      }
      return true;
    } catch {
      return false;
    }
  }

  async function saveTexturePack(key, entries = {}, meta = {}) {
    const cleanKey = String(key || '').replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!cleanKey) return false;

    const stats = await getStats();
    if (stats.bytesUsed >= MAX_CACHE_BYTES * 0.98) {
      return false;
    }

    const blobs = {};
    let totalBytes = 0;
    for (const [slot, source] of Object.entries(entries || {})) {
      if (!source) continue;
      let blob = source instanceof Blob ? source : null;
      if (!blob && typeof source.toBlob === 'function') {
        blob = await canvasToBlobAsync(source, slot === 'bump' ? 'image/png' : 'image/webp', 0.94);
      }
      if (blob) {
        blobs[slot] = blob;
        totalBytes += blob.size || 0;
        if (totalBytes <= 48 * 1024 * 1024) {
          await mirrorBlobToAndroid(`${cleanKey}__${slot}`, blob);
        }
      }
      await yieldIdle(80);
    }

    if (!Object.keys(blobs).length) return false;
    const saved = await idbPut({
      key: cleanKey,
      blobs,
      totalBytes,
      meta,
      updatedAt: Date.now(),
    });
    const nextStats = await getStats();
    notifyWarm({ bytesUsed: nextStats.bytesUsed });
    return saved;
  }

  async function blobToDrawable(blob) {
    if (!blob) return null;
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(blob);
      } catch {}
    }
    if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
      return new Promise((resolve) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          resolve(img);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(null);
        };
        img.src = url;
      });
    }
    return null;
  }

  async function loadTexturePack(key) {
    const cleanKey = String(key || '').replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!cleanKey) return null;
    const rec = await idbGet(cleanKey);
    if (!rec || !rec.blobs) return null;

    const out = {};
    for (const [slot, blob] of Object.entries(rec.blobs)) {
      const drawable = await blobToDrawable(blob);
      if (!drawable) return null;
      out[slot] = drawable;
      await yieldIdle(60);
    }
    return { textures: out, meta: rec.meta || {}, totalBytes: rec.totalBytes || 0 };
  }

  async function getStats() {
    let idbBytes = 0;
    let itemsCount = 0;
    try {
      const all = await idbGetAllMeta();
      itemsCount = all.length;
      for (const item of all) {
        idbBytes += Number(item?.totalBytes || 0);
      }
    } catch {}

    let estimateBytes = 0;
    let estimateQuota = MAX_CACHE_BYTES;
    try {
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        estimateBytes = Number(est?.usage || 0);
        if (Number(est?.quota) > 0) {
          estimateQuota = Math.min(MAX_CACHE_BYTES, Number(est.quota));
        }
      }
    } catch {}

    let androidCache3dBytes = 0;
    let androidFiles = 0;
    let totalAppUsedBytes = 0;
    try {
      if (root.NexusAndroid?.getHdCacheInfoJson) {
        const info = JSON.parse(root.NexusAndroid.getHdCacheInfoJson() || '{}');
        androidCache3dBytes = Number(info.totalBytes || 0);
        androidFiles = Number(info.files || 0);
      }
      if (root.NexusAndroid?.getStorageQuotaJson) {
        const q = JSON.parse(root.NexusAndroid.getStorageQuotaJson() || '{}');
        totalAppUsedBytes = Number(q.usedBytes || 0);
      }
    } catch {}

    const bytesUsed = Math.max(idbBytes, androidCache3dBytes, Math.min(estimateBytes, idbBytes + androidCache3dBytes));
    const effectiveTotal = Math.max(bytesUsed, totalAppUsedBytes);
    const budgetBytes = MAX_CACHE_BYTES;
    const usagePercent = Math.min(100, Number(((effectiveTotal * 100) / budgetBytes).toFixed(2)));

    return {
      ok: true,
      itemsCount,
      androidFiles,
      idbBytes,
      androidCache3dBytes,
      bytesUsed: effectiveTotal,
      bytesFormatted: formatBytes(effectiveTotal),
      budgetBytes,
      budgetGb: 28,
      estimateQuotaBytes: estimateQuota,
      usagePercent,
      backend: root.NexusAndroid?.isAndroidNative?.() ? 'Android Cache3D + IndexedDB' : 'IndexedDB HD Vault',
    };
  }

  async function clearCache() {
    await idbClear();
    try {
      root.NexusAndroid?.clearLocalDeviceCache?.('3d');
    } catch {}
    const stats = await getStats();
    notifyWarm({ active: false, progress: 0, label: 'Cache 3D limpo', bytesUsed: stats.bytesUsed });
    return stats;
  }

  return {
    MAX_CACHE_BYTES,
    formatBytes,
    runIdleSlices,
    saveTexturePack,
    loadTexturePack,
    getStats,
    clearCache,
    onStatusChange,
    getWarmStatus,
    notifyWarm,
  };
}));
