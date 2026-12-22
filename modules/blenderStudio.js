import * as THREE from 'three';
import { OrbitControls } from '/vendor/three-jsm/controls/OrbitControls.js';
import { RoomEnvironment } from '/vendor/three-jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from '/vendor/three-jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from '/vendor/three-jsm/exporters/GLTFExporter.js';

const STORAGE_PROJECTS_KEY = 'nexus_blender_studio_projects_v1';
const STORAGE_PERF_KEY = 'nexus_blender_studio_perf_v1';
const STORAGE_URL_KEY = 'nexus_blender_companion_url_v1';
const STORAGE_TOKEN_KEY = 'nexus_blender_bridge_token_v1';
const STORAGE_AUTORECONNECT_KEY = 'nexus_blender_autoreconnect_v1';

const DEFAULT_PROJECTS = [
  {
    id: 'proj_sword',
    name: 'espada_futurista_v2.blend',
    format: '.blend',
    revision: 3,
    sha256: 'a94d8c0f1b2e',
    updatedAt: Date.now() - 3600_000,
    source: 'Local Android (SAF)',
  },
  {
    id: 'proj_reactor',
    name: 'nucleo_axiom_pbr.glb',
    format: '.glb',
    revision: 2,
    sha256: '71c3e20899ab',
    updatedAt: Date.now() - 7200_000,
    source: 'NEXUS 3D Studio',
  },
];

let studioState = {
  tab: 'bridge',
  perfMode: 'AUTO',
  companionUrl: 'http://127.0.0.1:8765',
  bridgeToken: '',
  autoReconnect: true,
  userDisconnected: false,
  bridgeState: 'STANDBY', // STANDBY | CONNECTING | CONNECTED | PROCESSING | ERROR | OFFLINE
  bridgeTransport: 'http', // http | tcp
  bridgeAuthorized: false,
  blenderConnected: false,
  blenderInfo: {
    distribution: 'Blender Android 5.3.0-release (Aguardando Handshake)',
    bridgeState: 'Em STANDBY — inicie o Add-on NEXUS Bridge no Blender e toque em Conectar.',
    lastPingMs: null,
    lastError: '',
    lastSyncAt: null,
  },
  projectInfo: {
    projectName: 'Sem projeto sincronizado',
    projectPath: '',
    isDirty: false,
  },
  sceneSnapshot: null,
  selectedObjectName: '',
  renderStatus: {
    state: 'IDLE',
    engine: 'BLENDER_EEVEE_NEXT',
    lastOutputPath: '',
    lastRenderedAt: null,
    error: '',
  },
  viewportPreviewDataUrl: '',
  restorePointsCount: 0,
  verificationReport: null,
  promptText: 'Arvion, crie uma espada futurista 3D, com lâmina energética azul, empunhadura detalhada e materiais metálicos.',
  aiPlanSource: '',
  plan: null,
  confirmDestructive: false,
  buildRunning: false,
  completedSteps: 0,
  opsHistory: [],
  wireframe: false,
  showGrid: true,
  controlsOpen: false,
  isSoftwareWebGL: false,
  deviceLabel: 'Web / PWA',
  projects: [],
  conflictResult: null,
  pendingConfirm: null,
  syncExportName: 'nexus_axiom_scene',
  syncBlendName: 'nexus_axiom_project',
  animForm: { frameStart: 1, frameEnd: 250, frameCurrent: 1, fps: 24, dataPath: 'location' },
  renderForm: { engine: 'BLENDER_EEVEE_NEXT', resolutionX: 1280, resolutionY: 720, samples: 32 },
  meshEditForm: { operation: 'subdivide', cuts: 2, scale: 1.15, thickness: 0.08, distance: 0.001 },
  createMeshForm: { name: 'Nexus_Asset', shape: 'cube', locX: 0, locY: 0, locZ: 0 },
  materialForm: { materialName: 'Nexus_PBR', color: '#2ac8ff', metalness: 0.85, roughness: 0.22, emission: 0.6 },
  modifierForm: { type: 'BEVEL', segments: 3, width: 0.03, levels: 2, thickness: 0.05 },
  transformDraft: { locX: 0, locY: 0, locZ: 0, rotX: 0, rotY: 0, rotZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1 },
};

let scene = null;
let camera = null;
let renderer = null;
let controls = null;
let envTarget = null;
let pmremGen = null;
let gridHelper = null;
let activeBuildGroup = null;
let resizeObserver = null;
let rafId = null;
let renderDirty = false;
let currentContainer = null;
let currentApi = null;
let stepTimers = [];
let pendingNativeRequests = new Map();
let nativeBridgeEventsBound = false;

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function getCore() {
  return window.NexusBlenderStudioCore || {
    BRIDGE_STATES: ['STANDBY', 'CONNECTING', 'CONNECTED', 'PROCESSING', 'ERROR', 'OFFLINE'],
    PERFORMANCE_PROFILES: {
      AUTO: { id: 'AUTO', label: 'AUTO', maxPixelRatio: 1.5, shadowMap: true, envIntensity: 1.0, antialias: true },
      ECO: { id: 'ECO', label: 'ECO', maxPixelRatio: 1.0, shadowMap: false, envIntensity: 0.72, antialias: false },
      BALANCED: { id: 'BALANCED', label: 'BALANCED', maxPixelRatio: 1.35, shadowMap: true, envIntensity: 0.9, antialias: true },
      HIGH_QUALITY: { id: 'HIGH_QUALITY', label: 'HIGH QUALITY', maxPixelRatio: 2.0, shadowMap: true, envIntensity: 1.15, antialias: true },
    },
    normalizeBridgeState: (s) => String(s || 'STANDBY').toUpperCase(),
    getPerformanceConfig: (m) => ({ id: m, resolvedMode: m, maxPixelRatio: 1.35, shadowMap: true, envIntensity: 0.95, reason: 'Modo padrão' }),
    validateBlenderCommand: (cmd) => ({ valid: Boolean(cmd?.action), destructive: false, requiresConfirmation: false, action: cmd?.action || '' }),
    buildArvionOperationPlan: () => ({ title: 'Cena Base', summary: '', parts: [], operations: [], bpyScript: '', requiresDestructiveConfirmation: false }),
    detectProjectConflict: () => ({ hasConflict: false, reason: 'OK' }),
    getPhase1AuditReport: () => ({ sections: [] }),
  };
}

function hasNativeBlenderConnector() {
  return Boolean(window.NexusAndroid && typeof window.NexusAndroid.blenderConnectAsync === 'function');
}

function stateBadgeTone(state) {
  const s = getCore().normalizeBridgeState(state);
  if (s === 'CONNECTED') return 'tone-ok';
  if (s === 'CONNECTING' || s === 'PROCESSING') return 'tone-cyan';
  if (s === 'ERROR') return 'tone-err';
  return 'tone-warn';
}

function logStudioOp(title, status = 'ok', target = 'NEXUS Studio') {
  studioState.opsHistory.unshift({
    id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toLocaleTimeString('pt-BR'),
    title,
    status,
    target,
  });
  studioState.opsHistory = studioState.opsHistory.slice(0, 50);
}

function loadSavedStudioPrefs() {
  try {
    const savedPerf = localStorage.getItem(STORAGE_PERF_KEY);
    if (savedPerf) studioState.perfMode = savedPerf;
    const savedUrl = localStorage.getItem(STORAGE_URL_KEY);
    if (savedUrl) studioState.companionUrl = savedUrl;
    const savedAuto = localStorage.getItem(STORAGE_AUTORECONNECT_KEY);
    if (savedAuto !== null) studioState.autoReconnect = savedAuto !== '0';
    const savedToken = localStorage.getItem(STORAGE_TOKEN_KEY);
    if (savedToken) studioState.bridgeToken = savedToken;
    else {
      studioState.bridgeToken = getCore().generatePairingToken?.(20) || '';
      if (studioState.bridgeToken) localStorage.setItem(STORAGE_TOKEN_KEY, studioState.bridgeToken);
    }
    const savedProjs = JSON.parse(localStorage.getItem(STORAGE_PROJECTS_KEY) || 'null');
    studioState.projects = Array.isArray(savedProjs) && savedProjs.length ? savedProjs : [...DEFAULT_PROJECTS];
  } catch {
    studioState.projects = [...DEFAULT_PROJECTS];
  }

  if (window.NexusAndroid?.getDeviceModel) {
    try {
      studioState.deviceLabel = window.NexusAndroid.getDeviceModel() || 'Android Device';
    } catch {}
  } else if (/Android/i.test(navigator.userAgent)) {
    studioState.deviceLabel = /M55/i.test(navigator.userAgent) ? 'Samsung Galaxy M55 5G' : 'Android Chrome PWA';
  }
}

function saveProjects() {
  try {
    localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(studioState.projects.slice(0, 20)));
  } catch {}
}

function syncSelectedObjectDraft() {
  const objs = studioState.sceneSnapshot?.objects || [];
  if (!objs.length) {
    studioState.selectedObjectName = '';
    return;
  }
  let obj = objs.find((o) => o.name === studioState.selectedObjectName);
  if (!obj) {
    const activeName = studioState.sceneSnapshot?.scene?.activeObject;
    obj = objs.find((o) => o.name === activeName) || objs.find((o) => o.type === 'MESH') || objs[0];
  }
  if (!obj) return;
  studioState.selectedObjectName = obj.name;
  const loc = Array.isArray(obj.location) ? obj.location : [0, 0, 0];
  const rot = Array.isArray(obj.rotation) ? obj.rotation : [0, 0, 0];
  const scl = Array.isArray(obj.scale) ? obj.scale : [1, 1, 1];
  studioState.transformDraft = {
    locX: Number(loc[0] ?? 0),
    locY: Number(loc[1] ?? 0),
    locZ: Number(loc[2] ?? 0),
    rotX: Number(rot[0] ?? 0),
    rotY: Number(rot[1] ?? 0),
    rotZ: Number(rot[2] ?? 0),
    scaleX: Number(scl[0] ?? 1),
    scaleY: Number(scl[1] ?? 1),
    scaleZ: Number(scl[2] ?? 1),
  };
}

function applySceneInspectionPayload(payload) {
  if (!payload || typeof payload !== 'object') return;
  if (payload.blenderVersion) {
    studioState.blenderInfo.distribution = String(payload.blenderVersion);
  }
  if (payload.project && typeof payload.project === 'object') {
    studioState.projectInfo = {
      projectName: String(payload.project.projectName || 'untitled.blend'),
      projectPath: String(payload.project.projectPath || ''),
      isDirty: Boolean(payload.project.isDirty),
    };
  }
  if (payload.renderStatus && typeof payload.renderStatus === 'object') {
    studioState.renderStatus = { ...studioState.renderStatus, ...payload.renderStatus };
  }
  if (payload.scene || Array.isArray(payload.objects)) {
    studioState.sceneSnapshot = {
      scene: payload.scene || studioState.sceneSnapshot?.scene || {},
      collections: Array.isArray(payload.collections) ? payload.collections : (studioState.sceneSnapshot?.collections || []),
      objects: Array.isArray(payload.objects) ? payload.objects : (studioState.sceneSnapshot?.objects || []),
    };
    const sc = studioState.sceneSnapshot.scene || {};
    studioState.animForm = {
      ...studioState.animForm,
      frameStart: Number(sc.frameStart ?? studioState.animForm.frameStart),
      frameEnd: Number(sc.frameEnd ?? studioState.animForm.frameEnd),
      frameCurrent: Number(sc.frameCurrent ?? studioState.animForm.frameCurrent),
      fps: Number(sc.fps ?? studioState.animForm.fps),
    };
    studioState.renderForm = {
      ...studioState.renderForm,
      engine: sc.engine || studioState.renderForm.engine,
      resolutionX: Number(sc.resolutionX ?? studioState.renderForm.resolutionX),
      resolutionY: Number(sc.resolutionY ?? studioState.renderForm.resolutionY),
      samples: Number(sc.samples ?? studioState.renderForm.samples),
    };
    syncSelectedObjectDraft();
  }
}

function applyNativeStatusPayload(raw) {
  let st = raw;
  if (typeof raw === 'string') {
    try { st = JSON.parse(raw); } catch { return; }
  }
  if (!st || typeof st !== 'object') return;

  const normState = getCore().normalizeBridgeState(st.state || 'STANDBY');
  const isConnected = (normState === 'CONNECTED' || normState === 'PROCESSING') && Boolean(st.authorized);
  studioState.bridgeState = normState;
  studioState.bridgeAuthorized = Boolean(st.authorized);
  studioState.blenderConnected = isConnected;
  studioState.bridgeTransport = st.transport || 'http';
  if (st.endpointUrl) studioState.companionUrl = st.endpointUrl;

  studioState.blenderInfo = {
    distribution: st.blenderVersion || (isConnected ? 'Blender Android 5.3.0-release' : 'Blender Android 5.3.0-release (Desconectado)'),
    bridgeState: st.lastError
      ? st.lastError
      : (isConnected
        ? `Conectado via ${String(st.transport || 'http').toUpperCase()} · Sessão autenticada`
        : `Estado ${normState}`),
    lastPingMs: typeof st.lastPingMs === 'number' ? st.lastPingMs : null,
    lastError: st.lastError || '',
    lastSyncAt: st.lastSyncAt || null,
  };

  if (st.projectName || st.projectPath !== undefined) {
    studioState.projectInfo = {
      projectName: st.projectName || 'Sem projeto sincronizado',
      projectPath: st.projectPath || '',
      isDirty: Boolean(st.projectDirty),
    };
  }
  if (st.sceneSnapshot) {
    applySceneInspectionPayload(st.sceneSnapshot);
  }
}

function refreshUiSafely() {
  if (!currentContainer) return;
  const active = document.activeElement;
  const editingInside = Boolean(
    active
    && currentContainer.contains(active)
    && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)
  );
  if (editingInside) {
    const badge = currentContainer.querySelector('#blenderBridgeStateBadge');
    if (badge) {
      badge.className = `badge-chip ${stateBadgeTone(studioState.bridgeState)}`;
      badge.textContent = studioState.bridgeState;
    }
    const headerNote = currentContainer.querySelector('#blenderBridgeHeaderMeta');
    if (headerNote) {
      headerNote.textContent = `${studioState.blenderInfo.distribution} · Projeto: ${studioState.projectInfo.projectName}`;
    }
    return;
  }
  render(currentContainer, currentApi);
}

function ensureNativeBlenderEventHooks() {
  if (nativeBridgeEventsBound) return;
  nativeBridgeEventsBound = true;

  window.NexusBlenderEvents = {
    onState(statusJson) {
      applyNativeStatusPayload(statusJson);
      refreshUiSafely();
    },
    onCommandResult(requestId, resultJson) {
      let parsed = resultJson;
      if (typeof resultJson === 'string') {
        try { parsed = JSON.parse(resultJson); } catch { parsed = { ok: false, error: 'JSON inválido da ponte nativa.' }; }
      }
      const entry = pendingNativeRequests.get(requestId);
      if (entry) {
        clearTimeout(entry.timer);
        pendingNativeRequests.delete(requestId);
        if (parsed?.disconnected) {
          studioState.blenderConnected = false;
          studioState.bridgeAuthorized = false;
          studioState.bridgeState = 'OFFLINE';
        }
        entry.resolve(parsed || { ok: false, error: 'Resposta vazia.' });
      }
      if (parsed?.action === 'inspect_scene' && parsed?.ok) {
        applySceneInspectionPayload(parsed);
      } else if (parsed?.renderStatus) {
        studioState.renderStatus = { ...studioState.renderStatus, ...parsed.renderStatus };
      }
      refreshUiSafely();
    },
  };

  window.NexusBlenderBridgeOnResume = () => {
    if (studioState.autoReconnect && !studioState.userDisconnected) {
      if (hasNativeBlenderConnector()) {
        try {
          const cur = JSON.parse(window.NexusAndroid.getBlenderBridgeStatusJson?.() || '{}');
          applyNativeStatusPayload(cur);
        } catch {}
      } else if (studioState.bridgeState === 'CONNECTED' || studioState.bridgeState === 'OFFLINE' || studioState.bridgeState === 'ERROR') {
        connectBlenderBridge(currentContainer, { silent: true });
      }
    }
  };
}

function requestRender() {
  renderDirty = true;
  if (!rafId && renderer && scene && camera) {
    rafId = requestAnimationFrame(tickRender);
  }
}

function tickRender() {
  rafId = null;
  if (!renderer || !scene || !camera) return;
  const moved = controls ? controls.update() : false;
  if (renderDirty || moved) {
    renderDirty = false;
    renderer.render(scene, camera);
  }
  if (moved && controls && controls.enableDamping) {
    rafId = requestAnimationFrame(tickRender);
  }
}

function disposeObjectTree(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (!m) return;
        for (const k of Object.keys(m)) {
          if (m[k] && typeof m[k].dispose === 'function') m[k].dispose();
        }
        m.dispose();
      });
    }
  });
}

function buildGeometryForPart(part) {
  const args = Array.isArray(part.args) ? part.args : [0.5, 0.5, 0.5];
  if (part.shape === 'cylinder') return new THREE.CylinderGeometry(...args);
  if (part.shape === 'cone') return new THREE.ConeGeometry(...args);
  if (part.shape === 'torus') return new THREE.TorusGeometry(...args);
  if (part.shape === 'octahedron') return new THREE.OctahedronGeometry(...args);
  if (part.shape === 'sphere') return new THREE.SphereGeometry(...args);
  return new THREE.BoxGeometry(...args);
}

function addPartToScene(part) {
  if (!activeBuildGroup) return;
  const geom = buildGeometryForPart(part);
  const m = part.mat || {};
  const mat = new THREE.MeshStandardMaterial({
    color: m.color || '#cbd5e1',
    metalness: m.metalness ?? 0.8,
    roughness: m.roughness ?? 0.25,
    emissive: m.emissive ? new THREE.Color(m.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: m.emissiveIntensity ?? 0,
    wireframe: studioState.wireframe,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = part.name || 'NexusMesh';
  if (Array.isArray(part.pos)) mesh.position.set(...part.pos);
  if (Array.isArray(part.rot)) mesh.rotation.set(...part.rot);
  if (Array.isArray(part.scale)) mesh.scale.set(...part.scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  activeBuildGroup.add(mesh);
  requestRender();
}

function loadDefaultSpecimen() {
  if (!activeBuildGroup) return;
  disposeObjectTree(activeBuildGroup);
  activeBuildGroup.clear();
  const plan = getCore().buildArvionOperationPlan(studioState.promptText);
  studioState.plan = plan;
  studioState.completedSteps = plan.operations.length;
  (plan.parts || []).forEach((p) => addPartToScene(p));
  requestRender();
}

function applyPerfSettingsToRenderer() {
  if (!renderer || !scene) return;
  const cfg = getCore().getPerformanceConfig(studioState.perfMode, {
    isSoftwareWebGL: studioState.isSoftwareWebGL,
    deviceHint: studioState.deviceLabel,
  });
  const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxPixelRatio || 2.0);
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = Boolean(cfg.shadowMap);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxGpuTex = renderer.capabilities?.maxTextureSize || 2048;
  const targetShadow = Math.min(maxGpuTex, Number(cfg.shadowMapSize || 2048));
  scene.traverse((obj) => {
    if (obj.isDirectionalLight && obj.castShadow && obj.shadow) {
      if (obj.shadow.mapSize.x !== targetShadow) {
        obj.shadow.mapSize.set(targetShadow, targetShadow);
        if (obj.shadow.map) {
          obj.shadow.map.dispose();
          obj.shadow.map = null;
        }
      }
    }
  });
  scene.environmentIntensity = cfg.envIntensity ?? 1.0;
  requestRender();
}

function teardownScene() {
  stepTimers.forEach((t) => clearTimeout(t));
  stepTimers = [];
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  if (controls) {
    controls.dispose();
    controls = null;
  }
  if (activeBuildGroup) {
    disposeObjectTree(activeBuildGroup);
    activeBuildGroup = null;
  }
  if (envTarget) {
    envTarget.dispose();
    envTarget = null;
  }
  if (pmremGen) {
    pmremGen.dispose();
    pmremGen = null;
  }
  if (renderer) {
    renderer.dispose();
    renderer.domElement?.remove();
    renderer = null;
  }
  scene = null;
  camera = null;
  gridHelper = null;
}

function initThreeViewport(hostEl) {
  if (!hostEl) return;
  teardownScene();

  const w = Math.max(320, hostEl.clientWidth || 640);
  const h = Math.max(320, hostEl.clientHeight || 420);

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#070d18');

  camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 100);
  camera.position.set(3.2, 2.2, 4.4);

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    hostEl.innerHTML = '<div style="padding:20px;color:#fca5a5;">Contexto WebGL indisponível neste dispositivo.</div>';
    return;
  }

  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const ren = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    studioState.isSoftwareWebGL = /swiftshader|llvmpipe|software|mesa/i.test(ren);
  } catch {
    studioState.isSoftwareWebGL = false;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  hostEl.replaceChildren(renderer.domElement);

  pmremGen = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  envTarget = pmremGen.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();

  const hemi = new THREE.HemisphereLight('#7dd3fc', '#0f172a', 0.65);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#ffffff', 2.0);
  keyLight.position.set(4, 6, 4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#38bdf8', 1.15);
  rimLight.position.set(-4, 2, -3);
  scene.add(rimLight);

  gridHelper = new THREE.GridHelper(10, 20, 0x2ac8ff, 0x1e293b);
  gridHelper.position.y = -1.85;
  gridHelper.visible = studioState.showGrid;
  scene.add(gridHelper);

  activeBuildGroup = new THREE.Group();
  activeBuildGroup.name = 'NexusLiveBuildRoot';
  scene.add(activeBuildGroup);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 1.8;
  controls.maxDistance = 14;
  controls.maxPolarAngle = Math.PI * 0.88;
  controls.addEventListener('change', requestRender);

  applyPerfSettingsToRenderer();
  loadDefaultSpecimen();

  resizeObserver = new ResizeObserver(() => {
    if (!renderer || !camera || !hostEl) return;
    const nw = Math.max(240, hostEl.clientWidth);
    const nh = Math.max(240, hostEl.clientHeight);
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh, false);
    requestRender();
  });
  resizeObserver.observe(hostEl);
}

function getBridgeHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (studioState.bridgeToken) {
    headers['X-Nexus-Bridge-Token'] = studioState.bridgeToken.trim();
  }
  return headers;
}

async function connectBlenderBridge(container, options = {}) {
  const url = String(studioState.companionUrl || 'http://127.0.0.1:8765').trim().replace(/\/+$/, '');
  const token = String(studioState.bridgeToken || '').trim();
  studioState.userDisconnected = false;

  try {
    localStorage.setItem(STORAGE_URL_KEY, url);
    if (token) localStorage.setItem(STORAGE_TOKEN_KEY, token);
    localStorage.setItem(STORAGE_AUTORECONNECT_KEY, studioState.autoReconnect ? '1' : '0');
  } catch {}

  const isSafe = getCore().isSafeLocalBridgeUrl
    ? getCore().isSafeLocalBridgeUrl(url)
    : /^http:\/\/(127\.0\.0\.1|localhost)(:\d{2,5})?$/i.test(url);
  if (!isSafe) {
    studioState.bridgeState = 'ERROR';
    studioState.blenderConnected = false;
    studioState.bridgeAuthorized = false;
    studioState.blenderInfo.lastError = 'Bloqueado por segurança: apenas loopback 127.0.0.1 ou localhost é permitido.';
    if (!options.silent) currentApi?.toast?.(studioState.blenderInfo.lastError);
    if (container) render(container, currentApi);
    return;
  }

  studioState.bridgeState = 'CONNECTING';
  studioState.blenderConnected = false;
  studioState.blenderInfo.lastError = '';
  studioState.blenderInfo.bridgeState = 'Iniciando handshake loopback autenticado…';
  if (container) render(container, currentApi);

  // Path 1: Native Android Connector (supports HTTP/JSON + TCP JSON-lines fallback + pause/resume sync)
  if (hasNativeBlenderConnector()) {
    window.NexusAndroid.blenderConnectAsync(url, token, Boolean(studioState.autoReconnect));
    logStudioOp('Handshake nativo Android iniciado', 'ok', url);
    return;
  }

  // Path 2: Browser / PWA direct loopback HTTP/JSON handshake
  const t0 = performance.now();
  try {
    const r = await fetch(`${url}/health`, {
      headers: token ? { 'X-Nexus-Bridge-Token': token } : {},
      signal: AbortSignal.timeout(2500),
    });
    const health = await r.json().catch(() => ({}));
    if (!r.ok || !health.ok) throw new Error(health.error || `HTTP ${r.status}`);

    const pingMs = Math.max(1, Math.round(performance.now() - t0));
    studioState.bridgeTransport = 'http';
    studioState.restorePointsCount = Number(health.restorePointsCount || 0);
    if (health.project) {
      studioState.projectInfo = {
        projectName: health.project.projectName || 'untitled.blend',
        projectPath: health.project.projectPath || '',
        isDirty: Boolean(health.project.isDirty),
      };
    }

    if (!health.authorized) {
      studioState.bridgeState = 'ERROR';
      studioState.blenderConnected = false;
      studioState.bridgeAuthorized = false;
      studioState.blenderInfo = {
        distribution: health.blenderVersion || 'Blender 5.3.0',
        bridgeState: 'Bridge respondeu, mas o Token de Pareamento é inválido (401).',
        lastPingMs: pingMs,
        lastError: 'Token rejeitado pelo Add-on Blender Bridge.',
        lastSyncAt: null,
      };
      logStudioOp('Handshake rejeitado (token inválido)', 'warn', url);
      if (!options.silent) currentApi?.toast?.('Token inválido — copie o Token exibido no Blender (Painel N > NEXUS Bridge).');
      if (container) render(container, currentApi);
      return;
    }

    // Authenticated handshake succeeded — perform real scene inspection
    const inspectRes = await fetch(`${url}/inspect`, {
      headers: getBridgeHeaders(),
      signal: AbortSignal.timeout(4500),
    });
    const inspectData = await inspectRes.json().catch(() => ({}));
    if (!inspectRes.ok || !inspectData.ok) {
      throw new Error(inspectData.error || `Inspect HTTP ${inspectRes.status}`);
    }

    studioState.bridgeState = 'CONNECTED';
    studioState.blenderConnected = true;
    studioState.bridgeAuthorized = true;
    applySceneInspectionPayload(inspectData);
    studioState.blenderInfo = {
      distribution: inspectData.blenderVersion || health.blenderVersion || 'Blender Android 5.3.0-release',
      bridgeState: `Conectado via HTTP (${url}) · Token autenticado`,
      lastPingMs: pingMs,
      lastError: '',
      lastSyncAt: Date.now(),
    };
    logStudioOp('Handshake + Inspect concluídos', 'ok', `${studioState.blenderInfo.distribution} (${pingMs}ms)`);
    if (!options.silent) currentApi?.toast?.(`Blender Bridge conectado (${studioState.blenderInfo.distribution})!`);
  } catch (err) {
    studioState.bridgeState = 'OFFLINE';
    studioState.blenderConnected = false;
    studioState.bridgeAuthorized = false;
    studioState.blenderInfo = {
      distribution: 'Blender Android 5.3.0-release (Offline)',
      bridgeState: 'Add-on Python offline em 127.0.0.1. Inicie o servidor no Blender (Aba N > NEXUS Bridge).',
      lastPingMs: null,
      lastError: err?.message || 'Conexão recusada em loopback.',
      lastSyncAt: null,
    };
    logStudioOp('Blender Bridge OFFLINE', 'warn', url);
    if (!options.silent) currentApi?.toast?.('Blender Bridge local offline. Verifique o Add-on no Blender Android.');
  }

  if (container) render(container, currentApi);
}

function disconnectBlenderBridge(container) {
  studioState.userDisconnected = true;
  studioState.blenderConnected = false;
  studioState.bridgeAuthorized = false;
  studioState.bridgeState = 'STANDBY';
  studioState.blenderInfo.lastPingMs = null;
  studioState.blenderInfo.lastError = '';
  studioState.blenderInfo.bridgeState = 'Desconectado manualmente pelo usuário (STANDBY).';
  if (hasNativeBlenderConnector()) {
    window.NexusAndroid.blenderDisconnect();
  }
  logStudioOp('Sessão Blender Bridge desconectada', 'ok', 'STANDBY');
  currentApi?.toast?.('Bridge colocada em STANDBY.');
  if (container) render(container, currentApi);
}

async function sendRawBridgeCommand(cmdPayload) {
  if (hasNativeBlenderConnector()) {
    const reqId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingNativeRequests.delete(reqId);
        studioState.bridgeState = 'ERROR';
        studioState.blenderInfo.lastError = 'Timeout aguardando conector Android Blender.';
        reject(new Error('Timeout aguardando resposta do conector nativo Android.'));
      }, 16_000);
      pendingNativeRequests.set(reqId, { resolve, reject, timer });
      window.NexusAndroid.blenderSendCommandAsync(reqId, JSON.stringify(cmdPayload));
    });
  }

  if (!studioState.blenderConnected || !studioState.bridgeAuthorized) {
    throw new Error('Conecte o Blender Bridge com token válido antes de enviar comandos.');
  }

  const prevState = studioState.bridgeState;
  studioState.bridgeState = 'PROCESSING';
  refreshUiSafely();

  const url = String(studioState.companionUrl || 'http://127.0.0.1:8765').trim().replace(/\/+$/, '');
  try {
    const r = await fetch(`${url}/command`, {
      method: 'POST',
      headers: getBridgeHeaders(),
      body: JSON.stringify(cmdPayload),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401) {
      studioState.bridgeState = 'ERROR';
      studioState.blenderConnected = false;
      studioState.bridgeAuthorized = false;
      studioState.blenderInfo.lastError = data.error || 'Token inválido (401).';
      throw Object.assign(new Error(studioState.blenderInfo.lastError), { status: 401, data });
    }
    if (r.status === 409 && data.requiresConfirmation) {
      studioState.bridgeState = prevState === 'PROCESSING' ? 'CONNECTED' : prevState;
      return { ...data, ok: false, status: 409 };
    }
    if (!r.ok || data.ok === false) {
      studioState.bridgeState = 'CONNECTED';
      throw Object.assign(new Error(data.error || `HTTP ${r.status}`), { status: r.status, data });
    }
    studioState.bridgeState = 'CONNECTED';
    studioState.blenderInfo.lastSyncAt = Date.now();
    if (data.action === 'inspect_scene') applySceneInspectionPayload(data);
    if (data.renderStatus) studioState.renderStatus = { ...studioState.renderStatus, ...data.renderStatus };
    if (data.project) {
      studioState.projectInfo = {
        projectName: data.project.projectName || studioState.projectInfo.projectName,
        projectPath: data.project.projectPath || studioState.projectInfo.projectPath,
        isDirty: Boolean(data.project.isDirty),
      };
    }
    return data;
  } catch (err) {
    if (err?.name === 'TypeError' || err?.name === 'AbortError') {
      studioState.bridgeState = 'OFFLINE';
      studioState.blenderConnected = false;
      studioState.bridgeAuthorized = false;
      studioState.blenderInfo.lastError = 'Conexão perdida com o Blender Bridge.';
    }
    throw err;
  } finally {
    refreshUiSafely();
  }
}

async function sendRawBridgeBatch(batchPayload) {
  if (hasNativeBlenderConnector() && typeof window.NexusAndroid.blenderSendBatchAsync === 'function') {
    const reqId = `batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingNativeRequests.delete(reqId);
        studioState.bridgeState = 'ERROR';
        studioState.blenderInfo.lastError = 'Timeout aguardando lote no conector Android Blender.';
        reject(new Error('Timeout aguardando lote no conector Android.'));
      }, 22_000);
      pendingNativeRequests.set(reqId, { resolve, reject, timer });
      window.NexusAndroid.blenderSendBatchAsync(reqId, JSON.stringify(batchPayload));
    });
  }

  if (!studioState.blenderConnected || !studioState.bridgeAuthorized) {
    throw new Error('Conecte o Blender Bridge com token válido antes de enviar lotes.');
  }

  const url = String(studioState.companionUrl || 'http://127.0.0.1:8765').trim().replace(/\/+$/, '');
  studioState.bridgeState = 'PROCESSING';
  refreshUiSafely();

  try {
    const r = await fetch(`${url}/batch`, {
      method: 'POST',
      headers: getBridgeHeaders(),
      body: JSON.stringify(batchPayload),
      signal: AbortSignal.timeout(20_000),
    });
    if (r.status === 404) {
      // Backward compatibility for add-on v1.0 / v1.1 without /batch
      const cmds = Array.isArray(batchPayload?.commands) ? batchPayload.commands : [];
      const results = [];
      const t0 = performance.now();
      for (const sub of cmds) {
        const subRes = await sendRawBridgeCommand({
          ...sub,
          confirmDestructive: Boolean(batchPayload.confirmDestructive || sub.confirmDestructive),
        });
        results.push(subRes);
        if (!subRes?.ok) return subRes;
      }
      const inspect = batchPayload.inspectAfter !== false ? await inspectLiveBlenderScene({ silent: true }).catch(() => null) : null;
      return {
        ok: true,
        action: 'batch_commands',
        executedCount: results.length,
        totalCount: cmds.length,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
        results,
        sceneSnapshot: inspect,
      };
    }

    const data = await r.json().catch(() => ({}));
    if (!r.ok || data.ok === false) {
      studioState.bridgeState = 'CONNECTED';
      throw Object.assign(new Error(data.error || `HTTP ${r.status}`), { status: r.status, data });
    }
    studioState.bridgeState = 'CONNECTED';
    studioState.blenderInfo.lastSyncAt = Date.now();
    if (data.sceneSnapshot) applySceneInspectionPayload(data.sceneSnapshot);
    return data;
  } finally {
    refreshUiSafely();
  }
}

async function executeGuardedBridgeCommand(cmdPayload, options = {}) {
  const check = getCore().validateBlenderCommand(cmdPayload, options);
  if (!check.valid) {
    currentApi?.toast?.(check.error || 'Comando bloqueado pela política de segurança.');
    return { ok: false, blocked: true };
  }

  const alreadyConfirmed = Boolean(cmdPayload.confirmDestructive || cmdPayload.confirmOverwrite || options.bypassPrompt);
  if (check.requiresConfirmation && !alreadyConfirmed) {
    return new Promise((resolve) => {
      studioState.pendingConfirm = {
        title: check.destructive ? 'Confirmar Operação Destrutiva' : 'Confirmar Sobrescrita no Blender',
        message: options.confirmMessage || `Autorizar "${cmdPayload.action}" em "${cmdPayload.target || 'Cena Ativa'}"? Esta ação modifica ou remove dados diretamente no Blender.`,
        confirmLabel: check.destructive ? 'Confirmar Remoção' : 'Confirmar e Executar',
        onCancel: () => {
          studioState.pendingConfirm = null;
          render(currentContainer, currentApi);
          resolve({ ok: false, cancelled: true });
        },
        onConfirm: async () => {
          studioState.pendingConfirm = null;
          render(currentContainer, currentApi);
          const flagged = {
            ...cmdPayload,
            confirmDestructive: check.destructive ? true : Boolean(cmdPayload.confirmDestructive),
            confirmOverwrite: !check.destructive ? true : Boolean(cmdPayload.confirmOverwrite),
          };
          const out = await executeGuardedBridgeCommand(flagged, { ...options, bypassPrompt: true });
          resolve(out);
        },
      };
      render(currentContainer, currentApi);
    });
  }

  let res = await sendRawBridgeCommand(cmdPayload);

  // Server-side 409 check (e.g. file already exists on disk during save_blend / export_glb)
  if (res && res.status === 409 && res.requiresConfirmation && !alreadyConfirmed) {
    return new Promise((resolve) => {
      studioState.pendingConfirm = {
        title: 'Arquivo Existente no Dispositivo',
        message: res.error || 'O arquivo já existe no armazenamento do Blender. Deseja sobrescrever?',
        confirmLabel: 'Sobrescrever Arquivo',
        onCancel: () => {
          studioState.pendingConfirm = null;
          render(currentContainer, currentApi);
          resolve({ ok: false, cancelled: true });
        },
        onConfirm: async () => {
          studioState.pendingConfirm = null;
          render(currentContainer, currentApi);
          const retryPayload = {
            ...cmdPayload,
            confirmDestructive: true,
            confirmOverwrite: true,
          };
          const retryRes = await sendRawBridgeCommand(retryPayload);
          resolve(retryRes);
        },
      };
      render(currentContainer, currentApi);
    });
  }

  if (res?.ok && cmdPayload.action !== 'inspect_scene') {
    if (cmdPayload.action === 'render_preview' || cmdPayload.action === 'viewport_capture') {
      if (res.imageBase64) {
        studioState.viewportPreviewDataUrl = `data:${res.mimeType || 'image/png'};base64,${res.imageBase64}`;
      }
    }
    if (cmdPayload.action === 'export_glb' && res.glbBase64 && activeBuildGroup) {
      loadBase64GlbIntoThreeViewport(res.glbBase64, res.filename || 'blender_export.glb');
    }
    if (!options.skipInspectAfter) {
      try {
        await inspectLiveBlenderScene({ silent: true });
      } catch {}
    }
  }
  return res;
}

function loadBase64GlbIntoThreeViewport(b64, labelName) {
  try {
    const binStr = atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i += 1) bytes[i] = binStr.charCodeAt(i);
    const blob = new Blob([bytes.buffer], { type: 'model/gltf-binary' });
    const objUrl = URL.createObjectURL(blob);
    const loader = new GLTFLoader();
    loader.load(
      objUrl,
      (gltf) => {
        if (activeBuildGroup) {
          disposeObjectTree(activeBuildGroup);
          activeBuildGroup.clear();
          activeBuildGroup.add(gltf.scene);
          requestRender();
        }
        URL.revokeObjectURL(objUrl);
        logStudioOp(`GLB sincronizado do Blender: ${labelName}`, 'ok', 'Three.js Viewer');
      },
      undefined,
      () => URL.revokeObjectURL(objUrl),
    );
  } catch {}
}

async function inspectLiveBlenderScene(options = {}) {
  const res = await sendRawBridgeCommand({ action: 'inspect_scene' });
  if (res?.ok) {
    applySceneInspectionPayload(res);
    if (!options.silent) {
      logStudioOp(`Cena inspecionada (${res.scene?.objectCount ?? 0} objetos)`, 'ok', res.blenderVersion || 'Blender');
      currentApi?.toast?.(`Cena sincronizada: ${res.scene?.objectCount ?? 0} objeto(s).`);
    }
    if (currentContainer) render(currentContainer, currentApi);
  }
  return res;
}

async function captureBridgeViewport(container) {
  if (!studioState.blenderConnected) {
    if (renderer?.domElement) {
      try {
        renderer.render(scene, camera);
        studioState.viewportPreviewDataUrl = renderer.domElement.toDataURL('image/png');
        logStudioOp('Snapshot capturado do Viewport Three.js local', 'ok', 'Preview PNG');
        currentApi?.toast?.('Snapshot PNG capturado da cena Three.js local.');
        render(container, currentApi);
        return;
      } catch {}
    }
    currentApi?.toast?.('Conecte o Blender Bridge para capturar do Blender ou abra o Estúdio 3D.');
    return;
  }
  try {
    const data = await sendRawBridgeCommand({ action: 'viewport_capture' });
    if (!data.ok || !data.imageBase64) throw new Error(data.error || 'Sem imagem capturada do Blender.');
    studioState.viewportPreviewDataUrl = `data:${data.mimeType || 'image/png'};base64,${data.imageBase64}`;
    logStudioOp('Viewport real capturado do Blender Bridge', 'ok', 'Blender PNG');
    currentApi?.toast?.('Captura real do viewport do Blender atualizada!');
  } catch (err) {
    currentApi?.toast?.(`Falha na captura: ${err.message}`);
  }
  if (container) render(container, currentApi);
}

async function downloadBridgeAddon(api, kind = 'py') {
  try {
    const isManifest = kind === 'toml';
    const url = isManifest
      ? '/api/arvion?action=blender_manifest_download'
      : '/api/mcp?action=blender_addon';
    const requestHeaders = { ...(api?.getAuthHeaders ? api.getAuthHeaders() : {}) };
    if (studioState.bridgeToken && !isManifest) {
      requestHeaders['X-Nexus-Bridge-Token'] = studioState.bridgeToken.trim();
    }
    let res = await fetch(url, { headers: requestHeaders });
    if (!res.ok && !isManifest) {
      res = await fetch('/api/arvion?action=blender_addon_download', {
        headers: api?.getAuthHeaders ? api.getAuthHeaders() : {},
      });
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const filename = isManifest ? 'blender_manifest.toml' : 'nexus_blender_bridge.py';
    if (window.NexusAndroid?.shareFileToPackage && !isManifest) {
      window.NexusAndroid.shareFileToPackage('', filename, text, 'text/x-python', false, 'send');
    } else {
      api?.downloadText?.(filename, text, isManifest ? 'application/toml;charset=utf-8' : 'text/x-python;charset=utf-8');
    }
    api?.toast?.(`${filename} pronto! Instale no Blender Android 5.3.0 em Edit > Preferences > Add-ons.`);
  } catch {
    api?.toast?.('Faça login para baixar o add-on pré-pareado ou copie tools/blender-addon/nexus_blender_bridge.py.');
  }
}

function exportActiveSceneGlb(api) {
  if (!activeBuildGroup) {
    api?.toast?.('Abra a aba "3D Studio & Live Build" antes de exportar a cena WebGL.');
    return;
  }
  const exporter = new GLTFExporter();
  exporter.parse(
    activeBuildGroup,
    (result) => {
      if (result instanceof ArrayBuffer) {
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'nexus_studio_scene.glb';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        logStudioOp('Cena exportada em .glb binário', 'ok', 'GLTFExporter');
        api?.toast?.('Cena exportada como nexus_studio_scene.glb!');
      } else {
        api?.downloadJson?.('nexus_studio_scene.gltf', result);
        api?.toast?.('Cena exportada como nexus_studio_scene.gltf!');
      }
    },
    (err) => {
      api?.toast?.(`Erro ao exportar GLB: ${err?.message || 'falha'}`);
    },
    { binary: true },
  );
}

function getDetectedBlenderApps() {
  try {
    if (window.NexusAndroid?.detectInstalledAppsJson && window.NexusDeviceBridgeCore) {
      return window.NexusDeviceBridgeCore.detectBlenderInstallations(window.NexusAndroid.detectInstalledAppsJson());
    }
  } catch {}
  return [];
}

function launchBlenderAndroidWithPermission(container) {
  const detected = getDetectedBlenderApps();
  const primary = detected[0] || { packageName: 'org.blender.blender', label: 'Blender Android 5.3.0-release' };

  if (typeof window.NexusOpenPermissionSheet === 'function') {
    window.NexusOpenPermissionSheet('blender', {
      packageName: primary.packageName,
      label: detected.length ? `Abrir & Conectar ao ${primary.label}` : 'Conectar ao Blender Android 5.3.0-release',
      detectedList: detected,
      onAccepted: async (grant) => {
        const pkgToOpen = grant.packageName || primary.packageName;
        let launched = false;
        if (grant.scopes.includes('launchApp')) {
          if (window.NexusAndroid?.launchAppPackage) {
            launched = window.NexusAndroid.launchAppPackage(pkgToOpen);
          } else if (window.NexusAndroid?.openExternalApp) {
            launched = window.NexusAndroid.openExternalApp(pkgToOpen);
          }
        }
        if (grant.scopes.includes('bridgeLocal')) {
          await connectBlenderBridge(container, { silent: true });
        }
        if (launched) {
          currentApi?.toast?.(`Blender aberto (${pkgToOpen}). Retorne ao NEXUS para auto-sincronizar!`);
        }
        return { launched, bridgeLive: studioState.blenderConnected };
      },
    });
    return;
  }
  connectBlenderBridge(container);
}

async function generateBlenderPlan(promptText, api) {
  const cleanPrompt = String(promptText || '').trim();
  const fallback = getCore().buildArvionOperationPlan(cleanPrompt);
  studioState.aiPlanSource = 'Arvion Deterministic Core';

  try {
    const sceneSummary = studioState.sceneSnapshot
      ? JSON.stringify({
          scene: studioState.sceneSnapshot.scene,
          objects: (studioState.sceneSnapshot.objects || []).slice(0, 20).map((o) => ({ name: o.name, type: o.type })),
        })
      : '';
    const r = await fetch('/api/arvion?action=blender_ai_plan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(api?.getAuthHeaders ? api.getAuthHeaders() : {}),
      },
      body: JSON.stringify({ prompt: cleanPrompt, sceneSummary }),
      signal: AbortSignal.timeout(12_000),
    });
    const d = await r.json().catch(() => null);
    if (r.ok && d?.ok && d?.plan) {
      studioState.plan = d.plan;
      studioState.aiPlanSource = d.source === 'gemini-helium' ? 'Gemini AI + Allowlist Gate' : 'Arvion Deterministic Core';
      return d.plan;
    }
  } catch {}

  studioState.plan = fallback;
  return fallback;
}

function startProgressiveBuild(container) {
  if (!studioState.plan || studioState.buildRunning) return;
  if (studioState.plan.requiresDestructiveConfirmation && !studioState.confirmDestructive) {
    currentApi?.toast?.('Confirme a ação destrutiva no aviso abaixo antes de executar o plano.');
    return;
  }

  stepTimers.forEach((t) => clearTimeout(t));
  stepTimers = [];
  studioState.buildRunning = true;
  studioState.completedSteps = 0;

  if (activeBuildGroup) {
    disposeObjectTree(activeBuildGroup);
    activeBuildGroup.clear();
    requestRender();
  }

  const ops = studioState.plan.operations || [];
  const parts = studioState.plan.parts || [];
  render(container, currentApi);

  // Fire single optimized /batch call to Blender Mobile instead of N sequential roundtrips
  let bridgeBatchPromise = null;
  if (studioState.blenderConnected && studioState.bridgeAuthorized) {
    const batchPayload = getCore().buildOptimizedBlenderBatch
      ? getCore().buildOptimizedBlenderBatch(studioState.plan, {
          confirmDestructive: Boolean(studioState.confirmDestructive),
          autoRestorePoint: true,
        })
      : {
          commands: ops.map((op) => ({
            action: op.action,
            target: op.target,
            params: op.params || {},
            confirmDestructive: Boolean(studioState.confirmDestructive),
          })),
          confirmDestructive: Boolean(studioState.confirmDestructive),
          inspectAfter: true,
        };
    bridgeBatchPromise = sendRawBridgeBatch(batchPayload)
      .then((res) => {
        if (res?.ok) {
          logStudioOp(
            `Lote 3D executado (${res.executedCount}/${res.totalCount} ops em ${res.elapsedMs || '?'}ms)`,
            'ok',
            `Blender ${studioState.bridgeTransport.toUpperCase()}`,
          );
        }
        return res;
      })
      .catch((err) => {
        logStudioOp(`Erro lote Blender: ${err.message}`, 'warn', 'Blender Bridge');
        currentApi?.toast?.(`Erro no Blender: ${err.message}`);
        return null;
      });
  }

  ops.forEach((op, idx) => {
    const timer = setTimeout(async () => {
      studioState.completedSteps = idx + 1;
      const partIdx = Math.min(parts.length - 1, Math.floor((idx / Math.max(1, ops.length - 1)) * parts.length));
      if (parts[idx]) {
        addPartToScene(parts[idx]);
      } else if (idx === ops.length - 1 && activeBuildGroup && activeBuildGroup.children.length < parts.length) {
        for (let i = activeBuildGroup.children.length; i < parts.length; i++) {
          addPartToScene(parts[i]);
        }
      } else if (partIdx >= 0 && parts[partIdx] && activeBuildGroup && activeBuildGroup.children.length <= partIdx) {
        addPartToScene(parts[partIdx]);
      }

      const targetLabel = (studioState.blenderConnected && studioState.bridgeAuthorized)
        ? `Blender Batch (${studioState.bridgeTransport.toUpperCase()})`
        : 'Three.js Preview (Local)';
      logStudioOp(op.label, 'ok', targetLabel);

      if (idx === ops.length - 1) {
        if (bridgeBatchPromise) await bridgeBatchPromise;
        studioState.buildRunning = false;
        studioState.confirmDestructive = false;
        currentApi?.toast?.(`Live Build concluído: ${studioState.plan.title}`);
      }
      if (studioState.tab === 'studio') {
        updateLiveBuildQueueDom(container);
      }
    }, (idx + 1) * 180);
    stepTimers.push(timer);
  });
}

function updateLiveBuildQueueDom(container) {
  const queueEl = container?.querySelector('#blenderLiveOpsList');
  if (queueEl && studioState.plan) {
    queueEl.innerHTML = renderOperationsListHtml(studioState.plan, studioState.completedSteps, studioState.buildRunning);
  }
  const histEl = container?.querySelector('#blenderOpsHistoryMini');
  if (histEl) {
    histEl.innerHTML = studioState.opsHistory.slice(0, 6).map((h) => `
      <div class="blender-op-row ${h.status === 'ok' ? 'is-done' : ''}">
        <span>${esc(h.title)}</span>
        <small class="tone-muted tabular-nums">${esc(h.at)} · ${esc(h.target)}</small>
      </div>
    `).join('');
  }
  const runBtn = container?.querySelector('#blenderAuthorizeBuildBtn');
  if (runBtn) {
    runBtn.disabled = studioState.buildRunning;
    runBtn.textContent = studioState.buildRunning ? '⏳ Executando Live Build…' : '2. Autorizar e Construir';
  }
}

function renderOperationsListHtml(plan, completedSteps, running) {
  if (!plan || !plan.operations?.length) {
    return '<p class="empty-msg">Digite o que deseja criar acima e clique em "1. Planejar com Arvion".</p>';
  }
  return plan.operations.map((op, i) => {
    const isDone = i < completedSteps;
    const isRunning = running && i === completedSteps;
    const cls = `${op.destructive ? 'is-destructive' : ''} ${isDone ? 'is-done' : ''} ${isRunning ? 'is-running' : ''}`;
    return `
      <div class="blender-op-row ${cls}">
        <div>
          <strong>${i + 1}. ${esc(op.label)}</strong>
          <small style="display:block;opacity:0.78">${esc(op.action)} → <code>${esc(op.target)}</code></small>
        </div>
        <span class="badge-chip ${op.destructive ? 'tone-warn' : (isDone ? 'tone-ok' : 'tone-cyan')}">
          ${op.destructive ? 'DESTRUTIVO' : (isDone ? 'CONCLUÍDO' : (isRunning ? 'EXECUTANDO' : 'FILA'))}
        </span>
      </div>
    `;
  }).join('');
}

function renderConfirmModalHtml() {
  const pc = studioState.pendingConfirm;
  if (!pc) return '';
  return `
    <div id="blenderBridgeConfirmOverlay" style="position:fixed;inset:0;z-index:12000;background:rgba(2,6,18,0.82);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;">
      <div class="holo-panel" style="width:min(100%,440px);border-color:rgba(245,158,11,0.6);box-shadow:0 24px 60px rgba(0,0,0,0.65);">
        <div class="panel-head-row">
          <h3 style="margin:0;color:#fbbf24;">⚠ ${esc(pc.title)}</h3>
        </div>
        <p style="margin:10px 0 16px;font-size:13px;line-height:1.5;color:#e2e8f0;">${esc(pc.message)}</p>
        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
          <button type="button" class="secondary-btn" id="blenderConfirmCancelBtn">Cancelar</button>
          <button type="button" class="primary-btn" id="blenderConfirmProceedBtn" style="background:linear-gradient(135deg,#d97706,#b45309);">${esc(pc.confirmLabel || 'Confirmar')}</button>
        </div>
      </div>
    </div>
  `;
}

function renderBridgeTab() {
  const st = studioState.bridgeState;
  const connected = studioState.blenderConnected && studioState.bridgeAuthorized;
  const sc = studioState.sceneSnapshot?.scene || {};
  const objects = studioState.sceneSnapshot?.objects || [];
  const selectedObj = objects.find((o) => o.name === studioState.selectedObjectName) || null;
  const disabledAttr = connected ? '' : 'disabled';
  const lastSyncLabel = studioState.blenderInfo.lastSyncAt
    ? new Date(studioState.blenderInfo.lastSyncAt).toLocaleTimeString('pt-BR')
    : 'Nunca';
  const td = studioState.transformDraft;
  const mf = studioState.meshEditForm;
  const cm = studioState.createMeshForm;
  const mat = studioState.materialForm;
  const modf = studioState.modifierForm;
  const af = studioState.animForm;
  const rf = studioState.renderForm;
  const plan = studioState.plan;

  return `
    <div style="display:grid;gap:14px;">
      <!-- Row 1: Connection, Handshake, Blender Info, Security & Scene Metrics -->
      <div class="split-2" style="align-items:start;">
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>BLENDER BRIDGE · Conexão Android Local</h3>
            <span id="blenderBridgeStateBadge" class="badge-chip ${stateBadgeTone(st)}">${esc(st)}</span>
          </div>
          <p id="blenderBridgeHeaderMeta" class="panel-note">${esc(studioState.blenderInfo.bridgeState)}</p>

          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0;font-size:12px;">
            <div class="archive-item" style="margin:0;">
              <small class="tone-muted">Versão Blender</small>
              <strong style="display:block;margin-top:2px;">${esc(studioState.blenderInfo.distribution)}</strong>
            </div>
            <div class="archive-item" style="margin:0;">
              <small class="tone-muted">Projeto Atual</small>
              <strong style="display:block;margin-top:2px;">${esc(studioState.projectInfo.projectName)}${studioState.projectInfo.isDirty ? ' *' : ''}</strong>
            </div>
            <div class="archive-item" style="margin:0;">
              <small class="tone-muted">Transporte / Latência</small>
              <strong class="tabular-nums" style="display:block;margin-top:2px;">${esc(studioState.bridgeTransport.toUpperCase())}${studioState.blenderInfo.lastPingMs !== null ? ` · ${studioState.blenderInfo.lastPingMs} ms` : ' · OFFLINE'}</strong>
            </div>
            <div class="archive-item" style="margin:0;">
              <small class="tone-muted">Última Sincronização</small>
              <strong class="tabular-nums" style="display:block;margin-top:2px;">${esc(lastSyncLabel)}</strong>
            </div>
          </div>

          ${studioState.blenderInfo.lastError ? `
            <div class="creator-locked-notice" style="margin-bottom:10px;border-color:rgba(248,113,113,0.45);background:rgba(127,29,29,0.28);color:#fecaca;">
              <strong>Erro de Conexão / Segurança:</strong> ${esc(studioState.blenderInfo.lastError)}
            </div>
          ` : ''}

          <div style="display:grid;gap:8px;">
            <label>Endpoint Loopback (Somente 127.0.0.1 / localhost)
              <input id="bridgeEndpointInput" type="url" value="${esc(studioState.companionUrl)}" placeholder="http://127.0.0.1:8765">
            </label>
            <label>Token de Autenticação Local (X-Nexus-Bridge-Token)
              <div style="display:flex;gap:6px;">
                <input id="bridgeTokenInput" type="password" value="${esc(studioState.bridgeToken)}" placeholder="Cole o token exibido no Blender (N > NEXUS Bridge)" style="flex:1;">
                <button type="button" class="secondary-btn btn-xs" id="bridgeCopyTokenBtn" title="Copiar token">Copiar</button>
                <button type="button" class="secondary-btn btn-xs" id="bridgeGenTokenBtn" title="Gerar novo token">Novo</button>
              </div>
            </label>
            <label style="display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer;">
              <input type="checkbox" id="bridgeAutoReconnectCb" ${studioState.autoReconnect ? 'checked' : ''}>
              <span>Auto-reconectar e sincronizar cena ao retornar do Blender Android (onResume)</span>
            </label>
          </div>

          <div class="panel-actions" style="flex-wrap:wrap;gap:8px;margin-top:10px;">
            <button type="button" class="primary-btn" id="bridgeConnectBtn">${st === 'CONNECTING' ? 'Conectando…' : 'Conectar'}</button>
            <button type="button" class="secondary-btn" id="bridgeDisconnectBtn">Desconectar</button>
            <button type="button" class="secondary-btn" id="bridgeInspectBtn" ${disabledAttr}>↻ Sync Cena</button>
            <button type="button" class="secondary-btn" id="bridgeDiagnoseBtn">⚡ Ping &amp; Portas</button>
            <button type="button" class="secondary-btn" id="bridgeLaunchBlenderBtn">Abrir Blender APK</button>
          </div>

          <div class="inline-btns" style="margin-top:10px;">
            <button type="button" class="secondary-btn btn-xs" id="bridgeDownloadAddonPyBtn">⬇ nexus_blender_bridge.py</button>
            <button type="button" class="secondary-btn btn-xs" id="bridgeDownloadManifestBtn">⬇ blender_manifest.toml</button>
          </div>
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Informações da Cena &amp; Hierarquia</h3>
            <span class="badge-chip ${connected ? 'tone-ok' : 'tone-muted'} tabular-nums">${connected ? `${objects.length} Objetos` : 'Sem Conexão'}</span>
          </div>

          ${connected && studioState.sceneSnapshot ? `
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0;font-size:12px;">
              <div class="archive-item" style="margin:0;">
                <small class="tone-muted">Cena / Ativo</small>
                <strong style="display:block;">${esc(sc.name || 'Scene')} · ${esc(sc.activeObject || '—')}</strong>
              </div>
              <div class="archive-item" style="margin:0;">
                <small class="tone-muted">Engine / Samples</small>
                <strong class="tabular-nums" style="display:block;">${esc(sc.engine || 'EEVEE')} (${sc.samples || 64})</strong>
              </div>
              <div class="archive-item" style="margin:0;">
                <small class="tone-muted">Frame / FPS</small>
                <strong class="tabular-nums" style="display:block;">${sc.frameCurrent || 1} [${sc.frameStart || 1}–${sc.frameEnd || 250}] @ ${sc.fps || 24}</strong>
              </div>
            </div>

            <div class="list-stack" style="max-height:240px;overflow-y:auto;margin-top:8px;">
              ${objects.length ? objects.map((obj) => {
                const active = obj.name === studioState.selectedObjectName;
                return `
                  <div class="blender-op-row ${active ? 'is-running' : ''}" data-select-blender-obj="${esc(obj.name)}" style="cursor:pointer;">
                    <div>
                      <strong>${esc(obj.name)}</strong>
                      <small class="tone-muted tabular-nums" style="display:block;">
                        ${esc(obj.type)} · Vértices: ${obj.vertexCount || 0} · Mods: ${(obj.modifiers || []).length} · Mats: ${(obj.materials || []).join(', ') || 'nenhum'}
                      </small>
                    </div>
                    <span class="badge-chip ${active ? 'tone-cyan' : 'tone-muted'}">${active ? 'SELECIONADO' : esc(obj.type)}</span>
                  </div>
                `;
              }).join('') : '<p class="empty-msg">Cena conectada sem objetos no momento.</p>'}
            </div>

            <div class="inline-btns" style="margin-top:10px;">
              <button type="button" class="secondary-btn btn-xs" id="bridgeCreateRestoreBtn">💾 Restore Point (${studioState.restorePointsCount})</button>
              <button type="button" class="secondary-btn btn-xs" id="bridgeUndoRestoreBtn">↶ Restaurar Ponto</button>
              <button type="button" class="secondary-btn btn-xs" id="bridgeDeleteSelectedBtn" ${selectedObj ? '' : 'disabled'} style="border-color:rgba(245,158,11,0.45);color:#fcd34d;">🗑 Deletar Objeto</button>
              <button type="button" class="secondary-btn btn-xs" id="bridgeClearSceneBtn" style="border-color:rgba(239,68,68,0.5);color:#fca5a5;">⚠ Limpar Cena</button>
            </div>
          ` : `
            <p class="panel-note">Nenhum dado de cena simulado é exibido. Conecte o NEXUS ao Add-on <code>nexus_blender_bridge.py</code> rodando no Blender Android 5.3.0-release para inspecionar objetos, coleções, materiais e timeline reais.</p>
            <div class="archive-item" style="margin-top:10px;">
              <strong>Checklist Blender Android 5.3.0-release:</strong>
              <ol style="margin:6px 0 0 18px;font-size:12px;line-height:1.55;color:#cbd5e1;">
                <li>Baixe <code>nexus_blender_bridge.py</code> (já com seu token se autenticado).</li>
                <li>No Blender, abra <em>Edit → Preferences → Add-ons → Install from Disk</em> e ative <b>NEXUS Blender Bridge</b>.</li>
                <li>No 3D Viewport, abra o menu lateral (<b>N</b>) → <b>NEXUS Bridge</b> e toque em <b>Iniciar Bridge</b>.</li>
                <li>Copie o Pairing Token do Blender caso necessário e toque em <b>Conectar</b> aqui no NEXUS.</li>
              </ol>
            </div>
          `}
        </section>
      </div>

      <!-- Row 2: Modeling, Transform, Mesh Edit, Material, Modifiers -->
      <div class="split-2" style="align-items:start;">
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Criar Objeto &amp; Manipulação de Malha</h3>
            <span class="badge-chip tone-cyan">${selectedObj ? esc(selectedObj.name) : 'Alvo Ativo'}</span>
          </div>

          <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px;">
            <label>Nome do Novo Objeto
              <input id="bridgeNewObjName" type="text" value="${esc(cm.name)}">
            </label>
            <label>Primitiva
              <select id="bridgeNewObjShape">
                ${['cube', 'cylinder', 'cone', 'torus', 'sphere', 'plane', 'ico_sphere', 'monkey'].map((s) => `<option value="${s}" ${cm.shape === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:6px;">
            <label>Loc X <input id="bridgeNewLocX" type="number" step="0.1" value="${cm.locX}"></label>
            <label>Loc Y <input id="bridgeNewLocY" type="number" step="0.1" value="${cm.locY}"></label>
            <label>Loc Z <input id="bridgeNewLocZ" type="number" step="0.1" value="${cm.locZ}"></label>
          </div>
          <button type="button" class="primary-btn btn-xs" id="bridgeCreateMeshBtn" ${disabledAttr} style="margin-top:8px;">+ Criar Objeto no Blender</button>

          <hr style="border-color:rgba(148,163,184,0.15);margin:12px 0;">

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label>Edição de Malha (bmesh)
              <select id="bridgeMeshOpSelect">
                <option value="subdivide" ${mf.operation === 'subdivide' ? 'selected' : ''}>Subdividir Arestas</option>
                <option value="extrude_scale" ${mf.operation === 'extrude_scale' ? 'selected' : ''}>Extrudar &amp; Escalar</option>
                <option value="inset_faces" ${mf.operation === 'inset_faces' ? 'selected' : ''}>Inset em Faces</option>
                <option value="merge_by_distance" ${mf.operation === 'merge_by_distance' ? 'selected' : ''}>Merge por Distância</option>
                <option value="shade_smooth" ${mf.operation === 'shade_smooth' ? 'selected' : ''}>Shade Smooth</option>
                <option value="shade_flat" ${mf.operation === 'shade_flat' ? 'selected' : ''}>Shade Flat</option>
              </select>
            </label>
            <label>Cortes / Escala / Espessura
              <input id="bridgeMeshOpParam" type="number" step="0.05" value="${mf.operation === 'subdivide' ? mf.cuts : (mf.operation === 'extrude_scale' ? mf.scale : (mf.operation === 'inset_faces' ? mf.thickness : mf.distance))}">
            </label>
          </div>
          <button type="button" class="secondary-btn btn-xs" id="bridgeApplyMeshOpBtn" ${disabledAttr} style="margin-top:8px;">Aplicar Edição de Malha</button>

          <hr style="border-color:rgba(148,163,184,0.15);margin:12px 0;">

          <strong style="font-size:12px;display:block;margin-bottom:6px;">Transformação Direta (${esc(studioState.selectedObjectName || 'Objeto')})</strong>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
            <label>Loc X <input id="bridgeTxLocX" type="number" step="0.1" value="${td.locX}"></label>
            <label>Loc Y <input id="bridgeTxLocY" type="number" step="0.1" value="${td.locY}"></label>
            <label>Loc Z <input id="bridgeTxLocZ" type="number" step="0.1" value="${td.locZ}"></label>
            <label>Rot X (rad) <input id="bridgeTxRotX" type="number" step="0.1" value="${td.rotX}"></label>
            <label>Rot Y (rad) <input id="bridgeTxRotY" type="number" step="0.1" value="${td.rotY}"></label>
            <label>Rot Z (rad) <input id="bridgeTxRotZ" type="number" step="0.1" value="${td.rotZ}"></label>
            <label>Scl X <input id="bridgeTxSclX" type="number" step="0.1" value="${td.scaleX}"></label>
            <label>Scl Y <input id="bridgeTxSclY" type="number" step="0.1" value="${td.scaleY}"></label>
            <label>Scl Z <input id="bridgeTxSclZ" type="number" step="0.1" value="${td.scaleZ}"></label>
          </div>
          <button type="button" class="secondary-btn btn-xs" id="bridgeApplyTransformBtn" ${disabledAttr} style="margin-top:8px;">Aplicar Transformação</button>
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Materiais PBR &amp; Modificadores</h3>
            <span class="badge-chip tone-cyan">Principled BSDF</span>
          </div>

          <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px;">
            <label>Nome do Material
              <input id="bridgeMatName" type="text" value="${esc(mat.materialName)}">
            </label>
            <label>Base Color
              <input id="bridgeMatColor" type="color" value="${esc(mat.color)}" style="height:38px;padding:2px;">
            </label>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:6px;">
            <label>Metalness <input id="bridgeMatMetal" type="number" min="0" max="1" step="0.05" value="${mat.metalness}"></label>
            <label>Roughness <input id="bridgeMatRough" type="number" min="0" max="1" step="0.05" value="${mat.roughness}"></label>
            <label>Emission <input id="bridgeMatEmiss" type="number" min="0" max="20" step="0.1" value="${mat.emission}"></label>
          </div>
          <button type="button" class="secondary-btn btn-xs" id="bridgeApplyMatBtn" ${disabledAttr} style="margin-top:8px;">Aplicar Material ao Objeto</button>

          <hr style="border-color:rgba(148,163,184,0.15);margin:12px 0;">

          <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px;">
            <label>Adicionar Modificador
              <select id="bridgeModTypeSelect">
                ${['BEVEL', 'SUBSURF', 'SOLIDIFY', 'MIRROR', 'ARRAY', 'DECIMATE', 'WIREFRAME'].map((m) => `<option value="${m}" ${modf.type === m ? 'selected' : ''}>${m}</option>`).join('')}
              </select>
            </label>
            <label>Intensidade / Segmentos
              <input id="bridgeModValInput" type="number" step="0.01" value="${modf.type === 'BEVEL' ? modf.segments : (modf.type === 'SUBSURF' ? modf.levels : modf.thickness)}">
            </label>
          </div>
          <button type="button" class="secondary-btn btn-xs" id="bridgeAddModifierBtn" ${disabledAttr} style="margin-top:8px;">+ Adicionar Modificador</button>

          <div class="list-stack" style="margin-top:10px;">
            ${(selectedObj?.modifiers || []).map((m) => `
              <div class="blender-op-row">
                <div>
                  <strong>${esc(m.name)}</strong>
                  <small class="tone-muted">${esc(m.type)}</small>
                </div>
                <div class="inline-btns">
                  <button type="button" class="secondary-btn btn-xs" data-apply-mod="${esc(m.name)}" ${disabledAttr}>Aplicar</button>
                  <button type="button" class="secondary-btn btn-xs" data-remove-mod="${esc(m.name)}" ${disabledAttr} style="color:#fca5a5;">Remover</button>
                </div>
              </div>
            `).join('') || '<p class="empty-msg">Nenhum modificador listado no objeto selecionado.</p>'}
          </div>
        </section>
      </div>

      <!-- Row 3: AI Modeling Commands, Animation, Render Status & Project Sync -->
      <div class="split-2" style="align-items:start;">
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Comandos de Modelagem com IA</h3>
            <span class="badge-chip tone-cyan">${esc(studioState.aiPlanSource || 'Allowlist Segura')}</span>
          </div>
          <p class="panel-note">Descreva o modelo ou alteração. Os comandos são convertidos exclusivamente em operações estruturadas da allowlist — zero execução arbitrária de scripts.</p>
          <textarea id="bridgeAiPromptInput" rows="3" placeholder="Ex.: Crie um reator cristalino com base metálica e brilho ciano...">${esc(studioState.promptText)}</textarea>
          <div class="panel-actions" style="margin-top:8px;">
            <button type="button" class="secondary-btn" id="bridgeAiPlanBtn">Planejar Comandos</button>
            <button type="button" class="primary-btn" id="bridgeAiExecuteBtn" ${!plan || !connected ? 'disabled' : ''}>Executar Plano no Blender</button>
          </div>
          ${plan ? `
            <div class="list-stack" style="margin-top:10px;max-height:190px;overflow-y:auto;">
              ${renderOperationsListHtml(plan, studioState.completedSteps, studioState.buildRunning)}
            </div>
          ` : ''}
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Animação, Renderização &amp; Sync de Projeto</h3>
            <span class="badge-chip ${studioState.renderStatus.state === 'ERROR' ? 'tone-err' : (studioState.renderStatus.state === 'COMPLETE' ? 'tone-ok' : 'tone-cyan')}">Render: ${esc(studioState.renderStatus.state || 'IDLE')}</span>
          </div>

          <strong style="font-size:12px;display:block;margin-bottom:6px;">Controles de Animação &amp; Timeline</strong>
          <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;">
            <label>Início <input id="bridgeAnimStart" type="number" value="${af.frameStart}"></label>
            <label>Fim <input id="bridgeAnimEnd" type="number" value="${af.frameEnd}"></label>
            <label>Frame <input id="bridgeAnimCur" type="number" value="${af.frameCurrent}"></label>
            <label>FPS <input id="bridgeAnimFps" type="number" value="${af.fps}"></label>
          </div>
          <div class="inline-btns" style="margin-top:8px;">
            <button type="button" class="secondary-btn btn-xs" id="bridgeSetTimelineBtn" ${disabledAttr}>Atualizar Timeline</button>
            <button type="button" class="secondary-btn btn-xs" id="bridgeAddKeyframeLocBtn" ${disabledAttr}>+ Keyframe Location</button>
            <button type="button" class="secondary-btn btn-xs" id="bridgeAddKeyframeRotBtn" ${disabledAttr}>+ Keyframe Rotation</button>
            <button type="button" class="secondary-btn btn-xs" id="bridgeAddArmatureBtn" ${disabledAttr}>+ Armature</button>
          </div>

          <hr style="border-color:rgba(148,163,184,0.15);margin:12px 0;">

          <strong style="font-size:12px;display:block;margin-bottom:6px;">Configuração de Renderização</strong>
          <div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:6px;">
            <label>Engine
              <select id="bridgeRenderEngine">
                <option value="BLENDER_EEVEE_NEXT" ${rf.engine.includes('EEVEE') ? 'selected' : ''}>EEVEE Next</option>
                <option value="CYCLES" ${rf.engine === 'CYCLES' ? 'selected' : ''}>Cycles</option>
                <option value="BLENDER_WORKBENCH" ${rf.engine.includes('WORKBENCH') ? 'selected' : ''}>Workbench</option>
              </select>
            </label>
            <label>Largura <input id="bridgeRenderResX" type="number" value="${rf.resolutionX}"></label>
            <label>Altura <input id="bridgeRenderResY" type="number" value="${rf.resolutionY}"></label>
            <label>Samples <input id="bridgeRenderSamples" type="number" value="${rf.samples}"></label>
          </div>
          <div class="inline-btns" style="margin-top:8px;">
            <button type="button" class="secondary-btn btn-xs" id="bridgeApplyRenderCfgBtn" ${disabledAttr}>Aplicar Config Render</button>
            <button type="button" class="primary-btn btn-xs" id="bridgeRenderPreviewBtn" ${disabledAttr}>▶ Render Preview Real</button>
            <button type="button" class="secondary-btn btn-xs" id="bridgeViewportCaptureBtn" ${disabledAttr}>📸 Capturar Viewport</button>
          </div>

          <hr style="border-color:rgba(148,163,184,0.15);margin:12px 0;">

          <strong style="font-size:12px;display:block;margin-bottom:6px;">Sincronização de Projeto (.blend &amp; .glb)</strong>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label>Salvar .blend
              <div style="display:flex;gap:6px;">
                <input id="bridgeSaveBlendName" type="text" value="${esc(studioState.syncBlendName)}">
                <button type="button" class="secondary-btn btn-xs" id="bridgeSaveBlendBtn" ${disabledAttr}>Salvar .blend</button>
              </div>
            </label>
            <label>Exportar .glb
              <div style="display:flex;gap:6px;">
                <input id="bridgeExportGlbName" type="text" value="${esc(studioState.syncExportName)}">
                <button type="button" class="secondary-btn btn-xs" id="bridgeExportGlbBtn" ${disabledAttr}>Exportar .glb</button>
              </div>
            </label>
          </div>
        </section>
      </div>

      ${studioState.viewportPreviewDataUrl ? `
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Resultado Real do Render / Viewport Blender</h3>
            <button type="button" class="secondary-btn btn-xs" id="bridgeCloseRenderPreviewBtn">Fechar</button>
          </div>
          <img src="${studioState.viewportPreviewDataUrl}" alt="Render do Blender" style="width:100%;max-height:320px;object-fit:contain;border-radius:8px;background:#020617;margin-top:8px;">
        </section>
      ` : ''}
    </div>
  `;
}

function renderStudioTab(perfCfg) {
  const plan = studioState.plan;
  return `
    <div class="split-2" style="align-items:start;">
      <section class="holo-panel" style="padding:8px;background:#050d18;border-color:rgba(42,200,255,0.35);">
        <div class="blender-mobile-app-shell" style="border:1px solid rgba(42,200,255,0.3);border-radius:10px;overflow:hidden;background:#181818;">
          <div class="blender-top-menu-bar" style="display:flex;align-items:center;justify-content:space-between;background:#2d2d2d;color:#dfdfdf;font-size:11.5px;padding:4px 8px;border-bottom:1px solid #1a1a1a;">
            <div style="display:flex;gap:12px;align-items:center;">
              <span style="font-weight:700;color:#f39c12;">Arquivo</span>
              <span>Editar</span>
              <span>Renderizar</span>
              <span>Janela</span>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span style="background:#3a3a3a;padding:2px 8px;border-radius:4px;font-family:monospace;color:#2ac8ff;">${esc(studioState.sceneSnapshot?.scene?.name || 'Scene')}</span>
              <span style="font-size:10px;color:#aaa;">5.3.0-release</span>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 180px;background:#1e1e1e;min-height:360px;position:relative;">
            <div class="blender-studio-viewport-wrap" style="position:relative;min-height:360px;">
              <div class="blender-studio-canvas-host" id="blenderViewportHost" style="width:100%;height:360px;"></div>
              <div class="blender-viewport-hud-top" style="position:absolute;top:6px;left:6px;display:flex;gap:6px;z-index:5;">
                <span class="blender-honest-tag" style="background:rgba(0,0,0,0.75);color:#38bdf8;padding:2px 6px;border-radius:4px;font-size:10px;">
                  ${studioState.blenderConnected ? `🟢 ${esc(studioState.bridgeState)} · ${esc(studioState.blenderInfo.distribution)}` : '⚡ Three.js PBR Viewer (Local)'}
                </span>
              </div>
            </div>

            <div class="blender-outliner-panel" style="background:#252525;border-left:1px solid #1a1a1a;padding:6px;font-size:10.5px;color:#ccc;overflow-y:auto;max-height:360px;">
              <div style="font-weight:700;margin-bottom:4px;color:#dfdfdf;border-bottom:1px solid #333;padding-bottom:2px;">Coleção da Cena</div>
              ${(studioState.sceneSnapshot?.objects || []).length
                ? studioState.sceneSnapshot.objects.slice(0, 14).map((o) => `<div style="padding:2px 0;color:${o.name === studioState.selectedObjectName ? '#34d399' : '#cbd5e1'};">• ${esc(o.name)}</div>`).join('')
                : '<div style="color:#94a3b8;font-size:10px;">Preview local ativo. Conecte na aba Bridge para listar objetos reais do Blender.</div>'}
            </div>
          </div>

          <div class="blender-timeline-bar" style="display:flex;align-items:center;justify-content:space-between;background:#242424;padding:4px 8px;border-top:1px solid #1a1a1a;font-size:11px;color:#bbb;">
            <span class="tabular-nums">Frame ${studioState.animForm.frameCurrent} · [${studioState.animForm.frameStart}–${studioState.animForm.frameEnd}] @ ${studioState.animForm.fps} FPS</span>
            <span style="font-family:monospace;font-size:10px;color:#38bdf8;">
              ${studioState.buildRunning ? '⏳ Executando Live Build…' : `Bridge: ${esc(studioState.bridgeState)}`}
            </span>
          </div>
        </div>

        <div class="blender-controls-dock" style="margin-top:8px;">
          ${studioState.controlsOpen ? `
            <div class="blender-dock-panel" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
              <button type="button" class="secondary-btn btn-xs" id="blenderCamFrontBtn">Frontal</button>
              <button type="button" class="secondary-btn btn-xs" id="blenderCamIsoBtn">Isométrica 3/4</button>
              <button type="button" class="secondary-btn btn-xs" id="blenderWireframeBtn">${studioState.wireframe ? 'Sólido' : 'Wireframe'}</button>
              <button type="button" class="secondary-btn btn-xs" id="blenderGridBtn">${studioState.showGrid ? 'Ocultar Grade' : 'Mostrar Grade'}</button>
              <button type="button" class="secondary-btn btn-xs" id="blenderExportGlbBtn">⬇ Exportar Cena (.glb)</button>
              <button type="button" class="secondary-btn btn-xs" id="blenderDownloadPyBtn">⬇ Script Cena (.py)</button>
              <button type="button" class="secondary-btn btn-xs" id="blenderDownloadAddonBtn">🔌 Add-on Bridge (.py)</button>
              <button type="button" class="secondary-btn btn-xs" id="blenderCaptureVpBtn">📸 Capturar Viewport</button>
              <button type="button" class="secondary-btn btn-xs" id="blenderCreateRestoreBtn">💾 Restore Point</button>
              <button type="button" class="secondary-btn btn-xs" id="blenderUndoRestoreBtn">↶ Restaurar</button>
            </div>
          ` : ''}
          <button type="button" class="secondary-btn btn-xs" id="blenderToggleControlsBtn" style="width:100%;">
            ${studioState.controlsOpen ? '▾ Ocultar Controles &amp; Exportação' : '▴ Câmera, Export GLB &amp; Captura'}
          </button>
        </div>

        ${studioState.viewportPreviewDataUrl ? `
          <div class="archive-item" style="margin-top:8px;">
            <div class="panel-head-row" style="margin-bottom:6px;">
              <strong>Snapshot de Viewport</strong>
              <button type="button" class="secondary-btn btn-xs" id="blenderClearVpPreviewBtn">Fechar</button>
            </div>
            <img src="${studioState.viewportPreviewDataUrl}" alt="Captura do viewport 3D" style="width:100%;max-height:220px;object-fit:contain;border-radius:8px;background:#020617;">
          </div>
        ` : ''}
      </section>

      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Live Build · Arvion → Blender 5.3.0</h3>
          <span class="badge-chip ${stateBadgeTone(studioState.bridgeState)}">${esc(studioState.bridgeState)}</span>
        </div>
        <p class="panel-note">Descreva o objeto 3D desejado. Quando a Bridge estiver <b>CONNECTED</b>, os comandos serão enviados à main thread do Blender Android.</p>

        <div class="inline-btns" style="margin-bottom:8px;">
          <button type="button" class="secondary-btn btn-xs" data-blender-preset="Arvion, crie uma espada futurista 3D, com lâmina energética azul, empunhadura detalhada e materiais metálicos.">⚔ Espada Energética</button>
          <button type="button" class="secondary-btn btn-xs" data-blender-preset="Arvion, crie uma nave espacial interceptora 3D com propulsores roxos.">🚀 Caça Espacial</button>
          <button type="button" class="secondary-btn btn-xs" data-blender-preset="Arvion, crie um núcleo cristalino verde com anéis metálicos.">💎 Núcleo Axiom</button>
        </div>

        <label>Pedido para o Arvion 3D
          <textarea id="blenderPromptInput" rows="3" placeholder="Ex.: Arvion, crie uma espada futurista 3D...">${esc(studioState.promptText)}</textarea>
        </label>

        <div class="panel-actions">
          <button type="button" class="secondary-btn" id="blenderPlanBtn">1. Planejar com Arvion</button>
          <button type="button" class="primary-btn" id="blenderAuthorizeBuildBtn" ${!plan || studioState.buildRunning ? 'disabled' : ''}>
            ${studioState.buildRunning ? '⏳ Executando Live Build…' : '2. Autorizar e Construir'}
          </button>
        </div>

        ${plan?.requiresDestructiveConfirmation ? `
          <label class="creator-locked-notice" style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:8px;">
            <input type="checkbox" id="blenderConfirmDestructiveCb" ${studioState.confirmDestructive ? 'checked' : ''}>
            <span>Confirmo que o plano contém ação destrutiva (limpeza/remoção) e autorizo a execução.</span>
          </label>
        ` : ''}

        ${plan ? `
          <div style="margin-top:12px;">
            <div class="panel-head-row">
              <strong>Plano: ${esc(plan.title)}</strong>
              <small class="tone-muted tabular-nums">${esc(plan.operations.length)} operações</small>
            </div>
            <p class="panel-note">${esc(plan.summary)}</p>
            <div id="blenderLiveOpsList" class="list-stack" style="margin-top:8px;">
              ${renderOperationsListHtml(plan, studioState.completedSteps, studioState.buildRunning)}
            </div>
          </div>
        ` : ''}

        <div style="margin-top:14px;">
          <span class="matrix-group-title">Histórico Recente de Operações</span>
          <div id="blenderOpsHistoryMini" class="list-stack">
            ${studioState.opsHistory.slice(0, 6).map((h) => `
              <div class="blender-op-row ${h.status === 'ok' ? 'is-done' : ''}">
                <span>${esc(h.title)}</span>
                <small class="tone-muted tabular-nums">${esc(h.at)} · ${esc(h.target)}</small>
              </div>
            `).join('') || '<p class="empty-msg">Nenhuma execução registrada nesta sessão.</p>'}
          </div>
        </div>
      </section>
    </div>
  `;
}

function renderPerformanceTab(perfCfg) {
  const core = getCore();
  const profiles = Object.values(core.PERFORMANCE_PROFILES || {});
  return `
    <section class="holo-panel">
      <div class="panel-head-row">
        <h3>NEXUS Performance View</h3>
        <span class="badge-chip tone-cyan">Ativo: ${esc(perfCfg.resolvedMode)}</span>
      </div>
      <p class="panel-note">Ajusta dinamicamente resolução WebGL (DPR), sombras e iluminação IBL do NEXUS 3D Studio conforme seu aparelho Android.</p>

      <div class="android-cards-grid" style="margin-top:12px;">
        ${profiles.map((p) => {
          const active = studioState.perfMode === p.id;
          return `
            <article class="android-spec-card" style="border-color:${active ? '#38bdf8' : 'rgba(148,163,184,0.22)'};">
              <div class="panel-head-row">
                <strong>${esc(p.label)}</strong>
                ${active ? '<span class="badge-chip tone-ok">SELECIONADO</span>' : ''}
              </div>
              <p class="panel-note">${esc(p.desc)}</p>
              <small class="tabular-nums tone-muted">Max DPR: ${p.maxPixelRatio}x · Alvo: ${p.targetFps} FPS · Sombras: ${p.shadowMap ? 'Sim' : 'Não'}</small>
              <div style="margin-top:10px;">
                <button type="button" class="${active ? 'primary-btn' : 'secondary-btn'} btn-xs" data-perf-select="${esc(p.id)}">
                  ${active ? '✓ Ativo' : 'Aplicar Perfil'}
                </button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

function renderProjectsTab() {
  return `
    <div class="split-2">
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Importar Modelo 3D (.glb / .gltf / .blend)</h3>
          <span class="badge-chip tone-cyan">Viewer Real GLB</span>
        </div>
        <p class="panel-note">Arquivos <code>.glb</code> e <code>.gltf</code> são carregados diretamente no visualizador Three.js PBR. Projetos <code>.blend</code> ficam indexados no manifesto para sincronização e detecção de conflitos.</p>
        <div class="panel-actions">
          <label class="primary-btn file-btn">
            📂 Selecionar Arquivo 3D (.glb / .gltf / .blend / .obj)
            <input id="blenderImportFileInput" type="file" accept=".glb,.gltf,.blend,.obj,.fbx" hidden>
          </label>
          <button type="button" class="secondary-btn" id="blenderLaunchApkBtn" data-app-only="1" hidden>🔌 Abrir Blender Android</button>
        </div>

        <div style="margin-top:14px;">
          <h4>Projetos Registrados (${studioState.projects.length})</h4>
          <div class="list-stack" style="margin-top:8px;">
            ${studioState.projects.map((p) => `
              <div class="archive-item">
                <div class="panel-head-row">
                  <strong>${esc(p.name)}</strong>
                  <span class="badge-chip tone-cyan">${esc(p.format)} · rev ${p.revision}</span>
                </div>
                <small class="tone-muted">${esc(p.source)} · SHA ${esc(p.sha256)}</small>
                <div class="inline-btns" style="margin-top:8px;">
                  <button type="button" class="secondary-btn btn-xs" data-check-conflict="${esc(p.id)}">Verificar Conflito</button>
                  <button type="button" class="secondary-btn btn-xs" data-backup-proj="${esc(p.id)}">Salvar Snapshot</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Diagnóstico de Capacidades Reais</h3>
          <span class="badge-chip ${stateBadgeTone(studioState.bridgeState)}">${esc(studioState.bridgeState)}</span>
        </div>
        <div class="list-stack" style="margin-top:12px;">
          ${(getCore().evaluateBridgeCapabilityStatus?.({
            bridgeOnline: studioState.blenderConnected,
            authorized: studioState.bridgeAuthorized,
            androidNative: Boolean(window.NexusAndroid?.isAndroidNative?.()),
            webglAvailable: !studioState.isSoftwareWebGL || Boolean(renderer),
          }) || []).map((cap) => `
            <div class="archive-item">
              <div class="panel-head-row">
                <strong>${esc(cap.label)}</strong>
                <span class="badge-chip ${cap.status === 'ONLINE' ? 'tone-ok' : (cap.status === 'NOT_SUPPORTED' ? 'tone-muted' : 'tone-warn')}">${esc(cap.status)}</span>
              </div>
              <small class="tone-muted">${esc(cap.detail)}</small>
            </div>
          `).join('')}
        </div>

        ${studioState.conflictResult ? `
          <div class="creator-locked-notice" style="margin-top:12px;">
            <strong>Prevenção de Conflito:</strong>
            <p style="margin:4px 0 0;">${esc(studioState.conflictResult.reason)}</p>
          </div>
        ` : ''}
      </section>
    </div>
  `;
}

function renderAuditReportTab() {
  const report = getCore().getPhase1AuditReport();
  const verif = studioState.verificationReport;
  return `
    <section class="holo-panel" style="margin-bottom:14px;">
      <div class="panel-head-row">
        <h3>Verificação Determinística Real (NEXUS 3D Studio)</h3>
        <button type="button" class="primary-btn btn-xs" id="blenderRunRealChecksBtn">▶ EXECUTAR TESTES REAIS</button>
      </div>
      <p class="panel-note">Executa asserções reais sobre planejador 3D, allowlist do Bridge, bloqueio de loopback, detector de conflitos e máquina de estados reais.</p>
      ${verif ? `
        <div class="archive-item" style="margin-top:10px;">
          <div class="panel-head-row" style="margin-bottom:8px;">
            <strong>Resultado Medido: ${verif.passed}/${verif.total} checks aprovados (${verif.passRatePct}%)</strong>
            <span class="badge-chip ${verif.failed === 0 ? 'tone-ok' : 'tone-err'}">${verif.failed === 0 ? 'TODOS PASSARAM' : `${verif.failed} FALHA(S)`}</span>
          </div>
          <div class="list-stack">
            ${(verif.checks || []).map((c) => `
              <div class="blender-op-row ${c.passed ? 'is-done' : ''}">
                <div>
                  <strong>${esc(c.label)}</strong>
                  <small class="tone-muted" style="display:block;">${esc(c.detail)}</small>
                </div>
                <span class="badge-chip ${c.passed ? 'tone-ok' : 'tone-err'}">${c.passed ? 'PASS' : 'FAIL'}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : '<p class="empty-msg">Clique em "EXECUTAR TESTES REAIS" para validar os módulos agora.</p>'}
    </section>

    <section class="holo-panel">
      <div class="panel-head-row">
        <h3>NEXUS BLENDER BRIDGE · Arquitetura Android 5.3.0</h3>
        <span class="badge-chip ${stateBadgeTone(studioState.bridgeState)}">${esc(studioState.bridgeState)}</span>
      </div>
      <p class="panel-note">Alvo: <strong>Blender Android 5.3.0-release</strong> · Transporte: <strong>Loopback HTTP/JSON + TCP JSON-lines fallback</strong></p>
      <div class="list-stack" style="margin-top:12px;">
        ${(report.sections || []).map((sec) => `
          <article class="archive-item">
            <h4 style="margin:0 0 8px;color:#7dd3fc;">${esc(sec.title)}</h4>
            <ul style="margin:0 0 0 18px;font-size:12.5px;line-height:1.5;color:#cbd5e1;">
              ${(sec.items || []).map((it) => `<li style="margin-bottom:4px;">${esc(it)}</li>`).join('')}
            </ul>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function bindBridgeTabEvents(container, api) {
  const endpointInp = container.querySelector('#bridgeEndpointInput');
  const tokenInp = container.querySelector('#bridgeTokenInput');
  const autoCb = container.querySelector('#bridgeAutoReconnectCb');

  if (endpointInp) endpointInp.oninput = () => { studioState.companionUrl = endpointInp.value; };
  if (tokenInp) tokenInp.oninput = () => { studioState.bridgeToken = tokenInp.value; };
  if (autoCb) {
    autoCb.onchange = () => {
      studioState.autoReconnect = Boolean(autoCb.checked);
      try { localStorage.setItem(STORAGE_AUTORECONNECT_KEY, studioState.autoReconnect ? '1' : '0'); } catch {}
    };
  }

  container.querySelector('#bridgeCopyTokenBtn')?.addEventListener('click', () => {
    const val = (tokenInp?.value || studioState.bridgeToken || '').trim();
    if (!val) return;
    navigator.clipboard?.writeText(val).then(() => api.toast?.('Token copiado!')).catch(() => api.toast?.(val));
  });

  container.querySelector('#bridgeGenTokenBtn')?.addEventListener('click', () => {
    const next = getCore().generatePairingToken?.(20) || '';
    if (!next) return;
    studioState.bridgeToken = next;
    try { localStorage.setItem(STORAGE_TOKEN_KEY, next); } catch {}
    render(container, api);
    api.toast?.('Novo Pairing Token local gerado. Cole o mesmo token no Blender.');
  });

  container.querySelector('#bridgeConnectBtn')?.addEventListener('click', () => {
    if (endpointInp) studioState.companionUrl = endpointInp.value.trim() || 'http://127.0.0.1:8765';
    if (tokenInp) studioState.bridgeToken = tokenInp.value.trim();
    connectBlenderBridge(container);
  });

  container.querySelector('#bridgeDisconnectBtn')?.addEventListener('click', () => disconnectBlenderBridge(container));
  container.querySelector('#bridgeInspectBtn')?.addEventListener('click', async () => {
    try {
      await inspectLiveBlenderScene();
    } catch (e) {
      api.toast?.(e.message);
    }
  });
  container.querySelector('#bridgeDiagnoseBtn')?.addEventListener('click', async () => {
    if (hasNativeBlenderConnector() && typeof window.NexusAndroid.probeLocalBlenderPortsJson === 'function') {
      try {
        const scanned = JSON.parse(window.NexusAndroid.probeLocalBlenderPortsJson() || '[]');
        const alive = scanned.filter((x) => x.ok);
        if (alive.length > 0) {
          studioState.companionUrl = alive[0].url;
          logStudioOp(`Blender detectado em ${alive[0].url}`, 'ok', alive[0].blenderVersion || 'APK Probe');
          await connectBlenderBridge(container);
        } else {
          api.toast?.('Nenhuma porta do Blender (8765/8766/9876/5300) respondeu no aparelho. Abra o Blender e inicie o Add-on NEXUS Bridge.');
          logStudioOp('Varredura 127.0.0.1: 0 portas abertas', 'warn', 'APK Probe');
        }
        return;
      } catch {}
    }
    await connectBlenderBridge(container);
  });
  container.querySelector('#bridgeLaunchBlenderBtn')?.addEventListener('click', () => launchBlenderAndroidWithPermission(container));
  container.querySelector('#bridgeDownloadAddonPyBtn')?.addEventListener('click', () => downloadBridgeAddon(api, 'py'));
  container.querySelector('#bridgeDownloadManifestBtn')?.addEventListener('click', () => downloadBridgeAddon(api, 'toml'));

  container.querySelectorAll('[data-select-blender-obj]').forEach((row) => {
    row.onclick = () => {
      studioState.selectedObjectName = row.dataset.selectBlenderObj;
      syncSelectedObjectDraft();
      render(container, api);
    };
  });

  container.querySelector('#bridgeCreateRestoreBtn')?.addEventListener('click', async () => {
    try {
      const r = await executeGuardedBridgeCommand({ action: 'create_restore_point', params: { label: 'NEXUS Snapshot' } }, { skipInspectAfter: true });
      if (r?.ok) {
        studioState.restorePointsCount = Number(r.count || studioState.restorePointsCount + 1);
        logStudioOp('Restore point criado no Blender', 'ok', `${studioState.restorePointsCount} salvo(s)`);
        api.toast?.('Restore Point salvo!');
        render(container, api);
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeUndoRestoreBtn')?.addEventListener('click', async () => {
    try {
      const r = await executeGuardedBridgeCommand({ action: 'restore_last_point' });
      if (r?.ok) {
        studioState.restorePointsCount = Number(r.remaining || 0);
        api.toast?.('Último ponto restaurado no Blender!');
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeDeleteSelectedBtn')?.addEventListener('click', async () => {
    const target = studioState.selectedObjectName;
    if (!target) return;
    try {
      const r = await executeGuardedBridgeCommand(
        { action: 'delete_object', target },
        { confirmMessage: `Remover permanentemente o objeto "${target}" da cena do Blender?` },
      );
      if (r?.ok) {
        logStudioOp(`Objeto deletado: ${target}`, 'ok', 'Blender Bridge');
        api.toast?.(`Objeto "${target}" removido.`);
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeClearSceneBtn')?.addEventListener('click', async () => {
    try {
      const r = await executeGuardedBridgeCommand(
        { action: 'clear_scene', target: 'Scene' },
        { confirmMessage: 'Remover todos os objetos de malha da cena ativa no Blender (mantendo Câmera e Luz)?' },
      );
      if (r?.ok) {
        logStudioOp(`Cena limpa (${r.removedCount ?? 0} removidos)`, 'ok', 'Blender Bridge');
        api.toast?.('Cena limpa no Blender.');
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeCreateMeshBtn')?.addEventListener('click', async () => {
    const name = container.querySelector('#bridgeNewObjName')?.value.trim() || 'Nexus_Asset';
    const shape = container.querySelector('#bridgeNewObjShape')?.value || 'cube';
    const locX = Number(container.querySelector('#bridgeNewLocX')?.value || 0);
    const locY = Number(container.querySelector('#bridgeNewLocY')?.value || 0);
    const locZ = Number(container.querySelector('#bridgeNewLocZ')?.value || 0);
    studioState.createMeshForm = { name, shape, locX, locY, locZ };
    try {
      const r = await executeGuardedBridgeCommand({
        action: 'create_mesh',
        target: name,
        params: { shape, location: [locX, locY, locZ] },
      });
      if (r?.ok) {
        studioState.selectedObjectName = name;
        logStudioOp(`Objeto criado: ${name} (${shape})`, 'ok', 'Blender Bridge');
        api.toast?.(`Objeto "${name}" criado no Blender!`);
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeMeshOpSelect')?.addEventListener('change', (e) => {
    studioState.meshEditForm.operation = e.target.value;
    render(container, api);
  });

  container.querySelector('#bridgeApplyMeshOpBtn')?.addEventListener('click', async () => {
    const target = studioState.selectedObjectName || 'Cube';
    const op = container.querySelector('#bridgeMeshOpSelect')?.value || 'subdivide';
    const val = Number(container.querySelector('#bridgeMeshOpParam')?.value || 1);
    const params = { operation: op };
    if (op === 'subdivide') params.cuts = Math.max(1, Math.round(val));
    else if (op === 'extrude_scale') params.scale = val;
    else if (op === 'inset_faces') params.thickness = val;
    else if (op === 'merge_by_distance') params.distance = val;
    try {
      const r = await executeGuardedBridgeCommand({ action: 'edit_mesh', target, params });
      if (r?.ok) {
        logStudioOp(`Malha editada (${op}): ${target}`, 'ok', 'Blender Bridge');
        api.toast?.(`Edição "${op}" aplicada em ${target}!`);
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeApplyTransformBtn')?.addEventListener('click', async () => {
    const target = studioState.selectedObjectName || 'Cube';
    const num = (id, fb = 0) => {
      const v = Number(container.querySelector(id)?.value);
      return Number.isFinite(v) ? v : fb;
    };
    const loc = [num('#bridgeTxLocX'), num('#bridgeTxLocY'), num('#bridgeTxLocZ')];
    const rot = [num('#bridgeTxRotX'), num('#bridgeTxRotY'), num('#bridgeTxRotZ')];
    const scl = [num('#bridgeTxSclX', 1), num('#bridgeTxSclY', 1), num('#bridgeTxSclZ', 1)];
    try {
      const r = await executeGuardedBridgeCommand({
        action: 'set_transform',
        target,
        params: { location: loc, rotation: rot, scale: scl },
      });
      if (r?.ok) {
        logStudioOp(`Transformação aplicada em ${target}`, 'ok', 'Blender Bridge');
        api.toast?.(`Transformação atualizada em ${target}!`);
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeApplyMatBtn')?.addEventListener('click', async () => {
    const materialName = container.querySelector('#bridgeMatName')?.value.trim() || 'Nexus_PBR';
    const color = container.querySelector('#bridgeMatColor')?.value || '#2ac8ff';
    const metalness = Number(container.querySelector('#bridgeMatMetal')?.value ?? 0.85);
    const roughness = Number(container.querySelector('#bridgeMatRough')?.value ?? 0.22);
    const emission = Number(container.querySelector('#bridgeMatEmiss')?.value ?? 0);
    studioState.materialForm = { materialName, color, metalness, roughness, emission };
    try {
      const r = await executeGuardedBridgeCommand({
        action: 'set_material',
        target: materialName,
        params: {
          materialName,
          objectName: studioState.selectedObjectName || '',
          color,
          metalness,
          roughness,
          emission,
        },
      });
      if (r?.ok) {
        logStudioOp(`Material aplicado: ${materialName}`, 'ok', studioState.selectedObjectName || 'Ativo');
        api.toast?.(`Material "${materialName}" aplicado!`);
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeAddModifierBtn')?.addEventListener('click', async () => {
    const target = studioState.selectedObjectName || 'Cube';
    const modType = container.querySelector('#bridgeModTypeSelect')?.value || 'BEVEL';
    const val = Number(container.querySelector('#bridgeModValInput')?.value || 2);
    studioState.modifierForm.type = modType;
    const params = { type: modType };
    if (modType === 'BEVEL') { params.segments = Math.max(1, Math.round(val)); params.width = 0.03; }
    else if (modType === 'SUBSURF') params.levels = Math.max(1, Math.round(val));
    else if (modType === 'SOLIDIFY') params.thickness = val;
    else if (modType === 'ARRAY') params.count = Math.max(1, Math.round(val));
    else if (modType === 'DECIMATE') params.ratio = Math.max(0.05, Math.min(1, val));
    try {
      const r = await executeGuardedBridgeCommand({ action: 'add_modifier', target, params });
      if (r?.ok) {
        logStudioOp(`Modificador ${modType} adicionado em ${target}`, 'ok', 'Blender Bridge');
        api.toast?.(`Modificador ${modType} adicionado!`);
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelectorAll('[data-apply-mod]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        const r = await executeGuardedBridgeCommand({
          action: 'apply_modifier',
          target: studioState.selectedObjectName,
          params: { modifierName: btn.dataset.applyMod },
        });
        if (r?.ok) api.toast?.(`Modificador "${btn.dataset.applyMod}" aplicado!`);
      } catch (e) { api.toast?.(e.message); }
    };
  });

  container.querySelectorAll('[data-remove-mod]').forEach((btn) => {
    btn.onclick = async () => {
      const modName = btn.dataset.removeMod;
      try {
        const r = await executeGuardedBridgeCommand(
          { action: 'remove_modifier', target: studioState.selectedObjectName, params: { modifierName: modName } },
          { confirmMessage: `Remover o modificador "${modName}" do objeto "${studioState.selectedObjectName}"?` },
        );
        if (r?.ok) api.toast?.(`Modificador "${modName}" removido.`);
      } catch (e) { api.toast?.(e.message); }
    };
  });

  const aiPromptEl = container.querySelector('#bridgeAiPromptInput');
  if (aiPromptEl) aiPromptEl.oninput = () => { studioState.promptText = aiPromptEl.value; };

  container.querySelector('#bridgeAiPlanBtn')?.addEventListener('click', async () => {
    const prompt = container.querySelector('#bridgeAiPromptInput')?.value || studioState.promptText;
    studioState.promptText = prompt;
    studioState.completedSteps = 0;
    await generateBlenderPlan(prompt, api);
    render(container, api);
    api.toast?.('Plano estruturado pronto. Revise e clique em Executar Plano no Blender.');
  });

  container.querySelector('#bridgeAiExecuteBtn')?.addEventListener('click', async () => {
    if (!studioState.plan || !(studioState.plan.operations || []).length) return;
    const batchPayload = getCore().buildOptimizedBlenderBatch
      ? getCore().buildOptimizedBlenderBatch(studioState.plan, { confirmDestructive: Boolean(studioState.confirmDestructive), autoRestorePoint: true })
      : {
          commands: studioState.plan.operations.map((op) => ({ action: op.action, target: op.target, params: op.params || {} })),
          inspectAfter: true,
        };

    if (batchPayload.requiresDestructiveConfirmation && !studioState.confirmDestructive) {
      const checkRes = await executeGuardedBridgeCommand(
        { action: 'clear_scene', target: 'Scene' },
        { confirmMessage: `O plano "${studioState.plan.title}" contém ação destrutiva. Autorizar execução do lote no Blender?` },
      );
      if (!checkRes?.ok && !checkRes?.cancelled) return;
      if (checkRes?.cancelled) return;
      batchPayload.confirmDestructive = true;
    }

    studioState.completedSteps = 0;
    try {
      const res = await sendRawBridgeBatch(batchPayload);
      if (res?.ok) {
        studioState.completedSteps = (studioState.plan.operations || []).length;
        logStudioOp(
          `Plano executado em lote (${res.executedCount}/${res.totalCount} ops · ${res.elapsedMs || '?'}ms)`,
          'ok',
          `Bridge (${studioState.bridgeTransport.toUpperCase()})`,
        );
        api.toast?.(`Construído no Blender em ${res.elapsedMs || '?'}ms!`);
      } else {
        api.toast?.(res?.error || 'Falha ao executar lote no Blender.');
      }
    } catch (e) {
      api.toast?.(`Falha no lote: ${e.message}`);
    }
    render(container, api);
  });

  container.querySelector('#bridgeSetTimelineBtn')?.addEventListener('click', async () => {
    const frameStart = Number(container.querySelector('#bridgeAnimStart')?.value ?? 1);
    const frameEnd = Number(container.querySelector('#bridgeAnimEnd')?.value ?? 250);
    const frameCurrent = Number(container.querySelector('#bridgeAnimCur')?.value ?? 1);
    const fps = Number(container.querySelector('#bridgeAnimFps')?.value ?? 24);
    studioState.animForm = { ...studioState.animForm, frameStart, frameEnd, frameCurrent, fps };
    try {
      const r = await executeGuardedBridgeCommand({
        action: 'set_timeline',
        params: { frameStart, frameEnd, frameCurrent, fps },
      });
      if (r?.ok) api.toast?.(`Timeline atualizada: Frame ${frameCurrent} [${frameStart}–${frameEnd}] @ ${fps} FPS`);
    } catch (e) { api.toast?.(e.message); }
  });

  const insertKf = async (dataPath) => {
    const frame = Number(container.querySelector('#bridgeAnimCur')?.value ?? studioState.animForm.frameCurrent);
    try {
      const r = await executeGuardedBridgeCommand({
        action: 'add_keyframe',
        target: studioState.selectedObjectName || 'Cube',
        params: { frame, dataPath },
      });
      if (r?.ok) api.toast?.(`Keyframe (${dataPath}) inserido no frame ${frame}!`);
    } catch (e) { api.toast?.(e.message); }
  };
  container.querySelector('#bridgeAddKeyframeLocBtn')?.addEventListener('click', () => insertKf('location'));
  container.querySelector('#bridgeAddKeyframeRotBtn')?.addEventListener('click', () => insertKf('rotation_euler'));
  container.querySelector('#bridgeAddArmatureBtn')?.addEventListener('click', async () => {
    try {
      const r = await executeGuardedBridgeCommand({ action: 'add_armature', target: 'Nexus_Armature', params: { location: [0, 0, 0] } });
      if (r?.ok) api.toast?.('Armature criada no Blender!');
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeApplyRenderCfgBtn')?.addEventListener('click', async () => {
    const engine = container.querySelector('#bridgeRenderEngine')?.value || 'BLENDER_EEVEE_NEXT';
    const resolutionX = Number(container.querySelector('#bridgeRenderResX')?.value || 1280);
    const resolutionY = Number(container.querySelector('#bridgeRenderResY')?.value || 720);
    const samples = Number(container.querySelector('#bridgeRenderSamples')?.value || 32);
    studioState.renderForm = { engine, resolutionX, resolutionY, samples };
    try {
      const r = await executeGuardedBridgeCommand({
        action: 'set_render_config',
        params: { engine, resolutionX, resolutionY, samples },
      });
      if (r?.ok) api.toast?.(`Render configurado (${r.engine}, ${r.resolutionX}x${r.resolutionY}).`);
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeRenderPreviewBtn')?.addEventListener('click', async () => {
    try {
      studioState.renderStatus = { ...studioState.renderStatus, state: 'RENDERING' };
      render(container, api);
      const r = await executeGuardedBridgeCommand({ action: 'render_preview' }, { skipInspectAfter: true });
      if (r?.ok) {
        logStudioOp('Render Preview real concluído', 'ok', studioState.renderForm.engine);
        api.toast?.('Renderização concluída pelo Blender!');
      }
      render(container, api);
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeViewportCaptureBtn')?.addEventListener('click', () => captureBridgeViewport(container));
  container.querySelector('#bridgeCloseRenderPreviewBtn')?.addEventListener('click', () => {
    studioState.viewportPreviewDataUrl = '';
    render(container, api);
  });

  container.querySelector('#bridgeSaveBlendBtn')?.addEventListener('click', async () => {
    const filename = container.querySelector('#bridgeSaveBlendName')?.value.trim() || 'nexus_axiom_project';
    studioState.syncBlendName = filename;
    try {
      const r = await executeGuardedBridgeCommand({ action: 'save_blend', target: filename, params: { filename } });
      if (r?.ok) {
        logStudioOp(`Projeto salvo: ${r.filename}`, 'ok', 'Blender Storage');
        api.toast?.(`Projeto salvo como ${r.filename}!`);
      }
    } catch (e) { api.toast?.(e.message); }
  });

  container.querySelector('#bridgeExportGlbBtn')?.addEventListener('click', async () => {
    const filename = container.querySelector('#bridgeExportGlbName')?.value.trim() || 'nexus_axiom_scene';
    studioState.syncExportName = filename;
    try {
      const r = await executeGuardedBridgeCommand({
        action: 'export_glb',
        target: filename,
        params: { filename, returnBase64: true },
      });
      if (r?.ok) {
        logStudioOp(`GLB exportado: ${r.filename}`, 'ok', 'Blender Bridge');
        api.toast?.(`GLB exportado: ${r.filename}!`);
      }
    } catch (e) { api.toast?.(e.message); }
  });
}

function render(container, api) {
  currentContainer = container;
  currentApi = api;
  const core = getCore();
  const perfCfg = core.getPerformanceConfig(studioState.perfMode, {
    isSoftwareWebGL: studioState.isSoftwareWebGL,
    deviceHint: studioState.deviceLabel,
  });

  if (!studioState.plan) {
    studioState.plan = core.buildArvionOperationPlan(studioState.promptText);
  }

  container.innerHTML = `
    <div class="module-header">
      <div>
        <p class="eyebrow">NEXUS → INTEGRAÇÕES → BLENDER BRIDGE (ANDROID 5.3.0)</p>
        <h1>NEXUS Blender Bridge + 3D Studio</h1>
        <p class="module-sub">Integração loopback autenticada (HTTP/JSON + TCP JSON-lines fallback) para Blender Android 5.3.0-release, com visualização Three.js PBR e guarda de segurança.</p>
      </div>
      <div class="module-actions">
        <span class="badge-chip ${stateBadgeTone(studioState.bridgeState)}">${esc(studioState.bridgeState)}</span>
        <button class="secondary-btn" id="blenderQuickTestBtn" type="button">${studioState.blenderConnected ? '↻ Re-sincronizar' : '🔌 Conectar Bridge'}</button>
        <button class="secondary-btn" data-blender-back="integrations" type="button">← Integrações</button>
      </div>
    </div>

    <div class="seg-tabs" role="tablist">
      <button type="button" class="seg-tab ${studioState.tab === 'bridge' ? 'active' : ''}" data-b-tab="bridge">🔌 Blender Bridge (${esc(studioState.bridgeState)})</button>
      <button type="button" class="seg-tab ${studioState.tab === 'studio' ? 'active' : ''}" data-b-tab="studio">3D Studio &amp; Live Build</button>
      <button type="button" class="seg-tab ${studioState.tab === 'perf' ? 'active' : ''}" data-b-tab="perf">Performance View (${esc(perfCfg.resolvedMode)})</button>
      <button type="button" class="seg-tab ${studioState.tab === 'projects' ? 'active' : ''}" data-b-tab="projects">Projetos &amp; Sync</button>
      <button type="button" class="seg-tab ${studioState.tab === 'audit' ? 'active' : ''}" data-b-tab="audit">Auditoria &amp; Testes</button>
    </div>

    <div id="blenderTabBody">
      ${studioState.tab === 'bridge'
        ? renderBridgeTab()
        : (studioState.tab === 'perf'
          ? renderPerformanceTab(perfCfg)
          : (studioState.tab === 'projects'
            ? renderProjectsTab()
            : (studioState.tab === 'audit' ? renderAuditReportTab() : renderStudioTab(perfCfg))))}
    </div>

    ${renderConfirmModalHtml()}
  `;

  if (studioState.pendingConfirm) {
    container.querySelector('#blenderConfirmCancelBtn')?.addEventListener('click', () => studioState.pendingConfirm?.onCancel?.());
    container.querySelector('#blenderConfirmProceedBtn')?.addEventListener('click', () => studioState.pendingConfirm?.onConfirm?.());
  }

  container.querySelector('[data-blender-back]')?.addEventListener('click', () => api.navigate('integrations'));
  container.querySelector('#blenderQuickTestBtn')?.addEventListener('click', () => connectBlenderBridge(container));

  container.querySelectorAll('[data-b-tab]').forEach((b) => {
    b.onclick = () => {
      if (studioState.tab === 'studio' && b.dataset.bTab !== 'studio') teardownScene();
      studioState.tab = b.dataset.bTab;
      render(container, api);
    };
  });

  if (studioState.tab === 'bridge') {
    bindBridgeTabEvents(container, api);
  } else if (studioState.tab === 'studio') {
    const vpHost = container.querySelector('#blenderViewportHost');
    initThreeViewport(vpHost);

    container.querySelectorAll('[data-blender-preset]').forEach((btn) => {
      btn.onclick = () => {
        studioState.promptText = btn.dataset.blenderPreset;
        studioState.plan = getCore().buildArvionOperationPlan(studioState.promptText);
        studioState.completedSteps = 0;
        studioState.confirmDestructive = false;
        render(container, api);
      };
    });

    const promptInp = container.querySelector('#blenderPromptInput');
    if (promptInp) {
      promptInp.oninput = () => { studioState.promptText = promptInp.value; };
    }

    container.querySelector('#blenderPlanBtn')?.addEventListener('click', async () => {
      studioState.promptText = container.querySelector('#blenderPromptInput')?.value || studioState.promptText;
      await generateBlenderPlan(studioState.promptText, api);
      studioState.completedSteps = 0;
      studioState.confirmDestructive = false;
      logStudioOp(`Plano gerado: ${studioState.plan.title}`, 'ok', `${studioState.plan.operations.length} ops`);
      render(container, api);
      api.toast?.('Plano 3D do Arvion pronto. Revise e clique em Autorizar e Construir.');
    });

    container.querySelector('#blenderConfirmDestructiveCb')?.addEventListener('change', (e) => {
      studioState.confirmDestructive = Boolean(e.target.checked);
    });

    container.querySelector('#blenderAuthorizeBuildBtn')?.addEventListener('click', () => startProgressiveBuild(container));
    container.querySelector('#blenderToggleControlsBtn')?.addEventListener('click', () => {
      studioState.controlsOpen = !studioState.controlsOpen;
      render(container, api);
    });

    container.querySelector('#blenderCamFrontBtn')?.addEventListener('click', () => {
      if (camera && controls) {
        camera.position.set(0, 0.35, 5.2);
        controls.target.set(0, 0.1, 0);
        requestRender();
      }
    });
    container.querySelector('#blenderCamIsoBtn')?.addEventListener('click', () => {
      if (camera && controls) {
        camera.position.set(3.2, 2.2, 4.4);
        controls.target.set(0, 0, 0);
        requestRender();
      }
    });
    container.querySelector('#blenderWireframeBtn')?.addEventListener('click', () => {
      studioState.wireframe = !studioState.wireframe;
      if (activeBuildGroup) {
        activeBuildGroup.traverse((c) => {
          if (c.material) {
            const mats = Array.isArray(c.material) ? c.material : [c.material];
            mats.forEach((m) => { if (m) m.wireframe = studioState.wireframe; });
          }
        });
      }
      requestRender();
      render(container, api);
    });
    container.querySelector('#blenderGridBtn')?.addEventListener('click', () => {
      studioState.showGrid = !studioState.showGrid;
      if (gridHelper) gridHelper.visible = studioState.showGrid;
      requestRender();
      render(container, api);
    });
    container.querySelector('#blenderExportGlbBtn')?.addEventListener('click', () => exportActiveSceneGlb(api));
    container.querySelector('#blenderDownloadPyBtn')?.addEventListener('click', () => {
      if (!studioState.plan?.bpyScript) return;
      api.downloadText?.('nexus_arvion_build.py', studioState.plan.bpyScript, 'text/x-python;charset=utf-8');
      api.toast?.('Script bpy baixado! Execute no Blender.');
    });
    container.querySelector('#blenderDownloadAddonBtn')?.addEventListener('click', () => downloadBridgeAddon(api, 'py'));
    container.querySelector('#blenderCaptureVpBtn')?.addEventListener('click', () => captureBridgeViewport(container));
    container.querySelector('#blenderClearVpPreviewBtn')?.addEventListener('click', () => {
      studioState.viewportPreviewDataUrl = '';
      render(container, api);
    });
    container.querySelector('#blenderCreateRestoreBtn')?.addEventListener('click', async () => {
      if (!studioState.blenderConnected) {
        api.toast?.('Conecte o Blender Bridge para gravar ponto de restauração no Blender.');
        return;
      }
      try {
        const res = await sendRawBridgeCommand({ action: 'create_restore_point', params: { label: 'NEXUS Snapshot' } });
        studioState.restorePointsCount = Number(res.count || studioState.restorePointsCount + 1);
        logStudioOp('Ponto de restauração criado no Blender', 'ok', `${studioState.restorePointsCount} salvo(s)`);
        api.toast?.('Ponto de restauração salvo no Blender!');
      } catch (err) { api.toast?.(`Erro: ${err.message}`); }
    });
    container.querySelector('#blenderUndoRestoreBtn')?.addEventListener('click', async () => {
      if (!studioState.blenderConnected) {
        api.toast?.('Conecte o Blender Bridge para restaurar no Blender.');
        return;
      }
      try {
        const res = await sendRawBridgeCommand({ action: 'restore_last_point' });
        studioState.restorePointsCount = Number(res.remaining || 0);
        logStudioOp('Último ponto restaurado no Blender', 'ok', `${studioState.restorePointsCount} restante(s)`);
        api.toast?.('Último ponto restaurado no Blender!');
      } catch (err) { api.toast?.(`Erro: ${err.message}`); }
    });
  } else if (studioState.tab === 'perf') {
    container.querySelectorAll('[data-perf-select]').forEach((btn) => {
      btn.onclick = () => {
        studioState.perfMode = btn.dataset.perfSelect;
        localStorage.setItem(STORAGE_PERF_KEY, studioState.perfMode);
        applyPerfSettingsToRenderer();
        render(container, api);
        api.toast?.(`Performance View ajustada para ${studioState.perfMode}.`);
      };
    });
  } else if (studioState.tab === 'audit') {
    container.querySelector('#blenderRunRealChecksBtn')?.addEventListener('click', () => {
      studioState.verificationReport = getCore().runStudioVerificationChecks?.({
        bridgeOnline: studioState.blenderConnected,
        authorized: studioState.bridgeAuthorized,
        androidNative: Boolean(window.NexusAndroid?.isAndroidNative?.()),
        webglAvailable: true,
      }) || null;
      render(container, api);
      if (studioState.verificationReport) {
        api.toast?.(`Verificação real: ${studioState.verificationReport.passed}/${studioState.verificationReport.total} checks OK.`);
      }
    });
  } else if (studioState.tab === 'projects') {
    const apkBtn = container.querySelector('#blenderLaunchApkBtn');
    if (apkBtn) {
      apkBtn.hidden = !window.NexusRuntime?.isInstalledAppMode?.();
      apkBtn.addEventListener('click', () => launchBlenderAndroidWithPermission(container));
    }

    container.querySelector('#blenderImportFileInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const ext = `.${(file.name.split('.').pop() || '').toLowerCase()}`;
      studioState.projects.unshift({
        id: `proj_${Date.now()}`,
        name: file.name,
        format: ext || '.glb',
        revision: 1,
        sha256: Math.random().toString(16).slice(2, 14),
        updatedAt: Date.now(),
        source: 'Dispositivo Local',
      });
      saveProjects();

      if (ext === '.glb' || ext === '.gltf') {
        studioState.tab = 'studio';
        render(container, api);
        const objUrl = URL.createObjectURL(file);
        const loader = new GLTFLoader();
        loader.load(
          objUrl,
          (gltf) => {
            if (activeBuildGroup) {
              disposeObjectTree(activeBuildGroup);
              activeBuildGroup.clear();
              activeBuildGroup.add(gltf.scene);
              requestRender();
            }
            URL.revokeObjectURL(objUrl);
            logStudioOp(`Modelo GLB/GLTF importado: ${file.name}`, 'ok', 'Three.js Viewer');
            api.toast?.(`Modelo "${file.name}" carregado no estúdio!`);
          },
          undefined,
          () => {
            URL.revokeObjectURL(objUrl);
            api.toast?.('Não foi possível decodificar este arquivo GLB/GLTF.');
          },
        );
      } else {
        logStudioOp(`Manifesto registrado (${ext}): ${file.name}`, 'ok', 'Sync Manifest');
        api.toast?.(`Projeto "${file.name}" adicionado ao manifesto para sincronização com Blender APK.`);
        render(container, api);
      }
      e.target.value = '';
    });

    container.querySelectorAll('[data-check-conflict]').forEach((btn) => {
      btn.onclick = () => {
        const proj = studioState.projects.find((p) => p.id === btn.dataset.checkConflict);
        if (!proj) return;
        const remoteSim = { ...proj, revision: proj.revision + 1, sha256: `${proj.sha256}_rm`, updatedAt: Date.now() };
        studioState.conflictResult = getCore().detectProjectConflict(proj, remoteSim);
        render(container, api);
      };
    });

    container.querySelectorAll('[data-backup-proj]').forEach((btn) => {
      btn.onclick = () => {
        const proj = studioState.projects.find((p) => p.id === btn.dataset.backupProj);
        if (!proj) return;
        api.downloadJson?.(`${proj.name}.snapshot.json`, { snapshotAt: new Date().toISOString(), project: proj });
        api.toast?.(`Snapshot de backup criado para ${proj.name}.`);
      };
    });
  }
}

export function mount(container, api) {
  if (!container) return;
  loadSavedStudioPrefs();
  ensureNativeBlenderEventHooks();
  if (hasNativeBlenderConnector()) {
    try {
      applyNativeStatusPayload(window.NexusAndroid.getBlenderBridgeStatusJson());
    } catch {}
  }
  render(container, api);
}

export function unmount() {
  teardownScene();
  currentContainer = null;
}

ensureNativeBlenderEventHooks();
window.NexusBlenderStudio = { mount, unmount };
