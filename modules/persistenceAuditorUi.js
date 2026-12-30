(function (root) {
  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[c]);
  }

  function formatTime(ts) {
    if (!ts) return 'Ainda não sincronizado';
    try {
      return new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  let currentFilter = 'all';
  let lastReport = null;
  let bootAuditDone = false;
  let activeModalEl = null;

  function collectSnapshot() {
    const appState = root.NerviyPersistenceBridge?.getState?.() || {};
    const klyraPrefs = root.KlyraTalkPersist?.getPrefsSnapshot?.() || {};
    const klyraSettings = root.KlyraTalkPersist?.getUserSettings?.() || {};
    const cloudStatus = root.NexusCloudSync?.getStatus?.() || {};
    const sessionInfo = root.NerviyPersistenceBridge?.getSessionInfo?.() || {};
    const hasPendingCloudWrites = Boolean(root.NexusCloudSync?.hasPendingWrites?.());
    return {
      appState,
      klyraPrefs,
      klyraSettings,
      cloudStatus,
      sessionInfo,
      hasPendingCloudWrites,
      localVaultAvailable: typeof indexedDB !== 'undefined' || typeof localStorage !== 'undefined',
    };
  }

  function runAudit() {
    const Core = root.NerviyPersistenceAudit;
    if (!Core) return null;
    lastReport = Core.auditPersistence(collectSnapshot());
    return lastReport;
  }

  function badgeForStatus(status) {
    if (status === 'synced') return '<span class="np-badge is-ok">Salvo Nuvem + Local</span>';
    if (status === 'local_only') return '<span class="np-badge is-local">Salvo no Dispositivo</span>';
    if (status === 'ephemeral_ok') return '<span class="np-badge is-temp">Temporário (Seguro)</span>';
    return '<span class="np-badge is-warn">Pendente Nuvem</span>';
  }

  function tierLabel(tier) {
    const Core = root.NerviyPersistenceAudit;
    return Core?.TIER_META?.[tier]?.shortLabel || tier;
  }

  function triggerDownload(filename, content) {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function renderPanelMarkup(report, statusMsg = '') {
    if (!report) {
      return '<div class="np-empty">Agente Auditor carregando...</div>';
    }
    const items = (report.items || []).filter((it) => {
      if (currentFilter === 'all') return true;
      if (currentFilter === 'pending') return it.status === 'pending';
      return it.tier === currentFilter;
    });
    const lastSync = root.NexusCloudSync?.getLastSyncAt?.() || 0;
    const scoreTone = report.scorePct >= 90 ? 'is-ok' : (report.scorePct >= 60 ? 'is-warn' : 'is-bad');

    return `
      <div class="np-auditor">
        <div class="np-hero">
          <div class="np-score-ring ${scoreTone}">
            <strong>${report.scorePct}%</strong>
            <span>Protegido</span>
          </div>
          <div class="np-hero-meta">
            <h3>Agente Auditor de Persistência</h3>
            <p>Analisa cada recurso do NERVIY e do KlyraTalk para garantir que tudo o que importa fique salvo para sempre no Firestore + IndexedDB.</p>
            <div class="np-meta-row">
              <span>Sessão: <strong>${report.sessionTtlDays} dias</strong> (renovação automática)</span>
              <span>Último backup: <strong>${esc(formatTime(lastSync))}</strong></span>
              <span>Nuvem: <strong>${report.cloudReady ? 'Conectada' : 'Aguardando conta Google'}</strong></span>
            </div>
          </div>
        </div>

        <div class="np-kpis">
          <div class="np-kpi"><strong>${report.counts.permanent_cloud_local}</strong><span>Nuvem + Local</span></div>
          <div class="np-kpi"><strong>${report.counts.permanent_local}</strong><span>Só Dispositivo</span></div>
          <div class="np-kpi"><strong>${report.counts.ephemeral_session}</strong><span>Temporário / Seguro</span></div>
          <div class="np-kpi ${report.counts.pending > 0 ? 'is-warn' : 'is-ok'}"><strong>${report.counts.pending}</strong><span>Pendentes</span></div>
        </div>

        ${report.secretsLeaked.length ? `<div class="np-alert is-err">Atenção: campos sensíveis detectados fora do cofre seguro (${esc(report.secretsLeaked.join(', '))}).</div>` : ''}
        ${statusMsg ? `<div class="np-alert is-ok">${esc(statusMsg)}</div>` : ''}

        <div class="np-actions">
          <button type="button" class="np-btn is-primary" data-np-action="sync">Sincronizar tudo agora</button>
          <button type="button" class="np-btn" data-np-action="audit">Auditar agora</button>
          <button type="button" class="np-btn" data-np-action="export">Exportar JSON</button>
          <label class="np-btn np-file-btn">
            Restaurar JSON
            <input type="file" accept="application/json,.json" data-np-import hidden />
          </label>
        </div>

        <div class="np-filters" role="tablist">
          ${[
            ['all', `Todos (${report.total})`],
            ['permanent_cloud_local', 'Nuvem + Local'],
            ['permanent_local', 'Só Dispositivo'],
            ['ephemeral_session', 'Temporário'],
            ['pending', `Pendentes (${report.counts.pending})`],
          ].map(([id, label]) => `
            <button type="button" class="np-chip ${currentFilter === id ? 'is-active' : ''}" data-np-filter="${id}">${esc(label)}</button>
          `).join('')}
        </div>

        <div class="np-list">
          ${items.length ? items.map((it) => `
            <div class="np-item">
              <div class="np-item-top">
                <div>
                  <span class="np-group">${esc(it.group)}</span>
                  <strong>${esc(it.label)}</strong>
                </div>
                ${badgeForStatus(it.status)}
              </div>
              <p>${esc(it.reason)}</p>
              <div class="np-item-foot">
                <span>Camada: <strong>${esc(tierLabel(it.tier))}</strong></span>
                <span>Destino: ${esc(it.storage)}</span>
              </div>
            </div>
          `).join('') : '<div class="np-empty">Nenhum item neste filtro.</div>'}
        </div>
      </div>`;
  }

  function bindPanel(container, rerender) {
    container.querySelectorAll('[data-np-filter]').forEach((btn) => {
      btn.onclick = () => {
        currentFilter = btn.dataset.npFilter || 'all';
        rerender('');
      };
    });

    const auditBtn = container.querySelector('[data-np-action="audit"]');
    if (auditBtn) {
      auditBtn.onclick = () => {
        const rep = runAudit();
        rerender(`Auditoria concluída: ${rep ? rep.scorePct : 0}% protegido (${rep?.counts?.pending || 0} pendente(s)).`);
      };
    }

    const syncBtn = container.querySelector('[data-np-action="sync"]');
    if (syncBtn) {
      syncBtn.onclick = async () => {
        syncBtn.disabled = true;
        syncBtn.textContent = 'Sincronizando...';
        try {
          root.KlyraTalkPersist?.forceSync?.();
          await root.NerviyPersistenceBridge?.saveAll?.();
          const res = await root.NexusCloudSync?.flushWorkspaceToCloud?.({ force: true });
          const rep = runAudit();
          if (res?.cloud) {
            rerender(`Backup completo salvo no Firestore + IndexedDB! Pontuação: ${rep?.scorePct ?? 100}%.`);
          } else {
            rerender('Salvo localmente em IndexedDB. Conecte sua conta Google para enviar ao Firestore.');
          }
        } catch (err) {
          rerender(`Erro ao sincronizar: ${err?.message || 'verifique sua conexão'}`);
        }
      };
    }

    const exportBtn = container.querySelector('[data-np-action="export"]');
    if (exportBtn) {
      exportBtn.onclick = () => {
        const Core = root.NerviyPersistenceAudit;
        if (!Core) return;
        const snap = collectSnapshot();
        const backup = Core.buildSafeExportSnapshot(snap);
        const dateTag = new Date().toISOString().slice(0, 10);
        triggerDownload(`nerviy-backup-${dateTag}.json`, JSON.stringify(backup, null, 2));
        rerender('Backup JSON seguro exportado (sem senhas ou tokens).');
      };
    }

    const importInput = container.querySelector('[data-np-import]');
    if (importInput) {
      importInput.onchange = async () => {
        const file = importInput.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const res = root.NerviyPersistenceAudit?.validateImportSnapshot?.(text);
          if (!res?.valid) {
            rerender(res?.error || 'Backup inválido.');
            return;
          }
          if (root.NerviyPersistenceBridge?.applyWorkspaceBackup) {
            root.NerviyPersistenceBridge.applyWorkspaceBackup(res.appWorkspace);
          }
          if (root.KlyraTalkPersist?.applyBackup) {
            await root.KlyraTalkPersist.applyBackup(res.klyraWorkspace);
          }
          await root.NexusCloudSync?.restoreFullWorkspaceBundle?.(res);
          const rep = runAudit();
          rerender(`Backup restaurado e sincronizado! Pontuação: ${rep?.scorePct ?? 100}%.`);
        } catch (err) {
          rerender(`Falha ao importar JSON: ${err?.message || 'erro desconhecido'}`);
        }
      };
    }
  }

  function mount(container) {
    if (!container) return;
    const draw = (msg = '') => {
      const report = lastReport || runAudit();
      container.innerHTML = renderPanelMarkup(report, msg);
      bindPanel(container, draw);
    };
    draw('');
  }

  function closeModal() {
    if (activeModalEl) {
      activeModalEl.remove();
      activeModalEl = null;
    }
  }

  function openModal() {
    closeModal();
    const wrap = document.createElement('div');
    wrap.className = 'np-modal-backdrop';
    wrap.innerHTML = `
      <div class="np-modal" role="dialog" aria-modal="true" aria-label="Agente Auditor de Persistência">
        <div class="np-modal-head">
          <strong>Persistência & Backup 90 Dias</strong>
          <button type="button" class="np-close-btn" aria-label="Fechar">✕</button>
        </div>
        <div class="np-modal-body"></div>
      </div>`;
    wrap.onclick = (e) => { if (e.target === wrap) closeModal(); };
    wrap.querySelector('.np-close-btn').onclick = closeModal;
    document.body.appendChild(wrap);
    activeModalEl = wrap;
    mount(wrap.querySelector('.np-modal-body'));
  }

  // Automatic silent persistence audit & auto-heal on boot
  function scheduleBootAudit() {
    if (bootAuditDone) return;
    bootAuditDone = true;
    setTimeout(() => {
      try {
        const rep = runAudit();
        if (rep && rep.cloudReady && rep.counts.pending > 0) {
          root.NexusCloudSync?.flushWorkspaceToCloud?.().catch(() => {});
        }
      } catch {}
    }, 3500);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('load', scheduleBootAudit, { once: true });
  }

  root.NerviyPersistenceUi = {
    runAudit,
    mount,
    openModal,
    closeModal,
    getLastReport: () => lastReport,
  };
}(typeof window !== 'undefined' ? window : globalThis));
