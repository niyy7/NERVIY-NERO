(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NexusTelemetry = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const SOLAR_PLANETS = [
    {
      id: 'sun',
      horizonsId: '10',
      name: 'Sol',
      type: 'Estrela (Anã Amarela G2V)',
      distanceAu: 0,
      orbitalDays: 0,
      eccentricity: 0,
      radiusKm: 696340,
      displayRadius: 24,
      orbitRadiusCin: 0,
      orbitRadiusSci: 0,
      color: '#ffbe4d',
      glow: '#ff7b1c',
      moons: 0,
      dayHours: 609.12,
      summary: 'Estrela central do Sistema Solar (~99,86% da massa total). Fonte radiativa principal.',
    },
    {
      id: 'mercury',
      horizonsId: '199',
      name: 'Mercúrio',
      type: 'Planeta Rochoso',
      distanceAu: 0.39,
      orbitalDays: 87.97,
      eccentricity: 0.2056,
      radiusKm: 2439.7,
      displayRadius: 4.5,
      orbitRadiusCin: 44,
      orbitRadiusSci: 28,
      color: '#a7b0bd',
      moons: 0,
      dayHours: 1407.6,
      summary: 'Planeta mais próximo do Sol, órbita altamente excêntrica e sem atmosfera densa.',
    },
    {
      id: 'venus',
      horizonsId: '299',
      name: 'Vênus',
      type: 'Planeta Rochoso',
      distanceAu: 0.72,
      orbitalDays: 224.7,
      eccentricity: 0.0067,
      radiusKm: 6051.8,
      displayRadius: 6.8,
      orbitRadiusCin: 66,
      orbitRadiusSci: 42,
      color: '#e6c28b',
      moons: 0,
      dayHours: -5832.5,
      summary: 'Rotação retrógrada lenta e densa atmosfera de CO2 com intenso efeito estufa.',
    },
    {
      id: 'earth',
      horizonsId: '399',
      name: 'Terra',
      type: 'Planeta Rochoso (Habitável)',
      distanceAu: 1.0,
      orbitalDays: 365.256,
      eccentricity: 0.0167,
      radiusKm: 6371,
      displayRadius: 7.4,
      orbitRadiusCin: 92,
      orbitRadiusSci: 58,
      color: '#34b6ff',
      moons: 1,
      dayHours: 23.93,
      summary: 'Terceiro planeta a partir do Sol, com hidrosfera líquida, magnetosfera e 1 satélite natural (Lua).',
    },
    {
      id: 'mars',
      horizonsId: '499',
      name: 'Marte',
      type: 'Planeta Rochoso',
      distanceAu: 1.52,
      orbitalDays: 686.98,
      eccentricity: 0.0934,
      radiusKm: 3389.5,
      displayRadius: 5.5,
      orbitRadiusCin: 118,
      orbitRadiusSci: 80,
      color: '#e06d4f',
      moons: 2,
      dayHours: 24.62,
      summary: 'Planeta vermelho com calotas polares sazonais, Monte Olimpo e duas luas (Fobos e Deimos).',
    },
    {
      id: 'jupiter',
      horizonsId: '599',
      name: 'Júpiter',
      type: 'Gigante Gasoso',
      distanceAu: 5.2,
      orbitalDays: 4332.59,
      eccentricity: 0.0489,
      radiusKm: 69911,
      displayRadius: 14.5,
      orbitRadiusCin: 162,
      orbitRadiusSci: 145,
      color: '#d9b38c',
      moons: 95,
      dayHours: 9.93,
      summary: 'Maior planeta do Sistema Solar, composto principalmente de hidrogênio e hélio, com a Grande Mancha Vermelha.',
    },
    {
      id: 'saturn',
      horizonsId: '699',
      name: 'Saturno',
      type: 'Gigante Gasoso',
      distanceAu: 9.58,
      orbitalDays: 10759.22,
      eccentricity: 0.0565,
      radiusKm: 58232,
      displayRadius: 12.2,
      orbitRadiusCin: 208,
      orbitRadiusSci: 210,
      color: '#e5cf9c',
      hasRings: true,
      moons: 146,
      dayHours: 10.7,
      summary: 'Distinto sistema de anéis de gelo e poeira; menor densidade média entre todos os planetas.',
    },
    {
      id: 'uranus',
      horizonsId: '799',
      name: 'Urano',
      type: 'Gigante de Gelo',
      distanceAu: 19.2,
      orbitalDays: 30688.5,
      eccentricity: 0.0472,
      radiusKm: 25362,
      displayRadius: 9.2,
      orbitRadiusCin: 248,
      orbitRadiusSci: 270,
      color: '#7ee0ea',
      moons: 28,
      dayHours: -17.24,
      summary: 'Gigante de gelo com inclinação axial extrema (~98°), girando praticamente de lado.',
    },
    {
      id: 'neptune',
      horizonsId: '899',
      name: 'Netuno',
      type: 'Gigante de Gelo',
      distanceAu: 30.05,
      orbitalDays: 60182,
      eccentricity: 0.0086,
      radiusKm: 24622,
      displayRadius: 8.9,
      orbitRadiusCin: 286,
      orbitRadiusSci: 325,
      color: '#4f86f7',
      moons: 16,
      dayHours: 16.11,
      summary: 'Planeta mais distante conhecido no Sistema Solar principal, com ventos supersônicos de metano.',
    },
  ];

  function computeLatencyStats(samples) {
    if (!Array.isArray(samples) || samples.length === 0) {
      return {
        count: 0,
        okCount: 0,
        failedCount: 0,
        minMs: null,
        maxMs: null,
        avgMs: null,
        jitterMs: null,
        packetLossPct: null,
      };
    }

    const okSamples = samples
      .map((s) => (typeof s === 'number' ? { ok: Number.isFinite(s) && s >= 0, ms: s } : s))
      .filter((s) => s && s.ok && Number.isFinite(s.ms) && s.ms >= 0)
      .map((s) => Math.round(s.ms));

    const total = samples.length;
    const okCount = okSamples.length;
    const failedCount = total - okCount;
    const packetLossPct = Math.round((failedCount / total) * 100);

    if (okCount === 0) {
      return {
        count: total,
        okCount: 0,
        failedCount,
        minMs: null,
        maxMs: null,
        avgMs: null,
        jitterMs: null,
        packetLossPct,
      };
    }

    const minMs = Math.min(...okSamples);
    const maxMs = Math.max(...okSamples);
    const avgMs = Math.round(okSamples.reduce((a, b) => a + b, 0) / okCount);

    let jitterMs = 0;
    if (okCount > 1) {
      let diffSum = 0;
      for (let i = 1; i < okCount; i++) {
        diffSum += Math.abs(okSamples[i] - okSamples[i - 1]);
      }
      jitterMs = Math.round(diffSum / (okCount - 1));
    }

    return {
      count: total,
      okCount,
      failedCount,
      minMs,
      maxMs,
      avgMs,
      jitterMs,
      packetLossPct,
    };
  }

  function mapWmoWeatherCode(code) {
    const c = Number(code);
    if (c === 0) return { key: 'clear', label: 'Céu limpo' };
    if ([1, 2].includes(c)) return { key: 'partly-cloudy', label: 'Parcialmente nublado' };
    if (c === 3) return { key: 'cloudy', label: 'Nublado' };
    if ([45, 48].includes(c)) return { key: 'fog', label: 'Neblina' };
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(c)) return { key: 'rain', label: 'Chuva' };
    if ([71, 73, 75, 77, 85, 86].includes(c)) return { key: 'snow', label: 'Neve' };
    if ([95, 96, 99].includes(c)) return { key: 'storm', label: 'Tempestade' };
    return { key: 'unknown', label: 'Condição variável' };
  }

  function normalizeOpenMeteoWeather(payload, locationLabel = 'Local selecionado') {
    const cur = payload?.current || payload?.current_weather;
    if (!cur || typeof cur !== 'object') {
      return { ok: false, error: 'Dados meteorológicos ausentes na resposta do Open-Meteo.' };
    }
    const wmo = cur.weather_code ?? cur.weathercode;
    const mapped = mapWmoWeatherCode(wmo);
    return {
      ok: true,
      provider: 'Open-Meteo',
      locationLabel: String(locationLabel || 'Local selecionado'),
      temperatureC: Number.isFinite(Number(cur.temperature_2m ?? cur.temperature))
        ? Number((cur.temperature_2m ?? cur.temperature).toFixed(1))
        : null,
      windKmh: Number.isFinite(Number(cur.wind_speed_10m ?? cur.windspeed))
        ? Number((cur.wind_speed_10m ?? cur.windspeed).toFixed(1))
        : null,
      humidityPct: Number.isFinite(Number(cur.relative_humidity_2m))
        ? Math.round(Number(cur.relative_humidity_2m))
        : null,
      isDay: cur.is_day !== undefined ? Boolean(cur.is_day) : true,
      weatherCode: Number.isFinite(Number(wmo)) ? Number(wmo) : null,
      conditionKey: mapped.key,
      conditionLabel: mapped.label,
      observedAt: cur.time || new Date().toISOString(),
    };
  }

  function normalizeHorizonsSummary(planetId, horizonsResultText) {
    const planet = SOLAR_PLANETS.find((p) => p.id === planetId || p.horizonsId === String(planetId));
    const raw = String(horizonsResultText || '');
    const soeIdx = raw.indexOf('$$SOE');
    const eoeIdx = raw.indexOf('$$EOE');
    let ephemerisExcerpt = '';
    if (soeIdx !== -1 && eoeIdx > soeIdx) {
      ephemerisExcerpt = raw
        .slice(soeIdx + 5, eoeIdx)
        .trim()
        .split('\n')
        .slice(0, 4)
        .join('\n');
    }

    const targetNameMatch = raw.match(/Target body name:\s*([^\n]+)/i);
    const targetBody = targetNameMatch ? targetNameMatch[1].trim() : (planet ? planet.name : String(planetId));

    return {
      planetId: planet?.id || String(planetId),
      targetBody,
      hasEphemeris: Boolean(ephemerisExcerpt),
      ephemerisExcerpt: ephemerisExcerpt || null,
      source: 'NASA/JPL Horizons API',
      checkedAt: new Date().toISOString(),
    };
  }

  // NASA/JPL Standish J2000 Keplerian Elements (a AU, e, I deg, L deg, varpi deg, node deg, rates per Julian century)
  const ORBITAL_ELEMENTS_J2000 = {
    mercury: { a: 0.38709927, e: 0.20563593, i: 7.00497902, L: 252.2503235, Ldot: 149472.67411175, varpi: 77.45779628, varpidot: 0.16047689, node: 48.33076593, nodedot: -0.12534081 },
    venus:   { a: 0.72333566, e: 0.00677672, i: 3.39467605, L: 181.9790995, Ldot: 58517.81538729, varpi: 131.60246718, varpidot: 0.00268329, node: 76.67984255, nodedot: -0.27769418 },
    earth:   { a: 1.00000261, e: 0.01671123, i: -0.00001531, L: 100.46457166, Ldot: 35999.37244981, varpi: 102.93768193, varpidot: 0.32327364, node: 0.0, nodedot: 0.0 },
    mars:    { a: 1.52371034, e: 0.0933941, i: 1.84969142, L: -4.55343205, Ldot: 19140.30268499, varpi: -23.94362959, varpidot: 0.44441088, node: 49.55953891, nodedot: -0.29257343 },
    jupiter: { a: 5.202887, e: 0.04838624, i: 1.30439695, L: 34.39644051, Ldot: 3034.74612775, varpi: 14.72847983, varpidot: 0.21252668, node: 100.47390909, nodedot: 0.20469106 },
    saturn:  { a: 9.53667594, e: 0.05386179, i: 2.48599187, L: 49.95424423, Ldot: 1222.49362201, varpi: 92.59887831, varpidot: -0.41897216, node: 113.66242448, nodedot: -0.28867794 },
    uranus:  { a: 19.18916464, e: 0.04725744, i: 0.77263783, L: 313.23810451, Ldot: 428.48202785, varpi: 170.9542763, varpidot: 0.40805281, node: 74.01692503, nodedot: 0.04240589 },
    neptune: { a: 30.06992276, e: 0.00859048, i: 1.77004347, L: -55.12002969, Ldot: 218.45945325, varpi: 44.96476227, varpidot: -0.32241464, node: 131.78422574, nodedot: -0.00508664 },
  };

  function computePlanetaryPosition(planetId, timestampMs = Date.now()) {
    if (planetId === 'sun') {
      return { id: 'sun', xAu: 0, yAu: 0, zAu: 0, distanceAu: 0, longitudeDeg: 0 };
    }
    const el = ORBITAL_ELEMENTS_J2000[planetId];
    if (!el) return null;

    const j2000Ms = Date.UTC(2000, 0, 1, 12, 0, 0);
    const daysSinceJ2000 = (Number(timestampMs) - j2000Ms) / 86400000;
    const T = daysSinceJ2000 / 36525; // Julian centuries past J2000.0
    const deg2rad = Math.PI / 180;

    const varpi = (el.varpi + el.varpidot * T) * deg2rad;
    const node = (el.node + el.nodedot * T) * deg2rad;
    const inc = el.i * deg2rad;
    const L = (el.L + el.Ldot * T) * deg2rad;
    const omega = varpi - node;

    let M = (L - varpi) % (Math.PI * 2);
    if (M > Math.PI) M -= Math.PI * 2;
    if (M < -Math.PI) M += Math.PI * 2;

    // Solve Kepler's Equation M = E - e*sin(E) via Newton-Raphson
    let E = M + el.e * Math.sin(M);
    for (let k = 0; k < 6; k++) {
      const dE = (E - el.e * Math.sin(E) - M) / (1 - el.e * Math.cos(E));
      E -= dE;
      if (Math.abs(dE) < 1e-8) break;
    }

    const xOrb = el.a * (Math.cos(E) - el.e);
    const yOrb = el.a * Math.sqrt(Math.max(0, 1 - el.e * el.e)) * Math.sin(E);

    const cosO = Math.cos(omega);
    const sinO = Math.sin(omega);
    const cosN = Math.cos(node);
    const sinN = Math.sin(node);
    const cosI = Math.cos(inc);
    const sinI = Math.sin(inc);

    const xEcl = (cosO * cosN - sinO * sinN * cosI) * xOrb + (-sinO * cosN - cosO * sinN * cosI) * yOrb;
    const yEcl = (cosO * sinN + sinO * cosN * cosI) * xOrb + (-sinO * sinN + cosO * cosN * cosI) * yOrb;
    const zEcl = (sinO * sinI) * xOrb + (cosO * sinI) * yOrb;

    const rAu = Math.hypot(xEcl, yEcl, zEcl);
    let lonDeg = Math.atan2(yEcl, xEcl) / deg2rad;
    if (lonDeg < 0) lonDeg += 360;

    return {
      id: planetId,
      xAu: xEcl,
      yAu: zEcl, // Y-up in 3D scene = ecliptic north
      zAu: -yEcl, // Z toward viewer for right-handed CCW orbital motion
      distanceAu: Number(rAu.toFixed(4)),
      longitudeDeg: Number(lonDeg.toFixed(2)),
    };
  }

  function computeAllPlanetaryPositions(timestampMs = Date.now()) {
    const out = {};
    for (const p of SOLAR_PLANETS) {
      out[p.id] = computePlanetaryPosition(p.id, timestampMs);
    }
    return out;
  }

  return {
    SOLAR_PLANETS,
    computeLatencyStats,
    mapWmoWeatherCode,
    normalizeOpenMeteoWeather,
    normalizeHorizonsSummary,
    computePlanetaryPosition,
    computeAllPlanetaryPositions,
  };
}));
