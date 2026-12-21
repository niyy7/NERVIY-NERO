(function (root) {
  let rafId = null;
  let softSolarTimer = null;
  let running = false;
  let liveRealtime = true;
  let simMs = Date.now();
  let lastFrameTs = 0;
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
  let galaxyGroup = null;
  let universeGroup = null;
  let solarGroup = null;
  let graphicsCfg = { maxFps: 120, effectiveDpr: 1.75, effectiveParticleScale: 0.9 };
  let lastRenderTs = 0;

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

  function createPlanetTexture(THREE, id, targetWidth = 1024) {
    const texW = Math.max(512, Math.min(4096, Number(targetWidth || 1024)));
    const texH = Math.round(texW * 0.5);
    const sc = texW / 1024;
    const c = document.createElement('canvas');
    c.width = texW;
    c.height = texH;
    const ctx = c.getContext('2d');
    ctx.save();
    if (sc !== 1) ctx.scale(sc, sc);

    if (id === 'sun') {
      const g = ctx.createLinearGradient(0, 0, 1024, 512);
      g.addColorStop(0, '#ffb833');
      g.addColorStop(0.3, '#ff6600');
      g.addColorStop(0.7, '#ffcc44');
      g.addColorStop(1, '#ff3300');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,200,0.35)' : 'rgba(150,30,0,0.32)';
        ctx.beginPath();
        ctx.arc(Math.random() * 1024, Math.random() * 512, 6 + Math.random() * 28, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'earth') {
      const sea = ctx.createLinearGradient(0, 0, 0, 512);
      sea.addColorStop(0, '#0a2a5c');
      sea.addColorStop(0.5, '#0c428a');
      sea.addColorStop(1, '#08224a');
      ctx.fillStyle = sea;
      ctx.fillRect(0, 0, 1024, 512);
      // Continents with procedural detail
      const patches = [
        [240, 150, 85, 60], [280, 310, 55, 88], [520, 135, 104, 52],
        [550, 260, 75, 92], [700, 140, 140, 68], [820, 335, 64, 44],
      ];
      for (const [x, y, rx, ry] of patches) {
        ctx.fillStyle = '#22703f';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#558f38';
        ctx.beginPath();
        ctx.ellipse(x + 12, y - 8, rx * 0.58, ry * 0.58, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Polar ice caps
      ctx.fillStyle = 'rgba(240, 248, 255, 0.95)';
      ctx.fillRect(0, 0, 1024, 32);
      ctx.fillRect(0, 480, 1024, 32);
      // Cloud wisps
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        ctx.beginPath();
        ctx.ellipse(Math.random() * 1024, 40 + Math.random() * 432, 25 + Math.random() * 75, 6 + Math.random() * 14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'mars') {
      ctx.fillStyle = '#c2512d';
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 300; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(75,22,10,0.4)' : 'rgba(235,140,95,0.3);';
        ctx.beginPath();
        ctx.ellipse(Math.random() * 1024, Math.random() * 512, 12 + Math.random() * 45, 8 + Math.random() * 22, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(250, 252, 255, 0.88)';
      ctx.fillRect(0, 0, 1024, 24);
      ctx.fillRect(0, 488, 1024, 24);
    } else if (id === 'jupiter') {
      const bands = ['#e1c4a0', '#c28b5a', '#f3e2cb', '#a45f37', '#e8ceab', '#8c4b2b', '#f7ead7', '#b37042'];
      bands.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, (i / bands.length) * 512, 1024, 512 / bands.length + 4);
      });
      ctx.fillStyle = '#b33922';
      ctx.beginPath();
      ctx.ellipse(640, 310, 52, 30, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'saturn') {
      const bands = ['#f0e1bc', '#d6be83', '#f7ebd0', '#c7a763', '#ebd7a1', '#d1b474'];
      bands.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, (i / bands.length) * 512, 1024, 512 / bands.length + 4);
      });
    } else if (id === 'venus') {
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#e3b876');
      g.addColorStop(0.5, '#f5d69c');
      g.addColorStop(1, '#d19e52');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = 'rgba(255,250,225,0.25)';
        ctx.fillRect(0, Math.random() * 512, 1024, 10 + Math.random() * 25);
      }
    } else if (id === 'mercury') {
      ctx.fillStyle = '#8f97a3';
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 350; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(50,56,64,0.48)' : 'rgba(205,212,224,0.28)';
        ctx.beginPath();
        ctx.arc(Math.random() * 1024, Math.random() * 512, 3 + Math.random() * 16, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'uranus') {
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#7ce2ec');
      g.addColorStop(0.5, '#a4f3fb');
      g.addColorStop(1, '#5ec7d6');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1024, 512);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#2855cf');
      g.addColorStop(0.5, '#4585ff');
      g.addColorStop(1, '#1e3f9e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1024, 512);
    }

    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  function createSaturnRingTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1024, 0);
    g.addColorStop(0, 'rgba(215, 190, 135, 0)');
    g.addColorStop(0.15, 'rgba(230, 210, 160, 0.7)');
    g.addColorStop(0.40, 'rgba(250, 235, 190, 0.95)');
    g.addColorStop(0.52, 'rgba(20, 16, 12, 0.15)'); // Cassini Division
    g.addColorStop(0.62, 'rgba(240, 220, 170, 0.88)');
    g.addColorStop(0.85, 'rgba(200, 180, 135, 0.5)');
    g.addColorStop(1, 'rgba(200, 180, 135, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createRadialGlowTexture(THREE, innerCol, midCol) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(256, 256, 12, 256, 256, 256);
    g.addColorStop(0, innerCol);
    g.addColorStop(0.35, midCol);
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
    galaxyGroup = null;
    universeGroup = null;
    solarGroup = null;
  }

  async function mountSolarSystem(container, api) {
    if (!container) return;
    stopSolarSystem();

    const state = api.getState();
    const quality = state.hudConfig?.visualQuality || 'AUTO';
    const planets = getPlanets();
    const todayIso = new Date().toISOString().slice(0, 10);

    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">EXPLORADOR CÓSMICO 3D · SISTEMA SOLAR, VIA LÁCTEA &amp; UNIVERSO</p>
          <h1>Simulador Astronômico Cinematográfico</h1>
          <p class="module-sub">Do Sistema Solar J2000 em tempo real até os braços espirais da Via Láctea, nebulosas de emissão e galáxias distantes.</p>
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
          <div class="solar-controls-bar">
            <div class="solar-scale-tabs" style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
              <button class="seg-tab active" data-cosmic-mode="solar" type="button">☀️ Sistema Solar</button>
              <button class="seg-tab" data-cosmic-mode="galaxy" type="button">🌌 Via Láctea (Galaxy 3D)</button>
              <button class="seg-tab" data-cosmic-mode="universe" type="button">✨ Universo Observável</button>
            </div>
            <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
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
            <div class="solar-planet-pills" id="solarPlanetPills" style="margin-top:6px">
              ${planets.map((p) => `<button class="seg-tab ${p.id === selectedId ? 'active' : ''}" data-planet-pick="${p.id}" type="button">${esc(p.name)}</button>`).join('')}
            </div>
          </div>

          <div class="solar-canvas-wrap solar-3d-stage" id="solarStageWrap">
            <canvas id="solarCanvas" data-testid="solar-system-canvas" class="solar-canvas" aria-label="Explorador Cósmico 3D"></canvas>
            <div class="solar-labels-layer" id="solarLabelsLayer"></div>
            <div class="solar-overlay-hint tabular-nums" id="solarHudHint">Modo Sistema Solar J2000 · Arraste para girar · Scroll para zoom</div>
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
    const labelsLayer = container.querySelector('#solarLabelsLayer');
    const realtimeBtn = container.querySelector('#solarRealtimeBtn');
    const cosmicBtn = container.querySelector('#solarCosmicModeBtn');
    const focusBtn = container.querySelector('#solarFocusBtn');
    const speedSel = container.querySelector('#solarSpeedSelect');
    const dateInput = container.querySelector('#solarDateInput');
    const hudHint = container.querySelector('#solarHudHint');

    liveRealtime = true;
    warpDaysPerSec = 0;
    simMs = Date.now();
    followTarget = false;
    cosmicMode = 'solar';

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
        updateCosmicButtons();
        if (cosmicMode === 'galaxy' && camera && controls) {
          controls.target.set(0, 0, 0);
          camera.position.set(0, 240, 480);
        } else if (cosmicMode === 'universe' && camera && controls) {
          controls.target.set(0, 0, 0);
          camera.position.set(0, 450, 950);
        } else if (cosmicMode === 'solar' && camera && controls) {
          controls.target.set(0, 0, 0);
          camera.position.set(0, 95, 168);
        }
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
      renderer.setPixelRatio(isSoftSolar ? 0.85 : Math.min(window.devicePixelRatio || 1, resolvedGfx.effectiveDpr || 1.85));
      renderer.setSize(width, height, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;

      const maxGpuTex = renderer.capabilities?.maxTextureSize || 4096;
      const desiredSolarTex = isSoftSolar
        ? 512
        : Math.min(4096, maxGpuTex, Math.max(1024, Number(resolvedGfx.effectiveTexture || 2048)));
      const pScale = isSoftSolar ? 0.3 : Math.max(0.4, Math.min(1.5, Number(resolvedGfx.effectiveParticleScale || 1.1)));
      const isUltraSolar = desiredSolarTex >= 2048;

      scene = new THREE.Scene();
      scene.background = new THREE.Color('#01040a');

      camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 3500);
      camera.position.set(0, 95, 168);

      controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.05;
      controls.minDistance = 12;
      controls.maxDistance = 1800;
      controls.target.set(0, 0, 0);

      // Lighting
      scene.add(new THREE.AmbientLight('#2c4c7c', 0.45));
      const sunLight = new THREE.PointLight('#fff4de', 4.0, 0, 0.2);
      sunLight.position.set(0, 0, 0);
      scene.add(sunLight);

      // --- 1. SOLAR SYSTEM GROUP ---
      solarGroup = new THREE.Group();
      scene.add(solarGroup);

      // Deep Starfield background scaled by particle density
      const starCount = Math.round(1800 * pScale);
      const starPos = new Float32Array(starCount * 3);
      const starCol = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const rad = 800 + Math.random() * 1800;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
        starPos[i * 3 + 1] = rad * Math.cos(phi);
        starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
        starCol[i * 3] = 0.85 + Math.random() * 0.15;
        starCol[i * 3 + 1] = 0.9 + Math.random() * 0.1;
        starCol[i * 3 + 2] = 1.0;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
      solarGroup.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 1.6, vertexColors: true, transparent: true, opacity: 0.95 })));

      // Asteroid Belt
      const beltCount = 600;
      const beltPos = new Float32Array(beltCount * 3);
      for (let i = 0; i < beltCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rAu = 2.15 + Math.random() * 1.15;
        const mapped = mapAuToScene({ xAu: Math.cos(ang) * rAu, yAu: (Math.random() - 0.5) * 0.14, zAu: Math.sin(ang) * rAu }, scaleMode);
        beltPos[i * 3] = mapped.x;
        beltPos[i * 3 + 1] = mapped.y;
        beltPos[i * 3 + 2] = mapped.z;
      }
      const beltGeo = new THREE.BufferGeometry();
      beltGeo.setAttribute('position', new THREE.BufferAttribute(beltPos, 3));
      solarGroup.add(new THREE.Points(beltGeo, new THREE.PointsMaterial({ size: 0.8, color: '#8faac9', transparent: true, opacity: 0.65 })));

      const radScaleMap = {
        sun: 10.5, mercury: 1.6, venus: 2.5, earth: 2.8, mars: 2.0, jupiter: 5.8, saturn: 5.0, uranus: 3.6, neptune: 3.5,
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

      labelsLayer.replaceChildren();
      planets.forEach((p) => {
        const rScene = radScaleMap[p.id] || 2.8;
        const tex = createPlanetTexture(THREE, p.id, 1024);
        let mesh;

        if (p.id === 'sun') {
          mesh = new THREE.Mesh(new THREE.SphereGeometry(rScene, planetSegW, planetSegH), new THREE.MeshBasicMaterial({ map: tex }));
          const corona = new THREE.Sprite(new THREE.SpriteMaterial({
            map: createRadialGlowTexture(THREE, 'rgba(255,220,140,0.95)', 'rgba(255,100,20,0.42)'),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }));
          corona.scale.set(rScene * 4.8, rScene * 4.8, 1);
          mesh.add(corona);
        } else {
          const mat = new THREE.MeshStandardMaterial({
            map: tex,
            roughness: p.id === 'earth' ? 0.5 : 0.75,
            metalness: 0.08,
          });
          mesh = new THREE.Mesh(new THREE.SphereGeometry(rScene, planetSegW, planetSegH), mat);

          if (p.id === 'earth') {
            const nasaLoader = new THREE.TextureLoader();
            nasaLoader.load('/assets/space/earth-day.jpg', (ntex) => {
              ntex.colorSpace = THREE.SRGBColorSpace;
              ntex.anisotropy = 8;
              mat.map = ntex;
              mat.needsUpdate = true;
            }, undefined, () => {});
            const cloudMesh = new THREE.Mesh(
              new THREE.SphereGeometry(rScene * 1.018, planetSegW, planetSegH),
              new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })
            );
            nasaLoader.load('/assets/space/earth-clouds.png', (ctex) => {
              ctex.colorSpace = THREE.SRGBColorSpace;
              cloudMesh.material.map = ctex;
              cloudMesh.material.opacity = 0.65;
              cloudMesh.material.needsUpdate = true;
            }, undefined, () => {});
            mesh.add(cloudMesh);

            const atmo = new THREE.Mesh(
              new THREE.SphereGeometry(rScene * 1.12, planetSegW, planetSegH),
              new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.24, side: THREE.BackSide })
            );
            mesh.add(atmo);

            // Real 27.3% Moon/Earth diameter ratio with centered inclined orbit ring
            const moonR = rScene * 0.2727;
            const lunarRing = new THREE.Mesh(
              new THREE.TorusGeometry(rScene * 2.15, 0.04, 6, 64),
              new THREE.MeshBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.35 })
            );
            lunarRing.rotation.x = Math.PI / 2 - (5.145 * Math.PI) / 180;
            mesh.add(lunarRing);

            const moonMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0.02 });
            nasaLoader.load('/assets/space/moon-color.jpg', (mtex) => {
              mtex.colorSpace = THREE.SRGBColorSpace;
              mtex.anisotropy = 8;
              moonMat.map = mtex;
              moonMat.bumpMap = mtex;
              moonMat.bumpScale = 0.04;
              moonMat.needsUpdate = true;
            }, undefined, () => {});
            moonMesh = new THREE.Mesh(new THREE.SphereGeometry(moonR, 28, 22), moonMat);
            moonMesh.position.set(rScene * 2.15, 0, 0);
            mesh.add(moonMesh);
          }

          if (p.id === 'saturn') {
            const ringGeo = new THREE.RingGeometry(rScene * 1.38, rScene * 2.55, isUltraSolar ? 128 : 80);
            const posAttr = ringGeo.attributes.position;
            const uvAttr = ringGeo.attributes.uv;
            for (let i = 0; i < posAttr.count; i++) {
              const vx = posAttr.getX(i);
              const vy = posAttr.getY(i);
              const dist = Math.hypot(vx, vy);
              const u = (dist - rScene * 1.38) / (rScene * 1.17);
              uvAttr.setXY(i, u, 0.5);
            }
            const ring = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({
              map: createSaturnRingTexture(THREE),
              side: THREE.DoubleSide,
              transparent: true,
              roughness: 0.65,
            }));
            ring.rotation.x = Math.PI / 2 - 0.38;
            mesh.add(ring);
          }

          if (p.id === 'uranus') {
            mesh.rotation.z = 97.8 * (Math.PI / 180);
          }

          const orbitGeo = buildOrbitGeometry(p.id);
          const orbitLine = new THREE.Line(orbitGeo, new THREE.LineBasicMaterial({
            color: p.id === selectedId ? '#38bdf8' : '#23597d',
            transparent: true,
            opacity: p.id === selectedId ? 0.9 : 0.38,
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
          updatePills();
          renderInspector();
          Object.entries(orbitLines).forEach(([id, line]) => {
            line.material.color.set(id === selectedId ? '#38bdf8' : '#23597d');
            line.material.opacity = id === selectedId ? 0.9 : 0.35;
          });
        };
        labelsLayer.appendChild(lbl);
        labelEls[p.id] = lbl;
      });

      // Background HD planet texture upgrade in idle slices (cached in 28 GB storage)
      if (isUltraSolar && root.NexusHdGraphicsCache?.runIdleSlices) {
        const hdCache = root.NexusHdGraphicsCache;
        const hdTasks = planets.map((p) => async () => {
          if (!running || !planetMeshes[p.id]) return;
          const cacheKey = `solar_planet_${p.id}_${desiredSolarTex}`;
          let hdDrawable = null;
          try {
            const cached = await hdCache.loadTexturePack(cacheKey);
            if (cached?.textures?.diffuse) hdDrawable = cached.textures.diffuse;
          } catch {}
          if (!running || !planetMeshes[p.id]) return;
          let nextTex = null;
          if (hdDrawable) {
            nextTex = new THREE.CanvasTexture(hdDrawable);
            nextTex.colorSpace = THREE.SRGBColorSpace;
            nextTex.anisotropy = Math.min(16, renderer?.capabilities?.getMaxAnisotropy?.() || 8);
          } else {
            nextTex = createPlanetTexture(THREE, p.id, desiredSolarTex);
            hdCache.saveTexturePack(cacheKey, { diffuse: nextTex.image }, { module: 'solarSystem', planet: p.id, texW: desiredSolarTex }).catch(() => {});
          }
          const targetMesh = planetMeshes[p.id];
          if (targetMesh?.material) {
            const old = targetMesh.material.map;
            targetMesh.material.map = nextTex;
            targetMesh.material.needsUpdate = true;
            if (old && old !== nextTex) { try { old.dispose(); } catch {} }
          }
        });
        hdCache.runIdleSlices(hdTasks, { frameBudgetMs: 5, cancelled: () => !running }).catch(() => {});
      }

      // --- 2. MILKY WAY GALAXY 3D GROUP ---
      galaxyGroup = new THREE.Group();
      galaxyGroup.visible = false;
      scene.add(galaxyGroup);

      const galaxyParticlesCount = Math.round(14000 * pScale);
      const galPos = new Float32Array(galaxyParticlesCount * 3);
      const galCol = new Float32Array(galaxyParticlesCount * 3);
      for (let i = 0; i < galaxyParticlesCount; i++) {
        const arm = i % 4;
        const radius = Math.pow(Math.random(), 1.6) * 450;
        const angle = arm * ((Math.PI * 2) / 4) + radius * 0.008 + (Math.random() - 0.5) * 0.35;
        const spreadY = (Math.random() - 0.5) * (18 + (450 - radius) * 0.08);

        galPos[i * 3] = Math.cos(angle) * radius;
        galPos[i * 3 + 1] = spreadY;
        galPos[i * 3 + 2] = Math.sin(angle) * radius;

        if (radius < 50) {
          // Core bulge (golden / bright white)
          galCol[i * 3] = 1.0;
          galCol[i * 3 + 1] = 0.92;
          galCol[i * 3 + 2] = 0.72;
        } else if (i % 7 === 0) {
          // HII Emission nebulae (pink/purple)
          galCol[i * 3] = 0.95;
          galCol[i * 3 + 1] = 0.35;
          galCol[i * 3 + 2] = 0.85;
        } else {
          // Spiral arms (blue-white young stars)
          galCol[i * 3] = 0.42 + Math.random() * 0.3;
          galCol[i * 3 + 1] = 0.75 + Math.random() * 0.25;
          galCol[i * 3 + 2] = 1.0;
        }
      }
      const galGeo = new THREE.BufferGeometry();
      galGeo.setAttribute('position', new THREE.BufferAttribute(galPos, 3));
      galGeo.setAttribute('color', new THREE.BufferAttribute(galCol, 3));
      galaxyGroup.add(new THREE.Points(galGeo, new THREE.PointsMaterial({ size: 1.8, vertexColors: true, transparent: true, opacity: 0.95 })));

      // Galactic Core Supermassive Glow Sprite
      const coreSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: createRadialGlowTexture(THREE, 'rgba(255,250,230,1)', 'rgba(255,170,50,0.5)'),
        transparent: true,
        blending: THREE.AdditiveBlending,
      }));
      coreSprite.scale.set(110, 110, 1);
      galaxyGroup.add(coreSprite);

      // --- 3. OBSERVABLE UNIVERSE GROUP ---
      universeGroup = new THREE.Group();
      universeGroup.visible = false;
      scene.add(universeGroup);

      const clusterCount = 1200;
      const uniPos = new Float32Array(clusterCount * 3);
      const uniCol = new Float32Array(clusterCount * 3);
      for (let i = 0; i < clusterCount; i++) {
        const uRad = 150 + Math.random() * 1200;
        const uTh = Math.random() * Math.PI * 2;
        const uPh = Math.acos(2 * Math.random() - 1);
        uniPos[i * 3] = uRad * Math.sin(uPh) * Math.cos(uTh);
        uniPos[i * 3 + 1] = uRad * Math.cos(uPh);
        uniPos[i * 3 + 2] = uRad * Math.sin(uPh) * Math.sin(uTh);
        uniCol[i * 3] = 0.3 + Math.random() * 0.7;
        uniCol[i * 3 + 1] = 0.5 + Math.random() * 0.5;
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
          controls.target.copy(m.position);
          camera.position.set(m.position.x + 18, m.position.y + 11, m.position.z + 24);
        }
      };

      container.querySelector('#solarResetCamBtn').onclick = () => {
        followTarget = false;
        controls.target.set(0, 0, 0);
        if (cosmicMode === 'galaxy') camera.position.set(0, 240, 480);
        else if (cosmicMode === 'universe') camera.position.set(0, 450, 950);
        else camera.position.set(0, 95, 168);
      };

      container.querySelectorAll('[data-planet-pick]').forEach((b) => {
        b.onclick = () => {
          selectedId = b.dataset.planetPick;
          followTarget = true;
          updatePills();
          renderInspector();
          Object.entries(orbitLines).forEach(([id, line]) => {
            line.material.color.set(id === selectedId ? '#38bdf8' : '#23597d');
            line.material.opacity = id === selectedId ? 0.9 : 0.35;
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
      lastFrameTs = performance.now();
      lastRenderTs = lastFrameTs;
      let lastHudUpdate = 0;
      const projVec = new THREE.Vector3();

      const tick = (now) => {
        if (!running || !renderer) return;
        if (document.hidden) {
          rafId = setTimeout(() => {
            if (running) rafId = requestAnimationFrame(tick);
          }, 250);
          return;
        }
        const maxFps = Math.max(24, Math.min(277, Number(graphicsCfg.maxFps || 120)));
        const minFrameMs = maxFps >= 277 ? 0 : (1000 / maxFps);
        if (minFrameMs > 0 && (now - lastRenderTs) < (minFrameMs * 0.88)) {
          rafId = requestAnimationFrame(tick);
          return;
        }
        const dt = Math.min(0.1, Math.max(0.001, (now - lastRenderTs) / 1000));
        lastFrameTs = now;
        lastRenderTs = now;

        if (liveRealtime) {
          simMs = Date.now();
        } else {
          simMs += dt * warpDaysPerSec * 86400000;
        }

        if (cosmicMode === 'solar') {
          if (followTarget && planetMeshes[selectedId]) {
            controls.target.lerp(planetMeshes[selectedId].position, 0.08);
          }
          controls.update();
          camera.updateMatrixWorld();

          const positions = root.NexusTelemetry.computeAllPlanetaryPositions(simMs);
          const w = stageWrap.clientWidth || 760;
          const h = stageWrap.clientHeight || 560;

          for (const p of planets) {
            const mesh = planetMeshes[p.id];
            if (!mesh) continue;
            const posAu = positions[p.id];
            const mapped = mapAuToScene(posAu, scaleMode);
            mesh.position.set(mapped.x, mapped.y, mapped.z);
            mesh.rotation.y += dt * (p.id === 'sun' ? 0.15 : 0.4);

            if (p.id === 'earth' && moonMesh) {
              const moonAng = (simMs / (27.32 * 86400000)) * Math.PI * 2;
              const mr = (radScaleMap.earth || 2.8) * 2.15;
              const mIncl = (5.145 * Math.PI) / 180;
              const zFlat = Math.sin(moonAng) * mr;
              moonMesh.position.set(Math.cos(moonAng) * mr, zFlat * Math.sin(mIncl), zFlat * Math.cos(mIncl));
              moonMesh.rotation.y += dt * 0.25;
            }

            const lbl = labelEls[p.id];
            if (lbl) {
              projVec.copy(mesh.position);
              projVec.y += (radScaleMap[p.id] || 2.8) + 1.6;
              projVec.project(camera);
              const visible = projVec.z < 1 && projVec.x > -1.05 && projVec.x < 1.05 && projVec.y > -1.05 && projVec.y < 1.05;
              lbl.style.display = visible ? 'block' : 'none';
              if (visible) {
                const sx = (projVec.x * 0.5 + 0.5) * w;
                const sy = (-projVec.y * 0.5 + 0.5) * h;
                lbl.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
                lbl.classList.toggle('active', p.id === selectedId);
              }
            }
          }
        } else {
          controls.update();
          if (galaxyGroup && galaxyGroup.visible) {
            galaxyGroup.rotation.y += dt * 0.035;
          }
        }

        renderer.render(scene, camera);

        if (now - lastHudUpdate > 350) {
          lastHudUpdate = now;
          const dStr = new Date(simMs).toLocaleString('pt-BR');
          hudHint.textContent = cosmicMode === 'galaxy'
            ? 'VIA LÁCTEA 3D · 14.000+ Estrelas, Braços Espirais e Núcleo Galáctico'
            : (cosmicMode === 'universe' ? 'UNIVERSO OBSERVÁVEL · Teia Cósmica e Aglomerados' : `SISTEMA SOLAR J2000 · ${dStr}`);
        }

        if (isSoftSolar) {
          softSolarTimer = setTimeout(() => { rafId = requestAnimationFrame(tick); }, 150);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };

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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, resolvedGfx.effectiveDpr || 1.75));
    }
  }

  root.NexusSolarSystem = {
    mount: mountSolarSystem,
    stop: stopSolarSystem,
    setGraphicsConfig,
  };
}(typeof self !== 'undefined' ? self : this));
