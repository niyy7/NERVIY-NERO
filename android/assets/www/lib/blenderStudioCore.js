(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NexusBlenderStudioCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const PERFORMANCE_PROFILES = {
    AUTO: {
      id: 'AUTO',
      label: 'AUTO (Adaptativo)',
      desc: 'Detecta software WebGL, GPU móvel e escala térmica automaticamente.',
      maxPixelRatio: 1.5,
      targetFps: 60,
      shadowMap: true,
      shadowMapSize: 2048,
      envIntensity: 1.0,
      antialias: true,
    },
    ECO: {
      id: 'ECO',
      label: 'ECO (Economia / M55 Thermal-Safe)',
      desc: 'Limita resolução e evita queda de clock em sessões longas no Galaxy M55 5G.',
      maxPixelRatio: 1.0,
      targetFps: 30,
      shadowMap: false,
      shadowMapSize: 512,
      envIntensity: 0.72,
      antialias: false,
    },
    BALANCED: {
      id: 'BALANCED',
      label: 'BALANCED (Equilibrado)',
      desc: 'Equilíbrio ideal de nitidez PBR e fluidez térmica para aparelhos intermediários.',
      maxPixelRatio: 1.35,
      targetFps: 45,
      shadowMap: true,
      shadowMapSize: 1024,
      envIntensity: 0.9,
      antialias: true,
    },
    HIGH_QUALITY: {
      id: 'HIGH_QUALITY',
      label: 'HIGH QUALITY (RedMagic 12 Pro)',
      desc: 'Máximo detalhamento PBR, sombras e reflexos de estúdio para GPUs flagship.',
      maxPixelRatio: 2.0,
      targetFps: 60,
      shadowMap: true,
      shadowMapSize: 2048,
      envIntensity: 1.15,
      antialias: true,
    },
    EXTREMO_8K: {
      id: 'EXTREMO_8K',
      label: 'EXTREMO MÁXIMO (8K)',
      desc: 'Sombras ultra-nítidas, DPR máximo e iluminação cinematográfica PBR de estúdio.',
      maxPixelRatio: 2.75,
      targetFps: 120,
      shadowMap: true,
      shadowMapSize: 4096,
      envIntensity: 1.28,
      antialias: true,
    },
  };

  const BRIDGE_STATES = Object.freeze([
    'STANDBY',
    'CONNECTING',
    'CONNECTED',
    'PROCESSING',
    'ERROR',
    'OFFLINE',
  ]);

  const DESTRUCTIVE_COMMANDS = new Set([
    'delete_object',
    'clear_scene',
    'remove_modifier',
    'overwrite_file',
    'reset_materials',
  ]);

  const OVERWRITE_CAPABLE_COMMANDS = new Set([
    'save_blend',
    'export_glb',
  ]);

  const ALLOWED_COMMANDS = new Set([
    'inspect_scene',
    'create_mesh',
    'edit_mesh',
    'add_modifier',
    'configure_modifier',
    'apply_modifier',
    'remove_modifier',
    'list_modifiers',
    'set_material',
    'set_transform',
    'organize_collection',
    'setup_studio_lighting',
    'add_armature',
    'pose_bone',
    'add_keyframe',
    'set_timeline',
    'set_camera',
    'set_render_config',
    'render_preview',
    'viewport_capture',
    'create_restore_point',
    'restore_last_point',
    'export_glb',
    'save_blend',
    'batch_commands',
    ...DESTRUCTIVE_COMMANDS,
  ]);

  const SUPPORTED_FORMATS = ['.blend', '.glb', '.gltf', '.obj', '.fbx'];

  function normalizeBridgeState(raw) {
    const up = String(raw || '').trim().toUpperCase();
    return BRIDGE_STATES.includes(up) ? up : 'STANDBY';
  }

  function isSafeLocalBridgeUrl(rawUrl) {
    const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
    return /^http:\/\/(127\.0\.0\.1|localhost)(:\d{2,5})?$/i.test(clean);
  }

  function generatePairingToken(byteLen = 18) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const len = Math.max(12, Math.min(48, Number(byteLen) || 18));
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      const arr = new Uint8Array(len);
      globalThis.crypto.getRandomValues(arr);
      return Array.from(arr, (b) => alphabet[b % alphabet.length]).join('');
    }
    try {
      const nodeCrypto = require('node:crypto');
      return nodeCrypto.randomBytes(len).toString('base64url').slice(0, len);
    } catch {
      let out = '';
      for (let i = 0; i < len; i += 1) {
        out += alphabet[Math.floor(Math.random() * alphabet.length)];
      }
      return out;
    }
  }

  function evaluateBridgeCapabilityStatus(ctx = {}) {
    const bridgeOnline = Boolean(ctx.bridgeOnline);
    const authorized = Boolean(ctx.authorized);
    const androidNative = Boolean(ctx.androidNative);
    const webglAvailable = ctx.webglAvailable !== false;
    return [
      {
        id: 'three_preview',
        label: 'Viewport PBR Three.js + Export GLB',
        status: webglAvailable ? 'ONLINE' : 'NOT_SUPPORTED',
        detail: webglAvailable ? 'Renderização WebGL local ativa' : 'Contexto WebGL indisponível',
      },
      {
        id: 'blender_bridge',
        label: 'Addon Python bpy (127.0.0.1)',
        status: bridgeOnline ? (authorized ? 'ONLINE' : 'AUTH_REQUIRED') : 'OFFLINE',
        detail: bridgeOnline
          ? (authorized ? 'Pareado com token X-Nexus-Bridge-Token' : 'Bridge respondeu, mas o token de pareamento é inválido')
          : 'Instale e ative nexus_blender_bridge.py no Blender',
      },
      {
        id: 'android_apk_ipc',
        label: 'Abertura / Bridge APK Blender Android',
        status: androidNative ? 'ONLINE' : 'NOT_SUPPORTED',
        detail: androidNative
          ? 'Ponte nativa NexusAndroid disponível para lançar APK'
          : 'No navegador web, não há API para inspecionar ou capturar outro APK Android',
      },
    ];
  }

  function getPerformanceConfig(modeId, options = {}) {
    const key = String(modeId || 'AUTO').toUpperCase();
    const base = PERFORMANCE_PROFILES[key] || PERFORMANCE_PROFILES.AUTO;
    const isSoftwareWebGL = Boolean(options.isSoftwareWebGL);
    const deviceHint = String(options.deviceHint || '').toLowerCase();

    if (key === 'AUTO') {
      if (isSoftwareWebGL) {
        return {
          ...PERFORMANCE_PROFILES.ECO,
          requestedMode: 'AUTO',
          resolvedMode: 'ECO',
          reason: 'Software WebGL detectado — ajustado para renderização sob demanda.',
        };
      }
      if (/m55|galaxy m55|a54|a55/.test(deviceHint)) {
        return {
          ...PERFORMANCE_PROFILES.BALANCED,
          requestedMode: 'AUTO',
          resolvedMode: 'BALANCED',
          reason: 'Perfil otimizado para Samsung Galaxy M55 5G (proteção térmica).',
        };
      }
      if (/redmagic|rog|snapdragon 8|flagship/.test(deviceHint)) {
        return {
          ...PERFORMANCE_PROFILES.HIGH_QUALITY,
          requestedMode: 'AUTO',
          resolvedMode: 'HIGH_QUALITY',
          reason: 'Perfil de alta qualidade para GPU flagship (RedMagic 12 Pro).',
        };
      }
    }

    return {
      ...base,
      requestedMode: key,
      resolvedMode: base.id,
      maxPixelRatio: isSoftwareWebGL ? Math.min(1, base.maxPixelRatio) : base.maxPixelRatio,
      shadowMap: isSoftwareWebGL ? false : base.shadowMap,
      reason: base.desc,
    };
  }

  function validateBlenderCommand(cmd, options = {}) {
    if (!cmd || typeof cmd !== 'object') {
      return { valid: false, destructive: false, requiresConfirmation: false, error: 'Comando vazio ou inválido.' };
    }
    const action = String(cmd.action || '').trim();
    if (!ALLOWED_COMMANDS.has(action)) {
      return { valid: false, destructive: false, requiresConfirmation: false, error: `Operação "${action || 'desconhecida'}" não está na lista segura da Bridge.` };
    }
    const destructive = DESTRUCTIVE_COMMANDS.has(action);
    const isOverwriteRisk = OVERWRITE_CAPABLE_COMMANDS.has(action) && Boolean(options.targetExists || cmd.confirmOverwrite === false);
    return {
      valid: true,
      destructive,
      requiresConfirmation: destructive || isOverwriteRisk,
      action,
    };
  }

  function buildArvionOperationPlan(promptText) {
    const raw = String(promptText || '').trim();
    const lower = raw.toLowerCase();
    if (!raw) {
      return {
        id: `plan_${Date.now()}`,
        title: 'Cena Base Vazia',
        summary: 'Informe um prompt para o Arvion planejar as operações 3D.',
        assetKind: 'generic',
        requiresDestructiveConfirmation: false,
        parts: [],
        operations: [],
        bpyScript: '',
      };
    }

    const destructivePrompt = /(apagar cena|limpar tudo|resetar cena|sobrescrever|deletar objeto|delete|clear scene|executar script)/i.test(lower);
    const isSword = /(espada|sword|l[aâ]mina|katana|sabre)/i.test(lower);
    const isShip = /(nave|spaceship|ca[cç]a|jato|starfighter)/i.test(lower);
    const isCrystal = /(cristal|crystal|gema|obelisco|reator|core)/i.test(lower);

    let accentColor = '#2ac8ff';
    if (/vermelh|rubi|fogo|red|crimson/.test(lower)) accentColor = '#ef4444';
    else if (/rox|violet|purple|plasma/.test(lower)) accentColor = '#a855f7';
    else if (/verd|esmerald|green|jade/.test(lower)) accentColor = '#10b981';
    else if (/dourad|ouro|gold|amarel/.test(lower)) accentColor = '#f59e0b';

    let title = 'Protótipo Modular 3D (Arvion)';
    let assetKind = 'modular';
    let parts = [];
    let operations = [];

    if (isSword) {
      title = 'Espada Futurista Energética';
      assetKind = 'sword';
      parts = [
        { name: 'Empunhadura_Tatica', shape: 'cylinder', args: [0.09, 0.1, 1.05, 16], pos: [0, -1.15, 0], mat: { color: '#1b2434', metalness: 0.78, roughness: 0.34 } },
        { name: 'Pomo_Estabilizador', shape: 'octahedron', args: [0.16, 0], pos: [0, -1.75, 0], mat: { color: '#94a3b8', metalness: 0.92, roughness: 0.18 } },
        { name: 'Guarda_Cruzada', shape: 'box', args: [1.05, 0.14, 0.28], pos: [0, -0.58, 0], mat: { color: '#64748b', metalness: 0.9, roughness: 0.22 } },
        { name: 'Núcleo_Energia_Guarda', shape: 'torus', args: [0.16, 0.04, 12, 24], pos: [0, -0.58, 0], mat: { color: accentColor, emissive: accentColor, emissiveIntensity: 1.5, metalness: 0.2, roughness: 0.15 } },
        { name: 'Lamina_Principal_Metal', shape: 'box', args: [0.22, 2.35, 0.06], pos: [0, 0.66, 0], mat: { color: '#cbd5e1', metalness: 0.94, roughness: 0.16 } },
        { name: 'Filamento_Energetico_Central', shape: 'box', args: [0.06, 2.15, 0.08], pos: [0, 0.68, 0], mat: { color: accentColor, emissive: accentColor, emissiveIntensity: 1.85, metalness: 0.1, roughness: 0.12 } },
        { name: 'Ponta_Biselada', shape: 'cone', args: [0.15, 0.48, 4], pos: [0, 2.06, 0], rot: [0, Math.PI / 4, 0], mat: { color: '#e2e8f0', metalness: 0.96, roughness: 0.12 } },
      ];
      operations = [
        { id: 'op_1', action: 'organize_collection', target: 'Arvion_Espada_Futurista', label: 'Criar coleção organizada "Arvion_Espada_Futurista"', destructive: false },
        { id: 'op_2', action: 'create_mesh', target: 'Empunhadura_Tatica', label: 'Modelar empunhadura ergonômica e pomo octogonal', destructive: false },
        { id: 'op_3', action: 'create_mesh', target: 'Guarda_Cruzada', label: 'Construir guarda metálica + anel emissivo de contenção', destructive: false },
        { id: 'op_4', action: 'create_mesh', target: 'Lamina_Principal_Metal', label: 'Extrudar lâmina biselada + núcleo energético', destructive: false },
        { id: 'op_5', action: 'add_modifier', target: 'Lamina_Principal_Metal', label: 'Aplicar modificador Bevel (3 segmentos) na lâmina e guarda', destructive: false },
        { id: 'op_6', action: 'set_material', target: 'Principled_BSDF_Energy', label: `Aplicar shader metálico PBR + emissão (${accentColor})`, destructive: false },
        { id: 'op_7', action: 'setup_studio_lighting', target: 'Studio_HDRI', label: 'Ajustar iluminação de estúdio e câmera 3/4', destructive: false },
      ];
    } else if (isShip) {
      title = 'Caça Espacial Interceptor';
      assetKind = 'ship';
      parts = [
        { name: 'Fuselagem_Central', shape: 'cone', args: [0.46, 2.5, 6], pos: [0, 0.15, 0], rot: [Math.PI / 2, 0, 0], mat: { color: '#334155', metalness: 0.88, roughness: 0.24 } },
        { name: 'Cabine_Vidro', shape: 'sphere', args: [0.3, 18, 12], pos: [0, 0.36, 0.15], scale: [0.9, 0.55, 1.45], mat: { color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.45, metalness: 0.35, roughness: 0.08 } },
        { name: 'Asa_Esquerda', shape: 'box', args: [1.55, 0.08, 0.72], pos: [-0.95, 0.05, -0.25], rot: [0, -0.26, -0.06], mat: { color: '#64748b', metalness: 0.85, roughness: 0.28 } },
        { name: 'Asa_Direita', shape: 'box', args: [1.55, 0.08, 0.72], pos: [0.95, 0.05, -0.25], rot: [0, 0.26, 0.06], mat: { color: '#64748b', metalness: 0.85, roughness: 0.28 } },
        { name: 'Propulsor_E', shape: 'cylinder', args: [0.16, 0.2, 0.42, 16], pos: [-0.36, 0.1, -1.15], rot: [Math.PI / 2, 0, 0], mat: { color: accentColor, emissive: accentColor, emissiveIntensity: 1.7, metalness: 0.4, roughness: 0.2 } },
        { name: 'Propulsor_D', shape: 'cylinder', args: [0.16, 0.2, 0.42, 16], pos: [0.36, 0.1, -1.15], rot: [Math.PI / 2, 0, 0], mat: { color: accentColor, emissive: accentColor, emissiveIntensity: 1.7, metalness: 0.4, roughness: 0.2 } },
      ];
      operations = [
        { id: 'op_1', action: 'organize_collection', target: 'Arvion_Interceptor', label: 'Criar coleção "Arvion_Interceptor"', destructive: false },
        { id: 'op_2', action: 'create_mesh', target: 'Fuselagem_Central', label: 'Construir fuselagem aerodinâmica e cockpit', destructive: false },
        { id: 'op_3', action: 'create_mesh', target: 'Asas_Principais', label: 'Gerar asas em delta simétricas', destructive: false },
        { id: 'op_4', action: 'set_material', target: 'Propulsores', label: `Aplicar shader metálico + propulsores (${accentColor})`, destructive: false },
      ];
    } else if (isCrystal) {
      title = 'Núcleo Cristalino / Reator Axiom';
      assetKind = 'crystal';
      parts = [
        { name: 'Base_Plataforma', shape: 'cylinder', args: [0.95, 1.1, 0.22, 24], pos: [0, -1.25, 0], mat: { color: '#1e293b', metalness: 0.85, roughness: 0.28 } },
        { name: 'Anel_Contencao_Ext', shape: 'torus', args: [0.95, 0.055, 16, 36], pos: [0, 0.05, 0], rot: [Math.PI / 3, 0.2, 0], mat: { color: '#94a3b8', metalness: 0.94, roughness: 0.18 } },
        { name: 'Anel_Contencao_Int', shape: 'torus', args: [0.72, 0.045, 14, 32], pos: [0, 0.05, 0], rot: [-Math.PI / 4, -0.3, 0], mat: { color: accentColor, emissive: accentColor, emissiveIntensity: 1.2, metalness: 0.5, roughness: 0.18 } },
        { name: 'Cristal_Central', shape: 'octahedron', args: [0.58, 0], pos: [0, 0.05, 0], scale: [0.82, 1.65, 0.82], mat: { color: accentColor, emissive: accentColor, emissiveIntensity: 1.45, metalness: 0.15, roughness: 0.08 } },
      ];
      operations = [
        { id: 'op_1', action: 'organize_collection', target: 'Arvion_Nucleo', label: 'Criar coleção "Arvion_Nucleo"', destructive: false },
        { id: 'op_2', action: 'create_mesh', target: 'Cristal_Central', label: 'Modelar cristal octogonal e base metálica', destructive: false },
        { id: 'op_3', action: 'create_mesh', target: 'Aneis_Contencao', label: 'Posicionar anéis giroscópicos de contenção', destructive: false },
        { id: 'op_4', action: 'set_material', target: 'Material_Emissivo', label: `Configurar emissão cristalina (${accentColor})`, destructive: false },
      ];
    } else {
      title = `Construção 3D: ${raw.slice(0, 44)}`;
      parts = [
        { name: 'Pedestal_Tecnico', shape: 'cylinder', args: [0.85, 0.95, 0.18, 24], pos: [0, -0.95, 0], mat: { color: '#1e293b', metalness: 0.82, roughness: 0.3 } },
        { name: 'Bloco_Estrutural', shape: 'box', args: [0.95, 0.95, 0.95], pos: [0, -0.25, 0], mat: { color: '#64748b', metalness: 0.86, roughness: 0.25 } },
        { name: 'Coroa_Energetica', shape: 'torus', args: [0.62, 0.06, 14, 32], pos: [0, 0.45, 0], rot: [Math.PI / 2, 0, 0], mat: { color: accentColor, emissive: accentColor, emissiveIntensity: 1.35, metalness: 0.3, roughness: 0.15 } },
        { name: 'Topo_Modular', shape: 'octahedron', args: [0.36, 0], pos: [0, 0.85, 0], mat: { color: '#e2e8f0', metalness: 0.92, roughness: 0.16 } },
      ];
      operations = [
        { id: 'op_1', action: 'organize_collection', target: 'Arvion_Scene', label: 'Criar coleção dedicada para o modelo', destructive: false },
        { id: 'op_2', action: 'create_mesh', target: 'Bloco_Estrutural', label: 'Criar geometria base e pedestal de referência', destructive: false },
        { id: 'op_3', action: 'add_modifier', target: 'Bloco_Estrutural', label: 'Aplicar Bevel e suavização de normais', destructive: false },
        { id: 'op_4', action: 'set_material', target: 'PBR_Principled', label: `Aplicar material PBR metálico + detalhe (${accentColor})`, destructive: false },
      ];
    }

    if (destructivePrompt) {
      operations.unshift({
        id: 'op_0_destructive',
        action: 'clear_scene',
        target: 'Scene_Active',
        label: 'Limpar objetos anteriores da cena ativa (Ação Destrutiva — requer confirmação)',
        destructive: true,
      });
    }

    const bpyLines = [
      '# Gerado pelo NEXUS 3D STUDIO (Arvion Operation Planner) — Compatível Blender 5.3.0 Alpha',
      'import bpy',
      '',
      `col_name = "${title.replace(/"/g, '').slice(0, 36).replace(/\s+/g, '_')}"`,
      'col = bpy.data.collections.get(col_name) or bpy.data.collections.new(col_name)',
      'if col.name not in bpy.context.scene.collection.children:',
      '    bpy.context.scene.collection.children.link(col)',
      '',
      'def make_mat(name, hex_col, metallic=0.85, roughness=0.25, emission=0.0):',
      '    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)',
      '    mat.use_nodes = True',
      '    bsdf = mat.node_tree.nodes.get("Principled BSDF")',
      '    if bsdf:',
      '        h = hex_col.lstrip("#")',
      '        rgba = (int(h[0:2], 16)/255.0, int(h[2:4], 16)/255.0, int(h[4:6], 16)/255.0, 1.0)',
      '        bsdf.inputs["Base Color"].default_value = rgba',
      '        bsdf.inputs["Metallic"].default_value = metallic',
      '        bsdf.inputs["Roughness"].default_value = roughness',
      '        if "Emission Color" in bsdf.inputs:',
      '            bsdf.inputs["Emission Color"].default_value = rgba',
      '            bsdf.inputs["Emission Strength"].default_value = emission',
      '    return mat',
      '',
    ];

    for (const part of parts) {
      const prim = part.shape === 'cylinder'
        ? 'primitive_cylinder_add'
        : (part.shape === 'cone'
          ? 'primitive_cone_add'
          : (part.shape === 'torus'
            ? 'primitive_torus_add'
            : (part.shape === 'sphere' ? 'primitive_uv_sphere_add' : 'primitive_cube_add')));
      bpyLines.push(`bpy.ops.mesh.${prim}(location=(${part.pos[0]}, ${part.pos[2]}, ${part.pos[1]}))`);
      bpyLines.push(`obj = bpy.context.active_object`);
      bpyLines.push(`obj.name = "${part.name}"`);
      bpyLines.push(`obj.data.materials.append(make_mat("Mat_${part.name}", "${part.mat.color}", ${part.mat.metalness ?? 0.5}, ${part.mat.roughness ?? 0.3}, ${part.mat.emissiveIntensity ?? 0}))`);
    }

    return {
      id: `plan_${Date.now()}`,
      title,
      summary: `${operations.length} operação(ões) planejada(s) para "${title}". ${destructivePrompt ? 'Contém ação destrutiva que exige confirmação.' : 'Operações seguras sem remoção destrutiva.'}`,
      assetKind,
      accentColor,
      requiresDestructiveConfirmation: operations.some((op) => op.destructive),
      parts,
      operations,
      bpyScript: bpyLines.join('\n'),
    };
  }

  function mapShapeToBlenderPrimitive(shape) {
    const s = String(shape || 'cube').toLowerCase();
    if (s === 'cylinder') return 'cylinder';
    if (s === 'cone') return 'cone';
    if (s === 'torus') return 'torus';
    if (s === 'sphere' || s === 'uv_sphere') return 'sphere';
    if (s === 'octahedron' || s === 'ico_sphere') return 'ico_sphere';
    if (s === 'plane') return 'plane';
    if (s === 'monkey') return 'monkey';
    return 'cube';
  }

  function buildOptimizedBlenderBatch(plan, options = {}) {
    const p = plan && typeof plan === 'object' ? plan : {};
    const ops = Array.isArray(p.operations) ? p.operations : [];
    const parts = Array.isArray(p.parts) ? p.parts : [];
    const commands = [];
    let requiresDestructiveConfirmation = false;
    const confirmDestructive = Boolean(options.confirmDestructive);

    // 1. Preserve explicit destructive op first if present in plan
    for (const op of ops) {
      if (DESTRUCTIVE_COMMANDS.has(op?.action)) {
        const check = validateBlenderCommand(op);
        if (check.valid) {
          requiresDestructiveConfirmation = true;
          commands.push({
            action: check.action,
            target: op.target || 'Scene_Active',
            params: op.params && typeof op.params === 'object' ? op.params : {},
            confirmDestructive,
          });
        }
      }
    }

    const colName = String(p.title || 'Nexus_Build').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 42) || 'Nexus_Build';
    commands.push({ action: 'organize_collection', target: colName, params: {} });

    const aiHasDetailedCreate = ops.some((op) => op?.action === 'create_mesh' && op?.params && Array.isArray(op.params.location));

    if (parts.length > 0 && !aiHasDetailedCreate) {
      for (const part of parts.slice(0, 24)) {
        const pos = Array.isArray(part.pos) ? part.pos : [0, 0, 0];
        // Three.js Y-up -> Blender Z-up mapping
        const blenderLoc = [
          Number(pos[0] || 0),
          Number(pos[2] || 0),
          Number(pos[1] || 0),
        ];
        const createParams = {
          shape: mapShapeToBlenderPrimitive(part.shape),
          location: blenderLoc,
        };
        if (Array.isArray(part.rot)) createParams.rotation = [Number(part.rot[0] || 0), Number(part.rot[2] || 0), Number(part.rot[1] || 0)];
        if (Array.isArray(part.scale)) createParams.scale = [Number(part.scale[0] || 1), Number(part.scale[2] || 1), Number(part.scale[1] || 1)];

        commands.push({
          action: 'create_mesh',
          target: String(part.name || 'NexusMesh').slice(0, 48),
          params: createParams,
        });

        if (part.mat && typeof part.mat === 'object') {
          commands.push({
            action: 'set_material',
            target: `Mat_${String(part.name || 'Mesh').slice(0, 40)}`,
            params: {
              materialName: `Mat_${String(part.name || 'Mesh').slice(0, 40)}`,
              objectName: String(part.name || 'NexusMesh').slice(0, 48),
              color: part.mat.color || '#cbd5e1',
              emissionColor: part.mat.emissive || part.mat.color || '#2ac8ff',
              metalness: Number(part.mat.metalness ?? 0.8),
              roughness: Number(part.mat.roughness ?? 0.25),
              emission: Number(part.mat.emissiveIntensity ?? 0),
            },
          });
        }
      }
      if (parts[0]?.name) {
        commands.push({
          action: 'add_modifier',
          target: String(parts[0].name).slice(0, 48),
          params: { type: 'BEVEL', segments: 3, width: 0.02 },
        });
      }
      commands.push({
        action: 'setup_studio_lighting',
        target: 'NexusKeyLight',
        params: { energy: 450 },
      });
    } else {
      for (const op of ops) {
        if (DESTRUCTIVE_COMMANDS.has(op?.action)) continue;
        if (op?.action === 'organize_collection') continue;
        const check = validateBlenderCommand(op);
        if (!check.valid || check.action === 'batch_commands') continue;
        commands.push({
          action: check.action,
          target: String(op.target || 'NexusObject').slice(0, 48),
          params: op.params && typeof op.params === 'object' ? op.params : {},
        });
      }
    }

    return {
      commands: commands.slice(0, 64),
      commandCount: Math.min(commands.length, 64),
      requiresDestructiveConfirmation,
      inspectAfter: true,
      autoRestorePoint: Boolean(options.autoRestorePoint),
      confirmDestructive,
    };
  }

  function detectProjectConflict(localMeta = {}, remoteMeta = {}) {
    if (!localMeta || !remoteMeta || !localMeta.name || !remoteMeta.name) {
      return { hasConflict: false, reason: 'Sem conflito de versão.' };
    }
    const localRev = Number(localMeta.revision || 0);
    const remoteRev = Number(remoteMeta.revision || 0);
    const localHash = String(localMeta.sha256 || '');
    const remoteHash = String(remoteMeta.sha256 || '');
    if (localHash && remoteHash && localHash === remoteHash) {
      return { hasConflict: false, status: 'in_sync', reason: 'Arquivos idênticos (mesmo checksum SHA-256).' };
    }
    if (remoteRev > localRev || (Number(remoteMeta.updatedAt || 0) > Number(localMeta.updatedAt || 0) && localHash !== remoteHash)) {
      return {
        hasConflict: true,
        status: 'conflict',
        reason: `Conflito detectado em "${localMeta.name}": a cópia remota (rev ${remoteRev}) foi modificada após a cópia local (rev ${localRev}).`,
        recommendedActions: ['create_backup_snapshot', 'save_conflict_copy', 'confirm_overwrite'],
      };
    }
    return {
      hasConflict: false,
      status: 'local_ahead',
      reason: `Versão local (${localRev}) pronta para sincronização segura.`,
    };
  }

  function getPhase1AuditReport() {
    return {
      version: '1.0',
      blenderTarget: 'Blender 5.3.0 Alpha (APK Android)',
      devices: ['RedMagic 12 Pro (Principal)', 'Samsung Galaxy M55 5G (Otimização / Teste)'],
      sections: [
        {
          id: 'diagnostico',
          title: '1. Diagnóstico de Compatibilidade',
          items: [
            'O NEXUS AXIOM roda hoje como PWA no Chrome Android (sandbox web), sem acesso direto à memória ou processo de outro APK Android.',
            'Não é possível chamar bpy diretamente do JavaScript do navegador nem capturar continuamente a tela do Blender sem uma camada Android nativa dedicada.',
            'No Blender 5.3.0 Alpha para Android, a interface e diretórios internos ficam isolados pelo Scoped Storage do Android e a execução de scripts Python (bpy) exige um addon/connector inicializado dentro do próprio Blender.',
            'No Galaxy M55 5G, rodar Blender 3D pesado + captura de tela contínua + WebGL no mesmo aparelho pode causar estrangulamento térmico (throttling), exigindo perfis ECO/BALANCED.',
          ],
        },
        {
          id: 'arquitetura',
          title: '2. Arquitetura Recomendada',
          items: [
            'Manter o frontend e backend atuais do NEXUS AXIOM 100% preservados.',
            'Camada 1 (PWA Web — Implementada nesta Etapa 1): Seção Integrações → Blender Studio com Three.js Preview, Live Build Planner do Arvion, fila de operações com confirmação destrutiva e Performance View.',
            'Camada 2 (Android Bridge em Kotlin — Aguardando Aprovação): App wrapper TWA / WebView + ForegroundService opcional com MediaProjection somente sob consentimento explícito do usuário.',
            'Camada 3 (Blender Connector Python Addon — Aguardando Aprovação): Addon bpy local escutando apenas em 127.0.0.1 (localhost) com token HMAC de sessão e allowlist rígida de comandos.',
          ],
        },
        {
          id: 'componentes',
          title: '3. Componentes Necessários',
          items: [
            'NexusBlenderStudio (Módulo Web Three.js + Planejador Arvion + Sync Manifest) — entregue agora.',
            'BlenderBridgeService.kt (Android ForegroundService + Local WebSocket/HTTP Bridge + Deep-link/Intent launcher) — pendente aprovação.',
            'nexus_blender_connector.py (Addon Blender 5.3.0 Alpha com bpy.app.timers thread-safe para fila não-bloqueante) — pendente aprovação.',
            'File Sync Watcher com SHA-256 e snapshots de backup automático antes de sobrescrever arquivos .blend/.glb — lógica base entregue.',
          ],
        },
        {
          id: 'limitacoes',
          title: '4. Limitações Técnicas Identificadas',
          items: [
            'Chrome PWA não possui API para iniciar captura contínua em segundo plano de outro APK ou enviar comandos IPC direto para o Blender.',
            'Blender 5.3.0 Alpha é build em desenvolvimento: operadores bpy experimentais podem mudar de assinatura ou exigir fallback seguro.',
            'Operações bpy devem sempre rodar na main thread do Blender via bpy.app.timers; chamadas em threads secundárias causam crash nativo.',
            'Android 14/15 exige notificação persistente ativa para qualquer serviço de MediaProjection ou sincronização contínua.',
          ],
        },
        {
          id: 'plano',
          title: '5. Plano de Implementação em Etapas',
          items: [
            'Etapa 1 (Entregue agora): Interface NEXUS → Integrações → Blender Studio, Three.js PBR Viewport, Performance View (ECO/BALANCED/HIGH/AUTO), Live Build Planner, confirmação destrutiva e manifest/conflitos.',
            'Etapa 2 (Após aprovação): Addon Python bpy Connector para Blender 5.3.0 Alpha Android com handshake por token local e fila de operações reais.',
            'Etapa 3 (Após aprovação): Wrapper Android Kotlin (Bridge + Storage Access Framework para pasta compartilhada de projetos .blend/.glb).',
            'Etapa 4 (Após aprovação): Transmissão/telemetria visual opcional controlada pelo usuário no RedMagic 12 Pro e Galaxy M55 5G.',
          ],
        },
        {
          id: 'testes',
          title: '6. Testes Necessários nos Dois Aparelhos',
          items: [
            'RedMagic 12 Pro: testar WebGL/Three.js + Blender 5.3.0 Alpha lado a lado (split-screen/pip), latência do conector local e estabilidade em HIGH QUALITY.',
            'Samsung Galaxy M55 5G: testar sessões de 15+ min em modos ECO e BALANCED monitorando queda de FPS, aquecimento e consumo de RAM ao alternar entre NEXUS e Blender APK.',
            'Ambos: validar prevenção de conflito de versão (.blend/.glb) e bloqueio/confirmação de comandos destrutivos.',
          ],
        },
      ],
    };
  }

  function runStudioVerificationChecks(ctx = {}) {
    const checks = [];
    const record = (id, label, passed, detail) => {
      checks.push({ id, label, passed: Boolean(passed), detail: String(detail || '') });
    };

    const plan = buildArvionOperationPlan('espada futurista azul');
    record(
      'planner_parts',
      'Planejador Arvion gera geometrias + script bpy válido',
      plan.assetKind === 'sword' && Array.isArray(plan.parts) && plan.parts.length >= 5 && /import bpy/.test(plan.bpyScript),
      `${plan.parts?.length || 0} parte(s), ${plan.operations?.length || 0} operação(ões)`,
    );

    const badCmd = validateBlenderCommand({ action: 'run_custom_python_script' });
    const rigCmd = validateBlenderCommand({ action: 'add_armature' });
    const delCmd = validateBlenderCommand({ action: 'delete_object' });
    record(
      'allowlist_gate',
      'Allowlist permite rigging/restore e bloqueia execução arbitrária',
      !badCmd.valid && rigCmd.valid && delCmd.valid && delCmd.requiresConfirmation,
      `bad=${badCmd.valid}, rig=${rigCmd.valid}, deleteConfirm=${delCmd.requiresConfirmation}`,
    );

    const urlOk = isSafeLocalBridgeUrl('http://127.0.0.1:8765');
    const urlBad = isSafeLocalBridgeUrl('https://evil.example.com:8765');
    record(
      'loopback_guard',
      'Guardião de loopback aceita apenas 127.0.0.1 / localhost',
      urlOk && !urlBad,
      `loopback=${urlOk}, externalBlocked=${!urlBad}`,
    );

    const conflict = detectProjectConflict(
      { name: 'cena.blend', revision: 1, sha256: 'aaa', updatedAt: 100 },
      { name: 'cena.blend', revision: 2, sha256: 'bbb', updatedAt: 200 },
    );
    record(
      'conflict_detector',
      'Detector de conflito sinaliza divergência .blend/.glb',
      conflict.hasConflict && conflict.status === 'conflict',
      conflict.status,
    );

    const ecoSw = getPerformanceConfig('AUTO', { isSoftwareWebGL: true });
    record(
      'thermal_perf',
      'Perfil AUTO degrada para ECO em Software WebGL',
      ecoSw.resolvedMode === 'ECO' && !ecoSw.shadowMap,
      `resolved=${ecoSw.resolvedMode}, shadows=${ecoSw.shadowMap}`,
    );

    const cap = evaluateBridgeCapabilityStatus(ctx);
    const bridgeCap = cap.find((c) => c.id === 'blender_bridge');
    record(
      'honest_status',
      'Diagnóstico de Bridge nunca mascara estado offline como conectado',
      Boolean(bridgeCap) && (ctx.bridgeOnline ? true : bridgeCap.status === 'OFFLINE'),
      `bridgeStatus=${bridgeCap?.status || 'UNKNOWN'}`,
    );

    const batchOut = buildOptimizedBlenderBatch(plan);
    record(
      'batch_optimizer',
      'Compilador de lote gera geometria 3D + materiais em chamada única',
      Array.isArray(batchOut.commands) && batchOut.commands.length >= 6 && batchOut.commands.some((c) => c.action === 'set_material'),
      `${batchOut.commandCount} comandos em 1 round-trip`,
    );

    const passed = checks.filter((c) => c.passed).length;
    const total = checks.length;
    const failed = total - passed;
    return {
      ranAt: new Date().toISOString(),
      passed,
      failed,
      total,
      passRatePct: total > 0 ? Math.round((passed / total) * 100) : 0,
      checks,
    };
  }

  return {
    BRIDGE_STATES,
    PERFORMANCE_PROFILES,
    DESTRUCTIVE_COMMANDS: Array.from(DESTRUCTIVE_COMMANDS),
    ALLOWED_COMMANDS: Array.from(ALLOWED_COMMANDS),
    SUPPORTED_FORMATS,
    normalizeBridgeState,
    isSafeLocalBridgeUrl,
    generatePairingToken,
    evaluateBridgeCapabilityStatus,
    getPerformanceConfig,
    validateBlenderCommand,
    buildArvionOperationPlan,
    buildOptimizedBlenderBatch,
    detectProjectConflict,
    getPhase1AuditReport,
    runStudioVerificationChecks,
  };
}));
