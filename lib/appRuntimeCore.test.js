const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('./appRuntimeCore');

test('isBundledAndroidOrigin recognizes bundled Android origins and ignores regular web origins', () => {
  assert.equal(Core.isBundledAndroidOrigin('https://nexus-nero.local', 'https:'), true);
  assert.equal(Core.isBundledAndroidOrigin('https://nexus-axiom.local', 'https:'), true);
  assert.equal(Core.isBundledAndroidOrigin('https://appassets.androidplatform.net', 'https:'), true);
  assert.equal(Core.isBundledAndroidOrigin('null', 'file:'), true);
  assert.equal(Core.isBundledAndroidOrigin('http://localhost:3000', 'http:'), false);
  assert.equal(Core.isBundledAndroidOrigin('https://meu-nexus.vercel.app', 'https:'), false);
  assert.equal(Core.isBundledAndroidOrigin('https://ais-pre-sample123.run.app', 'https:'), false);
});

test('host classification helpers reject ephemeral AI Studio previews and virtual/placeholder hosts', () => {
  assert.equal(Core.isEphemeralPreviewHost('ais-pre-d3xvl4bxr4k7hefco6f7m5-216866550430.us-east1.run.app'), true);
  assert.equal(Core.isEphemeralPreviewHost('ais-dev-abc123.us-east1.run.app'), true);
  assert.equal(Core.isEphemeralPreviewHost('ais-dev.run.app'), true);
  assert.equal(Core.isEphemeralPreviewHost('meu-nexus.vercel.app'), false);

  assert.equal(Core.isLocalVirtualHost('nexus-nero.local'), true);
  assert.equal(Core.isLocalVirtualHost('nexus-axiom.local'), true);
  assert.equal(Core.isLocalVirtualHost('appassets.androidplatform.net'), true);
  assert.equal(Core.isLocalVirtualHost('localhost'), false);

  assert.equal(Core.isUnreachablePlaceholderHost('nexus-nero.app'), true);
  assert.equal(Core.isUnreachablePlaceholderHost('nexus-axiom.app'), true);
  assert.equal(Core.isUnreachablePlaceholderHost('nexus-axiom.local'), true);
  assert.equal(Core.isUnreachablePlaceholderHost('ais-pre-d3xvl4bxr4k7hefco6f7m5-216866550430.us-east1.run.app'), true);
  assert.equal(Core.isUnreachablePlaceholderHost('localhost'), false);
  assert.equal(Core.isUnreachablePlaceholderHost('meu-nexus.vercel.app'), false);
});

test('normalizeServerUrl validates http/https, strips trailing slashes, and rejects preview or virtual hosts', () => {
  assert.equal(Core.DEFAULT_INDEPENDENT_SERVER_URL, '');
  assert.equal(Core.normalizeServerUrl('https://meu-nexus.vercel.app///'), 'https://meu-nexus.vercel.app');
  assert.equal(Core.normalizeServerUrl('http://192.168.1.25:3000/'), 'http://192.168.1.25:3000');

  assert.equal(Core.normalizeServerUrl('https://nexus-axiom.app'), '');
  assert.equal(Core.normalizeServerUrl('https://nexus-axiom.local'), '');
  assert.equal(Core.normalizeServerUrl('https://ais-pre-d3xvl4bxr4k7hefco6f7m5-216866550430.us-east1.run.app'), '');
  assert.equal(
    Core.normalizeServerUrl('https://nexus-axiom.app', 'https://meu-nexus.vercel.app'),
    'https://meu-nexus.vercel.app'
  );
  assert.equal(
    Core.normalizeServerUrl('javascript:alert(1)', 'https://meu-nexus.vercel.app'),
    'https://meu-nexus.vercel.app'
  );
  assert.equal(Core.normalizeServerUrl('', 'https://meu-nexus.vercel.app'), 'https://meu-nexus.vercel.app');
});

test('getDefaultServerUrlForContext uses real hosted origin, honors buildConfiguredServerUrl, and never defaults APK to preview URLs', () => {
  assert.equal(
    Core.getDefaultServerUrlForContext('http://localhost:3000', 'http:'),
    'http://localhost:3000'
  );
  assert.equal(
    Core.getDefaultServerUrlForContext('https://meu-nexus.vercel.app', 'https:'),
    'https://meu-nexus.vercel.app'
  );
  // Ephemeral AI Studio preview host is not persisted as independent production server URL
  assert.equal(
    Core.getDefaultServerUrlForContext('https://ais-pre-sample123.run.app', 'https:'),
    ''
  );
  // Bundled Android without build-time server stays empty until configured
  assert.equal(
    Core.getDefaultServerUrlForContext('https://nexus-axiom.local', 'https:'),
    ''
  );
  // Bundled Android with NEXUS_PUBLIC_SERVER_URL injected at build time uses it cleanly
  assert.equal(
    Core.getDefaultServerUrlForContext('https://nexus-axiom.local', 'https:', 'https://meu-nexus.vercel.app/'),
    'https://meu-nexus.vercel.app'
  );
  // Disallowed preview URL at build time is stripped safely
  assert.equal(
    Core.getDefaultServerUrlForContext('https://nexus-axiom.local', 'https:', 'https://ais-pre-abc.run.app'),
    ''
  );
});

test('resolveApiUrl rewrites backend paths on bundled Android origin while leaving local assets untouched', () => {
  const origin = 'https://nexus-axiom.local';
  const server = 'https://meu-nexus.vercel.app';

  assert.equal(
    Core.resolveApiUrl('/api/auth?check=1', server, origin, 'https:'),
    'https://meu-nexus.vercel.app/api/auth?check=1'
  );
  assert.equal(
    Core.resolveApiUrl('https://nexus-axiom.local/api/accounts?action=me', server, origin, 'https:'),
    'https://meu-nexus.vercel.app/api/accounts?action=me'
  );
  assert.equal(
    Core.resolveApiUrl('/downloads/nexus-axiom-beta.apk', server, origin, 'https:'),
    'https://meu-nexus.vercel.app/downloads/nexus-axiom-beta.apk'
  );

  // Without configured server on bundled origin, returns relative path cleanly (no phantom rewrite)
  assert.equal(
    Core.resolveApiUrl('/api/auth?check=1', '', origin, 'https:'),
    '/api/auth?check=1'
  );

  // Local bundled assets stay local!
  assert.equal(
    Core.resolveApiUrl('/vendor/world-atlas/land-50m.json', server, origin, 'https:'),
    '/vendor/world-atlas/land-50m.json'
  );
  assert.equal(
    Core.resolveApiUrl('/modules/earthGlobe.js', server, origin, 'https:'),
    '/modules/earthGlobe.js'
  );

  // Standard web origin stays relative when targeting same origin, and rewrites when targeting a distinct server
  assert.equal(
    Core.resolveApiUrl('/api/auth', 'http://localhost:3000', 'http://localhost:3000', 'http:'),
    '/api/auth'
  );
  assert.equal(
    Core.resolveApiUrl('/api/auth', server, 'http://localhost:3000', 'http:'),
    'https://meu-nexus.vercel.app/api/auth'
  );
});

test('resolveAndroidBackAction prioritizes overlays, modals, immersive globe, sidebar, then history', () => {
  assert.equal(Core.resolveAndroidBackAction({ hasCustomFullscreen: true, openModalId: 'installAppModal' }), 'close_custom_view');
  assert.equal(Core.resolveAndroidBackAction({ criticalModalOpen: true, openModalId: 'installAppModal' }), 'close_critical_modal');
  assert.equal(Core.resolveAndroidBackAction({ openModalId: 'installAppModal', sidebarOpen: true }), 'close_modal');
  assert.equal(Core.resolveAndroidBackAction({ openPopoverId: 'topbarAccountMenu', sidebarOpen: true }), 'close_popover');
  assert.equal(Core.resolveAndroidBackAction({ globeImmersive: true, activeView: 'central' }), 'exit_globe_immersive');
  assert.equal(Core.resolveAndroidBackAction({ sidebarOpen: true, activeView: 'profile' }), 'close_sidebar');
  assert.equal(Core.resolveAndroidBackAction({ moreDrawerOpen: true, activeView: 'central' }), 'close_more_drawer');
  assert.equal(Core.resolveAndroidBackAction({ activeView: 'profile', viewHistory: ['central'] }), 'navigate_back');
  assert.equal(Core.resolveAndroidBackAction({ activeView: 'central', viewHistory: [] }), 'confirm_exit');
});

test('LAYER_TOKENS maintains strictly monotonic stacking order', () => {
  const order = ['base', 'sticky', 'sidebarScrim', 'sidebar', 'dropdown', 'tooltip', 'drawer', 'modal', 'critical', 'toast'];
  for (let i = 1; i < order.length; i++) {
    assert.ok(
      Core.LAYER_TOKENS[order[i]] > Core.LAYER_TOKENS[order[i - 1]],
      `${order[i]} (${Core.LAYER_TOKENS[order[i]]}) must exceed ${order[i - 1]} (${Core.LAYER_TOKENS[order[i - 1]]})`
    );
  }
});

test('deriveConnectionBannerState handles standalone native server, unconfigured, offline, degraded and healthy states cleanly', () => {
  const nativeLocal = Core.deriveConnectionBannerState({
    navigatorOnline: true,
    bundledAndroid: true,
    nativeLocalServerActive: true,
    serverUrl: '',
  });
  assert.equal(nativeLocal.visible, false);
  assert.equal(nativeLocal.severity, 'online');

  const offline = Core.deriveConnectionBannerState({ navigatorOnline: false, bundledAndroid: true });
  assert.equal(offline.visible, true);
  assert.equal(offline.severity, 'offline');

  const unconfigured = Core.deriveConnectionBannerState({
    navigatorOnline: true,
    bundledAndroid: true,
    serverUrl: '',
  });
  assert.equal(unconfigured.visible, false);
  assert.equal(unconfigured.severity, 'online');
  assert.match(unconfigured.title, /Wi-Fi.*28 GB/i);
  assert.equal(unconfigured.serverUrl, 'http://127.0.0.1:3000');

  const degraded = Core.deriveConnectionBannerState({
    navigatorOnline: true,
    checkedOnce: true,
    healthOk: false,
    bundledAndroid: true,
    serverUrl: 'https://meu-nexus.vercel.app',
  });
  assert.equal(degraded.visible, true);
  assert.equal(degraded.severity, 'degraded');
  assert.match(degraded.detail, /meu-nexus\.vercel\.app/);

  const healthy = Core.deriveConnectionBannerState({
    navigatorOnline: true,
    checkedOnce: true,
    healthOk: true,
    bundledAndroid: true,
    serverUrl: 'https://meu-nexus.vercel.app',
  });
  assert.equal(healthy.visible, false);
});

test('isInstalledAppMode separates Preview from installed PWA, Android APK, and local Wi-Fi host', () => {
  assert.equal(Core.isInstalledAppMode({ inIframe: true, isStandalone: true }), false);
  assert.equal(Core.isInstalledAppMode({
    inIframe: false,
    isStandalone: false,
    locationOrigin: 'https://ais-pre-d3xvl4bxr4k7hefco6f7m5-216866550430.us-east1.run.app',
  }), false);
  assert.equal(Core.isInstalledAppMode({
    inIframe: false,
    isStandalone: true,
    locationOrigin: 'https://ais-dev-abc.run.app',
  }), false);

  assert.equal(Core.isInstalledAppMode({ isBundledAndroid: true }), true);
  assert.equal(Core.isInstalledAppMode({ isNativeAndroid: true }), true);
  assert.equal(Core.isInstalledAppMode({
    inIframe: false,
    isStandalone: true,
    locationOrigin: 'https://meu-nexus.vercel.app',
  }), true);
  assert.equal(Core.isInstalledAppMode({
    inIframe: false,
    isStandalone: false,
    locationOrigin: 'http://192.168.1.20:3000',
  }), true);
});

test('normalizeMediafireUrl validates real https public URLs and rejects unsafe or preview URLs', () => {
  assert.equal(
    Core.normalizeMediafireUrl('https://www.mediafire.com/file/abc123/nexus-axiom.apk/file'),
    'https://www.mediafire.com/file/abc123/nexus-axiom.apk/file'
  );
  assert.equal(
    Core.normalizeMediafireUrl('https://github.com/niyy7/nerviy-nero-releases/releases/latest/download/nerviy-nero-latest.apk'),
    'https://github.com/niyy7/nerviy-nero-releases/releases/latest/download/nerviy-nero-latest.apk'
  );
  assert.equal(Core.normalizeMediafireUrl('javascript:alert(1)'), '');
  assert.equal(Core.normalizeMediafireUrl('http://www.mediafire.com/file/abc123/nexus-axiom.apk/file'), '');
  assert.equal(Core.normalizeMediafireUrl('https://ais-pre-abc.run.app/test'), '');
  assert.equal(Core.normalizeMediafireUrl('https://ais-dev-abc.us-east1.run.app/test'), '');
  assert.equal(Core.normalizeMediafireUrl('https://random-app.run.app/app.apk'), '');
  assert.equal(Core.normalizeMediafireUrl('https://localhost:3000/app.apk'), '');
  assert.equal(Core.normalizeMediafireUrl('https://192.168.1.5:3000/app.apk'), '');
});

test('getOfficialShareUrl returns https://nexus-nero.com/niy on previews/local virtual hosts and preserves valid custom domains', () => {
  assert.equal(Core.OFFICIAL_WEB_URL, 'https://nexus-nero.com/niy');
  assert.equal(Core.isUnreachablePlaceholderHost('nexus-nero.com'), false);
  assert.equal(Core.normalizeServerUrl('https://nexus-nero.com/'), 'https://nexus-nero.com');

  assert.equal(
    Core.getOfficialShareUrl('', 'https://ais-pre-d3xvl4bxr4k7hefco6f7m5-216866550430.us-east1.run.app', 'https://ais-pre-d3xvl4bxr4k7hefco6f7m5-216866550430.us-east1.run.app/niyy'),
    'https://nexus-nero.com/niy'
  );
  assert.equal(
    Core.getOfficialShareUrl('', 'https://nexus-nero.local', 'https://nexus-nero.local/'),
    'https://nexus-nero.com/niy'
  );
  assert.equal(
    Core.getOfficialShareUrl('', 'http://localhost:3000', 'http://localhost:3000/niy'),
    'https://nexus-nero.com/niy'
  );
  assert.equal(
    Core.getOfficialShareUrl('https://nexus-nero.com', 'https://nexus-nero.com', 'https://nexus-nero.com/niy'),
    'https://nexus-nero.com/niy'
  );
});
