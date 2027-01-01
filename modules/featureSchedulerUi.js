(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.NexusFeatureScheduler = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const DEFAULT_CATALOG = [
    { id: 'feature:central', kind: 'feature', category: 'sistema', target: 'central', label: 'Central NEXUS · Telemetria', desc: 'Painel inicial com status real do servidor, latência e atalhos rápidos para todos os módulos.' },
    { id: 'feature:chat', kind: 'feature', category: 'chat', target: 'chat', label: 'Chat Neural Multiagente', desc: 'Conversa principal com NERO e demais IAs, voz sincronizada e histórico salvo na nuvem.' },
    { id: 'feature:klyra', kind: 'feature', category: 'social', target: 'klyra', label: 'KlyraTalk (Personagens IA)', desc: 'Salas e personagens conversacionais com galeria, voz e regras globais aplicadas.' },
    { id: 'feature:flock', kind: 'feature', category: 'social', target: 'flock', label: 'FLOCK Rede Social & Loja VEYRA', desc: 'Feed social, perfis personalizados, comunidades e cosméticos da economia virtual VEYRA.' },
    { id: 'feature:music', kind: 'feature', category: 'social', target: 'music', label: 'Hub Musical · SoundCloud', desc: 'Player de música integrado com playlists, busca e atividade musical compartilhável.' },
    { id: 'feature:vision', kind: 'feature', category: 'voz', target: 'vision', label: 'OLHO Câmera & Visão de Tela', desc: 'Análise visual por câmera ou captura de tela com leitura rápida e resposta no chat.' },
    { id: 'feature:solar', kind: 'feature', category: 'lab3d', target: 'solar', label: 'Sistema Solar, Galáxia & Universo 3D', desc: 'Exploração espacial interativa em 3D com órbitas reais e escala astronômica.' },
    { id: 'feature:maps', kind: 'feature', category: 'lab3d', target: 'maps', label: 'Google Maps Platform', desc: 'Mapa vetorial interativo para busca de locais, coordenadas e planejamento de rotas.' },
    { id: 'feature:earth-live', kind: 'feature', category: 'lab3d', target: 'earth-live', label: 'Terra ao Vivo 3D & MAHORAGA', desc: 'Globo 3D em tempo real com rotas submarinas, diagnóstico e simulação de reparos.' },
    { id: 'feature:blender-studio', kind: 'feature', category: 'lab3d', target: 'blender-studio', label: 'Blender Studio 3D Ultra', desc: 'Estúdio 3D com preview ao vivo e exportação de cenas/scripts para Blender.' },
    { id: 'feature:mine-pc', kind: 'feature', category: 'lab3d', target: 'mine-pc', label: 'Mine PC Cockpit 3D', desc: 'Cockpit 3D interativo para comandos rápidos e ambiente estilo desktop futurista.' },
    { id: 'feature:projects', kind: 'feature', category: 'sistema', target: 'projects', label: 'Projetos & Memória IA', desc: 'Organização de projetos ativos e memórias salvas por conta para dar contexto ao chat.' },
    { id: 'feature:missions', kind: 'feature', category: 'sistema', target: 'missions', label: 'Missões & Recompensas', desc: 'Metas e tarefas internas que recompensam contas com créditos virtuais VEYRA.' },
    { id: 'feature:skills', kind: 'feature', category: 'voz', target: 'skills', label: 'Central de Skills (18+5)', desc: 'Coleção de ferramentas e atalhos especializados para programação, mídia e produtividade.' },
    { id: 'feature:leaderboard', kind: 'feature', category: 'social', target: 'leaderboard', label: 'Ranking Econômico VEYRA', desc: 'Classificação global e regional dos membros que optaram por exibir o perfil.' },
  ];

  const CATEGORY_META = [
    { id: 'all', label: 'Todas' },
    { id: 'chat', label: 'Chat & IAs' },
    { id: 'voz', label: 'Voz & Criação' },
    { id: 'social', label: 'Social & Mídia' },
    { id: 'lab3d', label: 'Lab 3D & Mapas' },
    { id: 'sistema', label: 'Sistema & Regras' },
    { id: 'adult18', label: 'Contas 18+' },
  ];

  const TARGET_CATEGORY_MAP = {
    central: 'sistema',
    projects: 'sistema',
    missions: 'sistema',
    chat: 'chat',
    vision: 'voz',
    skills: 'voz',
    klyra: 'social',
    flock: 'social',
    music: 'social',
    leaderboard: 'social',
    solar: 'lab3d',
    maps: 'lab3d',
    'earth-live': 'lab3d',
    'blender-studio': 'lab3d',
    'mine-pc': 'lab3d',
  };

  let scheduleState = {
    catalog: [...DEFAULT_CATALOG],
    items: {},
    statuses: {},
    extraAiEntries: [],
    serverOffsetMs: 0,
    isCreator: false,
    updatedAt: 0,
  };

  let uiCategory = 'all';
  let uiQuery = '';
  let adultUsersCache = [];
  let adultUsersLoaded = false;
  let adultUsersLoading = false;
  let adultUsersError = '';
  let tickerId = null;
  let lastLockSnapshot = {};
  const mountedContainers = new Set();
  let mountCtx = null;
  const unlockListeners = new Set();

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  function inferCategory(entry) {
    if (entry.category) return entry.category;
    if (entry.kind === 'ai') return 'chat';
    return TARGET_CATEGORY_MAP[entry.target] || 'sistema';
  }

  function inferDescription(entry) {
    if (entry.desc) return entry.desc;
    const base = DEFAULT_CATALOG.find((c) => c.id === entry.id);
    if (base?.desc) return base.desc;
    if (entry.kind === 'ai') {
      return 'Controla se este modelo de IA aparece liberado para usuários comuns ou apenas para você.';
    }
    return 'Define se este recurso está aberto para todos, em desenvolvimento ou com data agendada.';
  }

  function injectSchedulerStyles() {
    if (typeof document === 'undefined' || document.getElementById('nexusReleaseSchedulerStyles')) return;
    const style = document.createElement('style');
    style.id = 'nexusReleaseSchedulerStyles';
    style.textContent = `
      .nrs-shell {
        width: 100%;
        max-width: 1060px;
        margin: 0 auto;
        color: #f1f5f9;
        font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
      }
      .nrs-header {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 18px;
        flex-wrap: wrap;
        padding-bottom: 18px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.14);
        margin-bottom: 18px;
      }
      .nrs-eyebrow {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #38bdf8;
        margin: 0 0 6px;
      }
      .nrs-title {
        font-size: clamp(20px, 2.5vw, 26px);
        font-weight: 700;
        letter-spacing: -0.02em;
        margin: 0 0 6px;
        color: #f8fafc;
      }
      .nrs-subtitle {
        font-size: 13.5px;
        color: #94a3b8;
        margin: 0;
        max-width: 64ch;
        line-height: 1.5;
      }
      .nrs-summary {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 11.5px;
        font-variant-numeric: tabular-nums;
      }
      .nrs-kpi {
        padding: 6px 10px;
        border-radius: 8px;
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.16);
        color: #cbd5e1;
      }
      .nrs-kpi strong { color: #f8fafc; }
      .nrs-kpi.ok strong { color: #4ade80; }
      .nrs-kpi.dev strong { color: #f472b6; }
      .nrs-kpi.sched strong { color: #38bdf8; }
      .nrs-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        margin-bottom: 18px;
      }
      .nrs-filter-group {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 4px;
        background: rgba(8, 15, 28, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 12px;
        overflow-x: auto;
        max-width: 100%;
      }
      .nrs-tab {
        border: none;
        background: transparent;
        color: #94a3b8;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 500;
        padding: 7px 12px;
        border-radius: 8px;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        min-height: 36px;
        transition: background 150ms ease, color 150ms ease;
      }
      .nrs-tab:hover { color: #f8fafc; }
      .nrs-tab.active {
        background: linear-gradient(135deg, rgba(0, 245, 255, 0.18), rgba(255, 77, 240, 0.16));
        color: #f8fafc;
        font-weight: 600;
        box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.35);
      }
      .nrs-search-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: 1 1 230px;
        max-width: 340px;
      }
      .nrs-input {
        width: 100%;
        min-height: 40px;
        background: #0a1220;
        color: #f1f5f9;
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 9px;
        padding: 0 12px;
        font-family: inherit;
        font-size: 13px;
        outline: none;
        transition: border-color 150ms ease;
      }
      .nrs-input:focus { border-color: #38bdf8; }
      .nrs-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      .nrs-card {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px;
        border-radius: 14px;
        background: rgba(11, 19, 34, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.16);
        transition: border-color 160ms ease, background 160ms ease;
      }
      .nrs-card:hover { border-color: rgba(56, 189, 248, 0.36); }
      .nrs-card.is-dev {
        border-color: rgba(244, 114, 182, 0.36);
        background: linear-gradient(155deg, rgba(16, 22, 42, 0.94), rgba(38, 14, 42, 0.42));
      }
      .nrs-card.is-sched {
        border-color: rgba(56, 189, 248, 0.4);
        background: linear-gradient(155deg, rgba(10, 24, 44, 0.94), rgba(14, 42, 68, 0.42));
      }
      .nrs-card-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
      }
      .nrs-card-title {
        font-size: 14.5px;
        font-weight: 600;
        color: #f8fafc;
        line-height: 1.3;
      }
      .nrs-card-desc {
        font-size: 12.5px;
        color: #94a3b8;
        line-height: 1.45;
        margin: 4px 0 0;
      }
      .nrs-status-text {
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .nrs-status-text.ok { color: #4ade80; }
      .nrs-status-text.dev { color: #f472b6; }
      .nrs-status-text.sched { color: #38bdf8; }
      .nrs-seg {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 4px;
        padding: 4px;
        border-radius: 10px;
        background: rgba(4, 10, 20, 0.86);
        border: 1px solid rgba(148, 163, 184, 0.14);
      }
      .nrs-seg-btn {
        min-height: 36px;
        border: none;
        border-radius: 7px;
        background: transparent;
        color: #94a3b8;
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        padding: 0 6px;
        white-space: nowrap;
        transition: background 140ms ease, color 140ms ease;
      }
      .nrs-seg-btn:hover { color: #f8fafc; }
      .nrs-seg-btn.active.ok {
        background: rgba(34, 197, 94, 0.2);
        color: #86efac;
        box-shadow: inset 0 0 0 1px rgba(74, 222, 128, 0.45);
      }
      .nrs-seg-btn.active.dev {
        background: linear-gradient(135deg, rgba(0, 245, 255, 0.18), rgba(255, 77, 240, 0.22));
        color: #f9a8d4;
        box-shadow: inset 0 0 0 1px rgba(244, 114, 182, 0.5);
      }
      .nrs-seg-btn.active.sched {
        background: rgba(56, 189, 248, 0.2);
        color: #bae6fd;
        box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.45);
      }
      .nrs-extra-panel {
        display: flex;
        flex-direction: column;
        gap: 9px;
        padding-top: 8px;
        border-top: 1px dashed rgba(148, 163, 184, 0.16);
      }
      .nrs-extra-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 8px;
        align-items: end;
      }
      .nrs-field label {
        display: block;
        font-size: 11px;
        color: #94a3b8;
        margin-bottom: 4px;
      }
      .nrs-quick-row {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .nrs-quick-btn {
        background: transparent;
        border: 1px solid rgba(148, 163, 184, 0.2);
        color: #94a3b8;
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 11px;
        padding: 4px 9px;
        min-height: 28px;
        border-radius: 6px;
        cursor: pointer;
        white-space: nowrap;
      }
      .nrs-quick-btn:hover { color: #f8fafc; border-color: #38bdf8; }
      .nrs-btn-primary {
        min-height: 40px;
        padding: 0 16px;
        border: none;
        border-radius: 9px;
        background: linear-gradient(135deg, #22d3ee, #e879f9);
        color: #041019;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .nrs-btn-primary:disabled { opacity: 0.55; cursor: not-allowed; }
      .nrs-btn-ghost {
        min-height: 40px;
        padding: 0 14px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        border-radius: 9px;
        background: transparent;
        color: #cbd5e1;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }
      .nrs-btn-ghost:hover { border-color: rgba(56, 189, 248, 0.55); color: #fff; }
      .nrs-adult-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .nrs-adult-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        padding: 14px 16px;
        border-radius: 12px;
        background: rgba(11, 19, 34, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.16);
      }
      .nrs-adult-info strong { display: block; font-size: 14px; color: #f8fafc; }
      .nrs-adult-info span { display: block; font-size: 12px; color: #94a3b8; margin-top: 2px; }
      .nrs-adult-note {
        padding: 12px 14px;
        border-radius: 10px;
        background: rgba(244, 114, 182, 0.08);
        border: 1px solid rgba(244, 114, 182, 0.28);
        font-size: 12.5px;
        color: #fbcfe8;
        line-height: 1.5;
        margin-bottom: 14px;
      }
      .nrs-empty {
        padding: 36px 16px;
        text-align: center;
        font-size: 13.5px;
        color: #94a3b8;
        grid-column: 1 / -1;
      }
      @media (max-width: 820px) {
        .nrs-grid { grid-template-columns: 1fr; }
      }
      @media (max-width: 520px) {
        .nrs-seg-btn { font-size: 11px; min-height: 40px; }
        .nrs-extra-row { grid-template-columns: 1fr; }
        .nrs-btn-primary { width: 100%; }
      }
    `;
    document.head.appendChild(style);
  }

  function getAdjustedNow() {
    return Date.now() + Number(scheduleState.serverOffsetMs || 0);
  }

  function formatCountdown(ms) {
    const clean = Math.max(0, Math.floor(Number(ms || 0) / 1000));
    const days = Math.floor(clean / 86400);
    const hrs = Math.floor((clean % 86400) / 3600);
    const mins = Math.floor((clean % 3600) / 60);
    const secs = clean % 60;
    const hh = String(hrs).padStart(2, '0');
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    return days > 0 ? `${days}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
  }

  function registerExtraAis(models = []) {
    const list = Array.isArray(models) ? models : [];
    const seen = new Set(scheduleState.catalog.map((c) => c.id));
    const extras = [];
    for (const m of list) {
      const idVal = String(m?.id || '').trim();
      if (!idVal) continue;
      const schedId = idVal.startsWith('ai:') ? idVal : `ai:${idVal}`;
      if (seen.has(schedId)) continue;
      seen.add(schedId);
      extras.push({
        id: schedId,
        kind: 'ai',
        category: 'chat',
        target: idVal,
        label: `IA · ${m.label || m.name || idVal}`,
        desc: 'Controla se esta IA pode ser selecionada no chat pelos usuários comuns ou fica exclusiva para você.',
      });
    }
    scheduleState.extraAiEntries = extras;
  }

  function getCombinedCatalog() {
    const base = Array.isArray(scheduleState.catalog) && scheduleState.catalog.length
      ? scheduleState.catalog
      : DEFAULT_CATALOG;
    const combined = [...base, ...(scheduleState.extraAiEntries || [])];
    const seen = new Set(combined.map((c) => c.id));
    for (const key of Object.keys(scheduleState.items || {})) {
      if (!seen.has(key)) {
        combined.push({
          id: key,
          kind: key.startsWith('ai:') ? 'ai' : 'feature',
          category: key.startsWith('ai:') ? 'chat' : (TARGET_CATEGORY_MAP[key.replace(/^feature:/, '')] || 'sistema'),
          target: key.replace(/^(ai:|feature:)/, ''),
          label: key,
        });
      }
    }
    return combined;
  }

  function evaluateClientAccess(itemId, isCreator = scheduleState.isCreator, now = getAdjustedNow()) {
    const rule = scheduleState.items?.[itemId] || null;
    if (!rule || rule.state === 'available') {
      return { allowed: true, state: 'available', creatorBypass: false, releaseAt: null, remainingMs: 0, note: '' };
    }
    if (rule.state === 'in_dev') {
      return {
        allowed: Boolean(isCreator),
        state: 'in_dev',
        creatorBypass: Boolean(isCreator),
        releaseAt: null,
        remainingMs: 0,
        note: rule.note || 'Estamos finalizando este recurso com calma antes de liberar para todos.',
      };
    }
    if (rule.state === 'countdown') {
      const targetTs = Number(rule.releaseAt || 0);
      const remainingMs = Math.max(0, targetTs - now);
      if (remainingMs <= 0) {
        return {
          allowed: true,
          state: 'unlocked',
          justUnlocked: true,
          creatorBypass: false,
          releaseAt: targetTs,
          remainingMs: 0,
          note: rule.note || '',
        };
      }
      return {
        allowed: Boolean(isCreator),
        state: 'countdown',
        creatorBypass: Boolean(isCreator),
        releaseAt: targetTs,
        remainingMs,
        note: rule.note || 'Lançamento programado pelo Criador.',
      };
    }
    return { allowed: true, state: 'available', creatorBypass: false, releaseAt: null, remainingMs: 0, note: '' };
  }

  function onUnlockTransition(cb) {
    if (typeof cb === 'function') unlockListeners.add(cb);
    return () => unlockListeners.delete(cb);
  }

  function triggerUnlockAnimation(itemId, label) {
    if (typeof document === 'undefined') return;
    document.querySelectorAll(`[data-schedule-id="${itemId}"], [data-nav="${itemId.replace(/^feature:/, '')}"]`).forEach((el) => {
      el.classList.remove('nexus-unlock-flash');
      void el.offsetWidth;
      el.classList.add('nexus-unlock-flash');
      setTimeout(() => el.classList.remove('nexus-unlock-flash'), 1000);
    });
    const viewSlug = itemId.startsWith('feature:') ? itemId.slice(8) : '';
    const viewEl = viewSlug ? document.getElementById(`view-${viewSlug}`) : null;
    if (viewEl) {
      viewEl.classList.remove('nexus-unlock-flash');
      void viewEl.offsetWidth;
      viewEl.classList.add('nexus-unlock-flash');
      setTimeout(() => viewEl.classList.remove('nexus-unlock-flash'), 1000);
    }
    unlockListeners.forEach((cb) => {
      try { cb(itemId, label); } catch {}
    });
  }

  function tickCountdowns() {
    if (typeof document === 'undefined') return;
    const now = getAdjustedNow();
    const isCreator = Boolean(scheduleState.isCreator);

    document.querySelectorAll('[data-schedule-clock]').forEach((el) => {
      const itemId = el.getAttribute('data-schedule-clock') || '';
      const ev = evaluateClientAccess(itemId, isCreator, now);
      if (ev.state === 'countdown' && ev.remainingMs > 0) {
        el.textContent = `Libera em ${formatCountdown(ev.remainingMs)}`;
      } else if (ev.state === 'in_dev') {
        el.textContent = 'Em desenvolvimento';
      }
    });

    for (const item of getCombinedCatalog()) {
      const prevState = lastLockSnapshot[item.id];
      const ev = evaluateClientAccess(item.id, isCreator, now);
      if (prevState === 'countdown' && (ev.state === 'unlocked' || ev.state === 'available')) {
        lastLockSnapshot[item.id] = 'available';
        if (scheduleState.items[item.id]) {
          scheduleState.items[item.id] = { ...scheduleState.items[item.id], state: 'available', releaseAt: null };
        }
        triggerUnlockAnimation(item.id, item.label);
      } else {
        lastLockSnapshot[item.id] = ev.state;
      }
    }
  }

  function ensureTicker() {
    if (tickerId || typeof setInterval === 'undefined') return;
    tickerId = setInterval(tickCountdowns, 1000);
  }

  function rerenderMounted() {
    if (!mountCtx) return;
    for (const el of Array.from(mountedContainers)) {
      if (el && el.isConnected) {
        mountEditor(el, mountCtx);
      } else {
        mountedContainers.delete(el);
      }
    }
  }

  async function fetchSchedule(apiFetchFn, user = null) {
    if (typeof apiFetchFn !== 'function') return scheduleState;
    try {
      const res = await apiFetchFn('/api/accounts?action=feature_schedule');
      if (!res.ok) return scheduleState;
      const data = await res.json();
      if (data?.ok) {
        const offset = Number.isFinite(Number(data.serverNow)) ? Number(data.serverNow) - Date.now() : 0;
        scheduleState = {
          ...scheduleState,
          catalog: Array.isArray(data.catalog) && data.catalog.length ? data.catalog : DEFAULT_CATALOG,
          items: data.items && typeof data.items === 'object' ? data.items : {},
          statuses: data.statuses && typeof data.statuses === 'object' ? data.statuses : {},
          serverOffsetMs: offset,
          isCreator: user ? Boolean(user.isCreator) : Boolean(data.isCreator),
          updatedAt: Number(data.updatedAt || Date.now()),
        };
        for (const item of getCombinedCatalog()) {
          lastLockSnapshot[item.id] = evaluateClientAccess(item.id, scheduleState.isCreator).state;
        }
        ensureTicker();
        rerenderMounted();
      }
    } catch {}
    return scheduleState;
  }

  async function saveScheduleUpdates(updates, apiFetchFn) {
    if (typeof apiFetchFn !== 'function') throw new Error('Conexão indisponível.');
    const res = await apiFetchFn('/api/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save_feature_schedule',
        items: Array.isArray(updates) ? updates : [updates],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (data?.ok) {
      scheduleState.items = data.items || {};
      scheduleState.statuses = data.statuses || {};
      scheduleState.updatedAt = Number(data.updatedAt || Date.now());
      for (const item of getCombinedCatalog()) {
        lastLockSnapshot[item.id] = evaluateClientAccess(item.id, scheduleState.isCreator).state;
      }
      ensureTicker();
      try { root.dispatchEvent?.(new CustomEvent('nerviy:schedule-updated', { detail: { updatedAt: scheduleState.updatedAt } })); } catch {}
    }
    return data;
  }

  async function loadAdultUsers(apiFetchFn, container) {
    if (adultUsersLoading || typeof apiFetchFn !== 'function') return;
    adultUsersLoading = true;
    adultUsersError = '';
    try {
      const res = await apiFetchFn('/api/accounts?action=beta_admin_data', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      adultUsersCache = Array.isArray(data.users) ? data.users : [];
      adultUsersLoaded = true;
    } catch (err) {
      adultUsersError = err.message || 'Erro ao carregar contas.';
    } finally {
      adultUsersLoading = false;
      if (container && container.isConnected && uiCategory === 'adult18') {
        mountEditor(container, mountCtx || {});
      }
    }
  }

  function toDatetimeLocalValue(ts) {
    const target = Number(ts) > 0 ? new Date(Number(ts)) : new Date(Date.now() + 86_400_000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
  }

  function renderAdultUsersHtml() {
    const qNorm = uiQuery.trim().toLowerCase();
    const list = adultUsersCache.filter((u) => {
      if (!qNorm) return true;
      return `${u.displayName || ''} ${u.username || ''} ${u.email || ''}`.toLowerCase().includes(qNorm);
    });
    if (adultUsersLoading) {
      return `<div class="nrs-empty">Carregando contas cadastradas…</div>`;
    }
    if (adultUsersError) {
      return `<div class="nrs-empty">${esc(adultUsersError)}</div>`;
    }
    if (list.length === 0) {
      return `<div class="nrs-empty">Nenhuma conta encontrada para este filtro.</div>`;
    }
    return `
      <div class="nrs-adult-note">
        <strong>Selo 18+ verificado no servidor:</strong> o NERO só responde assuntos marcados como <strong>adulto_18</strong> para contas que você aprovar manualmente aqui. Conteúdo envolvendo menores ou danos graves permanece sempre bloqueado.
      </div>
      <div class="nrs-adult-list">
        ${list.map((u) => {
          const isCreatorRow = Boolean(u.isCreator);
          const approved = Boolean(u.adultVerified || isCreatorRow);
          return `
            <article class="nrs-adult-row" data-adult-user-id="${esc(u.id)}">
              <div class="nrs-adult-info">
                <strong>${esc(u.displayName || u.username || 'Usuário')} <span style="color:#64748b;font-weight:500;">@${esc(u.username || '')}</span></strong>
                <span>${esc(u.email || 'Sem e-mail')} · ${isCreatorRow ? 'Criador (sempre ativo)' : (approved ? 'Selo 18+ aprovado' : 'Somente conteúdo geral')}</span>
              </div>
              ${isCreatorRow
                ? `<span class="nrs-status-text ok">Ativo (Criador)</span>`
                : `<button type="button" class="${approved ? 'nrs-btn-ghost' : 'nrs-btn-primary'}" data-toggle-adult="${approved ? '0' : '1'}" data-user-id="${esc(u.id)}">${approved ? 'Revogar 18+' : 'Aprovar 18+'}</button>`}
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function mountEditor(container, ctx = {}) {
    if (!container) return;
    injectSchedulerStyles();
    mountedContainers.add(container);
    mountCtx = { ...(mountCtx || {}), ...ctx };
    const isCreator = Boolean(ctx.isCreator ?? scheduleState.isCreator);
    scheduleState.isCreator = isCreator;
    container.hidden = !isCreator;
    if (!isCreator) {
      container.replaceChildren();
      return;
    }

    const apiFetchFn = mountCtx.apiFetch;
    const toastFn = mountCtx.showToast || (() => {});

    if (uiCategory === 'adult18' && !adultUsersLoaded && !adultUsersLoading) {
      loadAdultUsers(apiFetchFn, container);
    }

    const allEntries = getCombinedCatalog();
    const now = getAdjustedNow();
    const counts = { available: 0, in_dev: 0, countdown: 0 };
    for (const e of allEntries) {
      const ev = evaluateClientAccess(e.id, false, now);
      if (ev.state === 'in_dev') counts.in_dev += 1;
      else if (ev.state === 'countdown') counts.countdown += 1;
      else counts.available += 1;
    }

    const qNorm = uiQuery.trim().toLowerCase();
    const filtered = allEntries.filter((entry) => {
      if (uiCategory !== 'all' && uiCategory !== 'adult18' && inferCategory(entry) !== uiCategory) return false;
      if (qNorm && !`${entry.label} ${entry.target} ${inferDescription(entry)}`.toLowerCase().includes(qNorm)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="nrs-shell">
        <header class="nrs-header">
          <div>
            <p class="nrs-eyebrow">Exclusivo do Criador · NERVIY SERVION</p>
            <h2 class="nrs-title">Central de Liberação</h2>
            <p class="nrs-subtitle">Escolha com um toque o que cada pessoa pode usar. Recursos marcados como <strong>Em desenvolvimento</strong> aparecem levemente borrados com aviso animado para usuários comuns — e seguem 100% livres para você.</p>
          </div>
          <div class="nrs-summary">
            <span class="nrs-kpi ok"><strong>${counts.available}</strong> liberados</span>
            <span class="nrs-kpi dev"><strong>${counts.in_dev}</strong> em dev</span>
            <span class="nrs-kpi sched"><strong>${counts.countdown}</strong> agendados</span>
          </div>
        </header>

        <div class="nrs-toolbar">
          <div class="nrs-filter-group" role="tablist" aria-label="Categorias">
            ${CATEGORY_META.map((cat) => `<button class="nrs-tab ${uiCategory === cat.id ? 'active' : ''}" type="button" data-nrs-cat="${cat.id}">${esc(cat.label)}</button>`).join('')}
          </div>
          <div class="nrs-search-wrap">
            <input class="nrs-input" id="nrsSearchInput" type="search" value="${esc(uiQuery)}" placeholder="${uiCategory === 'adult18' ? 'Buscar conta…' : 'Buscar função ou IA…'}" aria-label="Buscar">
            <button class="nrs-btn-ghost" id="schedRefreshBtn" type="button">Sincronizar</button>
          </div>
        </div>

        ${uiCategory === 'adult18'
          ? renderAdultUsersHtml()
          : `<div class="nrs-grid">
              ${filtered.length === 0
                ? `<div class="nrs-empty">Nenhum recurso encontrado nesta categoria.</div>`
                : filtered.map((entry) => {
                    const cur = scheduleState.items?.[entry.id] || { state: 'available', releaseAt: null, note: '' };
                    const ev = evaluateClientAccess(entry.id, false, now);
                    const isDev = cur.state === 'in_dev';
                    const isSched = cur.state === 'countdown';
                    const statusHtml = isDev
                      ? `<span class="nrs-status-text dev">Em dev · Só você</span>`
                      : (isSched && ev.remainingMs > 0
                        ? `<span class="nrs-status-text sched" data-schedule-clock="${esc(entry.id)}">Libera em ${formatCountdown(ev.remainingMs)}</span>`
                        : `<span class="nrs-status-text ok">Liberado</span>`);
                    return `
                      <article class="nrs-card ${isDev ? 'is-dev' : (isSched ? 'is-sched' : '')}" data-sched-row="${esc(entry.id)}">
                        <div class="nrs-card-head">
                          <div>
                            <div class="nrs-card-title">${esc(entry.label)}</div>
                            <p class="nrs-card-desc">${esc(inferDescription(entry))}</p>
                          </div>
                          ${statusHtml}
                        </div>

                        <div class="nrs-seg" role="group" aria-label="Status de ${esc(entry.label)}">
                          <button type="button" class="nrs-seg-btn ok ${cur.state === 'available' ? 'active' : ''}" data-seg-state="available">Liberado</button>
                          <button type="button" class="nrs-seg-btn dev ${isDev ? 'active' : ''}" data-seg-state="in_dev">Em dev</button>
                          <button type="button" class="nrs-seg-btn sched ${isSched ? 'active' : ''}" data-seg-state="countdown">Agendado</button>
                        </div>

                        ${isSched
                          ? `<div class="nrs-extra-panel">
                              <div class="nrs-extra-row">
                                <div class="nrs-field">
                                  <label>Data e hora de liberação automática</label>
                                  <input class="nrs-input sched-date-input" type="datetime-local" value="${esc(toDatetimeLocalValue(cur.releaseAt))}">
                                </div>
                                <button class="nrs-btn-primary sched-save-btn" type="button">Salvar</button>
                              </div>
                              <div class="nrs-field">
                                <label>Aviso curto opcional para usuários</label>
                                <input class="nrs-input sched-note-input" type="text" maxlength="140" value="${esc(cur.note || '')}" placeholder="Ex.: Estreia sexta-feira com novidades">
                              </div>
                              <div class="nrs-quick-row">
                                <button class="nrs-quick-btn" type="button" data-sched-quick="0.0417">+1h</button>
                                <button class="nrs-quick-btn" type="button" data-sched-quick="1">+1d</button>
                                <button class="nrs-quick-btn" type="button" data-sched-quick="7">+7d</button>
                                <button class="nrs-quick-btn" type="button" data-sched-quick="0.0028">Teste 10s</button>
                              </div>
                            </div>`
                          : ''}
                      </article>
                    `;
                  }).join('')}
            </div>`}
      </div>
    `;

    ensureTicker();

    container.querySelector('#schedRefreshBtn')?.addEventListener('click', () => {
      if (uiCategory === 'adult18') {
        adultUsersLoaded = false;
        loadAdultUsers(apiFetchFn, container).then(() => toastFn('Lista de contas atualizada.'));
      } else {
        fetchSchedule(apiFetchFn, { isCreator }).then(() => toastFn('Central sincronizada com o servidor.'));
      }
    });

    container.querySelectorAll('[data-nrs-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiCategory = btn.getAttribute('data-nrs-cat') || 'all';
        mountEditor(container, mountCtx);
      });
    });

    const searchInput = container.querySelector('#nrsSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (ev) => {
        uiQuery = ev.target.value;
        const pos = ev.target.selectionStart;
        mountEditor(container, mountCtx);
        const refocused = container.querySelector('#nrsSearchInput');
        if (refocused) {
          refocused.focus();
          try { refocused.setSelectionRange(pos, pos); } catch {}
        }
      });
    }

    container.querySelectorAll('[data-toggle-adult]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetUserId = btn.getAttribute('data-user-id');
        const approved = btn.getAttribute('data-toggle-adult') === '1';
        btn.disabled = true;
        try {
          const res = await apiFetchFn('/api/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'set_adult_verified', targetUserId, approved }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
          if (Array.isArray(data.users)) adultUsersCache = data.users;
          toastFn(approved ? 'Selo 18+ aprovado para esta conta.' : 'Selo 18+ revogado.');
          mountEditor(container, mountCtx);
        } catch (err) {
          toastFn(err.message || 'Erro ao atualizar selo 18+.');
          btn.disabled = false;
        }
      });
    });

    container.querySelectorAll('[data-sched-row]').forEach((row) => {
      const id = row.getAttribute('data-sched-row');
      const cur = scheduleState.items?.[id] || { state: 'available', releaseAt: null, note: '' };

      row.querySelectorAll('[data-seg-state]').forEach((segBtn) => {
        segBtn.addEventListener('click', async () => {
          const nextState = segBtn.getAttribute('data-seg-state') || 'available';
          if (nextState === 'countdown') {
            scheduleState.items[id] = {
              ...cur,
              id,
              state: 'countdown',
              releaseAt: cur.releaseAt && cur.releaseAt > Date.now() ? cur.releaseAt : Date.now() + 86_400_000,
            };
            mountEditor(container, mountCtx);
            return;
          }
          segBtn.disabled = true;
          try {
            await saveScheduleUpdates([{ id, state: nextState, releaseAt: null, note: nextState === 'in_dev' ? (cur.note || '') : '' }], apiFetchFn);
            toastFn(nextState === 'in_dev' ? 'Marcado como Em desenvolvimento para usuários comuns.' : 'Liberado para todos os usuários.');
            mountCtx.onScheduleChanged?.();
            rerenderMounted();
          } catch (err) {
            toastFn(err.message || 'Erro ao salvar alteração.');
            segBtn.disabled = false;
          }
        });
      });

      const dateInput = row.querySelector('.sched-date-input');
      const noteInput = row.querySelector('.sched-note-input');
      const saveBtn = row.querySelector('.sched-save-btn');

      row.querySelectorAll('[data-sched-quick]').forEach((qBtn) => {
        qBtn.onclick = () => {
          const days = Number(qBtn.getAttribute('data-sched-quick') || 1);
          if (dateInput) dateInput.value = toDatetimeLocalValue(Date.now() + Math.round(days * 86_400_000));
        };
      });

      if (saveBtn) {
        saveBtn.onclick = async () => {
          const parsedTs = dateInput ? Date.parse(dateInput.value) : null;
          if (!Number.isFinite(parsedTs) || parsedTs <= Date.now() + 1000) {
            toastFn('Escolha uma data e hora futuras para agendar.');
            return;
          }
          saveBtn.disabled = true;
          saveBtn.textContent = 'Salvando…';
          try {
            await saveScheduleUpdates([{
              id,
              state: 'countdown',
              releaseAt: parsedTs,
              note: noteInput ? noteInput.value.trim() : '',
            }], apiFetchFn);
            toastFn('Lançamento agendado e salvo.');
            mountCtx.onScheduleChanged?.();
            rerenderMounted();
          } catch (err) {
            toastFn(err.message || 'Erro ao salvar agendamento.');
            saveBtn.disabled = false;
            saveBtn.textContent = 'Salvar';
          }
        };
      }
    });
  }

  return {
    DEFAULT_CATALOG,
    CATEGORY_META,
    formatCountdown,
    registerExtraAis,
    getCombinedCatalog,
    evaluateClientAccess,
    fetchSchedule,
    saveScheduleUpdates,
    onUnlockTransition,
    triggerUnlockAnimation,
    mountEditor,
    getState: () => scheduleState,
    setIsCreator: (flag) => { scheduleState.isCreator = Boolean(flag); },
  };
}));
