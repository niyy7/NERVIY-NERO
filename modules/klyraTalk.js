/* KlyraTalk v4 — Full AI Character Platform SPA inside NERVIY-NERO */
(function (root) {
  'use strict';

  const CREATOR_EMAIL = 'fellipealvesdossantosreidelas@gmail.com';
  const GUEST_ID_KEY = 'klyra_guest_id';
  const DRAFT_KEY = 'klyra_editor_draft_v4';
  const THEME_KEY = 'klyra_theme_pref';
  const LANG_KEY = 'klyra_lang_pref';
  const CHECKLIST_KEY = 'klyra_guide_checklist_v4';
  const PREFS_KEY = 'klyra_persistent_prefs_v2';

  const STARTER_AVATAR_PRESETS = [
    { label: 'Kael (Hacker)', url: '/public/assets/klyra/kael.jpg' },
    { label: 'Seraphina (Fantasia)', url: '/public/assets/klyra/seraphina.jpg' },
    { label: 'Akira (Anime)', url: '/public/assets/klyra/akira.jpg' },
    { label: 'Lyra (Romance)', url: '/public/assets/klyra/lyra.jpg' },
    { label: 'Nyx (Noir)', url: '/public/assets/klyra/nyx.jpg' },
    { label: 'Sora (OC)', url: '/public/assets/klyra/sora.jpg' },
    { label: 'Yumi (GIF Sorriso)', url: '/public/assets/klyra/klyra_gif_smile.gif' },
    { label: 'Rina (GIF Piscada)', url: '/public/assets/klyra/klyra_gif_wink.gif' },
    { label: 'Aiko (GIF Corada)', url: '/public/assets/klyra/klyra_gif_blush.gif' },
    { label: 'Kagura (GIF)', url: '/public/assets/klyra/klyra_gif_smug.gif' },
    { label: 'Zero-Two (GIF)', url: '/public/assets/klyra/anime_gif_1.gif' },
    { label: 'Hinata', url: '/public/assets/klyra/hinata_1_1.jpg' },
    { label: 'Makima', url: '/public/assets/klyra/makima_woman_1.jpg' },
    { label: 'Bridget', url: '/public/assets/klyra/bridget_trans_1.jpg' },
    { label: 'Astolfo', url: '/public/assets/klyra/astolfo_femboy_1.jpg' },
    { label: 'Felix', url: '/public/assets/klyra/felix_femboy_1.jpg' },
  ];

  const KData = () => root.NexusKlyraData || {
    THEMES: [{ id: 'violet-dusk', label: 'Violet Dusk', swatch: 'linear-gradient(135deg,#a855f7,#ec4899)' }],
    POPULAR_TAGS: ['Sci-Fi', 'Fantasia', 'Romance', 'Mistério', 'Drama', 'OC'],
    CREATION_GUIDE_CHAPTERS: [],
    COPYABLE_TEMPLATE: '',
    readPngCharaChunk: () => null,
    downloadJson: () => {},
    emptyStateSvg: () => '',
    t: (_l, k) => k,
  };

  function klIcon(name, size = 18) {
    const paths = {
      discover: '<circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
      plans: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>',
      credits: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
      ranking: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
      chats: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
      'studio-image': '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
      'studio-video': '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m22 7-6 5 6 5V7Z"/>',
      create: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
      notifications: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
      events: '<path d="M12 3l1.9 5.8h6.1l-4.9 3.6 1.9 5.8L12 14.6l-5 3.6 1.9-5.8L4 8.8h6.1L12 3z"/>',
      guide: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
      rules: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
      exit: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
      close: '<path d="M18 6 6 18M6 6l12 12"/>',
      more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
      back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
      menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
      globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
      calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
      videos: '<rect x="2" y="4" width="20" height="16" rx="3"/><polygon points="10 9 15 12 10 15 10 9"/>',
      upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
      heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
      comment: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
      bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
      dislike: '<path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/>',
      copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
      share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
      info: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
      send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
      plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
      regen: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
      sparkle: '<path d="M12 3l1.9 5.8h6.1l-4.9 3.6 1.9 5.8L12 14.6l-5 3.6 1.9-5.8L4 8.8h6.1L12 3z"/>',
      trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
      brain: '<path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44A2.5 2.5 0 0 1 4 17.5a2.5 2.5 0 0 1-1-4.8A2.5 2.5 0 0 1 4.5 8 2.5 2.5 0 0 1 7 4.5 2.5 2.5 0 0 1 9.5 2z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44A2.5 2.5 0 0 0 20 17.5a2.5 2.5 0 0 0 1-4.8A2.5 2.5 0 0 0 19.5 8 2.5 2.5 0 0 0 17 4.5 2.5 2.5 0 0 0 14.5 2z"/>',
      group: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      arrowUp: '<polyline points="18 15 12 9 6 15"/>',
      arrowDown: '<polyline points="6 9 12 15 18 9"/>',
      home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2h-4a1 1 0 0 1-1-1v-4a2 2 0 0 0-4 0v4a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2z"/>',
      compass: '<circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"/>',
      mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/>',
      volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
      swap: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
      fastForward: '<polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/>',
      alertCard: '<path d="M14 2H6a2 2 0 0 0-2 2v16l4-3h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="15" x2="12.01" y2="15"/>',
      crown: '<path d="m2 18 2-10 5 4 3-6 3 6 5-4 2 10Z"/><path d="M4 21h16"/>',
      gem: '<polygon points="12 2 21 9 12 22 3 9 12 2"/><path d="M3 9h18"/>',
      pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
      chevronRight: '<polyline points="9 18 15 12 9 6"/>',
      chevronLeft: '<polyline points="15 18 9 12 15 6"/>',
      creatorBadge: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    };
    const d = paths[name] || paths.discover;
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  }

  function tr(key) {
    return KData().t(state.lang, key);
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

  function isGifAsset(url) {
    const s = String(url || '').trim().toLowerCase();
    return s.endsWith('.gif') || s.startsWith('data:image/gif') || /\.gif(\?|#|$)/i.test(s);
  }

  function isVideoAsset(url) {
    const s = String(url || '').trim().toLowerCase();
    return /\.(mp4|webm|mov)(\?|#|$)/i.test(s) || s.startsWith('data:video/');
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  function formatCount(n) {
    const num = Number(n || 0);
    if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}K`;
    return String(num);
  }

  function formatTime(ts) {
    if (!ts) return '';
    try { return new Date(Number(ts)).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
    catch { return ''; }
  }

  function formatChatRelativeTime(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startYesterday = startToday - 86400000;
    if (d.getTime() >= startToday) return formatTime(ts);
    if (d.getTime() >= startYesterday) return 'Ontem';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  function formatDate(ts) {
    if (!ts) return '';
    try { return new Date(Number(ts)).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
    catch { return ''; }
  }

  function formatRoleplayHtml(rawText, charName = '', userName = '') {
    let text = String(rawText || '');
    if (charName) text = text.replace(/\{\{char\}\}/gi, charName);
    if (userName) text = text.replace(/\{\{user\}\}/gi, userName);
    const normalized = text
      .replace(/\r\n/g, '\n')
      .replace(/(\*[^*\n]+\*)\s*("[^"\n]+")/g, '$1\n\n$2')
      .replace(/("[^"\n]+")\s*(\*[^*\n]+\*)/g, '$1\n\n$2');
    const blocks = normalized.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
    if (!blocks.length) return '';
    return blocks.map((block) => {
      const escaped = esc(block)
        .replace(/(^|\n)([A-ZÀ-Ú][A-Za-zÀ-ú0-9 _-]{1,22}):\s*(?=&quot;|\*|[A-ZÀ-Ú])/g, '$1<strong class="kl-speaker-tag">$2:</strong> ')
        .replace(/&quot;([^&"\n]+)&quot;/g, '<span class="kl-dialogue">"$1"</span>')
        .replace(/\*([^*\n]+)\*/g, '<em class="kl-narration">$1</em>');
      return `<p class="kl-rp-block">${escaped.replace(/\n/g, '<br>')}</p>`;
    }).join('');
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
    const headers = { 'X-Klyra-Guest-Id': getGuestId() };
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
    const clean = {};
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') clean[k] = String(v);
    }
    const qs = new URLSearchParams({ action, ...clean }).toString();
    const r = await fetch(appendAiInspectQuery(`/api/klyra?${qs}`), { headers: buildHeaders(), cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(data.error || `HTTP ${r.status}`);
      err.status = r.status;
      err.ageRestricted = Boolean(data.ageRestricted);
      throw err;
    }
    return data;
  }

  async function apiPost(action, payload = {}) {
    const r = await fetch(appendAiInspectQuery('/api/klyra'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...buildHeaders() },
      body: JSON.stringify({ action, ...payload }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(data.error || `HTTP ${r.status}`);
      err.status = r.status;
      err.ageRestricted = Boolean(data.ageRestricted);
      throw err;
    }
    return data;
  }

  async function apiStream(action, payload = {}, { onDelta } = {}) {
    const r = await fetch(appendAiInspectQuery('/api/klyra'), {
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
    const reader = r.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';
    let finalDone = null;
    const processChunk = (chunkStr) => {
      buffer += chunkStr;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trimEnd();
        if (!line) { currentEvent = 'message'; continue; }
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          const rawData = line.slice(5).trim();
          if (!rawData) continue;
          try {
            const parsed = JSON.parse(rawData);
            if (currentEvent === 'delta' && typeof onDelta === 'function') onDelta(parsed.delta || '', parsed.text || '');
            else if (currentEvent === 'done') finalDone = parsed;
            else if (currentEvent === 'error') throw new Error(parsed.error || 'Erro no streaming.');
          } catch (err) {
            if (currentEvent === 'error') throw err;
          }
        }
      }
    };
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      processChunk(decoder.decode(value, { stream: true }));
    }
    return finalDone || {};
  }

  async function mediaGet(action, params = {}) {
    const clean = {};
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') clean[k] = String(v);
    }
    const qs = new URLSearchParams({ action, ...clean }).toString();
    const r = await fetch(appendAiInspectQuery(`/api/klyra-media?${qs}`), { headers: buildHeaders(), cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(data.error || `HTTP ${r.status}`);
      err.status = r.status;
      err.ageRestricted = Boolean(data.ageRestricted);
      throw err;
    }
    return data;
  }

  async function mediaPost(action, payload = {}) {
    const r = await fetch(appendAiInspectQuery('/api/klyra-media'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...buildHeaders() },
      body: JSON.stringify({ action, ...payload }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(data.error || `HTTP ${r.status}`);
      err.status = r.status;
      err.ageRestricted = Boolean(data.ageRestricted);
      throw err;
    }
    return data;
  }

  function getVideoDurationSec(file) {
    return new Promise((resolve) => {
      try {
        const url = URL.createObjectURL(file);
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.onloadedmetadata = () => {
          const d = Number.isFinite(v.duration) ? v.duration : 0;
          URL.revokeObjectURL(url);
          resolve(d);
        };
        v.onerror = () => { URL.revokeObjectURL(url); resolve(0); };
        v.src = url;
      } catch {
        resolve(0);
      }
    });
  }

  function uploadMediaStream(file, kind, { durationSec = 0, title = '', caption = '', tags = '', onProgress } = {}) {
    return new Promise((resolve, reject) => {
      const qs = new URLSearchParams({
        kind,
        durationSec: String(Math.round(durationSec || 0)),
        mime: file?.type || 'application/octet-stream',
      });
      const xhr = new XMLHttpRequest();
      xhr.open('POST', appendAiInspectQuery(`/api/klyra-media/upload?${qs.toString()}`), true);
      const headers = buildHeaders();
      Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
      xhr.setRequestHeader('Content-Type', file?.type || 'application/octet-stream');
      if (title) xhr.setRequestHeader('X-Media-Title', encodeURIComponent(title));
      if (caption) xhr.setRequestHeader('X-Media-Caption', encodeURIComponent(caption));
      if (tags) xhr.setRequestHeader('X-Media-Tags', encodeURIComponent(tags));
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && typeof onProgress === 'function') {
          onProgress(Math.round((ev.loaded / ev.total) * 100), ev.loaded, ev.total);
        }
      };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText || '{}'); } catch {}
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(data.error || `Falha no envio (${xhr.status})`));
      };
      xhr.onerror = () => reject(new Error('Falha de rede durante o upload em streaming.'));
      xhr.send(file);
    });
  }

  function safeStorageGet(k, fallback) {
    try { return localStorage.getItem(k) || fallback; } catch { return fallback; }
  }
  function safeStorageSet(k, v) {
    try { localStorage.setItem(k, v); } catch {}
  }

  function loadSavedPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  }

  const initialPrefs = loadSavedPrefs();
  let cloudPrefsReconciled = false;
  let flushListenersBound = false;

  function buildPrefsSnapshot() {
    const cleanDrafts = {};
    const draftEntries = Object.entries(state.chatDraftsByChar || {}).slice(-30);
    for (const [cid, txt] of draftEntries) {
      if (cid && typeof txt === 'string' && txt.trim()) cleanDrafts[cid] = txt.slice(0, 1500);
    }
    const us = state.userSettings && typeof state.userSettings === 'object' ? state.userSettings : {};
    const safeAva = String(us.avatarUrl || '');
    const userSettingsSnapshot = {
      displayName: String(us.displayName || '').slice(0, 25),
      gender: String(us.gender || '').slice(0, 24),
      publicGender: us.publicGender !== false,
      birthDate: String(us.birthDate || '').slice(0, 16),
      bio: String(us.bio || '').slice(0, 500),
      avatarUrl: safeAva && (!safeAva.startsWith('data:') || safeAva.length <= 45000) ? safeAva : '',
      systemFontSize: Boolean(us.systemFontSize),
      autoVoicePlay: Boolean(us.autoVoicePlay),
      pushNotifications: us.pushNotifications !== false,
      neroEmotionLearning: typeof us.neroEmotionLearning === 'boolean' ? us.neroEmotionLearning : (us.nexusEmotionLearning !== false),
      nexusEmotionLearning: typeof us.neroEmotionLearning === 'boolean' ? us.neroEmotionLearning : (us.nexusEmotionLearning !== false),
      enterToSend: us.enterToSend !== false,
      personas: Array.isArray(us.personas) ? us.personas.slice(0, 12) : [],
      pureMode: Boolean(us.pureMode),
      parentalControl: Boolean(us.parentalControl),
      fontSize: String(us.fontSize || 'normal'),
      personaName: String(us.personaName || '').slice(0, 48),
      personaBio: String(us.personaBio || '').slice(0, 400),
      preferredCategories: Array.isArray(us.preferredCategories) ? us.preferredCategories.slice(0, 12) : [],
      communityTier: us.communityTier === 'adult_18' ? 'adult_18' : 'teen_sfw',
      isAdultVerified: Boolean(us.isAdultVerified),
      ageVerifiedAt: Number(us.ageVerifiedAt || 0),
      ageRevalidateAfter: Number(us.ageRevalidateAfter || 0),
    };
    return {
      theme: state.theme || 'violet-dusk',
      lang: state.lang || 'pt-BR',
      discoverMode: state.discoverMode || 'explore',
      discoverTab: state.discoverTab || 'characters',
      category: state.category || 'Popular',
      sortBy: state.sortBy || 'popular',
      gender: state.gender || 'all',
      onlyGif: Boolean(state.onlyGif),
      filterTags: Array.isArray(state.filterTags) ? state.filterTags.slice(0, 20) : [],
      includeNsfw: Boolean(state.includeNsfw),
      searchQuery: String(state.searchQuery || '').slice(0, 120),
      rankingType: state.rankingType || 'characters',
      rankingPeriod: state.rankingPeriod || 'weekly',
      notifFilter: state.notifFilter || 'all',
      chatIntroOpen: Boolean(state.chatIntroOpen),
      chatDraftsByChar: cleanDrafts,
      favoriteIds: Array.isArray(state.favoriteIds) ? state.favoriteIds.slice(0, 200) : [],
      subscriptions: Array.isArray(state.subscriptions) ? state.subscriptions.slice(0, 200) : [],
      blockedIds: Array.isArray(state.blockedIds) ? state.blockedIds.slice(0, 100) : [],
      userSettingsSnapshot,
      clientUpdatedMs: Date.now(),
    };
  }

  function persistKlyraPrefs(immediateCloud = false) {
    const snap = buildPrefsSnapshot();
    safeStorageSet(PREFS_KEY, JSON.stringify(snap));
    safeStorageSet(THEME_KEY, snap.theme);
    safeStorageSet(LANG_KEY, snap.lang);
    try {
      root.NexusCloudSync?.saveKlyraWorkspace?.(snap)?.catch?.(() => {});
      if (immediateCloud) {
        root.NexusCloudSync?.flushWorkspaceToCloud?.()?.catch?.(() => {});
      }
    } catch {}
  }

  function applyRestoredPrefs(src = {}) {
    if (!src || typeof src !== 'object') return false;
    if (src.theme) state.theme = src.theme;
    if (src.lang) state.lang = src.lang;
    if (src.discoverMode === 'following' || src.discoverMode === 'explore') state.discoverMode = src.discoverMode;
    if (src.discoverTab) state.discoverTab = src.discoverTab;
    if (src.category) state.category = src.category;
    if (src.sortBy) state.sortBy = src.sortBy;
    if (src.gender) state.gender = src.gender;
    if (typeof src.onlyGif === 'boolean') state.onlyGif = src.onlyGif;
    if (Array.isArray(src.filterTags)) state.filterTags = src.filterTags.slice(0, 20);
    if (typeof src.includeNsfw === 'boolean') state.includeNsfw = src.includeNsfw;
    if (typeof src.searchQuery === 'string') state.searchQuery = src.searchQuery.slice(0, 120);
    if (src.rankingType) state.rankingType = src.rankingType;
    if (src.rankingPeriod) state.rankingPeriod = src.rankingPeriod;
    if (src.notifFilter) state.notifFilter = src.notifFilter;
    if (typeof src.chatIntroOpen === 'boolean') state.chatIntroOpen = src.chatIntroOpen;
    if (src.chatDraftsByChar && typeof src.chatDraftsByChar === 'object') {
      state.chatDraftsByChar = { ...(state.chatDraftsByChar || {}), ...src.chatDraftsByChar };
    }
    if (Array.isArray(src.favoriteIds) && src.favoriteIds.length && !state.favoriteIds.length) {
      state.favoriteIds = src.favoriteIds;
    }
    if (Array.isArray(src.subscriptions) && src.subscriptions.length && !state.subscriptions.length) {
      state.subscriptions = src.subscriptions;
    }
    if (Array.isArray(src.blockedIds) && src.blockedIds.length && !state.blockedIds.length) {
      state.blockedIds = src.blockedIds;
    }
    if (src.userSettingsSnapshot && typeof src.userSettingsSnapshot === 'object') {
      const snap = src.userSettingsSnapshot;
      state.userSettings = {
        ...(state.userSettings || {}),
        ...(snap.displayName ? { displayName: snap.displayName } : {}),
        ...(snap.gender ? { gender: snap.gender } : {}),
        ...(typeof snap.publicGender === 'boolean' ? { publicGender: snap.publicGender } : {}),
        ...(snap.birthDate ? { birthDate: snap.birthDate } : {}),
        ...(snap.bio ? { bio: snap.bio } : {}),
        ...(snap.avatarUrl ? { avatarUrl: snap.avatarUrl } : {}),
        ...(typeof snap.systemFontSize === 'boolean' ? { systemFontSize: snap.systemFontSize } : {}),
        ...(typeof snap.autoVoicePlay === 'boolean' ? { autoVoicePlay: snap.autoVoicePlay } : {}),
        ...(typeof snap.pushNotifications === 'boolean' ? { pushNotifications: snap.pushNotifications } : {}),
        ...(typeof snap.neroEmotionLearning === 'boolean' ? { neroEmotionLearning: snap.neroEmotionLearning, nexusEmotionLearning: snap.neroEmotionLearning } : (typeof snap.nexusEmotionLearning === 'boolean' ? { neroEmotionLearning: snap.nexusEmotionLearning, nexusEmotionLearning: snap.nexusEmotionLearning } : {})),
        ...(Array.isArray(snap.personas) ? { personas: snap.personas.slice(0, 12) } : {}),
        ...(typeof snap.enterToSend === 'boolean' ? { enterToSend: snap.enterToSend } : {}),
        ...(typeof snap.pureMode === 'boolean' ? { pureMode: snap.pureMode } : {}),
        ...(typeof snap.parentalControl === 'boolean' ? { parentalControl: snap.parentalControl } : {}),
        ...(snap.fontSize ? { fontSize: snap.fontSize } : {}),
        ...(snap.personaName ? { personaName: snap.personaName } : {}),
        ...(snap.personaBio ? { personaBio: snap.personaBio } : {}),
      };
    }
    return true;
  }

  function createEmptyEditorForm() {
    return {
      id: '',
      name: '',
      age: '',
      gender: '',
      category: 'OC',
      shortDescription: '',
      bio: '',
      persona: '',
      scenario: '',
      sceneIntro: '',
      relationshipToUser: '',
      exampleDialogues: '',
      greetings: [''],
      thirdPersonEnabled: false,
      tags: [],
      avatarUrl: '/public/assets/klyra/kael.jpg',
      chatBgUrl: '',
      lorebookIds: [],
      voiceId: '',
      recommendedModel: '',
      visibility: 'public',
      nsfw: false,
      isDraft: false,
      originalityConfirmed: false,
    };
  }

  const state = {
    route: 'discover',
    routeParams: {},
    history: [],
    loading: false,
    error: '',
    theme: (() => {
      const migrated = safeStorageGet('klyra_default_violet_v1', '');
      if (!migrated) {
        safeStorageSet('klyra_default_violet_v1', '1');
        safeStorageSet(THEME_KEY, 'violet-dusk');
        return 'violet-dusk';
      }
      return safeStorageGet(THEME_KEY, 'violet-dusk');
    })(),
    lang: safeStorageGet(LANG_KEY, 'pt-BR'),
    drawerOpen: false,
    modal: null, // { type, data }
    contextMenuCharId: null,
    discoverTab: initialPrefs.discoverTab || 'characters', // characters | photos | events | stories | lorebooks
    discoverMode: initialPrefs.discoverMode || 'explore', // explore | following
    chatListQuery: '',
    filtersOpen: false,
    category: initialPrefs.category || 'Popular',
    sortBy: initialPrefs.sortBy || 'popular',
    gender: initialPrefs.gender || 'all',
    onlyGif: Boolean(initialPrefs.onlyGif),
    filterTags: Array.isArray(initialPrefs.filterTags) ? initialPrefs.filterTags : [],
    includeNsfw: Boolean(initialPrefs.includeNsfw),
    searchQuery: typeof initialPrefs.searchQuery === 'string' ? initialPrefs.searchQuery : '',
    searchResults: null,
    categories: ['Popular', 'Anime', 'Sci-Fi', 'Fantasia', 'Romance', 'Mistério', 'OC'],
    characters: [],
    favoriteIds: [],
    subscriptions: [],
    blockedIds: [],
    threads: [],
    groupThreads: [],
    gallery: [],
    stories: [],
    lorebooks: [],
    events: [],
    bannerConfig: { enabled: true, badge: 'NOVO', title: 'KlyraTalk Studio', subtitle: 'Descubra e crie personagens, histórias e lorebooks.', targetRoute: 'events' },
    communityLinks: {},
    notifications: [],
    notifFilter: initialPrefs.notifFilter || 'all',
    unreadNotifications: 0,
    usageSummary: null,
    rankingType: initialPrefs.rankingType || 'characters',
    rankingPeriod: initialPrefs.rankingPeriod || 'weekly',
    rankingItems: [],
    rankingFormula: '',
    availableModels: [],
    imageProviderAvailable: false,
    videoProviderAvailable: false,
    userSettings: null,
    viewer: null,
    isCreatorAdmin: false,
    globalRules: [],
    commentsCountByChar: {},
    // Character Profile
    profileChar: null,
    profileTab: 'info',
    profileComments: [],
    profileRelated: [],
    profileCreatorChars: [],
    profileScenarioCards: [],
    profileLorebooks: [],
    profileIsSub: false,
    profileIsBlocked: false,
    profileIntroExpanded: false,
    albumModalIdx: -1,
    // Chat
    activeChar: null,
    activeThread: null,
    activeScenarioCards: [],
    chatDraft: '',
    chatDraftsByChar: (initialPrefs.chatDraftsByChar && typeof initialPrefs.chatDraftsByChar === 'object') ? { ...initialPrefs.chatDraftsByChar } : {},
    chatStreaming: false,
    chatStreamText: '',
    chatIntroOpen: Boolean(initialPrefs.chatIntroOpen),
    chatDrawerOpen: false,
    chatToolsOpen: false,
    chatMemoriesOpen: false,
    visibleMsgLimit: 40,
    memTab: 'facts',
    threadSearchQuery: '',
    threadSearchHits: [],
    threadForks: [],
    quickReplies: [],
    quickRepliesCharId: '',
    slashSuggestions: [],
    personaModalOpen: false,
    editMsgObj: null,
    momentMsgObj: null,
    neroStats: { totalSignals: 0, adultTierSignals: 0, emotionCounts: {} },
    callState: { active: false, status: 'idle', muted: false, caption: '', elapsedSec: 0 },
    groupNextCharId: '',
    // Group chat
    activeGroup: null,
    groupDraft: '',
    groupSending: false,
    // Editor
    editorTab: 'basic', // basic | preview
    editorForm: createEmptyEditorForm(),
    editorSaving: false,
    editorOptimizePreview: null,
    // Guide
    guideChapterIdx: 0,
    guideChecklist: (() => {
      try { return JSON.parse(localStorage.getItem(CHECKLIST_KEY) || '{}') || {}; } catch { return {}; }
    })(),
    // Story / Lore editors
    storyForm: null,
    loreForm: null,
    loreTestText: '',
    // Import modal
    importPreview: null,
    importError: '',
    // Profile page
    userProfileTab: 'characters',
    userProfileSearch: '',
    // Media studios
    studioTab: 'positive',
    studioPromptPos: '',
    studioPromptNeg: '',
    studioStatusMsg: '',
    // Age Gate
    ageGatePrefs: [],
    ageGateBirth: '',
    ageGateTerms: false,
    ageGateError: '',
    ageGateSubmitting: false,
    // Discover pagination
    discoverLimit: 18,
    // Streaming error & retry
    lastChatError: '',
    lastChatPayload: null,
    // Media upload progress
    uploadProgress: null,
    // Batch import
    importBatchItems: [],
    importBatchStats: null,
    // Videos 18+ TikTok-style feed
    videos18: [],
    videos18Tab: 'for_you',
    videos18HasMore: false,
    videos18Loading: false,
    videos18Quota: null,
    videos18Muted: true,
    videos18CommentsFor: null,
    videos18Comments: [],
    videos18PublishForm: { title: '', caption: '', tags: '', url: '', mode: 'file', durationSec: 0 },
    videos18PublishFile: null,
    videos18PublishProgress: null,
    videos18PublishError: '',
    // Admin Events/Rules
    eventForm: null,
    editingRuleId: null,
    ruleForm: { title: '', priority: 100, directive: '', enabled: true },
  };

  let hostEl = null;
  let hostCtx = {};
  let toastTimer = null;
  let swipeStartX = 0;
  let swipeDeltaX = 0;

  function notify(msg) {
    if (hostCtx && typeof hostCtx.showToast === 'function') {
      hostCtx.showToast(msg);
      return;
    }
    const existing = hostEl?.querySelector('.kl-toast');
    if (existing) existing.remove();
    if (!hostEl) return;
    const el = document.createElement('div');
    el.className = 'kl-toast';
    el.textContent = msg;
    hostEl.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), 3200);
  }

  function isAgeVerified() {
    const s = state.userSettings || {};
    if (!s.ageVerifiedAt) return false;
    if (s.ageContested) return false;
    if (s.ageRevalidateAfter && Date.now() > Number(s.ageRevalidateAfter)) return false;
    return true;
  }

  function isAdultAllowed() {
    const s = state.userSettings || {};
    return Boolean(
      s.isAdultVerified
      && s.communityTier === 'adult_18'
      && !s.ageContested
      && !s.pureMode
      && !s.parentalControl
      && (!s.ageRevalidateAfter || Date.now() <= Number(s.ageRevalidateAfter))
    );
  }

  function syncThemeDom() {
    if (!hostEl) return;
    hostEl.setAttribute('data-klyra-theme', state.theme || 'violet-dusk');
    const c = state.userSettings?.chatCustomization || {};
    hostEl.style.setProperty('--kl-scene-opacity', String((c.sceneOpacity ?? 72) / 100));
    hostEl.style.setProperty('--kl-bubble-opacity', String((c.bubbleOpacity ?? 94) / 100));
  }

  function syncHash() {
    try {
      const id = state.routeParams?.id ? `/${encodeURIComponent(state.routeParams.id)}` : '';
      const target = `#klyra/${state.route}${id}`;
      if (window.location.hash !== target) {
        window.history.replaceState(null, '', target);
      }
    } catch {}
  }

  function navigate(route, params = {}, { pushHistory = true, keepDrawer = false } = {}) {
    if (pushHistory && state.route) {
      state.history.push({ route: state.route, params: { ...state.routeParams } });
      if (state.history.length > 30) state.history.shift();
    }
    state.route = route;
    state.routeParams = params || {};
    if (!keepDrawer) state.drawerOpen = false;
    state.contextMenuCharId = null;
    state.error = '';
    syncHash();
    render();
    loadRouteData(route, params);
    const scroller = hostEl?.querySelector('.kl-main');
    if (scroller) scroller.scrollTop = 0;
  }

  function goBack() {
    const prev = state.history.pop();
    if (prev) navigate(prev.route, prev.params, { pushHistory: false });
    else navigate('discover', {}, { pushHistory: false });
  }

  async function loadOverview(isAutoResync = false) {
    state.loading = true;
    state.error = '';
    render();
    try {
      // Send saved preference directly; server authoritatively enforces 18+ age verification.
      const sentNsfw = state.includeNsfw ? '1' : '0';
      const data = await apiGet('overview', {
        q: state.searchQuery,
        category: state.category,
        sort: state.sortBy,
        nsfw: sentNsfw,
        gif: state.onlyGif ? '1' : '0',
        gender: state.gender,
        tags: state.filterTags.join(','),
      });
      state.categories = Array.isArray(data.categories) ? data.categories : state.categories;
      state.characters = Array.isArray(data.characters) ? data.characters : [];
      state.favoriteIds = Array.isArray(data.favoriteIds) ? data.favoriteIds : [];
      state.subscriptions = Array.isArray(data.subscriptions) ? data.subscriptions : [];
      state.blockedIds = Array.isArray(data.blockedIds) ? data.blockedIds : [];
      state.threads = Array.isArray(data.threads) ? data.threads : [];
      state.groupThreads = Array.isArray(data.groupThreads) ? data.groupThreads : [];
      state.gallery = Array.isArray(data.gallery) ? data.gallery : [];
      state.stories = Array.isArray(data.stories) ? data.stories : [];
      state.lorebooks = Array.isArray(data.lorebooks) ? data.lorebooks : [];
      state.events = Array.isArray(data.events) ? data.events : [];
      if (data.bannerConfig) state.bannerConfig = data.bannerConfig;
      state.communityLinks = data.communityLinks || {};
      state.unreadNotifications = Number(data.unreadNotifications || 0);
      state.usageSummary = data.usageSummary || null;
      state.rankingFormula = data.rankingFormula || '';
      state.userSettings = data.userSettings || state.userSettings;
      if (root.NexusCloudSync?.reconcileKlyraAgeProfile) {
        try {
          const rec = await root.NexusCloudSync.reconcileKlyraAgeProfile({
            serverSettings: state.userSettings,
            apiPost,
          });
          if (rec?.serverSettings && typeof rec.serverSettings === 'object') {
            state.userSettings = { ...(state.userSettings || {}), ...rec.serverSettings };
          }
          if (rec?.profile && typeof rec.profile === 'object') {
            const p = rec.profile;
            state.userSettings = {
              ...(state.userSettings || {}),
              theme: state.userSettings?.theme || p.theme,
              language: state.userSettings?.language || p.language,
              ageVerifiedAt: Math.max(Number(state.userSettings?.ageVerifiedAt || 0), Number(p.ageVerifiedAt || 0)),
              ageRevalidateAfter: Math.max(Number(state.userSettings?.ageRevalidateAfter || 0), Number(p.ageRevalidateAfter || 0)),
              ageContested: Boolean(state.userSettings?.ageContested || p.ageContested),
              isAdultVerified: p.ageContested ? false : Boolean(p.isAdultVerified || state.userSettings?.isAdultVerified),
              communityTier: p.ageContested
                ? 'teen_sfw'
                : ((p.communityTier === 'adult_18' || state.userSettings?.communityTier === 'adult_18') ? 'adult_18' : 'teen_sfw'),
              pureMode: state.userSettings?.pureMode ?? p.pureMode ?? false,
            };
          }
        } catch {}
      }
      if (!cloudPrefsReconciled && root.NexusCloudSync?.loadKlyraWorkspace) {
        cloudPrefsReconciled = true;
        try {
          const remotePrefs = await root.NexusCloudSync.loadKlyraWorkspace();
          const localTs = Number(loadSavedPrefs()?.clientUpdatedMs || 0);
          const remoteTs = Number(remotePrefs?.clientUpdatedMs || 0);
          if (remotePrefs && remoteTs > localTs + 1000) {
            const prevNsfw = state.includeNsfw;
            applyRestoredPrefs(remotePrefs);
            safeStorageSet(PREFS_KEY, JSON.stringify({ ...buildPrefsSnapshot(), clientUpdatedMs: remoteTs }));
            // Re-hydrate ephemeral server JSON if it lost saved personal/settings fields after container restart
            if (remotePrefs.userSettingsSnapshot && !data.userSettings?.displayName && remotePrefs.userSettingsSnapshot.displayName) {
              const s = remotePrefs.userSettingsSnapshot;
              apiPost('update_settings', {
                displayName: s.displayName,
                gender: s.gender,
                publicGender: s.publicGender,
                birthDate: s.birthDate,
                bio: s.bio,
                avatarUrl: s.avatarUrl,
                systemFontSize: s.systemFontSize,
                autoVoicePlay: s.autoVoicePlay,
                pushNotifications: s.pushNotifications,
                neroEmotionLearning: typeof s.neroEmotionLearning === 'boolean' ? s.neroEmotionLearning : s.nexusEmotionLearning,
                nexusEmotionLearning: typeof s.neroEmotionLearning === 'boolean' ? s.neroEmotionLearning : s.nexusEmotionLearning,
                ...(Array.isArray(s.personas) ? { personas: s.personas.slice(0, 12) } : {}),
                enterToSend: s.enterToSend,
                pureMode: s.pureMode,
                parentalControl: s.parentalControl,
              }).then((r) => {
                if (r?.settings) state.userSettings = r.settings;
              }).catch(() => {});
            }
            if (prevNsfw !== state.includeNsfw && isAdultAllowed() && !isAutoResync) {
              return await loadOverview(true);
            }
          }
        } catch {}
      }
      state.viewer = data.viewer || null;
      state.isCreatorAdmin = Boolean(data.isCreatorAdmin);
      state.globalRules = Array.isArray(data.globalRules) ? data.globalRules : [];
      state.commentsCountByChar = data.commentsCountByChar || {};
      if (state.userSettings?.theme && !safeStorageGet(THEME_KEY, '')) {
        state.theme = state.userSettings.theme;
      }
      if (state.userSettings?.language && !safeStorageGet(LANG_KEY, '')) {
        state.lang = state.userSettings.language;
      }
      if (!isAdultAllowed()) {
        state.includeNsfw = false;
      } else if (loadSavedPrefs()?.includeNsfw === true) {
        state.includeNsfw = true;
      }
      // Auto-heal: if saved +18 became allowed after age reconciliation and server returned SFW-only list, re-fetch once immediately.
      const effectiveNsfw = isAdultAllowed() && state.includeNsfw ? '1' : '0';
      const hasAdultCategory = state.categories.some((cat) => cat === 'NSFW +18');
      if (!isAutoResync && effectiveNsfw === '1' && !hasAdultCategory) {
        return await loadOverview(true);
      }
      syncThemeDom();
    } catch (err) {
      state.error = err.message || 'Falha ao carregar o KlyraTalk.';
    } finally {
      state.loading = false;
      render();
    }
  }

  async function loadRouteData(route, params = {}) {
    try {
      if (route !== 'chat' && state.callState?.active) {
        endVoiceCall();
      }
      if (route === 'settings') {
        loadNeroStats();
      }
      if (route === 'discover') {
        await loadOverview();
      } else if (route === 'search') {
        const res = await apiGet('search', { q: params.q ?? state.searchQuery });
        state.searchResults = res;
        render();
      } else if (route === 'ranking') {
        const res = await apiGet('ranking', {
          type: state.rankingType,
          period: state.rankingPeriod,
          nsfw: isAdultAllowed() && state.includeNsfw ? '1' : '0',
        });
        state.rankingItems = res.items || [];
        state.rankingFormula = res.formula || '';
        render();
      } else if (route === 'character' && params.id) {
        state.loading = true;
        render();
        const res = await apiGet('character_profile', { characterId: params.id });
        state.profileChar = res.character;
        state.profileComments = res.comments || [];
        state.profileRelated = res.relatedCharacters || [];
        state.profileCreatorChars = res.creatorCharacters || [];
        state.profileScenarioCards = res.scenarioCards || [];
        state.profileLorebooks = res.linkedLorebooks || [];
        state.profileIsSub = Boolean(res.isSubscribed);
        state.profileIsBlocked = Boolean(res.isBlocked);
        state.profileTab = 'info';
        state.loading = false;
        render();
      } else if (route === 'chat' && params.id) {
        state.loading = true;
        state.visibleMsgLimit = 40;
        state.slashSuggestions = [];
        state.threadSearchHits = [];
        state.threadSearchQuery = '';
        state.editMsgObj = null;
        state.momentMsgObj = null;
        render();
        const res = await apiGet('thread', { characterId: params.id });
        state.activeChar = res.character;
        state.activeThread = res.thread;
        state.activeScenarioCards = res.scenarioCards || [];
        state.availableModels = res.availableModels || state.availableModels;
        state.chatDraft = (state.chatDraftsByChar && res.character?.id && state.chatDraftsByChar[res.character.id]) || '';
        state.loading = false;
        render();
        scrollChatBottom();
        if (res.character?.id) {
          loadQuickReplies(res.character.id);
          loadForks(res.character.id);
        }
      } else if (route === 'group' && params.id) {
        const found = (state.groupThreads || []).find((g) => g.id === params.id);
        state.activeGroup = found || null;
        state.groupNextCharId = '';
        render();
      } else if (route === 'editor') {
        const mRes = await apiGet('models').catch(() => ({ models: [] }));
        state.availableModels = mRes.models || [];
        if (params.id) {
          const existing = state.characters.find((c) => c.id === params.id);
          if (existing) {
            state.editorForm = {
              ...createEmptyEditorForm(),
              ...existing,
              greetings: Array.isArray(existing.greetings) && existing.greetings.length ? [...existing.greetings] : [existing.greeting || ''],
              tags: Array.isArray(existing.tags) ? [...existing.tags] : [],
              lorebookIds: Array.isArray(existing.lorebookIds) ? [...existing.lorebookIds] : [],
              originalityConfirmed: true,
            };
          }
        } else {
          const raw = safeStorageGet(DRAFT_KEY, '');
          if (raw) {
            try { state.editorForm = { ...createEmptyEditorForm(), ...JSON.parse(raw) }; }
            catch { state.editorForm = createEmptyEditorForm(); }
          } else {
            state.editorForm = createEmptyEditorForm();
          }
        }
        render();
      } else if (route === 'notifications') {
        const res = await apiGet('notifications', { category: state.notifFilter });
        state.notifications = res.notifications || [];
        state.unreadNotifications = Number(res.unreadCount || 0);
        render();
      } else if (route === 'plans' || route === 'credits') {
        const res = await apiGet('usage');
        state.usageSummary = res.usageSummary || state.usageSummary;
        render();
      } else if (route === 'events') {
        const res = await apiGet('events');
        state.events = res.events || [];
        state.bannerConfig = res.bannerConfig || state.bannerConfig;
        state.communityLinks = res.communityLinks || {};
        render();
      } else if (route === 'studio-image' || route === 'studio-video') {
        const res = await apiGet('models').catch(() => ({}));
        state.availableModels = res.models || [];
        state.imageProviderAvailable = Boolean(res.imageProviderAvailable);
        state.videoProviderAvailable = Boolean(res.videoProviderAvailable);
        render();
      } else if (route === 'rules' && state.isCreatorAdmin) {
        const res = await apiGet('global_rules');
        state.globalRules = res.globalRules || [];
        render();
      } else if (route === 'videos18') {
        if (!isAdultAllowed()) {
          state.error = 'Área exclusiva para contas verificadas 18+.';
          render();
          return;
        }
        state.videos18Loading = true;
        render();
        const res = await mediaGet('feed_videos', { tab: state.videos18Tab, offset: 0, limit: 15 });
        state.videos18 = res.videos || [];
        state.videos18HasMore = Boolean(res.hasMore);
        state.videos18Quota = res.quota || null;
        state.videos18Loading = false;
        render();
      }
    } catch (err) {
      state.loading = false;
      state.videos18Loading = false;
      state.error = err.message || 'Erro ao carregar seção.';
      render();
    }
  }

  function scrollChatBottom() {
    requestAnimationFrame(() => {
      const box = hostEl?.querySelector('.kl-chat-messages');
      if (box) box.scrollTop = box.scrollHeight;
    });
  }

  function saveEditorDraft() {
    if (!state.editorForm.id) {
      safeStorageSet(DRAFT_KEY, JSON.stringify(state.editorForm));
    }
  }

  async function readImageAsDataUrl(file, maxMb = 5) {
    if (!file) throw new Error('Selecione um arquivo de imagem.');
    if (file.size > maxMb * 1024 * 1024) throw new Error(`A imagem deve ter no máximo ${maxMb} MB.`);
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
      fr.readAsDataURL(file);
    });
  }

  // ==================== RENDERERS ====================

  function renderAgeGate() {
    const prefs = ['Feminino', 'Masculino', 'Não Binário'];
    return `
      <div class="kl-gate-overlay" role="dialog" aria-modal="true" aria-labelledby="kl-gate-title">
        <div class="kl-gate-card">
          <div class="kl-brand-mark">Klyra<span>Talk</span></div>
          <h1 id="kl-gate-title">Bem-vindo ao KlyraTalk</h1>
          <p class="kl-muted">Antes de entrar, informe sua data de nascimento para configurar a separação entre comunidade segura (SFW) e adultos verificados (+18).</p>
          <div class="kl-field">
            <label for="kl-gate-birth">Data de nascimento</label>
            <input id="kl-gate-birth" type="date" class="kl-input" value="${esc(state.ageGateBirth)}" max="${new Date().toISOString().slice(0, 10)}" />
          </div>
          <div class="kl-field">
            <label>O que você prefere explorar? (opcional)</label>
            <div class="kl-pref-grid">
              ${prefs.map((p) => {
                const active = state.ageGatePrefs.includes(p);
                return `<button type="button" class="kl-pref-card ${active ? 'is-active' : ''}" data-kl-gate-pref="${esc(p)}">
                  <span class="kl-pref-title">${esc(p)}</span>
                  <span class="kl-pref-sub">${active ? 'Selecionado' : 'Toque para filtrar'}</span>
                </button>`;
              }).join('')}
            </div>
          </div>
          <label class="kl-check">
            <input id="kl-gate-terms" type="checkbox" ${state.ageGateTerms ? 'checked' : ''} />
            <span>Li e aceito os Termos de Uso e a Política de Segurança de Conteúdo.</span>
          </label>
          ${state.ageGateError ? `<div class="kl-alert is-error">${esc(state.ageGateError)}</div>` : ''}
          <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-gate-submit ${state.ageGateSubmitting ? 'disabled' : ''}>
            ${state.ageGateSubmitting ? 'Verificando...' : 'Confirmar e entrar'}
          </button>
        </div>
      </div>`;
  }

  function renderTopBar() {
    const b = state.bannerConfig || {};
    const avatarLabel = (state.viewer?.displayName || 'U').slice(0, 1).toUpperCase();
    return `
      <header class="kl-topbar">
        <button type="button" class="kl-icon-btn" data-kl-drawer-toggle aria-label="Abrir menu">
          ${klIcon('menu', 21)}
        </button>
        <button type="button" class="kl-exit-chip" data-kl-exit-nexus title="Voltar ao NERVIY" aria-label="Sair do KlyraTalk e voltar ao NERVIY">
          ${klIcon('back', 16)}
          <span>Sair</span>
        </button>
        ${b.enabled !== false ? `
          <button type="button" class="kl-promo-banner" data-kl-nav="${esc(b.targetRoute || 'events')}">
            <span class="kl-promo-badge">${esc(b.badge || 'NOVO')}</span>
            <span class="kl-promo-text">${esc(b.title || 'KlyraTalk Studio')}</span>
          </button>` : `<div class="kl-topbar-spacer"></div>`}
        <div class="kl-topbar-actions">
          <button type="button" class="kl-icon-btn" data-kl-nav="search" aria-label="Pesquisar">
            ${klIcon('search', 19)}
          </button>
          <button type="button" class="kl-icon-btn" data-kl-open-modal="lang" aria-label="Idioma">
            ${klIcon('globe', 19)}
          </button>
          <button type="button" class="kl-icon-btn" data-kl-open-modal="tasks" aria-label="Tarefas e check-in">
            ${klIcon('calendar', 19)}
          </button>
          <button type="button" class="kl-avatar-btn" data-kl-nav="profile" aria-label="Meu perfil">${esc(avatarLabel)}</button>
        </div>
      </header>`;
  }

  function KUI() { return root.KlyraStudioUI || null; }

  function renderSidebar() {
    // Streamlined single-home drawer: ONLY real extras not already in the 5-tab bottom bar
    const items = [
      { id: 'studio-image', label: tr('createImage'), icon: 'studio-image' },
      { id: 'studio-video', label: tr('createVideo'), icon: 'studio-video' },
      { id: 'events', label: tr('events'), icon: 'events' },
      { id: 'ranking', label: tr('ranking'), icon: 'ranking' },
    ];
    if (isAdultAllowed()) {
      items.unshift({ id: 'videos18', label: 'Vídeos 18+', icon: 'videos' });
    }
    if (state.isCreatorAdmin) {
      items.push({ id: 'rules', label: 'Regras globais (Admin)', icon: 'rules' });
    }
    const cLinks = Object.entries(state.communityLinks || {}).filter(([, url]) => /^https:\/\//i.test(String(url || '')));
    return `
      <div class="kl-drawer-backdrop ${state.drawerOpen ? 'is-open' : ''}" data-kl-drawer-close></div>
      <aside class="kl-sidebar ${state.drawerOpen ? 'is-open' : ''}" aria-label="Navegação KlyraTalk">
        <div class="kl-sidebar-head">
          <div class="kl-brand-mark">Klyra<span>Talk</span></div>
          <button type="button" class="kl-icon-btn" data-kl-drawer-close aria-label="Fechar menu">${klIcon('close', 18)}</button>
        </div>
        <nav class="kl-sidebar-nav">
          ${items.map((it) => `
            <button type="button" class="kl-nav-item ${state.route === it.id ? 'is-active' : ''}" data-kl-nav="${it.id}">
              <span class="kl-nav-ico" aria-hidden="true">${klIcon(it.icon, 18)}</span>
              <span>${esc(it.label)}</span>
              ${it.badge ? `<span class="kl-nav-badge">${it.badge}</span>` : ''}
            </button>`).join('')}
        </nav>
        ${cLinks.length ? `
          <div class="kl-sidebar-section">
            <div class="kl-sidebar-label">${esc(tr('community'))}</div>
            ${cLinks.map(([k, url]) => `<a class="kl-nav-item" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(k.toUpperCase())}</a>`).join('')}
          </div>` : ''}
        <div class="kl-sidebar-section">
          <div class="kl-sidebar-label">Tema do KlyraTalk</div>
          <div class="kl-theme-swatches">
            ${KData().THEMES.map((th) => `
              <button type="button" class="kl-swatch-btn ${state.theme === th.id ? 'is-active' : ''}" data-kl-theme="${esc(th.id)}" title="${esc(th.desc)}">
                <span class="kl-swatch-dot" style="background:${esc(th.swatch)}"></span>
                <span>${esc(th.label)}</span>
              </button>`).join('')}
          </div>
        </div>
        <div class="kl-sidebar-section" style="margin-top:auto">
          <button type="button" class="kl-nav-item kl-nav-exit" data-kl-exit-nexus>
            <span class="kl-nav-ico" aria-hidden="true">${klIcon('exit', 18)}</span>
            <span>Sair para o NERVIY</span>
          </button>
        </div>
      </aside>`;
  }

  function renderCharacterCard(c) {
    const isFav = state.favoriteIds.includes(c.id);
    const menuOpen = state.contextMenuCharId === c.id;
    const rawTags = [];
    if (c.category && c.category !== 'Popular') rawTags.push(c.category);
    if (Array.isArray(c.tags)) {
      for (const t of c.tags) {
        if (t && !rawTags.includes(t)) rawTags.push(t);
        if (rawTags.length >= 4) break;
      }
    }
    return `
      <article class="kl-pb-card">
        <button type="button" class="kl-pb-card-media" data-kl-open-char="${esc(c.id)}" aria-label="Abrir perfil de ${esc(c.name)}">
          <img src="${esc(c.avatarUrl)}" alt="${esc(c.name)}" loading="lazy" />
          <div class="kl-pb-card-scrim"></div>
          <div class="kl-pb-card-count">${klIcon('comment', 12)}<span>${formatCount(c.chatCount || 0)}</span></div>
        </button>
        <div class="kl-pb-card-body">
          <div class="kl-pb-card-title-row">
            <button type="button" class="kl-pb-card-title" data-kl-open-char="${esc(c.id)}">${esc(c.name)}</button>
            <button type="button" class="kl-pb-card-menu-btn" data-kl-card-menu="${esc(c.id)}" aria-label="Opções de ${esc(c.name)}">${klIcon('alertCard', 16)}</button>
          </div>
          <p class="kl-pb-card-desc">${esc(c.shortDescription || c.bio || '')}</p>
          ${rawTags.length ? `<div class="kl-pb-card-tags">${rawTags.slice(0, 4).map((t) => `<span class="kl-pb-tag">${esc(t)}</span>`).join('')}</div>` : ''}
        </div>
        ${menuOpen ? `
          <div class="kl-ctx-menu" role="menu">
            <button type="button" data-kl-fav="${esc(c.id)}">${isFav ? 'Remover favorito' : 'Favoritar'}</button>
            <button type="button" data-kl-open-char="${esc(c.id)}">Ver ficha completa</button>
            <button type="button" data-kl-export-char="${esc(c.id)}">Exportar JSON</button>
            <button type="button" data-kl-block-char="${esc(c.id)}">Ocultar personagem</button>
            <button type="button" data-kl-report-open="${esc(c.id)}">Denunciar</button>
          </div>` : ''}
      </article>`;
  }

  function renderDiscover() {
    const activeEvent = (state.events || []).find((e) => e.featuredInFeed && e.status === 'active');
    const adultOk = isAdultAllowed();
    const trendingName = state.characters[0]?.name ? String(state.characters[0].name).split('(')[0].trim() : 'Sarada Uchiha';
    const visibleChars = state.discoverMode === 'following'
      ? state.characters.filter((c) => state.subscriptions.some((h) => h.toLowerCase() === String(c.creatorHandle || '').toLowerCase()))
      : state.characters;
    const catLabel = (cat) => (cat === 'Popular' ? 'Para você' : cat);

    return `
      <div class="kl-page kl-pb-home">
        <div class="kl-pb-mode-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${state.discoverMode === 'following'}" class="kl-pb-mode-btn ${state.discoverMode === 'following' ? 'is-active' : ''}" data-kl-discover-mode="following">
            <span>Seguindo</span>
            ${state.discoverMode === 'following' ? '<i class="kl-pb-mode-pill"></i>' : ''}
          </button>
          <button type="button" role="tab" aria-selected="${state.discoverMode === 'explore'}" class="kl-pb-mode-btn ${state.discoverMode === 'explore' ? 'is-active' : ''}" data-kl-discover-mode="explore">
            <span>Explorar</span>
            ${state.discoverMode === 'explore' ? '<i class="kl-pb-mode-pill"></i>' : ''}
          </button>
        </div>

        <div class="kl-pb-search-wrap">
          <button type="button" class="kl-pb-search-bar" data-kl-nav="search" aria-label="Buscar personagens">
            ${klIcon('search', 18)}
            <span>${esc(state.searchQuery || trendingName)}</span>
          </button>
          <button type="button" class="kl-pb-filter-trigger ${state.filtersOpen ? 'is-active' : ''}" data-kl-toggle-filters aria-label="Filtros">
            ${klIcon('settings', 18)}
          </button>
        </div>

        <div class="kl-pb-cats" role="tablist">
          ${state.categories.map((cat) => `
            <button type="button" class="kl-pb-cat ${state.discoverTab === 'characters' && state.category === cat ? 'is-active' : ''}" data-kl-cat="${esc(cat)}">${esc(catLabel(cat))}</button>`).join('')}
          ${adultOk ? `<button type="button" class="kl-pb-cat" data-kl-nav="videos18">Vídeos 18+</button>` : ''}
          <button type="button" class="kl-pb-cat ${state.discoverTab === 'photos' ? 'is-active' : ''}" data-kl-discover-tab="photos">Fotos</button>
          <button type="button" class="kl-pb-cat ${state.discoverTab === 'stories' ? 'is-active' : ''}" data-kl-discover-tab="stories">Histórias</button>
          <button type="button" class="kl-pb-cat ${state.discoverTab === 'lorebooks' ? 'is-active' : ''}" data-kl-discover-tab="lorebooks">Lorebooks</button>
          <button type="button" class="kl-pb-cat ${state.discoverTab === 'events' ? 'is-active' : ''}" data-kl-discover-tab="events">Eventos</button>
        </div>

        ${state.filtersOpen ? `
          <div class="kl-filter-panel">
            <div class="kl-filter-grid">
              <label class="kl-field-inline">
                <span>Ordenar</span>
                <select class="kl-input" data-kl-sort>
                  <option value="popular" ${state.sortBy === 'popular' ? 'selected' : ''}>Popular</option>
                  <option value="trending" ${state.sortBy === 'trending' ? 'selected' : ''}>Em alta</option>
                  <option value="new" ${state.sortBy === 'new' ? 'selected' : ''}>Recentes</option>
                  <option value="chats" ${state.sortBy === 'chats' ? 'selected' : ''}>Mais conversados</option>
                </select>
              </label>
              <label class="kl-field-inline">
                <span>Gênero</span>
                <select class="kl-input" data-kl-gender>
                  <option value="all" ${state.gender === 'all' ? 'selected' : ''}>Todos</option>
                  <option value="Feminino" ${state.gender === 'Feminino' ? 'selected' : ''}>Feminino</option>
                  <option value="Masculino" ${state.gender === 'Masculino' ? 'selected' : ''}>Masculino</option>
                  <option value="Não Binário" ${state.gender === 'Não Binário' ? 'selected' : ''}>Não Binário</option>
                </select>
              </label>
            </div>
            <div class="kl-filter-toggles">
              <label class="kl-check"><input type="checkbox" data-kl-gif-toggle ${state.onlyGif ? 'checked' : ''} /><span>Apenas GIFs animados</span></label>
              ${adultOk ? `<label class="kl-check"><input type="checkbox" data-kl-nsfw-toggle ${state.includeNsfw ? 'checked' : ''} /><span>Exibir conteúdo +18 (verificado)</span></label>` : `<span class="kl-muted">Modo Seguro SFW ativo</span>`}
            </div>
            <div class="kl-tag-cloud">
              ${KData().POPULAR_TAGS.slice(0, 12).map((tag) => `
                <button type="button" class="kl-chip ${state.filterTags.includes(tag) ? 'is-active' : ''}" data-kl-filter-tag="${esc(tag)}">${esc(tag)}</button>`).join('')}
            </div>
          </div>` : ''}

        ${state.discoverTab === 'characters' ? `
          ${activeEvent && state.discoverMode === 'explore' ? `
            <div class="kl-inline-event">
              <div>
                <div class="kl-eyebrow">Em destaque</div>
                <h3>${esc(activeEvent.title)}</h3>
                <p>${esc(activeEvent.description)}</p>
              </div>
              <button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-nav="${esc(activeEvent.targetRoute || 'events')}">${esc(activeEvent.ctaLabel || 'Abrir')}</button>
            </div>` : ''}

          ${state.loading ? `<div class="kl-pb-grid">${'<div class="kl-skeleton-card"></div>'.repeat(6)}</div>` :
            visibleChars.length ? `
              <div class="kl-pb-grid">${visibleChars.slice(0, state.discoverLimit).map(renderCharacterCard).join('')}</div>
              ${visibleChars.length > state.discoverLimit ? `
                <div class="kl-load-more-wrap">
                  <button type="button" class="kl-btn kl-btn-ghost" data-kl-load-more>Carregar mais (${visibleChars.length - state.discoverLimit} restantes)</button>
                </div>` : ''}` :
            `<div class="kl-empty">${KData().emptyStateSvg('search')}<p>${state.discoverMode === 'following' ? 'Você ainda não segue nenhum criador.' : esc(tr('emptyNoResults'))}</p><button type="button" class="kl-btn kl-btn-ghost" data-kl-reset-filters>${state.discoverMode === 'following' ? 'Voltar ao Explorar' : 'Limpar filtros'}</button></div>`
          }` : ''}

        ${state.discoverTab === 'photos' ? `
          <div class="kl-photo-grid">
            ${(state.gallery.length ? state.gallery : state.characters.slice(0, 12).map((c) => ({ id: c.id, imageUrl: c.avatarUrl, title: c.name, characterId: c.id }))).map((g, idx) => `
              <button type="button" class="kl-photo-tile" data-kl-photo-idx="${idx}" data-kl-photo-url="${esc(g.imageUrl)}" data-kl-photo-title="${esc(g.title || 'Foto')}">
                <img src="${esc(g.imageUrl)}" alt="${esc(g.title || 'Galeria')}" loading="lazy" />
                <span>${esc(g.title || '')}</span>
              </button>`).join('')}
          </div>` : ''}

        ${state.discoverTab === 'events' ? renderEventsList() : ''}
        ${state.discoverTab === 'stories' ? renderStoriesList() : ''}
        ${state.discoverTab === 'lorebooks' ? renderLorebooksList() : ''}
      </div>`;
  }

  function renderEventsList() {
    const canAdmin = state.isCreatorAdmin;
    return `
      <div class="kl-section-head">
        <h2>Eventos e novidades</h2>
        ${canAdmin ? `<button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-new-event>+ Novo evento</button>` : ''}
      </div>
      ${state.events.length ? `
        <div class="kl-card-stack">
          ${state.events.map((e) => `
            <article class="kl-info-card">
              <div class="kl-info-card-body">
                <div class="kl-eyebrow">${e.status === 'active' ? 'Ativo' : 'Encerrado'}</div>
                <h3>${esc(e.title)}</h3>
                <p>${esc(e.description)}</p>
                <div class="kl-card-actions">
                  <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-nav="${esc(e.targetRoute || 'discover')}">${esc(e.ctaLabel || 'Abrir')}</button>
                  ${canAdmin ? `<button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-edit-event="${esc(e.id)}">Editar</button><button type="button" class="kl-btn kl-btn-danger kl-btn-sm" data-kl-del-event="${esc(e.id)}">Excluir</button>` : ''}
                </div>
              </div>
            </article>`).join('')}
        </div>` : `<div class="kl-empty">${KData().emptyStateSvg('comments')}<p>Nenhum evento ativo no momento.</p></div>`}`;
  }

  function renderStoriesList() {
    return `
      <div class="kl-section-head">
        <h2>Histórias interativas</h2>
        <button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-new-story>+ Criar história</button>
      </div>
      ${state.stories.length ? `
        <div class="kl-card-stack">
          ${state.stories.map((s) => `
            <article class="kl-info-card">
              <div class="kl-info-card-body">
                <h3>${esc(s.title)}</h3>
                <p>${esc(s.description || s.scenario || '')}</p>
                <div class="kl-muted">${esc(s.world || 'Mundo livre')} · ${(s.chapters || []).length} capítulos · ${esc(s.creatorHandle || '')}</div>
                <div class="kl-card-actions">
                  <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-edit-story="${esc(s.id)}">Abrir / Editar</button>
                  ${(state.viewer?.id && s.creatorId === state.viewer.id) || state.isCreatorAdmin ? `<button type="button" class="kl-btn kl-btn-danger kl-btn-sm" data-kl-del-story="${esc(s.id)}">Excluir</button>` : ''}
                </div>
              </div>
            </article>`).join('')}
        </div>` : `<div class="kl-empty">${KData().emptyStateSvg('lore')}<p>Nenhuma história publicada ainda. Crie a primeira!</p></div>`}`;
  }

  function renderLorebooksList() {
    return `
      <div class="kl-section-head">
        <h2>Livros de Lore</h2>
        <button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-new-lore>+ Criar Lorebook</button>
      </div>
      ${state.lorebooks.length ? `
        <div class="kl-card-stack">
          ${state.lorebooks.map((lb) => `
            <article class="kl-info-card">
              <div class="kl-info-card-body">
                <h3>${esc(lb.title)}</h3>
                <p>${esc(lb.description || '')}</p>
                <div class="kl-muted">${esc(lb.world || 'Geral')} · ${(lb.entries || []).length} entradas · ${esc(lb.creatorHandle || '')}</div>
                <div class="kl-card-actions">
                  <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-edit-lore="${esc(lb.id)}">Abrir / Editar</button>
                  ${(state.viewer?.id && lb.creatorId === state.viewer.id) || state.isCreatorAdmin ? `<button type="button" class="kl-btn kl-btn-danger kl-btn-sm" data-kl-del-lore="${esc(lb.id)}">Excluir</button>` : ''}
                </div>
              </div>
            </article>`).join('')}
        </div>` : `<div class="kl-empty">${KData().emptyStateSvg('lore')}<p>Nenhum Lorebook encontrado.</p></div>`}`;
  }

  function renderSearch() {
    const res = state.searchResults;
    return `
      <div class="kl-page">
        <div class="kl-subhead">
          <button type="button" class="kl-icon-btn" data-kl-back aria-label="Voltar">←</button>
          <input type="search" class="kl-input kl-grow" id="kl-search-input" placeholder="${esc(tr('searchPlaceholder'))}" value="${esc(state.searchQuery)}" />
          <button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-run-search>Buscar</button>
        </div>
        <div class="kl-block">
          <h3>Tags populares</h3>
          <div class="kl-tag-cloud">
            ${KData().POPULAR_TAGS.map((tag) => `<button type="button" class="kl-chip" data-kl-search-tag="${esc(tag)}">${esc(tag)}</button>`).join('')}
          </div>
        </div>
        ${res ? `
          <div class="kl-block">
            <h3>Personagens (${res.characters?.length || 0})</h3>
            ${res.characters?.length ? `<div class="kl-char-grid">${res.characters.map(renderCharacterCard).join('')}</div>` : `<p class="kl-muted">Nenhum personagem encontrado.</p>`}
          </div>
          ${res.rankingPreview?.length ? `
            <div class="kl-block">
              <h3>Ranking da semana</h3>
              <div class="kl-rank-mini-list">
                ${res.rankingPreview.map((r) => `
                  <button type="button" class="kl-rank-mini" data-kl-open-char="${esc(r.id)}">
                    <span class="kl-rank-num">#${r.rank}</span>
                    <img src="${esc(r.avatarUrl)}" alt="${esc(r.name)}" />
                    <span>${esc(r.name)}</span>
                  </button>`).join('')}
              </div>
            </div>` : ''}
        ` : `<div class="kl-empty">${KData().emptyStateSvg('search')}<p>Digite um termo ou toque em uma tag para pesquisar.</p></div>`}
      </div>`;
  }

  function renderCharacterProfile() {
    const c = state.profileChar;
    if (state.loading) return `<div class="kl-page"><div class="kl-skeleton-hero"></div></div>`;
    if (!c) return `<div class="kl-page"><div class="kl-empty"><p>${esc(state.error || 'Personagem não encontrado.')}</p><button type="button" class="kl-btn kl-btn-ghost" data-kl-back>Voltar</button></div></div>`;
    const isFav = state.favoriteIds.includes(c.id);
    const album = Array.from(new Set([c.avatarUrl, ...(c.galleryUrls || []), ...(state.profileScenarioCards || []).map((x) => x.imageUrl)].filter(Boolean)));
    const canEdit = (state.viewer?.id && c.creatorId === state.viewer.id) || state.isCreatorAdmin;

    return `
      <div class="kl-page kl-has-bottom-bar">
        <div class="kl-profile-hero">
          <img src="${esc(c.avatarUrl)}" alt="${esc(c.name)}" />
          <div class="kl-profile-hero-scrim"></div>
          <div class="kl-profile-top-actions">
            <button type="button" class="kl-icon-btn is-glass" data-kl-back aria-label="Voltar">←</button>
            <div class="kl-row-gap">
              ${canEdit ? `<button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-nav-edit="${esc(c.id)}">Editar</button>` : ''}
              <button type="button" class="kl-icon-btn is-glass" data-kl-export-char="${esc(c.id)}" aria-label="Exportar JSON">⤓</button>
            </div>
          </div>
          <div class="kl-profile-hero-info">
            <h1>${esc(c.name)}</h1>
            <p>${esc(c.shortDescription || '')}</p>
            <div class="kl-stats-line">
              <span>${formatCount(c.viewCount || 0)} views</span>
              <span>${formatCount(c.chatCount || 0)} chats</span>
              <span>${formatCount(c.favoriteCount || 0)} favoritos</span>
              <span>v${c.cardVersion || 1}</span>
              <span>${c.nsfw ? '18+' : '16-'}</span>
            </div>
          </div>
        </div>

        <div class="kl-tabs-bar">
          <button type="button" class="kl-tab ${state.profileTab === 'info' ? 'is-active' : ''}" data-kl-profile-tab="info">Informações</button>
          <button type="button" class="kl-tab ${state.profileTab === 'comments' ? 'is-active' : ''}" data-kl-profile-tab="comments">Comentários (${state.profileComments.length})</button>
        </div>

        ${state.profileTab === 'info' ? `
          <div class="kl-block">
            <div class="kl-creator-strip">
              <div>
                <strong>${esc(c.creatorName || 'Criador')}</strong>
                <div class="kl-muted">${esc(c.creatorHandle || '')}</div>
              </div>
              <button type="button" class="kl-btn ${state.profileIsSub ? 'kl-btn-ghost' : 'kl-btn-primary'} kl-btn-sm" data-kl-follow="${esc(c.creatorHandle || '')}">${state.profileIsSub ? tr('following') : tr('follow')}</button>
            </div>
          </div>

          <div class="kl-block">
            <h3>Álbum de fotos</h3>
            <div class="kl-album-strip">
              ${album.map((url, idx) => `<button type="button" class="kl-album-thumb" data-kl-album-open="${idx}"><img src="${esc(url)}" alt="Foto ${idx + 1}" loading="lazy" /></button>`).join('')}
            </div>
          </div>

          <div class="kl-block">
            <h3>Introdução</h3>
            <div class="kl-intro-box ${state.profileIntroExpanded ? 'is-expanded' : ''}">
              <p>${esc(c.bio || c.shortDescription || '')}</p>
              ${c.sceneIntro ? `<p class="kl-muted">${esc(c.sceneIntro)}</p>` : ''}
            </div>
            <button type="button" class="kl-link-btn" data-kl-toggle-intro>${state.profileIntroExpanded ? 'Mostrar menos' : 'Expandir introdução'}</button>
          </div>

          ${(c.tags || []).length ? `<div class="kl-block"><h3>Tags</h3><div class="kl-tag-cloud">${c.tags.map((t) => `<span class="kl-chip">${esc(t)}</span>`).join('')}</div></div>` : ''}

          ${state.profileLorebooks.length ? `<div class="kl-block"><h3>Lorebooks vinculados</h3>${state.profileLorebooks.map((lb) => `<div class="kl-info-line"><strong>${esc(lb.title)}</strong><span class="kl-muted">${(lb.entries || []).length} entradas</span></div>`).join('')}</div>` : ''}

          ${state.profileRelated.length ? `
            <div class="kl-block">
              <h3>Talvez você goste</h3>
              <div class="kl-hscroll">
                ${state.profileRelated.map((r) => `<button type="button" class="kl-mini-char" data-kl-open-char="${esc(r.id)}"><img src="${esc(r.avatarUrl)}" alt="${esc(r.name)}" loading="lazy" /><span>${esc(r.name)}</span></button>`).join('')}
              </div>
            </div>` : ''}
        ` : `
          <div class="kl-block">
            <form class="kl-comment-form" data-kl-comment-form>
              <textarea id="kl-comment-text" class="kl-input" rows="2" maxlength="500" placeholder="Escreva um comentário construtivo..."></textarea>
              <button type="submit" class="kl-btn kl-btn-primary kl-btn-sm">Publicar</button>
            </form>
            ${state.profileComments.length ? `
              <div class="kl-comment-list">
                ${state.profileComments.map((cm) => `
                  <div class="kl-comment-item">
                    <div class="kl-comment-head"><strong>${esc(cm.authorName || 'Usuário')}</strong><span class="kl-muted">${formatDate(cm.createdAt)}</span></div>
                    <p>${esc(cm.text)}</p>
                    <div class="kl-row-gap">
                      <button type="button" class="kl-link-btn" data-kl-like-comment="${esc(cm.id)}">Curtir (${cm.likesCount || 0})</button>
                      <button type="button" class="kl-link-btn is-danger" data-kl-del-comment="${esc(cm.id)}">Excluir</button>
                    </div>
                  </div>`).join('')}
              </div>` : `<div class="kl-empty">${KData().emptyStateSvg('comments')}<p>Nenhum comentário ainda. Seja o primeiro a opinar.</p></div>`}
          </div>`}

        <div class="kl-bottom-cta">
          <button type="button" class="kl-btn kl-btn-ghost" data-kl-fav="${esc(c.id)}">${isFav ? 'Favoritado' : tr('favorite')}</button>
          <button type="button" class="kl-btn kl-btn-primary kl-grow" data-kl-start-chat="${esc(c.id)}">${esc(tr('startChat'))}</button>
        </div>

        ${state.albumModalIdx >= 0 ? `
          <div class="kl-modal-backdrop" data-kl-album-close>
            <div class="kl-lightbox" data-stop>
              <img src="${esc(album[state.albumModalIdx] || c.avatarUrl)}" alt="Foto ampliada" />
              <div class="kl-lightbox-bar">
                <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-album-step="-1">← Anterior</button>
                <span>${state.albumModalIdx + 1} / ${album.length}</span>
                <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-album-step="1">Próxima →</button>
                <button type="button" class="kl-icon-btn" data-kl-album-close>✕</button>
              </div>
            </div>
          </div>` : ''}
      </div>`;
  }

  function renderRanking() {
    const periods = state.rankingType === 'characters'
      ? [['weekly', 'Semanal'], ['monthly', 'Mensal'], ['trending', 'Em alta']]
      : [['weekly', 'Semanal'], ['monthly', 'Mensal'], ['all', 'Todo período'], ['new', 'Novos']];
    return `
      <div class="kl-page">
        <div class="kl-section-head"><h1>${esc(tr('ranking'))}</h1></div>
        <div class="kl-tabs-bar">
          <button type="button" class="kl-tab ${state.rankingType === 'characters' ? 'is-active' : ''}" data-kl-rank-type="characters">Personagens</button>
          <button type="button" class="kl-tab ${state.rankingType === 'creators' ? 'is-active' : ''}" data-kl-rank-type="creators">Criadores</button>
        </div>
        <div class="kl-cat-scroll">
          ${periods.map(([id, label]) => `<button type="button" class="kl-cat-btn ${state.rankingPeriod === id ? 'is-active' : ''}" data-kl-rank-period="${id}">${esc(label)}</button>`).join('')}
        </div>
        <div class="kl-formula-note">Fórmula real: ${esc(state.rankingFormula || 'score = conversas + favoritos×4 + comentários×3 + views×0.5')}</div>
        ${state.rankingItems.length ? `
          <div class="kl-rank-list">
            ${state.rankingItems.map((it) => state.rankingType === 'characters' ? `
              <button type="button" class="kl-rank-row ${it.rank <= 3 ? 'is-top' : ''}" data-kl-open-char="${esc(it.id)}">
                <span class="kl-rank-num">#${it.rank}</span>
                <img src="${esc(it.avatarUrl)}" alt="${esc(it.name)}" />
                <div class="kl-rank-body">
                  <strong>${esc(it.name)}</strong>
                  <span class="kl-muted">${formatCount(it.chatCount || 0)} chats · ${formatCount(it.favoriteCount || 0)} favs</span>
                </div>
                <span class="kl-rank-score">${it.score}</span>
              </button>` : `
              <div class="kl-creator-rank-card ${it.rank <= 3 ? 'is-top' : ''}">
                <div class="kl-creator-rank-head">
                  <span class="kl-rank-num">#${it.rank}</span>
                  <div>
                    <strong>${esc(it.name)}</strong>
                    <div class="kl-muted">${esc(it.handle)} · ${it.followers} seguidores · ${it.score} pts</div>
                  </div>
                </div>
                <div class="kl-hscroll">
                  ${(it.characters || []).map((ch) => `<button type="button" class="kl-mini-char" data-kl-open-char="${esc(ch.id)}"><img src="${esc(ch.avatarUrl)}" alt="${esc(ch.name)}" /><span>${esc(ch.name)}</span></button>`).join('')}
                </div>
              </div>`).join('')}
          </div>` : `<div class="kl-empty"><p>Sem dados de ranking ainda.</p></div>`}
      </div>`;
  }

  function renderChatsList() {
    const q = String(state.chatListQuery || '').trim().toLowerCase();
    const filteredThreads = state.threads.filter((t) => !q || `${t.characterName} ${t.lastMessageText || ''}`.toLowerCase().includes(q));
    const filteredGroups = state.groupThreads.filter((g) => !q || `${g.title || ''}`.toLowerCase().includes(q));
    return `
      <div class="kl-page kl-pb-chats">
        <div class="kl-pb-chats-top">
          <div class="kl-pb-search-bar is-input-wrap">
            ${klIcon('search', 18)}
            <input id="kl-chat-list-q" type="search" placeholder="Buscar conversas..." value="${esc(state.chatListQuery || '')}" />
          </div>
          <button type="button" class="kl-pb-icon-square" data-kl-open-modal="new-group" aria-label="Novo grupo" title="Novo grupo">${klIcon('group', 19)}</button>
        </div>
        ${filteredGroups.length ? `
          <div class="kl-pb-chat-list">
            ${filteredGroups.map((g) => `
              <button type="button" class="kl-pb-chat-row" data-kl-open-group="${esc(g.id)}">
                <div class="kl-pb-chat-ava is-group">${(g.participants || []).length}</div>
                <div class="kl-pb-chat-meta">
                  <div class="kl-pb-chat-row-top"><strong>${esc(g.title)}</strong><span>${formatChatRelativeTime(g.updatedAt)}</span></div>
                  <p>Grupo · ${(g.messages || []).length} mensagens</p>
                </div>
              </button>`).join('')}
          </div>` : ''}
        ${filteredThreads.length ? `
          <div class="kl-pb-chat-list">
            ${filteredThreads.map((t) => `
              <button type="button" class="kl-pb-chat-row" data-kl-start-chat="${esc(t.characterId)}">
                <img class="kl-pb-chat-ava" src="${esc(t.avatarUrl)}" alt="${esc(t.characterName)}" loading="lazy" />
                <div class="kl-pb-chat-meta">
                  <div class="kl-pb-chat-row-top"><strong>${esc(t.characterName)}</strong><span>${formatChatRelativeTime(t.updatedAt)}</span></div>
                  <p>${esc(t.lastMessageText || 'Toque para iniciar a conversa...')}</p>
                </div>
              </button>`).join('')}
          </div>` : `<div class="kl-empty">${KData().emptyStateSvg('comments')}<p>${q ? 'Nenhuma conversa encontrada.' : 'Suas conversas aparecerão aqui.'}</p><button type="button" class="kl-btn kl-btn-primary" data-kl-nav="discover">Explorar personagens</button></div>`}
      </div>`;
  }

  function renderChat() {
    const c = state.activeChar;
    const th = state.activeThread;
    if (state.loading || !c || !th) {
      return `<div class="kl-page"><div class="kl-empty"><p>${esc(state.error || 'Carregando conversa...')}</p><button type="button" class="kl-btn kl-btn-ghost" data-kl-back>Voltar</button></div></div>`;
    }
    const ui = KUI();
    const cust = state.userSettings?.chatCustomization || {};
    const messages = Array.isArray(th.messages) ? th.messages : [];
    const win = ui ? ui.sliceVisibleMessagesClient(messages, state.visibleMsgLimit || 40) : { items: messages, hiddenCount: 0 };
    const activeBgUrl = th.chatBackgroundUrl || c.chatBgUrl || '';
    const isBgVideo = isVideoAsset(activeBgUrl);
    const ambientBackdropUrl = activeBgUrl && !isBgVideo ? activeBgUrl : c.avatarUrl;
    const bgStyle = activeBgUrl && !isBgVideo ? `background-image:url('${esc(activeBgUrl)}')` : '';
    const activeSupporting = Array.isArray(th.activeSupporting) ? th.activeSupporting.filter((s) => s && s.label) : [];
    const pinCount = messages.filter((m) => m && m.pinned).length;
    const hasMemory = (th.memories || []).length > 0 || pinCount > 0 || Boolean(th.sceneSummary) || Boolean(th.authorsNote);
    const userAvatarUrl = th.userPersona?.avatarUrl || state.userSettings?.avatarUrl || '';
    const activeUserName = th.userPersona?.name || state.viewer?.displayName || 'Você';
    const userInitial = activeUserName.slice(0, 1).toUpperCase();
    const lastBotMsg = [...messages].reverse().find((m) => m.role !== 'user');
    const mood = ui ? ui.getMoodLabel(th.moodState) : { mood: 'Curiosa', pct: 24 };
    const quickChips = (state.quickRepliesCharId === c.id && Array.isArray(state.quickReplies) && state.quickReplies.length)
      ? state.quickReplies
      : [];
    const fmtMsg = (m) => ui
      ? ui.formatRoleplayCached(m, c.name, activeUserName, formatRoleplayHtml)
      : formatRoleplayHtml(m.text, c.name, activeUserName);
    const msgActions = (m, isBot) => `
      <div class="kl-msg-actions-row">
        ${isBot ? `<button type="button" class="kl-mini-act" data-kl-speak-msg="${esc(m.id)}" title="Ouvir fala" aria-label="Ouvir fala">🔊</button>` : ''}
        <button type="button" class="kl-mini-act ${m.pinned ? 'is-pinned' : ''}" data-kl-pin-msg="${esc(m.id)}" title="${m.pinned ? 'Desafixar' : 'Fixar na memória'}" aria-label="Fixar mensagem">${m.pinned ? '📌' : 'Pin'}</button>
        <button type="button" class="kl-mini-act" data-kl-edit-msg="${esc(m.id)}" title="Editar" aria-label="Editar mensagem">✎</button>
        <button type="button" class="kl-mini-act" data-kl-fork-msg="${esc(m.id)}" title="Ramificar daqui" aria-label="Ramificar conversa">⑂</button>
        <button type="button" class="kl-mini-act" data-kl-rewind-msg="${esc(m.id)}" title="Voltar até aqui" aria-label="Voltar até aqui">↶</button>
        ${isBot ? `<button type="button" class="kl-mini-act" data-kl-moment-msg="${esc(m.id)}" title="Card de Momento" aria-label="Gerar card de momento">Card</button>` : ''}
      </div>`;

    return `
      <div class="kl-chat-shell kl-pb-chat-shell ${cust.fullscreen ? 'is-fullscreen' : ''}">
        <header class="kl-pb-chat-header">
          <button type="button" class="kl-pb-head-btn" data-kl-back aria-label="Voltar">${klIcon('chevronLeft', 22)}</button>
          <button type="button" class="kl-pb-head-title" data-kl-open-char="${esc(c.id)}">
            <strong>${esc(c.name)}</strong>
            <span class="kl-pb-mood-pill" title="Humor e vínculo na cena">${esc(mood.mood)} <b>${mood.pct}%</b></span>
          </button>
          <button type="button" class="kl-pb-head-btn" data-kl-call-start aria-label="Chamada de voz" title="Modo Chamada de voz">📞</button>
          <button type="button" class="kl-pb-head-btn ${hasMemory ? 'is-glow' : ''}" data-kl-toggle-memories aria-label="Memória da cena" title="Memórias, Pins, Nota e Busca">${klIcon('brain', 19)}</button>
          <button type="button" class="kl-pb-head-btn" data-kl-chat-drawer aria-label="Ajustes da cena" title="Ajustes da cena">${klIcon('settings', 19)}</button>
        </header>

        ${activeSupporting.length ? `
          <div class="kl-pb-scene-bar">
            <span class="kl-pb-scene-label">Na cena:</span>
            <span class="kl-pb-scene-chip is-main">${esc(String(c.name || '').split('(')[0].trim())}</span>
            ${activeSupporting.map((s) => `
              <button type="button" class="kl-pb-scene-chip" data-kl-dismiss-npc="${esc(s.key)}" title="Remover ${esc(s.label)} da cena">
                ${esc(s.label)} ×
              </button>`).join('')}
          </div>` : ''}

        <div class="kl-chat-stage kl-pb-chat-stage" style="${bgStyle}">
          ${!activeBgUrl && ambientBackdropUrl ? `<div class="kl-chat-ambient-bg" style="background-image:url('${esc(ambientBackdropUrl)}')"></div>` : ''}
          ${isBgVideo ? `<video class="kl-chat-bg-video" src="${esc(activeBgUrl)}" autoplay loop muted playsinline></video>` : ''}
          <div class="kl-chat-scrim kl-pb-chat-scrim"></div>
          <div class="kl-chat-messages kl-pb-messages">
            ${win.hiddenCount > 0 ? `<button type="button" class="kl-load-older-btn" data-kl-load-older>Carregar mensagens anteriores (${win.hiddenCount})</button>` : ''}
            ${win.items.map((m) => {
              const isLastBot = lastBotMsg && m.id === lastBotMsg.id;
              const vars = Array.isArray(m.variants) && m.variants.length ? m.variants : [m.text];
              const vIdx = Math.max(0, Math.min(vars.length - 1, Number(m.activeVariantIdx || 0)));
              return m.role === 'user' ? `
                <div class="kl-pb-msg is-user" data-kl-msg-id="${esc(m.id)}">
                  <div class="kl-pb-bubble-wrap">
                    <div class="kl-pb-bubble is-user">
                      <div class="kl-msg-text">${fmtMsg(m)}</div>
                    </div>
                    ${msgActions(m, false)}
                  </div>
                  ${userAvatarUrl
                    ? `<img class="kl-pb-msg-ava" src="${esc(userAvatarUrl)}" alt="" />`
                    : `<span class="kl-pb-msg-ava is-initial">${esc(userInitial)}</span>`}
                </div>` : `
                <div class="kl-pb-msg is-bot ${isLastBot ? 'is-last-bot' : ''}" data-kl-msg-id="${esc(m.id)}">
                  <img class="kl-pb-msg-ava" src="${esc(c.avatarUrl)}" alt="" />
                  <div class="kl-pb-bubble-wrap">
                    <div class="kl-pb-bubble is-bot">
                      <div class="kl-msg-text">${fmtMsg(m)}</div>
                    </div>
                    ${isLastBot ? `
                      <div class="kl-swipe-bar" aria-label="Variações de resposta">
                        <button type="button" class="kl-swipe-btn" data-kl-swipe-prev="${esc(m.id)}" ${vIdx <= 0 ? 'disabled' : ''} aria-label="Variação anterior">‹</button>
                        <span class="kl-swipe-count">${vIdx + 1}/${vars.length}</span>
                        <button type="button" class="kl-swipe-btn" data-kl-swipe-next="${esc(m.id)}" ${state.chatStreaming ? 'disabled' : ''} aria-label="Próxima variação">›</button>
                      </div>` : ''}
                    ${msgActions(m, true)}
                  </div>
                </div>`;
            }).join('')}
            ${state.chatStreaming ? `
              <div class="kl-pb-msg is-bot is-streaming" data-kl-streaming-msg="1">
                <img class="kl-pb-msg-ava" src="${esc(c.avatarUrl)}" alt="" />
                <div class="kl-pb-bubble-wrap">
                  <span class="kl-pb-voice-pill kl-stream-badge">${state.chatStreamText ? 'Respondendo' : '...'}</span>
                  <div class="kl-pb-bubble is-bot">
                    <div class="kl-msg-text">${state.chatStreamText
                      ? formatRoleplayHtml(state.chatStreamText, c.name, activeUserName)
                      : '<div class="kl-typing-wave" aria-label="Digitando"><span></span><span></span><span></span></div>'}</div>
                  </div>
                </div>
              </div>` : ''}
            ${state.lastChatError ? `
              <div class="kl-alert is-error kl-chat-err">
                <span>${esc(state.lastChatError)}</span>
                <div class="kl-row-gap">
                  <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-retry-chat>Tentar novamente</button>
                </div>
              </div>` : ''}
          </div>
        </div>

        ${state.slashSuggestions?.length ? `
          <div class="kl-slash-menu" role="listbox" aria-label="Comandos rápidos">
            ${state.slashSuggestions.map((sc) => `
              <button type="button" class="kl-slash-item" data-kl-pick-slash="${esc(sc.cmd)}">
                <strong>${esc(sc.cmd)}</strong>
                <span>${esc(sc.desc)}</span>
              </button>`).join('')}
          </div>` : ''}

        <div class="kl-quick-replies-bar" aria-label="Sugestões rápidas de resposta">
          ${quickChips.map((q) => `<button type="button" class="kl-qr-chip" data-kl-qr-fill="${esc(q)}">${esc(q)}</button>`).join('')}
          <button type="button" class="kl-qr-refresh" data-kl-qr-refresh title="Gerar novas sugestões" aria-label="Gerar sugestões rápidas">✦</button>
        </div>

        <form class="kl-pb-composer" data-kl-chat-form>
          <button type="button" class="kl-pb-comp-side" data-kl-continue title="Continuar cena" aria-label="Continuar cena">${klIcon('fastForward', 19)}</button>
          <div class="kl-pb-input-pill">
            <textarea id="kl-chat-input" class="kl-pb-textarea" rows="1" placeholder="Fale, *ação*, /comando ou (OOC: nota)...">${esc(state.chatDraft)}</textarea>
            <button type="button" class="kl-pb-inspire-btn" data-kl-open-personas title="Trocar Persona" aria-label="Trocar persona">${klIcon('user', 17)}</button>
          </div>
          <button type="submit" class="kl-pb-send-btn" ${state.chatStreaming ? 'disabled' : ''} aria-label="Enviar">${klIcon('send', 18)}</button>
        </form>

        ${state.chatMemoriesOpen && ui ? ui.renderSceneMemorySheet({
          char: c,
          th,
          memTab: state.memTab || 'facts',
          searchQuery: state.threadSearchQuery || '',
          searchHits: state.threadSearchHits || [],
          forks: state.threadForks || [],
          esc,
        }) : ''}
        ${state.chatDrawerOpen ? renderChatSettingsDrawer(c, th, cust) : ''}
        ${state.editMsgObj && ui ? ui.renderEditMessageModal({ msg: state.editMsgObj, esc }) : ''}
        ${state.momentMsgObj && ui ? ui.renderMomentCardModal({ char: c, msg: state.momentMsgObj, esc }) : ''}
        ${state.callState?.active && ui ? ui.renderVoiceCallOverlay({ char: c, callState: state.callState, esc }) : ''}
      </div>`;
  }

  function renderChatSettingsDrawer(c, th, cust) {
    const ui = KUI();
    const personas = state.userSettings?.personas || [];
    const scenarios = (ui?.SCENARIO_PRESETS_UI || []).filter((s) => isAdultAllowed() || !s.adultOnly);
    const presets = ui?.WRITING_PRESETS_UI || [];
    return `
      <div class="kl-drawer-backdrop is-open" data-kl-chat-drawer></div>
      <aside class="kl-chat-settings-drawer is-open" aria-label="Ajustes da cena">
        <div class="kl-sidebar-head">
          <h3>Ajustes da Cena</h3>
          <button type="button" class="kl-icon-btn" data-kl-chat-drawer aria-label="Fechar">✕</button>
        </div>
        <div class="kl-drawer-scroll">
          <section class="kl-set-sec">
            <h4>Persona neste chat</h4>
            <select id="kl-set-active-persona" class="kl-input">
              <option value="">Usar perfil principal</option>
              ${personas.map((p) => `<option value="${esc(p.id)}" ${th.activePersonaId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
            </select>
            <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm kl-btn-block" data-kl-open-personas>Gerenciar Personas (${personas.length})</button>
          </section>
          <section class="kl-set-sec">
            <h4>Preset de escrita & criatividade</h4>
            <select id="kl-set-preset" class="kl-input">
              ${presets.map((pr) => `<option value="${esc(pr.id)}" ${(th.writingPreset || 'balanced') === pr.id ? 'selected' : ''}>${esc(pr.label)} — ${esc(pr.desc)}</option>`).join('')}
            </select>
            <label class="kl-field-inline"><span>Criatividade (${Math.round(Number(th.creativity || 0.82) * 100)}%)</span><input type="range" id="kl-set-creativity" min="0.4" max="1.1" step="0.05" value="${Number(th.creativity || 0.82)}" /></label>
          </section>
          <section class="kl-set-sec">
            <h4>Cenário pronto</h4>
            <select id="kl-set-scenario" class="kl-input">
              ${scenarios.map((sc) => `<option value="${esc(sc.id)}" ${(th.scenarioId || 'default') === sc.id ? 'selected' : ''}>${esc(sc.label)} — ${esc(sc.desc)}</option>`).join('')}
            </select>
          </section>
          <section class="kl-set-sec">
            <h4>Voz & Visual</h4>
            <label class="kl-check"><input type="checkbox" id="kl-set-autovoice" ${th.autoVoice ? 'checked' : ''} /><span>Leitura de voz automática</span></label>
            <label class="kl-field-stack">
              <span>Voz travada do personagem</span>
              <select id="kl-set-char-voice" class="kl-input">
                ${((root.NexusVoiceCore?.CHARACTER_VOICE_CATALOG) || [
                  { id: 'velvet_formal', label: 'Elegante & Sedutora' },
                  { id: 'determinada_brilhante', label: 'Determinada & Firme' },
                  { id: 'doce_serena', label: 'Doce & Delicada' },
                  { id: 'inteligente_intensa', label: 'Focada & Estratégica' },
                ]).map((v) => `<option value="${esc(v.id)}" ${(th.voiceProfileId || c?.voiceProfileId || 'velvet_formal') === v.id ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
              </select>
            </label>
            ${th.voiceCueLabel ? `<p class="kl-muted" style="margin:2px 0 6px;font-size:11.5px;">${esc(th.voiceCueLabel)}</p>` : ''}
            <div class="kl-row-gap">
              <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-auto-voice-photo>Detectar pela foto</button>
              <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-open-voice-creator>Criar Voz</button>
            </div>
            <input type="url" id="kl-bg-url" class="kl-input" placeholder="Fundo HTTPS / GIF / MP4..." value="${esc(th.chatBackgroundUrl || '')}" />
            <label class="kl-check"><input type="checkbox" id="kl-cust-full" ${cust.fullscreen ? 'checked' : ''} /><span>Modo tela cheia</span></label>
          </section>
          <section class="kl-set-sec">
            <h4>Ações da cena</h4>
            <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm kl-btn-block" data-kl-open-char="${esc(c.id)}">Abrir ficha do personagem</button>
            <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm kl-btn-block" data-kl-clear-thread>Iniciar nova conversa</button>
          </section>
          <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-save-chat-settings>Aplicar ajustes</button>
        </div>
      </aside>`;
  }

  function renderGroupChat() {
    const g = state.activeGroup;
    if (!g) return `<div class="kl-page"><div class="kl-empty"><p>Grupo não encontrado.</p><button type="button" class="kl-btn kl-btn-ghost" data-kl-nav="chats">Voltar</button></div></div>`;
    const participants = Array.isArray(g.participants) ? g.participants : [];
    return `
      <div class="kl-chat-shell">
        <header class="kl-chat-header">
          <button type="button" class="kl-icon-btn" data-kl-nav="chats" aria-label="Voltar">←</button>
          <div class="kl-chat-head-char"><div><strong>${esc(g.title)}</strong><span>${participants.map((p) => p.name).join(', ')}</span></div></div>
        </header>
        <div class="kl-chat-stage">
          <div class="kl-chat-messages">
            ${(g.messages || []).map((m) => `
              <div class="kl-msg ${m.role === 'user' ? 'is-user' : 'is-bot'}">
                <div class="kl-msg-bubble">
                  <div class="kl-msg-speaker">${esc(m.speakerName || '')}</div>
                  <div class="kl-msg-text">${formatRoleplayHtml(m.text)}</div>
                </div>
              </div>`).join('')}
            ${!(g.messages || []).length ? `<div class="kl-empty"><p>Envie a primeira mensagem para iniciar a cena em grupo.</p></div>` : ''}
          </div>
        </div>
        <div class="kl-group-speakers" aria-label="Escolher quem fala a seguir">
          <button type="button" class="kl-group-spk-chip ${!state.groupNextCharId ? 'is-active' : ''}" data-kl-group-pick="">Auto</button>
          ${participants.map((p) => `
            <button type="button" class="kl-group-spk-chip ${state.groupNextCharId === p.id ? 'is-active' : ''}" data-kl-group-pick="${esc(p.id)}">${esc(String(p.name || '').split('(')[0].trim())}</button>`).join('')}
          <button type="button" class="kl-group-spk-chip" data-kl-group-next>Próxima fala →</button>
        </div>
        <form class="kl-chat-composer" data-kl-group-form>
          <textarea id="kl-group-input" class="kl-chat-input" rows="1" placeholder="Fale com o grupo...">${esc(state.groupDraft)}</textarea>
          <button type="submit" class="kl-btn kl-btn-primary kl-btn-sm" ${state.groupSending ? 'disabled' : ''}>${state.groupSending ? '...' : 'Enviar'}</button>
        </form>
      </div>`;
  }

  function renderCreateHub() {
    const cards = [
      { id: 'quick', title: 'Início rápido', desc: 'Abra o editor com um modelo pronto para personalizar em minutos.', action: 'editor' },
      { id: 'char', title: 'Criar personagem', desc: 'Editor completo com múltiplas saudações, Lorebooks e pré-visualização.', action: 'editor' },
      { id: 'story', title: 'Criar história', desc: 'Estruture mundos, capítulos, objetivos e elenco de personagens.', action: 'story-new' },
      { id: 'import', title: 'Enviar PNG ou JSON', desc: 'Importe cartões compatíveis com pré-visualização e revisão de campos.', action: 'import' },
      { id: 'lore', title: 'Criar Lorebook', desc: 'Organize regras de mundo com ativação automática por palavras-chave.', action: 'lore-new' },
    ];
    return `
      <div class="kl-page">
        <div class="kl-section-head">
          <h1>${esc(tr('create'))}</h1>
          <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-nav="guide">${esc(tr('guide'))}</button>
        </div>
        <div class="kl-hub-grid">
          ${cards.map((c) => `
            <button type="button" class="kl-hub-card" data-kl-hub="${c.action}">
              <h3>${esc(c.title)}</h3>
              <p>${esc(c.desc)}</p>
              <span class="kl-hub-cta">Abrir →</span>
            </button>`).join('')}
        </div>
      </div>`;
  }

  function renderEditor() {
    const f = state.editorForm;
    return `
      <div class="kl-page">
        <div class="kl-subhead">
          <button type="button" class="kl-icon-btn" data-kl-back aria-label="Voltar">←</button>
          <strong class="kl-grow">${f.id ? 'Editar personagem' : 'Novo personagem'}</strong>
          <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-nav="guide">Guia</button>
        </div>
        <div class="kl-tabs-bar">
          <button type="button" class="kl-tab ${state.editorTab === 'basic' ? 'is-active' : ''}" data-kl-editor-tab="basic">Dados Básicos</button>
          <button type="button" class="kl-tab ${state.editorTab === 'preview' ? 'is-active' : ''}" data-kl-editor-tab="preview">Pré-visualização</button>
        </div>

        ${state.editorTab === 'preview' ? `
          <div class="kl-preview-wrap">
            <div class="kl-char-card kl-preview-card">
              <div class="kl-char-media">
                <img src="${esc(f.avatarUrl || '/public/assets/klyra/kael.jpg')}" alt="Prévia" />
                <div class="kl-char-gradient"></div>
                <div class="kl-char-overlay-info">
                  <h3>${esc(f.name || 'Nome do personagem')}</h3>
                  <p>${esc(f.shortDescription || 'Sua descrição curta aparecerá aqui.')}</p>
                </div>
              </div>
            </div>
            <div class="kl-info-card">
              <h3>Primeira saudação</h3>
              <div>${formatRoleplayHtml(f.greetings?.[0] || '*Aguardando saudação...*', f.name || 'Personagem', 'Você')}</div>
            </div>
          </div>` : `
          <form class="kl-editor-form" data-kl-editor-form>
            <div class="kl-field">
              <label>Avatar / Foto (até 77 MB, streaming com deduplicação)</label>
              <div class="kl-avatar-picker">
                <img src="${esc(f.avatarUrl || '/public/assets/klyra/kael.jpg')}" alt="Avatar" class="kl-editor-avatar-prev" />
                <div class="kl-grow">
                  <input type="file" id="kl-ed-avatar-file" accept="image/*" class="kl-input" />
                  <input type="url" id="kl-ed-avatar-url" class="kl-input" placeholder="Ou URL https://..." value="${esc(f.avatarUrl)}" />
                  ${state.uploadProgress !== null ? `<div class="kl-upload-progress"><div class="kl-upload-fill" style="width:${state.uploadProgress}%"></div><span>${state.uploadProgress}%</span></div>` : ''}
                </div>
              </div>
              <div class="kl-preset-strip">
                ${STARTER_AVATAR_PRESETS.slice(0, 8).map((p) => `<button type="button" class="kl-preset-thumb" data-kl-ed-preset="${esc(p.url)}" title="${esc(p.label)}"><img src="${esc(p.url)}" alt="${esc(p.label)}" /></button>`).join('')}
              </div>
            </div>

            <div class="kl-form-grid-2">
              <div class="kl-field"><label>Nome (3–40)*</label><input id="kl-ed-name" class="kl-input" maxlength="40" value="${esc(f.name)}" required /></div>
              <div class="kl-field"><label>Idade</label><input id="kl-ed-age" class="kl-input" type="number" min="0" max="999" value="${esc(f.age)}" /></div>
            </div>
            <div class="kl-form-grid-2">
              <div class="kl-field"><label>Gênero</label>
                <select id="kl-ed-gender" class="kl-input">
                  <option value="">Não definido</option>
                  <option value="Feminino" ${f.gender === 'Feminino' ? 'selected' : ''}>Feminino</option>
                  <option value="Masculino" ${f.gender === 'Masculino' ? 'selected' : ''}>Masculino</option>
                  <option value="Não Binário" ${f.gender === 'Não Binário' ? 'selected' : ''}>Não Binário</option>
                </select>
              </div>
              <div class="kl-field"><label>Categoria</label>
                <select id="kl-ed-category" class="kl-input">
                  ${state.categories.filter((c) => c !== 'Popular' && c !== 'Trending' && c !== 'Favoritos' && c !== 'Novos').map((c) => `<option value="${esc(c)}" ${f.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="kl-field"><label>Descrição curta (até 280)*</label><input id="kl-ed-short" class="kl-input" maxlength="280" value="${esc(f.shortDescription)}" required /></div>

            <div class="kl-field">
              <div class="kl-label-row"><label>Biografia pública</label><button type="button" class="kl-link-btn" data-kl-optimize="bio">Otimizar com IA</button></div>
              <textarea id="kl-ed-bio" class="kl-input" rows="4" maxlength="12000">${esc(f.bio)}</textarea>
            </div>

            <div class="kl-field">
              <div class="kl-label-row"><label>Personalidade interna (até 10.000)*</label><button type="button" class="kl-link-btn" data-kl-optimize="persona">Otimizar com IA</button></div>
              <textarea id="kl-ed-persona" class="kl-input" rows="5" maxlength="10000" required>${esc(f.persona)}</textarea>
            </div>

            <div class="kl-field"><label>Cenário inicial (até 10.000)</label><textarea id="kl-ed-scenario" class="kl-input" rows="3" maxlength="10000">${esc(f.scenario)}</textarea></div>
            <div class="kl-field"><label>Exemplos de diálogo (até 10.000)</label><textarea id="kl-ed-examples" class="kl-input" rows="3" maxlength="10000">${esc(f.exampleDialogues)}</textarea></div>

            <div class="kl-field">
              <div class="kl-label-row">
                <label>Saudações (${(f.greetings || ['']).length}/20)</label>
                <div class="kl-row-gap">
                  <button type="button" class="kl-link-btn" data-kl-insert-var="{{user}}">+ {{user}}</button>
                  <button type="button" class="kl-link-btn" data-kl-insert-var="{{char}}">+ {{char}}</button>
                  ${(f.greetings || []).length < 20 ? `<button type="button" class="kl-link-btn" data-kl-add-greeting>+ Saudação</button>` : ''}
                </div>
              </div>
              ${(f.greetings || ['']).map((g, idx) => `
                <div class="kl-greeting-item">
                  <div class="kl-greeting-bar">
                    <span>Saudação #${idx + 1}</span>
                    <div class="kl-row-gap">
                      ${idx > 0 ? `<button type="button" class="kl-link-btn" data-kl-move-greeting="${idx}:-1">↑</button>` : ''}
                      ${idx < f.greetings.length - 1 ? `<button type="button" class="kl-link-btn" data-kl-move-greeting="${idx}:1">↓</button>` : ''}
                      ${f.greetings.length > 1 ? `<button type="button" class="kl-link-btn is-danger" data-kl-rm-greeting="${idx}">Remover</button>` : ''}
                    </div>
                  </div>
                  <textarea class="kl-input" data-kl-greeting-idx="${idx}" rows="3" maxlength="30000">${esc(g)}</textarea>
                </div>`).join('')}
            </div>

            <div class="kl-field">
              <label>Lorebooks vinculados (${(f.lorebookIds || []).length}/3)</label>
              <div class="kl-tag-cloud">
                ${state.lorebooks.map((lb) => `<button type="button" class="kl-chip ${(f.lorebookIds || []).includes(lb.id) ? 'is-active' : ''}" data-kl-ed-lore="${esc(lb.id)}">${esc(lb.title)}</button>`).join('') || `<span class="kl-muted">Nenhum lorebook criado ainda.</span>`}
              </div>
            </div>

            <div class="kl-field">
              <label>Tags</label>
              <div class="kl-tag-cloud">
                ${KData().POPULAR_TAGS.map((tag) => `<button type="button" class="kl-chip ${(f.tags || []).includes(tag) ? 'is-active' : ''}" data-kl-ed-tag="${esc(tag)}">${esc(tag)}</button>`).join('')}
              </div>
            </div>

            <div class="kl-form-grid-2">
              <div class="kl-field"><label>Modelo recomendado</label>
                <select id="kl-ed-model" class="kl-input">
                  <option value="">Padrão automático</option>
                  ${state.availableModels.map((m) => `<option value="${esc(m.id)}" ${f.recommendedModel === m.id ? 'selected' : ''}>${esc(m.providerLabel + ': ' + m.model)}</option>`).join('')}
                </select>
              </div>
              <div class="kl-field"><label>Visibilidade</label>
                <select id="kl-ed-vis" class="kl-input">
                  <option value="public" ${f.visibility !== 'private' ? 'selected' : ''}>Público</option>
                  <option value="private" ${f.visibility === 'private' ? 'selected' : ''}>Privado</option>
                </select>
              </div>
            </div>

            <label class="kl-check"><input type="checkbox" id="kl-ed-3rd" ${f.thirdPersonEnabled ? 'checked' : ''} /><span>Ativar narração em 3ª pessoa</span></label>
            <label class="kl-check"><input type="checkbox" id="kl-ed-orig" ${f.originalityConfirmed ? 'checked' : ''} /><span>Confirmo que este personagem respeita as diretrizes da comunidade e direitos autorais.</span></label>

            <div class="kl-editor-actions">
              <button type="button" class="kl-btn kl-btn-ghost" data-kl-save-draft>Salvar rascunho</button>
              <button type="submit" class="kl-btn kl-btn-primary kl-grow" ${state.editorSaving ? 'disabled' : ''}>${state.editorSaving ? 'Salvando...' : 'Publicar personagem'}</button>
            </div>
          </form>`}

        ${state.editorOptimizePreview ? `
          <div class="kl-modal-backdrop" data-kl-opt-close>
            <div class="kl-modal" data-stop>
              <div class="kl-modal-head"><h3>Prévia otimizada pela IA</h3><button type="button" class="kl-icon-btn" data-kl-opt-close>✕</button></div>
              <textarea class="kl-input" rows="8" readonly>${esc(state.editorOptimizePreview.text)}</textarea>
              <div class="kl-modal-foot">
                <button type="button" class="kl-btn kl-btn-ghost" data-kl-opt-close>Descartar</button>
                <button type="button" class="kl-btn kl-btn-primary" data-kl-opt-apply>Aplicar texto</button>
              </div>
            </div>
          </div>` : ''}
      </div>`;
  }

  function renderGuide() {
    const chaps = KData().CREATION_GUIDE_CHAPTERS || [];
    const ch = chaps[state.guideChapterIdx] || chaps[0];
    if (!ch) return `<div class="kl-page"><p class="kl-muted">Guia indisponível.</p></div>`;
    return `
      <div class="kl-page">
        <div class="kl-subhead">
          <button type="button" class="kl-icon-btn" data-kl-back>←</button>
          <strong class="kl-grow">Guia de criação (8 capítulos)</strong>
        </div>
        <select class="kl-input" id="kl-guide-select">
          ${chaps.map((item, i) => `<option value="${i}" ${i === state.guideChapterIdx ? 'selected' : ''}>Capítulo ${item.num} — ${esc(item.title)}</option>`).join('')}
        </select>
        <article class="kl-info-card kl-guide-card">
          <div class="kl-eyebrow">Capítulo ${ch.num} de ${chaps.length}</div>
          <h2>${esc(ch.title)}</h2>
          <p class="kl-lead">${esc(ch.summary)}</p>
          ${ch.body.map((p) => `<p>${esc(p)}</p>`).join('')}
          <div class="kl-guide-example">
            <strong>${esc(ch.exampleLabel)}</strong>
            <p>${esc(ch.example)}</p>
          </div>
          <label class="kl-check"><input type="checkbox" data-kl-guide-check="${ch.num}" ${state.guideChecklist[ch.num] ? 'checked' : ''} /><span>Marcar capítulo como concluído</span></label>
        </article>
        <div class="kl-row-between">
          <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-guide-step="-1" ${state.guideChapterIdx === 0 ? 'disabled' : ''}>← Anterior</button>
          <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-guide-step="1" ${state.guideChapterIdx === chaps.length - 1 ? 'disabled' : ''}>Próximo →</button>
        </div>
        <div class="kl-block">
          <div class="kl-label-row"><h3>Modelo copiável de ficha</h3><button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-copy-template>Copiar modelo</button></div>
          <pre class="kl-code-box">${esc(KData().COPYABLE_TEMPLATE)}</pre>
        </div>
      </div>`;
  }

  function renderStoryEditor() {
    const sf = state.storyForm || { title: '', world: '', description: '', scenario: '', objectives: '', visibility: 'public', chapters: [{ title: 'Capítulo 1', content: '' }] };
    return `
      <div class="kl-page">
        <div class="kl-subhead"><button type="button" class="kl-icon-btn" data-kl-back>←</button><strong class="kl-grow">${sf.id ? 'Editar história' : 'Nova história'}</strong></div>
        <form class="kl-editor-form" data-kl-story-form>
          <div class="kl-field"><label>Título*</label><input id="kl-st-title" class="kl-input" value="${esc(sf.title)}" required /></div>
          <div class="kl-field"><label>Mundo / Universo</label><input id="kl-st-world" class="kl-input" value="${esc(sf.world)}" /></div>
          <div class="kl-field"><label>Descrição</label><textarea id="kl-st-desc" class="kl-input" rows="3">${esc(sf.description)}</textarea></div>
          <div class="kl-field"><label>Cenário inicial</label><textarea id="kl-st-scen" class="kl-input" rows="3">${esc(sf.scenario)}</textarea></div>
          <div class="kl-field"><label>Objetivos</label><textarea id="kl-st-obj" class="kl-input" rows="2">${esc(sf.objectives)}</textarea></div>
          <div class="kl-field">
            <div class="kl-label-row"><label>Capítulos (${(sf.chapters || []).length})</label><button type="button" class="kl-link-btn" data-kl-add-chapter>+ Capítulo</button></div>
            ${(sf.chapters || []).map((ch, idx) => `
              <div class="kl-greeting-item">
                <input class="kl-input" data-kl-ch-title="${idx}" placeholder="Título do capítulo" value="${esc(ch.title)}" />
                <textarea class="kl-input" data-kl-ch-content="${idx}" rows="3" placeholder="Conteúdo / cena do capítulo">${esc(ch.content)}</textarea>
              </div>`).join('')}
          </div>
          <button type="submit" class="kl-btn kl-btn-primary kl-btn-block">Salvar história</button>
        </form>
      </div>`;
  }

  function renderLoreEditor() {
    const lf = state.loreForm || { title: '', world: '', description: '', visibility: 'public', entries: [{ title: '', keywords: [], content: '', priority: 100 }] };
    const testHits = state.loreTestText
      ? (lf.entries || []).filter((e) => {
          const hay = state.loreTestText.toLowerCase();
          return (e.keywords || []).some((k) => k && hay.includes(String(k).toLowerCase()));
        })
      : [];
    return `
      <div class="kl-page">
        <div class="kl-subhead"><button type="button" class="kl-icon-btn" data-kl-back>←</button><strong class="kl-grow">${lf.id ? 'Editar Lorebook' : 'Novo Lorebook'}</strong></div>
        <form class="kl-editor-form" data-kl-lore-form>
          <div class="kl-field"><label>Título*</label><input id="kl-lb-title" class="kl-input" value="${esc(lf.title)}" required /></div>
          <div class="kl-field"><label>Mundo</label><input id="kl-lb-world" class="kl-input" value="${esc(lf.world)}" /></div>
          <div class="kl-field"><label>Descrição</label><textarea id="kl-lb-desc" class="kl-input" rows="2">${esc(lf.description)}</textarea></div>
          <div class="kl-field">
            <div class="kl-label-row"><label>Entradas (${(lf.entries || []).length})</label><button type="button" class="kl-link-btn" data-kl-add-lore-entry>+ Entrada</button></div>
            ${(lf.entries || []).map((e, idx) => `
              <div class="kl-greeting-item">
                <input class="kl-input" data-kl-le-title="${idx}" placeholder="Título da entrada" value="${esc(e.title)}" />
                <input class="kl-input" data-kl-le-kw="${idx}" placeholder="Palavras-chave (separadas por vírgula)" value="${esc((e.keywords || []).join(', '))}" />
                <textarea class="kl-input" data-kl-le-content="${idx}" rows="3" placeholder="Texto injetado no contexto da IA quando ativado">${esc(e.content)}</textarea>
              </div>`).join('')}
          </div>
          <div class="kl-info-card">
            <h4>Testar ativação por palavras-chave</h4>
            <input id="kl-lore-test" class="kl-input" placeholder="Digite uma frase de teste..." value="${esc(state.loreTestText)}" />
            <div class="kl-muted">${state.loreTestText ? `${testHits.length} entrada(s) ativada(s): ${testHits.map((h) => h.title).join(', ') || 'nenhuma'}` : 'Ex.: Perguntar sobre Greyhaven.'}</div>
          </div>
          <button type="submit" class="kl-btn kl-btn-primary kl-btn-block">Salvar Lorebook</button>
        </form>
      </div>`;
  }

  function renderProfile() {
    const v = state.viewer;
    const us = state.userSettings || {};
    const displayName = us.displayName || v?.displayName || 'Visitante KlyraTalk';
    const userAvatar = us.avatarUrl || '';
    const genderSym = us.publicGender !== false
      ? (us.gender === 'Masculino' ? '♂' : (us.gender === 'Feminino' ? '♀' : (us.gender === 'Não binário' ? '⚧' : '')))
      : '';
    const myChars = state.characters.filter((c) => v?.id && c.creatorId === v.id);
    const favChars = state.characters.filter((c) => state.favoriteIds.includes(c.id));
    const shownChars = state.userProfileTab === 'collection' ? favChars : myChars;
    const u = state.usageSummary || { requestsToday: 0, requestsMonth: 0, monthlySoftLimit: 2000, checkIn: {} };
    const coins = Number(u.checkIn?.coins || 0);
    const streak = Number(u.checkIn?.streak || 0);
    const activeTab = ['characters', 'gallery', 'collection'].includes(state.userProfileTab) ? state.userProfileTab : 'characters';

    return `
      <div class="kl-page kl-pb-profile">
        <div class="kl-pb-cosmic-head">
          <div class="kl-pb-profile-actions">
            <button type="button" class="kl-pb-top-icon" data-kl-open-modal="tasks" aria-label="Check-in diário">${klIcon('calendar', 20)}</button>
            <button type="button" class="kl-pb-top-icon" data-kl-nav="notifications" aria-label="Notificações">
              ${klIcon('mail', 20)}
              ${state.unreadNotifications > 0 ? `<span class="kl-pb-dot-badge">${state.unreadNotifications > 9 ? '9+' : state.unreadNotifications}</span>` : ''}
            </button>
            <button type="button" class="kl-pb-top-icon" data-kl-nav="settings" aria-label="Configurações">${klIcon('settings', 20)}</button>
          </div>
          <button type="button" class="kl-pb-user-row" data-kl-nav="personal_info">
            ${userAvatar
              ? `<img class="kl-pb-user-ava" src="${esc(userAvatar)}" alt="${esc(displayName)}" />`
              : `<div class="kl-pb-user-ava is-initial">${esc(displayName.slice(0, 1).toUpperCase())}</div>`}
            <div class="kl-pb-user-info">
              <h2>${esc(displayName)} ${genderSym ? `<span class="kl-pb-gender-sym">${genderSym}</span>` : ''}</h2>
              <p>${myChars.length} Criados · ${state.subscriptions.length} Seguindo</p>
            </div>
            <span class="kl-pb-chev">${klIcon('chevronRight', 20)}</span>
          </button>
        </div>

        <div class="kl-account-unified">
          <div class="kl-acc-top">
            <strong>Central da Conta</strong>
            <span class="kl-muted">${streak}d sequência</span>
          </div>
          <div class="kl-acc-metrics">
            <div class="kl-acc-metric"><b>${u.requestsToday}</b><span>Hoje</span></div>
            <div class="kl-acc-metric"><b>${u.requestsMonth}/${u.monthlySoftLimit}</b><span>Mês</span></div>
            <div class="kl-acc-metric"><b>${coins}</b><span>Moedas</span></div>
          </div>
          <div class="kl-acc-actions">
            <button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-nav="plans">Planos & Cotas</button>
            <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-open-modal="tasks">Check-in diário</button>
          </div>
        </div>

        <button type="button" class="kl-pb-list-row is-card" data-kl-open-personas>
          <span class="kl-pb-row-left">${klIcon('user', 19)}<strong>Minhas Personas (${(us.personas || []).length})</strong></span>
          ${klIcon('chevronRight', 18)}
        </button>

        <button type="button" class="kl-pb-list-row is-card" data-kl-nav="create">
          <span class="kl-pb-row-left">${klIcon('creatorBadge', 19)}<strong>Centro do Criador</strong></span>
          ${klIcon('chevronRight', 18)}
        </button>

        <div class="kl-pb-profile-tabs" role="tablist">
          ${[
            ['characters', 'Personagens'],
            ['gallery', 'Galeria'],
            ['collection', 'Coleção'],
          ].map(([id, label]) => `
            <button type="button" class="kl-pb-ptab ${activeTab === id ? 'is-active' : ''}" data-kl-up-tab="${id}">
              <span>${label}</span>
              ${activeTab === id ? '<i class="kl-pb-mode-pill"></i>' : ''}
            </button>`).join('')}
        </div>

        ${activeTab === 'gallery' ? `
          <div class="kl-photo-grid">
            ${(state.gallery.length ? state.gallery : myChars.map((c) => ({ imageUrl: c.avatarUrl, title: c.name }))).slice(0, 12).map((g, idx) => `
              <button type="button" class="kl-photo-tile" data-kl-photo-idx="${idx}" data-kl-photo-url="${esc(g.imageUrl)}" data-kl-photo-title="${esc(g.title || 'Foto')}">
                <img src="${esc(g.imageUrl)}" alt="${esc(g.title || 'Galeria')}" loading="lazy" />
              </button>`).join('') || `<div class="kl-pb-empty-cta"><p>Sua galeria está vazia.</p><button type="button" class="kl-btn kl-btn-ghost" data-kl-nav="studio-image">Abrir Estúdio</button></div>`}
          </div>` :
          shownChars.length ? `<div class="kl-pb-grid">${shownChars.map(renderCharacterCard).join('')}</div>` :
          `<div class="kl-pb-empty-cta"><p>Quer ter seu próprio parceiro de IA? Crie seu primeiro personagem!</p><button type="button" class="kl-pb-outline-pill" data-kl-nav="create">Crie agora</button></div>`}
      </div>`;
  }

  function renderSettingsPage() {
    const us = state.userSettings || {};
    const langShort = String(state.lang || us.language || 'pt-BR').slice(0, 2).toUpperCase();
    const toggleRow = (key, label, checked) => `
      <div class="kl-pb-set-row">
        <span>${esc(label)}</span>
        <button type="button" class="kl-pb-switch ${checked ? 'is-on' : ''}" data-kl-setting-toggle="${key}" role="switch" aria-checked="${checked ? 'true' : 'false'}" aria-label="${esc(label)}"><i></i></button>
      </div>`;
    return `
      <div class="kl-page kl-pb-subpage">
        <header class="kl-pb-subhead">
          <button type="button" class="kl-pb-head-btn" data-kl-back aria-label="Voltar">${klIcon('chevronLeft', 22)}</button>
          <h1>Configurações</h1>
          <span class="kl-pb-head-spacer"></span>
        </header>

        <section class="kl-pb-set-group">
          <button type="button" class="kl-pb-set-row" data-kl-open-modal="lang">
            <span>Idioma</span>
            <span class="kl-pb-set-val">${esc(langShort)} ${klIcon('chevronRight', 16)}</span>
          </button>
          ${toggleRow('systemFontSize', 'Tamanho da fonte do sistema', Boolean(us.systemFontSize))}
          ${toggleRow('autoVoicePlay', 'Reprodução automática de voz', Boolean(us.autoVoicePlay))}
          <button type="button" class="kl-pb-set-row" data-kl-nav="notifications">
            <span>Notificação de push</span>
            ${klIcon('chevronRight', 16)}
          </button>
          ${toggleRow('enterToSend', 'Enviar mensagens com Enter', us.enterToSend !== false)}
        </section>

        <section class="kl-pb-set-group">
          <button type="button" class="kl-pb-set-row" data-kl-nav="personal_info">
            <span>Conta</span>
            ${klIcon('chevronRight', 16)}
          </button>
          ${toggleRow('pureMode', 'Modo Puro (SFW)', Boolean(us.pureMode))}
          <button type="button" class="kl-pb-set-row" data-kl-open-modal="more-settings">
            <span>Lista de bloqueio</span>
            ${klIcon('chevronRight', 16)}
          </button>
          ${toggleRow('parentalControl', 'Controle parental', Boolean(us.parentalControl))}
        </section>

        ${KUI() ? KUI().renderNeroSettingsSection({ us, neroStats: state.neroStats || {}, esc }) : ''}

        <section class="kl-pb-set-group">
          <button type="button" class="kl-pb-set-row" data-kl-open-modal="age-gate-edit">
            <span>Verificação de idade</span>
            <span class="kl-pb-set-val">${isAdultAllowed() ? '18+' : 'SFW'} ${klIcon('chevronRight', 16)}</span>
          </button>
          <button type="button" class="kl-pb-set-row" data-kl-open-voice-creator>
            <span>Criar Voz (Voice Design / ElevenLabs)</span>
            ${klIcon('chevronRight', 16)}
          </button>
          <button type="button" class="kl-pb-set-row" data-kl-open-persistence-audit>
            <span>Auditor de Persistência</span>
            <span class="kl-pb-set-val">Nuvem + 90d ${klIcon('chevronRight', 16)}</span>
          </button>
          <button type="button" class="kl-pb-set-row" data-kl-nav="guide">
            <span>Centro de Ajuda & Guia</span>
            ${klIcon('chevronRight', 16)}
          </button>
        </section>

        <div class="kl-pb-sub-foot">
          <button type="button" class="kl-pb-logout-btn" data-kl-exit-nexus>Voltar ao NERVIY</button>
        </div>
      </div>`;
  }

  function renderPersonalInfoPage() {
    const v = state.viewer;
    const us = state.userSettings || {};
    const uid = v?.id || getGuestId();
    const curName = String(us.displayName || v?.displayName || '').slice(0, 25);
    const curGender = us.gender || '';
    const pubGender = us.publicGender !== false;
    const curBirth = us.birthDate || '';
    const curBio = us.bio || '';
    const avatarUrl = us.avatarUrl || '';

    return `
      <div class="kl-page kl-pb-subpage">
        <header class="kl-pb-subhead">
          <button type="button" class="kl-pb-head-btn" data-kl-back aria-label="Voltar">${klIcon('chevronLeft', 22)}</button>
          <h1>Informações Pessoais</h1>
          <span class="kl-pb-head-spacer"></span>
        </header>

        <form class="kl-pb-pinfo-form" data-kl-pinfo-form>
          <div class="kl-pb-pinfo-ava-wrap">
            <label class="kl-pb-pinfo-ava-label" title="Trocar foto de perfil">
              ${avatarUrl
                ? `<img class="kl-pb-pinfo-ava" src="${esc(avatarUrl)}" alt="${esc(curName || 'Avatar')}" />`
                : `<div class="kl-pb-pinfo-ava is-initial">${esc((curName || 'U').slice(0, 1).toUpperCase())}</div>`}
              <span class="kl-pb-pinfo-edit">${klIcon('pencil', 14)}</span>
              <input id="kl-pinfo-ava-file" type="file" accept="image/*" hidden />
            </label>
            <div class="kl-pb-pinfo-id">ID: ${esc(uid.slice(0, 12))}</div>
          </div>

          <div class="kl-pb-field">
            <label for="kl-pinfo-name">Nome de usuário</label>
            <div class="kl-pb-input-count-wrap">
              <input id="kl-pinfo-name" class="kl-pb-input" maxlength="25" value="${esc(curName)}" placeholder="Seu nome" />
              <span id="kl-pinfo-count">${curName.length}/25</span>
            </div>
            <p class="kl-pb-helper">${klIcon('info', 13)} Insira de 3 a 25 caracteres. Letras, números, emoji e espaços.</p>
          </div>

          <div class="kl-pb-field">
            <div class="kl-pb-field-head">
              <label>Gênero</label>
              <label class="kl-pb-inline-check">
                <input id="kl-pinfo-pub-gender" type="checkbox" ${pubGender ? 'checked' : ''} />
                <span>Mostrar publicamente</span>
              </label>
            </div>
            <div class="kl-pb-gender-grid">
              ${['Masculino', 'Feminino', 'Não binário'].map((g) => `
                <button type="button" class="kl-pb-gender-btn ${curGender === g ? 'is-active' : ''}" data-kl-pick-gender="${esc(g)}">${esc(g)}</button>`).join('')}
            </div>
            <input id="kl-pinfo-gender-val" type="hidden" value="${esc(curGender)}" />
          </div>

          <div class="kl-pb-field">
            <label for="kl-pinfo-birth">Aniversário <span class="kl-muted">(Salvo com segurança)</span></label>
            <input id="kl-pinfo-birth" type="date" class="kl-pb-input" value="${esc(curBirth)}" />
            <p class="kl-pb-helper">${klIcon('info', 13)} Informações armazenadas com segurança. Não compartilhadas publicamente.</p>
          </div>

          <div class="kl-pb-field">
            <label for="kl-pinfo-bio">Perfil <span class="kl-muted">(Opcional)</span></label>
            <textarea id="kl-pinfo-bio" class="kl-pb-input" rows="4" maxlength="500" placeholder="Complete sua biografia para que os outros possam conhecê-lo melhor!">${esc(curBio)}</textarea>
          </div>

          <div class="kl-pb-sub-foot">
            <button type="submit" class="kl-pb-save-btn">Salvar</button>
          </div>
        </form>
      </div>`;
  }

  function renderBottomNav() {
    const unread = Math.max(0, Number(state.unreadNotifications || 0));
    const active = state.route;
    return `
      <nav class="kl-pb-bottom-nav" aria-label="Navegação principal">
        <button type="button" class="kl-pb-bnav-btn ${active === 'discover' ? 'is-active' : ''}" data-kl-nav="discover" aria-label="Início">
          ${klIcon('home', 22)}
        </button>
        <button type="button" class="kl-pb-bnav-btn ${active === 'chats' ? 'is-active' : ''}" data-kl-nav="chats" aria-label="Conversas">
          <span class="kl-pb-bnav-ico">
            ${klIcon('chats', 22)}
            ${unread > 0 ? `<em class="kl-pb-bnav-badge">${unread > 99 ? '99+' : unread}</em>` : ''}
          </span>
        </button>
        <button type="button" class="kl-pb-bnav-plus" data-kl-nav="create" aria-label="Criar personagem">
          ${klIcon('plus', 24)}
        </button>
        <button type="button" class="kl-pb-bnav-btn ${['search', 'ranking', 'videos18'].includes(active) ? 'is-active' : ''}" data-kl-nav="search" aria-label="Explorar e busca">
          ${klIcon('compass', 22)}
        </button>
        <button type="button" class="kl-pb-bnav-btn ${['profile', 'settings', 'personal_info'].includes(active) ? 'is-active' : ''}" data-kl-nav="profile" aria-label="Perfil">
          ${klIcon('user', 22)}
        </button>
      </nav>`;
  }

  function renderUsagePages(isPlans) {
    const u = state.usageSummary || { requestsToday: 0, requestsMonth: 0, dailySoftLimit: 120, monthlySoftLimit: 2000, tokensApproxMonth: 0, byModel: {}, recent: [], checkIn: {} };
    const pct = Math.min(100, Math.round((u.requestsMonth / Math.max(1, u.monthlySoftLimit)) * 100));
    return `
      <div class="kl-page">
        <div class="kl-section-head"><h1>${isPlans ? esc(tr('plans')) : esc(tr('credits'))}</h1></div>
        <div class="kl-info-card">
          <h3>${isPlans ? 'Acesso Beta Atual (Somente leitura)' : 'Consumo de requisições'}</h3>
          <p class="kl-muted">Painel transparente sem cobrança ou checkout integrado.</p>
          <div class="kl-usage-bar"><div class="kl-usage-fill" style="width:${pct}%"></div></div>
          <div class="kl-stats-line">
            <span>Hoje: ${u.requestsToday} / ${u.dailySoftLimit}</span>
            <span>30 dias: ${u.requestsMonth} / ${u.monthlySoftLimit}</span>
            <span>~${formatCount(u.tokensApproxMonth)} tokens</span>
          </div>
          ${u.checkIn?.bonusPoints ? `<div class="kl-muted">Bônus de check-in acumulados: ${u.checkIn.bonusPoints} pts · Sequência: ${u.checkIn.streak} dia(s)</div>` : ''}
        </div>
        ${Object.keys(u.byModel || {}).length ? `
          <div class="kl-block">
            <h3>Uso por modelo</h3>
            ${Object.entries(u.byModel).map(([m, n]) => `<div class="kl-info-line"><span>${esc(m)}</span><strong>${n}</strong></div>`).join('')}
          </div>` : ''}
        ${u.recent?.length ? `
          <div class="kl-block">
            <h3>Histórico recente</h3>
            ${u.recent.map((r) => `<div class="kl-info-line"><span>${esc(r.operation)} · ${esc(r.model)}</span><span class="kl-muted">${formatDate(r.createdAt)}</span></div>`).join('')}
          </div>` : `<div class="kl-empty"><p>Nenhum consumo registrado ainda.</p></div>`}
      </div>`;
  }

  function renderStudio(kind) {
    const isImg = kind === 'image';
    const available = isImg ? state.imageProviderAvailable : state.videoProviderAvailable;
    return `
      <div class="kl-page">
        <div class="kl-section-head"><h1>${isImg ? esc(tr('createImage')) : esc(tr('createVideo'))}</h1></div>
        <div class="kl-alert">${available ? 'Provedor pronto.' : `Nenhum provedor externo de geração de ${isImg ? 'imagem' : 'vídeo'} está configurado no servidor neste momento. Não simulamos gerações falsas — quando um provedor for ativado no backend, este estúdio funcionará diretamente.`}</div>
        <div class="kl-tabs-bar">
          <button type="button" class="kl-tab ${state.studioTab === 'positive' ? 'is-active' : ''}" data-kl-studio-tab="positive">Prompt positivo</button>
          <button type="button" class="kl-tab ${state.studioTab === 'negative' ? 'is-active' : ''}" data-kl-studio-tab="negative">Prompt negativo</button>
        </div>
        <textarea id="kl-studio-prompt" class="kl-input" rows="5" placeholder="${state.studioTab === 'positive' ? 'Descreva a cena desejada...' : 'O que evitar na cena...'}">${esc(state.studioTab === 'positive' ? state.studioPromptPos : state.studioPromptNeg)}</textarea>
        <div class="kl-row-gap">
          <button type="button" class="kl-btn kl-btn-primary" data-kl-studio-run="${kind}">Solicitar geração</button>
          <button type="button" class="kl-btn kl-btn-ghost" data-kl-nav="discover">Usar Galeria real</button>
        </div>
        ${state.studioStatusMsg ? `<div class="kl-alert is-error">${esc(state.studioStatusMsg)}</div>` : ''}
      </div>`;
  }

  function renderNotifications() {
    return `
      <div class="kl-page">
        <div class="kl-section-head">
          <h1>${esc(tr('notifications'))}</h1>
          <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-read-all>Marcar tudo como lido</button>
        </div>
        ${state.notifications.length ? `
          <div class="kl-card-stack">
            ${state.notifications.map((n) => `
              <button type="button" class="kl-notif-row ${n.read ? '' : 'is-unread'}" data-kl-read-notif="${esc(n.id)}" data-kl-notif-route="${esc(n.route || 'discover')}">
                <div><strong>${esc(n.title)}</strong><p class="kl-muted">${esc(n.body)}</p></div>
                <span class="kl-muted">${formatDate(n.createdAt)}</span>
              </button>`).join('')}
          </div>` : `<div class="kl-empty">${KData().emptyStateSvg('comments')}<p>Nenhuma notificação por enquanto.</p></div>`}
      </div>`;
  }

  function renderRulesAdmin() {
    if (!state.isCreatorAdmin) return `<div class="kl-page"><div class="kl-alert is-error">Acesso restrito ao Criador.</div></div>`;
    return `
      <div class="kl-page">
        <div class="kl-section-head"><h1>Regras globais (Admin)</h1></div>
        <form class="kl-editor-form" data-kl-rule-form>
          <input id="kl-rule-title" class="kl-input" placeholder="Título da regra" value="${esc(state.ruleForm.title)}" required />
          <textarea id="kl-rule-dir" class="kl-input" rows="3" placeholder="Diretiva global" required>${esc(state.ruleForm.directive)}</textarea>
          <button type="submit" class="kl-btn kl-btn-primary">Salvar regra</button>
        </form>
        <div class="kl-card-stack">
          ${state.globalRules.map((r) => `
            <div class="kl-info-card">
              <div class="kl-row-between"><strong>${esc(r.title)}</strong><span class="kl-muted">P${r.priority} · ${r.enabled ? 'Ativa' : 'Pausada'}</span></div>
              <p>${esc(r.directive)}</p>
              <div class="kl-card-actions">
                <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-toggle-rule="${esc(r.id)}">${r.enabled ? 'Pausar' : 'Ativar'}</button>
                <button type="button" class="kl-btn kl-btn-danger kl-btn-sm" data-kl-del-rule="${esc(r.id)}">Excluir</button>
              </div>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function renderModals() {
    if (!state.modal) return '';
    const { type, data } = state.modal;

    if (type === 'lang') {
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>Idioma da interface</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <div class="kl-card-stack">
          ${[['pt-BR', 'Português (Brasil)'], ['en-US', 'English'], ['es-ES', 'Español']].map(([code, label]) => `
            <button type="button" class="kl-btn ${state.lang === code ? 'kl-btn-primary' : 'kl-btn-ghost'}" data-kl-set-lang="${code}">${label}</button>`).join('')}
        </div>
      </div></div>`;
    }

    if (type === 'tasks') {
      const ci = state.usageSummary?.checkIn || { streak: 0, lastCheckInDate: '', bonusPoints: 0, inviteCode: `KLYRA-${getGuestId().slice(-6).toUpperCase()}` };
      const today = new Date().toISOString().slice(0, 10);
      const doneToday = ci.lastCheckInDate === today;
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>${esc(tr('tasksTitle'))}</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <div class="kl-checkin-grid">
          ${[1, 2, 3, 4, 5, 6, 7].map((d) => `<div class="kl-checkin-day ${ci.streak >= d ? 'is-done' : ''}">D${d}</div>`).join('')}
        </div>
        <p class="kl-muted">Sequência atual: ${ci.streak || 0} dia(s) · Pontos bônus: ${ci.bonusPoints || 0}</p>
        <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-do-checkin ${doneToday ? 'disabled' : ''}>${doneToday ? tr('checkedIn') : tr('checkInBtn')}</button>
        <div class="kl-invite-box">
          <span>${esc(tr('inviteTitle'))}: <strong>${esc(ci.inviteCode || 'KLYRA')}</strong></span>
          <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-copy-text="${esc(ci.inviteCode || 'KLYRA')}">${esc(tr('copy'))}</button>
        </div>
      </div></div>`;
    }

    if (type === 'import') {
      const pv = state.importPreview;
      const batch = state.importBatchItems || [];
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>Importar cartões (PNG / JSON · lote)</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <p class="kl-muted">Selecione 1 ou vários arquivos PNG/JSON (ou um pacote JSON array de até 200 personagens). Duplicatas são ignoradas automaticamente.</p>
        <input type="file" id="kl-import-file" accept=".json,.png,application/json,image/png" multiple class="kl-input" />
        ${state.importError ? `<div class="kl-alert is-error">${esc(state.importError)}</div>` : ''}
        ${batch.length > 1 ? `
          <div class="kl-info-card">
            <strong>${batch.length} cartões prontos para importação em lote</strong>
            <div class="kl-batch-list">
              ${batch.slice(0, 8).map((item) => `<div class="kl-info-line"><span>${esc(item.name || '(Sem nome)')}</span><span class="kl-muted">${item.nsfw ? '18+' : '16-'}</span></div>`).join('')}
              ${batch.length > 8 ? `<div class="kl-muted">+${batch.length - 8} outros no pacote</div>` : ''}
            </div>
            <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-confirm-batch-import>Importar lote (${batch.length})</button>
          </div>` : ''}
        ${pv && batch.length <= 1 ? `
          <div class="kl-info-card">
            <strong>${esc(pv.name || '(Sem nome)')}</strong>
            <p class="kl-muted">${esc(pv.shortDescription || '')}</p>
            ${pv.missingFields?.length ? `<div class="kl-alert is-error">Campos ausentes: ${esc(pv.missingFields.join(', '))}</div>` : `<div class="kl-muted">Cartão pronto para importar.</div>`}
            <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-confirm-import>Confirmar e salvar</button>
          </div>` : ''}
      </div></div>`;
    }

    if (type === 'publish-video18') {
      const pf = state.videos18PublishForm || {};
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>Publicar vídeo 18+</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <p class="kl-muted">Máx. 17 minutos (1020 s) e 10 GB por streaming. Deduplicação SHA-256 ativa. Conteúdo ilegal ou envolvendo menores é bloqueado instantaneamente.</p>
        <div class="kl-tabs-bar">
          <button type="button" class="kl-tab ${pf.mode !== 'url' ? 'is-active' : ''}" data-kl-v18-mode="file">Enviar arquivo</button>
          <button type="button" class="kl-tab ${pf.mode === 'url' ? 'is-active' : ''}" data-kl-v18-mode="url">Link HTTPS</button>
        </div>
        ${pf.mode === 'url' ? `
          <input type="url" id="kl-v18-url" class="kl-input" placeholder="https://.../video.mp4" value="${esc(pf.url || '')}" />` : `
          <input type="file" id="kl-v18-file" accept="video/mp4,video/webm,video/quicktime" class="kl-input" />
          ${state.videos18PublishFile ? `<div class="kl-muted">${esc(state.videos18PublishFile.name)} · ${formatBytes(state.videos18PublishFile.size)} ${pf.durationSec ? `· ${Math.round(pf.durationSec)}s` : ''}</div>` : ''}`}
        <input id="kl-v18-title" class="kl-input" maxlength="80" placeholder="Título do vídeo*" value="${esc(pf.title || '')}" />
        <textarea id="kl-v18-caption" class="kl-input" rows="2" maxlength="400" placeholder="Legenda opcional">${esc(pf.caption || '')}</textarea>
        <input id="kl-v18-tags" class="kl-input" placeholder="Tags separadas por vírgula" value="${esc(pf.tags || '')}" />
        ${state.videos18PublishProgress !== null ? `<div class="kl-upload-progress"><div class="kl-upload-fill" style="width:${state.videos18PublishProgress}%"></div><span>Enviando... ${state.videos18PublishProgress}%</span></div>` : ''}
        ${state.videos18PublishError ? `<div class="kl-alert is-error">${esc(state.videos18PublishError)}</div>` : ''}
        <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-v18-publish ${state.videos18PublishProgress !== null ? 'disabled' : ''}>Publicar no feed 18+</button>
      </div></div>`;
    }

    if (type === 'report-video18') {
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>Denunciar vídeo</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <select id="kl-v18-rep-reason" class="kl-input">
          <option>Conteúdo ilegal / Menor de idade</option>
          <option>Violência ou assédio</option>
          <option>Direitos autorais</option>
          <option>Spam ou link quebrado</option>
        </select>
        <textarea id="kl-v18-rep-details" class="kl-input" rows="3" placeholder="Detalhes para revisão humana..."></textarea>
        <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-v18-submit-report="${esc(data?.videoId || '')}">Enviar denúncia</button>
      </div></div>`;
    }

    if (type === 'report') {
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>Denunciar personagem</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <select id="kl-rep-reason" class="kl-input">
          <option>Conteúdo impróprio</option>
          <option>Plágio / Direitos autorais</option>
          <option>Spam ou bug</option>
          <option>Outro</option>
        </select>
        <textarea id="kl-rep-details" class="kl-input" rows="3" placeholder="Detalhes opcionais..."></textarea>
        <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-submit-report="${esc(data?.characterId || '')}">Enviar denúncia</button>
      </div></div>`;
    }

    if (type === 'new-group') {
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>Nova conversa em grupo</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <input id="kl-grp-title" class="kl-input" placeholder="Título do grupo" />
        <input id="kl-grp-scenario" class="kl-input" placeholder="Cenário inicial (opcional)" />
        <div class="kl-grp-pick-list">
          ${state.characters.slice(0, 12).map((c) => `<label class="kl-check"><input type="checkbox" name="kl-grp-char" value="${esc(c.id)}" /><span>${esc(c.name)}</span></label>`).join('')}
        </div>
        <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-create-group>Criar grupo</button>
      </div></div>`;
    }

    if (type === 'more-settings') {
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>Mais configurações</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <div class="kl-card-stack">
          <button type="button" class="kl-btn kl-btn-ghost" data-kl-open-modal="confirm-clear-chats">Limpar conversas recentes</button>
          <button type="button" class="kl-btn kl-btn-danger" data-kl-open-modal="confirm-delete-account">Excluir meus dados no KlyraTalk</button>
        </div>
      </div></div>`;
    }

    if (type === 'age-gate-edit') {
      const us = state.userSettings || {};
      const adult = isAdultAllowed();
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>Verificação de idade</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <p class="kl-muted">Status atual: <strong>${adult ? 'Adulto verificado (+18)' : 'Comunidade segura (SFW)'}</strong>. Sua data de nascimento fica protegida e nunca aparece publicamente.</p>
        <form class="kl-card-stack" data-kl-age-edit-form>
          <div class="kl-field">
            <label for="kl-age-edit-birth">Data de nascimento</label>
            <input id="kl-age-edit-birth" type="date" class="kl-input" value="${esc(us.birthDate || '')}" max="${new Date().toISOString().slice(0, 10)}" required />
          </div>
          <label class="kl-check">
            <input id="kl-age-edit-terms" type="checkbox" checked required />
            <span>Confirmo que os dados são verdadeiros e aceito a política de separação SFW/+18.</span>
          </label>
          <button type="submit" class="kl-btn kl-btn-primary kl-btn-block">Atualizar verificação</button>
        </form>
      </div></div>`;
    }

    if (type === 'confirm-clear-chats') {
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <h3>Limpar todas as conversas?</h3>
        <p class="kl-muted">Esta ação remove permanentemente o histórico recente desta conta.</p>
        <div class="kl-row-gap">
          <button type="button" class="kl-btn kl-btn-ghost" data-kl-close-modal>Cancelar</button>
          <button type="button" class="kl-btn kl-btn-danger" data-kl-do-clear-chats>Confirmar limpeza</button>
        </div>
      </div></div>`;
    }

    if (type === 'confirm-delete-account') {
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <h3>Excluir dados da conta?</h3>
        <p class="kl-muted">Seus favoritos, histórico e preferências do KlyraTalk serão apagados.</p>
        <div class="kl-row-gap">
          <button type="button" class="kl-btn kl-btn-ghost" data-kl-close-modal>Cancelar</button>
          <button type="button" class="kl-btn kl-btn-danger" data-kl-do-delete-account>Confirmar exclusão</button>
        </div>
      </div></div>`;
    }

    if (type === 'event-editor') {
      const ev = state.eventForm || { title: '', description: '', ctaLabel: 'Ver evento', targetRoute: 'discover', status: 'active' };
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-modal" data-stop>
        <div class="kl-modal-head"><h3>${ev.id ? 'Editar evento' : 'Novo evento'}</h3><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
        <input id="kl-ev-title" class="kl-input" placeholder="Título" value="${esc(ev.title)}" />
        <textarea id="kl-ev-desc" class="kl-input" rows="3" placeholder="Descrição">${esc(ev.description)}</textarea>
        <input id="kl-ev-cta" class="kl-input" placeholder="Texto do botão" value="${esc(ev.ctaLabel)}" />
        <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-save-event>Salvar evento</button>
      </div></div>`;
    }

    if (type === 'photo-lightbox') {
      return `<div class="kl-modal-backdrop" data-kl-close-modal><div class="kl-lightbox" data-stop>
        <img src="${esc(data?.url || '')}" alt="${esc(data?.title || 'Foto')}" />
        <div class="kl-lightbox-bar"><span>${esc(data?.title || '')}</span><button type="button" class="kl-icon-btn" data-kl-close-modal>✕</button></div>
      </div></div>`;
    }

    return '';
  }

  function renderVideos18() {
    if (!isAdultAllowed()) {
      return `<div class="kl-page"><div class="kl-alert is-error">A área de Vídeos 18+ está bloqueada porque sua conta está no modo 16- / SFW ou precisa revalidar a idade.</div></div>`;
    }
    const q = state.videos18Quota;
    const pct = q ? Math.min(100, Math.round((q.usedBytes / Math.max(1, q.maxTotalBytes)) * 100)) : 0;
    const activeCommentsVideo = state.videos18CommentsFor;
    return `
      <div class="kl-v18-page">
        <div class="kl-v18-topbar">
          <div class="kl-tabs-bar kl-v18-tabs">
            ${[['for_you', 'Para você'], ['trending', 'Em alta'], ['saved', 'Salvos'], ['mine', 'Meus'], ['trash', 'Lixeira (30d)']].map(([id, label]) => `
              <button type="button" class="kl-tab ${state.videos18Tab === id ? 'is-active' : ''}" data-kl-v18-tab="${id}">${label}</button>`).join('')}
          </div>
          <button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-v18-open-publish>${klIcon('upload', 15)} Publicar</button>
        </div>
        ${q ? `<div class="kl-v18-quota">
          <span>${esc(q.planLabel)} · ${formatBytes(q.usedBytes)} / ${formatBytes(q.maxTotalBytes)} · ${q.videoCount}/${q.maxVideos} vídeos</span>
          <div class="kl-usage-bar"><div class="kl-usage-fill" style="width:${pct}%"></div></div>
        </div>` : ''}
        ${state.videos18Loading ? `<div class="kl-empty"><p>Carregando feed 18+...</p></div>` :
          !state.videos18.length ? `
            <div class="kl-empty">
              ${klIcon('videos', 36)}
              <p>${state.videos18Tab === 'trash' ? 'Lixeira vazia.' : 'Nenhum vídeo publicado ainda. Envie o primeiro vídeo de até 17 min e 10 GB!'}</p>
              ${state.videos18Tab !== 'trash' ? `<button type="button" class="kl-btn kl-btn-primary" data-kl-v18-open-publish>Publicar vídeo 18+</button>` : ''}
            </div>` : `
            <div class="kl-v18-feed">
              ${state.videos18.map((v) => `
                <article class="kl-v18-slide" data-kl-v18-id="${esc(v.id)}">
                  <video class="kl-v18-player" src="${esc(v.url)}" loop playsinline ${state.videos18Muted ? 'muted' : ''} preload="metadata" data-kl-v18-toggle-play></video>
                  <div class="kl-v18-scrim"></div>
                  <div class="kl-v18-meta">
                    <div class="kl-v18-author">@${esc(v.authorName || 'Criador')} ${v.moderationStatus === 'pending_review' ? '<span class="kl-tag-min">Em revisão</span>' : ''}</div>
                    <h3>${esc(v.title)}</h3>
                    ${v.caption ? `<p>${esc(v.caption)}</p>` : ''}
                    ${(v.tags || []).length ? `<div class="kl-v18-tags">${v.tags.map((t) => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
                  </div>
                  <div class="kl-v18-rail">
                    <button type="button" class="kl-v18-act" data-kl-v18-mute aria-label="Som">${state.videos18Muted ? '🔇' : '🔊'}</button>
                    <button type="button" class="kl-v18-act ${v.likedByMe ? 'is-on' : ''}" data-kl-v18-like="${esc(v.id)}" aria-label="Curtir">${klIcon('heart', 22)}<span>${formatCount(v.likes || 0)}</span></button>
                    <button type="button" class="kl-v18-act" data-kl-v18-comments="${esc(v.id)}" aria-label="Comentários">${klIcon('comment', 22)}<span>${formatCount(v.commentsCount || v.commentCount || 0)}</span></button>
                    <button type="button" class="kl-v18-act ${v.savedByMe ? 'is-on' : ''}" data-kl-v18-save="${esc(v.id)}" aria-label="Salvar">${klIcon('bookmark', 22)}</button>
                    <button type="button" class="kl-v18-act" data-kl-copy-text="${esc(v.url)}" aria-label="Copiar link">${klIcon('share', 20)}</button>
                    <button type="button" class="kl-v18-act" data-kl-v18-report="${esc(v.id)}" aria-label="Denunciar">!</button>
                    ${v.canDelete && !v.deletedAt ? `<button type="button" class="kl-v18-act is-danger" data-kl-v18-delete="${esc(v.id)}" aria-label="Excluir">✕</button>` : ''}
                    ${v.canDelete && v.deletedAt ? `<button type="button" class="kl-v18-act" data-kl-v18-restore="${esc(v.id)}" aria-label="Restaurar">↺</button>` : ''}
                  </div>
                </article>`).join('')}
            </div>`}
        ${activeCommentsVideo ? `
          <div class="kl-sheet-backdrop" data-kl-v18-close-comments>
            <div class="kl-bottom-sheet kl-v18-comments-sheet" data-stop>
              <div class="kl-modal-head"><h3>Comentários (${state.videos18Comments.length})</h3><button type="button" class="kl-icon-btn" data-kl-v18-close-comments>✕</button></div>
              <div class="kl-v18-comments-list">
                ${state.videos18Comments.length ? state.videos18Comments.map((cm) => `
                  <div class="kl-comment-item">
                    <div class="kl-comment-head"><strong>${esc(cm.authorName || 'Usuário')}</strong><span class="kl-muted">${formatDate(cm.createdAt)}</span></div>
                    <p>${esc(cm.text)}</p>
                    ${cm.canDelete ? `<button type="button" class="kl-link-btn is-danger" data-kl-v18-del-comment="${esc(cm.id)}">Excluir</button>` : ''}
                  </div>`).join('') : '<p class="kl-muted">Seja o primeiro a comentar.</p>'}
              </div>
              <form class="kl-row-gap" data-kl-v18-comment-form>
                <input id="kl-v18-comment-input" class="kl-input kl-grow" maxlength="400" placeholder="Escreva um comentário..." />
                <button type="submit" class="kl-btn kl-btn-primary kl-btn-sm">Enviar</button>
              </form>
            </div>
          </div>` : ''}
      </div>`;
  }

  function renderMainContent() {
    switch (state.route) {
      case 'discover': return renderDiscover();
      case 'videos18': return renderVideos18();
      case 'search': return renderSearch();
      case 'character': return renderCharacterProfile();
      case 'ranking': return renderRanking();
      case 'chats': return renderChatsList();
      case 'chat': return renderChat();
      case 'group': return renderGroupChat();
      case 'create': return renderCreateHub();
      case 'editor': return renderEditor();
      case 'guide': return renderGuide();
      case 'story-editor': return renderStoryEditor();
      case 'lore-editor': return renderLoreEditor();
      case 'profile': return renderProfile();
      case 'settings': return renderSettingsPage();
      case 'personal_info': return renderPersonalInfoPage();
      case 'plans': return renderUsagePages(true);
      case 'credits': return renderUsagePages(false);
      case 'events': return `<div class="kl-page">${renderEventsList()}</div>`;
      case 'notifications': return renderNotifications();
      case 'studio-image': return renderStudio('image');
      case 'studio-video': return renderStudio('video');
      case 'rules': return renderRulesAdmin();
      default: return renderDiscover();
    }
  }

  // ==================== STUDIO HELPERS (PERF, VOICE, NERO) ====================
  let streamRaf = 0;
  let pendingStreamText = '';
  let callTimer = null;
  let activeSpeechAudio = null;
  let activeRecognition = null;

  function scheduleStreamPaint(fullText) {
    pendingStreamText = fullText;
    if (streamRaf) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb) => setTimeout(cb, 16);
    streamRaf = raf(() => {
      streamRaf = 0;
      const live = hostEl?.querySelector('[data-kl-streaming-msg="1"] .kl-msg-text');
      if (live && state.activeChar) {
        const userName = state.activeThread?.userPersona?.name || state.viewer?.displayName || 'Você';
        live.innerHTML = formatRoleplayHtml(pendingStreamText, state.activeChar.name, userName);
      }
      const badge = hostEl?.querySelector('[data-kl-streaming-msg="1"] .kl-stream-badge');
      if (badge && !badge.dataset.active) {
        badge.dataset.active = '1';
        badge.innerHTML = '<span class="kl-stream-dot"></span> Respondendo';
      }
      scrollChatBottom();
    });
  }

  async function loadNeroStats() {
    try {
      const res = await apiPost('nero_learning_status');
      if (res?.ok) {
        state.neroStats = {
          totalSignals: Number(res.totalSignals || 0),
          adultTierSignals: Number(res.adultTierSignals || 0),
          emotionCounts: res.emotionCounts || {},
        };
        if (state.route === 'settings') render();
      }
    } catch {}
  }

  async function loadQuickReplies(characterId) {
    if (!characterId) return;
    try {
      const res = await apiPost('generate_quick_replies', { characterId });
      if (res?.ok && Array.isArray(res.suggestions) && state.activeChar?.id === characterId) {
        state.quickReplies = res.suggestions;
        state.quickRepliesCharId = characterId;
        const bar = hostEl?.querySelector('.kl-quick-replies-bar');
        if (bar && !state.chatStreaming) {
          bar.innerHTML = `
            ${res.suggestions.map((q) => `<button type="button" class="kl-qr-chip" data-kl-qr-fill="${esc(q)}">${esc(q)}</button>`).join('')}
            <button type="button" class="kl-qr-refresh" data-kl-qr-refresh title="Gerar novas sugestões" aria-label="Gerar sugestões rápidas">✦</button>`;
          bindQuickReplyButtons();
        }
      }
    } catch {}
  }

  async function loadForks(characterId) {
    if (!characterId) return;
    try {
      const res = await apiPost('list_forks', { characterId });
      if (res?.ok && state.activeChar?.id === characterId) {
        state.threadForks = Array.isArray(res.forks) ? res.forks : [];
        if (state.chatMemoriesOpen && state.memTab === 'forks') render();
      }
    } catch {}
  }

  let speechRunToken = 0;
  let lockedBrowserVoiceUri = '';

  function stopActiveSpeech() {
    speechRunToken += 1;
    if (activeSpeechAudio) {
      try { activeSpeechAudio.pause(); activeSpeechAudio.src = ''; } catch {}
      activeSpeechAudio = null;
    }
    try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch {}
  }

  async function ensureCharacterVoiceProfile() {
    const th = state.activeThread || {};
    if (th.voiceProfileId) return th.voiceProfileId;
    if (state.activeChar?.voiceProfileId) return state.activeChar.voiceProfileId;
    if (!state.activeChar) return 'velvet_formal';
    try {
      const det = await apiPost('detect_character_voice', {
        name: state.activeChar.name || '',
        description: `${state.activeChar.tagline || ''} ${state.activeChar.description || ''}`,
        imageUrl: state.activeChar.avatarUrl || '',
      });
      if (det?.voiceProfileId) {
        state.activeThread = {
          ...(state.activeThread || {}),
          voiceProfileId: det.voiceProfileId,
          voiceCueLabel: det.visualCue || '',
        };
        apiPost('update_thread_settings', {
          characterId: state.activeChar.id,
          settings: { voiceProfileId: det.voiceProfileId, voiceCueLabel: det.visualCue || '' },
        }).catch(() => {});
        return det.voiceProfileId;
      }
    } catch {}
    return 'velvet_formal';
  }

  async function speakHybrid(text, { onEnd, muted } = {}) {
    stopActiveSpeech();
    const myToken = speechRunToken;
    if (muted || !text) { if (onEnd) onEnd(); return; }
    const voiceCore = root.NexusVoiceCore;
    const chunks = voiceCore?.prepareSpeechChunks
      ? voiceCore.prepareSpeechChunks(String(text).replace(/\*[^*]+\*/g, ''), 190, 8, 95)
      : [String(text).replace(/\*[^*]+\*/g, '').replace(/"/g, '').trim().slice(0, 420)].filter(Boolean);
    if (!chunks.length) { if (onEnd) onEnd(); return; }

    const lockedProfileId = await ensureCharacterVoiceProfile();
    if (myToken !== speechRunToken) return;
    const th = state.activeThread || {};

    for (let i = 0; i < chunks.length; i += 1) {
      if (myToken !== speechRunToken) return;
      const chunk = chunks[i];
      const emotion = voiceCore?.detectEmotionCue ? voiceCore.detectEmotionCue(chunk) : 'neutro';
      let played = false;
      try {
        const res = await apiPost('tts_speech', {
          text: chunk,
          rawText: String(text),
          voiceProfileId: lockedProfileId,
          baseVoice: th.voiceBaseVoice || '',
          stylePrompt: th.voiceStylePrompt || '',
          emotion,
        });
        if (myToken !== speechRunToken) return;
        if (res?.audioBase64 && typeof Audio !== 'undefined') {
          await new Promise((resolve) => {
            const mime = res.mimeType || 'audio/wav';
            const audio = new Audio(`data:${mime};base64,${res.audioBase64}`);
            activeSpeechAudio = audio;
            audio.onended = () => { if (activeSpeechAudio === audio) activeSpeechAudio = null; played = true; resolve(); };
            audio.onerror = () => { if (activeSpeechAudio === audio) activeSpeechAudio = null; resolve(); };
            audio.play().catch(() => resolve());
          });
        }
      } catch {}
      if (myToken !== speechRunToken) return;
      if (!played) {
        await new Promise((resolve) => speakBrowserFallback(chunk, resolve));
      }
    }
    if (myToken === speechRunToken && onEnd) onEnd();
  }

  function speakBrowserFallback(clean, onEnd) {
    if (typeof speechSynthesis === 'undefined') { if (onEnd) onEnd(); return; }
    try {
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = state.lang || 'pt-BR';
      const voices = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
      if (voices.length > 0) {
        if (!lockedBrowserVoiceUri && root.NexusVoiceCore?.selectPreferredFemaleVoice) {
          const picked = root.NexusVoiceCore.selectPreferredFemaleVoice(voices, '');
          if (picked?.voice) lockedBrowserVoiceUri = picked.voice.voiceURI || picked.voice.name || '';
        }
        const match = voices.find((v) => (v.voiceURI || v.name) === lockedBrowserVoiceUri);
        if (match) u.voice = match;
      }
      u.onend = () => { if (onEnd) onEnd(); };
      u.onerror = () => { if (onEnd) onEnd(); };
      speechSynthesis.speak(u);
    } catch { if (onEnd) onEnd(); }
  }

  function endVoiceCall() {
    if (callTimer) { clearInterval(callTimer); callTimer = null; }
    if (activeRecognition) { try { activeRecognition.stop(); } catch {} activeRecognition = null; }
    stopActiveSpeech();
    state.callState = { active: false, status: 'idle', muted: false, caption: '', elapsedSec: 0 };
  }

  function updateCallOverlayDom() {
    if (!hostEl) return;
    const cs = state.callState || {};
    const statusMap = { idle: 'Pronto para falar', listening: 'Ouvindo você…', thinking: 'Pensando…', speaking: 'Falando…' };
    const secs = Math.max(0, Number(cs.elapsedSec || 0));
    const timerEl = hostEl.querySelector('.kl-call-timer');
    if (timerEl) timerEl.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    const stEl = hostEl.querySelector('.kl-call-status');
    if (stEl) stEl.textContent = statusMap[cs.status] || 'Em chamada';
    const capEl = hostEl.querySelector('.kl-call-caption');
    if (capEl && cs.caption) capEl.textContent = cs.caption;
    const wrap = hostEl.querySelector('.kl-call-avatar-wrap');
    if (wrap) wrap.className = `kl-call-avatar-wrap is-${cs.status || 'idle'}`;
    const micBtn = hostEl.querySelector('[data-kl-call-mic]');
    if (micBtn) micBtn.classList.toggle('is-live', cs.status === 'listening');
  }

  function startVoiceCallMic() {
    const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    if (!SR) {
      notify('Reconhecimento de voz não disponível neste navegador. Use o chat de texto.');
      return;
    }
    if (activeRecognition) { try { activeRecognition.stop(); } catch {} activeRecognition = null; }
    stopActiveSpeech();
    const rec = new SR();
    rec.lang = state.lang || 'pt-BR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    activeRecognition = rec;
    state.callState.status = 'listening';
    state.callState.caption = 'Ouvindo você…';
    updateCallOverlayDom();
    rec.onresult = async (ev) => {
      const spoken = String(ev.results?.[0]?.[0]?.transcript || '').trim();
      if (!spoken || !state.callState?.active || !state.activeChar) return;
      state.callState.status = 'thinking';
      state.callState.caption = `Você: "${spoken}"`;
      updateCallOverlayDom();
      try {
        const done = await apiStream('send_message', { characterId: state.activeChar.id, text: spoken }, {});
        if (done?.thread) state.activeThread = done.thread;
        const lastBot = [...(state.activeThread?.messages || [])].reverse().find((m) => m.role !== 'user');
        const reply = String(lastBot?.text || '').trim();
        if (state.callState?.active) {
          state.callState.status = 'speaking';
          state.callState.caption = reply.slice(0, 180) || '...';
          updateCallOverlayDom();
          speakHybrid(reply, {
            muted: state.callState.muted,
            onEnd: () => {
              if (!state.callState?.active) return;
              state.callState.status = 'idle';
              updateCallOverlayDom();
            },
          });
        }
      } catch (err) {
        if (state.callState?.active) {
          state.callState.status = 'idle';
          state.callState.caption = err.message || 'Falha na chamada.';
          updateCallOverlayDom();
        }
      }
    };
    rec.onerror = () => {
      if (state.callState?.active) {
        state.callState.status = 'idle';
        state.callState.caption = 'Toque no microfone e fale novamente.';
        updateCallOverlayDom();
      }
    };
    rec.onend = () => {
      if (activeRecognition === rec) activeRecognition = null;
      if (state.callState?.active && state.callState.status === 'listening') {
        state.callState.status = 'idle';
        updateCallOverlayDom();
      }
    };
    try { rec.start(); } catch {}
  }

  function bindQuickReplyButtons() {
    if (!hostEl) return;
    hostEl.querySelectorAll('[data-kl-qr-fill]').forEach((b) => {
      b.onclick = () => {
        const txt = b.dataset.klQrFill || '';
        state.chatDraft = txt;
        const inp = hostEl.querySelector('#kl-chat-input');
        if (inp) { inp.value = txt; inp.focus(); }
      };
    });
    const qrRefresh = hostEl.querySelector('[data-kl-qr-refresh]');
    if (qrRefresh) {
      qrRefresh.onclick = () => {
        if (state.activeChar?.id) {
          notify('Gerando novas sugestões...');
          loadQuickReplies(state.activeChar.id);
        }
      };
    }
  }

  function render() {
    if (!hostEl) return;
    const ui = KUI();
    const prevSidebarScroll = hostEl.querySelector('.kl-sidebar')?.scrollTop || 0;
    syncThemeDom();
    const isImmersiveChat = state.route === 'chat' || state.route === 'group';
    const isSubPage = state.route === 'settings' || state.route === 'personal_info';
    const showBottomNav = !isImmersiveChat && !isSubPage && state.route !== 'videos18';
    const showTopBar = !isImmersiveChat && !isSubPage && state.route !== 'discover' && state.route !== 'chats' && state.route !== 'profile';
    const showGate = Boolean(state.userSettings) && !isAgeVerified();
    const fbStatus = root.NexusCloudSync?.getStatus?.() || {};
    const needFbLogin = !fbStatus.signedIn && state.route === 'discover' && !showGate;
    hostEl.innerHTML = `
      <div class="kl-app kl-pb-theme ${showBottomNav ? 'has-bnav' : ''}">
        ${showTopBar ? renderTopBar() : ''}
        ${renderSidebar()}
        <main class="kl-main ${isImmersiveChat ? 'is-chat' : ''} ${state.route === 'videos18' ? 'is-v18' : ''}">
          ${needFbLogin ? `<div class="kl-fb-banner"><span>Conecte sua conta Google para manter sua idade verificada e favoritos sincronizados.</span><button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-fb-signin>Entrar com Google</button></div>` : ''}
          ${state.error && !state.loading && state.route === 'discover' ? `<div class="kl-alert is-error kl-mx">${esc(state.error)} <button type="button" class="kl-link-btn" data-kl-retry>Tentar novamente</button></div>` : ''}
          ${renderMainContent()}
        </main>
        ${showBottomNav ? renderBottomNav() : ''}
        ${renderModals()}
        ${state.personaModalOpen && ui ? ui.renderPersonaManagerModal({ personas: state.userSettings?.personas || [], esc }) : ''}
        ${showGate ? renderAgeGate() : ''}
      </div>`;
    const nextSidebar = hostEl.querySelector('.kl-sidebar');
    if (nextSidebar && prevSidebarScroll > 0) nextSidebar.scrollTop = prevSidebarScroll;
    bindEvents();
  }

  function bindEvents() {
    if (!hostEl) return;

    // Sidebar stays open while scrolling/navigating inside; closes ONLY on backdrop tap or close button
    const sidebar = hostEl.querySelector('.kl-sidebar');
    if (sidebar) {
      sidebar.onclick = (e) => e.stopPropagation();
      sidebar.ontouchstart = null;
      sidebar.ontouchmove = null;
      sidebar.ontouchend = null;
    }

    hostEl.querySelectorAll('[data-stop]').forEach((el) => { el.onclick = (e) => e.stopPropagation(); });

    hostEl.querySelectorAll('[data-kl-drawer-toggle]').forEach((b) => { b.onclick = () => { state.drawerOpen = !state.drawerOpen; render(); }; });
    hostEl.querySelectorAll('[data-kl-drawer-close]').forEach((b) => {
      b.onclick = (e) => {
        if (b.classList.contains('kl-drawer-backdrop') && e.target !== b) return;
        state.drawerOpen = false;
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-nav]').forEach((b) => {
      b.onclick = (e) => {
        const fromSidebar = Boolean(b.closest('.kl-sidebar'));
        if (fromSidebar) e.stopPropagation();
        navigate(b.dataset.klNav, {}, { keepDrawer: fromSidebar });
      };
    });
    hostEl.querySelectorAll('[data-kl-back]').forEach((b) => { b.onclick = goBack; });
    hostEl.querySelectorAll('[data-kl-retry]').forEach((b) => { b.onclick = () => loadOverview(); });
    hostEl.querySelectorAll('[data-kl-scroll-top]').forEach((b) => {
      b.onclick = () => { const m = hostEl.querySelector('.kl-main'); if (m) m.scrollTo({ top: 0, behavior: 'smooth' }); };
    });

    hostEl.querySelectorAll('[data-kl-exit-nexus]').forEach((b) => {
      b.onclick = () => {
        state.drawerOpen = false;
        if (typeof hostCtx?.exitKlyra === 'function') hostCtx.exitKlyra();
        else if (typeof root.NexusNavigate === 'function') root.NexusNavigate('central');
      };
    });

    // Themes & Lang
    hostEl.querySelectorAll('[data-kl-theme]').forEach((b) => {
      b.onclick = async () => {
        state.theme = b.dataset.klTheme;
        safeStorageSet(THEME_KEY, state.theme);
        syncThemeDom();
        render();
        apiPost('update_user_settings', { settings: { theme: state.theme } }).catch(() => {});
        root.NexusCloudSync?.saveKlyraProfile?.({
          theme: state.theme,
          language: state.lang,
          communityTier: state.userSettings?.communityTier || 'teen_sfw',
          isAdultVerified: Boolean(state.userSettings?.isAdultVerified),
        }).catch(() => {});
        root.NexusCloudSync?.saveKlyraWorkspace?.({
          theme: state.theme,
          language: state.lang,
          favoriteIds: state.favoriteIds,
          subscriptions: state.subscriptions,
        }).catch(() => {});
      };
    });
    hostEl.querySelectorAll('[data-kl-open-modal]').forEach((b) => {
      b.onclick = () => {
        const nextType = b.dataset.klOpenModal;
        if (state.modal && state.modal.type === nextType) {
          state.modal = null;
          state.importPreview = null;
          state.importError = '';
        } else {
          state.modal = { type: nextType };
          state.chatDrawerOpen = false;
          state.chatToolsOpen = false;
          state.chatMemoriesOpen = false;
          state.personaModalOpen = false;
        }
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-close-modal]').forEach((b) => {
      b.onclick = () => { state.modal = null; state.importPreview = null; state.importError = ''; render(); };
    });
    hostEl.querySelectorAll('[data-kl-set-lang]').forEach((b) => {
      b.onclick = () => {
        state.lang = b.dataset.klSetLang;
        safeStorageSet(LANG_KEY, state.lang);
        state.modal = null;
        render();
        apiPost('update_user_settings', { settings: { language: state.lang } }).catch(() => {});
        root.NexusCloudSync?.saveKlyraProfile?.({
          theme: state.theme,
          language: state.lang,
          communityTier: state.userSettings?.communityTier || 'teen_sfw',
          isAdultVerified: Boolean(state.userSettings?.isAdultVerified),
        }).catch(() => {});
      };
    });

    // Age Gate
    hostEl.querySelectorAll('[data-kl-gate-pref]').forEach((b) => {
      b.onclick = () => {
        const val = b.dataset.klGatePref;
        const birthEl = hostEl.querySelector('#kl-gate-birth');
        const termsEl = hostEl.querySelector('#kl-gate-terms');
        if (birthEl) state.ageGateBirth = birthEl.value;
        if (termsEl) state.ageGateTerms = termsEl.checked;
        state.ageGatePrefs = state.ageGatePrefs.includes(val)
          ? state.ageGatePrefs.filter((x) => x !== val)
          : [...state.ageGatePrefs, val];
        render();
      };
    });
    const gateSubmit = hostEl.querySelector('[data-kl-gate-submit]');
    if (gateSubmit) {
      gateSubmit.onclick = async () => {
        const birthEl = hostEl.querySelector('#kl-gate-birth');
        const termsEl = hostEl.querySelector('#kl-gate-terms');
        state.ageGateBirth = birthEl?.value || '';
        state.ageGateTerms = Boolean(termsEl?.checked);
        state.ageGateError = '';
        if (!state.ageGateBirth) { state.ageGateError = 'Informe sua data de nascimento.'; render(); return; }
        if (!state.ageGateTerms) { state.ageGateError = 'Aceite os Termos de Uso para continuar.'; render(); return; }
        state.ageGateSubmitting = true;
        render();
        try {
          const res = await apiPost('verify_age', {
            birthDate: state.ageGateBirth,
            preferredCategories: state.ageGatePrefs,
            acceptedTerms: state.ageGateTerms,
          });
          state.userSettings = res.userSettings;
          if (root.NexusCloudSync?.saveKlyraProfile) {
            await root.NexusCloudSync.saveKlyraProfile({
              ageVerifiedAt: res.userSettings?.ageVerifiedAt || Date.now(),
              ageRevalidateAfter: res.userSettings?.ageRevalidateAfter || (Date.now() + 90 * 86400 * 1000),
              ageContested: false,
              isAdultVerified: Boolean(res.isAdult),
              communityTier: res.userSettings?.communityTier || (res.isAdult ? 'adult_18' : 'teen_sfw'),
              pureMode: Boolean(res.userSettings?.pureMode),
              preferredCategories: state.ageGatePrefs,
              theme: state.theme,
              language: state.lang,
              clientUpdatedMs: Date.now(),
            }).catch(() => {});
          }
          notify(res.isAdult ? 'Verificação 18+ salva por 90 dias.' : 'Modo Seguro 16- / SFW ativado.');
          await loadOverview();
        } catch (err) {
          state.ageGateError = err.message;
        } finally {
          state.ageGateSubmitting = false;
          render();
        }
      };
    }

    const fbSignInBtn = hostEl.querySelector('[data-kl-fb-signin]');
    if (fbSignInBtn) {
      fbSignInBtn.onclick = async () => {
        try {
          if (root.NexusCloudSync?.signInGoogle) {
            await root.NexusCloudSync.signInGoogle();
            await loadOverview();
          } else {
            notify('Login Google disponível apenas na versão conectada ao Firebase.');
          }
        } catch (err) {
          notify(err?.message || 'Não foi possível conectar ao Google.');
        }
      };
    }

    const loadMoreBtn = hostEl.querySelector('[data-kl-load-more]');
    if (loadMoreBtn) {
      loadMoreBtn.onclick = () => {
        state.discoverLimit += 18;
        render();
      };
    }

    // Discover Tabs, Mode Toggle & Filters (all auto-saved permanently)
    hostEl.querySelectorAll('[data-kl-discover-mode]').forEach((b) => {
      b.onclick = () => { state.discoverMode = b.dataset.klDiscoverMode; state.discoverTab = 'characters'; persistKlyraPrefs(); render(); };
    });
    hostEl.querySelectorAll('[data-kl-discover-tab]').forEach((b) => {
      b.onclick = () => { state.discoverTab = b.dataset.klDiscoverTab; persistKlyraPrefs(); render(); };
    });
    hostEl.querySelectorAll('[data-kl-cat]').forEach((b) => {
      b.onclick = () => { state.discoverTab = 'characters'; state.category = b.dataset.klCat; persistKlyraPrefs(); loadOverview(); };
    });
    const chatListQ = hostEl.querySelector('#kl-chat-list-q');
    if (chatListQ) {
      chatListQ.oninput = () => {
        state.chatListQuery = chatListQ.value;
        const caret = chatListQ.selectionStart;
        render();
        const nextInp = hostEl.querySelector('#kl-chat-list-q');
        if (nextInp) { nextInp.focus(); try { nextInp.setSelectionRange(caret, caret); } catch {} }
      };
    }
    const toggleFilters = hostEl.querySelector('[data-kl-toggle-filters]');
    if (toggleFilters) toggleFilters.onclick = () => { state.filtersOpen = !state.filtersOpen; render(); };
    const sortSel = hostEl.querySelector('[data-kl-sort]');
    if (sortSel) sortSel.onchange = () => { state.sortBy = sortSel.value; persistKlyraPrefs(); loadOverview(); };
    const genderSel = hostEl.querySelector('[data-kl-gender]');
    if (genderSel) genderSel.onchange = () => { state.gender = genderSel.value; persistKlyraPrefs(); loadOverview(); };
    const gifTog = hostEl.querySelector('[data-kl-gif-toggle]');
    if (gifTog) gifTog.onchange = () => { state.onlyGif = gifTog.checked; persistKlyraPrefs(); loadOverview(); };
    const nsfwTog = hostEl.querySelector('[data-kl-nsfw-toggle]');
    if (nsfwTog) nsfwTog.onchange = () => { state.includeNsfw = nsfwTog.checked; persistKlyraPrefs(true); loadOverview(); };
    hostEl.querySelectorAll('[data-kl-filter-tag]').forEach((b) => {
      b.onclick = () => {
        const tag = b.dataset.klFilterTag;
        state.filterTags = state.filterTags.includes(tag) ? state.filterTags.filter((x) => x !== tag) : [...state.filterTags, tag];
        persistKlyraPrefs();
        loadOverview();
      };
    });
    const resetF = hostEl.querySelector('[data-kl-reset-filters]');
    if (resetF) resetF.onclick = () => {
      state.discoverMode = 'explore';
      state.category = 'Popular'; state.gender = 'all'; state.onlyGif = false; state.filterTags = []; state.searchQuery = '';
      persistKlyraPrefs();
      loadOverview();
    };

    // Character Cards & Context Menu
    hostEl.querySelectorAll('[data-kl-open-char]').forEach((b) => {
      b.onclick = () => navigate('character', { id: b.dataset.klOpenChar });
    });
    hostEl.querySelectorAll('[data-kl-card-menu]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const id = b.dataset.klCardMenu;
        state.contextMenuCharId = state.contextMenuCharId === id ? null : id;
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-fav]').forEach((b) => {
      b.onclick = async () => {
        const id = b.dataset.klFav;
        try {
          const res = await apiPost('toggle_favorite', { characterId: id });
          state.favoriteIds = res.favoriteIds || state.favoriteIds;
          notify(res.favorited ? 'Adicionado aos favoritos.' : 'Removido dos favoritos.');
          state.contextMenuCharId = null;
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-block-char]').forEach((b) => {
      b.onclick = async () => {
        try {
          await apiPost('toggle_block', { characterId: b.dataset.klBlockChar });
          state.contextMenuCharId = null;
          notify('Personagem ocultado.');
          loadOverview();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-report-open]').forEach((b) => {
      b.onclick = () => { state.contextMenuCharId = null; state.modal = { type: 'report', data: { characterId: b.dataset.klReportOpen } }; render(); };
    });
    hostEl.querySelectorAll('[data-kl-submit-report]').forEach((b) => {
      b.onclick = async () => {
        try {
          await apiPost('report_character', {
            characterId: b.dataset.klSubmitReport,
            reason: hostEl.querySelector('#kl-rep-reason')?.value || 'Outro',
            details: hostEl.querySelector('#kl-rep-details')?.value || '',
          });
          state.modal = null;
          notify('Denúncia enviada para revisão.');
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-export-char]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.klExportChar;
        const c = state.characters.find((x) => x.id === id) || (state.profileChar?.id === id ? state.profileChar : null);
        if (!c) return;
        KData().downloadJson(`${(c.name || 'personagem').toLowerCase().replace(/[^a-z0-9]+/g, '_')}_klyratalk.json`, {
          spec: 'klyratalk_card_v1',
          data: {
            name: c.name, shortDescription: c.shortDescription, bio: c.bio, personality: c.persona,
            scenario: c.scenario || c.sceneIntro || '', first_mes: c.greeting || '',
            alternate_greetings: (c.greetings || []).slice(1), mes_example: c.exampleDialogues || '',
            tags: c.tags || [], category: c.category, gender: c.gender || '', age: c.age ?? '',
          },
        });
        state.contextMenuCharId = null;
        notify('Cartão JSON exportado.');
        render();
      };
    });

    // Photos lightbox
    hostEl.querySelectorAll('[data-kl-photo-url]').forEach((b) => {
      b.onclick = () => {
        state.modal = { type: 'photo-lightbox', data: { url: b.dataset.klPhotoUrl, title: b.dataset.klPhotoTitle } };
        render();
      };
    });

    // Search
    const runSearch = async (term) => {
      state.searchQuery = String(term ?? hostEl.querySelector('#kl-search-input')?.value ?? '').trim();
      const res = await apiGet('search', { q: state.searchQuery });
      state.searchResults = res;
      render();
    };
    const searchBtn = hostEl.querySelector('[data-kl-run-search]');
    if (searchBtn) searchBtn.onclick = () => runSearch();
    const searchInput = hostEl.querySelector('#kl-search-input');
    if (searchInput) searchInput.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); runSearch(); } };
    hostEl.querySelectorAll('[data-kl-search-tag]').forEach((b) => { b.onclick = () => runSearch(b.dataset.klSearchTag); });

    // Character Profile
    hostEl.querySelectorAll('[data-kl-profile-tab]').forEach((b) => { b.onclick = () => { state.profileTab = b.dataset.klProfileTab; render(); }; });
    const introBtn = hostEl.querySelector('[data-kl-toggle-intro]');
    if (introBtn) introBtn.onclick = () => { state.profileIntroExpanded = !state.profileIntroExpanded; render(); };
    hostEl.querySelectorAll('[data-kl-album-open]').forEach((b) => { b.onclick = () => { state.albumModalIdx = Number(b.dataset.klAlbumOpen || 0); render(); }; });
    hostEl.querySelectorAll('[data-kl-album-close]').forEach((b) => { b.onclick = () => { state.albumModalIdx = -1; render(); }; });
    hostEl.querySelectorAll('[data-kl-album-step]').forEach((b) => {
      b.onclick = () => {
        const c = state.profileChar;
        const len = Array.from(new Set([c?.avatarUrl, ...(c?.galleryUrls || []), ...(state.profileScenarioCards || []).map((x) => x.imageUrl)].filter(Boolean))).length || 1;
        state.albumModalIdx = (state.albumModalIdx + Number(b.dataset.klAlbumStep) + len) % len;
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-follow]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await apiPost('toggle_subscription', { creatorHandle: b.dataset.klFollow });
          state.profileIsSub = Boolean(res.subscribed);
          state.subscriptions = res.subscriptions || state.subscriptions;
          render();
        } catch (err) { notify(err.message); }
      };
    });
    const commentForm = hostEl.querySelector('[data-kl-comment-form]');
    if (commentForm) {
      commentForm.onsubmit = async (e) => {
        e.preventDefault();
        const txt = hostEl.querySelector('#kl-comment-text')?.value?.trim();
        if (!txt) return;
        try {
          const res = await apiPost('post_comment', { characterId: state.profileChar.id, text: txt });
          state.profileComments = res.comments || [];
          render();
        } catch (err) { notify(err.message); }
      };
    }
    hostEl.querySelectorAll('[data-kl-like-comment]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await apiPost('like_comment', { characterId: state.profileChar.id, commentId: b.dataset.klLikeComment });
          state.profileComments = res.comments || [];
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-del-comment]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await apiPost('delete_comment', { characterId: state.profileChar.id, commentId: b.dataset.klDelComment });
          state.profileComments = res.comments || [];
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-nav-edit]').forEach((b) => { b.onclick = () => navigate('editor', { id: b.dataset.klNavEdit }); });
    hostEl.querySelectorAll('[data-kl-start-chat]').forEach((b) => { b.onclick = () => navigate('chat', { id: b.dataset.klStartChat }); });

    // Ranking
    hostEl.querySelectorAll('[data-kl-rank-type]').forEach((b) => {
      b.onclick = () => { state.rankingType = b.dataset.klRankType; persistKlyraPrefs(); loadRouteData('ranking'); };
    });
    hostEl.querySelectorAll('[data-kl-rank-period]').forEach((b) => {
      b.onclick = () => { state.rankingPeriod = b.dataset.klRankPeriod; persistKlyraPrefs(); loadRouteData('ranking'); };
    });

    // Tasks / Check-in
    const checkinBtn = hostEl.querySelector('[data-kl-do-checkin]');
    if (checkinBtn) {
      checkinBtn.onclick = async () => {
        try {
          const res = await apiPost('daily_checkin');
          if (!state.usageSummary) state.usageSummary = {};
          state.usageSummary.checkIn = res.checkIn;
          notify(res.alreadyCheckedIn ? 'Você já fez check-in hoje.' : `Check-in concluído! +${res.reward} pts.`);
          render();
        } catch (err) { notify(err.message); }
      };
    }
    hostEl.querySelectorAll('[data-kl-copy-text]').forEach((b) => {
      b.onclick = async () => {
        try { await navigator.clipboard.writeText(b.dataset.klCopyText); notify(tr('copied')); }
        catch { notify('Não foi possível copiar automaticamente.'); }
      };
    });

    // Chat
    const chatForm = hostEl.querySelector('[data-kl-chat-form]');
    const chatInput = hostEl.querySelector('#kl-chat-input');
    const syncSlashDom = (val) => {
      const ui = KUI();
      const hits = ui ? ui.matchSlashSuggestions(val) : [];
      state.slashSuggestions = hits;
      const existing = hostEl.querySelector('.kl-slash-menu');
      if (!hits.length) {
        if (existing) existing.remove();
        return;
      }
      const html = hits.map((sc) => `
        <button type="button" class="kl-slash-item" data-kl-pick-slash="${esc(sc.cmd)}">
          <strong>${esc(sc.cmd)}</strong>
          <span>${esc(sc.desc)}</span>
        </button>`).join('');
      let menu = existing;
      if (!menu) {
        menu = document.createElement('div');
        menu.className = 'kl-slash-menu';
        menu.setAttribute('role', 'listbox');
        menu.setAttribute('aria-label', 'Comandos rápidos');
        const qrBar = hostEl.querySelector('.kl-quick-replies-bar');
        if (qrBar?.parentNode) qrBar.parentNode.insertBefore(menu, qrBar);
      }
      menu.innerHTML = html;
      menu.querySelectorAll('[data-kl-pick-slash]').forEach((sb) => {
        sb.onclick = () => {
          const cmd = sb.dataset.klPickSlash || '';
          const inp = hostEl.querySelector('#kl-chat-input');
          if (!inp) return;
          if (cmd === '/nota') {
            inp.value = '/nota ';
            state.chatDraft = '/nota ';
            inp.focus();
          } else {
            inp.value = cmd;
            state.chatDraft = cmd;
            menu.remove();
            state.slashSuggestions = [];
            chatForm?.requestSubmit();
          }
        };
      });
    };
    if (chatInput) {
      chatInput.oninput = () => {
        state.chatDraft = chatInput.value;
        syncSlashDom(chatInput.value);
        if (state.activeChar?.id) {
          if (!state.chatDraftsByChar) state.chatDraftsByChar = {};
          if (chatInput.value.trim()) state.chatDraftsByChar[state.activeChar.id] = chatInput.value;
          else delete state.chatDraftsByChar[state.activeChar.id];
          persistKlyraPrefs();
        }
      };
      chatInput.onkeydown = (e) => {
        const enterSend = state.userSettings?.enterToSend !== false;
        if (e.key === 'Enter' && !e.shiftKey && enterSend) { e.preventDefault(); chatForm?.requestSubmit(); }
      };
    }
    hostEl.querySelectorAll('[data-kl-pick-slash]').forEach((sb) => {
      sb.onclick = () => {
        const cmd = sb.dataset.klPickSlash || '';
        const inp = hostEl.querySelector('#kl-chat-input');
        state.slashSuggestions = [];
        if (cmd === '/nota' && inp) {
          inp.value = '/nota ';
          state.chatDraft = '/nota ';
          inp.focus();
          render();
        } else {
          state.chatDraft = cmd;
          if (inp) inp.value = cmd;
          chatForm?.requestSubmit();
        }
      };
    });
    bindQuickReplyButtons();
    const openVaultBtn = hostEl.querySelector('[data-kl-open-vault]');
    if (openVaultBtn) {
      openVaultBtn.onclick = () => {
        if (hostCtx && typeof hostCtx.onExit === 'function') hostCtx.onExit();
        window.location.hash = '#accounts';
        notify('Abra a aba "Cofre de IA" para ativar o provedor 18+ explícito.');
      };
    }
    const handleSlashCommand = async (rawText) => {
      if (!rawText.startsWith('/') || !state.activeChar) return false;
      const spaceIdx = rawText.indexOf(' ');
      const cmd = (spaceIdx === -1 ? rawText : rawText.slice(0, spaceIdx)).toLowerCase();
      const arg = spaceIdx === -1 ? '' : rawText.slice(spaceIdx + 1).trim();
      state.slashSuggestions = [];
      state.chatDraft = '';
      if (state.chatDraftsByChar && state.activeChar?.id) {
        delete state.chatDraftsByChar[state.activeChar.id];
        persistKlyraPrefs();
      }
      if (cmd === '/resumir') {
        notify('Atualizando resumo da cena...');
        try {
          const res = await apiPost('summarize_scene', { characterId: state.activeChar.id });
          if (res.thread) state.activeThread = res.thread;
          state.chatMemoriesOpen = true;
          state.memTab = 'note';
          notify('Resumo da cena atualizado!');
        } catch (err) { notify(err.message); }
        render();
        return true;
      }
      if (cmd === '/nota') {
        if (!arg) {
          state.chatMemoriesOpen = true;
          state.memTab = 'note';
          render();
          return true;
        }
        try {
          const res = await apiPost('update_thread_settings', { characterId: state.activeChar.id, settings: { authorsNote: arg } });
          if (res.thread) state.activeThread = res.thread;
          notify('Nota da cena aplicada!');
        } catch (err) { notify(err.message); }
        render();
        return true;
      }
      if (cmd === '/continuar') {
        render();
        hostEl.querySelector('[data-kl-continue]')?.click();
        return true;
      }
      if (cmd === '/fork') {
        const lastMsg = [...(state.activeThread?.messages || [])].pop();
        if (lastMsg) {
          try {
            const res = await apiPost('fork_thread', { characterId: state.activeChar.id, messageId: lastMsg.id, title: arg || `Ramo · ${state.activeChar.name}` });
            if (res?.ok) {
              notify('Ramificação criada! Veja em Memória > Ramos.');
              loadForks(state.activeChar.id);
            }
          } catch (err) { notify(err.message); }
        }
        render();
        return true;
      }
      if (cmd === '/persona') {
        state.personaModalOpen = true;
        render();
        return true;
      }
      if (cmd === '/cena') {
        state.chatDrawerOpen = true;
        render();
        return true;
      }
      return false;
    };
    const runChatSend = async (text) => {
      if (!text || state.chatStreaming) return;
      if (await handleSlashCommand(text)) return;
      state.slashSuggestions = [];
      state.chatDraft = '';
      if (state.activeChar?.id && state.chatDraftsByChar) {
        delete state.chatDraftsByChar[state.activeChar.id];
        persistKlyraPrefs();
      }
      state.lastChatError = '';
      state.lastChatPayload = { kind: 'send', text };
      state.chatStreaming = true;
      state.chatStreamText = '';
      state.activeThread.messages = [...(state.activeThread.messages || []), { id: `tmp_${Date.now()}`, role: 'user', text, createdAt: Date.now() }];
      render();
      scrollChatBottom();
      try {
        const done = await apiStream('send_message', { characterId: state.activeChar.id, text }, {
          onDelta: (_d, full) => {
            state.chatStreamText = full;
            scheduleStreamPaint(full);
          },
        });
        if (done.thread) state.activeThread = done.thread;
        state.lastChatPayload = null;
        if (state.activeChar?.id) loadQuickReplies(state.activeChar.id);
        const lastBot = [...(state.activeThread?.messages || [])].reverse().find((m) => m.role !== 'user');
        if (lastBot?.text && (state.activeThread?.autoVoice || state.userSettings?.autoVoicePlay)) {
          speakHybrid(lastBot.text);
        }
      } catch (err) {
        state.lastChatError = err.message || 'Falha ao obter resposta da IA.';
        notify(state.lastChatError);
      } finally {
        state.chatStreaming = false;
        state.chatStreamText = '';
        render();
        scrollChatBottom();
      }
    };
    if (chatForm) {
      chatForm.onsubmit = async (e) => {
        e.preventDefault();
        const text = (chatInput?.value || state.chatDraft || '').trim();
        await runChatSend(text);
      };
    }

    // Windowing: load older messages
    const loadOlderBtn = hostEl.querySelector('[data-kl-load-older]');
    if (loadOlderBtn) {
      loadOlderBtn.onclick = () => {
        const box = hostEl.querySelector('.kl-chat-messages');
        const prevH = box?.scrollHeight || 0;
        state.visibleMsgLimit = (state.visibleMsgLimit || 40) + 40;
        render();
        const nextBox = hostEl.querySelector('.kl-chat-messages');
        if (nextBox) nextBox.scrollTop = Math.max(0, nextBox.scrollHeight - prevH);
      };
    }

    // Swipe variations & horizontal touch swipe on last bot bubble
    hostEl.querySelectorAll('[data-kl-swipe-prev]').forEach((b) => {
      b.onclick = async () => {
        if (!state.activeChar || state.chatStreaming) return;
        const msgId = b.dataset.klSwipePrev;
        const msg = (state.activeThread?.messages || []).find((m) => m.id === msgId);
        if (!msg) return;
        const nextIdx = Math.max(0, Number(msg.activeVariantIdx || 0) - 1);
        try {
          const res = await apiPost('select_variant', { characterId: state.activeChar.id, messageId: msgId, variantIdx: nextIdx });
          if (res.thread) state.activeThread = res.thread;
          KUI()?.clearRenderCache?.();
          render();
          loadQuickReplies(state.activeChar.id);
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-swipe-next]').forEach((b) => {
      b.onclick = async () => {
        if (!state.activeChar || state.chatStreaming) return;
        const msgId = b.dataset.klSwipeNext;
        const msg = (state.activeThread?.messages || []).find((m) => m.id === msgId);
        if (!msg) return;
        const vars = Array.isArray(msg.variants) && msg.variants.length ? msg.variants : [msg.text];
        const curIdx = Number(msg.activeVariantIdx || 0);
        if (curIdx + 1 < vars.length) {
          try {
            const res = await apiPost('select_variant', { characterId: state.activeChar.id, messageId: msgId, variantIdx: curIdx + 1 });
            if (res.thread) state.activeThread = res.thread;
            KUI()?.clearRenderCache?.();
            render();
            loadQuickReplies(state.activeChar.id);
          } catch (err) { notify(err.message); }
        } else {
          state.chatStreaming = true;
          state.chatStreamText = '';
          render();
          try {
            const res = await apiPost('swipe_variant', { characterId: state.activeChar.id, messageId: msgId });
            if (res.thread) state.activeThread = res.thread;
            KUI()?.clearRenderCache?.();
            loadQuickReplies(state.activeChar.id);
          } catch (err) { notify(err.message); }
          finally {
            state.chatStreaming = false;
            render();
            scrollChatBottom();
          }
        }
      };
    });
    const lastBotBubble = hostEl.querySelector('.kl-pb-msg.is-last-bot');
    if (lastBotBubble) {
      let sx = 0; let sy = 0;
      lastBotBubble.ontouchstart = (e) => { sx = e.touches?.[0]?.clientX || 0; sy = e.touches?.[0]?.clientY || 0; };
      lastBotBubble.ontouchend = (e) => {
        const ex = e.changedTouches?.[0]?.clientX || 0;
        const ey = e.changedTouches?.[0]?.clientY || 0;
        const dx = ex - sx;
        const dy = Math.abs(ey - sy);
        if (Math.abs(dx) > 64 && dy < 48) {
          if (dx < 0) hostEl.querySelector('[data-kl-swipe-next]')?.click();
          else hostEl.querySelector('[data-kl-swipe-prev]:not([disabled])')?.click();
        }
      };
    }

    // Per-message actions: Pin, Edit, Fork, Rewind, Moment Card
    hostEl.querySelectorAll('[data-kl-pin-msg]').forEach((b) => {
      b.onclick = async () => {
        if (!state.activeChar) return;
        try {
          const res = await apiPost('toggle_pin_message', { characterId: state.activeChar.id, messageId: b.dataset.klPinMsg });
          if (res.thread) state.activeThread = res.thread;
          notify(res.pinned ? 'Mensagem fixada na memória!' : 'Mensagem desafixada.');
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-edit-msg]').forEach((b) => {
      b.onclick = () => {
        const msg = (state.activeThread?.messages || []).find((m) => m.id === b.dataset.klEditMsg);
        if (msg) { state.editMsgObj = { ...msg }; render(); }
      };
    });
    hostEl.querySelectorAll('[data-kl-close-edit-msg]').forEach((b) => {
      b.onclick = () => { state.editMsgObj = null; render(); };
    });
    const saveEditBtn = hostEl.querySelector('[data-kl-save-edit-msg]');
    if (saveEditBtn) {
      saveEditBtn.onclick = async () => {
        const text = String(hostEl.querySelector('#kl-edit-msg-text')?.value || '').trim();
        if (!text || !state.activeChar) return;
        try {
          const res = await apiPost('edit_message', { characterId: state.activeChar.id, messageId: saveEditBtn.dataset.klSaveEditMsg, text });
          if (res.thread) state.activeThread = res.thread;
          state.editMsgObj = null;
          KUI()?.clearRenderCache?.();
          notify('Mensagem editada!');
          render();
        } catch (err) { notify(err.message); }
      };
    }
    hostEl.querySelectorAll('[data-kl-rewind-msg]').forEach((b) => {
      b.onclick = async () => {
        if (!state.activeChar) return;
        try {
          const res = await apiPost('rewind_thread', { characterId: state.activeChar.id, messageId: b.dataset.klRewindMsg, inclusive: true });
          if (res.thread) state.activeThread = res.thread;
          KUI()?.clearRenderCache?.();
          notify('Conversa retornada até este ponto.');
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-fork-msg]').forEach((b) => {
      b.onclick = async () => {
        if (!state.activeChar) return;
        try {
          const res = await apiPost('fork_thread', { characterId: state.activeChar.id, messageId: b.dataset.klForkMsg, title: `Ramo · ${state.activeChar.name}` });
          if (res?.ok) {
            notify('História ramificada! Abra Memória > Ramos.');
            loadForks(state.activeChar.id);
          }
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-moment-msg]').forEach((b) => {
      b.onclick = () => {
        const msg = (state.activeThread?.messages || []).find((m) => m.id === b.dataset.klMomentMsg);
        if (msg) { state.momentMsgObj = msg; render(); }
      };
    });
    hostEl.querySelectorAll('[data-kl-close-moment]').forEach((b) => {
      b.onclick = () => { state.momentMsgObj = null; render(); };
    });
    const dlMoment = hostEl.querySelector('[data-kl-download-moment]');
    if (dlMoment) {
      dlMoment.onclick = () => {
        const ok = KUI()?.downloadMomentCardPng?.(state.activeChar, state.momentMsgObj);
        if (ok) notify('Card de Momento salvo em PNG!');
      };
    }

    // Voice Call Overlay
    hostEl.querySelectorAll('[data-kl-call-start]').forEach((b) => {
      b.onclick = () => {
        if (!state.activeChar) return;
        stopActiveSpeech();
        if (callTimer) clearInterval(callTimer);
        state.callState = { active: true, status: 'idle', muted: false, caption: 'Toque no microfone e fale naturalmente.', elapsedSec: 0 };
        callTimer = setInterval(() => {
          if (!state.callState?.active) { clearInterval(callTimer); callTimer = null; return; }
          state.callState.elapsedSec = (state.callState.elapsedSec || 0) + 1;
          updateCallOverlayDom();
        }, 1000);
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-call-end]').forEach((b) => {
      b.onclick = () => { endVoiceCall(); render(); };
    });
    hostEl.querySelectorAll('[data-kl-call-mute]').forEach((b) => {
      b.onclick = () => {
        state.callState.muted = !state.callState.muted;
        if (state.callState.muted) stopActiveSpeech();
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-call-mic]').forEach((b) => {
      b.onclick = () => startVoiceCallMic();
    });

    // Multi-Persona Manager (works from Profile & Chat)
    hostEl.querySelectorAll('[data-kl-open-personas]').forEach((b) => {
      b.onclick = () => {
        state.personaModalOpen = !state.personaModalOpen;
        state.chatDrawerOpen = false;
        if (state.personaModalOpen) {
          state.chatMemoriesOpen = false;
          state.chatToolsOpen = false;
          state.modal = null;
        }
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-close-personas]').forEach((b) => {
      b.onclick = () => { state.personaModalOpen = false; render(); };
    });
    const personaForm = hostEl.querySelector('[data-kl-persona-form]');
    if (personaForm) {
      personaForm.onsubmit = async (e) => {
        e.preventDefault();
        const name = String(hostEl.querySelector('#kl-per-name')?.value || '').trim();
        if (!name) return;
        try {
          const res = await apiPost('save_persona', {
            persona: {
              name,
              gender: hostEl.querySelector('#kl-per-gender')?.value || '',
              traits: hostEl.querySelector('#kl-per-traits')?.value || '',
              isDefault: Boolean(hostEl.querySelector('#kl-per-default')?.checked),
            },
          });
          if (res.userSettings) state.userSettings = res.userSettings;
          else state.userSettings = { ...(state.userSettings || {}), personas: res.personas || [] };
          persistKlyraPrefs(true);
          notify(`Persona "${name}" salva!`);
          render();
        } catch (err) { notify(err.message); }
      };
    }
    hostEl.querySelectorAll('[data-kl-apply-persona]').forEach((b) => {
      b.onclick = async () => {
        const pId = b.dataset.klApplyPersona;
        const p = (state.userSettings?.personas || []).find((x) => x.id === pId);
        if (!p) return;
        state.personaModalOpen = false;
        if (state.route === 'chat' && state.activeChar) {
          try {
            const res = await apiPost('update_thread_settings', {
              characterId: state.activeChar.id,
              settings: { activePersonaId: p.id, userPersona: { name: p.name, gender: p.gender, bio: p.traits } },
            });
            if (res.thread) state.activeThread = res.thread;
            notify(`Usando persona "${p.name}" neste chat.`);
          } catch (err) { notify(err.message); }
        } else {
          notify(`Persona "${p.name}" pronta para usar no chat.`);
        }
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-del-persona]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await apiPost('delete_persona', { personaId: b.dataset.klDelPersona });
          if (res.userSettings) state.userSettings = res.userSettings;
          else state.userSettings = { ...(state.userSettings || {}), personas: res.personas || [] };
          persistKlyraPrefs(true);
          notify('Persona removida.');
          render();
        } catch (err) { notify(err.message); }
      };
    });

    // NERO Emotional Learning controls
    hostEl.querySelectorAll('[data-kl-nero-toggle]').forEach((b) => {
      b.onclick = async () => {
        const cur = state.userSettings || {};
        const isOn = typeof cur.neroEmotionLearning === 'boolean' ? cur.neroEmotionLearning : (cur.nexusEmotionLearning !== false);
        const nextVal = !isOn;
        state.userSettings = { ...cur, neroEmotionLearning: nextVal, nexusEmotionLearning: nextVal };
        render();
        try {
          const res = await apiPost('update_settings', { neroEmotionLearning: nextVal, nexusEmotionLearning: nextVal });
          if (res.settings) state.userSettings = res.settings;
          persistKlyraPrefs(true);
          notify(nextVal ? 'IA NERO autorizada a aprender padrões emocionais.' : 'Aprendizado da IA NERO pausado.');
          loadNeroStats();
        } catch (err) { notify(err.message); }
      };
    });
    const neroSyncBtn = hostEl.querySelector('[data-kl-nero-sync]');
    if (neroSyncBtn) {
      neroSyncBtn.onclick = async () => {
        try {
          notify('Sincronizando conversas com a NERO...');
          const res = await apiPost('nero_sync_all_chats');
          if (res?.ok) {
            state.neroStats = {
              totalSignals: Number(res.totalSignals || 0),
              adultTierSignals: Number(res.adultSignals || 0),
              emotionCounts: res.emotionCounts || {},
            };
            notify(`NERO analisou ${res.threadsScanned || 0} conversa(s) (${res.totalPairs || 0} trocas).`);
            render();
          }
        } catch (err) { notify(err.message); }
      };
    }
    const neroClearBtn = hostEl.querySelector('[data-kl-nero-clear]');
    if (neroClearBtn) {
      neroClearBtn.onclick = async () => {
        try {
          await apiPost('nero_clear_learning');
          state.neroStats = { totalSignals: 0, adultTierSignals: 0, emotionCounts: {} };
          notify('Sinais aprendidos pela NERO foram limpos.');
          render();
        } catch (err) { notify(err.message); }
      };
    }

    hostEl.querySelectorAll('[data-kl-dismiss-npc]').forEach((b) => {
      b.onclick = async () => {
        if (!state.activeChar) return;
        try {
          const res = await apiPost('dismiss_supporting_character', {
            characterId: state.activeChar.id,
            supportingKey: b.dataset.klDismissNpc,
          });
          if (res.thread) state.activeThread = res.thread;
          notify('Personagem secundário removido da cena.');
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-swap-scene]').forEach((b) => {
      b.onclick = () => { state.chatToolsOpen = !state.chatToolsOpen; render(); };
    });
    hostEl.querySelectorAll('[data-kl-inspire-reply]').forEach((b) => {
      b.onclick = () => {
        const ideas = [
          '*Chego mais perto e olho direto nos seus olhos* "Me conta o que você realmente está pensando agora."',
          '*Dou um meio sorriso curioso* "Você sempre faz isso quando tenta esconder alguma coisa?"',
          '*Fico em silêncio por um segundo antes de responder* "Ok, agora você tem minha atenção total."',
          '*Sento ao seu lado com calma* "E se a gente fugisse um pouco do roteiro hoje?"',
        ];
        const pick = ideas[Math.floor(Math.random() * ideas.length)];
        state.chatDraft = pick;
        const inp = hostEl.querySelector('#kl-chat-input');
        if (inp) { inp.value = pick; inp.focus(); }
      };
    });
    hostEl.querySelectorAll('[data-kl-speak-msg]').forEach((b) => {
      b.onclick = () => {
        const msg = (state.activeThread?.messages || []).find((m) => m.id === b.dataset.klSpeakMsg);
        if (!msg?.text) return;
        speakHybrid(msg.text);
      };
    });
    const retryChatBtn = hostEl.querySelector('[data-kl-retry-chat]');
    if (retryChatBtn) {
      retryChatBtn.onclick = async () => {
        const p = state.lastChatPayload;
        state.lastChatError = '';
        if (p?.kind === 'send' && p.text) {
          await runChatSend(p.text);
        } else if (p?.kind === 'continue') {
          hostEl.querySelector('[data-kl-continue]')?.click();
        } else if (p?.kind === 'regen' && p.messageId) {
          hostEl.querySelector(`[data-kl-regen="${p.messageId}"]`)?.click();
        } else {
          render();
        }
      };
    }
    hostEl.querySelectorAll('[data-kl-regen]').forEach((b) => {
      b.onclick = async () => {
        if (state.chatStreaming) return;
        const messageId = b.dataset.klRegen;
        state.lastChatError = '';
        state.lastChatPayload = { kind: 'regen', messageId };
        state.chatStreaming = true;
        state.chatStreamText = '';
        render();
        scrollChatBottom();
        try {
          const done = await apiStream('regenerate_message', { characterId: state.activeChar.id, messageId }, {
            onDelta: (_d, full) => {
              state.chatStreamText = full;
              scheduleStreamPaint(full);
            },
          });
          if (done.thread) state.activeThread = done.thread;
          state.lastChatPayload = null;
          if (state.activeChar?.id) loadQuickReplies(state.activeChar.id);
        } catch (err) {
          state.lastChatError = err.message || 'Falha ao regerar resposta.';
          notify(state.lastChatError);
        } finally {
          state.chatStreaming = false;
          state.chatStreamText = '';
          render();
          scrollChatBottom();
        }
      };
    });
    hostEl.querySelectorAll('[data-kl-continue]').forEach((b) => {
      b.onclick = async () => {
        state.chatToolsOpen = false;
        if (state.chatStreaming) return;
        state.lastChatError = '';
        state.lastChatPayload = { kind: 'continue' };
        state.chatStreaming = true;
        state.chatStreamText = '';
        render();
        scrollChatBottom();
        try {
          const done = await apiStream('continue_message', { characterId: state.activeChar.id, appendInline: false }, {
            onDelta: (_d, full) => {
              state.chatStreamText = full;
              scheduleStreamPaint(full);
            },
          });
          if (done.thread) state.activeThread = done.thread;
          state.lastChatPayload = null;
          if (state.activeChar?.id) loadQuickReplies(state.activeChar.id);
        } catch (err) {
          state.lastChatError = err.message || 'Falha ao continuar cena.';
          notify(state.lastChatError);
        } finally {
          state.chatStreaming = false;
          state.chatStreamText = '';
          render();
          scrollChatBottom();
        }
      };
    });
    hostEl.querySelectorAll('[data-kl-dislike]').forEach((b) => {
      b.onclick = async () => {
        try {
          await apiPost('record_rejection', { characterId: state.activeChar.id, reason: 'user_dislike' });
          notify('Feedback registrado para melhorar as respostas.');
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-del-msg]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await apiPost('delete_message', { characterId: state.activeChar.id, messageId: b.dataset.klDelMsg });
          if (res.thread) state.activeThread = res.thread;
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-toggle-chat-intro]').forEach((b) => { b.onclick = () => { state.chatIntroOpen = !state.chatIntroOpen; persistKlyraPrefs(); render(); }; });
    hostEl.querySelectorAll('[data-kl-chat-drawer]').forEach((b) => { b.onclick = () => { state.chatDrawerOpen = !state.chatDrawerOpen; state.chatToolsOpen = false; render(); }; });
    hostEl.querySelectorAll('[data-kl-chat-tools]').forEach((b) => { b.onclick = () => { state.chatToolsOpen = !state.chatToolsOpen; render(); }; });
    hostEl.querySelectorAll('[data-kl-toggle-memories]').forEach((b) => {
      b.onclick = () => {
        state.chatMemoriesOpen = !state.chatMemoriesOpen;
        state.chatToolsOpen = false;
        if (state.chatMemoriesOpen && state.activeChar?.id && state.memTab === 'forks') {
          loadForks(state.activeChar.id);
        }
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-mem-tab]').forEach((b) => {
      b.onclick = () => {
        state.memTab = b.dataset.klMemTab || 'facts';
        if (state.memTab === 'forks' && state.activeChar?.id) loadForks(state.activeChar.id);
        render();
      };
    });
    const saveNoteBtn = hostEl.querySelector('[data-kl-save-note]');
    if (saveNoteBtn) {
      saveNoteBtn.onclick = async () => {
        const authorsNote = String(hostEl.querySelector('#kl-authors-note')?.value || '').trim().slice(0, 500);
        try {
          const res = await apiPost('update_thread_settings', { characterId: state.activeChar.id, settings: { authorsNote } });
          if (res.thread) state.activeThread = res.thread;
          notify('Nota da cena aplicada!');
          render();
        } catch (err) { notify(err.message); }
      };
    }
    const genSummaryBtn = hostEl.querySelector('[data-kl-gen-summary]');
    if (genSummaryBtn) {
      genSummaryBtn.onclick = async () => {
        try {
          genSummaryBtn.disabled = true;
          genSummaryBtn.textContent = 'Resumindo...';
          const res = await apiPost('summarize_scene', { characterId: state.activeChar.id });
          if (res.thread) state.activeThread = res.thread;
          notify('Resumo atualizado!');
          render();
        } catch (err) { notify(err.message); genSummaryBtn.disabled = false; genSummaryBtn.textContent = 'Atualizar resumo'; }
      };
    }
    const runThreadSearch = async () => {
      const q = String(hostEl.querySelector('#kl-thread-search-input')?.value || '').trim();
      state.threadSearchQuery = q;
      if (!q || !state.activeChar) { state.threadSearchHits = []; render(); return; }
      try {
        const res = await apiPost('search_thread', { characterId: state.activeChar.id, query: q });
        state.threadSearchHits = res.hits || [];
        render();
      } catch (err) { notify(err.message); }
    };
    const tsBtn = hostEl.querySelector('[data-kl-run-thread-search]');
    if (tsBtn) tsBtn.onclick = runThreadSearch;
    const tsInput = hostEl.querySelector('#kl-thread-search-input');
    if (tsInput) tsInput.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); runThreadSearch(); } };
    hostEl.querySelectorAll('[data-kl-jump-msg]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.klJumpMsg;
        const msgs = state.activeThread?.messages || [];
        const idx = msgs.findIndex((m) => m.id === id);
        if (idx >= 0) {
          const needed = msgs.length - idx + 6;
          if (needed > (state.visibleMsgLimit || 40)) state.visibleMsgLimit = needed;
        }
        state.chatMemoriesOpen = false;
        render();
        requestAnimationFrame(() => {
          const target = hostEl?.querySelector(`[data-kl-msg-id="${id}"]`);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.add('kl-msg-highlight');
            setTimeout(() => target.classList.remove('kl-msg-highlight'), 1800);
          }
        });
      };
    });
    hostEl.querySelectorAll('[data-kl-switch-fork]').forEach((b) => {
      b.onclick = async () => {
        if (!state.activeChar) return;
        try {
          const res = await apiPost('switch_fork', { characterId: state.activeChar.id, forkId: b.dataset.klSwitchFork });
          if (res.thread) state.activeThread = res.thread;
          state.chatMemoriesOpen = false;
          state.visibleMsgLimit = 40;
          KUI()?.clearRenderCache?.();
          notify('Linha do tempo trocada!');
          render();
          scrollChatBottom();
          loadForks(state.activeChar.id);
        } catch (err) { notify(err.message); }
      };
    });
    const saveMem = hostEl.querySelector('[data-kl-save-memories]');
    if (saveMem) saveMem.onclick = async () => {
      const lines = (hostEl.querySelector('#kl-memories-text')?.value || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 12);
      try {
        const res = await apiPost('update_memories', { characterId: state.activeChar.id, memories: lines });
        state.activeThread = res.thread || state.activeThread;
        state.chatMemoriesOpen = false;
        notify('Memórias salvas.');
        render();
      } catch (err) { notify(err.message); }
    };
    const clearThread = hostEl.querySelector('[data-kl-clear-thread]');
    if (clearThread) clearThread.onclick = async () => {
      try {
        const res = await apiPost('clear_thread', { characterId: state.activeChar.id, carryoverMode: 'fresh' });
        state.activeThread = res.thread;
        state.chatDrawerOpen = false;
        state.visibleMsgLimit = 40;
        KUI()?.clearRenderCache?.();
        notify('Nova conversa iniciada.');
        render();
      } catch (err) { notify(err.message); }
    };
    const bgFileInput = hostEl.querySelector('#kl-bg-file');
    if (bgFileInput) bgFileInput.onchange = async () => {
      const file = bgFileInput.files?.[0];
      if (!file) return;
      if (file.size > 300 * 1024 * 1024) { notify('O fundo animado deve ter no máximo 300 MB.'); return; }
      try {
        state.uploadProgress = 0;
        render();
        const res = await uploadMediaStream(file, 'chat_bg', {
          onProgress: (pct) => {
            state.uploadProgress = pct;
            const bar = hostEl.querySelector('.kl-upload-fill');
            const lbl = hostEl.querySelector('.kl-upload-progress span');
            if (bar) bar.style.width = `${pct}%`;
            if (lbl) lbl.textContent = `${pct}%`;
          },
        });
        state.uploadProgress = null;
        const r = await apiPost('update_thread_settings', { characterId: state.activeChar.id, settings: { chatBackgroundUrl: res.url } });
        state.activeThread = r.thread || state.activeThread;
        notify(res.deduplicated ? 'Fundo reaproveitado via deduplicação!' : 'Fundo animado aplicado!');
        render();
      } catch (err) {
        state.uploadProgress = null;
        notify(err.message);
        render();
      }
    };
    const creativityInput = hostEl.querySelector('#kl-set-creativity');
    if (creativityInput) {
      creativityInput.oninput = () => {
        const lbl = creativityInput.closest('label')?.querySelector('span');
        if (lbl) lbl.textContent = `Criatividade (${Math.round(Number(creativityInput.value || 0.82) * 100)}%)`;
      };
    }
    hostEl.querySelectorAll('[data-kl-open-voice-creator]').forEach((b) => {
      b.onclick = () => {
        if (typeof root.NexusOpenVoiceCreator === 'function') {
          root.NexusOpenVoiceCreator({
            onSelectVoice: async (voice) => {
              if (!voice || !state.activeChar?.id) return;
              try {
                const patch = {
                  voiceProfileId: voice.id,
                  voiceBaseVoice: voice.baseVoice || 'Kore',
                  voiceStylePrompt: voice.stylePrompt || '',
                  voiceCueLabel: `Voz personalizada: ${voice.label}`,
                };
                const r = await apiPost('update_thread_settings', { characterId: state.activeChar.id, settings: patch });
                state.activeThread = r.thread || { ...(state.activeThread || {}), ...patch };
                notify(`Voz "${voice.label}" aplicada ao personagem!`);
                render();
              } catch (err) { notify(err.message); }
            },
          });
        } else {
          notify('Abra Criar Voz pelo menu principal.');
        }
      };
    });
    hostEl.querySelectorAll('[data-kl-auto-voice-photo]').forEach((b) => {
      b.onclick = async () => {
        if (!state.activeChar?.id) return;
        b.disabled = true;
        b.textContent = 'Analisando foto…';
        try {
          const det = await apiPost('detect_character_voice', {
            name: state.activeChar.name || '',
            description: `${state.activeChar.tagline || ''} ${state.activeChar.description || ''}`,
            imageUrl: state.activeChar.avatarUrl || '',
          });
          if (det?.voiceProfileId) {
            const patch = {
              voiceProfileId: det.voiceProfileId,
              voiceCueLabel: `${det.voiceLabel} · ${det.visualCue || 'Auto-detectada'}`,
            };
            const r = await apiPost('update_thread_settings', { characterId: state.activeChar.id, settings: patch });
            state.activeThread = r.thread || { ...(state.activeThread || {}), ...patch };
            notify(`Voz sugerida: ${det.voiceLabel}`);
            render();
          }
        } catch (err) {
          notify(err.message || 'Falha ao analisar foto.');
        } finally {
          b.disabled = false;
          b.textContent = 'Detectar pela foto';
        }
      };
    });
    const saveChatSet = hostEl.querySelector('[data-kl-save-chat-settings]');
    if (saveChatSet) saveChatSet.onclick = async () => {
      try {
        const activePersonaId = hostEl.querySelector('#kl-set-active-persona')?.value || '';
        const chosenPersona = (state.userSettings?.personas || []).find((p) => p.id === activePersonaId);
        const writingPreset = hostEl.querySelector('#kl-set-preset')?.value || 'balanced';
        const creativity = Number(hostEl.querySelector('#kl-set-creativity')?.value || 0.82);
        const scenarioId = hostEl.querySelector('#kl-set-scenario')?.value || 'default';
        const autoVoice = Boolean(hostEl.querySelector('#kl-set-autovoice')?.checked);
        const voiceProfileId = hostEl.querySelector('#kl-set-char-voice')?.value || state.activeThread?.voiceProfileId || 'velvet_formal';
        const chatBackgroundUrl = hostEl.querySelector('#kl-bg-url')?.value?.trim() || '';
        const fullscreen = Boolean(hostEl.querySelector('#kl-cust-full')?.checked);
        const chatCustomization = {
          ...(state.userSettings?.chatCustomization || {}),
          fullscreen,
        };
        const threadPatch = {
          writingPreset,
          creativity,
          scenarioId,
          autoVoice,
          voiceProfileId,
          chatBackgroundUrl,
          activePersonaId,
          ...(chosenPersona ? { userPersona: { name: chosenPersona.name, gender: chosenPersona.gender, bio: chosenPersona.traits } } : {}),
        };
        const r1 = await apiPost('update_thread_settings', { characterId: state.activeChar.id, settings: threadPatch });
        const r2 = await apiPost('update_user_settings', { settings: { chatCustomization } });
        state.activeThread = r1.thread || state.activeThread;
        state.userSettings = r2.userSettings || state.userSettings;
        state.chatDrawerOpen = false;
        notify('Ajustes da cena aplicados!');
        render();
      } catch (err) { notify(err.message); }
    };
    hostEl.querySelectorAll('[data-kl-scroll-chat]').forEach((b) => {
      b.onclick = () => {
        const box = hostEl.querySelector('.kl-chat-messages');
        if (!box) return;
        box.scrollTo({ top: b.dataset.klScrollChat === 'top' ? 0 : box.scrollHeight, behavior: 'smooth' });
      };
    });

    // Group Chat
    hostEl.querySelectorAll('[data-kl-open-group]').forEach((b) => { b.onclick = () => navigate('group', { id: b.dataset.klOpenGroup }); });
    hostEl.querySelectorAll('[data-kl-group-pick]').forEach((b) => {
      b.onclick = () => {
        state.groupNextCharId = b.dataset.klGroupPick || '';
        render();
      };
    });
    const grpNextBtn = hostEl.querySelector('[data-kl-group-next]');
    if (grpNextBtn) grpNextBtn.onclick = async () => {
      if (!state.activeGroup || state.groupSending) return;
      state.groupSending = true; render();
      try {
        const res = await apiPost('send_group_message', {
          groupId: state.activeGroup.id,
          nextOnly: true,
          nextCharacterId: state.groupNextCharId || '',
        });
        state.activeGroup = res.group;
      } catch (err) { notify(err.message); }
      finally { state.groupSending = false; render(); }
    };
    const createGrp = hostEl.querySelector('[data-kl-create-group]');
    if (createGrp) createGrp.onclick = async () => {
      const ids = Array.from(hostEl.querySelectorAll('input[name="kl-grp-char"]:checked')).map((el) => el.value);
      try {
        const res = await apiPost('create_group_thread', {
          title: hostEl.querySelector('#kl-grp-title')?.value || '',
          scenario: hostEl.querySelector('#kl-grp-scenario')?.value || '',
          characterIds: ids,
        });
        state.groupThreads = [res.group, ...state.groupThreads];
        state.modal = null;
        navigate('group', { id: res.group.id });
      } catch (err) { notify(err.message); }
    };
    const grpForm = hostEl.querySelector('[data-kl-group-form]');
    if (grpForm) grpForm.onsubmit = async (e) => {
      e.preventDefault();
      const text = hostEl.querySelector('#kl-group-input')?.value?.trim();
      if (!text || state.groupSending) return;
      state.groupSending = true; render();
      try {
        const res = await apiPost('send_group_message', {
          groupId: state.activeGroup.id,
          text,
          nextCharacterId: state.groupNextCharId || '',
        });
        state.activeGroup = res.group;
        state.groupDraft = '';
      } catch (err) { notify(err.message); }
      finally { state.groupSending = false; render(); }
    };

    // Create Hub & Import
    hostEl.querySelectorAll('[data-kl-hub]').forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.klHub;
        if (a === 'editor') navigate('editor', {});
        else if (a === 'story-new') { state.storyForm = { title: '', world: '', description: '', scenario: '', objectives: '', chapters: [{ title: 'Capítulo 1', content: '' }] }; navigate('story-editor'); }
        else if (a === 'lore-new') { state.loreForm = { title: '', world: '', description: '', entries: [{ title: '', keywords: [], content: '', priority: 100 }] }; navigate('lore-editor'); }
        else if (a === 'import') { state.importPreview = null; state.importError = ''; state.modal = { type: 'import' }; render(); }
      };
    });
    const importFile = hostEl.querySelector('#kl-import-file');
    if (importFile) importFile.onchange = async () => {
      const files = Array.from(importFile.files || []);
      if (!files.length) return;
      state.importError = '';
      state.importBatchItems = [];
      state.importPreview = null;
      try {
        const collected = [];
        for (const file of files) {
          if (file.name.toLowerCase().endsWith('.png')) {
            const parsed = KData().readPngCharaChunk(await file.arrayBuffer());
            if (parsed) collected.push(parsed);
          } else {
            const json = JSON.parse(await file.text());
            if (Array.isArray(json)) collected.push(...json);
            else if (Array.isArray(json?.characters)) collected.push(...json.characters);
            else if (json) collected.push(json);
          }
        }
        if (!collected.length) throw new Error('Nenhum cartão válido encontrado nos arquivos selecionados.');
        state.importBatchItems = collected;
        if (collected.length === 1) {
          const res = await apiPost('import_character', { card: collected[0], confirm: false });
          state.importPreview = res.preview;
        }
        render();
      } catch (err) { state.importError = err.message; render(); }
    };
    const confirmImport = hostEl.querySelector('[data-kl-confirm-import]');
    if (confirmImport) confirmImport.onclick = async () => {
      try {
        const res = await apiPost('import_character', { card: state.importPreview, confirm: true });
        state.modal = null; state.importPreview = null; state.importBatchItems = [];
        notify('Personagem importado!');
        await loadOverview();
        navigate('character', { id: res.character.id });
      } catch (err) { notify(err.message); }
    };
    const confirmBatchImport = hostEl.querySelector('[data-kl-confirm-batch-import]');
    if (confirmBatchImport) confirmBatchImport.onclick = async () => {
      try {
        const res = await apiPost('batch_import_characters', { items: state.importBatchItems, visibility: 'public' });
        state.modal = null; state.importBatchItems = []; state.importPreview = null;
        notify(`Importados ${res.importedCount || 0} (${res.skippedCount || 0} duplicados/ignorados).`);
        await loadOverview();
      } catch (err) { notify(err.message); }
    };

    // Videos 18+ TikTok Feed Events
    hostEl.querySelectorAll('[data-kl-v18-tab]').forEach((b) => {
      b.onclick = () => { state.videos18Tab = b.dataset.klV18Tab; loadRouteData('videos18'); };
    });
    hostEl.querySelectorAll('[data-kl-v18-open-publish]').forEach((b) => {
      b.onclick = () => {
        state.videos18PublishError = '';
        state.videos18PublishProgress = null;
        state.videos18PublishFile = null;
        state.videos18PublishForm = { title: '', caption: '', tags: '', url: '', mode: 'file', durationSec: 0 };
        state.modal = { type: 'publish-video18' };
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-v18-mode]').forEach((b) => {
      b.onclick = () => { state.videos18PublishForm.mode = b.dataset.klV18Mode; render(); };
    });
    const v18File = hostEl.querySelector('#kl-v18-file');
    if (v18File) v18File.onchange = async () => {
      const f = v18File.files?.[0];
      if (!f) return;
      state.videos18PublishError = '';
      if (f.size > 10 * 1024 * 1024 * 1024) {
        state.videos18PublishError = 'Vídeo excede o limite máximo de 10 GB.';
        render();
        return;
      }
      const dur = await getVideoDurationSec(f);
      if (dur > 1020.5) {
        state.videos18PublishError = `Vídeo com ${Math.round(dur)}s excede o limite de 17 minutos (1020s).`;
        render();
        return;
      }
      state.videos18PublishFile = f;
      state.videos18PublishForm.durationSec = dur;
      if (!state.videos18PublishForm.title) {
        state.videos18PublishForm.title = f.name.replace(/\.[^.]+$/, '').slice(0, 60);
      }
      render();
    };
    const v18Pub = hostEl.querySelector('[data-kl-v18-publish]');
    if (v18Pub) v18Pub.onclick = async () => {
      const pf = state.videos18PublishForm;
      pf.title = hostEl.querySelector('#kl-v18-title')?.value?.trim() || pf.title;
      pf.caption = hostEl.querySelector('#kl-v18-caption')?.value?.trim() || '';
      pf.tags = hostEl.querySelector('#kl-v18-tags')?.value?.trim() || '';
      if (!pf.title) { state.videos18PublishError = 'Informe um título.'; render(); return; }
      try {
        state.videos18PublishError = '';
        if (pf.mode === 'url') {
          const url = hostEl.querySelector('#kl-v18-url')?.value?.trim() || '';
          if (!/^https:\/\//i.test(url)) { state.videos18PublishError = 'Informe um link HTTPS válido.'; render(); return; }
          const res = await mediaPost('publish_video', {
            title: pf.title, caption: pf.caption, tags: pf.tags.split(',').map((s) => s.trim()).filter(Boolean), url,
          });
          notify(res.moderation?.status === 'pending_review' ? 'Vídeo enviado para revisão.' : 'Vídeo publicado!');
        } else {
          if (!state.videos18PublishFile) { state.videos18PublishError = 'Selecione um vídeo para enviar.'; render(); return; }
          state.videos18PublishProgress = 0;
          render();
          const up = await uploadMediaStream(state.videos18PublishFile, 'video_18', {
            durationSec: pf.durationSec,
            title: pf.title,
            caption: pf.caption,
            tags: pf.tags,
            onProgress: (pct) => {
              state.videos18PublishProgress = pct;
              const bar = hostEl.querySelector('.kl-upload-fill');
              const lbl = hostEl.querySelector('.kl-upload-progress span');
              if (bar) bar.style.width = `${pct}%`;
              if (lbl) lbl.textContent = `Enviando... ${pct}%`;
            },
          });
          await mediaPost('publish_video', {
            title: pf.title,
            caption: pf.caption,
            tags: pf.tags.split(',').map((s) => s.trim()).filter(Boolean),
            url: up.url,
            hash: up.hash,
            bytes: up.bytes,
            mime: up.mime,
            durationSec: pf.durationSec,
          });
          notify(up.deduplicated ? 'Vídeo publicado (arquivo deduplicado)!' : 'Vídeo publicado no feed 18+!');
        }
        state.modal = null;
        state.videos18PublishProgress = null;
        state.videos18PublishFile = null;
        loadRouteData('videos18');
      } catch (err) {
        state.videos18PublishProgress = null;
        state.videos18PublishError = err.message;
        render();
      }
    };
    hostEl.querySelectorAll('[data-kl-v18-toggle-play]').forEach((vid) => {
      vid.onclick = () => { if (vid.paused) vid.play().catch(() => {}); else vid.pause(); };
    });
    hostEl.querySelectorAll('[data-kl-v18-mute]').forEach((b) => {
      b.onclick = () => {
        state.videos18Muted = !state.videos18Muted;
        hostEl.querySelectorAll('.kl-v18-player').forEach((v) => { v.muted = state.videos18Muted; });
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-v18-like]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await mediaPost('toggle_video_like', { videoId: b.dataset.klV18Like });
          const target = state.videos18.find((x) => x.id === b.dataset.klV18Like);
          if (target) { target.likedByMe = res.liked; target.likes = res.likes; }
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-v18-save]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await mediaPost('toggle_video_save', { videoId: b.dataset.klV18Save });
          const target = state.videos18.find((x) => x.id === b.dataset.klV18Save);
          if (target) target.savedByMe = res.saved;
          notify(res.saved ? 'Vídeo salvo.' : 'Removido dos salvos.');
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-v18-comments]').forEach((b) => {
      b.onclick = async () => {
        const videoId = b.dataset.klV18Comments;
        state.videos18CommentsFor = videoId;
        try {
          const res = await mediaGet('video_comments', { videoId });
          state.videos18Comments = res.comments || [];
        } catch { state.videos18Comments = []; }
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-v18-close-comments]').forEach((b) => {
      b.onclick = (e) => { if (b.classList.contains('kl-sheet-backdrop') && e.target !== b) return; state.videos18CommentsFor = null; render(); };
    });
    const v18CommentForm = hostEl.querySelector('[data-kl-v18-comment-form]');
    if (v18CommentForm) v18CommentForm.onsubmit = async (e) => {
      e.preventDefault();
      const text = hostEl.querySelector('#kl-v18-comment-input')?.value?.trim();
      if (!text || !state.videos18CommentsFor) return;
      try {
        const res = await mediaPost('post_video_comment', { videoId: state.videos18CommentsFor, text });
        state.videos18Comments = res.comments || [];
        const target = state.videos18.find((x) => x.id === state.videos18CommentsFor);
        if (target) target.commentsCount = res.commentCount;
        render();
      } catch (err) { notify(err.message); }
    };
    hostEl.querySelectorAll('[data-kl-v18-del-comment]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await mediaPost('delete_video_comment', { videoId: state.videos18CommentsFor, commentId: b.dataset.klV18DelComment });
          state.videos18Comments = res.comments || [];
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-v18-delete]').forEach((b) => {
      b.onclick = async () => {
        try {
          await mediaPost('delete_video', { videoId: b.dataset.klV18Delete });
          notify('Vídeo movido para a lixeira (retenção de 30 dias).');
          loadRouteData('videos18');
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-v18-restore]').forEach((b) => {
      b.onclick = async () => {
        try {
          await mediaPost('restore_video', { videoId: b.dataset.klV18Restore });
          notify('Vídeo restaurado!');
          loadRouteData('videos18');
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-v18-report]').forEach((b) => {
      b.onclick = () => { state.modal = { type: 'report-video18', data: { videoId: b.dataset.klV18Report } }; render(); };
    });
    hostEl.querySelectorAll('[data-kl-v18-submit-report]').forEach((b) => {
      b.onclick = async () => {
        try {
          await mediaPost('report_video', {
            videoId: b.dataset.klV18SubmitReport,
            reason: hostEl.querySelector('#kl-v18-rep-reason')?.value || 'Outro',
            details: hostEl.querySelector('#kl-v18-rep-details')?.value || '',
          });
          state.modal = null;
          notify('Denúncia enviada para revisão humana.');
          render();
        } catch (err) { notify(err.message); }
      };
    });

    // Character Editor
    const syncEdFromDom = () => {
      const f = state.editorForm;
      const g = (id) => hostEl.querySelector(id);
      if (g('#kl-ed-name')) f.name = g('#kl-ed-name').value;
      if (g('#kl-ed-age')) f.age = g('#kl-ed-age').value;
      if (g('#kl-ed-gender')) f.gender = g('#kl-ed-gender').value;
      if (g('#kl-ed-category')) f.category = g('#kl-ed-category').value;
      if (g('#kl-ed-short')) f.shortDescription = g('#kl-ed-short').value;
      if (g('#kl-ed-bio')) f.bio = g('#kl-ed-bio').value;
      if (g('#kl-ed-persona')) f.persona = g('#kl-ed-persona').value;
      if (g('#kl-ed-scenario')) f.scenario = g('#kl-ed-scenario').value;
      if (g('#kl-ed-examples')) f.exampleDialogues = g('#kl-ed-examples').value;
      if (g('#kl-ed-avatar-url')) f.avatarUrl = g('#kl-ed-avatar-url').value;
      if (g('#kl-ed-model')) f.recommendedModel = g('#kl-ed-model').value;
      if (g('#kl-ed-vis')) f.visibility = g('#kl-ed-vis').value;
      if (g('#kl-ed-3rd')) f.thirdPersonEnabled = g('#kl-ed-3rd').checked;
      if (g('#kl-ed-orig')) f.originalityConfirmed = g('#kl-ed-orig').checked;
      hostEl.querySelectorAll('[data-kl-greeting-idx]').forEach((el) => {
        f.greetings[Number(el.dataset.klGreetingIdx)] = el.value;
      });
      saveEditorDraft();
    };
    hostEl.querySelectorAll('[data-kl-editor-tab]').forEach((b) => {
      b.onclick = () => { syncEdFromDom(); state.editorTab = b.dataset.klEditorTab; render(); };
    });
    const edAvatarFile = hostEl.querySelector('#kl-ed-avatar-file');
    if (edAvatarFile) edAvatarFile.onchange = async () => {
      syncEdFromDom();
      const file = edAvatarFile.files?.[0];
      if (!file) return;
      if (file.size > 77 * 1024 * 1024) { notify('A imagem deve ter no máximo 77 MB.'); return; }
      try {
        state.uploadProgress = 0;
        render();
        const res = await uploadMediaStream(file, 'photo', {
          onProgress: (pct) => {
            state.uploadProgress = pct;
            const bar = hostEl.querySelector('.kl-upload-fill');
            const lbl = hostEl.querySelector('.kl-upload-progress span');
            if (bar) bar.style.width = `${pct}%`;
            if (lbl) lbl.textContent = `${pct}%`;
          },
        });
        state.uploadProgress = null;
        state.editorForm.avatarUrl = res.url;
        saveEditorDraft();
        notify(res.deduplicated ? 'Imagem reaproveitada via deduplicação!' : 'Imagem enviada com sucesso!');
        render();
      } catch (err) {
        state.uploadProgress = null;
        if (file.size <= 2 * 1024 * 1024) {
          try { state.editorForm.avatarUrl = await readImageAsDataUrl(file, 2); render(); return; } catch {}
        }
        notify(err.message);
        render();
      }
    };
    hostEl.querySelectorAll('[data-kl-ed-preset]').forEach((b) => {
      b.onclick = () => { syncEdFromDom(); state.editorForm.avatarUrl = b.dataset.klEdPreset; render(); };
    });
    hostEl.querySelectorAll('[data-kl-ed-tag]').forEach((b) => {
      b.onclick = () => {
        syncEdFromDom();
        const t = b.dataset.klEdTag;
        state.editorForm.tags = state.editorForm.tags.includes(t) ? state.editorForm.tags.filter((x) => x !== t) : [...state.editorForm.tags, t].slice(0, 12);
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-ed-lore]').forEach((b) => {
      b.onclick = () => {
        syncEdFromDom();
        const id = b.dataset.klEdLore;
        const list = state.editorForm.lorebookIds || [];
        state.editorForm.lorebookIds = list.includes(id) ? list.filter((x) => x !== id) : (list.length < 3 ? [...list, id] : list);
        render();
      };
    });
    const addGr = hostEl.querySelector('[data-kl-add-greeting]');
    if (addGr) addGr.onclick = () => { syncEdFromDom(); if (state.editorForm.greetings.length < 20) state.editorForm.greetings.push(''); render(); };
    hostEl.querySelectorAll('[data-kl-rm-greeting]').forEach((b) => {
      b.onclick = () => { syncEdFromDom(); state.editorForm.greetings.splice(Number(b.dataset.klRmGreeting), 1); render(); };
    });
    hostEl.querySelectorAll('[data-kl-move-greeting]').forEach((b) => {
      b.onclick = () => {
        syncEdFromDom();
        const [idx, dir] = b.dataset.klMoveGreeting.split(':').map(Number);
        const target = idx + dir;
        const arr = state.editorForm.greetings;
        if (target < 0 || target >= arr.length) return;
        [arr[idx], arr[target]] = [arr[target], arr[idx]];
        render();
      };
    });
    hostEl.querySelectorAll('[data-kl-insert-var]').forEach((b) => {
      b.onclick = () => {
        syncEdFromDom();
        const first = hostEl.querySelector('[data-kl-greeting-idx="0"]');
        if (first) { first.value += ` ${b.dataset.klInsertVar}`; state.editorForm.greetings[0] = first.value; saveEditorDraft(); }
      };
    });
    hostEl.querySelectorAll('[data-kl-optimize]').forEach((b) => {
      b.onclick = async () => {
        syncEdFromDom();
        const kind = b.dataset.klOptimize;
        const src = kind === 'persona' ? state.editorForm.persona : state.editorForm.bio;
        try {
          notify('Otimizando texto com IA...');
          const res = await apiPost('optimize_bio', { kind, text: src, name: state.editorForm.name });
          state.editorOptimizePreview = { kind, text: res.optimizedText };
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-opt-close]').forEach((b) => { b.onclick = () => { state.editorOptimizePreview = null; render(); }; });
    const optApply = hostEl.querySelector('[data-kl-opt-apply]');
    if (optApply) optApply.onclick = () => {
      const p = state.editorOptimizePreview;
      if (p) state.editorForm[p.kind === 'persona' ? 'persona' : 'bio'] = p.text;
      state.editorOptimizePreview = null;
      saveEditorDraft();
      notify('Texto aplicado!');
      render();
    };
    const saveCharacter = async (asDraft) => {
      syncEdFromDom();
      const f = state.editorForm;
      if (!asDraft && !f.originalityConfirmed) { notify('Confirme o aviso de originalidade antes de publicar.'); return; }
      state.editorSaving = true; render();
      try {
        const res = await apiPost('save_character', {
          character: { ...f, greeting: f.greetings[0] || '', isDraft: asDraft, visibility: asDraft ? 'private' : f.visibility },
        });
        try { localStorage.removeItem(DRAFT_KEY); } catch {}
        notify(asDraft ? 'Rascunho salvo.' : 'Personagem publicado!');
        await loadOverview();
        navigate('character', { id: res.character.id });
      } catch (err) { notify(err.message); }
      finally { state.editorSaving = false; render(); }
    };
    const edForm = hostEl.querySelector('[data-kl-editor-form]');
    if (edForm) {
      edForm.oninput = syncEdFromDom;
      edForm.onsubmit = (e) => { e.preventDefault(); saveCharacter(false); };
    }
    const saveDraftBtn = hostEl.querySelector('[data-kl-save-draft]');
    if (saveDraftBtn) saveDraftBtn.onclick = () => saveCharacter(true);

    // Guide
    const guideSel = hostEl.querySelector('#kl-guide-select');
    if (guideSel) guideSel.onchange = () => { state.guideChapterIdx = Number(guideSel.value); render(); };
    hostEl.querySelectorAll('[data-kl-guide-step]').forEach((b) => {
      b.onclick = () => { state.guideChapterIdx = Math.max(0, Math.min(7, state.guideChapterIdx + Number(b.dataset.klGuideStep))); render(); };
    });
    hostEl.querySelectorAll('[data-kl-guide-check]').forEach((b) => {
      b.onchange = () => {
        state.guideChecklist[b.dataset.klGuideCheck] = b.checked;
        safeStorageSet(CHECKLIST_KEY, JSON.stringify(state.guideChecklist));
      };
    });
    const copyTpl = hostEl.querySelector('[data-kl-copy-template]');
    if (copyTpl) copyTpl.onclick = async () => {
      try { await navigator.clipboard.writeText(KData().COPYABLE_TEMPLATE); notify('Modelo copiado!'); }
      catch { notify('Copie manualmente no quadro abaixo.'); }
    };

    // Stories
    hostEl.querySelectorAll('[data-kl-new-story]').forEach((b) => {
      b.onclick = () => { state.storyForm = { title: '', world: '', description: '', scenario: '', objectives: '', chapters: [{ title: 'Capítulo 1', content: '' }] }; navigate('story-editor'); };
    });
    hostEl.querySelectorAll('[data-kl-edit-story]').forEach((b) => {
      b.onclick = () => {
        const s = state.stories.find((x) => x.id === b.dataset.klEditStory);
        if (s) { state.storyForm = JSON.parse(JSON.stringify(s)); navigate('story-editor'); }
      };
    });
    hostEl.querySelectorAll('[data-kl-del-story]').forEach((b) => {
      b.onclick = async () => {
        try { await apiPost('delete_story', { storyId: b.dataset.klDelStory }); notify('História removida.'); loadOverview(); }
        catch (err) { notify(err.message); }
      };
    });
    const addChap = hostEl.querySelector('[data-kl-add-chapter]');
    if (addChap) addChap.onclick = () => {
      state.storyForm.chapters = [...(state.storyForm.chapters || []), { title: `Capítulo ${(state.storyForm.chapters || []).length + 1}`, content: '' }];
      render();
    };
    const storyForm = hostEl.querySelector('[data-kl-story-form]');
    if (storyForm) storyForm.onsubmit = async (e) => {
      e.preventDefault();
      const chs = Array.from(hostEl.querySelectorAll('[data-kl-ch-title]')).map((el, i) => ({
        title: el.value,
        content: hostEl.querySelector(`[data-kl-ch-content="${i}"]`)?.value || '',
      }));
      try {
        await apiPost('save_story', {
          story: {
            id: state.storyForm?.id || undefined,
            title: hostEl.querySelector('#kl-st-title')?.value || '',
            world: hostEl.querySelector('#kl-st-world')?.value || '',
            description: hostEl.querySelector('#kl-st-desc')?.value || '',
            scenario: hostEl.querySelector('#kl-st-scen')?.value || '',
            objectives: hostEl.querySelector('#kl-st-obj')?.value || '',
            chapters: chs,
          },
        });
        notify('História salva!');
        await loadOverview();
        state.discoverTab = 'stories';
        navigate('discover');
      } catch (err) { notify(err.message); }
    };

    // Lorebooks
    hostEl.querySelectorAll('[data-kl-new-lore]').forEach((b) => {
      b.onclick = () => { state.loreForm = { title: '', world: '', description: '', entries: [{ title: '', keywords: [], content: '', priority: 100 }] }; navigate('lore-editor'); };
    });
    hostEl.querySelectorAll('[data-kl-edit-lore]').forEach((b) => {
      b.onclick = () => {
        const lb = state.lorebooks.find((x) => x.id === b.dataset.klEditLore);
        if (lb) { state.loreForm = JSON.parse(JSON.stringify(lb)); navigate('lore-editor'); }
      };
    });
    hostEl.querySelectorAll('[data-kl-del-lore]').forEach((b) => {
      b.onclick = async () => {
        try { await apiPost('delete_lorebook', { lorebookId: b.dataset.klDelLore }); notify('Lorebook removido.'); loadOverview(); }
        catch (err) { notify(err.message); }
      };
    });
    const addLe = hostEl.querySelector('[data-kl-add-lore-entry]');
    if (addLe) addLe.onclick = () => {
      state.loreForm.entries = [...(state.loreForm.entries || []), { title: '', keywords: [], content: '', priority: 100 }];
      render();
    };
    const loreTest = hostEl.querySelector('#kl-lore-test');
    if (loreTest) loreTest.oninput = () => { state.loreTestText = loreTest.value; render(); };
    const loreForm = hostEl.querySelector('[data-kl-lore-form]');
    if (loreForm) loreForm.onsubmit = async (e) => {
      e.preventDefault();
      const entries = Array.from(hostEl.querySelectorAll('[data-kl-le-title]')).map((el, i) => ({
        title: el.value,
        keywords: (hostEl.querySelector(`[data-kl-le-kw="${i}"]`)?.value || '').split(',').map((s) => s.trim()).filter(Boolean),
        content: hostEl.querySelector(`[data-kl-le-content="${i}"]`)?.value || '',
      }));
      try {
        await apiPost('save_lorebook', {
          lorebook: {
            id: state.loreForm?.id || undefined,
            title: hostEl.querySelector('#kl-lb-title')?.value || '',
            world: hostEl.querySelector('#kl-lb-world')?.value || '',
            description: hostEl.querySelector('#kl-lb-desc')?.value || '',
            entries,
          },
        });
        notify('Lorebook salvo!');
        await loadOverview();
        state.discoverTab = 'lorebooks';
        navigate('discover');
      } catch (err) { notify(err.message); }
    };

    // User profile, Settings & Personal Info
    hostEl.querySelectorAll('[data-kl-up-tab]').forEach((b) => { b.onclick = () => { state.userProfileTab = b.dataset.klUpTab; render(); }; });
    const upSearch = hostEl.querySelector('#kl-up-search');
    if (upSearch) upSearch.oninput = () => { state.userProfileSearch = upSearch.value; render(); };
    hostEl.querySelectorAll('[data-kl-setting-toggle]').forEach((b) => {
      b.onclick = async () => {
        const key = b.dataset.klSettingToggle;
        const cur = state.userSettings || {};
        const nextVal = !(key === 'enterToSend' || key === 'nexusEmotionLearning' || key === 'neroEmotionLearning' ? cur[key] !== false : Boolean(cur[key]));
        const patch = (key === 'nexusEmotionLearning' || key === 'neroEmotionLearning')
          ? { neroEmotionLearning: nextVal, nexusEmotionLearning: nextVal }
          : { [key]: nextVal };
        state.userSettings = { ...cur, ...patch };
        render();
        try {
          const res = await apiPost('update_settings', patch);
          if (res.settings) state.userSettings = res.settings;
          persistKlyraPrefs(true);
          if (key === 'pureMode' || key === 'parentalControl') await loadOverview();
          else render();
        } catch (err) { notify(err.message); }
      };
    });
    const pName = hostEl.querySelector('#kl-pinfo-name');
    if (pName) {
      pName.oninput = () => {
        const cnt = hostEl.querySelector('#kl-pinfo-count');
        if (cnt) cnt.textContent = `${pName.value.length}/25`;
      };
    }
    hostEl.querySelectorAll('[data-kl-pick-gender]').forEach((b) => {
      b.onclick = () => {
        hostEl.querySelectorAll('[data-kl-pick-gender]').forEach((x) => x.classList.remove('is-active'));
        b.classList.add('is-active');
        const h = hostEl.querySelector('#kl-pinfo-gender-val');
        if (h) h.value = b.dataset.klPickGender;
      };
    });
    const pAvaFile = hostEl.querySelector('#kl-pinfo-ava-file');
    if (pAvaFile) {
      pAvaFile.onchange = () => {
        const f = pAvaFile.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = String(reader.result || '');
          if (!dataUrl.startsWith('data:image/')) return;
          state.userSettings = { ...(state.userSettings || {}), avatarUrl: dataUrl };
          render();
        };
        reader.readAsDataURL(f);
      };
    }
    const pForm = hostEl.querySelector('[data-kl-pinfo-form]');
    if (pForm) {
      pForm.onsubmit = async (e) => {
        e.preventDefault();
        const displayName = String(hostEl.querySelector('#kl-pinfo-name')?.value || '').trim().slice(0, 25);
        const gender = String(hostEl.querySelector('#kl-pinfo-gender-val')?.value || '');
        const publicGender = Boolean(hostEl.querySelector('#kl-pinfo-pub-gender')?.checked);
        const birthDate = String(hostEl.querySelector('#kl-pinfo-birth')?.value || '');
        const bio = String(hostEl.querySelector('#kl-pinfo-bio')?.value || '');
        const avatarUrl = state.userSettings?.avatarUrl || '';
        try {
          const res = await apiPost('update_settings', { displayName, gender, publicGender, birthDate, bio, avatarUrl });
          if (res.settings) state.userSettings = res.settings;
          persistKlyraPrefs(true);
          notify('Informações salvas!');
          navigate('profile');
        } catch (err) { notify(err.message); }
      };
    }
    const ageEditForm = hostEl.querySelector('[data-kl-age-edit-form]');
    if (ageEditForm) {
      ageEditForm.onsubmit = async (e) => {
        e.preventDefault();
        const birthDate = String(hostEl.querySelector('#kl-age-edit-birth')?.value || '').trim();
        const acceptedTerms = Boolean(hostEl.querySelector('#kl-age-edit-terms')?.checked);
        if (!birthDate) { notify('Informe sua data de nascimento.'); return; }
        if (!acceptedTerms) { notify('Confirme a política de conteúdo para salvar.'); return; }
        try {
          const res = await apiPost('verify_age', {
            birthDate,
            preferredCategories: state.userSettings?.preferredCategories || [],
            acceptedTerms: true,
          });
          if (res.settings) state.userSettings = res.settings;
          if (!res.isAdult) state.includeNsfw = false;
          persistKlyraPrefs(true);
          state.modal = null;
          notify(res.isAdult ? 'Verificação +18 confirmada!' : 'Conta mantida no modo seguro (SFW).');
          await loadOverview(false);
        } catch (err) { notify(err.message); }
      };
    }
    const doClearChats = hostEl.querySelector('[data-kl-do-clear-chats]');
    if (doClearChats) doClearChats.onclick = async () => {
      try { await apiPost('clear_recent_chats', { confirm: true }); state.modal = null; notify('Conversas limpas.'); loadOverview(); }
      catch (err) { notify(err.message); }
    };
    const doDelAcc = hostEl.querySelector('[data-kl-do-delete-account]');
    if (doDelAcc) doDelAcc.onclick = async () => {
      try { await apiPost('delete_account_klyra', { confirm: true }); state.modal = null; notify('Dados do KlyraTalk apagados.'); loadOverview(); }
      catch (err) { notify(err.message); }
    };

    // Studios
    hostEl.querySelectorAll('[data-kl-studio-tab]').forEach((b) => {
      b.onclick = () => {
        const inp = hostEl.querySelector('#kl-studio-prompt');
        if (inp) { if (state.studioTab === 'positive') state.studioPromptPos = inp.value; else state.studioPromptNeg = inp.value; }
        state.studioTab = b.dataset.klStudioTab;
        render();
      };
    });
    const studioRun = hostEl.querySelector('[data-kl-studio-run]');
    if (studioRun) studioRun.onclick = async () => {
      try {
        await apiPost(studioRun.dataset.klStudioRun === 'image' ? 'generate_image_safe' : 'generate_video_safe', {
          prompt: state.studioPromptPos, negativePrompt: state.studioPromptNeg,
        });
      } catch (err) { state.studioStatusMsg = err.message; render(); }
    };

    // Notifications
    const readAll = hostEl.querySelector('[data-kl-read-all]');
    if (readAll) readAll.onclick = async () => {
      try { await apiPost('mark_all_notifications_read'); state.unreadNotifications = 0; state.notifications.forEach((n) => { n.read = true; }); render(); }
      catch (err) { notify(err.message); }
    };
    hostEl.querySelectorAll('[data-kl-read-notif]').forEach((b) => {
      b.onclick = async () => {
        try { await apiPost('mark_notification_read', { notificationId: b.dataset.klReadNotif }); } catch {}
        navigate(b.dataset.klNotifRoute || 'discover');
      };
    });

    // Events Admin
    hostEl.querySelectorAll('[data-kl-new-event]').forEach((b) => {
      b.onclick = () => { state.eventForm = { title: '', description: '', ctaLabel: 'Ver evento', status: 'active' }; state.modal = { type: 'event-editor' }; render(); };
    });
    hostEl.querySelectorAll('[data-kl-edit-event]').forEach((b) => {
      b.onclick = () => {
        const ev = state.events.find((e) => e.id === b.dataset.klEditEvent);
        if (ev) { state.eventForm = { ...ev }; state.modal = { type: 'event-editor' }; render(); }
      };
    });
    const saveEv = hostEl.querySelector('[data-kl-save-event]');
    if (saveEv) saveEv.onclick = async () => {
      try {
        const res = await apiPost('save_event', {
          event: {
            id: state.eventForm?.id,
            title: hostEl.querySelector('#kl-ev-title')?.value || '',
            description: hostEl.querySelector('#kl-ev-desc')?.value || '',
            ctaLabel: hostEl.querySelector('#kl-ev-cta')?.value || 'Ver evento',
          },
        });
        state.events = res.events || state.events;
        state.modal = null;
        notify('Evento salvo.');
        render();
      } catch (err) { notify(err.message); }
    };
    hostEl.querySelectorAll('[data-kl-del-event]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await apiPost('delete_event', { eventId: b.dataset.klDelEvent });
          state.events = res.events || [];
          notify('Evento excluído.');
          render();
        } catch (err) { notify(err.message); }
      };
    });

    // Global Rules Admin
    const ruleForm = hostEl.querySelector('[data-kl-rule-form]');
    if (ruleForm) ruleForm.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiPost('save_global_rule', {
          rule: {
            id: state.editingRuleId || undefined,
            title: hostEl.querySelector('#kl-rule-title')?.value || '',
            directive: hostEl.querySelector('#kl-rule-dir')?.value || '',
            priority: 100,
            enabled: true,
          },
        });
        state.globalRules = res.globalRules || [];
        state.editingRuleId = null;
        state.ruleForm = { title: '', priority: 100, directive: '', enabled: true };
        notify('Regra salva.');
        render();
      } catch (err) { notify(err.message); }
    };
    hostEl.querySelectorAll('[data-kl-toggle-rule]').forEach((b) => {
      b.onclick = async () => {
        const r = state.globalRules.find((x) => x.id === b.dataset.klToggleRule);
        if (!r) return;
        try {
          const res = await apiPost('toggle_global_rule', { ruleId: r.id, enabled: !r.enabled });
          state.globalRules = res.globalRules || [];
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-del-rule]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await apiPost('delete_global_rule', { ruleId: b.dataset.klDelRule });
          state.globalRules = res.globalRules || [];
          render();
        } catch (err) { notify(err.message); }
      };
    });
    hostEl.querySelectorAll('[data-kl-open-persistence-audit]').forEach((b) => {
      b.onclick = () => {
        if (root.NerviyPersistenceUi?.openModal) {
          root.NerviyPersistenceUi.openModal();
        } else {
          notify('Abra o painel Persistência no System Manager.');
        }
      };
    });
  }

  function restoreFromHash() {
    const h = String(window.location.hash || '');
    const m = /^#klyra\/([a-z-]+)(?:\/([^/?#]+))?/.exec(h);
    if (m) {
      state.route = m[1];
      state.routeParams = m[2] ? { id: decodeURIComponent(m[2]) } : {};
    }
  }

  function mount(container, ctx = {}) {
    if (!container) return;
    hostEl = container;
    hostCtx = ctx;
    if (!flushListenersBound && typeof window !== 'undefined') {
      flushListenersBound = true;
      window.addEventListener('pagehide', () => persistKlyraPrefs(true));
      window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !hostEl || !hostEl.offsetParent) return;
        let closed = false;
        if (state.modal) { state.modal = null; state.importPreview = null; state.importError = ''; closed = true; }
        if (state.personaModalOpen) { state.personaModalOpen = false; closed = true; }
        if (state.voiceCreatorOpen) { state.voiceCreatorOpen = false; closed = true; }
        if (state.editModal) { state.editModal = null; closed = true; }
        if (state.chatMemoriesOpen) { state.chatMemoriesOpen = false; closed = true; }
        if (state.chatDrawerOpen) { state.chatDrawerOpen = false; closed = true; }
        if (state.chatToolsOpen) { state.chatToolsOpen = false; closed = true; }
        if (closed) {
          e.preventDefault();
          render();
        }
      });
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') persistKlyraPrefs(true);
        });
      }
    }
    restoreFromHash();
    render();
    loadOverview().then(() => {
      if (state.route && state.route !== 'discover') {
        loadRouteData(state.route, state.routeParams);
      }
    });
  }

  root.KlyraTalkPersist = {
    getPrefsSnapshot: () => buildPrefsSnapshot(),
    getUserSettings: () => ({ ...(state.userSettings || {}) }),
    forceSync: () => persistKlyraPrefs(true),
    applyBackup: async (klyraWorkspace) => {
      if (!klyraWorkspace || typeof klyraWorkspace !== 'object') return false;
      applyRestoredPrefs(klyraWorkspace);
      persistKlyraPrefs(true);
      if (klyraWorkspace.userSettingsSnapshot) {
        try {
          const res = await apiPost('update_settings', klyraWorkspace.userSettingsSnapshot);
          if (res?.settings) state.userSettings = res.settings;
        } catch {}
      }
      if (hostEl) render();
      return true;
    },
  };

  root.NexusKlyraTalk = { mount };
}(typeof window !== 'undefined' ? window : globalThis));
