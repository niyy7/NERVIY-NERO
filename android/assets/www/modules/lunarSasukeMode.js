(function (root) {
  let instance = null;

  function makeRegolithTextures(THREE, isSoft) {
    const sz = isSoft ? 256 : 512;
    const colC = document.createElement('canvas');
    colC.width = sz; colC.height = sz;
    const ctx = colC.getContext('2d');
    ctx.fillStyle = '#737982';
    ctx.fillRect(0, 0, sz, sz);
    const bumpC = document.createElement('canvas');
    bumpC.width = sz; bumpC.height = sz;
    const bctx = bumpC.getContext('2d');
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, sz, sz);

    // Fine dust grain + micro-craters
    for (let i = 0; i < (isSoft ? 1800 : 5200); i++) {
      const x = Math.random() * sz;
      const y = Math.random() * sz;
      const r = 0.8 + Math.random() * 2.4;
      const v = 90 + Math.floor(Math.random() * 58);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, r, r);
      const bv = 100 + Math.floor(Math.random() * 64);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, r, r);
    }
    for (let i = 0; i < 42; i++) {
      const cx = Math.random() * sz;
      const cy = Math.random() * sz;
      const cr = 5 + Math.random() * 22;
      const g = ctx.createRadialGradient(cx, cy, cr * 0.15, cx, cy, cr);
      g.addColorStop(0, 'rgba(65,69,76,0.65)');
      g.addColorStop(0.75, 'rgba(92,96,104,0.35)');
      g.addColorStop(0.9, 'rgba(165,172,182,0.45)');
      g.addColorStop(1, 'rgba(120,125,132,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();

      const bg = bctx.createRadialGradient(cx, cy, cr * 0.15, cx, cy, cr);
      bg.addColorStop(0, 'rgba(55,55,55,0.85)');
      bg.addColorStop(0.85, 'rgba(205,205,205,0.6)');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      bctx.fillStyle = bg;
      bctx.beginPath(); bctx.arc(cx, cy, cr, 0, Math.PI * 2); bctx.fill();
    }

    const colTex = new THREE.CanvasTexture(colC);
    colTex.colorSpace = THREE.SRGBColorSpace;
    colTex.wrapS = colTex.wrapT = THREE.RepeatWrapping;
    colTex.repeat.set(14, 14);
    const bumpTex = new THREE.CanvasTexture(bumpC);
    bumpTex.colorSpace = THREE.NoColorSpace;
    bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.repeat.set(14, 14);
    return { colTex, bumpTex };
  }

  function makeSasukeFaceCanvas(sharinganOn) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    // Fair warm skin
    g.fillStyle = '#f1d4be';
    g.fillRect(0, 0, 256, 256);

    // Subtle brow shadow
    g.fillStyle = 'rgba(180,130,108,0.22)';
    g.fillRect(28, 72, 200, 32);

    const drawEye = (cx, cy) => {
      // Sclera
      g.fillStyle = '#f8fafc';
      g.beginPath();
      g.ellipse(cx, cy, 24, 12, 0, 0, Math.PI * 2);
      g.fill();
      // Upper sharp lash line
      g.strokeStyle = '#0f172a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(cx - 26, cy - 3);
      g.quadraticCurveTo(cx, cy - 16, cx + 26, cy - 3);
      g.stroke();
      // Iris
      if (sharinganOn) {
        const rg = g.createRadialGradient(cx, cy, 1, cx, cy, 11);
        rg.addColorStop(0, '#ff1f1f');
        rg.addColorStop(0.7, '#b91c1c');
        rg.addColorStop(1, '#450a0a');
        g.fillStyle = rg;
        g.beginPath(); g.arc(cx, cy, 11, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#111827';
        g.lineWidth = 1.6;
        g.beginPath(); g.arc(cx, cy, 6.8, 0, Math.PI * 2); g.stroke();
        // 3 Tomoe
        g.fillStyle = '#09090b';
        for (let t = 0; t < 3; t++) {
          const ang = (t * Math.PI * 2) / 3 - Math.PI / 2;
          g.beginPath();
          g.arc(cx + Math.cos(ang) * 6.8, cy + Math.sin(ang) * 6.8, 2.2, 0, Math.PI * 2);
          g.fill();
        }
        g.beginPath(); g.arc(cx, cy, 2.3, 0, Math.PI * 2); g.fill();
      } else {
        g.fillStyle = '#111827';
        g.beginPath(); g.arc(cx, cy, 9.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(cx - 3, cy - 3, 2.2, 0, Math.PI * 2); g.fill();
      }
    };
    drawEye(88, 122);
    drawEye(168, 122);

    // Stoic eyebrows & mouth
    g.strokeStyle = '#0f172a';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(62, 102); g.lineTo(112, 108); g.stroke();
    g.beginPath(); g.moveTo(194, 102); g.lineTo(144, 108); g.stroke();
    g.strokeStyle = '#8f5f4e';
    g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(110, 186); g.lineTo(146, 186); g.stroke();
    return c;
  }

  function buildSasukeCharacter(THREE) {
    const group = new THREE.Group();
    const hairMat = new THREE.MeshStandardMaterial({ color: '#0d1324', roughness: 0.62, metalness: 0.14 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#f1d4be', roughness: 0.72, metalness: 0.02 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#d7dde6', roughness: 0.85, metalness: 0.03 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.82, metalness: 0.05 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#6b21a8', roughness: 0.88, metalness: 0.06 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.68, metalness: 0.08 });

    const normalFaceTex = new THREE.CanvasTexture(makeSasukeFaceCanvas(false));
    normalFaceTex.colorSpace = THREE.SRGBColorSpace;
    const sharinganFaceTex = new THREE.CanvasTexture(makeSasukeFaceCanvas(true));
    sharinganFaceTex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = new THREE.MeshStandardMaterial({ map: normalFaceTex, roughness: 0.68, metalness: 0.02 });

    // Body rig container (supports squash/stretch pivoted at ground y=0)
    const rig = new THREE.Group();
    group.add(rig);

    // Legs (pivoted at hips)
    const legGeo = new THREE.CylinderGeometry(0.105, 0.09, 0.78, 10);
    const bootGeo = new THREE.BoxGeometry(0.16, 0.18, 0.28);
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.14, 0.88, 0);
    const lLegMesh = new THREE.Mesh(legGeo, wrapMat); lLegMesh.position.y = -0.39;
    const lBoot = new THREE.Mesh(bootGeo, bootMat); lBoot.position.set(0, -0.79, 0.05);
    leftLeg.add(lLegMesh, lBoot);
    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.14, 0.88, 0);
    const rLegMesh = new THREE.Mesh(legGeo, wrapMat); rLegMesh.position.y = -0.39;
    const rBoot = new THREE.Mesh(bootGeo, bootMat); rBoot.position.set(0, -0.79, 0.05);
    rightLeg.add(rLegMesh, rBoot);
    rig.add(leftLeg, rightLeg);

    // Waist apron / hakama cloth + purple rope belt (Shimenawa)
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.48, 10), new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.84 }));
    apron.position.y = 0.84;
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.068, 8, 18), ropeMat);
    rope.rotation.x = Math.PI / 2;
    rope.position.y = 1.01;
    const ropeKnot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), ropeMat);
    ropeKnot.position.set(0, 1.01, -0.27);
    const ropeTailL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 8), ropeMat);
    ropeTailL.position.set(-0.1, 0.89, -0.3); ropeTailL.rotation.set(0.2, 0, -0.35);
    const ropeTailR = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 8), ropeMat);
    ropeTailR.position.set(0.1, 0.89, -0.3); ropeTailR.rotation.set(0.2, 0, 0.35);
    rig.add(apron, rope, ropeKnot, ropeTailL, ropeTailR);

    // Torso (Shippuden open-chest white/gray shinobi shirt + upturned collar)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.19, 0.56, 12), shirtMat);
    torso.position.y = 1.29;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.18, 12, 1, true), shirtMat);
    collar.position.y = 1.56;
    const scabbard = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.06, 8), bootMat);
    scabbard.position.set(-0.18, 1.02, -0.18);
    scabbard.rotation.set(0.2, 0.3, 1.15);
    rig.add(torso, collar, scabbard);

    // Arms (pivoted at shoulders) + Katana in right hand
    const armGeo = new THREE.CylinderGeometry(0.075, 0.062, 0.54, 10);
    const sleeveGeo = new THREE.CylinderGeometry(0.09, 0.078, 0.26, 10);
    const handGeo = new THREE.SphereGeometry(0.065, 8, 8);
    const placeY = (geo, mat, y) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      return m;
    };
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.29, 1.52, 0);
    leftArm.add(
      placeY(sleeveGeo, shirtMat, -0.08),
      placeY(armGeo, wrapMat, -0.28),
      placeY(handGeo, skinMat, -0.54)
    );

    const rightArm = new THREE.Group();
    rightArm.position.set(0.29, 1.52, 0);
    rightArm.add(
      placeY(sleeveGeo, shirtMat, -0.08),
      placeY(armGeo, wrapMat, -0.28),
      placeY(handGeo, skinMat, -0.54)
    );

    // Katana Kusanagi (sleek straight steel blade + white/dark hilt)
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0, -0.54, 0.08);
    swordGroup.rotation.x = Math.PI * 0.42;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.26, 8), bootMat);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 10), new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 }));
    guard.position.y = 0.14;
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.94, roughness: 0.12, emissive: '#0ea5e9', emissiveIntensity: 0.15 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.016, 1.15, 0.045), bladeMat);
    blade.position.y = 0.72;
    swordGroup.add(hilt, guard, blade);
    rightArm.add(swordGroup);
    rig.add(leftArm, rightArm);

    // Head + dynamic Sharingan face disc + spiky anime Uchiha hair
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.82, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), skinMat);
    const facePlane = new THREE.Mesh(new THREE.CircleGeometry(0.185, 16), faceMat);
    facePlane.position.set(0, -0.01, 0.148);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.232, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.position.y = 0.03;
    headGroup.add(head, facePlane, hairCap);

    // Distinctive swept-back Uchiha hair spikes
    const spikeCfg = [
      [0, 0.14, -0.18, -0.85, 0, 0, 0.14, 0.42],
      [-0.14, 0.1, -0.16, -0.78, -0.3, 0.45, 0.12, 0.36],
      [0.14, 0.1, -0.16, -0.78, 0.3, -0.45, 0.12, 0.36],
      [-0.18, -0.02, -0.06, -0.35, -0.2, 1.1, 0.1, 0.3],
      [0.18, -0.02, -0.06, -0.35, 0.2, -1.1, 0.1, 0.3],
      [-0.12, 0.08, 0.15, 0.65, 0.2, 0.32, 0.075, 0.26],
      [0.12, 0.08, 0.15, 0.65, -0.2, -0.32, 0.075, 0.26],
      [0, 0.16, -0.04, -0.55, 0, 0, 0.11, 0.34],
    ];
    spikeCfg.forEach(([x, y, z, rx, ry, rz, rad, h]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), hairMat);
      sp.position.set(x, y, z);
      sp.rotation.set(rx, ry, rz);
      headGroup.add(sp);
    });
    rig.add(headGroup);

    // Sharingan eye glow point + ground aura ring (only visible when Sharingan active)
    const auraMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.92, 32), auraMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.04;
    group.add(auraRing);

    // Additive Katana Slash Arc mesh
    const slashMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const slashArc = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.95, 24, 1, -0.6, Math.PI * 1.15), slashMat);
    slashArc.rotation.x = -Math.PI * 0.42;
    slashArc.position.set(0.15, 1.15, 0.45);
    group.add(slashArc);

    // Soft contact shadow disc
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 20),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.42, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.025;
    group.add(shadowDisc);

    return {
      group,
      rig,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      headGroup,
      swordGroup,
      bladeMat,
      faceMat,
      normalFaceTex,
      sharinganFaceTex,
      auraMat,
      auraRing,
      slashMat,
      slashArc,
      shadowDisc,
    };
  }

  function buildParkedShip(THREE, shipConfig) {
    const g = new THREE.Group();
    const prim = shipConfig?.primaryColor || '#e2ebf5';
    const acc = shipConfig?.accentColor || '#38bdf8';
    const hullMat = new THREE.MeshStandardMaterial({ color: prim, roughness: 0.32, metalness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: acc, roughness: 0.25, metalness: 0.68, emissive: acc, emissiveIntensity: 0.22 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.52, metalness: 0.65 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.25, 4.2, 16), hullMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 1.65;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.5, 16), hullMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.65, 2.85);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.08, metalness: 0.9 }));
    canopy.scale.set(0.9, 0.52, 1.7);
    canopy.position.set(0, 2.15, 0.85);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 1.9), trimMat);
    wings.position.set(0, 1.48, -0.5);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 1.5), trimMat);
    fin.position.set(0, 2.45, -1.35);

    // 4 Deployed Landing Gear Legs sitting flush at y=0
    const legGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.45, 8);
    const footGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.1, 10);
    [[-1.65, 1.0], [1.65, 1.0], [-1.65, -1.4], [1.65, -1.4]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, darkMat);
      leg.position.set(lx * 0.82, 0.72, lz);
      leg.rotation.z = lx > 0 ? 0.34 : -0.34;
      const foot = new THREE.Mesh(footGeo, darkMat);
      foot.position.set(lx, 0.05, lz);
      g.add(leg, foot);
    });
    g.add(body, nose, canopy, wings, fin);
    return g;
  }

  function open(opts = {}) {
    if (instance) return;
    const LunarCore = root.NexusLunarSasukeCore;
    const Physics = root.NexusSpacecraftPhysicsCore;
    const audio = root.NexusSpaceAudio;
    const returnLabel = String(opts.returnLabel || 'Voltar à Nave');
    const onReturnToShip = typeof opts.onReturnToShip === 'function' ? opts.onReturnToShip : () => {};
    const onExitAll = typeof opts.onExitAll === 'function' ? opts.onExitAll : onReturnToShip;
    const shipConfig = opts.shipConfig || {};

    const rootEl = document.createElement('div');
    rootEl.id = 'lunarSasukeRoot';
    rootEl.className = 'ls-root';
    rootEl.setAttribute('data-testid', 'lunar-sasuke-root');
    document.body.dataset.state = 'playing';

    rootEl.innerHTML = `
      <canvas id="lsCanvas" class="ls-canvas"></canvas>

      <header class="ls-topbar">
        <div class="ls-id">
          <strong>Superfície Lunar · Sasuke</strong>
          <small id="lsStatusLine">Gravidade 1.62 m/s² · Terra em vista</small>
        </div>
        <div class="ls-stats tabular-nums">
          <div><small>SHARINGAN</small><strong id="lsSharinganBar">100%</strong></div>
          <div><small>COMBO</small><strong id="lsComboVal">0</strong></div>
          <div><small>ALT</small><strong id="lsAltVal">0.0 m</strong></div>
        </div>
        <div class="ls-top-actions">
          <button type="button" class="sc-top-btn" id="lsMuteBtn">${audio?.isMuted?.() ? 'Mudo' : 'Som'}</button>
          <button type="button" class="sc-top-btn" id="lsReturnBtn">${returnLabel}</button>
          <button type="button" class="sc-top-btn sc-btn-exit" id="lsExitBtn">Sair</button>
        </div>
      </header>

      <div class="ls-action-bar">
        <button type="button" class="ls-act-btn" id="lsBtnJump"><span>Espaço</span> Pulo Lunar</button>
        <button type="button" class="ls-act-btn" id="lsBtnSword"><span>J</span> Espada</button>
        <button type="button" class="ls-act-btn ls-act-crimson" id="lsBtnSharingan"><span>E</span> Sharingan</button>
        <button type="button" class="ls-act-btn" id="lsBtnShip"><span>F</span> Embarcar</button>
      </div>
      <div class="ls-hint" aria-hidden="true">WASD mover · Shift correr · Espaço pular · J ou clique espada · E Sharingan · F voltar à nave</div>

      <div class="ls-mobile-controls">
        <div class="sc-joystick" id="lsJoystick" aria-label="Joystick lunar">
          <div class="sc-joystick-ring"></div>
          <div class="sc-joystick-knob" id="lsJoystickKnob"></div>
        </div>
        <div class="ls-touch-btns">
          <button type="button" class="sc-touch-btn" id="lsTouchJump">Pulo</button>
          <button type="button" class="sc-touch-btn" id="lsTouchSword">Espada</button>
          <button type="button" class="sc-touch-btn ls-act-crimson" id="lsTouchSharingan">Sharingan</button>
        </div>
      </div>
    `;
    document.body.appendChild(rootEl);

    const sasuke = LunarCore.createSasukeState({ x: 0, z: 6.2, yaw: Math.PI });
    const keys = {};
    const edge = { jump: false, attack: false, sharingan: false };
    const touchJoy = { x: 0, y: 0, active: false };
    let cancelled = false;
    let animId = 0;
    let timerId = 0;
    let lastTime = 0;
    let hudTick = 0;
    let threeCleanup = null;

    const cleanup = () => {
      cancelled = true;
      if (animId) cancelAnimationFrame(animId);
      if (timerId) clearTimeout(timerId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      if (threeCleanup) { try { threeCleanup(); } catch {} threeCleanup = null; }
      rootEl.remove();
      instance = null;
    };

    const doReturn = () => {
      audio?.playSpaceFx?.('switch');
      cleanup();
      onReturnToShip();
    };
    const doExit = () => {
      cleanup();
      onExitAll();
    };

    rootEl.querySelector('#lsReturnBtn').onclick = doReturn;
    rootEl.querySelector('#lsBtnShip').onclick = doReturn;
    rootEl.querySelector('#lsExitBtn').onclick = doExit;
    rootEl.querySelector('#lsMuteBtn').onclick = () => {
      const m = audio?.toggleMute?.();
      rootEl.querySelector('#lsMuteBtn').textContent = m ? 'Mudo' : 'Som';
    };
    const fireJump = () => { edge.jump = true; audio?.playSpaceFx?.('jump'); };
    const fireSword = () => { edge.attack = true; audio?.playSpaceFx?.('katana'); };
    const fireSharingan = () => { edge.sharingan = true; };

    rootEl.querySelector('#lsBtnJump').onclick = fireJump;
    rootEl.querySelector('#lsTouchJump').onclick = fireJump;
    rootEl.querySelector('#lsBtnSword').onclick = fireSword;
    rootEl.querySelector('#lsTouchSword').onclick = fireSword;
    rootEl.querySelector('#lsBtnSharingan').onclick = fireSharingan;
    rootEl.querySelector('#lsTouchSharingan').onclick = fireSharingan;

    const onKeyDown = (e) => {
      const k = String(e.key || '').toLowerCase();
      if (k === 'escape' || k === 'f') { e.preventDefault(); doReturn(); return; }
      if (k === 'm') { rootEl.querySelector('#lsMuteBtn').click(); return; }
      if (k === ' ') { if (!keys[k]) fireJump(); e.preventDefault(); }
      if (k === 'j') { if (!keys[k]) fireSword(); }
      if (k === 'e') { if (!keys[k]) fireSharingan(); }
      keys[k] = true;
    };
    const onKeyUp = (e) => {
      keys[String(e.key || '').toLowerCase()] = false;
    };
    const onBlur = () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    // Canvas click triggers katana slash
    const canvas = rootEl.querySelector('#lsCanvas');
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && e.pointerType === 'mouse') fireSword();
    });

    // Touch joystick wiring
    const joyEl = rootEl.querySelector('#lsJoystick');
    const knobEl = rootEl.querySelector('#lsJoystickKnob');
    if (joyEl && knobEl) {
      const updJoy = (clientX, clientY) => {
        const rect = joyEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = Math.max(24, rect.width * 0.36);
        let dx = clientX - cx;
        let dy = clientY - cy;
        const d = Math.hypot(dx, dy);
        if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
        touchJoy.x = dx / maxR;
        touchJoy.y = dy / maxR;
        knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
      };
      joyEl.addEventListener('pointerdown', (e) => { touchJoy.active = true; joyEl.setPointerCapture?.(e.pointerId); updJoy(e.clientX, e.clientY); });
      joyEl.addEventListener('pointermove', (e) => { if (touchJoy.active) updJoy(e.clientX, e.clientY); });
      const endJoy = () => { touchJoy.active = false; touchJoy.x = 0; touchJoy.y = 0; knobEl.style.transform = 'translate(0px, 0px)'; };
      joyEl.addEventListener('pointerup', endJoy);
      joyEl.addEventListener('pointercancel', endJoy);
    }

    (async () => {
      try {
        const THREE = await import('/vendor/three/three.module.js');
        if (cancelled) return;

        let isSoftHint = Boolean(navigator.webdriver);
        try {
          const p = document.createElement('canvas');
          const pgl = p.getContext('webgl2') || p.getContext('webgl');
          const ext = pgl?.getExtension?.('WEBGL_debug_renderer_info');
          const gpu = ext ? String(pgl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
          if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu)) isSoftHint = true;
          pgl?.getExtension?.('WEBGL_lose_context')?.loseContext();
        } catch {}

        const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isSoftHint, powerPreference: 'high-performance', preserveDrawingBuffer: isSoftHint });
        const gl = renderer.getContext();
        const ext = gl?.getExtension?.('WEBGL_debug_renderer_info');
        const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
        const isSoft = isSoftHint || /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

        const dprGov = Physics?.createAdaptiveDprGovernor?.({
          initialDpr: isSoft ? 0.85 : Math.min(window.devicePixelRatio || 1, 1.75),
          minDpr: 0.75,
          maxDpr: isSoft ? 0.9 : Math.min(window.devicePixelRatio || 1, 2.0),
        });
        renderer.setPixelRatio(dprGov ? dprGov.getDpr() : 1);
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.setClearColor('#02040a', 1);

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2('#03060e', 0.0085);

        const camera = new THREE.PerspectiveCamera(56, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 420);

        // Warm low solar key + cool Earthshine hemisphere fill
        scene.add(new THREE.HemisphereLight('#60a5fa', '#1e2430', 0.78));
        const sunKey = new THREE.DirectionalLight('#fff5e0', 2.45);
        sunKey.position.set(42, 34, -28);
        scene.add(sunKey);
        const rimLight = new THREE.DirectionalLight('#38bdf8', 0.95);
        rimLight.position.set(-22, 18, -50);
        scene.add(rimLight);

        // 1. Sculpted Cratered Lunar Terrain using pure groundHeightAt(x, z)
        const { colTex, bumpTex } = makeRegolithTextures(THREE, isSoft);
        const segs = isSoft ? 48 : 88;
        const terrainGeo = new THREE.PlaneGeometry(140, 140, segs, segs);
        terrainGeo.rotateX(-Math.PI / 2);
        const pos = terrainGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vz = pos.getZ(i);
          pos.setY(i, LunarCore.groundHeightAt(vx, vz));
        }
        terrainGeo.computeVertexNormals();
        const terrainMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', map: colTex, bumpMap: bumpTex, bumpScale: 0.32, roughness: 0.96, metalness: 0.02 });
        const terrain = new THREE.Mesh(terrainGeo, terrainMat);
        scene.add(terrain);

        // 2. Instanced Lunar Rocks & Boulders scattered naturally outside landing pad
        const rockCount = isSoft ? 42 : 96;
        const rockGeo = new THREE.DodecahedronGeometry(0.65, 0);
        const rockMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.94, metalness: 0.04 });
        const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
        const dummy = new THREE.Object3D();
        const rCol = new THREE.Color();
        let placed = 0;
        for (let i = 0; i < rockCount * 2 && placed < rockCount; i++) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 10 + Math.random() * 44;
          const rx = Math.cos(ang) * dist;
          const rz = Math.sin(ang) * dist;
          dummy.position.set(rx, LunarCore.groundHeightAt(rx, rz) + 0.12, rz);
          dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
          const sc = 0.35 + Math.random() * 1.45;
          dummy.scale.set(sc * 1.1, sc * (0.55 + Math.random() * 0.45), sc);
          dummy.updateMatrix();
          rocks.setMatrixAt(placed, dummy.matrix);
          const sh = 0.55 + Math.random() * 0.35;
          rCol.setRGB(sh, sh * 0.99, sh * 1.03);
          rocks.setColorAt(placed, rCol);
          placed++;
        }
        rocks.count = placed;
        rocks.instanceMatrix.needsUpdate = true;
        if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
        rocks.computeBoundingSphere();
        scene.add(rocks);

        // 3. Huge Glowing Blue NASA Earth rising cleanly above the Lunar Horizon!
        const extraTexs = [];
        const earthGroup = new THREE.Group();
        earthGroup.position.set(-10, 22, -108);
        const earthMat = new THREE.MeshStandardMaterial({ color: '#7dd3fc', roughness: 0.62, metalness: 0.04, emissive: '#1d4ed8', emissiveIntensity: 0.72 });
        const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(19, isSoft ? 24 : 40, isSoft ? 20 : 32), earthMat);
        const earthAtmos = new THREE.Mesh(
          new THREE.SphereGeometry(20.6, isSoft ? 20 : 32, isSoft ? 16 : 24),
          new THREE.MeshBasicMaterial({ color: '#60a5fa', transparent: true, opacity: 0.34, side: THREE.BackSide, blending: THREE.AdditiveBlending })
        );
        earthGroup.add(earthMesh, earthAtmos);
        scene.add(earthGroup);
        const tLoader = new THREE.TextureLoader();
        tLoader.load('/assets/space/earth-day.jpg', (tex) => {
          if (cancelled) { tex.dispose(); return; }
          tex.colorSpace = THREE.SRGBColorSpace;
          earthMat.color.set('#e0f2fe');
          earthMat.map = tex;
          earthMat.emissive.set('#0e4a8c');
          earthMat.emissiveIntensity = 0.62;
          earthMat.needsUpdate = true;
          extraTexs.push(tex);
        }, undefined, () => {});
        tLoader.load('/assets/space/moon-color.jpg', (tex) => {
          if (cancelled) { tex.dispose(); return; }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(6, 6);
          terrainMat.map = tex;
          terrainMat.color.set('#d4dae3');
          terrainMat.bumpMap = tex;
          terrainMat.bumpScale = 0.45;
          terrainMat.needsUpdate = true;
          extraTexs.push(tex);
        }, undefined, () => {});

        // 4. Crisp Starfield
        const starCount = isSoft ? 280 : 880;
        const sPos = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
          const r = 160 + Math.random() * 140;
          const th = Math.random() * Math.PI * 2;
          const ph = Math.acos(Math.random() * 0.92 + 0.05);
          sPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
          sPos[i * 3 + 1] = r * Math.cos(ph);
          sPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
        scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#e2f2ff', size: 1.05, sizeAttenuation: true, transparent: true, opacity: 0.92 })));

        // 5. Parked Spacecraft on Flat Landing Pad (0, 0, 0)
        const parkedShip = buildParkedShip(THREE, shipConfig);
        parkedShip.position.set(0, 0, 0);
        parkedShip.rotation.y = Math.PI * 0.18;
        scene.add(parkedShip);

        // 6. Composite 3D Sasuke Character
        const actor = buildSasukeCharacter(THREE);
        actor.group.position.set(sasuke.x, sasuke.y, sasuke.z);
        scene.add(actor.group);

        let lastSharingan = false;
        const camPosV = new THREE.Vector3(sasuke.x, sasuke.y + 3.2, sasuke.z + 6.5);
        const lookV = new THREE.Vector3();

        const onResize = () => {
          const w = window.innerWidth;
          const h = Math.max(1, window.innerHeight);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
        };
        window.addEventListener('resize', onResize);

        threeCleanup = () => {
          window.removeEventListener('resize', onResize);
          try { colTex.dispose(); bumpTex.dispose(); } catch {}
          try { actor.normalFaceTex.dispose(); actor.sharinganFaceTex.dispose(); } catch {}
          extraTexs.forEach((t) => { try { t.dispose(); } catch {} });
          scene.traverse((o) => {
            if (o.geometry) try { o.geometry.dispose(); } catch {}
            if (o.material) try { o.material.dispose(); } catch {}
          });
          try { renderer.dispose(); } catch {}
        };

        const scheduleAfterDraw = (cb) => {
          if (gl && typeof gl.fenceSync === 'function') {
            const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush();
            const poll = () => {
              if (cancelled) { try { if (sync) gl.deleteSync(sync); } catch {} return; }
              const s = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
              if (s === gl.UNSIGNALED) timerId = setTimeout(poll, 16);
              else {
                try { if (sync) gl.deleteSync(sync); } catch {}
                timerId = setTimeout(() => { animId = requestAnimationFrame(cb); }, 160);
              }
            };
            timerId = setTimeout(poll, 16);
          } else {
            timerId = setTimeout(() => { animId = requestAnimationFrame(cb); }, 180);
          }
        };

        function frame(now) {
          if (cancelled) return;
          if (!lastTime) lastTime = now;
          const rawMs = now - lastTime;
          const dt = Math.min(0.05, Math.max(0.008, rawMs / 1000));
          lastTime = now;

          if (!isSoft && dprGov) {
            const nextDpr = dprGov.recordFrameMs(rawMs);
            if (Math.abs(renderer.getPixelRatio() - nextDpr) > 0.04) {
              renderer.setPixelRatio(nextDpr);
            }
          }

          const moveX = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0) + touchJoy.x;
          const moveZ = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0) + touchJoy.y;

          const input = {
            moveX,
            moveZ,
            sprint: Boolean(keys['shift']),
            jumpPressed: edge.jump,
            jumpHeld: Boolean(keys[' ']),
            attackPressed: edge.attack,
            sharinganPressed: edge.sharingan,
          };
          edge.jump = false;
          edge.attack = false;
          edge.sharingan = false;

          LunarCore.stepSasukePhysics(sasuke, input, dt);

          // Sharingan texture + audio trigger
          if (sasuke.sharinganActive !== lastSharingan) {
            lastSharingan = sasuke.sharinganActive;
            actor.faceMat.map = sasuke.sharinganActive ? actor.sharinganFaceTex : actor.normalFaceTex;
            actor.faceMat.needsUpdate = true;
            if (sasuke.sharinganActive) audio?.playSpaceFx?.('sharingan');
            const shBtn = rootEl.querySelector('#lsBtnSharingan');
            const shTouch = rootEl.querySelector('#lsTouchSharingan');
            if (shBtn) shBtn.classList.toggle('is-active', sasuke.sharinganActive);
            if (shTouch) shTouch.classList.toggle('is-active', sasuke.sharinganActive);
          }

          // Animate Sasuke composite rig
          actor.group.position.set(sasuke.x, sasuke.y, sasuke.z);
          actor.group.rotation.y = sasuke.yaw;
          actor.rig.scale.set(1 / Math.sqrt(sasuke.squashY), sasuke.squashY, 1 / Math.sqrt(sasuke.squashY));

          const swing = sasuke.grounded ? Math.sin(sasuke.gaitPhase) * Math.min(0.85, sasuke.speed * 0.085) : 0.45;
          actor.leftLeg.rotation.x = swing;
          actor.rightLeg.rotation.x = -swing;
          actor.leftArm.rotation.x = -swing * 0.8;

          if (sasuke.attackTimer > 0) {
            const p = 1 - sasuke.attackTimer / Math.max(0.05, sasuke.attackDuration);
            actor.rightArm.rotation.x = -1.65 + p * 2.75;
            actor.rightArm.rotation.z = sasuke.comboIndex === 2 ? -0.9 : 0.55;
            actor.swordGroup.rotation.x = Math.PI * 0.15;
            actor.bladeMat.emissiveIntensity = 1.45;
            actor.slashMat.opacity = Math.sin(p * Math.PI) * 0.88;
            actor.slashArc.rotation.z = p * 2.1 + (sasuke.comboIndex % 2) * 1.1;
          } else {
            actor.rightArm.rotation.x = swing * 0.65 - 0.18;
            actor.rightArm.rotation.z = -0.1;
            actor.swordGroup.rotation.x = Math.PI * 0.42;
            actor.bladeMat.emissiveIntensity = sasuke.sharinganActive ? 0.65 : 0.15;
            actor.slashMat.opacity = 0;
          }

          actor.auraMat.opacity = sasuke.sharinganActive ? 0.42 + Math.sin(now * 0.012) * 0.12 : 0;
          actor.auraRing.rotation.z += dt * (sasuke.sharinganActive ? 2.4 : 0.4);
          const airH = Math.max(0, sasuke.y - LunarCore.groundHeightAt(sasuke.x, sasuke.z));
          actor.shadowDisc.scale.setScalar(Math.max(0.45, 1 - airH * 0.12));
          actor.shadowDisc.position.y = -airH + 0.03;

          // Earth rotates gently above horizon
          earthMesh.rotation.y += dt * 0.025;

          // Smooth 3rd-person follow camera positioned cleanly to see Sasuke + Earth in sky
          const desiredX = sasuke.x + Math.sin(sasuke.yaw) * -0.4 + Math.sin(0) * 6.2;
          const desiredZ = sasuke.z + 6.4;
          const desiredY = Math.max(LunarCore.groundHeightAt(desiredX, desiredZ) + 1.8, sasuke.y + 3.0);
          const kCam = 1 - Math.exp(-5.8 * dt);
          camPosV.x += (desiredX - camPosV.x) * kCam;
          camPosV.y += (desiredY - camPosV.y) * kCam;
          camPosV.z += (desiredZ - camPosV.z) * kCam;
          camera.position.copy(camPosV);
          lookV.set(sasuke.x, sasuke.y + 1.65, sasuke.z - 2.2);
          camera.lookAt(lookV);

          renderer.render(scene, camera);

          hudTick += dt;
          if (hudTick >= 0.1) {
            hudTick = 0;
            const setT = (id, v) => { const n = rootEl.querySelector(id); if (n) n.textContent = v; };
            setT('#lsSharinganBar', `${Math.round(sasuke.sharinganEnergy)}%${sasuke.sharinganActive ? ' ON' : ''}`);
            setT('#lsComboVal', sasuke.comboIndex ? `x${sasuke.comboIndex}` : '0');
            setT('#lsAltVal', `${airH.toFixed(1)} m`);
            setT('#lsStatusLine', sasuke.sharinganActive ? 'Sharingan Ativo · Velocidade +28%' : 'Gravidade 1.62 m/s² · Terra em vista');
          }

          if (isSoft) scheduleAfterDraw(frame);
          else animId = requestAnimationFrame(frame);
        }

        animId = requestAnimationFrame(frame);
      } catch (err) {
        console.warn('Lunar Sasuke WebGL error:', err?.message || err);
      }
    })();

    instance = { close: cleanup };
  }

  root.NexusLunarSasukeMode = {
    open,
    close: () => instance?.close?.(),
    isOpen: () => Boolean(instance),
  };
})(typeof window !== 'undefined' ? window : this);
