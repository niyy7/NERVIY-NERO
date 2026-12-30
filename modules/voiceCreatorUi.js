/**
 * NERVIY-NERO — Tela "Criar Voz" (Voice Design Padrão + ElevenLabs Opcional)
 * Zero chave de API na interface: ElevenLabs é ativado apenas via ELEVENLABS_API_KEY no servidor.
 * Upload de amostra própria exige aceite explícito de consentimento e titularidade.
 * Toda voz salva fica automaticamente vinculada ao perfil autenticado real do criador.
 */
(function (root) {
  let modalEl = null;
  let activeAudio = null;
  let state = {
    open: false,
    provider: 'gemini_voice_design',
    elevenMode: 'design',
    label: '',
    baseVoice: 'Kore',
    stylePrompt: 'Voz feminina brasileira adulta original, elegante, formal, pausas suaves e leve toque sedutor.',
    sampleText: 'Olá. Que bom conversar com você novamente. Em que posso ajudar hoje?',
    rate: 0.95,
    stability: 0.5,
    similarity: 0.78,
    consentAccepted: false,
    sampleDataUrl: '',
    sampleFileName: '',
    previewAudioBase64: '',
    previewMimeType: 'audio/wav',
    generatedVoiceId: '',
    loading: false,
    statusMsg: '',
    errorMsg: '',
    catalog: null,
    onSelectVoice: null,
  };

  function esc(val) {
    return String(val || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stopPreview() {
    if (activeAudio) {
      try { activeAudio.pause(); activeAudio.src = ''; } catch {}
      activeAudio = null;
    }
  }

  async function apiFetch(url, opts = {}) {
    if (typeof root.NexusApiFetch === 'function') return root.NexusApiFetch(url, opts);
    const extra = typeof root.NexusAuthHeaders === 'function' ? (root.NexusAuthHeaders() || {}) : {};
    return fetch(url, {
      credentials: 'include',
      ...opts,
      headers: { ...(opts.headers || {}), ...extra },
    });
  }

  async function loadCatalog() {
    try {
      const res = await apiFetch('/api/voice?action=catalog', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        state.catalog = data;
      }
    } catch {}
    render();
  }

  function closeModal() {
    stopPreview();
    state.open = false;
    state.errorMsg = '';
    state.statusMsg = '';
    if (modalEl) {
      modalEl.remove();
      modalEl = null;
    }
  }

  function playBase64(b64, mime = 'audio/wav') {
    stopPreview();
    if (!b64 || typeof Audio === 'undefined') return;
    const audio = new Audio(`data:${mime};base64,${b64}`);
    activeAudio = audio;
    audio.onended = () => { if (activeAudio === audio) activeAudio = null; };
    audio.play().catch(() => {
      state.errorMsg = 'Clique novamente em ouvir para permitir a reprodução de áudio no navegador.';
      render();
    });
  }

  function render() {
    if (!state.open) return;
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'nexusVoiceCreatorOverlay';
      modalEl.className = 'vc-overlay';
      modalEl.setAttribute('role', 'dialog');
      modalEl.setAttribute('aria-modal', 'true');
      modalEl.setAttribute('aria-label', 'Criar Voz');
      document.body.appendChild(modalEl);
    }
    const elConfigured = Boolean(state.catalog?.providers?.elevenlabs?.configured);
    const gemConfigured = Boolean(state.catalog?.providers?.geminiVoiceDesign?.configured ?? true);
    const customVoices = Array.isArray(state.catalog?.customVoices) ? state.catalog.customVoices : [];
    const presets = Array.isArray(state.catalog?.presets) ? state.catalog.presets : [];

    modalEl.innerHTML = `
      <div class="vc-backdrop" data-vc-close></div>
      <div class="vc-sheet">
        <header class="vc-head">
          <div>
            <h2>Criar Voz</h2>
            <p class="vc-sub">Vozes originais salvas automaticamente no seu perfil real.</p>
          </div>
          <button type="button" class="vc-close" data-vc-close aria-label="Fechar Criar Voz">✕</button>
        </header>

        <div class="vc-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${state.provider === 'gemini_voice_design'}" class="vc-tab ${state.provider === 'gemini_voice_design' ? 'is-active' : ''}" data-vc-provider="gemini_voice_design">
            Voice Design (Padrão)
          </button>
          <button type="button" role="tab" aria-selected="${state.provider === 'elevenlabs'}" class="vc-tab ${state.provider === 'elevenlabs' ? 'is-active' : ''}" data-vc-provider="elevenlabs">
            ElevenLabs (Opcional)
          </button>
        </div>

        <div class="vc-body">
          ${state.provider === 'gemini_voice_design' ? `
            <div class="vc-badge ${gemConfigured ? 'is-ok' : 'is-warn'}">
              ${gemConfigured ? 'Motor nativo Gemini 3.8 TTS ativo no servidor (sem chave extra).' : 'Configure GEMINI_API_KEY no servidor para gerar prévias.'}
            </div>
            <label class="vc-field">
              <span>Nome da voz</span>
              <input type="text" id="vcLabel" maxlength="64" placeholder="Ex.: Aurora Formal" value="${esc(state.label)}" />
            </label>
            <label class="vc-field">
              <span>Timbre base</span>
              <select id="vcBaseVoice">
                ${['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'].map((v) => `<option value="${v}" ${state.baseVoice === v ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </label>
            <label class="vc-field">
              <span>Estilo e personalidade da voz</span>
              <textarea id="vcStylePrompt" rows="3" maxlength="500" placeholder="Descreva tom, idade vocal, cadência, formalidade, emoção...">${esc(state.stylePrompt)}</textarea>
            </label>
            <label class="vc-field">
              <span>Frase de teste</span>
              <input type="text" id="vcSampleText" maxlength="400" value="${esc(state.sampleText)}" />
            </label>
            <div class="vc-actions">
              <button type="button" class="vc-btn vc-btn-secondary" data-vc-preview ${state.loading ? 'disabled' : ''}>${state.loading ? 'Gerando…' : 'Ouvir prévia'}</button>
              <button type="button" class="vc-btn vc-btn-primary" data-vc-save ${state.loading ? 'disabled' : ''}>Salvar no meu perfil</button>
            </div>
          ` : `
            <div class="vc-badge ${elConfigured ? 'is-ok' : 'is-warn'}">
              ${elConfigured ? 'ElevenLabs conectado com segurança no servidor.' : 'Para ativar ElevenLabs, defina ELEVENLABS_API_KEY nas variáveis do servidor. Enquanto isso, use o Voice Design padrão.'}
            </div>
            <div class="vc-subtabs">
              <button type="button" class="vc-subtab ${state.elevenMode === 'design' ? 'is-active' : ''}" data-vc-el-mode="design">Criar por descrição</button>
              <button type="button" class="vc-subtab ${state.elevenMode === 'sample' ? 'is-active' : ''}" data-vc-el-mode="sample">Enviar minha voz autorizada</button>
            </div>
            <label class="vc-field">
              <span>Nome da voz</span>
              <input type="text" id="vcLabel" maxlength="64" placeholder="Ex.: Minha Voz Narradora" value="${esc(state.label)}" />
            </label>
            ${state.elevenMode === 'design' ? `
              <label class="vc-field">
                <span>Descrição da voz (20+ caracteres)</span>
                <textarea id="vcStylePrompt" rows="3" maxlength="800">${esc(state.stylePrompt)}</textarea>
              </label>
              <label class="vc-field">
                <span>Texto de prévia</span>
                <input type="text" id="vcSampleText" maxlength="400" value="${esc(state.sampleText)}" />
              </label>
              <div class="vc-actions">
                <button type="button" class="vc-btn vc-btn-secondary" data-vc-preview ${state.loading || !elConfigured ? 'disabled' : ''}>${state.loading ? 'Gerando…' : 'Gerar prévia ElevenLabs'}</button>
                <button type="button" class="vc-btn vc-btn-primary" data-vc-save ${state.loading || !elConfigured ? 'disabled' : ''}>Salvar no meu perfil</button>
              </div>
            ` : `
              <label class="vc-field">
                <span>Arquivo de áudio (.mp3, .wav, .ogg, .m4a — até 12 MB)</span>
                <input type="file" id="vcSampleFile" accept="audio/*" />
                ${state.sampleFileName ? `<small class="vc-file-name">Selecionado: ${esc(state.sampleFileName)}</small>` : ''}
              </label>
              <label class="vc-consent">
                <input type="checkbox" id="vcConsentChk" ${state.consentAccepted ? 'checked' : ''} />
                <span>Confirmo que esta é minha própria voz ou que tenho autorização explícita do titular para sintetizá-la.</span>
              </label>
              <div class="vc-actions">
                <button type="button" class="vc-btn vc-btn-primary" data-vc-upload-el ${state.loading || !elConfigured || !state.consentAccepted || !state.sampleDataUrl ? 'disabled' : ''}>
                  ${state.loading ? 'Enviando…' : 'Criar voz autorizada'}
                </button>
              </div>
            `}
          `}

          ${state.previewAudioBase64 ? `
            <div class="vc-preview-bar">
              <span>Prévia pronta</span>
              <button type="button" class="vc-btn vc-btn-secondary vc-btn-sm" data-vc-replay>Reproduzir novamente</button>
            </div>
          ` : ''}
          ${state.statusMsg ? `<p class="vc-msg is-ok">${esc(state.statusMsg)}</p>` : ''}
          ${state.errorMsg ? `<p class="vc-msg is-err">${esc(state.errorMsg)}</p>` : ''}

          <section class="vc-list-section">
            <h3>Vozes salvas (${customVoices.length})</h3>
            ${customVoices.length === 0 ? `<p class="vc-empty">Nenhuma voz personalizada salva ainda.</p>` : `
              <div class="vc-list">
                ${customVoices.slice(0, 20).map((v) => `
                  <div class="vc-item">
                    <div>
                      <strong>${esc(v.label)}</strong>
                      <small>${v.provider === 'elevenlabs' ? 'ElevenLabs' : 'Voice Design'} · Criada por ${esc(v.ownerDisplayName || v.ownerHandle || 'Criador')}</small>
                    </div>
                    ${state.onSelectVoice ? `<button type="button" class="vc-btn vc-btn-secondary vc-btn-sm" data-vc-pick="${esc(v.id)}" data-vc-pick-label="${esc(v.label)}" data-vc-pick-base="${esc(v.baseVoice || 'Kore')}" data-vc-pick-style="${esc(v.stylePrompt || '')}">Usar</button>` : ''}
                  </div>
                `).join('')}
              </div>
            `}
          </section>

          <section class="vc-list-section">
            <h3>Catálogo original (${presets.length})</h3>
            <div class="vc-list">
              ${presets.map((p) => `
                <div class="vc-item">
                  <div>
                    <strong>${esc(p.label)}</strong>
                    <small>${esc(p.desc)}</small>
                  </div>
                  ${state.onSelectVoice ? `<button type="button" class="vc-btn vc-btn-secondary vc-btn-sm" data-vc-pick="${esc(p.id)}" data-vc-pick-label="${esc(p.label)}" data-vc-pick-base="${esc(p.baseVoice || 'Kore')}" data-vc-pick-style="${esc(p.stylePrompt || '')}">Usar</button>` : ''}
                </div>
              `).join('')}
            </div>
          </section>
        </div>
      </div>
    `;
    bindEvents();
  }

  function syncFormInputs() {
    if (!modalEl) return;
    const lbl = modalEl.querySelector('#vcLabel');
    const bv = modalEl.querySelector('#vcBaseVoice');
    const sp = modalEl.querySelector('#vcStylePrompt');
    const st = modalEl.querySelector('#vcSampleText');
    const cc = modalEl.querySelector('#vcConsentChk');
    if (lbl) state.label = lbl.value;
    if (bv) state.baseVoice = bv.value;
    if (sp) state.stylePrompt = sp.value;
    if (st) state.sampleText = st.value;
    if (cc) state.consentAccepted = cc.checked;
  }

  function bindEvents() {
    if (!modalEl) return;
    modalEl.querySelectorAll('[data-vc-close]').forEach((el) => { el.onclick = closeModal; });
    modalEl.querySelectorAll('[data-vc-provider]').forEach((btn) => {
      btn.onclick = () => {
        syncFormInputs();
        state.provider = btn.dataset.vcProvider;
        state.errorMsg = '';
        state.statusMsg = '';
        render();
      };
    });
    modalEl.querySelectorAll('[data-vc-el-mode]').forEach((btn) => {
      btn.onclick = () => {
        syncFormInputs();
        state.elevenMode = btn.dataset.vcElMode;
        state.errorMsg = '';
        state.statusMsg = '';
        render();
      };
    });
    const fileInput = modalEl.querySelector('#vcSampleFile');
    if (fileInput) {
      fileInput.onchange = () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        if (f.size > 12 * 1024 * 1024) {
          state.errorMsg = 'O arquivo deve ter no máximo 12 MB.';
          render();
          return;
        }
        state.sampleFileName = f.name;
        const reader = new FileReader();
        reader.onload = () => {
          state.sampleDataUrl = String(reader.result || '');
          state.errorMsg = '';
          render();
        };
        reader.readAsDataURL(f);
      };
    }
    const consentChk = modalEl.querySelector('#vcConsentChk');
    if (consentChk) {
      consentChk.onchange = () => {
        state.consentAccepted = consentChk.checked;
        render();
      };
    }
    const previewBtn = modalEl.querySelector('[data-vc-preview]');
    if (previewBtn) {
      previewBtn.onclick = async () => {
        syncFormInputs();
        state.loading = true;
        state.errorMsg = '';
        state.statusMsg = '';
        render();
        try {
          const res = await apiFetch('/api/voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'design_voice_preview',
              provider: state.provider,
              baseVoice: state.baseVoice,
              stylePrompt: state.stylePrompt,
              sampleText: state.sampleText,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data?.audioBase64) throw new Error(data?.error || 'Não foi possível gerar prévia.');
          state.previewAudioBase64 = data.audioBase64;
          state.previewMimeType = data.mimeType || 'audio/wav';
          state.generatedVoiceId = data.generatedVoiceId || '';
          state.statusMsg = 'Prévia gerada com sucesso!';
          playBase64(state.previewAudioBase64, state.previewMimeType);
        } catch (err) {
          state.errorMsg = err?.message || 'Erro ao gerar prévia.';
        } finally {
          state.loading = false;
          render();
        }
      };
    }
    const replayBtn = modalEl.querySelector('[data-vc-replay]');
    if (replayBtn) {
      replayBtn.onclick = () => playBase64(state.previewAudioBase64, state.previewMimeType);
    }
    const saveBtn = modalEl.querySelector('[data-vc-save]');
    if (saveBtn) {
      saveBtn.onclick = async () => {
        syncFormInputs();
        state.loading = true;
        state.errorMsg = '';
        state.statusMsg = '';
        render();
        try {
          const res = await apiFetch('/api/voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'save_custom_voice',
              provider: state.provider,
              label: state.label,
              baseVoice: state.baseVoice,
              externalVoiceId: state.generatedVoiceId,
              stylePrompt: state.stylePrompt,
              rate: state.rate,
              stability: state.stability,
              similarity: state.similarity,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data?.ok) throw new Error(data?.error || 'Não foi possível salvar a voz.');
          state.statusMsg = data.message || 'Voz salva no seu perfil!';
          state.label = '';
          if (typeof state.onSelectVoice === 'function' && data.voice) {
            state.onSelectVoice(data.voice);
          }
          try { window.dispatchEvent(new CustomEvent('nerviy:custom-voice-updated')); } catch {}
          await loadCatalog();
        } catch (err) {
          state.errorMsg = err?.message || 'Erro ao salvar voz.';
        } finally {
          state.loading = false;
          render();
        }
      };
    }
    const uploadBtn = modalEl.querySelector('[data-vc-upload-el]');
    if (uploadBtn) {
      uploadBtn.onclick = async () => {
        syncFormInputs();
        if (!state.consentAccepted) {
          state.errorMsg = 'Confirme a autorização e titularidade da amostra antes de enviar.';
          render();
          return;
        }
        state.loading = true;
        state.errorMsg = '';
        state.statusMsg = '';
        render();
        try {
          const res = await apiFetch('/api/voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'elevenlabs_add_consented_voice',
              label: state.label,
              stylePrompt: state.stylePrompt,
              dataUrl: state.sampleDataUrl,
              consentAccepted: true,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data?.ok) throw new Error(data?.error || 'Não foi possível criar voz autorizada.');
          state.statusMsg = data.message || 'Voz autorizada salva no seu perfil!';
          state.sampleDataUrl = '';
          state.sampleFileName = '';
          state.consentAccepted = false;
          if (typeof state.onSelectVoice === 'function' && data.voice) {
            state.onSelectVoice(data.voice);
          }
          try { window.dispatchEvent(new CustomEvent('nerviy:custom-voice-updated')); } catch {}
          await loadCatalog();
        } catch (err) {
          state.errorMsg = err?.message || 'Erro ao enviar amostra.';
        } finally {
          state.loading = false;
          render();
        }
      };
    }
    modalEl.querySelectorAll('[data-vc-pick]').forEach((btn) => {
      btn.onclick = () => {
        if (typeof state.onSelectVoice === 'function') {
          state.onSelectVoice({
            id: btn.dataset.vcPick,
            label: btn.dataset.vcPickLabel,
            baseVoice: btn.dataset.vcPickBase,
            stylePrompt: btn.dataset.vcPickStyle,
          });
        }
        closeModal();
      };
    });
  }

  function open(opts = {}) {
    if (state.open && !opts.forceOpen) {
      closeModal();
      return;
    }
    state.open = true;
    state.errorMsg = '';
    state.statusMsg = '';
    state.onSelectVoice = typeof opts.onSelectVoice === 'function' ? opts.onSelectVoice : null;
    if (opts.provider === 'elevenlabs' || opts.provider === 'gemini_voice_design') {
      state.provider = opts.provider;
    }
    render();
    loadCatalog();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.open) {
        e.preventDefault();
        closeModal();
      }
    });
  }

  root.NexusVoiceCreator = { open, close: closeModal };
  root.NexusOpenVoiceCreator = open;
}(typeof window !== 'undefined' ? window : globalThis));
