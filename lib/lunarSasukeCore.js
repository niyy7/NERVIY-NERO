(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.NexusLunarSasukeCore = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const LUNAR_GRAVITY_MS2 = 1.62;
  const WORLD_RADIUS = 58;
  const WALK_SPEED = 6.2;
  const RUN_SPEED = 10.4;
  const SHARINGAN_SPEED_MUL = 1.28;
  const JUMP_VELOCITY = 6.8; // Feels lofty & buoyant under 1.62 m/s² (visual scale ~4.2 m/s²)
  const GRAVITY_VISUAL = 9.2 * (LUNAR_GRAVITY_MS2 / 9.81) * 2.9; // ~4.41 m/s² snappy lunar arc

  // Deterministic crater descriptors so lunar height is continuous across ship landing & character feet
  const LUNAR_CRATERS = [
    { x: 14, z: -12, r: 9.5, d: 1.35 },
    { x: -16, z: -18, r: 12.0, d: 1.85 },
    { x: -24, z: 10, r: 8.5, d: 1.15 },
    { x: 26, z: 16, r: 10.5, d: 1.45 },
    { x: 2, z: -32, r: 14.0, d: 2.05 },
    { x: -6, z: 24, r: 7.5, d: 0.95 },
    { x: 34, z: -6, r: 11.5, d: 1.6 },
    { x: -34, z: -4, r: 10.0, d: 1.3 },
  ];

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  /**
   * Smooth deterministic lunar terrain height (m) at world coordinates (x, z).
   * Keeps landing pad around (0, 0) flat so parked spacecraft never clips or tilts awkwardly.
   */
  function groundHeightAt(x, z) {
    const rCenter = Math.hypot(x, z);
    const padFlatten = rCenter < 6.5 ? 0 : Math.min(1, (rCenter - 6.5) / 6.0);

    // Gentle rolling lunar mare dunes
    let h = Math.sin(x * 0.095) * Math.cos(z * 0.088) * 0.55
      + Math.sin(x * 0.042 - z * 0.055) * 0.72
      + Math.cos((x + z) * 0.17) * 0.14;

    // Bowl-shaped craters with raised rims
    for (let i = 0; i < LUNAR_CRATERS.length; i++) {
      const c = LUNAR_CRATERS[i];
      const d = Math.hypot(x - c.x, z - c.z) / c.r;
      if (d < 1.35) {
        if (d < 1.0) {
          h -= c.d * (1 - d * d) * 0.75;
        }
        const rimDist = (d - 1.0) / 0.28;
        h += c.d * 0.34 * Math.exp(-(rimDist * rimDist));
      }
    }

    // Perimeter rim hills enclosing horizon gently without blocking the starry sky or Earth
    if (rCenter > WORLD_RADIUS - 12) {
      const k = Math.min(1, (rCenter - (WORLD_RADIUS - 12)) / 24);
      const ang = Math.atan2(z, x);
      h += k * k * (2.2 + 0.9 * Math.sin(ang * 5));
    }

    return h * padFlatten;
  }

  function createSasukeState(opts = {}) {
    const x = Number(opts.x ?? 0);
    const z = Number(opts.z ?? 6.2);
    const y = groundHeightAt(x, z);
    return {
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Number(opts.yaw ?? Math.PI), // Faces forward toward Earth/horizon vista
      grounded: true,
      moving: false,
      sprinting: false,
      speed: 0,
      sharinganActive: false,
      sharinganEnergy: 100,
      attackTimer: 0,
      attackDuration: 0.34,
      attackCooldown: 0,
      comboIndex: 0, // 0, 1, 2
      slashFlash: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      gaitPhase: 0,
      squashY: 1,
      stepCount: 0,
    };
  }

  function triggerSasukeAttack(state) {
    if (!state || state.attackCooldown > 0.02) return false;
    state.comboIndex = (state.comboIndex % 3) + 1;
    state.attackDuration = state.comboIndex === 3 ? 0.42 : 0.30;
    state.attackTimer = state.attackDuration;
    state.attackCooldown = state.comboIndex === 3 ? 0.40 : 0.24;
    state.slashFlash = 1.0;
    return true;
  }

  function toggleSasukeSharingan(state) {
    if (!state) return false;
    if (state.sharinganActive) {
      state.sharinganActive = false;
      return false;
    }
    if (state.sharinganEnergy >= 12) {
      state.sharinganActive = true;
      return true;
    }
    return false;
  }

  /**
   * Steps 3rd-person Sasuke physics & combat state under low lunar gravity.
   * input: { moveX, moveZ, sprint, jumpPressed, jumpHeld, attackPressed, sharinganPressed }
   */
  function stepSasukePhysics(state, input = {}, rawDt = 0.016) {
    const dt = clamp(rawDt, 0.001, 0.05);
    const moveX = clamp(input.moveX ?? 0, -1, 1);
    const moveZ = clamp(input.moveZ ?? 0, -1, 1);
    const moveMag = Math.hypot(moveX, moveZ);

    if (input.sharinganPressed) toggleSasukeSharingan(state);
    if (input.attackPressed) triggerSasukeAttack(state);

    // Sharingan energy drain / regen
    if (state.sharinganActive) {
      state.sharinganEnergy = clamp(state.sharinganEnergy - dt * 4.5, 0, 100);
      if (state.sharinganEnergy <= 0.5) state.sharinganActive = false;
    } else {
      state.sharinganEnergy = clamp(state.sharinganEnergy + dt * 9.0, 0, 100);
    }

    // Attack & slash timers
    state.attackTimer = Math.max(0, state.attackTimer - dt);
    state.attackCooldown = Math.max(0, state.attackCooldown - dt);
    state.slashFlash = Math.max(0, state.slashFlash - dt * 3.8);

    // Coyote & jump buffer
    if (state.grounded) state.coyoteTimer = 0.11;
    else state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);

    if (input.jumpPressed) state.jumpBufferTimer = 0.12;
    else state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);

    if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
      state.vy = JUMP_VELOCITY * (state.sharinganActive ? 1.12 : 1.0);
      state.grounded = false;
      state.coyoteTimer = 0;
      state.jumpBufferTimer = 0;
      state.squashY = 1.22;
    } else if (!input.jumpHeld && state.vy > 2.2 && !state.grounded) {
      state.vy *= 0.92; // Gentle variable jump cut
    }

    // Target velocity on XZ plane
    const baseSpd = input.sprint ? RUN_SPEED : WALK_SPEED;
    const speedMul = state.sharinganActive ? SHARINGAN_SPEED_MUL : 1.0;
    const attackSlow = state.attackTimer > 0 ? 0.55 : 1.0;
    const maxSpd = baseSpd * speedMul * attackSlow;
    const dirX = moveMag > 0.01 ? moveX / Math.max(1, moveMag) : 0;
    const dirZ = moveMag > 0.01 ? moveZ / Math.max(1, moveMag) : 0;

    const accelRate = state.grounded ? 12 : 4.2;
    state.vx += (dirX * maxSpd - state.vx) * Math.min(1, accelRate * dt);
    state.vz += (dirZ * maxSpd - state.vz) * Math.min(1, accelRate * dt);

    state.x += state.vx * dt;
    state.z += state.vz * dt;

    // Soft circular boundary keeps Sasuke inside visible crater rim
    const r = Math.hypot(state.x, state.z);
    if (r > WORLD_RADIUS - 4) {
      const s = (WORLD_RADIUS - 4) / r;
      state.x *= s;
      state.z *= s;
    }

    // Gravity & ground clamping
    state.vy -= GRAVITY_VISUAL * dt;
    state.y += state.vy * dt;

    const groundY = groundHeightAt(state.x, state.z);
    if (state.y <= groundY) {
      if (!state.grounded && state.vy < -2.4) {
        state.squashY = 0.78;
      }
      state.y = groundY;
      state.vy = 0;
      state.grounded = true;
    } else {
      state.grounded = false;
    }

    // Smooth squash/stretch return
    state.squashY += (1 - state.squashY) * Math.min(1, 10 * dt);

    // Facing yaw follows movement smoothly
    const curSpd = Math.hypot(state.vx, state.vz);
    state.speed = curSpd;
    state.moving = curSpd > 0.25;
    state.sprinting = Boolean(input.sprint && state.moving);
    if (curSpd > 0.35) {
      const targetYaw = Math.atan2(state.vx, state.vz);
      let diff = targetYaw - state.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      state.yaw += diff * Math.min(1, 14 * dt);
    }

    if (state.grounded && curSpd > 0.3) {
      const prevPhase = state.gaitPhase;
      state.gaitPhase += curSpd * dt * 1.45;
      if (Math.floor(state.gaitPhase / Math.PI) > Math.floor(prevPhase / Math.PI)) {
        state.stepCount += 1;
      }
    }

    return state;
  }

  return {
    LUNAR_GRAVITY_MS2,
    WORLD_RADIUS,
    LUNAR_CRATERS,
    groundHeightAt,
    createSasukeState,
    triggerSasukeAttack,
    toggleSasukeSharingan,
    stepSasukePhysics,
  };
}));
