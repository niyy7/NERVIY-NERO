(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.NexusGokuSurfaceCore = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const PLANET_ENVS = {
    moon: {
      id: 'moon',
      name: 'Lua',
      gravity: 1.62,
      skyColor: '#02050d',
      fogColor: '#060c1a',
      groundColor: '#8d929b',
      accent: '#38bdf8',
      horizonMist: 0.008,
    },
    mars: {
      id: 'mars',
      name: 'Marte',
      gravity: 3.72,
      skyColor: '#5c2a1b',
      fogColor: '#7a3b26',
      groundColor: '#b55632',
      accent: '#fb923c',
      horizonMist: 0.015,
    },
  };

  const FORM_ORDER = ['base', 'ssj', 'ui'];

  const GOKU_FORMS = {
    base: {
      id: 'base',
      label: 'Base',
      hairColor: '#11151f',
      hairEmissive: '#05080f',
      hairEmissiveIntensity: 0.12,
      eyeColor: '#111827',
      browColor: '#0f172a',
      auraColor: '#38bdf8',
      auraOpacity: 0.08,
      speedMul: 1.0,
      jumpMul: 1.0,
      hairLift: 0.0,
    },
    ssj: {
      id: 'ssj',
      label: 'Super Saiyajin',
      hairColor: '#fde047',
      hairEmissive: '#f59e0b',
      hairEmissiveIntensity: 0.45,
      eyeColor: '#0d9488',
      browColor: '#eab308',
      auraColor: '#facc15',
      auraOpacity: 0.42,
      speedMul: 1.32,
      jumpMul: 1.24,
      hairLift: 0.12,
    },
    ui: {
      id: 'ui',
      label: 'Ultra Instinct',
      hairColor: '#f1f5f9',
      hairEmissive: '#93c5fd',
      hairEmissiveIntensity: 0.52,
      eyeColor: '#cbd5e1',
      browColor: '#cbd5e1',
      auraColor: '#e0f2fe',
      auraOpacity: 0.5,
      speedMul: 1.56,
      jumpMul: 1.38,
      hairLift: 0.16,
    },
  };

  const ARENA_RADIUS = 58;

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function getPlanetEnv(planetId) {
    return planetId === 'mars' ? PLANET_ENVS.mars : PLANET_ENVS.moon;
  }

  function getFormSpec(formId) {
    return GOKU_FORMS[formId] || GOKU_FORMS.base;
  }

  function groundHeightAt(x, z, planetId = 'moon') {
    const d = Math.hypot(x, z);
    const crater1 = Math.sin(x * 0.11 + 0.6) * Math.cos(z * 0.11 - 0.4) * (planetId === 'mars' ? 0.65 : 0.42);
    const crater2 = Math.sin((x - 14) * 0.19) * Math.sin((z + 11) * 0.17) * 0.24;
    const flatPad = d < 6.5 ? 0 : Math.min(1, (d - 6.5) / 5.5);
    // Low rolling perimeter ridge (~2.4m max so it frames the horizon without towering walls)
    const rim = d > 44 ? Math.min(2.6, (d - 44) * 0.17) : 0;
    return (crater1 + crater2) * flatPad + rim;
  }

  function createGokuState(opts = {}) {
    const planet = opts.planet === 'mars' ? 'mars' : 'moon';
    return {
      planet,
      x: 0,
      y: groundHeightAt(0, 4.5, planet),
      z: 4.5,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.PI,
      grounded: true,
      flying: false,
      form: 'base',
      ki: 100,
      maxKi: 100,
      comboStep: 0,
      comboTimer: 0,
      comboResetTimer: 0,
      kameStage: 'idle', // 'idle' | 'charge' | 'fire' | 'cooldown'
      kameCharge: 0,
      kameTimer: 0,
      animPhase: 0,
      elapsedSec: 0,
    };
  }

  function cycleGokuForm(state) {
    if (!state) return 'base';
    const idx = FORM_ORDER.indexOf(state.form);
    const next = FORM_ORDER[(idx + 1) % FORM_ORDER.length];
    state.form = next;
    return next;
  }

  function toggleFlight(state) {
    if (!state) return false;
    state.flying = !state.flying;
    if (state.flying) {
      state.grounded = false;
      state.vy = Math.max(state.vy, 3.2);
    }
    return state.flying;
  }

  function triggerMeleeCombo(state) {
    if (!state || state.kameStage === 'fire') return 0;
    state.comboStep = state.comboResetTimer > 0 ? ((state.comboStep % 3) + 1) : 1;
    state.comboTimer = 0.28;
    state.comboResetTimer = 0.85;
    return state.comboStep;
  }

  function startKamehamehaCharge(state) {
    if (!state) return false;
    if (state.kameStage !== 'idle' || state.ki < 14) return false;
    state.kameStage = 'charge';
    state.kameCharge = 0.15;
    state.kameTimer = 0;
    return true;
  }

  function releaseKamehameha(state) {
    if (!state) return false;
    if (state.kameStage !== 'charge') return false;
    state.kameStage = 'fire';
    state.kameTimer = 0.85 + state.kameCharge * 0.55;
    state.ki = Math.max(0, state.ki - (18 + state.kameCharge * 22));
    return true;
  }

  function stepGokuPhysics(state, input = {}, rawDt = 0.016) {
    const dt = clamp(rawDt, 0.001, 0.08);
    const env = getPlanetEnv(state.planet);
    const form = getFormSpec(state.form);

    state.elapsedSec += dt;

    // Timers
    if (state.comboTimer > 0) state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboResetTimer > 0) {
      state.comboResetTimer = Math.max(0, state.comboResetTimer - dt);
      if (state.comboResetTimer === 0) state.comboStep = 0;
    }

    // Kamehameha state machine
    if (state.kameStage === 'charge') {
      state.kameCharge = clamp(state.kameCharge + dt * 0.95, 0, 1);
      state.ki = Math.max(0, state.ki - dt * 10);
      if (input.kameRelease) {
        releaseKamehameha(state);
      }
    } else if (state.kameStage === 'fire') {
      state.kameTimer -= dt;
      if (state.kameTimer <= 0) {
        state.kameStage = 'cooldown';
        state.kameTimer = 0.45;
      }
    } else if (state.kameStage === 'cooldown') {
      state.kameTimer -= dt;
      if (state.kameTimer <= 0) {
        state.kameStage = 'idle';
        state.kameCharge = 0;
      }
    } else {
      const regenRate = state.form === 'ui' ? 16 : (state.form === 'ssj' ? 12 : 18);
      state.ki = clamp(state.ki + regenRate * dt, 0, state.maxKi);
    }

    const moveLock = state.kameStage === 'charge' || state.kameStage === 'fire' ? 0.18 : 1.0;
    const mx = clamp(input.moveX ?? 0, -1, 1);
    const mz = clamp(input.moveZ ?? 0, -1, 1);
    const mag = Math.hypot(mx, mz);
    const sprintMul = input.sprint ? 1.55 : 1.0;
    const maxSpeed = 7.4 * form.speedMul * sprintMul * moveLock;

    const targetVx = mag > 0.05 ? (mx / Math.max(1, mag)) * maxSpeed : 0;
    const targetVz = mag > 0.05 ? (mz / Math.max(1, mag)) * maxSpeed : 0;
    const accel = state.flying ? 7.5 : 11.5;
    state.vx += (targetVx - state.vx) * Math.min(1, accel * dt);
    state.vz += (targetVz - state.vz) * Math.min(1, accel * dt);

    if (mag > 0.08) {
      const targetYaw = Math.atan2(targetVx, targetVz);
      let dYaw = targetYaw - state.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      state.yaw += dYaw * Math.min(1, 12 * dt);
      state.animPhase += dt * (7.5 + sprintMul * 4.5) * form.speedMul;
    } else {
      state.animPhase += dt * 1.4;
    }

    // Vertical physics: 3D Free Flight vs Planetary Low-Gravity Jump
    if (state.flying) {
      const up = (input.jump ? 1 : 0) - (input.descend ? 1 : 0);
      const targetVy = up * 7.8 * form.speedMul;
      state.vy += (targetVy - state.vy) * Math.min(1, 6.5 * dt);
      state.ki = Math.max(0, state.ki - dt * 1.8);
      if (state.ki <= 0.5) state.flying = false;
    } else {
      if (input.jump && state.grounded) {
        state.vy = (state.planet === 'mars' ? 6.8 : 4.9) * form.jumpMul;
        state.grounded = false;
      }
      state.vy -= env.gravity * 1.45 * dt;
    }

    state.x += state.vx * dt;
    state.y += state.vy * dt;
    state.z += state.vz * dt;

    // Keep inside playable crater basin
    const rad = Math.hypot(state.x, state.z);
    if (rad > ARENA_RADIUS) {
      const s = ARENA_RADIUS / rad;
      state.x *= s;
      state.z *= s;
    }

    const groundY = groundHeightAt(state.x, state.z, state.planet);
    if (state.y <= groundY) {
      state.y = groundY;
      state.vy = 0;
      state.grounded = true;
    } else if (state.y > groundY + 0.14) {
      state.grounded = false;
    }
    if (state.flying && state.y > groundY + 26) {
      state.y = groundY + 26;
      state.vy = Math.min(0, state.vy);
    }

    return state;
  }

  return {
    PLANET_ENVS,
    FORM_ORDER,
    GOKU_FORMS,
    ARENA_RADIUS,
    getPlanetEnv,
    getFormSpec,
    groundHeightAt,
    createGokuState,
    cycleGokuForm,
    toggleFlight,
    triggerMeleeCombo,
    startKamehamehaCharge,
    releaseKamehameha,
    stepGokuPhysics,
  };
}));
