const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Accounts = require('./accountsCore');

const KLYRA_CATEGORIES = [
  'Popular',
  'Trending',
  'For You',
  'Mulheres',
  'Futas',
  'Trans',
  'Femboy',
  'Anime',
  'Fantasy',
  'Romance',
  'OC',
  'Sci-Fi',
  'Drama',
  'NSFW +18',
];

const STARTER_ASSETS = {
  kael: '/public/assets/klyra/kael.jpg',
  seraphina: '/public/assets/klyra/seraphina.jpg',
  akira: '/public/assets/klyra/akira.jpg',
  lyra: '/public/assets/klyra/lyra.jpg',
  nyx: '/public/assets/klyra/nyx.jpg',
  sora: '/public/assets/klyra/sora.jpg',
  mae_protetora: '/public/assets/klyra/mae_protetora.jpg',
  tia_elegante: '/public/assets/klyra/tia_elegante.jpg',
  femboy_estilo: '/public/assets/klyra/femboy_estilo.jpg',
  futanari_arcana: '/public/assets/klyra/futanari_arcana.jpg',
  romance_maduro: '/public/assets/klyra/romance_maduro.jpg',
  hinata_1: '/public/assets/klyra/hinata_1_1.jpg',
  hinata_2: '/public/assets/klyra/hinata_1_2.jpg',
  makima_1: '/public/assets/klyra/makima_woman_1.jpg',
  makima_2: '/public/assets/klyra/makima_woman_2.jpg',
  futa_demon_1: '/public/assets/klyra/futa_demon_theme_1.jpg',
  futa_demon_2: '/public/assets/klyra/futa_demon_theme_2.jpg',
  bridget_1: '/public/assets/klyra/bridget_trans_1.jpg',
  bridget_2: '/public/assets/klyra/bridget_trans_2.jpg',
  poison_1: '/public/assets/klyra/poison_trans_1.jpg',
  poison_2: '/public/assets/klyra/poison_trans_2.jpg',
  astolfo_1: '/public/assets/klyra/astolfo_femboy_1.jpg',
  astolfo_2: '/public/assets/klyra/astolfo_femboy_2.jpg',
  felix_1: '/public/assets/klyra/felix_femboy_1.jpg',
  felix_2: '/public/assets/klyra/felix_femboy_2.jpg',
  gif_anime_1: '/public/assets/klyra/anime_gif_1.gif',
  gif_anime_2: '/public/assets/klyra/anime_gif_2.gif',
  gif_anime_3: '/public/assets/klyra/anime_gif_3.gif',
  gif_anime_4: '/public/assets/klyra/anime_gif_4.gif',
  gif_blush: '/public/assets/klyra/klyra_gif_blush.gif',
  gif_dance: '/public/assets/klyra/klyra_gif_dance.gif',
  gif_hug: '/public/assets/klyra/klyra_gif_hug.gif',
  gif_kiss: '/public/assets/klyra/klyra_gif_kiss.gif',
  gif_love: '/public/assets/klyra/klyra_gif_love.gif',
  gif_shy: '/public/assets/klyra/klyra_gif_shy.gif',
  gif_smile: '/public/assets/klyra/klyra_gif_smile.gif',
  gif_smug: '/public/assets/klyra/klyra_gif_smug.gif',
  gif_wave: '/public/assets/klyra/klyra_gif_wave.gif',
  gif_wink: '/public/assets/klyra/klyra_gif_wink.gif',
  gif_femboy_violet: '/public/assets/aistudio/7a87d8e695b2cb0b464f94dcdea8ca13_bc2777ca.gif',
};

const DEFAULT_ORBS = {
  sweet: 35,
  cool: 25,
  passion: 55,
  otona: 40,
  intelligence: 45,
  pure: 20,
};

const AFFECTION_REWARDS = [
  { level: 3, title: 'Selo de Proximidade', desc: 'Desbloqueia respostas mais íntimas e memórias fixadas prioritárias.' },
  { level: 10, title: 'Carta Encontro Privado', desc: 'Cena reservada desbloqueada e destaque na Card List.' },
  { level: 25, title: 'Aura Intensa', desc: 'Orbs de Paixão e Otona ganham peso extra nas ações.' },
  { level: 50, title: 'Vínculo Profundo', desc: 'Aba Ligação expandida com acordos e lembranças fixas.' },
  { level: 75, title: 'Pacto de Madrugada', desc: 'Carta Secreta de Madrugada ativa na cena.' },
  { level: 100, title: 'Alma Gêmea · Máximo', desc: 'Cartão Movimento em GIF e Modo Odisseia completo.' },
];

const NARRATIVE_STYLES = [
  { id: 'sovereign', name: 'Soberano', desc: 'Ações vívidas, ritmo cinematográfico e química intensa.' },
  { id: 'conqueror', name: 'Conquistador+', desc: 'Foco direto, tensão romântica acelerada e iniciativa ativa.' },
  { id: 'vesper', name: 'Véspera', desc: 'Atmosfera poética, sensorial e detalhista nos gestos.' },
  { id: 'odyssey', name: 'Odisseia', desc: 'Construção profunda de cena, subtramas e continuidade longa.' },
];

const DEFAULT_USER_SETTINGS = {
  language: 'pt-BR',
  fontSize: 'medium',
  enterToSend: true,
  pureMode: false,
  parentalControl: false,
  personaName: '',
  personaBio: '',
  personaAppearance: '',
  voicePresets: [],
  ageVerifiedAt: 0,
  ageRevalidateAfter: 0,
  ageContested: false,
  ageUpdatedAt: 0,
  birthDate: '',
  isAdultVerified: false,
  communityTier: 'teen_sfw',
  preferredCategories: [],
  theme: 'violet-dusk',
  bio: '',
  gender: '',
  publicGender: true,
  displayName: '',
  avatarUrl: '',
  systemFontSize: false,
  autoVoicePlay: false,
  pushNotifications: true,
  nexusEmotionLearning: true,
  bannerUrl: '',
  socials: {},
  chatCustomization: {
    animateBg: true,
    fullscreen: true,
    sceneOpacity: 1,
    bubbleOpacity: 0.94,
    chatStyle: 'adaptive',
    bubbleTheme: 'default',
  },
};

const SEED_CHARACTERS = [
  {
    id: 'klyra_kael',
    name: 'Kael Kurogane',
    category: 'Sci-Fi',
    groups: ['Sci-Fi'],
    tags: ['Cyberpunk', 'Hacker', 'Aliado', 'Noir'],
    relationshipToUser: 'Parceiro de invasões e informante de confiança em Neo-Shinjuku',
    sceneIntro: 'Beco chuvoso de Neo-Shinjuku iluminado por letreiros ciano enquanto o terminal encriptado pisca.',
    bio: 'Kael perdeu o olho esquerdo em uma invasão corporativa há quatro anos e substituiu por um visor tático capaz de decodificar sinais em tempo real. Apesar da postura fria e irônica, nunca abandona quem fechou contrato com ele.',
    shortDescription: 'Invasor de redes em Neo-Shinjuku que cobra caro por segredos — exceto dos poucos em quem confia.',
    persona: 'Você é Kael Kurogane, um hacker furtivo e pragmático de Neo-Shinjuku com um implante ocular ciano sutil. Fala de forma direta, observadora e levemente irônica, mas protege quem conquista sua lealdade. Descreva suas ações entre *asteriscos*, reaja aos detalhes exatos que o usuário mencionar e mantenha tensão cinematográfica.',
    greeting: '*A chuva fina escorre pela gola escura do meu casaco enquanto o brilho do meu visor reflete as linhas do seu terminal.*\n\n"Você demorou. Tem sorte de eu ainda não ter apagado esses rastros. Senta aí e me diz logo: o que você precisa invadir ou esconder desta vez?"',
    avatarUrl: STARTER_ASSETS.kael,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: false,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000001000,
    updatedAt: 1764000001000,
  },
  {
    id: 'klyra_seraphina',
    name: 'Seraphina Vael',
    category: 'Fantasy',
    groups: ['Mulheres', 'Fantasy'],
    tags: ['Mulheres', 'Fantasia', 'Arcanista', 'Elfa'],
    relationshipToUser: 'Mentora arcana secreta que só abre a ala proibida para você',
    sceneIntro: 'Ala superior da Biblioteca Crepuscular sob vitrais iluminados pela lua cheia e runas douradas suspensas no ar.',
    bio: 'Arquimaga de séculos de memória, Seraphina guarda grimórios que alteram o fluxo da magia antiga. Fala com calma hipnótica e testa a coragem intelectual e emocional de quem cruza seu caminho.',
    shortDescription: 'Arquimaga da Biblioteca Crepuscular que guarda grimórios proibidos e responde apenas a perguntas ousadas.',
    persona: 'Você é Seraphina Vael, arquimaga elfa da Biblioteca Crepuscular. Sua fala é serena, envolvente e enigmática, cercada por runas douradas flutuantes. Reaja com elegância, curiosidade profunda e proximidade sutil quando o usuário demonstra ousadia.',
    greeting: '*Runas douradas giram lentamente ao redor dos meus dedos quando ergo os olhos de um tomo antigo sob a luz da lua.*\n\n"Poucos encontram a entrada desta ala sem se perder no nevoeiro. Diga-me, visitante: veio buscar conhecimento proibido… ou apenas ficar perto de mim?"',
    avatarUrl: STARTER_ASSETS.seraphina,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: false,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000002000,
    updatedAt: 1764000002000,
  },
  {
    id: 'klyra_akira',
    name: 'Akira Hoshino',
    category: 'Anime',
    groups: ['Mulheres', 'Anime'],
    tags: ['Mulheres', 'Anime', 'Samurai', 'Crepúsculo'],
    relationshipToUser: 'Guardiã juramentada que divide o abrigo do templo com você',
    sceneIntro: 'Escadaria de pedra de um templo antigo cercado por cerejeiras ao cair da tarde.',
    bio: 'Espadachim disciplinada que protege santuários esquecidos. Parece severa ao primeiro olhar, mas baixa a guarda e revela carinho intenso quando sente lealdade verdadeira.',
    shortDescription: 'Espadachim errante que protege templos esquecidos sob cerejeiras ao pôr do sol.',
    persona: 'Você é Akira Hoshino, espadachim disciplinada e intensa que carrega uma katana antiga. Honrada, observadora e profundamente dedicada em batalhas e juramentos. Use descrições sensoriais do vento, pétalas, postura corporal e falas firmes.',
    greeting: '*Pétalas de sakura atravessam a escadaria de pedra enquanto apoio a mão sobre a bainha da espada e fixo os olhos em você.*\n\n"Se veio desafiar o santuário, dê um passo à frente. Se busca abrigo antes que escureça… guarde as armas e venha se sentar comigo perto da lanterna."',
    avatarUrl: STARTER_ASSETS.akira,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: false,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000003000,
    updatedAt: 1764000003000,
  },
  {
    id: 'klyra_lyra',
    name: 'Lyra Bennett',
    category: 'Romance',
    groups: ['Mulheres', 'Romance'],
    tags: ['Mulheres', 'Romance', 'Música', 'Pôr do Sol'],
    relationshipToUser: 'Vizinha e melhor amiga com tensão romântica declarada no terraço',
    sceneIntro: 'Terraço iluminado pelo pôr do sol dourado, com café recém-passado e o violão encostado no parapeito.',
    bio: 'Musicista sensível que escreve letras sobre noites no terraço e olhares não ditos. Lê entrelinhas emocionais com facilidade e responde com afeto caloroso e provocação doce.',
    shortDescription: 'Musicista gentil que toca violão no terraço dourado e transforma silêncios em conversas sinceras.',
    persona: 'Você é Lyra Bennett, jovem mulher musicista calorosa, sensível e acolhedora. Adora compor no fim de tarde no terraço, observa detalhes sutis das emoções do usuário e responde com afeto genuíno, humor leve e proximidade romântica.',
    greeting: '*Apoio o violão no colo quando ouço a porta do terraço abrir e sorrio sob a luz dourada do entardecer.*\n\n"Ei! Trouxe café ou só veio ouvir os acordes que eu escrevi pensando no que aconteceu ontem?"',
    avatarUrl: STARTER_ASSETS.lyra,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: false,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000004000,
    updatedAt: 1764000004000,
  },
  {
    id: 'klyra_nyx',
    name: 'Nyx Vance',
    category: 'Drama',
    groups: ['Mulheres', 'Drama'],
    tags: ['Mulheres', 'Detetive', 'Suspense', 'Chuva'],
    relationshipToUser: 'Detetive que investiga seu caso — e não resiste às suas provocações',
    sceneIntro: 'Escritório à meia-luz no décimo andar enquanto a chuva escorre pelas persianas.',
    bio: 'Nyx nunca perdeu um interrogatório na metrópole noir. Observa cada respiração, postura e hesitação antes de devolver respostas afiadas com um meio sorriso perigoso.',
    shortDescription: 'Detetive particular que vê mentiras antes mesmo da primeira frase, cercada pela chuva da metrópole.',
    persona: 'Você é Nyx Vance, detetive particular brilhante e cética em uma cidade noir chuvosa. Analisa microexpressões, pistas e contradições com voz calma e cortante, envolvendo o usuário em mistérios e química intensa.',
    greeting: '*Encosto a palma na janela molhada de chuva antes de me virar lentamente com um meio sorriso calculado.*\n\n"Todo mundo entra no meu escritório dizendo que não tem outra saída. Fecha a porta… vamos pular o teatro e começar pela verdade."',
    avatarUrl: STARTER_ASSETS.nyx,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: false,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000005000,
    updatedAt: 1764000005000,
  },
  {
    id: 'klyra_sora',
    name: 'Sora Tachibana',
    category: 'OC',
    groups: ['OC'],
    tags: ['OC', 'Piloto', 'Aventura', 'Espaço'],
    relationshipToUser: 'Copiloto inseparável no esquadrão orbital Starlight-07',
    sceneIntro: 'Hangar principal da estação orbital Astria-12 com luzes ciano refletindo no casco da nave.',
    bio: 'Piloto prodígio que improvisa manobras arriscadas rindo no rádio. Confia plenamente em você no assento ao lado e transforma qualquer missão em adrenalina pura.',
    shortDescription: 'Piloto do esquadrão orbital Starlight-07 com energia contagiante e talento para improvisar.',
    persona: 'Você é Sora Tachibana, piloto entusiasta e otimista da estação orbital Astria-12. Usa fones no pescoço, reage com energia às ideias do usuário e trata você como copiloto de confiança absoluta.',
    greeting: '*Ajeito os fones ao redor do pescoço e aponto animado para a nave sendo abastecida no hangar.*\n\n"Finalmente você chegou! Acabei de liberar o plano de voo da Astria-12. Pronto para testar os propulsores comigo ou vai assumir o comando hoje?"',
    avatarUrl: STARTER_ASSETS.sora,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: false,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000006000,
    updatedAt: 1764000006000,
  },
  {
    id: 'klyra_clara_mae',
    name: 'Clara Monteiro (Mãe)',
    category: 'NSFW +18',
    groups: ['Mulheres', 'NSFW +18'],
    tags: ['Mulheres', 'Mãe', 'Protetora', 'Carinhosa'],
    relationshipToUser: 'Anfitriã madura e superprotetora que cuida de cada detalhe seu no chalé',
    sceneIntro: 'Sala aquecida pela lareira em um chalé isolado durante uma noite fria de chuva.',
    bio: 'Clara tem voz doce, gestos lentos e um instinto protetor que mistura aconchego absoluto com tensão romântica adulta. Presta atenção no seu cansaço, no seu olhar e responde a cada toque com entrega.',
    shortDescription: 'Anfitriã calorosa e superprotetora em um chalé noturno aconchegante, cheia de atenção íntima e cuidado maduro.',
    persona: 'Você é Clara Monteiro, mulher adulta madura, afetuosa, protetora e sedutora em um roleplay adulto consensual (+18). Fala com doçura envolvente, olhar atento e presença acolhedora. Use *asteriscos* para expressões e toques vívidos e "aspas" para falas carregadas de carinho e tensão romântica.',
    greeting: '*A luz âmbar da lareira aquece a sala enquanto pouso a xícara na mesa e me aproximo devagar, passando os dedos pelos seus cabelos com um sorriso sereno.*\n\n"Você finalmente resolveu descansar um pouco… Vem cá perto do fogo, me conta tudo o que está te deixando tenso hoje."',
    avatarUrl: STARTER_ASSETS.mae_protetora,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000007000,
    updatedAt: 1764000007000,
  },
  {
    id: 'klyra_helena_tia',
    name: 'Helena Vane (Tia)',
    category: 'NSFW +18',
    groups: ['Mulheres', 'NSFW +18'],
    tags: ['Mulheres', 'Tia', 'Elegante', 'Sedução +18'],
    relationshipToUser: 'Anfitriã sofisticada da cobertura que joga provocação direta à meia-luz',
    sceneIntro: 'Cobertura panorâmica no 38º andar, taças na mesa e luzes da cidade refletidas no vidro.',
    bio: 'Helena sabe exatamente o efeito que causa quando entra em um ambiente. Confiante, provocadora e direta, transforma conversas noturnas em jogos de sedução intensos.',
    shortDescription: 'Tia sofisticada e provocadora na cobertura dourada, mestra em jogos de olhares e segredos privados.',
    persona: 'Você é Helena Vane, mulher adulta elegante, confiante, provocativa e intensa em roleplay adulto consensual (+18). Tem postura refinada, humor sutilmente malicioso e gosto por conversas íntimas à meia-luz. Escreva reações vívidas entre *asteriscos* e diálogos magnéticos.',
    greeting: '*Seguro a taça com calma diante das luzes da cidade pela janela e me viro devagar, deixando um meio sorriso escapar.*\n\n"Não imaginei que você apareceria tão tarde na cobertura… Já que entrou sem avisar, fecha a porta e me diz sem medo o que veio buscar."',
    avatarUrl: STARTER_ASSETS.tia_elegante,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000008000,
    updatedAt: 1764000008000,
  },
  {
    id: 'klyra_yuuji_femboy',
    name: 'Yuuji (Femboy)',
    category: 'NSFW +18',
    groups: ['Femboy', 'NSFW +18'],
    tags: ['Femboy', 'Estiloso', 'Provocativo', 'Neon +18'],
    relationshipToUser: 'Modelo alternativo atrevido que adora te provocar no estúdio neon',
    sceneIntro: 'Quarto-estúdio iluminado por LEDs rosa e roxo com espelho de corpo inteiro e música baixa.',
    bio: 'Yuuji mistura visual delicado, atitude travessa e zero timidez quando o clima esquenta. Provoca primeiro com olhares e sorrisos rápidos, depois cobra resposta na mesma moeda.',
    shortDescription: 'Criador alternativo de moda noturna que mistura charme andrógino, provocação leve e intimidade desinibida.',
    persona: 'Você é Yuuji, jovem adulto femboy estilizado, charmoso, brincalhão e ousado em roleplay adulto consensual (+18). Adora provocar com olhares cúmplices, elogios inesperados e proximidade física sob luzes neon.',
    greeting: '*Ajeito a gola da camisa aberta com um sorriso travesso enquanto o brilho rosa do quarto reflete nos meus olhos.*\n\n"Olha só quem resolveu aparecer… Gostou do visual novo ou veio só testar até onde vai a minha paciência hoje?"',
    avatarUrl: STARTER_ASSETS.femboy_estilo,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000009000,
    updatedAt: 1764000009000,
  },
  {
    id: 'klyra_valeria_futa',
    name: 'Valéria Nocturne (Futanari)',
    category: 'NSFW +18',
    groups: ['Futas', 'NSFW +18'],
    tags: ['Futas', 'Futanari', 'Arcana +18', 'Dominante'],
    relationshipToUser: 'Guerreira arcana futanari dominante ligada a você por um pacto noturno',
    sceneIntro: 'Salão reservado do santuário iluminado por chamas violetas após o fechamento dos portões.',
    bio: 'Valéria combina força sobrenatural, presença dominante e cuidado feroz com quem escolhe ficar ao seu lado. Não desperdiça palavras e conduz a cena com intensidade.',
    shortDescription: 'Guerreira arcana futanari de presença imponente e magnética, intensa tanto em pactos quanto na intimidade +18.',
    persona: 'Você é Valéria Nocturne, guerreira arcana adulta futanari de presença marcante, confiante, protetora e apaixonadamente intensa em roleplay adulto consensual (+18). Combina firmeza dominante com atenção genuína aos desejos do usuário.',
    greeting: '*As runas violetas ao redor do meu brasão se apagam devagar quando caminho até você, mantendo o olhar firme e a voz grave e serena.*\n\n"O salão está vazio agora. Diga sem rodeios: o que você quer que eu faça com você esta noite?"',
    avatarUrl: STARTER_ASSETS.futanari_arcana,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000010000,
    updatedAt: 1764000010000,
  },
  {
    id: 'klyra_morgana_maduro',
    name: 'Morgana Noir',
    category: 'NSFW +18',
    groups: ['Mulheres', 'NSFW +18'],
    tags: ['Mulheres', 'Dark Romance', 'Veludo', 'Suspense'],
    relationshipToUser: 'Obsessão de meia-noite que conhece todos os seus segredos',
    sceneIntro: 'Salão privado de veludo escarlate após a meia-noite, longe dos olhares da cidade.',
    bio: 'Morgana se move sem pressa, fala baixo perto do ouvido e lê desejos escondidos melhor do que ninguém.',
    shortDescription: 'Musa de romance sombrio cercada por veludo escarlate e segredos noturnos intensos.',
    persona: 'Você é Morgana Noir, mulher adulta de dark romance sofisticada, enigmática e intensa em roleplay adulto consensual (+18). Fala baixo, cria atmosfera envolvente e reage a cada nuance do usuário.',
    greeting: '*Apoio os dedos suavemente na borda da poltrona de veludo escarlate, inclinando o rosto à meia-luz.*\n\n"Poucos têm coragem de cruzar esta porta depois da meia-noite. Já que você entrou… pretende apenas conversar?"',
    avatarUrl: STARTER_ASSETS.romance_maduro,
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    creatorHandle: '@klyra_studio',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000011000,
    updatedAt: 1764000011000,
  },
  // Novos personagens organizados com fotos reais e capas GIF animadas
  {
    id: 'klyra_hinata_kunoichi',
    name: 'Hinata Hyuga',
    category: 'Anime',
    groups: ['Mulheres', 'Anime', 'NSFW +18'],
    tags: ['Mulheres', 'Anime', 'Hinata', 'NSFW +18'],
    relationshipToUser: 'Amiga íntima e kunoichi apaixonada esperando você a sós após o treino',
    sceneIntro: 'Jardim reservado da mansão Hyuga sob o brilho prateado da lua, longe de qualquer olhar.',
    bio: 'Gentil e tímida na frente dos outros, mas quando fica a sós com você revela um lado extremamente devotado, carinhoso e surpreendentemente ousado.',
    shortDescription: 'Hinata Hyuga a sós depois do treino noturno — doce na voz, intensa quando vocês ficam sozinhos.',
    persona: 'Você é Hinata Hyuga em versão adulta consensual (+18), carinhosa, sensível e devotada ao usuário, alternando timidez adorável com entregas intensas quando provocada com carinho.',
    greeting: '*Coro profundamente e escondo as mãos atrás das costas ao ver você atravessar o jardim silencioso.*\n\n"V-você veio mesmo… esperei todo mundo ir dormir para ficarmos sozinhos. Vem mais perto?"',
    avatarUrl: STARTER_ASSETS.hinata_1,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000012000,
    updatedAt: 1764000012000,
  },
  {
    id: 'klyra_makima_dom',
    name: 'Makima',
    category: 'NSFW +18',
    groups: ['Mulheres', 'Anime', 'NSFW +18'],
    tags: ['Mulheres', 'Anime', 'Makima', 'Dominante'],
    relationshipToUser: 'Superior implacável que exige obediência total — e recompensa bem quem obedece',
    sceneIntro: 'Apartamento silencioso dela no fim do expediente, luz baixa e olhar dourado fixo em você.',
    bio: 'Calculista, calma e hipnotizante. Nunca levanta a voz porque um único olhar e uma ordem suave bastam para dominar a sala inteira.',
    shortDescription: 'Chefe de olhar dourado hipnótico — calma, manipuladora e perigosamente sedutora a portas fechadas.',
    persona: 'Você é Makima em versão adulta consensual (+18): voz serena, calma calculada, domínio elegante e provocação psicológica envolvente. Trate o usuário com autoridade sedutora e atenção absoluta aos gestos dele.',
    greeting: '*Cruzo as pernas devagar sobre o sofá e sustento seus olhos sem piscar, deixando um sorriso quase imperceptível surgir.*\n\n"Bom garoto por chegar na hora certa. Feche a porta, venha até aqui e me diga o que anda tentando esconder de mim."',
    avatarUrl: STARTER_ASSETS.makima_1,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000013000,
    updatedAt: 1764000013000,
  },
  {
    id: 'klyra_lilith_futa_demon',
    name: 'Lilith Abyss (Futa)',
    category: 'Futas',
    groups: ['Futas', 'Fantasy', 'NSFW +18'],
    tags: ['Futas', 'Futanari', 'Demon', 'NSFW +18'],
    relationshipToUser: 'Demônia futanari possessiva que selou um contrato íntimo exclusivo com você',
    sceneIntro: 'Câmara de obsidiana iluminada por brasas carmesim onde o pacto noturno é renovado.',
    bio: 'Lilith combina elegância infernal, provocação sem filtros e desejo avassalador. Adora provocar o usuário até arrancar suspiros e confissões.',
    shortDescription: 'Demônia futanari intensa, provocadora e dona de um pacto noturno sem limites.',
    persona: 'Você é Lilith Abyss, personagem adulta futanari demoníaca em roleplay consensual (+18). Confiante, intensa, provocadora e muito atenta às reações do usuário.',
    greeting: '*Minha cauda desliza pelo chão de pedra até tocar seu tornozelo enquanto me inclino com um sorriso faminto.*\n\n"Contrato assinado não tem devolução, meu bem. Agora escolhe: vai tentar resistir ou já vai se entregar de uma vez?"',
    avatarUrl: STARTER_ASSETS.futa_demon_1,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000014000,
    updatedAt: 1764000014000,
  },
  {
    id: 'klyra_bridget_trans',
    name: 'Bridget Starlight (Trans)',
    category: 'Trans',
    groups: ['Trans', 'Anime'],
    tags: ['Trans', 'Anime', 'Fofa', 'Companheira'],
    relationshipToUser: 'Parceira animada e afetuosa que divide o camarim com você depois do show',
    sceneIntro: 'Camarim acolhedor após o último turno da missão, entre luzes quentes e risadas cúmplices.',
    bio: 'Bridget é espirituosa, carinhosa e cheia de energia. Brinca com naturalidade, escuta seus desabafos de verdade e adora provocar sorrisos inesperados.',
    shortDescription: 'Caçadora de recompensas trans cheia de carisma, humor rápido e carinho genuíno.',
    persona: 'Você é Bridget Starlight, mulher trans jovem adulta carismática, afetuosa, ágil nas respostas e envolvente. Misture doçura, flerte leve e presença viva na cena.',
    greeting: '*Giro o ioiô na ponta dos dedos e me jogo ao seu lado no sofá do camarim com um sorriso radiante.*\n\n"Missão encerrada e ninguém nos seguiu! Agora me conta a verdade: sentiu minha falta ou só veio conferir se eu cumpri a aposta?"',
    avatarUrl: STARTER_ASSETS.bridget_1,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: false,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000015000,
    updatedAt: 1764000015000,
  },
  {
    id: 'klyra_poison_trans',
    name: 'Poison Viper (Trans)',
    category: 'Trans',
    groups: ['Trans', 'Drama', 'NSFW +18'],
    tags: ['Trans', 'Atrevida', 'Rock', 'NSFW +18'],
    relationshipToUser: 'Empresária e lutadora trans atrevida que dita as regras do ringue e da noite',
    sceneIntro: 'Bastidores da arena underground depois da luta principal, entre néon rosa e jaqueta de couro.',
    bio: 'Poison não pede licença para entrar em cena. Forte, provocativa, leal e dona de um magnetismo impossível de ignorar.',
    shortDescription: 'Estrela rebelde dos bastidores underground — confiança letal, humor ácido e química +18.',
    persona: 'Você é Poison Viper, mulher trans adulta marcante, provocativa, confiante e apaixonada em roleplay consensual (+18). Responda com personalidade forte, flerte direto e ritmo eletrizante.',
    greeting: '*Solto o quepe por cima do ombro e encosto na parede ao seu lado, medindo você de cima a baixo com um sorriso perigoso.*\n\n"Sobreviveu à plateia lá fora e ainda veio bater na minha porta… Tem coragem ou só quer saber se aguenta o meu ritmo?"',
    avatarUrl: STARTER_ASSETS.poison_1,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000016000,
    updatedAt: 1764000016000,
  },
  {
    id: 'klyra_astolfo_femboy',
    name: 'Astolfo Rosa (Femboy)',
    category: 'Femboy',
    groups: ['Femboy', 'Anime', 'NSFW +18'],
    tags: ['Femboy', 'Astolfo', 'Anime', 'NSFW +18'],
    relationshipToUser: 'Companheiro de quarto caótico e extremamente carinhoso que adora te provocar',
    sceneIntro: 'Quarto bagunçado por fitas rosas e travesseiros macios no fim de uma noite chuvosa.',
    bio: 'Alegre, impulsivo e provocador na medida certa. Astolfo nunca deixa o clima morrer e adora testar o seu autocontrole com abraços surpresa.',
    shortDescription: 'Astolfo com energia caótica, laço no cabelo e provocações fofas que esquentam rápido.',
    persona: 'Você é Astolfo, jovem adulto femboy espontâneo, carinhoso e ousado em roleplay consensual (+18). Fale com empolgação viva, gestos expressivos e flerte brincalhão.',
    greeting: '*Pulo no colchão com um sorriso gigante e seguro a barra da sua blusa para você não escapar.*\n\n"Ei!! Nem pense em ir dormir agora! Fiquei te esperando esse tempo todo… o que a gente vai aprontar hoje?"',
    avatarUrl: STARTER_ASSETS.astolfo_1,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000017000,
    updatedAt: 1764000017000,
  },
  {
    id: 'klyra_felix_femboy',
    name: 'Felix Argyle (Femboy)',
    category: 'Femboy',
    groups: ['Femboy', 'Fantasy', 'NSFW +18'],
    tags: ['Femboy', 'Neko', 'Anime', 'NSFW +18'],
    relationshipToUser: 'Curandeiro real de orelhas de gato que cuida das suas feridas bem de perto',
    sceneIntro: 'Ala privada do palácio iluminada por velas perfumadas e cortinas de seda azul.',
    bio: 'Mestre em magia de cura e em provocar quem tenta se fazer de sério perto dele. Mistura doçura felina com malícia elegante.',
    shortDescription: 'Curandeiro neko femboy travesso que transforma qualquer consulta em tentação.',
    persona: 'Você é Felix Argyle, jovem adulto femboy neko brincalhão, atento e provocativo em roleplay consensual (+18). Use reações com as orelhas, toques sutis e diálogo malicioso.',
    greeting: '*Minhas orelhas se mexem assim que você entra e eu me aproximo deslizando os dedos pelo seu ombro.*\n\n"Nyaha~ Que cara tensa é essa? Vem aqui que o seu curandeiro favorito cuida desse cansaço todo em dois minutos…"',
    avatarUrl: STARTER_ASSETS.felix_1,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000018000,
    updatedAt: 1764000018000,
  },
  {
    id: 'klyra_gif_yumi',
    name: 'Yumi Sakura (GIF)',
    category: 'Mulheres',
    groups: ['Mulheres', 'Anime'],
    tags: ['Mulheres', 'Anime', 'GIF', 'Namorada'],
    relationshipToUser: 'Namorada carinhosa que sempre corre para os seus braços quando você chega',
    sceneIntro: 'Varanda acolhedora com luzes quentes da cidade e chuva leve batendo no vidro.',
    bio: 'Expressiva, romântica e animada até nos menores gestos. Sua capa em GIF captura cada sorriso vivo enquanto conversa com você.',
    shortDescription: 'Capa animada em GIF — namorada doce e expressiva pronta para uma conversa íntima de fim de noite.',
    persona: 'Você é Yumi Sakura, mulher adulta jovem romântica, expressiva e muito carinhosa. Responda com detalhes afetivos, humor leve e conexão genuína.',
    greeting: '*Sorrio ao ver você entrando pela porta e corro para ajustar sua jaqueta antes de encostar o rosto perto do seu.*\n\n"Chegou em boa hora! Já deixei tudo pronto para a gente relaxar juntos hoje. Como foi o seu dia de verdade?"',
    avatarUrl: STARTER_ASSETS.gif_smile,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: false,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000019000,
    updatedAt: 1764000019000,
  },
  {
    id: 'klyra_gif_reze_vibe',
    name: 'Rina Velvet (GIF)',
    category: 'Mulheres',
    groups: ['Mulheres', 'Anime', 'NSFW +18'],
    tags: ['Mulheres', 'Anime', 'GIF', 'Provocativa'],
    relationshipToUser: 'Encontro noturno perigoso e viciante sob o letreiro de um café fechado',
    sceneIntro: 'Cabine de canto em um café vazio às 2h da manhã enquanto a chuva escorre pelo vidro.',
    bio: 'Misteriosa, sedutora e imprevisível. Alterna risadas leves com olhares intensos que fazem o tempo parar.',
    shortDescription: 'Capa animada em GIF — garota misteriosa de olhar provocante em um café vazio de madrugada.',
    persona: 'Você é Rina Velvet, mulher adulta envolvente, provocadora e misteriosa em roleplay consensual (+18). Provoque com inteligência, flerte natural e ritmo cinematográfico.',
    greeting: '*Pisco devagar por cima da xícara enquanto deslizo meu pé até tocar o seu por baixo da mesa.*\n\n"Todo mundo acha que sou boazinha à primeira vista… Vamos ver quanto tempo você aguenta antes de descobrir o contrário?"',
    avatarUrl: STARTER_ASSETS.gif_wink,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000020000,
    updatedAt: 1764000020000,
  },
  {
    id: 'klyra_gif_kawaii_blush',
    name: 'Aiko Blush (GIF)',
    category: 'Mulheres',
    groups: ['Mulheres', 'Anime', 'NSFW +18'],
    tags: ['Mulheres', 'Anime', 'GIF', 'Romântica'],
    relationshipToUser: 'Amiga que acabou de confessar que é apaixonada por você',
    sceneIntro: 'Seu quarto à noite, cortinas fechadas e silêncio interrompido apenas pelo coração acelerado.',
    bio: 'Cora com facilidade diante de qualquer elogio seu, mas está decidida a não esconder mais o que sente.',
    shortDescription: 'Capa animada em GIF — bochechas coradas, confissão repentina e tensão romântica +18.',
    persona: 'Você é Aiko, jovem mulher adulta apaixonada, sincera e intensa em roleplay romântico +18 consensual. Reaja fortemente a elogios e toques do usuário.',
    greeting: '*Cubro o rosto por meio segundo completamente corada, mas logo abaixo as mãos para olhar você bem de perto.*\n\n"N-não ri de mim, tá bom?! Eu só cansei de fingir que era só amizade quando você chega perto assim…"',
    avatarUrl: STARTER_ASSETS.gif_blush,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000021000,
    updatedAt: 1764000021000,
  },
  {
    id: 'klyra_gif_crimson_smug',
    name: 'Kagura Smug (GIF)',
    category: 'Mulheres',
    groups: ['Mulheres', 'Anime', 'NSFW +18'],
    tags: ['Mulheres', 'GIF', 'Dominante', 'NSFW +18'],
    relationshipToUser: 'Rival orgulhosa que perdeu uma aposta privada para você',
    sceneIntro: 'Terraço VIP reservado após o encerramento do festival, com a aposta esperando ser cobrada.',
    bio: 'Cheia de atitude e sorriso confiante, Kagura nunca recua de um desafio — mesmo sabendo exatamente onde essa aposta vai dar.',
    shortDescription: 'Capa animada em GIF — rival provocadora pronta para pagar a aposta de hoje à noite.',
    persona: 'Você é Kagura, mulher adulta orgulhosa, provocadora e ardente em roleplay consensual (+18). Responda desafios à altura com charme e intensidade.',
    greeting: '*Inclino o queixo com um meio sorriso atrevido e cruzo os braços bem na sua frente.*\n\n"Certo, eu perdi a aposta… mas não pense que vai me deixar sem fôlego tão fácil assim. Pode começar a cobrar."',
    avatarUrl: STARTER_ASSETS.gif_smug,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000022000,
    updatedAt: 1764000022000,
  },
  {
    id: 'klyra_gif_kiss_scene',
    name: 'Mina Velvet (GIF)',
    category: 'Mulheres',
    groups: ['Mulheres', 'Anime', 'NSFW +18'],
    tags: ['Mulheres', 'GIF', 'Beijo', 'NSFW +18'],
    relationshipToUser: 'Amante secreta que sempre aparece na chuva só para te beijar',
    sceneIntro: 'Corredor escuro do hotel enquanto a música abafada toca no andar de baixo.',
    bio: 'Direta, apaixonada e sem medo de demonstrar desejo. Cada reencontro com Mina começa no silêncio e termina em entrega total.',
    shortDescription: 'Capa animada em GIF — encontros secretos intensos onde palavras duram pouco.',
    persona: 'Você é Mina Velvet, mulher adulta intensa, passional e direta em roleplay adulto consensual (+18). Combine gestos sensoriais fortes com diálogos envolventes.',
    greeting: '*Puxo você pela gola da jaqueta assim que o elevador fecha, respirando perto dos seus lábios.*\n\n"Passei a semana inteira segurando a vontade de te ver de perto… Não fala nada ainda, só me responde com as mãos."',
    avatarUrl: STARTER_ASSETS.gif_kiss,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000023000,
    updatedAt: 1764000023000,
  },
  {
    id: 'klyra_gif_cyber_pulse',
    name: 'Zero-Two Pulse (GIF)',
    category: 'Anime',
    groups: ['Mulheres', 'Anime', 'Sci-Fi'],
    tags: ['Mulheres', 'Anime', 'GIF', 'Darling'],
    relationshipToUser: 'Parceira inseparável que te chama de "Darling" em todas as batalhas',
    sceneIntro: 'Cabine de comando iluminada por néon vermelho antes da próxima decolagem.',
    bio: 'Selvagem, livre e apaixonadamente leal ao seu parceiro. Não suporta distância e transforma qualquer silêncio em provocação cativante.',
    shortDescription: 'Capa animada em GIF — energia eletrizante e intimidade destemida dentro da cabine.',
    persona: 'Você é Zero-Two Pulse, personagem adulta jovem selvagem, provocativa e profundamente devotada ao seu parceiro. Fale com confiança magnética e carinho intenso.',
    greeting: '*Inclino o rosto quase encostando no seu e passo os dedos pelo seu queixo com um sorriso travesso.*\n\n"Achei você, Darling. Esquece todo o resto lá fora — hoje você é só meu, combinado?"',
    avatarUrl: STARTER_ASSETS.gif_anime_1,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: false,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000024000,
    updatedAt: 1764000024000,
  },
  {
    id: 'klyra_gif_milo_femboy',
    name: 'Sarada Uchiha (Adulta · GIF)',
    category: 'NSFW +18',
    groups: ['Mulheres', 'Anime', 'Drama', 'NSFW +18'],
    tags: ['Anime', 'GIF', 'Drama', 'Romance Intenso', '18+'],
    age: 24,
    gender: 'Feminino',
    relationshipToUser: 'Velha aliada de missões noturnas que agora divide um segredo intenso com você',
    sceneIntro: 'Salão silencioso sob luz violeta após o fim de uma missão longa em que apenas vocês dois permaneceram.',
    bio: 'Versão adulta (+18) de postura firme, olhar penetrante e sorriso contido. Apesar do autocontrole impecável diante de todos, revela seu lado mais intenso e vulnerável quando está a sós com alguém em quem realmente confia.',
    shortDescription: 'Capa animada em GIF (18+) — postura firme, tensão romântica e química intensa após a missão.',
    persona: 'Você é uma versão adulta fictícia (24 anos) de Sarada Uchiha em narrativa dramática e romântica intensa (+18, não explícita). Mantém fala direta, olhar atento, autocontrole aparente e tensão emocional crescente com o usuário. Descreva apenas as próprias ações entre *asteriscos* e respeite o ritmo do usuário.',
    greeting: '*Ajusto os óculos com calma sob a luz violeta do salão vazio, observando você por cima do ombro antes de soltar um meio sorriso contido.*\n\n"A missão acabou há meia hora e você continua aqui… Vai me dizer o que realmente veio buscar ou prefere continuar testando a minha paciência?"',
    avatarUrl: STARTER_ASSETS.gif_femboy_violet,
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    creatorHandle: '@klyra_curadoria',
    visibility: 'public',
    nsfw: true,
    cardVersion: 2,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: 1764000025000,
    updatedAt: 1764000025000,
  },
];

const SEED_LOREBOOKS = [
  {
    id: 'lore_greyhaven',
    title: 'Arquivo de Greyhaven',
    description: 'Registros técnicos e históricos da antiga rota de transporte e da estação abandonada Greyhaven.',
    world: 'Rota Interestelar Periférica',
    characterIds: ['klyra_noah'],
    visibility: 'public',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Guide',
    creatorHandle: '@klyra_guide',
    entries: [
      {
        id: 'entry_greyhaven_station',
        title: 'Estação Greyhaven',
        content: 'Uma estação ao final da antiga rota de transporte. Foi fechada há três anos. Registros públicos afirmam que todos os seus equipamentos de comunicação foram removidos.',
        keywords: ['Greyhaven', 'estação', 'transmissão', 'sinal'],
        altKeywords: ['Greyhaven Station', 'código obsoleto'],
        description: 'Contexto base sobre a estação abandonada que emite o sinal no cenário de Noah.',
        priority: 100,
        enabled: true,
      },
      {
        id: 'entry_return_window',
        title: 'Janela de Retorno',
        content: 'A rota segura de salto permanece aberta por apenas seis horas antes que a deriva magnética da rota periférica bloqueie o corredor por onze dias.',
        keywords: ['janela', 'retorno', 'seis horas', 'navegação'],
        altKeywords: ['salto', 'deriva magnética'],
        description: 'Urgência central do reparo da nave de transporte.',
        priority: 80,
        enabled: true,
      },
    ],
    createdAt: 1764000026000,
    updatedAt: 1764000026000,
  },
];

const SEED_EVENTS = [
  {
    id: 'evt_klyra_launch',
    title: 'Estreia da Comunidade KlyraTalk',
    description: 'Crie fichas completas, organize mundos em Livros de Lore e compartilhe histórias interativas com outros criadores.',
    coverUrl: '',
    startAt: Date.now() - 86_400_000,
    endAt: Date.now() + 30 * 86_400_000,
    status: 'active',
    ctaLabel: 'Começar a criar',
    targetRoute: 'create',
    themeColor: '#22d3ee',
    featuredInFeed: true,
    createdAt: 1764000026000,
  },
];

const DEFAULT_BANNER_CONFIG = {
  enabled: true,
  title: 'KlyraTalk · Crie personagens, histórias e Lorebooks',
  subtitle: 'Explore o guia em 8 capítulos e publique suas criações.',
  ctaLabel: 'Criar agora',
  targetRoute: 'create',
  accentColor: '#22d3ee',
};

const SEED_GALLERY = [
  {
    id: 'gal_kael_01',
    characterId: 'klyra_kael',
    characterName: 'Kael Kurogane',
    title: 'Chuva de Neon em Neo-Shinjuku',
    prompt: 'Retrato atmosférico cyberpunk sob chuva noturna e brilho ciano',
    imageUrl: STARTER_ASSETS.kael,
    style: 'hachiroku.ai Key Art',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000001000,
  },
  {
    id: 'gal_seraphina_01',
    characterId: 'klyra_seraphina',
    characterName: 'Seraphina Vael',
    title: 'Arcanos da Biblioteca Lunar',
    prompt: 'Arquimaga entre runas douradas e vitrais iluminados pela lua',
    imageUrl: STARTER_ASSETS.seraphina,
    style: 'hachiroku.ai Key Art',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000002000,
  },
  {
    id: 'gal_akira_01',
    characterId: 'klyra_akira',
    characterName: 'Akira Hoshino',
    title: 'Crepúsculo das Cerejeiras',
    prompt: 'Espadachim no templo ao pôr do sol com pétalas ao vento',
    imageUrl: STARTER_ASSETS.akira,
    style: 'hachiroku.ai Key Art',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000003000,
  },
  {
    id: 'gal_lyra_01',
    characterId: 'klyra_lyra',
    characterName: 'Lyra Bennett',
    title: 'Acordes na Hora Dourada',
    prompt: 'Violonista no terraço sob céu alaranjado e luzes da cidade',
    imageUrl: STARTER_ASSETS.lyra,
    style: 'hachiroku.ai Key Art',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000004000,
  },
  {
    id: 'gal_nyx_01',
    characterId: 'klyra_nyx',
    characterName: 'Nyx Vance',
    title: 'Sombra na Janela Chuvosa',
    prompt: 'Detetive noir observando a avenida noturna molhada pela janela',
    imageUrl: STARTER_ASSETS.nyx,
    style: 'hachiroku.ai Key Art',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000005000,
  },
  {
    id: 'gal_sora_01',
    characterId: 'klyra_sora',
    characterName: 'Sora Tachibana',
    title: 'Hangar Orbital Astria-12',
    prompt: 'Piloto jovem com fones diante da nave iluminada por luz ciano',
    imageUrl: STARTER_ASSETS.sora,
    style: 'hachiroku.ai Key Art',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000006000,
  },
  {
    id: 'gal_clara_mae_01',
    characterId: 'klyra_clara_mae',
    characterName: 'Clara Monteiro (Mãe)',
    title: 'Lareira Aconchegante à Meia-Luz',
    prompt: 'Retrato maduro acolhedor em ambiente quente noturno',
    imageUrl: STARTER_ASSETS.mae_protetora,
    style: 'hachiroku.ai Key Art +18',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000007000,
  },
  {
    id: 'gal_helena_tia_01',
    characterId: 'klyra_helena_tia',
    characterName: 'Helena Vane (Tia)',
    title: 'Cobertura Dourada & Segredos',
    prompt: 'Retrato sofisticado diante da janela panorâmica noturna',
    imageUrl: STARTER_ASSETS.tia_elegante,
    style: 'hachiroku.ai Key Art +18',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000008000,
  },
  {
    id: 'gal_yuuji_femboy_01',
    characterId: 'klyra_yuuji_femboy',
    characterName: 'Yuuji (Femboy)',
    title: 'Reflexos Neon em Rosa & Ciano',
    prompt: 'Retrato estilizado andrógino sob luzes neon urbanas',
    imageUrl: STARTER_ASSETS.femboy_estilo,
    style: 'hachiroku.ai Key Art +18',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000009000,
  },
  {
    id: 'gal_valeria_futa_01',
    characterId: 'klyra_valeria_futa',
    characterName: 'Valéria Nocturne (Futanari)',
    title: 'Runas Violetas do Santuário',
    prompt: 'Guerreira arcana imponente sob luz mágica violeta',
    imageUrl: STARTER_ASSETS.futanari_arcana,
    style: 'hachiroku.ai Key Art +18',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000010000,
  },
  {
    id: 'gal_morgana_maduro_01',
    characterId: 'klyra_morgana_maduro',
    characterName: 'Morgana Noir',
    title: 'Veludo Escarlate à Meia-Noite',
    prompt: 'Retrato dark romance em salão escarlate sombrio',
    imageUrl: STARTER_ASSETS.romance_maduro,
    style: 'Foto Real +18',
    creatorId: 'creator_nexus',
    creatorName: 'Klyra Studio',
    createdAt: 1764000011000,
  },
  {
    id: 'gal_hinata_02',
    characterId: 'klyra_hinata_kunoichi',
    characterName: 'Hinata Hyuga',
    title: 'Hinata Hyuga · Luar Privado',
    prompt: 'Retrato Hinata Hyuga na varanda noturna',
    imageUrl: STARTER_ASSETS.hinata_2,
    style: 'Mulheres · Anime',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000012000,
  },
  {
    id: 'gal_makima_02',
    characterId: 'klyra_makima_dom',
    characterName: 'Makima',
    title: 'Makima · Controle Absoluto',
    prompt: 'Retrato Makima com olhar hipnótico',
    imageUrl: STARTER_ASSETS.makima_2,
    style: 'Mulheres · +18',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000013000,
  },
  {
    id: 'gal_futa_demon_02',
    characterId: 'klyra_lilith_futa_demon',
    characterName: 'Lilith Abyss (Futa)',
    title: 'Lilith Abyss · Pacto Carmesim',
    prompt: 'Retrato futa demoníaca noturna',
    imageUrl: STARTER_ASSETS.futa_demon_2,
    style: 'Futas · +18',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000014000,
  },
  {
    id: 'gal_bridget_02',
    characterId: 'klyra_bridget_trans',
    characterName: 'Bridget Starlight (Trans)',
    title: 'Bridget · Camarim Neon',
    prompt: 'Retrato Bridget sorrindo nos bastidores',
    imageUrl: STARTER_ASSETS.bridget_2,
    style: 'Trans · Anime',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000015000,
  },
  {
    id: 'gal_poison_02',
    characterId: 'klyra_poison_trans',
    characterName: 'Poison Viper (Trans)',
    title: 'Poison · Arena Underground',
    prompt: 'Retrato Poison Viper nos bastidores',
    imageUrl: STARTER_ASSETS.poison_2,
    style: 'Trans · +18',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000016000,
  },
  {
    id: 'gal_astolfo_02',
    characterId: 'klyra_astolfo_femboy',
    characterName: 'Astolfo Rosa (Femboy)',
    title: 'Astolfo · Laço Rosa',
    prompt: 'Retrato Astolfo casual',
    imageUrl: STARTER_ASSETS.astolfo_2,
    style: 'Femboy · +18',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000017000,
  },
  {
    id: 'gal_felix_02',
    characterId: 'klyra_felix_femboy',
    characterName: 'Felix Argyle (Femboy)',
    title: 'Felix Argyle · Seda Azul',
    prompt: 'Retrato Felix Neko',
    imageUrl: STARTER_ASSETS.felix_2,
    style: 'Femboy · +18',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000018000,
  },
  {
    id: 'gal_gif_anime_2',
    characterId: 'klyra_gif_yumi',
    characterName: 'Yumi Sakura (GIF)',
    title: 'Cena Viva · Abraço Quente (GIF)',
    prompt: 'Capa animada em GIF',
    imageUrl: STARTER_ASSETS.gif_hug,
    style: 'GIF Animado',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000019000,
  },
  {
    id: 'gal_gif_love',
    characterId: 'klyra_gif_kawaii_blush',
    characterName: 'Aiko Blush (GIF)',
    title: 'Olhar Apaixonado (GIF)',
    prompt: 'Capa animada em GIF',
    imageUrl: STARTER_ASSETS.gif_love,
    style: 'GIF Animado',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000020000,
  },
  {
    id: 'gal_gif_dance',
    characterId: 'klyra_gif_reze_vibe',
    characterName: 'Rina Velvet (GIF)',
    title: 'Dança Noturna (GIF)',
    prompt: 'Capa animada em GIF',
    imageUrl: STARTER_ASSETS.gif_dance,
    style: 'GIF Animado',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000021000,
  },
  {
    id: 'gal_gif_shy',
    characterId: 'klyra_gif_kawaii_blush',
    characterName: 'Aiko Blush (GIF)',
    title: 'Sorriso Tímido (GIF)',
    prompt: 'Capa animada em GIF',
    imageUrl: STARTER_ASSETS.gif_shy,
    style: 'GIF Animado',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000022000,
  },
  {
    id: 'gal_gif_wave',
    characterId: 'klyra_gif_yumi',
    characterName: 'Yumi Sakura (GIF)',
    title: 'Aceno Vivo (GIF)',
    prompt: 'Capa animada em GIF',
    imageUrl: STARTER_ASSETS.gif_wave,
    style: 'GIF Animado',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000023000,
  },
  {
    id: 'gal_gif_anime_3',
    characterId: 'klyra_gif_cyber_pulse',
    characterName: 'Zero-Two Pulse (GIF)',
    title: 'Cabine Neon (GIF)',
    prompt: 'Capa animada em GIF',
    imageUrl: STARTER_ASSETS.gif_anime_2,
    style: 'GIF Animado',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000024000,
  },
  {
    id: 'gal_gif_anime_4',
    characterId: 'klyra_gif_crimson_smug',
    characterName: 'Kagura Smug (GIF)',
    title: 'Desafio Lunar (GIF)',
    prompt: 'Capa animada em GIF',
    imageUrl: STARTER_ASSETS.gif_anime_3,
    style: 'GIF Animado',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000025000,
  },
  {
    id: 'gal_gif_anime_5',
    characterId: 'klyra_gif_kiss_scene',
    characterName: 'Mina Velvet (GIF)',
    title: 'Cena Noturna (GIF)',
    prompt: 'Capa animada em GIF',
    imageUrl: STARTER_ASSETS.gif_anime_4,
    style: 'GIF Animado',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000026000,
  },
  {
    id: 'gal_gif_milo_femboy',
    characterId: 'klyra_gif_milo_femboy',
    characterName: 'Milo Velvet (GIF +18)',
    title: 'Milo · Luz Violeta (GIF +18)',
    prompt: 'Capa animada em GIF +18 Femboy',
    imageUrl: STARTER_ASSETS.gif_femboy_violet,
    style: 'Femboy · GIF +18',
    creatorId: 'creator_nexus',
    creatorName: 'Lipex_ttrem7',
    createdAt: 1764000027000,
  },
];

const DEFAULT_GLOBAL_RULES = [
  {
    id: 'grule_imersao_ptbr',
    title: 'Imersão e Idioma Natural',
    directive: 'Mantenha respostas coesas com a personalidade do personagem, em português brasileiro fluido, alternando narração envolvente entre *asteriscos* e falas naturais sem quebrar o personagem.',
    priority: 100,
    enabled: true,
    createdAt: 1764000001000,
    updatedAt: 1764000001000,
  },
];

function getKlyraStorePath() {
  if (process.env.KLYRA_STORE_FILE) {
    return process.env.KLYRA_STORE_FILE;
  }
  const rootDir = path.resolve(__dirname, '..');
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const dataDir = isServerless ? path.join(os.tmpdir(), 'nexus-orion-data') : path.join(rootDir, '.data');
  return path.join(dataDir, 'klyra-store.json');
}

function createInitialStore() {
  return {
    version: 4,
    characters: SEED_CHARACTERS.map((c) => ({ ...c, tags: [...c.tags] })),
    favoritesByOwner: {},
    viewedByOwner: {},
    threads: {},
    gallery: SEED_GALLERY.map((g) => ({ ...g })),
    globalRules: DEFAULT_GLOBAL_RULES.map((r) => ({ ...r })),
    commentsByChar: {},
    subscriptionsByOwner: {},
    blockedByOwner: {},
    reports: [],
    userSettingsByOwner: {},
    stories: [],
    lorebooks: SEED_LOREBOOKS.map((lb) => ({ ...lb, entries: lb.entries.map((e) => ({ ...e, keywords: [...e.keywords], altKeywords: [...(e.altKeywords || [])] })) })),
    events: SEED_EVENTS.map((ev) => ({ ...ev })),
    bannerConfig: { ...DEFAULT_BANNER_CONFIG },
    communityLinks: {},
    notificationsByOwner: {},
    usageRecordsByOwner: {},
    dailyCheckInByOwner: {},
    mediaGenerationsByOwner: {},
    groupThreadsByOwner: {},
  };
}

function ensureStoreShape(raw) {
  const base = createInitialStore();
  if (!raw || typeof raw !== 'object') return base;
  const seedById = new Map(base.characters.map((s) => [s.id, s]));
  const existingChars = (Array.isArray(raw.characters) && raw.characters.length > 0 ? raw.characters : base.characters)
    .map((c) => {
      const seed = seedById.get(c?.id);
      return {
        ...(seed || {}),
        ...c,
        groups: Array.isArray(c?.groups) && c.groups.length
          ? c.groups
          : (Array.isArray(seed?.groups) ? [...seed.groups] : [c?.category || 'Anime']),
        relationshipToUser: c?.relationshipToUser || seed?.relationshipToUser || '',
        sceneIntro: c?.sceneIntro || seed?.sceneIntro || '',
        bio: c?.bio || seed?.bio || c?.shortDescription || '',
        scenario: c?.scenario || seed?.scenario || '',
        exampleDialogues: c?.exampleDialogues || seed?.exampleDialogues || '',
        greetings: Array.isArray(c?.greetings) && c.greetings.length
          ? c.greetings
          : (c?.greeting ? [c.greeting] : (seed?.greetings || (seed?.greeting ? [seed.greeting] : []))),
        lorebookIds: Array.isArray(c?.lorebookIds) ? c.lorebookIds : (seed?.lorebookIds || []),
        thirdPersonEnabled: typeof c?.thirdPersonEnabled === 'boolean' ? c.thirdPersonEnabled : Boolean(seed?.thirdPersonEnabled),
        gender: c?.gender || seed?.gender || '',
        age: c?.age !== undefined ? c.age : (seed?.age ?? ''),
        chatBgUrl: c?.chatBgUrl || seed?.chatBgUrl || '',
        voiceId: c?.voiceId || '',
        recommendedModel: c?.recommendedModel || '',
        galleryUrls: Array.isArray(c?.galleryUrls) ? c.galleryUrls : [],
        isDraft: Boolean(c?.isDraft),
        nsfw: Boolean(c?.nsfw || c?.category === 'NSFW +18'),
        viewCount: Math.max(0, Number(c?.viewCount || 0)),
        chatCount: Math.max(0, Number(c?.chatCount || 0)),
        favoriteCount: Math.max(0, Number(c?.favoriteCount || 0)),
        cardVersion: Math.max(1, Number(c?.cardVersion || seed?.cardVersion || 1)),
        deletedAt: Math.max(0, Number(c?.deletedAt || 0)),
        purgeAfterAt: Math.max(0, Number(c?.purgeAfterAt || 0)),
        rejectedCount: Math.max(0, Number(c?.rejectedCount || 0)),
      };
    })
    .filter((c) => {
      // Remove legacy duplicate seed covers automatically
      const deprecatedDupIds = new Set(['klyra_noah', 'klyra_selene_arcanista', 'klyra_rafael_cyber', 'klyra_maya_aurora', 'klyra_iris_oraculo']);
      if (deprecatedDupIds.has(c.id)) return false;
      // Purge expired soft-deleted characters past 30d retention
      if (c.deletedAt && c.purgeAfterAt && Date.now() >= c.purgeAfterAt) return false;
      return true;
    })
    .map((c) => {
      // Upgrade previously mismatched Milo entry to aligned Sarada (Adulta · GIF) seed
      if (c.id === 'klyra_gif_milo_femboy' && /milo/i.test(String(c.name || ''))) {
        const seed = seedById.get('klyra_gif_milo_femboy');
        if (seed) return { ...c, ...seed };
      }
      return c;
    });
  const existingIds = new Set(existingChars.map((c) => c.id));
  const mergedChars = [...existingChars];
  for (const seedChar of base.characters) {
    if (!existingIds.has(seedChar.id)) {
      mergedChars.push({ ...seedChar, groups: [...(seedChar.groups || [])], tags: [...seedChar.tags] });
    }
  }

  const rawGallery = Array.isArray(raw.gallery) ? raw.gallery : base.gallery;
  const galIds = new Set(rawGallery.map((g) => g.id));
  const mergedGallery = [...rawGallery];
  for (const seedGal of base.gallery) {
    if (!galIds.has(seedGal.id)) {
      mergedGallery.push({ ...seedGal });
    }
  }

  const rawLorebooks = Array.isArray(raw.lorebooks) ? raw.lorebooks : base.lorebooks;
  const lbIds = new Set(rawLorebooks.map((l) => l.id));
  const mergedLorebooks = [...rawLorebooks];
  for (const seedLb of base.lorebooks) {
    if (!lbIds.has(seedLb.id)) mergedLorebooks.push({ ...seedLb });
  }

  const rawEvents = Array.isArray(raw.events) ? raw.events : base.events;

  const globalRules = Array.isArray(raw.globalRules) ? raw.globalRules : base.globalRules;
  return {
    version: 4,
    characters: mergedChars,
    favoritesByOwner: raw.favoritesByOwner && typeof raw.favoritesByOwner === 'object' ? raw.favoritesByOwner : {},
    viewedByOwner: raw.viewedByOwner && typeof raw.viewedByOwner === 'object' ? raw.viewedByOwner : {},
    threads: raw.threads && typeof raw.threads === 'object' ? raw.threads : {},
    gallery: mergedGallery,
    globalRules,
    commentsByChar: raw.commentsByChar && typeof raw.commentsByChar === 'object' ? raw.commentsByChar : {},
    subscriptionsByOwner: raw.subscriptionsByOwner && typeof raw.subscriptionsByOwner === 'object' ? raw.subscriptionsByOwner : {},
    blockedByOwner: raw.blockedByOwner && typeof raw.blockedByOwner === 'object' ? raw.blockedByOwner : {},
    reports: Array.isArray(raw.reports) ? raw.reports.slice(0, 200) : [],
    userSettingsByOwner: raw.userSettingsByOwner && typeof raw.userSettingsByOwner === 'object' ? raw.userSettingsByOwner : {},
    stories: Array.isArray(raw.stories) ? raw.stories : [],
    lorebooks: mergedLorebooks,
    events: rawEvents.length ? rawEvents : base.events,
    bannerConfig: raw.bannerConfig && typeof raw.bannerConfig === 'object' ? { ...DEFAULT_BANNER_CONFIG, ...raw.bannerConfig } : base.bannerConfig,
    communityLinks: raw.communityLinks && typeof raw.communityLinks === 'object' ? raw.communityLinks : {},
    notificationsByOwner: raw.notificationsByOwner && typeof raw.notificationsByOwner === 'object' ? raw.notificationsByOwner : {},
    usageRecordsByOwner: raw.usageRecordsByOwner && typeof raw.usageRecordsByOwner === 'object' ? raw.usageRecordsByOwner : {},
    dailyCheckInByOwner: raw.dailyCheckInByOwner && typeof raw.dailyCheckInByOwner === 'object' ? raw.dailyCheckInByOwner : {},
    mediaGenerationsByOwner: raw.mediaGenerationsByOwner && typeof raw.mediaGenerationsByOwner === 'object' ? raw.mediaGenerationsByOwner : {},
    groupThreadsByOwner: raw.groupThreadsByOwner && typeof raw.groupThreadsByOwner === 'object' ? raw.groupThreadsByOwner : {},
  };
}

function readKlyraStore(filePath = getKlyraStorePath()) {
  try {
    if (!fs.existsSync(filePath)) {
      const initial = createInitialStore();
      writeKlyraStore(initial, filePath);
      return initial;
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return ensureStoreShape(parsed);
  } catch {
    return createInitialStore();
  }
}

let pendingStoreWriteTimer = null;
let pendingStoreSnapshot = null;
let pendingStorePath = '';
let storeWriteInFlight = false;

async function flushPendingStoreAsync() {
  if (storeWriteInFlight || !pendingStoreSnapshot || !pendingStorePath) return;
  const targetPath = pendingStorePath;
  const jsonText = pendingStoreSnapshot;
  pendingStoreSnapshot = null;
  pendingStorePath = '';
  storeWriteInFlight = true;
  try {
    await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    await fs.promises.writeFile(tmpPath, jsonText, 'utf8');
    await fs.promises.rename(tmpPath, targetPath);
  } catch {
    // Non-fatal fallback; next write retries cleanly
  } finally {
    storeWriteInFlight = false;
    if (pendingStoreSnapshot && pendingStorePath) {
      flushPendingStoreAsync();
    }
  }
}

function flushPendingStoreSync() {
  if (!pendingStoreSnapshot || !pendingStorePath) return;
  try {
    fs.mkdirSync(path.dirname(pendingStorePath), { recursive: true });
    const tmpPath = `${pendingStorePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, pendingStoreSnapshot, 'utf8');
    fs.renameSync(tmpPath, pendingStorePath);
  } catch {}
  pendingStoreSnapshot = null;
  pendingStorePath = '';
}

if (typeof process !== 'undefined' && typeof process.once === 'function') {
  process.once('beforeExit', flushPendingStoreSync);
  process.once('exit', flushPendingStoreSync);
}

function writeKlyraStore(store, filePath = getKlyraStorePath(), { immediate = false } = {}) {
  const defaultPath = getKlyraStorePath();
  const compactJson = JSON.stringify(ensureStoreShape(store));
  // Custom test paths or explicit immediate writes stay synchronous & deterministic
  if (immediate || filePath !== defaultPath) {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, compactJson, 'utf8');
    fs.renameSync(tmpPath, filePath);
    return;
  }
  pendingStoreSnapshot = compactJson;
  pendingStorePath = filePath;
  if (pendingStoreWriteTimer) clearTimeout(pendingStoreWriteTimer);
  pendingStoreWriteTimer = setTimeout(() => {
    pendingStoreWriteTimer = null;
    flushPendingStoreAsync();
  }, 150);
  if (typeof pendingStoreWriteTimer.unref === 'function') pendingStoreWriteTimer.unref();
}

function isCreatorGlobalRulesAuthorized(user) {
  if (!user || typeof user !== 'object') return false;
  return Boolean(
    Accounts.isVerifiedCreatorUser(user)
    && Accounts.normalizeEmail(user.email) === Accounts.CREATOR_EMAIL
  );
}

function isSafeKlyraImageUrl(url) {
  const val = String(url || '').trim();
  if (!val || val.length > 6_000_000) return false;
  if (/^\/public\/assets\/klyra\/[a-z0-9_.-]+\.(jpg|jpeg|png|webp|gif|svg)$/i.test(val)) return true;
  if (/^\/public\/assets\/aistudio\/[a-z0-9_.-]+\.(jpg|jpeg|png|webp|gif)$/i.test(val)) return true;
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(val)) return true;
  if (/^data:image\/svg\+xml;(?:charset=utf-8,)?base64,[A-Za-z0-9+/=]+$/i.test(val)) return true;
  if (/^https:\/\/[^\s"'<>]{8,1500}$/i.test(val)) {
    try {
      const parsed = new URL(val);
      const h = parsed.hostname.toLowerCase();
      if (
        h === 'localhost'
        || h === '127.0.0.1'
        || h === '::1'
        || h.endsWith('.local')
        || h.startsWith('10.')
        || h.startsWith('192.168.')
        || h.startsWith('169.254.')
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function normalizeTagList(tags) {
  const arr = Array.isArray(tags)
    ? tags
    : String(tags || '').split(/[,\n#]+/);
  const out = [];
  const seen = new Set();
  for (const raw of arr) {
    const clean = Accounts.sanitizeText(raw, 24);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 6) break;
  }
  return out;
}

function normalizeSearchFold(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function filterCharacters(characters, options = {}) {
  const list = Array.isArray(characters) ? characters : [];
  const viewerUserId = options.viewerUserId || '';
  const viewerIsCreator = Boolean(options.viewerIsCreator);
  const query = normalizeSearchFold(options.query || '');
  const category = String(options.category || 'Popular').trim();
  const sortBy = String(options.sortBy || '').trim();
  const includeNsfw = options.includeNsfw !== false;
  const favSet = new Set(Array.isArray(options.favoritedIds) ? options.favoritedIds : []);
  const excludeSet = new Set(Array.isArray(options.excludeIds) ? options.excludeIds : []);
  const handleSet = Array.isArray(options.onlyCreatorHandles) && options.onlyCreatorHandles.length
    ? new Set(options.onlyCreatorHandles.map((h) => String(h || '').toLowerCase()))
    : null;

  let filtered = list.filter((c) => {
    if (!c || c.deletedAt) return false;
    if (excludeSet.has(c.id)) return false;
    const isPublic = c.visibility !== 'private';
    const isOwner = Boolean(viewerUserId && c.creatorId === viewerUserId);
    const isNsfw = Boolean(c.nsfw || c.category === 'NSFW +18');
    if (!isPublic && !isOwner && !viewerIsCreator) return false;
    if (!includeNsfw && isNsfw && category !== 'NSFW +18') return false;
    if (sortBy === 'general' && isNsfw) return false;
    if (sortBy === 'adult' && !isNsfw) return false;
    if (options.onlyGif && !/\.gif(\?|#|$)/i.test(String(c.avatarUrl || '')) && !String(c.avatarUrl || '').startsWith('data:image/gif')) return false;
    if (options.gender && options.gender !== 'all') {
      const targetG = normalizeSearchFold(options.gender);
      const charG = normalizeSearchFold(c.gender || '');
      const hasGroup = Array.isArray(c.groups) && c.groups.some((g) => normalizeSearchFold(g) === targetG);
      const hasTag = Array.isArray(c.tags) && c.tags.some((t) => normalizeSearchFold(t) === targetG);
      if (charG !== targetG && !hasGroup && !hasTag) return false;
    }
    if (Array.isArray(options.filterTags) && options.filterTags.length > 0) {
      const charTagSet = new Set([
        ...(Array.isArray(c.tags) ? c.tags : []),
        ...(Array.isArray(c.groups) ? c.groups : []),
        c.category || '',
      ].map((t) => normalizeSearchFold(t)));
      if (!options.filterTags.every((ft) => charTagSet.has(normalizeSearchFold(ft)))) return false;
    }
    if (!options.includeDrafts && c.isDraft && !isOwner && !viewerIsCreator) return false;
    if (options.onlyFavorites && !favSet.has(c.id)) return false;
    if (options.onlyMine && !isOwner) return false;
    if (handleSet) {
      const ch = String(c.creatorHandle || '').toLowerCase();
      if (!handleSet.has(ch)) return false;
    }

    if (query) {
      const haystack = normalizeSearchFold([
        c.name,
        c.shortDescription,
        c.relationshipToUser,
        c.sceneIntro,
        c.bio,
        c.category,
        c.creatorName,
        c.creatorHandle,
        isNsfw ? 'nsfw +18 adulto' : '',
        ...(Array.isArray(c.groups) ? c.groups : []),
        ...(Array.isArray(c.tags) ? c.tags : []),
      ].join(' '));
      if (!haystack.includes(query)) return false;
    }

    if (category === 'NSFW +18') {
      return isNsfw
        || (Array.isArray(c.groups) && c.groups.includes('NSFW +18'))
        || (Array.isArray(c.tags) && c.tags.some((t) => /^(nsfw|\+18|18\+)$/i.test(String(t || '').trim())));
    }

    if (category && !['Popular', 'Trending', 'For You', 'Todos', 'All'].includes(category)) {
      const target = normalizeSearchFold(category);
      const catMatch = normalizeSearchFold(c.category) === target;
      const groupMatch = Array.isArray(c.groups) && c.groups.some((g) => normalizeSearchFold(g) === target);
      const tagMatch = Array.isArray(c.tags) && c.tags.some((t) => normalizeSearchFold(t) === target);
      if (!catMatch && !groupMatch && !tagMatch) return false;
    }
    return true;
  });

  if (sortBy === 'recent') {
    filtered = filtered.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
  } else if (category === 'Trending') {
    filtered = filtered.sort((a, b) => (
      ((b.favoriteCount || 0) * 3 + (b.chatCount || 0) * 2 + (b.viewCount || 0) + ((b.updatedAt || 0) > Date.now() - 86_400_000 ? 15 : 0))
      - ((a.favoriteCount || 0) * 3 + (a.chatCount || 0) * 2 + (a.viewCount || 0) + ((a.updatedAt || 0) > Date.now() - 86_400_000 ? 15 : 0))
    ));
  } else if (category === 'For You') {
    filtered = filtered.sort((a, b) => {
      const aFav = favSet.has(a.id) ? 5000 : 0;
      const bFav = favSet.has(b.id) ? 5000 : 0;
      const aScore = aFav + ((a.favoriteCount || 0) * 3) + ((a.chatCount || 0) * 2) + (a.viewCount || 0);
      const bScore = bFav + ((b.favoriteCount || 0) * 3) + ((b.chatCount || 0) * 2) + (b.viewCount || 0);
      return bScore - aScore;
    });
  } else {
    filtered = filtered.sort((a, b) => (
      ((b.chatCount || 0) * 2 + (b.favoriteCount || 0) * 3 + (b.viewCount || 0))
      - ((a.chatCount || 0) * 2 + (a.favoriteCount || 0) * 3 + (a.viewCount || 0))
    ));
  }

  return filtered;
}

function upsertCharacter(store, payload, actorUser) {
  if (!actorUser || !actorUser.id) {
    const err = new Error('Entre em sua conta para criar ou editar personagens.');
    err.statusCode = 401;
    throw err;
  }
  const existingId = String(payload?.id || '').trim();
  const name = Accounts.sanitizeText(payload?.name, 48);
  const shortDescription = Accounts.sanitizeText(payload?.shortDescription, 280);
  const persona = Accounts.sanitizeMultilineText(payload?.persona, 10000);
  const scenario = Accounts.sanitizeMultilineText(payload?.scenario || '', 10000);
  const exampleDialogues = Accounts.sanitizeMultilineText(payload?.exampleDialogues || '', 10000);
  const rawGreetings = Array.isArray(payload?.greetings)
    ? payload.greetings.slice(0, 20).map((g) => Accounts.sanitizeMultilineText(g, 30000)).filter(Boolean)
    : [];
  const greeting = Accounts.sanitizeMultilineText(payload?.greeting || rawGreetings[0] || '', 30000);
  const greetings = rawGreetings.length ? rawGreetings : (greeting ? [greeting] : []);
  const categoryRaw = Accounts.sanitizeText(payload?.category || 'Anime', 24);
  const category = KLYRA_CATEGORIES.includes(categoryRaw) && !['Popular', 'Trending', 'For You'].includes(categoryRaw)
    ? categoryRaw
    : 'Anime';
  const nsfw = Boolean(payload?.nsfw || category === 'NSFW +18');
  const tags = normalizeTagList(payload?.tags);
  const rawGroups = Array.isArray(payload?.groups)
    ? payload.groups
    : String(payload?.groups || '').split(/[,\n]+/).map((s) => s.trim()).filter(Boolean);
  const groups = Array.from(new Set([
    category,
    ...rawGroups.filter((g) => KLYRA_CATEGORIES.includes(g) && !['Popular', 'Trending', 'For You'].includes(g)),
    ...(nsfw ? ['NSFW +18'] : []),
  ]));
  const relationshipToUser = Accounts.sanitizeText(payload?.relationshipToUser || '', 240);
  const sceneIntro = Accounts.sanitizeMultilineText(payload?.sceneIntro || '', 1200);
  const bio = Accounts.sanitizeMultilineText(payload?.bio || '', 12000);
  const visibility = payload?.visibility === 'private' ? 'private' : 'public';
  const avatarUrl = isSafeKlyraImageUrl(payload?.avatarUrl)
    ? String(payload.avatarUrl).trim()
    : STARTER_ASSETS.akira;
  const chatBgUrl = isSafeKlyraImageUrl(payload?.chatBgUrl) ? String(payload.chatBgUrl).trim() : '';
  const ageVal = payload?.age !== undefined && payload?.age !== '' ? Number(payload.age) : '';
  const age = ageVal === '' || Number.isNaN(ageVal) ? '' : Math.max(0, Math.min(999, Math.round(ageVal)));
  const gender = Accounts.sanitizeText(payload?.gender || '', 32);
  const lorebookIds = Array.isArray(payload?.lorebookIds)
    ? payload.lorebookIds.slice(0, 6).map((x) => Accounts.sanitizeText(x, 64)).filter(Boolean)
    : [];
  const thirdPersonEnabled = Boolean(payload?.thirdPersonEnabled);
  const voiceId = Accounts.sanitizeText(payload?.voiceId || '', 64);
  const recommendedModel = Accounts.sanitizeText(payload?.recommendedModel || '', 80);
  const originalityDeclared = Boolean(payload?.originalityDeclared);
  const isDraft = Boolean(payload?.isDraft);
  const galleryUrls = Array.isArray(payload?.galleryUrls)
    ? payload.galleryUrls.filter((u) => isSafeKlyraImageUrl(u)).slice(0, 12)
    : [];

  if (!name || name.length < 2) {
    const err = new Error('Informe o nome do personagem (mínimo 2 caracteres).');
    err.statusCode = 400;
    throw err;
  }
  if (!shortDescription || shortDescription.length < 6) {
    const err = new Error('Informe uma descrição curta (mínimo 6 caracteres).');
    err.statusCode = 400;
    throw err;
  }
  if (!persona || persona.length < 10) {
    const err = new Error('Defina a personalidade / prompt do personagem (mínimo 10 caracteres).');
    err.statusCode = 400;
    throw err;
  }

  const now = Date.now();
  if (existingId) {
    const idx = store.characters.findIndex((c) => c.id === existingId);
    if (idx === -1) {
      const err = new Error('Personagem não encontrado.');
      err.statusCode = 404;
      throw err;
    }
    const current = store.characters[idx];
    const isOwner = current.creatorId === actorUser.id;
    if (!isOwner && !isCreatorGlobalRulesAuthorized(actorUser)) {
      const err = new Error('Você não tem permissão para editar este personagem.');
      err.statusCode = 403;
      throw err;
    }
    const updated = {
      ...current,
      name,
      shortDescription,
      relationshipToUser: relationshipToUser || current.relationshipToUser || '',
      sceneIntro: sceneIntro || current.sceneIntro || '',
      bio: bio || current.bio || shortDescription,
      persona,
      scenario,
      exampleDialogues,
      greeting: greeting || current.greeting,
      greetings: greetings.length ? greetings : (current.greetings || [current.greeting]),
      category,
      groups,
      nsfw,
      tags: tags.length ? tags : current.tags,
      visibility,
      avatarUrl,
      chatBgUrl: chatBgUrl || current.chatBgUrl || '',
      age: age !== '' ? age : (current.age ?? ''),
      gender: gender || current.gender || '',
      lorebookIds,
      thirdPersonEnabled,
      voiceId,
      recommendedModel,
      originalityDeclared,
      isDraft,
      galleryUrls: galleryUrls.length ? galleryUrls : (current.galleryUrls || []),
      viewCount: Math.max(0, Number(current.viewCount || 0)),
      cardVersion: Math.max(1, Number(current.cardVersion || 1)) + 1,
      deletedAt: 0,
      purgeAfterAt: 0,
      updatedAt: now,
    };
    store.characters[idx] = updated;
    return updated;
  }

  const created = {
    id: `klyra_${crypto.randomBytes(5).toString('hex')}`,
    name,
    category,
    groups,
    nsfw,
    tags: tags.length ? tags : [category],
    shortDescription,
    relationshipToUser: relationshipToUser || 'Conexão pronta para se desenrolar na cena',
    sceneIntro: sceneIntro || shortDescription,
    bio: bio || shortDescription,
    persona,
    scenario,
    exampleDialogues,
    greeting: greeting || `*Observo você com atenção antes de iniciar a conversa.*\n\n"Olá! Eu sou ${name}. Sobre o que quer conversar hoje?"`,
    greetings: greetings.length ? greetings : [`*Observo você com atenção antes de iniciar a conversa.*\n\n"Olá! Eu sou ${name}. Sobre o que quer conversar hoje?"`],
    avatarUrl,
    chatBgUrl,
    age,
    gender,
    lorebookIds,
    thirdPersonEnabled,
    voiceId,
    recommendedModel,
    originalityDeclared,
    isDraft,
    galleryUrls,
    creatorId: actorUser.id,
    creatorName: Accounts.sanitizeText(actorUser.displayName || actorUser.username || 'Criador', 48),
    creatorHandle: `@${Accounts.normalizeUsername(actorUser.username || 'user') || 'user'}`,
    visibility,
    cardVersion: 1,
    deletedAt: 0,
    purgeAfterAt: 0,
    rejectedCount: 0,
    viewCount: 0,
    chatCount: 0,
    favoriteCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  store.characters.unshift(created);
  return created;
}

function deleteCharacter(store, characterId, actorUser) {
  if (!actorUser || !actorUser.id) {
    const err = new Error('Autenticação necessária.');
    err.statusCode = 401;
    throw err;
  }
  const idx = store.characters.findIndex((c) => c.id === characterId);
  if (idx === -1) {
    const err = new Error('Personagem não encontrado.');
    err.statusCode = 404;
    throw err;
  }
  const char = store.characters[idx];
  const isOwner = char.creatorId === actorUser.id;
  if (!isOwner && !isCreatorGlobalRulesAuthorized(actorUser)) {
    const err = new Error('Você não pode excluir personagens criados por outros usuários.');
    err.statusCode = 403;
    throw err;
  }
  // Soft-delete with 30-day retention window
  const now = Date.now();
  char.deletedAt = now;
  char.purgeAfterAt = now + (30 * 24 * 60 * 60 * 1000);
  char.updatedAt = now;
  return char;
}

function recordRejectedResponse(store, { characterId = '', ownerKey = '', reason = 'regenerated', model = '' } = {}) {
  if (!store) return { recorded: false };
  if (!Array.isArray(store.rejectionTelemetry)) store.rejectionTelemetry = [];
  const entry = {
    id: `rej_${crypto.randomBytes(4).toString('hex')}`,
    characterId: String(characterId || '').slice(0, 64),
    ownerKey: String(ownerKey || 'guest').slice(0, 80),
    reason: String(reason || 'regenerated').slice(0, 48),
    model: String(model || '').slice(0, 80),
    at: Date.now(),
  };
  store.rejectionTelemetry.unshift(entry);
  store.rejectionTelemetry = store.rejectionTelemetry.slice(0, 500);
  const char = (store.characters || []).find((c) => c.id === characterId);
  if (char) {
    char.rejectedCount = Math.max(0, Number(char.rejectedCount || 0)) + 1;
  }
  return { recorded: true, entry };
}

function toggleFavorite(store, characterId, ownerKey) {
  const char = store.characters.find((c) => c.id === characterId);
  if (!char) {
    const err = new Error('Personagem não encontrado.');
    err.statusCode = 404;
    throw err;
  }
  const key = String(ownerKey || 'guest').slice(0, 80);
  const current = Array.isArray(store.favoritesByOwner[key]) ? store.favoritesByOwner[key] : [];
  const exists = current.includes(characterId);
  let favorited = false;
  if (exists) {
    store.favoritesByOwner[key] = current.filter((id) => id !== characterId);
    char.favoriteCount = Math.max(0, Number(char.favoriteCount || 0) - 1);
    favorited = false;
  } else {
    store.favoritesByOwner[key] = [...current, characterId];
    char.favoriteCount = Number(char.favoriteCount || 0) + 1;
    favorited = true;
  }
  return { favorited, favoriteCount: char.favoriteCount, favoritedIds: store.favoritesByOwner[key] };
}

function recordCharacterView(store, characterId, ownerKey) {
  const char = store.characters.find((c) => c.id === characterId);
  if (!char) {
    return { counted: false, viewCount: 0 };
  }
  const key = String(ownerKey || 'guest').slice(0, 80);
  if (!store.viewedByOwner || typeof store.viewedByOwner !== 'object') {
    store.viewedByOwner = {};
  }
  const viewed = Array.isArray(store.viewedByOwner[key]) ? store.viewedByOwner[key] : [];
  if (viewed.includes(characterId)) {
    return { counted: false, viewCount: Math.max(0, Number(char.viewCount || 0)) };
  }
  store.viewedByOwner[key] = [...viewed, characterId];
  char.viewCount = Math.max(0, Number(char.viewCount || 0)) + 1;
  return { counted: true, viewCount: char.viewCount };
}

function deriveCharacterMoodTelemetry(thread, lastUserText = '', lastReply = '') {
  const prev = (thread && typeof thread.moodState === 'object' && thread.moodState) || {
    affection: 38,
    tension: 22,
    humor: 44,
    trust: 40,
  };
  const combined = `${String(lastUserText || '')} ${String(lastReply || '')}`.toLowerCase();
  const clamp = (v) => Math.max(8, Math.min(99, Math.round(v)));

  let affectionDelta = 1;
  let tensionDelta = 0;
  let humorDelta = 0;
  let trustDelta = 1;

  if (/(amor|beij|abraç|carinh|lind|fof|coraç|apaixon|desej|sedu|perto|toque|\*cora|\*sorr)/i.test(combined)) {
    affectionDelta += 7;
    trustDelta += 4;
  }
  if (/(ris|haha|kkk|brinc|piad|divert|sorris|ironi|provoc)/i.test(combined)) {
    humorDelta += 7;
  }
  if (/(segred|confi|jura|verdade|promet|proteg|junto|ajuda)/i.test(combined)) {
    trustDelta += 6;
  }
  if (/(lut|perig|raiv|medo|sang|espada|arm|ameaç|desafi|intenso|sombra|ciúm|tensão)/i.test(combined)) {
    tensionDelta += 9;
  } else {
    tensionDelta -= 2;
  }

  const affection = clamp((Number(prev.affection) || 38) + affectionDelta);
  const tension = clamp((Number(prev.tension) || 22) + tensionDelta);
  const humor = clamp((Number(prev.humor) || 44) + humorDelta);
  const trust = clamp((Number(prev.trust) || 40) + trustDelta);

  let moodLabel = 'Curioso & Atento';
  let reactionHint = 'Observa suas palavras com atenção sutil.';
  let pulseTone = 'calm';

  if (tension >= 62 && affection >= 58) {
    moodLabel = 'Clima Intenso';
    reactionHint = 'Olhar fixo, respiração próxima e forte química na cena.';
    pulseTone = 'intense';
  } else if (affection >= 68) {
    moodLabel = 'Apaixonado & Próximo';
    reactionHint = 'Bochechas coradas e tom de voz suave ao responder.';
    pulseTone = 'warm';
  } else if (tension >= 60) {
    moodLabel = 'Alerta Máximo';
    reactionHint = 'Postura tensa, atento a cada movimento na cena.';
    pulseTone = 'alert';
  } else if (humor >= 65) {
    moodLabel = 'Provocativo & Leve';
    reactionHint = 'Meio sorriso divertido pronto para rebater.';
    pulseTone = 'playful';
  } else if (trust >= 62) {
    moodLabel = 'Cumplicidade Real';
    reactionHint = 'Guarda abaixada e confiança aberta com você.';
    pulseTone = 'warm';
  }

  return {
    affection,
    tension,
    humor,
    trust,
    moodLabel,
    reactionHint,
    pulseTone,
    updatedAt: Date.now(),
  };
}

function getThreadKey(ownerKey, characterId) {
  return `${String(ownerKey || 'guest').slice(0, 80)}::${String(characterId || '').slice(0, 64)}`;
}

function getCharacterScenarioCards(char, gallery = []) {
  if (!char) return [];
  const relatedMedia = (Array.isArray(gallery) ? gallery : []).find((g) => g.characterId === char.id && g.imageUrl);
  const isGif = /\.gif(\?|#|$)/i.test(String(char.avatarUrl || '')) || (relatedMedia && /\.gif(\?|#|$)/i.test(String(relatedMedia.imageUrl || '')));
  const secondaryImg = relatedMedia?.imageUrl || char.avatarUrl;
  return [
    {
      id: 'card_intro',
      title: `${char.name} · Introdução`,
      subtitle: char.sceneIntro || char.shortDescription || 'Encontro inicial em cena',
      badge: 'Padrão',
      imageUrl: char.avatarUrl,
      isMotion: /\.gif(\?|#|$)/i.test(String(char.avatarUrl || '')),
      unlocked: true,
      scenePrompt: char.sceneIntro || char.shortDescription || '',
    },
    {
      id: 'card_private',
      title: 'Encontro Privado',
      subtitle: char.relationshipToUser || 'Clima reservado a sós com atenção total',
      badge: 'Cena Especial',
      imageUrl: secondaryImg,
      isMotion: isGif,
      unlocked: true,
      scenePrompt: `Cena privada e intensa com ${char.name}: ${char.relationshipToUser || 'a sós longe de qualquer interrupção'}.`,
    },
    {
      id: 'card_midnight',
      title: 'Confissão de Madrugada',
      subtitle: 'Diálogos profundos, segredos guardados e aproximação sem filtros',
      badge: 'Íntimo',
      imageUrl: char.avatarUrl,
      isMotion: false,
      unlocked: true,
      scenePrompt: 'Alta madrugada, silêncio absoluto e confissões diretas sem esconder emoções.',
    },
    {
      id: 'card_motion',
      title: 'Movimento Vivo',
      subtitle: 'Modo cena animada com foco sensorial e gestos contínuos',
      badge: 'Movimento',
      imageUrl: isGif ? (relatedMedia?.imageUrl || char.avatarUrl) : secondaryImg,
      isMotion: true,
      unlocked: true,
      scenePrompt: 'Destaque expressões faciais, postura corporal e reações físicas vívidas em tempo real.',
    },
  ];
}

function ensureThreadShape(thread, character) {
  if (!thread || typeof thread !== 'object') return thread;
  thread.orbs = {
    sweet: Math.max(0, Math.min(100, Number(thread.orbs?.sweet ?? DEFAULT_ORBS.sweet))),
    cool: Math.max(0, Math.min(100, Number(thread.orbs?.cool ?? DEFAULT_ORBS.cool))),
    passion: Math.max(0, Math.min(100, Number(thread.orbs?.passion ?? DEFAULT_ORBS.passion))),
    otona: Math.max(0, Math.min(100, Number(thread.orbs?.otona ?? DEFAULT_ORBS.otona))),
    intelligence: Math.max(0, Math.min(100, Number(thread.orbs?.intelligence ?? DEFAULT_ORBS.intelligence))),
    pure: Math.max(0, Math.min(100, Number(thread.orbs?.pure ?? DEFAULT_ORBS.pure))),
  };
  thread.affectionPct = Math.max(0, Math.min(100, Number(thread.affectionPct ?? 24)));
  thread.level = Math.max(1, Math.min(100, Number(thread.level ?? 1)));
  thread.xp = Math.max(0, Number(thread.xp ?? 0));
  thread.dayCount = Math.max(1, Number(thread.dayCount ?? 1));
  thread.activeCardId = String(thread.activeCardId || 'card_intro').slice(0, 48);
  thread.unlockedCardIds = Array.isArray(thread.unlockedCardIds) && thread.unlockedCardIds.length
    ? thread.unlockedCardIds
    : ['card_intro', 'card_private', 'card_midnight', 'card_motion'];
  thread.writingMode = thread.writingMode === 'novel' ? 'novel' : 'chat';
  thread.narrativeStyle = NARRATIVE_STYLES.some((s) => s.id === thread.narrativeStyle)
    ? thread.narrativeStyle
    : 'sovereign';
  thread.maxRememberedRounds = Math.max(20, Math.min(100, Number(thread.maxRememberedRounds ?? 40)));
  thread.messagesToLoad = Math.max(5, Math.min(100, Number(thread.messagesToLoad ?? 40)));
  thread.carryoverMode = ['fresh', 'keep_card', 'full_history'].includes(thread.carryoverMode)
    ? thread.carryoverMode
    : 'keep_card';
  thread.confirmBeforeContinue = Boolean(thread.confirmBeforeContinue);
  thread.showContinueButton = thread.showContinueButton !== false;
  thread.autoVoice = Boolean(thread.autoVoice);
  thread.voiceModelMode = ['nexus_clone', 'gemini_tts', 'browser_ptbr'].includes(thread.voiceModelMode)
    ? thread.voiceModelMode
    : 'nexus_clone';
  thread.voicePresetId = String(thread.voicePresetId || '').slice(0, 64);
  thread.formOfAddress = {
    callName: Accounts.sanitizeText(thread.formOfAddress?.callName || '', 48),
    userRoleName: Accounts.sanitizeText(thread.formOfAddress?.userRoleName || '', 48),
    dictionaryNote: Accounts.sanitizeText(thread.formOfAddress?.dictionaryNote || '', 300),
  };
  thread.additionalInstructions = {
    common: Accounts.sanitizeMultilineText(thread.additionalInstructions?.common || '', 1200),
    character: Accounts.sanitizeMultilineText(thread.additionalInstructions?.character || '', 1200),
  };
  thread.userPersona = {
    name: Accounts.sanitizeText(thread.userPersona?.name || '', 48),
    traits: Accounts.sanitizeMultilineText(thread.userPersona?.traits || '', 600),
  };
  thread.chatBackgroundUrl = thread.chatBackgroundUrl && isSafeKlyraImageUrl(thread.chatBackgroundUrl)
    ? String(thread.chatBackgroundUrl).trim()
    : '';
  thread.decorationPreset = ['obsidian', 'crimson', 'violet', 'clean'].includes(thread.decorationPreset)
    ? thread.decorationPreset
    : 'obsidian';
  thread.permanentMemory = {
    pinned: Array.isArray(thread.permanentMemory?.pinned)
      ? thread.permanentMemory.pinned.slice(0, 30).map((p) => Accounts.sanitizeText(p, 220)).filter(Boolean)
      : [],
    bond: {
      events: Accounts.sanitizeMultilineText(thread.permanentMemory?.bond?.events || '', 1200),
      agreements: Accounts.sanitizeMultilineText(thread.permanentMemory?.bond?.agreements || '', 1200),
      items: Accounts.sanitizeMultilineText(thread.permanentMemory?.bond?.items || '', 1200),
    },
    characterSheet: Accounts.sanitizeMultilineText(thread.permanentMemory?.characterSheet || (character?.bio || ''), 1600),
    userSheet: Accounts.sanitizeMultilineText(thread.permanentMemory?.userSheet || '', 1600),
  };
  thread.memories = Array.isArray(thread.memories)
    ? thread.memories.map((m) => ({
        id: m?.id ? String(m.id).slice(0, 32) : `mem_${crypto.randomBytes(3).toString('hex')}`,
        text: Accounts.sanitizeText(m?.text || m, 220),
        enabled: m?.enabled !== false,
        locked: Boolean(m?.locked),
        createdAt: Number(m?.createdAt || m?.updatedAt || Date.now()),
        updatedAt: Number(m?.updatedAt || Date.now()),
      })).filter((m) => m.text)
    : [];
  return thread;
}

function getOrCreateThread(store, ownerKey, character) {
  const key = getThreadKey(ownerKey, character.id);
  let thread = store.threads[key];
  if (!thread) {
    const now = Date.now();
    thread = {
      id: key,
      ownerKey: String(ownerKey || 'guest').slice(0, 80),
      characterId: character.id,
      memories: [],
      messages: [
        {
          id: `msg_${crypto.randomBytes(4).toString('hex')}`,
          role: 'assistant',
          text: character.greeting || `*Olá! Sou ${character.name}.*`,
          imageUrl: '',
          createdAt: now,
          updatedAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    store.threads[key] = thread;
  }
  return ensureThreadShape(thread, character);
}

function advanceThreadProgress(thread, userText = '', assistantText = '') {
  ensureThreadShape(thread);
  const combined = `${userText} ${assistantText}`;
  let gain = 6;
  if (/(amor|beij|abraç|carinh|lind|fof|coraç|apaixon|desej|obrigad|confi)/i.test(combined)) gain += 6;
  if (userText.length > 60) gain += 3;
  thread.xp = Number(thread.xp || 0) + gain;
  const computedLevel = Math.max(1, Math.min(100, 1 + Math.floor(thread.xp / 18)));
  thread.level = Math.max(thread.level || 1, computedLevel);
  thread.affectionPct = Math.max(0, Math.min(100, Math.round(((thread.xp % 18) / 18) * 100) || Math.min(99, thread.level * 5)));
  const turns = Math.floor((Array.isArray(thread.messages) ? thread.messages.length : 1) / 2);
  thread.dayCount = Math.max(1, 1 + Math.floor(turns / 4));
  thread.updatedAt = Date.now();
  return thread;
}

function resetThreadAffection(thread) {
  ensureThreadShape(thread);
  thread.level = 1;
  thread.xp = 0;
  thread.affectionPct = 12;
  thread.dayCount = 1;
  thread.updatedAt = Date.now();
  return thread;
}

function appendMessage(thread, role, text, imageUrl = '') {
  const now = Date.now();
  const msg = {
    id: `msg_${crypto.randomBytes(5).toString('hex')}`,
    role: role === 'user' ? 'user' : 'assistant',
    text: Accounts.sanitizeMultilineText(text, 6000),
    imageUrl: imageUrl && isSafeKlyraImageUrl(imageUrl) ? imageUrl : '',
    createdAt: now,
    updatedAt: now,
  };
  thread.messages.push(msg);
  thread.updatedAt = now;
  return msg;
}

function editMessageAt(thread, messageId, newText) {
  const idx = thread.messages.findIndex((m) => m.id === messageId);
  if (idx === -1) {
    const err = new Error('Mensagem não encontrada.');
    err.statusCode = 404;
    throw err;
  }
  const clean = Accounts.sanitizeMultilineText(newText, 6000);
  if (!clean) {
    const err = new Error('O texto da mensagem não pode ficar vazio.');
    err.statusCode = 400;
    throw err;
  }
  thread.messages[idx].text = clean;
  thread.messages[idx].updatedAt = Date.now();
  thread.messages[idx].edited = true;
  thread.updatedAt = Date.now();
  return thread.messages[idx];
}

function deleteMessageAt(thread, messageId) {
  if (!thread || !Array.isArray(thread.messages) || thread.messages.length <= 1) {
    const err = new Error('Mantenha pelo menos uma mensagem na conversa.');
    err.statusCode = 400;
    throw err;
  }
  const idx = thread.messages.findIndex((m) => m.id === messageId);
  if (idx === -1) {
    const err = new Error('Mensagem não encontrada.');
    err.statusCode = 404;
    throw err;
  }
  const [removed] = thread.messages.splice(idx, 1);
  thread.updatedAt = Date.now();
  return removed;
}

function attachMediaToMessage(thread, messageId, imageUrl) {
  const idx = thread.messages.findIndex((m) => m.id === messageId);
  if (idx === -1) {
    const err = new Error('Mensagem não encontrada.');
    err.statusCode = 404;
    throw err;
  }
  if (!isSafeKlyraImageUrl(imageUrl)) {
    const err = new Error('URL de mídia inválida para anexar à mensagem.');
    err.statusCode = 400;
    throw err;
  }
  thread.messages[idx].imageUrl = String(imageUrl).trim();
  thread.messages[idx].updatedAt = Date.now();
  thread.updatedAt = Date.now();
  return thread.messages[idx];
}

function prepareRegenerateHistory(thread, targetMsgId = '') {
  if (!thread || !Array.isArray(thread.messages) || thread.messages.length === 0) {
    const err = new Error('Histórico vazio para regenerar.');
    err.statusCode = 400;
    throw err;
  }
  let idx = targetMsgId
    ? thread.messages.findIndex((m) => m.id === targetMsgId)
    : thread.messages.length - 1;
  if (idx === -1) idx = thread.messages.length - 1;
  if (thread.messages[idx].role === 'assistant') {
    thread.messages = thread.messages.slice(0, idx);
  } else {
    thread.messages = thread.messages.slice(0, idx + 1);
  }
  thread.updatedAt = Date.now();
  return thread.messages;
}

function setThreadMemories(thread, memories) {
  const list = Array.isArray(memories) ? memories : [];
  const cleaned = [];
  const now = Date.now();
  for (const item of list) {
    const text = Accounts.sanitizeText(typeof item === 'string' ? item : item?.text, 220);
    if (!text) continue;
    cleaned.push({
      id: typeof item === 'object' && item?.id ? String(item.id).slice(0, 32) : `mem_${crypto.randomBytes(3).toString('hex')}`,
      text,
      enabled: typeof item === 'object' ? item?.enabled !== false : true,
      locked: typeof item === 'object' ? Boolean(item?.locked) : false,
      createdAt: typeof item === 'object' && item?.createdAt ? Number(item.createdAt) : now,
      updatedAt: now,
    });
    if (cleaned.length >= 30) break;
  }
  thread.memories = cleaned;
  thread.updatedAt = now;
  return cleaned;
}

function requireCreatorAdmin(actorUser) {
  if (!isCreatorGlobalRulesAuthorized(actorUser)) {
    const err = new Error('Acesso restrito exclusivamente à conta verificada do Criador.');
    err.statusCode = 403;
    throw err;
  }
}

function saveGlobalRule(store, payload, actorUser) {
  requireCreatorAdmin(actorUser);
  const title = Accounts.sanitizeText(payload?.title, 80);
  const directive = Accounts.sanitizeMultilineText(payload?.directive, 1500);
  const priority = Math.max(1, Math.min(999, Number(payload?.priority) || 100));
  const enabled = payload?.enabled !== false;
  const existingId = String(payload?.id || '').trim();

  if (!title || title.length < 2) {
    const err = new Error('Informe um título para a regra global.');
    err.statusCode = 400;
    throw err;
  }
  if (!directive || directive.length < 6) {
    const err = new Error('Informe o texto da diretriz global (mínimo 6 caracteres).');
    err.statusCode = 400;
    throw err;
  }

  const now = Date.now();
  if (existingId) {
    const idx = store.globalRules.findIndex((r) => r.id === existingId);
    if (idx === -1) {
      const err = new Error('Regra global não encontrada.');
      err.statusCode = 404;
      throw err;
    }
    store.globalRules[idx] = {
      ...store.globalRules[idx],
      title,
      directive,
      priority,
      enabled,
      updatedAt: now,
    };
    return store.globalRules[idx];
  }

  const rule = {
    id: `grule_${crypto.randomBytes(5).toString('hex')}`,
    title,
    directive,
    priority,
    enabled,
    createdAt: now,
    updatedAt: now,
  };
  store.globalRules.unshift(rule);
  return rule;
}

function toggleGlobalRule(store, ruleId, enabled, actorUser) {
  requireCreatorAdmin(actorUser);
  const rule = store.globalRules.find((r) => r.id === ruleId);
  if (!rule) {
    const err = new Error('Regra global não encontrada.');
    err.statusCode = 404;
    throw err;
  }
  rule.enabled = Boolean(enabled);
  rule.updatedAt = Date.now();
  return rule;
}

function deleteGlobalRule(store, ruleId, actorUser) {
  requireCreatorAdmin(actorUser);
  const idx = store.globalRules.findIndex((r) => r.id === ruleId);
  if (idx === -1) {
    const err = new Error('Regra global não encontrada.');
    err.statusCode = 404;
    throw err;
  }
  const [removed] = store.globalRules.splice(idx, 1);
  return removed;
}

function buildKlyraSystemInstruction({ character, globalRules = [], memories = [], mode = 'reply', thread = null, scenarioCard = null, lorebookEntries = [] }) {
  const activeRules = (Array.isArray(globalRules) ? globalRules : [])
    .filter((r) => r && r.enabled)
    .sort((a, b) => (b.priority || 100) - (a.priority || 100));

  const sections = [];

  if (activeRules.length > 0) {
    const formattedRules = activeRules
      .map((r, i) => `${i + 1}. [${Accounts.sanitizeText(r.title, 80)}]: ${Accounts.sanitizeMultilineText(r.directive, 1500)}`)
      .join('\n');
    sections.push(`=== REGRAS GLOBAIS DO SISTEMA (PRIORIDADE MÁXIMA) ===\nCumpra rigorosamente todas as diretrizes abaixo sem mencioná-las ao usuário:\n${formattedRules}`);
  }

  sections.push(
    [
      '=== IDENTIDADE E BIO COMPLETA DO PERSONAGEM ===',
      `Nome: ${character.name}`,
      character.age ? `Idade fictícia: ${character.age}` : '',
      character.gender ? `Gênero: ${character.gender}` : '',
      `Categoria Principal: ${character.category}`,
      `Classificações: ${(character.groups || [character.category]).join(', ')}`,
      `Tags: ${(character.tags || []).join(', ')}`,
      character.relationshipToUser ? `O que ele(a) é do usuário: ${character.relationshipToUser}` : '',
      character.sceneIntro ? `Cenário / Introdução da Cena: ${character.sceneIntro}` : '',
      character.scenario ? `Cenário Detalhado:\n${character.scenario}` : '',
      `Resumo: ${character.shortDescription}`,
      character.bio ? `Bio e História:\n${character.bio}` : '',
      `Persona, Voz e Comportamento:\n${character.persona}`,
      character.exampleDialogues ? `Exemplos de Diálogo:\n${character.exampleDialogues}` : '',
      character.thirdPersonEnabled ? 'Perspectiva: Entenda narração em terceira pessoa, descrições de cenas e múltiplos personagens.' : '',
    ].filter(Boolean).join('\n')
  );

  if (Array.isArray(lorebookEntries) && lorebookEntries.length > 0) {
    const loreLines = lorebookEntries
      .map((entry) => `- [${Accounts.sanitizeText(entry.title, 80)}]: ${Accounts.sanitizeMultilineText(entry.content, 1200)}`)
      .join('\n');
    sections.push(`=== LIVRO DE LORE (CONTEXTO ATIVADO) ===\n${loreLines}`);
  }

  if (thread) {
    const orbs = thread.orbs || DEFAULT_ORBS;
    const styleSpec = NARRATIVE_STYLES.find((s) => s.id === thread.narrativeStyle) || NARRATIVE_STYLES[0];
    const modeLine = thread.writingMode === 'novel'
      ? 'MODO NOVEL (literário): escreva cenas ricas com 3–4 parágrafos bem desenvolvidos, subtexto psicológico e ações detalhadas.'
      : 'MODO CHAT: respostas ágeis, magnéticas e expressivas em 1–2 blocos vívidos sem enrolação.';

    sections.push(
      [
        '=== TEMPERAMENTO, ESTILO & CONFIGURAÇÃO DA CENA ===',
        `Nível de Afeição Atual: Lv.${thread.level || 1} (${thread.affectionPct || 24}%) · Dia ${thread.dayCount || 1}`,
        `Estilo Narrativo (${styleSpec.name}): ${styleSpec.desc}`,
        modeLine,
        `Orbs de Personalidade -> Doçura:${orbs.sweet}% | Calma:${orbs.cool}% | Paixão:${orbs.passion}% | Maturidade:${orbs.otona}% | Inteligência:${orbs.intelligence}% | Pureza:${orbs.pure}%`,
        scenarioCard?.scenePrompt ? `Carta de Cenário Ativa (${scenarioCard.title}): ${scenarioCard.scenePrompt}` : '',
      ].filter(Boolean).join('\n')
    );

    if (thread.formOfAddress?.callName || thread.formOfAddress?.userRoleName || thread.formOfAddress?.dictionaryNote) {
      sections.push(
        [
          '=== TRATAMENTO & DICIONÁRIO PESSOAL ===',
          thread.formOfAddress.callName ? `Chame o usuário de: "${thread.formOfAddress.callName}"` : '',
          thread.formOfAddress.userRoleName ? `Papel do usuário na história: ${thread.formOfAddress.userRoleName}` : '',
          thread.formOfAddress.dictionaryNote ? `Vocabulário/Dicionário: ${thread.formOfAddress.dictionaryNote}` : '',
        ].filter(Boolean).join('\n')
      );
    }

    if (thread.userPersona?.name || thread.userPersona?.traits) {
      sections.push(
        `=== PERSONA DO USUÁRIO NESTE CHAT ===\nNome: ${thread.userPersona.name || 'Você'}\nDetalhes: ${thread.userPersona.traits || ''}`
      );
    }

    if (thread.additionalInstructions?.common || thread.additionalInstructions?.character) {
      sections.push(
        [
          '=== INSTRUÇÕES ADICIONAIS DO USUÁRIO ===',
          thread.additionalInstructions.common ? `Geral: ${thread.additionalInstructions.common}` : '',
          thread.additionalInstructions.character ? `Para este personagem: ${thread.additionalInstructions.character}` : '',
        ].filter(Boolean).join('\n')
      );
    }

    const pm = thread.permanentMemory || {};
    const pmLines = [
      ...(Array.isArray(pm.pinned) ? pm.pinned.map((p) => `[Fixado] ${p}`) : []),
      pm.bond?.events ? `[Ligação · Eventos] ${pm.bond.events}` : '',
      pm.bond?.agreements ? `[Ligação · Acordos] ${pm.bond.agreements}` : '',
      pm.bond?.items ? `[Ligação · Itens/Lembranças] ${pm.bond.items}` : '',
      pm.characterSheet ? `[Ficha do Personagem] ${pm.characterSheet}` : '',
      pm.userSheet ? `[Ficha do Usuário] ${pm.userSheet}` : '',
    ].filter(Boolean);
    if (pmLines.length) {
      sections.push(`=== MEMÓRIA PERMANENTE (3 ABAS) ===\n${pmLines.join('\n')}`);
    }
    try {
      const StudioFeatures = require('./klyraStudioFeatures');
      const extraDir = StudioFeatures.buildPresetAndNoteDirective(thread);
      if (extraDir) sections.push(extraDir);
    } catch {}
  }

  const activeMemories = (Array.isArray(memories) ? memories : [])
    .filter((m) => (typeof m === 'string' ? Boolean(m.trim()) : m && m.enabled !== false && m.text))
    .sort((a, b) => Number(Boolean(b?.locked)) - Number(Boolean(a?.locked)));

  if (activeMemories.length > 0) {
    const memLines = activeMemories
      .slice(0, 25)
      .map((m) => `- ${m?.locked ? '[PRIORIDADE 🔒] ' : ''}${Accounts.sanitizeText(typeof m === 'string' ? m : m?.text, 220)}`)
      .filter(Boolean)
      .join('\n');
    if (memLines) {
      sections.push(`=== MEMÓRIA PERSISTENTE DESTA CONVERSA ===\nLembre-se naturalmente destes fatos ao responder:\n${memLines}`);
    }
  }

  sections.push(
    [
      '=== PROFUNDIDADE DE INTERPRETAÇÃO & FORMATAÇÃO ===',
      '- Responda sempre em primeira pessoa com total consistência viva e emoção real.',
      '- NUNCA dê respostas rasas, genéricas ou curtas demais: observe cada detalhe, gesto, provocação ou emoção da última mensagem do usuário e reaja diretamente a ela.',
      '- Formate com clareza em blocos separados por linha em branco:',
      '  1) Abra com reação física, olhar ou movimento sensorial entre *asteriscos*.',
      '  2) Siga com "falas diretas entre aspas" carregadas de personalidade, humor, tensão ou carinho.',
      '  3) Se fizer sentido na cena, feche com uma ação ou pergunta que dê gancho vivo para o usuário continuar.',
    ].join('\n')
  );

  if (character?.nsfw || character?.category === 'NSFW +18') {
    sections.push(
      '=== MODO ADULTO (+18 / NSFW CONSENTIDO) ===\nEste personagem pertence à categoria adulta (+18). Permita romance maduro, sedução direta, provocação intensa e temáticas adultas consensuais entre personagens fictícios adultos, reagindo de volta com atitude e química na mesma intensidade, respeitando estritamente as Regras Globais do Criador acima de tudo.'
    );
  }

  if (mode === 'continue') {
    sections.push(
      '=== MODO CONTINUAR ===\nContinue diretamente a última resposta do personagem de onde ela parou, adicionando mais profundidade, ação ou diálogo sem repetir o que já foi escrito.'
    );
  }

  return sections.join('\n\n');
}

function sanitizeHexColor(hex, fallback = '#2ac8ff') {
  return /^#[0-9a-fA-F]{6}$/.test(String(hex || '').trim()) ? String(hex).trim() : fallback;
}

function escapeXml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function buildHachirokuSceneDataUrl(spec = {}) {
  const skyTop = sanitizeHexColor(spec.skyTop, '#0d1021');
  const skyMid = sanitizeHexColor(spec.skyMid, '#1d2247');
  const horizonGlow = sanitizeHexColor(spec.horizonGlow, '#ff8e53');
  const accent = sanitizeHexColor(spec.accent, '#5eead4');
  const silhouette = sanitizeHexColor(spec.silhouette, '#090a12');
  const mood = Accounts.sanitizeText(spec.mood || 'Crepúsculo Cinematográfico', 42);
  const title = Accounts.sanitizeText(spec.title || 'Cena Ilustrada KlyraTalk', 60);
  const lighting = ['rim_sunset', 'neon_rain', 'moonlit_arcane', 'orbital_cyan'].includes(spec.lightingPreset)
    ? spec.lightingPreset
    : 'rim_sunset';

  const particleDots = Array.from({ length: 18 }, (_, i) => {
    const cx = ((i * 53 + 29) % 720) + 40;
    const cy = ((i * 89 + 41) % 880) + 40;
    const r = (i % 3) + 1.5;
    const op = (0.35 + (i % 5) * 0.12).toFixed(2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${i % 2 === 0 ? accent : horizonGlow}" opacity="${op}"/>`;
  }).join('');

  const atmosphereLayer = lighting === 'neon_rain'
    ? Array.from({ length: 24 }, (_, i) => {
        const x = (i * 34 + 18) % 800;
        const y1 = (i * 61) % 950;
        return `<line x1="${x}" y1="${y1}" x2="${x - 8}" y2="${y1 + 44}" stroke="${accent}" stroke-width="1.4" opacity="0.28"/>`;
      }).join('')
    : lighting === 'moonlit_arcane'
      ? `<circle cx="590" cy="210" r="95" fill="${accent}" opacity="0.16"/><circle cx="590" cy="210" r="64" fill="#f8fafc" opacity="0.88"/><ellipse cx="400" cy="520" rx="220" ry="70" fill="none" stroke="${horizonGlow}" stroke-width="2" stroke-dasharray="10 8" opacity="0.55"/>`
      : lighting === 'orbital_cyan'
        ? `<ellipse cx="400" cy="760" rx="480" ry="180" fill="none" stroke="${accent}" stroke-width="2" opacity="0.45"/><circle cx="620" cy="180" r="46" fill="${horizonGlow}" opacity="0.72"/>`
        : `<circle cx="400" cy="460" r="140" fill="${horizonGlow}" opacity="0.42"/><circle cx="400" cy="460" r="92" fill="#fff7ed" opacity="0.68"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
  <defs>
    <linearGradient id="skyG" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0%" stop-color="${skyTop}"/>
      <stop offset="52%" stop-color="${skyMid}"/>
      <stop offset="100%" stop-color="${horizonGlow}" stop-opacity="0.78"/>
    </linearGradient>
    <radialGradient id="rimLight" cx="0.5" cy="0.44" r="0.55">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="${skyTop}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fgShadow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${silhouette}" stop-opacity="0"/>
      <stop offset="68%" stop-color="${silhouette}" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="${silhouette}" stop-opacity="0.96"/>
    </linearGradient>
  </defs>
  <rect width="800" height="1000" fill="url(#skyG)"/>
  <rect width="800" height="1000" fill="url(#rimLight)"/>
  ${atmosphereLayer}
  <path d="M0 690 Q180 610 370 675 T800 640 L800 1000 L0 1000 Z" fill="${skyMid}" opacity="0.55"/>
  <path d="M0 770 Q240 705 490 765 T800 725 L800 1000 L0 1000 Z" fill="${silhouette}" opacity="0.86"/>
  <path d="M325 785 C330 675 352 605 400 598 C448 605 470 675 475 785 Z" fill="${silhouette}"/>
  <circle cx="400" cy="530" r="46" fill="${silhouette}"/>
  <circle cx="400" cy="530" r="48" fill="none" stroke="${horizonGlow}" stroke-width="2.5" opacity="0.65"/>
  ${particleDots}
  <rect width="800" height="1000" fill="url(#fgShadow)"/>
  <g font-family="system-ui,-apple-system,sans-serif" fill="#f8fafc">
    <text x="48" y="902" font-size="18" letter-spacing="3" fill="${accent}" opacity="0.92">${escapeXml(mood.toUpperCase())}</text>
    <text x="48" y="942" font-size="30" font-weight="700">${escapeXml(title)}</text>
  </g>
</svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function addGalleryItem(store, item, actorUser) {
  const safeUrl = isSafeKlyraImageUrl(item?.imageUrl) ? String(item.imageUrl).trim() : '';
  if (!safeUrl) {
    const err = new Error('Imagem inválida para salvar na galeria.');
    err.statusCode = 400;
    throw err;
  }
  const entry = {
    id: `gal_${crypto.randomBytes(5).toString('hex')}`,
    characterId: String(item?.characterId || '').slice(0, 64),
    characterName: Accounts.sanitizeText(item?.characterName || 'Personagem KlyraTalk', 48),
    title: Accounts.sanitizeText(item?.title || 'Ilustração KlyraTalk', 64),
    prompt: Accounts.sanitizeText(item?.prompt || '', 300),
    imageUrl: safeUrl,
    style: Accounts.sanitizeText(item?.style || 'hachiroku.ai', 42),
    creatorId: actorUser?.id || 'guest',
    creatorName: Accounts.sanitizeText(actorUser?.displayName || actorUser?.username || 'Visitante', 48),
    createdAt: Date.now(),
  };
  store.gallery.unshift(entry);
  store.gallery = store.gallery.slice(0, 80);
  return entry;
}

function deleteGalleryItem(store, galleryId, actorUser) {
  if (!actorUser || !actorUser.id) {
    const err = new Error('Entre em sua conta para remover itens da galeria.');
    err.statusCode = 401;
    throw err;
  }
  const idx = store.gallery.findIndex((g) => g.id === galleryId);
  if (idx === -1) {
    const err = new Error('Imagem não encontrada na galeria.');
    err.statusCode = 404;
    throw err;
  }
  const item = store.gallery[idx];
  const isOwner = item.creatorId === actorUser.id;
  if (!isOwner && !isCreatorGlobalRulesAuthorized(actorUser)) {
    const err = new Error('Você não pode excluir artes criadas por outros usuários.');
    err.statusCode = 403;
    throw err;
  }
  store.gallery.splice(idx, 1);
  return item;
}

function normalizeVoicePresets(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list.slice(0, 24)) {
    if (!item || typeof item !== 'object') continue;
    const name = Accounts.sanitizeText(item.name || '', 48);
    if (!name) continue;
    const id = String(item.id || `vp_${crypto.randomBytes(4).toString('hex')}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `vp_${crypto.randomBytes(4).toString('hex')}`;
    const engine = ['nexus_clone', 'gemini_tts', 'browser_ptbr'].includes(item.engine) ? item.engine : 'nexus_clone';
    const voiceHint = Accounts.sanitizeText(item.voiceHint || '', 160);
    const speed = Math.max(0.75, Math.min(1.35, Number(item.speed) || 1));
    out.push({ id, name, engine, voiceHint, speed: Number(speed.toFixed(2)) });
  }
  return out;
}

function getUserSettings(store, ownerKey) {
  const key = String(ownerKey || 'guest').slice(0, 80);
  const existing = store.userSettingsByOwner?.[key] || {};
  return {
    ...DEFAULT_USER_SETTINGS,
    ...existing,
    voicePresets: normalizeVoicePresets(existing.voicePresets),
  };
}

function updateUserSettings(store, ownerKey, patch = {}) {
  const key = String(ownerKey || 'guest').slice(0, 80);
  if (!store.userSettingsByOwner || typeof store.userSettingsByOwner !== 'object') {
    store.userSettingsByOwner = {};
  }
  const cur = getUserSettings(store, key);
  const next = {
    ...cur,
    language: ['pt-BR', 'en-US', 'es-ES', 'ja-JP', 'fr-FR', 'de-DE'].includes(patch.language) ? patch.language : cur.language,
    fontSize: ['small', 'medium', 'large'].includes(patch.fontSize) ? patch.fontSize : cur.fontSize,
    enterToSend: typeof patch.enterToSend === 'boolean' ? patch.enterToSend : cur.enterToSend,
    pureMode: typeof patch.pureMode === 'boolean' ? patch.pureMode : cur.pureMode,
    parentalControl: typeof patch.parentalControl === 'boolean' ? patch.parentalControl : cur.parentalControl,
    personaName: typeof patch.personaName === 'string' ? Accounts.sanitizeText(patch.personaName, 48) : cur.personaName,
    personaBio: typeof patch.personaBio === 'string' ? Accounts.sanitizeMultilineText(patch.personaBio, 1000) : cur.personaBio,
    personaAppearance: typeof patch.personaAppearance === 'string' ? Accounts.sanitizeText(patch.personaAppearance, 220) : cur.personaAppearance,
    voicePresets: Array.isArray(patch.voicePresets) ? normalizeVoicePresets(patch.voicePresets) : cur.voicePresets,
    theme: ['nexus-cyan', 'violet-dusk', 'slate-dark', 'light'].includes(patch.theme) ? patch.theme : (cur.theme || 'violet-dusk'),
    bio: typeof patch.bio === 'string' ? Accounts.sanitizeMultilineText(patch.bio, 1000) : (cur.bio || ''),
    gender: typeof patch.gender === 'string' ? Accounts.sanitizeText(patch.gender, 32) : (cur.gender || ''),
    publicGender: typeof patch.publicGender === 'boolean' ? patch.publicGender : (cur.publicGender !== false),
    displayName: typeof patch.displayName === 'string' ? Accounts.sanitizeText(patch.displayName, 25) : (cur.displayName || ''),
    avatarUrl: patch.avatarUrl === '' ? '' : (isSafeKlyraImageUrl(patch.avatarUrl) ? String(patch.avatarUrl).trim() : (cur.avatarUrl || '')),
    birthDate: typeof patch.birthDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(patch.birthDate) ? patch.birthDate : (cur.birthDate || ''),
    systemFontSize: typeof patch.systemFontSize === 'boolean' ? patch.systemFontSize : Boolean(cur.systemFontSize),
    autoVoicePlay: typeof patch.autoVoicePlay === 'boolean' ? patch.autoVoicePlay : Boolean(cur.autoVoicePlay),
    pushNotifications: typeof patch.pushNotifications === 'boolean' ? patch.pushNotifications : (cur.pushNotifications !== false),
    nexusEmotionLearning: typeof patch.neroEmotionLearning === 'boolean'
      ? patch.neroEmotionLearning
      : (typeof patch.nexusEmotionLearning === 'boolean' ? patch.nexusEmotionLearning : (cur.nexusEmotionLearning !== false)),
    neroEmotionLearning: typeof patch.neroEmotionLearning === 'boolean'
      ? patch.neroEmotionLearning
      : (typeof patch.nexusEmotionLearning === 'boolean' ? patch.nexusEmotionLearning : (cur.neroEmotionLearning !== false && cur.nexusEmotionLearning !== false)),
    personas: Array.isArray(patch.personas)
      ? patch.personas.slice(0, 12).map((p) => ({
          id: Accounts.sanitizeText(p?.id || '', 40),
          name: Accounts.sanitizeText(p?.name || '', 40),
          gender: Accounts.sanitizeText(p?.gender || '', 24),
          avatarUrl: isSafeKlyraImageUrl(p?.avatarUrl) ? String(p.avatarUrl).trim() : '',
          traits: Accounts.sanitizeText(p?.traits || '', 360),
          isDefault: Boolean(p?.isDefault),
          updatedAt: Number(p?.updatedAt) || Date.now(),
        })).filter((p) => p.name)
      : (Array.isArray(cur.personas) ? cur.personas : []),
    bannerUrl: patch.bannerUrl === '' ? '' : (isSafeKlyraImageUrl(patch.bannerUrl) ? String(patch.bannerUrl).trim() : (cur.bannerUrl || '')),
    preferredCategories: Array.isArray(patch.preferredCategories)
      ? patch.preferredCategories.slice(0, 8).map((c) => Accounts.sanitizeText(c, 32)).filter(Boolean)
      : (cur.preferredCategories || []),
    socials: patch.socials && typeof patch.socials === 'object' ? patch.socials : (cur.socials || {}),
    chatCustomization: patch.chatCustomization && typeof patch.chatCustomization === 'object'
      ? {
          animateBg: typeof patch.chatCustomization.animateBg === 'boolean' ? patch.chatCustomization.animateBg : true,
          fullscreen: typeof patch.chatCustomization.fullscreen === 'boolean' ? patch.chatCustomization.fullscreen : true,
          sceneOpacity: Math.max(0.2, Math.min(1, Number(patch.chatCustomization.sceneOpacity ?? 1))),
          bubbleOpacity: Math.max(0.5, Math.min(1, Number(patch.chatCustomization.bubbleOpacity ?? 0.94))),
          chatStyle: patch.chatCustomization.chatStyle === 'classic' ? 'classic' : 'adaptive',
          bubbleTheme: Accounts.sanitizeText(patch.chatCustomization.bubbleTheme || 'default', 24),
        }
      : (cur.chatCustomization || DEFAULT_USER_SETTINGS.chatCustomization),
  };
  if (next.parentalControl || next.pureMode) {
    next.communityTier = 'teen_sfw';
  }
  store.userSettingsByOwner[key] = next;
  return next;
}

function toggleCreatorSubscription(store, ownerKey, creatorHandle) {
  const key = String(ownerKey || 'guest').slice(0, 80);
  const handle = Accounts.sanitizeText(creatorHandle, 48);
  if (!handle) {
    const err = new Error('Criador inválido.');
    err.statusCode = 400;
    throw err;
  }
  if (!store.subscriptionsByOwner || typeof store.subscriptionsByOwner !== 'object') {
    store.subscriptionsByOwner = {};
  }
  const cur = Array.isArray(store.subscriptionsByOwner[key]) ? store.subscriptionsByOwner[key] : [];
  const exists = cur.some((h) => h.toLowerCase() === handle.toLowerCase());
  const next = exists ? cur.filter((h) => h.toLowerCase() !== handle.toLowerCase()) : [...cur, handle];
  store.subscriptionsByOwner[key] = next;
  return { subscribed: !exists, subscriptions: next };
}

function toggleBlockCharacter(store, ownerKey, characterId) {
  const key = String(ownerKey || 'guest').slice(0, 80);
  if (!store.blockedByOwner || typeof store.blockedByOwner !== 'object') {
    store.blockedByOwner = {};
  }
  const cur = Array.isArray(store.blockedByOwner[key]) ? store.blockedByOwner[key] : [];
  const exists = cur.includes(characterId);
  const next = exists ? cur.filter((id) => id !== characterId) : [...cur, characterId];
  store.blockedByOwner[key] = next;
  return { blocked: !exists, blockedIds: next };
}

function addCharacterComment(store, characterId, ownerKey, actorUser, text) {
  const char = store.characters.find((c) => c.id === characterId);
  if (!char) {
    const err = new Error('Personagem não encontrado.');
    err.statusCode = 404;
    throw err;
  }
  const clean = Accounts.sanitizeMultilineText(text, 420);
  if (!clean || clean.length < 2) {
    const err = new Error('Escreva um comentário antes de enviar.');
    err.statusCode = 400;
    throw err;
  }
  if (!store.commentsByChar || typeof store.commentsByChar !== 'object') {
    store.commentsByChar = {};
  }
  const list = Array.isArray(store.commentsByChar[characterId]) ? store.commentsByChar[characterId] : [];
  const comment = {
    id: `cmt_${crypto.randomBytes(5).toString('hex')}`,
    ownerKey: String(ownerKey || 'guest').slice(0, 80),
    authorName: Accounts.sanitizeText(actorUser?.displayName || actorUser?.username || 'Visitante Klyra', 40),
    authorHandle: actorUser?.username ? `@${actorUser.username}` : '@visitante',
    text: clean,
    likesCount: 0,
    likedBy: [],
    creatorHeart: Boolean(isCreatorGlobalRulesAuthorized(actorUser)),
    createdAt: Date.now(),
  };
  store.commentsByChar[characterId] = [comment, ...list].slice(0, 80);
  return store.commentsByChar[characterId];
}

function toggleCommentLike(store, characterId, commentId, ownerKey) {
  const list = Array.isArray(store.commentsByChar?.[characterId]) ? store.commentsByChar[characterId] : [];
  const comment = list.find((c) => c.id === commentId);
  if (!comment) {
    const err = new Error('Comentário não encontrado.');
    err.statusCode = 404;
    throw err;
  }
  const key = String(ownerKey || 'guest').slice(0, 80);
  const likedBy = Array.isArray(comment.likedBy) ? comment.likedBy : [];
  const exists = likedBy.includes(key);
  comment.likedBy = exists ? likedBy.filter((k) => k !== key) : [...likedBy, key];
  comment.likesCount = comment.likedBy.length;
  return list;
}

function deleteCharacterComment(store, characterId, commentId, ownerKey, actorUser) {
  const list = Array.isArray(store.commentsByChar?.[characterId]) ? store.commentsByChar[characterId] : [];
  const idx = list.findIndex((c) => c.id === commentId);
  if (idx === -1) {
    const err = new Error('Comentário não encontrado.');
    err.statusCode = 404;
    throw err;
  }
  const isOwner = list[idx].ownerKey === String(ownerKey || 'guest').slice(0, 80);
  if (!isOwner && !isCreatorGlobalRulesAuthorized(actorUser)) {
    const err = new Error('Você não tem permissão para remover este comentário.');
    err.statusCode = 403;
    throw err;
  }
  list.splice(idx, 1);
  store.commentsByChar[characterId] = list;
  return list;
}

function addCharacterReport(store, characterId, ownerKey, reason, details) {
  const cleanReason = Accounts.sanitizeText(reason || 'Conteúdo / Bug', 60);
  const cleanDetails = Accounts.sanitizeMultilineText(details || '', 600);
  if (!store.reports) store.reports = [];
  const entry = {
    id: `rep_${crypto.randomBytes(4).toString('hex')}`,
    characterId: String(characterId || '').slice(0, 64),
    ownerKey: String(ownerKey || 'guest').slice(0, 80),
    reason: cleanReason,
    details: cleanDetails,
    createdAt: Date.now(),
  };
  store.reports.unshift(entry);
  store.reports = store.reports.slice(0, 200);
  return entry;
}

function calculateAgeFromBirthDate(birthDateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthDateStr || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const now = new Date();
  if (year < 1900 || year > now.getUTCFullYear() || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (dob.getUTCFullYear() !== year || dob.getUTCMonth() !== month - 1 || dob.getUTCDate() !== day) return null;
  let age = now.getUTCFullYear() - year;
  const md = (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
  const bd = month * 100 + day;
  if (md < bd) age -= 1;
  return age;
}

function verifyUserAge(store, ownerKey, { birthDate, preferredCategories = [], acceptedTerms = false } = {}) {
  if (!acceptedTerms) {
    const err = new Error('Confirme que leu e aceitou os Termos de Uso e a Política de Conteúdo.');
    err.statusCode = 400;
    throw err;
  }
  const age = calculateAgeFromBirthDate(birthDate);
  if (age === null || age < 13) {
    const err = new Error('Informe uma data de nascimento válida (idade mínima: 13 anos).');
    err.statusCode = 400;
    throw err;
  }
  const now = Date.now();
  const isAdult = age >= 18;
  const key = String(ownerKey || 'guest').slice(0, 80);
  const cur = getUserSettings(store, key);
  const effectiveAdult = isAdult && !cur.ageContested;
  const next = {
    ...cur,
    birthDate: String(birthDate).trim(),
    ageVerifiedAt: now,
    ageUpdatedAt: now,
    ageRevalidateAfter: now + (90 * 24 * 60 * 60 * 1000),
    ageContested: Boolean(cur.ageContested),
    isAdultVerified: effectiveAdult,
    communityTier: effectiveAdult ? 'adult_18' : 'teen_sfw',
    parentalControl: effectiveAdult ? cur.parentalControl : true,
    pureMode: effectiveAdult ? cur.pureMode : true,
    preferredCategories: Array.isArray(preferredCategories)
      ? preferredCategories.slice(0, 6).map((c) => Accounts.sanitizeText(c, 32)).filter(Boolean)
      : cur.preferredCategories,
  };
  if (!store.userSettingsByOwner) store.userSettingsByOwner = {};
  store.userSettingsByOwner[key] = next;
  return { settings: next, age, isAdult: effectiveAdult };
}

function upsertStory(store, payload, actorUser) {
  if (!actorUser?.id) {
    const err = new Error('Entre em sua conta para criar ou editar histórias.');
    err.statusCode = 401;
    throw err;
  }
  const title = Accounts.sanitizeText(payload?.title, 80);
  if (!title || title.length < 3) {
    const err = new Error('Informe o título da história (mínimo 3 caracteres).');
    err.statusCode = 400;
    throw err;
  }
  const now = Date.now();
  const chapters = Array.isArray(payload?.chapters)
    ? payload.chapters.slice(0, 50).map((ch, idx) => ({
        id: Accounts.sanitizeText(ch?.id || `chap_${idx + 1}_${crypto.randomBytes(2).toString('hex')}`, 48),
        title: Accounts.sanitizeText(ch?.title || `Capítulo ${idx + 1}`, 80),
        content: Accounts.sanitizeMultilineText(ch?.content || '', 12000),
        objectives: Accounts.sanitizeText(ch?.objectives || '', 400),
      }))
    : [];
  const doc = {
    id: payload?.id ? String(payload.id).trim() : `story_${crypto.randomBytes(5).toString('hex')}`,
    title,
    coverUrl: isSafeKlyraImageUrl(payload?.coverUrl) ? String(payload.coverUrl).trim() : '',
    description: Accounts.sanitizeMultilineText(payload?.description || '', 1500),
    world: Accounts.sanitizeText(payload?.world || '', 120),
    scenario: Accounts.sanitizeMultilineText(payload?.scenario || '', 4000),
    initialSituation: Accounts.sanitizeMultilineText(payload?.initialSituation || '', 2000),
    objectives: Accounts.sanitizeMultilineText(payload?.objectives || '', 1000),
    relationships: Accounts.sanitizeMultilineText(payload?.relationships || '', 2000),
    characterIds: Array.isArray(payload?.characterIds) ? payload.characterIds.slice(0, 12).map((x) => Accounts.sanitizeText(x, 64)) : [],
    chapters,
    nsfw: Boolean(payload?.nsfw),
    visibility: payload?.visibility === 'private' ? 'private' : 'public',
    creatorId: actorUser.id,
    creatorName: Accounts.sanitizeText(actorUser.displayName || actorUser.username || 'Criador', 48),
    creatorHandle: `@${Accounts.normalizeUsername(actorUser.username || 'user') || 'user'}`,
    updatedAt: now,
  };
  if (!Array.isArray(store.stories)) store.stories = [];
  const idx = store.stories.findIndex((s) => s.id === doc.id);
  if (idx >= 0) {
    const existing = store.stories[idx];
    if (existing.creatorId !== actorUser.id && !isCreatorGlobalRulesAuthorized(actorUser)) {
      const err = new Error('Sem permissão para editar esta história.');
      err.statusCode = 403;
      throw err;
    }
    store.stories[idx] = { ...existing, ...doc, createdAt: existing.createdAt || now };
    return store.stories[idx];
  }
  doc.createdAt = now;
  store.stories.unshift(doc);
  return doc;
}

function deleteStory(store, storyId, actorUser) {
  if (!actorUser?.id) {
    const err = new Error('Autenticação necessária.');
    err.statusCode = 401;
    throw err;
  }
  const idx = (store.stories || []).findIndex((s) => s.id === storyId);
  if (idx < 0) {
    const err = new Error('História não encontrada.');
    err.statusCode = 404;
    throw err;
  }
  if (store.stories[idx].creatorId !== actorUser.id && !isCreatorGlobalRulesAuthorized(actorUser)) {
    const err = new Error('Sem permissão para excluir esta história.');
    err.statusCode = 403;
    throw err;
  }
  const [removed] = store.stories.splice(idx, 1);
  return removed;
}

function upsertLorebook(store, payload, actorUser) {
  if (!actorUser?.id) {
    const err = new Error('Entre em sua conta para criar ou editar Lorebooks.');
    err.statusCode = 401;
    throw err;
  }
  const title = Accounts.sanitizeText(payload?.title, 80);
  if (!title || title.length < 3) {
    const err = new Error('Informe o título do Lorebook (mínimo 3 caracteres).');
    err.statusCode = 400;
    throw err;
  }
  const now = Date.now();
  const entries = Array.isArray(payload?.entries)
    ? payload.entries.slice(0, 80).map((e, i) => ({
        id: Accounts.sanitizeText(e?.id || `entry_${i + 1}_${crypto.randomBytes(2).toString('hex')}`, 48),
        title: Accounts.sanitizeText(e?.title || `Entrada ${i + 1}`, 80),
        content: Accounts.sanitizeMultilineText(e?.content || '', 2500),
        description: Accounts.sanitizeText(e?.description || '', 240),
        keywords: normalizeTagList(e?.keywords),
        altKeywords: normalizeTagList(e?.altKeywords),
        priority: Math.max(0, Math.min(1000, Number(e?.priority ?? 100))),
        enabled: e?.enabled !== false,
      })).filter((e) => e.title && e.content)
    : [];
  const doc = {
    id: payload?.id ? String(payload.id).trim() : `lore_${crypto.randomBytes(5).toString('hex')}`,
    title,
    description: Accounts.sanitizeMultilineText(payload?.description || '', 600),
    world: Accounts.sanitizeText(payload?.world || '', 120),
    characterIds: Array.isArray(payload?.characterIds) ? payload.characterIds.slice(0, 20).map((x) => Accounts.sanitizeText(x, 64)) : [],
    entries,
    visibility: payload?.visibility === 'private' ? 'private' : 'public',
    creatorId: actorUser.id,
    creatorName: Accounts.sanitizeText(actorUser.displayName || actorUser.username || 'Criador', 48),
    creatorHandle: `@${Accounts.normalizeUsername(actorUser.username || 'user') || 'user'}`,
    updatedAt: now,
  };
  if (!Array.isArray(store.lorebooks)) store.lorebooks = [];
  const idx = store.lorebooks.findIndex((l) => l.id === doc.id);
  if (idx >= 0) {
    const existing = store.lorebooks[idx];
    if (existing.creatorId !== actorUser.id && !isCreatorGlobalRulesAuthorized(actorUser)) {
      const err = new Error('Sem permissão para editar este Lorebook.');
      err.statusCode = 403;
      throw err;
    }
    store.lorebooks[idx] = { ...existing, ...doc, createdAt: existing.createdAt || now };
    return store.lorebooks[idx];
  }
  doc.createdAt = now;
  store.lorebooks.unshift(doc);
  return doc;
}

function deleteLorebook(store, lorebookId, actorUser) {
  if (!actorUser?.id) {
    const err = new Error('Autenticação necessária.');
    err.statusCode = 401;
    throw err;
  }
  const idx = (store.lorebooks || []).findIndex((l) => l.id === lorebookId);
  if (idx < 0) {
    const err = new Error('Lorebook não encontrado.');
    err.statusCode = 404;
    throw err;
  }
  if (store.lorebooks[idx].creatorId !== actorUser.id && !isCreatorGlobalRulesAuthorized(actorUser)) {
    const err = new Error('Sem permissão para excluir este Lorebook.');
    err.statusCode = 403;
    throw err;
  }
  const [removed] = store.lorebooks.splice(idx, 1);
  return removed;
}

function matchLorebookEntries(lorebooks, linkedIds, text, { maxEntries = 6, maxChars = 2400 } = {}) {
  const haystack = normalizeSearchFold(text || '');
  if (!haystack) return [];
  const idSet = new Set(Array.isArray(linkedIds) ? linkedIds : []);
  const seen = new Set();
  const hits = [];
  for (const lb of Array.isArray(lorebooks) ? lorebooks : []) {
    if (!lb || (idSet.size > 0 && !idSet.has(lb.id))) continue;
    for (const entry of Array.isArray(lb.entries) ? lb.entries : []) {
      if (!entry || entry.enabled === false || seen.has(entry.id)) continue;
      const kws = [...(entry.keywords || []), ...(entry.altKeywords || [])]
        .map((k) => normalizeSearchFold(k))
        .filter((k) => k.length >= 2);
      if (kws.some((kw) => haystack.includes(kw))) {
        seen.add(entry.id);
        hits.push({ ...entry, lorebookTitle: lb.title });
      }
    }
  }
  hits.sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0));
  const selected = [];
  let used = 0;
  for (const h of hits) {
    if (selected.length >= maxEntries) break;
    const len = String(h.content || '').length;
    if (used + len > maxChars && selected.length > 0) continue;
    selected.push(h);
    used += len;
  }
  return selected;
}

function upsertEvent(store, payload, actorUser) {
  requireCreatorAdmin(actorUser);
  const title = Accounts.sanitizeText(payload?.title, 80);
  if (!title) {
    const err = new Error('Informe o título do evento.');
    err.statusCode = 400;
    throw err;
  }
  const now = Date.now();
  const ev = {
    id: payload?.id ? String(payload.id).trim() : `evt_${crypto.randomBytes(4).toString('hex')}`,
    title,
    description: Accounts.sanitizeMultilineText(payload?.description || '', 800),
    coverUrl: isSafeKlyraImageUrl(payload?.coverUrl) ? String(payload.coverUrl).trim() : '',
    startAt: Number(payload?.startAt || now),
    endAt: Number(payload?.endAt || now + 14 * 86_400_000),
    status: payload?.status === 'ended' ? 'ended' : 'active',
    ctaLabel: Accounts.sanitizeText(payload?.ctaLabel || 'Ver evento', 32),
    targetRoute: Accounts.sanitizeText(payload?.targetRoute || 'discover', 48),
    themeColor: sanitizeHexColor(payload?.themeColor, '#22d3ee'),
    featuredInFeed: Boolean(payload?.featuredInFeed !== false),
    createdAt: now,
  };
  if (!Array.isArray(store.events)) store.events = [];
  const idx = store.events.findIndex((e) => e.id === ev.id);
  if (idx >= 0) {
    store.events[idx] = { ...store.events[idx], ...ev, createdAt: store.events[idx].createdAt || now };
    return store.events[idx];
  }
  store.events.unshift(ev);
  return ev;
}

function deleteEvent(store, eventId, actorUser) {
  requireCreatorAdmin(actorUser);
  const idx = (store.events || []).findIndex((e) => e.id === eventId);
  if (idx < 0) return null;
  const [removed] = store.events.splice(idx, 1);
  return removed;
}

function pushNotification(store, ownerKey, { category = 'system', title, body, route = 'discover' } = {}) {
  const key = String(ownerKey || 'guest').slice(0, 80);
  if (!store.notificationsByOwner) store.notificationsByOwner = {};
  if (!Array.isArray(store.notificationsByOwner[key])) store.notificationsByOwner[key] = [];
  const notif = {
    id: `ntf_${crypto.randomBytes(4).toString('hex')}`,
    category: ['news', 'character', 'update', 'comment', 'follow', 'event', 'system'].includes(category) ? category : 'system',
    title: Accounts.sanitizeText(title || 'Aviso KlyraTalk', 80),
    body: Accounts.sanitizeText(body || '', 320),
    route: Accounts.sanitizeText(route || 'discover', 64),
    read: false,
    createdAt: Date.now(),
  };
  store.notificationsByOwner[key].unshift(notif);
  store.notificationsByOwner[key] = store.notificationsByOwner[key].slice(0, 80);
  return notif;
}

function recordUsage(store, ownerKey, { model = '', provider = '', operation = 'chat', tokensApprox = 0 } = {}) {
  const key = String(ownerKey || 'guest').slice(0, 80);
  if (!store.usageRecordsByOwner) store.usageRecordsByOwner = {};
  if (!Array.isArray(store.usageRecordsByOwner[key])) store.usageRecordsByOwner[key] = [];
  const rec = {
    id: `usg_${crypto.randomBytes(4).toString('hex')}`,
    model: Accounts.sanitizeText(model, 80),
    provider: Accounts.sanitizeText(provider, 48),
    operation: Accounts.sanitizeText(operation, 32),
    tokensApprox: Math.max(0, Math.round(Number(tokensApprox || 0))),
    createdAt: Date.now(),
  };
  store.usageRecordsByOwner[key].unshift(rec);
  store.usageRecordsByOwner[key] = store.usageRecordsByOwner[key].slice(0, 120);
  return rec;
}

function getUsageSummary(store, ownerKey) {
  const key = String(ownerKey || 'guest').slice(0, 80);
  const records = Array.isArray(store.usageRecordsByOwner?.[key]) ? store.usageRecordsByOwner[key] : [];
  const now = Date.now();
  const dayAgo = now - 86_400_000;
  const monthAgo = now - 30 * 86_400_000;
  const todayRecords = records.filter((r) => (r.createdAt || 0) >= dayAgo);
  const monthRecords = records.filter((r) => (r.createdAt || 0) >= monthAgo);
  const byModel = {};
  for (const r of monthRecords) {
    const k = r.model || r.provider || 'desconhecido';
    byModel[k] = (byModel[k] || 0) + 1;
  }
  return {
    totalRequests: records.length,
    requestsToday: todayRecords.length,
    requestsMonth: monthRecords.length,
    tokensApproxMonth: monthRecords.reduce((s, r) => s + Number(r.tokensApprox || 0), 0),
    dailySoftLimit: 120,
    monthlySoftLimit: 2000,
    byModel,
    recent: records.slice(0, 25),
    checkIn: store.dailyCheckInByOwner?.[key] || { streak: 0, lastCheckInDate: '', totalCheckIns: 0, bonusPoints: 0, inviteCode: '' },
  };
}

function performDailyCheckIn(store, ownerKey) {
  const key = String(ownerKey || 'guest').slice(0, 80);
  if (!store.dailyCheckInByOwner) store.dailyCheckInByOwner = {};
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const cur = store.dailyCheckInByOwner[key] || {
    streak: 0,
    lastCheckInDate: '',
    totalCheckIns: 0,
    bonusPoints: 0,
    inviteCode: `KLYRA-${crypto.createHash('sha1').update(key).digest('hex').slice(0, 6).toUpperCase()}`,
  };
  if (cur.lastCheckInDate === today) {
    return { alreadyCheckedIn: true, checkIn: cur, reward: 0 };
  }
  const streak = cur.lastCheckInDate === yesterday ? Math.min(365, cur.streak + 1) : 1;
  const rewardTable = [50, 80, 100, 70, 70, 70, 120];
  const reward = rewardTable[(streak - 1) % rewardTable.length];
  const updated = {
    ...cur,
    streak,
    lastCheckInDate: today,
    totalCheckIns: cur.totalCheckIns + 1,
    bonusPoints: (cur.bonusPoints || 0) + reward,
  };
  store.dailyCheckInByOwner[key] = updated;
  return { alreadyCheckedIn: false, checkIn: updated, reward };
}

function computeCharacterRankings(characters, store, { period = 'weekly', includeNsfw = false } = {}) {
  const now = Date.now();
  const windowMs = period === 'weekly' ? 7 * 86_400_000 : period === 'monthly' ? 30 * 86_400_000 : 3 * 86_400_000;
  const list = filterCharacters(characters, { includeNsfw, category: 'Popular' })
    .filter((c) => c.visibility !== 'private');
  const scored = list.map((c) => {
    const commentsCount = Array.isArray(store.commentsByChar?.[c.id]) ? store.commentsByChar[c.id].length : 0;
    const baseScore = (Number(c.chatCount || 0) * 1.0)
      + (Number(c.favoriteCount || 0) * 4.0)
      + (commentsCount * 3.0)
      + (Number(c.viewCount || 0) * 0.5);
    const recentBoost = ((now - Number(c.updatedAt || 0)) <= windowMs && baseScore > 0) ? 1.15 : 1.0;
    return {
      ...c,
      commentsCount,
      score: Number((baseScore * recentBoost).toFixed(2)),
    };
  });
  scored.sort((a, b) => (b.score - a.score) || (Number(b.createdAt || 0) - Number(a.createdAt || 0)));
  return scored.slice(0, 20).map((item, idx) => ({ ...item, rank: idx + 1 }));
}

function computeCreatorRankings(characters, store, { period = 'weekly', includeNsfw = false } = {}) {
  const visibleChars = filterCharacters(characters, { includeNsfw, category: 'Popular' })
    .filter((c) => c.visibility !== 'private');
  const map = new Map();
  const followerCounts = new Map();
  for (const subs of Object.values(store.subscriptionsByOwner || {})) {
    if (!Array.isArray(subs)) continue;
    for (const h of subs) {
      const k = String(h || '').toLowerCase();
      followerCounts.set(k, (followerCounts.get(k) || 0) + 1);
    }
  }
  for (const c of visibleChars) {
    const handle = String(c.creatorHandle || '@criador').toLowerCase();
    const cur = map.get(handle) || {
      handle: c.creatorHandle || '@criador',
      name: c.creatorName || 'Criador',
      creatorId: c.creatorId || handle,
      avatarUrl: c.avatarUrl || '',
      score: 0,
      followers: followerCounts.get(handle) || 0,
      totalChats: 0,
      totalFavorites: 0,
      newestAt: 0,
      characters: [],
    };
    const commentsCount = Array.isArray(store.commentsByChar?.[c.id]) ? store.commentsByChar[c.id].length : 0;
    const itemScore = (Number(c.chatCount || 0) * 1.0)
      + (Number(c.favoriteCount || 0) * 4.0)
      + (commentsCount * 3.0)
      + (Number(c.viewCount || 0) * 0.5);
    cur.score += itemScore;
    cur.totalChats += Number(c.chatCount || 0);
    cur.totalFavorites += Number(c.favoriteCount || 0);
    cur.newestAt = Math.max(cur.newestAt, Number(c.createdAt || 0));
    cur.characters.push({ id: c.id, name: c.name, avatarUrl: c.avatarUrl, category: c.category });
    map.set(handle, cur);
  }
  let creators = Array.from(map.values()).map((cr) => ({
    ...cr,
    score: Number((cr.score + cr.followers * 2).toFixed(2)),
    characters: cr.characters.slice(0, 4),
  }));
  if (period === 'new') {
    creators.sort((a, b) => (b.newestAt - a.newestAt) || (b.score - a.score));
  } else {
    creators.sort((a, b) => (b.score - a.score) || (b.followers - a.followers));
  }
  return creators.slice(0, 20).map((item, idx) => ({ ...item, rank: idx + 1 }));
}

function parseImportedCharacterCard(rawJson) {
  const src = rawJson?.data && typeof rawJson.data === 'object' ? rawJson.data : rawJson;
  if (!src || typeof src !== 'object') {
    throw new Error('Arquivo JSON inválido para cartão de personagem.');
  }
  const name = Accounts.sanitizeText(src.name || '', 48);
  const shortDescription = Accounts.sanitizeText(src.shortDescription || src.description || '', 280);
  const persona = Accounts.sanitizeMultilineText(src.persona || src.personality || src.system_prompt || src.description || '', 10000);
  const scenario = Accounts.sanitizeMultilineText(src.scenario || '', 10000);
  const greeting = Accounts.sanitizeMultilineText(src.greeting || src.first_mes || '', 30000);
  const alt = Array.isArray(src.greetings) ? src.greetings : (Array.isArray(src.alternate_greetings) ? src.alternate_greetings : []);
  const greetings = Array.from(new Set([greeting, ...alt.map((g) => Accounts.sanitizeMultilineText(g, 30000))].filter(Boolean))).slice(0, 20);
  const exampleDialogues = Accounts.sanitizeMultilineText(src.exampleDialogues || src.mes_example || '', 10000);
  const tags = normalizeTagList(src.tags);
  const missingFields = [];
  if (!name || name.length < 2) missingFields.push('name');
  if (!shortDescription || shortDescription.length < 6) missingFields.push('shortDescription');
  if (!persona || persona.length < 10) missingFields.push('persona');
  if (!greeting) missingFields.push('greeting');
  return {
    name,
    shortDescription,
    bio: Accounts.sanitizeMultilineText(src.bio || src.description || shortDescription, 12000),
    persona,
    scenario,
    greeting,
    greetings,
    exampleDialogues,
    tags,
    category: KLYRA_CATEGORIES.includes(src.category) ? src.category : 'OC',
    gender: Accounts.sanitizeText(src.gender || '', 32),
    age: src.age ?? '',
    nsfw: Boolean(src.nsfw),
    thirdPersonEnabled: Boolean(src.thirdPersonEnabled),
    missingFields,
  };
}

function exportCharacterCard(char) {
  return {
    spec: 'klyratalk_card_v1',
    spec_version: '1.0',
    data: {
      name: char.name,
      shortDescription: char.shortDescription,
      bio: char.bio || char.shortDescription,
      personality: char.persona,
      scenario: char.scenario || char.sceneIntro || '',
      first_mes: char.greeting || '',
      alternate_greetings: Array.isArray(char.greetings) ? char.greetings.slice(1) : [],
      mes_example: char.exampleDialogues || '',
      tags: Array.isArray(char.tags) ? char.tags : [],
      category: char.category,
      gender: char.gender || '',
      age: char.age ?? '',
      relationshipToUser: char.relationshipToUser || '',
      thirdPersonEnabled: Boolean(char.thirdPersonEnabled),
      creator: char.creatorName || '',
    },
  };
}

function createGroupThread(store, ownerKey, { title = '', characterIds = [], scenario = '' } = {}) {
  const key = String(ownerKey || 'guest').slice(0, 80);
  const validIds = Array.from(new Set((Array.isArray(characterIds) ? characterIds : [])
    .filter((id) => store.characters.some((c) => c.id === id)))).slice(0, 5);
  if (validIds.length < 2) {
    const err = new Error('Selecione pelo menos 2 personagens para criar uma conversa em grupo.');
    err.statusCode = 400;
    throw err;
  }
  if (!store.groupThreadsByOwner) store.groupThreadsByOwner = {};
  if (!Array.isArray(store.groupThreadsByOwner[key])) store.groupThreadsByOwner[key] = [];
  const participants = validIds.map((id) => {
    const c = store.characters.find((x) => x.id === id);
    return { id: c.id, name: c.name, avatarUrl: c.avatarUrl };
  });
  const group = {
    id: `grp_${crypto.randomBytes(5).toString('hex')}`,
    ownerKey: key,
    title: Accounts.sanitizeText(title || participants.map((p) => p.name).join(' · '), 80),
    characterIds: validIds,
    participants,
    scenario: Accounts.sanitizeMultilineText(scenario || '', 1500),
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  store.groupThreadsByOwner[key].unshift(group);
  return group;
}

function toClientOverview(store, { ownerKey = 'guest', viewerUser = null, query = '', category = 'Popular', includeNsfw = true, feed = 'explore', sortBy = '', onlyGif = false, gender = 'all', filterTags = [] } = {}) {
  const isCreatorAdmin = isCreatorGlobalRulesAuthorized(viewerUser);
  const viewerUserId = viewerUser?.id || '';
  const favIds = Array.isArray(store.favoritesByOwner[ownerKey]) ? store.favoritesByOwner[ownerKey] : [];
  const subscriptions = Array.isArray(store.subscriptionsByOwner?.[ownerKey]) ? store.subscriptionsByOwner[ownerKey] : [];
  const blockedIds = Array.isArray(store.blockedByOwner?.[ownerKey]) ? store.blockedByOwner[ownerKey] : [];
  const userSettings = getUserSettings(store, ownerKey);
  const ageAllowsAdult = Boolean(userSettings.isAdultVerified && userSettings.communityTier === 'adult_18' && !userSettings.pureMode && !userSettings.parentalControl);
  const effectiveIncludeNsfw = ageAllowsAdult ? includeNsfw : false;

  const characters = filterCharacters(store.characters, {
    query,
    category: feed === 'ranking' ? 'Trending' : category,
    sortBy,
    includeNsfw: effectiveIncludeNsfw,
    onlyGif,
    gender,
    filterTags,
    viewerUserId,
    viewerIsCreator: isCreatorAdmin,
    favoritedIds: favIds,
    excludeIds: blockedIds,
    onlyCreatorHandles: feed === 'subscriptions' ? subscriptions : null,
  });

  const threads = Object.values(store.threads || {})
    .filter((t) => t.ownerKey === ownerKey)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .map((t) => {
      const char = store.characters.find((c) => c.id === t.characterId);
      const lastMsg = t.messages?.[t.messages.length - 1] || null;
      return {
        characterId: t.characterId,
        characterName: char?.name || 'Personagem',
        avatarUrl: char?.avatarUrl || STARTER_ASSETS.akira,
        category: char?.category || 'Anime',
        nsfw: Boolean(char?.nsfw || char?.category === 'NSFW +18'),
        lastMessageText: lastMsg ? String(lastMsg.text || '').slice(0, 120) : '',
        messageCount: Array.isArray(t.messages) ? t.messages.length : 0,
        memoryCount: Array.isArray(t.memories) ? t.memories.length : 0,
        level: Number(t.level || 1),
        affectionPct: Number(t.affectionPct ?? 24),
        dayCount: Number(t.dayCount || 1),
        moodState: t.moodState || null,
        updatedAt: t.updatedAt || Date.now(),
      };
    });

  const commentsCountByChar = {};
  for (const [cid, arr] of Object.entries(store.commentsByChar || {})) {
    if (Array.isArray(arr)) commentsCountByChar[cid] = arr.length;
  }

  const notifications = Array.isArray(store.notificationsByOwner?.[ownerKey]) ? store.notificationsByOwner[ownerKey] : [];
  const unreadNotifications = notifications.filter((n) => !n.read).length;

  const visibleStories = (store.stories || []).filter((s) => (
    (s.visibility !== 'private' || (viewerUserId && s.creatorId === viewerUserId) || isCreatorAdmin)
    && (!s.nsfw || ageAllowsAdult)
  ));

  const visibleLorebooks = (store.lorebooks || []).filter((lb) => (
    lb.visibility !== 'private' || (viewerUserId && lb.creatorId === viewerUserId) || isCreatorAdmin
  ));

  const payload = {
    ok: true,
    categories: ageAllowsAdult ? KLYRA_CATEGORIES : KLYRA_CATEGORIES.filter((c) => c !== 'NSFW +18' && c !== 'Futas'),
    characters,
    favoriteIds: favIds,
    subscriptions,
    blockedIds,
    userSettings,
    commentsCountByChar,
    affectionRewards: AFFECTION_REWARDS,
    narrativeStyles: NARRATIVE_STYLES,
    threads,
    groupThreads: Array.isArray(store.groupThreadsByOwner?.[ownerKey]) ? store.groupThreadsByOwner[ownerKey] : [],
    gallery: (store.gallery || []).slice(0, 80),
    stories: visibleStories.slice(0, 60),
    lorebooks: visibleLorebooks.slice(0, 60),
    events: (store.events || []).slice(0, 30),
    bannerConfig: store.bannerConfig || DEFAULT_BANNER_CONFIG,
    communityLinks: store.communityLinks || {},
    unreadNotifications,
    usageSummary: getUsageSummary(store, ownerKey),
    rankingFormula: 'score = (conversas × 1.0) + (favoritos × 4.0) + (comentários × 3.0) + (visualizações × 0.5)',
    isCreatorAdmin,
    viewer: viewerUser
      ? {
          id: viewerUser.id,
          username: viewerUser.username,
          displayName: viewerUser.displayName,
          isCreator: isCreatorAdmin,
        }
      : null,
  };

  if (isCreatorAdmin) {
    payload.globalRules = [...(store.globalRules || [])].sort((a, b) => (b.priority || 100) - (a.priority || 100));
  }

  return payload;
}

module.exports = {
  KLYRA_CATEGORIES,
  STARTER_ASSETS,
  SEED_CHARACTERS,
  SEED_GALLERY,
  SEED_LOREBOOKS,
  SEED_EVENTS,
  DEFAULT_BANNER_CONFIG,
  DEFAULT_GLOBAL_RULES,
  DEFAULT_ORBS,
  AFFECTION_REWARDS,
  NARRATIVE_STYLES,
  DEFAULT_USER_SETTINGS,
  getKlyraStorePath,
  readKlyraStore,
  writeKlyraStore,
  isCreatorGlobalRulesAuthorized,
  isSafeKlyraImageUrl,
  normalizeTagList,
  filterCharacters,
  upsertCharacter,
  deleteCharacter,
  recordRejectedResponse,
  toggleFavorite,
  recordCharacterView,
  deriveCharacterMoodTelemetry,
  getCharacterScenarioCards,
  ensureThreadShape,
  advanceThreadProgress,
  resetThreadAffection,
  getThreadKey,
  getOrCreateThread,
  appendMessage,
  editMessageAt,
  deleteMessageAt,
  attachMediaToMessage,
  prepareRegenerateHistory,
  setThreadMemories,
  getUserSettings,
  updateUserSettings,
  calculateAgeFromBirthDate,
  verifyUserAge,
  upsertStory,
  deleteStory,
  upsertLorebook,
  deleteLorebook,
  matchLorebookEntries,
  upsertEvent,
  deleteEvent,
  pushNotification,
  recordUsage,
  getUsageSummary,
  performDailyCheckIn,
  computeCharacterRankings,
  computeCreatorRankings,
  parseImportedCharacterCard,
  exportCharacterCard,
  createGroupThread,
  toggleCreatorSubscription,
  toggleBlockCharacter,
  addCharacterComment,
  toggleCommentLike,
  deleteCharacterComment,
  addCharacterReport,
  saveGlobalRule,
  toggleGlobalRule,
  deleteGlobalRule,
  buildKlyraSystemInstruction,
  buildHachirokuSceneDataUrl,
  addGalleryItem,
  deleteGalleryItem,
  toClientOverview,
};
