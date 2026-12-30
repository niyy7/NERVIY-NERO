// KlyraTalk Studio UI Helpers — Pure renderers, HTML memoization cache for long chats,
// Canvas Moment Card generator, Voice Call overlay, Memory Sheet, Personas & NERO section.
(function (root) {
  'use strict';

  const renderedCache = new Map();
  const MAX_CACHE_ENTRIES = 600;

  function clearRenderCache() {
    renderedCache.clear();
  }

  function formatRoleplayCached(msg, charName, userName, formatFn) {
    if (!msg) return '';
    const key = `${msg.id || ''}|${msg.activeVariantIdx || 0}|${String(msg.text || '').length}|${msg.editedAt || 0}|${charName}|${userName}`;
    if (renderedCache.has(key)) return renderedCache.get(key);
    const html = typeof formatFn === 'function' ? formatFn(msg.text || '', charName, userName) : String(msg.text || '');
    if (renderedCache.size >= MAX_CACHE_ENTRIES) {
      const firstKey = renderedCache.keys().next().value;
      if (firstKey !== undefined) renderedCache.delete(firstKey);
    }
    renderedCache.set(key, html);
    return html;
  }

  const SLASH_COMMANDS_UI = [
    { cmd: '/resumir', label: 'Resumir cena', desc: 'Atualiza o resumo automático' },
    { cmd: '/nota', label: 'Nota da cena', desc: 'Ex.: /nota mais tensão e falas curtas' },
    { cmd: '/continuar', label: 'Continuar cena', desc: 'Nova fala do personagem' },
    { cmd: '/fork', label: 'Ramificar (Fork)', desc: 'Nova linha do tempo daqui' },
    { cmd: '/persona', label: 'Trocar persona', desc: 'Gerenciar ou trocar identidade' },
    { cmd: '/cena', label: 'Ajustes da cena', desc: 'Estilo, cenário e criatividade' },
  ];

  const WRITING_PRESETS_UI = [
    { id: 'short', label: 'Curta & Ágil', desc: '1–2 frases vivas' },
    { id: 'balanced', label: 'Equilibrada', desc: 'Ação + fala natural' },
    { id: 'novel', label: 'Romance Longo', desc: 'Cenas literárias ricas' },
    { id: 'intense', label: 'Criativa / Intensa', desc: 'Mais surpresa e tensão' },
  ];

  const SCENARIO_PRESETS_UI = [
    { id: 'default', label: 'Original', desc: 'Abertura padrão', adultOnly: false },
    { id: 'casual_coffee', label: 'Encontro Casual', desc: 'Café com chuva', adultOnly: false },
    { id: 'dramatic_tension', label: 'Confronto Tenso', desc: 'Segredo revelado', adultOnly: false },
    { id: 'mystery_night', label: 'Mistério à Noite', desc: 'Mensagem anônima', adultOnly: false },
    { id: 'romance_rooftop', label: 'Noite no Terraço', desc: 'Clima romântico', adultOnly: false },
    { id: 'mature_afterhours', label: 'A Sós · +18', desc: 'Clima adulto', adultOnly: true },
  ];

  function matchSlashSuggestions(draft) {
    const raw = String(draft || '');
    if (!raw.startsWith('/')) return [];
    const token = raw.split(/\s+/)[0].toLowerCase();
    if (raw.includes(' ')) return [];
    return SLASH_COMMANDS_UI.filter((c) => c.cmd.startsWith(token));
  }

  function sliceVisibleMessagesClient(messages, limit = 40) {
    const list = Array.isArray(messages) ? messages : [];
    const lim = Math.max(10, Math.min(2000, Number(limit) || 40));
    if (list.length <= lim) return { items: list, hiddenCount: 0, startIndex: 0 };
    const startIndex = list.length - lim;
    return { items: list.slice(startIndex), hiddenCount: startIndex, startIndex };
  }

  function getMoodLabel(moodState) {
    const m = moodState && typeof moodState === 'object' ? moodState : {};
    const mood = String(m.mood || '').trim() || 'Curiosa';
    const pct = Math.max(0, Math.min(100, Number(m.affectionPct ?? m.bondPct ?? 24)));
    return { mood, pct };
  }

  function renderNeroSettingsSection({ us = {}, neroStats = {}, esc }) {
    const enabled = typeof us.neroEmotionLearning === 'boolean'
      ? us.neroEmotionLearning
      : (us.nexusEmotionLearning !== false);
    const total = Number(neroStats.totalSignals || 0);
    const adult = Number(neroStats.adultTierSignals || 0);
    const emotions = neroStats.emotionCounts && typeof neroStats.emotionCounts === 'object'
      ? Object.entries(neroStats.emotionCounts).sort((a, b) => b[1] - a[1]).slice(0, 3)
      : [];
    const toneLabels = {
      warmth: 'Acolhedor',
      affection: 'Afetuoso',
      playful: 'Brincalhão',
      tension: 'Tenso',
      curious: 'Curioso',
      direct: 'Direto',
      mature_consensual: '+18 Intenso',
    };
    return `
      <section class="kl-pb-set-group kl-nero-panel" aria-label="Configurações da IA NERO">
        <div class="kl-nero-head">
          <div>
            <strong>IA NERO · Aprendizado Emocional</strong>
            <p class="kl-nero-sub">Enquanto o app estiver aberto, a NERO observa padrões de emoção, ritmo e estilo (+18 isolado do modo SFW) para conversar de forma mais natural.</p>
          </div>
          <button type="button" class="kl-pb-switch ${enabled ? 'is-on' : ''}" data-kl-nero-toggle role="switch" aria-checked="${enabled ? 'true' : 'false'}" aria-label="Permitir que a IA NERO use todas as conversas do KlyraTalk"><i></i></button>
        </div>
        <div class="kl-nero-stats">
          <span class="kl-nero-stat"><b>${total}</b> sinais lidos</span>
          <span class="kl-nero-stat"><b>${adult}</b> estilo +18</span>
          ${emotions.length ? `<span class="kl-nero-stat">${emotions.map(([k]) => esc(toneLabels[k] || k)).join(' · ')}</span>` : ''}
        </div>
        <div class="kl-nero-actions">
          <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-nero-sync ${enabled ? '' : 'disabled'}>Sincronizar conversas</button>
          <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-nero-clear>Limpar aprendizado</button>
        </div>
      </section>`;
  }

  function renderSceneMemorySheet({ char, th, memTab = 'facts', searchQuery = '', searchHits = [], forks = [], esc }) {
    const pinnedMsgs = (th.messages || []).filter((m) => m && m.pinned);
    const tabs = [
      ['facts', `Fatos${(th.memories || []).length ? ` (${th.memories.length})` : ''}`],
      ['pins', `Pins${pinnedMsgs.length ? ` (${pinnedMsgs.length})` : ''}`],
      ['note', 'Nota'],
      ['search', 'Buscar'],
      ['forks', `Ramos${forks.length ? ` (${forks.length})` : ''}`],
    ];
    return `
      <div class="kl-sheet-backdrop" data-kl-toggle-memories>
        <div class="kl-bottom-sheet kl-mem-sheet" data-stop>
          <div class="kl-sheet-handle"></div>
          <div class="kl-sheet-head">
            <div>
              <h3>Memória da Cena</h3>
              <p class="kl-muted">${esc(char.name)}</p>
            </div>
            <button type="button" class="kl-icon-btn" data-kl-toggle-memories aria-label="Fechar">✕</button>
          </div>
          <div class="kl-mem-tabs" role="tablist">
            ${tabs.map(([id, label]) => `
              <button type="button" role="tab" aria-selected="${memTab === id}" class="kl-mem-tab ${memTab === id ? 'is-active' : ''}" data-kl-mem-tab="${id}">${esc(label)}</button>`).join('')}
          </div>
          <div class="kl-mem-body">
            ${memTab === 'facts' ? `
              <p class="kl-muted">Uma memória fixa por linha (até 12 fatos essenciais).</p>
              <textarea id="kl-memories-text" class="kl-input" rows="6" placeholder="Ex.: Eles se conheceram em um café chuvoso.">${esc((th.memories || []).map((m) => typeof m === 'string' ? m : (m?.text || '')).join('\n'))}</textarea>
              <div class="kl-sheet-foot">
                <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-save-memories>Salvar fatos fixos</button>
              </div>` : ''}
            ${memTab === 'pins' ? `
              ${pinnedMsgs.length ? pinnedMsgs.map((m) => `
                <div class="kl-pin-row">
                  <button type="button" class="kl-pin-jump" data-kl-jump-msg="${esc(m.id)}">
                    <strong>${m.role === 'user' ? 'Você' : esc(char.name)}</strong>
                    <span>${esc(String(m.text || '').slice(0, 140))}</span>
                  </button>
                  <button type="button" class="kl-icon-btn" data-kl-pin-msg="${esc(m.id)}" aria-label="Desafixar">✕</button>
                </div>`).join('') : '<p class="kl-muted">Nenhuma mensagem fixada ainda. Toque no ícone de alfinete em qualquer balão importante.</p>'}` : ''}
            ${memTab === 'note' ? `
              <label class="kl-field">
                <span>Nota da Cena (direção imediata para a IA)</span>
                <textarea id="kl-authors-note" class="kl-input" rows="3" maxlength="500" placeholder="Ex.: Clima tenso, diálogos curtos, foco nas expressões.">${esc(th.authorsNote || '')}</textarea>
              </label>
              <button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-save-note>Aplicar nota da cena</button>
              <div class="kl-summary-box">
                <div class="kl-summary-head">
                  <strong>Resumo automático</strong>
                  <button type="button" class="kl-btn kl-btn-ghost kl-btn-sm" data-kl-gen-summary>Atualizar resumo</button>
                </div>
                <p>${esc(th.sceneSummary || 'Ainda sem resumo. Toque em "Atualizar resumo" para compactar conversas longas.')}</p>
              </div>` : ''}
            ${memTab === 'search' ? `
              <div class="kl-search-inline">
                <input id="kl-thread-search-input" class="kl-input" placeholder="Buscar palavra na história inteira..." value="${esc(searchQuery)}" />
                <button type="button" class="kl-btn kl-btn-primary kl-btn-sm" data-kl-run-thread-search>Buscar</button>
              </div>
              <div class="kl-search-hits">
                ${searchHits.length ? searchHits.map((h) => `
                  <button type="button" class="kl-pin-jump" data-kl-jump-msg="${esc(h.id)}">
                    <strong>${h.role === 'user' ? 'Você' : esc(char.name)}</strong>
                    <span>${esc(h.snippet)}</span>
                  </button>`).join('') : `<p class="kl-muted">${searchQuery ? 'Nenhum trecho encontrado.' : 'Pesquise mesmo em conversas com centenas de mensagens.'}</p>`}
              </div>` : ''}
            ${memTab === 'forks' ? `
              ${forks.length ? forks.map((f) => `
                <button type="button" class="kl-fork-row" data-kl-switch-fork="${esc(f.id)}">
                  <strong>${esc(f.title || 'Ramo alternativo')}</strong>
                  <span>${Number(f.messageCount || 0)} msgs</span>
                </button>`).join('') : '<p class="kl-muted">Nenhuma ramificação ainda. Use "Ramificar" no menu de qualquer mensagem para testar outro rumo sem perder esta conversa.</p>'}` : ''}
          </div>
        </div>
      </div>`;
  }

  function renderVoiceCallOverlay({ char, callState, esc }) {
    if (!callState?.active) return '';
    const statusMap = {
      idle: 'Pronto para falar',
      listening: 'Ouvindo você…',
      thinking: 'Pensando…',
      speaking: 'Falando…',
    };
    const statusLabel = statusMap[callState.status] || 'Em chamada';
    const secs = Math.max(0, Number(callState.elapsedSec || 0));
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    return `
      <div class="kl-call-overlay" role="dialog" aria-label="Chamada de voz com ${esc(char.name)}">
        <div class="kl-call-bg" style="background-image:url('${esc(char.avatarUrl)}')"></div>
        <div class="kl-call-scrim"></div>
        <div class="kl-call-inner">
          <div class="kl-call-top">
            <span class="kl-call-timer">${mm}:${ss}</span>
            <span class="kl-call-status">${esc(statusLabel)}</span>
          </div>
          <div class="kl-call-avatar-wrap is-${esc(callState.status || 'idle')}">
            <img src="${esc(char.avatarUrl)}" alt="${esc(char.name)}" />
          </div>
          <h2 class="kl-call-name">${esc(char.name)}</h2>
          <p class="kl-call-caption">${esc(callState.caption || 'Toque no microfone e fale naturalmente.')}</p>
          <div class="kl-call-controls">
            <button type="button" class="kl-call-btn ${callState.muted ? 'is-muted' : ''}" data-kl-call-mute aria-label="${callState.muted ? 'Ativar áudio' : 'Silenciar'}">${callState.muted ? '🔇' : '🔊'}</button>
            <button type="button" class="kl-call-btn is-mic ${callState.status === 'listening' ? 'is-live' : ''}" data-kl-call-mic aria-label="Falar agora">🎙️</button>
            <button type="button" class="kl-call-btn is-hangup" data-kl-call-end aria-label="Encerrar chamada">✕</button>
          </div>
        </div>
      </div>`;
  }

  function renderPersonaManagerModal({ personas = [], editingPersona = null, esc }) {
    const p = editingPersona || { name: '', gender: '', traits: '', isDefault: false };
    return `
      <div class="kl-modal-backdrop" data-kl-close-personas>
        <div class="kl-modal kl-persona-modal" data-stop>
          <div class="kl-modal-head">
            <h3>Minhas Personas (${personas.length}/12)</h3>
            <button type="button" class="kl-icon-btn" data-kl-close-personas aria-label="Fechar">✕</button>
          </div>
          <div class="kl-persona-list">
            ${personas.map((item) => `
              <div class="kl-persona-item">
                <button type="button" class="kl-persona-pick" data-kl-apply-persona="${esc(item.id)}">
                  <strong>${esc(item.name)}${item.isDefault ? ' ★' : ''}</strong>
                  <span>${esc([item.gender, item.traits].filter(Boolean).join(' · ') || 'Sem descrição')}</span>
                </button>
                <button type="button" class="kl-icon-btn" data-kl-del-persona="${esc(item.id)}" aria-label="Excluir ${esc(item.name)}">✕</button>
              </div>`).join('') || '<p class="kl-muted">Crie identidades diferentes para trocar rápido em cada história.</p>'}
          </div>
          <form class="kl-persona-form" data-kl-persona-form>
            <input id="kl-per-name" class="kl-input" placeholder="Nome da persona" maxlength="40" value="${esc(p.name || '')}" required />
            <select id="kl-per-gender" class="kl-input">
              <option value="">Gênero (opcional)</option>
              <option value="Feminino" ${p.gender === 'Feminino' ? 'selected' : ''}>Feminino</option>
              <option value="Masculino" ${p.gender === 'Masculino' ? 'selected' : ''}>Masculino</option>
              <option value="Não Binário" ${p.gender === 'Não Binário' ? 'selected' : ''}>Não Binário</option>
            </select>
            <textarea id="kl-per-traits" class="kl-input" rows="2" maxlength="360" placeholder="Aparência curta e jeito de falar...">${esc(p.traits || '')}</textarea>
            <label class="kl-check"><input type="checkbox" id="kl-per-default" ${p.isDefault ? 'checked' : ''} /><span>Usar como persona padrão</span></label>
            <button type="submit" class="kl-btn kl-btn-primary kl-btn-block">Salvar persona</button>
          </form>
        </div>
      </div>`;
  }

  function renderEditMessageModal({ msg, esc }) {
    if (!msg) return '';
    return `
      <div class="kl-modal-backdrop" data-kl-close-edit-msg>
        <div class="kl-modal" data-stop>
          <div class="kl-modal-head">
            <h3>Editar mensagem</h3>
            <button type="button" class="kl-icon-btn" data-kl-close-edit-msg aria-label="Fechar">✕</button>
          </div>
          <textarea id="kl-edit-msg-text" class="kl-input" rows="6">${esc(msg.text || '')}</textarea>
          <div class="kl-modal-foot">
            <button type="button" class="kl-btn kl-btn-ghost" data-kl-close-edit-msg>Cancelar</button>
            <button type="button" class="kl-btn kl-btn-primary" data-kl-save-edit-msg="${esc(msg.id)}">Salvar edição</button>
          </div>
        </div>
      </div>`;
  }

  function renderMomentCardModal({ char, msg, esc }) {
    if (!msg) return '';
    return `
      <div class="kl-modal-backdrop" data-kl-close-moment>
        <div class="kl-modal kl-moment-modal" data-stop>
          <div class="kl-modal-head">
            <h3>Card de Momento</h3>
            <button type="button" class="kl-icon-btn" data-kl-close-moment aria-label="Fechar">✕</button>
          </div>
          <div class="kl-moment-preview" id="kl-moment-preview">
            <div class="kl-moment-badge">KlyraTalk</div>
            <div class="kl-moment-char">
              <img src="${esc(char.avatarUrl)}" alt="${esc(char.name)}" />
              <strong>${esc(char.name)}</strong>
            </div>
            <p class="kl-moment-quote">${esc(String(msg.text || '').slice(0, 320))}</p>
          </div>
          <div class="kl-modal-foot">
            <button type="button" class="kl-btn kl-btn-primary kl-btn-block" data-kl-download-moment="${esc(msg.id)}">Baixar imagem PNG</button>
          </div>
        </div>
      </div>`;
  }

  function downloadMomentCardPng(char, msg) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, '#09060F');
    grad.addColorStop(0.55, '#1B1130');
    grad.addColorStop(1, '#2D1438');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Glow accent
    const rad = ctx.createRadialGradient(850, 220, 40, 850, 220, 520);
    rad.addColorStop(0, 'rgba(241, 91, 181, 0.28)');
    rad.addColorStop(1, 'rgba(155, 93, 229, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Card frame
    ctx.fillStyle = 'rgba(22, 17, 36, 0.88)';
    ctx.strokeStyle = 'rgba(155, 93, 229, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(72, 120, 936, 1110, 42);
    ctx.fill();
    ctx.stroke();

    // Header
    ctx.fillStyle = '#F15BB5';
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('KLYRATALK · MOMENTO', 130, 200);

    ctx.fillStyle = '#F8F6FF';
    ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(String(char?.name || 'Personagem').slice(0, 28), 130, 310);

    // Wrap quote text
    ctx.fillStyle = '#EAE4FF';
    ctx.font = '400 38px "Plus Jakarta Sans", sans-serif';
    const words = String(msg?.text || '').replace(/\s+/g, ' ').trim().slice(0, 420).split(' ');
    let line = '';
    let y = 430;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 820) {
        ctx.fillText(line, 130, y);
        line = w;
        y += 58;
        if (y > 1080) break;
      } else {
        line = test;
      }
    }
    if (line && y <= 1080) ctx.fillText(line, 130, y);

    ctx.fillStyle = 'rgba(210, 198, 240, 0.72)';
    ctx.font = '600 26px "JetBrains Mono", monospace';
    ctx.fillText('NERVIY · NERO', 130, 1165);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `klyratalk-momento-${Date.now()}.png`;
    a.click();
    return true;
  }

  root.KlyraStudioUI = {
    clearRenderCache,
    formatRoleplayCached,
    SLASH_COMMANDS_UI,
    WRITING_PRESETS_UI,
    SCENARIO_PRESETS_UI,
    matchSlashSuggestions,
    sliceVisibleMessagesClient,
    getMoodLabel,
    renderNeroSettingsSection,
    renderSceneMemorySheet,
    renderVoiceCallOverlay,
    renderPersonaManagerModal,
    renderEditMessageModal,
    renderMomentCardModal,
    downloadMomentCardPng,
  };
})(typeof window !== 'undefined' ? window : globalThis);
