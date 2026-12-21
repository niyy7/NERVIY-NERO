const test = require('node:test');
const assert = require('node:assert/strict');
const Telemetry = require('./nexusTelemetry');

test('computeLatencyStats returns null metrics for empty input', () => {
  const res = Telemetry.computeLatencyStats([]);
  assert.equal(res.count, 0);
  assert.equal(res.avgMs, null);
  assert.equal(res.jitterMs, null);
  assert.equal(res.packetLossPct, null);
});

test('computeLatencyStats computes real min, max, avg, jitter and packet loss', () => {
  const res = Telemetry.computeLatencyStats([
    { ok: true, ms: 20 },
    { ok: true, ms: 40 },
    { ok: false, ms: 0 },
    { ok: true, ms: 30 },
  ]);
  assert.equal(res.count, 4);
  assert.equal(res.okCount, 3);
  assert.equal(res.failedCount, 1);
  assert.equal(res.minMs, 20);
  assert.equal(res.maxMs, 40);
  assert.equal(res.avgMs, 30);
  assert.equal(res.jitterMs, 15); // (|40-20| + |30-40|) / 2 = 15
  assert.equal(res.packetLossPct, 25);
});

test('normalizeOpenMeteoWeather maps WMO codes and fields accurately', () => {
  const weather = Telemetry.normalizeOpenMeteoWeather({
    current: {
      time: '2026-11-29T15:00',
      temperature_2m: 27.4,
      relative_humidity_2m: 68,
      wind_speed_10m: 14.2,
      weather_code: 61,
      is_day: 1,
    },
  }, 'Rio de Janeiro');

  assert.equal(weather.ok, true);
  assert.equal(weather.provider, 'Open-Meteo');
  assert.equal(weather.locationLabel, 'Rio de Janeiro');
  assert.equal(weather.temperatureC, 27.4);
  assert.equal(weather.humidityPct, 68);
  assert.equal(weather.windKmh, 14.2);
  assert.equal(weather.conditionKey, 'rain');
  assert.equal(weather.conditionLabel, 'Chuva');
  assert.equal(weather.isDay, true);
});

test('normalizeOpenMeteoWeather returns error when current payload is missing', () => {
  const weather = Telemetry.normalizeOpenMeteoWeather({}, 'Test');
  assert.equal(weather.ok, false);
  assert.ok(weather.error.length > 0);
});

test('normalizeHorizonsSummary extracts ephemeris between $$SOE and $$EOE', () => {
  const sample = [
    'Target body name: Mars (499)',
    '$$SOE',
    '2461000.500000000 = A.D. 2025-Nov-21 00:00:00.0000 TDB',
    ' X = 1.2345E+08 Y = 2.3456E+08 Z = 3.4567E+07',
    '$$EOE',
  ].join('\n');

  const parsed = Telemetry.normalizeHorizonsSummary('mars', sample);
  assert.equal(parsed.planetId, 'mars');
  assert.equal(parsed.targetBody, 'Mars (499)');
  assert.equal(parsed.hasEphemeris, true);
  assert.ok(parsed.ephemerisExcerpt.includes('2461000.500000000'));
});

test('computePlanetaryPosition computes realistic J2000 heliocentric positions for Earth and Saturn', () => {
  const sampleDate = Date.UTC(2026, 10, 29, 12, 0, 0);
  const earth = Telemetry.computePlanetaryPosition('earth', sampleDate);
  assert.ok(earth);
  assert.ok(earth.distanceAu > 0.98 && earth.distanceAu < 1.02, `Expected Earth ~1 AU, got ${earth.distanceAu}`);
  assert.ok(Number.isFinite(earth.xAu) && Number.isFinite(earth.yAu) && Number.isFinite(earth.zAu));

  const all = Telemetry.computeAllPlanetaryPositions(sampleDate);
  assert.equal(all.sun.distanceAu, 0);
  assert.ok(all.saturn.distanceAu > 8.8 && all.saturn.distanceAu < 10.3, `Expected Saturn ~9.5 AU, got ${all.saturn.distanceAu}`);
  assert.ok(all.mercury.distanceAu > 0.3 && all.mercury.distanceAu < 0.48);
});

