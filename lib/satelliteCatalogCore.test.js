const test = require('node:test');
const assert = require('node:assert/strict');
const satCore = require('./satelliteCatalogCore');

test('SEED_SATELLITES contains real ISS, Hubble, Tiangong, GPS, Weather, and Starlink records', () => {
  const ids = new Set(satCore.SEED_SATELLITES.map((s) => s.noradId));
  assert.ok(ids.has(25544), 'ISS present');
  assert.ok(ids.has(20580), 'Hubble present');
  assert.ok(ids.has(48274), 'CSS Tiangong present');
  assert.ok(satCore.SEED_SATELLITES.some((s) => s.category === 'gps'));
  assert.ok(satCore.SEED_SATELLITES.some((s) => s.category === 'weather'));
  assert.ok(satCore.SEED_SATELLITES.some((s) => s.category === 'starlink'));
});

test('propagateSatellite computes accurate real orbital altitudes, speeds, and periods', () => {
  const iss = satCore.SEED_SATELLITES.find((s) => s.noradId === 25544);
  const pIss = satCore.propagateSatellite(iss, Date.parse(iss.epoch));
  assert.ok(pIss.altitudeKm > 380 && pIss.altitudeKm < 460, `ISS alt ${pIss.altitudeKm}`);
  assert.ok(pIss.speedKms > 7.4 && pIss.speedKms < 7.9, `ISS speed ${pIss.speedKms}`);
  assert.ok(pIss.periodMin > 89 && pIss.periodMin < 96, `ISS period ${pIss.periodMin}`);

  const gps = satCore.SEED_SATELLITES.find((s) => s.category === 'gps');
  const pGps = satCore.propagateSatellite(gps, Date.parse(gps.epoch));
  assert.ok(pGps.altitudeKm > 19000 && pGps.altitudeKm < 21500, `GPS alt ${pGps.altitudeKm}`);

  const goes = satCore.SEED_SATELLITES.find((s) => s.name === 'GOES 16');
  const pGoes = satCore.propagateSatellite(goes, Date.parse(goes.epoch));
  assert.ok(pGoes.altitudeKm > 35000 && pGoes.altitudeKm < 36600, `GOES alt ${pGoes.altitudeKm}`);
});

test('computeOrbitCurvePoints closes around Earth and filterSatellitesByCategory filters properly', () => {
  const iss = satCore.SEED_SATELLITES[0];
  const pts = satCore.computeOrbitCurvePoints(iss, Date.parse(iss.epoch), 48);
  assert.equal(pts.length, 49);
  for (const p of pts) {
    const r = Math.hypot(p.x, p.y, p.z);
    assert.ok(r > 1.1 && r < 2.2);
  }
  assert.equal(satCore.filterSatellitesByCategory(satCore.SEED_SATELLITES, 'all').length, satCore.SEED_SATELLITES.length);
  assert.ok(satCore.filterSatellitesByCategory(satCore.SEED_SATELLITES, 'station').length >= 2);
});

test('normalizeCelesTrakRecord sanitizes live CelesTrak GP JSON fields safely', () => {
  const norm = satCore.normalizeCelesTrakRecord({
    OBJECT_NAME: 'ISS (ZARYA)',
    OBJECT_ID: '1998-067A',
    NORAD_CAT_ID: 25544,
    EPOCH: '2026-12-18T13:05:57.703200',
    MEAN_MOTION: 15.499,
    ECCENTRICITY: 0.0007,
    INCLINATION: 51.63,
    RA_OF_ASC_NODE: 107.6,
    ARG_OF_PERICENTER: 142.1,
    MEAN_ANOMALY: 218.0,
  }, 'station');
  assert.equal(norm.noradId, 25544);
  assert.equal(norm.category, 'station');
  assert.ok(norm.epoch.endsWith('Z'));
  assert.equal(satCore.normalizeCelesTrakRecord({ MEAN_MOTION: 0 }), null);
});
