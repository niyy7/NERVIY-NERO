(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.NexusFeatureScheduler = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const DEFAULT_CATALOG = [
    { id: 'feature:central', kind: 'feature', target: 'central', label: 'Central NEXUS · Telemetria' },
    { id: 'feature:chat', kind: 'feature', target: 'chat', label: 'Chat Neural Multiagente' },
    { id: 'feature:solar', kind: 'feature', target: 'solar', label: 'Sistema Solar, Galáxia & Universo 3D' },
    { id: 'feature:maps', kind: 'feature', target: 'maps', label: 'Google Maps Platform' },
    { id: 'feature:earth-live', kind: 'feature', target: 'earth-live', label: 'Terra ao Vivo 3D & MAHORAGA' },
    { id: 'feature:blender-studio', kind: 'feature', target: 'blender-studio', label: 'Blender Studio 3D Ultra' },
    { id: 'feature:mine-pc', kind: 'feature', target: 'mine-pc', label: 'Mine PC Cockpit 3D' },
    { id: 'feature:klyra', kind: 'feature', target: 'klyra', label: 'KlyraTalk (Personagens IA)' },
    { id: 'feature:flock', kind: 'feature', target: 'flock', label: 'FLOCK Rede Social & Loja VEYRA' },
    { id: 'feature:music', kind: 'feature', target: 'music', label: 'Hub Musical · SoundCloud' },
    { id: 'feature:projects', kind: 'feature', target: 'projects', label: 'Projetos & Memória IA' },
    { id: 'feature:missions', kind: 'feature', target: 'missions', label: 'Missões & Recompensas' },
    { id: 'feature:skills', kind: 'feature', target: 'skills', label: 'Central de Skills (18+5)' },
    { id: 'feature:vision', kind: 'feature', target: 'vision', label: 'OLHO Câmera & Visão de Tela' },
    { id: 'feature:leaderboard', kind: 'feature', target: 'leaderboard', label: 'Ranking Econômico VEYRA' },
  ];

  let scheduleState = {
    catalog: [...DEFAULT_CATALOG],
    items: {},
    statuses: {},
    extraAiEntries: [],
    serverOffsetMs: 0,
    isCreator: false,
    updatedAt: 0,
  };

  let uiFilter = 'all';
  let uiQuery = '';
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

  function injectSchedulerStyles() {
    if (typeof document === 'undefined' || document.getElementById('nexusReleaseSchedulerStyles')) return;
    const style = document.createElement('style');
    style.id = 'nexusReleaseSchedulerStyles';
    style.textContent = `
      .nrs-shell {
        width: 100%;
        max-width: 1040px;
        margin: 0 auto;
        color: #f1f5f9;
        font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
        letter-spacing: 0.008em;
      }
      .nrs-header {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 20px;
        flex-wrap: wrap;
        padding-bottom: 20px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.14);
        margin-bottom: 22px;
      }
      .nrs-title {
        font-size: clamp(20px, 2.4vw, 26px);
        font-weight: 700;
        letter-spacing: -0.02em;
        margin: 0 0 6px;
        color: #f8fafc;
        text-wrap: balance;
      }
      .nrs-subtitle {
        font-size: 13.5px;
        color: #94a3b8;
        margin: 0;
        max-width: 60ch;
        line-height: 1.5;
      }
      .nrs-summary {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 12px;
        color: #94a3b8;
        font-variant-numeric: tabular-nums;
      }
      .nrs-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        margin-bottom: 16px;
      }
      .nrs-filter-group {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px;
        background: #0c121d;
        border: 1px solid rgba(148, 163, 184, 0.14);
        border-radius: 10px;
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
        padding: 7px 13px;
        border-radius: 7px;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        min-height: 36px;
        transition: background 150ms ease, color 150ms ease;
      }
      .nrs-tab:hover { color: #f1f5f9; }
      .nrs-tab.active {
        background: rgba(56, 189, 248, 0.14);
        color: #f8fafc;
        font-weight: 600;
      }
      .nrs-search-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: 1 1 220px;
        max-width: 320px;
      }
      .nrs-input, .nrs-select {
        width: 100%;
        min-height: 40px;
        background: #0c121d;
        color: #f1f5f9;
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 8px;
        padding: 0 12px;
        font-family: inherit;
        font-size: 13px;
        outline: none;
        transition: border-color 150ms ease;
      }
      .nrs-input:focus, .nrs-select:focus {
        border-color: #38bdf8;
      }
      .nrs-list {
        border-top: 1px solid rgba(148, 163, 184, 0.14);
      }
      .nrs-row {
        padding: 18px 4px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.12);
        transition: background 150ms ease;
      }
      .nrs-row:hover {
        background: rgba(148, 163, 184, 0.03);
      }
      .nrs-row-top {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 12px;
      }
      .nrs-row-title {
        font-size: 14.5px;
        font-weight: 600;
        color: #f8fafc;
      }
      .nrs-row-meta {
        font-size: 12px;
        color: #64748b;
        margin-top: 2px;
      }
      .nrs-status-text {
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 12px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .nrs-status-text.ok { color: #4ade80; }
      .nrs-status-text.dev { color: #fbbf24; }
      .nrs-status-text.sched { color: #38bdf8; }
      .nrs-controls {
        display: grid;
        grid-template-columns: minmax(190px, 1.1fr) minmax(190px, 1fr) minmax(180px, 1.4fr) auto;
        gap: 10px;
        align-items: end;
      }
      .nrs-field label {
        display: block;
        font-size: 11.5px;
        color: #64748b;
        margin-bottom: 5px;
      }
      .nrs-field .nrs-input.mono {
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
      }
      .nrs-quick-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 10px;
      }
      .nrs-quick-btn {
        background: transparent;
        border: 1px solid rgba(148, 163, 184, 0.16);
        color: #94a3b8;
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 11.5px;
        padding: 4px 10px;
        min-height: 30px;
        border-radius: 6px;
        cursor: pointer;
        white-space: nowrap;
        transition: color 150ms ease, border-color 150ms ease;
      }
      .nrs-quick-btn:hover {
        color: #f8fafc;
        border-color: rgba(56, 189, 248, 0.5);
      }
      .nrs-btn-primary {
        min-height: 40px;
        padding: 0 18px;
        border: none;
        border-radius: 8px;
        background: #38bdf8;
        color: #041019;
        font-family: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: opacity 150ms ease, transform 150ms cubic-bezier(0.16, 1, 0.3, 1);
      }
      .nrs-btn-primary:hover:not(:disabled) { opacity: 0.9; }
      .nrs-btn-primary:active { transform: scale(0.98); }
      .nrs-btn-primary:disabled { opacity: 0.55; cursor: not-allowed; }
      .nrs-btn-ghost {
        min-height: 40px;
        padding: 0 14px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 8px;
        background: transparent;
        color: #cbd5e1;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
      }
      .nrs-btn-ghost:hover { border-color: rgba(148, 163, 184, 0.45); color: #fff; }
      .nrs-empty {
        padding: 36px 16px;
        text-align: center;
        font-size: 13.5px;
        color: #64748b;
      }
      @media (max-width: 820px) {
        .nrs-controls {
          grid-template-columns: 1fr 1fr;
        }
        .nrs-controls .nrs-save-wrap {
          grid-column: 1 / -1;
        }
        .nrs-controls .nrs-btn-primary {
          width: 100%;
          min-height: 44px;
        }
      }
      @media (max-width: 520px) {
        .nrs-controls { grid-template-columns: 1fr; }
        .nrs-input, .nrs-select { min-height: 44px; }
        .nrs-quick-btn { min-height: 36px; padding: 6px 12px; }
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
        target: idVal,
        label: `IA · ${m.label || m.name || idVal}`,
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
        note: rule.note || 'Em desenvolvimento exclusivo pelo Criador.',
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
        el.textContent = 'Em desenvolvimento · Só Criador';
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
    }
    return data;
  }

  function toDatetimeLocalValue(ts) {
    const target = Number(ts) > 0 ? new Date(Number(ts)) : new Date(Date.now() + 86_400_000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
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
      const ev = evaluateClientAccess(entry.id, false, now);
      const effState = ev.state === 'unlocked' ? 'available' : ev.state;
      if (uiFilter !== 'all' && effState !== uiFilter) return false;
      if (qNorm && !`${entry.label} ${entry.target} ${entry.kind}`.toLowerCase().includes(qNorm)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="nrs-shell">
        <header class="nrs-header">
          <div>
            <h2 class="nrs-title">Cronograma de Lançamentos</h2>
            <p class="nrs-subtitle">Controle o que já está aberto para todos, o que segue em desenvolvimento exclusivo para você ou defina uma data exata com liberação automática.</p>
          </div>
          <div class="nrs-summary">
            <span>${counts.available} liberados</span>
            <span aria-hidden="true">·</span>
            <span>${counts.in_dev} em dev</span>
            <span aria-hidden="true">·</span>
            <span>${counts.countdown} agendados</span>
          </div>
        </header>

        <div class="nrs-toolbar">
          <div class="nrs-filter-group" role="tablist" aria-label="Filtrar por status">
            <button class="nrs-tab ${uiFilter === 'all' ? 'active' : ''}" type="button" data-nrs-filter="all">Todos (${allEntries.length})</button>
            <button class="nrs-tab ${uiFilter === 'available' ? 'active' : ''}" type="button" data-nrs-filter="available">Disponíveis (${counts.available})</button>
            <button class="nrs-tab ${uiFilter === 'in_dev' ? 'active' : ''}" type="button" data-nrs-filter="in_dev">Em desenvolvimento (${counts.in_dev})</button>
            <button class="nrs-tab ${uiFilter === 'countdown' ? 'active' : ''}" type="button" data-nrs-filter="countdown">Agendados (${counts.countdown})</button>
          </div>
          <div class="nrs-search-wrap">
            <input class="nrs-input" id="nrsSearchInput" type="search" value="${esc(uiQuery)}" placeholder="Buscar módulo ou IA…" aria-label="Buscar módulo ou IA">
            <button class="nrs-btn-ghost" id="schedRefreshBtn" type="button">Atualizar</button>
          </div>
        </div>

        <div class="nrs-list">
          ${filtered.length === 0
            ? `<div class="nrs-empty">Nenhum recurso encontrado neste filtro.</div>`
            : filtered.map((entry) => {
                const cur = scheduleState.items?.[entry.id] || { state: 'available', releaseAt: null, note: '' };
                const ev = evaluateClientAccess(entry.id, false, now);
                const statusHtml = ev.state === 'in_dev'
                  ? `<span class="nrs-status-text dev">Em desenvolvimento · Só Criador</span>`
                  : (ev.state === 'countdown'
                    ? `<span class="nrs-status-text sched" data-schedule-clock="${esc(entry.id)}">Libera em ${formatCountdown(ev.remainingMs)}</span>`
                    : `<span class="nrs-status-text ok">Disponível para todos</span>`);
                return `
                  <article class="nrs-row" data-sched-row="${esc(entry.id)}">
                    <div class="nrs-row-top">
                      <div>
                        <div class="nrs-row-title">${esc(entry.label)}</div>
                        <div class="nrs-row-meta">${esc(entry.kind === 'ai' ? 'Modelo de IA' : 'Módulo do sistema')} · ${esc(entry.target)}</div>
                      </div>
                      ${statusHtml}
                    </div>
                    <div class="nrs-controls">
                      <div class="nrs-field">
                        <label>Visibilidade</label>
                        <select class="nrs-select sched-state-sel">
                          <option value="available" ${cur.state === 'available' ? 'selected' : ''}>Disponível para todos</option>
                          <option value="in_dev" ${cur.state === 'in_dev' ? 'selected' : ''}>Em desenvolvimento (só eu)</option>
                          <option value="countdown" ${cur.state === 'countdown' ? 'selected' : ''}>Agendar data e hora</option>
                        </select>
                      </div>
                      <div class="nrs-field">
                        <label>Data de liberação</label>
                        <input class="nrs-input mono sched-date-input" type="datetime-local" value="${esc(toDatetimeLocalValue(cur.releaseAt))}">
                      </div>
                      <div class="nrs-field">
                        <label>Nota pública opcional</label>
                        <input class="nrs-input sched-note-input" type="text" maxlength="160" value="${esc(cur.note || '')}" placeholder="Ex.: Em testes finais">
                      </div>
                      <div class="nrs-save-wrap">
                        <button class="nrs-btn-primary sched-save-btn" type="button">Salvar</button>
                      </div>
                    </div>
                    <div class="nrs-quick-row">
                      <button class="nrs-quick-btn" type="button" data-sched-dev="1">Só Criador agora</button>
                      <button class="nrs-quick-btn" type="button" data-sched-quick="0.0417">+1 hora</button>
                      <button class="nrs-quick-btn" type="button" data-sched-quick="1">+1 dia</button>
                      <button class="nrs-quick-btn" type="button" data-sched-quick="7">+7 dias</button>
                      <button class="nrs-quick-btn" type="button" data-sched-quick="0.0028">Teste 10s</button>
                    </div>
                  </article>
                `;
              }).join('')}
        </div>
      </div>
    `;

    ensureTicker();
    const apiFetchFn = mountCtx.apiFetch;
    const toastFn = mountCtx.showToast || (() => {});

    container.querySelector('#schedRefreshBtn')?.addEventListener('click', () => {
      fetchSchedule(apiFetchFn, { isCreator }).then(() => toastFn('Agenda sincronizada com o servidor.'));
    });

    container.querySelectorAll('[data-nrs-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiFilter = btn.getAttribute('data-nrs-filter') || 'all';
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

    container.querySelectorAll('[data-sched-row]').forEach((row) => {
      const id = row.getAttribute('data-sched-row');
      const stateSel = row.querySelector('.sched-state-sel');
      const dateInput = row.querySelector('.sched-date-input');
      const noteInput = row.querySelector('.sched-note-input');
      const saveBtn = row.querySelector('.sched-save-btn');

      row.querySelector('[data-sched-dev]')?.addEventListener('click', () => {
        stateSel.value = 'in_dev';
      });

      row.querySelectorAll('[data-sched-quick]').forEach((qBtn) => {
        qBtn.onclick = () => {
          const days = Number(qBtn.getAttribute('data-sched-quick') || 1);
          const targetTs = Date.now() + Math.round(days * 86_400_000);
          stateSel.value = 'countdown';
          dateInput.value = toDatetimeLocalValue(targetTs);
        };
      });

      saveBtn.onclick = async () => {
        const chosenState = stateSel.value;
        const parsedTs = chosenState === 'countdown' ? Date.parse(dateInput.value) : null;
        if (chosenState === 'countdown' && (!Number.isFinite(parsedTs) || parsedTs <= Date.now() + 1000)) {
          toastFn('Escolha uma data e hora futuras para agendar.');
          return;
        }
        saveBtn.disabled = true;
        saveBtn.textContent = 'Salvando…';
        try {
          await saveScheduleUpdates([{
            id,
            state: chosenState,
            releaseAt: parsedTs,
            note: noteInput.value.trim(),
          }], apiFetchFn);
          toastFn('Regra salva e aplicada em todo o app.');
          mountCtx.onScheduleChanged?.();
          rerenderMounted();
        } catch (err) {
          toastFn(err.message || 'Erro ao salvar cronograma.');
          saveBtn.disabled = false;
          saveBtn.textContent = 'Salvar';
        }
      };
    });
  }

  return {
    DEFAULT_CATALOG,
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
