(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.NexusOrbitTrackCore = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const SATELLITES = {
    'ORBIT-02': {
      id: 'ORBIT-02',
      status: 'OPERATIONAL',
      missionType: 'Earth Observation',
      orbitType: 'Sun-Synchronous · 98.7° Inclination',
      norad: '43218',
      cospar: '2022-056A',
      launch: '2022-11-14 14:32 UTC',
      altitudeKm: 542.6,
      velocityKms: 7.61,
      inclinationDeg: 98.7,
      eccentricity: '0.0012',
      periodMin: 94.7,
      baseLat: 12.634,
      baseLon: 45.218,
      groundTrackRate: 7.42,
      semiMajorKm: '6,878.1 km',
      apogeeKm: '548.7 km',
      perigeeKm: '536.4 km',
      rollDeg: '0.12°',
      pitchDeg: '-0.08°',
      yawDeg: '0.03°',
      rateRoll: '0.0002 °/s',
      ratePitch: '-0.0001 °/s',
      rateYaw: '0.0003 °/s',
      solarPct: 98,
      batteryPct: 86,
      busVoltage: '28.4 V',
      busCurrent: '4.2 A',
      uplinkGhz: '8.402 GHz (S-band)',
      downlinkGhz: '8.255 GHz (S-band)',
      cn0: '45.2 dBHz',
      dataRate: '12.6 Mbps',
    },
    'NEXUS-SAT-01': {
      id: 'NEXUS-SAT-01',
      status: 'OPERATIONAL',
      missionType: 'Optical Telemetry Relay',
      orbitType: 'LEO Polar · 97.4° Inclination',
      norad: '58901',
      cospar: '2024-112B',
      launch: '2024-06-21 09:15 UTC',
      altitudeKm: 618.4,
      velocityKms: 7.55,
      inclinationDeg: 97.4,
      eccentricity: '0.0008',
      periodMin: 97.1,
      baseLat: -23.550,
      baseLon: -46.630,
      groundTrackRate: 7.18,
      semiMajorKm: '6,989.5 km',
      apogeeKm: '624.1 km',
      perigeeKm: '612.7 km',
      rollDeg: '0.09°',
      pitchDeg: '-0.04°',
      yawDeg: '0.02°',
      rateRoll: '0.0001 °/s',
      ratePitch: '-0.0001 °/s',
      rateYaw: '0.0002 °/s',
      solarPct: 96,
      batteryPct: 91,
      busVoltage: '28.6 V',
      busCurrent: '3.9 A',
      uplinkGhz: '8.418 GHz (S-band)',
      downlinkGhz: '8.270 GHz (S-band)',
      cn0: '47.6 dBHz',
      dataRate: '18.4 Mbps',
    },
  };

  const UPCOMING_PASSES = [
    { aos: '08:37:19', los: '08:48:02', duration: '10m 43s', elev: '78.3°', status: 'Upcoming', active: true },
    { aos: '10:12:06', los: '10:22:41', duration: '10m 35s', elev: '64.7°', status: 'Upcoming', active: true },
    { aos: '12:45:33', los: '12:59:17', duration: '13m 44s', elev: '82.1°', status: 'Scheduled', active: false },
    { aos: '15:20:11', los: '15:31:02', duration: '10m 51s', elev: '70.4°', status: 'Scheduled', active: false },
    { aos: '17:56:48', los: '18:07:26', duration: '10m 38s', elev: '66.9°', status: 'Scheduled', active: false },
  ];

  function getSatellitePreset(satId) {
    return SATELLITES[satId] || SATELLITES['ORBIT-02'];
  }

  function wrapLon(lon) {
    let l = ((lon + 180) % 360);
    if (l < 0) l += 360;
    return l - 180;
  }

  function computeOrbitalCoords(sat, phase = 0) {
    const s = sat && typeof sat === 'object' ? sat : SATELLITES['ORBIT-02'];
    const p = Number.isFinite(phase) ? phase : 0;
    const lat = Math.max(-84, Math.min(84, Number(s.baseLat || 0) + Math.sin(p) * 14.5));
    const lon = wrapLon(Number(s.baseLon || 0) + p * 24);
    const mapX = Math.max(16, Math.min(224, ((lon + 180) / 360) * 240));
    const mapY = Math.max(12, Math.min(98, ((90 - lat) / 180) * 110));
    return {
      lat,
      lon,
      latText: `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? 'N' : 'S'}`,
      lonText: `${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? 'E' : 'W'}`,
      mapX,
      mapY,
    };
  }

  function formatUtcStamp(dateInput) {
    const d = dateInput instanceof Date && !Number.isNaN(dateInput.getTime())
      ? dateInput
      : new Date();
    const iso = d.toISOString();
    return `${iso.slice(0, 10)} ${iso.slice(11, 19)}`;
  }

  function formatCountdownSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `in ${m}m ${String(rem).padStart(2, '0')}s`;
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, Number(v) || 0));
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  /**
   * Computes 3D positions & flight kinematics for a spacecraft launching from
   * the NEXUS cyberpunk globe (origin) to the realistic OrbitTrack Earth globe.
   */
  function computeSpaceshipFlightFrame(rawProgress) {
    const t = clamp01(rawProgress);
    const ease = t < 0.5
      ? 4 * t * t * t
      : 1 - Math.pow(-2 * t + 2, 3) / 2;

    // Flight corridor from departure cyberpunk globe (0, -2.9, 0.2) to sunlit OrbitTrack Earth (0, 0.1, -44)
    const shipZ = 2.0 - ease * 40.5;
    const shipY = 0.12 + Math.sin(t * Math.PI) * 1.15;
    const shipX = Math.sin(t * Math.PI * 1.2) * 0.68 * (1 - smoothstep(0.75, 1.0, t));

    // Dynamic pitch & bank angle during takeoff, cruise and orbital capture
    const pitch = (1 - smoothstep(0.0, 0.35, t)) * 0.28 - smoothstep(0.68, 1.0, t) * 0.12;
    const roll = Math.cos(t * Math.PI * 1.4) * 0.34 * (1 - smoothstep(0.78, 1.0, t));
    const yaw = -Math.sin(t * Math.PI) * 0.12;

    // Departure globe shrinks behind the camera; destination OrbitTrack globe grows into center ahead
    const departureScale = Math.max(0.08, 1.0 - smoothstep(0.12, 0.55, t) * 0.84);
    const departureOpacity = 1 - smoothstep(0.32, 0.62, t);
    const destScale = 0.24 + smoothstep(0.18, 0.94, t) * 0.76;
    const destOpacity = smoothstep(0.12, 0.45, t);

    // Thruster flame intensity & camera chase offset
    const thrust = t < 0.18
      ? 0.55 + (t / 0.18) * 0.45
      : (t > 0.82 ? Math.max(0.2, 1 - (t - 0.82) / 0.18) : 1.0);
    const camFov = 48 + Math.sin(t * Math.PI) * 14;

    let phaseLabel = 'DECOLANDO DO GLOBO NEXUS';
    if (t >= 0.25 && t < 0.72) phaseLabel = 'EM VOO ESPACIAL · RUMO À ÓRBITA ORBIT-02';
    else if (t >= 0.72) phaseLabel = 'INSERÇÃO ORBITAL · ESTAÇÃO ORBITTRACK';

    return {
      progress: t,
      ease,
      shipPos: { x: shipX, y: shipY, z: shipZ },
      shipRot: { x: pitch, y: yaw, z: roll },
      camPos: {
        x: shipX * 0.55 + Math.sin(t * Math.PI) * 0.32,
        y: shipY + 0.72 - smoothstep(0.8, 1.0, t) * 0.34,
        z: shipZ + 3.6 - smoothstep(0.82, 1.0, t) * 0.65,
      },
      camLookAt: {
        x: shipX * 0.35,
        y: shipY * 0.35 - 0.22 * (1 - smoothstep(0.0, 0.45, t)),
        z: shipZ - 6.8,
      },
      camFov,
      thrust,
      departureScale,
      departureOpacity,
      destScale,
      destOpacity,
      phaseLabel,
    };
  }

  const MOON_RADIUS_RATIO = 0.2727; // Real Moon/Earth diameter ratio (~27.3%)
  const MOON_INCLINATION_RAD = (5.145 * Math.PI) / 180; // Real lunar orbital inclination

  function evalCatmullRom3(pts, tNorm) {
    const n = pts.length - 1;
    const u = clamp01(tNorm) * n;
    const i = Math.min(n - 1, Math.floor(u));
    const f = u - i;
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[Math.min(n, i + 1)];
    const p3 = pts[Math.min(n, i + 2)];
    const f2 = f * f;
    const f3 = f2 * f;
    const cat = (a, b, c, d) => 0.5 * (
      (2 * b)
      + (-a + c) * f
      + (2 * a - 5 * b + 4 * c - d) * f2
      + (-a + 3 * b - 3 * c + d) * f3
    );
    return {
      x: cat(p0.x, p1.x, p2.x, p3.x),
      y: cat(p0.y, p1.y, p2.y, p3.y),
      z: cat(p0.z, p1.z, p2.z, p3.z),
    };
  }

  /**
   * Real-proportion (27.3%) circular Moon orbit centered strictly at Earth (0,0,0)
   * with authentic 5.145 deg inclination.
   */
  function computeCenteredMoonPosition(angleRad, earthRadius = 1.0, orbitRadius = 3.2) {
    const a = Number(angleRad) || 0;
    const r = Math.max(earthRadius * 1.8, Number(orbitRadius) || 3.2);
    const cosI = Math.cos(MOON_INCLINATION_RAD);
    const sinI = Math.sin(MOON_INCLINATION_RAD);
    const x = Math.cos(a) * r;
    const zFlat = Math.sin(a) * r;
    return {
      x,
      y: zFlat * sinI,
      z: zFlat * cosI,
      moonRadius: earthRadius * MOON_RADIUS_RATIO,
      orbitRadius: r,
      inclinationRad: MOON_INCLINATION_RAD,
    };
  }

  const ENTRANCE_SHIP_CURVE = [
    { x: 0.0, y: 0.15, z: 2.2 },
    { x: 0.55, y: 0.45, z: -6.5 },
    { x: -0.95, y: 0.92, z: -17.5 },
    { x: -0.35, y: 0.52, z: -29.0 },
    { x: 0.18, y: 0.24, z: -36.4 },
    { x: 0.0, y: 0.08, z: -38.8 },
  ];

  // Continuous single-take camera spline (zero cuts, sweeping smoothly from rear-low departure to orbital arrival)
  const ENTRANCE_CAM_CURVE = [
    { x: -0.35, y: 0.42, z: 7.4 },
    { x: 1.55, y: 1.15, z: -1.8 },
    { x: 1.85, y: 1.55, z: -12.6 },
    { x: -1.65, y: 1.38, z: -24.2 },
    { x: -0.45, y: 0.85, z: -32.2 },
    { x: 0.0, y: 0.36, z: -35.8 },
  ];

  const ENTRANCE_LOOK_CURVE = [
    { x: 0.0, y: -0.25, z: -3.2 },
    { x: 0.15, y: 0.2, z: -14.5 },
    { x: -0.5, y: 0.45, z: -26.0 },
    { x: -0.15, y: 0.22, z: -36.0 },
    { x: 0.0, y: 0.12, z: -43.5 },
    { x: 0.0, y: 0.08, z: -44.0 },
  ];

  const SPACE_GALLERY_LANDMARKS = [
    { id: 'mars', name: 'Marte', x: -15.5, y: 3.4, z: -21.0, radius: 1.35 },
    { id: 'jupiter', name: 'Júpiter', x: 18.5, y: 4.8, z: -33.5, radius: 3.15 },
    { id: 'saturn', name: 'Saturno', x: -20.5, y: 6.2, z: -50.5, radius: 2.35, ringed: true },
    { id: 'sun', name: 'Sol', x: 28.0, y: 10.5, z: -58.0, radius: 4.2 },
  ];

  /**
   * 9s Continuous Single-Take Entrance Cinematic (zero camera cuts):
   * Uses C1-continuous Catmull-Rom curves for ship, camera, and gaze.
   * Departure NEXUS Earth starts at 100% opacity, full scale, visibly framing frame 0.
   */
  function computeEntranceCinematicFrame(rawProgress) {
    const t = clamp01(rawProgress);
    // Gentle ease-in-out progress so takeoff and orbital capture feel heavy and silky
    const s = t < 0.5
      ? 2 * t * t
      : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const shipPos = evalCatmullRom3(ENTRANCE_SHIP_CURVE, s);
    const camPos = evalCatmullRom3(ENTRANCE_CAM_CURVE, s);
    const camLookAt = evalCatmullRom3(ENTRANCE_LOOK_CURVE, s);

    // Derive smooth ship orientation from forward curve tangent (no hard angle snaps)
    const sNext = Math.min(1, s + 0.015);
    const sPrev = Math.max(0, s - 0.015);
    const pNext = evalCatmullRom3(ENTRANCE_SHIP_CURVE, sNext);
    const pPrev = evalCatmullRom3(ENTRANCE_SHIP_CURVE, sPrev);
    const dx = pNext.x - pPrev.x;
    const dy = pNext.y - pPrev.y;
    const dz = Math.min(-0.001, pNext.z - pPrev.z);

    const yaw = Math.atan2(-dx, -dz) * 0.55;
    const pitch = Math.atan2(dy, Math.hypot(dx, dz)) * 0.52;
    const roll = -dx * 0.42 * (1 - smoothstep(0.8, 1.0, t));

    const camFov = 50 + Math.sin(t * Math.PI) * 11 - smoothstep(0.82, 1.0, t) * 4;
    const thrust = t < 0.14
      ? 0.65 + (t / 0.14) * 0.35
      : (t > 0.82 ? Math.max(0.22, 1.0 - (t - 0.82) / 0.18) : 0.96);

    let act = 1;
    let phaseLabel = 'DECOLAGEM CONTÍNUA · TERRA NEXUS';
    if (t >= 0.25 && t < 0.55) {
      act = 2;
      phaseLabel = 'GALERIA ESPACIAL · VIA LÁCTEA & PLANETAS';
    } else if (t >= 0.55 && t < 0.82) {
      act = 3;
      phaseLabel = 'APROXIMAÇÃO · TERRA REAL NASA & LUA 27%';
    } else if (t >= 0.82) {
      act = 4;
      phaseLabel = 'INSERÇÃO ORBITAL · ESTAÇÃO ORBITTRACK';
    }

    // Departure NEXUS Earth stays 100% opaque & large through takeoff before receding naturally
    const departureScale = Math.max(0.22, 1.0 - smoothstep(0.18, 0.72, t) * 0.78);
    const departureOpacity = 1.0 - smoothstep(0.45, 0.78, t);
    // Destination Earth & orbiting Moon emerge steadily along the corridor
    const destScale = 0.42 + smoothstep(0.12, 0.95, t) * 0.58;
    const destOpacity = smoothstep(0.08, 0.42, t);
    const moonOrbit = computeCenteredMoonPosition(2.1 + t * 0.48, 3.55, 8.8);

    return {
      progress: t,
      act,
      phaseLabel,
      shipPos,
      shipRot: { x: pitch, y: yaw, z: roll },
      camPos,
      camLookAt,
      camFov,
      thrust,
      departureScale,
      departureOpacity,
      destScale,
      destOpacity,
      moonOpacity: smoothstep(0.12, 0.36, t),
      moonPos: {
        x: moonOrbit.x,
        y: moonOrbit.y + 0.12,
        z: -44 + moonOrbit.z,
      },
      moonRadius: moonOrbit.moonRadius,
    };
  }

  /**
   * 8-10s 4-Act Boarding Cinematic (OrbitTrack -> External Hull -> Engine Ignition -> Cockpit Dive-in).
   */
  function computeBoardingCinematicFrame(rawProgress) {
    const t = clamp01(rawProgress);
    let act = 1;
    let phaseLabel = 'EMBARQUE 1/4 · SAINDO DO CONTROLE ORBITTRACK';
    let camPos;
    let camLookAt;
    let camFov;
    let shipRot = { x: 0, y: 0, z: 0 };
    let thrust = 0.25;
    let cockpitBlend = 0;

    if (t < 0.28) {
      const k = smoothstep(0.0, 0.28, t);
      act = 1;
      phaseLabel = 'EMBARQUE 1/4 · APROXIMAÇÃO DA ESPAÇONAVE';
      camPos = { x: 3.4 - k * 1.4, y: 2.1 - k * 0.9, z: 6.2 - k * 2.1 };
      camLookAt = { x: 0, y: 0.05, z: -0.4 };
      camFov = 54 - k * 4;
      shipRot = { x: 0.04 * Math.sin(k * Math.PI), y: 0.16 * (1 - k), z: -0.1 * Math.sin(k * Math.PI) };
      thrust = 0.28 + k * 0.22;
    } else if (t < 0.56) {
      const k = smoothstep(0.28, 0.56, t);
      act = 2;
      phaseLabel = 'EMBARQUE 2/4 · IGNIÇÃO DOS PROPULSORES';
      camPos = { x: 2.0 - k * 3.8, y: 1.2 - k * 0.65, z: 4.1 - k * 0.8 };
      camLookAt = { x: 0, y: 0.02, z: -0.2 };
      camFov = 50 + k * 9;
      shipRot = { x: -0.05 * Math.sin(k * Math.PI), y: 0, z: Math.sin(k * Math.PI) * 0.22 };
      thrust = 0.5 + k * 0.5;
    } else if (t < 0.82) {
      const k = smoothstep(0.56, 0.82, t);
      act = 3;
      phaseLabel = 'EMBARQUE 3/4 · INSPEÇÃO LATERAL & PAINÉIS SOLARES';
      camPos = { x: -1.8 + k * 1.8, y: 0.55 + k * 0.55, z: 3.3 - k * 1.8 };
      camLookAt = { x: 0, y: 0.14, z: -0.5 };
      camFov = 59 - k * 6;
      shipRot = { x: 0.06 * (1 - k), y: 0, z: -0.12 * (1 - k) };
      thrust = 0.88 - k * 0.25;
    } else {
      const k = smoothstep(0.82, 1.0, t);
      act = 4;
      phaseLabel = 'EMBARQUE 4/4 · TRANSFERINDO PARA O COCKPIT';
      camPos = { x: 0, y: 1.1 - k * 0.96, z: 1.5 - k * 1.65 };
      camLookAt = { x: 0, y: 0.14 - k * 0.08, z: -6.0 };
      camFov = 53 + k * 12;
      thrust = 0.4;
      cockpitBlend = k;
    }

    return {
      progress: t,
      act,
      phaseLabel,
      shipPos: { x: 0, y: 0, z: 0 },
      shipRot,
      camPos,
      camLookAt,
      camFov,
      thrust,
      cockpitBlend,
    };
  }

  /**
   * Produces subtle dynamic refresh values for OrbitTrack live readout cards.
   */
  function computeDynamicTelemetry(sat, elapsedSec = 0) {
    const s = sat && typeof sat === 'object' ? sat : SATELLITES['ORBIT-02'];
    const e = Number.isFinite(elapsedSec) ? elapsedSec : 0;
    const altBase = Number(s.altitudeKm) || 542.6;
    const velBase = Number(s.velocityKms) || 7.61;
    const inclBase = Number(s.inclinationDeg) || 98.7;
    const alt = altBase + Math.sin(e * 0.47) * 0.8 + Math.cos(e * 1.13) * 0.2;
    const vel = velBase + Math.cos(e * 0.53) * 0.02 + Math.sin(e * 1.37) * 0.008;
    const incl = inclBase + Math.sin(e * 0.29) * 0.04;
    return {
      altitudeKm: Number(alt.toFixed(1)),
      velocityKms: Number(vel.toFixed(2)),
      inclinationDeg: Number(incl.toFixed(1)),
      altText: `${alt.toFixed(1)} km`,
      velText: `${vel.toFixed(2)} km/s`,
      inclText: `${incl.toFixed(1)}°`,
      cn0Text: `${(45.2 + Math.sin(e * 0.71) * 0.4).toFixed(1)} dBHz`,
      dataRateText: `${(12.6 + Math.cos(e * 0.63) * 0.3).toFixed(1)} Mbps`,
    };
  }

  return {
    SATELLITES,
    UPCOMING_PASSES,
    MOON_RADIUS_RATIO,
    MOON_INCLINATION_RAD,
    SPACE_GALLERY_LANDMARKS,
    getSatellitePreset,
    computeOrbitalCoords,
    computeCenteredMoonPosition,
    formatUtcStamp,
    formatCountdownSec,
    computeSpaceshipFlightFrame,
    computeEntranceCinematicFrame,
    computeBoardingCinematicFrame,
    computeDynamicTelemetry,
  };
}));
