(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.NexusSatelliteCatalogCore = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const EARTH_RADIUS_KM = 6371;
  const EARTH_MU_KM3_S2 = 398600.4418;
  const SEC_PER_DAY = 86400;
  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;
  const TWO_PI = Math.PI * 2;

  const SATELLITE_CATEGORIES = [
    { id: 'all', label: 'Todos', color: '#38bdf8' },
    { id: 'station', label: 'Estações', color: '#22d3ee' },
    { id: 'science', label: 'Observação', color: '#a78bfa' },
    { id: 'weather', label: 'Clima', color: '#34d399' },
    { id: 'gps', label: 'GPS', color: '#fbbf24' },
    { id: 'starlink', label: 'Starlink', color: '#f472b6' },
  ];

  // Real CelesTrak GP orbital elements verified on 2026-12-18 (instant baseline + offline fallback)
  const SEED_SATELLITES = [
    { noradId: 25544, name: 'ISS (ZARYA)', intlId: '1998-067A', category: 'station', epoch: '2026-12-18T13:05:57.703200Z', meanMotion: 15.4991620, eccentricity: 0.0006943, inclinationDeg: 51.6317, raanDeg: 107.6396, argPerigeeDeg: 142.0852, meanAnomalyDeg: 218.0627 },
    { noradId: 48274, name: 'CSS (TIANHE)', intlId: '2021-035A', category: 'station', epoch: '2026-12-18T19:31:23.631744Z', meanMotion: 15.5932267, eccentricity: 0.0005366, inclinationDeg: 41.4699, raanDeg: 279.9573, argPerigeeDeg: 69.9737, meanAnomalyDeg: 290.1679 },
    { noradId: 20580, name: 'HST', intlId: '1990-037B', category: 'science', epoch: '2026-12-18T19:03:16.096320Z', meanMotion: 15.3265676, eccentricity: 0.0002281, inclinationDeg: 28.4727, raanDeg: 257.0491, argPerigeeDeg: 41.1468, meanAnomalyDeg: 318.93 },
    { noradId: 40697, name: 'SENTINEL-2A', intlId: '2015-028A', category: 'science', epoch: '2026-12-18T19:55:01.625952Z', meanMotion: 14.3081883, eccentricity: 0.0001197, inclinationDeg: 98.5632, raanDeg: 64.9677, argPerigeeDeg: 87.8987, meanAnomalyDeg: 272.2333 },
    { noradId: 49260, name: 'LANDSAT 9', intlId: '2021-088A', category: 'science', epoch: '2026-12-18T15:26:35.827008Z', meanMotion: 14.5711331, eccentricity: 0.0001162, inclinationDeg: 98.209, raanDeg: 60.38, argPerigeeDeg: 102.4877, meanAnomalyDeg: 257.6452 },
    { noradId: 25994, name: 'TERRA', intlId: '1999-068A', category: 'science', epoch: '2026-12-18T19:57:33.270912Z', meanMotion: 14.6273384, eccentricity: 0.0005191, inclinationDeg: 97.9218, raanDeg: 34.8467, argPerigeeDeg: 153.9015, meanAnomalyDeg: 269.8589 },
    { noradId: 27424, name: 'AQUA', intlId: '2002-022A', category: 'science', epoch: '2026-12-18T21:03:29.620224Z', meanMotion: 14.6223347, eccentricity: 0.0001373, inclinationDeg: 98.453, raanDeg: 326.1129, argPerigeeDeg: 94.7051, meanAnomalyDeg: 295.4602 },
    { noradId: 41866, name: 'GOES 16', intlId: '2016-071A', category: 'weather', epoch: '2026-12-18T19:45:05.077152Z', meanMotion: 1.002724, eccentricity: 0.000298, inclinationDeg: 0.787, raanDeg: 83.4627, argPerigeeDeg: 188.7639, meanAnomalyDeg: 6.8238 },
    { noradId: 40732, name: 'METEOSAT-11 (MSG-4)', intlId: '2015-034A', category: 'weather', epoch: '2026-12-18T19:06:17.767008Z', meanMotion: 1.0026775, eccentricity: 0.0001463, inclinationDeg: 3.3151, raanDeg: 66.9564, argPerigeeDeg: 27.5714, meanAnomalyDeg: 288.8642 },
    { noradId: 38552, name: 'METEOSAT-10 (MSG-3)', intlId: '2012-035B', category: 'weather', epoch: '2026-12-18T00:14:55.389120Z', meanMotion: 1.0027054, eccentricity: 0.0001712, inclinationDeg: 5.1031, raanDeg: 59.9862, argPerigeeDeg: 191.8158, meanAnomalyDeg: 198.8413 },
    { noradId: 28912, name: 'METEOSAT-9 (MSG-2)', intlId: '2005-049B', category: 'weather', epoch: '2026-12-18T19:16:39.275040Z', meanMotion: 1.0026646, eccentricity: 0.0000953, inclinationDeg: 9.7767, raanDeg: 52.316, argPerigeeDeg: 288.0849, meanAnomalyDeg: 81.9556 },
    { noradId: 35491, name: 'EWS-G3 (GOES 14)', intlId: '2009-033A', category: 'weather', epoch: '2026-12-18T06:15:32.935104Z', meanMotion: 1.0027486, eccentricity: 0.0003442, inclinationDeg: 2.1594, raanDeg: 80.5303, argPerigeeDeg: 229.0409, meanAnomalyDeg: 292.6677 },
    { noradId: 36411, name: 'EWS-G2 (GOES 15)', intlId: '2010-008A', category: 'weather', epoch: '2026-12-18T19:43:02.243136Z', meanMotion: 1.0026889, eccentricity: 0.0002175, inclinationDeg: 1.7643, raanDeg: 81.3983, argPerigeeDeg: 134.1722, meanAnomalyDeg: 231.0421 },
    { noradId: 26407, name: 'GPS BIIR-5 (PRN 22)', intlId: '2000-040A', category: 'gps', epoch: '2026-12-18T18:45:42.117408Z', meanMotion: 2.0055946, eccentricity: 0.0113025, inclinationDeg: 54.8204, raanDeg: 207.8369, argPerigeeDeg: 305.7274, meanAnomalyDeg: 61.7796 },
    { noradId: 29486, name: 'GPS BIIRM-2 (PRN 31)', intlId: '2006-042A', category: 'gps', epoch: '2026-12-18T16:41:51.498816Z', meanMotion: 2.0056163, eccentricity: 0.0109696, inclinationDeg: 54.7317, raanDeg: 144.0045, argPerigeeDeg: 59.863, meanAnomalyDeg: 106.4664 },
    { noradId: 35752, name: 'GPS BIIRM-8 (PRN 05)', intlId: '2009-043A', category: 'gps', epoch: '2026-12-18T05:18:20.599200Z', meanMotion: 2.005713, eccentricity: 0.004835, inclinationDeg: 56.3092, raanDeg: 20.2364, argPerigeeDeg: 86.0627, meanAnomalyDeg: 5.1717 },
    { noradId: 39741, name: 'GPS BIIF-6 (PRN 06)', intlId: '2014-026A', category: 'gps', epoch: '2026-12-17T22:41:06.417888Z', meanMotion: 2.0057935, eccentricity: 0.0043056, inclinationDeg: 56.3959, raanDeg: 324.3467, argPerigeeDeg: 327.4298, meanAnomalyDeg: 32.3098 },
    { noradId: 41019, name: 'GPS BIIF-11 (PRN 10)', intlId: '2015-062A', category: 'gps', epoch: '2026-12-18T06:02:20.899392Z', meanMotion: 2.0056671, eccentricity: 0.0119875, inclinationDeg: 57.0687, raanDeg: 23.7351, argPerigeeDeg: 233.0254, meanAnomalyDeg: 125.9275 },
    { noradId: 46826, name: 'GPS BIII-4 (PRN 14)', intlId: '2020-078A', category: 'gps', epoch: '2026-12-17T23:27:46.590912Z', meanMotion: 2.005642, eccentricity: 0.0078555, inclinationDeg: 53.9517, raanDeg: 203.3307, argPerigeeDeg: 208.3822, meanAnomalyDeg: 321.6228 },
    { noradId: 44714, name: 'STARLINK-1008', intlId: '2019-074B', category: 'starlink', epoch: '2026-12-18T10:22:54.894720Z', meanMotion: 15.737521, eccentricity: 0.0005083, inclinationDeg: 53.142, raanDeg: 248.8719, argPerigeeDeg: 101.3201, meanAnomalyDeg: 258.839 },
    { noradId: 52990, name: 'STARLINK-4286', intlId: '2022-076E', category: 'starlink', epoch: '2026-12-18T09:23:30.389280Z', meanMotion: 15.3539639, eccentricity: 0.000126, inclinationDeg: 53.1591, raanDeg: 237.8532, argPerigeeDeg: 90.638, meanAnomalyDeg: 269.4767 },
    { noradId: 56344, name: 'STARLINK-5974', intlId: '2023-058AD', category: 'starlink', epoch: '2026-12-18T10:37:55.346016Z', meanMotion: 15.33434, eccentricity: 0.0001626, inclinationDeg: 97.2843, raanDeg: 347.8916, argPerigeeDeg: 81.2195, meanAnomalyDeg: 278.9231 },
    { noradId: 58750, name: 'STARLINK-31179', intlId: '2024-005Y', category: 'starlink', epoch: '2026-12-18T11:34:44.265792Z', meanMotion: 15.275706, eccentricity: 0.0001326, inclinationDeg: 42.9971, raanDeg: 57.2546, argPerigeeDeg: 273.5616, meanAnomalyDeg: 86.5083 },
    { noradId: 61575, name: 'STARLINK-11376 [DTC]', intlId: '2024-187B', category: 'starlink', epoch: '2026-12-18T20:00:01.999008Z', meanMotion: 15.7122477, eccentricity: 0.0001058, inclinationDeg: 53.1579, raanDeg: 335.4845, argPerigeeDeg: 93.5953, meanAnomalyDeg: 95.5629 },
    { noradId: 63809, name: 'STARLINK-34095', intlId: '2025-092F', category: 'starlink', epoch: '2026-12-18T18:03:36.432000Z', meanMotion: 15.2758529, eccentricity: 0.000119, inclinationDeg: 43.0014, raanDeg: 8.7217, argPerigeeDeg: 271.3633, meanAnomalyDeg: 88.7083 },
    { noradId: 65697, name: 'STARLINK-35113', intlId: '2025-212X', category: 'starlink', epoch: '2026-12-18T17:04:00.585696Z', meanMotion: 15.3441931, eccentricity: 0.0000328, inclinationDeg: 53.1591, raanDeg: 98.9659, argPerigeeDeg: 25.5734, meanAnomalyDeg: 334.5284 },
    { noradId: 67654, name: 'STARLINK-36620', intlId: '2026-022G', category: 'starlink', epoch: '2026-12-18T08:42:21.077280Z', meanMotion: 15.334255, eccentricity: 0.0001339, inclinationDeg: 97.2866, raanDeg: 22.6289, argPerigeeDeg: 91.2002, meanAnomalyDeg: 268.9394 },
  ];

  function wrapDeg180(d) {
    return ((d + 180) % 360 + 360) % 360 - 180;
  }

  function getCategoryColor(cat) {
    return (SATELLITE_CATEGORIES.find((c) => c.id === cat) || SATELLITE_CATEGORIES[0]).color;
  }

  function normalizeCelesTrakRecord(raw, category = 'science') {
    if (!raw || typeof raw !== 'object') return null;
    const noradId = Number(raw.NORAD_CAT_ID ?? raw.noradId);
    const meanMotion = Number(raw.MEAN_MOTION ?? raw.meanMotion);
    if (!Number.isFinite(noradId) || !Number.isFinite(meanMotion) || meanMotion <= 0.1) return null;
    let epoch = String(raw.EPOCH ?? raw.epoch ?? new Date().toISOString()).trim();
    if (epoch && !/[zZ]|[+\-]\d{2}:\d{2}$/.test(epoch)) epoch += 'Z';
    return {
      noradId,
      name: String(raw.OBJECT_NAME ?? raw.name ?? `SAT-${noradId}`).replace(/\s+/g, ' ').trim().slice(0, 42),
      intlId: String(raw.OBJECT_ID ?? raw.intlId ?? '').trim().slice(0, 24),
      category: SATELLITE_CATEGORIES.some((c) => c.id === (raw.category || category) && c.id !== 'all')
        ? (raw.category || category)
        : 'science',
      epoch,
      meanMotion,
      eccentricity: Math.max(0, Math.min(0.95, Number(raw.ECCENTRICITY ?? raw.eccentricity) || 0)),
      inclinationDeg: Math.max(0, Math.min(180, Number(raw.INCLINATION ?? raw.inclinationDeg) || 0)),
      raanDeg: Number(raw.RA_OF_ASC_NODE ?? raw.raanDeg) || 0,
      argPerigeeDeg: Number(raw.ARG_OF_PERICENTER ?? raw.argPerigeeDeg) || 0,
      meanAnomalyDeg: Number(raw.MEAN_ANOMALY ?? raw.meanAnomalyDeg) || 0,
    };
  }

  function computeGmstRad(dateMs) {
    const jd = dateMs / 86400000 + 2440587.5;
    const t = (jd - 2451545.0) / 36525.0;
    const gmstDeg = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t;
    return (((gmstDeg % 360) + 360) % 360) * DEG2RAD;
  }

  function solveEccentricAnomaly(meanAnomalyRad, ecc) {
    let eAnom = meanAnomalyRad;
    for (let i = 0; i < 6; i++) {
      const f = eAnom - ecc * Math.sin(eAnom) - meanAnomalyRad;
      const fp = 1 - ecc * Math.cos(eAnom);
      eAnom -= f / Math.max(1e-6, fp);
    }
    return eAnom;
  }

  function altitudeKmToVisualRadius(altKm) {
    const a = Math.max(150, Number(altKm) || 400);
    if (a <= 2000) return 1.15 + (a / 2000) * 0.24;
    if (a <= 24000) return 1.39 + ((a - 2000) / 22000) * 0.42;
    return 1.81 + Math.min(0.32, ((a - 24000) / 14000) * 0.26);
  }

  function propagateSatellite(sat, dateMs = Date.now()) {
    const nRadPerSec = (sat.meanMotion * TWO_PI) / SEC_PER_DAY;
    const semiMajorKm = Math.cbrt(EARTH_MU_KM3_S2 / (nRadPerSec * nRadPerSec));
    const ecc = sat.eccentricity || 0;
    const perigeeKm = Math.max(0, semiMajorKm * (1 - ecc) - EARTH_RADIUS_KM);
    const apogeeKm = Math.max(perigeeKm, semiMajorKm * (1 + ecc) - EARTH_RADIUS_KM);
    const periodMin = 1440 / sat.meanMotion;

    const epochMs = Date.parse(sat.epoch) || dateMs;
    const dtSec = (dateMs - epochMs) / 1000;

    const M0 = sat.meanAnomalyDeg * DEG2RAD;
    const M = (((M0 + nRadPerSec * dtSec) % TWO_PI) + TWO_PI) % TWO_PI;
    const E = solveEccentricAnomaly(M, ecc);

    const cosE = Math.cos(E);
    const sinE = Math.sin(E);
    const sqrt1me2 = Math.sqrt(Math.max(0, 1 - ecc * ecc));
    const nu = Math.atan2(sqrt1me2 * sinE, cosE - ecc);
    const rKm = semiMajorKm * (1 - ecc * cosE);
    const altKm = Math.max(0, rKm - EARTH_RADIUS_KM);
    const speedKms = Math.sqrt(Math.max(0, EARTH_MU_KM3_S2 * (2 / rKm - 1 / semiMajorKm)));

    const inc = sat.inclinationDeg * DEG2RAD;
    const raan = sat.raanDeg * DEG2RAD;
    const argP = sat.argPerigeeDeg * DEG2RAD;
    const u = argP + nu;

    const cosO = Math.cos(raan);
    const sinO = Math.sin(raan);
    const cosU = Math.cos(u);
    const sinU = Math.sin(u);
    const cosI = Math.cos(inc);
    const sinI = Math.sin(inc);

    const xEci = rKm * (cosO * cosU - sinO * sinU * cosI);
    const yEci = rKm * (sinO * cosU + cosO * sinU * cosI);
    const zEci = rKm * (sinU * sinI);

    const gmst = computeGmstRad(dateMs);
    const cosG = Math.cos(gmst);
    const sinG = Math.sin(gmst);
    const xEcef = xEci * cosG + yEci * sinG;
    const yEcef = -xEci * sinG + yEci * cosG;
    const zEcef = zEci;

    const latDeg = Math.asin(Math.max(-1, Math.min(1, zEcef / Math.max(1, rKm)))) * RAD2DEG;
    const lonDeg = wrapDeg180(Math.atan2(yEcef, xEcef) * RAD2DEG);

    const vRad = altitudeKmToVisualRadius(altKm);
    const latR = latDeg * DEG2RAD;
    const lonR = (lonDeg + 180) * DEG2RAD;
    const px = -vRad * Math.cos(latR) * Math.cos(lonR);
    const py = vRad * Math.sin(latR);
    const pz = vRad * Math.cos(latR) * Math.sin(lonR);

    return {
      noradId: sat.noradId,
      name: sat.name,
      category: sat.category,
      altitudeKm: altKm,
      speedKms,
      inclinationDeg: sat.inclinationDeg,
      eccentricity: ecc,
      periodMin,
      apogeeKm,
      perigeeKm,
      latDeg,
      lonDeg,
      position3D: { x: px, y: py, z: pz },
      visualRadius: vRad,
      mapX: Math.max(6, Math.min(234, ((lonDeg + 180) / 360) * 240)),
      mapY: Math.max(6, Math.min(104, ((90 - latDeg) / 180) * 110)),
    };
  }

  function computeOrbitCurvePoints(sat, dateMs = Date.now(), segments = 72) {
    const periodMs = (1440 / sat.meanMotion) * 60 * 1000;
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = dateMs + (i / segments) * periodMs;
      pts.push(propagateSatellite(sat, t).position3D);
    }
    return pts;
  }

  function filterSatellitesByCategory(list, categoryId = 'all') {
    const src = Array.isArray(list) ? list : [];
    if (!categoryId || categoryId === 'all') return src;
    return src.filter((s) => s.category === categoryId);
  }

  return {
    EARTH_RADIUS_KM,
    EARTH_MU_KM3_S2,
    SATELLITE_CATEGORIES,
    SEED_SATELLITES,
    getCategoryColor,
    normalizeCelesTrakRecord,
    computeGmstRad,
    altitudeKmToVisualRadius,
    propagateSatellite,
    computeOrbitCurvePoints,
    filterSatellitesByCategory,
  };
}));
