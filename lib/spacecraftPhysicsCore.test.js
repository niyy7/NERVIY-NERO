const test = require('node:test');
const assert = require('node:assert/strict');
const Physics = require('./spacecraftPhysicsCore');

test('sanitizeSpacecraftConfig preserves valid custom fields and rejects invalid values', () => {
  const clean = Physics.sanitizeSpacecraftConfig({
    shipName: 'Valkyrie-99!',
    hullClass: 'soyuz',
    primaryColor: '#112233',
    accentColor: '#FF5500',
    solarStyle: 'gold_hex',
    thrusterStyle: 'plasma_amber',
    extLights: false,
  });
  assert.equal(clean.shipName, 'Valkyrie-99');
  assert.equal(clean.hullClass, 'soyuz');
  assert.equal(clean.primaryColor, '#112233');
  assert.equal(clean.accentColor, '#ff5500');
  assert.equal(clean.solarStyle, 'gold_hex');
  assert.equal(clean.thrusterStyle, 'plasma_amber');
  assert.equal(clean.extLights, false);

  const fallback = Physics.sanitizeSpacecraftConfig({
    hullClass: 'invalid_ship',
    primaryColor: 'not-a-color',
    solarStyle: 'unknown',
    thrusterStyle: 'unknown',
  });
  assert.equal(fallback.hullClass, 'delta');
  assert.equal(fallback.primaryColor, '#e2ebf5');
  assert.equal(fallback.solarStyle, 'blue_triple');
  assert.equal(fallback.thrusterStyle, 'ion_cyan');
});

test('computeAtmosphericDensity drops to zero above 120km and increases rapidly descending', () => {
  assert.equal(Physics.computeAtmosphericDensity(120), 0);
  assert.equal(Physics.computeAtmosphericDensity(400), 0);
  const d80 = Physics.computeAtmosphericDensity(80);
  const d40 = Physics.computeAtmosphericDensity(40);
  const d5 = Physics.computeAtmosphericDensity(5);
  assert.ok(d80 > 0);
  assert.ok(d40 > d80);
  assert.ok(d5 > d40);
});

test('computeOrbitalElements accurately computes circular LEO orbit near 542.6 km', () => {
  const state = Physics.createInitialFlightState({ altitudeKm: 542.6, inclinationDeg: 98.7 });
  assert.ok(Math.abs(state.elements.altitudeKm - 542.6) < 0.2);
  assert.ok(state.elements.speedKms > 7.4 && state.elements.speedKms < 7.8);
  assert.ok(Math.abs(state.elements.inclinationDeg - 98.7) < 0.2);
  assert.ok(state.elements.eccentricity < 0.01);
  assert.ok(state.elements.periodMin > 92 && state.elements.periodMin < 98);
});

test('stepSpacecraftPhysics responds to prograde/retrograde burns and triggers reentry plasma below 100 km', () => {
  const st = Physics.createInitialFlightState({ altitudeKm: 542.6 });
  const initAp = st.elements.apogeeKm;
  for (let i = 0; i < 60; i++) {
    Physics.stepSpacecraftPhysics(st, { boost: true, burnMode: 'prograde' }, 0.05, { hullClass: 'delta' });
  }
  assert.ok(st.deltaVUsedMs > 0);
  assert.ok(st.fuelPct < 100);
  assert.ok(st.elements.apogeeKm > initAp);

  const reentryState = Physics.createInitialFlightState({ altitudeKm: 82 });
  reentryState.vel.x = -0.35; // dipping into denser layers
  for (let i = 0; i < 40; i++) {
    Physics.stepSpacecraftPhysics(reentryState, { burnMode: 'retrograde' }, 0.05, { hullClass: 'soyuz' });
  }
  assert.ok(reentryState.skyFactor > 0.25);
  assert.ok(reentryState.heatC > 180);
  assert.ok(reentryState.plasmaIntensity > 0);
  assert.equal(reentryState.reentryActive, true);
});

test('computeOperatorScore and sanitizeLeaderboardEntry enforce bounds and deterministic scoring', () => {
  const score = Physics.computeOperatorScore({
    missionsCompleted: 3,
    safeReentries: 2,
    flightTimeSec: 120,
  });
  assert.equal(score, 3 * 450 + 2 * 320 + 180);

  const entry = Physics.sanitizeLeaderboardEntry({
    callsign: 'AERO<script>01',
    displayName: 'Piloto Teste',
    missionsCompleted: 1,
    safeReentries: 1,
    flightTimeSec: 60,
  });
  assert.ok(!entry.callsign.includes('<'));
  assert.equal(entry.score, 450 + 320 + 90);
});

test('cockpit systems state machine toggles every switch and progresses lunar landing cleanly', () => {
  const sys = Physics.createCockpitSystems();
  assert.equal(sys.thrustOn, true);
  assert.equal(sys.radarMode, 'orbit');
  Physics.toggleCockpitSystem(sys, 'boost');
  assert.equal(sys.boostOn, true);
  Physics.toggleCockpitSystem(sys, 'retro');
  assert.equal(sys.retroOn, true);
  assert.equal(sys.boostOn, false);
  Physics.toggleCockpitSystem(sys, 'radar');
  assert.equal(sys.radarMode, 'satellites');
  Physics.toggleCockpitSystem(sys, 'radar');
  assert.equal(sys.radarMode, 'off');
  Physics.toggleCockpitSystem(sys, 'lights');
  assert.equal(sys.lightsOn, false);
  Physics.toggleCockpitSystem(sys, 'gear');
  assert.equal(sys.gearDown, true);

  sys.landingStage = 'approach';
  for (let i = 0; i < 60; i++) Physics.stepLunarLanding(sys, 0.1);
  assert.equal(sys.landingStage, 'landed');
  assert.equal(sys.gearDown, true);
  assert.equal(sys.thrustOn, false);
});

test('adaptive DPR FPS governor lowers DPR under slow frames and restores under fast frames', () => {
  const gov = Physics.createAdaptiveDprGovernor({ initialDpr: 1.5, minDpr: 0.75, maxDpr: 1.75 });
  for (let i = 0; i < 16; i++) gov.recordFrameMs(42);
  assert.ok(gov.getDpr() < 1.5, `Expected DPR drop under slow frames, got ${gov.getDpr()}`);
  const lowered = gov.getDpr();
  for (let i = 0; i < 50; i++) gov.recordFrameMs(10);
  assert.ok(gov.getDpr() > lowered, `Expected DPR recovery under fast frames, got ${gov.getDpr()}`);
});

test('SOLAR_PLANETS covers all planets with Saturn rings and landable Moon & Mars', () => {
  assert.equal(Physics.SOLAR_PLANETS.length, 10);
  assert.equal(Physics.getPlanetSpec('saturn').hasRings, true);
  assert.equal(Physics.getPlanetSpec('moon').canLand, true);
  assert.equal(Physics.getPlanetSpec('mars').canLand, true);
  assert.equal(Physics.getPlanetSpec('jupiter').canLand, false);
  const sys = Physics.createCockpitSystems();
  sys.landingStage = 'approach';
  for (let i = 0; i < 50; i++) Physics.stepPlanetaryLanding(sys, 'mars', 0.1);
  assert.equal(sys.landingStage, 'landed');
  assert.equal(sys.landingPlanet, 'mars');
  assert.equal(sys.gearDown, true);
});


