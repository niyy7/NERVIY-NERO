/* KlyraTalk v4 Data, Themes, i18n, 8-Chapter Creation Guide & Card Import Helpers */
(function initNexusKlyraData(global) {
  'use strict';

  const THEMES = [
    { id: 'violet-dusk', label: 'Violet Dusk', swatch: 'linear-gradient(135deg,#a855f7,#ec4899)', desc: 'Padrão vibrante em roxo escuro com gradientes magenta' },
    { id: 'nexus-cyan', label: 'Obsidian Cyan', swatch: '#22d3ee', desc: 'Preto profundo com destaques ciano' },
    { id: 'slate-dark', label: 'Slate Dark', swatch: '#94a3b8', desc: 'Cinza-ardósia sóbrio e confortável' },
    { id: 'light', label: 'Claro Suave', swatch: '#0284c7', desc: 'Alto contraste para leitura diurna' },
  ];

  const POPULAR_TAGS = [
    'Sci-Fi', 'Fantasia', 'Romance', 'Mistério', 'Drama', 'Aventura',
    'Slice of Life', 'Cyberpunk', 'Mentora', 'Rivais', 'Protetor', 'OC',
    'História', 'Ação', 'Comédia', 'Terror Leve', 'Espacial', 'Sombrio',
  ];

  const I18N = {
    'pt-BR': {
      discover: 'Descobrir',
      plans: 'Planos e uso',
      credits: 'Créditos e consumo',
      ranking: 'Ranking',
      chats: 'Conversas',
      createImage: 'Criar imagem',
      createVideo: 'Criar vídeo',
      create: 'Criar',
      notifications: 'Notificações',
      community: 'Comunidade',
      events: 'Eventos',
      stories: 'Histórias',
      lorebooks: 'Livro de Lore',
      photos: 'Fotos',
      characters: 'Personagens',
      profile: 'Perfil',
      guide: 'Guia de criação',
      searchPlaceholder: 'Buscar personagens, tags, histórias ou lore...',
      startChat: 'Iniciar conversa',
      like: 'Curtir',
      favorite: 'Favoritar',
      follow: 'Seguir',
      following: 'Seguindo',
      back: 'Voltar',
      save: 'Salvar',
      cancel: 'Cancelar',
      delete: 'Excluir',
      emptyNoResults: 'Nenhum resultado encontrado com estes filtros.',
      tasksTitle: 'Tarefas e Check-in Diário',
      checkInBtn: 'Fazer Check-in',
      checkedIn: 'Check-in concluído hoje',
      inviteTitle: 'Código de convite',
      copy: 'Copiar',
      copied: 'Copiado',
    },
    'en-US': {
      discover: 'Discover',
      plans: 'Plans & usage',
      credits: 'Credits & usage',
      ranking: 'Rankings',
      chats: 'Chats',
      createImage: 'Create image',
      createVideo: 'Create video',
      create: 'Create',
      notifications: 'Notifications',
      community: 'Community',
      events: 'Events',
      stories: 'Stories',
      lorebooks: 'Lorebook',
      photos: 'Photos',
      characters: 'Characters',
      profile: 'Profile',
      guide: 'Creation guide',
      searchPlaceholder: 'Search characters, tags, stories or lore...',
      startChat: 'Start chat',
      like: 'Like',
      favorite: 'Favorite',
      follow: 'Follow',
      following: 'Following',
      back: 'Back',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      emptyNoResults: 'No results match these filters.',
      tasksTitle: 'Tasks & Daily Check-in',
      checkInBtn: 'Check in',
      checkedIn: 'Checked in today',
      inviteTitle: 'Invite code',
      copy: 'Copy',
      copied: 'Copied',
    },
    'es-ES': {
      discover: 'Descubrir',
      plans: 'Planes y uso',
      credits: 'Créditos y consumo',
      ranking: 'Ranking',
      chats: 'Chats',
      createImage: 'Crear imagen',
      createVideo: 'Crear vídeo',
      create: 'Crear',
      notifications: 'Notificaciones',
      community: 'Comunidad',
      events: 'Eventos',
      stories: 'Historias',
      lorebooks: 'Libro de Lore',
      photos: 'Fotos',
      characters: 'Personajes',
      profile: 'Perfil',
      guide: 'Guía de creación',
      searchPlaceholder: 'Buscar personajes, etiquetas, historias o lore...',
      startChat: 'Iniciar chat',
      like: 'Me gusta',
      favorite: 'Favorito',
      follow: 'Seguir',
      following: 'Siguiendo',
      back: 'Volver',
      save: 'Guardar',
      cancel: 'Cancelar',
      delete: 'Eliminar',
      emptyNoResults: 'No se encontraron resultados con estos filtros.',
      tasksTitle: 'Tareas y Check-in Diario',
      checkInBtn: 'Hacer Check-in',
      checkedIn: 'Check-in completado hoy',
      inviteTitle: 'Código de invitación',
      copy: 'Copiar',
      copied: 'Copiado',
    },
  };

  const CREATION_GUIDE_CHAPTERS = [
    {
      num: '01',
      title: 'A fórmula de um ótimo personagem',
      summary: 'Todo personagem memorável nasce do equilíbrio entre identidade clara, conflito ativo e espaço para o usuário agir.',
      body: [
        'Evite listas genéricas de adjetivos ("gentil, legal, corajoso"). Em vez disso, descreva como o personagem reage sob pressão, o que ele evita falar e qual objetivo move a cena.',
        'Use quatro pilares objetivos: Papel no mundo, Temperamento em ação, Relação com {{user}} e Limite moral ou emocional.',
      ],
      exampleLabel: 'Exemplo prático — Noah',
      example: 'Noah (32 anos) é um navegador espacial aposentado que ainda repara rotas antigas na Estação Greyhaven. Parece calmo e sarcástico, mas evita falar sobre a janela de retorno que falhou há seis anos.',
    },
    {
      num: '02',
      title: 'Identidade, avatar e clima visual',
      summary: 'A primeira impressão acontece no card de descoberta e no cabeçalho do chat.',
      body: [
        'Escolha um avatar com boa leitura em miniatura (evite fundos poluídos e rostos cortados). Recomenda-se imagem vertical ou quadrada até 5 MB.',
        'Defina um fundo de chat coerente com o cenário para que os balões de diálogo mantenham alto contraste em telas pequenas.',
      ],
      exampleLabel: 'Dica para Noah',
      example: 'Retrato em meia-sombra com iluminação fria de hangar espacial; fundo de chat em azul-obsidiana com baixa opacidade para leitura confortável.',
    },
    {
      num: '03',
      title: 'Biografia curta vs. ficha interna',
      summary: 'A bio pública apresenta o gancho; a ficha interna (Personalidade) guia a IA turno após turno.',
      body: [
        'Na descrição curta (até 280 caracteres), entregue o gancho emocional e o cenário em 1–2 frases.',
        'Na bio completa (até 12.000 caracteres), conte a história pública sem estragar mistérios que devem ser revelados no roleplay.',
      ],
      exampleLabel: 'Gancho curto — Noah',
      example: 'Um navegador aposentado guarda o mapa da última rota segura de Greyhaven — e sabe que você chegou sem autorização.',
    },
    {
      num: '04',
      title: 'Personalidade e modo de fala',
      summary: 'Escreva instruções diretas e observáveis que a IA consiga executar consistentemente.',
      body: [
        'Descreva ritmo de fala (frases curtas, ironia seca, pausas), vocabulário habitual e sinais corporais.',
        'Ative o modo de 3ª pessoa se quiser narração literária com ações e ambiente detalhados ao redor das falas.',
      ],
      exampleLabel: 'Ficha de fala — Noah',
      example: 'Fala baixo e direto. Evita prometer o que não pode cumprir. Quando mente sobre o passado, gira a chave inglesa presa ao cinto.',
    },
    {
      num: '05',
      title: 'Cenário e tensão inicial',
      summary: 'Um bom cenário coloca duas pessoas no mesmo lugar com um motivo claro para conversar agora.',
      body: [
        'Especifique onde a cena acontece, qual é o problema imediato e que detalhe sensorial o usuário pode notar primeiro.',
        'Não trave o usuário em um único caminho: deixe ganchos abertos para curiosidade, conflito ou cooperação.',
      ],
      exampleLabel: 'Cenário — Estação Greyhaven',
      example: 'Doca 4 da Estação Greyhaven, chuva de condensação nas vigas metálicas. Os alarmes de desacoplamento acabaram de ser silenciados manualmente.',
    },
    {
      num: '06',
      title: 'Saudações múltiplas e variáveis {{user}} / {{char}}',
      summary: 'A primeira mensagem define o tom, o tamanho das respostas e a qualidade de toda a conversa.',
      body: [
        'Você pode cadastrar até 20 saudações (cada uma com até 30.000 caracteres) e reordenar qual aparece primeiro.',
        'Use {{user}} para referenciar o nome do usuário e {{char}} para o nome do personagem. Combine ação curta entre asteriscos (*...*) com diálogo vivo.',
      ],
      exampleLabel: 'Saudação #1 — Noah',
      example: '*{{char}} fecha o painel de energia antes que o alarme volte a apitar e encara {{user}} por cima do ombro.*\n\n"Você escolheu a pior doca da estação para aparecer sem passe, {{user}}. Tem trinta segundos para me dar um bom motivo."',
    },
    {
      num: '07',
      title: 'Exemplos de diálogo e consistência',
      summary: 'Mostrar 2 ou 3 trocas curtas ensina mais à IA do que cinco parágrafos de regras abstratas.',
      body: [
        'Inclua uma reação calma, uma reação sob pressão e uma reação quando o tema toca o passado do personagem.',
        'Revise para remover bordões repetidos — o modelo tende a imitar o padrão dos exemplos.',
      ],
      exampleLabel: 'Exemplo curto',
      example: '{{user}}: Por que ainda guarda essas cartas de rota?\n{{char}}: *Ele apoia o indicador sobre a linha riscada.* "Porque quando o computador falha, o papel não mente."',
    },
    {
      num: '08',
      title: 'Lorebooks, tags e revisão final',
      summary: 'Vincule até 3 Lorebooks para que lugares, facções e segredos entrem automaticamente só quando mencionados.',
      body: [
        'Escreva palavras-chave específicas (ex.: "Greyhaven", "janela de retorno") em vez de palavras genéricas.',
        'Antes de publicar, teste na pré-visualização, revise a classificação indicativa e confirme o aviso de originalidade.',
      ],
      exampleLabel: 'Checklist de publicação',
      example: 'Nome claro · Avatar legível · Saudação com gancho · Tags objetivas · Lorebook testado · Classificação correta.',
    },
  ];

  const COPYABLE_TEMPLATE = `[IDENTIDADE]
Nome: {{char}}
Idade / Papel: 
Gênero: 

[PERSONALIDADE EM AÇÃO]
- Como reage sob pressão:
- O que valoriza / protege:
- O que evita falar:
- Maneirismos e ritmo de fala:

[CENÁRIO]
Onde começa a cena e qual problema está ativo agora:

[RELAÇÃO COM {{user}}]
Como {{char}} conhece ou vê {{user}} no início:

[EXEMPLO DE DIÁLOGO]
{{user}}: 
{{char}}: *Ação curta e observável.* "Fala no tom exato do personagem."`;

  function readPngCharaChunk(arrayBuffer) {
    try {
      const bytes = new Uint8Array(arrayBuffer);
      const sig = [137, 80, 78, 71, 13, 10, 26, 10];
      for (let i = 0; i < 8; i += 1) {
        if (bytes[i] !== sig[i]) return null;
      }
      const view = new DataView(arrayBuffer);
      const dec = new TextDecoder('latin1');
      let offset = 8;
      while (offset + 12 <= bytes.length) {
        const len = view.getUint32(offset, false);
        const type = dec.decode(bytes.subarray(offset + 4, offset + 8));
        const dataStart = offset + 8;
        const dataEnd = dataStart + len;
        if (dataEnd > bytes.length) break;
        if (type === 'tEXt') {
          const chunk = bytes.subarray(dataStart, dataEnd);
          const nullIdx = chunk.indexOf(0);
          if (nullIdx > 0) {
            const key = dec.decode(chunk.subarray(0, nullIdx)).toLowerCase();
            if (key === 'chara' || key === 'ccv3') {
              const b64 = dec.decode(chunk.subarray(nullIdx + 1)).trim();
              const bin = atob(b64);
              const utfBytes = new Uint8Array(bin.length);
              for (let j = 0; j < bin.length; j += 1) utfBytes[j] = bin.charCodeAt(j);
              const jsonText = new TextDecoder('utf-8').decode(utfBytes);
              return JSON.parse(jsonText);
            }
          }
        }
        offset = dataEnd + 4;
      }
      return null;
    } catch {
      return null;
    }
  }

  function downloadJson(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function emptyStateSvg(kind = 'comments') {
    if (kind === 'search') {
      return `<svg viewBox="0 0 88 88" width="76" height="76" fill="none" aria-hidden="true">
        <circle cx="38" cy="38" r="22" stroke="currentColor" stroke-width="3" opacity="0.45"/>
        <path d="M54 54L72 72" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
        <circle cx="38" cy="38" r="8" stroke="var(--kl-accent,#22d3ee)" stroke-width="2.5" stroke-dasharray="4 4"/>
      </svg>`;
    }
    if (kind === 'lore') {
      return `<svg viewBox="0 0 88 88" width="76" height="76" fill="none" aria-hidden="true">
        <rect x="18" y="14" width="52" height="60" rx="8" stroke="currentColor" stroke-width="3" opacity="0.5"/>
        <path d="M30 14V74" stroke="var(--kl-accent,#22d3ee)" stroke-width="2.5"/>
        <path d="M39 32H60M39 44H56M39 56H52" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" opacity="0.55"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 88 88" width="76" height="76" fill="none" aria-hidden="true">
      <path d="M16 26C16 20.5 20.5 16 26 16H62C67.5 16 72 20.5 72 26V50C72 55.5 67.5 60 62 60H36L20 72V60C17.8 60 16 58.2 16 56V26Z" stroke="currentColor" stroke-width="3" opacity="0.48"/>
      <circle cx="34" cy="38" r="3" fill="var(--kl-accent,#22d3ee)"/>
      <circle cx="44" cy="38" r="3" fill="var(--kl-accent,#22d3ee)" opacity="0.7"/>
      <circle cx="54" cy="38" r="3" fill="var(--kl-accent,#22d3ee)" opacity="0.45"/>
    </svg>`;
  }

  function t(lang, key) {
    const dict = I18N[lang] || I18N['pt-BR'];
    return dict[key] || I18N['pt-BR'][key] || key;
  }

  global.NexusKlyraData = {
    THEMES,
    POPULAR_TAGS,
    I18N,
    CREATION_GUIDE_CHAPTERS,
    COPYABLE_TEMPLATE,
    readPngCharaChunk,
    downloadJson,
    emptyStateSvg,
    t,
  };
})(window);
