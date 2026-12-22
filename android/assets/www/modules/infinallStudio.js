(function initInfinallStudio(root) {
  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function apiJson(apiFetchFn, url, opts = {}) {
    const fn = apiFetchFn || fetch;
    const res = await fn(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    return data;
  }

  const DEFAULT_MODELS = [
    { id: 'infinall::auto', name: 'Infinall · Auto Router', desc: 'Roteador automático das IAs Infinall' },
    { id: 'infinall::brand-brain', name: 'Infinall · Brand Brain', desc: 'Estratégia e contexto de marca' },
    { id: 'infinall::campaign-generator', name: 'Infinall · Campaign Generator', desc: 'Campanhas, textos e lançamentos' },
    { id: 'infinall::image-studio', name: 'Infinall · Image Studio', desc: 'Direção visual e prompts de imagem' },
    { id: 'infinall::video-studio', name: 'Infinall · Video Studio', desc: 'Roteiros e cenas de vídeo' },
    { id: 'infinall::mcp-router', name: 'Infinall · MCP Router', desc: 'Orquestração multi-agentes Infinall' },
  ];

  function createInfinallController() {
    let activeTab = 'workspace';
    let showEmbedFrame = false;
    let statusData = null;
    let chatMessages = [];
    let selectedModel = 'infinall::auto';
    let busy = false;
    let bridgeFeedback = null;
    let mountedEl = null;
    let mountCtx = {};

    async function loadStatus() {
      const fn = mountCtx.apiFetch || fetch;
      const data = await apiJson(fn, '/api/chat?action=infinall_status', { cache: 'no-store' });
      statusData = data;
      if (data.preferredModel && !selectedModel) {
        selectedModel = data.preferredModel;
      }
      return data;
    }

    function renderWorkspaceTab() {
      const siteUrl = statusData?.siteUrl || 'https://app.infinall.ai';
      return `
        <div class="infinall-workspace-shell">
          <div class="infinall-url-bar">
            <div class="infinall-url-meta">
              <span class="infinall-status-dot ${statusData?.configured ? 'online' : ''}"></span>
              <span class="infinall-url-text">${esc(siteUrl)}</span>
            </div>
            <div class="infinall-url-actions">
              ${showEmbedFrame ? `<button class="secondary-btn btn-xs" type="button" id="infinallReloadFrameBtn" style="min-height:44px;">↻ Recarregar</button>` : ''}
              <button class="secondary-btn btn-xs" type="button" id="infinallToggleFrameBtn" style="min-height:44px;">${showEmbedFrame ? 'Ocultar Janela' : 'Tentar Incorporar'}</button>
              <a class="primary-btn btn-xs" href="${esc(siteUrl)}" target="_blank" rel="noopener noreferrer" style="min-height:44px;display:inline-flex;align-items:center;text-decoration:none;">Abrir Site Infinall ↗</a>
            </div>
          </div>

          ${showEmbedFrame ? `
            <div class="infinall-frame-wrap">
              <iframe
                id="infinallWebFrame"
                src="${esc(siteUrl)}"
                title="Infinall IA Studio"
                loading="lazy"
                referrerpolicy="no-referrer-when-downgrade"
                allow="clipboard-read; clipboard-write; microphone"
              ></iframe>
            </div>
          ` : `
            <div class="infinall-bridge-card" style="text-align:center;padding:28px 20px;">
              <strong style="font-size:17px;color:#f8fafc;display:block;margin-bottom:8px;">Workspace Web · Infinall IA Studio</strong>
              <p class="panel-note" style="max-width:560px;margin:0 auto 16px;line-height:1.55;">
                Por proteção de segurança externa, o site <code>app.infinall.ai</code> costuma bloquear incorporação direta via iframe (HTTP 403).
                Abra em nova guia para usar o site completo ou opere os agentes diretamente aqui pelo <strong>Chat IAs Infinall</strong>.
              </p>
              <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
                <a class="primary-btn" href="${esc(siteUrl)}" target="_blank" rel="noopener noreferrer" style="min-height:44px;display:inline-flex;align-items:center;text-decoration:none;">Abrir Site Infinall ↗</a>
                <button class="secondary-btn" type="button" data-infinall-goto="chat" style="min-height:44px;">Ir para Chat IAs Infinall →</button>
                <button class="secondary-btn" type="button" data-infinall-goto="bridge" style="min-height:44px;">Conectar URL &amp; API</button>
              </div>
            </div>
          `}

          <div class="infinall-frame-note">
            <span>Conecte uma URL OpenAI-compatível na aba <strong>Conectar URL &amp; API</strong> para rodar as IAs do Infinall dentro do NEXUS sem bloqueios de navegador.</span>
            <button class="secondary-btn btn-xs" type="button" data-infinall-goto="chat" style="min-height:40px;white-space:nowrap;">Ir para Chat Infinall →</button>
          </div>
        </div>
      `;
    }

    function renderChatTab() {
      const models = Array.isArray(statusData?.models) && statusData.models.length ? statusData.models : DEFAULT_MODELS;
      const isConfigured = Boolean(statusData?.configured);
      return `
        <div class="infinall-chat-shell">
          <div class="infinall-chat-toolbar">
            <label style="flex:1;min-width:220px;">
              <span style="display:block;font-size:11.5px;color:#94a3b8;margin-bottom:4px;">IA / Agente Infinall ativo</span>
              <select id="infinallModelSelect" style="width:100%;min-height:44px;">
                ${models.map((m) => `<option value="${esc(m.id)}" ${selectedModel === m.id ? 'selected' : ''}>${esc(m.name)} — ${esc(m.desc)}</option>`).join('')}
              </select>
            </label>
            <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;">
              <button class="secondary-btn btn-xs" type="button" id="infinallUseInMainChatBtn" style="min-height:44px;">Usar no Chat Principal ↗</button>
              <button class="secondary-btn btn-xs" type="button" id="infinallClearChatBtn" style="min-height:44px;">Limpar</button>
            </div>
          </div>

          ${!isConfigured ? `
            <div class="infinall-notice-banner">
              <div>
                <strong>Modo Ponte Local:</strong> A URL da API do Infinall ainda não foi conectada pelo Criador. Você ainda pode testar prompts aqui (o NEXUS roteará para outras APIs livres do Cofre ou motor neural integrado).
              </div>
              <button class="primary-btn btn-xs" type="button" data-infinall-goto="bridge" style="min-height:40px;white-space:nowrap;">Configurar Ponte</button>
            </div>
          ` : ''}

          <div class="infinall-chat-log" id="infinallChatLog">
            ${chatMessages.length ? chatMessages.map((msg) => `
              <article class="infinall-msg ${msg.role === 'user' ? 'is-user' : 'is-assistant'}">
                <div class="infinall-msg-head">
                  <strong>${msg.role === 'user' ? 'Você' : esc(msg.modelLabel || 'Infinall IA')}</strong>
                  <span class="tabular-nums">${msg.elapsedMs ? `${msg.elapsedMs}ms` : ''}</span>
                </div>
                <div class="infinall-msg-body">${esc(msg.text).replace(/\n/g, '<br>')}</div>
              </article>
            `).join('') : `
              <div class="infinall-chat-empty">
                <strong>Pronto para operar com o Infinall IA</strong>
                <p>Escolha um agente acima (Brand Brain, Campaign Generator, Image Studio, Video Studio ou MCP Router) e envie seu comando abaixo.</p>
              </div>
            `}
          </div>

          <div class="infinall-chat-composer">
            <textarea id="infinallPromptInput" rows="2" placeholder="Digite seu comando para as IAs do Infinall (roteiro, código, campanha, ideia visual)…" style="min-height:56px;"></textarea>
            <button class="primary-btn" id="infinallSendBtn" type="button" ${busy ? 'disabled' : ''} style="min-height:48px;min-width:128px;">
              ${busy ? 'Processando…' : 'Enviar'}
            </button>
          </div>
        </div>
      `;
    }

    function renderBridgeTab() {
      const isCreator = Boolean(mountCtx.user?.isCreator || statusData?.isCreator);
      const models = Array.isArray(statusData?.models) && statusData.models.length ? statusData.models : DEFAULT_MODELS;

      if (!isCreator) {
        return `
          <div class="infinall-bridge-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <strong style="font-size:15px;color:#f8fafc;">Status da Integração Infinall IA</strong>
                <p class="panel-note" style="margin:4px 0 0;">Apenas a conta do Criador configura a URL da API e tokens privados do Infinall.</p>
              </div>
              <span class="badge-chip ${statusData?.configured ? 'tone-ok' : 'tone-warn'}">${statusData?.configured ? 'Ponte Ativa' : 'Somente Site Web'}</span>
            </div>
            <div style="margin-top:12px;font-size:13px;color:#cbd5e1;line-height:1.55;">
              <div><strong>Site integrado:</strong> ${esc(statusData?.siteUrl || 'https://app.infinall.ai')}</div>
              <div><strong>Modelo padrão:</strong> ${esc(statusData?.preferredModel || 'infinall::auto')}</div>
            </div>
          </div>
        `;
      }

      return `
        <div class="infinall-bridge-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
            <div>
              <strong style="font-size:15px;color:#f8fafc;">Conectar Infinall IA via URL / API (Exclusivo Criador)</strong>
              <p class="panel-note" style="margin:4px 0 0;">Configure a URL do site Infinall e, opcionalmente, um endpoint OpenAI-compatível/Ponte + Token para chamar as IAs diretamente do NEXUS.</p>
            </div>
            <span class="badge-chip ${statusData?.configured ? 'tone-ok' : 'tone-warn'}">${statusData?.configured ? `Conectado${statusData?.maskedHint ? ` (${esc(statusData.maskedHint)})` : ' (Via URL)'}` : 'Aguardando Endpoint'}</span>
          </div>

          <div class="form-grid">
            <label>URL do Site Infinall (Web Workspace)
              <input id="infinallSiteUrlInput" type="url" value="${esc(statusData?.siteUrl || 'https://app.infinall.ai')}" placeholder="https://app.infinall.ai" style="min-height:44px;">
            </label>
            <label>Modelo Padrão no NEXUS
              <select id="infinallDefaultModelSelect" style="min-height:44px;">
                ${models.map((m) => `<option value="${esc(m.id)}" ${statusData?.preferredModel === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
              </select>
            </label>
            <label>URL da API / Ponte OpenAI-Compatível (HTTPS)
              <input id="infinallBaseUrlInput" type="url" value="${esc(statusData?.customBaseUrl || '')}" placeholder="Ex.: https://seu-bridge-infinall.com/v1" style="min-height:44px;">
            </label>
            <label>Token / API Key Infinall (Opcional se ponte por URL)
              <input id="infinallApiKeyInput" type="password" autocomplete="off" placeholder="${statusData?.maskedHint ? `Atual (${statusData.maskedHint}) — deixe vazio para manter` : 'Cole seu token ou chave se exigido'}" style="min-height:44px;">
            </label>
          </div>

          <label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px;min-height:40px;color:#cbd5e1;">
            <input id="infinallUrlOnlyCheckbox" type="checkbox" ${statusData?.urlBridgeOnly ? 'checked' : ''}>
            Conectar apenas via URL da ponte (sem exigir Bearer Token obrigatório)
          </label>

          ${bridgeFeedback ? `
            <div style="margin-top:10px;padding:10px 12px;border-radius:10px;border:1px solid ${bridgeFeedback.ok ? 'rgba(52,211,153,0.4)' : 'rgba(248,113,113,0.4)'};background:rgba(15,23,42,0.75);font-size:12.5px;color:${bridgeFeedback.ok ? '#6ee7b7' : '#fca5a5'};">
              ${esc(bridgeFeedback.text)}
            </div>
          ` : ''}

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
            <button class="primary-btn" id="infinallSaveBridgeBtn" type="button" style="min-height:44px;">Salvar Conexão Infinall</button>
            <button class="secondary-btn" id="infinallTestBridgeBtn" type="button" style="min-height:44px;">Testar Ponte / IA</button>
            <a class="secondary-btn" href="${esc(statusData?.siteUrl || 'https://app.infinall.ai')}" target="_blank" rel="noopener noreferrer" style="min-height:44px;display:inline-flex;align-items:center;text-decoration:none;">Abrir app.infinall.ai ↗</a>
          </div>
        </div>
      `;
    }

    function render() {
      if (!mountedEl) return;
      const bodyHtml = activeTab === 'chat'
        ? renderChatTab()
        : (activeTab === 'bridge' ? renderBridgeTab() : renderWorkspaceTab());

      mountedEl.innerHTML = `
        <div class="infinall-studio-container">
          <div class="infinall-header">
            <div>
              <h2 class="infinall-title">Infinall IA Studio</h2>
              <p class="infinall-subtitle">Acesse o site completo do Infinall no NEXUS ou opere seus agentes (Brand Brain, Campanhas, Imagem, Vídeo e MCP) via ponte URL/API sem depender de conta Google.</p>
            </div>
            <div class="infinall-tabs" role="tablist">
              <button class="infinall-tab-btn ${activeTab === 'workspace' ? 'active' : ''}" data-infinall-tab="workspace" type="button">Site Web (app.infinall.ai)</button>
              <button class="infinall-tab-btn ${activeTab === 'chat' ? 'active' : ''}" data-infinall-tab="chat" type="button">Chat IAs Infinall</button>
              <button class="infinall-tab-btn ${activeTab === 'bridge' ? 'active' : ''}" data-infinall-tab="bridge" type="button">Conectar URL &amp; API</button>
            </div>
          </div>
          ${bodyHtml}
        </div>
      `;

      bindEvents();
    }

    function bindEvents() {
      if (!mountedEl) return;

      mountedEl.querySelectorAll('[data-infinall-tab]').forEach((btn) => {
        btn.onclick = () => {
          activeTab = btn.dataset.infinallTab;
          render();
        };
      });

      mountedEl.querySelectorAll('[data-infinall-goto]').forEach((btn) => {
        btn.onclick = () => {
          activeTab = btn.dataset.infinallGoto;
          render();
        };
      });

      mountedEl.querySelector('#infinallToggleFrameBtn')?.addEventListener('click', () => {
        showEmbedFrame = !showEmbedFrame;
        render();
      });

      mountedEl.querySelector('#infinallReloadFrameBtn')?.addEventListener('click', () => {
        const frame = mountedEl.querySelector('#infinallWebFrame');
        if (frame) {
          const src = frame.getAttribute('src');
          frame.setAttribute('src', src);
        }
      });

      mountedEl.querySelector('#infinallModelSelect')?.addEventListener('change', (e) => {
        selectedModel = e.target.value;
      });

      mountedEl.querySelector('#infinallUseInMainChatBtn')?.addEventListener('click', () => {
        if (typeof mountCtx.onUseModelInChat === 'function') {
          mountCtx.onUseModelInChat(selectedModel);
        }
      });

      mountedEl.querySelector('#infinallClearChatBtn')?.addEventListener('click', () => {
        chatMessages = [];
        render();
      });

      const sendPrompt = async () => {
        if (busy) return;
        const inp = mountedEl.querySelector('#infinallPromptInput');
        const text = String(inp?.value || '').trim();
        if (!text) return;
        chatMessages.push({ role: 'user', text });
        busy = true;
        render();
        try {
          const fn = mountCtx.apiFetch || fetch;
          const res = await apiJson(fn, '/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: selectedModel,
              input: chatMessages.slice(-8).map((m) => ({
                role: m.role === 'user' ? 'user' : 'assistant',
                content: [{ type: 'input_text', text: m.text }],
              })),
            }),
          });
          chatMessages.push({
            role: 'assistant',
            text: res.reply || 'Sem resposta.',
            modelLabel: res.model || selectedModel,
            elapsedMs: res.elapsedMs || 0,
          });
        } catch (err) {
          chatMessages.push({
            role: 'assistant',
            text: `⚠ ${err.message || 'Erro ao chamar Infinall IA.'}`,
            modelLabel: 'Aviso Infinall',
          });
        } finally {
          busy = false;
          render();
          const log = mountedEl.querySelector('#infinallChatLog');
          if (log) log.scrollTop = log.scrollHeight;
        }
      };

      mountedEl.querySelector('#infinallSendBtn')?.addEventListener('click', sendPrompt);
      mountedEl.querySelector('#infinallPromptInput')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendPrompt();
        }
      });

      mountedEl.querySelector('#infinallSaveBridgeBtn')?.addEventListener('click', async () => {
        const siteUrl = mountedEl.querySelector('#infinallSiteUrlInput')?.value?.trim() || 'https://app.infinall.ai';
        const customBaseUrl = mountedEl.querySelector('#infinallBaseUrlInput')?.value?.trim() || '';
        const preferredModel = mountedEl.querySelector('#infinallDefaultModelSelect')?.value || 'infinall::auto';
        const apiKeyRaw = mountedEl.querySelector('#infinallApiKeyInput')?.value?.trim();
        const urlBridgeOnly = Boolean(mountedEl.querySelector('#infinallUrlOnlyCheckbox')?.checked);

        const payload = {
          action: 'infinall_connect',
          siteUrl,
          customBaseUrl,
          preferredModel,
          urlBridgeOnly,
        };
        if (apiKeyRaw) payload.apiKey = apiKeyRaw;

        try {
          const fn = mountCtx.apiFetch || fetch;
          const res = await apiJson(fn, '/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          bridgeFeedback = {
            ok: true,
            text: res.configured
              ? 'Conexão Infinall salva com sucesso! Os modelos Infinall já aparecem no seletor de IAs do NEXUS.'
              : 'URL do site atualizada! Informe um Endpoint OpenAI-compatível + Token (ou URL Bridge) para chamadas de chat diretas.',
          };
          await loadStatus();
          render();
          if (typeof mountCtx.onBridgeUpdated === 'function') mountCtx.onBridgeUpdated();
        } catch (err) {
          bridgeFeedback = { ok: false, text: err.message };
          render();
        }
      });

      mountedEl.querySelector('#infinallTestBridgeBtn')?.addEventListener('click', async () => {
        const btn = mountedEl.querySelector('#infinallTestBridgeBtn');
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Testando…';
        }
        try {
          const fn = mountCtx.apiFetch || fetch;
          const res = await apiJson(fn, '/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'infinall_test', model: selectedModel }),
          });
          bridgeFeedback = {
            ok: true,
            text: `Ponte Infinall respondeu em ${res.latencyMs}ms (${res.model}): ${res.preview}`,
          };
        } catch (err) {
          bridgeFeedback = { ok: false, text: err.message };
        } finally {
          render();
        }
      });
    }

    return {
      mount(el, ctx = {}) {
        mountedEl = el;
        mountCtx = ctx;
        render();
        loadStatus().then(render).catch(() => {});
      },
      refresh() {
        return loadStatus().then(render).catch(() => {});
      },
      openTab(tabName) {
        activeTab = tabName || 'workspace';
        render();
      },
    };
  }

  root.NexusInfinallStudio = createInfinallController();
}(typeof globalThis !== 'undefined' ? globalThis : window));
