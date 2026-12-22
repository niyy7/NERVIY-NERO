(function (root) {
  'use strict';

  const Core = root.NexusGokuSurfaceCore || null;
  let instance = null;

  function place(mesh, x, y, z) {
    mesh.position.set(x, y, z);
    return mesh;
  }

  function makeFaceCanvasTexture(THREE, formSpec) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    // Warm anime skin base with subtle shading
    const bg = ctx.createRadialGradient(128, 122, 18, 128, 128, 140);
    bg.addColorStop(0, '#ffd4b1');
    bg.addColorStop(0.75, '#f2b88d');
    bg.addColorStop(1, '#d9966b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);

    // Expressive eyebrows (sharper for SSJ/UI)
    const fierce = formSpec.id === 'ssj' || formSpec.id === 'ui';
    ctx.strokeStyle = formSpec.browColor;
    ctx.lineWidth = fierce ? 8 : 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(64, fierce ? 104 : 98);
    ctx.lineTo(112, fierce ? 116 : 107);
    ctx.moveTo(192, fierce ? 104 : 98);
    ctx.lineTo(144, fierce ? 116 : 107);
    ctx.stroke();

    // Crisp sclera & iris eyes
    for (const cx of [89, 167]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, 126, 22, fierce ? 13 : 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = formSpec.eyeColor;
      ctx.beginPath();
      ctx.ellipse(cx, 126, 11.5, fierce ? 11.5 : 13, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pupil / UI inner sheen
      ctx.fillStyle = formSpec.id === 'ui' ? '#f8fafc' : '#090b10';
      ctx.beginPath();
      ctx.arc(cx, 126, formSpec.id === 'ui' ? 5 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 5, 121, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle nose shadow
    ctx.strokeStyle = 'rgba(130,68,40,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 146);
    ctx.lineTo(132, 164);
    ctx.lineTo(124, 168);
    ctx.stroke();

    // Confident determined mouth
    ctx.strokeStyle = '#6b2e1e';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (formSpec.id === 'ui') {
      ctx.moveTo(106, 194);
      ctx.lineTo(150, 194);
    } else if (formSpec.id === 'ssj') {
      ctx.moveTo(104, 197);
      ctx.quadraticCurveTo(128, 189, 154, 194);
    } else {
      ctx.moveTo(102, 191);
      ctx.quadraticCurveTo(128, 204, 154, 190);
    }
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function buildSculptedGoku(THREE, formSpec) {
    const goku = new THREE.Group();

    const skinMat = new THREE.MeshStandardMaterial({ color: '#f3bc92', roughness: 0.62, metalness: 0.04 });
    const giOrangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.72, metalness: 0.05 });
    const giOrangeDarkMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.78, metalness: 0.04 });
    const giBlueMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.68, metalness: 0.08 });
    const bootRedMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55, metalness: 0.1 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35, metalness: 0.5 });

    const hairMat = new THREE.MeshStandardMaterial({
      color: formSpec.hairColor,
      emissive: formSpec.hairEmissive,
      emissiveIntensity: formSpec.hairEmissiveIntensity * 0.55,
      roughness: 0.62,
      metalness: 0.06,
    });

    let faceTex = makeFaceCanvasTexture(THREE, formSpec);
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.58, metalness: 0.02 });

    // Grounded legs + muscular thighs + martial boots
    const buildLeg = (side) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(side * 0.16, 0.92, 0);
      const thigh = place(new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.44, 14), giOrangeMat), 0, -0.22, 0);
      const bagFold = place(new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), giOrangeDarkMat), 0, -0.4, 0.01);
      bagFold.scale.set(1.05, 0.85, 1.0);
      const shin = place(new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.32, 12), giOrangeMat), 0, -0.54, 0);
      const boot = place(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.28, 12), giBlueMat), 0, -0.76, 0.01);
      const bootRim = place(new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.018, 8, 16), bootRedMat), 0, -0.63, 0.01);
      bootRim.rotation.x = Math.PI / 2;
      const foot = place(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.29), giBlueMat), 0, -0.89, 0.07);
      const toeCap = place(new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.05, 0.08), goldMat), 0, -0.9, 0.19);
      hipPivot.add(thigh, bagFold, shin, boot, bootRim, foot, toeCap);
      return hipPivot;
    };
    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);
    goku.add(leftLeg, rightLeg);

    // Waist / blue sash belt + twin flowing sash tails
    const waist = place(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.16, 16), giBlueMat), 0, 0.96, 0);
    const sashKnot = place(new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), giBlueMat), 0, 0.96, 0.24);
    const sashTailL = place(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.36, 0.025), giBlueMat), -0.05, 0.78, 0.25);
    sashTailL.rotation.set(0.18, 0, -0.18);
    const sashTailR = place(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.32, 0.025), giBlueMat), 0.05, 0.8, 0.25);
    sashTailR.rotation.set(0.22, 0, 0.16);
    goku.add(waist, sashKnot, sashTailL, sashTailR);

    // Sculpted V-tapered upper torso (LatheGeometry for smooth heroic anime silhouette)
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 1.0, 0);
    const torsoPts = [
      new THREE.Vector2(0.18, 0.0),
      new THREE.Vector2(0.24, 0.14),
      new THREE.Vector2(0.32, 0.36),
      new THREE.Vector2(0.34, 0.5),
      new THREE.Vector2(0.22, 0.62),
      new THREE.Vector2(0.12, 0.66),
    ];
    const torsoMesh = place(new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), giOrangeMat), 0, 0, 0);
    torsoMesh.scale.set(1.12, 1.0, 0.76);
    // Blue undershirt chest V-insert
    const innerChest = place(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.36, 12), giBlueMat), 0, 0.44, 0.13);
    innerChest.scale.set(0.95, 1.0, 0.42);
    // Turtle school gi lapels & emblem on left chest
    const lapelL = place(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.045), giOrangeDarkMat), -0.11, 0.34, 0.22);
    lapelL.rotation.z = -0.26;
    const lapelR = place(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.045), giOrangeDarkMat), 0.11, 0.34, 0.22);
    lapelR.rotation.z = 0.26;
    const kanjiDisc = place(new THREE.Mesh(new THREE.CircleGeometry(0.055, 14), new THREE.MeshBasicMaterial({ color: '#fef3c7' })), 0.15, 0.42, 0.25);
    const neck = place(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.14, 12), skinMat), 0, 0.68, 0);
    torsoGroup.add(torsoMesh, innerChest, lapelL, lapelR, kanjiDisc, neck);

    // Sculpted arms with biceps, blue wristbands & fists
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.37, 0.54, 0);
      const sleeve = place(new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), giBlueMat), 0, 0, 0);
      const bicep = place(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.28, 12), skinMat), side * 0.03, -0.18, 0);
      const forearm = place(new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.078, 0.24, 12), skinMat), side * 0.05, -0.4, 0.02);
      const band = place(new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.14, 12), giBlueMat), side * 0.05, -0.46, 0.02);
      const fist = place(new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), skinMat), side * 0.05, -0.58, 0.03);
      shoulder.add(sleeve, bicep, forearm, band, fist);
      return shoulder;
    };
    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    torsoGroup.add(leftArm, rightArm);

    // Sculpted Anime Head + Dynamic Face Canvas + Multi-Layer Spiky Goku Hair
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.88, 0.02);
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.225, 20, 18), skinMat);
    cranium.scale.set(0.95, 1.04, 0.94);
    const jaw = place(new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.16, 12), skinMat), 0, -0.16, 0.06);
    jaw.rotation.x = Math.PI;
    jaw.scale.set(1.0, 0.95, 0.72);
    const facePlate = place(new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28), faceMat), 0, -0.02, 0.205);
    const earL = place(new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat), -0.21, -0.02, 0);
    earL.scale.set(0.45, 1.15, 0.78);
    const earR = place(new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat), 0.21, -0.02, 0);
    earR.scale.set(0.45, 1.15, 0.78);

    // Hair Dome + Signature Asymmetric Goku Spikes!
    const hairGroup = new THREE.Group();
    const scalp = place(new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), hairMat), 0, 0.04, -0.03);
    scalp.scale.set(1.02, 0.92, 1.05);
    hairGroup.add(scalp);

    const spikeDefs = [
      // [x, y, z, rx, ry, rz, rad, len]
      [0.0, 0.34, -0.06, -0.25, 0, 0, 0.11, 0.38],       // top crown
      [-0.22, 0.26, -0.02, -0.1, 0, 0.78, 0.115, 0.42],  // upper left fan
      [0.24, 0.26, -0.02, -0.1, 0, -0.82, 0.115, 0.44],  // upper right fan
      [-0.31, 0.08, -0.05, 0.1, 0, 1.28, 0.11, 0.42],    // mid left iconic sweep
      [0.32, 0.09, -0.05, 0.1, 0, -1.24, 0.11, 0.4],     // mid right iconic sweep
      [-0.24, -0.08, -0.14, 0.38, 0, 1.62, 0.095, 0.34], // low left spike
      [0.24, -0.08, -0.14, 0.38, 0, -1.62, 0.095, 0.34], // low right spike
      [0.0, 0.18, -0.26, -1.15, 0, 0, 0.12, 0.4],        // rear sweep upper
      [-0.12, 0.04, -0.28, -1.35, 0, 0.45, 0.1, 0.36],   // rear left
      [0.12, 0.04, -0.28, -1.35, 0, -0.45, 0.1, 0.36],   // rear right
      // Iconic forehead bangs
      [-0.08, 0.16, 0.21, 2.38, 0, 0.26, 0.055, 0.22],
      [0.06, 0.15, 0.22, 2.32, 0, -0.18, 0.052, 0.24],
    ];
    const spikes = spikeDefs.map(([sx, sy, sz, rx, ry, rz, rad, len]) => {
      const m = place(new THREE.Mesh(new THREE.ConeGeometry(rad, len, 10), hairMat), sx, sy, sz);
      m.rotation.set(rx, ry, rz);
      hairGroup.add(m);
      return m;
    });

    headGroup.add(cranium, jaw, facePlate, earL, earR, hairGroup);
    torsoGroup.add(headGroup);
    goku.add(torsoGroup);

    // Soft vertical-gradient flame aura texture (no opaque cone washing out Goku!)
    const buildAuraFlameTex = (hex) => {
      const ac = document.createElement('canvas');
      ac.width = 128;
      ac.height = 128;
      const actx = ac.getContext('2d');
      const g = actx.createLinearGradient(0, 128, 0, 0);
      g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
      g.addColorStop(0.18, 'rgba(255,255,255,0.52)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.28)');
      g.addColorStop(0.88, 'rgba(255,255,255,0.05)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      actx.fillStyle = g;
      actx.fillRect(0, 0, 128, 128);
      // Flame wisps
      for (let wi = 0; wi < 9; wi++) {
        const wx = 8 + wi * 14;
        const wg = actx.createRadialGradient(wx, 76, 4, wx, 52, 22);
        wg.addColorStop(0, 'rgba(255,255,255,0.45)');
        wg.addColorStop(1, 'rgba(255,255,255,0)');
        actx.fillStyle = wg;
        actx.fillRect(wx - 22, 10, 44, 118);
      }
      const at = new THREE.CanvasTexture(ac);
      at.needsUpdate = true;
      return at;
    };
    const auraTex = buildAuraFlameTex(formSpec.auraColor);
    const auraMat = new THREE.MeshBasicMaterial({
      color: formSpec.auraColor,
      map: auraTex,
      transparent: true,
      opacity: formSpec.id === 'base' ? 0 : Math.min(0.46, formSpec.auraOpacity * 0.85),
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const auraShell = place(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.92, 2.75, 18, 1, true), auraMat), 0, 1.38, 0);
    auraShell.visible = formSpec.id !== 'base';

    const ringC = document.createElement('canvas');
    ringC.width = 128;
    ringC.height = 128;
    const rcCtx = ringC.getContext('2d');
    const rg = rcCtx.createRadialGradient(64, 64, 18, 64, 64, 62);
    rg.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    rg.addColorStop(0.42, 'rgba(255,255,255,0.58)');
    rg.addColorStop(0.75, 'rgba(255,255,255,0.2)');
    rg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    rcCtx.fillStyle = rg;
    rcCtx.fillRect(0, 0, 128, 128);
    const ringTex = new THREE.CanvasTexture(ringC);
    const ringMat = new THREE.MeshBasicMaterial({
      color: formSpec.auraColor,
      map: ringTex,
      transparent: true,
      opacity: formSpec.id === 'base' ? 0 : 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const auraBaseRing = place(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), ringMat), 0, 0.08, 0);
    auraBaseRing.rotation.x = -Math.PI / 2;
    auraBaseRing.visible = formSpec.id !== 'base';
    goku.add(auraShell, auraBaseRing);

    // Kamehameha Orb + Sweeping Beam + Shock Ring
    const kameGroup = new THREE.Group();
    const kameCoreMat = new THREE.MeshBasicMaterial({ color: '#f0f9ff', transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false });
    const kameGlowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
    const kameOrb = place(new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), kameGlowMat), 0, 1.32, 0.62);
    const kameOrbInner = place(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), kameCoreMat), 0, 1.32, 0.62);
    const beamLen = 28;
    const kameBeam = place(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, beamLen, 18, 1, true), kameGlowMat), 0, 1.32, 0.62 + beamLen / 2);
    kameBeam.rotation.x = Math.PI / 2;
    const kameBeamCore = place(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, beamLen, 14, 1, true), kameCoreMat), 0, 1.32, 0.62 + beamLen / 2);
    kameBeamCore.rotation.x = Math.PI / 2;
    kameGroup.add(kameOrb, kameOrbInner, kameBeam, kameBeamCore);
    kameGroup.visible = false;
    goku.add(kameGroup);

    // Round soft-glow spark sprites for SSJ/Ultra Instinct
    const sc = document.createElement('canvas');
    sc.width = 64; sc.height = 64;
    const sctx = sc.getContext('2d');
    const sg = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    sg.addColorStop(0, 'rgba(255,255,255,1)');
    sg.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 64, 64);
    const sparkTex = new THREE.CanvasTexture(sc);

    const sparkCount = 30;
    const sparkGeo = new THREE.BufferGeometry();
    const sparkPos = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      sparkPos[i * 3] = (Math.random() - 0.5) * 1.45;
      sparkPos[i * 3 + 1] = Math.random() * 2.3;
      sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 1.45;
    }
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({ color: '#fef08a', map: sparkTex, size: 0.22, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    goku.add(sparks);

    const applyForm = (nextSpec) => {
      hairMat.color.set(nextSpec.hairColor);
      hairMat.emissive.set(nextSpec.hairEmissive);
      hairMat.emissiveIntensity = nextSpec.hairEmissiveIntensity * 0.55;
      hairGroup.position.y = nextSpec.hairLift * 0.25;
      hairGroup.scale.setScalar(1 + nextSpec.hairLift * 0.36);
      const isBase = nextSpec.id === 'base';
      auraShell.visible = !isBase;
      auraBaseRing.visible = !isBase;
      auraMat.color.set(nextSpec.auraColor);
      auraMat.opacity = isBase ? 0 : (nextSpec.id === 'ui' ? 0.34 : 0.42);
      ringMat.color.set(nextSpec.auraColor);
      ringMat.opacity = isBase ? 0 : 0.38;
      sparkMat.color.set(nextSpec.id === 'ssj' ? '#fde047' : '#bae6fd');
      sparkMat.opacity = isBase ? 0 : (nextSpec.id === 'ui' ? 0.85 : 0.72);
      if (faceTex) try { faceTex.dispose(); } catch {}
      faceTex = makeFaceCanvasTexture(THREE, nextSpec);
      faceMat.map = faceTex;
      faceMat.needsUpdate = true;
    };

    return {
      group: goku,
      torsoGroup,
      headGroup,
      hairGroup,
      spikes,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      sashTailL,
      sashTailR,
      auraShell,
      auraBaseRing,
      auraMat,
      kameGroup,
      kameOrb,
      kameOrbInner,
      kameBeam,
      kameBeamCore,
      sparks,
      sparkGeo,
      applyForm,
      disposeFace: () => { if (faceTex) try { faceTex.dispose(); } catch {} },
    };
  }

  function open(opts = {}) {
    if (instance) {
      instance.closeSilent?.();
    }
    const planetId = opts.planet === 'mars' ? 'mars' : 'moon';
    const env = Core ? Core.getPlanetEnv(planetId) : { id: planetId, name: planetId === 'mars' ? 'Marte' : 'Lua', gravity: planetId === 'mars' ? 3.72 : 1.62, skyColor: planetId === 'mars' ? '#5c2a1b' : '#02050d', fogColor: planetId === 'mars' ? '#7a3b26' : '#060c1a', groundColor: planetId === 'mars' ? '#b55632' : '#8d929b', accent: planetId === 'mars' ? '#fb923c' : '#38bdf8' };
    const returnLabel = String(opts.returnLabel || 'Voltar à Nave');
    const onReturnToShip = typeof opts.onReturnToShip === 'function' ? opts.onReturnToShip : () => {};
    const onExitAll = typeof opts.onExitAll === 'function' ? opts.onExitAll : () => {};

    let state = Core ? Core.createGokuState({ planet: planetId }) : null;
    let cancelled = false;
    let animId = 0;
    let timerId = 0;
    let lastTime = 0;
    let keys = {};
    let touchJoy = { x: 0, y: 0, active: false };
    let touchJump = false;
    let touchKame = false;
    let camYaw = 0;
    let camPitch = 0.24;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let cleanupThree = null;

    const rootEl = document.createElement('div');
    rootEl.id = 'gokuSurfaceRoot';
    rootEl.className = 'ls-root goku-root';
    rootEl.setAttribute('data-testid', 'goku-surface-root');
    rootEl.innerHTML = `
      <canvas id="gokuCanvas" class="ls-canvas"></canvas>
      <header class="ls-topbar">
        <div class="ls-id">
          <strong>GOKU 3D · ${env.name.toUpperCase()}</strong>
          <small>Gravidade ${env.gravity.toFixed(2)} m/s² · Exploração Livre</small>
        </div>
        <div class="ls-stats tabular-nums">
          <div><small>FORMA</small><strong id="gkFormLabel">Base</strong></div>
          <div><small>KI</small><strong id="gkKiLabel">100%</strong></div>
          <div><small>MODO</small><strong id="gkFlightLabel">SOLO</strong></div>
        </div>
        <div class="ls-top-actions">
          <button type="button" class="sc-top-btn" id="gkReturnShipBtn">${returnLabel}</button>
          <button type="button" class="sc-top-btn sc-btn-exit" id="gkExitBtn">Sair</button>
        </div>
      </header>

      <div class="ls-action-bar">
        <button type="button" class="ls-act-btn ls-act-gold" id="gkTransformBtn"><span>E</span> Transformar</button>
        <button type="button" class="ls-act-btn" id="gkFlyBtn"><span>V</span> Voar</button>
        <button type="button" class="ls-act-btn" id="gkComboBtn"><span>J</span> Combo</button>
        <button type="button" class="ls-act-btn ls-act-cyan" id="gkKameBtn"><span>K</span> Kamehameha</button>
        <button type="button" class="ls-act-btn" id="gkJumpBtn"><span>ESPAÇO</span> Pular</button>
      </div>
      <div class="ls-hint">WASD mover · Shift correr · Espaço pular/subir · J combo · K segurar Kamehameha · E transformar (SSJ/UI) · V voar</div>

      <div class="ls-mobile-controls">
        <div class="sc-joystick" id="gkJoystick"><div class="sc-joystick-ring"></div><div class="sc-joystick-knob" id="gkJoyKnob"></div></div>
        <div class="ls-touch-btns">
          <button type="button" class="sc-touch-btn ls-act-gold" id="gkTouchTransform">FORM</button>
          <button type="button" class="sc-touch-btn" id="gkTouchFly">VOAR</button>
          <button type="button" class="sc-touch-btn" id="gkTouchCombo">COMBO</button>
          <button type="button" class="sc-touch-btn ls-act-cyan" id="gkTouchKame">KAMEHA</button>
          <button type="button" class="sc-touch-btn" id="gkTouchJump">PULO</button>
        </div>
      </div>
    `;
    document.body.appendChild(rootEl);

    let gokuRig = null;
    const syncHud = () => {
      if (!state || !Core) return;
      const spec = Core.getFormSpec(state.form);
      const formEl = rootEl.querySelector('#gkFormLabel');
      if (formEl) {
        formEl.textContent = spec.label;
        formEl.style.color = spec.id === 'ssj' ? '#fde047' : (spec.id === 'ui' ? '#e0f2fe' : '#f8fafc');
      }
      const kiEl = rootEl.querySelector('#gkKiLabel');
      if (kiEl) kiEl.textContent = `${Math.round(state.ki)}%`;
      const flEl = rootEl.querySelector('#gkFlightLabel');
      if (flEl) flEl.textContent = state.flying ? 'VOANDO' : (state.grounded ? 'SOLO' : 'NO AR');
    };

    const doTransform = () => {
      if (!state || !Core) return;
      const next = Core.cycleGokuForm(state);
      gokuRig?.applyForm(Core.getFormSpec(next));
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      syncHud();
    };
    const doFly = () => {
      if (!state || !Core) return;
      Core.toggleFlight(state);
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      syncHud();
    };
    const doCombo = () => {
      if (!state || !Core) return;
      Core.triggerMeleeCombo(state);
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
    };

    const onKeyDown = (e) => {
      if (cancelled) return;
      const k = e.key.toLowerCase();
      if (!keys[k]) {
        if (k === 'e') doTransform();
        else if (k === 'v') doFly();
        else if (k === 'j') doCombo();
        else if (k === 'k' && state && Core) Core.startKamehamehaCharge(state);
        else if (k === 'f' || k === 'escape') { e.preventDefault(); close(true); return; }
      }
      keys[k] = true;
    };
    const onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      keys[k] = false;
      if (k === 'k' && state && Core) Core.releaseKamehameha(state);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    rootEl.querySelector('#gkReturnShipBtn')?.addEventListener('click', () => close(true));
    rootEl.querySelector('#gkExitBtn')?.addEventListener('click', () => close(false));
    rootEl.querySelector('#gkTransformBtn')?.addEventListener('click', doTransform);
    rootEl.querySelector('#gkTouchTransform')?.addEventListener('click', doTransform);
    rootEl.querySelector('#gkFlyBtn')?.addEventListener('click', doFly);
    rootEl.querySelector('#gkTouchFly')?.addEventListener('click', doFly);
    rootEl.querySelector('#gkComboBtn')?.addEventListener('click', doCombo);
    rootEl.querySelector('#gkTouchCombo')?.addEventListener('click', doCombo);

    const bindHoldBtn = (sel, downFn, upFn) => {
      const el = rootEl.querySelector(sel);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); downFn(); });
      el.addEventListener('pointerup', upFn);
      el.addEventListener('pointercancel', upFn);
      el.addEventListener('pointerleave', upFn);
    };
    bindHoldBtn('#gkJumpBtn', () => { touchJump = true; }, () => { touchJump = false; });
    bindHoldBtn('#gkTouchJump', () => { touchJump = true; }, () => { touchJump = false; });
    bindHoldBtn('#gkKameBtn', () => { touchKame = true; if (state && Core) Core.startKamehamehaCharge(state); }, () => { touchKame = false; if (state && Core) Core.releaseKamehameha(state); });
    bindHoldBtn('#gkTouchKame', () => { touchKame = true; if (state && Core) Core.startKamehamehaCharge(state); }, () => { touchKame = false; if (state && Core) Core.releaseKamehameha(state); });

    const joyEl = rootEl.querySelector('#gkJoystick');
    const knobEl = rootEl.querySelector('#gkJoyKnob');
    if (joyEl && knobEl) {
      let pid = null;
      const maxR = 36;
      const setJoy = (cx, cy) => {
        const r = joyEl.getBoundingClientRect();
        let dx = cx - (r.left + r.width / 2);
        let dy = cy - (r.top + r.height / 2);
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
        knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
        touchJoy.x = dx / maxR;
        touchJoy.y = dy / maxR;
      };
      joyEl.addEventListener('pointerdown', (e) => { e.preventDefault(); pid = e.pointerId; touchJoy.active = true; joyEl.setPointerCapture?.(pid); setJoy(e.clientX, e.clientY); });
      joyEl.addEventListener('pointermove', (e) => { if (touchJoy.active && e.pointerId === pid) setJoy(e.clientX, e.clientY); });
      const end = () => { touchJoy.active = false; touchJoy.x = 0; touchJoy.y = 0; knobEl.style.transform = 'translate(0px, 0px)'; };
      joyEl.addEventListener('pointerup', end);
      joyEl.addEventListener('pointercancel', end);
    }

    const canvas = rootEl.querySelector('#gokuCanvas');
    canvas?.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
    const onPointerMove = (e) => {
      if (!dragging || cancelled) return;
      camYaw -= (e.clientX - lastX) * 0.007;
      camPitch = Math.max(0.05, Math.min(0.75, camPitch + (e.clientY - lastY) * 0.005));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerUp = () => { dragging = false; };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    function close(returnToShip = true, silent = false) {
      if (cancelled) return;
      cancelled = true;
      if (animId) cancelAnimationFrame(animId);
      if (timerId) clearTimeout(timerId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (cleanupThree) cleanupThree();
      if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
      instance = null;
      if (!silent) {
        if (returnToShip) onReturnToShip();
        else onExitAll();
      }
    }

    (async () => {
      try {
        const THREE = await import('/vendor/three/three.module.js');
        if (cancelled) return;

        let isSoftHint = Boolean(navigator.webdriver);
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isSoftHint, preserveDrawingBuffer: isSoftHint, powerPreference: 'high-performance' });
        const gl = renderer.getContext();
        const ext = gl?.getExtension?.('WEBGL_debug_renderer_info');
        const gStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
        const isSoft = isSoftHint || /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gStr);

        renderer.setPixelRatio(isSoft ? 0.85 : Math.min(window.devicePixelRatio || 1, 1.8));
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(env.skyColor);
        scene.fog = new THREE.FogExp2(env.fogColor, env.horizonMist);

        const camera = new THREE.PerspectiveCamera(56, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 320);

        scene.add(new THREE.HemisphereLight(planetId === 'mars' ? '#ffd7ba' : '#bcd9ff', planetId === 'mars' ? '#5e2b1c' : '#1b2230', 1.15));
        const keyLight = new THREE.DirectionalLight(planetId === 'mars' ? '#ffe0b8' : '#fff8ec', 2.35);
        keyLight.position.set(18, 28, 16);
        scene.add(keyLight);
        const rimLight = new THREE.DirectionalLight(env.accent, 0.9);
        rimLight.position.set(-16, 10, -18);
        scene.add(rimLight);

        // Starfield dome (dimmer on Mars dusty atmosphere, crisp on Moon)
        const sCount = isSoft ? 280 : 900;
        const sGeo = new THREE.BufferGeometry();
        const sPos = new Float32Array(sCount * 3);
        for (let i = 0; i < sCount; i++) {
          const r = 135 + Math.random() * 65;
          const th = Math.random() * Math.PI * 2;
          const ph = Math.acos(Math.random());
          sPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
          sPos[i * 3 + 1] = Math.abs(r * Math.cos(ph)) + 6;
          sPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
        }
        sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
        scene.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: '#f8fafc', size: 0.9, transparent: true, opacity: planetId === 'mars' ? 0.35 : 0.92 })));

        // Ground plane sculpted via deterministic groundHeightAt(x, z, planetId)
        const gSegs = isSoft ? 36 : 72;
        const gGeo = new THREE.PlaneGeometry(132, 132, gSegs, gSegs);
        gGeo.rotateX(-Math.PI / 2);
        const gPos = gGeo.attributes.position;
        for (let i = 0; i < gPos.count; i++) {
          const vx = gPos.getX(i);
          const vz = gPos.getZ(i);
          gPos.setY(i, Core ? Core.groundHeightAt(vx, vz, planetId) : 0);
        }
        gGeo.computeVertexNormals();
        const groundMat = new THREE.MeshStandardMaterial({ color: env.groundColor, roughness: 0.94, metalness: 0.03 });
        const groundMesh = new THREE.Mesh(gGeo, groundMat);
        scene.add(groundMesh);

        const loader = new THREE.TextureLoader();
        const loadedTexs = [];
        if (planetId === 'moon') {
          loader.load('/assets/space/moon-color.jpg', (tex) => {
            if (cancelled) { tex.dispose(); return; }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(5, 5);
            groundMat.map = tex;
            groundMat.bumpMap = tex;
            groundMat.bumpScale = 0.08;
            groundMat.needsUpdate = true;
            loadedTexs.push(tex);
          });
          // Sunlit Earth hanging in the lunar sky!
          const skyEarth = new THREE.Mesh(new THREE.SphereGeometry(14, 28, 24), new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.32, roughness: 0.72 }));
          skyEarth.position.set(-28, 34, -84);
          scene.add(skyEarth);
          loader.load('/assets/space/earth-day.jpg', (tex) => {
            if (cancelled) { tex.dispose(); return; }
            tex.colorSpace = THREE.SRGBColorSpace;
            skyEarth.material.map = tex;
            skyEarth.material.color.set('#ffffff');
            skyEarth.material.needsUpdate = true;
            loadedTexs.push(tex);
          });
        } else {
          // Mars: seamless red-ochre crater/dune canvas texture + bump map + Phobos + scattered basalt rocks
          const mc = document.createElement('canvas');
          mc.width = 512; mc.height = 512;
          const mctx = mc.getContext('2d');
          mctx.fillStyle = '#a84f2b';
          mctx.fillRect(0, 0, 512, 512);
          const drawWrapped = (fn) => {
            for (const ox of [-512, 0, 512]) {
              for (const oy of [-512, 0, 512]) fn(ox, oy);
            }
          };
          for (let ri = 0; ri < 95; ri++) {
            const rx = Math.random() * 512;
            const ry = Math.random() * 512;
            const rr = 14 + Math.random() * 34;
            const col = ri % 2 === 0 ? 'rgba(84,32,14,0.22)' : 'rgba(218,124,62,0.18)';
            drawWrapped((ox, oy) => {
              const g = mctx.createRadialGradient(rx + ox, ry + oy, 2, rx + ox, ry + oy, rr);
              g.addColorStop(0, col);
              g.addColorStop(1, 'rgba(168,79,43,0)');
              mctx.fillStyle = g;
              mctx.beginPath();
              mctx.arc(rx + ox, ry + oy, rr, 0, Math.PI * 2);
              mctx.fill();
            });
          }
          const mTex = new THREE.CanvasTexture(mc);
          mTex.colorSpace = THREE.SRGBColorSpace;
          mTex.wrapS = mTex.wrapT = THREE.RepeatWrapping;
          mTex.repeat.set(5, 5);
          groundMat.map = mTex;
          groundMat.bumpMap = mTex;
          groundMat.bumpScale = 0.08;
          groundMat.color.set('#ffffff');
          groundMat.needsUpdate = true;
          loadedTexs.push(mTex);

          const phobos = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 1), new THREE.MeshStandardMaterial({ color: '#a89f91', roughness: 0.95 }));
          phobos.position.set(24, 30, -76);
          scene.add(phobos);

          const rockMat = new THREE.MeshStandardMaterial({ color: '#6b321e', roughness: 0.94 });
          for (let bi = 0; bi < 14; bi++) {
            const ang = (bi / 14) * Math.PI * 2 + 0.3;
            const dist = 11 + (bi % 4) * 5.2;
            const rx = Math.cos(ang) * dist;
            const rz = Math.sin(ang) * dist;
            if (Math.hypot(rx + 7.5, rz + 9) < 5.5) continue; // keep landing pad clear of rocks
            const rs = 0.42 + (bi % 3) * 0.34;
            const rock = place(new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat), rx, (Core ? Core.groundHeightAt(rx, rz, planetId) : 0) + rs * 0.42, rz);
            rock.scale.set(1.22, 0.68, 1.04);
            scene.add(rock);
          }
        }

        // Detailed Landed Spacecraft with nose cone, canopy, delta wings, thruster & 4 landing legs
        const shipPad = new THREE.Group();
        const hullMat = new THREE.MeshStandardMaterial({ color: '#e2ebf5', metalness: 0.72, roughness: 0.28 });
        const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.65, roughness: 0.36 });
        const canopyMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', metalness: 0.85, roughness: 0.14, emissive: '#0369a1', emissiveIntensity: 0.35 });
        const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 1.18, 3.6, 16), hullMat);
        hull.rotation.x = Math.PI / 2;
        const nose = place(new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.75, 16), hullMat), 0, 0, -2.65);
        nose.rotation.x = -Math.PI / 2;
        const canopy = place(new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), canopyMat), 0, 0.56, -0.9);
        canopy.scale.set(0.85, 0.65, 1.65);
        const wingL = place(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 1.75), darkMat), 0, -0.15, 0.6);
        const tailFin = place(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 1.25), darkMat), 0, 0.85, 1.45);
        const thruster = place(new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.88, 0.65, 14), darkMat), 0, 0, 2.08);
        thruster.rotation.x = Math.PI / 2;
        shipPad.add(hull, nose, canopy, wingL, tailFin, thruster);
        for (const [lx, lz] of [[-1.15, -0.75], [1.15, -0.75], [-1.3, 1.1], [1.3, 1.1]]) {
          const leg = place(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.55, 8), darkMat), lx, -0.82, lz);
          leg.rotation.z = lx < 0 ? -0.34 : 0.34;
          const padFoot = place(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 10), darkMat), lx * 1.2, -1.48, lz);
          shipPad.add(leg, padFoot);
        }
        shipPad.position.set(-7.5, (Core ? Core.groundHeightAt(-7.5, -9, planetId) : 0) + 1.5, -9);
        shipPad.rotation.y = 0.72;
        scene.add(shipPad);

        // Sculpted 3D Goku!
        gokuRig = buildSculptedGoku(THREE, Core ? Core.getFormSpec(state.form) : { hairColor: '#11151f', hairEmissive: '#000', hairEmissiveIntensity: 0, eyeColor: '#111', browColor: '#111', auraColor: '#38bdf8', auraOpacity: 0.1, hairLift: 0 });
        scene.add(gokuRig.group);

        const onResize = () => {
          camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
          camera.updateProjectionMatrix();
          renderer.setSize(window.innerWidth, window.innerHeight, false);
        };
        window.addEventListener('resize', onResize);

        cleanupThree = () => {
          window.removeEventListener('resize', onResize);
          gokuRig?.disposeFace?.();
          loadedTexs.forEach((t) => { try { t.dispose(); } catch {} });
          scene.traverse((o) => {
            if (o.geometry) try { o.geometry.dispose(); } catch {}
            if (o.material) try { o.material.dispose(); } catch {}
          });
          try { renderer.dispose(); } catch {}
        };

        const frame = (now) => {
          if (cancelled) return;
          if (!lastTime) lastTime = now;
          const dt = Math.min(0.06, Math.max(0.008, (now - lastTime) / 1000));
          lastTime = now;

          if (state && Core) {
            const rawX = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0) + touchJoy.x;
            const rawZ = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0) + touchJoy.y;
            // Camera-relative movement direction
            const cosY = Math.cos(camYaw);
            const sinY = Math.sin(camYaw);
            const moveX = rawX * cosY + rawZ * sinY;
            const moveZ = -rawX * sinY + rawZ * cosY;

            Core.stepGokuPhysics(state, {
              moveX,
              moveZ,
              jump: Boolean(keys[' '] || touchJump),
              descend: Boolean(keys['c'] || keys['control']),
              sprint: Boolean(keys['shift']),
              kameRelease: !keys['k'] && !touchKame && state.kameStage === 'charge' ? false : false,
            }, dt);

            gokuRig.group.position.set(state.x, state.y, state.z);
            gokuRig.group.rotation.y = state.yaw;

            // Animate walk/flight/combo/kamehameha pose
            const speed = Math.hypot(state.vx, state.vz);
            const moving = speed > 0.35;
            const swing = moving ? Math.sin(state.animPhase) * 0.65 : Math.sin(state.animPhase) * 0.05;
            gokuRig.leftLeg.rotation.x = state.flying ? 0.32 : swing;
            gokuRig.rightLeg.rotation.x = state.flying ? 0.14 : -swing;
            gokuRig.torsoGroup.rotation.x = state.flying && moving ? 0.38 : 0;

            if (state.kameStage === 'charge') {
              // Classic cupped-hands side pose charging Kamehameha!
              gokuRig.leftArm.rotation.set(-0.9, -0.55, 0.2);
              gokuRig.rightArm.rotation.set(-0.9, 0.55, -0.2);
              gokuRig.kameGroup.visible = true;
              const s = 0.45 + state.kameCharge * 1.1;
              gokuRig.kameOrb.position.set(0, 1.18, 0.46);
              gokuRig.kameOrbInner.position.set(0, 1.18, 0.46);
              gokuRig.kameOrb.scale.setScalar(s);
              gokuRig.kameOrbInner.scale.setScalar(s * 0.9);
              gokuRig.kameBeam.visible = false;
              gokuRig.kameBeamCore.visible = false;
            } else if (state.kameStage === 'fire') {
              gokuRig.leftArm.rotation.set(-1.52, 0.12, 0);
              gokuRig.rightArm.rotation.set(-1.52, -0.12, 0);
              gokuRig.kameGroup.visible = true;
              gokuRig.kameBeam.visible = true;
              gokuRig.kameBeamCore.visible = true;
              const pulse = 0.9 + Math.sin(now * 0.06) * 0.22;
              gokuRig.kameBeam.scale.set(pulse, 1, pulse);
              gokuRig.kameBeamCore.scale.set(pulse * 0.85, 1, pulse * 0.85);
            } else {
              gokuRig.kameGroup.visible = false;
              if (state.comboTimer > 0) {
                const punch = Math.sin((state.comboTimer / 0.28) * Math.PI);
                if (state.comboStep % 2 === 1) {
                  gokuRig.rightArm.rotation.set(-1.65 * punch, 0, -0.15);
                  gokuRig.leftArm.rotation.set(0.3 * punch, 0, 0.1);
                } else {
                  gokuRig.leftArm.rotation.set(-1.72 * punch, 0, 0.15);
                  gokuRig.rightArm.rotation.set(0.35 * punch, 0, -0.1);
                }
              } else {
                gokuRig.leftArm.rotation.set(-swing * 0.85, 0, 0.12);
                gokuRig.rightArm.rotation.set(swing * 0.85, 0, -0.12);
              }
            }

            // Animate sash tails & aura pulse
            gokuRig.sashTailL.rotation.z = -0.18 + Math.sin(now * 0.005) * 0.08;
            gokuRig.sashTailR.rotation.z = 0.16 - Math.sin(now * 0.0055) * 0.09;
            const auraPulse = 0.92 + Math.sin(now * 0.014) * 0.12;
            gokuRig.auraShell.scale.set(auraPulse, 0.96 + Math.sin(now * 0.016) * 0.08, auraPulse);
            gokuRig.auraShell.rotation.y += dt * 1.4;
            if (state.form !== 'base') {
              gokuRig.auraMat.opacity = (state.form === 'ui' ? 0.32 : 0.4) * (state.kameStage === 'fire' ? 1.35 : 1.0);
              const pArr = gokuRig.sparkGeo.attributes.position.array;
              for (let i = 0; i < pArr.length; i += 3) {
                pArr[i + 1] += dt * (state.form === 'ui' ? 1.15 : 2.3);
                if (pArr[i + 1] > 2.4) pArr[i + 1] = 0.1;
              }
              gokuRig.sparkGeo.attributes.position.needsUpdate = true;
            }

            // Smooth chase camera (angles to dramatic 3/4 side along -Z beam vector during Kamehameha!)
            const shake = state.kameStage === 'fire' ? 0.08 : 0;
            const camDist = state.kameStage === 'fire' ? 7.6 : 5.4;
            const yawView = state.kameStage === 'fire' ? camYaw + 0.92 : camYaw;
            const fwdX = Math.sin(state.yaw) * (state.kameStage === 'fire' ? 2.8 : 0);
            const fwdZ = Math.cos(state.yaw) * (state.kameStage === 'fire' ? 2.8 : 0);
            camera.position.set(
              state.x + Math.sin(yawView) * Math.cos(camPitch) * camDist + (Math.random() - 0.5) * shake,
              state.y + 2.0 + Math.sin(camPitch) * camDist * 0.56,
              state.z + Math.cos(yawView) * Math.cos(camPitch) * camDist
            );
            camera.lookAt(state.x + fwdX, state.y + 1.38, state.z + fwdZ);
            syncHud();
          }

          renderer.render(scene, camera);
          if (isSoft) {
            timerId = setTimeout(() => { animId = requestAnimationFrame(frame); }, 180);
          } else {
            animId = requestAnimationFrame(frame);
          }
        };

        animId = requestAnimationFrame(frame);
      } catch (err) {
        console.warn('Goku Surface WebGL fallback:', err?.message || err);
      }
    })();

    instance = {
      close,
      closeSilent: () => close(false, true),
      setForm: (formId) => {
        if (!state || !Core || !Core.GOKU_FORMS[formId]) return;
        state.form = formId;
        gokuRig?.applyForm(Core.getFormSpec(formId));
        syncHud();
      },
      fireKamehameha: () => {
        if (!state || !Core) return;
        Core.startKamehamehaCharge(state);
        state.kameCharge = 0.9;
        Core.releaseKamehameha(state);
        syncHud();
      },
    };
  }

  const api = {
    open,
    close: (ret = true) => instance?.close?.(ret),
    isOpen: () => Boolean(instance),
    setForm: (f) => instance?.setForm?.(f),
    fireKamehameha: () => instance?.fireKamehameha?.(),
  };

  root.NexusGokuSurfaceMode = api;
}(window));
