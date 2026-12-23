import * as THREE from 'three';

const MAX_ACTIVE_VIEWPORTS = 2;
const activeInstances = [];

function injectPreviewStyles() {
  if (document.getElementById('nexusBlenderChatPreviewStyles')) return;
  const style = document.createElement('style');
  style.id = 'nexusBlenderChatPreviewStyles';
  style.textContent = `
    .nbp-card {
      margin-top: 10px;
      background: #060910;
      border: 1px solid rgba(148, 163, 184, 0.16);
      border-radius: 12px;
      overflow: hidden;
      width: 100%;
      max-width: 680px;
      color: #f1f5f9;
      font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
    }
    .nbp-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 14px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.12);
      background: #0c121d;
      flex-wrap: wrap;
    }
    .nbp-title-wrap { min-width: 0; }
    .nbp-title {
      font-size: 13.5px;
      font-weight: 600;
      color: #f8fafc;
      margin: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .nbp-meta {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      color: #94a3b8;
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }
    .nbp-bridge-state {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      font-weight: 500;
      color: #fbbf24;
      white-space: nowrap;
    }
    .nbp-bridge-state.connected { color: #4ade80; }
    .nbp-stage {
      position: relative;
      width: 100%;
      height: 290px;
      background: radial-gradient(circle at 50% 42%, #111b2d 0%, #070b13 70%, #05080e 100%);
      touch-action: none;
      cursor: grab;
      overflow: hidden;
    }
    .nbp-stage:active { cursor: grabbing; }
    .nbp-stage canvas {
      display: block;
      width: 100% !important;
      height: 100% !important;
    }
    .nbp-hud-bottom {
      position: absolute;
      left: 12px;
      right: 12px;
      bottom: 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      pointer-events: none;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      color: #cbd5e1;
      font-variant-numeric: tabular-nums;
    }
    .nbp-step-bar {
      height: 2px;
      background: rgba(148, 163, 184, 0.12);
      width: 100%;
    }
    .nbp-step-bar > i {
      display: block;
      height: 100%;
      width: 0%;
      background: #38bdf8;
      transition: width 180ms ease;
    }
    .nbp-controls {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 12px 14px;
      border-top: 1px solid rgba(148, 163, 184, 0.12);
      background: #0c121d;
    }
    .nbp-btn {
      min-height: 36px;
      padding: 0 12px;
      border-radius: 7px;
      border: 1px solid rgba(148, 163, 184, 0.2);
      background: transparent;
      color: #cbd5e1;
      font-family: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      transition: border-color 150ms ease, color 150ms ease, background 150ms ease;
    }
    .nbp-btn:hover { border-color: rgba(148, 163, 184, 0.45); color: #f8fafc; }
    .nbp-btn.active { border-color: #38bdf8; color: #38bdf8; background: rgba(56, 189, 248, 0.08); }
    .nbp-btn.primary {
      background: #38bdf8;
      border-color: #38bdf8;
      color: #041019;
      font-weight: 600;
    }
    .nbp-btn.primary:hover { opacity: 0.9; }
    .nbp-feedback {
      padding: 0 14px 12px;
      background: #0c121d;
      font-size: 12px;
      color: #94a3b8;
      line-height: 1.45;
    }
    .nbp-feedback:empty { display: none; }
    .nbp-feedback.ok { color: #4ade80; }
    .nbp-feedback.warn { color: #fbbf24; }
    .nbp-fallback {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px;
      text-align: center;
      color: #94a3b8;
      font-size: 12.5px;
      gap: 6px;
    }
    @media (max-width: 520px) {
      .nbp-stage { height: 240px; }
      .nbp-btn { min-height: 40px; }
    }
  `;
  document.head.appendChild(style);
}

function getBridgeStatus() {
  try {
    if (window.NexusAndroid && typeof window.NexusAndroid.getBlenderBridgeStatusJson === 'function') {
      const parsed = JSON.parse(window.NexusAndroid.getBlenderBridgeStatusJson() || '{}');
      const connected = Boolean(parsed.connected || String(parsed.state || '').toUpperCase() === 'CONNECTED');
      return {
        connected,
        state: connected ? 'CONNECTED' : (parsed.state || 'OFFLINE'),
        port: parsed.port || 8765,
        label: connected ? `Blender conectado · :${parsed.port || 8765}` : 'Preview local · Blender offline',
      };
    }
  } catch {}
  return {
    connected: false,
    state: 'OFFLINE',
    port: null,
    label: 'Preview local · Bridge será verificada ao enviar',
  };
}

function createGeometry(part) {
  const s = part.size || [1, 1, 1];
  switch (part.shape) {
    case 'cylinder':
      return new THREE.CylinderGeometry(s[0] ?? 0.5, s[1] ?? s[0] ?? 0.5, s[2] ?? 1, s[3] ?? 16);
    case 'cone':
      return new THREE.ConeGeometry(s[0] ?? 0.5, s[1] ?? 1, s[2] ?? 12);
    case 'sphere':
      return new THREE.SphereGeometry(s[0] ?? 0.5, s[1] ?? 16, s[2] ?? 12);
    case 'torus':
      return new THREE.TorusGeometry(s[0] ?? 0.6, s[1] ?? 0.08, s[2] ?? 12, s[3] ?? 28);
    case 'octahedron':
      return new THREE.OctahedronGeometry(s[0] ?? 0.6, s[1] ?? 0);
    case 'dodecahedron':
      return new THREE.DodecahedronGeometry(s[0] ?? 0.5, s[1] ?? 0);
    case 'box':
    default:
      return new THREE.BoxGeometry(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
  }
}

function createMaterial(part, palette) {
  const pColor = palette?.primary || '#94a3b8';
  const sColor = palette?.secondary || '#1e293b';
  const aColor = palette?.accent || '#38bdf8';

  if (part.mat === 'emissive') {
    return new THREE.MeshStandardMaterial({
      color: aColor,
      emissive: new THREE.Color(aColor),
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.3,
    });
  }
  if (part.mat === 'glass') {
    return new THREE.MeshPhysicalMaterial({
      color: pColor,
      roughness: 0.14,
      metalness: 0.1,
      transmission: 0.35,
      transparent: true,
      opacity: 0.72,
    });
  }
  if (part.mat === 'trim') {
    return new THREE.MeshStandardMaterial({
      color: sColor,
      roughness: Math.min(0.92, (palette?.roughness ?? 0.45) + 0.22),
      metalness: 0.55,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: pColor,
    roughness: palette?.roughness ?? 0.42,
    metalness: palette?.metalness ?? 0.5,
  });
}

function trimActiveViewports() {
  while (activeInstances.length >= MAX_ACTIVE_VIEWPORTS) {
    const oldest = activeInstances.shift();
    if (oldest && typeof oldest.freeze === 'function') {
      oldest.freeze();
    }
  }
}

async function dispatchToLocalBlender(blueprint) {
  const bridge = getBridgeStatus();
  const batch = { commands: Array.isArray(blueprint?.blenderCommands) ? blueprint.blenderCommands : [] };
  try {
    if (window.NexusAndroid && typeof window.NexusAndroid.sendBlenderBridgeBatchJson === 'function') {
      const resRaw = window.NexusAndroid.sendBlenderBridgeBatchJson(JSON.stringify(batch));
      const res = JSON.parse(resRaw || '{}');
      if (res.ok) return { ok: true, message: `Lote enviado ao Blender (${batch.commands.length} comandos).` };
      return { ok: false, message: res.error || 'O Blender recusou o lote.' };
    }

    // Browser/PWA fallback: use the same authenticated loopback bridge configured in Blender Studio.
    const rawUrl = String(localStorage.getItem('nexus_blender_companion_url_v1') || 'http://127.0.0.1:8765').trim();
    const token = String(localStorage.getItem('nexus_blender_bridge_token_v1') || '').trim();
    let url;
    try { url = new URL(rawUrl); } catch { throw new Error('Endereço da Bridge inválido. Abra Integrações → Blender Studio e confira o endpoint.'); }
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname)) {
      throw new Error('Por segurança, a Bridge só pode usar http://127.0.0.1 ou http://localhost.');
    }
    if (!token) {
      return { ok: false, offline: true, message: 'Preview local ativo. Abra Integrações → Blender Studio, conecte o add-on e salve o token de pareamento antes de enviar.' };
    }
    const endpoint = url.origin;
    const headers = { 'Content-Type': 'application/json', 'X-Nexus-Bridge-Token': token };
    const healthResponse = await fetch(`${endpoint}/health`, { headers, cache: 'no-store', signal: AbortSignal.timeout(4500) });
    const health = await healthResponse.json().catch(() => ({}));
    if (!healthResponse.ok || !health.ok || !health.authorized) {
      throw new Error(health.error || 'O add-on respondeu sem autorizar este token. Confira se o mesmo token está no Blender e no Blender Studio.');
    }
    const response = await fetch(`${endpoint}/batch`, {
      method: 'POST',
      headers,
      cache: 'no-store',
      body: JSON.stringify(batch),
      signal: AbortSignal.timeout(20000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) throw new Error(result.error || `Falha no envio: HTTP ${response.status}`);
    return { ok: true, message: `Lote enviado pela Bridge local (${batch.commands.length} comandos).` };
  } catch (err) {
    return {
      ok: false,
      offline: !bridge.connected,
      message: `Não foi possível enviar ao Blender: ${err?.message || 'conexão local indisponível'}. O preview 3D continua funcionando no NERVIY.`,
    };
  }
}

function mountInlinePreview(container, blueprint, opts = {}) {
  if (!container || !blueprint) return null;
  injectPreviewStyles();

  const bridge = getBridgeStatus();
  const parts = Array.isArray(blueprint.parts) ? blueprint.parts : [];
  const totalParts = parts.length;
  const cmdCount = Array.isArray(blueprint.blenderCommands) ? blueprint.blenderCommands.length : 0;

  const card = document.createElement('div');
  card.className = 'nbp-card';
  card.setAttribute('data-blender-preview-id', blueprint.id || 'preview');
  card.innerHTML = `
    <div class="nbp-head">
      <div class="nbp-title-wrap">
        <h4 class="nbp-title">${escapeHtml(blueprint.title || 'Preview 3D Blender')}</h4>
        <div class="nbp-meta">${totalParts} peças · ${cmdCount} comandos /batch · Three.js PBR</div>
      </div>
      <span class="nbp-bridge-state ${bridge.connected ? 'connected' : ''}">${escapeHtml(bridge.label)}</span>
    </div>
    <div class="nbp-step-bar"><i data-nbp-progress></i></div>
    <div class="nbp-stage" data-nbp-stage>
      <div class="nbp-hud-bottom">
        <span data-nbp-step-label>Construindo 0/${totalParts}</span>
        <span>Arraste para girar</span>
      </div>
    </div>
    <div class="nbp-controls">
      <button class="nbp-btn primary" type="button" data-nbp-send>Enviar p/ Blender</button>
      <button class="nbp-btn" type="button" data-nbp-wire>Wireframe</button>
      <button class="nbp-btn active" type="button" data-nbp-grid>Grade</button>
      <button class="nbp-btn" type="button" data-nbp-reset>Resetar câmera</button>
      <button class="nbp-btn" type="button" data-nbp-open-studio>Abrir Studio</button>
    </div>
    <div class="nbp-feedback" data-nbp-feedback></div>
  `;
  container.appendChild(card);

  const stage = card.querySelector('[data-nbp-stage]');
  const progressBar = card.querySelector('[data-nbp-progress]');
  const stepLabel = card.querySelector('[data-nbp-step-label]');
  const feedbackEl = card.querySelector('[data-nbp-feedback]');
  const wireBtn = card.querySelector('[data-nbp-wire]');
  const gridBtn = card.querySelector('[data-nbp-grid]');
  const resetBtn = card.querySelector('[data-nbp-reset]');
  const sendBtn = card.querySelector('[data-nbp-send]');
  const openStudioBtn = card.querySelector('[data-nbp-open-studio]');

  const setFeedback = (msg, tone = '') => {
    feedbackEl.textContent = msg;
    feedbackEl.className = `nbp-feedback${tone ? ` ${tone}` : ''}`;
  };

  sendBtn.addEventListener('click', async () => {
    sendBtn.disabled = true;
    sendBtn.textContent = 'Enviando…';
    const res = await dispatchToLocalBlender(blueprint);
    setFeedback(res.message, res.ok ? 'ok' : 'warn');
    sendBtn.disabled = false;
    sendBtn.textContent = res.ok ? 'Reenviar' : 'Enviar p/ Blender';
  });

  openStudioBtn.addEventListener('click', () => {
    if (typeof opts.onOpenStudio === 'function') opts.onOpenStudio(blueprint);
    else if (typeof window.NexusNavigate === 'function') window.NexusNavigate('blender-studio');
    else {
      const navBtn = document.querySelector('[data-nav="blender-studio"]');
      if (navBtn) navBtn.click();
    }
  });

  // WebGL init with safe fallback
  let renderer;
  try {
    trimActiveViewports();
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    stage.innerHTML = `<div class="nbp-fallback"><strong>Preview 3D indisponível (WebGL desativado)</strong><span>${totalParts} peças planejadas e ${cmdCount} comandos prontos para o Blender.</span></div>`;
    return { dispose: () => {} };
  }

  const dprCap = window.innerWidth <= 640 ? 1.25 : 1.75;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const w = Math.max(240, stage.clientWidth || 480);
  const h = Math.max(200, stage.clientHeight || 290);
  renderer.setSize(w, h, false);
  stage.insertBefore(renderer.domElement, stage.firstChild);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);

  // Three-point studio lighting
  const hemi = new THREE.HemisphereLight('#b9d6ff', '#0f172a', 0.85);
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight('#fff2e0', 2.2);
  keyLight.position.set(4.5, 6.2, 5.2);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight('#38bdf8', 1.35);
  rimLight.position.set(-4.2, 3.6, -4.5);
  scene.add(rimLight);

  const grid = new THREE.GridHelper(9, 18, '#38bdf8', '#1e293b');
  grid.material.opacity = 0.28;
  grid.material.transparent = true;
  scene.add(grid);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const builtMeshes = [];
  const disposableGeos = [];
  const disposableMats = [];

  for (const part of parts) {
    const geo = createGeometry(part);
    const mat = createMaterial(part, blueprint.palette);
    disposableGeos.push(geo);
    disposableMats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(part.pos?.[0] || 0, part.pos?.[1] || 0, part.pos?.[2] || 0);
    mesh.rotation.set(part.rot?.[0] || 0, part.rot?.[1] || 0, part.rot?.[2] || 0);
    const targetScale = part.scale || [1, 1, 1];
    mesh.userData = { targetScale, baseY: part.pos?.[1] || 0, name: part.name || 'Parte' };
    mesh.scale.set(0.001, 0.001, 0.001);
    mesh.visible = false;
    rootGroup.add(mesh);
    builtMeshes.push(mesh);
  }

  // Fit orbit defaults cleanly around the model bounds
  const orbit = { theta: 0.68, phi: 1.08, radius: 5.8, targetY: 1.25 };
  let autoSpin = true;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let rafId = null;
  let disposed = false;
  let inView = true;
  let frozen = false;
  let wireOn = false;

  const updateCamera = () => {
    camera.position.set(
      orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
      orbit.targetY + orbit.radius * Math.cos(orbit.phi),
      orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta),
    );
    camera.lookAt(0, orbit.targetY, 0);
  };
  updateCamera();

  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    autoSpin = false;
    lastX = e.clientX;
    lastY = e.clientY;
    try { stage.setPointerCapture(e.pointerId); } catch {}
  });
  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    orbit.theta -= dx * 0.011;
    orbit.phi = Math.max(0.25, Math.min(Math.PI * 0.49, orbit.phi - dy * 0.009));
    updateCamera();
  });
  const endDrag = () => { dragging = false; };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    orbit.radius = Math.max(2.6, Math.min(11.0, orbit.radius + e.deltaY * 0.004));
    updateCamera();
  }, { passive: false });

  wireBtn.addEventListener('click', () => {
    wireOn = !wireOn;
    wireBtn.classList.toggle('active', wireOn);
    for (const m of disposableMats) m.wireframe = wireOn;
    if (frozen) renderer.render(scene, camera);
  });
  gridBtn.addEventListener('click', () => {
    grid.visible = !grid.visible;
    gridBtn.classList.toggle('active', grid.visible);
    if (frozen) renderer.render(scene, camera);
  });
  resetBtn.addEventListener('click', () => {
    orbit.theta = 0.68;
    orbit.phi = 1.08;
    orbit.radius = 5.8;
    autoSpin = true;
    updateCamera();
    if (frozen) renderer.render(scene, camera);
  });

  const buildStart = performance.now() - 220;
  const msPerPart = 175;
  let lastShownCount = -1;

  const updateBuildProgress = (now) => {
    const elapsed = Math.max(0, now - buildStart);
    let shownCount = 0;
    for (let i = 0; i < builtMeshes.length; i += 1) {
      const m = builtMeshes[i];
      const localT = (elapsed - i * msPerPart) / 260;
      if (localT <= 0) {
        m.visible = false;
      } else {
        m.visible = true;
        shownCount += 1;
        const p = Math.min(1, localT);
        const ease = 1 - Math.pow(1 - p, 3);
        const ts = m.userData.targetScale;
        m.scale.set(ts[0] * ease, ts[1] * ease, ts[2] * ease);
        m.position.y = m.userData.baseY + (1 - ease) * 0.35;
      }
    }

    if (shownCount !== lastShownCount) {
      lastShownCount = shownCount;
      const pct = totalParts ? Math.round((shownCount / totalParts) * 100) : 100;
      progressBar.style.width = `${pct}%`;
      stepLabel.textContent = shownCount < totalParts
        ? `Construindo ${shownCount}/${totalParts} · ${builtMeshes[Math.min(shownCount, totalParts - 1)]?.userData.name || ''}`
        : `Preview pronto · ${totalParts}/${totalParts} peças`;
    }
  };

  updateBuildProgress(performance.now());
  try { renderer.render(scene, camera); } catch {}

  const animate = (now) => {
    if (disposed || frozen) { rafId = null; return; }
    if (!inView) { rafId = requestAnimationFrame(animate); return; }

    updateBuildProgress(now);

    if (autoSpin && !dragging) {
      orbit.theta += 0.0045;
      updateCamera();
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  };

  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (rafId) cancelAnimationFrame(rafId);
    setFeedback('Contexto WebGL perdido — recarregando se possível.', 'warn');
  });

  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => {
        if (disposed) return;
        const nw = Math.max(240, stage.clientWidth || 480);
        const nh = Math.max(200, stage.clientHeight || 290);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh, false);
        if (frozen) renderer.render(scene, camera);
      })
    : null;
  if (ro) ro.observe(stage);

  const io = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver((entries) => {
        inView = Boolean(entries[0]?.isIntersecting);
      }, { threshold: 0.05 })
    : null;
  if (io) io.observe(stage);

  const inst = {
    freeze: () => {
      frozen = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      for (const m of builtMeshes) {
        m.visible = true;
        const ts = m.userData.targetScale;
        m.scale.set(ts[0], ts[1], ts[2]);
        m.position.y = m.userData.baseY;
      }
      renderer.render(scene, camera);
    },
    dispose: () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      if (io) io.disconnect();
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      grid.geometry?.dispose?.();
      grid.material?.dispose?.();
      renderer.dispose();
      const idx = activeInstances.indexOf(inst);
      if (idx >= 0) activeInstances.splice(idx, 1);
    },
  };
  activeInstances.push(inst);
  rafId = requestAnimationFrame(animate);
  return inst;
}

function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function disposeAll() {
  for (const inst of activeInstances.slice()) {
    try { inst.dispose(); } catch {}
  }
}

window.NexusBlenderChatPreview = {
  mountInlinePreview,
  getBridgeStatus,
  dispatchToLocalBlender,
  disposeAll,
  isBlenderPrompt: (text) => window.NexusBlenderPreviewCore?.isBlenderBuildPrompt?.(text) || false,
  buildBlueprint: (text, opts) => window.NexusBlenderPreviewCore?.buildBlenderPreviewBlueprint?.(text, opts) || null,
};
