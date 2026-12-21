const test = require('node:test');
const assert = require('node:assert/strict');
const OrbitCore = require('./orbitTrackCore');

test('OrbitTrack presets match reference ORBIT-02 satellite constants', () => {
  const sat = OrbitCore.getSatellitePreset('ORBIT-02');
  assert.equal(sat.id, 'ORBIT-02');
  assert.equal(sat.norad, '43218');
  assert.equal(sat.cospar, '2022-056A');
  assert.equal(sat.altitudeKm, 542.6);
  assert.equal(sat.velocityKms, 7.61);
  assert.equal(sat.inclinationDeg, 98.7);
  assert.equal(OrbitCore.UPCOMING_PASSES.length, 5);
  assert.equal(OrbitCore.UPCOMING_PASSES[0].aos, '08:37:19');
  assert.equal(OrbitCore.UPCOMING_PASSES[4].aos, '17:56:48');
});

test('computeOrbitalCoords wraps longitude and projects valid Ground Track SVG coords', () => {
  const sat = OrbitCore.getSatellitePreset('ORBIT-02');
  const start = OrbitCore.computeOrbitalCoords(sat, 0);
  assert.equal(start.latText, '12.634° N');
  assert.equal(start.lonText, '45.218° E');
  assert.ok(start.mapX >= 16 && start.mapX <= 224);
  assert.ok(start.mapY >= 12 && start.mapY <= 98);

  const wrapped = OrbitCore.computeOrbitalCoords(sat, 10);
  assert.ok(wrapped.lon >= -180 && wrapped.lon <= 180);
  assert.ok(wrapped.lat >= -84 && wrapped.lat <= 84);
});

test('computeSpaceshipFlightFrame interpolates takeoff, cruise, and arrival cleanly', () => {
  const f0 = OrbitCore.computeSpaceshipFlightFrame(0);
  const fMid = OrbitCore.computeSpaceshipFlightFrame(0.5);
  const fEnd = OrbitCore.computeSpaceshipFlightFrame(1);

  assert.equal(f0.phaseLabel, 'DECOLANDO DO GLOBO NEXUS');
  assert.ok(f0.departureOpacity > 0.9);
  assert.ok(f0.destOpacity < 0.1);

  assert.equal(fMid.phaseLabel, 'EM VOO ESPACIAL · RUMO À ÓRBITA ORBIT-02');
  assert.ok(fMid.shipPos.z < f0.shipPos.z);
  assert.ok(fMid.camFov > f0.camFov);

  assert.equal(fEnd.phaseLabel, 'INSERÇÃO ORBITAL · ESTAÇÃO ORBITTRACK');
  assert.equal(fEnd.departureOpacity, 0);
  assert.equal(fEnd.destOpacity, 1);
  assert.equal(fEnd.destScale, 1);
  assert.ok(fEnd.shipPos.z < fMid.shipPos.z);
});

test('formatUtcStamp and formatCountdownSec format deterministic tabular strings', () => {
  const d = new Date('2025-04-27T08:24:36.000Z');
  assert.equal(OrbitCore.formatUtcStamp(d), '2025-04-27 08:24:36');
  assert.equal(OrbitCore.formatCountdownSec(12 * 60 + 43), 'in 12m 43s');
  assert.equal(OrbitCore.formatCountdownSec(5), 'in 0m 05s');
});

test('computeEntranceCinematicFrame is C1 continuous with no hard camera cuts and frame-0 NEXUS Earth at 100%', () => {
  const f0 = OrbitCore.computeEntranceCinematicFrame(0);
  assert.equal(f0.departureOpacity, 1);
  assert.equal(f0.departureScale, 1);
  assert.ok(f0.camPos.z > f0.shipPos.z);

  const a1 = OrbitCore.computeEntranceCinematicFrame(0.05);
  const a2 = OrbitCore.computeEntranceCinematicFrame(0.35);
  const a3 = OrbitCore.computeEntranceCinematicFrame(0.65);
  const a4 = OrbitCore.computeEntranceCinematicFrame(0.95);
  assert.equal(a1.act, 1);
  assert.equal(a2.act, 2);
  assert.equal(a3.act, 3);
  assert.equal(a4.act, 4);
  assert.ok(a2.moonOpacity > 0.5);
  assert.ok(a4.destOpacity > 0.95);
  assert.equal(a4.departureOpacity, 0);

  // Verify zero camera jumps across the entire trajectory
  let maxStep = 0;
  let prev = OrbitCore.computeEntranceCinematicFrame(0).camPos;
  for (let i = 1; i <= 200; i++) {
    const cur = OrbitCore.computeEntranceCinematicFrame(i / 200).camPos;
    const d = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    if (d > maxStep) maxStep = d;
    prev = cur;
  }
  assert.ok(maxStep < 0.75, `Expected smooth continuous camera without cuts, maxStep=${maxStep}`);
});

test('computeCenteredMoonPosition enforces 27.3% scale ratio centered around Earth (0,0,0)', () => {
  assert.ok(Math.abs(OrbitCore.MOON_RADIUS_RATIO - 0.2727) < 0.002);
  const p0 = OrbitCore.computeCenteredMoonPosition(0, 2.0, 6.0);
  const p90 = OrbitCore.computeCenteredMoonPosition(Math.PI / 2, 2.0, 6.0);
  const p180 = OrbitCore.computeCenteredMoonPosition(Math.PI, 2.0, 6.0);
  assert.ok(Math.abs(p0.moonRadius - 2.0 * 0.2727) < 0.001);
  assert.ok(Math.abs(Math.hypot(p0.x, p0.y, p0.z) - 6.0) < 0.001);
  assert.ok(Math.abs(Math.hypot(p90.x, p90.y, p90.z) - 6.0) < 0.001);
  assert.ok(Math.abs(Math.hypot(p180.x, p180.y, p180.z) - 6.0) < 0.001);
  assert.ok(Math.abs(p90.y) > 0.2); // 5.1 deg orbital inclination
  assert.ok(OrbitCore.SPACE_GALLERY_LANDMARKS.some((x) => x.id === 'mars'));
  assert.ok(OrbitCore.SPACE_GALLERY_LANDMARKS.some((x) => x.id === 'jupiter'));
  assert.ok(OrbitCore.SPACE_GALLERY_LANDMARKS.some((x) => x.id === 'saturn' && x.ringed));
  assert.ok(OrbitCore.SPACE_GALLERY_LANDMARKS.some((x) => x.id === 'sun'));
});

test('computeBoardingCinematicFrame transitions cleanly to cockpit view', () => {
  const b0 = OrbitCore.computeBoardingCinematicFrame(0.1);
  const bMid = OrbitCore.computeBoardingCinematicFrame(0.45);
  const bEnd = OrbitCore.computeBoardingCinematicFrame(1.0);
  assert.equal(b0.act, 1);
  assert.equal(bMid.act, 2);
  assert.equal(bEnd.act, 4);
  assert.equal(bEnd.cockpitBlend, 1);
});

test('computeDynamicTelemetry yields live bounded numeric strings', () => {
  const sat = OrbitCore.getSatellitePreset('ORBIT-02');
  const d1 = OrbitCore.computeDynamicTelemetry(sat, 0);
  const d2 = OrbitCore.computeDynamicTelemetry(sat, 2.5);
  assert.ok(d1.altText.endsWith('km'));
  assert.ok(d1.velText.endsWith('km/s'));
  assert.ok(d1.inclText.endsWith('°'));
  assert.notEqual(d1.altitudeKm, d2.altitudeKm);
});
