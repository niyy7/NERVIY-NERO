(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.NexusSpacecraftPhysicsCore = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const EARTH_RADIUS_KM = 6371;
  const EARTH_MU_KM3_S2 = 398600.4418;
  const ATMOS_TOP_KM = 120;
  const KARMAN_LINE_KM = 100;
  const MAX_HEAT_C = 2200;

  const HULL_CLASSES = [
    {
      id: 'delta',
      label: 'Delta Interceptor',
      subtitle: 'Asas delta ágeis · Reconhecimento rápido',
      massKg: 6400,
      thrustKn: 165,
      dragCoeff: 0.24,
      heatShieldMax: 1850,
    },
    {
      id: 'soyuz',
      label: 'Soyuz-Class Explorer',
      subtitle: 'Módulo orbital clássico · Alta estabilidade',
      massKg: 7850,
      thrustKn: 145,
      dragCoeff: 0.34,
      heatShieldMax: 2100,
    },
    {
      id: 'valkyrie',
      label: 'Valkyrie Heavy',
      subtitle: 'Cargueiro orbital · Blindagem térmica máxima',
      massKg: 11200,
      thrustKn: 240,
      dragCoeff: 0.31,
      heatShieldMax: 2350,
    },
  ];

  const SOLAR_STYLES = [
    { id: 'blue_triple', label: 'Triplo Azul (ISS)', color: '#1d4ed8', emissive: '#0c2d6b', frame: '#cbd5e1' },
    { id: 'gold_hex', label: 'Hexagonal Dourado', color: '#ca8a04', emissive: '#422006', frame: '#facc15' },
    { id: 'compact', label: 'Retrátil Stealth', color: '#0f172a', emissive: '#082f49', frame: '#38bdf8' },
  ];

  const THRUSTER_STYLES = [
    { id: 'ion_cyan', label: 'Iônico Ciano', outer: '#38bdf8', mid: '#7dd3fc', core: '#f0f9ff' },
    { id: 'plasma_amber', label: 'Plasma Âmbar', outer: '#f59e0b', mid: '#fcd34d', core: '#fffbeb' },
    { id: 'cryo_white', label: 'Criogênico Branco', outer: '#60a5fa', mid: '#dbeafe', core: '#ffffff' },
  ];

  const COLOR_PRESETS = [
    { id: 'aerospace', label: 'Branco Aeroespacial', primary: '#e2ebf5', accent: '#38bdf8' },
    { id: 'obsidian', label: 'Obsidiana Orbital', primary: '#253144', accent: '#0ea5e9' },
    { id: 'titanium', label: 'Titânio Dourado', primary: '#94a3b8', accent: '#f59e0b' },
    { id: 'crimson', label: 'Vanguarda Vermelho', primary: '#cbd5e1', accent: '#ef4444' },
    { id: 'emerald', label: 'Horizonte Verde', primary: '#d1fae5', accent: '#10b981' },
  ];

  const CAMERA_MODES = [
    { id: 'cockpit', key: '1', label: 'Cockpit 1ªP' },
    { id: 'chase', key: '2', label: '3ª Pessoa' },
    { id: 'side', key: '3', label: 'Lateral' },
    { id: 'top', key: '4', label: 'Superior' },
    { id: 'rear', key: '5', label: 'Traseira' },
    { id: 'freecam', key: '6', label: 'Free-Cam' },
  ];

  const DEFAULT_SPACECRAFT_CONFIG = {
    shipName: 'ORION-V1',
    hullClass: 'delta',
    primaryColor: '#e2ebf5',
    accentColor: '#38bdf8',
    solarStyle: 'blue_triple',
    thrusterStyle: 'ion_cyan',
    extLights: true,
  };

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function sanitizeHex(hex, fallback) {
    const s = String(hex || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
  }

  function sanitizeSpacecraftConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const validHulls = HULL_CLASSES.map((h) => h.id);
    const validSolar = SOLAR_STYLES.map((s) => s.id);
    const validThrusters = THRUSTER_STYLES.map((t) => t.id);
    const nameClean = String(src.shipName || DEFAULT_SPACECRAFT_CONFIG.shipName)
      .replace(/[^\p{L}\p{N}\-_\s]/gu, '')
      .trim()
      .slice(0, 22);
    return {
      shipName: nameClean || DEFAULT_SPACECRAFT_CONFIG.shipName,
      hullClass: validHulls.includes(src.hullClass) ? src.hullClass : DEFAULT_SPACECRAFT_CONFIG.hullClass,
      primaryColor: sanitizeHex(src.primaryColor, DEFAULT_SPACECRAFT_CONFIG.primaryColor),
      accentColor: sanitizeHex(src.accentColor, DEFAULT_SPACECRAFT_CONFIG.accentColor),
      solarStyle: validSolar.includes(src.solarStyle) ? src.solarStyle : DEFAULT_SPACECRAFT_CONFIG.solarStyle,
      thrusterStyle: validThrusters.includes(src.thrusterStyle) ? src.thrusterStyle : DEFAULT_SPACECRAFT_CONFIG.thrusterStyle,
      extLights: src.extLights !== false,
    };
  }

  function getHullSpec(hullClass) {
    return HULL_CLASSES.find((h) => h.id === hullClass) || HULL_CLASSES[0];
  }

  function getThrusterSpec(thrusterStyle) {
    return THRUSTER_STYLES.find((t) => t.id === thrusterStyle) || THRUSTER_STYLES[0];
  }

  function getSolarSpec(solarStyle) {
    return SOLAR_STYLES.find((s) => s.id === solarStyle) || SOLAR_STYLES[0];
  }

  /**
   * Simplified layered exponential Earth atmosphere density (kg/m^3).
   * Zero above 120 km; rapidly thickens below 85 km for realistic reentry drag & plasma.
   */
  function computeAtmosphericDensity(altitudeKm) {
    const h = Number(altitudeKm);
    if (!Number.isFinite(h) || h >= ATMOS_TOP_KM) return 0;
    const clampedH = Math.max(0, h);
    if (clampedH <= 11) {
      return 1.225 * Math.exp(-clampedH / 8.4);
    }
    if (clampedH <= 50) {
      return 0.363 * Math.exp(-(clampedH - 11) / 6.8);
    }
    return 0.00105 * Math.exp(-(clampedH - 50) / 7.4);
  }

  /**
   * Computes classical Keplerian elements from geocentric position (km) & velocity (km/s).
   */
  function computeOrbitalElements(pos, vel) {
    const rx = pos.x;
    const ry = pos.y;
    const rz = pos.z;
    const vx = vel.x;
    const vy = vel.y;
    const vz = vel.z;

    const r = Math.max(1, Math.hypot(rx, ry, rz));
    const v2 = vx * vx + vy * vy + vz * vz;
    const speed = Math.sqrt(v2);
    const altitudeKm = Math.max(0, r - EARTH_RADIUS_KM);

    // Specific angular momentum h = r x v
    const hx = ry * vz - rz * vy;
    const hy = rz * vx - rx * vz;
    const hz = rx * vy - ry * vx;
    const hMag = Math.hypot(hx, hy, hz);

    // Inclination (angle from equatorial XZ plane -> Y is polar north in Three.js)
    const inclinationDeg = hMag > 1e-6
      ? Math.acos(clamp(hy / hMag, -1, 1)) * (180 / Math.PI)
      : 0;

    // Specific mechanical energy epsilon = v^2 / 2 - mu / r
    const energy = 0.5 * v2 - EARTH_MU_KM3_S2 / r;

    let semiMajorKm;
    let eccentricity;
    if (Math.abs(energy) > 1e-6) {
      semiMajorKm = -EARTH_MU_KM3_S2 / (2 * energy);
      const eTerm = 1 + (2 * energy * hMag * hMag) / (EARTH_MU_KM3_S2 * EARTH_MU_KM3_S2);
      eccentricity = Math.sqrt(Math.max(0, eTerm));
    } else {
      semiMajorKm = r;
      eccentricity = 1;
    }

    let perigeeKm;
    let apogeeKm;
    let periodMin;
    if (semiMajorKm > 0 && eccentricity < 0.999) {
      perigeeKm = Math.max(0, semiMajorKm * (1 - eccentricity) - EARTH_RADIUS_KM);
      apogeeKm = Math.max(perigeeKm, semiMajorKm * (1 + eccentricity) - EARTH_RADIUS_KM);
      periodMin = (2 * Math.PI * Math.sqrt((semiMajorKm ** 3) / EARTH_MU_KM3_S2)) / 60;
    } else {
      perigeeKm = Math.max(0, r - EARTH_RADIUS_KM);
      apogeeKm = 42000;
      periodMin = 0;
    }

    return {
      radiusKm: r,
      altitudeKm,
      speedKms: speed,
      inclinationDeg,
      eccentricity,
      semiMajorKm,
      apogeeKm,
      perigeeKm,
      periodMin,
      isEscape: energy >= 0,
    };
  }

  function normalizeVec(v) {
    const m = Math.hypot(v.x, v.y, v.z);
    if (m < 1e-8) return { x: 0, y: 0, z: -1 };
    return { x: v.x / m, y: v.y / m, z: v.z / m };
  }

  function crossVec(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x,
    };
  }

  function createInitialFlightState(opts = {}) {
    const altKm = clamp(opts.altitudeKm ?? 542.6, 80, 12000);
    const r = EARTH_RADIUS_KM + altKm;
    const circularV = Math.sqrt(EARTH_MU_KM3_S2 / r);
    const inclRad = (clamp(opts.inclinationDeg ?? 28.5, 0, 180) * Math.PI) / 180;
    const pos = { x: r, y: 0, z: 0 };
    const vel = {
      x: 0,
      y: circularV * Math.sin(inclRad),
      z: -circularV * Math.cos(inclRad),
    };
    const elements = computeOrbitalElements(pos, vel);
    return {
      pos,
      vel,
      // Attitude angles (radians) relative to local orbit/flight frame
      yaw: 0,
      pitch: 0,
      roll: 0,
      angVel: { yaw: 0, pitch: 0, roll: 0 },
      sasEnabled: true,
      throttle: 0,
      deltaVUsedMs: 0,
      fuelPct: 100,
      heatC: 24,
      shieldIntegrityPct: 100,
      plasmaIntensity: 0,
      skyFactor: 0, // 0 = deep space black, 1 = blue atmosphere
      dragG: 0,
      shakeTrauma: 0,
      reentryActive: false,
      reentryPeakHeatC: 24,
      flightTimeSec: 0,
      safeReentries: 0,
      lastBurnLabel: 'IDLE',
      elements,
      orbitPhaseRad: Number(opts.orbitPhaseRad || -0.68),
      completedReentryCounted: false,
    };
  }

  /**
   * Steps the hybrid spacecraft simulation (fluid arcade attitude + real Newtonian gravity well & atmosphere).
   * @param {object} state Mutable flight state
   * @param {object} input Controls: { pitch, yaw, roll, throttleDelta, burnMode, boost, sas, deorbitPulse }
   * @param {number} rawDt Seconds elapsed since last step
   * @param {object} shipConfig Customized ship spec
   */
  function stepSpacecraftPhysics(state, input = {}, rawDt = 0.016, shipConfig = DEFAULT_SPACECRAFT_CONFIG) {
    const dt = clamp(rawDt, 0.001, 0.12);
    const cfg = sanitizeSpacecraftConfig(shipConfig);
    const hull = getHullSpec(cfg.hullClass);

    state.flightTimeSec += dt;

    // 1. Attitude control + SAS damping (fluid responsive feel)
    const pIn = clamp(input.pitch ?? 0, -1, 1);
    const yIn = clamp(input.yaw ?? 0, -1, 1);
    const rIn = clamp(input.roll ?? 0, -1, 1);
    const turnAccel = 2.4;

    state.angVel.pitch += pIn * turnAccel * dt;
    state.angVel.yaw += yIn * turnAccel * dt;
    state.angVel.roll += rIn * turnAccel * dt;

    const dampK = state.sasEnabled ? 5.2 : 1.1;
    const damp = Math.exp(-dampK * dt);
    if (Math.abs(pIn) < 0.01) state.angVel.pitch *= damp;
    if (Math.abs(yIn) < 0.01) state.angVel.yaw *= damp;
    if (Math.abs(rIn) < 0.01) state.angVel.roll *= damp;

    state.angVel.pitch = clamp(state.angVel.pitch, -1.65, 1.65);
    state.angVel.yaw = clamp(state.angVel.yaw, -1.65, 1.65);
    state.angVel.roll = clamp(state.angVel.roll, -2.0, 2.0);

    state.pitch = clamp(state.pitch + state.angVel.pitch * dt, -1.2, 1.2);
    state.yaw = (state.yaw + state.angVel.yaw * dt) % (Math.PI * 2);
    state.roll = clamp(state.roll + state.angVel.roll * dt, -1.45, 1.45);
    if (state.sasEnabled && Math.abs(rIn) < 0.01 && Math.abs(pIn) < 0.01) {
      state.roll *= Math.exp(-1.5 * dt);
    }

    // 2. Throttle & delta-V burn axis (prograde / retrograde / normal / radial / free)
    if (input.throttleSet !== undefined) {
      state.throttle = clamp(input.throttleSet, 0, 1);
    } else if (input.throttleDelta) {
      state.throttle = clamp(state.throttle + input.throttleDelta * dt * 0.9, 0, 1);
    }

    const rVec = state.pos;
    const rMag = Math.max(EARTH_RADIUS_KM + 1.5, Math.hypot(rVec.x, rVec.y, rVec.z));
    const prograde = normalizeVec(state.vel);
    const radialOut = normalizeVec(rVec);
    const normal = normalizeVec(crossVec(rVec, state.vel));

    // Gravity acceleration (km/s^2)
    const gravMag = EARTH_MU_KM3_S2 / (rMag * rMag);
    let ax = -radialOut.x * gravMag;
    let ay = -radialOut.y * gravMag;
    let az = -radialOut.z * gravMag;

    // Thrust acceleration (boosted sensibly so user sees Apoapsis/Perigee respond interactively)
    const boostMul = input.boost ? 2.4 : 1.0;
    const activeThrottle = state.fuelPct > 0.1
      ? Math.max(state.throttle, input.boost ? 0.95 : 0, input.burnMode ? 0.85 : 0)
      : 0;
    const rawAccelMs2 = (hull.thrustKn * 1000) / hull.massKg;
    // Gameplay scaling multiplier (~18x real) so orbital maneuvers respond clearly within seconds
    const thrustAccelKms2 = (rawAccelMs2 * activeThrottle * boostMul * 18) / 1000;

    let burnDir = prograde;
    if (input.burnMode === 'retrograde' || input.deorbitPulse) {
      burnDir = { x: -prograde.x, y: -prograde.y, z: -prograde.z };
      state.lastBurnLabel = 'RETROGRADE';
    } else if (input.burnMode === 'normal') {
      burnDir = normal;
      state.lastBurnLabel = 'NORMAL';
    } else if (input.burnMode === 'radial_in') {
      burnDir = { x: -radialOut.x, y: -radialOut.y, z: -radialOut.z };
      state.lastBurnLabel = 'RADIAL IN';
    } else if (input.burnMode === 'radial_out') {
      burnDir = radialOut;
      state.lastBurnLabel = 'RADIAL OUT';
    } else if (activeThrottle > 0.02) {
      // Hybrid steering: blend prograde with player yaw/pitch look offset
      const sp = Math.sin(state.pitch);
      const sy = Math.sin(state.yaw);
      burnDir = normalizeVec({
        x: prograde.x + radialOut.x * sp * 0.85 + normal.x * sy * 0.75,
        y: prograde.y + radialOut.y * sp * 0.85 + normal.y * sy * 0.75,
        z: prograde.z + radialOut.z * sp * 0.85 + normal.z * sy * 0.75,
      });
      state.lastBurnLabel = input.boost ? 'BOOST PROGRADE' : 'PROGRADE';
    } else {
      state.lastBurnLabel = 'COAST';
    }

    if (activeThrottle > 0.01 && state.fuelPct > 0.1) {
      ax += burnDir.x * thrustAccelKms2;
      ay += burnDir.y * thrustAccelKms2;
      az += burnDir.z * thrustAccelKms2;
      state.deltaVUsedMs += thrustAccelKms2 * 1000 * dt;
      state.fuelPct = clamp(state.fuelPct - activeThrottle * boostMul * dt * 0.65, 0, 100);
      state.shakeTrauma = clamp(state.shakeTrauma + activeThrottle * boostMul * dt * 0.35, 0, 0.35);
    }

    // 3. Atmospheric drag & reentry heating below 120 km
    const altKm = Math.max(0, rMag - EARTH_RADIUS_KM);
    const rho = computeAtmosphericDensity(altKm);
    const speedKms = Math.hypot(state.vel.x, state.vel.y, state.vel.z);
    const speedMs = speedKms * 1000;
    let dragAccelMs2 = 0;

    if (rho > 0) {
      // Effective cross-section ~12 m^2 for spacecraft
      dragAccelMs2 = (0.5 * rho * speedMs * speedMs * hull.dragCoeff * 12) / hull.massKg;
      // Gentle clamp so spacecraft doesn't invert velocity on single frame
      const maxDrag = (speedMs * 0.45) / dt;
      dragAccelMs2 = Math.min(dragAccelMs2, maxDrag);
      const dragKms2 = dragAccelMs2 / 1000;
      ax -= prograde.x * dragKms2;
      ay -= prograde.y * dragKms2;
      az -= prograde.z * dragKms2;
    }

    state.dragG = dragAccelMs2 / 9.80665;

    // 4. Integrate velocity & position (semi-implicit Euler; scaled time factor 1x real km/s, boosted orbit visually in 3D)
    state.vel.x += ax * dt;
    state.vel.y += ay * dt;
    state.vel.z += az * dt;

    state.pos.x += state.vel.x * dt;
    state.pos.y += state.vel.y * dt;
    state.pos.z += state.vel.z * dt;

    // Soft safety floor at 12 km (hover recovery prevents falling inside solid Earth mesh)
    const nextR = Math.hypot(state.pos.x, state.pos.y, state.pos.z);
    const minR = EARTH_RADIUS_KM + 12;
    if (nextR < minR) {
      const nOut = normalizeVec(state.pos);
      state.pos.x = nOut.x * minR;
      state.pos.y = nOut.y * minR;
      state.pos.z = nOut.z * minR;
      const radialSpeed = state.vel.x * nOut.x + state.vel.y * nOut.y + state.vel.z * nOut.z;
      if (radialSpeed < 0) {
        state.vel.x -= nOut.x * radialSpeed * 1.1;
        state.vel.y -= nOut.y * radialSpeed * 1.1;
        state.vel.z -= nOut.z * radialSpeed * 1.1;
      }
      if (!state.completedReentryCounted && state.reentryPeakHeatC > 380) {
        state.safeReentries += 1;
        state.completedReentryCounted = true;
      }
    }

    // 5. Thermal heating, plasma envelope & sky color transition
    const nextAlt = Math.max(0, Math.hypot(state.pos.x, state.pos.y, state.pos.z) - EARTH_RADIUS_KM);
    state.skyFactor = clamp(1 - (nextAlt - 12) / (ATMOS_TOP_KM - 12), 0, 1);
    // Sutton-Graves inspired convective flux: sqrt(rho) * v^3 normalized for dramatic reentry below ~100 km
    const entryFlux = nextAlt < ATMOS_TOP_KM
      ? clamp((Math.sqrt(rho) * ((speedKms / 7.8) ** 3.0)) / 0.012, 0, 1.35)
      : 0;
    const targetHeat = Math.min(MAX_HEAT_C, 24 + entryFlux * 1850);
    const heatRate = targetHeat > state.heatC ? 1.8 : 0.65;
    state.heatC += (targetHeat - state.heatC) * Math.min(1, heatRate * dt);
    state.reentryPeakHeatC = Math.max(state.reentryPeakHeatC, state.heatC);
    state.plasmaIntensity = nextAlt < KARMAN_LINE_KM + 18
      ? clamp((state.heatC - 180) / 1100, 0, 1)
      : 0;
    state.reentryActive = state.plasmaIntensity > 0.08 || (nextAlt < 110 && speedKms > 2.2);

    if (state.heatC > hull.heatShieldMax * 0.72) {
      const over = (state.heatC - hull.heatShieldMax * 0.72) / 550;
      state.shieldIntegrityPct = clamp(state.shieldIntegrityPct - over * dt * 2.4, 0, 100);
    }

    if (state.reentryActive) {
      state.shakeTrauma = clamp(state.shakeTrauma + state.plasmaIntensity * dt * 1.4, 0, 0.75);
    }
    state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 1.35);

    if (nextAlt > ATMOS_TOP_KM + 15) {
      state.completedReentryCounted = false;
    }

    // Advance orbital visual phase smoothly along orbit track
    state.orbitPhaseRad = (state.orbitPhaseRad + (speedKms / Math.max(EARTH_RADIUS_KM + nextAlt, 1)) * dt * 24) % (Math.PI * 2);

    state.elements = computeOrbitalElements(state.pos, state.vel);
    return state;
  }

  function computeOperatorScore(stats = {}) {
    const missions = Math.max(0, Math.floor(Number(stats.missionsCompleted) || 0));
    const flightSec = Math.max(0, Math.floor(Number(stats.flightTimeSec) || 0));
    const reentries = Math.max(0, Math.floor(Number(stats.safeReentries) || 0));
    return Math.min(9999999, missions * 450 + reentries * 320 + Math.floor(flightSec * 1.5));
  }

  function sanitizeLeaderboardEntry(entry = {}) {
    const callsign = String(entry.callsign || 'ORBIT-OP').replace(/[^\p{L}\p{N}\-_ ]/gu, '').trim().slice(0, 24) || 'ORBIT-OP';
    const displayName = String(entry.displayName || 'Operador').trim().slice(0, 60) || 'Operador';
    const missionsCompleted = Math.max(0, Math.min(5000, Math.floor(Number(entry.missionsCompleted) || 0)));
    const flightTimeSec = Math.max(0, Math.min(50000000, Math.floor(Number(entry.flightTimeSec) || 0)));
    const safeReentries = Math.max(0, Math.min(5000, Math.floor(Number(entry.safeReentries) || 0)));
    const score = computeOperatorScore({ missionsCompleted, flightTimeSec, safeReentries });
    return {
      callsign,
      displayName,
      avatarUrl: String(entry.avatarUrl || '').slice(0, 120000),
      missionsCompleted,
      flightTimeSec,
      safeReentries,
      score,
    };
  }

  const MOON_RADIUS_RATIO = 0.2727;

  function createCockpitSystems() {
    return {
      thrustOn: true,
      boostOn: false,
      retroOn: false,
      autopilotOn: false,
      gearDown: false,
      shieldOn: true,
      lightsOn: true,
      radarMode: 'orbit', // 'orbit' | 'satellites' | 'off'
      targetBody: 'earth', // 'earth' | 'orbit' | 'moon'
      landingStage: 'cruise', // 'cruise' | 'approach' | 'descending' | 'landed'
      landingProgress: 0,
    };
  }

  function toggleCockpitSystem(sys, key) {
    if (!sys || typeof sys !== 'object') return sys;
    if (key === 'radar') {
      sys.radarMode = sys.radarMode === 'orbit' ? 'satellites' : (sys.radarMode === 'satellites' ? 'off' : 'orbit');
    } else if (key === 'boost') {
      sys.boostOn = !sys.boostOn;
      if (sys.boostOn) sys.retroOn = false;
    } else if (key === 'retro') {
      sys.retroOn = !sys.retroOn;
      if (sys.retroOn) sys.boostOn = false;
    } else if (key === 'thrust') {
      sys.thrustOn = !sys.thrustOn;
    } else if (key === 'autopilot') {
      sys.autopilotOn = !sys.autopilotOn;
    } else if (key === 'gear') {
      sys.gearDown = !sys.gearDown;
    } else if (key === 'shield') {
      sys.shieldOn = !sys.shieldOn;
    } else if (key === 'lights') {
      sys.lightsOn = !sys.lightsOn;
    }
    return sys;
  }

  const SOLAR_PLANETS = [
    { id: 'sun', name: 'Sol', radius: 18, orbitR: 0, angle: 0, color: '#fde047', accent: '#f59e0b', canLand: false, gravity: 274, hasAtmo: false },
    { id: 'mercury', name: 'Mercúrio', radius: 4.5, orbitR: 92, angle: 0.55, color: '#9ca3af', accent: '#6b7280', canLand: false, gravity: 3.7, hasAtmo: false },
    { id: 'venus', name: 'Vênus', radius: 8.6, orbitR: 138, angle: 2.35, color: '#e5c17d', accent: '#b45309', canLand: false, gravity: 8.87, hasAtmo: true, atmoColor: '#f59e0b' },
    { id: 'earth', name: 'Terra', radius: 26, orbitR: 204, angle: -1.15, color: '#38bdf8', accent: '#1d4ed8', canLand: false, gravity: 9.81, hasAtmo: true, atmoColor: '#38bdf8' },
    { id: 'moon', name: 'Lua', radius: 7.09, orbitR: 56, parent: 'earth', angle: 2.15, color: '#cbd5e1', accent: '#94a3b8', canLand: true, gravity: 1.62, hasAtmo: false },
    { id: 'mars', name: 'Marte', radius: 13.8, orbitR: 278, angle: -0.45, color: '#d96b43', accent: '#9a3412', canLand: true, gravity: 3.72, hasAtmo: true, atmoColor: '#fb923c' },
    { id: 'jupiter', name: 'Júpiter', radius: 34, orbitR: 382, angle: 0.95, color: '#d8b48a', accent: '#9a6338', canLand: false, gravity: 24.79, hasAtmo: true, atmoColor: '#fde68a' },
    { id: 'saturn', name: 'Saturno', radius: 28, orbitR: 486, angle: -2.05, color: '#e7cf96', accent: '#a16207', canLand: false, gravity: 10.44, hasAtmo: true, atmoColor: '#fef08a', hasRings: true },
    { id: 'uranus', name: 'Urano', radius: 17, orbitR: 576, angle: 1.85, color: '#7dd3fc', accent: '#0891b2', canLand: false, gravity: 8.69, hasAtmo: true, atmoColor: '#67e8f9' },
    { id: 'neptune', name: 'Netuno', radius: 16.5, orbitR: 656, angle: -0.95, color: '#3b82f6', accent: '#1e3a8a', canLand: false, gravity: 11.15, hasAtmo: true, atmoColor: '#60a5fa' },
  ];

  function getPlanetSpec(planetId) {
    return SOLAR_PLANETS.find((p) => p.id === planetId) || SOLAR_PLANETS.find((p) => p.id === 'earth');
  }

  function stepPlanetaryLanding(sys, planetId = 'moon', dtSec = 0.016) {
    if (!sys) return sys;
    const target = planetId === 'mars' ? 'mars' : 'moon';
    const dt = clamp(dtSec, 0.001, 0.1);
    if (sys.landingStage === 'approach') {
      sys.targetBody = target;
      sys.landingPlanet = target;
      sys.autopilotOn = true;
      sys.landingProgress = clamp(sys.landingProgress + dt * 0.34, 0, 1);
      if (sys.landingProgress >= 0.45) {
        sys.landingStage = 'descending';
        sys.gearDown = true;
      }
    } else if (sys.landingStage === 'descending') {
      sys.landingPlanet = target;
      sys.gearDown = true;
      sys.landingProgress = clamp(sys.landingProgress + dt * 0.3, 0, 1);
      if (sys.landingProgress >= 1) {
        sys.landingStage = 'landed';
        sys.boostOn = false;
        sys.retroOn = false;
        sys.thrustOn = false;
        sys.autopilotOn = false;
      }
    }
    return sys;
  }

  function stepLunarLanding(sys, dtSec = 0.016) {
    return stepPlanetaryLanding(sys, sys?.landingPlanet || 'moon', dtSec);
  }

  /**
   * Automatic DPR FPS governor for PC & mobile:
   * Samples frame durations and smoothly lowers/raises internal pixelRatio without changing scene content.
   */
  function createAdaptiveDprGovernor(opts = {}) {
    const minDpr = Math.max(0.65, Number(opts.minDpr ?? 0.75));
    const maxDpr = Math.max(minDpr, Number(opts.maxDpr ?? 2.0));
    let currentDpr = clamp(opts.initialDpr ?? maxDpr, minDpr, maxDpr);
    const samples = [];
    const windowSize = 18;
    let cooldown = 0;

    return {
      getDpr: () => currentDpr,
      recordFrameMs: (frameMs) => {
        const ms = clamp(frameMs, 2, 500);
        samples.push(ms);
        if (samples.length > windowSize) samples.shift();
        if (cooldown > 0) {
          cooldown -= 1;
          return currentDpr;
        }
        if (samples.length < 10) return currentDpr;
        const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
        if (avg > 28 && currentDpr > minDpr) {
          currentDpr = Math.max(minDpr, Math.round((currentDpr - 0.15) * 20) / 20);
          cooldown = 16;
        } else if (avg < 15.5 && currentDpr < maxDpr) {
          currentDpr = Math.min(maxDpr, Math.round((currentDpr + 0.1) * 20) / 20);
          cooldown = 24;
        }
        return currentDpr;
      },
    };
  }

  return {
    EARTH_RADIUS_KM,
    EARTH_MU_KM3_S2,
    ATMOS_TOP_KM,
    KARMAN_LINE_KM,
    MOON_RADIUS_RATIO,
    SOLAR_PLANETS,
    HULL_CLASSES,
    SOLAR_STYLES,
    THRUSTER_STYLES,
    COLOR_PRESETS,
    CAMERA_MODES,
    DEFAULT_SPACECRAFT_CONFIG,
    sanitizeSpacecraftConfig,
    getHullSpec,
    getThrusterSpec,
    getSolarSpec,
    getPlanetSpec,
    computeAtmosphericDensity,
    computeOrbitalElements,
    createInitialFlightState,
    stepSpacecraftPhysics,
    computeOperatorScore,
    sanitizeLeaderboardEntry,
    createCockpitSystems,
    toggleCockpitSystem,
    stepLunarLanding,
    stepPlanetaryLanding,
    createAdaptiveDprGovernor,
  };
}));
