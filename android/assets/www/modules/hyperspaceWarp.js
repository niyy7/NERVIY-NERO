(function (root) {
  let activeWarp = null;

  function playSpaceshipAudio(durationSec = 2.6, mode = 'entrance') {
    if (root.NexusSpaceAudio?.playCinematicSequence) {
      root.NexusSpaceAudio.playCinematicSequence(durationSec, mode);
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const oscLow = ctx.createOscillator();
      const gainLow = ctx.createGain();
      oscLow.type = 'sawtooth';
      oscLow.frequency.setValueAtTime(64, now);
      oscLow.frequency.exponentialRampToValueAtTime(210, now + durationSec * 0.44);
      oscLow.frequency.exponentialRampToValueAtTime(82, now + durationSec * 0.94);
      gainLow.gain.setValueAtTime(0.004, now);
      gainLow.gain.linearRampToValueAtTime(0.085, now + 0.34);
      gainLow.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380, now);
      filter.frequency.exponentialRampToValueAtTime(1650, now + durationSec * 0.48);
      filter.frequency.exponentialRampToValueAtTime(340, now + durationSec);
      oscLow.connect(filter);
      filter.connect(gainLow);
      gainLow.connect(ctx.destination);
      oscLow.start(now);
      oscLow.stop(now + durationSec + 0.05);
    } catch {}
  }

  function buildOrbitalStudioEnv(THREE, renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#09111f');

    // Deep cobalt zenith dome strip + bright cyan Earthshine bounce from below + solar softbox
    const keyPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.2, 3.8), side: THREE.DoubleSide })
    );
    keyPanel.position.set(12, 8, 10);
    keyPanel.lookAt(0, 0, 0);
    envScene.add(keyPanel);

    const earthBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.35, 2.85), side: THREE.DoubleSide })
    );
    earthBounce.position.set(0, -10, -4);
    earthBounce.lookAt(0, 0, 0);
    envScene.add(earthBounce);

    const rimStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 4.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.4, 3.8), side: THREE.DoubleSide })
    );
    rimStrip.position.set(-14, 5, -10);
    rimStrip.lookAt(0, 0, 0);
    envScene.add(rimStrip);

    const horizonStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 2.2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.5, 0.7), side: THREE.DoubleSide })
    );
    horizonStrip.position.set(6, -1.5, -15);
    horizonStrip.lookAt(0, 0, 0);
    envScene.add(horizonStrip);

    const envRT = pmrem.fromScene(envScene, 0.04);
    envScene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    pmrem.dispose();
    return envRT;
  }

  function buildAeroPanelMaps(THREE) {
    const size = 256;
    const bumpC = document.createElement('canvas');
    bumpC.width = size;
    bumpC.height = size;
    const bCtx = bumpC.getContext('2d');
    bCtx.fillStyle = '#c8c8c8';
    bCtx.fillRect(0, 0, size, size);

    // Subtle brushed aerospace grain
    for (let y = 0; y < size; y += 2) {
      const lum = 192 + ((y * 17) % 18);
      bCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
      bCtx.fillRect(0, y, size, 1);
    }
    // Crisp recessed panel seams
    bCtx.strokeStyle = '#404040';
    bCtx.lineWidth = 2;
    for (let p = 0; p < size; p += 64) {
      bCtx.beginPath();
      bCtx.moveTo(p, 0); bCtx.lineTo(p, size);
      bCtx.moveTo(0, p); bCtx.lineTo(size, p);
      bCtx.stroke();
    }
    // Rivet rows along panel borders
    bCtx.fillStyle = '#686868';
    for (let p = 0; p < size; p += 64) {
      for (let r = 8; r < size; r += 16) {
        bCtx.fillRect(p + 4, r, 2, 2);
        bCtx.fillRect(r, p + 4, 2, 2);
      }
    }

    const roughC = document.createElement('canvas');
    roughC.width = size;
    roughC.height = size;
    const rCtx = roughC.getContext('2d');
    rCtx.fillStyle = '#3c3c3c';
    rCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#525252';
    rCtx.fillRect(64, 0, 64, 64);
    rCtx.fillRect(0, 128, 64, 64);
    rCtx.fillRect(192, 64, 64, 64);
    rCtx.strokeStyle = '#9a9a9a';
    rCtx.lineWidth = 2;
    for (let p = 0; p < size; p += 64) {
      rCtx.beginPath();
      rCtx.moveTo(p, 0); rCtx.lineTo(p, size);
      rCtx.moveTo(0, p); rCtx.lineTo(size, p);
      rCtx.stroke();
    }

    const bumpTex = new THREE.CanvasTexture(bumpC);
    bumpTex.colorSpace = THREE.NoColorSpace;
    bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.repeat.set(2, 2);

    const roughTex = new THREE.CanvasTexture(roughC);
    roughTex.colorSpace = THREE.NoColorSpace;
    roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
    roughTex.repeat.set(2, 2);

    // Carbon-fiber diagonal weave map for thermal armor / wings
    const carbC = document.createElement('canvas');
    carbC.width = 128;
    carbC.height = 128;
    const cCtx = carbC.getContext('2d');
    cCtx.fillStyle = '#111827';
    cCtx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        cCtx.fillStyle = alt ? '#233146' : '#141e2e';
        cCtx.fillRect(x, y, 6, 3);
        cCtx.fillStyle = alt ? '#182436' : '#283850';
        cCtx.fillRect(x + 2, y + 4, 6, 3);
      }
    }
    const carbonTex = new THREE.CanvasTexture(carbC);
    carbonTex.colorSpace = THREE.SRGBColorSpace;
    carbonTex.wrapS = carbonTex.wrapT = THREE.RepeatWrapping;
    carbonTex.repeat.set(4, 4);

    return { bumpTex, roughTex, carbonTex };
  }

  function buildStarSpriteTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(232,244,255,0.92)');
    g.addColorStop(0.6, 'rgba(147,197,253,0.28)');
    g.addColorStop(1.0, 'rgba(147,197,253,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createNoiseHelpers(seedOffset = 0) {
    const hash2 = (ix, iy) => {
      let n = (Math.imul((ix + seedOffset) | 0, 374761393) + Math.imul((iy + seedOffset * 3) | 0, 668265263)) ^ 0x5bf03635;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };
    const smooth = (x, y) => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy);
      const b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1);
      const d = hash2(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    const fbm = (x, y) => (
      smooth(x, y) * 0.52
      + smooth(x * 2.08 + 7.3, y * 2.08 + 2.9) * 0.27
      + smooth(x * 4.21 + 17.1, y * 4.21 + 11.4) * 0.14
      + smooth(x * 8.43 + 29.7, y * 8.43 + 21.8) * 0.07
    );
    return { fbm, smooth };
  }

  function buildPlanetTexture(mode) {
    const w = 512;
    const h = 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    if (mode === 'cyberpunk') {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#020612');
      bg.addColorStop(0.5, '#040d1e');
      bg.addColorStop(1, '#02050f');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Fractal glowing shorelines over dark obsidian continents
      const img = ctx.getImageData(0, 0, w, h);
      const data = img.data;
      const { fbm } = createNoiseHelpers(17);
      for (let y = 0; y < h; y++) {
        const ny = y / h;
        const latEnv = Math.sin(ny * Math.PI);
        for (let x = 0; x < w; x++) {
          const nx = x / w;
          const idx = (y * w + x) * 4;
          const n = fbm(nx * 5.2 + 1.1, ny * 2.9 + 0.8) * (0.68 + latEnv * 0.36);
          if (n > 0.51 && n < 0.542) {
            // Razor-sharp cyan holographic coast
            data[idx] = 52;
            data[idx + 1] = 212;
            data[idx + 2] = 255;
          } else if (n >= 0.542) {
            data[idx] = 10;
            data[idx + 1] = 26;
            data[idx + 2] = 52;
          }
        }
      }
      ctx.putImageData(img, 0, 0);

      // Subtle latitude/longitude grid
      ctx.strokeStyle = 'rgba(42, 200, 255, 0.22)';
      ctx.lineWidth = 0.9;
      for (let x = 0; x <= w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Coral & cyan optical backbone arcs + warm hub city lights
      const arcs = [
        [68, 92, 198, 72, '#38bdf8'],
        [198, 72, 312, 118, '#ff6446'],
        [312, 118, 434, 88, '#38bdf8'],
        [142, 168, 256, 134, '#ff6446'],
        [256, 134, 384, 152, '#38bdf8'],
      ];
      for (const [x1, y1, x2, y2, col] of arcs) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 24, x2, y2);
        ctx.stroke();
        ctx.fillStyle = '#fff3d4';
        ctx.beginPath();
        ctx.arc(x1, y1, 2.4, 0, Math.PI * 2);
        ctx.arc(x2, y2, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Smooth anti-aliased procedural FBM sunlit OrbitTrack Earth (fast 512x256 for instant takeoff)
      const ow = 512;
      const oh = 256;
      c.width = ow;
      c.height = oh;
      const img = ctx.createImageData(ow, oh);
      const data = img.data;
      const { fbm, smooth } = createNoiseHelpers(42);
      const { fbm: cloudFbm } = createNoiseHelpers(99);
      const smoothstep = (e0, e1, v) => {
        const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
        return t * t * (3 - 2 * t);
      };

      for (let y = 0; y < oh; y++) {
        const ny = y / oh;
        const absLat = Math.abs(ny - 0.5) * 2.0; // 0 equator -> 1 pole
        for (let x = 0; x < ow; x++) {
          const nx = x / ow;
          const theta = nx * Math.PI * 2;
          const tx = Math.cos(theta) * 1.48 + 3.2;
          const tz = Math.sin(theta) * 1.48 + 3.2;
          const elev = fbm(tx + tz * 0.35, ny * 3.4 + 1.2) * 0.8 + smooth(nx * 14.0, ny * 7.0) * 0.14 + smooth(nx * 28.0, ny * 14.0) * 0.06;
          const desertBand = Math.exp(-Math.pow((absLat - 0.28) * 5.2, 2));
          const polarMix = smoothstep(0.76, 0.90, absLat);

          // Deep cobalt ocean -> turquoise coastal shelf
          const shelf = smoothstep(0.41, 0.506, elev);
          const ocR = 8 + shelf * 28;
          const ocG = 48 + shelf * 118;
          const ocB = 118 + shelf * 92;

          // Emerald rainforests, warm arid belt, mountain relief
          const hLand = smoothstep(0.50, 0.84, elev);
          const aridity = Math.min(1, desertBand * 1.1 + smooth(tx * 1.8, ny * 4.2) * 0.32);
          const forestR = 28 + hLand * 42;
          const forestG = 94 + hLand * 52;
          const forestB = 42 + hLand * 24;
          const desertR = 176 + hLand * 30;
          const desertG = 148 + hLand * 24;
          const desertB = 96 + hLand * 18;
          let ldR = forestR * (1 - aridity * 0.68) + desertR * (aridity * 0.68);
          let ldG = forestG * (1 - aridity * 0.68) + desertG * (aridity * 0.68);
          let ldB = forestB * (1 - aridity * 0.68) + desertB * (aridity * 0.68);
          if (hLand > 0.68) {
            const snow = smoothstep(0.68, 0.95, hLand) * 0.72;
            ldR = ldR * (1 - snow) + 236 * snow;
            ldG = ldG * (1 - snow) + 242 * snow;
            ldB = ldB * (1 - snow) + 250 * snow;
          }

          // Smooth anti-aliased shoreline blend (no jagged pixel steps)
          const landMask = smoothstep(0.494, 0.514, elev);
          let r = ocR * (1 - landMask) + ldR * landMask;
          let g = ocG * (1 - landMask) + ldG * landMask;
          let b = ocB * (1 - landMask) + ldB * landMask;

          // Polar ice caps
          r = r * (1 - polarMix) + 232 * polarMix;
          g = g * (1 - polarMix) + 242 * polarMix;
          b = b * (1 - polarMix) + 252 * polarMix;

          // Wispy bright trade-wind clouds (let oceans & continents shine cleanly)
          const cm = Math.max(0, cloudFbm(tx * 1.9 + ny * 1.1, ny * 5.2 + 2.4) - 0.53) * 2.4;
          const ca = Math.min(0.72, Math.max(0, cm));
          if (ca > 0.02) {
            r = r * (1 - ca) + 248 * ca;
            g = g * (1 - ca) + 252 * ca;
            b = b * (1 - ca) + 255 * ca;
          }

          const idx = (y * ow + x) * 4;
          data[idx] = Math.max(0, Math.min(255, r));
          data[idx + 1] = Math.max(0, Math.min(255, g));
          data[idx + 2] = Math.max(0, Math.min(255, b));
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    return c;
  }

  function buildProceduralSpaceship(THREE, isSoft = false, pbrMaps = null) {
    const ship = new THREE.Group();

    const hullMat = new THREE.MeshPhysicalMaterial({
      color: '#e5eef8',
      metalness: 0.78,
      roughness: 0.24,
      roughnessMap: pbrMaps?.roughTex || null,
      bumpMap: pbrMaps?.bumpTex || null,
      bumpScale: 0.014,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 1.0,
      envMapIntensity: 1.85,
    });
    const armorMat = new THREE.MeshPhysicalMaterial({
      color: pbrMaps?.carbonTex ? '#ffffff' : '#1b283d',
      map: pbrMaps?.carbonTex || null,
      metalness: 0.48,
      roughness: 0.42,
      bumpMap: pbrMaps?.bumpTex || null,
      bumpScale: 0.018,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.45,
    });
    const titaniumMat = new THREE.MeshPhysicalMaterial({
      color: '#b8c4d4',
      metalness: 0.94,
      roughness: 0.18,
      bumpMap: pbrMaps?.bumpTex || null,
      bumpScale: 0.008,
      clearcoat: 0.4,
      clearcoatRoughness: 0.14,
      envMapIntensity: 2.0,
    });
    const canopyGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#7dd3fc',
      emissive: '#0369a1',
      emissiveIntensity: 0.45,
      metalness: 0.96,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 2.35,
    });
    const nozzleDarkMat = new THREE.MeshPhysicalMaterial({
      color: '#2c3646',
      metalness: 0.95,
      roughness: 0.28,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      envMapIntensity: 1.8,
    });
    const accentGlowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const navRedMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });
    const navGreenMat = new THREE.MeshBasicMaterial({ color: '#34d399' });

    // 1. Sculpted LatheGeometry aerodynamic fuselage (nose points toward -Z)
    const lathePts = [
      new THREE.Vector2(0.004, -1.28), // sharp pitot nose tip
      new THREE.Vector2(0.048, -1.12),
      new THREE.Vector2(0.108, -0.82),
      new THREE.Vector2(0.158, -0.45),
      new THREE.Vector2(0.205, -0.05),
      new THREE.Vector2(0.245, 0.32),
      new THREE.Vector2(0.238, 0.62),
      new THREE.Vector2(0.185, 0.78),
      new THREE.Vector2(0.004, 0.78),
    ];
    const bodyGeo = new THREE.LatheGeometry(lathePts, isSoft ? 16 : 24);
    bodyGeo.rotateX(Math.PI / 2);
    bodyGeo.scale(1.18, 0.74, 1.0); // Sleek flattened interceptor lifting-body profile
    ship.add(new THREE.Mesh(bodyGeo, hullMat));

    // 2. Dark thermal nose radome + pitot probe
    const radomeGeo = new THREE.ConeGeometry(0.068, 0.32, isSoft ? 12 : 16);
    radomeGeo.rotateX(-Math.PI / 2);
    const radome = new THREE.Mesh(radomeGeo, armorMat);
    radome.position.set(0, -0.005, -1.12);
    ship.add(radome);

    const probeGeo = new THREE.CylinderGeometry(0.004, 0.009, 0.24, 6);
    probeGeo.rotateX(Math.PI / 2);
    const probe = new THREE.Mesh(probeGeo, titaniumMat);
    probe.position.set(0, -0.005, -1.36);
    ship.add(probe);

    // 3. Multi-faceted glossy cockpit canopy + metallic frame collar
    const canopyBaseGeo = new THREE.CylinderGeometry(0.092, 0.128, 0.56, 12);
    canopyBaseGeo.rotateX(Math.PI / 2);
    canopyBaseGeo.scale(1.0, 0.52, 1.0);
    const canopyBase = new THREE.Mesh(canopyBaseGeo, armorMat);
    canopyBase.position.set(0, 0.115, -0.34);
    ship.add(canopyBase);

    const canopyGeo = new THREE.SphereGeometry(0.112, 16, 12);
    canopyGeo.scale(0.84, 0.58, 2.35);
    const canopyMesh = new THREE.Mesh(canopyGeo, canopyGlassMat);
    canopyMesh.position.set(0, 0.138, -0.32);
    ship.add(canopyMesh);

    const canopyArchGeo = new THREE.TorusGeometry(0.088, 0.009, 6, 14, Math.PI);
    const canopyArch = new THREE.Mesh(canopyArchGeo, titaniumMat);
    canopyArch.position.set(0, 0.125, -0.28);
    ship.add(canopyArch);

    // 4. Sculpted beveled swept Delta Wings with leading-edge titanium strakes
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.14, -0.32);
    wingShape.lineTo(0.56, -0.02);
    wingShape.lineTo(1.12, 0.42);
    wingShape.lineTo(1.16, 0.58);
    wingShape.lineTo(0.86, 0.62);
    wingShape.lineTo(0.54, 0.52);
    wingShape.lineTo(0.22, 0.56);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.011,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI / 2);

    const strakeShape = new THREE.Shape();
    strakeShape.moveTo(0.18, -0.28);
    strakeShape.lineTo(1.13, 0.42);
    strakeShape.lineTo(1.06, 0.46);
    strakeShape.lineTo(0.18, -0.18);
    strakeShape.closePath();
    const strakeGeo = new THREE.ExtrudeGeometry(strakeShape, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
    });
    strakeGeo.rotateX(Math.PI / 2);

    // Accent cyan energy trim stripe on each wing
    const stripeGeo = new THREE.BoxGeometry(0.68, 0.012, 0.022);

    const addWingSide = (sign) => {
      const wg = new THREE.Group();
      const wing = new THREE.Mesh(wingGeo, armorMat);
      wing.position.set(0, -0.025, 0.04);
      const strake = new THREE.Mesh(strakeGeo, titaniumMat);
      strake.position.set(0, -0.022, 0.04);
      const stripe = new THREE.Mesh(stripeGeo, accentGlowMat);
      stripe.position.set(0.62, 0.01, 0.35);
      stripe.rotation.y = -0.58;
      // Tapered swept forward canard fin
      const canardShape = new THREE.Shape();
      canardShape.moveTo(0, -0.14);
      canardShape.lineTo(0.28, 0.04);
      canardShape.lineTo(0.24, 0.11);
      canardShape.lineTo(0, 0.06);
      canardShape.closePath();
      const canardGeo = new THREE.ExtrudeGeometry(canardShape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.005,
        bevelSegments: 1,
      });
      canardGeo.rotateX(Math.PI / 2);
      const canard = new THREE.Mesh(canardGeo, hullMat);
      canard.position.set(0.11, 0.015, -0.58);
      // Wingtip rail pod + navigation strobe
      const podGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.32, 10);
      podGeo.rotateX(Math.PI / 2);
      const pod = new THREE.Mesh(podGeo, titaniumMat);
      pod.position.set(1.13, -0.032, 0.52);
      const tipLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.024, 10, 10),
        sign > 0 ? navGreenMat : navRedMat
      );
      tipLight.position.set(1.13, -0.032, 0.67);
      wg.add(wing, strake, stripe, canard, pod, tipLight);
      if (sign < 0) wg.scale.x = -1;
      return wg;
    };
    ship.add(addWingSide(1), addWingSide(-1));

    // 5. Sculpted tapered dorsal spine fairing + sleek swept-back canted vertical stabilizers
    const spinePts = [
      new THREE.Vector2(0.006, -0.18),
      new THREE.Vector2(0.068, 0.02),
      new THREE.Vector2(0.088, 0.28),
      new THREE.Vector2(0.072, 0.66),
      new THREE.Vector2(0.018, 0.88),
    ];
    const spineGeo = new THREE.LatheGeometry(spinePts, 12);
    spineGeo.rotateX(Math.PI / 2);
    spineGeo.scale(1.15, 0.62, 1.0);
    const spineMesh = new THREE.Mesh(spineGeo, armorMat);
    spineMesh.position.set(0, 0.125, -0.06);
    ship.add(spineMesh);

    const dorsalStrip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.58), accentGlowMat);
    dorsalStrip.position.set(0, 0.172, 0.24);
    ship.add(dorsalStrip);

    // Build profile in (z -> x, y -> y) then rotateY(-PI/2) so leading edge sweeps aft (+Z)
    const finShape = new THREE.Shape();
    finShape.moveTo(0.0, 0.0);
    finShape.lineTo(0.46, 0.0);
    finShape.lineTo(0.56, 0.28);
    finShape.lineTo(0.40, 0.30);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.006,
      bevelSegments: 1,
    });
    finGeo.translate(0, 0, -0.008);
    finGeo.rotateY(-Math.PI / 2);

    const finR = new THREE.Mesh(finGeo, hullMat);
    finR.position.set(0.21, 0.06, 0.28);
    finR.rotation.z = -0.34;
    const finL = new THREE.Mesh(finGeo, hullMat);
    finL.position.set(-0.21, 0.06, 0.28);
    finL.rotation.z = 0.34;
    ship.add(finR, finL);

    // 6. Twin sculpted engine nacelles, flared thruster bells, inner glowing turbines & shock-diamond ion plumes
    const nacelleGeo = new THREE.CylinderGeometry(0.105, 0.125, 0.72, isSoft ? 12 : 16);
    nacelleGeo.rotateX(Math.PI / 2);
    const nozzleBellGeo = new THREE.CylinderGeometry(0.072, 0.108, 0.24, isSoft ? 12 : 16);
    nozzleBellGeo.rotateX(Math.PI / 2);
    const innerRingGeo = new THREE.TorusGeometry(0.072, 0.011, 6, 16);

    const flameGeo = new THREE.ConeGeometry(0.095, 1.38, 14);
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.69);
    const flameMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const midFlameGeo = new THREE.ConeGeometry(0.062, 0.92, 12);
    midFlameGeo.rotateX(Math.PI / 2);
    midFlameGeo.translate(0, 0, 0.46);
    const midFlameMat = new THREE.MeshBasicMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const coreFlameGeo = new THREE.ConeGeometry(0.044, 0.56, 10);
    coreFlameGeo.rotateX(Math.PI / 2);
    coreFlameGeo.translate(0, 0, 0.28);
    const coreFlameMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const glowRingMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const flames = [];
    const cores = [];
    for (const xOff of [-0.155, 0.155]) {
      const nacelle = new THREE.Mesh(nacelleGeo, titaniumMat);
      nacelle.position.set(xOff, -0.01, 0.36);
      const bell = new THREE.Mesh(nozzleBellGeo, nozzleDarkMat);
      bell.position.set(xOff, -0.01, 0.78);
      const glowRing = new THREE.Mesh(innerRingGeo, glowRingMat);
      glowRing.position.set(xOff, -0.01, 0.88);
      const fl = new THREE.Mesh(flameGeo, flameMat);
      fl.position.set(xOff, -0.01, 0.88);
      const mf = new THREE.Mesh(midFlameGeo, midFlameMat);
      mf.position.set(xOff, -0.01, 0.88);
      const cr = new THREE.Mesh(coreFlameGeo, coreFlameMat);
      cr.position.set(xOff, -0.01, 0.88);
      ship.add(nacelle, bell, glowRing, fl, mf, cr);
      flames.push(fl, mf);
      cores.push(cr);
    }

    // Center aft impulse thruster accent
    const subNoz = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.14, 10).rotateX(Math.PI / 2), nozzleDarkMat);
    subNoz.position.set(0, 0.06, 0.76);
    const subCore = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), glowRingMat);
    subCore.position.set(0, 0.06, 0.82);
    ship.add(subNoz, subCore);

    return { ship, flames, cores };
  }

  function buildAtmosphereShell(THREE, radius, colorHex, intensity = 0.75) {
    return new THREE.Mesh(
      new THREE.SphereGeometry(radius, 28, 28),
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(colorHex) },
          uAlpha: { value: intensity },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mv.xyz;
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uAlpha;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vec3 viewDir = normalize(vViewPos);
            float rim = pow(1.0 - max(0.0, dot(viewDir, -normalize(vNormal))), 3.4);
            gl_FragColor = vec4(uColor, clamp(rim * uAlpha, 0.0, 0.85));
          }
        `,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
  }

  function buildWarpMoonTexture() {
    const w = 256;
    const h = 128;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#aeb3ba';
    ctx.fillRect(0, 0, w, h);
    let seed = 4421;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 8; i++) {
      const gx = rand() * w;
      const gy = (0.2 + rand() * 0.6) * h;
      const gr = 18 + rand() * 28;
      const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      g.addColorStop(0, 'rgba(62, 66, 72, 0.85)');
      g.addColorStop(1, 'rgba(130, 134, 140, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 90; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 1 + rand() * 6;
      ctx.fillStyle = 'rgba(54, 58, 64, 0.5)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(225, 229, 235, 0.45)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    return c;
  }

  function playWarpTransition(opts = {}) {
    cancelWarp();
    const cinMode = opts.mode === 'boarding' ? 'boarding' : 'entrance';
    const durationMs = Math.max(1800, Number(opts.durationMs || (cinMode === 'boarding' ? 8400 : 9000)));
    const targetLabel = opts.targetLabel || (cinMode === 'boarding' ? 'COCKPIT · MODO ESPAÇONAVE' : 'ORBIT-02 · SATELLITE OPERATIONS');
    const Core = root.NexusOrbitTrackCore;
    const shipCfg = opts.shipConfig || null;

    const overlay = document.createElement('div');
    overlay.className = 'hyperspace-warp-overlay';
    overlay.id = 'hyperspaceWarpOverlay';
    overlay.setAttribute('data-testid', 'spaceship-transition-overlay');
    overlay.setAttribute('data-cinematic-mode', cinMode);
    const muteIcon = (muted) => muted
      ? '<svg viewBox="0 0 18 18" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px"><path d="M9 3.5L5.2 6.8H2.8v4.4h2.4L9 14.5z"/><path d="M12.2 6.8l3.6 4.4M15.8 6.8l-3.6 4.4"/></svg>Mudo'
      : '<svg viewBox="0 0 18 18" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px"><path d="M9 3.5L5.2 6.8H2.8v4.4h2.4L9 14.5z"/><path d="M12 6.4a4.2 4.2 0 0 1 0 5.2M14.2 4.2a7 7 0 0 1 0 9.6"/></svg>Som';
    const initialMuted = Boolean(root.NexusSpaceAudio?.isMuted?.());
    overlay.innerHTML = `
      <canvas id="hyperspaceWarpCanvas" class="hyperspace-warp-canvas"></canvas>
      <div class="hyperspace-warp-hud spaceship-flight-hud">
        <p class="warp-eyebrow" id="warpPhaseLabel">${cinMode === 'boarding' ? 'EMBARQUE 1/4 · APROXIMAÇÃO DA ESPAÇONAVE' : 'ATO 1/4 · DECOLAGEM DO NÚCLEO NEXUS'}</p>
        <div class="warp-target-badge">${escapeHtml(targetLabel)}</div>
        <div class="warp-progress-rail"><div class="warp-progress-bar" id="warpProgressBar"></div></div>
        <div class="warp-meta-row">
          <span class="tabular-nums" id="warpTimerLabel">00:00 / 00:${String(Math.round(durationMs / 1000)).padStart(2, '0')}</span>
          <div class="warp-meta-actions">
            <button type="button" class="warp-skip-btn" id="warpMuteBtn" aria-label="Alternar áudio">${muteIcon(initialMuted)}</button>
            <button type="button" class="warp-skip-btn" id="warpSkipBtn" aria-label="Pular animação cinematográfica">Pular →</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const canvas = overlay.querySelector('#hyperspaceWarpCanvas');
    const pBar = overlay.querySelector('#warpProgressBar');
    const phaseLabelEl = overlay.querySelector('#warpPhaseLabel');
    const timerLabelEl = overlay.querySelector('#warpTimerLabel');
    const muteBtn = overlay.querySelector('#warpMuteBtn');
    const skipBtn = overlay.querySelector('#warpSkipBtn');
    const totalSecLabel = String(Math.round(durationMs / 1000)).padStart(2, '0');

    const unsubMute = root.NexusSpaceAudio?.onMuteChange?.((muted) => {
      if (muteBtn) muteBtn.innerHTML = muteIcon(muted);
    });
    if (muteBtn) {
      muteBtn.onclick = (e) => {
        e.stopPropagation();
        root.NexusSpaceAudio?.unlock?.();
        root.NexusSpaceAudio?.toggleMute?.();
      };
    }

    playSpaceshipAudio(durationMs / 1000, cinMode);

    let startTime = 0;
    let animId = 0;
    let fallbackTimer = 0;
    let cancelled = false;
    let threeCleanup = null;

    if (skipBtn) {
      skipBtn.onclick = (e) => {
        e.stopPropagation();
        finish();
      };
    }

    function finish() {
      if (cancelled) return;
      overlay.classList.add('warp-fade-out');
      setTimeout(() => {
        cleanup();
        if (typeof opts.onComplete === 'function') {
          opts.onComplete();
        }
      }, 280);
    }

    function cleanup() {
      cancelled = true;
      root.NexusSpaceAudio?.stopTransitionAudio?.();
      if (typeof unsubMute === 'function') unsubMute();
      if (animId) cancelAnimationFrame(animId);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (threeCleanup) threeCleanup();
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      activeWarp = null;
    }

    function computeFrameFallback(progress) {
      if (cinMode === 'boarding' && Core?.computeBoardingCinematicFrame) {
        const bf = Core.computeBoardingCinematicFrame(progress);
        return {
          ...bf,
          departureScale: 0.1,
          departureOpacity: 0,
          destScale: 1.0,
          destOpacity: 1.0,
          moonOpacity: 1.0,
          moonPos: { x: -11, y: 6, z: -26 },
        };
      }
      if (Core?.computeEntranceCinematicFrame) {
        return Core.computeEntranceCinematicFrame(progress);
      }
      if (Core?.computeSpaceshipFlightFrame) {
        return Core.computeSpaceshipFlightFrame(progress);
      }
      return {
        progress,
        act: 1,
        shipPos: { x: 0, y: 0, z: 2.2 - progress * 44.5 },
        shipRot: { x: 0, y: 0, z: 0 },
        camPos: { x: 0, y: 0.4, z: 5.5 - progress * 44.5 },
        camLookAt: { x: 0, y: 0, z: -6 - progress * 44.5 },
        camFov: 52,
        thrust: 1,
        departureScale: Math.max(0.1, 1 - progress),
        departureOpacity: Math.max(0, 1 - progress * 2),
        destScale: 0.2 + progress * 0.8,
        destOpacity: Math.min(1, progress * 2),
        moonOpacity: 0.85,
        moonPos: { x: -9.5, y: 4.5, z: -34 },
        phaseLabel: progress < 0.7 ? 'EM VOO ESPACIAL · RUMO À ÓRBITA ORBIT-02' : 'INSERÇÃO ORBITAL · ESTAÇÃO ORBITTRACK',
      };
    }

    function start2DFallback() {
      const ctx = canvas.getContext('2d');
      let w = (canvas.width = window.innerWidth);
      let h = (canvas.height = window.innerHeight);
      const onResize = () => {
        w = canvas.width = window.innerWidth;
        h = canvas.height = window.innerHeight;
      };
      window.addEventListener('resize', onResize);

      const stars = Array.from({ length: 180 }, () => ({
        x: (Math.random() - 0.5) * w * 1.8,
        y: (Math.random() - 0.5) * h * 1.8,
        z: Math.random() * w,
      }));

      function frame2d(now) {
        if (cancelled) return;
        if (!startTime) startTime = now;
        const progress = Math.min(1, (now - startTime) / durationMs);
        const f = computeFrameFallback(progress);
        if (pBar) pBar.style.width = `${Math.round(progress * 100)}%`;
        if (phaseLabelEl) phaseLabelEl.textContent = f.phaseLabel;

        ctx.fillStyle = '#040812';
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5;
        const cy = h * 0.5;

        for (const s of stars) {
          s.z -= 28;
          if (s.z <= 2) s.z = w;
          const sx = (s.x * 220) / s.z + cx;
          const sy = (s.y * 220) / s.z + cy;
          ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
          ctx.fillRect(sx, sy, 2.2, 2.2);
        }

        if (f.departureOpacity > 0.02) {
          ctx.save();
          ctx.globalAlpha = f.departureOpacity;
          const rDep = Math.min(w, h) * 0.32 * f.departureScale;
          ctx.beginPath();
          ctx.arc(cx - progress * 90, cy + 95 + progress * 140, rDep, 0, Math.PI * 2);
          ctx.fillStyle = '#071326';
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        if (f.destOpacity > 0.02) {
          ctx.save();
          ctx.globalAlpha = f.destOpacity;
          const rDest = Math.min(w, h) * 0.34 * f.destScale;
          const grad = ctx.createRadialGradient(cx - rDest * 0.3, cy - rDest * 0.3, rDest * 0.1, cx, cy, rDest);
          grad.addColorStop(0, '#38a3d8');
          grad.addColorStop(0.55, '#0e4c85');
          grad.addColorStop(1, '#061a38');
          ctx.beginPath();
          ctx.arc(cx, cy, rDest, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        const shipScale = 1.0 - progress * 0.32;
        const shipPx = cx + f.shipPos.x * 35;
        const shipPy = cy + 60 - progress * 65;
        ctx.save();
        ctx.translate(shipPx, shipPy);
        ctx.scale(shipScale, shipScale);
        ctx.rotate(f.shipRot.z * 0.5);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.beginPath();
        ctx.moveTo(-12, 18);
        ctx.lineTo(0, 62 + f.thrust * 24);
        ctx.lineTo(12, 18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(44, 20);
        ctx.lineTo(12, 14);
        ctx.lineTo(0, 24);
        ctx.lineTo(-12, 14);
        ctx.lineTo(-44, 20);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (progress < 1) {
          animId = requestAnimationFrame(frame2d);
        } else {
          window.removeEventListener('resize', onResize);
          finish();
        }
      }
      threeCleanup = () => window.removeEventListener('resize', onResize);
      animId = requestAnimationFrame(frame2d);
    }

    (async () => {
      try {
        const THREE = await import('/vendor/three/three.module.js');
        if (cancelled) return;

        let isSoftHint = Boolean(navigator.webdriver);
        try {
          const probe = document.createElement('canvas');
          const pgl = probe.getContext('webgl2') || probe.getContext('webgl');
          const ext = pgl?.getExtension?.('WEBGL_debug_renderer_info');
          const gpuStr = ext ? String(pgl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
          if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuStr)) {
            isSoftHint = true;
          }
          pgl?.getExtension?.('WEBGL_lose_context')?.loseContext();
        } catch {}

        const renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: !isSoftHint,
          alpha: false,
          preserveDrawingBuffer: isSoftHint,
          powerPreference: 'high-performance',
        });
        const gl = renderer.getContext();
        const ext = gl?.getExtension?.('WEBGL_debug_renderer_info');
        const gpuStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
        const isSoft = isSoftHint || /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuStr);

        renderer.setPixelRatio(isSoft ? 0.75 : Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.18;
        renderer.setClearColor('#030712', 1);

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2('#030712', 0.0022);
        const envRT = buildOrbitalStudioEnv(THREE, renderer);
        scene.environment = envRT.texture;
        const pbrMaps = buildAeroPanelMaps(THREE);

        const camera = new THREE.PerspectiveCamera(48, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 260);

        // Balanced warm/cool studio aerospace lighting
        scene.add(new THREE.HemisphereLight('#a8d8ff', '#0c1f3d', 1.15));
        const sunKey = new THREE.DirectionalLight('#fff4e0', 2.45);
        sunKey.position.set(14, 10, 14);
        scene.add(sunKey);
        const rimLight = new THREE.DirectionalLight('#38bdf8', 1.45);
        rimLight.position.set(-12, 6, -12);
        scene.add(rimLight);

        // 1. Departure Globe (NEXUS Cyberpunk Earth — 100% luminous & prominently framed from frame 0!)
        const depGroup = new THREE.Group();
        depGroup.position.set(0, -1.55, -2.4);
        const depTex = new THREE.CanvasTexture(buildPlanetTexture('cyberpunk'));
        depTex.colorSpace = THREE.SRGBColorSpace;
        const depMat = isSoft
          ? new THREE.MeshLambertMaterial({ map: depTex, emissive: '#0e6ca8', emissiveIntensity: 1.05, transparent: true, opacity: 1 })
          : new THREE.MeshStandardMaterial({
              map: depTex,
              roughness: 0.58,
              metalness: 0.18,
              emissive: '#0e6ca8',
              emissiveIntensity: 1.08,
              transparent: true,
              opacity: 1,
            });
        const segDep = isSoft ? 24 : 42;
        const depGlobe = new THREE.Mesh(new THREE.SphereGeometry(2.65, segDep, segDep), depMat);
        const depAtmos = buildAtmosphereShell(THREE, 2.88, '#4be0ff', 0.92);
        const depRing = new THREE.Mesh(
          new THREE.TorusGeometry(3.22, 0.025, 6, isSoft ? 56 : 96),
          new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.65 })
        );
        depRing.rotation.set(1.25, 0.25, -0.15);
        depGroup.add(depGlobe, depAtmos, depRing);
        scene.add(depGroup);

        // 1b. Space Gallery: Milky Way & Multi-Color Nebula Sky Dome
        const galleryTexs = [];
        const makeMilkyWayTexture = () => {
          const w = isSoft ? 512 : 1024;
          const h = isSoft ? 256 : 512;
          const cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          const g = cv.getContext('2d');
          const bg = g.createLinearGradient(0, 0, 0, h);
          bg.addColorStop(0, '#02050d');
          bg.addColorStop(0.5, '#071226');
          bg.addColorStop(1, '#02040a');
          g.fillStyle = bg;
          g.fillRect(0, 0, w, h);

          // Diagonal Milky Way luminous band
          g.save();
          g.translate(w * 0.5, h * 0.5);
          g.rotate(-0.34);
          const band = g.createLinearGradient(0, -h * 0.34, 0, h * 0.34);
          band.addColorStop(0, 'rgba(30,64,175,0)');
          band.addColorStop(0.32, 'rgba(56,112,210,0.22)');
          band.addColorStop(0.5, 'rgba(186,216,255,0.42)');
          band.addColorStop(0.68, 'rgba(124,92,200,0.20)');
          band.addColorStop(1, 'rgba(30,64,175,0)');
          g.fillStyle = band;
          g.fillRect(-w * 0.85, -h * 0.34, w * 1.7, h * 0.68);
          g.restore();

          // Soft cosmic emission nebula clouds (blue, violet-slate, warm amber core)
          const nebulae = [
            [w * 0.22, h * 0.42, w * 0.20, 'rgba(56,189,248,0.26)'],
            [w * 0.72, h * 0.36, w * 0.22, 'rgba(139,92,246,0.20)'],
            [w * 0.52, h * 0.54, w * 0.16, 'rgba(251,191,36,0.16)'],
            [w * 0.84, h * 0.64, w * 0.15, 'rgba(14,165,233,0.18)'],
            [w * 0.14, h * 0.68, w * 0.14, 'rgba(244,114,182,0.12)'],
          ];
          for (const [cx, cy, rad, col] of nebulae) {
            const rg = g.createRadialGradient(cx, cy, 4, cx, cy, rad);
            rg.addColorStop(0, col);
            rg.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = rg;
            g.beginPath();
            g.arc(cx, cy, rad, 0, Math.PI * 2);
            g.fill();
          }

          // Micro star dust peppered through Milky Way
          const dots = isSoft ? 420 : 1200;
          for (let i = 0; i < dots; i++) {
            const px = Math.random() * w;
            const py = Math.random() * h;
            const sz = Math.random() < 0.1 ? 1.8 : 0.9;
            g.fillStyle = i % 5 === 0 ? 'rgba(255,238,200,0.85)' : (i % 3 === 0 ? 'rgba(186,230,255,0.85)' : 'rgba(255,255,255,0.65)');
            g.fillRect(px, py, sz, sz);
          }

          const tex = new THREE.CanvasTexture(cv);
          tex.colorSpace = THREE.SRGBColorSpace;
          galleryTexs.push(tex);
          return tex;
        };
        const galleryDome = new THREE.Mesh(
          new THREE.SphereGeometry(95, 24, 16),
          new THREE.MeshBasicMaterial({ map: makeMilkyWayTexture(), side: THREE.BackSide, depthWrite: false, fog: false })
        );
        scene.add(galleryDome);

        // 1c. Space Gallery: Distant Real Planets (Mars, Jupiter, Saturn w/ rings, Sun w/ corona)
        const makeGalleryPlanetTex = (kind) => {
          const cv = document.createElement('canvas');
          cv.width = 256;
          cv.height = 128;
          const g = cv.getContext('2d');
          if (kind === 'mars') {
            g.fillStyle = '#b94a28';
            g.fillRect(0, 0, 256, 128);
            for (let i = 0; i < 65; i++) {
              g.fillStyle = i % 2 === 0 ? 'rgba(72,24,10,0.42)' : 'rgba(232,140,94,0.3)';
              g.beginPath();
              g.ellipse(Math.random() * 256, Math.random() * 128, 6 + Math.random() * 22, 4 + Math.random() * 10, 0.2, 0, Math.PI * 2);
              g.fill();
            }
            g.fillStyle = 'rgba(245,248,255,0.9)';
            g.fillRect(0, 0, 256, 9);
            g.fillRect(0, 119, 256, 9);
          } else if (kind === 'jupiter') {
            const cols = ['#e6ccb0', '#c08252', '#f3e5d0', '#9f5732', '#e8cfb0', '#8b4929', '#f5e8d4', '#b46f40'];
            cols.forEach((col, i) => {
              g.fillStyle = col;
              g.fillRect(0, (i / cols.length) * 128, 256, 18);
            });
            g.fillStyle = '#b93b22';
            g.beginPath();
            g.ellipse(148, 76, 20, 11, 0, 0, Math.PI * 2);
            g.fill();
          } else if (kind === 'saturn') {
            const cols = ['#efe1bd', '#d4ba7f', '#f6ecd2', '#c5a460', '#ead59d', '#ceb170'];
            cols.forEach((col, i) => {
              g.fillStyle = col;
              g.fillRect(0, (i / cols.length) * 128, 256, 24);
            });
          } else if (kind === 'sun') {
            const sg = g.createLinearGradient(0, 0, 256, 128);
            sg.addColorStop(0, '#ffd466');
            sg.addColorStop(0.5, '#ff8b1f');
            sg.addColorStop(1, '#ffe07d');
            g.fillStyle = sg;
            g.fillRect(0, 0, 256, 128);
          }
          const t = new THREE.CanvasTexture(cv);
          t.colorSpace = THREE.SRGBColorSpace;
          galleryTexs.push(t);
          return t;
        };

        const makeRingTex = () => {
          const cv = document.createElement('canvas');
          cv.width = 256;
          cv.height = 16;
          const g = cv.getContext('2d');
          const rg = g.createLinearGradient(0, 0, 256, 0);
          rg.addColorStop(0, 'rgba(215,190,135,0)');
          rg.addColorStop(0.22, 'rgba(240,220,170,0.85)');
          rg.addColorStop(0.52, 'rgba(20,16,12,0.12)');
          rg.addColorStop(0.75, 'rgba(245,228,185,0.9)');
          rg.addColorStop(1, 'rgba(200,180,135,0)');
          g.fillStyle = rg;
          g.fillRect(0, 0, 256, 16);
          const t = new THREE.CanvasTexture(cv);
          t.colorSpace = THREE.SRGBColorSpace;
          galleryTexs.push(t);
          return t;
        };

        const galleryPlanets = [];
        const addGalleryPlanet = (id, x, y, z, r, ringed = false) => {
          const grp = new THREE.Group();
          grp.position.set(x, y, z);
          const tex = makeGalleryPlanetTex(id);
          const mat = id === 'sun'
            ? new THREE.MeshBasicMaterial({ map: tex })
            : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.04, emissive: id === 'mars' ? '#2c0f08' : '#1b1610', emissiveIntensity: 0.35 });
          const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, isSoft ? 16 : 28, isSoft ? 12 : 20), mat);
          grp.add(mesh);
          if (ringed) {
            const rg = new THREE.RingGeometry(r * 1.38, r * 2.48, isSoft ? 36 : 72);
            const pa = rg.attributes.position;
            const ua = rg.attributes.uv;
            for (let i = 0; i < pa.count; i++) {
              const dist = Math.hypot(pa.getX(i), pa.getY(i));
              ua.setXY(i, (dist - r * 1.38) / (r * 1.1), 0.5);
            }
            const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: makeRingTex(), side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
            ring.rotation.set(Math.PI * 0.42, 0.25, -0.3);
            grp.add(ring);
          }
          if (id === 'sun') {
            const coronaCv = document.createElement('canvas');
            coronaCv.width = 256; coronaCv.height = 256;
            const cg = coronaCv.getContext('2d');
            const crg = cg.createRadialGradient(128, 128, 12, 128, 128, 128);
            crg.addColorStop(0, 'rgba(255,244,200,0.95)');
            crg.addColorStop(0.32, 'rgba(255,155,48,0.48)');
            crg.addColorStop(1, 'rgba(255,90,0,0)');
            cg.fillStyle = crg;
            cg.fillRect(0, 0, 256, 256);
            const coronaTex = new THREE.CanvasTexture(coronaCv);
            coronaTex.colorSpace = THREE.SRGBColorSpace;
            galleryTexs.push(coronaTex);
            const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: coronaTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
            corona.scale.set(r * 5.2, r * 5.2, 1);
            grp.add(corona);
          }
          scene.add(grp);
          galleryPlanets.push(mesh);
        };
        addGalleryPlanet('mars', -19.5, 5.2, -32.0, 1.85, false);
        addGalleryPlanet('jupiter', 24.5, -1.8, -48.0, 3.6, false);
        addGalleryPlanet('saturn', -25.0, 7.6, -64.0, 2.55, true);
        addGalleryPlanet('sun', 34.0, 14.5, -72.0, 4.4, false);

        // 1d. Instanced Asteroid Belt flanking the outer flight corridor (never blocking hero planets)
        const astCount = isSoft ? 44 : 110;
        const astGeo = new THREE.DodecahedronGeometry(0.18, 0);
        const astMat = new THREE.MeshStandardMaterial({ color: '#788496', roughness: 0.94, metalness: 0.08 });
        const astInst = new THREE.InstancedMesh(astGeo, astMat, astCount);
        const astDummy = new THREE.Object3D();
        const astTint = new THREE.Color();
        for (let i = 0; i < astCount; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          astDummy.position.set(
            side * (9.5 + Math.random() * 18.0),
            (Math.random() - 0.5) * 14.0,
            -8 - Math.random() * 48
          );
          astDummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
          const sc = 0.45 + Math.random() * 1.1;
          astDummy.scale.set(sc * (0.8 + Math.random() * 0.4), sc * (0.65 + Math.random() * 0.45), sc);
          astDummy.updateMatrix();
          astInst.setMatrixAt(i, astDummy.matrix);
          const shade = 0.42 + Math.random() * 0.32;
          astTint.setRGB(shade, shade * 0.96, shade * 0.92);
          astInst.setColorAt(i, astTint);
        }
        astInst.instanceMatrix.needsUpdate = true;
        if (astInst.instanceColor) astInst.instanceColor.needsUpdate = true;
        astInst.computeBoundingSphere();
        scene.add(astInst);

        // 1e. Glowing Comet with soft feathered radial/linear gradient tail
        const cometGroup = new THREE.Group();
        cometGroup.position.set(14, 7.5, -24);
        const cometHead = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 12, 10),
          new THREE.MeshBasicMaterial({ color: '#f0f9ff' })
        );
        const tailCv = document.createElement('canvas');
        tailCv.width = 256;
        tailCv.height = 64;
        const tg = tailCv.getContext('2d');
        const tGrad = tg.createLinearGradient(0, 32, 256, 32);
        tGrad.addColorStop(0, 'rgba(224,242,254,0.9)');
        tGrad.addColorStop(0.22, 'rgba(125,211,252,0.52)');
        tGrad.addColorStop(0.65, 'rgba(56,189,248,0.14)');
        tGrad.addColorStop(1, 'rgba(56,189,248,0)');
        tg.fillStyle = tGrad;
        tg.fillRect(0, 0, 256, 64);
        const vMask = tg.createLinearGradient(0, 0, 0, 64);
        vMask.addColorStop(0, 'rgba(0,0,0,1)');
        vMask.addColorStop(0.5, 'rgba(0,0,0,0)');
        vMask.addColorStop(1, 'rgba(0,0,0,1)');
        tg.globalCompositeOperation = 'destination-out';
        tg.fillStyle = vMask;
        tg.fillRect(0, 0, 256, 64);
        const tailTex = new THREE.CanvasTexture(tailCv);
        tailTex.colorSpace = THREE.SRGBColorSpace;
        galleryTexs.push(tailTex);
        const cometTail = new THREE.Mesh(
          new THREE.PlaneGeometry(9.5, 1.5),
          new THREE.MeshBasicMaterial({ map: tailTex, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
        );
        cometTail.position.set(4.75, 0.35, 0);
        cometTail.rotation.z = 0.07;
        cometGroup.add(cometHead, cometTail);
        scene.add(cometGroup);

        // 1f. Crossing Orbital Stations & Satellites along the corridor
        const gallerySats = [];
        const makeCorridorSatellite = (scale = 1) => {
          const g = new THREE.Group();
          const bus = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.32, 0.42),
            new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.85, roughness: 0.28 })
          );
          const wingMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', emissive: '#0c2d6b', emissiveIntensity: 0.45, metalness: 0.5, roughness: 0.22 });
          const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.36), wingMat);
          wingL.position.x = -0.84;
          const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.36), wingMat);
          wingR.position.x = 0.84;
          const dish = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.06, 0.14, 12),
            new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.65, roughness: 0.3 })
          );
          dish.position.set(0, 0.22, 0);
          g.add(bus, wingL, wingR, dish);
          g.scale.setScalar(scale);
          return g;
        };
        [
          { x: -3.9, y: 1.8, z: -11.5, s: 1.0, spd: 0.9 },
          { x: 4.5, y: -1.1, z: -22.0, s: 1.25, spd: -0.7 },
          { x: -4.2, y: 2.3, z: -34.0, s: 1.1, spd: 0.8 },
        ].forEach((cfg) => {
          const s = makeCorridorSatellite(cfg.s);
          s.position.set(cfg.x, cfg.y, cfg.z);
          scene.add(s);
          gallerySats.push({ mesh: s, baseX: cfg.x, baseY: cfg.y, baseZ: cfg.z, spd: cfg.spd });
        });

        // 2. Destination Globe (OrbitTrack Sunlit NASA Earth + Atmospheric Halo + Dual Cyan Rings)
        const destGroup = new THREE.Group();
        destGroup.position.set(0, 0.12, -44);
        const destTex = new THREE.CanvasTexture(buildPlanetTexture('orbittrack'));
        destTex.colorSpace = THREE.SRGBColorSpace;
        const destMat = isSoft
          ? new THREE.MeshLambertMaterial({ map: destTex, emissive: '#0d2e54', emissiveIntensity: 0.24, transparent: true, opacity: 0 })
          : new THREE.MeshStandardMaterial({
              map: destTex,
              roughness: 0.65,
              metalness: 0.08,
              transparent: true,
              opacity: 0,
            });
        const segDest = isSoft ? 28 : 48;
        const DEST_EARTH_R = 3.55;
        const destGlobe = new THREE.Mesh(new THREE.SphereGeometry(DEST_EARTH_R, segDest, segDest), destMat);
        const destAtmos = buildAtmosphereShell(THREE, 3.88, '#4be0ff', 0.85);
        destGroup.add(destGlobe, destAtmos);

        const orbitRingMat = new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.85,
        });
        const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(4.32, 0.036, 8, isSoft ? 56 : 108), orbitRingMat);
        orbitRing.rotation.set(1.12, 0.42, 0.18);
        const orbitRingCrossMat = new THREE.MeshBasicMaterial({
          color: '#7dd3fc',
          transparent: true,
          opacity: 0.42,
        });
        const orbitRingCross = new THREE.Mesh(new THREE.TorusGeometry(4.18, 0.022, 6, isSoft ? 48 : 96), orbitRingCrossMat);
        orbitRingCross.rotation.set(0.72, -0.58, 0.86);
        // Subtle 5.1° lunar orbit ring centered at destination Earth
        const destLunarRingMat = new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.24 });
        const destLunarRing = new THREE.Mesh(new THREE.TorusGeometry(8.8, 0.022, 6, isSoft ? 56 : 108), destLunarRingMat);
        destLunarRing.rotation.x = Math.PI / 2 - (5.145 * Math.PI) / 180;
        destGroup.add(orbitRing, orbitRingCross, destLunarRing);
        scene.add(destGroup);

        // 2b. Cratered Moon at real 27.3% diameter ratio orbiting destination Earth
        const moonTex = new THREE.CanvasTexture(buildWarpMoonTexture());
        moonTex.colorSpace = THREE.SRGBColorSpace;
        const moonMat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: moonTex,
          roughness: 0.94,
          metalness: 0.02,
          transparent: true,
          opacity: 0,
        });
        const moonMesh = new THREE.Mesh(
          new THREE.SphereGeometry(DEST_EARTH_R * 0.2727, isSoft ? 20 : 36, isSoft ? 20 : 36),
          moonMat
        );
        moonMesh.position.set(-7.5, 0.65, -40);
        scene.add(moonMesh);

        // Upgrade destination Earth & Moon with real NASA textures as they resolve
        const warpNasaTexs = [];
        const tLoader = new THREE.TextureLoader();
        tLoader.load('/assets/space/earth-day.jpg', (tex) => {
          if (cancelled) { tex.dispose(); return; }
          tex.colorSpace = THREE.SRGBColorSpace;
          destMat.map = tex;
          destMat.color.set('#e0f4ff');
          destMat.needsUpdate = true;
          depMat.map = tex;
          depMat.color.set('#d8f4ff');
          depMat.emissiveIntensity = 0.68;
          depMat.needsUpdate = true;
          warpNasaTexs.push(tex);
        }, undefined, () => {});
        tLoader.load('/assets/space/moon-color.jpg', (tex) => {
          if (cancelled) { tex.dispose(); return; }
          tex.colorSpace = THREE.SRGBColorSpace;
          moonMat.map = tex;
          moonMat.needsUpdate = true;
          warpNasaTexs.push(tex);
        }, undefined, () => {});

        // 3. Forza 5–Tier PBR Clearcoat Multi-Part Spaceship (tints match customized Hangar loadout)
        const { ship, flames, cores } = buildProceduralSpaceship(THREE, isSoft, pbrMaps);
        if (shipCfg?.primaryColor) {
          ship.traverse((child) => {
            if (child.isMesh && child.material?.color && child.geometry?.type === 'LatheGeometry') {
              child.material.color.set(shipCfg.primaryColor);
            }
          });
        }
        if (shipCfg?.thrusterStyle === 'plasma_amber') {
          flames.forEach((fl) => { if (fl.material?.color) fl.material.color.set('#f59e0b'); });
        } else if (shipCfg?.thrusterStyle === 'cryo_white') {
          flames.forEach((fl) => { if (fl.material?.color) fl.material.color.set('#dbeafe'); });
        }
        scene.add(ship);

        // 4. Pooled 3D Starfield + Warp Streak Lines along Flight Corridor
        const starCount = isSoft ? 260 : 720;
        const starGeo = new THREE.BufferGeometry();
        const starPos = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
          starPos[i * 3] = (Math.random() - 0.5) * 62;
          starPos[i * 3 + 1] = (Math.random() - 0.5) * 38;
          starPos[i * 3 + 2] = -8 - Math.random() * 76;
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
        const starSpriteTex = buildStarSpriteTexture(THREE);
        const starMat = new THREE.PointsMaterial({
          color: '#f0f7ff',
          map: starSpriteTex,
          size: 0.18,
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          alphaTest: 0.08,
        });
        scene.add(new THREE.Points(starGeo, starMat));

        const streakCount = isSoft ? 48 : 140;
        const streakPos = new Float32Array(streakCount * 6);
        for (let i = 0; i < streakCount; i++) {
          const sx = (Math.random() - 0.5) * 26;
          const sy = (Math.random() - 0.5) * 16;
          const sz = 2 - Math.random() * 54;
          const len = 1.4 + Math.random() * 3.8;
          if (Math.hypot(sx, sy) < 2.2) continue;
          const base = i * 6;
          streakPos[base] = sx;
          streakPos[base + 1] = sy;
          streakPos[base + 2] = sz;
          streakPos[base + 3] = sx;
          streakPos[base + 4] = sy;
          streakPos[base + 5] = sz - len;
        }
        const streakGeo = new THREE.BufferGeometry();
        streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
        const streakMat = new THREE.LineBasicMaterial({
          color: '#7dd3fc',
          transparent: true,
          opacity: 0.36,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        scene.add(new THREE.LineSegments(streakGeo, streakMat));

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
          try { depTex.dispose(); } catch {}
          try { destTex.dispose(); } catch {}
          try { moonTex.dispose(); } catch {}
          galleryTexs.forEach((t) => { try { t.dispose(); } catch {} });
          warpNasaTexs.forEach((t) => { try { t.dispose(); } catch {} });
          try { pbrMaps.bumpTex.dispose(); pbrMaps.roughTex.dispose(); pbrMaps.carbonTex.dispose(); } catch {}
          try { starSpriteTex.dispose(); } catch {}
          try { envRT.dispose(); } catch {}
          scene.traverse((obj) => {
            if (obj.geometry) try { obj.geometry.dispose(); } catch {}
            if (obj.material) try { obj.material.dispose(); } catch {}
          });
          try { renderer.dispose(); } catch {}
        };

        const lookTarget = new THREE.Vector3();

        function scheduleAfterDraw(cb) {
          if (gl && typeof gl.fenceSync === 'function') {
            const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush();
            const poll = () => {
              if (cancelled) {
                try { if (sync) gl.deleteSync(sync); } catch {}
                return;
              }
              const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
              if (state === gl.UNSIGNALED) {
                fallbackTimer = setTimeout(poll, 16);
              } else {
                try { if (sync) gl.deleteSync(sync); } catch {}
                fallbackTimer = setTimeout(() => {
                  animId = requestAnimationFrame(cb);
                }, 220);
              }
            };
            fallbackTimer = setTimeout(poll, 16);
          } else {
            fallbackTimer = setTimeout(() => {
              animId = requestAnimationFrame(cb);
            }, 240);
          }
        }

        function frame3d(now) {
          if (cancelled) return;
          if (!startTime) startTime = now;
          const progress = Math.min(1, (now - startTime) / durationMs);
          const f = computeFrameFallback(progress);

          if (pBar) pBar.style.width = `${Math.round(progress * 100)}%`;
          if (phaseLabelEl) phaseLabelEl.textContent = f.phaseLabel;
          if (timerLabelEl) {
            const curSec = String(Math.floor((progress * durationMs) / 1000)).padStart(2, '0');
            timerLabelEl.textContent = `00:${curSec} / 00:${totalSecLabel}`;
          }

          ship.position.set(f.shipPos.x, f.shipPos.y, f.shipPos.z);
          ship.rotation.set(f.shipRot.x, f.shipRot.y, f.shipRot.z);

          const flamePulse = 0.8 + Math.sin(now * 0.05) * 0.2;
          for (const fl of flames) fl.scale.set(1, 1, f.thrust * 1.45 * flamePulse);
          for (const cr of cores) cr.scale.set(1, 1, f.thrust * 1.2 * flamePulse);

          depGroup.scale.setScalar(f.departureScale);
          depGlobe.rotation.y += 0.008;
          depMat.opacity = f.departureOpacity;
          depRing.material.opacity = 0.65 * f.departureOpacity;
          depAtmos.material.uniforms.uAlpha.value = 0.92 * f.departureOpacity;

          destGroup.scale.setScalar(f.destScale);
          destGlobe.rotation.y += 0.006;
          destMat.opacity = f.destOpacity;
          destAtmos.material.uniforms.uAlpha.value = 0.85 * f.destOpacity;
          orbitRingMat.opacity = 0.85 * f.destOpacity;
          orbitRingCrossMat.opacity = 0.42 * f.destOpacity;
          destLunarRingMat.opacity = 0.26 * f.destOpacity;

          moonMat.opacity = Number(f.moonOpacity ?? 0.72);
          if (f.moonPos) moonMesh.position.set(f.moonPos.x, f.moonPos.y, f.moonPos.z);
          moonMesh.rotation.y += 0.003;

          // Animate gallery planets, comet & crossing corridor satellites
          for (const gp of galleryPlanets) gp.rotation.y += 0.004;
          astInst.rotation.z += 0.0005;
          cometGroup.position.set(14 - progress * 28, 7.5 - progress * 2.8, -24 - progress * 10);
          for (const s of gallerySats) {
            s.mesh.position.x = s.baseX + Math.sin(progress * Math.PI * 1.6) * s.spd * 2.4;
            s.mesh.rotation.y += 0.012;
          }

          streakMat.opacity = cinMode === 'boarding'
            ? 0.06
            : (0.10 + Math.sin(progress * Math.PI) * 0.46);

          if (Math.abs(camera.fov - f.camFov) > 0.08) {
            camera.fov = f.camFov;
            camera.updateProjectionMatrix();
          }
          camera.position.set(f.camPos.x, f.camPos.y, f.camPos.z);
          lookTarget.set(f.camLookAt.x, f.camLookAt.y, f.camLookAt.z);
          camera.lookAt(lookTarget);

          renderer.render(scene, camera);

          if (progress < 1) {
            if (isSoft) {
              scheduleAfterDraw(frame3d);
            } else {
              animId = requestAnimationFrame(frame3d);
            }
          } else {
            finish();
          }
        }

        animId = requestAnimationFrame(frame3d);
      } catch {
        if (!cancelled) start2DFallback();
      }
    })();

    activeWarp = { cleanup };
  }

  function cancelWarp() {
    if (activeWarp) {
      activeWarp.cleanup();
      activeWarp = null;
    }
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  root.NexusHyperspaceWarp = {
    playWarpTransition,
    playSpaceshipTransition: playWarpTransition,
    cancelWarp,
  };
})(typeof window !== 'undefined' ? window : this);
