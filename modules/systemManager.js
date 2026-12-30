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

  const MODULE_DEFS = [
    { id: 'chat', name: 'Chat Multiagente', critical: true, desc: 'Comunicação central com ORION CORE e agentes.' },
    { id: 'memory', name: 'Memória Persistente', critical: false, desc: 'Contexto categorizado local e sincronizado.' },
    { id: 'olho', name: 'OLHO Visão Computacional', critical: false, desc: 'Análise multimodal de imagens e quadros.' },
    { id: 'screen', name: 'Visão de Tela', critical: false, desc: 'Compartilhamento manual via getDisplayMedia.' },
    { id: 'projects', name: 'Projetos & Scanner', critical: false, desc: 'Gestão de projetos, Scanner e Digital Twin.' },
    { id: 'missions', name: 'Sistema de Missões', critical: false, desc: 'Decomposição e acompanhamento de tarefas.' },
    { id: 'skills', name: 'Central de Skills (18+5)', critical: false, desc: 'Ecossistema de ferramentas técnicas.' },
    { id: 'audio', name: 'Audio Reactor & Voz', critical: false, desc: 'Espectro Web Audio e entrada/saída de voz.' },
    { id: 'system', name: 'System Manager', critical: true, desc: 'Administração, integridade e diagnósticos.' },
  ];

  function mountSystemManager(container, api) {
    if (!container) return;
    const state = api.getState();
    const activeTab = state.systemTab || 'overview';
    const diag = state.lastDiagnostics || null;
    const health = state.health || {};

    const disabledSet = new Set(state.disabledModules || []);
    const activeModulesCount = MODULE_DEFS.filter((m) => !disabledSet.has(m.id)).length;
    const errors = state.errorLogs || [];
    const activities = state.activityLogs || [];

    const tabs = [
      { id: 'overview', label: 'Visão Geral' },
      { id: 'persistence', label: '🛡️ Persistência' },
      { id: 'gamehub', label: '🎮 Game Hub' },
      { id: 'router', label: '💰 Model Router & Custos' },
      { id: 'signals', label: 'Signal Center (Alertas)' },
      { id: 'health', label: 'Diagnóstico & IA' },
      { id: 'modules', label: 'Módulos (9/9)' },
      { id: 'maintenance', label: 'Manutenção' },
      { id: 'logs', label: 'Logs de Erro' },
      { id: 'integrity', label: 'Integridade & Arquivos' },
      { id: 'compliance', label: '⚖️ Consumidor & Conformidade' },
    ];

    if (typeof container._ghCleanup === 'function') {
      container._ghCleanup();
      container._ghCleanup = null;
    }

    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">ADMINISTRAÇÃO INTERNA · DADOS REAIS</p>
          <h1>NEXUS System Manager</h1>
          <p class="module-sub">Monitoramento verificável de backend, Game Hub, Model Router Free-First, módulos e integridade — sem métricas inventadas.</p>
        </div>
        <div class="module-actions">
          <button class="primary-btn" id="sysBtnVerify" type="button">VERIFICAR SISTEMA</button>
          <button class="secondary-btn" id="sysBtnGameHub" type="button">🎮 GAME HUB</button>
          <button class="secondary-btn" id="sysBtnRouter" type="button">💰 MODEL ROUTER</button>
          <button class="secondary-btn" id="sysBtnDiag" type="button">DIAGNÓSTICO</button>
          <button class="secondary-btn" id="sysBtnMaint" type="button">MANUTENÇÃO</button>
          <button class="secondary-btn" id="sysBtnBackup" type="button">BACKUP</button>
          <button class="secondary-btn" id="sysBtnLogs" type="button">LOGS</button>
          <button class="secondary-btn" data-nav="central" type="button">Voltar à Central</button>
        </div>
      </div>

      <div class="seg-tabs" role="tablist" aria-label="Seções do System Manager">
        ${tabs.map((t) => `
          <button class="seg-tab ${activeTab === t.id ? 'active' : ''}" data-sys-tab="${t.id}" type="button" role="tab" aria-selected="${activeTab === t.id}">${esc(t.label)}</button>
        `).join('')}
      </div>

      <div id="sysBody" class="sys-body"></div>
    `;

    container.querySelectorAll('[data-sys-tab]').forEach((btn) => {
      btn.onclick = () => {
        api.setSystemTab(btn.dataset.sysTab);
        mountSystemManager(container, api);
      };
    });
    container.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = () => api.navigate(btn.dataset.nav);
    });

    container.querySelector('#sysBtnVerify').onclick = () => api.runFullVerification().then(() => mountSystemManager(container, api));
    container.querySelector('#sysBtnGameHub').onclick = () => { api.setSystemTab('gamehub'); mountSystemManager(container, api); };
    container.querySelector('#sysBtnRouter').onclick = () => { api.setSystemTab('router'); mountSystemManager(container, api); };
    container.querySelector('#sysBtnDiag').onclick = () => { api.setSystemTab('health'); api.runFullVerification().then(() => mountSystemManager(container, api)); };
    container.querySelector('#sysBtnMaint').onclick = () => { api.setSystemTab('maintenance'); mountSystemManager(container, api); };
    container.querySelector('#sysBtnBackup').onclick = () => api.openSkill('backup-protocol');
    container.querySelector('#sysBtnLogs').onclick = () => { api.setSystemTab('logs'); mountSystemManager(container, api); };

    const body = container.querySelector('#sysBody');
    if (activeTab === 'overview') {
      renderOverview(body, api, state, diag, health, activeModulesCount, errors, activities);
    } else if (activeTab === 'persistence') {
      if (root.NerviyPersistenceUi?.mount) {
        root.NerviyPersistenceUi.mount(body);
      } else {
        body.innerHTML = '<div class="sys-card"><p>Carregando Agente Auditor de Persistência...</p></div>';
      }
    } else if (activeTab === 'gamehub') {
      renderGameHub(body, api, container);
    } else if (activeTab === 'router') {
      renderRouterCosts(body, api);
    } else if (activeTab === 'signals') {
      renderSignals(body, api, state);
    } else if (activeTab === 'health') {
      renderHealth(body, api, state, diag, health);
    } else if (activeTab === 'modules') {
      renderModules(body, api, disabledSet);
    } else if (activeTab === 'maintenance') {
      renderMaintenance(body, api, state, diag, health);
    } else if (activeTab === 'logs') {
      renderLogs(body, api, state, errors);
    } else if (activeTab === 'integrity') {
      renderIntegrity(body, api, diag);
    } else if (activeTab === 'compliance') {
      renderCompliance(body);
    }
  }

  function renderCompliance(body) {
    const checks = [
      { area: 'Comércio eletrônico', item: 'Identificação do fornecedor, descrição do serviço e preço total', state: 'PENDENTE', note: 'Os dados reais do fornecedor e o resumo pré-contratual ainda não estão configurados.' },
      { area: 'Cancelamento', item: 'Atendimento eletrônico para suspensão/cancelamento, confirmação imediata e resposta em até cinco dias', state: 'PENDENTE', note: 'Não foi encontrado um fluxo persistente de solicitações do consumidor.' },
      { area: 'Arrependimento', item: 'Pedido pelo mesmo meio usado na contratação e encaminhamento do estorno', state: 'NÃO IMPLEMENTADO', note: 'Não foi identificada integração operacional de cobrança e estorno.' },
      { area: 'Assinaturas pagas', item: 'Plano recorrente, renovação, cobrança, cancelamento e comprovantes', state: 'BLOQUEADO', note: 'Não foi encontrado gateway de assinatura recorrente. Não ativar planos pagos nem simular cancelamento.' },
      { area: 'LGPD', item: 'Acesso, correção, exportação, retenção e exclusão em todos os sistemas', state: 'PARCIAL', note: 'A exclusão atual não demonstra remoção em cascata de dados Firestore, sociais, locais e backups.' },
      { area: 'Armazenamento', item: 'Persistência, backup e restauração verificáveis', state: 'PENDENTE', note: 'O armazenamento em diretório temporário serverless não é persistência durável.' },
      { area: 'ECA Digital', item: 'Avaliação etária, proteção por padrão, supervisão parental, compras e denúncias', state: 'PENDENTE', note: 'A aplicabilidade deve ser avaliada para FLOCK, mensagens, perfis e recursos de IA.' },
      { area: 'Acessibilidade', item: 'Auditoria por teclado, leitor de tela, contraste, texto alternativo e movimento', state: 'PENDENTE', note: 'A existência de tema visual ou controles isolados não comprova conformidade.' },
      { area: 'SAC setorial', item: 'Verificar enquadramento no Decreto 13.135/2026', state: 'VERIFICAR ESCOPO', note: 'As regras setoriais de SAC não se aplicam automaticamente a todo SaaS ou aplicativo.' },
    ];
    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row"><div><h3>Prontidão legal — Brasil</h3><p class="panel-note">Diagnóstico técnico do repositório; não é certificação nem parecer jurídico. Estados pendentes exigem implementação, teste e revisão do responsável.</p></div><span class="badge-chip" style="border-color:#f59e0b;color:#fbbf24">REVISÃO NECESSÁRIA</span></div>
        <div class="check-list">
          ${checks.map((item) => `
            <div class="check-row" style="align-items:flex-start;gap:12px;flex-wrap:wrap">
              <div style="min-width:0;flex:1"><strong>${esc(item.area)} — ${esc(item.item)}</strong><p class="panel-note" style="margin:4px 0 0">${esc(item.note)}</p></div>
              <strong class="${item.state === 'BLOQUEADO' || item.state === 'NÃO IMPLEMENTADO' ? 'tone-err' : 'tone-warn'}">${esc(item.state)}</strong>
            </div>
          `).join('')}
        </div>
      </section>
      <section class="holo-panel">
        <h3>Regras essenciais para contratação digital</h3>
        <ul class="changelog-list">
          <li>Antes de contratar: identificar o fornecedor, explicar o serviço e exibir preço total, periodicidade e condições relevantes; permitir correção de erros e entregar cópia conservável do contrato.</li>
          <li>Cancelamento: disponibilizar atendimento eletrônico eficaz para suspensão/cancelamento, confirmar imediatamente o recebimento no mesmo meio e responder à demanda em até cinco dias, conforme o Decreto 7.962/2013.</li>
          <li>Arrependimento: nas hipóteses legais do art. 49 do CDC, observar o prazo de sete dias e permitir o pedido pela mesma ferramenta usada para contratar; processar e comunicar o estorno quando aplicável.</li>
          <li>Não confundir excluir uma conta, deixar de seguir um criador e cancelar uma assinatura financeira: são operações diferentes.</li>
          <li>Não oferecer cobrança recorrente até que exista um provedor real, webhook autenticado, registro durável, cancelamento efetivo e fluxo de estorno testado.</li>
        </ul>
      </section>
      <section class="holo-panel">
        <h3>Fontes oficiais para revisão</h3>
        <div class="check-list">
          <div class="check-row"><a href="https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm" target="_blank" rel="noopener noreferrer">Código de Defesa do Consumidor — Lei 8.078/1990</a></div>
          <div class="check-row"><a href="https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm" target="_blank" rel="noopener noreferrer">Decreto 7.962/2013 — comércio eletrônico</a></div>
          <div class="check-row"><a href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm" target="_blank" rel="noopener noreferrer">LGPD — Lei 13.709/2018</a></div>
          <div class="check-row"><a href="https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm" target="_blank" rel="noopener noreferrer">ECA Digital — Lei 15.211/2025</a></div>
          <div class="check-row"><a href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm" target="_blank" rel="noopener noreferrer">Lei Brasileira de Inclusão — Lei 13.146/2015</a></div>
          <div class="check-row"><a href="https://www.legisweb.com.br/legislacao/?id=486817" target="_blank" rel="noopener noreferrer">Lei RJ 11.028/2025 — acessibilidade de sites (confirmar publicação oficial)</a></div>
          <div class="check-row"><a href="https://www2.camara.leg.br/legin/fed/decret/2026/decreto-13135-9-outubro-2026-800053-publicacaooriginal-181591-pe.html" target="_blank" rel="noopener noreferrer">Decreto 13.135/2026 — SAC e campo de aplicação</a></div>
          <div class="check-row"><a href="https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares" target="_blank" rel="noopener noreferrer">ANPD — direitos dos titulares</a></div>
        </div>
        <p class="panel-note">A Lei estadual RJ 11.028/2025 deve ser conferida no Diário Oficial/ALERJ e sua incidência depende do estabelecimento da empresa no Estado. As regras do Decreto 13.135/2026 dependem do setor regulado.</p>
      </section>
    `;
  }

  function renderOverview(body, api, state, diag, health, activeModulesCount, errors, activities) {
    const providerLabel = health?.providers?.active
      ? (health.providers.active === 'infinall' ? 'Infinall IA' : health.providers.active.toUpperCase())
      : 'Motor Neural Free';

    const realCounts = [
      { label: 'Conversas', value: state.conversations.length },
      { label: 'Memórias', value: state.memory.length },
      { label: 'Projetos', value: state.projects.length },
      { label: 'Missões', value: state.missions.length },
      { label: 'Erros', value: errors.length },
      { label: 'Verificações', value: state.checksRun || 0 },
    ];
    const maxVal = Math.max(1, ...realCounts.map((c) => c.value));

    body.innerHTML = `
      <div class="holo-grid-4">
        <div class="holo-card">
          <span class="card-kicker">Aplicação</span>
          <strong class="card-metric ${health?.ok ? 'tone-ok' : 'tone-warn'}">${health?.ok ? '● Operacional' : '▲ Sem resposta'}</strong>
          <span class="card-meta">Versão ${esc(diag?.version || '2.1.0')} · Uptime local ${esc(api.formatDuration(Date.now() - state.sessionStartedAt))}</span>
        </div>
        <div class="holo-card">
          <span class="card-kicker">Backend & IA</span>
          <strong class="card-metric ${health?.configured ? 'tone-ok' : 'tone-warn'}">${health?.configured ? '● Conectado' : '▲ Pendente de Chave'}</strong>
          <span class="card-meta">Provedor ativo: ${esc(providerLabel)}</span>
        </div>
        <div class="holo-card">
          <span class="card-kicker">Módulos</span>
          <strong class="card-metric">${activeModulesCount} / ${MODULE_DEFS.length}</strong>
          <span class="card-meta">${MODULE_DEFS.length - activeModulesCount} desativado(s) manualmente</span>
        </div>
        <div class="holo-card">
          <span class="card-kicker">Erros & Backup</span>
          <strong class="card-metric ${errors.length ? 'tone-err' : 'tone-ok'}">${errors.length} erro(s)</strong>
          <span class="card-meta">Último backup: ${state.lastBackupAt ? new Date(state.lastBackupAt).toLocaleString('pt-BR') : 'Nenhum ainda'}</span>
        </div>
      </div>

      <div class="split-2">
        <section class="holo-panel">
          <h3>Distribuição Real de Dados na Sessão</h3>
          <p class="panel-note">Gráfico gerado exclusivamente com contadores reais armazenados no navegador/servidor.</p>
          <div class="real-bar-chart">
            ${realCounts.map((item) => `
              <div class="bar-row">
                <span class="bar-label">${esc(item.label)}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.round((item.value / maxVal) * 100)}%"></div></div>
                <span class="bar-val tabular-nums">${item.value}</span>
              </div>
            `).join('')}
          </div>
          <div class="panel-footer-meta">
            Última verificação: ${diag?.checkedAt ? new Date(diag.checkedAt).toLocaleString('pt-BR') : 'Clique em VERIFICAR SISTEMA'}
          </div>
        </section>

        <section class="holo-panel">
          <h3>Atividades Recentes do Sistema</h3>
          <div class="activity-feed">
            ${activities.length === 0 ? '<p class="empty-msg">Nenhuma atividade registrada ainda.</p>' : activities.slice(0, 10).map((act) => `
              <div class="feed-item">
                <span class="feed-time tabular-nums">${new Date(act.at).toLocaleTimeString('pt-BR')}</span>
                <span class="feed-mod">${esc(act.module)}</span>
                <span class="feed-text">${esc(act.message)}</span>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  }

  function renderHealth(body, api, state, diag, health) {
    const caps = {
      httpsOrLocalhost: window.isSecureContext,
      localStorage: (() => { try { localStorage.setItem('_nx_test', '1'); localStorage.removeItem('_nx_test'); return true; } catch { return false; } })(),
      getDisplayMedia: Boolean(navigator.mediaDevices?.getDisplayMedia),
      speechSynthesis: Boolean(window.speechSynthesis),
      speechRecognition: Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
      webAudio: Boolean(window.AudioContext || window.webkitAudioContext),
    };

    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Sondas de Endpoints Reais</h3>
          <div class="check-list">
            <div class="check-row">
              <span>GET /api/chat</span>
              <strong class="${health?.ok ? 'tone-ok' : 'tone-err'}">${health?.ok ? '200 OK' : 'Falha / Indisponível'}</strong>
            </div>
            <div class="check-row">
              <span>Infinall IA Studio (app.infinall.ai)</span>
              <strong class="${health?.providers?.infinall ? 'tone-ok' : 'tone-cyan'}">${health?.providers?.infinall ? 'Ponte Conectada' : 'Site Integrado'}</strong>
            </div>
            <div class="check-row">
              <span>Google Maps Platform</span>
              <strong class="${(health?.mapsConfigured || diag?.mapsConfigured) ? 'tone-ok' : 'tone-warn'}">${(health?.mapsConfigured || diag?.mapsConfigured) ? 'Configurado' : 'Pendente'}</strong>
            </div>
            <div class="check-row">
              <span>Servidor Wi-Fi Local (LAN Segura)</span>
              <strong class="${diag?.lanStatus?.wifiEnabled ? 'tone-ok' : 'tone-muted'}">${diag?.lanStatus?.serverless ? 'Modo Nuvem (Vercel)' : (diag?.lanStatus?.wifiEnabled ? `Ativo (${diag?.lanStatus?.lanUrls?.[0]?.url || 'porta 3000'})` : 'Pausado')}</strong>
            </div>
            <div class="check-row">
              <span>Provedor OpenAI (OPENAI_API_KEY + MODEL)</span>
              <strong class="${health?.providers?.openai ? 'tone-ok' : 'tone-muted'}">${health?.providers?.openai ? 'Configurado' : 'Não definido'}</strong>
            </div>
            <div class="check-row">
              <span>Proteção de Acesso (NEXUS_ACCESS_CODE)</span>
              <strong class="${health?.accessCodeRequired ? 'tone-ok' : 'tone-warn'}">${health?.accessCodeRequired ? 'Ativa (Cookie HttpOnly)' : 'Modo aberto (sem código no servidor)'}</strong>
            </div>
            <div class="check-row">
              <span>GET /api/system (Diagnóstico Servidor)</span>
              <strong class="${diag?.ok ? 'tone-ok' : 'tone-warn'}">${diag?.ok ? `OK · Node ${esc(diag.nodeVersion)} · Uptime ${diag.uptimeSeconds}s` : 'Aguardando verificação / autenticação'}</strong>
            </div>
          </div>
          <div class="panel-actions">
            <button class="primary-btn" id="runHealthNow" type="button">Executar Verificação Agora</button>
            <button class="secondary-btn" id="openInstallHubFromSys" data-app-only="1" hidden type="button">📶 Wi-Fi / App Hub / OTA</button>
            <button class="secondary-btn" id="exportDiagJson" type="button">Exportar Relatório JSON</button>
          </div>
        </section>

        <section class="holo-panel">
          <h3>Capacidades do Aparelho &amp; Limite Máximo de Arquivo (28 GB)</h3>
          <div class="check-list">
            <div class="check-row"><span>Contexto Seguro (HTTPS / Local Nativo)</span><strong class="${caps.httpsOrLocalhost ? 'tone-ok' : 'tone-err'}">${caps.httpsOrLocalhost ? 'Sim' : 'Não'}</strong></div>
            <div class="check-row"><span>Armazenamento Local (localStorage)</span><strong class="${caps.localStorage ? 'tone-ok' : 'tone-err'}">${caps.localStorage ? 'Disponível' : 'Bloqueado'}</strong></div>
            <div class="check-row"><span>Limite Máx. Arquivos/Apps (28 GB)</span><strong id="sysQuotaSummaryVal" class="tabular-nums tone-ok">Calculando…</strong></div>
            <div class="check-row"><span>Captura de Tela (getDisplayMedia)</span><strong class="${caps.getDisplayMedia ? 'tone-ok' : 'tone-warn'}">${caps.getDisplayMedia ? 'Suportada' : 'Indisponível neste dispositivo'}</strong></div>
            <div class="check-row"><span>Síntese de Voz (TTS) &amp; STT</span><strong class="${caps.speechSynthesis ? 'tone-ok' : 'tone-warn'}">${caps.speechSynthesis ? 'Suportados' : 'Parcial'}</strong></div>
            <div class="check-row"><span>Web Audio API (Audio Reactor)</span><strong class="${caps.webAudio ? 'tone-ok' : 'tone-warn'}">${caps.webAudio ? 'Disponível' : 'Indisponível'}</strong></div>
          </div>
          <div class="panel-actions" style="margin-top:10px;">
            <button class="secondary-btn btn-xs" id="sysClearLocalCachesBtn" type="button">Limpar Caches Locais</button>
          </div>
        </section>
      </div>
    `;

    const qEl = body.querySelector('#sysQuotaSummaryVal');
    if (qEl && window.NexusLocalDeviceEngine?.getDeviceStorageTelemetry) {
      window.NexusLocalDeviceEngine.getDeviceStorageTelemetry().then((q) => {
        if (qEl.isConnected) {
          qEl.textContent = `${q.usedLabel} / ${q.capLabel} (${q.usagePercent.toFixed(1)}%)`;
        }
      }).catch(() => {});
    }
    const clearCacheBtn = body.querySelector('#sysClearLocalCachesBtn');
    if (clearCacheBtn) {
      clearCacheBtn.onclick = async () => {
        if (window.NexusLocalDeviceEngine?.clearDeviceStorageBucket) {
          const q = await window.NexusLocalDeviceEngine.clearDeviceStorageBucket('all');
          if (qEl) qEl.textContent = `${q.usedLabel} / ${q.capLabel} (${q.usagePercent.toFixed(1)}%)`;
        }
      };
    }

    body.querySelector('#runHealthNow').onclick = () => api.runFullVerification().then(() => mountSystemManager(body.closest('#view-system'), api));
    const openHubBtn = body.querySelector('#openInstallHubFromSys');
    if (openHubBtn) openHubBtn.onclick = () => window.NexusOpenInstallModal?.('wifi');
    body.querySelector('#exportDiagJson').onclick = () => {
      api.downloadJson(`nexus-diagnostico-${Date.now()}.json`, {
        exportedAt: new Date().toISOString(),
        health,
        serverDiagnostics: diag,
        browserCapabilities: caps,
        errorsCount: state.errorLogs.length,
      });
    };
  }

  function renderModules(body, api, disabledSet) {
    body.innerHTML = `
      <section class="holo-panel">
        <h3>Controle de Módulos</h3>
        <p class="panel-note">Módulos críticos permanecem protegidos contra desligamento automático. Desativar um módulo oculta seu uso sem apagar seus dados.</p>
        <div class="module-grid">
          ${MODULE_DEFS.map((mod) => {
            const disabled = disabledSet.has(mod.id);
            return `
              <div class="mod-row">
                <div>
                  <strong>${esc(mod.name)}</strong>
                  <div class="mod-desc">${esc(mod.desc)}</div>
                </div>
                <div class="mod-controls">
                  <span class="${disabled ? 'tone-warn' : 'tone-ok'}">${disabled ? 'Desativado' : 'Ativo'}</span>
                  ${mod.critical
                    ? '<span class="mod-lock">Crítico</span>'
                    : `<button class="secondary-btn" data-toggle-mod="${mod.id}" type="button">${disabled ? 'Reativar' : 'Desativar'}</button>`}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;

    body.querySelectorAll('[data-toggle-mod]').forEach((btn) => {
      btn.onclick = () => {
        api.toggleModule(btn.dataset.toggleMod);
        mountSystemManager(body.closest('#view-system'), api);
      };
    });
  }

  function renderMaintenance(body, api, state, diag, health) {
    const suggestions = [];
    if (!health?.configured) {
      suggestions.push({
        id: 'cfg-ai',
        severity: 'Alta',
        title: 'Provedor de IA não configurado no servidor',
        detail: 'Configure OPENROUTER_API_KEY, INFINALL_API_KEY ou uma ponte compatível no Cofre de IAs em Configurações para habilitar respostas de IA.',
        actionLabel: null,
      });
    }
    if (!health?.accessCodeRequired) {
      suggestions.push({
        id: 'cfg-auth',
        severity: 'Média',
        title: 'Proteção por código de acesso não definida',
        detail: 'Defina NEXUS_ACCESS_CODE no ambiente do servidor para restringir o acesso ao site e às rotas /api/*.',
        actionLabel: null,
      });
    }
    if ((state.errorLogs || []).length > 0) {
      suggestions.push({
        id: 'clear-errs',
        severity: 'Baixa',
        title: `${state.errorLogs.length} registro(s) no histórico de erros`,
        detail: 'Exporte ou arquive um backup antes de limpar os logs antigos.',
        actionLabel: 'Fazer Backup e Limpar Logs',
      });
    }
    if (!diag?.hasPersistedState) {
      suggestions.push({
        id: 'sync-srv',
        severity: 'Baixa',
        title: 'Sincronização com armazenamento do servidor pendente',
        detail: 'Salve uma cópia dos seus projetos, memórias e cards no armazenamento do servidor atual.',
        actionLabel: 'Sincronizar Agora',
      });
    }

    body.innerHTML = `
      <section class="holo-panel">
        <h3>Central de Manutenção Autorizada</h3>
        <p class="panel-note">Nenhuma alteração destrutiva é executada sem confirmação. Um backup automático é gerado antes de limpezas.</p>
        <div class="maint-list">
          ${suggestions.length === 0 ? '<p class="tone-ok">● Nenhum problema pendente detectado.</p>' : suggestions.map((s) => `
            <div class="maint-item">
              <div>
                <strong>[${esc(s.severity)}] ${esc(s.title)}</strong>
                <p>${esc(s.detail)}</p>
              </div>
              ${s.actionLabel ? `<button class="primary-btn" data-maint-act="${s.id}" type="button">${esc(s.actionLabel)}</button>` : ''}
            </div>
          `).join('')}
        </div>
        <div class="panel-actions">
          <button class="secondary-btn" id="maintSyncServer" type="button">Sincronizar Estado no Servidor</button>
          <button class="secondary-btn" id="maintExportBackup" type="button">Gerar Backup Completo (.json)</button>
        </div>
      </section>
    `;

    body.querySelectorAll('[data-maint-act]').forEach((btn) => {
      btn.onclick = async () => {
        const act = btn.dataset.maintAct;
        if (act === 'clear-errs') {
          if (btn.dataset.armed !== '1') {
            btn.dataset.armed = '1';
            btn.textContent = 'Confirmar Backup & Limpeza';
            setTimeout(() => {
              if (btn.isConnected && btn.dataset.armed === '1') {
                btn.dataset.armed = '0';
                btn.textContent = 'Fazer Backup e Limpar Logs';
              }
            }, 4000);
            return;
          }
          api.exportBackupBundle();
          api.clearErrorLogs();
        } else if (act === 'sync-srv') {
          await api.syncStateToServer(true);
        }
        mountSystemManager(body.closest('#view-system'), api);
      };
    });
    body.querySelector('#maintSyncServer').onclick = () => api.syncStateToServer(true).then(() => mountSystemManager(body.closest('#view-system'), api));
    body.querySelector('#maintExportBackup').onclick = () => api.exportBackupBundle();
  }

  function renderLogs(body, api, state, errors) {
    const filter = state.errorFilter || 'all';
    const filtered = errors.filter((e) => filter === 'all' || e.category === filter);

    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Histórico de Erros</h3>
          <div class="panel-actions">
            <select id="errFilter" aria-label="Filtrar erros por categoria">
              <option value="all" ${filter === 'all' ? 'selected' : ''}>Todas categorias</option>
              <option value="API" ${filter === 'API' ? 'selected' : ''}>API</option>
              <option value="Visão" ${filter === 'Visão' ? 'selected' : ''}>Visão</option>
              <option value="Armazenamento" ${filter === 'Armazenamento' ? 'selected' : ''}>Armazenamento</option>
              <option value="Sistema" ${filter === 'Sistema' ? 'selected' : ''}>Sistema</option>
            </select>
            <button class="secondary-btn" id="exportErrJson" type="button">Exportar JSON</button>
            <button class="secondary-btn" id="exportErrCsv" type="button">Exportar CSV</button>
            <button class="danger-btn" id="clearErrBtn" type="button">Limpar Logs</button>
          </div>
        </div>
        <div class="log-table">
          ${filtered.length === 0 ? '<p class="empty-msg">Nenhum erro registrado nesta categoria.</p>' : filtered.map((e) => `
            <div class="log-row">
              <span class="tabular-nums">${new Date(e.at).toLocaleString('pt-BR')}</span>
              <strong>${esc(e.category)} · ${esc(e.module)}</strong>
              <span>${esc(e.message)}</span>
              <small>${esc(e.hint || '')}</small>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    body.querySelector('#errFilter').onchange = (e) => {
      api.setErrorFilter(e.target.value);
      mountSystemManager(body.closest('#view-system'), api);
    };
    body.querySelector('#exportErrJson').onclick = () => api.downloadJson(`nexus-errors-${Date.now()}.json`, filtered);
    body.querySelector('#exportErrCsv').onclick = () => {
      const header = 'data,categoria,modulo,descricao,sugestao\n';
      const rows = filtered.map((e) => [
        new Date(e.at).toISOString(),
        e.category,
        e.module,
        String(e.message).replace(/"/g, '""'),
        String(e.hint || '').replace(/"/g, '""'),
      ].map((col) => `"${col}"`).join(',')).join('\n');
      api.downloadText(`nexus-errors-${Date.now()}.csv`, header + rows, 'text/csv;charset=utf-8');
    };
    const clearBtn = body.querySelector('#clearErrBtn');
    clearBtn.onclick = () => {
      if (clearBtn.dataset.armed !== '1') {
        clearBtn.dataset.armed = '1';
        clearBtn.textContent = 'Confirmar Limpeza';
        setTimeout(() => {
          if (clearBtn.isConnected && clearBtn.dataset.armed === '1') {
            clearBtn.dataset.armed = '0';
            clearBtn.textContent = 'Limpar Logs';
          }
        }, 4000);
        return;
      }
      api.clearErrorLogs();
      mountSystemManager(body.closest('#view-system'), api);
    };
  }

  function renderIntegrity(body, api, diag) {
    const files = diag?.integrity?.files || [];
    body.innerHTML = `
      <div class="split-2">
        <section class="holo-panel">
          <h3>Verificação de Integridade dos Arquivos</h3>
          ${files.length === 0 ? '<p class="empty-msg">Clique em VERIFICAR SISTEMA para consultar o servidor.</p>' : `
            <div class="check-list">
              ${files.map((f) => `
                <div class="check-row">
                  <span>${esc(f.file)}</span>
                  <strong class="${f.exists ? 'tone-ok' : 'tone-err'}">${f.exists ? `OK (${f.size} B)` : 'Ausente'}</strong>
                </div>
              `).join('')}
            </div>
          `}
        </section>

        <section class="holo-panel">
          <h3>Update Center & Versão</h3>
          <div class="check-list">
            <div class="check-row"><span>Versão Atual</span><strong>NEXUS-ORION v2.1.0</strong></div>
            <div class="check-row"><span>Arquitetura</span><strong>Multiagente + Streaming SSE + 18 Skills + 5 Extras</strong></div>
            <div class="check-row"><span>Fonte de Atualização</span><span class="tone-muted">Repositório GitHub (sem auto-alteração silenciosa)</span></div>
          </div>
          <h4>Registro de Alterações (v2.1.0)</h4>
          <ul class="changelog-list">
            <li>Backend dual com streaming SSE (@google/genai + fallback OpenAI) e compatibilidade Vercel.</li>
            <li>State Observer global sincronizando Globo, WaveBars e HUD ao estado real da API.</li>
            <li>Globo 3D holográfico 4K com malha continental, flares polares e pedestal de 10 anéis.</li>
            <li>Visão de Tela com detecção de compatibilidade Android/HTTPS e captura manual.</li>
            <li>18 Skills integradas, 5 Recursos Extras e NEXUS System Manager.</li>
          </ul>
        </section>
      </div>
    `;
  }

  function renderSignals(body, api, state) {
    const signals = state.signals || [];
    const filter = state.signalFilter || 'all';
    const filtered = signals.filter((s) => {
      if (filter === 'unread') return !s.read;
      if (filter === 'important') return s.level === 'important';
      return true;
    });

    body.innerHTML = `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Signal Center — Alertas & Notificações (${signals.filter((s) => !s.read).length} não lidas)</h3>
          <div class="inline-btns">
            <button class="secondary-btn" id="sigMarkAllReadBtn" type="button">Marcar Todas Lidas</button>
            <button class="secondary-btn" id="sigClearReadBtn" type="button">Limpar Notificações</button>
          </div>
        </div>
        <div class="seg-tabs" style="margin:12px 0">
          <button class="seg-tab ${filter === 'all' ? 'active' : ''}" data-sig-f="all" type="button">Todas (${signals.length})</button>
          <button class="seg-tab ${filter === 'unread' ? 'active' : ''}" data-sig-f="unread" type="button">Não lidas (${signals.filter((s) => !s.read).length})</button>
          <button class="seg-tab ${filter === 'important' ? 'active' : ''}" data-sig-f="important" type="button">Importantes</button>
        </div>
        <div class="list-stack">
          ${filtered.length === 0 ? '<p class="empty-msg">Nenhum sinal ou alerta registrado no momento.</p>' : filtered.map((s) => `
            <article class="signal-item ${s.read ? 'read' : 'unread'}">
              <div class="panel-head-row">
                <span class="signal-tag">${esc(s.source || 'Sistema')}</span>
                <span class="tone-muted">${new Date(s.createdAt).toLocaleTimeString('pt-BR')}</span>
              </div>
              <h4>${esc(s.title)}</h4>
              <p>${esc(s.body || s.message || '')}</p>
              ${!s.read ? `<button class="secondary-btn sig-read-btn" data-sig-read="${s.id}" type="button">Marcar como lida</button>` : ''}
            </article>
          `).join('')}
        </div>
      </section>
    `;

    body.querySelectorAll('[data-sig-f]').forEach((b) => {
      b.onclick = () => {
        api.setSignalFilter(b.dataset.sigF);
        renderSignals(body, api, api.getState());
      };
    });
    body.querySelector('#sigMarkAllReadBtn').onclick = () => {
      api.markAllSignalsRead();
      renderSignals(body, api, api.getState());
    };
    body.querySelector('#sigClearReadBtn').onclick = () => {
      signals.forEach((s) => api.deleteSignal(s.id));
      renderSignals(body, api, api.getState());
    };
    body.querySelectorAll('[data-sig-read]').forEach((b) => {
      b.onclick = () => {
        api.markSignalRead(b.dataset.sigRead);
        renderSignals(body, api, api.getState());
      };
    });
  }

  function renderGameHub(body, api, rootContainer) {
    const GH = root.NexusGameHubCore;
    const bridge = typeof window !== 'undefined' ? window.NexusAndroid : null;
    const androidNative = Boolean(bridge && typeof bridge.isAndroidNative === 'function' && bridge.isAndroidNative());
    const PROFILE_KEY = 'nexus_gamehub_profile_v1';
    const GUARD_KEY = 'nexus_gamehub_touch_guard_v1';

    let savedProfile = 'BALANCEADO';
    let touchGuardEnabled = false;
    try {
      savedProfile = localStorage.getItem(PROFILE_KEY) || 'BALANCEADO';
      touchGuardEnabled = localStorage.getItem(GUARD_KEY) === '1';
    } catch {}
    document.body.classList.toggle('nexus-touch-guard', touchGuardEnabled);

    const activeProfile = GH ? GH.normalizeGameProfile(savedProfile) : { id: savedProfile, label: savedProfile, targetFps: 60, dprCap: 1.35, graphicsPreset: 'medio', desc: '' };

    let initialHz = null;
    let initialThermal = { supported: false, label: 'NOT_SUPPORTED' };
    let initialBatteryPct = null;
    let dndGranted = false;
    let dndEnabled = false;
    let installedApps = [];

    if (androidNative) {
      try {
        const hz = Number(bridge.getDisplayRefreshRate?.());
        if (Number.isFinite(hz) && hz > 0) initialHz = Math.round(hz);
      } catch {}
      try {
        const th = JSON.parse(bridge.getThermalStatusJson?.() || '{}');
        if (th && typeof th.supported === 'boolean') initialThermal = th;
      } catch {}
      try {
        const bat = Number(bridge.getBatteryLevel?.());
        if (Number.isFinite(bat) && bat >= 0) initialBatteryPct = Math.round(bat);
      } catch {}
      try {
        dndGranted = Boolean(bridge.hasDndPermission?.());
      } catch {}
      try {
        const apps = JSON.parse(bridge.detectInstalledAppsJson?.() || '[]');
        if (Array.isArray(apps)) installedApps = apps;
      } catch {}
    }

    const ghState = {
      screenHz: initialHz,
      measuredFps: null,
      batteryPct: initialBatteryPct,
      batteryCharging: null,
      thermalSupported: Boolean(initialThermal.supported),
      thermalLabel: initialThermal.label || 'NOT_SUPPORTED',
      dndGranted,
      dndEnabled,
      activeProfile,
      touchGuardEnabled,
    };

    function badgeClass(status) {
      if (status === 'ONLINE') return 'is-online';
      if (status === 'PERMISSION_REQUIRED') return 'is-perm';
      return 'is-unsupported';
    }

    function paint() {
      const diag = GH
        ? GH.buildGameHubDiagnostics({
          androidNative,
          screenHz: ghState.screenHz,
          measuredNexusFps: ghState.measuredFps,
          batteryPct: ghState.batteryPct,
          batteryCharging: ghState.batteryCharging,
          thermalSupported: ghState.thermalSupported,
          thermalLabel: ghState.thermalLabel,
          dndGranted: ghState.dndGranted,
          activeProfile: ghState.activeProfile.id,
          touchGuardEnabled: ghState.touchGuardEnabled,
        })
        : { capabilities: [], screenHzSource: 'UNAVAILABLE', activeProfile: ghState.activeProfile };

      const profiles = GH ? Object.values(GH.RENDERER_PROFILES) : [ghState.activeProfile];
      const hzDisplay = ghState.screenHz !== null
        ? `${ghState.screenHz} Hz`
        : 'Medindo…';
      const hzSub = diag.screenHzSource === 'ANDROID_DISPLAY_API'
        ? 'API nativa Display.getRefreshRate()'
        : (diag.screenHzSource === 'MEASURED_RAF' ? 'Estimativa navegador (cadência rAF)' : 'Aguardando quadros rAF');
      const fpsDisplay = ghState.measuredFps !== null ? `${ghState.measuredFps} FPS` : 'Medindo…';
      const batDisplay = ghState.batteryPct !== null
        ? `${ghState.batteryPct}%${ghState.batteryCharging === true ? ' ⚡' : ''}`
        : 'NOT_SUPPORTED';

      body.innerHTML = `
        <div class="holo-grid-4">
          <div class="holo-card">
            <span class="card-kicker">Taxa da Tela (Hz)</span>
            <strong class="card-metric tabular-nums" id="ghScreenHzVal">${esc(hzDisplay)}</strong>
            <span class="card-meta" id="ghScreenHzMeta">${esc(hzSub)}</span>
          </div>
          <div class="holo-card">
            <span class="card-kicker">FPS Real do NEXUS</span>
            <strong class="card-metric tone-cyan tabular-nums" id="ghLiveFpsVal">${esc(fpsDisplay)}</strong>
            <span class="card-meta">Medição ao vivo via requestAnimationFrame</span>
          </div>
          <div class="holo-card">
            <span class="card-kicker">Bateria</span>
            <strong class="card-metric ${ghState.batteryPct !== null ? 'tone-ok' : 'tone-muted'} tabular-nums" id="ghBatteryVal">${esc(batDisplay)}</strong>
            <span class="card-meta" id="ghBatteryMeta">${ghState.batteryPct !== null ? (androidNative ? 'BatteryManager Android' : 'Navigator Battery API') : 'Indisponível neste navegador'}</span>
          </div>
          <div class="holo-card">
            <span class="card-kicker">Térmica do Sistema</span>
            <strong class="card-metric ${ghState.thermalSupported ? 'tone-ok' : 'tone-muted'}">${esc(ghState.thermalLabel)}</strong>
            <span class="card-meta">${ghState.thermalSupported ? 'PowerManager Thermal API' : 'NOT_SUPPORTED no navegador web'}</span>
          </div>
        </div>

        <div class="split-2" style="margin-top:14px;">
          <section class="holo-panel">
            <h3>Perfis do Renderizador NEXUS &amp; Trava de Bordas</h3>
            <p class="panel-note">Ajusta o FPS alvo, DPR e pós-processamento exclusivamente do renderizador 3D/HUD do NEXUS (não altera jogos externos).</p>
            <div class="gh-profile-grid">
              ${profiles.map((p) => `
                <button type="button" class="gh-profile-btn ${ghState.activeProfile.id === p.id ? 'active' : ''}" data-gh-profile="${esc(p.id)}">
                  <strong>${esc(p.label)}</strong>
                  <small class="tone-cyan tabular-nums">Alvo ${p.targetFps} FPS · DPR ${p.dprCap}x</small>
                  <span style="font-size:11px;color:#94a3b8;">${esc(p.desc)}</span>
                </button>
              `).join('')}
            </div>

            <div class="check-row" style="margin-top:14px;">
              <div>
                <strong>Trava de Toque Acidental &amp; Tela Ativa</strong>
                <div class="mod-desc">Bloqueia pull-to-refresh / overscroll nas bordas do NEXUS e mantém a tela acesa no APK.</div>
              </div>
              <button type="button" class="${ghState.touchGuardEnabled ? 'primary-btn' : 'secondary-btn'} btn-xs" id="ghToggleTouchGuard">
                ${ghState.touchGuardEnabled ? '● Ativada' : 'Ativar Trava'}
              </button>
            </div>

            <div class="check-row" style="margin-top:10px;">
              <div>
                <strong>Modo Não Perturbe (APK Android)</strong>
                <div class="mod-desc">${androidNative ? (ghState.dndGranted ? 'Permissão de acesso à política de notificações concedida.' : 'Requer autorização manual do sistema Android.') : 'NOT_SUPPORTED no navegador padrão.'}</div>
              </div>
              ${androidNative
                ? (ghState.dndGranted
                    ? `<button type="button" class="${ghState.dndEnabled ? 'primary-btn' : 'secondary-btn'} btn-xs" id="ghToggleDndBtn">${ghState.dndEnabled ? '🔇 DND Ligado' : '🔔 Ativar DND'}</button>`
                    : `<button type="button" class="secondary-btn btn-xs" id="ghReqDndBtn">🔓 Conceder Permissão</button>`)
                : `<span class="gh-cap-status is-unsupported">NOT_SUPPORTED</span>`}
            </div>
          </section>

          <section class="holo-panel">
            <h3>Lançador de Jogos / Apps (Android Bridge)</h3>
            <p class="panel-note">Executa aplicativos instalados diretamente via Intent nativa quando rodando no APK NERVIY-NERO.</p>
            ${!androidNative ? `
              <div class="creator-locked-notice" style="margin-top:10px;">
                <strong>Status: NOT_SUPPORTED neste navegador web.</strong>
                <span> Por isolamento de segurança do browser, o lançamento de pacotes nativos (<code>launchAppPackage</code>) opera somente no APK Android.</span>
              </div>
            ` : `
              <div class="form-grid" style="margin-top:10px;">
                <label>Package Name Android
                  <input type="text" id="ghLaunchPkgInput" placeholder="Ex.: com.roblox.client" value="com.roblox.client">
                </label>
              </div>
              <div class="panel-actions" style="margin-top:8px;">
                <button type="button" class="primary-btn btn-xs" id="ghLaunchPkgBtn">🚀 Abrir App / Jogo</button>
              </div>
              ${installedApps.length ? `
                <div class="list-stack" style="margin-top:10px;max-height:150px;overflow-y:auto;">
                  ${installedApps.map((app) => `
                    <div class="check-row">
                      <span><strong>${esc(app.label)}</strong> <small class="tone-muted">(${esc(app.packageName)})</small></span>
                      <button type="button" class="secondary-btn btn-xs" data-gh-launch="${esc(app.packageName)}">Abrir</button>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            `}
          </section>
        </div>

        <section class="holo-panel" style="margin-top:14px;">
          <h3>Matriz Honesta de Capacidades (Sem Métricas Falsas)</h3>
          <p class="panel-note">Recursos que dependem de privilégios de sistema ou drivers de GPU externos são marcados explicitamente como <code>NOT_SUPPORTED</code>.</p>
          <div class="gh-cap-list">
            ${diag.capabilities.map((cap) => `
              <div class="gh-cap-row">
                <div>
                  <strong>${esc(cap.label)}</strong>
                  <div class="mod-desc">${esc(cap.detail)}</div>
                </div>
                <span class="gh-cap-status ${badgeClass(cap.status)}">${esc(cap.status)}</span>
              </div>
            `).join('')}
          </div>
        </section>
      `;

      body.querySelectorAll('[data-gh-profile]').forEach((btn) => {
        btn.onclick = () => {
          const next = GH ? GH.normalizeGameProfile(btn.dataset.ghProfile) : { id: btn.dataset.ghProfile, targetFps: 60, dprCap: 1.35, graphicsPreset: 'medio' };
          ghState.activeProfile = next;
          try { localStorage.setItem(PROFILE_KEY, next.id); } catch {}
          api.applyGameHubProfile?.(next);
          api.toast?.(`Perfil do renderizador NEXUS alterado para ${next.id} (${next.targetFps} FPS).`);
          paint();
        };
      });

      body.querySelector('#ghToggleTouchGuard')?.addEventListener('click', () => {
        ghState.touchGuardEnabled = !ghState.touchGuardEnabled;
        try { localStorage.setItem(GUARD_KEY, ghState.touchGuardEnabled ? '1' : '0'); } catch {}
        document.body.classList.toggle('nexus-touch-guard', ghState.touchGuardEnabled);
        try { bridge?.setKeepScreenOn?.(ghState.touchGuardEnabled); } catch {}
        api.toast?.(ghState.touchGuardEnabled ? 'Trava de bordas e tela ativa ativada no NEXUS.' : 'Trava de bordas desativada.');
        paint();
      });

      body.querySelector('#ghReqDndBtn')?.addEventListener('click', () => {
        bridge?.requestDndPermission?.();
        api.toast?.('Abrindo permissões de Não Perturbe no Android...');
      });

      body.querySelector('#ghToggleDndBtn')?.addEventListener('click', () => {
        const nextDnd = !ghState.dndEnabled;
        const ok = Boolean(bridge?.setDndEnabled?.(nextDnd));
        if (ok) {
          ghState.dndEnabled = nextDnd;
          api.toast?.(nextDnd ? 'Modo Não Perturbe ativado.' : 'Modo Não Perturbe desativado.');
        } else {
          ghState.dndGranted = Boolean(bridge?.hasDndPermission?.());
          api.toast?.('Permissão Não Perturbe necessária nas configurações do Android.');
        }
        paint();
      });

      body.querySelector('#ghLaunchPkgBtn')?.addEventListener('click', () => {
        const pkg = body.querySelector('#ghLaunchPkgInput')?.value.trim() || '';
        if (!pkg) return;
        const ok = Boolean(bridge?.launchAppPackage?.(pkg));
        api.toast?.(ok ? `Abrindo ${pkg}...` : `Pacote ${pkg} não encontrado neste aparelho.`);
      });

      body.querySelectorAll('[data-gh-launch]').forEach((b) => {
        b.onclick = () => {
          const pkg = b.dataset.ghLaunch;
          const ok = Boolean(bridge?.launchAppPackage?.(pkg));
          api.toast?.(ok ? `Abrindo ${pkg}...` : `Falha ao abrir ${pkg}.`);
        };
      });
    }

    paint();

    // Real Battery Web API probe (non-synthetic)
    if (!androidNative && typeof navigator !== 'undefined' && typeof navigator.getBattery === 'function') {
      navigator.getBattery().then((bat) => {
        if (!body.isConnected) return;
        const syncBat = () => {
          ghState.batteryPct = Math.round(bat.level * 100);
          ghState.batteryCharging = Boolean(bat.charging);
          const el = body.querySelector('#ghBatteryVal');
          if (el) {
            el.textContent = `${ghState.batteryPct}%${ghState.batteryCharging ? ' ⚡' : ''}`;
            el.classList.remove('tone-muted');
            el.classList.add('tone-ok');
          }
          const metaEl = body.querySelector('#ghBatteryMeta');
          if (metaEl) metaEl.textContent = 'Navigator Battery API';
        };
        syncBat();
      }).catch(() => {});
    }

    // Live rAF FPS + Screen Refresh Rate measurement (stops automatically on unmount)
    let rafId = null;
    let lastTs = performance.now();
    let frameCount = 0;
    let bucketStart = lastTs;
    const intervals = [];

    function tick(now) {
      if (!body.isConnected || !rootContainer?.isConnected) {
        rafId = null;
        return;
      }
      const delta = now - lastTs;
      lastTs = now;
      if (delta > 1 && delta < 120) {
        intervals.push(delta);
        if (intervals.length > 40) intervals.shift();
      }
      frameCount++;
      const elapsed = now - bucketStart;
      if (elapsed >= 600) {
        ghState.measuredFps = Math.round((frameCount * 1000) / elapsed);
        const fpsEl = body.querySelector('#ghLiveFpsVal');
        if (fpsEl) fpsEl.textContent = `${ghState.measuredFps} FPS`;

        if (!androidNative && GH && intervals.length >= 8) {
          const est = GH.estimateHzFromSamples(intervals);
          if (est.hz && est.hz !== ghState.screenHz) {
            ghState.screenHz = est.hz;
            const hzEl = body.querySelector('#ghScreenHzVal');
            if (hzEl) hzEl.textContent = `${ghState.screenHz} Hz`;
            const hzMeta = body.querySelector('#ghScreenHzMeta');
            if (hzMeta) hzMeta.textContent = 'Estimativa navegador (cadência rAF)';
          }
        }
        frameCount = 0;
        bucketStart = now;
      }
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);

    rootContainer._ghCleanup = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
  }

  async function renderRouterCosts(body, api) {
    const GH = root.NexusGameHubCore;
    body.innerHTML = '<div class="holo-panel"><p class="panel-note">Consultando Model Router Free-First, orçamentos de tokens e disponibilidade do NEXUS CORE…</p></div>';
    const fn = typeof api.apiFetch === 'function' ? api.apiFetch : fetch;
    try {
      const r = await fn('/api/nexus-agent?action=overview');
      const ov = await r.json().catch(() => ({}));
      if (!r.ok) {
        body.innerHTML = `
          <div class="holo-panel">
            <h3>Model Router &amp; Controle de Custos</h3>
            <p class="tone-warn">${esc(ov.error || 'Faça login para visualizar quotas de tokens por rota e tarefas persistentes.')}</p>
            <div class="panel-actions" style="margin-top:10px;">
              <button type="button" class="primary-btn btn-xs" id="routerLoginBtn">Entrar / Abrir Conta</button>
            </div>
          </div>
        `;
        body.querySelector('#routerLoginBtn')?.addEventListener('click', () => api.openAuth?.());
        return;
      }

      const summary = GH
        ? GH.summarizeRouterCosts(ov.routerCatalog || [], ov.tasks || [])
        : {
          freeRoutesReady: (ov.routerCatalog || []).filter((x) => x.tier === 'FREE' && x.configured).length,
          paidRoutesReady: (ov.routerCatalog || []).filter((x) => x.tier === 'PAID' && x.configured).length,
          totalTokensUsed: 0,
          totalTokenBudget: 0,
          monthlyFreeTokens: 0,
          catalog: ov.routerCatalog || [],
        };
      const core = ov.nexusCore || { connected: false, status: 'OFFLINE', url: 'http://127.0.0.1:4000' };

      body.innerHTML = `
        <div class="holo-grid-4">
          <div class="holo-card">
            <span class="card-kicker">Política do Roteador</span>
            <strong class="card-metric tone-ok">Free-First</strong>
            <span class="card-meta">Rotas pagas exigem confirmação 402 explícita</span>
          </div>
          <div class="holo-card">
            <span class="card-kicker">Rotas Gratuitas Ativas</span>
            <strong class="card-metric tone-cyan tabular-nums">${summary.freeRoutesReady}</strong>
            <span class="card-meta">Consumo mensal gratuito: ${summary.monthlyFreeTokens.toLocaleString('pt-BR')} tokens</span>
          </div>
          <div class="holo-card">
            <span class="card-kicker">Rotas Pagas Configuradas</span>
            <strong class="card-metric ${summary.paidRoutesReady > 0 ? 'tone-warn' : 'tone-muted'} tabular-nums">${summary.paidRoutesReady}</strong>
            <span class="card-meta">Bloqueadas contra cobrança silenciosa</span>
          </div>
          <div class="holo-card">
            <span class="card-kicker">Tokens em Tarefas</span>
            <strong class="card-metric tabular-nums">${summary.totalTokensUsed.toLocaleString('pt-BR')}</strong>
            <span class="card-meta">Orçamento acumulado: ${summary.totalTokenBudget.toLocaleString('pt-BR')}</span>
          </div>
        </div>

        <div class="split-2" style="margin-top:14px;">
          <section class="holo-panel">
            <div class="panel-head-row">
              <h3>Catálogo Real de Modelos &amp; Tier de Custo</h3>
              <span class="badge-chip tone-ok">ZERO COBRANÇA AUTOMÁTICA</span>
            </div>
            <div class="list-stack" style="max-height:320px;overflow-y:auto;margin-top:10px;">
              ${summary.catalog.map((m) => {
                const isPaid = m.tier === 'PAID';
                return `
                  <div class="archive-item">
                    <div class="panel-head-row">
                      <strong>${esc(m.label || m.id)}</strong>
                      <span class="gh-cap-status ${isPaid ? 'is-perm' : 'is-online'}">${isPaid ? 'PAGO · CONFIRMAÇÃO 402' : 'GRATUITO · R$ 0'}</span>
                    </div>
                    <small class="tone-muted">Provedor: ${esc(m.provider)} · Configurado: ${m.configured ? 'Sim' : 'Não'} · Uso mensal: ${Number(m.usageTokensMonth || 0).toLocaleString('pt-BR')} tokens</small>
                  </div>
                `;
              }).join('')}
            </div>
            <div class="panel-actions" style="margin-top:10px;">
              <button type="button" class="secondary-btn btn-xs" id="routerOpenSettingsBtn">⚙ Configurar Cofre de IAs</button>
              <button type="button" class="secondary-btn btn-xs" id="routerOpenEvolutionBtn">🧬 Abrir Console Agent Core</button>
            </div>
          </section>

          <section class="holo-panel">
            <div class="panel-head-row">
              <h3>Conexão NEXUS CORE (Fastify + PostgreSQL)</h3>
              <span class="gh-cap-status ${core.connected ? 'is-online' : 'is-perm'}">${esc(core.status || 'OFFLINE')}</span>
            </div>
            <div class="check-list" style="margin-top:10px;">
              <div class="check-row"><span>Endpoint</span><code>${esc(core.url || 'http://127.0.0.1:4000')}</code></div>
              <div class="check-row"><span>PostgreSQL</span><strong>${core.readyForDatabase ? 'Conectado' : 'Aguardando PostgreSQL (ARM64)'}</strong></div>
              <div class="check-row"><span>Latência</span><strong>${core.latencyMs !== null && core.latencyMs !== undefined ? `${core.latencyMs} ms` : 'Sem resposta'}</strong></div>
            </div>
            <p class="panel-note" style="margin-top:10px;">${esc(core.note || 'Infraestrutura modular independente em nexus-core/ (ARM64 & Docker Compose).')}</p>
          </section>
        </div>
      `;

      body.querySelector('#routerOpenSettingsBtn')?.addEventListener('click', () => api.navigate('settings'));
      body.querySelector('#routerOpenEvolutionBtn')?.addEventListener('click', () => api.navigate('memory'));
    } catch (err) {
      body.innerHTML = `<div class="holo-panel"><p class="tone-err">${esc(err?.message || 'Erro ao carregar Model Router.')}</p></div>`;
    }
  }

  root.NexusSystemManager = {
    MODULE_DEFS,
    mount: mountSystemManager,
  };
}(typeof self !== 'undefined' ? self : this));
