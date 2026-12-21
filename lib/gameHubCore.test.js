const test = require('node:test');
const assert = require('node:assert/strict');
const GameHubCore = require('./gameHubCore');

test('normalizeGameProfile resolves valid profiles and defaults safely to BALANCEADO', () => {
  assert.equal(GameHubCore.normalizeGameProfile('eco').id, 'ECO');
  assert.equal(GameHubCore.normalizeGameProfile('DESEMPENHO').targetFps, 120);
  assert.equal(GameHubCore.normalizeGameProfile('desconhecido').id, 'BALANCEADO');
});

test('estimateHzFromSamples detects standard 120Hz cadence from rAF frame intervals', () => {
  const samples120 = Array.from({ length: 16 }, () => 8.33);
  const est = GameHubCore.estimateHzFromSamples(samples120);
  assert.equal(est.hz, 120);
  assert.equal(est.source, 'MEASURED_RAF');

  const tooFew = GameHubCore.estimateHzFromSamples([16.6, 16.6]);
  assert.equal(tooFew.hz, null);
  assert.equal(tooFew.source, 'UNMEASURED');
});

test('buildGameHubDiagnostics marks external FPS, VRS and super-resolution strictly as NOT_SUPPORTED', () => {
  const webDiag = GameHubCore.buildGameHubDiagnostics({
    androidNative: false,
    screenHz: 60,
    measuredNexusFps: 59,
    batteryPct: 84,
    batteryCharging: false,
    thermalSupported: false,
    activeProfile: 'DESEMPENHO',
    touchGuardEnabled: true,
  });

  const byId = Object.fromEntries(webDiag.capabilities.map((c) => [c.id, c]));
  assert.equal(byId.external_game_fps.status, 'NOT_SUPPORTED');
  assert.equal(byId.vrs.status, 'NOT_SUPPORTED');
  assert.equal(byId.super_resolution.status, 'NOT_SUPPORTED');
  assert.equal(byId.dnd_mode.status, 'NOT_SUPPORTED');
  assert.equal(byId.app_launcher.status, 'NOT_SUPPORTED');
  assert.equal(byId.nexus_renderer_profiles.status, 'ONLINE');
  assert.equal(byId.nexus_fps_meter.status, 'ONLINE');

  const androidDiag = GameHubCore.buildGameHubDiagnostics({
    androidNative: true,
    dndGranted: false,
    thermalSupported: true,
    thermalLabel: 'LIGHT',
  });
  const byIdAndroid = Object.fromEntries(androidDiag.capabilities.map((c) => [c.id, c]));
  assert.equal(byIdAndroid.dnd_mode.status, 'PERMISSION_REQUIRED');
  assert.equal(byIdAndroid.app_launcher.status, 'ONLINE');
  assert.equal(byIdAndroid.thermal_sensor.status, 'ONLINE');
});

test('summarizeRouterCosts prioritizes free-first accounting and tracks task budgets', () => {
  const summary = GameHubCore.summarizeRouterCosts(
    [
      { id: 'gemini-4-hydrogen', tier: 'FREE', configured: true, usageTokensMonth: 1200 },
      { id: 'openrouter/free', tier: 'FREE', configured: false, usageTokensMonth: 300 },
      { id: 'openai::gpt-4o-mini', tier: 'PAID', configured: true },
    ],
    [
      { tokensUsed: 450, tokenBudget: 16000 },
      { tokensUsed: 550, tokenBudget: 8000 },
    ],
  );
  assert.equal(summary.policyMode, 'FREE_FIRST_EXPLICIT_402');
  assert.equal(summary.silentPaidBillingBlocked, true);
  assert.equal(summary.freeRoutesReady, 1);
  assert.equal(summary.paidRoutesReady, 1);
  assert.equal(summary.totalTokensUsed, 1000);
  assert.equal(summary.totalTokenBudget, 24000);
  assert.equal(summary.monthlyFreeTokens, 1500);
});
