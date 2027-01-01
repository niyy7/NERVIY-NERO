(function (root) {
  let rafId = null;
  let softSolarTimer = null;
  let running = false;
  let liveRealtime = true;
  let simMs = Date.now();
  let lastRenderTs = 0;
  let warpDaysPerSec = 0;
  let cosmicMode = 'solar'; // 'solar' | 'galaxy' | 'universe'
  let scaleMode = 'cinematic'; // 'cinematic' | 'orbital'
  let selectedId = 'earth';
  let renderer = null;
  let scene = null;
  let camera = null;
  let controls = null;
  let resizeObserver = null;
  let followTarget = false;
  let planetMeshes = {};
  let orbitLines = {};
  let labelEls = {};
  let moonMesh = null;
  let earthCloudMesh = null;
  let extraMoons = [];
  let sunUniforms = null;
  let asteroidBeltMesh = null;
  let galaxyGroup = null;
  let universeGroup = null;
  let solarGroup = null;
  let graphicsCfg = { maxFps: 120, effectiveDpr: 1.75, effectiveParticleScale: 1.0, autoFps: true };
  let dynamicDpr = 1.25;
  let contextLostHandler = null;
  let contextRestoredHandler = null;
  let canvasRef = null;
  let isDockCollapsed = false;

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  function getPlanets() {
    return (root.NexusTelemetry && root.NexusTelemetry.SOLAR_PLANETS) || [];
  }

  function mapAuToScene(posAu, mode) {
    if (!posAu) return { x: 0, y: 0, z: 0 };
    const r = Math.hypot(posAu.xAu, posAu.yAu, posAu.zAu);
    if (r < 1e-6) return { x: 0, y: 0, z: 0 };
    const mappedR = mode === 'orbital'
      ? 14 + Math.pow(r, 0.56) * 20
      : 16 + Math.log1p(r * 2.15) * 32;
    const s = mappedR / r;
    return {
      x: posAu.xAu * s,
      y: posAu.yAu * s * 1.4,
      z: posAu.zAu * s,
    };
  }

  function hash2(x, y, seed) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function createAtmosphereMaterial(THREE, colorHex, power = 3.1, intensity = 0.78) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uPower: { value: power },
        uIntensity: { value: intensity },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uPower;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float rim = max(0.0, 1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))));
          float glow = pow(rim, uPower) * uIntensity;
          gl_FragColor = vec4(uColor * (0.95 + glow * 0.45), glow);
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
  }

  function createSunShaderMaterial(THREE) {
    const uniforms = {
      uTime: { value: 0 },
    };
    sunUniforms = uniforms;
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = normalize(position);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.52;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.08 + vec3(0.31, -0.27, 0.19);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 p = vLocalPos * 4.2 + vec3(uTime * 0.045, -uTime * 0.03, uTime * 0.025);
          float g1 = fbm(p);
          float g2 = fbm(p * 2.1 - vec3(uTime * 0.05));
          float heat = clamp(g1 * 0.65 + g2 * 0.52, 0.0, 1.0);
          float spot = smoothstep(0.18, 0.34, g1);

          vec3 colDark = vec3(0.68, 0.16, 0.02);
          vec3 colMid = vec3(1.0, 0.52, 0.06);
          vec3 colBright = vec3(1.0, 0.92, 0.58);
          vec3 col = mix(colDark, colMid, smoothstep(0.18, 0.62, heat));
          col = mix(col, colBright, smoothstep(0.55, 0.95, heat));
          col *= mix(0.68, 1.08, spot);

          float ndv = max(0.0, dot(normalize(vNormal), normalize(vViewDir)));
          float limb = pow(ndv, 0.42);
          float rimGlow = pow(1.0 - ndv, 2.8) * 0.85;
          col = col * (0.62 + 0.58 * limb) + vec3(1.0, 0.58, 0.14) * rimGlow;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }

  function createPlanetMaps(THREE, id, targetWidth = 1024, maxAniso = 8) {
    const texW = Math.max(512, Math.min(2048, Number(targetWidth || 1024)));
    const texH = Math.round(texW * 0.5);
    const sc = texW / 1024;
    const c = document.createElement('canvas');
    c.width = texW;
    c.height = texH;
    const ctx = c.getContext('2d');
    ctx.save();
    if (sc !== 1) ctx.scale(sc, sc);

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 512;
    bumpCanvas.height = 256;
    const bCtx = bumpCanvas.getContext('2d');
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 512, 256);

    let nightTex = null;

    if (id === 'earth') {
      const sea = ctx.createLinearGradient(0, 0, 0, 512);
      sea.addColorStop(0, '#0a2a5c');
      sea.addColorStop(0.5, '#0b448f');
      sea.addColorStop(1, '#072149');
      ctx.fillStyle = sea;
      ctx.fillRect(0, 0, 1024, 512);

      const nightCanvas = document.createElement('canvas');
      nightCanvas.width = 512;
      nightCanvas.height = 256;
      const nCtx = nightCanvas.getContext('2d');
      nCtx.fillStyle = '#000000';
      nCtx.fillRect(0, 0, 512, 256);

      const patches = [
        [235, 148, 92, 62], [285, 318, 58, 90], [520, 134, 112, 54],
        [548, 265, 76, 94], [705, 142, 148, 70], [826, 336, 68, 46],
      ];
      patches.forEach(([x, y, rx, ry], pi) => {
        ctx.fillStyle = '#1e693b';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4c8635';
        ctx.beginPath();
        ctx.ellipse(x + 12, y - 9, rx * 0.62, ry * 0.56, 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#9c8656';
        ctx.beginPath();
        ctx.ellipse(x - 10, y + 8, rx * 0.34, ry * 0.28, -0.2, 0, Math.PI * 2);
        ctx.fill();

        bCtx.fillStyle = '#c8c8c8';
        bCtx.beginPath();
        bCtx.ellipse(x * 0.5, y * 0.5, rx * 0.5, ry * 0.5, 0.35, 0, Math.PI * 2);
        bCtx.fill();

        // City lights clusters
        for (let k = 0; k < 24; k++) {
          const a = hash2(k, pi, 1.3) * Math.PI * 2;
          const d = Math.sqrt(hash2(k, pi, 4.7)) * 0.72;
          const cx = (x + Math.cos(a) * rx * d) * 0.5;
          const cy = (y + Math.sin(a) * ry * d) * 0.5;
          nCtx.fillStyle = 'rgba(255, 205, 118, 0.85)';
          nCtx.fillRect(cx, cy, 1.8, 1.8);
        }
      });

      // Polar ice caps
      ctx.fillStyle = 'rgba(238, 246, 255, 0.94)';
      ctx.fillRect(0, 0, 1024, 30);
      ctx.fillRect(0, 482, 1024, 30);

      nightTex = new THREE.CanvasTexture(nightCanvas);
      nightTex.colorSpace = THREE.SRGBColorSpace;
      nightTex.anisotropy = maxAniso;
    } else if (id === 'mars') {
      ctx.fillStyle = '#b94b28';
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 420; i++) {
        const px = hash2(i, 1, 2) * 1024;
        const py = hash2(i, 2, 3) * 512;
        const rw = 10 + hash2(i, 3, 4) * 52;
        const rh = 6 + hash2(i, 4, 5) * 24;
        const dark = i % 2 === 0;
        ctx.fillStyle = dark ? 'rgba(72,22,10,0.34)' : 'rgba(235,148,100,0.26)';
        ctx.beginPath();
        ctx.ellipse(px, py, rw, rh, 0.25, 0, Math.PI * 2);
        ctx.fill();
        bCtx.fillStyle = dark ? 'rgba(40,40,40,0.35)' : 'rgba(220,220,220,0.3)';
        bCtx.beginPath();
        bCtx.ellipse(px * 0.5, py * 0.5, rw * 0.5, rh * 0.5, 0.25, 0, Math.PI * 2);
        bCtx.fill();
      }
      ctx.fillStyle = 'rgba(248, 251, 255, 0.9)';
      ctx.fillRect(0, 0, 1024, 24);
      ctx.fillRect(0, 488, 1024, 24);
    } else if (id === 'jupiter') {
      const bands = ['#dec19b', '#b87c4b', '#f2e0c8', '#98532f', '#e7cb9f', '#7e4022', '#f7ead6', '#a96539', '#d9b589'];
      bands.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, (i / bands.length) * 512, 1024, 512 / bands.length + 5);
      });
      // Turbulent eddy wisps
      for (let i = 0; i < 190; i++) {
        const y = hash2(i, 2, 9) * 512;
        const x = hash2(i, 1, 7) * 1024;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,225,0.2)' : 'rgba(92,42,20,0.22)';
        ctx.beginPath();
        ctx.ellipse(x, y, 28 + hash2(i, 3, 6) * 65, 3 + hash2(i, 4, 8) * 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Great Red Spot
      const grs = ctx.createRadialGradient(640, 314, 8, 640, 314, 54);
      grs.addColorStop(0, '#cf512b');
      grs.addColorStop(0.6, '#a8341c');
      grs.addColorStop(1, 'rgba(180,95,55,0)');
      ctx.fillStyle = grs;
      ctx.beginPath();
      ctx.ellipse(640, 314, 58, 32, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'saturn') {
      const bands = ['#eedfb8', '#cfb57a', '#f7ebd0', '#bfa05c', '#ebd59e', '#cbb070', '#f4e6c4', '#b89757'];
      bands.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, (i / bands.length) * 512, 1024, 512 / bands.length + 5);
      });
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,235,0.16)' : 'rgba(120,90,40,0.14)';
        ctx.fillRect(0, hash2(i, 1, 11) * 512, 1024, 3 + hash2(i, 2, 12) * 8);
      }
    } else if (id === 'venus') {
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#d8aa65');
      g.addColorStop(0.5, '#f4d498');
      g.addColorStop(1, '#c79347');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,220,0.22)' : 'rgba(160,108,42,0.18)';
        ctx.beginPath();
        ctx.ellipse(hash2(i, 1, 15) * 1024, hash2(i, 2, 16) * 512, 95, 10 + hash2(i, 3, 17) * 18, 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'mercury') {
      ctx.fillStyle = '#8b93a0';
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 480; i++) {
        const px = hash2(i, 1, 21) * 1024;
        const py = hash2(i, 2, 22) * 512;
        const r = 2 + hash2(i, 3, 23) * 16;
        const dark = i % 2 === 0;
        ctx.fillStyle = dark ? 'rgba(46,52,60,0.46)' : 'rgba(210,216,228,0.26)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        bCtx.fillStyle = dark ? 'rgba(30,30,30,0.5)' : 'rgba(235,235,235,0.4)';
        bCtx.beginPath();
        bCtx.arc(px * 0.5, py * 0.5, r * 0.5, 0, Math.PI * 2);
        bCtx.fill();
      }
    } else if (id === 'uranus') {
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#72d8e4');
      g.addColorStop(0.5, '#a8f4fc');
      g.addColorStop(1, '#58c2d2');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1024, 512);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#224dc4');
      g.addColorStop(0.45, '#3b7df8');
      g.addColorStop(1, '#18358d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = 'rgba(180,220,255,0.18)';
        ctx.fillRect(0, hash2(i, 1, 25) * 512, 1024, 2 + hash2(i, 2, 26) * 9);
      }
    }

    ctx.restore();
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAniso;

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.anisotropy = Math.min(4, maxAniso);

    return { map, bumpMap, nightTex };
  }

  function createSaturnRingTexture(THREE, maxAniso = 8) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1024, 0);
    g.addColorStop(0.0, 'rgba(180, 160, 120, 0)');
    g.addColorStop(0.10, 'rgba(195, 175, 130, 0.35)'); // C ring
    g.addColorStop(0.24, 'rgba(232, 212, 162, 0.85)');
    g.addColorStop(0.44, 'rgba(252, 238, 198, 0.98)'); // B ring bright
    g.addColorStop(0.55, 'rgba(18, 14, 10, 0.08)');    // Cassini Division
    g.addColorStop(0.61, 'rgba(234, 216, 168, 0.88)'); // A ring
    g.addColorStop(0.79, 'rgba(20, 16, 12, 0.14)');    // Encke Gap
    g.addColorStop(0.83, 'rgba(218, 198, 152, 0.72)');
    g.addColorStop(0.95, 'rgba(190, 170, 130, 0.25)'); // F ring whisper
    g.addColorStop(1.0, 'rgba(190, 170, 130, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 64);

    // Fine concentric micro-bands
    for (let x = 0; x < 1024; x += 4) {
      const a = 0.04 + hash2(x, 1, 7) * 0.12;
      ctx.fillStyle = x % 8 === 0 ? `rgba(255,248,228,${a})` : `rgba(40,30,18,${a * 0.7})`;
      ctx.fillRect(x, 0, 2, 64);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  }

  function createRadialGlowTexture(THREE, innerCol, midCol) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(256, 256, 12, 256, 256, 256);
    g.addColorStop(0, innerCol);
    g.addColorStop(0.32, midCol);
    g.addColorStop(0.68, 'rgba(255, 110, 20, 0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function stopSolarSystem() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    if (softSolarTimer) { clearTimeout(softSolarTimer); softSolarTimer = null; }
    rafId = null;
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (canvasRef && contextLostHandler) {
      canvasRef.removeEventListener('webglcontextlost', contextLostHandler);
      canvasRef.removeEventListener('webglcontextrestored', contextRestoredHandler);
    }
    contextLostHandler = null;
    contextRestoredHandler = null;
    canvasRef = null;
    if (controls) {
      controls.dispose();
      controls = null;
    }
    if (scene) {
      scene.traverse((obj) => {
        if (obj.geometry) try { obj.geometry.dispose(); } catch {}
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m.map) try { m.map.dispose(); } catch {}
            if (m.bumpMap) try { m.bumpMap.dispose(); } catch {}
            if (m.emissiveMap) try { m.emissiveMap.dispose(); } catch {}
            try { m.dispose(); } catch {}
          });
        }
      });
    }
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
    scene = null;
    camera = null;
    planetMeshes = {};
    orbitLines = {};
    labelEls = {};
    moonMesh = null;
    earthCloudMesh = null;
    extraMoons = [];
    sunUniforms = null;
    asteroidBeltMesh = null;
    galaxyGroup = null;
    universeGroup = null;
    solarGroup = null;
  }

  async function mountSolarSystem(container, api) {
    if (!container) return;
    stopSolarSystem();

    const planets = getPlanets();
    const todayIso = new Date().toISOString().slice(0, 10);

    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">EXPLORADOR CÓSMICO 3D · SISTEMA SOLAR, VIA LÁCTEA &amp; UNIVERSO</p>
          <h1>Simulador Astronômico Realista</h1>
          <p class="module-sub">Sol em shader convectivo animado, atmosferas Rayleigh, anéis de Cassini/Encke, cinturão 3D de asteroides e Auto-FPS adaptativo.</p>
        </div>
        <div class="module-actions">
          <button class="primary-btn" id="solarRealtimeBtn" type="button">⏱ Tempo Real: ATIVO</button>
          <button class="secondary-btn" id="solarCosmicModeBtn" type="button">Modo: Sistema Solar</button>
          <button class="secondary-btn" id="solarFocusBtn" type="button">Focar Alvo</button>
          <button class="secondary-btn" id="solarResetCamBtn" type="button">Visão Geral</button>
          <button class="secondary-btn" data-nav="central" type="button">Voltar</button>
        </div>
      </div>

      <div class="solar-layout">
        <section class="holo-panel solar-stage-panel">
          <div class="solar-controls-bar${isDockCollapsed ? ' solar-dock-collapsed' : ''}" id="solarControlsBar">
            <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:6px">
              <div class="solar-scale-tabs" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                <button class="seg-tab active" data-cosmic-mode="solar" type="button">☀️ Sistema Solar</button>
                <button class="seg-tab" data-cosmic-mode="galaxy" type="button">🌌 Via Láctea</button>
                <button class="seg-tab" data-cosmic-mode="universe" type="button">✨ Universo</button>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                <span class="solar-fps-badge" id="solarAutoFpsBadge">Auto-FPS · --</span>
                <button class="solar-dock-toggle" id="solarDockToggleBtn" type="button">${isDockCollapsed ? '▾ Controles' : '▴ Ocultar'}</button>
              </div>
            </div>
            <div class="solar-dock-extra" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
              <label class="inline-select">Modo Temporal
                <select id="solarSpeedSelect">
                  <option value="0" selected>Tempo Real (1x)</option>
                  <option value="1">1 dia/s</option>
                  <option value="10">10 dias/s</option>
                  <option value="60">60 dias/s</option>
                </select>
              </label>
              <label class="inline-select">Época
                <input id="solarDateInput" type="date" value="${todayIso}">
              </label>
            </div>
            <div class="solar-planet-pills solar-dock-extra" id="solarPlanetPills" style="margin-top:6px">
              ${planets.map((p) => `<button class="seg-tab ${p.id === selectedId ? 'active' : ''}" data-planet-pick="${p.id}" type="button">${esc(p.name)}</button>`).join('')}
            </div>
          </div>

          <div class="solar-canvas-wrap solar-3d-stage" id="solarStageWrap">
            <canvas id="solarCanvas" data-testid="solar-system-canvas" class="solar-canvas" aria-label="Explorador Cósmico 3D"></canvas>
            <div class="solar-labels-layer" id="solarLabelsLayer"></div>
            <div class="solar-overlay-hint tabular-nums" id="solarHudHint">Sistema Solar J2000 · Arraste para girar · Scroll para zoom</div>
          </div>
        </section>

        <aside class="holo-panel solar-inspector">
          <div id="solarInspectorBody"></div>
        </aside>
      </div>
    `;

    container.querySelector('[data-nav="central"]').onclick = () => api.navigate('central');
    const stageWrap = container.querySelector('#solarStageWrap');
    const canvas = container.querySelector('#solarCanvas');
    canvasRef = canvas;
    const labelsLayer = container.querySelector('#solarLabelsLayer');
    const realtimeBtn = container.querySelector('#solarRealtimeBtn');
    const cosmicBtn = container.querySelector('#solarCosmicModeBtn');
    const focusBtn = container.querySelector('#solarFocusBtn');
    const speedSel = container.querySelector('#solarSpeedSelect');
    const dateInput = container.querySelector('#solarDateInput');
    const hudHint = container.querySelector('#solarHudHint');
    const fpsBadge = container.querySelector('#solarAutoFpsBadge');
    const dockBar = container.querySelector('#solarControlsBar');
    const dockToggle = container.querySelector('#solarDockToggleBtn');

    if (dockToggle && dockBar) {
      dockToggle.onclick = () => {
        isDockCollapsed = !isDockCollapsed;
        dockBar.classList.toggle('solar-dock-collapsed', isDockCollapsed);
        dockToggle.textContent = isDockCollapsed ? '▾ Controles' : '▴ Ocultar';
      };
    }

    liveRealtime = true;
    warpDaysPerSec = 0;
    simMs = Date.now();
    followTarget = false;
    cosmicMode = 'solar';

    const desiredCamPos = new (function VecStub() { this.x = 0; this.y = 95; this.z = 168; })();
    const desiredTarget = { x: 0, y: 0, z: 0 };
    let cameraLerpActive = false;

    const updateCosmicButtons = () => {
      container.querySelectorAll('[data-cosmic-mode]').forEach((b) => {
        b.classList.toggle('active', b.dataset.cosmicMode === cosmicMode);
      });
      if (cosmicMode === 'solar') {
        cosmicBtn.textContent = 'Modo: Sistema Solar';
        if (solarGroup) solarGroup.visible = true;
        if (galaxyGroup) galaxyGroup.visible = false;
        if (universeGroup) universeGroup.visible = false;
        if (labelsLayer) labelsLayer.style.display = 'block';
      } else if (cosmicMode === 'galaxy') {
        cosmicBtn.textContent = 'Modo: Via Láctea';
        if (solarGroup) solarGroup.visible = false;
        if (galaxyGroup) galaxyGroup.visible = true;
        if (universeGroup) universeGroup.visible = false;
        if (labelsLayer) labelsLayer.style.display = 'none';
      } else {
        cosmicBtn.textContent = 'Modo: Universo';
        if (solarGroup) solarGroup.visible = false;
        if (galaxyGroup) galaxyGroup.visible = false;
        if (universeGroup) universeGroup.visible = true;
        if (labelsLayer) labelsLayer.style.display = 'none';
      }
    };

    container.querySelectorAll('[data-cosmic-mode]').forEach((b) => {
      b.onclick = () => {
        cosmicMode = b.dataset.cosmicMode;
        followTarget = false;
        updateCosmicButtons();
        if (cosmicMode === 'galaxy') {
          desiredTarget.x = 0; desiredTarget.y = 0; desiredTarget.z = 0;
          desiredCamPos.x = 0; desiredCamPos.y = 240; desiredCamPos.z = 480;
        } else if (cosmicMode === 'universe') {
          desiredTarget.x = 0; desiredTarget.y = 0; desiredTarget.z = 0;
          desiredCamPos.x = 0; desiredCamPos.y = 450; desiredCamPos.z = 950;
        } else {
          desiredTarget.x = 0; desiredTarget.y = 0; desiredTarget.z = 0;
          desiredCamPos.x = 0; desiredCamPos.y = 95; desiredCamPos.z = 168;
        }
        cameraLerpActive = true;
      };
    });

    const updatePills = () => {
      container.querySelectorAll('[data-planet-pick]').forEach((b) => {
        b.classList.toggle('active', b.dataset.planetPick === selectedId);
      });
    };

    const renderInspector = () => {
      const p = planets.find((x) => x.id === selectedId) || planets[3] || planets[0];
      if (!p) return;
      const posNow = root.NexusTelemetry?.computePlanetaryPosition?.(p.id, liveRealtime ? Date.now() : simMs);
      const body = container.querySelector('#solarInspectorBody');
      body.innerHTML = `
        <div class="panel-head-row">
          <div>
            <p class="eyebrow">${cosmicMode === 'galaxy' ? 'VIA LÁCTEA · BRAÇOS ESPIRAIS' : (cosmicMode === 'universe' ? 'UNIVERSO OBSERVÁVEL · FILAMENTOS' : 'TELEMETRIA J2000')}</p>
            <h2 style="margin:0;color:${esc(p.color)}">${esc(p.name)}</h2>
          </div>
          <span class="badge-chip">${esc(p.type)}</span>
        </div>
        <p class="panel-note">${esc(p.summary)}</p>
        <div class="check-list compact tabular-nums">
          <div class="check-row"><span>Distância Solar</span><strong>${posNow ? `${posNow.distanceAu} UA` : `${p.distanceAu} UA`}</strong></div>
          <div class="check-row"><span>Longitude Heliocêntrica</span><strong>${posNow ? `${posNow.longitudeDeg}°` : '0°'}</strong></div>
          <div class="check-row"><span>Período Orbital</span><strong>${p.orbitalDays ? `${p.orbitalDays} dias` : 'Estrela Central'}</strong></div>
          <div class="check-row"><span>Raio Equatorial</span><strong>${p.radiusKm.toLocaleString('pt-BR')} km</strong></div>
          <div class="check-row"><span>Excentricidade</span><strong>${p.eccentricity}</strong></div>
          <div class="check-row"><span>Satélites / Luas</span><strong>${p.moons}</strong></div>
        </div>
        <div class="panel-actions" style="margin-top:12px">
          <button class="primary-btn" id="solarFetchHorizonsBtn" type="button">Consultar NASA/JPL Horizons</button>
          <button class="secondary-btn" id="solarAskAiBtn" type="button">Perguntar ao NEXUS</button>
        </div>
        <div id="solarHorizonsBox" class="mini-pre" style="margin-top:12px;font-size:11px;max-height:190px;overflow:auto">Clique em "Consultar NASA/JPL Horizons" para conferir os vetores oficiais da NASA.</div>
      `;

      body.querySelector('#solarAskAiBtn').onclick = () => {
        api.sendPromptToChat(`Explique em detalhes astronômicos e físicos ${p.name} (${p.type}, distância ${posNow?.distanceAu || p.distanceAu} UA).`, 'researcher');
      };

      body.querySelector('#solarFetchHorizonsBtn').onclick = async () => {
        const out = body.querySelector('#solarHorizonsBox');
        out.textContent = 'Consultando API NASA/JPL Horizons via servidor…';
        try {
          const headers = api.getAuthHeaders ? api.getAuthHeaders() : {};
          const r = await fetch(`/api/astronomy?target=${encodeURIComponent(p.id)}`, { headers });
          const data = await r.json();
          if (!r.ok || !data.ok) throw new Error(data.error || `HTTP ${r.status}`);
          const eph = data.ephemeris || {};
          if (data.live && eph.hasEphemeris) {
            out.textContent = `Fonte: ${eph.source}\nAlvo: ${eph.targetBody}\nConsultado: ${new Date(eph.checkedAt).toLocaleString('pt-BR')}\n\n${eph.ephemerisExcerpt}`;
          } else {
            out.textContent = `Fonte: ${eph.source}\nNota: Efemérides ao vivo indisponíveis nesta rede; exibindo parâmetros J2000 locais.`;
          }
        } catch (err) {
          out.textContent = `Erro ao consultar NASA/JPL Horizons: ${err.message}`;
        }
      };
    };

    renderInspector();

    try {
      const [THREE, controlsMod] = await Promise.all([
        import('/vendor/three/three.module.js'),
        import('/vendor/three-jsm/controls/OrbitControls.js'),
      ]);
      const { OrbitControls } = controlsMod;

      const width = Math.max(320, stageWrap.clientWidth || 760);
      const height = Math.max(460, stageWrap.clientHeight || 560);

      const resolvedGfx = root.NexusGraphicsCore?.resolveEffectiveGraphics(graphicsCfg, {
        viewportWidth: window.innerWidth,
        devicePixelRatio: window.devicePixelRatio || 1,
      }) || graphicsCfg;

      renderer = new THREE.WebGLRenderer({ canvas, antialias: resolvedGfx.antialias !== false, alpha: false, powerPreference: 'high-performance' });
      const isSoftSolar = Boolean(navigator.webdriver) || /SwiftShader|llvmpipe|softpipe|Software/i.test(String((() => {
        try {
          const gl = renderer.getContext();
          const ex = gl?.getExtension?.('WEBGL_debug_renderer_info');
          return ex ? gl.getParameter(ex.UNMASKED_RENDERER_WEBGL) : '';
        } catch { return ''; }
      })()));

      const maxDprCap = isSoftSolar ? 0.85 : Math.min(2.0, window.devicePixelRatio || 1, resolvedGfx.effectiveDpr || 1.85);
      dynamicDpr = isSoftSolar ? 0.85 : Math.max(1.0, Math.min(maxDprCap, 1.5));
      renderer.setPixelRatio(dynamicDpr);
      renderer.setSize(width, height, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.24;

      const maxAniso = Math.min(16, renderer.capabilities?.getMaxAnisotropy?.() || 8);
      const maxGpuTex = renderer.capabilities?.maxTextureSize || 4096;
      const desiredSolarTex = isSoftSolar
        ? 512
        : Math.min(2048, maxGpuTex, Math.max(1024, Number(resolvedGfx.effectiveTexture || 2048)));
      const pScale = isSoftSolar ? 0.35 : Math.max(0.55, Math.min(1.4, Number(resolvedGfx.effectiveParticleScale || 1.0)));
      const isUltraSolar = !isSoftSolar && desiredSolarTex >= 1024;

      contextLostHandler = (ev) => {
        ev.preventDefault();
        running = false;
        if (hudHint) hudHint.textContent = 'Contexto WebGL pausado — tentando recuperar…';
      };
      contextRestoredHandler = () => {
        if (!running && renderer) {
          running = true;
          lastRenderTs = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      };
      canvas.addEventListener('webglcontextlost', contextLostHandler);
      canvas.addEventListener('webglcontextrestored', contextRestoredHandler);

      scene = new THREE.Scene();
      scene.background = new THREE.Color('#01040b');

      camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 3800);
      camera.position.set(0, 95, 168);

      controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.055;
      controls.minDistance = 11;
      controls.maxDistance = 1900;
      controls.target.set(0, 0, 0);
      controls.addEventListener('start', () => {
        cameraLerpActive = false;
      });

      // Physically-motivated illumination
      scene.add(new THREE.HemisphereLight('#5c86c4', '#081224', 0.38));
      const sunLight = new THREE.PointLight('#fff3d9', 5.2, 0, 0.14);
      sunLight.position.set(0, 0, 0);
      scene.add(sunLight);

      // --- 1. SOLAR SYSTEM GROUP ---
      solarGroup = new THREE.Group();
      scene.add(solarGroup);

      // Deep Starfield + subtle Milky Way dust band
      const starCount = Math.round(2400 * pScale);
      const starPos = new Float32Array(starCount * 3);
      const starCol = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const isBand = i < starCount * 0.34;
        const rad = 850 + Math.random() * 1900;
        const theta = Math.random() * Math.PI * 2;
        const phi = isBand
          ? Math.PI * 0.5 + (Math.random() - 0.5) * 0.24
          : Math.acos(2 * Math.random() - 1);
        const sx = rad * Math.sin(phi) * Math.cos(theta);
        const sy = rad * Math.cos(phi);
        const sz = rad * Math.sin(phi) * Math.sin(theta);
        // Tilt Milky Way band slightly
        starPos[i * 3] = sx;
        starPos[i * 3 + 1] = sy * 0.86 - sz * 0.5;
        starPos[i * 3 + 2] = sy * 0.5 + sz * 0.86;
        const temp = Math.random();
        if (temp < 0.2) {
          starCol[i * 3] = 1.0; starCol[i * 3 + 1] = 0.85; starCol[i * 3 + 2] = 0.68;
        } else if (temp > 0.78) {
          starCol[i * 3] = 0.72; starCol[i * 3 + 1] = 0.86; starCol[i * 3 + 2] = 1.0;
        } else {
          starCol[i * 3] = 0.92; starCol[i * 3 + 1] = 0.95; starCol[i * 3 + 2] = 1.0;
        }
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
      solarGroup.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 1.55, vertexColors: true, transparent: true, opacity: 0.94 })));

      // Instanced 3D Rocky Asteroid Belt (between Mars and Jupiter)
      const rockCount = isSoftSolar ? 180 : (isUltraSolar ? 520 : 320);
      const rockGeo = new THREE.DodecahedronGeometry(0.32, 0);
      const rockMat = new THREE.MeshStandardMaterial({ color: '#c4bfb6', roughness: 0.92, metalness: 0.12 });
      asteroidBeltMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
      const dummy = new THREE.Object3D();
      const rockColor = new THREE.Color();
      for (let i = 0; i < rockCount; i++) {
        const ang = (i / rockCount) * Math.PI * 2 + hash2(i, 1, 31) * 0.25;
        const rAu = 2.18 + hash2(i, 2, 32) * 1.18;
        const mapped = mapAuToScene({
          xAu: Math.cos(ang) * rAu,
          yAu: (hash2(i, 3, 33) - 0.5) * 0.18,
          zAu: Math.sin(ang) * rAu,
        }, scaleMode);
        dummy.position.set(mapped.x, mapped.y, mapped.z);
        dummy.rotation.set(hash2(i, 4, 34) * Math.PI, hash2(i, 5, 35) * Math.PI, 0);
        const s = 0.45 + hash2(i, 6, 36) * 1.15;
        dummy.scale.set(s * (0.8 + hash2(i, 7, 37) * 0.5), s * 0.72, s);
        dummy.updateMatrix();
        asteroidBeltMesh.setMatrixAt(i, dummy.matrix);
        const shade = 0.48 + hash2(i, 8, 38) * 0.42;
        rockColor.setRGB(shade, shade * 0.96, shade * 0.9);
        asteroidBeltMesh.setColorAt(i, rockColor);
      }
      asteroidBeltMesh.instanceMatrix.needsUpdate = true;
      if (asteroidBeltMesh.instanceColor) asteroidBeltMesh.instanceColor.needsUpdate = true;
      solarGroup.add(asteroidBeltMesh);

      const radScaleMap = {
        sun: 10.6, mercury: 1.65, venus: 2.55, earth: 2.9, mars: 2.05, jupiter: 6.0, saturn: 5.15, uranus: 3.65, neptune: 3.55,
      };

      const buildOrbitGeometry = (planetId) => {
        const pts = [];
        const pDef = planets.find((x) => x.id === planetId);
        const periodDays = pDef?.orbitalDays || 365.25;
        const steps = isUltraSolar ? 220 : 120;
        for (let s = 0; s <= steps; s++) {
          const t = Date.now() + (s / steps) * periodDays * 86400000;
          const posAu = root.NexusTelemetry.computePlanetaryPosition(planetId, t);
          const v = mapAuToScene(posAu, scaleMode);
          pts.push(new THREE.Vector3(v.x, v.y, v.z));
        }
        return new THREE.BufferGeometry().setFromPoints(pts);
      };

      const planetSegW = isUltraSolar ? 64 : 36;
      const planetSegH = isUltraSolar ? 48 : 24;
      extraMoons = [];
      earthCloudMesh = null;
      moonMesh = null;

      labelsLayer.replaceChildren();
      planets.forEach((p) => {
        const rScene = radScaleMap[p.id] || 2.8;
        let mesh;

        if (p.id === 'sun') {
          const sunMat = createSunShaderMaterial(THREE);
          mesh = new THREE.Mesh(new THREE.SphereGeometry(rScene, planetSegW, planetSegH), sunMat);
          const innerCorona = new THREE.Sprite(new THREE.SpriteMaterial({
            map: createRadialGlowTexture(THREE, 'rgba(255,244,195,0.95)', 'rgba(255,140,28,0.52)'),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }));
          innerCorona.scale.set(rScene * 3.6, rScene * 3.6, 1);
          mesh.add(innerCorona);

          const outerCorona = new THREE.Sprite(new THREE.SpriteMaterial({
            map: createRadialGlowTexture(THREE, 'rgba(255,190,100,0.42)', 'rgba(255,82,12,0.22)'),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }));
          outerCorona.scale.set(rScene * 6.4, rScene * 6.4, 1);
          mesh.add(outerCorona);
        } else {
          const maps = createPlanetMaps(THREE, p.id, desiredSolarTex, maxAniso);
          const mat = new THREE.MeshStandardMaterial({
            map: maps.map,
            bumpMap: maps.bumpMap,
            bumpScale: p.id === 'mercury' || p.id === 'mars' ? 0.14 : (p.id === 'earth' ? 0.08 : 0.02),
            roughness: p.id === 'earth' ? 0.48 : (p.id === 'jupiter' || p.id === 'saturn' ? 0.72 : 0.84),
            metalness: p.id === 'mercury' ? 0.12 : 0.04,
          });
          if (maps.nightTex) {
            mat.emissiveMap = maps.nightTex;
            mat.emissive = new THREE.Color('#ffcf87');
            mat.emissiveIntensity = 0.55;
          }
          mesh = new THREE.Mesh(new THREE.SphereGeometry(rScene, planetSegW, planetSegH), mat);

          // Rayleigh Fresnel Atmosphere Shells
          const atmoSpec = {
            venus: ['#f5c97a', 2.8, 0.58],
            earth: ['#38bdf8', 3.0, 0.82],
            mars: ['#e88358', 3.6, 0.36],
            jupiter: ['#e8cfa8', 3.2, 0.32],
            saturn: ['#f0dcae', 3.3, 0.28],
            uranus: ['#7de6f2', 2.8, 0.52],
            neptune: ['#4f8eff', 2.7, 0.62],
          }[p.id];
          if (atmoSpec) {
            const atmoMesh = new THREE.Mesh(
              new THREE.SphereGeometry(rScene * 1.095, 36, 28),
              createAtmosphereMaterial(THREE, atmoSpec[0], atmoSpec[1], atmoSpec[2])
            );
            mesh.add(atmoMesh);
          }

          if (p.id === 'earth') {
            const nasaLoader = new THREE.TextureLoader();
            nasaLoader.load('/assets/space/earth-day.jpg', (ntex) => {
              ntex.colorSpace = THREE.SRGBColorSpace;
              ntex.anisotropy = maxAniso;
              mat.map = ntex;
              mat.needsUpdate = true;
            }, undefined, () => {});
            earthCloudMesh = new THREE.Mesh(
              new THREE.SphereGeometry(rScene * 1.022, planetSegW, planetSegH),
              new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })
            );
            nasaLoader.load('/assets/space/earth-clouds.png', (ctex) => {
              ctex.colorSpace = THREE.SRGBColorSpace;
              earthCloudMesh.material.map = ctex;
              earthCloudMesh.material.opacity = 0.68;
              earthCloudMesh.material.needsUpdate = true;
            }, undefined, () => {});
            mesh.add(earthCloudMesh);

            // Real inclined Lunar orbit
            const moonR = rScene * 0.2727;
            const lunarRing = new THREE.Mesh(
              new THREE.TorusGeometry(rScene * 2.25, 0.032, 6, 72),
              new THREE.MeshBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.28 })
            );
            lunarRing.rotation.x = Math.PI / 2 - (5.145 * Math.PI) / 180;
            mesh.add(lunarRing);

            const moonMat = new THREE.MeshStandardMaterial({ color: '#d8dbe2', roughness: 0.94, metalness: 0.02 });
            nasaLoader.load('/assets/space/moon-color.jpg', (mtex) => {
              mtex.colorSpace = THREE.SRGBColorSpace;
              mtex.anisotropy = maxAniso;
              moonMat.map = mtex;
              moonMat.bumpMap = mtex;
              moonMat.bumpScale = 0.05;
              moonMat.needsUpdate = true;
            }, undefined, () => {});
            moonMesh = new THREE.Mesh(new THREE.SphereGeometry(moonR, 28, 22), moonMat);
            moonMesh.position.set(rScene * 2.25, 0, 0);
            mesh.add(moonMesh);
          }

          // Galilean Moons for Jupiter
          if (p.id === 'jupiter') {
            [
              { dist: 1.55, size: 0.095, speed: 0.85, color: '#e8c96b' }, // Io
              { dist: 1.92, size: 0.088, speed: 0.56, color: '#d9e3ee' }, // Europa
              { dist: 2.38, size: 0.125, speed: 0.34, color: '#b4a99d' }, // Ganymede
              { dist: 2.86, size: 0.112, speed: 0.22, color: '#8f8b85' }, // Callisto
            ].forEach((mDef, idx) => {
              const mMesh = new THREE.Mesh(
                new THREE.SphereGeometry(rScene * mDef.size, 16, 12),
                new THREE.MeshStandardMaterial({ color: mDef.color, roughness: 0.88 })
              );
              mesh.add(mMesh);
              extraMoons.push({ mesh: mMesh, dist: rScene * mDef.dist, speed: mDef.speed, phase: idx * 1.65 });
            });
          }

          if (p.id === 'saturn') {
            const ringGeo = new THREE.RingGeometry(rScene * 1.35, rScene * 2.65, isUltraSolar ? 160 : 88);
            const posAttr = ringGeo.attributes.position;
            const uvAttr = ringGeo.attributes.uv;
            for (let i = 0; i < posAttr.count; i++) {
              const vx = posAttr.getX(i);
              const vy = posAttr.getY(i);
              const dist = Math.hypot(vx, vy);
              const u = (dist - rScene * 1.35) / (rScene * 1.3);
              uvAttr.setXY(i, u, 0.5);
            }
            const ring = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({
              map: createSaturnRingTexture(THREE, maxAniso),
              side: THREE.DoubleSide,
              transparent: true,
              roughness: 0.62,
              depthWrite: false,
            }));
            ring.rotation.x = Math.PI / 2 - 0.42;
            mesh.add(ring);

            // Titan
            const titan = new THREE.Mesh(
              new THREE.SphereGeometry(rScene * 0.13, 18, 14),
              new THREE.MeshStandardMaterial({ color: '#dfb267', roughness: 0.78 })
            );
            mesh.add(titan);
            extraMoons.push({ mesh: titan, dist: rScene * 3.1, speed: 0.28, phase: 0.9 });
          }

          if (p.id === 'uranus') {
            mesh.rotation.z = 97.8 * (Math.PI / 180);
            const uRing = new THREE.Mesh(
              new THREE.RingGeometry(rScene * 1.48, rScene * 1.88, 72),
              new THREE.MeshBasicMaterial({ color: '#9ee7f5', side: THREE.DoubleSide, transparent: true, opacity: 0.26, depthWrite: false })
            );
            uRing.rotation.x = Math.PI / 2;
            mesh.add(uRing);
          }

          const orbitGeo = buildOrbitGeometry(p.id);
          const orbitLine = new THREE.Line(orbitGeo, new THREE.LineBasicMaterial({
            color: p.id === selectedId ? '#38bdf8' : '#23597d',
            transparent: true,
            opacity: p.id === selectedId ? 0.9 : 0.34,
          }));
          solarGroup.add(orbitLine);
          orbitLines[p.id] = orbitLine;
        }

        mesh.userData = { planetId: p.id };
        solarGroup.add(mesh);
        planetMeshes[p.id] = mesh;

        const lbl = document.createElement('button');
        lbl.type = 'button';
        lbl.className = `solar-3d-label${p.id === selectedId ? ' active' : ''}`;
        lbl.textContent = p.name;
        lbl.onclick = () => {
          selectedId = p.id;
          followTarget = true;
          cameraLerpActive = false;
          updatePills();
          renderInspector();
          Object.entries(orbitLines).forEach(([id, line]) => {
            line.material.color.set(id === selectedId ? '#38bdf8' : '#23597d');
            line.material.opacity = id === selectedId ? 0.9 : 0.32;
          });
        };
        labelsLayer.appendChild(lbl);
        labelEls[p.id] = lbl;
      });

      // --- 2. MILKY WAY GALAXY 3D GROUP ---
      galaxyGroup = new THREE.Group();
      galaxyGroup.visible = false;
      scene.add(galaxyGroup);

      const galaxyParticlesCount = Math.round(16000 * pScale);
      const galPos = new Float32Array(galaxyParticlesCount * 3);
      const galCol = new Float32Array(galaxyParticlesCount * 3);
      for (let i = 0; i < galaxyParticlesCount; i++) {
        const arm = i % 4;
        const radius = Math.pow(Math.random(), 1.55) * 460;
        const angle = arm * ((Math.PI * 2) / 4) + radius * 0.0085 + (Math.random() - 0.5) * 0.36;
        const spreadY = (Math.random() - 0.5) * (16 + (460 - radius) * 0.078);
        galPos[i * 3] = Math.cos(angle) * radius;
        galPos[i * 3 + 1] = spreadY;
        galPos[i * 3 + 2] = Math.sin(angle) * radius;
        if (radius < 54) {
          galCol[i * 3] = 1.0; galCol[i * 3 + 1] = 0.92; galCol[i * 3 + 2] = 0.72;
        } else if (i % 7 === 0) {
          galCol[i * 3] = 0.95; galCol[i * 3 + 1] = 0.38; galCol[i * 3 + 2] = 0.85;
        } else {
          galCol[i * 3] = 0.44 + Math.random() * 0.28;
          galCol[i * 3 + 1] = 0.74 + Math.random() * 0.25;
          galCol[i * 3 + 2] = 1.0;
        }
      }
      const galGeo = new THREE.BufferGeometry();
      galGeo.setAttribute('position', new THREE.BufferAttribute(galPos, 3));
      galGeo.setAttribute('color', new THREE.BufferAttribute(galCol, 3));
      galaxyGroup.add(new THREE.Points(galGeo, new THREE.PointsMaterial({ size: 1.75, vertexColors: true, transparent: true, opacity: 0.95 })));
      const coreSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: createRadialGlowTexture(THREE, 'rgba(255,250,230,1)', 'rgba(255,170,50,0.48)'),
        transparent: true,
        blending: THREE.AdditiveBlending,
      }));
      coreSprite.scale.set(120, 120, 1);
      galaxyGroup.add(coreSprite);

      // --- 3. OBSERVABLE UNIVERSE GROUP ---
      universeGroup = new THREE.Group();
      universeGroup.visible = false;
      scene.add(universeGroup);
      const clusterCount = Math.round(1400 * Math.max(0.5, pScale));
      const uniPos = new Float32Array(clusterCount * 3);
      const uniCol = new Float32Array(clusterCount * 3);
      for (let i = 0; i < clusterCount; i++) {
        const uRad = 150 + Math.random() * 1250;
        const uTh = Math.random() * Math.PI * 2;
        const uPh = Math.acos(2 * Math.random() - 1);
        uniPos[i * 3] = uRad * Math.sin(uPh) * Math.cos(uTh);
        uniPos[i * 3 + 1] = uRad * Math.cos(uPh);
        uniPos[i * 3 + 2] = uRad * Math.sin(uPh) * Math.sin(uTh);
        uniCol[i * 3] = 0.35 + Math.random() * 0.65;
        uniCol[i * 3 + 1] = 0.55 + Math.random() * 0.45;
        uniCol[i * 3 + 2] = 1.0;
      }
      const uniGeo = new THREE.BufferGeometry();
      uniGeo.setAttribute('position', new THREE.BufferAttribute(uniPos, 3));
      uniGeo.setAttribute('color', new THREE.BufferAttribute(uniCol, 3));
      universeGroup.add(new THREE.Points(uniGeo, new THREE.PointsMaterial({ size: 2.2, vertexColors: true, transparent: true, opacity: 0.85 })));

      // Raycasting for Solar planets
      const raycaster = new THREE.Raycaster();
      const ptr = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };
      canvas.onpointerdown = (e) => { downPos = { x: e.clientX, y: e.clientY }; };
      canvas.onpointerup = (e) => {
        if (cosmicMode !== 'solar') return;
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
        const rect = canvas.getBoundingClientRect();
        ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ptr, camera);
        const hits = raycaster.intersectObjects(Object.values(planetMeshes), false);
        if (hits.length > 0 && hits[0].object?.userData?.planetId) {
          selectedId = hits[0].object.userData.planetId;
          followTarget = true;
          cameraLerpActive = false;
          updatePills();
          renderInspector();
        }
      };

      realtimeBtn.onclick = () => {
        liveRealtime = !liveRealtime;
        if (liveRealtime) {
          warpDaysPerSec = 0;
          speedSel.value = '0';
          simMs = Date.now();
          dateInput.value = new Date(simMs).toISOString().slice(0, 10);
          realtimeBtn.textContent = '⏱ Tempo Real: ATIVO';
        } else {
          warpDaysPerSec = Number(speedSel.value || 1) || 10;
          realtimeBtn.textContent = '⏩ Simulação Ativa';
        }
      };

      speedSel.onchange = () => {
        const val = Number(speedSel.value || 0);
        if (val === 0) {
          liveRealtime = true;
          warpDaysPerSec = 0;
          simMs = Date.now();
          realtimeBtn.textContent = '⏱ Tempo Real: ATIVO';
        } else {
          liveRealtime = false;
          warpDaysPerSec = val;
          realtimeBtn.textContent = '⏩ Simulação Ativa';
        }
      };

      dateInput.onchange = () => {
        const ts = Date.parse(`${dateInput.value}T12:00:00Z`);
        if (Number.isFinite(ts)) {
          liveRealtime = false;
          simMs = ts;
          if (warpDaysPerSec === 0) warpDaysPerSec = 1;
          realtimeBtn.textContent = '⏩ Época Manual';
          renderInspector();
        }
      };

      focusBtn.onclick = () => {
        if (cosmicMode !== 'solar') return;
        followTarget = true;
        const m = planetMeshes[selectedId];
        if (m) {
          const r = radScaleMap[selectedId] || 2.8;
          desiredTarget.x = m.position.x;
          desiredTarget.y = m.position.y;
          desiredTarget.z = m.position.z;
          desiredCamPos.x = m.position.x + r * 4.4;
          desiredCamPos.y = m.position.y + r * 2.5;
          desiredCamPos.z = m.position.z + r * 5.6;
          cameraLerpActive = true;
        }
      };

      container.querySelector('#solarResetCamBtn').onclick = () => {
        followTarget = false;
        desiredTarget.x = 0; desiredTarget.y = 0; desiredTarget.z = 0;
        if (cosmicMode === 'galaxy') {
          desiredCamPos.x = 0; desiredCamPos.y = 240; desiredCamPos.z = 480;
        } else if (cosmicMode === 'universe') {
          desiredCamPos.x = 0; desiredCamPos.y = 450; desiredCamPos.z = 950;
        } else {
          desiredCamPos.x = 0; desiredCamPos.y = 95; desiredCamPos.z = 168;
        }
        cameraLerpActive = true;
      };

      container.querySelectorAll('[data-planet-pick]').forEach((b) => {
        b.onclick = () => {
          selectedId = b.dataset.planetPick;
          followTarget = true;
          cameraLerpActive = false;
          updatePills();
          renderInspector();
          Object.entries(orbitLines).forEach(([id, line]) => {
            line.material.color.set(id === selectedId ? '#38bdf8' : '#23597d');
            line.material.opacity = id === selectedId ? 0.9 : 0.32;
          });
        };
      });

      const handleResize = () => {
        if (!renderer || !camera) return;
        const w = Math.max(320, stageWrap.clientWidth || 760);
        const h = Math.max(460, stageWrap.clientHeight || 560);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(stageWrap);
      }

      running = true;
      lastRenderTs = performance.now();
      let lastHudUpdate = 0;
      let fpsFrames = 0;
      let fpsWindowStart = lastRenderTs;
      const projVec = new THREE.Vector3();

      function tick(now) {
        if (!running || !renderer) return;
        if (document.hidden) {
          rafId = setTimeout(() => {
            if (running) rafId = requestAnimationFrame(tick);
          }, 260);
          return;
        }

        const dt = Math.min(0.08, Math.max(0.001, (now - lastRenderTs) / 1000));
        lastRenderTs = now;
        fpsFrames += 1;

        // Adaptive Auto-FPS Governor (adjusts pixelRatio smoothly every ~1.2s)
        if (!isSoftSolar && now - fpsWindowStart >= 1200) {
          const fps = (fpsFrames * 1000) / Math.max(1, now - fpsWindowStart);
          fpsFrames = 0;
          fpsWindowStart = now;
          if (fps < 36 && dynamicDpr > 0.85) {
            dynamicDpr = Math.max(0.85, Number((dynamicDpr - 0.15).toFixed(2)));
            renderer.setPixelRatio(dynamicDpr);
          } else if (fps > 54 && dynamicDpr < maxDprCap) {
            dynamicDpr = Math.min(maxDprCap, Number((dynamicDpr + 0.1).toFixed(2)));
            renderer.setPixelRatio(dynamicDpr);
          }
          if (fpsBadge) {
            fpsBadge.textContent = `Auto-FPS ${Math.round(fps)} · ${dynamicDpr.toFixed(2)}×`;
          }
        }

        if (sunUniforms) {
          sunUniforms.uTime.value = now * 0.001;
        }

        if (liveRealtime) {
          simMs = Date.now();
        } else {
          simMs += dt * warpDaysPerSec * 86400000;
        }

        if (cameraLerpActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 4.8, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 4.8, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 4.8, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 5.2, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 5.2, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 5.2, dt);
          if (Math.hypot(camera.position.x - desiredCamPos.x, camera.position.y - desiredCamPos.y, camera.position.z - desiredCamPos.z) < 0.25) {
            cameraLerpActive = false;
          }
        }

        if (cosmicMode === 'solar') {
          if (followTarget && !cameraLerpActive && planetMeshes[selectedId]) {
            const tp = planetMeshes[selectedId].position;
            controls.target.x = THREE.MathUtils.damp(controls.target.x, tp.x, 4.6, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, tp.y, 4.6, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, tp.z, 4.6, dt);
          }
          controls.update();
          camera.updateMatrixWorld();

          if (asteroidBeltMesh) {
            asteroidBeltMesh.rotation.y += dt * 0.012;
          }

          const positions = root.NexusTelemetry.computeAllPlanetaryPositions(simMs);
          const w = stageWrap.clientWidth || 760;
          const h = stageWrap.clientHeight || 560;

          for (const p of planets) {
            const mesh = planetMeshes[p.id];
            if (!mesh) continue;
            const posAu = positions[p.id];
            const mapped = mapAuToScene(posAu, scaleMode);
            mesh.position.set(mapped.x, mapped.y, mapped.z);
            mesh.rotation.y += dt * (p.id === 'sun' ? 0.08 : 0.26);

            if (p.id === 'earth') {
              if (earthCloudMesh) earthCloudMesh.rotation.y += dt * 0.085;
              if (moonMesh) {
                const moonAng = (simMs / (27.32 * 86400000)) * Math.PI * 2;
                const mr = (radScaleMap.earth || 2.9) * 2.25;
                const mIncl = (5.145 * Math.PI) / 180;
                const zFlat = Math.sin(moonAng) * mr;
                moonMesh.position.set(Math.cos(moonAng) * mr, zFlat * Math.sin(mIncl), zFlat * Math.cos(mIncl));
                moonMesh.rotation.y += dt * 0.22;
              }
            }

            const lbl = labelEls[p.id];
            if (lbl) {
              projVec.copy(mesh.position);
              projVec.y += (radScaleMap[p.id] || 2.8) + 1.8;
              projVec.project(camera);
              const visible = projVec.z < 1 && projVec.x > -1.04 && projVec.x < 1.04 && projVec.y > -1.04 && projVec.y < 1.04;
              lbl.style.display = visible ? 'block' : 'none';
              if (visible) {
                const sx = (projVec.x * 0.5 + 0.5) * w;
                const sy = (-projVec.y * 0.5 + 0.5) * h;
                lbl.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
                lbl.classList.toggle('active', p.id === selectedId);
              }
            }
          }

          for (const em of extraMoons) {
            const ang = now * 0.00055 * em.speed + em.phase;
            em.mesh.position.set(Math.cos(ang) * em.dist, Math.sin(ang * 1.1) * 0.22, Math.sin(ang) * em.dist);
          }
        } else {
          controls.update();
          if (galaxyGroup && galaxyGroup.visible) {
            galaxyGroup.rotation.y += dt * 0.032;
          }
        }

        renderer.render(scene, camera);

        if (now - lastHudUpdate > 380) {
          lastHudUpdate = now;
          const dStr = new Date(simMs).toLocaleString('pt-BR');
          hudHint.textContent = cosmicMode === 'galaxy'
            ? 'VIA LÁCTEA 3D · Braços Espirais e Núcleo Galáctico'
            : (cosmicMode === 'universe' ? 'UNIVERSO OBSERVÁVEL · Teia Cósmica e Aglomerados' : `SISTEMA SOLAR J2000 · ${dStr}`);
        }

        // Software WebGL pacing so browser remains responsive in headless/CPU renderers
        if (isSoftSolar) {
          softSolarTimer = setTimeout(() => { rafId = requestAnimationFrame(tick); }, 160);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      }

      rafId = requestAnimationFrame(tick);
    } catch (err) {
      labelsLayer.innerHTML = `<div class="warn-box" style="margin:14px">WebGL Three.js indisponível (${esc(err.message)}).</div>`;
    }
  }

  function setGraphicsConfig(cfg = {}) {
    graphicsCfg = { ...graphicsCfg, ...(cfg || {}) };
    if (renderer) {
      const resolvedGfx = root.NexusGraphicsCore?.resolveEffectiveGraphics(graphicsCfg, {
        viewportWidth: window.innerWidth,
        devicePixelRatio: window.devicePixelRatio || 1,
      }) || graphicsCfg;
      dynamicDpr = Math.min(2.0, window.devicePixelRatio || 1, resolvedGfx.effectiveDpr || 1.75);
      renderer.setPixelRatio(dynamicDpr);
    }
  }

  root.NexusSolarSystem = {
    mount: mountSolarSystem,
    stop: stopSolarSystem,
    setGraphicsConfig,
  };
}(typeof self !== 'undefined' ? self : this));
