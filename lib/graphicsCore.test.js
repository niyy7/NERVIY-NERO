const test = require('node:test');
const assert = require('node:assert/strict');
const Graphics = require('./graphicsCore');

test('clampFps clamps strictly between 24 and 277 max FPS', () => {
  assert.equal(Graphics.MAX_FPS, 277);
  assert.equal(Graphics.clampFps(277), 277);
  assert.equal(Graphics.clampFps(500), 277);
  assert.equal(Graphics.clampFps(10), 24);
  assert.equal(Graphics.clampFps('invalid'), 165);
  assert.ok(Graphics.FPS_OPTIONS.includes(277));
});

test('Forza presets normalize and expose granular capabilities', () => {
  const ultra = Graphics.normalizeGraphicsConfig({ preset: 'ultra', maxFps: 277 });
  assert.equal(ultra.preset, 'ultra');
  assert.equal(ultra.maxFps, 277);
  assert.equal(ultra.textureSize, 4096);
  assert.equal(ultra.backdropBlur, 'high');

  const low = Graphics.normalizeGraphicsConfig({ preset: 'muito-baixo', maxFps: 60 });
  assert.equal(low.textureSize, 512);
  assert.equal(low.shadowsGlow, 'off');
  assert.equal(low.backdropBlur, 'off');
});

test('Galaxy M55 5G mobile boost maintains high graphics at >120 FPS (165 FPS)', () => {
  const res = Graphics.resolveEffectiveGraphics(
    { preset: 'alto', maxFps: 165, m55Boost: true },
    { isMobile: true, viewportWidth: 412, devicePixelRatio: 3 },
  );
  assert.equal(res.atmosphere, true);
  assert.equal(res.effectiveBlur, 'medium');
  assert.equal(res.maxFps, 165);
  assert.ok(Math.abs(res.frameIntervalMs - 1000 / 165) < 0.01);
});

test('normalizePhotoStyle and buildPhotoContainerStyle handle format, quality, and border styling', () => {
  const style = Graphics.normalizePhotoStyle({
    exportFormat: 'image/png',
    exportQuality: 96,
    aspectShape: 'circle',
    borderWidth: 5,
    borderStyle: 'holographic',
    borderColor: '#A855F7',
    zoom: 140,
    rotation: 15,
    brightness: 115,
  });
  assert.equal(style.exportFormat, 'image/png');
  assert.equal(style.exportQuality, 96);
  assert.equal(style.borderColor, '#a855f7');

  const built = Graphics.buildPhotoContainerStyle(style);
  assert.equal(built.borderRadius, '50%');
  assert.equal(built.borderClass, 'photo-border-holographic');
  assert.equal(built.isAnimatedBorder, true);
  assert.match(built.imageTransform, /scale\(1\.40\) rotate\(15deg\)/);
  assert.match(built.filter, /brightness\(1\.15\)/);
});

test('Default graphics preset is Extremo 8K with 28 GB background HD cache and GPU cap clamping', () => {
  assert.equal(Graphics.DEFAULT_GRAPHICS_CONFIG.preset, 'extremo');
  assert.equal(Graphics.DEFAULT_GRAPHICS_CONFIG.textureSize, 8192);

  const normalizedDefault = Graphics.normalizeGraphicsConfig({});
  assert.equal(normalizedDefault.preset, 'extremo');
  assert.equal(normalizedDefault.textureSize, 8192);

  const effMobile = Graphics.resolveEffectiveGraphics(
    { preset: 'extremo', maxFps: 165, m55Boost: true },
    { isMobile: true, viewportWidth: 412, devicePixelRatio: 3, maxTextureSize: 8192 },
  );
  assert.equal(effMobile.effectiveTexture, 8192);
  assert.equal(effMobile.hdCacheBudgetGb, 28);
  assert.equal(effMobile.preferBackgroundHdCache, true);

  const clampedGpu = Graphics.resolveEffectiveGraphics(
    { preset: 'extremo', maxFps: 165, m55Boost: true },
    { isMobile: true, viewportWidth: 412, devicePixelRatio: 3, maxTextureSize: 4096 },
  );
  assert.equal(clampedGpu.effectiveTexture, 4096);
});

