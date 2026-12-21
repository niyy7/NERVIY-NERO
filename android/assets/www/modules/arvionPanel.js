(function (root) {
  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  const AI_PERM_ITEMS = [
    { id: 'readRepo', label: 'Ler código do repositório' },
    { id: 'proposeUpdates', label: 'Propor atualizações (diff)' },
    { id: 'generateCode', label: 'Gerar código no editor' },
    { id: 'pushGithubBranch', label: 'Enviar para branch GitHub' },
    { id: 'runTests', label: 'Solicitar testes automatizados' },
    { id: 'buildApk', label: 'Recompilar APK Android' },
    { id: 'chatAssistant', label: 'Auxiliar como copiloto no Chat' },
  ];

  const GH_PERM_ITEMS = [
    { id: 'readRepo', label: 'Ler árvore e arquivos do repo' },
    { id: 'createBranches', label: 'Criar branches isoladas' },
    { id: 'commitChanges', label: 'Gravar commits após aprovação' },
  ];

  let localState = {
    tab: 'studio', // studio | workspace | connectors | audit
    overview: null,
    loading: false,
    selectedPath: 'README.md',
    editorContent: '',
    editorLoadedPath: '',
    treeFilter: '',
    testOutput: null,
    connectorMsg: '',
    aiDraftInstruction: '',
    aiDraftProvider: 'chatgpt',
    lastAutoPlan: null,
    lastGithubRelease: null,
    githubSyncBusy: false,
    studioGoal: '',
    studioProvider: 'gemini-4-hydrogen',
    studioBusy: false,
    studioStatus: '',
    studioEvents: [],
    studioDiffs: [],
    studioSummary: '',
    studioActiveSessionId: null,
    studioError: '',
  };

  async function apiJson(url, opts = {}, api) {
    const headers = {
      ...(api?.getAuthHeaders ? api.getAuthHeaders() : {}),
      ...(opts.headers || {}),
    };
    const res = await fetch(url, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function renderLockedGate(container, api, user) {
    const reason = !user
      ? 'Faça login com a conta oficial de Criador verificada para acessar o workspace ARVION e conectores ChatGPT / Claude / GitHub.'
      : 'Sua conta atual é de membro padrão. Operações de leitura do repositório, conectores ChatGPT/Claude/GitHub/Vercel/MCP e alteração de código são restritas ao Criador verificado.';
    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">ARVION · ENGENHARIA AUTÔNOMA</p>
          <h1>ARVION Workspace</h1>
          <p class="module-sub">Sistema independente de análise, diff em branch isolada, testes e conectores.</p>
        </div>
        <div class="module-actions">
          <button class="secondary-btn" id="arvionAskChatLocked" type="button">Consultar ARVION no Chat</button>
          <button class="secondary-btn" data-nav-back="central" type="button">← Voltar</button>
        </div>
      </div>
      <section class="holo-panel arvion-gate-card">
        <p class="eyebrow">CONTROLE DE ACESSO · CRIADOR</p>
        <h2>Acesso restrito ao Criador</h2>
        <p class="panel-note">${esc(reason)}</p>
        <div class="panel-actions">
          <button class="primary-btn" id="arvionOpenAuthBtn" type="button">${user ? 'Ver Perfil' : 'Entrar como Criador'}</button>
          <button class="secondary-btn" id="arvionBackCentralBtn" type="button">Voltar à Central</button>
        </div>
      </section>
    `;
    container.querySelector('#arvionOpenAuthBtn')?.addEventListener('click', () => {
      if (user) api.navigate('profile');
      else api.openAuth?.();
    });
    container.querySelector('#arvionBackCentralBtn')?.addEventListener('click', () => api.navigate('central'));
    container.querySelector('#arvionAskChatLocked')?.addEventListener('click', () => {
      const sel = document.getElementById('agentSelect');
      if (sel) sel.value = 'arvion';
      api.navigate('chat');
    });
    container.querySelectorAll('[data-nav-back]').forEach((b) => {
      b.onclick = () => api.navigate('central');
    });
  }

  function renderDiffHtml(diffRows) {
    if (!Array.isArray(diffRows) || !diffRows.length) {
      return '<p class="panel-note">Sem diferenças de linha registradas.</p>';
    }
    return `
      <div class="arvion-diff-box tabular-nums">
        ${diffRows.slice(0, 120).map((row) => {
          const kind = row.type === 'add' ? 'add' : (row.type === 'del' ? 'del' : 'same');
          const prefix = kind === 'add' ? '+' : (kind === 'del' ? '-' : ' ');
          return `<div class="arvion-diff-line ${kind}"><span class="diff-ln">${row.line ?? ''}</span><span class="diff-sig">${prefix}</span><code>${esc(row.text ?? '')}</code></div>`;
        }).join('')}
      </div>
    `;
  }

  function formatStatusBadge(status) {
    const map = {
      draft: { label: 'Rascunho', cls: 'tone-muted' },
      tested: { label: 'Testado', cls: 'tone-cyan' },
      applied: { label: 'Aplicado', cls: 'tone-ok' },
      reverted: { label: 'Revertido', cls: 'tone-warn' },
      rejected: { label: 'Descartado', cls: 'tone-err' },
    };
    const item = map[status] || { label: status || 'Rascunho', cls: 'tone-muted' };
    return `<span class="badge-chip ${item.cls}">${esc(item.label)}</span>`;
  }

  function renderWorkspaceTab() {
    const ov = localState.overview || { repoTree: [], proposals: [], commands: [], connectors: {} };
    const q = (localState.treeFilter || '').trim().toLowerCase();
    const filteredTree = (ov.repoTree || []).filter((item) => !q || item.path.toLowerCase().includes(q));
    const proposals = ov.proposals || [];
    const gpt = ov.connectors?.chatgpt || {};
    const claude = ov.connectors?.claude || {};
    const vaultModels = Array.isArray(ov.vaultModels) ? ov.vaultModels : [];
    const apkInfo = ov.apkInfo || {};
    if (!localState.aiDraftProvider || (localState.aiDraftProvider === 'chatgpt' && !gpt.configured && vaultModels.length)) {
      localState.aiDraftProvider = vaultModels[0]?.id || 'chatgpt';
    }
    const providerOptionsHtml = [
      ...vaultModels.map((vm) => `<option value="${esc(vm.id)}" ${localState.aiDraftProvider === vm.id ? 'selected' : ''}>🌐 ${esc(vm.name)} · ${esc(vm.badge)}</option>`),
      `<option value="chatgpt" ${localState.aiDraftProvider === 'chatgpt' ? 'selected' : ''}>ChatGPT (${esc(gpt.model || 'gpt-4.1')}) ${gpt.configured ? '· Ativo' : '· Sem Chave'}</option>`,
      `<option value="claude" ${localState.aiDraftProvider === 'claude' ? 'selected' : ''}>Claude (${esc(claude.model || 'claude-3-7-sonnet')}) ${claude.configured ? '· Ativo' : '· Sem Chave'}</option>`,
    ].join('');
    const anyAiReady = Boolean(gpt.configured || claude.configured || vaultModels.length > 0);
    const apkLabel = apkInfo.exists
      ? `${(apkInfo.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : 'Ainda não compilado';

    return `
      <div class="creator-locked-notice" style="background:linear-gradient(135deg,rgba(14,165,233,0.12),rgba(99,102,241,0.1));border-color:rgba(42,200,255,0.34);color:#e0f2fe;margin-bottom:14px;">
        <div class="panel-head-row" style="margin-bottom:8px;">
          <div>
            <strong>⚡ Auto-Construtor NEXUS no Repositório (Exclusivo Criador)</strong>
            <div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">Fluxo completo: <strong>1. Entender</strong> árvore &amp; arquivos → <strong>2. Planejar</strong> alterações em branch isolada → <strong>3. Aplicar, Testar &amp; Recompilar APK</strong> (${esc(apkLabel)})</div>
          </div>
          <span class="badge-chip ${anyAiReady ? 'tone-ok' : 'tone-warn'}">${vaultModels.length} IA(s) do Cofre · ${anyAiReady ? 'Motor Pronto' : 'Configure Chaves'}</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button class="secondary-btn btn-xs" id="arvGotoVaultSettingsBtn" type="button" style="min-height:40px;">🌐 Gerenciar IAs Grátis &amp; Próprias</button>
          <button class="secondary-btn btn-xs" data-arv-run="test" type="button" style="min-height:40px;">▶ npm test</button>
          <button class="secondary-btn btn-xs" data-arv-run="lint" type="button" style="min-height:40px;">✓ npm run lint</button>
          <button class="secondary-btn btn-xs" data-arv-run="build" type="button" style="min-height:40px;">⚙ npm run build</button>
          <button class="primary-btn btn-xs" data-arv-run="build_apk" type="button" style="min-height:40px;">📱 Recompilar APK Agora</button>
          <button class="primary-btn btn-xs" id="arvSyncFullGithubBtn" type="button" style="min-height:40px;" ${localState.githubSyncBusy ? 'disabled' : ''}>${localState.githubSyncBusy ? 'Enviando Web + APK…' : '🚀 Publicar Web + APK no GitHub'}</button>
        </div>
        ${localState.lastGithubRelease ? `
          <div class="arvion-test-banner ok" style="margin-top:10px;">
            <p style="margin:0 0 6px;"><strong>✅ GitHub Atualizado (${esc(localState.lastGithubRelease.owner)}/${esc(localState.lastGithubRelease.repo)}@${esc(localState.lastGithubRelease.branch)})</strong> · ${localState.lastGithubRelease.filesSynced} arquivos (${localState.lastGithubRelease.uploadedBlobs} novos) · ${localState.lastGithubRelease.skippedSecretsCount} segredos bloqueados</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <a class="secondary-btn btn-xs" href="${esc(localState.lastGithubRelease.commitUrl)}" target="_blank" rel="noopener noreferrer">Abrir Commit no GitHub ↗</a>
              <a class="secondary-btn btn-xs" href="${esc(localState.lastGithubRelease.repoUrl)}" target="_blank" rel="noopener noreferrer">Repositório ↗</a>
              ${localState.lastGithubRelease.apkDownloadUrl ? `<a class="primary-btn btn-xs" href="${esc(localState.lastGithubRelease.apkDownloadUrl)}" target="_blank" rel="noopener noreferrer">Link Direto do APK no GitHub ⬇</a>` : ''}
            </div>
          </div>
        ` : ''}
      </div>

      <div class="arvion-workspace-grid">
        <section class="holo-panel arvion-tree-panel">
          <div class="panel-head-row">
            <h3>1. Repositório (${filteredTree.length})</h3>
            <button class="secondary-btn btn-xs" id="arvionReloadBtn" type="button">Atualizar</button>
          </div>
          <input id="arvionTreeSearch" type="search" value="${esc(localState.treeFilter)}" placeholder="Filtrar arquivos (ex.: modules/)" aria-label="Filtrar arquivos do repositório">
          <div class="arvion-tree-list">
            ${filteredTree.map((f) => `
              <button type="button" class="arvion-file-btn ${f.path === localState.selectedPath ? 'active' : ''}" data-arv-file="${esc(f.path)}">
                <span>${esc(f.path)}</span>
                <small class="tabular-nums">${Math.max(1, Math.round((f.size || 0) / 1024))} KB</small>
              </button>
            `).join('') || '<p class="empty-msg">Nenhum arquivo encontrado.</p>'}
          </div>
        </section>

        <section class="holo-panel arvion-editor-panel">
          <div class="panel-head-row">
            <h3>2. Planejar &amp; Construir com IAs</h3>
            <div class="inline-btns">
              <button class="secondary-btn btn-xs" id="arvGotoConnectorsBtn" type="button">⚙ Permissões</button>
            </div>
          </div>

          ${localState.testOutput ? `
            <div class="arvion-test-banner ${localState.testOutput.ok ? 'ok' : 'err'}">
              <div class="panel-head-row">
                <strong>${esc(localState.testOutput.label)} · ${localState.testOutput.ok ? 'PASSOU' : 'FALHOU'} (${localState.testOutput.durationMs} ms)</strong>
                <button class="icon-btn-xs" id="arvionCloseTestOut" type="button" aria-label="Fechar saída">×</button>
              </div>
              <pre class="arvion-cmd-pre">${esc(localState.testOutput.output)}</pre>
            </div>
          ` : ''}

          <div class="creator-locked-notice" style="background:rgba(14,165,233,0.08);border-color:rgba(42,200,255,0.28);color:#e0f2fe;margin-bottom:10px;">
            <div class="panel-head-row" style="margin-bottom:6px;">
              <strong>🧠 Motor de Construção NEXUS (Todas IAs Grátis, Próprias, ChatGPT ou Claude)</strong>
              <span class="badge-chip tone-cyan">${anyAiReady ? 'IA Pronta' : 'Configure em Cofre / Conectores'}</span>
            </div>
            <div class="form-grid">
              <label>IA Construtora
                <select id="arvAiProviderSel">
                  ${providerOptionsHtml}
                </select>
              </label>
              <label>Objetivo de Construção ou Atualização
                <input id="arvAiInstructionInp" type="text" value="${esc(localState.aiDraftInstruction)}" placeholder="Ex.: Criar novo módulo ou corrigir bug em arquivo">
              </label>
            </div>
            <div class="inline-btns" style="margin-top:8px;">
              <button class="primary-btn btn-xs" id="arvAiAutoPlanBtn" type="button" style="min-height:42px;">🧭 Planejar &amp; Gerar Multi-Arquivos</button>
              <button class="secondary-btn btn-xs" id="arvAiProposeBtn" type="button" style="min-height:42px;">⚡ Atualizar Arquivo Selecionado</button>
            </div>
          </div>

          ${localState.lastAutoPlan ? `
            <div class="creator-locked-notice" style="background:rgba(16,185,129,0.08);border-color:rgba(52,211,153,0.34);margin-bottom:10px;">
              <div class="panel-head-row" style="margin-bottom:4px;">
                <strong>📋 Plano Gerado: ${esc(localState.lastAutoPlan.title)}</strong>
                <span class="badge-chip tone-ok">${esc(localState.lastAutoPlan.providerLabel || 'IA')}</span>
              </div>
              <p class="panel-note" style="margin:4px 0 6px;">${esc(localState.lastAutoPlan.summary)}</p>
              ${localState.lastAutoPlan.steps?.length ? `
                <ul style="margin:0 0 6px 16px;padding:0;font-size:12px;color:#cbd5e1;">
                  ${localState.lastAutoPlan.steps.map((s) => `<li>${esc(s)}</li>`).join('')}
                </ul>
              ` : ''}
            </div>
          ` : ''}

          <div class="form-grid">
            <label>Caminho do arquivo
              <input id="arvionPropPath" type="text" value="${esc(localState.selectedPath)}" placeholder="Ex.: modules/exemplo.js">
            </label>
            <label>Título da proposta
              <input id="arvionPropTitle" type="text" placeholder="Ex.: Ajuste de validação no módulo X">
            </label>
          </div>
          <label>Resumo / Objetivo da alteração
            <input id="arvionPropSummary" type="text" placeholder="Explique brevemente o motivo técnico desta edição">
          </label>
          <label>Conteúdo proposto
            <textarea id="arvionPropContent" class="arvion-code-textarea" rows="10" spellcheck="false">${esc(localState.editorContent)}</textarea>
          </label>
          <div class="panel-actions">
            <button class="primary-btn" id="arvionCreatePropBtn" type="button">Gerar Diff em Branch Isolada</button>
            <button class="secondary-btn" id="arvionLoadSelectedBtn" type="button">Recarregar Arquivo Original</button>
          </div>
        </section>
      </div>

      <section class="holo-panel arvion-proposals-panel">
        <div class="panel-head-row">
          <h3>Propostas &amp; Aprovação do Criador (${proposals.length})</h3>
          <span class="panel-note">Nenhuma alteração modifica arquivos ou branches sem sua aprovação explícita.</span>
        </div>
        <div class="arvion-proposals-list">
          ${proposals.map((p) => `
            <article class="arvion-prop-card">
              <div class="panel-head-row">
                <div>
                  <strong>${esc(p.title)}</strong>
                  <div class="arvion-prop-meta tabular-nums">
                    <code>${esc(p.branchName)}</code>
                    <span>${esc((p.files || []).map((f) => f.path).join(', '))}</span>
                    <span>${new Date(p.createdAt).toLocaleString('pt-BR')}</span>
                  </div>
                </div>
                <div class="inline-btns">
                  ${formatStatusBadge(p.status)}
                  ${p.testResults ? `<span class="badge-chip ${p.testResults.ok ? 'tone-ok' : 'tone-err'}">${p.testResults.ok ? 'Testes OK' : 'Falha Testes'}</span>` : ''}
                </div>
              </div>
              ${p.summary ? `<p class="panel-note">${esc(p.summary)}</p>` : ''}
              ${(p.files || []).map((f) => `
                <details class="arvion-diff-details" open>
                  <summary>Diff: <code>${esc(f.path)}</code></summary>
                  ${renderDiffHtml(f.diffOps || f.diff)}
                </details>
              `).join('')}
              ${p.githubSync?.branchUrl ? `<p class="panel-note tone-ok">Branch sincronizada no GitHub: <code>${esc(p.githubSync.branchName)}</code></p>` : ''}
              <div class="inline-btns arvion-prop-actions">
                <button class="secondary-btn btn-xs" data-prop-test="${esc(p.id)}" type="button">▶ Testar Proposta</button>
                <button class="secondary-btn btn-xs" data-prop-push="${esc(p.id)}" type="button">↗ Enviar Branch GitHub</button>
                ${p.status !== 'applied' && p.status !== 'rejected' ? `<button class="primary-btn btn-xs" data-prop-apply="${esc(p.id)}" type="button">✓ Aprovar e Aplicar</button>` : ''}
                ${p.status === 'applied' ? `<button class="danger-btn btn-xs" data-prop-revert="${esc(p.id)}" type="button">↺ Reverter Snapshot</button>` : ''}
                ${p.status !== 'applied' && p.status !== 'rejected' ? `<button class="danger-btn btn-xs" data-prop-reject="${esc(p.id)}" type="button">Descartar</button>` : ''}
              </div>
            </article>
          `).join('') || '<p class="empty-msg">Nenhuma proposta criada ainda. Selecione um arquivo acima ou peça ao ChatGPT / Claude / ARVION.</p>'}
        </div>
      </section>
    `;
  }

  function renderAiPermsBlock(prefix, permsObj = {}) {
    return `
      <div class="matrix-group-block" style="margin-top:10px;">
        <span class="matrix-group-title">Permissões do Conector no NEXUS</span>
        <div class="matrix-toggles">
          ${AI_PERM_ITEMS.map((item) => `
            <label class="matrix-toggle">
              <input type="checkbox" data-${prefix}-perm="${esc(item.id)}" ${permsObj[item.id] !== false ? 'checked' : ''}>
              <span>${esc(item.label)}</span>
            </label>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderConnectorsTab() {
    const conn = localState.overview?.connectors || { github: {}, vercel: {}, chatgpt: {}, claude: {}, vaultBuilder: {}, mcpServers: [] };
    const gh = conn.github || {};
    const vc = conn.vercel || {};
    const gpt = conn.chatgpt || {};
    const claude = conn.claude || {};
    const vb = conn.vaultBuilder || { enabled: true, permissions: {} };
    const mcps = conn.mcpServers || [];
    const ghPerms = gh.permissions || { readRepo: true, createBranches: true, commitChanges: false };
    const vaultModels = localState.overview?.vaultModels || [];

    return `
      ${localState.connectorMsg ? `<div class="arvion-test-banner ok"><p style="margin:0">${esc(localState.connectorMsg)}</p></div>` : ''}

      <section class="holo-panel" style="margin-bottom:14px;border-color:rgba(42,200,255,0.36);">
        <div class="panel-head-row">
          <div>
            <h3>⚡ Permissões do Auto-Construtor NEXUS (IAs Grátis do Cofre &amp; IAs Próprias)</h3>
            <p class="panel-note">Define o que o NEXUS pode fazer ao usar OpenRouter, Infinall, Groq, Cerebras, Mistral e suas IAs próprias para evoluir o aplicativo.</p>
          </div>
          <span class="badge-chip tone-ok">${vaultModels.length} IA(s) Conectada(s)</span>
        </div>
        <label class="matrix-toggle" style="margin-bottom:8px;">
          <input id="arvVbEnabled" type="checkbox" ${vb.enabled !== false ? 'checked' : ''}>
          <span>Permitir Auto-Construção no Repositório usando o Cofre de IAs</span>
        </label>
        ${renderAiPermsBlock('vb', vb.permissions || {})}
        <div class="panel-actions" style="margin-top:10px;">
          <button class="primary-btn" id="arvSaveVbBtn" type="button">Salvar Permissões do Auto-Construtor</button>
          <button class="secondary-btn" id="arvConnOpenVaultBtn" type="button">Abrir Cofre Mundial de IAs (Configurações)</button>
        </div>
      </section>

      <div class="split-2">
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>🤖 Conector ChatGPT (OpenAI)</h3>
            <span class="badge-chip ${gpt.configured ? 'tone-ok' : 'tone-warn'}">${gpt.configured ? 'Conectado' : 'Pendente'}</span>
          </div>
          <p class="panel-note">Ajuda a propor atualizações no código e interagir com seu GitHub dentro das permissões que você marcar${gpt.tokenHint ? ` (chave: <code>${esc(gpt.tokenHint)}</code>)` : ''}.</p>
          <label class="matrix-toggle" style="margin-bottom:8px;">
            <input id="arvGptEnabled" type="checkbox" ${gpt.enabled !== false ? 'checked' : ''}>
            <span>Conector ChatGPT Ativo</span>
          </label>
          <div class="form-grid">
            <label>Modelo OpenAI
              <input id="arvGptModel" type="text" value="${esc(gpt.model || 'gpt-4.1')}" placeholder="gpt-4.1">
            </label>
            <label>Endpoint Base HTTPS
              <input id="arvGptBaseUrl" type="url" value="${esc(gpt.baseUrl || 'https://api.openai.com/v1')}" placeholder="https://api.openai.com/v1">
            </label>
          </div>
          <label>OpenAI API Key (cifrada AES-256-GCM no servidor)
            <input id="arvGptKey" type="password" autocomplete="off" placeholder="sk-...">
          </label>
          ${renderAiPermsBlock('gpt', gpt.permissions || {})}
          <div class="panel-actions" style="margin-top:10px;">
            <button class="primary-btn" id="arvSaveGptBtn" type="button">Salvar ChatGPT</button>
            <button class="secondary-btn" id="arvTestGptBtn" type="button">Testar Conexão</button>
          </div>
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>✦ Conector Claude (Anthropic)</h3>
            <span class="badge-chip ${claude.configured ? 'tone-ok' : 'tone-warn'}">${claude.configured ? 'Conectado' : 'Pendente'}</span>
          </div>
          <p class="panel-note">Permite usar o Claude para revisar arquivos, sugerir melhorias e preparar commits no GitHub${claude.tokenHint ? ` (chave: <code>${esc(claude.tokenHint)}</code>)` : ''}.</p>
          <label class="matrix-toggle" style="margin-bottom:8px;">
            <input id="arvClaudeEnabled" type="checkbox" ${claude.enabled !== false ? 'checked' : ''}>
            <span>Conector Claude Ativo</span>
          </label>
          <label>Modelo Anthropic
            <input id="arvClaudeModel" type="text" value="${esc(claude.model || 'claude-3-7-sonnet-latest')}" placeholder="claude-3-7-sonnet-latest">
          </label>
          <label>Anthropic API Key (cifrada AES-256-GCM no servidor)
            <input id="arvClaudeKey" type="password" autocomplete="off" placeholder="sk-ant-...">
          </label>
          ${renderAiPermsBlock('claude', claude.permissions || {})}
          <div class="panel-actions" style="margin-top:10px;">
            <button class="primary-btn" id="arvSaveClaudeBtn" type="button">Salvar Claude</button>
            <button class="secondary-btn" id="arvTestClaudeBtn" type="button">Testar Conexão</button>
          </div>
        </section>
      </div>

      <div class="split-2" style="margin-top:14px;">
        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Conector GitHub</h3>
            <span class="badge-chip ${gh.configured ? 'tone-ok' : 'tone-warn'}">${gh.configured ? 'Configurado' : 'Pendente'}</span>
          </div>
          <p class="panel-note">Tokens são cifrados no servidor com AES-256-GCM e nunca retornam ao navegador${gh.tokenHint ? ` (atual: <code>${esc(gh.tokenHint)}</code>)` : ''}.</p>
          <label>Owner / Organização <input id="arvGhOwner" type="text" value="${esc(gh.owner || '')}" placeholder="ex.: seu-usuario"></label>
          <label>Repositório <input id="arvGhRepo" type="text" value="${esc(gh.repo || '')}" placeholder="ex.: nexus-orion"></label>
          <label>Branch Base <input id="arvGhBranch" type="text" value="${esc(gh.defaultBranch || 'main')}" placeholder="main"></label>
          <label>Personal Access Token (opcional se já salvo ou em GITHUB_TOKEN) <input id="arvGhToken" type="password" autocomplete="off" placeholder="ghp_..."></label>
          <div class="matrix-group-block" style="margin-top:10px;">
            <span class="matrix-group-title">Permissões de Escrita no GitHub</span>
            <div class="matrix-toggles">
              ${GH_PERM_ITEMS.map((item) => `
                <label class="matrix-toggle">
                  <input type="checkbox" data-gh-perm="${esc(item.id)}" ${ghPerms[item.id] !== false ? 'checked' : ''}>
                  <span>${esc(item.label)}</span>
                </label>
              `).join('')}
            </div>
          </div>
          <div class="panel-actions" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
            <button class="primary-btn" id="arvSaveGhBtn" type="button">Salvar GitHub</button>
            <button class="secondary-btn" id="arvTestGhBtn" type="button">Testar Conexão</button>
            <button class="primary-btn" id="arvConnSyncFullGithubBtn" type="button" ${localState.githubSyncBusy ? 'disabled' : ''}>${localState.githubSyncBusy ? 'Publicando…' : '🚀 Sincronizar Web + APK Agora'}</button>
          </div>
        </section>

        <section class="holo-panel">
          <div class="panel-head-row">
            <h3>Conector Vercel</h3>
            <span class="badge-chip ${vc.configured ? 'tone-ok' : 'tone-warn'}">${vc.configured ? 'Configurado' : 'Pendente'}</span>
          </div>
          <p class="panel-note">Consulta status e pré-visualizações de deploy sem publicar produção automaticamente${vc.tokenHint ? ` (atual: <code>${esc(vc.tokenHint)}</code>)` : ''}.</p>
          <label>Project ID <input id="arvVcProj" type="text" value="${esc(vc.projectId || '')}" placeholder="prj_..."></label>
          <label>Team ID (opcional) <input id="arvVcTeam" type="text" value="${esc(vc.teamId || '')}" placeholder="team_..."></label>
          <label>Vercel Token (opcional se já salvo ou em VERCEL_TOKEN) <input id="arvVcToken" type="password" autocomplete="off" placeholder="Token Vercel"></label>
          <div class="panel-actions">
            <button class="primary-btn" id="arvSaveVcBtn" type="button">Salvar Vercel</button>
            <button class="secondary-btn" id="arvTestVcBtn" type="button">Testar Conexão</button>
          </div>
        </section>
      </div>

      <section class="holo-panel" style="margin-top:14px">
        <div class="panel-head-row">
          <h3>Servidores Compatíveis com MCP (${mcps.length})</h3>
        </div>
        <div class="form-grid">
          <label>Nome do Servidor <input id="arvMcpName" type="text" placeholder="Ex.: Docs / Repo MCP"></label>
          <label>Endpoint HTTPS (bloqueia IPs privados) <input id="arvMcpUrl" type="url" placeholder="https://mcp.exemplo.com/rpc"></label>
          <label>Ferramentas (vírgula) <input id="arvMcpTools" type="text" placeholder="search_docs, list_issues"></label>
          <label>Bearer Token (opcional) <input id="arvMcpToken" type="password" autocomplete="off" placeholder="Opcional"></label>
        </div>
        <div class="panel-actions">
          <button class="primary-btn" id="arvAddMcpBtn" type="button">Adicionar Servidor MCP</button>
        </div>
        <div class="list-stack" style="margin-top:12px">
          ${mcps.map((m) => `
            <div class="archive-item">
              <div class="panel-head-row">
                <strong>${esc(m.name)}</strong>
                <span class="tone-muted">${esc(m.url)}</span>
              </div>
              <p class="panel-note">Tools: ${esc((m.tools || []).join(', ') || 'Descoberta via tools/list')}${m.tokenHint ? ` · Token ${esc(m.tokenHint)}` : ''}</p>
              <div class="inline-btns">
                <button class="secondary-btn btn-xs" data-mcp-test="${esc(m.id)}" type="button">Testar tools/list</button>
                <button class="danger-btn btn-xs" data-mcp-del="${esc(m.id)}" type="button">Remover</button>
              </div>
            </div>
          `).join('') || '<p class="empty-msg">Nenhum servidor MCP cadastrado.</p>'}
        </div>
      </section>
    `;
  }

  function renderAuditTab() {
    const logs = localState.overview?.auditLog || [];
    return `
      <section class="holo-panel">
        <div class="panel-head-row">
          <h3>Registro de Auditoria &amp; Ações (${logs.length})</h3>
        </div>
        <div class="list-stack">
          ${logs.map((entry) => `
            <div class="archive-item">
              <div class="panel-head-row">
                <strong>${esc(entry.action)}</strong>
                <span class="tabular-nums tone-muted">${new Date(entry.at).toLocaleString('pt-BR')}</span>
              </div>
              <p class="panel-note">${esc(entry.detail || '')} · <span>@${esc(entry.actorUsername || entry.actor || 'creator')}</span></p>
            </div>
          `).join('') || '<p class="empty-msg">Nenhuma operação registrada ainda.</p>'}
        </div>
      </section>
    `;
  }

  function renderNexusStudioTab() {
    const ov = localState.overview || { geminiConfigured: false, vaultModels: [], agentSessions: [], connectors: {} };
    const vaultModels = Array.isArray(ov.vaultModels) ? ov.vaultModels : [];
    const geminiReady = Boolean(ov.geminiConfigured);
    const sessions = Array.isArray(ov.agentSessions) ? ov.agentSessions : [];
    const gpt = ov.connectors?.chatgpt || {};

    const engineOptions = [
      `<option value="gemini-4-hydrogen" ${localState.studioProvider === 'gemini-4-hydrogen' ? 'selected' : ''}>✦ Gemini 4 Hydrogen (Nativo NEXUS Studio)${geminiReady ? ' · Ativo' : ' · Usar Cofre'}</option>`,
      ...vaultModels.map((vm) => `<option value="${esc(vm.id)}" ${localState.studioProvider === vm.id ? 'selected' : ''}>🌐 ${esc(vm.name)} · ${esc(vm.badge)}</option>`),
      gpt.configured ? `<option value="chatgpt" ${localState.studioProvider === 'chatgpt' ? 'selected' : ''}>🤖 ChatGPT (${esc(gpt.model || 'gpt-4.1')})</option>` : '',
    ].join('');

    const currentSession = sessions.find((s) => s.id === localState.studioActiveSessionId) || null;
    const canRollbackCurrent = Boolean(currentSession && currentSession.snapshotCount > 0 && currentSession.status !== 'reverted');

    return `
      <section class="holo-panel arvion-studio-hero">
        <div class="panel-head-row">
          <div>
            <p class="eyebrow">NEXUS STUDIO · MODO AGENTE AUTÔNOMO (CRIADOR)</p>
            <h3>Poderes Internos de Engenharia (Ler · Buscar · Editar · Testar · Reverter)</h3>
            <p class="panel-note">Evolua qualquer parte do NEXUS diretamente de dentro do aplicativo, sem depender de cota diária externa. Cada sessão grava snapshots para reversão instantânea em 1 clique.</p>
          </div>
          <span class="badge-chip ${geminiReady || vaultModels.length ? 'tone-ok' : 'tone-warn'}">${geminiReady ? 'Gemini 4 Pronto' : `${vaultModels.length} IA(s) Cofre`}</span>
        </div>

        <div class="arvion-studio-presets">
          <button class="secondary-btn btn-xs" data-studio-preset="Rode npm run lint e npm test no repositório e me mostre um diagnóstico completo." type="button">🔍 Auditar Lint &amp; Testes</button>
          <button class="secondary-btn btn-xs" data-studio-preset="Inspecione lib/orionCore.js e api/chat.js e verifique se há qualquer bug ou melhoria de resposta." type="button">🧠 Auditar Motor NEXUS</button>
          <button class="secondary-btn btn-xs" data-studio-preset="Verifique os arquivos de KlyraTalk (lib/klyraCore.js e modules/klyraTalk.js) e rode npm test." type="button">🎭 Checar KlyraTalk</button>
          <button class="secondary-btn btn-xs" data-studio-preset="Execute npm run build para garantir que o empacotamento completo está saudável." type="button">⚙ Testar Build</button>
        </div>

        <div class="form-grid" style="margin-top:10px;">
          <label>Motor do Agente
            <select id="arvStudioProviderSel" ${localState.studioBusy ? 'disabled' : ''}>
              ${engineOptions}
            </select>
          </label>
          <label>Acesso às Ferramentas
            <input type="text" readonly value="list_dir · view_file · grep_search · replace_file · write_file · delete_file · run_command">
          </label>
        </div>

        <label style="margin-top:10px;display:block;">Objetivo / Comando para o NEXUS Studio executar
          <textarea id="arvStudioGoalInput" rows="3" maxlength="2200" placeholder="Ex.: Leia modules/klyraTalk.js, adicione um novo filtro na galeria e rode npm test para confirmar." ${localState.studioBusy ? 'disabled' : ''}>${esc(localState.studioGoal)}</textarea>
        </label>

        <div class="panel-actions" style="margin-top:10px;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="inline-btns">
            <button class="primary-btn" id="arvStudioRunBtn" type="button" ${localState.studioBusy ? 'disabled' : ''}>
              ${localState.studioBusy ? '⚡ Agente Executando…' : '⚡ Executar com NEXUS Studio'}
            </button>
            ${canRollbackCurrent ? `
              <button class="danger-btn" data-studio-rollback="${esc(currentSession.id)}" type="button">↺ Reverter Alterações da Sessão (${currentSession.snapshotCount} arq.)</button>
            ` : ''}
          </div>
          ${localState.studioStatus ? `<span class="badge-chip tone-cyan">${esc(localState.studioStatus)}</span>` : ''}
        </div>

        ${localState.studioError ? `<div class="arvion-test-banner err" style="margin-top:10px;"><strong>Erro:</strong> ${esc(localState.studioError)}</div>` : ''}
      </section>

      ${(localState.studioEvents.length || localState.studioSummary || localState.studioDiffs.length) ? `
        <section class="holo-panel" style="margin-top:14px;">
          <div class="panel-head-row">
            <h3>Execução ao Vivo (${localState.studioEvents.length} passos)</h3>
            ${currentSession ? formatStatusBadge(currentSession.status) : ''}
          </div>
          ${localState.studioEvents.length ? `
            <div class="arvion-studio-timeline">
              ${localState.studioEvents.map((ev) => `
                <div class="arvion-timeline-step ${ev.ok === false ? 'is-err' : (ev.kind === 'result' ? 'is-ok' : '')}">
                  <span class="arvion-step-tag">${esc(ev.kind === 'call' ? 'TOOL' : 'RES')}</span>
                  <code>${esc(ev.name)}</code>
                  <span class="arvion-step-detail">${esc(ev.detail)}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}

          ${localState.studioDiffs.length ? `
            <div style="margin-top:12px;">
              <strong style="display:block;margin-bottom:6px;">Arquivos Modificados nesta Sessão (${localState.studioDiffs.length})</strong>
              ${localState.studioDiffs.map((df) => `
                <details class="arvion-diff-details" open>
                  <summary><code>${esc(df.path)}</code> · <span>${esc(df.action)}</span> (+${Number(df.diffStats?.added || 0)} / -${Number(df.diffStats?.removed || 0)})</summary>
                  ${renderDiffHtml(df.diffOps)}
                </details>
              `).join('')}
            </div>
          ` : ''}

          ${localState.studioSummary ? `
            <div class="arvion-studio-summary">
              <strong>Relatório do Agente</strong>
              <p>${esc(localState.studioSummary)}</p>
            </div>
          ` : ''}
        </section>
      ` : ''}

      <section class="holo-panel" style="margin-top:14px;">
        <div class="panel-head-row">
          <h3>Histórico de Sessões Autônomas (${sessions.length})</h3>
          <span class="panel-note">Reverta qualquer sessão aplicada com 1 clique caso queira voltar ao estado anterior.</span>
        </div>
        <div class="list-stack">
          ${sessions.map((s) => `
            <article class="archive-item">
              <div class="panel-head-row">
                <div>
                  <strong>${esc(s.goal.slice(0, 120))}</strong>
                  <div class="arvion-prop-meta tabular-nums">
                    <span>${esc(s.providerLabel)}</span>
                    <span>${s.changedFiles?.length || 0} arquivo(s) alterado(s)</span>
                    <span>${new Date(s.createdAt).toLocaleString('pt-BR')}</span>
                  </div>
                </div>
                <div class="inline-btns">
                  ${formatStatusBadge(s.status)}
                  ${s.snapshotCount > 0 && s.status !== 'reverted' ? `<button class="danger-btn btn-xs" data-studio-rollback="${esc(s.id)}" type="button">↺ Reverter</button>` : ''}
                </div>
              </div>
              ${s.summary ? `<p class="panel-note" style="margin-top:6px;">${esc(s.summary.slice(0, 280))}</p>` : ''}
            </article>
          `).join('') || '<p class="empty-msg">Nenhuma execução do NEXUS Studio registrada ainda.</p>'}
        </div>
      </section>
    `;
  }

  function render(container, api) {
    container.innerHTML = `
      <div class="module-header">
        <div>
          <p class="eyebrow">ARVION · SISTEMA DE ENGENHARIA DE SOFTWARE</p>
          <h1>ARVION Workspace</h1>
          <p class="module-sub">NEXUS Studio Autônomo, análise de repositório, propostas em branch isolada, testes e reversão segura.</p>
        </div>
        <div class="module-actions">
          <button class="primary-btn" id="arvionOpenAgentBtn" type="button">Abrir ARVION no Chat</button>
          <button class="secondary-btn" data-nav-back="central" type="button">← Voltar</button>
        </div>
      </div>

      <div class="seg-tabs arvion-tabs" role="tablist">
        <button class="seg-tab ${localState.tab === 'studio' ? 'active' : ''}" data-arv-tab="studio" type="button">⚡ NEXUS Studio (Agente)</button>
        <button class="seg-tab ${localState.tab === 'workspace' ? 'active' : ''}" data-arv-tab="workspace" type="button">Workspace &amp; Diffs</button>
        <button class="seg-tab ${localState.tab === 'connectors' ? 'active' : ''}" data-arv-tab="connectors" type="button">Conectores (ChatGPT / Claude / GitHub)</button>
        <button class="seg-tab ${localState.tab === 'audit' ? 'active' : ''}" data-arv-tab="audit" type="button">Logs &amp; Auditoria</button>
      </div>

      <div id="arvionTabBody">
        ${localState.loading && !localState.overview
          ? '<section class="holo-panel"><p class="panel-note">Carregando repositório e estado do ARVION…</p></section>'
          : (localState.tab === 'studio'
            ? renderNexusStudioTab()
            : (localState.tab === 'connectors'
              ? renderConnectorsTab()
              : (localState.tab === 'audit' ? renderAuditTab() : renderWorkspaceTab())))}
      </div>
    `;

    container.querySelectorAll('[data-nav-back]').forEach((b) => {
      b.onclick = () => api.navigate('central');
    });
    container.querySelector('#arvionOpenAgentBtn')?.addEventListener('click', () => {
      const sel = document.getElementById('agentSelect');
      if (sel) sel.value = 'arvion';
      api.navigate('chat');
      api.toast('Agente ARVION selecionado no Chat.');
    });
    container.querySelectorAll('[data-arv-tab]').forEach((btn) => {
      btn.onclick = () => {
        localState.tab = btn.dataset.arvTab;
        render(container, api);
      };
    });

    if (localState.tab === 'studio') wireNexusStudioEvents(container, api);
    else if (localState.tab === 'workspace') wireWorkspaceEvents(container, api);
    else if (localState.tab === 'connectors') wireConnectorEvents(container, api);
  }

  function wireNexusStudioEvents(container, api) {
    container.querySelectorAll('[data-studio-preset]').forEach((btn) => {
      btn.onclick = () => {
        localState.studioGoal = btn.dataset.studioPreset || '';
        const ta = container.querySelector('#arvStudioGoalInput');
        if (ta) ta.value = localState.studioGoal;
      };
    });

    container.querySelector('#arvStudioProviderSel')?.addEventListener('change', (e) => {
      localState.studioProvider = e.target.value;
    });

    container.querySelector('#arvStudioGoalInput')?.addEventListener('input', (e) => {
      localState.studioGoal = e.target.value;
    });

    container.querySelectorAll('[data-studio-rollback]').forEach((btn) => {
      btn.onclick = async () => {
        const sid = btn.dataset.studioRollback;
        btn.disabled = true;
        try {
          const data = await apiJson('/api/arvion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'rollback_agent_session', sessionId: sid }),
          }, api);
          if (localState.overview) {
            localState.overview.agentSessions = data.agentSessions;
            localState.overview.auditLog = data.auditLog;
          }
          localState.studioStatus = 'Sessão revertida com sucesso!';
          render(container, api);
          api.toast(`Alterações revertidas (${data.restored?.length || 0} arquivo(s)).`);
        } catch (err) {
          api.toast(err.message);
          btn.disabled = false;
        }
      };
    });

    container.querySelector('#arvStudioRunBtn')?.addEventListener('click', async () => {
      const goal = (container.querySelector('#arvStudioGoalInput')?.value || localState.studioGoal || '').trim();
      const provider = container.querySelector('#arvStudioProviderSel')?.value || localState.studioProvider;
      localState.studioGoal = goal;
      localState.studioProvider = provider;
      if (goal.length < 4) {
        api.toast('Descreva o comando ou alteração para o NEXUS Studio.');
        return;
      }

      localState.studioBusy = true;
      localState.studioError = '';
      localState.studioStatus = 'Iniciando sessão autônoma…';
      localState.studioEvents = [];
      localState.studioDiffs = [];
      localState.studioSummary = '';
      render(container, api);

      try {
        const headers = {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...(api?.getAuthHeaders ? api.getAuthHeaders() : {}),
        };
        const r = await fetch('/api/arvion', {
          method: 'POST',
          headers,
          body: JSON.stringify({ action: 'ai_agent_stream', goal, provider }),
        });
        const ct = String(r.headers.get('content-type') || '');
        if (!ct.includes('text/event-stream')) {
          const data = await r.json().catch(() => ({}));
          throw new Error(data.error || `HTTP ${r.status}`);
        }
        const reader = r.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';

        const handleSseChunk = (chunk) => {
          buffer += chunk;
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
              const rawJson = line.slice(5).trim();
              if (!rawJson) continue;
              let payload;
              try { payload = JSON.parse(rawJson); } catch { continue; }
              if (currentEvent === 'session') {
                localState.studioActiveSessionId = payload.sessionId;
                localState.studioStatus = payload.providerLabel || 'Sessão ativa';
              } else if (currentEvent === 'status') {
                localState.studioStatus = payload.label || '';
                render(container, api);
              } else if (currentEvent === 'tool_call') {
                const argText = Object.entries(payload.args || {})
                  .map(([k, v]) => `${k}=${typeof v === 'string' ? v.slice(0, 48) : JSON.stringify(v)}`)
                  .join(' · ');
                localState.studioEvents.push({ kind: 'call', name: payload.name, detail: argText || 'executando…' });
                render(container, api);
              } else if (currentEvent === 'tool_result') {
                localState.studioEvents.push({
                  kind: 'result',
                  name: payload.name,
                  ok: payload.ok !== false,
                  detail: payload.summary || 'OK',
                });
                render(container, api);
              } else if (currentEvent === 'diff') {
                const idx = localState.studioDiffs.findIndex((d) => d.path === payload.path);
                if (idx >= 0) localState.studioDiffs[idx] = payload;
                else localState.studioDiffs.push(payload);
                render(container, api);
              } else if (currentEvent === 'delta') {
                localState.studioSummary = payload.text || localState.studioSummary;
                render(container, api);
              } else if (currentEvent === 'error') {
                localState.studioError = payload.error || 'Falha na sessão.';
              } else if (currentEvent === 'done') {
                if (localState.overview) {
                  if (Array.isArray(payload.agentSessions)) localState.overview.agentSessions = payload.agentSessions;
                  if (Array.isArray(payload.auditLog)) localState.overview.auditLog = payload.auditLog;
                }
                if (payload.session?.id) localState.studioActiveSessionId = payload.session.id;
                localState.studioStatus = 'Concluído!';
              }
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          handleSseChunk(decoder.decode(value, { stream: true }));
        }
        if (buffer.trim()) handleSseChunk('\n\n');
      } catch (err) {
        localState.studioError = err.message || 'Erro ao executar NEXUS Studio.';
        api.toast(localState.studioError);
      } finally {
        localState.studioBusy = false;
        render(container, api);
      }
    });
  }

  function wireWorkspaceEvents(container, api) {
    container.querySelector('#arvionReloadBtn')?.addEventListener('click', () => loadOverviewAndRender(container, api));
    container.querySelector('#arvionCloseTestOut')?.addEventListener('click', () => {
      localState.testOutput = null;
      render(container, api);
    });
    container.querySelector('#arvGotoConnectorsBtn')?.addEventListener('click', () => {
      localState.tab = 'connectors';
      render(container, api);
    });
    container.querySelector('#arvGotoVaultSettingsBtn')?.addEventListener('click', () => {
      api.navigate('settings');
      setTimeout(() => document.getElementById('settingsAiVaultMount')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    });
    const runFullGithubSync = async () => {
      if (localState.githubSyncBusy) return;
      localState.githubSyncBusy = true;
      render(container, api);
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'sync_full_release_github' }),
        }, api);
        localState.lastGithubRelease = data.release || null;
        if (localState.overview && data.auditLog) localState.overview.auditLog = data.auditLog;
        localState.connectorMsg = `Web + APK sincronizados em ${data.release?.owner}/${data.release?.repo}@${data.release?.branch}! (${data.release?.skippedSecretsCount || 0} arquivos sensíveis protegidos)`;
        api.toast('🚀 GitHub atualizado com Web + APK mais recente (segredos protegidos)!');
      } catch (err) {
        api.toast(err.message);
      } finally {
        localState.githubSyncBusy = false;
        render(container, api);
      }
    };
    container.querySelector('#arvSyncFullGithubBtn')?.addEventListener('click', runFullGithubSync);
    const searchEl = container.querySelector('#arvionTreeSearch');
    if (searchEl) {
      searchEl.oninput = () => {
        localState.treeFilter = searchEl.value;
        render(container, api);
        const again = container.querySelector('#arvionTreeSearch');
        if (again) {
          again.focus();
          again.setSelectionRange(again.value.length, again.value.length);
        }
      };
    }

    container.querySelectorAll('[data-arv-file]').forEach((btn) => {
      btn.onclick = () => loadFileIntoEditor(btn.dataset.arvFile, container, api);
    });
    container.querySelector('#arvionLoadSelectedBtn')?.addEventListener('click', () => {
      const p = container.querySelector('#arvionPropPath')?.value.trim() || localState.selectedPath;
      loadFileIntoEditor(p, container, api);
    });

    container.querySelector('#arvAiAutoPlanBtn')?.addEventListener('click', async () => {
      const provider = container.querySelector('#arvAiProviderSel')?.value || 'chatgpt';
      const instruction = container.querySelector('#arvAiInstructionInp')?.value.trim() || '';
      const targetPath = container.querySelector('#arvionPropPath')?.value.trim() || localState.selectedPath;
      localState.aiDraftProvider = provider;
      localState.aiDraftInstruction = instruction;
      if (instruction.length < 6) {
        api.toast('Descreva o objetivo do plano de construção (mínimo 6 caracteres).');
        return;
      }
      const btn = container.querySelector('#arvAiAutoPlanBtn');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Planejando repositório…';
      }
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'ai_auto_plan',
            provider,
            path: targetPath,
            goal: instruction,
            autoCreateProposal: true,
          }),
        }, api);
        localState.lastAutoPlan = data.plan || null;
        if (localState.overview) {
          localState.overview.proposals = data.proposals;
          localState.overview.auditLog = data.auditLog;
        }
        render(container, api);
        api.toast(data.proposal ? 'Plano e proposta multi-arquivo prontos para sua aprovação!' : 'Plano de engenharia gerado pelo NEXUS!');
      } catch (err) {
        api.toast(err.message);
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🧭 Planejar & Gerar Multi-Arquivos';
        }
      }
    });

    container.querySelector('#arvAiProposeBtn')?.addEventListener('click', async () => {
      const provider = container.querySelector('#arvAiProviderSel')?.value || 'chatgpt';
      const instruction = container.querySelector('#arvAiInstructionInp')?.value.trim() || '';
      const targetPath = container.querySelector('#arvionPropPath')?.value.trim() || localState.selectedPath;
      localState.aiDraftProvider = provider;
      localState.aiDraftInstruction = instruction;
      if (instruction.length < 6) {
        api.toast('Descreva o que a IA deve atualizar (mínimo 6 caracteres).');
        return;
      }
      const btn = container.querySelector('#arvAiProposeBtn');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Gerando proposta…';
      }
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'ai_propose_update',
            provider,
            path: targetPath,
            instruction,
          }),
        }, api);
        if (localState.overview) {
          localState.overview.proposals = data.proposals;
          localState.overview.auditLog = data.auditLog;
        }
        render(container, api);
        api.toast('Proposta da IA criada em branch isolada! Revise o diff antes de aplicar.');
      } catch (err) {
        api.toast(err.message);
        if (btn) {
          btn.disabled = false;
          btn.textContent = '⚡ Atualizar Arquivo Selecionado';
        }
      }
    });

    container.querySelectorAll('[data-arv-run]').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const data = await apiJson('/api/arvion?action=run_tests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'run_tests', commandKey: btn.dataset.arvRun }),
          }, api);
          localState.testOutput = data.result;
          if (localState.overview) {
            localState.overview.proposals = data.proposals;
            localState.overview.auditLog = data.auditLog;
          }
          render(container, api);
          api.toast(data.result.ok ? 'Execução concluída com sucesso!' : 'Execução retornou falhas.');
        } catch (err) {
          api.toast(err.message);
          btn.disabled = false;
        }
      };
    });

    container.querySelector('#arvionCreatePropBtn')?.addEventListener('click', async () => {
      const filePath = container.querySelector('#arvionPropPath')?.value.trim();
      const title = container.querySelector('#arvionPropTitle')?.value.trim() || `Atualizar ${filePath}`;
      const summary = container.querySelector('#arvionPropSummary')?.value.trim();
      const newContent = container.querySelector('#arvionPropContent')?.value ?? '';
      if (!filePath) return api.toast('Informe o caminho do arquivo.');
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_proposal',
            title,
            summary,
            files: [{ path: filePath, newContent }],
          }),
        }, api);
        if (localState.overview) {
          localState.overview.proposals = data.proposals;
          localState.overview.auditLog = data.auditLog;
        }
        render(container, api);
        api.toast('Proposta gerada em branch isolada! Revise o diff abaixo.');
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelectorAll('[data-prop-test]').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const data = await apiJson('/api/arvion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'run_tests', commandKey: 'test', proposalId: btn.dataset.propTest }),
          }, api);
          localState.testOutput = data.result;
          localState.overview.proposals = data.proposals;
          localState.overview.auditLog = data.auditLog;
          render(container, api);
          api.toast(data.result.ok ? 'Testes da proposta passaram!' : 'Testes falharam.');
        } catch (err) {
          api.toast(err.message);
          btn.disabled = false;
        }
      };
    });

    container.querySelectorAll('[data-prop-apply]').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const data = await apiJson('/api/arvion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'apply_proposal', proposalId: btn.dataset.propApply }),
          }, api);
          localState.overview.proposals = data.proposals;
          localState.overview.auditLog = data.auditLog;
          render(container, api);
          api.toast('Proposta aprovada e aplicada com snapshot salvo para reversão.');
        } catch (err) {
          api.toast(err.message);
          btn.disabled = false;
        }
      };
    });

    container.querySelectorAll('[data-prop-revert]').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const data = await apiJson('/api/arvion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'revert_proposal', proposalId: btn.dataset.propRevert }),
          }, api);
          localState.overview.proposals = data.proposals;
          localState.overview.auditLog = data.auditLog;
          render(container, api);
          api.toast('Alteração revertida a partir do snapshot original.');
        } catch (err) {
          api.toast(err.message);
          btn.disabled = false;
        }
      };
    });

    container.querySelectorAll('[data-prop-reject]').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const data = await apiJson('/api/arvion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'reject_proposal', proposalId: btn.dataset.propReject }),
          }, api);
          localState.overview.proposals = data.proposals;
          localState.overview.auditLog = data.auditLog;
          render(container, api);
          api.toast('Proposta descartada.');
        } catch (err) {
          api.toast(err.message);
          btn.disabled = false;
        }
      };
    });

    container.querySelectorAll('[data-prop-push]').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const data = await apiJson('/api/arvion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'push_github_branch', proposalId: btn.dataset.propPush }),
          }, api);
          localState.overview.proposals = data.proposals;
          localState.overview.auditLog = data.auditLog;
          render(container, api);
          api.toast('Branch isolada enviada ao GitHub!');
        } catch (err) {
          api.toast(err.message);
          btn.disabled = false;
        }
      };
    });
  }

  function collectPerms(container, attr) {
    const out = {};
    container.querySelectorAll(`[${attr}]`).forEach((cb) => {
      out[cb.getAttribute(attr)] = cb.checked;
    });
    return out;
  }

  function wireConnectorEvents(container, api) {
    container.querySelector('#arvConnOpenVaultBtn')?.addEventListener('click', () => {
      api.navigate('settings');
      setTimeout(() => document.getElementById('settingsAiVaultMount')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    });
    container.querySelector('#arvSaveVbBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_connector',
            kind: 'vaultBuilder',
            enabled: Boolean(container.querySelector('#arvVbEnabled')?.checked),
            permissions: collectPerms(container, 'data-vb-perm'),
          }),
        }, api);
        localState.overview.connectors = data.connectors;
        localState.overview.auditLog = data.auditLog;
        localState.connectorMsg = 'Permissões do Auto-Construtor NEXUS salvas com sucesso!';
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });
    container.querySelector('#arvSaveGptBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_connector',
            kind: 'chatgpt',
            enabled: Boolean(container.querySelector('#arvGptEnabled')?.checked),
            model: container.querySelector('#arvGptModel')?.value.trim(),
            baseUrl: container.querySelector('#arvGptBaseUrl')?.value.trim(),
            apiKey: container.querySelector('#arvGptKey')?.value,
            permissions: collectPerms(container, 'data-gpt-perm'),
          }),
        }, api);
        localState.overview.connectors = data.connectors;
        localState.overview.auditLog = data.auditLog;
        localState.connectorMsg = 'Conector ChatGPT e permissões salvos no servidor.';
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#arvTestGptBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'test_connector', kind: 'chatgpt' }),
        }, api);
        localState.connectorMsg = data.message;
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#arvSaveClaudeBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_connector',
            kind: 'claude',
            enabled: Boolean(container.querySelector('#arvClaudeEnabled')?.checked),
            model: container.querySelector('#arvClaudeModel')?.value.trim(),
            apiKey: container.querySelector('#arvClaudeKey')?.value,
            permissions: collectPerms(container, 'data-claude-perm'),
          }),
        }, api);
        localState.overview.connectors = data.connectors;
        localState.overview.auditLog = data.auditLog;
        localState.connectorMsg = 'Conector Claude e permissões salvos no servidor.';
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#arvTestClaudeBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'test_connector', kind: 'claude' }),
        }, api);
        localState.connectorMsg = data.message;
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#arvSaveGhBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_connector',
            kind: 'github',
            owner: container.querySelector('#arvGhOwner')?.value.trim(),
            repo: container.querySelector('#arvGhRepo')?.value.trim(),
            defaultBranch: container.querySelector('#arvGhBranch')?.value.trim(),
            token: container.querySelector('#arvGhToken')?.value,
            permissions: collectPerms(container, 'data-gh-perm'),
          }),
        }, api);
        localState.overview.connectors = data.connectors;
        localState.overview.auditLog = data.auditLog;
        localState.connectorMsg = 'Conector GitHub e permissões salvos com criptografia no servidor.';
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#arvTestGhBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'test_connector', kind: 'github' }),
        }, api);
        localState.connectorMsg = data.message;
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#arvConnSyncFullGithubBtn')?.addEventListener('click', async () => {
      if (localState.githubSyncBusy) return;
      localState.githubSyncBusy = true;
      render(container, api);
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'sync_full_release_github' }),
        }, api);
        localState.lastGithubRelease = data.release || null;
        if (localState.overview && data.auditLog) localState.overview.auditLog = data.auditLog;
        localState.connectorMsg = `Release Web + APK sincronizada em ${data.release?.commitUrl || 'GitHub'} (0 segredos expostos).`;
        api.toast('🚀 Repositório GitHub atualizado com sucesso!');
      } catch (err) {
        api.toast(err.message);
      } finally {
        localState.githubSyncBusy = false;
        render(container, api);
      }
    });

    container.querySelector('#arvSaveVcBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_connector',
            kind: 'vercel',
            projectId: container.querySelector('#arvVcProj')?.value.trim(),
            teamId: container.querySelector('#arvVcTeam')?.value.trim(),
            token: container.querySelector('#arvVcToken')?.value,
          }),
        }, api);
        localState.overview.connectors = data.connectors;
        localState.overview.auditLog = data.auditLog;
        localState.connectorMsg = 'Conector Vercel salvo com criptografia no servidor.';
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#arvTestVcBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'test_connector', kind: 'vercel' }),
        }, api);
        localState.connectorMsg = data.message;
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelector('#arvAddMcpBtn')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/arvion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_connector',
            kind: 'mcp',
            name: container.querySelector('#arvMcpName')?.value.trim(),
            url: container.querySelector('#arvMcpUrl')?.value.trim(),
            tools: container.querySelector('#arvMcpTools')?.value.trim(),
            token: container.querySelector('#arvMcpToken')?.value,
          }),
        }, api);
        localState.overview.connectors = data.connectors;
        localState.overview.auditLog = data.auditLog;
        localState.connectorMsg = 'Servidor MCP adicionado.';
        render(container, api);
      } catch (err) {
        api.toast(err.message);
      }
    });

    container.querySelectorAll('[data-mcp-test]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const data = await apiJson('/api/arvion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'test_connector', kind: 'mcp', id: btn.dataset.mcpTest }),
          }, api);
          localState.connectorMsg = data.message;
          render(container, api);
        } catch (err) {
          api.toast(err.message);
        }
      };
    });

    container.querySelectorAll('[data-mcp-del]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const data = await apiJson('/api/arvion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'save_connector', kind: 'remove_mcp', id: btn.dataset.mcpDel }),
          }, api);
          localState.overview.connectors = data.connectors;
          localState.overview.auditLog = data.auditLog;
          render(container, api);
        } catch (err) {
          api.toast(err.message);
        }
      };
    });
  }

  async function loadFileIntoEditor(filePath, container, api) {
    try {
      const data = await apiJson(`/api/arvion?action=file&path=${encodeURIComponent(filePath)}`, {}, api);
      localState.selectedPath = data.file.path;
      localState.editorLoadedPath = data.file.path;
      localState.editorContent = data.file.content || '';
      render(container, api);
    } catch (err) {
      api.toast(err.message);
    }
  }

  async function loadOverviewAndRender(container, api) {
    localState.loading = true;
    render(container, api);
    try {
      const data = await apiJson('/api/arvion?action=overview', {}, api);
      localState.overview = data;
      localState.loading = false;
      if (!localState.editorLoadedPath && data.repoTree?.length) {
        const initialFile = data.repoTree.find((f) => f.path === localState.selectedPath)?.path || data.repoTree[0].path;
        await loadFileIntoEditor(initialFile, container, api);
        return;
      }
      render(container, api);
    } catch (err) {
      localState.loading = false;
      api.toast(err.message);
      render(container, api);
    }
  }

  function setTab(tabName) {
    if (['studio', 'workspace', 'connectors', 'audit'].includes(tabName)) {
      localState.tab = tabName;
    }
  }

  function mount(container, api, user) {
    if (!container) return;
    if (!user || !user.isCreator || !user.verified) {
      renderLockedGate(container, api, user);
      return;
    }
    loadOverviewAndRender(container, api);
  }

  root.NexusArvionPanel = { mount, setTab };
}(typeof window !== 'undefined' ? window : this));
