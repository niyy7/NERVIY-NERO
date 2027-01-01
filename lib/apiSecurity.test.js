const test = require('node:test');
const assert = require('node:assert/strict');
const ApiSecurity = require('./apiSecurity');
const authHandler = require('../api/auth');
const scienceHandler = require('../api/science');

function createMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: '',
    setHeader(name, value) {
      headers[String(name).toLowerCase()] = value;
    },
    getHeader(name) {
      return headers[String(name).toLowerCase()];
    },
    end(chunk = '') {
      this.body += String(chunk || '');
    },
  };
}

test('applyApiSecurityHeaders sets hardened headers and strict CORS preflight without wildcards', () => {
  const prevVercelUrl = process.env.VERCEL_URL;
  process.env.VERCEL_URL = 'nexus-prod.vercel.app';

  try {
    // Allowed bundled Android WebView origin
    const reqAllowed = {
      method: 'OPTIONS',
      headers: {
        origin: 'https://nexus-axiom.local',
        host: 'nexus-prod.vercel.app',
      },
    };
    const resAllowed = createMockRes();
    assert.equal(ApiSecurity.applyApiSecurityHeaders(reqAllowed, resAllowed), true);
    assert.equal(resAllowed.statusCode, 204);
    assert.equal(resAllowed.headers['x-content-type-options'], 'nosniff');
    assert.equal(resAllowed.headers['access-control-allow-origin'], 'https://nexus-axiom.local');
    assert.equal(resAllowed.headers['access-control-allow-credentials'], 'true');
    assert.notEqual(resAllowed.headers['access-control-allow-origin'], '*');

    // Allowed Vercel deployment origin
    const reqVercel = {
      method: 'GET',
      headers: {
        origin: 'https://nexus-prod.vercel.app',
        host: 'nexus-prod.vercel.app',
      },
    };
    const resVercel = createMockRes();
    assert.equal(ApiSecurity.applyApiSecurityHeaders(reqVercel, resVercel), false);
    assert.equal(resVercel.headers['access-control-allow-origin'], 'https://nexus-prod.vercel.app');

    // Untrusted third-party origin blocked on preflight
    const reqEvil = {
      method: 'OPTIONS',
      headers: {
        origin: 'https://evil.example.com',
        host: 'nexus-prod.vercel.app',
      },
    };
    const resEvil = createMockRes();
    assert.equal(ApiSecurity.applyApiSecurityHeaders(reqEvil, resEvil), true);
    assert.equal(resEvil.statusCode, 403);
    assert.equal(resEvil.headers['access-control-allow-origin'], undefined);
  } finally {
    if (prevVercelUrl === undefined) delete process.env.VERCEL_URL;
    else process.env.VERCEL_URL = prevVercelUrl;
  }
});

test('isEphemeralPreviewOrigin and checkSameOrigin isolate AI Studio preview domains cleanly', () => {
  assert.equal(
    ApiSecurity.isEphemeralPreviewOrigin('https://ais-pre-d3xvl4bxr4k7hefco6f7m5-216866550430.us-east1.run.app'),
    true
  );
  assert.equal(ApiSecurity.isEphemeralPreviewOrigin('https://nexus-prod.vercel.app'), false);

  // Preview origin attacking a Vercel host must be denied
  assert.equal(
    ApiSecurity.checkSameOrigin({
      headers: {
        origin: 'https://ais-pre-abc123.us-east1.run.app',
        host: 'nexus-prod.vercel.app',
      },
    }),
    false
  );

  // Matching host passes
  assert.equal(
    ApiSecurity.checkSameOrigin({
      headers: {
        origin: 'https://nexus-prod.vercel.app',
        host: 'nexus-prod.vercel.app',
      },
    }),
    true
  );

  // Official nexus-nero.com domain is always authorized for CORS and same-origin API calls
  assert.equal(
    ApiSecurity.isAllowedCorsOrigin('https://nexus-nero.com', {
      headers: { host: 'nexus-prod.vercel.app' },
    }),
    true
  );
  assert.equal(
    ApiSecurity.checkSameOrigin({
      headers: {
        origin: 'https://nexus-nero.com',
        host: 'nexus-prod.vercel.app',
      },
    }),
    true
  );
  assert.equal(
    ApiSecurity.checkSameOrigin({
      headers: {
        origin: 'http://nexus-nero.com',
        host: 'nexus-nero.com',
      },
    }),
    true
  );

  // sanitizePublicServerUrl must block ais-dev, ais-pre, run.app, localhost, private LAN, and http URLs
  assert.equal(ApiSecurity.sanitizePublicServerUrl('https://ais-dev-example-123.us-east1.run.app'), '');
  assert.equal(ApiSecurity.sanitizePublicServerUrl('https://ais-pre-example-123.us-east1.run.app'), '');
  assert.equal(ApiSecurity.sanitizePublicServerUrl('https://my-preview.run.app'), '');
  assert.equal(ApiSecurity.sanitizePublicServerUrl('http://nexus-nero.com'), '');
  assert.equal(ApiSecurity.sanitizePublicServerUrl('https://localhost:3000'), '');
  assert.equal(ApiSecurity.sanitizePublicServerUrl('https://192.168.1.10:3000'), '');
  assert.equal(ApiSecurity.sanitizePublicServerUrl('https://nexus-nero.local'), '');
  assert.equal(ApiSecurity.sanitizePublicServerUrl('https://nexus-nero.com/niy'), 'https://nexus-nero.com');
  assert.equal(ApiSecurity.sanitizePublicServerUrl('https://nerviy-prod.vercel.app/'), 'https://nerviy-prod.vercel.app');
});

test('Creator master password and 2FA PINs prioritize env vars over development defaults when configured', () => {
  const prevPwd = process.env.NEXUS_CREATOR_PASSWORD;
  const prevP1 = process.env.NEXUS_CREATOR_PIN1;
  const prevP2 = process.env.NEXUS_CREATOR_PIN2;

  try {
    process.env.NEXUS_CREATOR_PASSWORD = 'custom-strong-vercel-pass';
    process.env.NEXUS_CREATOR_PIN1 = '9911';
    process.env.NEXUS_CREATOR_PIN2 = '8822';

    assert.equal(authHandler.verifyCreatorMasterPassword('custom-strong-vercel-pass'), true);
    assert.equal(authHandler.verifyCreatorMasterPassword('nexus2026'), false);

    assert.equal(authHandler.verifyCreator2faPins('9911', '8822'), true);
    assert.equal(authHandler.verifyCreator2faPins('2108', '1303'), false);
  } finally {
    if (prevPwd === undefined) delete process.env.NEXUS_CREATOR_PASSWORD;
    else process.env.NEXUS_CREATOR_PASSWORD = prevPwd;
    if (prevP1 === undefined) delete process.env.NEXUS_CREATOR_PIN1;
    else process.env.NEXUS_CREATOR_PIN1 = prevP1;
    if (prevP2 === undefined) delete process.env.NEXUS_CREATOR_PIN2;
    else process.env.NEXUS_CREATOR_PIN2 = prevP2;
  }
});

test('science handler handles Vercel ?route= rewrites and enforces Closed Beta authentication', async () => {
  // /api/science?route=ping works as ultra-lightweight RTT probe (no disk/APK overhead)
  const pingReq = {
    method: 'GET',
    url: '/api/science?route=ping',
    headers: { host: 'nexus-prod.vercel.app' },
  };
  const pingRes = createMockRes();
  await scienceHandler(pingReq, pingRes);
  assert.equal(pingRes.statusCode, 200);
  const pingData = JSON.parse(pingRes.body);
  assert.equal(pingData.ok, true);
  assert.equal(pingData.apkStatus, undefined);
  assert.equal(typeof pingData.serverRegion, 'string');
  assert.equal(typeof pingData.isSaoPaulo, 'boolean');

  // /api/science?route=ping&full=1 returns full diagnostics including apkStatus
  const fullPingReq = {
    method: 'GET',
    url: '/api/science?route=ping&full=1',
    headers: { host: 'nexus-prod.vercel.app' },
  };
  const fullPingRes = createMockRes();
  await scienceHandler(fullPingReq, fullPingRes);
  assert.equal(fullPingRes.statusCode, 200);
  const fullPingData = JSON.parse(fullPingRes.body);
  assert.equal(fullPingData.ok, true);
  assert.equal(typeof fullPingData.apkStatus, 'object');
  assert.equal(typeof fullPingData.apkStatus.exists, 'boolean');
  assert.equal(typeof fullPingData.apkStatus.hasBundledWebUi, 'boolean');

  // /api/science?route=weather rejects unauthenticated users in Closed Beta
  const prevBeta = process.env.NEXUS_CLOSED_BETA;
  process.env.NEXUS_CLOSED_BETA = '1';
  try {
    const weatherReq = {
      method: 'GET',
      url: '/api/science?route=weather&city=Sao+Paulo',
      headers: { host: 'nexus-prod.vercel.app' },
    };
    const weatherRes = createMockRes();
    await scienceHandler(weatherReq, weatherRes);
    assert.equal(weatherRes.statusCode, 401);
  } finally {
    if (prevBeta === undefined) delete process.env.NEXUS_CLOSED_BETA;
    else process.env.NEXUS_CLOSED_BETA = prevBeta;
  }
});

test('LAN 172.16.0.0/12 CORS and x-nexus-lan-pair header are allowed only off Vercel and /api/chat never leaks keys', async () => {
  const prevVercel = process.env.VERCEL;
  const prevMaps = process.env.VITE_GOOGLE_MAPS_API_KEY;
  delete process.env.VERCEL;
  process.env.VITE_GOOGLE_MAPS_API_KEY = 'TEST_FAKE_MAPS_KEY_DO_NOT_EXPOSE';

  try {
    const lanReq = {
      method: 'OPTIONS',
      headers: {
        origin: 'http://172.20.10.4:3000',
        host: '192.168.1.10:3000',
      },
    };
    const lanRes = createMockRes();
    assert.equal(ApiSecurity.applyApiSecurityHeaders(lanReq, lanRes), true);
    assert.equal(lanRes.statusCode, 204);
    assert.equal(lanRes.headers['access-control-allow-origin'], 'http://172.20.10.4:3000');
    assert.match(lanRes.headers['access-control-allow-headers'], /x-nexus-lan-pair/i);

    const chatHandler = require('../api/chat');
    const chatReq = { method: 'GET', url: '/api/chat', headers: { host: 'localhost:3000' } };
    const chatRes = createMockRes();
    await chatHandler(chatReq, chatRes);
    assert.equal(chatRes.statusCode, 200);
    const chatData = JSON.parse(chatRes.body);
    assert.equal(chatData.mapsConfigured, true);
    assert.equal(chatRes.body.includes('TEST_FAKE_MAPS_KEY_DO_NOT_EXPOSE'), false);
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevMaps === undefined) delete process.env.VITE_GOOGLE_MAPS_API_KEY;
    else process.env.VITE_GOOGLE_MAPS_API_KEY = prevMaps;
  }
});

test('GET /api/auth closedBeta aligns with API endpoint Closed Beta guards by default and when set to 0', async () => {
  const authHandler = require('../api/auth');
  const prevBeta = process.env.NEXUS_CLOSED_BETA;
  delete process.env.NEXUS_CLOSED_BETA;
  try {
    const defRes = createMockRes();
    await authHandler({ method: 'GET', url: '/api/auth', headers: { host: 'localhost:3000' } }, defRes);
    assert.equal(defRes.statusCode, 200);
    assert.equal(JSON.parse(defRes.body).closedBeta, true);

    process.env.NEXUS_CLOSED_BETA = '0';
    const openRes = createMockRes();
    await authHandler({ method: 'GET', url: '/api/auth', headers: { host: 'localhost:3000' } }, openRes);
    assert.equal(openRes.statusCode, 200);
    assert.equal(JSON.parse(openRes.body).closedBeta, false);
  } finally {
    if (prevBeta === undefined) delete process.env.NEXUS_CLOSED_BETA;
    else process.env.NEXUS_CLOSED_BETA = prevBeta;
  }
});

test('GET /api/system?action=workflow_yaml serves read-only workflow cleanly and POST app_links rejects unauthenticated callers', async () => {
  const systemHandler = require('../api/system');
  const wfRes = createMockRes();
  await systemHandler({ method: 'GET', url: '/api/system?action=workflow_yaml', headers: { host: 'localhost:3000' } }, wfRes);
  assert.equal(wfRes.statusCode, 200);
  const wfData = JSON.parse(wfRes.body);
  assert.equal(wfData.ok, true);
  assert.equal(wfData.targetPath, '.github/workflows/build-android-apk.yml');
  assert.match(wfData.createUrl, /^https:\/\/github\.com\//);
  assert.match(wfData.content, /Build Android APK/);
  assert.equal(/ais-(?:dev|pre)-[a-z0-9-]+/i.test(wfData.content), false);

  const linksRes = createMockRes();
  await systemHandler({
    method: 'POST',
    url: '/api/system?action=app_links',
    headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
    body: { mediafireApkUrl: 'https://www.mediafire.com/file/test/app.apk/file' },
  }, linksRes);
  assert.equal(linksRes.statusCode === 401 || linksRes.statusCode === 403, true);
});



