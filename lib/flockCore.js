const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Accounts = require('./accountsCore');
const DurableState = require('./durableStateStore');

const ROOT_DIR = path.resolve(__dirname, '..');
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

const FLOCK_CATEGORIES = [
  { id: 'all', label: 'Tudo', slot: null },
  { id: 'avatar_decoration', label: 'Decorações de Avatar', slot: 'avatarDecoration' },
  { id: 'profile_frame', label: 'Molduras de Perfil', slot: 'profileFrame' },
  { id: 'nameplate', label: 'Placas de Nome', slot: 'nameplate' },
  { id: 'animated_banner', label: 'Banners Animados', slot: 'animatedBanner' },
  { id: 'profile_effect', label: 'Efeitos de Perfil', slot: 'profileEffect' },
  { id: 'profile_theme', label: 'Temas de Perfil', slot: 'profileTheme' },
  { id: 'mascot', label: 'Mascotes', slot: 'mascot' },
  { id: 'server_decoration', label: 'Decorações de Servidor', slot: 'serverDecoration' },
  { id: 'badge', label: 'Insígnias e Conquistas', slot: 'badge' },
  { id: 'reaction_effect', label: 'Reações Animadas', slot: 'reactionEffect' },
];

const FLOCK_COLLECTIONS = [
  { id: 'all', label: 'Todas as Coleções', accent: '#a855f7' },
  { id: 'celestial', label: 'Coleção Celestial', subtitle: 'Decore seu perfil com o brilho das estrelas.', accent: '#818cf8' },
  { id: 'sakura', label: 'Coleção Sakura', subtitle: 'Flores que nunca caem.', accent: '#f472b6' },
  { id: 'galaxia', label: 'Coleção Galáxia', subtitle: 'Explore o infinito.', accent: '#818cf8' },
  { id: 'gotica', label: 'Coleção Gótica', subtitle: 'Beleza no escuro.', accent: '#a855f7' },
  { id: 'gamer', label: 'Coleção Gamer', subtitle: 'Jogue com estilo.', accent: '#22d3ee' },
  { id: 'natureza', label: 'Coleção Natureza', subtitle: 'Respire a calmaria.', accent: '#34d399' },
  { id: 'retro', label: 'Coleção Retrô', subtitle: 'O passado vive aqui.', accent: '#f59e0b' },
  { id: 'fofo', label: 'Coleção Fofo', subtitle: 'Pequenos detalhes, grande charme.', accent: '#fb7185' },
  { id: 'mistica', label: 'Coleção Mística', subtitle: 'Mistério em cada detalhe.', accent: '#c084fc' },
  { id: 'sombras', label: 'Sombras Eternas', subtitle: 'Profundidade da noite.', accent: '#9333ea' },
  { id: 'cyber', label: 'Cyber Dreams', subtitle: 'Futuro de neon.', accent: '#06b6d4' },
  { id: 'medieval', label: 'Era Medieval', subtitle: 'Heráldica e nobreza.', accent: '#eab308' },
  { id: 'oceano', label: 'Oceano Profundo', subtitle: 'Mares abissais.', accent: '#38bdf8' },
];

const FLOCK_CATALOG = [
  // Avatar Decorations
  {
    id: 'av_aura_estelar',
    name: 'Aura Estelar',
    description: 'Brilho cósmico animado em torno do avatar com estrelas orbitais.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'celestial',
    rarity: 'lendário',
    priceVeyra: 1200,
    colors: ['#818cf8', '#c084fc', '#f472b6'],
    visualKey: 'stellar-aura',
    previewIcon: '✦',
    featured: true,
  },
  {
    id: 'av_sakura_coroa',
    name: 'Flores de Cerejeira',
    description: 'Pétalas de sakura em rotação suave com flores luminosas.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'sakura',
    rarity: 'épico',
    priceVeyra: 800,
    colors: ['#f472b6', '#fda4af', '#c084fc'],
    visualKey: 'sakura-ring',
    previewIcon: '🌸',
    featured: true,
  },
  {
    id: 'av_gato_astral',
    name: 'Orelhas Neko Astral',
    description: 'Orelhas felinas neon com contorno cósmico reativo.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'fofo',
    rarity: 'épico',
    priceVeyra: 950,
    colors: ['#c084fc', '#38bdf8', '#f472b6'],
    visualKey: 'cat-ears',
    previewIcon: '🐱',
    featured: true,
  },
  {
    id: 'av_borboletas_vivas',
    name: 'Borboletas Etéreas',
    description: 'Asas violetas e anéis cintilantes inspirados no reino encantado.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 900,
    colors: ['#a855f7', '#38bdf8', '#e879f9'],
    visualKey: 'butterfly-ring',
    previewIcon: '🦋',
    featured: false,
  },
  {
    id: 'av_coroa_real',
    name: 'Coroa Real Celestial',
    description: 'Coroa dourada flutuante com gemas roxas de nobreza.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'medieval',
    rarity: 'lendário',
    priceVeyra: 1400,
    colors: ['#fbbf24', '#a855f7', '#fde047'],
    visualKey: 'royal-crown',
    previewIcon: '👑',
    featured: false,
  },
  {
    id: 'av_eco_lunar',
    name: 'Eco Lunar',
    description: 'Crescentes prateados e constelações em órbita noturna.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'sombras',
    rarity: 'raro',
    priceVeyra: 680,
    colors: ['#6366f1', '#cbd5e1', '#a855f7'],
    visualKey: 'lunar-echo',
    previewIcon: '🌙',
    featured: false,
  },
  {
    id: 'av_headset_cyber',
    name: 'Headset Cyber Dreams',
    description: 'Fones futuristas com equalizador neon em volta do rosto.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'cyber',
    rarity: 'raro',
    priceVeyra: 620,
    colors: ['#22d3ee', '#a855f7', '#0ea5e9'],
    visualKey: 'cyber-headset',
    previewIcon: '🎧',
    featured: false,
  },
  {
    id: 'av_correntes_sombrias',
    name: 'Correntes do Abismo',
    description: 'Elo sombrio prismático com chama violeta profunda.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'sombras',
    rarity: 'épico',
    priceVeyra: 880,
    colors: ['#7c3aed', '#1e1b4b', '#e879f9'],
    visualKey: 'shadow-chains',
    previewIcon: '⛓️',
    featured: false,
  },

  // Profile Frames
  {
    id: 'fr_arcano_estrelar',
    name: 'Moldura Arcana Estelar',
    description: 'Moldura ornamentada com cristais azuis e cantos brilhantes.',
    category: 'profile_frame',
    slot: 'profileFrame',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 750,
    colors: ['#60a5fa', '#a855f7', '#f0abfc'],
    visualKey: 'frame-arcane',
    previewIcon: '💠',
    featured: false,
  },
  {
    id: 'fr_jardim_sakura',
    name: 'Moldura Jardim Sakura',
    description: 'Ramos floridos envolvendo seu cartão de perfil.',
    category: 'profile_frame',
    slot: 'profileFrame',
    collection: 'sakura',
    rarity: 'raro',
    priceVeyra: 580,
    colors: ['#f472b6', '#fbcfe8', '#9333ea'],
    visualKey: 'frame-sakura',
    previewIcon: '🌺',
    featured: false,
  },
  {
    id: 'fr_cyber_pulse',
    name: 'Moldura Cyber Pulse',
    description: 'Bordas tecnológicas angulares com escaneamento contínuo.',
    category: 'profile_frame',
    slot: 'profileFrame',
    collection: 'cyber',
    rarity: 'raro',
    priceVeyra: 640,
    colors: ['#22d3ee', '#818cf8', '#06b6d4'],
    visualKey: 'frame-cyber',
    previewIcon: '⚡',
    featured: false,
  },
  {
    id: 'fr_era_medieval',
    name: 'Moldura Brasão Real',
    description: 'Filigrana dourada com detalhes heráldicos luminosos.',
    category: 'profile_frame',
    slot: 'profileFrame',
    collection: 'medieval',
    rarity: 'épico',
    priceVeyra: 820,
    colors: ['#eab308', '#f59e0b', '#7c3aed'],
    visualKey: 'frame-medieval',
    previewIcon: '🛡️',
    featured: false,
  },

  // Nameplates
  {
    id: 'np_asa_celestial',
    name: 'Placa Asas Celestiais',
    description: 'Placa luminosa com asas prateadas e gradiente violeta no nome.',
    category: 'nameplate',
    slot: 'nameplate',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 520,
    colors: ['#c084fc', '#60a5fa', '#f8fafc'],
    visualKey: 'plate-wings',
    previewIcon: '🪽',
    featured: true,
  },
  {
    id: 'np_sakura_seda',
    name: 'Placa Seda Sakura',
    description: 'Faixa translúcida rosa-lilás com pétalas brilhantes ao redor do nome.',
    category: 'nameplate',
    slot: 'nameplate',
    collection: 'sakura',
    rarity: 'raro',
    priceVeyra: 440,
    colors: ['#f472b6', '#e879f9', '#fdf2f8'],
    visualKey: 'plate-sakura',
    previewIcon: '🌷',
    featured: false,
  },
  {
    id: 'np_cyber_holo',
    name: 'Placa Neon Holográfica',
    description: 'Tipografia futurista em placa ciano-magenta de alto contraste.',
    category: 'nameplate',
    slot: 'nameplate',
    collection: 'cyber',
    rarity: 'raro',
    priceVeyra: 480,
    colors: ['#22d3ee', '#c084fc', '#f472b6'],
    visualKey: 'plate-cyber',
    previewIcon: '💠',
    featured: false,
  },

  // Animated Banners
  {
    id: 'bn_nebulosa_aurora',
    name: 'Nebulosa & Planetas',
    description: 'Horizonte cósmico animado com anéis planetários e estrelas cadentes.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'celestial',
    rarity: 'lendário',
    priceVeyra: 1100,
    colors: ['#312e81', '#7c3aed', '#38bdf8'],
    visualKey: 'banner-nebula',
    previewIcon: '🪐',
    featured: true,
  },
  {
    id: 'bn_sakura_luar',
    name: 'Cerejeira ao Luar',
    description: 'Paisagem serena com cerejeira florida sob lua gigante cintilante.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'sakura',
    rarity: 'épico',
    priceVeyra: 860,
    colors: ['#581c87', '#ec4899', '#fbcfe8'],
    visualKey: 'banner-sakura',
    previewIcon: '🌙',
    featured: false,
  },
  {
    id: 'bn_cyber_horizonte',
    name: 'Horizonte Cyber Noturno',
    description: 'Arranha-céus neon com reflexos roxos e ciano em movimento.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'cyber',
    rarity: 'épico',
    priceVeyra: 890,
    colors: ['#0f172a', '#22d3ee', '#a855f7'],
    visualKey: 'banner-cyber',
    previewIcon: '🌆',
    featured: false,
  },
  {
    id: 'bn_oceano_profundo',
    name: 'Águas Bioluminescentes',
    description: 'Águas-vivas luminosas em mar profundo e calmaria azulada.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'oceano',
    rarity: 'raro',
    priceVeyra: 720,
    colors: ['#0c4a6e', '#38bdf8', '#818cf8'],
    visualKey: 'banner-ocean',
    previewIcon: '🪼',
    featured: false,
  },
  {
    id: 'bn_floresta_viva',
    name: 'Bosque Encantado',
    description: 'Árvores luminosas e vagalumes esmeralda animados.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'natureza',
    rarity: 'raro',
    priceVeyra: 690,
    colors: ['#064e3b', '#34d399', '#a7f3d0'],
    visualKey: 'banner-forest',
    previewIcon: '🌿',
    featured: false,
  },

  // Profile Effects
  {
    id: 'ef_borboletas_perfil',
    name: 'Enxame de Borboletas',
    description: 'Efeito de entrada com borboletas luminosas sobre o cartão de perfil.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'celestial',
    rarity: 'lendário',
    priceVeyra: 1050,
    colors: ['#a855f7', '#60a5fa', '#f472b6'],
    visualKey: 'fx-butterflies',
    previewIcon: '🦋',
    featured: true,
  },
  {
    id: 'ef_chuva_sakura',
    name: 'Chuva de Pétalas',
    description: 'Pétalas rosadas caindo suavemente ao abrir seu perfil.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'sakura',
    rarity: 'épico',
    priceVeyra: 780,
    colors: ['#f472b6', '#fbcfe8', '#c084fc'],
    visualKey: 'fx-sakura',
    previewIcon: '🌸',
    featured: false,
  },
  {
    id: 'ef_chamas_fantasmas',
    name: 'Chamas Fantasmas',
    description: 'Brasas etéreas violeta e âmbar subindo pelo fundo do perfil.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'sombras',
    rarity: 'épico',
    priceVeyra: 920,
    colors: ['#f97316', '#9333ea', '#f43f5e'],
    visualKey: 'fx-flames',
    previewIcon: '🔥',
    featured: false,
  },
  {
    id: 'ef_coracoes_pastel',
    name: 'Corações Estelares',
    description: 'Partículas doces em forma de coração e estrelas cintilantes.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'fofo',
    rarity: 'raro',
    priceVeyra: 540,
    colors: ['#fb7185', '#f472b6', '#fde047'],
    visualKey: 'fx-hearts',
    previewIcon: '💖',
    featured: false,
  },

  // Profile Themes
  {
    id: 'th_sonhos_pastel',
    name: 'Tema Sonhos Pastel',
    description: 'Paleta lilás-rosa aveludada com brilho sonhador em todo o perfil.',
    category: 'profile_theme',
    slot: 'profileTheme',
    collection: 'fofo',
    rarity: 'raro',
    priceVeyra: 500,
    colors: ['#f472b6', '#c084fc', '#1e1038'],
    visualKey: 'theme-pastel',
    previewIcon: '✨',
    featured: false,
  },
  {
    id: 'th_sombras_eternas',
    name: 'Tema Sombras Eternas',
    description: 'Estilo gótico noturno de alto contraste com realce ametista.',
    category: 'profile_theme',
    slot: 'profileTheme',
    collection: 'sombras',
    rarity: 'épico',
    priceVeyra: 680,
    colors: ['#7c3aed', '#4c1d95', '#0b0616'],
    visualKey: 'theme-sombras',
    previewIcon: '🖤',
    featured: false,
  },
  {
    id: 'th_cyber_dreams',
    name: 'Tema Cyber Dreams',
    description: 'Gradiente futurista ciano & violeta com grade espacial.',
    category: 'profile_theme',
    slot: 'profileTheme',
    collection: 'cyber',
    rarity: 'épico',
    priceVeyra: 650,
    colors: ['#22d3ee', '#a855f7', '#081226'],
    visualKey: 'theme-cyber',
    previewIcon: '🌆',
    featured: false,
  },
  {
    id: 'th_natureza_viva',
    name: 'Tema Natureza Viva',
    description: 'Tons esmeralda profundos com atmosfera orgânica iluminada.',
    category: 'profile_theme',
    slot: 'profileTheme',
    collection: 'natureza',
    rarity: 'raro',
    priceVeyra: 560,
    colors: ['#34d399', '#10b981', '#062820'],
    visualKey: 'theme-nature',
    previewIcon: '🍃',
    featured: false,
  },

  // Mascots
  {
    id: 'ms_passaro_flock',
    name: 'Pássaro FLOCK Estelar',
    description: 'O mascote oficial fofo do FLOCK com fones e brilho violeta.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'celestial',
    rarity: 'comum',
    priceVeyra: 180,
    colors: ['#a855f7', '#c084fc', '#f8fafc'],
    visualKey: 'mascot-bird',
    previewIcon: '🕊️',
    featured: true,
  },
  {
    id: 'ms_gatinho_astral',
    name: 'Gatinho Astral',
    description: 'Companheiro felino cósmico que repousa no seu cartão de perfil.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'fofo',
    rarity: 'épico',
    priceVeyra: 600,
    colors: ['#e9d5ff', '#a855f7', '#f472b6'],
    visualKey: 'mascot-cat',
    previewIcon: '🐱',
    featured: false,
  },
  {
    id: 'ms_gato_sombrio',
    name: 'Gato das Sombras',
    description: 'Felino misterioso de olhos neon acompanhando suas mensagens.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'sombras',
    rarity: 'raro',
    priceVeyra: 490,
    colors: ['#1e1b4b', '#a855f7', '#f0abfc'],
    visualKey: 'mascot-shadow-cat',
    previewIcon: '🐈‍⬛',
    featured: false,
  },
  {
    id: 'ms_raposa_sakura',
    name: 'Raposinha Sakura',
    description: 'Companheira amigável com aura quente e cauda cintilante.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'sakura',
    rarity: 'raro',
    priceVeyra: 470,
    colors: ['#fb923c', '#f472b6', '#fef3c7'],
    visualKey: 'mascot-fox',
    previewIcon: '🦊',
    featured: false,
  },
  {
    id: 'ms_dragao_cosmico',
    name: 'Dragão Bebê Cósmico',
    description: 'Pequeno dragão azulado guardião de comunidades.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'medieval',
    rarity: 'lendário',
    priceVeyra: 980,
    colors: ['#3b82f6', '#818cf8', '#c084fc'],
    visualKey: 'mascot-dragon',
    previewIcon: '🐉',
    featured: false,
  },
  {
    id: 'ms_fantasma_neon',
    name: 'Fantasminha Estelar',
    description: 'Companheiro etéreo sorridente estilo retrô arcade.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'retro',
    rarity: 'comum',
    priceVeyra: 210,
    colors: ['#e2e8f0', '#a855f7', '#38bdf8'],
    visualKey: 'mascot-ghost',
    previewIcon: '👻',
    featured: false,
  },

  // Server Decorations
  {
    id: 'sv_arvore_celestial',
    name: 'Árvore Estelar do Servidor',
    description: 'Emblema luminoso para destacar sua comunidade no FLOCK.',
    category: 'server_decoration',
    slot: 'serverDecoration',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 760,
    colors: ['#818cf8', '#c084fc', '#38bdf8'],
    visualKey: 'srv-tree',
    previewIcon: '🌌',
    featured: false,
  },
  {
    id: 'sv_portal_torii',
    name: 'Portal Torii Sakura',
    description: 'Selo tradicional iluminado com pétalas rosas para comunidades.',
    category: 'server_decoration',
    slot: 'serverDecoration',
    collection: 'sakura',
    rarity: 'épico',
    priceVeyra: 710,
    colors: ['#ec4899', '#a855f7', '#fde047'],
    visualKey: 'srv-torii',
    previewIcon: '⛩️',
    featured: false,
  },
  {
    id: 'sv_coroa_comunidade',
    name: 'Coroa Fundador FLOCK',
    description: 'Decoração dourada real para comunidades em destaque.',
    category: 'server_decoration',
    slot: 'serverDecoration',
    collection: 'medieval',
    rarity: 'lendário',
    priceVeyra: 1050,
    colors: ['#f59e0b', '#fbbf24', '#7c3aed'],
    visualKey: 'srv-crown',
    previewIcon: '👑',
    featured: false,
  },

  // Badges
  {
    id: 'bg_colecionador_supremo',
    name: 'Insígnia Colecionador',
    description: 'Escudo cristalino exclusivo para colecionadores da Loja FLOCK.',
    category: 'badge',
    slot: 'badge',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 450,
    colors: ['#fbbf24', '#a855f7', '#60a5fa'],
    visualKey: 'badge-collector',
    previewIcon: '🏆',
    featured: false,
  },
  {
    id: 'bg_estrela_arcade',
    name: 'Insígnia Estrela Retrô',
    description: 'Medalha brilhante com aura dourada de destaque.',
    category: 'badge',
    slot: 'badge',
    collection: 'retro',
    rarity: 'raro',
    priceVeyra: 320,
    colors: ['#f59e0b', '#fb7185', '#fef08a'],
    visualKey: 'badge-star',
    previewIcon: '🌟',
    featured: false,
  },

  // Reaction Effects
  {
    id: 'rx_pulso_neon',
    name: 'Reações Pulso Neon',
    description: 'Corações, estrelas e chamas animadas nas interações do feed.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'cyber',
    rarity: 'raro',
    priceVeyra: 360,
    colors: ['#f472b6', '#22d3ee', '#fbbf24'],
    visualKey: 'rx-neon',
    previewIcon: '💫',
    featured: false,
  },
  {
    id: 'rx_patinhas_fofas',
    name: 'Reações Patinhas Cósmicas',
    description: 'Explosão de patinhas e corações roxos ao curtir postagens.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'fofo',
    rarity: 'comum',
    priceVeyra: 240,
    colors: ['#c084fc', '#f472b6', '#fbcfe8'],
    visualKey: 'rx-paws',
    previewIcon: '🐾',
    featured: false,
  },

  // === ITENS OFICIAIS DA REFERÊNCIA (FLOCK REFERÊNCIA 21) ===
  // Decorações de Avatar
  {
    id: 'av_sakura_floral',
    name: 'Grinalda Floral Sakura',
    description: 'Coroa exuberante de flores de cerejeira com pétalas luminosas e laço rosa.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'sakura',
    rarity: 'épico',
    priceVeyra: 480,
    colors: ['#f472b6', '#fda4af', '#ffb6c1'],
    visualKey: 'sakura-ring',
    previewIcon: '🌸',
    featured: true,
  },
  {
    id: 'av_celestial_twigs',
    name: 'Aura Galhos Celestiais',
    description: 'Anel místico de ramos noturnos entrelaçados com brilho de estrelas violetas.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'celestial',
    rarity: 'lendário',
    priceVeyra: 520,
    colors: ['#c084fc', '#818cf8', '#e9d5ff'],
    visualKey: 'celestial-twigs',
    previewIcon: '✨',
    featured: true,
  },
  {
    id: 'av_neko_ribbon',
    name: 'Orelhas Neko com Laço',
    description: 'Orelhas felinas kawaii com laços e sinos dourados luminosos.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'fofo',
    rarity: 'épico',
    priceVeyra: 460,
    colors: ['#f472b6', '#fb7185', '#fbcfe8'],
    visualKey: 'neko-ribbon',
    previewIcon: '🐱',
    featured: true,
  },
  {
    id: 'av_cyber_pulse',
    name: 'Anel Cyber Tech Ciano',
    description: 'Circuito cibernético futurista com pulso rotativo neon azul e ciano.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'gamer',
    rarity: 'raro',
    priceVeyra: 420,
    colors: ['#22d3ee', '#06b6d4', '#a5f3fc'],
    visualKey: 'cyber-ring',
    previewIcon: '⚡',
    featured: true,
  },
  {
    id: 'av_solar_flame',
    name: 'Chamas Solares Douradas',
    description: 'Aura de labaredas douradas solares ardentes com brasas em suspensão.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'celestial',
    rarity: 'lendário',
    priceVeyra: 680,
    colors: ['#f59e0b', '#fbbf24', '#fde68a'],
    visualKey: 'solar-flame',
    previewIcon: '🔥',
    featured: true,
  },
  {
    id: 'av_frost_wings',
    name: 'Asas Glaciais Cristalinas',
    description: 'Asas de gelo e cristais azuis cintilantes com partículas de geada.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 550,
    colors: ['#38bdf8', '#0ea5e9', '#bae6fd'],
    visualKey: 'frost-wings',
    previewIcon: '❄️',
    featured: true,
  },
  {
    id: 'av_rose_ribbon',
    name: 'Coroa Rosas e Laços',
    description: 'Rosas desabrochadas com fitas elegantes de cetim lilás e magenta.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'sakura',
    rarity: 'raro',
    priceVeyra: 490,
    colors: ['#ec4899', '#db2777', '#fdf2f8'],
    visualKey: 'rose-ribbon',
    previewIcon: '🌹',
    featured: true,
  },
  {
    id: 'av_amethyst_butterfly',
    name: 'Borboleta Ametista Real',
    description: 'Asas de borboleta de ametista lapidada com brilho etéreo roxo.',
    category: 'avatar_decoration',
    slot: 'avatarDecoration',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 620,
    colors: ['#a855f7', '#c084fc', '#d8b4fe'],
    visualKey: 'amethyst-butterfly',
    previewIcon: '🦋',
    featured: true,
  },

  // Banners Animados
  {
    id: 'bn_sakura_night',
    name: 'Cerejeira Noturna',
    description: 'Árvore de cerejeira em flor sob céu noturno violeta com pétalas ao vento.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'sakura',
    rarity: 'épico',
    priceVeyra: 750,
    colors: ['#4a044e', '#db2777', '#fbcfe8'],
    visualKey: 'banner-sakura-night',
    previewIcon: '🌸',
    featured: true,
  },
  {
    id: 'bn_moonlit_ocean',
    name: 'Oceano ao Luar',
    description: 'Lua crescente brilhante sobre mar noturno de águas calmas e nuvens cintilantes.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'celestial',
    rarity: 'lendário',
    priceVeyra: 790,
    colors: ['#082f49', '#0284c7', '#7dd3fc'],
    visualKey: 'banner-moonlit-ocean',
    previewIcon: '🌙',
    featured: true,
  },
  {
    id: 'bn_cyber_skyline',
    name: 'Metrópole Cyberpunk',
    description: 'Arranha-céus iluminados em neon púrpura e ciano com tráfego aéreo.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'gamer',
    rarity: 'épico',
    priceVeyra: 820,
    colors: ['#1e1b4b', '#9333ea', '#22d3ee'],
    visualKey: 'banner-cyber-skyline',
    previewIcon: '🌆',
    featured: true,
  },
  {
    id: 'bn_synth_workstation',
    name: 'Setup Retrô Synthwave',
    description: 'Estação de trabalho com monitores CRT, sintetizador e iluminação roxa nostálgica.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'retro',
    rarity: 'raro',
    priceVeyra: 680,
    colors: ['#311042', '#a855f7', '#38bdf8'],
    visualKey: 'banner-synth-workstation',
    previewIcon: '🖥️',
    featured: true,
  },
  {
    id: 'bn_enchanted_forest',
    name: 'Floresta Encantada',
    description: 'Bosque místico de pinheiros sob feixes de luz esmeralda e vagalumes.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'natureza',
    rarity: 'raro',
    priceVeyra: 710,
    colors: ['#022c22', '#059669', '#6ee7b7'],
    visualKey: 'banner-enchanted-forest',
    previewIcon: '🌲',
    featured: true,
  },
  {
    id: 'bn_twilight_lake',
    name: 'Crepúsculo Anime no Lago',
    description: 'Pôr do sol degradê dourado-púrpura com nuvens refletidas nas águas tranquilas.',
    category: 'animated_banner',
    slot: 'animatedBanner',
    collection: 'sakura',
    rarity: 'épico',
    priceVeyra: 740,
    colors: ['#431407', '#ea580c', '#fdba74'],
    visualKey: 'banner-twilight-lake',
    previewIcon: '🌅',
    featured: true,
  },

  // Efeitos de Perfil
  {
    id: 'ef_petalas_sakura',
    name: 'Pétalas Sakura em Queda',
    description: 'Chuva suave de pétalas de cerejeira esvoaçando pela tela do perfil.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'sakura',
    rarity: 'épico',
    priceVeyra: 640,
    colors: ['#f472b6', '#fda4af', '#fff1f2'],
    visualKey: 'fx-sakura-petals',
    previewIcon: '🌸',
    featured: true,
  },
  {
    id: 'ef_borboletas_neon',
    name: 'Borboletas Violeta Neon',
    description: 'Enxame de borboletas luminosas que reagem ao mouse com rastro de luz.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'celestial',
    rarity: 'lendário',
    priceVeyra: 880,
    colors: ['#c084fc', '#a855f7', '#e879f9'],
    visualKey: 'fx-purple-butterflies',
    previewIcon: '🦋',
    featured: true,
  },
  {
    id: 'ef_cyber_matrix',
    name: 'Matriz Digital Cyber',
    description: 'Chuva de dados digitais azuis e grade tridimensional de precisão.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'gamer',
    rarity: 'raro',
    priceVeyra: 580,
    colors: ['#0284c7', '#38bdf8', '#bae6fd'],
    visualKey: 'fx-cyber-matrix',
    previewIcon: '💻',
    featured: true,
  },
  {
    id: 'ef_galaxia_vortex',
    name: 'Vórtice Galáxia Cósmica',
    description: 'Espiral cósmica de nebulosa girando em tons violeta e magenta.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'galaxia',
    rarity: 'lendário',
    priceVeyra: 920,
    colors: ['#4338ca', '#a855f7', '#f43f5e'],
    visualKey: 'fx-galaxy-vortex',
    previewIcon: '🌌',
    featured: true,
  },
  {
    id: 'ef_cidade_neon',
    name: 'Brilho Metrópole Noturna',
    description: 'Feixes de luz vertical e reflexos de neon subindo pelo cartão de perfil.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'gamer',
    rarity: 'épico',
    priceVeyra: 690,
    colors: ['#9333ea', '#ec4899', '#22d3ee'],
    visualKey: 'fx-city-glow',
    previewIcon: '✨',
    featured: true,
  },
  {
    id: 'ef_chamas_inferno',
    name: 'Chamas Douradas & Brasas',
    description: 'Fogo dourado ardente com centelhas subindo dinamicamente.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 770,
    colors: ['#ea580c', '#f59e0b', '#fef08a'],
    visualKey: 'fx-inferno-flames',
    previewIcon: '🔥',
    featured: true,
  },
  {
    id: 'ef_neve_cristalina',
    name: 'Nevasca de Cristais',
    description: 'Flocos de neve hexagonais geométricos descendo com suavidade glacial.',
    category: 'profile_effect',
    slot: 'profileEffect',
    collection: 'natureza',
    rarity: 'raro',
    priceVeyra: 610,
    colors: ['#38bdf8', '#7dd3fc', '#ffffff'],
    visualKey: 'fx-crystal-snow',
    previewIcon: '❄️',
    featured: true,
  },

  // Molduras
  {
    id: 'fr_baroque_gold',
    name: 'Moldura Barroca Dourada',
    description: 'Filigrana real ornamentada com arabescos em ouro e relevo imperial.',
    category: 'profile_frame',
    slot: 'profileFrame',
    collection: 'celestial',
    rarity: 'lendário',
    priceVeyra: 850,
    colors: ['#fbbf24', '#d97706', '#fef08a'],
    visualKey: 'frame-baroque-gold',
    previewIcon: '👑',
    featured: true,
  },
  {
    id: 'fr_frost_crystal',
    name: 'Moldura Cristal Glacial',
    description: 'Estrutura geométrica de gelo lapidado com prismas azuis e reflexo frio.',
    category: 'profile_frame',
    slot: 'profileFrame',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 780,
    colors: ['#38bdf8', '#0284c7', '#e0f2fe'],
    visualKey: 'frame-frost-crystal',
    previewIcon: '💎',
    featured: true,
  },
  {
    id: 'fr_gothic_thorns',
    name: 'Moldura Espinhos Góticos',
    description: 'Galhos espinhosos escuros e elos de corrente de aço negro com detalhes ametista.',
    category: 'profile_frame',
    slot: 'profileFrame',
    collection: 'gotica',
    rarity: 'épico',
    priceVeyra: 720,
    colors: ['#581c87', '#3b0764', '#c084fc'],
    visualKey: 'frame-gothic-thorns',
    previewIcon: '⛓️',
    featured: true,
  },
  {
    id: 'fr_sakura_blossom',
    name: 'Moldura Flor de Cerejeira',
    description: 'Guirlanda retangular de flores rosas suaves decorando a borda do perfil.',
    category: 'profile_frame',
    slot: 'profileFrame',
    collection: 'sakura',
    rarity: 'raro',
    priceVeyra: 690,
    colors: ['#f472b6', '#db2777', '#fdf2f8'],
    visualKey: 'frame-sakura-blossom',
    previewIcon: '🌸',
    featured: true,
  },

  // Placas de Nome (Nameplates)
  {
    id: 'np_cyber_blue',
    name: 'Placa Cyber Neon Azul',
    description: 'Faixa futurista azul brilhante com cantos chanfrados.',
    category: 'nameplate',
    slot: 'nameplate',
    collection: 'gamer',
    rarity: 'raro',
    priceVeyra: 380,
    colors: ['#0284c7', '#38bdf8'],
    visualKey: 'plate-cyber-blue',
    previewIcon: '🔹',
    featured: true,
  },
  {
    id: 'np_purple_wings',
    name: 'Placa Asas Púrpuras',
    description: 'Placa com asas estilizadas em degradê púrpura e cristais violeta.',
    category: 'nameplate',
    slot: 'nameplate',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 490,
    colors: ['#9333ea', '#c084fc'],
    visualKey: 'plate-purple-wings',
    previewIcon: '🪽',
    featured: true,
  },
  {
    id: 'np_regal_crown',
    name: 'Placa Coroa Imperial',
    description: 'Faixa dourada nobre encimada por uma coroa com gemas luminosas.',
    category: 'nameplate',
    slot: 'nameplate',
    collection: 'celestial',
    rarity: 'lendário',
    priceVeyra: 540,
    colors: ['#d97706', '#fbbf24'],
    visualKey: 'plate-regal-crown',
    previewIcon: '👑',
    featured: true,
  },
  {
    id: 'np_cyber_angular',
    name: 'Placa Prisma Angular',
    description: 'Placa angular geométrica com linhas de luz ciano.',
    category: 'nameplate',
    slot: 'nameplate',
    collection: 'gamer',
    rarity: 'raro',
    priceVeyra: 410,
    colors: ['#0891b2', '#22d3ee'],
    visualKey: 'plate-cyber-angular',
    previewIcon: '🔷',
    featured: true,
  },
  {
    id: 'np_sapphire_crystal',
    name: 'Placa Cristal Safira',
    description: 'Faixa com facetamento de safira e realce luminoso azul real.',
    category: 'nameplate',
    slot: 'nameplate',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 460,
    colors: ['#2563eb', '#60a5fa'],
    visualKey: 'plate-sapphire-crystal',
    previewIcon: '💎',
    featured: true,
  },
  {
    id: 'np_magenta_star',
    name: 'Placa Estrela Magenta',
    description: 'Placa com estrela cintilante e degradê rosa vibrante.',
    category: 'nameplate',
    slot: 'nameplate',
    collection: 'fofo',
    rarity: 'raro',
    priceVeyra: 420,
    colors: ['#c026d3', '#f472b6'],
    visualKey: 'plate-magenta-star',
    previewIcon: '⭐',
    featured: true,
  },

  // Mascotes Animados
  {
    id: 'ms_corgi_dorminhoco',
    name: 'Corgi Dorminhoco',
    description: 'Filhote corgi aconchegado tirando uma soneca no seu perfil.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'fofo',
    rarity: 'comum',
    priceVeyra: 340,
    colors: ['#d97706', '#fef3c7'],
    visualKey: 'mascot-corgi',
    previewIcon: '🐕',
    featured: true,
  },
  {
    id: 'ms_gatinho_sombra',
    name: 'Gatinho Sombra',
    description: 'Gato preto misterioso com olhos violeta e contorno neon.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'gotica',
    rarity: 'raro',
    priceVeyra: 450,
    colors: ['#1e1b4b', '#c084fc'],
    visualKey: 'mascot-shadow-cat',
    previewIcon: '🐈‍⬛',
    featured: true,
  },
  {
    id: 'ms_fantasminha_luz',
    name: 'Fantasminha Brilhante',
    description: 'Espírito amigável flutuante com brilho etéreo perolado.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'celestial',
    rarity: 'comum',
    priceVeyra: 380,
    colors: ['#e0e7ff', '#a5b4fc'],
    visualKey: 'mascot-ghost',
    previewIcon: '👻',
    featured: true,
  },
  {
    id: 'ms_raposinha_alegre',
    name: 'Raposinha Alegre',
    description: 'Raposa laranja fofa com bochechas coradas e olhar curioso.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'natureza',
    rarity: 'raro',
    priceVeyra: 420,
    colors: ['#ea580c', '#ffedd5'],
    visualKey: 'mascot-fox',
    previewIcon: '🦊',
    featured: true,
  },
  {
    id: 'ms_coelhinho_estrela',
    name: 'Coelhinho da Estrela',
    description: 'Coelho de pelúcia pastel segurando uma estrela luminosa.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'fofo',
    rarity: 'épico',
    priceVeyra: 490,
    colors: ['#fbcfe8', '#fde047'],
    visualKey: 'mascot-bunny',
    previewIcon: '🐰',
    featured: true,
  },
  {
    id: 'ms_bebe_dragao',
    name: 'Bebê Dragão Roxo',
    description: 'Dragãozinho violeta com pequenas asas e chamas mágicas.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'mistica',
    rarity: 'lendário',
    priceVeyra: 580,
    colors: ['#7c3aed', '#c4b5fd'],
    visualKey: 'mascot-dragon',
    previewIcon: '🐉',
    featured: true,
  },
  {
    id: 'ms_nuvem_gatinho',
    name: 'Gatinho na Nuvem',
    description: 'Gatinho branco adormecido sobre uma nuvem celestial fofa.',
    category: 'mascot',
    slot: 'mascot',
    collection: 'fofo',
    rarity: 'épico',
    priceVeyra: 510,
    colors: ['#e0e7ff', '#fbcfe8'],
    visualKey: 'mascot-cloud-kitten',
    previewIcon: '☁️',
    featured: true,
  },

  // Reações Personalizadas
  {
    id: 'rx_coracao_neon',
    name: 'Coração Neon',
    description: 'Coração vermelho radiante pulsando com brilho.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'fofo',
    rarity: 'comum',
    priceVeyra: 190,
    colors: ['#ef4444', '#f87171'],
    visualKey: 'rx-neon-heart',
    previewIcon: '❤️',
    featured: true,
  },
  {
    id: 'rx_estrela_ouro',
    name: 'Estrela Cósmica',
    description: 'Estrela dourada cintilante com raios luminosos.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'celestial',
    rarity: 'comum',
    priceVeyra: 210,
    colors: ['#eab308', '#facc15'],
    visualKey: 'rx-gold-star',
    previewIcon: '⭐',
    featured: true,
  },
  {
    id: 'rx_gatinho_fofo',
    name: 'Gatinho Fofo',
    description: 'Rostinho de gato kawaii piscando.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'fofo',
    rarity: 'comum',
    priceVeyra: 200,
    colors: ['#f472b6', '#fda4af'],
    visualKey: 'rx-kitty-face',
    previewIcon: '🐱',
    featured: true,
  },
  {
    id: 'rx_cristal_ametista',
    name: 'Cristal Violeta',
    description: 'Coração de cristal ametista com facetas reluzentes.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'celestial',
    rarity: 'raro',
    priceVeyra: 250,
    colors: ['#a855f7', '#c084fc'],
    visualKey: 'rx-amethyst-crystal',
    previewIcon: '💜',
    featured: true,
  },
  {
    id: 'rx_ursinho_ciano',
    name: 'Ursinho Holográfico',
    description: 'Emoji estilizado de ursinho cibernético ciano.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'gamer',
    rarity: 'raro',
    priceVeyra: 230,
    colors: ['#06b6d4', '#22d3ee'],
    visualKey: 'rx-cyan-bear',
    previewIcon: '🐻',
    featured: true,
  },
  {
    id: 'rx_gota_estelar',
    name: 'Gota Estelar',
    description: 'Gotícula de orvalho celeste em azul luminoso.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'natureza',
    rarity: 'comum',
    priceVeyra: 180,
    colors: ['#0284c7', '#38bdf8'],
    visualKey: 'rx-star-drop',
    previewIcon: '💧',
    featured: true,
  },
  {
    id: 'rx_patinha_rosa',
    name: 'Patinha Doce',
    description: 'Pegada de patinha felina rosa suave com almofadinhas brilhantes.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'fofo',
    rarity: 'comum',
    priceVeyra: 210,
    colors: ['#ec4899', '#f472b6'],
    visualKey: 'rx-pink-paw',
    previewIcon: '🐾',
    featured: true,
  },
  {
    id: 'rx_caveira_luz',
    name: 'Caveira de Neon',
    description: 'Caveira branca com olhos escuros e aura luminosa gótica.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'gotica',
    rarity: 'raro',
    priceVeyra: 240,
    colors: ['#e2e8f0', '#94a3b8'],
    visualKey: 'rx-neon-skull',
    previewIcon: '💀',
    featured: true,
  },
  {
    id: 'rx_diabinho_roxo',
    name: 'Diabinho Roxo',
    description: 'Diabinho kawaii sorridente com chifres roxos.',
    category: 'reaction_effect',
    slot: 'reactionEffect',
    collection: 'mistica',
    rarity: 'raro',
    priceVeyra: 260,
    colors: ['#7c3aed', '#a855f7'],
    visualKey: 'rx-purple-devil',
    previewIcon: '😈',
    featured: true,
  },

  // Temas de Perfil
  {
    id: 'th_crepusculo_cidade',
    name: 'Crepúsculo Metropolitano',
    description: 'Fundo panorâmico anime de pôr do sol em skyline urbano.',
    category: 'profile_theme',
    slot: 'profileTheme',
    collection: 'gamer',
    rarity: 'épico',
    priceVeyra: 620,
    colors: ['#3b0764', '#ec4899', '#110e20'],
    visualKey: 'theme-twilight-city',
    previewIcon: '🌇',
    featured: true,
  },
  {
    id: 'th_bosque_neblina',
    name: 'Bosque de Névoa',
    description: 'Pinhais ancestrais sob névoa noturna e estrelas esmeralda.',
    category: 'profile_theme',
    slot: 'profileTheme',
    collection: 'natureza',
    rarity: 'raro',
    priceVeyra: 590,
    colors: ['#064e3b', '#059669', '#061814'],
    visualKey: 'theme-misty-forest',
    previewIcon: '🌲',
    featured: true,
  },
  {
    id: 'th_abismo_luz',
    name: 'Raios Submarinos',
    description: 'Profundezas oceânicas atravessadas por raios de luz solar azul turquesa.',
    category: 'profile_theme',
    slot: 'profileTheme',
    collection: 'celestial',
    rarity: 'épico',
    priceVeyra: 640,
    colors: ['#0c4a6e', '#0284c7', '#051322'],
    visualKey: 'theme-underwater-rays',
    previewIcon: '🌊',
    featured: true,
  },
  {
    id: 'th_montanhas_sakura',
    name: 'Picos Nevados & Sakura',
    description: 'Cordilheira nevada com cerejeira em flor sob céu crepuscular.',
    category: 'profile_theme',
    slot: 'profileTheme',
    collection: 'sakura',
    rarity: 'lendário',
    priceVeyra: 680,
    colors: ['#4c0519', '#f43f5e', '#130810'],
    visualKey: 'theme-snow-sakura',
    previewIcon: '🏔️',
    featured: true,
  },
];

const FLOCK_FEATURE_MATRIX = [
  { key: 'feed', label: 'Feed Social & Publicações', status: 'IMPLEMENTADO', detail: 'Postagens reais, curtidas, comentários e filtros persistidos.' },
  { key: 'communities', label: 'Comunidades & Canais de Texto', status: 'IMPLEMENTADO', detail: 'Crie comunidades, escolha ícones/decorações e converse em canais.' },
  { key: 'shop', label: 'Loja de Cosméticos (VEYRA)', status: 'IMPLEMENTADO', detail: '10 categorias, 9 coleções, compra real via VEYRA e prévia em tempo real.' },
  { key: 'inventory', label: 'Inventário & Perfil Customizável', status: 'IMPLEMENTADO', detail: 'Equipar/desequipar itens, favoritos e controle global de animações.' },
  { key: 'integrations', label: 'SoundCloud & TikTok OAuth', status: 'PARCIAL', detail: 'Requer chaves de API SoundCloud/TikTok configuradas no servidor.' },
  { key: 'voice_video', label: 'Chamadas de Voz, Vídeo & Transmissão', status: 'PLANEJADO', detail: 'Canais de áudio e vídeo WebRTC em lote futuro.' },
];

const SEEDED_COMMUNITIES = [
  {
    id: 'com_universo_flock',
    name: 'Universo FLOCK',
    description: 'Comunidade oficial para explorar estilos, compartilhar ideias e personalizar seu espaço.',
    icon: '🌌',
    theme: 'celestial',
    ownerId: 'system',
    members: [],
    channels: [
      {
        id: 'ch_geral',
        name: 'geral',
        topic: 'Boas-vindas e conversas abertas no FLOCK',
        messages: [
          {
            id: 'msg_seed_1',
            authorId: 'system',
            authorName: 'Guia FLOCK',
            authorUsername: 'flock',
            text: 'Bem-vindo ao FLOCK! Explore a Loja de Cosméticos, teste decorações na Pré-visualização em Tempo Real e participe das comunidades.',
            createdAt: 1764633600000,
          },
        ],
      },
      {
        id: 'ch_loja',
        name: 'loja-e-estilo',
        topic: 'Mostre suas combinações de avatar, molduras, banners e mascotes',
        messages: [],
      },
      {
        id: 'ch_artes',
        name: 'artes-e-musica',
        topic: 'Compartilhe músicas, artes e referências visuais',
        messages: [],
      },
    ],
    createdAt: 1764633600000,
  },
  {
    id: 'com_jardim_sakura',
    name: 'Jardim Sakura',
    description: 'Espaço sereno para amantes de estética pastel, cerejeiras e fotografia.',
    icon: '🌸',
    theme: 'sakura',
    ownerId: 'system',
    members: [],
    channels: [
      {
        id: 'ch_sakura_geral',
        name: 'geral',
        topic: 'Conversa leve sob as pétalas de cerejeira',
        messages: [],
      },
      {
        id: 'ch_sakura_vitrines',
        name: 'vitrines',
        topic: 'Perfis temáticos e combinações pastel',
        messages: [],
      },
    ],
    createdAt: 1764633600000,
  },
];

const FLOCK_MISSIONS = [
  {
    id: 'm_game_ad_17s',
    title: 'Assistir Anúncio de Jogo (17s)',
    description: 'Assista ao anúncio interativo de jogo no estilo Discord por 17 segundos para resgatar VEYRA.',
    rewardVeyra: 150,
    type: 'ad',
    durationSec: 17,
  },
  {
    id: 'm_flock_chat',
    title: 'Interagir nas Comunidades FLOCK',
    description: 'Envie uma mensagem em qualquer canal de comunidade no FLOCK.',
    rewardVeyra: 80,
    type: 'chat',
  },
  {
    id: 'm_nexus_explore',
    title: 'Explorar o Aplicativo NEXUS',
    description: 'Navegue pelos módulos de IA, Sistema Solar, Terra ao Vivo ou Assistente.',
    rewardVeyra: 100,
    type: 'nexus',
  },
  {
    id: 'm_like_posts',
    title: 'Apoiar Criadores no Feed',
    description: 'Curta publicações no feed social do FLOCK.',
    rewardVeyra: 90,
    type: 'social',
  },
];

function getFlockStorePath() {
  if (process.env.NEXUS_FLOCK_FILE) return process.env.NEXUS_FLOCK_FILE;
  const dir = IS_SERVERLESS ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(ROOT_DIR, '.data');
  return path.join(dir, 'nexus-flock.json');
}

function defaultFlockStore() {
  return {
    posts: [],
    follows: [],
    blocks: [],
    reports: [],
    connections: {},
    communities: JSON.parse(JSON.stringify(SEEDED_COMMUNITIES)),
    purchases: [],
    customPrices: {},
    customRewards: {},
    completedMissions: {},
  };
}

function readFlockStore(filePath = getFlockStorePath()) {
  try {
    let parsed = filePath === getFlockStorePath() ? DurableState.readState('flock') : null;
    if (parsed === null) {
      if (!fs.existsSync(filePath)) return defaultFlockStore();
      parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
    const base = defaultFlockStore();
    return {
      posts: Array.isArray(parsed?.posts) ? parsed.posts : base.posts,
      follows: Array.isArray(parsed?.follows) ? parsed.follows : base.follows,
      blocks: Array.isArray(parsed?.blocks) ? parsed.blocks : base.blocks,
      reports: Array.isArray(parsed?.reports) ? parsed.reports : base.reports,
      connections: parsed?.connections && typeof parsed.connections === 'object' ? parsed.connections : base.connections,
      communities: Array.isArray(parsed?.communities) && parsed.communities.length > 0 ? parsed.communities : base.communities,
      purchases: Array.isArray(parsed?.purchases) ? parsed.purchases : [],
      customPrices: parsed?.customPrices && typeof parsed.customPrices === 'object' ? parsed.customPrices : {},
      customRewards: parsed?.customRewards && typeof parsed.customRewards === 'object' ? parsed.customRewards : {},
      completedMissions: parsed?.completedMissions && typeof parsed.completedMissions === 'object' ? parsed.completedMissions : {},
    };
  } catch (error) {
    if (error instanceof DurableState.DurableStateError) throw error;
    return defaultFlockStore();
  }
}

function creatorUpdatePricingOrMission(flockStore, actorUser, payload = {}) {
  if (!Accounts.isVerifiedCreatorUser(actorUser)) {
    throw new Error('Acesso negado: somente o Criador verificado pode alterar preços da loja ou recompensas de missões.');
  }
  if (payload.type === 'item_price') {
    const itemId = String(payload.itemId || '');
    const price = Math.round(Number(payload.price));
    if (!FLOCK_CATALOG.some((i) => i.id === itemId) || !Number.isFinite(price) || price < 0) {
      throw new Error('Item ou preço VEYRA inválido.');
    }
    flockStore.customPrices = flockStore.customPrices || {};
    flockStore.customPrices[itemId] = price;
    return { ok: true, target: 'item', itemId, price };
  }
  if (payload.type === 'mission_reward') {
    const missionId = String(payload.missionId || '');
    const reward = Math.round(Number(payload.reward));
    if (!FLOCK_MISSIONS.some((m) => m.id === missionId) || !Number.isFinite(reward) || reward < 0) {
      throw new Error('Missão ou recompensa VEYRA inválida.');
    }
    flockStore.customRewards = flockStore.customRewards || {};
    flockStore.customRewards[missionId] = reward;
    return { ok: true, target: 'mission', missionId, reward };
  }
  throw new Error('Tipo de atualização administrativa desconhecido.');
}

function completeMission(flockStore, accountsStore, user, missionId) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const mission = FLOCK_MISSIONS.find((m) => m.id === missionId);
  if (!mission) throw new Error('Missão não encontrada.');

  flockStore.completedMissions = flockStore.completedMissions || {};
  flockStore.completedMissions[user.id] = flockStore.completedMissions[user.id] || {};
  const userMissions = flockStore.completedMissions[user.id];

  if (userMissions[missionId]) {
    throw new Error('Você já concluiu esta missão. Aguarde o reset diário para resgatar novamente.');
  }

  const reward = (flockStore.customRewards || {})[missionId] !== undefined
    ? Number(flockStore.customRewards[missionId])
    : mission.rewardVeyra;

  const storeUser = accountsStore?.users?.find((u) => u.id === user.id) || user;
  const credit = Accounts.creditVeyra(storeUser, reward, `Missão concluída: ${mission.title}`, `mission:${user.id}:${missionId}:${Date.now()}`);
  if (!credit.credited && !credit.duplicate) {
    throw new Error('Falha ao creditar VEYRA da missão.');
  }

  userMissions[missionId] = Date.now();
  storeUser.updatedAt = Date.now();

  return {
    missionId,
    title: mission.title,
    rewardVeyra: reward,
    balance: credit.balance,
  };
}

function writeFlockStore(store, filePath = getFlockStorePath()) {
  if (filePath === getFlockStorePath() && DurableState.writeState('flock', store)) {
    return store;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function parseOfficialTikTokUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, error: 'Informe uma URL válida do TikTok.' };
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return { ok: false, error: 'Protocolo inválido.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (!['www.tiktok.com', 'tiktok.com', 'm.tiktok.com'].includes(host)) {
    return { ok: false, error: 'Use apenas links oficiais de tiktok.com.' };
  }
  const match = /\/video\/(\d{6,30})/.exec(parsed.pathname);
  return {
    ok: true,
    url: `https://www.tiktok.com${parsed.pathname}`,
    videoId: match ? match[1] : null,
  };
}

function getCatalogItem(itemId) {
  return FLOCK_CATALOG.find((item) => item.id === itemId) || null;
}

function getShopCatalog({ category = 'all', collection = 'all', q = '', flockStore = null } = {}) {
  const query = String(q || '').trim().toLowerCase();
  const customPrices = (flockStore && flockStore.customPrices) || {};
  const customRewards = (flockStore && flockStore.customRewards) || {};
  const items = FLOCK_CATALOG.filter((item) => {
    if (category && category !== 'all' && item.category !== category) return false;
    if (collection && collection !== 'all' && item.collection !== collection) return false;
    if (query) {
      return item.name.toLowerCase().includes(query)
        || item.description.toLowerCase().includes(query)
        || item.collection.toLowerCase().includes(query);
    }
    return true;
  }).map((item) => (
    customPrices[item.id] !== undefined
      ? { ...item, priceVeyra: Number(customPrices[item.id]) }
      : item
  ));
  const missions = FLOCK_MISSIONS.map((m) => (
    customRewards[m.id] !== undefined
      ? { ...m, rewardVeyra: Number(customRewards[m.id]) }
      : m
  ));
  return {
    categories: FLOCK_CATEGORIES,
    collections: FLOCK_COLLECTIONS,
    items,
    missions,
    totalCatalog: FLOCK_CATALOG.length,
  };
}

function purchaseCosmetic(flockStore, accountsStore, user, itemId, idempotencyKey = '') {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const item = getCatalogItem(itemId);
  if (!item) throw new Error('Item da Loja FLOCK não encontrado.');

  const storeUser = accountsStore?.users?.find((u) => u.id === user.id) || user;
  const cosmetics = Accounts.sanitizeFlockCosmetics(storeUser.flockCosmetics);

  if (cosmetics.owned.includes(item.id)) {
    throw new Error('Você já possui este cosmético no seu inventário.');
  }

  const txKey = idempotencyKey ? `flock:${user.id}:${item.id}:${idempotencyKey}` : `flock:${user.id}:${item.id}:${Date.now()}`;
  const spend = Accounts.spendVeyra(storeUser, item.priceVeyra, `Loja FLOCK: ${item.name}`, txKey);
  if (!spend.success) {
    throw new Error(spend.reason || 'Saldo insuficiente de VEYRA.');
  }

  cosmetics.owned.push(item.id);
  cosmetics.equipped[item.slot] = item.id;
  storeUser.flockCosmetics = Accounts.sanitizeFlockCosmetics(cosmetics);
  storeUser.updatedAt = Date.now();

  if (!Array.isArray(flockStore.purchases)) flockStore.purchases = [];
  const receipt = {
    id: `fpur_${crypto.randomBytes(5).toString('hex')}`,
    userId: storeUser.id,
    itemId: item.id,
    itemName: item.name,
    priceVeyra: item.priceVeyra,
    currency: Accounts.CURRENCY_CODE,
    at: Date.now(),
  };
  flockStore.purchases.unshift(receipt);
  flockStore.purchases = flockStore.purchases.slice(0, 200);

  return {
    item,
    receipt,
    balance: spend.balance,
    cosmetics: storeUser.flockCosmetics,
  };
}

function equipCosmetic(accountsStore, user, itemId, { unequip = false, slot = null } = {}) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const storeUser = accountsStore?.users?.find((u) => u.id === user.id) || user;
  const cosmetics = Accounts.sanitizeFlockCosmetics(storeUser.flockCosmetics);

  if (unequip) {
    if (slot && Object.prototype.hasOwnProperty.call(cosmetics.equipped, slot)) {
      cosmetics.equipped[slot] = null;
    } else if (itemId) {
      const item = getCatalogItem(itemId);
      if (item && cosmetics.equipped[item.slot] === item.id) {
        cosmetics.equipped[item.slot] = null;
      }
    }
    storeUser.flockCosmetics = Accounts.sanitizeFlockCosmetics(cosmetics);
    storeUser.updatedAt = Date.now();
    return { cosmetics: storeUser.flockCosmetics };
  }

  const item = getCatalogItem(itemId);
  if (!item) throw new Error('Cosmético não encontrado.');
  if (!cosmetics.owned.includes(item.id)) {
    throw new Error('Compre este cosmético na Loja do FLOCK antes de equipá-lo.');
  }
  cosmetics.equipped[item.slot] = item.id;
  storeUser.flockCosmetics = Accounts.sanitizeFlockCosmetics(cosmetics);
  storeUser.updatedAt = Date.now();
  return { item, cosmetics: storeUser.flockCosmetics };
}

function toggleFavoriteCosmetic(accountsStore, user, itemId) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const item = getCatalogItem(itemId);
  if (!item) throw new Error('Cosmético não encontrado.');
  const storeUser = accountsStore?.users?.find((u) => u.id === user.id) || user;
  const cosmetics = Accounts.sanitizeFlockCosmetics(storeUser.flockCosmetics);
  const idx = cosmetics.favorites.indexOf(item.id);
  let favorited = false;
  if (idx >= 0) {
    cosmetics.favorites.splice(idx, 1);
  } else {
    cosmetics.favorites.push(item.id);
    favorited = true;
  }
  storeUser.flockCosmetics = Accounts.sanitizeFlockCosmetics(cosmetics);
  storeUser.updatedAt = Date.now();
  return { favorited, cosmetics: storeUser.flockCosmetics };
}

function setAnimationMode(accountsStore, user, mode) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  if (!['all', 'reduced', 'off'].includes(mode)) {
    throw new Error('Modo de animação inválido. Use all, reduced ou off.');
  }
  const storeUser = accountsStore?.users?.find((u) => u.id === user.id) || user;
  const cosmetics = Accounts.sanitizeFlockCosmetics(storeUser.flockCosmetics);
  cosmetics.animationMode = mode;
  storeUser.flockCosmetics = cosmetics;
  storeUser.updatedAt = Date.now();
  return { cosmetics };
}

function createCommunity(flockStore, user, payload = {}) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const name = Accounts.sanitizeText(payload.name || '', 42);
  if (name.length < 3) throw new Error('O nome da comunidade precisa ter pelo menos 3 caracteres.');
  const description = Accounts.sanitizeText(payload.description || 'Nova comunidade no FLOCK.', 180);
  const icon = Accounts.sanitizeText(payload.icon || '🦋', 8) || '🦋';
  const theme = FLOCK_COLLECTIONS.some((c) => c.id === payload.theme && c.id !== 'all') ? payload.theme : 'celestial';

  const community = {
    id: `com_${crypto.randomBytes(5).toString('hex')}`,
    name,
    description,
    icon,
    theme,
    ownerId: user.id,
    members: [user.id],
    channels: [
      { id: `ch_${crypto.randomBytes(4).toString('hex')}`, name: 'geral', topic: 'Conversas principais da comunidade', messages: [] },
      { id: `ch_${crypto.randomBytes(4).toString('hex')}`, name: 'destaques', topic: 'Novidades e ideias da comunidade', messages: [] },
    ],
    createdAt: Date.now(),
  };

  if (!Array.isArray(flockStore.communities)) flockStore.communities = [];
  flockStore.communities.unshift(community);
  flockStore.communities = flockStore.communities.slice(0, 60);
  return community;
}

function joinCommunity(flockStore, user, communityId) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const community = (flockStore.communities || []).find((c) => c.id === communityId);
  if (!community) throw new Error('Comunidade não encontrada.');
  if (!Array.isArray(community.members)) community.members = [];
  if (!community.members.includes(user.id)) {
    community.members.push(user.id);
  }
  return community;
}

function postCommunityMessage(flockStore, user, { communityId, channelId, text } = {}) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const community = (flockStore.communities || []).find((c) => c.id === communityId);
  if (!community) throw new Error('Comunidade não encontrada.');
  const channel = (community.channels || []).find((ch) => ch.id === channelId) || community.channels?.[0];
  if (!channel) throw new Error('Canal da comunidade não encontrado.');
  const clean = Accounts.sanitizeMultilineText(text || '', 450);
  if (clean.length < 1) throw new Error('Escreva uma mensagem antes de enviar.');
  if (!Array.isArray(community.members)) community.members = [];
  if (!community.members.includes(user.id)) community.members.push(user.id);
  if (!Array.isArray(channel.messages)) channel.messages = [];
  const msg = {
    id: `cmsg_${crypto.randomBytes(5).toString('hex')}`,
    authorId: user.id,
    authorName: user.displayName || user.username,
    authorUsername: user.username,
    text: clean,
    createdAt: Date.now(),
  };
  channel.messages.push(msg);
  channel.messages = channel.messages.slice(-80);
  return { communityId: community.id, channelId: channel.id, message: msg };
}

function createPost(store, user, payload = {}) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const text = Accounts.sanitizeMultilineText(payload.text || '', 600);
  const mediaType = ['soundcloud', 'tiktok'].includes(payload.mediaType) ? payload.mediaType : 'none';
  let mediaUrl = '';
  let mediaMeta = null;

  if (mediaType === 'tiktok') {
    const tt = parseOfficialTikTokUrl(payload.mediaUrl);
    if (!tt.ok) throw new Error(tt.error);
    mediaUrl = tt.url;
    mediaMeta = {
      videoId: tt.videoId,
      title: Accounts.sanitizeText(payload.mediaTitle || 'Vídeo TikTok', 120),
      author: Accounts.sanitizeText(payload.mediaAuthor || '', 80),
      thumbnailUrl: /^https:\/\//i.test(String(payload.mediaThumb || '')) ? String(payload.mediaThumb).slice(0, 500) : '',
    };
  } else if (mediaType === 'soundcloud') {
    let scUrl;
    try {
      const u = new URL(String(payload.mediaUrl || '').trim());
      if (!['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'].includes(u.hostname.toLowerCase())) {
        throw new Error('Link inválido');
      }
      scUrl = `https://soundcloud.com${u.pathname.replace(/\/+$/, '')}`;
    } catch {
      throw new Error('Informe um link oficial do SoundCloud.');
    }
    mediaUrl = scUrl;
    mediaMeta = {
      title: Accounts.sanitizeText(payload.mediaTitle || 'Faixa SoundCloud', 120),
      author: Accounts.sanitizeText(payload.mediaAuthor || '', 80),
    };
  }

  if (text.length < 2 && mediaType === 'none') {
    throw new Error('Escreva uma publicação ou anexe uma faixa SoundCloud / vídeo TikTok.');
  }

  const post = {
    id: `flk_${crypto.randomBytes(6).toString('hex')}`,
    authorId: user.id,
    text,
    mediaType,
    mediaUrl,
    mediaMeta,
    likes: [],
    comments: [],
    createdAt: Date.now(),
  };

  store.posts.unshift(post);
  store.posts = store.posts.slice(0, 250);
  return post;
}

function toggleLike(store, user, postId) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const post = store.posts.find((p) => p.id === postId);
  if (!post) throw new Error('Publicação não encontrada.');
  if (!Array.isArray(post.likes)) post.likes = [];
  const idx = post.likes.indexOf(user.id);
  let liked = false;
  if (idx >= 0) {
    post.likes.splice(idx, 1);
  } else {
    post.likes.push(user.id);
    liked = true;
  }
  return { post, liked, likesCount: post.likes.length };
}

function addComment(store, user, postId, rawText) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const post = store.posts.find((p) => p.id === postId);
  if (!post) throw new Error('Publicação não encontrada.');
  const text = Accounts.sanitizeMultilineText(rawText || '', 300);
  if (text.length < 1) throw new Error('Comentário vazio.');
  if (!Array.isArray(post.comments)) post.comments = [];
  const comment = {
    id: `cmt_${crypto.randomBytes(5).toString('hex')}`,
    authorId: user.id,
    text,
    createdAt: Date.now(),
  };
  post.comments.push(comment);
  post.comments = post.comments.slice(-60);
  return comment;
}

function toggleFollow(store, user, targetUserId) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  if (!targetUserId || targetUserId === user.id) {
    throw new Error('Não é possível seguir a si mesmo.');
  }
  const idx = store.follows.findIndex((f) => f.followerId === user.id && f.targetId === targetUserId);
  if (idx >= 0) {
    store.follows.splice(idx, 1);
    return { following: false };
  }
  store.follows.push({ followerId: user.id, targetId: targetUserId, at: Date.now() });
  return { following: true };
}

function toggleBlock(store, user, blockedId) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  if (!blockedId || blockedId === user.id) throw new Error('Alvo de bloqueio inválido.');
  const idx = store.blocks.findIndex((b) => b.userId === user.id && b.blockedId === blockedId);
  if (idx >= 0) {
    store.blocks.splice(idx, 1);
    return { blocked: false };
  }
  store.blocks.push({ userId: user.id, blockedId, at: Date.now() });
  return { blocked: true };
}

function reportPost(store, user, postId, reason) {
  if (!user || !user.id) throw new Error('Autenticação necessária.');
  const post = store.posts.find((p) => p.id === postId);
  if (!post) throw new Error('Publicação não encontrada.');
  const cleanReason = Accounts.sanitizeText(reason || 'Conteúdo impróprio', 200);
  const existing = store.reports.find((r) => r.postId === postId && r.reporterId === user.id && r.status === 'pending');
  if (existing) throw new Error('Você já enviou uma denúncia para esta publicação.');
  const rep = {
    id: `rep_${crypto.randomBytes(5).toString('hex')}`,
    postId,
    reporterId: user.id,
    reason: cleanReason,
    status: 'pending',
    resolvedBy: null,
    at: Date.now(),
  };
  store.reports.unshift(rep);
  store.reports = store.reports.slice(0, 120);
  return rep;
}

function moderatePost(store, actorUser, postId, decision = 'remove') {
  if (!Accounts.isVerifiedCreatorUser(actorUser)) {
    throw new Error('Acesso negado: moderação restrita ao Criador verificado.');
  }
  const postIdx = store.posts.findIndex((p) => p.id === postId);
  if (decision === 'remove' && postIdx >= 0) {
    store.posts.splice(postIdx, 1);
  }
  store.reports.forEach((r) => {
    if (r.postId === postId && r.status === 'pending') {
      r.status = decision === 'dismiss' ? 'dismissed' : 'resolved';
      r.resolvedBy = actorUser.username;
    }
  });
  return { ok: true };
}

function getFeed(store, accountsStore, viewerUser, options = {}) {
  const usersById = new Map((accountsStore?.users || []).map((u) => [u.id, Accounts.toPublicProfile(u)]));
  const viewerId = viewerUser?.id || null;
  const blockedSet = new Set(
    viewerId ? store.blocks.filter((b) => b.userId === viewerId).map((b) => b.blockedId) : [],
  );
  const followingSet = new Set(
    viewerId ? store.follows.filter((f) => f.followerId === viewerId).map((f) => f.targetId) : [],
  );
  const filter = options.filter || 'all';
  const query = String(options.q || '').trim().toLowerCase();

  return store.posts
    .filter((p) => !blockedSet.has(p.authorId))
    .filter((p) => {
      if (filter === 'following') return followingSet.has(p.authorId) || p.authorId === viewerId;
      if (filter === 'music') return p.mediaType === 'soundcloud';
      if (filter === 'tiktok') return p.mediaType === 'tiktok';
      return true;
    })
    .filter((p) => {
      if (!query) return true;
      const author = usersById.get(p.authorId);
      return p.text.toLowerCase().includes(query)
        || String(author?.username || '').toLowerCase().includes(query)
        || String(author?.displayName || '').toLowerCase().includes(query);
    })
    .slice(0, 60)
    .map((p) => {
      const author = usersById.get(p.authorId) || {
        id: p.authorId,
        username: 'membro',
        displayName: 'Membro FLOCK',
        avatar: null,
        verified: false,
        isCreator: false,
        flockCosmetics: Accounts.sanitizeFlockCosmetics(),
      };
      return {
        id: p.id,
        text: p.text,
        mediaType: p.mediaType,
        mediaUrl: p.mediaUrl,
        mediaMeta: p.mediaMeta,
        createdAt: p.createdAt,
        author,
        isFollowingAuthor: followingSet.has(p.authorId),
        canDelete: Boolean(viewerUser && (viewerUser.id === p.authorId || Accounts.isVerifiedCreatorUser(viewerUser))),
        likedByMe: Boolean(viewerId && (p.likes || []).includes(viewerId)),
        likesCount: (p.likes || []).length,
        comments: (p.comments || []).map((c) => {
          const cAuthor = usersById.get(c.authorId);
          return {
            id: c.id,
            text: c.text,
            createdAt: c.createdAt,
            authorUsername: cAuthor?.username || 'membro',
            authorDisplayName: cAuthor?.displayName || 'Membro FLOCK',
            authorVerified: Boolean(cAuthor?.verified),
            authorIsCreator: Boolean(cAuthor?.isCreator),
          };
        }),
      };
    });
}

module.exports = {
  FLOCK_CATEGORIES,
  FLOCK_COLLECTIONS,
  FLOCK_CATALOG,
  FLOCK_FEATURE_MATRIX,
  FLOCK_MISSIONS,
  getFlockStorePath,
  readFlockStore,
  writeFlockStore,
  parseOfficialTikTokUrl,
  getCatalogItem,
  getShopCatalog,
  creatorUpdatePricingOrMission,
  completeMission,
  purchaseCosmetic,
  equipCosmetic,
  toggleFavoriteCosmetic,
  setAnimationMode,
  createCommunity,
  joinCommunity,
  postCommunityMessage,
  createPost,
  toggleLike,
  addComment,
  toggleFollow,
  toggleBlock,
  reportPost,
  moderatePost,
  getFeed,
};
