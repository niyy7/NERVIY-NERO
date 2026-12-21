(function initAppRulesEditorUi(root) {
  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripAsterisks(text) {
    if (root.NexusAppRulesCore?.stripRuleAsterisks) {
      return root.NexusAppRulesCore.stripRuleAsterisks(text);
    }
    return String(text ?? '').replace(/\*([^*\n]*)\*/g, '$1');
  }

  function parseDirectives(docText) {
    if (root.NexusAppRulesCore?.parseDocumentDirectives) {
      return root.NexusAppRulesCore.parseDocumentDirectives(docText);
    }
    return { activeDirectives: [], blockedTerms: [], forbidNsfw: false, strippedText: stripAsterisks(docText) };
  }

  let cachedRulesState = null;

  async function fetchAppRules(apiFetchFn) {
    const fn = apiFetchFn || fetch;
    const res = await fn('/api/system?action=app_rules', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Falha ao carregar regras do app.');
    cachedRulesState = data;
    return data;
  }

  async function postAppRules(apiFetchFn, payload) {
    const fn = apiFetchFn || fetch;
    const res = await fn('/api/system?action=app_rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Falha ao salvar regras do app.');
    cachedRulesState = data;
    if (root.NexusCloudSync?.saveRules) {
      root.NexusCloudSync.saveRules(data).catch(() => {});
    }
    return data;
  }

  function getCachedRules() {
    return cachedRulesState;
  }

  function checkClientContentAgainstRules(text, scope = 'all', isCreator = false) {
    if (!cachedRulesState || !root.NexusAppRulesCore) return { allowed: true, blocked: false };
    return root.NexusAppRulesCore.checkContentAgainstRules(text, scope, cachedRulesState, { isCreator });
  }

  function renderFormattedDocumentHtml(cleanDoc) {
    const lines = String(cleanDoc || '').split(/\r?\n/);
    const html = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        html.push('<div style="height:6px;"></div>');
        continue;
      }
      if (/^#\s+/.test(line)) {
        html.push(`<h3 style="margin:2px 0 6px;font-size:15px;font-weight:800;color:#7dd3fc;">${esc(line.replace(/^#+\s*/, ''))}</h3>`);
        continue;
      }
      if (/^\d+\.\s+/.test(line)) {
        html.push(`<h4 style="margin:10px 0 4px;font-size:13.5px;font-weight:700;color:#f8fafc;border-bottom:1px solid rgba(42,200,255,0.18);padding-bottom:3px;">${esc(line)}</h4>`);
        continue;
      }
      if (/^•\s+/.test(line)) {
        html.push(`<div style="display:flex;gap:8px;align-items:flex-start;padding-left:4px;font-size:12.8px;line-height:1.52;color:#cbd5e1;"><span style="color:#38bdf8;font-weight:700;">•</span><span>${esc(line.replace(/^•\s+/, ''))}</span></div>`);
        continue;
      }
      html.push(`<p style="margin:2px 0;font-size:12.8px;line-height:1.55;color:#e2e8f0;">${esc(line)}</p>`);
    }
    return `<div style="padding:14px 16px;border-radius:12px;background:rgba(6,14,28,0.86);border:1px solid rgba(42,200,255,0.28);display:flex;flex-direction:column;gap:4px;">${html.join('')}</div>`;
  }

  function renderCleanDocumentLinesHtml(store) {
    const docRaw = String(store?.rulesDocumentText || '').trim();
    const cleanDoc = stripAsterisks(docRaw);
    const rules = Array.isArray(store?.rules) ? store.rules.filter((r) => r.enabled !== false) : [];
    const blocks = [];

    if (cleanDoc) {
      blocks.push(renderFormattedDocumentHtml(cleanDoc));
    }

    if (rules.length > 0 && !cleanDoc) {
      for (const r of rules) {
        blocks.push(`
          <div style="padding:12px 14px;border-radius:10px;background:rgba(6,14,28,0.78);border:1px solid rgba(42,200,255,0.22);">
            <strong style="display:block;font-size:13px;color:#f8fafc;margin-bottom:4px;">${esc(stripAsterisks(r.title || 'Diretriz Oficial'))}</strong>
            <p style="margin:0;font-size:12.5px;color:#cbd5e1;line-height:1.45;">${esc(stripAsterisks(r.directive))}</p>
          </div>
        `);
      }
    }

    if (blocks.length === 0) {
      return `
        <div style="padding:16px;text-align:center;color:#94a3b8;font-size:13px;">
          Nenhuma regra publicada no momento.
        </div>
      `;
    }
    return blocks.join('');
  }

  function mount(containerEl, ctx = {}) {
    if (!containerEl) return;
    const isCreator = Boolean(ctx.user?.isCreator);
    const apiFetchFn = ctx.apiFetch || fetch;
    const showToast = ctx.showToast || (() => {});

    const render = () => {
      const store = cachedRulesState || {
        ageRating: '18+',
        enforceStrict: true,
        applyToCreator: true,
        rulesDocumentText: root.NexusAppRulesCore?.DEFAULT_RULES_DOCUMENT || '',
        rules: [],
      };

      if (!isCreator) {
        containerEl.innerHTML = `
          <div class="panel-head-row">
            <div>
              <h3>📜 Regras Gerais do NEXUS (${esc(store.ageRating || '18+')})</h3>
              <p class="panel-note">Regras válidas para todo o NEXUS, incluindo Chat, Imagens, Vídeos e KlyraTalk. Somente o Criador pode editá-las.</p>
            </div>
          </div>
          <div style="display:grid;gap:10px;margin-top:10px;">
            ${renderCleanDocumentLinesHtml(store)}
          </div>
        `;
        return;
      }

      const docText = typeof store.rulesDocumentText === 'string'
        ? store.rulesDocumentText
        : (root.NexusAppRulesCore?.DEFAULT_RULES_DOCUMENT || '');
      const parsed = parseDirectives(docText);

      containerEl.innerHTML = `
        <div class="panel-head-row">
          <div>
              <h3>📜 Editor Único de Regras Gerais (NEXUS · Community Flock · KlyraTalk)</h3>
              <p class="panel-note">Vale para o app inteiro (Chat, Imagens, Vídeos, Community Flock e KlyraTalk). Coloque entre asteriscos (ex.: <strong>*nao*</strong>, <strong>*oi*</strong>, <strong>*loli*</strong>) tudo que deve funcionar como regra real; os asteriscos ficam invisíveis para os usuários.</p>
            </div>
            <button class="secondary-btn btn-xs" id="rulesRefreshBtn" type="button" style="min-height:44px;">↻ Atualizar</button>
          </div>

          <div style="display:flex;flex-direction:column;gap:12px;margin-top:12px;">
            <div style="padding:12px 14px;border-radius:12px;border:1px solid rgba(42,200,255,0.28);background:rgba(4,16,32,0.78);">
              <div class="form-grid">
                <label for="rulesAgeRatingSelect">Classificação do App
                  <select id="rulesAgeRatingSelect">
                    <option value="18+" ${store.ageRating === '18+' ? 'selected' : ''}>+18 (Adulto)</option>
                    <option value="16+" ${store.ageRating === '16+' ? 'selected' : ''}>+16</option>
                    <option value="12+" ${store.ageRating === '12+' ? 'selected' : ''}>+12</option>
                    <option value="all" ${store.ageRating === 'all' ? 'selected' : ''}>Livre</option>
                  </select>
                </label>
                <div style="display:flex;flex-direction:column;justify-content:center;gap:6px;">
                  <label style="flex-direction:row;align-items:center;gap:8px;margin:0;"><input type="checkbox" id="rulesEnforceStrictChk" ${store.enforceStrict !== false ? 'checked' : ''}> <strong>Bloqueio Ativo Global</strong></label>
                  <label style="flex-direction:row;align-items:center;gap:8px;margin:0;"><input type="checkbox" id="rulesApplyCreatorChk" ${store.applyToCreator !== false ? 'checked' : ''}> Testar regras também na conta do Criador</label>
                </div>
              </div>
            </div>

            <div style="padding:12px 14px;border-radius:12px;border:1px solid rgba(148,163,184,0.28);background:rgba(5,12,24,0.86);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <strong style="font-size:13px;color:#f8fafc;">Texto das Regras (com *regra ativa* vs texto livre)</strong>
                <span style="font-size:11.5px;color:#7dd3fc;">Ativas: ${parsed.activeDirectives.length} · Termos bloqueados: ${parsed.blockedTerms.length}</span>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                <button class="secondary-btn btn-xs" type="button" data-doc-snippet="*Proibido conteúdo envolvendo menores de idade ou loli.*" style="min-height:36px;">+ Regra Menores/Loli</button>
                <button class="secondary-btn btn-xs" type="button" data-doc-snippet="*nao* pode NSFW" style="min-height:36px;">+ *nao* pode NSFW</button>
                <button class="secondary-btn btn-xs" type="button" data-doc-snippet="*oi*" style="min-height:36px;">+ Exemplo *oi*</button>
              </div>
              <textarea id="rulesDocumentInput" rows="12" maxlength="24000" placeholder="Escreva aqui as regras gerais do NEXUS...&#10;&#10;Exemplo ativo (vale no app inteiro):&#10;*Proibido conteúdo envolvendo menores de idade ou loli.*&#10;*oi*&#10;&#10;Exemplo apenas informativo (aparece no texto, sem bloquear):&#10;Mantenha o respeito com todos os usuários." style="width:100%;font-family:inherit;line-height:1.5;">${esc(docText)}</textarea>
            <p class="panel-note" style="margin-top:8px;">
              <strong>Com asteriscos (ex.: *palavra*):</strong> vale como regra real e bloqueia no NEXUS inteiro e no KlyraTalk (os <code>*</code> somem para quem lê).<br>
              <strong>Sem asteriscos:</strong> aparece normalmente na lista de regras para todos lerem, mas não aplica bloqueio automático.
            </p>
            <div class="panel-actions" style="margin-top:10px;">
              <button class="primary-btn btn-sm" id="rulesSaveDocBtn" type="button" style="min-height:44px;">Salvar Regras do NEXUS</button>
            </div>
          </div>

          <div style="padding:12px 14px;border-radius:12px;border:1px solid rgba(148,163,184,0.2);background:rgba(5,12,24,0.68);">
            <strong style="display:block;font-size:12.5px;color:#93c5fd;margin-bottom:6px;">Pré-visualização para Usuários (sem asteriscos)</strong>
            <div id="rulesUserPreviewBox" style="white-space:pre-wrap;font-size:12.5px;line-height:1.5;color:#e2e8f0;">${esc(parsed.strippedText)}</div>
          </div>
        </div>
      `;

      const docEl = containerEl.querySelector('#rulesDocumentInput');
      const previewEl = containerEl.querySelector('#rulesUserPreviewBox');
      if (docEl && previewEl) {
        docEl.oninput = () => {
          previewEl.textContent = stripAsterisks(docEl.value);
        };
      }

      containerEl.querySelectorAll('[data-doc-snippet]').forEach((btn) => {
        btn.onclick = () => {
          if (!docEl) return;
          const snip = btn.dataset.docSnippet || '';
          const cur = docEl.value.trim();
          docEl.value = cur ? `${cur}\n${snip}` : snip;
          if (previewEl) previewEl.textContent = stripAsterisks(docEl.value);
          docEl.focus();
        };
      });

      const refreshBtn = containerEl.querySelector('#rulesRefreshBtn');
      if (refreshBtn) {
        refreshBtn.onclick = async () => {
          try {
            await fetchAppRules(apiFetchFn);
            render();
            showToast('Regras atualizadas.');
          } catch (err) {
            showToast(err.message);
          }
        };
      }

      const saveDocBtn = containerEl.querySelector('#rulesSaveDocBtn');
      if (saveDocBtn) {
        saveDocBtn.onclick = async () => {
          try {
            await postAppRules(apiFetchFn, {
              subAction: 'save_document',
              rulesDocumentText: docEl?.value ?? '',
              ageRating: containerEl.querySelector('#rulesAgeRatingSelect')?.value || '18+',
              enforceStrict: Boolean(containerEl.querySelector('#rulesEnforceStrictChk')?.checked),
              applyToCreator: Boolean(containerEl.querySelector('#rulesApplyCreatorChk')?.checked),
            });
            render();
            showToast('Regras Gerais salvas e aplicadas no NEXUS inteiro!');
          } catch (err) {
            showToast(err.message);
          }
        };
      }
    };

    render();
    fetchAppRules(apiFetchFn).then(render).catch(() => {});
  }

  function renderNoticesModal(modalEl, data, opts = {}) {
    if (!modalEl) return;
    const store = data || cachedRulesState || {
      ageRating: '18+',
      rulesDocumentText: root.NexusAppRulesCore?.DEFAULT_RULES_DOCUMENT || '',
      rules: [],
    };
    const bodyEl = modalEl.querySelector('#rulesNoticeModalBody') || modalEl.querySelector('.modal-body');
    const editBtn = modalEl.querySelector('#rulesNoticeEditBtn');
    if (editBtn) {
      const canEdit = Boolean(opts.isCreator || store.viewerIsCreator);
      editBtn.hidden = !canEdit;
      editBtn.onclick = () => {
        if (typeof opts.onEditRules === 'function') opts.onEditRules();
      };
    }
    if (!bodyEl) return;

    bodyEl.innerHTML = renderCleanDocumentLinesHtml(store);
  }

  root.NexusAppRulesEditorUi = {
    fetchAppRules,
    postAppRules,
    getCachedRules,
    checkClientContentAgainstRules,
    stripAsterisks,
    renderNoticesModal,
    mount,
  };
}(typeof globalThis !== 'undefined' ? globalThis : window));
