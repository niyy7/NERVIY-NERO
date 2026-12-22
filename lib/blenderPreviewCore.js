(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.NexusBlenderPreviewCore = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const COLOR_MAP = [
    { re: /vermelh|red|rubi|carmes/i, hex: '#ef4444' },
    { re: /azul|blue|celeste|safira/i, hex: '#38bdf8' },
    { re: /ciano|cyan|turquesa/i, hex: '#22d3ee' },
    { re: /dourad|ouro|gold|amarel/i, hex: '#eab308' },
    { re: /verde|green|esmerald/i, hex: '#22c55e' },
    { re: /roxo|violet|purp|lilas|lilás/i, hex: '#a855f7' },
    { re: /laranja|orange|ambar|âmbar/i, hex: '#f97316' },
    { re: /rosa|pink|magenta/i, hex: '#ec4899' },
    { re: /branc|white|gelo|neve/i, hex: '#e2e8f0' },
    { re: /preto|black|obsidian|fosco escuro/i, hex: '#1e293b' },
    { re: /prata|silver|crom|metal|aço|aco|tit[aâ]nio/i, hex: '#94a3b8' },
    { re: /madeira|wood|marrom|carvalh/i, hex: '#92400e' },
    { re: /pedra|stone|concret|cinza|gray/i, hex: '#64748b' },
  ];

  const MODEL_KIND_MATCHERS = [
    { kind: 'spaceship', re: /nave|espaconave|espaçonave|foguete|shuttle|starship|ca[cç]a espacial|spaceship|rocket/i, label: 'Nave Espacial' },
    { kind: 'sword', re: /espada|katana|l[aâ]mina|sabre|adaga|machado|arma branca|sword|blade/i, label: 'Espada / Lâmina' },
    { kind: 'house', re: /casa|cabana|mans[aã]o|edif[ií]cio|pr[eé]dio|arquitet|quarto|sala|house|building/i, label: 'Estrutura Arquitetônica' },
    { kind: 'tower', re: /torre|farol|castelo|obelisk|tower|castle/i, label: 'Torre / Fortaleza' },
    { kind: 'robot', re: /rob[oô]|mech|android|drone|golem|personagem|armadura|boneco|robot/i, label: 'Robô / Mecha' },
    { kind: 'vehicle', re: /carro|ve[ií]culo|moto|tanque|caminh[aã]o|car|vehicle|bike|rover/i, label: 'Veículo 3D' },
    { kind: 'chair', re: /cadeira|mesa|trono|m[oó]vel|banco|estante|chair|table|furniture/i, label: 'Mobiliário' },
    { kind: 'portal', re: /portal|anel|stargate|arcode|arco|ring/i, label: 'Portal Dimensional' },
    { kind: 'crystal', re: /cristal|gema|diamante|artefato|totem|crystal|gem/i, label: 'Cristal / Artefato' },
  ];

  const BLENDER_KEYWORD_RE = /\b(blender|3d|malha|mesh|modelar|modelo\s+3d|cena\s+3d|objeto\s+3d|low\s*poly|high\s*poly|sculpt|extrude|bevel|subdiv|viewport|glb|fbx|bpy)\b/i;
  const BUILD_VERB_RE = /\b(cri[ea]\w*|fa[çc]\w*|mont\w*|constru\w*|model\w*|ger[ae]\w*|desenh\w*|build|make|create|design|preview|visualiz\w*|test\w*|mostr\w*)\b/i;
  const OBJECT_NOUN_RE = /(nave|espaconave|espaçonave|foguete|espada|katana|casa|cabana|pr[eé]dio|torre|castelo|rob[oô]|mech|drone|carro|moto|tanque|cadeira|mesa|trono|portal|cristal|diamante|artefato|arma|cubo|esfera|cilindro|cena|objeto|modelo)/i;

  function isBlenderBuildPrompt(text) {
    const raw = String(text || '').trim();
    if (!raw || raw.length < 4) return false;
    if (BLENDER_KEYWORD_RE.test(raw)) {
      if (/\b(desconect|erro|bug|ajuda|como instalar|oque|o que [eé])\b/i.test(raw) && !BUILD_VERB_RE.test(raw)) {
        return false;
      }
      return true;
    }
    return BUILD_VERB_RE.test(raw) && OBJECT_NOUN_RE.test(raw);
  }

  function pickPalette(prompt, modelKind) {
    const text = String(prompt || '');
    const hits = [];
    for (const entry of COLOR_MAP) {
      if (entry.re.test(text)) hits.push(entry.hex);
    }

    const defaults = {
      spaceship: { primary: '#cbd5e1', secondary: '#1e293b', accent: '#38bdf8' },
      sword: { primary: '#94a3b8', secondary: '#334155', accent: '#38bdf8' },
      house: { primary: '#64748b', secondary: '#334155', accent: '#d97706' },
      tower: { primary: '#475569', secondary: '#1e293b', accent: '#38bdf8' },
      robot: { primary: '#94a3b8', secondary: '#1f2937', accent: '#38bdf8' },
      vehicle: { primary: '#334155', secondary: '#0f172a', accent: '#f97316' },
      chair: { primary: '#92400e', secondary: '#1e293b', accent: '#d97706' },
      portal: { primary: '#334155', secondary: '#0f172a', accent: '#38bdf8' },
      crystal: { primary: '#38bdf8', secondary: '#1e293b', accent: '#a855f7' },
      cube_studio: { primary: '#64748b', secondary: '#1e293b', accent: '#38bdf8' },
    };

    const base = defaults[modelKind] || defaults.cube_studio;
    const isMatte = /fosco|matte|madeira|pedra|concreto|clay|argila/i.test(text);
    const isMetallic = /metal|crom|aço|aco|tit[aâ]nio|ferro|ouro|prata|metalic|metálic/i.test(text);
    const isGlass = /vidro|glass|transl[uú]c|cristal|gelo/i.test(text);

    return {
      primary: hits[0] || base.primary,
      secondary: hits[1] || base.secondary,
      accent: hits[2] || (hits[0] ? base.accent : base.accent),
      roughness: isMatte ? 0.84 : (isGlass ? 0.14 : (isMetallic ? 0.28 : 0.48)),
      metalness: isMetallic ? 0.86 : (isMatte ? 0.08 : 0.42),
      glass: isGlass,
    };
  }

  function detectModelKind(prompt) {
    const text = String(prompt || '');
    for (const m of MODEL_KIND_MATCHERS) {
      if (m.re.test(text)) return { kind: m.kind, label: m.label };
    }
    return { kind: 'cube_studio', label: 'Estudo de Geometria 3D' };
  }

  function buildCompositeParts(kind) {
    switch (kind) {
      case 'spaceship':
        return [
          { name: 'Fuselagem Central', shape: 'cylinder', size: [0.55, 0.72, 2.8, 12], pos: [0, 0.85, 0], rot: [Math.PI / 2, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Nariz Aerodinâmico', shape: 'cone', size: [0.55, 1.1, 12], pos: [0, 0.85, 1.95], rot: [Math.PI / 2, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Canopy Frontal', shape: 'sphere', size: [0.36, 16, 12], scale: [0.95, 0.65, 1.8], pos: [0, 1.24, 0.75], rot: [0, 0, 0], role: 'secondary', mat: 'glass' },
          { name: 'Asa Esquerda', shape: 'box', size: [2.2, 0.09, 1.25], pos: [-1.45, 0.78, -0.35], rot: [0, -0.22, -0.06], role: 'secondary', mat: 'trim' },
          { name: 'Asa Direita', shape: 'box', size: [2.2, 0.09, 1.25], pos: [1.45, 0.78, -0.35], rot: [0, 0.22, 0.06], role: 'secondary', mat: 'trim' },
          { name: 'Estabilizador Vertical', shape: 'box', size: [0.09, 0.78, 0.95], pos: [0, 1.38, -1.0], rot: [0.22, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Propulsor Esquerdo', shape: 'cylinder', size: [0.24, 0.3, 0.75, 12], pos: [-0.52, 0.72, -1.52], rot: [Math.PI / 2, 0, 0], role: 'accent', mat: 'trim' },
          { name: 'Propulsor Direito', shape: 'cylinder', size: [0.24, 0.3, 0.75, 12], pos: [0.52, 0.72, -1.52], rot: [Math.PI / 2, 0, 0], role: 'accent', mat: 'trim' },
          { name: 'Núcleo de Plasma', shape: 'torus', size: [0.26, 0.045, 10, 24], pos: [0, 0.72, -1.88], rot: [0, 0, 0], role: 'accent', mat: 'emissive' },
        ];
      case 'sword':
        return [
          { name: 'Pedestal de Apoio', shape: 'cylinder', size: [0.95, 1.05, 0.16, 20], pos: [0, 0.08, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Pomo Metálico', shape: 'octahedron', size: [0.16, 0], pos: [0, 0.48, 0], rot: [0, 0.4, 0], role: 'accent', mat: 'trim' },
          { name: 'Empunhadura', shape: 'cylinder', size: [0.085, 0.095, 0.82, 12], pos: [0, 0.98, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Guarda Central', shape: 'box', size: [1.02, 0.13, 0.24], pos: [0, 1.44, 0], rot: [0, 0, 0], role: 'accent', mat: 'trim' },
          { name: 'Anel de Energia', shape: 'torus', size: [0.16, 0.03, 10, 24], pos: [0, 1.44, 0], rot: [Math.PI / 2, 0, 0], role: 'accent', mat: 'emissive' },
          { name: 'Lâmina Principal', shape: 'box', size: [0.22, 2.1, 0.055], pos: [0, 2.55, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Fio Luminoso', shape: 'box', size: [0.04, 1.85, 0.07], pos: [0, 2.52, 0], rot: [0, 0, 0], role: 'accent', mat: 'emissive' },
          { name: 'Ponta Chanfrada', shape: 'cone', size: [0.155, 0.45, 4], pos: [0, 3.82, 0], rot: [0, Math.PI / 4, 0], role: 'primary', mat: 'body' },
        ];
      case 'house':
        return [
          { name: 'Base Estrutural', shape: 'box', size: [3.2, 0.2, 2.6], pos: [0, 0.1, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Volume Principal', shape: 'box', size: [2.5, 1.35, 1.9], pos: [-0.1, 0.87, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Mezanino Superior', shape: 'box', size: [1.65, 0.95, 1.55], pos: [0.35, 2.02, -0.05], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Laje / Cobertura', shape: 'box', size: [2.05, 0.12, 1.95], pos: [0.35, 2.55, -0.05], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Beiral Inferior', shape: 'box', size: [2.9, 0.1, 2.3], pos: [-0.1, 1.58, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Porta Principal', shape: 'box', size: [0.46, 0.88, 0.08], pos: [-0.55, 0.64, 0.97], rot: [0, 0, 0], role: 'accent', mat: 'trim' },
          { name: 'Janela Panorâmica', shape: 'box', size: [1.1, 0.56, 0.08], pos: [0.45, 0.95, 0.97], rot: [0, 0, 0], role: 'accent', mat: 'glass' },
          { name: 'Vidro Superior', shape: 'box', size: [1.15, 0.52, 0.08], pos: [0.35, 2.05, 0.74], rot: [0, 0, 0], role: 'accent', mat: 'emissive' },
        ];
      case 'tower':
        return [
          { name: 'Fundação Octogonal', shape: 'cylinder', size: [1.35, 1.55, 0.36, 8], pos: [0, 0.18, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Corpo Inferior', shape: 'cylinder', size: [0.85, 1.05, 1.65, 8], pos: [0, 1.18, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Anel de Observação', shape: 'cylinder', size: [1.05, 0.98, 0.28, 12], pos: [0, 2.1, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Torre Superior', shape: 'cylinder', size: [0.58, 0.76, 1.35, 8], pos: [0, 2.9, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Cúpula / Topo', shape: 'cone', size: [0.76, 0.95, 8], pos: [0, 4.02, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Farol Energético', shape: 'torus', size: [0.64, 0.06, 10, 28], pos: [0, 2.38, 0], rot: [Math.PI / 2, 0, 0], role: 'accent', mat: 'emissive' },
          { name: 'Antena Central', shape: 'cylinder', size: [0.04, 0.06, 0.85, 8], pos: [0, 4.65, 0], rot: [0, 0, 0], role: 'accent', mat: 'emissive' },
        ];
      case 'robot':
        return [
          { name: 'Base / Pés', shape: 'box', size: [1.05, 0.16, 0.66], pos: [0, 0.08, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Perna Esquerda', shape: 'box', size: [0.3, 0.95, 0.34], pos: [-0.28, 0.63, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Perna Direita', shape: 'box', size: [0.3, 0.95, 0.34], pos: [0.28, 0.63, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Torso Blindado', shape: 'box', size: [1.06, 1.0, 0.62], pos: [0, 1.6, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Núcleo Peitoral', shape: 'torus', size: [0.18, 0.045, 10, 20], pos: [0, 1.66, 0.33], rot: [0, 0, 0], role: 'accent', mat: 'emissive' },
          { name: 'Braço Esquerdo', shape: 'cylinder', size: [0.14, 0.16, 0.92, 10], pos: [-0.72, 1.54, 0], rot: [0, 0, 0.14], role: 'secondary', mat: 'trim' },
          { name: 'Braço Direito', shape: 'cylinder', size: [0.14, 0.16, 0.92, 10], pos: [0.72, 1.54, 0], rot: [0, 0, -0.14], role: 'secondary', mat: 'trim' },
          { name: 'Cabeça', shape: 'box', size: [0.62, 0.48, 0.52], pos: [0, 2.38, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Visor Óptico', shape: 'box', size: [0.46, 0.14, 0.06], pos: [0, 2.4, 0.27], rot: [0, 0, 0], role: 'accent', mat: 'emissive' },
        ];
      case 'vehicle':
        return [
          { name: 'Chassi Principal', shape: 'box', size: [1.58, 0.42, 3.0], pos: [0, 0.52, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Cabine Aerodinâmica', shape: 'box', size: [1.34, 0.52, 1.48], pos: [0, 0.98, -0.15], rot: [0, 0, 0], role: 'secondary', mat: 'glass' },
          { name: 'Capô Dianteiro', shape: 'box', size: [1.46, 0.16, 0.92], pos: [0, 0.78, 1.0], rot: [0.1, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Aerofólio Traseiro', shape: 'box', size: [1.52, 0.08, 0.34], pos: [0, 1.02, -1.35], rot: [-0.14, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Roda Dianteira E', shape: 'cylinder', size: [0.34, 0.34, 0.24, 18], pos: [-0.84, 0.34, 0.95], rot: [0, 0, Math.PI / 2], role: 'secondary', mat: 'trim' },
          { name: 'Roda Dianteira D', shape: 'cylinder', size: [0.34, 0.34, 0.24, 18], pos: [0.84, 0.34, 0.95], rot: [0, 0, Math.PI / 2], role: 'secondary', mat: 'trim' },
          { name: 'Roda Traseira E', shape: 'cylinder', size: [0.34, 0.34, 0.24, 18], pos: [-0.84, 0.34, -0.95], rot: [0, 0, Math.PI / 2], role: 'secondary', mat: 'trim' },
          { name: 'Roda Traseira D', shape: 'cylinder', size: [0.34, 0.34, 0.24, 18], pos: [0.84, 0.34, -0.95], rot: [0, 0, Math.PI / 2], role: 'secondary', mat: 'trim' },
          { name: 'Barra de Farol', shape: 'box', size: [1.26, 0.09, 0.08], pos: [0, 0.58, 1.52], rot: [0, 0, 0], role: 'accent', mat: 'emissive' },
        ];
      case 'chair':
        return [
          { name: 'Assento Ergonômico', shape: 'box', size: [1.3, 0.12, 1.24], pos: [0, 0.95, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Encosto', shape: 'box', size: [1.3, 1.18, 0.12], pos: [0, 1.58, -0.56], rot: [-0.08, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Perna FE', shape: 'cylinder', size: [0.06, 0.05, 0.95, 10], pos: [-0.52, 0.475, 0.48], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Perna FD', shape: 'cylinder', size: [0.06, 0.05, 0.95, 10], pos: [0.52, 0.475, 0.48], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Perna TE', shape: 'cylinder', size: [0.06, 0.05, 0.95, 10], pos: [-0.52, 0.475, -0.48], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Perna TD', shape: 'cylinder', size: [0.06, 0.05, 0.95, 10], pos: [0.52, 0.475, -0.48], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Travessa Central', shape: 'box', size: [1.0, 0.06, 0.06], pos: [0, 0.35, 0], rot: [0, 0, 0], role: 'accent', mat: 'trim' },
        ];
      case 'portal':
        return [
          { name: 'Plataforma Base', shape: 'box', size: [3.1, 0.22, 1.8], pos: [0, 0.11, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Anel Externo', shape: 'torus', size: [1.42, 0.18, 14, 36], pos: [0, 1.64, 0], rot: [0, 0, 0], role: 'primary', mat: 'body' },
          { name: 'Anel de Energia', shape: 'torus', size: [1.18, 0.06, 12, 36], pos: [0, 1.64, 0], rot: [0, 0, 0], role: 'accent', mat: 'emissive' },
          { name: 'Pilar Esquerdo', shape: 'box', size: [0.32, 1.25, 0.46], pos: [-1.35, 0.82, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Pilar Direito', shape: 'box', size: [0.32, 1.25, 0.46], pos: [1.35, 0.82, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Espelho do Portal', shape: 'cylinder', size: [1.14, 1.14, 0.03, 32], pos: [0, 1.64, 0], rot: [Math.PI / 2, 0, 0], role: 'accent', mat: 'glass' },
        ];
      case 'crystal':
        return [
          { name: 'Base Mineral', shape: 'cylinder', size: [1.0, 1.22, 0.28, 8], pos: [0, 0.14, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Cristal Central', shape: 'octahedron', size: [0.95, 0], scale: [0.72, 1.85, 0.72], pos: [0, 1.68, 0], rot: [0, 0.35, 0], role: 'primary', mat: 'glass' },
          { name: 'Shard Lateral E', shape: 'cone', size: [0.34, 1.25, 6], pos: [-0.62, 0.78, 0.2], rot: [0.12, 0.3, 0.42], role: 'accent', mat: 'emissive' },
          { name: 'Shard Lateral D', shape: 'cone', size: [0.3, 1.12, 6], pos: [0.64, 0.72, -0.15], rot: [-0.14, 0.5, -0.38], role: 'primary', mat: 'glass' },
          { name: 'Anel Orbital', shape: 'torus', size: [1.18, 0.035, 10, 32], pos: [0, 1.68, 0], rot: [1.12, 0.24, 0], role: 'accent', mat: 'emissive' },
        ];
      default:
        return [
          { name: 'Base de Estúdio', shape: 'cylinder', size: [1.35, 1.48, 0.18, 24], pos: [0, 0.09, 0], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
          { name: 'Bloco Primário', shape: 'box', size: [1.28, 1.28, 1.28], pos: [0, 0.86, 0], rot: [0, 0.35, 0], role: 'primary', mat: 'body' },
          { name: 'Núcleo Flutuante', shape: 'dodecahedron', size: [0.46, 0], pos: [0, 1.98, 0], rot: [0.2, 0.4, 0], role: 'accent', mat: 'glass' },
          { name: 'Anel de Referência', shape: 'torus', size: [1.05, 0.04, 10, 36], pos: [0, 0.86, 0], rot: [Math.PI / 2, 0, 0], role: 'accent', mat: 'emissive' },
          { name: 'Marcador Frontal', shape: 'cone', size: [0.22, 0.42, 8], pos: [0, 0.39, 1.02], rot: [0, 0, 0], role: 'secondary', mat: 'trim' },
        ];
    }
  }

  function shapeToBlenderPrimitive(shape) {
    if (shape === 'box') return 'cube';
    if (shape === 'cylinder') return 'cylinder';
    if (shape === 'cone') return 'cone';
    if (shape === 'torus') return 'torus';
    if (shape === 'sphere' || shape === 'octahedron' || shape === 'dodecahedron') return 'uv_sphere';
    return 'cube';
  }

  function buildBlenderPreviewBlueprint(rawPrompt, opts = {}) {
    const prompt = String(rawPrompt || '').trim() || 'Modelo 3D de estúdio';
    const { kind, label } = detectModelKind(prompt);
    const palette = pickPalette(prompt, kind);
    const parts = buildCompositeParts(kind);
    const id = `bp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const blenderCommands = [
      { type: 'setup_studio_lighting', preset: 'three_point_dark' },
      ...parts.map((p, idx) => ({
        type: 'create_mesh',
        name: p.name.replace(/[^\w\s-]/g, '').trim() || `Part_${idx + 1}`,
        primitive: shapeToBlenderPrimitive(p.shape),
        location: p.pos,
        rotation: p.rot,
        scale: p.scale || [1, 1, 1],
      })),
      {
        type: 'set_material',
        target: parts[0]?.name || 'Object',
        color: palette.primary,
        roughness: palette.roughness,
        metalness: palette.metalness,
      },
      {
        type: 'add_modifier',
        target: parts[0]?.name || 'Object',
        modifier: 'BEVEL',
        width: 0.03,
        segments: 2,
      },
    ];

    const steps = [
      'Preparando iluminação de estúdio de 3 pontos e grade espacial',
      ...parts.map((p) => `Adicionando ${p.name}`),
      'Aplicando materiais PBR e organizando lote /batch para o Blender',
    ];

    return {
      id,
      title: opts.title || label,
      modelKind: kind,
      prompt,
      summary: `Preview 3D interativo (${parts.length} peças) pronto para orbitar no chat e enviar em lote ao Blender Android 5.3.0.`,
      palette,
      parts,
      blenderCommands,
      steps,
      createdAt: Date.now(),
    };
  }

  return {
    isBlenderBuildPrompt,
    detectModelKind,
    pickPalette,
    buildBlenderPreviewBlueprint,
  };
}));
