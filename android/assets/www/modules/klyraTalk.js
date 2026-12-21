(function (root) {
  const CREATOR_EMAIL = 'fellipealvesdossantosreidelas@gmail.com';
  const GUEST_ID_KEY = 'klyra_guest_id';

  const STARTER_AVATAR_PRESETS = [
    { label: 'Milo Velvet (GIF +18)', url: '/public/assets/aistudio/7a87d8e695b2cb0b464f94dcdea8ca13_bc2777ca.gif' },
    { label: 'Yumi (GIF Sorriso)', url: '/public/assets/klyra/klyra_gif_smile.gif' },
    { label: 'Rina (GIF Piscada)', url: '/public/assets/klyra/klyra_gif_wink.gif' },
    { label: 'Aiko (GIF Corada)', url: '/public/assets/klyra/klyra_gif_blush.gif' },
    { label: 'Kagura (GIF Atrevida)', url: '/public/assets/klyra/klyra_gif_smug.gif' },
    { label: 'Mina (GIF Beijo)', url: '/public/assets/klyra/klyra_gif_kiss.gif' },
    { label: 'Zero-Two (GIF Anime)', url: '/public/assets/klyra/anime_gif_1.gif' },
    { label: 'Hinata Hyuga', url: '/public/assets/klyra/hinata_1_1.jpg' },
    { label: 'Makima', url: '/public/assets/klyra/makima_woman_1.jpg' },
    { label: 'Lilith (Futa)', url: '/public/assets/klyra/futa_demon_theme_1.jpg' },
    { label: 'Bridget (Trans)', url: '/public/assets/klyra/bridget_trans_1.jpg' },
    { label: 'Poison (Trans)', url: '/public/assets/klyra/poison_trans_1.jpg' },
    { label: 'Astolfo (Femboy)', url: '/public/assets/klyra/astolfo_femboy_1.jpg' },
    { label: 'Felix (Femboy)', url: '/public/assets/klyra/felix_femboy_1.jpg' },
    { label: 'Kael (Cyber)', url: '/public/assets/klyra/kael.jpg' },
    { label: 'Seraphina (Fantasia)', url: '/public/assets/klyra/seraphina.jpg' },
    { label: 'Akira (Anime)', url: '/public/assets/klyra/akira.jpg' },
    { label: 'Lyra (Romance)', url: '/public/assets/klyra/lyra.jpg' },
    { label: 'Nyx (Noir)', url: '/public/assets/klyra/nyx.jpg' },
    { label: 'Sora (OC)', url: '/public/assets/klyra/sora.jpg' },
    { label: 'Clara (Mãe +18)', url: '/public/assets/klyra/mae_protetora.jpg' },
    { label: 'Helena (Tia +18)', url: '/public/assets/klyra/tia_elegante.jpg' },
    { label: 'Yuuji (Femboy +18)', url: '/public/assets/klyra/femboy_estilo.jpg' },
    { label: 'Valéria (Futa +18)', url: '/public/assets/klyra/futanari_arcana.jpg' },
    { label: 'Morgana (Romance +18)', url: '/public/assets/klyra/romance_maduro.jpg' },
  ];

  const ORB_META = [
    { key: 'sweet', label: 'Doçura (Sweet)', color: '#fb7185' },
    { key: 'cool', label: 'Calma (Cool)', color: '#38bdf8' },
    { key: 'passion', label: 'Paixão (Passion)', color: '#f97316' },
    { key: 'otona', label: 'Maturidade (Otona)', color: '#c084fc' },
    { key: 'intelligence', label: 'Inteligência', color: '#34d399' },
    { key: 'pure', label: 'Pureza (Pure)', color: '#facc15' },
  ];

  const DEFAULT_ORBS = { sweet: 35, cool: 25, passion: 55, otona: 40, intelligence: 45, pure: 20 };

  function isGifAsset(url) {
    const s = String(url || '').trim().toLowerCase();
    return s.endsWith('.gif') || s.startsWith('data:image/gif') || /\.gif(\?|#|$)/i.test(s);
  }

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[c]);
  }

  function formatRoleplayHtml(rawText) {
    const normalized = String(rawText || '')
      .replace(/\r\n/g, '\n')
      .replace(/(\*[^*\n]+\*)\s*("[^"\n]+")/g, '$1\n\n$2')
      .replace(/("[^"\n]+")\s*(\*[^*\n]+\*)/g, '$1\n\n$2');
    const blocks = normalized
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean);

    if (blocks.length === 0) return '';

    return blocks.map((block) => {
      const escaped = esc(block);
      const withDialogue = escaped.replace(/&quot;([^&"\n]+)&quot;/g, '<span class="klyra-dialogue">"$1"</span>');
      const withItalics = withDialogue.replace(/\*([^*\n]+)\*/g, '<em class="klyra-narration">*$1*</em>');
      const isPureAction = /^\*[^*]+\*$/.test(block);
      const isPureSpeech = /^"[^"]+"$/.test(block);
      const cls = isPureAction
        ? 'klyra-rp-block is-action'
        : isPureSpeech
          ? 'klyra-rp-block is-speech'
          : 'klyra-rp-block';
      return `<p class="${cls}">${withItalics.replace(/\n/g, '<br>')}</p>`;
    }).join('');
  }

  function formatCount(n) {
    const num = Number(n || 0);
    if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    return String(num);
  }

  function formatTime(ts) {
    if (!ts) return '';
    try {
      return new Date(Number(ts)).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function formatDateShort(ts) {
    if (!ts) return '';
    try {
      return new Date(Number(ts)).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    } catch {
      return '';
    }
  }

  function getGuestId() {
    try {
      let id = localStorage.getItem(GUEST_ID_KEY);
      if (!id || id.length < 8) {
        id = `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        localStorage.setItem(GUEST_ID_KEY, id);
      }
      return id;
    } catch {
      return 'g_fallback';
    }
  }

  function buildHeaders() {
    const headers = {
      'X-Klyra-Guest-Id': getGuestId(),
    };
    try {
      const accessCode = sessionStorage.getItem('nexus-orion-access-code');
      if (accessCode) headers['X-Nexus-Access-Code'] = accessCode;
      const userToken = localStorage.getItem('nexus_user_token');
      if (userToken) headers.Authorization = `Bearer ${userToken}`;
      const creatorDev = localStorage.getItem('nexus_creator_device_token');
      if (creatorDev) headers['X-Nexus-Creator-Device'] = creatorDev;
    } catch {}
    return headers;
  }

  function appendAiInspectQuery(basePath) {
    try {
      const p = new URLSearchParams(window.location.search || '');
      if (p.has('chatgpt') || p.has('ai') || p.get('token') === 'nexus2026' || (p.get('email') || '').toLowerCase() === CREATOR_EMAIL) {
        const sep = basePath.includes('?') ? '&' : '?';
        return `${basePath}${sep}${p.toString()}`;
      }
    } catch {}
    return basePath;
  }

  async function apiGet(action, params = {}) {
    const qs = new URLSearchParams({ action, ...params }).toString();
    const url = appendAiInspectQuery(`/api/klyra?${qs}`);
    const r = await fetch(url, { headers: buildHeaders(), cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
    return data;
  }

  async function apiPost(action, payload = {}) {
    const url = appendAiInspectQuery('/api/klyra');
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildHeaders(),
      },
      body: JSON.stringify({ action, ...payload }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
    return data;
  }

  async function apiStream(action, payload = {}, { onDelta } = {}) {
    const url = appendAiInspectQuery('/api/klyra');
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        ...buildHeaders(),
      },
      body: JSON.stringify({ action, stream: true, ...payload }),
    });
    const ct = String(r.headers.get('content-type') || '');
    if (!ct.includes('text/event-stream')) {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      return data;
    }
    if (!r.body || typeof r.body.getReader !== 'function') {
      throw new Error('Streaming indisponível neste navegador.');
    }

    const reader = r.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';
    let finalDone = null;

    const processChunkLines = (chunkStr) => {
      buffer += chunkStr;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trimEnd();
        if (!line) {
          currentEvent = 'message';
          continue;
        }
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          const rawData = line.slice(5).trim();
          if (!rawData) continue;
          try {
            const parsed = JSON.parse(rawData);
            if (currentEvent === 'delta') {
              if (typeof onDelta === 'function') onDelta(parsed.delta || '', parsed.text || '');
            } else if (currentEvent === 'done') {
              finalDone = parsed;
            } else if (currentEvent === 'error') {
              throw new Error(parsed.error || 'Erro no streaming do KlyraTalk.');
            }
          } catch (err) {
            if (currentEvent === 'error') throw err;
          }
        }
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      processChunkLines(decoder.decode(value, { stream: true }));
    }
    if (buffer.trim()) processChunkLines('\n\n');
    if (!finalDone) throw new Error('Conexão encerrada antes da resposta final.');
    return finalDone;
  }

  function resizeUploadToDataUrl(file, maxSide = 960) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        return reject(new Error('Selecione um arquivo de imagem PNG, JPEG, WebP ou GIF.'));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
      if (file.type === 'image/gif' || /\.gif$/i.test(file.name || '')) {
        if (file.size > 4_200_000) {
          return reject(new Error('GIF muito grande (máximo 4.2 MB para capa animada).'));
        }
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
        return;
      }
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagem inválida.'));
        img.onload = () => {
          const ratio = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * ratio));
          const h = Math.max(1, Math.round(img.height * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  const localState = {
    tab: 'discover', // discover | chats | chat | create | gallery | profile | rules
    feedMode: 'explore', // explore | subscriptions | ranking
    sortBy: 'popular', // popular | recent | general | adult
    searchQuery: '',
    activeCategory: 'Popular',
    nsfwEnabled: true,
    categories: ['Popular', 'Trending', 'For You', 'Mulheres', 'Futas', 'Trans', 'Femboy', 'Anime', 'Fantasy', 'Romance', 'OC', 'Sci-Fi', 'Drama', 'NSFW +18'],
    characters: [],
    favoriteIds: [],
    subscriptions: [],
    blockedIds: [],
    userSettings: {
      language: 'pt-BR',
      fontSize: 'medium',
      enterToSend: true,
      pureMode: false,
      parentalControl: false,
      personaName: '',
      personaBio: '',
      personaAppearance: '',
      voicePresets: [],
    },
    criarHubTab: 'all', // all | characters | image | voice
    commentsCountByChar: {},
    affectionRewards: [],
    narrativeStyles: [],
    threads: [],
    gallery: [],
    globalRules: [],
    isCreatorAdmin: false,
    aiConfigured: false,
    activeCharacter: null,
    activeThread: null,
    activeMoodState: null,
    scenarioCards: [],
    isSubscribedActiveChar: false,
    activeCharComments: [],
    chatBusy: false,
    streamText: '',
    chatError: '',
    lastFallbackNotice: '',
    cleanScreen: false,
    cleanScreenZoom: 1,
    cleanScreenPaused: false,
    activeChatModal: null, // null | 'cards' | 'orbs' | 'styles' | 'memory' | 'settings' | 'affection' | 'guide' | 'media_picker' | 'confirm_continue' | 'report'
    memoryTab: 'slots', // slots | bond | sheets
    mediaTargetMsgId: null,
    orbsDraft: { ...DEFAULT_ORBS },
    editingMsgId: null,
    profileModal: null, // { character, scenarioCards, comments, isSubscribed, isBlocked, creatorCharacters }
    editingCharacterId: null,
    draftForm: {
      name: '',
      category: 'Mulheres',
      nsfw: false,
      tags: '',
      relationshipToUser: '',
      sceneIntro: '',
      bio: '',
      shortDescription: '',
      persona: '',
      greeting: '',
      avatarUrl: STARTER_AVATAR_PRESETS[0].url,
      visibility: 'public',
    },
    editingRuleId: null,
    ruleForm: {
      title: '',
      priority: 100,
      directive: '',
      enabled: true,
    },
    confirmDeleteRuleId: null,
    lightboxItem: null,
    galleryFilterChar: 'all',
    loading: false,
    loadError: '',
  };

  let hostEl = null;
  let hostCtx = {};
  let searchDebounceTimer = null;

  function isCreatorUiAllowed() {
    const email = String(hostCtx?.user?.email || '').trim().toLowerCase();
    return Boolean(localState.isCreatorAdmin && hostCtx?.user?.isCreator && email === CREATOR_EMAIL);
  }

  function isOwnedByCurrentViewer(char) {
    if (!char) return false;
    if (isCreatorUiAllowed()) return true;
    return Boolean(hostCtx?.user?.id && char.creatorId === hostCtx.user.id);
  }

  function notify(msg) {
    if (typeof hostCtx?.showToast === 'function') hostCtx.showToast(msg);
  }

  function speakIfAllowed(text, force = false) {
    const thread = localState.activeThread;
    if (!force && !thread?.autoVoice) return;
    if (!text || typeof root.NexusSpeakText !== 'function') return;
    const preset = (localState.userSettings?.voicePresets || []).find((p) => p.id === thread?.voicePresetId) || null;
    root.NexusUnlockAudio?.();
    root.NexusSpeakText(text, {
      forceSpeak: true,
      voiceMode: preset?.engine || thread?.voiceModelMode || undefined,
      rate: preset?.speed || undefined,
    });
  }

  async function loadOverview() {
    localState.loading = true;
    localState.loadError = '';
    try {
      const data = await apiGet('overview', {
        q: localState.searchQuery,
        category: localState.activeCategory,
        nsfw: localState.nsfwEnabled ? '1' : '0',
        feed: localState.feedMode,
        sort: localState.sortBy,
      });
      localState.categories = Array.isArray(data.categories) ? data.categories : localState.categories;
      localState.characters = Array.isArray(data.characters) ? data.characters : [];
      localState.favoriteIds = Array.isArray(data.favoriteIds) ? data.favoriteIds : [];
      localState.subscriptions = Array.isArray(data.subscriptions) ? data.subscriptions : [];
      localState.blockedIds = Array.isArray(data.blockedIds) ? data.blockedIds : [];
      if (data.userSettings) localState.userSettings = data.userSettings;
      if (data.commentsCountByChar) localState.commentsCountByChar = data.commentsCountByChar;
      if (Array.isArray(data.affectionRewards)) localState.affectionRewards = data.affectionRewards;
      if (Array.isArray(data.narrativeStyles)) localState.narrativeStyles = data.narrativeStyles;
      localState.threads = Array.isArray(data.threads) ? data.threads : [];
      localState.gallery = Array.isArray(data.gallery) ? data.gallery : [];
      localState.isCreatorAdmin = Boolean(data.isCreatorAdmin);
      localState.aiConfigured = Boolean(data.aiConfigured);
      localState.globalRules = (isCreatorUiAllowed() && Array.isArray(data.globalRules)) ? data.globalRules : [];
      if (localState.tab === 'rules' && !isCreatorUiAllowed()) {
        localState.tab = 'discover';
      }
    } catch (err) {
      localState.loadError = err.message || 'Erro ao carregar KlyraTalk.';
    } finally {
      localState.loading = false;
      render();
    }
  }

  async function openCharacterProfile(characterId) {
    try {
      const data = await apiGet('character_profile', { characterId });
      localState.profileModal = data;
      render();
    } catch (err) {
      notify(err.message);
    }
  }

  async function openCharacterChat(characterId) {
    localState.chatError = '';
    localState.editingMsgId = null;
    localState.activeChatModal = null;
    localState.profileModal = null;
    localState.cleanScreen = false;
    localState.cleanScreenZoom = 1;
    localState.cleanScreenPaused = false;
    localState.streamText = '';
    try {
      const data = await apiGet('thread', { characterId });
      localState.activeCharacter = data.character;
      localState.activeThread = data.thread;
      localState.activeMoodState = data.moodState || data.thread?.moodState || null;
      localState.scenarioCards = Array.isArray(data.scenarioCards) ? data.scenarioCards : [];
      if (Array.isArray(data.affectionRewards)) localState.affectionRewards = data.affectionRewards;
      if (Array.isArray(data.narrativeStyles)) localState.narrativeStyles = data.narrativeStyles;
      localState.isSubscribedActiveChar = Boolean(data.isSubscribed);
      localState.activeCharComments = Array.isArray(data.comments) ? data.comments : [];
      localState.orbsDraft = { ...DEFAULT_ORBS, ...(data.thread?.orbs || {}) };
      localState.aiConfigured = Boolean(data.aiConfigured);
      if (data.character) {
        const idx = localState.characters.findIndex((c) => c.id === data.character.id);
        if (idx >= 0) localState.characters[idx] = { ...localState.characters[idx], ...data.character };
      }
      localState.tab = 'chat';
      render();
      scrollChatToBottom();
    } catch (err) {
      notify(err.message);
    }
  }

  function scrollChatToBottom() {
    requestAnimationFrame(() => {
      const feed = hostEl?.querySelector('#klyraChatMessages');
      if (feed) feed.scrollTop = feed.scrollHeight;
    });
  }

  function updateLiveStreamingBubble(fullText) {
    const liveEl = hostEl?.querySelector('#klyraLiveStreamText');
    if (liveEl) {
      liveEl.innerHTML = formatRoleplayHtml(fullText);
      const feed = hostEl?.querySelector('#klyraChatMessages');
      if (feed) feed.scrollTop = feed.scrollHeight;
    }
  }

  async function executeContinueTurn() {
    if (localState.chatBusy || !localState.activeCharacter) return;
    root.NexusUnlockAudio?.();
    localState.chatBusy = true;
    localState.streamText = '';
    localState.chatError = '';
    localState.lastFallbackNotice = '';
    localState.activeChatModal = null;
    render();
    scrollChatToBottom();
    try {
      const data = await apiStream('continue_message', {
        characterId: localState.activeCharacter.id,
        appendInline: true,
      }, {
        onDelta: (_, acc) => {
          localState.streamText = acc;
          updateLiveStreamingBubble(acc);
        },
      });
      localState.activeThread = data.thread;
      if (data.character) localState.activeCharacter = data.character;
      localState.activeMoodState = data.moodState || data.thread?.moodState || localState.activeMoodState;
      localState.lastFallbackNotice = data.fallbackNotice || '';
      speakIfAllowed(data.reply?.text);
    } catch (err) {
      localState.chatError = err.message || 'Erro ao continuar cena.';
    } finally {
      localState.chatBusy = false;
      localState.streamText = '';
      render();
      scrollChatToBottom();
    }
  }

  function exportStoryTxt() {
    const char = localState.activeCharacter;
    const thread = localState.activeThread;
    if (!char || !thread) return;
    const userName = thread.userPersona?.name || hostCtx?.user?.displayName || 'Você';
    const lines = [
      `=== ${char.name} — História KlyraTalk ===`,
      `Nível de Afeição: Lv.${thread.level || 1} · Dia ${thread.dayCount || 1}`,
      `Relação: ${char.relationshipToUser || ''}`,
      '',
      ...(thread.messages || []).map((m) => (
        `[${formatTime(m.createdAt)}] ${m.role === 'user' ? userName : char.name}:\n${m.text}\n`
      )),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${char.name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase()}_historia.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('História exportada em .txt!');
  }

  function renderNavButtons(compact = false) {
    const items = [
      { id: 'discover', icon: '✦', label: 'Explorar' },
      { id: 'chats', icon: '◫', label: 'Conversas' },
      { id: 'create', icon: '＋', label: 'Criar' },
      { id: 'gallery', icon: '❖', label: 'Galeria' },
      { id: 'profile', icon: '☺', label: 'Perfil' },
      { id: 'nexus_rules', icon: '⚑', label: 'Regras', shortLabel: 'Regras' },
    ];
    return items.map((it) => {
      const active = localState.tab === it.id || (localState.tab === 'chat' && it.id === 'chats');
      const displayLabel = compact && it.shortLabel ? it.shortLabel : it.label;
      return `
        <button class="klyra-nav-btn ${active ? 'active' : ''}" data-klyra-tab="${esc(it.id)}" type="button">
          <span class="klyra-nav-ico" aria-hidden="true">${it.icon}</span>
          <span>${esc(displayLabel)}</span>
        </button>
      `;
    }).join('');
  }

  function renderDiscoverView() {
    const favSet = new Set(localState.favoriteIds);
    const cats = localState.categories;
    const chars = localState.characters;
    const pureLocked = Boolean(localState.userSettings?.pureMode || localState.userSettings?.parentalControl);

    return `
      <div class="klyra-discover-wrap">
        <div class="klyra-feed-tabs-row">
          <div class="klyra-feed-pills">
            <button class="klyra-feed-pill ${localState.feedMode === 'explore' ? 'active' : ''}" data-klyra-feed="explore" type="button">✦ Explorar</button>
            <button class="klyra-feed-pill ${localState.feedMode === 'subscriptions' ? 'active' : ''}" data-klyra-feed="subscriptions" type="button">★ Assinaturas (${localState.subscriptions.length})</button>
            <button class="klyra-feed-pill ${localState.feedMode === 'ranking' ? 'active' : ''}" data-klyra-feed="ranking" type="button">🔥 Ranking Quente</button>
          </div>
          <div class="klyra-sort-pills">
            ${[
              { id: 'popular', label: 'Popular' },
              { id: 'recent', label: 'Mais Recentes' },
              { id: 'general', label: 'Geral' },
              { id: 'adult', label: 'Adulto +18' },
            ].map((s) => `
              <button class="klyra-sort-btn ${localState.sortBy === s.id ? 'active' : ''}" data-klyra-sort="${s.id}" type="button">${esc(s.label)}</button>
            `).join('')}
          </div>
        </div>

        <header class="klyra-top-search-bar">
          <div class="klyra-search-box">
            <span class="klyra-search-ico" aria-hidden="true">⌕</span>
            <input
              id="klyraSearchInput"
              type="search"
              value="${esc(localState.searchQuery)}"
              placeholder="Buscar personagens por nome, tags, descrição ou criador..."
              aria-label="Buscar personagens no KlyraTalk"
            >
            ${localState.searchQuery ? '<button class="klyra-clear-search" id="klyraClearSearch" type="button" aria-label="Limpar busca">×</button>' : ''}
          </div>
          <button
            class="klyra-nsfw-toggle ${localState.nsfwEnabled && !pureLocked ? 'active' : ''}"
            id="klyraNsfwToggleBtn"
            type="button"
            aria-pressed="${localState.nsfwEnabled && !pureLocked}"
            ${pureLocked ? 'disabled title="Modo Puro / Controle Parental ativo nas configurações do Perfil"' : 'title="Alternar visibilidade de personagens adultos +18"'}
          >${pureLocked ? '🛡️ Modo Puro Ativo' : (localState.nsfwEnabled ? '🔞 +18 Ativo' : '🛡️ Filtrar +18')}</button>
          <button class="klyra-cta-create" id="klyraQuickCreateBtn" type="button">＋ Criar Personagem</button>
        </header>

        <div class="klyra-cat-strip" role="tablist" aria-label="Categorias do KlyraTalk">
          ${cats.map((c) => `
            <button
              class="klyra-cat-btn ${c === 'NSFW +18' ? 'is-nsfw' : ''} ${localState.activeCategory === c ? 'active' : ''}"
              data-klyra-cat="${esc(c)}"
              type="button"
              role="tab"
              aria-selected="${localState.activeCategory === c}"
            >${esc(c)}</button>
          `).join('')}
        </div>

        ${localState.loadError ? `<div class="klyra-alert-error">${esc(localState.loadError)}</div>` : ''}

        ${chars.length === 0 ? `
          <div class="klyra-empty-state">
            <p>${localState.feedMode === 'subscriptions' ? 'Você ainda não segue nenhum criador. Clique no perfil de qualquer personagem para seguir!' : 'Nenhum personagem encontrado para os filtros atuais.'}</p>
            <button class="klyra-btn-secondary" id="klyraResetDiscover" type="button">Mostrar Todos</button>
          </div>
        ` : `
          <div class="klyra-card-grid" data-testid="klyra-discover-grid">
            ${chars.map((char) => {
              const isFav = favSet.has(char.id);
              const isNsfw = Boolean(char.nsfw || char.category === 'NSFW +18');
              const isGif = isGifAsset(char.avatarUrl);
              const canEdit = isOwnedByCurrentViewer(char);
              const tagsLine = (char.tags || []).slice(0, 3).map(esc).join(' · ');
              const cmtCount = Number(localState.commentsCountByChar?.[char.id] || 0);
              return `
                <article class="klyra-char-card polybuzz-card" data-char-id="${esc(char.id)}">
                  <div class="klyra-card-media" data-klyra-profile="${esc(char.id)}" role="button" tabindex="0" aria-label="Ver detalhes de ${esc(char.name)}">
                    <img src="${esc(char.avatarUrl)}" alt="${esc(char.name)}" loading="lazy" referrerpolicy="no-referrer">
                    <div class="klyra-card-top-meta">
                      <div class="klyra-card-top-left">
                        ${isGif ? '<span class="klyra-gif-badge" title="Capa animada em GIF">▶ GIF</span>' : ''}
                        ${isNsfw ? '<span class="klyra-nsfw-pill">+18</span>' : ''}
                      </div>
                      <button
                        class="klyra-fav-btn ${isFav ? 'favorited' : ''}"
                        data-klyra-fav="${esc(char.id)}"
                        type="button"
                        aria-label="${isFav ? `Remover ${esc(char.name)} dos favoritos` : `Favoritar ${esc(char.name)}`}"
                        aria-pressed="${isFav}"
                      >
                        <span aria-hidden="true">${isFav ? '♥' : '♡'}</span>
                        <span class="tabular-nums">${esc(formatCount(char.favoriteCount || 0))}</span>
                      </button>
                    </div>
                  </div>
                  <div class="klyra-card-body">
                    <div class="klyra-card-title-row">
                      <h3 class="klyra-card-name-link" data-klyra-profile="${esc(char.id)}">${esc(char.name)}</h3>
                      <span class="klyra-cat-inline">${esc(char.category)}</span>
                    </div>
                    <div class="klyra-card-meta-line">
                      <button class="klyra-creator-btn" data-klyra-profile="${esc(char.id)}" type="button">${esc(char.creatorHandle || char.creatorName)}</button>
                      <div class="klyra-real-stats">
                        <span class="klyra-stat tabular-nums" title="Visualizações reais">👁 ${esc(formatCount(char.viewCount || 0))}</span>
                        <span class="klyra-stat tabular-nums" title="Mensagens reais">💬 ${esc(formatCount(char.chatCount || 0))}</span>
                        ${cmtCount > 0 ? `<span class="klyra-stat tabular-nums" title="Comentários">💭 ${cmtCount}</span>` : ''}
                      </div>
                    </div>
                    ${char.relationshipToUser ? `<p class="klyra-card-rel">${esc(char.relationshipToUser)}</p>` : ''}
                    <p class="klyra-card-desc">${esc(char.shortDescription)}</p>
                    ${tagsLine ? `<p class="klyra-card-tags">${tagsLine}</p>` : ''}
                    <div class="klyra-card-footer">
                      ${canEdit ? `<button class="klyra-btn-icon" data-klyra-edit-char="${esc(char.id)}" type="button" aria-label="Editar ${esc(char.name)}">✎</button>` : ''}
                      <button class="klyra-btn-secondary" data-klyra-profile="${esc(char.id)}" type="button" title="Ver Perfil, Cartas & Comentários">Perfil</button>
                      <button class="klyra-btn-chat klyra-btn-chat-wide" data-klyra-open-chat="${esc(char.id)}" type="button">Conversar</button>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `}

        ${localState.profileModal ? renderCharacterProfileModal() : ''}
      </div>
    `;
  }

  function renderCharacterProfileModal() {
    const pm = localState.profileModal;
    if (!pm || !pm.character) return '';
    const char = pm.character;
    const cards = Array.isArray(pm.scenarioCards) ? pm.scenarioCards : [];
    const comments = Array.isArray(pm.comments) ? pm.comments : [];
    const isSub = Boolean(pm.isSubscribed);
    const isBlocked = Boolean(pm.isBlocked);
    const isNsfw = Boolean(char.nsfw || char.category === 'NSFW +18');

    return `
      <div class="klyra-modal-backdrop" id="klyraProfileModalBackdrop" role="dialog" aria-modal="true" aria-label="Perfil de ${esc(char.name)}">
        <div class="klyra-modal-card klyra-profile-modal">
          <div class="klyra-modal-head">
            <div class="klyra-profile-hero-head">
              <img class="klyra-profile-hero-img" src="${esc(char.avatarUrl)}" alt="${esc(char.name)}">
              <div>
                <div class="klyra-chat-name-row">
                  <h3>${esc(char.name)}</h3>
                  ${isNsfw ? '<span class="klyra-nsfw-pill">+18</span>' : ''}
                  ${isGifAsset(char.avatarUrl) ? '<span class="klyra-gif-badge">▶ GIF</span>' : ''}
                </div>
                <div class="klyra-profile-creator-bar">
                  <span class="klyra-muted-inline">${esc(char.creatorName)} (${esc(char.creatorHandle || '@klyra')})</span>
                  <button class="klyra-btn-secondary klyra-btn-xs ${isSub ? 'active' : ''}" id="klyraProfileSubBtn" data-handle="${esc(char.creatorHandle || char.creatorName)}" type="button">
                    ${isSub ? '★ Seguindo' : '＋ Seguir Criador'}
                  </button>
                </div>
                <div class="klyra-real-stats" style="margin-top:6px;">
                  <span class="klyra-stat tabular-nums">👁 ${esc(formatCount(char.viewCount || 0))} views</span>
                  <span class="klyra-stat tabular-nums">💬 ${esc(formatCount(char.chatCount || 0))} msgs</span>
                  <span class="klyra-stat tabular-nums">♥ ${esc(formatCount(char.favoriteCount || 0))} favs</span>
                </div>
              </div>
            </div>
            <button class="klyra-btn-icon" id="klyraCloseProfileModal" type="button" aria-label="Fechar perfil">×</button>
          </div>

          <div class="klyra-bio-grid">
            <div class="klyra-bio-box">
              <small>O QUE É DE VOCÊ</small>
              <p>${esc(char.relationshipToUser || 'Conexão aberta na cena')}</p>
            </div>
            <div class="klyra-bio-box">
              <small>CENA DE INTRODUÇÃO</small>
              <p>${esc(char.sceneIntro || char.shortDescription)}</p>
            </div>
            <div class="klyra-bio-box klyra-bio-wide">
              <small>BIO COMPLETA</small>
              <p>${esc(char.bio || char.shortDescription)}</p>
            </div>
          </div>

          ${cards.length ? `
            <div>
              <strong class="klyra-subhead">Cartas de Cenário (${cards.length}/${cards.length} Livres)</strong>
              <div class="klyra-mini-cards-strip">
                ${cards.map((card) => `
                  <div class="klyra-mini-scenario">
                    <img src="${esc(card.imageUrl)}" alt="${esc(card.title)}">
                    <div>
                      <strong>${esc(card.title)}</strong>
                      <span>${esc(card.badge)}${card.isMotion ? ' · ▶ Movimento' : ''}</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="klyra-comments-section">
            <strong class="klyra-subhead">Comentários da Comunidade (${comments.length})</strong>
            <form class="klyra-inline-form" id="klyraProfileCommentForm" style="margin-top:6px;">
              <input id="klyraProfileCommentInput" type="text" maxlength="420" placeholder="Escreva um comentário real sobre ${esc(char.name)}..." required>
              <button class="klyra-cta-create" type="submit">Comentar</button>
            </form>
            <div class="klyra-comments-list">
              ${comments.length === 0 ? '<p class="klyra-muted-sub">Nenhum comentário ainda. Seja o primeiro!</p>' : comments.map((c) => `
                <div class="klyra-comment-item">
                  <div class="klyra-comment-top">
                    <strong>${esc(c.authorName)} <span class="klyra-muted-inline">${esc(c.authorHandle)}</span></strong>
                    <span class="klyra-muted-inline">${esc(formatDateShort(c.createdAt))}</span>
                  </div>
                  <p>${esc(c.text)}</p>
                  <div class="klyra-comment-actions">
                    <button class="klyra-tool-btn" data-klyra-like-cmt="${esc(c.id)}" type="button">♥ ${Number(c.likesCount || 0)}</button>
                    <button class="klyra-tool-btn" data-klyra-del-cmt="${esc(c.id)}" type="button">Excluir</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="klyra-modal-actions" style="justify-content:space-between;">
            <div class="klyra-inline-btns">
              <button class="klyra-btn-secondary" id="klyraProfileRemixBtn" type="button">✨ Remixar</button>
              <button class="klyra-btn-secondary" id="klyraProfileBlockBtn" type="button">${isBlocked ? 'Desbloquear' : '🚫 Bloquear'}</button>
              <button class="klyra-btn-secondary" id="klyraProfileReportBtn" type="button">⚑ Denunciar</button>
            </div>
            <button class="klyra-cta-create" id="klyraProfileStartChatBtn" type="button">▶ Conversar Agora</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderChatsListView() {
    const threads = localState.threads || [];
    const favSet = new Set(localState.favoriteIds);
    const favChars = localState.characters.filter((c) => favSet.has(c.id));

    return `
      <div class="klyra-panel-section">
        <div class="klyra-section-head">
          <div>
            <h2>Suas Conversas 1:1</h2>
            <p class="klyra-muted-sub">Histórico, nível de afeição e memória permanente sincronizados por personagem.</p>
          </div>
          <button class="klyra-btn-secondary" data-klyra-tab="discover" type="button">Explorar Personagens</button>
        </div>

        ${threads.length === 0 ? `
          <div class="klyra-empty-state">
            <p>Você ainda não iniciou nenhuma conversa no KlyraTalk.</p>
            <button class="klyra-cta-create" data-klyra-tab="discover" type="button">Escolher Personagem</button>
          </div>
        ` : `
          <div class="klyra-thread-list">
            ${threads.map((t) => `
              <div class="klyra-thread-row">
                <img class="klyra-thread-avatar" src="${esc(t.avatarUrl)}" alt="${esc(t.characterName)}">
                <div class="klyra-thread-info">
                  <div class="klyra-thread-top">
                    <strong>${esc(t.characterName)}</strong>
                    <span class="klyra-muted-inline tabular-nums">Lv.${Number(t.level || 1)} · Day ${Number(t.dayCount || 1)} · ${esc(t.category)} · ${t.messageCount} msgs · ${t.memoryCount} memórias</span>
                  </div>
                  <p class="klyra-thread-preview">${esc(t.lastMessageText || 'Conversa iniciada')}</p>
                </div>
                <button class="klyra-btn-chat" data-klyra-open-chat="${esc(t.characterId)}" type="button">Abrir Chat</button>
              </div>
            `).join('')}
          </div>
        `}

        <div class="klyra-section-head" style="margin-top:28px;">
          <div>
            <h2>Favoritos (${favChars.length})</h2>
            <p class="klyra-muted-sub">Personagens marcados com ♡ no Explorar.</p>
          </div>
        </div>
        ${favChars.length === 0 ? '<p class="klyra-muted-sub">Nenhum favorito marcado ainda.</p>' : `
          <div class="klyra-fav-strip">
            ${favChars.map((c) => `
              <button class="klyra-fav-mini-card" data-klyra-open-chat="${esc(c.id)}" type="button">
                <img src="${esc(c.avatarUrl)}" alt="${esc(c.name)}">
                <div>
                  <strong>${esc(c.name)}</strong>
                  <span>${esc(c.category)}</span>
                </div>
              </button>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderChatModal() {
    const m = localState.activeChatModal;
    if (!m) return '';
    const char = localState.activeCharacter;
    const thread = localState.activeThread;
    if (!char || !thread) return '';

    if (m === 'cards') {
      const cards = localState.scenarioCards.length ? localState.scenarioCards : [];
      const activeId = thread.activeCardId || 'card_intro';
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Cartas de Cenário">
          <div class="klyra-modal-card klyra-modal-lg">
            <div class="klyra-modal-head">
              <div>
                <h3>Card List · ${esc(char.name)}</h3>
                <span class="klyra-muted-inline">${cards.length}/${cards.length} Cartas Desbloqueadas · 100% Gratuito</span>
              </div>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>
            <div class="klyra-switcher-strip">
              ${localState.characters.slice(0, 14).map((c) => `
                <button class="klyra-switcher-chip ${c.id === char.id ? 'active' : ''}" data-klyra-open-chat="${esc(c.id)}" type="button" title="${esc(c.name)}">
                  <img src="${esc(c.avatarUrl)}" alt="${esc(c.name)}">
                  <span>${esc(c.name.split(' ')[0])}</span>
                </button>
              `).join('')}
            </div>
            <div class="klyra-cards-modal-grid">
              ${cards.map((card) => `
                <article class="klyra-scenario-card ${card.id === activeId ? 'active' : ''}">
                  <div class="klyra-scenario-media">
                    <img src="${esc(card.imageUrl)}" alt="${esc(card.title)}">
                    <span class="klyra-cat-badge">${esc(card.badge)}</span>
                    ${card.isMotion ? '<span class="klyra-gif-badge" style="top:8px;right:8px;left:auto;">▶ Movimento</span>' : ''}
                  </div>
                  <div class="klyra-scenario-body">
                    <strong>${esc(card.title)}</strong>
                    <p>${esc(card.subtitle)}</p>
                    <button class="klyra-cta-create" data-klyra-activate-card="${esc(card.id)}" data-card-img="${esc(card.imageUrl)}" type="button">
                      ${card.id === activeId ? '✓ Cena Ativa' : 'Ativar Cena'}
                    </button>
                  </div>
                </article>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (m === 'orbs') {
      const orbs = localState.orbsDraft || DEFAULT_ORBS;
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Orbs de Personalidade">
          <div class="klyra-modal-card">
            <div class="klyra-modal-head">
              <div>
                <h3>✦ Orbs de Personalidade</h3>
                <span class="klyra-muted-inline">Molde em tempo real o temperamento de ${esc(char.name)}</span>
              </div>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>
            <div class="klyra-orbs-list">
              ${ORB_META.map((om) => {
                const val = Number(orbs[om.key] ?? 40);
                return `
                  <div class="klyra-orb-row">
                    <div class="klyra-orb-label">
                      <span style="color:${om.color};font-weight:700;">${esc(om.label)}</span>
                      <strong class="tabular-nums" id="klyraOrbVal_${om.key}">${val}%</strong>
                    </div>
                    <div class="klyra-orb-controls">
                      <button class="klyra-btn-icon-sm" data-klyra-orb-step="${om.key}" data-delta="-10" type="button">−</button>
                      <input type="range" min="0" max="100" value="${val}" data-klyra-orb-range="${om.key}" aria-label="${esc(om.label)}">
                      <button class="klyra-btn-icon-sm" data-klyra-orb-step="${om.key}" data-delta="10" type="button">＋</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <div class="klyra-modal-actions" style="justify-content:space-between;">
              <button class="klyra-btn-secondary" id="klyraResetOrbsBtn" type="button">Padrão</button>
              <button class="klyra-cta-create" id="klyraSaveOrbsBtn" type="button">Salvar Orbs</button>
            </div>
          </div>
        </div>
      `;
    }

    if (m === 'styles') {
      const styles = localState.narrativeStyles.length ? localState.narrativeStyles : [
        { id: 'sovereign', name: 'Soberano', desc: 'Ações vívidas, ritmo cinematográfico e química intensa.' },
        { id: 'conqueror', name: 'Conquistador+', desc: 'Foco direto, tensão romântica acelerada e iniciativa ativa.' },
        { id: 'vesper', name: 'Véspera', desc: 'Atmosfera poética, sensorial e detalhista nos gestos.' },
        { id: 'odyssey', name: 'Odisseia', desc: 'Construção profunda de cena, subtramas e continuidade longa.' },
      ];
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Estilos e Modo de Escrita">
          <div class="klyra-modal-card">
            <div class="klyra-modal-head">
              <div>
                <h3>✍ Estilos &amp; Memória de Turnos</h3>
                <span class="klyra-muted-inline">Tudo liberado gratuitamente para personalizar a narrativa</span>
              </div>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>

            <div class="klyra-mode-toggle-pair">
              <button class="klyra-mode-choice ${thread.writingMode !== 'novel' ? 'active' : ''}" data-klyra-writing-mode="chat" type="button">
                <strong>Modo Chat</strong>
                <span>Respostas ágeis, diretas e dinâmicas</span>
              </button>
              <button class="klyra-mode-choice ${thread.writingMode === 'novel' ? 'active' : ''}" data-klyra-writing-mode="novel" type="button">
                <strong>Modo Novel</strong>
                <span>Parágrafos literários longos e imersivos</span>
              </button>
            </div>

            <div class="klyra-style-grid">
              ${styles.map((st) => `
                <button class="klyra-style-card ${thread.narrativeStyle === st.id ? 'active' : ''}" data-klyra-narrative-style="${esc(st.id)}" type="button">
                  <strong>${esc(st.name)}</strong>
                  <span>${esc(st.desc)}</span>
                </button>
              `).join('')}
            </div>

            <div class="klyra-studio-card" style="padding:12px;">
              <div class="klyra-drawer-head">
                <strong>Rodadas Máx. Lembradas</strong>
                <span class="klyra-muted-inline tabular-nums" id="klyraRoundsBadge">${Number(thread.maxRememberedRounds || 40)}R (20R–100R)</span>
              </div>
              <input id="klyraRoundsRange" type="range" min="20" max="100" step="5" value="${Number(thread.maxRememberedRounds || 40)}">
            </div>

            <div class="klyra-modal-actions" style="justify-content:flex-end;">
              <button class="klyra-cta-create" id="klyraSaveStylesBtn" type="button">Aplicar Estilo</button>
            </div>
          </div>
        </div>
      `;
    }

    if (m === 'memory') {
      const mems = Array.isArray(thread.memories) ? thread.memories : [];
      const allEnabled = mems.length > 0 && mems.every((x) => x.enabled !== false);
      const pm = thread.permanentMemory || { pinned: [], bond: { events: '', agreements: '', items: '' }, characterSheet: '', userSheet: '' };
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Memória Permanente">
          <div class="klyra-modal-card klyra-modal-lg">
            <div class="klyra-modal-head">
              <div>
                <h3>◇ Memória Permanente (${mems.length})</h3>
                <span class="klyra-muted-inline">Fatos, vínculo e fichas persistentes entre turnos</span>
              </div>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>

            <div class="klyra-feed-pills">
              <button class="klyra-feed-pill ${localState.memoryTab === 'slots' ? 'active' : ''}" data-klyra-mem-tab="slots" type="button">Fixado / Slots (${mems.length})</button>
              <button class="klyra-feed-pill ${localState.memoryTab === 'bond' ? 'active' : ''}" data-klyra-mem-tab="bond" type="button">Ligação &amp; Acordos</button>
              <button class="klyra-feed-pill ${localState.memoryTab === 'sheets' ? 'active' : ''}" data-klyra-mem-tab="sheets" type="button">Fichas (Personagem &amp; Você)</button>
            </div>

            ${localState.memoryTab === 'slots' ? `
              <form class="klyra-inline-form" id="klyraAddMemoryForm">
                <input id="klyraNewMemoryInput" type="text" maxlength="220" placeholder="Ex.: Meu nome é Lucas e fizemos um pacto ontem..." required>
                <button class="klyra-cta-create" type="submit">＋ Fixar</button>
              </form>
              ${mems.length > 0 ? `
                <div class="klyra-drawer-head">
                  <span class="klyra-muted-inline">Cadeado 🔒 garante prioridade máxima no prompt</span>
                  <button class="klyra-btn-secondary" id="klyraToggleAllMemBtn" type="button">${allEnabled ? 'Desativar Tudo' : 'Ativar Tudo'}</button>
                </div>
              ` : ''}
              <div class="klyra-memory-chips">
                ${mems.length === 0 ? '<p class="klyra-muted-sub">Nenhum slot de memória salvo neste chat ainda.</p>' : mems.map((item, idx) => `
                  <div class="klyra-memory-item ${item.enabled === false ? 'is-off' : ''}">
                    <button class="klyra-btn-icon-sm" data-klyra-toggle-mem="${idx}" type="button" title="${item.enabled === false ? 'Ativar memória' : 'Pausar memória'}">${item.enabled === false ? '○' : '●'}</button>
                    <div style="flex:1;min-width:0;">
                      <span>${esc(item.text)}</span>
                      <small class="klyra-muted-inline" style="display:block;">${esc(formatDateShort(item.createdAt || item.updatedAt))}</small>
                    </div>
                    <button class="klyra-btn-icon-sm ${item.locked ? 'active' : ''}" data-klyra-lock-mem="${idx}" type="button" title="${item.locked ? 'Destrancar' : 'Trancar prioridade 🔒'}">${item.locked ? '🔒' : '🔓'}</button>
                    <button class="klyra-btn-icon-sm" data-klyra-del-mem="${idx}" type="button" aria-label="Excluir memória">🗑</button>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            ${localState.memoryTab === 'bond' ? `
              <form class="klyra-studio-card" id="klyraPermBondForm">
                <label>Eventos Marcantes na Relação
                  <textarea id="klyraPmEvents" rows="2" maxlength="1200" placeholder="Momentos decisivos que aconteceram entre vocês...">${esc(pm.bond?.events || '')}</textarea>
                </label>
                <label>Acordos, Promessas &amp; Regras
                  <textarea id="klyraPmAgreements" rows="2" maxlength="1200" placeholder="Combinados e segredos compartilhados...">${esc(pm.bond?.agreements || '')}</textarea>
                </label>
                <label>Objetos, Lugares &amp; Presentes
                  <textarea id="klyraPmItems" rows="2" maxlength="1200" placeholder="Anel, chave do quarto, endereço secreto...">${esc(pm.bond?.items || '')}</textarea>
                </label>
                <button class="klyra-cta-create" type="submit">Salvar Ligação</button>
              </form>
            ` : ''}

            ${localState.memoryTab === 'sheets' ? `
              <form class="klyra-studio-card" id="klyraPermSheetsForm">
                <label>Ficha Permanente do Personagem
                  <textarea id="klyraPmCharSheet" rows="3" maxlength="1600" placeholder="Traços persistentes e evolução de ${esc(char.name)}...">${esc(pm.characterSheet || '')}</textarea>
                </label>
                <label>Ficha Permanente do Usuário
                  <textarea id="klyraPmUserSheet" rows="3" maxlength="1600" placeholder="Sua aparência, personalidade, poderes ou história...">${esc(pm.userSheet || '')}</textarea>
                </label>
                <button class="klyra-cta-create" type="submit">Salvar Fichas</button>
              </form>
            ` : ''}
          </div>
        </div>
      `;
    }

    if (m === 'affection') {
      const lv = Number(thread.level || 1);
      const rewards = localState.affectionRewards.length ? localState.affectionRewards : [
        { level: 3, title: 'Selo de Proximidade', desc: 'Respostas mais próximas e memórias prioritárias.' },
        { level: 10, title: 'Encontro Privado', desc: 'Cena reservada destacada.' },
        { level: 25, title: 'Aura Intensa', desc: 'Orbs Paixão & Otona amplificados.' },
        { level: 50, title: 'Vínculo Profundo', desc: 'Aba Ligação expandida.' },
        { level: 75, title: 'Pacto de Madrugada', desc: 'Carta Secreta de Madrugada ativa.' },
        { level: 100, title: 'Alma Gêmea · Máximo', desc: 'Modo Odisseia e Cartão Movimento.' },
      ];
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Nível de Afeição e Recompensas">
          <div class="klyra-modal-card">
            <div class="klyra-modal-head">
              <div>
                <h3>♥ Afeição Lv.${lv} · Dia ${Number(thread.dayCount || 1)}</h3>
                <span class="klyra-muted-inline">Progresso atual: ${Number(thread.affectionPct || 24)}%</span>
              </div>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>
            <div class="klyra-affection-meter"><span style="width:${Number(thread.affectionPct || 24)}%"></span></div>
            <div class="klyra-rewards-list">
              ${rewards.map((rw) => {
                const unlocked = lv >= rw.level;
                return `
                  <div class="klyra-reward-item ${unlocked ? 'unlocked' : ''}">
                    <span class="klyra-reward-lv tabular-nums">Lv.${rw.level}</span>
                    <div style="flex:1;">
                      <strong>${esc(rw.title)}</strong>
                      <p>${esc(rw.desc)}</p>
                    </div>
                    <span>${unlocked ? '✓' : '★'}</span>
                  </div>
                `;
              }).join('')}
            </div>
            <div class="klyra-modal-actions" style="justify-content:space-between;">
              <button class="klyra-btn-danger" id="klyraResetAffectionBtn" type="button">Resetar Afeição</button>
              <button class="klyra-btn-secondary" id="klyraCloseChatModalBtn" type="button">Fechar</button>
            </div>
          </div>
        </div>
      `;
    }

    if (m === 'settings') {
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Configurações do Bate-papo">
          <div class="klyra-modal-card klyra-modal-lg">
            <div class="klyra-modal-head">
              <div>
                <h3>⚙ Configurações de Bate-papo</h3>
                <span class="klyra-muted-inline">Personalize este chat com ${esc(char.name)}</span>
              </div>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>

            <form class="klyra-studio-card" id="klyraChatSettingsForm">
              <div class="klyra-form-row">
                <label>Minha Persona (Nome)
                  <input id="klyraSetPersonaName" type="text" maxlength="48" value="${esc(thread.userPersona?.name || '')}" placeholder="Ex.: Felipe">
                </label>
                <label>Como ele(a) te chama
                  <input id="klyraSetCallName" type="text" maxlength="48" value="${esc(thread.formOfAddress?.callName || '')}" placeholder="Ex.: Amor / Chefe / Parceiro">
                </label>
              </div>
              <label>Detalhes da Minha Persona neste Chat
                <textarea id="klyraSetPersonaTraits" rows="2" maxlength="600" placeholder="Aparência, idade adulta, jeito de falar...">${esc(thread.userPersona?.traits || '')}</textarea>
              </label>

              <div class="klyra-form-row">
                <label>Decoração Visual do Chat
                  <select id="klyraSetDecor">
                    <option value="obsidian" ${thread.decorationPreset === 'obsidian' ? 'selected' : ''}>Obsidian Nocturne</option>
                    <option value="crimson" ${thread.decorationPreset === 'crimson' ? 'selected' : ''}>Crimson Velvet</option>
                    <option value="violet" ${thread.decorationPreset === 'violet' ? 'selected' : ''}>Neon Violeta</option>
                    <option value="clean" ${thread.decorationPreset === 'clean' ? 'selected' : ''}>Minimal Clean</option>
                  </select>
                </label>
                <label>Fundo Personalizado (URL foto/GIF ou deixe vazio)
                  <input id="klyraSetBgUrl" type="text" maxlength="1500" value="${esc(thread.chatBackgroundUrl || '')}" placeholder="Padrão: capa do personagem">
                </label>
              </div>

              <div class="klyra-preset-avatars">
                ${localState.gallery.filter((g) => g.characterId === char.id || isGifAsset(g.imageUrl)).slice(0, 8).map((g) => `
                  <button class="klyra-preset-thumb" data-klyra-pick-bg="${esc(g.imageUrl)}" type="button" title="${esc(g.title)}">
                    <img src="${esc(g.imageUrl)}" alt="${esc(g.title)}">
                  </button>
                `).join('')}
              </div>

              <div class="klyra-form-row">
                <label>Motor de Voz
                  <select id="klyraSetVoiceMode">
                    <option value="nexus_clone" ${thread.voiceModelMode === 'nexus_clone' ? 'selected' : ''}>Voz Clonada NEXUS</option>
                    <option value="gemini_tts" ${thread.voiceModelMode === 'gemini_tts' ? 'selected' : ''}>Gemini Neural TTS</option>
                    <option value="browser_ptbr" ${thread.voiceModelMode === 'browser_ptbr' ? 'selected' : ''}>Navegador PT-BR</option>
                  </select>
                </label>
                <label>Voz Salva (Criar Hub)
                  <select id="klyraSetVoicePreset">
                    <option value="">Padrão do Motor Selecionado</option>
                    ${(localState.userSettings?.voicePresets || []).map((vp) => `
                      <option value="${esc(vp.id)}" ${thread.voicePresetId === vp.id ? 'selected' : ''}>${esc(vp.name)} (${vp.speed}x)</option>
                    `).join('')}
                  </select>
                </label>
              </div>
              <label>Dicionário / Papel do Usuário
                <input id="klyraSetDictNote" type="text" maxlength="300" value="${esc(thread.formOfAddress?.dictionaryNote || '')}" placeholder="Ex.: Tratar com carinho e humor">
              </label>

              <div class="klyra-form-row">
                <label>Ao Reiniciar Bate-papo (Carryover)
                  <select id="klyraSetCarryover">
                    <option value="keep_card" ${thread.carryoverMode === 'keep_card' ? 'selected' : ''}>Manter Cartas, Orbs e Memórias</option>
                    <option value="full_history" ${thread.carryoverMode === 'full_history' ? 'selected' : ''}>Continuar em Novo Capítulo</option>
                    <option value="fresh" ${thread.carryoverMode === 'fresh' ? 'selected' : ''}>Recomeçar do Zero</option>
                  </select>
                </label>
                <label>Mensagens Carregadas
                  <div class="klyra-stepper-inline">
                    <button class="klyra-btn-icon-sm" id="klyraMsgLoadMinus" type="button">−</button>
                    <input id="klyraSetMsgLoad" type="number" min="5" max="100" value="${Number(thread.messagesToLoad || 40)}" style="text-align:center;">
                    <button class="klyra-btn-icon-sm" id="klyraMsgLoadPlus" type="button">＋</button>
                  </div>
                </label>
              </div>

              <label class="klyra-check-label">
                <input id="klyraSetConfirmContinue" type="checkbox" ${thread.confirmBeforeContinue ? 'checked' : ''}>
                Confirmar antes de acionar "Continuar"
              </label>
              <label class="klyra-check-label">
                <input id="klyraSetShowContinue" type="checkbox" ${thread.showContinueButton !== false ? 'checked' : ''}>
                Exibir botão rápido "▶ Continuar" no rodapé
              </label>
              <label class="klyra-check-label">
                <input id="klyraSetAutoVoice" type="checkbox" ${thread.autoVoice ? 'checked' : ''}>
                Leitura automática em voz ao receber resposta
              </label>

              <label>Instruções Adicionais Comuns
                <textarea id="klyraSetAddCommon" rows="2" maxlength="1200" placeholder="Diretrizes válidas neste chat...">${esc(thread.additionalInstructions?.common || '')}</textarea>
              </label>
              <label>Instruções Específicas para ${esc(char.name)}
                <textarea id="klyraSetAddChar" rows="2" maxlength="1200" placeholder="Como o personagem deve agir, tom ou limites...">${esc(thread.additionalInstructions?.character || '')}</textarea>
              </label>

              <div class="klyra-modal-actions" style="justify-content:space-between;">
                <div class="klyra-inline-btns">
                  <button class="klyra-btn-secondary" id="klyraSettingsResetThreadBtn" type="button">↻ Reiniciar Chat</button>
                  <button class="klyra-btn-secondary" id="klyraOpenReportBtn" type="button">⚑ Relatar</button>
                </div>
                <button class="klyra-cta-create" type="submit">Salvar Configurações</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    if (m === 'media_picker') {
      const options = localState.gallery.filter((g) => g.characterId === char.id || isGifAsset(g.imageUrl)).slice(0, 12);
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Escolher Cena da Galeria">
          <div class="klyra-modal-card">
            <div class="klyra-modal-head">
              <div>
                <h3>🖼 Anexar Foto ou GIF Real</h3>
                <span class="klyra-muted-inline">Escolha da galeria do personagem ou cole uma URL HTTPS</span>
              </div>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>
            <div class="klyra-preset-avatars">
              ${options.map((g) => `
                <button class="klyra-preset-thumb" data-klyra-attach-media="${esc(g.imageUrl)}" type="button" title="${esc(g.title)}">
                  <img src="${esc(g.imageUrl)}" alt="${esc(g.title)}">
                </button>
              `).join('')}
            </div>
            <form class="klyra-inline-form" id="klyraAttachMediaForm">
              <input id="klyraAttachMediaUrl" type="url" placeholder="https://exemplo.com/cena.gif" required>
              <button class="klyra-cta-create" type="submit">Anexar</button>
            </form>
          </div>
        </div>
      `;
    }

    if (m === 'guide') {
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Como Jogar">
          <div class="klyra-modal-card">
            <div class="klyra-modal-head">
              <h3>? Como Jogar no KlyraTalk</h3>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>
            <div class="klyra-guide-list">
              <p><strong>*Ações entre asteriscos*:</strong> Use <code>*olho nos seus olhos*</code> para descrever movimentos, olhares e ambiente.</p>
              <p><strong>"Falas entre aspas":</strong> Separe diálogos diretos com aspas para destaque visual automático.</p>
              <p><strong>▶ Continuar:</strong> Faz o personagem prosseguir a cena imediatamente em streaming sem precisar digitar.</p>
              <p><strong>✦ Orbs &amp; ✍ Estilos:</strong> Ajuste os 6 Orbs (Doçura, Paixão, Otona...) e alterne entre <em>Modo Chat</em> rápido e <em>Modo Novel</em> literário — tudo 100% gratuito.</p>
              <p><strong>⛶ Tela Limpa:</strong> Esconde a interface por cima da imagem ou GIF animado com suporte a zoom e pausa.</p>
            </div>
          </div>
        </div>
      `;
    }

    if (m === 'confirm_continue') {
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Confirmar Continuar">
          <div class="klyra-modal-card">
            <div class="klyra-modal-head">
              <h3>Confirmar Continuação</h3>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>
            <p class="klyra-muted-sub">Deseja que ${esc(char.name)} continue a narrativa a partir da última resposta?</p>
            <div class="klyra-modal-actions" style="justify-content:flex-end;">
              <button class="klyra-btn-secondary" id="klyraCloseChatModalBtn" type="button">Cancelar</button>
              <button class="klyra-cta-create" id="klyraConfirmContinueYes" type="button">▶ Continuar Agora</button>
            </div>
          </div>
        </div>
      `;
    }

    if (m === 'report') {
      return `
        <div class="klyra-modal-backdrop" id="klyraChatModalBackdrop" role="dialog" aria-modal="true" aria-label="Denunciar ou Relatar">
          <div class="klyra-modal-card">
            <div class="klyra-modal-head">
              <h3>⚑ Relatar Problema · ${esc(char.name)}</h3>
              <button class="klyra-btn-icon" id="klyraCloseChatModal" type="button" aria-label="Fechar">×</button>
            </div>
            <form class="klyra-studio-card" id="klyraReportForm">
              <label>Motivo
                <select id="klyraReportReason">
                  <option value="Comportamento fora do papel">Comportamento fora do papel</option>
                  <option value="Bug de resposta">Bug de resposta / loop</option>
                  <option value="Conteúdo impróprio">Conteúdo impróprio</option>
                </select>
              </label>
              <label>Detalhes
                <textarea id="klyraReportDetails" rows="3" maxlength="600" placeholder="Descreva o que aconteceu..."></textarea>
              </label>
              <button class="klyra-cta-create" type="submit">Enviar Relatório</button>
            </form>
          </div>
        </div>
      `;
    }

    return '';
  }

  function renderChat1on1View() {
    const char = localState.activeCharacter;
    const thread = localState.activeThread;
    if (!char || !thread) {
      return renderDiscoverView();
    }
    const allMsgs = Array.isArray(thread.messages) ? thread.messages : [];
    const maxVisible = Math.max(5, Number(thread.messagesToLoad || 40));
    const hiddenCount = Math.max(0, allMsgs.length - maxVisible);
    const msgs = hiddenCount > 0 ? allMsgs.slice(-maxVisible) : allMsgs;
    const memories = Array.isArray(thread.memories) ? thread.memories : [];
    const mood = localState.activeMoodState || thread.moodState || {
      affection: 38,
      tension: 22,
      humor: 44,
      trust: 40,
      moodLabel: 'Curioso & Atento',
      reactionHint: 'Observa suas palavras com atenção sutil.',
      pulseTone: 'calm',
    };
    const isNsfw = Boolean(char.nsfw || char.category === 'NSFW +18');
    const lastAssistantIdx = msgs.map((m) => m.role).lastIndexOf('assistant');
    const bgSrc = thread.chatBackgroundUrl || char.avatarUrl;
    const fontClass = `klyra-font-${localState.userSettings?.fontSize || 'medium'}`;
    const decorClass = `klyra-decor-${thread.decorationPreset || 'obsidian'}`;

    return `
      <div class="klyra-chat-shell polybuzz-chat-mode ${fontClass} ${decorClass} ${localState.cleanScreen ? 'is-clean-screen' : ''}" data-testid="klyra-chat-view">
        <div class="klyra-chat-backdrop ${localState.cleanScreenPaused ? 'is-paused' : ''}" aria-hidden="true">
          <img src="${esc(bgSrc)}" alt="" style="transform:scale(${localState.cleanScreen ? localState.cleanScreenZoom : 1.04});">
          <div class="klyra-chat-backdrop-scrim"></div>
        </div>

        ${localState.cleanScreen ? `
          <div class="klyra-clean-hud">
            <span class="klyra-clean-title">${esc(char.name)} · Tela Limpa</span>
            <div class="klyra-inline-btns">
              <button class="klyra-btn-secondary" id="klyraCleanZoomOut" type="button">− Zoom</button>
              <button class="klyra-btn-secondary" id="klyraCleanZoomIn" type="button">＋ Zoom</button>
              <button class="klyra-btn-secondary" id="klyraCleanPauseBtn" type="button">${localState.cleanScreenPaused ? '▶ Retomar' : '⏸ Pausar'}</button>
              <button class="klyra-cta-create" id="klyraExitCleanScreen" type="button">Voltar ao Chat</button>
            </div>
          </div>
        ` : `
          <header class="klyra-chat-header klyra-chat-header-slim">
            <div class="klyra-chat-char-info">
              <button class="klyra-btn-icon" id="klyraChatBackBtn" type="button" aria-label="Voltar para Explorar">←</button>
              <img class="klyra-chat-header-avatar klyra-chat-header-avatar-sm" src="${esc(char.avatarUrl)}" alt="${esc(char.name)}" data-klyra-profile="${esc(char.id)}" style="cursor:pointer;">
              <div class="klyra-chat-name-row" data-klyra-profile="${esc(char.id)}" style="cursor:pointer;">
                <h2>${esc(char.name)}</h2>
                ${isNsfw ? '<span class="klyra-nsfw-pill">+18</span>' : ''}
              </div>
            </div>
            <div class="klyra-chat-header-actions klyra-hud-pills">
              <button class="klyra-hud-chip" data-klyra-open-modal="affection" type="button" title="Nível de Afeição & Recompensas">
                ♥ Lv.${Number(thread.level || 1)} · D${Number(thread.dayCount || 1)}
              </button>
              <button class="klyra-hud-chip" data-klyra-open-modal="cards" type="button" title="Card List & Cenas">🃏 Cartas</button>
              <button class="klyra-hud-chip" data-klyra-open-modal="orbs" type="button" title="Orbs de Personalidade">✦ Orbs</button>
              <button class="klyra-hud-chip" data-klyra-open-modal="styles" type="button" title="Modo Chat/Novel & Estilos">${thread.writingMode === 'novel' ? '📖 Novel' : '💬 Chat'}</button>
              <button class="klyra-hud-chip" data-klyra-open-modal="memory" type="button" title="Memória Permanente">◇ (${memories.length})</button>
              <button class="klyra-hud-chip" id="klyraEnterCleanScreen" type="button" title="Tela Limpa & Zoom">⛶</button>
              <button class="klyra-hud-chip" data-klyra-open-modal="settings" type="button" title="Configurações do Bate-papo">⚙</button>
              <button class="klyra-hud-chip" data-klyra-open-modal="guide" type="button" title="Como Jogar">?</button>
            </div>
          </header>

          <div class="klyra-affection-strip" data-klyra-open-modal="affection" role="button" tabindex="0">
            <div class="klyra-affection-label">
              <span>${esc(mood.moodLabel || 'Atento')} · ${esc(mood.reactionHint || '')}</span>
              <strong class="tabular-nums">Afeição ${Number(thread.affectionPct || 24)}%</strong>
            </div>
            <div class="klyra-affection-meter"><span style="width:${Number(thread.affectionPct || 24)}%"></span></div>
          </div>

          <div class="klyra-chat-feed" id="klyraChatMessages" aria-live="polite">
            <div class="klyra-intro-scene-card">
              <div class="klyra-intro-head">
                <strong>Introdução · ${esc(char.relationshipToUser || char.category)}</strong>
                <span>${esc(char.creatorHandle || char.creatorName)}</span>
              </div>
              <p>${esc(char.sceneIntro || char.shortDescription)}</p>
              <small class="klyra-fiction-notice">História fictícia entre personagens IA · Tudo liberado gratuitamente.</small>
            </div>

            ${hiddenCount > 0 ? `
              <button class="klyra-btn-secondary" id="klyraLoadMoreMsgsBtn" type="button" style="align-self:center;">
                ↑ Carregar +20 mensagens anteriores (${hiddenCount} ocultas)
              </button>
            ` : ''}

            ${msgs.map((m, idx) => {
              const isUser = m.role === 'user';
              const isEditing = localState.editingMsgId === m.id;
              const isLastAssistant = !isUser && idx === lastAssistantIdx;
              const userDisplay = thread.userPersona?.name || hostCtx?.user?.displayName || 'Você';
              return `
                <div class="klyra-msg-row ${isUser ? 'user' : 'assistant'}" data-msg-id="${esc(m.id)}">
                  ${!isUser ? `<img class="klyra-msg-avatar" src="${esc(char.avatarUrl)}" alt="${esc(char.name)}">` : ''}
                  <div class="klyra-msg-col">
                    <div class="klyra-msg-meta">
                      <strong>${esc(isUser ? userDisplay : char.name)}</strong>
                      <span class="klyra-muted-inline tabular-nums">${esc(formatTime(m.createdAt))}</span>
                      ${m.edited ? '<span class="klyra-muted-inline">(editado)</span>' : ''}
                    </div>
                    ${isEditing ? `
                      <form class="klyra-msg-edit-form" data-klyra-edit-form="${esc(m.id)}">
                        <textarea class="klyra-edit-textarea" rows="3" maxlength="6000">${esc(m.text)}</textarea>
                        <div class="klyra-edit-actions">
                          <button class="klyra-cta-create" type="submit">Salvar</button>
                          <button class="klyra-btn-secondary" data-klyra-cancel-edit type="button">Cancelar</button>
                        </div>
                      </form>
                    ` : `
                      <div class="klyra-bubble ${isUser ? 'user' : 'assistant'}">
                        <div class="klyra-bubble-text">${formatRoleplayHtml(m.text)}</div>
                        ${m.imageUrl ? `<img class="klyra-bubble-scene" src="${esc(m.imageUrl)}" alt="Cena ilustrada">` : ''}
                      </div>
                      <div class="klyra-msg-tools">
                        ${!isUser ? `<button class="klyra-tool-btn klyra-tool-voice" data-klyra-speak-msg="${esc(m.id)}" type="button" title="Ouvir mensagem">🔊 Voz</button>` : ''}
                        <button class="klyra-tool-btn" data-klyra-media-msg="${esc(m.id)}" type="button" title="Anexar foto/GIF da galeria">🖼 Cena</button>
                        <button class="klyra-tool-btn" data-klyra-edit-msg="${esc(m.id)}" type="button">Editar</button>
                        ${!isUser ? `<button class="klyra-tool-btn" data-klyra-regen-msg="${esc(m.id)}" type="button" ${localState.chatBusy ? 'disabled' : ''}>Regenerar</button>` : ''}
                        <button class="klyra-tool-btn" data-klyra-export-story type="button" title="Baixar história .txt">📜 História</button>
                        ${allMsgs.length > 1 ? `<button class="klyra-tool-btn" data-klyra-del-msg="${esc(m.id)}" type="button" ${localState.chatBusy ? 'disabled' : ''}>Excluir</button>` : ''}
                        ${isLastAssistant ? `<button class="klyra-tool-btn" data-klyra-cont-msg="${esc(m.id)}" type="button" ${localState.chatBusy ? 'disabled' : ''}>▶ Continuar</button>` : ''}
                      </div>
                    `}
                  </div>
                </div>
              `;
            }).join('')}

            ${localState.chatBusy ? `
              <div class="klyra-msg-row assistant">
                <img class="klyra-msg-avatar" src="${esc(char.avatarUrl)}" alt="${esc(char.name)}">
                <div class="klyra-msg-col">
                  <div class="klyra-bubble assistant ${localState.streamText ? '' : 'klyra-typing'}">
                    <div id="klyraLiveStreamText">${localState.streamText ? formatRoleplayHtml(localState.streamText) : `<span class="klyra-typing-dots" aria-hidden="true"><span></span><span></span><span></span></span> <span>${esc(char.name)} está respondendo em tempo real…</span>`}</div>
                  </div>
                </div>
              </div>
            ` : ''}
          </div>

          ${localState.chatError ? `<div class="klyra-alert-error">${esc(localState.chatError)}</div>` : ''}
          ${localState.lastFallbackNotice === 'free-pool-congested' ? `
            <div class="klyra-fallback-note">✦ Modo Cena Contínua ativo enquanto os provedores externos respondem.</div>
          ` : ''}

          <div class="klyra-composer-helpers">
            <button class="klyra-helper-chip" id="klyraInsertActionBtn" type="button" title="Inserir ação entre asteriscos">*ação*</button>
            <button class="klyra-helper-chip" id="klyraInsertSpeechBtn" type="button" title="Inserir fala entre aspas">"fala"</button>
            <button class="klyra-helper-chip ${thread.autoVoice ? 'active' : ''}" id="klyraQuickAutoVoiceBtn" type="button">🔊 Auto: ${thread.autoVoice ? 'ON' : 'OFF'}</button>
            <button class="klyra-helper-chip" data-klyra-open-modal="settings" type="button">🖼 Alterar Fundo</button>
            ${thread.showContinueButton !== false ? `
              <button class="klyra-helper-chip klyra-helper-continue" id="klyraQuickContinueBtn" type="button" ${localState.chatBusy ? 'disabled' : ''}>▶ Continuar</button>
            ` : ''}
          </div>

          <form class="klyra-composer" id="klyraChatForm">
            <textarea
              id="klyraChatInput"
              rows="2"
              maxlength="3500"
              placeholder="Envie sua fala ou *ação* para ${esc(char.name)}…"
              aria-label="Mensagem para ${esc(char.name)}"
              ${localState.chatBusy ? 'disabled' : ''}
            ></textarea>
            <button class="klyra-send-btn" type="submit" ${localState.chatBusy ? 'disabled' : ''}>
              ${localState.chatBusy ? 'Enviando…' : 'Enviar'}
            </button>
          </form>
        `}

        ${renderChatModal()}
        ${localState.profileModal ? renderCharacterProfileModal() : ''}
      </div>
    `;
  }

  function renderCreateEditorView() {
    const f = localState.draftForm;
    const isGuest = !hostCtx?.user;
    const previewTags = String(f.tags || f.category || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 3)
      .map(esc)
      .join(' · ');

    const ownedChars = localState.characters.filter((c) => isOwnedByCurrentViewer(c));

    return `
      <div class="klyra-panel-section">
        <div class="klyra-section-head">
          <div>
            <h2>${localState.editingCharacterId ? 'Editar Personagem' : 'Criar Novo Personagem'}</h2>
            <p class="klyra-muted-sub">Configure capa em foto ou GIF animado, categoria (Mulheres, Futas, Trans, Femboy), relação com você, cena de introdução e bio.</p>
          </div>
          ${localState.editingCharacterId ? '<button class="klyra-btn-secondary" id="klyraNewCharResetBtn" type="button">＋ Criar Outro</button>' : ''}
        </div>

        ${isGuest ? `
          <div class="klyra-alert-info">
            <span>Você está no modo visitante. Entre com sua conta para publicar e gerenciar personagens.</span>
            <button class="klyra-cta-create" id="klyraEditorOpenAuthBtn" type="button">Entrar / Criar Conta</button>
          </div>
        ` : ''}

        <div class="klyra-editor-layout">
          <form class="klyra-editor-form" id="klyraCharForm">
            <div class="klyra-form-row">
              <label>Nome do Personagem
                <input id="klyraFormName" type="text" required maxlength="48" value="${esc(f.name)}" placeholder="Ex.: Milo Velvet">
              </label>
              <label>Categoria Principal
                <select id="klyraFormCategory">
                  ${['Mulheres', 'Futas', 'Trans', 'Femboy', 'Anime', 'Fantasy', 'Romance', 'OC', 'Sci-Fi', 'Drama', 'NSFW +18'].map((c) => `<option value="${esc(c)}" ${f.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                </select>
              </label>
            </div>

            <div class="klyra-form-row">
              <label>Tags (separadas por vírgula)
                <input id="klyraFormTags" type="text" maxlength="140" value="${esc(f.tags)}" placeholder="Ex.: Femboy, Anime, GIF, +18">
              </label>
              <label>Visibilidade
                <select id="klyraFormVisibility">
                  <option value="public" ${f.visibility !== 'private' ? 'selected' : ''}>Público (Explorar)</option>
                  <option value="private" ${f.visibility === 'private' ? 'selected' : ''}>Privado (Somente Você)</option>
                </select>
              </label>
            </div>

            <label>O que ele(a) é de você? (Relação)
              <input id="klyraFormRelationship" type="text" maxlength="180" value="${esc(f.relationshipToUser || '')}" placeholder="Ex.: Amiga secreta apaixonada / Chefe dominante / Namorado femboy">
            </label>

            <label>Cena de Introdução (Ambiente &amp; Momento)
              <textarea id="klyraFormSceneIntro" rows="2" maxlength="500" placeholder="Onde vocês estão e o que acabou de acontecer antes da primeira fala...">${esc(f.sceneIntro || '')}</textarea>
            </label>

            <label class="klyra-check-label">
              <input id="klyraFormNsfw" type="checkbox" ${(f.nsfw || f.category === 'NSFW +18') ? 'checked' : ''}>
              Conteúdo Adulto (+18 / NSFW) — libera temática madura e filtro +18
            </label>

            <label>Descrição Curta (exibida no card)
              <input id="klyraFormShortDesc" type="text" required maxlength="220" value="${esc(f.shortDescription)}" placeholder="Resumo atrativo em até 2 linhas...">
            </label>

            <label>Bio Completa do Personagem
              <textarea id="klyraFormBio" rows="3" maxlength="1200" placeholder="História de fundo, segredos, personalidade e dinâmica com você...">${esc(f.bio || '')}</textarea>
            </label>

            <label>Personalidade / Prompt do Personagem
              <textarea id="klyraFormPersona" rows="4" required maxlength="2600" placeholder="Defina história, traços, tom de voz e como o personagem reage às suas provocações...">${esc(f.persona)}</textarea>
            </label>

            <label>Saudação Inicial
              <textarea id="klyraFormGreeting" rows="3" maxlength="900" placeholder="*Descreva a ação inicial...*&#10;&#10;&quot;Primeira fala do personagem&quot;">${esc(f.greeting)}</textarea>
            </label>

            <div class="klyra-avatar-picker-block">
              <div class="klyra-drawer-head">
                <strong>Capa / Avatar (Fotos Reais, GIFs Animados ou Link HTTPS)</strong>
                <label class="klyra-btn-secondary klyra-upload-label">
                  ↑ Foto ou GIF
                  <input id="klyraFormAvatarUpload" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
                </label>
              </div>
              <label style="margin-top:6px;">Colar URL externa (HTTPS de foto ou GIF)
                <input id="klyraFormAvatarUrl" type="url" maxlength="1500" value="${/^https:\/\//i.test(f.avatarUrl) ? esc(f.avatarUrl) : ''}" placeholder="https://exemplo.com/personagem.gif">
              </label>
              <div class="klyra-preset-avatars">
                ${STARTER_AVATAR_PRESETS.map((p) => `
                  <button
                    class="klyra-preset-thumb ${f.avatarUrl === p.url ? 'active' : ''}"
                    data-klyra-pick-avatar="${esc(p.url)}"
                    type="button"
                    title="${esc(p.label)}"
                  >
                    <img src="${esc(p.url)}" alt="${esc(p.label)}">
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="klyra-form-actions">
              <button class="klyra-cta-create" type="submit">${localState.editingCharacterId ? 'Salvar Alterações' : 'Publicar Personagem'}</button>
              ${localState.editingCharacterId ? `
                <button class="klyra-btn-danger" id="klyraDeleteEditingCharBtn" type="button">Excluir Personagem</button>
              ` : ''}
            </div>
          </form>

          <aside class="klyra-editor-preview">
            <p class="klyra-muted-inline">Prévia do Card (suporta GIF animado)</p>
            <div class="klyra-char-card klyra-preview-card">
              <div class="klyra-card-media">
                <img id="klyraPreviewImg" src="${esc(f.avatarUrl)}" alt="Prévia do personagem">
                <div class="klyra-card-top-meta">
                  <div class="klyra-card-top-left">
                    <span class="klyra-nsfw-pill" id="klyraPreviewNsfw" style="${(f.nsfw || f.category === 'NSFW +18') ? '' : 'display:none;'}">+18</span>
                  </div>
                </div>
              </div>
              <div class="klyra-card-body">
                <div class="klyra-card-title-row">
                  <h3 id="klyraPreviewName">${esc(f.name || 'Novo Personagem')}</h3>
                  <span class="klyra-cat-inline" id="klyraPreviewCat">${esc(f.category)}</span>
                </div>
                <div class="klyra-card-meta-line">
                  <span class="klyra-creator-tag">@${esc(hostCtx?.user?.username || 'criador')}</span>
                </div>
                <p class="klyra-card-desc" id="klyraPreviewDesc">${esc(f.shortDescription || 'Sua descrição curta aparecerá aqui...')}</p>
                <p class="klyra-card-tags" id="klyraPreviewTags">${previewTags || esc(f.category)}</p>
              </div>
            </div>
          </aside>
        </div>

        ${ownedChars.length > 0 ? `
          <div class="klyra-owned-list">
            <h3>Personagens Editáveis (${ownedChars.length})</h3>
            <div class="klyra-owned-grid">
              ${ownedChars.map((c) => `
                <div class="klyra-owned-item">
                  <img src="${esc(c.avatarUrl)}" alt="${esc(c.name)}">
                  <div>
                    <strong>${esc(c.name)}</strong>
                    <span>${esc(c.category)} · ${c.visibility === 'private' ? 'Privado' : 'Público'}</span>
                  </div>
                  <button class="klyra-btn-secondary" data-klyra-edit-char="${esc(c.id)}" type="button">Editar</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderGalleryView() {
    const items = localState.gallery || [];
    const filtered = localState.galleryFilterChar === 'all'
      ? items
      : items.filter((g) => g.characterId === localState.galleryFilterChar);

    return `
      <div class="klyra-panel-section">
        <div class="klyra-section-head">
          <div>
            <h2>Galeria de Fotos &amp; GIFs Reais</h2>
            <p class="klyra-muted-sub">Acervo real de fotos e GIFs animados dos personagens. Envie novos arquivos ou adicione por link HTTPS.</p>
          </div>
          <label class="klyra-btn-secondary klyra-upload-label">
            ↑ Enviar Fotos / GIFs (Lote)
            <input id="klyraGalleryUpload" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
          </label>
        </div>

        <form class="klyra-studio-card" id="klyraGalleryUrlForm">
          <div class="klyra-form-row">
            <label>Personagem Vinculado
              <select id="klyraGalCharSelect">
                <option value="">Acervo Geral</option>
                ${localState.characters.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}
              </select>
            </label>
            <label>Título da Mídia
              <input id="klyraGalTitleInput" type="text" maxlength="64" placeholder="Ex.: Milo · Cena Violeta">
            </label>
          </div>
          <div class="klyra-inline-form">
            <input id="klyraGalUrlInput" type="url" required maxlength="1500" placeholder="Cole URL HTTPS de foto ou GIF real (ex.: https://.../imagem.gif)" aria-label="URL da foto ou GIF">
            <button class="klyra-cta-create" type="submit">＋ Adicionar à Galeria</button>
          </div>
        </form>

        <div class="klyra-cat-strip" style="margin-top:16px;">
          <button class="klyra-cat-btn ${localState.galleryFilterChar === 'all' ? 'active' : ''}" data-klyra-gal-filter="all" type="button">Todas (${items.length})</button>
          ${localState.characters.slice(0, 8).map((c) => `
            <button class="klyra-cat-btn ${localState.galleryFilterChar === c.id ? 'active' : ''}" data-klyra-gal-filter="${esc(c.id)}" type="button">${esc(c.name)}</button>
          `).join('')}
        </div>

        <div class="klyra-gallery-grid" data-testid="klyra-gallery-grid">
          ${filtered.map((g) => `
            <article class="klyra-gallery-card">
              <button class="klyra-gallery-img-btn" data-klyra-lightbox="${esc(g.id)}" type="button" aria-label="Ampliar ${esc(g.title)}">
                <img src="${esc(g.imageUrl)}" alt="${esc(g.title)}" loading="lazy">
                ${isGifAsset(g.imageUrl) ? '<span class="klyra-gif-badge">GIF</span>' : ''}
              </button>
              <div class="klyra-gallery-meta">
                <strong>${esc(g.title)}</strong>
                <span>${esc(g.characterName)} · ${esc(g.style)}</span>
              </div>
            </article>
          `).join('')}
        </div>

        ${localState.lightboxItem ? `
          <div class="klyra-modal-backdrop" id="klyraLightboxBackdrop" role="dialog" aria-modal="true" aria-label="${esc(localState.lightboxItem.title)}">
            <div class="klyra-modal-card">
              <div class="klyra-modal-head">
                <div>
                  <h3>${esc(localState.lightboxItem.title)}</h3>
                  <span class="klyra-muted-inline">${esc(localState.lightboxItem.characterName)} · ${esc(localState.lightboxItem.style)}</span>
                </div>
                <button class="klyra-btn-icon" id="klyraCloseLightbox" type="button" aria-label="Fechar visualização">×</button>
              </div>
              <img class="klyra-lightbox-img" src="${esc(localState.lightboxItem.imageUrl)}" alt="${esc(localState.lightboxItem.title)}">
              ${localState.lightboxItem.prompt ? `<p class="klyra-muted-sub">${esc(localState.lightboxItem.prompt)}</p>` : ''}
              <div class="klyra-modal-actions">
                <a class="klyra-btn-secondary" href="${esc(localState.lightboxItem.imageUrl)}" download="${esc(localState.lightboxItem.id)}.png">Baixar Imagem</a>
                <button class="klyra-cta-create" id="klyraUseAsAvatarBtn" type="button">Usar como Avatar</button>
                ${(isCreatorUiAllowed() || (hostCtx?.user?.id && localState.lightboxItem.creatorId === hostCtx.user.id)) ? `
                  <button class="klyra-btn-danger" id="klyraDeleteGalleryBtn" type="button">Excluir Arte</button>
                ` : ''}
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderUserProfileHubView() {
    const us = localState.userSettings || {};
    const user = hostCtx?.user;
    const owned = localState.characters.filter((c) => isOwnedByCurrentViewer(c));

    return `
      <div class="klyra-panel-section">
        <div class="klyra-section-head">
          <div>
            <h2>☺ Meu Perfil &amp; Criar Hub</h2>
            <p class="klyra-muted-sub">Gerencie sua persona padrão, personagens criados, assinaturas e preferências de leitura.</p>
          </div>
          <button class="klyra-cta-create" data-klyra-tab="create" type="button">＋ Criar Personagem</button>
        </div>

        <div class="klyra-studio-card">
          <div class="klyra-drawer-head">
            <div>
              <strong>${esc(user?.displayName || 'Visitante KlyraTalk')}</strong>
              <span class="klyra-muted-inline" style="display:block;">@${esc(user?.username || 'visitante')} · ${localState.threads.length} conversas · ${localState.favoriteIds.length} favoritos · ${localState.subscriptions.length} seguindo</span>
            </div>
            <span class="klyra-cat-inline">100% Gratuito</span>
          </div>
        </div>

        <form class="klyra-studio-card" id="klyraUserSettingsForm">
          <h3>Configurações do KlyraTalk</h3>
          <div class="klyra-form-row">
            <label>Idioma da Interface
              <select id="klyraUsLanguage">
                <option value="pt-BR" ${us.language === 'pt-BR' ? 'selected' : ''}>Português (Brasil)</option>
                <option value="en-US" ${us.language === 'en-US' ? 'selected' : ''}>English</option>
                <option value="es-ES" ${us.language === 'es-ES' ? 'selected' : ''}>Español</option>
              </select>
            </label>
            <label>Tamanho da Fonte no Chat
              <select id="klyraUsFontSize">
                <option value="small" ${us.fontSize === 'small' ? 'selected' : ''}>Pequena</option>
                <option value="medium" ${us.fontSize === 'medium' ? 'selected' : ''}>Média (Padrão)</option>
                <option value="large" ${us.fontSize === 'large' ? 'selected' : ''}>Grande</option>
              </select>
            </label>
          </div>
          <label>Persona Padrão (Seu Nome nos Chats)
            <input id="klyraUsPersonaName" type="text" maxlength="48" value="${esc(us.personaName || '')}" placeholder="Ex.: Felipe">
          </label>
          <label>Descrição Padrão da Persona
            <textarea id="klyraUsPersonaBio" rows="2" maxlength="500" placeholder="Como você se apresenta nas histórias...">${esc(us.personaBio || '')}</textarea>
          </label>
          <label class="klyra-check-label">
            <input id="klyraUsEnterToSend" type="checkbox" ${us.enterToSend !== false ? 'checked' : ''}>
            Pressionar Enter para Enviar mensagem
          </label>
          <label class="klyra-check-label">
            <input id="klyraUsPureMode" type="checkbox" ${us.pureMode ? 'checked' : ''}>
            Modo Puro (ocultar personagens +18 do Explorar)
          </label>
          <label class="klyra-check-label">
            <input id="klyraUsParental" type="checkbox" ${us.parentalControl ? 'checked' : ''}>
            Controle Parental estrito (+18 bloqueado)
          </label>
          <button class="klyra-cta-create" type="submit" style="align-self:flex-start;">Salvar Preferências do Perfil</button>
        </form>

        ${(() => {
          const hubTab = localState.criarHubTab || 'all';
          const voicePresets = Array.isArray(us.voicePresets) ? us.voicePresets : [];
          const ownedArt = localState.gallery.filter((g) => isCreatorUiAllowed() || (user?.id && g.creatorId === user.id)).slice(0, 12);
          return `
            <div class="klyra-owned-list">
              <div class="klyra-section-head">
                <h3>Criar Hub (${owned.length + ownedArt.length + voicePresets.length})</h3>
                <div class="klyra-hub-tabs" role="tablist" aria-label="Categorias do Criar Hub">
                  <button class="klyra-cat-btn ${hubTab === 'all' ? 'active' : ''}" data-klyra-hub-tab="all" type="button">Todos</button>
                  <button class="klyra-cat-btn ${hubTab === 'characters' ? 'active' : ''}" data-klyra-hub-tab="characters" type="button">Personagens (${owned.length})</button>
                  <button class="klyra-cat-btn ${hubTab === 'image' ? 'active' : ''}" data-klyra-hub-tab="image" type="button">Imagem (${ownedArt.length})</button>
                  <button class="klyra-cat-btn ${hubTab === 'voice' ? 'active' : ''}" data-klyra-hub-tab="voice" type="button">Voz (${voicePresets.length})</button>
                </div>
              </div>

              ${(hubTab === 'all' || hubTab === 'characters') ? `
                <div class="klyra-hub-section">
                  <div class="klyra-owned-grid">
                    ${owned.length === 0 ? '<p class="klyra-muted-sub">Você ainda não criou nenhum personagem próprio.</p>' : owned.map((c) => `
                      <div class="klyra-owned-item">
                        <img src="${esc(c.avatarUrl)}" alt="${esc(c.name)}">
                        <div>
                          <strong>${esc(c.name)}</strong>
                          <span>${esc(c.category)} · 💬 ${Number(c.chatCount || 0)} · ♥ ${Number(c.favoriteCount || 0)}</span>
                        </div>
                        <div class="klyra-inline-btns">
                          <button class="klyra-btn-secondary" data-klyra-open-chat="${esc(c.id)}" type="button">Chat</button>
                          <button class="klyra-btn-secondary" data-klyra-edit-char="${esc(c.id)}" type="button">Editar</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : ''}

              ${(hubTab === 'all' || hubTab === 'image') ? `
                <div class="klyra-hub-section" style="margin-top:16px;">
                  <div class="klyra-drawer-head" style="margin-bottom:8px;">
                    <strong>Mídias &amp; GIFs na Galeria (${ownedArt.length})</strong>
                    <button class="klyra-btn-secondary" data-klyra-tab="gallery" type="button">＋ Gerenciar na Galeria</button>
                  </div>
                  <div class="klyra-preset-avatars">
                    ${ownedArt.map((g) => `
                      <button class="klyra-preset-thumb" data-klyra-hub-art="${esc(g.id)}" type="button" title="${esc(g.title)}">
                        <img src="${esc(g.imageUrl)}" alt="${esc(g.title)}">
                      </button>
                    `).join('')}
                  </div>
                </div>
              ` : ''}

              ${(hubTab === 'all' || hubTab === 'voice') ? `
                <div class="klyra-hub-section" style="margin-top:16px;">
                  <form class="klyra-studio-card" id="klyraVoicePresetForm">
                    <strong>Vozes Personalizadas no KlyraTalk (${voicePresets.length})</strong>
                    <div class="klyra-form-row">
                      <label>Nome do Preset de Voz
                        <input id="klyraVpName" type="text" required maxlength="48" placeholder="Ex.: Voz Suave Noturna">
                      </label>
                      <label>Motor
                        <select id="klyraVpEngine">
                          <option value="nexus_clone">Voz Clonada NEXUS</option>
                          <option value="gemini_tts">Gemini Neural TTS</option>
                          <option value="browser_ptbr">Navegador PT-BR</option>
                        </select>
                      </label>
                      <label>Velocidade (0.8x–1.3x)
                        <input id="klyraVpSpeed" type="number" min="0.8" max="1.3" step="0.05" value="1">
                      </label>
                    </div>
                    <label>Referência de Tom / Estilo Vocal
                      <input id="klyraVpHint" type="text" maxlength="160" placeholder="Ex.: Tom grave, pausado e envolvente">
                    </label>
                    <button class="klyra-cta-create" type="submit" style="align-self:flex-start;">＋ Salvar Voz no Hub</button>
                  </form>
                  ${voicePresets.length === 0 ? '<p class="klyra-muted-sub" style="margin-top:8px;">Nenhuma voz customizada salva ainda.</p>' : `
                    <div class="klyra-owned-grid" style="margin-top:10px;">
                      ${voicePresets.map((vp) => `
                        <div class="klyra-voice-preset-card">
                          <div>
                            <strong>🎙 ${esc(vp.name)}</strong>
                            <span>${esc(vp.engine)} · ${esc(vp.speed)}x${vp.voiceHint ? ` · ${esc(vp.voiceHint)}` : ''}</span>
                          </div>
                          <button class="klyra-btn-danger" data-klyra-del-vp="${esc(vp.id)}" type="button">Excluir</button>
                        </div>
                      `).join('')}
                    </div>
                  `}
                </div>
              ` : ''}
            </div>
          `;
        })()}
      </div>
    `;
  }

  function renderCreatorGlobalRulesView() {
    if (!isCreatorUiAllowed()) {
      return renderDiscoverView();
    }
    const rules = localState.globalRules || [];
    const activeCount = rules.filter((r) => r.enabled).length;
    const rf = localState.ruleForm;

    return `
      <div class="klyra-panel-section" data-testid="klyra-global-rules-panel">
        <div class="klyra-section-head">
          <div>
            <h2>Painel Administrativo · Regras Globais do KlyraTalk</h2>
            <p class="klyra-muted-sub">Exclusivo de ${esc(CREATOR_EMAIL)}. Atualmente ${activeCount} regra(s) ativa(s) injetada(s) automaticamente no system prompt de todas as conversas.</p>
          </div>
        </div>

        <form class="klyra-studio-card" id="klyraGlobalRuleForm">
          <div class="klyra-form-row">
            <label>Título da Regra
              <input id="klyraRuleTitle" type="text" required maxlength="80" value="${esc(rf.title)}" placeholder="Ex.: Coerência Narrativa Global">
            </label>
            <label>Prioridade (1–999)
              <input id="klyraRulePriority" type="number" min="1" max="999" value="${esc(rf.priority)}">
            </label>
          </div>
          <label>Diretriz Injetada no System Prompt
            <textarea id="klyraRuleDirective" rows="4" required maxlength="1500" placeholder="Instrução aplicada globalmente em todos os chats do KlyraTalk...">${esc(rf.directive)}</textarea>
          </label>
          <div class="klyra-form-actions">
            <label class="klyra-check-label">
              <input id="klyraRuleEnabled" type="checkbox" ${rf.enabled ? 'checked' : ''}>
              Regra Ativa Imediatamente
            </label>
            <div class="klyra-inline-btns">
              ${localState.editingRuleId ? '<button class="klyra-btn-secondary" id="klyraCancelRuleEdit" type="button">Cancelar Edição</button>' : ''}
              <button class="klyra-cta-create" type="submit">${localState.editingRuleId ? 'Atualizar Regra Global' : 'Criar Regra Global'}</button>
            </div>
          </div>
        </form>

        <div class="klyra-rules-list">
          ${rules.length === 0 ? '<p class="klyra-muted-sub">Nenhuma regra global configurada.</p>' : rules.map((r) => `
            <article class="klyra-rule-card ${r.enabled ? 'active' : 'paused'}" data-rule-id="${esc(r.id)}">
              <div class="klyra-rule-head">
                <div>
                  <strong>${esc(r.title)}</strong>
                  <span class="klyra-muted-inline tabular-nums">Prioridade ${r.priority} · ${r.enabled ? 'Ativa no System Prompt' : 'Pausada'}</span>
                </div>
                <div class="klyra-inline-btns">
                  <button class="klyra-btn-secondary" data-klyra-toggle-rule="${esc(r.id)}" type="button">${r.enabled ? 'Desativar' : 'Ativar'}</button>
                  <button class="klyra-btn-secondary" data-klyra-edit-rule="${esc(r.id)}" type="button">Editar</button>
                  ${localState.confirmDeleteRuleId === r.id ? `
                    <button class="klyra-btn-danger" data-klyra-confirm-del-rule="${esc(r.id)}" type="button">Confirmar Exclusão</button>
                    <button class="klyra-btn-secondary" data-klyra-cancel-del-rule type="button">Cancelar</button>
                  ` : `
                    <button class="klyra-btn-danger" data-klyra-del-rule="${esc(r.id)}" type="button">Excluir</button>
                  `}
                </div>
              </div>
              <p class="klyra-rule-body">${esc(r.directive)}</p>
            </article>
          `).join('')}
        </div>
      </div>
    `;
  }

  function render() {
    if (!hostEl) return;

    const prevActive = document.activeElement;
    const preserveSearchFocus = prevActive && prevActive.id === 'klyraSearchInput';
    const selStart = preserveSearchFocus && typeof prevActive.selectionStart === 'number' ? prevActive.selectionStart : null;
    const selEnd = preserveSearchFocus && typeof prevActive.selectionEnd === 'number' ? prevActive.selectionEnd : null;

    let bodyHtml = '';
    if (localState.tab === 'chats') bodyHtml = renderChatsListView();
    else if (localState.tab === 'chat') bodyHtml = renderChat1on1View();
    else if (localState.tab === 'create') bodyHtml = renderCreateEditorView();
    else if (localState.tab === 'gallery') bodyHtml = renderGalleryView();
    else if (localState.tab === 'profile') bodyHtml = renderUserProfileHubView();
    else if (localState.tab === 'rules' && isCreatorUiAllowed()) bodyHtml = renderCreatorGlobalRulesView();
    else bodyHtml = renderDiscoverView();

    hostEl.innerHTML = `
      <div class="klyra-shell" data-klyra-active-tab="${esc(localState.tab)}">
        <aside class="klyra-sidebar" aria-label="Navegação do KlyraTalk">
          <div class="klyra-brand-head">
            <span class="klyra-logo-dot" aria-hidden="true">K</span>
            <div>
              <strong>KlyraTalk</strong>
              <small>Personagens IA · Livre</small>
            </div>
          </div>
          <nav class="klyra-nav-list">
            ${renderNavButtons()}
          </nav>
          <div class="klyra-sidebar-foot">
            <span class="klyra-muted-inline">${localState.aiConfigured ? 'SSE Streaming · Ativo' : 'Modo Cena Contínua'}</span>
          </div>
        </aside>

        <div class="klyra-main">
          ${bodyHtml}
        </div>

        <nav class="klyra-bottom-nav" aria-label="Navegação rápida KlyraTalk">
          ${renderNavButtons(true)}
        </nav>
      </div>
    `;

    bindInteractions();

    if (preserveSearchFocus) {
      const nextInput = hostEl.querySelector('#klyraSearchInput');
      if (nextInput) {
        nextInput.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null && typeof nextInput.setSelectionRange === 'function') {
          try { nextInput.setSelectionRange(selStart, selEnd); } catch {}
        }
      }
    }
  }

  function bindInteractions() {
    if (!hostEl) return;

    hostEl.querySelectorAll('button[data-klyra-tab]').forEach((btn) => {
      btn.onclick = () => {
        const next = btn.dataset.klyraTab;
        if (next === 'nexus_rules' || next === 'rules') {
          window.NexusOpenAppRulesModal?.();
          return;
        }
        localState.tab = next;
        if (next === 'create' && !localState.editingCharacterId) {
          localState.draftForm = {
            name: '',
            category: 'Mulheres',
            nsfw: false,
            tags: '',
            relationshipToUser: '',
            sceneIntro: '',
            bio: '',
            shortDescription: '',
            persona: '',
            greeting: '',
            avatarUrl: STARTER_AVATAR_PRESETS[0].url,
            visibility: 'public',
          };
        }
        render();
      };
    });

    // Discover Feed / Sort / Filter
    hostEl.querySelectorAll('[data-klyra-feed]').forEach((btn) => {
      btn.onclick = () => {
        localState.feedMode = btn.dataset.klyraFeed;
        loadOverview();
      };
    });
    hostEl.querySelectorAll('[data-klyra-sort]').forEach((btn) => {
      btn.onclick = () => {
        localState.sortBy = btn.dataset.klyraSort;
        loadOverview();
      };
    });
    const searchInput = hostEl.querySelector('#klyraSearchInput');
    if (searchInput) {
      searchInput.oninput = (e) => {
        localState.searchQuery = e.target.value;
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => loadOverview(), 160);
      };
    }
    const clearSearchBtn = hostEl.querySelector('#klyraClearSearch');
    if (clearSearchBtn) {
      clearSearchBtn.onclick = () => {
        localState.searchQuery = '';
        loadOverview();
      };
    }
    const quickCreate = hostEl.querySelector('#klyraQuickCreateBtn');
    if (quickCreate) {
      quickCreate.onclick = () => {
        localState.editingCharacterId = null;
        localState.tab = 'create';
        render();
      };
    }
    const resetDiscover = hostEl.querySelector('#klyraResetDiscover');
    if (resetDiscover) {
      resetDiscover.onclick = () => {
        localState.searchQuery = '';
        localState.activeCategory = 'Popular';
        localState.feedMode = 'explore';
        localState.sortBy = 'popular';
        loadOverview();
      };
    }
    hostEl.querySelectorAll('[data-klyra-cat]').forEach((btn) => {
      btn.onclick = () => {
        localState.activeCategory = btn.dataset.klyraCat;
        loadOverview();
      };
    });
    hostEl.querySelectorAll('[data-klyra-fav]').forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        try {
          const res = await apiPost('toggle_favorite', { characterId: btn.dataset.klyraFav });
          localState.favoriteIds = res.favoritedIds || localState.favoriteIds;
          const target = localState.characters.find((c) => c.id === btn.dataset.klyraFav);
          if (target) target.favoriteCount = res.favoriteCount;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });
    hostEl.querySelectorAll('[data-klyra-open-chat]').forEach((btn) => {
      btn.onclick = () => openCharacterChat(btn.dataset.klyraOpenChat);
    });
    hostEl.querySelectorAll('[data-klyra-profile]').forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        openCharacterProfile(el.dataset.klyraProfile);
      };
    });
    const nsfwToggleBtn = hostEl.querySelector('#klyraNsfwToggleBtn');
    if (nsfwToggleBtn) {
      nsfwToggleBtn.onclick = () => {
        localState.nsfwEnabled = !localState.nsfwEnabled;
        loadOverview();
      };
    }
    hostEl.querySelectorAll('[data-klyra-edit-char]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const char = localState.characters.find((c) => c.id === btn.dataset.klyraEditChar);
        if (!char) return;
        localState.editingCharacterId = char.id;
        localState.draftForm = {
          name: char.name,
          category: char.category,
          nsfw: Boolean(char.nsfw || char.category === 'NSFW +18'),
          tags: (char.tags || []).join(', '),
          relationshipToUser: char.relationshipToUser || '',
          sceneIntro: char.sceneIntro || '',
          bio: char.bio || '',
          shortDescription: char.shortDescription,
          persona: char.persona,
          greeting: char.greeting,
          avatarUrl: char.avatarUrl,
          visibility: char.visibility || 'public',
        };
        localState.tab = 'create';
        render();
      };
    });

    // Character Profile Modal bindings
    const profileBackdrop = hostEl.querySelector('#klyraProfileModalBackdrop');
    if (profileBackdrop) {
      profileBackdrop.onclick = (e) => {
        if (e.target === profileBackdrop) {
          localState.profileModal = null;
          render();
        }
      };
    }
    const closeProfBtn = hostEl.querySelector('#klyraCloseProfileModal');
    if (closeProfBtn) {
      closeProfBtn.onclick = () => {
        localState.profileModal = null;
        render();
      };
    }
    const profStartBtn = hostEl.querySelector('#klyraProfileStartChatBtn');
    if (profStartBtn && localState.profileModal?.character) {
      profStartBtn.onclick = () => openCharacterChat(localState.profileModal.character.id);
    }
    const profRemixBtn = hostEl.querySelector('#klyraProfileRemixBtn');
    if (profRemixBtn && localState.profileModal?.character) {
      profRemixBtn.onclick = () => {
        const char = localState.profileModal.character;
        localState.editingCharacterId = null;
        localState.draftForm = {
          name: `${char.name} (Remix)`.slice(0, 48),
          category: char.category || 'Mulheres',
          nsfw: Boolean(char.nsfw || char.category === 'NSFW +18'),
          tags: (char.tags || []).join(', '),
          relationshipToUser: char.relationshipToUser || '',
          sceneIntro: char.sceneIntro || '',
          bio: char.bio || '',
          shortDescription: char.shortDescription || '',
          persona: char.persona || '',
          greeting: char.greeting || '',
          avatarUrl: char.avatarUrl || STARTER_AVATAR_PRESETS[0].url,
          visibility: 'public',
        };
        localState.profileModal = null;
        localState.tab = 'create';
        notify(`Remixando "${char.name}" — personalize e publique!`);
        render();
      };
    }
    const profSubBtn = hostEl.querySelector('#klyraProfileSubBtn');
    if (profSubBtn) {
      profSubBtn.onclick = async () => {
        try {
          const res = await apiPost('toggle_subscription', { creatorHandle: profSubBtn.dataset.handle });
          localState.subscriptions = res.subscriptions || localState.subscriptions;
          if (localState.profileModal) localState.profileModal.isSubscribed = res.subscribed;
          notify(res.subscribed ? 'Criador seguido!' : 'Deixou de seguir criador.');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    const profBlockBtn = hostEl.querySelector('#klyraProfileBlockBtn');
    if (profBlockBtn && localState.profileModal?.character) {
      profBlockBtn.onclick = async () => {
        try {
          const res = await apiPost('toggle_block', { characterId: localState.profileModal.character.id });
          localState.blockedIds = res.blockedIds || localState.blockedIds;
          localState.profileModal = null;
          notify(res.blocked ? 'Personagem bloqueado.' : 'Personagem desbloqueado.');
          await loadOverview();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    const profReportBtn = hostEl.querySelector('#klyraProfileReportBtn');
    if (profReportBtn && localState.profileModal?.character) {
      profReportBtn.onclick = () => {
        localState.activeCharacter = localState.profileModal.character;
        localState.profileModal = null;
        localState.activeChatModal = 'report';
        render();
      };
    }
    const profCommentForm = hostEl.querySelector('#klyraProfileCommentForm');
    if (profCommentForm && localState.profileModal?.character) {
      profCommentForm.onsubmit = async (e) => {
        e.preventDefault();
        const inp = hostEl.querySelector('#klyraProfileCommentInput');
        const txt = (inp?.value || '').trim();
        if (!txt) return;
        try {
          const res = await apiPost('post_comment', {
            characterId: localState.profileModal.character.id,
            text: txt,
          });
          localState.profileModal.comments = res.comments || [];
          localState.commentsCountByChar[localState.profileModal.character.id] = localState.profileModal.comments.length;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    hostEl.querySelectorAll('[data-klyra-like-cmt]').forEach((btn) => {
      btn.onclick = async () => {
        if (!localState.profileModal?.character) return;
        try {
          const res = await apiPost('like_comment', {
            characterId: localState.profileModal.character.id,
            commentId: btn.dataset.klyraLikeCmt,
          });
          localState.profileModal.comments = res.comments || [];
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });
    hostEl.querySelectorAll('[data-klyra-del-cmt]').forEach((btn) => {
      btn.onclick = async () => {
        if (!localState.profileModal?.character) return;
        try {
          const res = await apiPost('delete_comment', {
            characterId: localState.profileModal.character.id,
            commentId: btn.dataset.klyraDelCmt,
          });
          localState.profileModal.comments = res.comments || [];
          localState.commentsCountByChar[localState.profileModal.character.id] = localState.profileModal.comments.length;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });

    // 1:1 Chat Top HUD & Clean Screen
    const chatBackBtn = hostEl.querySelector('#klyraChatBackBtn');
    if (chatBackBtn) {
      chatBackBtn.onclick = () => {
        localState.tab = 'discover';
        render();
      };
    }
    const enterClean = hostEl.querySelector('#klyraEnterCleanScreen');
    if (enterClean) {
      enterClean.onclick = () => {
        localState.cleanScreen = true;
        render();
      };
    }
    const exitClean = hostEl.querySelector('#klyraExitCleanScreen');
    if (exitClean) {
      exitClean.onclick = () => {
        localState.cleanScreen = false;
        localState.cleanScreenZoom = 1;
        render();
      };
    }
    const zoomIn = hostEl.querySelector('#klyraCleanZoomIn');
    if (zoomIn) {
      zoomIn.onclick = () => {
        localState.cleanScreenZoom = Math.min(2, Number((localState.cleanScreenZoom + 0.15).toFixed(2)));
        render();
      };
    }
    const zoomOut = hostEl.querySelector('#klyraCleanZoomOut');
    if (zoomOut) {
      zoomOut.onclick = () => {
        localState.cleanScreenZoom = Math.max(0.85, Number((localState.cleanScreenZoom - 0.15).toFixed(2)));
        render();
      };
    }
    const pauseClean = hostEl.querySelector('#klyraCleanPauseBtn');
    if (pauseClean) {
      pauseClean.onclick = () => {
        localState.cleanScreenPaused = !localState.cleanScreenPaused;
        render();
      };
    }

    hostEl.querySelectorAll('[data-klyra-open-modal]').forEach((btn) => {
      btn.onclick = () => {
        const target = btn.dataset.klyraOpenModal;
        if (target === 'orbs' && localState.activeThread?.orbs) {
          localState.orbsDraft = { ...DEFAULT_ORBS, ...localState.activeThread.orbs };
        }
        localState.activeChatModal = target;
        render();
      };
    });

    const loadMoreBtn = hostEl.querySelector('#klyraLoadMoreMsgsBtn');
    if (loadMoreBtn && localState.activeThread && localState.activeCharacter) {
      loadMoreBtn.onclick = async () => {
        const nextCount = Math.min(100, Number(localState.activeThread.messagesToLoad || 40) + 20);
        try {
          const res = await apiPost('update_thread_settings', {
            characterId: localState.activeCharacter.id,
            settings: { messagesToLoad: nextCount },
          });
          localState.activeThread = res.thread;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    // Chat composer & streaming actions
    const chatForm = hostEl.querySelector('#klyraChatForm');
    const chatInput = hostEl.querySelector('#klyraChatInput');
    if (chatInput && chatForm) {
      chatInput.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey && localState.userSettings?.enterToSend !== false) {
          e.preventDefault();
          chatForm.requestSubmit();
        }
      };
    }
    const insertActionBtn = hostEl.querySelector('#klyraInsertActionBtn');
    if (insertActionBtn && chatInput) {
      insertActionBtn.onclick = () => {
        const cur = chatInput.value || '';
        chatInput.value = cur ? `${cur.trim()} * *` : '*sorrio devagar e me aproximo* ';
        chatInput.focus();
      };
    }
    const insertSpeechBtn = hostEl.querySelector('#klyraInsertSpeechBtn');
    if (insertSpeechBtn && chatInput) {
      insertSpeechBtn.onclick = () => {
        const cur = chatInput.value || '';
        chatInput.value = cur ? `${cur.trim()} ""` : '"';
        chatInput.focus();
      };
    }
    const quickAutoVoice = hostEl.querySelector('#klyraQuickAutoVoiceBtn');
    if (quickAutoVoice && localState.activeThread && localState.activeCharacter) {
      quickAutoVoice.onclick = async () => {
        try {
          const res = await apiPost('update_thread_settings', {
            characterId: localState.activeCharacter.id,
            settings: { autoVoice: !localState.activeThread.autoVoice },
          });
          localState.activeThread = res.thread;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    const handleContinueTrigger = () => {
      if (localState.chatBusy || !localState.activeCharacter) return;
      if (localState.activeThread?.confirmBeforeContinue) {
        localState.activeChatModal = 'confirm_continue';
        render();
        return;
      }
      executeContinueTurn();
    };

    const quickContinueBtn = hostEl.querySelector('#klyraQuickContinueBtn');
    if (quickContinueBtn) {
      quickContinueBtn.onclick = handleContinueTrigger;
    }

    if (chatForm && localState.activeCharacter) {
      chatForm.onsubmit = async (e) => {
        e.preventDefault();
        const text = (chatInput?.value || '').trim();
        if (!text || localState.chatBusy) return;
        root.NexusUnlockAudio?.();
        localState.chatBusy = true;
        localState.streamText = '';
        localState.chatError = '';
        localState.lastFallbackNotice = '';
        localState.activeThread.messages.push({
          id: `temp_${Date.now()}`,
          role: 'user',
          text,
          createdAt: Date.now(),
        });
        render();
        scrollChatToBottom();
        try {
          const data = await apiStream('send_message', {
            characterId: localState.activeCharacter.id,
            text,
          }, {
            onDelta: (_, acc) => {
              localState.streamText = acc;
              updateLiveStreamingBubble(acc);
            },
          });
          localState.activeThread = data.thread;
          if (data.character) localState.activeCharacter = data.character;
          localState.activeMoodState = data.moodState || data.thread?.moodState || localState.activeMoodState;
          localState.lastFallbackNotice = data.fallbackNotice || '';
          speakIfAllowed(data.reply?.text);
        } catch (err) {
          localState.chatError = err.message || 'Erro ao gerar resposta.';
        } finally {
          localState.chatBusy = false;
          localState.streamText = '';
          render();
          scrollChatToBottom();
        }
      };
    }

    // Per-message tools
    hostEl.querySelectorAll('[data-klyra-speak-msg]').forEach((btn) => {
      btn.onclick = () => {
        const msg = (localState.activeThread?.messages || []).find((m) => m.id === btn.dataset.klyraSpeakMsg);
        if (!msg?.text) return;
        speakIfAllowed(msg.text, true);
      };
    });
    hostEl.querySelectorAll('[data-klyra-media-msg]').forEach((btn) => {
      btn.onclick = () => {
        localState.mediaTargetMsgId = btn.dataset.klyraMediaMsg;
        localState.activeChatModal = 'media_picker';
        render();
      };
    });
    hostEl.querySelectorAll('[data-klyra-export-story]').forEach((btn) => {
      btn.onclick = exportStoryTxt;
    });
    hostEl.querySelectorAll('[data-klyra-del-msg]').forEach((btn) => {
      btn.onclick = async () => {
        if (!localState.activeCharacter || localState.chatBusy) return;
        try {
          const res = await apiPost('delete_message', {
            characterId: localState.activeCharacter.id,
            messageId: btn.dataset.klyraDelMsg,
          });
          localState.activeThread = res.thread;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });
    hostEl.querySelectorAll('[data-klyra-edit-msg]').forEach((btn) => {
      btn.onclick = () => {
        localState.editingMsgId = btn.dataset.klyraEditMsg;
        render();
      };
    });
    hostEl.querySelectorAll('[data-klyra-cancel-edit]').forEach((btn) => {
      btn.onclick = () => {
        localState.editingMsgId = null;
        render();
      };
    });
    hostEl.querySelectorAll('[data-klyra-edit-form]').forEach((form) => {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const msgId = form.dataset.klyraEditForm;
        const newText = (form.querySelector('textarea')?.value || '').trim();
        if (!newText || !localState.activeCharacter) return;
        try {
          const data = await apiPost('edit_message', {
            characterId: localState.activeCharacter.id,
            messageId: msgId,
            text: newText,
          });
          localState.activeThread = data.thread;
          localState.editingMsgId = null;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });
    hostEl.querySelectorAll('[data-klyra-regen-msg]').forEach((btn) => {
      btn.onclick = async () => {
        if (localState.chatBusy || !localState.activeCharacter) return;
        root.NexusUnlockAudio?.();
        localState.chatBusy = true;
        localState.streamText = '';
        localState.chatError = '';
        localState.lastFallbackNotice = '';
        render();
        scrollChatToBottom();
        try {
          const data = await apiStream('regenerate_message', {
            characterId: localState.activeCharacter.id,
            messageId: btn.dataset.klyraRegenMsg,
          }, {
            onDelta: (_, acc) => {
              localState.streamText = acc;
              updateLiveStreamingBubble(acc);
            },
          });
          localState.activeThread = data.thread;
          if (data.character) localState.activeCharacter = data.character;
          localState.activeMoodState = data.moodState || data.thread?.moodState || localState.activeMoodState;
          localState.lastFallbackNotice = data.fallbackNotice || '';
          speakIfAllowed(data.reply?.text);
        } catch (err) {
          localState.chatError = err.message;
        } finally {
          localState.chatBusy = false;
          localState.streamText = '';
          render();
          scrollChatToBottom();
        }
      };
    });
    hostEl.querySelectorAll('[data-klyra-cont-msg]').forEach((btn) => {
      btn.onclick = handleContinueTrigger;
    });

    // Chat Modals bindings
    const modalBackdrop = hostEl.querySelector('#klyraChatModalBackdrop');
    if (modalBackdrop) {
      modalBackdrop.onclick = (e) => {
        if (e.target === modalBackdrop) {
          localState.activeChatModal = null;
          render();
        }
      };
    }
    const closeModal = hostEl.querySelector('#klyraCloseChatModal');
    const closeModalBtn = hostEl.querySelector('#klyraCloseChatModalBtn');
    if (closeModal) closeModal.onclick = () => { localState.activeChatModal = null; render(); };
    if (closeModalBtn) closeModalBtn.onclick = () => { localState.activeChatModal = null; render(); };

    // Cards modal
    hostEl.querySelectorAll('[data-klyra-activate-card]').forEach((btn) => {
      btn.onclick = async () => {
        if (!localState.activeCharacter) return;
        try {
          const res = await apiPost('update_thread_settings', {
            characterId: localState.activeCharacter.id,
            settings: {
              activeCardId: btn.dataset.klyraActivateCard,
              chatBackgroundUrl: btn.dataset.cardImg || '',
            },
          });
          localState.activeThread = res.thread;
          localState.activeChatModal = null;
          notify('Carta de cenário ativada!');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });

    // Orbs modal
    hostEl.querySelectorAll('[data-klyra-orb-range]').forEach((inp) => {
      inp.oninput = () => {
        const key = inp.dataset.klyraOrbRange;
        localState.orbsDraft[key] = Number(inp.value);
        const lbl = hostEl.querySelector(`#klyraOrbVal_${key}`);
        if (lbl) lbl.textContent = `${localState.orbsDraft[key]}%`;
      };
    });
    hostEl.querySelectorAll('[data-klyra-orb-step]').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.klyraOrbStep;
        const delta = Number(btn.dataset.delta || 0);
        const next = Math.max(0, Math.min(100, Number(localState.orbsDraft[key] ?? 40) + delta));
        localState.orbsDraft[key] = next;
        render();
      };
    });
    const resetOrbsBtn = hostEl.querySelector('#klyraResetOrbsBtn');
    if (resetOrbsBtn) {
      resetOrbsBtn.onclick = () => {
        localState.orbsDraft = { ...DEFAULT_ORBS };
        render();
      };
    }
    const saveOrbsBtn = hostEl.querySelector('#klyraSaveOrbsBtn');
    if (saveOrbsBtn && localState.activeCharacter) {
      saveOrbsBtn.onclick = async () => {
        try {
          const res = await apiPost('save_orbs', {
            characterId: localState.activeCharacter.id,
            orbs: localState.orbsDraft,
          });
          localState.activeThread = res.thread;
          localState.activeChatModal = null;
          notify('Orbs de personalidade aplicados!');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    // Styles modal
    hostEl.querySelectorAll('[data-klyra-writing-mode]').forEach((btn) => {
      btn.onclick = () => {
        if (localState.activeThread) {
          localState.activeThread.writingMode = btn.dataset.klyraWritingMode;
          render();
        }
      };
    });
    hostEl.querySelectorAll('[data-klyra-narrative-style]').forEach((btn) => {
      btn.onclick = () => {
        if (localState.activeThread) {
          localState.activeThread.narrativeStyle = btn.dataset.klyraNarrativeStyle;
          render();
        }
      };
    });
    const roundsRange = hostEl.querySelector('#klyraRoundsRange');
    if (roundsRange && localState.activeThread) {
      roundsRange.oninput = () => {
        localState.activeThread.maxRememberedRounds = Number(roundsRange.value);
        const badge = hostEl.querySelector('#klyraRoundsBadge');
        if (badge) badge.textContent = `${roundsRange.value}R (20R–100R)`;
      };
    }
    const saveStylesBtn = hostEl.querySelector('#klyraSaveStylesBtn');
    if (saveStylesBtn && localState.activeThread && localState.activeCharacter) {
      saveStylesBtn.onclick = async () => {
        try {
          const res = await apiPost('update_thread_settings', {
            characterId: localState.activeCharacter.id,
            settings: {
              writingMode: localState.activeThread.writingMode,
              narrativeStyle: localState.activeThread.narrativeStyle,
              maxRememberedRounds: localState.activeThread.maxRememberedRounds,
            },
          });
          localState.activeThread = res.thread;
          localState.activeChatModal = null;
          notify('Estilo narrativo salvo!');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    // Memory Permanent Modal
    hostEl.querySelectorAll('[data-klyra-mem-tab]').forEach((btn) => {
      btn.onclick = () => {
        localState.memoryTab = btn.dataset.klyraMemTab;
        render();
      };
    });
    const addMemForm = hostEl.querySelector('#klyraAddMemoryForm');
    if (addMemForm && localState.activeCharacter) {
      addMemForm.onsubmit = async (e) => {
        e.preventDefault();
        const inp = hostEl.querySelector('#klyraNewMemoryInput');
        const val = (inp?.value || '').trim();
        if (!val) return;
        const nextMems = [...(localState.activeThread?.memories || []), { text: val, enabled: true, locked: false }];
        try {
          const data = await apiPost('update_memories', {
            characterId: localState.activeCharacter.id,
            memories: nextMems,
          });
          localState.activeThread = data.thread;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    const toggleAllMemBtn = hostEl.querySelector('#klyraToggleAllMemBtn');
    if (toggleAllMemBtn && localState.activeCharacter && localState.activeThread) {
      toggleAllMemBtn.onclick = async () => {
        const cur = [...(localState.activeThread.memories || [])];
        const allOn = cur.length > 0 && cur.every((x) => x.enabled !== false);
        const next = cur.map((x) => ({ ...x, enabled: !allOn }));
        try {
          const data = await apiPost('update_memories', {
            characterId: localState.activeCharacter.id,
            memories: next,
          });
          localState.activeThread = data.thread;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    hostEl.querySelectorAll('[data-klyra-toggle-mem]').forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.klyraToggleMem);
        const cur = [...(localState.activeThread?.memories || [])];
        if (!cur[idx]) return;
        cur[idx] = { ...cur[idx], enabled: cur[idx].enabled === false };
        try {
          const data = await apiPost('update_memories', { characterId: localState.activeCharacter.id, memories: cur });
          localState.activeThread = data.thread;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });
    hostEl.querySelectorAll('[data-klyra-lock-mem]').forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.klyraLockMem);
        const cur = [...(localState.activeThread?.memories || [])];
        if (!cur[idx]) return;
        cur[idx] = { ...cur[idx], locked: !cur[idx].locked };
        try {
          const data = await apiPost('update_memories', { characterId: localState.activeCharacter.id, memories: cur });
          localState.activeThread = data.thread;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });
    hostEl.querySelectorAll('[data-klyra-del-mem]').forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.klyraDelMem);
        const cur = [...(localState.activeThread?.memories || [])];
        cur.splice(idx, 1);
        try {
          const data = await apiPost('update_memories', { characterId: localState.activeCharacter.id, memories: cur });
          localState.activeThread = data.thread;
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });
    const permBondForm = hostEl.querySelector('#klyraPermBondForm');
    if (permBondForm && localState.activeCharacter) {
      permBondForm.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const data = await apiPost('update_permanent_memory', {
            characterId: localState.activeCharacter.id,
            permanentMemory: {
              bond: {
                events: hostEl.querySelector('#klyraPmEvents')?.value || '',
                agreements: hostEl.querySelector('#klyraPmAgreements')?.value || '',
                items: hostEl.querySelector('#klyraPmItems')?.value || '',
              },
            },
          });
          localState.activeThread = data.thread;
          notify('Ligação e acordos salvos!');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    const permSheetsForm = hostEl.querySelector('#klyraPermSheetsForm');
    if (permSheetsForm && localState.activeCharacter) {
      permSheetsForm.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const data = await apiPost('update_permanent_memory', {
            characterId: localState.activeCharacter.id,
            permanentMemory: {
              characterSheet: hostEl.querySelector('#klyraPmCharSheet')?.value || '',
              userSheet: hostEl.querySelector('#klyraPmUserSheet')?.value || '',
            },
          });
          localState.activeThread = data.thread;
          notify('Fichas permanentes salvas!');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    // Affection Reset
    const resetAffBtn = hostEl.querySelector('#klyraResetAffectionBtn');
    if (resetAffBtn && localState.activeCharacter) {
      resetAffBtn.onclick = async () => {
        try {
          const res = await apiPost('reset_affection', { characterId: localState.activeCharacter.id });
          localState.activeThread = res.thread;
          notify('Afeição redefinida para Nível 1.');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    // Chat Settings Modal
    hostEl.querySelectorAll('[data-klyra-pick-bg]').forEach((btn) => {
      btn.onclick = () => {
        const bgInp = hostEl.querySelector('#klyraSetBgUrl');
        if (bgInp) bgInp.value = btn.dataset.klyraPickBg;
      };
    });
    const msgMinus = hostEl.querySelector('#klyraMsgLoadMinus');
    const msgPlus = hostEl.querySelector('#klyraMsgLoadPlus');
    const msgLoadInp = hostEl.querySelector('#klyraSetMsgLoad');
    if (msgMinus && msgLoadInp) {
      msgMinus.onclick = () => { msgLoadInp.value = Math.max(5, Number(msgLoadInp.value || 40) - 5); };
    }
    if (msgPlus && msgLoadInp) {
      msgPlus.onclick = () => { msgLoadInp.value = Math.min(100, Number(msgLoadInp.value || 40) + 5); };
    }
    const chatSettingsForm = hostEl.querySelector('#klyraChatSettingsForm');
    if (chatSettingsForm && localState.activeCharacter) {
      chatSettingsForm.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const res = await apiPost('update_thread_settings', {
            characterId: localState.activeCharacter.id,
            settings: {
              userPersona: {
                name: hostEl.querySelector('#klyraSetPersonaName')?.value || '',
                traits: hostEl.querySelector('#klyraSetPersonaTraits')?.value || '',
              },
              formOfAddress: {
                callName: hostEl.querySelector('#klyraSetCallName')?.value || '',
                dictionaryNote: hostEl.querySelector('#klyraSetDictNote')?.value || '',
              },
              decorationPreset: hostEl.querySelector('#klyraSetDecor')?.value || 'obsidian',
              chatBackgroundUrl: hostEl.querySelector('#klyraSetBgUrl')?.value || '',
              voiceModelMode: hostEl.querySelector('#klyraSetVoiceMode')?.value || 'nexus_clone',
              voicePresetId: hostEl.querySelector('#klyraSetVoicePreset')?.value || '',
              carryoverMode: hostEl.querySelector('#klyraSetCarryover')?.value || 'keep_card',
              messagesToLoad: Number(hostEl.querySelector('#klyraSetMsgLoad')?.value || 40),
              confirmBeforeContinue: Boolean(hostEl.querySelector('#klyraSetConfirmContinue')?.checked),
              showContinueButton: Boolean(hostEl.querySelector('#klyraSetShowContinue')?.checked),
              autoVoice: Boolean(hostEl.querySelector('#klyraSetAutoVoice')?.checked),
              additionalInstructions: {
                common: hostEl.querySelector('#klyraSetAddCommon')?.value || '',
                character: hostEl.querySelector('#klyraSetAddChar')?.value || '',
              },
            },
          });
          localState.activeThread = res.thread;
          localState.activeChatModal = null;
          notify('Configurações de bate-papo salvas!');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    const settingsResetThreadBtn = hostEl.querySelector('#klyraSettingsResetThreadBtn');
    if (settingsResetThreadBtn && localState.activeCharacter) {
      settingsResetThreadBtn.onclick = async () => {
        const carryover = hostEl.querySelector('#klyraSetCarryover')?.value || 'keep_card';
        try {
          const data = await apiPost('clear_thread', {
            characterId: localState.activeCharacter.id,
            carryoverMode: carryover,
          });
          localState.activeThread = data.thread;
          localState.activeChatModal = null;
          notify('Conversa reiniciada conforme modo escolhido.');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    const openReportBtn = hostEl.querySelector('#klyraOpenReportBtn');
    if (openReportBtn) {
      openReportBtn.onclick = () => {
        localState.activeChatModal = 'report';
        render();
      };
    }

    // Confirm Continue & Report & Media Picker
    const confirmContinueYes = hostEl.querySelector('#klyraConfirmContinueYes');
    if (confirmContinueYes) {
      confirmContinueYes.onclick = executeContinueTurn;
    }
    hostEl.querySelectorAll('[data-klyra-attach-media]').forEach((btn) => {
      btn.onclick = async () => {
        if (!localState.activeCharacter || !localState.mediaTargetMsgId) return;
        try {
          const res = await apiPost('attach_message_media', {
            characterId: localState.activeCharacter.id,
            messageId: localState.mediaTargetMsgId,
            imageUrl: btn.dataset.klyraAttachMedia,
          });
          localState.activeThread = res.thread;
          localState.activeChatModal = null;
          localState.mediaTargetMsgId = null;
          notify('Cena anexada à mensagem!');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });
    const attachMediaForm = hostEl.querySelector('#klyraAttachMediaForm');
    if (attachMediaForm && localState.activeCharacter && localState.mediaTargetMsgId) {
      attachMediaForm.onsubmit = async (e) => {
        e.preventDefault();
        const urlVal = (hostEl.querySelector('#klyraAttachMediaUrl')?.value || '').trim();
        if (!urlVal) return;
        try {
          const res = await apiPost('attach_message_media', {
            characterId: localState.activeCharacter.id,
            messageId: localState.mediaTargetMsgId,
            imageUrl: urlVal,
          });
          localState.activeThread = res.thread;
          localState.activeChatModal = null;
          localState.mediaTargetMsgId = null;
          notify('Foto/GIF anexada!');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    const reportForm = hostEl.querySelector('#klyraReportForm');
    if (reportForm && localState.activeCharacter) {
      reportForm.onsubmit = async (e) => {
        e.preventDefault();
        try {
          await apiPost('report_character', {
            characterId: localState.activeCharacter.id,
            reason: hostEl.querySelector('#klyraReportReason')?.value || 'Bug',
            details: hostEl.querySelector('#klyraReportDetails')?.value || '',
          });
          localState.activeChatModal = null;
          notify('Relatório registrado com sucesso.');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    // User Settings Form in Profile Tab
    const usForm = hostEl.querySelector('#klyraUserSettingsForm');
    if (usForm) {
      usForm.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const res = await apiPost('update_user_settings', {
            settings: {
              language: hostEl.querySelector('#klyraUsLanguage')?.value || 'pt-BR',
              fontSize: hostEl.querySelector('#klyraUsFontSize')?.value || 'medium',
              personaName: hostEl.querySelector('#klyraUsPersonaName')?.value || '',
              personaBio: hostEl.querySelector('#klyraUsPersonaBio')?.value || '',
              enterToSend: Boolean(hostEl.querySelector('#klyraUsEnterToSend')?.checked),
              pureMode: Boolean(hostEl.querySelector('#klyraUsPureMode')?.checked),
              parentalControl: Boolean(hostEl.querySelector('#klyraUsParental')?.checked),
            },
          });
          localState.userSettings = res.userSettings;
          notify('Preferências do perfil salvas!');
          await loadOverview();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    // Criar Hub sub-tabs & Voice Presets
    hostEl.querySelectorAll('[data-klyra-hub-tab]').forEach((btn) => {
      btn.onclick = () => {
        localState.criarHubTab = btn.dataset.klyraHubTab;
        render();
      };
    });
    hostEl.querySelectorAll('[data-klyra-hub-art]').forEach((btn) => {
      btn.onclick = () => {
        const item = localState.gallery.find((g) => g.id === btn.dataset.klyraHubArt);
        if (item) {
          localState.lightboxItem = item;
          localState.tab = 'gallery';
          render();
        }
      };
    });
    const vpForm = hostEl.querySelector('#klyraVoicePresetForm');
    if (vpForm) {
      vpForm.onsubmit = async (e) => {
        e.preventDefault();
        const name = (hostEl.querySelector('#klyraVpName')?.value || '').trim();
        const engine = hostEl.querySelector('#klyraVpEngine')?.value || 'nexus_clone';
        const speed = Number(hostEl.querySelector('#klyraVpSpeed')?.value || 1);
        const voiceHint = (hostEl.querySelector('#klyraVpHint')?.value || '').trim();
        if (!name) return;
        const curList = Array.isArray(localState.userSettings?.voicePresets) ? localState.userSettings.voicePresets : [];
        const nextList = [
          { id: `vp_${Date.now().toString(36)}`, name, engine, speed, voiceHint },
          ...curList,
        ].slice(0, 24);
        try {
          const res = await apiPost('update_user_settings', {
            settings: { voicePresets: nextList },
          });
          localState.userSettings = res.userSettings;
          notify(`Preset de voz "${name}" salvo no Criar Hub!`);
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }
    hostEl.querySelectorAll('[data-klyra-del-vp]').forEach((btn) => {
      btn.onclick = async () => {
        const targetId = btn.dataset.klyraDelVp;
        const curList = Array.isArray(localState.userSettings?.voicePresets) ? localState.userSettings.voicePresets : [];
        const nextList = curList.filter((v) => v.id !== targetId);
        try {
          const res = await apiPost('update_user_settings', {
            settings: { voicePresets: nextList },
          });
          localState.userSettings = res.userSettings;
          notify('Preset de voz removido.');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });

    // Character Editor controls
    const openAuthBtn = hostEl.querySelector('#klyraEditorOpenAuthBtn');
    if (openAuthBtn) openAuthBtn.onclick = () => hostCtx?.openAuth?.();

    const syncDraftInputs = () => {
      const n = hostEl.querySelector('#klyraFormName');
      const c = hostEl.querySelector('#klyraFormCategory');
      const nsfwEl = hostEl.querySelector('#klyraFormNsfw');
      const t = hostEl.querySelector('#klyraFormTags');
      const rel = hostEl.querySelector('#klyraFormRelationship');
      const sci = hostEl.querySelector('#klyraFormSceneIntro');
      const bio = hostEl.querySelector('#klyraFormBio');
      const d = hostEl.querySelector('#klyraFormShortDesc');
      const p = hostEl.querySelector('#klyraFormPersona');
      const g = hostEl.querySelector('#klyraFormGreeting');
      const v = hostEl.querySelector('#klyraFormVisibility');
      if (n) localState.draftForm.name = n.value;
      if (c) localState.draftForm.category = c.value;
      if (nsfwEl) localState.draftForm.nsfw = Boolean(nsfwEl.checked || (c && c.value === 'NSFW +18'));
      if (t) localState.draftForm.tags = t.value;
      if (rel) localState.draftForm.relationshipToUser = rel.value;
      if (sci) localState.draftForm.sceneIntro = sci.value;
      if (bio) localState.draftForm.bio = bio.value;
      if (d) localState.draftForm.shortDescription = d.value;
      if (p) localState.draftForm.persona = p.value;
      if (g) localState.draftForm.greeting = g.value;
      if (v) localState.draftForm.visibility = v.value;

      const pn = hostEl.querySelector('#klyraPreviewName');
      const pc = hostEl.querySelector('#klyraPreviewCat');
      const pd = hostEl.querySelector('#klyraPreviewDesc');
      const pt = hostEl.querySelector('#klyraPreviewTags');
      const pnsfw = hostEl.querySelector('#klyraPreviewNsfw');
      if (pn) pn.textContent = localState.draftForm.name || 'Novo Personagem';
      if (pc) pc.textContent = localState.draftForm.category || 'Mulheres';
      if (pnsfw) pnsfw.style.display = (localState.draftForm.nsfw || localState.draftForm.category === 'NSFW +18') ? '' : 'none';
      if (pd) pd.textContent = localState.draftForm.shortDescription || 'Sua descrição curta aparecerá aqui...';
      if (pt) {
        const list = String(localState.draftForm.tags || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 3);
        pt.textContent = list.length ? list.join(' · ') : localState.draftForm.category;
      }
    };

    ['#klyraFormName', '#klyraFormCategory', '#klyraFormNsfw', '#klyraFormTags', '#klyraFormRelationship', '#klyraFormSceneIntro', '#klyraFormBio', '#klyraFormShortDesc', '#klyraFormPersona', '#klyraFormGreeting', '#klyraFormVisibility'].forEach((sel) => {
      const el = hostEl.querySelector(sel);
      if (el) {
        el.oninput = syncDraftInputs;
        el.onchange = syncDraftInputs;
      }
    });

    const avatarUrlInput = hostEl.querySelector('#klyraFormAvatarUrl');
    if (avatarUrlInput) {
      avatarUrlInput.oninput = () => {
        const val = avatarUrlInput.value.trim();
        if (/^https:\/\/[^\s"'<>]{8,}$/i.test(val)) {
          localState.draftForm.avatarUrl = val;
          const prevImg = hostEl.querySelector('#klyraPreviewImg');
          if (prevImg) prevImg.src = val;
        }
      };
    }

    hostEl.querySelectorAll('[data-klyra-pick-avatar]').forEach((btn) => {
      btn.onclick = () => {
        syncDraftInputs();
        localState.draftForm.avatarUrl = btn.dataset.klyraPickAvatar;
        render();
      };
    });

    const avatarUpload = hostEl.querySelector('#klyraFormAvatarUpload');
    if (avatarUpload) {
      avatarUpload.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        syncDraftInputs();
        try {
          localState.draftForm.avatarUrl = await resizeUploadToDataUrl(file, 960);
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    const newCharResetBtn = hostEl.querySelector('#klyraNewCharResetBtn');
    if (newCharResetBtn) {
      newCharResetBtn.onclick = () => {
        localState.editingCharacterId = null;
        localState.draftForm = {
          name: '',
          category: 'Mulheres',
          nsfw: false,
          tags: '',
          relationshipToUser: '',
          sceneIntro: '',
          bio: '',
          shortDescription: '',
          persona: '',
          greeting: '',
          avatarUrl: STARTER_AVATAR_PRESETS[0].url,
          visibility: 'public',
        };
        render();
      };
    }

    const charForm = hostEl.querySelector('#klyraCharForm');
    if (charForm) {
      charForm.onsubmit = async (e) => {
        e.preventDefault();
        syncDraftInputs();
        try {
          const data = await apiPost('save_character', {
            character: {
              id: localState.editingCharacterId || undefined,
              ...localState.draftForm,
            },
          });
          localState.editingCharacterId = null;
          notify(`Personagem "${data.character.name}" salvo!`);
          await loadOverview();
          localState.tab = 'discover';
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    const delCharBtn = hostEl.querySelector('#klyraDeleteEditingCharBtn');
    if (delCharBtn && localState.editingCharacterId) {
      delCharBtn.onclick = async () => {
        try {
          await apiPost('delete_character', { characterId: localState.editingCharacterId });
          localState.editingCharacterId = null;
          notify('Personagem excluído.');
          await loadOverview();
          localState.tab = 'discover';
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    // Real Photo / GIF Gallery controls
    const galUrlForm = hostEl.querySelector('#klyraGalleryUrlForm');
    if (galUrlForm) {
      galUrlForm.onsubmit = async (e) => {
        e.preventDefault();
        const urlVal = (hostEl.querySelector('#klyraGalUrlInput')?.value || '').trim();
        const titleVal = (hostEl.querySelector('#klyraGalTitleInput')?.value || '').trim();
        const charId = hostEl.querySelector('#klyraGalCharSelect')?.value || '';
        const charObj = localState.characters.find((c) => c.id === charId);
        if (!urlVal) return;
        try {
          await apiPost('save_gallery_image', {
            characterId: charId,
            characterName: charObj?.name || 'Acervo KlyraTalk',
            title: titleVal || (isGifAsset(urlVal) ? 'Capa GIF Real' : 'Foto Importada'),
            style: isGifAsset(urlVal) ? 'GIF Animado' : 'Foto Real',
            imageUrl: urlVal,
          });
          notify('Mídia adicionada à galeria!');
          await loadOverview();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    const galUpload = hostEl.querySelector('#klyraGalleryUpload');
    if (galUpload) {
      galUpload.onchange = async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        const selectedCharId = hostEl.querySelector('#klyraGalCharSelect')?.value || '';
        const selectedChar = localState.characters.find((c) => c.id === selectedCharId);
        let uploadedCount = 0;
        try {
          for (const file of files) {
            const imageUrl = await resizeUploadToDataUrl(file, 1024);
            const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name || '');
            await apiPost('save_gallery_image', {
              characterId: selectedCharId,
              title: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || (isGif ? 'GIF Importado' : 'Foto Importada'),
              characterName: selectedChar?.name || 'Klyra Acervo',
              style: isGif ? 'GIF Animado' : 'Foto Real',
              imageUrl,
            });
            uploadedCount += 1;
          }
          notify(`${uploadedCount} ${uploadedCount === 1 ? 'arquivo adicionado' : 'arquivos adicionados'} à galeria!`);
          await loadOverview();
        } catch (err) {
          if (uploadedCount > 0) {
            notify(`${uploadedCount} enviados antes do erro: ${err.message}`);
            await loadOverview();
          } else {
            notify(err.message);
          }
        } finally {
          e.target.value = '';
        }
      };
    }

    hostEl.querySelectorAll('[data-klyra-gal-filter]').forEach((btn) => {
      btn.onclick = () => {
        localState.galleryFilterChar = btn.dataset.klyraGalFilter;
        render();
      };
    });

    hostEl.querySelectorAll('[data-klyra-lightbox]').forEach((btn) => {
      btn.onclick = () => {
        localState.lightboxItem = localState.gallery.find((g) => g.id === btn.dataset.klyraLightbox) || null;
        render();
      };
    });

    const closeLightbox = hostEl.querySelector('#klyraCloseLightbox');
    const lightboxBackdrop = hostEl.querySelector('#klyraLightboxBackdrop');
    if (closeLightbox) {
      closeLightbox.onclick = () => {
        localState.lightboxItem = null;
        render();
      };
    }
    if (lightboxBackdrop) {
      lightboxBackdrop.onclick = (e) => {
        if (e.target === lightboxBackdrop) {
          localState.lightboxItem = null;
          render();
        }
      };
    }
    const useAsAvatarBtn = hostEl.querySelector('#klyraUseAsAvatarBtn');
    if (useAsAvatarBtn && localState.lightboxItem) {
      useAsAvatarBtn.onclick = () => {
        localState.draftForm.avatarUrl = localState.lightboxItem.imageUrl;
        localState.lightboxItem = null;
        localState.tab = 'create';
        render();
      };
    }
    const delGalBtn = hostEl.querySelector('#klyraDeleteGalleryBtn');
    if (delGalBtn && localState.lightboxItem) {
      delGalBtn.onclick = async () => {
        try {
          await apiPost('delete_gallery_image', { galleryId: localState.lightboxItem.id });
          localState.lightboxItem = null;
          notify('Arte removida da galeria.');
          await loadOverview();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    // Creator-Only Global Rules controls
    const ruleForm = hostEl.querySelector('#klyraGlobalRuleForm');
    if (ruleForm && isCreatorUiAllowed()) {
      ruleForm.onsubmit = async (e) => {
        e.preventDefault();
        const title = (hostEl.querySelector('#klyraRuleTitle')?.value || '').trim();
        const priority = Number(hostEl.querySelector('#klyraRulePriority')?.value || 100);
        const directive = (hostEl.querySelector('#klyraRuleDirective')?.value || '').trim();
        const enabled = Boolean(hostEl.querySelector('#klyraRuleEnabled')?.checked);
        try {
          const data = await apiPost('save_global_rule', {
            rule: {
              id: localState.editingRuleId || undefined,
              title,
              priority,
              directive,
              enabled,
            },
          });
          localState.globalRules = data.globalRules || [];
          localState.editingRuleId = null;
          localState.ruleForm = { title: '', priority: 100, directive: '', enabled: true };
          notify('Regra global salva e aplicada a todas as conversas!');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    const cancelRuleEdit = hostEl.querySelector('#klyraCancelRuleEdit');
    if (cancelRuleEdit) {
      cancelRuleEdit.onclick = () => {
        localState.editingRuleId = null;
        localState.ruleForm = { title: '', priority: 100, directive: '', enabled: true };
        render();
      };
    }

    hostEl.querySelectorAll('[data-klyra-toggle-rule]').forEach((btn) => {
      btn.onclick = async () => {
        const rule = localState.globalRules.find((r) => r.id === btn.dataset.klyraToggleRule);
        if (!rule) return;
        try {
          const data = await apiPost('toggle_global_rule', { ruleId: rule.id, enabled: !rule.enabled });
          localState.globalRules = data.globalRules || [];
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });

    hostEl.querySelectorAll('[data-klyra-edit-rule]').forEach((btn) => {
      btn.onclick = () => {
        const rule = localState.globalRules.find((r) => r.id === btn.dataset.klyraEditRule);
        if (!rule) return;
        localState.editingRuleId = rule.id;
        localState.ruleForm = {
          title: rule.title,
          priority: rule.priority,
          directive: rule.directive,
          enabled: Boolean(rule.enabled),
        };
        render();
      };
    });

    hostEl.querySelectorAll('[data-klyra-del-rule]').forEach((btn) => {
      btn.onclick = () => {
        localState.confirmDeleteRuleId = btn.dataset.klyraDelRule;
        render();
      };
    });
    hostEl.querySelectorAll('[data-klyra-cancel-del-rule]').forEach((btn) => {
      btn.onclick = () => {
        localState.confirmDeleteRuleId = null;
        render();
      };
    });
    hostEl.querySelectorAll('[data-klyra-confirm-del-rule]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const data = await apiPost('delete_global_rule', { ruleId: btn.dataset.klyraConfirmDelRule });
          localState.globalRules = data.globalRules || [];
          localState.confirmDeleteRuleId = null;
          notify('Regra global removida.');
          render();
        } catch (err) {
          notify(err.message);
        }
      };
    });
  }

  function mount(container, ctx = {}) {
    if (!container) return;
    hostEl = container;
    hostCtx = ctx;
    render();
    loadOverview();
  }

  root.NexusKlyraTalk = { mount };
}(typeof window !== 'undefined' ? window : globalThis));
