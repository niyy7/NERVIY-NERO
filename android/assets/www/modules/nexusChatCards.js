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

  function stripThoughtsClient(rawText) {
    return String(rawText || '')
      .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
      .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '')
      .replace(/thought_signature\s*[:=]\s*[^\s\n]+/gi, '')
      .trim();
  }

  async function postAgentAction(apiFetch, action, payload = {}) {
    const fn = typeof apiFetch === 'function' ? apiFetch : fetch;
    const res = await fn('/api/nexus-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Erro HTTP ${res.status}`);
    }
    return data;
  }

  function formatStatusBadge(status) {
    const st = String(status || '').toUpperCase();
    if (['COMPLETED', 'APPROVED', 'ONLINE', 'OK'].includes(st)) return { cls: 'tone-ok', label: st };
    if (['FAILED', 'CANCELLED', 'REJECTED', 'OFFLINE'].includes(st)) return { cls: 'tone-err', label: st };
    if (['PAUSED', 'AWAITING_APPROVAL', 'DEGRADED'].includes(st)) return { cls: 'tone-warn', label: st };
    return { cls: 'tone-cyan', label: st || 'RUNNING' };
  }

  function evPayload(ev) {
    return (ev && (ev.payload || ev.data)) || {};
  }

  function renderPlanCard(ev) {
    const data = evPayload(ev);
    const steps = Array.isArray(data.steps) ? data.steps : [];
    return `
      <section class="nxc-card nxc-card-plan" data-event-type="plan">
        <div class="nxc-card-head">
          <div class="nxc-head-left">
            <span class="nxc-dot cyan"></span>
            <strong>Plano: ${esc(data.title || 'Plano Estruturado')}</strong>
          </div>
          <span class="badge-chip tone-cyan">${esc(data.mode || 'PLANNING')} · ${steps.length} etapas</span>
        </div>
        ${steps.length ? `
          <ol class="nxc-plan-steps">
            ${steps.map((s, idx) => `
              <li>
                <span class="nxc-step-idx">${idx + 1}</span>
                <span>${esc(typeof s === 'string' ? s : (s.title || s.label || ''))}</span>
              </li>
            `).join('')}
          </ol>
        ` : ''}
      </section>
    `;
  }

  function renderProgressCard(ev, taskOverride = null) {
    const raw = evPayload(ev);
    const d = taskOverride || raw;
    const prog = d.progress || {
      completed: Number(d.completed || raw.completed || 0),
      total: Math.max(1, Number(d.total || raw.total || d.steps?.length || 1)),
      percent: Number(d.percent ?? raw.percent ?? 0),
    };
    const status = String(d.status || raw.status || 'RUNNING').toUpperCase();
    const badge = formatStatusBadge(status);
    const taskId = d.id || ev.taskId || raw.taskId || '';
    const isActive = ['QUEUED', 'PLANNING', 'RUNNING', 'WAITING_TOOL', 'AWAITING_APPROVAL'].includes(status);
    const isPaused = status === 'PAUSED';

    return `
      <section class="nxc-card nxc-card-progress" data-event-type="progress" data-task-id="${esc(taskId)}">
        <div class="nxc-card-head">
          <div class="nxc-head-left">
            <span class="nxc-dot ${badge.cls === 'tone-ok' ? 'green' : (badge.cls === 'tone-warn' ? 'amber' : 'cyan')}"></span>
            <strong>${esc(d.title || raw.title || 'Progresso da Tarefa')}</strong>
          </div>
          <span class="badge-chip ${badge.cls}">${esc(badge.label)}</span>
        </div>
        <div class="nxc-prog-meta tabular-nums">
          <span>${prog.completed} / ${prog.total} etapas concluídas</span>
          <strong>${Math.min(100, Math.max(0, Math.round(prog.percent || (prog.completed / Math.max(1, prog.total)) * 100)))}%</strong>
        </div>
        <div class="nxc-prog-track" role="progressbar" aria-valuenow="${Math.round(prog.percent || 0)}" aria-valuemin="0" aria-valuemax="100">
          <div class="nxc-prog-fill" style="width:${Math.min(100, Math.max(0, Math.round(prog.percent || 0)))}%"></div>
        </div>
        ${taskId ? `
          <div class="nxc-card-actions">
            ${isActive ? `<button class="secondary-btn btn-xs" data-nxc-task="pause" data-task-id="${esc(taskId)}" type="button">⏸ Pausar</button>` : ''}
            ${isPaused ? `<button class="primary-btn btn-xs" data-nxc-task="resume" data-task-id="${esc(taskId)}" type="button">▶ Retomar</button>` : ''}
            ${(isActive || isPaused) ? `<button class="danger-btn btn-xs" data-nxc-task="cancel" data-task-id="${esc(taskId)}" type="button">✕ Cancelar</button>` : ''}
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderActivityCard(ev) {
    const d = evPayload(ev);
    return `
      <section class="nxc-card nxc-card-activity" data-event-type="activity">
        <div class="nxc-card-head">
          <div class="nxc-head-left">
            <span class="nxc-dot cyan"></span>
            <strong>${esc(d.label || d.tool || 'Atividade do Sistema')}</strong>
          </div>
          <span class="badge-chip tone-cyan">${esc(d.category || d.state || d.status || 'TOOL')}</span>
        </div>
        ${d.detail ? `<p class="nxc-card-copy">${esc(d.detail)}</p>` : ''}
      </section>
    `;
  }

  function renderResultCard(ev) {
    const d = evPayload(ev);
    return `
      <section class="nxc-card nxc-card-result" data-event-type="result">
        <div class="nxc-card-head">
          <div class="nxc-head-left">
            <span class="nxc-dot green"></span>
            <strong>${esc(d.title || 'Resultado Verificado')}</strong>
          </div>
          <span class="badge-chip tone-ok">${esc(d.elapsedMs ? `${(d.elapsedMs / 1000).toFixed(1)}s` : 'CONCLUÍDO')}</span>
        </div>
        ${d.summary ? `<p class="nxc-card-copy">${esc(d.summary)}</p>` : ''}
        ${(d.model || d.tokensUsed) ? `<small class="nxc-card-meta">${d.model ? `Modelo: ${esc(d.model)} · ` : ''}${d.tokensUsed ? `Tokens: ${esc(d.tokensUsed)} · ` : ''}Custo: ${d.isPaid ? 'Pago (Autorizado)' : 'Gratuito (R$ 0)'}</small>` : ''}
      </section>
    `;
  }

  function renderSourceCard(ev) {
    const d = evPayload(ev);
    const items = Array.isArray(d.sources) ? d.sources : [];
    if (!items.length) return '';
    return `
      <section class="nxc-card nxc-card-source" data-event-type="source">
        <div class="nxc-card-head">
          <div class="nxc-head-left">
            <span class="nxc-dot cyan"></span>
            <strong>Fontes Verificadas (${items.length})</strong>
          </div>
        </div>
        <div class="nxc-source-list">
          ${items.map((s) => `
            <a class="nxc-source-link" href="${esc(s.uri)}" target="_blank" rel="noopener noreferrer">${esc(s.title || s.uri)}</a>
          `).join('')}
        </div>
      </section>
    `;
  }

  function renderFileCard(ev) {
    const d = evPayload(ev);
    // Only render artifact card when backend marks it genuinely verified
    if (!d.verified || (!d.path && !d.downloadUrl)) return '';
    return `
      <section class="nxc-card nxc-card-file" data-event-type="file">
        <div class="nxc-card-head">
          <div class="nxc-head-left">
            <span class="nxc-dot green"></span>
            <strong>Arquivo Verificado: ${esc(d.name || d.path)}</strong>
          </div>
          <span class="badge-chip tone-ok">${esc(d.sizeLabel || 'PRONTO')}</span>
        </div>
        ${d.downloadUrl ? `<a class="secondary-btn btn-xs" href="${esc(d.downloadUrl)}" download>⬇ Baixar Arquivo</a>` : `<small class="nxc-card-meta">${esc(d.path)}</small>`}
      </section>
    `;
  }

  function renderApprovalCard(ev) {
    const d = evPayload(ev);
    const approval = d.approval || d;
    const status = String(approval.status || 'pending').toLowerCase();
    const decided = status === 'approved' || status === 'rejected';
    return `
      <section class="nxc-card nxc-card-approval" data-event-type="approval_request" data-approval-id="${esc(approval.id || '')}">
        <div class="nxc-card-head">
          <div class="nxc-head-left">
            <span class="nxc-dot amber"></span>
            <strong>Aprovação Humana Necessária</strong>
          </div>
          <span class="badge-chip ${status === 'approved' ? 'tone-ok' : (status === 'rejected' ? 'tone-err' : 'tone-warn')}">${esc(approval.riskLevel || 'EXTERNAL_OR_DESTRUCTIVE')}</span>
        </div>
        <p class="nxc-card-copy">
          A ferramenta <code>${esc(approval.toolName || d.tool?.name || 'external_action')}</code> aguarda sua autorização explícita antes de ser executada.
        </p>
        <div class="nxc-card-actions">
          ${decided ? `<span class="nxc-card-meta">Decisão registrada: <strong>${esc(status.toUpperCase())}</strong></span>` : `
            <button class="primary-btn btn-xs" data-nxc-approve="true" data-approval-id="${esc(approval.id || '')}" type="button">✔ Aprovar Ação</button>
            <button class="danger-btn btn-xs" data-nxc-approve="false" data-approval-id="${esc(approval.id || '')}" type="button">✕ Recusar</button>
          `}
        </div>
      </section>
    `;
  }

  function renderEventHtml(ev, taskLookup = {}) {
    if (!ev || !ev.type) return '';
    if (ev.type === 'plan') return renderPlanCard(ev);
    if (ev.type === 'progress') {
      const p = evPayload(ev);
      const tid = ev.taskId || p.taskId;
      return renderProgressCard(ev, tid ? taskLookup[tid] : null);
    }
    if (ev.type === 'activity') return renderActivityCard(ev);
    if (ev.type === 'result') return renderResultCard(ev);
    if (ev.type === 'source') return renderSourceCard(ev);
    if (ev.type === 'file') return renderFileCard(ev);
    if (ev.type === 'approval_request') return renderApprovalCard(ev);
    return '';
  }

  function renderEventsContainer(events = [], ctx = {}) {
    if (!Array.isArray(events) || !events.length) return null;
    const wrap = document.createElement('div');
    wrap.className = 'nxc-cards-stack';
    const taskLookup = ctx.taskLookup || {};
    // Deduplicate progress cards by taskId, keeping the latest snapshot
    const latestProgressByTask = new Map();
    const filtered = [];
    for (const ev of events) {
      if (ev?.type === 'progress') {
        const p = evPayload(ev);
        const key = ev.taskId || p.taskId || '__default';
        latestProgressByTask.set(key, ev);
      }
    }
    const emittedProgressKeys = new Set();
    for (const ev of events) {
      if (!ev || !ev.type) continue;
      if (ev.type === 'progress') {
        const p = evPayload(ev);
        const key = ev.taskId || p.taskId || '__default';
        if (emittedProgressKeys.has(key)) continue;
        emittedProgressKeys.add(key);
        filtered.push(latestProgressByTask.get(key));
      } else {
        filtered.push(ev);
      }
    }

    wrap.innerHTML = filtered.map((ev) => renderEventHtml(ev, taskLookup)).filter(Boolean).join('');
    if (!wrap.children.length) return null;

    bindCardActions(wrap, ctx);
    return wrap;
  }

  function bindCardActions(rootEl, ctx = {}) {
    const apiFetch = ctx.apiFetch || fetch;
    const toast = ctx.showToast || (() => {});
    const onRefresh = ctx.onTaskUpdated || (() => {});

    rootEl.querySelectorAll('[data-nxc-task]').forEach((btn) => {
      btn.onclick = async () => {
        const op = btn.dataset.nxcTask;
        const taskId = btn.dataset.taskId;
        if (!taskId) return;
        btn.disabled = true;
        try {
          const actionMap = { pause: 'task_pause', resume: 'task_resume', cancel: 'task_cancel' };
          const res = await postAgentAction(apiFetch, actionMap[op], { taskId });
          toast(`Tarefa: ${res.task?.status || op}`);
          onRefresh(res.task);
        } catch (err) {
          btn.disabled = false;
          toast(err.message);
        }
      };
    });

    rootEl.querySelectorAll('[data-nxc-approve]').forEach((btn) => {
      btn.onclick = async () => {
        const approvalId = btn.dataset.approvalId;
        const approved = btn.dataset.nxcApprove === 'true';
        if (!approvalId) return;
        btn.disabled = true;
        try {
          const res = await postAgentAction(apiFetch, 'approval_decide', { approvalId, approved });
          toast(approved ? 'Ação autorizada com auditoria.' : 'Ação recusada com segurança.');
          onRefresh(null, res.approval);
        } catch (err) {
          btn.disabled = false;
          toast(err.message);
        }
      };
    });
  }

  function buildMessageActionBar(msg, ctx = {}) {
    const bar = document.createElement('div');
    bar.className = 'nxc-msg-action-bar';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'nxc-action-btn';
    copyBtn.textContent = '📋 Copiar';
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(stripThoughtsClient(msg.text || ''));
        copyBtn.textContent = '✓ Copiado';
        setTimeout(() => { copyBtn.textContent = '📋 Copiar'; }, 1400);
      } catch {
        ctx.showToast?.('Não foi possível copiar o texto.');
      }
    };
    bar.append(copyBtn);

    if (typeof ctx.onRegenerate === 'function') {
      const regenBtn = document.createElement('button');
      regenBtn.type = 'button';
      regenBtn.className = 'nxc-action-btn';
      regenBtn.textContent = '↻ Regenerar';
      regenBtn.onclick = () => ctx.onRegenerate();
      bar.append(regenBtn);
    }

    const mkVoteBtn = (voteKey, apiRating, label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `nxc-action-btn${msg.feedback === voteKey ? ' is-selected' : ''}`;
      b.textContent = label;
      b.onclick = async () => {
        msg.feedback = voteKey;
        ctx.saveState?.();
        bar.querySelectorAll('[data-vote-btn]').forEach((el) => el.classList.remove('is-selected'));
        b.classList.add('is-selected');
        try {
          await postAgentAction(ctx.apiFetch, 'eval_record', {
            rating: apiRating,
            note: String(msg.text || '').slice(0, 140),
            promptSnippet: String(ctx.promptSnippet || '').slice(0, 200),
            replySnippet: String(msg.text || '').slice(0, 240),
            model: msg.model || 'openrouter/free',
            intentMode: msg.intentMode || 'conversational',
            taskId: msg.taskId || null,
          });
          ctx.showToast?.(apiRating === 'up' ? 'Avaliado como útil na Self-Evaluation.' : 'Registrado para melhoria contínua.');
        } catch {
          ctx.showToast?.('Avaliação salva localmente.');
        }
      };
      b.dataset.voteBtn = voteKey;
      return b;
    };

    bar.append(mkVoteBtn('useful', 'up', '👍 Útil'));
    bar.append(mkVoteBtn('not_useful', 'down', '👎 Não útil'));
    return bar;
  }

  function renderPaidConfirmationBanner(container, details = {}, callbacks = {}) {
    if (!container) return;
    const prev = container.querySelector('.nxc-paid-gate-card');
    if (prev) prev.remove();

    const card = document.createElement('section');
    card.className = 'nxc-card nxc-paid-gate-card';
    card.innerHTML = `
      <div class="nxc-card-head">
        <div class="nxc-head-left">
          <span class="nxc-dot amber"></span>
          <strong>Confirmação de Custo Necessária (Roteamento Free-First)</strong>
        </div>
        <span class="badge-chip tone-warn">PROTEÇÃO ANTI-GASTO</span>
      </div>
      <p class="nxc-card-copy">
        ${esc(details.error || 'O modelo solicitado pode gerar cobrança em API paga.')}
        ${details.decision?.estimatedCostTier ? `<br>Faixa estimada: <b>${esc(details.decision.estimatedCostTier)}</b>` : ''}
      </p>
      <div class="nxc-card-actions">
        <button class="primary-btn btn-xs" data-paid-use-free type="button">✦ Usar Alternativa Gratuita (:free)</button>
        <button class="secondary-btn btn-xs" data-paid-confirm type="button">Autorizar Pago Esta Vez</button>
        <button class="text-link" data-paid-dismiss type="button">Cancelar</button>
      </div>
    `;
    card.querySelector('[data-paid-use-free]').onclick = () => {
      card.remove();
      callbacks.onUseFree?.();
    };
    card.querySelector('[data-paid-confirm]').onclick = () => {
      card.remove();
      callbacks.onConfirmPaid?.();
    };
    card.querySelector('[data-paid-dismiss]').onclick = () => card.remove();
    container.append(card);
    container.scrollTop = container.scrollHeight;
  }

  root.NexusChatCards = {
    stripThoughtsClient,
    renderEventsContainer,
    buildMessageActionBar,
    renderPaidConfirmationBanner,
    postAgentAction,
  };
}(typeof self !== 'undefined' ? self : this));
