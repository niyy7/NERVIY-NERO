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

  let tickerId = null;
  let lastLockSnapshot = {};
  let mountContainer = null;
  let mountCtx = null;
  const unlockListeners = new Set();

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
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
        el.textContent = formatCountdown(ev.remainingMs);
      } else if (ev.state === 'in_dev') {
        el.textContent = 'EM DEV';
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
        if (mountContainer && mountCtx) mountEditor(mountContainer, mountCtx);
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
    mountContainer = container;
    mountCtx = ctx;
    const isCreator = Boolean(ctx.isCreator ?? scheduleState.isCreator);
    scheduleState.isCreator = isCreator;
    container.hidden = !isCreator;
    if (!isCreator) {
      container.replaceChildren();
      return;
    }

    const entries = getCombinedCatalog();
    const now = getAdjustedNow();
    container.innerHTML = `
      <div class="panel-head-row">
        <div>
          <h3>Central de Liberação, Em Desenvolvimento &amp; Cronômetros</h3>
          <p class="panel-note">Defina quais módulos ou IAs ficam em desenvolvimento só para você ou com contagem regressiva pública até a liberação automática com animação.</p>
        </div>
        <button class="secondary-btn btn-xs" id="schedRefreshBtn" type="button">↻ Atualizar Agenda</button>
      </div>
      <div class="rules-list-stack" style="margin-top:12px;">
        ${entries.map((entry) => {
          const cur = scheduleState.items?.[entry.id] || { state: 'available', releaseAt: null, note: '' };
          const ev = evaluateClientAccess(entry.id, false, now);
          const badgeHtml = ev.state === 'in_dev'
            ? '<span class="schedule-dev-pill">🔒 Em Dev (Só Criador)</span>'
            : (ev.state === 'countdown'
              ? `<span class="schedule-timer-pill" data-schedule-clock="${esc(entry.id)}">${formatCountdown(ev.remainingMs)}</span>`
              : '<span class="badge-chip tone-ok">✔ Liberado a Todos</span>');
          return `
            <article class="rule-card-item" data-sched-row="${esc(entry.id)}">
              <div class="panel-head-row">
                <div>
                  <strong>${esc(entry.label)}</strong>
                  <small class="tone-muted" style="margin-left:6px">(${esc(entry.kind === 'ai' ? 'Modelo de IA' : 'Módulo NEXUS')})</small>
                </div>
                ${badgeHtml}
              </div>
              <div class="form-grid" style="margin-top:8px;">
                <label>Visibilidade
                  <select class="sched-state-sel">
                    <option value="available" ${cur.state === 'available' ? 'selected' : ''}>Disponível para todos</option>
                    <option value="in_dev" ${cur.state === 'in_dev' ? 'selected' : ''}>Em Desenvolvimento (Só Criador)</option>
                    <option value="countdown" ${cur.state === 'countdown' ? 'selected' : ''}>Agendado com Cronômetro</option>
                  </select>
                </label>
                <label>Liberar em (Data/Hora)
                  <input class="sched-date-input" type="datetime-local" value="${esc(toDatetimeLocalValue(cur.releaseAt))}">
                </label>
              </div>
              <div class="inline-btns" style="margin-top:8px;flex-wrap:wrap;">
                <button class="chip-btn" type="button" data-sched-quick="0.0028" title="Cronômetro de 10 segundos para testar a animação">+10s Teste</button>
                <button class="chip-btn" type="button" data-sched-quick="0.0417">+1 hora</button>
                <button class="chip-btn" type="button" data-sched-quick="1">+1 dia</button>
                <button class="chip-btn" type="button" data-sched-quick="7">+7 dias</button>
              </div>
              <div class="form-grid" style="margin-top:8px;align-items:end;">
                <label>Mensagem para usuários enquanto bloqueado
                  <input class="sched-note-input" type="text" maxlength="160" value="${esc(cur.note || '')}" placeholder="Ex: Liberando no grande update de sexta!">
                </label>
                <button class="primary-btn btn-xs sched-save-btn" type="button" style="min-height:44px">💾 Salvar Regra</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;

    ensureTicker();
    const apiFetchFn = ctx.apiFetch;
    const toastFn = ctx.showToast || (() => {});

    container.querySelector('#schedRefreshBtn')?.addEventListener('click', () => {
      fetchSchedule(apiFetchFn, { isCreator }).then(() => toastFn('Agenda atualizada.'));
    });

    container.querySelectorAll('[data-sched-row]').forEach((row) => {
      const id = row.getAttribute('data-sched-row');
      const stateSel = row.querySelector('.sched-state-sel');
      const dateInput = row.querySelector('.sched-date-input');
      const noteInput = row.querySelector('.sched-note-input');
      const saveBtn = row.querySelector('.sched-save-btn');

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
          toastFn('Escolha uma data/hora futura para o cronômetro.');
          return;
        }
        saveBtn.disabled = true;
        try {
          await saveScheduleUpdates([{
            id,
            state: chosenState,
            releaseAt: parsedTs,
            note: noteInput.value.trim(),
          }], apiFetchFn);
          toastFn('Cronograma salvo! A visibilidade dos usuários já foi atualizada.');
          ctx.onScheduleChanged?.();
          mountEditor(container, ctx);
        } catch (err) {
          toastFn(err.message || 'Erro ao salvar cronograma.');
        } finally {
          saveBtn.disabled = false;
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
