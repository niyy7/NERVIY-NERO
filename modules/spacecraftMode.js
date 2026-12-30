(function (root) {
  const Physics = root.NexusSpacecraftPhysicsCore || null;

  let instance = null;

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  function createNoise(seed = 17) {
    const hash = (ix, iy) => {
      let n = (Math.imul((ix + seed) | 0, 374761393) + Math.imul((iy + seed * 3) | 0, 668265263)) ^ 0x5bf03635;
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
      const a = hash(ix, iy);
      const b = hash(ix + 1, iy);
      const c = hash(ix, iy + 1);
      const d = hash(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    const fbm = (x, y) => (
      smooth(x, y) * 0.52
      + smooth(x * 2.08 + 7.1, y * 2.08 + 2.9) * 0.27
      + smooth(x * 4.21 + 17.3, y * 4.21 + 11.4) * 0.14
      + smooth(x * 8.43 + 29.7, y * 8.43 + 21.8) * 0.07
    );
    return { smooth, fbm };
  }

  function buildEarthDayNightTextures(isSoft = false) {
    const w = isSoft ? 512 : 768;
    const h = isSoft ? 256 : 384;
    const dayC = document.createElement('canvas');
    dayC.width = w;
    dayC.height = h;
    const dCtx = dayC.getContext('2d');
    const dImg = dCtx.createImageData(w, h);

    const nightC = document.createElement('canvas');
    nightC.width = w;
    nightC.height = h;
    const nCtx = nightC.getContext('2d');
    const nImg = nCtx.createImageData(w, h);

    const { fbm, smooth } = createNoise(41);
    const { fbm: cloudFbm, smooth: cloudSmooth } = createNoise(97);
    const smoothstep = (e0, e1, v) => {
      const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let y = 0; y < h; y++) {
      const ny = y / h;
      const absLat = Math.abs(ny - 0.5) * 2.0;
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const theta = nx * Math.PI * 2;
        const tx = Math.cos(theta) * 1.48 + 3.2;
        const tz = Math.sin(theta) * 1.48 + 3.2;
        const elev = fbm(tx + tz * 0.35, ny * 3.4 + 1.2) * 0.78
          + smooth(nx * 14.0, ny * 7.0) * 0.15
          + smooth(nx * 28.0, ny * 14.0) * 0.07;

        const desert = Math.exp(-Math.pow((absLat - 0.28) * 5.0, 2));
        const polar = smoothstep(0.76, 0.9, absLat);
        const shelf = smoothstep(0.41, 0.506, elev);

        const ocR = 8 + shelf * 28;
        const ocG = 48 + shelf * 114;
        const ocB = 118 + shelf * 88;

        const hLand = smoothstep(0.5, 0.84, elev);
        const aridity = Math.min(1, desert * 1.05 + smooth(tx * 1.8, ny * 4.2) * 0.32);
        const fR = 26 + hLand * 42;
        const fG = 92 + hLand * 52;
        const fB = 40 + hLand * 24;
        const desR = 176 + hLand * 28;
        const desG = 148 + hLand * 22;
        const desB = 96 + hLand * 18;
        let lR = fR * (1 - aridity * 0.68) + desR * (aridity * 0.68);
        let lG = fG * (1 - aridity * 0.68) + desG * (aridity * 0.68);
        let lB = fB * (1 - aridity * 0.68) + desB * (aridity * 0.68);

        if (hLand > 0.68) {
          const snow = smoothstep(0.68, 0.94, hLand) * 0.72;
          lR = lR * (1 - snow) + 236 * snow;
          lG = lG * (1 - snow) + 242 * snow;
          lB = lB * (1 - snow) + 250 * snow;
        }

        const landMask = smoothstep(0.496, 0.508, elev);
        let r = ocR * (1 - landMask) + lR * landMask;
        let g = ocG * (1 - landMask) + lG * landMask;
        let b = ocB * (1 - landMask) + lB * landMask;

        r = r * (1 - polar) + 236 * polar;
        g = g * (1 - polar) + 244 * polar;
        b = b * (1 - polar) + 254 * polar;

        const swirl = cloudSmooth(tx * 1.15, ny * 3.1) * 0.6;
        const cm = Math.max(0, cloudFbm(tx * 2.1 + swirl + ny * 1.35, ny * 5.6 + 2.4) - 0.5) * 2.45;
        const ca = Math.min(0.76, Math.max(0, cm));
        if (ca > 0.03) {
          r = r * (1 - ca) + 248 * ca;
          g = g * (1 - ca) + 251 * ca;
          b = b * (1 - ca) + 255 * ca;
        }

        const idx = (y * w + x) * 4;
        dImg.data[idx] = Math.max(0, Math.min(255, r));
        dImg.data[idx + 1] = Math.max(0, Math.min(255, g));
        dImg.data[idx + 2] = Math.max(0, Math.min(255, b));
        dImg.data[idx + 3] = 255;

        // Golden city lights along habitable coastlines & temperate belts
        const coastBand = landMask > 0.55 && hLand < 0.34 && absLat < 0.68 ? 1 : 0;
        const citySeed = smooth(nx * 46.0 + 3.1, ny * 26.0 + 8.4) * smooth(nx * 19.0, ny * 12.0);
        const lit = coastBand && citySeed > 0.38 ? Math.min(1, (citySeed - 0.38) * 3.8) : 0;
        nImg.data[idx] = Math.min(255, Math.round(lit * 255));
        nImg.data[idx + 1] = Math.min(255, Math.round(lit * 204));
        nImg.data[idx + 2] = Math.min(255, Math.round(lit * 112));
        nImg.data[idx + 3] = 255;
      }
    }
    dCtx.putImageData(dImg, 0, 0);
    nCtx.putImageData(nImg, 0, 0);
    return { dayC, nightC };
  }

  function buildMoonTexture() {
    const w = 256;
    const h = 128;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#aeb3ba';
    ctx.fillRect(0, 0, w, h);
    let seed = 7919;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 9; i++) {
      const gx = rand() * w;
      const gy = (0.18 + rand() * 0.64) * h;
      const gr = 18 + rand() * 30;
      const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      g.addColorStop(0, 'rgba(62, 66, 72, 0.85)');
      g.addColorStop(1, 'rgba(130, 134, 140, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 110; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 1 + rand() * 5.5;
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

  function buildPlanetSurfaceTexture(planetId) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (planetId === 'sun') {
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#fff7cc');
      g.addColorStop(0.5, '#f59e0b');
      g.addColorStop(1, '#ea580c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = `rgba(255,244,190,${0.18 + Math.random() * 0.3})`;
        ctx.beginPath();
        ctx.arc(Math.random() * 256, Math.random() * 128, 3 + Math.random() * 12, 0, Math.PI * 2);
        ctx.fill();
      }
      return c;
    }
    if (planetId === 'mars') {
      ctx.fillStyle = '#b4532c';
      ctx.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(124,45,18,0.42)' : 'rgba(217,119,6,0.28)';
        ctx.beginPath();
        ctx.ellipse(Math.random() * 256, 16 + Math.random() * 96, 12 + Math.random() * 28, 6 + Math.random() * 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(248,250,252,0.72)';
      ctx.fillRect(0, 0, 256, 8);
      ctx.fillRect(0, 120, 256, 8);
      return c;
    }
    if (planetId === 'jupiter' || planetId === 'saturn') {
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      if (planetId === 'jupiter') {
        g.addColorStop(0.0, '#786250');
        g.addColorStop(0.14, '#cbb193');
        g.addColorStop(0.28, '#9c663e');
        g.addColorStop(0.42, '#ebe0d0');
        g.addColorStop(0.54, '#c78c5d');
        g.addColorStop(0.68, '#8d532d');
        g.addColorStop(0.82, '#e2d2bc');
        g.addColorStop(1.0, '#6c5a4b');
      } else {
        g.addColorStop(0.0, '#8d7f63');
        g.addColorStop(0.16, '#cbb889');
        g.addColorStop(0.32, '#e9d8a9');
        g.addColorStop(0.48, '#f5e8c2');
        g.addColorStop(0.64, '#d3bc85');
        g.addColorStop(0.80, '#bfa46b');
        g.addColorStop(1.0, '#7e6f54');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 128);
      // Soft swirling cloud filaments
      for (let i = 0; i < 65; i++) {
        const y = Math.random() * 128;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,225,0.09)' : 'rgba(92,62,36,0.09)';
        ctx.fillRect(0, y, 256, 1.5 + Math.random() * 3.5);
      }
      if (planetId === 'jupiter') {
        const spot = ctx.createRadialGradient(150, 78, 3, 150, 78, 22);
        spot.addColorStop(0, 'rgba(185,68,38,0.88)');
        spot.addColorStop(0.65, 'rgba(165,78,48,0.45)');
        spot.addColorStop(1, 'rgba(165,78,48,0)');
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.ellipse(150, 78, 22, 11, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return c;
    }
    const baseMap = {
      mercury: ['#8c8f96', '#5b5f66'],
      venus: ['#e7c37c', '#b77f2b'],
      uranus: ['#7dd3fc', '#22d3ee'],
      neptune: ['#2563eb', '#1e3a8a'],
    };
    const [b1, b2] = baseMap[planetId] || ['#64748b', '#334155'];
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, b2);
    grad.addColorStop(0.5, b1);
    grad.addColorStop(1, b2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, Math.random() * 128, 256, 2 + Math.random() * 4);
    }
    return c;
  }

  function buildNebulaTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#02050c';
    ctx.fillRect(0, 0, 512, 256);
    const glows = [
      [120, 95, 130, 'rgba(38, 72, 145, 0.24)'],
      [285, 128, 165, 'rgba(72, 52, 128, 0.16)'],
      [390, 110, 140, 'rgba(18, 92, 132, 0.18)'],
      [240, 160, 110, 'rgba(165, 120, 88, 0.08)'],
    ];
    for (const [x, y, r, col] of glows) {
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }

  function buildAtmosphereShell(THREE, radius, colorHex, intensity = 0.72) {
    return new THREE.Mesh(
      new THREE.SphereGeometry(radius, 32, 32),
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
            float rim = pow(1.0 - max(0.0, dot(viewDir, -normalize(vNormal))), 3.1);
            gl_FragColor = vec4(uColor, clamp(rim * uAlpha, 0.0, 0.9));
          }
        `,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
  }

  function buildSolarPanelTexture(THREE, styleId) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (styleId === 'gold_hex') {
      ctx.fillStyle = '#5c3c05';
      ctx.fillRect(0, 0, 256, 128);
      const cell = ctx.createLinearGradient(0, 0, 0, 128);
      cell.addColorStop(0, '#a16207');
      cell.addColorStop(0.5, '#ca8a04');
      cell.addColorStop(1, '#713f12');
      const r = 14;
      const dx = r * 1.5;
      const dy = r * Math.sqrt(3);
      for (let col = -1; col < 256 / dx + 2; col++) {
        for (let row = -1; row < 128 / dy + 2; row++) {
          const cx = col * dx;
          const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI / 3) * i;
            const px = cx + (r - 1.2) * Math.cos(ang);
            const py = cy + (r - 1.2) * Math.sin(ang);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = cell;
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(255,245,190,0.22)';
      ctx.fillRect(0, 62, 256, 4);
    } else if (styleId === 'compact') {
      ctx.fillStyle = '#09111f';
      ctx.fillRect(0, 0, 256, 128);
      for (let gx = 0; gx < 256; gx += 16) {
        for (let gy = 0; gy < 128; gy += 16) {
          ctx.fillStyle = (gx + gy) % 32 === 0 ? '#0f1f3a' : '#13284a';
          ctx.fillRect(gx + 1, gy + 1, 14, 14);
        }
      }
      ctx.strokeStyle = 'rgba(56,189,248,0.55)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(2, 2, 252, 124);
      ctx.beginPath();
      ctx.moveTo(0, 64); ctx.lineTo(256, 64);
      ctx.moveTo(128, 0); ctx.lineTo(128, 128);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#0b1e4d';
      ctx.fillRect(0, 0, 256, 128);
      const grad = ctx.createLinearGradient(0, 0, 256, 128);
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(0.5, '#1d4ed8');
      grad.addColorStop(1, '#172554');
      for (let gx = 0; gx < 256; gx += 21.3) {
        for (let gy = 0; gy < 128; gy += 21.3) {
          ctx.fillStyle = grad;
          ctx.fillRect(gx + 1.2, gy + 1.2, 19, 19);
        }
      }
      // Silver busbars
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, 41, 256, 2.5);
      ctx.fillRect(0, 84, 256, 2.5);
      ctx.fillRect(84, 0, 2, 128);
      ctx.fillRect(170, 0, 2, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function buildSmallSatellite(THREE, scale = 0.45, solarTex = null) {
    const g = new THREE.Group();
    const bus = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.28, 0.42),
      new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.8, roughness: 0.3 })
    );
    const panelMat = new THREE.MeshStandardMaterial({
      color: solarTex ? '#ffffff' : '#1d4ed8',
      map: solarTex || null,
      emissive: '#0c2d6b',
      emissiveIntensity: 0.42,
      metalness: 0.72,
      roughness: 0.22,
    });
    const wingGeo = new THREE.BoxGeometry(0.98, 0.022, 0.3);
    const wingL = new THREE.Mesh(wingGeo, panelMat);
    wingL.position.set(-0.7, 0, 0);
    const wingR = new THREE.Mesh(wingGeo, panelMat);
    wingR.position.set(0.7, 0, 0);
    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.1, 12),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.65, roughness: 0.28 })
    );
    dish.position.set(0, 0.2, 0);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    beacon.position.set(0, 0, -0.24);
    g.add(bus, wingL, wingR, dish, beacon);
    g.scale.setScalar(scale);
    return g;
  }

  function buildOrbitalStudioEnv(THREE, renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#091224');

    const keySoftbox = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 11),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.8, 4.4, 3.9), side: THREE.DoubleSide })
    );
    keySoftbox.position.set(13, 9, 11);
    keySoftbox.lookAt(0, 0, 0);
    envScene.add(keySoftbox);

    const earthBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 1.45, 3.1), side: THREE.DoubleSide })
    );
    earthBounce.position.set(0, -11, -3);
    earthBounce.lookAt(0, 0, 0);
    envScene.add(earthBounce);

    const rimStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 4.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 2.5, 4.2), side: THREE.DoubleSide })
    );
    rimStrip.position.set(-14, 5, -11);
    rimStrip.lookAt(0, 0, 0);
    envScene.add(rimStrip);

    const horizonWarm = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 2.4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 1.65, 0.72), side: THREE.DoubleSide })
    );
    horizonWarm.position.set(8, -1.2, -16);
    horizonWarm.lookAt(0, 0, 0);
    envScene.add(horizonWarm);

    const envRT = pmrem.fromScene(envScene, 0.04);
    envScene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    pmrem.dispose();
    return envRT;
  }

  function buildAeroPbrMaps(THREE) {
    const size = 256;
    const bumpC = document.createElement('canvas');
    bumpC.width = size;
    bumpC.height = size;
    const bCtx = bumpC.getContext('2d');
    bCtx.fillStyle = '#c8c8c8';
    bCtx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const lum = 192 + ((y * 19) % 20);
      bCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
      bCtx.fillRect(0, y, size, 1);
    }
    bCtx.strokeStyle = '#3a3a3a';
    bCtx.lineWidth = 2;
    for (let p = 0; p < size; p += 64) {
      bCtx.beginPath();
      bCtx.moveTo(p, 0); bCtx.lineTo(p, size);
      bCtx.moveTo(0, p); bCtx.lineTo(size, p);
      bCtx.stroke();
    }
    bCtx.fillStyle = '#5c5c5c';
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
    rCtx.fillStyle = '#383838';
    rCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#545454';
    rCtx.fillRect(64, 0, 64, 64);
    rCtx.fillRect(0, 128, 64, 64);
    rCtx.fillRect(192, 64, 64, 64);
    rCtx.fillRect(128, 192, 64, 64);
    rCtx.strokeStyle = '#9c9c9c';
    rCtx.lineWidth = 2;
    for (let p = 0; p < size; p += 64) {
      rCtx.beginPath();
      rCtx.moveTo(p, 0); rCtx.lineTo(p, size);
      rCtx.moveTo(0, p); rCtx.lineTo(size, p);
      rCtx.stroke();
    }

    const carbC = document.createElement('canvas');
    carbC.width = 128;
    carbC.height = 128;
    const cCtx = carbC.getContext('2d');
    cCtx.fillStyle = '#0f172a';
    cCtx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        cCtx.fillStyle = alt ? '#25354c' : '#131d2d';
        cCtx.fillRect(x, y, 6, 3);
        cCtx.fillStyle = alt ? '#182436' : '#2d405a';
        cCtx.fillRect(x + 2, y + 4, 6, 3);
      }
    }

    const bumpTex = new THREE.CanvasTexture(bumpC);
    bumpTex.colorSpace = THREE.NoColorSpace;
    bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.repeat.set(2, 2);

    const roughTex = new THREE.CanvasTexture(roughC);
    roughTex.colorSpace = THREE.NoColorSpace;
    roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
    roughTex.repeat.set(2, 2);

    const carbonTex = new THREE.CanvasTexture(carbC);
    carbonTex.colorSpace = THREE.SRGBColorSpace;
    carbonTex.wrapS = carbonTex.wrapT = THREE.RepeatWrapping;
    carbonTex.repeat.set(4, 4);

    return { bumpTex, roughTex, carbonTex };
  }

  function buildCustomizableSpacecraft(THREE, rawCfg, isSoft, pbrMaps = null) {
    const cfg = Physics ? Physics.sanitizeSpacecraftConfig(rawCfg) : rawCfg;
    const solarSpec = Physics ? Physics.getSolarSpec(cfg.solarStyle) : { color: '#1d4ed8', emissive: '#0c2d6b', frame: '#cbd5e1' };
    const thrustSpec = Physics ? Physics.getThrusterSpec(cfg.thrusterStyle) : { outer: '#38bdf8', mid: '#7dd3fc', core: '#ffffff' };

    const rootGroup = new THREE.Group();
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: cfg.primaryColor,
      metalness: 0.78,
      roughness: 0.22,
      roughnessMap: pbrMaps?.roughTex || null,
      bumpMap: pbrMaps?.bumpTex || null,
      bumpScale: 0.015,
      clearcoat: 1.0,
      clearcoatRoughness: 0.055,
      reflectivity: 1.0,
      envMapIntensity: 1.9,
    });
    const darkMat = new THREE.MeshPhysicalMaterial({
      color: pbrMaps?.carbonTex ? '#ffffff' : '#1a263a',
      map: pbrMaps?.carbonTex || null,
      metalness: 0.5,
      roughness: 0.42,
      bumpMap: pbrMaps?.bumpTex || null,
      bumpScale: 0.018,
      clearcoat: 0.68,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.5,
    });
    const accentMat = new THREE.MeshBasicMaterial({ color: cfg.accentColor });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#7dd3fc',
      emissive: '#0369a1',
      emissiveIntensity: 0.42,
      metalness: 0.96,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 2.35,
    });
    const metalMat = new THREE.MeshPhysicalMaterial({
      color: '#b8c4d4',
      metalness: 0.94,
      roughness: 0.16,
      bumpMap: pbrMaps?.bumpTex || null,
      bumpScale: 0.008,
      clearcoat: 0.42,
      clearcoatRoughness: 0.14,
      envMapIntensity: 2.05,
    });
    const solarTex = buildSolarPanelTexture(THREE, cfg.solarStyle);
    const solarMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: solarTex,
      emissive: solarSpec.emissive,
      emissiveIntensity: 0.3,
      metalness: 0.78,
      roughness: 0.14,
      clearcoat: 0.92,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.9,
    });
    const frameMat = new THREE.MeshBasicMaterial({ color: solarSpec.frame });

    const navLights = [];
    const addNavBeacon = (x, y, z, hex) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), new THREE.MeshBasicMaterial({ color: hex }));
      m.position.set(x, y, z);
      rootGroup.add(m);
      navLights.push(m);
    };

    const thrusterOrigins = [];

    if (cfg.hullClass === 'soyuz') {
      // Classic Russian-style 3-module Explorer (spherical orbital + descent bell + cylindrical service module)
      const orbMod = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), hullMat);
      orbMod.position.set(0, 0.02, -0.78);
      const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 12).rotateX(Math.PI / 2), metalMat);
      hatch.position.set(0, 0.02, -1.08);
      const descentBell = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 0.56, 18).rotateX(Math.PI / 2), darkMat);
      descentBell.position.set(0, 0, -0.22);
      const viewPort = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), glassMat);
      viewPort.position.set(0, 0.18, -0.68);
      const serviceMod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.84, 18).rotateX(Math.PI / 2), hullMat);
      serviceMod.position.set(0, 0, 0.44);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 8, 20), accentMat);
      collar.position.set(0, 0, 0.04);
      rootGroup.add(orbMod, hatch, descentBell, viewPort, serviceMod, collar);
      addNavBeacon(-0.42, 0.12, 0.3, '#fb7185');
      addNavBeacon(0.42, 0.12, 0.3, '#34d399');
      addNavBeacon(0, 0.32, -0.78, '#ffffff');
      thrusterOrigins.push([0, 0, 0.92]);
    } else if (cfg.hullClass === 'valkyrie') {
      // Sculpted Heavy Twin-Boom Orbital Freighter (chamfered lifting body + framed cockpit + engine cowls)
      const hullShape = new THREE.Shape();
      hullShape.moveTo(-0.34, -0.14);
      hullShape.lineTo(0.34, -0.14);
      hullShape.lineTo(0.42, 0.04);
      hullShape.lineTo(0.26, 0.2);
      hullShape.lineTo(-0.26, 0.2);
      hullShape.lineTo(-0.42, 0.04);
      hullShape.closePath();
      const coreGeo = new THREE.ExtrudeGeometry(hullShape, {
        depth: 1.5,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      coreGeo.translate(0, 0, -0.78);
      rootGroup.add(new THREE.Mesh(coreGeo, hullMat));

      // Tapered armored nose cone + docking chin sensor
      const nosePts = [
        new THREE.Vector2(0.01, -1.42),
        new THREE.Vector2(0.11, -1.24),
        new THREE.Vector2(0.24, -0.98),
        new THREE.Vector2(0.34, -0.72),
      ];
      const noseGeo = new THREE.LatheGeometry(nosePts, 10);
      noseGeo.rotateX(Math.PI / 2);
      noseGeo.scale(1.18, 0.56, 1.0);
      const noseMesh = new THREE.Mesh(noseGeo, hullMat);
      noseMesh.position.set(0, 0.01, 0);
      const noseCap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 10).rotateX(-Math.PI / 2), darkMat);
      noseCap.scale.set(1.18, 0.58, 1.0);
      noseCap.position.set(0, -0.01, -1.36);

      // Sloped framed cockpit bridge
      const bridgeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.44), darkMat);
      bridgeFrame.position.set(0, 0.21, -0.58);
      bridgeFrame.rotation.x = 0.22;
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), glassMat);
      canopy.scale.set(0.95, 0.42, 1.15);
      canopy.position.set(0, 0.25, -0.62);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.1, 0.46), metalMat);
      mullion.position.set(0, 0.26, -0.62);

      // Dorsal armored spine, cargo ribs & radiator strips
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.02), darkMat);
      spine.position.set(0, 0.22, 0.18);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.035, 1.18), accentMat);
      trim.position.set(0, 0.09, 0.06);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.28, 6), metalMat);
      antenna.position.set(0.16, 0.34, 0.45);
      rootGroup.add(noseMesh, noseCap, bridgeFrame, canopy, mullion, spine, trim, antenna);

      // Swept beveled cargo wings
      const vWingShape = new THREE.Shape();
      vWingShape.moveTo(0.28, -0.18);
      vWingShape.lineTo(1.22, 0.3);
      vWingShape.lineTo(1.18, 0.56);
      vWingShape.lineTo(0.32, 0.54);
      vWingShape.closePath();
      const vWingGeo = new THREE.ExtrudeGeometry(vWingShape, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 1 });
      vWingGeo.rotateX(Math.PI / 2);

      for (const s of [-1, 1]) {
        const wg = new THREE.Group();
        const wing = new THREE.Mesh(vWingGeo, darkMat);
        wing.position.set(0, -0.02, 0.04);
        const wStripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.018, 0.03), accentMat);
        wStripe.position.set(0.74, 0.02, 0.32);
        wStripe.rotation.y = -0.45;
        wg.add(wing, wStripe);
        if (s < 0) wg.scale.x = -1;
        rootGroup.add(wg);

        // Twin heavy engine nacelles with intake cowls & exhaust rings
        const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 1.38, 14).rotateX(Math.PI / 2), metalMat);
        boom.position.set(s * 0.58, -0.01, 0.14);
        const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.025, 8, 16), accentMat);
        intakeRing.position.set(s * 0.58, -0.01, -0.54);
        const exhaustRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 8, 16), darkMat);
        exhaustRing.position.set(s * 0.58, -0.01, 0.8);
        const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.1), darkMat);
        cowl.position.set(s * 0.58, 0.16, 0.14);
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.44, 0.36), hullMat);
        fin.position.set(s * 0.61, 0.28, 0.58);
        fin.rotation.z = -s * 0.24;
        const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.06, 0.24), accentMat);
        finTip.position.set(s * 0.66, 0.47, 0.62);
        finTip.rotation.z = -s * 0.24;
        rootGroup.add(boom, intakeRing, exhaustRing, cowl, fin, finTip);
        addNavBeacon(s * 1.2, -0.02, 0.46, s > 0 ? '#34d399' : '#fb7185');
        thrusterOrigins.push([s * 0.58, -0.01, 0.9]);
      }
      thrusterOrigins.push([0, 0.02, 0.86]);
    } else {
      // Delta Interceptor (default sleek aerospace fighter)
      const lathePts = [
        new THREE.Vector2(0.005, -1.28),
        new THREE.Vector2(0.06, -1.04),
        new THREE.Vector2(0.12, -0.72),
        new THREE.Vector2(0.18, -0.25),
        new THREE.Vector2(0.24, 0.32),
        new THREE.Vector2(0.22, 0.72),
        new THREE.Vector2(0.005, 0.76),
      ];
      const bodyGeo = new THREE.LatheGeometry(lathePts, isSoft ? 14 : 22);
      bodyGeo.rotateX(Math.PI / 2);
      bodyGeo.scale(1.18, 0.74, 1.0);
      rootGroup.add(new THREE.Mesh(bodyGeo, hullMat));

      const radome = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 14).rotateX(-Math.PI / 2), darkMat);
      radome.position.set(0, -0.01, -1.14);
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), glassMat);
      canopy.scale.set(0.84, 0.58, 2.25);
      canopy.position.set(0, 0.14, -0.34);
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.86), darkMat);
      spine.position.set(0, 0.13, 0.24);
      const spineGlow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.02, 0.52), accentMat);
      spineGlow.position.set(0, 0.175, 0.24);
      rootGroup.add(radome, canopy, spine, spineGlow);

      const wingShape = new THREE.Shape();
      wingShape.moveTo(0.14, -0.32);
      wingShape.lineTo(1.12, 0.42);
      wingShape.lineTo(1.16, 0.58);
      wingShape.lineTo(0.22, 0.56);
      wingShape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
      wingGeo.rotateX(Math.PI / 2);

      for (const s of [-1, 1]) {
        const wg = new THREE.Group();
        const wing = new THREE.Mesh(wingGeo, darkMat);
        wing.position.set(0, -0.02, 0.04);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.015, 0.026), accentMat);
        stripe.position.set(0.62, 0.012, 0.34);
        stripe.rotation.y = -0.58;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.28), hullMat);
        fin.position.set(0.26, 0.16, 0.56);
        fin.rotation.z = -0.35;
        wg.add(wing, stripe, fin);
        if (s < 0) wg.scale.x = -1;
        rootGroup.add(wg);
        addNavBeacon(s * 1.13, -0.02, 0.56, s > 0 ? '#34d399' : '#fb7185');
        thrusterOrigins.push([s * 0.16, -0.01, 0.82]);
      }
    }

    // Customizable Solar Arrays
    const panelWidth = cfg.solarStyle === 'compact' ? 0.62 : 1.08;
    const panelDepth = cfg.solarStyle === 'gold_hex' ? 0.42 : 0.3;
    const panelZ = cfg.hullClass === 'soyuz' ? 0.48 : 0.28;
    const panelXBase = cfg.hullClass === 'valkyrie' ? 0.92 : (cfg.hullClass === 'soyuz' ? 0.42 : 0.72);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.28, 6).rotateZ(Math.PI / 2), metalMat);
      arm.position.set(s * (panelXBase - 0.1), 0.12, panelZ);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(panelWidth, 0.018, panelDepth), solarMat);
      panel.position.set(s * (panelXBase + panelWidth * 0.5), 0.12, panelZ);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(panelWidth + 0.03, 0.024, 0.022), frameMat);
      rail.position.set(s * (panelXBase + panelWidth * 0.5), 0.12, panelZ + panelDepth * 0.5);
      rootGroup.add(arm, panel, rail);
    }

    // Thruster Bells & Additive Plasma Plumes
    const flames = [];
    const cores = [];
    const outerMat = new THREE.MeshBasicMaterial({
      color: thrustSpec.outer,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: thrustSpec.core,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const bellGeo = new THREE.CylinderGeometry(0.075, 0.11, 0.2, 12).rotateX(Math.PI / 2);
    const outerGeo = new THREE.ConeGeometry(0.095, 1.32, 12);
    outerGeo.rotateX(Math.PI / 2);
    outerGeo.translate(0, 0, 0.66);
    const coreGeo = new THREE.ConeGeometry(0.048, 0.72, 10);
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, 0.36);

    for (const [ox, oy, oz] of thrusterOrigins) {
      const bell = new THREE.Mesh(bellGeo, metalMat);
      bell.position.set(ox, oy, oz - 0.08);
      const fl = new THREE.Mesh(outerGeo, outerMat);
      fl.position.set(ox, oy, oz);
      const cr = new THREE.Mesh(coreGeo, coreMat);
      cr.position.set(ox, oy, oz);
      rootGroup.add(bell, fl, cr);
      flames.push(fl);
      cores.push(cr);
    }

    // External headlight spot glow
    const spotLight = new THREE.PointLight('#e0f2fe', cfg.extLights ? 2.4 : 0, 8);
    spotLight.position.set(0, 0.1, -1.55);
    rootGroup.add(spotLight);

    // Atmospheric reentry plasma bow-shock with smooth GLSL Fresnel & axial falloff (no hard polygon edges)
    const plasmaMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uColorHot: { value: new THREE.Color('#fff2c6') },
        uColorMid: { value: new THREE.Color('#ff8a1f') },
        uColorEdge: { value: new THREE.Color('#d9380f') },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColorHot;
        uniform vec3 uColorMid;
        uniform vec3 uColorEdge;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vLocalPos;
        void main() {
          vec3 n = normalize(vNormal);
          vec3 v = normalize(vViewPos);
          float facing = abs(dot(n, v));
          // Smooth radial fade toward rim & axial fade behind nose
          float edgeSoft = pow(clamp(1.0 - abs(facing - 0.35), 0.0, 1.0), 1.6);
          float noseBias = smoothstep(0.95, -0.85, vLocalPos.z);
          float rimGlow = pow(clamp(1.0 - facing, 0.0, 1.0), 1.85);
          float alpha = uOpacity * (rimGlow * 0.85 + edgeSoft * 0.35) * (0.28 + 0.72 * noseBias);
          vec3 col = mix(uColorEdge, uColorMid, smoothstep(0.0, 0.65, noseBias + rimGlow * 0.35));
          col = mix(col, uColorHot, pow(clamp(noseBias * (0.65 + 0.35 * rimGlow), 0.0, 1.0), 2.4));
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    const plasmaCone = new THREE.Mesh(
      new THREE.SphereGeometry(1.16, isSoft ? 24 : 36, isSoft ? 18 : 28),
      plasmaMat
    );
    plasmaCone.scale.set(1.32, 0.68, 1.52);
    plasmaCone.position.set(0, 0, -0.18);
    rootGroup.add(plasmaCone);

    const plasmaCoreMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying float vAxial;
        void main() {
          vAxial = clamp((position.y + 0.9) / 1.8, 0.0, 1.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying float vAxial;
        void main() {
          float facing = abs(dot(normalize(vNormal), normalize(vViewPos)));
          float soft = pow(clamp(facing, 0.0, 1.0), 1.45) * smoothstep(0.0, 0.45, vAxial) * smoothstep(1.0, 0.35, vAxial);
          vec3 col = mix(vec3(1.0, 0.55, 0.12), vec3(1.0, 0.96, 0.82), smoothstep(0.35, 0.95, vAxial));
          gl_FragColor = vec4(col, clamp(soft * uOpacity, 0.0, 0.72));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    const plasmaInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.92, 1.8, isSoft ? 20 : 28, 1, true),
      plasmaCoreMat
    );
    plasmaInner.rotation.x = Math.PI / 2;
    plasmaInner.scale.set(1.22, 1.0, 0.65);
    plasmaInner.position.set(0, 0, -0.58);
    rootGroup.add(plasmaInner);

    return {
      group: rootGroup,
      flames,
      cores,
      navLights,
      spotLight,
      plasmaMat,
      plasmaCoreMat,
      solarTex,
    };
  }

  function createAudioEngine() {
    let ctx = null;
    let thrustGain = null;
    let reentryGain = null;
    let started = false;

    const ensure = () => {
      if (started) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        ctx = new AudioCtx();

        // Low thruster rumble oscillator
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 54;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 180;
        thrustGain = ctx.createGain();
        thrustGain.gain.value = 0;
        osc.connect(lp);
        lp.connect(thrustGain);
        thrustGain.connect(ctx.destination);
        osc.start();

        // Filtered noise for atmospheric reentry plasma roar
        const bufLen = ctx.sampleRate * 1.5;
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;
        const rlp = ctx.createBiquadFilter();
        rlp.type = 'bandpass';
        rlp.frequency.value = 420;
        rlp.Q.value = 0.8;
        reentryGain = ctx.createGain();
        reentryGain.gain.value = 0;
        noise.connect(rlp);
        rlp.connect(reentryGain);
        reentryGain.connect(ctx.destination);
        noise.start();
        started = true;
      } catch {}
    };

    const update = (throttle, plasmaIntensity) => {
      if (!started || !ctx || ctx.state === 'closed') return;
      if (ctx.state === 'suspended') return;
      const now = ctx.currentTime;
      const isMuted = Boolean(root.NexusSpaceAudio?.isMuted?.());
      const tVal = isMuted ? 0 : Math.min(0.08, throttle * 0.065);
      const rVal = isMuted ? 0 : Math.min(0.11, plasmaIntensity * 0.095);
      thrustGain?.gain.setTargetAtTime(tVal, now, 0.08);
      reentryGain?.gain.setTargetAtTime(rVal, now, 0.12);
    };

    const resume = () => {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    };

    const dispose = () => {
      try { if (ctx && ctx.state !== 'closed') ctx.close(); } catch {}
      started = false;
    };

    return { resume, update, dispose };
  }

  function open(opts = {}) {
    if (instance) {
      if (opts.openHangar) instance.setMode('hangar');
      return;
    }

    const startMode = opts.openHangar ? 'hangar' : 'flight';
    const onExit = typeof opts.onExit === 'function' ? opts.onExit : () => {};
    const onStatsUpdate = typeof opts.onStatsUpdate === 'function' ? opts.onStatsUpdate : () => {};
    const operatorSnapshot = opts.operator || { displayName: 'Operador NEXUS', callsign: 'ORBIT-LEAD', avatarUrl: '' };

    let shipConfig = Physics
      ? Physics.sanitizeSpacecraftConfig(opts.shipConfig || Physics.DEFAULT_SPACECRAFT_CONFIG)
      : {
          shipName: 'ORION-V1',
          hullClass: 'delta',
          primaryColor: '#e2ebf5',
          accentColor: '#38bdf8',
          solarStyle: 'blue_triple',
          thrusterStyle: 'ion_cyan',
          extLights: true,
        };

    // State
    let uiMode = startMode; // 'hangar' | 'flight'
    let cameraMode = 'cockpit'; // cockpit | chase | side | top | rear | freecam
    let freeCamYaw = 0.6;
    let freeCamPitch = 0.35;
    let freeCamDist = 4.6;
    let cockpitLookYaw = 0;
    let cockpitLookPitch = 0;
    let isDragging = false;
    let lastDragX = 0;
    let lastDragY = 0;
    let keys = {};
    let touchJoy = { x: 0, y: 0, active: false };
    let touchActions = { boost: false, retro: false, normal: false, deorbit: false };
    let activeBurnMode = null;
    let flightState = Physics ? Physics.createInitialFlightState({ altitudeKm: 542.6, inclinationDeg: 28.5 }) : null;
    let cockpitSys = Physics?.createCockpitSystems ? Physics.createCockpitSystems() : {
      thrustOn: true, boostOn: false, retroOn: false, autopilotOn: false, gearDown: false,
      shieldOn: true, lightsOn: true, radarMode: 'orbit', targetBody: 'earth', landingStage: 'cruise', landingProgress: 0,
    };
    let lastFovApplied = 0;
    let landingPlayedFx = false;
    let cancelled = false;
    let animId = 0;
    let timerId = 0;
    let lastTime = 0;
    let hudTick = 0;
    let audio = createAudioEngine();

    // Hide OrbitTrack UI completely
    document.body.classList.add('is-spacecraft-mode');

    const rootEl = document.createElement('div');
    rootEl.id = 'spacecraftModeRoot';
    rootEl.className = 'sc-root';
    rootEl.setAttribute('data-testid', 'spacecraft-mode-root');
    rootEl.innerHTML = `
      <canvas id="scViewportCanvas" class="sc-canvas"></canvas>

      <!-- Reentry Plasma Screen Vignette -->
      <div class="sc-reentry-vignette" id="scReentryVignette"></div>

      <!-- Full-Screen Fighter-Jet Cockpit (canopy frame, live artificial horizon, MFDs, animated stick & throttle) -->
      <div class="sc-cockpit-layer" id="scCockpitLayer">
        <svg class="sc-cockpit-struts" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="scStrutGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#050a14"/>
              <stop offset="48%" stop-color="#19283e"/>
              <stop offset="100%" stop-color="#050a14"/>
            </linearGradient>
            <linearGradient id="scCanopyLip" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#162338"/>
              <stop offset="35%" stop-color="#0a1220"/>
              <stop offset="100%" stop-color="#040811"/>
            </linearGradient>
          </defs>
          <!-- Armored Fighter Canopy Arch & Side Rails -->
          <path d="M0 0 L1440 0 L1440 82 L1230 50 L980 34 L460 34 L210 50 L0 82 Z" fill="url(#scStrutGrad)" opacity="0.98"/>
          <path d="M0 0 L205 48 L145 595 L0 640 Z" fill="url(#scStrutGrad)" opacity="0.98"/>
          <path d="M1440 0 L1235 48 L1295 595 L1440 640 Z" fill="url(#scStrutGrad)" opacity="0.98"/>
          <!-- Structural Diagonal Canopy Ribs -->
          <path d="M320 38 L195 595" stroke="#0c1524" stroke-width="26" stroke-linecap="round"/>
          <path d="M320 38 L195 595" stroke="#22354f" stroke-width="10" stroke-linecap="round"/>
          <path d="M326 38 L201 595" stroke="#06b6d4" stroke-width="1.3" stroke-opacity="0.55"/>
          <path d="M1120 38 L1245 595" stroke="#0c1524" stroke-width="26" stroke-linecap="round"/>
          <path d="M1120 38 L1245 595" stroke="#22354f" stroke-width="10" stroke-linecap="round"/>
          <path d="M1114 38 L1239 595" stroke="#06b6d4" stroke-width="1.3" stroke-opacity="0.55"/>
          <!-- Lower Glare Shield / Full Instrument Console Backing -->
          <path d="M0 612 Q720 550 1440 612 L1440 900 L0 900 Z" fill="url(#scCanopyLip)"/>
          <path d="M0 612 Q720 550 1440 612" fill="none" stroke="#2b4568" stroke-width="4"/>
          <path d="M180 598 Q720 558 1260 598" fill="none" stroke="#06b6d4" stroke-opacity="0.65" stroke-width="1.5"/>
          <!-- Left / Right MFD recessed bezels -->
          <rect x="64" y="638" width="256" height="196" rx="10" fill="#040812" stroke="#22354f" stroke-width="2"/>
          <rect x="1120" y="638" width="256" height="196" rx="10" fill="#040812" stroke="#22354f" stroke-width="2"/>
        </svg>

        <!-- Dynamic Artificial Horizon / Pitch Ladder (moves live with pitch & roll!) -->
        <div class="sc-horizon-hud" id="scHorizonHud" aria-hidden="true">
          <div class="sc-horizon-inner" id="scHorizonInner">
            <span class="sc-hl-line w3">+20</span>
            <span class="sc-hl-line w2">+10</span>
            <span class="sc-hl-bar"></span>
            <span class="sc-hl-line w2">-10</span>
            <span class="sc-hl-line w3">-20</span>
          </div>
          <div class="sc-reticle">
            <div class="sc-reticle-ring"></div>
            <span class="sc-reticle-h"></span>
            <span class="sc-reticle-v"></span>
          </div>
        </div>

        <!-- Left Live Orbital Radar MFD -->
        <div class="sc-mfd sc-mfd-left" id="scMfdRadar">
          <div class="sc-mfd-head"><span>RADAR ORBITAL</span><b id="scRadarModeTag">ÓRBITA</b></div>
          <svg viewBox="-60 -60 120 120" class="sc-radar-svg" aria-label="Radar orbital">
            <circle cx="0" cy="0" r="52" fill="none" stroke="#1e3a5f" stroke-width="0.9"/>
            <circle cx="0" cy="0" r="34" fill="none" stroke="#1e3a5f" stroke-width="0.8" stroke-dasharray="3 3"/>
            <circle cx="0" cy="0" r="16" fill="#0c4a6e" stroke="#38bdf8" stroke-width="1"/>
            <line x1="-54" y1="0" x2="54" y2="0" stroke="#162d47" stroke-width="0.7"/>
            <line x1="0" y1="-54" x2="0" y2="54" stroke="#162d47" stroke-width="0.7"/>
            <circle id="scRadarMoonDot" cx="32" cy="-18" r="4.4" fill="#cbd5e1" stroke="#e2e8f0" stroke-width="0.8"/>
            <circle id="scRadarSat1" cx="-18" cy="-14" r="1.8" fill="#38bdf8"/>
            <circle id="scRadarSat2" cx="22" cy="12" r="1.8" fill="#38bdf8"/>
            <circle id="scRadarShipDot" cx="0" cy="-24" r="2.6" fill="#f59e0b"/>
            <line id="scRadarSweep" x1="0" y1="0" x2="0" y2="-52" stroke="#06b6d4" stroke-opacity="0.45" stroke-width="1"/>
          </svg>
        </div>

        <!-- Animated Articulated Throttle & Fighter Stick inside Cockpit -->
        <div class="sc-controls-mech" aria-hidden="true">
          <div class="sc-throttle-track">
            <div class="sc-throttle-arm" id="scMechThrottle"></div>
            <small>THR</small>
          </div>
          <div class="sc-stick-well">
            <div class="sc-stick-pivot" id="scMechStick">
              <div class="sc-stick-grip"></div>
            </div>
          </div>
        </div>

        <!-- Right Live Ship Status MFD -->
        <div class="sc-mfd sc-mfd-right tabular-nums" id="scMfdStatus">
          <div class="sc-mfd-head"><span>SISTEMAS DA NAVE</span><b id="scTargetTag">TERRA</b></div>
          <div class="sc-mfd-grid">
            <div><small>CASCO</small><strong id="scMfdHull">100%</strong></div>
            <div><small>TREM POUSO</small><strong id="scMfdGear">RECOLH.</strong></div>
            <div><small>PILOTO AUT.</small><strong id="scMfdAuto">OFF</strong></div>
            <div><small>ESCUDO</small><strong id="scMfdShield">ATIVO</strong></div>
            <div><small>FAROL</small><strong id="scMfdLights">ON</strong></div>
            <div><small>POUSO LUA</small><strong id="scMfdMoonSt">EM VOO</strong></div>
          </div>
          <button type="button" class="sc-disembark-btn" id="scDisembarkBtn" hidden>Desembarcar · Goku 3D</button>
        </div>
      </div>

      <!-- Compact Solar System Planet Navigation / Warp Bar -->
      <nav class="sc-planet-nav" id="scPlanetNav" aria-label="Navegação do Sistema Solar">
        ${(Physics?.SOLAR_PLANETS || [
          { id: 'sun', name: 'Sol' },
          { id: 'mercury', name: 'Mercúrio' },
          { id: 'venus', name: 'Vênus' },
          { id: 'earth', name: 'Terra' },
          { id: 'moon', name: 'Lua' },
          { id: 'mars', name: 'Marte' },
          { id: 'jupiter', name: 'Júpiter' },
          { id: 'saturn', name: 'Saturno' },
          { id: 'uranus', name: 'Urano' },
          { id: 'neptune', name: 'Netuno' },
        ]).map((pl) => `
          <button type="button" class="sc-planet-btn${pl.id === 'earth' ? ' active' : ''}${pl.canLand ? ' is-landable' : ''}" data-sc-planet="${pl.id}">
            ${esc(pl.name)}${pl.canLand ? ' ●' : ''}
          </button>
        `).join('')}
      </nav>

      <!-- Top Compact Flight Telemetry Bar -->
      <header class="sc-topbar" id="scTopbar">
        <div class="sc-ship-id">
          <strong id="scShipNameLabel">${esc(shipConfig.shipName)}</strong>
          <small id="scBurnStateLabel">ORBITAL COAST</small>
        </div>
        <div class="sc-telem-strip tabular-nums">
          <div><small>ALT</small><strong id="scAltVal">542.6 km</strong></div>
          <div><small>VEL</small><strong id="scVelVal">7.61 km/s</strong></div>
          <div><small>APO / PER</small><strong id="scApoPerVal">543 / 543</strong></div>
          <div><small>INCL</small><strong id="scInclVal">28.5°</strong></div>
          <div><small>CALOR</small><strong id="scHeatVal">24 °C</strong></div>
          <div><small>ESCUDO</small><strong id="scShieldVal">100%</strong></div>
          <div><small>COMB.</small><strong id="scFuelVal">100%</strong></div>
          <div><small>ΔV</small><strong id="scDvVal">0 m/s</strong></div>
        </div>
        <div class="sc-top-actions">
          <button type="button" class="sc-top-btn" id="scMuteBtn" title="Silenciar/Ativar áudio">${root.NexusSpaceAudio?.isMuted?.() ? '🔇 Mudo' : '🔊 Som'}</button>
          <button type="button" class="sc-top-btn" id="scOpenHangarBtn" title="Customizar Nave (H)">Hangar</button>
          <button type="button" class="sc-top-btn sc-btn-exit" id="scExitBtn" title="Retornar ao OrbitTrack (ESC)">Sair</button>
        </div>
      </header>

      <!-- Reentry Alert Badge -->
      <div class="sc-reentry-banner" id="scReentryBanner" hidden>
        <span>REENTRADA ATMOSFÉRICA · PLASMA ATIVO</span>
        <strong id="scReentryGVal">0.0 G</strong>
      </div>

      <!-- Camera Selector Pills (1-6) -->
      <div class="sc-cam-bar" id="scCamBar" role="toolbar" aria-label="Câmeras da Espaçonave">
        ${(Physics?.CAMERA_MODES || [
          { id: 'cockpit', key: '1', label: 'Cockpit 1ªP' },
          { id: 'chase', key: '2', label: '3ª Pessoa' },
          { id: 'side', key: '3', label: 'Lateral' },
          { id: 'top', key: '4', label: 'Superior' },
          { id: 'rear', key: '5', label: 'Traseira' },
          { id: 'freecam', key: '6', label: 'Free-Cam' },
        ]).map((c) => `
          <button type="button" class="sc-cam-btn ${c.id === cameraMode ? 'active' : ''}" data-sc-cam="${c.id}" title="Tecla ${c.key}">
            <span>${c.key}</span> ${esc(c.label)}
          </button>
        `).join('')}
      </div>

      <!-- Interactive Physical Cockpit Console Bar -->
      <div class="sc-console-bar" id="scConsoleBar">
        <div class="sc-throttle-box tabular-nums">
          <small>EMPUXO</small>
          <input type="range" id="scThrottleSlider" min="0" max="100" value="0" aria-label="Controle de empuxo" />
          <strong id="scThrottlePct">0%</strong>
        </div>
        <div class="sc-btn-bank">
          <button type="button" class="sc-dash-btn is-on" id="scBtnThrust" title="Propulsor Principal">Propulsor</button>
          <button type="button" class="sc-dash-btn sc-dash-warn" id="scBtnBoost" title="Propulsão Máxima (Shift)">Boost</button>
          <button type="button" class="sc-dash-btn" id="scBtnRetro" data-sc-burn="retrograde" title="Freio Retro (B)">Freio</button>
          <button type="button" class="sc-dash-btn is-on" id="scBtnSas" title="Estabilizador SAS (X)">SAS</button>
          <button type="button" class="sc-dash-btn" id="scBtnAuto" title="Piloto Automático">Piloto</button>
          <button type="button" class="sc-dash-btn" id="scBtnGear" title="Trem de Pouso (G)">Trem</button>
          <button type="button" class="sc-dash-btn is-on" id="scBtnShield" title="Escudo Térmico">Escudo</button>
          <button type="button" class="sc-dash-btn is-on" id="scBtnLights" title="Faróis Externos (L)">Farol</button>
          <button type="button" class="sc-dash-btn is-on" id="scBtnRadar" title="Alternar Radar">Radar</button>
          <button type="button" class="sc-dash-btn sc-dash-hot" id="scBtnDeorbit" title="Iniciar Reentrada (R)">Reent.</button>
          <button type="button" class="sc-dash-btn sc-dash-moon" id="scBtnLandMoon" title="Pousar na Lua e explorar com Sasuke Lunar">Pousar Lua</button>
          <button type="button" class="sc-dash-btn sc-dash-mars" id="scBtnLandMars" title="Pousar em Marte e sair com Goku 3D">Pousar Marte</button>
        </div>
        <div class="sc-key-hints" aria-hidden="true">WASD voar · Q/E rolar · Shift boost · Planetas acima · 1–6 câmeras</div>
      </div>

      <!-- Mobile Touch Virtual Joystick & Action Buttons -->
      <div class="sc-mobile-controls" id="scMobileControls">
        <div class="sc-joystick" id="scJoystick" aria-label="Joystick tátil de voo">
          <div class="sc-joystick-ring"></div>
          <div class="sc-joystick-knob" id="scJoystickKnob"></div>
        </div>
        <div class="sc-touch-actions">
          <button type="button" class="sc-touch-btn sc-dash-warn" id="scTouchBoost">BOOST</button>
          <button type="button" class="sc-touch-btn" id="scTouchRetro">RETRO</button>
          <button type="button" class="sc-touch-btn sc-dash-hot" id="scTouchReentry">REENTR.</button>
          <button type="button" class="sc-touch-btn" id="scTouchCam">CAM</button>
        </div>
      </div>

      <!-- Hangar Customization Panel (Live 3D Preview) -->
      <aside class="sc-hangar-panel" id="scHangarPanel" ${startMode === 'hangar' ? '' : 'hidden'}>
        <div class="sc-hangar-head">
          <div>
            <strong>Hangar Orbital · Customização</strong>
            <small>Personalize sua nave em tempo real antes do embarque</small>
          </div>
          <button type="button" class="sc-top-btn" id="scHangarCloseBtn">✕</button>
        </div>
        <div class="sc-hangar-body" id="scHangarBody"></div>
        <div class="sc-hangar-foot">
          <button type="button" class="sc-launch-btn" id="scLaunchBtn">Decolar e Embarcar →</button>
          <button type="button" class="sc-top-btn" id="scHangarExitBtn">Voltar ao OrbitTrack</button>
        </div>
      </aside>
    `;
    document.body.appendChild(rootEl);

    function renderHangarForm() {
      const body = rootEl.querySelector('#scHangarBody');
      if (!body) return;
      const hulls = Physics?.HULL_CLASSES || [];
      const presets = Physics?.COLOR_PRESETS || [];
      const solars = Physics?.SOLAR_STYLES || [];
      const thrusters = Physics?.THRUSTER_STYLES || [];
      body.innerHTML = `
        <label class="sc-field">Nome / Prefixo da Nave
          <input type="text" id="scCfgName" maxlength="20" value="${esc(shipConfig.shipName)}" />
        </label>
        <div class="sc-field">
          <span>Classe do Casco</span>
          <div class="sc-chip-grid">
            ${hulls.map((h) => `
              <button type="button" class="sc-choice-btn ${shipConfig.hullClass === h.id ? 'active' : ''}" data-sc-hull="${h.id}">
                <strong>${esc(h.label)}</strong>
                <small>${esc(h.subtitle)}</small>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="sc-field">
          <span>Esquema de Cores</span>
          <div class="sc-swatch-row">
            ${presets.map((p) => `
              <button type="button" class="sc-swatch-btn ${shipConfig.primaryColor === p.primary && shipConfig.accentColor === p.accent ? 'active' : ''}" data-sc-preset="${p.id}" title="${esc(p.label)}">
                <i style="background:${p.primary};"></i>
                <b style="background:${p.accent};"></b>
              </button>
            `).join('')}
          </div>
          <div class="sc-color-pickers">
            <label>Casco <input type="color" id="scCfgPrimary" value="${esc(shipConfig.primaryColor)}" /></label>
            <label>Detalhe <input type="color" id="scCfgAccent" value="${esc(shipConfig.accentColor)}" /></label>
          </div>
        </div>
        <div class="sc-field">
          <span>Painéis Solares</span>
          <div class="sc-pill-row">
            ${solars.map((s) => `
              <button type="button" class="sc-pill-btn ${shipConfig.solarStyle === s.id ? 'active' : ''}" data-sc-solar="${s.id}">${esc(s.label)}</button>
            `).join('')}
          </div>
        </div>
        <div class="sc-field">
          <span>Propulsores (Plasma)</span>
          <div class="sc-pill-row">
            ${thrusters.map((t) => `
              <button type="button" class="sc-pill-btn ${shipConfig.thrusterStyle === t.id ? 'active' : ''}" data-sc-thruster="${t.id}">${esc(t.label)}</button>
            `).join('')}
          </div>
        </div>
        <label class="sc-check-row">
          <input type="checkbox" id="scCfgLights" ${shipConfig.extLights ? 'checked' : ''} />
          <span>Faróis externos &amp; luzes de navegação</span>
        </label>
      `;

      body.querySelector('#scCfgName')?.addEventListener('input', (e) => {
        userEditedShip = true;
        shipConfig.shipName = (e.target.value || 'ORION-V1').slice(0, 20);
        const lbl = rootEl.querySelector('#scShipNameLabel');
        if (lbl) lbl.textContent = shipConfig.shipName;
      });
      body.querySelectorAll('[data-sc-hull]').forEach((b) => {
        b.onclick = () => {
          userEditedShip = true;
          shipConfig.hullClass = b.dataset.scHull;
          rebuildShipMesh?.();
          renderHangarForm();
        };
      });
      body.querySelectorAll('[data-sc-preset]').forEach((b) => {
        b.onclick = () => {
          const p = presets.find((x) => x.id === b.dataset.scPreset);
          if (!p) return;
          userEditedShip = true;
          shipConfig.primaryColor = p.primary;
          shipConfig.accentColor = p.accent;
          rebuildShipMesh?.();
          renderHangarForm();
        };
      });
      body.querySelector('#scCfgPrimary')?.addEventListener('input', (e) => {
        userEditedShip = true;
        shipConfig.primaryColor = e.target.value;
        rebuildShipMesh?.();
      });
      body.querySelector('#scCfgAccent')?.addEventListener('input', (e) => {
        userEditedShip = true;
        shipConfig.accentColor = e.target.value;
        rebuildShipMesh?.();
      });
      body.querySelectorAll('[data-sc-solar]').forEach((b) => {
        b.onclick = () => {
          userEditedShip = true;
          shipConfig.solarStyle = b.dataset.scSolar;
          rebuildShipMesh?.();
          renderHangarForm();
        };
      });
      body.querySelectorAll('[data-sc-thruster]').forEach((b) => {
        b.onclick = () => {
          userEditedShip = true;
          shipConfig.thrusterStyle = b.dataset.scThruster;
          rebuildShipMesh?.();
          renderHangarForm();
        };
      });
      body.querySelector('#scCfgLights')?.addEventListener('change', (e) => {
        shipConfig.extLights = Boolean(e.target.checked);
        if (shipRig?.spotLight) shipRig.spotLight.intensity = shipConfig.extLights ? 2.4 : 0;
        if (shipRig?.navLights) shipRig.navLights.forEach((l) => { l.visible = shipConfig.extLights; });
      });
    }

    let rebuildShipMesh = null;
    let shipRig = null;
    let threeCleanup = null;
    let userEditedShip = false;

    function syncUiMode() {
      const isHangar = uiMode === 'hangar';
      rootEl.classList.toggle('is-hangar', isHangar);
      const hangarEl = rootEl.querySelector('#scHangarPanel');
      if (hangarEl) hangarEl.hidden = !isHangar;
      const cockpitLayer = rootEl.querySelector('#scCockpitLayer');
      if (cockpitLayer) cockpitLayer.style.display = (!isHangar && cameraMode === 'cockpit') ? 'block' : 'none';
      const consoleBar = rootEl.querySelector('#scConsoleBar');
      if (consoleBar) consoleBar.style.display = isHangar ? 'none' : 'flex';
      const camBar = rootEl.querySelector('#scCamBar');
      if (camBar) camBar.style.display = isHangar ? 'none' : 'flex';
      const pNav = rootEl.querySelector('#scPlanetNav');
      if (pNav) pNav.style.display = isHangar ? 'none' : 'flex';
      const topbar = rootEl.querySelector('#scTopbar');
      if (topbar) topbar.style.display = isHangar ? 'none' : 'flex';
      const mobileCtrl = rootEl.querySelector('#scMobileControls');
      if (mobileCtrl) mobileCtrl.style.display = isHangar ? 'none' : '';
      rootEl.querySelectorAll('[data-sc-cam]').forEach((b) => {
        b.classList.toggle('active', b.dataset.scCam === cameraMode);
      });
    }

    function setCameraMode(next) {
      cameraMode = next;
      syncUiMode();
    }

    function triggerQuickDeorbit() {
      if (!flightState || !Physics) return;
      // Drop into the real 62 km peak-plasma reentry corridor so natural drag G-load & heating ignite immediately
      const rTarget = Physics.EARTH_RADIUS_KM + 62;
      const rCur = Math.hypot(flightState.pos.x, flightState.pos.y, flightState.pos.z) || 1;
      const scale = rTarget / rCur;
      flightState.pos.x *= scale;
      flightState.pos.y *= scale;
      flightState.pos.z *= scale;
      // Ensure high tangential speed for glowing atmospheric plasma bow-shock
      const speedCur = Math.hypot(flightState.vel.x, flightState.vel.y, flightState.vel.z) || 1;
      if (speedCur < 7.6) {
        const vScale = 7.78 / speedCur;
        flightState.vel.x *= vScale;
        flightState.vel.y *= vScale;
        flightState.vel.z *= vScale;
      }
      flightState.heatC = Math.max(flightState.heatC, 540);
      flightState.plasmaIntensity = Math.max(flightState.plasmaIntensity, 0.42);
      flightState.throttle = Math.max(0.25, flightState.throttle);
      activeBurnMode = null;
      audio.resume();
    }

    async function persistConfigAndScore() {
      try {
        await window.NexusCloudSync?.saveSpacecraftConfig?.(shipConfig);
      } catch {}
      if (flightState && flightState.flightTimeSec > 3) {
        try {
          const verifiedMissions = Math.max(0, Number(flightState.safeReentries) || 0);
          const entry = {
            callsign: operatorSnapshot.callsign || 'ORBIT-LEAD',
            displayName: operatorSnapshot.displayName || 'Operador NERVIY',
            avatarUrl: operatorSnapshot.avatarUrl || '',
            missionsCompleted: verifiedMissions,
            flightTimeSec: Math.round(flightState.flightTimeSec),
            safeReentries: verifiedMissions,
          };
          await window.NexusCloudSync?.upsertOperatorScore?.(entry);
          onStatsUpdate(entry);
        } catch {}
      }
    }

    function close() {
      if (cancelled) return;
      cancelled = true;
      if (animId) cancelAnimationFrame(animId);
      if (timerId) clearTimeout(timerId);
      persistConfigAndScore();
      audio.dispose();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (typeof unsubScMute === 'function') unsubScMute();
      if (threeCleanup) threeCleanup();
      if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
      document.body.classList.remove('is-spacecraft-mode');
      instance = null;
      onExit();
    }

    // Bind Controls
    const onKeyDown = (e) => {
      if (cancelled) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      keys[k] = true;
      audio.resume();
      if (k === 'escape') {
        e.preventDefault();
        close();
      } else if (k === 'h') {
        uiMode = uiMode === 'hangar' ? 'flight' : 'hangar';
        if (uiMode === 'hangar') renderHangarForm();
        syncUiMode();
      } else if (k === '1') setCameraMode('cockpit');
      else if (k === '2') setCameraMode('chase');
      else if (k === '3') setCameraMode('side');
      else if (k === '4') setCameraMode('top');
      else if (k === '5') setCameraMode('rear');
      else if (k === '6') setCameraMode('freecam');
      else if (k === 'x' && flightState) {
        flightState.sasEnabled = !flightState.sasEnabled;
        rootEl.querySelector('#scBtnSas')?.classList.toggle('is-on', flightState.sasEnabled);
      } else if (k === 'l') {
        shipConfig.extLights = !shipConfig.extLights;
        if (shipRig?.spotLight) shipRig.spotLight.intensity = shipConfig.extLights ? 2.4 : 0;
        if (shipRig?.navLights) shipRig.navLights.forEach((l) => { l.visible = shipConfig.extLights; });
        rootEl.querySelector('#scBtnLights')?.classList.toggle('is-on', shipConfig.extLights);
      } else if (k === 'r') {
        triggerQuickDeorbit();
      }
    };
    const onKeyUp = (e) => {
      keys[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Wire UI Buttons
    const scMuteBtn = rootEl.querySelector('#scMuteBtn');
    const unsubScMute = root.NexusSpaceAudio?.onMuteChange?.((muted) => {
      if (scMuteBtn) scMuteBtn.textContent = muted ? '🔇 Mudo' : '🔊 Som';
      if (muted) audio.update(0, 0);
    });
    scMuteBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      root.NexusSpaceAudio?.unlock?.();
      root.NexusSpaceAudio?.toggleMute?.();
    });
    rootEl.querySelector('#scExitBtn')?.addEventListener('click', () => close());
    rootEl.querySelector('#scHangarExitBtn')?.addEventListener('click', () => close());
    rootEl.querySelector('#scHangarCloseBtn')?.addEventListener('click', () => {
      uiMode = 'flight';
      syncUiMode();
    });
    rootEl.querySelector('#scOpenHangarBtn')?.addEventListener('click', () => {
      uiMode = 'hangar';
      renderHangarForm();
      syncUiMode();
    });
    rootEl.querySelector('#scLaunchBtn')?.addEventListener('click', async () => {
      audio.resume();
      try { await window.NexusCloudSync?.saveSpacecraftConfig?.(shipConfig); } catch {}
      const startFlight = () => {
        if (cancelled) return;
        uiMode = 'flight';
        cameraMode = 'cockpit';
        syncUiMode();
      };
      if (window.NexusHyperspaceWarp?.playWarpTransition && !opts.skipBoardingCinematic) {
        window.NexusHyperspaceWarp.playWarpTransition({
          mode: 'boarding',
          durationMs: 8400,
          targetLabel: `${shipConfig.shipName} · COCKPIT`,
          shipConfig,
          onComplete: startFlight,
        });
      } else {
        startFlight();
      }
    });

    rootEl.querySelectorAll('[data-sc-cam]').forEach((btn) => {
      btn.addEventListener('click', () => setCameraMode(btn.dataset.scCam));
    });
    rootEl.querySelector('#scThrottleSlider')?.addEventListener('input', (e) => {
      audio.resume();
      if (flightState) flightState.throttle = Number(e.target.value) / 100;
      const pctEl = rootEl.querySelector('#scThrottlePct');
      if (pctEl) pctEl.textContent = `${e.target.value}%`;
    });
    rootEl.querySelector('#scBtnSas')?.addEventListener('click', (e) => {
      if (!flightState) return;
      flightState.sasEnabled = !flightState.sasEnabled;
      e.currentTarget.classList.toggle('is-on', flightState.sasEnabled);
    });
    rootEl.querySelector('#scBtnLights')?.addEventListener('click', (e) => {
      shipConfig.extLights = !shipConfig.extLights;
      cockpitSys.lightsOn = shipConfig.extLights;
      if (shipRig?.spotLight) shipRig.spotLight.intensity = shipConfig.extLights ? 2.4 : 0;
      if (shipRig?.navLights) shipRig.navLights.forEach((l) => { l.visible = shipConfig.extLights; });
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      e.currentTarget.classList.toggle('is-on', shipConfig.extLights);
      syncCockpitSwitches();
    });
    rootEl.querySelectorAll('[data-sc-burn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.resume();
        const mode = btn.dataset.scBurn;
        activeBurnMode = activeBurnMode === mode ? null : mode;
        rootEl.querySelectorAll('[data-sc-burn]').forEach((b) => b.classList.toggle('is-on', b.dataset.scBurn === activeBurnMode));
        if (flightState && activeBurnMode && flightState.throttle < 0.35) {
          flightState.throttle = 0.65;
          const sl = rootEl.querySelector('#scThrottleSlider');
          if (sl) sl.value = '65';
          const pct = rootEl.querySelector('#scThrottlePct');
          if (pct) pct.textContent = '65%';
        }
      });
    });
    const boostBtn = rootEl.querySelector('#scBtnBoost');
    if (boostBtn) {
      boostBtn.addEventListener('pointerdown', () => { audio.resume(); touchActions.boost = true; boostBtn.classList.add('is-on'); });
      boostBtn.addEventListener('pointerup', () => { touchActions.boost = false; boostBtn.classList.remove('is-on'); });
      boostBtn.addEventListener('pointerleave', () => { touchActions.boost = false; boostBtn.classList.remove('is-on'); });
    }
    rootEl.querySelector('#scBtnDeorbit')?.addEventListener('click', () => triggerQuickDeorbit());

    const syncCockpitSwitches = () => {
      const setOn = (id, v) => rootEl.querySelector(id)?.classList.toggle('is-on', Boolean(v));
      setOn('#scBtnThrust', cockpitSys.thrustOn);
      setOn('#scBtnAuto', cockpitSys.autopilotOn);
      setOn('#scBtnGear', cockpitSys.gearDown);
      setOn('#scBtnShield', cockpitSys.shieldOn);
      setOn('#scBtnLights', cockpitSys.lightsOn);
      setOn('#scBtnRadar', cockpitSys.radarMode !== 'off');
      const setT = (id, v) => { const n = rootEl.querySelector(id); if (n) n.textContent = v; };
      setT('#scMfdGear', cockpitSys.gearDown ? 'BAIXADO' : 'RECOLH.');
      setT('#scMfdAuto', cockpitSys.autopilotOn ? 'ATIVO' : 'OFF');
      setT('#scMfdShield', cockpitSys.shieldOn ? 'ATIVO' : 'OFF');
      setT('#scMfdLights', cockpitSys.lightsOn ? 'ON' : 'OFF');
      setT('#scRadarModeTag', cockpitSys.radarMode === 'orbit' ? 'SOLAR' : (cockpitSys.radarMode === 'satellites' ? 'SATÉLITES' : 'OFF'));
      const activeSpec = Physics?.getPlanetSpec?.(cockpitSys.targetBody || 'earth') || { name: 'Terra' };
      setT('#scTargetTag', String(activeSpec.name || 'TERRA').toUpperCase());
      const activeLanding = cockpitSys.landingPlanet === 'mars' ? 'MARTE' : 'LUA';
      setT('#scMfdMoonSt', cockpitSys.landingStage === 'landed' ? `POUSADO ${activeLanding}!` : (cockpitSys.landingStage === 'descending' ? 'DESCENDO' : (cockpitSys.landingStage === 'approach' ? 'APROX.' : 'EM VOO')));
      const disBtn = rootEl.querySelector('#scDisembarkBtn');
      if (disBtn) {
        disBtn.hidden = cockpitSys.landingStage !== 'landed';
        disBtn.textContent = cockpitSys.landingPlanet === 'mars'
          ? 'Desembarcar · Goku 3D (MARTE)'
          : 'Desembarcar · Sasuke Lunar (LUA)';
      }
      const landMoonBtn = rootEl.querySelector('#scBtnLandMoon');
      if (landMoonBtn) {
        const isMoon = cockpitSys.landingPlanet !== 'mars';
        landMoonBtn.textContent = (cockpitSys.landingStage === 'landed' && isMoon)
          ? 'Sair Sasuke (Lua)'
          : (cockpitSys.landingStage !== 'cruise' && isMoon ? 'Pousando...' : 'Pousar Lua');
        landMoonBtn.classList.toggle('is-on', cockpitSys.landingStage !== 'cruise' && isMoon);
      }
      const landMarsBtn = rootEl.querySelector('#scBtnLandMars');
      if (landMarsBtn) {
        const isMars = cockpitSys.landingPlanet === 'mars';
        landMarsBtn.textContent = (cockpitSys.landingStage === 'landed' && isMars)
          ? 'Sair Goku (Marte)'
          : (cockpitSys.landingStage !== 'cruise' && isMars ? 'Pousando...' : 'Pousar Marte');
        landMarsBtn.classList.toggle('is-on', cockpitSys.landingStage !== 'cruise' && isMars);
      }
      rootEl.querySelectorAll('[data-sc-planet]').forEach((b) => {
        b.classList.toggle('active', b.dataset.scPlanet === (cockpitSys.targetBody || 'earth'));
      });
    };

    const launchGokuOnSurface = (planetId = 'moon') => {
      const targetPlanet = planetId === 'mars' ? 'mars' : 'moon';
      const opener = targetPlanet === 'moon'
        ? (root.NexusLunarSasukeMode?.open || root.NexusGokuSurfaceMode?.open)
        : (root.NexusGokuSurfaceMode?.open || root.NexusLunarSasukeMode?.open);
      if (!opener) return;
      rootEl.style.display = 'none';
      cancelled = false;
      opener({
        planet: targetPlanet,
        shipConfig,
        onReturnToShip: () => {
          rootEl.style.display = '';
          cockpitSys.landingStage = 'cruise';
          cockpitSys.landingProgress = 0;
          cockpitSys.thrustOn = true;
          landingPlayedFx = false;
          syncCockpitSwitches();
        },
        onExitAll: () => close(),
      });
    };

    let activeFocusPlanet = 'earth';
    let focusWarpBlend = 1;
    const setTargetPlanet = (planetId) => {
      activeFocusPlanet = planetId || 'earth';
      cockpitSys.targetBody = activeFocusPlanet;
      cockpitSys.landingStage = 'cruise';
      cockpitSys.landingProgress = 0;
      landingPlayedFx = false;
      focusWarpBlend = 0;
      if (flightState) {
        flightState.lastBurnLabel = `WARP → ${(Physics?.getPlanetSpec?.(activeFocusPlanet)?.name || activeFocusPlanet).toUpperCase()}`;
        flightState.throttle = Math.max(flightState.throttle, 0.35);
      }
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      syncCockpitSwitches();
    };

    rootEl.querySelectorAll('[data-sc-planet]').forEach((btn) => {
      btn.addEventListener('click', () => setTargetPlanet(btn.dataset.scPlanet));
    });

    rootEl.querySelector('#scBtnThrust')?.addEventListener('click', () => {
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      Physics?.toggleCockpitSystem?.(cockpitSys, 'thrust');
      if (flightState && !cockpitSys.thrustOn) flightState.throttle = 0;
      else if (flightState && flightState.throttle < 0.25) flightState.throttle = 0.45;
      syncCockpitSwitches();
    });
    rootEl.querySelector('#scBtnAuto')?.addEventListener('click', () => {
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      Physics?.toggleCockpitSystem?.(cockpitSys, 'autopilot');
      if (flightState) flightState.sasEnabled = true;
      syncCockpitSwitches();
    });
    rootEl.querySelector('#scBtnGear')?.addEventListener('click', () => {
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      Physics?.toggleCockpitSystem?.(cockpitSys, 'gear');
      syncCockpitSwitches();
    });
    rootEl.querySelector('#scBtnShield')?.addEventListener('click', () => {
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      Physics?.toggleCockpitSystem?.(cockpitSys, 'shield');
      syncCockpitSwitches();
    });
    rootEl.querySelector('#scBtnRadar')?.addEventListener('click', () => {
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      Physics?.toggleCockpitSystem?.(cockpitSys, 'radar');
      syncCockpitSwitches();
    });
    const beginLanding = (planetId) => {
      root.NexusSpaceAudio?.playSpaceFx?.('switch');
      if (cockpitSys.landingStage === 'landed' && cockpitSys.landingPlanet === planetId) {
        launchGokuOnSurface(planetId);
        return;
      }
      activeFocusPlanet = planetId;
      cockpitSys.targetBody = planetId;
      cockpitSys.landingPlanet = planetId;
      cockpitSys.landingStage = 'approach';
      cockpitSys.landingProgress = 0;
      focusWarpBlend = 0;
      landingPlayedFx = false;
      syncCockpitSwitches();
    };
    rootEl.querySelector('#scBtnLandMoon')?.addEventListener('click', () => beginLanding('moon'));
    rootEl.querySelector('#scBtnLandMars')?.addEventListener('click', () => beginLanding('mars'));
    rootEl.querySelector('#scDisembarkBtn')?.addEventListener('click', () => launchGokuOnSurface(cockpitSys.landingPlanet || 'moon'));
    syncCockpitSwitches();

    // Mobile touch action buttons
    const bindHold = (id, keyName) => {
      const el = rootEl.querySelector(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.resume(); touchActions[keyName] = true; el.classList.add('is-on'); });
      el.addEventListener('pointerup', () => { touchActions[keyName] = false; el.classList.remove('is-on'); });
      el.addEventListener('pointercancel', () => { touchActions[keyName] = false; el.classList.remove('is-on'); });
    };
    bindHold('#scTouchBoost', 'boost');
    bindHold('#scTouchRetro', 'retro');
    rootEl.querySelector('#scTouchReentry')?.addEventListener('click', () => triggerQuickDeorbit());
    rootEl.querySelector('#scTouchCam')?.addEventListener('click', () => {
      const list = Physics?.CAMERA_MODES || [{ id: 'cockpit' }, { id: 'chase' }, { id: 'side' }, { id: 'top' }, { id: 'rear' }, { id: 'freecam' }];
      const idx = list.findIndex((c) => c.id === cameraMode);
      setCameraMode(list[(idx + 1) % list.length].id);
    });

    // Virtual Joystick (Mobile)
    const joyEl = rootEl.querySelector('#scJoystick');
    const knobEl = rootEl.querySelector('#scJoystickKnob');
    if (joyEl && knobEl) {
      let joyId = null;
      const maxR = 38;
      const updateJoy = (clientX, clientY) => {
        const rect = joyEl.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
        touchJoy.x = dx / maxR;
        touchJoy.y = dy / maxR;
      };
      joyEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.resume();
        joyId = e.pointerId;
        touchJoy.active = true;
        joyEl.setPointerCapture?.(e.pointerId);
        updateJoy(e.clientX, e.clientY);
      });
      joyEl.addEventListener('pointermove', (e) => {
        if (!touchJoy.active || e.pointerId !== joyId) return;
        updateJoy(e.clientX, e.clientY);
      });
      const resetJoy = () => {
        touchJoy.active = false;
        touchJoy.x = 0;
        touchJoy.y = 0;
        knobEl.style.transform = 'translate(0px, 0px)';
      };
      joyEl.addEventListener('pointerup', resetJoy);
      joyEl.addEventListener('pointercancel', resetJoy);
    }

    // Canvas mouse/touch look for free-cam & cockpit glance
    const canvas = rootEl.querySelector('#scViewportCanvas');
    canvas?.addEventListener('pointerdown', (e) => {
      isDragging = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!isDragging || cancelled) return;
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      if (cameraMode === 'freecam' || uiMode === 'hangar') {
        freeCamYaw -= dx * 0.008;
        freeCamPitch = Math.max(-1.1, Math.min(1.1, freeCamPitch + dy * 0.006));
      } else if (cameraMode === 'cockpit') {
        cockpitLookYaw = Math.max(-0.55, Math.min(0.55, cockpitLookYaw - dx * 0.004));
        cockpitLookPitch = Math.max(-0.35, Math.min(0.35, cockpitLookPitch - dy * 0.0035));
      }
    });
    window.addEventListener('pointerup', () => { isDragging = false; });

    // Load saved config asynchronously if not explicitly supplied (never overwrite active user edits)
    if (!opts.shipConfig && window.NexusCloudSync?.loadSpacecraftConfig) {
      window.NexusCloudSync.loadSpacecraftConfig().then((saved) => {
        if (!saved || cancelled || userEditedShip) return;
        shipConfig = Physics ? Physics.sanitizeSpacecraftConfig(saved) : saved;
        const lbl = rootEl.querySelector('#scShipNameLabel');
        if (lbl) lbl.textContent = shipConfig.shipName;
        rebuildShipMesh?.();
        if (uiMode === 'hangar') renderHangarForm();
      }).catch(() => {});
    }

    renderHangarForm();
    syncUiMode();

    // Initialize Unified 3D Solar System & Spacecraft WebGL Scene
    (async () => {
      try {
        const THREE = await import('/vendor/three/three.module.js');
        if (cancelled) return;

        let isSoftHint = Boolean(navigator.webdriver);
        try {
          const p = document.createElement('canvas');
          const pgl = p.getContext('webgl2') || p.getContext('webgl');
          const ext = pgl?.getExtension?.('WEBGL_debug_renderer_info');
          const gStr = ext ? String(pgl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
          if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gStr)) isSoftHint = true;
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

        const dprGov = !isSoft && Physics?.createAdaptiveDprGovernor
          ? Physics.createAdaptiveDprGovernor({
              maxDpr: Math.min(window.devicePixelRatio || 1, window.innerWidth <= 768 ? 1.5 : 2),
              minDpr: 0.75,
              initialDpr: Math.min(window.devicePixelRatio || 1, window.innerWidth <= 768 ? 1.35 : 1.75),
            })
          : null;
        renderer.setPixelRatio(isSoft ? 0.8 : (dprGov ? dprGov.getDpr() : Math.min(window.devicePixelRatio || 1, 2)));
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.18;

        const spaceColor = new THREE.Color('#02050b');
        const atmoSkyColor = new THREE.Color('#1658b5');
        const curSkyColor = spaceColor.clone();

        const scene = new THREE.Scene();
        scene.background = curSkyColor;
        scene.fog = new THREE.FogExp2('#02050b', 0.002);
        const envRT = buildOrbitalStudioEnv(THREE, renderer);
        scene.environment = envRT.texture;
        const pbrMaps = buildAeroPbrMaps(THREE);

        const camera = new THREE.PerspectiveCamera(56, window.innerWidth / Math.max(1, window.innerHeight), 0.08, 420);

        // Lighting
        scene.add(new THREE.HemisphereLight('#a8d8ff', '#0b1830', 1.1));
        const sunDir = new THREE.Vector3(0.75, 0.25, 0.62).normalize();
        const sunLight = new THREE.DirectionalLight('#fff4e0', 2.45);
        sunLight.position.copy(sunDir).multiplyScalar(120);
        scene.add(sunLight);
        const rimLight = new THREE.DirectionalLight('#38bdf8', 1.05);
        rimLight.position.set(-40, 22, -45);
        scene.add(rimLight);

        // Nebula Backdrop Dome
        const nebTex = new THREE.CanvasTexture(buildNebulaTexture());
        nebTex.colorSpace = THREE.SRGBColorSpace;
        const nebulaDome = new THREE.Mesh(
          new THREE.SphereGeometry(280, 24, 16),
          new THREE.MeshBasicMaterial({ map: nebTex, side: THREE.BackSide, transparent: true, opacity: 0.75, depthWrite: false })
        );
        scene.add(nebulaDome);

        // Dense Multi-Temperature Starfield
        const starCount = isSoft ? 480 : 1800;
        const starGeo = new THREE.BufferGeometry();
        const sPos = new Float32Array(starCount * 3);
        const sCol = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
          const rad = 110 + Math.random() * 140;
          const th = Math.random() * Math.PI * 2;
          const ph = Math.acos(2 * Math.random() - 1);
          sPos[i * 3] = rad * Math.sin(ph) * Math.cos(th);
          sPos[i * 3 + 1] = rad * Math.cos(ph);
          sPos[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th);
          const pick = Math.random();
          if (pick < 0.22) { sCol[i * 3] = 0.72; sCol[i * 3 + 1] = 0.86; sCol[i * 3 + 2] = 1.0; }
          else if (pick < 0.4) { sCol[i * 3] = 1.0; sCol[i * 3 + 1] = 0.92; sCol[i * 3 + 2] = 0.78; }
          else { sCol[i * 3] = 0.95; sCol[i * 3 + 1] = 0.97; sCol[i * 3 + 2] = 1.0; }
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
        starGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
        const starC = document.createElement('canvas');
        starC.width = 64;
        starC.height = 64;
        const sCtx = starC.getContext('2d');
        const sGrad = sCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
        sGrad.addColorStop(0.0, 'rgba(255,255,255,1)');
        sGrad.addColorStop(0.28, 'rgba(232,244,255,0.92)');
        sGrad.addColorStop(0.6, 'rgba(147,197,253,0.28)');
        sGrad.addColorStop(1.0, 'rgba(147,197,253,0)');
        sCtx.fillStyle = sGrad;
        sCtx.fillRect(0, 0, 64, 64);
        const starSpriteTex = new THREE.CanvasTexture(starC);
        starSpriteTex.colorSpace = THREE.SRGBColorSpace;
        const stars = new THREE.Points(
          starGeo,
          new THREE.PointsMaterial({
            size: 1.35,
            map: starSpriteTex,
            vertexColors: true,
            transparent: true,
            opacity: 0.94,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            alphaTest: 0.02,
          })
        );
        scene.add(stars);

        // Glowing Sun Disc
        const sunDisc = new THREE.Mesh(
          new THREE.SphereGeometry(7.2, 20, 16),
          new THREE.MeshBasicMaterial({ color: '#fff4d4' })
        );
        sunDisc.position.copy(sunDir).multiplyScalar(185);
        const sunHalo = new THREE.Mesh(
          new THREE.SphereGeometry(13.5, 16, 12),
          new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        sunHalo.position.copy(sunDisc.position);
        scene.add(sunDisc, sunHalo);

        // Earth with Custom Day/Night City-Lights Terminator Shader
        const { dayC, nightC } = buildEarthDayNightTextures(isSoft);
        const dayTex = new THREE.CanvasTexture(dayC);
        dayTex.colorSpace = THREE.SRGBColorSpace;
        const nightTex = new THREE.CanvasTexture(nightC);
        nightTex.colorSpace = THREE.SRGBColorSpace;

        const earthMat = new THREE.ShaderMaterial({
          uniforms: {
            uDayMap: { value: dayTex },
            uNightMap: { value: nightTex },
            uSunDir: { value: sunDir.clone() },
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vWorldNormal;
            varying vec3 vViewPos;
            void main() {
              vUv = uv;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldNormal = normalize(mat3(modelMatrix) * normal);
              vec4 mv = viewMatrix * wp;
              vViewPos = -mv.xyz;
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            uniform sampler2D uDayMap;
            uniform sampler2D uNightMap;
            uniform vec3 uSunDir;
            varying vec2 vUv;
            varying vec3 vWorldNormal;
            varying vec3 vViewPos;
            void main() {
              vec3 n = normalize(vWorldNormal);
              float ndl = dot(n, normalize(uSunDir));
              float dayFactor = smoothstep(-0.18, 0.26, ndl);
              vec3 dayCol = texture2D(uDayMap, vUv).rgb * (0.28 + 0.92 * max(0.0, ndl));
              vec3 nightLights = texture2D(uNightMap, vUv).rgb * (1.0 - smoothstep(-0.15, 0.2, ndl)) * 1.45;
              vec3 vDir = normalize(vViewPos);
              float fres = pow(1.0 - max(0.0, dot(vDir, n)), 3.2);
              vec3 rimCol = mix(vec3(0.18, 0.56, 1.0), vec3(0.45, 0.85, 1.0), dayFactor) * fres * 0.55;
              gl_FragColor = vec4(mix(dayCol * 0.14 + nightLights, dayCol, dayFactor) + rimCol, 1.0);
            }
          `,
        });

        const earthSeg = isSoft ? 28 : 48;
        const earthGroup = new THREE.Group();
        const EARTH_R = 26;
        earthGroup.position.set(0, -35.8, -22);
        const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, earthSeg, earthSeg), earthMat);
        const earthCloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.0, depthWrite: false });
        const earthCloudMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.012, earthSeg, earthSeg), earthCloudMat);
        const earthAtmos = buildAtmosphereShell(THREE, EARTH_R * 1.06, '#38bdf8', 0.82);
        const orbitRing = new THREE.Mesh(
          new THREE.TorusGeometry(EARTH_R + 5.8, 0.08, 6, isSoft ? 64 : 120),
          new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 })
        );
        orbitRing.rotation.set(Math.PI * 0.46, 0.2, 0.08);
        earthGroup.add(earthMesh, earthCloudMesh, earthAtmos, orbitRing);
        scene.add(earthGroup);

        // Real-proportion (27.3%) Cratered 3D Moon in centered 5.1° orbit around Earth
        const MOON_ORBIT_R = EARTH_R * 2.15;
        const MOON_INCL_RAD = (5.145 * Math.PI) / 180;
        const lunarOrbitRing = new THREE.Mesh(
          new THREE.TorusGeometry(MOON_ORBIT_R, 0.08, 6, isSoft ? 56 : 108),
          new THREE.MeshBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.28 })
        );
        lunarOrbitRing.rotation.x = Math.PI / 2 - MOON_INCL_RAD;
        earthGroup.add(lunarOrbitRing);

        const moonTex = new THREE.CanvasTexture(buildMoonTexture());
        moonTex.colorSpace = THREE.SRGBColorSpace;
        const moonMesh = new THREE.Mesh(
          new THREE.SphereGeometry(EARTH_R * 0.2727, isSoft ? 18 : 32, isSoft ? 18 : 32),
          new THREE.MeshStandardMaterial({ map: moonTex, roughness: 0.92, metalness: 0.02 })
        );
        let moonOrbitAng = 2.15;
        moonMesh.position.set(Math.cos(moonOrbitAng) * MOON_ORBIT_R, 2, Math.sin(moonOrbitAng) * MOON_ORBIT_R);
        earthGroup.add(moonMesh);

        // Upgrade Earth, clouds, night city lights & Moon with real NASA textures
        const scNasaTexs = [];
        const scLoader = new THREE.TextureLoader();
        const maxScAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);
        const prepScTex = (tex, isCol = true) => {
          tex.colorSpace = isCol ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.anisotropy = maxScAniso;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.needsUpdate = true;
          scNasaTexs.push(tex);
          return tex;
        };
        scLoader.load('/assets/space/earth-day.jpg', (tex) => {
          if (cancelled) { tex.dispose(); return; }
          earthMat.uniforms.uDayMap.value = prepScTex(tex, true);
        }, undefined, () => {});
        scLoader.load('/assets/space/earth-night.jpg', (tex) => {
          if (cancelled) { tex.dispose(); return; }
          earthMat.uniforms.uNightMap.value = prepScTex(tex, true);
        }, undefined, () => {});
        scLoader.load('/assets/space/earth-clouds.png', (tex) => {
          if (cancelled) { tex.dispose(); return; }
          earthCloudMat.map = prepScTex(tex, true);
          earthCloudMat.opacity = 0.62;
          earthCloudMat.needsUpdate = true;
        }, undefined, () => {});
        scLoader.load('/assets/space/moon-color.jpg', (tex) => {
          if (cancelled) { tex.dispose(); return; }
          prepScTex(tex, true);
          moonMesh.material.map = tex;
          moonMesh.material.bumpMap = tex;
          moonMesh.material.bumpScale = 0.14;
          moonMesh.material.needsUpdate = true;
        }, undefined, () => {});

        // Full Solar System World Group (all other planets + Saturn rings + Sun corona)
        const solarWorldGroup = new THREE.Group();
        const solarBodies = new Map();
        const solarSpecList = Physics?.SOLAR_PLANETS || [];
        const solarSeg = isSoft ? 20 : 34;
        const solarTexList = [];
        for (const spec of solarSpecList) {
          if (spec.id === 'earth' || spec.id === 'moon') continue;
          const pCanvas = buildPlanetSurfaceTexture(spec.id);
          const pTex = new THREE.CanvasTexture(pCanvas);
          pTex.colorSpace = THREE.SRGBColorSpace;
          solarTexList.push(pTex);
          const pGroup = new THREE.Group();
          const mat = spec.id === 'sun'
            ? new THREE.MeshBasicMaterial({ map: pTex })
            : new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.78, metalness: 0.06 });
          const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, solarSeg, solarSeg), mat);
          pGroup.add(bodyMesh);
          if (spec.id === 'sun') {
            const corona = new THREE.Mesh(
              new THREE.SphereGeometry(spec.radius * 1.48, 18, 14),
              new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false })
            );
            pGroup.add(corona);
          }
          if (spec.hasAtmo) {
            pGroup.add(buildAtmosphereShell(THREE, spec.radius * 1.07, spec.atmoColor || spec.color, 0.58));
          }
          if (spec.hasRings) {
            const innerR = spec.radius * 1.24;
            const outerR = spec.radius * 2.28;
            const ringGeo = new THREE.RingGeometry(innerR, outerR, isSoft ? 48 : 88, 2);
            // Map U radially from innerR (0) to outerR (1) so Cassini division renders crisp and circular!
            const rPos = ringGeo.attributes.position;
            const rUv = ringGeo.attributes.uv;
            for (let ri = 0; ri < rPos.count; ri++) {
              const dist = Math.hypot(rPos.getX(ri), rPos.getY(ri));
              rUv.setXY(ri, (dist - innerR) / (outerR - innerR), 0.5);
            }
            const rc = document.createElement('canvas');
            rc.width = 256;
            rc.height = 8;
            const rctx = rc.getContext('2d');
            const rg = rctx.createLinearGradient(0, 0, 256, 0);
            rg.addColorStop(0.0, 'rgba(190,165,120,0.0)');
            rg.addColorStop(0.08, 'rgba(185,160,122,0.28)');
            rg.addColorStop(0.24, 'rgba(232,208,158,0.82)');
            rg.addColorStop(0.45, 'rgba(248,232,192,0.92)');
            rg.addColorStop(0.56, 'rgba(218,192,140,0.68)');
            rg.addColorStop(0.61, 'rgba(15,12,10,0.08)'); // Cassini Division
            rg.addColorStop(0.67, 'rgba(22,18,14,0.12)');
            rg.addColorStop(0.72, 'rgba(226,204,158,0.72)');
            rg.addColorStop(0.88, 'rgba(202,178,136,0.48)');
            rg.addColorStop(1.0, 'rgba(180,158,120,0.0)');
            rctx.fillStyle = rg;
            rctx.fillRect(0, 0, 256, 8);
            const ringTex = new THREE.CanvasTexture(rc);
            ringTex.colorSpace = THREE.SRGBColorSpace;
            solarTexList.push(ringTex);
            const ringMat = new THREE.MeshBasicMaterial({ map: ringTex, side: THREE.DoubleSide, transparent: true, opacity: 0.94, depthWrite: false });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.rotation.set(Math.PI * 0.42, 0.22, -0.18);
            pGroup.add(ring);
          }
          const px = Math.cos(spec.angle) * (spec.orbitR * 0.55);
          const pz = Math.sin(spec.angle) * (spec.orbitR * 0.55);
          pGroup.position.set(px, 0, pz);
          solarWorldGroup.add(pGroup);
          solarBodies.set(spec.id, { group: pGroup, mesh: bodyMesh, spec });
        }
        scene.add(solarWorldGroup);
        solarWorldGroup.visible = false;
        const focusPlanetGroup = new THREE.Group();
        scene.add(focusPlanetGroup);
        const focusPlanetClones = new Map();
        for (const [pid, entry] of solarBodies.entries()) {
          const cloneG = entry.group.clone(true);
          cloneG.position.set(0, 0, 0);
          cloneG.visible = false;
          focusPlanetGroup.add(cloneG);
          focusPlanetClones.set(pid, cloneG);
        }

        // Orbiting Satellites with photovoltaic cell texture (arc visibly over the forward horizon limb)
        const satSolarTex = buildSolarPanelTexture(THREE, 'blue_triple');
        const sats = [
          { mesh: buildSmallSatellite(THREE, 0.92, satSolarTex), dist: EARTH_R + 2.8, angle: 0.14, incl: 0.22, speed: 0.045, zOff: 3.5 },
          { mesh: buildSmallSatellite(THREE, 0.56, satSolarTex), dist: EARTH_R + 5.1, angle: -0.24, incl: -0.3, speed: 0.032, zOff: -1.5 },
          { mesh: buildSmallSatellite(THREE, 0.44, satSolarTex), dist: EARTH_R + 7.2, angle: 0.48, incl: 0.42, speed: 0.024, zOff: 2.0 },
        ];
        sats.forEach((s) => earthGroup.add(s.mesh));

        // Reentry Plasma Streak Particles around ship
        const streakCount = isSoft ? 70 : 180;
        const streakPos = new Float32Array(streakCount * 6);
        for (let i = 0; i < streakCount; i++) {
          const sx = (Math.random() - 0.5) * 9.0;
          const sy = (Math.random() - 0.5) * 5.2;
          const sz = -6 - Math.random() * 14;
          const b = i * 6;
          streakPos[b] = sx;
          streakPos[b + 1] = sy;
          streakPos[b + 2] = sz;
          streakPos[b + 3] = sx;
          streakPos[b + 4] = sy;
          streakPos[b + 5] = sz + 3.6;
        }
        const streakGeo = new THREE.BufferGeometry();
        streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
        const streakMat = new THREE.LineBasicMaterial({
          color: '#ffb15c',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const reentryStreaks = new THREE.LineSegments(streakGeo, streakMat);
        scene.add(reentryStreaks);

        // Customizable Spacecraft Anchor
        const shipAnchor = new THREE.Group();
        scene.add(shipAnchor);

        rebuildShipMesh = () => {
          if (shipRig?.group) {
            shipAnchor.remove(shipRig.group);
            if (shipRig.solarTex) try { shipRig.solarTex.dispose(); } catch {}
            shipRig.group.traverse((obj) => {
              if (obj.geometry) try { obj.geometry.dispose(); } catch {}
              if (obj.material) try { obj.material.dispose(); } catch {}
            });
          }
          shipRig = buildCustomizableSpacecraft(THREE, shipConfig, isSoft, pbrMaps);
          shipAnchor.add(shipRig.group);
        };
        rebuildShipMesh();

        const onResize = () => {
          const w = window.innerWidth;
          const h = Math.max(1, window.innerHeight);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
          // Render synchronously so software WebGL never leaves a blank cleared canvas after resize
          try { renderer.render(scene, camera); } catch {}
        };
        window.addEventListener('resize', onResize);

        threeCleanup = () => {
          window.removeEventListener('resize', onResize);
          try { dayTex.dispose(); nightTex.dispose(); moonTex.dispose(); nebTex.dispose(); satSolarTex.dispose(); } catch {}
          scNasaTexs.forEach((t) => { try { t.dispose(); } catch {} });
          try { pbrMaps.bumpTex.dispose(); pbrMaps.roughTex.dispose(); pbrMaps.carbonTex.dispose(); } catch {}
          try { starSpriteTex.dispose(); } catch {}
          try { envRT.dispose(); } catch {}
          if (shipRig?.solarTex) try { shipRig.solarTex.dispose(); } catch {}
          scene.traverse((obj) => {
            if (obj.geometry) try { obj.geometry.dispose(); } catch {}
            if (obj.material) try { obj.material.dispose(); } catch {}
          });
          try { renderer.dispose(); } catch {}
        };

        const lookTarget = new THREE.Vector3();

        function updateHudReadouts() {
          if (!flightState) return;
          const el = flightState.elements;
          const setT = (id, v) => { const n = rootEl.querySelector(id); if (n) n.textContent = v; };
          setT('#scAltVal', `${el.altitudeKm.toFixed(1)} km`);
          setT('#scVelVal', `${el.speedKms.toFixed(2)} km/s`);
          setT('#scApoPerVal', `${Math.round(el.apogeeKm)} / ${Math.round(el.perigeeKm)}`);
          setT('#scInclVal', `${el.inclinationDeg.toFixed(1)}°`);
          setT('#scHeatVal', `${Math.round(flightState.heatC)} °C`);
          setT('#scShieldVal', `${Math.round(flightState.shieldIntegrityPct)}%`);
          setT('#scFuelVal', `${Math.round(flightState.fuelPct)}%`);
          setT('#scDvVal', `${Math.round(flightState.deltaVUsedMs)} m/s`);
          setT('#scBurnStateLabel', flightState.reentryActive ? 'REENTRADA ATIVA' : flightState.lastBurnLabel);
          const banner = rootEl.querySelector('#scReentryBanner');
          if (banner) banner.hidden = !flightState.reentryActive;
          setT('#scReentryGVal', `${flightState.dragG.toFixed(1)} G`);
          const vig = rootEl.querySelector('#scReentryVignette');
          if (vig) vig.style.opacity = String(Math.min(0.88, flightState.plasmaIntensity * 0.92));
        }

        function scheduleAfterDraw(cb) {
          if (gl && typeof gl.fenceSync === 'function') {
            const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush();
            const poll = () => {
              if (cancelled) {
                try { if (sync) gl.deleteSync(sync); } catch {}
                return;
              }
              const s = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
              if (s === gl.UNSIGNALED) timerId = setTimeout(poll, 16);
              else {
                try { if (sync) gl.deleteSync(sync); } catch {}
                timerId = setTimeout(() => { animId = requestAnimationFrame(cb); }, 180);
              }
            };
            timerId = setTimeout(poll, 16);
          } else {
            timerId = setTimeout(() => { animId = requestAnimationFrame(cb); }, 200);
          }
        }

        function frame(now) {
          if (cancelled) return;
          if (!lastTime) lastTime = now;
          const dt = Math.min(0.08, Math.max(0.008, (now - lastTime) / 1000));
          lastTime = now;
          if (dprGov) {
            const nextDpr = dprGov.recordFrameMs(dt * 1000);
            if (Math.abs(renderer.getPixelRatio() - nextDpr) > 0.04) {
              renderer.setPixelRatio(nextDpr);
            }
          }

          // Update background satellites, Earth clouds & centered 27.3% orbiting Moon
          earthMesh.rotation.y += dt * 0.025;
          earthCloudMesh.rotation.y += dt * 0.032;
          moonOrbitAng += dt * 0.065;
          const zFlatM = Math.sin(moonOrbitAng) * MOON_ORBIT_R;
          moonMesh.position.set(
            Math.cos(moonOrbitAng) * MOON_ORBIT_R,
            zFlatM * Math.sin(MOON_INCL_RAD),
            zFlatM * Math.cos(MOON_INCL_RAD)
          );
          moonMesh.rotation.y += dt * 0.032;
          for (const s of sats) {
            s.angle += dt * s.speed;
            s.mesh.position.set(
              Math.sin(s.angle) * s.dist,
              Math.cos(s.angle) * s.dist,
              Math.sin(s.angle * 0.8 + s.incl) * 6.5 + (s.zOff || 0)
            );
            s.mesh.lookAt(0, 0, 0);
          }

          if (cockpitSys.landingStage === 'approach' || cockpitSys.landingStage === 'descending') {
            Physics?.stepLunarLanding?.(cockpitSys, dt);
            if (cockpitSys.landingStage === 'landed' && !landingPlayedFx) {
              landingPlayedFx = true;
              root.NexusSpaceAudio?.playSpaceFx?.('touchdown');
              syncCockpitSwitches();
            }
          }

          if (uiMode === 'hangar') {
            // Live rotating 3D spacecraft preview inside Hangar
            shipAnchor.position.set(0, 0, 0);
            shipAnchor.rotation.set(0.08, now * 0.00055 + freeCamYaw, 0.03);
            if (shipRig) {
              shipRig.group.visible = true;
              const idlePulse = 0.25 + Math.sin(now * 0.01) * 0.06;
              shipRig.flames.forEach((f) => f.scale.set(1, 1, idlePulse));
              shipRig.cores.forEach((c) => c.scale.set(1, 1, idlePulse * 0.8));
              shipRig.plasmaMat.uniforms.uOpacity.value = 0;
              shipRig.plasmaCoreMat.uniforms.uOpacity.value = 0;
            }
            curSkyColor.copy(spaceColor);
            earthGroup.position.set(8, -36, -30);
            if (Math.abs(lastFovApplied - 46) > 0.05) {
              camera.fov = 46;
              camera.updateProjectionMatrix();
              lastFovApplied = 46;
            }
            camera.position.set(-0.9, 1.05, 4.15);
            camera.lookAt(0.55, 0.04, 0);
          } else {
            // Playable Spacecraft Flight Physics
            const pIn = (keys['s'] || keys['arrowdown'] ? -1 : 0) + (keys['w'] || keys['arrowup'] ? 1 : 0) - touchJoy.y;
            const yIn = (keys['d'] || keys['arrowright'] ? -1 : 0) + (keys['a'] || keys['arrowleft'] ? 1 : 0) - touchJoy.x;
            const rIn = (keys['q'] ? 1 : 0) + (keys['e'] ? -1 : 0);
            const thrDelta = (keys['shift'] ? 1 : 0) - (keys['control'] ? 1 : 0);
            const burnMode = keys['b'] || touchActions.retro ? 'retrograde' : activeBurnMode;
            const boost = Boolean(keys['shift'] || touchActions.boost);

            if (flightState && Physics) {
              Physics.stepSpacecraftPhysics(flightState, {
                pitch: pIn,
                yaw: yIn,
                roll: rIn,
                throttleDelta: thrDelta,
                burnMode,
                boost,
              }, dt, shipConfig);

              audio.update(Math.max(flightState.throttle, boost ? 0.9 : 0), flightState.plasmaIntensity);

              // Sky transitions space black -> bright atmospheric blue on reentry
              curSkyColor.copy(spaceColor).lerp(atmoSkyColor, flightState.skyFactor * 0.88);
              scene.fog.color.copy(curSkyColor);
              scene.fog.density = 0.0014 + flightState.skyFactor * 0.009;
              stars.material.opacity = Math.max(0.08, 0.92 - flightState.skyFactor * 0.82);

              // Frame active target planet across the forward cockpit windshield (seamless warp to any Solar System body!)
              const isEarthTarget = activeFocusPlanet === 'earth' || activeFocusPlanet === 'moon';
              earthGroup.visible = isEarthTarget;
              focusPlanetClones.forEach((cg, pid) => {
                cg.visible = !isEarthTarget && pid === activeFocusPlanet;
                if (cg.visible) cg.rotation.y += dt * 0.045;
              });
              focusWarpBlend = Math.min(1, focusWarpBlend + dt * 1.45);
              if (isEarthTarget) {
                if (activeFocusPlanet === 'moon') {
                  const mr = EARTH_R * 0.2727;
                  moonMesh.getWorldPosition(lookTarget);
                  earthGroup.position.set(
                    -Math.cos(moonOrbitAng) * MOON_ORBIT_R,
                    -(mr * 0.42 + 4.8) - Math.sin(moonOrbitAng) * MOON_ORBIT_R * Math.sin(MOON_INCL_RAD),
                    -18.5 - Math.sin(moonOrbitAng) * MOON_ORBIT_R * Math.cos(MOON_INCL_RAD)
                  );
                } else {
                  const altNorm = Math.min(2000, Math.max(12, flightState.elements.altitudeKm));
                  const earthCenterY = -(EARTH_R - 1.2 + altNorm * 0.0082);
                  earthGroup.position.set(0, earthCenterY, -24 - altNorm * 0.005);
                }
              } else {
                const fSpec = Physics?.getPlanetSpec?.(activeFocusPlanet) || { radius: 14 };
                const dDist = activeFocusPlanet === 'saturn' ? fSpec.radius * 3.15 + 22 : fSpec.radius * 1.85 + 16;
                const dY = activeFocusPlanet === 'saturn' ? -fSpec.radius * 0.14 : -fSpec.radius * 0.34;
                focusPlanetGroup.position.set(0, dY, -dDist + (1 - focusWarpBlend) * -28);
              }
              solarWorldGroup.visible = !isEarthTarget && false;

              // Orient ship smoothly with pitch/yaw/roll attitude
              shipAnchor.position.set(0, 0, 0);
              shipAnchor.rotation.set(flightState.pitch * 0.55, flightState.yaw * 0.45, flightState.roll * 0.65);

              // Flames, Reentry plasma bow-shock & fiery streaks
              const thrustScale = 0.16 + Math.max(flightState.throttle, boost ? 1 : 0, burnMode ? 0.72 : 0) * (1.25 + Math.sin(now * 0.06) * 0.22);
              if (shipRig) {
                shipRig.group.visible = cameraMode !== 'cockpit';
                shipRig.flames.forEach((f) => f.scale.set(1, 1, thrustScale));
                shipRig.cores.forEach((c) => c.scale.set(1, 1, thrustScale * 0.85));
                const pi = flightState.plasmaIntensity;
                shipRig.plasmaMat.uniforms.uOpacity.value = Math.min(0.95, pi * (0.85 + Math.sin(now * 0.04) * 0.14));
                shipRig.plasmaCoreMat.uniforms.uOpacity.value = Math.min(0.88, pi * 0.78);
              }
              streakMat.opacity = Math.min(0.95, flightState.plasmaIntensity * 1.05);
              if (flightState.plasmaIntensity > 0.04) {
                const posArr = streakGeo.attributes.position.array;
                for (let i = 0; i < streakCount; i++) {
                  const b = i * 6;
                  posArr[b + 2] += dt * (28 + flightState.plasmaIntensity * 34);
                  posArr[b + 5] = posArr[b + 2] + 3.6;
                  if (posArr[b + 2] > 7) {
                    posArr[b + 2] = -14 - Math.random() * 8;
                    posArr[b + 5] = posArr[b + 2] + 3.6;
                  }
                }
                streakGeo.attributes.position.needsUpdate = true;
              }

              // Camera Shake (trauma * trauma)
              const shake = flightState.shakeTrauma * flightState.shakeTrauma * 0.22;
              const sx = (Math.random() - 0.5) * shake;
              const sy = (Math.random() - 0.5) * shake;

              // 6 Selectable Camera Angles
              if (cameraMode === 'cockpit') {
                camera.fov = 64;
                camera.position.set(sx, 0.3 + sy, -0.35);
                lookTarget.set(
                  Math.sin(cockpitLookYaw + flightState.yaw * 0.25) * 14,
                  -2.5 + Math.sin(cockpitLookPitch + flightState.pitch * 0.35) * 10,
                  -18
                );
              } else if (cameraMode === 'chase') {
                camera.fov = 54;
                camera.position.set(sx, 1.05 + sy, 4.15);
                lookTarget.set(0, 0.05, -3.5);
              } else if (cameraMode === 'side') {
                camera.fov = 50;
                camera.position.set(3.85 + sx, 0.55 + sy, 0.45);
                lookTarget.set(0, -0.1, -0.4);
              } else if (cameraMode === 'top') {
                camera.fov = 52;
                camera.position.set(sx, 4.35 + sy, 0.65);
                lookTarget.set(0, 0, -0.6);
              } else if (cameraMode === 'rear') {
                camera.fov = 52;
                camera.position.set(sx, 0.45 + sy, -3.6);
                lookTarget.set(0, 0, 1.2);
              } else {
                camera.fov = 54;
                camera.position.set(
                  Math.sin(freeCamYaw) * Math.cos(freeCamPitch) * freeCamDist + sx,
                  Math.sin(freeCamPitch) * freeCamDist + sy,
                  Math.cos(freeCamYaw) * Math.cos(freeCamPitch) * freeCamDist
                );
                lookTarget.set(0, 0, 0);
              }
              if (Math.abs(lastFovApplied - camera.fov) > 0.05) {
                camera.updateProjectionMatrix();
                lastFovApplied = camera.fov;
              }
              camera.lookAt(lookTarget);

              // Animate live cockpit stick, throttle lever, artificial horizon & radar MFD (~12 Hz)
              hudTick += dt;
              if (hudTick >= 0.08) {
                hudTick = 0;
                updateHudReadouts();
                const sl = rootEl.querySelector('#scThrottleSlider');
                const pct = Math.round(flightState.throttle * 100);
                if (sl && document.activeElement !== sl) {
                  sl.value = String(pct);
                  const pctEl = rootEl.querySelector('#scThrottlePct');
                  if (pctEl) pctEl.textContent = `${pct}%`;
                }
                const mechThr = rootEl.querySelector('#scMechThrottle');
                if (mechThr) mechThr.style.transform = `translateY(${Math.round((1 - flightState.throttle) * 44)}px)`;
                const mechStk = rootEl.querySelector('#scMechStick');
                if (mechStk) mechStk.style.transform = `rotate(${Math.round((yIn || 0) * 16)}deg) translateY(${Math.round((pIn || 0) * 8)}px)`;
                const hz = rootEl.querySelector('#scHorizonInner');
                if (hz) hz.style.transform = `translateY(${Math.round(flightState.pitch * 38)}px) rotate(${(-flightState.roll * 28).toFixed(1)}deg)`;
                const rm = rootEl.querySelector('#scRadarMoonDot');
                if (rm) {
                  const pSpec = Physics?.getPlanetSpec?.(activeFocusPlanet) || { color: '#cbd5e1', angle: moonOrbitAng };
                  const ang = activeFocusPlanet === 'earth' ? moonOrbitAng : pSpec.angle + now * 0.00025;
                  rm.setAttribute('cx', (Math.cos(ang) * 34).toFixed(1));
                  rm.setAttribute('cy', (Math.sin(ang) * 34).toFixed(1));
                  rm.setAttribute('fill', pSpec.color || '#cbd5e1');
                  rm.style.opacity = cockpitSys.radarMode === 'off' ? '0' : '1';
                }
                const rs = rootEl.querySelector('#scRadarSweep');
                if (rs) {
                  const sa = (now * 0.0018) % (Math.PI * 2);
                  rs.setAttribute('x2', (Math.cos(sa) * 52).toFixed(1));
                  rs.setAttribute('y2', (Math.sin(sa) * 52).toFixed(1));
                  rs.style.opacity = cockpitSys.radarMode === 'off' ? '0' : '0.5';
                }
                if (cockpitSys.landingStage !== 'cruise') syncCockpitSwitches();
              }
            }
          }

          renderer.render(scene, camera);

          if (isSoft) {
            scheduleAfterDraw(frame);
          } else {
            animId = requestAnimationFrame(frame);
          }
        }

        animId = requestAnimationFrame(frame);
      } catch (err) {
        console.warn('Spacecraft WebGL fallback:', err?.message || err);
      }
    })();

    instance = {
      close,
      setMode: (m) => {
        uiMode = m;
        if (m === 'hangar') renderHangarForm();
        syncUiMode();
      },
      triggerDeorbit: triggerQuickDeorbit,
      setCameraMode,
    };
  }

  root.NexusSpacecraftMode = {
    open,
    openHangar: (opts = {}) => open({ ...opts, openHangar: true }),
    close: () => instance?.close?.(),
    isOpen: () => Boolean(instance),
    setCameraMode: (m) => instance?.setCameraMode?.(m),
    triggerDeorbit: () => instance?.triggerDeorbit?.(),
  };
})(typeof window !== 'undefined' ? window : this);
