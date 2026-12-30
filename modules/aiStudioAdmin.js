(function initAiStudioAdmin(root) {
  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toDatetimeLocalValue(ts) {
    if (!ts || !Number(ts)) return '';
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatDatePt(ts) {
    if (!ts || !Number(ts)) return 'Sem expiração';
    try {
      return new Date(Number(ts)).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'Data definida';
    }
  }

  async function apiJson(apiFetchFn, url, opts = {}) {
    const fn = apiFetchFn || fetch;
    const res = await fn(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    return data;
  }

  function mountCreatorVault(containerEl, ctx = {}) {
    if (!containerEl) return;
    const isCreator = Boolean(ctx.user?.isCreator);
    if (!isCreator) {
      containerEl.hidden = true;
      containerEl.innerHTML = '';
      return;
    }
    containerEl.hidden = false;

    const apiFetchFn = ctx.apiFetch || fetch;
    const showToast = ctx.showToast || (() => {});
    const onVaultChanged = ctx.onVaultChanged || (() => {});
    const navigateToChat = ctx.navigateToChat || (() => {});

    let vaultData = null;
    let activeTab = 'providers';
    let filterMode = 'all';
    let testStatusByProvider = {};

    const loadVault = async () => {
      const data = await apiJson(apiFetchFn, '/api/chat?action=vault_status', { cache: 'no-store' });
      vaultData = data;
      return data;
    };

    const renderProvidersList = () => {
      const providers = Array.isArray(vaultData?.providers) ? vaultData.providers : [];
      const filtered = providers.filter((p) => {
        if (filterMode === 'configured') return p.configured;
        if (filterMode === 'optional') return !p.configured;
        if (filterMode === 'renewing') return p.renewsMonthly;
        return true;
      });

      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="chip-btn ${filterMode === 'all' ? 'active' : ''}" data-vault-filter="all" type="button" style="min-height:38px;">Todas (${providers.length})</button>
            <button class="chip-btn ${filterMode === 'configured' ? 'active' : ''}" data-vault-filter="configured" type="button" style="min-height:38px;">Conectadas (${providers.filter((p) => p.configured).length})</button>
            <button class="chip-btn ${filterMode === 'optional' ? 'active' : ''}" data-vault-filter="optional" type="button" style="min-height:38px;">Opcionais (${providers.filter((p) => !p.configured).length})</button>
            <button class="chip-btn ${filterMode === 'renewing' ? 'active' : ''}" data-vault-filter="renewing" type="button" style="min-height:38px;">Renovam Todo Mês (${providers.filter((p) => p.renewsMonthly).length})</button>
          </div>
          <span class="panel-note">Chaves cifradas em AES-256-GCM no servidor · Opcionais só são usados se você colar a chave.</span>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px;">
          ${filtered.map((p) => {
            const pol = p.policy || {};
            const inf = pol.userTokenInfinite !== false;
            const testMsg = testStatusByProvider[p.id];
            const modelOpts = Array.isArray(p.models) ? p.models : [];
            return `
              <article style="padding:12px;border-radius:12px;border:1px solid ${p.configured ? 'rgba(52,211,153,0.4)' : 'rgba(148,163,184,0.2)'};background:rgba(4,12,26,0.84);display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <strong style="font-size:13.5px;color:#f8fafc;">${esc(p.name)}</strong>
                    <div style="font-size:11px;color:#7dd3fc;margin-top:2px;">${esc(p.badge)} · ${esc(p.renovationType)}</div>
                  </div>
                  <span class="badge-chip ${p.configured ? 'tone-ok' : ''}">${p.configured ? `Ativa (${esc(p.maskedHint || 'Pronta')})` : 'Opcional'}</span>
                </div>

                <div style="padding:8px 10px;border-radius:8px;background:rgba(15,23,42,0.72);border:1px solid rgba(148,163,184,0.16);font-size:11.5px;line-height:1.4;color:#cbd5e1;">
                  <div><strong>Renova todo mês:</strong> ${p.renewsMonthly ? '<span style="color:#6ee7b7">Sim</span>' : '<span style="color:#fcd34d">Não (crédito único/pago)</span>'} · <strong>Acumula não usados:</strong> ${p.accumulatesUnused ? '<span style="color:#6ee7b7">Sim (mantém saldo)</span>' : '<span style="color:#fda4af">Não (reseta no ciclo)</span>'}</div>
                  <div style="margin-top:4px;color:#94a3b8;">${esc(p.renewalSummary)}</div>
                  <div style="margin-top:2px;color:#94a3b8;"><em>Acúmulo:</em> ${esc(p.rolloverPolicy)}</div>
                  ${p.signupUrl ? `<div style="margin-top:4px;"><a href="${esc(p.signupUrl)}" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;">Obter API Gratuita ↗</a></div>` : ''}
                </div>

                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <input type="password" autocomplete="off" data-vault-key-input="${esc(p.id)}" placeholder="${p.configured ? `Atualizar chave (${p.maskedHint})…` : 'Cole a chave API secreta…'}" style="flex:1;min-width:160px;min-height:42px;font-size:12px;">
                  <button class="primary-btn btn-xs" data-vault-save-key="${esc(p.id)}" type="button" style="min-height:42px;">Salvar Chave</button>
                  <button class="secondary-btn btn-xs" data-vault-test="${esc(p.id)}" type="button" style="min-height:42px;" ${p.configured ? '' : 'disabled'}>Testar</button>
                  ${p.source === 'vault' ? `<button class="danger-btn btn-xs" data-vault-clear-key="${esc(p.id)}" type="button" style="min-height:42px;">Remover</button>` : ''}
                </div>

                ${testMsg ? `<div style="font-size:11.5px;color:${testMsg.ok ? '#6ee7b7' : '#fda4af'};">${esc(testMsg.text)}</div>` : ''}

                <div style="border-top:1px solid rgba(148,163,184,0.16);padding-top:8px;display:flex;flex-direction:column;gap:6px;">
                  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
                    <label style="font-size:12px;display:flex;align-items:center;gap:6px;min-height:36px;">
                      <input type="checkbox" data-pol-enabled="${esc(p.id)}" ${pol.enabled !== false ? 'checked' : ''}> Liberar p/ Usuários
                    </label>
                    <label style="font-size:12px;display:flex;align-items:center;gap:6px;min-height:36px;">
                      <input type="checkbox" data-pol-inf="${esc(p.id)}" ${inf ? 'checked' : ''}> Tokens/Usuário ∞
                    </label>
                    <label style="font-size:12px;display:flex;align-items:center;gap:6px;min-height:36px;">
                      <input type="checkbox" data-pol-global-inf="${esc(p.id)}" ${pol.globalMonthlyInfinite !== false ? 'checked' : ''}> Teto Mensal Global ∞
                    </label>
                  </div>

                  <div class="form-grid">
                    <label style="font-size:11.5px;">Cota por Usuário (tokens/mês)
                      <input type="number" min="0" step="500" data-pol-limit="${esc(p.id)}" value="${esc(pol.userTokenLimit ?? 100000)}" ${inf ? 'disabled' : ''} style="min-height:40px;">
                    </label>
                    <label style="font-size:11.5px;">Teto Mensal Global (todos usuários)
                      <input type="number" min="0" step="10000" data-pol-global-limit="${esc(p.id)}" value="${esc(pol.globalMonthlyLimit ?? 2500000)}" ${pol.globalMonthlyInfinite !== false ? 'disabled' : ''} style="min-height:40px;">
                    </label>
                  </div>
                  <div class="form-grid">
                    <label style="font-size:11.5px;">Expiração desta IA
                      <input type="datetime-local" data-pol-exp="${esc(p.id)}" value="${esc(toDatetimeLocalValue(pol.expiresAt))}" style="min-height:40px;">
                    </label>
                    ${modelOpts.length ? `
                      <label style="font-size:11.5px;">Modelo Padrão no Chat &amp; Auto-Construtor
                        <select data-pol-model="${esc(p.id)}" style="min-height:40px;">
                          ${modelOpts.map((m) => `<option value="${esc(m.upstreamModel || m.id)}" ${(pol.preferredModel === m.id || pol.preferredModel === m.upstreamModel) ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
                        </select>
                      </label>
                    ` : '<div></div>'}
                  </div>

                  ${p.id === 'infinall' ? `
                    <div class="form-grid" style="margin-top:4px;">
                      <label style="font-size:11.5px;">URL Endpoint API / Ponte (HTTPS)
                        <input type="url" data-pol-baseurl="${esc(p.id)}" value="${esc(p.customBaseUrl || '')}" placeholder="https://seu-endpoint-infinall/v1" style="min-height:40px;">
                      </label>
                      <label style="font-size:11.5px;">URL do Site Infinall
                        <input type="url" data-pol-siteurl="${esc(p.id)}" value="${esc(p.siteUrl || 'https://app.infinall.ai')}" placeholder="https://app.infinall.ai" style="min-height:40px;">
                      </label>
                    </div>
                    <label style="font-size:11.5px;display:flex;align-items:center;gap:6px;min-height:34px;">
                      <input type="checkbox" data-pol-urlbridge="${esc(p.id)}" ${pol.urlBridgeOnly ? 'checked' : ''}> Conectar via URL/Ponte OpenRouter sem Token obrigatório
                    </label>
                  ` : ''}

                  ${p.kind !== 'voice' ? `
                    <label style="font-size:11.5px;display:flex;align-items:center;gap:6px;min-height:32px;color:#f5d0fe;">
                      <input type="checkbox" data-pol-adult18="${esc(p.id)}" ${pol.adultRoleplayEnabled ? 'checked' : ''}> Usar como rota prioritária 18+ explícito no KlyraTalk
                    </label>
                  ` : ''}

                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px;">
                    <span class="tabular-nums" style="font-size:11px;color:#94a3b8;">Uso mês: ${Number(p.totals?.tokensUsed || 0).toLocaleString('pt-BR')} tks · ${Number(p.totals?.requestsCount || 0)} req · ${Number(p.totals?.activeUsers || 0)} usuário(s)</span>
                    <div style="display:flex;gap:6px;">
                      ${pol.expiresAt ? `<button class="secondary-btn btn-xs" data-pol-clearexp="${esc(p.id)}" type="button" style="min-height:40px;">Sem Expiração</button>` : ''}
                      <button class="secondary-btn btn-xs" data-pol-save="${esc(p.id)}" type="button" style="min-height:40px;">Salvar Cota &amp; Validade</button>
                    </div>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    };

    const renderCustomBuilder = () => {
      const providers = Array.isArray(vaultData?.providers) ? vaultData.providers : [];
      const customAis = Array.isArray(vaultData?.customAis) ? vaultData.customAis : [];

      return `
        <div class="split-2" style="margin-top:12px;gap:14px;">
          <div style="padding:12px;border-radius:12px;border:1px solid rgba(42,200,255,0.3);background:rgba(4,16,32,0.78);display:flex;flex-direction:column;gap:8px;">
            <strong style="font-size:13px;color:#82e4ff;">⚡ Construir Nova IA Própria com as IAs Conectadas</strong>
            <p class="panel-note" style="margin:0;">Combine múltiplas APIs gratuitas em cascata resiliente (Fallback), Conselho Multi-IA (Consenso) ou Roteador Automático (Código vs Chat). Ela aparece automaticamente no Chat e no Auto-Construtor.</p>
            <div class="form-grid">
              <label>Nome da Sua IA
                <input id="customAiNameInput" type="text" maxlength="50" placeholder="Ex.: NEXUS Omni Grátis">
              </label>
              <label>Arquitetura / Modo
                <select id="customAiModeSelect">
                  <option value="fallback">Cascata / Fallback Automático</option>
                  <option value="council">Conselho Multi-IA (Consenso 2-3x)</option>
                  <option value="router">Roteador Inteligente (Código vs Chat)</option>
                </select>
              </label>
            </div>
            <label>Descrição Curta
              <input id="customAiDescInput" type="text" maxlength="140" placeholder="Ex.: Usa OpenRouter, Infinall (ChatGPT/Fable) e Groq em conjunto">
            </label>
            <div>
              <span style="display:block;font-size:11.5px;color:#cbd5e1;margin-bottom:6px;font-weight:600;">Selecione as APIs que compõem esta IA:</span>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:6px;">
                ${providers.map((p) => `
                  <label style="display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;border:1px solid ${p.configured ? 'rgba(52,211,153,0.35)' : 'rgba(148,163,184,0.18)'};background:rgba(15,23,42,0.7);font-size:11.5px;min-height:40px;">
                    <input type="checkbox" data-custom-chain="${esc(p.id)}" ${p.configured ? 'checked' : ''}>
                    <span>${esc(p.name.split(' (')[0])} ${p.configured ? '●' : '○'}</span>
                  </label>
                `).join('')}
              </div>
            </div>
            <label>Personalidade / Diretriz Própria (System Prompt)
              <textarea id="customAiSystemInput" rows="3" maxlength="2000" placeholder="Ex.: Você é a IA suprema do Criador, especialista em engenharia full-stack, Luau e arquitetura Android."></textarea>
            </label>
            <div class="form-grid">
              <label style="display:flex;align-items:center;gap:6px;min-height:42px;">
                <input id="customAiInfInput" type="checkbox" checked> Limite Infinito de Tokens (∞)
              </label>
              <label>Limite de Tokens (se não infinito)
                <input id="customAiLimitInput" type="number" min="0" step="1000" value="50000" disabled>
              </label>
            </div>
            <label>Expiração desta IA Própria (opcional)
              <input id="customAiExpInput" type="datetime-local">
            </label>
            <button class="primary-btn" id="customAiCreateBtn" type="button" style="min-height:44px;">⚡ Criar e Publicar IA Própria no Chat</button>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;">
            <strong style="font-size:13px;color:#e2e8f0;">IAs Próprias Criadas (${customAis.length})</strong>
            ${customAis.map((c) => `
              <article style="padding:12px;border-radius:10px;border:1px solid rgba(99,102,241,0.38);background:rgba(10,16,34,0.85);">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <strong style="font-size:13px;color:#f8fafc;">⚡ ${esc(c.name)}</strong>
                    <div style="font-size:11px;color:#a5b4fc;margin-top:2px;">Modo: ${esc(String(c.mode || 'fallback').toUpperCase())} · Cadeia: ${esc((c.providerChain || []).join(' → '))}</div>
                  </div>
                  <span class="badge-chip tone-cyan">${c.tokenInfinite !== false ? '∞ Infinito' : `${Number(c.tokenLimit || 0).toLocaleString('pt-BR')} tks`}</span>
                </div>
                <p class="panel-note" style="margin:6px 0;">${esc(c.description || '')}</p>
                <div style="font-size:11px;color:#94a3b8;margin-bottom:8px;">Validade: ${esc(formatDatePt(c.expiresAt))}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="primary-btn btn-xs" data-custom-use="${esc(c.id)}" type="button" style="min-height:40px;">💬 Usar no Chat</button>
                  <button class="danger-btn btn-xs" data-custom-del="${esc(c.id)}" type="button" style="min-height:40px;">Excluir</button>
                </div>
              </article>
            `).join('') || '<p class="panel-note">Nenhuma IA própria criada ainda. Monte uma ao lado usando suas chaves ativas!</p>'}
          </div>
        </div>
      `;
    };

    const render = () => {
      const providers = Array.isArray(vaultData?.providers) ? vaultData.providers : [];
      const configuredCount = providers.filter((p) => p.configured).length;
      const customCount = (vaultData?.customAis || []).length;

      const liveAlert = vaultData?.liveAlert || null;
      containerEl.innerHTML = `
        <div class="panel-head-row">
          <div>
            <h3>🔐 Cofre Secreto de IAs Mundiais, Cotas &amp; Voz Clonada (Exclusivo Criador)</h3>
            <p class="panel-note">Gerencie OpenRouter, Infinall IA (ChatGPT + Fable), Groq, Cerebras, Mistral, Hugging Face XTTS-v2, ElevenLabs e Fish Audio. Controle quanto cada usuário pode usar por mês para equilibrar as cotas até a virada do mês.</p>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <span class="badge-chip tone-ok">${configuredCount} API(s) Ativa(s) · ${customCount} IA(s) Própria(s)</span>
            <button class="secondary-btn btn-xs" id="vaultRebalanceAllBtn" type="button" style="min-height:42px;">⚖ Equilibrar Cotas</button>
            <button class="secondary-btn btn-xs" id="vaultRefreshBtn" type="button" style="min-height:42px;">↻ Atualizar</button>
          </div>
        </div>
        ${liveAlert ? `
          <div style="margin-top:10px;padding:10px 12px;border-radius:10px;border:1px solid ${liveAlert.severity === 'critical' ? 'rgba(248,113,113,0.45)' : (liveAlert.severity === 'warning' ? 'rgba(251,191,36,0.45)' : 'rgba(56,189,248,0.3)')};background:rgba(6,16,32,0.82);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="tabular-nums" style="font-size:12px;color:#e2e8f0;">
              <strong>Consumo ao Vivo (${esc(liveAlert.monthKey)}):</strong> ${Number(liveAlert.totalTokensMonth || 0).toLocaleString('pt-BR')} tokens · ${Number(liveAlert.totalRequestsMonth || 0)} req · ${Number(liveAlert.activeUsersCount || 0)} usuário(s) ativos · Faltam <strong>${liveAlert.daysLeft}d</strong> para virar o mês.
            </div>
            <span class="badge-chip ${liveAlert.severity === 'critical' ? 'tone-warn' : 'tone-cyan'}">${liveAlert.severity === 'critical' ? '⚠ Risco de Esgotar' : (liveAlert.severity === 'warning' ? 'Monitorar Uso' : 'Equilibrado')}</span>
          </div>
        ` : ''}

        <div class="seg-tabs" role="tablist" style="margin-top:10px;">
          <button class="seg-tab ${activeTab === 'providers' ? 'active' : ''}" data-vault-tab="providers" type="button">🌐 APIs Mundiais &amp; Cotas</button>
          <button class="seg-tab ${activeTab === 'custom' ? 'active' : ''}" data-vault-tab="custom" type="button">⚡ Criar Própria IA (${customCount})</button>
        </div>

        <div id="vaultTabContent">
          ${!vaultData ? '<p class="panel-note" style="margin-top:10px;">Carregando cofre secreto de IAs…</p>' : (activeTab === 'custom' ? renderCustomBuilder() : renderProvidersList())}
        </div>
      `;

      containerEl.querySelector('#vaultRefreshBtn')?.addEventListener('click', async () => {
        try {
          await loadVault();
          render();
          showToast('Cofre de IAs atualizado.');
        } catch (err) {
          showToast(err.message);
        }
      });

      containerEl.querySelectorAll('[data-vault-tab]').forEach((btn) => {
        btn.onclick = () => {
          activeTab = btn.dataset.vaultTab;
          render();
        };
      });

      containerEl.querySelectorAll('[data-vault-filter]').forEach((btn) => {
        btn.onclick = () => {
          filterMode = btn.dataset.vaultFilter;
          render();
        };
      });

      containerEl.querySelector('#vaultRebalanceAllBtn')?.addEventListener('click', async () => {
        try {
          const res = await apiJson(apiFetchFn, '/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'vault_rebalance_quotas' }),
          });
          vaultData = res.vault;
          render();
          onVaultChanged();
          showToast('Cotas por usuário equilibradas automaticamente até a virada do mês!');
        } catch (err) {
          showToast(err.message);
        }
      });

      containerEl.querySelectorAll('[data-pol-inf]').forEach((cb) => {
        cb.onchange = () => {
          const pid = cb.dataset.polInf;
          const limInput = containerEl.querySelector(`[data-pol-limit="${pid}"]`);
          if (limInput) limInput.disabled = cb.checked;
        };
      });

      containerEl.querySelectorAll('[data-pol-global-inf]').forEach((cb) => {
        cb.onchange = () => {
          const pid = cb.dataset.polGlobalInf;
          const gInput = containerEl.querySelector(`[data-pol-global-limit="${pid}"]`);
          if (gInput) gInput.disabled = cb.checked;
        };
      });

      containerEl.querySelectorAll('[data-vault-save-key]').forEach((btn) => {
        btn.onclick = async () => {
          const pid = btn.dataset.vaultSaveKey;
          const inp = containerEl.querySelector(`[data-vault-key-input="${pid}"]`);
          const apiKey = inp?.value?.trim() || '';
          if (!apiKey) return showToast('Cole a chave da API antes de salvar.');
          btn.disabled = true;
          try {
            const res = await apiJson(apiFetchFn, '/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'vault_save_key', providerId: pid, apiKey }),
            });
            vaultData = res.vault;
            testStatusByProvider[pid] = { ok: true, text: 'Chave salva e cifrada com AES-256-GCM!' };
            render();
            onVaultChanged();
            showToast('Chave da IA salva com segurança no servidor!');
          } catch (err) {
            btn.disabled = false;
            showToast(err.message);
          }
        };
      });

      containerEl.querySelectorAll('[data-vault-clear-key]').forEach((btn) => {
        btn.onclick = async () => {
          const pid = btn.dataset.vaultClearKey;
          btn.disabled = true;
          try {
            const res = await apiJson(apiFetchFn, '/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'vault_save_key', providerId: pid, apiKey: '' }),
            });
            vaultData = res.vault;
            delete testStatusByProvider[pid];
            render();
            onVaultChanged();
            showToast('Chave removida do cofre.');
          } catch (err) {
            btn.disabled = false;
            showToast(err.message);
          }
        };
      });

      containerEl.querySelectorAll('[data-vault-test]').forEach((btn) => {
        btn.onclick = async () => {
          const pid = btn.dataset.vaultTest;
          btn.disabled = true;
          btn.textContent = 'Testando…';
          try {
            const res = await apiJson(apiFetchFn, '/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'vault_test_provider', providerId: pid }),
            });
            testStatusByProvider[pid] = { ok: true, text: `OK (${res.latencyMs}ms · ${res.model}): ${res.preview}` };
            render();
          } catch (err) {
            testStatusByProvider[pid] = { ok: false, text: err.message };
            render();
          }
        };
      });

      containerEl.querySelectorAll('[data-pol-clearexp]').forEach((btn) => {
        btn.onclick = () => {
          const pid = btn.dataset.polClearexp;
          const expInput = containerEl.querySelector(`[data-pol-exp="${pid}"]`);
          if (expInput) expInput.value = '';
        };
      });

      containerEl.querySelectorAll('[data-pol-save]').forEach((btn) => {
        btn.onclick = async () => {
          const pid = btn.dataset.polSave;
          const enabled = Boolean(containerEl.querySelector(`[data-pol-enabled="${pid}"]`)?.checked);
          const userTokenInfinite = Boolean(containerEl.querySelector(`[data-pol-inf="${pid}"]`)?.checked);
          const userTokenLimit = Number(containerEl.querySelector(`[data-pol-limit="${pid}"]`)?.value || 0);
          const globalMonthlyInfinite = Boolean(containerEl.querySelector(`[data-pol-global-inf="${pid}"]`)?.checked);
          const globalMonthlyLimit = Number(containerEl.querySelector(`[data-pol-global-limit="${pid}"]`)?.value || 0);
          const expRaw = containerEl.querySelector(`[data-pol-exp="${pid}"]`)?.value || '';
          const preferredModel = containerEl.querySelector(`[data-pol-model="${pid}"]`)?.value;
          const customBaseUrlEl = containerEl.querySelector(`[data-pol-baseurl="${pid}"]`);
          const siteUrlEl = containerEl.querySelector(`[data-pol-siteurl="${pid}"]`);
          const urlBridgeEl = containerEl.querySelector(`[data-pol-urlbridge="${pid}"]`);
          const adult18El = containerEl.querySelector(`[data-pol-adult18="${pid}"]`);
          btn.disabled = true;
          try {
            const res = await apiJson(apiFetchFn, '/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'vault_save_policy',
                providerId: pid,
                policy: {
                  enabled,
                  userTokenInfinite,
                  userTokenLimit,
                  globalMonthlyInfinite,
                  globalMonthlyLimit,
                  expiresAt: expRaw ? new Date(expRaw).getTime() : null,
                  ...(preferredModel ? { preferredModel } : {}),
                  ...(customBaseUrlEl ? { customBaseUrl: customBaseUrlEl.value.trim() } : {}),
                  ...(siteUrlEl ? { siteUrl: siteUrlEl.value.trim() } : {}),
                  ...(urlBridgeEl ? { urlBridgeOnly: Boolean(urlBridgeEl.checked) } : {}),
                  ...(adult18El ? { adultRoleplayEnabled: Boolean(adult18El.checked) } : {}),
                },
              }),
            });
            vaultData = res.vault;
            render();
            onVaultChanged();
            showToast('Cotas e expiração da IA atualizadas!');
          } catch (err) {
            btn.disabled = false;
            showToast(err.message);
          }
        };
      });

      const customInf = containerEl.querySelector('#customAiInfInput');
      if (customInf) {
        customInf.onchange = () => {
          const lim = containerEl.querySelector('#customAiLimitInput');
          if (lim) lim.disabled = customInf.checked;
        };
      }

      containerEl.querySelector('#customAiCreateBtn')?.addEventListener('click', async () => {
        const name = containerEl.querySelector('#customAiNameInput')?.value?.trim() || '';
        const mode = containerEl.querySelector('#customAiModeSelect')?.value || 'fallback';
        const description = containerEl.querySelector('#customAiDescInput')?.value?.trim() || '';
        const systemPrompt = containerEl.querySelector('#customAiSystemInput')?.value || '';
        const tokenInfinite = Boolean(containerEl.querySelector('#customAiInfInput')?.checked);
        const tokenLimit = Number(containerEl.querySelector('#customAiLimitInput')?.value || 50000);
        const expVal = containerEl.querySelector('#customAiExpInput')?.value || '';
        const providerChain = [...containerEl.querySelectorAll('[data-custom-chain]:checked')].map((cb) => cb.dataset.customChain);
        if (!name || name.length < 2) return showToast('Dê um nome para sua IA própria.');
        if (!providerChain.length) return showToast('Marque pelo menos 1 provedor de IA na cadeia.');
        try {
          const res = await apiJson(apiFetchFn, '/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'custom_ai_save',
              customAi: {
                name,
                mode,
                description,
                systemPrompt,
                providerChain,
                tokenInfinite,
                tokenLimit,
                expiresAt: expVal ? new Date(expVal).getTime() : null,
              },
            }),
          });
          vaultData = res.vault;
          render();
          onVaultChanged();
          showToast(`IA Própria "${res.customAi?.name || name}" criada e disponível no Chat!`);
        } catch (err) {
          showToast(err.message);
        }
      });

      containerEl.querySelectorAll('[data-custom-use]').forEach((btn) => {
        btn.onclick = () => {
          const cid = btn.dataset.customUse;
          navigateToChat(cid);
        };
      });

      containerEl.querySelectorAll('[data-custom-del]').forEach((btn) => {
        btn.onclick = async () => {
          const cid = btn.dataset.customDel;
          try {
            const res = await apiJson(apiFetchFn, '/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'custom_ai_delete', id: cid }),
            });
            vaultData = res.vault;
            render();
            onVaultChanged();
            showToast('IA própria removida.');
          } catch (err) {
            showToast(err.message);
          }
        };
      });
    };

    render();
    loadVault().then(render).catch(() => {});
  }

  function mountMemberQuotas(containerEl, ctx = {}) {
    if (!containerEl) return;
    const apiFetchFn = ctx.apiFetch || fetch;

    const render = (data) => {
      const quotas = Array.isArray(data?.quotas) ? data.quotas.filter((q) => q.configured) : [];
      const customAis = Array.isArray(data?.customAis) ? data.customAis : [];

      containerEl.innerHTML = `
        <div class="panel-head-row">
          <div>
            <h3>📊 Cotas, Renovação &amp; Validade das IAs Ativas</h3>
            <p class="panel-note">Veja quantos tokens você tem disponíveis em cada modelo, se a cota renova mensalmente ou reseta e quando expira.</p>
          </div>
          <button class="secondary-btn btn-xs" id="memberQuotaRefreshBtn" type="button" style="min-height:40px;">↻ Atualizar</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;margin-top:10px;">
          ${quotas.map((q) => {
            const inf = q.tokenInfinite === true;
            const remaining = inf ? null : Math.max(0, Number(q.tokenLimit || 0) - Number(q.tokensUsed || 0));
            const statusTone = q.expired || !q.enabled ? 'tone-warn' : 'tone-ok';
            const statusText = !q.enabled ? 'Pausada pelo Criador' : (q.expired ? 'Expirada' : (inf ? '∞ Infinito' : `${remaining.toLocaleString('pt-BR')} restantes`));
            return `
              <article style="padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.22);background:rgba(5,12,26,0.78);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong style="font-size:12.5px;color:#f8fafc;">${esc(q.name)}</strong>
                  <span class="badge-chip ${statusTone} tabular-nums">${esc(statusText)}</span>
                </div>
                <div style="font-size:11px;color:#94a3b8;margin-top:6px;line-height:1.4;">
                  <div><strong>Ciclo:</strong> ${esc(q.renovationType)} · ${q.renewsMonthly ? 'Renova todo mês' : 'Sem renovação mensal'}</div>
                  <div><strong>Acúmulo:</strong> ${esc(q.rolloverPolicy)}</div>
                  <div><strong>Validade:</strong> ${esc(formatDatePt(q.expiresAt))}</div>
                  ${!inf ? `<div class="tabular-nums"><strong>Consumido:</strong> ${Number(q.tokensUsed || 0).toLocaleString('pt-BR')} / ${Number(q.tokenLimit || 0).toLocaleString('pt-BR')} tokens</div>` : ''}
                </div>
              </article>
            `;
          }).join('') || '<p class="panel-note">Nenhuma API externa ativa configurada no servidor neste momento (modo local/offline).</p>'}
        </div>

        ${customAis.length ? `
          <div style="margin-top:12px;">
            <strong style="font-size:12px;color:#7dd3fc;">IAs Próprias Disponibilizadas pelo Criador</strong>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              ${customAis.map((c) => `<span class="badge-chip tone-cyan">⚡ ${esc(c.name)} (${esc(String(c.mode || 'fallback').toUpperCase())})</span>`).join('')}
            </div>
          </div>
        ` : ''}
      `;

      containerEl.querySelector('#memberQuotaRefreshBtn')?.addEventListener('click', () => {
        apiJson(apiFetchFn, '/api/chat?action=ai_quotas', { cache: 'no-store' }).then(render).catch(() => {});
      });
    };

    render({ quotas: [], customAis: [] });
    apiJson(apiFetchFn, '/api/chat?action=ai_quotas', { cache: 'no-store' }).then(render).catch(() => {});
  }

  root.NexusAiStudioAdmin = {
    mountCreatorVault,
    mountMemberQuotas,
  };
}(typeof globalThis !== 'undefined' ? globalThis : window));
