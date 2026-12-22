const CACHE_NAME = 'nexus-orion-shell-v30';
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

// Network-first for app shell so browsers always receive latest UI updates immediately, with offline cache fallback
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
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && APP_SHELL.includes(url.pathname)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => {
        if (cached) return cached;
        if (event.request.mode === 'navigate') return caches.match('/index.html');
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }))
  );
});
