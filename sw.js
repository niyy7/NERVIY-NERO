const CACHE_NAME = 'nerviy-nero-shell-v36';
const APP_SHELL = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/nexus-runtime-config.js',
  '/lib/appRuntimeCore.js',
  '/lib/orionCore.js',
  '/lib/stateObserver.js',
  '/lib/nexusTelemetry.js',
  '/lib/voiceCore.js',
  '/lib/graphicsCore.js',
  '/lib/blenderStudioCore.js',
  '/lib/deviceBridgeCore.js',
  '/lib/sseParserCore.js',
  '/lib/chatRequestCore.js',
  '/lib/rustudioBridgeCore.js',
  '/lib/hdGraphicsCache.js',
  '/lib/spacecraftPhysicsCore.js',
  '/lib/orbitTrackCore.js',
  '/lib/satelliteCatalogCore.js',
  '/lib/lunarSasukeCore.js',
  '/lib/gokuSurfaceCore.js',
  '/modules/earthGlobe.js',
  '/modules/minePc.js',
  '/modules/accountsUi.js',
  '/modules/skills.js',
  '/modules/systemManager.js',
  '/modules/mapsView.js',
  '/modules/solarSystem.js',
  '/modules/mahoraga.js',
  '/modules/nexusExtras.js',
  '/modules/arvionPanel.js',
  '/modules/musicHub.js',
  '/modules/flockUi.js',
  '/modules/klyraTalk.js',
  '/modules/blenderStudio.js',
  '/modules/blenderChatPreview.js',
  '/modules/bugAgentQa.js',
  '/modules/aiStudioAdmin.js',
  '/modules/appRulesEditorUi.js',
  '/modules/featureSchedulerUi.js',
  '/modules/gokuSurfaceMode.js',
  '/modules/hyperspaceWarp.js',
  '/modules/infinallStudio.js',
  '/modules/lunarSasukeMode.js',
  '/modules/mediaCropper.js',
  '/modules/nexusChatCards.js',
  '/modules/nexusEvolutionUi.js',
  '/modules/nexusServionUi.js',
  '/modules/orbitTrackHud.js',
  '/modules/spaceAudio.js',
  '/modules/spacecraftMode.js',
  '/lib/blenderPreviewCore.js',
  '/modules/firebaseSync.js',
  '/vendor/three/three.module.js',
  '/vendor/topojson-client/topojson-client.min.js',
  '/vendor/world-atlas/land-50m.json',
  '/vendor/world-atlas/countries-110m.json',
  '/manifest.webmanifest',
  '/assets/icon.svg',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => {
        // First install activates immediately; updates wait until the user taps the in-app update button.
        if (!self.registration.active) return self.skipWaiting();
        return undefined;
      })
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'NERVIY_SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Keep the active app shell version consistent until the user accepts a waiting service-worker update.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET'
    || url.origin !== self.location.origin
    || url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/auth/')
    || url.pathname.startsWith('/downloads/')
    || url.pathname.endsWith('.apk')
  ) {
    return;
  }
  const isAppShellAsset = APP_SHELL.includes(url.pathname);
  event.respondWith((async () => {
    const activeVersionCache = await caches.open(CACHE_NAME);
    if (isAppShellAsset) {
      const activeVersionResponse = await activeVersionCache.match(event.request);
      if (activeVersionResponse) return activeVersionResponse;
    }
    try {
      const response = await fetch(event.request);
      if (response && response.ok && isAppShellAsset) {
        activeVersionCache.put(event.request, response.clone()).catch(() => {});
      }
      return response;
    } catch {
      const cached = await activeVersionCache.match(event.request);
      if (cached) return cached;
      if (event.request.mode === 'navigate') return activeVersionCache.match('/index.html');
      return new Response('Offline', { status: 503, statusText: 'Offline' });
    }
  })());
});
