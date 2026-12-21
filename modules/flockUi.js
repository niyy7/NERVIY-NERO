(function (root) {
  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  // Exact ordered IDs matching FLOCK_Referencia_21_3f1e2f85.jpg
  const REF_AVATAR_IDS = [
    'av_sakura_floral',
    'av_celestial_twigs',
    'av_neko_ribbon',
    'av_cyber_pulse',
    'av_solar_flame',
    'av_frost_wings',
    'av_rose_ribbon',
    'av_amethyst_butterfly',
  ];
  const REF_TRENDING_IDS = [
    'av_celestial_twigs',
    'av_amethyst_butterfly',
    'fr_baroque_gold',
    'ms_nuvem_gatinho',
    'av_sakura_floral',
  ];
  const REF_EFFECT_IDS = [
    'ef_petalas_sakura',
    'ef_cyber_matrix',
    'ef_galaxia_vortex',
    'ef_cidade_neon',
    'ef_chamas_inferno',
    'ef_neve_cristalina',
    'ef_borboletas_neon',
  ];
  const REF_BANNER_IDS = [
    'bn_sakura_night',
    'bn_moonlit_ocean',
    'bn_cyber_skyline',
    'bn_synth_workstation',
    'bn_enchanted_forest',
    'bn_twilight_lake',
  ];
  const REF_FRAME_IDS = [
    'fr_baroque_gold',
    'fr_frost_crystal',
    'fr_gothic_thorns',
    'fr_sakura_blossom',
  ];
  const REF_PLATE_IDS = [
    'np_cyber_blue',
    'np_purple_wings',
    'np_regal_crown',
    'np_cyber_angular',
    'np_sapphire_crystal',
    'np_magenta_star',
  ];
  const REF_MASCOT_IDS = [
    'ms_corgi_dorminhoco',
    'ms_gatinho_sombra',
    'ms_fantasminha_luz',
    'ms_raposinha_alegre',
    'ms_coelhinho_estrela',
    'ms_bebe_dragao',
  ];
  const REF_REACTION_IDS = [
    'rx_coracao_neon',
    'rx_estrela_ouro',
    'rx_gatinho_fofo',
    'rx_cristal_ametista',
    'rx_ursinho_ciano',
    'rx_gota_estelar',
    'rx_patinha_rosa',
    'rx_caveira_luz',
    'rx_diabinho_roxo',
    'rx_pulso_neon',
  ];
  const REF_THEME_IDS = [
    'th_crepusculo_cidade',
    'th_bosque_neblina',
    'th_abismo_luz',
    'th_montanhas_sakura',
  ];

  const NEW_COLLECTIONS_LIST = [
    { id: 'sakura', label: 'Coleção Sakura', subtitle: 'Flores que nunca caem.', accent: '#f472b6' },
    { id: 'galaxia', label: 'Coleção Galáxia', subtitle: 'Explore o infinito.', accent: '#818cf8' },
    { id: 'gotica', label: 'Coleção Gótica', subtitle: 'Beleza no escuro.', accent: '#a855f7' },
    { id: 'gamer', label: 'Coleção Gamer', subtitle: 'Jogue com estilo.', accent: '#22d3ee' },
    { id: 'natureza', label: 'Coleção Natureza', subtitle: 'Respire a calmaria.', accent: '#34d399' },
    { id: 'retro', label: 'Coleção Retrô', subtitle: 'O passado vive aqui.', accent: '#f59e0b' },
    { id: 'fofo', label: 'Coleção Fofo', subtitle: 'Pequenos detalhes, grande charme.', accent: '#fb7185' },
    { id: 'mistica', label: 'Coleção Mística', subtitle: 'Mistério em cada detalhe.', accent: '#c084fc' },
  ];

  let activeRefreshFn = null;

  function pickOrderedItems(catalog, category, preferredIds, limit, q, collectionFilter) {
    const byId = new Map(catalog.map((it) => [it.id, it]));
    const query = String(q || '').trim().toLowerCase();
    const colId = collectionFilter && collectionFilter !== 'all' ? collectionFilter : '';

    const matchesFilter = (item) => {
      if (colId && item.collection !== colId) return false;
      if (query) {
        return item.name.toLowerCase().includes(query)
          || item.description.toLowerCase().includes(query)
          || String(item.collection || '').toLowerCase().includes(query);
      }
      return true;
    };

    const ordered = [];
    const seen = new Set();
    for (const id of preferredIds) {
      const it = byId.get(id);
      if (it && matchesFilter(it)) {
        ordered.push(it);
        seen.add(it.id);
      }
    }
    if (ordered.length < limit) {
      for (const it of catalog) {
        if (seen.has(it.id)) continue;
        if (category && it.category !== category) continue;
        if (!matchesFilter(it)) continue;
        ordered.push(it);
        seen.add(it.id);
        if (ordered.length >= limit) break;
      }
    }
    return ordered.slice(0, limit);
  }

  function renderFlockBirdSvg(size = 32) {
    return `
      <svg viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="flkBirdGradMain" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f5d0fe"/>
            <stop offset="45%" stop-color="#c084fc"/>
            <stop offset="100%" stop-color="#818cf8"/>
          </linearGradient>
        </defs>
        <path d="M7 26 C13 21 15 13 11 8 C17 10 22 14 25 18 C27 13 30 9 36 10 C32 14 32 19 30 23 C33 24 35 27 32 29 C25 31 15 32 7 26 Z" fill="url(#flkBirdGradMain)"/>
        <circle cx="30" cy="13" r="1.5" fill="#ffffff"/>
      </svg>
    `;
  }

  function renderHeroAnimeBannerArt() {
    return `
      <svg class="flock-anime-hero-svg" viewBox="0 0 640 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="flkHeroSky" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#0b061d"/>
            <stop offset="45%" stop-color="#2e1065"/>
            <stop offset="82%" stop-color="#4c1d95"/>
            <stop offset="100%" stop-color="#170c38"/>
          </linearGradient>
          <radialGradient id="flkHeroGlow" cx="62%" cy="46%" r="52%">
            <stop offset="0%" stop-color="#e879f9" stop-opacity="0.52"/>
            <stop offset="45%" stop-color="#8b5cf6" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#090518" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="flkSakuraHair" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#1e1b4b"/>
            <stop offset="55%" stop-color="#312e81"/>
            <stop offset="100%" stop-color="#7e22ce"/>
          </linearGradient>
          <linearGradient id="flkSkinTone" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fde2e4"/>
            <stop offset="100%" stop-color="#d8b4fe"/>
          </linearGradient>
        </defs>
        <rect width="640" height="160" fill="url(#flkHeroSky)"/>
        <rect width="640" height="160" fill="url(#flkHeroGlow)"/>
        <!-- Soft luminous galaxy clouds -->
        <ellipse cx="430" cy="70" rx="190" ry="62" fill="#a855f7" opacity="0.16"/>
        <ellipse cx="290" cy="48" rx="140" ry="42" fill="#f472b6" opacity="0.14"/>
        <!-- Anime side profile silhouette on left (matching FLOCK reference cosmic twilight aesthetic) -->
        <g transform="translate(22, 4)">
          <path d="M46 156 C40 112 46 66 72 34 C98 4 150 6 178 34 C198 56 202 92 184 126 C174 144 162 152 152 156 Z" fill="url(#flkSakuraHair)"/>
          <path d="M124 38 C148 38 168 58 170 84 C172 100 164 114 154 124 C146 131 132 132 122 124 C112 114 110 92 114 68 C117 50 120 42 124 38 Z" fill="url(#flkSkinTone)" opacity="0.95"/>
          <!-- Sleek hair bangs & flowing locks -->
          <path d="M96 34 C122 16 164 26 178 62 C164 48 148 44 134 52 C126 66 118 86 106 112 C98 128 84 144 70 156 C62 124 72 64 96 34 Z" fill="#17143b"/>
          <path d="M138 48 C154 52 164 64 168 78 C154 68 144 66 134 74 Z" fill="#312e81" opacity="0.88"/>
          <!-- Expressive anime eye with violet iris glow -->
          <path d="M144 82 Q153 76 162 82" fill="none" stroke="#1e1b4b" stroke-width="2.4" stroke-linecap="round"/>
          <ellipse cx="153" cy="84" rx="5.2" ry="3.8" fill="#4c1d95"/>
          <circle cx="154.5" cy="83.2" r="1.7" fill="#f0abfc"/>
          <circle cx="151.8" cy="84.8" r="0.9" fill="#ffffff"/>
          <!-- Luminous hair butterflies -->
          <path d="M116 42 C108 32 98 34 100 43 C102 50 114 50 116 44 Z" fill="#c084fc"/>
          <path d="M116 42 C124 30 134 33 132 42 C130 49 118 49 116 44 Z" fill="#e879f9"/>
        </g>
        <!-- Floating luminous butterflies & petals on right -->
        <g fill="#f0abfc" opacity="0.9">
          <path d="M530 42 C520 30 510 34 514 44 C518 51 528 49 530 44 Z"/>
          <path d="M530 42 C540 30 550 34 546 44 C542 51 532 49 530 44 Z"/>
          <path d="M235 112 C226 102 218 106 222 114 C226 120 233 118 235 114 Z" fill="#f472b6"/>
          <path d="M235 112 C244 102 252 106 248 114 C244 120 237 118 235 114 Z" fill="#f9a8d4"/>
        </g>
        <!-- Sparkles & sakura petals -->
        <g fill="#fdf4ff">
          <circle cx="290" cy="30" r="1.6" opacity="0.9"/>
          <circle cx="350" cy="22" r="2.2" opacity="0.8"/>
          <circle cx="486" cy="26" r="1.8" opacity="0.85"/>
          <circle cx="578" cy="94" r="1.6" opacity="0.75"/>
          <circle cx="256" cy="54" r="1.4" opacity="0.7"/>
          <ellipse cx="420" cy="126" rx="5" ry="2.5" transform="rotate(-24 420 126)" fill="#fbcfe8" opacity="0.75"/>
          <ellipse cx="326" cy="134" rx="4.5" ry="2.2" transform="rotate(20 326 134)" fill="#f472b6" opacity="0.7"/>
          <ellipse cx="564" cy="58" rx="4" ry="2" transform="rotate(-15 564 58)" fill="#e879f9" opacity="0.75"/>
        </g>
      </svg>
    `;
  }

  function buildVisualArtworkSvg(item, width = 72, height = 72) {
    if (!item) return '';
    const vKey = item.visualKey || '';
    const [c1, c2, c3] = item.colors || ['#a855f7', '#60a5fa', '#f472b6'];
    const uid = esc(item.id || 'item');

    if (vKey === 'sakura-ring' || vKey.includes('sakura-floral') || vKey.includes('sakura-blossom')) {
      return `
        <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
          <circle cx="40" cy="40" r="30" fill="none" stroke="${c1}" stroke-width="3" opacity="0.55"/>
          <g fill="${c2}">
            <circle cx="40" cy="10" r="5"/><circle cx="61" cy="19" r="4.6"/>
            <circle cx="70" cy="40" r="5"/><circle cx="61" cy="61" r="4.6"/>
            <circle cx="40" cy="70" r="5"/><circle cx="19" cy="61" r="4.6"/>
            <circle cx="10" cy="40" r="5"/><circle cx="19" cy="19" r="4.6"/>
          </g>
          <g fill="#fdf2f8">
            <circle cx="40" cy="10" r="1.8"/><circle cx="70" cy="40" r="1.8"/>
            <circle cx="40" cy="70" r="1.8"/><circle cx="10" cy="40" r="1.8"/>
          </g>
          <path d="M40 7 C43 2 48 4 45 9 C50 8 51 12 46 13 C48 16 44 18 41 15 C38 19 35 16 37 13 C32 12 33 8 38 9 Z" fill="#fbcfe8"/>
          <path d="M16 55 C20 52 24 56 20 60 C23 64 18 68 15 63 C11 66 8 61 13 58 Z" fill="#f9a8d4"/>
        </svg>
      `;
    }

    if (vKey === 'celestial-twigs' || vKey.includes('twigs') || vKey.includes('aura_estelar')) {
      return `
        <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
          <circle cx="40" cy="40" r="31" fill="none" stroke="${c1}" stroke-width="2.2" stroke-dasharray="6 3"/>
          <circle cx="40" cy="40" r="27" fill="none" stroke="${c2}" stroke-width="1.3" opacity="0.7"/>
          <path d="M14 26 Q24 12 42 10 Q60 12 68 28" fill="none" stroke="#e9d5ff" stroke-width="1.8" opacity="0.8"/>
          <path d="M13 52 Q24 68 42 70 Q60 68 68 50" fill="none" stroke="${c1}" stroke-width="1.8" opacity="0.8"/>
          <g fill="${c3}">
            <polygon points="40,5 42,10 47,12 42,14 40,19 38,14 33,12 38,10"/>
            <polygon points="40,61 42,66 47,68 42,70 40,75 38,70 33,68 38,66"/>
          </g>
          <circle cx="62" cy="22" r="2.2" fill="#fff"/>
          <circle cx="18" cy="58" r="2.2" fill="#fff"/>
          <circle cx="62" cy="58" r="1.8" fill="#c084fc"/>
          <circle cx="18" cy="22" r="1.8" fill="#c084fc"/>
        </svg>
      `;
    }

    if (vKey === 'neko-ribbon' || vKey.includes('neko') || vKey.includes('gato')) {
      return `
        <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
          <circle cx="40" cy="43" r="29" fill="none" stroke="${c1}" stroke-width="2.6"/>
          <polygon points="20,25 14,5 34,16" fill="#311042" stroke="#f9a8d4" stroke-width="2"/>
          <polygon points="23,21 19,10 30,16" fill="#f472b6"/>
          <polygon points="60,25 66,5 46,16" fill="#311042" stroke="#f9a8d4" stroke-width="2"/>
          <polygon points="57,21 61,10 50,16" fill="#f472b6"/>
          <path d="M40 69 C35 64 28 65 32 71 C28 76 36 77 40 73 C44 77 52 76 48 71 C52 65 45 64 40 69 Z" fill="#fb7185"/>
          <circle cx="40" cy="71" r="2.6" fill="#fde047"/>
        </svg>
      `;
    }

    if (vKey === 'cyber-ring' || vKey.includes('cyber-pulse') || vKey.includes('cyber')) {
      return `
        <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
          <circle cx="40" cy="40" r="31" fill="none" stroke="${c1}" stroke-width="2.8" stroke-dasharray="14 4 5 4"/>
          <circle cx="40" cy="40" r="25" fill="none" stroke="${c2}" stroke-width="1.5" opacity="0.75"/>
          <rect x="35" y="6" width="10" height="4" fill="${c1}" rx="1"/>
          <rect x="35" y="70" width="10" height="4" fill="${c1}" rx="1"/>
          <rect x="6" y="35" width="4" height="10" fill="${c1}" rx="1"/>
          <rect x="70" y="35" width="4" height="10" fill="${c1}" rx="1"/>
          <circle cx="62" cy="18" r="2.8" fill="#e0f2fe"/>
          <circle cx="18" cy="62" r="2.8" fill="#e0f2fe"/>
        </svg>
      `;
    }

    if (vKey === 'solar-flame' || vKey.includes('flame') || vKey.includes('chamas')) {
      return `
        <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
          <circle cx="40" cy="40" r="29" fill="none" stroke="${c1}" stroke-width="2.4" opacity="0.7"/>
          <g fill="${c2}">
            <path d="M40 5 Q45 14 40 21 Q35 14 40 5 Z"/>
            <path d="M65 15 Q61 24 54 27 Q57 19 65 15 Z"/>
            <path d="M75 40 Q66 45 59 40 Q66 35 75 40 Z"/>
            <path d="M65 65 Q57 61 54 53 Q61 56 65 65 Z"/>
            <path d="M40 75 Q35 66 40 59 Q45 66 40 75 Z"/>
            <path d="M15 65 Q19 56 26 53 Q23 61 15 65 Z"/>
            <path d="M5 40 Q14 35 21 40 Q14 45 5 40 Z"/>
            <path d="M15 15 Q23 19 26 27 Q19 24 15 15 Z"/>
          </g>
          <circle cx="40" cy="40" r="25" fill="none" stroke="#fef08a" stroke-width="1.6" stroke-dasharray="4 3"/>
        </svg>
      `;
    }

    if (vKey === 'frost-wings' || vKey.includes('frost') || vKey.includes('ice') || vKey.includes('neve')) {
      return `
        <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
          <circle cx="40" cy="40" r="30" fill="none" stroke="${c1}" stroke-width="2.4"/>
          <path d="M7 33 C18 28 27 34 32 40 C26 39 17 44 7 33 Z" fill="${c2}"/>
          <path d="M5 24 C17 20 25 27 31 35 C23 31 15 34 5 24 Z" fill="#e0f2fe"/>
          <path d="M73 33 C62 28 53 34 48 40 C54 39 63 44 73 33 Z" fill="${c2}"/>
          <path d="M75 24 C63 20 55 27 49 35 C57 31 65 34 75 24 Z" fill="#e0f2fe"/>
          <polygon points="40,6 42,12 48,13 43,16 45,22 40,18 35,22 37,16 32,13 38,12" fill="#ffffff"/>
        </svg>
      `;
    }

    if (vKey === 'rose-ribbon' || vKey.includes('rose') || vKey.includes('rosa')) {
      return `
        <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
          <circle cx="40" cy="40" r="30" fill="none" stroke="${c1}" stroke-width="2.4"/>
          <circle cx="40" cy="10" r="6.5" fill="#f43f5e"/>
          <circle cx="20" cy="21" r="5.5" fill="#e11d48"/>
          <circle cx="60" cy="21" r="5.5" fill="#e11d48"/>
          <circle cx="19" cy="59" r="5.5" fill="#ec4899"/>
          <circle cx="61" cy="59" r="5.5" fill="#ec4899"/>
          <path d="M32 69 C37 73 43 73 48 69 C46 77 34 77 32 69 Z" fill="#f472b6"/>
          <circle cx="40" cy="10" r="2.2" fill="#fda4af"/>
        </svg>
      `;
    }

    if (vKey === 'amethyst-butterfly' || vKey.includes('butterfly') || vKey.includes('borboleta')) {
      return `
        <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
          <circle cx="40" cy="40" r="31" fill="none" stroke="${c1}" stroke-width="2.2" stroke-dasharray="5 3"/>
          <g transform="translate(40,40) scale(0.95) translate(-40,-40)">
            <path d="M40 37 C32 22 18 22 20 35 C22 46 35 46 40 41 Z" fill="${c1}"/>
            <path d="M40 37 C48 22 62 22 60 35 C58 46 45 46 40 41 Z" fill="${c1}"/>
            <path d="M40 42 C35 48 27 50 29 57 C32 61 40 52 40 44 Z" fill="${c2}"/>
            <path d="M40 42 C45 48 53 50 51 57 C48 61 40 52 40 44 Z" fill="${c2}"/>
            <ellipse cx="40" cy="40" rx="2.1" ry="8" fill="#ffffff"/>
          </g>
        </svg>
      `;
    }

    if (vKey === 'frame-baroque-gold' || vKey.includes('crown') || vKey.includes('coroa')) {
      return `
        <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
          <defs>
            <linearGradient id="gold_${uid}" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="55%" stop-color="#f59e0b"/>
              <stop offset="100%" stop-color="#b45309"/>
            </linearGradient>
          </defs>
          <polygon points="15,54 20,25 31,38 40,18 49,38 60,25 65,54" fill="url(#gold_${uid})" stroke="#fef9c3" stroke-width="1.6"/>
          <rect x="15" y="54" width="50" height="7" fill="url(#gold_${uid})" rx="2.5"/>
          <circle cx="20" cy="23" r="3" fill="#fef08a"/>
          <circle cx="40" cy="16" r="3.8" fill="#ffffff"/>
          <circle cx="60" cy="23" r="3" fill="#fef08a"/>
          <circle cx="40" cy="57.5" r="2.2" fill="#a855f7"/>
        </svg>
      `;
    }

    if (vKey.includes('mascot-') || vKey.includes('corgi') || vKey.includes('shadow-cat') || vKey.includes('ghost') || vKey.includes('fox') || vKey.includes('bunny') || vKey.includes('dragon') || vKey.includes('cloud-kitten')) {
      return renderMascotSvg(item, width, height);
    }

    return `
      <svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
        <circle cx="40" cy="40" r="31" fill="none" stroke="${c1}" stroke-width="2.5" stroke-dasharray="6 3"/>
        <circle cx="40" cy="40" r="19" fill="${c2}" opacity="0.28"/>
        <polygon points="40,22 44,35 58,40 44,45 40,58 36,45 22,40 36,35" fill="${c3}"/>
      </svg>
    `;
  }

  function renderMascotSvg(item, width = 52, height = 52) {
    const vKey = item.visualKey || '';
    if (vKey.includes('corgi')) {
      return `<svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
        <ellipse cx="40" cy="52" rx="22" ry="13" fill="#f59e0b"/>
        <ellipse cx="40" cy="54" rx="14" ry="8" fill="#fef3c7"/>
        <circle cx="32" cy="40" r="13" fill="#f59e0b"/>
        <circle cx="32" cy="43" r="8" fill="#fffbeb"/>
        <polygon points="22,30 18,17 29,25" fill="#d97706"/>
        <polygon points="39,29 44,16 34,25" fill="#d97706"/>
        <path d="M27 39 Q29 41 31 39 M34 39 Q36 41 38 39" stroke="#1e293b" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      </svg>`;
    }
    if (vKey.includes('shadow-cat')) {
      return `<svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
        <ellipse cx="40" cy="56" rx="16" ry="12" fill="#1e1b4b" stroke="#a855f7" stroke-width="1.8"/>
        <circle cx="40" cy="37" r="14" fill="#0f0a22" stroke="#c084fc" stroke-width="1.8"/>
        <polygon points="28,28 24,13 36,22" fill="#0f0a22" stroke="#c084fc" stroke-width="1.6"/>
        <polygon points="52,28 56,13 44,22" fill="#0f0a22" stroke="#c084fc" stroke-width="1.6"/>
        <circle cx="35" cy="37" r="2.6" fill="#e879f9"/>
        <circle cx="45" cy="37" r="2.6" fill="#e879f9"/>
      </svg>`;
    }
    if (vKey.includes('ghost')) {
      return `<svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
        <path d="M22 58 C22 30 30 18 40 18 C50 18 58 30 58 58 C53 54 48 61 44 58 C40 54 36 61 32 58 C28 54 25 60 22 58 Z" fill="#e0e7ff" stroke="#a5b4fc" stroke-width="1.8"/>
        <circle cx="35" cy="37" r="2.6" fill="#312e81"/>
        <circle cx="45" cy="37" r="2.6" fill="#312e81"/>
        <circle cx="32" cy="42" r="2.4" fill="#f472b6" opacity="0.65"/>
        <circle cx="48" cy="42" r="2.4" fill="#f472b6" opacity="0.65"/>
      </svg>`;
    }
    if (vKey.includes('fox')) {
      return `<svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
        <ellipse cx="42" cy="56" rx="18" ry="12" fill="#ea580c"/>
        <circle cx="38" cy="38" r="14" fill="#f97316"/>
        <path d="M26 42 Q38 50 50 42 Q44 52 38 52 Q32 52 26 42 Z" fill="#ffedd5"/>
        <polygon points="27,28 22,12 35,23" fill="#ea580c"/>
        <polygon points="49,28 54,12 41,23" fill="#ea580c"/>
        <circle cx="34" cy="37" r="2.2" fill="#1e293b"/>
        <circle cx="43" cy="37" r="2.2" fill="#1e293b"/>
      </svg>`;
    }
    if (vKey.includes('bunny')) {
      return `<svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
        <ellipse cx="33" cy="21" rx="5" ry="13" fill="#fbcfe8" stroke="#f472b6" stroke-width="1.2"/>
        <ellipse cx="47" cy="21" rx="5" ry="13" fill="#fbcfe8" stroke="#f472b6" stroke-width="1.2"/>
        <circle cx="40" cy="44" r="15" fill="#fdf2f8"/>
        <circle cx="35" cy="43" r="2.2" fill="#475569"/>
        <circle cx="45" cy="43" r="2.2" fill="#475569"/>
        <polygon points="56,48 58,52 62,53 58,55 56,59 54,55 50,53 54,52" fill="#fde047"/>
      </svg>`;
    }
    if (vKey.includes('dragon')) {
      return `<svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
        <path d="M18 42 C10 34 16 24 28 32 Z" fill="#a855f7"/>
        <path d="M62 42 C70 34 64 24 52 32 Z" fill="#a855f7"/>
        <ellipse cx="40" cy="54" rx="17" ry="13" fill="#7c3aed"/>
        <circle cx="40" cy="36" r="14" fill="#8b5cf6"/>
        <polygon points="32,23 28,13 36,21" fill="#fde047"/>
        <polygon points="48,23 52,13 44,21" fill="#fde047"/>
        <circle cx="35" cy="35" r="2.5" fill="#fef08a"/>
        <circle cx="45" cy="35" r="2.5" fill="#fef08a"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 80 80" width="${width}" height="${height}" aria-hidden="true">
      <path d="M20 58 C14 58 10 52 14 45 C12 36 22 32 29 36 C33 29 47 29 51 36 C58 32 68 36 66 45 C70 52 66 58 60 58 Z" fill="#e0e7ff"/>
      <circle cx="40" cy="38" r="14" fill="#ffffff" stroke="#c084fc" stroke-width="1.4"/>
      <polygon points="30,28 26,17 36,24" fill="#fbcfe8"/>
      <polygon points="50,28 54,17 44,24" fill="#fbcfe8"/>
      <circle cx="35" cy="38" r="2" fill="#334155"/>
      <circle cx="45" cy="38" r="2" fill="#334155"/>
      <circle cx="32" cy="41" r="2" fill="#f472b6" opacity="0.65"/>
      <circle cx="48" cy="41" r="2" fill="#f472b6" opacity="0.65"/>
    </svg>`;
  }

  function renderAvatarThumb(item) {
    return `
      <button class="flock-avatar-item-circle" data-item-id="${esc(item.id)}" type="button" title="${esc(item.name)}" aria-label="${esc(item.name)}">
        ${buildVisualArtworkSvg(item, 60, 60)}
      </button>
    `;
  }

  function renderEffectArtworkSvg(item) {
    const vKey = item.visualKey || '';
    const [c1, c2, c3] = item.colors || ['#a855f7', '#ec4899', '#fff'];
    if (vKey.includes('sakura')) {
      return `<svg viewBox="0 0 180 76" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <defs><linearGradient id="fx1_${esc(item.id)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b0764"/><stop offset="50%" stop-color="#9d174d"/><stop offset="100%" stop-color="#db2777"/></linearGradient></defs>
        <rect width="180" height="76" fill="url(#fx1_${esc(item.id)})"/>
        <ellipse cx="45" cy="26" rx="10" ry="5" transform="rotate(-28 45 26)" fill="#fbcfe8" opacity="0.85"/>
        <ellipse cx="95" cy="18" rx="8" ry="4" transform="rotate(18 95 18)" fill="#f9a8d4" opacity="0.9"/>
        <ellipse cx="144" cy="42" rx="11" ry="5" transform="rotate(-15 144 42)" fill="#fdf2f8" opacity="0.8"/>
        <path d="M126 30 C118 20 110 24 114 33 C118 39 124 37 126 32 Z" fill="#e879f9"/>
        <path d="M126 30 C134 20 142 24 138 33 C134 39 128 37 126 32 Z" fill="#f0abfc"/>
      </svg>`;
    }
    if (vKey.includes('matrix')) {
      return `<svg viewBox="0 0 180 76" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="76" fill="#061630"/>
        <g stroke="#38bdf8" stroke-width="1.4" opacity="0.45">
          <line x1="25" y1="0" x2="25" y2="76"/><line x1="58" y1="0" x2="58" y2="76"/><line x1="90" y1="0" x2="90" y2="76"/><line x1="128" y1="0" x2="128" y2="76"/><line x1="156" y1="0" x2="156" y2="76"/>
        </g>
        <circle cx="90" cy="38" r="24" fill="#0ea5e9" opacity="0.28"/>
        <rect x="74" y="18" width="32" height="40" fill="none" stroke="#7dd3fc" stroke-width="1.5" opacity="0.7"/>
      </svg>`;
    }
    if (vKey.includes('galaxy')) {
      return `<svg viewBox="0 0 180 76" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="76" fill="#130934"/>
        <ellipse cx="90" cy="38" rx="70" ry="26" fill="#7c3aed" opacity="0.42"/>
        <ellipse cx="90" cy="38" rx="44" ry="16" fill="#e879f9" opacity="0.52"/>
        <circle cx="90" cy="38" r="10" fill="#fdf4ff" opacity="0.85"/>
        <circle cx="28" cy="18" r="2" fill="#fff"/><circle cx="152" cy="56" r="2" fill="#fff"/>
      </svg>`;
    }
    if (vKey.includes('city')) {
      return `<svg viewBox="0 0 180 76" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="76" fill="#1a0b38"/>
        <rect x="14" y="24" width="24" height="52" fill="#31105f"/>
        <rect x="46" y="14" width="30" height="62" fill="#4c1d95"/>
        <rect x="86" y="28" width="28" height="48" fill="#3b0764"/>
        <rect x="122" y="10" width="36" height="66" fill="#581c87"/>
        <line x1="56" y1="0" x2="56" y2="76" stroke="#22d3ee" stroke-width="2" opacity="0.55"/>
        <line x1="138" y1="0" x2="138" y2="76" stroke="#ec4899" stroke-width="2" opacity="0.55"/>
      </svg>`;
    }
    if (vKey.includes('inferno') || vKey.includes('flame')) {
      return `<svg viewBox="0 0 180 76" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="76" fill="#2a0a04"/>
        <path d="M0 76 L20 34 L40 62 L64 20 L88 58 L116 24 L142 56 L166 28 L180 76 Z" fill="#ea580c" opacity="0.85"/>
        <path d="M12 76 L34 46 L58 66 L82 32 L106 64 L134 38 L164 76 Z" fill="#fbbf24" opacity="0.85"/>
      </svg>`;
    }
    if (vKey.includes('snow') || vKey.includes('neve')) {
      return `<svg viewBox="0 0 180 76" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="76" fill="#082f49"/>
        <ellipse cx="90" cy="38" rx="68" ry="30" fill="#0284c7" opacity="0.4"/>
        <g stroke="#e0f2fe" stroke-width="2" stroke-linecap="round">
          <line x1="48" y1="18" x2="48" y2="54"/><line x1="32" y1="27" x2="64" y2="45"/><line x1="64" y1="27" x2="32" y2="45"/>
          <line x1="126" y1="14" x2="126" y2="44"/><line x1="113" y1="22" x2="139" y2="36"/><line x1="139" y1="22" x2="113" y2="36"/>
        </g>
        <circle cx="88" cy="24" r="3" fill="#fff"/><circle cx="154" cy="56" r="2.5" fill="#bae6fd"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 180 76" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
      <rect width="180" height="76" fill="${c1}"/>
      <ellipse cx="90" cy="38" rx="66" ry="26" fill="${c2}" opacity="0.45"/>
      <circle cx="52" cy="34" r="14" fill="${c3}" opacity="0.3"/>
      <circle cx="132" cy="40" r="18" fill="${c3}" opacity="0.25"/>
    </svg>`;
  }

  function renderEffectThumb(item) {
    return `
      <button class="flock-effect-art-card" data-item-id="${esc(item.id)}" type="button" title="${esc(item.name)}" aria-label="${esc(item.name)}">
        ${renderEffectArtworkSvg(item)}
        <span class="flock-effect-label">${esc(item.name)}</span>
      </button>
    `;
  }

  function renderBannerArtworkSvg(item) {
    const vKey = item.visualKey || '';
    const [c1, c2, c3] = item.colors || ['#3b0764', '#9333ea', '#f472b6'];
    if (vKey.includes('sakura-night')) {
      return `<svg viewBox="0 0 180 86" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="86" fill="#22093a"/>
        <circle cx="118" cy="38" r="20" fill="#fdf4ff" opacity="0.88"/>
        <path d="M12 86 C26 54 44 42 74 28 C58 46 46 66 36 86 Z" fill="#1e1b4b"/>
        <circle cx="54" cy="24" r="26" fill="#ec4899" opacity="0.88"/>
        <circle cx="88" cy="28" r="22" fill="#f472b6" opacity="0.85"/>
        <circle cx="24" cy="34" r="20" fill="#db2777" opacity="0.8"/>
      </svg>`;
    }
    if (vKey.includes('moonlit-ocean')) {
      return `<svg viewBox="0 0 180 86" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="86" fill="#071e3d"/>
        <circle cx="90" cy="34" r="21" fill="#e0f2fe"/>
        <ellipse cx="44" cy="44" rx="46" ry="12" fill="#0ea5e9" opacity="0.4"/>
        <rect x="0" y="56" width="180" height="30" fill="#0369a1" opacity="0.7"/>
        <path d="M0 64 Q45 58 90 64 T180 64 L180 86 L0 86 Z" fill="#0c4a6e"/>
      </svg>`;
    }
    if (vKey.includes('cyber-skyline')) {
      return `<svg viewBox="0 0 180 86" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="86" fill="#150836"/>
        <rect x="10" y="28" width="20" height="58" fill="#31105e"/>
        <rect x="38" y="16" width="24" height="70" fill="#4c1d95"/>
        <rect x="70" y="24" width="22" height="62" fill="#1e1b4b"/>
        <rect x="100" y="12" width="28" height="74" fill="#3b0764"/>
        <rect x="136" y="30" width="32" height="56" fill="#312e81"/>
        <rect x="44" y="24" width="10" height="4" fill="#22d3ee"/><rect x="108" y="22" width="12" height="4" fill="#f472b6"/>
      </svg>`;
    }
    if (vKey.includes('synth-workstation')) {
      return `<svg viewBox="0 0 180 86" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="86" fill="#170b36"/>
        <rect x="26" y="20" width="52" height="34" rx="4" fill="#0f172a" stroke="#a855f7" stroke-width="2"/>
        <rect x="88" y="18" width="60" height="38" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
        <rect x="18" y="60" width="144" height="26" fill="#2e1065"/>
        <rect x="36" y="28" width="32" height="16" fill="#c084fc" opacity="0.45"/>
      </svg>`;
    }
    if (vKey.includes('enchanted-forest')) {
      return `<svg viewBox="0 0 180 86" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="180" height="86" fill="#022c22"/>
        <polygon points="90,12 124,78 56,78" fill="#065f46" opacity="0.65"/>
        <polygon points="22,86 38,24 54,86" fill="#064e3b"/>
        <polygon points="128,86 146,20 164,86" fill="#064e3b"/>
        <circle cx="76" cy="54" r="2.4" fill="#6ee7b7"/><circle cx="108" cy="40" r="2.2" fill="#a7f3d0"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 180 86" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
      <defs><linearGradient id="bn_${esc(item.id)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="60%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/></linearGradient></defs>
      <rect width="180" height="86" fill="url(#bn_${esc(item.id)})"/>
      <circle cx="96" cy="48" r="14" fill="#fef08a" opacity="0.88"/>
      <path d="M0 64 L48 48 L96 62 L144 46 L180 62 L180 86 L0 86 Z" fill="#1e1b4b" opacity="0.88"/>
    </svg>`;
  }

  function renderBannerCard(item) {
    return `
      <button class="flock-banner-thumb-card" data-item-id="${esc(item.id)}" type="button" title="${esc(item.name)}" aria-label="${esc(item.name)}">
        ${renderBannerArtworkSvg(item)}
        <span class="flock-banner-overlay-text">${esc(item.name)}</span>
      </button>
    `;
  }

  function renderFramePlateItem(item) {
    const [c1, c2] = item.colors || ['#a855f7', '#60a5fa'];
    if (item.category === 'profile_frame') {
      return `
        <button class="flock-moldura-preview-card" data-item-id="${esc(item.id)}" type="button" style="--fr1:${esc(c1)};--fr2:${esc(c2)}" title="${esc(item.name)}" aria-label="${esc(item.name)}">
          <svg viewBox="0 0 68 88" width="56" height="72" aria-hidden="true">
            <rect x="8" y="8" width="52" height="72" rx="10" fill="rgba(12,8,28,0.85)" stroke="${esc(c1)}" stroke-width="3"/>
            <rect x="13" y="13" width="42" height="62" rx="7" fill="none" stroke="${esc(c2)}" stroke-width="1.2" opacity="0.85"/>
            <circle cx="14" cy="14" r="3.5" fill="${esc(c2)}"/>
            <circle cx="54" cy="14" r="3.5" fill="${esc(c2)}"/>
            <circle cx="14" cy="74" r="3.5" fill="${esc(c2)}"/>
            <circle cx="54" cy="74" r="3.5" fill="${esc(c2)}"/>
            <polygon points="34,3 38,9 30,9" fill="${esc(c1)}"/>
          </svg>
        </button>
      `;
    }
    return `
      <button class="flock-placa-preview-card" data-item-id="${esc(item.id)}" type="button" style="--np1:${esc(c1)};--np2:${esc(c2)}" title="${esc(item.name)}" aria-label="${esc(item.name)}">
        <span class="flock-placa-bar">
          <span class="placa-gem">${esc(item.previewIcon)}</span>
          <b>${esc(item.name)}</b>
        </span>
      </button>
    `;
  }

  function renderCollectionArtworkSvg(col) {
    const id = col.id;
    const accent = col.accent || '#c084fc';
    if (id === 'sakura') {
      return `<svg viewBox="0 0 140 62" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="140" height="62" fill="#2d0936"/><ellipse cx="42" cy="24" rx="10" ry="5" transform="rotate(-25 42 24)" fill="#f472b6"/><ellipse cx="96" cy="34" rx="12" ry="5" transform="rotate(20 96 34)" fill="#fbcfe8"/><circle cx="72" cy="18" r="16" fill="#ec4899" opacity="0.22"/>
      </svg>`;
    }
    if (id === 'galaxia') {
      return `<svg viewBox="0 0 140 62" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="140" height="62" fill="#0d0b2b"/><circle cx="88" cy="30" r="14" fill="#6366f1" opacity="0.7"/><ellipse cx="88" cy="30" rx="26" ry="6" transform="rotate(-18 88 30)" fill="none" stroke="#a5b4fc" stroke-width="2"/><circle cx="32" cy="20" r="6" fill="#c084fc" opacity="0.8"/><circle cx="24" cy="44" r="1.8" fill="#fff"/>
      </svg>`;
    }
    if (id === 'gotica') {
      return `<svg viewBox="0 0 140 62" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="140" height="62" fill="#170721"/><path d="M0 16 Q70 38 140 16" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 4"/><circle cx="96" cy="38" r="12" fill="#be123c"/><circle cx="96" cy="38" r="6" fill="#fb7185"/>
      </svg>`;
    }
    if (id === 'gamer') {
      return `<svg viewBox="0 0 140 62" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="140" height="62" fill="#0a1638"/><rect x="34" y="20" width="54" height="24" rx="10" fill="none" stroke="#22d3ee" stroke-width="2.2"/><circle cx="48" cy="32" r="4" fill="#a855f7"/><circle cx="74" cy="32" r="3" fill="#22d3ee"/>
      </svg>`;
    }
    if (id === 'natureza') {
      return `<svg viewBox="0 0 140 62" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="140" height="62" fill="#052e23"/><path d="M36 44 C46 22 68 20 62 42 C52 48 40 48 36 44 Z" fill="#10b981"/><path d="M84 28 C94 14 114 20 104 38 Z" fill="#34d399"/><circle cx="116" cy="18" r="2.2" fill="#fde047"/>
      </svg>`;
    }
    if (id === 'retro') {
      return `<svg viewBox="0 0 140 62" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="140" height="62" fill="#2b1206"/><rect x="44" y="14" width="52" height="34" rx="4" fill="#451a03" stroke="#f59e0b" stroke-width="2.2"/><rect x="52" y="21" width="36" height="20" fill="#fbbf24" opacity="0.5"/>
      </svg>`;
    }
    if (id === 'fofo') {
      return `<svg viewBox="0 0 140 62" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
        <rect width="140" height="62" fill="#3b0c2e"/>
        <polygon points="36,24 33,11 45,19" fill="#fbcfe8"/><polygon points="56,24 59,11 47,19" fill="#fbcfe8"/>
        <circle cx="46" cy="34" r="13" fill="#fbcfe8"/>
        <circle cx="42" cy="34" r="1.8" fill="#334155"/><circle cx="50" cy="34" r="1.8" fill="#334155"/>
        <circle cx="40" cy="37" r="2" fill="#f472b6" opacity="0.7"/><circle cx="52" cy="37" r="2" fill="#f472b6" opacity="0.7"/>
        <path d="M84 46 C84 26 90 20 96 20 C102 20 108 26 108 46 C103 43 99 47 96 44 C93 47 89 43 84 46 Z" fill="#e0e7ff"/>
        <circle cx="93" cy="32" r="1.8" fill="#312e81"/><circle cx="99" cy="32" r="1.8" fill="#312e81"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 140 62" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
      <rect width="140" height="62" fill="#180b36"/><circle cx="96" cy="26" r="12" fill="#fef08a" opacity="0.9"/><circle cx="101" cy="24" r="10" fill="#180b36"/><circle cx="46" cy="36" r="13" fill="${accent}" opacity="0.7"/>
    </svg>`;
  }

  function renderCollectionCard(col, activeCollection) {
    const isActive = activeCollection === col.id;
    return `
      <button class="flock-ideia-collection-card ${isActive ? 'active' : ''}" data-pick-col="${esc(col.id)}" type="button" style="--cl1:${esc(col.accent)}">
        <div class="flock-ideia-art-thumb">
          ${renderCollectionArtworkSvg(col)}
        </div>
        <div class="flock-ideia-info">
          <h4>${esc(col.label)}</h4>
          <p>${esc(col.subtitle)}</p>
        </div>
      </button>
    `;
  }

  function renderMascotItem(item) {
    return `
      <button class="flock-mascot-circle-card" data-item-id="${esc(item.id)}" type="button" title="${esc(item.name)}" aria-label="${esc(item.name)}">
        ${renderMascotSvg(item, 44, 44)}
      </button>
    `;
  }

  function renderReactionItem(item) {
    return `
      <button class="flock-reaction-badge-btn" data-item-id="${esc(item.id)}" type="button" title="${esc(item.name)}" aria-label="${esc(item.name)}">
        <span class="rx-glyph">${esc(item.previewIcon)}</span>
      </button>
    `;
  }

  function renderThemeArtworkSvg(item) {
    const [c1, c2, c3] = item.colors || ['#3b0764', '#ec4899', '#110e20'];
    return `<svg viewBox="0 0 260 54" preserveAspectRatio="none" class="flock-card-bg-svg" aria-hidden="true">
      <defs><linearGradient id="thm_${esc(item.id)}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${esc(c1)}"/><stop offset="60%" stop-color="${esc(c2)}"/><stop offset="100%" stop-color="${esc(c3)}"/></linearGradient></defs>
      <rect width="260" height="54" fill="url(#thm_${esc(item.id)})"/>
      <path d="M0 44 L45 28 L88 40 L142 22 L198 38 L260 26 L260 54 L0 54 Z" fill="rgba(6,4,16,0.58)"/>
    </svg>`;
  }

  function renderThemeCard(item) {
    return `
      <button class="flock-theme-panoramic-card" data-item-id="${esc(item.id)}" type="button" title="${esc(item.name)}" aria-label="${esc(item.name)}">
        ${renderThemeArtworkSvg(item)}
        <span class="flock-thm-overlay">
          <span class="flock-thm-icon">${esc(item.previewIcon)}</span>
          <strong>${esc(item.name)}</strong>
        </span>
      </button>
    `;
  }

  async function mountFlockView(container, ctx) {
    if (!container) return;
    const { api } = ctx;

    let stateUi = container._flockUiState || {
      railTab: 'shop',
      shopCategory: 'destaques',
      activeCollection: 'all',
      searchQuery: '',
      previewItem: null,
      previewEquipped: {},
      balanceCoins: 12480,
    };
    container._flockUiState = stateUi;

    let overview = null;

    const loadData = async () => {
      try {
        const headers = typeof api.getAuthHeaders === 'function' ? api.getAuthHeaders() : {};
        const r = await fetch('/api/flock?action=overview', { headers });
        const data = await r.json().catch(() => null);
        if (r.ok && data) {
          overview = data;
          if (overview.flockProfile?.user) {
            ctx.user = overview.flockProfile.user;
            if (ctx.onUserUpdated) ctx.onUserUpdated(overview.flockProfile.user);
          }
        }
      } catch {
        // Fallback safely without throwing
      }
      render();
    };

    activeRefreshFn = loadData;

    const renderItemModal = () => {
      const item = stateUi.previewItem;
      if (!item) return '';
      const serverUser = overview?.flockProfile?.user || ctx.user;
      const cosmetics = overview?.flockProfile?.cosmetics || serverUser?.flockCosmetics || { owned: [], equipped: {} };
      const isOwned = (cosmetics.owned || []).includes(item.id);
      const isEquipped = item.slot && cosmetics.equipped?.[item.slot] === item.id;
      const isTesting = item.slot && stateUi.previewEquipped?.[item.slot] === item.id;

      return `
        <div class="flock-modal-backdrop" id="flockItemModalBackdrop">
          <div class="flock-item-preview-dialog" role="dialog" aria-modal="true" aria-label="${esc(item.name)}">
            <div class="flock-dialog-header">
              <span class="flock-rarity-pill rarity-${esc(item.rarity)}">${esc(String(item.rarity || 'raro').toUpperCase())}</span>
              <button class="flock-dialog-close-btn" id="flockCloseDialogBtn" type="button" aria-label="Fechar">✕</button>
            </div>

            <div class="flock-dialog-hero-art">
              ${buildVisualArtworkSvg(item, 100, 100)}
            </div>

            <h3 class="flock-dialog-title">${esc(item.name)}</h3>
            <p class="flock-dialog-desc">${esc(item.description)}</p>

            <div class="flock-dialog-meta-row tabular-nums">
              <div><span>Preço:</span> <strong>🪙 ${Number(item.priceVeyra || 480).toLocaleString('pt-BR')}</strong></div>
              <div><span>Status:</span> <strong class="${isEquipped ? 'tone-ok' : ''}">${isEquipped ? 'Equipado ✓' : (isOwned ? 'Adquirido' : (isTesting ? 'Em Prévia' : 'Disponível'))}</strong></div>
            </div>

            <div class="flock-dialog-actions">
              ${isOwned
                ? `<button class="flock-btn-primary flock-dialog-action-btn" id="flockEquipBtn" data-item-id="${esc(item.id)}" data-unequip="${isEquipped ? '1' : '0'}" type="button">
                    ${isEquipped ? 'Desequipar' : 'Equipar no Perfil'}
                  </button>`
                : `<button class="flock-btn-primary flock-dialog-action-btn" id="flockBuyBtn" data-item-id="${esc(item.id)}" type="button">
                    Comprar · 🪙 ${Number(item.priceVeyra || 480).toLocaleString('pt-BR')}
                  </button>`}
              <button class="flock-btn-ghost" id="flockTestPreviewBtn" data-item-id="${esc(item.id)}" type="button">Testar no Perfil</button>
            </div>
          </div>
        </div>
      `;
    };

    const render = () => {
      const catalog = overview?.catalog || [];
      const serverUser = overview?.flockProfile?.user || ctx.user || null;
      const cosmetics = overview?.flockProfile?.cosmetics || serverUser?.flockCosmetics || { owned: [], equipped: {} };

      const q = stateUi.searchQuery;
      const colFilter = stateUi.activeCollection;

      const avatarItems = pickOrderedItems(catalog, 'avatar_decoration', REF_AVATAR_IDS, 8, q, colFilter);
      const effectItems = pickOrderedItems(catalog, 'profile_effect', REF_EFFECT_IDS, 7, q, colFilter);
      const trendingItems = pickOrderedItems(catalog, null, REF_TRENDING_IDS, 5, q, colFilter);
      const bannerItems = pickOrderedItems(catalog, 'animated_banner', REF_BANNER_IDS, 6, q, colFilter);
      const frameItems = pickOrderedItems(catalog, 'profile_frame', REF_FRAME_IDS, 4, q, colFilter);
      const plateItems = pickOrderedItems(catalog, 'nameplate', REF_PLATE_IDS, 6, q, colFilter);
      const mascotItems = pickOrderedItems(catalog, 'mascot', REF_MASCOT_IDS, 6, q, colFilter);
      const reactionItems = pickOrderedItems(catalog, 'reaction_effect', REF_REACTION_IDS, 10, q, colFilter);
      const themeItems = pickOrderedItems(catalog, 'profile_theme', REF_THEME_IDS, 4, q, colFilter);

      const extrasList = [
        { id: 'insignias', label: 'Insígnias Exclusivas', icon: '🛡️' },
        { id: 'conquistas', label: 'Conquistas e Badges', icon: '🏆' },
        { id: 'assinatura', label: 'Planos de Assinatura', icon: '💳' },
        { id: 'eventos', label: 'Eventos Temáticos', icon: '🎉' },
        { id: 'presentes', label: 'Presentes Virtuais', icon: '🎁' },
        { id: 'efeitos_msg', label: 'Efeitos de Mensagem', icon: '💬' },
        { id: 'planos_com', label: 'Planos de Comunidade', icon: '👥' },
      ];

      const dockFeatures = [
        { id: 'comunidades', label: 'Comunidades', icon: '👥' },
        { id: 'conversas', label: 'Conversas', icon: '💬' },
        { id: 'voz_video', label: 'Voz e Vídeo', icon: '🔊' },
        { id: 'chamadas', label: 'Chamadas', icon: '📞' },
        { id: 'streams', label: 'Streams', icon: '📹' },
        { id: 'reagidas', label: 'Mensagens Reagidas', icon: '💀' },
        { id: 'mencoes', label: 'Menções', icon: '@' },
        { id: 'notificacoes', label: 'Notificações', icon: '🔔' },
        { id: 'perfis', label: 'Perfis Personalizados', icon: '👤' },
        { id: 'inventario', label: 'Inventário', icon: '💼' },
        { id: 'eventos', label: 'Eventos', icon: '📅' },
        { id: 'config_avancadas', label: 'Configurações Avançadas', icon: '⚙️' },
      ];

      const userDisplay = serverUser?.displayName || 'Aurora ✨';
      const coinBalance = Number(serverUser?.veyra?.balance ?? stateUi.balanceCoins);
      const coinDisplay = coinBalance.toLocaleString('pt-BR');

      const previewAvatarItem = stateUi.previewEquipped?.avatarDecoration
        ? catalog.find((c) => c.id === stateUi.previewEquipped.avatarDecoration)
        : (cosmetics.equipped?.avatarDecoration ? catalog.find((c) => c.id === cosmetics.equipped.avatarDecoration) : null);

      container.innerHTML = `
        <div class="flock-ref-window" id="flockRefWindow">
          <!-- 1. LEFT NAVIGATION RAIL -->
          <aside class="flock-rail-aside" aria-label="Navegação FLOCK">
            <div class="flock-rail-header">
              <div class="flock-rail-logo-circle">
                ${renderFlockBirdSvg(26)}
              </div>
              <span class="flock-rail-title">FLOCK</span>
            </div>

            <nav class="flock-rail-nav">
              <button class="flock-rail-btn ${stateUi.railTab === 'inicio' ? 'active' : ''}" data-rail-tab="inicio" type="button">
                <span class="rail-ico">🏠</span><span>Início</span>
              </button>
              <button class="flock-rail-btn ${stateUi.railTab === 'mensagens' ? 'active' : ''}" data-rail-tab="mensagens" type="button">
                <span class="rail-ico">💬</span><span>Mensagens</span>
              </button>
              <button class="flock-rail-btn ${stateUi.railTab === 'amigos' ? 'active' : ''}" data-rail-tab="amigos" type="button">
                <span class="rail-ico">👥</span><span>Amigos</span>
              </button>
              <button class="flock-rail-btn ${stateUi.railTab === 'comunidades' ? 'active' : ''}" data-rail-tab="comunidades" type="button">
                <span class="rail-ico">🛡️</span><span>Comunidades</span>
              </button>
              <button class="flock-rail-btn ${stateUi.railTab === 'voz' ? 'active' : ''}" data-rail-tab="voz" type="button">
                <span class="rail-ico">🎧</span><span>Voz e Vídeo</span>
              </button>
              <button class="flock-rail-btn ${stateUi.railTab === 'shop' ? 'active' : ''}" data-rail-tab="shop" type="button">
                <span class="rail-ico">🛍️</span><span>Loja</span>
              </button>
              <button class="flock-rail-btn ${stateUi.railTab === 'perfil' ? 'active' : ''}" data-rail-tab="perfil" type="button">
                <span class="rail-ico">👤</span><span>Perfil</span>
              </button>
              <button class="flock-rail-btn ${stateUi.railTab === 'config' ? 'active' : ''}" data-rail-tab="config" type="button">
                <span class="rail-ico">⚙️</span><span>Configurações</span>
              </button>
            </nav>

            <div class="flock-rail-user-footer">
              <div class="flock-rail-user-avatar">
                <img src="/public/assets/aistudio/1796043974954_220913b8.jpg" alt="${esc(userDisplay)}">
                ${previewAvatarItem ? `<span class="flock-avatar-deco-overlay">${buildVisualArtworkSvg(previewAvatarItem, 44, 44)}</span>` : ''}
                <i class="flock-user-online-dot"></i>
              </div>
              <div class="flock-rail-user-meta">
                <strong>${esc(userDisplay)}</strong>
                <small>Online</small>
              </div>
              <button class="flock-rail-mic-btn" type="button" title="Status de Áudio" aria-label="Status de Áudio">🎙️</button>
            </div>
          </aside>

          <!-- 2. MAIN STORE CONTENT STAGE -->
          <main class="flock-store-main">
            <!-- HERO STAGE & TOP BAR -->
            <div class="flock-grid-row-hero">
              <div class="flock-hero-left-col">
                <!-- Anime Banner with Slogan -->
                <div class="flock-anime-slogan-strip">
                  <div class="flock-anime-art-crop">
                    ${renderHeroAnimeBannerArt()}
                  </div>
                  <div class="flock-anime-overlay-content">
                    <div class="flock-slogan-lockup">
                      <h3>FLOCK</h3>
                      <p>Conecte • Personalize • Viva</p>
                    </div>
                  </div>
                </div>

                <!-- Loja Topbar & Search -->
                <header class="flock-store-topbar">
                  <div class="flock-store-heading">
                    <h2>Loja</h2>
                    ${colFilter !== 'all' ? `<button class="flock-clear-filter-btn" id="flockClearColBtn" type="button">Coleção: ${esc(colFilter)} ✕</button>` : ''}
                  </div>
                  <div class="flock-store-search-wrap">
                    <span class="search-ico" aria-hidden="true">🔍</span>
                    <input id="flockSearchInput" type="search" aria-label="Buscar itens na loja FLOCK" placeholder="Buscar itens..." value="${esc(stateUi.searchQuery)}">
                  </div>
                  <button class="flock-coin-counter" id="flockCoinCounterBtn" type="button" title="Saldo VEYRA / Moedas">
                    <span>🪙</span>
                    <strong class="tabular-nums">${esc(coinDisplay)}</strong>
                    <span class="coin-plus">＋</span>
                  </button>
                </header>

                <!-- Category Filter Pills -->
                <nav class="flock-pills-bar" aria-label="Categorias da Loja">
                  <button class="flock-filter-pill ${stateUi.shopCategory === 'destaques' ? 'active' : ''}" data-pill-cat="destaques" type="button">Destaques</button>
                  <button class="flock-filter-pill ${stateUi.shopCategory === 'avatar' ? 'active' : ''}" data-pill-cat="avatar" type="button">Avatar</button>
                  <button class="flock-filter-pill ${stateUi.shopCategory === 'banners' ? 'active' : ''}" data-pill-cat="banners" type="button">Banners</button>
                  <button class="flock-filter-pill ${stateUi.shopCategory === 'efeitos' ? 'active' : ''}" data-pill-cat="efeitos" type="button">Efeitos</button>
                  <button class="flock-filter-pill ${stateUi.shopCategory === 'molduras' ? 'active' : ''}" data-pill-cat="molduras" type="button">Molduras</button>
                  <button class="flock-filter-pill ${stateUi.shopCategory === 'placas' ? 'active' : ''}" data-pill-cat="placas" type="button">Placas</button>
                  <button class="flock-filter-pill ${stateUi.shopCategory === 'colecoes' ? 'active' : ''}" data-pill-cat="colecoes" type="button">Coleções</button>
                </nav>

                <!-- Moon Promo Box -->
                <div class="flock-celestial-moon-card" id="sec-celestial">
                  <div class="moon-card-copy">
                    <h3>Coleção Celestial</h3>
                    <p>Decore seu perfil com o brilho das estrelas.</p>
                    <button class="flock-action-chip" data-pick-col="celestial" type="button">Ver coleção →</button>
                  </div>
                  <div class="moon-card-graphic" aria-hidden="true">
                    <svg viewBox="0 0 100 100" width="92" height="92">
                      <defs>
                        <linearGradient id="moonGradRef" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stop-color="#fef9c3"/>
                          <stop offset="55%" stop-color="#fbbf24"/>
                          <stop offset="100%" stop-color="#d97706"/>
                        </linearGradient>
                      </defs>
                      <path d="M58 10 A 38 38 0 1 0 88 68 A 28 28 0 1 1 58 10 Z" fill="url(#moonGradRef)"/>
                      <circle cx="26" cy="24" r="2.2" fill="#fff"/>
                      <circle cx="40" cy="14" r="1.8" fill="#fef08a"/>
                      <polygon points="74,22 76,27 81,29 76,31 74,36 72,31 67,29 72,27" fill="#fef08a"/>
                      <polygon points="24,62 25,66 29,67 25,68 24,72 23,68 19,67 23,66" fill="#fef08a"/>
                    </svg>
                  </div>
                </div>

                <!-- Em alta esta semana -->
                <section class="flock-glass-card" id="sec-destaques">
                  <div class="card-head">
                    <h3>Em alta esta semana ⭐</h3>
                    <button class="text-link-xs" data-pill-cat="destaques" type="button">Ver tudo →</button>
                  </div>
                  <div class="flock-trending-row">
                    ${trendingItems.length ? trendingItems.map((item) => `
                      <button class="flock-trend-card" data-item-id="${esc(item.id)}" type="button" title="${esc(item.name)}" aria-label="${esc(item.name)}">
                        ${buildVisualArtworkSvg(item, 56, 56)}
                      </button>
                    `).join('') : '<p class="flock-empty-inline">Nenhum item encontrado para este filtro.</p>'}
                  </div>
                </section>
              </div>

              <!-- CENTER COLUMN: Decorações de Avatar + Banners Animados -->
              <div class="flock-hero-mid-col">
                <section class="flock-glass-card" id="sec-avatar">
                  <div class="card-head">
                    <h3>Decorações de Avatar</h3>
                  </div>
                  <div class="flock-avatar-grid-4x2">
                    ${avatarItems.length ? avatarItems.map((item) => renderAvatarThumb(item)).join('') : '<p class="flock-empty-inline">Nenhuma decoração encontrada.</p>'}
                  </div>
                </section>

                <section class="flock-glass-card" id="sec-banners">
                  <div class="card-head">
                    <h3>Banners Animados</h3>
                  </div>
                  <div class="flock-banners-grid">
                    ${bannerItems.length ? bannerItems.map((item) => renderBannerCard(item)).join('') : '<p class="flock-empty-inline">Nenhum banner encontrado.</p>'}
                  </div>
                </section>
              </div>

              <!-- RIGHT COLUMN: Efeitos de Perfil + Molduras e Placas -->
              <div class="flock-hero-right-col">
                <section class="flock-glass-card" id="sec-efeitos">
                  <div class="card-head">
                    <h3>Efeitos de Perfil</h3>
                  </div>
                  <div class="flock-effects-mosaic">
                    ${effectItems.length ? effectItems.map((item) => renderEffectThumb(item)).join('') : '<p class="flock-empty-inline">Nenhum efeito encontrado.</p>'}
                  </div>
                </section>

                <section class="flock-glass-card" id="sec-molduras">
                  <div class="card-head">
                    <h3>Molduras e Placas</h3>
                    <button class="text-link-xs" data-pill-cat="molduras" type="button">Ver mais →</button>
                  </div>
                  <div class="flock-frames-plates-wrap" id="sec-placas">
                    <div class="flock-frames-row">
                      ${frameItems.map((item) => renderFramePlateItem(item)).join('')}
                    </div>
                    <div class="flock-plates-row">
                      ${plateItems.map((item) => renderFramePlateItem(item)).join('')}
                    </div>
                  </div>
                </section>
              </div>
            </div>

            <!-- ROW 3: NOVAS IDEIAS, MASCOTES & REAÇÕES, TEMAS & IDEIAS EXTRAS -->
            <div class="flock-grid-row-lower">
              <!-- Novas Ideias de Decoração (4x2 Collection Cards) -->
              <section class="flock-glass-card" id="sec-colecoes">
                <div class="card-head">
                  <h3>Novas Ideias de Decoração</h3>
                </div>
                <div class="flock-new-collections-grid">
                  ${NEW_COLLECTIONS_LIST.map((col) => renderCollectionCard(col, stateUi.activeCollection)).join('')}
                </div>
              </section>

              <!-- Mascotes Animados & Reações Personalizadas -->
              <div class="flock-mascot-reaction-col">
                <section class="flock-glass-card" id="sec-mascotes">
                  <div class="card-head">
                    <h3>Mascotes Animados</h3>
                  </div>
                  <div class="flock-mascots-grid">
                    ${mascotItems.map((item) => renderMascotItem(item)).join('')}
                  </div>
                </section>

                <section class="flock-glass-card" id="sec-reacoes">
                  <div class="card-head">
                    <h3>Reações Personalizadas</h3>
                  </div>
                  <div class="flock-reactions-grid">
                    ${reactionItems.map((item) => renderReactionItem(item)).join('')}
                  </div>
                </section>
              </div>

              <!-- Temas de Perfil -->
              <section class="flock-glass-card" id="sec-temas">
                <div class="card-head">
                  <h3>Temas de Perfil</h3>
                </div>
                <div class="flock-themes-grid">
                  ${themeItems.map((item) => renderThemeCard(item)).join('')}
                </div>
              </section>

              <!-- Ideias Extras -->
              <aside class="flock-glass-card flock-extras-sidebar">
                <div class="card-head">
                  <h3>Ideias Extras</h3>
                </div>
                <div class="flock-extras-list">
                  ${extrasList.map((ex) => `
                    <button class="flock-extra-item" data-extra-id="${esc(ex.id)}" type="button">
                      <span class="ex-ico">${ex.icon}</span>
                      <span>${esc(ex.label)}</span>
                    </button>
                  `).join('')}
                </div>
              </aside>
            </div>

            <!-- ROW 4: BOTTOM FULL FEATURES DOCK & BRAND MASCOT -->
            <div class="flock-bottom-stage-dock">
              <section class="flock-dock-strip">
                <div class="flock-dock-title">Funcionalidades Completas</div>
                <div class="flock-dock-scroll-row">
                  ${dockFeatures.map((f) => `
                    <button class="flock-dock-btn" data-dock-action="${esc(f.id)}" type="button">
                      <span class="dock-ico">${f.icon}</span>
                      <span class="dock-label">${esc(f.label)}</span>
                    </button>
                  `).join('')}
                </div>
              </section>

              <div class="flock-corner-mascot-lockup">
                <div class="flock-mascot-copy">
                  <div class="flock-heart-brand">FLOCK ♡</div>
                  <p>Mais que um app, um lugar seu.</p>
                </div>
                <div class="flock-corner-pet-art" aria-hidden="true">
                  <svg viewBox="0 0 90 60" width="84" height="56">
                    <ellipse cx="45" cy="40" rx="30" ry="16" fill="#8b5cf6" opacity="0.95"/>
                    <path d="M22 36 C18 26 28 18 36 26 C42 22 52 24 54 32 C58 36 50 44 42 42 Z" fill="#a78bfa"/>
                    <polygon points="26,22 20,10 32,16" fill="#c4b5fd"/>
                    <polygon points="44,22 52,10 40,16" fill="#c4b5fd"/>
                    <path d="M30 30 Q33 33 36 30" fill="none" stroke="#2e1065" stroke-width="1.8" stroke-linecap="round"/>
                    <circle cx="28" cy="34" r="2.5" fill="#f472b6" opacity="0.6"/>
                    <path d="M68 38 Q78 30 72 44 Q66 48 58 46" fill="#7c3aed"/>
                  </svg>
                </div>
              </div>
            </div>
          </main>

          ${renderItemModal()}
        </div>
      `;

      bindEvents();
    };

    const bindEvents = () => {
      container.querySelectorAll('[data-rail-tab]').forEach((btn) => {
        btn.onclick = () => {
          const tab = btn.dataset.railTab;
          stateUi.railTab = tab;
          if (tab === 'inicio' || tab === 'mensagens') api.navigate?.('chat');
          else if (tab === 'comunidades') api.navigate?.('central');
          else if (tab === 'perfil') api.navigate?.('profile');
          else if (tab === 'config') api.navigate?.('settings');
          else if (tab === 'amigos') {
            api.toast?.('Lista de Amigos FLOCK sincronizada com sua conta.');
            render();
          } else if (tab === 'voz') {
            api.toast?.('Canais de Voz e Vídeo FLOCK prontos para sessão.');
            render();
          } else render();
        };
      });

      container.querySelectorAll('[data-pill-cat]').forEach((pill) => {
        pill.onclick = () => {
          stateUi.shopCategory = pill.dataset.pillCat;
          stateUi.activeCollection = 'all';
          render();
          const el = container.querySelector(`#sec-${pill.dataset.pillCat}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        };
      });

      const clearColBtn = container.querySelector('#flockClearColBtn');
      if (clearColBtn) {
        clearColBtn.onclick = () => {
          stateUi.activeCollection = 'all';
          render();
        };
      }

      const searchInp = container.querySelector('#flockSearchInput');
      if (searchInp) {
        searchInp.oninput = () => {
          stateUi.searchQuery = searchInp.value;
          render();
          const restored = container.querySelector('#flockSearchInput');
          if (restored) {
            restored.focus();
            restored.setSelectionRange(restored.value.length, restored.value.length);
          }
        };
      }

      const coinBtn = container.querySelector('#flockCoinCounterBtn');
      if (coinBtn) {
        coinBtn.onclick = () => {
          const bal = Number((overview?.flockProfile?.user || ctx.user)?.veyra?.balance ?? stateUi.balanceCoins);
          api.toast?.(`Saldo FLOCK: ${bal.toLocaleString('pt-BR')} Moedas VEYRA disponíveis.`);
        };
      }

      container.querySelectorAll('[data-item-id]').forEach((el) => {
        el.onclick = () => {
          const itemId = el.dataset.itemId;
          const found = (overview?.catalog || []).find((i) => i.id === itemId);
          if (found) {
            stateUi.previewItem = found;
            render();
          }
        };
      });

      container.querySelectorAll('[data-pick-col]').forEach((el) => {
        el.onclick = () => {
          const colId = el.dataset.pickCol;
          stateUi.activeCollection = stateUi.activeCollection === colId ? 'all' : colId;
          render();
          api.toast?.(
            stateUi.activeCollection === 'all'
              ? 'Exibindo todas as coleções FLOCK.'
              : `Filtrando itens da Coleção ${colId.toUpperCase()}.`,
          );
        };
      });

      container.querySelectorAll('[data-extra-id]').forEach((btn) => {
        btn.onclick = () => {
          api.toast?.(`${btn.textContent.trim()} ativo na Loja FLOCK.`);
        };
      });

      const closeBtn = container.querySelector('#flockCloseDialogBtn');
      if (closeBtn) {
        closeBtn.onclick = () => {
          stateUi.previewItem = null;
          render();
        };
      }
      const backdrop = container.querySelector('#flockItemModalBackdrop');
      if (backdrop) {
        backdrop.onclick = (e) => {
          if (e.target === backdrop) {
            stateUi.previewItem = null;
            render();
          }
        };
      }

      const equipBtn = container.querySelector('#flockEquipBtn');
      if (equipBtn) {
        equipBtn.onclick = async () => {
          const itemId = equipBtn.dataset.itemId;
          const unequip = equipBtn.dataset.unequip === '1';
          try {
            const r = await fetch('/api/flock', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...api.getAuthHeaders() },
              body: JSON.stringify({ action: 'equip_cosmetic', itemId, unequip }),
            });
            const data = await r.json().catch(() => ({}));
            if (r.status === 401) {
              ctx.openAuth?.();
              api.toast?.('Entre na sua conta para equipar itens permanentemente.');
              return;
            }
            if (!r.ok) throw new Error(data.error || 'Falha ao equipar.');
            api.toast?.(unequip ? 'Cosmético desequipado!' : 'Cosmético equipado no seu perfil!');
            stateUi.previewItem = null;
            await loadData();
          } catch (err) {
            api.toast?.(err.message);
          }
        };
      }

      const buyBtn = container.querySelector('#flockBuyBtn');
      if (buyBtn) {
        buyBtn.onclick = async () => {
          const itemId = buyBtn.dataset.itemId;
          if (!(overview?.authenticated) && !(ctx.user)) {
            ctx.openAuth?.();
            api.toast?.('Entre ou crie uma conta para comprar e salvar itens.');
            return;
          }
          try {
            const r = await fetch('/api/flock', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...api.getAuthHeaders() },
              body: JSON.stringify({ action: 'buy_cosmetic', itemId }),
            });
            const data = await r.json().catch(() => ({}));
            if (r.status === 401) {
              ctx.openAuth?.();
              api.toast?.('Entre na sua conta para comprar itens da Loja FLOCK.');
              return;
            }
            if (!r.ok) throw new Error(data.error || 'Falha ao comprar.');
            api.toast?.('Item adquirido com sucesso e equipado!');
            stateUi.previewItem = null;
            await loadData();
          } catch (err) {
            api.toast?.(err.message);
          }
        };
      }

      const testBtn = container.querySelector('#flockTestPreviewBtn');
      if (testBtn) {
        testBtn.onclick = () => {
          const itemId = testBtn.dataset.itemId;
          const item = (overview?.catalog || []).find((i) => i.id === itemId);
          if (item?.slot) {
            stateUi.previewEquipped[item.slot] = item.id;
          }
          api.toast?.(`Prévia de "${item?.name || 'item'}" aplicada ao seu perfil!`);
          stateUi.previewItem = null;
          render();
        };
      }

      container.querySelectorAll('[data-dock-action]').forEach((btn) => {
        btn.onclick = () => {
          const act = btn.dataset.dockAction;
          if (act === 'conversas') api.navigate?.('chat');
          else if (act === 'perfis') api.navigate?.('profile');
          else if (act === 'config_avancadas') api.navigate?.('settings');
          else api.toast?.(`Recurso "${btn.querySelector('.dock-label')?.textContent || act}" disponível no FLOCK.`);
        };
      });
    };

    await loadData();
  }

  root.NexusFlockUi = {
    mount: mountFlockView,
    refreshActive: () => {
      if (typeof activeRefreshFn === 'function') activeRefreshFn();
    },
  };
  root.NexusVyntaraUi = {
    mount: mountFlockView,
    refreshActive: () => {
      if (typeof activeRefreshFn === 'function') activeRefreshFn();
    },
  };
}(typeof window !== 'undefined' ? window : globalThis));
