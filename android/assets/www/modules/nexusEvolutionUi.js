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

  const evoState = {
    activeTab: 'memories',
    overview: null,
    loading: false,
    error: '',
    lastCheckedAt: null,
  };

  async function fetchOverview(apiFetch) {
    const fn = typeof apiFetch === 'function' ? apiFetch : fetch;
    evoState.loading = true;
    evoState.error = '';
    try {
      const r = await fn('/api/nexus-agent?action=overview');
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      evoState.overview = data;
      evoState.lastCheckedAt = Date.now();
    } catch (err) {
      evoState.error = err.message || 'Falha ao consultar agente NEXUS.';
    } finally {
      evoState.loading = false;
    }
    return evoState.overview;
  }

  async function postAgent(apiFetch, action, payload = {}) {
    const fn = typeof apiFetch === 'function' ? apiFetch : fetch;
    const r = await fn('/api/nexus-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok && r.status !== 202) {
      throw new Error(data.error || `HTTP ${r.status}`);
    }
    return { status: r.status, ...data };
  }

  function renderTabsHeader() {
    const tabs = [
      { id: 'memories', label: 'Memória & Conhecimento' },
      { id: 'skills', label: 'Skill Factory' },
      { id: 'evolution', label: 'Self-Eval & Experimentos' },
      { id: 'tools', label: 'Tools, Aprovações & Auditoria' },
      { id: 'tasks', label: 'Tarefas Persistentes' },
      { id: 'core', label: 'NEXUS CORE & Custos' },
    ];
    return `
      <div class="seg-tabs" role="tablist" aria-label="Console Agent Core e Evolução">
        ${tabs.map((t) => `
          <button type="button" class="seg-tab ${evoState.activeTab === t.id ? 'active' : ''}" data-evo-tab="${t.id}" role="tab" aria-selected="${evoState.activeTab === t.id}">
            ${esc(t.label)}
          </button>
        `).join('')}
      </div>
    `;
  }

  function renderMemoriesTab(ov) {
    const evo = ov?.evolution || {};
    const memories = Array.isArray(evo.memories) ? evo.memories : [];
    return `
      <div class="split-2">
        <div class="holo-panel">
          <h3>Nova Memória Auditada (Preferência / Projeto / Tarefa)</h3>
          <p class="panel-note">Segredos, senhas e tokens (sk-, ghp_, Bearer, JWT) são bloqueados automaticamente antes da persistência.</p>
          <div class="form-grid">
            <label>Escopo
              <select id="evoMemScope">
                <option value="preference">Preferência</option>
                <option value="project">Projeto</option>
                <option value="task">Tarefa</option>
                <option value="knowledge">Conhecimento</option>
              </select>
            </label>
            <label>Título
              <input id="evoMemTitle" type="text" maxlength="90" placeholder="Ex.: Preferência de UI escura">
            </label>
          </div>
          <label style="margin-top:8px;">Conteúdo
            <textarea id="evoMemContent" rows="3" maxlength="800" placeholder="Fato, preferência técnica ou regra de arquitetura..."></textarea>
          </label>
          <div class="panel-actions" style="margin-top:8px;">
            <button type="button" class="primary-btn btn-xs" id="evoSaveMemBtn">Salvar Memória</button>
            <button type="button" class="secondary-btn btn-xs" id="evoExportMemBtn">⬇ Exportar JSON</button>
          </div>
        </div>

        <div class="holo-panel">
          <div class="panel-head-row">
            <h3>Memórias Salvas no Servidor (${memories.length})</h3>
            <span class="badge-chip tone-cyan">Editável &amp; Exportável</span>
          </div>
          <div class="list-stack" style="max-height:320px;overflow-y:auto;">
            ${memories.length === 0 ? '<p class="empty-msg">Nenhuma memória persistida ainda no servidor.</p>' : memories.map((m) => `
              <div class="archive-item">
                <div class="panel-head-row">
                  <strong>${esc(m.title)}</strong>
                  <span class="badge-chip tone-cyan">${esc(m.scope)}</span>
                </div>
                <p style="margin:6px 0;font-size:12.5px;color:#cbd5e1;">${esc(m.content)}</p>
                <div class="panel-head-row">
                  <small class="tone-muted">${new Date(m.updatedAt || Date.now()).toLocaleString('pt-BR')}</small>
                  <button type="button" class="danger-btn btn-xs" data-evo-del-mem="${esc(m.id)}">Excluir</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderSkillsTab(ov) {
    const skills = ov?.evolution?.skills || [];
    return `
      <div class="split-2">
        <div class="holo-panel">
          <h3>Skill Factory · Receita Reutilizável</h3>
          <p class="panel-note">Crie receitas reutilizáveis com passos verificáveis para acelerar fluxos recorrentes sem treinar pesos do modelo.</p>
          <label>Nome da Skill
            <input id="evoSkillName" type="text" maxlength="90" placeholder="Ex.: Checklist Deploy Fastify ARM64">
          </label>
          <label style="margin-top:8px;">Objetivo
            <input id="evoSkillObjective" type="text" maxlength="200" placeholder="Validar env, Docker e healthcheck">
          </label>
          <label style="margin-top:8px;">Passos (1 por linha)
            <textarea id="evoSkillSteps" rows="3" placeholder="Checar .env\nRodar tsc e testes\nValidar /api/v1/ready"></textarea>
          </label>
          <div class="panel-actions" style="margin-top:8px;">
            <button type="button" class="primary-btn btn-xs" id="evoSaveSkillBtn">+ Registrar Skill</button>
          </div>
        </div>
        <div class="holo-panel">
          <h3>Receitas Registradas (${skills.length})</h3>
          <div class="list-stack" style="max-height:320px;overflow-y:auto;">
            ${skills.length === 0 ? '<p class="empty-msg">Nenhuma skill criada ainda.</p>' : skills.map((s) => `
              <div class="archive-item">
                <div class="panel-head-row">
                  <strong>${esc(s.name)}</strong>
                  <span class="badge-chip tone-ok">VERIFICÁVEL</span>
                </div>
                <p style="margin:4px 0;font-size:12px;color:#94a3b8;">${esc(s.category || 'Geral')} ${s.triggerPattern ? `· Gatilho: ${esc(s.triggerPattern)}` : ''}</p>
                <small class="tone-muted">${(s.steps || []).length} etapa(s) · Sucessos: ${s.successCount || 0}</small>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderEvolutionTab(ov) {
    const evo = ov?.evolution || {};
    const metrics = evo.metrics || { totalEvaluations: 0, positiveCount: 0, negativeCount: 0, positiveRatePct: null };
    const exps = evo.experiments || [];
    const rateLabel = metrics.positiveRatePct !== null && metrics.positiveRatePct !== undefined ? `${metrics.positiveRatePct}%` : '—';
    return `
      <div class="creator-locked-notice" style="margin-bottom:12px;">
        <strong>Transparência Técnica (Self-Evaluation &amp; Experiment Lab):</strong>
        <span> ${esc(evo.evolutionHonestNote || 'weightTrainingSupported: false — Este sistema evolui memória, prompts, skills e parâmetros operacionais, sem treinar pesos de modelos.')}</span>
      </div>
      <div class="holo-grid-4" style="margin-bottom:12px;">
        <div class="holo-card"><span class="card-kicker">Avaliações Totais</span><strong class="card-metric tabular-nums">${metrics.totalEvaluations || 0}</strong></div>
        <div class="holo-card"><span class="card-kicker">Útil (👍)</span><strong class="card-metric tone-ok tabular-nums">${metrics.positiveCount || 0}</strong></div>
        <div class="holo-card"><span class="card-kicker">Não Útil (👎)</span><strong class="card-metric tone-warn tabular-nums">${metrics.negativeCount || 0}</strong></div>
        <div class="holo-card"><span class="card-kicker">Taxa de Utilidade</span><strong class="card-metric tone-cyan tabular-nums">${rateLabel}</strong></div>
      </div>
      <div class="split-2">
        <div class="holo-panel">
          <h3>Novo Experimento A/B Controlado</h3>
          <label>Hipótese / Estratégia
            <input id="evoExpName" type="text" maxlength="100" placeholder="Ex.: Prompt direto para respostas rápidas">
          </label>
          <div class="form-grid" style="margin-top:8px;">
            <label>Variante A (Controle)
              <input id="evoExpA" type="text" maxlength="160" placeholder="Padrão atual">
            </label>
            <label>Variante B (Candidata)
              <input id="evoExpB" type="text" maxlength="160" placeholder="Resposta concisa em 3 passos">
            </label>
          </div>
          <div class="panel-actions" style="margin-top:8px;">
            <button type="button" class="primary-btn btn-xs" id="evoCreateExpBtn">Criar Experimento</button>
          </div>
        </div>
        <div class="holo-panel">
          <h3>Experiment Lab (${exps.length})</h3>
          <div class="list-stack" style="max-height:280px;overflow-y:auto;">
            ${exps.length === 0 ? '<p class="empty-msg">Nenhum experimento criado ainda.</p>' : exps.map((e) => `
              <div class="archive-item">
                <div class="panel-head-row">
                  <strong>${esc(e.name)}</strong>
                  <span class="badge-chip ${e.status === 'promoted' ? 'tone-ok' : 'tone-cyan'}">${esc(e.status)}</span>
                </div>
                <small class="tone-muted">A: ${esc(e.baselineConfig || 'Padrão')} | B: ${esc(e.candidateConfig || '')}</small>
                ${e.status !== 'promoted' ? `
                  <div style="margin-top:6px;">
                    <button type="button" class="secondary-btn btn-xs" data-evo-promote="${esc(e.id)}">Promover Variante B</button>
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderToolsTab(ov) {
    const tools = ov?.tools || [];
    const logs = ov?.auditLog || [];
    return `
      <div class="split-2">
        <div class="holo-panel">
          <h3>Tool Registry Estruturado (${tools.length})</h3>
          <p class="panel-note">Ações de leitura rodam direto; ações externas ou destrutivas exigem aprovação explícita do usuário.</p>
          <div class="list-stack" style="max-height:320px;overflow-y:auto;">
            ${tools.map((t) => `
              <div class="archive-item">
                <div class="panel-head-row">
                  <strong>${esc(t.label)} (<code>${esc(t.name)}</code>)</strong>
                  <span class="badge-chip ${t.riskLevel === 'EXTERNAL_OR_DESTRUCTIVE' ? 'tone-warn' : (t.riskLevel === 'LOCAL_REVERSIBLE' ? 'tone-cyan' : 'tone-ok')}">${esc(t.riskLevel)}</span>
                </div>
                <small class="tone-muted">${esc(t.description)} ${t.creatorOnly ? '· Exclusivo Criador' : ''}</small>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="holo-panel">
          <h3>Audit Log Redigido (${logs.length})</h3>
          <p class="panel-note">Credenciais, tokens e payloads confidenciais são automaticamente redigidos antes da gravação.</p>
          <div class="list-stack" style="max-height:320px;overflow-y:auto;">
            ${logs.length === 0 ? '<p class="empty-msg">Nenhuma execução registrada ainda.</p>' : logs.map((l) => `
              <div class="archive-item">
                <div class="panel-head-row">
                  <strong>${esc(l.toolName)}</strong>
                  <span class="badge-chip tone-cyan">${esc(l.status)}</span>
                </div>
                <p style="margin:4px 0;font-size:12px;color:#cbd5e1;">${esc(l.summary)}</p>
                <small class="tone-muted tabular-nums">${new Date(l.at).toLocaleString('pt-BR')}</small>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderTasksTab(ov) {
    const tasks = ov?.tasks || [];
    return `
      <div class="holo-panel">
        <div class="panel-head-row">
          <h3>Tarefas Persistentes no Servidor (${tasks.length})</h3>
          <button type="button" class="primary-btn btn-xs" id="evoQuickCreateTaskBtn">+ Nova Tarefa Auditável</button>
        </div>
        <p class="panel-note">Checkpoints por etapa, controle real de Pausar / Retomar / Cancelar e orçamento de tokens.</p>
        <div class="list-stack" style="margin-top:10px;max-height:360px;overflow-y:auto;">
          ${tasks.length === 0 ? '<p class="empty-msg">Nenhuma tarefa persistente executada ainda.</p>' : tasks.map((t) => {
            const st = String(t.status || 'QUEUED');
            const isActive = ['QUEUED', 'PLANNING', 'RUNNING', 'WAITING_TOOL', 'AWAITING_APPROVAL'].includes(st);
            const isPaused = st === 'PAUSED';
            return `
              <div class="archive-item">
                <div class="panel-head-row">
                  <strong>${esc(t.title)}</strong>
                  <span class="badge-chip ${st === 'COMPLETED' ? 'tone-ok' : (st === 'CANCELLED' || st === 'FAILED' ? 'tone-err' : 'tone-cyan')}">${esc(st)}</span>
                </div>
                <div class="nxc-prog-meta tabular-nums" style="margin:6px 0;">
                  <span>Etapas: ${t.progress?.completed || 0}/${t.progress?.total || 0}</span>
                  <span>Tokens: ${t.tokensUsed || 0}/${t.tokenBudget || 16000}</span>
                </div>
                <div class="inline-btns">
                  ${isActive ? `<button type="button" class="secondary-btn btn-xs" data-evo-task-op="task_pause" data-task-id="${esc(t.id)}">⏸ Pausar</button>` : ''}
                  ${isPaused ? `<button type="button" class="primary-btn btn-xs" data-evo-task-op="task_resume" data-task-id="${esc(t.id)}">▶ Retomar</button>` : ''}
                  ${(isActive || isPaused) ? `<button type="button" class="danger-btn btn-xs" data-evo-task-op="task_cancel" data-task-id="${esc(t.id)}">✕ Cancelar</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderCoreAndRouterTab(ov) {
    const core = ov?.nexusCore || { connected: false, status: 'OFFLINE', url: 'http://127.0.0.1:4000' };
    const catalog = ov?.routerCatalog || [];
    return `
      <div class="split-2">
        <div class="holo-panel">
          <div class="panel-head-row">
            <h3>Infraestrutura NEXUS CORE (Fastify + PostgreSQL)</h3>
            <span class="badge-chip ${core.connected ? 'tone-ok' : 'tone-warn'}">${esc(core.status || 'OFFLINE')}</span>
          </div>
          <div class="check-list" style="margin-top:8px;">
            <div class="check-row"><span>Endpoint Configurado</span><code>${esc(core.url || 'http://127.0.0.1:4000')}</code></div>
            <div class="check-row"><span>Banco PostgreSQL</span><strong>${core.readyForDatabase ? 'Pronto / Conectado' : 'Aguardando PostgreSQL (ARM64)'}</strong></div>
            <div class="check-row"><span>Latência Local</span><strong>${core.latencyMs !== null && core.latencyMs !== undefined ? `${core.latencyMs} ms` : 'Sem resposta'}</strong></div>
          </div>
          <p class="panel-note" style="margin-top:8px;">${esc(core.note || 'Suba o serviço independente em nexus-core/ (Docker Compose ARM64 ou npm start) para telemetria persistente em PostgreSQL.')}</p>
        </div>

        <div class="holo-panel">
          <div class="panel-head-row">
            <h3>Model Router Free-First &amp; Controle de Custos</h3>
            <span class="badge-chip tone-ok">ORÇAMENTO ZERO PROTEGIDO</span>
          </div>
          <p class="panel-note">Modelos gratuitos têm prioridade máxima. Modelos pagos nunca são acionados silenciosamente — sempre pedem confirmação explícita.</p>
          <div class="list-stack" style="max-height:260px;overflow-y:auto;">
            ${catalog.map((m) => {
              const isPaid = m.tier === 'PAID';
              return `
                <div class="archive-item">
                  <div class="panel-head-row">
                    <strong>${esc(m.label || m.id)}</strong>
                    <span class="badge-chip ${isPaid ? 'tone-warn' : 'tone-ok'}">${isPaid ? 'PAGO (EXIGE CONFIRMAÇÃO)' : 'GRATUITO (R$ 0)'}</span>
                  </div>
                  <small class="tone-muted">${esc(m.provider)} · Disponível: ${m.configured ? 'Sim' : 'Chave não configurada'}</small>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderConsole(container, ctx = {}) {
    if (!container) return;
    const ov = evoState.overview;
    if (evoState.loading && !ov) {
      container.innerHTML = '<div class="holo-panel"><p class="panel-note">Carregando Agent Core, Memória e NEXUS CORE…</p></div>';
      return;
    }

    let bodyHtml = '';
    if (evoState.error && !ov) {
      bodyHtml = `<div class="holo-panel"><p class="tone-warn">${esc(evoState.error)}</p></div>`;
    } else if (evoState.activeTab === 'memories') bodyHtml = renderMemoriesTab(ov);
    else if (evoState.activeTab === 'skills') bodyHtml = renderSkillsTab(ov);
    else if (evoState.activeTab === 'evolution') bodyHtml = renderEvolutionTab(ov);
    else if (evoState.activeTab === 'tools') bodyHtml = renderToolsTab(ov);
    else if (evoState.activeTab === 'tasks') bodyHtml = renderTasksTab(ov);
    else if (evoState.activeTab === 'core') bodyHtml = renderCoreAndRouterTab(ov);

    container.innerHTML = `
      <section class="holo-panel" style="margin-top:16px;">
        <div class="panel-head-row">
          <div>
            <h3>Agent Core · Evolução, Skills, Auditoria &amp; NEXUS CORE</h3>
            <p class="panel-note">Camada segura e auditável do agente no backend (sem exposição de segredos ou treino falso).</p>
          </div>
          <button type="button" class="secondary-btn btn-xs" id="evoRefreshBtn">↻ Atualizar</button>
        </div>
        ${renderTabsHeader()}
        <div style="margin-top:12px;">${bodyHtml}</div>
      </section>
    `;

    const refreshAll = async () => {
      await fetchOverview(ctx.apiFetch);
      renderConsole(container, ctx);
    };

    container.querySelector('#evoRefreshBtn')?.addEventListener('click', refreshAll);
    container.querySelectorAll('[data-evo-tab]').forEach((btn) => {
      btn.onclick = () => {
        evoState.activeTab = btn.dataset.evoTab;
        renderConsole(container, ctx);
      };
    });

    container.querySelector('#evoSaveMemBtn')?.addEventListener('click', async () => {
      const scope = container.querySelector('#evoMemScope')?.value || 'preference';
      const title = container.querySelector('#evoMemTitle')?.value.trim() || '';
      const content = container.querySelector('#evoMemContent')?.value.trim() || '';
      if (!title || !content) return ctx.showToast?.('Digite o título e o conteúdo da memória.');
      try {
        await postAgent(ctx.apiFetch, 'memory_save', { scope, title, content });
        ctx.showToast?.('Memória salva e auditada!');
        await refreshAll();
      } catch (err) {
        ctx.showToast?.(err.message);
      }
    });

    container.querySelector('#evoExportMemBtn')?.addEventListener('click', async () => {
      try {
        const fn = typeof ctx.apiFetch === 'function' ? ctx.apiFetch : fetch;
        const r = await fn('/api/nexus-agent?action=export_memory');
        const data = await r.json();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `nexus-memory-export-${Date.now()}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        ctx.showToast?.('Memória exportada em JSON.');
      } catch (err) {
        ctx.showToast?.(err.message);
      }
    });

    container.querySelectorAll('[data-evo-del-mem]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await postAgent(ctx.apiFetch, 'memory_delete', { id: btn.dataset.evoDelMem });
          ctx.showToast?.('Memória excluída.');
          await refreshAll();
        } catch (err) {
          ctx.showToast?.(err.message);
        }
      };
    });

    container.querySelector('#evoSaveSkillBtn')?.addEventListener('click', async () => {
      const name = container.querySelector('#evoSkillName')?.value.trim() || '';
      const triggerPattern = container.querySelector('#evoSkillObjective')?.value.trim() || '';
      const steps = (container.querySelector('#evoSkillSteps')?.value || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
      if (!name || !steps.length) return ctx.showToast?.('Informe o nome e pelo menos 1 etapa da Skill.');
      try {
        await postAgent(ctx.apiFetch, 'skill_save', { name, triggerPattern, steps });
        ctx.showToast?.('Skill registrada na Skill Factory!');
        await refreshAll();
      } catch (err) {
        ctx.showToast?.(err.message);
      }
    });

    container.querySelector('#evoCreateExpBtn')?.addEventListener('click', async () => {
      const name = container.querySelector('#evoExpName')?.value.trim() || '';
      const baselineConfig = container.querySelector('#evoExpA')?.value.trim() || 'Padrão atual';
      const candidateConfig = container.querySelector('#evoExpB')?.value.trim() || '';
      if (!name || !candidateConfig) return ctx.showToast?.('Preencha nome e variante candidata (B).');
      try {
        await postAgent(ctx.apiFetch, 'experiment_create', { name, baselineConfig, candidateConfig });
        ctx.showToast?.('Experimento criado no Experiment Lab!');
        await refreshAll();
      } catch (err) {
        ctx.showToast?.(err.message);
      }
    });

    container.querySelectorAll('[data-evo-promote]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await postAgent(ctx.apiFetch, 'experiment_promote', { id: btn.dataset.evoPromote, promote: true });
          ctx.showToast?.('Variante B promovida com segurança!');
          await refreshAll();
        } catch (err) {
          ctx.showToast?.(err.message);
        }
      };
    });

    container.querySelector('#evoQuickCreateTaskBtn')?.addEventListener('click', async () => {
      try {
        await postAgent(ctx.apiFetch, 'task_create', {
          goal: 'Auditoria de saúde e sincronização de contexto NEXUS',
        });
        ctx.showToast?.('Tarefa persistente iniciada no servidor.');
        await refreshAll();
      } catch (err) {
        ctx.showToast?.(err.message);
      }
    });

    container.querySelectorAll('[data-evo-task-op]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await postAgent(ctx.apiFetch, btn.dataset.evoTaskOp, { taskId: btn.dataset.taskId });
          ctx.showToast?.('Estado da tarefa atualizado.');
          await refreshAll();
        } catch (err) {
          ctx.showToast?.(err.message);
        }
      };
    });
  }

  async function mount(container, ctx = {}) {
    if (!container) return;
    renderConsole(container, ctx);
    await fetchOverview(ctx.apiFetch);
    renderConsole(container, ctx);
  }

  async function mountRouterSummary(container, ctx = {}) {
    if (!container) return;
    if (!ctx.userAuthenticated) {
      container.innerHTML = '<p class="panel-note">Entre em sua conta NEXUS para visualizar o Model Router e o status do NEXUS CORE.</p>';
      return;
    }
    await fetchOverview(ctx.apiFetch);
    const ov = evoState.overview;
    if (!ov) {
      container.innerHTML = `<p class="panel-note">${esc(evoState.error || 'Faça login para visualizar o Model Router e o status do NEXUS CORE.')}</p>`;
      return;
    }
    container.innerHTML = renderCoreAndRouterTab(ov);
  }

  root.NexusEvolutionUi = {
    mount,
    mountRouterSummary,
    fetchOverview,
  };
}(typeof self !== 'undefined' ? self : this));
